// ASTK330 : « À vérifier » avec plus de points que la lecture du jour n'en sert.
import Main, { AUJOURDHUI } from './Main.mjs'

const point = (id, message) => ({
  id, type: 'retour_abime', message, produit: { id: 6, nom: 'Coffret AC' }, installation: { id: 1, nom: 'Villa Idrissi' },
  par: { id: 2, nom: 'Omar' }, cree_le: '2026-12-28T07:50:00+01:00',
})
export const SERVIS = [point(1, 'Coffret rendu abîmé.'), point(2, 'Il manque une étiquette sur la palette.')]
export default {
  ...Main,
  planche: 'Main',
  reponse: (chemin) => {
    if (chemin === '/stock/aujourdhui/') return { ...AUJOURDHUI, a_verifier: { total: 4, lignes: SERVIS } }
    if (chemin === '/stock/a-verifier/') return { count: 4, next: null, previous: null, results: [...SERVIS, point(3, 'Un rail est rayé.'), point(4, 'Câble reçu sans bon.')] }
    return undefined
  },
}
