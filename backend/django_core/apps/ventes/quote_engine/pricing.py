"""ROI / savings math — loi 82-21 self-consumption-first model.

Pure formulas (Morocco GHI irradiance + per-utility tariff tranches). No I/O,
no network, no Django — safe to call on the fly when generating a quote PDF.

TARIFF POLICY (loi 82-21, June 2026)
--------------------------------------
Savings are SELF-CONSUMPTION-FIRST: only self-consumed kWh are valued.
Surplus injected to the grid is NOT valued — the ANRE BT residential
net-billing tariff is unpublished/unconfirmed; including it would be
fabricating income.

Q7 (décision fondateur du 20/08/2026) — UN SEUL BARÈME NATIONAL : la grille
ONEE vérifiée (SÉLECTIVE au-delà de 150 kWh/mois — franchir une marche
re-tarife TOUT le mois), identique à celle de l'estimateur public. Les trois
distributeurs (ONEE, Lydec, Redal) la lisent ; le nom du distributeur n'est
plus qu'un LIBELLÉ. Les anciennes grilles « approximatives » Lydec/Redal sont
supprimées : jamais vérifiées, elles faisaient diverger la facture d'un même
client selon un champ de formulaire. Une société dont la grille réelle diffère
la SAISIT (Paramètres → Tarification & ROI, ``TariffSettings``), et un devis
peut la surcharger via ``etude_params``.

All tables are TTC tariffs (the customer pays TTC, so the avoided cost
is the TTC tariff).
"""
from __future__ import annotations

# QJR158 (d) — le repli de productible du dépôt vit DANS ``productible`` (module
# pur, sans aucun import : aucun cycle possible). ``pricing`` en portait un
# second, plus bas de 25 %.
from .productible import DEFAULT_PRODUCTIBLE as _PRODUCTIBLE_DEFAUT_CANONIQUE
# D-ENF-ARRONDI-PDF (30/10/2026) — l'arrondi AFFICHÉ, moitié vers le haut (niveau 6).
from .montants import arrondi_affichage, entier_annuel

# ── Utility tranche tables ─────────────────────────────────────────────────────
# Tarifs TTC (MAD/kWh, TVA incluse) au 2026 — grille NATIONALE vérifiée (Q7).
# Source: barèmes ONEE/distributeurs publiés (résidentiel BT, compteur monophasé).
# Ces constantes sont les SEULS prix de référence ; aucun autre fichier ne doit
# porter de prix kWh en dur. Le vendeur peut les surcharger via etude_params.
#
# Format : liste de (plafond_kWh_mensuel, prix_MAD_kWh_TTC).
# La dernière tranche n'a pas de plafond (None = tranche supérieure).
#
# ═══ ORDRE FONDATEUR (18/08) — LE BARÈME RÉSIDENTIEL EST SÉLECTIF ═══════════
# « The client will go down in the price per kWh because he will be below 500
#   kWh per month — I want the new price per kWh to be used so the savings are
#   real. »
# Le barème BT résidentiel marocain n'est PAS purement progressif : il est
# progressif jusqu'au seuil (150 kWh/mois), puis SÉLECTIF — franchir une marche
# re-tarife la TOTALITÉ de la consommation du mois au prix de SA tranche. Un
# foyer à 700 kWh/mois paie donc 1,5958 MAD sur ses 700 kWh ; passé au solaire,
# son résiduel de 280 kWh retombe à 1,1676 MAD sur la totalité — c'est
# exactement la baisse de prix décrite par le fondateur, et elle vaut BEAUCOUP
# plus que les seuls kWh effacés au tarif marginal.


class TrancheTable(list):
    """Table de tranches ``[(plafond_kWh_mensuel | None, prix_MAD_kWh), …]``
    qui PEUT porter la règle SÉLECTIVE marocaine.

    Reste une ``list`` de paires à tous points de vue (itération, indexation,
    égalité avec une liste nue) : une table purement PROGRESSIVE (barème collé
    par le vendeur, surcharge société) est une simple liste et garde
    exactement son comportement historique.

    Attributs :
        selective_threshold  Conso mensuelle (kWh) au-delà de laquelle la
                             facturation bascule en SÉLECTIF (None = table
                             purement progressive).
        boundary_tolerance   Tolérance de bord (kWh) : on n'entre dans la
                             tranche supérieure qu'à +tolérance (bornes
                             nominales 200/300/500 → effectives 210/310/510).
    """

    def __init__(self, pairs, selective_threshold=None, boundary_tolerance=0.0):
        super().__init__(pairs)
        self.selective_threshold = selective_threshold
        self.boundary_tolerance = boundary_tolerance


# ONEE — barème « BASSE TENSION / usage domestique », prix consommateur TTC
# (TVA incluse — ne JAMAIS rajouter de TVA par-dessus). MÊME grille que
# l'estimateur public (apps/web/src/lib/estimatorBrainV2.ts ``REGIE_TARIFF``) —
# site et ERP annoncent désormais la même économie.
#
# SOURCE VÉRIFIÉE (consultée le 18/08/2026) — grille tarifaire officielle
# publiée par une régie de distribution régulée, qui applique le barème
# national : RADEEJ (El Jadida), « Basse Tension : Tarif en DH/kWh TTC »,
# https://radeej.ma/assets/espace%20client/elec%20tarif.pdf — les SIX valeurs
# ci-dessous en sont copiées telles quelles, ainsi que le mécanisme et la
# tolérance. Corroboration indépendante (page mise à jour le 18/08/2026) :
# https://kherba.com/tarifs — mêmes six taux au dix-millième.
#
#   · ≤ 150 kWh/mois → « Tarif Progressif » : 0–100 = 0,9010 ; 101–150 = 1,0732.
#   · > 150 kWh/mois → « Tarif Sélectif » (TOUTE la conso au tarif de SA
#     tranche) : 151–200 = 1,0732 ; 201–300 = 1,1676 ; 301–500 = 1,3817 ;
#     > 500 = 1,5958.
#   · Tolérance, citée mot pour mot par la source : « le tarif sélectif précité
#     sera appliqué en faisant bénéficier les clients d'une tolérance de
#     dépassement de 10 KWh/mois pour chaque tranche de consommation » — d'où
#     les bornes EFFECTIVES 210/310/510.
#
# BASE LÉGALE DU MÉCANISME (le « sélectif » n'est pas une interprétation) :
# arrêtés ministériels n° 2451.14 / 2682.14, BO n° 6275 bis du 22/07/2014,
# appliqués au 01/08/2014 ; le bulletin client Lydec d'août 2014 qui les relaie
# l'écrit noir sur blanc — « facturer la totalité de la consommation mensuelle
# au tarif de la tranche dans laquelle elle se situe » — et confirme le seuil
# de tolérance de 10 kWh. Le tarif de VENTE BT au consommateur n'est PAS publié
# par l'ANRE (elle ne régule que les tarifs d'usage du réseau) : il reste fixé
# par arrêté, d'où le recours aux grilles publiées par les distributeurs. Les
# taux TTC ci-dessus intègrent la hausse étalée sur 4 ans qui a suivi 2014 ;
# refonte tarifaire ANRE annoncée pour ~mars 2027 → re-vérifier à cette date.
#
# HAUT DE GRILLE — POINT OUVERT POUR LE FONDATEUR (18/08). Le fondateur a
# corrigé « ce n'est pas 1,4 mais ~1,69/1,7 » pour la tranche haute : sa
# correction de FOND est confirmée (l'ancien 1,4017 était bel et bien trop bas),
# mais le chiffre exact publié pour l'USAGE DOMESTIQUE > 500 kWh/mois est
# 1,5958. Les taux ~1,69–1,71 de la MÊME grille officielle appartiennent à
# d'AUTRES catégories d'usage : force motrice > 500 kWh = 1,6758 et éclairage
# patenté > 150 kWh = 1,7090 (bi-horaire domestique, heures de pointe = 2,2441).
# On encode donc le taux domestique VÉRIFIÉ, jamais un chiffre inventé ; si le
# fondateur produit une facture récente montrant 1,69 en domestique, cette seule
# ligne change (et son miroir JS).
#
# Remplace l'ancienne grille QX38 (100/250/400/∞ à 0,9010/1,0258/1,2515/1,4017),
# purement progressive et marquée « à confirmer » : elle contredisait la grille
# officielle sur les seuils ET sur les prix, et sous-estimait lourdement
# l'économie d'un foyer du haut de grille.
#
# ═══ ORDRE FONDATEUR (19/08/2026) — TVA 20 % DEPUIS LE 01/01/2026 ══════════
# « for the electricity price the price for tranche 6 is : 1.622856. the price
#   is changing per year, because they change the VAT... so correct all
#   prices and keep them changable in the settings ». La TVA marocaine sur
#   l'électricité est passée 16 % (2024) → 18 % (2025) → 20 % (depuis le
#   01/01/2026) : les SIX prix TTC ci-dessus (RADEEJ, 18/08/2026) étaient donc
#   encore au taux 2025 (18 %), pas au taux en vigueur. Le fondateur a confirmé
#   au dixième de dirham près (facture réelle) que la tranche 6 (> 500 kWh)
#   vaut désormais 1,622856 MAD/kWh TTC — l'ANCRE de la re-dérivation ci-dessous.
#
#   MÉTHODE (reproductible chaque année où la TVA change) : chaque prix TTC
#   2025 (18 %) ci-dessus divise par 1,18 pour retrouver sa base HT (arrondie
#   au cinquième de centime, cohérente avec l'ancre fondateur — HT tranche 6 =
#   1,622856 / 1,20 = 1,35238) ; le nouveau TTC = HT × (1 + taux TVA courant).
#   Bases HT retrouvées (identiques aux 2 décimales millièmes près quel que
#   soit le sens du calcul, TTC 2025 ↔ HT ↔ TTC 2026) :
#     0–100 kWh   : HT 0,76356 → 2025 (18 %) 0,9010  → 2026 (20 %) 0,916272
#     101–210 kWh : HT 0,90949 → 2025 (18 %) 1,0732  → 2026 (20 %) 1,091388
#     211–310 kWh : HT 0,98949 → 2025 (18 %) 1,1676  → 2026 (20 %) 1,187388
#     311–510 kWh : voir la CORRECTION ci-dessous — l'extrapolation « HT
#                   constant » (qui donnait 1,405116) est RÉFUTÉE par facture
#     > 510 kWh   : HT 1,35238 → 2025 (18 %) 1,5958  → 2026 (20 %) 1,622856 ✓ ancre
#   PROCHAINE HAUSSE DE TVA : ce calcul (HT × nouveau taux) reste la méthode de
#   DÉFAUT pour une tranche sans facture — jamais repartir d'un TTC déjà taxé —
#   mais une facture réelle le SUPPLANTE toujours (cf. T5 ci-dessous).
#
# ═══ CORRECTION T5 2026 — DÉCISION FONDATEUR D5 (29/08/2026) ════════════════
# La tranche 311–510 (T5) vaut 1,381704 MAD/kWh TTC, PAS 1,405116.
#
#   PREUVE : facture SRM Casablanca-Settat n° 643769639 du 08/05/2026 (période
#   22/03→21/04/2026, 30 j, 359 kWh, BT domestique, TVA 20 %) — ligne énergie
#   359 × 1,15142 HT = 413,36 HT / 496,03 TTC, soit un TTC unitaire de
#   1,15142 × 1,20 = 1,381704. CORROBORÉE par la facture du 20/01/2026
#   (T5 2025 = 1,17094 HT × 1,18 = 1,3817 TTC).
#
#   CE QUE LA FACTURE RÉFUTE : au passage de TVA 18 → 20 %, le repo avait
#   supposé le HT constant (1,17093 × 1,20 = 1,405116, d'où le TTC monte). Les
#   deux factures montrent l'INVERSE : c'est le TTC qui est resté CONSTANT
#   (1,3817 des deux côtés) et le HT qui a été ABAISSÉ (1,17094 → 1,15142).
#   L'extrapolation gonflait donc la facture actuelle ET les économies de tout
#   client T5 d'environ 1,7 %.
#
#   Les cinq autres tranches gardent leur valeur extrapolée : AUCUNE facture
#   2026 ne les couvre, et on ne bouge pas un chiffre sans preuve (le conflit
#   ouvert sur T6 est noté dans le journal des divergences de ``bareme``).
#
# ÉDITABLE PAR SOCIÉTÉ (19/08/2026) — ces six valeurs restent le DÉFAUT codé
# en dur ; une société peut les surcharger dans Paramètres → Tarification &
# ROI (apps/parametres ``TariffSettings.residential_tiers``, lu au calcul via
# ``apps.parametres.selectors.residential_tranches_for`` — voir builder.py).
# Sans surcharge enregistrée, ces défauts 2026 s'appliquent tels quels.
#
# SECONDE IMPLÉMENTATION INDÉPENDANTE — apps/parametres/models_tariff.py
# ``DEFAULT_RESIDENTIAL_TIERS`` + apps/parametres/tariff.py
# ``monthly_bill_residentiel`` (consommée par apps/ventes/etude.py, pas par le
# moteur de devis) portent la MÊME grille/règle, en Decimal, avec des bornes
# déjà EFFECTIVES au lieu de nominal+tolérance. Volontairement PAS unifiées
# (hors périmètre) — verrouillées d'accord par
# apps/ventes/tests/test_tariff_drift_lock.py : si l'une bouge seule, ce test
# passe au rouge. Le miroir JS frontend/src/features/ventes/solar.js
# ONEE_TRANCHES porte les MÊMES six valeurs 2026 (T5 corrigée comprise).
# MIROIR SITE — ÉCART CONNU ET DATÉ : apps/web/src/lib/estimatorBrainV2.ts
# REGIE_TARIFF et apps/web/src/lib/regieTariff.ts portent ENCORE 1,405116 sur
# T5. La correction D5 y est portée par la tâche QJW (moitié site), hors du
# périmètre ERP : tant qu'elle n'a pas atterri, l'estimateur public annonce une
# facture T5 ~1,7 % plus haute que l'ERP.
ONEE_TRANCHES = TrancheTable(
    [
        (100, 0.916272),    # progressif   0–100  — HT 0,76356 × TVA 20 % (2026)
        (150, 1.091388),    # progressif 101–150  — HT 0,90949 × TVA 20 % (2026)
        (200, 1.091388),    # sélectif 151–200, effectif 151–210 — idem
        (300, 1.187388),    # sélectif 201–300, effectif 211–310 — HT 0,98949 × 1,20
        (500, 1.381704),    # sélectif 301–500, effectif 311–510 — PROUVÉ facture
                            # SRM 08/05/2026 : 1,15142 HT × 1,20 (D5, 29/08/2026)
        (None, 1.622856),   # sélectif > 500,   effectif > 510   — HT 1,35238 × 1,20 (ancre fondateur)
    ],
    selective_threshold=150,
    boundary_tolerance=10,
)

