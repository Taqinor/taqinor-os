"""Actions de suivi d'une fiche : ``LeadCadenceActionsMixin``, sortie de
``cadence_views.py`` à corps inchangés (déplacement pur).

Nom imposé ``*_views.py`` : ``core/action_permission_scan.py`` ne lit que ces
fichiers. Sens des imports : ce module lit ``cadence_views`` (le décorateur
``_geste_atomique``) ; ``cadence_views`` ne le charge qu'à la demande.
"""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.exceptions import APIException
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.response import Response
from apps.parametres.models_relance import CADENCES_MOTEUR, Cadence
from apps.roles.permissions import DroitDeLaGrille
from .models import PlanActivite
from .serializers_cadence import RelanceEtapeSerializer
from . import schema_docs as sd
from .params_requete import (
    ID_MAXI, corps_objet, entier_borne_param, entier_param, texte_verifie)
from .cadence_reponses import CANAUX_RECONTACT_API
from .liste_froide import PRISE_MAX
from .cadence_views import _geste_atomique
from .suite_choisie import TYPES_DE_SUITE, controler_suite, poser_suite
from core.champs_stricts import ChaineStricte, entier_ou_400
from core.parseurs import ChoixDocumente
from authentication.permissions import HasPermissionOrLegacy, IsAnyRole, IsResponsableOrAdmin

#: Cadences qu'on peut DÉMARRER sur un lead (les gabarits du moteur — après
#: l'appel, visite — sont posés par le moteur, jamais démarrés à la main).
CADENCES_LANCABLES = [
    code for code, _ in Cadence.choices if code not in CADENCES_MOTEUR]


def _fiches_de_l_adresse(params):
    """Le corps de l'aperçu GET de ``deleguer`` : ``?lead_ids=12,15`` y devient
    la liste que lit ``resoudre_fiches`` ; une valeur illisible reste telle
    quelle et se fait refuser là, sous son champ."""
    corps = params.dict()
    numeros = [n.strip() for n in corps.get('lead_ids', '').split(',')]
    if all(n.isdecimal() and n.isascii() and len(n) < 19 for n in numeros):
        corps['lead_ids'] = [int(n) for n in numeros]
    return corps


def _refus_de_demarrage(lead, cadence):
    """Les deux refus lus sur la fiche avant tout démarrage (400 cadence
    inconnue, 409 « ne plus contacter »), ou ``None``."""
    # PARAM-CADENCE (25/09/2026) — « Après l'appel » et « Visite
    # technique » sont les gabarits des étapes que le MOTEUR pose, jamais
    # un plan qu'on démarre sur un lead.
    if cadence not in CADENCES_LANCABLES:
        return Response(
            {'cadence': 'Suivi inconnu. Choisir parmi : '
                        + ', '.join(CADENCES_LANCABLES) + '.'},
            status=status.HTTP_400_BAD_REQUEST)
    if lead.ne_plus_contacter:
        return Response(
            {'detail': 'Lead marqué « ne plus contacter ».'},
            status=status.HTTP_409_CONFLICT)
    return None


def _demarrer_le_suivi(request, lead, cadence):
    """CAD51/CAD55 — les questions d'avant le démarrage (devis à citer, cadence
    remplacée, motif), puis le lancement du plan."""
    from .cadence_initialisation import (
        OUI, DevisHorsRelance, devis_pour_relance, remplacement_a_confirmer)
    confirme = request.data.get('confirmer_remplacement') in OUI
    motif = str(request.data.get('motif') or '').strip()
    try:
        devis, questions, erreurs = devis_pour_relance(
            lead, cadence, request.data)
    except DevisHorsRelance:
        return Response(
            {'detail': "Ce devis n'est pas un devis envoyé de ce "
                       'lead, en attente de réponse.',
             'erreurs': {'devis': [
                 "Ce devis n'est pas un devis envoyé de ce lead, "
                 'en attente de réponse.']}},
            status=status.HTTP_404_NOT_FOUND)
    apercu, message, messages = remplacement_a_confirmer(
        lead, cadence, devis, confirme, questions, erreurs)
    if questions:
        return Response(
            {'detail': ' '.join(messages), 'erreurs': erreurs,
             **questions},
            status=status.HTTP_409_CONFLICT)
    if apercu is not None and not motif:
        return Response(
            {'detail': "Le motif d'arrêt est obligatoire.",
             'erreurs': {'motif': [
                 "Le motif d'arrêt est obligatoire : " + message]},
             'remplacement': apercu},
            status=status.HTTP_409_CONFLICT)
    return _lancer_le_plan(
        request, lead, cadence=cadence, devis=devis,
        motif_remplacement=motif if apercu is not None else '')


