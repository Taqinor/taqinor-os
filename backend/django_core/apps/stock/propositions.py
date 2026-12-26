"""Les propositions de commande : arrondi au conditionnement, « Pas cette fois ».

Le manque reste calculé par ``services.quantite_suggeree_nette`` ; ce module ne
fait que l'arrondir au conditionnement d'achat, dire cet arrondi, et retenir
les propositions écartées.
"""
from decimal import ROUND_CEILING, Decimal

from django.db import transaction
from django.db.models import F, Prefetch
from django.utils import timezone
from rest_framework.exceptions import NotFound

from .erreurs_achats import ConflitEtat


def _en_nombre(valeur):
    return int(valeur) if valeur == int(valeur) else float(valeur)


def _conditionnement(company, produit):
    """Le plus petit conditionnement de plus d'une unité : celui qui commande
    le moins en trop. ``all()`` profite du ``prefetch_related`` des listes."""
    choix = [c for c in produit.conditionnements.all()
             if c.company_id == company.id and c.facteur > 1]
    return min(choix, key=lambda c: (c.facteur, c.pk), default=None)


def prefetches_de_proposition():
    """Ce que les propositions lisent par article, en un nombre fixe de
    requêtes : les tarifs commandables (le moins cher d'abord, comme
    ``services.cheapest_prix_fournisseur``) et les conditionnements."""
    from .models import PrixFournisseur
    from .selectors_fournisseur import tarif_proposable

    tarifs = (PrixFournisseur.objects.filter(tarif_proposable())
              .select_related('fournisseur').order_by('prix_achat'))
    return Prefetch('prix_fournisseurs', queryset=tarifs, to_attr='tarifs_proposables'), 'conditionnements'


def arrondir(company, produit, manque, *, expliquer=False):
    """La quantité à commander pour combler ``manque``. Avec ``expliquer`` :
    ``(quantité, {'arrondi': phrase ou None, 'conditionnement': … ou None})``."""
    cond = _conditionnement(company, produit) if manque > 0 else None
    quantite, dit = manque, {'arrondi': None, 'conditionnement': None}
    if cond is not None:
        nombre = (Decimal(manque) / cond.facteur).to_integral_value(rounding=ROUND_CEILING)
        quantite = int((nombre * cond.facteur).to_integral_value(rounding=ROUND_CEILING))
        contenance = _en_nombre(cond.facteur)
        dit['conditionnement'] = {'nom': cond.nom, 'contenance': contenance, 'nombre': int(nombre)}
        if quantite != manque:
            unite = produit.unite_stock or ''
            unite = '' if unite in ('', 'unité') else f' {unite}'
            mot = (cond.nom.split() or ['lot'])[0].lower()
            dit['arrondi'] = (f'il manque {manque}{unite}, vendu par {mot} de '
                              f'{contenance}{unite}')
    return (quantite, dit) if expliquer else quantite


def _encore_ecartees(company, disponibles):
    """``{produit_id: PropositionEcartee}`` encore valables. La proposition
    revient à la prochaine baisse : un disponible passé sous celui du jour de
    l'écart, ou une sortie de stock écrite depuis."""
    from .models import MouvementStock, PropositionEcartee

    lignes = list(PropositionEcartee.objects.filter(
        company=company, produit_id__in=list(disponibles)).select_related('produit'))
    if not lignes:
        return {}
    sortis = set(MouvementStock.objects.filter(
        company=company, produit_id__in=[li.produit_id for li in lignes],
        type_mouvement=MouvementStock.TypeMouvement.SORTIE,
        date__gt=F('produit__proposition_ecartee__ecartee_le'),
    ).values_list('produit_id', flat=True))
    return {li.produit_id: li for li in lignes
            if li.produit_id not in sortis and disponibles[li.produit_id] >= li.disponible}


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


def ecartees(company, lire=None):
    """Les lignes écartées toujours en cours, avec leur date."""
    from .models import PropositionEcartee
    from .quantites import lecteur_en_lot

    lignes = PropositionEcartee.objects.filter(
        company=company, produit__is_archived=False).select_related('produit')
    lire = lire or lecteur_en_lot(company)
    mots = {li.produit_id: lire(li.produit) for li in lignes}
    valables = _encore_ecartees(company, {pk: m.disponible for pk, m in mots.items()})
    return [_ecart_servi(li) for li in sorted(
        valables.values(), key=lambda li: (li.produit.nom, li.produit_id))]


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