# ── Q7 (décision fondateur du 20/08/2026) — UN SEUL BARÈME NATIONAL ──────────
# Les grilles « approximatives » Lydec et Redal DISPARAISSENT. Elles étaient
# inventées (« à confirmer avec tarif Lydec », trois paliers ronds jamais
# vérifiés) et produisaient, sur un même client, une facture différente de
# celle du barème national — puis un drapeau « approximatif » qui avouait le
# problème sans le corriger. Les trois distributeurs résolvent désormais sur LA
# grille nationale ci-dessus, éditable par société (Paramètres → Tarification &
# ROI). Le nom du distributeur reste un LIBELLÉ (il s'affiche, il ne calcule
# plus) : un délégataire dont la grille réelle diffère se saisit comme
# surcharge société, jamais comme approximation codée en dur.
UTILITY_TABLES = {
    "onee": ONEE_TRANCHES,
    "lydec": ONEE_TRANCHES,
    "redal": ONEE_TRANCHES,
}

# Taux d'autoconsommation par option (estimation documentée, pas de netting)
# Sans batterie : résidentiel marocain typique (pas d'injection valorisée)
AUTOCONSO_SANS = 0.60   # estimation — à affiner avec une étude de consommation
# ORDRE FONDATEUR (18/08) — le forfait « 85 % avec batterie » n'est PLUS le
# modèle : une batterie ne relève pas un taux, elle décale une quantité
# d'énergie RÉELLE égale à sa capacité, une fois par jour. AUTOCONSO_AVEC ne
# survit que comme REPLI documenté : devis explicitement « avec batterie » dont
# la capacité est inconnue (aucune ligne batterie chiffrable), ou taux forcé par
# le vendeur via ``etude_params['autoconso_avec']``. Dès qu'une capacité existe,
# le taux est DÉRIVÉ (``autoconso_avec_ratio``), jamais forfaitaire.
AUTOCONSO_AVEC = 0.85   # repli seulement — voir autoconso_avec_ratio()

# ── Modèle batterie ADDITIF (ordre fondateur 18/08) — MIROIR solar.js ────────
# autoconsommé_avec = 60 % × production + capacité_kWh × 1 cycle/jour.
# PLAFONDS (honnêteté : on ne vend jamais de l'énergie qui n'existe pas) :
#   • jamais plus que la production (la batterie ne décale que l'existant) ;
#   • jamais plus que la consommation réelle quand elle est connue.
BATTERY_CYCLES_PER_DAY = 1
DAYS_PER_YEAR = 365


def autoconso_avec_ratio(
    production_annuelle_kwh,
    battery_kwh,
    *,
    base: float = AUTOCONSO_SANS,
    fallback: float = AUTOCONSO_AVEC,
    conso_annuelle_kwh=None,
) -> float:
    """Taux d'autoconsommation EFFECTIF de l'option « avec batterie ».

    Miroir EXACT de ``solar.js autoconsoAvecRatio`` : mêmes entrées, mêmes
    plafonds, même résultat au chiffre près (un test de parité fixe les valeurs
    des deux côtés). Fonction pure.

    ``battery_kwh`` nul/inconnu → ``fallback`` (l'ancien forfait), seul cas où
    l'on n'a aucune capacité réelle à additionner.
    """
    try:
        prod = float(production_annuelle_kwh or 0)
        cap = float(battery_kwh or 0)
        conso = float(conso_annuelle_kwh or 0)
    except (TypeError, ValueError):
        return fallback
    if prod <= 0:
        return fallback
    if cap > 0:
        ratio = float(base) + (cap * BATTERY_CYCLES_PER_DAY * DAYS_PER_YEAR) / prod
    else:
        ratio = float(fallback)
    ratio = min(1.0, ratio)                      # plafond production
    if conso > 0:
        ratio = min(ratio, conso / prod)         # plafond consommation
    return ratio


# ── Pertes système : 20 % AU TOTAL (ordre fondateur, 18/08) ─────────────────
# QRES54 (2026-07-18) déduisait 14 % de plus du productible stocké — c'était un
# DOUBLE COMPTAGE : les productibles de ``productible.py`` (1651 Casablanca…)
# sont des sorties PVGIS demandées à ``loss=14`` (cf. apps/parametres/pvgis.py),
# donc 14 % de pertes sont DÉJÀ dedans. Le fondateur fixe le total à 20 % :
# on n'applique donc que le COMPLÉMENT, (1 − 20 %)/(1 − 14 %) ≈ 0,9302, pour
# passer d'un productible « net à 14 % » à un productible « net à 20 % ».
# Le nom PRODUCTION_DERATE est conservé (mêmes consommateurs), sa valeur
# change : 0,86 (faux, 26 % cumulés) → 0,9302 (20 % au total, exact).
# MIROIR solar.js SYSTEM_LOSS_TOTAL / PVGIS_BUILTIN_LOSS / PRODUCTIBLE_NET_FACTOR.
SYSTEM_LOSS_TOTAL = 0.20      # pertes système TOTALES retenues (fondateur 18/08)
PVGIS_BUILTIN_LOSS = 0.14     # pertes déjà incluses dans le productible stocké
PRODUCTION_DERATE = (1 - SYSTEM_LOSS_TOTAL) / (1 - PVGIS_BUILTIN_LOSS)

# Prix kWh ONEE de référence (FLAT) — utilisé quand AUCUNE donnée de conso n'est
# disponible. Valeur « raisonnable » de milieu de gamme ONEE ; le résultat est
# présenté comme une ESTIMATION approximative, jamais comme un chiffre précis.
_FALLBACK_KWH_PRICE = 1.20   # MAD/kWh — tranche milieu ONEE (à confirmer)

# Productible annuel de repli (kWh/kWc/an) — le builder peut le surcharger avec
# CompanyProfile.productible_kwh_kwc (DC2), auquel cas la production annuelle et
# le ROI suivent le repère de la société.
#
# QJR158 (d) — UN SEUL REPLI DE PRODUCTIBLE DANS LE DÉPÔT. Ce module gardait
# 1240 « pour byte-identité » alors que le repli canonique est
# ``productible.DEFAULT_PRODUCTIBLE`` (1651, Casablanca) — celui que le builder,
# l'écran et le web servent. Écart : production nette 1 153 kWh/kWc au lieu de
# 1 536, soit −25 % sur « Production estimée ≈ N kWh par kWc et par an », sans
# le moindre drapeau. Le chemin n'est atteint que quand ``productible`` arrive
# vide, c'est-à-dire quand les DEUX ``except`` du builder ont avalé une erreur
# (ils PARLENT désormais) : la seule sortie honnête est alors le même repli que
# partout ailleurs, jamais un second chiffre plus bas.
_DEFAULT_PRODUCTIBLE = _PRODUCTIBLE_DEFAUT_CANONIQUE

# Label affiché quand on dégrade en estimation (pas de données tarifaires)
ESTIMATION_LABEL = "estimation"

# Q7 — plus AUCUNE table approximative : les trois distributeurs lisent la même
# grille nationale (éditable par société). L'ensemble reste défini, VIDE, pour
# les appelants qui l'importent encore ; il ne peut plus rien étiqueter.
APPROX_UTILITIES = frozenset()


def _resolve_tranches(utility=None, tranches_override=None):
    """Résout la table de tranches applicable.

    Returns:
        (table | None, approximatif: bool)
        ``table`` est None quand AUCUNE donnée tarifaire n'existe (l'appelant
        dégrade alors en estimation honnête). Q7 — ``approximatif`` vaut
        DÉSORMAIS toujours False : il n'existe plus de table estimée, les trois
        distributeurs lisant la grille nationale (éditable par société).
    """
    if tranches_override:
        # Une table SÉLECTIVE fournie telle quelle garde sa règle ; une liste de
        # paires nue (le cas du barème collé par le vendeur) reste progressive.
        if isinstance(tranches_override, TrancheTable):
            return tranches_override, False
        return list(tranches_override), False
    if utility and str(utility).lower() in UTILITY_TABLES:
        # Q7 — le distributeur est un LIBELLÉ : la grille est la même pour tous.
        return UTILITY_TABLES[str(utility).lower()], False
    if utility and str(utility).strip():
        # ── CAD167 ── UN DISTRIBUTEUR INCONNU RÉSOUT SUR LA GRILLE NATIONALE.
        # ``UTILITY_TABLES`` ne nommait que trois délégataires : « autre » —
        # et, depuis la décision fondateur du 21/09/2026, les douze SRM
        # régionales — n'y figuraient pas, donc la table était None et
        # l'appelant retombait sur un PRIX PLAT inventé. Pire, la proposition
        # publique masque sa courbe dès que l'inversion se déclare
        # « estimation » : nommer sa vraie SRM faisait DISPARAÎTRE le graphe.
        # Or le barème est NATIONAL et unique (Q7) : un distributeur nommé,
        # quel qu'il soit, lit la même grille. La valeur reste un libellé et
        # ne change toujours aucun prix.
        return UTILITY_TABLES['onee'], False
    return None, False


def _selective_rule(tranches) -> tuple | None:
    """(seuil_kWh, tolérance_kWh) si la table porte la règle SÉLECTIVE, sinon
    None (table purement progressive — comportement historique)."""
    seuil = getattr(tranches, "selective_threshold", None)
    if seuil is None or seuil <= 0:
        return None
    tol = getattr(tranches, "boundary_tolerance", 0.0) or 0.0
    return float(seuil), float(tol)


def _split_tranches(tranches: list, seuil: float) -> tuple:
    """Sépare une table plate en (bandes PROGRESSIVES ≤ seuil, bandes
    SÉLECTIVES > seuil). La bande ouverte (plafond None) est toujours sélective."""
    prog, sel = [], []
    for ceiling, price in tranches:
        if ceiling is not None and ceiling <= seuil:
            prog.append((ceiling, price))
        else:
            sel.append((ceiling, price))
    return prog, sel


def _progressive_bill(kwh_mensuel: float, bandes: list) -> float:
    """Facture PROGRESSIVE (MAD) : chaque kWh au prix de SA tranche."""
    total = 0.0
    remaining = float(kwh_mensuel)
    prev_ceiling = 0.0
    for ceiling, price in bandes:
        if ceiling is None:
            total += remaining * price
            remaining = 0.0
            break
        consumed = min(remaining, ceiling - prev_ceiling)
        total += consumed * price
        remaining -= consumed
        prev_ceiling = ceiling
        if remaining <= 0:
            break
    if remaining > 0 and bandes:
        total += remaining * bandes[-1][1]
    return total


def _monthly_bill_from_kwh(kwh_mensuel: float, tranches: list) -> float:
    """Facture mensuelle TTC (MAD) d'une consommation. SOURCE UNIQUE du prix
    d'un volume mensuel de kWh — miroir EXACT de ``billMAD``
    (apps/web/src/lib/estimatorBrainV2.ts) et de ``monthlyBillFromKwh``
    (frontend/src/features/ventes/solar.js).

    · Table PROGRESSIVE (Lydec, Redal, barème vendeur) : chaque kWh au prix de
      SA tranche — comportement historique inchangé.
    · Table SÉLECTIVE (ONEE, ordre fondateur 18/08) : progressif jusqu'au
      seuil, puis TOUTE la consommation au tarif de sa tranche (tolérance de
      bord incluse), avec un PLANCHER à la facture progressive du seuil — un
      client juste au-dessus du seuil ne paie jamais moins qu'au seuil.

    Monotone non décroissante par construction (les tarifs montent de tranche
    en tranche). 0 kWh → 0 MAD.
    """
    if kwh_mensuel is None or kwh_mensuel <= 0:
        return 0.0
    k = float(kwh_mensuel)
    rule = _selective_rule(tranches)
    if rule is None:
        return _progressive_bill(k, tranches)
    seuil, tol = rule
    prog, sel = _split_tranches(tranches, seuil)
    if k <= seuil:
        return _progressive_bill(k, prog)
    rate = sel[-1][1] if sel else _FALLBACK_KWH_PRICE
    for ceiling, price in sel:
        if ceiling is None or k <= ceiling + tol:
            rate = price
            break
    return max(k * rate, _progressive_bill(seuil, prog))


#: QJR158 (e) — borne HAUTE de la dichotomie (kWh/mois). Elle existait déjà
#: comme garde-fou de boucle (``hi < 1e6``) ; elle devient une borne DÉCLARÉE :
#: au-delà, la facture saisie ne décrit pas un client raccordé sur ce barème
#: résidentiel et le module ne rend plus de nombre.
_BISSECTION_KWH_MAX = 1e6


