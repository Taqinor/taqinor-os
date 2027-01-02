// L5 lot 7 — encaissé cumulé : deux séries distinguées par le trait (même kit de
// thème que les graphiques de « Reporting »), et toujours « Voir en tableau ».
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartTooltip } from '../../../ui/charts'
import {
  CHART_COMPARISON_STYLE, CHART_GRID_STYLE, CHART_TOKENS, animationDuration, categoricalColor,
} from '../../../ui/charts/chart-theme'
import VoirEnTableau from '../socle/VoirEnTableau'
import { Bloc } from './Etats'
import { intervalle, mad, nomPeriode } from './format'
import { serieEncaisse } from './serie'

const QUE = {
  mois: 'que le mois précédent', trimestre: 'que le trimestre précédent',
  annee: "que l'année précédente", autre: 'que sur la période précédente',
}
// Le titre nomme la période réellement comparée (bornes du serveur).
function titreDe({ periode, comparaison }, comparer) {
  if (!comparaison || comparer === 'aucun') return 'Combien a-t-on encaissé jour après jour ?'
  return `Encaisse-t-on plus vite ${comparer === 'an' ? "qu'un an plus tôt" : QUE[nomPeriode(periode)]} ?`
}
const compact = new Intl.NumberFormat('fr-FR', { notation: 'compact' })
const montant = (v) => (v == null ? '' : mad(v))
const axe = { fontSize: 12, fill: CHART_TOKENS.axis }

function Legende({ couleur, pointille, children }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className={`inline-block w-4 border-t-2 ${pointille ? 'border-dashed' : ''}`}
        style={{ borderColor: couleur }} />
      {children}
    </span>
  )
}

function Trace({ data, libelles }) {
  const anime = animationDuration() > 0
  return (
    <>
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <Legende couleur={categoricalColor(0)}>{libelles.periode}</Legende>
        {libelles.avant && <Legende couleur={CHART_TOKENS.muted} pointille>{libelles.avant}</Legende>}
      </div>
      <div role="img" aria-label="Encaissé cumulé jour après jour">
        <ResponsiveContainer width="100%" height={180}>
          <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid {...CHART_GRID_STYLE} />
            <XAxis dataKey="jour" tick={axe} tickLine={false} axisLine={false} />
            <YAxis width={48} tick={axe} tickLine={false} axisLine={false} tickFormatter={(v) => compact.format(v)} />
            <Tooltip content={<ChartTooltip format={montant} />} />
            <Line type="stepAfter" dataKey="periode" name={libelles.periode} stroke={categoricalColor(0)}
              strokeWidth={2} dot={false} isAnimationActive={anime} />
            {libelles.avant && (
              <Line type="stepAfter" dataKey="avant" name={libelles.avant} stroke={CHART_TOKENS.muted}
                strokeWidth={2} dot={false} isAnimationActive={anime} {...CHART_COMPARISON_STYLE} />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </>
  )
}

export default function CourbeEncaisse({ donnees, comparer }) {
  const { encaisse_cumule: encaisse, periode, comparaison } = donnees
  const vide = !encaisse.periode?.length && !encaisse.avant?.length
  const data = vide ? [] : serieEncaisse({ encaisse, periode, comparaison, aujourdhui: donnees.aujourdhui })
  const libelles = { periode: intervalle(periode), avant: comparaison ? intervalle(comparaison) : null }
  const colonnes = [
    { key: 'jour', header: 'Jour' },
    { key: 'periode', header: libelles.periode, align: 'right', cell: (r) => montant(r.periode) },
    ...(comparaison ? [{ key: 'avant', header: libelles.avant, align: 'right', cell: (r) => montant(r.avant) }] : []),
  ]
  let corps
  if (vide) corps = <p className="text-sm text-muted-foreground">Aucun encaissement sur la période.</p>
  else if (data.length === 1) corps = <p className="num text-2xl font-semibold">{montant(data[0].periode)}</p>
  else {
    corps = (
      <VoirEnTableau titre="Encaissé cumulé" columns={colonnes} rows={data}>
        <Trace data={data} libelles={libelles} />
      </VoirEnTableau>
    )
  }
  return (
    <Bloc titre={titreDe(donnees, comparer)}>
      <p className="text-xs text-muted-foreground">Encaissé cumulé, TTC, jour après jour</p>
      {corps}
    </Bloc>
  )
}
