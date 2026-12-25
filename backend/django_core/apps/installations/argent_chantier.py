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


def _quantites_sorties(installation):
    """ACHT1510 — ``{produit_id: quantité}`` de TOUT ce qui est sorti du stock
    pour ce chantier, articles hors nomenclature compris. Même compte que
    ``selectors.quantites_deja_sorties_chantier`` (écran Matériel), qui ne
    répond que pour les produits qu'on lui nomme ; ici lu en lot, en nombre
    constant de requêtes."""
    from django.db.models import Sum
    from apps.stock.selectors import mouvements_par_reference
    from apps.stock.services import mouvement_type_sortie
    from apps.ventes.selectors import sorties_de_la_vente
    from .carte_chantier import _deja_sorties_en_lot
    from .models import ConsommationLigne, InstallationActivity
    from .services import _MARQUEUR_SOLDE_VENTE, _note_consommation_n14
    marqueurs = InstallationActivity.objects.filter(
        installation=installation, field=_MARQUEUR_SOLDE_VENTE,
    ).values_list('new_value', flat=True)
    produits = {int(pid) for pid in ((v or '').split(':', 1)[0] for v in marqueurs)
                if pid.isdigit()}
    poses = {}
    if installation.devis_id:  # les sorties de la vente comprennent celles du chantier
        produits.update(sorties_de_la_vente(installation.devis_id, installation.company))
    else:
        produits.update(ConsommationLigne.objects.filter(
            consommation__intervention__installation=installation,
            stock_applique=True, produit__isnull=False,
        ).values_list('produit_id', flat=True))
        # La sortie au passage « Installé », que la lecture en lot ne compte pas.
        poses = dict(
            mouvements_par_reference(installation.company, installation.reference)
            .filter(type_mouvement=mouvement_type_sortie(),
                    note=_note_consommation_n14(installation))
            .order_by().values_list('produit_id').annotate(total=Sum('quantite')))
        produits.update(poses)
    sorties = _deja_sorties_en_lot(
        [installation], {installation.pk: produits}).get(installation.pk, {})
    return {pid: q + poses.get(pid, 0) for pid, q in sorties.items()
            if q + poses.get(pid, 0) > 0}


def _valeur_du_materiel_sorti(installation):
    """ACHT1510 — valeur, au prix d'achat du catalogue, du matériel déjà
    SORTI du stock pour ce chantier. ``None`` si rien n'est sorti ou si un
    article sorti, prévu ou non, n'a pas de prix d'achat : un total partiel
    mentirait."""
    from apps.stock.selectors import produits_qs
    sorties = _quantites_sorties(installation)
    if not sorties:
        return None
    prix = dict(produits_qs().filter(
        company_id=installation.company_id, id__in=sorties,
    ).values_list('id', 'prix_achat'))
    if any((prix.get(pid) or 0) <= 0 for pid in sorties):
        return None
    return sum(prix[pid] * q for pid, q in sorties.items())


def _depense(installation, materiel):
    """``(dépensé à ce jour, source)`` : la consommation terrain VALIDÉE fait
    foi, à défaut le matériel sorti du stock, à défaut ``(None, None)``.

    Une consommation validée dont un article utilisé est hors catalogue ou
    sans prix d'achat n'est pas chiffrable : ``(None, None)``, sans repli sur
    le matériel sorti. ``lignes_reel`` porte un prix de 0 dans les deux cas."""
    if materiel['cout_reel'] is not None:
        if any(ligne['quantite_utilisee'] and ligne['prix_achat'] <= 0
               for ligne in materiel['lignes_reel']):
            return None, None
        return materiel['cout_reel'], 'consommation_validee'
    valeur = _valeur_du_materiel_sorti(installation)
    return valeur, ('materiel_sorti' if valeur is not None else None)


def _acompte(installation):
    """``(montant de l'acompte, reçu ?)`` ; ``(None, None)`` sans devis."""
    from apps.ventes.selectors import acompte_paye_pour_devis, acomptes_des_ventes
    if not installation.devis_id:
        return None, None
    return (acomptes_des_ventes([installation.devis])[installation.devis_id],
            acompte_paye_pour_devis(installation.devis_id, installation.company))


def reste_a_la_cloture(installation, user):
    """``{montant_ttc, message}`` : ce qui reste à encaisser sur la vente au
    moment de clôturer, pour AVERTIR (la clôture n'est jamais refusée pour
    cela). ``None`` sans devis accepté, chantier annulé, vente soldée, ou
    compte qui ne voit pas les montants. Le montant est celui d'« À
    encaisser » une fois le chantier clôturé (``synthese_chantiers``)."""
    from core.texte_libre import voit_montants_vente
    if installation.annule or not installation.devis_id or not voit_montants_vente(user):
        return None
    devis = installation.devis
    if devis.company_id != installation.company_id or devis.statut != 'accepte':
        return None
    from apps.ventes.selectors import etat_vente
    from .fil_chantier import _en_dh
    reste = Decimal(str(etat_vente(devis, user).get('reste_a_payer_ttc') or 0))
    if reste < Decimal('0.01'):
        return None
    verbe = 'Clôturé, ce chantier doit encore' if (
        installation.canonical_statut(installation.statut) == installation.Statut.CLOTURE
    ) else 'Ce chantier doit encore'
    return {'montant_ttc': _texte(reste),
            'message': f"{verbe} {_en_dh(_texte(reste))}. La clôture n'efface pas cette somme : "
                       'elle reste dans « À encaisser ».'}


def argent_du_chantier(installation, user):
    """Le bloc argent ; l'appelant a déjà vérifié les droits de vente."""
    from apps.ventes.selectors import etat_vente

    etat = etat_vente(installation.devis, user) if installation.devis_id else None
    acompte_ttc, acompte_recu = _acompte(installation)
    echeances = (etat or {}).get('prochaines_echeances') or []
    data = {
        'installation': installation.id,
        'reference': installation.reference,
        'vendu_ttc': etat['prix_convenu_ttc'] if etat else None,
        # Tour 5, F-2 — deux valeurs distinctes : l'acompte (première tranche
        # de l'échéancier, reçue ou non) et le total encaissé à ce jour.
        'acompte_ttc': acompte_ttc,
        'acompte_recu': acompte_recu,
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
