"""Les propositions de commande : arrondi au conditionnement, « Pas cette fois ».

Le manque reste calculé par ``services.quantite_suggeree_nette`` ; ce module ne
fait que l'arrondir au conditionnement d'achat, dire cet arrondi, et retenir
les propositions écartées.
"""
from decimal import ROUND_CEILING, Decimal

from django.db import transaction
from django.db.models import Exists, F, OuterRef, Prefetch, Q
from django.utils import timezone
from rest_framework.exceptions import NotFound

from .erreurs_achats import ConflitEtat


def _en_nombre(valeur):
    return int(valeur) if valeur == int(valeur) else float(valeur)


def _conditionnement(company, produit, manque):
    """``(conditionnement, nombre, quantité)`` qui couvre ``manque`` avec le
    moins de surplus, puis le moins de colis ; ``None`` sans conditionnement de
    plus d'une unité. ``all()`` profite du ``prefetch_related`` des listes."""
    choix = []
    for c in produit.conditionnements.all():
        if c.company_id != company.id or c.facteur <= 1:
            continue
        nombre = (Decimal(manque) / c.facteur).to_integral_value(rounding=ROUND_CEILING)
        quantite = int((nombre * c.facteur).to_integral_value(rounding=ROUND_CEILING))
        choix.append((quantite, int(nombre), c.facteur, c.pk, c))
    if not choix:
        return None
    quantite, nombre, _facteur, _pk, cond = min(choix)
    return cond, nombre, quantite


def prefetches_de_proposition():
    """Ce que les propositions lisent par article, en un nombre fixe de
    requêtes : les tarifs commandables (le moins cher d'abord, comme
    ``services.cheapest_prix_fournisseur``) et les conditionnements."""
    from .models import PrixFournisseur
    from .selectors_fournisseur import tarif_proposable

    tarifs = (PrixFournisseur.objects.filter(tarif_proposable()).exclude(fournisseur__statut__in=_bloques())
              .select_related('fournisseur').order_by('prix_achat'))
    return Prefetch('prix_fournisseurs', queryset=tarifs, to_attr='tarifs_proposables'), 'conditionnements'


def _bloques():
    """Les états d'un fournisseur à qui on ne commande pas (XPUR4)."""
    from .models import Fournisseur
    return Fournisseur.Statut.BLOQUE_COMMANDES, Fournisseur.Statut.BLOQUE_TOTAL


def tarif_et_fournisseur(produit):
    """``(tarif, fournisseur)`` d'une proposition : le tarif commandable le moins
    cher ; à défaut, le fournisseur habituel SANS tarif (ni archivé ni bloqué)."""
    tarif = next(iter(produit.tarifs_proposables), None)
    if tarif is not None:
        return tarif, tarif.fournisseur
    habituel = produit.fournisseur
    if (habituel is None or habituel.company_id != produit.company_id
            or habituel.is_archived or habituel.statut in _bloques()):
        return None, None
    return None, habituel


def prix_de_ligne_proposee(produit, fournisseur, quantite, besoin):
    """Le prix d'une ligne générée. Chez l'habituel sans tarif : aucun (« prix à
    renseigner »), jamais le prix du catalogue ; sinon ``prix_bcf_en_vigueur``."""
    from .services import prix_bcf_en_vigueur
    if besoin['prix_achat'] is None and besoin['fournisseur_id'] == fournisseur.pk:
        return None
    return prix_bcf_en_vigueur(produit, fournisseur, quantite)  # AAPV16


def arrondir(company, produit, manque, *, expliquer=False):
    """La quantité à commander pour combler ``manque``. Avec ``expliquer`` :
    ``(quantité, {'arrondi': phrase ou None, 'conditionnement': … ou None})``."""
    choisi = _conditionnement(company, produit, manque) if manque > 0 else None
    quantite, dit = manque, {'arrondi': None, 'conditionnement': None}
    if choisi is not None:
        cond, nombre, quantite = choisi
        contenance = _en_nombre(cond.facteur)
        dit['conditionnement'] = {'nom': cond.nom, 'contenance': contenance, 'nombre': nombre}
        if quantite != manque:
            unite = produit.unite_stock or ''
            unite = '' if unite in ('', 'unité') else f' {unite}'
            mot = (cond.nom.split() or ['lot'])[0].lower()
            dit['arrondi'] = (f'il manque {manque}{unite}, vendu par {mot} de '
                              f'{contenance}{unite}')
    return (quantite, dit) if expliquer else quantite


