// Ce que le tableau des leads garde dans le navigateur, et la ligne visible au retour.
import { ecrireStockage } from '../../../../lib/stockageBestEffort.js'
import { SORTERS } from './colonnesLeads'

// LB20 — option d'affichage « Plat / Par étape » + repli des groupes :
// persistés en localStorage, MÊME patron try/catch que VX240(e)
// (LeadExpressModal.jsx lireLastCanal/ecrireLastCanal) — jamais bloquant si
// localStorage est indisponible (navigation privée, quota).
const LIST_GROUP_KEY = 'taqinor.leads.listGroup'
export const lireListGroup = () => {
  try { return localStorage.getItem(LIST_GROUP_KEY) === 'stage' ? 'stage' : 'plat' }
  catch { return 'plat' }
}
export const ecrireListGroup = (v) => {
  ecrireStockage('local', LIST_GROUP_KEY, v)
}
const LIST_GROUP_COLLAPSED_KEY = 'taqinor.leads.listGroupCollapsed'
export const lireGroupesReplies = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(LIST_GROUP_COLLAPSED_KEY) || '[]')
    return new Set(Array.isArray(parsed) ? parsed : [])
  } catch { return new Set() }
}
export const ecrireGroupesReplies = (setValue) => {
  ecrireStockage('local', LIST_GROUP_COLLAPSED_KEY, JSON.stringify([...setValue]))
}

// Retour d'une fiche : le tri de colonne et la ligne de départ, pour la session.
export const LIST_SORT_KEY = 'taqinor.leads.listSort'
export const LIST_RETOUR_KEY = 'taqinor.leads.listRetour'
export const REPERE_MS = 2000
export const lireSession = (cle) => {
  try { return JSON.parse(sessionStorage.getItem(cle)) }
  catch { return null }
}
// Le milieu de la ligne se voit : dans le tableau, sous son en-tête collé, et dans la fenêtre.
export const ligneVisible = (ligne, tableau, entete) => {
  const { top, bottom } = ligne.getBoundingClientRect()
  const cadre = tableau.getBoundingClientRect()
  const milieu = (top + bottom) / 2
  return milieu >= Math.max(0, cadre.top + entete.getBoundingClientRect().height)
    && milieu <= Math.min(window.innerHeight, cadre.bottom)
}
export const lireTri = () => {
  const tri = lireSession(LIST_SORT_KEY)
  return tri && (tri.key === null || tri.key in SORTERS) ? tri : { key: null, dir: 'asc' }
}
