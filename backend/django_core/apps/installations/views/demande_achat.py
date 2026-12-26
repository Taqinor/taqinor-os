"""Vues FG310 — demande d'achat (réquisition) → approbation.

``DemandeAchatViewSet`` : CRUD des réquisitions d'achat chantier + cycle de vie
(``soumettre`` / ``approuver`` / ``refuser`` / ``marquer_commandee``).
``DemandeAchatLigneViewSet`` : CRUD des lignes (produit catalogue OU désignation
libre). Lecture tout rôle, écriture responsable/admin ; APPROBATION réservée
responsable/admin (FG310 : la réquisition doit être approuvée avant de devenir un
BCF). Multi-tenant via ``TenantMixin`` : référence/société/created_by posés côté
serveur ; les FK liées (chantier/programme/fournisseur_suggere) sont validées
tenant. Cross-app : ``stock.Fournisseur`` / ``stock.Produit`` en string-FK.

SCA36 — pilote 3 du kit ``core.documents`` (dégradation gracieuse sans totaux).
Le viewset gagne le chatter générique ARC8 (``ChatterViewSetMixin`` :
``chatter/historique`` GET tout rôle + ``chatter/noter`` POST
responsable/admin) ; la numérotation passe EXPLICITEMENT par la primitive du
kit ``core.numbering`` (le shim ``apps.ventes.utils.references`` en était déjà
le ré-export bit-identique — format ``DA-YYYYMM-NNNN`` inchangé). Les actions
d'approbation et leurs gardes restent STRICTEMENT inchangées (moteur propre,
chemin ARC10 nommé) ; aucun PDF (document d'approbation interne).
"""

from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminRole, LectureDuModule, IsResponsableOrAdmin,
)
from core.conflit_etat import ConflitEtat
from core.documents import TransitionRefusee
from core.numbering import create_with_reference
from core.viewsets import CompanyScopedModelViewSet

from apps.records.views import ChatterViewSetMixin

from ..models import (
    DemandeAchat, DemandeAchatLigne, EtapeApprobationAchat,
    RegleApprobationAchat,
)
from ..permissions import PeutApprouverDemandeAchat, la_route_accepte
from ..portee_demandes_achat import demande_lue, demandes_lues, lignes_lues
from ..serializers import (
    DemandeAchatSerializer, DemandeAchatLigneSerializer,
    EtapeApprobationAchatSerializer, RegleApprobationAchatSerializer,
)
from . import _openapi as oa

import logging

#: Une erreur de ligne de l'import CSV : ``{ligne, erreur}`` (jamais une chaîne).


def _erreur_ligne_csv():
    # Une instance NEUVE par usage : un champ enfant lié deux fois porte déjà
    # son `source` et drf-spectacular refuse alors le `child=` (génération KO).
    # `oa.body` mémorise l'INSTANCE par nom (composant stable) : on instancie
    # sa classe à chaque usage.
    return type(oa.body(
        'ImportLignesErreur', ligne=oa.i(required=True), erreur=oa.s(required=True)))()


logger = logging.getLogger(__name__)

# SCA36 — 'chatter_historique' est une lecture (patron flotte : le
# get_permissions maison prime sur les permission_classes d'@action du mixin).
READ_ACTIONS = ['list', 'retrieve', 'chatter_historique',
                'etapes_approbation']


def _check_tenant(serializer, company, field):
    cid = getattr(company, 'id', None)
    obj = serializer.validated_data.get(field)
    if obj is not None and getattr(obj, 'company_id', None) != cid:
        raise ValidationError({field: 'Objet inconnu pour cette société.'})


def _exiger_brouillon(demande):
    """ACHT12 (C-ACHT-010) — LA garde unique : une demande d'achat se fige
    dès sa soumission (le montant soumis à la règle d'approbation et au budget
    est celui qui est commandé). Lignes (création, modification,
    suppression, import CSV) et en-tête ne s'écrivent qu'en BROUILLON ;
    sinon 409 (état figé) en français, sans écriture."""
    if demande is None or demande.statut == DemandeAchat.Statut.BROUILLON:
        return
    libelle = demande.get_statut_display().lower()
    raise ConflitEtat({'detail': (
        f'Demande {libelle} : figée, elle ne se modifie plus.')})


