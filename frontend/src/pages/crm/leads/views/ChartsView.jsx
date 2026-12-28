import { useContext, useMemo } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { BarChart3 } from 'lucide-react'
import {
  groupLeadsByStage,
  STAGE_COLORS,
  formatMAD,
  funnelRank,
  NEW_STAGE,
  COLD_STAGE,
} from '../../../../features/crm/stages'
import useCanaux from '../../../../features/crm/useCanaux'
import CrmInsightsPanel from '../CrmInsightsPanel'
import { useIsMobile } from '../../../../ui/ResponsiveDialog'
import {
  Card, CardHeader, CardTitle, CardDescription, CardContent,
} from '../../../../ui'
import EtatVideVueLeads from './EtatVideVueLeads'
import { NombresExacts } from '../nombresExacts'
import AvisListeIncomplete from './AvisListeIncomplete'

// VX26 — navy/or dérivés des tokens de marque unifiés (VX1, tokens.css)
// plutôt que du hex local recharts.
const NAVY = 'var(--cat-navy)'
const GOLD = 'var(--cat-gold)'
// LB32 — dédup : hook CANONIQUE `useIsMobile` (ui/ResponsiveDialog, déjà
// adopté par LeadsPage.jsx/LeadWorkspace) au lieu d'une copie locale
// verbatim (identique à celles de FilterBar.jsx/ListView.jsx). Même
// breakpoint qu'avant (768px, passé en paramètre) — comportement inchangé.
const MOBILE_QUERY = '(max-width: 768px)'

const tooltipFormatter = (value) => [`${value}`, 'Leads']
const pctFormatter = (value) => [`${value} %`, 'Conversion']

