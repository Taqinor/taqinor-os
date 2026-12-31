// La pastille de retard, « 7 j » : pâle de 1 à 4 jours ouvrés, soutenue dès le seuil.
// `jours` est le nombre servi (`jours_ouvres_retard`) : jamais calculé à l'écran.
// Dans un tableau, sous le seuil, la feuille de style ne laisse que le chiffre.

// Seuil posé par la session « suivi », à valider par le fondateur.
export const SEUIL_RETARD_FORT = 5

export default function PastilleRetard({ jours }) {
  if (!(Number.isInteger(jours) && jours >= 1)) return null
  const phrase = `En retard de ${jours} ${jours > 1 ? 'jours ouvrés' : 'jour ouvré'}`
  return (
    <span className={`sg-jr${jours >= SEUIL_RETARD_FORT ? ' sg-jr-fort' : ''}`} title={phrase}>
      <span className="sr-only">{phrase}</span>
      <span aria-hidden="true">{jours} j</span>
    </span>
  )
}