#: ACHT12 — seul champ d'en-tête modifiable hors brouillon (épingle terrain).
CHAMPS_ENTETE_LIBRES = frozenset({'epinglee'})

#: Les écritures de la liste dont chaque ligne dit si le compte les a.
ECRITURES_SERVIES = ('soumettre', 'approuver', 'refuser', 'approuver_etape',
                     'rejeter_etape', 'generer_bcf')


def _toucher_demande(demande):
    """ACHT15 (C-ACHT-014) — toute modification de ligne rafraîchit
    `DemandeAchat.date_modification` : la purge NTP2P35 (brouillons non
    retouchés) n'archive jamais une demande activement éditée."""
    if demande is not None and demande.pk:
        DemandeAchat.objects.filter(pk=demande.pk).update(
            date_modification=timezone.now())


def _notifier_demandeur_decision(da, approuvee):
    """VX213 (c) — bord RETOUR : notifie le DEMANDEUR (``created_by``) de la
    décision d'approbation de sa réquisition (motif inclus si refus).

    Best-effort (ne lève jamais) : émettre la notification ne doit jamais
    casser la transition d'approbation. No-op si aucun demandeur. Le corps
    reste CLIENT-SAFE — aucun montant (jamais dérivé de ``prix_achat``) : la
    décision porte sur la référence + l'objet, pas sur un prix d'achat interne.
    La société est celle de la DA (jamais issue d'une requête)."""
    demandeur = getattr(da, 'created_by', None)
    if demandeur is None or not getattr(demandeur, 'pk', None):
        return
    try:
        from apps.notifications.services import notify
        from apps.notifications.types_evenements import EventType
        if approuvee:
            titre = f"Demande d'achat approuvée — {da.reference}"
            corps = f"Votre demande « {da.objet} » ({da.reference}) a été approuvée."
        else:
            titre = f"Demande d'achat refusée — {da.reference}"
            corps = f"Votre demande « {da.objet} » ({da.reference}) a été refusée."
            if da.motif_refus:
                corps += f" Motif : {da.motif_refus}"
        # CHT7 — `/installations/demandes-achat` est un 404 réel (route
        # `/chantiers/demandes-achat`) ; `?demande=` n'est lu par AUCUN écran
        # (DemandesAchatList.jsx ne lit que `chantier`/`intervention`) — WIR176
        # interdit un paramètre que rien ne consomme, on part donc sans lui.
        notify(
            demandeur, EventType.DA_DECIDEE, titre, body=corps,
            link='/chantiers/demandes-achat',
            company=da.company)
    except Exception:  # pragma: no cover - défensif
        logger.warning("notifier demandeur decision : échec ignoré, comportement dégradé", exc_info=True)


class _RefusGenererBcf(Exception):
    """AAPV28 — refus de ``generer-bcf`` levé DANS la transaction (rollback),
    porteur de la réponse servie."""

    def __init__(self, response):
        super().__init__(response.data)
        self.response = response


@oa.listing(p0=oa.qs('statut'), p1=oa.qi('chantier'), p2=oa.qi('programme'),
            p3=oa.qs('archivees'))
