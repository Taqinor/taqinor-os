"""SS06 — les règles des gestes d'une touche (« Fait », « Sauter »,
réponses du client, « Reporter »), descendues de ``cadence_views.py``.

Aucune ``Response`` n'est construite ici : les vues rendent les réponses.
Les phrases de refus que d'autres lisent restent définies dans
``cadence_views`` (leur module d'origine, pas de ré-export) : les contrôles les
lisent par un import LOCAL, jamais au chargement (``cadence_views`` importe ce
module).
"""
import datetime
import logging
from typing import NamedTuple

from django.utils import timezone
from rest_framework import status

from core.conflit_etat import ConflitEtat
from core.exemple_ouverture import fermee

from . import file_suivi
from .cadence_temps import instant_utc
from .models import Lead, LeadActivity, RelanceEtape
from .params_requete import entier_param

logger = logging.getLogger(__name__)


def _parse_rappel(date_str, heure_str=''):
    """MRY10 — « AAAA-MM-JJ » (+ « HH:MM » optionnel) → datetime AWARE local.

    Renvoie ``None`` si la saisie est invalide : l'appelant répond alors 400
    plutôt que de reporter la touche à une date fantaisiste."""
    import datetime as _dt

    from apps.crm import horaires as _horaires
    try:
        jour = _dt.date.fromisoformat(str(date_str).strip())
    except (TypeError, ValueError):
        return None
    heure = _dt.time(9, 0)
    texte = (heure_str or '').strip()
    if texte:
        try:
            heure = _dt.time.fromisoformat(texte)
        except (TypeError, ValueError):
            return None
    return _dt.datetime.combine(jour, heure, tzinfo=_horaires.CASABLANCA)


def _refus_date_passee(quand, libelle_champ):
    """CAD27 — le message d'erreur si ``quand`` tombe AVANT la journée en
    cours (heure de Casablanca), sinon ``None``.

    Une faute de frappe sur l'année reportait la touche dans le passé et
    tirait tout le plan en arrière (le delta s'appliquait sans contrôle de
    signe) : plusieurs touches apparaissaient d'un coup « en retard ». Le
    contrôle vit ICI, à la frontière de la saisie humaine : AUJOURD'HUI reste
    accepté (avancer une touche à aujourd'hui est un geste utile), et les
    recalages INTERNES du moteur (visite, reprise) ne passent pas par là.
    Le message NOMME le champ, tel que l'écran l'affiche (règle fondateur du
    08/09/2026)."""
    import datetime as _dt

    from django.utils import timezone as _tz

    from apps.crm import horaires as _horaires
    from core.dates import aujourd_hui_local

    if _tz.is_naive(quand):
        quand = _tz.make_aware(quand, _dt.timezone.utc)
    jour = quand.astimezone(_horaires.CASABLANCA).date()
    if jour >= aujourd_hui_local():
        return None
    return (f'« {libelle_champ} » : le {jour:%d/%m/%Y} est déjà passé — '
            'choisissez aujourd’hui ou une date à venir.')


class Refus(NamedTuple):
    """Un refus à rendre par la vue : statut HTTP, champ fautif, phrase.
    Corps servi, toujours : ``{"erreurs": {champ: phrase}}`` (L5S-219)."""
    statut: int
    champ: str
    phrase: str


# ── Contrôles d'un « Fait » / « Sauter » : chacun rend ``None`` ou le refus ──
def refus_deja_traitee(etape):
    """SUIVI E8 — jamais un second « Fait » sur une touche close.
    ERR-ENF11-FUZZ-CRM — c'est un ÉTAT (409), pas une erreur de corps."""
    from .cadence_views import MESSAGE_ETAPE_DEJA_TRAITEE
    if etape.statut == RelanceEtape.Statut.A_FAIRE:
        return None
    return Refus(status.HTTP_409_CONFLICT, 'etape', MESSAGE_ETAPE_DEJA_TRAITEE)


def refus_tache_non_sautable(etape, statut):
    """COCKPIT-CONTRÔLE B4 — « Sauter » est refusé sur une TÂCHE, AVANT toute
    écriture (« déjà traitée » prime, SUIVI E8). ERR-ENF11-FUZZ-CRM — le corps
    est conforme, c'est la nature de la touche enregistrée qui s'y oppose :
    409."""
    from .cadence_views import MESSAGE_TACHE_NON_SAUTABLE
    from .suite_touche import est_tache
    if statut == RelanceEtape.Statut.SAUTEE and est_tache(etape):
        return Refus(status.HTTP_409_CONFLICT, 'etape',
                     MESSAGE_TACHE_NON_SAUTABLE)
    return None


def refus_issue_inconnue(outcome):
    """L'issue saisie appartient à la liste du chatter."""
    if outcome and outcome not in {k for k, _ in LeadActivity.OUTCOMES}:
        return Refus(status.HTTP_400_BAD_REQUEST, 'outcome', 'Issue inconnue.')
    return None


def refus_refus_sur_decider_suite(etape, outcome):
    """SUIVI E2 (30/09/2026) — « refus » sur « Décider la suite » re-posait
    la même étape à l'infini (le filet du récepteur MRY9 ne connaît pas
    la clé de la touche close : la ceinture anti-tapis-roulant ne
    jouait pas). La décision se prend par « Perdu » (avec son motif) ou
    par une relance ultérieure."""
    from .cadence_views import MESSAGE_REFUS_SUR_DECIDER_SUITE
    from .cadence_config import CLE_DECIDER_SUITE, est_etape
    if outcome == 'refuse' and est_etape(etape, CLE_DECIDER_SUITE):
        return Refus(status.HTTP_409_CONFLICT, 'outcome',
                     MESSAGE_REFUS_SUR_DECIDER_SUITE)
    return None


