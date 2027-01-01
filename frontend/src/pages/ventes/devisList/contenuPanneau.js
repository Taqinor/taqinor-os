// Lot 8 (V-B-07) — ce que le panneau d'un devis dit en clair, tiré des seules données servies : sans donnée, pas de
// ligne (jamais un nombre inventé).
import { formatKwc } from '../../../lib/format.js'
import { todayLocalIso } from '../../../lib/dateLocale.js'
import { dateCourte, jourParle } from './ouEnEst.js'

const duree = (secondes) => {
  const minutes = Math.round(secondes / 60)
  return minutes >= 1 ? `${minutes} min` : `${secondes} s`
}

// Ce que le client a regardé : ses ouvertures, et le temps par section que la page du devis a envoyé.
export function lectureDuClient(d, aujourdhui) {
  const passe = (section) => (d.engagement?.[section]?.seconds > 0 ? duree(d.engagement[section].seconds) : null)
  const fois = d.nombre_vues || (d.deja_consulte ? 1 : 0)
  const quand = d.derniere_consultation ? jourParle(d.derniere_consultation, aujourdhui) : null
  const derniere = quand ? (fois > 1 ? `, la dernière ${quand}` : `, ${quand}`) : ''
  return [
    ['Ouvert', fois ? `${fois} fois${derniere}` : d.statut === 'envoye' ? 'pas encore' : null],
    ['Le prix', passe('prix')],
    ['Les économies', passe('etude')],
    ['La page de signature', passe('signature') && (d.statut === 'accepte' ? 'vue' : 'vue, pas signée')],
  ].filter(([, valeur]) => valeur)
}

// « 14 de 590 Wc, soit 8,26 kWc » : la composition servie avec le détail du devis.
export function phrasePanneaux(composition) {
  const groupes = (composition?.groupes ?? []).filter((g) => g.nombre > 0)
  if (!groupes.length) return null
  const nombres = groupes.map((g) => (g.watt ? `${g.nombre} de ${g.watt} Wc` : `${g.nombre}`)).join(' + ')
  return composition.kwc ? `${nombres}, soit ${formatKwc(composition.kwc)}` : nombres
}

export function quandPrevu(date, aujourdhui = todayLocalIso()) {
  const jour = String(date).slice(0, 10)
  if (jour === aujourdhui) return 'aujourd’hui'
  return `le ${dateCourte(jour)}${jour < aujourdhui ? ', pas encore fait' : ''}`
}
