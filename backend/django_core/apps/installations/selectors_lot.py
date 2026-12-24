"""Lectures EN LOT du module Chantiers ajoutées au lot 2 (ACHT1414, ACHT1992).

Hors de ``selectors.py`` (fichier de plus de 2 000 lignes, qui ne grossit
plus). ``selectors.py`` ne ré-exporte rien d'ici : les appelants, y compris
d'autres apps (``reporting.reports_chantier``,
``ventes.selectors_sorties_vente``), importent ce module directement."""


def nb_series_attendues_chantiers(company, installations):
    """ACHT1414 — ``{installation_id: nombre de séries attendues | None}`` en
    LOT (``installations`` : objets avec ``bom`` et ``pk``) : même règle que
    ``serials_attendus_intervention`` (``nb_attendus`` = somme des quantités
    de la nomenclature gelée des produits porteurs de série, via
    ``_quantites_bom``), sans une requête par chantier.

    Porteur = produit de la société (archivé compris, comme
    ``get_produit_scoped``) dont le type de catégorie n'est pas « hors parc »
    (``sav.selectors.types_equipement_hors_parc`` ; catégorie absente ou non
    typée : porteur), la règle de ``produits_porteurs_de_serie``. Critique
    C3 : un câble ARCHIVÉ n'est donc plus compté.

    Requêtes : une seule (produits de la société et type de leur catégorie).
    ``None`` sans nomenclature gelée sur le chantier (le repli sur le gel du
    devis demanderait une requête par chantier : le chiffre reste « à
    renseigner ») ou sans produit porteur."""
    from apps.sav.selectors import types_equipement_hors_parc
    from apps.stock.selectors import produits_qs
    from .selectors import _quantites_bom
    quantites = {i.pk: _quantites_bom(i.bom or []) for i in installations
                 if i.bom}
    ids = {pid for q in quantites.values() for pid in q}
    hors_parc = set(types_equipement_hors_parc())
    porteurs = {pid for pid, type_equipement in produits_qs(company).filter(
        id__in=list(ids)).values_list('id', 'categorie__type_equipement')
        if type_equipement not in hors_parc} if ids else set()
    out = {i.pk: None for i in installations}
    for inst_id, q in quantites.items():
        total = sum(int(n) for pid, n in q.items()
                    if pid in porteurs and n > 0)
        out[inst_id] = total or None
    return out


def dates_de_pose_chantiers(installations, jour=None):
    """Rejeu 4 NEUF-A — ``{installation_id: date de pose qui fait foi | None}``
    EN LOT (``date_de_pose.dates_de_pose`` : la pose replanifiée prime sur
    ``Installation.date_pose_prevue``), pour les apps qui ne lisent les
    Chantiers que par leurs sélecteurs. Une requête."""
    from .date_de_pose import dates_de_pose
    return dates_de_pose(installations, jour)


def chantiers_poses_entre(chantiers, debut=None, fin=None, jour=None):
    """``[(installation, date de pose qui fait foi)]`` pour les chantiers de
    ``chantiers`` (queryset DÉJÀ borné à la société et à la portée de
    l'appelant) dont cette date (``dates_de_pose_chantiers``) tombe entre
    ``debut`` et ``fin``, bornes comprises (``None`` : pas de borne ; sans
    date : jamais retenu). La requête présélectionne (une pose dans la plage,
    ou la date saisie, jamais l'estampille), la règle tranche ensuite : une
    pose ou une colonne restée hors de la date retenue ne compte pas. Deux
    requêtes, dans l'ordre du queryset."""
    from datetime import date
    from django.db.models import Exists, OuterRef, Q
    from .date_de_pose import date_saisie_sql
    from .models import Intervention
    debut, fin = debut or date.min, fin or date.max
    pose_dans_la_plage = Intervention.objects.filter(
        installation=OuterRef('pk'), company_id=OuterRef('company_id'),
        type_intervention=Intervention.Type.POSE, annulee=False,
        date_prevue__range=(debut, fin))
    candidats = list(
        chantiers.annotate(date_saisie_lot=date_saisie_sql())
        .filter(Q(Exists(pose_dans_la_plage))
                | Q(date_saisie_lot__range=(debut, fin))))
    dates = dates_de_pose_chantiers(candidats, jour)
    return [(i, dates[i.pk]) for i in candidats
            if dates[i.pk] is not None and debut <= dates[i.pk] <= fin]