class DemandeAchatViewSet(oa.CorpsObjetMixin, oa.JsonOnlyMixin, ChatterViewSetMixin,
                          CompanyScopedModelViewSet):
    """FG310 — réquisitions d'achat. Lecture tout rôle, écriture
    responsable/admin. Référence anti-collision + société + `created_by` posés
    serveur ; chantier/programme/fournisseur_suggere validés tenant. Filtrable
    par `statut`, `chantier`, `programme`. Cycle de vie via les actions.
    SCA36 — chatter générique (`chatter/historique`, `chatter/noter`) via le
    kit ; approbations inchangées."""
    queryset = DemandeAchat.objects.select_related(
        'chantier', 'programme', 'fournisseur_suggere',
        'approuvee_par', 'created_by').prefetch_related('lignes__produit').all()
    serializer_class = DemandeAchatSerializer

    def get_permissions(self):
        # NTP2P36 — `approuver-etape` exige EN PLUS le code fin
        # `approuver_demande_achat` (le viewset a son propre `get_permissions`
        # branché sur `self.action` : un `permission_classes=` posé sur le
        # décorateur `@action` serait écrasé par ce branchement, d'où la garde
        # DEDANS plutôt que sur `@action`).
        # ACHT54 — `approuver` (décision directe) relève du même code fin que
        # `approuver-etape` ; `generer-bcf` CRÉE un BCF : `achats_commander`
        # (patron ASTK17 du viewset BCF stock).
        # AAPV32 — refuser / rejeter-etape : même droit que l'approbation ;
        # marquer-commandee : `achats_commander`, comme generer-bcf.
        if self.action in ('approuver_etape', 'approuver', 'refuser',
                           'rejeter_etape'):
            return [IsResponsableOrAdmin(), PeutApprouverDemandeAchat()]
        if self.action in ('generer_bcf', 'marquer_commandee'):
            return [IsResponsableOrAdmin(),
                    HasPermissionOrLegacy('achats_commander')()]
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = demandes_lues(super().get_queryset(), self.request.user)
        params = self.request.query_params
        for key, col in (('statut', 'statut'),
                         ('chantier', 'chantier_id'),
                         ('programme', 'programme_id')):
            val = params.get(key)
            if val:
                qs = qs.filter(**{col: val})
        # NTP2P35 — la liste ACTIVE masque les brouillons archivés par la tâche
        # planifiée ; `?archivees=1` les montre (et eux SEULS) sans que rien
        # n'ait été supprimé. Les vues de détail (`retrieve`) et les actions
        # gardent l'accès à une demande archivée : elle reste consultable.
        if self.action == 'list':
            voulu = params.get('archivees') in ('1', 'true', 'True')
            qs = qs.filter(archivee=voulu)
        return qs

    # La liste dit ce que ce compte peut écrire : `peut_creer` sur l'enveloppe,
    # `ecritures` par demande (faux ⇔ la route répond 403). Les gardes ne
    # regardent que le compte et la portée est la société, déjà celle de la
    # page : un seul jugement par page. L'état de la demande (409) n'est pas jugé.
    def get_paginated_response(self, data):
        reponse = super().get_paginated_response(data)
        if self.action == 'list':
            vue, user = type(self), self.request.user
            reponse.data['peut_creer'] = la_route_accepte(vue, 'create', user)
            ecritures = {
                cle: la_route_accepte(vue, cle, user) for cle in ECRITURES_SERVIES}
            for ligne in reponse.data['results']:
                ligne['ecritures'] = dict(ecritures)
        return reponse

    def _check_all_tenant(self, serializer):
        company = self.request.user.company
        _check_tenant(serializer, company, 'chantier')
        _check_tenant(serializer, company, 'programme')
        _check_tenant(serializer, company, 'fournisseur_suggere')

    def perform_create(self, serializer):
        company = self.request.user.company
        self._check_all_tenant(serializer)

        def _save(reference):
            return serializer.save(
                company=company, created_by=self.request.user,
                reference=reference)

        create_with_reference(DemandeAchat, 'DA', company, _save)

    def perform_update(self, serializer):
        self._check_all_tenant(serializer)
        # ACHT12 — hors brouillon, seul `epinglee` reste modifiable.
        if set(serializer.validated_data) - CHAMPS_ENTETE_LIBRES:
            _exiger_brouillon(serializer.instance)
        serializer.save(company=self.request.user.company)

    @oa.extend_schema(request=None)
    @action(detail=True, methods=['post'])
    def soumettre(self, request, pk=None):
        """FG310 — soumet la demande pour approbation (brouillon → soumise).

        NTP2P2 — instancie en outre le plan d'approbation (N étapes
        séquentielles) si une ``RegleApprobationAchat`` active couvre le
        montant estimé. Sans règle : aucune étape, comportement historique.

        NTP2P4 — contrôle budgétaire (société) AVANT tout changement d'état :
        si le budget restant de la société ne couvre pas la demande, la
        soumission est refusée (400) — sauf dérogation autorisée par la règle
        d'approbation. Inactif par défaut."""
        from .. import services

        da = self.get_object()
        if da.statut not in (DemandeAchat.Statut.BROUILLON,
                             DemandeAchat.Statut.SOUMISE):
            # ENF11 : statut courant = état stocké, pas une saisie invalide.
            return Response(
                {'detail': "Seule une demande brouillon peut être soumise."},
                status=status.HTTP_409_CONFLICT)
        regle = services.resoudre_regle_approbation_achat(da)
        try:
            services.controler_budget_demande_achat(da, regle=regle)
        except services.BudgetAchatError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        # AUD819 — la transition passe par la table TRANSITIONS du kit
        # (``core.documents.changer_statut``) : garde + événement bus.
        try:
            # ACHT15 — une demande qui quitte le brouillon n'est plus
            # « abandonnée » : elle sort de l'archive (liste active).
            services.appliquer_statut_document(
                da, DemandeAchat.Statut.SOUMISE, user=request.user,
                champs={'archivee': False, 'date_archivage': None})
        except TransitionRefusee as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_409_CONFLICT)
        services.lancer_workflow_approbation_achat(da, regle=regle)
        return Response(self.get_serializer(da).data)

    @oa.extend_schema(responses=EtapeApprobationAchatSerializer(many=True))
    @action(pagination_class=None, detail=True, methods=['get'], url_path='etapes-approbation')
    def etapes_approbation(self, request, pk=None):
        """NTP2P2 — plan d'approbation de la demande (étapes séquentielles)."""
        da = self.get_object()
        etapes = da.etapes_approbation.select_related(
            'approbateur', 'regle').order_by('niveau', 'id')
        return Response(EtapeApprobationAchatSerializer(etapes, many=True).data)

    @oa.extend_schema(request=oa.body('DecisionEtapeAchatRequete', etape=oa.i(), commentaire=oa.s()))
    @action(detail=True, methods=['post'], url_path='approuver-etape')
    def approuver_etape(self, request, pk=None):
        """NTP2P2 — approuve l'étape courante du plan d'approbation. Quand la
        DERNIÈRE étape est validée, la demande bascule ``approuvee``."""
        from .. import services
        return self._decider_etape(request, services.approuver_etape_achat)

    @oa.extend_schema(request=oa.body('DecisionEtapeAchatRequete', etape=oa.i(), commentaire=oa.s()))
    @action(detail=True, methods=['post'], url_path='rejeter-etape')
    def rejeter_etape(self, request, pk=None):
        """NTP2P2 — rejette l'étape courante : la demande bascule ``refusee``
        et les étapes restantes sont annulées."""
        from .. import services
        return self._decider_etape(request, services.rejeter_etape_achat)

    # ENF11 (nocturne 15/10) — les refus des actions de cycle ci-dessous (statut,
    # étape, plan, lignes, transition) dépendent de l ÉTAT : 409, plus 400.
    def _decider_etape(self, request, operation):
        """Résout l'étape visée (corps ``etape``, sinon la prochaine en
        attente), SCOPÉE à la demande courante, puis applique la décision."""
        from .. import services

        da = self.get_object()
        corps = oa.corps_objet(request)
        etape_id = corps.get('etape')
        commentaire = corps.get('commentaire') or ''
        # ENF11 : un `etape` non entier ou un `commentaire` non texte = 400.
        etape_invalide = bool(etape_id) and (
            isinstance(etape_id, bool) or not isinstance(etape_id, int))
        if etape_invalide or not isinstance(commentaire, str):
            return Response(
                {'detail': "`etape` (entier) et `commentaire` (texte) attendus."},
                status=status.HTTP_400_BAD_REQUEST)
        if etape_id:
            etape = (da.etapes_approbation.filter(pk=etape_id).first()
                     if 0 < etape_id <= oa.ID_MAX else None)
            if etape is None:  # ENF47 : demande existante, étape absente = 409 (ENF40)
                return Response(
                    {'detail': 'Étape inconnue pour cette demande.'},
                    status=status.HTTP_409_CONFLICT)
        else:
            etape = services.prochaine_etape_approbation_achat(da)
            if etape is None:
                return Response(
                    {'detail': "Aucune étape d'approbation en attente."},
                    status=status.HTTP_409_CONFLICT)
        try:
            operation(etape, approbateur=request.user, commentaire=commentaire)
        except services.ApprobationAchatError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_409_CONFLICT)
        da.refresh_from_db()
        if da.statut in (DemandeAchat.Statut.APPROUVEE,
                         DemandeAchat.Statut.REFUSEE):
            _notifier_demandeur_decision(
                da, approuvee=da.statut == DemandeAchat.Statut.APPROUVEE)
        return Response(self.get_serializer(da).data)

    @oa.extend_schema(request=None)
    @action(detail=True, methods=['post'])
    def approuver(self, request, pk=None):
        """FG310 — approuve la demande (soumise → approuvée), prérequis avant
        transformation en BCF. Trace l'approbateur + la date.

        NTP2P2 — refusée tant qu'une étape du plan d'approbation reste en
        attente : la demande ne passe ``approuvee`` que quand TOUTES les étapes
        requises sont validées (via ``approuver-etape``)."""
        from .. import services

        da = self.get_object()
        if da.statut != DemandeAchat.Statut.SOUMISE:
            return Response(
                {'detail': "Seule une demande soumise peut être approuvée."},
                status=status.HTTP_409_CONFLICT)
        if services.workflow_approbation_achat_actif(da):
            return Response(
                {'detail': "Un plan d'approbation est en cours : validez les "
                           "étapes via « approuver-etape »."},
                status=status.HTTP_409_CONFLICT)
        # AUD819 — transition GARDÉE par la table TRANSITIONS + événement bus.
        try:
            services.verifier_separation_taches_achat(da, request.user)  # AAPV32
            services.appliquer_statut_document(
                da, DemandeAchat.Statut.APPROUVEE, user=request.user,
                champs={'approuvee_par': request.user,
                        'date_decision': timezone.now(),
                        'motif_refus': None})
        except (TransitionRefusee, services.ApprobationAchatError) as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_409_CONFLICT)
        # DA-EVENT-VIEWSET (NTP2P38) — ce chemin direct (sans plan
        # d'approbation) contourne `services.approuver_etape_achat`, qui émet
        # déjà l'événement à la dernière étape : sans cet appel, une demande
        # approuvée SANS étapes n'émettait jamais `demande_achat_approuvee`.
        services.emettre_demande_achat_approuvee(da, user=request.user)
        _notifier_demandeur_decision(da, approuvee=True)
        return Response(self.get_serializer(da).data)

    @oa.extend_schema(request=oa.body('RefusDemandeAchatRequete', motif_refus=oa.s()))
    @action(detail=True, methods=['post'])
    def refuser(self, request, pk=None):
        """FG310 — refuse la demande (soumise → refusée) avec un motif."""
        from .. import services

        da = self.get_object()
        if da.statut != DemandeAchat.Statut.SOUMISE:
            return Response(
                {'detail': "Seule une demande soumise peut être refusée."},
                status=status.HTTP_409_CONFLICT)
        # AUD819 — transition GARDÉE par la table TRANSITIONS + événement bus.
        motif = (request.data.get('motif_refus') or '').strip() or None
        try:
            services.appliquer_statut_document(
                da, DemandeAchat.Statut.REFUSEE, user=request.user,
                champs={'approuvee_par': request.user,
                        'date_decision': timezone.now(),
                        'motif_refus': motif})
        except TransitionRefusee as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_409_CONFLICT)
        # NTP2P2 — un refus direct annule les étapes encore en attente (pas
        # de plan d'approbation orphelin sur une demande refusée).
        da.etapes_approbation.filter(
            statut=EtapeApprobationAchat.Statut.EN_ATTENTE
        ).update(statut=EtapeApprobationAchat.Statut.REJETE,
                 decision_le=timezone.now())
        # NTP2P4/ACHT13 — l'enveloppe budgétaire engagée est rendue par le
        # point d'écriture du statut (`appliquer_statut_document`), commun à
        # tous les chemins de refus.
        _notifier_demandeur_decision(da, approuvee=False)
        return Response(self.get_serializer(da).data)

    @oa.extend_schema(request=None)
    @action(detail=True, methods=['post'])
    def marquer_commandee(self, request, pk=None):
        """FG310 — marque la demande comme commandée (approuvée → commandée),
        une fois le BCF émis. Garde : seule une demande APPROUVÉE peut l'être."""
        from .. import services

        da = self.get_object()
        if da.statut != DemandeAchat.Statut.APPROUVEE:
            return Response(
                {'detail': "Seule une demande approuvée peut être marquée "
                           "commandée."},
                status=status.HTTP_409_CONFLICT)
        # AUD819 — transition GARDÉE par la table TRANSITIONS + événement bus.
        try:
            services.appliquer_statut_document(
                da, DemandeAchat.Statut.COMMANDEE, user=request.user)
        except TransitionRefusee as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_409_CONFLICT)
        return Response(self.get_serializer(da).data)

    def _gardes_generer_bcf(self, da, request):
        """YPROC5 — gardes de ``generer-bcf`` relues sous verrou : renvoie
        ``(fournisseur, lignes)`` ou lève ``_RefusGenererBcf``."""
        from django.apps import apps as django_apps

        def refus(corps, code=status.HTTP_409_CONFLICT):
            raise _RefusGenererBcf(Response(corps, status=code))
        if da.statut != DemandeAchat.Statut.APPROUVEE:
            refus({'detail': "Seule une demande approuvée peut générer un BCF."})
        if da.bon_commande_id:
            refus({'detail': 'Cette demande a déjà un BCF lié.'})
        fournisseur_id = request.data.get('fournisseur') or (
            da.fournisseur_suggere_id)
        if not fournisseur_id:
            refus({'detail': 'Aucun fournisseur (ni suggéré, ni fourni).'})
        fournisseur = django_apps.get_model('stock', 'Fournisseur').objects.filter(
            id=fournisseur_id, company=request.user.company).first()
        if fournisseur is None:
            refus({'fournisseur': 'Fournisseur inconnu pour cette société.'},
                  status.HTTP_404_NOT_FOUND)
        # XPUR16 — les lignes sans produit catalogue sont reportées en
        # désignation libre (jamais ignorées : couverture complète de la DA).
        lignes = [
            (ligne.produit_id, ligne.designation or
             (ligne.produit.nom if ligne.produit_id else ''),
             ligne.quantite, ligne.prix_estime)
            for ligne in da.lignes.select_related('produit').all()
        ]
        if not lignes:
            refus({'detail': 'Cette demande ne contient aucune ligne.'})
        return fournisseur, lignes

    @oa.extend_schema(request=oa.body('GenererBcfRequete', fournisseur=oa.i()))
    @action(detail=True, methods=['post'], url_path='generer-bcf')
    def generer_bcf(self, request, pk=None):
        """YPROC5 — convertit les lignes de la DA APPROUVÉE en BCF brouillon
        chez le fournisseur choisi (corps, défaut `fournisseur_suggere`).
        Idempotent : une DA déjà commandée avec un BCF lié est refusée."""
        from django.db import transaction
        from apps.stock.services import creer_bcf_depuis_lignes
        from .. import services

        pk_da = self.get_object().pk
        # AAPV28 — réserver sa place AVANT de créer : DA relue sous verrou,
        # passée « commandée » avant le BCF ; tout refus annule l'ensemble.
        try:
            with transaction.atomic():
                da = DemandeAchat.objects.select_for_update().get(pk=pk_da)
                fournisseur, lignes = self._gardes_generer_bcf(da, request)
                services.appliquer_statut_document(
                    da, DemandeAchat.Statut.COMMANDEE, user=request.user)
                # ACHT11 — le chantier de la DA suit le BCF (réception réservée).
                bon = creer_bcf_depuis_lignes(
                    company=request.user.company, user=request.user,
                    fournisseur=fournisseur, lignes=lignes,
                    note=f'Généré depuis {da.reference}',
                    chantier_origine=da.chantier)
                da.bon_commande = bon
                da.save(update_fields=['bon_commande'])
        except _RefusGenererBcf as refus:
            return refus.response
        except (ValueError, TransitionRefusee) as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_409_CONFLICT)
        # NTP2P4 — l'engagement devient RÉALISÉ (le BCF est passé).
        services.consommer_budget_demande_achat(da, bon_commande_id=bon.pk)
        return Response(self.get_serializer(da).data)

    @oa.extend_schema(
        request=oa.body('ImporterLignesCsvRequete', fichier=oa.serializers.FileField()),
        responses={
            (200, 'application/json'): oa.body(
                'ImportLignesResultat', importees=oa.i(required=True), lignes_creees=oa.ints(required=True),
                erreurs=oa.lst(child=_erreur_ligne_csv(), required=True)),
            (201, 'application/json'): oa.body(
                'ImportLignesResultat', importees=oa.i(required=True), lignes_creees=oa.ints(required=True),
                erreurs=oa.lst(child=_erreur_ligne_csv(), required=True)),
        },
    )
    @action(parser_classes=oa.UPLOAD_PARSERS, detail=True, methods=['post'], url_path='importer-lignes-csv')
    def importer_lignes_csv(self, request, pk=None):
        """NTP2P40 — Import CSV en masse de ``DemandeAchatLigne``.

        Corps multipart : fichier ``fichier`` (ou ``csv``). Colonnes
        attendues (en-tête, ordre libre) : ``designation``, ``sku``
        (optionnel — résout un produit catalogue de la société),
        ``quantite``, ``prix_estime``. Chaque ligne est validée
        INDÉPENDAMMENT — une ligne invalide est reportée dans ``erreurs``
        SANS bloquer les autres (rapport ligne par ligne, jamais tout ou
        rien). ACHT12 — seule une DA BROUILLON accepte un import (une DA
        soumise est figée)."""
        import csv
        import io

        da = self.get_object()
        # ACHT12 — une demande soumise est figée : import en brouillon seul.
        _exiger_brouillon(da)

        fichier = request.FILES.get('fichier') or request.FILES.get('csv')
        if fichier is None:
            return Response(
                {'fichier': "Le fichier 'fichier' est obligatoire."},
                status=status.HTTP_400_BAD_REQUEST)

        try:
            texte = fichier.read().decode('utf-8-sig')
        except UnicodeDecodeError:
            return Response(
                {'fichier': 'Encodage invalide (UTF-8 attendu).'},
                status=status.HTTP_400_BAD_REQUEST)

        reader = csv.DictReader(io.StringIO(texte))
        if reader.fieldnames is None:
            return Response(
                {'fichier': 'Fichier CSV vide ou sans en-tête.'},
                status=status.HTTP_409_CONFLICT)  # ENF11 : fichier lisible mais inexploitable
        entetes = {(h or '').strip().lower(): h for h in reader.fieldnames}

        from django.apps import apps as django_apps
        produit_model = django_apps.get_model('stock', 'Produit')
        company = request.user.company

        creees = []
        erreurs = []
        for numero, row in enumerate(reader, start=2):  # 1 = en-tête
            def _val(cle):
                col = entetes.get(cle)
                return (row.get(col) or '').strip() if col else ''

            designation = _val('designation')
            sku = _val('sku')
            quantite_brute = _val('quantite')
            prix_brut = _val('prix_estime')

            produit = None
            if sku:
                produit = produit_model.objects.filter(
                    company=company, sku=sku).first()
                if produit is None:
                    erreurs.append(
                        {'ligne': numero,
                         'erreur': f"SKU inconnu pour cette société : {sku}"})
                    continue
            if not designation and produit is None:
                erreurs.append(
                    {'ligne': numero,
                     'erreur': 'Ni désignation ni SKU renseigné.'})
                continue
            # ACHT11 — chaque ligne est validée par le serializer de ligne
            # (survivant unique des bornes quantité/prix : NaN, Infinity,
            # négatif, hors format → erreur nommée, jamais de 500).
            ser = DemandeAchatLigneSerializer(data={
                'demande': da.pk,
                'produit': produit.pk if produit else None,
                'designation': designation or None,
                'quantite': quantite_brute or '0',
                'prix_estime': prix_brut or '0',
            })
            try:
                valide, refus = ser.is_valid(), ser.errors
            except ConflitEtat as exc:  # règle d'ensemble de la ligne : erreur nommée
                valide, refus = False, exc.detail
            if not valide:
                detail = '; '.join(
                    str(m) for msgs in refus.values()
                    for m in (msgs if isinstance(msgs, (list, tuple))
                              else [msgs]))
                erreurs.append({'ligne': numero, 'erreur': detail})
                continue
            ligne = ser.save()
            creees.append(ligne.id)

        if creees:
            _toucher_demande(da)  # ACHT15
        return Response({
            'importees': len(creees),
            'lignes_creees': creees,
            'erreurs': erreurs,
        }, status=status.HTTP_201_CREATED if creees else status.HTTP_200_OK)


