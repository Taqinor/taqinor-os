"""QX38 — productible solaire CANONIQUE (kWh/kWc/an), source UNIQUE partagée.

Un seul modèle physique pour l'écran (solar.js), le PDF (builder/pricing) et la
proposition web : la production annuelle par kWc installé, par ville, dérivée de
PVGIS (TMY, pertes système ~14 %, inclinaison optimale plein sud) — **décision
fondateur : PVGIS est le productible canonique**. Les valeurs miroir de
``apps/web/src/lib/yieldTable.ts`` (aspect Sud « 0 », inclinaison optimale ~30°)
sont figées ici comme DONNÉE committée, jamais une dépendance ni un appel réseau.

Avant QX38, trois productibles divergents cohabitaient (solar.js ~1247 GHI×η,
moteur 1600/1240) → jusqu'à ~28 % d'écart écran↔PDF. Désormais :

  • ``CompanyProfile.productible_kwh_kwc`` est un OVERRIDE ÉDITABLE (« je
    force cette valeur »), PAS un modèle physique concurrent : renseigné, il
    prime TEL QUEL (1 600 compris — AMOT64, D-AMOT-3 = a) ; vide (NULL), on
    lit le productible PVGIS de la ville.
  • une ville hors table lit le productible de son ancre de référence
    (``domain/ville_production.py``, lot 69) ; ``DEFAULT_PRODUCTIBLE``
    (Casablanca) ne sert plus qu'aux devis envoyés avant et au brouillon sans
    ville lisible, où l'écran interne le DIT.

Le module est PUR (aucun accès DB, aucun I/O) : il se contente de mapper une
ville → un productible. Le builder l'appelle avec la ville du lead/devis.
"""
from __future__ import annotations

# ── Productible PVGIS par ville (kWh/kWc/an), plein sud, inclinaison optimale ──
# Miroir EXACT de apps/web/src/lib/yieldTable.ts (grid["0"] au tilt optimal ~30°).
# L'écran ERP n'en porte plus de copie (AGEN13 : il lit la conception servie).
# Rafraîchir une fois par an EN MÊME TEMPS que le yieldTable web (garder les deux
# alignés : apps/web/tests/systemLoss20pct.test.ts compare les deux fichiers).
PRODUCTIBLE_PAR_VILLE = {
    "agadir": 1687,
    "marrakech": 1651,
    "casablanca": 1651,
    "rabat": 1630,
    "tanger": 1634,
}

# Ville de repli (centre de la zone de service) quand la ville est inconnue.
DEFAULT_PRODUCTIBLE = 1651  # Casablanca

# AMOT64 (D-AMOT-3 = a) — plus de SENTINELLE : l'ancien défaut 1600 du modèle
# valait « non renseigné », si bien qu'une société qui SAISISSAIT 1 600 était
# ignorée. Le champ est désormais nullable (migration parametres 0130 : les
# lignes à 1600 passent à NULL, aucun chiffre de devis ne bouge) : vide ⇒ PVGIS.

# Alias/villes secondaires → ville de référence la plus proche (interpolation
# grossière par latitude ; le web fait une vraie interpolation, ici un mapping
# suffit pour UNE valeur canonique). Étend sans changer les 5 villes PVGIS.
_CITY_ALIASES = {
    "casa": "casablanca",
    "kenitra": "rabat",
    "sale": "rabat",
    "salé": "rabat",
    "mohammedia": "casablanca",
    "el jadida": "casablanca",
    "essaouira": "agadir",
    "safi": "casablanca",
    "temara": "rabat",
    "témara": "rabat",
    "tetouan": "tanger",
    "tétouan": "tanger",
    "settat": "casablanca",
    "benguerir": "marrakech",
    "berrechid": "casablanca",
}


def _poids_du_profil(profil):
    """Les parts mensuelles (somme 1) des 12 mois ``profil`` d'une base de production, ``None`` si illisible."""
    try:
        mois = [float(m) for m in profil or ()]
    except (TypeError, ValueError):
        return None
    if len(mois) != 12 or min(mois) < 0 or not 0 < sum(mois) < float("inf"):
        return None
    return [m / sum(mois) for m in mois]


