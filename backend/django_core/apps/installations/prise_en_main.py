"""PEM13 — les gestes de chantier du Technicien dans la prise en main.

Chaque ``lire`` relit un fait DÉJÀ écrit par le geste, en ligne ou rejoué par
``field_sync`` ; rien n'est écrit ici. Seul l'auteur coche : pour l'arrivée,
la fiche et le retour dépôt, l'auteur est celui de la ligne d'historique
(``intervention_activity.log_note``). Une série, une réserve et une clôture
hors réseau ne gardent en base que l'heure de réception.
"""
from datetime import timedelta
from types import SimpleNamespace

from django.db.models import Q
from django.utils import timezone

from apps.onboarding.registre_gestes import GestePriseEnMain, declarer
from core.dates import aujourd_hui_local

from .models import (
    ComponentSerial,
    FicheInterventionTemplate,
    FicheInterventionValeur,
    Intervention,
    InterventionActivity,
    InterventionPreparation,
    PhotoChecklistMeta,
    Reserve,
    SafetySignoff,
)
from .selectors_portee import (
    _q_de_son_equipe, interventions_de_l_action, interventions_de_la_personne,
)


#: Écart toléré entre la valeur saisie et sa ligne d'historique (même requête).
_MARGE_FICHE = timedelta(seconds=10)


def _preuve(user, le, quoi, intervention):
    reference = intervention.installation.reference
    return (user, le, f'{quoi} — chantier {reference}')


def _lecteur(modele, quoi, auteur, instant, **filtres):
    """``lire`` d'un fait porté par une ligne (auteur, instant en colonnes)."""
    def lire(user, depuis=None):
        qs = modele.objects.filter(
            company=user.company, **{auteur: user}, **filtres)
        if depuis:
            qs = qs.filter(**{f'{instant}__gte': depuis})
        fait = qs.select_related(
            'intervention__installation').order_by(instant, 'pk').first()
        if fait is None:
            return None
        return _preuve(user, getattr(fait, instant), quoi, fait.intervention)
    return lire


def _notes(user, debut):
    """Lignes d'historique de l'employé qui commencent par ``debut``."""
    return InterventionActivity.objects.filter(
        company=user.company, user=user,
        kind=InterventionActivity.Kind.NOTE, body__startswith=debut,
    ).select_related('intervention__installation')


def _lire_arrivee(user, depuis=None):
    qs = _notes(user, 'Arrivée sur site enregistrée').filter(
        intervention__arrivee_site_le__isnull=False)
    if depuis:
        qs = qs.filter(intervention__arrivee_site_le__gte=depuis)
    note = qs.order_by('intervention__arrivee_site_le', 'pk').first()
    if note is None:
        return None
    return _preuve(user, note.intervention.arrivee_site_le,
                   'Arrivée pointée', note.intervention)


def _lire_consommation(user, depuis=None):
    # B3-02 — la ligne qu'il enregistre (ajout ou saisie), pas la validation,
    # qui sort le stock et se fait au bureau.
    qs = InterventionActivity.objects.filter(
        company=user.company, user=user,
        field__startswith='consommationligne:',
    ).select_related('intervention__installation')
    if depuis:
        qs = qs.filter(created_at__gte=depuis)
    note = qs.order_by('created_at', 'pk').first()
    if note is None:
        return None
    return _preuve(user, note.created_at, 'Matériel utilisé noté',
                   note.intervention)


def _lire_fiche(user, depuis=None):
    # « — » : un champ vidé n'est pas une fiche remplie.
    qs = _notes(user, 'Fiche : ').exclude(body__endswith='= —.')
    if depuis:
        qs = qs.filter(created_at__gte=depuis)
    # K6 — la ligne seule ne prouve rien (une note libre peut l'imiter) : il
    # faut la valeur saisie au même moment sur la fiche de cette intervention.
    for note in qs.order_by('created_at', 'pk')[:50]:
        if FicheInterventionValeur.objects.filter(
            company=user.company, releve__intervention=note.intervention,
            renseigne_le__range=(note.created_at - _MARGE_FICHE,
                                 note.created_at + _MARGE_FICHE),
        ).exclude(valeur='').exists():
            return _preuve(
                user, note.created_at, 'Fiche remplie', note.intervention)
    return None


def _fiche_offerte(user):
    """B3-01 — la fiche n'est proposée que si un modèle actif, avec au moins un
    champ, la rend remplissable : pour les types de SES interventions, ou, tant
    qu'il n'en a aucune, pour un type quelconque de la société."""
    miennes = Intervention.objects.filter(
        Q(technicien=user) | _q_de_son_equipe(user),
        company=user.company, annulee=False)
    types = set(miennes.values_list('type_intervention', flat=True))
    modeles = FicheInterventionTemplate.objects.filter(
        company=user.company, actif=True, champs__isnull=False)
    if types:
        modeles = modeles.filter(type_intervention__in=types)
    return modeles.exists()


def _offerte_sur_une_intervention(action):
    """Z19 — ``offert`` d'un geste dont la route ``action`` ne suit pas la
    journée : vrai si une intervention non annulée de sa société la lui ouvre.
    La portée est celle de la route elle-même, équipe comprise ou non."""
    def offert(user):
        return interventions_de_l_action(
            Intervention.objects.filter(company=user.company, annulee=False),
            SimpleNamespace(user=user, method='POST'), action).exists()
    return offert


