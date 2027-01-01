// SPL211 — aides partagées entre FactureList.jsx et factureList/FactureRow.jsx
// (déplacées VERBATIM). AERR18/AERR138 — aucune date figée au chargement : la date du
// jour se lit au rendu ou au moment du geste (`todayLocalIso()`).
import { toNumber } from '../../../lib/format.js'
import { todayLocalIso } from '../../../lib/dateLocale.js'

// Facture à solde partiel : un acompte encaissé mais reste dû > 0.
export const isPartiallyPaid = f =>
  toNumber(f?.montant_paye) > 0 && toNumber(f?.montant_du) > 0 &&
  f?.statut !== 'annulee'

/** Ce qui se règle maintenant (`montant_exigible` servi) ; `montant_du` compte en plus
    la retenue de garantie non libérée, due plus tard. */
export const resteServi = (f) => f?.montant_exigible ?? f?.montant_du

/** La retenue de garantie encore détenue, nommée à côté du reste (0 sans retenue). */
export const retenueDue = (f) => toNumber(f?.decompte?.retenue_garantie)

/** Montant proposé à l'encaissement : le reste à payer, ou la retenue quand elle seule reste. */
export const montantPropose = (f) => (toNumber(resteServi(f)) > 0 ? resteServi(f) : f?.montant_du)

// ERR-QAH-VENTES-FACTURES-KPI-ENCAISSER — une facture au STATUT « en_retard »
// (même sans échéance) est affichée « En retard » : elle doit aussi tomber dans
// l'onglet « En retard » (sinon 4 lignes « En retard » et un onglet vide).
// AFAC72 — `aujourdhui` injectable (le Kanban et ses tests) ; sans 2e argument
// chaîne (ex. `.filter(isOverdue)` qui passe l'index), la date du module sert.
export const isOverdue = (f, aujourdhui) => {
  const ref = typeof aujourdhui === 'string' ? aujourdhui : todayLocalIso()
  return !!(f?.is_overdue ||
    f?.statut === 'en_retard' ||
    (f?.statut === 'emise' && f?.date_echeance && f.date_echeance < ref))
}

// ERR-QAH-VENTES-FACTURES-KPI-ENCAISSER — « Reste à encaisser » ne compte que
// les factures VIVANTES : ni brouillon (pas encore émise), ni annulée, ni payée.
export const STATUTS_HORS_ENCAISSEMENT = ['brouillon', 'annulee', 'payee']