class RegleApprobationAchatViewSet(oa.JsonOnlyMixin, CompanyScopedModelViewSet):
    """NTP2P2 — CRUD des règles d'approbation d'achat (seuil de montant +
    périmètre chantier/programme optionnel). Lecture tout rôle, écriture
    responsable/admin. Société posée serveur ; chantier/programme validés
    tenant. Filtrable par `actif`, `chantier`, `programme`."""
    queryset = RegleApprobationAchat.objects.select_related(
        'chantier', 'programme').all()
    serializer_class = RegleApprobationAchatSerializer

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [LectureDuModule()]
        # AAPV34 — écriture des règles : Administrateur seul (patron
        # SeuilApprobationBCFViewSet).
        return [IsAdminRole()]

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        actif = params.get('actif')
        if actif in ('0', 'false', 'False'):
            qs = qs.filter(actif=False)
        elif actif in ('1', 'true', 'True'):
            qs = qs.filter(actif=True)
        for key, col in (('chantier', 'chantier_id'),
                         ('programme', 'programme_id')):
            val = params.get(key)
            if val:
                qs = qs.filter(**{col: val})
        return qs

    def _check_all_tenant(self, serializer):
        company = self.request.user.company
        _check_tenant(serializer, company, 'chantier')
        _check_tenant(serializer, company, 'programme')

    def perform_create(self, serializer):
        self._check_all_tenant(serializer)
        super().perform_create(serializer)

    def perform_update(self, serializer):
        self._check_all_tenant(serializer)
        super().perform_update(serializer)