def _baissees_au_magasin():
    """Vrai pour un écart que le magasin a fait baisser depuis : mouvement qui
    retire, ou mise de côté. Lu avec les lignes, sans requête de plus."""
    from .models import MouvementStock
    from .models_wms import BlocageQualite

    depuis = {'company_id': OuterRef('company_id'), 'produit_id': OuterRef('produit_id')}
    retraits = MouvementStock.objects.filter(
        Q(type_mouvement=MouvementStock.TypeMouvement.SORTIE) | Q(quantite_apres__lt=F('quantite_avant')),
        date__gt=OuterRef('ecartee_le'), **depuis)
    cotes = BlocageQualite.objects.filter(created_at__gt=OuterRef('ecartee_le'), **depuis)
    return Exists(retraits) | Exists(cotes)


def _encore_ecartees(company, disponibles):
    """``{produit_id: PropositionEcartee}`` encore valables. La première baisse
    écrite depuis l'écart le consomme pour de bon : ce qui remonte ensuite ne le
    ranime pas. Un article repassé au-dessus du besoin n'y revient que par une
    telle baisse. Rien n'est écrit à la lecture."""
    from apps.installations.selectors_promesses import produits_promis_depuis

    from .models import PropositionEcartee

    lignes = list(PropositionEcartee.objects.filter(
        company=company, produit_id__in=list(disponibles),
    ).annotate(baissee=_baissees_au_magasin()).select_related('produit'))
    if not lignes:
        return {}
    promis = produits_promis_depuis(company, {li.produit_id: li.ecartee_le for li in lignes})
    return {li.produit_id: li for li in lignes
            if not li.baissee and li.produit_id not in promis
            and disponibles[li.produit_id] >= li.disponible}


def sans_les_ecartees(company, propositions):
    """Les propositions moins celles écartées « pas cette fois »."""
    ecartees = _encore_ecartees(
        company, {p['produit_id']: p['disponible'] for p in propositions})
    return [p for p in propositions if p['produit_id'] not in ecartees]


def _ecart_servi(ligne):
    produit = ligne.produit
    return {'produit_id': produit.pk, 'nom': produit.nom, 'sku': produit.sku,
            'unite': produit.unite_stock or 'u', 'quantite': ligne.quantite,
            'disponible': ligne.disponible, 'ecartee_le': ligne.ecartee_le.isoformat()}


def _au_besoin(company, produit, mots, index):
    """L'article est-il encore à commander ? Même test que les propositions
    (l'arrondi ne change pas le signe du manque)."""
    from .services import seuil_effectif_produit

    seuil, cible = seuil_effectif_produit(company, produit, index=index)
    if mots.sans_seuil or mots.disponible > (seuil or 0):
        return False
    return (cible or (seuil or 0) * 2) - mots.disponible - mots.deja_commande > 0


def ecartees(company, lire=None, index=None):
    """Les lignes écartées toujours en cours et toujours dans le besoin."""
    from .models import PropositionEcartee
    from .quantites import lecteur_en_lot
    from .services import profils_saisonniers_index

    lignes = PropositionEcartee.objects.filter(
        company=company, produit__is_archived=False).select_related('produit')
    lire = lire or lecteur_en_lot(company)
    mots = {li.produit_id: lire(li.produit) for li in lignes}
    valables = _encore_ecartees(company, {pk: m.disponible for pk, m in mots.items()})
    index = profils_saisonniers_index(company) if index is None else index
    return [_ecart_servi(li) for li in sorted(
        valables.values(), key=lambda li: (li.produit.nom, li.produit_id))
        if _au_besoin(company, li.produit, mots[li.produit_id], index)]


def defaire(*, company, produit_id):
    """Retire le « pas cette fois » d'un article : la proposition revient."""
    from .models import PropositionEcartee

    supprimees, _ = PropositionEcartee.objects.filter(company=company, produit_id=produit_id).delete()
    if not supprimees:
        raise NotFound('Rien à défaire pour cet article.')


@transaction.atomic
def ecarter(*, company, user, produit_id):
    """« Pas cette fois » : écarte la proposition en cours d'un article."""
    from .models import Produit, PropositionEcartee
    from .services import produits_a_reapprovisionner

    if not Produit.objects.select_for_update().filter(company=company, pk=produit_id).exists():
        raise NotFound('Article introuvable.')
    proposee = next((p for p in produits_a_reapprovisionner(company)
                     if p['produit_id'] == produit_id), None)
    if proposee is None:
        raise ConflitEtat('Aucune proposition en cours pour cet article : rien à écarter.')
    ligne, _ = PropositionEcartee.objects.update_or_create(
        company=company, produit_id=produit_id,
        defaults={'disponible': proposee['disponible'], 'quantite': proposee['quantite_suggeree'],
                  'ecartee_le': timezone.now(), 'ecartee_par': user})
    return _ecart_servi(ligne)
