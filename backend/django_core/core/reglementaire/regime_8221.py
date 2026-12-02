"""CIQ612 — UN seul calcul du régime loi 82-21, sourcé (noyau pur).

Module PUR : aucun import d'app, aucun accès base. Il remplace la
classification par les seuls kWc (11 / 1 000, « autorisation ANRE > 1 MW »)
et les règles hors réseau dupliquées dans deux apps (AGR602, AGR603) : chantier,
dossier, devis et constantes du moteur (``quote_engine/constants_82_21.py``,
CIQ201) LISENT ce module, jamais une seconde table.

Textes primaires (lus par la lane de recherche W2 de l'audit du 03/10/2026) :

* loi 82-21 relative à l'autoproduction d'énergie électrique (BO 7400),
  art. 2-6 ; art. 3 : installation non raccordée au réseau → déclaration,
  quelle que soit la puissance ; art. 11 : la puissance d'un site composé de
  plusieurs installations est la SOMME de leurs puissances nominales ;
* décret 2.25.100 (BO 7489 du 09/03/2026, en vigueur le 09/06/2026),
  art. 5, 11, 18 : déclaration < 11 kW (BT) ; accord de raccordement de 11 kW
  à < 5 MW (BT ou MT, chez le distributeur) ; autorisation ≥ 5 MW (MT/HT/THT,
  services déconcentrés de l'énergie après avis technique).

Puissance retenue (décision du fondateur, 02/12/2026) : la PLUS PETITE des
deux — la puissance AC nominale du ou des onduleurs (leur somme) ou la
puissance crête des panneaux (kWc DC). « L'onduleur la limite à 10 kW, même
avec 29 panneaux », et une installation ne délivre pas non plus davantage que
ses panneaux. La base dit laquelle a été retenue : ``puissance_onduleur`` ou
``puissance_panneaux``. Quand une seule des deux est connue, c'est elle.
Le guichet reste « à confirmer » tant que l'arrêté fixant plateforme et
formulaires (décret art. 25) n'est pas publié. JAMAIS l'ANRE comme guichet.

**Obligation de l'appelant** : transmettre la puissance TOTALE du site
(loi 82-21 art. 11), jamais celle d'une seule installation d'un site composé.

La valeur STOCKÉE ``autorisation_anre`` (choix historique des modèles) est
conservée comme code ; seul son libellé change (« Autorisation », sans ANRE).
"""
from __future__ import annotations

from decimal import Decimal, InvalidOperation

# ── Seuils sourcés (kW) ──────────────────────────────────────────────────────
#: Déclaration en dessous de ce seuil (BT). Décret 2.25.100 art. 5
#: (BO 7489 du 09/03/2026, en vigueur le 09/06/2026) ; loi 82-21 art. 2-6.
SEUIL_DECLARATION_KW = 11
SEUIL_DECLARATION_SOURCE = (
    "décret 2.25.100 art. 5 (BO 7489 du 09/03/2026, en vigueur le "
    "09/06/2026) ; loi 82-21 art. 2-6 (BO 7400)")

#: Autorisation à partir de ce seuil (5 MW). Décret 2.25.100 art. 5, 18
#: (BO 7489 du 09/03/2026, en vigueur le 09/06/2026) ; loi 82-21 art. 2-6.
SEUIL_AUTORISATION_KW = 5000
SEUIL_AUTORISATION_SOURCE = (
    "décret 2.25.100 art. 5, 18 (BO 7489 du 09/03/2026, en vigueur le "
    "09/06/2026) ; loi 82-21 art. 2-6 (BO 7400)")

# ── Codes (valeurs stockées historiques, jamais renommées) ──────────────────
CODE_DECLARATION = 'declaration_bt'
CODE_ACCORD = 'accord_raccordement'
CODE_AUTORISATION = 'autorisation_anre'  # valeur stockée conservée
CODE_HORS_RESEAU = 'declaration_hors_reseau'

GUICHET_DISTRIBUTEUR = 'distributeur'
GUICHET_SERVICES_ENERGIE = 'services_deconcentres_energie'
GUICHET_STATUT = 'a_confirmer'  # arrêté (décret art. 25) non publié
#: Base de la puissance retenue (décision du fondateur, 02/12/2026) : celle
#: des deux puissances qui est la plus petite, ou la seule connue.
BASE_ONDULEUR = 'puissance_onduleur'    # kW AC nominale des onduleurs
BASE_PANNEAUX = 'puissance_panneaux'    # kWc DC des panneaux

NIVEAUX = ('BT', 'MT', 'HT', 'THT')

# Libellés SANS seuil (le seuil vit dans la base, jamais dans le libellé).
_REGIMES = {
    CODE_DECLARATION: {
        'libelle': 'Déclaration',
        'base': 'loi 82-21 art. 2-6 ; décret 2.25.100 art. 5',
        'guichet': GUICHET_DISTRIBUTEUR,
    },
    CODE_ACCORD: {
        'libelle': 'Accord de raccordement',
        'base': 'loi 82-21 art. 4 ; décret 2.25.100 art. 5, 11',
        'guichet': GUICHET_DISTRIBUTEUR,
    },
    CODE_AUTORISATION: {
        'libelle': 'Autorisation',
        'base': 'loi 82-21 art. 2-6 ; décret 2.25.100 art. 5, 18',
        'guichet': GUICHET_SERVICES_ENERGIE,
    },
    CODE_HORS_RESEAU: {
        'libelle': 'Déclaration hors réseau',
        'base': 'loi 82-21 art. 3',
        # Guichet de la déclaration hors réseau non précisé par les textes lus.
        'guichet': None,
    },
}

