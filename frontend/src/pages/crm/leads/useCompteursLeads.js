// L5F-299 / L5F-165 — « N fiches masquées » compté par le SERVEUR
// (`leads/compteurs/`), dès la première page. Rend `{ nombre, raisons }`, ou
// null quand la route ne répond pas à ces filtres (filtre qu'elle ignore,
// panne) : l'écran compte alors lui-même. `vues` et `parEtape` (L5F-126) : les
// nombres de la barre et des colonnes, lus tant que la liste arrive. Sur « À traiter », le nombre est
// `fiches_masquees` (fiches DISTINCTES) ; clé absente = pas de nombre.
import { useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import crmApi from '../../../api/crmApi'
import { COLD_STAGE, SIGNED_STAGE } from '../../../features/crm/stages'
import { errorMessageFrom, toastError } from '../../../lib/toast'
import { filtresDeVue } from './vuesLeads'

// La route ne connaît pas ces filtres. `ville` : elle ignore la casse mais pas
// les accents, contrairement à l'écran.
const IGNORES = ['q', 'ville', 'priorite', 'tag', 'relance', 'contact_preference', 'score', 'touche', 'tentatives']

/** Les paramètres de la route pour ces filtres, ou null s'ils la dépassent. */
export function paramsCompteurs(filters, { leads, myUsername, lienEquipe } = {}) {
  if (IGNORES.some((cle) => (filters[cle] ?? '').trim())) return null
  if (!['', 'a_traiter'].includes(filters.vue) || lienEquipe) return null
  if (filters.perdus === 'seuls' || filters.archived === 'seuls') return null
  // `fiches_masquees` compte ce que masque la vue d'ouverture telle quelle : si
  // elle montre aussi les perdus ou les archivés, ce nombre serait trop grand.
  if (filters.vue && (filters.perdus !== 'sans' || filters.archived !== 'actifs')) return null
  const params = {}
  for (const cle of ['canal', 'type_installation', 'stage']) {
    if (filters[cle]) params[cle] = filters[cle]
  }
  // La route attend un identifiant : celui que portent les fiches de ce nom, ou celui d'un lien.
  // « Sans responsable » n'en a pas : l'écran compte lui-même.
  const noms = [filters.owner, filters.mesLeads && myUsername].filter(Boolean)
  const ids = new Set()
  for (const nom of noms) {
    const fiche = (leads ?? []).find((l) => l.owner_nom === nom && l.owner)
    if (!fiche && !/^\d+$/.test(nom)) return null
    ids.add(String(fiche?.owner ?? nom))
  }
  if (ids.size > 1) return null
  const [owner] = ids
  if (owner) params.owner = owner
  if (!filters.vue && filters.archived === 'tous') params.archived = 'all'
  return params
}

const lire = async (params) => {
  const { data } = await crmApi.leadCompteurs(params, { suppressErrorToast: true })
  if (typeof data?.total !== 'number' || !data.par_etape) throw new Error('compteurs illisibles')
  return data
}

/** Compose N et les raisons à partir de la réponse servie. */
async function compter(filters, params) {
  const tout = await lire(params)
  const aTraiter = filters.vue === 'a_traiter'
  const froid = aTraiter ? tout.par_etape[COLD_STAGE] : 0
  const signes = aTraiter ? tout.par_etape[SIGNED_STAGE] : 0
  const sansPerdus = aTraiter || filters.perdus === 'sans'
  const perdus = sansPerdus ? tout.perdus : 0
  const opposes = sansPerdus ? tout.opposes : 0
  const archives = params.archived === 'all' ? 0 : tout.archives
  const raisons = [
    [froid, 'Froid'], [archives, 'Archivées'], [signes, 'Signé'],
    [perdus, 'Perdues'], [opposes, 'Ne plus contacter'],
  ]
  let nombre = null
  if (aTraiter) nombre = tout.fiches_masquees ?? null
  // Liste sans vue : les archivés sont hors de `total`. Une fiche perdue ET
  // opposée compte une fois : `perdus_ou_opposes` ; sans cette clé, pas de nombre.
  else if (!(perdus && opposes)) nombre = perdus + opposes + archives
  else if (tout.perdus_ou_opposes != null) nombre = tout.perdus_ou_opposes + archives
  // L5F-126 — pour la barre et les colonnes, tant que la liste arrive. « À traiter » = tous les leads
  // moins ceux qu'elle masque. Une étape compte aussi ses perdus et opposés : son nombre ne vaut
  // celui de la colonne que s'il n'y en a aucun.
  const tous = tout.total + (params.archived === 'all' ? 0 : tout.archives)
  const sansTraiter = tout.fiches_masquees == null || [SIGNED_STAGE, COLD_STAGE].includes(params.stage)
  const vues = sansTraiter ? {} : { a_traiter: tous - tout.fiches_masquees }
  const parEtape = !sansPerdus || tout.perdus_ou_opposes === 0 ? tout.par_etape : null
  return { nombre, archives, raisons: raisons.filter(([n]) => n > 0).map(([, mot]) => mot), vues, parEtape }
}

// Vues dont l'ordre suit le tri choisi : seules à porter un pied.
export const VUES_TRIEES = ['liste', 'kanban', 'prevision']

/** La prévision n'est pas réduite à la vue d'urgence. « En retard », « Plus tard »… :
    la mention est celle de « À traiter », leur somme. */
export function filtresComptes(view, filters) {
  if (view === 'prevision') return { ...filters, vue: '' }
  return filters.vue ? filtresDeVue(filters, 'a_traiter') : filters
}

/** Un 400 dit le filtre refusé : rendu pour être retiré. Une autre panne garde son message, sauf
    sans réponse (la lecture de la liste le dit déjà) et 401 ou 404 (règle de `api/axios.js`). */
function filtresRefuses(err, demande) {
  const refuses = err.response?.status === 400
    ? Object.keys(demande).filter((cle) => err.response.data?.[cle]) : []
  if (!refuses.length && err.response && ![401, 404].includes(err.response.status)) {
    toastError(errorMessageFrom(err))
  }
  return refuses
}

// `onRefus(cles)` : les filtres que le serveur a refusés.
export default function useCompteursLeads({ view, filters: choisis, onRefus, ...options }) {
  const refus = useRef(onRefus)
  useEffect(() => { refus.current = onRefus })
  const actif = VUES_TRIEES.includes(view)
  const filters = filtresComptes(view, choisis)
  // Relu après chaque écriture (étape, archivage…) et chaque relecture de liste.
  const version = useSelector((s) => `${s.crm?.leadsGestes}:${s.crm?.fetchLeadsRequestId}`)
  const params = actif ? paramsCompteurs(filters, options) : null
  // Une frappe ou un nouveau rendu qui ne change rien à la demande ne la refait pas.
  const cle = params && JSON.stringify([version, filters.vue, filters.perdus, params])
  const [servi, setServi] = useState({ cle: null, valeur: null })
  useEffect(() => {
    if (!cle) return undefined
    let perime = false
    const [, vue, perdus, demande] = JSON.parse(cle)
    // Un tour d'attente : au montage, la lecture de la liste part juste après
    // et change `version` — un seul appel, pas deux.
    const attente = setTimeout(() => {
      // parametres-requete: canal, type_installation, stage, owner, archived
      compter({ vue, perdus }, demande)
        .catch((err) => {
          const refuses = filtresRefuses(err, demande)
          if (refuses.length && !perime) refus.current?.(refuses)
          return null
        })
        .then((valeur) => { if (!perime) setServi({ cle, valeur }) })
    })
    return () => { perime = true; clearTimeout(attente) }
  }, [cle])
  return servi.cle === cle ? servi.valeur : null
}
