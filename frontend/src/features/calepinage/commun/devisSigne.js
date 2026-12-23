import { createContext } from 'react'

/* P95-03 — le devis lié est SIGNÉ (`devis_lie.statut` servi « accepte », posé par la coque) : les points de « Prêt à
   envoyer ? » ne sont plus une liste de choses à faire, ils sont relevés à la signature, pour information. */
export const ContexteDevisSigne = createContext(false)
