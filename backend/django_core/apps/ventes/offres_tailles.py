"""TAILLES (ordre fondateur, 26/08/2026) — Éco / Recommandé / Max.

LES TROIS TAILLES D'INSTALLATION EXPLORABLES, dérivées du MÊME moteur que le
reste de la page client, servies dans leurs deux variantes ``sans`` / ``avec``
batterie pour qu'UNE bascule au-dessus des cartes les recalcule toutes les
trois sans le moindre aller-retour réseau.

CE QUE CE MODULE N'EST PAS. Ce n'est pas un devis, ni une variante de devis
(:class:`~apps.ventes.models.Devis` ``variante_de`` / ``variante_tier``, qui
crée un vrai brouillon), ni un second optimiseur. C'est une couche
d'EXPLORATION : elle ne crée aucun devis, ne touche aucune ligne, aucun total,
aucun statut (règle #4). Le devis officiel reste la seule source contractuelle.

LES TROIS DÉFINITIONS, ET POURQUOI ELLES NE PEUVENT PAS DÉRIVER.

* **Recommandé** = LE DEVIS. Ses nombres ne sont pas recalculés : ils sont
  REPRIS des valeurs DÉJÀ SERVIES à la page (``build_quote_data``). C'est la
  discipline du palier ``retenu`` de l'échelle batterie, et la parade à
  l'incident « 21 contre 22 » : deux calculs voisins, deux arrondis, deux
  chiffres pour la même chose. Un seul calcul, une seule vérité.
* **Éco** = le point de MEILLEUR PAYBACK du balayage moteur, lu par
  :func:`~apps.ventes.dimensionnement.point_depart_meilleur_payback` — la
  FONCTION MÊME dont ``choisir_recommandation`` fait son point de départ. Les
  deux ne peuvent donc jamais désigner deux tailles différentes.
* **Max** = la plus grande taille admissible : LA CONTENANCE RÉELLE DU TOIT
  quand le devis porte un calepinage (:func:`~apps.ventes.calepinage_options.
  capacite_toit_du_devis` — panneaux conservés + extension maximale PROUVÉE à
  l'intérieur du polygone réel), sinon la dernière taille éligible du balayage,
  qui porte déjà ses propres bornes (facteur falaise, ``MAX_PANNEAUX_BALAYAGE``),
  PLAFONNÉE par le mur physique du tracé client (:func:`~apps.ventes.
  dimensionnement.plafond_physique_du_devis` — aire ÷ empreinte d'un panneau).
  Jamais un panneau au-delà d'une borne physique.

  ET LE COMPTE DESSINÉ NE LA PINCE PLUS (28/08/2026) : un devis AUTOMATIQUE
  naît avec un layout CONTOUR-SEUL dont ``result.panels`` n'est que la cible
  VENDUE. Rien n'y étant mesurable, le lire comme un plafond de toit effondrait
  Max sur Recommandé sur TOUS les devis automatiques — et court-circuitait en
  prime le repli « dernière taille éligible ».

  ELLE NE S'ANCRE PLUS SUR ``plafond_toit_du_devis`` (26/08/2026, devis live
  test15) : cette fonction rend le nombre de panneaux DESSINÉS par le
  commercial. Recommandé étant resynchronisé sur ce même dessin, Max valait
  Recommandé sur TOUT devis calepiné — la troisième carte s'effondrait
  toujours. Le dessiné reste la bonne cible pour la resynchronisation ; il n'a
  jamais été la contenance.

CONVERGENCE : quand deux tailles désignent le même champ (l'optimum EST déjà
le devis, ou le toit est déjà saturé), la liste COLLAPSE — deux cartes, voire
une. JAMAIS une taille intermédiaire fabriquée pour remplir un troisième
emplacement.

OMISSION PLUTÔT QUE SUBSTITUTION. Chaque champ de carte est facultatif,
exactement comme les ``_card_if`` du PDF : sans donnée réelle, le champ est
OMIS — jamais un zéro, jamais un forfait. Une carte peut être plus pauvre
qu'une autre ; c'est la vérité de ce devis-là.

LA BANQUE EST TOUJOURS CELLE DU DEVIS (BATHOMO, fondateur 26/08/2026) : le
module vient des LIGNES du devis (:func:`~apps.ventes.dimensionnement.
module_batterie_du_devis`), la banque est HOMOGÈNE, et elle grandit en N
modules de CE calibre — jamais un re-choix catalogue qui basculerait vers un
autre calibre en cours d'échelle.

CE MODULE N'ÉCRIT RIEN sur le chemin de LECTURE et ne lève JAMAIS depuis
:func:`offres_tailles_publique`. Les seules écritures sont celles que le
vendeur demande explicitement (:func:`enregistrer_config`,
:func:`regenerer_taille`), et elles ne touchent QUE
``Devis.offres_tailles_config``.

Contrat partagé : ``apps/ventes/contract_samples/offres_tailles.json``.
"""
from __future__ import annotations

import logging
import math

from django.utils import timezone

# D-ENF-ARRONDI-PDF (30/10/2026) — MÊME arrondi d'affichage que le moteur (moitié vers le haut, niveau 6).
from .quote_engine.montants import arrondi_affichage

logger = logging.getLogger(__name__)

#: Les trois clés, dans l'ordre d'affichage (Éco → Recommandé → Max).
CLES = ('eco', 'recommande', 'max')

#: Le titre FR de chaque taille (noms approuvés par le fondateur).
TITRES = {'eco': 'Éco', 'recommande': 'Recommandé', 'max': 'Max'}

#: Les rôles de composition, regroupés en FAMILLES. ANTICOPIE : la comparaison
#: « ce qui change » entre deux tailles ne nomme que des familles — jamais un
#: calibre, jamais une quantité de nomenclature. Un rôle inconnu (le jour où le
#: catalogue en référence un) tombe dans ``None`` et n'est cité nulle part,
#: plutôt que reclassé de force dans une famille voisine.
_FAMILLES = {
    'panneau': 'panneau',
    'onduleur_reseau': 'onduleur',
    'onduleur_hybride': 'onduleur',
    # STKCAT2 — troisième famille d'onduleur : MÊME famille « onduleur »,
    # sinon un devis site isolé n'aurait cité aucun onduleur dans la
    # comparaison de tailles.
    'onduleur_offgrid': 'onduleur',
    'batterie': 'batterie',
    # STKCAT2 — rôle générique + ses deux alias dépréciés, même famille.
    'structure': 'structure',
    'structure_acier': 'structure',   # déprécié (alias)
    'structure_alu': 'structure',     # déprécié (alias)
    'socle': 'structure',
    'cable_dc': 'cablage',
    'cable_terre': 'cablage',
    'tableau': 'protections',
    'smart_meter': 'accessoires',
    'wifi_dongle': 'accessoires',
    'accessoires': 'accessoires',
    'installation': 'services',
    'transport': 'services',
    'suivi': 'services',
}

#: Les familles dont la page publie la MARQUE et le MODÈLE. Les marques sont
#: TOUJOURS affichées (décision fondateur) ; la carte reste néanmoins courte —
#: le client compare trois installations, pas trois nomenclatures.
_FAMILLES_MATERIEL = ('panneau', 'onduleur', 'batterie')

#: Ordre de tri des rôles pour ``materiel`` (le panneau d'abord, comme le PDF).
_ORDRE_MATERIEL = {'panneau': 0, 'onduleur': 1, 'batterie': 2}

#: LES SEULES ENTRÉES qu'un vendeur peut écrire sur une taille.
#: Tout le reste est DÉRIVÉ, donc réestampillé par le moteur à chaque lecture.
CHAMPS_CONFIG = ('nb_panneaux', 'batterie_nb_modules', 'equipements')

#: LES NOMBRES DÉRIVÉS — refusés en 400 par le sérialiseur, jamais ignorés en
#: silence. C'est la règle « zéro chiffre inventé » rendue STRUCTURELLE : il
#: n'existe aucun chemin par lequel un prix, une économie ou un payback tapé à
#: la main puisse entrer dans le stockage, donc aucun par lequel il puisse
#: ressortir sur une page client. Un refus BRUYANT vaut mieux qu'un champ
#: silencieusement ignoré : le vendeur qui essaie apprend la règle.
CHAMPS_DERIVES = (
    'prix_ttc', 'prix_par_kwc_ttc', 'economie_annuelle_mad', 'payback_annees',
    'couverture_pct', 'taux_autoconsommation_pct', 'production_annuelle_kwh',
    'economies_cumulees_25_ans_mad', 'puissance_kwc', 'capacite_utile_kwh',
    'capacite_nominale_kwh', 'batterie', 'materiel', 'familles', 'familles_diff', 'toit_ok',
    'est_le_devis', 'recommande', 'titre',
)


# ════════════════════════════════════════════════════════════════════════════
# Petits lecteurs — tolérants, jamais un chiffre fabriqué
# ════════════════════════════════════════════════════════════════════════════

def _num(valeur, defaut=0.0):
    """Flottant tolérant : ``None``/illisible ⇒ ``defaut`` (jamais une levée)."""
    if valeur is None:
        return defaut
    try:
        return float(valeur)
    except (TypeError, ValueError):
        return defaut


def _positif(valeur):
    """La valeur en flottant si elle est STRICTEMENT positive, sinon ``None``.

    C'est le filtre d'OMISSION : un zéro n'est pas une mesure, c'est l'absence
    de mesure. Le champ disparaît de la carte plutôt que d'afficher « 0 ».
    """
    nombre = _num(valeur, 0.0)
    return nombre if nombre > 0 else None


def _palier_devis(prix):
    """ARRONDI-100 — le prix d'une taille explorée ramené au palier de
    ``PAS_ARRONDI_DEVIS`` inférieur, comme le total de tout devis
    (``selectors._absorber_arrondi``) : une carte Éco/Max ne peut pas annoncer
    des centimes quand l'offre officielle d'à côté finit par deux zéros. Un
    prix sous le palier (ou absent) passe tel quel."""
    if prix is None:
        return None
    from apps.ventes.domain.argent import PAS_ARRONDI_DEVIS
    pas = float(PAS_ARRONDI_DEVIS)
    return math.floor(prix / pas) * pas if prix >= pas else prix


def _pct(fraction):
    """Une fraction [0,1] du moteur en POURCENTAGE affichable, ou ``None``.

    ``0.0`` est légitime ici (une couverture réellement nulle est une
    information), mais ``None`` reste ``None`` : le moteur n'a pas répondu.
    """
    if fraction is None:
        return None
    return round(_num(fraction) * 100.0, 1)


def _payback(cout, economie):
    """Payback simple, ou ``None`` quand il n'est pas chiffrable.

    MÊME formule que l'échelle de paliers, et MÊME base : le coût passé ici est
    DÉJÀ remisé, donc le payback affiché correspond au prix affiché. Sans cela,
    la carte annoncerait un prix remisé et un retour calculé sur le catalogue.
    """
    return (None if cout is None or economie is None or cout <= 0 or economie <= 0
            else arrondi_affichage(cout / economie, 2))


def _payback_publie(cout, economie, *, stockage=False, part_batterie=None,
                    cout_onduleur_ttc=None, battery_roundtrip=None):
    """AMOT29 — le payback PUBLIÉ d'une carte : ``pricing.payback_publiable``
    (cashflow 25 ans, la définition du PDF), ``None`` s'il n'est pas
    chiffrable ou si l'option n'est jamais remboursée sur l'horizon."""
    if cout is None or economie is None or cout <= 0 or economie <= 0:
        return None
    try:
        from .quote_engine.pricing import payback_publiable
        return payback_publiable(
            cout, economie, stockage=stockage, part_batterie=part_batterie,
            cout_onduleur_ttc=cout_onduleur_ttc,
            battery_roundtrip=battery_roundtrip)['payback_years']
    except Exception:  # noqa: BLE001 — un payback indisponible s'omet (D-ENF22-BLE001)
        logger.warning('payback publiable indisponible', exc_info=True)
        return None


def _prix_par_kwc(prix_ttc, kwc):
    """Le prix au kWc TTC, arrondi COMME le moteur de rendu l'arrondit.

    ``quote_engine.builder`` calcule ``round(total / kwc)`` (un entier de MAD)
    et le PDF l'imprime tel quel. On reprend la MÊME expression pour que la
    carte et le PDF ne puissent pas afficher deux valeurs à une unité près —
    la page ne crée pas une seconde surface d'arrondi.
    """
    if not prix_ttc or not kwc or kwc <= 0:
        return None
    return float(arrondi_affichage(prix_ttc / kwc))


# ════════════════════════════════════════════════════════════════════════════
# Le matériel d'une carte — marque, modèle, garantie DE LA FICHE
# ════════════════════════════════════════════════════════════════════════════

