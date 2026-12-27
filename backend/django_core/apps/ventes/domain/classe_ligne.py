"""Lecteurs en aval (rôle/fiche) — LA classe d'une ligne de devis, LUE sur la ligne.

Règle du fondateur du 24/11/2026 : « un produit se reconnaît à son rôle et à sa
fiche avant son nom ». Elle s'applique UNE fois, quand la ligne est ÉCRITE et que
le produit est en main (``domain.lignes._role_a_la_creation`` : rôle déclaré,
fiche, puis nom), et la décision est RANGÉE sur la ligne
(``LigneDevis.role_devis``, la colonne que les paniers d'options lisent déjà).

Ici, tous les lecteurs aval (servabilité du PDF et du noyau des paniers, compte
de panneaux et watt, capacité batterie, étude électrique, lectures de lignes)
lisent la MÊME chose : le rôle RANGÉ de la ligne, sinon la règle d'aujourd'hui
(``repli`` : les mots-clés de la désignation), inchangée. Aucun lecteur ne relit
le rôle ni la fiche VIVANTS du produit : une retouche du catalogue après
l'écriture ne reclasse jamais une ligne. Zéro requête : c'est une colonne de la
ligne (ou la clé ``role_devis`` de l'item du moteur PDF).

« Nouveaux rendus seulement » (``regles_calcul.classe_par_role_ouverte``) : les
lecteurs qui ne lisaient que les mots-clés les gardent pour un devis envoyé
avant ``COUPURE_CLASSE_PAR_ROLE``, et pour toute ligne dont le devis n'est pas
connu SANS requête (passé par l'appelant, ou déjà chargé sur la ligne).
"""
from __future__ import annotations

import re

#: Lot 90, C16 — un travail d'entretien, jamais l'installation.
SERVICE_D_ENTRETIEN = re.compile(r'nettoyage|lavage|entretien|maintenance|d[eé]pannage')

PANNEAU = 'panneau'
BATTERIE = 'batterie'
RESEAU = 'onduleur_reseau'
HYBRIDE = 'onduleur_hybride'
AUTONOME = 'onduleur_offgrid'
#: Tout onduleur, quelle que soit sa famille.
ONDULEUR = 'onduleur'
#: Une ligne que son rôle range hors de toutes les classes ci-dessus.
AUTRE = 'autre'
FAMILLES_ONDULEUR = (RESEAU, HYBRIDE, AUTONOME)
CLASSES_DE_ROLE = (PANNEAU, BATTERIE) + FAMILLES_ONDULEUR


def classe_du_role(role_devis):
    """La classe d'un rôle du vocabulaire, :data:`AUTRE` pour un autre rôle,
    ``None`` sans rôle (ou hors vocabulaire). Fonction PURE."""
    from core.product_roles import role_declare

    role = role_declare(role_devis)
    if not role:
        return None
    return role if role in CLASSES_DE_ROLE else AUTRE


def verdict(declaree, classe, repli):
    """La ligne de classe ``declaree`` est-elle de la classe ``classe`` ?
    ``repli`` (sans argument) rend le verdict d'aujourd'hui. Fonction PURE."""
    if declaree is None or classe is None:
        return bool(repli())
    if declaree == AUTRE:
        return False
    if classe == ONDULEUR:
        return declaree in FAMILLES_ONDULEUR
    return declaree == classe


def classe_du_predicat(predicat):
    """La classe que demande un prédicat de ``solar_classification`` (ou ``None``)."""
    from apps.ventes import solar_classification as sc

    return {sc.is_panel: PANNEAU, sc.is_battery: BATTERIE,
            sc.is_hybrid_inverter: HYBRIDE, sc.is_reseau_inverter: RESEAU,
            sc.is_offgrid_inverter: AUTONOME, sc.is_any_inverter: ONDULEUR,
            sc.is_inverter: ONDULEUR}.get(predicat)


def en_cache(objet, champ):
    """Lire ``objet.champ`` ne fait aucune requête (relation chargée, ou doublure)."""
    est = getattr(getattr(type(objet), champ, None), 'is_cached', None)
    return True if est is None else bool(est(objet))


