// Nouveau fichier car : la fiche (useLeadDraft) et le store (crmSlice : kanban, fenêtre « perdu ») suivent les mêmes écritures,
// et le store ne peut pas dépendre du hook de la fiche.
import { LOGOUT_EVENT } from './leadPrefetch'

// Les écritures d'un lead, TOUTES fenêtres confondues : une fiche fermée laisse partir son envoi, la fiche rouverte doit le
// connaître. `ecritures` = combien sont parties, `enAttente` = combien attendent leur réponse, `fin` = la fin de la dernière
// demandée, `enVol` = l'auteur et les valeurs de chacune de celles qui sont chez le serveur, `rendue` = la fiche la plus récente
// que le serveur a rendue.
const echanges = new Map()
export function echangeDe(id) {
  const cle = String(id)   // l'adresse donne un texte, la fiche un nombre
  if (!echanges.has(cle)) echanges.set(cle, { ecritures: 0, enAttente: 0, fin: null, enVol: new Set(), rendue: null })
  return echanges.get(cle)
}
/** plusAncienne — `a` date d'avant `b`, d'après le serveur (`date_modification`). */
export const plusAncienne = (a, b) => String(a?.date_modification ?? '') < String(b?.date_modification ?? '')
/** retenir — une réponse du serveur pour le lead `id` : gardée, sauf si une plus récente l'est déjà. */
export function retenir(echange, id, lead) {
  if (lead && String(lead.id) === String(id) && !plusAncienne(lead, echange.rendue)) echange.rendue = lead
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
      retenir(echange, id, lead)
      return lead
    } finally {
      echange.enAttente -= 1   // avant `fin` : qui attend `fin` relit ce compte
    }
  })()
  echange.fin = Promise.allSettled([precedente, travail])
  return travail
}
