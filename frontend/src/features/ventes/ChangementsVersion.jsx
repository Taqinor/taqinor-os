/* ACAL (lot 90, B4) — ce que la révision a changé dans les lignes du devis, tel que le serveur le SERT avec la version créée
   (`revision.lignes_changees`, domain/revision_lignes.py : `{designation, avant, apres, variante}`). `avant` et `apres` sont des QUANTITÉS en
   texte ; `avant` vide : ligne ajoutée ; `apres` vide : ligne retirée ; `variante` : la seule option qui change. Rien n'est comparé ici.
   B37 — et ses avis : ce que la mise à jour n'a pas repris (`non_appliquees` : `{champ, raison}`, seule la phrase `raison` est
   dite, jamais le nom de code `champ`) et la simulation à relancer (`message_simulation`). */
const OPTIONS = { sans: ' (option sans batterie)', avec: ' (option avec batterie)' }
const dit = (valeur) => valeur != null && valeur !== ''
const enFrancais = (quantite) => String(quantite).replace('.', ',')
const etiquette = (avant, apres) => (!dit(avant) ? 'Ajoutée' : !dit(apres) ? 'Retirée' : 'Changée')

export default function ChangementsVersion({ changements, avis = [] }) {
  return (
    <span className="block" data-zone="changements-version">
      {avis.length > 0 && (
        <span className="mb-3 block">
          <strong className="block">À vérifier dans la nouvelle version :</strong>
          <span role="list" aria-label="À vérifier" className="mt-1 block max-h-[30vh] space-y-1 overflow-y-auto">
            {avis.map((phrase) => <span role="listitem" key={phrase} className="block">{phrase}</span>)}
          </span>
        </span>
      )}
      {changements.length > 0 && <Lignes changements={changements} />}
    </span>
  )
}

function Lignes({ changements }) {
  return (
    <span className="block">
      <span className="block">
        {changements.length === 1 ? 'Une ligne du devis a changé :' : `${changements.length} lignes du devis ont changé :`}
      </span>
      <span role="list" aria-label="Lignes changées" className="mt-2 block max-h-[50vh] space-y-2 overflow-y-auto">
        {changements.map(({ designation, avant, apres, variante }, i) => (
          <span role="listitem" key={i /* lignes sans identifiant servi */} className="block">
            <strong>{etiquette(avant, apres)}</strong>{` : ${designation || 'ligne sans désignation'}${OPTIONS[variante] ?? ''}`}
            {dit(avant) && <span className="block">{`Quantité avant : ${enFrancais(avant)}`}</span>}
            {dit(apres) && <span className="block">{`Quantité après : ${enFrancais(apres)}`}</span>}
          </span>
        ))}
      </span>
    </span>
  )
}