def devis_connu(ligne, devis=None):
    """Le devis de ``ligne`` SANS requête : celui passé, sinon le sien quand il est
    déjà chargé (une ligne lue par ``devis.lignes``) ; ``None`` sinon."""
    if devis is not None:
        return devis
    if isinstance(ligne, dict) or not en_cache(ligne, 'devis'):
        return None
    return getattr(ligne, 'devis', None)


def _textes(ligne):
    """``(désignation, nom du produit)`` d'une ligne ou d'un item, le produit seulement s'il est déjà chargé."""
    if isinstance(ligne, dict):
        return ligne.get('designation') or '', ligne.get('_produit_nom') or ''
    produit = getattr(ligne, 'produit', None) if en_cache(ligne, 'produit') else None
    return getattr(ligne, 'designation', '') or '', getattr(produit, 'nom', '') or ''


def entretien_sous_un_autre_article(ligne):
    """Lot 90, C16 et C19 — un service d'entretien vendu sous l'article d'une autre ligne (« Installation » renommée
    « Nettoyage des panneaux ») : ni le rôle ni le barème de cet article ne parlent de lui."""
    nom = ' '.join((ligne.designation or '').split()).casefold()
    return bool(SERVICE_D_ENTRETIEN.match(nom)) and not SERVICE_D_ENTRETIEN.search(
        (getattr(ligne.produit, 'nom', '') or '').casefold())


def suit_le_bareme_par_panneau(ligne):
    """Lot 90, C19 — la ligne se vend au forfait par panneau de SON article : jamais un service d'entretien vendu
    sous l'article « Installation »."""
    from .catalogue import porte_bareme_par_panneau
    return porte_bareme_par_panneau(getattr(ligne, 'produit', None)) and not entretien_sous_un_autre_article(ligne)


def vend_une_prestation(ligne):
    """Lot 90, C8 — la ligne vend un travail : le nom de son produit le dit ; sans nom de panneau au produit, le
    sien. Un produit dont le rôle déclaré est « panneau » n'en est jamais une.

    A63 — la réponse ne dépend pas du chargement du produit. Ligne rangée « panneau » ET dont le nom désigne un
    panneau : c'en est un, sans lire le produit (aucune requête de plus dans une liste) ; rangée « panneau » sous un
    autre nom, ou nom qui dit À LA FOIS un travail et des panneaux : le produit est lu, au besoin en base. Ailleurs
    la question reste au lecteur (``repli``), qui lit le produit comme hier."""
    from core.product_roles import est_panneau, est_prestation, role_declare

    designation, nom = _textes(ligne)
    range_panneau = (ligne.get('role_devis') if isinstance(ligne, dict)
                     else getattr(ligne, 'role_devis', None)) == PANNEAU
    if range_panneau and est_panneau(designation):
        return False
    produit = None
    if not isinstance(ligne, dict) and getattr(ligne, 'produit_id', None) and not en_cache(ligne, 'produit'):
        if not range_panneau and not (
                est_prestation(designation) and est_panneau(designation, prestation_exclue=False)):
            return False
        produit = ligne.produit
        nom = getattr(produit, 'nom', '') or ''
    elif not isinstance(ligne, dict):
        produit = getattr(ligne, 'produit', None)
    if role_declare(getattr(produit, 'role_devis', None)) == PANNEAU:
        return False
    return est_prestation(nom) or (est_prestation(designation) and not est_panneau(nom))


def comme_envoye(ligne, devis):
    """Lot 90, C8 — ce devis, parti avant la règle, garde-t-il ses prestations comptées comme il les a imprimées ?
    À demander EN DERNIER, quand les deux règles se contredisent : la réponse peut lire la base."""
    from apps.ventes.domain.regles_calcul import prestation_jamais_panneau_ouverte

    connu = devis_connu(ligne, devis)
    return connu is not None and not prestation_jamais_panneau_ouverte(connu)


