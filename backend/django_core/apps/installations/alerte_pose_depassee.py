"""PT-13 (POR-R09) — une date de pose dépassée, sans pose commencée.

Deux lectures du même fait : au CLIENT, une raison simple sous « Votre pose
était prévue le … » (``raison_au_client``) ; au BUREAU, chaque matin, UNE tâche
par chantier et par date dépassée, avec sa notification (``alerter_bureau``).
La nouvelle date, elle, reste un geste du bureau : rien n'est replanifié ici.
"""
import logging
from datetime import timedelta

from .models import Installation

logger = logging.getLogger(__name__)

RAISON_SANS_CAUSE = "La pose n'a pas pu commencer à cette date."
RAISON_EQUIPE_ABSENTE = "Notre équipe n'était pas disponible à cette date."

RESUME_TACHE = 'Date de pose dépassée ({:%d/%m/%Y}) : fixer la nouvelle avec le client'
NOTE_TACHE = ("La pose n'est pas commencée et sa date est passée. Sur sa page de suivi, le client lit que "
              "la nouvelle date est à fixer avec lui : appelez-le, puis replanifiez la pose. Si elle a bien "
              "commencé, passez le chantier en « Pose ».")

#: Une date plus ancienne ne fait pas d'alerte : elle est déjà dans « En retard »,
#: et la première exécution ne doit pas réveiller tout l'historique.
JOURS_RETENUS = 7


def raison_au_client(installation, periode, jour):
    """La raison dite au client, ou ``None`` tant que la date n'est pas passée
    (dernier jour prévu compris) ou que la pose a commencé. Une seule cause est
    connue de l'ERP sans être devinée : toute l'équipe absente ce jour-là. Son
    motif (maladie, congé) n'est jamais dit."""
    debut = periode['debut']
    if debut is None or periode['faite'] or periode['en_cours'].get('debut_pose') \
            or max(periode['fin'] or debut, debut) >= jour:
        return None
    from .date_de_pose import poses_par_chantier
    from .synthese_chantiers import _causes_des_retards
    retard = {'installation_id': installation.pk, 'jours_retard': (jour - debut).days}
    _causes_des_retards(installation.company, [retard], poses_par_chantier([installation]), jour)
    return RAISON_EQUIPE_ABSENTE if retard.get('cause') else RAISON_SANS_CAUSE


def alerter_bureau(company, jour):
    """Une tâche par chantier dont la fin de pose prévue est passée depuis
    ``JOURS_RETENUS`` jours au plus, avant l'étape « Pose ». Rejouée, ou la tâche
    déjà cochée : rien de plus pour la même date. Rend le nombre créé."""
    from .selectors_lot import chantiers_en_retard_qs
    ordre = [str(s) for s in Installation.STATUT_ORDER]
    pose = ordre.index(Installation.Statut.EN_COURS)
    creees = 0
    for chantier in (chantiers_en_retard_qs(company, jour)
                     .filter(fin_prevue_retard__gte=jour - timedelta(days=JOURS_RETENUS))
                     .select_related('company', 'technicien_responsable', 'created_by')):
        if ordre.index(Installation.canonical_statut(chantier.statut)) < pose:
            creees += _alerter(chantier, jour)
    return creees


def _alerter(chantier, jour):
    from django.contrib.contenttypes.models import ContentType
    from django.db import transaction

    from apps.notifications.types_evenements import EventType
    from apps.records.models import Activity

    from .demande_lien import confier_tache, prevenir
    cible = {'company': chantier.company, 'object_id': chantier.pk,
             'content_type': ContentType.objects.get_for_model(Installation),
             'summary': RESUME_TACHE.format(chantier.fin_prevue_retard)}
    with transaction.atomic():
        # Deux passages en même temps : le second attend, puis lit la tâche du premier.
        Installation.objects.select_for_update().filter(pk=chantier.pk).values('pk').first()
        if Activity.objects.filter(**cible).exists():
            return 0
        tache = Activity.objects.create(**cible, note=NOTE_TACHE, due_date=jour)
        confier_tache(tache, chantier)
    prevenir(tache, chantier, EventType.CHANTIER_DUE)
    return 1