def _kwh_from_bill_bisect(bill: float, tranches: list) -> float | None:
    """Inverse NUMÉRIQUE de ``_monthly_bill_from_kwh`` pour une table
    SÉLECTIVE — miroir EXACT de ``billToAnnualKwh``
    (apps/web/src/lib/estimatorBrainV2.ts), au facteur 12 près (ici mensuel).

    RÉSOLUTION DES « TROUS » : une règle sélective rend la facture
    DISCONTINUE (à 210 kWh la facture saute de 210 × 1,0732 = 225,37 MAD à
    210 × 1,1676 = 245,20 MAD — aucune consommation ne produit 235 MAD). La
    dichotomie converge vers ``inf{ k : facture(k) ≥ montant }``, donc un
    montant tombé dans un trou est résolu à la BORNE BASSE du saut (ici
    210 kWh) : on ne fabrique jamais une consommation que le barème ne peut
    pas produire, et on choisit le côté PRUDENT (moins de kWh ⇒ système plus
    petit, économies plus petites — jamais l'inverse). Le miroir JS applique
    exactement la même règle.

    QJR158 (e) — HORS PLAGE ⇒ ``None``, JAMAIS LA BORNE. La recherche de borne
    haute s'arrêtait sur ``hi < 1e6`` : une facture qu'aucune consommation
    ≤ 1e6 kWh/mois ne produit faisait converger la dichotomie vers ce plafond,
    et ``kwh_from_bill`` publiait « ≈ 1 024 000 kWh/mois » avec
    ``estimation: False`` — un chiffre de garde-fou de boucle présenté comme un
    résultat exact. On rend désormais ``None`` : l'appelant étiquette
    « estimation », exactement comme le fait déjà la branche ``facture_totale``
    hors plage (QJR142).
    """
    lo = 0.0
    hi = 1000.0
    while (_monthly_bill_from_kwh(hi, tranches) < bill
           and hi < _BISSECTION_KWH_MAX):
        hi *= 2
    if _monthly_bill_from_kwh(hi, tranches) < bill:
        return None
    for _ in range(60):
        mid = (lo + hi) / 2
        if _monthly_bill_from_kwh(mid, tranches) < bill:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def kwh_from_bill(bill_mad, utility=None, tranches_override=None, *,
                  facture_totale=False, charges_fixes_mad=None,
                  millesime=None) -> dict:
    """QF1 — Inverse EXACT du barème : facture mensuelle (MAD TTC) → kWh/mois.

    QJR157 (audit QJR79) — ``facture_totale`` : QUELLE facture le client a-t-il
    saisie ? Ce module inverse une facture d'ÉNERGIE SEULE ; l'écran, lui,
    demande « Votre facture d'électricité mensuelle (MAD) », c'est-à-dire le
    TOTAL — redevance de compteur et TPPAN comprises. Inverser un total avec le
    modèle énergie-seule SURESTIME la consommation : sur la facture SRM de
    référence de ce dépôt, 429 kWh/mois au lieu de 359, soit +19 %.

    ``facture_totale=True`` route l'inversion sur
    ``bareme.kwh_depuis_facture_mad``, qui retranche d'abord les lignes fixes
    et résout la TPPAN par dichotomie sur la facture COMPLÈTE — c'est l'inverse
    exact de ce que le client lit sur son papier.

    ``facture_totale=False`` (DÉFAUT) conserve l'inversion énergie-seule À
    L'OCTET : elle est l'inverse épinglé de ``_monthly_bill_from_kwh`` (garde
    d'aller-retour) et le MIROIR déclaré de ``billToAnnualKwh``
    (``apps/web/src/lib/estimatorBrainV2.ts``) — basculer ce défaut
    unilatéralement désynchroniserait les deux côtés sans que rien ne le voie.
    Les appelants qui reçoivent un TOTAL doivent passer ``facture_totale=True``.

    · Table PROGRESSIVE : parcourt les tranches en accumulant leur coût jusqu'à
      retrouver la facture, puis interpole linéairement DANS la tranche atteinte
      (inversion analytique exacte du modèle progressif) — inchangé.
    · Table SÉLECTIVE (ONEE) : dichotomie sur ``_monthly_bill_from_kwh``
      (``_kwh_from_bill_bisect``), qui est le vrai inverse d'une fonction
      discontinue ; un montant tombé entre deux marches est résolu à la borne
      basse du saut (voir ``_kwh_from_bill_bisect``). Miroir exact du JS.

    Fonction pure, sans I/O.

    Returns dict:
        kwh_mensuel   float — consommation mensuelle estimée (kWh).
        approximatif  bool  — Q7 : plus aucune TABLE n'est estimée (les trois
                              distributeurs lisent la grille nationale), donc
                              False sur tout chemin qui a une table.
                              QJR158 (e) — le docstring affirmait « TOUJOURS
                              False » alors que la branche de repli SANS table
                              (``table is None``) renvoie True depuis Q7 :
                              c'est le seul cas, et il coïncide avec
                              ``estimation``.
        estimation    bool  — True quand AUCUNE table n'est disponible, que la
                              facture est vide, ou qu'elle est HORS PLAGE
                              inversable (QJR158 (e)) : le chiffre est alors
                              une estimation — ou 0 — jamais présenté comme
                              précis.
        label         str   — ESTIMATION_LABEL quand ``estimation`` est True,
                              '' sinon (Q7 : plus aucune table estimée à
                              étiqueter « approximatif »).
    """
    try:
        bill = float(bill_mad or 0)
    except (TypeError, ValueError):
        bill = 0.0
    if bill <= 0:
        # Facture vide/négative → estimation étiquetée, jamais un chiffre précis.
        return {"kwh_mensuel": 0.0, "approximatif": False,
                "estimation": True, "label": ESTIMATION_LABEL}

    table, approx = _resolve_tranches(utility, tranches_override)
    if table is None:
        # Aucune donnée tarifaire → repli plat, étiqueté « estimation ».
        return {"kwh_mensuel": arrondi_affichage(bill / _FALLBACK_KWH_PRICE, 1),
                "approximatif": True, "estimation": True,
                "label": ESTIMATION_LABEL}

    if facture_totale:
        # QJR157 — inversion d'une facture COMPLÈTE : lignes fixes retranchées
        # d'abord, TPPAN résolue avec le kWh cherché (point fixe absorbé par la
        # dichotomie de ``bareme``).
        from . import bareme as _bareme
        sortie = _bareme.kwh_depuis_facture_mad(
            bill, millesime=(millesime if millesime is not None
                             else _bareme.MILLESIME_COURANT),
            tranches=table, charges_fixes_mad=charges_fixes_mad)
        kwh_du_mois = sortie['kwh_mensuel']
        if kwh_du_mois is None:
            # Hors plage inversable (QJR142) : on ne fabrique pas un chiffre.
            return {"kwh_mensuel": 0.0, "approximatif": approx,
                    "estimation": True, "label": ESTIMATION_LABEL}
        return {"kwh_mensuel": round(kwh_du_mois, 1), "approximatif": approx,
                "estimation": False,
                "label": "approximatif" if approx else ""}

    if _selective_rule(table) is not None:
        _kwh = _kwh_from_bill_bisect(bill, table)
        if _kwh is None:
            # QJR158 (e) — facture hors plage inversable : même sortie que la
            # branche ``facture_totale`` (QJR142), jamais la borne de boucle.
            return {"kwh_mensuel": 0.0, "approximatif": approx,
                    "estimation": True, "label": ESTIMATION_LABEL}
        return {"kwh_mensuel": round(_kwh, 1),
                "approximatif": approx, "estimation": False,
                "label": "approximatif" if approx else ""}

    prev_ceiling = 0.0
    cost_so_far = 0.0
    kwh = None
    for ceiling, price in table:
        if ceiling is None:
            kwh = prev_ceiling + (bill - cost_so_far) / price
            break
        tranche_cost = (ceiling - prev_ceiling) * price
        if cost_so_far + tranche_cost >= bill:
            kwh = prev_ceiling + (bill - cost_so_far) / price
            break
        cost_so_far += tranche_cost
        prev_ceiling = ceiling
    if kwh is None:
        # Table sans tranche ouverte (dernier plafond fini) : extrapole au
        # dernier prix connu — comportement cohérent avec _weighted_kwh_price.
        kwh = prev_ceiling + (bill - cost_so_far) / table[-1][1]
    return {"kwh_mensuel": round(kwh, 1), "approximatif": approx,
            "estimation": False, "label": "approximatif" if approx else ""}


def _weighted_kwh_price(kwh_mensuel: float, tranches: list) -> float:
    """Prix EFFECTIF du kWh (MAD/kWh) pour une consommation mensuelle donnée :
    la facture du mois divisée par ses kWh — une seule source de vérité, celle
    de ``_monthly_bill_from_kwh``.

    · Table PROGRESSIVE : moyenne pondérée des tranches traversées (identique
      au comportement historique).
    · Table SÉLECTIVE (ONEE) : le prix de SA tranche, appliqué à toute la
      consommation — c'est LE « new price per kWh » de l'ordre fondateur, qui
      BAISSE dès que le client repasse sous une marche (700 kWh → 1,5958 ;
      280 kWh → 1,1676).

    Quand ``kwh_mensuel`` vaut 0, renvoie le prix de la première tranche
    (plancher), comme avant.

    Args:
        kwh_mensuel: Monthly kWh consumption.
        tranches:    List of (ceiling_kWh | None, price_MAD_kWh).
                     None ceiling means "no upper bound."

    Returns:
        Effective price in MAD/kWh, or first-tranche price if no consumption.
    """
    if kwh_mensuel <= 0:
        return tranches[0][1] if tranches else _FALLBACK_KWH_PRICE
    return _monthly_bill_from_kwh(kwh_mensuel, tranches) / kwh_mensuel


def _table_tarifaire(utility: str | None, tranches_override: list | None):
    """QJR156 — LA table qui tarifera, ou ``None`` si aucune n'est connue.

    Source UNIQUE de la résolution (surcharge appelant → distributeur NOMMÉ,
    grille nationale → rien sans distributeur) : le point d'appel a besoin de distinguer « aucune donnée tarifaire »
    de « une grille réelle mais pas de consommation », deux cas que le seul
    drapeau ``is_estimated`` confondrait depuis QJR156.
    """
    # CAD167 — LA résolution de ``_resolve_tranches``, jamais une copie : la
    # copie d'ici ignorait les distributeurs nommés hors table (SRM, « autre »)
    # et tarifait leurs économies au prix plat 1,20 MAD/kWh « estimation ».
    return _resolve_tranches(utility, tranches_override)[0]


def _avg_kwh_price_from_tranches(
    conso_annuelle_kwh: float | None,
    utility: str | None,
    tranches_override: list | None,
) -> tuple[float, bool]:
    """Return (prix_moyen_MAD_kWh, is_estimated).

    Priority:
      1. Caller-supplied ``tranches_override`` list.
      2. ``utility`` NOMMÉ (UTILITY_TABLES, ou tout autre nom — SRM, « autre » —
         sur la grille nationale, CAD167 via ``_resolve_tranches``).
      3. Fallback flat price (_FALLBACK_KWH_PRICE) — ``is_estimated = True``.

    When annual consumption is available, converts it to monthly average for the
    weighted-tranche calculation.

    QJR156 (audit QJR79) — SANS CONSOMMATION, LE PRIX EST UNE ESTIMATION, ET LE
    DIT. Consommation absente ou nulle + distributeur renseigné :
    ``_weighted_kwh_price(0.0, table)`` rend, par construction, le tarif LE PLUS
    BAS de la grille (la tranche 0-100 kWh) — et le tuple sortait
    ``is_estimated=False``. Le PDF imprimait alors « Tarif électricité retenu :
    0,92 MAD/kWh (Lydec) » SANS le mot « estimation », et les économies étaient
    calculées à ce prix. Le cas est atteignable (l'écran ne neutralise le
    distributeur sans consommation que pour ONEE). Le prix reste celui de la
    grille RÉELLE du client — c'est plus honnête qu'un forfait sans rapport avec
    son distributeur — mais il part désormais ÉTIQUETÉ.
    """
    table = _table_tarifaire(utility, tranches_override)
    if table is None:
        # No tariff data → honest fallback
        return _FALLBACK_KWH_PRICE, True

    if not conso_annuelle_kwh or conso_annuelle_kwh <= 0:
        # Grille réelle, mais AUCUNE consommation pour la pondérer : le prix
        # rendu est la borne BASSE de la grille, pas le prix moyen de ce
        # client. On le rend quand même (il vient de son distributeur) mais
        # ÉTIQUETÉ estimation — jamais présenté comme « le tarif retenu ».
        return _weighted_kwh_price(0.0, table), True

    prix = _weighted_kwh_price(conso_annuelle_kwh / 12, table)
    return prix, False


def _parts_mensuelles(repartition):
    """QJR157 — 12 parts mensuelles normalisées (somme = 1), ou ``None``.

    Accepte indifféremment 12 PARTS (somme ≈ 1) ou 12 kWh : on normalise dans
    les deux cas, la grandeur qui compte étant la FORME de l'année. Toute autre
    longueur, valeur illisible ou somme nulle ⇒ ``None`` : l'appelant retombe
    alors sur le mois moyen et le DIT (jamais une répartition inventée).
    """
    if not repartition:
        return None
    try:
        valeurs = [max(0.0, float(v)) for v in repartition]
    except (TypeError, ValueError):
        return None
    if len(valeurs) != 12:
        return None
    total = sum(valeurs)
    if total <= 0:
        return None
    return [v / total for v in valeurs]


#: QJR157 — note de méthode quand la répartition mensuelle du client est
#: inconnue. Sur un barème SÉLECTIF, la facture d'un mois moyen n'est pas la
#: moyenne des douze : le dire est la seule façon honnête de publier ce chiffre.
NOTE_MOIS_MOYEN = (
    "Répartition mensuelle inconnue : la facture annuelle est celle d'un MOIS "
    "MOYEN multiplié par douze. Sur un barème à marches, un mois chargé et un "
    "mois creux ne se compensent pas — transmettez vos douze factures et nous "
    "tarifons chaque mois."
)

#: QJR157 — note de méthode quand les douze mois sont réellement tarifés.
NOTE_DOUZE_MOIS = (
    "Facture annuelle tarifée MOIS PAR MOIS sur la répartition réelle de votre "
    "consommation, chaque mois à sa propre tranche."
)


