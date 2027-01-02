/* La valeur d'un champ telle qu'on la LIT (date en clair, montant avec séparateur et unité,
   « + Ajouter » quand c'est vide), posée sur le champ du navigateur qui reste le seul
   contrôle : il reparaît dès qu'on y entre (CSS 97, groupes ouverts seulement). */
export default function ValeurLue({ texte, children }) {
  return (
    <div className="lw-lu">
      <span className={`lw-lu__texte${texte ? '' : ' lw-lu__texte--vide'}`} aria-hidden="true">
        {texte || '+ Ajouter'}
      </span>
      {children}
    </div>
  )
}
