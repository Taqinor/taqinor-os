"""Lectures EN LOT du module Chantiers ajoutées au lot 2 (ACHT1414, ACHT1992).

Hors de ``selectors.py`` (fichier de plus de 2 000 lignes, qui ne grossit
plus). ``selectors.py`` ne ré-exporte rien d'ici : les appelants, y compris
d'autres apps (``reporting.reports_chantier``,
``ventes.selectors_sorties_vente``), importent ce module directement."""


def porteurs_de_serie(company, produit_ids):
    """LA règle « ce produit porte un n° de série », en une requête : produit
    de la société (archivé compris) parmi ``produit_ids`` dont la catégorie
    n'est pas « hors parc » (``sav.selectors.types_equipement_hors_parc`` :
    prestation, câble, structure, protection, accessoire). Catégorie absente
    ou non typée : porteur, comme au balayage du parc. Rend un queryset."""
    from apps.sav.selectors import types_equipement_hors_parc
    from apps.stock.selectors import produits_qs
    return produits_qs(company).filter(id__in=list(produit_ids)).exclude(
        categorie__type_equipement__in=list(types_equipement_hors_parc()))


CHAMPS_RELEVE = ('id', 'produit_id', 'designation', 'numero_serie', 'intervention_id')


def _numeros_du_chantier(porteurs, releves, parc):
    """``{produit_id: [série]}`` des articles porteurs : relevés de TOUTES les
    interventions du chantier (dicts ``CHAMPS_RELEVE``, par id), puis
    équipements du parc déjà sériés ; un numéro (casse ignorée) ne compte
    qu'une fois, le relevé d'abord. Un relevé sans produit dont la désignation
    nomme un seul porteur compte pour lui, comme à la poussée au parc."""
    from .selectors import produit_par_designation
    vus, par_produit = set(), {}

    def ajouter(produit_id, pk, numero, intervention, source):
        numero = (numero or '').strip()
        if not numero or numero.upper() in vus or produit_id is None:
            return
        vus.add(numero.upper())
        par_produit.setdefault(produit_id, []).append({
            'id': pk, 'numero_serie': numero,
            'intervention': intervention, 'source': source})

    for s in releves:
        produit_id = s['produit_id']
        if produit_id is None:
            produit_id = getattr(
                produit_par_designation(porteurs, s['designation']), 'pk', None)
        ajouter(produit_id, s['id'], s['numero_serie'], s['intervention_id'], 'intervention')
    for eq in parc:
        ajouter(eq['produit_id'], eq['id'], eq['numero_serie'], None, 'parc')
    return par_produit


def _nb_releves(porteurs, numeros):
    """Au total, un article ne compte jamais plus que son attendu."""
    return sum(min(len(numeros.get(p.pk, ())), attendu) for p, attendu in porteurs)


def series_du_chantier(company, installation):
    """LE compte des séries d'un chantier, article par article : ``{complet,
    nb_attendus, nb_releves, produits}``. Lu par la capture d'une intervention
    (``selectors.serials_attendus_intervention``), le Matériel et la fiche
    (``entete_chantier.series_chantier``). ``attendu`` = quantité de la
    nomenclature gelée d'un porteur ; ``releve`` = ses numéros
    (``_numeros_du_chantier``) ; au total, un article ne compte jamais plus
    que son attendu. Aucun prix ; le nombre de requêtes ne dépend pas du
    nombre d'articles."""
    from apps.sav.selectors import equipements_series_du_chantier
    from .models import ComponentSerial
    from .selectors import produits_porteurs_de_serie
    porteurs = produits_porteurs_de_serie(installation)
    numeros = _numeros_du_chantier(
        porteurs,
        ComponentSerial.objects
        .filter(company=company, intervention__installation=installation)
        .exclude(numero_serie='').order_by('id').values(*CHAMPS_RELEVE),
        equipements_series_du_chantier(company, installation.pk)) if porteurs else {}
    produits = []
    for produit, attendu in porteurs:
        series = numeros.get(produit.pk, [])
        produits.append({
            'produit_id': produit.pk,
            'sku': produit.sku or '',
            'designation': produit.nom or '',
            'marque': produit.marque or '',
            'attendu': attendu,
            'releve': len(series),
            'manquant': max(attendu - len(series), 0),
            'series': series,
        })
    return {
        'complet': all(p['manquant'] == 0 for p in produits),
        'nb_attendus': sum(p['attendu'] for p in produits),
        'nb_releves': _nb_releves(porteurs, numeros),
        'produits': produits,
    }


