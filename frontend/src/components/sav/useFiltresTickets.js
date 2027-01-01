// XS-S8 — la vue et les filtres de la liste des tickets vivent dans l'ADRESSE :
// ils survivent au retour de la fiche et au rechargement, et se partagent.
import { useMemo } from 'react'
import {
  EMPTY_TICKET_FILTERS, SOUS_GARANTIE_LABELS, TICKET_PRIORITE_LABELS, TICKET_TYPES, statusLabel,
  filtresPourStatut,
} from '../../features/sav/ticketStatuses'
import { lireVue } from './vuesTickets'

const VALEURS_ADMISES = { ouvert: ['ouverts', 'tous'], annule: ['', 'only', 'sans'] }

export function lireFiltres(params) {
  const filtres = { ...EMPTY_TICKET_FILTERS }
  for (const cle of Object.keys(filtres)) {
    const brut = params.get(cle)
    if (brut === null) continue
    if (cle === 'urgent_garantie') filtres[cle] = brut === '1'
    else if (!VALEURS_ADMISES[cle] || VALEURS_ADMISES[cle].includes(brut)) filtres[cle] = brut
  }
  return filtres
}

// Seuls les filtres posés sont écrits ; les autres paramètres (id, vue) restent.
function ecrireFiltres(params, filtres) {
  const suivant = new URLSearchParams(params)
  for (const [cle, defaut] of Object.entries(EMPTY_TICKET_FILTERS)) {
    const valeur = filtres[cle] ?? defaut
    if (valeur === defaut) suivant.delete(cle)
    else suivant.set(cle, valeur === true ? '1' : valeur)
  }
  return suivant
}

const LIBELLES = {
  q: (v) => `Recherche : « ${v} »`,
  statut: (v) => `Statut : ${statusLabel(v)}`,
  type: (v) => `Type : ${TICKET_TYPES.find((t) => t.value === v)?.label ?? v}`,
  priorite: (v) => `Priorité : ${TICKET_PRIORITE_LABELS[v] ?? v}`,
  technicien: (v) => `Technicien : ${v}`,
  sous_garantie: (v) => `Sous garantie : ${SOUS_GARANTIE_LABELS[v] ?? v}`,
  ouvert: () => 'Clôturés et annulés inclus',
  annule: (v) => (v === 'only' ? 'Annulés seulement' : 'Sans les annulés'),
  urgent_garantie: () => 'Urgent et sous garantie',
}

/** Une étiquette par filtre posé : `{cle, texte, defaut}`. */
export function etiquettesFiltres(filtres) {
  return Object.entries(EMPTY_TICKET_FILTERS)
    .filter(([cle, defaut]) => filtres[cle] !== defaut)
    .map(([cle, defaut]) => ({ cle, texte: LIBELLES[cle](filtres[cle]), defaut }))
}

export function useFiltresTickets(searchParams, setSearchParams) {
  const filtres = useMemo(() => lireFiltres(searchParams), [searchParams])
  // `flushSync` : la saisie de recherche suit la frappe sans saut de curseur.
  const ecrire = (modifier) => setSearchParams(modifier, { replace: true, flushSync: true })
  const setFilters = (maj) => ecrire((prev) => ecrireFiltres(
    prev, typeof maj === 'function' ? maj(lireFiltres(prev)) : maj))
  const choisirVue = (vue) => ecrire((prev) => {
    const suivant = new URLSearchParams(prev)
    if (vue) suivant.set('vue', vue)
    else suivant.delete('vue')
    return suivant
  })
  return {
    filtres,
    setFilters,
    // Un statut fermé choisi élargit le périmètre, sinon la liste serait vide.
    setF: (cle, valeur) => setFilters((f) => (cle === 'statut' && valeur
      ? filtresPourStatut({ ...f, statut: '' }, valeur) : { ...f, [cle]: valeur })),
    effacer: () => setFilters(EMPTY_TICKET_FILTERS),
    actifs: etiquettesFiltres(filtres).length > 0,
    vue: lireVue(searchParams),
    choisirVue,
  }
}
