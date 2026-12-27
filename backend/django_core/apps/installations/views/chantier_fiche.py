"""Fiche chantier (L5 lot 1) — lectures greffées sur ``InstallationViewSet``
par ce mixin : même ``get_queryset`` (société + portée), même octroi de
lecture du module (``LectureDuModule``) ; aucune écriture.

* ``GET chantiers/{id}/argent/`` — ACHT1002, contrat
  ``contract_samples/chantier_argent.json``.
* ``GET chantiers/{id}/fil/?page=`` — ACHT1003, contrat
  ``contract_samples/chantier_fil.json``.
* ``GET chantiers/materiel/`` — ACHT1320, contrat
  ``contract_samples/chantiers_materiel.json``.
* ``GET chantiers/planning-semaine/?debut=`` — ACHT1330, contrat
  ``contract_samples/chantiers_planning_semaine.json``.
* ``GET chantiers/{id}/documents-vente/`` et ses deux fichiers — D-CHL5-47,
  contrat ``contract_samples/chantier_documents_vente.json``.
* ``GET chantiers/{id}/reception/`` — lot 3, ACHT1507 à 1509, contrat
  ``contract_samples/chantier_reception.json``.
"""
import logging
import re

from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response

from authentication.permissions import LectureDuModule

from core.champs_stricts import date_ou_400
from core.dates import aujourd_hui_local

import datetime

from .. import argent_chantier, fil_chantier, materiel_chantiers, planning_semaine
from ..permissions import la_route_ouvre
from ..prochaine_action import voit_montants_vente
from core.texte_libre import EcritureSansMentionMixin
from . import _openapi as oa

logger = logging.getLogger(__name__)

#: Lectures de la fiche : l'octroi de lecture du module, rien de plus. LUES
#: par ``InstallationViewSet.get_permissions`` (liste unique ``LectureDuModule``) ;
#: chaque ``@action`` déclare AUSSI ``permission_classes=[LectureDuModule]``
#: (garde explicite exigée par le cliquet YRBAC4, ``core.action_permission_scan``,
#: qui ne lit pas le ``get_permissions`` du viewset hôte d'un mixin) — même garde,
#: le test ``tests_argent_chantier`` vérifie que les deux concordent.
ACTIONS_FICHE = ('argent', 'fil', 'materiel', 'planning_semaine', 'reception',
                 'suivi_client', 'documents_vente', 'devis_signe', 'recu_acompte')


class FichiersDeLaVenteMixin:
    """D-CHL5-47 — les deux PDF à montants de la vente du chantier, AVEC compte
    et avec le droit des montants (403 en clair sinon) ; autre société ou hors
    portée ⇒ 404. Les octets viennent de l'exemplaire figé ou du moteur de
    devis, comme partout (``selectors_portail``)."""

    def _fichier_de_la_vente(self, request, lecteur):
        from django.http import HttpResponse

        from apps.ventes import selectors_portail
        chantier = self.get_object()
        if not voit_montants_vente(request.user):
            raise PermissionDenied({'detail': argent_chantier.MESSAGE_REFUS, 'code': 'droit_manquant'})
        try:
            document = None if chantier.annule or not chantier.devis_id else getattr(
                selectors_portail, lecteur)(chantier.devis_id, chantier.company)
        except Exception:  # noqa: BLE001 — journalisé, jamais un 500 (D-ENF22-BLE001)
            logger.warning('%s : rendu impossible (chantier %s)', lecteur, chantier.pk, exc_info=True)
            raise NotFound('Document indisponible pour le moment.')
        if document is None:
            raise NotFound('Ce chantier n\'a pas ce document.')
        octets, nom = document
        resp = HttpResponse(octets, content_type='application/pdf')
        resp['Content-Disposition'] = f'inline; filename="{nom}"'
        resp['Cache-Control'] = 'private, no-store'
        resp['X-Content-Type-Options'] = 'nosniff'
        return resp

    @oa.extend_schema(responses=oa.PDF)
    @action(detail=True, methods=['get'], url_path='documents-vente/devis-signe',
            permission_classes=[LectureDuModule])
    def devis_signe(self, request, pk=None):
        """Le devis accepté du chantier (PDF)."""
        return self._fichier_de_la_vente(request, 'pdf_devis_signe')

    @oa.extend_schema(responses=oa.PDF)
    @action(detail=True, methods=['get'], url_path='documents-vente/recu-acompte',
            permission_classes=[LectureDuModule])
    def recu_acompte(self, request, pk=None):
        """Le reçu du premier acompte encaissé (PDF)."""
        return self._fichier_de_la_vente(request, 'pdf_recu_acompte')


