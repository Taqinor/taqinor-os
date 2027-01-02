// À qui un ticket peut être confié : un collaborateur actif de la maison.
// `GET /users/` rend aussi les comptes de portail (client, fournisseur) ; ils
// ne sont jamais techniciens, et le serveur les refuse.
export const techniciensPossibles = (utilisateurs) => (utilisateurs ?? []).filter(
  (u) => u.is_active !== false && (u.portee ?? 'interne') === 'interne')