def controler_motif_refus(etape, outcome, motif_refus, body):
    """CAD10 — le motif de refus, FACULTATIF : seulement avec l'issue
    « refus », seulement un motif de la liste paramétrée, et journalisé
    sur la ligne de chatter de la touche (jamais sur ``motif_perte`` :
    « perdu » reste une décision humaine, MRY22).

    Rend ``(body, None)`` (``body`` porte alors la mention du motif) ou
    ``(body, refus)``."""
    if not motif_refus:
        return body, None
    from .cadence_reponses import mention_motif_refus
    from .leads_socle import motif_refus_valide
    if outcome != 'refuse':
        return body, Refus(
            status.HTTP_400_BAD_REQUEST, 'motif_refus',
            '« Motif du refus » ne vaut qu’avec la réponse « Refus ».')
    nom = motif_refus_valide(etape.company, motif_refus)
    if nom is None:
        return body, Refus(
            status.HTTP_400_BAD_REQUEST, 'motif_refus',
            f'« Motif du refus » : « {motif_refus} » n’est pas '
            'un motif de la liste (Paramètres → CRM).')
    return f'{body} {mention_motif_refus(nom)}'.strip(), None


def controler_perdu_junk(etape, statut, outcome, perdu_junk):
    """CAD11 — « Numéro invalide / a bloqué » : la PROPOSITION « perdu,
    motif junk » acceptée en un clic. Seulement sur une touche close
    « non joint » (le patron Répondeur/Occupé), seulement avec un motif
    JUNK de la liste de la société — le clic humain décide (MRY22).

    Rend ``(motif_junk, None)`` (``None`` sans saisie) ou ``(None, refus)``."""
    if not perdu_junk:
        return None, None
    from .cadence_reponses import motif_junk_valide
    if statut != RelanceEtape.Statut.FAIT or outcome != 'non_joint':
        return None, Refus(
            status.HTTP_400_BAD_REQUEST, 'perdu_junk',
            '« Marquer perdu (junk) » ne vaut qu’avec une étape '
            'faite « Numéro invalide » ou « A bloqué ».')
    motif_junk = motif_junk_valide(etape.company, perdu_junk)
    if motif_junk is None:
        return None, Refus(
            status.HTTP_400_BAD_REQUEST, 'perdu_junk',
            f'« Marquer perdu (junk) » : « {perdu_junk} » n’est '
            'pas un motif junk de la liste (Paramètres → CRM).')
    return motif_junk, None


def refus_issue_obligatoire(etape, statut, outcome, canal_reel=None):
    """VISITE-CADENCE — « Visite acceptée » vaut sur TOUTE touche : prise
    de contact, réveil, étape du filet, suivi de proposition. Décision
    fondateur du 24/09/2026 (« après l'appel il n'y a plus rien à faire,
    sauf organiser la visite ») : la visite peut se caler dès la prise
    de contact. L'ancienne garde (revue Fable 15/09) refusait l'issue
    hors du suivi de proposition, si bien que la file ne proposait
    jamais la visite après un appel de prise de contact — alors que la
    doctrine CAD123 AVERTIT d'une visite sans devis, elle ne la BLOQUE
    pas. La suite est décidée par le moteur, pas ici
    (``CADENCES_ARRETEES_PAR_ISSUE`` + filet « planifier la visite »).
    CKP2 — l'ISSUE est OBLIGATOIRE pour clore un APPEL « fait » : c'est
    elle, et elle seule, qui programme la suite du protocole (cadence
    réactive) et qui arrête la cadence quand le client a répondu. Un
    appel coché sans issue laissait le dossier sans prochain geste et
    sans trace de ce qui s'était dit. Les autres canaux
    (WhatsApp/e-mail/visite) gardent l'issue FACULTATIVE : envoyer un
    message n'a pas d'issue tant que personne n'a répondu.
    EXCEPTION filets « generique » (fondateur 15/09/2026, capture à
    l'appui) : « Fait — passer à la suite » sur un filet part SANS
    issue PAR CONSTRUCTION — c'est CE clic qui vaut « devis parti »
    (QJ-FUNNEL) ou clôt l'étape posée par le moteur, et le panneau ne
    propose volontairement pas Joint/Non joint. Exiger ici une issue
    que l'écran n'offre pas était un mur sans porte.
    L5S-053 — cette exception ne vaut QUE là où l'écran offre ce « Fait »
    sans issue (``_fait_sans_issue_permis``) : les appels de filet ou de
    visite (« Appeler le client », dernier appel, rappel convenu, infos
    pour le devis, confirmation, débrief) exigent désormais leur issue.
    Un canal « appel » DÉCLARÉ (``canal_reel``) sans issue est refusé
    partout : ce serait un appel « fait » sans rien dedans.
    L'erreur NOMME le champ fautif (règle fondateur 08/09/2026) —
    jamais un « non enregistré » générique.
    EXCEPTION CAD45 — la touche d'appel TRAITÉE PAR ÉCRIT : le message de
    cette touche a été ouvert depuis l'ERP (trace RLC3). Aucun appel n'a
    eu lieu, exiger « Joint / Non joint » demanderait l'issue d'un appel
    qui n'existe pas. L'issue reste obligatoire sur un appel réellement
    passé — c'est elle qui alimente l'adhérence CKP3.
    SUIVI E13 (30/09/2026) — EXCEPTION « Préparer le devis modifié » :
    c'est une TÂCHE (comme l'étape devis), son « Fait » sans issue vaut
    « devis modifié envoyé »."""
    from .cadence_views import MESSAGE_ISSUE_APPEL_OBLIGATOIRE
    if statut != RelanceEtape.Statut.FAIT or outcome:
        return None
    appel_declare = canal_reel == RelanceEtape.Canal.APPEL
    if appel_declare or (etape.canal == RelanceEtape.Canal.APPEL
                         and not _fait_sans_issue_permis(etape)):
        return Refus(status.HTTP_409_CONFLICT, 'outcome',
                     MESSAGE_ISSUE_APPEL_OBLIGATOIRE)
    return None


