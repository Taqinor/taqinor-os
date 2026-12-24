/* Champs de la fiche chantier : ouverts au bureau, en lecture seule pour qui n'a
   aucun bouton d'enregistrement (`peut_modifier` servi faux). Le `fieldset`
   désactive d'un coup champs, listes et cases ; `contents` : aucun effet sur la
   mise en page. */
export default function ChampsDeLaFiche({ ouverts, children }) {
  return <fieldset disabled={!ouverts} className="contents">{children}</fieldset>
}
