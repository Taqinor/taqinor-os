"""La puissance VENDUE d'un chantier, pour les actes remis au client.

Un acte (contrat, PV, certificat, bon de livraison) n'imprime que ce qui a été
vendu : panneaux × puissance unitaire, à défaut l'étude du devis accepté. Jamais
la taille souhaitée par le prospect, jamais un watt supposé : ce qui n'est pas
lisible vaut ``None`` et l'acte dit « à renseigner ».
"""
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

CLES_ETUDE = ('puissance_kwc', 'puissance_installee_kwc', 'puissance')
_CENTIEME = Decimal('0.01')


def _nombre(valeur):
    """Décimal strictement positif, ou ``None``."""
    try:
        nombre = Decimal(str(valeur))
    except (InvalidOperation, TypeError, ValueError):
        return None
    return nombre if nombre.is_finite() and nombre > 0 else None


def _watt_du_panneau(designation, produit, role, devis=None):
    """``None`` si la ligne n'est pas un panneau, sinon sa puissance unitaire
    en Wc (fiche technique, puis libellé), 0 quand elle est illisible. Le
    produit se reconnaît à son rôle et à sa fiche avant son nom."""
    from core.product_roles import role_declare

    from .domain.catalogue import _parse_watt
    from .domain.classe_ligne import PANNEAU, texte_de_panneau, vend_une_prestation
    from .domain.regles_calcul import prestation_jamais_panneau_ouverte
    from .domain.lignes import _pmax_wc_du_produit
    nom = getattr(produit, 'nom', '') or ''
    declare = role_declare(getattr(produit, 'role_devis', None))
    role = role_declare(role) or declare
    if role and role != PANNEAU:
        return None
    pmax = _pmax_wc_du_produit(produit)
    # Lot 90, C8 — une prestation rangée « panneau » n'a pas de puissance ; un devis déjà parti garde la sienne.
    if (not declare and not pmax and vend_une_prestation({'designation': designation, '_produit_nom': nom})
            and (devis is None or prestation_jamais_panneau_ouverte(devis))):
        return None
    if not role and not pmax and not texte_de_panneau(None, designation, nom, devis=devis):
        return None
    return pmax or _parse_watt(designation) or _parse_watt(nom) or 0


def puissance_des_lignes(lignes, devis=None):
    """``(kwc, a_des_panneaux)`` des ``(designation, quantite, produit, role)``
    vendues. ``kwc`` est ``None`` dès qu'UN panneau n'a pas de puissance
    unitaire lisible : un total partiel serait faux. ``devis`` — celui de l'acte :
    parti avant la règle des prestations, il garde sa puissance."""
    total, trouve, lisible = Decimal('0'), False, True
    for designation, quantite, produit, role in lignes:
        quantite = _nombre(quantite)
        if quantite is None:
            continue
        watt = _watt_du_panneau(designation, produit, role, devis)
        if watt is None:
            continue
        trouve = True
        lisible = lisible and bool(watt)
        total += quantite * watt
    if not trouve or not lisible:
        return None, trouve
    return (total / 1000).quantize(_CENTIEME, rounding=ROUND_HALF_UP), True


def puissance_de_l_etude(devis):
    """La puissance de l'étude du devis (× N villas identiques), ou ``None``."""
    from .multivilla import nombre_proprietes
    etude = getattr(devis, 'etude_params', None)
    if not isinstance(etude, dict):
        return None
    for cle in CLES_ETUDE:
        kwc = _nombre(etude.get(cle))
        if kwc is not None:
            return (kwc * nombre_proprietes(devis)).quantize(_CENTIEME, rounding=ROUND_HALF_UP)
    return None


def lignes_vendues_du_devis(devis):
    """Les lignes de l'option retenue (× N villas), au format de
    :func:`puissance_des_lignes`."""
    from .utils.options import lignes_vendues
    return [(ligne.designation, quantite, getattr(ligne, 'produit', None),
             getattr(ligne, 'role_devis', None))
            for ligne, quantite in lignes_vendues(devis)]


def role_range(ligne):
    """Lot 90, C16 — le rôle rangé sur une ligne d'un brouillon (``domain.classe_ligne.role_range``)."""
    from .domain.classe_ligne import role_range as lire

    return lire(ligne)