def _fait_sans_issue_permis(etape):
    """L5S-053 — les seuls « Fait » d'une étape d'appel qui passent sans
    issue : la TÂCHE « devis modifié », une étape de filet à laquelle l'écran
    propose une réponse sans issue (``sans_issue`` dans la table du parcours ;
    jamais un signal « appeler », D-SUIVI-28),
    et la touche traitée par écrit (CAD45)."""
    from .cadence_config import CLE_DEVIS_MODIFIE, est_etape
    from .cadence_views import _message_ouvert_sur_touche
    from .suite_touche import CLE_SANS_ISSUE, cles_de_reponse
    if est_etape(etape, CLE_DEVIS_MODIFIE):
        return True
    if (etape.cadence == 'generique'
            and CLE_SANS_ISSUE in cles_de_reponse(etape)):
        return True
    return _message_ouvert_sur_touche(etape)


def controler_rappel_fait(data):
    """MRY10 — « rappelez-moi jeudi » saisi DEPUIS la touche : elle est
    reportée, plutôt que marquée faite et oubliée.

    Rend ``(quand, None)`` (``None`` sans date) ou ``(None, refus)``."""
    rappel_le = (data.get('rappel_le') or '').strip()
    if not rappel_le:
        return None, None
    quand = _parse_rappel(
        rappel_le, (data.get('rappel_heure') or '').strip())
    if quand is None:
        return None, Refus(
            status.HTTP_400_BAD_REQUEST, 'rappel_le',
            'Date invalide (AAAA-MM-JJ attendu, heure HH:MM optionnelle).')
    # CAD27 — jamais un rappel dans le passé (le champ est nommé).
    refus = _refus_date_passee(quand, 'Rappeler le')
    if refus:
        return None, Refus(status.HTTP_400_BAD_REQUEST, 'rappel_le', refus)
    return quand, None


def controler_frein_principal(etape, outcome, saisie):
    """CADV118 — l'appel de décision « joint » exige le frein principal :
    refus 409 nommé. Rend ``(frein, None)`` ou ``(None, refus)`` ; ne pose
    rien (l'appelant écrit le frein, dernier refus possible passé)."""
    from .cadence_reponses import refus_frein_principal
    frein, refus = refus_frein_principal(etape, outcome, saisie)
    if refus:
        return None, Refus(status.HTTP_409_CONFLICT, 'frein_principal', refus)
    return frein, None


# ── Contrôles d'une réponse du client ────────────────────────────────────────
def refus_reponse_de_la_touche(etape, reponse):
    """Clé hors vocabulaire : 400 ; clé connue mais sans valeur sur CETTE
    touche (cadence, étape, canal) : un ÉTAT, 409."""
    from .cadence_reponses import refus_reponse_touche, reponse_touche
    refus = refus_reponse_touche(etape, reponse)
    if not refus:
        return None
    return Refus(
        status.HTTP_400_BAD_REQUEST if reponse_touche(reponse) is None
        else status.HTTP_409_CONFLICT, 'reponse', refus)


def controler_motif_perte(etape, spec, data):
    """SUIVI E2 — « Perdu » exige un motif ACTIF de la société : absent ou
    hors liste, le refus NOMME le champ, avant toute écriture. Rend
    ``(motif_perte, None)`` ou ``(None, refus)``."""
    if not spec.get('motif_perte_requis'):
        return None, None
    from .cadence_reponses import refus_motif_perte
    motif_perte, refus = refus_motif_perte(
        etape.company, data.get('motif_perte'))
    if refus:
        return None, Refus(status.HTTP_409_CONFLICT, 'motif_perte', refus)
    return motif_perte, None


def refus_date_requise(spec, rappel_le):
    """La date convenue avec le client, quand la réponse en exige une."""
    if spec.get('date_requise') and not rappel_le:
        return Refus(
            status.HTTP_409_CONFLICT, 'rappel_le',
            '« Rappeler le » : la date convenue avec le client est '
            f'obligatoire pour « {spec["libelle"]} ».')
    return None


def refus_raison_requise(spec, raison_attente):
    """CIQ508 — la RAISON de l'attente (liste fermée) est obligatoire :
    absente ou inconnue, le refus NOMME le champ et LISTE les valeurs."""
    if not spec.get('raison_requise'):
        return None
    from .cadence_reponses import refus_raison_attente
    refus = refus_raison_attente(raison_attente)
    if not refus:
        return None
    return Refus(
        status.HTTP_409_CONFLICT if not raison_attente
        else status.HTTP_400_BAD_REQUEST, 'raison_attente', refus)


def controler_rappel_reponse(rappel_le, data):
    """La date convenue avec le client (« Rappeler le ») — même lecture, mêmes
    refus nommés que « À rappeler le… » (format, puis CAD27 : jamais dans le
    passé). Rend ``(quand, None)`` ou ``(None, refus)``."""
    if not rappel_le:
        return None, None
    quand = _parse_rappel(
        rappel_le, (data.get('rappel_heure') or '').strip())
    if quand is None:
        return None, Refus(
            status.HTTP_400_BAD_REQUEST, 'rappel_le',
            '« Rappeler le » : date invalide (AAAA-MM-JJ '
            'attendu, heure HH:MM optionnelle).')
    refus = _refus_date_passee(quand, 'Rappeler le')
    if refus:
        return None, Refus(status.HTTP_400_BAD_REQUEST, 'rappel_le', refus)
    return quand, None


# ── La suite d'un « Fait » / « Sauter » accepté ──────────────────────────────
# SUIVI I7 (30/09/2026) — quelle que soit la branche, la vue annonce en
# ``prochaine_touche`` la plus proche touche OUVERTE du lead, jamais l'étape
# que la branche vient de poser ou de déplacer : une autre touche peut tomber
# avant.
class GesteFait(NamedTuple):
    """Ce qu'une branche lit du geste, contrôles passés."""
    etape: object
    user: object
    statut: str
    outcome: str
    note: str
    body: str
    quand: object
    motif_junk: object
    frein: object


