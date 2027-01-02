"""XKB1 — Boîte d'approbations centralisée (agrégateur cross-app).

Un écran unique listant TOUT ce qui attend l'approbation de l'utilisateur
courant à travers les modules, agrégé depuis les sources d'objets « en
attente » existantes :

  * ``automation.AutomationApproval`` (status pending) — via
    ``apps.automation.selectors.approvals_en_attente`` +
    ``apps.automation.services.decider_approval`` ;
  * ``automation.ApprovalRequest`` (demande libre, status pending) — via
    ``apps.automation.selectors.demandes_libres_en_attente`` +
    ``apps.automation.services.decide_request`` ;
  * ``ged.DemandeApprobation`` (statut en_attente) — via
    ``apps.ged.selectors.demandes_approbation_en_attente`` +
    ``apps.ged.services.avancer_chaine_approbation_ged``/``reject_demande`` ;
  * ``installations.DemandeAchat`` (statut soumise, FG310 — vit dans
    installations, PAS stock) — via
    ``apps.installations.selectors.demandes_achat_en_attente`` +
    ``apps.installations.services.decider_demande_achat`` ;
  * ``core.WorkflowStepInstance`` d'approbation en attente (moteur BPM
    FG366) — via ``core.workflow.pending_steps_for_company`` +
    ``core.workflow.decide_step``.

La remise devis (garde synchrone 403 ``_guard_discount_approval``) n'est PAS
une source : elle ne produit aucun objet « en attente ».

Lecture EXCLUSIVEMENT via les selectors des apps cibles ; écriture
EXCLUSIVEMENT via leurs services. Jamais d'import de ``models``/``views``
d'une autre app (contrat import-linter). ``core`` est fondation, importable
directement (``core.workflow``)."""
import datetime
import re
from bisect import bisect_right
from decimal import Decimal
from functools import partial

from django.core.exceptions import PermissionDenied
from django.utils import timezone
from django.utils.text import Truncator
from rest_framework.decorators import (
    api_view, parser_classes, permission_classes, throttle_classes)
from rest_framework.parsers import JSONParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle

from authentication.permissions import IsAnyRole
from apps.automation import sa_demande
from core import passe_outre
from core.champs_stricts import ChaineStricte
from core.openapi_erreurs import EXTENSION_CORPS_RESSERRE
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers as drf_serializers

from . import approbations_droits
from .schema_fields import champ_choix
from drf_spectacular.utils import inline_serializer

import logging

logger = logging.getLogger(__name__)


def _co(user):
    if user.company_id:
        return user.company
    return None


def _ligne_automation(approval):
    from apps.notifications import selectors as notifications_selectors
    # VX218 — état de relance/escalade YEVNT9 (la seule source de cet
    # agrégateur balayée par `sweep_approval_reminders` aujourd'hui ; jamais
    # fabriqué pour les autres sources).
    # Une demande décidée n'est plus relancée : rien à lire.
    niveau_escalade, derniere_relance_le = (
        notifications_selectors.escalade_state_pour(approval)
        if approval.status == approval.Status.PENDING else (None, None))
    return {
        'id': approval.id,
        'libelle': approval.description or (
            approval.rule.nom if approval.rule_id else 'Automatisation'),
        'cree_le': approval.date_creation,
        'niveau_escalade': niveau_escalade,
        'derniere_relance_le': derniere_relance_le,
        # Approuver lance l'action gelée de la règle (``engine.run_approved``).
        'irreversible': True,
        'effet': "Une fois approuvée, l'action de la règle part aussitôt.",
    }


_MONTANT_SUR = re.compile(
    r'(?P<entier>\d{1,12}|\d{1,3}(?: \d{3}){1,3})(?:[.,](?P<decimales>\d{1,2}))?'
    r'(?: ?(?:dhs?|mad))?', re.IGNORECASE | re.ASCII)


def _montant_demande(payload):
    """Le montant écrit par le demandeur, ou ``None`` s'il n'y en a pas de
    lisible (champ libre du formulaire)."""
    # « 1 250,50 DH » se lit ; « 1.250 » peut dire mille deux cent cinquante
    # ou un et quart : il reste un texte, jamais un nombre deviné.
    texte = ' '.join(str((payload or {}).get('montant')).split())
    lu = _MONTANT_SUR.fullmatch(texte)
    if lu is None:
        return None
    return Decimal(lu['entier'].replace(' ', '')
                   + '.' + (lu['decimales'] or '0'))


def _detail_demande(req):
    """Ce que le demandeur a écrit hors montant, en une ligne : deux « Note de
    frais » se distinguent sans ouvrir la fiche."""
    from apps.automation.selectors import champs_de_la_demande

    from .approbations_fiche import _valeur_du_formulaire

    textes = [
        str(valeur) if cle == 'tiers'
        else f'{libelle} : {_valeur_du_formulaire(cle, valeur)}'
        for cle, libelle, valeur in champs_de_la_demande(req)
        if cle != 'montant' or _montant_demande(req.payload) is None]
    return Truncator(' · '.join(textes)).chars(120) or None


def _ligne_demande_libre(req):
    return {
        'id': req.id,
        'libelle': req.request_type.nom,
        'cree_le': req.date_creation,
        'montant': _montant_demande(req.payload),
        'detail': _detail_demande(req),
    }


def _ligne_ged(demande):
    return {
        'id': demande.id,
        'libelle': f'Document {getattr(demande.document, "nom", demande.document_id)}',
        'cree_le': demande.created_at,
    }


