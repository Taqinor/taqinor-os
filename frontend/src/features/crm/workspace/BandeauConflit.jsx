import { Button } from '../../../ui'
import { formatDate } from '../../../lib/format'
import { STAGE_LABELS, CANAL_LABELS, PRIORITE_LABELS, TYPE_INSTALLATION_LABELS } from '../stages'
import { libelleChamp } from './fieldLabels'

// Les codes enregistrés se disent avec leurs mots.
const MOTS = {
  stage: STAGE_LABELS,
  canal: CANAL_LABELS,
  priorite: PRIORITE_LABELS,
  type_installation: TYPE_INSTALLATION_LABELS,
}

const libelleDe = (champ, ete) => (champ === 'stage' ? 'Étape' : libelleChamp(champ, ete))

function enClair(champ, valeur, users) {
  if (valeur == null || valeur === '' || (Array.isArray(valeur) && !valeur.length)) return 'vide'
  if (typeof valeur === 'boolean') return valeur ? 'oui' : 'non'
  if (champ === 'owner') return users.find((u) => String(u.id) === String(valeur))?.username ?? 'un autre responsable'
  if (MOTS[champ]?.[valeur]) return MOTS[champ][valeur]
  if (Array.isArray(valeur)) return valeur.join(', ')
  const texte = String(valeur)
  return /^\d{4}-\d{2}-\d{2}$/.test(texte) ? formatDate(texte) : texte
}

/* L5F-280 — un champ changé ici ET ailleurs : la commerciale tranche, champ par champ.
   Props : `conflits` ([{ champ, valeurServeur, valeurSaisie }], rendu par useLeadDraft),
   `users`, `eteDifferente` (le nom de la facture), `onGarder(champ)`, `onPrendre(champ)`. */
export default function BandeauConflit({ conflits = [], users = [], eteDifferente = false, onGarder, onPrendre }) {
  if (!conflits.length) return null
  return (
    <div role="alert" className="lw-banner lw-banner--warning lw-conflit">
      <p className="lw-conflit-titre">Cette fiche a changé pendant votre saisie.</p>
      {conflits.map(({ champ, valeurServeur, valeurSaisie }) => {
        const libelle = libelleDe(champ, eteDifferente)
        return (
          <div key={champ} role="group" aria-label={libelle} className="lw-conflit-champ">
            <span className="lw-conflit-phrase">
              {`${libelle} : vous avez écrit « ${enClair(champ, valeurSaisie, users)} », la fiche dit maintenant « ${enClair(champ, valeurServeur, users)} ».`}
            </span>
            <span className="lw-banner-actions">
              <Button type="button" size="sm" variant="outline" onClick={() => onGarder(champ)}>Garder la mienne</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => onPrendre(champ)}>Prendre la sienne</Button>
            </span>
          </div>
        )
      })}
    </div>
  )
}
