/* D107-9 — à QUI s'adresse chaque pièce de l'écran Documents. La table est celle du SERVEUR (`documents/` › `publics`,
   `services/publics_pieces.py`) : ces aides la lisent, l'écran n'en tient aucune copie. Une pièce sans public connu
   n'affiche rien : l'écran n'attribue jamais un destinataire au hasard. */

/** Le public d'une pièce (« Pour le client »…), ou `null` quand le serveur ne l'attribue pas. */
export function publicDeLaPiece(code, publics) {
  return publics?.find((p) => p.codes.includes(code))?.libelle ?? null
}

/** Les groupes à afficher, dans l'ordre servi : ceux qui ont au moins une des pièces `codes`, puis le reste sans titre. */
export function grouperParPublic(codes, publics) {
  const groupes = (publics ?? []).map((p) => ({ cle: p.cle, libelle: p.libelle, codes: p.codes.filter((c) => codes.includes(c)) }))
  const restants = codes.filter((c) => publicDeLaPiece(c, publics) === null)
  return [...groupes, { cle: 'autres', libelle: publics?.length ? 'Autres pièces' : null, codes: restants }]
    .filter((g) => g.codes.length > 0)
}