def production_mensuelle(annuel, profil=None) -> list:
    """PRODMOIS — 12 productibles MENSUELS (kWh/mois) à partir du productible
    ANNUEL RÉEL du devis. ``[]`` quand l'annuel est absent, nul ou illisible.

    SEULE DÉRIVATION, lue aussi par ``public_views._monthly_production``
    (la série servie à la proposition en ligne). ACAL999 — ``profil`` : les 12 mois
    (kWh/kWc) de la base de production du devis, quand elle les porte ; le total annuel
    est alors réparti selon EUX, inchangé. Sans eux : on distribue un total RÉEL
    (``build_quote_data`` → ``prod_kwh``, qui reprend l'étude/PVGIS stockée
    quand elle existe) sur les poids GHI normalisés du Maroc
    (``constants.MOROCCO_SOLAR_MONTHLY_WEIGHTS``, dérivation UNIQUE de la table
    ``GHI`` verrouillée par le drift-lock DC9).

    ON NE FABRIQUE JAMAIS LE TOTAL : sans production annuelle, la fonction rend
    ``[]`` et l'appelant OMET le graphe — jamais douze barres inventées.
    """
    from .constants import MOROCCO_SOLAR_MONTHLY_WEIGHTS
    try:
        annuel = float(annuel)
    except (TypeError, ValueError):
        return []
    if annuel <= 0:
        return []
    return [round(annuel * w) for w in _poids_du_profil(profil) or MOROCCO_SOLAR_MONTHLY_WEIGHTS]


def _normalize_city(city) -> str:
    """Normalise un nom de ville (minuscule, sans espaces superflus)."""
    return (str(city or "").strip().lower())


def ville_reconnue(city) -> bool:
    """La ville est-elle DANS la table PVGIS (alias compris) ?

    Q6 (décision fondateur du 20/08/2026) — ``productible_for_city`` retombe
    silencieusement sur Casablanca quand la ville est inconnue : parfait pour
    calculer, inacceptable pour AFFICHER « à {ville} (donnée PVGIS) ». Ce
    prédicat dit si la ville a réellement été trouvée ; sinon la phrase s'omet,
    jamais un national moyen déguisé en donnée locale.
    """
    key = _normalize_city(city)
    if not key:
        return False
    return _CITY_ALIASES.get(key, key) in PRODUCTIBLE_PAR_VILLE


def ville_reference(city):
    """QJR127 — ville de la table PVGIS dont la valeur sera RÉELLEMENT servie.

    ``ville_reconnue`` répond « oui » pour les 15 villes d'alias — Settat,
    Kénitra, Témara… — qui ne sont PAS dans ``PRODUCTIBLE_PAR_VILLE`` : le
    document imprimait alors « à Settat (donnée PVGIS) » avec la valeur de
    Casablanca, et l'annexe publiait ``{'source': 'PVGIS', 'ville': 'Settat'}``.
    Cette fonction rend le nom de la ville de RÉFÉRENCE (``'casablanca'`` pour
    Settat), ou ``None`` quand aucune valeur PVGIS n'existe — de sorte qu'aucune
    ville hors table ne puisse être nommée comme source PVGIS.

    Le CALCUL (``productible_for_city``) est inchangé : les alias continuent de
    servir la valeur de leur ville de référence.
    """
    key = _normalize_city(city)
    if not key:
        return None
    key = _CITY_ALIASES.get(key, key)
    return key if key in PRODUCTIBLE_PAR_VILLE else None


def est_ville_de_reference(city) -> bool:
    """La ville EST-elle une ville de la table PVGIS (et non un alias) ?"""
    key = _normalize_city(city)
    return bool(key) and key in PRODUCTIBLE_PAR_VILLE


def productible_for_city(city, override=None) -> float:
    """Productible canonique (kWh/kWc/an) pour une ville.

    ``override`` = ``CompanyProfile.productible_kwh_kwc`` : quand la société l'a
    renseigné (valeur > 0, 1 600 compris — AMOT64), il prime (l'opérateur force
    sa propre valeur). Vide (``None``) : on lit le productible PVGIS de la ville
    (repli DEFAULT_PRODUCTIBLE quand la ville est inconnue).
    """
    # Override société renseigné → il prime, quelle que soit sa valeur.
    try:
        if override is not None:
            ov = float(override)
            if ov > 0:
                return ov
    except (TypeError, ValueError):
        pass

    key = _normalize_city(city)
    if not key:
        return float(DEFAULT_PRODUCTIBLE)
    key = _CITY_ALIASES.get(key, key)
    return float(PRODUCTIBLE_PAR_VILLE.get(key, DEFAULT_PRODUCTIBLE))