_A_QUALIFIER = {
    'libelle': 'À qualifier',
    'base': ('loi 82-21 art. 11 : puissance totale du site requise ; '
             'décret 2.25.100 art. 5'),
    'guichet': None,
}


def _kw(valeur):
    """Puissance positive en Decimal, ou None (inconnue / invalide / ≤ 0)."""
    if valeur is None or valeur == '':
        return None
    try:
        p = Decimal(str(valeur))
    except (InvalidOperation, TypeError, ValueError):
        return None
    if not p.is_finite() or p <= 0:
        return None
    return p


def _nombre(p):
    """Decimal → int si entier, sinon float (sortie JSON lisible)."""
    if p is None:
        return None
    return int(p) if p == p.to_integral_value() else float(p)


def _forme(code, info, puissance, a_qualifier, base_puissance=None):
    return {
        'code': code,
        'libelle': info['libelle'],
        'base': info['base'],
        'guichet': info['guichet'],
        'guichet_statut': GUICHET_STATUT,
        'puissance_retenue_kw': _nombre(puissance),
        'base_puissance': base_puissance if puissance is not None else None,
        'a_qualifier': a_qualifier,
    }


def regime_8221(puissance_dc_kwc=None, puissance_ac_kw=None, niveau=None,
                hors_reseau=False, surcharges=None):
    """Régime loi 82-21 d'un SITE — forme ``regime`` du contrat CIQ12.

    ``puissance_dc_kwc`` / ``puissance_ac_kw`` : puissances TOTALES du site
    (loi 82-21 art. 11 — l'appelant somme les installations). Décision du
    fondateur (02/12/2026) : la puissance retenue est la PLUS PETITE des deux
    quand les deux sont connues — onduleurs (base ``puissance_onduleur``) ou
    panneaux (base ``puissance_panneaux``) ; quand une seule est connue,
    c'est elle.

    ``niveau`` : 'BT' | 'MT' | 'HT' | 'THT' | None. La déclaration ne vise que
    la BT : un site non-BT sous le seuil de déclaration n'est couvert par
    aucun des cas lus → ``a_qualifier`` vrai (jamais un régime deviné).

    ``hors_reseau`` : loi 82-21 art. 3 → déclaration hors réseau, QUELLE QUE
    SOIT la puissance (reprend AGR602/AGR603 sans dupliquer).

    ``surcharges`` : dict facultatif {'seuil_declaration_kw',
    'seuil_autorisation_kw'} (réglage société explicite) ; absent = seuils
    sourcés ci-dessus.

    Puissance inconnue → ``a_qualifier`` vrai, ``code`` None : jamais
    ``non_concerne`` par défaut.
    """
    surcharges = surcharges or {}
    dc = _kw(puissance_dc_kwc)
    ac = _kw(puissance_ac_kw)
    if ac is not None and dc is not None:
        # La plus petite des deux : ni plus que les onduleurs, ni plus que
        # les panneaux (à égalité, l'onduleur est nommé).
        puissance, base = ((ac, BASE_ONDULEUR) if ac <= dc
                           else (dc, BASE_PANNEAUX))
    elif ac is not None:
        puissance, base = ac, BASE_ONDULEUR
    elif dc is not None:
        puissance, base = dc, BASE_PANNEAUX
    else:
        puissance, base = None, None

    if hors_reseau:
        return _forme(CODE_HORS_RESEAU, _REGIMES[CODE_HORS_RESEAU],
                      puissance, False, base)

    if puissance is None:
        return _forme(None, _A_QUALIFIER, None, True)

    seuil_decl = _kw(surcharges.get('seuil_declaration_kw')) or Decimal(
        SEUIL_DECLARATION_KW)
    seuil_auto = _kw(surcharges.get('seuil_autorisation_kw')) or Decimal(
        SEUIL_AUTORISATION_KW)
    niv = (niveau or '').strip().upper() or None

    if puissance < seuil_decl:
        if niv is not None and niv != 'BT':
            # Déclaration = BT seulement ; un site MT/HT sous 11 kW n'est
            # couvert par aucun cas lu → à qualifier, jamais deviné.
            return _forme(None, _A_QUALIFIER, puissance, True, base)
        code = CODE_DECLARATION
    elif puissance < seuil_auto:
        code = CODE_ACCORD
    else:
        code = CODE_AUTORISATION
    return _forme(code, _REGIMES[code], puissance, False, base)


def forme_regime(code, puissance_kw=None, base_puissance=None):
    """Forme ``regime`` du contrat CIQ12 d'un code DÉJÀ CHOISI (régime stocké
    d'un dossier), avec sa base légale et son guichet — sans recalculer le
    régime depuis la puissance. Code inconnu ou vide → « À qualifier ».
    ``base_puissance`` : ``BASE_ONDULEUR`` ou ``BASE_PANNEAUX`` selon la
    puissance transmise (``None`` sans puissance)."""
    info = _REGIMES.get(code)
    if info is None:
        return _forme(None, _A_QUALIFIER, _kw(puissance_kw), True,
                      base_puissance)
    return _forme(code, info, _kw(puissance_kw), False, base_puissance)


def regime_8221_suggere(puissance_kw, hors_reseau=False):
    """Alias de lecture simple (moteur C&I CIQ118, ``constants_82_21`` CIQ201).

    Renvoie le seul CODE (ou None si la puissance est inconnue). La puissance
    transmise doit être celle du SITE entier (loi 82-21 art. 11).
    """
    return regime_8221(puissance_kw, None, hors_reseau=hors_reseau)['code']


def libelle_regime(code):
    """Libellé sans seuil d'un code (repli : le code brut, ou « À qualifier »)."""
    if not code:
        return _A_QUALIFIER['libelle']
    info = _REGIMES.get(code)
    return info['libelle'] if info else code