def chantiers_en_retard_qs(company, aujourd_hui):
    """ACHT1992 — chantiers EN RETARD de ``company`` au jour ``aujourd_hui``,
    selon la règle unique ``retard_chantier.retard_du_chantier`` traduite en
    requête : LA fin de pose qui fait foi (``date_de_pose.fin_retenue_sql``,
    jumelle de ``fin_retenue`` : la pose replanifiée compte, N3) strictement
    passée, statut canonique avant « Installé », non annulé. Le cockpit
    (``reporting``) la lit ici au lieu de recopier la règle ; ordre : la plus
    ancienne fin d'abord. Une requête (sous-requête par chantier en SQL)."""
    from .date_de_pose import fin_retenue_sql
    from .models import Installation
    ordre = list(Installation.STATUT_ORDER)
    seuil = ordre.index(Installation.Statut.INSTALLE)
    avant = [v for v, _ in Installation.Statut.choices
             if Installation.canonical_statut(v) in ordre
             and ordre.index(Installation.canonical_statut(v)) < seuil]
    return (Installation.objects
            .filter(company=company, annule=False, statut__in=avant)
            .annotate(fin_prevue_retard=fin_retenue_sql())
            .filter(fin_prevue_retard__lt=aujourd_hui)
            .order_by('fin_prevue_retard', 'pk'))


def raisons_pret_a_poser(installation, lignes, nb_manques, preparation=None):
    """ACHT1425 — ``(prêt, raisons)``. Le verdict est CELUI DE LA FICHE
    (``prochaine_action.preparations_chantiers``, LA définition : acompte,
    matériel, dossier 82-21, date de pose) ; les raisons nomment ses points
    manquants, le matériel détaillé par la nomenclature de cet écran
    (« Nomenclature vide » reste dite). ``preparation`` : déjà lue en lot.

    Critique C1 — un seul verdict, cohérent avec ses raisons : toute raison
    bloque, sauf deux mentions : « Nomenclature vide » (la fiche la dit « à
    renseigner », sans bloquer, T7-5) et « Loi 82-21 : … » (le
    dossier réseau avertit, il n'empêche pas « prêt »). Un manque compté ici
    (chantier « Installé » compris, que la fiche dit « posé ») n'est donc
    jamais « prêt »."""
    if preparation is None:
        from .prochaine_action import preparation_chantier
        preparation = preparation_chantier(installation, None)
    pret = preparation['pret_a_poser']
    from .prochaine_action import liste_a_renseigner
    manquants = {p['cle']: p for p in pret['points']
                 if not p['ok'] and not liste_a_renseigner(p['cle'], p['valeur'])}
    raisons = ['Acompte non reçu'] if 'acompte' in manquants else []
    if not lignes:
        raisons.append('Nomenclature vide')
    if nb_manques:
        raisons.append(f'{nb_manques} article{"s" if nb_manques > 1 else ""} '
                       'en manque')
    elif 'materiel' in manquants:
        raisons.append('Matériel incomplet')
    if 'date_equipe' in manquants:  # Rejeu R2 : une date sans équipe le dit
        raisons.append('Équipe à choisir' if manquants['date_equipe']['valeur']
                       else 'Date de pose non fixée')
    if 'dossier_82_21' in manquants:
        detail = manquants['dossier_82_21']['valeur'] or ''
        raisons.append(f'Loi 82-21 : {detail}'.rstrip())
    bloquantes = [r for r in raisons
                  if r != 'Nomenclature vide' and not r.startswith('Loi 82-21')]
    return pret['ok'] and not bloquantes, raisons


#: Points de « prêt à poser » hors date : ce qui manque encore pour poser une
#: fois la date fixée (contrat ``chantiers_planning_semaine.json``, ``manques``).
#: Le dossier réseau 82-21 n'y est pas : il avertit
#: (``preparation['avertissement_dossier']``), il ne bloque jamais « prêt ».
POINTS_AVANT_DATE = ('acompte', 'materiel')


