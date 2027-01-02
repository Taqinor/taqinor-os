// L5 lot 7 (D9) — l'objectif du mois, en HT comme la carte « Devis signés ».
// Une cible saisie en TTC ne se compare pas à du HT : on le dit, sans reste ni
// pourcentage, jusqu'à sa ressaisie. Pas de commission, pas de projection.
import { Badge, Progress } from '../../../ui'
import { formatPercent, toNumber } from '../../../lib/format'
import VoirEnTableau from '../socle/VoirEnTableau'
import { Bloc } from './Etats'
import { deMois, intervalle, mad, moisDe } from './format'

function Montant({ titre, valeur, base, aRessaisir }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{`${titre}, ${base}`}</div>
      <div className="num whitespace-nowrap text-2xl font-semibold">{mad(valeur)}</div>
      {aRessaisir && <Badge tone="warning">saisi TTC, à ressaisir</Badge>}
    </div>
  )
}

export default function Objectif({ objectif, personne, periode, className }) {
  const mois = moisDe(objectif?.du || periode.au)
  const titre = personne.moi
    ? `Où en est mon objectif ${deMois(mois)} ?`
    : `Où en est l'objectif ${deMois(mois)} de ${personne.nom} ?`
  if (!objectif) {
    return (
      <Bloc titre={titre} className={className}>
        <p className="text-sm text-muted-foreground">Aucune cible saisie pour ce mois dans le CRM.</p>
      </Bloc>
    )
  }
  const { cible, cible_base: cibleBase, realise, reste, pct, base } = objectif
  const aRessaisir = cibleBase !== base
  const depasse = toNumber(reste) < 0
  const lignes = [
    { nom: 'Réalisé', valeur: realise, base },
    { nom: 'Cible', valeur: cible, base: cibleBase, aRessaisir },
    ...(aRessaisir ? [] : [{
      nom: depasse ? 'Au-delà de la cible' : 'Reste', valeur: depasse ? -toNumber(reste) : reste, base,
    }]),
  ]
  return (
    <Bloc titre={titre} className={className}>
      <p className="text-xs text-muted-foreground">
        {`Devis signés en ${base}, ${intervalle(objectif)} : les mêmes que la carte « Devis signés ». La cible vient du CRM.`}
        {aRessaisir && ` Elle a été saisie en ${cibleBase} : elle ne se compare pas au réalisé tant qu'elle n'est pas ressaisie en ${base}.`}
      </p>
      <VoirEnTableau titre="Objectif" rows={lignes} columns={[
        { key: 'nom', header: '' },
        { key: 'valeur', header: 'Montant', align: 'right', cell: (r) => `${mad(r.valeur)} ${r.base}` },
      ]}>
        <div className="flex flex-wrap gap-x-8 gap-y-2">
          {lignes.map((l) => <Montant key={l.nom} titre={l.nom} valeur={l.valeur} base={l.base} aRessaisir={l.aRessaisir} />)}
        </div>
        {!aRessaisir && (
          <>
            <Progress value={toNumber(pct) || 0} className="mt-3 h-5 rounded-sm" aria-label="Objectif atteint"
              aria-valuetext={`${formatPercent(pct)} de la cible`} />
            <p className="mt-1 text-center text-xs text-muted-foreground">{`${formatPercent(pct)} de la cible`}</p>
          </>
        )}
      </VoirEnTableau>
    </Bloc>
  )
}
