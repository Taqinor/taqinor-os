"""LA règle des jours RÉELS d'une pose, lue par la fiche (en-tête, frise), la
carte, le Matériel, la Réception, les actes, l'aperçu client et la page publique.

Le début dit au client est, dans cet ordre :
1. le premier jour d'une intervention de pose réellement faite : arrivée sur
   site pointée, date réalisée, à défaut le jour prévu d'une journée Sur site,
   Terminée ou Validée ;
2. la date de pose réelle SAISIE sur le chantier ;
3. sinon rien : l'appelant garde la date PRÉVUE, jamais dite « a commencé ».

JAMAIS le jour d'un changement de statut : un chantier mis à jour en retard
donnait au client la date du clic. Or le système remplit seul, le jour du clic,
``date_pose_reelle`` (« Installé », ``services._stamp_statut_dates``) et
``date_realisee`` (« Terminée ») : une valeur égale au jour du clic noté au
journal n'est donc pas retenue comme une saisie."""
from django.db.models import Q
from django.utils import timezone

from core.dates import aujourd_hui_local

from .models import Installation, InstallationActivity, Intervention, InterventionActivity


def jours_reels_de_pose(company, installation_ids):
    """``{installation_id: (premier, dernier)}`` ; ``dernier`` = ``None`` quand
    seule la date saisie sur le chantier est connue ; un chantier sans fait réel
    est absent ; jamais un jour futur. En lot : deux requêtes, plus une par
    journal à consulter ; aucune sans id."""
    ids = list(installation_ids)
    if not ids:
        return {}
    aujourd_hui = aujourd_hui_local()
    # « Prête » et « En route » ne sont pas encore la pose.
    faites = (Intervention.Statut.SUR_SITE, Intervention.Statut.TERMINEE,
              Intervention.Statut.VALIDEE)
    lues = list(Intervention.objects.filter(
        company=company, installation_id__in=ids,
        type_intervention=Intervention.Type.POSE, annulee=False,
    ).values_list('pk', 'installation_id', 'statut', 'date_prevue', 'date_realisee',
                  'arrivee_site_le'))
    # Réalisée APRÈS le jour prévu, sans pointage : une saisie, ou le clic ?
    clics = _clics_termine(company, {
        pk: realisee for pk, _i, _s, prevue, realisee, arrivee in lues
        if realisee and prevue and realisee > prevue and arrivee is None})
    jours = {}
    for pk, inst_id, statut, prevue, realisee, arrivee in lues:
        if pk in clics:
            realisee = None
        connus = [d for d in (timezone.localtime(arrivee).date() if arrivee else None,
                              realisee) if d]
        if not connus and prevue and statut in faites:
            connus = [prevue]
        for d in connus:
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


def _clics_termine(company, dates):
    """Parmi ``{intervention_id: date réalisée}``, celles dont la date est le
    jour même du clic « Terminée » / « Validée » (ou de la création)."""
    if not dates:
        return set()
    libelles = [str(s.label) for s in (Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE)]
    return {pk for pk, quand in InterventionActivity.objects.filter(
        Q(field='statut', new_value__in=libelles)
        | Q(kind=InterventionActivity.Kind.CREATION),
        company=company, intervention_id__in=list(dates),
    ).values_list('intervention_id', 'created_at')
        if timezone.localtime(quand).date() == dates[pk]}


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