def _ligne_installations(da):
    return {
        'id': da.id,
        'libelle': f'Réquisition {da.reference}',
        # ZCTR9 — DemandeAchat.date_creation existe déjà (auto_now_add).
        'cree_le': da.date_creation,
        # ZCTR9 — seule source à porter une vraie priorité aujourd'hui.
        'priorite': da.priorite or None,
        # VX100 — montant réel (Σ lignes, property existante
        # ``montant_estime``, jamais fabriqué) ; alimente ``?trier=montant``.
        'montant': da.montant_estime,
        # VX100 — lien interne vers le chantier ciblé (patron VX79
        # ``/chantiers?id=<pk>``, jamais une route fabriquée) ; `None`
        # si la DA n'a pas de chantier rattaché (pas de fabrication).
        'lien': f'/chantiers?id={da.chantier_id}' if da.chantier_id else None,
    }


MOTIF_SA_DEMANDE_SEULE = 'À décider seule, avec un motif.'
MOTIF_FORMULAIRE = (
    "Le formulaire de cette étape est à compléter avant de l'approuver.")


def _ligne_workflow(step):
    from core.workflow import (
        _formulaire_incomplet as etape_au_formulaire_incomplet)

    return {
        'id': step.id,
        'libelle': step.step_def.nom if step.step_def_id else 'Étape workflow',
        # ZCTR9 — WorkflowStepInstance hérite de TimestampedModel.
        'cree_le': step.created_at,
        # Reste décidable (un refus n'exige rien) : la masquer la perdrait.
        'detail': (MOTIF_FORMULAIRE if etape_au_formulaire_incomplet(step)
                   else None),
    }


_LIGNES = {
    'automation': _ligne_automation,
    'demande_libre': _ligne_demande_libre,
    'ged': _ligne_ged,
    'installations': _ligne_installations,
    'workflow': _ligne_workflow,
}


def _cree_le(objet):
    """Le ``cree_le`` de sa ligne, sans construire la ligne."""
    return getattr(objet, 'date_creation', None) or objet.created_at


def _ligne(source, objet):
    """Une demande telle que la boîte la sert. Ce qu'une source ne possède pas
    (priorité, montant, lien, escalade) reste à ``None``, jamais fabriqué."""
    # Workflow : celui qui a démarré le circuit, jamais l'assigné ; ``None``
    # pour un démarrage système.
    demandeur = approbations_droits.demandeur_de(source, objet)
    return {
        'source': source,
        'demandeur': nom_de(demandeur),
        'priorite': None, 'montant': None, 'lien': None,
        'niveau_escalade': None, 'derniere_relance_le': None,
        'irreversible': False, 'effet': None, 'detail': None,
        'complement_possible': False,
        **_LIGNES[source](objet),
    }


def _lignes_en_attente(source, company):
    """TOUTES les demandes en attente d'une société, sans regarder qui peut
    les décider (« Ma file » de ``records`` et les rappels la lisent)."""
    return [_ligne(source, objet) for objet
            in approbations_droits.objets_en_attente(source, company)]


#: Les sources de la boîte.
SOURCES = tuple(_LIGNES)

# Lu par « Ma file » (``records``), qui compte chaque ligne SANS regarder qui
# peut la décider (ASEC101). Les demandes libres n'y entrent pas d'ici là :
# chacun, le demandeur compris, y verrait celles de tous.
_SOURCE_LOADERS = {
    source: partial(_lignes_en_attente, source) for source in SOURCES
    if source != 'demande_libre'}


def nom_de(compte):
    """Le nom montré d'un compte, ou ``None``."""
    return compte and (compte.get_full_name() or compte.username)


def _au_nom_de(absent):
    if absent is None:
        return None
    return {'id': absent.pk, 'nom': nom_de(absent)}


def masquer_achats(lignes, user):
    """APFS26 (D-ASTK-2) — le montant d'une réquisition est une estimation
    d'ACHAT : sans ``prix_achat_voir``, il est retiré, dans chaque vue."""
    if not getattr(user, 'can_view_buy_prices', False):
        for ligne in lignes:
            if ligne['source'] == 'installations':
                ligne['montant'] = None
    return lignes


def _motif_hors_lot(source, objet, droit):
    """Pourquoi cette demande ne s'approuve jamais en lot, ou ``None`` : la
    case ne se coche pas, le total annoncé est celui qui sera décidé."""
    from core.workflow import (
        _formulaire_incomplet as etape_au_formulaire_incomplet)

    if droit.passe_outre:
        return MOTIF_SA_DEMANDE_SEULE
    if source == 'workflow' and etape_au_formulaire_incomplet(objet):
        return MOTIF_FORMULAIRE
    return None


def _lignes_a_decider(user, sources, voit_tout):
    """Ce que ``user`` peut décider ; tout ce qui attend pour le Directeur,
    chaque demande qu'il ne peut pas décider portant son motif."""
    lignes = []
    decideur = approbations_droits.Decideur(user)
    for source, objet, droit in approbations_droits.examiner(
            decideur, sources):
        if not (droit.peut or voit_tout):
            continue
        demandeur = approbations_droits.demandeur_de(source, objet)
        ma_demande = decideur.est(getattr(demandeur, 'pk', None))
        lignes.append({
            **_ligne(source, objet),
            'peut_decider': droit.peut,
            'motif_blocage': droit.motif,
            # H7 : il peut la décider, mais en écrivant pourquoi.
            'passe_outre': droit.passe_outre,
            'ma_demande': ma_demande,
            'au_nom_de': _au_nom_de(droit.au_nom_de),
            'motif_hors_lot': _motif_hors_lot(source, objet, droit),
            # Seule une demande libre se renvoie à son demandeur, et jamais
            # à soi-même.
            'complement_possible': (source == 'demande_libre' and droit.peut
                                    and not ma_demande),
        })
    return lignes


