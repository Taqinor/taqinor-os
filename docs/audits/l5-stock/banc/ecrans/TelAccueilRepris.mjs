// ASTK330 : un chargement commencé par un collègue.
import Base from './TelAccueil.mjs'

export default {
  ...Base,
  planche: 'TelAccueil',
  reponse: (chemin) => {
    if (chemin !== '/stock/aujourdhui/') return undefined
    const d = Base.reponse(chemin)
    return { ...d, a_charger: d.a_charger.map((c) => (c.commence_par ? { ...c, commence_par: 'Youssef' } : c)) }
  },
}
