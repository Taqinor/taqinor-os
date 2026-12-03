import logging

from rest_framework import filters, status
from rest_framework.decorators import action
from rest_framework.response import Response

from authentication.permissions import (
    IsAnyRole, LectureDuModule, IsResponsableOrAdmin, IsAdminRole, HasPermissionOrLegacy, codes_du_module,
)
from core.viewsets import CompanyScopedModelViewSet
from apps.roles.permissions import DroitDeLaGrille, droits_de_la_grille  # ASEC75
from django.utils import timezone

from .. import activity
from ..models import Installation, Intervention, TypeIntervention, Reserve
from ..serializers import (
    InstallationSerializer,
    InterventionSerializer,
    InstallationActivitySerializer,
    ChantierChecklistItemSerializer,
    PhotoChecklistMetaSerializer,
)
from .. import energy_report
from ..services import create_installation_from_devis, ensure_checklist_items
from . import _openapi as oa
from .assistant import ChantierAssistantMixin  # copilote vague 2 (CHTA)
from .intervention import dispatch_prefetches
from apps.records.serializers import AttachmentSerializer
from ..serializers_commissioning import (
    CommissioningRecordSerializer, HandoverPackSerializer,
)

logger = logging.getLogger(__name__)

#: Plafond publié de ``tarif_jour`` (MAD/jour) de la synthèse de coût.
_TARIF_JOUR_MAX = 1_000_000

#: ``hors_reseau`` de ``regime-suggestion`` : valeurs publiées (= lues).
_VRAI_REGIME = ('1', 'true', 'oui', 'yes')
_DRAPEAUX_REGIME = ['', '0', 'false', 'non', 'no', *_VRAI_REGIME]

READ_ACTIONS = ['list', 'retrieve']
WRITE_ACTIONS = ['create', 'update', 'partial_update']

# Types d'intervention par défaut (clés = Intervention.Type), tous « système ».
_DEFAULT_TYPES_INTERVENTION = [
    ('pose', 'Pose'),
    ('raccordement', 'Raccordement'),
    ('mise_en_service', 'Mise en service'),
    ('controle', 'Contrôle'),
    ('depannage', 'Dépannage'),
]


# AUD316 — `_STATUT_DATE_FIELD`, `_stamp_statut_dates`,
# `_apply_stock_statut_effects` et `_apply_reception_handover` ont MIGRÉ vers
# `apps/installations/services.py` : la chaîne d'effets d'un changement de
# statut n'est plus appelable « à la carte » depuis une vue. Le seul point
# d'écriture de `Installation.statut` est `services.changer_statut_chantier`,
# et les trois vues ci-dessous en sont des ADAPTATEURS.


# AUD304 — SEUIL DE SUPPRESSION d'un chantier. Au-delà de « Planifié » dans
# l'entonnoir canonique, le chantier porte des pièces qui ne se reconstituent
# pas : recette IEC 62446-1 (`CommissioningRecord`), pack de remise
# (`HandoverPack`), jalons de projet, documents et interventions — TOUS en
# `on_delete=CASCADE`. La suppression est donc refusée (409) à partir de
# « En cours » ; en deçà (Signé / Matériel commandé / Planifié, et les statuts
# hérités qui s'y rabattent) elle reste autorisée pour nettoyer une saisie.
_STATUTS_SUPPRESSION_AUTORISEE = frozenset({
    Installation.Statut.SIGNE,
    Installation.Statut.MATERIEL_COMMANDE,
    Installation.Statut.PLANIFIE,
})


def raison_blocage_suppression_chantier(inst):
    """AUD304 — message FR de blocage de la suppression, ou None si permise."""
    canon = Installation.canonical_statut(inst.statut)
    if canon in _STATUTS_SUPPRESSION_AUTORISEE:
        return None
    libelle = dict(Installation.Statut.choices).get(inst.statut, inst.statut)
    return (
        f"Chantier « {libelle} » : la suppression est refusée au-delà de "
        "l'étape « Planifié » — elle emporterait en cascade la fiche de "
        "recette, le pack de remise, les jalons, les documents et les "
        "interventions du chantier. Annulez le chantier (motif obligatoire) "
        "plutôt que de le supprimer.")


# Le directeur peut tout (règle fondateur du 03/12/2026) — le seuil AUD304
# ci-dessus est un gel PAR STATUT : une règle de l'équipe, que le Directeur
# passe outre (``apps.audit.passe_outre``). Ce qui suit ne se passe JAMAIS
# outre, parce que ce n'est pas un statut mais la cohérence du stock, du parc
# et des actes : supprimer le chantier laisserait des sorties de stock, des
# équipements ou des actes engagés rattachés à un chantier disparu.

def _quantite_lisible(qte):
    """« 3 » plutôt que « 3.00 », « 2,5 » pour une quantité décimale."""
    texte = f'{qte.normalize():f}' if hasattr(qte, 'normalize') else str(qte)
    return texte.replace('.', ',')


def message_actes_engages(actes):
    """Refus d'un chantier dont des actes du dossier contractuel sont émis ou
    signés (``documents.proteger_actes_engages``) : NOMME les actes et dit
    quoi faire. ``actes`` : les instances que porte le ``ProtectedError``
    (lues par leurs seuls attributs : aucun import du modèle)."""
    noms = []
    for acte in sorted(actes, key=lambda a: getattr(a, 'pk', 0) or 0):
        libelle_type = (acte.get_type_display()
                        if hasattr(acte, 'get_type_display') else '')
        statut = (acte.get_statut_display().lower()
                  if hasattr(acte, 'get_statut_display') else '')
        nom = ' — '.join(p for p in (getattr(acte, 'reference', '') or '',
                                     libelle_type) if p) or str(acte)
        noms.append(f'{nom} ({statut})' if statut else nom)
    return (
        'Ce chantier porte des actes du dossier contractuel émis ou signés : '
        f"{', '.join(noms)}. Ils ne se suppriment pas avec lui : rouvrez "
        "d'abord chacun d'eux depuis le dossier contractuel du chantier (un "
        "acte signé ne se rouvre que par le Directeur), puis supprimez le "
        "chantier — ou annulez le chantier pour tout conserver.")


#: Seul modèle dont la protection retient un chantier (``on_delete`` =
#: ``documents.proteger_actes_engages``) ; lu par son étiquette, jamais importé.
_LABEL_ACTE = 'documents.ActeContractuel'


def _que_des_actes(objets):
    objets = list(objets or [])
    return bool(objets) and all(
        getattr(getattr(o, '_meta', None), 'label', '') == _LABEL_ACTE
        for o in objets)


def _actes_engages(inst):
    """Actes émis/signés qui refuseraient la suppression, lus par un essai à
    blanc du collecteur de Django (rien n'est supprimé) — la règle reste
    celle de ``documents.proteger_actes_engages``, jamais recopiée ici."""
    from django.db import router
    from django.db.models import ProtectedError
    from django.db.models.deletion import Collector
    collecteur = Collector(using=router.db_for_write(Installation, instance=inst))
    try:
        collecteur.collect([inst])
    except ProtectedError as exc:
        return [o for o in exc.protected_objects
                if getattr(getattr(o, '_meta', None), 'label', '') == _LABEL_ACTE]
    return []


def raisons_suppression_impossible(inst):
    """Raisons NON franchissables de supprimer un chantier, Directeur compris :
    matériel sorti du stock pour lui et pas revenu, équipements du parc
    rattachés, actes du dossier contractuel émis ou signés. Chacune nomme ce
    qui retient et le geste qui le lève. Liste vide : rien ne retient."""
    from ..services import materiel_sorti_non_retourne
    raisons = []
    sorti = materiel_sorti_non_retourne(inst)
    if sorti:
        detail = ', '.join(f'{_quantite_lisible(qte)} × {libelle}'
                           for libelle, qte in sorti)
        raisons.append(
            "Du matériel est sorti du stock pour ce chantier et n'y est pas "
            f"revenu ({detail}) : enregistrez son retour au stock (« Retour "
            "de matériel » du chantier) avant de le supprimer — ou annulez le "
            "chantier si ce matériel est posé chez le client.")
    nb_equipements = inst.equipements.count()
    if nb_equipements:
        raisons.append(
            f"{nb_equipements} équipement(s) du parc (numéros de série, "
            "garanties) sont rattachés à ce chantier : retirez-les du parc "
            "depuis leur fiche avant de supprimer le chantier — ou annulez le "
            "chantier pour les garder.")
    actes = _actes_engages(inst)
    if actes:
        raisons.append(message_actes_engages(actes))
    return raisons


def _existe(inst, accesseur):
    """Fiche liée en un-à-un (recette, pack de remise…) présente ?"""
    from django.core.exceptions import ObjectDoesNotExist
    try:
        return getattr(inst, accesseur) is not None
    except ObjectDoesNotExist:
        return False


def _compter(morceaux, nombre, un, plusieurs):
    if nombre:
        morceaux.append(f'{nombre} {un if nombre == 1 else plusieurs}')


def effet_suppression_chantier(inst):
    """La conséquence annoncée au Directeur avant son oui
    (``passe_outre_effet``) : ce qui disparaît avec le chantier, ce qui en est
    seulement détaché, et ce qui ne bouge pas."""
    part = []
    _compter(part, inst.interventions.count(), 'intervention', 'interventions')
    for accesseur, libelle in (('commissioning_record', 'la fiche de recette'),
                               ('recette_pompage', 'la recette pompage'),
                               ('handover_pack', 'le pack de remise')):
        if _existe(inst, accesseur):
            part.append(libelle)
    _compter(part, inst.jalons.count(), 'jalon', 'jalons')
    _compter(part, inst.inst_documents.count(),
             'document de projet', 'documents de projet')
    _compter(part, inst.livraisons.count(), 'livraison', 'livraisons')
    _compter(part, inst.retours_materiel.count(),
             'retour de matériel', 'retours de matériel')
    _compter(part, inst.reservations.filter(active=True, consomme=False).count(),
             'réservation de stock (libérée)', 'réservations de stock (libérées)')
    _compter(part, inst.reserves_chantier.count(), 'réserve', 'réserves')
    _compter(part, inst.actes_contractuels.count(),
             'acte brouillon ou annulé du dossier contractuel',
             'actes brouillons ou annulés du dossier contractuel')
    if (_existe(inst, 'production_warranty')
            or inst.production_readings.exists()):
        part.append('la garantie et les relevés de production (supervision)')
    part.append("l'historique du chantier")
    detaches = []
    _compter(detaches, inst.tickets.count(), 'ticket SAV', 'tickets SAV')
    _compter(detaches, inst.contrats_maintenance.count(),
             'contrat de maintenance', 'contrats de maintenance')
    _compter(detaches, inst.bons_commande_livraison_directe.count()
             + inst.bons_commande_besoin_origine.count(),
             'bon de commande fournisseur', 'bons de commande fournisseur')
    _compter(detaches, inst.demandes_achat.count(),
             "demande d'achat", "demandes d'achat")
    _compter(detaches, inst.dossiers_reglementaires_ventes.count(),
             'dossier réglementaire', 'dossiers réglementaires')
    texte = (f"Le chantier {inst.reference} sera supprimé définitivement, "
             f"avec {', '.join(part)}.")
    if detaches:
        texte += (f" Resteront, détachés de tout chantier : "
                  f"{', '.join(detaches)}.")
    return texte + (" Le devis, ses factures et ses paiements ne changent "
                    "pas ; les mouvements déjà passés restent au journal de "
                    "stock.")


def _lecteur_sans_code_installations(user):
    """APFS105 — rôle fin non administrateur sans aucun code ``installations``
    (jumeau de ``ventes/views/ligne_devis.py::_lecteur_sans_code_ventes``)."""
    if (getattr(user, 'is_superuser', False) or getattr(user, 'is_admin_role', False)
            or not getattr(user, 'role_id', None)):
        return False
    return not (codes_du_module('installations') & set(user.role.permissions or []))


def seed_types_intervention(company):
    if company is None or TypeIntervention.objects.filter(company=company).exists():
        return
    for i, (cle, libelle) in enumerate(_DEFAULT_TYPES_INTERVENTION):
        TypeIntervention.objects.get_or_create(
            company=company, cle=cle,
            defaults={'libelle': libelle, 'ordre': i, 'protege': True})

# NOTE: ce module fait partie du découpage de l'ancien views.py monolithe
# (un module par ressource). Comportement et symboles inchangés : le
# package __init__ ré-exporte toutes les vues publiques.