def poses_au_plus(installation, produits):
    """``{produit_id: nombre de séries relevées sur le chantier}`` des panneaux
    et des onduleurs de ``produits`` (décision du fondateur, 25/12/2026 : le
    posé dit au client suit les numéros de série). Un genre sans aucune série
    sur le chantier est absent : la quantité saisie reste dite."""
    return {pid: len(numeros) for pid, numeros in _numeros_poses(installation, produits).items()}


def _numeros_poses(installation, produits):
    """Les numéros que ``poses_au_plus`` compte, chacun une fois :
    ``{produit_id: [série]}``."""
    from apps.sav.selectors import equipements_series_du_chantier
    from .entete_chantier import _genre
    from .models import ComponentSerial
    genres = {p.pk: (_genre(p), p) for p in produits}
    vises = [(p, 0) for genre, p in genres.values() if genre]
    if not vises:
        return {}
    numeros = _numeros_du_chantier(
        vises,
        ComponentSerial.objects
        .filter(company=installation.company, intervention__installation=installation)
        .exclude(numero_serie='').order_by('id').values(*CHAMPS_RELEVE),
        equipements_series_du_chantier(installation.company, installation.pk))
    suivis = {genres[p.pk][0] for p, _n in vises if numeros.get(p.pk)}
    return {p.pk: numeros.get(p.pk, []) for p, _n in vises
            if genres[p.pk][0] in suivis}


def poses_de_la_visite(intervention, produits, deja_comptes):
    """``{produit_id: quantité}`` : la part de ``poses_au_plus`` qui revient à
    ``intervention``, dont la réconciliation n'est pas validée. Un numéro compte
    UNE fois, sur la visite où il a été relevé ; le total du chantier, validé
    compris (``deja_comptes(installation)`` : ``{produit_id: quantité}``), ne
    dépasse jamais ses numéros. Un numéro qu'aucune visite ouverte ne porte
    (import au parc, relevé d'une visite déjà validée ou annulée) revient à la
    première visite ouverte COMMENCÉE ; tant qu'il n'y en a pas, l'article d'une
    visite sans numéro est absent : il se saisit."""
    from collections import Counter
    from .models import Intervention
    numeros = _numeros_poses(intervention.installation, produits)
    if not numeros:
        return {}
    deja = deja_comptes(intervention.installation)
    ouvertes = [v for v in Intervention.objects
                .filter(company=intervention.company, installation=intervention.installation)
                .order_by('id').values('id', 'statut', 'annulee', 'arrivee_site_le', 'consommation__valide')
                if v['id'] == intervention.pk or not (v['annulee'] or v['consommation__valide'])]
    sur_place = (Intervention.Statut.SUR_SITE, Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE)
    porteuse = next((v['id'] for v in ouvertes if v['arrivee_site_le'] or v['statut'] in sur_place), None)
    parts = {}
    for pid, series in numeros.items():
        releves = Counter(s['intervention'] for s in series)
        reste, part = max(len(series) - deja.get(pid, 0), 0), 0
        for v in ouvertes:
            n = min(releves[v['id']], reste)
            reste -= n
            part = n if v['id'] == intervention.pk else part
        if porteuse == intervention.pk:
            part += reste
        if part or porteuse or not reste:
            parts[pid] = part
    return parts


def _porteurs_par_chantier(company, installations):
    """``{installation_id: [(produit, quantité attendue)]}`` en LOT
    (``installations`` : objets avec ``bom`` et ``pk``) : la règle de
    ``produits_porteurs_de_serie`` en une requête pour tous. Liste vide sans
    nomenclature gelée sur le chantier (le repli sur le gel du devis
    demanderait une requête par chantier) ou sans produit porteur (critique
    C3 : un câble ARCHIVÉ n'est pas compté)."""
    from .selectors import _quantites_bom
    quantites = {i.pk: _quantites_bom(i.bom or []) for i in installations}
    ids = {pid for q in quantites.values() for pid in q}
    produits = {p.pk: p for p in porteurs_de_serie(company, ids)} if ids else {}
    return {pk: [(produits[pid], int(n)) for pid, n in q.items()
                 if pid in produits and n > 0] for pk, q in quantites.items()}


