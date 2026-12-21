"""Lectures EN LOT du module Chantiers ajoutées au lot 2 (ACHT1414, ACHT1992).

Hors de ``selectors.py`` (fichier de plus de 2 000 lignes, qui ne grossit
plus) ; ``selectors.py`` ré-exporte ce que d'autres apps lisent."""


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


def chantiers_en_retard_qs(company, aujourd_hui):
    """ACHT1992 — chantiers EN RETARD de ``company`` au jour ``aujourd_hui``,
    selon la règle unique ``retard_chantier.retard_du_chantier`` traduite en
    requête : fin prévue (``date_pose_fin_prevue``, à défaut
    ``date_pose_prevue``) strictement passée, statut canonique avant
    « Installé », non annulé. Le cockpit (``reporting``) la lit ici au lieu
    de recopier la règle ; ordre : la plus ancienne fin prévue d'abord."""
    from django.db.models.functions import Coalesce
    from .models import Installation
    ordre = list(Installation.STATUT_ORDER)
    seuil = ordre.index(Installation.Statut.INSTALLE)
    avant = [v for v, _ in Installation.Statut.choices
             if Installation.canonical_statut(v) in ordre
             and ordre.index(Installation.canonical_statut(v)) < seuil]
    return (Installation.objects
            .filter(company=company, annule=False, statut__in=avant)
            .annotate(fin_prevue_retard=Coalesce('date_pose_fin_prevue',
                                                 'date_pose_prevue'))
            .filter(fin_prevue_retard__lt=aujourd_hui)
            .order_by('fin_prevue_retard', 'pk'))


def raisons_pret_a_poser(installation, lignes, nb_manques, preparation=None):
    """ACHT1425 — ``(prêt, raisons)``. Le verdict est CELUI DE LA FICHE
    (``prochaine_action.preparations_chantiers``, LA définition : acompte,
    matériel, dossier 82-21, date de pose) ; les raisons nomment ses points
    manquants, le matériel détaillé par la nomenclature de cet écran
    (« Nomenclature vide » reste dite). ``preparation`` : déjà lue en lot.

    Critique C1 — un seul verdict, cohérent avec ses raisons : toute raison
    bloque, sauf « Nomenclature vide », simple mention (la fiche tient un
    chantier sans matériel pour complet, ACHT1425). Un manque compté ici
    (chantier « Installé » compris, que la fiche dit « posé ») n'est donc
    jamais « prêt »."""
    if preparation is None:
        from .prochaine_action import preparation_chantier
        preparation = preparation_chantier(installation, None)
    pret = preparation['pret_a_poser']
    manquants = {p['cle']: p for p in pret['points'] if not p['ok']}
    raisons = ['Acompte non reçu'] if 'acompte' in manquants else []
    if not lignes:
        raisons.append('Nomenclature vide')
    if nb_manques:
        raisons.append(f'{nb_manques} article{"s" if nb_manques > 1 else ""} '
                       'en manque')
    elif 'materiel' in manquants:
        raisons.append('Matériel incomplet')
    if 'date_equipe' in manquants:
        raisons.append('Date de pose non fixée')
    if 'dossier_82_21' in manquants:
        detail = manquants['dossier_82_21']['valeur'] or ''
        raisons.append(f'Loi 82-21 : {detail}'.rstrip())
    bloquantes = [r for r in raisons if r != 'Nomenclature vide']
    return pret['ok'] and not bloquantes, raisons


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
