import { createContext, useContext } from 'react'

/* La coque transmet SON module.config (et le badge du rail) à ce qu'elle
   enveloppe, y compris un dialogue rendu en portail (la fiche plein écran) :
   la fiche redessine le même rail sans importer module.config (cycle sinon)
   ni recopier la liste des vues. Hors coque : `null`, aucun rail. */
export const ContexteCoque = createContext(null)

export const useCoqueChantiers = () => useContext(ContexteCoque)
