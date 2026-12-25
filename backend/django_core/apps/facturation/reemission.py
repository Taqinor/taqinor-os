"""Passe-outre du directeur (règle fondateur du 03/12/2026) — réémission d'une
facture remise en brouillon AVEC son argent.

Le Directeur corrige une facture en retard ou payée en la remettant en
brouillon (``views/facture_cycle.py::remettre_brouillon``) : ses paiements,
avances ventilées, avoirs, notes de débit, retenues et abandons RESTENT
attachés. À la réémission (même numéro légal), son statut est redérivé de son
reste dû par LE service unique (ATOT8, ``recalculer_statut_paiement``), jamais
posé à la main. L'équipe ne remet en brouillon qu'une facture sans argent :
pour elle rien ne change (ÉMISE).
"""
from decimal import Decimal


def rederiver_statut_a_la_reemission(facture, *, user):
    """Redérive le statut d'une facture RÉÉMISE qui porte de l'argent ; sans
    argent rattaché ni abandon, ne fait rien."""
    from apps.ventes.domain.encaissements import (
        argent_rattache, recalculer_statut_paiement,
    )
    if any(argent_rattache(facture).values()) or facture.abandons_creance.exists():
        recalculer_statut_paiement(facture, user=user, source='reemission')


def refus_total_sous_le_paye(facture):
    """APOD63 — le motif qui ferme la réémission d'une facture (numéro légal
    déjà posé) dont le total est passé sous ce qui la solde déjà, sinon None."""
    from core.formats_fr import formater_montant
    from core.numbering import est_reference_provisoire
    from .models import Facture, decomposition_du
    if facture.statut != Facture.Statut.BROUILLON or (
            est_reference_provisoire(facture.reference)):
        return None
    d = decomposition_du(facture)
    total = d['facture'] + d['notes_debit']
    solde = d['paye'] + d['retenues'] + d['avoirs'] + d['abandons']
    if solde - total <= Decimal('0.01'):
        return None
    solde_dit, total_dit = (
        formater_montant(m, devise='MAD', espace=' ') for m in (solde, total))
    quoi = 'déjà payé' if solde == d['paye'] else 'déjà payé ou déduit'
    return (f'{quoi} {solde_dit}, nouveau total {total_dit} : remontez le '
            "total ou rendez le trop-perçu avant d'émettre")
