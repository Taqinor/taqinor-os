/* Les dates du suivi commercial, écrites une seule fois (la règle de fuseau
   reste celle de `lib/dateLocale`). */
import { fuseauMaroc, heureMaroc, todayLocalIso } from '../../../lib/dateLocale'

/** « AAAA-MM-JJ » d'aujourd'hui à Casablanca, jamais le jour du poste.
    L'instant est passé explicitement : `todayLocalIso()` sans argument choisirait
    le fuseau par `fuseauMaroc`, ce que les écrans du suivi ne faisaient pas. */
export const aujourdhuiCasa = () => todayLocalIso(new Date())

/** Le jour et l'heure où le SERVEUR a posé une étape reportée (`due_at` de sa réponse) : il replace une date
 *  choisie hors des heures ouvertes. `null` si la réponse n'en porte pas. */
export function dateRendue(etape) {
  if (!etape?.due_at || Number.isNaN(Date.parse(etape.due_at))) return null
  return { rappel_le: todayLocalIso(new Date(etape.due_at)), rappel_heure: heureCasa(etape.due_at) }
}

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

/** L5S-286 — une heure « HH:MM » telle que la file l'écrit (maquette) : « 9 h 30 », « 17 h ».
    Tout autre mot (« maintenant », `null`) passe tel quel. */
export const heureLisible = (heure) => heure?.replace(
  /^(\d{2}):(\d{2})$/, (_, h, m) => `${Number(h)}\u00a0h${m === '00' ? '' : `\u00a0${m}`}`,
) ?? heure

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

/** Date « AAAA-MM-JJ » décalée de `n` jours du calendrier. */
export function decalerJour(yyyyMmDd, n) {
  const d = new Date(`${yyyyMmDd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC' }).format(d)
}

/** « lundi 4 », avec le mois quand ce n'est pas celui d'aujourd'hui. */
export function jourCourt(yyyyMmDd, aujourdhui = aujourdhuiCasa()) {
  const d = new Date(`${yyyyMmDd}T00:00:00Z`)
  const memeMois = yyyyMmDd.slice(0, 7) === aujourdhui.slice(0, 7)
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long', day: 'numeric', timeZone: 'UTC', ...(memeMois ? {} : { month: 'long' }),
  }).format(d)
}

/** L5S-150 — les jours proposés pour un report, pris dans les jours travaillés SERVIS (`file.jours_ouvres`) :
    jamais un jour fermé, jamais deux fois la même date. */
export function joursProposes(joursOuvres, aujourdhui = aujourdhuiCasa()) {
  const ouverts = joursOuvres.map((j) => j.date).filter((d) => d > aujourdhui).sort()
  const aPartirDu = (date) => ouverts.find((d) => d >= date)
  const demain = decalerJour(aujourdhui, 1)
  const semaine = new Date(`${aujourdhui}T00:00:00Z`).getUTCDay()
  const prochain = aPartirDu(demain)
  const lundi = aPartirDu(decalerJour(aujourdhui, ((8 - semaine) % 7) || 7))
  const dansSept = aPartirDu(decalerJour(aujourdhui, 7))
  const plusTot = aPartirDu(decalerJour(aujourdhui, 3))
  return [
    { nom: prochain === demain ? 'Demain' : 'Prochain jour travaillé', date: prochain },
    lundi === dansSept
      ? { nom: 'Cette semaine', date: plusTot < lundi ? plusTot : undefined }
      : { nom: 'La semaine prochaine', date: lundi },
    { nom: 'Dans une semaine', date: dansSept },
  ].filter((j, i, tous) => j.date && tous.findIndex((a) => a.date === j.date) === i)
}

const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

/** L'heure « HH:MM » tombe-t-elle dans la plage servie (`{debut, fin, pause}`), hors de sa pause ? */
export function heureOuverte(plage, heure) {
  if (!plage) return true
  const m = minutes(heure)
  const enPause = plage.pause && m >= minutes(plage.pause.debut) && m < minutes(plage.pause.fin)
  return m >= minutes(plage.debut) && m < minutes(plage.fin) && !enPause
}

/** Les heures rondes où l'on peut appeler (ou écrire) dans une plage servie. */
export function heuresDe(plage) {
  return Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`).filter((h) => plage && heureOuverte(plage, h))
}

/** L'heure voulue si le jour l'ouvre, sinon la première heure ouverte qui suit (à défaut, la première du jour). */
export function heureDuJour(plage, heure) {
  if (heureOuverte(plage, heure)) return heure
  const ouvertes = heuresDe(plage)
  return ouvertes.find((h) => h > heure) ?? ouvertes[0] ?? heure
}

/** Les deux demi-journées du week-end en cours ou à venir. */
export function creneauxDuWeekend(aujourdhui) {
  const jour = new Date(`${aujourdhui}T00:00:00Z`).getUTCDay()
  const samedi = decalerJour(aujourdhui, jour === 0 ? -1 : 6 - jour)
  return [
    { date: samedi, demi_journee: 'matin', nom: `${jourTitre(samedi)}, le matin` },
    { date: decalerJour(samedi, 1), demi_journee: 'apres_midi', nom: `${jourTitre(decalerJour(samedi, 1))}, l’après-midi` },
  ]
}
