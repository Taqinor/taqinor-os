"""« Poser une suite » : la prochaine étape d'une fiche qui n'en a AUCUNE, au
type et à la date qu'une personne choisit (liste « Sans suite » du contrôle).

Une fiche qui a déjà une étape ouverte se REPORTE (``reporter``) ; une fiche au
Froid se REPREND (``recontact``) : ce geste les refuse en le disant. Rien n'est
envoyé, aucune étape du tunnel ne change, aucune date n'est promise au client.
"""
from django.utils import timezone
from rest_framework import status

from core.conflit_etat import ConflitEtat

from . import horaires, stages
from .cadence_config import CLE_DECIDER_SUITE, CLE_DEVIS, config_cle
from .cadence_echeances import _canal_touche_de_plus
from .cadence_filet import _poser_etape_de_filet
from .cadence_initialisation import _sous_verrou_du_lead
from .cadence_plan import _recaler_file
from .cadence_reperes import _canal_configure
from .geste_touche import (
    Refus, controler_echeance, controler_note_report,
    refuser_report_hors_horaires)
from .models import LeadActivity, RelanceEtape
from .portee_selectors import peut_contacter

#: Le type choisi → la clé du gabarit « Après l'appel » qui le porte ; ``None`` :
#: un simple contact, hors gabarit. Jamais « rappel convenu » : cette étape-là
#: dit que le client a parlé (``cadence_filet.q_traces_de_reponse``).
CONTACT = 'appel'
TYPES_DE_SUITE = {CONTACT: None, 'devis': CLE_DEVIS,
                  'decider_suite': CLE_DECIDER_SUITE}
LIBELLES_CONTACT = {RelanceEtape.Canal.APPEL: 'Appeler le client',
                    RelanceEtape.Canal.WHATSAPP: 'Écrire au client'}
CHAMP_DATE = 'Poser une suite le'


def controler_suite(data):
    """``((type, quand, note), None)`` ou ``(None, Refus)`` : le CORPS seul
    (400) ; une date déjà passée est un état de l'horloge (409, levé)."""
    type_suite = data.get('type') or ''
    if type_suite not in TYPES_DE_SUITE:
        return None, Refus(
            status.HTTP_400_BAD_REQUEST, 'type',
            '« Type de suite » : ' + ', '.join(TYPES_DE_SUITE) + '.')
    if not data.get('rappel_le'):
        return None, Refus(status.HTTP_400_BAD_REQUEST, 'rappel_le',
                           f'« {CHAMP_DATE} » : choisissez une date.')
    dates = {cle: data.get(cle) for cle in ('rappel_le', 'rappel_heure')}
    quand, _champ, refus = controler_echeance(dates, libelle=CHAMP_DATE)
    if refus:
        return None, Refus(status.HTTP_400_BAD_REQUEST, 'rappel_le',
                           f'« {CHAMP_DATE} » : date ou heure invalide.')
    note, refus = controler_note_report(data)
    if refus:
        return None, refus
    return (type_suite, quand, note), None


def _refus_de_la_fiche(lead):
    """La phrase qui dit pourquoi cette fiche ne reçoit pas de suite, ou ``''``."""
    if lead.perdu:
        return 'Lead perdu : décochez « Perdu » pour le rouvrir.'
    if lead.is_archived:
        return 'Lead archivé : restaurez-le pour le rouvrir.'
    if lead.ne_plus_contacter:
        return 'Lead « ne plus contacter » : aucune suite ne peut être posée.'
    if not peut_contacter(lead):
        return 'Fiche d’exemple : aucune suite ne peut y être posée.'
    if lead.stage == stages.SIGNED:
        return 'Lead signé : il n’y a plus de suite commerciale à poser.'
    if lead.stage == stages.COLD:
        return 'Lead au Froid : utilisez « Reprendre » pour le rouvrir.'
    if lead.relance_etapes.filter(
            statut=RelanceEtape.Statut.A_FAIRE).exists():
        return 'Cette fiche a déjà une étape ouverte : reportez-la.'
    return ''


@_sous_verrou_du_lead(lambda lead, *_a, **_k: lead)
def poser_suite(lead, user, *, type_suite, quand, note='', heure_donnee=False):
    """Pose l'étape et la rend. Tout refus d'ÉTAT (fiche, jour ou heure fermés)
    est levé AVANT la première écriture (``ConflitEtat``, 409)."""
    from .activity import journal_systeme

    lead.refresh_from_db(fields=[
        'stage', 'perdu', 'is_archived', 'ne_plus_contacter'])
    refus = _refus_de_la_fiche(lead)
    if refus:
        raise ConflitEtat(refus)
    cle = TYPES_DE_SUITE[type_suite]
    canal = (_canal_configure(config_cle(lead.company, cle)) if cle
             else _canal_touche_de_plus(lead))
    refuser_report_hors_horaires(
        RelanceEtape(company=lead.company, lead=lead, canal=canal), quand,
        'rappel_le', {'rappel_heure': 'donnée' if heure_donnee else ''},
        libelle=CHAMP_DATE)
    maintenant = timezone.now()
    if quand < maintenant:
        if heure_donnee:
            raise ConflitEtat({'erreurs': {'rappel_heure': (
                f'« {CHAMP_DATE} » : cette heure est déjà passée — '
                'choisissez une heure à venir.')}})
        quand = maintenant  # aujourd'hui, sans heure : le prochain créneau
    auteur = user.first_name or user.username
    note = note or f'Suite posée par {auteur}.'
    try:
        if cle:
            etape = _poser_etape_de_filet(
                lead, cle=cle, a_la_date=quand, note=note)
        else:
            etape = _poser_etape_de_filet(
                lead, libelle=LIBELLES_CONTACT[canal], canal=canal, vise=quand,
                note=note)
    except OverflowError:  # le créneau suivant sortirait de l'an 9999
        raise ConflitEtat({'erreurs': {'rappel_le': (
            f'« {CHAMP_DATE} » : choisissez une date moins lointaine.')}})
    _recaler_file(lead, user)
    pose_le = etape.due_at.astimezone(horaires.CASABLANCA)
    # Note SYSTÈME : poser une étape n'est pas avoir contacté le client (QJ7).
    journal_systeme(
        company=lead.company, lead=lead, kind=LeadActivity.Kind.NOTE,
        body=(f'Suite posée par {auteur} : « {etape.libelle} » le '
              f'{pose_le:%d/%m/%Y à %H:%M}.'))
    return etape
