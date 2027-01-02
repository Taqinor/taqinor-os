// Une date du journal comme on la dit : « aujourd'hui à 08:52 », « hier à
// 17:05 », « jeudi 31 décembre à 11:20 » (avec l'année si ce n'est plus la même).
import { fuseauMaroc, heureMaroc, todayLocalIso } from '../../lib/dateLocale'

export function jourParle(instant, maintenant = new Date()) {
  const d = new Date(instant)
  if (!instant || Number.isNaN(d.getTime())) return ''
  const cle = (x) => todayLocalIso(x, fuseauMaroc(x))
  const jour = cle(d)
  const a = `à ${heureMaroc(d)}`
  if (jour === cle(maintenant)) return `aujourd’hui ${a}`
  if (jour === cle(new Date(maintenant.getTime() - 86400000))) return `hier ${a}`
  const annee = jour.slice(0, 4) === cle(maintenant).slice(0, 4) ? {} : { year: 'numeric' }
  return `${d.toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', ...annee, timeZone: fuseauMaroc(d),
  })} ${a}`
}
