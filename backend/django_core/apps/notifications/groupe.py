"""F4, F7 — plusieurs lignes du même type qui arrivent ensemble font UN envoi.

« 3 devis à relancer » : le téléphone sonne une fois et un seul e-mail les
nomme ; dans la cloche, chaque devis garde sa ligne. Chaque ligne attend une
minute ; la dernière arrivée envoie pour toutes. Une ligne seule part comme
d'habitude. Parti, la première du groupe porte l'état de l'envoi, les autres
disent qu'une autre ligne les a annoncées. Raté, toutes portent le même état et
se reprennent ensemble, en un seul envoi.
"""
from .droits import peut_voir
from .envois import EN_GROUPE, NON_ENVOYE, PARTI, noter, reserver
from .gabarit import PUSH_TEXTE
from .models import Notification
from .types_evenements import EventType

#: (type, rappel) → ce que dit l'envoi, et où il mène.
ENSEMBLE = {
    (EventType.DEVIS_NUDGE_DUE, False): (
        '{} devis à relancer', '/ventes/devis'),
    (EventType.LEAD_ASSIGNED, True): (
        'Rappel : {} prospects confiés', '/crm/leads'),
}


def cle(ligne):
    """La place de ``ligne`` dans ``ENSEMBLE``, ou ``None``."""
    voulue = (ligne.event_type, bool(ligne.rappels))
    return voulue if voulue in ENSEMBLE else None


def du_groupe(ligne, user):
    """Les lignes dont l'envoi est dû avec celui de ``ligne``, de la plus
    ancienne à la dernière arrivée ; celles qui attendent l'ouverture (F8)
    n'en sont pas."""
    from .regroupement import attend_l_ouverture
    lignes = Notification.objects.filter(
        recipient=ligne.recipient_id, company=ligne.company_id,
        event_type=ligne.event_type, envois={}, read=False,
        vue_le__isnull=True, terminee_le__isnull=True, archived=False,
        programmee_pour__isnull=True).order_by('created_at', 'pk')
    return [autre for autre in lignes if cle(autre) == cle(ligne)
            and peut_voir(user, autre.event_type, autre.link)
            and not attend_l_ouverture(autre, user)]


def message(lignes):
    """``(titre, texte, lien)`` de l'envoi qui annonce toutes ces lignes."""
    modele = ENSEMBLE[cle(lignes[0])]
    return (modele[0].format(len(lignes)),
            '\n'.join(f'• {ligne.objet or ligne.title}' for ligne in lignes),
            modele[1])


def ratees_ensemble(ligne):
    """Les lignes encore à traiter du même envoi raté que ``ligne`` : elles
    portent exactement le même état. Vide si elle est partie seule."""
    if not cle(ligne):
        return []
    lignes = [autre for autre in Notification.objects.filter(
        recipient=ligne.recipient_id, company=ligne.company_id,
        event_type=ligne.event_type, envois=ligne.envois, read=False,
        vue_le__isnull=True, terminee_le__isnull=True, archived=False,
        programmee_pour__isnull=True).order_by('created_at', 'pk')
        if cle(autre) == cle(ligne)]
    return lignes if len(lignes) > 1 else []


def envoyer(lignes, user, prefs):
    """Un envoi pour toutes ; vrai s'il a eu lieu."""
    from . import services
    canaux = [c for c in ('push', 'email') if prefs.get(c)]
    lignes = [ligne for ligne in lignes if reserver(ligne, canaux)]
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
