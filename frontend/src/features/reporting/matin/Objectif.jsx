// L5 lot 7 (D9) — l'objectif du mois, tel que le CRM le mesure (TTC). Pas de
// commission, pas de projection.
import { Progress } from '../../../ui'
import { formatPercent, toNumber } from '../../../lib/format'
import VoirEnTableau from '../socle/VoirEnTableau'
import { Bloc } from './Etats'
import { deMois, intervalle, mad, moisDe } from './format'

function Montant({ titre, valeur, base }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{`${titre}, ${base}`}</div>
      <div className="num whitespace-nowrap text-2xl font-semibold">{mad(valeur)}</div>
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
  const { cible, realise, reste, pct, base } = objectif
  const depasse = toNumber(reste) < 0
  const lignes = [
    { nom: 'Réalisé', valeur: realise }, { nom: 'Cible', valeur: cible },
    { nom: depasse ? 'Au-delà de la cible' : 'Reste', valeur: depasse ? -toNumber(reste) : reste },
  ]
  return (
    <Bloc titre={titre} className={className}>
      <p className="text-xs text-muted-foreground">
        {`CA signé ${base}, ${intervalle(objectif)}. L'objectif vient du CRM : la cible se saisit en ${base}. Le réalisé compte les devis signés des leads dont la personne est responsable ; un devis sans lead n'y entre pas.`}
      </p>
      <VoirEnTableau titre="Objectif" rows={lignes} columns={[
        { key: 'nom', header: '' },
        { key: 'valeur', header: `Montant ${base}`, align: 'right', cell: (r) => mad(r.valeur) },
      ]}>
        <div className="flex flex-wrap gap-x-8 gap-y-2">
          {lignes.map((l) => <Montant key={l.nom} titre={l.nom} valeur={l.valeur} base={base} />)}
        </div>
        <Progress value={toNumber(pct) || 0} className="mt-3 h-5 rounded-sm" aria-label="Objectif atteint"
          aria-valuetext={`${formatPercent(pct)} de la cible`} />
        <p className="mt-1 text-center text-xs text-muted-foreground">{`${formatPercent(pct)} de la cible`}</p>
      </VoirEnTableau>
    </Bloc>
  )
}