def _anciennetes(dates, company):
    """ZCTR9 — pour chaque date de ``dates``, les jours OUVRÉS écoulés jusqu'à
    aujourd'hui (calendrier de la société, FG5). Le jour de création n'est pas
    compté (symétrique à ``ajouter_jours_ouvres``) ; 0 sans date. Le calendrier
    est lu une fois pour toutes les demandes."""
    from apps.notifications import calendar_utils

    jours = [d.date() if hasattr(d, 'date') else d for d in dates]
    today = timezone.localdate()
    # Borne dure : une demande en attente ne vit pas des années.
    debut = max(min((d for d in jours if d), default=today),
                today - datetime.timedelta(days=3660))
    ouvres = sorted(calendar_utils.jours_ouvres_entre(company, debut, today))
    return [len(ouvres) - bisect_right(ouvres, d) if d else 0 for d in jours]


#: États d'une demande suivie (« Mes demandes », « Décidées »).
ETAT_EN_ATTENTE = 'en_attente'


def _enrichir_urgence(items, company):
    """ZCTR9 — ajoute ``anciennete_jours`` (jours ouvrés en attente) et
    ``en_retard`` (au-delà du SLA société, défaut 3 j ouvrés — FG5 jours
    ouvrés) à chaque item, en place. Retourne la liste enrichie."""
    from apps.reporting.models import ApprobationSlaConfig

    sla_jours = ApprobationSlaConfig.sla_jours_pour(company)
    anciennetes = _anciennetes([it.get('cree_le') for it in items], company)
    for it, anciennete in zip(items, anciennetes):
        it['anciennete_jours'] = anciennete
        # Une demande décidée ou renvoyée n'attend plus personne.
        it['en_retard'] = (it.get('etat', ETAT_EN_ATTENTE) == ETAT_EN_ATTENTE
                           and anciennete >= sla_jours)
    return items


def resume_a_decider(user):
    """La file « À décider » en trois valeurs, pour l'accueil : combien
    ``user`` peut en décider, combien sont en retard (la règle de la boîte), et
    la plus ancienne en une phrase. Aucune requête par demande."""
    from apps.reporting.models import ApprobationSlaConfig

    a_decider = [
        (source, objet) for source, objet, droit
        in approbations_droits.examiner(approbations_droits.Decideur(user))
        if droit.peut]
    if not a_decider:
        return 0, 0, None
    dates = [_cree_le(objet) for _source, objet in a_decider]
    sla_jours = ApprobationSlaConfig.sla_jours_pour(user.company)
    en_retard = sum(anciennete >= sla_jours for anciennete
                    in _anciennetes(dates, user.company))
    rang = min(range(len(dates)), key=dates.__getitem__)
    libelle = _ligne(*a_decider[rang])['libelle']
    quand = timezone.localtime(dates[rang])
    return len(a_decider), en_retard, (
        f'La plus ancienne : {libelle}, demandée le {quand:%d/%m}.')


_TRI_URGENCE = 'urgence'
_TRI_ANCIENNETE = 'anciennete'
_TRI_MONTANT = 'montant'
_TRI_IA = 'ia'
_TRIS_VALIDES = {_TRI_URGENCE, _TRI_ANCIENNETE, _TRI_MONTANT, _TRI_IA}

# NTAI37 — poids du score de priorisation « ia ». PUR (aucun appel LLM) :
# une combinaison DÉTERMINISTE de trois signaux déjà présents sur chaque item
# — jamais un chiffre inventé. Plafonds explicites pour qu'un seul signal
# extrême (une ancienneté de plusieurs années, un montant à 7 chiffres) ne
# domine pas tout le score.
_IA_POIDS_RETARD = 5.0
_IA_POIDS_ESCALADE = 3.0
_IA_POIDS_RELANCE = 1.5
_IA_ANCIENNETE_PLAFOND_JOURS = 30
_IA_MONTANT_PLAFOND = 1_000_000


def _score_ia(item):
    """NTAI37 — score de priorisation DÉTERMINISTE + une raison courte en
    clair, à partir des SEULS signaux déjà portés par l'item (urgence/SLA
    ZCTR9, montant réel VX100, escalade VX218) — jamais un signal fabriqué
    pour l'occasion. Renvoie ``(score, raison)``."""
    raisons = []
    score = 0.0

    if item.get('en_retard'):
        score += _IA_POIDS_RETARD
        raisons.append(
            'en retard (%s j ouvrés)' % item.get('anciennete_jours', 0))

    niveau = item.get('niveau_escalade')
    if niveau == 'escalade':
        score += _IA_POIDS_ESCALADE
        raisons.append('escaladée')
    elif niveau == 'relance':
        score += _IA_POIDS_RELANCE
        raisons.append('déjà relancée')

    anciennete = min(item.get('anciennete_jours', 0) or 0,
                     _IA_ANCIENNETE_PLAFOND_JOURS)
    score += anciennete / _IA_ANCIENNETE_PLAFOND_JOURS

    montant = item.get('montant')
    if montant:
        score += min(float(montant), _IA_MONTANT_PLAFOND) / _IA_MONTANT_PLAFOND
        if not item.get('en_retard'):
            raisons.append('montant élevé (%s MAD)' % montant)

    if not raisons:
        raisons.append(
            'ancienneté %s j ouvrés' % item.get('anciennete_jours', 0))
    return round(score, 4), ', '.join(raisons)


def _enrichir_score_ia(items):
    """NTAI37 — ajoute ``score_ia``/``raison_ia`` à chaque item, en place.
    Suppose ``_enrichir_urgence`` déjà appliqué (lit ``en_retard``/
    ``anciennete_jours``)."""
    for it in items:
        score, raison = _score_ia(it)
        it['score_ia'] = score
        it['raison_ia'] = raison
    return items