def _lire_photo(user, depuis=None):
    qs = PhotoChecklistMeta.objects.filter(
        company=user.company, attachment__uploaded_by=user,
        intervention__isnull=False,
    ).select_related('intervention__installation')
    if depuis:
        qs = qs.filter(horodatage_capture__gte=depuis)
    for meta in qs.order_by('horodatage_capture', 'pk').iterator():
        # L'heure de la prise de vue, si l'appareil en donne une plausible.
        le, recu = meta.horodatage_client, meta.horodatage_capture
        if le is None or not recu - timedelta(days=7) <= le <= recu:
            le = recu
        if not depuis or le >= depuis:
            return _preuve(user, le, 'Photo enregistrée', meta.intervention)
    return None


def _lire_fin_de_journee(user, depuis=None):
    """Retour dépôt pointé par l'employé ET signature du client."""
    qs = _notes(user, 'Retour dépôt enregistré').filter(
        intervention__retour_depot_le__isnull=False,
        intervention__signe_le__isnull=False)
    for note in qs.order_by('created_at', 'pk').iterator():
        iv = note.intervention
        le = max(iv.signe_le, iv.retour_depot_le)
        if not depuis or le >= depuis:
            return _preuve(user, le, 'Journée signée et finie', iv)
    return None


def _lire_cloture(intervention=None, user=None, **_signal):
    """``intervention_completed`` : sans auteur, rien à cocher."""
    if intervention is None or user is None:
        return None
    le = intervention.cloturee_notifiee_le or timezone.now()
    return _preuve(user, le, 'Intervention terminée', intervention)


def _intervention_du_jour(employe, lecteur):
    """« Lui montrer sur le chantier » : l'intervention d'aujourd'hui que
    l'employé et ``lecteur`` ont tous deux dans « Ma journée » (l'écran
    « Sur le toit » n'ouvre que celles-là)."""
    if not lecteur.has_erp_permission('installation_voir'):
        return None
    du_jour = Intervention.objects.actives().filter(
        company=employe.company, date_prevue=aujourd_hui_local())
    communes = interventions_de_la_personne(
        interventions_de_la_personne(du_jour, employe), lecteur)
    return communes.order_by('pk').values_list('pk', flat=True).first()


def _geste(cle, palier, ordre, titre, pourquoi, se_coche_quand, module,
           lire=None, preuve='fait', offert=None):
    return GestePriseEnMain(
        cle=cle, version=1, role='Technicien', palier=palier, ordre=ordre,
        droit='intervention_gerer', titre=titre, pourquoi=pourquoi,
        se_coche_quand=se_coche_quand, module=module, chemin='/ma-journee',
        ancre=f'geste-{cle.replace("_", "-")}', preuve=preuve, lire=lire,
        offert=offert,
        montrer=None if preuve == 'ouverture' else _intervention_du_jour)


GESTES = declarer(
    _geste('ouvrir_ma_journee', 'aujourd_hui', 1, 'Ouvrir Ma journée',
           'Voir votre chantier du jour.',
           'Ma journée est ouverte', 'Ma journée', preuve='ouverture'),
    _geste('cocher_materiel', 'aujourd_hui', 2, 'Cocher le matériel',
           'Ne rien oublier avant de partir.',
           'le matériel est confirmé', 'Ma journée', _lecteur(
               InterventionPreparation, 'Matériel confirmé',
               'confirme_par', 'confirme_le', tout_charge=True)),
    _geste('pointer_arrivee', 'aujourd_hui', 3, 'Pointer l\'arrivée',
           'Noter l\'heure du début sur place.',
           'l\'arrivée est pointée', 'Ma journée', _lire_arrivee),
    _geste('signer_securite', 'aujourd_hui', 4,
           'Contrôle sécurité et signature',
           'À faire avant de monter.',
           'le contrôle sécurité est signé', 'Chantier', _lecteur(
               SafetySignoff, 'Contrôle sécurité signé',
               'signe_par', 'signe_le', signe=True)),
    _geste('prendre_photos', 'aujourd_hui', 5, 'Prendre les photos',
           'Garder la preuve du travail.',
           'une photo du chantier est enregistrée', 'Chantier', _lire_photo),
    _geste('remplir_fiche', 'cette_semaine', 1, 'Remplir la fiche',
           'Le bureau a les mesures sans vous rappeler.',
           'la fiche du chantier est remplie', 'Chantier', _lire_fiche,
           offert=_fiche_offerte),
    _geste('scanner_series', 'cette_semaine', 2,
           'Scanner les numéros de série',
           'La garantie suit chaque panneau posé.',
           'un numéro de série est enregistré', 'Chantier', _lecteur(
               ComponentSerial, 'Numéro de série enregistré',
               # B5-03 — un relevé « Sans numéro » ne prouve rien.
               'created_by', 'date_creation', numero_serie__regex=r'\S')),
    _geste('noter_consommation', 'cette_semaine', 3, 'Noter la consommation',
           'Le stock reste juste après le chantier.',
           'le matériel utilisé est noté', 'Chantier',
           _lire_consommation,
           offert=_offerte_sur_une_intervention('ajouter_ligne_consommation')),
    _geste('signaler_reserve', 'cette_semaine', 4, 'Signaler une réserve',
           'Un défaut écrit est un défaut réparé.',
           'une réserve est enregistrée', 'Chantier', _lecteur(
               Reserve, 'Réserve enregistrée', 'created_by', 'date_creation',
               intervention__isnull=False),
           offert=_offerte_sur_une_intervention('ajouter_reserve')),
    _geste('signer_fin_journee', 'cette_semaine', 5,
           'Signature du client et fin de journée',
           'Le client confirme le travail du jour.',
           'le client a signé et la journée est finie', 'Chantier',
           _lire_fin_de_journee),
    _geste('cloturer_chantier', 'cette_semaine', 6, 'Clôturer',
           'Le chantier passe à la suite sans attendre.',
           'l\'intervention est terminée', 'Chantier', _lire_cloture,
           preuve='evenement:intervention_completed'),
)
