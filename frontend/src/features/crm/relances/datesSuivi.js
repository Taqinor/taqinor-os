/* Les dates du suivi commercial, écrites une seule fois (la règle de fuseau
   reste celle de `lib/dateLocale`). */
import { fuseauMaroc, heureMaroc, todayLocalIso } from '../../../lib/dateLocale'

/** « AAAA-MM-JJ » d'aujourd'hui à Casablanca, jamais le jour du poste.
    L'instant est passé explicitement : `todayLocalIso()` sans argument choisirait
    le fuseau par `fuseauMaroc`, ce que les écrans du suivi ne faisaient pas. */
export const aujourdhuiCasa = () => todayLocalIso(new Date())

/** Millisecondes jusqu'au prochain minuit de Casablanca. */
function msAvantMinuit(maintenant) {
  const t = maintenant.getTime()
  const [h, m, s] = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    timeZone: fuseauMaroc(t),
  }).format(t).split(':').map(Number)
  return 86400000 - (h * 3600 + m * 60 + s) * 1000 - maintenant.getMilliseconds()
}

/** Rend le jour de Casablanca à `relire` après chaque minuit et au retour sur
    l'onglet. UNE seule minuterie, armée jusqu'à minuit (elle se réarme si
    l'heure légale a changé entre-temps). Renvoie la fonction de nettoyage. */
export function suivreLeJour(relire) {
  let minuterie
  const passer = () => {
    clearTimeout(minuterie)
    relire(aujourdhuiCasa())
    minuterie = setTimeout(passer, msAvantMinuit(new Date()))
  }
  const auRetour = () => { if (document.visibilityState === 'visible') passer() }
  minuterie = setTimeout(passer, msAvantMinuit(new Date()))
  document.addEventListener('visibilitychange', auRetour)
  return () => {
    clearTimeout(minuterie)
    document.removeEventListener('visibilitychange', auRetour)
  }
}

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

/** `true` quand le jour « AAAA-MM-JJ » n'est pas de l'année en cours à
    Casablanca : son année doit alors s'écrire. */
export const autreAnnee = (yyyyMmDd) => yyyyMmDd.slice(0, 4) !== aujourdhuiCasa().slice(0, 4)

/** L5S-228 — l'en-tête de jour date aussi une année en cours dès que le jour a
    plus de 30 jours. */
const anneeAEcrire = (yyyyMmDd) => autreAnnee(yyyyMmDd)
  || Date.parse(aujourdhuiCasa()) - Date.parse(yyyyMmDd) > 30 * 86400000

/** Date « AAAA-MM-JJ » → « lundi 7 septembre » (minuit LOCAL, jamais UTC, pour ne
    jamais faire glisser le jour affiché), suivie de l'année si elle diffère ou si le jour a plus de 30 jours. */
export function jourTitre(yyyyMmDd) {
  const d = new Date(`${yyyyMmDd}T00:00:00`)
  const semaine = new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(d)
  const jour = new Intl.DateTimeFormat('fr-FR', { day: 'numeric' }).format(d)
  const mois = new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(d)
  return `${semaine} ${jour} ${mois}${anneeAEcrire(yyyyMmDd) ? ` ${yyyyMmDd.slice(0, 4)}` : ''}`
}
