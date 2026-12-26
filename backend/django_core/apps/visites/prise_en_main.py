"""PEM9 — les gestes des visites (prise en main).

La coche vient des événements que la visite publie déjà, avec leur auteur.
"""
from django.utils import timezone

from apps.onboarding.registre_gestes import GestePriseEnMain, declarer


def _preuve(visite, user):
    """``(auteur, le, client)`` ; ``None`` sans auteur (geste du système)."""
    if user is None:
        return None
    lead = visite.lead
    nom = ' '.join(filter(None, (lead.civilite, lead.prenom, lead.nom)))
    return user, timezone.now(), f'{nom} ({lead.ville})' if lead.ville else nom


def visite_datee(visite, user, **kwargs):
    return _preuve(visite, user)


def visite_faite(visite, user, **kwargs):
    return _preuve(visite, user)


def _offert_avec_une_visite(user):
    """Z24 A4-13 — sans fiche d'exemple (``crm_voir``), il faut une visite à
    son nom : sinon le geste ne mène qu'à une journée vide."""
    from .models import VisiteTerrain
    return user.has_erp_permission('crm_voir') \
        or VisiteTerrain.objects.filter(
            company=user.company, commercial=user).exclude(
            statut=VisiteTerrain.Statut.ANNULEE).exists()


def _geste(**champs):
    return GestePriseEnMain(
        version=1, role='Commercial', palier='cette_semaine', module='Visites',
        ancre=f"geste-{champs['cle'].replace('_', '-')}",
        offert=_offert_avec_une_visite, **champs)


GESTES = declarer(
    _geste(
        cle='planifier_visite', ordre=4, droit='visites_creer',
        titre='Planifier une visite',
        pourquoi='Le technicien sait où aller et quand.',
        se_coche_quand='une visite a une date', chemin='/crm/relances',
        preuve='evenement:visite_planifiee,visite_exemple_planifiee', lire=visite_datee),
    _geste(
        cle='terminer_visite', ordre=5, droit='visites_modifier',
        titre='Enregistrer une visite sur place',
        pourquoi="Le devis s'appuie sur ce que vous avez vu.",
        se_coche_quand='la visite faite est enregistrée',
        chemin='/visites/:id',
        preuve='evenement:visite_terminee,visite_exemple_terminee',
        lire=visite_faite),
)
