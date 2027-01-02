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
une valeur égale au jour de ce clic au journal n'est pas retenue comme saisie,
SAUF si le journal la montre saisie AVANT le clic (``_jours_estampilles``).

La MÊME règle vaut pour toutes les étapes dites au client
(``dates_dites_au_client``) : date réelle, sinon date prévue dite « prévue »,
sinon aucune ; un jour prévu qui est passé n'est jamais redit (D-PP-57). Le bureau, lui, garde le passage noté au journal (frise)."""
from copy import copy
from datetime import date

from django.utils import timezone

from core.dates import aujourd_hui_local

from .date_de_pose import date_saisie
from .models import (
    Installation, InstallationActivity, Intervention, InterventionActivity,
)

#: Statut canonique → champ que son clic peut remplir seul (hors « Planifié »,
#: qui marque son estampille dans ``custom_data``).
CHAMP_ESTAMPILLE = {
    Installation.Statut.SIGNE: 'date_signature',
    Installation.Statut.MATERIEL_COMMANDE: 'date_materiel_commande',
    Installation.Statut.INSTALLE: 'date_pose_reelle',
    Installation.Statut.RECEPTIONNE: 'date_reception',
    Installation.Statut.CLOTURE: 'date_cloture',
}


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
        clics = _estampilles(company, list(saisies))
        jours.update({pk: (d, None) for pk, d in saisies.items()
                      if (pk, 'date_pose_reelle', d) not in clics})
    return jours


def _jours_estampilles(lignes, champ_du_libelle):
    """``{(id, champ, jour)}`` que seul un clic a pu écrire.

    ``lignes`` : le journal ``(id, champ, nouvelle valeur, quand)`` rangé par
    heure. Est retenu le jour d'un passage à un statut qui remplit ``champ``,
    sans ligne de ``champ`` portant ce jour AVANT ce passage : le clic journalise
    son estampille APRÈS le statut, une saisie faite plus tôt le précède."""
    saisies, clics = set(), set()
    for pk, champ, valeur, quand in lignes:
        if champ != 'statut':
            saisies.add((pk, champ, valeur))
            continue
        champ = champ_du_libelle.get(valeur)
        jour = timezone.localtime(quand).date()
        if champ and (pk, champ, jour.isoformat()) not in saisies:
            clics.add((pk, champ, jour))
    return clics


def _estampilles(company, installation_ids):
    """``_jours_estampilles`` des chantiers donnés (une requête, aucune sans id)."""
    if not installation_ids:
        return set()
    champs = {str(lib): CHAMP_ESTAMPILLE.get(Installation.canonical_statut(code))
              for code, lib in Installation.Statut.choices}
    return _jours_estampilles(InstallationActivity.objects.filter(
        company=company, installation_id__in=installation_ids,
        field__in=['statut', *CHAMP_ESTAMPILLE.values()],
    ).order_by('created_at', 'id').values_list(
        'installation_id', 'field', 'new_value', 'created_at'), champs)


def jour_du_compte_rendu(interv):
    """Jour RÉEL d'une intervention, dit au client (ISO) : l'arrivée pointée,
    sinon la date réalisée saisie ; jamais le jour du clic « Terminée » ou
    « Validée », jamais un jour futur ; ``None`` sans source."""
    aujourd_hui = aujourd_hui_local()
    if interv.arrivee_site_le:
        jour = timezone.localtime(interv.arrivee_site_le).date()
        if jour <= aujourd_hui:
            return jour.isoformat()
    jour = interv.date_realisee
    if jour is None or jour > aujourd_hui:
        return None
    finis = (Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE)
    champs = {str(lib): 'date_realisee'
              for code, lib in Intervention.Statut.choices if code in finis}
    clics = _jours_estampilles(InterventionActivity.objects.filter(
        company_id=interv.company_id, intervention=interv,
        field__in=['statut', 'date_realisee'],
    ).order_by('created_at', 'id').values_list(
        'intervention_id', 'field', 'new_value', 'created_at'), champs)
    return None if (interv.pk, 'date_realisee', jour) in clics else jour.isoformat()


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
    aujourd_hui = aujourd_hui_local()
    clics = _estampilles(installation.company, [installation.pk])

    def saisie(champ):
        jour = getattr(installation, champ)
        # La réception prononcée par la mise en service reprend SA date saisie.
        if champ == 'date_reception' and jour == installation.date_mise_en_service:
            return jour
        return None if (installation.pk, champ, jour) in clics else jour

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
        Statut.SIGNE: (reelle(saisie('date_signature'),
                              getattr(devis, 'date_acceptation', None)), None),
        Statut.MATERIEL_COMMANDE: (
            reelle(saisie('date_materiel_commande'),
                   date_de_commande_du_chantier(installation)), None),
        # Champ jamais estampillé : toujours une saisie.
        Statut.INSTALLE: (reelle(installation.date_mise_en_service,
                                 max(arrivees, default=None)), mes_prevue),
        Statut.RECEPTIONNE: (
            reelle(saisie('date_reception'),
                   date.fromisoformat(signature[:10]) if signature else None),
            cibles.get('reception')),
        Statut.CLOTURE: (reelle(installation.dossier_date_approbation,
                                saisie('date_cloture')), None),
    }


