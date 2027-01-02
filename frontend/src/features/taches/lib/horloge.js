/* L'heure de Tâches, calée sur celle du SERVEUR (regles.md §4.11). Un téléphone mal réglé, ou dont les fuseaux sont
   anciens (le Maroc est à UTC+0 depuis le 20/09/2026), poserait « demain » un jour trop tôt ou trop tard. Chaque
   lecture qui porte `maintenant` donne l'écart entre l'heure murale du serveur et celle que l'appareil croit être à
   Casablanca ; `maintenant()` le rajoute. Sans lecture (ouvert sans réseau) : l'horloge de l'appareil, comme avant. */

const MURALE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Casablanca', hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
})
const TOLERANCE_MS = 90_000 // le temps d'une réponse lente n'est pas un écart d'horloge
let ecart = 0

/** L'heure murale d'un instant, en millisecondes (comparable à celle du serveur, lue sans son décalage). */
function murale(instant) {
  const p = Object.fromEntries(MURALE.formatToParts(instant).map(({ type, value }) => [type, Number(value)]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
}

/** Cale l'horloge sur `maintenant` du serveur (« 2027-01-02T10:12:00+00:00 ») ; illisible : rien ne change. */
export function calerHorloge(iso) {
  const lu = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.exec(typeof iso === 'string' ? iso : '')
  if (!lu) return
  const ms = Date.parse(`${lu[0]}Z`) - murale(new Date())
  ecart = Math.abs(ms) < TOLERANCE_MS ? 0 : ms
}

/** L'instant présent, tel que « à Casablanca » y lise l'heure du serveur. */
export const maintenant = () => new Date(Date.now() + ecart)