def _lancer_le_plan(request, lead, *, cadence, devis, motif_remplacement):
    """Crée le plan et rend ses étapes (200), ou le 409 du conflit."""
    from .cadence_plan import (
        CadenceActiveConflit,
        CadenceRemplacementAConfirmer,
        initialiser_plan_relance,
    )
    try:
        etapes = initialiser_plan_relance(
            lead, request.user, cadence=cadence, devis=devis,
            exiger_confirmation=True, motif_remplacement=motif_remplacement)
    except CadenceRemplacementAConfirmer as exc:
        # Course : une cadence est apparue entre l'aperçu et l'écriture.
        return Response(
            {'detail': str(exc),
             'erreurs': {'confirmer_remplacement': [str(exc)]},
             'remplacement': exc.apercu},
            status=status.HTTP_409_CONFLICT)
    except CadenceActiveConflit as exc:
        # CADX (fondateur 15/09/2026) — jamais deux cadences en
        # parallèle : le refus NOMME le champ et dit le geste à faire
        # (« Arrêter la cadence » d'abord).
        return Response({'erreurs': {'cadence': [str(exc)]}},
                        status=status.HTTP_409_CONFLICT)
    return Response(
        RelanceEtapeSerializer(
            etapes, many=True, context={'request': request}).data,
        status=status.HTTP_200_OK)


class _PlacementSuspendu(APIException):
    # ACRM47 — 503 ``{detail}`` (contrat ACRM61) ; LEVÉE, pas renvoyée, pour
    # ne pas entrer ``detail`` dans la forme du rapport.
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE


