"""La liste de chargement d'un chantier (forme : ``contract_samples/a_charger.json``).

Le besoin vient du module Chantiers (``approvisionnements`` : ni nomenclature ni
manque recalculés, jamais une prestation). Aucun stock ne bouge ici, aucun prix.
"""
from django.db.models import Q

from apps.installations.approvisionnement_lot import approvisionnements
from apps.installations.date_de_pose import date_retenue, equipe_de_pose, poses_retenues
from apps.installations.nom_client import nom_personne
from apps.installations.prochaine_action import preparations_chantiers

from .bilan_chantier import reste_charge
from .lieux import lieu_servi
from .models import EmplacementStock
from .models_gestes import GesteStock, PreparationChargement
from .profil_article import noms_courts
from .selectors import produits_qs
from .services import stock_breakdown_map


def effacer_preparations(installation, produit_ids):
    """Efface les marques « prêt » des articles qui viennent d'être chargés."""
    PreparationChargement.objects.filter(
        company=installation.company, installation=installation,
        produit_id__in=list(produit_ids)).delete()


def _besoins(company, installation, user):
    preparations = preparations_chantiers([installation], user)
    lignes = approvisionnements(company, [installation], preparations)[installation.pk]['lignes']
    return [b for b in lignes if b['produit_id']]


def _deja_charge(company, installation):
    total = {}
    for (produit_id, _lieu), quantite in reste_charge(company, installation).items():
        total[produit_id] = total.get(produit_id, 0) + quantite
    return total


def _au_depot(company):
    """Quantité de chaque article au dépôt principal (la règle de
    ``lieux.quantite_du_lieu``, lue en une fois pour toute la liste)."""
    return {produit_id: sum(s['quantite'] for s in soldes if s['is_principal'])
            for produit_id, soldes in stock_breakdown_map(company).items()}


def _series_reservees(company, installation):
    numeros = {}
    for produit_id, numero in (installation.series_entrepot
                               .filter(company=company, statut='reserve')
                               .order_by('numero_serie')
                               .values_list('produit_id', 'numero_serie')):
        numeros.setdefault(produit_id, []).append(numero)
    return numeros


def _lignes(company, installation, user, marques):
    besoins = _besoins(company, installation, user)
    charges, depot = _deja_charge(company, installation), _au_depot(company)
    series = _series_reservees(company, installation)
    produits = produits_qs(company).in_bulk([b['produit_id'] for b in besoins])
    courts = noms_courts(company, produits)
    lignes = []
    for besoin in besoins:
        pid = besoin['produit_id']
        deja = charges.get(pid, 0)
        quantite = max(0, besoin['requis'] - besoin['deja_sorti'] - deja)
        produit = produits.get(pid)
        if produit is None or not (quantite or deja):
            continue
        au_depot = depot.get(pid, 0)
        marque = marques.get(pid)
        lignes.append({
            'produit_id': pid, 'nom': produit.nom, 'nom_court': courts[pid],
            'sku': produit.sku or '',
            'unite': produit.unite_stock or 'u', 'besoin': besoin['requis'],
            'deja_charge': deja, 'quantite': quantite, 'au_depot': au_depot,
            'reste_au_depot_apres': max(0, au_depot - quantite),
            'manque': max(0, quantite - au_depot),
            'pret': marque is not None,
            'pret_par': nom_personne(marque.par) if marque else None,
            'numeros_serie': series.get(pid, [])})
    return lignes


def _camionnette(company, pose):
    """Celle de la pose retenue, sinon celle de son équipe, sinon aucune."""
    if pose is None:
        return None
    if pose.camionnette_id:
        return lieu_servi(pose.camionnette)
    if not pose.equipe_ref_id:
        return None
    return lieu_servi(EmplacementStock.objects.filter(
        company=company, archived=False, profil__equipe_id=pose.equipe_ref_id,
    ).select_related('profil').order_by('pk').first())


def _commence_par(company, installation, marques):
    """Auteur de la première marque « prêt » ou du premier chargement."""
    premiers = [(m.created_at, m.par) for m in list(marques.values())[:1]]
    chargement = GesteStock.objects.filter(
        Q(annule_par__isnull=True), company=company, installation=installation,
        type=GesteStock.Type.CHARGEMENT,
    ).select_related('created_by').order_by('created_at', 'id').first()
    if chargement is not None:
        premiers.append((chargement.created_at, chargement.created_by))
    if not premiers:
        return None
    return nom_personne(min(premiers, key=lambda p: p[0])[1])


def _entete(installation, pose):
    client = installation.client
    nom = ' '.join(p for p in (client.prenom, client.nom) if p) if client is not None else ''
    jour = date_retenue(installation, pose)
    return {'id': installation.pk, 'reference': installation.reference,
            'nom': nom or installation.reference,
            'ville': (installation.site_ville or '').strip() or None,
            'date_pose': jour.isoformat() if jour else None}


def liste_a_charger(company, installation, user):
    """La liste entière d'un chantier déjà borné à ``company``."""
    pose = poses_retenues([installation]).get(installation.pk)
    marques = {m.produit_id: m for m in PreparationChargement.objects.filter(
        company=company, installation=installation).select_related('par').order_by('created_at', 'id')}
    lignes = _lignes(company, installation, user, marques)
    return {
        'installation': _entete(installation, pose),
        'equipe': equipe_de_pose(pose) if pose else None,
        'camionnette': _camionnette(company, pose),
        'commence_par': _commence_par(company, installation, marques),
        'articles_total': len(lignes),
        'articles_prets': sum(1 for li in lignes if li['pret']),
        'charge': (not any(li['quantite'] for li in lignes)
                   and any(li['deja_charge'] for li in lignes)),
        'lignes': lignes,
    }
