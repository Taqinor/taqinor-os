/* P95-04 — poser la question du dialogue commun (`ConfirmProvider`) depuis un module sans React
   (`features/ventes/reviserDevis.js`, UN geste pour sept écrans). Même patron que `lib/passeOutre.js` :
   le fournisseur se BRANCHE au montage. */

let confirmer = null

/** Branche le dialogue commun (appelé par `ConfirmProvider`). Rend la fonction qui débranche. */
export function brancherConfirmation(confirm) {
  confirmer = typeof confirm === 'function' ? confirm : null
  return () => { if (confirmer === confirm) confirmer = null }
}

/** Pose la question ; vrai seulement si la personne a confirmé. Sans dialogue branché : celui du navigateur, comme
    `useConfirm` ; sans réponse : « non ». */
export async function demanderConfirmation(options = {}) {
  if (confirmer) return (await confirmer(options)) === true
  if (typeof window === 'undefined' || typeof window.confirm !== 'function') return false
  return window.confirm([options.title, options.description].filter(Boolean).join('\n\n')) === true
}
