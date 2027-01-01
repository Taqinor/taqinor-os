import { createContext } from 'react'

/* Un nombre est exact ou n'est pas affiché. La page dit ici, une fois, si sa
   liste est entièrement lue (`vuesLeads.js::listeEstComplete`) ; chaque endroit
   qui écrit un nombre de leads le lit. Hors de la page : exact. */
export const NombresExacts = createContext(true)