def _trier_items(items, trier):
    """ZCTR9 — tri des items agrégés selon ``?trier=``.

    - ``urgence`` : en retard d'abord, puis ancienneté décroissante.
    - ``anciennete`` : ancienneté décroissante (plus vieux en premier).
    - ``montant`` : demandes avec un montant connu d'abord (décroissant),
      celles sans montant (aucune source homogène ne l'expose aujourd'hui)
      en dernier, triées par ancienneté à défaut.
    - ``ia`` (NTAI37) : ``score_ia`` décroissant (urgence/impact combinés) —
      voir :func:`_score_ia`.
    Tri stable : conserve l'ordre source/id existant à valeur égale."""
    if trier == _TRI_URGENCE:
        items.sort(key=lambda it: (
            0 if it.get('en_retard') else 1, -it.get('anciennete_jours', 0)))
    elif trier == _TRI_ANCIENNETE:
        items.sort(key=lambda it: -it.get('anciennete_jours', 0))
    elif trier == _TRI_MONTANT:
        items.sort(key=lambda it: (
            it.get('montant') is None,
            -(it.get('montant') or 0),
            -it.get('anciennete_jours', 0)))
    elif trier == _TRI_IA:
        _enrichir_score_ia(items)
        items.sort(key=lambda it: -it.get('score_ia', 0))
    return items


_APPROBATIONS_APPROBATIONS_EN_ATTENTE_REPONSE = inline_serializer('ApprobationsApprobationsEnAttenteReponse', {
    'items': drf_serializers.JSONField(allow_null=True),
    'total': drf_serializers.JSONField(allow_null=True),
    'a_decider': drf_serializers.IntegerField(allow_null=True),
    'sla_jours': drf_serializers.IntegerField(),
    'vue': drf_serializers.CharField(),
    'voit_tout': drf_serializers.BooleanField(),
})

VUE_A_DECIDER = 'a_decider'
VUE_MES_DEMANDES = 'mes_demandes'
VUE_DECIDEES = 'decidees'
VUES = (VUE_A_DECIDER, VUE_MES_DEMANDES, VUE_DECIDEES)


def _lignes_de_la_vue(vue, user, sources, voit_tout):
    """Les demandes de ``vue`` pour ce compte, montants d'achat masqués
    AVANT tri et score IA."""
    from . import approbations_vues

    if vue == VUE_MES_DEMANDES:
        lignes = approbations_vues.lignes_mes_demandes(user, sources)
    elif vue == VUE_DECIDEES:
        lignes = approbations_vues.lignes_decidees(user, sources, voit_tout)
    else:
        lignes = _lignes_a_decider(user, sources, voit_tout)
    return masquer_achats(lignes, user)


#: Ordre servi sans ``trier`` : (champ, du plus récent au plus ancien).
_ORDRES = {VUE_MES_DEMANDES: 'cree_le', VUE_DECIDEES: 'decide_le'}


def _ordonner(items, vue):
    """La file suit la source ; une vue de suivi va du plus récent au plus
    ancien."""
    items.sort(key=lambda it: (it['source'], it['id']))
    champ = _ORDRES.get(vue)
    if champ:
        items.sort(key=lambda it: it[champ].timestamp() if it[champ] else 0,
                   reverse=True)
    return items


@extend_schema(
    parameters=[
        OpenApiParameter('vue', OpenApiTypes.STR, required=False,
                         enum=list(VUES), default=VUE_A_DECIDER),
        OpenApiParameter('source', OpenApiTypes.STR, required=False),
        OpenApiParameter('categorie', OpenApiTypes.STR, required=False),
        OpenApiParameter('priorite', OpenApiTypes.STR, required=False),
        OpenApiParameter('trier', OpenApiTypes.STR, required=False),
    ],
    responses={200: _APPROBATIONS_APPROBATIONS_EN_ATTENTE_REPONSE})
@api_view(['GET'])
@permission_classes([IsAnyRole])
def approbations_en_attente(request):
    """XKB1 — ``GET reporting/approbations-en-attente/``.

    Renvoie les demandes multi-modules EN ATTENTE que ce compte peut décider
    (H4, règles dans ``approbations_droits``), scopées à sa société (jamais
    une autre). Le Directeur reçoit tout ce qui attend (``voit_tout``) ; une
    demande qu'il ne peut pas décider porte ``peut_decider: false`` et la
    phrase ``motif_blocage``. Filtres :
      - ``?vue=a_decider`` (défaut), ``mes_demandes`` : ce que ce compte a
        demandé, dans tous ses états ; ``decidees`` : ce qu'il a décidé, ou
        qui l'a été en son nom, depuis 60 jours (tout pour le Directeur).
      - ``?source=`` — une seule source (``automation``/
        ``demande_libre``/``ged``/``installations``/``workflow``).
      - ``?categorie=`` — ZCTR9, alias de ``source`` (la seule facette de
        catégorie homogène à travers les sources aujourd'hui).
      - ``?priorite=`` — ZCTR9, ne retient que les items portant cette
        priorité exacte (seule ``installations`` en expose une aujourd'hui ;
        les autres sources n'ont pas de champ priorité — aucune fabrication
        de donnée, elles sont simplement exclues du filtre).
      - ``?trier=urgence|anciennete|montant`` — ZCTR9, voir ``_trier_items``.
    Chaque item porte désormais ``anciennete_jours`` (jours ouvrés en
    attente, FG5) et ``en_retard`` (au-delà du SLA société paramétrable,
    ``ApprobationSlaConfig``, défaut 3 j ouvrés). VX218 — chaque item porte
    aussi ``niveau_escalade`` (``None``/``'relance'``/``'escalade'``) et
    ``derniere_relance_le``, reflet lecture-seule de l'état YEVNT9
    (``ApprovalReminderState``) pour que le DEMANDEUR voie le niveau
    d'escalade de sa propre demande sans devoir être admin/manager ; seule
    la source ``automation`` est balayée par ce sweep aujourd'hui, les
    autres sources renvoient ces deux champs à ``None`` (jamais fabriqué).
    La réponse porte aussi ``sla_jours`` : le seuil (jours ouvrés) qui a
    calculé ``en_retard``, celui de la société, sinon le défaut."""
    from apps.reporting.models import ApprobationSlaConfig

    vue = request.query_params.get('vue') or VUE_A_DECIDER
    if vue not in VUES:
        return Response({'vue': ['Vue inconnue.']}, status=400)
    voit_tout = passe_outre.est_directeur(request.user)
    company = _co(request.user)
    if company is None:
        return Response({
            'items': [], 'total': 0, 'a_decider': 0,
            'sla_jours': ApprobationSlaConfig.sla_jours_pour(None),
            'vue': vue, 'voit_tout': voit_tout})

    source_filter = (
        request.query_params.get('source')
        or request.query_params.get('categorie'))
    sources = ([source_filter] if source_filter in SOURCES
               else list(SOURCES))

    items = _lignes_de_la_vue(vue, request.user, sources, voit_tout)
    items = _enrichir_urgence(items, company)

    priorite_filter = request.query_params.get('priorite')
    if priorite_filter:
        items = [it for it in items if it.get('priorite') == priorite_filter]

    items = _ordonner(items, vue)

    trier = request.query_params.get('trier')
    if trier in _TRIS_VALIDES:
        items = _trier_items(items, trier)

    return Response({
        'items': items, 'total': len(items),
        # Le nombre de la pastille et de la bande : le Directeur voit aussi
        # des demandes qu'il ne décide pas.
        'a_decider': (sum(it['peut_decider'] for it in items)
                      if vue == VUE_A_DECIDER else None),
        'sla_jours': ApprobationSlaConfig.sla_jours_pour(company),
        'vue': vue, 'voit_tout': voit_tout})


