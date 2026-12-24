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
une valeur égale au jour de ce clic au journal n'est pas retenue comme saisie.

La MÊME règle vaut pour toutes les étapes dites au client
(``dates_dites_au_client``) : date réelle, sinon date prévue dite « prévue »,
sinon aucune. Le bureau, lui, garde le passage noté au journal (frise)."""
from datetime import date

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


def _jours_de_clic(installation):
    """``{statut canonique: {jours}}`` : tous les jours où ce statut a été
    cliqué, d'après le journal (qui garde le libellé du statut)."""
    par_libelle = {str(lib): Installation.canonical_statut(code)
                   for code, lib in Installation.Statut.choices}
    jours = {}
    for libelle, quand in InstallationActivity.objects.filter(
            company_id=installation.company_id, installation=installation, field='statut',
    ).values_list('new_value', 'created_at'):
        if libelle in par_libelle:
            jours.setdefault(par_libelle[libelle], set()).add(timezone.localtime(quand).date())
    return jours


def dates_dites_au_client(installation):
    """``{statut: (réelle, prévue)}`` des étapes datées par un fait, hors « Pose »
    (``jours_reels_de_pose``) et « Planifié » (aucun fait ne le date).

    ``réelle`` : saisie ou constatée, jamais un jour futur. Une date de
    l'estampille (``services._stamp_statut_dates``), égale au jour du clic sur
    CE statut, n'est pas retenue : la source suivante est lue, à défaut
    ``None``. ``prévue`` : le jour planifié, à dire « prévue »."""
    from apps.achats.selectors import date_de_commande_du_chantier

    from .selectors_recette import signature_de_reception
    Statut, Type = Installation.Statut, Intervention.Type
    aujourd_hui, clics = aujourd_hui_local(), _jours_de_clic(installation)

    def saisie(statut, champ):
        jour = getattr(installation, champ)
        return None if jour in clics.get(statut, ()) else jour

    def reelle(*jours):
        return next((j for j in jours if j is not None and j <= aujourd_hui), None)

    arrivees, prevues = [], []
    for arrivee, prevue in Intervention.objects.filter(
            company_id=installation.company_id, installation=installation,
            type_intervention=Type.MISE_EN_SERVICE, annulee=False,
    ).values_list('arrivee_site_le', 'date_prevue'):
        if arrivee:
            arrivees.append(timezone.localtime(arrivee).date())
        if prevue:
            prevues.append(prevue)
    cibles = dict(installation.jalons.filter(
        company_id=installation.company_id, phase__in=['mes', 'reception'],
        date_cible__isnull=False).values_list('phase', 'date_cible'))
    a_venir = [j for j in prevues if j >= aujourd_hui]
    mes_prevue = min(a_venir) if a_venir else max(prevues, default=cibles.get('mes'))
    signature = (signature_de_reception(installation) or {}).get('signe_le')
    devis = installation.devis if installation.devis_id else None
    return {
        Statut.SIGNE: (reelle(saisie(Statut.SIGNE, 'date_signature'),
                              getattr(devis, 'date_acceptation', None)), None),
        Statut.MATERIEL_COMMANDE: (
            reelle(saisie(Statut.MATERIEL_COMMANDE, 'date_materiel_commande'),
                   date_de_commande_du_chantier(installation)), None),
        # Champ jamais estampillé : toujours une saisie.
        Statut.INSTALLE: (reelle(installation.date_mise_en_service,
                                 max(arrivees, default=None)), mes_prevue),
        Statut.RECEPTIONNE: (
            reelle(saisie(Statut.RECEPTIONNE, 'date_reception'),
                   date.fromisoformat(signature[:10]) if signature else None),
            cibles.get('reception')),
        Statut.CLOTURE: (reelle(installation.dossier_date_approbation,
                                saisie(Statut.CLOTURE, 'date_cloture')), None),
    }
