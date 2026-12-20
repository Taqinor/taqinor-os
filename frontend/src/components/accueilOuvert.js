// Nouveau fichier car : état partagé entre deux composants de la coquille
// (WelcomeMoment l'écrit, ProductTour le lit) ; un .jsx n'exporte que des
// composants (react-refresh).
//
// C11 (rejeu direct chantiers) — au premier passage, « Bienvenue chez
// Taqinor » et la visite guidée de l'écran s'empilaient : le « Plus tard » de
// l'accueil devenait inatteignable. Une seule fenêtre à la fois : la visite
// attend que l'accueil soit fermé (elle n'est ni annulée ni marquée vue).
import { useSyncExternalStore } from 'react'

let ouvert = false
const abonnes = new Set()

export function signalerAccueilOuvert(valeur) {
  const v = Boolean(valeur)
  if (v === ouvert) return
  ouvert = v
  abonnes.forEach((f) => f())
}

function abonner(f) {
  abonnes.add(f)
  return () => abonnes.delete(f)
}

export function useAccueilOuvert() {
  return useSyncExternalStore(abonner, () => ouvert, () => false)
}
