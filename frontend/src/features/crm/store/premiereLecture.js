// L5F-247 — la première page des leads, demandée au démarrage (`lectureAuDemarrage.js`), ou dès que
// l'écran est calculé quand on y arrive depuis un autre. React retient
// l'affichage d'un écran chargé à la demande (300 ms après son écran d'attente) et les effets
// n'en partent qu'après : la lecture perdait ce temps. Elle ne sert qu'une fois, à la lecture
// de mêmes paramètres qui suit ; ratée, trop vieille ou différente, elle est ignorée.
import crmApi from '../../../api/crmApi'

export const LEADS_PAGE_SIZE = 50
const AGE_MAX = 30_000 // demandée au démarrage, elle attend la session et le code de l'écran
let amorce = null

const cleDe = (params) => JSON.stringify(Object.entries(params ?? {}).sort())

// L5F-311/188 — l'ordre demandé au serveur : la vue d'urgence, ou les retards d'abord « Par étape ».
export const ordreDeLecture = (view, tri) => (
  view === 'kanban' && tri === 'recent' ? 'retard' : tri === 'urgence')
export const avecOrdre = (params, urgence) => (
  urgence ? { ...params, ordering: urgence === true ? 'urgence' : urgence } : { ...params })

export function amorcerLeads(params) {
  const cle = cleDe(params)
  if (amorce?.cle === cle && Date.now() - amorce.t < AGE_MAX) return
  // parametres-requete: archived, ordering, page, page_size
  const lecture = Promise.resolve(crmApi.getLeads({ ...params, page: 1, page_size: LEADS_PAGE_SIZE }))
  lecture.catch(() => {}) // dite par la lecture qui la reprend, ou refaite
  amorce = { cle, t: Date.now(), lecture }
}

// La lecture amorcée de ces paramètres, une seule fois ; sinon null.
export function prendreAmorce(params) {
  const a = amorce
  amorce = null
  return a && a.cle === cleDe(params) && Date.now() - a.t < AGE_MAX ? a.lecture : null
}
