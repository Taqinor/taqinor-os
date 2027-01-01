import api from '../../api/axios'

/* TR-15 — « Mot de passe oublié » (routes publiques). Chaque écran dit
   lui-même le refus : pas de second message par-dessus. */
const LOCAL = { suppressErrorToast: true }

export default {
  // {detail, accepte, renvoyer_dans_s} — même réponse que le compte existe ou non.
  demander: (identifiant) =>
    api.post('/auth/mot-de-passe-oublie/', { identifiant }, LOCAL),
  // {etat: 'valide'|'expire'|'utilise'|'inconnu', identifiant}
  etat: (jeton) => api.post('/auth/mot-de-passe-oublie/lien/', { jeton }, LOCAL),
  choisir: (jeton, motDePasse) => api.post(
    '/auth/mot-de-passe-oublie/choisir/', { jeton, mot_de_passe: motDePasse }, LOCAL),
}
