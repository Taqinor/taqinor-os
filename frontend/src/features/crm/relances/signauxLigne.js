// L5S-188 — les signaux de suivi d'une ligne : leurs mots, et ce qui vient d'être créé ici. La mémoire est
// attachée à l'objet « étape » servi : la file relue rend des objets neufs, qui portent leurs `signaux_ouverts`,
// et rien ne se compte deux fois.
import { useSyncExternalStore } from 'react'
import { LEXIQUE } from './lexique'

const majuscule = (mot) => mot.charAt(0).toUpperCase() + mot.slice(1)

export const MOT_SIGNAL = {
  remarque: LEXIQUE.remarque,
  decision: LEXIQUE.decision,
  numero_a_corriger: LEXIQUE.numero_a_corriger,
}
export const nomDuSignal = (type) => majuscule(MOT_SIGNAL[type] ?? 'signal')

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

/** Ce qui est ouvert sur la ligne : servi (`signaux_ouverts`, absent = rien) et créé ici. */
export function compteOuverts(etape, neufs) {
  const servis = etape.signaux_ouverts
  const nombre = (Number(servis?.nombre) || 0) + neufs.length
  const types = [...new Set([...(servis?.types ?? []), ...neufs.map((s) => s.type)])]
  return { nombre, types }
}

export function phraseOuverts({ nombre, types }) {
  if (!nombre) return ''
  if (nombre === 1 && UN_SEUL[types[0]]) return `${UN_SEUL[types[0]]}.`
  const mots = types.map((t) => MOT_SIGNAL[t]).filter(Boolean).join(', ')
  return `${nombre} ${nombre > 1 ? 'points ouverts' : 'point ouvert'}${mots ? ` : ${mots}` : ''}.`
}
