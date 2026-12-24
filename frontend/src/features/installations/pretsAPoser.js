/* « Prêts à poser » = rien ne manque, daté ou non (règle du 24/12/2026) : les deux listes SERVIES par
   `chantiers/synthese/` (`prets_a_poser`, `prets_a_dater`), chaque chantier une fois. Rend l'ensemble des
   identifiants, ou `null` si la synthèse ne sert pas la liste. */
export function idsPretsAPoser(synthese) {
  if (!Array.isArray(synthese?.prets_a_poser?.chantiers)) return null
  return new Set([...synthese.prets_a_poser.chantiers, ...(synthese.prets_a_dater?.chantiers ?? [])].map((c) => c.installation_id))
}