def _droit_avec_accord(source, objet, user, request):
    """Le droit de ``user`` sur cette demande. H7 — sur SA demande, le
    Directeur doit l'accord de passe-outre : l'en-tête et un motif écrit, dans
    la requête de cette seule décision. ``request=None`` (lot, notification) :
    aucun accord possible, même si l'en-tête y est."""
    droit = approbations_droits.droit_sur(
        source, objet, approbations_droits.Decideur(user))
    if not droit.passe_outre:
        return droit
    if request is None:
        raise PermissionDenied(MOTIF_SA_DEMANDE_SEULE)
    sa_demande.exiger_accord(request, user)
    return droit


def _decider_approbation_core(company, user, source, obj_id, decision, motif,
                              request=None):
    """Logique métier partagée par ``decider_approbation`` (vue DRF) et
    ``decider_en_masse`` (boucle en masse). Prend des arguments déjà
    parsés — aucune dépendance à un objet ``request`` — pour éviter tout
    besoin de fabriquer un faux ``HttpRequest`` lors des appels en boucle.
    ``request`` : celle d'une décision seule, à l'écran ; elle seule peut
    porter le passe-outre du Directeur (``_droit_avec_accord``).

    Retourne ``(status_code, body_dict)``."""
    if company is None:
        return 403, {'detail': 'Accès refusé.'}

    if source not in SOURCES:
        return 400, {'detail': 'Source inconnue.'}
    if decision not in ('approuver', 'refuser'):
        return 400, {'detail': 'Décision invalide.'}
    # VX101 — [BUG AUTH] `decider_demande_achat` (installations) ne vérifiait
    # AUCUN rôle au-delà de `IsAnyRole` : un commercial ou un technicien
    # pouvait approuver une réquisition d'achat. Point d'ancrage unique des
    # sources (`_decider_approbation_core`) : exige le tier Responsable/Admin
    # pour DÉCIDER (approuver/refuser) la source `installations`.
    if source == 'installations' and not user.is_responsable:
        return 403, {'detail': 'Réservé au Responsable ou à l\'Admin.'}
    approve = decision == 'approuver'
    if not approve and not motif:
        return 400, {'detail': 'Un motif de refus est obligatoire.'}

    objet = droit = None
    try:
        if source == 'automation':
            from apps.automation import selectors as automation_selectors
            from apps.automation import services as automation_services
            approval = (automation_selectors.approvals_en_attente(company)
                        .filter(id=obj_id).first())
            if approval is None:
                return 404, {'detail': 'Introuvable.'}
            objet = approval
            droit = _droit_avec_accord(source, objet, user, request)
            automation_services.decider_approval(
                approval, approve=approve, user=user, motif=motif)

        elif source == 'demande_libre':
            from apps.automation import selectors as automation_selectors
            from apps.automation import services as automation_services
            req = (automation_selectors.demandes_libres_en_attente(company)
                   .filter(id=obj_id).first())
            if req is None:
                return 404, {'detail': 'Introuvable.'}
            objet = req
            droit = _droit_avec_accord(source, objet, user, request)
            automation_services.decide_request(
                req, decider=user, approve=approve, note=motif)

        elif source == 'ged':
            from apps.ged import selectors as ged_selectors
            from apps.ged import services as ged_services
            demande = (ged_selectors.demandes_approbation_en_attente(company)
                       .filter(id=obj_id).first())
            if demande is None:
                return 404, {'detail': 'Introuvable.'}
            droit = approbations_droits.droit_sur(
                source, demande, approbations_droits.Decideur(user))
            if not droit.peut:
                return 403, {'detail': droit.motif}
            if approve:
                ged_services.avancer_chaine_approbation_ged(
                    demande, user=user, commentaire=motif)
            else:
                ged_services.reject_demande(
                    demande, user=user, commentaire=motif)

        elif source == 'installations':
            from apps.installations import selectors as installations_selectors
            from apps.installations import services as installations_services
            da = (installations_selectors.demandes_achat_en_attente(company)
                  .filter(id=obj_id).first())
            if da is None:
                return 404, {'detail': 'Introuvable.'}
            objet = da
            droit = _droit_avec_accord(source, objet, user, request)
            installations_services.decider_demande_achat(
                da, approuver=approve, user=user, motif_refus=motif)

        else:  # workflow
            from core import workflow as core_workflow
            step = next(
                (s for s in approbations_droits.etapes_actives(company)
                 if s.id == int(obj_id)), None) if obj_id else None
            if step is None:
                return 404, {'detail': 'Introuvable.'}
            objet = step
            droit = _droit_avec_accord(source, objet, user, request)
            core_workflow.decide_step(
                step, approve=approve, user=user, commentaire=motif,
                on_behalf_of=droit.au_nom_de)
    except sa_demande.AccordRequis:
        raise
    except (PermissionDenied, PermissionError) as exc:
        # APAR46 — « qui peut décider » est porté par le SERVICE source
        # (palier approbateur + séparation des tâches) : 403, jamais 400.
        # api-fuzz-full 28/10 : la GED lève ``PermissionError`` (demandeur =
        # décideur), qui tombait dans la garde générique → 400.
        return 403, {'detail': str(exc) or 'Accès refusé.'}
    except Exception as exc:  # garde générique : jamais de 500 opaque
        logger.warning("decider approbation core : échec ignoré, comportement dégradé", exc_info=True)
        return 400, {'detail': str(exc)}

    if droit is not None and droit.passe_outre:
        sa_demande.tracer_decision(objet, approve, request, user)
    return 200, {'detail': 'Décision enregistrée.'}