def two_bills_savings(
    production_kwh,
    conso_annuelle_kwh,
    autoconso_ratio,
    utility=None,
    tranches_override=None,
    *,
    repartition_mensuelle=None,
    charges_fixes_mad=None,
    millesime=None,
    jours_par_mois=None,
) -> dict | None:
    """QF2 — Modèle « deux factures » (économies RÉELLES, au barème).

    facture annuelle SANS solaire  = consommation valorisée au barème ;
    facture annuelle AVEC solaire = consommation résiduelle (après les kWh
    autoconsommés) valorisée au barème — au MÊME barème, mais éventuellement
    dans une tranche PLUS BASSE : sur une grille sélective (ONEE), redescendre
    sous une marche re-tarife TOUTE la consommation restante, ce qui vaut plus
    que les seuls kWh effacés (ordre fondateur 18/08) ;
    économie = facture_sans − facture_avec.

    Le mois est l'unité de tarification : on ne divise jamais l'année avant de
    tarifer (le seuil des marches est MENSUEL).

    Self-consumption-first (loi 82-21) : seuls les kWh autoconsommés réduisent
    la facture — le surplus injecté ne vaut rien (``MENTION_BT``).

    QJR157 (audit QJR79) — LA FACTURE PUBLIÉE COMPTE CE QUE LE CLIENT PAIE
    VRAIMENT. Deux corrections d'un même modèle :

    * ``facture_sans`` ne modélisait que l'ÉNERGIE — ni redevance de compteur
      ni TPPAN — alors que sur le chemin ``savings_model='horaire'`` la MÊME
      vignette est servie par ``bareme`` charges comprises : le même client
      voyait deux factures actuelles différentes selon qu'un bloc horaire
      existe ou non. Les deux factures passent désormais par
      ``bareme.facture_mad`` (les lignes fixes s'annulent dans l'économie, la
      TPPAN suit le kWh et ne s'annule donc pas — c'est justement le point).
    * la docstring promettait « on ne divise JAMAIS l'année avant de tarifer »
      et le code faisait exactement cela. Avec ``repartition_mensuelle``, les
      DOUZE mois sont tarifés chacun à sa tranche ; sans elle, le mois moyen
      reste le repli mais la sortie porte :data:`NOTE_MOIS_MOYEN`.

    Paramètres QJR157 (tous facultatifs, tous à comportement d'avant par
    défaut sauf le passage par ``bareme``) :

    repartition_mensuelle : 12 parts (somme ≈ 1) OU 12 kWh — seule la FORME
        compte, on normalise. Absente/illisible ⇒ mois moyen + note.
    charges_fixes_mad : réglage société des lignes fixes (``None`` ⇒ les
        montants SOURCÉS des factures du fondateur, comme ``bareme``).
    millesime : millésime du barème (``None`` ⇒ ``bareme.MILLESIME_COURANT``).
    jours_par_mois : 12 durées réelles, pour proratiser les bornes TPPAN
        exactement comme le moteur horaire (``None`` ⇒ le mois de référence de
        30 jours du barème, pour les douze).

    Retourne ``None`` quand il manque une VRAIE donnée (pas de table tarifaire,
    pas de consommation, pas de production) : l'appelant dégrade alors vers
    l'ancienne estimation, étiquetée comme telle. Fonction pure.

    Returns dict:
        facture_sans   int  — facture annuelle TTC sans solaire (MAD).
        facture_avec   int  — facture annuelle TTC avec solaire (MAD).
        economie       int  — facture_sans − facture_avec (≥ 0).
        autoconso_kwh  int  — kWh autoconsommés retenus (plafonnés à la conso).
        approximatif   bool — Q7 : toujours False (plus de table estimée).
        note_methode   str  — QJR157 : mois par mois, ou mois moyen ASSUMÉ.
    """
    from . import bareme as _bareme

    table, approx = _resolve_tranches(utility, tranches_override)
    if table is None:
        return None
    try:
        conso = float(conso_annuelle_kwh or 0)
        prod = float(production_kwh or 0)
        ratio = float(autoconso_ratio or 0)
    except (TypeError, ValueError):
        return None
    if conso <= 0 or prod <= 0 or ratio <= 0:
        return None

    parts = _parts_mensuelles(repartition_mensuelle)
    mill = millesime if millesime is not None else _bareme.MILLESIME_COURANT
    jours = [_bareme.TPPAN_JOURS_REFERENCE] * 12
    if jours_par_mois:
        try:
            reels = [float(j) for j in jours_par_mois]
        except (TypeError, ValueError):
            reels = []
        if len(reels) == 12 and all(j > 0 for j in reels):
            jours = reels

    def _facture_annuelle(conso_an):
        """Facture annuelle TTC, lignes fixes et TPPAN comprises."""
        if parts is None:
            detail = _bareme.facture_mad(
                conso_an / 12.0, jours=jours[0], millesime=mill,
                tranches=table, charges_fixes_mad=charges_fixes_mad)
            return detail['total_mad'] * 12.0
        return sum(
            _bareme.facture_mad(
                conso_an * part, jours=jours[index], millesime=mill,
                tranches=table, charges_fixes_mad=charges_fixes_mad,
            )['total_mad']
            for index, part in enumerate(parts))

    facture_sans = round(_facture_annuelle(conso))
    autoconso_kwh = min(prod * ratio, conso)
    residuel = max(0.0, conso - autoconso_kwh)
    facture_avec = round(_facture_annuelle(residuel))
    # Économie dérivée des factures ARRONDIES : la chaîne affichée
    # facture_sans − facture_avec = économie est exacte au dirham.
    return {
        "facture_sans": facture_sans,
        "facture_avec": facture_avec,
        "economie": max(0, facture_sans - facture_avec),
        "autoconso_kwh": round(autoconso_kwh),
        "approximatif": approx,
        "note_methode": NOTE_DOUZE_MOIS if parts else NOTE_MOIS_MOYEN,
    }


# ── QX39 — hypothèses du cashflow 25 ans (source unique, miroir solar.js) ─────
# Documentées et rendues sur le PDF/la proposition ; jamais un chiffre inventé.
CASHFLOW_YEARS = 25
PANEL_DEGRADATION = 0.005        # 0,5 %/an — perte de production annuelle
# QRES54 (fondateur, 2026-07-18) — AUCUNE hausse tarifaire supposée : la
# projection est à tarif constant (la légende du graphe le dit — le modèle
# doit le FAIRE ; l'ancien +2 %/an la contredisait). Seule la dégradation
# panneau (0,5 %/an) érode les économies. Toute hausse réelle du tarif ne
# peut qu'améliorer le résultat.
TARIFF_ESCALATION = 0.0
BATTERY_ROUNDTRIP = 0.90         # rendement aller-retour batterie (option 2)
# ── Q1 (décision fondateur du 20/08/2026) — PROVISION DE REMPLACEMENT ONDULEUR ─
# Le principe mi-vie (IEA PVPS) est confirmé : l'onduleur se remplace vers
# l'année 12. Le MONTANT, lui, n'est plus un pourcentage forfaitaire du CAPEX
# (l'ancien « ≈ 8 % de l'investissement » ne correspondait au prix d'AUCUN
# onduleur réel) : c'est le PRIX TTC de la ligne onduleur du devis, tel qu'il
# est facturé. Aucune ligne onduleur identifiable ⇒ AUCUNE provision, et
# l'hypothèse affichée le DIT. Le palier de la courbe est plus creux qu'avant :
# c'est le chiffre vrai.
INVERTER_REPLACE_YEAR = 12       # remplacement onduleur (année) — optionnel


def compute_cashflow_payback(
    investment: float,
    economie_annee1: float,
    *,
    battery: bool = False,
    years: int = CASHFLOW_YEARS,
    degradation: float = PANEL_DEGRADATION,
    escalation: float = TARIFF_ESCALATION,
    battery_roundtrip: float = BATTERY_ROUNDTRIP,
    battery_share: float | None = None,
    inverter_replace_year: int | None = INVERTER_REPLACE_YEAR,
    inverter_replace_cost: float | None = None,
) -> dict:
    """QX39 — cashflow 25 ans honnête + payback par croisement du cumul à zéro.

    Chaque année : l'économie de base (année 1) est érodée par la dégradation
    panneau (0,5 %/an) MAIS améliorée par l'escalade tarifaire documentée ; la
    batterie applique son rendement aller-retour UNIQUEMENT quand l'option
    porte réellement du stockage (M9 — l'abattement était appliqué
    inconditionnellement, y compris à un devis sans batterie).

    Q1 — ``inverter_replace_cost`` est le PRIX RÉEL de l'onduleur du devis, en
    MAD TTC, retranché à ``inverter_replace_year``. ``None`` ⇒ aucune provision
    (jamais un pourcentage de repli).
    Le payback = première année où le cumul devient ≥ 0 (interpolé dans l'année).
    Renvoie le cashflow annuel, le cumul, le payback (années) et le gain net.

    Z5 (ORDRE FONDATEUR, 20/08/2026) — ``battery_share`` : PART de l'économie qui
    transite RÉELLEMENT par la batterie (0..1). Le rendement aller-retour ne
    s'applique QU'À elle. Sans ce paramètre, le moteur multipliait TOUTE
    l'économie de l'option 2 par 0,90 — y compris la part autoconsommée
    DIRECTEMENT au fil du soleil (le socle de 60 %), qui n'entre jamais dans la
    batterie et ne subit donc aucune perte de charge/décharge. Cette double
    peine allongeait le payback de l'option batterie et rabotait son gain net.
    ``None`` (défaut) conserve le comportement historique pour les appelants
    directs qui n'ont pas la décomposition.
    """
    inv = float(investment or 0)
    base = float(economie_annee1 or 0)
    if base <= 0 or inv <= 0:
        return {
            "payback_years": 0.0, "cashflow": [], "cumulative": [],
            "net_gain": 0.0, "years": years, "jamais_rembourse": False,
        }

    # Z5 — facteur batterie EFFECTIF : la perte aller-retour ne frappe que la
    # part réellement stockée puis restituée. ``battery_share=None`` → forfait
    # historique (0,90 sur tout) ; ``0`` → aucune perte (rien ne transite par la
    # batterie) ; ``1`` → toute l'économie transite (identique au forfait).
    batt_factor = 1.0
    if battery:
        if battery_share is None:
            batt_factor = float(battery_roundtrip)
        else:
            try:
                part = max(0.0, min(1.0, float(battery_share)))
            except (TypeError, ValueError):
                part = 1.0
            batt_factor = 1.0 - (1.0 - float(battery_roundtrip)) * part

    cashflow, cumulative = [], []
    cumul = -inv
    payback = None
    prev_cumul = -inv
    for y in range(1, years + 1):
        prod_factor = (1 - degradation) ** (y - 1)      # dégradation panneau
        tarif_factor = (1 + escalation) ** (y - 1)      # escalade tarifaire
        year_saving = base * prod_factor * tarif_factor
        if battery:
            year_saving *= batt_factor
        year_cf = year_saving
        if (inverter_replace_year and inverter_replace_cost
                and y == inverter_replace_year):
            year_cf -= float(inverter_replace_cost)
        cashflow.append(round(year_cf))
        prev_cumul = cumul
        cumul += year_cf
        cumulative.append(round(cumul))
        # Croisement à zéro → payback interpolé dans l'année.
        if payback is None and cumul >= 0:
            span = cumul - prev_cumul
            frac = (0 - prev_cumul) / span if span else 0.0
            payback = round((y - 1) + frac, 1)

    # ERR-QAC-PAYBACK-JAMAIS-REMBOURSE-25-ANS — un cumul qui ne croise JAMAIS
    # zéro n'est pas « rentabilisé en 25 ans ». ``payback_years`` garde la
    # sentinelle numérique ``years`` (les appelants qui COMPARENT des paybacks
    # la classent ainsi en dernier), mais le drapeau ``jamais_rembourse`` est
    # le contrat de RENDU : aucun gabarit n'imprime plus ce nombre d'années ni
    # ne dessine de point de rentabilité quand il est vrai.
    jamais = payback is None
    if jamais:
        payback = float(years)
    return {
        "payback_years": payback,
        "cashflow": cashflow,
        "cumulative": cumulative,
        "net_gain": round(cumul),
        "years": years,
        "jamais_rembourse": jamais,
    }


def payback_publiable(investissement, economie_annee1, *, stockage=False,
                      part_batterie=None, cout_onduleur_ttc=None,
                      battery_roundtrip=None) -> dict:
    """AMOT29 (C-AMOT-030) — LE payback qu'une surface CLIENT publie.

    Une seule définition, celle du document : le croisement à zéro du
    cashflow 25 ans (:func:`compute_cashflow_payback` — dégradation, provision
    de remplacement de l'onduleur au prix RÉEL de sa ligne, part réellement
    stockée), avec « jamais remboursé » dit comme tel. Le ratio simple
    ``coût ÷ économie`` ne sert plus qu'au TRI interne des tailles.

    Rend ``{'payback_years': float | None, 'jamais_rembourse': bool}`` :
    ``payback_years`` vaut ``None`` quand il n'est pas chiffrable (prix ou
    économie absents) OU quand le cumul ne croise jamais zéro
    (``jamais_rembourse`` vrai) — jamais la sentinelle « 25 ans » publiée.
    La clé reprend le vocabulaire de :func:`compute_cashflow_payback`
    (``payback_years``) : le nom ``payback_annees`` reste aux blocs qui
    PUBLIENT le chiffre (cartes, paliers) — garde QJR48.
    """
    try:
        inv = float(investissement or 0)
        eco = float(economie_annee1 or 0)
    except (TypeError, ValueError):
        return {"payback_years": None, "jamais_rembourse": False}
    if inv <= 0 or eco <= 0:
        return {"payback_years": None, "jamais_rembourse": False}
    kwargs = {"battery": bool(stockage), "battery_share": part_batterie,
              "inverter_replace_cost": cout_onduleur_ttc}
    if battery_roundtrip:
        kwargs["battery_roundtrip"] = float(battery_roundtrip)
    cf = compute_cashflow_payback(inv, eco, **kwargs)
    if cf.get("jamais_rembourse"):
        return {"payback_years": None, "jamais_rembourse": True}
    return {"payback_years": round(float(cf["payback_years"]), 2),
            "jamais_rembourse": False}