def statuts_avant_pose():
    """Valeurs STOCKÉES (anciens statuts rabattus compris) dont la colonne
    canonique précède « En cours » : un chantier « prêt à poser » n'est pas
    encore commencé (lot 2, cohérence 2 — « À placer » du planning et
    compteur « Prêts à poser » de la synthèse lisent la même liste)."""
    from .models import Installation
    ordre = list(Installation.STATUT_ORDER)
    avant = set(ordre[:ordre.index(Installation.Statut.EN_COURS)])
    valeurs = [s.value for s in ordre] + list(Installation.LEGACY_STATUT_MAP)
    return [v for v in valeurs if Installation.canonical_statut(v) in avant]


def manques_avant_pose(preparation):
    """Lot 2, cohérence 1 — clés des points NON en règle parmi
    ``POINTS_AVANT_DATE``, lues dans la préparation de la fiche
    (``prochaine_action.preparations_chantiers``, LA définition). Une seule
    lecture pour « À placer » du planning (« Attend l'acompte ») et la ligne
    d'état du Matériel : liste vide = prêt dès qu'une date est fixée. T7-5 —
    une liste de matériel à renseigner n'est pas un article manquant."""
    from .prochaine_action import liste_a_renseigner
    points = {p['cle']: p['ok'] or liste_a_renseigner(p['cle'], p.get('valeur'))
              for p in preparation['pret_a_poser']['points']}
    return [c for c in POINTS_AVANT_DATE if not points.get(c)]


def verdict_de_pose(preparation):
    """LA lecture de « prêt », partagée par « À placer » du Planning (``prete``)
    et la synthèse d'« Aujourd'hui » : ``a_confirmer`` (le client n'a pas
    confirmé la date), ``pret`` (prêt à poser), ``manque`` (acompte ou matériel),
    ``a_dater`` (rien ne manque que la date de pose) ou ``sans_equipe`` (daté,
    équipe à choisir). Le dossier réseau 82-21 ne change jamais ce verdict : il
    est dit à part, dans ``preparation['avertissement_dossier']``."""
    if (preparation.get('prochaine_action') or {}).get('cle') == 'confirmer_pose':
        return 'a_confirmer'
    if preparation['pret_a_poser']['ok']:
        return 'pret'
    if manques_avant_pose(preparation):
        return 'manque'
    # « Date et équipe » n'a de valeur qu'avec une date (``_assembler``).
    date = next((p for p in preparation['pret_a_poser']['points'] if p['cle'] == 'date_equipe'), {})
    return 'sans_equipe' if date.get('valeur') else 'a_dater'


def jours_de_pose_par_chantier(company, installation_ids):
    """ACHT1342 / critique C4 — ``{installation_id: (jours, duree)}`` en UNE
    requête : ``jours`` = dates de pose prévues du chantier, triées et
    distinctes : interventions de pose non annulées datées, plus la
    ``date_pose_prevue`` du chantier quand elle en est le DÉBUT (au plus tard
    la première pose datée). Rejeu R5 : une ``date_pose_prevue`` restée APRÈS
    la première pose (ancien J+7) n'est pas un jour de pose ; elle donnait
    « jour 1 sur 2 » sans jour 2 nulle part. ``duree`` = ``duree_pose_jours``
    (``None`` si non renseignée). Seuls les chantiers qui ont une pose datée
    y figurent ; aucune requête sans id."""
    from .date_de_pose import saisie_ou_rien
    from .models import Intervention
    ids = list(installation_ids)
    if not ids:
        return {}
    lus = {}
    for inst_id, jour, debut, duree, custom in (
            Intervention.objects.actives()
            .filter(company=company, installation_id__in=ids,
                    type_intervention=Intervention.Type.POSE,
                    date_prevue__isnull=False)
            .values_list('installation_id', 'date_prevue',
                         'installation__date_pose_prevue',
                         'installation__duree_pose_jours',
                         'installation__custom_data')):
        lus.setdefault(inst_id, (set(), duree, saisie_ou_rien(debut, custom)))[0].add(jour)
    return {i: (sorted(jours | ({debut} if debut and debut <= min(jours) else set())), duree)
            for i, (jours, duree, debut) in lus.items()}


