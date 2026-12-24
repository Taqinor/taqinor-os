"""ACHT1002 — l'argent d'un chantier (contrat
``contract_samples/chantier_argent.json``) : vendu, encaissé, reste et
prochaine échéance lus sur la vente (façade ``apps.ventes.selectors``,
jamais recalculés) ; le coût d'achat prévu / dépensé au SEUL Directeur qui
voit les prix d'achat (clé ``cout`` absente sinon). Lecture seule."""
from decimal import ROUND_HALF_UP, Decimal

from .services import compute_chantier_cout, est_directeur

MESSAGE_REFUS = 'Les montants du chantier ne sont pas visibles pour votre rôle.'


def _texte(valeur):
    """Un montant en TEXTE décimal (jamais un float servi) ; ``None`` reste ``None``."""
    return None if valeur is None else '{:.2f}'.format(Decimal(str(valeur)))


def voit_le_cout(user):
    """Le bloc ``cout`` : Directeur (``est_directeur``) ET ``prix_achat_voir``."""
    return bool(est_directeur(user) and getattr(user, 'can_view_buy_prices', False))


def _pourcentage(echeance, prix_convenu):
    """ACHT1510 — part de l'échéance dans le prix convenu, à l'entier ;
    ``None`` si l'un des deux montants manque ou si le prix est nul."""
    if echeance['montant_ttc'] is None or prix_convenu is None:
        return None
    total = Decimal(str(prix_convenu))
    if total <= 0:
        return None
    part = Decimal(str(echeance['montant_ttc'])) * 100 / total
    return int(part.quantize(Decimal('1'), rounding=ROUND_HALF_UP))


def _valeur_du_materiel_sorti(installation, lignes):
    """ACHT1510 — valeur, au prix d'achat du catalogue, du matériel déjà
    SORTI du stock pour ce chantier (même compte que l'écran Matériel).
    ``None`` si rien n'est sorti ou si un article sorti n'a pas de prix
    d'achat : un total partiel mentirait. ``lignes`` = la nomenclature
    chiffrée de ``compute_chantier_cout``."""
    from .selectors import quantites_deja_sorties_chantier
    prix = {ligne['produit_id']: Decimal(str(ligne['prix_achat'])) for ligne in lignes}
    sorties = {pid: q for pid, q in
               quantites_deja_sorties_chantier(installation, list(prix)).items() if q > 0}
    if not sorties or any(prix[pid] <= 0 for pid in sorties):
        return None
    return sum(prix[pid] * q for pid, q in sorties.items())


def _depense(installation, materiel):
    """``(dépensé à ce jour, source)`` : la consommation terrain VALIDÉE fait
    foi, à défaut le matériel sorti du stock, à défaut ``(None, None)``."""
    if materiel['cout_reel'] is not None:
        return materiel['cout_reel'], 'consommation_validee'
    valeur = _valeur_du_materiel_sorti(installation, materiel['lignes_prevu'])
    return valeur, ('materiel_sorti' if valeur is not None else None)


def argent_du_chantier(installation, user):
    """Le bloc argent ; l'appelant a déjà vérifié les droits de vente."""
    from apps.ventes.selectors import etat_vente

    etat = etat_vente(installation.devis, user) if installation.devis_id else None
    echeances = (etat or {}).get('prochaines_echeances') or []
    data = {
        'installation': installation.id,
        'reference': installation.reference,
        'vendu_ttc': etat['prix_convenu_ttc'] if etat else None,
        'encaisse_ttc': etat['paye_ttc'] if etat else None,
        'reste_ttc': etat['reste_a_payer_ttc'] if etat else None,
        # Les échéances servies par la vente sont des tranches « à faire ».
        'prochaine_echeance': ({'libelle': echeances[0]['libelle'],
                                'pourcentage': _pourcentage(
                                    echeances[0], etat['prix_convenu_ttc']),
                                'montant_ttc': echeances[0]['montant_ttc'],
                                'a_facturer': True} if echeances else None),
    }
    if voit_le_cout(user):
        materiel = compute_chantier_cout(installation)['materiel']
        depense, source = _depense(installation, materiel)
        data['cout'] = {
            # Nomenclature vide ⇒ aucun prévu (jamais « 0 »).
            'prevu': _texte(materiel['cout_prevu']) if materiel['lignes_prevu'] else None,
            'depense': _texte(depense),
            'source': source,
        }
    return data