def _fr_pct(v) -> str:
    """0.5 -> '0,5' ; 2.0 -> '2' (French decimal comma, no trailing zero)."""
    s = f"{float(v):g}"
    return s.replace(".", ",")


_AVEU_ORIGINE = ("batterie — hypothèse de référence, le constructeur de ce "
                 "produit ne publie pas cette valeur dans notre fiche.")
_REFERENCE_DITE = "batterie — valeur de référence retenue pour cette technologie."


def _notes_origine(cfa) -> dict:
    """RPDF15 — un devis aux règles d'origine (< 3) garde la phrase qu'il a
    imprimée (décision « nouveaux rendus seulement ») ; seul un nouveau rendu
    dit la valeur de référence sans aveu."""
    notes = [str(n).replace(_REFERENCE_DITE, _AVEU_ORIGINE) for n in cfa.get("notes") or []]
    return {**cfa, "notes": notes}


def _hypotheses_rendues(cfa, cout_sans, cout_avec, *, deux_options, regles_2710):
    """RPDF12/RPDF15 — nouveaux rendus (niveau 3) : provision à deux montants
    quand le document a deux options aux onduleurs différents, valeur de
    référence dite sans aveu ; règles d'origine : l'hypothèse d'hier."""
    if not regles_2710:
        return _notes_origine(cfa)
    return _provision_par_option(cfa, cout_sans if deux_options else None, cout_avec)


def _provision_par_option(cfa, cout_sans, cout_avec) -> dict:
    """RPDF8 — deux onduleurs de prix différents : un creux par courbe, donc
    les DEUX montants (clés lues par la légende du PDF) et la phrase
    d'hypothèse qui les nomme ; sinon ``cfa`` tel quel (option unique ou
    onduleurs identiques : rendu inchangé)."""
    if not (cout_sans and cout_avec and cout_sans != cout_avec):
        return cfa
    an = cfa.get("inverter_replace_year") or INVERTER_REPLACE_YEAR
    phrase = (f"Provision de remplacement de l'onduleur en année {an} : "
              f"{_fr_mad(cout_sans)} MAD (option 1) et {_fr_mad(cout_avec)} MAD "
              "(option 2) — le prix de l'onduleur de chaque option, c'est le "
              "palier visible sur chaque courbe de rentabilité.")
    notes = [phrase if str(n).startswith("Provision de remplacement de l'onduleur")
             else n for n in cfa.get("notes") or []]
    return {**cfa, "notes": notes, "inverter_replace_cost_sans": cout_sans,
            "inverter_replace_cost_avec": cout_avec}


def _fr_mad(v) -> str:
    """12345 -> '12 345' (espace fine insécable, format des documents).

    AMOT26 — HALF_UP par ``montants.fmt_dirhams`` (qui garde l'arrondi
    d'origine pour un devis aux règles d'origine, décision 08/10/2026)."""
    from .montants import fmt_dirhams
    return fmt_dirhams(float(v))


def cashflow_assumptions(inverter_replace_cost=None,
                         stockage: bool = False,
                         battery_roundtrip=None,
                         battery_roundtrip_source=None,
                         *,
                         years: int = CASHFLOW_YEARS,
                         degradation: float = PANEL_DEGRADATION,
                         escalation: float = TARIFF_ESCALATION,
                         inverter_replace_year=INVERTER_REPLACE_YEAR) -> dict:
    """QX39 — hypothèses documentées du cashflow, rendues sur le PDF/la
    proposition (autoconsommation d'abord ; revente BT : ``MENTION_BT``).

    QRES1 — chaque idée tient en UNE note (la loi 82-21 et le plafond
    d'injection fusionnés ; plus de « performance garantie 25 ans » redondant
    avec les garanties produit) et les pourcentages s'écrivent à la française
    (« 0,5 %/an », jamais « 0.5 »).

    QJR158 (c) — CE BLOC DÉCRIT LE CALCUL RÉELLEMENT FAIT. Il publiait les
    CONSTANTES du module (``CASHFLOW_YEARS``, ``PANEL_DEGRADATION``,
    ``TARIFF_ESCALATION``, ``INVERTER_REPLACE_YEAR``) alors que
    ``compute_cashflow_payback`` accepte chacune en ARGUMENT : un appelant qui
    projetait sur 15 ans ou avec une escalade non nulle voyait le document
    annoncer 25 ans à tarif constant. Les quatre valeurs se passent désormais,
    et ``calculate_savings_roi`` les définit UNE fois pour le calcul ET pour ce
    bloc. Les défauts reproduisent exactement l'ancien comportement.

    QJR158 (b) — ET IL DIT CE QU'IL NE MODÉLISE PAS. Le cashflow ne retranche
    aucun coût d'exploitation, et ne provisionne ni dégradation ni remplacement
    de BATTERIE — alors que l'onduleur, lui, est provisionné et que le
    rendement aller-retour de la batterie EST modélisé. Aucun de ces deux
    montants n'existe dans le dépôt (les inventer serait un chiffre fabriqué,
    règle fondateur) : ils sont donc ÉNONCÉS, dans les notes qui portent déjà
    l'idée voisine — jamais une puce de plus, la page 3 est à hauteur fixe.
    """
    # ── M9 (audit du 19/08/2026) — LES DEUX HYPOTHÈSES CACHÉES SONT DITES ────
    # Le rendement aller-retour batterie (90 %) et la provision de remplacement
    # onduleur à l'année 12 changent le résultat affiché ; elles étaient
    # appliquées en silence. Elles s'écrivent désormais dans le bloc
    # « Nos hypothèses », comme la dégradation panneau.
    # QJR158 (c) — les pourcentages ÉNONCÉS sont ceux qui ont servi (arguments),
    # plus les constantes du module. QJR158 (b) — la seconde note dit aussi les
    # coûts d'exploitation NON déduits : le cashflow ne retranche ni nettoyage,
    # ni maintenance, ni assurance, et aucun de ces montants n'existe dans le
    # dépôt (on l'écrit plutôt que d'en inventer un).
    _tarif_txt = (
        "aucune hausse du tarif électrique supposée — projection à tarif "
        "constant, toute hausse réelle améliore votre résultat"
        if not escalation else
        f"hausse du tarif électrique supposée "
        f"{_fr_pct(round(float(escalation) * 100, 2))} %/an")
    # AMOT25 — LA mention sourcée unique (constants_82_21.MENTION_BT) ;
    # import local : ce module de calcul reste sans dépendance de tête.
    from .constants_82_21 import MENTION_BT
    notes = [
        f"{MENTION_BT}. Seuls les kWh autoconsommés réduisent la facture.",
        f"Dégradation panneau "
        f"{_fr_pct(round(float(degradation) * 100, 2))} "
        f"%/an intégrée ; {_tarif_txt} ; coûts d'exploitation (nettoyage, "
        "maintenance, assurance) non déduits de ce résultat.",
    ]
    # QJR137 (audit QJR79) — LE RENDEMENT DIT D'OÙ IL VIENT. Il était rendu au
    # client comme s'il décrivait la batterie vendue, alors qu'aucun champ de
    # fiche ne pouvait le porter : 0,90 était un forfait de code. Depuis
    # ``FicheTechnique.bat_rendement_ar_pct``, il peut être PUBLIÉ — et quand
    # il ne l'est pas, la note le dit, exactement comme la provision onduleur
    # dit son absence deux notes plus bas.
    _rt = _fraction_valide(battery_roundtrip)
    _rt_publie = _rt is not None
    if not _rt_publie:
        _rt = BATTERY_ROUNDTRIP
    # QJR158 (b) — la même note porte l'omission SYMÉTRIQUE : le modèle applique
    # la perte aller-retour de la batterie, mais ne provisionne ni sa perte de
    # capacité ni son remplacement sur l'horizon — alors que l'onduleur, lui,
    # est provisionné. L'asymétrie flattait l'option la plus chère
    # (``net_gain_avec`` / ``roi_a``) sans que rien ne le dise.
    _batt_omis = (f" Aucune perte de capacité ni remplacement de la batterie "
                  f"n'est provisionné sur les {int(years)} ans.")
    if stockage:
        if _rt_publie:
            notes.append(
                f"Stockage : rendement aller-retour batterie "
                f"{round(_rt * 100)} % appliqué aux kWh qui transitent par la "
                "batterie (valeur publiée sur la fiche technique du produit "
                "chiffré)." + _batt_omis)
        else:
            notes.append(
                f"Stockage : rendement aller-retour batterie "
                f"{round(_rt * 100)} % appliqué aux kWh qui transitent par la "
                "batterie — valeur de référence retenue pour cette "
                "technologie."
                + _batt_omis)
    # Q1 — le MONTANT de la provision est le prix RÉEL de l'onduleur du devis ;
    # sans ligne onduleur identifiable, la projection le dit au lieu de
    # provisionner un pourcentage inventé.
    if inverter_replace_cost:
        # Z4 (ordre fondateur, 20/08/2026) — cette provision était SILENCIEUSE :
        # elle est le SEUL décrochement de la courbe de rentabilité, et rien ne
        # l'expliquait au client ; une courbe qui change de pente sans raison
        # énoncée se lit comme une erreur. Q1 va plus loin que Z4 : le montant
        # n'est plus « 8 % de l'investissement » (un forfait qui ne
        # correspondait au prix d'AUCUN onduleur réel) mais le prix FACTURÉ de
        # l'onduleur de ce devis. La raison ET le vrai chiffre voyagent ensemble.
        notes.append(
            f"Provision de remplacement de l'onduleur en année "
            f"{inverter_replace_year} : {_fr_mad(inverter_replace_cost)} MAD "
            "(le prix de l'onduleur de ce devis) — c'est le palier visible sur "
            "la courbe de rentabilité.")
    else:
        notes.append(
            "Projection établie hors provision de remplacement onduleur "
            "(aucun onduleur chiffré sur ce devis).")
    return {
        # QJR158 (c) — les valeurs RÉELLEMENT employées par le calcul.
        "years": years,
        "degradation_pct": round(float(degradation) * 100, 2),
        "escalation_pct": round(float(escalation) * 100, 1),
        "battery_roundtrip_pct": round(_rt * 100),
        "battery_roundtrip_applique": bool(stockage),
        # QJR137 — la PROVENANCE du rendement appliqué : la fiche du produit
        # chiffré, ou l'hypothèse de référence. Un lecteur du bloc ne peut plus
        # confondre les deux.
        "battery_roundtrip_source": (
            battery_roundtrip_source if _rt_publie
            else 'hypothese:pricing.BATTERY_ROUNDTRIP'),
        "battery_roundtrip_publie": _rt_publie,
        "inverter_replace_year": inverter_replace_year,
        # Montant RÉEL provisionné (MAD TTC) ou None — lu par la légende de la
        # courbe 25 ans, qui affiche le chiffre plutôt qu'un pourcentage.
        "inverter_replace_cost": (arrondi_affichage(float(inverter_replace_cost))
                                  if inverter_replace_cost else None),
        "notes": notes,
    }


#: CJ2a — écart RELATIF de puissance au-delà duquel un bloc horaire est jugé
#: PÉRIMÉ. Le bloc est calculé pour une puissance donnée ; si le devis a été
#: repuissancé depuis (lignes éditées, panneaux ajoutés) sans que l'étude soit
#: rafraîchie, ses économies ne décrivent plus CE devis. 2 % absorbe les
#: arrondis kWc/panneaux sans laisser passer un vrai changement de taille.
_HORAIRE_TOLERANCE_KWC = 0.02


def _fraction_valide(valeur):
    """QJR137 — une fraction ∈ ]0, 1], sinon ``None`` (jamais un 0 fabriqué).

    Un rendement illisible, nul ou > 1 n'est pas un rendement : le renvoyer à
    ``None`` fait retomber l'appelant sur l'hypothèse de référence DÉCLARÉE,
    au lieu d'annuler en silence tout ce que la batterie restitue.
    """
    try:
        v = float(valeur)
    except (TypeError, ValueError):
        return None
    return v if 0 < v <= 1 else None


