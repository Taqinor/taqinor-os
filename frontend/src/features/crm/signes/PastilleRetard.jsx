/* L5S-207 — pastille de retard « 7 j » : pâle de 1 à 4 jours ouvrés, forte dès le
   seuil. Le nombre vient du serveur : aucun calcul de date ici. Rien à dire (0,
   absent) : rien n'est écrit. */
// Le seuil s’écrit ici, une fois : la règle des vieux retards le relit.
export const SEUIL_RETARD_FORT = 5

export default function PastilleRetard({ jours }) {
  if (!Number.isInteger(jours) || jours < 1) return null
  const nom = `${jours} ${jours > 1 ? 'jours ouvrés' : 'jour ouvré'} de retard`
  return (
    <span className={jours >= SEUIL_RETARD_FORT ? 'cs-retard cs-retard--fort' : 'cs-retard'} title={nom}>
      <span aria-hidden="true">{jours} j</span>
      <span className="sr-only">{nom}</span>
    </span>
  )
}