@oa.listing(
    p0=oa.qs('annule'),
    p1=oa.qs('art33'),
    p2=oa.qs('dossier_statut'),
    p3=oa.qs('mine'),
    p4=oa.qs('parc'),
    p5=oa.qs('regime'),
    p6=oa.qs('statut'),
    p7=oa.qs('type_installation'),
    p8=oa.qi('technicien'),
)
class InstallationViewSet(ChantierAssistantMixin, oa.JsonOnlyMixin, CompanyScopedModelViewSet):
    """Chantiers + historique « chatter ». Tout est scopé à la société du
    user ; l'acteur et la société sont posés côté serveur, jamais lus du corps.
    """
    queryset = Installation.objects.select_related(
        'client', 'devis', 'lead', 'technicien_responsable',
    ).prefetch_related(
        # F3 — l'InterventionSerializer imbriqué lit l'installation liée (réf,
        # client, devis), la camionnette et le technicien : on précharge pour
        # éviter un N+1 sur la liste des chantiers.
        'interventions__installation__client',
        'interventions__installation__devis',
        'interventions__camionnette',
        'interventions__technicien',
        # ERR-APRF37-INTERVENTIONS-IMBRIQUEES — idem pour ce que le même
        # sérialiseur lit par intervention : sa société (shot-list), sa
        # préparation (+ lignes), ses réserves ouvertes et son équipe, via les
        # préchargements des écrans de dispatch. Les photos se chargent d'un
        # coup dans `paginate_queryset`.
        'interventions__company',
        *dispatch_prefetches('interventions__'),
        # Parc — l'état de garantie agrégé (parc_garantie_etat) lit les
        # équipements posés du système : on précharge pour éviter un N+1.
        'equipements',
        # AUD323 — `InstallationSerializer.get_checklist_completion` fait
        # `obj.checklist.all()` PAR chantier : sans ce préchargement, l'écran
        # liste/planification tirait une requête `ChantierChecklistItem`
        # supplémentaire par chantier (300 chantiers actifs = 300 requêtes,
        # latence croissant linéairement avec le portefeuille).
        'checklist',
    ).all()
    serializer_class = InstallationSerializer
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = [
        'reference', 'client__nom', 'client__prenom', 'site_ville',
        # N9 — recherche aussi par référence du devis lié et par installateur.
        'devis__reference', 'technicien_responsable__username',
    ]
    ordering_fields = ['reference', 'date_creation', 'date_pose_prevue', 'statut']
    ordering = ['-date_creation']

    def paginate_queryset(self, queryset):
        page = super().paginate_queryset(queryset)
        if page is not None and self.action == 'list':
            # ERR-APRF37-INTERVENTIONS-IMBRIQUEES — pièces jointes de TOUTES
            # les interventions de la page en une requête (la shot-list lit
            # les photos de chacune) ; `page` est déjà une liste évaluée.
            from ..field_services import precharger_photos
            precharger_photos(
                interv for chantier in page
                for interv in chantier.interventions.all())
        return page

    def get_queryset(self):
        qs = super().get_queryset()
        # Portée de visibilité (Feature F) : un rôle restreint ne voit que les
        # chantiers qu'il a créés ou dont il est le technicien responsable /
        # ceux de son équipe. 'all' → inchangé.
        # ACHT27 — même sélecteur que la synchro terrain (`field_sync`).
        # ERR-CHT-TECH-CHANTIER-404 — en LECTURE d'UNE fiche (retrieve), le
        # technicien d'une intervention voit aussi son chantier ; listes,
        # calendrier et Gantt et l'écriture restent bornés (ACHT50/ACHT79).
        # Société bornée (Intervention de SA société), Exists sans doublon.
        from django.db.models import Exists, OuterRef, Q
        from rest_framework.permissions import SAFE_METHODS
        from core.scoping import visible_user_ids
        from ..selectors import scoper_chantiers
        user = self.request.user
        portee = scoper_chantiers(qs, user)
        if _lecteur_sans_code_installations(user):
            # APFS105 (D-APFS-4) — entré par l'octroi ``ventes_voir`` : les
            # chantiers des devis de SA portée seulement.
            from core.scoping import scope_queryset
            portee = scope_queryset(qs, user, ['devis__created_by'])
        elif (self.request.method in SAFE_METHODS
                and getattr(self, 'action', None) == 'retrieve'
                and visible_user_ids(user) is not None):
            assignee = Intervention.objects.filter(
                installation=OuterRef('pk'), technicien=user,
                company_id=user.company_id)
            portee = qs.filter(
                Q(pk__in=portee.values('pk')) | Q(Exists(assignee)))
        qs = portee
        params = self.request.query_params
        statut = params.get('statut')
        technicien = params.get('technicien')
        type_inst = params.get('type_installation')
        if statut:
            qs = qs.filter(statut=statut)
        if technicien:
            qs = qs.filter(technicien_responsable_id=technicien)
        if type_inst:
            qs = qs.filter(type_installation=type_inst)
        # N9 — « Mes chantiers » : ceux dont l'utilisateur courant est
        # l'installateur responsable (résolu côté serveur, jamais du corps).
        if params.get('mine') in ('1', 'true', 'only'):
            qs = qs.filter(technicien_responsable=self.request.user)
        # Annulé = drapeau, pas une étape (comme « Perdu »). Par défaut on
        # montre tout ; ?annule=only / ?annule=sans pour filtrer côté UI.
        annule = params.get('annule')
        if self.action == 'list':
            if annule == 'only':
                qs = qs.filter(annule=True)
            elif annule == 'sans':
                qs = qs.filter(annule=False)
        # N41/N42 — filtres dossier réglementaire loi 82-21 / Article 33.
        if params.get('regime'):
            qs = qs.filter(regime_8221=params.get('regime'))
        if params.get('dossier_statut'):
            qs = qs.filter(dossier_statut=params.get('dossier_statut'))
        if params.get('art33') in ('1', 'true', 'only'):
            qs = qs.filter(art33_regularisation=True)
        # N8 — parc installé : systèmes réceptionnés/clôturés, actifs, non
        # annulés (statuts hérités « mise_en_service » inclus via la map).
        if params.get('parc') in ('1', 'true', 'only'):
            parc_statuts = [
                Installation.Statut.RECEPTIONNE,
                Installation.Statut.CLOTURE,
                Installation.Statut.MISE_EN_SERVICE,
            ]
            qs = qs.filter(statut__in=parc_statuts, parc_actif=True, annule=False)
        return qs

    def get_permissions(self):
        # ASEC11-revue — passage devis → chantier : « Créer le chantier »
        # (DevisList, onglet Devis du CRM) et la liste « à facturer » relèvent
        # du geste COMMERCIAL. Depuis ASEC11, IsResponsableOrAdmin est résolu
        # au module `installations`, que Commercial / Commercial responsable /
        # Admin Ventes ne portent pas → 403. On garde ces deux actions par le
        # code ventes que ces rôles détiennent (`ventes_creer`), sans leur
        # ouvrir les autres écritures du chantier.
        # ACHT55 — recette-pompage / recette / reserves / pack-remise : lecture
        # tout rôle, ÉCRITURE (POST) au rôle chantier — fini les gardes
        # inline `user.is_responsable` (vrai dès qu'UN code d'écriture existe
        # dans N'IMPORTE quel module : Admin RH / Commercial terrain passaient).
        if (self.action in ('recette_pompage', 'recette', 'reserves',
                            'pack_remise')
                and self.request.method not in ('GET', 'HEAD', 'OPTIONS')):
            # ASEC89 — et la grille « Gérer » (``installation_gerer``), comme ASEC75.
            return [IsResponsableOrAdmin(), DroitDeLaGrille('installation_gerer')()]
        if self.action == 'commander_besoin':
            # ACHT54 — crée un BCF : `achats_commander` en plus du module.
            return [IsResponsableOrAdmin(),
                    HasPermissionOrLegacy('achats_commander')()]
        if self.action == 'planifier_pose':  # CHTA5 — date + technicien + intervention de pose.
            return [IsResponsableOrAdmin(), DroitDeLaGrille('installation_gerer')(),
                    DroitDeLaGrille('intervention_gerer')(),
                    DroitDeLaGrille('technicien_assign', champ='technicien')()]
        if self.action == 'creer_depuis_devis':
            return [(IsResponsableOrAdmin
                     | HasPermissionOrLegacy('ventes_creer'))()]
        if self.action == 'a_facturer':
            return [(IsAdminRole | HasPermissionOrLegacy('ventes_creer'))()]
        if self.action in READ_ACTIONS + [
            'historique', 'besoin_materiel', 'approvisionnement', 'checklist',
            'regime_suggestion',
            'rapport_energie',
            # FG74 — Gantt multi-chantier (lecture seule).
            'gantt',
            # FG75 — relevés de toiture / drone (lecture).
            'releves',
            # FG70 — fiche de remise de garantie (lecture).
            'remise_garantie',
            # FG77 — contrôle de préparation avant pose (lecture).
            'readiness',
            # CH2 — parcours d'étapes + état des gates (lecture).
            'etapes',
            # CH3 — fiche de recette IEC 62446-1 (lecture ; POST auto-gardé).
            'recette',
            # AGR608 — recette pompage (lecture ; POST auto-gardé).
            'recette_pompage',
            # CH4 — pack de remise client (lecture ; POST auto-gardé).
            'pack_remise',
            # CIQ628 — réserves du chantier (lecture ; POST auto-gardé).
            'reserves',
            'etat_assistant', 'liste_assistant',  # copilote vague 2 (CHTA2/3) — lectures de l'assistant.
            # ACAL589 — plan de pose du calepinage retenu (lecture terrain, « Ma journée »).
            'plan_pose',
        ]:
            return [LectureDuModule()]
        elif self.action in WRITE_ACTIONS + [
            'noter', 'mise_en_service',
            'annuler', 'reactiver', 'commander_besoin', 'cocher_checklist',
            # NTMOB11 — métadonnées (géoloc/horodatage) d'une photo de checklist.
            'checklist_photo',
            # NTMOB16 — signature client sur le bon de livraison chantier.
            'signer_client',
            # CH2 — avancement d'étape (gates appliqués côté service).
            'avancer_etape',
            # FG75 — ajout / suppression de relevés.
            'ajouter_releve', 'supprimer_releve',
            # FG79 — scaffold interventions standard.
            'creer_interventions_standard',
            # ZSTK11 — réservation stock explicite (mode manuel).
            'reserver_stock',
            # CIQ628 — levée d'une réserve du chantier.
            'lever_reserve',
            # CIQ629 — réception définitive.
            'reception_definitive',
            # CIQ633 — import en lot des numéros de série.
            'series_lot',
        ]:  # ASEC75 — écritures du chantier : ``installation_gerer`` (grille).
            # ADRG99 — (ré)affecter le technicien responsable : ``technicien_assign``.
            affecter = [DroitDeLaGrille('technicien_assign', champ='technicien_responsable')]
            return [IsResponsableOrAdmin(), DroitDeLaGrille('installation_gerer')()] + droits_de_la_grille(
                self, create=affecter, update=affecter, partial_update=affecter)
        elif self.action == 'destroy':
            return [IsAdminRole()]
        return [IsAdminRole()]

    def destroy(self, request, *args, **kwargs):
        """AUD304 — garde de statut sur la suppression d'un chantier.

        Sans elle, DRF appelait `instance.delete()` nu : un chantier
        RÉCEPTIONNÉ se supprimait en 204 et sa recette IEC 62446-1, son pack
        de remise, ses jalons, documents et interventions partaient en cascade
        sans trace ni restauration possible. Le patron est celui de
        `UsageGuardedDestroyMixin` (409 + message FR) ; la ligne AuditLog est
        déjà posée par le signal générique (`Installation` est dans
        `apps.audit.signals.TRACKED_MODELS`), on ne la double donc pas.

        Le directeur peut tout (règle fondateur du 03/12/2026) — au-delà de
        « Planifié », le refus est un gel PAR STATUT : il revient au
        Directeur marqué ``passe_outre`` avec, en ``passe_outre_effet``, ce
        qui disparaît avec le chantier ; sur son oui (en-tête), le chantier
        est supprimé par le même chemin que pour les premières étapes, et le
        passe-outre est inscrit au journal. AVANT de le lui proposer, les
        raisons NON franchissables (matériel sorti non revenu, équipements du
        parc, actes émis ou signés) refusent en 409 sans marque : elles nomment
        ce qui retient et le geste qui le lève. Un acte émis ou signé qui
        retient le chantier (``proteger_actes_engages``) est nommé dans le
        refus, à toute étape."""
        from django.db import transaction
        from django.db.models import ProtectedError
        from apps.audit import passe_outre
        from core.conflit_etat import ConflitEtat

        inst = self.get_object()
        raison = raison_blocage_suppression_chantier(inst)
        effet = None
        if raison and passe_outre.est_directeur(request.user):
            bloquantes = raisons_suppression_impossible(inst)
            if bloquantes:
                raise ConflitEtat({'detail': ' '.join(bloquantes),
                                   'raisons': bloquantes})
            effet = effet_suppression_chantier(inst)
        libelle = dict(Installation.Statut.choices).get(inst.statut, inst.statut)
        try:
            with transaction.atomic():
                if raison:
                    # Refusé (409, marqué pour le Directeur) sans passe-outre
                    # accordé ; sinon la ligne de journal est écrite dans la
                    # MÊME transaction que la suppression.
                    passe_outre.franchir(
                        {'detail': raison}, request=request, objet=inst,
                        action='delete', effet=effet,
                        geste=(f"Suppression du chantier {inst.reference} au "
                               f"statut « {libelle} » (client "
                               f"{inst.client_id or '—'})"),
                        changes=[
                            {'field': 'reference', 'old': inst.reference,
                             'new': None},
                            {'field': 'statut', 'old': inst.statut,
                             'new': None},
                            {'field': 'client', 'old': inst.client_id,
                             'new': None},
                        ])
                self.perform_destroy(inst)
        except ProtectedError as exc:
            if not _que_des_actes(exc.protected_objects):
                raise  # autre protection : le 409 générique de core.exceptions
            raise ConflitEtat(
                {'detail': message_actes_engages(exc.protected_objects)})
        return Response(status=status.HTTP_204_NO_CONTENT)

    def perform_create(self, serializer):
        # CAD177 — la référence est attribuée côté serveur (`CHT-…`, même
        # numérotation que `creer-depuis-devis`). Avant, ce chemin POST nu
        # laissait `reference=''` : le 2e chantier créé ainsi dans la même
        # société violait l'unicité (company, reference) → IntegrityError,
        # HTTP 500 (vu en e2e-full nocturne, E-INSTALL-3).
        from apps.ventes.utils.references import create_with_reference
        company = self.request.user.company

        def _save(reference):
            # ACHT2 (D-ACHT-2) — un chantier NAÎT « Signé » quel que soit le
            # corps : le statut n'avance ensuite que pas à pas, par
            # `changer_statut_chantier` (gardes + effets de chaque étape).
            return serializer.save(company=company, reference=reference,
                                   statut=Installation.Statut.SIGNE)

        create_with_reference(Installation, 'CHT', company, _save)
        inst = serializer.instance
        inst.created_by = self.request.user
        fields = ['created_by']
        # N66 — installateur par défaut configuré, si aucun n'a été fourni.
        if not inst.technicien_responsable_id:
            from ..services import default_installer_for
            default = default_installer_for(inst.company)
            if default is not None:
                inst.technicien_responsable = default
                fields.append('technicien_responsable')
        inst.save(update_fields=fields)
        activity.log_creation(inst, self.request.user)

    def perform_update(self, serializer):
        """ADAPTATEUR (AUD316) — aucune logique métier de statut ici.

        Le PATCH générique écrit les champs ordinaires, puis DÉLÈGUE tout
        changement de `statut` à `services.changer_statut_chantier`, seul
        porteur de la chaîne de gardes ET de la chaîne d'effets (elle était
        divergente entre les 3 chemins d'écriture). La méthode est ATOMIQUE :
        une transition refusée ne laisse jamais les autres champs du même
        PATCH écrits en base — le comportement d'avant, où les gates
        tournaient avant la sauvegarde."""
        from django.db import transaction
        from core.conflit_etat import ConflitEtat
        from rest_framework.exceptions import PermissionDenied
        from ..services import (
            TransitionRefusee, changer_statut_chantier, est_directeur,
            verifier_reouverture_cloture,
        )

        old = Installation.objects.get(pk=serializer.instance.pk)
        # Le statut ne passe PAS par le serializer : il est retiré du payload
        # validé et confié au service — c'est ce qui fait de ce dernier le SEUL
        # point d'écriture de `Installation.statut`.
        nouveau_statut = serializer.validated_data.pop('statut', None)
        motif_override = (self.request.data.get('motif_override_acompte')
                          or '').strip()
        motif_reouverture = (self.request.data.get('motif_reouverture')
                             or '').strip()
        # CIQ621 — dérogation Directeur (motif) aux travaux sans convention.
        motif_derogation_8221 = (
            self.request.data.get('motif_derogation_8221') or '').strip()
        if 'custom_data' in serializer.validated_data:  # ACSV113
            from ..jalon_reception import CLE_RECEPTION_DEFAITE as cle
            cd = {k: v for k, v in (serializer.validated_data['custom_data'] or {}).items() if k != cle}
            cd.update({k: v for k, v in (old.custom_data or {}).items() if k == cle})
            serializer.validated_data['custom_data'] = cd
        with transaction.atomic():
            # ACNC31 — état « avant » relu SOUS VERROU (deux PATCH croisés : le
            # second voit la transition du premier) ; l'instance du sérialiseur
            # repart de la ligne verrouillée, jamais d'une copie périmée.
            old = Installation.objects.select_for_update().get(pk=serializer.instance.pk)
            serializer.instance.refresh_from_db()
            super().perform_update(serializer)
            inst = serializer.instance
            # Le directeur peut tout (03/12/2026) — champs gelés d'un chantier
            # clôturé modifiés sur passe-outre (le sérialiseur l'a accordé) :
            # une ligne au journal, ancien → nouveau, dans cette transaction.
            gel_franchi = getattr(serializer, 'passe_outre_gel_cloture', None)
            if gel_franchi:
                from apps.audit import passe_outre
                passe_outre.tracer(
                    inst, ('Modification des champs gelés du chantier clôturé '
                           f'{inst.reference}'),
                    request=self.request, changes=gel_franchi)
            # VX213 (b) — handoff AVAL : réassigner un chantier à un NOUVEAU
            # technicien le notifie (diff pré/post). Best-effort, ne lève
            # jamais ; uniquement sur un vrai changement de titulaire.
            if (inst.technicien_responsable_id
                    and inst.technicien_responsable_id
                    != old.technicien_responsable_id):
                from ..services import _notifier_chantier_assigne
                _notifier_chantier_assigne(inst, inst.technicien_responsable)
            # ACHT48 — date de réception CORRIGÉE sur un chantier déjà réceptionné :
            # le parc SAV repart de la même date que le pack de remise.
            from ..services import recaler_parc_apres_correction_reception
            recaler_parc_apres_correction_reception(
                inst, old.date_reception, self.request.user)
            if inst.client_id != old.client_id:
                from apps.documents.builders import aligner_partage_portail_chantier  # ACSV96
                aligner_partage_portail_chantier(inst)
            if nouveau_statut is None or nouveau_statut == old.statut:
                # Pas de transition : le chatter trace les autres champs.
                activity.log_changes(old, inst, self.request.user)
                return
            # AUD326 — la distinction 403 (autorité) / 400 (motif manquant)
            # est une décision HTTP : elle reste dans l'adaptateur, la RÈGLE
            # elle-même vit dans le service.
            raison_reouverture = verifier_reouverture_cloture(
                old, nouveau_statut, self.request.user, motif_reouverture)
            if (raison_reouverture and motif_reouverture
                    and not est_directeur(self.request.user)):
                raise PermissionDenied(raison_reouverture)
            try:
                changer_statut_chantier(
                    inst, nouveau_statut, self.request.user,
                    motif_override_acompte=motif_override,
                    motif_reouverture=motif_reouverture,
                    motif_derogation_8221=motif_derogation_8221,
                    # Instantané d'AVANT la sauvegarde des autres champs : le
                    # diff du chatter doit les voir, et les gates doivent
                    # s'évaluer sur l'état d'avant (comportement historique).
                    etat_avant=old)
            except TransitionRefusee as exc:
                # CI #997 api-fuzz : refus d'ÉTAT (machine d'états, gates,
                # verrou) = 409, corps toujours rangé sous `statut`.
                raise ConflitEtat({'statut': exc.raisons})

    @oa.extend_schema(
        request=oa.body('CreerChantierDepuisDevisRequete', devis=oa.idf(True)),
        responses={200: InstallationSerializer, 201: InstallationSerializer},
    )
    @action(detail=False, methods=['post'], url_path='creer-depuis-devis',
            permission_classes=[IsResponsableOrAdmin])
    def creer_depuis_devis(self, request):
        """Crée un chantier pré-rempli depuis un devis accepté. Si un chantier
        existe déjà pour ce devis, le RETOURNE (jamais de doublon)."""
        from apps.ventes.selectors import get_devis_by_pk, is_devis_accepte
        company = request.user.company
        devis = get_devis_by_pk(oa.id_entier(
            oa.corps_objet(request).get('devis'), 'devis'))
        if devis is None or devis.company_id != company.id:
            return Response({'detail': 'Devis inconnu.'},
                            status=status.HTTP_404_NOT_FOUND)
        if not is_devis_accepte(devis):
            return Response(
                {'detail': 'Le devis doit être « Accepté » pour créer le chantier.'},
                status=status.HTTP_409_CONFLICT)
        # AUD316 — `create_installation_from_devis` journalise ELLE-MÊME la
        # création au chatter (les 3 chemins — API, ce bouton, et l'événement
        # `devis_accepted` — l'obtiennent donc identiquement). Ne PAS rappeler
        # `log_creation` ici : ce serait une seconde ligne « Chantier créé ».
        inst, created = create_installation_from_devis(
            devis, request.user, company)
        data = InstallationSerializer(inst, context={'request': request}).data
        data['created'] = created
        return Response(
            data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    @oa.extend_schema(
        parameters=[
            oa.qnombre('kwc', mini=0), oa.qnombre('kw_ac', mini=0),
            oa.qs('niveau', enum=['', *Installation.NiveauTension.values]),
            oa.qs('hors_reseau', enum=_DRAPEAUX_REGIME),
            oa.qs('type_installation',
                  enum=['', *Installation.TypeInstallation.values])],
        responses=oa.OBJ,
    )
    @action(detail=False, methods=['get'], url_path='regime-suggestion',
            permission_classes=[IsAnyRole])
    def regime_suggestion(self, request):
        """N43 — régime loi 82-21 suggéré pour une puissance (kWc), via les
        seuils éditables de la société. ?kwc=<nombre>. Défaut modifiable.

        AGR602 — ``&hors_reseau=1`` : installation non raccordée → régime
        « déclaration hors réseau » (loi 82-21, art. 3), sans seuil.

        CIQ613 — noyau sourcé (``core.reglementaire``) : ``&kw_ac=`` (kW AC
        des onduleurs), ``&niveau=bt|mt``, ``&type_installation=`` ; un
        chantier ``industriel`` à puissance inconnue → ``a_qualifier``."""
        from ..regime import suggest_for_company, regime_thresholds
        from ..models import Installation
        # api-fuzz full : chaque paramètre publié est lu STRICTEMENT (nombre
        # >= 0, énumérations) : « false » ou -1e308 passaient en silence.
        kwc = oa.nombre_requete(request, 'kwc', mini=0)
        hors_reseau = oa.choix_requete(
            request, 'hors_reseau', _DRAPEAUX_REGIME) in _VRAI_REGIME
        company = request.user.company
        code = suggest_for_company(
            kwc, company, hors_reseau=hors_reseau,
            kw_ac=oa.nombre_requete(request, 'kw_ac', mini=0),
            niveau=oa.choix_requete(
                request, 'niveau', Installation.NiveauTension.values),
            type_installation=oa.choix_requete(
                request, 'type_installation',
                Installation.TypeInstallation.values))
        label = dict(Installation.Regime8221.choices).get(code, code)
        seuil_decl, seuil_anre = regime_thresholds(company)
        return Response({
            'code': code, 'label': label,
            'seuil_declaration_kwc': seuil_decl,
            'seuil_anre_kwc': seuil_anre,
        })

    @oa.extend_schema(responses=InstallationActivitySerializer(many=True))
    @action(pagination_class=None, detail=True, methods=['get'], url_path='historique',
            permission_classes=[IsAnyRole])
    def historique(self, request, pk=None):
        inst = self.get_object()
        return Response(
            InstallationActivitySerializer(inst.activites.all(), many=True).data)

    @oa.extend_schema(request=oa.NoterRequete, responses={201: InstallationActivitySerializer})
    @action(detail=True, methods=['post'], url_path='noter',
            permission_classes=[IsResponsableOrAdmin])
    def noter(self, request, pk=None):
        inst = self.get_object()
        body = oa.corps_valide(oa.NoterRequete, request)['body'].strip()
        act = activity.log_note(inst, request.user, body)
        return Response(InstallationActivitySerializer(act).data,
                        status=status.HTTP_201_CREATED)

    @oa.extend_schema(
        request=oa.body(
            'MiseEnServiceRequete',
            date_mise_en_service=oa.d(),
            mes_pv_notes=oa.s(null=True),
            mes_production_test=oa.dec(null=True),
            mes_tension=oa.dec(null=True),
        ),
        responses=InstallationSerializer,
    )
    @action(detail=True, methods=['post'], url_path='mise-en-service',
            permission_classes=[IsResponsableOrAdmin])
    def mise_en_service(self, request, pk=None):
        """Enregistre la mise en service : date, PV/notes, valeurs mesurées
        optionnelles, et passe le statut au canonique « Réceptionné » (ACSV20 :
        jamais la valeur héritée ``mise_en_service``, que les lecteurs bruts
        — taux d'attache, intégrité — ne voient pas).

        NOTE — point d'accroche FUTUR : c'est ici que démarrera la garantie
        une fois qu'un registre d'équipements (n° de série) existera. Aucune
        logique de garantie n'est construite maintenant (modèle absent).

        ADAPTATEUR (AUD316) — ce chemin recopiait une PARTIE seulement de la
        cascade du PATCH : il n'écrivait ni la note « Chantier réceptionné… »,
        ni le rappel de facturation du solde (YSERV7). Il délègue désormais à
        `services.changer_statut_chantier`, qui applique la chaîne intégrale.
        """
        from ..services import TransitionRefusee, changer_statut_chantier

        inst = self.get_object()
        data = oa.corps_objet(request)  # ENF11 : `[]` en corps -> 400, jamais 500
        # Les champs de mise en service accompagnent la transition : ils sont
        # écrits par le service, dans le MÊME `save()` que le statut.
        champs = {}
        if data.get('date_mise_en_service'):
            # ACSV114 — ISO et jamais dans le futur (400 avant toute écriture).
            try:
                d = oa.serializers.DateField().run_validation(data['date_mise_en_service'])
            except oa.serializers.ValidationError as exc:
                raise oa.serializers.ValidationError({'date_mise_en_service': exc.detail})
            if d > timezone.localdate():
                raise oa.serializers.ValidationError({'date_mise_en_service': 'Date future refusée.'})
            champs['date_mise_en_service'] = d
        if 'mes_pv_notes' in data:
            champs['mes_pv_notes'] = data.get('mes_pv_notes')
        if data.get('mes_production_test') not in (None, ''):
            champs['mes_production_test'] = data['mes_production_test']
        if data.get('mes_tension') not in (None, ''):
            champs['mes_tension'] = data['mes_tension']
        try:
            changer_statut_chantier(
                inst, Installation.Statut.RECEPTIONNE, request.user,
                champs_supplementaires=champs)
        except TransitionRefusee as exc:  # ERR-ENF11 : refus d'état = 409
            return Response(
                {'detail': 'Étape bloquée par un gate.',
                 'raisons': exc.raisons},
                status=status.HTTP_409_CONFLICT)
        # Note de chatter explicite incluant les valeurs mesurées (production /
        # tension) quand elles sont renseignées — pas seulement la date.
        mesures = []
        if inst.mes_production_test not in (None, ''):
            mesures.append(f"production test {inst.mes_production_test}")
        if inst.mes_tension not in (None, ''):
            mesures.append(f"tension {inst.mes_tension}")
        activity.log_note(
            inst, request.user,
            "Mise en service enregistrée"
            + (f" le {inst.date_mise_en_service}" if inst.date_mise_en_service else "")
            + (f" — {', '.join(mesures)}" if mesures else ""))
        return Response(
            InstallationSerializer(inst, context={'request': request}).data)

    @oa.extend_schema(request=oa.AnnulerChantierRequete, responses=InstallationSerializer)
    @action(detail=True, methods=['post'], url_path='annuler',
            permission_classes=[IsResponsableOrAdmin])
    def annuler(self, request, pk=None):
        """Annule le chantier (DRAPEAU avec motif — pas une étape)."""
        from rest_framework.exceptions import PermissionDenied, ValidationError
        from ..services import est_directeur, verifier_annulation_cloture

        inst = self.get_object()
        motif = oa.corps_valide(
            oa.AnnulerChantierRequete, request).get('motif', '').strip()
        # CHT2 — le verrou AUD326 s'appliquait au seul changement de STATUT :
        # cette action, drapeau orthogonal, contournait le gel en libérant les
        # réservations et en soldant les interventions d'un chantier CLÔTURÉ
        # sans motif ni autorité. La RÈGLE vit dans le service ; seule la
        # répartition HTTP 403 (autorité) / 400 (motif manquant) est décidée
        # ici — même adaptateur que la réouverture dans `perform_update`.
        raison_cloture = verifier_annulation_cloture(inst, request.user, motif)
        if raison_cloture:
            if motif and not est_directeur(request.user):
                raise PermissionDenied(raison_cloture)
            raise ValidationError({'motif': [raison_cloture]})
        if not inst.annule:
            inst.annule = True
            inst.motif_annulation = motif or None
            inst.save(update_fields=['annule', 'motif_annulation'])
            activity.log_note(
                inst, request.user,
                f"Chantier annulé{(' : ' + motif) if motif else ''}")
            # N14 — libère la réservation de stock restante (non consommée).
            from ..services import release_reservations
            nb = release_reservations(inst)
            if nb:
                activity.log_note(
                    inst, request.user,
                    f"Réservation de stock libérée — {nb} référence(s) "
                    f"(chantier annulé).")
            from apps.documents.builders import aligner_partage_portail_chantier  # ACSV96
            aligner_partage_portail_chantier(inst)
            # YSERV6 — solde les interventions non terminées (drapeau
            # orthogonal, jamais un statut supplémentaire), notifie les
            # techniciens assignés et les sort des vues kanban/calendrier.
            from ..services import annuler_interventions_ouvertes
            nb_interv = annuler_interventions_ouvertes(inst, request.user)
            if nb_interv:
                activity.log_note(
                    inst, request.user,
                    f"{nb_interv} intervention(s) ouverte(s) annulée(s) "
                    "(chantier annulé).")
            # YSERV9 — événement d'exception (best-effort, jamais de statut
            # devis/facture changé) : ventes peut signaler le devis/acompte
            # au responsable pour décider avoir vs retenue.
            try:
                from core.events import chantier_annule
                chantier_annule.send(
                    sender=inst.__class__, installation=inst,
                    user=request.user, company=inst.company)
            except Exception:  # pragma: no cover - défensif, best-effort
                logger.warning("annuler : échec ignoré, comportement dégradé", exc_info=True)
        return Response(
            InstallationSerializer(inst, context={'request': request}).data)

    @oa.extend_schema(request=None, responses={200: InstallationSerializer, 409: oa.OBJ})
    @action(detail=True, methods=['post'], url_path='reactiver',
            permission_classes=[IsResponsableOrAdmin])
    def reactiver(self, request, pk=None):
        inst = self.get_object()
        if inst.annule:
            # ACSV2 — un devis qui n'est plus accepté ne rallume pas le chantier.
            from apps.ventes.selectors import is_devis_accepte
            if inst.devis_id and not is_devis_accepte(inst.devis):
                from core.conflit_etat import ConflitEtat
                raise ConflitEtat(f"Le devis {inst.devis.reference} n'est plus accepté : "
                                  'ré-acceptez-le pour réactiver le chantier.')
            inst.annule = False
            inst.motif_annulation = None
            inst.save(update_fields=['annule', 'motif_annulation'])
            activity.log_note(inst, request.user, "Chantier réactivé")
            # AUD322 — miroir symétrique de `release_reservations` dans
            # `annuler` : sans cela les réservations désactivées par
            # l'annulation restaient `active=False` POUR TOUJOURS
            # (`consume_reservations` ne filtre que `active=True`), donc un
            # chantier annulé par erreur puis réactivé allait jusqu'à
            # « Installé », matériel physiquement posé, sans qu'aucune SORTIE
            # de stock ne se poste — le stock restait silencieusement gonflé.
            # Borné aux chantiers qui PORTAIENT déjà des réservations : en
            # mode `methode_reservation_stock='manuelle'` (ZSTK11), un
            # chantier jamais réservé ne se réserve pas tout seul ici.
            from ..services import (
                realigner_nomenclature_si_divergente, seed_reservations,
            )
            # ACHT7 — chantier annulé rattaché entre-temps à une V2 : sa
            # nomenclature (et ses réservations) suivent la V2 dès la
            # réactivation (le réalignement réamorce lui-même la réservation).
            realigner_nomenclature_si_divergente(
                inst, request.user, 'à la réactivation')
            if inst.reservations.exists():
                reamorcees = seed_reservations(inst)
                if reamorcees:
                    activity.log_note(
                        inst, request.user,
                        f"Réservation de stock réamorcée — "
                        f"{len(reamorcees)} référence(s) (chantier réactivé).")
            # YSERV6 — lève le drapeau uniquement sur les interventions
            # annulées PAR cette annulation (traçabilité de provenance).
            from ..services import reactiver_interventions_annulees
            reactiver_interventions_annulees(inst, request.user)
            from apps.sav.services import reactiver_contrats_chantier  # ACSV100
            reactiver_contrats_chantier(inst, request.user)
            from apps.documents.builders import aligner_partage_portail_chantier  # ACSV96
            aligner_partage_portail_chantier(inst)
        return Response(
            InstallationSerializer(inst, context={'request': request}).data)

    @oa.extend_schema(responses=oa.OBJ)
    @action(detail=True, methods=['get'], url_path='checklist',
            permission_classes=[IsAnyRole])
    def checklist(self, request, pk=None):
        """Checklist d'exécution du chantier (N4). Matérialise les étapes
        depuis les modèles à la première consultation, puis renvoie l'état +
        le pourcentage d'avancement."""
        inst = self.get_object()
        items = ensure_checklist_items(inst)
        done = sum(1 for it in items if it.fait)
        return Response({
            'installation': inst.id,
            'items': ChantierChecklistItemSerializer(items, many=True).data,
            'completion': round(100 * done / len(items)) if items else None,
        })

    @oa.extend_schema(
        request=oa.CocherChecklistRequete,
        responses=oa.OBJ,
    )
    @action(detail=True, methods=['post'], url_path='cocher-checklist',
            permission_classes=[IsResponsableOrAdmin])
    def cocher_checklist(self, request, pk=None):
        """Coche/décoche une étape (N4) et, optionnellement, enregistre des
        n° de série pour l'étape concernée (N9). La saisie de série ne bloque
        JAMAIS la complétion : `equipements` vide est accepté.

        Corps : {"cle": <str>, "fait": <bool>,
                 "equipements": [{"produit": <id>, "numero_serie": <str>}]}
        """
        inst = self.get_object()
        corps = oa.corps_valide(oa.CocherChecklistRequete, request)
        ensure_checklist_items(inst)
        cle = corps['cle']
        item = inst.checklist.filter(cle=cle).first()
        if item is None:  # ENF11 : clé bien formée, inconnue de CE chantier = 409
            return Response({'detail': 'Étape inconnue.'},
                            status=status.HTTP_409_CONFLICT)
        fait = corps.get('fait', True)
        # Revue chantier 26/10/2026 — étape à photo obligatoire : pas de
        # coche sans photo de l'étape (garde partagée avec la synchro).
        from ..services import raison_refus_cocher_etape
        refus = raison_refus_cocher_etape(item, fait)
        if refus:
            return Response({'detail': refus, 'cle': item.cle},
                            status=status.HTTP_409_CONFLICT)
        item.fait = fait
        item.fait_par = request.user if fait else None
        item.fait_le = timezone.now() if fait else None
        item.save(update_fields=['fait', 'fait_par', 'fait_le'])

        # N9 — saisie optionnelle de n° de série → équipements du parc.
        # CIQ633 — UNE transaction, un résultat PAR LIGNE (créé | doublon |
        # autre société), jamais d'erreur 500 sur un doublon.
        from ..services import enregistrer_series_lot
        lignes = [eq for eq in corps.get('equipements', [])
                  if eq.get('produit')]
        resultats_series = enregistrer_series_lot(
            inst, lignes, user=request.user)
        created_equip = sum(
            1 for r in resultats_series if r['statut'] == 'cree')
        noms = {}
        captures = []  # libellés « produit (n° série) » des relevés créés.
        for ligne, resultat in zip(lignes, resultats_series):
            if resultat['statut'] != 'cree':
                continue
            if ligne['produit'] not in noms:
                from apps.stock.selectors import get_produit_scoped
                produit = get_produit_scoped(inst.company, ligne['produit'])
                noms[ligne['produit']] = produit.nom if produit else ''
            serie = resultat['numero_serie']
            captures.append(
                f"{noms[ligne['produit']]}"
                + (f" (n° {serie})" if serie else " (sans n° de série)"))

        # N16 — la note liste les produits/séries capturés (pas juste un compte).
        capture_txt = (f" — {', '.join(captures)}" if captures
                       else (f" (+{created_equip} équipement(s))" if created_equip else ""))
        activity.log_note(
            inst, request.user,
            f"Checklist : « {item.libelle} » {'cochée' if fait else 'décochée'}"
            + capture_txt)
        # AUD323 (suite) — même piège que `ensure_checklist_items` : le
        # `prefetch_related('checklist')` fige le cache à `get_object()`,
        # AVANT le toggle — relire par le manager, jamais par la relation.
        from ..models import ChantierChecklistItem
        items = list(ChantierChecklistItem.objects.filter(installation=inst))
        done = sum(1 for it in items if it.fait)
        return Response({
            'items': ChantierChecklistItemSerializer(items, many=True).data,
            'completion': round(100 * done / len(items)) if items else None,
            'equipements_crees': created_equip,
            'resultats_series': resultats_series,
        })

    @oa.extend_schema(
        # ENF11 : ``fichier`` n'existe qu'en multipart (en JSON : 400).
        request={'application/json': oa.SeriesLotCorpsJson,
                 'multipart/form-data': oa.SeriesLotCorpsFichier},
        responses=oa.OBJ,
    )
    @action(parser_classes=oa.JSON_AND_UPLOAD_PARSERS, detail=True, methods=['post'], url_path='series-lot',
            permission_classes=[IsResponsableOrAdmin])
    def series_lot(self, request, pk=None):
        """CIQ633 — import en lot des numéros de série d'un chantier.

        Corps : ``lignes`` = [{"produit", "numero_serie", "chaine"?}] ou
        ``texte`` (collage / contenu CSV, « série;chaîne » par ligne, avec
        ``produit`` par défaut) ; ``non_releves`` = [{"produit", "motif"}]
        (un motif vide retire l'entrée). Un résultat par ligne (créé |
        doublon | autre société | erreur), jamais d'erreur 500."""
        from apps.stock.selectors import get_produit_scoped
        from ..services import (
            _gate_check_series, enregistrer_series_lot, lire_lignes_series,
        )
        inst = self.get_object()
        corps = oa.corps_valide(oa.SeriesLotRequete, request)
        lignes = list(corps.get('lignes', []))
        texte = corps.get('texte')
        fichier = request.FILES.get('fichier') if request.FILES else None
        if fichier is None and (request.content_type or '').startswith('multipart/'):
            # api-fuzz-full 24/10 — le corps multipart publié EXIGE ``fichier`` :
            # sans lui, l'import « réussissait » à vide (200).
            return Response({'fichier': ['Ce champ est obligatoire.']},
                            status=status.HTTP_400_BAD_REQUEST)
        if fichier is not None:
            # Un caractère nul du fichier ferait lever la base (500).
            texte = fichier.read().decode(
                'utf-8-sig', errors='replace').replace(chr(0), '')
        if texte:
            lignes += lire_lignes_series(
                texte, produit_defaut=corps.get('produit'))
        resultats = enregistrer_series_lot(inst, lignes, user=request.user)

        non_releves = dict(inst.series_non_relevees or {})
        changed = False
        for entree in corps.get('non_releves', []):
            produit = get_produit_scoped(inst.company, entree.get('produit'))
            if produit is None:
                continue
            motif = str(entree.get('motif') or '').strip()
            if motif:
                non_releves[str(produit.id)] = motif
            else:
                non_releves.pop(str(produit.id), None)
            changed = True
        if changed:
            inst.series_non_relevees = non_releves
            inst.save(update_fields=['series_non_relevees'])

        crees = sum(1 for r in resultats if r['statut'] == 'cree')
        if resultats or changed:
            activity.log_note(
                inst, request.user,
                f"Séries : lot de {len(resultats)} ligne(s), {crees} "
                f"créée(s)" + (" ; produits « non relevés » mis à jour"
                               if changed else ""))
        return Response({
            'resultats': resultats,
            'crees': crees,
            'series_non_relevees': inst.series_non_relevees or {},
            'manquantes': _gate_check_series(inst),
        })

    @oa.extend_schema(
        request=oa.body(
            'ChecklistPhotoRequete',
            attachment=oa.idf(True),
            cle=oa.s(null=True),
            latitude=oa.f(null=True, min_value=-90, max_value=90),
            longitude=oa.f(null=True, min_value=-180, max_value=180),
            precision_m=oa.f(null=True),
        ),
        responses={201: PhotoChecklistMetaSerializer},
    )
    @action(detail=True, methods=['post'], url_path='checklist-photo',
            permission_classes=[IsResponsableOrAdmin])
    def checklist_photo(self, request, pk=None):
        """NTMOB11 — métadonnées (étape de checklist + géoloc best-effort)
        d'une photo DÉJÀ UPLOADÉE via l'endpoint générique
        (``records.Attachment``, cible ``installations.installation`` — la
        même galerie du chantier que ``ChantierPhotos.jsx``). Deux temps
        volontaires : la pièce jointe elle-même passe par le flux d'upload
        EXISTANT (compression, hors-ligne via l'outbox terrain), ce endpoint
        n'ajoute QUE le contexte checklist + horodatage SERVEUR + géoloc.

        Corps : ``{"attachment": <id>, "cle": <str étape, optionnel>,
        "latitude": <float, optionnel>, "longitude": <float, optionnel>,
        "precision_m": <float, optionnel>}``.
        """
        inst = self.get_object()
        # ERR-ENF11 : id 1..ID_MAX strict (`0` était lu « absent »).
        attachment_id = oa.id_entier(oa.corps_objet(request).get('attachment'), 'attachment')

        from apps.records.models import Attachment
        from apps.records.serializers import resolve_target
        try:
            ct, _obj = resolve_target(
                'installations.installation', inst.id, inst.company)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        # Garde de sécurité : la pièce jointe DOIT appartenir à CE chantier
        # (jamais un attachment_id d'un autre enregistrement/société lié ici).
        attachment = Attachment.objects.filter(
            id=attachment_id, company=inst.company,
            content_type=ct, object_id=inst.id).first()
        if attachment is None:
            return Response({'detail': 'Pièce jointe introuvable pour ce chantier.'},
                            status=status.HTTP_409_CONFLICT)  # ENF11 : le chantier existe

        cle = request.data.get('cle')
        item = inst.checklist.filter(cle=cle).first() if cle else None

        def _num(key, borne=None):
            v = request.data.get(key)
            if v in (None, ''):
                return None
            try:
                x = float(v)
            except (TypeError, ValueError):
                return None
            # ENF51 : latitude/longitude bornées (publiées au schéma) — hors
            # bornes, la colonne (9, 6) débordait (« numeric field overflow », 500).
            if borne is not None and not -borne <= x <= borne:
                from rest_framework.exceptions import ValidationError
                raise ValidationError({key: f'Valeur entre -{borne} et {borne} attendue.'})
            return x

        geoloc = {'latitude': _num('latitude', 90), 'longitude': _num('longitude', 180),
                  'precision_m': _num('precision_m')}

        from ..models import PhotoChecklistMeta
        meta, _created = PhotoChecklistMeta.objects.update_or_create(
            attachment=attachment,
            defaults={
                'company': inst.company,
                'checklist_item': item,
                **geoloc,
            },
        )
        return Response(
            PhotoChecklistMetaSerializer(meta).data,
            status=status.HTTP_201_CREATED)

    # ── NTMOB16 — signature client sur le bon de livraison chantier ─────────
    # Même patron que FG69 (Intervention.signer_client) : Data-URL PNG tracée
    # à l'écran (SignaturePad.jsx), complémentaire — ne remplace JAMAIS
    # l'e-signature légale loi 53-05 des contrats.
    @oa.extend_schema(
        request=oa.SignerChantierRequete,  # ERR-ENF11 : déclaration = validation
        responses=InstallationSerializer,
    )
    @action(detail=True, methods=['post'], url_path='signer-client',
            permission_classes=[IsResponsableOrAdmin])
    def signer_client(self, request, pk=None):
        """NTMOB16 — enregistre la signature client du bon de livraison.
        Corps : {"signature_client": <data-URL PNG>, "signataire_nom": <str>}.
        Pose `signe_le` côté serveur.

        AUD305 — une RE-signature (chantier déjà signé) est refusée en 409 :
        elle écrasait sinon inconditionnellement la preuve de livraison
        originale, sans trace, précisément quand un litige la réclame. Elle
        reste possible avec un motif explicite (`motif_override_signature`,
        patron `motif_override_acompte`), journalisé au chatter. Les
        changements eux-mêmes sont désormais suivis (`TRACKED_FIELDS`)."""
        inst = self.get_object()
        if inst.annule:  # ACSV34 (D-ACSV-4) — rien écrit ni figé sur un chantier annulé
            from apps.documents.views import MSG_CHANTIER_ANNULE
            return Response({'detail': MSG_CHANTIER_ANNULE}, status=status.HTTP_409_CONFLICT)
        # ADOC78 — data-URL PNG/JPEG base64 bornée seulement (plus aucune
        # URL http/file injectée dans <img src> du PV/BL, ni « null ») :
        # ERR-ENF11, contrôlée par le sérialiseur qui la publie.
        corps = oa.corps_valide(oa.SignerChantierRequete, request)
        sig = corps['signature_client']
        nom = (corps.get('signataire_nom') or '').strip()
        motif = (corps.get('motif_override_signature')
                 or corps.get('motif_override') or '').strip()
        if inst.signe_le and not motif:
            return Response(
                {'detail': (
                    "Ce bon de livraison est déjà signé"
                    + (f" par {inst.signataire_nom}"
                       if inst.signataire_nom else "")
                    + f" le {timezone.localtime(inst.signe_le):%d/%m/%Y à %H:%M}"
                    ". Pour le signer à nouveau, indiquez un motif : "
                    "il sera journalisé.")},
                status=status.HTTP_409_CONFLICT)
        old = Installation.objects.get(pk=inst.pk)
        inst.signature_client = sig
        if nom:
            inst.signataire_nom = nom
        inst.signe_le = timezone.now()
        fields = ['signature_client', 'signataire_nom', 'signe_le']
        # CIQ631 — signataire nommé (fonction, société) et co-signature
        # facultative. La société est préremplie depuis la raison sociale du
        # client entreprise (contrat CIQ8) quand elle n'est pas saisie.
        for champ, longueur in (
                ('signataire_fonction', 120), ('signataire_societe', 255),
                ('cosignataire_nom', 120), ('cosignataire_fonction', 120),
                ('cosignataire_organisme', 255)):
            if champ in corps:
                valeur = (corps.get(champ) or '').strip()[:longueur]
                setattr(inst, champ, valeur or None)
                fields.append(champ)
        client = inst.client
        if (not inst.signataire_societe and client is not None
                and getattr(client, 'type_client', None) == 'entreprise'
                and (client.nom or '').strip()):
            inst.signataire_societe = client.nom.strip()[:255]
            if 'signataire_societe' not in fields:
                fields.append('signataire_societe')
        inst.save(update_fields=fields)
        activity.log_changes(old, inst, request.user)
        if old.signe_le and motif:
            activity.log_note(
                inst, request.user,
                f"Bon de livraison RE-signé (signature précédente remplacée) "
                f"— motif : {motif}")
        activity.log_note(
            inst, request.user,
            f"Signature client enregistrée sur le bon de livraison "
            f"({nom or 'anonyme'}).")
        # ADOC71 — PV et BL figés en GED À L'INSTANT de la signature (le
        # document remis = l'état signé, même si personne ne le télécharge).
        # Une panne GED/MinIO n'empêche jamais la signature : avertissement
        # journalisé + note au chatter ; le premier GET fige alors (ADOC70).
        try:
            from apps.documents.builders import figer_documents_signes
            figer_documents_signes(inst)
        except Exception as exc:  # la signature prime
            logger.warning("signer client : échec ignoré, comportement dégradé", exc_info=True)
            logging.getLogger(__name__).warning(
                "ADOC71 — gel GED du PV/BL du chantier %s impossible : %s",
                inst.pk, exc)
            activity.log_note(
                inst, request.user,
                "Gel GED du PV et du bon de livraison différé (stockage "
                "indisponible) : il se fera au premier téléchargement.")
        return Response(
            InstallationSerializer(inst, context={'request': request}).data)

    @oa.extend_schema(responses=oa.OBJ)
    @action(detail=True, methods=['get'], url_path='besoin-materiel',
            permission_classes=[IsAnyRole])
    def besoin_materiel(self, request, pk=None):
        """Besoin matériel du chantier vs stock disponible (N13).

        Lecture seule : dérive du devis source du chantier, confronte au
        stock (Produit.quantite_stock) et signale les manques (manque > 0)."""
        from apps.stock.services import compute_besoin_materiel
        inst = self.get_object()
        besoins = compute_besoin_materiel(inst)
        items = [
            {
                'produit_id': b['produit_id'],
                'sku': b['sku'],
                'designation': b['designation'],
                'requis': b['requis'],
                'disponible': b['disponible'],
                # N14 — quantité engagée-mais-non-consommée (toutes réservations
                # actives de la société, ce chantier inclus).
                'reserve': b.get('reserve', 0),
                # Revue chantier 26/10/2026 (additif) — `manque` ne retranche
                # que l'ENVOYÉ ; le brouillon est servi à part.
                'deja_sorti': b.get('deja_sorti', 0),
                'manque_brut': b.get('manque_brut', 0),
                'en_commande': b.get('en_commande', 0),
                'en_commande_brouillon': b.get('en_commande_brouillon', 0),
                'manque': b['manque'],
                'fournisseur_id': b['fournisseur_id'],
                'fournisseur_nom': b['fournisseur_nom'],
            }
            for b in besoins
        ]
        return Response({
            'installation': inst.id,
            'reference': inst.reference,
            'items': items,
            'nb_manques': sum(1 for it in items if it['manque'] > 0),
        })

    @oa.extend_schema(responses=oa.OBJ)
    @action(detail=True, methods=['get'], url_path='approvisionnement',
            permission_classes=[IsAnyRole])
    def approvisionnement(self, request, pk=None):
        """Revue chantier 26/10/2026 — ce qui manque, ce qui est commandé,
        ce qui est arrivé, en UNE réponse (contrat
        ``contract_samples/chantier_approvisionnement.json``). Lecture seule,
        bornée à la société (404 hors société), aucun prix."""
        from ..selectors import approvisionnement_chantier
        inst = self.get_object()
        return Response(approvisionnement_chantier(inst))

    @oa.extend_schema(responses=oa.OBJ)
    @action(detail=True, methods=['get'], url_path='plan-pose',
            permission_classes=[IsAnyRole])
    def plan_pose(self, request, pk=None):
        """ACAL589 — le plan de pose (SVG) du calepinage retenu, pour le
        terrain (« Ma journée », lu aussi hors ligne depuis le cache). Contrat
        ``contract_samples/calepinage_plan_pose.json`` ; borné à la société par
        ``get_object`` (404 hors société), aucun montant, rien n'est écrit."""
        from ..calepinage_retenu import plan_pose_du_chantier
        return Response(plan_pose_du_chantier(self.get_object()))

    @oa.extend_schema(request=oa.CommanderBesoinRequete, responses={201: oa.OBJ})
    @action(detail=True, methods=['post'], url_path='commander-besoin',
            permission_classes=[IsResponsableOrAdmin])
    def commander_besoin(self, request, pk=None):
        """BCF BROUILLONS pour les manques du chantier, UN PAR FOURNISSEUR
        (N13 ; revue chantier 26/10/2026).

        Corps (tout optionnel) : ``fournisseur`` (id imposé aux lignes sans
        surcharge — comportement historique), ``fournisseurs``
        (``{"<produit_id>": <fournisseur_id>}``), ``produits`` (ids : ne
        commander que ceux-là). Renvoie ``{bons_commande: [BCF…],
        sans_fournisseur: [{produit_id, designation}], statut_chantier,
        statut_raison}`` en 201 ; 409 si rien n'est créé (aucun manque, BCF
        ouvert qui couvre déjà tout, aucun fournisseur résolu). Un chantier
        « Signé » avance à « Matériel commandé » par le service unique."""
        from apps.stock.selectors import get_fournisseur_by_id
        from apps.stock.services import draft_bcfs_for_shortfall
        from django.db import transaction
        from apps.stock.serializers import BonCommandeFournisseurSerializer
        inst = self.get_object()
        company = request.user.company
        demande = oa.corps_valide(oa.CommanderBesoinRequete, request)
        fournisseur = None
        if demande.get('fournisseur'):
            fournisseur = get_fournisseur_by_id(
                company, demande['fournisseur'])
            if fournisseur is None:
                # Identifiant bien formé mais inconnu de la société : 404.
                return Response({'fournisseur': 'Fournisseur inconnu.'},
                                status=status.HTTP_404_NOT_FOUND)
        overrides = {}
        for produit_id, fournisseur_id in (
                demande.get('fournisseurs') or {}).items():
            if get_fournisseur_by_id(company, fournisseur_id) is None:
                return Response(
                    {'fournisseurs': {
                        str(produit_id): 'Fournisseur inconnu.'}},
                    status=status.HTTP_404_NOT_FOUND)
            overrides[int(produit_id)] = fournisseur_id
        try:  # AAPV28 — chantier verrouillé AVANT le calcul du besoin
            with transaction.atomic():
                inst = Installation.objects.select_for_update().get(pk=inst.pk)
                crees, sans_fournisseur = draft_bcfs_for_shortfall(
                    inst, request.user, company, overrides=overrides,
                    produits=demande.get('produits'), fournisseur=fournisseur)
        except ValueError as exc:
            # api-fuzz full : « aucun manque » / « BCF déjà ouvert » = état du
            # chantier (409), le corps était conforme.
            return Response({'detail': str(exc)},
                            status=status.HTTP_409_CONFLICT)
        if not crees:
            return Response(
                {'detail': (
                    'Aucun fournisseur indiqué et aucun fournisseur par '
                    'défaut sur les produits manquants.'),
                 'sans_fournisseur': sans_fournisseur},
                status=status.HTTP_409_CONFLICT)  # ERR-ENF11 : état du chantier
        refs = ', '.join(bon.reference for bon, _nb in crees)
        activity.log_note(
            inst, request.user,
            f"Besoin matériel commandé : {len(crees)} bon(s) de commande "
            f"fournisseur brouillon ({refs}).")
        statut_raison = self._avancer_materiel_commande(inst, request.user)
        bons_commande = []
        for bon, nb in crees:
            data = BonCommandeFournisseurSerializer(
                bon, context={'request': request}).data
            data['nb_lignes'] = nb
            bons_commande.append(data)
        return Response({
            'bons_commande': bons_commande,
            'sans_fournisseur': sans_fournisseur,
            'statut_chantier': inst.statut,
            'statut_raison': statut_raison,
        }, status=status.HTTP_201_CREATED)

    @staticmethod
    def _avancer_materiel_commande(inst, user):
        """Chantier « Signé » → « Matériel commandé » par
        ``changer_statut_chantier`` (gardes + cascade). Jamais d'exception :
        renvoie la raison du refus (texte) ou None. Tentative au brouillon
        (société sans étapes) ; sinon l'ENVOI des BCF fait avancer
        (``services.avancer_materiel_commande_si_couvert``, la seule
        implémentation)."""
        from ..services import avancer_materiel_commande_si_couvert
        _avance, raison = avancer_materiel_commande_si_couvert(
            inst, user, exiger_couverture=False,
            note=("Chantier passé à « Matériel commandé » (bons de commande "
                  "fournisseur créés)."))
        return raison

    @oa.extend_schema(
        parameters=[
            oa.qnombre('nb_mois', mini=0, strict_mini=True,
                       maxi=energy_report.NB_MOIS_MAX,
                       desc='Durée de la période, en mois.'),
            oa.qdv('date_debut', desc='Début de période (AAAA-MM-JJ).'),
            oa.qdv('date_fin', desc='Fin de période (AAAA-MM-JJ).'),
            oa.qnombre('production_annuelle_kwh', mini=0, strict_mini=True,
                       maxi=energy_report.PRODUCTION_ANNUELLE_MAX,
                       desc='Production annuelle saisie (kWh).'),
            oa.qnombre('rendement', mini=0, strict_mini=True,
                       maxi=energy_report.RENDEMENT_MAX,
                       desc='Rendement spécifique (kWh/kWc/an).'),
            oa.qnombre('tarif', mini=0, strict_mini=True,
                       maxi=energy_report.TARIF_MAX,
                       desc='Tarif (MAD/kWh).'),
            oa.qnombre('co2', mini=0, maxi=energy_report.CO2_MAX,
                       desc='Facteur CO2 (kg/kWh).'),
        ],
        # 409 : chantier sans puissance / fenêtre de dates incohérente (état)
        responses={**oa.PDF, 409: oa.OBJ})
    @action(detail=True, methods=['get'], url_path='rapport-energie',
            permission_classes=[IsAnyRole])
    def rapport_energie(self, request, pk=None):
        """Rapport de production énergétique ESTIMÉE (PDF client-facing, FR).

        Estimation à partir de la puissance nominale du système (kWc) et
        d'hypothèses surchargeables (rendement spécifique, tarif, facteur CO₂),
        ou d'une production annuelle saisie manuellement. AUCune donnée mesurée.
        Le chantier est résolu via la société de l'utilisateur (404 sinon).
        Strictement client-facing : aucun prix d'achat. Paramètres de requête :
        nb_mois, date_debut, date_fin (AAAA-MM-JJ), production_annuelle_kwh,
        rendement, tarif, co2.
        """
        from django.http import HttpResponse
        inst = self.get_object()

        # ACHT49 — paramètres validés AVANT tout calcul : 400 FR nommant le
        # champ, jamais un PDF à zéros, un 500 ou un défaut silencieux.
        params, erreurs = energy_report.valider_parametres_rapport(
            request.query_params, inst.puissance_installee_kwc)
        if erreurs:  # ERR-ENF11 : seule la puissance manquante (état) = 409
            etat = set(erreurs.values()) <= energy_report.MESSAGES_ETAT
            return Response({champ: [msg] for champ, msg in erreurs.items()},
                            status=(status.HTTP_409_CONFLICT if etat
                                    else status.HTTP_400_BAD_REQUEST))
        pdf_bytes = energy_report.render_energy_report_pdf(inst, params)
        resp = HttpResponse(pdf_bytes, content_type='application/pdf')
        resp['Content-Disposition'] = (
            f'inline; filename="rapport-production-{inst.reference}.pdf"')
        return resp

    # ── FG74 — Gantt multi-chantier (lecture seule) ──────────────────────────
    @oa.extend_schema(responses=oa.LIST)
    @action(pagination_class=None, detail=False, methods=['get'], url_path='gantt',
            permission_classes=[IsAnyRole])
    def gantt(self, request):
        """FG74 — vue Gantt multi-chantier : une ligne par chantier avec les barres
        issues des jalons (date_signature → date_cloture). Lecture seule. Renvoie
        chantiers actifs (non clôturés, non annulés) avec leurs jalons datés pour
        un rendu recharts/Gantt côté frontend."""
        # ACHT50 — part du queryset du viewset (société + portée de
        # visibilité Feature F) ; les préchargements de la liste sont inutiles
        # ici (lecture de colonnes à plat).
        qs = (self.get_queryset().prefetch_related(None)
              .filter(annule=False)
              .exclude(statut=Installation.Statut.CLOTURE)
              .select_related('client', 'technicien_responsable')
              .order_by('date_pose_prevue', 'date_creation'))
        rows = []
        for inst in qs:
            rows.append({
                'id': inst.id,
                'reference': inst.reference,
                'client_nom': (f'{inst.client.prenom or ""} {inst.client.nom}'.strip()
                               if inst.client_id else None),
                'statut': inst.statut,
                'technicien_responsable': getattr(
                    inst.technicien_responsable, 'username', None),
                'jalons': {
                    'signature': str(inst.date_signature) if inst.date_signature else None,
                    'materiel_commande': str(inst.date_materiel_commande) if inst.date_materiel_commande else None,
                    'pose_prevue': str(inst.date_pose_prevue) if inst.date_pose_prevue else None,
                    'pose_fin_prevue': str(inst.date_pose_fin_prevue) if inst.date_pose_fin_prevue else None,
                    'pose_reelle': str(inst.date_pose_reelle) if inst.date_pose_reelle else None,
                    'mise_en_service': str(inst.date_mise_en_service) if inst.date_mise_en_service else None,
                    'reception': str(inst.date_reception) if inst.date_reception else None,
                    'cloture': str(inst.date_cloture) if inst.date_cloture else None,
                },
                'duree_pose_jours': inst.duree_pose_jours,
            })
        return Response(rows)

    # ── FG75 — relevés de toiture / drone (attachments chantier-level) ───────
    # Les relevés sont des Attachment generics liés à l'Installation avec
    # `phase` = 'releve_toiture' ou 'drone' (réutilise le champ phase existant
    # plutôt qu'un nouveau champ pour rester additif).
    _RELEVE_PHASES = ('releve', 'drone')

    @oa.extend_schema(responses=AttachmentSerializer(many=True))
    @action(pagination_class=None, detail=True, methods=['get'], url_path='releves',
            permission_classes=[IsAnyRole])
    def releves(self, request, pk=None):
        """FG75 — liste les relevés de toiture / drone attachés au chantier."""
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Attachment
        inst = self.get_object()
        ct = ContentType.objects.get_for_model(Installation)
        qs = Attachment.objects.filter(
            company=inst.company, content_type=ct, object_id=inst.id,
            phase__in=self._RELEVE_PHASES,
        ).order_by('-created_at')
        from apps.records.serializers import AttachmentSerializer
        return Response(AttachmentSerializer(qs, many=True).data)

    @oa.extend_schema(
        # Corps NOMMÉ (et non un dict libre) : le composant porte
        # ``requestBody.required`` -- sans lui le fuzz n'envoyait AUCUN corps
        # et recevait « Fichier requis » (400) sur une requête « conforme ».
        request=oa.body('AjouterReleveRequete', file=oa.serializers.FileField(),
                        phase=oa.choice(_RELEVE_PHASES)),
        responses={201: AttachmentSerializer},
    )
    @action(parser_classes=oa.UPLOAD_PARSERS, detail=True, methods=['post'], url_path='ajouter-releve',
            permission_classes=[IsResponsableOrAdmin])
    def ajouter_releve(self, request, pk=None):
        """FG75 — attache un relevé de toiture ou drone (photo/PDF) au chantier.
        Multipart : `file` (fichier), `phase` (`releve_toiture`|`drone`)."""
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Attachment
        from apps.records.storage import store_attachment
        inst = self.get_object()
        file = request.FILES.get('file')
        if file is None:
            return Response({'file': 'Fichier requis.'},
                            status=status.HTTP_400_BAD_REQUEST)
        phase = request.data.get('phase', 'releve')
        if phase not in self._RELEVE_PHASES:
            return Response(
                {'phase': 'Valeur invalide (releve ou drone).'},
                status=status.HTTP_400_BAD_REQUEST)
        # AUD311 (SCA42) — CLE SCOPEE SOCIETE. `store_attachment`
        # accepte `company=` depuis SCA42 ; l'omettre retombe en
        # silence sur la cle PLATE `attachments/{uuid}.ext` au lieu du
        # prefixe `attachments/{company_id}/{uuid}.ext`. Defense en
        # profondeur : toute lecture applicative est deja scopee par
        # `Attachment.company` et aucun endpoint n'accepte un
        # `file_key` arbitraire.
        meta, err = store_attachment(file, company=inst.company)
        if err:
            return Response({'detail': err}, status=status.HTTP_400_BAD_REQUEST)
        ct = ContentType.objects.get_for_model(Installation)
        att = Attachment.objects.create(
            company=inst.company, content_type=ct, object_id=inst.id,
            uploaded_by=request.user, phase=phase, **meta)
        label = 'drone' if phase == 'drone' else 'relevé'
        activity.log_note(inst, request.user,
                          f"Relevé {label} ajouté : {att.filename}")
        from apps.records.serializers import AttachmentSerializer
        return Response(AttachmentSerializer(att).data, status=status.HTTP_201_CREATED)

    @oa.extend_schema(request=oa.body('SupprimerReleveRequete', releve=oa.i(True)), responses={204: None})
    @action(detail=True, methods=['post'], url_path='supprimer-releve',
            permission_classes=[IsResponsableOrAdmin])
    def supprimer_releve(self, request, pk=None):
        """FG75 — supprime un relevé de toiture / drone du chantier.
        Corps : {"releve": <attachment_id>}."""
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Attachment
        from apps.records.storage import delete_attachment
        inst = self.get_object()
        ct = ContentType.objects.get_for_model(Installation)
        att = Attachment.objects.filter(
            id=request.data.get('releve'), content_type=ct, object_id=inst.id,
            company=inst.company, phase__in=self._RELEVE_PHASES,
        ).first()
        if att is None:
            return Response({'detail': 'Relevé introuvable.'},  # ENF11 : le chantier existe
                            status=status.HTTP_409_CONFLICT)
        delete_attachment(att.file_key, liberee_par=(att,))  # ADOC200
        activity.log_note(inst, request.user,
                          f"Relevé supprimé : {att.filename}")
        att.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    # ── FG79 — scaffold chaîne d'interventions standard ──────────────────────
    @oa.extend_schema(request=None, responses={200: oa.OBJ, 201: oa.OBJ, 409: oa.OBJ})
    @action(detail=True, methods=['post'], url_path='creer-interventions-standard',
            permission_classes=[IsResponsableOrAdmin])
    def creer_interventions_standard(self, request, pk=None):
        """FG79 — matérialise la chaîne d'interventions standard depuis le
        TypeInterventionPlan du type d'installation du chantier. Idempotent :
        ne recrée pas un type déjà présent. Renvoie la liste des interventions
        créées + celles déjà existantes."""
        from ..models import TypeInterventionPlan
        inst = self.get_object()
        if inst.annule:  # ACSV13 — même refus que la création unitaire (YSERV6)
            return Response({'detail': 'Ce chantier est annulé — impossible de créer une nouvelle intervention.'},
                            status=status.HTTP_409_CONFLICT)
        company = request.user.company
        type_inst = inst.type_installation
        if not type_inst:
            return Response({'detail': "Le chantier n'a pas de type d'installation."},
                            status=status.HTTP_409_CONFLICT)  # ERR-ENF11 : état
        if type_inst == Installation.TypeInstallation.AGRICOLE:
            # AGR605 — plan agricole semé une seule fois (pose,
            # mise_en_service, controle ; jamais de raccordement).
            from ..services import ensure_plan_interventions_agricole
            ensure_plan_interventions_agricole(company)
        plan_items = (TypeInterventionPlan.objects
                      .filter(company=company, type_installation=type_inst)
                      .order_by('ordre'))
        if not plan_items.exists():
            return Response({'detail': 'Aucun plan standard défini pour ce type.',
                             'created': [], 'existants': []})
        existing_types = set(
            inst.interventions.values_list('type_intervention', flat=True))
        created = []
        existants = []
        for item in plan_items:
            if item.type_intervention_cle in existing_types:
                existants.append(item.type_intervention_cle)
            else:
                interv = Intervention.objects.create(
                    company=company,
                    installation=inst,
                    type_intervention=item.type_intervention_cle,
                    compte_rendu=item.libelle_contexte or '',
                    created_by=request.user,
                )
                # Chatter de l'intervention + trace sur le chantier.
                from .. import intervention_activity as ia
                ia.log_creation(interv, request.user)
                activity.log_note(
                    inst, request.user,
                    f"Intervention standard créée : {item.type_intervention_cle}")
                created.append(InterventionSerializer(
                    interv, context={'request': request}).data)
                existing_types.add(item.type_intervention_cle)
        return Response({'created': created, 'existants': existants},
                        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    # ── FG70 — fiche de remise de garantie (handover summary / section PDF) ──
    @oa.extend_schema(responses=oa.OBJ)
    @action(detail=True, methods=['get'], url_path='remise-garantie',
            permission_classes=[IsAnyRole])
    def remise_garantie(self, request, pk=None):
        """FG70 — résumé de remise de garantie du chantier réceptionné : la liste
        des équipements de parc couverts (produit, n° de série optionnel, date de
        pose, dates de fin de garantie matériel/production), pour la section de
        remise du PV / d'un PDF client. Lecture seule. Aucun prix d'achat.

        Les équipements sont matérialisés automatiquement au passage à
        « Réceptionné » (un par ligne de BoM gelée, série optionnelle)."""
        inst = self.get_object()
        equipements = [
            eq for eq in inst.equipements.all() if eq.statut != 'remplace'
        ]
        items = []
        for eq in equipements:
            produit = getattr(eq, 'produit', None)
            items.append({
                'equipement_id': eq.id,
                'produit_id': eq.produit_id,
                'produit_nom': getattr(produit, 'nom', None),
                'marque': getattr(produit, 'marque', None),
                'numero_serie': eq.numero_serie or None,
                'date_pose': str(eq.date_pose) if eq.date_pose else None,
                'date_fin_garantie': (
                    str(eq.date_fin_garantie) if eq.date_fin_garantie else None),
                'date_fin_garantie_production': (
                    str(eq.date_fin_garantie_production)
                    if eq.date_fin_garantie_production else None),
            })
        items.sort(key=lambda it: (it['produit_nom'] or '').lower())
        return Response({
            'installation': inst.id,
            'reference': inst.reference,
            'date_reception': (
                str(inst.date_reception) if inst.date_reception else None),
            'nb_equipements': len(items),
            'equipements': items,
        })

    # ── FG71 — synthèse coût / marge par chantier (INTERNE, admin-only) ──────
    @oa.extend_schema(
        parameters=[oa.qnombre('tarif_jour', mini=0, maxi=_TARIF_JOUR_MAX)],
        responses=oa.OBJ)
    @action(detail=True, methods=['get'], url_path='cout',
            permission_classes=[IsAdminRole])
    def cout(self, request, pk=None):
        """FG71 — synthèse de coût / marge du chantier : main-d'œuvre
        (jours estimés/réels, coût si `?tarif_jour=` fourni), coût matériel prévu
        (BoM gelé) vs réel (consommation terrain validée), total du devis et
        marge résultante. STRICTEMENT INTERNE — réservé admin : s'appuie sur les
        prix d'achat, qui ne doivent JAMAIS apparaître sur un document client."""
        from ..services import compute_chantier_cout
        inst = self.get_object()
        tarif = oa.nombre_requete(
            request, 'tarif_jour', mini=0, maxi=_TARIF_JOUR_MAX)
        return Response(compute_chantier_cout(inst, tarif_jour=tarif))

    @oa.extend_schema(responses=oa.LIST)
    @action(pagination_class=None, detail=False, methods=['get'], url_path='a-facturer',
            permission_classes=[IsResponsableOrAdmin])
    def a_facturer(self, request):
        """YSERV7 — chantiers à tranche d'échéancier due (jalon atteint ou
        réceptionné, non facturé). Liste plate, une entrée par tranche due."""
        from ..services import chantiers_a_facturer
        return Response(chantiers_a_facturer(request.user.company, request.user))

    @oa.extend_schema(request=None, responses=oa.OBJ)
    @action(detail=True, methods=['post'], url_path='reserver-stock',
            permission_classes=[IsResponsableOrAdmin])
    def reserver_stock(self, request, pk=None):
        """ZSTK11 — réserve explicitement le stock du chantier (réutilise le
        même service N14 `seed_reservations`). Utile en mode
        `methode_reservation_stock='manuelle'`, où la création du chantier ne
        sème plus la réservation automatiquement — reste utilisable aussi en
        mode `confirmation` (idempotent, sans effet de bord supplémentaire)."""
        from ..services import (
            realigner_nomenclature_si_divergente, seed_reservations,
        )
        inst = self.get_object()
        # ACHT7 — réserver sur la nomenclature du devis COURANT (V2), jamais
        # sur un gel V1 resté d'une annulation.
        realigner_nomenclature_si_divergente(
            inst, request.user, 'à la réservation du stock')
        reservations = seed_reservations(inst)
        return Response({
            'installation': inst.id,
            'reservations_actives': len(reservations),
        })

    # ── CH2 — parcours d'étapes configurables + gates appliqués ─────────────
    @oa.extend_schema(responses=oa.OBJ)
    @action(detail=True, methods=['get'], url_path='etapes',
            permission_classes=[IsAnyRole])
    def etapes(self, request, pk=None):
        """CH2 — parcours d'étapes du chantier (cycle de vie configurable CH1)
        avec, pour CHAQUE étape, l'état de son gate (exigences réunies ou non +
        raisons en français). LECTURE PURE : AUD313 — cette consultation
        n'amorce PLUS le cycle de la société (elle renvoyait sinon 10 étapes
        dont 4 gates bloquants créés par un simple GET de n'importe quel rôle) ;
        tant que le Directeur n'a pas amorcé via
        `POST /etapes-chantier/amorcer/`, la liste est vide. Les étapes non
        bloquantes sont consultatives ; les bloquantes sont appliquées à
        l'avancement."""
        from ..services import etape_courante, stage_gate_status, stages_actifs
        inst = self.get_object()
        stages = stages_actifs(inst.company)
        courante = etape_courante(inst)
        etapes = []
        for s in stages:
            st = stage_gate_status(inst, s)
            st['id'] = s.id
            st['statut_legacy'] = s.statut_legacy
            st['courante'] = courante is not None and s.id == courante.id
            etapes.append(st)
        return Response({
            'installation': inst.id,
            'reference': inst.reference,
            'etape_courante': courante.cle if courante else None,
            'etapes': etapes,
        })

    # ── AGR608 — fiche de recette POMPAGE (chantier agricole) ───────────────
    @oa.extend_schema(request=None, responses={200: oa.OBJ, 201: oa.OBJ})
    @action(detail=True, methods=['get', 'post'], url_path='recette-pompage',
            permission_classes=[IsAnyRole])
    def recette_pompage(self, request, pk=None):
        """AGR608 — recette pompage du chantier (cadre IEC 62253:2011).
        GET → ``{installation, record}`` (``record`` null sans fiche) ;
        POST crée une fiche VIDE si absente (Responsable/Admin), réservé à un
        chantier agricole (400 FR sinon). Aucun verdict automatique."""
        from ..models import RecettePompage
        from ..serializers_commissioning import recette_pompage_envelope
        inst = self.get_object()
        recette = RecettePompage.objects.filter(installation=inst).first()
        ctx = {'request': request}
        if request.method == 'POST':
            if inst.type_installation != Installation.TypeInstallation.AGRICOLE:
                return Response(
                    {'detail': "La recette pompage est réservée à un "
                               "chantier agricole (pompage solaire)."},
                    status=status.HTTP_409_CONFLICT)  # ERR-ENF11 : état
            if recette is not None:
                return Response(recette_pompage_envelope(inst, recette, ctx))
            recette = RecettePompage.objects.create(
                company=inst.company, installation=inst,
                created_by=request.user)
            # AGR609 (a) — promesse du devis FIGÉE à la création.
            from ..services import figer_promesse_recette
            figer_promesse_recette(recette)
            return Response(recette_pompage_envelope(inst, recette, ctx),
                            status=status.HTTP_201_CREATED)
        return Response(recette_pompage_envelope(inst, recette, ctx))

    # ── CH3 — fiche de recette IEC 62446-1 (mise en service structurée) ─────
    @oa.extend_schema(request=None, responses={200: oa.OBJ, 201: CommissioningRecordSerializer})
    @action(detail=True, methods=['get', 'post'], url_path='recette',
            permission_classes=[IsAnyRole])
    def recette(self, request, pk=None):
        """CH3 — fiche de recette IEC 62446-1 du chantier. GET lit la fiche
        (None si aucune) ; POST l'ouvre (idempotent, réservé Responsable/Admin).
        Une fiche PASSÉE (conforme / conforme avec réserves) débloque le gate
        « Mise en service »."""
        from ..services import ensure_commissioning_record
        from ..serializers_commissioning import CommissioningRecordSerializer
        inst = self.get_object()
        if request.method == 'POST':
            record = ensure_commissioning_record(inst, request.user)
            return Response(
                CommissioningRecordSerializer(record).data,
                status=status.HTTP_201_CREATED)
        record = getattr(inst, 'commissioning_record', None)
        if record is None:
            return Response({'installation': inst.id, 'record': None})
        return Response(CommissioningRecordSerializer(record).data)

    # ── CIQ628 — réserves de réception au niveau du chantier ────────────────
    @oa.extend_schema(
        request=oa.ReserveChantierRequete,
        responses={200: oa.LIST, 201: oa.OBJ, 409: oa.OBJ},
    )
    @action(pagination_class=None, detail=True, methods=['get', 'post'], url_path='reserves',
            permission_classes=[IsAnyRole])
    def reserves(self, request, pk=None):
        """CIQ628 — GET : réserves du chantier (format du contrat
        ``recette_ci.json``). POST (Responsable/Admin) : ajoute une réserve
        {description, origine, bloquante, date_echeance, responsable} ;
        ``company`` vient du chantier, jamais du corps."""
        from ..services import (
            creer_reserve_chantier, reserve_contrat, reserves_contrat,
        )
        inst = self.get_object()
        if request.method == 'GET':
            return Response(reserves_contrat(inst))
        # api-fuzz full : corps VALIDÉ par le sérialiseur publié (texte sans
        # caractère nul, énumération, date stricte, booléen strict).
        data = oa.corps_valide(oa.ReserveChantierRequete, request)
        reserve = creer_reserve_chantier(
            inst, request.user, description=data['description'].strip(),
            origine=data.get('origine') or Reserve.Origine.RECETTE,
            bloquante=data.get('bloquante', False),
            date_echeance=data.get('date_echeance'),
            responsable=data.get('responsable', '').strip()[:120])
        return Response(reserve_contrat(reserve),
                        status=status.HTTP_201_CREATED)

    @oa.extend_schema(
        parameters=[oa.OpenApiParameter('rid', oa.ID_SCHEMA, oa.OpenApiParameter.PATH)],
        request=oa.body('LeverReserveRequete', resolution=oa.s()),
        responses={200: oa.OBJ, 409: oa.OBJ},
    )
    @action(detail=True, methods=['post'],
            url_path=r'reserves/(?P<rid>\d+)/lever',
            permission_classes=[IsResponsableOrAdmin])
    def lever_reserve(self, request, pk=None, rid=None):
        """CIQ628 — lève une réserve du chantier (scopée société et
        chantier : une réserve d'ailleurs → 404)."""
        from django.db.models import Q
        from ..services import lever_reserve_chantier, reserve_contrat
        inst = self.get_object()
        # ERR-ENF11 : un `rid` hors clé entière PostgreSQL est une réserve
        # introuvable (404 JSON), jamais une erreur de base.
        reserve = Reserve.objects.filter(
            Q(installation=inst) | Q(intervention__installation=inst),
            company=inst.company, pk=rid).first() if int(rid) <= oa.ID_MAX else None
        if reserve is None:
            return Response({'detail': 'Réserve introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        resolution = oa.corps_objet(request).get('resolution', '')
        if not isinstance(resolution, str):
            return Response({'resolution': 'Texte attendu.'},
                            status=status.HTTP_400_BAD_REQUEST)
        lever_reserve_chantier(
            reserve, request.user, resolution=resolution.strip())
        return Response(reserve_contrat(reserve))

    # ── CIQ629 — réception définitive (après levée de toutes les réserves) ──
    @oa.extend_schema(request=oa.body('ReceptionDefinitiveRequete', motif_derogation=oa.s()),
                      responses={200: oa.OBJ, 403: oa.OBJ, 409: oa.OBJ})
    @action(detail=True, methods=['post'], url_path='reception-definitive',
            permission_classes=[IsResponsableOrAdmin])
    def reception_definitive(self, request, pk=None):
        """CIQ629 — prononce la réception définitive (Directeur ou
        Responsable). Refusée (400 FR listant les réserves) avant la
        provisoire ou tant qu'une réserve est ouverte. Rend le bloc
        ``reception`` du contrat ``recette_ci.json``."""
        from ..services import (
            ReceptionDefinitiveRefusee, prononcer_reception_definitive,
            reception_contrat,
        )
        from ..services import est_directeur
        inst = self.get_object()
        motif = oa.texte_corps(request, 'motif_derogation')  # ACSV35 (D-ACSV-1)
        if motif and not est_directeur(request.user):
            return Response({'detail': 'Seul un Directeur peut déroger à la date prévue.'},
                            status=status.HTTP_403_FORBIDDEN)
        try:
            prononcer_reception_definitive(inst, request.user, motif_derogation=motif)
        except ReceptionDefinitiveRefusee as exc:  # ERR-ENF11 : état = 409
            return Response({'detail': str(exc)},
                            status=status.HTTP_409_CONFLICT)
        return Response(reception_contrat(inst))

    # ── CH4 — pack de remise client (handover) ──────────────────────────────
    @oa.extend_schema(request=None, responses={200: oa.OBJ, 201: HandoverPackSerializer})
    @action(detail=True, methods=['get', 'post'], url_path='pack-remise',
            permission_classes=[IsAnyRole])
    def pack_remise(self, request, pk=None):
        """CH4 — pack de remise client du chantier. GET assemble à blanc l'état
        des pièces (dégrade proprement, sans persister) ; POST (Responsable/
        Admin) assemble ET persiste le pack (idempotent). Le pack RÉFÉRENCE les
        pièces réelles : as-built/schémas, datasheets, garanties (parc FG70),
        certificat de recette IEC 62446-1 (CH3), dossier 82-21, accès
        monitoring — une pièce manquante apparaît `present=False`."""
        from ..services import (
            assemble_handover_pieces, generer_handover_pack,
        )
        from ..serializers_commissioning import HandoverPackSerializer
        inst = self.get_object()
        if request.method == 'POST':
            pack = generer_handover_pack(inst, request.user)
            return Response(
                HandoverPackSerializer(pack).data,
                status=status.HTTP_201_CREATED)
        from ..selectors import pack_remise_vivant  # ACSV38 — pack persisté, pièces VIVANTES
        vivant = pack_remise_vivant(inst)
        if vivant is not None:
            return Response({**HandoverPackSerializer(vivant.pop('pack')).data, **vivant})
        resume = assemble_handover_pieces(inst)
        return Response({
            'installation': inst.id,
            'reference': inst.reference,
            'pieces': resume['pieces'],
            'complet': resume['complet'],
            'persiste': False,
        })

    @oa.extend_schema(
        request=oa.body(
            'AvancerEtapeRequete',
            etape=oa.s(True),
            motif_override_acompte=oa.s(),
            motif_derogation_8221=oa.s(),
        ),
        responses=InstallationSerializer,
    )
    @action(detail=True, methods=['post'], url_path='avancer-etape',
            permission_classes=[IsResponsableOrAdmin])
    def avancer_etape(self, request, pk=None):
        """CH2 — avance le chantier à l'étape demandée (corps {"etape": cle})
        ou à la suivante. Une étape BLOQUANTE ne se franchit pas tant que ses
        exigences (checklist/photos/séries/essais/matériel/dossier 82-21) et
        les documents de sécurité (`exige_hse`) manquent — rejet 400 avec les raisons
        en français. Les étapes non bloquantes s'avancent librement. Le statut
        hérité est synchronisé, donc les effets de bord existants (stock à
        « Installé », garantie/parc à « Réceptionné ») tirent inchangés."""
        from ..services import (
            etape_courante, stages_actifs, verifier_avancement_etape,
        )
        inst = self.get_object()
        stages = stages_actifs(inst.company)
        # ERR-ENF11 : états (aucune étape, dernière atteinte, gate) = 409 ;
        # clé d'étape bien formée mais inconnue = 404.
        if not stages:
            return Response({'detail': 'Aucune étape configurée.'},
                            status=status.HTTP_409_CONFLICT)
        cle = request.data.get('etape')
        if cle:
            cible = next((s for s in stages if s.cle == cle), None)
            if cible is None:
                return Response({'detail': 'Étape inconnue.'},  # ENF11 : le chantier existe
                                status=status.HTTP_409_CONFLICT)
        else:
            courante = etape_courante(inst)
            idx = next((k for k, s in enumerate(stages)
                        if courante is not None and s.id == courante.id), -1)
            if idx + 1 >= len(stages):
                return Response({'detail': 'Dernière étape déjà atteinte.'},
                                status=status.HTTP_409_CONFLICT)
            cible = stages[idx + 1]
        # Gate propre à l'ÉTAPE demandée (le choix de la cible est la
        # responsabilité de cet adaptateur) ; la chaîne de gardes du STATUT est
        # appliquée par le service.
        raisons = verifier_avancement_etape(inst, cible)
        if raisons:
            return Response(
                {'detail': 'Étape bloquée par un gate.', 'raisons': raisons},
                status=status.HTTP_409_CONFLICT)
        # ADAPTATEUR (AUD316) — ce chemin, l'écran de timeline poussé par le
        # produit, écrivait `statut` lui-même et ne tirait qu'une PARTIE de la
        # cascade : ni `verifier_gate_acompte_planification` (YSERV1), ni
        # `chantier_receptionne` (YSERV4 → NPS compta, contrat d'entretien sav,
        # baseline monitoring), ni `notifier_reception_solde_a_facturer`
        # (YSERV7), ni la note « Chantier réceptionné… ». Il délègue désormais.
        from ..services import TransitionRefusee, changer_statut_chantier
        canon_old = Installation.canonical_statut(inst.statut)
        statut_cible = inst.statut
        if (cible.statut_legacy
                and Installation.canonical_statut(cible.statut_legacy)
                != canon_old):
            statut_cible = cible.statut_legacy
        motif_override = (request.data.get('motif_override_acompte')
                          or '').strip()
        try:
            changer_statut_chantier(
                inst, statut_cible, request.user, etape=cible,
                motif_override_acompte=motif_override,
                motif_derogation_8221=(
                    request.data.get('motif_derogation_8221') or '').strip())
        except TransitionRefusee as exc:
            return Response(
                {'detail': 'Étape bloquée par un gate.',
                 'raisons': exc.raisons},
                status=status.HTTP_409_CONFLICT)
        activity.log_note(
            inst, request.user, f"Étape avancée : « {cible.libelle} ».")
        return Response(
            InstallationSerializer(inst, context={'request': request}).data)

    # ── FG77 — contrôle de préparation avant pose (advisory) ────────────────
    @oa.extend_schema(responses=oa.OBJ)
    @action(detail=True, methods=['get'], url_path='readiness',
            permission_classes=[IsAnyRole])
    def readiness(self, request, pk=None):
        """FG77 — état de préparation avant pose : manque matériel (besoin vs
        stock), état du dossier réglementaire loi 82-21 et date de pose
        planifiée, agrégés en une checklist + un verdict « prêt / non prêt » pour
        une bannière. AVISORY (lecture seule) — n'empêche aucun changement de
        statut ; le frontend peut proposer un override-à-confirmer."""
        from ..services import compute_chantier_readiness
        inst = self.get_object()
        return Response(compute_chantier_readiness(inst))
