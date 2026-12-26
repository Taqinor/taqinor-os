"""Ce qu'un chantier a chargé, posé et doit rendre (L5 Stock, D8).

Chargé net = chargements − retours − annulations ; la pose sort du stock depuis
la camionnette et laisse son lieu dans ``ContexteMouvement`` ; ce qui était déjà
sorti du stock la quitte sans second mouvement (``services_sortie.vidages``).
"""


def reste_charge(company, installation):
    """``{(produit_id, emplacement_id): quantité}`` encore dans une camionnette
    pour ce chantier : chargé net moins ce que la pose en a sorti (lignes à zéro
    absentes). Lu dans l'ordre des faits : ce qui est posé ou rendu AU-DELÀ du
    chargé ne se retranche jamais du chargement suivant."""
    from .models import ContexteMouvement, GesteStock, LigneGeste, MouvementStock
    from .services_sortie import vidages
    faits, solde = [], {}
    lignes = LigneGeste.objects.filter(
        geste__company=company, geste__installation=installation, geste__annulation_de__isnull=True,
        geste__annule_par__isnull=True).values_list(
            'geste__created_at', 'geste__type', 'geste__source_id', 'geste__destination_id', 'produit_id', 'quantite')
    for le, genre, source, destination, produit_id, quantite in lignes:
        if genre == GesteStock.Type.CHARGEMENT:
            faits.append((le, (produit_id, destination), quantite))
        else:
            faits.append((le, (produit_id, source), -quantite))
    faits += [(le, (produit_id, emplacement_id), -quantite) for le, produit_id, emplacement_id, quantite in
              ContexteMouvement.objects.filter(
                  company=company, installation=installation, emplacement__isnull=False,
                  mouvement__type_mouvement=MouvementStock.TypeMouvement.SORTIE,
                  mouvement__contexte_annulation__isnull=True,
              ).values_list('mouvement__date', 'mouvement__produit_id', 'emplacement_id', 'mouvement__quantite')]
    faits += [(le, (produit_id, lieu), -quantite)
              for le, _chantier, produit_id, lieu, quantite in vidages(company, [installation])]
    for _le, cle, quantite in sorted(faits, key=lambda fait: fait[0]):
        solde[cle] = max(solde.get(cle, 0) + quantite, 0)
    return {cle: q for cle, q in solde.items() if q > 0}


def bilans(company, installations):
    """``{installation_id: [ligne]}`` : chargé, posé, rendu et à rendre, par
    article et par camionnette. Un nombre fixe de requêtes, quel que soit le
    nombre de chantiers.

    Posé = ce que la pose a sorti de la camionnette, plus ce que le chantier a
    consommé sans en dire le lieu, imputé aux camionnettes qui en portent encore
    (``sans_lieu``). Dès qu'une camionnette a été vidée de ce qui était déjà
    sorti, la pose est dite pour cet article : plus rien ne lui est imputé."""
    from apps.installations.carte_chantier import _deja_sorties_en_lot

    from .models import GesteStock, LigneGeste
    from .services_sortie import vidages
    par_id, tout = {i.pk: i for i in installations}, {}
    lignes = LigneGeste.objects.filter(
        geste__company=company, geste__installation__in=par_id, geste__annulation_de__isnull=True,
        geste__annule_par__isnull=True).select_related(
            'produit', 'geste__source__profil', 'geste__destination__profil').order_by('pk')
    for li in lignes:
        charge = li.geste.type == GesteStock.Type.CHARGEMENT
        lieu = li.geste.destination if charge else li.geste.source
        ligne = tout.setdefault((li.geste.installation_id, li.produit_id, lieu.pk), {
            'produit': li.produit, 'emplacement': lieu, 'charge': 0, 'rendu': 0, 'pose': 0})
        ligne['charge' if charge else 'rendu'] += li.quantite
    tout = {cle: ligne for cle, ligne in tout.items() if ligne['charge']}
    articles = {}
    for chantier, produit, _lieu in tout:
        articles.setdefault(chantier, set()).add(produit)
    dites = _sorties_dites(company, articles)
    consommees = _deja_sorties_en_lot([par_id[pk] for pk in articles], articles)
    ailleurs = {}
    for (chantier, produit, _lieu), quantite in dites.items():
        ailleurs[(chantier, produit)] = ailleurs.get((chantier, produit), 0) - quantite
    for chantier, par_produit in consommees.items():
        for produit, quantite in par_produit.items():
            ailleurs[(chantier, produit)] = ailleurs.get((chantier, produit), 0) + quantite
    for _le, chantier, produit, lieu, quantite in vidages(company, [par_id[pk] for pk in articles]):
        dites[(chantier, produit, lieu)] = dites.get((chantier, produit, lieu), 0) + quantite
        ailleurs[(chantier, produit)] = 0
    rendus = {pk: [] for pk in par_id}
    for (chantier, produit, lieu), ligne in tout.items():
        ligne['pose'] = dites.get((chantier, produit, lieu), 0)
        reste = max(ligne['charge'] - ligne['rendu'] - ligne['pose'], 0)
        sans_lieu = min(reste, max(ailleurs.get((chantier, produit), 0), 0))
        ailleurs[(chantier, produit)] = ailleurs.get((chantier, produit), 0) - sans_lieu
        ligne['pose'] += sans_lieu
        ligne['sans_lieu'] = sans_lieu
        ligne['a_rendre'] = reste - sans_lieu
        rendus[chantier].append(ligne)
    return rendus


def _sorties_dites(company, articles):
    """``{(chantier, article, lieu): quantité}`` des sorties faites au nom d'un chantier."""
    from django.db.models import Sum

    from .models import ContexteMouvement, MouvementStock
    sorties = ContexteMouvement.objects.filter(
        company=company, installation__in=articles, mouvement__type_mouvement=MouvementStock.TypeMouvement.SORTIE,
        annulation_de__isnull=True, mouvement__contexte_annulation__isnull=True)
    return {(chantier, produit, lieu): quantite for chantier, produit, lieu, quantite in sorties.values_list(
        'installation_id', 'mouvement__produit_id', 'emplacement_id').annotate(Sum('mouvement__quantite'))}


def a_rendre_du_lieu(company, installation, emplacement):
    """``{produit_id: ligne de bilan}`` de CE chantier dans CETTE camionnette."""
    return {ligne['produit'].pk: ligne for ligne in bilans(company, [installation])[installation.pk]
            if ligne['emplacement'].pk == emplacement.pk}


def chantiers_a_rendre(company, chantiers):
    """``[(chantier, lignes)]`` où la pose est commencée et où il reste à
    rendre, le plus ancien d'abord. ``chantiers`` : ceux que le compte peut lire."""
    from apps.installations.selectors_lot import dates_de_pose_chantiers, statuts_avant_pose

    from .models import GesteStock
    charges = GesteStock.objects.filter(
        company=company, type=GesteStock.Type.CHARGEMENT, annule_par__isnull=True, installation__isnull=False)
    ouverts = [i for i in chantiers.filter(
        pk__in=charges.values('installation_id'), annule=False,
    ).exclude(statut__in=statuts_avant_pose()).select_related('client').order_by('pk')
        if i.canonical_statut(i.statut) != i.Statut.CLOTURE]
    if not ouverts:
        return []
    par_chantier, dates = bilans(company, ouverts), dates_de_pose_chantiers(ouverts)
    restants = [i for i in ouverts if any(ligne['a_rendre'] for ligne in par_chantier[i.pk])]
    restants.sort(key=lambda i: (dates.get(i.pk) is None, dates.get(i.pk) or 0, i.pk))
    return [(i, par_chantier[i.pk]) for i in restants]
