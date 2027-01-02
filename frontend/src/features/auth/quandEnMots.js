/* Une date dite comme on la dit : « Aujourd'hui, 08:42 », « Samedi, 17:20 », « 22 décembre ». */
const JOUR = 24 * 3600 * 1000
const minuit = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const enMots = (d, options) => new Intl.DateTimeFormat('fr-FR', options).format(d)
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1)
const heure = (d) => enMots(d, { hour: '2-digit', minute: '2-digit' })
/** L'année se dit dès qu'on n'est plus dans les onze derniers mois. */
const annee = (d, maintenant) => (maintenant - d > 330 * JOUR ? { year: 'numeric' } : {})

/** Dans une liste : l'heure cette semaine, le jour ensuite. */
export function quandEnMots(valeur, maintenant = new Date()) {
  const d = new Date(valeur)
  const jours = Math.round((minuit(new Date(maintenant)) - minuit(d)) / JOUR)
  if (jours <= 0) return `Aujourd'hui, ${heure(d)}`
  if (jours === 1) return `Hier, ${heure(d)}`
  if (jours < 7) return `${majuscule(enMots(d, { weekday: 'long' }))}, ${heure(d)}`
  return enMots(d, { day: 'numeric', month: 'long', ...annee(d, maintenant) })
}

/** En entier : « samedi 2 janvier à 18:10 ». */
export const jourEtHeure = (valeur, maintenant = new Date()) => {
  const d = new Date(valeur)
  return `${enMots(d, { weekday: 'long', day: 'numeric', month: 'long', ...annee(d, maintenant) })} à ${heure(d)}`
}