class ChantierFicheMixin(FichiersDeLaVenteMixin, EcritureSansMentionMixin):
    def peut_lire_la_confirmation(self):
        """RF-4 — ``peut_lire_confirmation`` du détail : les permissions de la
        route ``confirmation-date-pose/`` elle-même, l'écran ne l'appelle pas
        quand elle refusera (Admin Ventes, sans code du module)."""
        from .confirmation_pose import ConfirmationDatePoseView
        vue = ConfirmationDatePoseView()
        return all(p.has_permission(self.request, vue) for p in vue.get_permissions())

    @oa.extend_schema(responses=oa.OBJ)
    @action(detail=True, methods=['get'], url_path='argent',
            permission_classes=[LectureDuModule])
    def argent(self, request, pk=None):
        """Vendu / encaissé / reste / prochaine échéance (``ventes_voir`` et
        ``prix_vente_voir``, sinon 403 en clair) ; ``cout`` au seul Directeur
        qui voit les prix d'achat. Autre société ou hors portée ⇒ 404."""
        installation = self.get_object()
        if not voit_montants_vente(request.user):
            raise PermissionDenied({'detail': argent_chantier.MESSAGE_REFUS, 'code': 'droit_manquant'})
        return Response(argent_chantier.argent_du_chantier(installation, request.user))

    # api-fuzz-pr : le contrat publie la borne RÉELLE (``page >= 1``) ; un
    # ``page=0`` reste un 400 documenté, plus une requête « conforme » rejetée.
    @oa.extend_schema(parameters=[oa.q('page', {'type': 'integer', 'minimum': 1})],
                      responses={200: oa.OBJ, 400: oa.OBJ})
    @action(detail=True, methods=['get'], url_path='fil',
            permission_classes=[LectureDuModule])
    def fil(self, request, pk=None):
        installation = self.get_object()
        page = request.query_params.get('page') or '1'
        # CRITIQUE — chiffres ASCII seuls : « ² » passe ``isdigit`` mais pas ``int``.
        if not re.fullmatch(r'[0-9]+', page) or int(page) < 1:
            raise ValidationError({'page': 'Numéro de page attendu (1, 2, …).'})
        return Response(fil_chantier.fil_du_chantier(installation, request.user, page=int(page)))

    @oa.extend_schema(responses=oa.OBJ)
    @action(detail=False, methods=['get'], url_path='materiel',
            permission_classes=[LectureDuModule])
    def materiel(self, request):
        """ACHT1320 — Matériel de tous les chantiers (contrat
        ``contract_samples/chantiers_materiel.json``). Société + portée du
        ``get_queryset`` ; fenêtre bornée ; aucun prix."""
        return Response(materiel_chantiers.materiel_tous_chantiers(
            self.get_queryset(), request.user))

    @oa.extend_schema(parameters=[oa.qdv('debut')], responses={200: oa.OBJ, 400: oa.OBJ})
    @action(detail=False, methods=['get'], url_path='planning-semaine',
            permission_classes=[LectureDuModule],
            pagination_class=None)
    def planning_semaine(self, request):
        """ACHT1330 — équipes x jours, conflits, « À placer », charge. Lecture
        seule (planifier reste ``planifier-pose``). Défaut : le lundi courant."""
        debut = date_ou_400(request.query_params.get('debut'), 'debut')
        if debut is None:
            aujourd_hui = aujourd_hui_local()
            debut = aujourd_hui - datetime.timedelta(days=aujourd_hui.weekday())
        return Response(planning_semaine.planning_semaine(
            request.user.company, self.get_queryset(), request.user, debut))

    @oa.extend_schema(responses=oa.OBJ)
    @action(detail=True, methods=['get'], url_path='suivi-client',
            permission_classes=[LectureDuModule])
    def suivi_client(self, request, pk=None):
        """ACHT1370 — ce que voit le client (contrat ``chantier_suivi_client.json``),
        IDENTIQUE à la clé ``suivi_client`` du lien public, sauf l'adresse des
        photos (signée, dix minutes) ; autre société ou hors portée ⇒ 404."""
        from ..photos_client import apercu_du_bureau
        from ..suivi_client import suivi_client
        chantier = self.get_object()
        return Response(apercu_du_bureau(chantier, suivi_client(chantier)))

    @oa.extend_schema(responses=oa.OBJ)
    @action(detail=True, methods=['get'], url_path='documents-vente',
            permission_classes=[LectureDuModule])
    def documents_vente(self, request, pk=None):
        """D-CHL5-47 — devis accepté et reçu de l'acompte, sans aucun montant ;
        ``url`` ``null`` pour qui ne voit pas les montants de vente."""
        from ..documents_vente import documents_de_la_vente
        return Response({'documents': documents_de_la_vente(self.get_object(), request.user)})

    @oa.extend_schema(responses=oa.OBJ)
    @action(detail=True, methods=['get'], url_path='reception',
            permission_classes=[LectureDuModule])
    def reception(self, request, pk=None):
        """Lot 3 — ce que lit l'écran « Réception avec le client » : date de
        pose et équipe, signature, réserves (contrat
        ``chantier_reception.json``), pièces remises ; autre société ou hors portée ⇒ 404."""
        from core import passe_outre
        from ..depot_as_built import pieces_a_fournir
        from ..remise_client import acces_du_client, bloc_remise
        from ..selectors_recette import (
            pv_reception_signe, reception_du_chantier, retrait_disponible)
        from ..whatsapp_client import messages_de_reception
        installation = self.get_object()
        # ACHT1528 — la règle même de ``RetirerReserveView``.
        peut_retirer = (
            retrait_disponible() and self.peut_modifier_le_chantier(installation)
            and (passe_outre.est_directeur(request.user)
                 or not pv_reception_signe(installation)))
        # P410-04 / P411-02 — les gardes ET la portée des routes d'écriture (plus
        # étroite que la lecture : un équipier lit la fiche sans pouvoir l'écrire) :
        # l'écran n'offre « Lever » et « Ajouter » qu'à qui le serveur les acceptera.
        lues = {}
        peut_cocher = self.peut_remplir_le_chantier(installation) and (
            not installation.annule or passe_outre.est_directeur(request.user))
        lu = reception_du_chantier(installation)
        return Response({
            **lu,
            'messages_client': messages_de_reception(
                installation, lu['reserves'], request.user, request),
            'remise': bloc_remise(installation, peut_cocher),
            'acces_client': acces_du_client(installation, request.user),
            'pieces_a_fournir': pieces_a_fournir(
                installation, request.user,
                peut_modifier=self.peut_modifier_le_chantier(installation)),
            'peut_retirer_reserve': bool(peut_retirer),
            'peut_lever_reserve': la_route_ouvre(
                self, 'lever_reserve', request.user, installation, lues=lues),
            'peut_ajouter_reserve': la_route_ouvre(
                self, 'reserves', request.user, installation, lues=lues)})
