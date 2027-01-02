/* ============================================================================
   PT-19 — Notes et check-lists lisibles SANS réseau (un technicien en a besoin sur le toit) : avec la journée, l'appareil
   garde celles des tâches ouvertes jusqu'à demain (`journee/hors-ligne/`), et celles de chaque fiche lue. Clé
   `taches:details:<user_id>:<societe_id>` : un compte ne lit jamais celles d'un autre ; vidée à la déconnexion, comme la
   journée. Le stockage est un confort : refusé ou plein, la fiche dit qu'elle attend le réseau, comme avant.
   ========================================================================== */
import { lireDetailsHorsLigne } from '../../../api/tachesApi'
import { heureMaroc } from '../../../lib/dateLocale'
import { aujourdhuiIso } from '../lib/textes'
import { ecrireTexte, lireTexte, viderALaDeconnexion } from '../lib/stockage'
import { avecPointsEnAttente, pointsEnAttente } from './captureQueue'

export const PREFIXE_DETAILS = 'taches:details:'
export const RELIRE_APRES_MS = 5 * 60 * 1000
const MAX_LUES = 50 // les fiches ouvertes en plus de la journée : les plus récentes seulement
viderALaDeconnexion(PREFIXE_DETAILS)

const cleDetails = (userId, societe) => `${PREFIXE_DETAILS}${userId}:${societe}`

function lire(cle) {
  try {
    const lu = JSON.parse(lireTexte(cle) || 'null')
    return lu && typeof lu === 'object' ? { jour: lu.jour ?? {}, lues: lu.lues ?? {}, relu: lu.relu ?? 0 } : { jour: {}, lues: {}, relu: 0 }
  } catch {
    return { jour: {}, lues: {}, relu: 0 } // contenu illisible : traité comme absent
  }
}

const detail = (t, a) => ({
  notes: t.notes ?? '', points: (t.elements_checklist ?? []).map(({ id, libelle, fait }) => ({ id, libelle, fait: Boolean(fait) })), a,
})

/** Relit les notes et check-lists du jour (au plus toutes les 5 minutes) ; un échec garde ce qu'on a. */
export async function rafraichirDetails(userId, societe, maintenant = new Date()) {
  if (userId === null) return
  const cle = cleDetails(userId, societe)
  const a = maintenant.getTime()
  const age = a - lire(cle).relu
  if (age >= 0 && age < RELIRE_APRES_MS) return
  try {
    // ce qui attendait de partir au moment de la lecture l'emporte : la coche vient de partir, ou va partir
    const [attente, { data }] = await Promise.all([pointsEnAttente(), lireDetailsHorsLigne()])
    const jour = Object.fromEntries((data?.taches ?? []).map((t) => [
      t.id, detail({ ...t, elements_checklist: avecPointsEnAttente(t.elements_checklist ?? [], attente) }, a)]))
    ecrireTexte(cle, JSON.stringify({ ...lire(cle), jour, relu: a }))
  } catch {
    return // confort : la journée, elle, est déjà à l'écran et gardée
  }
}

/** Garde les notes et la check-list d'une fiche lue ou écrite (la plus récente l'emporte sur celle de la journée). */
export function retenirDetail(userId, societe, tache, maintenant = new Date()) {
  if (userId === null || !Array.isArray(tache?.elements_checklist)) return
  const cle = cleDetails(userId, societe)
  const garde = lire(cle)
  const lues = { ...garde.lues, [tache.id]: detail(tache, maintenant.getTime()) }
  const anciennes = Object.keys(lues).sort((x, y) => lues[y].a - lues[x].a).slice(MAX_LUES)
  anciennes.forEach((id) => { delete lues[id] })
  ecrireTexte(cle, JSON.stringify({ ...garde, lues }))
}

/** Un point coché sans réseau : la check-list gardée le montre tout de suite, même l'application rouverte. */
export function cocherPointGarde(userId, societe, tacheId, pointId, fait) {
  if (userId === null) return
  const cle = cleDetails(userId, societe)
  const garde = lire(cle)
  const poser = (details) => (details[tacheId] ? { ...details, [tacheId]: {
    ...details[tacheId], points: details[tacheId].points.map((p) => (p.id === pointId ? { ...p, fait } : p)),
  } } : details)
  ecrireTexte(cle, JSON.stringify({ ...garde, jour: poser(garde.jour), lues: poser(garde.lues) }))
}

/** `{ notes, points, jour, heure }` gardés pour la tâche `id` (`jour`, `heure` : quand ils ont été lus), ou `null`. */
export function lireDetail(userId, societe, id) {
  if (userId === null) return null
  const { jour, lues } = lire(cleDetails(userId, societe))
  const garde = [jour[id], lues[id]].filter(Boolean).sort((x, y) => y.a - x.a)[0]
  if (!garde) return null
  const lu = new Date(garde.a)
  return { notes: garde.notes, points: garde.points, jour: aujourdhuiIso(lu), heure: heureMaroc(lu.toISOString()) }
}
