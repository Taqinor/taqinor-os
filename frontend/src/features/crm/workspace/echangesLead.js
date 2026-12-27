// Nouveau fichier car : la fiche (useLeadDraft) et le store (crmSlice : kanban, fenêtre « perdu ») suivent les mêmes écritures,
// et le store ne peut pas dépendre du hook de la fiche.
import { LOGOUT_EVENT } from './leadPrefetch'

// Les écritures d'un lead, TOUTES fenêtres confondues : une fiche fermée laisse partir son envoi, la fiche rouverte doit le
// connaître. `ecritures` = combien sont parties, `enAttente` = combien attendent leur réponse, `fin` = la fin de la dernière
// demandée, `enVol` = l'auteur et les valeurs de celle que la fiche a chez le serveur, `rendue` = la fiche rendue par la
// dernière réussie.
const echanges = new Map()
export function echangeDe(id) {
  const cle = String(id)   // l'adresse donne un texte, la fiche un nombre
  if (!echanges.has(cle)) echanges.set(cle, { ecritures: 0, enAttente: 0, fin: null, enVol: null, rendue: null })
  return echanges.get(cle)
}
/** viderEchanges — plus aucune écriture attendue ; à la déconnexion, la session suivante n'attend pas celles d'avant. */
export function viderEchanges() { echanges.clear() }
if (typeof window !== 'undefined') window.addEventListener(LOGOUT_EVENT, viderEchanges)

/** suivreEcriture — `faire()` écrit le lead `id` hors de la fiche et rend le lead écrit. Part tout de suite ; une fiche lue
 * pendant ce temps se sait en retard, et l'enregistrement de la fiche attend son tour. */
export function suivreEcriture(id, faire) {
  const echange = echangeDe(id)
  const precedente = echange.enAttente ? echange.fin : null
  echange.ecritures += 1
  echange.enAttente += 1
  const travail = (async () => {
    try {
      const lead = await faire()
      if (lead && String(lead.id) === String(id)) echange.rendue = lead
      return lead
    } finally {
      echange.enAttente -= 1   // avant `fin` : qui attend `fin` relit ce compte
    }
  })()
  echange.fin = Promise.allSettled([precedente, travail])
  return travail
}