def _fait_a_rappeler(g):
    """« Fait » avec l'issue « à rappeler » ET une date."""
    return (g.statut == RelanceEtape.Statut.FAIT and g.outcome == 'rappel'
            and g.quand is not None)


def _est_planifier_sans_reponse(g):
    from .cadence_config import CLE_PLANIFIER, est_etape
    return (g.statut == RelanceEtape.Statut.FAIT and g.outcome == 'non_joint'
            and g.motif_junk is None and est_etape(g.etape, CLE_PLANIFIER))


def _planifier_sans_reponse(g):
    """SUIVI E12 (30/09/2026) — « Planifier la visite » sans réponse :
    l'appel compte et l'étape est REPOSÉE pour demain — jamais
    « Préparer et envoyer le devis » (le client a accepté la visite)."""
    from .cadence_plan import reporter_prochaine_touche
    from .cadence_reponses import repondre_planifier_sans_reponse
    etape, _nouvelle = repondre_planifier_sans_reponse(
        g.etape, g.user, note=g.note, body=g.body)
    if g.quand is not None:
        # COCKPIT-CONTRÔLE — la date PLACE l'étape que la réponse
        # vient de reposer : ce n'est pas un report (rien de compté).
        reporter_prochaine_touche(etape.lead, g.user, g.quand,
                                  compter_report=False)
    return etape


def _est_creneau_convenu(g):
    from .cadence_config import CLE_MESSAGE_CRENEAU, est_etape
    return _fait_a_rappeler(g) and est_etape(g.etape, CLE_MESSAGE_CRENEAU)


def _rappel_convenu(g):
    """SUIVI E10 (30/09/2026) — « Créneau convenu le… » sur l'étape
    « Message — proposer un créneau pour l'appel » : le créneau convenu
    devient un APPEL. L'étape message est close et « Rappeler le client —
    rappel convenu » est posée à la date ET à l'heure convenues (avant,
    l'étape message était déplacée telle quelle).

    SUIVI E23 (décision fondateur du 30/09/2026) — « À rappeler le… » sur la
    DERNIÈRE touche de la prise de contact (appel ou message) : aucune touche
    suivante ne peut porter la date, et le filet posait « Préparer et envoyer
    le devis » à la date choisie. La touche est close « à rappeler » et
    l'APPEL « Rappeler le client — rappel convenu » est posé à la date ET à
    l'heure convenues, recalées sur la fenêtre d'appel ; le dossier garde son
    étape.
    SUIVI E24 — la « deuxième affaire » (un client acquis qui revient, rangée
    par la table sous les mêmes types) suit la même règle
    (``est_derniere_touche_de_contact`` lit les deux cadences).
    SUIVI E25 — la DERNIÈRE touche du suivi de proposition aussi : plus jamais
    « Préparer et envoyer le devis » (déjà parti) à la date."""
    from .cadence_reponses import repondre_rappel_convenu
    etape, rappel = repondre_rappel_convenu(
        g.etape, g.user, g.quand, note=g.note, body=g.body)
    _promettre(rappel)
    return etape


def _promettre(rappel):
    """D-SUIVI-34 — le créneau convenu est une promesse au client : sa date
    est écrite sur l'appel « rappel convenu » qui vient d'être posé."""
    from . import horaires
    if rappel is not None:
        rappel.rappel_convenu_le = rappel.due_at.astimezone(
            horaires.CASABLANCA).date()
        rappel.save(update_fields=['rappel_convenu_le'])


def _est_rappel_du_dernier_reveil(g):
    from .cadence_reponses import est_dernier_reveil
    return _fait_a_rappeler(g) and est_dernier_reveil(g.etape)


def _rappel_hors_du_froid(g):
    """SUIVI E17 (30/09/2026) — « À rappeler le… » sur le DERNIER réveil :
    aucun réveil suivant ne pouvait porter la date, elle était perdue
    (le dossier restait au Froid sans rien). Le dossier sort du Froid et
    « Rappeler le client — rappel convenu » est posée à la date et à
    l'heure choisies."""
    from .cadence_reponses import repondre_rappel_convenu
    etape, rappel = repondre_rappel_convenu(
        g.etape, g.user, g.quand, note=g.note, body=g.body,
        sortir_du_froid=True)
    _promettre(rappel)
    return etape


def _est_rappel_de_derniere_touche(g):
    from .cadence_reponses import (
        est_derniere_touche_de_contact, est_derniere_touche_du_suivi)
    return _fait_a_rappeler(g) and (
        est_derniere_touche_de_contact(g.etape)
        or est_derniere_touche_du_suivi(g.etape))


def _est_rappel_de_filet_ou_visite(g):
    from .cadence_plan import est_etape_de_filet
    from .cadence_reperes import est_etape_de_visite
    return _fait_a_rappeler(g) and (
        est_etape_de_filet(g.etape) or est_etape_de_visite(g.etape))


def _reporter_l_etape(g):
    """CAD3 — « À rappeler le… » sur une étape de FILET la REPORTE, elle ne
    la consomme pas. L'écran promet « L'étape est déplacée à la date
    choisie » ; la clore rendait la main au filet, qui posait une AUTRE
    étape, renommée « Décider la suite — perdu (motif) ou relance
    ultérieure » par la ceinture anti-tapis-roulant, avant que la date
    choisie ne lui soit appliquée. Un client qui dit « rappelez-moi la
    semaine prochaine » n'a rien arbitré. Même chemin que le bouton
    « Reporter » (action ``reporter``) : la touche garde son identité, sa
    cadence et son libellé.
    SUIVI E3 (30/09/2026) — même branche pour une étape de VISITE
    (planifier, débrief, devis modifié) : close, elle laissait le filet
    poser « Préparer et envoyer le devis » à sa place, et c'était CETTE
    étape-là qui était déplacée — la visite à planifier ou le débrief
    disparaissait de la file.

    Rend ``None`` si rien n'a pu être reporté : la branche suivante joue."""
    from .cadence_plan import reporter_prochaine_touche
    reportee = reporter_prochaine_touche(
        g.etape.lead, g.user, g.quand, etape=g.etape)
    if reportee is not None and g.note:
        reportee.note = g.note
        reportee.save(update_fields=['note'])
    return reportee


