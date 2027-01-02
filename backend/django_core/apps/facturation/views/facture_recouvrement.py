"""VNT100 — recouvrement de la facture (relancer, aperçu de relance,
exclusion des relances, journaux de relances, d'e-mails et historique) :
actions de ``FactureViewSet`` portées par ``FactureRecouvrementActionsMixin``,
déplacées telles quelles depuis ``views/facture.py``. Aucune route dans
``urls.py`` : le routeur les découvre sur le viewset.
"""
from datetime import date

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from authentication.permissions import IsResponsableOrAdmin
from apps.ventes.gardes_lecture import LectureFactures  # ERR-ASEC11-LISTE-FACTURES
from apps.ventes.views import openapi_docs as D
from apps.ventes import openapi_shapes as SH
from apps.ventes.models import Facture, RelanceLog
from apps.ventes.serializers import EmailLogSerializer
from apps.facturation.serializers import (
    FactureActivitySerializer, FactureListeSerializer, FactureSerializer, RelanceLogSerializer,
    RelancerFactureSerializer,
)

from .facture_gardes import PeutEncaisser


class FactureRecouvrementActionsMixin:
    """Le suivi d'une créance : relances, journaux et historique."""

    @extend_schema(request=RelancerFactureSerializer,
                   responses={200: D.FactureRelancee, 502: SH.DetailResponse})  # AARG69
    @action(detail=True, methods=['post'], url_path='relancer',
            permission_classes=[IsResponsableOrAdmin])
    def relancer(self, request, pk=None):
        """Consigne une relance — l'envoi d'email est un OPT-IN explicite.

        AUD129 (PAY-4) : l'envoi était le DÉFAUT (``envoyer_email`` non fourni
        ⇒ email parti) alors que la modale annonce « Cette action journalise la
        relance (aucun envoi) » et que le lot poste ``{niveau}`` seul — une
        consignation en lot expédiait donc de vraies mises en demeure. Le
        défaut est désormais FALSE : il faut poster ``envoyer_email=true``
        (case « Envoyer l'email au client ») pour qu'un email parte.

        AUD129 (PAY-19) : le corps de l'email reprend la note saisie quand elle
        est renseignée (``note or lvl.message``) — elle n'était jusqu'ici
        écrite que dans le journal interne et perdue pour le destinataire.

        AUD131 (PAY-18) : l'action ne vérifiait NI ``statut`` NI ``montant_du``,
        alors que le cron exclut payee/annulee/brouillon — une facture déjà
        payée pouvait recevoir une mise en demeure. Elle partage désormais LE
        prédicat ``recouvrement.facture_relancable`` avec la liste des impayés
        et le beat, et son corps est validé par un serializer (un ``niveau``
        inexistant ou une ``prochaine_relance`` non-date ⇒ 400, plus jamais une
        relance consignée à vide ni une erreur base).

        Journalise une RelanceLog + fixe la prochaine date de relance. L'envoi
        passe par l'intégration configurable : NO-OP réseau sans clé (backend
        console), envoi réel via Brevo/SMTP quand configuré."""
        from apps.facturation.recouvrement import (
            ensure_default_followup_levels, facture_relancable,
        )
        # ACNC11 — facture relue SOUS VERROU : deux « Relancer » croisés se
        # suivent, le second voit la relance du premier.
        with transaction.atomic():
            facture = Facture.objects.select_for_update().get(
                pk=self.get_object().pk)
            # AUD131 — garde d'état AVANT toute écriture.
            ok, motif = facture_relancable(facture)
            if not ok:
                # ENF11 — payée, annulée, brouillon ou rien d'exigible : l'ÉTAT
                # de la facture s'oppose à la relance → 409.
                return Response({'detail': motif},
                                status=status.HTTP_409_CONFLICT)
            # Fondateur 05/10/2026 — les 3 niveaux par défaut existent toujours
            # (créés seulement si la société n'en a aucun) : le `niveau` posté
            # (ORDRE, cf. RelancerFactureSerializer) se résout donc toujours.
            ensure_default_followup_levels(facture.company)

            payload = RelancerFactureSerializer(
                data=request.data, context={'company': facture.company})
            payload.is_valid(raise_exception=True)
            donnees = payload.validated_data

            niveau = donnees.get('niveau')
            note = (donnees.get('note') or '').strip()
            lvl = payload.context.get('followup_level')
            # ACNC11 (C-ACNC-009) — rejeu le même jour au même niveau (sans niveau
            # posté : la dernière du jour) : la relance consignée est RENDUE (200),
            # ni 2e ligne, ni escalade, ni e-mail.
            deja = facture.relances.filter(date=date.today())
            if niveau is not None or lvl is not None:
                deja = deja.filter(niveau=niveau if niveau is not None else lvl.ordre)
            if deja.exists():
                data = FactureSerializer(facture, context={'request': request}).data
                data['email_log_id'] = None
                return Response(data)
            if niveau is None and lvl is None:
                # AFAC46 — sans niveau choisi, LE prochain niveau de la cadence
                # (le même que l'aperçu et le beat), jamais une relance hors
                # séquence.
                from apps.ventes.domain.recouvrement import prochain_niveau
                lvl, _tous = prochain_niveau(facture)
                niveau = lvl.ordre if lvl is not None else None
            niveau_nom = lvl.nom if lvl is not None else ''
            # AUD129 — envoi d'email en OPT-IN explicite (défaut : ne rien envoyer).
            # NO-OP réseau sans clé configurée.
            email_log_id = None
            if donnees.get('envoyer_email'):
                from apps.ventes.email_service import send_relance_email
                # AUD129 (PAY-19) — la note saisie prime sur le message générique
                # du niveau : sinon la personnalisation n'atteint jamais le client.
                email_log = send_relance_email(
                    facture, niveau_nom=niveau_nom,
                    message=(note or (lvl.message if lvl is not None else '')),
                    user=request.user, attach_pdf=True,  # AARG62
                    request=request)
                email_log_id = email_log.id
                from apps.ventes.scheduled import _email_parti
                if not _email_parti(email_log):  # AARG69 : niveau non consommé
                    return Response({'detail': "L'e-mail de relance n'est pas parti : aucune relance consignée.",
                                     'email_log_id': email_log_id}, status=status.HTTP_502_BAD_GATEWAY)
            RelanceLog.objects.create(
                company=facture.company, facture=facture, niveau=niveau or None,
                niveau_nom=niveau_nom, note=note, created_by=request.user)
            # Prochaine relance proposée si fournie, sinon laissée telle quelle.
            prochaine = donnees.get('prochaine_relance')
            if prochaine:
                facture.prochaine_relance = prochaine
                facture.save(update_fields=['prochaine_relance'])
            data = FactureSerializer(facture, context={'request': request}).data
            data['email_log_id'] = email_log_id
            return Response(data)

    @extend_schema(responses=D.RelanceApercuResponse)
    @action(detail=True, methods=['get'], url_path='relance-apercu',
            permission_classes=[IsResponsableOrAdmin])
    def relance_apercu(self, request, pk=None):
        """Fenêtre « Relancer » (fondateur, 05/10/2026) : niveau qui part
        maintenant (1 → 2 → 3 d'après le journal des relances) + aperçu EXACT
        de l'email (même rendu que l'envoi). Lecture seule — hormis la
        création, si la société n'en a aucun, des 3 niveaux par défaut.
        Contrat : ``contract_samples/facture_relance_apercu.json``."""
        from apps.facturation.recouvrement import apercu_relance
        facture = self.get_object()
        return Response(apercu_relance(facture, request))

    # ENF11 (nocturne 15/10) — hors du détail, les blocs de vente (VNT91) ne
    # sont pas servis : la réponse est celle de la LISTE (schéma sans eux).
    @extend_schema(request=D.ExclureRelanceRequest, responses=FactureListeSerializer)
    # ADRG2 (D-ASEC-VER-1) — suspendre la relance sans limite : geste
    # d'argent, comme la promesse de paiement (``encaisser``).
    @action(detail=True, methods=['post'], url_path='exclure-relance',
            permission_classes=[IsResponsableOrAdmin, PeutEncaisser])
    def exclure_relance(self, request, pk=None):
        """Bascule l'exclusion de la facture des listes d'impayés."""
        facture = self.get_object()
        corps = request.data
        if not isinstance(corps, dict):
            # api-fuzz-full 24/10 : corps publié objet ; une liste ou une chaîne
            # était lue comme {} et basculait l'exclusion en 200.
            raise ValidationError({'detail': 'Corps JSON objet attendu.'})
        exclu = corps.get('exclu', True)
        if not isinstance(exclu, bool):
            raise ValidationError({'exclu': ['Booléen attendu.']})
        facture.exclu_relances = exclu
        facture.save(update_fields=['exclu_relances'])
        return Response(FactureListeSerializer(facture).data)

    @extend_schema(responses=RelanceLogSerializer(many=True))
    @action(pagination_class=None, detail=True, methods=['get'], url_path='relances',
            permission_classes=[LectureFactures])
    def relances(self, request, pk=None):
        """Historique des relances consignées sur cette facture."""
        facture = self.get_object()
        return Response(
            RelanceLogSerializer(facture.relances.all(), many=True).data)

    @extend_schema(responses=EmailLogSerializer(many=True))
    @action(pagination_class=None, detail=True, methods=['get'], url_path='emails',
            permission_classes=[LectureFactures])
    def emails(self, request, pk=None):
        """Fil des emails (envoyés/reçus) consignés sur cette facture (N87/N88)."""
        from apps.ventes.serializers import EmailLogSerializer
        facture = self.get_object()
        return Response(
            EmailLogSerializer(facture.email_logs.all(), many=True).data)

    @extend_schema(responses=FactureActivitySerializer(many=True))
    @action(pagination_class=None, detail=True, methods=['get'], url_path='historique',
            permission_classes=[LectureFactures])
    def historique(self, request, pk=None):
        """Chatter de la facture : avoirs créés + paiements encaissés (qui,
        quand, montant). Lecture seule ; acteur et société posés côté serveur."""
        from apps.facturation.serializers import FactureActivitySerializer
        facture = self.get_object()
        return Response(
            FactureActivitySerializer(
                facture.activites.all(), many=True).data)