def _lire_etude_horaire(bloc, puissance_kwc=None) -> dict | None:
    """CJ2a — lit le bloc ``etude_params['etude_horaire']`` de façon DÉFENSIVE.

    Renvoie ``None`` dès que le bloc est absent, malformé, ou ne porte pas les
    grandeurs indispensables (production et consommation strictement
    positives) : l'appelant garde alors son modèle « factures » ou son forfait
    étiqueté. Un bloc douteux ne doit JAMAIS remplacer un calcul honnête.

    La série mensuelle n'est retenue que si elle compte exactement 12 mois :
    une série partielle (un mois sans forme PVGIS) reste une information utile
    dans le bloc d'étude, mais ne peut pas servir de répartition annuelle.

    Fonction pure — ``pricing`` n'importe rien (pas même ``etude_horaire``) :
    il reçoit un dict déjà calculé, exactement comme il reçoit ``etude``.
    """
    if not isinstance(bloc, dict):
        return None
    annuel = bloc.get("annuel")
    mois = bloc.get("mois")
    if not isinstance(annuel, dict) or not isinstance(mois, list):
        return None
    try:
        prod = float(annuel.get("production_kwh") or 0)
        conso = float(annuel.get("consommation_kwh") or 0)
        eco_sans = float(annuel.get("economie_sans_mad") or 0)
        eco_avec = float(annuel.get("economie_avec_mad") or 0)
        auto_sans = float(annuel.get("taux_autoconso_sans") or 0)
        auto_avec = float(annuel.get("taux_autoconso_avec") or 0)
    except (TypeError, ValueError):
        return None
    if prod <= 0 or conso <= 0:
        return None
    # QJR158 (a) — LES ÉCONOMIES SONT LA RAISON D'ÊTRE DU BLOC. La garde
    # ci-dessus ne couvrait que la production et la consommation : un bloc
    # horaire mutilé (économies absentes, nulles ou négatives) passait donc, et
    # ``calculate_savings_roi`` posait ``savings_model='horaire'``,
    # ``savings_estimated=False`` et ``economie_opt1/2 = 0`` — le document
    # annonçait « la méthode la plus fine de ce document » (builder) AVEC une
    # économie nulle, au lieu de retomber sur le modèle « factures » qui, lui,
    # aurait chiffré. Un bloc qui ne sait pas dire l'économie n'est pas un bloc.
    if eco_sans <= 0 or eco_avec <= 0:
        return None
    if len(mois) != 12:
        return None

    # GARDE ANTI-PÉRIMÉ : le bloc dit pour quelle puissance il a été calculé.
    # Si le devis ne fait plus cette puissance, ses chiffres décrivent une
    # AUTRE installation — on préfère le repli honnête à un chiffre précis et
    # faux (c'est la même logique que la règle Z2, appliquée à la fraîcheur).
    #
    # QJR158 (a) — ELLE S'APPLIQUE AUSSI QUAND LA PUISSANCE EST INCONNUE. Le
    # ``if puissance_kwc:`` sautait TOUTE la vérification dès que l'appelant
    # passait 0 ou ``None`` : un bloc calculé pour une autre installation
    # entrait alors sans le moindre contrôle. Une puissance de devis absente
    # n'autorise pas à faire confiance — elle empêche de vérifier, donc le
    # bloc est refusé (même doctrine que ``_bankable_decrit_ce_champ``).
    # ``None`` = l'appelant ne DEMANDE pas la vérification (lecture de forme
    # pure, valeur par défaut du paramètre) ; 0 = il la demande sur une
    # puissance inconnue, et c'est précisément le cas qui doit refuser.
    if puissance_kwc is not None:
        try:
            kwc_bloc = float(bloc.get("kwc") or 0)
            kwc_devis = float(puissance_kwc)
        except (TypeError, ValueError):
            return None
        if kwc_bloc <= 0 or kwc_devis <= 0:
            return None
        if abs(kwc_bloc - kwc_devis) / kwc_devis > _HORAIRE_TOLERANCE_KWC:
            return None
    try:
        eco_s_monthly = [round(float(m["economie_sans_mad"])) for m in mois]
        eco_a_monthly = [round(float(m["economie_avec_mad"])) for m in mois]
    except (TypeError, ValueError, KeyError):
        return None

    # ── CJ2b — LA SÉRIE « AVANT » DU BLOC HORAIRE ────────────────────────────
    # Douze factures MENSUELLES, reconstituées par le barème à partir de la
    # consommation du mois — laquelle descend elle-même des factures RÉELLES
    # du client (inversion du barème, cf. ``etude_horaire.profil_depuis_
    # factures``). Ce n'est donc PAS le proxy circulaire que M1 a tué (« facture
    # ≈ économie supposée ÷ taux forfaitaire ») : la chaîne part d'un montant
    # réellement payé et y revient. Elle rend au document sa série « avant »
    # quand le client n'a donné qu'une facture d'hiver au lieu des douze.
    #
    # Garde STRICTE, comme partout ailleurs ici : douze valeurs numériques
    # strictement positives, sinon ``None`` — le reste du bloc reste utilisable
    # (les économies ne dépendent pas de cette série).
    factures_avant = None
    try:
        _candidats = [float(m["facture_avant_mad"]) for m in mois]
        if len(_candidats) == 12 and all(v > 0 for v in _candidats):
            factures_avant = [round(v) for v in _candidats]
    except (TypeError, ValueError, KeyError):
        factures_avant = None

    def _entier(valeur):
        try:
            return round(float(valeur))
        except (TypeError, ValueError):
            return None

    return {
        # Lot 23 — ``entier_annuel`` = ``round()`` au pair (inchangé sur ces
        # flottants) : LA fonction que la synchronisation et l'étude reprise
        # partagent désormais avec ce bloc.
        "prod_kwh": entier_annuel(prod),
        "eco_sans": entier_annuel(eco_sans),
        "eco_avec": entier_annuel(eco_avec),
        "autoconso_sans": auto_sans,
        "autoconso_avec": auto_avec,
        # COUV-HOR (fondateur, 29/09/2026) — la couverture DU MOTEUR : son
        # autoconsommé ÷ SA consommation, inversée des mêmes factures. La donut
        # la lit telle quelle ; ``None`` sur un vieux bloc qui ne la porte pas.
        "couverture_sans": _fraction_valide(annuel.get("couverture_sans")),
        "couverture_avec": _fraction_valide(annuel.get("couverture_avec")),
        "facture_sans": _entier(annuel.get("facture_avant_mad")),
        "facture_avec_s": _entier(annuel.get("facture_apres_sans_mad")),
        "facture_avec_a": _entier(annuel.get("facture_apres_avec_mad")),
        "eco_s_monthly": eco_s_monthly,
        "eco_a_monthly": eco_a_monthly,
        # CJ2b — série « avant » + provenance de la consommation, pour que le
        # document sache si la VARIATION mensuelle est mesurée ou répétée.
        "factures_avant_monthly": factures_avant,
        "source_consommation": (bloc.get("source_consommation") or None),
        # QJR137 — le rendement aller-retour RÉELLEMENT appliqué par le moteur
        # horaire, quand il est PROUVÉ (publié sur la fiche des batteries de ce
        # devis). Absent du bloc ⇒ le moteur a appliqué l'hypothèse de
        # référence, et les hypothèses affichées le disent.
        "battery_roundtrip": _fraction_valide(bloc.get("rendement_batterie")),
        "battery_roundtrip_source": (
            bloc.get("rendement_batterie_source") or None),
    }


# Clé solaire saisonnière (somme = 1) : forme d'une économie annuelle
# répartie sur douze mois quand aucun moteur n'a calculé les mois un par un.
# AMOT27 (C-AMOT-027) — DÉRIVÉE des poids GHI sourcés
# (``constants.MOROCCO_SOLAR_MONTHLY_WEIGHTS``, table verrouillée DC9) : la
# MÊME forme que la production imprimée ; plus aucun littéral recopié.
from .constants import MOROCCO_SOLAR_MONTHLY_WEIGHTS as _POIDS_GHI  # noqa: E402 — fin de module (anti-cycle) (D-ENF22)

CLE_SOLAIRE_MENSUELLE = tuple(_POIDS_GHI)
#: Décision fondateur 08/10/2026 (« nouveaux rendus seulement ») — la clé
#: LITTÉRALE d'avant AMOT27, gardée pour les seuls devis envoyés avant la
#: correction (``Devis.regles_calcul = 1``) : le client relit ce qu'il a reçu.
from .constants import CLE_SOLAIRE_MENSUELLE_HISTORIQUE  # noqa: E402 — fin de module (anti-cycle) (D-ENF22)


def repartir_mensuel(total, cle=CLE_SOLAIRE_MENSUELLE):
    """AMOT27 — ``total`` (MAD/an) réparti sur 12 mois ∝ ``cle``, au dirham,
    Σ des mois = ``round(total)`` exactement (plus forts restes)."""
    from decimal import Decimal as _D, ROUND_HALF_UP as _HALF_UP
    cible = int(_D(str(float(total or 0))).quantize(
        _D("1"), rounding=_HALF_UP))
    poids = [float(p) for p in cle]
    somme = sum(poids) or 1.0
    bruts = [cible * p / somme for p in poids]
    mois = [int(b) for b in bruts]
    reste = cible - sum(mois)
    ordre = sorted(range(len(bruts)), key=lambda i: bruts[i] - mois[i],
                   reverse=True)
    for i in ordre[:max(0, reste)]:
        mois[i] += 1
    return mois


def repartir_economie_plafonnee(economie_annuelle, factures_mensuelles,
                                cle=CLE_SOLAIRE_MENSUELLE):
    """ERR-QAC-GRAPHE-MENSUEL-CLE-SOLAIRE — répartit une économie ANNUELLE sur
    douze mois par la clé solaire ``cle``, PLAFONNÉE à la facture de chaque
    mois, le reliquat au prorata de la marge restante des autres mois.

    Hors modèle « horaire », la clé fixe attribuait en juin/juillet jusqu'à
    1,39 mois moyen d'économie : dès que l'économie annuelle approche la
    facture annuelle, les mois d'été dépassaient LEUR facture, le graphe (qui
    plancher chaque mois à la facture) perdait ce débordement, et la page 1
    imprimait une économie annuelle 3 à 12 % sous celle de la carte option.
    Ici : Σ des douze valeurs = ``round(economie_annuelle)`` (tant que la
    somme des factures le permet) et AUCUN mois ne dépasse sa facture.

    Fonction PURE (aucune base, aucun effet) ; rend ``None`` quand les douze
    factures ne sont pas exploitables (l'appelant garde alors la clé seule).
    """
    try:
        factures = [float(v) for v in (factures_mensuelles or [])]
        eco = float(economie_annuelle or 0)
    except (TypeError, ValueError):
        return None
    if len(factures) != 12 or len(cle) != 12 or any(f < 0 for f in factures):
        return None
    if eco <= 0:
        return [0] * 12
    plafonds = [max(0, int(f)) for f in factures]   # entiers : jamais > facture
    cible = min(int(round(eco)), sum(plafonds))
    valeurs = [0.0] * 12
    reste = float(cible)
    ouverts = [i for i in range(12) if plafonds[i] > 0]
    poids = [float(cle[i]) for i in range(12)]
    # Passe 1 : la clé solaire, plafonnée ; passes suivantes : le reliquat au
    # prorata de la MARGE restante (facture − déjà attribué) des mois ouverts.
    premier = True
    for _ in range(24):
        if reste <= 1e-9 or not ouverts:
            break
        if premier:
            base = {i: poids[i] for i in ouverts}
            premier = False
        else:
            base = {i: plafonds[i] - valeurs[i] for i in ouverts}
        total = sum(base.values())
        if total <= 0:
            break
        attribue = 0.0
        for i in ouverts:
            part = min(reste * base[i] / total, plafonds[i] - valeurs[i])
            valeurs[i] += part
            attribue += part
        reste -= attribue
        ouverts = [i for i in ouverts if plafonds[i] - valeurs[i] > 1e-9]
    # Arrondi entier à somme exacte (plus forts restes), sans dépasser le
    # plafond entier d'aucun mois.
    entiers = [min(int(v), plafonds[i]) for i, v in enumerate(valeurs)]
    manque = cible - sum(entiers)
    ordre = sorted(range(12), key=lambda i: valeurs[i] - int(valeurs[i]),
                   reverse=True)
    while manque > 0:
        progres = False
        for i in ordre:
            if manque <= 0:
                break
            if entiers[i] < plafonds[i]:
                entiers[i] += 1
                manque -= 1
                progres = True
        if not progres:
            break
    return entiers


def _economie_avec_nette(economie, facture_avec, part_stockee, *,
                         horaire_une_fois, nette):
    """Part stockée que le cashflow déduit encore, et économie « avec » imprimée.

    AMOT58 — modèle horaire (``horaire_une_fois``) : énergie déjà nette, part
    0. RHOR6 — modèles hors horaire au niveau 3 (``nette``) : l'économie
    imprimée devient nette de la perte aller-retour de sa part stockée, la
    facture « avec » relevée d'autant, part 0 (déduction unique).
    """
    if horaire_une_fois:
        return economie, facture_avec, 0.0
    if not nette or part_stockee <= 0 or economie <= 0:
        return economie, facture_avec, part_stockee
    nette = int(round(
        economie * (1.0 - (1.0 - BATTERY_ROUNDTRIP) * part_stockee)))
    if facture_avec is not None:
        facture_avec = facture_avec + (economie - nette)
    return nette, facture_avec, 0.0


def _grille_nationale_par_defaut(actif, conso_annuelle_kwh, utility,
                                 tarif_kwh_override, tranches_override):
    """ERR-RHOR8 — ``(bareme_national, tranches_override)``. Le barème est
    NATIONAL et unique (Q7) : sans distributeur saisi, une consommation connue
    se tarife par tranche sur la grille nationale (l'écran le fait avec son
    défaut ONEE), jamais au forfait plat. La grille société (déjà en
    ``tranches_override``) reste prioritaire. ``actif`` faux ⇒ inchangé."""
    national = bool(
        actif and (conso_annuelle_kwh or 0) > 0 and not utility
        and not (tarif_kwh_override is not None and tarif_kwh_override > 0))
    if national and _table_tarifaire(utility, tranches_override) is None:
        tranches_override = UTILITY_TABLES["onee"]
    return national, tranches_override


def _production_annuelle(puissance_kwc, prod_factor, pertes_incluses):
    """Production annuelle du PDF : kWc × productible × ``PRODUCTION_DERATE`` ;
    ACAL973 — ``pertes_incluses`` (base de la pose réelle) : sans derate."""
    production_annuelle = round(
        puissance_kwc * prod_factor * PRODUCTION_DERATE)
    if pertes_incluses:
        production_annuelle = round(puissance_kwc * prod_factor)
    return production_annuelle