class _MotifDeRefusMixin:
    """ERR-ENF11-FUZZ-REPORTING — un REFUS porte un motif non blanc : règle
    rendue au CHAMP ``motif`` (400) et publiée (``REFUS_AVEC_MOTIF``) — la
    requête « refuser » sans motif était conforme au schéma puis refusée."""

    def validate(self, attrs):
        if attrs.get('decision') == 'refuser' and not (
                attrs.get('motif') or '').strip():
            raise drf_serializers.ValidationError(
                {'motif': ['Un motif de refus est obligatoire.']})
        return attrs


#: ``extensions`` de decider / decider-en-masse (``core.openapi_erreurs``).
REFUS_AVEC_MOTIF = {EXTENSION_CORPS_RESSERRE: {'anyOf': [
    {'properties': {'decision': {'enum': ['approuver']}}},
    {'required': ['motif'], 'properties': {
        'decision': {'enum': ['refuser']}, 'motif': {'pattern': r'\S'}}},
]}}


class DeciderApprobationSerializer(_MotifDeRefusMixin,
                                   drf_serializers.Serializer):
    source = drf_serializers.ChoiceField(choices=sorted(SOURCES))
    id = drf_serializers.IntegerField(min_value=1, max_value=2147483647)
    decision = champ_choix(['approuver', 'refuser'])
    motif = ChaineStricte(required=False, allow_blank=True)


class _ItemDecisionSerializer(drf_serializers.Serializer):
    source = drf_serializers.ChoiceField(choices=sorted(SOURCES))
    id = drf_serializers.IntegerField(min_value=1, max_value=2147483647)


class DeciderEnMasseSerializer(_MotifDeRefusMixin, drf_serializers.Serializer):
    items = _ItemDecisionSerializer(many=True)
    decision = champ_choix(['approuver', 'refuser'])
    motif = ChaineStricte(required=False, allow_blank=True)


class DeciderPushSerializer(drf_serializers.Serializer):
    token = drf_serializers.CharField()


_APPROBATIONS_DECIDER_APPROBATION_REPONSE = inline_serializer('ApprobationsDeciderApprobationReponse', {
    'detail': drf_serializers.JSONField(required=False, allow_null=True),
})


@extend_schema(
    request=DeciderApprobationSerializer, extensions=REFUS_AVEC_MOTIF,
    responses={200: _APPROBATIONS_DECIDER_APPROBATION_REPONSE})
@api_view(['POST'])
@parser_classes([JSONParser])  # ERR-ENF11-FUZZ-REPORTING : corps JSON publié
@permission_classes([IsAnyRole])
def decider_approbation(request):
    """XKB1 — ``POST reporting/approbations-en-attente/decider/``.

    Corps : ``{source, id, decision: 'approuver'|'refuser', motif}``. Le motif
    est OBLIGATOIRE pour un refus. Le Directeur sur sa propre demande reçoit un
    409 marqué ``passe_outre``, puis rejoue avec l'en-tête et un
    ``motif_passe_outre`` (H7, ``_droit_avec_accord``). Approuve/refuse en appelant le service de
    l'app source (jamais de mutation directe depuis reporting) puis
    journalise (le journal reste porté par l'app source, ex. TicketActivity /
    AutomationApproval.decided_at — pas de duplication ici)."""
    company = _co(request.user)
    # ERR-ENF11-FUZZ-REPORTING — corps validé par le serializer publié : un
    # corps non-objet (liste…) cassait `.get` en 500 ; source/décision/id hors
    # schéma = 400 nommant le champ.
    entree = DeciderApprobationSerializer(data=request.data)
    if not entree.is_valid():
        return Response(entree.errors, status=400)
    source = entree.validated_data['source']
    obj_id = entree.validated_data['id']
    decision = entree.validated_data['decision']
    motif = (entree.validated_data.get('motif') or '').strip()

    status_code, body = _decider_approbation_core(
        company, request.user, source, obj_id, decision, motif, request)
    return Response(body, status=status_code)


MOTIF_LOT_MELANGE = (
    "Le lot mélange des demandes de natures différentes : choisissez des "
    "demandes du même type et de la même étape.")
