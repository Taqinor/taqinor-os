"""ACHT1002 — l'argent d'un chantier (contrat
``contract_samples/chantier_argent.json``) : vendu, encaissé, reste et
prochaine échéance lus sur la vente (façade ``apps.ventes.selectors``,
jamais recalculés) ; le coût d'achat prévu / dépensé au SEUL Directeur qui
voit les prix d'achat (clé ``cout`` absente sinon). Lecture seule."""
from decimal import Decimal

from .services import compute_chantier_cout, est_directeur

MESSAGE_REFUS = 'Les montants du chantier ne sont pas visibles pour votre rôle.'


def _texte(valeur):
    """Un montant en TEXTE décimal (jamais un float servi) ; ``None`` reste ``None``."""
    return None if valeur is None else '{:.2f}'.format(Decimal(str(valeur)))


def voit_le_cout(user):
    """Le bloc ``cout`` : Directeur (``est_directeur``) ET ``prix_achat_voir``."""
    return bool(est_directeur(user) and getattr(user, 'can_view_buy_prices', False))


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
                                'montant_ttc': echeances[0]['montant_ttc'],
                                'a_facturer': True} if echeances else None),
    }
    if voit_le_cout(user):
        materiel = compute_chantier_cout(installation)['materiel']
        data['cout'] = {
            # Nomenclature vide ⇒ aucun prévu (jamais « 0 »).
            'prevu': _texte(materiel['cout_prevu']) if materiel['lignes_prevu'] else None,
            # Consommation terrain VALIDÉE ; ``None`` tant qu'aucune n'est validée.
            'depense': _texte(materiel['cout_reel']),
            'source': 'consommation_validee',
        }
    return data
