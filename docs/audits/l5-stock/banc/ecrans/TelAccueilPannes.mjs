// ASTK330 : accueil du magasinier quand les livraisons et les comptages ne se chargent pas.
import Base from './TelAccueil.mjs'

export default {
  ...Base,
  planche: 'TelAccueil',
  reponse: (chemin) => (chemin !== '/stock/aujourdhui/' ? undefined
    : { ...Base.reponse(chemin), livraisons: null, comptages: null, sections_en_erreur: ['livraisons', 'comptages'] }),
}
