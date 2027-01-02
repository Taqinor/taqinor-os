"""Ce que devient une notification, canal par canal : en attente, partie,
ouverte, ratée, et la reprise prévue. Lu par l'administration.

Ce que le système sait et ce qu'il ne sait pas : « partie » veut dire acceptée
par le service d'envoi ; rien ne dit que le téléphone l'a montrée. « Ouverte »
veut dire que la personne l'a touchée (``Notification.envois[canal]
['ouvert_le']``, posé par ``noter_ouverture``).
"""
from django.db.models import Q
from django.utils import timezone

from . import envois
from .models import Notification, NotificationPreference
from .serializers import nom_de

PAR_PAGE = 30
EN_SECOURS = 'gardé en secours'
PAS_PREVU = 'pas prévu pour ce type'
AU_RESUME = 'compté dans le résumé du jour'
#: F2, F3 : ce canal s'est tu exprès. « Envoyée » serait faux.
TUS = (envois.TELEPHONE, envois.DEJA_SONNE)
TOUT, ECHECS, ATTENTE = 'tout', 'echecs', 'attente'
FILTRES = {
    TOUT: Q(),
    ECHECS: Q(envois__push__etat=envois.ECHEC)
    | Q(envois__email__etat=envois.ECHEC),
    ATTENTE: Q(programmee_pour__isnull=False) | Q(envois={}, au_resume=False),
}
#: « resume » : attend le résumé du Directeur ; « resumee » : il l'a compté.
ETATS_CLOCHE = ['attente', 'resume', 'resumee', 'recue', 'vue', 'ouverte', 'terminee']
ETATS_ENVOI = ['attente', 'parti', 'ouvert', 'echec', 'non_envoye', 'inconnu']


def noter_ouverture(ligne, canal):
    """La personne est entrée par ce canal : le premier passage compte."""
    envoi = (ligne.envois or {}).get(canal)
    if envoi and not envoi.get('ouvert_le'):
        ligne.envois = {**ligne.envois, canal: {
            **envoi, 'ouvert_le': timezone.now().isoformat()}}
        ligne.save(update_fields=['envois'])


def _cloche(ligne):
    if ligne.programmee_pour:
        return ('resume', None) if ligne.au_resume else (
            'attente', ligne.programmee_pour)
    if ligne.au_resume and not (ligne.terminee_le or ligne.vue_le):
        return 'resumee', ligne.read_at
    for etat, le in (('terminee', ligne.terminee_le), ('ouverte', ligne.read_at),
                     ('vue', ligne.vue_le)):
        if le:
            return etat, le
    return 'recue', ligne.created_at


def _envoi(ligne, canal):
    envoi = (ligne.envois or {}).get(canal)
    if envoi is None:
        if ligne.au_resume:
            return {'etat': 'non_envoye', 'le': None, 'motif': AU_RESUME}
        if ligne.programmee_pour or ligne.envois == {}:
            etat = 'attente'
        else:
            etat = 'inconnu' if ligne.envois is None else 'non_envoye'
        return {'etat': etat, 'le': ligne.programmee_pour, 'motif': ''}
    if envoi.get('ouvert_le'):
        return {'etat': 'ouvert', 'le': envoi['ouvert_le'], 'motif': ''}
    if envoi['motif'] in TUS:
        return {'etat': 'non_envoye', 'le': None, 'motif': envoi['motif']}
    return {'etat': envoi['etat'], 'le': envoi['le'], 'motif': envoi['motif']}


def _coupes_par(lignes):
    """``(personne, type, canal)`` éteints par la personne elle-même. Un canal
    éteint au départ n'est pas « coupé » : personne n'a rien réglé, et il sert
    de secours à un « à faire » que rien d'autre n'a porté."""
    return {(qui, type_, canal) for qui, type_, push, email in
            NotificationPreference.objects.filter(
                user_id__in={ligne.recipient_id for ligne in lignes}).values_list(
                    'user_id', 'event_type', 'push', 'email')
            for canal, allume in (('push', push), ('email', email))
            if not allume}


def decrire(ligne, coupes):
    """Une ligne du suivi. Ni titre ni texte : ils peuvent citer un client ou
    un message adressé à cette seule personne."""
    etat, le = _cloche(ligne)
    push, email = _envoi(ligne, 'push'), _envoi(ligne, 'email')
    reprise = envois.prochaine_reprise(ligne)
    for canal, envoi in (('push', push), ('email', email)):
        if envoi['motif'] == envois.COUPE and (
                ligne.recipient_id, ligne.event_type, canal) not in coupes:
            envoi['motif'] = EN_SECOURS if (
                reprise and canal in reprise['canaux']) else PAS_PREVU
    return {
        'id': ligne.pk, 'event_label': ligne.get_event_type_display(),
        'personne': nom_de(ligne.recipient), 'creee_le': ligne.created_at,
        'cloche': {'etat': etat, 'le': le, 'motif': ''},
        'push': push, 'email': email, 'reprise': reprise,
    }


def lire(company, filtre=TOUT, avant=None, personne=None):
    """Les notifications de ``company``, les plus récentes d'abord ;
    ``personne`` : celles d'un seul compte."""
    lignes = Notification.objects.filter(
        FILTRES[filtre], company=company).select_related(
        'recipient', 'company').order_by('-pk')
    if personne:
        lignes = lignes.filter(recipient_id=personne)
    if avant:
        lignes = lignes.filter(pk__lt=avant)
    page = list(lignes[:PAR_PAGE + 1])
    coupes = _coupes_par(page)
    return {'lignes': [decrire(ligne, coupes) for ligne in page[:PAR_PAGE]],
            'suite': len(page) > PAR_PAGE}
