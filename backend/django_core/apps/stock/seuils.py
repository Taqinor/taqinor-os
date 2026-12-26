"""Les seuils d'alerte : « à définir », « ne plus prévenir », et la proposition.

Un seuil proposé n'est jamais inventé : il reprend ce que les chantiers signés
attendent (les réservations lues par ``quantites``). Sans cette donnée, le
champ reste vide : « à vous de dire ».
"""
from .profil_article import noms_courts
from .quantites import etat_stock, prestations_de, quantites_en_lot

A_VOUS_DE_DIRE = 'à vous de dire'


def proposition_de_seuil(produit, mots):
    if mots.promis <= 0:
        return {'valeur': None, 'origine': A_VOUS_DE_DIRE}
    unite = produit.unite_stock or ''
    unite = '' if unite in ('', 'unité') else f' {unite}'
    return {'valeur': mots.promis,
            'origine': f"d'après vos chantiers signés : ils attendent {mots.promis}{unite}"}


def _reglage(produit, mots, nom_court, seuil):
    a_definir = not mots.sans_seuil and not seuil
    return {
        'produit_id': produit.pk, 'nom': produit.nom, 'nom_court': nom_court or produit.nom,
        'sku': produit.sku, 'unite': produit.unite_stock or 'u',
        'disponible': mots.disponible,
        'seuil': None if mots.sans_seuil or a_definir else seuil,
        'commander_par': produit.quantite_reappro_cible or None,
        'ne_plus_prevenir': mots.sans_seuil,
        'etat': etat_stock(mots, seuil),
        'proposition': proposition_de_seuil(produit, mots) if a_definir else None,
    }


def articles_a_regler(company):
    """Les articles actifs, dans l'ordre servi (celui que la pagination découpe)."""
    from .models import Produit

    return (Produit.objects.filter(company=company, is_archived=False)
            .exclude(pk__in=prestations_de(company)).order_by('nom', 'pk'))


def reglages_de_seuil(company, produits):
    """Une ligne par article de la page : son seuil du moment (profil saisonnier
    compris, comme les propositions de commande), ou ce qu'on en propose."""
    from .services import profils_saisonniers_index, seuil_effectif_produit

    index = profils_saisonniers_index(company)
    mots = quantites_en_lot(company, produits)
    courts = noms_courts(company, [p.pk for p in produits])
    return [_reglage(p, mots[p.pk], courts.get(p.pk), seuil_effectif_produit(company, p, index=index)[0])
            for p in produits]