MOTIF_FORMULAIRE_SEUL = 'Cette étape porte un formulaire : décidez-la seule.'


def _approuver_en_masse_suppleant(company, user, steps, motif):
    """L5 (H5) — le lot d'un suppléant sans droit propre, que
    ``core.workflow.approuver_en_masse`` refuse en entier : mêmes bornes (une
    seule nature de demande), chaque étape décidée « au nom de » par le chemin
    d'une décision seule."""
    from core.workflow import cohorte_approbation

    melange = len({cohorte_approbation(s) for s in steps}) > 1
    resultats = []
    for step in steps:
        if melange:
            ok, detail = False, MOTIF_LOT_MELANGE
        elif step.step_def.formulaire_id:
            ok, detail = False, MOTIF_FORMULAIRE_SEUL
        else:
            code, corps = _decider_approbation_core(
                company, user, 'workflow', step.id, 'approuver', motif)
            ok, detail = code == 200, corps['detail']
        resultats.append({
            'source': 'workflow', 'id': step.id, 'ok': ok, 'detail': detail})
    return resultats


def _approuver_en_masse_workflow(company, user, workflow_items, motif):
    """WFL16-INBOX — route les items ``source='workflow'`` d'une approbation
    groupée via ``core.workflow.approuver_en_masse`` (NTWFL16, livré) au lieu
    de les décider un par un via ``_decider_approbation_core`` : ce dernier
    n'appliquait AUCUNE garde de cohorte — un lot mélangeant deux types
    d'objet ou deux paliers différents « passait » silencieusement, alors que
    ``approuver_en_masse`` l'exige explicitement (même type d'objet + même
    palier pour tout le lot, sinon ``ValueError``).

    Renvoie une liste d'entrées ``{source, id, ok, detail}`` — même forme que
    la boucle historique, pour ne rien changer côté frontend."""
    from core import workflow as core_workflow

    resultats = []
    ids_par_item = {}
    for item in workflow_items:
        try:
            ids_par_item[item.get('id')] = int(item.get('id'))
        except (TypeError, ValueError):
            resultats.append({
                'source': 'workflow', 'id': item.get('id'), 'ok': False,
                'detail': 'Identifiant invalide.',
            })

    voulus = set(ids_par_item.values())
    steps = [
        s for s in approbations_droits.etapes_actives(company)
        if s.id in voulus
    ]
    trouves = {s.id for s in steps}
    for raw_id, step_id in ids_par_item.items():
        if step_id not in trouves:
            resultats.append({
                'source': 'workflow', 'id': raw_id, 'ok': False,
                'detail': 'Introuvable.',
            })

    # H7 — la propre demande du Directeur sort du lot, les autres continuent.
    decideur = approbations_droits.Decideur(user)
    droits = {s.id: approbations_droits.droit_sur('workflow', s, decideur)
              for s in steps}
    siennes = [s for s in steps if droits[s.id].passe_outre]
    resultats.extend({
        'source': 'workflow', 'id': s.id, 'ok': False,
        'detail': MOTIF_SA_DEMANDE_SEULE} for s in siennes)
    # R4-2 — chaque refus dit le rôle que demande SON étape.
    refusees = [s for s in steps if not droits[s.id].peut]
    resultats.extend({
        'source': 'workflow', 'id': s.id, 'ok': False,
        'detail': droits[s.id].motif} for s in refusees)
    steps = [s for s in steps if s not in siennes and s not in refusees]
    if not steps:
        return resultats

    # Une étape tenue d'un absent se décide « au nom de » : par l'autre chemin.
    if any(droits[s.id].au_nom_de for s in steps):
        return resultats + _approuver_en_masse_suppleant(
            company, user, steps, motif)

    try:
        rapport = core_workflow.approuver_en_masse(
            steps, user=user, commentaire=motif)
    except (ValueError, PermissionDenied) as exc:  # APAR46 — palier
        # Sélection vide ou cohortes mélangées (types/paliers différents) :
        # AUCUNE étape de ce sous-lot n'a été décidée — un motif explicite,
        # jamais un succès partiel silencieux.
        for step in steps:
            resultats.append({
                'source': 'workflow', 'id': step.id, 'ok': False,
                'detail': str(exc),
            })
        return resultats

    decides = {d.pk for d in rapport['decisions']}
    exclus = {e['step_id']: e['motif'] for e in rapport['exclusions']}
    for step in steps:
        if step.id in decides:
            resultats.append({
                'source': 'workflow', 'id': step.id, 'ok': True,
                'detail': 'Décision enregistrée.',
            })
        else:
            resultats.append({
                'source': 'workflow', 'id': step.id, 'ok': False,
                'detail': exclus.get(
                    step.id, 'Exclu de l\'approbation groupée.'),
            })
    return resultats