def _cas_general(g):
    """CAD11 — un lead qu'on marque perdu n'a pas de suite : ni barreau
    suivant, ni clôture au froid avec réveils (``suite=False``)."""
    from .cadence_plan import reporter_prochaine_touche
    from .cadence_touche import marquer_etape_relance
    etape = marquer_etape_relance(
        g.etape, g.user, g.statut, note=g.note, outcome=g.outcome,
        body=g.body, suite=g.motif_junk is None)
    if g.motif_junk is not None:
        from .cadence_reponses import marquer_lead_perdu_junk
        marquer_lead_perdu_junk(etape.lead, g.user, g.motif_junk)
    if g.quand is not None:
        # COCKPIT-CONTRÔLE — la touche est CLOSE ; la date place la
        # touche qui lui succède (« touche suivante à la date ») : un
        # placement, jamais un report compté (seul un geste qui GARDE
        # l'étape en est un — branche CAD3/E3 plus haut, action
        # ``reporter``). D-SUIVI-34 — « À rappeler le… » est une date
        # donnée au client : l'étape qui la porte est un rappel promis.
        reporter_prochaine_touche(etape.lead, g.user, g.quand,
                                  compter_report=False,
                                  promis=g.outcome == 'rappel')
    return etape


#: (condition, fonction) lues DANS CET ORDRE ; la première fonction qui rend
#: une étape conclut.
BRANCHES_FAIT = (
    (_est_planifier_sans_reponse, _planifier_sans_reponse),
    (_est_creneau_convenu, _rappel_convenu),
    (_est_rappel_du_dernier_reveil, _rappel_hors_du_froid),
    (_est_rappel_de_derniere_touche, _rappel_convenu),
    (_est_rappel_de_filet_ou_visite, _reporter_l_etape),
    (lambda g: True, _cas_general),
)


def appliquer_fait(geste):
    """Joue la branche du geste et rend l'étape à montrer."""
    for condition, fonction in BRANCHES_FAIT:
        if condition(geste):
            etape = fonction(geste)
            if etape is not None:
                return etape
    return None


def controler_fait(etape, user, statut, data):
    """Les contrôles d'un « Fait » / « Sauter », DANS L'ORDRE, sans rien
    écrire. Rend ``(GesteFait, None)`` ou ``(None, refus)``."""
    refus = (refus_deja_traitee(etape)
             or refus_tache_non_sautable(etape, statut))
    if refus:
        return None, refus
    note = (data.get('note') or '').strip()
    outcome = (data.get('outcome') or '').strip()
    body = (data.get('body') or '').strip()
    refus = (refus_issue_inconnue(outcome)
             or refus_refus_sur_decider_suite(etape, outcome))
    if refus:
        return None, refus
    body, refus = controler_motif_refus(
        etape, outcome, (data.get('motif_refus') or '').strip(), body)
    if refus:
        return None, refus
    motif_junk, refus = controler_perdu_junk(
        etape, statut, outcome, (data.get('perdu_junk') or '').strip())
    if refus:
        return None, refus
    refus = refus_issue_obligatoire(
        etape, statut, outcome, data.get('canal_reel'))
    if refus:
        return None, refus
    quand, refus = controler_rappel_fait(data)
    if refus:
        return None, refus
    frein, refus = controler_frein_principal(
        etape, outcome, data.get('frein_principal'))
    if refus:
        return None, refus
    return GesteFait(etape, user, statut, outcome, note, body, quand,
                     motif_junk, frein), None


def executer_fait(geste, data):
    """Joue un « Fait » / « Sauter » accepté et rend l'étape à montrer (le
    frein principal est déjà posé par la vue)."""
    from .cadence_touche import declarer_canal
    declarer_canal(geste.etape, data)  # D6 : saisi après un appel
    return appliquer_fait(geste)


class SaisieReponse(NamedTuple):
    """Ce qu'une réponse du client a saisi, contrôles passés."""
    note: str
    body: str
    motif_perte: object
    raison_attente: str
    quand: object


def controler_reponse(etape, reponse, data):
    """Les contrôles d'une réponse du client, DANS L'ORDRE, sans rien écrire.
    Rend ``(SaisieReponse, None)`` ou ``(None, refus)``."""
    from .cadence_reponses import reponse_touche

    # SUIVI E8 — « déjà traitée » PRIME sur tout autre refus, sous le même
    # champ que pour « Fait » / « Sauter » / « Reporter ».
    refus = (refus_deja_traitee(etape)
             or refus_reponse_de_la_touche(etape, reponse))
    if refus:
        return None, refus
    spec = reponse_touche(reponse)
    note = (data.get('note') or '').strip()
    body = (data.get('body') or '').strip()
    motif_perte, refus = controler_motif_perte(etape, spec, data)
    if refus:
        return None, refus
    rappel_le = (data.get('rappel_le') or '').strip()
    refus = refus_date_requise(spec, rappel_le)
    if refus:
        return None, refus
    raison_attente = (data.get('raison_attente') or '').strip()
    refus = refus_raison_requise(spec, raison_attente)
    if refus:
        return None, refus
    quand, refus = controler_rappel_reponse(rappel_le, data)
    if refus:
        return None, refus
    return SaisieReponse(note, body, motif_perte, raison_attente, quand), None


