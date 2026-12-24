import { useEffect, useState } from 'react'
import {
  Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import calepinageApi from '../../../api/calepinageApi'
import { formatNumber, formatPercent } from '../../../lib/format'
import { ChartFrame, ChartTooltip } from '../../../ui/charts'
import { CHART_GRID_STYLE, CHART_TOKENS, animationDuration } from '../../../ui/charts/chart-theme.js'
import { useModeExpert } from '../atelier/modeExpert'
import { ecouterResultat } from '../atelier/simulationFraiche'
import AvisLectureEnEchec from '../commun/AvisLectureEnEchec'

/* ACAL737 — L'ÉCRÊTAGE EN CLAIR : énergie par classe de puissance (ACAL736),
   ligne verticale à la borne de l'onduleur, phrase « x % … plafonne à y kW ».
   Lecture seule de `cascade.etapes[etape=ecretage].entree` ; aucune valeur
   recalculée. Simulation périmée ou jamais lancée ⇒ rien ; guidé ⇒ rien.
   « Au-dessus de la borne » est dit en MOTS dans la table (jamais une couleur seule). */

const kwhTexte = (v) => `${formatNumber(v, { decimals: 1 })} kWh`

function etapeEcretage(data) {
  return (data?.cascade?.etapes ?? []).find((e) => e?.etape === 'ecretage') ?? null
}

export function HistogrammeEcretageVue({ etape }) {
  const entree = etape?.entree && typeof etape.entree === 'object' ? etape.entree : null
  if (!entree) {
    return (
      <p className="text-sm" data-testid="acal737-omise">
        Écrêtage non calculé : {etape?.motif_omission || 'aucun motif servi.'}
      </p>
    )
  }
  const dist = entree.distribution
  if (!dist || !Array.isArray(dist.classes)) {
    return (
      <p className="text-sm" data-testid="acal737-sans-distribution">
        {entree.motif_distribution || 'Aucune distribution de puissance servie.'}
      </p>
    )
  }
  const borne = dist.borne_kw
  const lignes = dist.classes.map((c) => ({
    classe: `${formatNumber(c.de_kw)} – ${formatNumber(c.a_kw)} kW`, de: formatNumber(c.de_kw),
    energie: c.energie_kwh,
    position: c.de_kw >= borne ? 'au-dessus de la borne' : '',
  }))
  const surBorne = lignes[dist.classes.findIndex((c) => c.de_kw >= borne)]?.classe
  const dur = animationDuration()
  return (
    <div className="flex flex-col gap-2" data-testid="acal737-histogramme">
      <p className="text-sm" data-testid="acal737-phrase">
        {formatPercent(dist.part_ecretee_pct, { decimals: 1 })} de l'énergie des panneaux est perdue :
        {' '}l'onduleur plafonne à {formatNumber(borne)} kW
      </p>
      <ChartFrame
        label="Énergie des panneaux par classe de puissance"
        columns={[
          { key: 'classe', header: 'Classe de puissance' },
          { key: 'energie', header: 'Énergie', align: 'right', format: kwhTexte },
          { key: 'position', header: 'Position' },
        ]}
        rows={lignes}
        getRowKey={(r) => r.classe}
      >
        <ResponsiveContainer width="100%" height={220}>
        <BarChart data={lignes} margin={{ top: 22, right: 8, bottom: 8, left: 0 }}>
          <CartesianGrid {...CHART_GRID_STYLE} />
          {/* 20/12 : une étiquette sur quatre (borne basse seule, la classe entière est au tableau et à l'infobulle) */}
          <XAxis dataKey="classe" interval={Math.max(0, Math.ceil(lignes.length / 8) - 1)} tickFormatter={(v) => lignes.find((l) => l.classe === v)?.de ?? v} tick={{ fontSize: 12, fill: CHART_TOKENS.axis }} tickLine={false} />
          <YAxis width={72} tick={{ fontSize: 12, fill: CHART_TOKENS.axis }} tickLine={false} axisLine={false} unit=" kWh" />
          <Tooltip content={<ChartTooltip format={kwhTexte} />} />
          <Bar dataKey="energie" name="Énergie" fill={CHART_TOKENS.primary}
            isAnimationActive={dur > 0} animationDuration={dur} />
          {surBorne && <ReferenceLine x={surBorne} position="start" stroke={CHART_TOKENS.warning} strokeDasharray="4 3"
            label={{ value: 'Borne', position: 'top', fontSize: 12, fill: CHART_TOKENS.axis }} />}
        </BarChart>
        </ResponsiveContainer>
      </ChartFrame>
      <p className="text-xs text-muted-foreground">
        La comparaison est approchée : le rendement de conversion n'est pas retiré.
      </p>
    </div>
  )
}

export default function HistogrammeEcretage({ calepinageId }) {
  const [expert] = useModeExpert()
  const [lecture, setLecture] = useState(null)
  const lu = lecture?.id === calepinageId ? lecture.data : null
  const [echec, setEchec] = useState(false) // lot 69 — la lecture en échec se dit, le bloc ne disparaît pas
  const [essai, setEssai] = useState(0)
  // N12 — la dernière lecture PUBLIÉE prime (enregistrement, fin de simulation, autre écran), sans seconde requête.
  const [publie, setPublie] = useState(null)
  useEffect(() => ecouterResultat(calepinageId, (d) => setPublie({ id: calepinageId, data: d })), [calepinageId])
  const data = publie?.id === calepinageId ? publie.data : lu
  useEffect(() => {
    if (!calepinageId || !expert) return undefined
    let actif = true
    Promise.resolve()
      .then(() => calepinageApi.calepinages.resultat(calepinageId))
      .then((res) => { if (actif) { setEchec(false); setLecture({ id: calepinageId, data: res?.data ?? null }) } })
      .catch(() => { if (actif) setEchec(true) })
    return () => { actif = false }
  }, [calepinageId, expert, essai])
  const etape = etapeEcretage(data)
  const visible = !!etape && data?.simule === true && data?.simulation_perimee !== true
  if (!expert || (!visible && !(echec && !data))) return null
  return (
    <section className="flex flex-col gap-2 border-t border-border/60 pt-3" data-testid="acal737-carte">
      <h3 className="text-sm font-semibold">Écrêtage de l'onduleur</h3>
      {echec && (
        <AvisLectureEnEchec perimee={visible} message="L’écrêtage n’a pas pu être lu."
          onReessayer={() => { setEchec(false); setEssai((n) => n + 1) }} testId="acal737-echec" />
      )}
      {visible && <HistogrammeEcretageVue etape={etape} />}
    </section>
  )
}
