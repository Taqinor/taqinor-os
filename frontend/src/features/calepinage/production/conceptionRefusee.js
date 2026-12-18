/* Lot 41 — LA CONCEPTION REFUSÉE PAR UNE SIMULATION RÉUSSIE.
   ----------------------------------------------------------------------------
   Le job `calepinage.relancer_moteur` (« Simuler », relance de la simulation) reste « terminé » quand la simulation de la
   pose a réussi mais que le moteur refuse la conception (couple panneau / onduleur, facture manquante…) : il le DIT par
   `resultat.conception_refusee` = `{champ, motif}`, `null` sans refus (`tasks._publier_succes`, contrat
   `calepinage_simulation.json › exemple_termine_conception_refusee`).

   Le bouton de calcul publie ici l'issue de CHAQUE simulation qu'il suit (`null` au lancement et sans refus) ; l'écran
   du résultat la lit. Le magasin survit à la relecture qui démonte le bouton (chargement de l'écran, passage de « avant
   simulation » au résultat) : le motif reste affiché jusqu'à la simulation suivante sans refus. Aucun appel réseau. */
import { useSyncExternalStore } from 'react'
import { cibleDuManque } from './suiviSimulation'

const MOTIF_PAR_DEFAUT = 'Le moteur n’a pas pu recalculer cette conception.'
// Jamais le nom ou la représentation d'une exception à l'écran (même garde que `suiviSimulation.js::motifLisible`).
const RE_EXCEPTION_BRUTE = /^[A-Za-z_][\w.]*(Error|Exception|Exceeded|Interrupt|Timeout)\b|^[A-Za-z_][\w.]*\(.*\)$/

/** `{champ, motif}` du refus servi par un job terminé, sinon `null` (clé absente, `null`, forme inconnue). */
export function conceptionRefuseeDuJob(suivi) {
  const refus = suivi?.resultat?.conception_refusee
  if (!refus || typeof refus !== 'object') return null
  const brut = typeof refus.motif === 'string' ? refus.motif.trim() : ''
  return {
    champ: typeof refus.champ === 'string' ? refus.champ : '',
    motif: brut && !RE_EXCEPTION_BRUTE.test(brut) ? brut : MOTIF_PAR_DEFAUT,
  }
}

/* Où mener pour un champ du refus : la table existante des champs hors réglages (`suiviSimulation.js::cibleDuManque`).
   Le panneau et l'onduleur de la conception se désignent dans « Matériel électrique », comme le module PV (`plans`).
   Un champ que l'écran ne sait pas situer (`conception`, la facture…) : aucun lien, la phrase seule. */
const ALIAS_MATERIEL = ['panneau_produit_id', 'onduleur_produit_id']

/** Le champ de la table (`cibleDuManque`) qui situe le refus, sinon `null` (aucun lien). */
export function champOuRegler(champ) {
  const alias = ALIAS_MATERIEL.includes(champ) ? 'plans' : champ
  return cibleDuManque(alias, null) ? alias : null
}

const parCalepinage = new Map()
const abonnes = new Set()

/** Publie l'issue d'une simulation : `{champ, motif}` ou `null` (lancement, simulation sans refus). */
export function publierConceptionRefusee(calepinageId, refus) {
  if (calepinageId == null) return
  const cle = String(calepinageId)
  const avant = parCalepinage.get(cle) ?? null
  const valeur = refus ?? null
  if (avant === valeur) return
  if (valeur) parCalepinage.set(cle, valeur)
  else parCalepinage.delete(cle)
  abonnes.forEach((f) => f())
}

const abonner = (f) => { abonnes.add(f); return () => abonnes.delete(f) }

/** Le refus de la conception laissé par la dernière simulation suivie, `null` sans refus. */
export function useConceptionRefusee(calepinageId) {
  const cle = calepinageId == null ? null : String(calepinageId)
  return useSyncExternalStore(abonner, () => (cle ? parCalepinage.get(cle) ?? null : null), () => null)
}