def executer_reponse(etape, user, reponse, saisie):
    """Écrit une réponse acceptée et rend l'étape à montrer."""
    from . import cadence_reponses as r

    mots = {'note': saisie.note, 'body': saisie.body}
    if reponse == r.REPONSE_NE_PLUS_CONTACTER:
        etape = r.repondre_ne_plus_contacter(etape, user, **mots)
    elif reponse == r.REPONSE_PLUS_TARD:
        etape = r.repondre_plus_tard(etape, user, saisie.quand, **mots)
    elif reponse == r.REPONSE_ATTENTE_ACCORD:
        # AGR520 — étiquette + la veille de « Plus tard » ; CIQ508 — la
        # raison typée (étiquette, historique, note du réveil daté).
        etape = r.repondre_attente_accord(
            etape, user, saisie.quand, raison=saisie.raison_attente, **mots)
    elif reponse == r.REPONSE_QUESTION_PRIX:
        etape = r.repondre_question_prix(etape, user, **mots)
    elif reponse == r.REPONSE_DEVIS_MODIFIE:
        etape = r.repondre_devis_modifie(etape, user, **mots)
    elif reponse in (r.REPONSE_DECISION_FAMILLE,
                     r.REPONSE_DECISION_PROPRIETAIRE):
        etape = r.repondre_decision_a_plusieurs(etape, user, reponse, **mots)
    elif reponse == r.REPONSE_PERDU:
        r.refuser_fiche_signee(etape.lead, 'la classer perdue')
        etape = r.repondre_perdu(etape, user, saisie.motif_perte, **mots)
    elif reponse == r.REPONSE_VISITE_ABANDONNEE:
        etape = r.repondre_visite_abandonnee(etape, user, **mots)
    elif reponse == r.REPONSE_JOINT_TELEPHONE:
        # SUIVI E16 — un APPEL abouti sur une touche message.
        etape = r.repondre_joint_telephone(etape, user, **mots)
    return etape


# ── « Reporter » ─────────────────────────────────────────────────────────────
def refus_mode_report(mode):
    """CAD26 — ``decaler`` (défaut) ou ``veille``."""
    if mode in ('', 'decaler', 'veille'):
        return None
    return Refus(
        status.HTTP_400_BAD_REQUEST, 'mode',
        f'Geste inconnu : « {mode} ». Choisir « decaler » '
        '(décaler ce rappel) ou « veille » (mettre en veille '
        'jusqu’au…).')


#: EX-03 — la note écrite au moment d'un report.
LONGUEUR_NOTE_REPORT = 500


def controler_note_report(data):
    """La ``note`` d'un report : ``(note, None)`` ou ``(None, refus)``."""
    note = (data.get('note') or '').strip()
    if len(note) > LONGUEUR_NOTE_REPORT:
        return None, Refus(
            status.HTTP_400_BAD_REQUEST, 'note',
            f'« Note » : {LONGUEUR_NOTE_REPORT} signes au plus '
            f'({len(note)} saisis).')
    return note, None


def controler_echeance(data, libelle='Reporter au'):
    """La date d'un report : ``{due_at}`` (ISO) ou ``{rappel_le,
    rappel_heure?}``. Rend ``(quand, champ, None)`` ou ``(None, champ,
    refus)`` — ``champ`` est celui du corps reçu. Une date déjà passée lève
    ``ConflitEtat`` (409). ``libelle`` : le champ tel que l'écran l'affiche."""
    brut = (data.get('due_at') or '').strip()
    champ = 'due_at' if brut else 'rappel_le'
    quand = None
    if brut:
        from django.utils.dateparse import parse_datetime
        try:
            quand = parse_datetime(brut)
        except ValueError:
            quand = None
    elif data.get('rappel_le'):
        quand = _parse_rappel(
            (data.get('rappel_le') or '').strip(),
            (data.get('rappel_heure') or '').strip())
    # api-fuzz (24/10) — un décalage horaire hors plage Postgres (±15:59,
    # ex. ``-17:25``) était écrit tel quel dans les touches du réveil :
    # 500. L'instant est ramené en UTC avant tout calcul (``instant_utc``) ;
    # un instant non représentable : an 1 → passé (409), an 9999 → invalide.
    if quand is not None:
        quand, trop_ancien = instant_utc(quand)
        if trop_ancien:
            raise ConflitEtat({'erreurs': {champ: (
                f'« {libelle} » : cette date est déjà passée — '
                'choisissez aujourd’hui ou une date à venir.')}})
    if quand is None:
        return None, champ, Refus(
            status.HTTP_400_BAD_REQUEST, champ,
            'Échéance invalide (datetime ISO attendu).' if brut else
            'Date invalide (AAAA-MM-JJ attendu, heure HH:MM optionnelle).')
    # CAD27 — une date de report dans le passé tirait tout le plan en
    # arrière : refusée, le champ fautif NOMMÉ (celui du corps reçu).
    # ENF11 (api-fuzz-full 24/10) — « pas dans le passé » dépend de
    # l'horloge du serveur, pas du corps (un date-heure ISO ancien est
    # conforme au schéma) : refus d'ÉTAT, 409, même corps ``erreurs``.
    refus = _refus_date_passee(quand, libelle)
    if refus:
        raise ConflitEtat({'erreurs': {champ: refus}})
    return quand, champ, None


#: L'heure que l'écran envoie quand la case « Heure » reste vide.
HEURE_PAR_DEFAUT = '09:00'


