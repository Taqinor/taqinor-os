"""Les seuils d'alerte : « à définir », « ne plus prévenir », et la proposition.

Un seuil proposé n'est jamais inventé : il reprend ce que les chantiers signés
attendent (les réservations lues par ``quantites``). Sans cette donnée, le
champ reste vide : « à vous de dire ».
"""
from .profil_article import noms_courts
from .quantites import etat_stock, quantites_en_lot

A_VOUS_DE_DIRE = 'à vous de dire'


def proposition_de_seuil(produit, mots):
    if mots.promis <= 0:
        return {'valeur': None, 'origine': A_VOUS_DE_DIRE}
    unite = produit.unite_stock or ''
    unite = '' if unite in ('', 'unité') else f' {unite}'
    return {'valeur': mots.promis,
            'origine': f"d'après vos chantiers signés : ils attendent {mots.promis}{unite}"}


def _reglage(produit, mots, nom_court):
    a_definir = not mots.sans_seuil and not produit.seuil_alerte
    return {
        'produit_id': produit.pk, 'nom': produit.nom, 'nom_court': nom_court or produit.nom,
        'sku': produit.sku, 'unite': produit.unite_stock or 'u',
        'disponible': mots.disponible,
        'seuil': None if mots.sans_seuil or a_definir else produit.seuil_alerte,
        'commander_par': produit.quantite_reappro_cible or None,
        'ne_plus_prevenir': mots.sans_seuil,
        'etat': etat_stock(mots, produit.seuil_alerte),
        'proposition': proposition_de_seuil(produit, mots) if a_definir else None,
    }


def reglages_de_seuil(company):
    """Une ligne par article actif : son seuil, ou ce qu'on en propose."""
    from .models import Produit

    produits = list(Produit.objects.filter(company=company, is_archived=False).order_by('nom', 'pk'))
    mots = quantites_en_lot(company, produits)
    courts = noms_courts(company, [p.pk for p in produits])
    articles = [_reglage(p, mots[p.pk], courts.get(p.pk)) for p in produits]
    return {'total': len(articles),
            'a_definir': sum(1 for a in articles if a['proposition'] is not None),
            'articles': articles}
