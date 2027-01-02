import { createContext } from 'react'

/* Un nombre est exact ou n'est pas affiché. La page dit ici, une fois, si sa
   liste est entièrement lue (`vuesLeads.js::listeEstComplete`) ; chaque endroit
   qui écrit un nombre de leads le lit. Hors de la page : exact. */
export const NombresExacts = createContext(true)

/* L5F-128 — une recherche est tapée et la liste arrive encore : rien trouvé ne
   veut rien dire, l'écran écrit « Recherche… ». */
export const RechercheEnCours = createContext(false)

/* L5F-126 — ce que le serveur compte (`useCompteursLeads`), lu tant que la liste
   n'est pas entière ; null = pas de réponse, donc pas de nombre. */
export const ComptesServis = createContext(null)