def horaire_du_report(etape, quand, champ, data, libelle='Reporter au'):
    """Un report choisi à la main sur un jour fermé (férié, week-end non
    travaillé, fermeture de la société) ou à une heure fermée pour le canal de
    l'étape : refusé, jamais déplacé en silence. Rend l'instant retenu : sans
    heure donnée (ou ``HEURE_PAR_DEFAUT`` avant l'ouverture), la première heure
    ouverte du jour, que la réponse montre. Le calendrier et les horaires sont des réglages de la
    société, pas une faute du corps : ``ConflitEtat`` (409, ENF11), sous le
    champ fautif. Les recalages du moteur ne passent pas par ici."""
    from . import cadence_absence, horaires

    company = etape.company
    local = quand.astimezone(horaires.fuseau(company))
    jour = local.date()
    fenetre = horaires.fenetre_du_jour(jour, company, canal=etape.canal)
    if fenetre is None or cadence_absence.couverture(
            company, jour, jour, utilisateurs=()).couvre(None, jour):
        raise ConflitEtat({'erreurs': {champ: (
            f'« {libelle} » : le {jour:%d/%m/%Y} n’est pas un jour '
            'travaillé (férié, week-end ou fermeture) — choisissez un autre '
            'jour.')}})
    if champ == 'rappel_le':
        heure = (data.get('rappel_heure') or '').strip()
        if not heure or (heure == HEURE_PAR_DEFAUT
                         and local.time() < fenetre[0]):
            return max(quand, datetime.datetime.combine(
                jour, fenetre[0], tzinfo=local.tzinfo))
        champ = 'rappel_heure'
    if horaires.est_dans_fenetre(quand, company, canal=etape.canal):
        return quand
    debut, fin, pause = fenetre
    heures = f'de {debut:%H:%M} à {fin:%H:%M}'
    if pause:
        heures += f', sauf de {pause[0]:%H:%M} à {pause[1]:%H:%M}'
    quoi = ('les messages partent' if horaires.est_un_message(etape.canal)
            else 'les appels se font')
    raise ConflitEtat({'erreurs': {champ: (
        f'« {libelle} » : {local:%H:%M} est une heure fermée. Le '
        f'{jour:%d/%m/%Y}, {quoi} {heures} — choisissez une autre heure.')}})


def appliquer_report(etape, user, quand, mode, champ, note=''):
    """Écrit le report (ou la mise en veille) et rend la touche qui porte la
    reprise."""
    if mode == 'veille':
        from .cadence_reponses import mettre_en_veille
        # D-SUIVI-34 — en veille aussi, « Reporter » reste le bouton du
        # commercial : aucune date convenue avec le client.
        reprise = mettre_en_veille(
            etape.lead, user, quand, etape=etape, note=note, convenu=False)
        if reprise is None:
            # Bascule sans réveil possible : la touche (arrêtée) est
            # rendue telle quelle, jamais une réponse vide.
            etape.refresh_from_db()
            reprise = etape
        return reprise
    from .cadence_plan import reporter_prochaine_touche
    try:
        # Le « Reporter » de la ligne : décidé par le commercial, jamais une
        # promesse au client.
        return reporter_prochaine_touche(
            etape.lead, user, quand, etape=etape, note=note, convenu=False)
    except OverflowError:
        # api-fuzz-full 27/10 (ENF11) — date CONFORME, mais le même écart
        # appliqué aux touches SUIVANTES déjà planifiées (ou à leur
        # échéance d'origine) sortirait du calendrier (an > 9999) : ce
        # sont les données enregistrées qui s'y opposent → 409, et le
        # geste entier est annulé (``_geste_atomique``), plus un 500.
        raise ConflitEtat({'erreurs': {champ: (
            '« Reporter au » : ce report repousserait les étapes '
            'suivantes au-delà de l’an 9999 — choisissez une date '
            'plus proche.')}})


# ── L5S-075 — la fiche touchée, rendue avec la réponse du geste ────────────

#: Les actions dont la réponse porte le bloc ``file``.
GESTES_QUI_RENDENT_LA_FICHE = frozenset(
    {'fait', 'sauter', 'reporter', 'annuler', 'annuler_report',
     'piece_recue'})


def _dues(request, **options):
    """La file de l'appelant (``scope=all``, son ``?owner=``)."""
    from .cadence_selectors import relance_etapes_dues

    return relance_etapes_dues(
        request.user.company, request.user, scope='all',
        owner=entier_param(request, 'owner', tolerant=True), **options)


def _lignes_de_la_fiche(request, lead_id):
    """Les étapes de la fiche présentes dans la file, AVANT le geste."""
    return [pk for exemple in (True, False) for pk in _dues(
        request, exemple=exemple).filter(lead_id=lead_id).values_list(
            'pk', flat=True)]


def _bloc_de_la_fiche(vue, lead_id, avant):
    """``{lignes_retirees, lignes_ajoutees, comptes}`` : retirer les premières,
    puis insérer chaque ajout après la ligne ``apres`` (``None`` : en tête)
    donne la file relue. ``comptes`` : ``count`` et le bloc ``file``."""
    from .selectors import file_du_cockpit

    request = vue.request
    company, maintenant = request.user.company, timezone.now()
    exemples = list(_dues(request, exemple=True))
    rangees, calendrier = file_suivi.ranger_la_file_entiere(
        _dues(request), company, maintenant)
    # La file servie : l'exemple de la personne en tête, sans groupe.
    servies = [(None, e) for e in exemples] + rangees
    de_la_fiche = [e for _g, e in servies if e.lead_id == lead_id]
    lignes = {li['id']: li for li in vue.get_serializer(
        de_la_fiche, many=True).data}
    ajouts, precedente = [], None
    for groupe, etape in servies:
        if etape.pk in lignes:
            ligne = lignes[etape.pk]
            if groupe is not None:
                ligne = file_suivi.ligne_servie(ligne, groupe, etape)
            ajouts.append({'apres': precedente, 'ligne': ligne})
        precedente = etape.pk
    comptes = {'count': len(rangees), **file_du_cockpit(
        company, request.user,
        owner=entier_param(request, 'owner', tolerant=True),
        maintenant=len(rangees))}
    comptes.update(file_suivi.bloc_des_groupes(rangees, calendrier))
    comptes.update(file_suivi.bloc_des_retards(
        company, request.user, entier_param(request, 'owner', tolerant=True),
        rangees, calendrier))
    return {'lignes_retirees': avant, 'lignes_ajoutees': ajouts,
            'comptes': comptes}