def jour_sur_total(intervention, jours_pose):
    """Critique C4 — LA règle « jour N sur M » (tournée, planning, « sur le
    terrain » de la synthèse) : ``{'n', 'total'}``, ou ``None`` hors pose,
    sans date ou hors des jours lus (jamais un rang inventé). N = rang de la
    date de l'intervention parmi les jours de pose du chantier
    (``jours_de_pose_par_chantier``) ; M = durée de pose prévue quand elle est
    renseignée, sinon le nombre de jours de pose, jamais moins que ce nombre
    (pas de « jour 4 sur 3 »). Deux poses le même jour = un seul jour."""
    if intervention.type_intervention != 'pose' or intervention.date_prevue is None:
        return None
    jours, duree = jours_pose.get(intervention.installation_id, ([], None))
    if intervention.date_prevue not in jours:
        return None
    return {'n': jours.index(intervention.date_prevue) + 1,
            'total': max(duree or 0, len(jours))}


def references_chantiers_par_devis(devis_ids, company):
    """ACHT1424 — ``{devis_id: référence du chantier}`` : ``selectors.
    installation_for_devis(devis, company=company)`` EN LOT, une requête. Le
    chantier retenu pour un devis est le premier dans l'ordre du modèle, comme
    ``.first()``."""
    from .models import Installation
    out = {}
    for devis_id, reference in Installation.objects.filter(
            devis_id__in=list(devis_ids), company=company,
    ).values_list('devis_id', 'reference'):
        out.setdefault(devis_id, reference)
    return out


def debuts_reels_de_pose(company, installation_ids):
    """``{installation_id: premier jour réel}`` de ``jours_reels_de_pose``."""
    return {pk: jours[0] for pk, jours in jours_reels_de_pose(company, installation_ids).items()}


def jours_reels_de_pose(company, installation_ids):
    """``{installation_id: (premier, dernier)}`` — LA règle des jours RÉELS
    d'une pose (carte, fiche, Matériel, actes et page du client). Le premier jour où la pose a
    réellement commencé : parmi les interventions de pose non annulées, datées
    ou non, l'arrivée sur site (jour local) ou la date réalisée, à défaut la
    date prévue d'une journée Sur site, Terminée ou Validée ; à défaut de toute
    journée faite, le DERNIER passage du chantier à « En cours » noté au
    journal. Une date seulement prévue, même passée, n'est pas un début ;
    jamais un jour futur. ``dernier`` = le dernier de ces jours faits, ``None``
    quand seul le journal date le début. Un chantier sans fait réel est absent.

    Requêtes : deux au plus pour tout le lot (poses, puis journal des seuls
    chantiers sans journée faite) ; aucune sans id."""
    from django.utils import timezone

    from core.dates import aujourd_hui_local

    from .models import Installation, InstallationActivity, Intervention
    ids = list(installation_ids)
    if not ids:
        return {}
    # « Prête » et « En route » ne sont pas encore la pose.
    attestent = (Intervention.Statut.SUR_SITE, Intervention.Statut.TERMINEE,
                 Intervention.Statut.VALIDEE)
    jour = aujourd_hui_local()
    debuts = {}
    for inst_id, statut, prevue, realisee, arrivee in (
            Intervention.objects
            .filter(company=company, installation_id__in=ids,
                    type_intervention=Intervention.Type.POSE, annulee=False)
            .values_list('installation_id', 'statut', 'date_prevue', 'date_realisee',
                         'arrivee_site_le')):
        connus = [d for d in (timezone.localtime(arrivee).date() if arrivee else None, realisee) if d]
        if not connus and prevue and statut in attestent:
            connus = [prevue]
        for d in connus:
            if d <= jour:
                premier, dernier = debuts.get(inst_id, (d, d))
                debuts[inst_id] = (min(d, premier), max(d, dernier))
    sans_fait = [i for i in ids if i not in debuts]
    if not sans_fait:
        return debuts
    # Le journal stocke le libellé du statut (``activity._display``).
    par_libelle = {str(lib): code for code, lib in Installation.Statut.choices}
    for inst_id, valeur, quand in (
            InstallationActivity.objects
            .filter(company=company, installation_id__in=sans_fait, field='statut')
            .order_by('created_at')
            .values_list('installation_id', 'new_value', 'created_at')):
        code = par_libelle.get(valeur)
        if code and quand and Installation.canonical_statut(code) == Installation.Statut.EN_COURS:
            debuts[inst_id] = (timezone.localtime(quand).date(), None)
    return debuts