def reception_dite(installation, reelle, prevue):
    """LA règle de la réception lue par le client : ``(réelle, prévue)``. Sans
    PV SIGNÉ (ZB-2 : la mise en service seule pose ``date_reception``), aucun
    jour réel ni jour prévu dépassé ; seul un jour à venir reste « prévu »."""
    from .selectors_recette import pv_reception_signe
    if pv_reception_signe(installation):
        return reelle, prevue
    return None, prevue if prevue and prevue >= aujourd_hui_local() else None


def statut_dit_au_client(installation):
    """``{statut, statut_display}`` du portail : « Réceptionné » et « Clôturé »
    disent que la réception a eu lieu, sans PV signé le chantier y est
    « Installé »."""
    from .selectors_recette import pv_reception_signe
    apres = (Installation.Statut.RECEPTIONNE, Installation.Statut.CLOTURE)
    if (Installation.canonical_statut(installation.statut) in apres
            and not pv_reception_signe(installation)):
        installe = Installation.Statut.INSTALLE
        return {'statut': str(installe), 'statut_display': str(installe.label)}
    return {'statut': installation.statut,
            'statut_display': installation.get_statut_display()}


def jour_de_reception_provisoire(installation):
    """La réception provisoire dite au portail du client (ISO ou ``None``)."""
    reelle = dates_dites_au_client(installation)[Installation.Statut.RECEPTIONNE][0]
    jour = reception_dite(installation, reelle, None)[0]
    return jour.isoformat() if jour else None


def _jalons_sans_reception_non_signee(chantier, jalons):
    """Sans PV signé, le jalon « réception » du portail n'est ni atteint ni
    daté d'un jour passé (copies : rien n'est écrit)."""
    from .selectors_recette import pv_reception_signe
    if not any(j.cle_phase == 'reception' for j in jalons) or pv_reception_signe(chantier):
        return jalons
    aujourd_hui, servis = aujourd_hui_local(), []
    for jalon in jalons:
        if jalon.cle_phase == 'reception':
            jalon = copy(jalon)
            if jalon.atteint or (jalon.date_jalon and jalon.date_jalon < aujourd_hui):
                jalon.date_jalon = None
            jalon.atteint = False
        servis.append(jalon)
    return servis


def jalons_dits_au_client(company, chantier_id, jalons):
    """``[(jalon, libellé, date)]`` des jalons PORTAIL d'un chantier, datés par
    LA règle : un jalon publié par la synchronisation (date vide ou égale à
    celle du jalon interne) dit la date réelle, sinon « prévue le… » au libellé,
    sinon rien. Une date corrigée au portail par le bureau est gardée, sauf
    celle d'une réception sans PV signé."""
    from .suivi_client import _jour_en_lettres

    jalons = list(jalons)
    chantier = Installation.objects.filter(company=company, pk=chantier_id).first()
    if chantier is not None:
        jalons = _jalons_sans_reception_non_signee(chantier, jalons)
    internes = {} if chantier is None else dict(chantier.jalons.filter(
        company=company).values_list('phase', 'date_reelle'))
    phases = {'appro': Installation.Statut.MATERIEL_COMMANDE, 'pose': None,
              'mes': Installation.Statut.INSTALLE,
              'reception': Installation.Statut.RECEPTIONNE}
    concernes = {j.cle_phase for j in jalons if j.cle_phase in phases
                 and j.cle_phase in internes
                 and j.date_jalon in (None, internes[j.cle_phase])}
    if not concernes:
        return [(j, j.libelle, j.date_jalon) for j in jalons]
    dites = dates_dites_au_client(chantier)
    pose = jours_reels_de_pose(company, [chantier.pk]).get(chantier.pk)
    regle = {cle: dites[statut] for cle, statut in phases.items() if statut}
    regle['pose'] = ((pose[1] or pose[0]) if pose else None, date_saisie(chantier))
    clics = {jour for _, _, jour in _estampilles(company, [chantier.pk])}
    aujourd_hui, dits = aujourd_hui_local(), []
    for jalon in jalons:
        libelle, jour = jalon.libelle, jalon.date_jalon
        if jalon.cle_phase in concernes:
            reelle, prevue = regle[jalon.cle_phase]
            reste = None if jour in clics else jour  # saisie au jalon interne
            jour = (reelle or reste) if jalon.atteint else None
            if prevue and prevue >= aujourd_hui and (jour is None or not jalon.atteint):
                libelle = f'{libelle}, prévue le {_jour_en_lettres(prevue)}'
        dits.append((jalon, libelle, jour))
    return dits


def prochain_jalon_dit(company, chantier_id, jalons):
    """``{libelle, date_jalon}`` du « prochain jalon », ou ``None`` : le premier
    NON ATTEINT tel que DIT au client (:func:`jalons_dits_au_client`). Une
    réception sans PV signé, cochée au portail, reste donc à venir ici comme
    dans la liste des jalons et sur la page de suivi."""
    for jalon, libelle, jour in jalons_dits_au_client(company, chantier_id, jalons):
        if not jalon.atteint:
            return {'libelle': libelle, 'date_jalon': jour}
    return None
