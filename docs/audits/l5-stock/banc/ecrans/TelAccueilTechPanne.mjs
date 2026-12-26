// ASTK330 : accueil du technicien quand les retours ne se chargent pas.
import Base from './TelAccueilTech.mjs'

export default {
  ...Base,
  planche: 'TelAccueilTech',
  reponse: (chemin, ...reste) => {
    const d = Base.reponse(chemin, ...reste)
    return chemin === '/stock/aujourdhui/' ? { ...d, a_rendre: null, sections_en_erreur: ['a_rendre'] } : d
  },
}
