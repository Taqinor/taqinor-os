"""Les lieux du stock : ce qu'ils sont et ce qu'ils contiennent (L5 Stock, D8).

Le dépôt principal n'a pas de quantité enregistrée : elle se déduit du total
(``services.stock_breakdown``), seule arithmétique de lieu du module.
"""


def est_camionnette(emplacement):
    """Le profil du lieu tranche ; sans profil, un lieu secondaire dont le nom
    commence par « Camionnette »."""
    if emplacement is None or emplacement.is_principal:
        return False
    profil = getattr(emplacement, 'profil', None)
    if profil is not None:
        return profil.est_camionnette
    return (emplacement.nom or '').strip().lower().startswith('camionnette')


def soldes_par_lieu(produit):
    """``{emplacement_id: quantité}`` de l'article, lieux non archivés."""
    from .services import stock_breakdown
    return {ligne['emplacement_id']: ligne['quantite']
            for ligne in stock_breakdown(produit) if ligne['emplacement_id'] is not None}


def quantite_du_lieu(produit, emplacement_id):
    """Ce que CE lieu contient de l'article (0 si rien)."""
    return soldes_par_lieu(produit).get(emplacement_id, 0)


def quantite_au_comptage(produit, emplacement_id):
    """Le théorique d'un comptage. Au dépôt principal, la quantité DÉDUITE sans
    la borne à 0 de l'affichage : après un dépassement confirmé elle est
    négative, et l'écart reste juste."""
    from .models import EmplacementStock, StockEmplacement
    from .services import quantite_en_transit
    company = produit.company
    if not EmplacementStock.objects.filter(pk=emplacement_id, company=company, is_principal=True).exists():
        return quantite_du_lieu(produit, emplacement_id)
    ailleurs = sum(StockEmplacement.objects.filter(
        company=company, produit=produit, emplacement__is_principal=False, emplacement__archived=False,
    ).values_list('quantite', flat=True))
    return produit.quantite_stock - ailleurs - quantite_en_transit(company, produit)


def lieu_servi(emplacement):
    """``{id, nom, est_camionnette}`` : la forme d'un lieu dans les réponses."""
    if emplacement is None:
        return None
    return {'id': emplacement.pk, 'nom': emplacement.nom, 'est_camionnette': est_camionnette(emplacement)}


def ecart_au_lieu(produit, emplacement, ecart):
    """Porte l'écart sur la quantité enregistrée d'un lieu secondaire, qui ne
    passe jamais sous 0, et rend l'écart réellement applicable au total. Au
    dépôt principal rien n'est enregistré (il se déduit). Article verrouillé par
    l'appelant, dans sa transaction."""
    from .models import StockEmplacement
    if emplacement is None or emplacement.is_principal:
        return ecart
    solde, _cree = StockEmplacement.objects.select_for_update().get_or_create(
        company=produit.company, produit=produit, emplacement=emplacement,
        defaults={'quantite': 0})
    avant = solde.quantite
    solde.quantite = max(avant + ecart, 0)
    solde.save(update_fields=['quantite'])
    return solde.quantite - avant


def tracer_le_lieu(mouvement, emplacement):
    """Note sur le mouvement son lieu et les soldes par lieu juste après."""
    from .models import ContexteMouvement
    from .services import stock_breakdown
    soldes = [{'emplacement_id': ligne['emplacement_id'], 'nom': ligne['emplacement_nom'],
               'quantite': ligne['quantite']}
              for ligne in stock_breakdown(mouvement.produit) if ligne['emplacement_id'] is not None]
    ContexteMouvement.objects.create(
        company=mouvement.company, mouvement=mouvement, emplacement=emplacement, soldes=soldes)


def camionnettes_des_equipes(company, equipes):
    """Ids des lieux (hors dépôt principal et archivés) rattachés à l'une de ces équipes."""
    from .models import ProfilLieu
    return set(ProfilLieu.objects.filter(
        company=company, equipe__in=equipes, emplacement__is_principal=False,
        emplacement__archived=False,
    ).values_list('emplacement_id', flat=True))


