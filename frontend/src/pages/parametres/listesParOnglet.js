import { useEffect, useRef } from 'react'

/* Les listes que chaque rubrique montre. Une rubrique ne lit que les siennes, à
   sa première ouverture ; changer de rubrique puis revenir ne relit rien. */
export const LISTES_PAR_ONGLET = {
  leads: ['assignables', 'tags', 'motifs', 'canaux', 'messages'],
  equipe: ['assignables'],
  devis: ['numerotation'],
  messages: ['niveaux', 'messages'],
  avance: ['assignables', 'typesItv', 'checklist', 'cf'],
  stock: ['marques', 'categories', 'fournisseurs'],
}
// La recherche montre la valeur actuelle de ces réglages-là.
const LISTES_DE_LA_RECHERCHE = ['assignables', 'niveaux']

export default function useListesParOnglet(tab, recherche, chargeurs) {
  const lues = useRef(new Set())
  const derniers = useRef(chargeurs)
  useEffect(() => { derniers.current = chargeurs })
  const cherche = Boolean(recherche.trim())
  useEffect(() => {
    const voulues = [...(LISTES_PAR_ONGLET[tab] ?? []), ...(cherche ? LISTES_DE_LA_RECHERCHE : [])]
    voulues.filter((cle) => !lues.current.has(cle)).forEach((cle) => {
      lues.current.add(cle)
      derniers.current[cle]?.()
    })
  }, [tab, cherche])
}
