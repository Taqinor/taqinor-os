// Ce que disent les blocs repliés de « Devis & Factures » : valeurs en cours,
// saisie pas encore enregistrée, refus du serveur.
import { useContext } from 'react'
import { ErreursChamps } from './valeursAvant'
import { _rempli } from './peConstants'

// Vide, absent et null se valent : rouvrir sans toucher n'est pas un changement.
const canon = (v) => {
  if (!v || typeof v !== 'object') return v === null || v === undefined ? '' : String(v)
  const paires = Object.keys(v).sort().map(k => [k, canon(v[k])]).filter(([, x]) => x !== '')
  return paires.length ? JSON.stringify(paires) : ''
}
export const aChange = (avant, saisi) => canon(avant) !== canon(saisi)

/** La phrase de refus d'un réglage (`''` s'il n'est pas refusé). */
export function useRefusDevis(profileError) {
  const dits = useContext(ErreursChamps)
  return (champ) => {
    const m = dits?.[champ] ?? profileError?.[champ]
    return Array.isArray(m) ? m.join(' ') : (typeof m === 'string' ? m : '')
  }
}

/** « Fixe 1000 DH, 200 DH par kWc » : les montants tapés, tels quels. */
export function valeursForfait(entree) {
  const dit = [
    ['fixe_ht', v => `fixe ${v} DH`],
    ['par_kwc_ht', v => `${v} DH par kWc`],
    ['par_panneau_ht', v => `${v} DH par panneau`],
  ].filter(([k]) => _rempli(entree?.[k])).map(([k, f]) => f(entree[k])).join(', ')
  return dit ? dit[0].toUpperCase() + dit.slice(1) : 'prix à renseigner'
}
