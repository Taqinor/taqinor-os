// Nouveau fichier car : la file et les écrans le lisent, sans que l'un importe l'autre.
import { useSyncExternalStore } from 'react'

/* Verdict du tour 3 — une saisie qui part EN LIGNE n'est dans aucune file : sur un réseau lent, l'écran disait
   « Tout est envoyé » pendant plus de vingt secondes. Tout envoi d'une saisie passe par `suivreEnvoi`, quel que soit
   son type, jusqu'à la réponse du serveur ou la mise en file. */
let enCours = 0
const abonnes = new Set()
const changer = (pas) => { enCours += pas; abonnes.forEach((f) => f()) }

export async function suivreEnvoi(envoi) {
  changer(1)
  try { return await envoi() } finally { changer(-1) }
}
const abonner = (f) => { abonnes.add(f); return () => abonnes.delete(f) }
/** Nombre d'envois en ligne sans réponse. */
export const useEnvoisEnCours = () => useSyncExternalStore(abonner, () => enCours)
