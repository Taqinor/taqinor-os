import { formatNumber, formatPercent } from '../../../lib/format'
import { Stat } from '../../../ui'
import { useModeExpert } from '../atelier/modeExpert'
import TuileCouverture from './TuileCouverture'
import { estIncomplet } from './BandeauProvenanceProduction.helpers'
import Pourquoi from '../commun/Pourquoi'
import {
  kwh, motifsDesQuantilesAbsents, nonCalculee, nonPublie, pourcentagePerf,
} from './ResultatHeros.helpers'
import MentionPoseEnregistree from './MentionPoseEnregistree'

/* ACAL443 — LA HIÉRARCHIE DU RÉSULTAT : un chiffre héros (P50 annuel), trois
   secondaires, le détail statistique replié. Aucun calcul : chaque valeur est
   celle de `production.total` servie (la puissance : `pose.kwc`) ; `null` s'écrit « non calculée », jamais 0.
   Sans simulation (jamais lancée ou périmée), AUCUNE tuile : un seul état. */

export default function ResultatHeros({ total, simule, motif, avertissements, plages = null, autoconsommation = null, perime = false, resultat = null }) {
  const [expert] = useModeExpert()
  // Lot 50 (rejeu 17) — un calcul EXISTE mais il est périmé : la bannière « simulation périmée » (PanneauProduction) le dit seule ;
  // « Production non calculée » serait faux et redirait la phrase.
  if (!simule && perime) return null
  if (!simule) {
    return (
      <div data-testid="acal443-non-calcule" className="rounded-md border border-border/60 p-4">
        <p className="text-sm font-medium">Production non calculée</p>
        <p className="text-sm text-muted-foreground">
          {avertissements?.[0] || motif || 'Aucune valeur de production n\'a encore été calculée.'}
        </p>
      </div>
    )
  }
  const incomplet = estIncomplet(total)
  const publie = (v, m) => (incomplet ? nonPublie(m) : kwh(v))
  // ACAL1741 — le « ? » d'un quantile non publié dit la raison SERVIE ; sans raison, la phrase du registre.
  const raison = (v, m) => ((incomplet || v == null) && typeof m === 'string' && m.trim()
    ? `Cette valeur n’est pas publiée : ${m}` : null)
  // ACAL873 — le « ? » de chaque tuile : phrase du registre, valeurs servies.
  // Clés LITTÉRALES : la garde du registre (explications.garde.test.js) les lit.
  const servi = { production: { total } }
  // La puissance INSTALLÉE est celle de la pose (`pose.kwc`, comme partout ailleurs) : `total.kwc` ne compte que les
  // panneaux raccordés. Le « ? » du registre lit `pose.kwc` sur le résultat entier, comme la tuile.
  const kwcPose = resultat?.pose?.kwc
  // UN-CHIFFRE-RESULTATS (rejeu 5, R5-8) — le productible servi porte sur `total.kwc` (les seuls panneaux raccordés) :
  // à côté d'une « Puissance installée » différente, la tuile dit sa base.
  const base = [total?.kwc, kwcPose].map((x) => (typeof x === 'number' ? formatNumber(x, { decimals: 2 }) : null))
  return (
    <div className="flex flex-col gap-3" data-testid="cal236-total">
      <MentionPoseEnregistree />
      <Stat
        tone="impact"
        label={<>Production annuelle (P50)<Pourquoi cle="production.p50_kwh" valeurs={{ ...servi, pose: resultat?.pose }} /></>}
        value={kwh(total?.p50_kwh)}
        hint={incomplet && total?.mention ? total.mention : undefined}
        data-testid="acal443-heros"
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label={<>Puissance installée<Pourquoi cle="production.kwc" valeurs={resultat} /></>}
          value={nonCalculee(kwcPose, (x) => `${formatNumber(x, { decimals: 2 })} kWc`)} />
        <Stat label={<>Productible<Pourquoi cle="production.productible" valeurs={servi} /></>}
          // UN-CHIFFRE-PANNEAUX — sans décimale, comme Résultats (maquette v2).
          value={nonCalculee(total?.specific_yield_kwh_kwc, (x) => `${formatNumber(x, { decimals: 0 })} kWh/kWc`)}
          hint={typeof total?.specific_yield_kwh_kwc === 'number' && base[0] && base[1] && base[0] !== base[1]
            ? 'Sur les seuls panneaux raccordés' : undefined} />
        <Stat label={<>Pertes totales<Pourquoi cle="production.pertes_totales" valeurs={servi} /></>}
          value={nonCalculee(total?.total_loss_pct,
          (x) => formatPercent(x, { decimals: 1 }))}
        hint={(incomplet && total?.mention_pertes) || (expert && plages?.total) ? (
          <>
            {/* Lot 66 — le total des pertes dit lui-même qu'il est partiel (mention servie, même compte que le P50). */}
            {incomplet && total?.mention_pertes && <span className="block" data-testid="lot66-pertes-partielles">{total.mention_pertes}</span>}
            {expert && plages?.total && (
              <span data-testid="acal703-total-plage">
                {plages.total.statut === 'dans_la_plage'
                  ? 'Dans la plage habituelle' : 'Hors de la plage habituelle'}
              </span>
            )}
          </>
        ) : undefined} />
      </div>
      {expert && <TuileCouverture autoconsommation={autoconsommation} resultat={resultat} />}
      <details data-testid="acal443-details">
        <summary className="cursor-pointer text-sm text-muted-foreground">
          Détails statistiques
        </summary>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label={<>P75 (annuel)<Pourquoi cle="production.p75_kwh" valeurs={servi}
            motif={raison(total?.p75_kwh, total?.p75_kwh_motif)} /></>}
            value={publie(total?.p75_kwh, total?.p75_kwh_motif)} />
          <Stat label={<>P90 (annuel)<Pourquoi cle="production.p90_kwh" valeurs={servi}
            motif={raison(total?.p90_kwh, total?.p90_kwh_motif)} /></>}
            value={publie(total?.p90_kwh, total?.p90_kwh_motif)} />
          <Stat label={<>P95 (annuel)<Pourquoi cle="production.p95_kwh" valeurs={servi}
            motif={raison(total?.p95_kwh, total?.p95_kwh_motif)} /></>}
            value={publie(total?.p95_kwh, total?.p95_kwh_motif)} />
          <Stat
            label={<>Variabilité annuelle (σ)<Pourquoi cle="production.variabilite" /></>}
            value={nonCalculee(total?.annual_variability,
              (x) => formatPercent(x * 100, { decimals: 1 }))}
          />
          <Stat
            label={<>Ratio de performance (PR)<Pourquoi cle="production.performance_ratio" /></>}
            value={incomplet ? nonPublie(total?.performance_ratio_motif)
              : pourcentagePerf(total?.performance_ratio)}
          />
        </div>
        {/* R58 obs. 6 — hors résultat incomplet, un quantile absent dit le motif servi (une seule fois par motif). */}
        {!incomplet && motifsDesQuantilesAbsents(total).map(({ noms, motif }) => (
          <p key={motif} data-testid="r58-motif-quantiles" className="mt-2 text-sm text-muted-foreground">
            {noms.join(', ')} {noms.length > 1 ? 'non calculés' : 'non calculé'} : {motif}
          </p>
        ))}
      </details>
    </div>
  )
}
