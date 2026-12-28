"""Jeu d'essai de la file de suivi (L5S-005) : 0, 20, 393 étapes ouvertes.

``remplir_file(personne, nombre, maintenant)`` crée ``nombre`` fiches
INVENTÉES (« Essai suivi 001 »…, numéros ``06 00 00 00 01``…), chacune avec
UNE étape de relance à faire, toutes servies par ``scope=all``. Appelable des
tests et d'un ``manage.py shell`` de l'ERP d'essai ; REFUSE la production.

Déterministe : aucun aléa, aucune horloge autre que ``maintenant`` — deux
appels donnent les mêmes étapes. Les fiches et les étapes sont écrites en
``bulk_create`` (aucun ``post_save``) : aucun récepteur ne pose d'autre étape,
n'envoie de message ni de notification. ``initialiser_plan_relance`` n'est pas
appelé. Chaque appel AJOUTE un jeu complet : partir d'une personne sans fiche.
"""
import datetime
import os
from typing import NamedTuple

from django.conf import settings
from django.db import transaction

from apps.crm import cadence_config
from apps.crm import horaires, stages
from apps.crm.cadence_config import CLE_DEVIS, CLES_VISITE
from apps.crm.cadence_reperes import FILET_JOINT_LIBELLE
from apps.crm.leads_doublons import normalize_phone
from apps.crm.models import Lead, RelanceEtape

(LIB_CONFIRMATION,) = cadence_config.libelles_par_defaut(
    cadence_config.CLE_CONFIRMATION)

REGLAGES_PRODUCTION = 'erp_agentique.settings.prod'


class Motif(NamedTuple):
    nom: str
    parts: int          # sur TOTAL_PARTS fiches
    cadence: str
    canal: str
    libelle: str
    cle: str
    jour: int           # échéance, en jours depuis aujourd'hui (<= 0)
    heure: int | None   # None : étape sans heure (``due_at`` vide)
    rappel_promis: bool


_APPEL = RelanceEtape.Canal.APPEL
_MESSAGE = RelanceEtape.Canal.WHATSAPP
_VISITE = RelanceEtape.Canal.VISITE

#: Les proportions de la file, sur 20 fiches, répétées dans cet ordre.
PROPORTIONS = (
    Motif('appel_du_jour', 5, 'contact', _APPEL, 'Appel', '', 0, 14, False),
    Motif('appel_en_retard', 4, 'contact', _APPEL, 'Appel', '', -3, 10,
          False),
    Motif('message_du_jour', 3, 'contact', _MESSAGE, 'Message', '', 0, 11,
          False),
    Motif('message_en_retard', 2, 'contact', _MESSAGE, 'Message', '', -2, 15,
          False),
    Motif('tache_devis', 2, 'generique', _APPEL, FILET_JOINT_LIBELLE,
          CLE_DEVIS, 0, 9, False),
    Motif('visite', 1, 'visite', _VISITE, LIB_CONFIRMATION,
          CLES_VISITE[1], 0, 16, False),
    Motif('sans_heure', 2, 'contact', _APPEL, 'Appel', '', -1, None, False),
    Motif('rappel_promis', 1, 'contact', _APPEL, 'Appel', '', 0, 17, True),
)
TOTAL_PARTS = sum(motif.parts for motif in PROPORTIONS)
_CYCLE = tuple(m for m in PROPORTIONS for _ in range(m.parts))


def _refuser_la_production():
    reglages = {getattr(settings, 'SETTINGS_MODULE', None),
                os.environ.get('DJANGO_SETTINGS_MODULE')}
    if REGLAGES_PRODUCTION in reglages:
        raise RuntimeError(
            "remplir_file écrit des fiches d'essai : refusé avec les "
            f'réglages de production ({REGLAGES_PRODUCTION}).')


def _fiche(personne, rang):
    chiffres = f'{rang:08d}'
    numero = ' '.join(['06'] + [chiffres[i:i + 2] for i in range(0, 8, 2)])
    return Lead(
        company=personne.company, owner=personne, stage=stages.CONTACTED,
        nom=f'Essai suivi {rang:03d}', telephone=numero,
        phone_normalise=normalize_phone(numero) or '')


def _etape(fiche, motif, maintenant):
    jour = (maintenant.astimezone(horaires.CASABLANCA).date()
            + datetime.timedelta(days=motif.jour))
    echeance = None
    if motif.heure is not None:
        echeance = datetime.datetime.combine(
            jour, datetime.time(motif.heure), tzinfo=horaires.CASABLANCA)
    return RelanceEtape(
        company=fiche.company, lead=fiche, cadence=motif.cadence, ordre=1,
        canal=motif.canal, libelle=motif.libelle, cle=motif.cle,
        due_date=jour, due_at=echeance, due_initial_at=echeance,
        cadence_depart=maintenant,
        rappel_convenu_le=jour if motif.rappel_promis else None)


@transaction.atomic
def remplir_file(personne, nombre, maintenant):
    """Crée ``nombre`` fiches d'essai dont ``personne`` est responsable, une
    étape ouverte chacune, datées autour de ``maintenant`` (aware). La société
    est celle de ``personne``. Rend les étapes, dans l'ordre des fiches."""
    _refuser_la_production()
    fiches = Lead.objects.bulk_create(
        [_fiche(personne, rang) for rang in range(1, nombre + 1)])
    etapes = RelanceEtape.objects.bulk_create(
        [_etape(fiche, _CYCLE[i % TOTAL_PARTS], maintenant)
         for i, fiche in enumerate(fiches)])
    # ``auto_now_add`` lit l'horloge réelle : les dates sont ramenées à
    # ``maintenant``.
    Lead.objects.filter(pk__in=[f.pk for f in fiches]).update(
        date_creation=maintenant)
    RelanceEtape.objects.filter(pk__in=[e.pk for e in etapes]).update(
        created_at=maintenant)
    return etapes
