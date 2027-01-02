"""PT-19 — ce que le téléphone garde avec la journée pour se lire SANS réseau : notes et check-lists (api.md §5)."""
import datetime

from django.db.models import Exists, OuterRef, Q

from apps.taches.choix import StatutTache
from apps.taches.models.journee import LignePlanJour
from apps.taches.models.taches import ElementChecklist
from apps.taches.selectors.base import taches_de

OUVERTES = (StatutTache.A_FAIRE, StatutTache.EN_ATTENTE)
#: Au-delà, le stockage du navigateur (5 Mo partagés avec toute l'ERP) serait mangé par des notes de retards anciens.
MAX_TACHES = 200


def details_hors_ligne(user, jour, *, assistant=False):
    """Notes et points des tâches ouvertes à lire sur place : prévues ou à rendre jusqu'à DEMAIN (on part le soir pour
    le chantier du lendemain), gardées aujourd'hui comprises ; seulement celles qui ont une note ou un point. Les plus
    proches d'aujourd'hui d'abord."""
    demain = jour + datetime.timedelta(days=1)
    points = ElementChecklist.objects.filter(tache=OuterRef('pk'))
    gardee = LignePlanJour.objects.filter(tache=OuterRef('pk'), plan__jour=jour)
    taches = taches_de(user).filter(
        Q(jour_prevu__lte=demain) | Q(echeance__lte=demain) | Exists(gardee), statut__in=OUVERTES,
    ).filter(~Q(notes='') | Exists(points))
    if assistant:
        # l'héritage de `confidentialite.est_confidentielle`, en base
        taches = (taches.exclude(confidentiel=True).exclude(projet__confidentiel=True)
                  .exclude(parent__confidentiel=True).exclude(parent__projet__confidentiel=True))
    taches = taches.order_by('-jour_prevu', 'pk').values_list('pk', 'notes')[:MAX_TACHES]
    rendu = {pk: {'id': pk, 'notes': notes, 'elements_checklist': []} for pk, notes in taches}
    for tache_id, pk, libelle, fait in (ElementChecklist.objects.filter(tache_id__in=rendu).order_by('rang', 'pk')
                                        .values_list('tache_id', 'pk', 'libelle', 'fait')):
        rendu[tache_id]['elements_checklist'].append({'id': pk, 'libelle': libelle, 'fait': fait})
    return list(rendu.values())
