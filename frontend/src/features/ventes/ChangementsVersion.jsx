/* ACAL (lot 90, B4) — ce que la révision a changé dans les lignes du devis, tel que le serveur le SERT avec la version
   créée (`changements` : `{type, designation, avant, apres}`). Rien n'est comparé ici ; une valeur absente n'est pas dite. */
const TYPES = { retiree: 'Retirée', ajoutee: 'Ajoutée', changee: 'Changée' }
const dit = (valeur) => valeur != null && valeur !== ''

export default function ChangementsVersion({ changements }) {
  return (
    <span className="block" data-zone="changements-version">
      <span className="block">
        {changements.length === 1 ? 'Une ligne du devis a changé :' : `${changements.length} lignes du devis ont changé :`}
      </span>
      <span role="list" aria-label="Lignes changées" className="mt-2 block max-h-[50vh] space-y-2 overflow-y-auto">
        {changements.map(({ type, designation, avant, apres }, i) => (
          <span role="listitem" key={i /* lignes sans identifiant servi */} className="block">
            <strong>{TYPES[type] ?? 'Changée'}</strong>{` : ${designation || 'ligne sans désignation'}`}
            {dit(avant) && <span className="block">{`Avant : ${avant}`}</span>}
            {dit(apres) && <span className="block">{`Après : ${apres}`}</span>}
          </span>
        ))}
      </span>
    </span>
  )
}
