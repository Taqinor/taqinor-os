"""Cockpit d'équipe — la journée de chaque personne (L5S-168) : les colonnes du
tableau « Aujourd'hui » de l'écran Équipe. Lecture pure, quatre requêtes quel
que soit le nombre de personnes.

``faites_aujourdhui`` et ``restantes`` sont les comptes de la file
(``cadence_selectors.file_du_cockpit``) filtrée sur la personne : les étapes de
SES FICHES, jamais un second calcul.
"""
import datetime

from django.db.models import Count, Max
from django.utils import timezone

from core.dates import aujourd_hui_local

#: La fenêtre de « Jointes, 30 jours ».
JOINTES_JOURS = 30


def _par_personne(qs, cle, mesure):
    return dict(qs.order_by().values_list(cle).annotate(n=mesure))


def journee_des_membres(company, membre_ids):
    """``{id: {faites_aujourdhui, restantes, jointes_30_jours,
    jours_sans_activite}}`` pour chaque membre (contrat ``cockpit_equipe``,
    ``notes.membres.jour``)."""
    from .cadence_plan import ISSUES_CLIENT_JOINT
    from .cadence_selectors import _traitee_ce_jour, relance_etapes_dues
    from .models import LeadActivity, RelanceEtape

    today = aujourd_hui_local()
    faites = _par_personne(RelanceEtape.objects.filter(
        company=company, statut=RelanceEtape.Statut.FAIT,
        lead__is_archived=False, lead__exemple=False,
        lead__owner_id__in=membre_ids, **_traitee_ce_jour(today),
    ), 'lead__owner_id', Count('id'))
    restantes = _par_personne(
        relance_etapes_dues(company, None, scope='all', today=today)
        .filter(lead__owner_id__in=membre_ids), 'lead__owner_id', Count('id'))
    activites = LeadActivity.objects.filter(
        company=company, lead__exemple=False)
    jointes = _par_personne(activites.filter(
        lead__owner_id__in=membre_ids, lead__is_archived=False,
        user__isnull=False, outcome__in=ISSUES_CLIENT_JOINT,
        created_at__gte=timezone.now() - datetime.timedelta(days=JOINTES_JOURS),
    ), 'lead__owner_id', Count('lead_id', distinct=True))
    derniere = _par_personne(
        activites.filter(user_id__in=membre_ids), 'user_id', Max('created_at'))

    def sans_activite(pk):
        """Les jours écoulés depuis son dernier geste ; ``None`` : aucun."""
        vue = derniere.get(pk)
        return vue and max(0, (today - aujourd_hui_local(vue)).days)

    return {pk: {'faites_aujourdhui': faites.get(pk, 0),
                 'restantes': restantes.get(pk, 0),
                 'jointes_30_jours': jointes.get(pk, 0),
                 'jours_sans_activite': sans_activite(pk)}
            for pk in membre_ids}
