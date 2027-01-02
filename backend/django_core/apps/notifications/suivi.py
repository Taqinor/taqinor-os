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
from .models import Notification
from .serializers import nom_de

PAR_PAGE = 30
TOUT, ECHECS, ATTENTE = 'tout', 'echecs', 'attente'
FILTRES = {
    TOUT: Q(),
    ECHECS: Q(envois__push__etat=envois.ECHEC)
    | Q(envois__email__etat=envois.ECHEC),
    ATTENTE: Q(programmee_pour__isnull=False) | Q(envois={}),
}
ETATS_CLOCHE = ['attente', 'resume', 'coupee', 'recue', 'vue', 'ouverte', 'terminee']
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
        if ligne.au_resume:
            return 'resume', None
        if ligne.retenue_le or ligne.reportee_le:
            return 'attente', ligne.programmee_pour
        return 'coupee', None
    for etat, le in (('terminee', ligne.terminee_le), ('ouverte', ligne.read_at),
                     ('vue', ligne.vue_le)):
        if le:
            return etat, le
    return 'recue', ligne.created_at


def _envoi(ligne, canal):
    envoi = (ligne.envois or {}).get(canal)
    if envoi is None:
        if ligne.programmee_pour or ligne.envois == {}:
            etat = 'attente'
        else:
            etat = 'inconnu' if ligne.envois is None else 'non_envoye'
        return {'etat': etat, 'le': ligne.programmee_pour, 'motif': ''}
    if envoi.get('ouvert_le'):
        return {'etat': 'ouvert', 'le': envoi['ouvert_le'], 'motif': ''}
    return {'etat': envoi['etat'], 'le': envoi['le'], 'motif': envoi['motif']}


def decrire(ligne):
    """Une ligne du suivi. Ni titre ni texte : ils peuvent citer un client ou
    un message adressé à cette seule personne."""
    etat, le = _cloche(ligne)
    return {
        'id': ligne.pk, 'event_label': ligne.get_event_type_display(),
        'personne': nom_de(ligne.recipient), 'creee_le': ligne.created_at,
        'cloche': {'etat': etat, 'le': le, 'motif': ''},
        'push': _envoi(ligne, 'push'), 'email': _envoi(ligne, 'email'),
        'reprise': envois.prochaine_reprise(ligne),
    }


def lire(company, filtre=TOUT, avant=None):
    """Les notifications de ``company``, les plus récentes d'abord."""
    lignes = Notification.objects.filter(
        FILTRES[filtre], company=company).select_related(
        'recipient', 'company').order_by('-pk')
    if avant:
        lignes = lignes.filter(pk__lt=avant)
    page = list(lignes[:PAR_PAGE + 1])
    return {'lignes': [decrire(ligne) for ligne in page[:PAR_PAGE]],
            'suite': len(page) > PAR_PAGE}
