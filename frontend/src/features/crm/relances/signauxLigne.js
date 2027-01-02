// L5S-188 — les signaux de suivi : leurs mots, le refus que le serveur en dit, et ce qui vient d'être créé ici. La
// file ne dit rien des signaux d'une ligne : ils se lisent à son ouverture. La mémoire des créations est attachée à
// l'objet « étape » servi : la file relue rend des objets neufs, et la ligne fermée n'en dit plus rien.
import { useSyncExternalStore } from 'react'
import { LEXIQUE } from './lexique'

const majuscule = (mot) => mot.charAt(0).toUpperCase() + mot.slice(1)

export const MOT_SIGNAL = {
  remarque: LEXIQUE.remarque,
  decision: LEXIQUE.decision,
  numero_a_corriger: LEXIQUE.numero_a_corriger,
}
export const nomDuSignal = (type) => majuscule(MOT_SIGNAL[type] ?? 'signal')
/** L5S-091 — vrai pour une demande encore ouverte qui retient la relance ; clé absente (ancien serveur) : faux. */
export const relanceAttend = (s) => s.type === 'decision' && s.relance_attend === true && s.statut !== 'traite'

const UN_SEUL = {
  remarque: 'Une remarque est ouverte',
  decision: 'Une demande de décision est ouverte',
  numero_a_corriger: 'Un numéro à corriger est signalé',
}

const AUCUN = []
const crees = new WeakMap()
const abonnes = new Set()
const abonner = (f) => { abonnes.add(f); return () => abonnes.delete(f) }

export function noterSignalCree(etape, signal) {
  crees.set(etape, [...(crees.get(etape) ?? AUCUN), signal])
  abonnes.forEach((f) => f())
}

export const useSignauxCrees = (etape) => useSyncExternalStore(abonner, () => crees.get(etape) ?? AUCUN)

/** Le refus servi : `erreurs.<champ>` (liste ou phrase), sinon la première erreur servie, sinon `detail` ; '' si rien. */
export function phraseServie(err, champ) {
  const donnees = err?.response?.data
  const erreurs = donnees?.erreurs
  const dit = [erreurs?.[champ] ?? Object.values(erreurs ?? {})[0] ?? donnees?.detail].flat()[0]
  return typeof dit === 'string' ? dit : ''
}

/** Ce qui vient d'être créé ici sur la ligne : combien, et de quels types. */
export function compteOuverts(neufs) {
  return { nombre: neufs.length, types: [...new Set(neufs.map((s) => s.type))] }
}

export function phraseOuverts({ nombre, types }) {
  if (!nombre) return ''
  if (nombre === 1 && UN_SEUL[types[0]]) return `${UN_SEUL[types[0]]}.`
  const mots = types.map((t) => MOT_SIGNAL[t]).filter(Boolean).join(', ')
  return `${nombre} ${nombre > 1 ? 'points ouverts' : 'point ouvert'}${mots ? ` : ${mots}` : ''}.`
}
