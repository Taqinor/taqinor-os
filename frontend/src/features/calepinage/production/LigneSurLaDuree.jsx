import { Link, useParams } from 'react-router-dom'
import { formatNumber } from '../../../lib/format'
import useExpertParUrl from './useExpertParUrl'
import { lienManque } from './lienManque'
import { estIncomplet } from './BandeauProvenanceProduction.helpers'
import { kwh, nonCalculee, nonPublie } from './ResultatHeros.helpers'
import { libelleAnneeBasse, cibleDuMotifDuree, phraseDuMotifDuree } from './LigneSurLaDuree.helpers'
import MentionPoseEnregistree from './MentionPoseEnregistree'

/* ACAL710 — LA PRODUCTION SUR LA DURÉE : année basse (P90), dernière année de
   la projection et garantie du fabricant, puis le tableau « Sur N ans » replié.
   Tout est SERVI (`production.projection`, `duree_de_vie`, `total.p90_kwh`) :
   aucun calcul de production ni de garantie, aucun verdict « garantie tenue ».
   N vient de la dernière ligne de la projection (jamais 25 en dur) ; la
   garantie ne se lit qu'aux années 10 et 25, là où le fabricant la publie. */

const GARANTIE_PAR_ANNEE = { 10: 'pct_a_10_ans', 25: 'pct_a_25_ans' }

/* Un seul chiffre par valeur : la garantie est dite telle que servie (84,9 reste 84,9, comme le PDF), et le « % »
   reste collé à son chiffre (espace insécable). */
const pourcent = (pct) => `${formatNumber(pct, { maxDecimals: 4 })}\u00a0%`

const garantieDe = (annee, garantie) => {
  const pct = garantie?.[GARANTIE_PAR_ANNEE[annee]]
  return typeof pct === 'number' ? pct : null
}

export default function LigneSurLaDuree({ production, incertitude = null, calepinageId = null }) {
  const expert = useExpertParUrl() // le choix du rail OU `?mode=expert` (ACAL750) : le même écran par les deux chemins
  // UN-CHIFFRE-RESULTATS — la prop prime : depuis `/ventes/devis/:id/design`, l'`id` de la route est celui du devis.
  const { id: idRoute } = useParams()
  const id = calepinageId ?? idRoute
  if (!expert) return null
  const total = production?.total
  const duree = production?.duree_de_vie
  const projection = Array.isArray(production?.projection) ? production.projection : []
  const omis = Boolean(duree?.motif_omission) || projection.length < 2
  const derniere = projection[projection.length - 1]
  const cibleMotif = cibleDuMotifDuree(duree?.motif_omission)
  const garantieFinale = garantieDe(derniere?.annee, duree?.garantie)
  // R58 obs. 6 — un P90 absent d'un résultat complet dit son motif servi, à la suite de « non calculée ».
  const sansP90 = total?.p90_kwh === null || total?.p90_kwh === undefined
  const basse = estIncomplet(total) ? nonPublie(total?.p90_kwh_motif)
    : sansP90 && total?.p90_kwh_motif ? `non calculée — ${total.p90_kwh_motif}` : kwh(total?.p90_kwh)
  return (
    <div data-testid="acal710-ligne" className="flex flex-col gap-2 text-sm">
      <MentionPoseEnregistree />
      <p>
        <span data-testid="acal710-basse">
          {libelleAnneeBasse(incertitude)} : {basse}
        </span>
        {!omis && (
          <span data-testid="acal710-derniere">
            {' · '}Dans {derniere.annee} ans : {kwh(derniere.p50_kwh)}
            {garantieFinale !== null && ` (garantie fabricant : ${pourcent(garantieFinale)})`}
          </span>
        )}
      </p>
      {omis ? (
        <p data-testid="acal710-motif" className="text-muted-foreground">
          {phraseDuMotifDuree(duree?.motif_omission, duree?.horizon_annees) || 'Aucune projection sur la durée n\'a été servie.'}
          {cibleMotif && id && (
            <>{' '}<Link to={lienManque(id, cibleMotif.cible)} className="text-primary-text underline cal-cible-tactile">{cibleMotif.libelle}</Link></>
          )}
        </p>
      ) : (
        <details data-testid="acal710-tableau">
          <summary className="cursor-pointer text-muted-foreground">Sur {derniere.annee} ans</summary>
          <table className="mt-2 w-full text-left">
            <thead><tr><th>Année</th><th>Production (P50)</th><th>Facteur</th><th>Garantie</th></tr></thead>
            <tbody>
              {projection.map((ligne) => {
                const pct = garantieDe(ligne.annee, duree?.garantie)
                return (
                  <tr key={ligne.annee} data-testid={`acal710-annee-${ligne.annee}`}>
                    <td>{ligne.annee}</td>
                    <td>{kwh(ligne.p50_kwh)}</td>
                    <td>{nonCalculee(ligne.facteur, (x) => formatNumber(x, { decimals: 4 }))}</td>
                    <td>{pct === null ? '' : pourcent(pct)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </details>
      )}
    </div>
  )
}
