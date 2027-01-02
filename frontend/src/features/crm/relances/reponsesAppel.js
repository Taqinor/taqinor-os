// L5S-154/156 — ce que le panneau d'appel garde dans la file : la forme choisie, et les réponses données.
import { useContext, useState } from 'react'
import { ReactReduxContext } from 'react-redux'
import { safeGet, safeSet } from '../../../lib/safeStorage'

const COURTE = 'courte'
const cleForme = (personne) => `taqinor.relance.forme-appel.${personne ?? 'moi'}`

/** La forme du script, gardée par personne et par appareil. Qui n'a jamais choisi voit le script entier. */
export function useFormeAppel() {
  const personne = useContext(ReactReduxContext)?.store.getState().auth?.user?.id
  const [courte, setCourte] = useState(() => safeGet(cleForme(personne)) === COURTE)
  const changer = () => {
    safeSet(cleForme(personne), courte ? 'entiere' : COURTE)
    setCourte(!courte)
  }
  return [courte, changer]
}

/* Les réponses d'un appel en cours : sur la fiche dès qu'elles sont enregistrées ; ici, la saisie en cours et les
   coches, pour les rendre à la réouverture. Dans l'onglet seulement, comme le brouillon de la note. */
const cleReponses = (id) => `taqinor.relance.reponses.${id}`

export function lireReponses(id) {
  try {
    return JSON.parse(window.sessionStorage.getItem(cleReponses(id))) ?? {}
  } catch {
    return {}
  }
}

export function ecrireReponses(id, garde) {
  try {
    window.sessionStorage.setItem(cleReponses(id), JSON.stringify(garde))
  } catch {
    console.warn('reponsesAppel : stockage plein ou interdit, la saisie reste à l’écran seulement.')
  }
}

export function effacerReponses(id) {
  try {
    window.sessionStorage.removeItem(cleReponses(id))
  } catch {
    console.warn('reponsesAppel : effacement ignoré.')
  }
}

const champsDe = (entree) => [entree.champ, ...(entree.complementsVisibles ? entree.complements.map((c) => c.champ) : [])]

/** L'entrée affichée qui porte ce champ, et son rang. */
export function placeDe(liste, champ) {
  const rang = liste.findIndex((q) => champsDe(q).includes(champ))
  return rang < 0 ? null : { entree: liste[rang], rang }
}

/** Les questions servies, avec à LEUR place celles qui viennent d'être répondues (le serveur ne les sert plus). */
export function questionsEnPlace(servies, faites) {
  const cachees = new Set(faites.flatMap((f) => champsDe(f.entree)))
  const liste = servies.filter((q) => !cachees.has(q.champ))
  for (const f of [...faites].sort((a, b) => a.rang - b.rang)) liste.splice(Math.min(f.rang, liste.length), 0, f.entree)
  return liste
}
