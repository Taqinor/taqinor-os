"""SS06 — les règles des gestes d'une touche (« Fait », « Sauter »,
réponses du client, « Reporter »), descendues de ``cadence_views.py``.

Aucune ``Response`` n'est construite ici : les vues rendent les réponses.
Ce module n'importe JAMAIS ``cadence_views`` (c'est elle qui l'importe).
"""
from typing import NamedTuple

from rest_framework import status

from .models import LeadActivity, RelanceEtape


#: CAD4 (résiduel) — le refus d'un appel coché « Fait » sans issue NOMME les
#: réponses que le panneau propose RÉELLEMENT (`RelanceEtapeRow.jsx`,
#: QUESTIONS) : « Intéressé » n'existe plus à l'écran depuis CAD4 (un seul mot,
#: « Client joint »), le citer ici renvoyait vers un bouton introuvable.
MESSAGE_ISSUE_APPEL_OBLIGATOIRE = (
    "Issue de l'appel obligatoire : Client joint, Pas de réponse, "
    'À rappeler le… ou Client refuse. C\'est elle qui programme le prochain geste.')


#: SUIVI E8 (30/09/2026) — « Fait », « Sauter » et « Reporter » sur une
#: touche DÉJÀ traitée (deux onglets, double clic, liste périmée) rejouaient
#: toute la suite du moteur sur une touche close. Refus nommé, sous le champ
#: ``etape`` (même esprit que ``refus_reponse_touche`` / ``refus_piece_recue``).
MESSAGE_ETAPE_DEJA_TRAITEE = (
    'Cette étape est déjà traitée — rechargez la liste.')


#: SUIVI E2 (30/09/2026) — « refus » n'est pas une réponse de « Décider la
#: suite » : c'est la décision elle-même qui se prend ici.
MESSAGE_REFUS_SUR_DECIDER_SUITE = (
    '« Décider la suite » : choisissez « Perdu — clore le dossier » (avec '
    'son motif) ou une relance ultérieure.')


#: COCKPIT-CONTRÔLE B4 (30/09/2026) — une TÂCHE (préparer le devis, planifier
#: la visite, décider la suite, devis modifié, question de prix) ne se saute
#: pas : l'écran masquait le bouton, le serveur ne gardait rien — un « Sauter »
#: envoyé à la main effaçait une tâche du cockpit sans trace de traitement.
MESSAGE_TACHE_NON_SAUTABLE = (
    '« Sauter » : une tâche ne se saute pas — traitez-la ou reportez-la.')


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


def _message_ouvert_sur_touche(etape):
    """CAD45 — le message de CETTE touche a-t-il été ouvert depuis l'ERP ?

    Les boutons « Appeler » et « WhatsApp » sont rendus sur CHAQUE ligne quel
    que soit le canal : le geste est donc déjà libre, et la commerciale écrit
    parfois au lieu d'appeler. L'issue restait pourtant OBLIGATOIRE dès que le
    canal vaut « appel » — elle devait répondre « Joint / Non joint » à propos
    d'un appel qu'elle n'avait pas passé. C'est ce frottement-là qui gênait,
    pas une impossibilité d'agir.

    La preuve est celle que RLC3 écrit déjà : l'activité « WhatsApp ouvert »
    portant le préfixe de cette touche, posée par le clic humain — jamais une
    mémoire d'écran. Le préfixe vient de ``services`` (la même fonction que
    l'écriture), jamais d'un second littéral.

    Coût : une requête d'existence, et seulement quand la clôture arrive SANS
    issue sur un canal « appel » — le seul cas où la réponse sert.
    """
    from .cadence_reperes import prefixe_activite_message_ouvert
    return LeadActivity.objects.filter(
        company_id=etape.company_id, lead_id=etape.lead_id,
        kind=LeadActivity.Kind.WHATSAPP,
        body__startswith=prefixe_activite_message_ouvert(etape),
    ).exists()


class Refus(NamedTuple):
    """Un refus à rendre par la vue : statut HTTP, champ fautif, phrase.
    ``a_plat`` : corps ``{champ: phrase}`` au lieu de
    ``{"erreurs": {champ: phrase}}``."""
    statut: int
    champ: str
    phrase: str
    a_plat: bool = False


# ── Contrôles d'un « Fait » / « Sauter » : chacun rend ``None`` ou le refus ──
def refus_deja_traitee(etape):
    """SUIVI E8 — jamais un second « Fait » sur une touche close.
    ERR-ENF11-FUZZ-CRM — c'est un ÉTAT (409), pas une erreur de corps."""
    if etape.statut == RelanceEtape.Statut.A_FAIRE:
        return None
    return Refus(status.HTTP_409_CONFLICT, 'etape', MESSAGE_ETAPE_DEJA_TRAITEE)


def refus_tache_non_sautable(etape, statut):
    """COCKPIT-CONTRÔLE B4 — « Sauter » est refusé sur une TÂCHE, AVANT toute
    écriture (« déjà traitée » prime, SUIVI E8). ERR-ENF11-FUZZ-CRM — le corps
    est conforme, c'est la nature de la touche enregistrée qui s'y oppose :
    409."""
    from .suite_touche import est_tache
    if statut == RelanceEtape.Statut.SAUTEE and est_tache(etape):
        return Refus(status.HTTP_409_CONFLICT, 'etape',
                     MESSAGE_TACHE_NON_SAUTABLE)
    return None


def refus_issue_inconnue(outcome):
    """L'issue saisie appartient à la liste du chatter."""
    if outcome and outcome not in {k for k, _ in LeadActivity.OUTCOMES}:
        return Refus(status.HTTP_400_BAD_REQUEST, 'outcome', 'Issue inconnue.',
                     a_plat=True)
    return None


def refus_refus_sur_decider_suite(etape, outcome):
    """SUIVI E2 (30/09/2026) — « refus » sur « Décider la suite » re-posait
    la même étape à l'infini (le filet du récepteur MRY9 ne connaît pas
    la clé de la touche close : la ceinture anti-tapis-roulant ne
    jouait pas). La décision se prend par « Perdu » (avec son motif) ou
    par une relance ultérieure."""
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
            '« Marquer perdu (junk) » ne vaut qu’avec une touche '
            'faite « Numéro invalide » ou « A bloqué ».')
    motif_junk = motif_junk_valide(etape.company, perdu_junk)
    if motif_junk is None:
        return None, Refus(
            status.HTTP_400_BAD_REQUEST, 'perdu_junk',
            f'« Marquer perdu (junk) » : « {perdu_junk} » n’est '
            'pas un motif junk de la liste (Paramètres → CRM).')
    return motif_junk, None


def refus_issue_obligatoire(etape, statut, outcome):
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
    from .cadence_config import CLE_DEVIS_MODIFIE, est_etape
    if (statut == RelanceEtape.Statut.FAIT
            and etape.canal == RelanceEtape.Canal.APPEL
            and etape.cadence != 'generique'
            and not outcome
            and not est_etape(etape, CLE_DEVIS_MODIFIE)
            and not _message_ouvert_sur_touche(etape)):
        return Refus(status.HTTP_409_CONFLICT, 'outcome',
                     MESSAGE_ISSUE_APPEL_OBLIGATOIRE)
    return None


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
            'Date invalide (AAAA-MM-JJ attendu, heure HH:MM optionnelle).',
            a_plat=True)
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
