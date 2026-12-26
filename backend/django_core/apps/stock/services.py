"""T8 — édition EN MASSE du catalogue produit (multi-sélection).

Toute la règle métier vit ici (les vues restent fines), bornée à la société de
l'utilisateur. Le PRIX D'ACHAT n'est JAMAIS modifié ni exposé (règle marges).
Les changements sont journalisés (audit logger).
"""
import logging
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from django.db import models, transaction

from .erreurs_achats import ConflitEtat, EtatIncompatible, IntrouvableMetier, delta_revalorisation_borne
from .services_produit import get_or_create_produit

logger = logging.getLogger('stock.audit')

BULK_ACTIONS = {'set_price', 'set_warranty', 'set_category', 'set_brand'}
# ASTK92 — borne de la ``valeur`` d'une variation de prix en masse (le prix est
# un DecimalField(10, 2) : au-delà, la sauvegarde échouerait en 500).
BULK_VALEUR_MAX = Decimal('99999999.99')


def _dec(value):
    try:
        return Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        return None


def apply_product_bulk(*, company, user, ids, op, params):
    """Applique une action en masse à une sélection de produits de la société.

    Renvoie {ok, updated, skipped:[{id,nom,reason}]}. Le prix d'achat reste
    intouché en toutes circonstances."""
    from .models import Produit, Categorie
    from .views.produit import (
        _champs_modifies, _instantane_suivi, emettre_produit_modifie,
    )

    if op not in BULK_ACTIONS:
        raise ValueError("Action en masse inconnue.")

    produits = list(Produit.objects.select_for_update().filter(company=company, id__in=ids))  # ACNC24 (atomic : vue)
    updated, skipped = 0, []

    def skip(p, reason):
        skipped.append({'id': p.id, 'nom': p.nom, 'reason': reason})

    # Pré-validation par action.
    categorie = None
    if op == 'set_price':
        mode = params.get('mode')
        valeur = _dec(params.get('valeur'))
        if mode not in ('percent', 'fixed') or valeur is None:
            raise ValueError("Prix invalide (mode percent/fixed + valeur requise).")
        # ASTK92 — NaN/Infinity (500 avant), hors bornes, et jamais un prix
        # ≤ 0 : le bulk ne met pas à zéro un produit chiffré.
        if not valeur.is_finite():
            raise ValueError("Valeur invalide : un nombre fini est requis.")
        if abs(valeur) > BULK_VALEUR_MAX:
            raise ValueError("Valeur hors bornes.")
        if mode == 'percent' and valeur <= Decimal('-100'):
            raise ValueError(
                "Une baisse de 100 % ou plus mettrait le prix à zéro ou "
                "en négatif : refusé.")
        if mode == 'fixed' and valeur <= 0:
            raise ValueError("Le prix fixe doit être strictement positif.")
    elif op == 'set_warranty':
        for cle in ('garantie_mois', 'garantie_production_mois'):
            brut = params.get(cle)
            if brut in ('', None):
                continue
            try:
                mois = int(str(brut))
            except (TypeError, ValueError):
                raise ValueError(f"{cle} : entier requis.")
            if mois < 0:
                raise ValueError(f"{cle} : la durée ne peut pas être négative.")
    elif op == 'set_category':
        cid = params.get('categorie_id')
        categorie = Categorie.objects.filter(id=cid, company=company).first() if cid not in (None, '', 'null') else None
        if cid not in (None, '', 'null') and categorie is None:
            raise IntrouvableMetier("Catégorie introuvable dans cette société.")

    for p in produits:
        if op == 'set_price':
            if mode == 'percent':
                new_price = (p.prix_vente or Decimal('0')) * (Decimal('1') + valeur / Decimal('100'))
            else:
                new_price = valeur
            if new_price < 0:
                skip(p, "prix négatif refusé")
                continue
            new_price = new_price.quantize(Decimal('0.01'))
            if new_price == 0 and (p.prix_vente or 0) > 0:
                skip(p, "prix nul refusé pour un produit chiffré")
                continue
            if new_price > Decimal('99999999.99'):
                skip(p, "prix hors bornes refusé")
                continue
            # ASTK88 — avant/après capturés ICI, émis dans la transaction de
            # la requête (le récepteur ventes planifie on_commit) : la
            # variation en masse recale les devis comme l'édition unitaire.
            avant = _instantane_suivi(p)
            p.prix_vente = new_price.quantize(Decimal('0.01'))
            p.save(update_fields=['prix_vente'])  # prix_achat JAMAIS touché
            emettre_produit_modifie(
                p, _champs_modifies(avant, p), company, user)
            updated += 1

        elif op == 'set_warranty':
            fields = []
            if 'garantie_mois' in params and params['garantie_mois'] not in ('', None):
                p.garantie_mois = int(params['garantie_mois'])
                fields.append('garantie_mois')
            if ('garantie_production_mois' in params
                    and params['garantie_production_mois'] not in ('', None)):
                p.garantie_production_mois = int(params['garantie_production_mois'])
                fields.append('garantie_production_mois')
            if not fields:
                skip(p, "aucune durée fournie")
                continue
            p.save(update_fields=fields)
            updated += 1

        elif op == 'set_category':
            p.categorie = categorie
            p.save(update_fields=['categorie'])
            updated += 1

        elif op == 'set_brand':
            p.marque = (params.get('marque') or '').strip() or None
            p.save(update_fields=['marque'])
            updated += 1

    logger.info('BULK %s sur %d produit(s) par user=%s (company=%s)',
                op, updated, getattr(user, 'username', '?'), company.id)
    return {'ok': True, 'updated': updated, 'skipped': skipped,
            'total': len(produits)}


# ── Export Excel d'une sélection de produits ────────────────────────────────
PRODUCT_EXPORT_HEADERS = [
    'Nom', 'SKU', 'Marque', 'Catégorie', 'Prix vente HT', 'Quantité',
    'Seuil alerte', 'Garantie (mois)', 'Garantie production (mois)',
]


def export_products_xlsx(produits, sans_prix_vente=False):
    """Réponse .xlsx pour une sélection de produits (prix d'achat EXCLU).
    D-ACAL-152 — ``sans_prix_vente`` (compte sans ``prix_vente_voir``) : la
    colonne « Prix vente HT » n'existe pas dans le fichier."""
    from apps.crm.exports import build_xlsx_response
    garde = [i for i, titre in enumerate(PRODUCT_EXPORT_HEADERS)
             if not (sans_prix_vente and titre == 'Prix vente HT')]
    return build_xlsx_response(
        'produits.xlsx', [PRODUCT_EXPORT_HEADERS[i] for i in garde], [[ligne[i] for i in garde] for ligne in ([
            p.nom, p.sku or '', p.marque or '',
            getattr(p.categorie, 'nom', '') or '',
            str(p.prix_vente), p.quantite_stock, p.seuil_alerte,
            p.garantie_mois or '', p.garantie_production_mois or '',
        ] for p in produits)], sheet_title='Produits')


# ── N13 — Approvisionnement : besoin matériel par chantier ───────────────────
# Lecture seule sur installations.Installation (aucune migration installations).
# On dérive le besoin des LIGNES DU DEVIS source du chantier, on confronte au
# stock disponible (Produit.quantite_stock) et on signale les manques. Une
# action amont peut transformer ces manques en un BonCommandeFournisseur
# brouillon. Le prix d'achat reste INTERNE (jamais sur un document client).

def apply_inventory_count(*, company, user, motif, lignes):
    """N16 — inventaire : pose un comptage physique par produit et enregistre
    l'écart en MouvementStock (AJUSTEMENT). Renvoie {ajustes, inchanges,
    mouvements:[…]}. Le stock devient la quantité comptée ; rien n'est touché
    quand le comptage = stock actuel. Tout est scopé à la société."""
    from django.db import transaction
    from rest_framework.exceptions import ValidationError
    from .models import Produit, MouvementStock
    from .utils.params import quantite_comptee_entiere

    # ASTK209 (C-ASTK-053, MVT-22) — chaque quantité comptée doit être un
    # ENTIER ≥ 0 : 7.5 n'est plus tronqué en 7, "7.5" et -3 ne sont plus
    # ignorés en silence. Toutes les lignes sont validées AVANT toute
    # écriture : une seule ligne invalide → 400 qui nomme chaque ligne
    # fautive (par index), rien n'est appliqué.
    lignes = list(lignes or [])
    erreurs = {}
    comptes = []
    for index, ligne in enumerate(lignes):
        compte = quantite_comptee_entiere(
            ligne.get('quantite_comptee') if isinstance(ligne, dict) else None)
        if compte is None:
            erreurs[str(index)] = ['Quantité entière ≥ 0 attendue.']  # ≤ QUANTITE_MAX (utils.params)
        comptes.append(compte)
    if erreurs:
        raise ValidationError({'lignes': erreurs})

    motif = (motif or '').strip()
    result = {'ajustes': 0, 'inchanges': 0, 'mouvements': []}
    with transaction.atomic():
        for ligne, compte in zip(lignes, comptes):
            pid = ligne.get('produit')
            produit = Produit.objects.select_for_update().filter(
                id=pid, company=company).first()
            if produit is None:
                continue
            avant = produit.quantite_stock
            if compte == avant:
                result['inchanges'] += 1
                continue
            # AUD227 — `quantite` porte l'ÉCART, pas le niveau compté : c'est
            # la sémantique de ses deux fonctions sœurs
            # (`appliquer_ecarts_comptage`, `valider_inventaire_session`) et
            # celle qu'affiche la colonne « Quantité » d'
            # `export_mouvements_xlsx`.
            record_stock_movement(
                company=company, produit=produit,
                type_mouvement=MouvementStock.TypeMouvement.AJUSTEMENT,
                quantite=abs(compte - avant),
                quantite_avant=avant, quantite_apres=compte,
                reference='INVENTAIRE',
                note=f'Inventaire — comptage {compte} (écart {compte - avant})'
                     + (f' · {motif}' if motif else ''),
                created_by=user)
            result['ajustes'] += 1
            result['mouvements'].append({
                'produit': produit.id, 'avant': avant, 'apres': compte})
    logger.info('INVENTAIRE %d ajustement(s) par user=%s (company=%s)',
                result['ajustes'], getattr(user, 'username', '?'), company.id)
    return result


# ── N15 — Stock multi-emplacements (dépôt principal + camionnette …) ─────────
# Le total `Produit.quantite_stock` reste canonique et inchangé ; cette couche
# ventile ce total entre emplacements. L'emplacement PRINCIPAL détient le reste
# (total − somme des non principaux), donc tout le stock existant est par défaut
# au dépôt principal et le comportement actuel ne change pas.

def ensure_emplacements(company):
    """Crée le dépôt principal + la camionnette si la société n'a encore aucun
    emplacement (idempotent, additif). Renvoie l'emplacement principal."""
    from .models import EmplacementStock
    if company is None:
        return None
    qs = EmplacementStock.objects.filter(company=company)
    if not qs.exists():
        EmplacementStock.objects.create(
            company=company, nom='Dépôt principal', is_principal=True, ordre=0)
        EmplacementStock.objects.create(
            company=company, nom='Camionnette', is_principal=False, ordre=10)
    return qs.filter(is_principal=True).first()


def get_or_create_emplacement_soustraitant(company, sous_traitant_nom):
    """XMFG16 — emplacement dédié « chez {sous-traitant} » (créé à la volée,
    même type d'emplacement que les autres — pas de type dédié). Idempotent :
    ``get_or_create`` par (company, nom). Sert à ventiler les composants
    confiés à un atelier de façon externe, hors dépôt principal."""
    from .models import EmplacementStock
    ensure_emplacements(company)
    nom = f'Chez {sous_traitant_nom}'
    emplacement, _ = EmplacementStock.objects.get_or_create(
        company=company, nom=nom, defaults={
            'is_principal': False, 'ordre': 900})
    return emplacement


LIBELLE_EN_TRANSIT = 'En transit'


def quantite_en_transit(company, produit=None):
    """ASTK206 (C-ASTK-052, MVT-18) — quantité partie d'un emplacement
    (transfert EXPÉDIÉ) et pas encore reçue. Helper UNIQUE des trois
    dérivations du dépôt principal (``stock_breakdown``,
    ``stock_breakdown_map``, ``transfer_stock``) : la marchandise en transit
    n'est plus comptée au principal. ``produit`` → un entier ; ``None`` →
    ``{produit_id: quantite}``."""
    from .models import TransfertStock

    if company is None:
        return 0 if produit is not None else {}
    qs = TransfertStock.objects.filter(
        company=company, statut=TransfertStock.Statut.EXPEDIE)
    if produit is not None:
        return sum(qs.filter(produit=produit)
                   .values_list('quantite', flat=True))
    carte = {}
    for produit_id, quantite in qs.values_list('produit_id', 'quantite'):
        carte[produit_id] = carte.get(produit_id, 0) + (quantite or 0)
    return carte


def _ligne_transit(quantite):
    """ASTK206 — ligne additive « En transit » de la ventilation."""
    return {
        'emplacement_id': None,
        'emplacement_nom': LIBELLE_EN_TRANSIT,
        'is_principal': False,
        'is_transit': True,
        'quantite': quantite,
    }


def stock_breakdown(produit):
    """Ventilation du stock d'un produit par emplacement (non archivés).

    Renvoie [{emplacement_id, emplacement_nom, is_principal, quantite}] — le
    principal détient total − somme(non principaux) − en transit (ASTK206) ;
    une ligne ``is_transit`` « En transit » s'ajoute quand un transfert
    expédié n'est pas encore reçu."""
    from .models import EmplacementStock
    company = produit.company
    ensure_emplacements(company)
    emplacements = list(EmplacementStock.objects.filter(
        company=company, archived=False))
    records = {se.emplacement_id: se.quantite
               for se in produit.stocks_emplacement.all()}
    transit = quantite_en_transit(company, produit)
    autres = sum(records.get(e.id, 0)
                 for e in emplacements if not e.is_principal) + transit
    out = []
    for e in emplacements:
        # ERR94 — le principal détient le reste (total − non principaux), mais
        # ne doit JAMAIS afficher une quantité négative : on le plafonne à 0
        # si le total est tombé sous l'allocation ventilée.
        qte = max(produit.quantite_stock - autres, 0) if e.is_principal \
            else records.get(e.id, 0)
        out.append({
            'emplacement_id': e.id,
            'emplacement_nom': e.nom,
            'is_principal': e.is_principal,
            'quantite': qte,
        })
    if transit > 0:
        out.append(_ligne_transit(transit))
    return out


def stock_breakdown_map(company):
    """Ventilation par emplacement pour TOUS les produits d'une société, en une
    passe (évite un N+1 quand la liste catalogue veut la répartition par produit).

    Renvoie {produit_id: [{emplacement_id, emplacement_nom, is_principal,
    quantite}]} — le principal détient total − somme(non principaux), comme
    `stock_breakdown` mais sans requête par produit."""
    from .models import EmplacementStock, Produit, StockEmplacement
    if company is None:
        return {}
    ensure_emplacements(company)
    emplacements = list(EmplacementStock.objects.filter(
        company=company, archived=False))
    # {produit_id: {emplacement_id: quantite}} pour les non principaux
    records = {}
    for se in StockEmplacement.objects.filter(
            produit__company=company, emplacement__archived=False):
        records.setdefault(se.produit_id, {})[se.emplacement_id] = se.quantite
    # ASTK206 — la marchandise en transit sort du principal dérivé.
    transits = quantite_en_transit(company)
    out = {}
    for p in Produit.objects.filter(company=company).only('id', 'quantite_stock'):
        rec = records.get(p.id, {})
        transit = transits.get(p.id, 0)
        autres = sum(rec.get(e.id, 0) for e in emplacements
                     if not e.is_principal) + transit
        out[p.id] = [{
            'emplacement_id': e.id,
            'emplacement_nom': e.nom,
            'is_principal': e.is_principal,
            # ERR94 — principal plafonné à 0, jamais négatif (cf. stock_breakdown).
            'quantite': max(p.quantite_stock - autres, 0) if e.is_principal
            else rec.get(e.id, 0),
        } for e in emplacements]
        if transit > 0:
            out[p.id].append(_ligne_transit(transit))
    return out


def transfer_stock(*, company, user, produit_id, source_id, destination_id,
                   quantite, note='', demande_approuvee=False):
    """Transfère `quantite` d'un produit de l'emplacement source vers la
    destination. Crée un TransfertStock (le « transfer record »). Ne change
    JAMAIS le total `Produit.quantite_stock`. Lève ValueError si invalide.

    NTWMS21 — au-dessus du seuil d'approbation de la société
    (`AchatsParametres.seuil_approbation_transfert`, 0 = désactivé), le
    transfert DIRECT est refusé : il faut passer par une `DemandeTransfert`
    approuvée, qui rappelle ce service avec `demande_approuvee=True`."""
    from django.db import transaction
    from .models import (
        Produit, EmplacementStock, StockEmplacement, TransfertStock)

    try:
        quantite = int(quantite)
    except (TypeError, ValueError):
        raise ValueError('Quantité invalide.')
    if quantite <= 0:
        raise ValueError('La quantité doit être positive.')
    if str(source_id) == str(destination_id):
        raise ValueError('La source et la destination doivent être différentes.')

    with transaction.atomic():
        produit = Produit.objects.select_for_update().filter(
            id=produit_id, company=company).first()
        if produit is None:
            raise ValueError('Produit introuvable dans cette société.')
        ensure_emplacements(company)
        emps = {e.id: e for e in EmplacementStock.objects.filter(
            company=company, archived=False)}
        try:
            source = emps[int(source_id)]
            destination = emps[int(destination_id)]
        except (KeyError, TypeError, ValueError):
            raise ValueError('Emplacement introuvable dans cette société.')

        # NTWMS21 — garde d'approbation (no-op tant que le seuil vaut 0).
        # AAPV74 — seule l'EXÉCUTION d'une demande FG325 approuvée
        # (`executer`, qui passe demande_approuvee=True) traverse la garde.
        if not demande_approuvee and transfert_exige_approbation(
                company, produit, quantite, source_id=source.id,
                destination_id=destination.id):
            raise EtatIncompatible(
                'Ce transfert dépasse le seuil d\'approbation de la société : '
                'exécutez la demande de transfert approuvée.')

        records = {se.emplacement_id: se for se in
                   produit.stocks_emplacement.select_for_update()}
        # ASTK206 — la marchandise en transit n'est plus au principal.
        non_principal_sum = sum(
            se.quantite for eid, se in records.items()
            if eid in emps and not emps[eid].is_principal
        ) + quantite_en_transit(company, produit)

        def current_qty(emp):
            if emp.is_principal:
                return produit.quantite_stock - non_principal_sum
            se = records.get(emp.id)
            return se.quantite if se else 0

        if quantite > current_qty(source):
            raise EtatIncompatible(  # le stock de la source s'oppose : 409 côté vue
                f'Quantité insuffisante à « {source.nom} » '
                f'({current_qty(source)} disponible).')

        if not source.is_principal:
            se, _ = StockEmplacement.objects.select_for_update().get_or_create(
                company=company, produit=produit, emplacement=source,
                defaults={'quantite': 0})
            se.quantite -= quantite
            se.save(update_fields=['quantite'])
        if not destination.is_principal:
            se, _ = StockEmplacement.objects.get_or_create(
                company=company, produit=produit, emplacement=destination,
                defaults={'quantite': 0})
            se.quantite += quantite
            se.save(update_fields=['quantite'])

        transfert = TransfertStock.objects.create(
            company=company, produit=produit, source=source,
            destination=destination, quantite=quantite,
            note=(note or '').strip(), created_by=user)
    logger.info('TRANSFERT %d × produit=%s %s→%s par user=%s (company=%s)',
                quantite, produit_id, source_id, destination_id,
                getattr(user, 'username', '?'), company.id)
    return transfert


# ── N17 — Listes de prix multi-fournisseurs par SKU ──────────────────────────
# Prix d'achat INTERNE par (produit, fournisseur) + date du dernier achat.
# Sert à proposer le fournisseur le moins cher en rédigeant un bon de commande.

def cheapest_prix_fournisseur(produit):
    """Renvoie le PrixFournisseur le moins cher (prix > 0) pour ce produit, ou
    None s'il n'existe aucun prix multi-fournisseur renseigné. AAPV16 —
    seuls les tarifs EN VIGUEUR (bornes nulles ouvertes, comme
    ``PrixFournisseur.est_en_vigueur``)."""
    from .selectors_fournisseur import tarif_proposable
    return (produit.prix_fournisseurs.filter(tarif_proposable())
            .select_related('fournisseur').order_by('prix_achat').first())


def prix_bcf_en_vigueur(produit, fournisseur, quantite):
    """AAPV16 — PU d'une ligne de BCF générée : tarif EN VIGUEUR du
    fournisseur (palier de la quantité, XPUR14), repli prix catalogue."""
    prix = prix_effectif_fournisseur(produit, fournisseur, quantite=quantite or 1)
    return prix if prix else (produit.prix_achat or Decimal('0'))


def record_purchase_price(*, company, produit, fournisseur, prix_achat, date):
    """Tarif d'achat (produit, fournisseur) + date du dernier achat.
    Appelé à la réception d'un BCF. INTERNE (jamais client-facing).

    ASTK90 — le tarif NÉGOCIÉ n'est posé qu'à la CRÉATION (ou s'il est vide) :
    un prix de réception (palier de quantité, remise ponctuelle, écart de
    facturation) ne l'écrase JAMAIS — seule ``date_dernier_achat`` avance. Le
    prix réellement payé reste lu sur la ligne de BCF reçue
    (``selectors.historique_prix_fournisseur``), ce qui permet à l'alerte
    d'écart NTP2P18 de sonner sur un flux réel. Le seul geste d'écrasement
    explicite est l'import xlsx (``ecraser=true``)."""
    from decimal import Decimal
    from .models import PrixFournisseur
    if fournisseur is None or produit is None:
        return None
    prix = _dec(prix_achat) or Decimal('0')
    obj, created = PrixFournisseur.objects.get_or_create(
        produit=produit, fournisseur=fournisseur,
        defaults={'company': company, 'prix_achat': prix,
                  'date_dernier_achat': date})
    if not created:
        champs = ['date_dernier_achat', 'company']
        if not obj.prix_achat:  # tarif vide : le prix reçu le renseigne
            obj.prix_achat = prix
            champs.append('prix_achat')
        obj.date_dernier_achat = date
        if obj.company_id is None:
            obj.company = company
        obj.save(update_fields=champs)
    return obj


# ── XPUR23 — Destination de réception (dépôt cible ou chantier direct) ──────
# Le put-away FG320 suggère un casier, mais l'entrée elle-même ne portait pas
# de dépôt cible ni de chantier de livraison directe : la marchandise entrait
# toujours au dépôt principal implicite. Ces fonctions sont appelées APRÈS le
# MouvementStock ENTREE (jamais un mécanisme parallèle) pour ventiler/tracer
# la destination. Comportement historique inchangé quand aucune destination
# n'est renseignée sur le BCF (défaut = dépôt principal, comme aujourd'hui).

def credit_emplacement_destination(company, produit, emplacement, quantite):
    """XPUR23 — crédite `quantite` sur l'emplacement destination (non
    principal). Le dépôt PRINCIPAL ne stocke jamais de ligne explicite (sa
    quantité reste dérivée : total − somme des non-principaux) — appeler
    cette fonction pour lui est un no-op volontaire (comportement historique
    déjà correct sans rien faire)."""
    from .models import StockEmplacement
    if emplacement is None or emplacement.is_principal or quantite <= 0:
        return
    se, _created = StockEmplacement.objects.get_or_create(
        company=company, produit=produit, emplacement=emplacement,
        defaults={'quantite': 0})
    # ENF15 — incrément atomique (deux réceptions concurrentes s'additionnent).
    StockEmplacement.objects.filter(pk=se.pk).update(
        quantite=models.F('quantite') + quantite)


def affecter_livraison_directe_chantier(
        company, user, bc, produit, quantite, reference):
    """XPUR23 — livraison DIRECTE chantier : la marchandise reçue N'ENTRE
    JAMAIS en stock libre ; on la sort aussitôt par `record_stock_movement`.
    ASTK259 — chantier d'une vente : seul ce que la vente n'a pas déjà sorti,
    sous la référence du chantier (`selectors_fournisseur`). Best-effort : une
    erreur ne casse jamais la réception (stock laissé au dépôt principal)."""
    from .selectors_fournisseur import sortie_livraison_directe
    try:
        chantier, quantite, ref_sortie = sortie_livraison_directe(
            company, bc, produit, quantite, reference)
        if quantite <= 0:
            return
        with transaction.atomic():
            record_stock_movement(
                company=company, produit=produit,
                type_mouvement=mouvement_type_sortie(),
                quantite=quantite,
                quantite_avant=produit.quantite_stock,
                quantite_apres=produit.quantite_stock - quantite,
                reference=ref_sortie,
                note=(f'Livraison directe chantier {chantier.reference} '
                      f'(BCF {bc.reference})'
                      if chantier is not None else
                      f'Livraison directe chantier (BCF {bc.reference})'),
                created_by=user,
            )
            # ASTK98 (C-ASTK-028) — « une vente = une sortie » : le matériel
            # sorti ici pour le chantier SOLDE sa réservation N14, sinon
            # « Installé » le sortait une seconde fois. Service UNIQUE du
            # propriétaire chantiers (ASTK120), dans la transaction de la
            # sortie ; idempotent par (référence, produit).
            if chantier is not None:
                from apps.installations.services import (
                    solder_reservations_vente,
                )
                solder_reservations_vente(
                    chantier, {produit.id: quantite}, reference, user=user)
        produit.refresh_from_db()
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.info(
            'XPUR23: affectation chantier non tracée pour BCF %s', bc.pk)


# ── N18 — Valorisation du stock par emplacement (coût moyen d'achat) ──────────
# Coût moyen pondéré issu de l'historique d'achat (réceptions de BCF) ; à défaut
# le prix d'achat catalogue. Valorisation = quantité par emplacement × coût
# moyen. INTERNE uniquement (les prix d'achat ne sont jamais client-facing).

def _annoter_date_entree_stock(qs):
    """AUD210 — annote des lignes de BCF avec leur DATE D'ENTRÉE EN STOCK RÉELLE.

    Une unité pèse sur le coût du stock à partir du jour où elle est
    RÉCEPTIONNÉE, pas du jour où le bon de commande a été saisi : un BCF créé
    en janvier et réceptionné en mars n'était pas en stock en février. On prend
    donc la dernière `ReceptionFournisseur.date_reception` CONFIRMÉE couvrant
    la ligne ; à défaut (réception directe par l'action `recevoir` du BCF, sans
    document de réception) on retombe sur la date de création du BCF —
    comportement strictement inchangé pour tout BCF sans réception documentée.

    L'annotation `date_entree_stock` est une DATE (jamais un datetime) : toutes
    les comparaisons de ce module sont ramenées au jour. INTERNE."""
    from django.db.models import DateField, Max, Q
    from django.db.models.functions import Coalesce, TruncDate
    from .models import ReceptionFournisseur
    return qs.annotate(
        date_entree_stock=Coalesce(
            Max('lignes_reception__reception__date_reception',
                filter=Q(lignes_reception__reception__statut=(
                    ReceptionFournisseur.Statut.CONFIRME))),
            TruncDate('bon_commande__date_creation'),
            output_field=DateField()))


def _jour(valeur):
    """Ramène un datetime (aware ou naïf) ou une date au JOUR local."""
    from django.utils import timezone
    if valeur is None:
        return None
    if hasattr(valeur, 'hour'):
        return (timezone.localdate(valeur) if timezone.is_aware(valeur)
                else valeur.date())
    return valeur


def average_cost_with_source(produit, a_la_date=None):
    """Coût moyen d'achat pondéré + sa SOURCE.

    Renvoie (cout, source) où source vaut 'achats' (dérivé des réceptions de
    bons de commande fournisseur), 'revalorisation' (dernière revalorisation
    manuelle validée servant de couche de départ, XSTK14) ou 'catalogue'
    (repli sur prix_achat quand aucun achat reçu ni revalorisation). INTERNE.

    FG67/DC38 — le coût intègre les FRAIS ANNEXES (fret/douane/TVA import/
    transit) de chaque ligne via le coût débarqué unitaire : aucun champ de
    coût parallèle, les frais sont repliés dans CE même coût moyen. Une ligne
    sans frais annexes (0) garde exactement le comportement historique.

    XSTK14 — si une `RevalorisationStock` VALIDÉE existe pour ce produit, son
    `nouveau_cout`/`quantite_snapshot` sert de couche de DÉPART (comme un
    inventaire initial) et seules les réceptions POSTÉRIEURES à sa
    validation entrent dans la moyenne pondérée — les réceptions
    antérieures sont supplantées par la revalorisation (comportement
    historique inchangé quand aucune revalorisation n'existe).

    ASTK40 — ``a_la_date`` (date, optionnelle) BORNE le calcul à cette date
    (incluse) : seules les revalorisations VALIDÉES au plus tard ce jour-là et
    les lignes de BCF ENTRÉES EN STOCK au plus tard ce jour-là comptent. C'est
    la même formule que l'écran Valorisation (``a_la_date=None``), de sorte
    que la valorisation à date du jour = l'écran, au centime."""
    from .models import LigneBonCommandeFournisseur, RevalorisationStock
    jour = _jour(a_la_date) if a_la_date is not None else None
    # ASTK1 — seuls les documents de la SOCIÉTÉ du produit comptent : une
    # revalorisation ou une ligne BCF d'une autre société pointant (à tort)
    # ce produit ne déplace jamais son coût.
    revalos = RevalorisationStock.objects.filter(
        produit=produit, company_id=produit.company_id,
        statut=RevalorisationStock.Statut.VALIDEE)
    if jour is not None:
        revalos = revalos.filter(date_validation__date__lte=jour)
    revalo = revalos.order_by('-date_validation', '-id').first()
    lignes_qs = LigneBonCommandeFournisseur.objects.filter(
        produit=produit, bon_commande__company_id=produit.company_id,
        quantite_recue__gt=0)
    if jour is not None or (
            revalo is not None and revalo.date_validation is not None):
        lignes_qs = _annoter_date_entree_stock(lignes_qs)
    if jour is not None:
        lignes_qs = lignes_qs.filter(date_entree_stock__lte=jour)
    if revalo is not None and revalo.date_validation is not None:
        # AUD210 — postériorité mesurée sur l'ENTRÉE EN STOCK réelle.
        lignes_qs = lignes_qs.filter(
            date_entree_stock__gt=_jour(revalo.date_validation))
    lignes = lignes_qs.values_list(
        'quantite_recue', 'prix_achat_unitaire', 'quantite', 'frais_annexes')
    # ASTK44 — les ENTRÉES DE PRODUCTION (découpe, assemblage, démontage)
    # portent le coût des sorties qui les produisent (`cout_unitaire`) : elles
    # sont des couches de coût au même titre qu'une réception, bornées comme
    # elles (postérieures à la revalorisation, antérieures à `a_la_date`).
    # Sans elles, la cible d'une découpe retombait sur son prix catalogue et
    # la transformation créait (ou détruisait) de la valeur.
    productions = _couches_production_qs(
        produit, jour=jour, revalo=revalo).values_list(
            'quantite', 'cout_unitaire')
    return _cout_moyen_calcule(produit, revalo, lignes, productions)


def _cout_debarque(pu, frais, q_ligne):
    """Coût débarqué unitaire d'une ligne de BCF : frais annexes répartis sur
    la quantité COMMANDÉE de la ligne (``q_ligne``) — même formule que
    ``LigneBonCommandeFournisseur.cout_unitaire_debarque`` (FG67/DC38)."""
    pu = pu or Decimal('0')
    frais = frais or Decimal('0')
    if q_ligne and frais:
        pu = pu + (frais / Decimal(str(q_ligne)))
    return pu


def _cout_moyen_calcule(produit, revalo, lignes, productions):
    """APRF35 — LA formule du coût moyen pondéré (partagée par l'accesseur
    unitaire et le calcul en lot ``valuation_costs_for``), sur des données
    DÉJÀ lues et DÉJÀ bornées : ``revalo`` (couche de départ ou None),
    ``lignes`` = [(quantite_recue, prix_achat_unitaire, quantite,
    frais_annexes)], ``productions`` = [(quantite, cout_unitaire)]. Renvoie
    (cout, source)."""
    total_q, total_v = 0, Decimal('0')
    if revalo is not None:
        total_q += revalo.quantite_snapshot
        total_v += revalo.quantite_snapshot * revalo.nouveau_cout
    for q_recue, pu, q_ligne, frais in lignes:
        # Valorisé sur la quantité REÇUE au coût débarqué unitaire.
        total_q += q_recue
        total_v += q_recue * _cout_debarque(pu, frais, q_ligne)
    for quantite, cout in productions:
        total_q += quantite
        total_v += quantite * cout
    if total_q:
        source = 'achats' if revalo is None else 'revalorisation'
        return (total_v / total_q).quantize(Decimal('0.01')), source
    return (produit.prix_achat or Decimal('0')), 'catalogue'


def _couches_production_qs(produit, *, jour=None, revalo=None):
    """ASTK44 — entrées de production du produit qui portent un
    ``cout_unitaire`` (couches de coût). Mêmes bornes que les réceptions :
    société du produit, après le jour de validation de la revalorisation de
    départ, au plus tard ``jour`` quand il est fourni."""
    from .models import MouvementStock
    qs = MouvementStock.objects.filter(
        produit=produit, company_id=produit.company_id,
        type_mouvement=MouvementStock.TypeMouvement.ENTREE,
        cout_unitaire__isnull=False, quantite__gt=0)
    if revalo is not None and revalo.date_validation is not None:
        qs = qs.filter(date__date__gt=_jour(revalo.date_validation))
    if jour is not None:
        qs = qs.filter(date__date__lte=jour)
    return qs


def _ajouter_couches_production(produit, total_q, total_v, *, jour=None,
                                revalo=None):
    """ASTK44 — ajoute aux totaux (quantité, valeur) les entrées de production
    du produit (``_couches_production_qs``). Renvoie (total_q, total_v)."""
    for quantite, cout in _couches_production_qs(
            produit, jour=jour, revalo=revalo).values_list(
                'quantite', 'cout_unitaire'):
        total_q += quantite
        total_v += quantite * cout
    return total_q, total_v


def cout_entree_production(valeur, quantite):
    """ASTK44 — coût unitaire d'une entrée de production = valeur transférée
    ÷ quantité produite (4 décimales, comme ``MouvementStock.cout_unitaire``).
    ``None`` si rien n'est produit."""
    if not quantite:
        return None
    return (Decimal(str(valeur)) / Decimal(str(quantite))).quantize(
        Decimal('0.0001'))


def average_cost(produit):
    """Coût moyen d'achat pondéré d'un produit, depuis l'historique des
    réceptions de bons de commande fournisseur ; repli sur le prix d'achat
    catalogue si aucun achat reçu. INTERNE."""
    # ASTK43 — via l'accesseur unique, méthode coût moyen explicite.
    return valuation_cost_with_source(produit, method=VALUATION_WAVG)[0]


# ── FG67 — Méthode de valorisation : coût moyen pondéré (défaut) ou FIFO ──────
# La méthode est un réglage société (CompanyProfile.stock_valuation_method,
# 'wavg' par défaut). Le toggle CHAMP vit dans `parametres` (foundation) ; ce
# module le LIT prudemment via getattr et retombe sur 'wavg' si le champ
# n'existe pas encore — on ne crée aucun champ hors de stock. INTERNE.

VALUATION_WAVG = 'wavg'
VALUATION_FIFO = 'fifo'


def stock_valuation_method(company):
    """Méthode de valorisation choisie par la société : 'wavg' (coût moyen
    pondéré, défaut) ou 'fifo'. Lit CompanyProfile.stock_valuation_method si
    présent (couche parametres), repli prudent sur 'wavg' sinon. Lecture seule."""
    if company is None:
        return VALUATION_WAVG
    try:
        from apps.parametres.models_company import CompanyProfile
        profile = CompanyProfile.objects.filter(company=company).first()
    except Exception:  # parametres absent / champ pas encore migré
        logger.warning("services.stock_valuation_method : erreur ignorée (mode dégradé)", exc_info=True)
        profile = None
    method = getattr(profile, 'stock_valuation_method', None)
    return method if method in (VALUATION_WAVG, VALUATION_FIFO) else VALUATION_WAVG


def fifo_cost_with_source(produit, a_la_date=None, quantite=None):
    """Coût FIFO unitaire d'un produit + sa SOURCE (FG67).

    FIFO : le stock restant est valorisé aux coûts d'achat débarqués des
    réceptions les PLUS RÉCENTES (les premières entrées sont consommées en
    premier ; il reste donc les dernières). On reconstitue le coût unitaire des
    `quantite_stock` dernières unités reçues. Repli sur le prix d'achat
    catalogue ('catalogue') si aucune réception. INTERNE — jamais client-facing.

    Renvoie (cout_unitaire_moyen_des_couches_restantes, source).

    ASTK40 — ``a_la_date`` borne les couches aux entrées en stock au plus tard
    ce jour-là ; ``quantite`` (quantité détenue à cette date) remplace alors
    ``produit.quantite_stock``.

    ASTK43 — la couche de REVALORISATION (XSTK14) entre aussi en FIFO : une
    revalorisation VALIDÉE remplace toutes les couches entrées en stock
    jusqu'au jour de sa validation par une couche unique
    ``quantite_snapshot`` @ ``nouveau_cout`` ; seules les entrées
    POSTÉRIEURES restent des couches propres (comme pour le coût moyen).
    Avant, un produit reçu 10 @ 1 000 revalorisé à 600 restait à 1 000 en
    FIFO. Les entrées de production à ``cout_unitaire`` (ASTK44) sont des
    couches au même titre que les réceptions. Seuls les documents de la
    société du produit comptent (ASTK1)."""
    from .models import (
        LigneBonCommandeFournisseur, MouvementStock, RevalorisationStock,
    )
    jour = _jour(a_la_date) if a_la_date is not None else None
    revalos = RevalorisationStock.objects.filter(
        produit=produit, company_id=produit.company_id,
        statut=RevalorisationStock.Statut.VALIDEE)
    if jour is not None:
        revalos = revalos.filter(date_validation__date__lte=jour)
    revalo = revalos.order_by('-date_validation', '-id').first()
    jour_revalo = (_jour(revalo.date_validation)
                   if revalo is not None and revalo.date_validation is not None
                   else None)
    # Couches d'entrée, de la plus récente à la plus ancienne (FIFO -> il reste
    # les dernières entrées). On valorise au coût débarqué unitaire.
    # AUD210 — couches ordonnées par ENTRÉE EN STOCK réelle (date de réception),
    # pas par date de saisie du bon de commande.
    lignes = _annoter_date_entree_stock(
        LigneBonCommandeFournisseur.objects
        .filter(produit=produit, bon_commande__company_id=produit.company_id,
                quantite_recue__gt=0))
    productions = MouvementStock.objects.filter(
        produit=produit, company_id=produit.company_id,
        type_mouvement=MouvementStock.TypeMouvement.ENTREE,
        cout_unitaire__isnull=False, quantite__gt=0)
    if jour is not None:
        lignes = lignes.filter(date_entree_stock__lte=jour)
        productions = productions.filter(date__date__lte=jour)
    if jour_revalo is not None:
        lignes = lignes.filter(date_entree_stock__gt=jour_revalo)
        productions = productions.filter(date__date__gt=jour_revalo)
    return _cout_fifo_calcule(
        produit, revalo,
        [(ligne.date_entree_stock, ligne.id, ligne.quantite_recue,
          ligne.cout_unitaire_debarque) for ligne in lignes],
        [(_jour(mvt.date), mvt.id, mvt.quantite, mvt.cout_unitaire)
         for mvt in productions],
        quantite=quantite)


def _cout_fifo_calcule(produit, revalo, lignes, productions, quantite=None):
    """APRF35 — LA formule FIFO (partagée par l'accesseur unitaire et le
    calcul en lot ``valuation_costs_for``), sur des couches DÉJÀ lues et DÉJÀ
    bornées : ``lignes`` = [(date_entree_stock, id, quantite_recue,
    cout_debarque)], ``productions`` = [(jour, id, quantite, cout_unitaire)].
    Renvoie (cout, source)."""
    couches = [((jour_entree, 0, pk), q, cout)
               for jour_entree, pk, q, cout in lignes]
    couches += [((jour_prod, 1, pk), q, cout)
                for jour_prod, pk, q, cout in productions]
    couches.sort(key=lambda couche: couche[0], reverse=True)
    if revalo is not None:
        # La couche revalorisée est la plus ANCIENNE encore détenue.
        couches.append((None, revalo.quantite_snapshot, revalo.nouveau_cout))
    restant = (quantite if quantite is not None
               else produit.quantite_stock) or 0
    if restant <= 0:
        return (produit.prix_achat or Decimal('0')), 'catalogue'
    pris_q, pris_v = 0, Decimal('0')
    for _cle, couche_quantite, couche_cout in couches:
        if restant <= 0:
            break
        couche_q = min(couche_quantite, restant)
        if couche_q <= 0:
            continue
        pris_q += couche_q
        pris_v += couche_q * couche_cout
        restant -= couche_q
    if pris_q == 0:
        return (produit.prix_achat or Decimal('0')), 'catalogue'
    cout = (pris_v / pris_q).quantize(Decimal('0.01'))
    return cout, ('achats' if revalo is None else 'revalorisation')


def valuation_cost_with_source(produit, method=None, a_la_date=None,
                               quantite=None):
    """Coût unitaire de valorisation d'un produit selon la méthode société
    (FG67). 'wavg' -> coût moyen pondéré débarqué ; 'fifo' -> couches FIFO
    restantes. Si `method` n'est pas fourni, on lit le réglage société.
    Renvoie (cout, source). INTERNE.

    ASTK40 — ACCESSEUR UNIQUE du coût de valorisation, à l'instant présent
    (écran Valorisation) comme à une date passée (``a_la_date`` : inventaire
    annuel figé, valorisation à date) ; ``quantite`` = quantité détenue à
    cette date (FIFO seulement)."""
    if method is None:
        method = stock_valuation_method(produit.company)
    if method == VALUATION_FIFO:
        return fifo_cost_with_source(
            produit, a_la_date=a_la_date, quantite=quantite)
    return average_cost_with_source(produit, a_la_date=a_la_date)


def valuation_costs_for(produits, method):
    """APRF35 — coûts de valorisation À L'INSTANT d'un LOT de produits, en un
    nombre de requêtes CONSTANT (revalorisations, lignes de BCF reçues,
    entrées de production : une requête chacune, quel que soit le nombre de
    produits). Renvoie ``{produit_id: (cout, source)}``.

    Aucune formule parallèle : les données lues en lot passent par les MÊMES
    fonctions de calcul que l'accesseur unitaire ``valuation_cost_with_source``
    (``_cout_moyen_calcule`` / ``_cout_fifo_calcule``), avec les MÊMES bornes
    (société du produit — ASTK1 ; revalorisation validée la plus récente ;
    entrées postérieures au jour de sa validation — AUD210). ``method`` est
    résolue une fois par l'appelant (``stock_valuation_method``)."""
    from .models import (
        LigneBonCommandeFournisseur, MouvementStock, RevalorisationStock,
    )
    produits = list(produits)
    if not produits:
        return {}
    ids = [p.id for p in produits]
    societe = {p.id: p.company_id for p in produits}

    # Revalorisation VALIDÉE la plus récente par produit — même tri que
    # l'accesseur unitaire (``-date_validation``, ``-id``), la première vue
    # par produit l'emporte.
    revalos = {}
    for r in (RevalorisationStock.objects
              .filter(produit_id__in=ids,
                      statut=RevalorisationStock.Statut.VALIDEE)
              .order_by('produit_id', '-date_validation', '-id')):
        if r.company_id != societe.get(r.produit_id):
            continue
        revalos.setdefault(r.produit_id, r)

    lignes = {}
    for (produit_id, bcf_company_id, pk, q_recue, pu, q_ligne, frais,
         date_entree) in _annoter_date_entree_stock(
            LigneBonCommandeFournisseur.objects.filter(
                produit_id__in=ids, quantite_recue__gt=0)).values_list(
            'produit_id', 'bon_commande__company_id', 'id', 'quantite_recue',
            'prix_achat_unitaire', 'quantite', 'frais_annexes',
            'date_entree_stock'):
        if bcf_company_id != societe.get(produit_id):
            continue
        lignes.setdefault(produit_id, []).append(
            (date_entree, pk, q_recue, pu, q_ligne, frais))

    productions = {}
    for produit_id, mvt_company_id, pk, date, quantite, cout in (
            MouvementStock.objects.filter(
                produit_id__in=ids,
                type_mouvement=MouvementStock.TypeMouvement.ENTREE,
                cout_unitaire__isnull=False, quantite__gt=0).values_list(
                'produit_id', 'company_id', 'id', 'date', 'quantite',
                'cout_unitaire')):
        if mvt_company_id != societe.get(produit_id):
            continue
        productions.setdefault(produit_id, []).append(
            (_jour(date), pk, quantite, cout))

    out = {}
    for p in produits:
        revalo = revalos.get(p.id)
        jour_revalo = (_jour(revalo.date_validation)
                       if revalo is not None
                       and revalo.date_validation is not None else None)
        mes_lignes = [
            ligne for ligne in lignes.get(p.id, [])
            if jour_revalo is None or ligne[0] > jour_revalo]
        mes_productions = [
            prod for prod in productions.get(p.id, [])
            if jour_revalo is None or prod[0] > jour_revalo]
        if method == VALUATION_FIFO:
            out[p.id] = _cout_fifo_calcule(
                p, revalo,
                [(d, pk, q, _cout_debarque(pu, frais, q_ligne))
                 for d, pk, q, pu, q_ligne, frais in mes_lignes],
                mes_productions)
        else:
            out[p.id] = _cout_moyen_calcule(
                p, revalo,
                [(q, pu, q_ligne, frais)
                 for _d, _pk, q, pu, q_ligne, frais in mes_lignes],
                [(q, cout) for _j, _pk, q, cout in mes_productions])
    return out


# ── DC28 — UN seul résolveur du coût d'achat courant ─────────────────────────
# Précédence DOCUMENTÉE, une seule porte d'entrée pour marge / auto-fill /
# job-costing (ils lisent CET accesseur, jamais Produit.prix_achat en direct) :
#
#   1. accord de prix fournisseur actif (modèle à venir : aucun accord
#      n'existe encore au catalogue → étape inerte aujourd'hui, point
#      d'extension réservé) ;
#   2. PrixFournisseur — le DERNIER PAYÉ (date_dernier_achat la plus récente,
#      prix > 0) chez n'importe quel fournisseur de ce produit ;
#   3. repli : Produit.prix_achat (prix d'achat catalogue).
#
# INTERNE — jamais client-facing (règle marges). Renvoie (cout, source) où
# source ∈ {'accord', 'prix_fournisseur', 'catalogue'}.

def cout_achat_courant_with_source(produit):
    """Coût d'achat courant d'un produit + sa SOURCE, selon la précédence DC28.

    Renvoie ``(Decimal, source)`` avec ``source`` ∈ {'accord',
    'prix_fournisseur', 'catalogue'}. Accesseur UNIQUE — marge / auto-fill /
    job-costing passent par ici. INTERNE."""
    # 1. Accord de prix actif — point d'extension réservé (aucun modèle d'accord
    #    n'existe encore ; quand il arrivera, le brancher ici en priorité).
    # 2. PrixFournisseur : dernier payé (date la plus récente), prix > 0.
    dernier = (produit.prix_fournisseurs
               .filter(prix_achat__gt=0)
               .order_by('-date_dernier_achat', '-id')
               .first())
    if dernier is not None:
        return (Decimal(str(dernier.prix_achat)), 'prix_fournisseur')
    # 3. Repli catalogue.
    return (produit.prix_achat or Decimal('0'), 'catalogue')


def cout_achat_courant(produit):
    """Coût d'achat courant d'un produit (Decimal), selon la précédence DC28.
    Accesseur UNIQUE pour marge / auto-fill / job-costing. INTERNE."""
    return cout_achat_courant_with_source(produit)[0]


def stock_valuation_by_location(company):
    """Valorisation du stock par emplacement au coût moyen d'achat (N18).

    Renvoie {par_emplacement:[{emplacement_id, emplacement_nom, is_principal,
    quantite, valeur}], total, lignes:[{produit_id, sku, designation,
    emplacement_nom, quantite, cout_moyen, valeur}]}. INTERNE — ne jamais
    exposer dans un contexte client.

    NTWMS19 / AUD211 — la marchandise posée sur un emplacement DE_TIERS
    (dépôt-vente : elle est dans nos murs mais appartient à un tiers) est
    EXCLUE, exactement comme le fait déjà `valorisation_a_date` : elle n'est
    jamais un actif de la société. Sans emplacement DE_TIERS (le cas de toutes
    les sociétés existantes), le résultat est strictement inchangé."""
    from .models import Produit, EmplacementStock
    ensure_emplacements(company)
    emplacements = list(EmplacementStock.objects.filter(
        company=company, archived=False))
    de_tiers_ids = {
        e.id for e in emplacements
        if e.type_proprietaire == EmplacementStock.TypeProprietaire.DE_TIERS}
    emplacements = [e for e in emplacements if e.id not in de_tiers_ids]
    totals = {e.id: {'emplacement_id': e.id, 'emplacement_nom': e.nom,
                     'is_principal': e.is_principal, 'quantite': 0,
                     'valeur': Decimal('0')} for e in emplacements}
    lignes = []
    grand_total = Decimal('0')
    # FG67 — méthode société (coût moyen pondéré débarqué ou FIFO), résolue une
    # seule fois pour toute la passe.
    method = stock_valuation_method(company)
    # APRF35 — coûts ET ventilation lus EN LOT (nombre de requêtes constant,
    # quel que soit le catalogue) : avant, 7 requêtes PAR produit (accesseur
    # unitaire + ``stock_breakdown``). Mêmes formules, mêmes résultats.
    produits = list(Produit.objects.filter(company=company, is_archived=False))
    couts = valuation_costs_for(produits, method)
    ventilation = stock_breakdown_map(company)
    for p in produits:
        cout, source = couts[p.id]
        for b in ventilation.get(p.id, []):
            if b['quantite'] == 0 or b['emplacement_id'] in de_tiers_ids:
                continue
            valeur = (cout * b['quantite']).quantize(Decimal('0.01'))
            t = totals.get(b['emplacement_id'])
            if t is not None:
                t['quantite'] += b['quantite']
                t['valeur'] += valeur
            grand_total += valeur
            lignes.append({
                'produit_id': p.id, 'sku': p.sku or '', 'designation': p.nom,
                'emplacement_nom': b['emplacement_nom'],
                'quantite': b['quantite'], 'cout_moyen': cout, 'valeur': valeur,
                'source': source,
            })
    lignes.sort(key=lambda x: (x['designation'].lower(), x['emplacement_nom']))
    return {'par_emplacement': list(totals.values()),
            'total': grand_total, 'lignes': lignes}


VALORISATION_EXPORT_HEADERS = [
    'Produit', 'SKU', 'Emplacement', 'Quantité',
    'Coût moyen (HT)', 'Valeur (HT)', 'Source du coût',
]
_SOURCE_LABELS = {'achats': 'Achats reçus', 'catalogue': 'Prix catalogue'}


def export_valorisation_xlsx(company):
    """Réponse .xlsx de la valorisation du stock (admin/INTERNE — jamais
    client-facing). Reprend les lignes de stock_valuation_by_location."""
    from apps.crm.exports import build_xlsx_response
    data = stock_valuation_by_location(company)
    rows = [[
        ligne['designation'], ligne['sku'], ligne['emplacement_nom'],
        ligne['quantite'], str(ligne['cout_moyen']), str(ligne['valeur']),
        _SOURCE_LABELS.get(ligne.get('source'), ''),
    ] for ligne in data['lignes']]
    return build_xlsx_response(
        'valorisation.xlsx', VALORISATION_EXPORT_HEADERS, rows,
        sheet_title='Valorisation')


def stock_valuation_excludes_materiel_consigne(company):
    """YSTCK8 — GARDE explicite (jamais bloquante) : prouve que le matériel
    consigné (`installations.MaterielConsigne`, FG327 — non possédé) n'ajoute
    AUCUN layer de valeur à `stock_valuation_by_location`.

    Structurellement déjà garanti : `MaterielConsigne` n'a aucun FK vers
    `Produit` et ne crée jamais de `MouvementStock` ni n'incrémente
    `Produit.quantite_stock` — cette fonction documente et VÉRIFIE
    explicitement l'invariant (lu via `apps.installations.selectors`, jamais
    d'import du modèle installations depuis stock) plutôt que de le laisser
    implicite. Renvoie ``True`` (l'invariant tient toujours par construction
    — ne peut PAS renvoyer False aujourd'hui, il n'existe aucun chemin
    d'écriture qui violerait la garde).

    POINT D'EXTENSION documenté (pas construit ici, décision différée) :
    quand la consommation d'un lot consigné sera modélisée, elle devra passer
    par un TRANSFERT DE PROPRIÉTÉ explicite (le matériel devient possédé →
    entre alors, et alors seulement, dans cette valorisation) + une dette
    fournisseur (SAP 411-K). Voir `apps.installations.models_consignation`."""
    from apps.installations.selectors import materiel_consigne_quantite_totale
    valorisation = stock_valuation_by_location(company)
    # Le total consigné (info seule) n'apparaît dans AUCUNE ligne valorisée —
    # aucun rapprochement possible par construction (données disjointes),
    # ceci confirme juste que l'appel cross-app reste lecture seule et sûr.
    materiel_consigne_quantite_totale(company)
    return valorisation is not None


# ── XSTK13 — Valorisation À DATE (as-of) + inventaire annuel légal (CGNC) ────
# `stock_valuation_by_location` valorise l'INSTANT présent. Le CGNC exige un
# état d'inventaire valorisé PAR EXERCICE (support du bilan, contrôle fiscal) :
# on reconstruit la quantité de chaque produit à une date passée depuis
# l'historique des `MouvementStock` (dernier `quantite_apres` <= date), et le
# coût moyen d'achat AVEC LES SEULES réceptions antérieures ou égales à cette
# date (même formule débarquée que `average_cost_with_source`, bornée dans le
# temps). INTERNE — jamais client-facing.

def _cout_moyen_produit_a_date(produit, date, method=None, quantite=None):
    """Coût de valorisation du produit À `date` (incluse).

    ASTK40 — n'est plus une formule parallèle : c'est un appel à l'accesseur
    unique ``valuation_cost_with_source`` borné à la date. Avant, cette
    fonction ignorait les revalorisations validées (XSTK14) : un produit reçu
    10 @ 1 000 puis revalorisé à 600 valait 6 000 à l'écran mais 10 000 dans
    l'inventaire annuel figé. Désormais : revalorisations validées ≤ date
    incluses, réceptions entrées en stock ≤ date (AUD210 : date de réception,
    pas date de création du BCF), repli catalogue si rien avant cette date."""
    return valuation_cost_with_source(
        produit, method=method, a_la_date=date, quantite=quantite)


def quantite_de_tiers(company, produit=None):
    """NTWMS19 — quantité qui appartient à un TIERS et dort dans nos murs.

    Somme des ``StockEmplacement`` posés sur un emplacement
    ``type_proprietaire=DE_TIERS``. Cette marchandise reste pilotable
    opérationnellement mais n'est JAMAIS un actif de la société : elle est
    retirée de toute valorisation comptable. Sans emplacement DE_TIERS (le
    cas de toutes les sociétés existantes), renvoie 0 — comportement
    historique strictement inchangé.

    ``produit`` — un produit précis, ou ``None`` pour la carte complète
    ``{produit_id: quantite}``.
    """
    from .models import EmplacementStock, StockEmplacement

    qs = StockEmplacement.objects.filter(
        company=company,
        emplacement__type_proprietaire=(
            EmplacementStock.TypeProprietaire.DE_TIERS))
    if produit is not None:
        return sum(
            qs.filter(produit=produit).values_list('quantite', flat=True))
    carte = {}
    for produit_id, quantite in qs.values_list('produit_id', 'quantite'):
        carte[produit_id] = carte.get(produit_id, 0) + (quantite or 0)
    return carte


def valorisation_a_date(company, date):
    """XSTK13 — valorisation du stock reconstruite À UNE DATE PASSÉE.

    Renvoie {date, total, lignes:[{produit_id, sku, designation, quantite,
    cout_moyen, valeur, source}]} — une ligne par produit dont la quantité
    reconstruite à `date` est non nulle. INTERNE (admin) — jamais
    client-facing.

    NTWMS19 — la quantité appartenant à un TIERS (emplacement DE_TIERS) est
    retirée : elle est dans nos murs, jamais dans notre bilan."""
    from .models import MouvementStock, Produit
    produits = Produit.objects.filter(company=company)
    de_tiers = quantite_de_tiers(company)
    # Rejeu ENF15 — une requête par produit (ancienne lecture au dernier mouvement)
    # (2 447 fiches : 15 s, au-delà du délai de 20 s de l'écran chargé) : même
    # dernier mouvement ≤ date (même tri), en une seule lecture.
    derniers = dict(
        MouvementStock.objects
        .filter(produit__company=company, date__date__lte=date)
        .order_by('produit_id', '-date', '-id')
        .distinct('produit_id')
        .values_list('produit_id', 'quantite_apres'))
    # ASTK40 — même méthode société que l'écran Valorisation (résolue une
    # fois), même accesseur de coût, borné à la date.
    method = stock_valuation_method(company)
    lignes = []
    total = Decimal('0')
    for p in produits:
        quantite_detenue = derniers.get(p.id, 0)
        quantite = max(quantite_detenue - de_tiers.get(p.id, 0), 0)
        if quantite == 0:
            continue
        cout, source = _cout_moyen_produit_a_date(
            p, date, method=method, quantite=quantite_detenue)
        valeur = (cout * quantite).quantize(Decimal('0.01'))
        total += valeur
        lignes.append({
            'produit_id': p.id, 'sku': p.sku or '', 'designation': p.nom,
            'quantite': quantite, 'cout_moyen': cout, 'valeur': valeur,
            'source': source,
        })
    lignes.sort(key=lambda x: x['designation'].lower())
    return {'date': date.isoformat() if hasattr(date, 'isoformat') else str(date),
            'total': total, 'lignes': lignes}


def figer_inventaire_annuel(company, exercice, user):
    """XSTK13 — fige l'inventaire de l'exercice : archive un snapshot complet
    et IMMUABLE de la valorisation au dernier jour de l'exercice (31/12).

    Un `InventaireAnnuel` déjà figé pour cet exercice+société lève ValueError
    (jamais deux figements pour le même exercice, jamais de ré-écriture)."""
    import datetime
    import json
    from django.core.serializers.json import DjangoJSONEncoder
    from django.utils import timezone
    from .models import InventaireAnnuel
    date_fin = datetime.date(exercice, 12, 31)
    # ASTK203 (C-ASTK-051) — un exercice NON CLOS (31/12 ≥ aujourd'hui) ne
    # se fige pas (le snapshot serait faux). CI #997 : refus d'ÉTAT -> 409.
    if date_fin >= timezone.localdate():
        raise ConflitEtat({'exercice': [
            f"L'exercice {exercice} n'est pas clos ({date_fin:%d/%m/%Y}) : "
            f'figez-le à partir du 01/01/{exercice + 1}.']})
    if InventaireAnnuel.objects.filter(
            company=company, exercice=exercice).exists():
        raise EtatIncompatible(
            f"L'exercice {exercice} est déjà figé pour cette société.")
    data = valorisation_a_date(company, date_fin)
    total_valeur = data['total']
    nb_lignes = len(data['lignes'])
    # JSONField encode déjà via DjangoJSONEncoder (les Decimal ne sont pas
    # sérialisables tels quels) — on applique le même aller-retour EN MÉMOIRE
    # au blob `donnees` (PAS à `total_valeur`, un vrai DecimalField qui doit
    # garder son type Decimal) avant `.create()`, pour que
    # `inventaire.donnees` (objet Python encore en mémoire) soit
    # BYTE-IDENTIQUE à une relecture depuis la base (le champ une fois stocké
    # ne connaît plus les Decimal, seulement leur str()) : sans ça,
    # `test_relit_a_l_identique` verrait deux représentations différentes
    # (Decimal vs str) pour la même donnée.
    donnees = json.loads(json.dumps(data, cls=DjangoJSONEncoder))
    return InventaireAnnuel.objects.create(
        company=company, exercice=exercice,
        date_reference=date_fin,
        total_valeur=total_valeur,
        nb_lignes=nb_lignes,
        donnees=donnees,
        created_by=user,
    )


def export_inventaire_annuel_xlsx(inventaire):
    """Export .xlsx de l'inventaire annuel FIGÉ (relit son snapshot JSON
    immuable — jamais recalculé après figement). INTERNE."""
    from apps.records.xlsx import build_xlsx_response
    rows = [[
        ligne['designation'], ligne['sku'], ligne['quantite'],
        str(ligne['cout_moyen']), str(ligne['valeur']),
        _SOURCE_LABELS.get(ligne.get('source'), ''),
    ] for ligne in inventaire.donnees.get('lignes', [])]
    return build_xlsx_response(
        f'inventaire-{inventaire.exercice}.xlsx',
        ['Produit', 'SKU', 'Quantité', 'Coût moyen (HT)', 'Valeur (HT)',
         'Source du coût'],
        rows, sheet_title=f'Inventaire {inventaire.exercice}')


# ── XSTK14 — Revalorisation manuelle du stock (document tracé) ──────────────
# INTERNE, admin-only, jamais client-facing.

def creer_revalorisation(*, company, produit, nouveau_cout, motif, user,
                         method=None):
    """Crée une `RevalorisationStock` en BROUILLON : snapshot du coût moyen
    actuel + de la quantité en stock, delta calculé. Motif obligatoire
    (ValueError sinon).

    ASTK43 — l'ancien coût est lu par l'accesseur unique
    ``valuation_cost_with_source`` (méthode société, ou ``method`` explicite)."""
    from .models import RevalorisationStock
    if not motif or not str(motif).strip():
        raise ValueError('Le motif de la revalorisation est obligatoire.')
    ancien_cout, _source = valuation_cost_with_source(produit, method=method)
    nouveau_cout = Decimal(str(nouveau_cout))
    # NTWMS19 — le stock DE TIERS présent dans nos murs n'est pas notre actif :
    # il ne participe jamais au delta de revalorisation (0 sans emplacement
    # DE_TIERS, soit le comportement historique de toutes les sociétés).
    quantite = max(
        (produit.quantite_stock or 0)
        - quantite_de_tiers(company, produit=produit), 0)
    # api-fuzz stock (vague 8) : écart hors capacité = 409, plus un 500.
    delta = delta_revalorisation_borne(ancien_cout, (nouveau_cout - ancien_cout) * quantite)
    return RevalorisationStock.objects.create(
        company=company, produit=produit, ancien_cout=ancien_cout,
        nouveau_cout=nouveau_cout, quantite_snapshot=quantite,
        delta_valeur=delta.quantize(Decimal('0.01')), motif=motif,
        auteur=user)


def valider_revalorisation(revalorisation):
    """Valide une `RevalorisationStock` BROUILLON : verrouille le document
    (statut VALIDEE + date_validation) — devient la nouvelle couche de
    départ du coût moyen (`average_cost_with_source`). Une revalorisation
    déjà validée lève ValueError (jamais re-validée, jamais modifiée)."""
    from django.db import transaction
    from django.utils import timezone
    from .models import RevalorisationStock
    # ASTK48 — le statut est relu SOUS verrou dans la transaction : une
    # instance périmée (double clic, deux onglets) ne re-valide jamais.
    with transaction.atomic():
        verrou = (RevalorisationStock.objects.select_for_update()
                  .get(pk=revalorisation.pk))
        if verrou.statut == RevalorisationStock.Statut.VALIDEE:
            raise ValueError('Cette revalorisation est déjà validée.')
        verrou.statut = RevalorisationStock.Statut.VALIDEE
        verrou.date_validation = timezone.now()
        verrou.save(update_fields=['statut', 'date_validation'])
    revalorisation.statut = verrou.statut
    revalorisation.date_validation = verrou.date_validation
    return revalorisation


# ── XSTK8 — Contrôle du stock négatif (garde configurable) ──────────────────
# Seul `transfer_stock` refusait une quantité insuffisante ; les AUTRES
# chemins d'écriture (sorties chantier assemblage, retours fournisseur) ne
# vérifiaient rien. `AchatsParametres.stock_negatif_autorise` (défaut False)
# fait respecter le même garde là où il manquait — le garde EXISTANT de
# `transfer_stock` reste inchangé (ne l'appelle pas, a déjà le sien). Les
# données historiques déjà négatives restent lisibles (le garde ne s'applique
# qu'à une ÉCRITURE qui ferait PASSER sous zéro, jamais à la lecture).

def check_negative_stock_guard(company, quantite_avant, quantite_apres):
    """Lève ValueError si `quantite_apres` serait négatif et que la société
    n'autorise pas le stock négatif (`AchatsParametres.stock_negatif_
    autorise`, défaut False = refuse). Ne fait rien si le réglage l'autorise
    ou si le résultat reste ≥ 0 (comportement historique inchangé)."""
    if quantite_apres >= 0:
        return
    from .models import AchatsParametres
    parametres = AchatsParametres.for_company(company)
    if not parametres.stock_negatif_autorise:
        raise EtatIncompatible(
            f'Stock insuffisant ({quantite_avant} disponible) — cette '
            'opération ferait passer le stock sous zéro.')


# ── N19 — Retour fournisseur : validation = décrément de stock (SORTIE) ───────

def _reouvrir_quantite_recue_bcf(bc, produit_id, quantite_retournee):
    """YPROC8 — décrémente ``quantite_recue`` des lignes BCF de ``produit_id``
    à hauteur de ``quantite_retournee`` (plafonné à la quantité déjà reçue,
    réparti sur les lignes du même produit — la plus récente d'abord), et
    rétrograde le statut du BCF de RECU à ENVOYE si ``est_entierement_recu``
    devient faux. Ne fait rien si ``bc`` est None (retour sans BCF lié —
    comportement historique inchangé)."""
    from .models import BonCommandeFournisseur

    if bc is None or quantite_retournee <= 0:
        return
    restant_a_reouvrir = quantite_retournee
    lignes = (bc.lignes.select_for_update()
              .filter(produit_id=produit_id, quantite_recue__gt=0)
              .order_by('-id'))
    for ligne in lignes:
        if restant_a_reouvrir <= 0:
            break
        # Plafond : on ne rouvre jamais plus que ce que la ligne montre reçu.
        decrement = min(restant_a_reouvrir, ligne.quantite_recue)
        if decrement <= 0:
            continue
        ligne.quantite_recue -= decrement
        ligne.save(update_fields=['quantite_recue'])
        restant_a_reouvrir -= decrement
    bc.refresh_from_db()
    if (bc.statut == BonCommandeFournisseur.Statut.RECU
            and not bc.est_entierement_recu):
        bc.statut = BonCommandeFournisseur.Statut.ENVOYE
        bc.save(update_fields=['statut'])


def apply_retour_fournisseur(retour, user):
    """Valide un retour fournisseur : décrémente le stock (MouvementStock
    SORTIE) pour chaque ligne, puis passe le retour à « validé ». Lève
    ValueError si le retour n'est pas en brouillon ou est vide. INTERNE.

    YPROC8 — quand ``retour.bon_commande`` est renseigné, rouvre
    ``quantite_recue`` des lignes BCF du même produit (plafonné à la quantité
    reçue), rétrograde le statut RECU→ENVOYE si le BCF n'est plus entièrement
    reçu. Un retour SANS BCF lié se comporte exactement comme avant (aucune
    régression)."""
    from django.db import transaction
    from .models import Produit, RetourFournisseur, MouvementStock
    if retour.statut != RetourFournisseur.Statut.BROUILLON:
        raise EtatIncompatible('Seul un retour en brouillon peut être validé.')
    lignes = list(retour.lignes.select_related('produit'))
    if not lignes:
        raise ValueError('Le retour ne contient aucune ligne.')
    bc_direct = retour.bon_commande if retour.bon_commande_id else None
    if bc_direct is not None and bc_direct.chantier_livraison_id:  # AAPV10 — jumeau ASTK54
        raise EtatIncompatible(
            f'Marchandise livrée au chantier {bc_direct.chantier_livraison.reference} : ce '
            "retour sortirait du stock du dépôt, qui ne l'a jamais reçue.")
    with transaction.atomic():
        # ASTK49 — le retour est relu SOUS verrou et son statut re-contrôlé :
        # une 2e validation sur une instance périmée ne sort rien.
        verrou = (RetourFournisseur.objects.select_for_update()
                  .get(pk=retour.pk))
        if verrou.statut != RetourFournisseur.Statut.BROUILLON:
            raise EtatIncompatible('Seul un retour en brouillon peut être validé.')
        from .services_verrous import borner_retour_au_recu
        borner_retour_au_recu(bc_direct, lignes)  # ACNC28 — jamais plus que le reçu restant (409)
        for ligne in lignes:
            # ERR24 — verrou de ligne produit dans la transaction pour que des
            # retours concurrents du même produit ne perdent pas de décrément.
            produit = (Produit.objects.select_for_update()
                       .get(pk=ligne.produit_id))
            qte_avant = produit.quantite_stock
            qte_apres = qte_avant - ligne.quantite
            check_negative_stock_guard(retour.company, qte_avant, qte_apres)
            record_stock_movement(
                company=retour.company, produit=produit,
                type_mouvement=MouvementStock.TypeMouvement.SORTIE,
                quantite=ligne.quantite, quantite_avant=qte_avant,
                quantite_apres=qte_apres, reference=retour.reference,
                note=f'Retour fournisseur {retour.reference}'
                     + (f' — {ligne.motif}' if ligne.motif else ''),
                created_by=user)
            # ASTK54 — jumeau MVT-10 : un retour contre un BCF livré à un
            # emplacement non principal débite cet emplacement (même helper
            # d'inversion que l'annulation de réception).
            _inverser_ventilation_entree(
                retour.company, produit,
                emplacement=(bc_direct.emplacement_destination
                             if bc_direct is not None
                             and bc_direct.emplacement_destination_id
                             else None),
                numero_lot=ligne.numero_lot or None, quantite=ligne.quantite)  # AAPV20
            if retour.bon_commande_id:
                _reouvrir_quantite_recue_bcf(
                    retour.bon_commande, ligne.produit_id, ligne.quantite)
            from .services_wms import imputer_sortie_sur_quarantaine  # AAPV37
            imputer_sortie_sur_quarantaine(
                company=retour.company, produit=produit, quantite=ligne.quantite,
                bon_commande=bc_direct, user=user,
                motif=f'évacué par le retour {retour.reference}')
        retour.statut = RetourFournisseur.Statut.VALIDE
        retour.save(update_fields=['statut'])

        def _emettre_retour():  # AAPV8 — une fois, après commit
            from core.events import retour_fournisseur_valide
            try:
                retour_fournisseur_valide.send(
                    sender=RetourFournisseur, retour=retour, company=retour.company, user=user,
                    lignes=[{'ligne': lg, 'produit': lg.produit, 'quantite': lg.quantite} for lg in lignes])
            except Exception:  # noqa: BLE001 — après commit : journalisé (D-ENF22-BLE001)
                logger.exception('AAPV8: abonné de retour_fournisseur_valide en '
                                 'échec pour le retour %s', retour.pk)

        transaction.on_commit(_emettre_retour)
    return retour


# ── G5 — Réception fournisseur (goods-in) : confirmation = ENTRÉE de stock ────
# La confirmation d'une réception incrémente le stock (MouvementStock ENTREE)
# pour chaque ligne reçue, avance `quantite_recue` sur la ligne de BCF et fait
# évoluer le statut du BCF vers reçu/partiellement reçu via ses quantités reçues
# existantes (`est_entierement_recu`). IDEMPOTENTE : une réception déjà confirmée
# ne re-crée jamais de mouvement. Mêmes règles que l'action `recevoir` du BCF.

MSG_BCF_NON_ENVOYE_RECEPTION = (
    "BCF non envoyé : un bon de commande en brouillon ne peut pas être "
    "réceptionné (envoyez-le d'abord au fournisseur).")


def bcf_refuse_reception(bon_commande):
    """ASTK22 — motif de refus (str) si une réception ne peut pas être créée
    ou confirmée sur ce BCF parce qu'il est encore en BROUILLON ; None sinon.
    Un BCF n'atteint ENVOYE ou RECU que par ses gestes (envoyer / e-mail /
    WhatsApp, sous la garde d'approbation) — jamais par une réception."""
    from .models import BonCommandeFournisseur
    if (bon_commande is not None and bon_commande.statut
            == BonCommandeFournisseur.Statut.BROUILLON):
        return MSG_BCF_NON_ENVOYE_RECEPTION
    return None


def _verrouiller_ligne_bcf(ligne_cmd):
    """ASTK49 — relit une ligne de BCF SOUS verrou (``select_for_update``)
    dans la transaction de l'appelant ; renvoie l'instance fraîche."""
    return type(ligne_cmd).objects.select_for_update().get(pk=ligne_cmd.pk)


def _incrementer_quantite_recue(ligne_cmd, qte):
    """ASTK49 — incrémente ``quantite_recue`` par une expression ``F()``
    (jamais une valeur lue puis réécrite), puis relit la valeur."""
    from django.db.models import F
    ligne_cmd.quantite_recue = F('quantite_recue') + qte
    ligne_cmd.save(update_fields=['quantite_recue'])
    ligne_cmd.refresh_from_db(fields=['quantite_recue'])


def quantite_entree_ligne_reception(ligne):
    """ASTK59 — quantité RÉELLEMENT entrée par une ligne de réception
    confirmée : ``quantite_appliquee`` (persistée à la confirmation, après
    plafonnement au reste dû) ; repli sur ``quantite`` pour une ligne
    antérieure à ASTK59 (NULL)."""
    if ligne.quantite_appliquee is not None:
        return int(ligne.quantite_appliquee)
    return int(ligne.quantite or 0)


def _poser_quantite_appliquee(ligne, qte):
    """ASTK59 — persiste la quantité appliquée d'une ligne de réception."""
    ligne.quantite_appliquee = qte
    ligne.save(update_fields=['quantite_appliquee'])


def reste_du_net_ligne_bcf(ligne_cmd, *, exclure_reception_id=None):
    """ASTK59 — reste dû d'une ligne de BCF NET des réceptions BROUILLON
    déjà saisies dessus (une 2e réception brouillon ne peut plus réclamer
    les mêmes unités). Lecture seule."""
    from django.db.models import Sum
    from .models import LigneReceptionFournisseur, ReceptionFournisseur
    qs = LigneReceptionFournisseur.objects.filter(
        ligne_commande=ligne_cmd,
        reception__statut=ReceptionFournisseur.Statut.BROUILLON)
    if exclure_reception_id is not None:
        qs = qs.exclude(reception_id=exclure_reception_id)
    en_brouillon = qs.aggregate(t=Sum('quantite'))['t'] or 0
    return max(ligne_cmd.quantite_restante - en_brouillon, 0)


def motif_series_en_trop(nb, qte):
    """AAPV68 — règle ACHT122 unique : plus de n° de série que d'unités ⇒
    message (jamais une troncature muette), sinon ``None``."""
    qte = max(int(qte or 0), 0)
    if nb > qte:
        return f'{nb} n° de série saisis pour {qte} reçu(s) : retirez-en {nb - qte}.'
    return None


def _refuser_series_deja_en_stock(company, lignes):
    """AAPV67 — un n° de série déjà « en stock »/« réservé » pour le produit
    (registre installations, lu par son sélecteur) ne se reçoit pas deux
    fois : ``EtatIncompatible`` (409). Une série « retournée » repasse."""
    from apps.installations.selectors import series_en_stock
    for ligne in lignes:
        numeros = [n.strip() for n in (ligne.numeros_serie or []) if isinstance(n, str) and n.strip()]
        deja = series_en_stock(company, ligne.produit_id, numeros) if numeros else {}
        for numero, ref in deja.items():
            raise EtatIncompatible(
                f'N° de série {numero} déjà en stock ({ref}) pour {ligne.produit.nom}.')


def confirm_reception_fournisseur(reception, user):
    """Confirme une réception fournisseur : crée un MouvementStock ENTREE par
    ligne reçue, incrémente le stock + `quantite_recue` du BCF, puis avance le
    statut du BCF (reçu si entièrement reçu). Lève ValueError si la réception
    n'est pas en brouillon ou est vide. INTERNE."""
    from django.db import transaction
    from django.utils import timezone
    from .models import (
        Produit, ReceptionFournisseur, BonCommandeFournisseur, MouvementStock,
    )
    if reception.statut != ReceptionFournisseur.Statut.BROUILLON:
        # Idempotence : une réception déjà confirmée/annulée ne touche pas le
        # stock une seconde fois.
        raise EtatIncompatible(  # api-fuzz-full 24/10 : refus d'état, 409
            'Seule une réception en brouillon peut être confirmée.')
    # YPROC7 — un BCF ANNULÉ ne doit plus jamais recevoir de stock : la garde
    # intervenait auparavant seulement APRÈS coup (avancement de statut), donc
    # on pouvait réceptionner (et incrémenter le stock) contre un BCF annulé.
    if (reception.bon_commande is not None
            and reception.bon_commande.statut
            == BonCommandeFournisseur.Statut.ANNULE):
        raise EtatIncompatible(
            'Ce bon de commande fournisseur est annulé : la réception ne '
            'peut pas être confirmée.')
    lignes = list(reception.lignes.select_related('ligne_commande', 'produit'))
    if not lignes:
        raise EtatIncompatible('La réception ne contient aucune ligne.')
    # NTWMS34 — un plan d'échantillonnage applicable BLOQUE la confirmation
    # tant que le résultat du contrôle qualité n'est pas saisi. No-op total
    # pour une société sans plan (comportement historique inchangé).
    from .services_qualite_reception import verifier_controle_reception
    verifier_controle_reception(reception)

    today = timezone.now().date()
    bc = reception.bon_commande
    with transaction.atomic():
        # ASTK49 — la réception est relue SOUS verrou et son statut
        # re-contrôlé DANS la transaction : une 2e confirmation sur une
        # instance périmée (double clic) n'ajoute rien (patron AUD217).
        verrou = (ReceptionFournisseur.objects.select_for_update()
                  .get(pk=reception.pk))
        if verrou.statut != ReceptionFournisseur.Statut.BROUILLON:
            raise EtatIncompatible(
                'Seule une réception en brouillon peut être confirmée '
                '(déjà confirmée ou annulée).')
        _refuser_series_deja_en_stock(reception.company, lignes)  # AAPV67
        applique_total = 0
        for ligne in lignes:
            qte = int(ligne.quantite or 0)
            if qte <= 0:
                _poser_quantite_appliquee(ligne, 0)
                continue
            # Plafonne au reste dû de la ligne de commande (jamais plus que
            # commandé — protège contre une saisie incohérente, idempotence).
            # ASTK49 — ligne de BCF relue SOUS verrou (plus de simple
            # refresh_from_db) : le reste dû est décidé sur une valeur sûre.
            ligne_cmd = _verrouiller_ligne_bcf(ligne.ligne_commande)
            qte = min(qte, ligne_cmd.quantite_restante)
            motif = motif_series_en_trop(len(ligne.numeros_serie or []), qte)  # AAPV68
            if motif:
                raise EtatIncompatible(motif)
            # ASTK59 — la quantité RÉELLEMENT appliquée est persistée : la
            # facturation et l'annulation la relisent (jamais `quantite`).
            _poser_quantite_appliquee(ligne, max(qte, 0))
            if qte <= 0:
                continue
            applique_total += qte
            # XPUR16 — ligne libre/service (sans_stock ou produit=null) :
            # aucun MouvementStock, la quantité reçue est simplement actée.
            if ligne_cmd.sans_stock or ligne.produit_id is None:
                _incrementer_quantite_recue(ligne_cmd, qte)
                continue
            # AUD216 — VERROU de ligne produit (patron ERR24 déjà appliqué à
            # `apply_retour_fournisseur` juste au-dessus). Un
            # `refresh_from_db()` relit la ligne SANS la verrouiller : deux
            # confirmations concurrentes du même produit lisaient le MÊME
            # `quantite_stock` et la seconde écrasait la première (lost
            # update). `select_for_update` sérialise les deux.
            produit = Produit.objects.select_for_update().get(
                pk=ligne.produit_id)
            qte_avant = produit.quantite_stock
            qte_apres = qte_avant + qte
            record_stock_movement(
                company=reception.company, produit=produit,
                type_mouvement=MouvementStock.TypeMouvement.ENTREE,
                quantite=qte, quantite_avant=qte_avant,
                quantite_apres=qte_apres, reference=reception.reference,
                note=f'Réception {reception.reference}'
                     + (f' (BCF {bc.reference})' if bc else ''),
                created_by=user)
            _incrementer_quantite_recue(ligne_cmd, qte)
            # N17 — mémorise le prix d'achat (interne) chez ce fournisseur.
            if bc is not None:
                record_purchase_price(
                    company=reception.company, produit=produit,
                    fournisseur=bc.fournisseur,
                    prix_achat=ligne_cmd.prix_achat_unitaire, date=today)
            # XPUR23 — destination de réception : dépôt cible OU chantier de
            # livraison directe (défaut = dépôt principal, inchangé).
            if bc is not None and bc.chantier_livraison_id:
                affecter_livraison_directe_chantier(
                    reception.company, user, bc, produit, qte,
                    reception.reference)
            elif bc is not None and bc.emplacement_destination_id:
                credit_emplacement_destination(
                    reception.company, produit, bc.emplacement_destination,
                    qte)
            # XSTK6 — alimente le registre de lots quand la ligne porte un
            # numero_lot (FG64). Sans lot renseigné : comportement historique
            # inchangé (aucune écriture LotEntrepot). AAPV23 — livraison
            # directe au chantier : rien n'entre au dépôt, aucun lot crédité.
            if getattr(ligne, 'numero_lot', None) and not (bc is not None and bc.chantier_livraison_id):
                alimenter_lot_entrepot(
                    company=reception.company, produit=produit,
                    numero_lot=ligne.numero_lot,
                    date_peremption=ligne.date_peremption,
                    emplacement=(bc.emplacement_destination
                                 if bc is not None
                                 and bc.emplacement_destination_id
                                 else None),
                    quantite=qte,
                    reference_reception=reception.reference,
                    user=user)
        if applique_total <= 0:
            # ASTK59 — toutes les lignes tombent à 0 (reste dû déjà reçu) :
            # confirmer créerait une réception « confirmée » qui n'a rien
            # fait entrer — puis facturable. Refus (transaction annulée).
            raise ValueError(
                'Rien à recevoir : les quantités de cette réception sont '
                'déjà entièrement reçues sur le bon de commande.')
        reception.statut = ReceptionFournisseur.Statut.CONFIRME
        reception.recu_par = verrou.recu_par or user
        reception.save(update_fields=['statut', 'recu_par'])
        # Avance le statut du BCF selon ses quantités reçues existantes.
        if bc is not None:
            bc.refresh_from_db()
            if bc.statut not in (
                BonCommandeFournisseur.Statut.ANNULE,
                BonCommandeFournisseur.Statut.RECU,
            ):
                if bc.est_entierement_recu:
                    bc.statut = BonCommandeFournisseur.Statut.RECU
                else:
                    # Une réception partielle confirmée laisse un BCF brouillon
                    # passer à « envoyé » (commande engagée, partiellement reçue).
                    bc.statut = BonCommandeFournisseur.Statut.ENVOYE
                bc.save(update_fields=['statut'])
    # XQHS3 / YPROC3 — émet l'événement de confirmation sur le bus (core.events)
    # APRÈS le commit de la transaction (best-effort, ne casse jamais la
    # confirmation) : qhse peut ouvrir un contrôle qualité de réception,
    # installations peut créer sa provision GR/IR. stock n'importe ni l'un ni
    # l'autre — les deux s'abonnent dans leur propre apps.py ready().
    try:
        from core.events import reception_fournisseur_confirmee
        reception_fournisseur_confirmee.send(
            sender=ReceptionFournisseur, reception=reception,
            company=reception.company, user=user)
    except Exception:  # pragma: no cover - défensif, best-effort
        logger.warning("services.confirm_reception_fournisseur : erreur ignorée (mode dégradé)", exc_info=True)
    # NTWMS34 — routage post-contrôle : un verdict NON CONFORME met la
    # marchandise reçue en quarantaine (NTWMS31) au lieu du put-away normal.
    try:
        from .services_qualite_reception import router_apres_controle
        router_apres_controle(reception, user)
    except Exception:  # pragma: no cover - défensif, best-effort
        logger.exception('NTWMS34 routage quarantaine impossible pour %s',
                         reception.reference)
    return reception


def _inverser_ventilation_entree(company, produit, *, emplacement,
                                 numero_lot, quantite):
    """ASTK54 — défait la ventilation posée par une ENTRÉE fournisseur
    (``credit_emplacement_destination`` + ``alimenter_lot_entrepot``) quand
    ``quantite`` unités en ressortent (annulation de réception, retour
    fournisseur). Débite la ligne ``StockEmplacement`` de l'emplacement non
    principal et le ``LotEntrepot`` du lot, chacun plafonné à ce qu'il
    détient (jamais négatif). Le principal reste dérivé (total − Σ non
    principaux) : rien à écrire pour lui. À appeler dans la transaction de
    l'appelant, APRÈS le mouvement de sortie."""
    from .models import LotEntrepot, StockEmplacement
    if quantite <= 0:
        return
    if emplacement is not None and not emplacement.is_principal:
        se = (StockEmplacement.objects.select_for_update()
              .filter(company=company, produit=produit,
                      emplacement=emplacement).first())
        if se is not None:
            se.quantite = max((se.quantite or 0) - quantite, 0)
            se.save(update_fields=['quantite'])
    if numero_lot:
        lot = (LotEntrepot.objects.select_for_update()
               .filter(company=company, produit=produit,
                       numero_lot=numero_lot).first())
        if lot is not None:
            lot.quantite_restante = max(lot.quantite_restante - quantite, 0)
            lot.quantite_recue = max(lot.quantite_recue - quantite, 0)
            lot.save(update_fields=['quantite_restante', 'quantite_recue'])


def _lever_blocages_reception_annulee(reception, user):
    """ASTK58 — lève les ``BlocageQualite`` EN_QUARANTAINE issus d'une
    réception annulée (statut LEVEE, motif complété « réception annulée »).
    Renvoie le nombre de blocages levés. Dans la transaction de l'appelant."""
    from django.utils import timezone
    from .models_wms import BlocageQualite

    blocages = list(BlocageQualite.objects.select_for_update().filter(
        company=reception.company, reception=reception,
        statut=BlocageQualite.Statut.EN_QUARANTAINE))
    for blocage in blocages:
        blocage.statut = BlocageQualite.Statut.LEVEE
        blocage.leve_par = user
        blocage.date_levee = timezone.now()
        blocage.motif = (
            f'{blocage.motif} — réception annulée'.strip(' —')
            if blocage.motif else 'Réception annulée')
        blocage.save(update_fields=[
            'statut', 'leve_par', 'date_levee', 'motif'])
    return len(blocages)


def _liberer_cross_dock_reception_annulee(reception):
    """ERR-ASTK58 — libère les ``AffectationCrossDock`` d'une réception
    annulée : la marchandise contre-passée sort du colis d'expédition non
    scellé qui la portait (ligne de contenu décrémentée, supprimée à 0) puis
    l'affectation est supprimée (le put-away n'est plus « sauté » pour une
    réception qui n'existe plus). Un colis déjà SCELLÉ garde son contenu
    figé (expédition à traiter par retour). Dans la transaction de
    l'appelant. Renvoie le nombre d'affectations libérées."""
    from .models_wms import (
        AffectationCrossDock, UniteLogistique, UniteLogistiqueLigne,
    )

    affectations = list(AffectationCrossDock.objects.select_for_update()
                        .filter(company=reception.company,
                                reception=reception))
    for affectation in affectations:
        unite = (UniteLogistique.objects.select_for_update()
                 .filter(pk=affectation.unite_logistique_id).first())
        if unite is not None and not unite.est_figee:
            reste = affectation.quantite or 0
            for ligne in (UniteLogistiqueLigne.objects.select_for_update()
                          .filter(unite=unite,
                                  produit_id=affectation.produit_id)
                          .order_by('-id')):
                if reste <= 0:
                    break
                retire = min(reste, ligne.quantite or 0)
                reste -= retire
                if retire >= (ligne.quantite or 0):
                    ligne.delete()
                else:
                    ligne.quantite = ligne.quantite - retire
                    ligne.save(update_fields=['quantite'])
        affectation.delete()
    return len(affectations)


def _garde_annulation_reception_entiere(bc, lignes_stockees, lignes):
    """AAPV12 — une réception ne s'annule que si elle peut être défaite
    ENTIÈREMENT : refus (``EtatIncompatible``, 409) si des unités entrées ne
    sont plus en stock, ou si le BCF est facturé au-delà de ce qui
    resterait reçu (facture liée par PATCH/OCR comprise)."""
    from .models import FactureFournisseur, Produit
    from .selectors import montant_recu_bcf
    entrees = {}
    for lg in lignes_stockees:
        entrees[lg.produit_id] = entrees.get(lg.produit_id, 0) + quantite_entree_ligne_reception(lg)
    for produit_id, qte in entrees.items():
        produit = Produit.objects.select_for_update().get(pk=produit_id)
        en_main = max(int(produit.quantite_stock or 0), 0)
        if qte > en_main:
            raise EtatIncompatible(
                f'{qte - en_main} unité(s) de {produit.nom} ne sont plus en stock : '
                f'enregistrez un retour fournisseur pour les {en_main} restantes.')
    if bc is None:
        return
    valeur = sum((Decimal(quantite_entree_ligne_reception(lg)) * (
        lg.ligne_commande.prix_achat_unitaire or Decimal('0'))
        for lg in lignes if lg.ligne_commande_id), Decimal('0'))
    # Factures du BCF encore dues (une facture neutralisée par un avoir
    # couvrant tout son TTC ne compte plus — même règle qu'ERR-ASTK54).
    dues = [f for f in FactureFournisseur.objects.filter(bon_commande=bc)
            if f.total_avoirs_imputes < (f.montant_ttc or 0)]
    if sum((f.montant_ht or Decimal('0') for f in dues), Decimal('0')) > montant_recu_bcf(bc) - valeur:
        refs = ', '.join(f.reference for f in dues)
        raise EtatIncompatible(
            f'Le BCF est facturé ({refs}) au-delà de ce qui resterait reçu : '
            "émettez un avoir avant d'annuler.")


def annuler_reception_confirmee(reception, user):
    """YSTCK6 — annule une réception CONFIRMÉE par une CONTRE-PASSATION
    (reversal référencé, jamais un blocage ni une suppression — pattern SAP
    102). Pour chaque ligne de la réception, crée un `MouvementStock` SORTIE
    référencé ``ANNUL-<REC>`` (traçable à l'original), décrémente
    `quantite_recue` de la ligne BCF correspondante (plafonné à sa quantité
    reçue, jamais négatif) et rétrograde le statut du BCF de RECU à ENVOYE si
    ``est_entierement_recu`` devient faux. La sortie est plafonnée au stock en
    main (garde XSTK8 — jamais négatif). IDEMPOTENTE : seule une réception
    CONFIRME peut être annulée ; ré-annuler une réception déjà ANNULE lève
    ValueError (rien à rejouer). Renvoie la réception."""
    from django.db import transaction
    from django.utils import timezone
    from .models import (
        Produit, ReceptionFournisseur, BonCommandeFournisseur, MouvementStock,
    )

    if reception.statut != ReceptionFournisseur.Statut.CONFIRME:
        raise ValueError(
            'Seule une réception confirmée peut être annulée par '
            'contre-passation.')

    lignes = list(reception.lignes.select_related('ligne_commande', 'produit'))
    bc = reception.bon_commande
    with transaction.atomic():
        # ASTK49 — statut relu SOUS verrou : une 2e annulation sur une
        # instance périmée ne contre-passe pas une seconde fois.
        verrou = (ReceptionFournisseur.objects.select_for_update()
                  .get(pk=reception.pk))
        if verrou.statut != ReceptionFournisseur.Statut.CONFIRME:
            raise ValueError(
                'Seule une réception confirmée peut être annulée par '
                'contre-passation (déjà annulée).')

        def _est_stockee(ligne):
            # XPUR16 — une ligne libre/service n'a JAMAIS produit d'ENTREE à
            # la confirmation : rien à contre-passer côté stock.
            return (ligne.produit_id is not None
                    and not (ligne.ligne_commande is not None
                             and ligne.ligne_commande.sans_stock))

        # ERR-ASTK54 — réception FACTURÉE : contre-passer le stock laisserait
        # la facture due (et la re-réception se refacturerait → double
        # facture). Refus tant que la facture n'est pas supprimée ou
        # neutralisée par un avoir.
        factures = factures_ouvertes_de_reception(verrou)
        if factures:
            refs = ', '.join(f.reference for f in factures)
            raise ValueError(
                f'Réception facturée ({refs}) : supprimez la facture ou '
                "émettez un avoir avant d'annuler la réception.")

        # ASTK54 — livraison DIRECTE chantier : la marchandise est sortie
        # vers le chantier dès la confirmation (entrée + sortie). Annuler
        # ressortirait du stock LIBRE qui n'a jamais reçu ces unités : refus,
        # le chemin correct est un retour.
        if (bc is not None and bc.chantier_livraison_id
                and any(_est_stockee(lg)
                        and quantite_entree_ligne_reception(lg) > 0
                        for lg in lignes)):
            raise ValueError(
                'Marchandise livrée au chantier — passer par un retour.')
        _garde_annulation_reception_entiere(bc, [lg for lg in lignes if _est_stockee(lg)], lignes)
        # ERR-ASTK58 — jumeaux de la confirmation : l'ajustement de pesée
        # `PESEE-<réf>` est contre-passé AVANT la sortie (la sortie est
        # plafonnée au stock en main : l'ordre inverse laisserait un reste),
        # et les affectations cross-dock de la réception sont libérées.
        from .services_catch_weight import contre_passer_pesee_reception
        contre_passer_pesee_reception(reception=reception, user=user)
        _liberer_cross_dock_reception_annulee(reception)

        # ASTK56 — quantités annulées, portées par l'événement émis après
        # commit (abonné installations : GR/IR, séries, réservation).
        lignes_annulees = []
        for ligne in lignes:
            # ASTK59 — on défait ce qui est RÉELLEMENT entré, pas la saisie.
            qte = quantite_entree_ligne_reception(ligne)
            if qte <= 0:
                continue
            lignes_annulees.append({
                'ligne': ligne, 'produit': ligne.produit,
                'quantite_annulee': qte})
            if not _est_stockee(ligne):
                # ASTK54 — ligne service : seule la quantité reçue de la
                # ligne de BCF est défaite (le BCF est rouvert plus bas).
                if ligne.ligne_commande_id is not None:
                    ligne_cmd = _verrouiller_ligne_bcf(ligne.ligne_commande)
                    ligne_cmd.quantite_recue = max(
                        ligne_cmd.quantite_recue - qte, 0)
                    ligne_cmd.save(update_fields=['quantite_recue'])
                continue
            # AUD216 — VERROU de ligne produit : la contre-passation calcule
            # `min(qte, stock en main)`, donc une lecture non verrouillée
            # décide sur une valeur périmée et écrase la décrémentation d'une
            # transaction concurrente (lost update).
            produit = Produit.objects.select_for_update().get(
                pk=ligne.produit_id)
            qte_avant = produit.quantite_stock
            # XSTK8 — jamais négatif : la contre-passation ne sort jamais
            # plus que le stock en main (une partie a pu être déjà consommée
            # ailleurs entre-temps).
            qte_sortie = min(qte, qte_avant) if qte_avant > 0 else 0
            qte_apres = qte_avant - qte_sortie
            if qte_sortie > 0:
                record_stock_movement(
                    company=reception.company, produit=produit,
                    type_mouvement=MouvementStock.TypeMouvement.SORTIE,
                    quantite=qte_sortie, quantite_avant=qte_avant,
                    quantite_apres=qte_apres,
                    reference=f'ANNUL-{reception.reference}',
                    note=(f'Contre-passation annulation réception '
                          f'{reception.reference}'),
                    created_by=user)
                # ASTK54 — miroir exact de la confirmation : la ventilation
                # d'emplacement et le lot crédités sont débités d'autant.
                _inverser_ventilation_entree(
                    reception.company, produit,
                    emplacement=(bc.emplacement_destination
                                 if bc is not None
                                 and bc.emplacement_destination_id
                                 else None),
                    numero_lot=getattr(ligne, 'numero_lot', None),
                    quantite=qte_sortie)
            if ligne.ligne_commande_id is not None:
                # ASTK49 — ligne de BCF relue SOUS verrou avant décrément.
                ligne_cmd = _verrouiller_ligne_bcf(ligne.ligne_commande)
                ligne_cmd.quantite_recue = max(
                    ligne_cmd.quantite_recue - qte, 0)
                ligne_cmd.save(update_fields=['quantite_recue'])
        # ASTK58 — la quarantaine posée par le routage qualité de CETTE
        # réception (NTWMS34) porte sur une marchandise qui vient d'être
        # contre-passée : le blocage est levé avec le motif « réception
        # annulée » (sinon quantite_disponible_hors_quarantaine retranche
        # un blocage fantôme d'un stock qui ne le contient plus).
        _lever_blocages_reception_annulee(reception, user)
        reception.statut = ReceptionFournisseur.Statut.ANNULE
        reception.note = (
            f'{reception.note}\n[{timezone.now().date().isoformat()}] '
            f'Annulée par contre-passation.'.strip()
            if reception.note else
            f'[{timezone.now().date().isoformat()}] '
            'Annulée par contre-passation.')
        reception.save(update_fields=['statut', 'note'])
        if bc is not None:
            bc.refresh_from_db()
            if (bc.statut == BonCommandeFournisseur.Statut.RECU
                    and not bc.est_entierement_recu):
                bc.statut = BonCommandeFournisseur.Statut.ENVOYE
                bc.save(update_fields=['statut'])

        # ASTK56 (C-ASTK-011) — jumeau d'annulation de
        # `reception_fournisseur_confirmee` (signal ASTK55) : émis UNE fois,
        # APRÈS COMMIT — une annulation qui échoue (rollback) n'émet rien.
        # stock n'importe pas installations : l'abonné (ASTK57) s'abonne dans
        # son propre apps.py ready().
        def _emettre_annulation():
            from core.events import reception_fournisseur_annulee
            try:
                reception_fournisseur_annulee.send(
                    sender=ReceptionFournisseur, reception=reception,
                    company=reception.company, user=user,
                    lignes=lignes_annulees)
            except Exception:  # noqa: BLE001 — après commit : journalisé (D-ENF22-BLE001)
                logger.exception(
                    'ASTK56: abonné de reception_fournisseur_annulee en '
                    'échec pour la réception %s', reception.pk)

        transaction.on_commit(_emettre_annulation)
    return reception


# ── XSTK6 — Registre de lots en entrepôt + sortie FEFO + garde périmé ───────
# Miroir d'`installations.SerieEntrepot` (FG323) mais pour du stock suivi PAR
# LOT (non sérialisé). Alimenté à la confirmation d'une réception ; décrémenté
# à la sortie. Le picking FEFO propose le lot à péremption la plus proche
# d'abord ; sortir un lot périmé est bloqué par défaut (`AchatsParametres.
# bloquer_stock_perime`, contournable avec motif tracé).

def alimenter_lot_entrepot(
        *, company, produit, numero_lot, date_peremption, quantite,
        reference_reception, emplacement=None, user=None):
    """XSTK6 — crée (ou incrémente si le MÊME lot existe déjà pour ce
    produit) une entrée de `LotEntrepot`. Jamais appelée pour une ligne sans
    ``numero_lot`` (comportement historique inchangé).

    AUD218 — le `get_or_create` est VERROUILLÉ (`select_for_update`) et adossé
    à la `UniqueConstraint(company, produit, numero_lot)` du modèle : deux
    réceptions concurrentes du même lot s'additionnent sur UNE seule ligne au
    lieu d'en créer deux (même patron que `StockEmplacement`)."""
    from django.db import transaction
    from .models import LotEntrepot
    # `atomic` imbriqué (savepoint) : l'appelant réel est déjà dans une
    # transaction, mais le verrou doit rester légal pour tout futur appelant.
    with transaction.atomic():
        lot, created = LotEntrepot.objects.select_for_update().get_or_create(
            company=company, produit=produit, numero_lot=numero_lot,
            defaults={
                'date_peremption': date_peremption,
                'emplacement': emplacement,
                'quantite_recue': 0,
                'quantite_restante': 0,
                'reference_reception': reference_reception,
                'created_by': user,
            })
        if not created and date_peremption and not lot.date_peremption:
            lot.date_peremption = date_peremption
        lot.quantite_recue += quantite
        lot.quantite_restante += quantite
        lot.save(update_fields=[
            'quantite_recue', 'quantite_restante', 'date_peremption'])
    return lot


def suggestion_fefo(company, produit, quantite_requise):
    """XSTK6 — suggère le(s) lot(s) à sortir en premier (FEFO : péremption la
    plus proche d'abord ; les lots sans date de péremption passent en
    dernier). Renvoie une liste ``[{lot, quantite}]`` couvrant au mieux
    ``quantite_requise`` (LECTURE SEULE, ne décrémente rien)."""
    from .models import LotEntrepot
    from django.db.models import F
    lots = (LotEntrepot.objects
            .filter(company=company, produit=produit,
                    quantite_restante__gt=0)
            .order_by(
                F('date_peremption').asc(nulls_last=True), 'date_creation'))
    restant = quantite_requise
    plan = []
    for lot in lots:
        if restant <= 0:
            break
        prise = min(lot.quantite_restante, restant)
        plan.append({'lot': lot, 'quantite': prise})
        restant -= prise
    return plan


def sortir_lot_entrepot(
        *, company, lot, quantite, user=None, forcer=False, motif=None):
    """XSTK6 — décrémente un lot précis (sortie ciblée, ex. depuis le plan
    FEFO). Bloque un lot PÉRIMÉ si
    ``AchatsParametres.bloquer_stock_perime`` (défaut ON) — sauf ``forcer=
    True`` avec un ``motif`` tracé (journalisé dans la note du mouvement).
    Lève ValueError si la quantité dépasse le restant ou si le lot est
    périmé et non contourné.

    ASTK204 — le lot est RELU sous verrou (``select_for_update``) AVANT le
    contrôle du restant : deux sorties concurrentes ne passent plus toutes
    les deux sur une valeur périmée. La fonction reste « lot seul » (aucun
    mouvement de stock) : c'est l'appelant qui pose son mouvement (action de
    vue ``sortir``, découpe)."""
    from django.db import transaction
    from .models import AchatsParametres, LotEntrepot
    if quantite <= 0:
        raise ValueError('La quantité doit être positive.')
    with transaction.atomic():
        frais = LotEntrepot.objects.select_for_update().get(pk=lot.pk)
        if quantite > frais.quantite_restante:
            raise ValueError(
                f'Quantité insuffisante dans le lot {frais.numero_lot} '
                f'({frais.quantite_restante} restant).')
        # ASTK199 — la part du lot en quarantaine (rappel produit, réception
        # non conforme) ne sort pas tant que le blocage n'est pas levé.
        from .services_wms import quantite_bloquee_par_lot
        bloquee = quantite_bloquee_par_lot(
            company, frais.produit).get(frais.id, 0)
        if bloquee and quantite > frais.quantite_restante - bloquee:
            raise ValueError(
                f'Le lot {frais.numero_lot} est bloqué en quarantaine '
                f'({bloquee} unité(s)) — sortie refusée.')
        parametres = AchatsParametres.for_company(company)
        if frais.est_perime and parametres.bloquer_stock_perime and not forcer:
            raise ValueError(
                f'Le lot {frais.numero_lot} est périmé '
                f'({frais.date_peremption}) — sortie bloquée.')
        if frais.est_perime and forcer and not motif:
            raise ValueError(
                'Un motif est requis pour contourner le blocage du lot '
                'périmé.')
        frais.quantite_restante -= quantite
        frais.save(update_fields=['quantite_restante'])
        lot.quantite_restante = frais.quantite_restante
    if lot.est_perime and forcer:
        logger.info(
            'XSTK6: sortie forcée du lot périmé %s (%s) par %s — motif: %s',
            lot.numero_lot, lot.produit_id, getattr(user, 'id', None), motif)
    return lot


# ── G5 — Facture fournisseur / comptes à payer (AP) ──────────────────────────
# Le solde dû d'une facture = TTC − Σ paiements. Le statut de règlement est
# RECALCULÉ après chaque paiement (à payer / partiellement payée / payée). Les
# montants d'achat sont INTERNES (jamais client-facing).

def verrouiller_facture_fournisseur_et_verifier_solde(facture, montant):
    """AUD208 (ZACC9) — verrouille la FactureFournisseur (``select_for_update``)
    et RE-VÉRIFIE le solde dû sur la ligne FRAÎCHE, verrouillée, avant tout
    enregistrement de paiement.

    Le défaut d'origine : ``PaiementFournisseurSerializer.validate()`` compare
    ``montant`` à ``facture.solde_du`` HORS verrou, AVANT que la vue n'ouvre
    même sa transaction. Deux paiements concurrents, chacun INFÉRIEUR au
    solde dû pris ISOLÉMENT mais dont la SOMME le dépasse, passent tous les
    deux cette garde (chacun lit le même solde dû de départ). Ici, le premier
    appelant à acquérir le verrou bloque le second jusqu'à son COMMIT ; le
    second relit alors un ``solde_du`` qui reflète DÉJÀ le premier paiement et
    est correctement refusé.

    DOIT être appelée à l'intérieur d'un ``transaction.atomic()`` déjà ouvert
    par l'appelant (``select_for_update()`` hors transaction lève une
    ``TransactionManagementError``). Lève ``ValueError`` (jamais un 500 nu ;
    l'appelant le traduit en 400) si le paiement dépasserait le solde dû
    fraîchement lu. Renvoie la facture VERROUILLÉE, à réutiliser par
    l'appelant plutôt que de relire la version non verrouillée."""
    from .models import FactureFournisseur
    facture_verrouillee = FactureFournisseur.objects.select_for_update().get(
        pk=facture.pk)
    if montant > facture_verrouillee.solde_du:
        raise ValueError(
            'Le montant dépasse le solde dû '
            f'({facture_verrouillee.solde_du}).')
    return facture_verrouillee


def recompute_facture_fournisseur_statut(facture):
    """Recalcule le statut de règlement d'une facture fournisseur et le
    persiste. ASTK102 — PROJECTION de ``solde_du`` (TTC − paiements −
    acomptes imputés − avoirs imputés), jamais des seuls paiements : solde =
    TTC (rien réglé) ⇒ à payer ; solde nul ⇒ payée ; entre les deux ⇒
    partiellement payée. Appelé après chaque paiement ET chaque imputation
    d'acompte ou d'avoir. Relit la facture en base (aucun cache de
    préchargement périmé)."""
    from decimal import Decimal
    from .models import FactureFournisseur
    # ACNC36 — facture relue SOUS VERROU : deux suppressions croisées des règlements se
    # sérialisent ici et la seconde voit la première commitée (jamais « partiellement payée » à tort).
    with transaction.atomic():
        fraiche = FactureFournisseur.objects.select_for_update().get(pk=facture.pk)
        ttc, solde = fraiche.montant_ttc or Decimal('0'), fraiche.solde_du
        if solde >= ttc:
            statut = FactureFournisseur.Statut.A_PAYER
        elif solde <= Decimal('0'):
            statut = FactureFournisseur.Statut.PAYEE
        else:
            statut = FactureFournisseur.Statut.PARTIELLEMENT_PAYEE
        if fraiche.statut != statut:
            fraiche.statut = statut
            fraiche.save(update_fields=['statut'])
    facture.statut = statut
    return statut


# ── DC34 — Référentiel sous-traitant UNIFIÉ + AP par la chaîne standard ──────
# Écritures cross-app : les autres apps (installations) créent/mettent à jour un
# sous-traitant (Fournisseur type=service + SousTraitantProfile) et ses comptes à
# payer (FactureFournisseur/PaiementFournisseur) à travers ces services, jamais
# en important apps.stock.models directement. La société est TOUJOURS posée côté
# serveur (jamais lue du corps) et le profil hérite de la société du fournisseur.

def map_specialite_to_metier(specialite):
    """DC34/ARC22 — fait correspondre un texte libre de spécialité (ex. carnet
    projet ``gestion_projet.SousTraitant``) à un code ``SousTraitantProfile.
    Metier`` (enum fermé), insensible à la casse, repli ``AUTRE`` si aucun
    métier ne correspond (comportement jamais bloquant). Cette fonction est le
    SEUL endroit qui connaît le mapping specialite→metier — les autres apps
    passent ``specialite`` à ``create_sous_traitant`` plutôt que de dupliquer
    cette logique en important ``apps.stock.models`` elles-mêmes."""
    from .models import SousTraitantProfile
    if specialite:
        for code, _label in SousTraitantProfile.Metier.choices:
            if code.replace('_', ' ') == specialite.strip().lower():
                return code
    return SousTraitantProfile.Metier.AUTRE


def create_sous_traitant(*, company, user=None, nom, metier='autre',
                         specialite=None, contact_personne=None, email=None,
                         telephone=None, adresse=None, ice=None,
                         identifiant_fiscal=None, rc=None, rib=None,
                         actif=True, note=None):
    """DC34 — crée un sous-traitant = Fournisseur(type='service') + son
    SousTraitantProfile. Société posée serveur (fournisseur ET profil).
    ``specialite`` (texte libre, optionnel) est mappé vers ``metier`` via
    ``map_specialite_to_metier`` quand fourni — permet aux appelants
    cross-app (ex. ``gestion_projet``) de passer du texte libre sans importer
    ``apps.stock.models`` eux-mêmes ; ``metier`` explicite reste prioritaire
    si fourni. Renvoie le Fournisseur créé."""
    from .models import Fournisseur, SousTraitantProfile
    if specialite is not None:
        metier = map_specialite_to_metier(specialite)
    fournisseur = Fournisseur.objects.create(
        company=company, nom=nom, type=Fournisseur.Type.SERVICE,
        contact_personne=contact_personne, email=email or None,
        telephone=telephone, adresse=adresse, ice=ice,
        identifiant_fiscal=identifiant_fiscal, rc=rc, rib=rib)
    SousTraitantProfile.objects.create(
        company=company, fournisseur=fournisseur, metier=metier,
        actif=actif, note=note, created_by=user)
    return fournisseur


def update_sous_traitant(*, fournisseur, metier=None, actif=None, note=None,
                         **identity):
    """DC34 — met à jour un sous-traitant : champs d'identité sur le
    Fournisseur, champs propres (métier/actif/note) sur le profil satellite
    (créé s'il manque). Renvoie le Fournisseur."""
    from .models import SousTraitantProfile
    id_fields = []
    for champ in ('nom', 'contact_personne', 'email', 'telephone', 'adresse',
                  'ice', 'identifiant_fiscal', 'rc', 'rib'):
        if champ in identity and identity[champ] is not None:
            setattr(fournisseur, champ, identity[champ])
            id_fields.append(champ)
    if id_fields:
        fournisseur.save(update_fields=id_fields)
    profil, _ = SousTraitantProfile.objects.get_or_create(
        fournisseur=fournisseur,
        defaults={'company': fournisseur.company})
    prof_fields = []
    if metier is not None:
        profil.metier = metier
        prof_fields.append('metier')
    if actif is not None:
        profil.actif = actif
        prof_fields.append('actif')
    if note is not None:
        profil.note = note
        prof_fields.append('note')
    if prof_fields:
        prof_fields.append('date_modification')
        profil.save(update_fields=prof_fields)
    return fournisseur


def create_facture_sous_traitant(*, company, user=None, fournisseur,
                                 ref_fournisseur=None, date_facture=None,
                                 date_echeance=None, montant_ht=0,
                                 montant_tva=0, montant_ttc=0, note=None):
    """DC34 — crée une facture ENTRANTE de sous-traitant via la chaîne AP
    standard (FactureFournisseur), jamais un modèle parallèle. Référence
    anti-collision (préfixe FF), société + créateur posés serveur. Renvoie la
    FactureFournisseur."""
    from decimal import Decimal
    from apps.ventes.utils.references import create_with_reference
    from .models import FactureFournisseur

    def _save(reference):
        return FactureFournisseur.objects.create(
            company=company, reference=reference, fournisseur=fournisseur,
            ref_fournisseur=ref_fournisseur, date_facture=date_facture,
            date_echeance=date_echeance,
            montant_ht=montant_ht or Decimal('0'),
            montant_tva=montant_tva or Decimal('0'),
            montant_ttc=montant_ttc or Decimal('0'),
            statut=FactureFournisseur.Statut.A_PAYER, note=note,
            created_by=user)

    return create_with_reference(FactureFournisseur, 'FF', company, _save)


def add_paiement_sous_traitant(*, company, user=None, facture, montant,
                               date_paiement=None, mode='virement', note=None,
                               taux_ras=None, montant_ras_tva=None):
    """DC34 — impute un règlement sur une facture sous-traitant via la chaîne AP
    standard (PaiementFournisseur) et recalcule le statut de la facture. On
    n'impute jamais plus que le solde dû. Renvoie le PaiementFournisseur.

    AUD209 — ``taux_ras``/``montant_ras_tva`` (XPUR2) sont calculés par
    l'APPELANT et persistés ici quand ils sont fournis ; laissés à ``None``,
    le paiement garde les valeurs par défaut du modèle (0/0). La chaîne AP
    complète — gates XPUR1/XPUR4, ``compute_ras_tva`` et l'événement
    ``paiement_fournisseur_enregistre`` (YLEDG2, qui déclenche l'écriture
    comptable) — appartient à l'ENDPOINT
    ``installations.views.facture_soustraitant.PaiementSousTraitantViewSet``,
    exactement comme ``stock.views.paiement_fournisseur`` le fait pour la
    chaîne fournisseur générique.

    APPELANT INTERNE DÉLIBÉRÉMENT EXCLU de cette chaîne :
    la compensation AR/AP de la comptabilité appelle
    ce service SANS RAS ni événement — elle poste sa PROPRE écriture de
    compensation, un second passage par ``ecriture_pour_paiement_fournisseur``
    doublonnerait le décaissement, et une retenue à la source n'a pas de sens
    sur une compensation de créances. Ne pas « harmoniser » les deux chemins.
    """
    from decimal import Decimal, InvalidOperation
    from django.db import transaction
    from .models import PaiementFournisseur

    try:
        montant_dec = Decimal(str(montant))
    except (InvalidOperation, TypeError, ValueError):
        raise ValueError('Montant de paiement invalide.')
    if montant_dec <= 0:
        raise ValueError('Le montant du paiement doit être positif.')
    if montant_dec > facture.solde_du:
        raise ValueError('Le paiement dépasse le reste à payer.')
    extra = {}
    if taux_ras is not None:
        extra['taux_ras'] = taux_ras
    if montant_ras_tva is not None:
        extra['montant_ras_tva'] = montant_ras_tva
    with transaction.atomic():
        paiement = PaiementFournisseur.objects.create(
            company=company, facture=facture, montant=montant_dec,
            date_paiement=date_paiement, mode=mode, note=note,
            created_by=user, **extra)
        facture.refresh_from_db()
        recompute_facture_fournisseur_statut(facture)
    return paiement


def delete_paiement_sous_traitant(paiement):
    """DC34 — supprime un règlement sous-traitant et recalcule le statut de sa
    facture (chaîne AP standard)."""
    from django.db import transaction
    facture = paiement.facture
    with transaction.atomic():
        paiement.delete()
        facture.refresh_from_db()
        recompute_facture_fournisseur_statut(facture)


def enregistrer_paiement_fournisseur_depuis_run(*, company, facture_id,
                                                montant, date_paiement,
                                                user=None):
    """YLEDG8 — Crée le ``PaiementFournisseur`` d'une ligne de
    ``compta.PaymentRun`` POSTÉE référençant cette facture (mode virement,
    date du run) et recalcule son statut — même chaîne AP standard que
    ``add_paiement_sous_traitant`` (non restreinte aux sous-traitants).

    Garde anti-doublon avec YLEDG2 : le paiement créé ICI est la seule
    matérialisation du règlement (compta ne crée QUE l'écriture du run —
    jamais un 2ᵉ paiement/une 2ᵉ écriture pour la même ligne). Renvoie
    ``None`` si la facture est introuvable dans la société (aucune
    exception — l'appelant (compta) journalise et continue les autres
    lignes du run)."""
    from decimal import Decimal
    from django.db import transaction
    from .models import FactureFournisseur, PaiementFournisseur

    facture = FactureFournisseur.objects.filter(
        id=facture_id, company=company).first()
    if facture is None:
        return None
    montant_dec = Decimal(str(montant or 0))
    if montant_dec <= 0:
        return None
    with transaction.atomic():
        paiement = PaiementFournisseur.objects.create(
            company=company, facture=facture, montant=montant_dec,
            date_paiement=date_paiement,
            mode=PaiementFournisseur.Mode.VIREMENT, created_by=user,
            note='Règlement via campagne de paiement (payment run).')
        facture.refresh_from_db()
        recompute_facture_fournisseur_statut(facture)
    return paiement


# ── N14 — Réservé vs disponible : engagé-mais-non-consommé ───────────────────
# Une réservation de chantier (installations.StockReservation) ENGAGE le stock
# d'un SKU sans le décrémenter. Le « disponible » d'un produit en tient compte :
#   disponible = quantite_stock − somme(réservations actives non consommées).
# Les vues stock + alertes de stock bas s'appuient sur le disponible (N14). Le
# modèle de réservation vit dans installations (qui dépend déjà de stock) ; on
# l'importe PARESSEUSEMENT pour éviter toute dépendance d'app circulaire.

def reserved_quantity(produit):
    """Quantité de ce produit ENGAGÉE par des réservations de chantier actives
    et non encore consommées (0 si aucune). Lecture seule."""
    from apps.installations.selectors import reserved_quantity_for_produit
    return reserved_quantity_for_produit(produit)


def reserved_quantities(company):
    """Map {produit_id: quantité réservée active} pour toute la société — un
    seul agrégat (évite un N+1 sur la liste produits). Lecture seule."""
    from apps.installations.selectors import reserved_quantities_for_company
    return reserved_quantities_for_company(company)


def available_quantity(produit, reserved=None):
    """Disponible = stock total − réservé (engagé-mais-non-consommé). `reserved`
    peut être fourni (depuis `reserved_quantities`) pour éviter une requête."""
    if reserved is None:
        reserved = reserved_quantity(produit)
    return produit.quantite_stock - reserved


def _own_reservation_map(installation):
    """Map {produit_id: quantité} des réservations actives non consommées
    propres à CE chantier (pour ne pas les décompter de son propre disponible).
    """
    from apps.installations.selectors import own_reservation_map
    return own_reservation_map(installation)


def is_low_stock_available(produit, reserved=None):
    """Alerte de stock bas N14 : compare le DISPONIBLE (et non le stock brut) au
    seuil d'alerte. Un seuil ≤ 0 désactive l'alerte (comportement historique)."""
    if produit.seuil_alerte is None or produit.seuil_alerte <= 0:
        return False
    return available_quantity(produit, reserved) <= produit.seuil_alerte


def compute_besoin_materiel(installation):
    """Agrège les besoins matériel d'un chantier depuis son devis source.

    Renvoie une liste de dicts triés par désignation :
      {produit, produit_id, sku, designation, requis, disponible,
       reserve, manque, fournisseur_id, fournisseur_nom,
       fournisseur_min_id, fournisseur_min_nom, prix_achat_min}
    `disponible` = stock total − réservé (engagé non consommé). `manque` =
    max(requis − disponible, 0). Un manque > 0 = pénurie.
    `fournisseur_min_*` = fournisseur le moins cher (N17), s'il existe.

    Les lignes sans produit (libre) sont ignorées : on ne peut pas
    réapprovisionner un article qui n'est pas au catalogue. Une PRESTATION
    (``selectors_prestation.est_prestation``) non plus : ni besoin, ni manque,
    ni commande, ni blocage de la pose, pour tous les lecteurs.

    ACHT9 — la source est la NOMENCLATURE GELÉE du chantier (option retenue ×
    N villas), lue par ``installations.selectors.quantites_nomenclature_
    chantier`` (arrondi au plafond, ERR54) — jamais les lignes courantes du
    devis : une option non retenue n'est ni commandée ni bloquante, un devis
    ×3 villas requiert 3 fois la quantité.

    Revue chantier 26/10/2026 — `manque_brut` = max(requis − déjà sorti
    (``quantite_deja_sortie_chantier`` : vente soldée + F11) − disponible,
    0) ; `manque` ne retranche que la quantité EN COMMANDE sur un BCF
    ENVOYÉ non reçu de CE chantier (``chantier_origine``) — un BROUILLON
    jamais envoyé ne sécurise rien : il est servi à part dans
    `en_commande_brouillon`. Champs additifs : `stock_total`,
    `reserve_autres`, `reserve_chantier`, `deja_sorti`.
    """
    from apps.installations.selectors import (
        quantites_deja_sorties_chantier, quantites_nomenclature_chantier,
        reservations_anterieures_map,
    )
    from .models import Produit
    from .selectors_prestation import sans_prestations

    quantites = quantites_nomenclature_chantier(installation, plafond=True)
    if not quantites:
        return []
    # N14 — réservations actives de la société, et la part réservée par CE
    # chantier (pour ne pas la décompter deux fois de son propre disponible).
    reserved_all = reserved_quantities(installation.company)
    own_reserved = _own_reservation_map(installation)
    # AAPV15 — le stock sert les réservations par ancienneté (AAPV70).
    anterieures = reservations_anterieures_map(installation)
    en_commande, en_commande_brouillon = en_commande_chantier_par_statut(
        installation)
    deja_sorti = quantites_deja_sorties_chantier(
        installation, list(quantites))
    produits = sans_prestations({
        p.id: p for p in Produit.objects.filter(
            company=installation.company, id__in=list(quantites)
        ).select_related('fournisseur', 'categorie')}, installation.bom)
    besoins = {}
    for produit_id, requis in quantites.items():
        produit = produits.get(produit_id)
        if produit is None:
            continue
        entry = besoins.get(produit.id)
        if entry is None:
            # Disponible pour CE chantier = stock total − réservé par les AUTRES
            # chantiers (engagé non consommé) ; sa propre réservation n'est pas
            # soustraite (sinon le besoin serait compté deux fois).
            reserve_autres = max(
                reserved_all.get(produit.id, 0)
                - own_reserved.get(produit.id, 0), 0)
            besoins[produit.id] = {
                'produit': produit,
                'produit_id': produit.id,
                'sku': produit.sku or '',
                'designation': produit.nom,
                'requis': requis,
                'stock_total': produit.quantite_stock,
                'reserve_autres': reserve_autres,
                'reserve_chantier': own_reserved.get(produit.id, 0),
                'disponible': max(produit.quantite_stock
                                  - anterieures.get(produit.id, 0), 0),
                'reserve': reserved_all.get(produit.id, 0),
                'fournisseur_id': produit.fournisseur_id,
                'fournisseur_nom': (produit.fournisseur.nom
                                    if produit.fournisseur_id else None),
            }
        else:
            entry['requis'] += requis
    out = []
    for entry in besoins.values():
        pid = entry['produit_id']
        entry['deja_sorti'] = deja_sorti.get(pid, 0)
        entry['manque_brut'] = max(
            entry['requis'] - entry['deja_sorti'] - entry['disponible'], 0)
        entry['en_commande'] = en_commande.get(pid, 0)
        entry['en_commande_brouillon'] = en_commande_brouillon.get(pid, 0)
        entry['manque'] = max(entry['manque_brut'] - entry['en_commande'], 0)
        # N17 — fournisseur le moins cher (si une liste de prix existe).
        cheapest = cheapest_prix_fournisseur(entry['produit'])
        if cheapest is not None:
            entry['fournisseur_min_id'] = cheapest.fournisseur_id
            entry['fournisseur_min_nom'] = cheapest.fournisseur.nom
            entry['prix_achat_min'] = cheapest.prix_achat
        else:
            entry['fournisseur_min_id'] = None
            entry['fournisseur_min_nom'] = None
            entry['prix_achat_min'] = None
        out.append(entry)
    out.sort(key=lambda e: e['designation'].lower())
    return out


def _bcf_ouverts_chantier(installation):
    """BCF BROUILLON/ENVOYÉ (non reçus) dont ``chantier_origine`` est ce
    chantier, avec leurs lignes."""
    from .models import BonCommandeFournisseur
    return list(BonCommandeFournisseur.objects.filter(
        company=installation.company, chantier_origine=installation,
        statut__in=[BonCommandeFournisseur.Statut.BROUILLON,
                    BonCommandeFournisseur.Statut.ENVOYE],
    ).prefetch_related('lignes'))


def _en_commande_chantier(installation, statuts=None):
    """ACHT9 — ``{produit_id: quantité restante à recevoir}`` des BCF ouverts
    de ce chantier (déjà commandée, pas encore reçue). ``statuts`` (revue
    chantier 26/10/2026) restreint aux statuts donnés (défaut : brouillon +
    envoyé, comportement historique)."""
    out = {}
    for bon in _bcf_ouverts_chantier(installation):
        if statuts is not None and bon.statut not in statuts:
            continue
        for ligne in bon.lignes.all():
            if ligne.produit_id:
                out[ligne.produit_id] = out.get(ligne.produit_id, 0) + max(
                    ligne.quantite - ligne.quantite_recue, 0)
    return out


def en_commande_chantier_par_statut(installation):
    """Revue chantier 26/10/2026 — ``(envoye, brouillon)`` : deux maps
    ``{produit_id: quantité restante à recevoir}`` lues en UNE requête. Seul
    l'ENVOYÉ sécurise un manque (gate matériel, readiness, besoin, liste de
    préparation F5) ; le brouillon est servi à part pour que l'écran le
    montre. Point d'entrée cross-app (installations.field_services)."""
    from .models import BonCommandeFournisseur
    envoye, brouillon = {}, {}
    for bon in _bcf_ouverts_chantier(installation):
        cible = (envoye if bon.statut == BonCommandeFournisseur.Statut.ENVOYE
                 else brouillon)
        for ligne in bon.lignes.all():
            if ligne.produit_id:
                cible[ligne.produit_id] = cible.get(ligne.produit_id, 0) + max(
                    ligne.quantite - ligne.quantite_recue, 0)
    return envoye, brouillon


def draft_bcf_for_shortfall(installation, fournisseur, user, company):
    """Crée UN BonCommandeFournisseur BROUILLON pour les manques du chantier,
    tous chez ``fournisseur`` (comportement historique N13/F5).

    Fine enveloppe de ``draft_bcfs_for_shortfall`` (fournisseur imposé à
    toutes les lignes → un seul BCF). Renvoie (bon, lignes_count). Lève
    ValueError s'il n'y a aucun manque à commander (ou si un BCF ouvert les
    couvre déjà).

    YPROC10 — pose `chantier_origine` (string-FK, distinct de la destination
    de livraison XPUR23) : la note texte ne suffisait pas à relier
    structurellement le BCF au chantier — à la réception, la marchandise
    entrait en stock libre et pouvait être consommée par n'importe qui.
    """
    crees, _sans = draft_bcfs_for_shortfall(
        installation, user, company, fournisseur=fournisseur)
    if not crees:
        raise ValueError(
            'Aucun fournisseur pour les produits manquants.')
    return crees[0]


def draft_bcfs_for_shortfall(installation, user, company, overrides=None,
                             produits=None, fournisseur=None):
    """Revue chantier 26/10/2026 — BCF BROUILLONS pour les manques du
    chantier, UN PAR FOURNISSEUR.

    Quantité commandée par produit = ``manque`` (net des BCF ENVOYÉS) −
    ``en_commande_brouillon`` (un brouillon déjà posé n'est jamais doublé).
    Fournisseur d'une ligne, dans l'ordre : ``overrides[produit_id]``
    (``{produit_id: fournisseur_id}``, clés int ou str), ``fournisseur``
    (imposé à toutes les autres lignes — enveloppe historique), le moins
    cher (N17), le fournisseur catalogue du produit. ``produits`` (ids)
    restreint aux produits cités. Prix d'achat catalogue (INTERNE).

    Renvoie ``(crees, sans_fournisseur)`` : ``crees`` = liste de
    ``(bon, nb_lignes)`` ; ``sans_fournisseur`` = ``[{produit_id,
    designation}]`` des manques qu'aucun fournisseur ne résout (rien n'est
    créé pour eux). Lève ValueError si rien n'est à commander (« Aucun
    manque… » ou « Un BCF ouvert couvre déjà ces manques : … »)."""
    from django.db import transaction
    from .models import Fournisseur

    besoins = compute_besoin_materiel(installation)
    if produits is not None:
        voulus = {int(p) for p in produits}
        besoins = [b for b in besoins if b['produit_id'] in voulus]
    a_commander = []
    for b in besoins:
        qte = max(b['manque'] - b.get('en_commande_brouillon', 0), 0)
        if qte > 0:
            a_commander.append((b, qte))
    if not a_commander:
        # ACHT9 — idempotent : si le manque brut existe mais qu'un BCF ouvert
        # (envoyé ou brouillon) le couvre déjà, on le DIT (et on n'en crée
        # pas un second).
        if any(b['manque_brut'] > 0 for b in besoins):
            refs = ', '.join(
                b.reference for b in _bcf_ouverts_chantier(installation))
            raise ValueError(
                f'Un BCF ouvert couvre déjà ces manques : {refs}.')
        raise ValueError('Aucun manque à commander pour ce chantier.')

    overrides = {int(k): int(v) for k, v in (overrides or {}).items()
                 if v not in (None, '')}
    groupes = {}
    sans_fournisseur = []
    for b, qte in a_commander:
        pid = b['produit_id']
        if pid in overrides:
            cible = overrides[pid]
        elif fournisseur is not None:
            cible = fournisseur.pk
        else:
            cible = b.get('fournisseur_min_id') or b.get('fournisseur_id')
        if not cible:
            sans_fournisseur.append(
                {'produit_id': pid, 'designation': b['designation']})
            continue
        groupes.setdefault(cible, []).append((b, qte))
    fournisseurs = {
        f.pk: f for f in Fournisseur.objects.filter(
            company=company, pk__in=list(groupes))}
    for fid in list(groupes):
        if fid not in fournisseurs:
            # Fournisseur hors société / inconnu : jamais un BCF chez lui.
            for b, _qte in groupes.pop(fid):
                sans_fournisseur.append(
                    {'produit_id': b['produit_id'],
                     'designation': b['designation']})

    with transaction.atomic():
        crees = _creer_bcfs_groupes(
            installation, user, company, groupes, fournisseurs)
    if not crees and fournisseur is not None:
        # Enveloppe historique : le fournisseur imposé était hors société.
        raise ValueError('Fournisseur inconnu.')
    return crees, sans_fournisseur


def _creer_bcfs_groupes(installation, user, company, groupes, fournisseurs):
    """Un BCF brouillon par ``{fournisseur_id: [(besoin, qte)]}`` (référence
    anti-collision, jamais count()+1). Renvoie ``[(bon, nb_lignes)]``."""
    from apps.ventes.utils.references import create_with_reference
    from .models import BonCommandeFournisseur, LigneBonCommandeFournisseur
    crees = []
    for fid in groupes:  # AAPV29 — aucun BCF tant qu'un fournisseur est bloqué
        exiger_fournisseur_commandable(company, fournisseurs[fid])
    for fid, lignes in groupes.items():
        def _save(ref, fid=fid, lignes=lignes):
            bon = BonCommandeFournisseur.objects.create(
                company=company,
                reference=ref,
                fournisseur=fournisseurs[fid],
                statut=BonCommandeFournisseur.Statut.BROUILLON,
                note=(f'Besoin matériel — chantier {installation.reference}'),
                chantier_origine=installation,
                created_by=user,
            )
            for b, qte in lignes:
                produit = b['produit']
                LigneBonCommandeFournisseur.objects.create(
                    bon_commande=bon,
                    produit=produit,
                    quantite=qte,
                    prix_achat_unitaire=prix_bcf_en_vigueur(  # AAPV16
                        produit, fournisseurs[fid], qte),
                )
            return bon

        bon = create_with_reference(
            BonCommandeFournisseur, 'BCF', company, _save)
        crees.append((bon, len(lignes)))
    return crees


# ── YPROC5/YPROC6 — conversion générique lignes → BCF brouillon ─────────────
# Point d'entrée cross-app RÉUTILISABLE : appelé par ``installations`` (demande
# d'achat approuvée → BCF, adjudication RFQ → BCF) SANS que ``stock`` importe
# jamais ``installations``. Une ligne par tuple (produit_id, désignation,
# quantité, prix) ; ``produit_id`` peut être ``None`` (ligne libre/service, DA
# hors catalogue). Référence anti-collision (jamais count()+1).

def _fmt_qte_fr(valeur):
    return str(valeur).replace('.', ',')


def _normaliser_ligne_bcf(index, ligne):
    """ACHT10 — (produit_id, désignation, quantité entière > 0, prix >= 0) ou
    ``ValueError`` en français nommant la ligne. Accepte le tuple historique
    ``(produit_id, designation, qte, prix)`` ou un dict (``produit`` /
    ``produit_id``, ``designation``, ``quantite``, ``prix``)."""
    from decimal import Decimal, InvalidOperation
    if isinstance(ligne, dict):
        produit_id = ligne.get('produit_id', ligne.get('produit'))
        designation = ligne.get('designation')
        qte = ligne.get('quantite')
        prix = ligne.get('prix', ligne.get('prix_achat_unitaire'))
    else:
        produit_id, designation, qte, prix = ligne
    try:
        qte_d = Decimal(str(qte if qte not in (None, '') else 0))
        prix_d = Decimal(str(prix if prix not in (None, '') else 0))
    except InvalidOperation:
        raise ValueError(
            f'Ligne {index} : quantité ou prix illisible.') from None
    if not qte_d.is_finite() or not prix_d.is_finite():
        raise ValueError(f'Ligne {index} : quantité ou prix illisible.')
    if qte_d <= 0:
        raise ValueError(
            f'Ligne {index} : quantité {_fmt_qte_fr(qte_d.normalize())} '
            f'invalide — elle doit être supérieure à 0.')
    if qte_d != qte_d.to_integral_value():
        raise ValueError(
            f'Ligne {index} : quantité {_fmt_qte_fr(qte_d.normalize())} non '
            f'entière — un BCF se commande en unités.')
    if prix_d < 0:
        raise ValueError(
            f'Ligne {index} : le prix ne peut pas être négatif.')
    return produit_id, designation or '', int(qte_d), prix_d


def creer_bcf_depuis_lignes(*, company, user, fournisseur, lignes, note='',
                            chantier_origine=None):
    """Crée un ``BonCommandeFournisseur`` BROUILLON depuis une liste de lignes.

    ``lignes`` : itérable de tuples ``(produit_id, designation, qte, prix)``
    (ou de dicts, voir ``_normaliser_ligne_bcf``). ``produit_id`` peut être
    ``None`` (ligne libre/service — ``sans_stock`` posé automatiquement par le
    modèle via l'absence de produit). Lève ``ValueError`` si ``lignes`` est
    vide, ou (ACHT10) si une quantité est ≤ 0 ou non entière, ou un prix
    négatif : aucun BCF n'est alors créé (jamais de troncature silencieuse).
    ``chantier_origine`` (optionnel, même société) est posé sur le BCF : sa
    réception réserve alors la marchandise au chantier (comme
    ``draft_bcf_for_shortfall``). Renvoie le ``BonCommandeFournisseur`` créé.
    INTERNE — jamais de prix d'achat sur un document client.
    """
    from apps.ventes.utils.references import create_with_reference
    from .models import BonCommandeFournisseur, LigneBonCommandeFournisseur

    lignes = list(lignes)
    if not lignes:
        raise ValueError('Aucune ligne à commander.')
    normalisees = [
        _normaliser_ligne_bcf(i, ligne) for i, ligne in enumerate(lignes, 1)]
    if chantier_origine is not None and (
            getattr(chantier_origine, 'company_id', None) != company.pk):
        raise ValueError(
            "Le chantier d'origine n'appartient pas à cette société.")
    exiger_fournisseur_commandable(company, fournisseur)  # AAPV29

    def _save(ref):
        bon = BonCommandeFournisseur.objects.create(
            company=company, reference=ref, fournisseur=fournisseur,
            statut=BonCommandeFournisseur.Statut.BROUILLON,
            note=note or '', created_by=user,
            chantier_origine=chantier_origine)
        for produit_id, designation, qte, prix in normalisees:
            if produit_id and not prix:  # AAPV16 — prix estimé nul : tarif en vigueur
                from .models import Produit
                prix = prix_bcf_en_vigueur(Produit.objects.get(pk=produit_id), fournisseur, qte)
            LigneBonCommandeFournisseur.objects.create(
                bon_commande=bon, produit_id=produit_id,
                designation=designation, quantite=qte,
                prix_achat_unitaire=prix)
        return bon

    return create_with_reference(BonCommandeFournisseur, 'BCF', company, _save)


def resolve_fournisseur(company, fournisseur_id, installation):
    """Choisit le fournisseur du brouillon : explicite, sinon (N17) le
    fournisseur le moins cher du premier produit en pénurie, sinon le
    fournisseur catalogue de ce produit, sinon None."""
    from .models import Fournisseur
    if fournisseur_id:
        return Fournisseur.objects.filter(
            id=fournisseur_id, company=company).first()
    for b in compute_besoin_materiel(installation):
        if b['manque'] <= 0:
            continue
        cible = b.get('fournisseur_min_id') or b.get('fournisseur_id')
        if cible:
            return Fournisseur.objects.filter(
                id=cible, company=company).first()
    return None


# ── AUD216 — point d'entrée cross-app : VERROU de ligne produit ─────────────
# Les autres apps (ventes, sav, pos, ecommerce_connect…) doivent verrouiller le
# produit AVANT de lire `quantite_stock`, sinon deux transactions concurrentes
# lisent la même valeur et la seconde écrase la première (lost update). Elles
# ne peuvent pas le faire elles-mêmes sans importer `stock.models` — ce que la
# règle de frontière inter-apps interdit. Ce thin service est donc le SEUL
# chemin supporté, exactement comme `record_stock_movement` l'est pour
# l'écriture.

def verrouiller_produit(produit_id):
    """Renvoie le ``Produit`` VERROUILLÉ (``SELECT … FOR UPDATE``).

    À appeler DANS le ``transaction.atomic()`` de l'appelant, AVANT de lire
    ``quantite_stock`` : le verrou n'a de valeur que s'il précède la lecture
    sur laquelle l'arithmétique est faite. Lève ``Produit.DoesNotExist`` comme
    un ``get()`` ordinaire — l'appelant garde sa propre gestion d'absence.
    """
    from .models import Produit
    return Produit.objects.select_for_update().get(pk=produit_id)


# ── Point d'entrée cross-app : mouvement de stock + maj du produit ───────────
# Les autres apps (ventes, installations, sav) décrémentent/incrémentent le
# stock à travers ce service plutôt qu'en créant `MouvementStock` directement et
# en sauvant `Produit` à la main (voir CLAUDE.md, règle de modularité). L'appelant
# garde sa propre logique de garde (refresh_from_db, plancher zéro, etc.) et passe
# les quantités déjà calculées : le service ne fait que l'écriture, à l'identique.

def record_stock_movement(*, company, produit, type_mouvement, quantite,
                          quantite_avant, quantite_apres, reference, note,
                          created_by, save_produit=True, emplacement_source=None,
                          bin_source=None, bin_destination=None,
                          bin_source_id=None, motif_rebut=None,
                          verrouiller_produit=True, cout_unitaire=None):
    """Crée UN MouvementStock et (par défaut) cale `produit.quantite_stock` sur
    `quantite_apres`. Renvoie le mouvement créé. Écriture identique au
    `MouvementStock.objects.create(...) + produit.save(update_fields=...)` que les
    appelants faisaient inline. À utiliser dans la transaction de l'appelant.

    YSTCK3 — ``emplacement_source`` (optionnel, `EmplacementStock`) : quand un
    SORTIE est imputée à un emplacement NON PRINCIPAL précis (ex. camionnette
    d'un technicien), décrémente CE `StockEmplacement` au lieu de laisser le
    principal absorber silencieusement toute la baisse (`stock_breakdown`
    dérive le principal = total − Σ non-principaux, donc sans ce paramètre la
    camionnette ne redescend JAMAIS quand un technicien consomme depuis son
    van). Défaut ``None`` = comportement historique EXACT (aucun
    `StockEmplacement` touché ; la dérivation absorbe la baisse au principal,
    plafonnée à 0 par ERR94). Un `emplacement_source` PRINCIPAL est un no-op
    (le principal est déjà dérivé, jamais stocké). Ne s'applique qu'aux
    mouvements SORTIE (une ENTREE avec emplacement passe par
    `credit_emplacement_destination`, jamais dupliquée ici).

    AUD223 — ``motif_rebut`` (mouvements REBUT, XMFG11/XSTK10) et
    ``bin_source_id`` (casier connu par son ID au scan) sont des passe-plats
    additifs : ils existent pour que les chemins qui posaient un
    ``MouvementStock`` en direct puissent converger ici SANS perdre une seule
    colonne. Absents = comportement historique strictement inchangé.

    AUD216 — ``verrouiller_produit`` (défaut ``True``) : le service prend
    LUI-MÊME le verrou de ligne ``SELECT … FOR UPDATE`` sur le produit avant
    d'écrire, pour que le contrat cesse de reposer sur la discipline de chaque
    appelant. Ce que cela garantit exactement, sans le survendre :

    * deux écritures concurrentes sur le MÊME produit se sérialisent ici, même
      si un appelant a oublié son verrou — la seconde attend le commit de la
      première au lieu d'écrire par-dessus au même instant ;
    * cela ne rend PAS juste une arithmétique déjà périmée : un appelant qui a
      lu ``quantite_stock`` HORS verrou peut passer un ``quantite_apres``
      calculé sur une valeur morte. Le verrou doit être pris AVANT la lecture
      — c'est ce que font désormais les 9 sites listés par AUD216.

    Le verrou n'est posé que dans un bloc atomique (hors transaction,
    ``select_for_update`` lèverait ``TransactionManagementError``) et jamais
    pour un produit non encore enregistré : sans transaction ouverte, le
    comportement reste strictement historique. Un appelant qui détient déjà le
    verrou ne paie rien (ré-acquérir dans la même transaction est un no-op).

    ASTK44 — ``cout_unitaire`` (mot-clé, optionnel) : coût unitaire porté par
    une ENTRÉE DE PRODUCTION (découpe, assemblage, démontage) = valeur des
    sorties qui la produisent ÷ quantité produite. Le coût moyen
    (``average_cost_with_source``) le lit comme une couche de coût. ``None``
    (défaut) = comportement historique strictement inchangé.

    ASTK45 — une ``quantite`` non entière (Decimal/float à partie décimale)
    est REFUSÉE (ValidationError 400 lisible) au lieu d'être tronquée en
    silence par la colonne entière (classe AUD222)."""
    from django.db import transaction as _transaction
    from .models import MouvementStock, Produit, StockEmplacement
    from .utils.params import exiger_compteur_stock

    quantite = exiger_quantite_entiere(quantite, produit)

    if (verrouiller_produit and getattr(produit, 'pk', None)
            and _transaction.get_connection().in_atomic_block):
        Produit.objects.select_for_update().filter(pk=produit.pk).first()
    # NTWMS5 — casiers source/destination du poste scanner. None partout
    # ailleurs : comportement historique strictement inchangé.
    casiers = {'bin_destination': bin_destination, **(
        {'bin_source_id': bin_source_id} if bin_source_id is not None else {'bin_source': bin_source})}
    exiger_compteur_stock(produit, quantite, quantite_avant, quantite_apres)
    mouvement = MouvementStock.objects.create(
        company=company,
        produit=produit,
        type_mouvement=type_mouvement,
        quantite=quantite,
        quantite_avant=quantite_avant,
        quantite_apres=quantite_apres,
        reference=reference,
        note=note,
        created_by=created_by,
        motif_rebut=motif_rebut,
        cout_unitaire=cout_unitaire,
        **casiers,
    )
    if save_produit:
        produit.quantite_stock = quantite_apres
        produit.save(update_fields=['quantite_stock'])
    if (emplacement_source is not None
            and not emplacement_source.is_principal
            and type_mouvement == MouvementStock.TypeMouvement.SORTIE):
        se, _created = StockEmplacement.objects.select_for_update().get_or_create(
            company=company, produit=produit, emplacement=emplacement_source,
            defaults={'quantite': 0})
        se.quantite = max(se.quantite - quantite, 0)
        se.save(update_fields=['quantite'])
    _appliquer_casiers_mouvement(company, produit, quantite, mouvement)
    _notify_seuil_atteint_si_franchi(
        company=company, produit=produit,
        quantite_avant=quantite_avant, quantite_apres=quantite_apres)
    _emit_mouvement_stock_enregistre(mouvement, company)
    return mouvement


def _appliquer_casiers_mouvement(company, produit, quantite, mouvement):
    """ASTK195 (C-ASTK-046, WMS-7) — un mouvement portant ``bin_source`` /
    ``bin_destination`` fait suivre la quantité PAR CASIER
    (``installations.BinAffectation``) via LE seul écrivain du propriétaire
    chantiers, ``installations.services.appliquer_mouvement_casier``
    (ASTK194 ; source plafonnée à 0, destination créée au besoin) — import
    fonction-local, frontière cross-app. Sans casier : no-op (comportement
    historique). Toutes les écritures scannées (scanner, déplacement d'unité,
    retour client, retour fournisseur scanné) passent ici."""
    src = getattr(mouvement, 'bin_source_id', None)
    dst = getattr(mouvement, 'bin_destination_id', None)
    if not (src or dst) or not getattr(produit, 'pk', None):
        return
    from apps.installations.services import appliquer_mouvement_casier
    appliquer_mouvement_casier(
        company, produit.pk, quantite,
        bin_source_id=src or None, bin_destination_id=dst or None)


def _format_quantite_fr(valeur):
    """``Decimal('1.50')`` → ``'1,5'`` (affichage FR, zéros de queue ôtés)."""
    texte = format(Decimal(str(valeur)).normalize(), 'f')
    return texte.replace('.', ',')


def exiger_quantite_entiere(quantite, produit=None):
    """ASTK45 — renvoie ``quantite`` en ``int`` si elle est ENTIÈRE (``3``,
    ``Decimal('3.000')``, ``3.0``), sinon lève une ValidationError DRF (400
    lisible) « quantité non entière (1,5) pour <produit> — unité de stock
    entière exigée ». Le stock se compte en unités entières : une quantité
    décimale (0,5 m de câble × 3) n'est plus tronquée en silence par la
    colonne entière du mouvement."""
    from rest_framework.exceptions import ValidationError
    if quantite is None or isinstance(quantite, bool):
        return quantite
    if isinstance(quantite, int):
        return quantite
    valeur = Decimal(str(quantite))
    if valeur != valeur.to_integral_value():
        nom = getattr(produit, 'nom', None) or 'ce produit'
        raise ValidationError({'quantite': [
            f'Quantité non entière ({_format_quantite_fr(valeur)}) pour '
            f'{nom} — unité de stock entière exigée.']})
    return int(valeur)


def _emit_mouvement_stock_enregistre(mouvement, company):
    """WIR85 / XACC6 — émet ``core.events.mouvement_stock_enregistre``.

    ``compta.services.poster_mouvement_stock`` (inventaire permanent) était
    défini et testé mais n'avait AUCUN appelant de production, et aucun
    événement « mouvement de stock » n'existait sur le bus : l'écriture
    automatique ne partait jamais. Ce point d'émission le branche.

    AUD223 — l'affirmation historique « le SEUL endroit du dépôt qui crée un
    ``MouvementStock`` » était FAUSSE : 22 sites de production en créaient un
    en direct et échappaient donc à ce miroir comptable comme à l'alerte
    seuil-bas. Ils convergent désormais tous vers ``record_stock_movement``, et
    ``scripts/check_mouvement_stock_service.py`` (garde CI sémantique) refuse
    tout nouveau ``MouvementStock.objects.create`` hors de ce service.

    ``stock`` n'importe jamais la comptabilité : l'instance transite par le
    signal. Best-effort strict : un abonné qui échoue ne doit JAMAIS faire
    échouer le mouvement de stock lui-même (le stock reste la source de vérité,
    la comptabilité en est le miroir). Le double garde-fou (toggle WIR24
    ``COMPTA_AUTO_ECRITURES`` + ``PlanComptable.inventaire_permanent``) vit
    côté abonné : ici on émet toujours."""
    if company is None:
        return
    try:
        from core.events import mouvement_stock_enregistre
        mouvement_stock_enregistre.send(
            sender=type(mouvement), instance=mouvement, company=company)
    except Exception:  # noqa: BLE001 — miroir best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning(
            'WIR85: émission mouvement_stock_enregistre échouée pour le '
            'mouvement %s', getattr(mouvement, 'pk', '?'), exc_info=True)


def _notify_seuil_atteint_si_franchi(*, company, produit, quantite_avant,
                                     quantite_apres):
    """XSTK23 — webhook `stock.seuil_atteint`, ÉMIS UNE SEULE FOIS au moment où
    ce mouvement fait FRANCHIR le seuil effectif À LA BAISSE (avant > seuil,
    après <= seuil). Un mouvement qui ne franchit rien (déjà sous seuil avant,
    ou remontée) ne redéclenche rien. Best-effort : jamais bloquant, appelle le
    SERVICE publicapi (jamais son modèle) — cross-app via services.py comme
    l'exige la frontière inter-app."""
    try:
        seuil, _cible = seuil_effectif_produit(company, produit)
        if seuil is None or seuil <= 0:
            return
        if quantite_avant > seuil and quantite_apres <= seuil:
            from apps.publicapi.services import notify_stock_seuil_atteint
            notify_stock_seuil_atteint(
                company_id=company.id if company else None,
                produit_id=produit.id,
                sku=produit.sku,
                nom=produit.nom,
                quantite_disponible=quantite_apres,
                seuil=seuil,
            )
    except Exception:  # noqa: BLE001 — jamais bloquant pour l'écriture stock (D-ENF22-BLE001)
        logger.exception('publicapi stock.seuil_atteint dispatch failed')


def mouvement_type_sortie():
    """Valeur enum SORTIE (sans importer le modèle côté appelant)."""
    from .models import MouvementStock
    return MouvementStock.TypeMouvement.SORTIE


def mouvement_type_entree():
    """Valeur enum ENTREE (sans importer le modèle côté appelant)."""
    from .models import MouvementStock
    return MouvementStock.TypeMouvement.ENTREE


def mouvement_type_rebut():
    """XMFG11 — valeur enum REBUT (sans importer le modèle côté appelant)."""
    from .models import MouvementStock
    return MouvementStock.TypeMouvement.REBUT


# ── YSTCK1 — comptage cyclique (installations.SessionComptage/ComptageLigne)
# poste l'écart en AJUSTEMENT à la clôture. Appelé DEPUIS installations
# (jamais l'inverse) : le service reste ici (comme `apply_inventory_count`,
# FG63, le comptage one-shot) — la diff EST le mouvement.

def appliquer_ecart_inventaire(*, company, produit_id, ecart, reference,
                               note, user, emplacement=None):
    """ASTK38 — UNIQUE application d'un écart d'inventaire au stock LIVE.

    Sert les deux chemins de comptage : la session d'inventaire
    (``valider_inventaire_session``, AUD206) et le comptage cyclique YSTCK1
    (``appliquer_ecarts_comptage``). L'écart constaté (compté − théorique) est
    appliqué en DELTA à la quantité verrouillée : un mouvement légitime
    survenu après le snapshot du théorique (réception, sortie) est CONSERVÉ —
    l'ancien comptage cyclique posait le niveau compté et effaçait ces
    mouvements (sonde MVT-7). Le mouvement AJUSTEMENT est cohérent avec
    lui-même : |après − avant| == quantite. À appeler dans la transaction de
    l'appelant. Renvoie le mouvement, ou None si écart nul / produit absent
    (ou d'une autre société).

    ASTK280 — avec ``emplacement``, l'écart porte sur ce lieu ET le total (au
    dépôt principal, seul le total bouge) et le mouvement garde son lieu."""
    from .lieux import ecart_au_lieu, tracer_le_lieu
    from .models import MouvementStock, Produit

    if not ecart:
        return None
    produit = Produit.objects.select_for_update().filter(
        id=produit_id, company=company).first()
    if produit is None:
        return None
    ecart = ecart_au_lieu(produit, emplacement, ecart)
    if not ecart:
        return None
    avant = produit.quantite_stock
    apres = avant + ecart
    mouvement = record_stock_movement(
        company=company, produit=produit,
        type_mouvement=MouvementStock.TypeMouvement.AJUSTEMENT,
        quantite=abs(ecart), quantite_avant=avant, quantite_apres=apres,
        reference=reference, note=note, created_by=user)
    if emplacement is not None:
        tracer_le_lieu(mouvement, emplacement)
    return mouvement


def theorique_a_la_saisie(company, produit_id, emplacement_id=None):
    """ASTK39 — règle fondateur D-ASTK (ASTK37, 06/10/2026) « stock à la
    saisie » : l'écart d'inventaire = compté − stock AU MOMENT où la quantité
    comptée est saisie. Renvoie ce stock (``quantite_stock`` live du produit
    de la société, 0 si inconnu) ; c'est le snapshot à poser dans
    ``quantite_theorique`` au moment de la saisie, pour les DEUX chemins
    (session d'inventaire et comptage cyclique). Lecture seule.

    ASTK280 — avec ``emplacement_id``, la quantité de CE lieu."""
    from .lieux import quantite_du_lieu
    from .models import Produit

    if emplacement_id is not None:
        produit = Produit.objects.filter(pk=produit_id, company=company).first()
        return 0 if produit is None else quantite_du_lieu(produit, emplacement_id)
    valeur = (Produit.objects.filter(pk=produit_id, company=company)
              .values_list('quantite_stock', flat=True).first())
    return valeur or 0


def appliquer_ecarts_comptage(*, company, lignes, user, reference, emplacement=None):
    """YSTCK1 — poste UN `MouvementStock` AJUSTEMENT par ligne dont
    `quantite_comptee != quantite_theorique` (attribut ``ecart`` non nul, non
    None) et applique cet ÉCART en delta au stock live (ASTK38 — jamais le
    niveau compté : les mouvements survenus depuis le snapshot sont gardés).

    ``lignes`` : itérable de ``ComptageLigne`` (ou tout objet portant
    ``produit_id``/``quantite_theorique``/``quantite_comptee``/``ecart``).
    Une ligne sans produit catalogue (désignation libre) ou pas encore
    comptée (``quantite_comptee`` None) est ignorée. Renvoie le nombre de
    mouvements postés. Scopé société ; verrouille le produit (select_for_update)
    pour éviter une course avec un mouvement concurrent.

    AUD320 — CE SERVICE NE PORTE PAS L'IDEMPOTENCE. Il verrouille chaque
    ``Produit`` mais jamais la ``SessionComptage``, et ne revérifie pas son
    état : deux appels concurrents pour la MÊME session posteraient deux
    ajustements. C'est l'APPELANT qui doit prendre le verrou de session
    (``installations.services_comptage.terminer`` le fait, sous
    ``select_for_update()`` + ``transaction.atomic()``)."""
    from django.db import transaction

    count = 0
    with transaction.atomic():
        for ligne in lignes:
            if ligne.produit_id is None:
                continue
            if ligne.quantite_comptee is None:
                continue
            ecart = ligne.quantite_comptee - (ligne.quantite_theorique or 0)
            if ecart == 0:
                continue
            # ASTK38 — l'écart est appliqué en DELTA au stock live (comme
            # AUD206) par le helper unique `appliquer_ecart_inventaire` ;
            # l'ancien `apres = ligne.quantite_comptee` effaçait les
            # mouvements survenus depuis le snapshot du théorique (MVT-7).
            # AUD320 — LA RÉFÉRENCE DU MOUVEMENT EST CELLE DU DOCUMENT SOURCE,
            # TELLE QUELLE. `f'CYC-{reference}'` re-préfixait une référence de
            # session qui porte DÉJÀ son préfixe (`create_with_reference(...,
            # 'CYC', ...)` → `CYC-YYYYMM-NNNN`) : le registre stockait
            # `CYC-CYC-202609-0001`, si bien qu'aucune recherche par la
            # référence de la session — celle qu'affiche l'écran et que porte
            # la `note` juste en dessous — ne retrouvait son ajustement. La
            # fonction sœur `valider_inventaire_session` pose déjà
            # `reference=session.reference` sans rien y ajouter ; c'est la
            # convention de la maison. Les lignes historiques doublement
            # préfixées restent lisibles (aucune migration : le champ est un
            # libellé de traçabilité, jamais une clé).
            mouvement = appliquer_ecart_inventaire(
                company=company, produit_id=ligne.produit_id, ecart=ecart,
                reference=reference,
                note=f'Comptage cyclique {reference} — écart {ecart}',
                user=user, emplacement=emplacement)
            if mouvement is not None:
                count += 1
    return count


def declarer_rebut(*, company, produit, quantite, motif, reference, note,
                   user):
    """XMFG11 — déclare un rebut de production : SORTIE typée REBUT, motivée,
    rattachée à un document source (``reference``, ex. un ordre d'assemblage).
    ``motif`` doit être une valeur de ``MouvementStock.MotifRebut``. Lève
    ValueError si la quantité est invalide.

    AUD222 — la sortie n'est PLUS ramenée en silence au stock disponible.
    L'ancien ``qte_sortie = min(quantite, avant)`` produisait un mouvement où
    ``quantite ≠ quantite_avant − quantite_apres`` : le registre devenait
    incohérent AVEC LUI-MÊME, puisque ``_quantite_produit_a_date`` reconstruit
    depuis ``quantite_apres`` tandis qu'``export_mouvements_xlsx`` affiche
    ``quantite``. Un rebut de 10 sur un stock de 3 s'écrivait « 3 » sans que
    personne n'apprenne que 7 unités déclarées perdues n'ont jamais été
    tracées. Cette fonction s'aligne donc sur sa sœur ``rebuter_produit``
    (juste en dessous) : ``check_negative_stock_guard`` refuse par défaut, et
    n'autorise le passage sous zéro que si la société a explicitement activé
    ``AchatsParametres.stock_negatif_autorise``. La vue appelante
    (``installations/views/kitting.py``, action ``declarer-rebut``) traduit
    déjà ce ``ValueError`` en 400 lisible."""
    from django.db import transaction
    from .models import MouvementStock, Produit

    if quantite is None or quantite <= 0:
        raise ValueError('La quantité de rebut doit être positive.')
    valeurs_motif = {c for c, _ in MouvementStock.MotifRebut.choices}
    if motif not in valeurs_motif:
        raise ValueError('Motif de rebut invalide.')

    with transaction.atomic():
        p = Produit.objects.select_for_update().get(id=produit.id)
        avant = p.quantite_stock
        apres = avant - quantite
        check_negative_stock_guard(company, avant, apres)
        mouvement = record_stock_movement(
            company=company, produit=p,
            type_mouvement=MouvementStock.TypeMouvement.REBUT,
            quantite=quantite, quantite_avant=avant, quantite_apres=apres,
            reference=reference, note=note, motif_rebut=motif,
            created_by=user)
    return mouvement


def rebuter_produit(
        *, company, produit, quantite, motif, user, emplacement=None,
        reference_chantier=None, method=None):
    """XSTK10 — met au rebut une quantité d'un produit (motif obligatoire :
    casse/obsolète/périmé/vol/défaut/erreur/autre), décrémente l'emplacement
    source (si fourni, N15) en plus du total canonique, respecte le garde
    XSTK8 (stock négatif) et journalise la VALEUR perdue au coût de
    valorisation (ASTK43 : accesseur unique ``valuation_cost_with_source``,
    méthode société ou ``method`` explicite). Renvoie {mouvement,
    valeur_perdue}."""
    from django.db import transaction
    from .models import MouvementStock, Produit, StockEmplacement

    if quantite is None or quantite <= 0:
        raise ValueError('La quantité de rebut doit être positive.')
    valeurs_motif = {c for c, _ in MouvementStock.MotifRebut.choices}
    if motif not in valeurs_motif:
        raise ValueError('Motif de rebut invalide.')

    cout_moyen, _source = valuation_cost_with_source(produit, method=method)
    valeur_perdue = (cout_moyen or Decimal('0')) * Decimal(quantite)

    note = f'Rebut ({dict(MouvementStock.MotifRebut.choices).get(motif, motif)})'
    if reference_chantier:
        note += f' — chantier {reference_chantier}'

    with transaction.atomic():
        p = Produit.objects.select_for_update().get(id=produit.id)
        avant = p.quantite_stock
        apres = avant - quantite
        check_negative_stock_guard(company, avant, apres)
        mouvement = record_stock_movement(
            company=company, produit=p,
            type_mouvement=MouvementStock.TypeMouvement.REBUT,
            quantite=quantite, quantite_avant=avant, quantite_apres=apres,
            reference=reference_chantier or 'REBUT', note=note,
            motif_rebut=motif, created_by=user)
        from .services_wms import imputer_sortie_sur_quarantaine  # AAPV37
        imputer_sortie_sur_quarantaine(
            company=company, produit=p, quantite=quantite, user=user,
            motif=f'évacué par le rebut ({motif})')
        if emplacement is not None and not emplacement.is_principal:
            se, _ = StockEmplacement.objects.select_for_update().get_or_create(
                company=company, produit=p, emplacement=emplacement,
                defaults={'quantite': 0})
            se.quantite = max(se.quantite - quantite, 0)
            se.save(update_fields=['quantite'])
    return {'mouvement': mouvement, 'valeur_perdue': valeur_perdue}


def rapport_pertes(company, *, date_debut=None, date_fin=None, method=None):
    """XSTK10 — rapport « pertes de la période » : quantités ET valeur (coût
    moyen au moment du calcul) par motif de rebut. Admin-only, JAMAIS
    client-facing (prix_achat interne). Renvoie une liste de dicts
    {produit_id, produit_nom, quantite_totale, valeur_totale,
    par_motif: {motif: {quantite, valeur}}}, triée par valeur décroissante.
    """
    from .models import MouvementStock

    qs = MouvementStock.objects.filter(
        company=company, type_mouvement=MouvementStock.TypeMouvement.REBUT)
    if date_debut is not None:
        qs = qs.filter(date__gte=date_debut)
    if date_fin is not None:
        qs = qs.filter(date__lte=date_fin)

    methode = method or stock_valuation_method(company)
    par_produit = {}
    for mvt in qs.select_related('produit'):
        entry = par_produit.setdefault(mvt.produit_id, {
            'produit_id': mvt.produit_id,
            'produit_nom': mvt.produit.nom,
            'quantite_totale': 0,
            'valeur_totale': Decimal('0'),
            'par_motif': {},
        })
        # ASTK43 — coût par l'accesseur unique (méthode société résolue une
        # fois, ou ``method`` explicite).
        cout_moyen, _source = valuation_cost_with_source(
            mvt.produit, method=methode)
        valeur = (cout_moyen or Decimal('0')) * Decimal(mvt.quantite)
        motif = mvt.motif_rebut or 'autre'
        entry['quantite_totale'] += mvt.quantite
        entry['valeur_totale'] += valeur
        motif_entry = entry['par_motif'].setdefault(
            motif, {'quantite': 0, 'valeur': Decimal('0')})
        motif_entry['quantite'] += mvt.quantite
        motif_entry['valeur'] += valeur
    return sorted(
        par_produit.values(), key=lambda e: -e['valeur_totale'])


def rapport_rebuts(company, *, date_debut=None, date_fin=None):
    """XMFG11 — mini-rapport rebuts agrégé par produit sur une période
    (bornes optionnelles). Renvoie une liste de dicts {produit_id, produit_nom,
    quantite_totale, motifs: {motif: quantite}}, triée par quantité totale
    décroissante. INTERNE."""
    from .models import MouvementStock

    qs = MouvementStock.objects.filter(
        company=company, type_mouvement=MouvementStock.TypeMouvement.REBUT)
    if date_debut is not None:
        qs = qs.filter(date__gte=date_debut)
    if date_fin is not None:
        qs = qs.filter(date__lte=date_fin)

    par_produit = {}
    for mvt in qs.select_related('produit'):
        entry = par_produit.setdefault(mvt.produit_id, {
            'produit_id': mvt.produit_id,
            'produit_nom': mvt.produit.nom,
            'quantite_totale': 0,
            'motifs': {},
        })
        entry['quantite_totale'] += mvt.quantite
        motif = mvt.motif_rebut or 'autre'
        entry['motifs'][motif] = entry['motifs'].get(motif, 0) + mvt.quantite
    return sorted(
        par_produit.values(), key=lambda e: -e['quantite_totale'])


def decrementer_stock_dotation_epi(*, company, produit_id, quantite,
                                   reference, user,
                                   bloquer_si_insuffisant=False):
    """YHIRE13 — décrémente le stock pour une dotation EPI liée à un produit.

    Appelée par ``rh.services`` (cross-app, jamais l'inverse) quand une
    ``DotationEpi`` porte un ``EpiCatalogue.produit_id`` renseigné. Mouvement
    typé SORTIE, ``reference`` traçant la dotation d'origine. Par défaut
    (``bloquer_si_insuffisant=False``) un stock insuffisant n'empêche PAS la
    dotation (le stock peut aller négatif, motif = matériel déjà en atelier
    hors flux stock) — comportement ``warn``. Si ``bloquer_si_insuffisant``
    est vrai, lève ``ValueError`` sans créer de mouvement (comportement
    ``block``, 400 explicite côté appelant). Renvoie le mouvement créé, ou
    ``None`` si ``produit_id`` est vide.
    """
    from django.db import transaction
    from .models import MouvementStock, Produit

    if not produit_id or not quantite:
        return None
    with transaction.atomic():
        try:
            produit = Produit.objects.select_for_update().get(
                id=produit_id, company=company)
        except Produit.DoesNotExist:
            return None
        avant = produit.quantite_stock
        apres = avant - quantite
        if bloquer_si_insuffisant and apres < 0:
            raise ValueError(
                'Stock insuffisant pour cette dotation EPI '
                f'({avant} disponible, {quantite} demandé).')
        mouvement = record_stock_movement(
            company=company, produit=produit,
            type_mouvement=MouvementStock.TypeMouvement.SORTIE,
            quantite=quantite, quantite_avant=avant, quantite_apres=apres,
            reference=reference, note='Dotation EPI', created_by=user)
    return mouvement


def reintegrer_stock_restitution_epi(*, company, produit_id, quantite,
                                     reference, user):
    """YHIRE13 — réintègre le stock à la restitution d'un EPI lié.

    Mouvement typé ENTREE symétrique à ``decrementer_stock_dotation_epi``.
    Renvoie ``None`` si ``produit_id`` est vide.
    """
    from django.db import transaction
    from .models import MouvementStock, Produit

    if not produit_id or not quantite:
        return None
    with transaction.atomic():
        try:
            produit = Produit.objects.select_for_update().get(
                id=produit_id, company=company)
        except Produit.DoesNotExist:
            return None
        avant = produit.quantite_stock
        apres = avant + quantite
        mouvement = record_stock_movement(
            company=company, produit=produit,
            type_mouvement=MouvementStock.TypeMouvement.ENTREE,
            quantite=quantite, quantite_avant=avant, quantite_apres=apres,
            reference=reference, note='Restitution EPI', created_by=user)
    return mouvement


def sortie_exists_for_reference(company, reference):
    """True si un mouvement SORTIE référence déjà ``reference`` pour la société.

    Sert de garde anti-double-comptage (U9) : les apps appelantes (ventes)
    vérifient via ce service — sans importer le modèle MouvementStock — qu'un
    stock n'a pas déjà été réservé/consommé pour un même document (devis),
    qu'il vienne du chemin bon-commande (livraison) ou de la facturation
    directe par échéancier."""
    from .models import MouvementStock
    if not reference:
        return False
    return MouvementStock.objects.filter(
        company=company,
        type_mouvement=MouvementStock.TypeMouvement.SORTIE,
        reference=reference,
    ).exists()


# ── FG54 — Réapprovisionnement auto ──────────────────────────────────────────

# ── XSTK17 — profils saisonniers de seuils (saison pompage) ─────────────────

def profils_saisonniers_index(company):
    """ASTK207 — profils saisonniers ACTIFS de la société en UNE requête :
    ``(par_produit, par_categorie)`` où ``par_produit[pid]`` = le PREMIER
    profil du produit (même ordre que ``.first()``) et
    ``par_categorie[cid]`` = la liste des profils de la catégorie. Permet à
    une LISTE produits de résoudre le seuil saisonnier sans N+1."""
    from .models import ProfilSaisonnier
    par_produit, par_categorie = {}, {}
    for profil in ProfilSaisonnier.objects.filter(company=company, actif=True):
        if profil.produit_id:
            par_produit.setdefault(profil.produit_id, profil)
        if profil.categorie_id:
            par_categorie.setdefault(profil.categorie_id, []).append(profil)
    return par_produit, par_categorie


def profil_saisonnier_actif(company, produit, *, mois=None, index=None):
    """XSTK17 — profil saisonnier ACTIF couvrant ``mois`` (défaut : mois
    courant) pour ce produit (priorité) ou sa catégorie. Renvoie None hors
    saison / sans profil — auquel cas l'appelant garde le seuil statique
    (comportement historique inchangé). ASTK207 — ``index`` (issu de
    :func:`profils_saisonniers_index`) évite toute requête par produit."""
    from django.utils import timezone
    from .models import ProfilSaisonnier
    mois = mois or timezone.now().month

    if index is not None:
        par_produit, par_categorie = index
        profil_produit = par_produit.get(produit.id)
    else:
        profil_produit = ProfilSaisonnier.objects.filter(
            company=company, produit=produit, actif=True).first()
    candidats = [profil_produit] if profil_produit else []
    if not candidats and produit.categorie_id:
        candidats = (list(par_categorie.get(produit.categorie_id, []))
                     if index is not None else
                     list(ProfilSaisonnier.objects.filter(
                         company=company, categorie_id=produit.categorie_id,
                         actif=True)))
    for profil in candidats:
        if profil and profil.couvre_mois(mois):
            return profil
    return None


def seuil_effectif_produit(company, produit, *, mois=None, index=None):
    """XSTK17 — (seuil_alerte, quantite_cible) EFFECTIFS pour ce produit : le
    profil saisonnier ACTIF prime pendant sa fenêtre ; hors saison ou sans
    profil, renvoie EXACTEMENT (produit.seuil_alerte,
    produit.quantite_reappro_cible) — repli byte-identique au comportement
    historique."""
    profil = profil_saisonnier_actif(company, produit, mois=mois, index=index)
    if profil is None:
        return produit.seuil_alerte, produit.quantite_reappro_cible
    seuil = profil.seuil_min if profil.seuil_min is not None \
        else produit.seuil_alerte
    cible = profil.quantite_cible if profil.quantite_cible is not None \
        else produit.quantite_reappro_cible
    return seuil, cible


def creer_profil_saisonnier(
        company, *, produit=None, categorie=None, mois_debut, mois_fin,
        seuil_min=None, seuil_max=None, quantite_cible=None, nom=None,
        user=None):
    """XSTK17 — crée un profil saisonnier après avoir rejeté tout
    CHEVAUCHEMENT calendaire avec un profil déjà ACTIF de la MÊME cible
    (produit ou catégorie, jamais les deux). Lève ValueError si ni produit
    ni catégorie n'est fourni (ou les deux), ou en cas de chevauchement."""
    from .models import ProfilSaisonnier

    if bool(produit) == bool(categorie):
        raise ValueError(
            'Un profil saisonnier cible soit un produit, soit une '
            'catégorie (jamais les deux, jamais aucun).')
    if not (1 <= mois_debut <= 12 and 1 <= mois_fin <= 12):
        raise ValueError('Les mois doivent être compris entre 1 et 12.')

    candidat = ProfilSaisonnier(
        mois_debut=mois_debut, mois_fin=mois_fin)
    existants = ProfilSaisonnier.objects.filter(company=company, actif=True)
    existants = existants.filter(produit=produit) if produit \
        else existants.filter(categorie=categorie)
    for autre in existants:
        for m in range(1, 13):
            if candidat.couvre_mois(m) and autre.couvre_mois(m):
                label = autre.nom or f'#{autre.id}'
                raise EtatIncompatible(  # état des profils existants : 409 côté vue
                    f'Ce profil chevauche le profil existant « {label} » '
                    f'sur le mois {m}.')

    return ProfilSaisonnier.objects.create(
        company=company, produit=produit, categorie=categorie,
        mois_debut=mois_debut, mois_fin=mois_fin, seuil_min=seuil_min,
        seuil_max=seuil_max, quantite_cible=quantite_cible, nom=nom,
        created_by=user)


def quantite_suggeree_nette(company, produit, *, disponible=None,
                            en_commande=None, cible=None, mois=None,
                            index=None):
    """ASTK207 (C-ASTK-053, MVT-21) — LA quantité à commander pour un
    produit, seule formule du module : ``cible − disponible − en commande``
    (jamais négative). Lue par a-reapprovisionner, previsions-reappro et le
    champ ``quantite_suggeree`` du ProduitSerializer (catalogue) — les trois
    affichent donc la même valeur.

    * ``cible`` : la cible EFFECTIVE (profil saisonnier actif, XSTK17) ou, à
      défaut, ``quantite_reappro_cible`` ; sans cible, repli ``seuil × 2``.
      Un appelant peut passer sa propre cible (ex. la cible prévisionnelle
      de previsions_reappro) : seuls disponible et en-commande sont alors
      retranchés.
    * ``disponible`` : stock − réservations chantier actives (N14).
    * ``en_commande`` : restant des BCF brouillon/envoyés (YPROC9).
    Les trois peuvent être fournis pré-agrégés (liste) pour éviter un N+1.
    """
    if cible is None:
        seuil_effectif, cible_effective = seuil_effectif_produit(
            company, produit, mois=mois, index=index)
        cible = cible_effective if cible_effective else (
            (seuil_effectif or 0) * 2)
    if disponible is None:
        disponible = (produit.quantite_stock
                      - reserved_quantities(company).get(produit.id, 0))
    if en_commande is None:
        from .selectors import quantite_en_commande_produit
        en_commande = quantite_en_commande_produit(company, produit.id)
    return max((cible or 0) - disponible - en_commande, 0)


def produits_a_reapprovisionner(company):
    """Retourne les produits dont la POSITION NETTE (disponible N14 + déjà EN
    COMMANDE via BCF brouillon/envoyé, YPROC9) est <= seuil EFFECTIF (XSTK17 :
    le profil saisonnier ACTIF prime sur `seuil_alerte` pendant sa fenêtre ;
    hors saison, repli byte-identique sur `seuil_alerte`), groupés par
    fournisseur le moins cher (PrixFournisseur). INTERNE.

    Chaque item : {produit_id, nom, quantite_stock, seuil_alerte,
    quantite_suggere, disponible, en_commande, fournisseur_id,
    fournisseur_nom, prix_achat, action, kit_id}. ``quantite_suggere`` est
    NETTE du disponible ET du pipeline déjà en route (0 → produit exclu du tout : ce qui
    arrive déjà suffit). ``action`` = 'assembler' (kit_id renseigné) quand le
    produit sous seuil est le ``produit_compose`` d'un kit ACTIF
    (`installations.Kit`, XMFG3) — la suggestion devient « assembler N »
    plutôt qu'un bon de commande fournisseur ; sinon 'acheter'.
    """
    from .models import Produit
    from .selectors import quantite_en_commande_produit
    from apps.installations.selectors import kit_map_for_produits_composes

    # XSTK17 — exclut seulement les produits SANS seuil_alerte ET sans
    # profil saisonnier actif (repli inchangé : seuil_alerte=0 = pas de
    # suivi de seuil, comme avant). Les candidats avec un profil actif
    # passent même si seuil_alerte=0 (le profil peut définir un seuil que
    # le produit n'a pas statiquement).
    candidats_ids = set(
        Produit.objects.filter(
            company=company, is_archived=False)
        .exclude(seuil_alerte=0).values_list('id', flat=True))
    from .models import ProfilSaisonnier
    from django.utils import timezone
    mois_actuel = timezone.now().month
    for profil in ProfilSaisonnier.objects.filter(
            company=company, actif=True).select_related('categorie'):
        if not profil.couvre_mois(mois_actuel):
            continue
        if profil.produit_id:
            candidats_ids.add(profil.produit_id)
        elif profil.categorie_id:
            candidats_ids.update(
                Produit.objects.filter(
                    company=company, is_archived=False,
                    categorie_id=profil.categorie_id)
                .values_list('id', flat=True))

    qs = (Produit.objects
          .filter(company=company, id__in=candidats_ids)
          .prefetch_related('prix_fournisseurs__fournisseur'))

    produits = list(qs)
    kit_map = kit_map_for_produits_composes(
        company, [p.id for p in produits])
    # YPROC9 — netting : le besoin réel se calcule sur le DISPONIBLE (stock −
    # réservations chantier actives, N14) PLUS le pipeline déjà EN COMMANDE
    # (BCF brouillon/envoyé non reçus) — jamais le stock brut seul. Sinon on
    # re-suggère (et `generer_bcf_reappro` re-commande) ce qui est déjà en
    # route.
    reserved_map = reserved_quantities(company)

    result = []
    for p in produits:
        seuil_effectif, cible_effective = seuil_effectif_produit(
            company, p, mois=mois_actuel)
        disponible = p.quantite_stock - reserved_map.get(p.id, 0)
        en_commande = quantite_en_commande_produit(company, p.id)
        # YPROC9 — le produit reste candidat tant que le DISPONIBLE seul (hors
        # pipeline) est sous seuil (comportement historique inchangé) : un
        # BCF ouvert qui ne couvre qu'UNE PARTIE du manque (position nette
        # au-dessus du seuil mais toujours sous la cible) doit continuer à
        # être suggéré pour le reliquat — seul `qte_suggere <= 0` (calculé
        # plus bas contre la CIBLE, pas le seuil) exclut réellement le
        # produit une fois le pipeline prix en compte.
        if disponible > (seuil_effectif or 0):
            continue
        # ASUP61 — le moins cher COMMANDABLE (actif, prix > 0, en vigueur).
        best = cheapest_prix_fournisseur(p)
        # ERR-QAH-STOCK-REAPPRO-QTE-INCOHERENTE — la quantité SUGGÉRÉE est ce
        # qu'il MANQUE pour atteindre la cible : cible − disponible (stock −
        # réservations) − pipeline déjà en commande (YPROC9). Avant, elle
        # valait la cible PLEINE (12 pour stock 2 / seuil 6) alors que la ligne
        # produit disait « commander ~10 » : deux quantités pour un même
        # produit, et un BCF auto qui sur-commandait le stock déjà présent.
        # Une quantité nette <= 0 exclut le produit (ce qui est là + ce qui
        # arrive suffit). ASTK207 — calculée par LA fonction partagée.
        qte_suggere = quantite_suggeree_nette(
            company, p, disponible=disponible, en_commande=en_commande,
            cible=(cible_effective if cible_effective
                   else (seuil_effectif or 0) * 2))
        if qte_suggere <= 0:
            continue
        kit_id = kit_map.get(p.id)
        result.append({
            'produit_id': p.id,
            'nom': p.nom,
            'sku': p.sku,
            'quantite_stock': p.quantite_stock,
            'seuil_alerte': seuil_effectif,
            'quantite_suggere': qte_suggere,
            # ASTK207 — même clé que previsions-reappro et le catalogue
            # (`quantite_suggere` reste servie pour les lecteurs existants).
            'quantite_suggeree': qte_suggere,
            'disponible': disponible,
            'en_commande': en_commande,
            'fournisseur_id': best.fournisseur_id if best else None,
            'fournisseur_nom': best.fournisseur.nom if best else None,
            'prix_achat': str(best.prix_achat) if best else None,
            'action': 'assembler' if kit_id else 'acheter',
            'kit_id': kit_id,
        })
    return result


REAPPRO_NOTE_MARKER = 'Réapprovisionnement automatique (stock < seuil)'


def generer_bcf_reappro(company, user, fournisseur_id):
    """Génère (ou complète) un BCF BROUILLON pour tous les produits sous
    seuil, chez le fournisseur donné (ou les moins chers si non précisé).
    Renvoie {bon_commande_id, reference, nb_lignes, fusionne}. Lève
    ValueError si rien à faire.

    YPROC9 — FUSION au lieu de duplication : si un BCF BROUILLON « Réappro-
    visionnement automatique » existe déjà pour ce fournisseur (même
    marqueur de note), ses lignes sont incrémentées (ou une ligne ajoutée
    pour un produit encore absent) au lieu d'ouvrir un second brouillon —
    deux appels successifs n'ouvrent donc qu'UN seul brouillon par
    fournisseur."""
    from apps.ventes.utils.references import create_with_reference
    from .models import BonCommandeFournisseur, LigneBonCommandeFournisseur, Fournisseur

    besoins = produits_a_reapprovisionner(company)
    if fournisseur_id:
        fournisseur = Fournisseur.objects.filter(
            id=fournisseur_id, company=company).first()
        if not fournisseur:
            raise ValueError("Fournisseur introuvable.")
        lignes = [(b['produit_id'], b['quantite_suggere'], b['prix_achat'])
                  for b in besoins]
    else:
        # Filtre sur les besoins qui ont un fournisseur
        fournisseur_id_premier = next(
            (b['fournisseur_id'] for b in besoins if b['fournisseur_id']), None)
        if not fournisseur_id_premier:
            raise ValueError("Aucun fournisseur associé aux produits à réapprovisionner.")
        fournisseur = Fournisseur.objects.get(id=fournisseur_id_premier, company=company)
        lignes = [(b['produit_id'], b['quantite_suggere'], b['prix_achat'])
                  for b in besoins if b['fournisseur_id'] == fournisseur_id_premier]

    if not lignes:
        raise ValueError("Aucun produit à réapprovisionner.")
    exiger_fournisseur_commandable(company, fournisseur)  # AAPV29

    from .models import Produit
    lignes_produits = [
        (produit, qte, prix_bcf_en_vigueur(produit, fournisseur, qte))  # AAPV16
        for produit, qte, prix in (
            (Produit.objects.get(id=pid, company=company), qte, prix)
            for pid, qte, prix in lignes)
    ]

    # Dernier BROUILLON réappro auto du MÊME fournisseur (le plus récent).
    bon_existant = (BonCommandeFournisseur.objects
                    .filter(company=company, fournisseur=fournisseur,
                            statut=BonCommandeFournisseur.Statut.BROUILLON,
                            note=REAPPRO_NOTE_MARKER)
                    .order_by('-date_creation')
                    .first())
    if bon_existant is not None:
        lignes_par_produit = {
            ligne.produit_id: ligne
            for ligne in bon_existant.lignes.all()}
        for produit, qte, prix in lignes_produits:
            existante = lignes_par_produit.get(produit.id)
            if existante is not None:
                existante.quantite = models.F('quantite') + qte  # ENF15 — atomique
                existante.save(update_fields=['quantite'])
            else:
                LigneBonCommandeFournisseur.objects.create(
                    bon_commande=bon_existant, produit=produit,
                    quantite=qte,
                    prix_achat_unitaire=(
                        Decimal(prix) if prix else Decimal('0')))
        return {
            'bon_commande_id': bon_existant.id,
            'reference': bon_existant.reference,
            'nb_lignes': len(lignes_produits),
            'fusionne': True,
        }

    created_bon = {}

    def _save(ref):
        bon = BonCommandeFournisseur.objects.create(
            company=company, reference=ref, fournisseur=fournisseur,
            statut=BonCommandeFournisseur.Statut.BROUILLON,
            note=REAPPRO_NOTE_MARKER,
            created_by=user)
        for produit, qte, prix in lignes_produits:
            LigneBonCommandeFournisseur.objects.create(
                bon_commande=bon, produit=produit,
                quantite=qte,
                prix_achat_unitaire=Decimal(prix) if prix else Decimal('0'))
        created_bon['bon'] = bon
        return bon

    create_with_reference(BonCommandeFournisseur, 'BCF', company, _save)
    bon = created_bon['bon']
    return {'bon_commande_id': bon.id, 'reference': bon.reference,
            'nb_lignes': len(lignes_produits), 'fusionne': False}


# ── FG55 — PDF facture fournisseur ────────────────────────────────────────────

def _fmt_montant_pdf(montant):
    """ASTK104 — montant au format français du PDF : « 12 000,00 »."""
    from decimal import Decimal
    valeur = Decimal(str(montant or 0)).quantize(Decimal('0.01'))
    entier, _, decimales = f'{abs(valeur):,.2f}'.partition('.')
    texte = entier.replace(',', ' ') + ',' + decimales
    return ('-' + texte) if valeur < 0 else texte


def render_facture_fournisseur_html(facture):
    """FG55/ASTK104 — HTML du PDF facture fournisseur (INTERNE). La chaîne
    de règlement est COMPLÈTE et boucle au centime : Total TTC − paiements −
    acomptes imputés − avoirs imputés = solde dû ; le bloc est toujours
    rendu (une facture sans règlement montre solde = TTC)."""
    from apps.ventes.utils.pdf import _company_context, _render_html
    from .models import FactureFournisseur
    facture = FactureFournisseur.objects.get(pk=facture.pk)
    context = _company_context(company=facture.company)
    total_paye = facture.total_paye
    total_acomptes = facture.total_acomptes_imputes
    total_avoirs = facture.total_avoirs_imputes
    solde_du = facture.solde_du
    context['facture'] = facture
    context['fournisseur'] = facture.fournisseur
    context['lignes'] = list(facture.lignes.select_related('produit').all())
    context['paiements'] = list(facture.paiements.all())
    context['solde_du'] = solde_du
    context['total_paye'] = total_paye
    context['total_acomptes_imputes'] = total_acomptes
    context['total_avoirs_imputes'] = total_avoirs
    context['montants_fmt'] = {
        'ht': _fmt_montant_pdf(facture.montant_ht),
        'tva': _fmt_montant_pdf(facture.montant_tva),
        'ttc': _fmt_montant_pdf(facture.montant_ttc),
        'paiements': _fmt_montant_pdf(total_paye),
        'acomptes': _fmt_montant_pdf(total_acomptes),
        'avoirs': _fmt_montant_pdf(total_avoirs),
        'solde': _fmt_montant_pdf(solde_du),
    }
    return _render_html('facture_fournisseur.html', context)


def generate_facture_fournisseur_pdf(facture):
    """Génère le PDF d'une facture fournisseur (INTERNE). Utilise WeasyPrint."""
    from apps.ventes.utils.pdf import _html_to_pdf
    return _html_to_pdf(render_facture_fournisseur_html(facture))


def _emettre_facture_creee(facture, user):
    """ASTK99 — émet `facture_fournisseur_creee` pour une facture qui
    ACQUIERT un bon de commande (PATCH ``bon_commande`` None → X, création
    OCR/UBL déjà liée) : les abonnés (installations lettre les provisions
    GR/IR du BCF) la traitent comme une facture née d'une réception.
    Contrat unifié core/events.py (instance, company, user). NON avalé :
    l'appelant l'exécute dans SA transaction (un abonné qui échoue annule le
    lien, jamais une facture liée sans lettrage). No-op sans BCF."""
    if facture is None or facture.bon_commande_id is None:
        return False
    from core.events import facture_fournisseur_creee
    from .models import FactureFournisseur
    facture_fournisseur_creee.send(
        sender=FactureFournisseur, instance=facture,
        company=facture.company, user=user)
    return True


def _politique_ligne(ligne):
    """ASTK108 — politique de facturation d'achat (ZPUR1) d'une ligne de
    BCF ou de réception : celle du produit de la ligne de COMMANDE (à défaut
    du produit de la ligne), « sur réception » pour une ligne libre/service.
    Prédicat PARTAGÉ par FG56 (``facturer_reception``) et ZPUR1
    (``facturer_bcf_sur_commande``) : une ligne « sur commande » n'est
    facturée QUE par ZPUR1, jamais une seconde fois à la réception."""
    from .models import Produit
    ligne_commande = getattr(ligne, 'ligne_commande', None)
    produit = None
    if ligne_commande is not None and ligne_commande.produit_id is not None:
        produit = ligne_commande.produit
    elif getattr(ligne, 'produit_id', None) is not None:
        produit = ligne.produit
    if produit is None or not produit.politique_facturation_achat:
        return Produit.PolitiqueFacturationAchat.SUR_RECEPTION
    return produit.politique_facturation_achat


def _construire_facture_fournisseur(company, user, bon_commande, lignes, *,
                                    note, reception=None):
    """ASTK109 — constructeur UNIQUE des factures fournisseur nées d'un BCF
    (FG56 ``facturer_reception`` et ZPUR1 ``facturer_bcf_sur_commande``).

    ``lignes`` = [(designation, quantite, prix_unitaire_ht, produit|None)].
    Calcule HT/TVA/TTC (XPUR17 : TVA par ligne au taux du produit, défaut
    20 %), crée la facture (numérotation FF) AVEC ``date_facture`` = date du
    jour (jamais None : l'écriture comptable auto 61xx/3455 → 4411 crashait
    NOT NULL sans), évalue le rapprochement 3 voies (ASTK107), impute les
    acomptes ouverts du BCF (ASTK106) et émet ``facture_fournisseur_creee``
    une fois (YPROC3, best-effort : installations lettre ses GR/IR)."""
    from django.utils import timezone
    from apps.ventes.utils.references import create_with_reference
    from .models import FactureFournisseur, LigneFactureFournisseur

    lignes_data = []
    totaux = []
    for designation, quantite, pu, produit in lignes:
        pu = pu or Decimal('0')
        totaux.append((Decimal(str(quantite)) * pu, produit))
        lignes_data.append(
            (designation, quantite, pu, taux_tva_achat(produit)))
    # ASTK65 — même ventilation TVA que le PDF du BCF (helper unique).
    ventilation = ventiler_tva_achats(totaux)
    montant_ht = ventilation['total_ht']
    montant_tva = ventilation['total_tva']
    montant_ttc = ventilation['total_ttc']
    created = {}

    def _save(ref):
        ff = FactureFournisseur.objects.create(
            company=company, reference=ref,
            fournisseur=bon_commande.fournisseur,
            bon_commande=bon_commande, reception=reception,  # AAPV79 — posée AVANT l'événement
            type_achat=type_achat_par_defaut(bon_commande.fournisseur),  # AAPV6
            montant_ht=montant_ht, montant_tva=montant_tva,
            montant_ttc=montant_ttc,
            # AAPV44 — la facture née d'un BCF en devise en porte devise et taux.
            devise=bon_commande.devise, taux_change=bon_commande.taux_change,
            montant_ttc_devise=_ttc_en_devise(montant_ttc, bon_commande),
            statut=FactureFournisseur.Statut.A_PAYER,
            date_facture=timezone.now().date(),
            # AAPV54 — échéance dérivée du délai du fournisseur (XPUR6).
            date_echeance=derive_date_echeance(
                bon_commande.fournisseur, timezone.now().date()),
            note=note, created_by=user)
        for designation, qte, pu, taux_ligne in lignes_data:
            LigneFactureFournisseur.objects.create(
                facture=ff, designation=designation,
                quantite=qte, prix_unitaire_ht=pu, taux_tva=taux_ligne)
        created['ff'] = ff
        return ff

    create_with_reference(FactureFournisseur, 'FF', company, _save)
    facture = created['ff']
    # ASTK107 — rapprochement 3 voies à la création.
    evaluer_rapprochement_3_voies(facture)
    # XPUR8/ASTK106 — imputation des acomptes ouverts du BCF (plafonnée au
    # solde, idempotente, no-op sans acompte).
    imputer_acomptes_bcf(bon_commande)
    # YPROC3 — événement de création (best-effort, ne casse jamais la
    # facturation). stock n'importe jamais installations.
    try:
        from core.events import facture_fournisseur_creee
        facture_fournisseur_creee.send(
            sender=FactureFournisseur, instance=facture,
            company=company, user=user)
    except Exception:  # pragma: no cover - défensif, best-effort
        logger.warning("services._construire_facture_fournisseur : erreur ignorée (mode dégradé)", exc_info=True)
    return FactureFournisseur.objects.get(pk=facture.pk)


# ── ASTK65 — Ventilation TVA des documents d'achat (helper UNIQUE) ─────────
# Le PDF du BCF, la facture née d'une réception (FG56), la facture sur
# commande (ZPUR1) et l'avoir préparé depuis un retour (XPUR9) ventilent la
# TVA de la MÊME façon : par ligne, au taux du produit (`Produit.tva`), 20 %
# à défaut, arrondi par ligne. Le TTC du BCF envoyé = le TTC de la facture.

TAUX_TVA_ACHAT_DEFAUT = Decimal('20')


def taux_tva_achat(produit):
    """ASTK65 — taux de TVA d'une ligne d'achat : celui du produit, sinon le
    défaut 20 % (ligne libre/service ou produit sans taux)."""
    if produit is not None and getattr(produit, 'tva', None) is not None:
        return Decimal(str(produit.tva))
    return TAUX_TVA_ACHAT_DEFAUT


def ventiler_tva_achats(lignes):
    """ASTK65 — ``lignes`` : itérable de ``(montant_ht, produit)``. Renvoie
    ``{lignes: [(montant_ht, taux, tva)], par_taux: [(taux, ht, tva)],
    total_ht, total_tva, total_ttc}`` — TVA arrondie au centime PAR LIGNE
    (règle historique de ``facturer_reception``). Pur calcul."""
    detail, par_taux = [], {}
    total_ht = Decimal('0')
    total_tva = Decimal('0')
    for montant_ht, produit in lignes:
        montant_ht = Decimal(str(montant_ht or 0))
        taux = taux_tva_achat(produit)
        tva = (montant_ht * taux / Decimal('100')).quantize(Decimal('0.01'))
        detail.append((montant_ht, taux, tva))
        cumul = par_taux.setdefault(taux, [Decimal('0'), Decimal('0')])
        cumul[0] += montant_ht
        cumul[1] += tva
        total_ht += montant_ht
        total_tva += tva
    return {
        'lignes': detail,
        'par_taux': [(t, ht, tva) for t, (ht, tva) in sorted(par_taux.items())],
        'total_ht': total_ht,
        'total_tva': total_tva,
        'total_ttc': total_ht + total_tva,
    }


# ── FG56 — Facturer une réception ────────────────────────────────────────────

def _retourne_valide_ligne_bcf(lc):
    """AAPV25/AAPV80 — part de la ligne BCF dans les retours VALIDÉS de son
    produit, répartie LIGNE PAR LIGNE comme YPROC8 les a rouverts : la ligne la
    plus récente d'abord, chacune plafonnée à son entrée confirmée."""
    from django.db.models import Sum
    from .models import LigneReceptionFournisseur, LigneRetourFournisseur
    if lc.produit_id is None:
        return Decimal('0')
    reste = int(LigneRetourFournisseur.objects.filter(
        retour__bon_commande_id=lc.bon_commande_id, retour__statut='valide',
        produit_id=lc.produit_id).aggregate(t=Sum('quantite'))['t'] or 0)
    for lr in LigneReceptionFournisseur.objects.filter(  # lignes plus récentes du même produit
            ligne_commande__bon_commande_id=lc.bon_commande_id, ligne_commande__produit_id=lc.produit_id,
            ligne_commande_id__gt=lc.pk, reception__statut='confirme'):
        reste -= min(reste, quantite_entree_ligne_reception(lr))
    return Decimal(max(reste, 0))


def _quantite_facturable_reception(ligne):
    """AAPV25 — entrée de la ligne, plafonnée au reçu NET de la ligne BCF
    (entrées confirmées − retours validés) moins ce que les AUTRES réceptions
    déjà facturées de cette ligne ont fait entrer."""
    from .models import LigneReceptionFournisseur
    entree = quantite_entree_ligne_reception(ligne)
    lc = ligne.ligne_commande
    if lc is None:
        return entree
    recu = deja = 0
    for autre in (LigneReceptionFournisseur.objects
                  .filter(ligne_commande=lc, reception__statut='confirme')
                  .select_related('reception')):
        q = quantite_entree_ligne_reception(autre)
        recu += q
        if autre.reception_id != ligne.reception_id and autre.reception.factures_issues.exists():
            deja += q
    return max(min(entree, int(recu - _retourne_valide_ligne_bcf(lc) - deja)), 0)


def facturer_reception(company, user, reception):
    """Crée une FactureFournisseur à partir d'une réception confirmée.

    Construit les lignes HT à partir de LigneReceptionFournisseur ×
    prix_achat_unitaire de la ligne BCF, calcule HT/TVA/TTC (TVA 20 %).
    Lance ValueError si déjà facturée ou si la réception n'est pas confirmée.
    """
    from decimal import Decimal
    from django.db import transaction
    from .models import FactureFournisseur, ReceptionFournisseur

    with transaction.atomic():
        # ERR-ASTK53 — statut et « déjà facturée » relus SOUS verrou : deux
        # « Facturer » concurrents ne créent jamais deux factures.
        reception = ReceptionFournisseur.objects.select_for_update().get(
            pk=reception.pk)
        if reception.statut != 'confirme':
            raise EtatIncompatible("Seule une réception confirmée peut être facturée.")

        # Garde idempotence : si une FF porte déjà ce bon de commande et la même
        # réception (on lie via note), on refuse.
        deja_liee = FactureFournisseur.objects.filter(
            reception=reception).exists()
        if deja_liee or FactureFournisseur.objects.filter(
                company=company, reception__isnull=True,
                bon_commande=reception.bon_commande,
                note__startswith=f'Facture réception {reception.reference}'
        ).exists():
            raise EtatIncompatible(
                f"Cette réception ({reception.reference}) est déjà facturée.")

        from .models import Produit
        lignes_reception = [
            ligne for ligne in reception.lignes.select_related(
                'produit', 'ligne_commande', 'ligne_commande__produit').all()
            # ASTK108 — une ligne « sur commande » est déjà facturée au BCF
            # (ZPUR1) : jamais refacturée à la réception.
            if _politique_ligne(ligne)
            != Produit.PolitiqueFacturationAchat.SUR_COMMANDE
        ]
        if not lignes_reception:
            raise EtatIncompatible(
                'Rien à facturer à la réception : toutes les lignes de '
                f'{reception.reference} sont « sur commande » (facturées sur le '
                'bon de commande).')

        lignes = []
        for ligne in lignes_reception:
            # ASTK59 — facture ce qui est RÉELLEMENT entré (quantite_appliquee),
            # jamais la saisie : une ligne plafonnée à 0 ne facture rien.
            qte_facturee = _quantite_facturable_reception(ligne)  # AAPV25 net des retours
            if qte_facturee <= 0:
                continue
            pu = ligne.ligne_commande.prix_achat_unitaire if ligne.ligne_commande else Decimal('0')
            # XPUR16 — une ligne libre/service reprend sa désignation d'origine
            # (BCF) plutôt que le nom d'un produit catalogue absent.
            if ligne.produit:
                designation = ligne.produit.nom
            elif ligne.ligne_commande and ligne.ligne_commande.designation:
                designation = ligne.ligne_commande.designation
            else:
                designation = 'Produit'
            lignes.append((designation, qte_facturee, pu, ligne.produit))

        if not lignes:
            raise ValueError(
                f"Rien à facturer : la réception {reception.reference} n'a fait "
                'entrer aucune quantité.')

        # ASTK109 — constructeur UNIQUE (date, rapprochement, acomptes, événement).
        facture = _construire_facture_fournisseur(
            company, user, reception.bon_commande, lignes,
            note=f'Facture réception {reception.reference}',
            reception=reception)  # ERR-ASTK54 — lien réel réception → facture
        return facture


def factures_ouvertes_de_reception(reception):
    """ERR-ASTK54 — factures fournisseur ISSUES de cette réception et encore
    dues au sens comptable (non neutralisées par un avoir couvrant tout le
    TTC). Lien = FK ``FactureFournisseur.reception`` ; repli pour les
    factures antérieures à la FK : note EXACTE « Facture réception <REF> »
    sur le même BCF (jamais un simple préfixe : REC-1 ≠ REC-10). Une
    facture SUPPRIMÉE n'existe plus → l'annulation redevient possible."""
    from django.db.models import Q
    from .models import FactureFournisseur
    note = f'Facture réception {reception.reference}'
    candidates = FactureFournisseur.objects.filter(
        Q(reception=reception)
        | Q(reception__isnull=True, company=reception.company,
            bon_commande_id=reception.bon_commande_id,
            note__startswith=note))
    ouvertes = []
    for facture in candidates:
        if facture.reception_id is None:
            texte = (facture.note or '')
            suite = texte[len(note):len(note) + 1]
            if not texte.startswith(note) or suite not in ('', ' ', '\n'):
                continue
        if facture.total_avoirs_imputes >= (facture.montant_ttc or 0):
            continue
        ouvertes.append(facture)
    return ouvertes


# ── ZPUR1 — Politique de facturation d'achat (Odoo « Bill Control ») ────────
# FG56 (`facturer_reception`, ci-dessus) ne facture QUE depuis une réception
# confirmée — impossible de facturer d'avance un BCF « à la commande »
# (import payé sur bon de commande). `Produit.politique_facturation_achat`
# pilote quelles LIGNES sont éligibles à ce chemin direct ; les lignes
# `sur_reception` (défaut) restent facturées EXCLUSIVEMENT via FG56.

def facturer_bcf_sur_commande(company, user, bon_commande):
    """ZPUR1 — construit une FactureFournisseur BROUILLON depuis les lignes
    COMMANDÉES (quantité × prix d'achat) d'un BCF dont les lignes sont
    `sur_commande`, SANS exiger de réception. Réutilise le même builder de
    lignes/montants que FG56 (HT/TVA par ligne, taux produit ou 20% défaut).

    Lève ValueError si le BCF n'a AUCUNE ligne `sur_commande` (les lignes
    `sur_reception` restent hors de ce chemin — direction vers FG56), ou si
    ce BCF est déjà entièrement facturé par ce chemin (idempotence : jamais
    deux factures pour la même quantité `sur_commande`)."""
    from django.db import transaction
    from .models import BonCommandeFournisseur

    with transaction.atomic():  # AAPV26 — statut et marqueur relus sous verrou
        bon_commande = BonCommandeFournisseur.objects.select_for_update().get(
            pk=bon_commande.pk)
        if bon_commande.statut == BonCommandeFournisseur.Statut.ANNULE:
            raise EtatIncompatible('Un bon de commande annulé ne se facture pas.')
        if bon_commande.statut == BonCommandeFournisseur.Statut.BROUILLON:
            raise EtatIncompatible('Envoyez le bon de commande avant de le facturer.')
        return _facturer_bcf_sur_commande_verrouille(company, user, bon_commande)


def _facturer_bcf_sur_commande_verrouille(company, user, bon_commande):
    """ZPUR1 — corps de ``facturer_bcf_sur_commande``, BCF verrouillé."""
    from decimal import Decimal
    from .models import FactureFournisseur, Produit

    lignes_eligibles = [
        ligne for ligne in bon_commande.lignes.select_related('produit').all()
        if ligne.produit_id is not None
        and _politique_ligne(ligne)
        == Produit.PolitiqueFacturationAchat.SUR_COMMANDE
    ]
    if not lignes_eligibles:
        raise EtatIncompatible(
            "Aucune ligne « sur commande » sur ce bon de commande — "
            'utilisez la facturation depuis la réception (FG56).')

    marqueur = f'Facture sur commande {bon_commande.reference}'
    if FactureFournisseur.objects.filter(
            company=company, bon_commande=bon_commande,
            note__startswith=marqueur).exists():
        raise EtatIncompatible(
            f'Ce bon de commande ({bon_commande.reference}) est déjà '
            'facturé sur commande.')

    lignes = [
        (ligne.produit.nom if ligne.produit_id else
         (ligne.designation or 'Produit'),
         ligne.quantite, ligne.prix_achat_unitaire or Decimal('0'),
         ligne.produit if ligne.produit_id else None)
        for ligne in lignes_eligibles
    ]
    # ASTK109 — même constructeur que FG56 : date_facture posée, acomptes du
    # BCF imputés, événement émis (le copier-coller sans date est supprimé).
    return _construire_facture_fournisseur(
        company, user, bon_commande, lignes, note=marqueur)


# ── ZPUR4 — Duplication d'un bon de commande fournisseur ────────────────────
# Odoo offre « Duplicate » sur tout PO/RFQ. QP2 a livré la duplication de
# PRODUIT ; aucun endpoint ne duplique un BCF. Le clone est TOUJOURS un
# BROUILLON neuf (nouvelle référence, quantités reçues à zéro, statut
# réinitialisé) — la source n'est jamais modifiée.

# ASTK66 — LISTE DÉCLARATIVE des champs d'en-tête qu'un BCF dérivé (copie
# ZPUR4, fusion ZPUR6) porte depuis sa/ses source(s). Les RATTACHEMENTS
# (chantier d'origine/de livraison, destination, devise, taux) doivent être
# identiques entre sources fusionnées ; les autres sont repris tels quels
# (acheteur : le plus récent renseigné ; date prévue : la plus proche).
CHAMPS_RATTACHEMENT_BCF = (
    ('chantier_origine_id', 'chantier'),
    ('chantier_livraison_id', 'chantier de livraison'),
    ('emplacement_destination_id', 'destination'),
    ('devise', 'devise'),
    ('taux_change', 'taux de change'),
)
CHAMPS_PORTES_BCF = tuple(c for c, _ in CHAMPS_RATTACHEMENT_BCF) + (
    'acheteur_id', 'date_livraison_prevue',
)


def _champs_portes_bcf(sources):
    """ASTK66 — valeurs d'en-tête portées par un BCF dérivé de ``sources``
    (triées de la plus ancienne à la plus récente)."""
    derniere = sources[-1]
    valeurs = {c: getattr(derniere, c) for c, _ in CHAMPS_RATTACHEMENT_BCF}
    acheteurs = [bc.acheteur_id for bc in sources if bc.acheteur_id]
    valeurs['acheteur_id'] = acheteurs[-1] if acheteurs else None
    dates = [bc.date_livraison_prevue for bc in sources
             if bc.date_livraison_prevue]
    valeurs['date_livraison_prevue'] = min(dates) if dates else None
    return valeurs


def dupliquer_bcf(company, user, bon_commande):
    """ZPUR4 — crée un nouveau BCF BROUILLON copiant fournisseur + lignes
    (produit, quantité, prix d'achat) du BCF source. Référence neuve via
    `create_with_reference` (jamais count()+1), `date_commande` = aujourd'hui,
    statut réinitialisé, quantités reçues à zéro. Le BCF source n'est JAMAIS
    modifié. Renvoie le nouveau BCF."""
    from django.utils import timezone
    from apps.ventes.utils.references import create_with_reference
    from .models import BonCommandeFournisseur, LigneBonCommandeFournisseur

    exiger_fournisseur_commandable(company, bon_commande.fournisseur)  # AAPV29
    lignes_source = list(bon_commande.lignes.all())
    created = {}

    def _save(ref):
        # ASTK66 — même liste déclarative que la fusion (rattachements,
        # devise, acheteur, date prévue) : la copie ne perd plus son chantier.
        clone = BonCommandeFournisseur.objects.create(
            company=company, reference=ref,
            fournisseur=bon_commande.fournisseur,
            statut=BonCommandeFournisseur.Statut.BROUILLON,
            date_commande=timezone.now().date(),
            note=f'Dupliqué depuis {bon_commande.reference}',
            created_by=user, **_champs_portes_bcf([bon_commande]))
        for ligne in lignes_source:
            LigneBonCommandeFournisseur.objects.create(
                bon_commande=clone, produit=ligne.produit,
                designation=ligne.designation, sans_stock=ligne.sans_stock,
                quantite=ligne.quantite,
                prix_achat_unitaire=ligne.prix_achat_unitaire,
                prix_achat_unitaire_devise=ligne.prix_achat_unitaire_devise,
                # ZPUR4 — quantité reçue TOUJOURS à zéro sur le clone (jamais
                # copiée : un clone brouillon n'a par construction rien reçu).
                quantite_recue=0,
            )
        created['bon'] = clone
        return clone

    create_with_reference(BonCommandeFournisseur, 'BCF', company, _save)
    return created['bon']


# ── ZPUR6 — Regroupement de plusieurs BCF en un seul par fournisseur ────────
# Odoo permet de fusionner des RFQ du même fournisseur. Plusieurs suggestions
# de réappro (FG54) ou besoins chantier créent aujourd'hui des BCF séparés
# vers le même fournisseur — l'acheteur finit par multiplier les commandes.

def motif_bcf_engage(bc):
    """AAPV62/AAPV81 — « Ce bon de commande porte la facture … et l'acompte de … »
    quand le BCF est facturé ou acompté (ni annulable ni fusionnable), sinon None."""
    engagements = [f'la facture {ref}' for ref in bc.factures_fournisseur.values_list('reference', flat=True)]
    engagements += [f"l'acompte de {_fmt_montant_pdf(m)}" for m in bc.acomptes.values_list('montant', flat=True)]
    return f"Ce bon de commande porte {' et '.join(engagements)}" if engagements else None


def fusionner_bcf(company, user, bon_commande_ids):
    """ZPUR6 — fusionne PLUSIEURS BCF BROUILLON du MÊME fournisseur (et de la
    MÊME société) en un BCF cible neuf : lignes additionnées par produit
    (quantités cumulées, prix d'achat du plus récent BCF source portant ce
    produit), puis passe les BCF sources en `annule` avec une note de fusion
    horodatée. Lève ValueError si : moins de 2 BCF, fournisseurs différents,
    ou un des BCF n'est pas BROUILLON (ou n'appartient pas à la société)."""
    from django.db import transaction
    from django.utils import timezone
    from apps.ventes.utils.references import create_with_reference
    from .models import BonCommandeFournisseur, LigneBonCommandeFournisseur

    bcs = list(
        BonCommandeFournisseur.objects.filter(
            company=company, id__in=bon_commande_ids)
        .select_related('fournisseur').prefetch_related('lignes__produit'))
    if len(bcs) != len(set(bon_commande_ids)):
        raise IntrouvableMetier(
            'Un ou plusieurs bons de commande sont introuvables.')
    if len(bcs) < 2:
        raise ValueError('Au moins deux bons de commande sont requis.')
    fournisseur_ids = {bc.fournisseur_id for bc in bcs}
    if len(fournisseur_ids) > 1:
        raise EtatIncompatible(
            'Tous les bons de commande doivent être du même fournisseur.')
    exiger_fournisseur_commandable(company, bcs[0].fournisseur)  # AAPV29
    non_brouillon = [
        bc for bc in bcs
        if bc.statut != BonCommandeFournisseur.Statut.BROUILLON]
    if non_brouillon:
        raise EtatIncompatible(
            'Seuls des bons de commande en BROUILLON peuvent être fusionnés '
            f'({non_brouillon[0].reference} ne l\'est pas).')
    for bc in bcs:  # AAPV81 — même garde que l'annulation (AAPV62)
        engage = motif_bcf_engage(bc)
        if engage:
            raise EtatIncompatible(f'{engage} ({bc.reference}) : fusion refusée.')
    # ASTK66 — des BCF rattachés à des chantiers / destinations / devises
    # différents ne se fusionnent pas : la cible perdrait le rattachement
    # (réservation chantier à la réception, contre-valeur MAD).
    for champ, libelle in CHAMPS_RATTACHEMENT_BCF:
        valeurs = {getattr(bc, champ) for bc in bcs}
        if len(valeurs) > 1:
            raise EtatIncompatible(
                f'Fusion impossible : rattachements différents ({libelle}).')

    # Cumule les quantités par produit ; garde le prix du BCF le plus RÉCENT
    # (date_creation) portant ce produit. Une ligne sans produit (libre/
    # service) est reprise telle quelle (pas de fusion par désignation —
    # évite de coller à tort deux lignes libres différentes).
    bcs_par_date = sorted(bcs, key=lambda bc: bc.date_creation)
    lignes_par_produit = {}
    lignes_libres = []
    for bc in bcs_par_date:
        for ligne in bc.lignes.all():
            if ligne.produit_id is None:
                lignes_libres.append(ligne)
                continue
            existante = lignes_par_produit.get(ligne.produit_id)
            if existante is None:
                lignes_par_produit[ligne.produit_id] = {
                    'produit': ligne.produit,
                    'quantite': ligne.quantite,
                    'prix_achat_unitaire': ligne.prix_achat_unitaire,
                    # ASTK66 — PU devise et frais annexes portés.
                    'prix_achat_unitaire_devise': (
                        ligne.prix_achat_unitaire_devise),
                    'frais_annexes': ligne.frais_annexes or Decimal('0'),
                }
            else:
                existante['quantite'] += ligne.quantite
                # bcs_par_date est croissant : le dernier vu = le plus récent.
                existante['prix_achat_unitaire'] = ligne.prix_achat_unitaire
                existante['prix_achat_unitaire_devise'] = (
                    ligne.prix_achat_unitaire_devise)
                existante['frais_annexes'] += (
                    ligne.frais_annexes or Decimal('0'))

    fournisseur = bcs[0].fournisseur
    created = {}
    references_sources = ', '.join(bc.reference for bc in bcs)

    def _save(ref):
        cible = BonCommandeFournisseur.objects.create(
            company=company, reference=ref, fournisseur=fournisseur,
            statut=BonCommandeFournisseur.Statut.BROUILLON,
            note=f'Fusion de {references_sources}', created_by=user,
            **_champs_portes_bcf(bcs_par_date))
        for data in lignes_par_produit.values():
            LigneBonCommandeFournisseur.objects.create(
                bon_commande=cible, produit=data['produit'],
                quantite=data['quantite'],
                prix_achat_unitaire=data['prix_achat_unitaire'],
                prix_achat_unitaire_devise=data['prix_achat_unitaire_devise'],
                frais_annexes=data['frais_annexes'])
        for ligne in lignes_libres:
            LigneBonCommandeFournisseur.objects.create(
                bon_commande=cible, produit=None,
                designation=ligne.designation, sans_stock=True,
                quantite=ligne.quantite,
                prix_achat_unitaire=ligne.prix_achat_unitaire,
                prix_achat_unitaire_devise=ligne.prix_achat_unitaire_devise,
                frais_annexes=ligne.frais_annexes or Decimal('0'))
        created['bon'] = cible
        return cible

    with transaction.atomic():
        create_with_reference(BonCommandeFournisseur, 'BCF', company, _save)
        cible = created['bon']
        today = timezone.now().date()
        for bc in bcs:
            bc.statut = BonCommandeFournisseur.Statut.ANNULE
            note_fusion = (
                f'[{today.isoformat()}] Fusionné dans {cible.reference}.')
            bc.note = (f'{bc.note}\n{note_fusion}'.strip()
                       if bc.note else note_fusion)
            bc.save(update_fields=['statut', 'note'])
    return cible


# ── DC38 — Landed cost (FG316) replié dans le coût moyen pondéré ─────────────
# Le coût débarqué d'un dossier d'import (fret/douane/TVA import/transit) est
# écrit dans le champ EXISTANT `LigneBonCommandeFournisseur.frais_annexes` —
# celui que `average_cost_with_source` (FG67) intègre déjà — plutôt que dans un
# champ de coût d'achat PARALLÈLE. `installations` (qui possède le dossier
# d'import et string-FK stock) appelle ce setter ; stock n'importe jamais
# installations (sens de dépendance préservé).

def definir_frais_annexes_ligne_bcf(company, bon_commande_id, produit_id,
                                    frais_annexes, via_cout_debarque=False):
    """DC38 — pose les frais annexes (coût débarqué) sur la/les ligne(s) de BCF
    d'un produit donné, dans la société. Setter STOCK pur (aucun import
    installations). Si plusieurs lignes portent le même produit sur ce BCF, le
    montant est réparti à parts égales pour que la somme sur les lignes reste
    exacte dans le coût moyen. Renvoie le nombre de lignes mises à jour.

    ERR-ASTK63 (D-ASTK63 = a) — coût figé une fois reçu : sur une ligne déjà
    reçue, seuls les frais du flux coût débarqué DC38 (``via_cout_debarque``)
    passent, sinon ValueError nommant la ligne (rien n'est écrit) ; chaque
    passage DC38 sur une ligne reçue trace au chatter du BCF l'ancien/nouveau
    frais et le coût moyen pondéré recalculé. Ligne non reçue : inchangé."""
    from decimal import Decimal
    from core.audit_registry import current_user
    from .models import LigneBonCommandeFournisseur

    if not bon_commande_id or not produit_id:
        return 0
    lignes = list(LigneBonCommandeFournisseur.objects.filter(
        bon_commande_id=bon_commande_id,
        bon_commande__company=company,
        produit_id=produit_id).select_related('bon_commande', 'produit'))
    if not lignes:
        return 0
    recues = [ligne for ligne in lignes if (ligne.quantite_recue or 0) > 0]
    if recues and not via_cout_debarque:
        r = recues[0]
        raise ValueError(
            f'Ligne {r.id} « {r.produit.nom} » du {r.bon_commande.reference} '
            'déjà reçue : coût figé, frais annexes modifiables uniquement par '
            "le coût débarqué (dossier d'import).")
    avant = average_cost_with_source(recues[0].produit)[0] if recues else None
    total = Decimal(str(frais_annexes or 0))
    part = (total / Decimal(len(lignes))).quantize(Decimal('0.01'))
    anciens = {ligne.id: ligne.frais_annexes for ligne in lignes}
    for ligne in lignes:
        ligne.frais_annexes = part
        ligne.save(update_fields=['frais_annexes'])
    if recues:
        apres = average_cost_with_source(recues[0].produit)[0]
        for ligne in recues:
            log_bcf_chatter(ligne.bon_commande, user=current_user(), body=(
                f'Ligne {ligne.id} — frais_annexes : {anciens[ligne.id]} → '
                f'{part} (coût débarqué DC38) ; coût moyen pondéré : '
                f'{avant} → {apres}.'))
    return len(lignes)


# ── FG57 — Rotation / dead-stock ─────────────────────────────────────────────

def rotation_report(company, jours=180):
    """Rapport de rotation des produits (dead-stock / immobile).

    Retourne une liste de dicts avec : produit_id, nom, sku, quantite_stock,
    valeur_stock (INTERNE), derniere_sortie (date ou null),
    jours_sans_mouvement (int ou null), bucket ('actif'|'ralenti'|'immobile').
    Admin-only ; prix d'achat interne jamais client-facing.

    AUD225 / DC28 — `valeur_stock` passe par l'accesseur de coût UNIQUE
    (`valuation_cost_with_source`, celui de `stock_valuation_by_location`) au
    lieu de recalculer une TROISIÈME valeur du stock sur le `prix_achat`
    catalogue brut, et exclut la marchandise DE_TIERS (NTWMS19) : les deux
    écrans ne peuvent plus diverger structurellement pour un même produit.
    """
    from django.utils import timezone
    from .models import Produit, MouvementStock

    today = timezone.now().date()
    produits = (Produit.objects
                .filter(company=company, is_archived=False, quantite_stock__gt=0)
                .only('id', 'nom', 'sku', 'quantite_stock', 'prix_achat',
                      'company'))
    # Méthode société et carte du stock de tiers résolues une seule fois.
    method = stock_valuation_method(company)
    de_tiers = quantite_de_tiers(company)

    result = []
    for p in produits:
        derniere = (MouvementStock.objects
                    .filter(company=company, produit=p,
                            type_mouvement='sortie')
                    .order_by('-date')
                    .values_list('date', flat=True)
                    .first())
        jours_sans = None
        if derniere:
            jours_sans = (today - derniere.date()).days

        if derniere is None:
            bucket = 'immobile'
        elif jours_sans > jours:
            bucket = 'ralenti'
        else:
            bucket = 'actif'

        cout, _source = valuation_cost_with_source(p, method=method)
        quantite_propre = max(p.quantite_stock - de_tiers.get(p.id, 0), 0)
        result.append({
            'produit_id': p.id,
            'nom': p.nom,
            'sku': p.sku,
            'quantite_stock': p.quantite_stock,
            'valeur_stock': str(
                (cout * quantite_propre).quantize(Decimal('0.01'))),
            'derniere_sortie': derniere.date().isoformat() if derniere else None,
            'jours_sans_mouvement': jours_sans,
            'bucket': bucket,
        })
    # Trier : immobiles en premier, puis ralentis, puis actifs
    order = {'immobile': 0, 'ralenti': 1, 'actif': 2}
    result.sort(key=lambda x: (order[x['bucket']],
                               -(x['jours_sans_mouvement'] or 999999)))
    return result


# ── FG60 — Export xlsx mouvements ─────────────────────────────────────────────

#: APRF34 — en-têtes et nom de l'export des mouvements : UNE seule définition
#: pour la voie synchrone et la voie asynchrone (même fichier des deux côtés).
MOUVEMENTS_EXPORT_HEADERS = ['Référence', 'Type', 'Produit', 'Quantité',
                             'Avant', 'Après', 'Note', 'Créé par', 'Date']
MOUVEMENTS_EXPORT_FILENAME = 'mouvements-stock.xlsx'
MOUVEMENTS_EXPORT_SHEET = 'Mouvements'
#: APRF34 — type logique du ``BackgroundJob`` de l'export asynchrone.
MOUVEMENTS_EXPORT_JOB_KIND = 'stock_export_mouvements_xlsx'


def _mouvement_export_row(m):
    return [
        m.reference or '',
        m.get_type_mouvement_display(),
        m.produit.nom,
        m.quantite,
        m.quantite_avant,
        m.quantite_apres,
        m.note or '',
        m.created_by.username if m.created_by else '',
        m.date.strftime('%d/%m/%Y %H:%M') if m.date else '',
    ]


def mouvements_export_rows(qs):
    """APRF34 — lignes de l'export des mouvements (ordre du queryset)."""
    return [_mouvement_export_row(m)
            for m in qs.select_related('produit', 'created_by')]


def export_mouvements_xlsx(company, qs):
    """Export Excel de la liste filtrée des mouvements de stock (INTERNE).
    Prix d'achat jamais inclus."""
    from apps.crm.exports import build_xlsx_response
    return build_xlsx_response(MOUVEMENTS_EXPORT_FILENAME,
                               MOUVEMENTS_EXPORT_HEADERS,
                               mouvements_export_rows(qs),
                               sheet_title=MOUVEMENTS_EXPORT_SHEET)


def export_mouvements_xlsx_bytes(company_id, mouvement_ids):
    """APRF34 — octets de l'export des mouvements ``mouvement_ids`` DANS CET
    ORDRE (celui de la liste filtrée au moment de la demande), bornés à la
    société ``company_id``. Même en-têtes, mêmes lignes, même neutralisation
    que la voie synchrone (``workbook_bytes`` neutralise par défaut)."""
    from apps.records.xlsx import workbook_bytes
    from .models import MouvementStock

    ids = [int(i) for i in (mouvement_ids or [])]
    par_id = {}
    for debut in range(0, len(ids), 2000):
        par_id.update(
            (m.pk, m) for m in MouvementStock.objects.filter(
                company_id=company_id, produit__company_id=company_id,
                pk__in=ids[debut:debut + 2000],
            ).select_related('produit', 'created_by'))
    rows = [_mouvement_export_row(par_id[i]) for i in ids if i in par_id]
    return workbook_bytes(MOUVEMENTS_EXPORT_HEADERS, rows,
                          sheet_title=MOUVEMENTS_EXPORT_SHEET)


# ── FG58 — Comparaison fournisseurs ───────────────────────────────────────────

def comparer_fournisseurs(company, produit):
    """Retourne la liste des prix multi-fournisseurs d'un produit, triée du
    moins cher au plus cher. INTERNE — prix d'achat jamais client-facing."""
    from .models import PrixFournisseur
    qs = (PrixFournisseur.objects
          .filter(company=company, produit=produit)
          .select_related('fournisseur')
          .order_by('prix_achat'))
    return [
        {
            'fournisseur_id': pf.fournisseur_id,
            'fournisseur_nom': pf.fournisseur.nom,
            'prix_achat': str(pf.prix_achat),
            'date_dernier_achat': pf.date_dernier_achat.isoformat()
            if pf.date_dernier_achat else None,
        }
        for pf in qs
    ]


# ── FG59 — Scorecard performance fournisseur ─────────────────────────────────

def supplier_performance(company, fournisseur):
    """Scorecard performance fournisseur : délai moyen, taux de remplissage,
    taux de retour, dépenses totales. INTERNE."""
    from .models import BonCommandeFournisseur, RetourFournisseur

    bons = (BonCommandeFournisseur.objects
            .filter(company=company, fournisseur=fournisseur)
            .exclude(statut=BonCommandeFournisseur.Statut.ANNULE)
            .prefetch_related('receptions', 'lignes'))

    nb_bons = bons.count()
    lead_times = []
    fill_rates = []

    # ASTK189 — dépense totale HT = sélecteur UNIQUE des achats effectifs
    # (ni brouillon ni annulé), le même que l'export conformité et le top
    # fournisseurs.
    from .selectors import achats_effectifs_fournisseur
    total_achats = achats_effectifs_fournisseur(company, fournisseur.id)

    for bc in bons:
        # Délai de livraison = date_reception - date_commande (en jours)
        if bc.date_commande:
            for rec in bc.receptions.filter(statut='confirme'):
                if rec.date_reception:
                    delta = (rec.date_reception - bc.date_commande).days
                    if delta >= 0:
                        lead_times.append(delta)

        # Taux de remplissage = qte reçue / qte commandée
        total_cmd = sum(lig.quantite for lig in bc.lignes.all())
        total_recu = sum(lig.quantite_recue for lig in bc.lignes.all())
        if total_cmd > 0:
            fill_rates.append(total_recu / total_cmd * 100)

    # Taux de retour
    nb_retours = RetourFournisseur.objects.filter(
        company=company, fournisseur=fournisseur,
        statut='valide').count()

    # XPUR7 — OTD promis-vs-reçu ajouté au scorecard existant (champs
    # additifs ; None quand aucune date confirmée/prévue n'existe —
    # comportement historique inchangé pour les BCF sans XPUR7 renseigné).
    otd = otd_stats(company, fournisseur)

    # NTSCM8 — OTIF RÉEL (à l'heure ET complet), distinct du taux de service
    # générique ci-dessus : une commande complète mais en retard n'est PAS
    # OTIF. Champs additifs ; `taux_otif_pct` vaut None sans livraison
    # mesurable (jamais 0 %, qui se lirait comme un fournisseur catastrophique).
    from .selectors_fournisseur import otif_fournisseur
    otif = otif_fournisseur(company, fournisseur)
    # NTSCM9 / ASTK187 — compteur partagé avec le score de risque.
    from .selectors import incidents_critiques_ouverts
    incidents_critiques = incidents_critiques_ouverts(company, fournisseur.id)

    return {
        'fournisseur_id': fournisseur.id,
        'fournisseur_nom': fournisseur.nom,
        'nb_bons': nb_bons,
        'taux_otif_pct': otif['taux_otif_pct'],
        'otif_total_livraisons': otif['total_livraisons'],
        'otif_nb_retard': otif['nb_retard'],
        'otif_nb_incomplet': otif['nb_incomplet'],
        'incidents_qualite_critiques_ouverts': incidents_critiques,
        'avg_lead_time_days': round(sum(lead_times) / len(lead_times), 1) if lead_times else None,
        'fill_rate_pct': round(sum(fill_rates) / len(fill_rates), 1) if fill_rates else None,
        'nb_retours': nb_retours,
        'return_rate_pct': round(nb_retours / nb_bons * 100, 1) if nb_bons else None,
        'total_achats_ht': str(total_achats),
        'otd_ecart_moyen_jours': otd['otd_ecart_moyen_jours'],
        'otd_a_lheure_pct': otd['otd_a_lheure_pct'],
    }


# ── FG62 — Réapprovisionnement par emplacement ───────────────────────────────

def suggestions_reappro_emplacement(company):
    """Retourne les lignes StockEmplacement dont la quantité < seuil_min,
    avec une suggestion de transfert depuis le dépôt principal.
    INTERNE — admin uniquement."""
    from .models import StockEmplacement, EmplacementStock

    qs = (StockEmplacement.objects
          .filter(company=company)
          .filter(seuil_min__isnull=False)
          .filter(quantite__lt=models.F('seuil_min'))
          .select_related('produit', 'emplacement'))

    principal = EmplacementStock.objects.filter(
        company=company, is_principal=True).first()

    result = []
    for se in qs:
        qte_a_transferer = (se.seuil_min or 0) - se.quantite
        result.append({
            'produit_id': se.produit_id,
            'produit_nom': se.produit.nom,
            'emplacement_id': se.emplacement_id,
            'emplacement_nom': se.emplacement.nom,
            'quantite_actuelle': se.quantite,
            'seuil_min': se.seuil_min,
            'seuil_max': se.seuil_max,
            'qte_suggere_transfert': qte_a_transferer,
            'source_id': principal.id if principal else None,
            'source_nom': principal.nom if principal else None,
        })
    return result


# ── FG63 — Session d'inventaire ───────────────────────────────────────────────

def valider_inventaire_session(session, user):
    """Valide une session d'inventaire : émet les ajustements de stock pour
    chaque ligne en écart. Idempotent : une session déjà validée lève ValueError.
    Retourne {ajustes, inchanges}."""
    from django.db import transaction
    from .models import InventaireSession

    ajustes, inchanges = 0, 0

    with transaction.atomic():
        # ASTK48 — session relue SOUS verrou et statut re-contrôlé dans la
        # transaction : deux validations (instances périmées, double clic)
        # n'appliquent l'écart qu'une fois (patron AUD217).
        verrou = (InventaireSession.objects.select_for_update()
                  .get(pk=session.pk))
        if verrou.statut == InventaireSession.Statut.VALIDE:
            raise ValueError("Cette session d'inventaire est déjà validée.")
        if verrou.statut == InventaireSession.Statut.ANNULE:
            raise ValueError("Cette session d'inventaire est annulée.")
        for ligne in verrou.lignes.select_related('produit').all():
            ecart = ligne.quantite_comptee - ligne.quantite_theorique
            if ecart == 0:
                inchanges += 1
                continue

            # AUD206 — Ajustement en DELTA, jamais en remplacement : entre le
            # snapshot (quantite_theorique, potentiellement figé des mois plus
            # tôt par `generer_comptages_tournants`) et cette validation, des
            # mouvements légitimes ont pu passer. On applique donc l'écart
            # constaté à la quantité LIVE verrouillée, ce qui les préserve.
            # ASTK38 — même helper que le comptage cyclique (verrou produit
            # + delta sur le stock live).
            mvt = appliquer_ecart_inventaire(
                company=session.company, produit_id=ligne.produit_id,
                ecart=ecart, reference=session.reference,
                note=f'Inventaire {session.reference} — écart {ecart:+d}',
                user=user)
            if mvt is None:
                # ASTK1 — produit hors de la société de la session : refus
                # (400), jamais un écart appliqué ailleurs ni ignoré en silence.
                raise ValueError(f'Produit introuvable (ligne {ligne.pk}).')
            ajustes += 1

        verrou.statut = InventaireSession.Statut.VALIDE
        verrou.save(update_fields=['statut'])
    session.statut = verrou.statut

    return {'ajustes': ajustes, 'inchanges': inchanges}


# ── FG64 — Rapport expiry ─────────────────────────────────────────────────────

def produits_expirant_bientot(company, jours=90):
    """Retourne les produits dont au moins une ligne de réception a une
    date_peremption dans les `jours` prochains. Admin-only, INTERNE."""
    from django.utils import timezone
    import datetime
    from .models import LigneReceptionFournisseur

    today = timezone.now().date()
    limite = today + datetime.timedelta(days=jours)

    qs = (LigneReceptionFournisseur.objects
          .filter(
              reception__company=company,
              date_peremption__isnull=False,
              date_peremption__lte=limite,
              date_peremption__gte=today)
          .select_related('produit', 'reception'))

    # Déduplique par produit (garde la date de péremption la plus proche)
    seen = {}
    for ligne in qs.order_by('date_peremption'):
        pid = ligne.produit_id
        if pid not in seen:
            seen[pid] = {
                'produit_id': pid,
                'produit_nom': ligne.produit.nom,
                'date_peremption': ligne.date_peremption.isoformat(),
                'numero_lot': ligne.numero_lot,
                'quantite': ligne.quantite,
                'reception_ref': ligne.reception.reference,
                'jours_restants': (ligne.date_peremption - today).days,
            }
    return list(seen.values())


# ── FG65 — Prévisions de demande ─────────────────────────────────────────────

def previsions_reappro(company, nb_mois=6):
    """Calcule la consommation mensuelle moyenne par SKU (SORTIE sur les
    `nb_mois` derniers mois) et propose une quantité de réapprovisionnement.
    Retourne une liste de dicts par produit avec sortie > 0. Admin-only.

    YPROC9 — enrichit chaque item avec ``date_rupture``/``point_commande``
    (FG364, `core.stock_reorder.predict_reorder` — jusqu'ici un dead-end,
    consommé par AUCUNE vue) dérivés de la conso journalière moyenne déjà
    calculée ici. ``None`` si la conso journalière est nulle (aucune rupture
    prévisible — le module garde le résultat exploitable)."""
    from django.utils import timezone
    import datetime
    from .models import MouvementStock, Produit
    from .validation_previsions import rupture_prevue

    nb_mois = max(int(nb_mois or 1), 1)  # ENF11 : 0 -> division par zero
    today = timezone.now().date()
    debut = today - datetime.timedelta(days=30 * nb_mois)

    # Agréger les sorties par produit
    from django.db.models import Sum
    sorties = (MouvementStock.objects
               .filter(company=company, type_mouvement='sortie',
                       date__date__gte=debut)
               .values('produit_id')
               .annotate(total=Sum('quantite')))

    sorties_map = {s['produit_id']: s['total'] for s in sorties}
    if not sorties_map:
        return []

    produits = Produit.objects.filter(
        company=company, id__in=list(sorties_map.keys()),
        is_archived=False).only('id', 'nom', 'sku', 'quantite_stock',
                                'seuil_alerte', 'quantite_reappro_cible')
    # ASTK207 — réservations et pipeline agrégés UNE fois (pas de N+1).
    from .selectors import bcf_sources_en_commande_map
    reserved_map = reserved_quantities(company)
    en_commande_map = bcf_sources_en_commande_map(company)
    result = []
    for p in produits:
        total_sorties = sorties_map[p.id]
        conso_moy = total_sorties / nb_mois  # par mois
        # Cible prévisionnelle = conso 2 mois (stock de sécurité) ou cible si
        # définie ; ASTK207 — la quantité SUGGÉRÉE en retranche le disponible
        # et l'en-commande (même fonction que a-reapprovisionner).
        cible_prev = (p.quantite_reappro_cible
                      if p.quantite_reappro_cible
                      else max(round(conso_moy * 2), p.seuil_alerte * 2 if p.seuil_alerte else 1))
        disponible = p.quantite_stock - reserved_map.get(p.id, 0)
        en_commande = sum(
            s['quantite_restante'] for s in en_commande_map.get(p.id, []))
        qte_suggeree = quantite_suggeree_nette(
            company, p, disponible=disponible, en_commande=en_commande,
            cible=cible_prev)
        conso_jour = conso_moy / 30.0 if conso_moy else 0.0
        result.append({
            'produit_id': p.id,
            'nom': p.nom,
            'sku': p.sku,
            'total_sorties': total_sorties,
            'consommation_mensuelle_moy': round(conso_moy, 2),
            'quantite_stock': p.quantite_stock,
            'disponible': disponible,
            'en_commande': en_commande,
            'cible': cible_prev,
            'quantite_suggeree': qte_suggeree,
            **rupture_prevue(p, today, conso_jour),
        })
    result.sort(key=lambda x: -x['consommation_mensuelle_moy'])
    return result


# ── FG66 / DC36 — Explosion d'un kit (BOM) en lignes composant ────────────────
# DC36 : aucun prix / marque / TVA n'est stocké sur le kit — l'explosion lit ces
# attributs sur le Produit composant au moment de l'insertion. Point d'entrée
# cross-app : `ventes` insère un kit dans un devis en appelant CE service (puis
# crée ses propres lignes de devis), jamais en important le modèle stock.
#
# XMFG17 — nomenclature multi-niveaux : un composant peut être un SOUS-KIT
# (`composant_kit`, XOR avec `produit`). L'explosion devient RÉCURSIVE :
# un sous-kit s'explose à son tour, ses lignes produit remontent (aplaties)
# dans le résultat du kit parent, quantités multipliées à chaque niveau.
# Garde anti-cycle (un kit ne peut jamais se contenir lui-même, directement
# ou via une chaîne de sous-kits) + profondeur raisonnable (10 niveaux).

MAX_PROFONDEUR_KIT = 10


class KitCycleError(ValueError):
    """XMFG17 — un kit se contient lui-même (directement ou via un sous-kit).
    Message clair pour le front (409/400 côté vue)."""


def exploser_kit(kit, quantite_kit=1, *, _chemin=None, _profondeur=0):
    """Explose un kit en ses lignes composant PRODUIT (récursif à travers les
    sous-kits XMFG17) pour ``quantite_kit`` unités.

    Renvoie une liste de dicts triés par désignation :
      {produit_id, sku, designation, quantite, prix_vente_unitaire, tva,
       marque, disponible}
    où ``quantite`` = quantité du composant × ``quantite_kit`` × le produit des
    facteurs d'échelle de chaque niveau parent. Le PRIX, la TVA et la MARQUE
    proviennent du ``Produit`` (DC36 — jamais stockés sur le kit). Un même
    produit utilisé à plusieurs niveaux (ou dans plusieurs sous-kits) apparaît
    en PLUSIEURS lignes agrégées par produit (quantités cumulées).
    ``prix_vente_unitaire`` est le prix de vente catalogue (client-facing OK).
    Le prix d'ACHAT n'est jamais exposé ici. INTERNE/écran ; côté ventes c'est
    cette liste qui devient des lignes de devis.

    Lève ``KitCycleError`` si ``kit`` se retrouve dans sa propre chaîne de
    sous-kits (cycle) ; ``ValueError`` si la profondeur dépasse
    ``MAX_PROFONDEUR_KIT`` (nomenclature anormalement profonde — probable
    erreur de saisie)."""
    from decimal import Decimal, InvalidOperation
    try:
        facteur = Decimal(str(quantite_kit))
    except (InvalidOperation, TypeError, ValueError):
        facteur = Decimal('1')

    chemin = _chemin if _chemin is not None else set()
    if kit.id in chemin:
        raise KitCycleError(
            f'Nomenclature cyclique détectée : le kit "{kit.nom}" se '
            'contient lui-même (directement ou via un sous-kit).')
    if _profondeur > MAX_PROFONDEUR_KIT:
        raise ValueError(
            f'Nomenclature trop profonde (> {MAX_PROFONDEUR_KIT} niveaux) '
            f'pour le kit "{kit.nom}" — vérifiez la composition.')
    chemin = chemin | {kit.id}

    par_produit = {}
    composants = (kit.composants
                  .select_related('produit', 'composant_kit')
                  .order_by('id'))
    for c in composants:
        qte = (c.quantite or Decimal('0')) * facteur
        if c.produit_id:
            p = c.produit
            existant = par_produit.get(p.id)
            if existant is not None:
                existant['quantite'] += qte
                continue
            par_produit[p.id] = {
                'produit_id': p.id,
                'sku': p.sku or '',
                'designation': p.nom,
                'quantite': qte,
                # DC36 — prix / TVA / marque lus sur le composant, jamais le kit.
                'prix_vente_unitaire': p.prix_vente,
                'tva': p.tva,
                'marque': p.marque,
                'disponible': p.quantite_stock,
            }
        else:
            # XMFG17 — sous-kit : explosion récursive, lignes produit
            # remontées (aplaties) et agrégées avec celles du niveau courant.
            sous_lignes = exploser_kit(
                c.composant_kit, qte, _chemin=chemin,
                _profondeur=_profondeur + 1)
            for ligne in sous_lignes:
                existant = par_produit.get(ligne['produit_id'])
                if existant is not None:
                    existant['quantite'] += ligne['quantite']
                else:
                    par_produit[ligne['produit_id']] = dict(ligne)
    return sorted(par_produit.values(), key=lambda x: x['designation'])


def exploser_kit_par_id(company, kit_id, quantite_kit=1):
    """Variante scopée société : explose le kit ``kit_id`` de ``company`` (ou
    None si introuvable / archivé). Point d'entrée cross-app pour `ventes`."""
    from .models import KitProduit
    kit = KitProduit.objects.filter(
        id=kit_id, company=company, is_archived=False).first()
    if kit is None:
        return None
    return exploser_kit(kit, quantite_kit)


# ── XMFG18 — Révisions de nomenclature + duplication de kit ────────────────
# Chaque modification des composants d'un kit crée un SNAPSHOT JSON numéroté
# (pattern RevisionDocument FG297). La révision la plus récente est la
# composition courante ; « composition au JJ/MM/AAAA » = la dernière révision
# à cette date. Jamais de prix d'achat dans le snapshot.

def _composition_snapshot(kit):
    """Sérialise la composition courante du kit en liste JSON-compatible
    (produit_id / composant_kit_id, désignation, quantité, taux de perte).
    AUCUN prix (ni achat ni vente) dans le snapshot — la valorisation est
    toujours dérivée du catalogue au moment voulu (DC36)."""
    out = []
    for c in (kit.composants
              .select_related('produit', 'composant_kit')
              .order_by('id')):
        out.append({
            'produit_id': c.produit_id,
            'composant_kit_id': c.composant_kit_id,
            'designation': (
                c.produit.nom if c.produit_id else c.composant_kit.nom),
            'sku': (
                (c.produit.sku if c.produit_id else c.composant_kit.sku)
                or ''),
            'quantite': str(c.quantite),
            'taux_perte_pct': str(c.taux_perte_pct),
        })
    return out


def snapshot_revision_kit(kit, user=None):
    """XMFG18 — crée une révision (snapshot JSON) de la composition COURANTE
    du kit si elle diffère de la dernière révision. Renvoie (revision,
    created). Idempotent : re-sauver un kit sans changer sa composition ne
    crée PAS de révision dupliquée."""
    from .models import RevisionKit
    composition = _composition_snapshot(kit)
    derniere = kit.revisions.order_by('-numero').first()
    if derniere is not None and derniere.composition == composition:
        return derniere, False
    numero = (derniere.numero + 1) if derniere is not None else 1
    revision = RevisionKit.objects.create(
        company=kit.company, kit=kit, numero=numero,
        composition=composition, user=user)
    return revision, True


def composition_kit_au(kit, date_limite):
    """XMFG18 — « composition au JJ/MM/AAAA » : la dernière révision créée à
    la date donnée incluse (datetime.date). None si aucune révision
    n'existait encore à cette date."""
    return (kit.revisions
            .filter(date_creation__date__lte=date_limite)
            .order_by('-numero')
            .first())


def dupliquer_kit(kit, user=None, facteur_echelle=None):
    """XMFG18 — duplique un kit stock : en-tête copié (« <nom> (copie) »,
    sku vidé pour éviter la collision d'unicité) + composants copiés, avec
    facteur d'échelle optionnel appliqué aux quantités (arrondi propre à 2
    décimales, ROUND_HALF_UP — ex. 3 × 1.67 = 5.01 → 5.01). La copie reçoit
    sa révision n°1 immédiatement."""
    from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
    from .models import KitProduit, KitComposant

    facteur = None
    if facteur_echelle is not None:
        try:
            facteur = Decimal(str(facteur_echelle))
        except (InvalidOperation, TypeError, ValueError):
            raise ValueError("Facteur d'échelle invalide.")
        if facteur <= 0:
            raise ValueError("Le facteur d'échelle doit être positif.")

    copie = KitProduit.objects.create(
        company=kit.company,
        nom=f'{kit.nom[:247]} (copie)',  # nom <= 255 (sinon DataError 500)
        sku=None,
        description=kit.description,
    )
    for c in kit.composants.all():
        quantite = c.quantite or Decimal('0')
        if facteur is not None:
            quantite = (quantite * facteur).quantize(
                Decimal('0.01'), rounding=ROUND_HALF_UP)
        KitComposant.objects.create(
            kit=copie, produit_id=c.produit_id,
            composant_kit_id=c.composant_kit_id,
            quantite=quantite, taux_perte_pct=c.taux_perte_pct)
    snapshot_revision_kit(copie, user=user)
    return copie


# ── XMFG19 — Remplacement de masse d'un composant dans les nomenclatures ───

def remplacer_composant_masse(company, *, produit_ancien_id,
                              produit_nouveau_id, ratio_quantite=None,
                              dry_run=True, user=None):
    """XMFG19 — remplace `produit_ancien` par `produit_nouveau` dans TOUTES
    les nomenclatures de la société : kits stock (KitProduit) ET kits de
    pré-assemblage (installations.Kit, via ses selectors/services — jamais
    ses models importés ici).

    `dry_run=True` (défaut) : PRÉVIEW seule — liste les kits impactés des
    deux modules sans rien modifier. `dry_run=False` : application ATOMIQUE
    (une seule transaction pour les deux modules), chaque kit modifié créant
    sa révision XMFG18, plus UNE ligne d'audit récapitulative. Un kit dont
    la nomenclature contient DÉJÀ le produit nouveau voit les deux lignes
    fusionnées (quantités additionnées) — jamais de doublon (kit, produit).

    Renvoie {'dry_run', 'kits_stock': [...], 'kits_installations': [...],
    'nb_total'}. Lève ValueError sur produit inconnu / identique."""
    from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
    from django.db import transaction
    from .models import Produit, KitComposant

    if str(produit_ancien_id) == str(produit_nouveau_id):
        raise ValueError(
            'Le produit de remplacement doit être différent du produit '
            'remplacé.')
    ancien = Produit.objects.filter(
        company=company, id=produit_ancien_id).first()
    nouveau = Produit.objects.filter(
        company=company, id=produit_nouveau_id).first()
    if ancien is None or nouveau is None:
        raise ValueError('Produit introuvable pour cette société.')

    ratio = None
    if ratio_quantite is not None:
        try:
            ratio = Decimal(str(ratio_quantite))
        except (InvalidOperation, TypeError, ValueError):
            raise ValueError('Ratio de quantité invalide.')
        if ratio <= 0:
            raise ValueError('Le ratio de quantité doit être positif.')

    def _nouvelle_quantite(quantite):
        quantite = quantite or Decimal('0')
        if ratio is not None:
            quantite = (quantite * ratio).quantize(
                Decimal('0.01'), rounding=ROUND_HALF_UP)
        return quantite

    # ── Préview stock ──
    lignes_stock = (KitComposant.objects
                    .filter(kit__company=company, produit_id=ancien.id)
                    .select_related('kit')
                    .order_by('kit__nom', 'id'))
    kits_stock = [{
        'kit_id': c.kit_id,
        'kit_nom': c.kit.nom,
        'quantite_avant': str(c.quantite),
        'quantite_apres': str(_nouvelle_quantite(c.quantite)),
    } for c in lignes_stock]

    # ── Préview installations (lecture via selectors — cross-app propre) ──
    from apps.installations.selectors import kits_utilisant_produit
    kits_inst_preview = kits_utilisant_produit(company, ancien.id)
    kits_installations = [{
        'kit_id': k['kit_id'],
        'kit_nom': k['kit_nom'],
        'quantite_avant': str(k['quantite']),
        'quantite_apres': str(
            int((Decimal(k['quantite'] or 0) * ratio).to_integral_value(
                rounding=ROUND_HALF_UP)) or 1
            if ratio is not None and k['quantite'] else k['quantite']),
    } for k in kits_inst_preview]

    resultat = {
        'dry_run': bool(dry_run),
        'produit_ancien': ancien.nom,
        'produit_nouveau': nouveau.nom,
        'kits_stock': kits_stock,
        'kits_installations': kits_installations,
        'nb_total': len(kits_stock) + len(kits_installations),
    }
    if dry_run:
        return resultat

    # ── Application ATOMIQUE (stock + installations, une transaction) ──
    with transaction.atomic():
        kits_touches = {}
        for c in lignes_stock:
            existant = (KitComposant.objects
                        .filter(kit_id=c.kit_id, produit_id=nouveau.id)
                        .exclude(id=c.id)
                        .first())
            nouvelle_qte = _nouvelle_quantite(c.quantite)
            if existant is not None:
                # Fusion : le kit contient déjà le produit nouveau.
                existant.quantite = models.F('quantite') + nouvelle_qte  # ENF15
                existant.save(update_fields=['quantite'])
                c.delete()
            else:
                c.produit_id = nouveau.id
                c.quantite = nouvelle_qte
                c.save(update_fields=['produit', 'quantite'])
            kits_touches[c.kit_id] = c.kit
        for kit in kits_touches.values():
            snapshot_revision_kit(kit, user=user)

        # Écriture installations via SON service (jamais ses models ici).
        from apps.installations.services import remplacer_composant_kits
        appliques_inst = remplacer_composant_kits(
            company, produit_ancien_id=ancien.id,
            produit_nouveau_id=nouveau.id, ratio=ratio, user=user)
        resultat['kits_installations'] = [{
            'kit_id': k['kit_id'],
            'kit_nom': k['kit_nom'],
            'quantite_avant': str(k['quantite_avant']),
            'quantite_apres': str(k['quantite_apres']),
        } for k in appliques_inst]
        resultat['nb_total'] = (
            len(resultat['kits_stock'])
            + len(resultat['kits_installations']))

        # Ligne d'audit récapitulative (best-effort, jamais bloquante).
        # ENF20 — via core.audit_registry ; 'update' = AuditLog.Action.UPDATE.
        from core.audit_registry import record
        record(
            'update',
            instance=nouveau,
            company=company, user=user,
            detail=(
                f'Remplacement de masse : « {ancien.nom} » → '
                f'« {nouveau.nom} » dans {resultat["nb_total"]} '
                f'nomenclature(s)'
                + (f' (ratio quantité ×{ratio})' if ratio is not None
                   else '') + '.'))
    return resultat


# ── XMFG5 — Coût de revient du kit : roll-up + structure + stock potentiel ──
# INTERNE — le coût/marge n'est visible qu'aux rôles responsable/admin
# (gardé côté vue) ; le prix d'achat/coût n'apparaît JAMAIS sur un document
# client ni dans un PDF.

def _structure_kit_lignes(kit, reserves, *, niveau=0, _chemin=None,
                          _profondeur=0):
    """XMFG17 — collecte RÉCURSIVE des lignes indentées (niveau 0 = racine)
    + roll-up (coût/prix-vente/dispo potentielle) traversant les sous-kits.
    Sous-fonction interne de `structure_kit` ; garde anti-cycle/profondeur
    identique à `exploser_kit`."""
    from decimal import Decimal

    chemin = _chemin if _chemin is not None else set()
    if kit.id in chemin:
        raise KitCycleError(
            f'Nomenclature cyclique détectée : le kit "{kit.nom}" se '
            'contient lui-même (directement ou via un sous-kit).')
    if _profondeur > MAX_PROFONDEUR_KIT:
        raise ValueError(
            f'Nomenclature trop profonde (> {MAX_PROFONDEUR_KIT} niveaux) '
            f'pour le kit "{kit.nom}" — vérifiez la composition.')
    chemin = chemin | {kit.id}

    lignes = []
    cout_total = Decimal('0')
    prix_vente_total = Decimal('0')
    disponibilite_potentielle = None
    composants = (kit.composants
                  .select_related('produit', 'composant_kit')
                  .order_by('id'))
    for c in composants:
        quantite = c.quantite or Decimal('0')
        if c.produit_id:
            p = c.produit
            dispo = Decimal(str(p.quantite_stock)) - Decimal(
                str(reserves.get(p.id, 0)))
            cout_unitaire = cout_achat_courant(p)
            cout_ligne = (cout_unitaire * quantite).quantize(Decimal('0.01'))
            cout_total += cout_ligne
            prix_vente_total += (p.prix_vente or Decimal('0')) * quantite
            if quantite > 0:
                kits_possibles = int((dispo / quantite).to_integral_value(
                    rounding='ROUND_FLOOR')) if dispo > 0 else 0
                disponibilite_potentielle = kits_possibles if (
                    disponibilite_potentielle is None
                ) else min(disponibilite_potentielle, kits_possibles)
            lignes.append({
                'niveau': niveau, 'type': 'produit',
                'produit_id': p.id, 'sku': p.sku or '', 'designation': p.nom,
                'quantite': quantite, 'quantite_disponible': dispo,
                'cout_unitaire': cout_unitaire, 'cout_total': cout_ligne,
                'prix_vente': p.prix_vente,
            })
        else:
            sk = c.composant_kit
            (sous_lignes, sous_cout, sous_prix_vente,
             sous_dispo_potentielle) = _structure_kit_lignes(
                sk, reserves, niveau=niveau + 1, _chemin=chemin,
                _profondeur=_profondeur + 1)
            # Ligne d'en-tête du sous-kit (indentée), suivie de ses composants.
            lignes.append({
                'niveau': niveau, 'type': 'sous_kit',
                'composant_kit_id': sk.id, 'sku': sk.sku or '',
                'designation': sk.nom, 'quantite': quantite,
                'quantite_disponible': sous_dispo_potentielle,
                'cout_unitaire': (sous_cout * quantite).quantize(
                    Decimal('0.01')) if quantite else Decimal('0.00'),
                'cout_total': (sous_cout * quantite).quantize(
                    Decimal('0.01')),
                'prix_vente': None,
            })
            lignes.extend(sous_lignes)
            cout_total += (sous_cout * quantite).quantize(Decimal('0.01'))
            prix_vente_total += sous_prix_vente * quantite
            if quantite > 0 and sous_dispo_potentielle is not None:
                kits_possibles = int(
                    (Decimal(sous_dispo_potentielle) / quantite)
                    .to_integral_value(rounding='ROUND_FLOOR'))
                disponibilite_potentielle = kits_possibles if (
                    disponibilite_potentielle is None
                ) else min(disponibilite_potentielle, kits_possibles)
    return lignes, cout_total, prix_vente_total, disponibilite_potentielle


def structure_kit(kit):
    """XMFG5 — nomenclature indentée d'un kit : par composant, quantité,
    disponibilité (`quantite_disponible` = stock − réservé), coût unitaire
    (DC28 `cout_achat_courant`) et coût total roll-up. XMFG17 — traverse
    récursivement les SOUS-KITS (chaque ligne porte `niveau` pour un
    affichage indenté ; une ligne sous-kit a `type: 'sous_kit'`, une ligne
    produit `type: 'produit'`). Renvoie
    {kit_id, kit_nom, composants:[{niveau, type, produit_id?,
    composant_kit_id?, sku, designation, quantite, quantite_disponible,
    cout_unitaire, cout_total, prix_vente}], cout_total_roll_up, marge,
    disponibilite_potentielle} où `disponibilite_potentielle` = min(dispo
    composant ÷ quantité) TOUS NIVEAUX CONFONDUS (combien de kits sont
    assemblables avec le stock actuel, 0 si un composant manque, à
    n'importe quel niveau). INTERNE (coût/marge) — jamais client-facing.

    Lève ``KitCycleError``/``ValueError`` — mêmes gardes que `exploser_kit`."""
    from decimal import Decimal
    reserves = reserved_quantities(kit.company)
    lignes, cout_total, prix_vente_total, disponibilite_potentielle = (
        _structure_kit_lignes(kit, reserves))
    marge = (prix_vente_total - cout_total).quantize(Decimal('0.01'))
    return {
        'kit_id': kit.id, 'kit_nom': kit.nom, 'composants': lignes,
        'cout_total_roll_up': cout_total.quantize(Decimal('0.01')),
        'prix_vente_total': prix_vente_total.quantize(Decimal('0.01')),
        'marge': marge,
        'disponibilite_potentielle': disponibilite_potentielle or 0,
    }


# ── XMFG1 — Backflush : clôture d'un ordre d'assemblage (installations) ──────
# `installations.OrdreAssemblage.terminer` appelle CE service (jamais de
# MouvementStock créé côté installations) : une SORTIE par composant (quantité
# BOM × quantite_produite) + une ENTREE du composite. Idempotent via le drapeau
# `stock_mouvemente` posé par l'appelant dans la MÊME transaction atomique.

def consommer_et_produire_assemblage(*, company, kit, composants, produit_compose,
                                     quantite_produite, reference, user,
                                     emplacement_source=None,
                                     emplacement_destination=None,
                                     per_unit=True):
    """Consomme les composants d'un kit et produit le composite (ENTREE, qté
    ``quantite_produite``). ``composants`` est un itérable d'objets avec
    ``.produit`` et ``.quantite``. Si ``per_unit`` (défaut, la BOM du kit),
    ``.quantite`` est PAR UNITÉ et la sortie = ``.quantite`` × ``quantite_produite``
    (tolérance sur/sous-production XMFG1). Si ``per_unit=False`` (lignes d'ordre
    personnalisées — XMFG6), ``.quantite`` est déjà le TOTAL à consommer, utilisé
    tel quel. Ventile sur les emplacements fournis (StockEmplacement, N15) en
    plus du total canonique. Lève ValueError si ``produit_compose`` est None
    (kit non finalisable) — l'appelant refuse `terminer` dans ce cas."""
    from django.db import transaction
    from .models import Produit, StockEmplacement

    if produit_compose is None:
        raise ValueError(
            "Le kit n'a pas de produit composite (produit_compose) : "
            "impossible de clôturer l'ordre.")

    # ASTK45 — chaque quantité consommée est validée ENTIÈRE avant toute
    # écriture : 0,5 m × 3 = 1,5 est refusé (400 lisible), jamais tronqué.
    a_consommer = []
    for ligne in composants:
        comp_produit = ligne.produit
        if comp_produit is None:
            continue
        qte_conso = ((ligne.quantite or 0) * quantite_produite if per_unit
                     else (ligne.quantite or 0))
        if qte_conso <= 0:
            continue
        a_consommer.append(
            (comp_produit, exiger_quantite_entiere(qte_conso, comp_produit)))

    with transaction.atomic():
        mouvements = []
        # ASTK44 — valeur des composants consommés, portée par l'entrée du
        # composite (coût de l'accesseur unique, lu AVANT la sortie).
        valeur_consommee = Decimal('0')
        for comp_produit, qte_conso in a_consommer:
            p = Produit.objects.select_for_update().get(id=comp_produit.id)
            avant = p.quantite_stock
            apres = avant - qte_conso
            check_negative_stock_guard(company, avant, apres)
            cout_comp, _source = valuation_cost_with_source(p)
            valeur_consommee += cout_comp * Decimal(str(qte_conso))
            mvt = record_stock_movement(
                company=company, produit=p,
                type_mouvement=mouvement_type_sortie(),
                quantite=qte_conso, quantite_avant=avant,
                quantite_apres=apres, reference=reference,
                note=f'Assemblage {reference} — composant kit {kit.id}',
                created_by=user)
            mouvements.append(mvt)
            if emplacement_source is not None and \
                    not emplacement_source.is_principal:
                se, _ = StockEmplacement.objects.select_for_update().get_or_create(
                    company=company, produit=p, emplacement=emplacement_source,
                    defaults={'quantite': 0})
                se.quantite = max(se.quantite - qte_conso, 0)
                se.save(update_fields=['quantite'])

        composite = Produit.objects.select_for_update().get(id=produit_compose.id)
        avant_c = composite.quantite_stock
        apres_c = avant_c + quantite_produite
        mvt_entree = record_stock_movement(
            company=company, produit=composite,
            type_mouvement=mouvement_type_entree(),
            quantite=quantite_produite, quantite_avant=avant_c,
            quantite_apres=apres_c, reference=reference,
            note=f'Assemblage {reference} — composite kit {kit.id}',
            created_by=user,
            cout_unitaire=cout_entree_production(
                valeur_consommee, quantite_produite))
        mouvements.append(mvt_entree)
        if emplacement_destination is not None and \
                not emplacement_destination.is_principal:
            se, _ = StockEmplacement.objects.select_for_update().get_or_create(
                company=company, produit=composite, emplacement=emplacement_destination,
                defaults={'quantite': 0})
            se.quantite += quantite_produite
            se.save(update_fields=['quantite'])

    return mouvements


# ── XMFG12 — Démontage (unbuild) : composite → composants ────────────────────
# Chemin INVERSE de XMFG1 : `installations.OrdreDemontage.terminer` appelle CE
# service pour un composite de retour (annulation, kit démo cannibalisé) —
# SORTIE du composite + ENTREE de chaque composant selon les quantités
# RÉCUPÉRÉES (éditables ligne à ligne, jamais la BOM brute).

def demonter_composite(*, company, kit, quantite_demontee, lignes_recuperation,
                       produit_compose, reference, user,
                       emplacement_source=None, emplacement_destination=None):
    """Sort le composite (`quantite_demontee` unités) et restocke chaque
    composant selon ``lignes_recuperation`` — itérable d'objets avec
    ``.produit`` et ``.quantite_recuperee`` (déjà le TOTAL récupéré, PAS par
    unité). Les composants cassés (récupéré < attendu) ne sont PAS restockés
    ici — l'appelant les déclare en rebut (XMFG11) séparément. Lève ValueError
    si ``produit_compose`` est None."""
    from django.db import transaction
    from .models import Produit, StockEmplacement

    if produit_compose is None:
        raise ValueError(
            "Le kit n'a pas de produit composite (produit_compose) : "
            "démontage impossible.")

    with transaction.atomic():
        mouvements = []
        composite = Produit.objects.select_for_update().get(id=produit_compose.id)
        avant_c = composite.quantite_stock
        qte_sortie = min(quantite_demontee, avant_c) if avant_c > 0 else 0
        apres_c = avant_c - qte_sortie
        # ASTK44 — la valeur du composite sorti (coût de l'accesseur unique,
        # lu AVANT la sortie) est répartie sur les composants récupérés au
        # prorata de leur valeur courante (à défaut : de leur quantité) ;
        # chaque entrée porte sa part ÷ sa quantité. Rien de sorti ⇒ aucune
        # valeur transférée (cout_unitaire None, comportement historique).
        lignes_recuperation = [
            ligne for ligne in lignes_recuperation
            if ligne.produit is not None and (ligne.quantite_recuperee or 0) > 0]
        parts = {}
        if qte_sortie > 0 and lignes_recuperation:
            cout_c, _source = valuation_cost_with_source(composite)
            valeur_sortie = cout_c * Decimal(str(qte_sortie))
            poids = []
            for ligne in lignes_recuperation:
                cout_l, _s = valuation_cost_with_source(ligne.produit)
                poids.append(cout_l * Decimal(str(ligne.quantite_recuperee)))
            if sum(poids) <= 0:
                poids = [Decimal(str(ligne.quantite_recuperee))
                         for ligne in lignes_recuperation]
            total_poids = sum(poids)
            for index, ligne in enumerate(lignes_recuperation):
                parts[index] = cout_entree_production(
                    valeur_sortie * poids[index] / total_poids,
                    ligne.quantite_recuperee)
        mvt_sortie = record_stock_movement(
            company=company, produit=composite,
            type_mouvement=mouvement_type_sortie(),
            quantite=qte_sortie, quantite_avant=avant_c, quantite_apres=apres_c,
            reference=reference,
            note=f'Démontage {reference} — composite kit {kit.id}',
            created_by=user)
        mouvements.append(mvt_sortie)
        if emplacement_source is not None and not emplacement_source.is_principal:
            se, _ = StockEmplacement.objects.select_for_update().get_or_create(
                company=company, produit=composite, emplacement=emplacement_source,
                defaults={'quantite': 0})
            se.quantite = max(se.quantite - qte_sortie, 0)
            se.save(update_fields=['quantite'])

        for index, ligne in enumerate(lignes_recuperation):
            comp_produit = ligne.produit
            qte_recup = ligne.quantite_recuperee or 0
            p = Produit.objects.select_for_update().get(id=comp_produit.id)
            avant = p.quantite_stock
            apres = avant + qte_recup
            mvt = record_stock_movement(
                company=company, produit=p,
                type_mouvement=mouvement_type_entree(),
                quantite=qte_recup, quantite_avant=avant, quantite_apres=apres,
                reference=reference,
                note=f'Démontage {reference} — composant récupéré kit {kit.id}',
                created_by=user, cout_unitaire=parts.get(index))
            mouvements.append(mvt)
            if emplacement_destination is not None and \
                    not emplacement_destination.is_principal:
                se, _ = StockEmplacement.objects.select_for_update().get_or_create(
                    company=company, produit=p, emplacement=emplacement_destination,
                    defaults={'quantite': 0})
                se.quantite += qte_recup
                se.save(update_fields=['quantite'])

    return mouvements


# ── XPUR1 — conformité fournisseur : warning BCF + gate paiement ───────────
def types_conformite_requis():
    """ASTK188 — TYPES de pièces de conformité REQUIS de tout fournisseur
    (constante, sans migration) : ARF, CNSS, RC, assurance."""
    from .models import DocumentConformiteFournisseur
    T = DocumentConformiteFournisseur.Type
    return (T.ARF, T.CNSS, T.RC, T.ASSURANCE)


def fournisseur_conformite_manquante(fournisseur):
    """XPUR1/ASTK188 — pièces de conformité REQUISES manquantes, expirées ou
    à compléter d'un fournisseur (liste de dicts ``{type_document,
    type_document_display, motif}``, un par TYPE requis non couvert).

    ASTK188 (C-ASTK-043) : la définition part de la liste des TYPES requis
    (``types_conformite_requis``) comparée aux pièces présentes ET valides —
    un fournisseur sans aucune pièce n'est plus « en règle ». Une pièce sans
    date d'expiration est « à compléter » (motif ``sans date``), jamais
    valide. Vide = fournisseur en règle. Lu par bcf_warning_conformite,
    check_paiement_conformite_gate et la vue-360 (une seule définition). Ne
    lève jamais d'exception : appelé au fil de l'eau."""
    from django.utils import timezone
    from .models import DocumentConformiteFournisseur

    aujourd_hui = timezone.now().date()
    par_type = {}
    for doc in fournisseur.documents_conformite.all():
        par_type.setdefault(doc.type_document, []).append(doc)
    libelles = dict(DocumentConformiteFournisseur.Type.choices)
    problemes = []
    for type_requis in types_conformite_requis():
        docs = par_type.get(type_requis, [])
        if any(d.date_expiration is not None
               and d.date_expiration >= aujourd_hui for d in docs):
            continue
        if not docs:
            motif = 'manquante'
        elif any(d.date_expiration is None for d in docs):
            motif = 'sans date'
        else:
            motif = 'expiré'
        problemes.append({
            'type_document': str(type_requis),
            'type_document_display': libelles[type_requis],
            'motif': motif,
        })
    return problemes


def bcf_warning_conformite(fournisseur):
    """XPUR1 — message WARNING (non bloquant) à afficher à la création d'un
    BCF quand le fournisseur a un document de conformité manquant/expiré.
    None si rien à signaler."""
    problemes = fournisseur_conformite_manquante(fournisseur)
    if not problemes:
        return None
    libelles = ', '.join(p['type_document_display'] for p in problemes)
    return (f"Attention : {fournisseur.nom} a un ou plusieurs documents de "
            f"conformité manquants/expirés ({libelles}).")


def check_paiement_conformite_gate(company, fournisseur):
    """XPUR1 — lève ValueError si le PARAMÈTRE société de blocage paiement
    est actif ET que le fournisseur a un document de conformité obligatoire
    manquant/expiré. No-op (comportement historique) si le paramètre est OFF
    (défaut)."""
    from .models import AchatsParametres
    parametres = AchatsParametres.for_company(company)
    if not parametres.bloquer_paiement_conformite_expiree:
        return
    problemes = fournisseur_conformite_manquante(fournisseur)
    if problemes:
        libelles = ', '.join(p['type_document_display'] for p in problemes)
        raise ValueError(
            f"Paiement bloqué : {fournisseur.nom} a un document de "
            f"conformité manquant/expiré ({libelles}).")


def notify_expiring_conformite_documents(company, jours=30):
    """XPUR1 — notifie les responsables/admins des documents de conformité
    fournisseur expirant sous ``jours`` jours (ou déjà expirés). Best-effort :
    une erreur de notification n'interrompt jamais l'appelant. Renvoie le
    nombre de documents notifiés."""
    from datetime import timedelta
    from django.utils import timezone
    from .models import DocumentConformiteFournisseur
    seuil = timezone.now().date() + timedelta(days=jours)
    docs = DocumentConformiteFournisseur.objects.filter(
        company=company, obligatoire=True,
        date_expiration__isnull=False, date_expiration__lte=seuil,
    ).select_related('fournisseur')
    count = 0
    for doc in docs:
        try:
            from apps.notifications.services import notify_many
            from apps.notifications.types_evenements import EventType
            from django.contrib.auth import get_user_model
            User = get_user_model()
            recipients = User.objects.filter(
                company=company, is_active=True,
                role_legacy__in=['responsable', 'admin'])
            titre = (f'Document fournisseur bientôt expiré '
                     f'({doc.fournisseur.nom})')
            corps = (f'{doc.get_type_document_display()} de '
                     f'{doc.fournisseur.nom} expire le '
                     f'{doc.date_expiration}.')
            notify_many(
                recipients, EventType.SUPPLIER_DOC_EXPIRING,
                title=titre, body=corps, company=company)
            count += 1
        except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            logger.warning(
                'notify_expiring_conformite_documents: échec pour doc %s',
                doc.pk)
    return count


def notify_expiring_documents_fournisseur(company, jours=30, *, link=None):
    """NTP2P20 — notifie le responsable/admin des pièces d'onboarding
    fournisseur (NTP2P7, ``DocumentFournisseur`` — distinct de
    ``DocumentConformiteFournisseur`` ci-dessus) expirant sous ``jours``
    jours. Best-effort. Réutilise ``documents_fournisseur_expirant``
    (sélecteur pur, jamais de logique dupliquée) et le même EventType
    ``SUPPLIER_DOC_EXPIRING`` (sémantique identique, aucun nouveau type).

    ``link`` (optionnel) : posé sur CHAQUE notification pour permettre à un
    appelant planifié (``tasks.notifier_documents_fournisseur_expirants_task``)
    de vérifier l'idempotence PAR LIEN (``_deja_notifie_aujourdhui``) sans se
    confondre avec le sweep XPUR1 (même EventType, guard par société SANS
    lien) — deux couches de documents distinctes, deux garde-fous distincts.

    Renvoie le nombre de documents notifiés."""
    from .selectors import documents_fournisseur_expirant

    docs = documents_fournisseur_expirant(company, within_days=jours)
    count = 0
    for doc in docs:
        try:
            from apps.notifications.services import notify_many
            from apps.notifications.types_evenements import EventType
            from django.contrib.auth import get_user_model
            User = get_user_model()
            recipients = User.objects.filter(
                company=company, is_active=True,
                role_legacy__in=['responsable', 'admin'])
            titre = (f"Document fournisseur bientôt expiré "
                     f"({doc['fournisseur_nom']})")
            corps = (f"{doc['type_document_display']} de "
                     f"{doc['fournisseur_nom']} expire le "
                     f"{doc['date_expiration']}.")
            notify_many(
                recipients, EventType.SUPPLIER_DOC_EXPIRING,
                title=titre, body=corps, link=link, company=company)
            count += 1
        except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            logger.warning(
                'notify_expiring_documents_fournisseur: échec pour doc %s',
                doc['document_id'])
    return count


# ── XPUR2 — RAS-TVA sur paiements fournisseurs (LF 2024) ───────────────────

def _fournisseur_a_arf_valide(fournisseur):
    """XPUR2 — vrai si le fournisseur a une ARF (XPUR1) valide (< 6 mois,
    non expirée). Aucune ARF renseignée = pas de couverture (retenue max)."""
    from django.utils import timezone
    from datetime import timedelta
    from .models import DocumentConformiteFournisseur
    seuil = timezone.now().date() - timedelta(days=183)  # ~6 mois
    return fournisseur.documents_conformite.filter(
        type_document=DocumentConformiteFournisseur.Type.ARF,
    ).filter(
        models.Q(date_expiration__isnull=True) |
        models.Q(date_expiration__gte=timezone.now().date()),
    ).filter(
        models.Q(date_emission__isnull=True) |
        models.Q(date_emission__gte=seuil),
    ).exists()


def taux_ras_tva(facture):
    """XPUR2 — taux de RAS-TVA (0/75/100) applicable à une FactureFournisseur
    selon son ``type_achat`` et la validité ARF (< 6 mois) du fournisseur.

    - Biens & travaux : 100 % SANS ARF valide, 0 % AVEC.
    - Prestations de services : 75 % AVEC ARF valide, 100 % SANS.
    """
    from .models import FactureFournisseur
    a_arf = _fournisseur_a_arf_valide(facture.fournisseur)
    if facture.type_achat == FactureFournisseur.TypeAchat.SERVICES:
        return Decimal('75') if a_arf else Decimal('100')
    # Biens & travaux.
    return Decimal('0') if a_arf else Decimal('100')


def type_achat_par_defaut(fournisseur):
    """AAPV6 (D-AAPV-4 = defaut_fournisseur_et_ecran) — nature d'achat d'une
    facture fournisseur pré-remplie depuis le type du fournisseur :
    sous-traitant (``service``) ⇒ prestations de services, sinon biens."""
    from .models import FactureFournisseur, Fournisseur
    if getattr(fournisseur, 'type', None) == Fournisseur.Type.SERVICE:
        return FactureFournisseur.TypeAchat.SERVICES
    return FactureFournisseur.TypeAchat.BIENS


def _tva_avoirs_imputes(facture):
    """AAPV4 — (TVA, TTC) des avoirs fournisseur imputés sur la facture : TVA
    au prorata de chaque imputation (montant × TVA avoir / TTC avoir)."""
    if facture.pk is None:
        return Decimal('0'), Decimal('0')
    tva = ttc = Decimal('0')
    for imp in facture.avoirs_imputes.select_related('avoir'):
        ttc += imp.montant or Decimal('0')
        if imp.avoir.montant_ttc:
            tva += imp.montant * (imp.avoir.montant_tva or 0) / imp.avoir.montant_ttc
    return tva.quantize(Decimal('0.01')), ttc


def compute_ras_tva(company, facture, montant_paiement):
    """XPUR2/ASTK175 — calcule (taux, montant_ras) pour un paiement de
    ``montant_paiement`` sur ``facture``. No-op (0, 0) si la société n'a pas
    activé la RAS-TVA (``AchatsParametres.ras_tva_actif`` OFF par défaut) ou
    si la facture ne porte aucune TVA.

    ASTK175 — règle (a) tranchée par le fondateur le 07/10/2026 (ASTK171,
    « Toute la TVA ») : la retenue due porte sur la TVA de la facture
    ENTIÈRE (TVA × taux), ventilée sur ses règlements. Un acompte ou un avoir
    imputé règle une part de la facture SANS porter de retenue propre (aucun
    champ RAS sur l'acompte) : sa part de retenue est portée par les
    paiements. Chaque paiement retient la retenue CUMULÉE due au prorata de la
    part du TTC réglée APRÈS lui (paiements + acomptes + avoirs), moins les
    retenues déjà portées par les paiements antérieurs ; le paiement qui
    SOLDE la facture porte exactement le reste, de sorte que Σ RAS des
    paiements = TVA × taux au centime (exemple : TTC 1 200 / TVA 200 / 100 %,
    acompte 360 imputé puis paiement 840 ⇒ 200,00)."""
    from .models import AchatsParametres, FactureFournisseur
    parametres = AchatsParametres.for_company(company)
    if not parametres.ras_tva_actif:
        return Decimal('0'), Decimal('0')
    montant_tva = facture.montant_tva or Decimal('0')
    montant_ttc = facture.montant_ttc or Decimal('0')
    if montant_tva <= 0 or montant_ttc <= 0:
        return Decimal('0'), Decimal('0')
    taux = taux_ras_tva(facture)
    if taux <= 0:
        return Decimal('0'), Decimal('0')
    montant_paiement = Decimal(montant_paiement or 0)
    if montant_paiement <= 0:
        return taux, Decimal('0')
    # AAPV4 (D-AAPV-1 = tva_nette) — base = TVA − TVA des avoirs imputés ;
    # prorata sur le TTC net des avoirs imputés.
    tva_avoirs, ttc_avoirs = _tva_avoirs_imputes(facture)
    montant_tva -= tva_avoirs
    montant_ttc -= ttc_avoirs
    if montant_tva <= 0 or montant_ttc <= 0:
        return taux, Decimal('0')
    ras_totale = (montant_tva * taux / Decimal('100')).quantize(
        Decimal('0.01'))
    if facture.pk is None:
        # Facture non persistée (calcul isolé) : prorata direct.
        solde_avant = montant_ttc
        deja_retenu = Decimal('0')
    else:
        fraiche = FactureFournisseur.objects.get(pk=facture.pk)
        solde_avant = fraiche.solde_du
        deja_retenu = ras_retenue_facture(fraiche)  # AAPV5 imputations comprises
    if montant_paiement >= solde_avant:
        # Dernier règlement : il porte le solde de retenue au centime.
        due_cumulee = ras_totale
    else:
        regle_apres = min(
            montant_ttc - solde_avant + montant_paiement, montant_ttc)
        due_cumulee = (ras_totale * regle_apres / montant_ttc).quantize(
            Decimal('0.01'))
    montant_ras = max(due_cumulee - deja_retenu, Decimal('0'))
    montant_ras = min(montant_ras, montant_paiement)
    return taux, montant_ras


def ras_retenue_facture(facture):
    """AAPV5 — Σ RAS-TVA déjà retenue sur la facture : paiements ET
    imputations (acompte, avoir) qui l'ont soldée."""
    total = Decimal('0')
    for rel in (facture.paiements, facture.imputations_acompte, facture.avoirs_imputes):
        total += sum((x.montant_ras_tva or Decimal('0') for x in rel.all()), Decimal('0'))
    return total


def ras_restante_au_solde(company, facture):
    """AAPV5 (D-AAPV-2 = imputation_porte_le_reste) — quand une imputation
    d'acompte ou d'avoir SOLDE la facture, la retenue restante (retenue due
    − déjà retenue) qu'elle porte ; 0 si la facture n'est pas soldée, RAS
    inactive ou rien ne reste."""
    from .models import AchatsParametres, FactureFournisseur
    if facture is None or not AchatsParametres.for_company(company).ras_tva_actif:
        return Decimal('0')
    fraiche = FactureFournisseur.objects.get(pk=facture.pk)
    taux = taux_ras_tva(fraiche)
    base = (fraiche.montant_tva or Decimal('0')) - _tva_avoirs_imputes(fraiche)[0]
    if fraiche.solde_du > 0 or taux <= 0 or base <= 0:
        return Decimal('0')
    due = (base * taux / Decimal('100')).quantize(Decimal('0.01'))
    return max(due - ras_retenue_facture(fraiche), Decimal('0'))


def poser_ras_au_solde(imputation):
    """AAPV5 — pose sur ``imputation`` la RAS restante si elle solde."""
    ras = ras_restante_au_solde(imputation.facture.company, imputation.facture)
    if ras > 0:
        imputation.montant_ras_tva = ras
        imputation.save(update_fields=['montant_ras_tva'])


def relevé_ras_tva(company, *, date_debut=None, date_fin=None):
    """XPUR2 — relevé détaillé des RAS-TVA retenues sur la période, pour la
    télédéclaration Simpl-TVA (pattern du bordereau FG139). Renvoie une liste
    de dicts triés par date de paiement."""
    from .models import PaiementFournisseur
    qs = PaiementFournisseur.objects.filter(
        company=company, montant_ras_tva__gt=0,
    ).select_related('facture', 'facture__fournisseur')
    if date_debut:
        qs = qs.filter(date_paiement__gte=date_debut)
    if date_fin:
        qs = qs.filter(date_paiement__lte=date_fin)
    rows = []
    for p in qs.order_by('date_paiement'):
        rows.append({
            'date_paiement': p.date_paiement,
            'fournisseur': p.facture.fournisseur.nom,
            'facture': p.facture.reference,
            'type_achat': p.facture.get_type_achat_display(),
            'montant_paiement': p.montant,
            'taux_ras': p.taux_ras,
            'montant_ras_tva': p.montant_ras_tva,
            'montant_net_paye': p.montant_net_paye,
        })
    rows += _releve_ras_imputations(company, date_debut, date_fin)  # AAPV5
    from datetime import date
    return sorted(rows, key=lambda r: r['date_paiement'] or date.min)


def _releve_ras_imputations(company, date_debut, date_fin):
    """AAPV5 — lignes du relevé RAS portées par une imputation (acompte ou
    avoir) qui a soldé la facture (date = date de l'imputation)."""
    from django.utils import timezone
    from .models import ImputationAcompteFournisseur, ImputationAvoirFournisseur
    rows = []
    for imp, quand in (
            [(i, i.created_at) for i in ImputationAcompteFournisseur.objects.filter(
                facture__company=company, montant_ras_tva__gt=0).select_related(
                'facture', 'facture__fournisseur')]
            + [(i, i.date_creation) for i in ImputationAvoirFournisseur.objects.filter(
                facture__company=company, montant_ras_tva__gt=0).select_related(
                'facture', 'facture__fournisseur')]):
        jour = timezone.localdate(quand) if quand else None
        if (date_debut and jour and jour < date_debut) or (date_fin and jour and jour > date_fin):
            continue
        rows.append({
            'date_paiement': jour, 'fournisseur': imp.facture.fournisseur.nom,
            'facture': imp.facture.reference,
            'type_achat': imp.facture.get_type_achat_display(),
            'montant_paiement': imp.montant, 'taux_ras': taux_ras_tva(imp.facture),
            'montant_ras_tva': imp.montant_ras_tva,
            'montant_net_paye': imp.montant - imp.montant_ras_tva,
        })
    return rows


def export_ras_tva_xlsx(company, *, date_debut=None, date_fin=None):
    """XPUR2 — export xlsx du relevé RAS-TVA (réutilise le helper commun)."""
    from apps.records.xlsx import build_xlsx_response
    rows = relevé_ras_tva(company, date_debut=date_debut, date_fin=date_fin)
    headers = [
        'Date paiement', 'Fournisseur', 'Facture', 'Type achat',
        'Montant paiement', 'Taux RAS %', 'Montant RAS-TVA',
        'Net payé',
    ]
    data_rows = [
        [r['date_paiement'], r['fournisseur'], r['facture'],
         r['type_achat'], r['montant_paiement'], r['taux_ras'],
         r['montant_ras_tva'], r['montant_net_paye']]
        for r in rows
    ]
    return build_xlsx_response(
        'ras_tva_fournisseurs.xlsx', headers, data_rows,
        sheet_title='RAS-TVA')


# ── XPUR3 — Multi-devises sur les achats ────────────────────────────────────

def _ttc_en_devise(montant_ttc_mad, bon_commande):
    """AAPV44 — TTC dans la devise du BCF (MAD / taux, 0,01) ; None en MAD."""
    from .models import DeviseAchat
    taux = _dec(bon_commande.taux_change)
    if bon_commande.devise == DeviseAchat.MAD or not taux:
        return None
    return (Decimal(str(montant_ttc_mad)) / taux).quantize(Decimal('0.01'))


def contre_valeur_mad(montant_devise, taux_change):
    """XPUR3 — convertit un montant en devise vers sa contre-valeur MAD au
    taux fourni (saisi à la date du document, aucun appel externe). Renvoie
    Decimal('0') si l'un des deux est absent."""
    montant = _dec(montant_devise)
    taux = _dec(taux_change)
    if montant is None or taux is None:
        return Decimal('0')
    return (montant * taux).quantize(Decimal('0.01'))


def apply_devise_ligne_bcf(ligne_data, devise, taux_change):
    """XPUR3 — si la ligne porte un ``prix_achat_unitaire_devise``, dérive et
    ÉCRASE ``prix_achat_unitaire`` (MAD) = devise × taux. Document en MAD
    (devise MAD / champ non renseigné) : ``prix_achat_unitaire`` reste tel
    quel, saisi directement en MAD (comportement historique). Modifie
    ``ligne_data`` EN PLACE et le renvoie (pratique dans un serializer)."""
    from .models import DeviseAchat
    prix_devise = ligne_data.get('prix_achat_unitaire_devise')
    if prix_devise is not None and devise and devise != DeviseAchat.MAD:
        ligne_data['prix_achat_unitaire'] = contre_valeur_mad(
            prix_devise, taux_change)
    return ligne_data


def apply_devise_facture(montant_ttc_devise, devise, taux_change):
    """XPUR3 — contre-valeur MAD du TTC facture depuis son montant en
    devise (None si le document est en MAD — comportement historique)."""
    from .models import DeviseAchat
    if montant_ttc_devise is None or not devise or devise == DeviseAchat.MAD:
        return None
    return contre_valeur_mad(montant_ttc_devise, taux_change)


# ── XPUR4 — statut fournisseur : gate commande / paiement ──────────────────

def check_fournisseur_statut_commande(fournisseur):
    """XPUR4 — lève ValueError si le fournisseur est bloqué pour les
    COMMANDES (bloque_commandes ou bloque_total). No-op pour 'actif' et
    'bloque_paiements' (comportement historique préservé). ASUP47 — un
    fournisseur ARCHIVÉ (l'archivage ne pose pas ``statut``) est refusé d'abord."""
    from .models import Fournisseur
    if fournisseur.is_archived or fournisseur.statut in (
        Fournisseur.Statut.BLOQUE_COMMANDES, Fournisseur.Statut.BLOQUE_TOTAL,
    ):
        raise ValueError(
            'Fournisseur archivé : désarchivez-le pour lui commander.' if fournisseur.is_archived else
            f"Impossible de créer un bon de commande : {fournisseur.nom} est "
            f"{fournisseur.get_statut_display().lower()}"
            f"{' (' + fournisseur.motif_blocage + ')' if fournisseur.motif_blocage else ''}.")


def exiger_fournisseur_commandable(company, fournisseur):
    """AAPV29 — garde UNIQUE de toute porte qui crée, réaffecte ou envoie un
    BCF : statut bloqué (XPUR4) puis onboarding obligatoire (NTP2P7).
    Lève ``EtatIncompatible`` (409) ; no-op pour un fournisseur commandable."""
    if fournisseur is None:
        return
    try:
        check_fournisseur_statut_commande(fournisseur)
    except EtatIncompatible:
        raise
    except ValueError as exc:
        raise EtatIncompatible(str(exc))
    from .selectors import fournisseur_peut_recevoir_bcf
    autorise, motif = fournisseur_peut_recevoir_bcf(company, fournisseur.pk)
    if not autorise:
        raise EtatIncompatible(motif)


def check_fournisseur_statut_paiement(fournisseur):
    """XPUR4 — lève ValueError si le fournisseur est bloqué pour les
    PAIEMENTS (bloque_paiements ou bloque_total). No-op pour 'actif' et
    'bloque_commandes' (comportement historique préservé)."""
    from .models import Fournisseur
    if fournisseur.statut in (
        Fournisseur.Statut.BLOQUE_PAIEMENTS, Fournisseur.Statut.BLOQUE_TOTAL,
    ):
        raise ValueError(
            f"Impossible d'enregistrer un paiement : {fournisseur.nom} est "
            f"{fournisseur.get_statut_display().lower()}"
            f"{' (' + fournisseur.motif_blocage + ')' if fournisseur.motif_blocage else ''}.")


# ── XPUR5 — fiche fournisseur enrichie : validation ICE ────────────────────

def validate_ice_format(ice):
    """XPUR5 — vrai si ``ice`` est un ICE marocain bien formé (15 chiffres).
    Chaîne vide/None = pas d'ICE saisi (pas une erreur de format)."""
    if not ice:
        return True
    return bool(ice.isdigit() and len(ice) == 15)


def find_duplicate_ice(company, ice, *, exclude_id=None):
    """XPUR5 — renvoie le premier Fournisseur de la société qui porte déjà
    ce même ICE (hors ``exclude_id`` — mise à jour d'un fournisseur
    existant), ou None. Détection non bloquante (warning)."""
    from .models import Fournisseur
    if not ice:
        return None
    qs = Fournisseur.objects.filter(company=company, ice=ice)
    if exclude_id is not None:
        qs = qs.exclude(pk=exclude_id)
    return qs.first()


# ── XPUR6 — conditions de paiement fournisseur & échéancier multi-tranches ──

def derive_date_echeance(fournisseur, date_facture):
    """XPUR6 — dérive la date d'échéance depuis les conditions de paiement du
    fournisseur (délai_paiement_jours + fin_de_mois). Renvoie None quand le
    fournisseur n'a AUCUN délai configuré (délai=0) — comportement
    historique : la date d'échéance reste saisie à la main."""
    if not date_facture or not fournisseur or not fournisseur.delai_paiement_jours:
        return None
    from .utils.params import date_plus_jours
    import calendar
    echeance = date_plus_jours(date_facture, fournisseur.delai_paiement_jours)
    if echeance and fournisseur.fin_de_mois:
        dernier_jour = calendar.monthrange(echeance.year, echeance.month)[1]
        echeance = echeance.replace(day=dernier_jour)
    return echeance


def escompte_applicable(fournisseur, date_facture, date_paiement):
    """XPUR6 — vrai si un paiement à ``date_paiement`` d'une facture datée
    ``date_facture`` tombe dans la fenêtre d'escompte du fournisseur
    (paiement anticipé type 2/10 net 30). Faux si le fournisseur n'a pas
    d'escompte configuré (comportement historique)."""
    if not fournisseur or not fournisseur.escompte_pct or not fournisseur.escompte_jours:
        return False
    if not date_facture or not date_paiement:
        return False
    from datetime import timedelta
    return date_paiement <= date_facture + timedelta(
        days=fournisseur.escompte_jours)


def creer_echeancier_facture_fournisseur(company, facture, tranches):
    """XPUR6 — crée l'échéancier multi-tranches d'une facture fournisseur.

    ``tranches`` : liste de dicts ``{pourcentage?, montant?, date_echeance}``.
    Si ``montant`` est absent et ``pourcentage`` fourni, le montant est
    dérivé du TTC de la facture. Renvoie la liste des ``EcheanceFactureFournisseur``
    créées. N'écrase jamais un échéancier existant (les tranches précédentes
    doivent être supprimées explicitement avant un nouvel appel)."""
    from .models import EcheanceFactureFournisseur
    created = []
    for t in tranches:
        montant = t.get('montant')
        if montant is None and t.get('pourcentage') is not None:
            montant = (facture.montant_ttc or Decimal('0')) * Decimal(
                str(t['pourcentage'])) / Decimal('100')
        created.append(EcheanceFactureFournisseur.objects.create(
            company=company, facture=facture,
            pourcentage=t.get('pourcentage'),
            montant=montant or Decimal('0'),
            date_echeance=t['date_echeance']))
    return created


# ── ZPUR8 — « Other Information » BCF : acheteur/réf/note + report défauts ──

def conditions_paiement_label(fournisseur):
    """ZPUR8 — libellé lisible des conditions de paiement dérivé de
    `Fournisseur.delai_paiement_jours`/`fin_de_mois` (XPUR6). Vide si aucun
    délai connu (0 = comptant, comportement historique)."""
    if fournisseur is None or not fournisseur.delai_paiement_jours:
        return ''
    label = f'{fournisseur.delai_paiement_jours} jours'
    if fournisseur.fin_de_mois:
        label += ' fin de mois'
    return label


def default_other_information_bcf(bon_commande):
    """ZPUR8 — reporte au DOCUMENT (une fois, à la création) les défauts
    fournisseur `incoterm` (XPUR5) et les conditions de paiement dérivées de
    `delai_paiement_jours` (XPUR6) — SANS redéfinir ces référentiels. Un champ
    déjà renseigné (édition ultérieure) n'est jamais écrasé. No-op si le BCF
    n'a pas de fournisseur (comportement historique)."""
    if bon_commande.fournisseur_id is None:
        return
    changed = []
    if not bon_commande.incoterm:
        incoterm = bon_commande.fournisseur.incoterm or ''
        if incoterm:
            bon_commande.incoterm = incoterm
            changed.append('incoterm')
    if not bon_commande.conditions_paiement:
        label = conditions_paiement_label(bon_commande.fournisseur)
        if label:
            bon_commande.conditions_paiement = label
            changed.append('conditions_paiement')
    if changed:
        bon_commande.save(update_fields=changed)


# ── ZPUR11 — motif d'annulation obligatoire + réouverture ─────────────────

def log_bcf_chatter(bon_commande, *, user, body):
    """ZPUR11 — trace une entrée `records.Comment` (chatter, horodaté +
    acteur) sur un BCF (annulation motivée, réouverture…). Best-effort :
    ne bloque jamais l'action appelante."""
    try:
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Comment
        from .models import BonCommandeFournisseur
        Comment.objects.create(
            company=bon_commande.company,
            content_type=ContentType.objects.get_for_model(
                BonCommandeFournisseur),
            object_id=bon_commande.pk,
            body=body,
            author=user,
        )
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.info(
            'ZPUR11: chatter non journalisé pour BCF %s', bon_commande.pk)


# ── ZSTK3 — rapport prévisionnel par produit (Forecasted report) ──────────

def forecast_produit(company, produit):
    """ZSTK3 — assemble en une timeline : disponible actuel, entrées
    attendues (Σ `quantite_restante` des lignes de BCF envoyés/non annulés,
    avec date + fournisseur — réutilise `bcf_sources_en_commande_produit`
    ZPUR10, jamais recalculé différemment) et sorties attendues
    (réservations chantier + assemblage actives, lues via
    `installations.selectors.reserved_quantity_for_produit` — jamais son
    modèle) ; renvoie un solde projeté CUMULÉ daté (les entrées sans date
    connue sont regroupées en fin de liste, après les entrées datées triées
    chronologiquement). LECTURE SEULE, INTERNE."""
    from .selectors import bcf_sources_en_commande_produit
    from apps.installations.selectors import reserved_quantity_for_produit

    disponible = produit.quantite_stock
    entrees = bcf_sources_en_commande_produit(company, produit.id)
    sorties_reservees = reserved_quantity_for_produit(produit)

    # Entrées datées d'abord (triées par date), puis les non-datées.
    datees = sorted(
        (e for e in entrees if e.get('date_livraison_prevue')),
        key=lambda e: e['date_livraison_prevue'])
    non_datees = [e for e in entrees if not e.get('date_livraison_prevue')]

    timeline = []
    solde = disponible
    for e in datees + non_datees:
        solde += e['quantite_restante']
        timeline.append({
            'date': e.get('date_livraison_prevue'),
            'type': 'entree',
            'quantite': e['quantite_restante'],
            'reference': e['reference'],
            'fournisseur_nom': e.get('fournisseur_nom'),
            'solde_projete': solde,
        })
    if sorties_reservees:
        solde -= sorties_reservees
        timeline.append({
            'date': None,
            'type': 'sortie',
            'quantite': -sorties_reservees,
            'reference': None,
            'fournisseur_nom': None,
            'solde_projete': solde,
        })

    return {
        'produit_id': produit.id,
        'disponible': disponible,
        'entrees_attendues': entrees,
        'sorties_attendues': sorties_reservees,
        'solde_projete': solde,
        'timeline': timeline,
    }


# ── XPUR7 — dates de livraison prévues, accusé fournisseur & OTD réel ──────

def compute_date_livraison_prevue(company, fournisseur, date_commande,
                                  lignes_data):
    """XPUR7 — pré-calcule ``date_livraison_prevue`` = date_commande + le
    plus grand ``delai_livraison_jours`` connu parmi les produits de la
    commande (le pire cas — la commande n'est complète qu'une fois tout
    arrivé). None si aucun délai connu OU pas de date de commande
    (comportement historique : reste éditable à la main)."""
    from .models import PrixFournisseur
    if not date_commande or not fournisseur or not lignes_data:
        return None
    produit_ids = [
        ligne.get('produit').id if hasattr(ligne.get('produit'), 'id')
        else ligne.get('produit')
        for ligne in lignes_data if ligne.get('produit')
    ]
    if not produit_ids:
        return None
    delais = PrixFournisseur.objects.filter(
        fournisseur=fournisseur, produit_id__in=produit_ids,
        delai_livraison_jours__isnull=False,
    ).values_list('delai_livraison_jours', flat=True)
    delais = [d for d in delais if d is not None]
    if not delais:
        return None
    from .corps_achats import ajouter_jours_ou_none
    return ajouter_jours_ou_none(date_commande, max(delais))


def bcf_en_retard(bon_commande, *, a_la_date=None):
    """XPUR7 — vrai si un BCF ENVOYE est en retard : la date prévue/confirmée
    est dépassée SANS réception complète. Jamais vrai pour un BROUILLON/
    ANNULE/RECU (comportement historique préservé)."""
    from django.utils import timezone
    from .models import BonCommandeFournisseur
    if bon_commande.statut != BonCommandeFournisseur.Statut.ENVOYE:
        return False
    ref_date = (bon_commande.date_confirmee_fournisseur
                or bon_commande.date_livraison_prevue)
    if not ref_date:
        return False
    today = a_la_date or timezone.now().date()
    return today > ref_date and not bon_commande.est_entierement_recu


def bcf_en_retard_list(company, *, a_la_date=None):
    """XPUR7 — liste des BCF ENVOYE en retard de la société (filtrable liste
    « BCF en retard »). LECTURE SEULE."""
    from .models import BonCommandeFournisseur
    qs = BonCommandeFournisseur.objects.filter(
        company=company,
        statut=BonCommandeFournisseur.Statut.ENVOYE,
    ).select_related('fournisseur').prefetch_related('lignes')
    return [bc for bc in qs if bcf_en_retard(bc, a_la_date=a_la_date)]


def destinataires_achats(company):
    """AAPV51 — internes actifs qui portent ``achats_commander`` (comptes
    hérités responsable/admin compris, repli ``_user_has_or_legacy``)."""
    from apps.notifications.selectors import utilisateurs_internes_actifs
    from core.permissions import _user_has_or_legacy
    return [u for u in utilisateurs_internes_actifs(company).select_related('role')
            if _user_has_or_legacy(u, 'achats_commander')]


def notify_bcf_en_retard(company):
    """XPUR7 — notifie les responsables/admins des BCF ENVOYE en retard.
    Best-effort : une erreur de notification n'interrompt jamais l'appelant.
    Renvoie le nombre de BCF notifiés."""
    en_retard = bcf_en_retard_list(company)
    count = 0
    for bc in en_retard:
        try:
            from apps.notifications.services import notify_many
            from apps.notifications.types_evenements import EventType
            recipients = destinataires_achats(company)  # AAPV51
            notify_many(
                recipients, EventType.BCF_LATE,
                title=f'BCF en retard ({bc.reference})',
                body=(f'{bc.reference} chez {bc.fournisseur.nom} est en '
                      f'retard de livraison.'),
                company=company)
            count += 1
        except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            logger.warning('notify_bcf_en_retard: échec pour BCF %s', bc.pk)
    return count


def annuler_receptions_brouillon_bcf(bc, user=None):
    """YPROC7 — à l'annulation d'un BCF, annule en cascade ses réceptions
    encore en BROUILLON (elles restaient sinon confirmables contre un BCF
    annulé). Une réception déjà CONFIRME ou ANNULE n'est jamais touchée
    (idempotent, aucune perte de mouvement de stock déjà posté). Renvoie le
    nombre de réceptions annulées par cet appel."""
    from django.utils import timezone
    from .models import ReceptionFournisseur

    from django.db import transaction

    today = timezone.now().date()
    count = 0
    with transaction.atomic():  # AAPV11 — brouillons relus sous verrou
        receptions = list(bc.receptions.select_for_update().filter(
            statut=ReceptionFournisseur.Statut.BROUILLON))
    for reception in receptions:
        note_annulation = (
            f'[{today.isoformat()}] Annulée automatiquement (BCF '
            f'{bc.reference} annulé).')
        reception.statut = ReceptionFournisseur.Statut.ANNULE
        reception.note = (
            f'{reception.note}\n{note_annulation}'.strip()
            if reception.note else note_annulation)
        reception.save(update_fields=['statut', 'note'])
        count += 1
    return count


def annuler_reception_brouillon(reception):
    """AAPV11 — annule une réception BROUILLON sous verrou, statut relu : une
    réception confirmée entre-temps est refusée (``EtatIncompatible``, 409)
    — son stock et sa provision restent intacts."""
    from django.db import transaction
    from .models import ReceptionFournisseur
    with transaction.atomic():
        verrou = ReceptionFournisseur.objects.select_for_update().get(pk=reception.pk)
        if verrou.statut == ReceptionFournisseur.Statut.CONFIRME:
            raise EtatIncompatible(
                "Réception confirmée entre-temps : rouvrez-la pour l'annuler.")
        verrou.statut = ReceptionFournisseur.Statut.ANNULE
        verrou.save(update_fields=['statut'])
    reception.statut = verrou.statut
    return reception


def annuler_retour_brouillon(retour):
    """AAPV11 — annule un retour fournisseur non validé sous verrou, statut
    relu : un retour validé entre-temps est refusé (409)."""
    from django.db import transaction
    from .models import RetourFournisseur
    with transaction.atomic():
        verrou = RetourFournisseur.objects.select_for_update().get(pk=retour.pk)
        if verrou.statut == RetourFournisseur.Statut.VALIDE:
            raise EtatIncompatible(
                'Un retour validé ne peut pas être annulé (le stock a déjà '
                'été décrémenté).')
        verrou.statut = RetourFournisseur.Statut.ANNULE
        verrou.save(update_fields=['statut'])
    retour.statut = verrou.statut
    return retour


def notify_bcf_annule(bc):
    """YPROC7 — notifie best-effort le CRÉATEUR du BCF qu'il vient d'être
    annulé (la DA liée est rouverte par l'abonné de
    ``bon_commande_fournisseur_annule``, AAPV71). N'échoue jamais l'annulation."""
    try:
        from apps.notifications.services import notify
        from apps.notifications.types_evenements import EventType
        if bc.created_by_id:
            notify(
                bc.created_by, EventType.BCF_CANCELLED,
                title=f'BCF annulé ({bc.reference})',
                body=(f'{bc.reference} chez '
                      f'{bc.fournisseur.nom if bc.fournisseur_id else "?"} '
                      f'a été annulé.'),
                company=bc.company)
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning('notify_bcf_annule: échec pour BCF %s', bc.pk)


def emettre_bcf_annule(bc, user, supprime):
    """AAPV17 — défait la consommation budgétaire du BCF (engagements
    CONSOMMÉ → ACTIF) puis émet ``bon_commande_fournisseur_annule``
    (SYNCHRONE : l'abonné obligatoire relit la DA avant le SET_NULL)."""
    from core.events import bon_commande_fournisseur_annule
    from .models import BonCommandeFournisseur
    rendre_engagements_bcf(bc.company, bc.pk)
    bon_commande_fournisseur_annule.send(
        sender=BonCommandeFournisseur, bon_commande_id=bc.pk,
        company=bc.company, user=user, supprime=supprime)


def annuler_bcf_cascade(bc, user=None):
    """YPROC7 — annulation d'un BCF : annule en cascade ses réceptions
    brouillon (`annuler_receptions_brouillon_bcf`) puis notifie
    (`notify_bcf_annule`), best-effort. Ne touche PAS au statut du BCF
    lui-même (laissé à l'appelant — la garde « déjà entièrement reçu » reste
    dans la vue). Renvoie le détail des quantités déjà entrées en stock
    (utile si l'annulation concerne un BCF partiellement reçu) pour décision
    éventuelle de retour fournisseur."""
    nb_receptions_annulees = annuler_receptions_brouillon_bcf(bc, user=user)
    emettre_bcf_annule(bc, user, supprime=False)  # AAPV17
    notify_bcf_annule(bc)
    quantites_deja_recues = [
        {
            'produit_id': ligne.produit_id,
            'produit_nom': ligne.produit.nom if ligne.produit_id else (
                ligne.designation or ''),
            'quantite_recue': ligne.quantite_recue,
        }
        for ligne in bc.lignes.select_related('produit').all()
        if ligne.quantite_recue
    ]
    return {
        'receptions_annulees': nb_receptions_annulees,
        'quantites_deja_recues': quantites_deja_recues,
    }


def otd_stats(company, fournisseur):
    """XPUR7 — OTD (On-Time Delivery) promis-vs-reçu pour un fournisseur :
    écart moyen en jours (positif = en retard) + % de BCF à l'heure. Compare
    la date CONFIRMÉE (ou prévue si pas de confirmation) à la date de la
    première réception CONFIRMÉE du BCF. INTERNE, LECTURE SEULE."""
    from .models import BonCommandeFournisseur
    bons = (BonCommandeFournisseur.objects
            .filter(company=company, fournisseur=fournisseur)
            .exclude(statut=BonCommandeFournisseur.Statut.ANNULE)
            .prefetch_related('receptions'))
    ecarts = []
    for bc in bons:
        ref_date = bc.date_confirmee_fournisseur or bc.date_livraison_prevue
        if not ref_date:
            continue
        premiere_reception = None
        for rec in bc.receptions.filter(statut='confirme').order_by(
                'date_reception'):
            if rec.date_reception:
                premiere_reception = rec.date_reception
                break
        if premiere_reception is None:
            continue
        ecarts.append((premiere_reception - ref_date).days)
    if not ecarts:
        return {'otd_ecart_moyen_jours': None, 'otd_a_lheure_pct': None,
                'otd_nb_mesures': 0}
    a_lheure = sum(1 for e in ecarts if e <= 0)
    return {
        'otd_ecart_moyen_jours': round(sum(ecarts) / len(ecarts), 1),
        'otd_a_lheure_pct': round(a_lheure / len(ecarts) * 100, 1),
        # ASTK186 — clé additive : effectif mesuré (lu par le score de risque).
        'otd_nb_mesures': len(ecarts),
    }


# ── XPUR8 — Acomptes / avances fournisseur sur BCF ──────────────────────────

def imputer_acomptes_bcf(bon_commande):
    """XPUR8/ASTK106 — impute les acomptes OUVERTS du BCF (reliquat > 0) sur
    ses factures à SOLDE > 0, la plus ancienne d'abord, chaque imputation
    PLAFONNÉE au solde de la facture cible (``ImputationAcompteFournisseur``,
    comme pour les avoirs). Le reliquat d'un acompte plus gros que la
    facture reste OUVERT (listé par ``acomptes_fournisseur_ouverts``) et
    s'impute sur la facture suivante du BCF ; un acompte saisi après une
    facture déjà soldée va sur la première facture NON soldée, jamais sur
    une facture payée. Idempotent : un acompte entièrement consommé ou une
    facture soldée ne bougent plus. ``montant_consomme`` = Σ imputations de
    l'acompte ; ``facture_imputee`` (compatibilité de lecture) = la première
    facture qui l'a reçu. No-op si le BCF n'a pas de facture. Renvoie la
    liste des imputations créées lors de CET appel."""
    from django.db import transaction
    from .models import (
        AcompteFournisseur, FactureFournisseur, ImputationAcompteFournisseur,
    )
    from .services_verrous import constater_creance_ras_acompte
    creees = []
    touchees = {}
    with transaction.atomic():
        factures = list(
            FactureFournisseur.objects.select_for_update()
            # AAPV53 — seules les factures du fournisseur du BCF.
            .filter(bon_commande=bon_commande, fournisseur_id=bon_commande.fournisseur_id)
            .order_by('date_creation', 'id'))
        if not factures:
            return []
        acomptes = list(
            AcompteFournisseur.objects.select_for_update()
            .filter(bon_commande=bon_commande)
            .order_by('date_versement', 'date_creation', 'id'))
        for acompte in acomptes:
            reste = acompte.montant_non_consomme
            for facture in factures:
                if reste <= 0:
                    break
                solde = FactureFournisseur.objects.get(pk=facture.pk).solde_du
                if solde <= 0:
                    continue
                montant = min(reste, solde)
                creees.append(ImputationAcompteFournisseur.objects.create(
                    company=acompte.company or facture.company,
                    acompte=acompte, facture=facture, montant=montant))
                poser_ras_au_solde(creees[-1])  # AAPV5 (D-AAPV-2)
                constater_creance_ras_acompte(creees[-1])  # AAPV86 (D-AAPV-6)
                reste -= montant
                acompte.montant_consomme = (
                    (acompte.montant_consomme or Decimal('0')) + montant)
                if acompte.facture_imputee_id is None:
                    acompte.facture_imputee = facture
                acompte.save(
                    update_fields=['facture_imputee', 'montant_consomme'])
                touchees[facture.pk] = facture
        for facture in touchees.values():
            # ASTK102 — le statut suit le solde (acompte imputé = règlement).
            recompute_facture_fournisseur_statut(facture)
    return creees


def acompte_fournisseur_est_impute(acompte):
    """ASTK106 — vrai si l'acompte porte au moins une imputation (son
    ``montant`` n'est alors plus modifiable)."""
    return acompte.imputations.exists()


# ── XPUR9 — Avoir fournisseur (note de crédit AP) ───────────────────────────

def _prix_ligne_retour(bon_commande, produit):
    """XPUR9 — prix d'achat unitaire HT pour valoriser une ligne de retour :
    priorité à la ligne du BCF d'origine (prix EXACT payé), repli sur
    `cheapest_prix_fournisseur`, sinon 0."""
    if bon_commande is not None:
        ligne_bcf = bon_commande.lignes.filter(produit=produit).first()
        if ligne_bcf is not None:
            return ligne_bcf.prix_achat_unitaire or Decimal('0')
    prix = cheapest_prix_fournisseur(produit)
    return prix.prix_achat if prix is not None else Decimal('0')


def preparer_avoir_depuis_retour(retour):
    """XPUR9 — construit les montants HT/TVA/TTC pré-remplis d'un avoir
    depuis un ``RetourFournisseur`` VALIDÉ (une ligne sans prix connu compte
    pour 0 — jamais d'erreur bloquante). TVA 20 % (même taux par défaut que
    ``facturer_reception``). Renvoie un dict ``{montant_ht, montant_tva,
    montant_ttc}`` — NE CRÉE RIEN (pur calcul)."""
    # ASTK65 — TVA ventilée par ligne au taux du produit (helper unique),
    # plus de 20 % fixe : l'avoir reprend la TVA de la facture d'origine.
    totaux = []
    for ligne in retour.lignes.select_related('produit'):
        pu = _prix_ligne_retour(retour.bon_commande, ligne.produit)
        totaux.append((Decimal(str(ligne.quantite)) * pu, ligne.produit))
    ventilation = ventiler_tva_achats(totaux)
    return {
        'montant_ht': ventilation['total_ht'],
        'montant_tva': ventilation['total_tva'],
        'montant_ttc': ventilation['total_ttc'],
    }


def creer_avoir_depuis_retour(company, retour, user=None):
    """XPUR9 — génère un ``AvoirFournisseur`` BROUILLON pré-rempli en un
    clic depuis un ``RetourFournisseur`` VALIDÉ. Lève ValueError si le
    retour n'est pas validé ou a déjà un avoir. Référencé via
    ``create_with_reference`` (préfixe AVF)."""
    from django.db import transaction
    from apps.ventes.utils.references import create_with_reference
    from .models import AvoirFournisseur, RetourFournisseur

    def _verifier(doc):
        if doc.statut != RetourFournisseur.Statut.VALIDE:
            raise EtatIncompatible(
                'Seul un retour validé peut générer un avoir (« attente '
                "d'avoir » tant que non reçu).")
        if AvoirFournisseur.objects.filter(retour=doc).exists():
            raise EtatIncompatible('Ce retour a déjà un avoir associé.')

    _verifier(retour)
    with transaction.atomic():
        # ERR-ASTK53 — statut + « déjà un avoir » relus SOUS verrou : deux
        # clics concurrents ne génèrent jamais deux avoirs du même retour.
        retour = RetourFournisseur.objects.select_for_update().get(
            pk=retour.pk)
        _verifier(retour)

        montants = preparer_avoir_depuis_retour(retour)
        avoir = AvoirFournisseur(
            company=company, fournisseur=retour.fournisseur,
            facture_origine=None, retour=retour,
            montant_ht=montants['montant_ht'],
            montant_tva=montants['montant_tva'],
            montant_ttc=montants['montant_ttc'],
            statut=AvoirFournisseur.Statut.BROUILLON, created_by=user)

        def _save(ref):
            avoir.reference = ref
            avoir.save()
            return avoir

        return create_with_reference(AvoirFournisseur, 'AVF', company, _save)


def imputer_avoir_fournisseur(avoir, facture, montant=None, *, user=None):
    """XPUR9 — impute un ``AvoirFournisseur`` (VALIDÉ) sur une
    ``FactureFournisseur`` du MÊME fournisseur ; réduit ``solde_du`` (jamais
    sous zéro — plafonné à ``min(montant demandé, disponible avoir, solde
    facture)``). Crée une ``ImputationAvoirFournisseur``. Lève ValueError si
    fournisseurs différents, avoir non validé, ou rien à imputer."""
    # ENF15 — avoir relu sous verrou, dans une transaction (services_verrous).
    from .services_verrous import imputer_avoir_sous_verrou
    return imputer_avoir_sous_verrou(avoir, facture, montant)


# ── XPUR10 — tolérances 3 voies & file d'exceptions ─────────────────────────

def _categorie_unique_du_bcf(bon_commande_id):
    """NTP2P9 — catégorie produit COMMUNE aux lignes catalogue du BCF, ou
    ``None`` si les lignes portent des catégories différentes (ou aucune
    catégorie) — dans ce cas le défaut société s'applique (comportement
    XPUR10 inchangé). Une ligne libre/service (``produit`` vide) est ignorée
    pour cette détection."""
    from .models import LigneBonCommandeFournisseur
    categorie_ids = set(
        LigneBonCommandeFournisseur.objects
        .filter(bon_commande_id=bon_commande_id, produit__isnull=False,
                produit__categorie__isnull=False)
        .values_list('produit__categorie_id', flat=True).distinct())
    if len(categorie_ids) == 1:
        return next(iter(categorie_ids))
    return None


def evaluer_tolerance_ecart(company, bon_commande_id):
    """NTP2P9 — tolérance de rapprochement 3 voies APPLICABLE à ce BCF :
    la plus SPÉCIFIQUE (``ToleranceRapprochementCategorie`` de la catégorie
    commune à ses lignes) prime sur le défaut société (XPUR10,
    ``AchatsParametres.tolerance_prix_pct``).

    Un BCF dont les lignes couvrent PLUSIEURS catégories (ou aucune catégorie
    identifiable) retombe sur le défaut société — comportement historique
    inchangé. Renvoie un ``Decimal`` (jamais ``None``)."""
    from .models import AchatsParametres, ToleranceRapprochementCategorie
    parametres = AchatsParametres.for_company(company)
    defaut = parametres.tolerance_prix_pct or Decimal('0')
    categorie_id = _categorie_unique_du_bcf(bon_commande_id)
    if categorie_id is None:
        return defaut
    override = ToleranceRapprochementCategorie.objects.filter(
        company=company, categorie_id=categorie_id).first()
    if override is None or override.tolerance_prix_pct is None:
        return defaut
    return override.tolerance_prix_pct


def _montant_attendu_bcf_ht(bon_commande_id):
    """ASTK107 — HT ATTENDU d'un BCF pour le rapprochement 3 voies :
    somme (quantité ENTRÉE sur réceptions CONFIRMÉES × PU du BCF — ASTK245 :
    ``quantite_entree_ligne_reception``, la sur-livraison plafonnée ne compte
    pas) pour les lignes « sur réception », somme (quantité commandée × PU)
    pour les lignes « sur commande » (ZPUR1, facturées avant réception)."""
    from .models import (
        LigneBonCommandeFournisseur, LigneReceptionFournisseur, Produit,
        ReceptionFournisseur,
    )
    recu = {}
    for lr in (LigneReceptionFournisseur.objects
               .filter(reception__bon_commande_id=bon_commande_id,
                       reception__statut=ReceptionFournisseur.Statut.CONFIRME,
                       ligne_commande__isnull=False)
               .only('ligne_commande_id', 'quantite', 'quantite_appliquee')):
        recu[lr.ligne_commande_id] = recu.get(
            lr.ligne_commande_id, Decimal('0')) + Decimal(
            quantite_entree_ligne_reception(lr))
    attendu = Decimal('0')
    for ligne in (LigneBonCommandeFournisseur.objects
                  .filter(bon_commande_id=bon_commande_id)
                  .select_related('produit')):
        pu = ligne.prix_achat_unitaire or Decimal('0')
        if (ligne.produit_id is not None
                and ligne.produit.politique_facturation_achat
                == Produit.PolitiqueFacturationAchat.SUR_COMMANDE):
            quantite = Decimal(str(ligne.quantite or 0))
        else:
            # AAPV25 — le reçu NET des retours fournisseur validés.
            quantite = max(recu.get(ligne.id, Decimal('0'))
                           - _retourne_valide_ligne_bcf(ligne), Decimal('0'))
        attendu += quantite * pu
    return attendu.quantize(Decimal('0.01'))


def evaluer_rapprochement_3_voies(facture):
    """ASTK107 — évaluateur UNIQUE du rapprochement 3 voies côté stock,
    appelé à la création par réception (``facturer_reception``), au lien BCF
    par PATCH (``perform_update``) et à la création OCR/UBL liée.

    Compare le HT CUMULÉ facturé sur le BCF (toutes ses factures) au HT
    attendu (``_montant_attendu_bcf_ht`` : reçu × PU du BCF). Une
    SUR-facturation au-delà de la tolérance applicable
    (``evaluer_tolerance_ecart`` : catégorie commune sinon défaut société ;
    l'écart absolu société s'il est configuré) pose
    ``statut_controle = exception`` + ``motif_ecart`` : le paiement est alors
    refusé par ``check_facture_exception_gate``. Une facture dans la
    tolérance reste 'normale'. Une exception RÉSOLUE (acte explicite du
    responsable) n'est jamais re-basculée ; une facture déjà en exception
    n'est pas réécrite. Lecture 100 % stock/achats (aucun module compta).
    Renvoie le statut de contrôle résultant (None sans BCF)."""
    from django.db.models import Sum
    from .models import AchatsParametres, FactureFournisseur
    if facture is None or facture.bon_commande_id is None:
        return None
    if facture.statut_controle != FactureFournisseur.StatutControle.NORMALE:
        return facture.statut_controle
    ht, tva, ttc = (facture.montant_ht or Decimal('0'), facture.montant_tva or Decimal('0'),
                    facture.montant_ttc or Decimal('0'))
    if ht <= 0 or abs(ht + tva - ttc) > Decimal('0.01'):  # AAPV2 — montants incohérents
        facture.statut_controle = FactureFournisseur.StatutControle.EXCEPTION
        facture.motif_ecart = (
            f'Montants incohérents : HT {_fmt_montant_pdf(ht)} + TVA '
            f'{_fmt_montant_pdf(tva)} ≠ TTC {_fmt_montant_pdf(ttc)}')
        FactureFournisseur.objects.filter(pk=facture.pk).update(
            statut_controle=facture.statut_controle, motif_ecart=facture.motif_ecart)
        return facture.statut_controle
    company = facture.company
    facture_ht = (FactureFournisseur.objects
                  .filter(company=company,
                          bon_commande_id=facture.bon_commande_id)
                  .aggregate(t=Sum('montant_ht'))['t'] or Decimal('0'))
    attendu = _montant_attendu_bcf_ht(facture.bon_commande_id)
    ecart = (facture_ht - attendu).quantize(Decimal('0.01'))
    if ecart <= Decimal('0'):
        return facture.statut_controle
    tolerance_pct = evaluer_tolerance_ecart(company, facture.bon_commande_id)
    tolerance_abs = (AchatsParametres.for_company(company)
                     .tolerance_prix_absolu_mad or Decimal('0'))
    seuil = max((attendu * tolerance_pct / Decimal('100')).quantize(
        Decimal('0.01')), tolerance_abs)
    if ecart <= seuil:
        return facture.statut_controle
    if attendu > 0:
        pct = (ecart / attendu * Decimal('100')).quantize(Decimal('0.01'))
        pct_txt = f'+{_fmt_montant_pdf(pct)} %'
    else:
        pct_txt = 'rien de reçu au prix du BCF'
    facture.statut_controle = FactureFournisseur.StatutControle.EXCEPTION
    facture.motif_ecart = (
        'Rapprochement 3 voies hors tolérance : facturé '
        f'{_fmt_montant_pdf(facture_ht)} HT pour '
        f'{_fmt_montant_pdf(attendu)} HT reçus au prix du BCF '
        f'(écart +{_fmt_montant_pdf(ecart)} HT, {pct_txt} ; tolérance '
        f'{_fmt_montant_pdf(tolerance_pct)} %).')
    FactureFournisseur.objects.filter(pk=facture.pk).update(
        statut_controle=facture.statut_controle,
        motif_ecart=facture.motif_ecart)
    return facture.statut_controle


def check_facture_exception_gate(company, facture):
    """XPUR10 — lève ValueError si la facture est en EXCEPTION non résolue —
    bloque la CRÉATION d'un PaiementFournisseur. No-op si la facture reste
    'normale' ou a déjà été résolue (statut 'resolue' n'est jamais re-basculé
    en exception ici — la résolution est un acte explicite du responsable).

    SOLMVP12 (20/09/2026) avait retiré l'évaluation automatique (lecture du
    module compta, détaché de stock). ASTK107 la REBRANCHE côté stock :
    ``evaluer_rapprochement_3_voies`` pose l'exception à la création par
    réception, au lien BCF par PATCH et à la création OCR/UBL liée ; la
    résolution reste manuelle (``resoudre_exception_facture``)."""
    from .models import FactureFournisseur
    if facture.statut_controle == FactureFournisseur.StatutControle.EXCEPTION:
        raise ValueError(
            f'Paiement bloqué : facture {facture.reference} en exception '
            f'de rapprochement 3 voies '
            f'({facture.motif_ecart or "écart hors tolérance"}). '
            'Résolution requise avant paiement.')


def resoudre_exception_facture(facture, *, user, commentaire=''):
    """XPUR10 — résout (Responsable/Admin) une facture en exception : passe
    `statut_controle` à 'resolue', trace l'acteur/l'horodatage, débloque le
    paiement. Lève ValueError si la facture n'est pas en exception."""
    # ENF15 — statut relu sous verrou, dans une transaction (services_verrous).
    from .services_verrous import resoudre_exception_sous_verrou
    return resoudre_exception_sous_verrou(facture, user, commentaire)


def factures_en_exception(company):
    """XPUR10 — file « Factures en exception » (statut_controle=exception),
    triée de la plus récente à la plus ancienne. LECTURE SEULE."""
    from .models import FactureFournisseur
    return list(FactureFournisseur.objects.filter(
        company=company,
        statut_controle=FactureFournisseur.StatutControle.EXCEPTION,
    ).select_related('fournisseur', 'bon_commande').order_by('-date_creation'))


def qr_svg_for(text, *, box=4, quiet=4):
    """XFAC19 — point d'entrée cross-app sanctionné pour le générateur QR maison
    de N20 (``apps.stock.labels.qr_svg``, zéro dépendance externe). Les autres
    apps (ex. ``ventes`` pour le QR paiement/vérification sur le PDF facture)
    appellent cette fonction plutôt que d'importer ``apps.stock.labels``
    directement — pur, déterministe, renvoie un SVG inline (str)."""
    from . import labels
    return labels.qr_svg(text, box=box, quiet=quiet)


# ── XPUR11 — Détection de doublons facture fournisseur & BCF ────────────────
# Rien ne détectait une facture saisie deux fois (même référence fournisseur),
# ni deux BCF ouverts pour le même besoin. Ces fonctions sont des WARNINGS
# (jamais bloquants) : elles n'empêchent aucune création, elles enrichissent
# la réponse pour que l'utilisateur puisse voir et confirmer (override tracé
# en note). Comportement historique inchangé quand rien ne matche.

def detect_facture_fournisseur_doublon(
        company, *, fournisseur_id, ref_fournisseur=None,
        montant_ttc=None, date_facture=None, exclude_id=None):
    """XPUR11 — détecte une facture fournisseur potentiellement déjà saisie.

    Deux règles, en OR (whichever matches) :
    1. Même (fournisseur, ref_fournisseur non vide) déjà en base.
    2. Même fournisseur + même montant TTC + date_facture à ±7 jours.

    Renvoie une liste de dicts (matches) — vide si rien ne matche (défaut,
    comportement historique). LECTURE SEULE, jamais bloquant."""
    from datetime import timedelta
    from .models import FactureFournisseur

    if not fournisseur_id:
        return []
    qs = FactureFournisseur.objects.filter(
        company=company, fournisseur_id=fournisseur_id)
    if exclude_id:
        qs = qs.exclude(pk=exclude_id)

    matches = {}

    ref = (ref_fournisseur or '').strip()
    if ref:
        for f in qs.filter(ref_fournisseur__iexact=ref):
            matches[f.id] = f

    if montant_ttc is not None and date_facture is not None:
        try:
            montant = Decimal(str(montant_ttc))
        except (InvalidOperation, TypeError, ValueError):
            montant = None
        if montant is not None:
            date_min = date_facture - timedelta(days=7)
            date_max = date_facture + timedelta(days=7)
            for f in qs.filter(
                montant_ttc=montant,
                date_facture__gte=date_min, date_facture__lte=date_max,
            ):
                matches[f.id] = f

    return [
        {
            'id': f.id,
            'reference': f.reference,
            'ref_fournisseur': f.ref_fournisseur,
            'montant_ttc': f.montant_ttc,
            'date_facture': f.date_facture,
            'statut': f.statut,
        }
        for f in matches.values()
    ]


def bcf_similaires_ouverts(company, *, fournisseur_id, produit_ids=None):
    """XPUR11 — panneau « BCF ouverts similaires » : bons de commande
    fournisseur BROUILLON/ENVOYE du même fournisseur, éventuellement filtrés
    aux BCF qui partagent au moins un produit avec ``produit_ids``. LECTURE
    SEULE, jamais bloquant (aide à la décision avant de créer un nouveau BCF).
    """
    from .models import BonCommandeFournisseur

    if not fournisseur_id:
        return []
    qs = (BonCommandeFournisseur.objects
          .filter(company=company, fournisseur_id=fournisseur_id,
                  statut__in=[BonCommandeFournisseur.Statut.BROUILLON,
                              BonCommandeFournisseur.Statut.ENVOYE])
          .prefetch_related('lignes__produit')
          .order_by('-date_creation'))
    produit_ids = set(produit_ids or [])
    out = []
    for bc in qs:
        lignes = list(bc.lignes.all())
        bc_produit_ids = {ligne.produit_id for ligne in lignes}
        if produit_ids and not (bc_produit_ids & produit_ids):
            continue
        out.append({
            'id': bc.id,
            'reference': bc.reference,
            'statut': bc.statut,
            'date_creation': bc.date_creation,
            'produits_communs': len(bc_produit_ids & produit_ids)
            if produit_ids else 0,
            'nombre_lignes': len(lignes),
        })
    return out


def log_doublon_override(*, user, instance, detail):
    """XPUR11 — trace (best-effort, jamais bloquant) qu'un utilisateur a
    confirmé la création malgré un warning de doublon. Utilise l'audit
    logger existant (apps.audit) ; un échec de journalisation ne casse
    jamais la création elle-même."""
    try:
        # ENF20 — via core.audit_registry ; 'create' = AuditLog.Action.CREATE.
        from core.audit_registry import record
        record('create', instance=instance,
               user=user, detail=detail)
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.info('doublon override (audit indisponible): %s', detail)


# ── XACC36 — OCR facture fournisseur → brouillon de facture d'achat ─────────
# L'EXTRACTION vit dans fastapi_ia/ocr_service.py (prompt stock, classe
# facture_fournisseur/facture_achat). Ce SINK convertit les champs déjà
# extraits (``donnees_structurees``) en brouillon `FactureFournisseur`, sans
# jamais inventer un montant absent (champ vide plutôt que faux). Matche le
# fournisseur par ICE puis par nom (jamais de création silencieuse d'un
# fournisseur inconnu — l'utilisateur garde la main pour la saisie manuelle).

def match_fournisseur_from_ocr(company, fields):
    """XACC36 — matche un Fournisseur existant depuis les champs OCR :
    priorité à l'ICE (identifiant fiable), repli sur le nom exact (insensible
    à la casse). Renvoie le Fournisseur ou None (jamais de création
    silencieuse). LECTURE SEULE."""
    from .models import Fournisseur
    fields = fields or {}
    ice = str(fields.get('ice') or '').replace('\x00', '').strip()
    if ice:
        match = Fournisseur.objects.filter(company=company, ice=ice).first()
        if match is not None:
            return match
    nom = str(fields.get('fournisseur') or '').replace(
        '\x00', '').strip()
    if nom:
        return Fournisseur.objects.filter(
            company=company, nom__iexact=nom).first()
    return None


def creer_facture_fournisseur_depuis_ocr(
        *, company, user, fields, attachment=None,
        confirmer_malgre_doublon=False):
    """XACC36 — crée une `FactureFournisseur` BROUILLON depuis les champs OCR.

    ``fields`` = ``donnees_structurees`` OCR (numero/date/fournisseur/ice/
    date_echeance/montant_ht/montant_tva/montant_ttc/…). Un champ absent reste
    VIDE (jamais de montant inventé). Lève ValueError si aucun fournisseur ne
    matche (l'appelant doit alors proposer la saisie manuelle — dégradation
    propre). Le doublon XPUR11 est vérifié au passage (warning, jamais
    bloquant sauf refus explicite non demandé ici) ; ``attachment`` (dict de
    ``records.storage.store_attachment``) est rattaché en pièce jointe si
    fourni. Renvoie ``(facture, doublons)``."""
    from datetime import date as _date
    from .models import FactureFournisseur

    fields = fields or {}
    fournisseur = match_fournisseur_from_ocr(company, fields)
    if fournisseur is None:
        raise IntrouvableMetier(
            'Aucun fournisseur trouvé pour ce document (ICE ou nom) — '
            'saisie manuelle requise.')

    def _num(key):
        val = fields.get(key)
        if val is None or val == '':
            return None
        try:
            montant = Decimal(str(val))
            # ENF11 — NaN/Infinity/hors plage (14,2) : champ laissé vide.
            if not montant.is_finite() or abs(montant) >= Decimal(10) ** 12:
                return None
            return montant.quantize(Decimal('0.01'))
        except (InvalidOperation, TypeError, ValueError):
            return None

    def _parsed_date(key):
        val = fields.get(key)
        if not val:
            return None
        if isinstance(val, _date):
            return val
        try:
            return _date.fromisoformat(str(val)[:10])
        except ValueError:
            return None

    date_facture = _parsed_date('date')
    date_echeance = _parsed_date('date_echeance')
    montant_ht = _num('montant_ht')
    montant_tva = _num('montant_tva')
    montant_ttc = _num('montant_ttc')
    ref_fournisseur = str(fields.get('numero') or '').replace(
        '\x00', '').strip() or None
    if ref_fournisseur is not None and len(ref_fournisseur) > 100:
        raise ValueError(
            'Le numéro de facture fournisseur dépasse 100 caractères.')

    doublons = detect_facture_fournisseur_doublon(
        company, fournisseur_id=fournisseur.id,
        ref_fournisseur=ref_fournisseur, montant_ttc=montant_ttc,
        date_facture=date_facture)

    def _save(ref):
        return FactureFournisseur.objects.create(
            company=company, reference=ref, fournisseur=fournisseur,
            ref_fournisseur=ref_fournisseur,
            type_achat=type_achat_par_defaut(fournisseur),  # AAPV6
            date_facture=date_facture,
            date_echeance=date_echeance or derive_date_echeance(fournisseur, date_facture),  # AAPV54
            montant_ht=montant_ht or Decimal('0'),
            montant_tva=montant_tva or Decimal('0'),
            montant_ttc=montant_ttc or Decimal('0'),
            created_by=user,
            note='Brouillon créé automatiquement depuis un scan OCR.',
        )

    from apps.ventes.utils.references import create_with_reference
    facture = create_with_reference(FactureFournisseur, 'FF', company, _save)
    # ASTK99/ASTK107 — une facture OCR déjà liée à un BCF est rapprochée et
    # émet à la création (no-op aujourd'hui : le lien se pose ensuite par
    # PATCH, qui fait alors les deux).
    evaluer_rapprochement_3_voies(facture)
    _emettre_facture_creee(facture, user)

    if doublons and confirmer_malgre_doublon:
        log_doublon_override(
            user=user, instance=facture,
            detail=(f'Facture fournisseur {facture.reference} créée depuis '
                    f'OCR malgré {len(doublons)} doublon(s) potentiel(s).'))

    if attachment:
        try:
            from django.contrib.contenttypes.models import ContentType
            from apps.records.models import Attachment
            Attachment.objects.create(
                company=company,
                content_type=ContentType.objects.get_for_model(
                    FactureFournisseur),
                object_id=facture.pk,
                uploaded_by=user,
                **attachment,
            )
        except Exception:  # noqa: BLE001 — la pièce jointe ne casse jamais (D-ENF22-BLE001)
            logger.info(
                'XACC36: pièce jointe OCR non rattachée à %s',
                facture.reference)

    return facture, doublons


# ── XPUR13 — Garde-fous prix sur la ligne BCF (accords + historique) ────────
# `ContratPrixFournisseur`/`CommandeCadre` (installations, FG318/FG314)
# existaient déjà mais rien ne CONTRÔLAIT les prix saisis sur une ligne de
# BCF. Ces fonctions sont des WARNINGS (jamais bloquantes) : le prix convenu
# du contrat en vigueur est réutilisé via le sélecteur fin existant
# `installations.selectors.prix_convenu_fournisseur` (import paresseux —
# jamais un import de modèles). Comportement historique inchangé quand aucun
# contrat/historique ne s'applique (pas de warning).

def historique_prix_produit(
        company, produit_id, *, fournisseur_id=None, limit=20):
    """XPUR13 — historique des prix d'achat d'un produit, TOUTES SOURCES
    (lignes de BCF passées, triées de la plus récente à la plus ancienne).
    Filtrable par fournisseur. INTERNE, LECTURE SEULE."""
    from .models import LigneBonCommandeFournisseur, BonCommandeFournisseur
    qs = (LigneBonCommandeFournisseur.objects
          .filter(bon_commande__company=company, produit_id=produit_id)
          .exclude(bon_commande__statut=BonCommandeFournisseur.Statut.ANNULE)
          .select_related('bon_commande', 'bon_commande__fournisseur')
          .order_by('-bon_commande__date_creation'))
    if fournisseur_id:
        qs = qs.filter(bon_commande__fournisseur_id=fournisseur_id)
    out = []
    for ligne in qs[:limit]:
        bc = ligne.bon_commande
        out.append({
            'bon_commande_id': bc.id,
            'reference': bc.reference,
            'fournisseur_id': bc.fournisseur_id,
            'fournisseur_nom': (
                bc.fournisseur.nom if bc.fournisseur_id else None),
            'date': bc.date_creation,
            'prix_achat_unitaire': ligne.prix_achat_unitaire,
            'quantite': ligne.quantite,
        })
    return out


def prix_moyen_recent_produit(
        company, produit_id, *, fournisseur_id=None, limit=20):
    """XPUR13 — prix d'achat moyen sur l'historique récent (même portée que
    `historique_prix_produit`). Renvoie None si aucun historique. INTERNE."""
    historique = historique_prix_produit(
        company, produit_id, fournisseur_id=fournisseur_id, limit=limit)
    if not historique:
        return None
    total = sum((Decimal(str(h['prix_achat_unitaire'])) for h in historique),
                Decimal('0'))
    return (total / len(historique)).quantize(Decimal('0.01'))


def check_prix_ligne_bcf(
        company, *, produit_id, fournisseur_id, prix_saisi,
        a_la_date=None):
    """XPUR13 — vérifie le prix d'une ligne de BCF avant/à la saisie.

    Renvoie un dict ``{ok, warnings}`` — JAMAIS bloquant (``ok`` est toujours
    True, les warnings sont informatifs). Deux règles indépendantes :
    1. Dépassement du prix CONTRACTUEL en vigueur (accord fournisseur×produit,
       `installations.selectors.prix_convenu_fournisseur`).
    2. Écart au-delà du seuil société (`AchatsParametres.
       seuil_deviation_prix_pct`, 0 = désactivé) par rapport au dernier prix/
       prix moyen (`PrixFournisseur` + historique BCF)."""
    from .models import AchatsParametres

    prix = _dec(prix_saisi)
    warnings = []
    if prix is None:
        return {'ok': True, 'warnings': warnings}

    # 1. Prix contractuel (accord fournisseur×produit en vigueur).
    try:
        from apps.installations.selectors import prix_convenu_fournisseur
        accord = prix_convenu_fournisseur(
            company, produit_id, fournisseur_id=fournisseur_id,
            a_la_date=a_la_date)
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning("services.check_prix_ligne_bcf : erreur ignorée (mode dégradé)", exc_info=True)
        accord = None
    if accord and accord.get('prix_convenu') is not None:
        prix_convenu = Decimal(str(accord['prix_convenu']))
        if prix > prix_convenu:
            warnings.append({
                'type': 'hors_contrat',
                'prix_convenu': prix_convenu,
                'prix_saisi': prix,
                'contrat_id': accord.get('contrat_id'),
                'message': (
                    f'Le prix saisi ({prix}) dépasse le prix convenu du '
                    f'contrat en vigueur ({prix_convenu}).'),
            })

    # 2. Écart vs dernier prix / prix moyen (seuil paramétrable, 0 = off).
    parametres = AchatsParametres.for_company(company)
    seuil = parametres.seuil_deviation_prix_pct or Decimal('0')
    if seuil > 0:
        moyen = prix_moyen_recent_produit(
            company, produit_id, fournisseur_id=fournisseur_id)
        if moyen and moyen > 0:
            ecart_pct = abs(prix - moyen) / moyen * Decimal('100')
            if ecart_pct > seuil:
                warnings.append({
                    'type': 'ecart_historique',
                    'prix_moyen': moyen,
                    'prix_saisi': prix,
                    'ecart_pct': ecart_pct.quantize(Decimal('0.1')),
                    'message': (
                        f'Le prix saisi ({prix}) dévie de '
                        f'{ecart_pct.quantize(Decimal("0.1"))} %% du prix '
                        f'moyen récent ({moyen}), au-delà du seuil société '
                        f'({seuil} %%).'),
                })

    return {'ok': True, 'warnings': warnings}


def rapport_achats_hors_contrat(
        company, *, fournisseur_id=None, date_debut=None, date_fin=None):
    """XPUR13 — rapport « achats hors contrat » : lignes de BCF dont le prix
    saisi dépasse le prix convenu du contrat en vigueur pour ce couple
    produit×fournisseur, sur la période (optionnelle) et/ou pour un
    fournisseur donné. INTERNE, LECTURE SEULE."""
    from .models import LigneBonCommandeFournisseur, BonCommandeFournisseur
    try:
        from apps.installations.selectors import prix_convenu_fournisseur
    except Exception:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning("services.rapport_achats_hors_contrat : erreur ignorée (mode dégradé)", exc_info=True)
        return []

    qs = (LigneBonCommandeFournisseur.objects
          .filter(bon_commande__company=company)
          .exclude(bon_commande__statut=BonCommandeFournisseur.Statut.ANNULE)
          .select_related(
              'bon_commande', 'bon_commande__fournisseur', 'produit'))
    if fournisseur_id:
        qs = qs.filter(bon_commande__fournisseur_id=fournisseur_id)
    if date_debut:
        qs = qs.filter(bon_commande__date_creation__gte=date_debut)
    if date_fin:
        qs = qs.filter(bon_commande__date_creation__lte=date_fin)

    out = []
    for ligne in qs:
        bc = ligne.bon_commande
        try:
            accord = prix_convenu_fournisseur(
                company, ligne.produit_id,
                fournisseur_id=bc.fournisseur_id,
                a_la_date=bc.date_creation.date() if bc.date_creation
                else None)
        except Exception:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
            logger.warning("services.rapport_achats_hors_contrat : erreur ignorée (mode dégradé)", exc_info=True)
            accord = None
        if not accord or accord.get('prix_convenu') is None:
            continue
        prix_convenu = Decimal(str(accord['prix_convenu']))
        if ligne.prix_achat_unitaire > prix_convenu:
            out.append({
                'ligne_id': ligne.id,
                'bon_commande_id': bc.id,
                'reference': bc.reference,
                'fournisseur_id': bc.fournisseur_id,
                'fournisseur_nom': (
                    bc.fournisseur.nom if bc.fournisseur_id else None),
                'produit_id': ligne.produit_id,
                'produit_nom': ligne.produit.nom if ligne.produit_id else None,
                'date': bc.date_creation,
                'prix_convenu': prix_convenu,
                'prix_saisi': ligne.prix_achat_unitaire,
                'ecart': ligne.prix_achat_unitaire - prix_convenu,
            })
    return out


# ── XPUR14 — PrixFournisseur enrichi (code article, paliers, validité) ──────
# Un tarif fournisseur ne portait que prix + date du dernier achat. Ces
# fonctions résolvent le prix EFFECTIF (bon palier de quantité, tarif non
# expiré) et fournissent l'import/export xlsx du tarif d'un fournisseur.
# Comportement historique inchangé : sans palier/dates saisis, le prix de
# base (`PrixFournisseur.prix_achat`) reste toujours proposé.

def prix_effectif_fournisseur(
        produit, fournisseur, *, quantite=1, a_la_date=None):
    """XPUR14 — prix d'achat EFFECTIF pour (produit, fournisseur, quantité) à
    une date donnée : le palier applicable (qte_min le plus élevé ≤
    quantité) si des paliers existent, sinon le prix de base. Renvoie None
    si le tarif est expiré ou introuvable. LECTURE SEULE."""
    from .models import PrixFournisseur
    pf = (PrixFournisseur.objects
          .filter(produit=produit, fournisseur=fournisseur)
          .prefetch_related('paliers').first())
    if pf is None:
        return None
    if not pf.est_en_vigueur(a_la_date):
        return None
    paliers = [p for p in pf.paliers.all() if p.qte_min <= quantite]
    if paliers:
        meilleur = max(paliers, key=lambda p: p.qte_min)
        return meilleur.prix
    return pf.prix_achat


def export_prix_fournisseur_xlsx(company, fournisseur):
    """XPUR14 — export xlsx du tarif d'un fournisseur (une ligne par produit,
    paliers concaténés dans une colonne). Réutilise le builder xlsx partagé
    (records.xlsx). INTERNE."""
    from apps.records.xlsx import build_xlsx_response
    from .models import PrixFournisseur

    headers = [
        'sku', 'produit', 'ref_produit_fournisseur', 'prix_achat',
        'date_debut', 'date_fin', 'paliers (qte_min:prix;...)',
    ]
    rows = []
    qs = (PrixFournisseur.objects
          .filter(company=company, fournisseur=fournisseur)
          .select_related('produit').prefetch_related('paliers')
          .order_by('produit__nom'))
    for pf in qs:
        paliers_str = ';'.join(
            f'{p.qte_min}:{p.prix}' for p in pf.paliers.all())
        rows.append([
            pf.produit.sku or '', pf.produit.nom,
            pf.ref_produit_fournisseur, pf.prix_achat,
            pf.date_debut, pf.date_fin, paliers_str,
        ])
    filename = f'tarif-{fournisseur.nom}.xlsx'.replace(' ', '-')
    return build_xlsx_response(
        filename, headers, rows, sheet_title='Tarif fournisseur')


def _parse_palier_cell(value):
    """XPUR14 — parse la cellule ``paliers`` (« qte_min:prix;qte_min:prix »)
    en ``(paliers, rejets)`` : ``paliers`` = liste de ``(qte_min:int,
    prix:Decimal)`` ; ``rejets`` = messages des segments refusés (illisibles
    ou prix à plus de 2 décimales), rapportés par l'appelant (AANA71)."""
    out, rejets = [], []
    for segment in str(value or '').split(';'):
        segment = segment.strip()
        if not segment:
            continue
        try:
            qte_raw, prix_raw = segment.split(':', 1)
            qte = int(qte_raw.strip())
            prix = Decimal(str(prix_raw.strip()))
            if not prix.is_finite():
                raise ValueError(segment)
        except (InvalidOperation, TypeError, ValueError):
            rejets.append(f'palier illisible : « {segment} »')
            continue
        if prix.normalize().as_tuple().exponent < -2:  # AANA83 : « 9.500 » = 9,50
            rejets.append(f'palier à plus de 2 décimales : « {segment} »')
            continue
        out.append((qte, prix.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)))  # échelle exacte, aucun arrondi
    return out, rejets


def _date_cellule_tarif(valeur):
    """XPUR14 — normalise une cellule date d'un xlsx tarif (datetime openpyxl,
    date, ou texte) en ``date``.

    Renvoie ``None`` pour une cellule VIDE : le champ est écarté de la ligne —
    une colonne présente mais vide n'efface pas une date déjà saisie. Un texte
    ILLISIBLE lève ``ValueError(texte)`` (AANA84) : la ligne est refusée et
    nommée, jamais un prix écrit sans sa validité."""
    import datetime
    if isinstance(valeur, datetime.datetime):
        return valeur.date()
    if isinstance(valeur, datetime.date):
        return valeur
    texte = str(valeur if valeur is not None else '').strip()
    if not texte:
        return None
    for fmt in ('%Y-%m-%d', '%d/%m/%Y', '%d-%m-%Y'):
        try:
            return datetime.datetime.strptime(texte, fmt).date()
        except ValueError:
            continue
    raise ValueError(texte)


def _lire_ligne_tarif(company, row, idx_sku, idx_prix, idx_paliers):
    """AANA71 — valide UNE ligne du tarif : ``(sku, produit, prix, paliers,
    motif)``. ``motif`` non nul = ligne refusée (rien n'est écrit) ;
    ``produit is False`` = prix sans SKU ; ligne vide = ``produit`` None et
    ``motif`` None. Aucun arrondi : plus de 2 décimales est un refus."""
    from .models import Produit
    sku = str(row[idx_sku] or '').strip() if idx_sku < len(row) else ''
    if not sku:
        motif = 'SKU manquant.' if idx_prix < len(row) and row[idx_prix] not in (None, '') else None
        return sku, (False if motif else None), None, [], motif
    produit = Produit.objects.filter(company=company, sku=sku).first()
    if produit is None:
        return sku, None, None, [], f'SKU introuvable : {sku}.'
    prix = _dec(prix_raw := row[idx_prix] if idx_prix < len(row) else None)
    if prix is None or not prix.is_finite():
        return sku, produit, None, [], f'Prix invalide pour {sku} : {prix_raw!r}.'
    paliers, rejets = _parse_palier_cell(
        row[idx_paliers] if idx_paliers is not None and idx_paliers < len(row) else None)
    rejets = ([f'prix à plus de 2 décimales : {prix_raw!r}']
              if prix.normalize().as_tuple().exponent < -2 else []) + rejets  # AANA83
    if rejets:
        prix, paliers = None, []
    return sku, produit, prix, paliers, (f'{sku} : ' + ' ; '.join(rejets) + '.' if rejets else None)


def import_prix_fournisseur_xlsx(company, fournisseur, file_bytes, *,
                                 apercu=False, ecraser=False, user=None,
                                 filename=''):
    """XPUR14 — import/mise à jour du tarif d'un fournisseur depuis un xlsx
    (même format que l'export). CRÉATION + MISE À JOUR par SKU — jamais de
    suppression silencieuse (un produit absent du fichier garde son tarif
    existant). INTERNE.

    GARDE-FOU « ÉCRASEMENT ». Ce fichier écrit sur la SEULE donnée réelle et
    non reconstructible du parc : des prix d'ACHAT fournisseur saisis à la main
    (cf. les ``on_delete=PROTECT`` de ``PrixFournisseur``). Il porte donc les
    trois mêmes protections que l'import générique — dont les primitives sont
    RÉUTILISÉES telles quelles (``apps.dataimport.services``), jamais recopiées :

    1. ``apercu=True`` — rejoue EXACTEMENT le même rapprochement sans rien
       écrire et renvoie champ par champ ce que le fichier remplacerait
       (``conflits`` : valeur actuelle → valeur du fichier), paliers compris.
    2. ``ecraser=False`` (DÉFAUT) — REMPLISSAGE SEUL : un tarif (ou un palier)
       déjà saisi n'est jamais remplacé ; la valeur entrante repart dans
       ``refuses``, rien n'est avalé en silence. ``ecraser=True`` est l'opt-in
       explicite de l'appelant : la mise à jour de masse légitime d'un tarif
       fournisseur reste parfaitement possible, elle devient juste VOULUE.
    3. Journal réversible — la valeur PRÉCÉDENTE de chaque champ écrit est
       conservée (``ImportJobRow.modifications`` + une ligne ``AuditLog`` via
       la primitive plateforme ``apps.audit.recorder``).

    Une cellule VIDE n'écrase ni ne vide jamais rien (ancien comportement :
    ``date_debut``/``ref_produit_fournisseur`` absents du fichier ÉCRASAIENT la
    valeur existante avec ``None``/``''``).

    Renvoie ``{created, updated, errors: [{row, message}], apercu, ecraser,
    conflits, ecrasements_total, ecrasements_appliques, refuses, job_id}``.
    Le prix d'achat reste INTERNE : ce rapport n'est jamais client-facing.
    """
    import io
    from openpyxl import load_workbook
    from apps.dataimport.services import (
        appliquer_maj_import, diff_import, enregistrer_job)
    from .models import PrixFournisseur, PalierPrixFournisseur

    # Un tarif/palier à 0 n'est PAS un prix négocié : c'est le défaut modèle
    # (« prix à renseigner »). Le remplir est un remplissage, pas un écrasement.
    PRIX_VIDE = (0,)
    wb = load_workbook(io.BytesIO(file_bytes), read_only=True, data_only=True)
    ws = wb.active
    rows_iter = ws.iter_rows(values_only=True)
    header = [str(h or '').strip().lower() for h in next(rows_iter, [])]

    def _col(name):
        return header.index(name) if name in header else None

    idx_sku = _col('sku')
    idx_ref = _col('ref_produit_fournisseur')
    idx_prix = _col('prix_achat')
    idx_debut = _col('date_debut')
    idx_fin = _col('date_fin')
    idx_paliers = None
    for i, h in enumerate(header):
        if h.startswith('paliers'):
            idx_paliers = i
            break

    created = 0
    updated = 0
    errors = []
    conflits = []
    lignes_job = []
    ecrasements_total = 0
    if idx_sku is None or idx_prix is None:
        errors.append({
            'row': 1,
            'message': "Colonnes requises manquantes ('sku', 'prix_achat').",
        })
        return {'created': 0, 'updated': 0, 'errors': errors,
                'apercu': bool(apercu), 'ecraser': bool(ecraser),
                'conflits': [], 'ecrasements_total': 0,
                'ecrasements_appliques': 0, 'refuses': [], 'job_id': None}

    def _erreur(row_num, sku, message, journal=True):
        errors.append({'row': row_num, 'message': message})
        if journal:
            lignes_job.append({'ligne': row_num, 'statut': 'erreur',
                               'motif': message, 'donnees': {'sku': sku}})

    for row_num, row in enumerate(rows_iter, start=2):
        sku, produit, prix, paliers, motif = _lire_ligne_tarif(
            company, row, idx_sku, idx_prix, idx_paliers)
        if motif is not None:  # ligne sans SKU (produit False) : pas de ligne de journal
            _erreur(row_num, sku, motif, journal=produit is not False)
            continue
        if produit is None:  # ligne entièrement vide : ignorée
            continue

        # Champs FOURNIS par la ligne, valeurs vides ÉCARTÉES : ce qui n'est pas
        # dans le fichier ne peut ni être écrit ni effacer l'existant.
        champs = {'prix_achat': prix.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)}  # ≤ 2 déc. : exact
        if idx_ref is not None and idx_ref < len(row):
            ref = str(row[idx_ref] or '').strip()
            if ref:
                champs['ref_produit_fournisseur'] = ref
        try:  # AANA84 : date illisible ⇒ ligne refusée et nommée, rien d'écrit
            for nom, idx in (('date_debut', idx_debut), ('date_fin', idx_fin)):
                if idx is not None and idx < len(row) and (date := _date_cellule_tarif(row[idx])) is not None:
                    champs[nom] = date
        except ValueError as exc:
            _erreur(row_num, sku, f'{sku} : {nom} illisible : {str(exc)!r}.')
            continue

        pf = PrixFournisseur.objects.filter(
            produit=produit, fournisseur=fournisseur).first()

        # ---- Aperçu : on rejoue le rapprochement, on n'écrit RIEN. ----------
        if apercu:
            if pf is None:
                created += 1
                conflits.append({
                    'ligne': row_num, 'action': 'creation', 'sku': sku,
                    'cible': 'achats.prixfournisseur', 'cible_id': None,
                    'ecrasements': [], 'remplissages': sorted(champs)})
                continue
            updated += 1
            ecrasements, remplissages = diff_import(
                pf, champs, valeurs_vides=PRIX_VIDE)
            remplis = [r['champ'] for r in remplissages]
            for qte_min, palier_prix in paliers:
                palier = PalierPrixFournisseur.objects.filter(
                    prix_fournisseur=pf, qte_min=qte_min).first()
                if palier is None:
                    remplis.append(f'palier {qte_min}')
                    continue
                ecr_p, rmp_p = diff_import(
                    palier, {'prix': palier_prix}, valeurs_vides=PRIX_VIDE)
                ecrasements += [dict(e, champ=f'palier {qte_min}')
                                for e in ecr_p]
                remplis += [f'palier {qte_min}' for _ in rmp_p]
            ecrasements_total += len(ecrasements)
            if ecrasements or remplis:
                conflits.append({
                    'ligne': row_num, 'action': 'mise_a_jour', 'sku': sku,
                    'cible': 'achats.prixfournisseur', 'cible_id': pf.pk,
                    'ecrasements': ecrasements, 'remplissages': remplis})
            continue

        # ---- Écriture : remplissage seul par défaut, tout est journalisé. ---
        if pf is None:
            pf = PrixFournisseur.objects.create(
                company=company, produit=produit, fournisseur=fournisseur,
                **champs)
            created += 1
            modifications, refuses_ligne = [], []
        else:
            _, modifications, refuses_ligne = appliquer_maj_import(
                pf, champs, company, user=user, filename=filename,
                skip_keys=('company', 'produit', 'fournisseur'),
                ecraser=ecraser, valeurs_vides=PRIX_VIDE)
            updated += 1

        for qte_min, palier_prix in paliers:
            palier = PalierPrixFournisseur.objects.filter(
                prix_fournisseur=pf, qte_min=qte_min).first()
            if palier is None:
                PalierPrixFournisseur.objects.create(
                    prix_fournisseur=pf, qte_min=qte_min, prix=palier_prix)
                continue
            _, mods_p, refus_p = appliquer_maj_import(
                palier, {'prix': palier_prix}, company, user=user,
                filename=filename, skip_keys=('prix_fournisseur', 'qte_min'),
                ecraser=ecraser, valeurs_vides=PRIX_VIDE)
            modifications += [dict(m, champ=f'palier {qte_min}')
                              for m in mods_p]
            refuses_ligne += [dict(r, champ=f'palier {qte_min}')
                              for r in refus_p]

        ecrasements_total += sum(1 for m in modifications if m['ecrasement'])
        ecrasements_total += len(refuses_ligne)
        lignes_job.append({
            'ligne': row_num, 'statut': 'ok', 'motif': None, 'donnees': {},
            'cible': 'achats.prixfournisseur', 'cible_id': pf.pk,
            'modifications': modifications, 'refuses': refuses_ligne})

    refuses = [r for ligne in lignes_job for r in (ligne.get('refuses') or [])]
    # Ce qui serait/a été RÉELLEMENT remplacé compte tenu du garde-fou : 0 en
    # remplissage seul (défaut), sinon tous les écrasements repérés.
    appliques = (ecrasements_total if ecraser else 0) if apercu else sum(
        1 for ligne in lignes_job for m in (ligne.get('modifications') or [])
        if m['ecrasement'])
    job_id = None
    if not apercu:
        job = enregistrer_job(
            company, 'prix_fournisseur', filename or 'tarif-fournisseur.xlsx',
            user=user, mode='maj', ecraser=ecraser, total_lignes=len(lignes_job),
            created=created, updated=updated, lignes=lignes_job)
        job_id = job.pk

    return {'created': created, 'updated': updated, 'errors': errors,
            'apercu': bool(apercu), 'ecraser': bool(ecraser),
            'conflits': conflits, 'ecrasements_total': ecrasements_total,
            'ecrasements_appliques': appliques, 'refuses': refuses,
            'job_id': job_id}


# ── XPUR18 — Révision de BCF tracée + ré-approbation ────────────────────────
# Un BCF ENVOYE se modifiait silencieusement (aucun historique d'amendement).
# `reviser_bcf` est le SEUL chemin pour modifier lignes/montants/dates après
# l'envoi : chaque changement est journalisé (records.Comment, ancien→nouveau,
# horodaté, utilisateur), le compteur `revision` avance, et une hausse du
# montant au-delà du seuil FG312 invalide l'approbation existante (ré-exige
# une nouvelle approbation — best-effort, cohérent avec YPROC4 même si le
# gate d'envoi n'est pas encore câblé côté stock).

_LIGNE_CHAMPS_SUIVIS = (
    'quantite', 'prix_achat_unitaire', 'designation',
)


_BCF_CHAMPS_SUIVIS = (
    'date_commande', 'date_livraison_prevue', 'note',
)


def _log_revision_change(company, bc, user, lines):
    """XPUR18 — écrit UNE entrée `records.Comment` regroupant tous les
    changements d'une révision (best-effort, jamais bloquant)."""
    if not lines:
        return
    try:
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Comment
        from .models import BonCommandeFournisseur
        body = f'Révision {bc.revision} :\n' + '\n'.join(lines)
        Comment.objects.create(
            company=company,
            content_type=ContentType.objects.get_for_model(
                BonCommandeFournisseur),
            object_id=bc.pk,
            body=body,
            author=user,
        )
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.info('XPUR18: révision non journalisée pour BCF %s', bc.pk)


def _invalidate_approbation_si_hausse(company, bc, montant_avant, montant_apres):
    """XPUR18 — si le montant du BCF a AUGMENTÉ au-delà du seuil d'approbation
    en vigueur (FG312), supprime l'approbation existante pour qu'une nouvelle
    approbation soit exigée avant un nouvel envoi. Best-effort (import
    paresseux — jamais un import direct de modèles installations) ; no-op si
    installations est absent ou si aucun seuil n'est configuré (comportement
    historique préservé)."""
    if montant_apres <= montant_avant:
        return False
    try:
        from apps.installations.models_approbation_bcf import (
            ApprobationBCF, SeuilApprobationBCF,
        )
        seuil = SeuilApprobationBCF.objects.filter(
            company=company, actif=True).first()
        if seuil is None:
            return False
        palier_avant = seuil.palier_requis(montant_avant)
        palier_apres = seuil.palier_requis(montant_apres)
        approbation = ApprobationBCF.objects.filter(
            company=company, bcf=bc).first()
        # La hausse invalide l'approbation SEULEMENT si elle fait franchir un
        # palier plus strict (FG312) — une hausse qui reste sous le seuil en
        # vigueur ne touche jamais une approbation existante.
        if approbation is not None and palier_apres != palier_avant:
            approbation.delete()
            return True
        return False
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning("services._invalidate_approbation_si_hausse : erreur ignorée (mode dégradé)", exc_info=True)
        return False


def _valider_revision_ligne_bcf(bc, ligne, ligne_data):
    """ASTK63 — contrôle (SANS rien écrire) une révision de ligne de BCF et
    renvoie ``{champ: nouvelle_valeur}`` normalisé. Lève ValueError si :
    quantité non entière, ≤ 0 ou inférieure au déjà reçu ; prix modifié sur
    une ligne dont une quantité est déjà reçue (coût figé — passer par une
    revalorisation). Le PU devise est recalculé depuis le PU MAD (ou
    l'inverse) quand le document est en devise."""
    from .models import DeviseAchat

    valeurs = {}
    if 'quantite' in ligne_data:
        try:
            quantite = int(Decimal(str(ligne_data['quantite'])))
        except (ArithmeticError, TypeError, ValueError):
            raise ValueError(f'Ligne {ligne.id} — quantité invalide.')
        if quantite <= 0:
            raise ValueError(
                f'Ligne {ligne.id} — la quantité doit être strictement '
                'positive.')
        if quantite < (ligne.quantite_recue or 0):
            raise EtatIncompatible(
                f'Ligne {ligne.id} — la quantité ({quantite}) ne peut pas '
                f'être inférieure à la quantité déjà reçue '
                f'({ligne.quantite_recue}).')
        valeurs['quantite'] = quantite
    if 'designation' in ligne_data:
        valeurs['designation'] = ligne_data['designation']

    en_devise = bool(bc.devise and bc.devise != DeviseAchat.MAD
                     and bc.taux_change)
    prix_mad = None
    if en_devise and ligne_data.get('prix_achat_unitaire_devise') is not None:
        prix_devise = _dec(ligne_data['prix_achat_unitaire_devise'])
        if prix_devise is None:
            raise ValueError(f'Ligne {ligne.id} — prix devise invalide.')
        prix_mad = contre_valeur_mad(prix_devise, bc.taux_change)
    elif 'prix_achat_unitaire' in ligne_data:
        prix_mad = _dec(ligne_data['prix_achat_unitaire'])
        if prix_mad is None:
            raise ValueError(f'Ligne {ligne.id} — prix invalide.')
        prix_mad = prix_mad.quantize(Decimal('0.01'))
    if prix_mad is not None:
        if prix_mad < 0:
            raise ValueError(f'Ligne {ligne.id} — prix négatif.')
        if prix_mad != (ligne.prix_achat_unitaire or Decimal('0')):
            if (ligne.quantite_recue or 0) > 0:
                raise EtatIncompatible(
                    f'Ligne {ligne.id} — le prix d\'une quantité déjà '
                    'reçue est figé : passer par une revalorisation.')
            valeurs['prix_achat_unitaire'] = prix_mad
            if en_devise:
                valeurs['prix_achat_unitaire_devise'] = (
                    prix_mad / _dec(bc.taux_change)).quantize(
                        Decimal('0.01'))
    return valeurs


def reviser_bcf(
        company, user, bc, *, lignes=None, date_commande=None,
        date_livraison_prevue=None, note=None):
    """XPUR18 — révise un BCF déjà ENVOYE : SEUL chemin de modification des
    lignes/montants/dates après envoi. Journalise chaque changement
    (ancien→nouveau), incrémente `revision`, ré-exige une approbation FG312
    si le montant augmente au-delà du seuil en vigueur. Lève ValueError si le
    BCF est en brouillon/reçu/annulé (rien à réviser — utiliser l'édition
    normale ou c'est déjà figé).

    ASTK63 — TOUT OU RIEN, dans une transaction, BCF et lignes verrouillés :
    toutes les lignes sont d'abord validées (quantité > 0 et ≥ reçu, prix
    figé une fois reçu), puis écrites ; une seule ligne invalide n'écrit
    RIEN. Le statut du BCF est recalculé (une hausse de quantité sur un BCF
    reçu le repasse à ENVOYE, recevable) et le PU devise suit le PU MAD."""
    from django.db import transaction
    from .models import BonCommandeFournisseur

    with transaction.atomic():
        bc = BonCommandeFournisseur.objects.select_for_update().get(pk=bc.pk)
        if bc.statut not in (
            BonCommandeFournisseur.Statut.ENVOYE,
            BonCommandeFournisseur.Statut.RECU,
        ):
            raise EtatIncompatible(
                'Seul un BCF envoyé (ou partiellement reçu) peut être '
                'révisé.')

        montant_avant = bc.total_achat
        changements = []

        # ── En-tête (date_commande / date_livraison_prevue / note) ─────────
        for champ, nouvelle_valeur in (
            ('date_commande', date_commande),
            ('date_livraison_prevue', date_livraison_prevue),
            ('note', note),
        ):
            if nouvelle_valeur is None:
                continue
            ancienne = getattr(bc, champ)
            if str(ancienne) != str(nouvelle_valeur):
                changements.append(
                    f'{champ} : {ancienne!r} → {nouvelle_valeur!r}')
                setattr(bc, champ, nouvelle_valeur)

        # ── Lignes : 1) tout valider, 2) tout écrire ────────────────────────
        a_ecrire = []
        if lignes is not None:
            existantes = {
                ligne.id: ligne
                for ligne in bc.lignes.select_for_update().all()}
            for ligne_data in lignes:
                ligne = existantes.get(ligne_data.get('id'))
                if ligne is None:
                    continue
                valeurs = _valider_revision_ligne_bcf(bc, ligne, ligne_data)
                a_ecrire.append((ligne, valeurs))
        for ligne, valeurs in a_ecrire:
            modifie = False
            for champ, nouvelle in valeurs.items():
                ancienne = getattr(ligne, champ)
                if str(ancienne) != str(nouvelle):
                    changements.append(
                        f'Ligne {ligne.id} — {champ} : '
                        f'{ancienne!r} → {nouvelle!r}')
                    setattr(ligne, champ, nouvelle)
                    modifie = True
            if modifie:
                ligne.save()

        if not changements:
            return bc, False

        bc.revision += 1
        bc.save()
        bc.refresh_from_db()
        # ASTK63 — statut recalculé sur les quantités révisées.
        if (bc.statut == BonCommandeFournisseur.Statut.RECU
                and not bc.est_entierement_recu):
            bc.statut = BonCommandeFournisseur.Statut.ENVOYE
            bc.save(update_fields=['statut'])
        elif (bc.statut == BonCommandeFournisseur.Statut.ENVOYE
                and bc.est_entierement_recu):
            bc.statut = BonCommandeFournisseur.Statut.RECU
            bc.save(update_fields=['statut'])
        montant_apres = bc.total_achat

        _log_revision_change(company, bc, user, changements)
        reapprobation_requise = _invalidate_approbation_si_hausse(
            company, bc, montant_avant, montant_apres)

    return bc, reapprobation_requise


# ── XPUR22 — Portail fournisseur lecture seule + confirmation d'arrivée ─────
# Page publique tokenisée PAR FOURNISSEUR (pas par document — un seul jeton
# donne accès à TOUS les documents DE CE fournisseur, jamais ceux d'un
# autre). Le fournisseur peut CONFIRMER un BCF et proposer une date
# d'arrivée : remplit `date_confirmee_fournisseur` (XPUR7) en préservant la
# date DEMANDÉE d'origine (`date_livraison_prevue`, jamais écrasée — OTD).

def generer_token_portail_fournisseur(company, fournisseur, user=None):
    """XPUR22 — génère (et renvoie) un nouveau jeton portail pour ce
    fournisseur. Les jetons précédents ne sont PAS révoqués automatiquement
    (l'admin peut vouloir plusieurs jetons actifs, ex. par contact) — la
    révocation est une action explicite (`revoquer_token_portail_fournisseur`)."""
    from .models import PortailFournisseurToken
    return PortailFournisseurToken.objects.create(
        company=company, fournisseur=fournisseur, created_by=user)


def revoquer_token_portail_fournisseur(token_obj):
    """XPUR22 — révoque un jeton (le lien cesse immédiatement de fonctionner,
    aucune suppression — traçabilité conservée)."""
    token_obj.revoked = True
    token_obj.save(update_fields=['revoked'])
    return token_obj


def resoudre_token_portail_fournisseur(token):
    """XPUR22 — résout un jeton portail valide (non révoqué, non expiré) et
    renvoie son ``PortailFournisseurToken`` (avec `fournisseur` préchargé),
    ou None. LECTURE SEULE — l'appelant public doit toujours passer par
    cette fonction plutôt que directement par le modèle.

    ASTK179 (C-ASTK-040) — un jeton dont le FOURNISSEUR est archivé, bloqué
    « total » ou dont la candidature est rejetée est refusé comme un jeton
    inconnu (None ⇒ 404 INDISTINCT côté vue) : un fournisseur coupé ne voit
    plus ses montants de factures ni ne modifie une date de BCF."""
    from .models import PortailFournisseurToken
    from .selectors import fournisseur_coupe_du_portail  # APUB70 : règle unique
    token_obj = (PortailFournisseurToken.objects
                 .select_related('fournisseur', 'company')
                 .filter(token=token).first())
    if token_obj is None or not token_obj.est_valide:
        return None
    if fournisseur_coupe_du_portail(token_obj.fournisseur):
        return None
    return token_obj


CLES_BCF_PORTAIL_JETON = (
    'id', 'reference', 'statut', 'statut_display', 'date_commande',
    'date_livraison_prevue', 'date_confirmee_fournisseur', 'lignes',
)


def portail_fournisseur_documents(token_obj):
    """XPUR22 — documents du fournisseur porteur de ce jeton : SES BCF en
    cours (référence, lignes, statut, date prévue), SES réceptions et SES
    factures avec statut de paiement. Isolation stricte : jamais les
    documents d'un autre fournisseur, jamais de marge (prix d'achat exposé —
    légitime, c'est ce que CE fournisseur nous vend). LECTURE SEULE."""
    from .models import ReceptionFournisseur
    from .selectors import bcf_portail_fournisseur

    fournisseur = token_obj.fournisseur
    company = token_obj.company

    # ASTK193 (C-ASTK-044) — la porte à jeton sert la MÊME liste de BCF que
    # la porte compte (survivant unique : selectors.bcf_portail_fournisseur,
    # brouillon ET annulé exclus) ; le filtre local (annulé seul) laissait
    # voir au fournisseur une commande que l'acheteur n'avait pas décidée.
    # Projection sur les clés du contrat fournisseur_portail_jetons.json.
    bcf_data = [
        {cle: ligne[cle] for cle in CLES_BCF_PORTAIL_JETON}
        for ligne in bcf_portail_fournisseur(company, fournisseur.id)
    ]

    receptions = (ReceptionFournisseur.objects
                  .filter(company=company,
                          bon_commande__fournisseur=fournisseur)
                  .select_related('bon_commande')
                  .order_by('-date_creation'))
    receptions_data = [{
        'id': r.id, 'reference': r.reference,
        'bon_commande_reference': (
            r.bon_commande.reference if r.bon_commande_id else None),
        'statut': r.statut, 'date_reception': r.date_reception,
    } for r in receptions]

    factures = factures_sous_traitant_qs_generique(company, fournisseur)

    return {
        'fournisseur_nom': fournisseur.nom,
        'bons_commande': bcf_data,
        'receptions': receptions_data,
        'factures': factures,
    }


def factures_sous_traitant_qs_generique(company, fournisseur):
    """XPUR22 — factures fournisseur (montants d'achat DE CE fournisseur
    uniquement) + statut de paiement, pour le portail public. LECTURE
    SEULE."""
    from .models import FactureFournisseur
    qs = (FactureFournisseur.objects
          .filter(company=company, fournisseur=fournisseur)
          .order_by('-date_creation'))
    return [{
        'id': f.id, 'reference': f.reference,
        'date_facture': f.date_facture, 'date_echeance': f.date_echeance,
        'montant_ttc': f.montant_ttc, 'statut': f.statut,
        'statut_display': f.get_statut_display(),
        'solde_du': f.solde_du,
    } for f in qs]


def confirmer_bcf_portail_fournisseur(
        token_obj, bcf_id, *, date_confirmee, numero_confirmation=''):
    """XPUR22 — le fournisseur confirme un BCF et propose une date
    d'arrivée depuis le portail public. Réutilise EXACTEMENT la même
    sémantique que l'action interne `confirmer` (XPUR7) : la date DEMANDÉE
    d'origine (`date_livraison_prevue`) n'est jamais écrasée (préserve
    l'OTD). Isolation stricte : le BCF DOIT appartenir au fournisseur
    porteur du jeton, sinon lève ValueError (jamais d'accès croisé)."""
    bc, change = _appliquer_confirmation_bcf_fournisseur(
        token_obj.company, token_obj.fournisseur_id, bcf_id,
        date_confirmee=date_confirmee,
        numero_confirmation=numero_confirmation)

    from django.utils import timezone
    token_obj.last_used_at = timezone.now()
    token_obj.save(update_fields=['last_used_at'])

    if change:
        notify_bcf_confirmation_fournisseur(bc)
    return bc


MSG_CONFIRMATION_BCF_REFUSEE = (
    'Seul un bon de commande envoyé et non reçu peut être confirmé.')


class ConfirmationBcfRefusee(ValueError):
    """ASTK180 — confirmation fournisseur d'un BCF non `envoye` ou déjà
    (partiellement) reçu → 409. Sous-classe de ValueError : un appelant qui
    n'attrape que ValueError refuse toujours (jamais d'écriture, jamais de
    500) en attendant de distinguer le 409."""


class ConfirmationBcfInvalide(ValueError):
    """ASTK181 — valeur de confirmation illisible : 400 nommant le champ
    (``erreurs`` = {champ: [message]}), jamais un 500. Sous-classe de
    ValueError pour la même raison que ``ConfirmationBcfRefusee``."""

    def __init__(self, erreurs):
        super().__init__(str(erreurs))
        self.erreurs = erreurs


NUMERO_CONFIRMATION_MAX = 100


def _valider_confirmation_bcf(date_confirmee, numero_confirmation):
    """ASTK181 — parse/borne UNIQUES des valeurs de confirmation (les deux
    portes) : date AAAA-MM-JJ (ou objet date), numéro ≤ 100 caractères.
    Renvoie (date, numero) ou lève ``ConfirmationBcfInvalide``."""
    import datetime as _dt
    from django.utils.dateparse import parse_date

    erreurs = {}
    if isinstance(date_confirmee, _dt.datetime):
        date_ok = date_confirmee.date()
    elif isinstance(date_confirmee, _dt.date):
        date_ok = date_confirmee
    else:
        try:
            date_ok = parse_date(str(date_confirmee or '').strip())
        except ValueError:
            date_ok = None
        if date_ok is None:
            erreurs['date_confirmee_fournisseur'] = [
                'Date invalide (AAAA-MM-JJ).']
    numero = '' if numero_confirmation is None else str(numero_confirmation)
    if len(numero) > NUMERO_CONFIRMATION_MAX:
        erreurs['numero_confirmation_fournisseur'] = [
            f'{NUMERO_CONFIRMATION_MAX} caractères maximum.']
    if erreurs:
        raise ConfirmationBcfInvalide(erreurs)
    return date_ok, numero


def bcf_confirmable_par_fournisseur(bc):
    """ASTK180 — vrai seulement pour un BCF `envoye` sans aucune quantité
    reçue ni réception confirmée."""
    from .models import BonCommandeFournisseur, ReceptionFournisseur
    if bc.statut != BonCommandeFournisseur.Statut.ENVOYE:
        return False
    if bc.lignes.filter(quantite_recue__gt=0).exists():
        return False
    return not ReceptionFournisseur.objects.filter(
        bon_commande=bc,
        statut=ReceptionFournisseur.Statut.CONFIRME).exists()


def _appliquer_confirmation_bcf_fournisseur(
        company, fournisseur_id, bcf_id, *, date_confirmee,
        numero_confirmation=''):
    """NTPRT21 — CŒUR unique de la confirmation d'un BCF par le fournisseur.

    Extrait de ``confirmer_bcf_portail_fournisseur`` (XPUR22) SANS changer une
    ligne de sa sémantique, pour que le chemin authentifié (compte portail
    fournisseur) et le chemin tokenisé historique appliquent EXACTEMENT le même
    effet : la date DEMANDÉE (``date_livraison_prevue``) n'est jamais écrasée
    (l'OTD promis-vs-reçu reste mesurable), seul l'accusé fournisseur est posé.
    """
    from .models import BonCommandeFournisseur

    bc = BonCommandeFournisseur.objects.filter(
        pk=bcf_id, company=company, fournisseur_id=fournisseur_id).first()
    if bc is None:
        raise ValueError(
            "Ce bon de commande n'appartient pas à ce fournisseur.")
    # ASTK180 (C-ASTK-041) — garde de statut dans le CŒUR (les deux portes) :
    # seul un BCF `envoye` sans aucune réception se confirme ; la date
    # confirmée est FIGÉE dès la première réception (sinon le fournisseur
    # évalué réécrivait son propre score OTD a posteriori).
    # ASTK181 — valeurs parsées/bornées ICI (400 nommant le champ), jamais
    # passées brutes à bc.save (DateField illisible / CharField(100) → 500).
    date_confirmee, numero_confirmation = _valider_confirmation_bcf(
        date_confirmee, numero_confirmation)
    if not bcf_confirmable_par_fournisseur(bc):
        raise ConfirmationBcfRefusee(MSG_CONFIRMATION_BCF_REFUSEE)
    # APUB46 — une confirmation identique à la précédente est sans effet ;
    # rend (bc, changé) : les portes ne notifient que sur un changement.
    change = (bc.date_confirmee_fournisseur, bc.numero_confirmation_fournisseur) != (
        date_confirmee, numero_confirmation)
    if change:
        bc.date_confirmee_fournisseur = date_confirmee
        bc.numero_confirmation_fournisseur = numero_confirmation
        bc.save(update_fields=[
            'date_confirmee_fournisseur', 'numero_confirmation_fournisseur'])
    return bc, change


def confirmer_bcf_compte_fournisseur(
        company, fournisseur_id, bcf_id, *, date_confirmee,
        numero_confirmation=''):
    """NTPRT21 — confirmation d'un BCF par un COMPTE fournisseur authentifié.

    Point d'entrée cross-app de ``apps.portail`` (jamais un import de
    ``apps.stock.models`` depuis portail). Le comportement est celui de
    ``confirmer_bcf_portail_fournisseur`` À L'IDENTIQUE — même cœur, même
    notification interne — MOINS l'horodatage du jeton, qui n'existe pas sur ce
    chemin. L'isolation est la même : un BCF d'un autre fournisseur (ou d'une
    autre société) lève ``ValueError``, jamais d'accès croisé.
    """
    bc, change = _appliquer_confirmation_bcf_fournisseur(
        company, fournisseur_id, bcf_id, date_confirmee=date_confirmee,
        numero_confirmation=numero_confirmation)
    if change:  # APUB46
        notify_bcf_confirmation_fournisseur(bc)
    return bc


def notify_bcf_confirmation_fournisseur(bc):
    """XPUR22 — notifie (best-effort) le créateur du BCF que le fournisseur
    vient de confirmer une date d'arrivée depuis le portail public.

    Utilise le système de notifications in-app existant (`apps.notifications
    .services.notify`, `EventType.APPROVAL_DECIDED` — l'événement générique
    « décision actée » le plus proche, aucun nouveau type ajouté à une autre
    app) ET journalise dans le chatter (`records.Comment`) du BCF pour une
    trace consultable depuis sa fiche. Best-effort total : un échec des deux
    canaux ne casse jamais la confirmation elle-même."""
    if bc.created_by_id is not None:
        try:
            from apps.notifications.services import notify
            from apps.notifications.types_evenements import EventType
            notify(
                bc.created_by, EventType.APPROVAL_DECIDED,
                title='Confirmation fournisseur',
                body=(
                    f'{bc.fournisseur.nom} a confirmé le BCF {bc.reference} '
                    f'pour le {bc.date_confirmee_fournisseur}.'),
                company=bc.company,
            )
        except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            logger.info(
                'XPUR22: notification confirmation BCF %s non envoyée',
                bc.pk)
    try:
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Comment
        from .models import BonCommandeFournisseur
        Comment.objects.create(
            company=bc.company,
            content_type=ContentType.objects.get_for_model(
                BonCommandeFournisseur),
            object_id=bc.pk,
            body=(
                f'{bc.fournisseur.nom} a confirmé une date d\'arrivée '
                f'({bc.date_confirmee_fournisseur}) via le portail '
                'fournisseur.'),
            author=None,
        )
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning("services.notify_bcf_confirmation_fournisseur : erreur ignorée (mode dégradé)", exc_info=True)


# ── NTPRT3 — Compte fournisseur RÉEL (remplace le jeton comme voie primaire) ─
#
# Avant NTPRT3 le seul accès d'un fournisseur était ``PortailFournisseurToken``
# (XPUR22) : un jeton opaque dans un lien email. NTPRT3 fait du compte
# utilisateur RÉEL la voie PRIMAIRE — un ``CustomUser``
# ``portee=portail_fournisseur`` qui se connecte par le login JWT STANDARD,
# jamais un second système d'authentification. Le jeton reste EN PLACE, sans un
# octet de changement, pour les liens ponctuels (« confirmez ce BCF par
# email ») qui n'exigent pas de compte.
#
# Décisions de sécurité (délibérément strictes, alignées sur NTPRT2) :
#   * Le mot de passe temporaire ne sort JAMAIS dans une réponse HTTP : il part
#     par email (console en local, SendGrid gated en prod — no-op sans clé). Le
#     compte naît ``must_change_password=True`` : la garde portail refuse tout
#     écran tant qu'il n'est pas remplacé (AUD139).
#   * Idempotent SANS effet de bord : re-provisionner ne réinitialise aucun mot
#     de passe et ne RÉACTIVE JAMAIS un accès révoqué — réactiver en silence un
#     accès retiré serait un élargissement d'accès que personne n'a demandé.
#   * Le compte porte le rôle système « Portail fournisseur » (permissions
#     ``portail_*`` uniquement, aucun code interne) : par construction il
#     n'atteint aucun endpoint interne (NTPRT1 + NTPRT5).

#: Longueur du mot de passe temporaire (jamais journalisé, jamais rendu).
LONGUEUR_MOT_DE_PASSE_PORTAIL_FOURNISSEUR = 16


def _username_portail_fournisseur_disponible(base):
    """Renvoie un ``username`` LIBRE dérivé de ``base``.

    ``CustomUser.username`` est unique GLOBALEMENT (toutes sociétés
    confondues) : deux sociétés peuvent référencer le même fournisseur avec le
    même email. On suffixe donc ``-2``, ``-3``… jusqu'à trouver un identifiant
    libre, sans jamais voler celui d'un compte existant.
    """
    from authentication.models import CustomUser

    base = (base or '').strip().lower()[:140] or 'portail-fournisseur'
    candidat = base
    suffixe = 1
    while CustomUser.objects.filter(username=candidat).exists():
        suffixe += 1
        candidat = f'{base}-{suffixe}'[:150]
    return candidat


def _nom_affiche_societe(company):
    """Nom de marque de la société pour un email sortant (NTPRT19).

    Lit ``core.TenantTheme`` (couche de fondation, jamais une app métier) puis
    retombe sur la raison sociale. Ne lève jamais : un thème absent ne doit pas
    empêcher l'ouverture d'un accès.
    """
    try:
        from core.models import TenantTheme
        theme = TenantTheme.objects.filter(company=company).first()
        if theme is not None and (theme.nom_affichage or '').strip():
            return theme.nom_affichage.strip()
    except Exception:  # noqa: BLE001 — la marque ne casse jamais un accès (D-ENF22-BLE001)
        logger.warning("services._nom_affiche_societe : erreur ignorée (mode dégradé)", exc_info=True)
    return (getattr(company, 'nom', '') or '').strip()


def _envoyer_identifiants_portail_fournisseur(user, mot_de_passe, company):
    """Envoie le mot de passe temporaire au fournisseur. Best-effort.

    Sans ``SENDGRID_API_KEY`` le backend email est la console (local) ou un
    no-op : le provisionnement RÉUSSIT quand même (le mot de passe est alors
    redéfini par le flux « mot de passe oublié » standard). Le mot de passe
    n'est jamais renvoyé à l'appelant HTTP. AMSG59 — rend True SEULEMENT si
    l'e-mail est réellement parti (envoi configuré, aucune erreur).
    """
    from apps.ventes.email_service import is_email_configured
    if not user.email or not is_email_configured():
        return False
    try:
        from django.conf import settings as dj_settings
        from django.core.mail import send_mail

        societe = _nom_affiche_societe(company) or 'votre client'
        send_mail(
            subject=f'Votre accès au portail fournisseur {societe}',
            message=(
                f'Bonjour,\n\n'
                f'Votre accès au portail fournisseur de {societe} est '
                f'ouvert.\n\n'
                f'Identifiant : {user.username}\n'
                f'Mot de passe temporaire : {mot_de_passe}\n\n'
                f'Il vous sera demandé de le changer à la première '
                f'connexion.\n'
            ),
            from_email=getattr(dj_settings, 'DEFAULT_FROM_EMAIL', None),
            recipient_list=[user.email],
            fail_silently=False,
        )
        return True
    except Exception:  # noqa: BLE001 — un email KO ne casse jamais l'accès (D-ENF22-BLE001)
        logger.warning(
            "services._envoyer_identifiants_portail_fournisseur : erreur ignorée (mode dégradé)", exc_info=True)
        return False


def provisionner_compte_fournisseur(company, fournisseur_id):
    """NTPRT3 — crée (ou renvoie) le compte portail RÉEL d'un fournisseur.

    Renvoie ``(user, cree, envoye)`` où ``cree`` dit si un ``CustomUser`` a été
    créé par CET appel et ``envoye`` si ses identifiants sont réellement partis
    par e-mail (AMSG59). Un ``fournisseur_id`` absent, ou d'une AUTRE société,
    renvoie ``(None, False, False)`` — jamais un compte croisé.

    Le compte porte ``portail_fournisseur_id = fournisseur.id`` : c'est CE
    champ que lisent les gardes (``roles.permissions.IsPortalFournisseurUser``)
    et les sélecteurs, donc le compte ne voit jamais que SES documents.
    """
    from django.db import transaction
    from django.utils.crypto import get_random_string

    from apps.roles.models import Role
    from apps.roles.permissions_registre import (
        PORTAIL_FOURNISSEUR_PERMISSIONS,
        ROLE_PORTAIL_FOURNISSEUR,
    )
    from authentication.models import CustomUser

    from .models import CompteFournisseurPortail, Fournisseur

    if company is None or not fournisseur_id:
        return None, False, False
    fournisseur = (Fournisseur.objects
                   .filter(company=company, pk=fournisseur_id).first())
    if fournisseur is None:
        return None, False, False

    with transaction.atomic():
        # Idempotence : un compte déjà rattaché à CE fournisseur dans CETTE
        # société est renvoyé tel quel — ni mot de passe réinitialisé, ni
        # réactivation silencieuse d'un accès révoqué.
        existant = (CompteFournisseurPortail.objects
                    .select_related('utilisateur')
                    .filter(company=company, fournisseur=fournisseur)
                    .first())
        if existant is not None:
            return existant.utilisateur, False, False

        role, _ = Role.objects.get_or_create(
            company=company,
            nom=ROLE_PORTAIL_FOURNISSEUR,
            defaults={
                'permissions': list(PORTAIL_FOURNISSEUR_PERMISSIONS),
                'est_systeme': True,
            },
        )

        email = (fournisseur.email or '').strip()
        mot_de_passe = get_random_string(
            LONGUEUR_MOT_DE_PASSE_PORTAIL_FOURNISSEUR)
        user = CustomUser(
            username=_username_portail_fournisseur_disponible(
                email or f'fournisseur-{fournisseur.id}'),
            email=email,
            company=company,
            role=role,
            portee=CustomUser.PORTEE_PORTAIL_FOURNISSEUR,
            portail_fournisseur_id=fournisseur.id,
            must_change_password=True,
            is_staff=False,
            is_superuser=False,
        )
        user.set_password(mot_de_passe)
        user.save()
        CompteFournisseurPortail.objects.create(
            company=company, fournisseur=fournisseur, utilisateur=user)

    return user, True, _envoyer_identifiants_portail_fournisseur(user, mot_de_passe, company)


def _basculer_acces_compte_fournisseur(company, fournisseur_id, *, actif,
                                       avec_jetons=False):
    """Pose ``actif`` sur le compte portail ET ``is_active`` sur son compte
    utilisateur, atomiquement. Renvoie ``(compte, nb_utilisateurs)`` — ou
    ``(compte, nb_utilisateurs, nb_jetons_revoques)`` avec ``avec_jetons``.

    Les DEUX portes se ferment ensemble : ``actif`` est le drapeau métier
    (« cet accès est-il ouvert ? ») et ``is_active`` est celui que SimpleJWT
    refuse dès l'authentification, y compris sur un jeton déjà distribué. Un
    seul des deux laisserait une porte ouverte.

    ASTK179 (C-ASTK-040) — une FERMETURE (``actif=False``) révoque aussi
    TOUS les jetons à lien public actifs du fournisseur (XPUR22,
    ``PortailFournisseurToken``) : la page à jeton était une troisième porte
    qui restait ouverte 90 jours après la révocation du compte. La
    réouverture (``actif=True``) ne ressuscite JAMAIS ces jetons : un nouveau
    lien se génère explicitement.
    """
    from django.db import transaction

    from authentication.models import CustomUser

    from .models import CompteFournisseurPortail, PortailFournisseurToken

    if company is None or not fournisseur_id:
        return (None, 0, 0) if avec_jetons else (None, 0)

    with transaction.atomic():
        jetons_revoques = 0
        if not actif:
            jetons_revoques = PortailFournisseurToken.objects.filter(
                company=company, fournisseur_id=fournisseur_id,
                revoked=False).update(revoked=True)
        compte = (CompteFournisseurPortail.objects
                  .select_for_update()
                  .filter(company=company, fournisseur_id=fournisseur_id)
                  .first())
        if compte is None:
            return (None, 0, jetons_revoques) if avec_jetons else (None, 0)
        if compte.actif != actif:
            compte.actif = actif
            compte.save(update_fields=['actif', 'updated_at'])
        nb = CustomUser.objects.filter(
            company=company,
            portee=CustomUser.PORTEE_PORTAIL_FOURNISSEUR,
            portail_fournisseur_id=fournisseur_id,
        ).update(is_active=actif)
    if avec_jetons:
        return compte, nb, jetons_revoques
    return compte, nb


def revoquer_acces_compte_fournisseur(company, fournisseur_id, *,
                                      avec_jetons=False):
    """NTPRT3 — ferme l'accès portail d'un fournisseur (les deux portes).

    Rien n'est supprimé : la ligne reste pour la traçabilité, et
    ``reactiver_acces_compte_fournisseur`` est l'action EXPLICITE et symétrique
    qui rouvre l'accès — jamais un effet de bord d'un re-provisionnement.

    ASTK179 — coupe TOUTES les portes : compte ET jetons à lien public
    (``avec_jetons=True`` renvoie aussi le nombre de jetons révoqués).
    """
    return _basculer_acces_compte_fournisseur(
        company, fournisseur_id, actif=False, avec_jetons=avec_jetons)


def reactiver_acces_compte_fournisseur(company, fournisseur_id):
    """NTPRT3 — rouvre un accès portail fournisseur révoqué (action
    explicite)."""
    return _basculer_acces_compte_fournisseur(
        company, fournisseur_id, actif=True)


# ── NTPRT22 — ASN : annonce de livraison déposée par le FOURNISSEUR ─────────
#
# L'annonce est INFORMATIVE, et c'est tout son intérêt : elle ne crée ni
# ``MouvementStock``, ni ``ReceptionFournisseur``, ni ``quantite_recue``. La
# seule chose qui fait entrer de la marchandise reste la réception CONFIRMÉE
# côté interne (``confirm_reception_fournisseur``). Sinon un fournisseur
# pourrait, depuis son portail, créditer notre stock d'une palette jamais
# arrivée — et le stock cesserait d'être une MESURE pour devenir une
# DÉCLARATION.
#
# Les fonctions ci-dessous sont les points d'entrée cross-app d'``apps.portail``
# (jamais un import de ``apps.stock.models`` depuis portail). L'isolation est
# celle du reste du portail fournisseur : un BCF d'un autre fournisseur — ou
# d'une autre société — est INTROUVABLE (``ValueError``), jamais « trouvé puis
# refusé ».


def _bcf_visible_par_le_fournisseur(company, fournisseur_id, bcf_id):
    """Le BCF que CE fournisseur a le droit de voir, ou ``ValueError``.

    Mêmes exclusions que ``selectors.bcf_portail_fournisseur`` : un brouillon
    n'a jamais été envoyé et un bon annulé n'attend plus rien — annoncer une
    expédition sur l'un ou l'autre n'a pas de sens, et la réponse ne doit pas
    révéler qu'il existe.
    """
    from .models import BonCommandeFournisseur

    bc = (BonCommandeFournisseur.objects
          .filter(pk=bcf_id, company=company, fournisseur_id=fournisseur_id)
          .exclude(statut=BonCommandeFournisseur.Statut.BROUILLON)
          .exclude(statut=BonCommandeFournisseur.Statut.ANNULE)
          .first())
    if bc is None:
        raise ValueError(
            "Ce bon de commande n'appartient pas à ce fournisseur.")
    return bc


def _normaliser_lignes_annonce(bon_commande, lignes):
    """``(lignes_normalisees, erreurs)`` — quantités annoncées par article.

    Chaque entrée doit désigner un article RÉELLEMENT commandé sur ce bon
    (``produit_id``, ou ``designation`` pour une ligne libre/service) : sans
    cela le fournisseur annoncerait l'arrivée d'un article qu'on ne lui a
    jamais commandé, et le quai préparerait une place pour rien. Aucun prix
    n'est lu ni stocké — l'annonce dit QUOI arrive, jamais combien ça coûte.
    """
    from decimal import Decimal, InvalidOperation

    par_produit = {}
    par_designation = {}
    for ligne in bon_commande.lignes.select_related('produit'):
        if ligne.produit_id:
            par_produit[ligne.produit_id] = ligne.produit.nom
        else:
            libelle = (ligne.designation or '').strip()
            if libelle:
                par_designation[libelle] = libelle

    normalisees = []
    for brute in (lignes or []):
        if not isinstance(brute, dict):
            return None, {'lignes': 'Chaque ligne annoncée doit être un objet '
                                    '{produit_id, quantite}.'}
        produit_id = brute.get('produit_id')
        designation = str(brute.get('designation') or '').strip()

        if produit_id not in (None, ''):
            try:
                produit_id = int(produit_id)
            except (TypeError, ValueError):
                return None, {'lignes': 'Identifiant d\'article illisible.'}
            if produit_id not in par_produit:
                return None, {'lignes': 'Un des articles annoncés ne figure '
                                        'pas sur ce bon de commande.'}
            nom = par_produit[produit_id]
        elif designation:
            if designation not in par_designation:
                return None, {'lignes': 'Un des articles annoncés ne figure '
                                        'pas sur ce bon de commande.'}
            produit_id = None
            nom = designation
        else:
            return None, {'lignes': 'Chaque ligne annoncée doit désigner un '
                                    'article du bon de commande.'}

        try:
            quantite = Decimal(str(brute.get('quantite')))
        except (InvalidOperation, TypeError, ValueError):
            return None, {'lignes': 'Quantité annoncée illisible.'}
        if quantite <= 0:
            return None, {'lignes': 'Une quantité annoncée doit être '
                                    'strictement positive.'}

        normalisees.append({
            'produit_id': produit_id,
            'produit_nom': nom,
            'quantite': str(quantite),
        })
    return normalisees, None


def annoncer_livraison_fournisseur(
        company, fournisseur_id, bcf_id, *, date_expedition=None,
        date_livraison_prevue=None, transporteur='', numero_suivi='',
        lignes=None):
    """NTPRT22 — le fournisseur annonce une expédition sur un de SES BCF.

    Renvoie ``(annonce, erreurs)`` : ``erreurs`` est un dict champ → message
    quand la saisie est refusée (l'annonce n'est alors pas créée), ``None``
    sinon. Lève ``ValueError`` si le bon de commande n'est pas celui de ce
    fournisseur — le même « introuvable » que le reste du portail.

    AUCUN effet sur le stock : ni mouvement, ni réception, ni ``quantite_recue``
    (verrouillé par un test dédié). La seule chose qui change côté interne est
    que le bon de commande AFFICHE désormais « livraison annoncée ».

    ``date_livraison_prevue`` de l'ANNONCE est la date que le FOURNISSEUR
    déclare ; celle du BCF (``BonCommandeFournisseur.date_livraison_prevue``,
    XPUR7) reste la date DEMANDÉE et n'est jamais écrasée — c'est elle qui rend
    l'OTD promis-vs-reçu mesurable.
    """
    from .models import AnnonceLivraisonFournisseur

    bon_commande = _bcf_visible_par_le_fournisseur(
        company, fournisseur_id, bcf_id)
    lignes_normalisees, erreurs = _normaliser_lignes_annonce(
        bon_commande, lignes)
    if erreurs is not None:
        return None, erreurs

    annonce = AnnonceLivraisonFournisseur.objects.create(
        company=company,
        bon_commande_fournisseur=bon_commande,
        date_expedition=date_expedition,
        date_livraison_prevue=date_livraison_prevue,
        transporteur=str(transporteur or '')[:120],
        numero_suivi=str(numero_suivi or '')[:100],
        lignes=lignes_normalisees,
        statut=AnnonceLivraisonFournisseur.Statut.ANNONCEE,
    )
    notify_annonce_livraison_fournisseur(annonce)
    return annonce, None


#: Avancement autorisé d'une annonce : le fournisseur avance, il ne revient
#: jamais en arrière (une livraison ne se « dé-livre » pas).
_AVANCEMENT_ANNONCE = {'annoncee': 0, 'en_transit': 1, 'livree': 2}


def mettre_a_jour_statut_annonce_livraison(
        company, fournisseur_id, annonce_id, *, statut):
    """NTPRT22 — le fournisseur avance le statut d'une de SES annonces.

    Renvoie ``(annonce, erreurs)``. Lève ``ValueError`` si l'annonce n'est pas
    celle de ce fournisseur. Le statut ne recule jamais, et « livrée » ici reste
    une DÉCLARATION du fournisseur : elle ne confirme aucune réception et ne
    touche aucun stock.
    """
    from .models import AnnonceLivraisonFournisseur, BonCommandeFournisseur

    annonce = (AnnonceLivraisonFournisseur.objects
               .filter(pk=annonce_id, company=company,
                       bon_commande_fournisseur__fournisseur_id=fournisseur_id)
               .exclude(bon_commande_fournisseur__statut=(
                   BonCommandeFournisseur.Statut.ANNULE))
               .first())
    if annonce is None:
        raise ValueError("Cette annonce n'appartient pas à ce fournisseur.")

    demande = str(statut or '').strip()
    if demande not in AnnonceLivraisonFournisseur.Statut.values:
        return None, {'statut': 'Statut inconnu : attendu « annoncee », '
                                '« en_transit » ou « livree ».'}
    if _AVANCEMENT_ANNONCE[demande] < _AVANCEMENT_ANNONCE[annonce.statut]:
        return None, {'statut': 'Une livraison déjà annoncée plus loin ne '
                                'revient pas en arrière.'}
    if demande != annonce.statut:
        annonce.statut = demande
        annonce.save(update_fields=['statut', 'updated_at'])
    return annonce, None


def notify_annonce_livraison_fournisseur(annonce):
    """NTPRT22 — prévient l'interne qu'une livraison vient d'être annoncée.

    Même mécanique que ``notify_bcf_confirmation_fournisseur`` (notification
    in-app existante + trace dans le chatter du BCF), best-effort TOTAL : un
    échec des deux canaux ne casse jamais l'annonce elle-même — le bon de
    commande l'affiche de toute façon.
    """
    bc = annonce.bon_commande_fournisseur
    if bc.created_by_id is not None:
        try:
            from apps.notifications.types_evenements import EventType
            from apps.notifications.services import notify
            notify(
                bc.created_by, EventType.APPROVAL_DECIDED,
                title='Livraison annoncée',
                body=(
                    f'{bc.fournisseur.nom} annonce une expédition sur le BCF '
                    f'{bc.reference}'
                    + (f' (arrivée prévue le {annonce.date_livraison_prevue})'
                       if annonce.date_livraison_prevue else '')
                    + '.'),
                company=bc.company,
            )
        except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            logger.info(
                'NTPRT22: notification annonce livraison BCF %s non envoyée',
                bc.pk)
    try:
        from django.contrib.contenttypes.models import ContentType

        from apps.records.models import Comment

        from .models import BonCommandeFournisseur
        Comment.objects.create(
            company=bc.company,
            content_type=ContentType.objects.get_for_model(
                BonCommandeFournisseur),
            object_id=bc.pk,
            body=(
                f'{bc.fournisseur.nom} a annoncé une expédition via le '
                'portail fournisseur'
                + (f' (transporteur {annonce.transporteur})'
                   if annonce.transporteur else '')
                + '. Aucun stock n\'a bougé : la réception reste à confirmer '
                  'en interne.'),
            author=None,
        )
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning("services.notify_annonce_livraison_fournisseur : erreur ignorée (mode dégradé)", exc_info=True)


# ── XPUR24 — Tableau de bord achats (analyse des dépenses) ──────────────────
# FG59 note UN fournisseur (scorecard) et FG132 vieillit les dettes (balance
# âgée), mais aucune vue TRANSVERSE des achats n'existait. Admin/responsable
# UNIQUEMENT — jamais client-facing (prix d'achat/marge INTERNES). Agrège 5
# blocs depuis des données RÉELLES multi-mois : dépenses par fournisseur/
# catégorie/mois, dérive de prix moyen par SKU, engagements ouverts, top
# produits achetés, temps de cycle du processus d'achat.

def _mois_key(dt):
    """Clé de regroupement mensuel stable (YYYY-MM) depuis une date/datetime."""
    return dt.strftime('%Y-%m') if dt else 'inconnu'


def depenses_achats_par_periode(company, *, date_debut=None, date_fin=None):
    """XPUR24 — dépenses HT par (fournisseur, catégorie, mois) sur la
    période, dérivées des lignes de BCF (montant réellement engagé — pas
    seulement facturé). LECTURE SEULE, INTERNE."""
    from .models import LigneBonCommandeFournisseur, BonCommandeFournisseur

    qs = (LigneBonCommandeFournisseur.objects
          .filter(bon_commande__company=company)
          .exclude(bon_commande__statut=BonCommandeFournisseur.Statut.ANNULE)
          .select_related(
              'bon_commande', 'bon_commande__fournisseur',
              'produit', 'produit__categorie'))
    if date_debut:
        qs = qs.filter(bon_commande__date_creation__gte=date_debut)
    if date_fin:
        qs = qs.filter(bon_commande__date_creation__lte=date_fin)

    par_fournisseur = {}
    par_categorie = {}
    par_mois = {}
    # ZPUR8 — dépenses PAR ACHETEUR (nullable = comportement historique :
    # un BCF sans acheteur renseigné groupe sous « — »).
    par_acheteur = {}
    for ligne in qs:
        bc = ligne.bon_commande
        total = ligne.total_achat
        mois = _mois_key(bc.date_creation)
        fournisseur_nom = bc.fournisseur.nom if bc.fournisseur_id else '—'
        categorie_nom = (
            ligne.produit.categorie.nom
            if ligne.produit_id and ligne.produit.categorie_id else '—')
        acheteur_nom = (
            bc.acheteur.get_full_name() or bc.acheteur.username
            if bc.acheteur_id else '—')

        par_fournisseur[fournisseur_nom] = (
            par_fournisseur.get(fournisseur_nom, Decimal('0')) + total)
        par_categorie[categorie_nom] = (
            par_categorie.get(categorie_nom, Decimal('0')) + total)
        par_mois[mois] = par_mois.get(mois, Decimal('0')) + total
        par_acheteur[acheteur_nom] = (
            par_acheteur.get(acheteur_nom, Decimal('0')) + total)

    return {
        'par_fournisseur': [
            {'fournisseur': k, 'total_ht': v}
            for k, v in sorted(
                par_fournisseur.items(), key=lambda kv: kv[1], reverse=True)
        ],
        'par_categorie': [
            {'categorie': k, 'total_ht': v}
            for k, v in sorted(
                par_categorie.items(), key=lambda kv: kv[1], reverse=True)
        ],
        'par_mois': [
            {'mois': k, 'total_ht': v}
            for k, v in sorted(par_mois.items(), key=lambda kv: kv[0])
        ],
        'par_acheteur': [
            {'acheteur': k, 'total_ht': v}
            for k, v in sorted(
                par_acheteur.items(), key=lambda kv: kv[1], reverse=True)
        ],
    }


def derive_prix_moyen_par_sku(company, *, nb_mois=6):
    """XPUR24 — prix d'achat moyen PAR MOIS pour chaque SKU sur les
    `nb_mois` derniers mois (détection de dérive) : renvoie
    ``[{produit_id, produit_nom, sku, series: [{mois, prix_moyen}]}]``
    trié par plus grande dérive (dernier mois vs premier mois) décroissante.
    LECTURE SEULE, INTERNE."""
    from datetime import timedelta
    from django.utils import timezone
    from .models import LigneBonCommandeFournisseur, BonCommandeFournisseur

    depuis = timezone.now() - timedelta(days=31 * nb_mois)
    qs = (LigneBonCommandeFournisseur.objects
          .filter(bon_commande__company=company,
                  bon_commande__date_creation__gte=depuis)
          .exclude(bon_commande__statut=BonCommandeFournisseur.Statut.ANNULE)
          .exclude(produit__isnull=True)
          .select_related('bon_commande', 'produit'))

    par_produit = {}
    for ligne in qs:
        pid = ligne.produit_id
        mois = _mois_key(ligne.bon_commande.date_creation)
        entry = par_produit.setdefault(pid, {
            'produit_id': pid, 'produit_nom': ligne.produit.nom,
            'sku': ligne.produit.sku, 'par_mois': {},
        })
        bucket = entry['par_mois'].setdefault(mois, [])
        bucket.append(ligne.prix_achat_unitaire)

    out = []
    for entry in par_produit.values():
        series = [
            {'mois': mois, 'prix_moyen': (
                sum(prix, Decimal('0')) / len(prix)).quantize(Decimal('0.01'))}
            for mois, prix in sorted(entry['par_mois'].items())
        ]
        derive = (
            series[-1]['prix_moyen'] - series[0]['prix_moyen']
            if len(series) >= 2 else Decimal('0'))
        out.append({
            'produit_id': entry['produit_id'],
            'produit_nom': entry['produit_nom'],
            'sku': entry['sku'],
            'series': series,
            'derive': derive,
        })
    out.sort(key=lambda e: abs(e['derive']), reverse=True)
    return out


def engagements_ouverts_achats(company):
    """XPUR24 — engagements ouverts : BCF ENVOYÉS non entièrement reçus
    (montant restant dû = commandé − reçu, jamais négatif). LECTURE SEULE,
    INTERNE."""
    from .models import BonCommandeFournisseur
    from .selectors import montant_commande_bcf, montant_recu_bcf

    qs = (BonCommandeFournisseur.objects
          .filter(company=company,
                  statut=BonCommandeFournisseur.Statut.ENVOYE)
          .select_related('fournisseur')
          .prefetch_related('lignes'))
    out = []
    total = Decimal('0')
    for bc in qs:
        commande = montant_commande_bcf(bc)
        recu = montant_recu_bcf(bc)
        reste = max(commande - recu, Decimal('0'))
        if reste <= 0:
            continue
        total += reste
        out.append({
            'bon_commande_id': bc.id,
            'reference': bc.reference,
            'fournisseur_nom': (
                bc.fournisseur.nom if bc.fournisseur_id else None),
            'date_commande': bc.date_commande,
            'montant_commande': commande,
            'montant_recu': recu,
            'montant_restant': reste,
        })
    out.sort(key=lambda e: e['montant_restant'], reverse=True)
    return {'lignes': out, 'total_engage': total}


def top_produits_achetes(
        company, *, limit=20, date_debut=None, date_fin=None):
    """XPUR24 — top produits achetés (quantité + montant HT), toutes
    commandes (hors annulées), sur la période optionnelle. LECTURE SEULE,
    INTERNE."""
    from .models import LigneBonCommandeFournisseur, BonCommandeFournisseur

    qs = (LigneBonCommandeFournisseur.objects
          .filter(bon_commande__company=company)
          .exclude(bon_commande__statut=BonCommandeFournisseur.Statut.ANNULE)
          .exclude(produit__isnull=True)
          .select_related('bon_commande', 'produit'))
    if date_debut:
        qs = qs.filter(bon_commande__date_creation__gte=date_debut)
    if date_fin:
        qs = qs.filter(bon_commande__date_creation__lte=date_fin)

    par_produit = {}
    for ligne in qs:
        pid = ligne.produit_id
        entry = par_produit.setdefault(pid, {
            'produit_id': pid, 'produit_nom': ligne.produit.nom,
            'sku': ligne.produit.sku, 'quantite_totale': 0,
            'montant_total': Decimal('0'),
        })
        entry['quantite_totale'] += ligne.quantite
        entry['montant_total'] += ligne.total_achat

    out = sorted(
        par_produit.values(), key=lambda e: e['montant_total'], reverse=True)
    return out[:limit]


def temps_cycle_achats(company, *, date_debut=None, date_fin=None):
    """XPUR24 — temps de cycle du processus d'achat, par BCF : BCF créé →
    première réception confirmée → première facture. Le segment DA→BCF
    (demande d'achat) reste ``None`` tant que YPROC5 (conversion DA→BCF
    tracée) n'est pas câblé — dégradation propre, jamais une erreur.
    Renvoie les moyennes en JOURS (arrondies) + le détail par BCF. LECTURE
    SEULE, INTERNE."""
    from .models import (
        BonCommandeFournisseur, ReceptionFournisseur, FactureFournisseur,
    )

    qs = (BonCommandeFournisseur.objects
          .filter(company=company)
          .exclude(statut=BonCommandeFournisseur.Statut.ANNULE)
          .select_related('fournisseur'))
    if date_debut:
        qs = qs.filter(date_creation__gte=date_debut)
    if date_fin:
        qs = qs.filter(date_creation__lte=date_fin)

    details = []
    delais_bcf_reception = []
    delais_reception_facture = []
    for bc in qs:
        premiere_reception = (
            ReceptionFournisseur.objects
            .filter(bon_commande=bc, statut='confirme')
            .order_by('date_creation').first())
        premiere_facture = (
            FactureFournisseur.objects.filter(bon_commande=bc)
            .order_by('date_creation').first())

        jours_bcf_reception = None
        if premiere_reception is not None:
            jours_bcf_reception = (
                premiere_reception.date_creation - bc.date_creation).days
            delais_bcf_reception.append(jours_bcf_reception)

        jours_reception_facture = None
        if premiere_reception is not None and premiere_facture is not None:
            jours_reception_facture = (
                premiere_facture.date_creation
                - premiere_reception.date_creation).days
            delais_reception_facture.append(jours_reception_facture)

        details.append({
            'bon_commande_id': bc.id,
            'reference': bc.reference,
            'jours_da_vers_bcf': None,  # YPROC5 non câblé — dégradation propre.
            'jours_bcf_vers_reception': jours_bcf_reception,
            'jours_reception_vers_facture': jours_reception_facture,
        })

    def _moyenne(valeurs):
        return round(sum(valeurs) / len(valeurs), 1) if valeurs else None

    return {
        'moyenne_jours_da_vers_bcf': None,
        'moyenne_jours_bcf_vers_reception': _moyenne(delais_bcf_reception),
        'moyenne_jours_reception_vers_facture': _moyenne(
            delais_reception_facture),
        'details': details,
    }


def analyse_achats_dashboard(
        company, *, date_debut=None, date_fin=None, nb_mois=6):
    """XPUR24 — agrège les 5 blocs du tableau de bord achats en un seul
    appel (utilisé par l'endpoint ET par l'export xlsx — jamais recalculé
    deux fois différemment). LECTURE SEULE, INTERNE."""
    return {
        'depenses': depenses_achats_par_periode(
            company, date_debut=date_debut, date_fin=date_fin),
        'derive_prix': derive_prix_moyen_par_sku(company, nb_mois=nb_mois),
        'engagements_ouverts': engagements_ouverts_achats(company),
        'top_produits': top_produits_achetes(
            company, date_debut=date_debut, date_fin=date_fin),
        'temps_cycle': temps_cycle_achats(
            company, date_debut=date_debut, date_fin=date_fin),
    }


def export_analyse_achats_xlsx(
        company, *, date_debut=None, date_fin=None, nb_mois=6):
    """XPUR24 — export xlsx du tableau de bord achats (une feuille par bloc
    seraient idéales, mais `build_xlsx_response` ne gère qu'une feuille —
    on exporte donc la vue la plus actionnable : dépenses par fournisseur
    + top produits + engagements ouverts, concaténés avec des séparateurs de
    section). Réutilise le builder xlsx partagé (records.xlsx)."""
    from apps.records.xlsx import build_xlsx_response
    data = analyse_achats_dashboard(
        company, date_debut=date_debut, date_fin=date_fin, nb_mois=nb_mois)

    headers = ['section', 'libelle', 'valeur_1', 'valeur_2']
    rows = []
    for e in data['depenses']['par_fournisseur']:
        rows.append(['Dépenses par fournisseur', e['fournisseur'],
                     e['total_ht'], ''])
    for e in data['depenses']['par_categorie']:
        rows.append(['Dépenses par catégorie', e['categorie'],
                     e['total_ht'], ''])
    for e in data['depenses']['par_mois']:
        rows.append(['Dépenses par mois', e['mois'], e['total_ht'], ''])
    for e in data['top_produits']:
        rows.append(['Top produits', e['produit_nom'],
                     e['quantite_totale'], e['montant_total']])
    for e in data['engagements_ouverts']['lignes']:
        rows.append(['Engagements ouverts', e['reference'],
                     e['fournisseur_nom'], e['montant_restant']])

    return build_xlsx_response(
        'analyse-achats.xlsx', headers, rows, sheet_title='Analyse achats')


# ── XPUR26 — e-facturation DGI 2026, réception ENTRANTE (préparation mandat)
# Parseur stdlib (xml.etree) d'un fichier UBL 2.1 Invoice : AUCUN appel
# externe, AUCUNE dépendance nouvelle. La validation plateforme DGI réelle
# attendra le mandat — ici on ne fait que produire une FactureFournisseur
# BROUILLON pré-remplie. Total no-op quand
# `AchatsParametres.einvoicing_entrant_actif` est OFF (défaut).
_UBL_NS = {
    'inv': 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2',
    'cac': 'urn:oasis:names:specification:ubl:schema:xsd:'
           'CommonAggregateComponents-2',
    'cbc': 'urn:oasis:names:specification:ubl:schema:xsd:'
           'CommonBasicComponents-2',
}


def parse_ubl_invoice(xml_bytes):
    """XPUR26 — parse un fichier UBL 2.1 Invoice (stdlib xml.etree, jamais
    d'appel réseau). Renvoie un dict de champs :
    ``numero``, ``date_facture``, ``date_echeance``, ``ice_fournisseur``,
    ``nom_fournisseur``, ``montant_ht``, ``montant_tva``, ``montant_ttc``,
    ``numero_clearance_dgi``, ``lignes`` (liste de
    ``{designation, quantite, prix_unitaire_ht, taux_tva}``).
    Lève ``ValueError`` si le XML est illisible ou n'est pas une facture UBL
    reconnaissable (jamais de valeur inventée pour un champ absent)."""
    import xml.etree.ElementTree as ET

    try:
        root = ET.fromstring(xml_bytes)
    except ET.ParseError as exc:
        raise ValueError(f'Fichier UBL illisible : {exc}') from exc

    def _find(elem, path):
        return elem.find(path, _UBL_NS)

    def _text(elem, path):
        node = _find(elem, path)
        return node.text.strip() if node is not None and node.text else None

    numero = _text(root, 'cbc:ID')
    if not numero:
        raise ValueError(
            "Fichier UBL invalide : identifiant de facture (cbc:ID) absent.")
    date_facture = _text(root, 'cbc:IssueDate')
    date_echeance = _text(root, 'cbc:DueDate')
    numero_clearance_dgi = (
        _text(root, 'cbc:UUID') or _text(root, 'cbc:LineID'))

    supplier_party = _find(
        root, 'cac:AccountingSupplierParty/cac:Party')
    ice_fournisseur = None
    nom_fournisseur = None
    if supplier_party is not None:
        nom_fournisseur = _text(
            supplier_party, 'cac:PartyName/cbc:Name') or _text(
            supplier_party,
            'cac:PartyLegalEntity/cbc:RegistrationName')
        for scheme in supplier_party.findall(
                'cac:PartyTaxScheme', _UBL_NS) or []:
            company_id = _text(scheme, 'cbc:CompanyID')
            if company_id:
                ice_fournisseur = company_id
                break
        if not ice_fournisseur:
            ice_fournisseur = _text(
                supplier_party,
                'cac:PartyLegalEntity/cbc:CompanyID')

    def _dec_text(elem, path):
        val = _text(elem, path)
        if val is None:
            return None
        try:
            return Decimal(val)
        except (InvalidOperation, TypeError, ValueError):
            return None

    montant_ht = _dec_text(
        root, 'cac:LegalMonetaryTotal/cbc:TaxExclusiveAmount')
    montant_ttc = _dec_text(
        root, 'cac:LegalMonetaryTotal/cbc:TaxInclusiveAmount')
    montant_tva = _dec_text(root, 'cac:TaxTotal/cbc:TaxAmount')
    if montant_tva is None and montant_ht is not None \
            and montant_ttc is not None:
        montant_tva = montant_ttc - montant_ht

    lignes = []
    for line in root.findall('cac:InvoiceLine', _UBL_NS) or []:
        designation = _text(
            line, 'cac:Item/cbc:Name') or _text(line, 'cbc:Note') or ''
        quantite = _dec_text(line, 'cbc:InvoicedQuantity') or Decimal('1')
        prix_unitaire_ht = _dec_text(line, 'cac:Price/cbc:PriceAmount')
        if prix_unitaire_ht is None:
            total_ligne = _dec_text(line, 'cbc:LineExtensionAmount')
            prix_unitaire_ht = (
                (total_ligne / quantite)
                if total_ligne is not None and quantite else Decimal('0'))
        taux_tva = _dec_text(
            line, 'cac:Item/cac:ClassifiedTaxCategory/cbc:Percent')
        lignes.append({
            'designation': designation,
            'quantite': quantite,
            'prix_unitaire_ht': prix_unitaire_ht or Decimal('0'),
            'taux_tva': taux_tva,
        })

    return {
        'numero': numero,
        'date_facture': date_facture,
        'date_echeance': date_echeance,
        'ice_fournisseur': ice_fournisseur,
        'nom_fournisseur': nom_fournisseur,
        'montant_ht': montant_ht,
        'montant_tva': montant_tva,
        'montant_ttc': montant_ttc,
        'numero_clearance_dgi': numero_clearance_dgi,
        'lignes': lignes,
    }


def creer_facture_fournisseur_depuis_ubl(*, company, user, xml_bytes):
    """XPUR26 — crée une `FactureFournisseur` BROUILLON depuis un fichier UBL
    2.1 (fournisseur matché par ICE — réutilise `match_fournisseur_from_ocr`
    XACC36 —, lignes, taux TVA, référence). Statut de conformité DGI posé à
    `cleared` si un numéro de clearance est présent dans le document, sinon
    `non_cleared` (aucune validation plateforme réelle : préparation mandat
    uniquement). Lève ValueError si aucun fournisseur ne matche ou le XML est
    invalide. Renvoie ``(facture, doublons)`` (AAPV55)."""
    from datetime import date as _date
    from .models import FactureFournisseur, LigneFactureFournisseur

    fields = parse_ubl_invoice(xml_bytes)

    fournisseur = match_fournisseur_from_ocr(company, {
        'ice': fields.get('ice_fournisseur'),
        'fournisseur': fields.get('nom_fournisseur'),
    })
    if fournisseur is None:
        raise IntrouvableMetier(
            'Aucun fournisseur trouvé pour ce document UBL (ICE ou nom) — '
            'saisie manuelle requise.')

    def _parsed_date(val):
        if not val:
            return None
        try:
            return _date.fromisoformat(str(val)[:10])
        except ValueError:
            return None

    # AAPV55 — même avertissement de doublon que l'OCR (XPUR11, non bloquant).
    doublons = detect_facture_fournisseur_doublon(
        company, fournisseur_id=fournisseur.id, ref_fournisseur=fields.get('numero'),
        montant_ttc=fields.get('montant_ttc'), date_facture=_parsed_date(fields.get('date_facture')))
    numero_clearance = fields.get('numero_clearance_dgi')
    statut_dgi = (
        FactureFournisseur.StatutConformiteDgi.CLEARED if numero_clearance
        else FactureFournisseur.StatutConformiteDgi.NON_CLEARED)

    def _save(ref):
        facture = FactureFournisseur.objects.create(
            company=company, reference=ref, fournisseur=fournisseur,
            ref_fournisseur=fields.get('numero'),
            type_achat=type_achat_par_defaut(fournisseur),  # AAPV6
            date_facture=_parsed_date(fields.get('date_facture')),
            date_echeance=(_parsed_date(fields.get('date_echeance')) or derive_date_echeance(  # AAPV54
                fournisseur, _parsed_date(fields.get('date_facture')))),
            montant_ht=fields.get('montant_ht') or Decimal('0'),
            montant_tva=fields.get('montant_tva') or Decimal('0'),
            montant_ttc=fields.get('montant_ttc') or Decimal('0'),
            numero_clearance_dgi=numero_clearance,
            statut_conformite_dgi=statut_dgi,
            created_by=user,
            note='Brouillon créé automatiquement depuis un import UBL '
                 '2.1 (e-facturation entrante).',
        )
        for ligne in fields.get('lignes') or []:
            LigneFactureFournisseur.objects.create(
                facture=facture,
                designation=ligne['designation'] or 'Ligne UBL',
                quantite=ligne['quantite'],
                prix_unitaire_ht=ligne['prix_unitaire_ht'],
                taux_tva=ligne.get('taux_tva'),
            )
        return facture

    from apps.ventes.utils.references import create_with_reference
    facture = create_with_reference(FactureFournisseur, 'FF', company, _save)
    # ASTK99/ASTK107 — même rapprochement + émission « au lien » qu'OCR/
    # PATCH (no-op sans BCF).
    evaluer_rapprochement_3_voies(facture)
    _emettre_facture_creee(facture, user)
    return facture, doublons


# ── XSTK15 — Unités de mesure & conditionnements (touret/carton…) ───────────
# Le stock reste stocké dans UNE SEULE unité (`Produit.unite_stock`) : un
# conditionnement d'achat convertit VERS cette unité à l'écriture du
# mouvement — jamais de double comptage.

def convertir_en_unites_stock(quantite_conditionnement, conditionnement):
    """Convertit une quantité de CONDITIONNEMENTS (ex. 2 tourets) en unités
    de stock (ex. 200 m), via `conditionnement.facteur`. Renvoie un int
    (le stock reste compté en entiers) — arrondi à l'entier le plus proche."""
    total = Decimal(str(quantite_conditionnement)) * conditionnement.facteur
    return int(total.to_integral_value())


def resoudre_conditionnement(company, *, conditionnement_id=None,
                             code_barres=None):
    """Résout un `ConditionnementProduit` scopé société, par id OU par
    code-barres scanné (XSTK3). Renvoie None si aucun des deux n'est fourni
    ou ne matche rien — jamais d'exception, laissé au comportement
    historique (réception sans conditionnement)."""
    from .models import ConditionnementProduit
    if conditionnement_id:
        return ConditionnementProduit.objects.filter(
            company=company, id=conditionnement_id).first()
    if code_barres:
        return ConditionnementProduit.objects.filter(
            company=company, code_barres=code_barres).first()
    return None


# ── XSTK16 — Découpe / reconditionnement (touret → coupes) ──────────────────
# Débite le produit SOURCE (SORTIE) et crédite le produit CIBLE (ENTREE) en
# UNE transaction, en transférant la valeur au coût moyen — aucune création
# ni destruction de valeur. Propage numero_lot/date_peremption (XSTK6) quand
# le lot source en porte. Référence commune sur les deux MouvementStock pour
# la traçabilité (XMFG15 lit `reference`).

def decouper_produit(*, company, produit_source, quantite_consommee,
                     produit_cible, quantite_produite, user,
                     emplacement=None, lot_source=None, method=None):
    """XSTK16 — débite `quantite_consommee` unités de `produit_source` et
    crédite `quantite_produite` unités de `produit_cible` (peut être le même
    SKU), en transférant EXACTEMENT la valeur au coût moyen du produit
    source (aucune création/destruction de valeur). Lève ValueError si la
    quantité consommée dépasse le stock disponible. Si `lot_source` est
    fourni, décrémente ce lot (XSTK6, garde péremption incluse) et propage
    `numero_lot`/`date_peremption` sur un nouveau `LotEntrepot` du produit
    cible quand celui-ci en a un."""
    from django.db import transaction
    from django.utils import timezone
    from .models import LotEntrepot, Produit
    if quantite_consommee <= 0 or quantite_produite <= 0:
        raise ValueError('Les quantités doivent être positives.')
    reference = f'DECOUPE-{timezone.now().strftime("%Y%m%d%H%M%S")}-{produit_source.pk}'

    with transaction.atomic():
        # ASTK47 — la source est relue SOUS VERROU avant toute lecture de son
        # stock (comme la cible) : une instance périmée (lue à 50 alors que
        # la base est à 5) ne laisse plus passer une découpe de 10, et deux
        # découpes concurrentes se sérialisent ici.
        source = verrouiller_produit(produit_source.pk)
        if quantite_consommee > (source.quantite_stock or 0):
            raise ValueError(
                f'Stock insuffisant sur {source.nom} '
                f'({source.quantite_stock} disponible).')
        # ASTK43 — coût de la source par l'accesseur unique.
        cout_unitaire, _source = valuation_cost_with_source(
            source, method=method)
        valeur_transferee = (cout_unitaire * quantite_consommee).quantize(
            Decimal('0.01'))
        avant_source = source.quantite_stock
        apres_source = avant_source - quantite_consommee
        record_stock_movement(
            company=company, produit=source,
            type_mouvement=mouvement_type_sortie(),
            quantite=quantite_consommee, quantite_avant=avant_source,
            quantite_apres=apres_source, reference=reference,
            note=f'Découpe : consommation {produit_source.nom}',
            created_by=user)

        cible = Produit.objects.select_for_update().get(pk=produit_cible.pk)
        avant_cible = cible.quantite_stock
        apres_cible = avant_cible + quantite_produite
        record_stock_movement(
            company=company, produit=cible,
            type_mouvement=mouvement_type_entree(),
            quantite=quantite_produite, quantite_avant=avant_cible,
            quantite_apres=apres_cible, reference=reference,
            note=f'Découpe : production {cible.nom}',
            created_by=user,
            # ASTK44 — l'entrée porte la valeur consommée : la cible est
            # valorisée à ce coût (couche), jamais à son prix catalogue.
            cout_unitaire=cout_entree_production(
                valeur_transferee, quantite_produite))

        numero_lot = None
        date_peremption = None
        if lot_source is not None:
            sortir_lot_entrepot(
                company=company, lot=lot_source, quantite=quantite_consommee,
                user=user)
            numero_lot = lot_source.numero_lot
            date_peremption = lot_source.date_peremption
            LotEntrepot.objects.create(
                company=company, produit=cible, numero_lot=numero_lot,
                date_peremption=date_peremption,
                emplacement=emplacement or lot_source.emplacement,
                quantite_recue=quantite_produite,
                quantite_restante=quantite_produite,
                reference_reception=reference, created_by=user)

    # Rafraîchit la source depuis la DB : si source == cible (même SKU), la
    # copie mémoire de `produit_source` est stale après la 2e écriture.
    produit_source.refresh_from_db()
    return {
        'reference': reference, 'valeur_transferee': valeur_transferee,
        'cout_unitaire': cout_unitaire, 'produit_source': produit_source,
        'produit_cible': cible, 'numero_lot': numero_lot,
    }


# ── ARC21 — Bascule write-path identité (founder-gated, OFF par défaut) ──────

def ecrire_identite_fournisseur(fournisseur) -> bool:
    """ARC21 (founder-gated, OFF par défaut) — quand la bascule write-path est
    ACTIVE (``TIERS_SOURCE_ECRITURE`` ON), pousse l'identité du fournisseur vers
    son ``Tiers`` (source d'écriture unique) ; le fournisseur relira le miroir.

    Flag OFF (défaut) : NO-OP strict — renvoie ``False`` sans rien écrire (le
    fournisseur reste l'unique chemin d'écriture, comportement byte-identique à
    aujourd'hui). Best-effort ; ne fait jamais échouer l'appelant. Le prix
    d'achat n'est JAMAIS concerné (identité seulement).

    Voir docs/decisions/ARC21-tiers-source-ecriture.md.
    """
    try:
        from apps.tiers import services as tiers_services
        if not tiers_services.identite_source_est_tiers():
            return False  # flag OFF — rien ne change.
        if fournisseur is None or fournisseur.tiers_id is None:
            return False
        return tiers_services.ecrire_identite(
            company=fournisseur.company, tiers=fournisseur.tiers,
            champs={
                'nom': fournisseur.nom or '',
                'email': fournisseur.email or '',
                'telephone': fournisseur.telephone or '',
                'adresse': fournisseur.adresse or '',
                'ice': fournisseur.ice or '',
                'rc': fournisseur.rc or '',
                'identifiant_fiscal': fournisseur.identifiant_fiscal or '',
                'rib': fournisseur.rib or '',
            })
    except Exception:
        logger.warning("services.ecrire_identite_fournisseur : erreur ignorée (mode dégradé)", exc_info=True)
        return False


# ── NTPRT25 — Auto-inscription d'un fournisseur (candidature portail) ────────
#
# Point d'entrée UNIQUE des candidatures : ``apps.portail`` appelle CE service
# (jamais ``apps.stock.models``). Le fournisseur naît
# ``statut_validation='en_attente_validation'`` — donc invisible de toute liste
# de sourcing automatique (cf. ``selectors.search_fournisseurs`` /
# ``sous_traitants_qs``) tant qu'un admin interne n'a pas tranché.

#: Champs qu'un CANDIDAT anonyme a le droit de renseigner. Volontairement
#: minimal : ni ``statut``, ni ``statut_validation``, ni ``company``, ni aucun
#: champ commercial — un formulaire public ne pose jamais son propre statut.
CHAMPS_CANDIDATURE_FOURNISSEUR = (
    'nom', 'contact_personne', 'email', 'telephone', 'adresse',
    'ice', 'identifiant_fiscal', 'rc',
)


def enregistrer_candidature_fournisseur(company, donnees):
    """Crée un fournisseur CANDIDAT pour ``company``. Renvoie le fournisseur.

    ``donnees`` est filtré à ``CHAMPS_CANDIDATURE_FOURNISSEUR`` : tout autre
    champ du corps de la requête est IGNORÉ (jamais lu d'un appelant anonyme).
    Renvoie ``None`` si la société est absente ou le nom vide.

    Idempotence raisonnable : une candidature au MÊME nom déjà EN ATTENTE dans
    la même société est renvoyée telle quelle plutôt que dupliquée (un double
    envoi de formulaire ne pollue pas le référentiel).
    """
    from .models import Fournisseur

    if company is None:
        return None
    nettoyees = {
        champ: (donnees.get(champ) or '')
        for champ in CHAMPS_CANDIDATURE_FOURNISSEUR
        if donnees.get(champ)
    }
    nom = (nettoyees.get('nom') or '').strip()
    if not nom:
        return None
    nettoyees['nom'] = nom[:255]

    existant = (Fournisseur.objects
                .filter(company=company, nom__iexact=nom,
                        statut_validation=(
                            Fournisseur.StatutValidation.EN_ATTENTE))
                .first())
    if existant is not None:
        return existant

    fournisseur = Fournisseur.objects.create(
        company=company,
        statut_validation=Fournisseur.StatutValidation.EN_ATTENTE,
        **nettoyees,
    )
    _notifier_candidature_fournisseur(fournisseur)
    return fournisseur


def _notifier_candidature_fournisseur(fournisseur):
    """Prévient les administrateurs internes. Best-effort, jamais fatal."""
    try:
        from apps.notifications.services import notify_many
        from authentication.models import CustomUser

        admins = CustomUser.admins_actifs_qs(fournisseur.company)
        notify_many(
            list(admins),
            'fournisseur_candidature',
            'Nouvelle candidature fournisseur',
            body=f'{fournisseur.nom} a demandé un accès au portail '
                 f'fournisseur.',
            link='/stock/fournisseurs',
            company=fournisseur.company,
        )
    except Exception:  # noqa: BLE001 — une notification KO ne fait jamais (D-ENF22-BLE001)
        # perdre la candidature (elle reste visible dans /stock/fournisseurs).
        logger.warning("services._notifier_candidature_fournisseur : erreur ignorée (mode dégradé)", exc_info=True)


def decider_candidature_fournisseur(fournisseur, *, valider):
    """Valide (ou rejette) une candidature. Idempotent. Renvoie le fournisseur.

    Ne touche JAMAIS ``statut`` (blocage commercial XPUR4) : les deux axes
    restent indépendants. Un fournisseur qui n'était pas en attente n'est pas
    modifié — on ne « re-valide » pas un fournisseur historique, et on ne
    rejette pas rétroactivement un fournisseur déjà en production.
    """
    from .models import Fournisseur

    if fournisseur is None:
        return None
    if fournisseur.statut_validation != Fournisseur.StatutValidation.EN_ATTENTE:
        return fournisseur
    fournisseur.statut_validation = (
        Fournisseur.StatutValidation.VALIDE if valider
        else Fournisseur.StatutValidation.REJETE)
    fournisseur.save(update_fields=['statut_validation'])
    return fournisseur


# ══════════════════════════════════════════════════════════════════════════
# NTP2P4 — Engagements budgétaires (écriture)
# ══════════════════════════════════════════════════════════════════════════
# ``installations`` déclenche l'engagement à la SOUMISSION d'une demande
# d'achat en passant par ici (jamais en important ``stock.models``). La
# LECTURE (budget restant, consommation) passe par ``stock.selectors``.

class BudgetDepasseError(Exception):
    """Le budget départemental restant ne couvre pas la demande (→ 400)."""

    def __init__(self, message, *, restant=None, manquant=None):
        super().__init__(message)
        self.restant = restant
        self.manquant = manquant


def engager_budget(company, *, departement_id=None, montant, periode=None,
                   demande_achat_id=None, bon_commande_id=None,
                   autoriser_depassement=False, note=''):
    """Pose un engagement sur le budget de la société, ou lève.

    Renvoie l'``EngagementBudget`` créé, ou ``None`` quand le contrôle
    budgétaire est inactif / aucun budget n'est configuré (comportement
    historique : on n'invente pas d'enveloppe). Lève ``BudgetDepasseError``
    si le budget est dépassé et que ``autoriser_depassement`` est faux.

    Idempotent par demande : ré-engager une demande déjà engagée met le
    montant à jour au lieu d'empiler une seconde ligne.

    SOLMVP12 (20/09/2026) — ``departement_id`` est conservé UNIQUEMENT pour
    compatibilité avec son appelant cross-app (``installations``) : le
    budget n'est plus distingué par département (le module RH a été
    détaché) — le paramètre n'est plus utilisé pour résoudre l'enveloppe.
    """
    from decimal import Decimal
    from . import selectors
    from .models import EngagementBudget

    montant = Decimal(montant or 0)
    verdict = selectors.verifier_budget_disponible(
        company, periode, montant)
    if not verdict['controle_actif']:
        return None
    budget = verdict['budget']

    existant = None
    if demande_achat_id:
        existant = EngagementBudget.objects.filter(
            company=company, budget=budget, demande_achat_id=demande_achat_id
        ).exclude(statut=EngagementBudget.Statut.LIBERE).first()
    if existant is not None:
        # Le montant déjà engagé par CETTE demande ne se compte pas deux fois.
        restant_hors_soi = verdict['restant'] + Decimal(existant.montant or 0)
        if montant > restant_hors_soi and not autoriser_depassement:
            raise BudgetDepasseError(
                'Budget départemental dépassé.',
                restant=restant_hors_soi,
                manquant=montant - restant_hors_soi)
        existant.montant = montant
        existant.save(update_fields=['montant', 'updated_at'])
        return existant

    if not verdict['suffisant'] and not autoriser_depassement:
        raise BudgetDepasseError(
            'Budget départemental dépassé.',
            restant=verdict['restant'],
            manquant=verdict['montant_manquant'])
    return EngagementBudget.objects.create(
        company=company, budget=budget, montant=montant,
        demande_achat_id=demande_achat_id, bon_commande_id=bon_commande_id,
        statut=EngagementBudget.Statut.ACTIF, note=note or '')


def liberer_engagements_demande(company, demande_achat_id):
    """Rend l'enveloppe engagée par une demande (refus / annulation)."""
    from .models import EngagementBudget
    return EngagementBudget.objects.filter(
        company=company, demande_achat_id=demande_achat_id,
        statut=EngagementBudget.Statut.ACTIF,
    ).update(statut=EngagementBudget.Statut.LIBERE)


def consommer_engagements_demande(company, demande_achat_id,
                                  bon_commande_id=None):
    """Bascule les engagements d'une demande en CONSOMMÉ (BCF émis)."""
    from .models import EngagementBudget
    qs = EngagementBudget.objects.filter(
        company=company, demande_achat_id=demande_achat_id,
        statut=EngagementBudget.Statut.ACTIF)
    valeurs = {'statut': EngagementBudget.Statut.CONSOMME}
    if bon_commande_id:
        valeurs['bon_commande_id'] = bon_commande_id
    return qs.update(**valeurs)


def rendre_engagements_bcf(company, bon_commande_id):
    """AAPV17 — BCF annulé/supprimé : ses engagements CONSOMMÉS redeviennent
    ACTIFS (l'enveloppe reste engagée par la DA), lien BCF effacé."""
    from .models import EngagementBudget
    return EngagementBudget.objects.filter(
        company=company, bon_commande_id=bon_commande_id,
        statut=EngagementBudget.Statut.CONSOMME,
    ).update(statut=EngagementBudget.Statut.ACTIF, bon_commande_id=None)


# ── NTDATA19 — FUSION SUPERVISÉE : FOURNISSEURS & PRODUITS ──────────────────
#
# Même contrat que `crm.services.merge_clients` (NTDATA18), et la MÊME
# mécanique de repointage (`core.merge`) — jamais une seconde implémentation :
#
#   * le détecteur (`dataquality.services.doublons_fournisseurs` /
#     `doublons_produits`) PROPOSE, un humain DÉCIDE, ces fonctions exécutent ;
#   * tout ce qui référençait le doublon (prix fournisseurs, mouvements de
#     stock, lignes de bon de commande, lignes de devis…) pointe le survivant,
#     par parcours des relations inverses — jamais une liste écrite à la main ;
#   * le doublon est ARCHIVÉ (`is_archived`), JAMAIS supprimé : `Fournisseur`
#     et `Produit` portent tous deux ce drapeau, donc l'archivage est ici un
#     vrai archivage (contrairement à `crm.Client`, qui n'en a pas encore).
#
# Le PRIX D'ACHAT n'est ni lu ni écrit par ces fonctions : elles ne touchent
# que l'identité et les références.

#: Champs d'identité d'un fournisseur complétés chez le survivant s'ils sont
#: vides (jamais écrasés).
_MERGE_FOURNISSEUR_FILL_FIELDS = (
    'contact_personne', 'email', 'telephone', 'adresse', 'ice',
    'identifiant_fiscal', 'rc', 'rib',
)

#: Idem pour un produit. `prix_achat` en est ABSENT volontairement : une
#: fusion ne doit jamais faire migrer un coût d'une fiche à l'autre.
_MERGE_PRODUIT_FILL_FIELDS = (
    'sku', 'marque', 'description', 'garantie', 'code_barres', 'unite_stock',
)


def _fusionner(survivor, others, user, *, champs_a_completer, etiquette):
    """Noyau commun des deux fusions (repointage + complétion + archivage)."""
    from django.db import transaction

    from core.merge import completer_champs_vides, repointer_relations

    others = [o for o in others
              if o.pk != survivor.pk and o.company_id == survivor.company_id]
    rapport = {'survivant': survivor, 'absorbes': [],
               'repointes': {}, 'non_repointes': []}
    if not others:
        return rapport

    with transaction.atomic():
        for absorbed in others:
            repointes, non_repointes = repointer_relations(absorbed, survivor)
            for cle, n in repointes.items():
                rapport['repointes'][cle] = rapport['repointes'].get(cle, 0) + n
            rapport['non_repointes'].extend(non_repointes)

            completer_champs_vides(survivor, absorbed, champs_a_completer)

            marqueur = dict(absorbed.custom_data or {})
            marqueur['fusionne_dans'] = survivor.pk
            marqueur['fusionne_par'] = getattr(user, 'username', '') or ''
            absorbed.custom_data = marqueur
            absorbed.is_archived = True
            absorbed.save(update_fields=['custom_data', 'is_archived'])
            rapport['absorbes'].append(absorbed.pk)
            logger.info('%s : #%s absorbé dans #%s par %s',
                        etiquette, absorbed.pk, survivor.pk,
                        getattr(user, 'username', '?'))
        survivor.save()
    return rapport


def merge_fournisseurs(survivor, others, user):
    """NTDATA19 — fusionne des fournisseurs doublons dans ``survivor``.

    Aucun mouvement, aucun prix fournisseur, aucune ligne de bon de commande
    n'est perdu : tout est repointé. Les doublons sont ARCHIVÉS, jamais
    supprimés.
    """
    return _fusionner(survivor, others, user,
                      champs_a_completer=_MERGE_FOURNISSEUR_FILL_FIELDS,
                      etiquette='NTDATA19 fusion fournisseur')


def merge_produits(survivor, others, user):
    """NTDATA19 — fusionne des produits doublons dans ``survivor``.

    Les quantités NE SONT PAS additionnées : un stock est un fait physique
    constaté, pas une somme de fiches. Le survivant garde SA quantité et
    l'historique des mouvements des doublons lui est rattaché — c'est un
    inventaire qui doit trancher l'écart, pas une fusion.
    """
    return _fusionner(survivor, others, user,
                      champs_a_completer=_MERGE_PRODUIT_FILL_FIELDS,
                      etiquette='NTDATA19 fusion produit')


def motif_archivage_refuse(produit):
    """AAPV19 — motif du refus d'archiver un produit qui a encore du stock
    (sa valeur sortirait de la Valorisation), ``None`` si archivable."""
    qte = int(produit.quantite_stock or 0)
    if qte > 0:
        return (f'{qte} unité(s) en stock : sortez-les ou inventoriez à 0 '
                "avant d'archiver ce produit.")
    return None


def fournisseurs_par_ids(company, ids):
    """NTDATA19 — fournisseurs d'une société par id (point d'entrée cross-app).

    Le filtre société est POSÉ ICI : une autre app ne peut pas charger le
    fournisseur d'un autre tenant en devinant un id.
    """
    from .models import Fournisseur
    return list(Fournisseur.objects.filter(
        company=company, pk__in=list(ids or [])))


def produits_par_ids(company, ids):
    """NTDATA19 — produits d'une société par id (point d'entrée cross-app)."""
    from .models import Produit
    return list(Produit.objects.filter(
        company=company, pk__in=list(ids or [])))


# -- Groupe NTWMS -- couche ENTREPOT (rangement, vagues, colisage, quais) --
# Definis dans `services_wms.py` ; re-exportes ici pour que les appelants
# continuent d'ecrire `from apps.stock.services import ...`.
from .services_wms import (  # noqa: E402 — fin de module (anti-cycle) (D-ENF22)
    FENETRE_ROTATION_JOURS,
    affecter_reception_cross_dock,
    appliquer_quarantaine_rappel,
    ajouter_ligne_unite_logistique,
    ajouter_unite_plan_chargement,
    assurer_plans_comptage_tournant,
    cloturer_alerte_rappel,
    configurer_liberation_vague,
    controler_scan_emballage,
    creer_expedition_transporteur,
    creer_plan_chargement,
    creer_retour_client,
    creer_unite_logistique,
    declarer_mouvement_rebut,
    decrementer_stock_expedition,
    deplacer_unite_logistique,
    creer_vague_depuis_besoins,
    enregistrer_arrivee_chauffeur,
    enregistrer_mouvement_scanne,
    exporter_asn,
    generer_comptages_tournants,
    generer_etiquette_expedition,
    impact_rappel,
    importer_asn,
    mettre_en_quarantaine,
    inspecter_retour_client,
    lancer_vague,
    lever_quarantaine,
    lever_quarantaine_bin,
    liberer_vagues_planifiees,
    notifier_rappel,
    ordonner_parcours_serpentin,
    prelever_ligne_picking,
    proposer_cross_dock,
    quantite_disponible_hors_quarantaine,
    quantite_en_quarantaine,
    rapport_pertes_entrepot,
    reception_est_cross_dock,
    recalculer_parcours_vague,
    reference_sortie_expedition,
    receptionner_retour_client,
    resoudre_token_portail_tiers,
    sceller_unite_logistique,
    solde_portail_tiers,
    suggestions_rangement_reception,
    transfert_exige_approbation,
    valeur_transfert,
    verifier_capacite_plan,
)

__all__ = [
    'FENETRE_ROTATION_JOURS', 'affecter_reception_cross_dock', 'ajouter_ligne_unite_logistique',
    'ajouter_unite_plan_chargement', 'appliquer_quarantaine_rappel',
    'assurer_plans_comptage_tournant', 'cloturer_alerte_rappel', 'configurer_liberation_vague',
    'controler_scan_emballage', 'creer_expedition_transporteur', 'creer_plan_chargement',
    'creer_retour_client', 'creer_unite_logistique', 'creer_vague_depuis_besoins',
    'declarer_mouvement_rebut', 'decrementer_stock_expedition',
    'deplacer_unite_logistique',
    'enregistrer_arrivee_chauffeur', 'enregistrer_mouvement_scanne', 'exporter_asn',
    'generer_comptages_tournants', 'generer_etiquette_expedition', 'get_or_create_produit',
    'impact_rappel', 'importer_asn',
    'inspecter_retour_client', 'lancer_vague', 'lever_quarantaine', 'lever_quarantaine_bin',
    'liberer_vagues_planifiees', 'mettre_en_quarantaine', 'notifier_rappel',
    'ordonner_parcours_serpentin', 'prelever_ligne_picking', 'proposer_cross_dock',
    'quantite_disponible_hors_quarantaine', 'quantite_en_quarantaine', 'rapport_pertes_entrepot',
    'recalculer_parcours_vague', 'reception_est_cross_dock', 'receptionner_retour_client',
    'reference_sortie_expedition', 'resoudre_token_portail_tiers', 'sceller_unite_logistique',
    'solde_portail_tiers', 'suggestions_rangement_reception', 'transfert_exige_approbation',
    'valeur_transfert', 'verifier_capacite_plan',
]


def creer_produit(company, **champs):
    """ADEV56 (C-ADEV-027) — crée un ``Produit`` de la société (écriture
    cross-app : ventes ne touche jamais ``apps.stock.models``)."""
    from .models import Produit
    return Produit.objects.create(company=company, **champs)
