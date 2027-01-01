import { useEffect, useMemo } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { Plus, ShoppingCart, CalendarClock, AlertTriangle } from 'lucide-react'
import { ModuleHero } from '../../ui/module'
import { Button } from '../../ui'
import { fetchDevis, fetchFactures } from '../../features/ventes/store/ventesSlice'
import { formatNumber, formatMAD } from '../../lib/format'
// NTI18N1 — rollout i18n : premier écran Ventes migré (sous-titre du cockpit).
import { useT } from '../../i18n'
import { ChiffresCockpit } from '../../ui/module/ChiffresCockpit'

/* ============================================================================
   ODY16 — Cockpit Ventes : porte d'entrée de l'app (ModuleHero VX15 + actions
   rapides + KPI), premier item de `nav.items` (`/ventes/cockpit`) — la même
   convention que `nav.items[0].to` déjà lue ailleurs comme « cockpit du
   module » (VX9 AppLauncher, VX10 PinnedApps, VX46 préférence d'atterrissage,
   cf. `pages/preferences/prefs.js:resolveLandingPath`).
   ----------------------------------------------------------------------------
   Aucune écriture, aucun appel réseau dupliqué : compteurs dérivés des
   slices REDUX déjà chargées par DevisList/FactureList (même patron que
   Dashboard.jsx). Statuts DOCUMENT uniquement (brouillon/envoyé/accepté —
   règle #4) : AUCUNE clé du funnel STAGES.py (règle #2) n'est lue ici — les
   deux couches ne se mélangent jamais. La Facturation reste une SECTION de
   Ventes tant qu'ODX18 n'a pas livré `features/facturation/` (cf. le
   `navGroup: 'facturation'` posé sur les items concernés du module.config).
   ========================================================================== */
export default function VentesCockpit() {
  const t = useT()
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { devis, factures } = useSelector((s) => s.ventes)

  // VX55 — annule les requêtes en vol au démontage (même patron que DevisList/FactureList).
  useEffect(() => {
    const td = dispatch(fetchDevis())
    const tf = dispatch(fetchFactures())
    return () => { td?.abort?.(); tf?.abort?.() }
  }, [dispatch])

  const stats = useMemo(() => {
    const devisEnCours = (devis ?? []).filter(
      (d) => d.statut === 'brouillon' || d.statut === 'envoye',
    ).length
    const devisAcceptes = (devis ?? []).filter((d) => d.statut === 'accepte').length
    const impayees = (factures ?? []).filter(
      (f) => f.statut !== 'annulee' && f.statut !== 'brouillon' && Number(f.montant_du ?? 0) > 0,
    )
    const totalDu = impayees.reduce((sum, f) => sum + Number(f.montant_du ?? 0), 0)
    return [
      { label: 'Devis en cours', value: formatNumber(devisEnCours), to: '/ventes/devis' },
      { label: 'Devis acceptés', value: formatNumber(devisAcceptes), to: '/ventes/devis' },
      {
        label: 'Factures impayées',
        value: `${formatNumber(impayees.length)} · ${formatMAD(totalDu, { decimals: 0 })}`,
        to: '/ventes/factures',
      },
    ]
  }, [devis, factures])

  return (
    <div className="page">
      <ModuleHero
        title="Ventes"
        subtitle={t('ventes.cockpit.subtitle', null, 'Devis, bons de commande, facturation et relances')}
        accent="var(--module-accent-brass)"
        actions={(
          <>
            <Button onClick={() => navigate('/ventes/devis/nouveau')}>
              <Plus /> Nouveau devis
            </Button>
            <Button variant="outline" onClick={() => navigate('/ventes/devis/action-requise')}>
              <AlertTriangle /> Action requise
            </Button>
            <Button variant="outline" onClick={() => navigate('/ventes/bons-commande')}>
              <ShoppingCart /> Bons de commande
            </Button>
            <Button variant="outline" onClick={() => navigate('/ventes/relances')}>
              <CalendarClock /> Relances
            </Button>
          </>
        )}
        kpiSlot={<ChiffresCockpit stats={stats} onOpen={navigate} colonnes="grid-cols-1" testId="ventes-cockpit-stats" />}
      />
    </div>
  )
}
