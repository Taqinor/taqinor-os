"""« Promis à » et compteurs d'état des articles (L5 Stock, A2 Produits).

Des quantités, des noms et des dates seulement : aucun prix.
"""
from django.utils import timezone

from .profil_article import sans_seuil
from .quantites import ETATS, etat_stock, lecteur_en_lot
from .selectors_prestation import est_prestation


def promis_a(company, produit, user=None):
    """Forme ``lignes`` de ``contract_samples/promis_et_compteurs.json``, la pose
    la plus proche d'abord, sans date en dernier."""
    from apps.installations.selectors_promesses import promesses_du_produit
    from .droits_gestes import promis_lisibles
    return promis_lisibles(company, user, promesses_du_produit(company, produit.pk, user=user))


def mis_de_cote_par_article(company):
    """``{produit_id: quantité}`` mise de côté : ce qu'aucun chantier ne peut
    prendre (lu par les « disponible » des chantiers)."""
    from .services_wms import quantite_en_quarantaine
    return quantite_en_quarantaine(company)


def ajouter_hors_anciennete(company, carte, assemblages):
    """Ajoute à ``carte`` (``{produit_id: quantité}``) ce qui passe avant tout
    chantier : les réservations d'assemblage et le mis de côté."""
    for pid, qte in [*assemblages, *mis_de_cote_par_article(company).items()]:
        carte[pid] = carte.get(pid, 0) + (qte or 0)
    return carte


def alerte_coupee(produit):
    """Vrai si le Stock ne prévient jamais pour cet article : « Ne plus
    prévenir » sur sa fiche, ou prestation (rien à racheter)."""
    return sans_seuil(produit) or est_prestation(produit)


def sans_les_muets(produits):
    """Le queryset ``produits`` sans les articles dont l'alerte est coupée."""
    muets = [p.pk for p in produits.select_related('profil_stock', 'categorie')
             if alerte_coupee(p)]
    return produits.exclude(pk__in=muets)


def etats_des_articles(company, produits):
    """``{produit_id: etat}`` en un nombre de requêtes fixe (seuil saisonnier compris)."""
    from .services import profils_saisonniers_index, seuil_effectif_produit
    lire = lecteur_en_lot(company)
    index = profils_saisonniers_index(company)
    return {p.pk: etat_stock(lire(p), seuil_effectif_produit(company, p, index=index)[0])
            for p in produits}


def _en_retard(company, ids):
    """Parmi ``ids``, les articles qu'attend une commande envoyée dont la date
    (confirmée par le fournisseur, sinon prévue) est passée."""
    from django.db.models import F, Sum
    from django.db.models.functions import Coalesce

    from .models import BonCommandeFournisseur, LigneBonCommandeFournisseur
    lignes = (LigneBonCommandeFournisseur.objects
              .filter(bon_commande__company=company, produit_id__in=ids,
                      bon_commande__statut=BonCommandeFournisseur.Statut.ENVOYE)
              .annotate(abandonnee=Coalesce(Sum('restes_abandonnes__quantite'), 0))
              .filter(quantite__gt=F('quantite_recue') + F('abandonnee'))
              .annotate(attendue=Coalesce('bon_commande__date_confirmee_fournisseur',
                                          'bon_commande__date_livraison_prevue'))
              .filter(attendue__lt=timezone.localdate()))
    return set(lignes.values_list('produit_id', flat=True))


def rangs_d_urgence(company, produits):
    """``{produit_id: rang}``, 0 = le plus urgent : en retard (la définition du
    compteur), à commander, bas mais en route, seuil à définir, bon."""
    etats = etats_des_articles(company, produits)
    retards = _en_retard(company, [p for p, e in etats.items() if e == 'bas_en_route'])
    rangs = {'a_commander': 1, 'bas_en_route': 2, 'seuil_a_definir': 3, 'bon': 4, None: 5}
    return {pid: 0 if pid in retards else rangs[etat] for pid, etat in etats.items()}


def compteurs_des_articles(company, produits):
    """Les compteurs de la liste. ``en_retard`` est une partie de
    ``bas_en_route`` ; ``a_verifier`` compte les articles qui ont un point ouvert."""
    from .models_gestes import PointAVerifier
    # Une prestation n'a pas d'état : elle n'est pas un article suivi.
    etats = {pid: etat for pid, etat in etats_des_articles(company, produits).items() if etat}
    nombres = dict.fromkeys(ETATS, 0)
    for etat in etats.values():
        nombres[etat] += 1
    en_route = [pid for pid, etat in etats.items() if etat == 'bas_en_route']
    ouverts = PointAVerifier.objects.filter(
        company=company, regle_le__isnull=True, produit_id__in=list(etats))
    return {
        'total': len(etats), **nombres,
        'en_retard': len(_en_retard(company, en_route)),
        'a_verifier': ouverts.values('produit_id').distinct().count(),
    }