def series_des_chantiers(company, installations, releves):
    """Le compte de ``series_du_chantier`` en LOT pour « Ma journée » et
    « Aujourd'hui » : ``{installation_id: {'releves', 'attendues'} | None}``
    (``None`` : rien d'attendu, voir ``_porteurs_par_chantier``). ``releves`` :
    ``{installation_id: [dict CHAMPS_RELEVE]}``, déjà lus par l'appelant.
    Deux requêtes (articles, parc), quel que soit le nombre de chantiers."""
    from apps.sav.selectors_chantier import equipements_series_des_chantiers
    porteurs = _porteurs_par_chantier(company, installations)
    parc = {}
    for eq in equipements_series_des_chantiers(company, [pk for pk, x in porteurs.items() if x]):
        parc.setdefault(eq['installation_id'], []).append(eq)
    return {pk: {'releves': _nb_releves(x, _numeros_du_chantier(
                     x, releves.get(pk, ()), parc.get(pk, ()))),
                 'attendues': sum(n for _p, n in x)} if x else None
            for pk, x in porteurs.items()}


def nb_series_attendues_chantiers(company, installations):
    """ACHT1414 — ``{installation_id: nombre de séries attendues | None}`` en
    LOT, une requête : l'attendu de ``series_des_chantiers``."""
    return {pk: sum(n for _p, n in x) or None
            for pk, x in _porteurs_par_chantier(company, installations).items()}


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


#: Le nom du dossier dans une phrase, le même que le point de la fiche.
DOSSIER_RESEAU = 'Dossier réseau (loi 82-21)'


def raisons_pret_a_poser(installation, lignes, nb_manques, preparation=None):
    """ACHT1425 — ``(prêt, raisons)``. Le verdict est CELUI DE LA FICHE
    (``prochaine_action.preparations_chantiers``, LA définition : acompte,
    matériel, dossier 82-21, date de pose) ; les raisons nomment ses points
    manquants, le matériel détaillé par la nomenclature de cet écran
    (« Nomenclature vide » reste dite). ``preparation`` : déjà lue en lot.

    Critique C1 — un seul verdict, cohérent avec ses raisons : toute raison
    bloque, sauf deux mentions : « Nomenclature vide » (la fiche la dit « à
    renseigner », sans bloquer, T7-5) et « Dossier réseau (loi 82-21) … » (le
    dossier réseau avertit, il n'empêche pas « prêt »). Un manque compté ici
    (chantier « Installé » compris, que la fiche dit « posé ») n'est donc
    jamais « prêt »."""
    if preparation is None:
        from .prochaine_action import preparation_chantier
        preparation = preparation_chantier(installation, None)
    pret = preparation['pret_a_poser']
    from .prochaine_action import liste_a_renseigner
    from .carte_chantier import DOSSIER_DEPOSE_NON_APPROUVE
    # D-CHL5-99 — le dossier coché dès « Déposé » reste dit tant qu'il n'est pas approuvé.
    manquants = {p['cle']: p for p in pret['points']
                 if (not p['ok'] or p['valeur'] == DOSSIER_DEPOSE_NON_APPROUVE)
                 and not liste_a_renseigner(p['cle'], p['valeur'])}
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
        detail = manquants['dossier_82_21']['valeur'] or 'non approuvé'
        raisons.append(f'{DOSSIER_RESEAU} {detail}')
    bloquantes = [r for r in raisons
                  if r != 'Nomenclature vide' and not r.startswith(DOSSIER_RESEAU)]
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
    """``{installation_id: premier jour réel}`` : la règle de ``jours_reels``."""
    from .jours_reels import jours_reels_de_pose
    return {pk: jours[0] for pk, jours in jours_reels_de_pose(company, installation_ids).items()}


def dates_dites_des_jalons(company, chantier_id, jalons):
    """ACHT1924 — ``{phase: date dite au client ou None}`` des jalons portail
    ATTEINTS d'un chantier, par LA règle du portail
    (``jours_reels.jalons_dits_au_client``) : jamais la date brute du jalon, qui
    peut être le jour d'un clic. Lue par le suivi public du devis (ventes)."""
    from .jours_reels import jalons_dits_au_client
    dites = {}
    for jalon, _libelle, jour in jalons_dits_au_client(company, chantier_id, jalons):
        if jalon.atteint and jalon.cle_phase:
            dites.setdefault(jalon.cle_phase, jour)
    return dites
