import fieldLabels, { LIBELLES_SECTIONS } from './fieldLabels'
import { sectionDuChamp } from './missingFields'
import { jumpToField } from './jumpToField'

/* L5F-238 — tous les champs refusés, nommés en entier ; un clic met le curseur dans le champ.
   Props : `errors` ({ champ: message }), `type` (type d'installation), `rootRef` (la fiche).
   Une erreur qui ne nomme aucun champ de la fiche n'est pas listée ici. */
export default function BandeauChampsFaux({ errors = {}, type, rootRef }) {
  const champs = Object.keys(errors).filter((c) => errors[c] && fieldLabels[c])
  if (!champs.length) return null
  return (
    <div role="alert" className="lw-banner lw-banner--warning lw-faux">
      <p className="lw-faux-titre">{`${champs.length} ${champs.length > 1 ? 'champs' : 'champ'} à corriger`}</p>
      <ul className="lw-faux-liste">
        {champs.map((c) => {
          const { label, inputId } = fieldLabels[c]
          const section = sectionDuChamp(c, type)
          return (
            <li key={c}>
              <button
                type="button" className="lw-faux-champ"
                onClick={() => jumpToField({ section, field: inputId, root: rootRef?.current })}
              >
                {LIBELLES_SECTIONS[section] ? `Section « ${LIBELLES_SECTIONS[section]} » — ` : ''}
                {`« ${label} » : ${[].concat(errors[c]).join(' ')}`}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
