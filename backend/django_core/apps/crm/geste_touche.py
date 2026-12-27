"""SS06 — les règles des gestes d'une touche (« Fait », « Sauter »,
réponses du client, « Reporter »), descendues de ``cadence_views.py``.

Aucune ``Response`` n'est construite ici : les vues rendent les réponses.
Ce module n'importe JAMAIS ``cadence_views`` (c'est elle qui l'importe).
"""
from .models import LeadActivity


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