def _garantie_ans(produit):
    """La garantie en ANNÉES, LUE SUR LA FICHE du produit, ou ``None``.

    RÈGLE DE LA FICHE SEULEMENT (``_gar_de_la_fiche`` du moteur de rendu) : la
    garantie affichée vient de ``stock.Produit.garantie_mois`` et de nulle part
    ailleurs. Pas de fiche ⇒ pas de garantie affichée — jamais une durée
    « standard » supposée, jamais une promesse que personne n'a signée.

    Moins de douze mois ⇒ ``None`` : la carte parle en années, et « 0 an »
    serait un mensonge sur une garantie de six mois.
    """
    mois = _num(getattr(produit, 'garantie_mois', None), 0.0)
    return None if mois < 12 else int(mois // 12)


def _materiel_de_composition(lignes, roles, substitutions=None):
    """``[{role, famille, marque, modele, garantie_ans}]`` pour les 3 familles.

    Chaque champ est OMIS quand il n'existe pas réellement : un produit sans
    marque renseignée n'invente pas de marque, un produit sans fiche de
    garantie n'affiche pas de garantie. Le ``modele`` est la DÉSIGNATION
    catalogue de la ligne — c'est le nom que le client lit sur son devis.

    ``substitutions`` — LA CARTE DOIT NOMMER CE QU'ELLE FACTURE. Quand le
    vendeur a remplacé un produit sur cette taille, c'est le REMPLAÇANT qui
    donne la marque, le modèle et la garantie : afficher le produit du moteur
    à côté du prix du remplaçant décrirait une installation qui n'existe pas.
    """
    substitutions = substitutions or {}
    materiel, deja_vues = [], set()
    for index, ligne in enumerate(lignes or []):
        role = roles[index] if index < len(roles or ()) else None
        famille = _FAMILLES.get(role)
        if famille not in _FAMILLES_MATERIEL or famille in deja_vues:
            continue
        deja_vues.add(famille)
        remplacant = substitutions.get(role)
        produit = remplacant if remplacant is not None else getattr(
            ligne, 'produit', None)
        entree = {'role': role, 'famille': famille}
        marque = (getattr(produit, 'marque', '') or '').strip()
        if marque:
            entree['marque'] = marque
        modele = (getattr(produit, 'nom', '') or '').strip() \
            if remplacant is not None \
            else (getattr(ligne, 'designation', '') or '').strip()
        if modele:
            entree['modele'] = modele
        garantie = _garantie_ans(produit)
        if garantie is not None:
            entree['garantie_ans'] = garantie
        materiel.append(entree)
    materiel.sort(key=lambda e: _ORDRE_MATERIEL.get(e['famille'], 9))
    return materiel


def _materiel_du_devis(devis, variante):
    """``(materiel, tout_classe)`` lu sur les LIGNES RÉELLES (carte Recommandé).

    La carte Recommandé ne recompose rien : elle lit ce que le client achète,
    POUR LA VARIANTE DEMANDÉE (lignes communes + lignes de cette option).

    ``tout_classe`` dit si CHAQUE ligne a pu être rattachée à un rôle
    catalogue. À ``False``, l'appelant s'interdit de publier « ce qui change » :
    une famille manquée côté référence ferait accuser les autres tailles d'un
    ajout ou d'un retrait imaginaire.
    """
    from apps.ventes.domain.dimensionnement_devis import lignes_vendues_de_l_option
    admises = ('', 'sans') if variante == 'sans' else ('', 'avec')
    materiel, deja_vues, tout_classe = [], set(), True
    # AMOT31 — VENDUES, de CETTE option par la règle des paniers (T4-X4-004).
    for ligne in lignes_vendues_de_l_option(devis, variante):
        # L-2OPT — LA VARIANTE DÉCIDE. Un devis à deux options porte les lignes
        # des DEUX (onduleur réseau côté « sans », onduleur hybride + batterie
        # côté « avec ») plus les lignes communes. Les lire toutes faisait
        # nommer l'onduleur RÉSEAU sur la carte « avec » (première ligne
        # rencontrée) et lister la BATTERIE sur la carte « sans » — deux
        # descriptions fausses de la même page. C'est la discipline que
        # ``_compter_modules_du_devis`` et ``facteur_remise_du_devis``
        # appliquent déjà ; elle manquait ici.
        if (getattr(ligne, 'variante', '') or '') not in admises:
            continue
        designation = (getattr(ligne, 'designation', '') or '').strip()
        if not designation:
            continue
        role = _role_de_la_ligne(designation, ligne, devis)
        if role is None:
            tout_classe = False
            continue
        famille = _FAMILLES.get(role)
        if famille not in _FAMILLES_MATERIEL or famille in deja_vues:
            continue
        deja_vues.add(famille)
        entree = {'role': role, 'famille': famille, 'modele': designation}
        produit = getattr(ligne, 'produit', None)
        marque = (getattr(produit, 'marque', '') or '').strip()
        if marque:
            entree['marque'] = marque
        garantie = _garantie_ans(produit)
        if garantie is not None:
            entree['garantie_ans'] = garantie
        materiel.append(entree)
    materiel.sort(key=lambda e: _ORDRE_MATERIEL.get(e['famille'], 9))
    return materiel, tout_classe


def _role_de_la_ligne(designation, ligne=None, devis=None):
    """Le RÔLE catalogue d'une désignation de ligne, ou ``None``.

    Lecteurs en aval (fondateur 24/11/2026) — avec ``ligne`` : le rôle RANGÉ
    sur la ligne à son écriture d'abord (``domain.classe_ligne.role_de_ligne``,
    ``devis`` porte la coupure ``COUPURE_CLASSE_PAR_ROLE``), sinon la lecture
    ci-dessous, inchangée — celle d'un devis envoyé avant la coupure.

    MÊME CLASSIFIEUR DES DEUX CÔTÉS. Les cartes Éco et Max lisent les rôles que
    ``composition_residentielle`` a POSÉS sur sa composition ; la carte
    Recommandé, elle, part de libellés de lignes. Utiliser ici une seconde
    heuristique par mots-clés créait une ASYMÉTRIE DE SOURCE : une ligne
    d'onduleur nommée hors convention n'était pas reconnue côté devis, et « ce
    qui change » annonçait alors « Éco AJOUTE : onduleur » — une différence qui
    n'existe pas. On appelle donc ``services.classer_produit``, LE classifieur
    catalogue (le même que le générateur et la composition).

    Les détecteurs par mots-clés ne servent plus que de REPLI, pour les
    libellés qu'un classifieur strict laisse tomber (il exige « onduleur
    hybride » ou « onduleur réseau/injection » explicites). ``None`` = la ligne
    reste NON CLASSÉE : l'appelant le signale plutôt que de deviner.
    """
    if ligne is not None:
        from apps.ventes.domain.classe_ligne import role_de_ligne
        return role_de_ligne(ligne, lambda: _role_de_la_ligne(designation), devis=devis)
    from apps.ventes.services import (
        _is_battery, _is_hybrid_inverter, _is_panel, _is_reseau_inverter,
        classer_produit)

    try:
        role = classer_produit(designation)
    except Exception:  # noqa: BLE001 — un libellé exotique n'est pas une panne (D-ENF22-BLE001)
        logger.warning("offres_tailles._role_de_la_ligne : erreur ignorée (mode dégradé)", exc_info=True)
        role = None
    if role:
        return role
    for role_repli, detecteur in (('onduleur_hybride', _is_hybrid_inverter),
                                  ('onduleur_reseau', _is_reseau_inverter),
                                  ('panneau', _is_panel),
                                  ('batterie', _is_battery)):
        try:
            if detecteur(designation):
                return role_repli
        except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
            logger.warning("offres_tailles._role_de_la_ligne : erreur ignorée (mode dégradé)", exc_info=True)
            continue
    return None


def _familles(materiel_ou_roles, roles=None):
    """Les FAMILLES présentes, triées — jamais un calibre, jamais une quantité.

    BORNÉES À :data:`_FAMILLES_MATERIEL` (panneau / onduleur / batterie), et
    c'est une CONDITION DE COMPARABILITÉ, pas une coquetterie : la carte
    Recommandé lit les LIGNES du devis tandis qu'Éco et Max lisent une
    composition catalogue. Les deux lectures ne voient pas les mêmes rôles
    accessoires (ferrure, câblage, transport…), si bien qu'une liste complète
    d'un côté et partielle de l'autre ferait dire à « ce qui change » que
    l'offre Éco ajoute la structure et le transport — un mensonge d'artefact.
    Les trois familles retenues sont d'ailleurs les SEULES qui distinguent
    réellement deux tailles : tout le reste est présent partout par
    construction.
    """
    if roles is not None:
        presentes = {_FAMILLES.get(role) for role in (roles or ())}
    else:
        presentes = {e.get('famille') for e in (materiel_ou_roles or [])}
    return sorted(f for f in presentes if f in _FAMILLES_MATERIEL)


def _diff_familles(familles, reference):
    """``{ajoutees, retirees}`` de cette carte FACE À la carte Recommandé.

    ANTICOPIE : une différence se dit en familles (« il n'y a pas de
    batterie »), jamais en nomenclature (« il manque 2 × BAT-XX 5 kWh »). Le
    bloc est OMIS quand rien ne diffère — une table de comparaison vide
    n'apprend rien.
    """
    ajoutees = sorted(set(familles) - set(reference))
    retirees = sorted(set(reference) - set(familles))
    if not ajoutees and not retirees:
        return None
    return {'ajoutees': ajoutees, 'retirees': retirees}


# ════════════════════════════════════════════════════════════════════════════
# LES 25 ANS — sans hausse tarifaire supposée, et la page le DIT
# ════════════════════════════════════════════════════════════════════════════

def _cumul_servi(data, variante, prix_ttc):
    """Le cumul 25 ans de la carte Recommandé, LU SUR LA COURBE DE LA PAGE.

    ``data['cashflow_sans'|'cashflow_avec']`` EST la série cumulée que la page
    et le PDF tracent déjà (``pricing`` la publie depuis ``cf['cumulative']``).
    Son dernier point est la position nette à 25 ans ; y ré-ajouter le prix
    donne les économies ENCAISSÉES sur l'horizon.

    POURQUOI ON NE LA RECALCULE PAS. ``pricing`` appelle
    ``compute_cashflow_payback`` avec DEUX arguments de plus que la signature
    par défaut : ``inverter_replace_cost`` (le prix TTC RÉEL de la ligne
    onduleur, décision fondateur Q1 du 20/08) et ``battery_share`` (la part de
    l'économie qui transite VRAIMENT par la batterie — Z5, même date). Sans
    ``battery_share``, le moteur retombe sur l'abattement forfaitaire de 0,90
    sur TOUTE l'économie : précisément le bug que le fondateur a fait corriger.
    Recalculer ici « à peu près pareil » aurait donc affiché, sous la courbe de
    la page, un total qui ne finit pas où la courbe finit.

    ``None`` dès que la série manque — jamais une projection reconstituée.
    """
    serie = (data or {}).get('cashflow_%s' % variante)
    if not isinstance(serie, (list, tuple)) or not serie or not prix_ttc:
        return None
    return arrondi_affichage(_num(serie[-1]) + float(prix_ttc), 2)


def _cumul_moteur(prix_ttc, economie_annuelle, *, stockage, part_batterie,
                  cout_onduleur_ttc, sortie=None, battery_roundtrip=None):
    """Le cumul 25 ans d'une taille DÉRIVÉE — mêmes arguments que la page.

    ``compute_cashflow_payback`` reçoit ici les DEUX arguments que
    ``pricing.calculate_savings_roi`` lui passe pour le devis officiel, dérivés
    de CETTE taille : la provision de remplacement d'onduleur (Q1 — le prix TTC
    réel de SA ligne onduleur, jamais un pourcentage) et la part réellement
    stockée (Z5 — sans elle, l'abattement de 0,90 frapperait aussi l'énergie
    autoconsommée au fil du soleil, qui n'entre jamais dans la batterie).

    ``TARIFF_ESCALATION`` reste à 0 et n'est pas touché : la projection est à
    tarif PLAT, et le bloc sert ``escalade_tarifaire_pct`` pour que la page
    imprime « aucune hausse tarifaire supposée » AU-DESSUS du chiffre.

    ``sortie`` (facultatif, OPTIONS CHARGEABLES 29/08/2026) reçoit la SÉRIE
    cumulée complète sous la clé ``cumulative``. C'est le détail d'une taille
    (:mod:`apps.ventes.taille_detail`) qui la lit, pour tracer la MÊME courbe
    que la page trace déjà pour le devis : sans ce passe-plat, il aurait fallu
    rappeler ``compute_cashflow_payback`` ailleurs, avec ses deux arguments de
    discipline, donc se donner une seconde occasion d'en oublier un.
    """
    if not prix_ttc or not economie_annuelle:
        return None
    try:
        from .quote_engine.pricing import compute_cashflow_payback
        _rt = ({'battery_roundtrip': float(battery_roundtrip)}
               if battery_roundtrip else {})
        resultat = compute_cashflow_payback(
            float(prix_ttc), float(economie_annuelle),
            battery=bool(stockage), battery_share=part_batterie,
            inverter_replace_cost=cout_onduleur_ttc, **_rt)
    except Exception:  # noqa: BLE001 — un cumul indisponible s'omet (D-ENF22-BLE001)
        logger.warning('cumul 25 ans indisponible', exc_info=True)
        return None
    cumul = (resultat or {}).get('cumulative') or []
    if not cumul:
        return None
    if sortie is not None:
        sortie['cumulative'] = [round(_num(v), 2) for v in cumul]
    return arrondi_affichage(_num(cumul[-1]) + float(prix_ttc), 2)


def _part_batterie(annuel):
    """La part de l'économie qui transite RÉELLEMENT par la batterie (Z5).

    Formule REPRISE de ``pricing.calculate_savings_roi`` au caractère près :
    le socle ``taux_autoconso_sans`` est autoconsommé DIRECTEMENT au fil du
    soleil (aucune charge/décharge), seul le supplément apporté par la capacité
    est stocké puis restitué. ``None`` quand les taux manquent — le moteur
    retombe alors sur son propre défaut documenté.
    """
    avec = _num((annuel or {}).get('taux_autoconso_avec'))
    sans = _num((annuel or {}).get('taux_autoconso_sans'))
    if avec <= 0:
        return None
    return max(0.0, avec - sans) / avec


def _cout_onduleur_ttc(lignes, roles, facteur_remise, taux_tva=None,
                       company=None, devis=None):
    """Le prix TTC RÉEL des lignes onduleur d'une composition (Q1), ou ``None``.

    C'est la provision de remplacement que le cashflow 25 ans retranche à
    l'année :data:`~apps.ventes.quote_engine.pricing.INVERTER_REPLACE_YEAR`.
    Décision fondateur du 20/08 : le prix RÉEL de la ligne, jamais un
    pourcentage du total ; aucune ligne onduleur ⇒ AUCUNE provision (``None``), jamais un forfait de repli.

    Remisé comme le prix de la carte : les deux doivent partager une base. TVA de la ligne :
    ``dimensionnement._facteur_ttc_ligne`` (APAR79). Rôles : ``est_onduleur_provisionne`` (AMOT120, niveau 12).
    """
    from apps.ventes.dimensionnement import _facteur_ttc_ligne
    from apps.ventes.domain.dimensionnement_devis import est_onduleur_provisionne
    total = 0.0
    for index, ligne in enumerate(lignes or []):
        if not est_onduleur_provisionne(roles[index] if index < len(roles or ()) else None, devis):
            continue
        quantite = _num(getattr(ligne, 'quantite', 0))
        pu_ht = _num(getattr(ligne, 'prix_unitaire', 0))
        total += quantite * pu_ht * _facteur_ttc_ligne(
            getattr(ligne, 'produit', None),
            getattr(ligne, 'designation', ''), taux_tva, company)
    total *= float(facteur_remise or 1.0)
    return arrondi_affichage(total, 2) if total > 0 else None


def _horizon_et_escalade():
    """``(horizon_annees, escalade_pct)`` LUS sur le moteur, jamais codés ici."""
    try:
        from .quote_engine.pricing import CASHFLOW_YEARS, TARIFF_ESCALATION
        return int(CASHFLOW_YEARS), round(float(TARIFF_ESCALATION) * 100.0, 2)
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning("offres_tailles._horizon_et_escalade : erreur ignorée (mode dégradé)", exc_info=True)
        return None, None


# ════════════════════════════════════════════════════════════════════════════
# LE CONTEXTE DE DÉRIVATION — lu UNE fois, partagé par les trois tailles
# ════════════════════════════════════════════════════════════════════════════

class _Contexte:
    """Tout ce qu'une dérivation de taille a besoin de savoir sur ce devis.

    Construit UNE fois par appel : catalogue, marques épinglées, ordre des
    lignes, wattage réel du panneau, bornes du champ, module batterie du devis,
    facteur de remise. Les trois tailles le partagent — sans quoi trois
    lectures du même devis pourraient diverger.
    """

    def __init__(self, devis, entrees, panel_watt, catalogue, marques, ordre,
                 sonde=None):
        self.devis = devis
        self.entrees = entrees
        self.panel_watt = panel_watt
        self.catalogue = catalogue
        self.marques = marques
        self.ordre = ordre
        from apps.ventes.calepinage_options import capacite_toit_du_devis
        from apps.ventes.dimensionnement import (
            facteur_remise_du_devis, module_batterie_du_devis,
            plafond_toit_du_devis)
        self.module_batterie_kwh = module_batterie_du_devis(devis)
        #: STKCAT8 — LA STRUCTURE RÉELLEMENT VENDUE par ce devis, lue sur ses
        #: LIGNES (même principe que ``module_batterie_kwh`` juste au-dessus).
        #: Sans elle, les cartes Éco et Max étaient chiffrées en ACIER par
        #: défaut alors que le devis vend de l'aluminium (ou une pergola) :
        #: trois cartes, deux matériaux, un client qui lit deux prix pour la
        #: même installation. ``None`` (aucune ligne structure) ⇒ comportement
        #: d'hier.
        from apps.ventes.domain.composition import (
            structure_produit_id_du_devis)
        self.structure_produit_id = structure_produit_id_du_devis(devis)
        #: QJR605 — L'INTENTION DU DEVIS (gamme, phase, MPPT, TVA, hors-réseau,
        #: structure) : les cartes composent par ``pipeline.composer_sonde``,
        #: le même constructeur que le devis lui-même.
        from apps.ventes.domain.etape_composer import contexte_sonde_du_devis
        import dataclasses
        self.sonde = dataclasses.replace(
            sonde or contexte_sonde_du_devis(devis), panel_watt=panel_watt)
        self.facteur_remise = facteur_remise_du_devis(devis)
        #: Ce que le commercial a DESSINÉ (``layout.result.panels``) — la cible
        #: de resynchronisation, PAS la contenance du toit.
        self.plafond_toit = plafond_toit_du_devis(devis)
        #: Ce que la géométrie RÉELLE du toit tient (panneaux conservés +
        #: extension maximale prouvée à l'intérieur du polygone). Mémoïsé sur
        #: le devis : UN seul balayage par requête, partagé par les six cartes.
        self.capacite_toit = capacite_toit_du_devis(devis)

    @property
    def plafond_physique(self):
        """LE MUR PHYSIQUE du tracé client (aire ÷ empreinte d'un panneau).

        LU PARESSEUSEMENT, ET C'EST VOULU : il lit le catalogue (le produit
        panneau et sa fiche technique), or il ne sert QUE lorsqu'aucun
        calepinage n'est mesurable. Le calculer d'office ajouterait une requête
        à chaque dérivation d'un devis calepiné, pour un nombre que
        :meth:`toit_max` jetterait. Le résultat est mémoïsé sur l'instance de
        devis, donc le relire ne coûte rien.
        """
        from apps.ventes.dimensionnement import plafond_physique_du_devis
        return plafond_physique_du_devis(self.devis)

    @property
    def toit_max(self):
        """Le plus grand nombre de panneaux que ce toit accepte, ou ``None``.

        LA RÈGLE VIT DANS ``dimensionnement.plus_grande_contenance`` — UN SEUL
        endroit, partagé avec la borne de champ de l'échelle de paliers
        batterie. Deux expressions voisines de « ce toit accepte N panneaux »
        finiraient par diverger, et c'est précisément une divergence de ce
        genre (le dessiné se faisant passer pour la contenance) qui a effondré
        cette carte-ci.

        SANS CALEPINAGE MESURABLE, C'EST LE MUR PHYSIQUE DU TRACÉ, jamais le
        compte dessiné (28/08/2026) — sur un devis AUTOMATIQUE, ``result.panels``
        ne porte que la cible VENDUE, et la prendre pour un plafond de toit
        effondrait Max sur Recommandé.
        """
        from apps.ventes.dimensionnement import plus_grande_contenance
        physique = None if self.capacite_toit else self.plafond_physique
        return plus_grande_contenance(self.capacite_toit, self.plafond_toit,
                                      physique)

    @property
    def corrige(self):
        """Décision fondateur 08/10/2026 — ``False`` pour un devis envoyé
        avant les corrections AMOT29–32/58/59 (``Devis.regles_calcul = 1``) :
        ses cartes de tailles sont chiffrées comme le client les a reçues."""
        from apps.ventes.domain.regles_calcul import calcul_corrige
        return calcul_corrige(self.devis)

    @property
    def etude_kwargs(self):
        # AMOT30 — LE constructeur unique : barème société, charges fixes et
        # jour de référence compris (la carte Éco était chiffrée au barème
        # NATIONAL pendant que le devis l'était à celui de la société).
        from apps.ventes.domain.entrees import kwargs_moteur_de_l_etude
        if not getattr(self, 'corrige', True):
            # Règles d'origine : les arguments d'hier (grille nationale, sans
            # charges fixes ni jour de référence).
            return {
                'conso_kwh_mensuelles': self.entrees['conso_kwh_mensuelles'],
                'ville': self.entrees['ville'],
                'lat': self.entrees['lat'],
                'lon': self.entrees['lon'],
                'occupation': self.entrees['occupation'],
                'equipements': self.entrees['equipements'],
                'tranches': None,
                'charges_fixes_mad': None,
                'angle_deg': self.entrees.get('angle_deg'),  # fondateur 03/12/2026 (30° envoyé avant)
            }
        return kwargs_moteur_de_l_etude(self.entrees, getattr(self, 'devis', None))  # RSIZ7 : + ombrage ; angle rangé

    def composer(self, nb_panneaux, *, avec_batterie, cible_kwh=None):
        """Une composition catalogue RÉELLE, ou ``None`` — jamais une levée.

        QJR605 — composée par ``pipeline.composer_sonde`` avec l'intention DU
        DEVIS. Le pin ``batterie_module_kwh`` porte la règle fondateur : la
        banque grandit en N modules du calibre DÉJÀ vendu par ce devis,
        homogène, jamais un re-choix catalogue.
        """
        from apps.ventes.domain.etape_composer import composer_sonde
        try:
            return composer_sonde(
                self.sonde, nb_panneaux, avec_batterie=avec_batterie,
                cible_kwh=cible_kwh, module_kwh=self.module_batterie_kwh)
        except Exception:  # noqa: BLE001 — une taille impossible ne fait pas (D-ENF22-BLE001)
            # tomber les deux autres.
            logger.warning('composition de taille impossible à %s panneaux',
                           nb_panneaux, exc_info=True)
            return None


def _contexte(devis):
    """Le contexte, ou ``None`` quand ce devis n'est pas dérivable DU TOUT.

    Les gardes sont celles de l'échelle de paliers, dans le même ordre :
    résidentiel + société (``entrees_dimensionnement_du_devis`` refuse tout le
    reste), profil de consommation RÉEL, catalogue qui compose vraiment un
    panneau. Aucune n'est franchie par défaut — sans profil réel, la section
    disparaît au lieu d'afficher une estimation.
    """
    from apps.ventes.domain.etape_composer import (
        contexte_sonde_du_devis,
        sonder_wattage,
    )
    from apps.ventes.services import entrees_dimensionnement_du_devis

    entrees = entrees_dimensionnement_du_devis(devis)
    if not entrees or not entrees.get('conso_kwh_mensuelles'):
        return None
    # QJR605 — l'intention du devis, lue UNE fois (catalogue et règles de
    # gamme compris) ; LA sonde de wattage partagée par les trois modules.
    sonde = contexte_sonde_du_devis(devis)
    panel_watt = _num(sonder_wattage(sonde))
    if panel_watt <= 0:
        return None
    reglages = sonde.reglages
    return _Contexte(devis, entrees, panel_watt, reglages.catalogue,
                     reglages.marques, reglages.ordre_lignes, sonde=sonde)


# ════════════════════════════════════════════════════════════════════════════
# LES CHAMPS DES TROIS TAILLES
# ════════════════════════════════════════════════════════════════════════════

def _tableau_du_devis(devis):
    """Le TABLEAU de dimensionnement DÉJÀ POSÉ sur ce devis, ou ``[]``.

    LECTURE SEULE, DÉLIBÉRÉMENT. Le tableau est rafraîchi par tous les chemins
    d'ÉCRITURE du devis (``services.rafraichir_etudes_du_devis``) ; le rejouer
    ici relancerait un balayage complet — des dizaines de compositions et de
    simulations journalières — sur un endpoint public NON CACHÉ, et écrirait
    sur le devis depuis un chemin de lecture. Pas de tableau ⇒ pas de section :
    elle apparaît dès la prochaine écriture du devis.
    """
    etude_params = getattr(devis, 'etude_params', None) or {}
    dimensionnement = etude_params.get('dimensionnement') or {}
    if not isinstance(dimensionnement, dict):
        return []
    tableau = dimensionnement.get('tableau')
    return tableau if isinstance(tableau, list) else []


def _champs_des_tailles(contexte, nb_panneaux_devis):
    """``{cle: nb_panneaux}`` — le champ PV de chacune des trois tailles.

    Une clé ABSENTE = cette taille n'est pas dérivable (ou a convergé vers une
    autre) : la liste collapse, elle ne se remplit jamais d'un intermédiaire
    fabriqué.
    """
    from apps.ventes.dimensionnement import (
        point_depart_meilleur_payback, tailles_eligibles)

    champs = {}
    if nb_panneaux_devis:
        champs['recommande'] = int(nb_panneaux_devis)

    eligibles = tailles_eligibles(_tableau_du_devis(contexte.devis))
    if not eligibles:
        return champs

    depart, _meilleur, _egalite = point_depart_meilleur_payback(eligibles)
    if depart and _num(depart.get('panneaux')) > 0:
        champs['eco'] = int(depart['panneaux'])

    # MAX — LA CONTENANCE RÉELLE DU TOIT quand le devis porte un calepinage.
    #
    # CE QUI A CHANGÉ, ET POURQUOI (ordre fondateur, 26/08/2026, diagnostiqué
    # sur le devis live test15). Cette borne était ``plafond_toit_du_devis``,
    # c'est-à-dire le nombre de panneaux DESSINÉS par le commercial. Or
    # « Recommandé » est resynchronisé sur ce MÊME dessin : Max valait donc
    # Recommandé sur TOUT devis calepiné, la carte s'effondrait toujours, et le
    # fondateur ne voyait jamais trois cartes. Ce que le commercial a dessiné
    # n'est pas ce que le toit accepte — la contenance se MESURE, et c'est
    # ``calepinage_options.capacite_toit_du_devis`` qui la mesure, avec la MÊME
    # machinerie d'extension que le dessin (donc sans qu'aucune carte ne puisse
    # annoncer un nombre que son propre calepinage ne saurait dessiner).
    #
    # LA GARDE EST « ``capacite_toit``, PAS ``toit_max`` » (28/08/2026) : c'est
    # la MESURE qui ouvre cette branche-là, jamais la simple existence d'une
    # borne — sans quoi le mur physique du tracé, qui ne fait que refuser
    # l'impossible, se mettrait à PROPOSER un champ (voir le repli plus bas).
    #
    # LE PLANCHER À « RECOMMANDÉ » GARDE LA CONVERGENCE HONNÊTE : un toit déjà
    # saturé (contenance == dessiné) redonne le champ du devis, la signature
    # collapse les deux cartes, et la liste ne se remplit JAMAIS d'un
    # intermédiaire fabriqué pour occuper un troisième emplacement.
    if contexte.capacite_toit:
        champs['max'] = max(int(contexte.toit_max),
                            int(nb_panneaux_devis or 0))
        # Règles d'origine (devis envoyé avant AMOT32) : Éco non bornée.
        return (_borner_eco(champs, contexte.toit_max) if getattr(contexte, 'corrige', True)
                else champs)

    # AUCUN CALEPINAGE MESURABLE — LE REPLI, ET SA BORNE (28/08/2026).
    #
    # C'est l'état de TOUT devis AUTOMATIQUE : ``zone_toit_depuis_contour`` pose
    # le tracé du client et écrit ``result.panels`` = la cible VENDUE, sans
    # sérialiser un seul panneau. Rien n'est donc mesurable — et le compte
    # dessiné, qui n'est ici que ce qu'on vient de vendre, n'a JAMAIS eu le
    # droit de dire « ce toit accepte N ». Il le disait pourtant : Max valait
    # Recommandé, la troisième carte s'effondrait sur tous les devis
    # automatiques, et la simple présence du layout court-circuitait ce
    # repli-ci.
    #
    # Le repli est la dernière taille ÉLIGIBLE du balayage (qui porte déjà ses
    # propres bornes : facteur falaise + ``MAX_PANNEAUX_BALAYAGE``) — PLAFONNÉE
    # par le mur physique du tracé quand il est connu (``toit_max`` vaut alors
    # exactement ``plafond_physique_du_devis``). Ce mur ne PROPOSE rien : il ne
    # fait que refuser une taille physiquement impossible.
    admissibles = [int(x['panneaux']) for x in eligibles
                   if _num(x.get('panneaux')) > 0]
    if admissibles:
        maximum = max(admissibles)
        if contexte.toit_max:
            maximum = min(maximum, int(contexte.toit_max))
        # LE MÊME PLANCHER QUE LA BRANCHE MESURÉE (revue Fable, 28/08/2026) :
        # sans lui, un balayage court ou un tracé PARTIEL (le client n'a dessiné
        # qu'un pan) rendait une carte Max PLUS PETITE que le devis officiel —
        # un ordre Éco → Recommandé → Max incohérent pour le client. Le champ du
        # devis est la réalité vendue : Max ne descend jamais dessous, et
        # l'égalité fait collapser les deux cartes au lieu de mentir.
        champs['max'] = max(maximum, int(nb_panneaux_devis or 0))
    if not getattr(contexte, 'corrige', True):
        return champs
    return _borner_eco(champs, contexte.toit_max)


def _borner_eco(champs, toit_max):
    """AMOT32 (C-AMOT-033) — l'ordre Éco ≤ Max ≤ toit est une PROPRIÉTÉ.

    Le meilleur payback du balayage peut tomber AU-DESSUS du toit (30
    panneaux pour un mur physique de 26) : une Éco plus grosse que Max ou que
    le toit ne se propose pas, elle COLLAPSE (clé retirée — jamais un
    intermédiaire fabriqué pour occuper l'emplacement)."""
    eco = champs.get('eco')
    if eco is None:
        return champs
    bornes = [int(champs['max'])] if champs.get('max') else []
    if toit_max:
        bornes.append(int(toit_max))
    if bornes and eco > min(bornes):
        champs.pop('eco')
    return champs


# ════════════════════════════════════════════════════════════════════════════
# UNE CARTE — dérivée du moteur (Éco / Max) ou REPRISE du devis (Recommandé)
# ════════════════════════════════════════════════════════════════════════════

def _carte_moteur(contexte, nb_panneaux, config=None, *, avec_servable=True,
                  sortie_profonde=None):
    """Les deux variantes d'une taille, composées et chiffrées par le moteur.

    UN SEUL passage horaire pour les DEUX variantes : ``calculer_etude_horaire``
    rend ``economie_sans_mad`` ET ``economie_avec_mad``, les deux couvertures et
    les deux taux d'autoconsommation sur la MÊME intégration — deux appels
    séparés pourraient diverger d'un arrondi.

    ``avec_servable=False`` court-circuite TOUT le chemin batterie (composition,
    bornes de puissance, verdict de remplissage) : sans lui, un devis sans
    option batterie composait puis balayait douze jours types pour JETER le
    résultat — deux passages horaires gaspillés par taille, sur un endpoint
    public non caché.

    Renvoie ``{'sans': carte|None, 'avec': carte|None}``.

    ``sortie_profonde`` (facultatif, OPTIONS CHARGEABLES 29/08/2026) est un
    dict que l'appelant fournit pour récupérer, EN PLUS des deux cartes, les
    deux séries que la carte AGRÈGE mais ne publie pas : l'étude horaire
    complète (``etude`` — ses douze mois portent les économies mois par mois)
    et la courbe cumulée de chaque variante (``cashflow``). C'est le détail
    d'une taille (:mod:`apps.ventes.taille_detail`) qui les lit, et c'est un
    PASSE-PLAT DÉLIBÉRÉ : les faire recalculer là-bas aurait posé un second
    passage moteur — donc, tôt ou tard, deux chiffres pour la même chose.
    Absent (défaut) ⇒ comportement byte-identique à avant.
    """
    from apps.ventes.dimensionnement import _compter_modules_batterie, _lire_composition
    from apps.ventes.domain.regles_calcul import REGLES_CORRIGEES_2710, regles_au_moins
    from apps.ventes.etude_horaire import calculer_etude_horaire
    from apps.ventes.horaire.batterie_lignes import (
        puissances_batterie_des_lignes)

    kwc = round(nb_panneaux * contexte.panel_watt / 1000.0, 3)
    # Les substitutions sont RÉSOLUES UNE FOIS : le prix, la capacité de la
    # banque et le nom affiché doivent décrire LE MÊME produit. Les résoudre
    # trois fois séparément, c'est se donner trois occasions d'en oublier une
    # — et afficher le panneau du moteur au-dessus du prix du remplaçant.
    substitutions = _resoudre_substitutions(
        (config or {}).get('equipements'),
        company=(contexte.entrees or {}).get('company'))

    cible = None
    modules_demandes = (config or {}).get('batterie_nb_modules')
    if modules_demandes and contexte.module_batterie_kwh:
        cible = float(modules_demandes) * float(contexte.module_batterie_kwh)

    lignes_sans = contexte.composer(nb_panneaux, avec_batterie=False)
    lignes_avec = (contexte.composer(nb_panneaux, avec_batterie=True,
                                     cible_kwh=cible)
                   if avec_servable else None)
    if lignes_sans is None and lignes_avec is None:
        return {'sans': None, 'avec': None}

    # APAR79 — repli TVA d'une ligne : le taux du devis, puis la société.
    tva = (contexte.devis.taux_tva, (contexte.entrees or {}).get('company'))
    vue_sans = _substituer(_lire_composition(lignes_sans, *tva), lignes_sans,
                           substitutions, *tva) if lignes_sans else None
    vue_avec = _substituer(_lire_composition(lignes_avec, *tva), lignes_avec,
                           substitutions, *tva) if lignes_avec else None

    capacite = _positif((vue_avec or {}).get('batterie_kwh'))
    bornes = {}
    if lignes_avec is not None and capacite:
        try:
            puissances = puissances_batterie_des_lignes(  # AMOT128 : niveau du devis
                lignes_avec, roles=getattr(lignes_avec, 'roles', None), devis=contexte.devis)
            bornes = {
                'batterie_puissance_decharge_kw':
                    puissances['packs_decharge_kw'],
                'batterie_puissance_decharge_onduleur_kw':
                    puissances['ond_decharge_kw'],
                'batterie_puissance_charge_kw': puissances['charge_kw'],
            }
        except Exception:  # noqa: BLE001 — sans bornes lues, le moteur (D-ENF22-BLE001)
            # retombe sur son régime établi : jamais une borne inventée.
            logger.warning("offres_tailles._carte_moteur : erreur ignorée (mode dégradé)", exc_info=True)
            bornes = {}
        # AMOT30 — le RENDEMENT de la fiche des batteries composées, comme le
        # devis (``rendement_batterie_du_devis``) : jamais l'hypothèse muette
        # quand la fiche le prouve. Règles d'origine : l'hypothèse d'hier.
        if getattr(contexte, 'corrige', True):
            try:
                from apps.ventes.horaire.batterie_lignes import (
                    rendement_batterie_des_lignes)
                _rdt = rendement_batterie_des_lignes(
                    lignes_avec, roles=getattr(lignes_avec, 'roles', None))
                bornes['batterie_rendement'] = _rdt['rendement']
                bornes['batterie_rendement_source'] = _rdt['source']
            except Exception:  # noqa: BLE001 — hypothèse déclarée par le moteur (D-ENF22-BLE001)
                logger.warning("offres_tailles._carte_moteur : erreur ignorée (mode dégradé)", exc_info=True)

    try:
        _source = ({'source_conso': contexte.entrees.get('source_conso')}
                   if getattr(contexte, 'corrige', True) else {})
        etude = calculer_etude_horaire(
            kwc=kwc, batterie_kwh_utile=capacite,
            **_source, **bornes, **contexte.etude_kwargs)
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning('étude horaire indisponible à %s panneaux',
                       nb_panneaux, exc_info=True)
        etude = None
    annuel = (etude or {}).get('annuel') or {}
    production = _positif(annuel.get('production_kwh'))
    if sortie_profonde is not None:
        sortie_profonde['etude'] = etude
        sortie_profonde['cashflow'] = {}

    cartes = {'sans': None, 'avec': None}
    for variante, vue, lignes in (('sans', vue_sans, lignes_sans),
                                  ('avec', vue_avec, lignes_avec)):
        if vue is None:
            continue
        if variante == 'avec' and not capacite:
            # Une variante « avec batterie » sans batterie composée n'est pas
            # une variante : elle est ABSENTE, jamais une copie du « sans ».
            continue
        # AMOT59 — LE prix de vente partagé avec l'échelle et le curseur.
        from apps.ventes.domain.dimensionnement_devis import (
            prix_client_composition)
        if getattr(contexte, 'corrige', True):
            prix = _positif(prix_client_composition(
                vue.get('cout_ttc'), getattr(contexte, 'devis', None),
                facteur=contexte.facteur_remise))
        else:
            # Règles d'origine (devis envoyé avant AMOT59) : le prix d'hier.
            prix = _palier_devis(
                _positif(_num(vue.get('cout_ttc')) * contexte.facteur_remise))
        economie = _positif(annuel.get('economie_%s_mad' % variante))
        carte = {
            'nb_panneaux': int(nb_panneaux),
            'puissance_kwc': kwc,
        }
        if prix is not None:
            carte['prix_ttc'] = arrondi_affichage(prix, 2)
            prix_kwc = _prix_par_kwc(prix, kwc)
            if prix_kwc is not None:
                carte['prix_par_kwc_ttc'] = prix_kwc
        if economie is not None:
            carte['economie_annuelle_mad'] = round(economie, 2)
        # AMOT29 — LE payback publié est celui du document (cashflow 25 ans,
        # mêmes arguments que ``_cumul_moteur`` ci-dessous) ; « jamais
        # remboursé » ⇒ la clé est OMISE (jamais la sentinelle 25 ans, jamais
        # le ratio simple, qui ne sert plus qu'au tri interne).
        _cf_args = {
            'stockage': bool(variante == 'avec' and capacite),
            # AMOT58 — l'économie de la carte vient du moteur HORAIRE, déjà
            # nette du rendement aller-retour : rien à re-déduire au cashflow
            # (``battery_share = 0``), comme ``pricing`` en modèle horaire.
            'part_batterie': (0.0 if variante == 'avec' else None),
            # AMOT108 — provision remisée au niveau ≥ 3 seulement, comme le PDF (``_cout_onduleur_paye``).
            'cout_onduleur_ttc': _cout_onduleur_ttc(
                lignes, list(getattr(lignes, 'roles', ()) or ()), contexte.facteur_remise
                if regles_au_moins(contexte.devis, REGLES_CORRIGEES_2710) else 1.0, contexte.devis.taux_tva,
                (contexte.entrees or {}).get('company'), contexte.devis),
            # AMOT30 — le rendement aller-retour que le moteur horaire a
            # RÉELLEMENT appliqué (fiche prouvée), comme ``pricing``.
            'battery_roundtrip': (etude or {}).get('rendement_batterie'),
        }
        if getattr(contexte, 'corrige', True):
            paye = _payback_publie(prix, economie, **_cf_args)
        else:
            # Règles d'origine (avant AMOT29/AMOT58/AMOT30) : ratio simple,
            # part batterie re-déduite, rendement d'hypothèse.
            paye = _payback(prix, economie)
            _cf_args = dict(
                _cf_args, battery_roundtrip=None,
                part_batterie=(_part_batterie(annuel) if variante == 'avec'
                               else None))
        if paye is not None:
            carte['payback_annees'] = paye
        _ajouter_taux(carte, annuel, variante)
        if production is not None:
            carte['production_annuelle_kwh'] = round(production, 2)
        serie = {} if sortie_profonde is not None else None
        cumul = _cumul_moteur(prix, economie, sortie=serie, **_cf_args)
        if serie and serie.get('cumulative'):
            sortie_profonde['cashflow'][variante] = serie['cumulative']
        if cumul is not None:
            carte['economies_cumulees_25_ans_mad'] = cumul
        if variante == 'avec':
            banque = _banque(
                contexte, vue, capacite,
                _compter_modules_batterie(vue.get('lignes')),
                remplissage_ok=_remplissage_ok(contexte, kwc, capacite,
                                               bornes),
                substitutions=substitutions)
            if banque:
                _poser_nominal(banque, _nominal_composition(
                    lignes, getattr(lignes, 'roles', ()), substitutions))
                carte['batterie'] = banque
        roles = list(getattr(lignes, 'roles', ()) or ())
        materiel = _materiel_de_composition(lignes, roles, substitutions)
        if materiel:
            carte['materiel'] = materiel
        familles = _familles(None, roles=roles)
        if familles:
            carte['familles'] = familles
        _ajouter_toit(carte, contexte, nb_panneaux)
        cartes[variante] = carte
    return cartes


def _ajouter_taux(carte, annuel, variante):
    """Couverture et taux d'autoconsommation — UNE seule définition partout.

    Ce sont les DEUX taux du moteur horaire canonique : la couverture est la
    part de la CONSOMMATION réellement servie par l'installation
    (``autoconsommé / consommation``), le taux d'autoconsommation la part de la
    PRODUCTION réellement consommée sur place. Les trois cartes les lisent au
    même endroit — la page n'introduit AUCUNE seconde métrique
    d'« indépendance ».
    """
    couverture = _pct(annuel.get('couverture_%s' % variante))
    if couverture is not None:
        carte['couverture_pct'] = couverture
    autoconso = _pct(annuel.get('taux_autoconso_%s' % variante))
    if autoconso is not None:
        carte['taux_autoconsommation_pct'] = autoconso


def _ajouter_toit(carte, contexte, nb_panneaux):
    """``toit_ok`` — SEULEMENT quand un calepinage MESURÉ existe.

    Sans calepinage MESURABLE, le devis ne sait pas ce que ce toit accepte : le
    champ est OMIS. Jamais un « ça rentre » supposé sur une surface que personne
    n'a mesurée — et jamais un « ça dépasse » non plus (revue Fable,
    28/08/2026) : le mur PHYSIQUE du tracé est une borne large calculée sur un
    contour que le client a pu ne tracer QUE PARTIELLEMENT ; s'en servir pour
    imprimer « Cette taille dépasse ce que votre toit peut accueillir » — y
    compris sur la carte du devis OFFICIEL — accuserait d'impossible une
    installation que personne n'a mesurée. Le mur PLAFONNE la carte Max
    (:func:`_champs_des_tailles`) ; il ne prononce aucun verdict par carte.

    LE VERDICT SE LIT SUR LA CONTENANCE (``toit_max``), PAS SUR LE DESSIN. La
    page imprime « Cette taille dépasse ce que votre toit peut accueillir » dès
    que ce champ vaut ``False`` : le comparer au nombre de panneaux DESSINÉS
    aurait collé cette note à la carte Max le jour même où elle se met enfin à
    proposer davantage — c'est-à-dire à la traiter d'impossible alors que la
    géométrie vient de prouver le contraire.
    """
    if not contexte.capacite_toit or not contexte.toit_max:
        return
    carte['toit_ok'] = bool(int(nb_panneaux) <= int(contexte.toit_max))


def _remplissage_ok(contexte, kwc, capacite, bornes):
    """CE CHAMP CHARGE-T-IL CETTE BANQUE TOUS LES JOURS ? ``None`` = inconnu.

    LA RÈGLE FONDATEUR (« batteries toujours pleines », 24/08/2026) doit se
    LIRE sur la carte : une banque que le champ ne remplit pas est montrée
    grisée avec sa raison, jamais vendue en silence.

    ``balayer_stockage_horaire`` est LA source de ce verdict — la même que
    l'échelle de paliers, au même endroit, avec le même plafond de
    remplissage. Un second critère « à peu près équivalent » calculé ici
    finirait par griser des paliers que l'échelle accepte, et l'inverse.

    UN PASSAGE DE PLUS, ASSUMÉ. ``calculer_etude_horaire`` rend les DEUX
    variantes en un parcours mais ne publie aucun verdict de remplissage ;
    celui-ci en demande un second, restreint à LA capacité de cette taille.
    ``None`` (moteur muet) ⇒ le champ est OMIS de la banque : on ne prétend
    pas qu'une banque se remplit quand on ne l'a pas vérifié.
    """
    if not capacite or not kwc:
        return None
    from apps.ventes.etude_horaire import balayer_stockage_horaire
    try:
        energie = balayer_stockage_horaire(
            kwc=kwc, capacites_kwh=[round(capacite, 2)],
            puissances_par_capacite=(
                {round(capacite, 2): {
                    'decharge_kw': bornes.get(
                        'batterie_puissance_decharge_kw'),
                    'decharge_onduleur_kw': bornes.get(
                        'batterie_puissance_decharge_onduleur_kw'),
                    'charge_kw': bornes.get('batterie_puissance_charge_kw'),
                }} if bornes else None),
            **contexte.etude_kwargs)
    except Exception:  # noqa: BLE001 — un verdict indisponible s'omet (D-ENF22-BLE001)
        logger.warning('verdict de remplissage indisponible', exc_info=True)
        return None
    for palier in ((energie or {}).get('paliers') or []):
        return bool(palier.get('se_remplit_tous_les_jours'))
    return None


def _banque(contexte, vue, capacite, compteurs, remplissage_ok=None,
            substitutions=None):
    """``{nb_modules, module_kwh, capacite_utile_kwh, remplissage_ok}``.

    ``capacite_utile_kwh`` est la capacité UTILE réellement livrée (règle
    CAPUTIL, lue sur les fiches), tandis que ``module_kwh`` reste le NOMINAL de
    l'étiquette — la grandeur avec laquelle le fondateur et le client comptent
    (« deux batteries de 5 »). Les deux coexistent volontairement : l'une se
    compte, l'autre se mesure.

    ``nb_modules``/``module_kwh`` sont OMIS quand la banque composée ne se lit
    pas en modules d'un seul calibre — plutôt qu'un « N × quelque chose »
    approximé.
    """
    if not capacite:
        return None
    banque = {'capacite_utile_kwh': round(capacite, 2)}
    if remplissage_ok is not None:
        banque['remplissage_ok'] = bool(remplissage_ok)
    if substitutions and 'batterie' in substitutions:
        # LE VENDEUR A CHANGÉ LE MODULE : le pin du devis et les compteurs
        # 5/10 de l'échelle décrivent alors l'ANCIEN module. On lit le calibre
        # sur le REMPLAÇANT (le nominal de son nom, la grandeur avec laquelle
        # le client compte) — jamais l'ancien, qui ne serait plus dans la
        # banque, et jamais une division approchée de la capacité utile.
        from apps.ventes.services import _parse_kwh
        modules = sum(int(_num(ligne.get('quantite')))
                      for ligne in (vue.get('lignes') or [])
                      if ligne.get('role') == 'batterie')
        nominal = _num(_parse_kwh(
            getattr(substitutions['batterie'], 'nom', '') or ''))
        if modules > 0:
            banque['nb_modules'] = modules
            if nominal > 0:
                banque['module_kwh'] = round(nominal, 2)
        return banque
    cinq, dix = compteurs
    if cinq and not dix:
        banque['nb_modules'], banque['module_kwh'] = int(cinq), 5.0
    elif dix and not cinq:
        banque['nb_modules'], banque['module_kwh'] = int(dix), 10.0
    elif contexte.module_batterie_kwh:
        # Un calibre HORS 5/10 (le vrai BOS-B-Pack16, par exemple) : les deux
        # compteurs de l'échelle l'ignorent volontairement, mais le pin, lui,
        # sait quel module ce devis vend. On compte alors les LIGNES batterie
        # de la composition, jamais une division approchée de la capacité.
        modules = sum(int(_num(ligne.get('quantite')))
                      for ligne in (vue.get('lignes') or [])
                      if ligne.get('role') == 'batterie')
        if modules > 0:
            banque['nb_modules'] = modules
            banque['module_kwh'] = round(
                float(contexte.module_batterie_kwh), 2)
    return banque


def _poser_nominal(banque, nominal):
    """Pose ``capacite_nominale_kwh`` (affichage client seul) — clé ABSENTE
    quand la fiche ne le publie pas ; la capacité UTILE reste celle des calculs."""
    if nominal:
        banque['capacite_nominale_kwh'] = round(nominal, 2)


def _somme_nominale(couples):
    """Σ ``kwh_nominal`` de la fiche × quantité, ou ``None`` dès qu'UNE ligne
    batterie n'a pas de nominal (jamais utile ÷ DoD)."""
    from apps.ventes.horaire.batterie_lignes import capacite_nominale_batterie
    total, vu = 0.0, False
    for produit, quantite in couples:
        quantite = _num(quantite)
        if quantite <= 0:
            continue
        nominal = capacite_nominale_batterie(produit)
        if not nominal:
            return None
        total += nominal * quantite
        vu = True
    return total if vu else None


def _nominal_composition(lignes, roles, substitutions):
    roles = list(roles or ())
    couples = []
    for index, ligne in enumerate(lignes or []):
        if (roles[index] if index < len(roles) else None) != 'batterie':
            continue
        remplacant = (substitutions or {}).get('batterie')
        couples.append((remplacant if remplacant is not None
                        else getattr(ligne, 'produit', None),
                        getattr(ligne, 'quantite', 0)))
    return _somme_nominale(couples)


def _nominal_du_devis(devis):
    try:
        from apps.ventes.domain.classe_ligne import est
        from apps.ventes.domain.dimensionnement_devis import lignes_vendues
        from apps.ventes.services import _is_battery
        return _somme_nominale(
            (getattr(li, 'produit', None), getattr(li, 'quantite', 0))
            for li in lignes_vendues(devis, 'avec')
            if est(li, _is_battery, lambda li=li: _is_battery(
                getattr(li, 'designation', '') or ''), devis=devis))
    except Exception:  # noqa: BLE001 — nominal illisible ⇒ clé omise (D-ENF22-BLE001)
        logger.warning("offres_tailles._nominal_du_devis : erreur ignorée", exc_info=True)
        return None


def _resoudre_substitutions(equipements, company=None):
    """``{role: Produit}`` — les remplacements demandés, résolus UNE fois.

    LA GARDE DE SOCIÉTÉ EST POSÉE PAR LE SÉRIALISEUR, qui refuse en 400 tout
    identifiant hors de la société du devis : c'est LÀ que la frontière
    multi-société se décide, et une garde recopiée finit par diverger de son
    original. Le ``company`` accepté ici est une DÉFENSE EN PROFONDEUR, pas la
    règle : il borne la lecture même si un jour une configuration entrait par
    un autre chemin (une reprise de données, un import, un futur endpoint qui
    oublierait le sérialiseur). Une configuration stockée hier reste par
    ailleurs lisible longtemps après l'écriture qui l'a validée.

    Un identifiant devenu introuvable (produit supprimé depuis l'ajustement)
    est IGNORÉ : la taille garde le produit du moteur plutôt que de faire
    disparaître la carte.
    """
    if not equipements:
        return {}
    from apps.stock.selectors import produits_qs  # ADEV56

    par_role = {}
    for role, produit_id in (equipements or {}).items():
        try:
            requete = produits_qs().filter(pk=int(produit_id))
        except (TypeError, ValueError):
            continue
        if company is not None:
            requete = requete.filter(company=company)
        produit = requete.first()
        if produit is not None:
            par_role[role] = produit
    return par_role


def _substituer(vue, lignes, substitutions, taux_tva=None, company=None):
    """Rechiffre une composition avec les produits que le vendeur a substitués.

    PORTÉE VOLONTAIREMENT ÉTROITE, ET DITE. Un remplacement change le PRIX, la
    CAPACITÉ (quand c'est une batterie) et l'IDENTITÉ affichée — rien d'autre.
    La composition reste celle du moteur : mêmes rôles, mêmes quantités, même
    règle des 80 % sur l'onduleur d'origine. La compatibilité électrique du
    produit substitué n'est PAS revérifiée : une taille est une EXPLORATION,
    et le devis officiel — la seule pièce contractuelle — n'est jamais touché.

    LA CAPACITÉ SUIT LA BATTERIE. Sans cela, remplacer la batterie changeait le
    prix mais laissait la carte annoncer la capacité de l'ancienne : la banque
    affichée aurait décrit une installation qui n'existe pas, et l'étude
    horaire aurait été calculée sur cette capacité fantôme.
    """
    if not substitutions or not vue:
        return vue
    from apps.ventes.dimensionnement import (
        _facteur_ttc_ligne, capacite_utile_batterie)

    roles = list(getattr(lignes, 'roles', ()) or ())
    cout_ht = cout_ttc = batterie_kwh = 0.0
    for index, ligne in enumerate(lignes):
        role = roles[index] if index < len(roles) else None
        quantite = _num(getattr(ligne, 'quantite', 0))
        remplacant = substitutions.get(role)
        if remplacant is not None:
            pu_ht = _num(getattr(remplacant, 'prix_vente', 0))
        else:
            pu_ht = _num(getattr(ligne, 'prix_unitaire', 0))
        facteur = _facteur_ttc_ligne(
            remplacant if remplacant is not None
            else getattr(ligne, 'produit', None),
            getattr(ligne, 'designation', ''), taux_tva, company)
        cout_ht += quantite * pu_ht
        cout_ttc += quantite * pu_ht * facteur
        if role == 'batterie':
            produit = remplacant if remplacant is not None else getattr(
                ligne, 'produit', None)
            nom = (getattr(produit, 'nom', '') or ''
                   if remplacant is not None
                   else getattr(ligne, 'designation', '') or '')
            # RÈGLE CAPUTIL, lue par la MÊME fonction que la composition :
            # fiche ``kwh_usable``, sinon nominal × DoD, jamais le kWh du nom
            # seul quand une fiche existe.
            kwh = _num(capacite_utile_batterie(produit, nom))
            if kwh > 0:
                batterie_kwh += kwh * quantite
    vue = dict(vue)
    vue['cout_ht'] = arrondi_affichage(cout_ht, 2)
    vue['cout_ttc'] = arrondi_affichage(cout_ttc, 2)
    if 'batterie' in substitutions:
        vue['batterie_kwh'] = round(batterie_kwh, 2) if batterie_kwh else 0.0
    return vue


def _carte_du_devis(contexte, data, variante):
    """La carte Recommandé — REPRISE des valeurs SERVIES, jamais recalculée.

    C'est la règle centrale de ce module. Prix, économie, payback, production,
    kWc et panneaux viennent TELS QUELS de ``build_quote_data`` (la source que
    la page affiche partout) : aucun second calcul, aucun second arrondi. Les
    deux taux (couverture, autoconsommation) viennent du bloc horaire DÉJÀ
    POSÉ sur le devis (``etude_params['etude_horaire']``) ; OMIS s'il manque."""
    suffixe = 'sans' if variante == 'sans' else 'avec'
    totaux = (data or {}).get('totaux_%s' % suffixe) or {}
    prix = _positif(totaux.get('ttc'))
    nb_panneaux = _positif((data or {}).get('nb_panneaux_%s' % suffixe))
    kwc = _positif((data or {}).get('puissance_kwc_%s' % suffixe))
    if nb_panneaux is None or kwc is None:
        return None

    carte = {'nb_panneaux': int(nb_panneaux), 'puissance_kwc': round(kwc, 3)}
    if prix is not None:
        carte['prix_ttc'] = arrondi_affichage(prix, 2)
        prix_kwc = _prix_par_kwc(prix, kwc)
        if prix_kwc is not None:
            carte['prix_par_kwc_ttc'] = prix_kwc
    economie = _positif((data or {}).get(
        'eco_s_ann' if variante == 'sans' else 'eco_a_ann'))
    if economie is not None:
        carte['economie_annuelle_mad'] = round(economie, 2)
    # Payback SERVI d'abord (``roi_s``/``roi_a``), « jamais remboursé » ⇒ OMIS (ERR-RHOR8) ; repli QUE s'il n'est pas
    # servi : la définition du document (AMOT29 ; règles d'origine : ratio simple) avec, niveau 7 « avec » (AMOT107),
    # les arguments de ``_carte_moteur`` (stockage, part stockée 0, provision d'onduleur, rendement du bloc horaire).
    from apps.ventes.domain import dimensionnement_devis as dd, regles_calcul as rc
    paye = dd._payback_servi(data, variante, repli=lambda: (_payback_publie(prix, economie, **(
        {'stockage': True, 'part_batterie': 0.0, 'cout_onduleur_ttc': _cout_onduleur_ttc(
            (lv := dd.lignes_vendues(contexte.devis, 'avec')),
            [_role_de_la_ligne(getattr(ln, 'designation', '') or '', ln, contexte.devis) for ln in lv],
            contexte.facteur_remise,
            getattr(contexte.devis, 'taux_tva', None), (contexte.entrees or {}).get('company'), contexte.devis),
         'battery_roundtrip': ((getattr(contexte.devis, 'etude_params', None) or {}).get('etude_horaire')
                               or {}).get('rendement_batterie')}
        if variante == 'avec' and rc.regles_au_moins(contexte.devis, rc.REGLES_ECARTS_3110) else {}))
        if getattr(contexte, 'corrige', True) else _payback(prix, economie)))
    if paye is not None:
        carte['payback_annees'] = round(paye, 2)
    production = _positif((data or {}).get('prod_kwh_%s' % suffixe))
    if production is not None:
        carte['production_annuelle_kwh'] = round(production, 2)

    _ajouter_taux(carte, _annuel_frais(contexte.devis, kwc), suffixe)

    cumul = _cumul_servi(data, suffixe, prix)
    if cumul is not None:
        carte['economies_cumulees_25_ans_mad'] = cumul

    if variante == 'avec':
        banque = _banque_du_devis(contexte, kwc)
        if banque:
            _poser_nominal(banque, _nominal_du_devis(contexte.devis))
            carte['batterie'] = banque
    materiel, tout_classe = _materiel_du_devis(contexte.devis, variante)
    if materiel:
        carte['materiel'] = materiel
        familles = _familles(materiel)
        if familles:
            carte['familles'] = familles
    # Champ PRIVÉ (préfixe ``_``), retiré avant de servir : il dit seulement si
    # « ce qui change » a le droit de se prononcer contre cette référence.
    carte['_familles_fiables'] = bool(tout_classe and materiel)
    _ajouter_toit(carte, contexte, nb_panneaux)
    return carte


def _annuel_frais(devis, kwc):
    """Le bloc horaire annuel de ce devis, SEULEMENT s'il est encore À JOUR.

    LA GARDE ANTI-PÉRIMÉ (CJ2a) EST LA MÊME QUE PARTOUT AILLEURS. Le bloc
    ``etude_params['etude_horaire']`` dit pour quelle puissance il a été
    calculé ; ``pricing._lire_etude_horaire`` REFUSE de le rendre dès que le
    devis ne fait plus cette puissance (tolérance ``_HORAIRE_TOLERANCE_KWC``),
    parce que ses chiffres décrivent alors une AUTRE installation. Tous les
    autres consommateurs passent par cette garde ; lire le bloc brut, comme je
    le faisais, aurait fait afficher « couverture 61 % » à côté du prix d'un
    devis redimensionné depuis — un chiffre précis et faux, la pire espèce.

    ``{}`` quand la garde refuse : les deux taux sont alors simplement OMIS de
    la carte (règle d'omission), jamais remplacés par une estimation.

    I7 — sur un devis à champs PV divergents, chaque option a SON bloc
    (``etude_horaire_sans`` pour l'option SANS) : la carte lit celui de SA
    puissance (``etude_chiffrage.bloc_horaire_pour_kwc``), puis la même garde.
    """
    from .quote_engine.etude_chiffrage import bloc_horaire_pour_kwc
    from .quote_engine.pricing import _lire_etude_horaire

    etude_params = getattr(devis, 'etude_params', None) or {}
    bloc = bloc_horaire_pour_kwc(etude_params, kwc)
    if not isinstance(bloc, dict):
        return {}
    try:
        if _lire_etude_horaire(bloc, kwc) is None:
            return {}
    except Exception:  # noqa: BLE001 — un doute vaut une omission (D-ENF22-BLE001)
        logger.warning('fraîcheur du bloc horaire illisible', exc_info=True)
        return {}
    return bloc.get('annuel') or {}


def _banque_du_devis(contexte, kwc):
    """La banque RÉELLEMENT vendue par ce devis (jamais l'optimum du moteur).

    Le verdict de remplissage se lit avec la MÊME fonction que les deux autres
    tailles (:func:`_remplissage_ok`) : trois cartes, un seul critère.
    """
    from apps.ventes.dimensionnement import capacite_batterie_des_lignes
    from apps.ventes.domain.dimensionnement_devis import _compter_modules_du_devis

    capacite = _positif(capacite_batterie_des_lignes(contexte.devis))
    if capacite is None:
        return None
    banque = {'capacite_utile_kwh': round(capacite, 2)}
    remplissage = _remplissage_ok(contexte, kwc, capacite, {})
    if remplissage is not None:
        banque['remplissage_ok'] = bool(remplissage)
    modules = _compter_modules_du_devis(contexte.devis)
    if modules and contexte.module_batterie_kwh:
        banque['nb_modules'] = modules
        banque['module_kwh'] = round(float(contexte.module_batterie_kwh), 2)
    return banque


# ════════════════════════════════════════════════════════════════════════════
# LA DÉRIVATION COMPLÈTE
# ════════════════════════════════════════════════════════════════════════════

def deriver(devis, data):
    """Le bloc ``offres_tailles`` complet, ou ``None``. PEUT lever.

    Les appelants publics passent par :func:`offres_tailles_publique`, qui pose
    le filet. Cette fonction reste nue pour que les tests voient l'erreur.
    """
    contexte = _contexte(devis)
    if contexte is None:
        return None

    avec_servable = 'avec' in list((data or {}).get('variantes_servables') or [])
    # BAT-DIFF (17/09/2026) — option « avec » servie SANS batterie chiffrée
    # (« Hybride, batterie plus tard ») : l'explorateur de tailles n'a pas de
    # variante « avec batterie ». Le moteur y composerait des banques de
    # catalogue (Éco/Max) que le client n'a pas demandées, sous une bascule
    # « Avec batterie » que son devis contredit — des prix qu'aucune page ne
    # porte. Les tailles se servent « sans » seulement ; l'option hybride du
    # client reste sur ses cartes d'option (le devis officiel).
    if bool((data or {}).get('avec_batterie_differee')):
        avec_servable = False
    stockees = lire_config_stockee(devis)

    nb_devis = _positif((data or {}).get('nb_panneaux_sans')) \
        or _positif((data or {}).get('nb_panneaux_avec'))
    champs = _champs_des_tailles(contexte, nb_devis)
    if 'recommande' not in champs:
        # Sans le champ du devis lui-même, il n'y a pas d'ancre : les deux
        # autres tailles n'auraient rien à quoi se comparer.
        return None

    # L'ORDRE DE DÉDUPLICATION N'EST PAS L'ORDRE D'AFFICHAGE, et la nuance est
    # LE point délicat de la convergence. Affiché, c'est Éco → Recommandé →
    # Max. Mais quand deux tailles désignent le MÊME champ, celle qui doit
    # survivre est TOUJOURS Recommandé : c'est le devis officiel, la seule
    # carte qui a le droit d'ouvrir la signature. Dédupliquer dans l'ordre
    # d'affichage aurait laissé « Éco » absorber le devis et fait disparaître
    # la carte Recommandé d'un dossier dont l'optimum EST déjà le devis — le
    # cas le plus fréquent d'un devis bien dimensionné.
    offres, champs_vus = [], {}
    # COP2-V3 — un devis à composition IMPOSÉE ne sert que « Recommandé » :
    # Éco / Max composeraient un autre kit que celui imposé.
    for cle in cles_tailles_servies(devis):
        nb_panneaux = champs.get(cle)
        entree = stockees.get(cle) or {}
        config = entree.get('config') or {}
        ajuste = bool(entree.get('ajuste'))
        if config.get('nb_panneaux'):
            nb_panneaux = int(config['nb_panneaux'])
        if not nb_panneaux:
            continue
        # CONVERGENCE — deux tailles sur le MÊME champ, sans configuration
        # ajustée qui les distinguerait, sont UNE taille. La liste collapse ;
        # elle ne se remplit jamais d'un intermédiaire fabriqué.
        signature = (nb_panneaux, _signature_config(config))
        if signature in champs_vus:
            continue
        champs_vus[signature] = cle

        # HONNÊTETÉ, ET ELLE SE DÉCIDE AVANT DE CALCULER. La bascule « avec
        # batterie » n'existe que si ce devis SERT réellement l'option
        # (``variantes_servables`` — la capacité PHYSIQUE des lignes, pas le
        # scénario déclaré) ; sinon la variante disparaît PARTOUT, CTA compris.
        # Le drapeau descend jusqu'au calcul plutôt que de filtrer après coup :
        # composer une banque puis balayer douze jours types pour JETER le
        # résultat coûtait deux passages horaires par taille sur un endpoint
        # public NON CACHÉ.
        if cle == 'recommande' and not ajuste:
            cartes = {
                'sans': (_carte_du_devis(contexte, data, 'sans')  # T4-X4-004
                         if 'sans' in ((data or {}).get('variantes_servables', ['sans']) or []) else None),
                'avec': (_carte_du_devis(contexte, data, 'avec')
                         if avec_servable else None),
            }
        else:
            cartes = _carte_moteur(contexte, nb_panneaux, config,
                                   avec_servable=avec_servable)
        if cartes.get('sans') is None and cartes.get('avec') is None:
            continue

        offre = {
            'cle': cle,
            'titre': TITRES[cle],
            'recommande': cle == 'recommande',
            'est_le_devis': bool(cle == 'recommande' and not ajuste),
            'ajuste': ajuste,
            'config': _config_publique(cartes, contexte),
        }
        for variante in ('sans', 'avec'):
            carte = cartes.get(variante)
            if carte is not None:
                offre[variante] = carte
        if 'sans' not in offre and 'avec' not in offre:
            continue
        offres.append(offre)

    if not offres:
        return None
    # Retour à l'ORDRE D'AFFICHAGE (Éco → Recommandé → Max) après la
    # déduplication, qui, elle, priorisait le devis.
    offres.sort(key=lambda o: CLES.index(o['cle']))
    _poser_diff_familles(offres)
    _retirer_champs_prives(offres)

    horizon, escalade = _horizon_et_escalade()
    bloc = {'avec_servable': bool(avec_servable), 'offres': offres}
    if contexte.module_batterie_kwh:
        bloc['module_batterie_kwh'] = round(
            float(contexte.module_batterie_kwh), 2)
    if contexte.capacite_toit and contexte.toit_max:
        # LA CONTENANCE MESURÉE, ET ELLE SEULE. La clé s'appelle « plafond du
        # toit » : publier sous ce nom le nombre de panneaux DESSINÉS était le
        # même mensonge que celui qui effondrait la carte Max, et y publier le
        # MUR PHYSIQUE (aire ÷ empreinte, large par construction) en serait un
        # autre — ce mur sert à refuser une taille impossible, jamais à
        # annoncer au client ce que son toit tient. Sans mesure : pas de clé.
        bloc['plafond_toit_panneaux'] = int(contexte.toit_max)
    if escalade is not None:
        bloc['escalade_tarifaire_pct'] = escalade
    if horizon is not None:
        bloc['horizon_annees'] = horizon
    return bloc


def _signature_config(config):
    """Ce qui rend DEUX tailles réellement différentes à champ égal."""
    equipements = (config or {}).get('equipements') or {}
    return (
        (config or {}).get('batterie_nb_modules'),
        tuple(sorted((str(k), str(v)) for k, v in equipements.items())),
    )


def _config_publique(cartes, contexte):
    """La configuration à préremplir dans la demande de modification.

    C'est ce que le vendeur LIRA quand le client clique « Demander cette
    configuration » : le champ, la banque, le calibre. Rien de plus — ni prix,
    ni marge, ni nomenclature.
    """
    # LE CHAMP DE BASE VIENT DE « SANS », PAS DE « AVEC ». Sur un devis L-2OPT
    # dont les deux options portent des champs différents (22 sans / 26 avec),
    # prendre « avec » aurait fait dire au CTA « 26 panneaux » alors que la
    # carte affichée en dit 22 : le vendeur aurait reçu une demande que le
    # client n'a pas faite. Éco et Max, eux, portent le même champ des deux
    # côtés — la préférence n'y change rien.
    reference = cartes.get('sans') or cartes.get('avec') or {}
    config = {'nb_panneaux': int(reference.get('nb_panneaux') or 0)}
    banque = (cartes.get('avec') or {}).get('batterie') or {}
    config['batterie_nb_modules'] = int(banque.get('nb_modules') or 0)
    if config['batterie_nb_modules'] and contexte.module_batterie_kwh:
        config['batterie_module_kwh'] = round(
            float(contexte.module_batterie_kwh), 2)
    return config


def _poser_diff_familles(offres):
    """« Ce qui change » — familles seulement, et JAMAIS sur la référence.

    SE TAIT QUAND LA RÉFÉRENCE N'EST PAS SÛRE. Si une ligne du devis n'a pas pu
    être rattachée à un rôle catalogue (``_familles_fiables`` faux), la liste
    de familles de la référence est peut-être incomplète — et un « Éco ajoute :
    onduleur » calculé contre une référence trouée serait une accusation
    fausse. Mieux vaut aucune table de comparaison qu'une table qui ment.
    """
    reference = next((o for o in offres if o['cle'] == 'recommande'), None)
    if reference is None:
        return
    for offre in offres:
        if offre['cle'] == 'recommande':
            continue
        for variante in ('sans', 'avec'):
            carte = offre.get(variante)
            base_carte = reference.get(variante) or {}
            base = base_carte.get('familles')
            if carte is None or not base or not carte.get('familles'):
                continue
            if base_carte.get('_familles_fiables') is False:
                continue
            diff = _diff_familles(carte['familles'], base)
            if diff:
                carte['familles_diff'] = diff


def _retirer_champs_prives(offres):
    """Retire les champs de travail ``_*`` — ils ne sortent JAMAIS du serveur.

    Ils portent des décisions internes (la référence est-elle fiable ?), pas
    des faits sur l'installation : les servir agrandirait le contrat public
    d'un champ que personne n'a demandé et que la page devrait ignorer.
    """
    for offre in offres:
        for variante in ('sans', 'avec'):
            carte = offre.get(variante)
            if not isinstance(carte, dict):
                continue
            for cle in [c for c in carte if str(c).startswith('_')]:
                carte.pop(cle, None)


def offres_tailles_publique(devis, data, cles_servies=None):
    """Le bloc pour le payload public — best-effort, ne lève JAMAIS.

    MÊME patron que ``_echelle_paliers_batterie_publique`` : toute exception
    est journalisée et la clé DISPARAÎT du payload. Un bloc additif ne fait
    jamais tomber la page d'un client.

    Servi IDENTIQUE aux deux niveaux de partage : il ne porte que des natures
    de nombres DÉJÀ publiques ailleurs sur la page (tailles, prix TTC,
    économies, payback, couverture) — jamais un prix d'achat, jamais une marge
    (règle #4), jamais un calibre ni une nomenclature (anticopie).

    ENVOI 1/2/3 OPTIONS (fondateur, 28/08/2026). ``cles_servies`` est
    l'ensemble des tailles que CE LIEN sert (``{'eco', 'recommande', 'max'}``
    au maximum), lu par l'appelant sur ``ShareLink.sections`` — ``None``
    (défaut) = tout est servi, donc tout lien existant garde ses trois cartes.
    Le filtrage a lieu ICI, sur le bloc DÉJÀ dérivé, et jamais dans la
    dérivation : « ce qui change » (``familles_diff``) se calcule contre
    « Recommandé », et la convergence collapse en le regardant lui aussi.
    Retirer une taille en amont changerait donc les CHIFFRES des cartes
    restantes — le client verrait deux pages différentes pour un même devis
    selon ce que le vendeur a coché.

    DEUX TAILLES MINIMUM, ET LE SEUIL PORTE SUR LES CARTES SERVIES. Une
    section « Explorer d'autres tailles » qui n'en montre qu'UNE n'explore
    rien : la clé est alors ABSENTE plutôt que servie à moitié — c'est
    exactement ce que le vendeur DEMANDE quand il n'envoie qu'une option.
    L'API vendeur, elle, sert TOUT ce qui est dérivable (même une seule
    taille) — c'est un écran d'édition, pas une comparaison.
    """
    try:
        bloc = deriver(devis, data)
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning('offres_tailles indisponible', exc_info=True)
        return None
    if not bloc:
        return None
    if cles_servies is not None:
        # « Recommandé » n'est jamais retirable : c'est LE devis (la seule
        # carte autorisée à ouvrir la signature).
        gardees = set(cles_servies) | {'recommande'}
        bloc = dict(bloc)
        bloc['offres'] = [o for o in (bloc.get('offres') or [])
                          if o.get('cle') in gardees]
    if len(bloc.get('offres') or []) < 2:
        return None
    return bloc


# ════════════════════════════════════════════════════════════════════════════
# LA CONFIGURATION STOCKÉE — les seules écritures de ce module
# ════════════════════════════════════════════════════════════════════════════

def lire_config_stockee(devis):
    """``{cle: {config, ajuste, modifie_le, modifie_par}}`` — jamais ``None``.

    Une forme illisible (un devis dont le champ a été édité à la main) est
    traitée comme VIDE : la dérivation moteur reprend la main, jamais une
    demi-configuration appliquée.
    """
    brut = getattr(devis, 'offres_tailles_config', None)
    if not isinstance(brut, dict):
        return {}
    propre = {}
    for cle in CLES:
        entree = brut.get(cle)
        if isinstance(entree, dict) and isinstance(entree.get('config'), dict):
            propre[cle] = entree
    return propre


def enregistrer_config(devis, cle, config, *, utilisateur=None):
    """Écrit la configuration d'UNE taille et la marque « ajustée ».

    LES DEUX AUTRES TAILLES SONT INTOUCHÉES, bit à bit — leur configuration
    comme leur marqueur. C'est l'indépendance par taille que l'écran vendeur
    promet, garantie ici plutôt qu'espérée côté écran.

    AUCUNE ligne, AUCUN total, AUCUN statut du devis n'est touché (règle #4) :
    seul ``offres_tailles_config`` est écrit.
    """
    if cle not in CLES:
        raise ValueError('taille inconnue : %s' % cle)
    stockees = dict(lire_config_stockee(devis))
    stockees[cle] = {
        'config': dict(config or {}),
        'ajuste': True,
        'modifie_le': timezone.now().isoformat(),
        'modifie_par': getattr(utilisateur, 'pk', None),
    }
    _ecrire_colonne(devis, stockees)
    return stockees


def regenerer_taille(devis, cle):
    """Efface la configuration d'UNE taille — le moteur la redérive.

    Les deux autres restent intouchées, marqueur ``ajuste`` compris. C'est
    l'équivalent honnête du « Régénérer depuis le moteur » par taille : on ne
    remplace pas une configuration par une autre, on RETIRE celle du vendeur
    pour que la dérivation reprenne la main.
    """
    if cle not in CLES:
        raise ValueError('taille inconnue : %s' % cle)
    stockees = dict(lire_config_stockee(devis))
    if cle not in stockees:
        return stockees
    stockees.pop(cle, None)
    _ecrire_colonne(devis, stockees or None)
    return stockees


class ApplicationImpossible(Exception):
    """La taille « Recommandé » ne peut PAS être appliquée à ce devis-là.

    ``revision_possible`` reprend la distinction de
    :class:`~apps.ventes.services.SyncLayoutError` : un devis ENVOYÉ se révise
    (une nouvelle version repart en brouillon), un devis accepté/refusé/expiré
    est clos. L'écran affiche le motif tel quel, en français.
    """

    def __init__(self, detail, *, revision_possible=False):
        super().__init__(detail)
        self.detail = detail
        self.revision_possible = revision_possible


def appliquer_au_devis(devis, cle, *, utilisateur=None):
    """APPLIQUE la configuration « Recommandé » AU DEVIS LUI-MÊME.

    LE TROU QUE CECI BOUCHE (ordre fondateur, 29/08/2026). Éco et Max sont des
    cartes d'EXPLORATION : les ajuster change ce que le client voit, et c'est
    tout ce qu'on leur demande. « Recommandé », lui, EST le devis — mais
    l'ajuster n'écrivait QUE ``offres_tailles_config`` : la carte changeait,
    et le devis officiel (ses lignes, ses totaux, son PDF, l'en-tête de la page
    client) ne bougeait pas d'un panneau. Le vendeur croyait modifier son devis
    et ne modifiait qu'une vignette — « les modifications ne changent rien au
    devis », mot pour mot.

    UNE SEULE MACHINERIE DE RECOMPOSITION, JAMAIS UNE SECONDE.
    Le MODE « réconcilier » du pipeline (QJR97 — étape
    :func:`~apps.ventes.domain.resynchronisation.reconcilier`, PV18) est LE
    chemin qui porte un devis vivant à un nouveau compte de panneaux : il
    protège les prix négociés (il ne touche QUE des quantités), suit la
    ferrure, les câbles,
    l'onduleur et la batterie, complète le kit manquant, et — surtout — porte
    DÉJÀ la garde de statut. On lui passe le calepinage DU DEVIS avec le seul
    champ ``result`` réécrit : la géométrie réelle du toit est conservée, seule
    la cible change. Écrire ici une seconde composition aurait recréé
    exactement la divergence que ce module entier existe pour empêcher.

    LES GARDES, ET AUCUNE N'EST FRANCHIE PAR DÉFAUT :

    * **Recommandé seulement.** Éco et Max gardent leur sémantique
      d'exploration ; les appliquer au devis ferait disparaître la comparaison
      que le client est justement en train de lire.
    * **Le statut est LU, jamais écrit** (règle #4) : la garde est le
      prédicat unique ``domain/modifiabilite`` (geste TAILLE) — brouillon et,
      depuis QJR557 (D-QJR5-5), ENVOYÉ corrigé SUR PLACE (instantané avant,
      chatter « corrigé après envoi : taille d'offre », marqueur
      ``resync_apres_envoi``, même lien, statut « envoyé ») ;
      accepté/refusé/expiré refusés avec ``revision_possible`` (« Réviser »).
    * **Une ligne NÉGOCIÉE n'est jamais réécrite en silence.** Une substitution
      de matériel re-tarife la ligne ; si celle-ci porte un prix ou une remise
      qui ne sont plus ceux du catalogue (``_est_au_prix_catalogue``), le geste
      est REFUSÉ en nommant la ligne, jamais appliqué par-dessus.
    * **Le TOIT borne le compte** (F5). Au-dessus de ce que la toiture accepte
      (``dimensionnement.contenance_toit_du_devis`` — la borne même dont les
      trois cartes se servent), le geste est refusé en NOMMANT la contenance.
      Aucune géométrie mesurable ⇒ aucune borne connue ⇒ aucun refus : on ne
      refuse pas au nom d'un toit qu'on n'a pas mesuré.
    * **Un devis « Les deux » reçoit la taille SUR SES DEUX OPTIONS** (F1).
      Chacune garde son identité (son onduleur, sa batterie), mais panneaux,
      structures et socles vont au compte demandé — à la HAUSSE comme à la
      baisse (mode « réconcilier », ``exact=True`` : le compte tapé
      n'est pas une contenance de toit, c'est le devis voulu), et une
      substitution touche TOUTES les lignes du rôle, pas la première.
    * **Tout ou rien.** Le tout tient dans une transaction : un refus tardif
      (substitution en conflit) annule la resynchronisation déjà faite.
    * **La configuration est CONSOMMÉE.** Le devis EST désormais la vérité :
      laisser un marqueur « Ajusté » sur « Recommandé » ferait mentir la carte
      (elle serait redérivée par le moteur au lieu d'être reprise du devis) et
      afficherait un badge que plus rien ne distingue.

    Rend ``{panneaux_avant, panneaux, batterie_modules, substitutions,
    lignes_modifiees, lignes_ajoutees, avertissements}``.
    """
    from django.db import transaction

    from apps.ventes.domain.modifiabilite import (
        TAILLE, debut_de_geste_devis, fin_de_geste_devis,
        passe_outre_deja_accorde, verdict)
    from apps.ventes.domain.pipeline import (
        MODE_RECONCILIER, ORIGINE_RESYNCHRONISATION, IntentionDevis, appliquer)
    from apps.ventes.models import DevisActivity
    from apps.ventes.services import (
        SyncLayoutError, extract_roof_config, rafraichir_etudes_du_devis)

    # QJR557 — la garde de statut du GESTE TAILLE, lue AVANT tout calcul
    # (règle #4 : lue, jamais écrite). Même refus 400 que la resynchro qui
    # suit (``ApplicationImpossible`` + ``revision_possible``).
    # Passe-outre du directeur (vague 2) — accordé par la vue
    # (``offres-tailles/appliquer``) : relu ici, jamais accordé ici.
    garde = verdict(devis, TAILLE)
    if not garde['modifiable'] and not passe_outre_deja_accorde(
            devis, (TAILLE,)):
        raise ApplicationImpossible(
            garde['raison_non_modifiable'] + '.',
            revision_possible=garde['revision_possible'])

    if cle != 'recommande':
        raise ApplicationImpossible(
            'Seule la taille « Recommandé » s\'applique au devis : « %s » est '
            'une taille d\'exploration, montrée au client à côté de l\'offre '
            'officielle.' % TITRES.get(cle, cle))

    entree = lire_config_stockee(devis).get('recommande') or {}
    config = entree.get('config') or {}
    if not config:
        raise ApplicationImpossible(
            'Aucune configuration ajustée sur la taille « Recommandé » : il '
            'n\'y a rien à appliquer au devis.')
    nb_panneaux = int(_num(config.get('nb_panneaux'), 0))
    if nb_panneaux <= 0:
        raise ApplicationImpossible(
            'La configuration « Recommandé » ne porte aucun champ de panneaux '
            ': impossible de recomposer le devis sans lui.')

    contexte = _contexte(devis)
    if contexte is None:
        raise ApplicationImpossible(
            'Ce devis ne permet pas de dériver des tailles (résidentiel, '
            'profil de consommation réel et catalogue tarifé requis) : il ne '
            'peut donc pas en recevoir une.')

    # ── F5 (revue Fable, 29/08/2026) — LE TOIT EST UNE BORNE, PAS UN DÉCOR ──
    #
    # Le sérialiseur ne bornait le compte qu'entre 1 et 500 : rien n'empêchait
    # d'appliquer 40 panneaux à un devis dont le toit a été dessiné pour 10.
    # Le devis partait alors chez le client avec une taille que sa propre
    # toiture ne porte pas, et la première resynchronisation 3D la ramenait au
    # plafond — le compte se mettait à osciller entre deux écrans.
    #
    # LA MÊME BORNE QUE LES CARTES, PAS UNE SECONDE : les trois tailles se
    # dérivent déjà sous ``contenance_toit_du_devis`` (calepinage mesuré, à
    # défaut le mur physique du tracé). Et LA MÊME HONNÊTETÉ : sans géométrie,
    # cette fonction rend ``None`` et il n'y a AUCUNE borne connue — donc aucun
    # refus. On ne refuse jamais au nom d'un toit qu'on n'a pas mesuré.
    from apps.ventes.dimensionnement import contenance_toit_du_devis
    contenance = contenance_toit_du_devis(devis)
    if contenance and nb_panneaux > int(contenance):
        raise ApplicationImpossible(
            'Le toit dessiné sur ce devis n\'accepte que %s panneaux : '
            'impossible d\'en appliquer %s. Agrandissez le tracé dans '
            '« Concevoir la toiture (3D) », ou visez au plus %s panneaux.'
            % (int(contenance), nb_panneaux, int(contenance)))

    panneaux_avant = _compter_panneaux_du_devis(devis)
    modules = int(_num(config.get('batterie_nb_modules'), 0))
    equipements = config.get('equipements') or {}

    with transaction.atomic():
        # QJR557 — sur un ENVOYÉ, l'état vu par le client est capturé AVANT la
        # première écriture du geste entier (resynchro + modules + matériel) ;
        # no-op (None) sur un brouillon.
        avant_geste = debut_de_geste_devis(devis, utilisateur)
        try:
            # ── QJR97 (M5, bascule 5/5a) — LE MODE « RÉCONCILIER » ───────────
            # Ce chemin appelait ``sync_devis_from_layout``, l'autre porte du
            # même geste. Il DEMANDE désormais le mode directement au pipeline,
            # comme la resynchronisation 3D : une seule machinerie, un seul
            # ordonnanceur, et plus deux façons d'entrer dans la même étape.
            resultat = appliquer(devis, IntentionDevis(
                origine=ORIGINE_RESYNCHRONISATION,
                company=getattr(devis, 'company', None),
                user=utilisateur,
                layout=_layout_de_la_taille(devis, contexte, nb_panneaux,
                                            modules, extract_roof_config),
                # F1 — LE COMPTE TAPÉ DEVIENT LE DEVIS. Sur un devis
                # « Les deux » (lignes variantées), le calepinage est
                # normalement un PLAFOND : une option en dessous n'est jamais
                # augmentée. Ici la cible ne décrit pas un toit mais la
                # décision du vendeur — elle s'applique aux DEUX options, à la
                # hausse comme à la baisse. La contenance réelle du toit, elle,
                # a déjà refusé au-dessus.
                exact=True,
                mode=MODE_RECONCILIER,
                # QJR557 suivi — la trace « taille d'offre » posée plus bas
                # couvre le geste entier : pas de seconde trace interne.
                tracer_correction=False))['resynchro']
        except SyncLayoutError as erreur:
            raise ApplicationImpossible(
                erreur.detail,
                revision_possible=erreur.revision_possible) from erreur

        devis.refresh_from_db()
        modules_poses = _porter_modules_batterie(devis, modules)
        substitutions = _substituer_sur_le_devis(devis, equipements,
                                                 contexte)

        # Les quatre études suivent les lignes — sans quoi le devis porterait
        # une composition neuve et un bloc horaire décrivant l'ancienne.
        # QJR47 — ``force=True`` RETIRÉ : appliquer une taille change la
        # composition, donc le kWc et la capacité batterie, donc l'empreinte
        # du bloc horaire et celle des profils comparatifs. Le recalcul a lieu
        # parce qu'il DOIT avoir lieu, plus parce qu'on l'impose.
        rafraichir_etudes_du_devis(devis)

        DevisActivity.objects.create(
            company=getattr(devis, 'company', None), devis=devis,
            kind=DevisActivity.Kind.MODIFICATION,
            field='offres_tailles.recommande',
            field_label='Taille « Recommandé » appliquée au devis',
            old_value='%s panneaux' % panneaux_avant,
            new_value=_resume_applique(resultat.get('panneaux'), modules_poses,
                                       substitutions),
            user=utilisateur)

        # CONSOMMÉE : le devis est désormais la vérité, la carte « Recommandé »
        # redevient sa REPRISE (``_carte_du_devis``) plutôt qu'une dérivation
        # moteur portant un badge « Ajusté » que plus rien ne distingue.
        regenerer_taille(devis, 'recommande')

        # QJR557 — la trace « corrigé après envoi : taille d'offre » (un seul
        # point, ``fin_de_geste_devis`` : SEULEMENT si un contenu visible a
        # changé ; marqueur ``resync_apres_envoi`` ; statut jamais écrit).
        fin_de_geste_devis(devis, utilisateur, avant=avant_geste,
                           objet='taille')

    logger.info(
        'TAILLES: « Recommandé » appliquée au devis %s (%s → %s panneaux, '
        'société %s, par %s)', getattr(devis, 'reference', '?'),
        panneaux_avant, resultat.get('panneaux'),
        getattr(getattr(devis, 'company', None), 'id', '?'),
        getattr(utilisateur, 'username', '?'))
    return {
        'panneaux_avant': panneaux_avant,
        'panneaux': resultat.get('panneaux'),
        'batterie_modules': modules_poses,
        'substitutions': substitutions,
        'lignes_modifiees': resultat.get('lignes_modifiees'),
        'lignes_ajoutees': resultat.get('lignes_ajoutees'),
        'avertissements': list(resultat.get('avertissements') or []),
    }


def _layout_de_la_taille(devis, contexte, nb_panneaux, modules,
                         extract_roof_config):
    """LE CALEPINAGE DU DEVIS, avec la seule CIBLE réécrite.

    La géométrie (zones, pans, tracé du client) est conservée telle quelle :
    on ne redessine pas un toit, on change ce qu'on y pose. Seul ``result``
    est réécrit — le compte visé et son kWc, calculés au wattage RÉEL du
    catalogue (:attr:`_Contexte.panel_watt`), c'est-à-dire celui-là même dont
    les trois cartes tirent leurs chiffres.

    ``annualKwh``/``savings`` sont RETIRÉS plutôt que recopiés : ce sont les
    projections de l'ANCIENNE taille, et ``sync_devis_from_layout`` les
    recopierait telles quelles dans ``etude_params``. Les vraies études sont
    recalculées juste après par ``rafraichir_etudes_du_devis``.

    ``battery`` suit la demande, mais ne RETIRE jamais une batterie que le
    devis vend déjà : une configuration de taille ne porte que des modules
    strictement positifs (le sérialiseur refuse le zéro), elle n'exprime donc
    jamais « enlevez la batterie ».
    """
    layout = dict(getattr(devis, 'roof_layout', None) or {})
    toiture = extract_roof_config(layout)
    watt = _num(getattr(contexte, 'panel_watt', 0)) or _num(
        (toiture or {}).get('panel_watt'), 0)

    result = dict(layout.get('result') or {})
    result.pop('annualKwh', None)
    result.pop('savings', None)
    result['panels'] = int(nb_panneaux)
    result['count'] = int(nb_panneaux)
    if watt > 0:
        result['kwc'] = round(nb_panneaux * watt / 1000.0, 3)
        layout['panelWatt'] = int(round(watt))
    layout['result'] = result

    # ACAL86 (C-ACAL-100) — ``battery`` au format du CONTRAT roof_layout_v2 :
    # objet non vide ou ``None``, jamais un booléen. La capacité est celle
    # des modules de la taille (ou, à défaut, de ceux que le devis vend déjà)
    # quand le module est connu ; sinon une batterie DÉCLARÉE, sans kWh
    # inventé.
    from apps.ventes.domain.dimensionnement_devis import _compter_modules_du_devis
    nb_modules = int(modules or 0) or int(_compter_modules_du_devis(devis) or 0)
    if nb_modules > 0:
        module_kwh = _num(getattr(contexte, 'module_batterie_kwh', None), 0.0)
        layout['battery'] = ({'kwh': round(nb_modules * module_kwh, 2)}
                             if module_kwh > 0 else {'declaree': True})
    else:
        layout['battery'] = None
    layout['scenario'] = ('avec_batterie' if layout['battery'] else 'reseau')
    return layout


def _compter_panneaux_du_devis(devis):
    """Le nombre de panneaux RÉELLEMENT posés (option « sans » d'abord).

    Même lecture par variante que ``_materiel_du_devis`` : sur un devis à deux
    options, le compte affiché est celui de l'option 1, jamais la somme des
    deux — un nombre qui ne décrit aucune installation.

    Lecteurs en aval — une ligne PANNEAU : son rôle RANGÉ d'abord
    (``domain.classe_ligne.est``), sinon les mots-clés d'hier.
    """
    from apps.ventes.domain.classe_ligne import est
    from apps.ventes.domain.dimensionnement_devis import lignes_vendues
    from apps.ventes.services import _is_panel

    total = 0
    for ligne in lignes_vendues(devis, 'sans'):
        if not est(ligne, _is_panel, lambda li=ligne: _is_panel(
                getattr(li, 'designation', '') or ''), devis=devis):
            continue
        total += int(_num(getattr(ligne, 'quantite', 0)))
    return total


def _porter_modules_batterie(devis, modules):
    """Porte la banque du devis à ``modules`` modules. ``None`` = rien touché.

    Une QUANTITÉ, et rien d'autre : ni prix, ni produit, ni TVA. C'est la même
    politique que ``sync_devis_from_layout`` applique déjà aux panneaux, aux
    câbles et à la ferrure — et la raison pour laquelle elle n'a pas besoin de
    la garde de prix négocié : un prix unitaire négocié reste intact.

    Plusieurs lignes batterie (rare) : seule la PLUS GROSSE bouge, même règle
    que la ligne dominante des panneaux.

    Lecteurs en aval — une ligne BATTERIE : son rôle RANGÉ d'abord
    (``domain.classe_ligne.est``), sinon les mots-clés d'hier.
    """
    from decimal import Decimal as _Decimal

    from apps.ventes.domain.classe_ligne import est
    from apps.ventes.domain.dimensionnement_devis import lignes_vendues
    from apps.ventes.domain.lignes import porter_quantite
    from apps.ventes.services import _is_battery

    if not modules:
        return None
    # AMOT31 — « Appliquer » ne modifie QUE des lignes vendues : une ligne
    # optionnelle (add-on hors total) n'est jamais réécrite.
    candidats = [ligne for ligne in lignes_vendues(devis, 'avec')
                 if getattr(ligne, 'produit', None) is not None
                 and est(ligne, _is_battery, lambda li=ligne: _is_battery(
                     getattr(li, 'designation', '') or ''), devis=devis)]
    if not candidats:
        return None
    dominante = max(candidats, key=lambda li: _num(getattr(li, 'quantite', 0)))
    if int(_num(getattr(dominante, 'quantite', 0))) == int(modules):
        return int(modules)
    porter_quantite(dominante, _Decimal(str(int(modules))))
    return int(modules)


def _substituer_sur_le_devis(devis, equipements, contexte):
    """Remplace le PRODUIT des lignes substituées. ``{role: nom}`` appliqué.

    LA GARDE DE LIGNE NÉGOCIÉE EST ICI, ET NULLE PART AILLEURS DANS CE CHEMIN.
    Une substitution re-tarife la ligne : y passer par-dessus un prix ou une
    remise que le commercial a négociés détruirait une décision commerciale
    que personne n'a demandé de revoir. Le geste est donc REFUSÉ EN NOMMANT LA
    LIGNE — l'utilisateur choisit alors de remettre la ligne au catalogue, ou
    de faire la substitution à la main sur l'écran de devis.

    Un rôle qu'aucune ligne du devis ne porte est IGNORÉ (rien à remplacer) —
    ajouter une ligne ici serait une composition, et ce chemin n'en fait pas.

    TOUTES LES LIGNES DU RÔLE, PAS LA PREMIÈRE (F1, revue Fable, 29/08/2026).
    Sur un devis « Les deux (Sans + Avec) », un même rôle porte DEUX lignes —
    une par option. N'en substituer qu'une (``cibles[0]``) faisait vendre au
    même client deux options équipées de PANNEAUX DIFFÉRENTS, sans que rien ne
    le dise. Et le contrôle des lignes négociées passe AVANT la première
    écriture : tout ou rien, jamais une option substituée et l'autre refusée.
    """
    from decimal import Decimal as _Decimal

    from apps.ventes.domain.dimensionnement_devis import lignes_vendues
    from apps.ventes.domain.lignes import poser_prix_unitaire
    from apps.ventes.services import _est_au_prix_catalogue

    if not equipements:
        return {}
    produits = _resoudre_substitutions(
        equipements, company=(contexte.entrees or {}).get('company'))
    if not produits:
        return {}

    lignes = list(lignes_vendues(devis))
    a_ecrire = []
    for role, produit in produits.items():
        cibles = [ligne for ligne in lignes
                  if _role_de_la_ligne(
                      getattr(ligne, 'designation', '') or '', ligne, devis) == role]
        if not cibles:
            continue
        # TOUT LE CONTRÔLE D'ABORD — une seule ligne négociée refuse le geste
        # ENTIER, avant qu'aucune n'ait bougé (la transaction englobante le
        # garantirait aussi, mais un refus qui n'a rien commencé se relit).
        for ligne in cibles:
            if not _est_au_prix_catalogue(ligne):
                raise ApplicationImpossible(
                    'La ligne « %s » porte un prix ou une remise négociés : '
                    'la remplacer par « %s » les effacerait. Remettez la ligne '
                    'au prix catalogue, ou faites la substitution à la main '
                    'sur le devis.'
                    % (getattr(ligne, 'designation', '') or 'sans nom',
                       getattr(produit, 'nom', '') or 'ce produit'))
        a_ecrire.append((role, produit, cibles))

    appliquees = {}
    for role, produit, cibles in a_ecrire:
        for ligne in cibles:
            ligne.produit = produit
            ligne.designation = (getattr(produit, 'nom', '')
                                 or ligne.designation)
            prix = getattr(produit, 'prix_vente', None)
            poser_prix_unitaire(
                ligne, None if prix is None else _Decimal(str(prix)))
            tva = getattr(produit, 'tva', None)
            if tva is not None:
                ligne.taux_tva = _Decimal(str(tva))
            ligne.save(update_fields=['produit', 'designation',
                                      'prix_unitaire', 'taux_tva'])
            appliquees[role] = ligne.designation
    return appliquees


def _resume_applique(panneaux, modules, substitutions):
    """La ligne de chatter — ce qui a RÉELLEMENT changé, rien de plus."""
    morceaux = ['%s panneaux' % (panneaux if panneaux is not None else '?')]
    if modules:
        morceaux.append('%s module(s) de batterie' % modules)
    for role, nom in sorted((substitutions or {}).items()):
        morceaux.append('%s → %s' % (role, nom))
    return ', '.join(morceaux)


def _ecrire_colonne(devis, valeur):
    """Écrit ``offres_tailles_config`` — CETTE COLONNE, ET RIEN D'AUTRE.

    POURQUOI PAS ``devis.save(update_fields=…)``. ``Devis.save`` porte deux
    effets de bord légitimes pour une vraie modification de devis, mais faux
    pour une exploration :

    * SCA47 — il DÉRIVE ET GÈLE ``prix_par_kwc`` (write-once) dès qu'un kWc et
      un total existent. Enregistrer une taille aurait donc pu figer, au
      passage, une colonne interne que rien dans ce geste ne concerne ;
    * VX98 — ``updated_at`` (``auto_now``) aurait avancé, et la page aurait
      affiché « modifié il y a N minutes » sur un devis dont AUCUNE ligne,
      AUCUN total et AUCUN statut n'a bougé.

    Un ``UPDATE`` d'une seule colonne rend donc VRAIE la promesse de ce module
    (règle #4 : une taille est une exploration, le devis officiel ne bouge
    pas) au lieu de se contenter de la déclarer. L'instance en mémoire est
    resynchronisée pour que l'appelant relise ce qu'il vient d'écrire.
    """
    type(devis).objects.filter(pk=devis.pk).update(
        offres_tailles_config=valeur)
    devis.offres_tailles_config = valeur


# COP2-V3 — pont de bas de fichier (anti-cycle) : les tailles servies d'un
# devis à composition imposée. Le marqueur est effacé par les deux gestes
# explicites (« appliquer » / « régénérer ») dans ``views/devis_etudes.py``.
from apps.ventes.domain.composition_imposee import (  # noqa: E402 — fin de module (anti-cycle) (D-ENF22)
    cles_tailles_servies,
)
