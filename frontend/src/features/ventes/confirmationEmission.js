import { formatMAD } from '../../lib/format'

// Seul un brouillon `BROUILLON-<id>` reçoit un numéro à l'émission ; une
// facture remise en brouillon garde le sien.
export function confirmationEmission(f) {
  const suite = String(f.reference ?? '').startsWith('BROUILLON-')
    ? 'Un numéro légal lui sera attribué.'
    : `Elle garde son numéro ${f.reference}.`
  return `Émettre la facture ${f.reference} (${formatMAD(f.total_ttc)}) ? ${suite}`
}