class LeadCadenceActionsMixin:
    """SPL75 — actions « cadence » de LeadViewSet (plan d'activité, relance
    initialiser/arrêter, placement, file du jour, KPI et mesure de cadence,
    panneau d'appel), déplacées de ``views.py`` à corps inchangés.

    ``get_permissions`` coopératif : il ne garde QUE ses actions et laisse
    toute autre action à ``super()`` (la chaîne finit sur
    ``_RepliIsAdminMixin`` : ``[IsAdminRole()]``). get_permissions() PRIME sur
    le ``permission_classes`` de l'@action (bug CI #25) : les gardes vivent
    donc ICI, avec leurs actions.
    """

    def get_permissions(self):
        if self.action in ('relances', 'kpi_cadences',
                           # CAD87 — lecture seule, même ouverture que les
                           # KPI (VTA4 : la lecture des leads exige
                           # ``crm_voir``).
                           'mesure_cadence',
                           # CAD148 — le PANNEAU D'APPEL est une LECTURE de
                           # la fiche (script, questions, équipements) : même
                           # garde fine que l'historique ; sans elle il
                           # retomberait sur le `[IsAdminRole()]` final et la
                           # commerciale — qui appelle — serait refusée.
                           'panneau_appel'):
            return [HasPermissionOrLegacy('crm_voir')()]
        if self.action == 'poser_suite':
            # ADRG79 — écriture neuve : « Modifier », jamais le seul palier.
            return [IsResponsableOrAdmin(), DroitDeLaGrille('crm_modifier')()]
        if self.action in ('appliquer_plan', 'initialiser_relance',
                           # MRY9 — arrêt manuel d'une cadence : sans cette
                           # ligne l'action retomberait sur IsAdminRole et la
                           # Commerciale — qui arrête — serait refusée.
                           'arreter_relance',
                           # MRY30 — placement des anciens leads : même motif (@action IsResponsableOrAdmin).
                           'placement_cadences', 'recontact'):
            return [IsResponsableOrAdmin()]
        if self.action == 'deleguer':
            # 17/11/2026 — confier ses dossiers : ``crm_reassign`` (ADRG20).
            return [IsResponsableOrAdmin(), DroitDeLaGrille('crm_reassign')()]
        if self.action == 'liste_froide':
            # 17/11/2026 — prendre ses appels de la liste froide : le droit
            # d'écriture des leads (``crm_modifier``), GET compris.
            return [IsResponsableOrAdmin(), DroitDeLaGrille('crm_modifier')()]
        return super().get_permissions()

    @extend_schema(request=sd.corps('CrmAppliquerPlanRequest', plan_id=serializers.IntegerField(min_value=1)),
                   responses=sd.liste('CrmPlanActivites'))
    @action(detail=True, methods=['post'], url_path='appliquer-plan',
            permission_classes=[IsResponsableOrAdmin])
    def appliquer_plan(self, request, pk=None):
        """ZSAL2 — applique un PlanActivite (body {plan_id}) au lead : crée
        une activité par étape, échéance = aujourd'hui + délai. Idempotent :
        ré-appliquer le même plan ne duplique rien."""
        lead = self.get_object()
        # api-fuzz PR #1176 — corps non objet / ``plan_id`` non entier
        # (``[null, null]`` levait dans le filtre : 500) : 400 nommé.
        plan_id = corps_objet(request).get('plan_id')
        if not plan_id:
            return Response({'plan_id': 'Requis.'},
                            status=status.HTTP_400_BAD_REQUEST)
        plan = PlanActivite.objects.filter(
            id=entier_ou_400(plan_id, 'plan_id'),
            company=request.user.company).first()
        if plan is None:
            return Response({'detail': 'Plan introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        from .fiche_ecritures import appliquer_plan_activite
        try:
            activites = appliquer_plan_activite(
                lead=lead, plan=plan, user=request.user)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        from apps.records.serializers import ActivitySerializer
        return Response(
            ActivitySerializer(activites, many=True).data,
            status=status.HTTP_200_OK)

    # ── RELANCE FOUNDATION — plan de relance structuré (multi-touches) ──────
    @extend_schema(request=sd.corps('CrmInitialiserRelanceRequest',
                                    cadence=serializers.ChoiceField(choices=sorted(CADENCES_LANCABLES), required=False),
                                    confirmer_remplacement=serializers.BooleanField(required=False),
                                    devis=serializers.IntegerField(required=False),
                                    motif=serializers.CharField(required=False),
                                    sans_devis_confirme=serializers.BooleanField(required=False)),
                   responses=RelanceEtapeSerializer(many=True))
    @action(detail=True, methods=['post'], url_path='relance/initialiser',
            permission_classes=[IsResponsableOrAdmin], pagination_class=None)
    def initialiser_relance(self, request, pk=None):
        """Initialise (à la demande) une cadence de relance sur le lead depuis
        le gabarit de la société (Paramètres → CRM).

        Corps : ``{cadence}`` parmi `contact` (défaut), `apres_devis`,
        `reveil`, `generique` — 400 sur toute autre valeur. IDEMPOTENT PAR
        CADENCE : un second appel renvoie le plan existant sans rien dupliquer
        (voir ``services.initialiser_plan_relance``). Un lead « ne plus
        contacter » est refusé (409 : un ÉTAT de la fiche, ERR-ENF11-FUZZ-CRM) :
        c'est une demande explicite de la personne, pas un réglage à
        contourner. Un ``devis`` qui n'est pas un devis envoyé de ce lead : 404 ;
        le motif d'arrêt manquant ou une autre cadence déjà active : 409.

        CAD51 — relancer une cadence PLUS prioritaire que celle en cours
        l'ARRÊTE : jamais en silence. Sans ``confirmer_remplacement: true``,
        refus 409 AVANT toute écriture, qui nomme la ou les cadences arrêtées
        et le nombre de touches ouvertes perdues (``remplacement``) ; avec la
        confirmation, ``motif`` est OBLIGATOIRE (400 qui nomme le champ,
        comme « Arrêter la cadence ») et l'arrêt est tracé sous ce motif.

        CAD55 — « Après devis » depuis la fiche rattache le devis ENVOYÉ du
        lead à TOUTES les touches (et pose sa validité) : un seul → rattaché
        d'office ; plusieurs → 409 ``devis_a_choisir`` (le plus récent
        proposé), la réponse revient en ``devis`` ; aucun → 409
        ``sans_devis`` qui le dit AVANT le lancement, ``sans_devis_confirme:
        true`` lance quand même. Les questions en attente partent ENSEMBLE
        dans un seul 409.
        Forme : ``contract_samples/lead_relance_initialiser.json``."""
        lead = self.get_object()
        # api-fuzz PR #1176 — un corps tableau levait ``.get`` (500) : 400.
        cadence = (corps_objet(request).get('cadence') or Cadence.CONTACT)
        refus = _refus_de_demarrage(lead, cadence)
        if refus is not None:
            return refus
        return _demarrer_le_suivi(request, lead, cadence)

    # ENF11 (api-fuzz-full 24/10) : textes STRICTS — motif non blanc et
    # cadences « sans caractère nul » (le serveur refuse le nul en 400 : un
    # texte simple le publiait permis).
    @extend_schema(request=sd.corps('CrmArreterRelanceRequest',
                                    cadences=serializers.ListField(
                                        child=ChaineStricte(allow_blank=True), required=False),
                                    motif=ChaineStricte()), responses=sd.OBJ)
    @action(detail=True, methods=['post'], url_path='relance/arreter',
            permission_classes=[IsResponsableOrAdmin])
    @_geste_atomique
    def arreter_relance(self, request, pk=None):
        """MRY9 — Arrête les cadences en cours du lead. Corps : ``{motif}``
        OBLIGATOIRE (400 sinon) et ``{cadences: [...]}`` optionnel.

        Le motif n'est pas une politesse : c'est lui qui distingue plus tard
        « joint » d'un abandon dans le KPI de cadence (MRY21), et il est écrit
        sur chaque touche arrêtée. Idempotent : zéro touche ouverte renvoie
        ``{arretees: 0}`` sans rien journaliser."""
        lead = self.get_object()
        # Nocturne 24/10 : un motif non texte (``.strip()``) ou porteur d'un
        # NUL, des cadences non textes ou à NUL (littéral SQL refusé par
        # Postgres) répondaient 500 — 400 nommant le champ.
        motif = texte_verifie(request, 'motif')
        if not motif:
            return Response(
                {'motif': "Le motif d'arrêt est obligatoire."},
                status=status.HTTP_400_BAD_REQUEST)
        cadences = request.data.get('cadences') or None
        if cadences is not None and not isinstance(cadences, list):
            return Response(
                {'cadences': 'Liste de suivis attendue.'},
                status=status.HTTP_400_BAD_REQUEST)
        if cadences and not all(isinstance(c, str) and '\x00' not in c
                                for c in cadences):
            return Response(
                {'cadences': 'Liste de textes (sans caractère nul) attendue.'},
                status=status.HTTP_400_BAD_REQUEST)
        from .cadence_config import CLE_DECIDER_SUITE
        from .cadence_filet import assurer_prochaine_etape_apres_succes
        from .cadence_plan import arreter_cadence
        arretees = arreter_cadence(
            lead, user=request.user, motif=motif, cadences=cadences)
        # L5S-050 — arrêter n'est pas décider : une fiche encore ouverte garde
        # une suite. Le filet ne pose rien sur une fiche close ni quand une
        # étape reste ouverte, et un devis envoyé ne relance pas le suivi.
        assurer_prochaine_etape_apres_succes(
            lead, request.user, cle=CLE_DECIDER_SUITE, avec_plan_devis=False)
        return Response({'arretees': arretees}, status=status.HTTP_200_OK)

    @extend_schema(request=sd.corps('CrmPoserSuiteRequest',
                                    type=serializers.ChoiceField(choices=sorted(TYPES_DE_SUITE)),
                                    rappel_le=sd.ChampJour(),
                                    rappel_heure=serializers.RegexField(sd.MOTIF_HEURE, required=False),
                                    note=ChaineStricte(required=False, allow_blank=True, max_length=500)),
                   responses=RelanceEtapeSerializer)
    @action(detail=True, methods=['post'], url_path='relance/poser-suite',
            permission_classes=[IsResponsableOrAdmin,
                                DroitDeLaGrille('crm_modifier')])
    @_geste_atomique
    def poser_suite(self, request, pk=None):
        """« Poser une suite » : UNE étape, au type et à la date choisis, sur une
        fiche qui n'en a aucune ; contrat ``lead_poser_suite.json``."""
        lead = self.get_object()
        texte_verifie(request, 'type', 'rappel_le', 'rappel_heure', 'note')
        saisie, refus = controler_suite(request.data)
        if refus:
            corps = {'erreurs': {refus.champ: refus.phrase}}
            return Response(corps, status=refus.statut)
        type_suite, quand, note = saisie
        etape = poser_suite(
            lead, request.user, type_suite=type_suite, quand=quand, note=note,
            heure_donnee=bool((request.data.get('rappel_heure') or '').strip()))
        return Response(RelanceEtapeSerializer(
            etape, context={'request': request}).data)

    @extend_schema(request=sd.corps('CrmLeadRecontactRequest', canal=ChoixDocumente(choices=CANAUX_RECONTACT_API),
                                    note=ChaineStricte(required=False, allow_blank=True)), responses=sd.OBJ)
    @action(detail=True, methods=['post'], permission_classes=[IsResponsableOrAdmin])
    @_geste_atomique
    def recontact(self, request, pk=None):
        """CADV35 — le client d'un lead au Froid revient ; contrat `lead_recontact.json`."""
        from .cadence_reponses import enregistrer_recontact, refus_recontact
        lead, canal = self.get_object(), texte_verifie(request, 'canal', 'note')
        refus_recontact(lead, canal)
        etape = enregistrer_recontact(lead, request.user, canal=canal, note=request.data.get('note'))
        return Response({'etape': getattr(etape, 'cle', ''), 'stage': lead.stage})

    @extend_schema(request=sd.corps('CrmPlacementCadencesRequest', apply=serializers.BooleanField(required=False),
                                    limite=serializers.IntegerField(required=False, min_value=1, max_value=200)),
                   responses=sd.OBJ)
    @action(detail=False, methods=['post'], url_path='placement-cadences',
            permission_classes=[IsResponsableOrAdmin])
    def placement_cadences(self, request):
        """MRY30 — Place les ANCIENS leads dans les cadences du moteur.

        Corps ``{"apply": false, "limite": 40}`` — ``{"apply": false}``
        (défaut) = APERÇU, n'écrit rien ; ``{"apply": true}`` applique AU PLUS
        ``limite`` leads (1..200, défaut 40) et renvoie ``restants`` : l'écran
        rappelle tant qu'il est > 0. Réponse = forme
        `contract_samples/placement_anciens_leads.json` dans les deux cas —
        c'est le point : l'aperçu et l'application rendent le MÊME rapport,
        seuls ``applique``/``restants`` changent, si bien que l'écran ne peut
        pas afficher deux choses différentes selon le mode.

        Le LOT existe pour une raison mesurée : le 07/09/2026, un aperçu sur
        277 candidats a dépassé les 20 s du délai axios et nginx a journalisé
        deux 499. L'aperçu est désormais un calcul pur, et l'application ne
        traite qu'un lot par requête — les deux moitiés du même incident.

        Ouvert à tout rôle qui écrit dans le CRM, Commercial compris, et borné
        aux fiches qu'il voit (D-ACRM-2, L5S-218) : un Commercial ne place que
        ses dossiers. Technicien et lecteur : 403 — garde répétée dans ``get_permissions``, qui PRIME sur
        le ``permission_classes`` de l'@action (bug CI #25)."""
        # CI #997 (fuzz) — ``apply`` est un booléen publié : absent = aperçu,
        # mais ``null`` / ``""`` étaient lus comme « absent » (200).
        apply = corps_objet(request).get('apply', False)
        if not isinstance(apply, bool):
            return Response(
                {'apply': 'Booléen attendu (true pour appliquer).'},
                status=status.HTTP_400_BAD_REQUEST)
        from .cadence_initialisation import limite_du_lot_de_placement
        from .cadence_placement import (
            PLACEMENT_LOT_DEFAUT,
            PLACEMENT_LOT_MAX,
            placer_anciens_leads,
        )
        limite = limite_du_lot_de_placement(request.data)
        if limite is None:
            # LEVÉ, pas renvoyé : `check_api_shapes` lit le CONTRAT d'une vue
            # comme l'union de tous ses `return Response({…})` littéraux — un
            # refus rendu de cette façon ferait entrer `limite` dans la forme
            # de la réponse, alors que c'est un champ du CORPS DE REQUÊTE.
            # DRF rend le même 400.
            raise DRFValidationError(
                {'limite': f'Entier attendu entre 1 et {PLACEMENT_LOT_MAX} '
                           f'(défaut {PLACEMENT_LOT_DEFAUT}).'})
        # ALEA25 — borné par la portée du viewset (société + équipe).
        from .cadence_placement import PlacementImpossible

        try:
            rapport = placer_anciens_leads(
                request.user.company, request.user, apply=apply,
                limite=limite, leads_en_portee=self._leads_en_portee())
        except PlacementImpossible as exc:
            raise _PlacementSuspendu(str(exc))
        return Response(rapport, status=status.HTTP_200_OK)

    # ── FG31 — File de relance du jour ───────────────────────────────────────
    @extend_schema(parameters=[sd.P_SCOPE], responses=sd.OBJ)
    @action(detail=False, methods=['get'], url_path='relances',
            pagination_class=None,  # ENF15 : liste calculée complète, jamais paginée
            permission_classes=[IsAnyRole])
    def relances(self, request):
        """File de relance consolidée.

        scope= overdue (en retard) | today (aujourd'hui) | week (cette semaine)
        Portée de visibilité de l'utilisateur respectée (scope_queryset).

        VX83 — la logique de sélection vit désormais dans
        ``crm.selectors.relances_du_jour`` (consommée aussi par « Ma file »
        cross-module) ; cette vue ne fait que la présenter (convention
        selectors — jamais deux implémentations divergentes).
        """
        from .selectors import relances_du_jour
        scope = request.query_params.get('scope', 'today')
        company = request.user.company if request.user.company_id else None
        qs = relances_du_jour(company, request.user, scope=scope)
        # CAD133 (fix CI #713) — les signaux comportement/fraîcheur sont annotés en
        # sous-requêtes, comme dans get_queryset() : sans cela chaque lead relit ses
        # agrégats (16 requêtes par carte sur la file du jour).
        from .signaux import annotations_signaux
        qs = qs.annotate(**annotations_signaux())
        # APRF18 — sérialisation EN LOT (mêmes cartes que la liste).
        return Response({'count': qs.count(),
                         'results': self._serialiser_leads_en_lot(qs)})

    # ── MRY21 — KPI de cadence (Cockpit + bilan hebdomadaire) ────────────────
    # PACT7 — SANS cette déclaration, le schéma publierait cet agrégat avec le
    # `LeadSerializer` du ViewSet alors qu'il renvoie sept chiffres : un schéma
    # qui MENT est pire qu'un schéma vide. `allow_null` partout où le contrat
    # MRY25 prévoit `null` sur un dénominateur vide.
    @extend_schema(parameters=[sd.P_JOURS], responses=inline_serializer('CrmKpiCadences', {
        'joints_sous_5j_pct': serializers.FloatField(allow_null=True),
        'joints_sous_5j': serializers.IntegerField(),
        'leads_crees': serializers.IntegerField(),
        'cadences_completes': serializers.IntegerField(),
        'cadences_arretees_joint': serializers.IntegerField(),
        'perdus_avec_motif_pct': serializers.FloatField(allow_null=True),
        'perdus_avec_motif': serializers.IntegerField(),
        'perdus': serializers.IntegerField(),
        'signatures': serializers.IntegerField(),
        'devis_envoyes': serializers.IntegerField(),
        'tentatives_moy_avant_abandon': serializers.FloatField(
            allow_null=True),
    }))
    @action(detail=False, methods=['get'], url_path='kpi-cadences',
            permission_classes=[IsAnyRole])
    def kpi_cadences(self, request):
        """Forme `kpi_cadences` (contrat MRY25). ``?jours=`` (30).

        `null` dès qu'un dénominateur est 0 — jamais un 0 % qui se lirait
        comme un échec là où il n'y a rien à mesurer. L5S-216 — bornés aux
        fiches que le demandeur voit."""
        jours = entier_param(request, 'jours', 30, mini=1, maxi=365,
                             tolerant=True)
        from .cadence_selectors import kpi_cadences as _kpi
        from .cadence_selectors import portee_des_agregats
        return Response(_kpi(request.user.company, jours=jours,
                             portee=portee_des_agregats(request.user)))

    # ── CAD-I ── CAD87 — les trois mesures de la cadence ─────────────────────
    # PACT7 — même raison que `kpi_cadences` : un agrégat déclare sa forme,
    # sinon le schéma publierait le `LeadSerializer` du ViewSet à sa place.
    @extend_schema(parameters=[sd.P_JOURS], responses=inline_serializer('CrmMesureCadence', {
        'jours': serializers.IntegerField(),
        'source_issue': serializers.CharField(),
        'taux_joint_par_creneau': serializers.ListField(
            child=serializers.DictField()),
        'signatures_par_touches_consommees': serializers.ListField(
            child=serializers.DictField()),
        'part_contact_et_langue': serializers.DictField(),
        # CAD178 — additif : les 4 gestes clés, par famille d'appareil.
        'gestes_par_appareil': serializers.ListField(
            child=serializers.DictField()),
    }))
    @action(detail=False, methods=['get'], url_path='mesure-cadence',
            permission_classes=[IsAnyRole])
    def mesure_cadence(self, request):
        """Forme `mesure_cadence` (CAD87/CAD178). ``?jours=`` (90, borné
        [1, 365]).

        LECTURE SEULE, bornée aux fiches que le demandeur voit (L5S-216 ;
        hors « toute la société », `gestes_par_appareil` est vide : ce
        compteur ne connaît ni fiche ni personne). Quatre mesures et rien
        d'autre : taux de joint par (touche × heure × jour × canal),
        signatures par nombre de touches consommées, part de « WhatsApp
        uniquement » et de darija, et (CAD178) les gestes clés (Fait,
        Reporter, Appeler, WhatsApp) par famille d'appareil. Aucun seuil,
        aucune couleur — le jugement reste humain, et `null`/liste vide dès
        qu'un dénominateur est 0 ou qu'aucun geste n'a encore été compté."""
        from .cadence_selectors import portee_des_agregats
        from .mesure_cadence import JOURS_MESURE_DEFAUT
        from .mesure_cadence import mesure_cadence as _mesure
        jours = entier_param(request, 'jours', JOURS_MESURE_DEFAUT,
                             mini=1, maxi=365,
                             tolerant=True)
        return Response(_mesure(request.user.company, jours=jours,
                                portee=portee_des_agregats(request.user)))

    # ── CAD-L ── CAD148 — le panneau d'appel guidé.
    @extend_schema(responses=sd.OBJ)
    @action(detail=True, methods=['get'], url_path='panneau-appel',
            permission_classes=[IsAnyRole])
    def panneau_appel(self, request, pk=None):
        """CAD148 — tout ce qu'un écran d'appel attend du serveur, en UNE
        réponse : segment, touche en cours, script rendu, questions encore à
        poser (jamais une déjà répondue) et, par équipement, « compté dans
        l'étude » ou le champ qui lui manque.

        Contrat : `apps/crm/contract_samples/panneau_appel.json` (CAD147).
        Lecture seule, company-scopée par `get_object()` — aucune écriture."""
        from .panneau_appel import panneau_appel as _panneau
        lead = self.get_object()
        return Response(_panneau(lead, request=request, user=request.user))

    @extend_schema(
        request=sd.corps(
            'CrmDeleguerRequest',
            vers=serializers.IntegerField(),
            de=serializers.IntegerField(required=False, allow_null=True),
            prevenir_clients=serializers.BooleanField(required=False),
            lead_ids=serializers.ListField(
                child=serializers.IntegerField(), required=False, allow_null=True,
                min_length=1, max_length=200,
                help_text='Ces fiches seulement ; absent : tous ses dossiers.')),
        parameters=[
            sd.param_entier_ou_vide('vers', 'Collègue qui reçoit (aperçu GET).'),
            sd.param_entier_ou_vide('de', "Propriétaire actuel ; défaut : l'appelant."),
            sd.P_LEAD_IDS],
        responses=sd.OBJ)
    @action(detail=False, methods=['get', 'post'], url_path='deleguer',
            permission_classes=[IsResponsableOrAdmin,
                                DroitDeLaGrille('crm_reassign')])
    def deleguer(self, request):
        """17/11/2026 — « Déléguer mes dossiers » : les leads encore à travailler
        d'un responsable passent à un collègue (voir ``delegation.py``).

        GET ``?vers=&de=&lead_ids=1,2`` = l'aperçu (dossiers, touches ouvertes,
        en retard) ; POST ``{vers, de?, prevenir_clients?, lead_ids?}`` =
        l'écriture. ``lead_ids`` : ces fiches seulement (L5S-096). Société et acteur
        viennent du serveur ; droit ``crm_reassign`` (get_permissions)."""
        from .delegation import (
            DelegationRefusee, apercu_delegation, deleguer_dossiers,
            resoudre_delegation, resoudre_fiches)
        ecriture = request.method == 'POST'
        corps = (corps_objet(request) if ecriture
                 else _fiches_de_l_adresse(request.query_params))
        try:
            de, vers = resoudre_delegation(
                request.user, corps, exiger_vers=ecriture)
            lead_ids = resoudre_fiches(request.user, de, corps)
            nom = (vers.first_name or vers.username) if vers else ''
            if not ecriture:
                return Response({
                    'de': de.pk, 'vers': vers.pk if vers else None,
                    'vers_nom': nom,
                    **apercu_delegation(request.user, de, lead_ids)})
            prevenir = corps.get('prevenir_clients', False)
            if not isinstance(prevenir, bool):
                raise DelegationRefusee(
                    'prevenir_clients', 'Vrai ou faux attendu.')
            resultat = deleguer_dossiers(
                request.user, de, vers, prevenir_clients=prevenir,
                lead_ids=lead_ids)
        except DelegationRefusee as refus:
            return Response({refus.champ: [refus.message],
                             'detail': refus.message}, status=refus.statut)
        return Response({'de': de.pk, 'vers': vers.pk, 'vers_nom': nom,
                         **resultat})

    @extend_schema(methods=['GET'], parameters=[sd.param_entier_borne(
        'page', 1, ID_MAXI, 'La page de « dossiers » (30 par page, 1 par '
        'défaut) ; au-delà de la dernière, la dernière est servie.')])
    @extend_schema(
        request=sd.corps(
            'CrmListeFroideRequest',
            nombre=serializers.IntegerField(required=False, min_value=1, max_value=PRISE_MAX)),
        responses=sd.OBJ)
    @action(detail=False, methods=['get', 'post'], url_path='liste-froide',
            permission_classes=[IsResponsableOrAdmin,
                                DroitDeLaGrille('crm_modifier')])
    def liste_froide(self, request):
        """17/11/2026 — la liste froide de l'APPELANT (``liste_froide.py``,
        contrat ``liste_froide.json``) : GET = ce que la carte du cockpit
        montre, page ``?page=`` de ``dossiers`` comprise ;
        POST ``{nombre: 1..30}`` = prendre ces dossiers (un appel posé
        au prochain créneau sur chacun). Seuls ses propres leads ; société et
        acteur viennent du serveur ; droit ``crm_modifier`` (get_permissions)."""
        from .liste_froide import PRISE_PROPOSEE, PriseRefusee, etat_liste_froide, prendre_dossiers
        company = request.user.company
        if request.method != 'POST':
            return Response(etat_liste_froide(
                company, request.user,
                entier_borne_param(request, 'page') or 1))
        corps = corps_objet(request)
        try:
            resultat = prendre_dossiers(
                company, request.user, corps.get('nombre', PRISE_PROPOSEE))
        except PriseRefusee as refus:
            return Response({refus.champ: [refus.message],
                             'detail': refus.message}, status=refus.statut)
        return Response(resultat)
