"""LA règle des jours RÉELS d'une pose, lue par la fiche (en-tête, frise), la
carte, le Matériel, la Réception, les actes, l'aperçu client et la page publique.

Le début dit au client est, dans cet ordre et sans exception :
1. le premier jour POINTÉ d'une intervention de pose (``arrivee_site_le``) ;
2. la date de pose réelle SAISIE sur le chantier (``date_pose_reelle``) ;
3. sinon rien ici : l'appelant dit la date PRÉVUE, comme prévue, jamais
   « a commencé ».

JAMAIS le jour d'un clic : ni le passage à « En cours », ni ``date_realisee``
(remplie seule à « Terminée »), ni un statut d'intervention. Le système remplit
aussi ``date_pose_reelle`` au clic « Installé » (``services._stamp_statut_dates``) :
une valeur égale au jour de ce clic au journal n'est pas retenue comme saisie."""
from django.utils import timezone

from core.dates import aujourd_hui_local

from .models import Installation, InstallationActivity, Intervention


def jours_reels_de_pose(company, installation_ids):
    """``{installation_id: (premier, dernier)}`` ; ``dernier`` = ``None`` quand
    seule la date saisie sur le chantier est connue ; un chantier sans fait réel
    est absent ; jamais un jour futur. En lot : deux requêtes, plus une au
    journal s'il y a des dates saisies ; aucune sans id."""
    ids = list(installation_ids)
    if not ids:
        return {}
    aujourd_hui = aujourd_hui_local()
    jours = {}
    for inst_id, arrivee in Intervention.objects.filter(
            company=company, installation_id__in=ids, arrivee_site_le__isnull=False,
            type_intervention=Intervention.Type.POSE, annulee=False,
    ).values_list('installation_id', 'arrivee_site_le'):
        d = timezone.localtime(arrivee).date()
        if d <= aujourd_hui:
            premier, dernier = jours.get(inst_id, (d, d))
            jours[inst_id] = (min(d, premier), max(d, dernier))
    sans_fait = [i for i in ids if i not in jours]
    if sans_fait:
        saisies = dict(Installation.objects.filter(
            company=company, pk__in=sans_fait, date_pose_reelle__lte=aujourd_hui,
        ).values_list('pk', 'date_pose_reelle'))
        estampilles = _clics_installe(company, saisies)
        jours.update({pk: (d, None) for pk, d in saisies.items() if pk not in estampilles})
    return jours


def _clics_installe(company, dates):
    """Parmi ``{installation_id: date de pose réelle}``, celles dont la date est
    le jour même d'un passage à « Installé » (le journal garde le libellé)."""
    if not dates:
        return set()
    libelles = [str(lib) for code, lib in Installation.Statut.choices
                if Installation.canonical_statut(code) == Installation.Statut.INSTALLE]
    return {pk for pk, quand in InstallationActivity.objects.filter(
        company=company, installation_id__in=list(dates), field='statut',
        new_value__in=libelles,
    ).values_list('installation_id', 'created_at')
        if timezone.localtime(quand).date() == dates[pk]}