@oa.listing(p0=oa.qi('demande'))
class DemandeAchatLigneViewSet(oa.JsonOnlyMixin, viewsets.ModelViewSet):
    """FG310 — lignes de demande d'achat. La ligne n'a pas de `company` propre :
    le scope société passe par la demande parente (`demande__company`).
    Filtrable par `demande`. Lecture tout rôle, écriture responsable/admin."""
    queryset = DemandeAchatLigne.objects.select_related(
        'demande', 'produit').all()
    serializer_class = DemandeAchatLigneSerializer

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.company_id:
            qs = qs.filter(demande__company=user.company)
        elif not user.is_superuser:
            qs = qs.none()
        qs = lignes_lues(qs, user)
        demande = self.request.query_params.get('demande')
        if demande:
            qs = qs.filter(demande_id=demande)
        return qs

    def _check_parent(self, serializer):
        company = self.request.user.company
        demande = serializer.validated_data.get('demande')
        if demande is not None and not demande_lue(demande, self.request.user):
            raise ValidationError(
                {'demande': 'Demande inconnue pour cette société.'})
        produit = serializer.validated_data.get('produit')
        if produit is not None and getattr(
                produit, 'company_id', None) != getattr(company, 'id', None):
            raise ValidationError(
                {'produit': 'Produit inconnu pour cette société.'})

    def perform_create(self, serializer):
        self._check_parent(serializer)
        _exiger_brouillon(serializer.validated_data.get('demande'))
        ligne = serializer.save()
        _toucher_demande(ligne.demande)

    def perform_update(self, serializer):
        self._check_parent(serializer)
        ancienne = serializer.instance.demande
        _exiger_brouillon(ancienne)
        _exiger_brouillon(serializer.validated_data.get('demande'))
        ligne = serializer.save()
        _toucher_demande(ancienne)
        if ligne.demande_id != ancienne.pk:
            _toucher_demande(ligne.demande)

    def perform_destroy(self, instance):
        demande = instance.demande
        _exiger_brouillon(demande)
        instance.delete()
        _toucher_demande(demande)