def calculate_savings_roi(
    puissance_kwc: float,
    total_sans: float,
    total_avec: float,
    *,
    conso_annuelle_kwh: float | None = None,
    utility: str | None = None,
    tarif_kwh_override: float | None = None,
    tranches_override: list | None = None,
    autoconso_sans: float = AUTOCONSO_SANS,
    autoconso_avec: float = AUTOCONSO_AVEC,
    battery_kwh: float | None = None,
    productible: float | None = None,
    fallback_tarif_kwh: float | None = None,
    # M9 — l'option 2 porte-t-elle RÉELLEMENT du stockage ? L'abattement de
    # rendement aller-retour (×0,90) était appliqué inconditionnellement, y
    # compris à un devis SANS batterie : la projection était pénalisée par un
    # équipement absent. None ⇒ déduit de ``battery_kwh``.
    stockage_present: bool | None = None,
    # Q1 — prix TTC RÉEL de l'onduleur de chaque option (provision de
    # remplacement à l'année 12). None ⇒ aucune provision pour cette option.
    inverter_cost_sans: float | None = None,
    inverter_cost_avec: float | None = None,
    # CJ2a — bloc ``etude_params['etude_horaire']`` calculé par
    # ``apps.ventes.etude_horaire``. Présent et valide ⇒ il REMPLACE le modèle
    # forfaitaire (voir le bloc « LE MODÈLE HORAIRE PREND LA MAIN » plus bas).
    # Absent ⇒ comportement byte-identique à avant CJ2a.
    etude_horaire: dict | None = None,
    # QJR409 — réglage société ``TariffSettings.redevance_compteur_mad_mois``,
    # lu par ``etude_horaire._reglages_tarifaires`` (LE lecteur, il n'y en a
    # qu'un) et transmis par ``builder``. Il REMPLACE en bloc les deux lignes
    # fixes du barème, exactement comme sur le chemin « horaire ». ``None`` ⇒
    # les montants SOURCÉS du barème, sortie byte-identique à avant.
    charges_fixes_mad: float | None = None,
    # QJR425 — répartition mensuelle de la consommation (12 parts OU 12 kWh),
    # passée telle quelle à ``two_bills_savings``. Présente ⇒ les douze mois
    # sont tarifés chacun à sa tranche et la sortie porte
    # :data:`NOTE_DOUZE_MOIS` ; ABSENTE (le défaut, et le cas de tous les
    # appelants d'aujourd'hui) ⇒ mois moyen × 12 et :data:`NOTE_MOIS_MOYEN`,
    # sortie byte-identique. C'est le seul chemin par lequel la note « douze
    # mois » devient atteignable depuis l'ERP.
    repartition_mensuelle=None,
    # AMOT15 (C-AMOT-013) — économie annuelle SAISIE (étude du devis). Fournie
    # (> 0), elle REMPLACE l'économie des deux options AVANT le cashflow : le
    # payback de chaque option est le croisement de SA courbe (son prix, la
    # dégradation, la provision onduleur), le gain net 25 ans en découle, la
    # répartition mensuelle suit la clé de forme. Le chiffre saisi est NET (la
    # perte de stockage n'est pas re-déduite). ``None`` ⇒ byte-identique.
    economie_imposee: float | None = None,
    # Décision fondateur 08/10/2026 — « nouveaux rendus seulement ». Vrai par
    # défaut (règles corrigées) ; le builder passe ``False`` pour un devis
    # envoyé avant les corrections (``Devis.regles_calcul = 1``) :
    #   ``rendement_une_fois`` — AMOT58 (part batterie 0 en modèle horaire) ;
    #   ``forme_mensuelle_ghi`` — AMOT27 (répartition GHI au dirham).
    rendement_une_fois: bool = True,
    forme_mensuelle_ghi: bool = True,
    # RHOR6 — niveau de règles 3, passé par ``etude_chiffrage`` (chaîne du
    # document) depuis ``regles_au_moins(devis, 3)``. Faux par défaut : les
    # appelants directs (balayages, miroir JS figé ``solar_calculs``) gardent
    # l'économie « avec » BRUTE jusqu'à l'alignement de l'écran (RGEN5).
    regles_2710: bool = False,
    deux_options: bool = True,
    # ERR-RHOR8 — niveau 5, résidentiel : conso connue sans distributeur ni
    # barème société ⇒ grille nationale (Q7), comme l'écran. Faux ⇒ inchangé.
    bareme_national_defaut: bool = False,
    # ACAL973 — ``productible`` = base de la pose réelle, pertes et ombrage
    # INCLUS : ``PRODUCTION_DERATE`` n'est pas réappliqué. Faux ⇒ inchangé.
    productible_pertes_incluses: bool = False,
) -> dict:
    """Auto-compute annual production, savings and ROI — loi 82-21 model.

    SELF-CONSUMPTION-FIRST (loi 82-21): savings = self-consumed kWh × avoided
    tariff.  Surplus injected to the grid is NOT valued (ANRE BT net-billing
    tariff is unpublished; adding it would fabricate income).

    Tariff resolution order (first wins):
      1. ``tarif_kwh_override`` (explicit flat price — appel direct
         seulement : AMOT47, aucun devis ne le pose plus)
      2. ``tranches_override`` (caller-supplied schedule)
      3. ``utility`` NOMMÉ → grille nationale (ONEE/Lydec/Redal, et depuis
         CAD167 tout autre nom : SRM, « autre ») — aucun distributeur ⇒ 4.
      4. _FALLBACK_KWH_PRICE (flat 1.20 MAD/kWh) — labelled ESTIMATION

    When the fallback fires, the returned dict carries ``savings_estimated=True``
    so callers can label the figure « estimation » and never show it as precise.

    Formulas:
      production_annuelle   = kwc × 1 240 kWh/kWc/an  (GHI moyen Maroc)
      economie_opt1 (sans)  = production × autoconso_sans_eff × prix_kWh
                              où autoconso_sans_eff = min(autoconso_sans,
                              conso/production) quand la conso est connue —
                              on ne valorise jamais des kWh que le client ne
                              consomme pas (correctif 18/08).
      economie_opt2 (avec)  = production × autoconso_avec × prix_kWh
                              où autoconso_avec est DÉRIVÉ de la capacité
                              batterie quand ``battery_kwh`` est fourni
                              (60 % + capacité × 1 cycle/jour, plafonné) —
                              ordre fondateur 18/08.
      roi                   = total_option / economie_annuelle
      monthly               = economie_annuelle × facteur_saisonnier

    Returns a dict directly usable to fill the premium PDF data dict.
    Additional keys vs. the legacy dict:
      ``savings_estimated``   True when tariff data was absent → degrade honestly.
      ``autoconso_sans``      Self-consumption ratio used for option 1.
      ``autoconso_avec``      Self-consumption ratio used for option 2.
      ``tarif_kwh``           Effective kWh price used for the calculation.
      ``utility``             Distributor name resolved (or None).
    """
    # DC2 — productible : repère société (CompanyProfile.productible_kwh_kwc)
    # quand fourni, sinon défaut historique 1240 (byte-identique).
    # Pertes système 20 % AU TOTAL (fondateur 18/08) : le productible stocké
    # étant déjà net de 14 % (PVGIS loss=14), on n'applique que le complément
    # PRODUCTION_DERATE ≈ 0,9302. Toute la chaîne (économies, factures par
    # tranches, couverture, cashflow) raisonne sur cette production NETTE.
    prod_factor = float(productible) if productible and productible > 0 \
        else _DEFAULT_PRODUCTIBLE
    production_annuelle = _production_annuelle(
        puissance_kwc, prod_factor, productible_pertes_incluses and productible)  # ACAL973

    bareme_national, tranches_override = _grille_nationale_par_defaut(
        bareme_national_defaut, conso_annuelle_kwh, utility,
        tarif_kwh_override, tranches_override)

    # Tariff resolution
    if tarif_kwh_override is not None and tarif_kwh_override > 0:
        prix_kwh = float(tarif_kwh_override)
        savings_estimated = False
    else:
        prix_kwh, savings_estimated = _avg_kwh_price_from_tranches(
            conso_annuelle_kwh, utility, tranches_override)
        # DC2 — quand aucune donnée tarifaire n'existe (repli 1.20 « estimation »),
        # préférer le tarif ONEE de la société (CompanyProfile.onee_tarif_kwh) s'il
        # est fourni. Reste marqué « estimation » (pas de données de conso).
        # QJR156 — la condition est explicitement « AUCUNE TABLE », plus
        # « savings_estimated » : depuis QJR156 ce drapeau se lève AUSSI quand
        # une grille réelle existe mais qu'aucune consommation ne la pondère, et
        # dans ce cas-là le prix du distributeur du client vaut mieux qu'un
        # forfait maison. DC2 garde donc exactement son périmètre d'origine.
        # CAD167/COUV-HOR — « aucune table » = AUCUN distributeur : un nom
        # (SRM, « autre ») résout sur la grille nationale.
        _sans_table = _table_tarifaire(utility, tranches_override) is None
        if _sans_table and fallback_tarif_kwh and fallback_tarif_kwh > 0:
            prix_kwh = float(fallback_tarif_kwh)

    # ORDRE FONDATEUR (18/08) — taux « avec batterie » DÉRIVÉ de la capacité
    # réellement chiffrée sur le devis (60 % + capacité × 1 cycle/jour,
    # plafonné par la production ET par la consommation connue). Sans capacité
    # (``battery_kwh`` absent/0), l'ancien forfait ``autoconso_avec`` reste le
    # repli — aucun devis existant ne change de chiffre sans raison.
    autoconso_avec = autoconso_avec_ratio(
        production_annuelle, battery_kwh,
        base=autoconso_sans, fallback=autoconso_avec,
        conso_annuelle_kwh=conso_annuelle_kwh)

    # ── PLAFOND CONSOMMATION DU CÔTÉ « SANS » (correctif 18/08) ──────────────
    # ``autoconso_avec_ratio`` plafonne le côté AVEC par la consommation réelle
    # (on ne décale pas des kWh que le client ne consomme pas) — le côté SANS,
    # lui, restait au forfait 0,60 de la PRODUCTION. Sur une petite conso face
    # à une grosse production, le modèle « estimation » valorisait donc côté
    # SANS des kWh inexistants et l'option BATTERIE économisait MOINS que
    # l'option sans batterie sur le PDF client (8 kWc / 5 000 kWh/an /
    # 10 kWh : 6 644 MAD sans contre 6 000 MAD avec).
    #   autoconso_sans_eff = min(autoconso_sans, conso / production)
    #   autoconso_avec     = max(autoconso_avec, autoconso_sans_eff)
    # Le second plancher tient l'INVARIANT « avec ≥ sans » même quand le
    # vendeur force un ``autoconso_avec`` plus bas que le taux sans batterie.
    # Sur le modèle « factures » le plafond est un NO-OP exact
    # (``two_bills_savings`` borne déjà les kWh autoconsommés à la conso) :
    # aucun devis existant ne change de chiffre. MIROIR solar.js computeROI.
    autoconso_sans_eff = float(autoconso_sans)
    try:
        _conso_plafond = float(conso_annuelle_kwh or 0)
    except (TypeError, ValueError):
        _conso_plafond = 0.0
    if _conso_plafond > 0 and production_annuelle > 0:
        autoconso_sans_eff = min(
            autoconso_sans_eff, _conso_plafond / production_annuelle)
    autoconso_avec = max(autoconso_avec, autoconso_sans_eff)

    # Self-consumption-first savings (loi 82-21: only self-consumed kWh valued)
    economie_opt1 = arrondi_affichage(production_annuelle * autoconso_sans_eff * prix_kwh)
    economie_opt2 = arrondi_affichage(production_annuelle * autoconso_avec * prix_kwh)

    # QF2 — modèle « deux factures » (réel, par tranche) : quand une VRAIE
    # consommation ET une table tarifaire existent (et qu'aucun prix plat
    # vendeur ne force l'ancien modèle), l'économie devient
    # facture_sans − facture_avec, les deux factures valorisées PAR TRANCHE.
    # Sinon : ancienne approximation production × autoconso × prix, étiquetée
    # « estimation » — aucun chiffre inventé.
    savings_model = "estimation"
    facture_sans = facture_avec_s = facture_avec_a = None
    factures_approximatif = False
    factures_note_methode = None
    if not (tarif_kwh_override is not None and tarif_kwh_override > 0):
        # QJR409 — ``charges_fixes_mad`` (redevance de compteur RÉGLÉE par la
        # société) descend jusqu'ici : c'est la branche « factures » qui le
        # laissait tomber, alors que le chemin « horaire » l'honore. Les deux
        # « Facture actuelle » comptent désormais les MÊMES lignes fixes.
        _tb_s = two_bills_savings(
            production_annuelle, conso_annuelle_kwh, autoconso_sans_eff,
            utility=utility, tranches_override=tranches_override,
            charges_fixes_mad=charges_fixes_mad,
            repartition_mensuelle=repartition_mensuelle)
        _tb_a = two_bills_savings(
            production_annuelle, conso_annuelle_kwh, autoconso_avec,
            utility=utility, tranches_override=tranches_override,
            charges_fixes_mad=charges_fixes_mad,
            repartition_mensuelle=repartition_mensuelle)
        if _tb_s and _tb_a:
            savings_model = "factures"
            economie_opt1 = _tb_s["economie"]
            economie_opt2 = _tb_a["economie"]
            facture_sans = _tb_s["facture_sans"]
            facture_avec_s = _tb_s["facture_avec"]
            facture_avec_a = _tb_a["facture_avec"]
            factures_approximatif = _tb_s["approximatif"]
            # QJR157 — la note de méthode voyage avec les factures : sans
            # répartition mensuelle du client, l'année est celle d'un MOIS
            # MOYEN × 12, et le document doit pouvoir le dire.
            factures_note_methode = _tb_s["note_methode"]

    # ── CJ2a (ORDRE FONDATEUR) — LE MODÈLE HORAIRE PREND LA MAIN ────────────
    # « the total saving should be function of [saisons] and not just assuming
    # client will consume 60 % of total pv production but rather follow the
    # consumption curves fixed in the call ».
    #
    # Quand ``apps.ventes.etude_horaire`` a pu calculer (factures RÉELLES +
    # localisation PVGIS résolue), ses chiffres REMPLACENT tout ce qui précède :
    # ils sortent de l'intégration heure par heure de la production PVGIS réelle
    # contre la courbe de consommation RÉELLE du client, mois par mois, chaque
    # mois valorisé au barème. Les forfaits ``AUTOCONSO_SANS``/``AUTOCONSO_AVEC``
    # ne survivent que comme REPLI, quand le moteur horaire n'a rien pu ancrer —
    # et restent alors étiquetés « estimation » (règle Z2 : on omet plutôt que
    # de déguiser un forfait en mesure).
    #
    # Placé ICI, AVANT le cashflow : le payback, la part batterie et la courbe
    # 25 ans se recalculent tous sur les économies réelles. L'override
    # industriel/commercial de ``builder`` (étude saisie par le vendeur) passe
    # APRÈS et reste souverain — un chiffre saisi par un humain bat un calcul.
    eco_monthly_reel = None
    # CJ2b — série « avant » servie par le bloc horaire, et provenance de la
    # consommation qui la porte. Restent None hors modèle horaire : le document
    # garde alors EXACTEMENT son comportement d'avant.
    factures_avant_horaire = None
    source_consommation_horaire = None
    couverture_sans_h = couverture_avec_h = None
    _h = _lire_etude_horaire(etude_horaire, puissance_kwc)
    if _h:
        savings_model = "horaire"
        savings_estimated = False
        factures_approximatif = False
        production_annuelle = _h["prod_kwh"]
        # Le productible RENDU doit décrire la production rendue, sinon
        # « production ÷ kWc » et « productible » se contrediraient sur la
        # même page. Ici il devient le productible NET réellement obtenu au
        # point du chantier (PVGIS × pertes), pas le repère société.
        if puissance_kwc:
            prod_factor = production_annuelle / float(puissance_kwc)
        economie_opt1 = _h["eco_sans"]
        economie_opt2 = _h["eco_avec"]
        autoconso_sans_eff = _h["autoconso_sans"]
        autoconso_avec = max(_h["autoconso_avec"], _h["autoconso_sans"])
        facture_sans = _h["facture_sans"]
        facture_avec_s = _h["facture_avec_s"]
        facture_avec_a = _h["facture_avec_a"]
        eco_monthly_reel = (_h["eco_s_monthly"], _h["eco_a_monthly"])
        factures_avant_horaire = _h.get("factures_avant_monthly")
        source_consommation_horaire = _h.get("source_consommation")
        couverture_sans_h = _h.get("couverture_sans")
        couverture_avec_h = _h.get("couverture_avec")
        if couverture_sans_h is not None and couverture_avec_h is not None:
            # Même invariant que ``autoconso_avec`` ci-dessus : avec ≥ sans.
            couverture_avec_h = max(couverture_avec_h, couverture_sans_h)

    # ── QX39 — retour sur investissement par CASHFLOW 25 ans (honnête) ────────
    # Le payback n'est plus un simple ratio année-1 (ni conservateur, ni
    # optimiste) : on cumule le cashflow réel avec dégradation panneau 0,5 %/an,
    # une hypothèse DOCUMENTÉE d'escalade tarifaire, le rendement aller-retour
    # de la batterie (option 2), et un remplacement onduleur optionnel. Le
    # payback = première année où le cumul devient positif (interpolée). Repli
    # sûr sur le ratio année-1 quand l'économie est nulle.
    # Z5 (ORDRE FONDATEUR, 20/08/2026) — le rendement aller-retour de la batterie
    # ne frappe QUE la part de l'économie qui transite par elle. Cette part est
    # DÉRIVÉE des taux déjà calculés : le socle ``autoconso_sans_eff`` est
    # autoconsommé DIRECTEMENT au fil du soleil (aucune charge/décharge), et seul
    # le supplément apporté par la capacité batterie
    # (``autoconso_avec - autoconso_sans_eff``) est stocké puis restitué. Avant
    # ce correctif, 0,90 s'appliquait à 100 % de l'économie : la part directe
    # payait une perte de batterie qu'elle ne subit pas, ce qui ALLONGEAIT
    # artificiellement le payback de l'option « avec batterie ».
    _batt_part = 0.0
    if autoconso_avec > 0:
        _batt_part = max(0.0, (autoconso_avec - autoconso_sans_eff)) / autoconso_avec
    # AMOT15 — une économie SAISIE entre dans LA chaîne de calcul : mêmes
    # cashflows, mêmes paybacks par croisement, aucune copie après coup.
    # Lot 24 (fondateur 15/12/2026) — jamais l'économie du PLAN DE TOIT :
    # l'appelant (``etude_chiffrage.chiffrer_etude``) la retire avant.
    try:
        _eco_imposee = float(economie_imposee or 0)
    except (TypeError, ValueError):
        _eco_imposee = 0.0
    if _eco_imposee > 0:
        economie_opt1 = economie_opt2 = int(round(_eco_imposee))
        eco_monthly_reel = None
        _batt_part = 0.0
    # M9 (audit du 19/08/2026) — l'abattement ne s'applique QU'À une option qui
    # porte RÉELLEMENT du stockage : ``battery=True`` était codé en dur, donc un
    # devis sans batterie subissait quand même la perte d'un équipement absent.
    # Il se combine à Z5 : Z5 borne la perte à la part stockée, M9 la supprime
    # entièrement quand il n'y a rien à stocker.
    # Q1 (décision fondateur du 20/08/2026) — la provision de remplacement est
    # le prix TTC RÉEL de la ligne onduleur de CETTE option, jamais un
    # pourcentage du total ; aucune ligne onduleur ⇒ aucune provision.
    _stockage = (bool(battery_kwh and battery_kwh > 0)
                 if stockage_present is None else bool(stockage_present))
    # ── AMOT58 (C-AMOT-024) — LE RENDEMENT ALLER-RETOUR DÉDUIT UNE FOIS ──────
    # Modèle HORAIRE : l'énergie restituée par la batterie est DÉJÀ bornée
    # par son rendement (``etude_horaire`` : restitué ≤ rendement × chargé) —
    # le cashflow ne le re-déduit plus (``battery_share = 0``) : flux de
    # l'année 1 de la courbe = économie annuelle imprimée. (Modèles
    # « factures » / « estimation » : la perte Z5 reste appliquée au seul
    # cashflow — leur économie imprimée est BRUTE ; volet laissé à une tâche
    # dédiée, il re-chiffrerait des valeurs épinglées hors de cette lane.)
    # RHOR6 (C-RHOR-006) — modèles « factures » / « estimation », niveau 3 :
    # la perte aller-retour de la part stockée est déduite UNE fois, de
    # l'économie IMPRIMÉE (carte, KPI, série mensuelle) ; le cashflow lit alors
    # ce même chiffre net (part 0), comme sur le modèle horaire (AMOT58).
    economie_opt2, facture_avec_a, _batt_part = _economie_avec_nette(
        economie_opt2, facture_avec_a, _batt_part,
        horaire_une_fois=bool(_h and rendement_une_fois),
        nette=bool(regles_2710 and _stockage and not _h))
    # QJR158 (c) — UNE SEULE définition des paramètres de projection, employée
    # par le CALCUL (les deux appels ci-dessous) et par le bloc d'hypothèses
    # PUBLIÉ plus bas. Tant qu'elles étaient recopiées des constantes du module
    # de chaque côté, rien n'empêchait le document d'annoncer une projection
    # que le moteur n'avait pas faite.
    _cf_params = {
        "years": CASHFLOW_YEARS,
        "degradation": PANEL_DEGRADATION,
        "escalation": TARIFF_ESCALATION,
        "inverter_replace_year": INVERTER_REPLACE_YEAR,
    }
    cf_s = compute_cashflow_payback(
        total_sans, economie_opt1,
        inverter_replace_cost=inverter_cost_sans, **_cf_params)
    # QJR137 — le rendement aller-retour du cashflow est celui que le moteur
    # horaire a RÉELLEMENT appliqué quand il est prouvé (fiche du produit
    # chiffré) ; sinon l'hypothèse de référence, dite dans les hypothèses.
    _rt_prouve = (_h or {}).get("battery_roundtrip")
    _rt_source = (_h or {}).get("battery_roundtrip_source")
    cf_a = compute_cashflow_payback(
        total_avec, economie_opt2, battery=_stockage,
        battery_share=_batt_part,
        battery_roundtrip=(_rt_prouve if _rt_prouve else BATTERY_ROUNDTRIP),
        inverter_replace_cost=inverter_cost_avec, **_cf_params)
    roi_opt1 = cf_s["payback_years"] if economie_opt1 > 0 else 0.0
    roi_opt2 = cf_a["payback_years"] if economie_opt2 > 0 else 0.0
    # ERR-QAC-PAYBACK-JAMAIS-REMBOURSE-25-ANS — drapeau de rendu par option.
    roi_s_jamais = bool(economie_opt1 > 0 and cf_s.get("jamais_rembourse"))
    roi_a_jamais = bool(economie_opt2 > 0 and cf_a.get("jamais_rembourse"))

    # Répartition mensuelle saisonnière.
    # CJ2a — quand le moteur horaire a calculé, les douze valeurs sont les
    # économies RÉELLEMENT calculées mois par mois (production PVGIS du mois ×
    # courbe de consommation du mois, valorisées au barème) : la saisonnalité
    # cesse d'être une clé de répartition. Sinon, repli sur les douze facteurs
    # historiques ci-dessous (somme = 1,000), qui restent une CLÉ de forme
    # appliquée à un total annuel — jamais douze calculs.
    if eco_monthly_reel:
        eco_s_monthly, eco_a_monthly = eco_monthly_reel
    else:
        # AMOT27 — la forme GHI de la production, Σ = annuel au dirham.
        if forme_mensuelle_ghi:
            eco_s_monthly = repartir_mensuel(economie_opt1)
            eco_a_monthly = repartir_mensuel(economie_opt2)
        else:
            # Règles d'origine (regles_calcul = 1) : la clé et l'arrondi d'hier.
            _SF = CLE_SOLAIRE_MENSUELLE_HISTORIQUE
            eco_s_monthly = [round(economie_opt1 * f) for f in _SF]
            eco_a_monthly = [round(economie_opt2 * f) for f in _SF]

    return {
        "prod_kwh":         production_annuelle,
        "eco_s_ann":        economie_opt1,
        "eco_a_ann":        economie_opt2,
        "eco_a_cumul":      economie_opt2,   # même taux utilisé pour la courbe ROI
        "roi_s":            roi_opt1,
        "roi_a":            roi_opt2,
        "roi_s_jamais":     roi_s_jamais,
        "roi_a_jamais":     roi_a_jamais,
        "eco_s_monthly":    eco_s_monthly,
        "eco_a_monthly":    eco_a_monthly,
        # Metadata for honest rendering
        "savings_estimated": savings_estimated,
        # Taux SANS batterie EFFECTIVEMENT appliqué (plafonné par la conso).
        "autoconso_sans":   autoconso_sans_eff,
        "autoconso_avec":   autoconso_avec,
        # COUV-HOR — couverture du moteur horaire ; None hors modèle 'horaire'.
        "couverture_sans":  couverture_sans_h,
        "couverture_avec":  couverture_avec_h,
        "tarif_kwh":        prix_kwh,
        "utility":          utility,
        "bareme_national":  bareme_national,   # ERR-RHOR8 (ligne d'hypothèse)
        # Modèle d'économie effectivement employé, du plus fort au plus faible :
        #   'horaire'    — CJ2a : intégration heure par heure de la production
        #                  PVGIS réelle contre la courbe de consommation réelle
        #                  du client, mois par mois, valorisée au barème ;
        #   'factures'   — QF2 : facture_sans − facture_avec, par tranche, mais
        #                  sur un taux d'autoconsommation forfaitaire ;
        #   'estimation' — repli étiqueté : production × forfait × prix moyen.
        "savings_model":    savings_model,
        # CJ2b — les douze factures « avant » reconstituées par le moteur
        # horaire (None hors modèle 'horaire'), et la provenance de la
        # consommation qui les porte ('facture_hiver', 'facture_hiver_ete',
        # 'factures_mensuelles_reelles', 'kwh_mensuels_saisis'). Le document
        # s'en sert pour retrouver son graphe mensuel ET pour dire honnêtement
        # si la VARIATION d'un mois à l'autre est mesurée ou répétée.
        "factures_avant_monthly": factures_avant_horaire,
        "source_consommation":    source_consommation_horaire,
        "facture_sans":     facture_sans,
        "facture_avec_s":   facture_avec_s,
        "facture_avec_a":   facture_avec_a,
        "factures_approximatif": factures_approximatif,
        # QJR157 — comment l'année a été tarifée (mois par mois, ou mois moyen
        # ASSUMÉ). ``None`` hors modèle « factures » : le document garde alors
        # exactement son comportement d'avant.
        "factures_note_methode": factures_note_methode,
        # QK4 — productible réellement utilisé (kWh/kWc/an), pour transparence.
        "productible":      prod_factor,
        # QX39 — cashflow 25 ans honnête (dégradation/escalade/batterie/onduleur)
        # + hypothèses documentées, rendus sur le PDF/la proposition.
        "cashflow_sans":    cf_s["cumulative"],
        "cashflow_avec":    cf_a["cumulative"],
        "net_gain_sans":    cf_s["net_gain"],
        "net_gain_avec":    cf_a["net_gain"],
        # Les hypothèses RENDUES décrivent CE devis : provision onduleur réelle
        # (ou son absence explicite) et abattement batterie seulement s'il
        # s'applique. L'option affichée en priorité est l'option 2 quand elle
        # existe, sinon l'option 1 — même choix que la courbe 25 ans.
        "cashflow_assumptions": _hypotheses_rendues(cashflow_assumptions(
            inverter_replace_cost=(inverter_cost_avec if _stockage
                                   else inverter_cost_sans),
            stockage=_stockage,
            battery_roundtrip=_rt_prouve,
            battery_roundtrip_source=_rt_source,
            # QJR158 (c) — LES MÊMES valeurs que les deux cashflows ci-dessus.
            **_cf_params), inverter_cost_sans, inverter_cost_avec,
            deux_options=deux_options, regles_2710=regles_2710),
    }
