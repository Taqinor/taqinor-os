"""Annuler un report qu'on vient de faire.

Un report déplace l'étape, sa suite, l'ancre du plan et la date de relance de la
fiche ; l'ancienne date n'est gardée nulle part en base. ``reporter`` rend donc
un JETON signé : la photo d'avant et celle d'après, pour cette étape, cet auteur
et 24 h. Annuler remet la photo d'avant, SEULEMENT si la fiche est encore
exactement dans l'état d'après — sinon 409, rien n'est écrit. Le jeton ne porte
que des identifiants, des dates et la note de l'étape.
"""
import datetime

from django.core import signing
from django.utils.dateparse import parse_date, parse_datetime
from rest_framework.exceptions import PermissionDenied

from core.conflit_etat import ConflitEtat

from . import horaires
from .cadence_initialisation import _verrouiller_lead
from .cadence_plan import sync_relance_activity
from .cadence_touche import ANNULATION_TOUCHE_HEURES, Demandeur
from .models import Lead, LeadActivity, RelanceEtape

JETON_MAX = 20000
_SEL = 'crm.annulation_report'
#: Ce qu'un report écrit sur une étape, et sur la fiche.
_INSTANTS = ('due_at', 'due_initial_at', 'cadence_depart')
_JOURS = ('due_date', 'rappel_convenu_le')
_CHAMPS = (*_INSTANTS, *_JOURS, 'nb_reports', 'note')
_CHAMPS_LEAD = ('relance_date', 'saisies_humaines')


def _texte(valeur):
    return (valeur.isoformat() if isinstance(valeur, datetime.date)
            else valeur)


def _relire(champ, valeur):
    if valeur is None:
        return None
    if champ in _INSTANTS:
        return parse_datetime(valeur)
    return parse_date(valeur) if champ in _JOURS else valeur


def _photo(lead_id):
    """``{fiche: [...], etapes: {pk: [...]}}`` : l'état des étapes OUVERTES et
    de la fiche, lu en base (deux requêtes)."""
    fiche = Lead.all_objects.filter(pk=lead_id).values_list(
        'stage', *_CHAMPS_LEAD).get()
    etapes = RelanceEtape.objects.filter(
        lead_id=lead_id, statut=RelanceEtape.Statut.A_FAIRE)
    return {'fiche': [_texte(v) for v in fiche],
            'etapes': {str(pk): [_texte(v) for v in valeurs]
                       for pk, *valeurs in etapes.values_list('pk', *_CHAMPS)}}


class Photo:
    """L'état d'avant un report ; ``jeton`` après lui."""

    def __init__(self, etape):
        self.etape = etape
        self.avant = _photo(etape.lead_id)

    def jeton(self, user):
        """Le jeton, ou ``None`` : le geste a fait plus que déplacer (une
        veille de plus d'un mois arrête le plan et pose un réveil)."""
        apres = _photo(self.etape.lead_id)
        if (set(apres['etapes']) != set(self.avant['etapes'])
                or apres['fiche'][0] != self.avant['fiche'][0]):
            return None
        jeton = signing.dumps(
            {'e': self.etape.pk, 'u': user.pk, 'av': self.avant, 'ap': apres},
            salt=_SEL, compress=True)
        return jeton if len(jeton) <= JETON_MAX else None


def _refus(phrase):
    return ConflitEtat({'erreurs': {'jeton': phrase}})


def annuler(etape, user, jeton):
    """Remet l'étape, sa suite et la fiche où elles étaient."""
    from .activity import journal_systeme

    try:
        photo = signing.loads(
            jeton, salt=_SEL, max_age=ANNULATION_TOUCHE_HEURES * 3600)
    except signing.SignatureExpired:
        raise _refus(f'Passé {ANNULATION_TOUCHE_HEURES} h, un report ne '
                     's’annule plus : choisissez une nouvelle date.')
    except signing.BadSignature:
        raise _refus('Ce report ne peut pas être annulé : choisissez une '
                     'nouvelle date.')
    if photo['e'] != etape.pk:
        raise _refus('Ce jeton est celui d’une autre étape.')
    if photo['u'] != user.pk and not Demandeur(user).encadre(photo['u']):
        raise PermissionDenied(
            'Ce report a été fait par quelqu’un d’autre : seuls son auteur et '
            'son responsable peuvent l’annuler.')
    lead = etape.lead
    _verrouiller_lead(lead)
    if _photo(lead.pk) != photo['ap']:
        raise _refus('Cette fiche a changé depuis le report : choisissez une '
                     'nouvelle date.')
    avant = photo['av']
    for pk, valeurs in avant['etapes'].items():
        if valeurs != photo['ap']['etapes'][pk]:
            RelanceEtape.objects.filter(pk=pk, lead=lead).update(**{
                champ: _relire(champ, valeur)
                for champ, valeur in zip(_CHAMPS, valeurs)})
    lead.refresh_from_db()
    if avant['fiche'] != photo['ap']['fiche']:
        _stage, jour, saisies = avant['fiche']
        lead.relance_date = jour and parse_date(jour)
        lead.saisies_humaines = saisies
        lead.save(update_fields=list(_CHAMPS_LEAD))
    sync_relance_activity(lead, user)
    etape.refresh_from_db()
    etape.lead = lead
    quand = (etape.due_at.astimezone(horaires.CASABLANCA)
             if etape.due_at else None)
    journal_systeme(
        company=lead.company, lead=lead, kind=LeadActivity.Kind.NOTE,
        body=(f'Report annulé par {user.first_name or user.username} : '
              f'« {etape.libelle} » revient au '
              + (f'{quand:%d/%m/%Y à %H:%M}.' if quand
                 else f'{etape.due_date:%d/%m/%Y}.')))
    return etape