#: Ce que la réponse d'un geste ajoute à la touche (``relance_etape_v2``).
CLES_DU_GESTE = frozenset(
    {'prochaine_touche', 'file', 'etape_fermee', 'etapes_retirees',
     'relances_arretees', 'annulation_report', 'passage'})


def _etapes_ouvertes(company, lead_id):
    """``{id: étape}`` des étapes à faire de la fiche, file ou non."""
    return {e.pk: e for e in RelanceEtape.objects.filter(
        company=company, lead_id=lead_id, statut=RelanceEtape.Statut.A_FAIRE)}


def _nom_de_l_etape(etape):
    return (etape.libelle or '').strip() or etape.get_canal_display()


#: Le nom français de chaque suivi automatique, tel que l'écran l'affiche.
NOMS_DES_SUIVIS = {
    'contact': 'Prise de contact',
    'deuxieme_affaire': 'Nouvelle affaire',
    'apres_devis': 'Suivi de la proposition',
    'reveil': 'Réveil',
    'generique': 'Ancien plan de relance',
}


def _plans_ouverts(etapes):
    """Les suivis automatiques en cours parmi ces étapes à faire : ``{clé:
    nom}``. Une étape posée à côté (filet, visite, passation) n'en est pas."""
    from .suite_touche import NATURE_BARREAU, nature_touche

    return {e.cadence: NOMS_DES_SUIVIS.get(e.cadence, '') for e in etapes
            if nature_touche(e) == NATURE_BARREAU}


def etapes_closes_par_le_geste(etape, ouvertes_avant):
    """L5S-054 — ``etape_fermee`` : ``{id, libelle}`` de l'étape que le geste a
    close, ``None`` s'il l'a seulement déplacée. ``etapes_retirees`` : les
    AUTRES étapes qu'il a retirées du suivi (« joint », refus, ne plus
    contacter…), ``[]`` d'ordinaire.

    L5S-077 — ``relances_arretees`` : les suivis automatiques qui avaient une
    étape à faire avant le geste et n'en ont plus, ``[{cle, nom}]``."""
    close = etape.statut != RelanceEtape.Statut.A_FAIRE
    autres = [pk for pk in ouvertes_avant if pk != etape.pk]
    retirees = RelanceEtape.objects.filter(
        company=etape.company_id, pk__in=autres,
        statut=RelanceEtape.Statut.ANNULEE,
    ).order_by('due_at', 'pk').values_list('pk', flat=True) if autres else []
    avant = _plans_ouverts(ouvertes_avant.values())
    apres = _plans_ouverts(_etapes_ouvertes(
        etape.company_id, etape.lead_id).values()) if avant else {}
    return {'etape_fermee': ({'id': etape.pk, 'libelle': _nom_de_l_etape(etape)}
                             if close else None),
            'etapes_retirees': [
                {'id': pk, 'libelle': _nom_de_l_etape(ouvertes_avant[pk])}
                for pk in retirees],
            'relances_arretees': [
                {'cle': cle, 'nom': nom} for cle, nom in sorted(avant.items())
                if cle not in apres]}


def _etape_de_la_fiche(company, lead_id):
    return Lead.objects.filter(company=company, pk=lead_id).values_list(
        'stage', flat=True).first()


#: Le geste, en mots, quand il ne porte ni réponse ni issue.
RAISONS_DU_PASSAGE = {
    'fait': 'Étape faite',
    'sauter': 'Étape passée',
    'reporter': 'Étape reportée',
    'annuler': 'Geste annulé',
    'annuler_report': 'Report annulé',
    'piece_recue': 'Pièce reçue',
}


def _raison_du_passage(action, data):
    """Ce que la personne a choisi : sa réponse, sinon l'issue, sinon le geste."""
    from .cadence_reponses import reponse_touche

    if action == 'fait':
        spec = reponse_touche(data.get('reponse'))
        issue = (data.get('outcome') or '').strip()
        nom = (spec or {}).get('libelle') or (
            issue and dict(LeadActivity.OUTCOMES).get(issue))
        if nom:
            return str(nom)
    return RAISONS_DU_PASSAGE[action]


def passage_de_la_fiche(avant, apres, action, data):
    """L5S-088 — ``{avant, apres, raison}`` quand le geste a fait changer la
    fiche d'étape (clés de ``STAGES.py``), ``None`` sinon."""
    if avant is None or apres is None or avant == apres:
        return None
    return {'avant': avant, 'apres': apres,
            'raison': _raison_du_passage(action, data)}


class FicheRendueApresLeGeste:
    """Mixin de ``RelanceEtapeViewSet`` : la réponse réussie d'un geste porte
    ``passage`` et ``file``. La lecture de la file est en PLUS : en échec, le geste reste acquis et la
    réponse part sans le bloc (l'écran relit la file)."""

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        self._fiche = None
        self._ouvertes_avant = {}
        if self.action in GESTES_QUI_RENDENT_LA_FICHE:
            lead_id = self.lead_de_la_route()
            if lead_id is not None:
                self._ouvertes_avant = _etapes_ouvertes(
                    request.user.company, lead_id)
                self._stage_avant = _etape_de_la_fiche(
                    request.user.company, lead_id)
                with fermee():
                    self._fiche = (
                        lead_id, _lignes_de_la_fiche(request, lead_id))

    def finalize_response(self, request, response, *args, **kwargs):
        fiche = getattr(self, '_fiche', None)
        if fiche and response.status_code < 300:
            try:
                with fermee():
                    response.data['passage'] = passage_de_la_fiche(
                        self._stage_avant,
                        _etape_de_la_fiche(request.user.company, fiche[0]),
                        self.action, request.data)
                    response.data['file'] = _bloc_de_la_fiche(self, *fiche)
            except Exception:  # noqa: BLE001 — le geste est déjà écrit
                logger.warning('L5S-075: fiche non rendue', exc_info=True)
        return super().finalize_response(request, response, *args, **kwargs)
