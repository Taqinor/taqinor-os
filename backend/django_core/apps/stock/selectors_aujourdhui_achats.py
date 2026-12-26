"""« Aujourd'hui » : commandes, réapprovisionnement, demandes (L5 Stock).

Lecture seule. Aucun prix ne sort de ce module.
"""
from apps.installations.materiel_chantiers import _demandes_en_attente
from core.dates import aujourd_hui_local

from .selectors_aujourdhui_terrain import equipes_de_pose
from .selectors_journal import chantiers_de_la_societe, chantiers_servis

PLAFOND_COMMANDES = 20


def en_route_et_brouillon(company, produit_ids):
    """PROVISOIRE, à remplacer par ``quantites.py`` : ``({produit: en route},
    {produit: en brouillon})``, restes des commandes envoyées et en brouillon."""
    from .models import BonCommandeFournisseur as Bon, LigneBonCommandeFournisseur
    route, brouillon = {}, {}
    for pid, statut, voulu, recu in LigneBonCommandeFournisseur.objects.filter(
            bon_commande__company=company, produit_id__in=produit_ids,
            bon_commande__statut__in=(Bon.Statut.ENVOYE, Bon.Statut.BROUILLON),
    ).values_list('produit_id', 'bon_commande__statut', 'quantite', 'quantite_recue'):
        cible = route if statut == Bon.Statut.ENVOYE else brouillon
        cible[pid] = cible.get(pid, 0) + max(voulu - recu, 0)
    return route, brouillon


def _commandes_envoyees(company):
    from .models import BonCommandeFournisseur as Bon
    return (Bon.objects.filter(company=company, statut=Bon.Statut.ENVOYE)
            .select_related('fournisseur').prefetch_related('lignes__produit', 'receptions'))


def _articles_attendus(bon):
    return [{'produit_id': li.produit_id, 'nom': li.produit.nom,
             'reste': li.quantite - li.quantite_recue, 'unite': li.produit.unite_stock or 'u'}
            for li in bon.lignes.all() if li.produit_id and li.quantite > li.quantite_recue]


def _date_attendue(bon):
    return bon.date_confirmee_fournisseur or bon.date_livraison_prevue


def en_retard(company):
    """Commandes envoyées en retard (règle ``services.bcf_en_retard``)."""
    from .services import bcf_en_retard
    jour = aujourd_hui_local()
    bons = [b for b in _commandes_envoyees(company) if bcf_en_retard(b, a_la_date=jour)]
    bons.sort(key=lambda b: (_date_attendue(b), b.pk))
    return [{'bon_commande_id': b.pk, 'reference': b.reference, 'fournisseur': b.fournisseur.nom,
             'jours_de_retard': (jour - _date_attendue(b)).days,
             'date_prevue': _date_attendue(b).isoformat(), 'relances': b.nb_relances,
             'articles': _articles_attendus(b)} for b in bons]


def livraisons(company):
    """Commandes envoyées encore attendues, pas en retard, la plus proche d'abord."""
    jour = aujourd_hui_local()
    bons = [b for b in _commandes_envoyees(company)
            if (_date_attendue(b) is None or _date_attendue(b) >= jour) and not b.est_entierement_recu]
    bons.sort(key=lambda b: (_date_attendue(b) is None, _date_attendue(b) or jour, b.pk))
    servis = []
    for b in bons[:PLAFOND_COMMANDES]:
        commencee = next((r for r in b.receptions.all() if r.statut == 'brouillon'), None)
        date = _date_attendue(b)
        servis.append({
            'bon_commande_id': b.pk, 'reference': b.reference, 'fournisseur': b.fournisseur.nom,
            'date_prevue': date.isoformat() if date else None,
            'confirmee': bool(b.date_confirmee_fournisseur), 'articles': _articles_attendus(b),
            'reception_commencee': ({'id': commencee.pk, 'reference': commencee.reference}
                                    if commencee else None)})
    return servis


def _regle(company, produit):
    """``(seuil, phrase de la quantité visée)`` réellement appliqués."""
    from .services import seuil_effectif_produit
    seuil, cible = seuil_effectif_produit(company, produit)
    if not cible:
        return seuil, f'On vise {(seuil or 0) * 2} : deux fois le seuil.'
    origine = ('la quantité visée réglée sur sa fiche' if cible == produit.quantite_reappro_cible
               else 'la quantité visée réglée pour la saison')
    return seuil, f'On vise {cible} : {origine}.'


