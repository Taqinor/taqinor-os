"""F4, F7 — plusieurs lignes du même type qui arrivent ensemble font UN envoi.

« 3 devis à relancer » : le téléphone sonne une fois et un seul e-mail les
nomme ; dans la cloche, chaque devis garde sa ligne. Chaque ligne attend une
minute ; la dernière arrivée envoie pour toutes. Une ligne seule part comme
d'habitude. Parti, la première du groupe porte l'état de l'envoi, les autres
disent qu'une autre ligne les a annoncées. Raté, toutes portent le même état et
se reprennent ensemble, en un seul envoi.

L2 (fondateur, 02/01/2027) — de même, les prospects confiés portes closes font
un envoi à l'ouverture, « 4 prospects confiés ». Un prospect du site, arrivé et
confié dans le même geste, a deux lignes et compte une fois.
"""
from .droits import peut_voir
from .envois import EN_GROUPE, NON_ENVOYE, PARTI, noter, reserver
from .gabarit import PUSH_TEXTE
from .heures import SONNENT_A_L_OUVERTURE
from .models import Notification
from .types_evenements import EventType

#: La clé des prospects confiés portes closes.
A_L_OUVERTURE = 'a_l_ouverture'
#: (type, rappel) → ce que dit l'envoi, et où il mène.
ENSEMBLE = {
    (EventType.DEVIS_NUDGE_DUE, False): (
        '{} devis à relancer', '/ventes/devis'),
    (EventType.LEAD_ASSIGNED, True): (
        'Rappel : {} prospects confiés', '/crm/leads'),
    A_L_OUVERTURE: ('{} prospects confiés', '/crm/leads'),
}


def cle(ligne):
    """La place de ``ligne`` dans ``ENSEMBLE``, ou ``None``."""
    if _confie_portes_closes(ligne):
        return A_L_OUVERTURE
    voulue = (ligne.event_type, bool(ligne.rappels))
    return voulue if voulue in ENSEMBLE else None


def _confie_portes_closes(ligne):
    """L2 — arrivé hors des heures de la personne, et confié à elle."""
    from .regroupement import TITRE_LEAD_ASSIGNE
    from .services import _report_hors_fenetre
    if ligne.event_type not in SONNENT_A_L_OUVERTURE or ligne.rappels \
            or ligne.reportee_le or _report_hors_fenetre(
                ligne.event_type, ligne.company, True, ligne.recipient,
                ligne.created_at) is None:
        return False
    if ligne.event_type == EventType.LEAD_ASSIGNED:
        return ligne.title == TITRE_LEAD_ASSIGNE
    return bool(ligne.dossier) and Notification.objects.filter(
        recipient=ligne.recipient_id, dossier=ligne.dossier,
        event_type=EventType.LEAD_ASSIGNED, title=TITRE_LEAD_ASSIGNE,
        terminee_le__isnull=True).exists()


def _encore_dues(ligne, envois):
    """Les lignes que personne n'a vues, du même envoi que ``ligne``."""
    sa_cle = cle(ligne)
    types = SONNENT_A_L_OUVERTURE if sa_cle == A_L_OUVERTURE \
        else [ligne.event_type]
    return [autre for autre in Notification.objects.select_related(
        'company', 'recipient').filter(
        recipient=ligne.recipient_id, company=ligne.company_id,
        event_type__in=types, envois=envois, read=False,
        vue_le__isnull=True, terminee_le__isnull=True, archived=False,
        programmee_pour__isnull=True).order_by('created_at', 'pk')
        if cle(autre) == sa_cle]


def du_groupe(ligne, user):
    """Les lignes dont l'envoi est dû avec celui de ``ligne``, de la plus
    ancienne à la dernière arrivée ; celles qui attendent l'ouverture (F8)
    n'en sont pas."""
    from .regroupement import attend_l_ouverture
    return [autre for autre in _encore_dues(ligne, {})
            if peut_voir(user, autre.event_type, autre.link)
            and not attend_l_ouverture(autre, user)]


def par_dossier(lignes):
    """Une ligne par prospect, la première ; les autres types comptent tout."""
    return list({
        (ligne.dossier if ligne.event_type in SONNENT_A_L_OUVERTURE else '')
        or ligne.pk: ligne for ligne in reversed(lignes)}.values())[::-1]


def nombre(lignes):
    """Une ligne « 3 prospects » (NT-49, sans dossier) en compte trois."""
    return sum(
        int(ligne.objet.split()[0])
        if ligne.event_type == EventType.LEAD_ASSIGNED and not ligne.dossier
        and ligne.objet[:1].isdigit() else 1 for ligne in par_dossier(lignes))


def message(lignes):
    """``(titre, texte, lien)`` de l'envoi qui annonce toutes ces lignes."""
    modele = ENSEMBLE[cle(lignes[0])]
    return (modele[0].format(nombre(lignes)),
            '\n'.join(f'• {ligne.objet or ligne.title}'
                      for ligne in par_dossier(lignes)),
            modele[1])


def ratees_ensemble(ligne):
    """Les lignes encore à traiter du même envoi raté que ``ligne`` : elles
    portent exactement le même état. Vide si elle est partie seule."""
    if not cle(ligne):
        return []
    lignes = _encore_dues(ligne, ligne.envois)
    return lignes if len(par_dossier(lignes)) > 1 else []


def envoyer(lignes, user, prefs):
    """Un envoi pour toutes ; vrai s'il a eu lieu."""
    from . import services
    from .regroupement import deja_sonne
    types = {ligne.event_type for ligne in lignes}
    if len(types) > 1:  # arrivées et passations : les canaux de l'une ou l'autre
        siennes = [services.resolve_prefs(user, t) for t in types]
        prefs = {c: any(s.get(c) for s in siennes) for c in siennes[0]}
    canaux = [c for c in ('push', 'email') if prefs.get(c)]
    # En tête, une ligne qui sonne : l'arrivée, pas sa passation (SEM-18).
    lignes = sorted((ligne for ligne in lignes if reserver(ligne, canaux)),
                    key=deja_sonne)
    if not lignes:
        return False
    premiere = lignes[0]
    titre, texte, lien = message(lignes)
    resultats = services._diffuser_hors_app(
        user, premiere.company, premiere.event_type, titre, texte, lien,
        prefs, instance=premiere, discret=(titre, PUSH_TEXTE), reservee=True,
        skip_email=all(ligne.sans_email for ligne in lignes))
    if PARTI not in {etat for etat, _motif in resultats.values()}:
        Notification.objects.filter(pk__in=[
            ligne.pk for ligne in lignes[1:]]).update(envois=premiere.envois)
        return True
    for ligne in lignes[1:]:
        noter(ligne, **{
            canal: (PARTI if etat == PARTI else NON_ENVOYE, EN_GROUPE)
            for canal, (etat, _motif) in resultats.items()
            if canal in canaux})
    return True
