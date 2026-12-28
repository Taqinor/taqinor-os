"""L5S-056 — les listes du « Contrôle du suivi » écrites à côté de
``controle_suivi.py`` (qui ne grossit plus). Lecture seule : aucune écriture.
"""
import datetime

from .cadence_reperes import CHAMP_MISE_AU_FROID
from .models import LeadActivity
from . import horaires, stages

#: Fenêtre de la liste des mises au Froid, aujourd'hui compris (jours
#: calendaires Africa/Casablanca).
MISES_AU_FROID_JOURS = 7


def mises_au_froid(company, portee_ids, today):
    """``[(owner_id, ligne)]`` des fiches de la portée passées au Froid sur les
    ``MISES_AU_FROID_JOURS`` derniers jours et qui y sont ENCORE (liste de
    l'instant), la plus ancienne d'abord, une ligne par fiche. UNE requête."""
    from .serializers import nom_affichable_lead, nom_affichable_responsable

    depuis = datetime.datetime.combine(
        today - datetime.timedelta(days=MISES_AU_FROID_JOURS - 1),
        datetime.time(0, 0), tzinfo=horaires.CASABLANCA)
    dernieres = {}
    for note in (LeadActivity.objects
                 .filter(company=company, field=CHAMP_MISE_AU_FROID,
                         created_at__gte=depuis, lead_id__in=portee_ids,
                         lead__stage=stages.COLD)
                 .select_related('lead', 'lead__owner')
                 .order_by('created_at', 'pk')):
        dernieres.pop(note.lead_id, None)
        dernieres[note.lead_id] = note
    return [(note.lead.owner_id, {
        'lead': note.lead_id,
        'lead_nom': nom_affichable_lead(note.lead),
        'owner_nom': nom_affichable_responsable(note.lead.owner),
        'date': note.created_at.astimezone(horaires.CASABLANCA).date().isoformat(),
        'raison': note.new_value,
    }) for note in dernieres.values()]
