/* Les dates du suivi commercial, écrites une seule fois (la règle de fuseau
   reste celle de `lib/dateLocale`). */
import { fuseauMaroc, heureMaroc, todayLocalIso } from '../../../lib/dateLocale'

/** « AAAA-MM-JJ » d'aujourd'hui à Casablanca, jamais le jour du poste.
    L'instant est passé explicitement : `todayLocalIso()` sans argument choisirait
    le fuseau par `fuseauMaroc`, ce que les écrans du suivi ne faisaient pas. */
export const aujourdhuiCasa = () => todayLocalIso(new Date())

/** Instant ISO → « HH:MM » à l'heure de Casablanca ; `null` sans instant lisible. */
export function heureCasa(iso) {
  if (!iso) return null
  return heureMaroc(iso) || null
}

/** Instant ISO → « JJ/MM HH:MM » à l'heure de Casablanca ; `null` sans instant lisible.
    Distincte de `heureCasa`, qui ne dit que l'heure. */
export function dateHeureCasa(iso) {
  if (!iso) return null
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return null
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
    timeZone: fuseauMaroc(t),
  }).format(t)
}

/** Date « AAAA-MM-JJ » → « lundi 7 septembre » (minuit LOCAL, jamais UTC, pour ne
    jamais faire glisser le jour affiché). */
export function jourTitre(yyyyMmDd) {
  const d = new Date(`${yyyyMmDd}T00:00:00`)
  const semaine = new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(d)
  const jour = new Intl.DateTimeFormat('fr-FR', { day: 'numeric' }).format(d)
  const mois = new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(d)
  return `${semaine} ${jour} ${mois}`
}