def texte_de_panneau(ligne, designation, nom='', *, devis=None):
    """Les mots-clés « panneau » d'une ligne pour un lecteur qui ne lit que son texte, avec la même coupure :
    un devis parti avant la règle des prestations garde le verdict qu'il a imprimé."""
    from apps.ventes.solar_classification import is_panel
    if is_panel(designation or '', nom or ''):
        return True
    return is_panel(designation or '', nom or '', prestation_exclue=False) and comme_envoye(ligne, devis)


def cle_prestation(ligne):
    """``{'prestation': True}`` sur l'item d'une ligne que l'ancienne règle comptait comme un panneau, ``{}``
    sinon : le document d'un devis parti avant la règle garde ses données, donc son empreinte."""
    from apps.ventes.solar_classification import is_panel
    if not vend_une_prestation(ligne):
        return {}
    hier = getattr(ligne, 'role_devis', None) == PANNEAU or is_panel(*_textes(ligne), prestation_exclue=False)
    return {'prestation': True} if hier and not comme_envoye(ligne, None) else {}


def item_de_panneau(item):
    """Le verdict « panneau » au texte d'un ITEM du moteur PDF (:func:`cle_prestation` porte la coupure)."""
    from apps.ventes.solar_classification import is_panel
    return not item.get('prestation') and is_panel(*_textes(item), prestation_exclue=False)


def role_stocke(ligne, devis=None):
    """Le rôle RANGÉ sur ``ligne`` (objet ou item) quand ce devis le lit, sinon ``None``."""
    from core.product_roles import role_declare

    from apps.ventes.domain.regles_calcul import classe_par_role_ouverte

    connu = devis_connu(ligne, devis)
    if connu is None or not classe_par_role_ouverte(connu):
        return None
    brut = ligne.get('role_devis') if isinstance(ligne, dict) else getattr(ligne, 'role_devis', None)
    role = role_declare(brut)
    if role == PANNEAU and vend_une_prestation(ligne) and not comme_envoye(ligne, devis):
        return None  # lot 90, C8 : rangé hier sur le seul mot « panneaux » de son nom
    return role


def role_range(ligne):
    """Lot 90, C16 — le rôle rangé sur ``ligne`` tel qu'on le lit aujourd'hui, pour un geste qui compose ou compare un
    brouillon : « panneau » rangé avant C8 sur une prestation n'est pas un rôle. Un document déjà parti se lit par
    :func:`role_stocke`, qui porte la coupure."""
    role = getattr(ligne, 'role_devis', None) or None
    return None if role == PANNEAU and vend_une_prestation(ligne) else role


def classe_de_ligne(ligne, classe, repli, *, devis=None):
    """LA question des lecteurs aval : ``ligne`` (objet ou item) est-elle de la
    classe ``classe`` (:data:`PANNEAU`, :data:`BATTERIE`, une famille d'onduleur,
    :data:`ONDULEUR`) ? Le rôle rangé, sinon ``repli()`` (mots-clés d'aujourd'hui)."""
    if classe is None:
        return bool(repli())
    if classe == PANNEAU and vend_une_prestation(ligne):  # lot 90, C8
        from apps.ventes.solar_classification import is_panel
        return verdict(classe_du_role(role_stocke(ligne, devis)), classe,
                       lambda: is_panel(*_textes(ligne), prestation_exclue=False)) and comme_envoye(ligne, devis)
    return verdict(classe_du_role(role_stocke(ligne, devis)), classe, repli)


def est(ligne, predicat, repli, *, devis=None):
    """:func:`classe_de_ligne` pour la classe d'un prédicat de ``solar_classification``."""
    return classe_de_ligne(ligne, classe_du_predicat(predicat), repli, devis=devis)


def paires_portent(paires, predicat, devis=None):
    """Moteur PDF — une ligne de quantité > 0 de la classe de ``predicat`` parmi
    les couples ``(ligne, item)`` ; le repli lit le texte de l'item comme hier."""
    from apps.ventes.quote_engine.lignes_classement import _item_classement

    return any(est(li, predicat, lambda it=it: predicat(_item_classement(it)), devis=devis)
               and it["quantite"] > 0 for li, it in paires)
