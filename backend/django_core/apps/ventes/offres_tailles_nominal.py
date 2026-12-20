"""Capacité NOMINALE des batteries pour les cartes de tailles (affichage client seul).

Décision fondateur du 04/12/2026 (docs/claude-memory/page-client-batteries-0412.md) :
le client voit le ``kwh_nominal`` de la fiche (5,12 kWh), jamais l'utile ; les
calculs gardent la capacité utile. Clé ABSENTE quand une fiche ne le publie pas.
"""
from __future__ import annotations

import logging

logger = logging.getLogger(__name__)


def _num(valeur):
    try:
        return float(valeur or 0)
    except (TypeError, ValueError):
        return 0.0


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
        logger.warning("offres_tailles_nominal._nominal_du_devis : erreur ignorée", exc_info=True)
        return None


def poser_nominal_composition(banque, lignes, substitutions):
    """Pose le nominal d'une composition du moteur sur ``banque`` et la rend."""
    _poser_nominal(banque, _nominal_composition(lignes, getattr(lignes, 'roles', ()), substitutions))
    return banque


def poser_nominal_du_devis(banque, devis):
    """Pose le nominal des lignes batterie VENDUES par ``devis`` et rend ``banque``."""
    _poser_nominal(banque, _nominal_du_devis(devis))
    return banque


def taux_si_meme_production(annuel, production, tolerance=0.01):
    """Rejeu 21 (lot 52) — la carte du devis sert la production du PDF ; ses taux
    (couverture, autoconsommation) ne sont servis que s'ils décrivent CETTE production.
    Bloc horaire d'une autre production (production saisie, pose re-simulée) → taux
    omis : jamais une paire contradictoire à l'écran."""
    produit = _num((annuel or {}).get('production_kwh'))
    if production is None or (produit and abs(produit - production) <= tolerance * production):
        return annuel
    return {}
