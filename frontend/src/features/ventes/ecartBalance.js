// Pourquoi la liste des factures et la balance âgée n'affichent pas le même total :
// une phrase par écran, écrite avec les montants servis (`/ventes/balance-agee/ecart/`).
import { formatMAD } from '../../lib/format.js'

const centimes = (valeur) => Math.round(Number(valeur || 0) * 100)
const dh = (c) => formatMAD(Math.abs(c) / 100, { decimals: 2 })
const enumerer = (postes) => (postes.length > 1 ? `${postes.slice(0, -1).join(', ')} et ${postes.at(-1)}` : postes[0])

function lire(ecart) {
  const [reste, balance, retenues, exclues, contestees] = ['reste_a_payer', 'balance_agee', 'retenues', 'exclues_relances', 'contestees']
    .map((cle) => centimes(ecart[cle]))
  const manquants = [
    exclues && `${dh(exclues)} de factures exclues des relances`,
    contestees && `${dh(contestees)} de factures contestées`,
  ].filter(Boolean)
  return { reste, balance, retenues, manquants }
}

/** Sous l'en-tête des factures ; rien quand `total` n'est pas celui de toutes les factures ouvertes. */
export function phraseListe(ecart, total) {
  if (!ecart) return null
  const { reste, balance, retenues, manquants } = lire(ecart)
  if (reste !== centimes(total)) return null
  const postes = [
    retenues && `ajoute ${dh(retenues)} de retenues de garantie`,
    manquants.length && `laisse de côté ${enumerer(manquants)}`,
  ].filter(Boolean)
  if (!postes.length) return 'La balance âgée affiche le même montant.'
  return `La balance âgée affiche ${dh(balance)} : elle ${enumerer(postes)}${finDePhrase(balance - reste)}`
}

/** Sous le titre de la balance âgée ; rien quand `total` n'est pas celui de tous les clients. */
export function phraseBalance(ecart, total) {
  if (!ecart) return null
  const { reste, balance, retenues, manquants } = lire(ecart)
  if (balance !== centimes(total)) return null
  const postes = [
    retenues && `ne compte pas ${dh(retenues)} de retenues de garantie`,
    manquants.length && `compte en plus ${enumerer(manquants)}`,
  ].filter(Boolean)
  if (!postes.length) return 'La liste des factures affiche le même reste à payer.'
  return `La liste des factures affiche ${dh(reste)} de reste à payer : elle ${enumerer(postes)}${finDePhrase(reste - balance)}`
}

const finDePhrase = (c) => (c === 0 ? '.' : `, soit ${dh(c)} de ${c > 0 ? 'plus' : 'moins'}.`)