export default function ChartsView({
  leads, totalLeads = null, onClearFilters,
}) {
  const isMobile = useIsMobile(MOBILE_QUERY)
  const exact = useContext(NombresExacts)
  // Libellés de canaux depuis le référentiel géré (Paramètres → CRM) + statiques.
  const { labels: canalLabels } = useCanaux()

  // Les 6 étapes canoniques, toujours dans l'ordre de l'entonnoir (même vides).
  const stageData = useMemo(() => groupLeadsByStage(leads ?? []), [leads])
  const totalDevis = useMemo(
    () => stageData.reduce((s, col) => s + col.totalDevis, 0),
    [stageData],
  )

  // Taux de conversion par étape (entonnoir) : part des leads ayant ATTEINT
  // l'étape, rapportée au total. Froid n'est pas la suite de Signé
  // (`funnelRank` le classe sous toute étape) : un lead froid ne compte que
  // comme entré (première étape) et dans la part Froid.
  const conversionData = useMemo(() => {
    const tous = leads ?? []
    const total = tous.length
    return stageData.map((col) => {
      let atteints = col.count
      if (col.key === NEW_STAGE) atteints = total
      else if (col.key !== COLD_STAGE) {
        atteints = tous.filter((l) => funnelRank(l.stage) >= funnelRank(col.key)).length
      }
      const rate = total ? Math.round((atteints / total) * 100) : 0
      return { key: col.key, label: col.label, rate }
    })
  }, [stageData, leads])

  // Comptes par responsable, « Non assigné » pour les leads sans owner_nom.
  const ownerData = useMemo(() => {
    const counts = new Map()
    for (const l of leads ?? []) {
      const key = l?.owner_nom || '__none'
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return [...counts.entries()]
      .map(([key, count]) => ({
        label: key === '__none' ? 'Non assigné' : key,
        count,
      }))
      .sort((a, b) => b.count - a.count)
  }, [leads])

  // Comptes par canal, libellés français, canal inconnu/vide → « Non renseigné ».
  const canalData = useMemo(() => {
    const counts = new Map()
    for (const l of leads ?? []) {
      const key = l?.canal && canalLabels[l.canal] ? l.canal : '__inconnu'
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return [...counts.entries()]
      .map(([key, count]) => ({
        label: key === '__inconnu' ? 'Non renseigné' : canalLabels[key],
        count,
      }))
      .sort((a, b) => b.count - a.count)
  }, [leads, canalLabels])

  if (!leads || leads.length === 0) {
    // Distingue « aucun lead du tout » de « aucun résultat pour ces filtres ».
    // VX40 — pictogramme solaire illustré réservé au vrai « aucun lead du
    // tout », jamais au cas « filtres sans résultat » (routine, pas de délice).
    return (
      <EtatVideVueLeads
        totalLeads={totalLeads} onClearFilters={onClearFilters} icon={BarChart3}
        title="Aucune donnée à représenter"
        descriptionAucun="Aucun lead — créez votre premier lead"
        descriptionFiltre="Aucun résultat pour ces filtres" />
    )
  }

  const xAxisProps = isMobile
    ? { interval: 0, angle: -25, textAnchor: 'end', height: 60 }
    : { interval: 0 }
  const chartMargin = isMobile
    ? { top: 8, right: 8, bottom: 24, left: 0 }
    : { top: 8, right: 8, bottom: 4, left: 0 }

  // LB30 — ligne de contexte : sans elle rien ne rappelle que ces 4
  // graphiques lisent les MÊMES `leads` filtrés que le kanban/la liste
  // (aucune classe CSS nouvelle — utilitaires Tailwind déjà en place partout
  // dans ce fichier, index.css reste hors périmètre pour `.ch-*`).
  const leadCount = leads.length

  return (
    <>
    <AvisListeIncomplete sujet="ces graphiques ne portent" />
    {exact && (
      <p className="mb-2 text-xs text-muted-foreground">
        Ces graphiques suivent les filtres actifs ({leadCount} lead{leadCount > 1 ? 's' : ''})
      </p>
    )}
    <div className="ch-grid">
      <Card className="ch-card ch-card-wide">
        <CardHeader>
          <CardTitle>Leads par étape</CardTitle>
          {exact && totalDevis > 0 && (
            <CardDescription>Devis récents : {formatMAD(totalDevis)}</CardDescription>
          )}
        </CardHeader>
        <CardContent className="ch-chartbox">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stageData} margin={chartMargin}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: '#475569' }}
                tickLine={false}
                {...xAxisProps}
              />
              <YAxis
                hide={!exact}
                allowDecimals={false}
                width={32}
                tick={{ fontSize: 12, fill: '#475569' }}
                tickLine={false}
                axisLine={false}
              />
              {exact && (
                <Tooltip
                  formatter={tooltipFormatter}
                  cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }}
                />
              )}
              <Bar dataKey="count" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                {stageData.map((col) => (
                  <Cell key={col.key} fill={STAGE_COLORS[col.key]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card className="ch-card">
        <CardHeader>
          <CardTitle>Leads par canal</CardTitle>
        </CardHeader>
        <CardContent className="ch-chartbox">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={canalData} margin={chartMargin}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: '#475569' }}
                tickLine={false}
                {...xAxisProps}
              />
              <YAxis
                hide={!exact}
                allowDecimals={false}
                width={32}
                tick={{ fontSize: 12, fill: '#475569' }}
                tickLine={false}
                axisLine={false}
              />
              {exact && (
                <Tooltip
                  formatter={tooltipFormatter}
                  cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }}
                />
              )}
              <Bar dataKey="count" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                {canalData.map((row, i) => (
                  <Cell key={row.label} fill={i === 0 ? GOLD : NAVY} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card className="ch-card">
        <CardHeader>
          <CardTitle>Leads par responsable</CardTitle>
        </CardHeader>
        <CardContent className="ch-chartbox">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={ownerData} margin={chartMargin}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: '#475569' }}
                tickLine={false}
                {...xAxisProps}
              />
              <YAxis
                hide={!exact}
                allowDecimals={false}
                width={32}
                tick={{ fontSize: 12, fill: '#475569' }}
                tickLine={false}
                axisLine={false}
              />
              {exact && (
                <Tooltip
                  formatter={tooltipFormatter}
                  cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }}
                />
              )}
              <Bar dataKey="count" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                {ownerData.map((row, i) => (
                  <Cell key={row.label} fill={i === 0 ? GOLD : NAVY} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card className="ch-card">
        <CardHeader>
          <CardTitle>Taux de conversion par étape</CardTitle>
          <CardDescription>Part des leads ayant atteint chaque étape</CardDescription>
        </CardHeader>
        <CardContent className="ch-chartbox">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={conversionData} margin={chartMargin}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: '#475569' }}
                tickLine={false}
                {...xAxisProps}
              />
              <YAxis
                hide={!exact}
                allowDecimals={false}
                width={40}
                domain={[0, 100]}
                unit="%"
                tick={{ fontSize: 12, fill: '#475569' }}
                tickLine={false}
                axisLine={false}
              />
              {exact && (
                <Tooltip
                  formatter={pctFormatter}
                  cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }}
                />
              )}
              <Bar dataKey="rate" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                {conversionData.map((col) => (
                  <Cell key={col.key} fill={STAGE_COLORS[col.key]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
    {/* WR9 — surfaces consultatives : objectifs, ROI par source, SLA. */}
    <CrmInsightsPanel />
    </>
  )
}