_APPROBATIONS_DECIDER_EN_MASSE_REPONSE = inline_serializer('ApprobationsDeciderEnMasseReponse', {
    'resultats': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    request=DeciderEnMasseSerializer, extensions=REFUS_AVEC_MOTIF,
    responses={200: _APPROBATIONS_DECIDER_EN_MASSE_REPONSE})
@api_view(['POST'])
@parser_classes([JSONParser])  # `items` (liste d'objets) ne passe qu'en JSON
@permission_classes([IsAnyRole])
def decider_en_masse(request):
    """XKB1 — actions en masse : ``{items: [{source, id}], decision, motif}``.

    Applique la même décision à chaque item via ``_decider_approbation_core``
    (réutilise sa logique un par un, sans passer par un ``Request`` DRF
    factice) ; renvoie le détail des réussites/échecs sans jamais laisser un
    échec interrompre les suivants.

    WFL16-INBOX — EXCEPTION pour ``decision='approuver'`` : les items
    ``source='workflow'`` ne sont PLUS décidés un par un, ils passent par
    ``core.workflow.approuver_en_masse`` (garde de cohorte, voir
    ``_approuver_en_masse_workflow``). Un refus (``'refuser'``) garde le
    chemin historique — ``approuver_en_masse`` ne couvre que l'approbation."""
    company = _co(request.user)
    if company is None:
        return Response({'detail': 'Accès refusé.'}, status=403)

    # ENF11 — corps validé contre le schéma publié (items non-objets, source
    # ou décision hors énumération → 400, jamais 500 ni faux « 200 »).
    entree = DeciderEnMasseSerializer(data=request.data)
    if not entree.is_valid():
        return Response(entree.errors, status=400)
    items = [dict(it) for it in entree.validated_data['items']]
    decision = entree.validated_data['decision']
    motif = (entree.validated_data.get('motif') or '').strip()

    if decision == 'approuver':
        workflow_items = [it for it in items if it.get('source') == 'workflow']
        autres_items = [it for it in items if it.get('source') != 'workflow']
    else:
        workflow_items, autres_items = [], items

    resultats = []
    if workflow_items:
        resultats.extend(_approuver_en_masse_workflow(
            company, request.user, workflow_items, motif))

    for item in autres_items:
        status_code, body = _decider_approbation_core(
            company, request.user, item.get('source'), item.get('id'),
            decision, motif)
        resultats.append({
            'source': item.get('source'), 'id': item.get('id'),
            'ok': status_code == 200,
            'detail': body.get('detail'),
        })
    return Response({'resultats': resultats})


# ── NTMOB7 — approbation en un geste depuis une notification push ──────────
# Un item porte une source de ``_SOURCE_LOADERS`` — la remise devis excessive
# (garde synchrone ``_guard_discount_approval``) reste HORS PÉRIMÈTRE : elle
# ne produit aucun objet « en attente », donc rien à décider après coup depuis
# une notification (cf. docstring de tête du fichier).
def _decide_for_push(company, user, source, obj_id, decision):
    """Variante de ``_decider_approbation_core`` pour la décision via jeton de
    notification push : fournit un motif AUTOMATIQUE pour un refus — la
    notification EST l'action (NTMOB7), il n'existe aucune UI pour taper un
    motif à ce moment, contrairement à l'écran d'approbations qui l'exige."""
    motif = '' if decision == 'approuver' else 'Refusé depuis une notification push.'
    return _decider_approbation_core(company, user, source, obj_id, decision, motif)


class DecisionPushThrottle(SimpleRateThrottle):
    """Quota anonyme de la décision par jeton push, par IP.

    DURCISSEMENT (YRBAC9). L'endpoint est `AllowAny` ET MUTANT : il approuve
    des objets qui ENGAGENT DE L'ARGENT (demandes d'achat). Sans quota, un
    anonyme pouvait marteler l'endpoint
    indéfiniment — bourrage de jetons et charge gratuite sur la base à chaque
    tentative. La signature HMAC rend la devinette d'un jeton irréaliste ; le
    quota borne l'ABUS (volume) que la signature, elle, ne borne pas.

    60/heure par IP : très large pour un humain qui tape des actions de
    notification (même plusieurs collègues derrière un même NAT), dérisoire
    pour un script.
    """

    scope = 'reporting_decision_push'
    rate = '60/hour'

    def get_rate(self):
        return self.rate

    def get_cache_key(self, request, view):
        return self.cache_format % {
            'scope': self.scope,
            'ident': self.get_ident(request),
        }


_APPROBATIONS_DECIDER_APPROBATION_VIA_PUSH_REPONSE = inline_serializer('ApprobationsDeciderApprobationViaPushReponse', {
    'detail': drf_serializers.JSONField(required=False, allow_null=True),
})


@extend_schema(
    request=DeciderPushSerializer,
    responses={200: _APPROBATIONS_DECIDER_APPROBATION_VIA_PUSH_REPONSE})
@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([DecisionPushThrottle])
def decider_approbation_via_push(request):
    """NTMOB7 — ``POST reporting/approbations-en-attente/decider-push/``.

    Corps : ``{token}`` — UNIQUEMENT le jeton signé embarqué dans l'action de
    la notification (``apps.notifications.approval_tokens``), jamais un
    ``source``/``id``/``decision`` lus du corps : tout est scellé dans le
    jeton au moment de l'émission. ``AllowAny`` DÉLIBÉRÉ : un push peut être
    tapé sur un appareil dont la session (cookie JWT) a expiré entre-temps —
    la preuve d'identité + de décision est le jeton lui-même (signé,
    court-vécu 24 h, une décision fixe par jeton), pas la session HTTP.
    Un jeton invalide/expiré/altéré ⇒ 401 sans aucune fuite d'information.
    Débit BORNÉ par `DecisionPushThrottle` (endpoint public et mutant)."""
    from apps.notifications.approval_tokens import read_approval_token
    # ENF11 (api-fuzz) — un corps JSON non-objet (liste…) cassait `.get` en
    # 500 : 400 français, comme tout corps hors schéma.
    if not isinstance(request.data, dict):
        raise drf_serializers.ValidationError(
            {'token': ['Corps attendu : un objet {token}.']})
    data = read_approval_token(request.data.get('token'))
    if data is None:
        return Response({'detail': 'Jeton invalide ou expiré.'}, status=401)

    from authentication.models import CustomUser
    user = (
        CustomUser.objects
        .filter(pk=data['u'], is_active=True)
        .select_related('company', 'role')
        .first()
    )
    if user is None:
        return Response({'detail': 'Compte introuvable.'}, status=401)

    status_code, body = _decide_for_push(
        _co(user), user, data['s'], data['i'], data['d'])
    return Response(body, status=status_code)
