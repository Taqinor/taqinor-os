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


#: APOD73 — début de la note des deux lignes nées de la réémission.
NOTE_TROP_PERCU = 'Trop-perçu à la réémission de '


def rederiver_statut_a_la_reemission(facture, *, user, crediter_trop_percu=False):
    """Redérive le statut d'une facture RÉÉMISE qui porte de l'argent ; sans
    argent rattaché ni abandon, ne fait rien. ``crediter_trop_percu`` (APOD73,
    passe-outre du Directeur) : le trop-perçu devient d'abord une avance."""
    from apps.ventes.domain.encaissements import (
        argent_rattache, recalculer_statut_paiement, sortir_en_avance,
    )
    if crediter_trop_percu:
        facture.refresh_from_db()  # montants relus sous le verrou
        sortir_en_avance(
            facture, trop_percu_creditable(facture), user=user,
            reference=facture.reference,
            note=f'{NOTE_TROP_PERCU}{facture.reference}')
    if any(argent_rattache(facture).values()) or facture.abandons_creance.exists():
        recalculer_statut_paiement(facture, user=user, source='reemission')


def trop_percu_creditable(facture):
    """APOD73 — ce que la facture a reçu au-delà de son total, quand tout peut
    passer en avance ; 0 sans client, ou si une part vient de déductions
    (retenue, avoir, abandon) et non d'argent encaissé."""
    from .models import decomposition_du
    d = decomposition_du(facture)
    trop = (d['paye'] + d['retenues'] + d['avoirs'] + d['abandons']
            - d['facture'] - d['notes_debit'])
    return trop if facture.client_id and trop <= d['paye'] else Decimal('0')


def effet_credit_trop_percu(facture):
    """La conséquence dite au Directeur avant son oui ; None sans issue."""
    from core.formats_fr import formater_montant
    trop = trop_percu_creditable(facture)
    if trop <= Decimal('0.01'):
        return None
    return (f"Le trop-perçu de {formater_montant(trop, devise='MAD', espace=' ')} "
            f'sera crédité en avance au client {facture.client}, imputable ou '
            'remboursable')


def refus_total_sous_le_paye(facture, *, crediter=False):
    """APOD63 — le motif qui ferme la réémission d'une facture (numéro légal
    déjà posé) dont le total est passé sous ce qui la solde déjà, sinon None.
    ``crediter`` : ouvert quand tout le trop-perçu peut passer en avance."""
    from core.formats_fr import formater_montant
    from core.numbering import est_reference_provisoire
    from .models import Facture, decomposition_du
    if facture.statut != Facture.Statut.BROUILLON or (
            est_reference_provisoire(facture.reference)):
        return None
    d = decomposition_du(facture)
    total = d['facture'] + d['notes_debit']
    solde = d['paye'] + d['retenues'] + d['avoirs'] + d['abandons']
    if solde - total <= Decimal('0.01') or (
            crediter and trop_percu_creditable(facture)):
        return None
    solde_dit, total_dit = (
        formater_montant(m, devise='MAD', espace=' ') for m in (solde, total))
    quoi = 'déjà payé' if solde == d['paye'] else 'déjà payé ou déduit'
    return (f'{quoi} {solde_dit}, nouveau total {total_dit} : remontez le '
            "total ou rendez le trop-perçu avant d'émettre")
