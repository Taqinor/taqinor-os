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


def rederiver_statut_a_la_reemission(facture, *, user):
    """Redérive le statut d'une facture RÉÉMISE qui porte de l'argent ; sans
    argent rattaché ni abandon, ne fait rien."""
    from apps.ventes.domain.encaissements import (
        argent_rattache, recalculer_statut_paiement,
    )
    if any(argent_rattache(facture).values()) or facture.abandons_creance.exists():
        recalculer_statut_paiement(facture, user=user, source='reemission')