def camionnette_de_la_pose(company, pose):
    """LA camionnette d'une pose : celle dite sur l'intervention, sinon celle de
    son équipe, sinon celle de l'équipe du technicien. ``None`` sans pose, sans
    camionnette, ou quand deux sont possibles."""
    return camionnette_et_raison(company, pose)[0]


def camionnette_et_raison(company, pose):
    """``(camionnette, None)``, ou ``(None, 'aucune' | 'plusieurs')``."""
    from apps.installations.selectors_portee import equipes_du_compte
    from .models import EmplacementStock
    if pose is None:
        return None, 'aucune'
    if pose.camionnette_id:
        return pose.camionnette, None
    ids = set()
    if pose.equipe_ref_id:
        ids = camionnettes_des_equipes(company, [pose.equipe_ref_id])
    if not ids and pose.technicien_id:
        ids = camionnettes_des_equipes(company, equipes_du_compte(pose.technicien))
    if len(ids) != 1:
        return None, 'plusieurs' if ids else 'aucune'
    return EmplacementStock.objects.select_related('profil').get(company=company, pk=ids.pop()), None


def lieux_ouverts(company):
    """Les lieux non archivés de la société, profil et équipe chargés."""
    from .models import EmplacementStock
    from .services import ensure_emplacements
    ensure_emplacements(company)
    return (EmplacementStock.objects.filter(company=company, archived=False)
            .select_related('profil__equipe').order_by('-is_principal', 'ordre', 'nom'))


def articles_par_lieu(company):
    """``{emplacement_id: nombre d'articles présents}``, en une passe."""
    from .services import stock_breakdown_map
    compte = {}
    for lignes in stock_breakdown_map(company).values():
        for ligne in lignes:
            if ligne['emplacement_id'] is not None and ligne['quantite'] > 0:
                compte[ligne['emplacement_id']] = compte.get(ligne['emplacement_id'], 0) + 1
    return compte


def verrouiller_lieu(company, emplacement_id):
    """Le lieu sous verrou, dans la transaction de l'appelant."""
    from .models import EmplacementStock
    return EmplacementStock.objects.select_for_update().get(company=company, pk=emplacement_id)


def articles_a_compter(company, emplacement):
    """``{produit_id: (nom, quantité du lieu)}`` de ce qu'on compte ici : au
    dépôt principal, tout article non archivé, zéro compris ; ailleurs, les
    articles présents. Jamais une prestation, quel que soit son stock."""
    from .models import Produit
    from .selectors_prestation import sans_prestations
    from .services import stock_breakdown_map
    quantites = {pid: ligne['quantite']
                 for pid, lignes in stock_breakdown_map(company).items()
                 for ligne in lignes if ligne['emplacement_id'] == emplacement.pk}
    produits = Produit.objects.filter(company=company)
    if emplacement.is_principal:
        candidats = produits.filter(is_archived=False)
    else:
        candidats = produits.filter(pk__in=[pid for pid, quantite in quantites.items() if quantite > 0])
    retenus = sans_prestations({p.pk: p for p in candidats.select_related('categorie')}, None)
    return {pk: (p.nom, quantites.get(pk, 0)) for pk, p in retenus.items()}


def regler_lieu(emplacement, **champs):
    """Écrit le profil du lieu (``est_camionnette``, ``equipe``) ; le dépôt
    principal n'est jamais une camionnette (409)."""
    from core.conflit_etat import ConflitEtat

    from .models import ProfilLieu
    if emplacement.is_principal and (champs.get('est_camionnette') or champs.get('equipe')):
        raise ConflitEtat('Le dépôt principal n’est jamais une camionnette.')
    profil, _cree = ProfilLieu.objects.get_or_create(
        emplacement=emplacement, defaults={
            'company': emplacement.company, 'est_camionnette': est_camionnette(emplacement)})
    for champ, valeur in champs.items():
        setattr(profil, champ, valeur)
    if champs:
        profil.save(update_fields=list(champs))
    emplacement.profil = profil
    return emplacement