def _article_a_commander(company, produit, proposition, mots, route, brouillon):
    seuil, regle = _regle(company, produit)
    en_route = route.get(produit.pk, 0)
    return {
        'produit_id': produit.pk, 'nom': produit.nom, 'sku': produit.sku,
        'unite': produit.unite_stock or 'u', 'en_stock': mots.en_stock, 'promis': mots.promis,
        'mis_de_cote': mots.mis_de_cote, 'disponible': mots.disponible, 'seuil': seuil,
        'en_route': en_route, 'en_brouillon': brouillon.get(produit.pk, 0),
        'quantite': proposition['quantite_suggeree'],
        'raison': f'{mots.disponible} disponible, seuil {seuil}, {en_route} en route',
        'etat': 'a_commander', 'regle_quantite': regle}


def _delais(groupes):
    """``{fournisseur_id: délai en jours | None}`` : le plus long délai connu
    des articles proposés (règle de ``compute_date_livraison_prevue``)."""
    from django.db.models import Max, Q

    from .models import PrixFournisseur
    filtre = Q(pk__in=())
    for fournisseur_id, articles in groupes.items():
        filtre |= Q(fournisseur_id=fournisseur_id, produit_id__in=[a['produit_id'] for a in articles])
    return dict(PrixFournisseur.objects.filter(filtre).values('fournisseur_id')
                .annotate(delai=Max('delai_livraison_jours')).values_list('fournisseur_id', 'delai'))


def _bas_mais_en_route(company, proposes):
    """Articles sous le seuil que ce qui est en route suffit à couvrir."""
    from .models import BonCommandeFournisseur as Bon, Produit
    from .quantites import quantites_en_lot
    produits = list(Produit.objects.filter(
        company=company, is_archived=False,
        lignes_bon_commande_fournisseur__bon_commande__company=company,
        lignes_bon_commande_fournisseur__bon_commande__statut=Bon.Statut.ENVOYE)
        .exclude(pk__in=proposes).distinct().order_by('nom', 'pk'))
    route, _brouillon = en_route_et_brouillon(company, [p.pk for p in produits])
    mots = quantites_en_lot(company, produits)
    servis = []
    for p in produits:
        seuil, _regle_dite = _regle(company, p)
        if route.get(p.pk) and seuil and mots[p.pk].disponible <= seuil:
            servis.append({'produit_id': p.pk, 'nom': p.nom})
    return servis


def a_commander(company):
    """Les propositions de ``services.produits_a_reapprovisionner``, sans prix."""
    from .models import Produit
    from .quantites import quantites_en_lot
    from .services import produits_a_reapprovisionner
    propositions = [p for p in produits_a_reapprovisionner(company) if p['action'] == 'acheter']
    ids = [p['produit_id'] for p in propositions]
    produits = Produit.objects.filter(company=company, pk__in=ids).in_bulk()
    mots = quantites_en_lot(company, produits.values())
    route, brouillon = en_route_et_brouillon(company, ids)
    groupes, noms, sans = {}, {}, []
    for p in propositions:
        pk = p['produit_id']
        article = _article_a_commander(company, produits[pk], p, mots[pk], route, brouillon)
        if p['fournisseur_id'] is None:
            sans.append(article)
            continue
        noms[p['fournisseur_id']] = p['fournisseur_nom']
        groupes.setdefault(p['fournisseur_id'], []).append(article)
    delais = _delais(groupes)
    return {
        'total': len(propositions),
        'fournisseurs': [{'fournisseur_id': f, 'nom': noms[f], 'articles': articles,
                          'delai_jours': delais.get(f)}
                         for f, articles in sorted(groupes.items(), key=lambda g: (noms[g[0]], g[0]))],
        'sans_fournisseur': sans,
        'bas_mais_en_route': _bas_mais_en_route(company, ids)}


def _ids_proposes(section):
    groupes = [f['articles'] for f in section['fournisseurs']] + [section['sans_fournisseur']]
    return {a['produit_id'] for articles in groupes for a in articles}


def demandes(company, propositions):
    """Les demandes d'achat en attente des chantiers. ``propositions`` : la
    section « à commander » servie, ou ``None`` si elle ne l'est pas."""
    chantiers = chantiers_de_la_societe(company)
    lues = _demandes_en_attente(company, chantiers.values('pk'))
    concernes = list(chantiers.filter(pk__in=lues).select_related('client'))
    blocs, equipes = chantiers_servis(concernes), equipes_de_pose(concernes)
    proposes = _ids_proposes(propositions) if propositions is not None else None
    servis = []
    for pk, demandes_du_chantier in lues.items():
        for d in demandes_du_chantier:
            ids = {li['produit_id'] for li in d['lignes'] if li['produit_id']}
            servis.append({
                'id': d['id'], 'installation_id': pk, 'chantier': blocs[pk]['nom'],
                'equipe': equipes[pk],
                'articles': [{'produit_id': li['produit_id'], 'nom': li['designation'],
                              'quantite': li['quantite'], 'unite': li['unite']} for li in d['lignes']],
                'deja_compris': ids <= proposes if ids and proposes is not None else None})
    return sorted(servis, key=lambda d: -d['id'])
