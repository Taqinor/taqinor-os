/* Delta 9 (D4) — le planning ouvert SUR un conflit : sa semaine, son jour, son chantier.
   Sans jour servi, le planning s'ouvre comme avant, sur la semaine courante. */
export const PLANNING = '/planification'

export const cheminPlanning = (jour, chantier) => (jour
  ? `${PLANNING}?${new URLSearchParams({ jour, ...(chantier != null ? { chantier } : {}) })}`
  : PLANNING)

const JOUR = /^\d{4}-\d{2}-\d{2}$/

// Une adresse se tape : un jour qui n'existe pas est ignoré, jamais envoyé au serveur.
export function lireVisee(params) {
  const jour = params.get('jour') ?? ''
  const date = JOUR.test(jour) ? new Date(`${jour}T00:00:00Z`) : null
  // Le 31 février se lit « 3 mars » : un jour valide garde son numéro de jour une fois interprété.
  const valide = date && !Number.isNaN(date.getTime()) && date.getUTCDate() === Number(jour.slice(8))
  return { jour: valide ? jour : null, chantier: Number(params.get('chantier')) || null }
}

// Le conflit visé par l'adresse : celui de ce jour où ce chantier a une carte, sinon le premier de ce jour.
export function conflitVise(conflits, visee, cartes) {
  if (!visee.jour) return conflits[0]
  const duJour = conflits.filter((k) => k.date === visee.jour)
  const siennes = cartes.filter((c) => c.installation_id === visee.chantier).map((c) => c.intervention_id)
  return duJour.find((k) => (k.cartes ?? []).some((id) => siennes.includes(id))) ?? duJour[0] ?? conflits[0]
}
