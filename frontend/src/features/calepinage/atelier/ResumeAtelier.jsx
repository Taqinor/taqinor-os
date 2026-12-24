import { useEffect, useState } from 'react'
import { usePoseModifiee, useSimulationEtDuree } from './simulationFraiche' // T4-X2-006 — relue aussi tant que la simulation tourne
import { formatNumber } from '../../../lib/format'
import { totalPose } from '../surfacePose' // R5B-N2 — le total du site, celui de la barre
import { useGardeReleve } from '../gardeReleve' // lot 53 — LA garde du relevé de l'atelier

/* ACAL401 — résumé vivant de l'atelier, passé en `children` de la barre d'enregistrement :
   panneaux · kWc relus sur le document SÉRIALISÉ (`result.panels`, `result.kwc` —
   contrat roof_layout_v2) toutes les secondes, donc moins de 2 s après un geste. Lot 53 — seulement quand la garde du relevé
   le permet (`gardeReleve.js` : ni glissé en cours, ni scène qui n'a pas pu bouger) ; un tic sans document ne relève rien. T4-X8-013 — la PRODUCTION est celle de
   l'étape Résultats : « P50 … (simulation) » quand `GET resultat/` est frais (`simule` vrai ET `simulation_perimee` faux,
   résultat publié par l'étape Résultats compris), sinon « — » (le bandeau de provenance au-dessus dit pourquoi) —
   jamais l'estimation du constructeur (`result.annualKwh`), un second chiffre pour la même pose.
   Chiffre absent ⇒ « — », jamais 0 ni une valeur inventée. Affichage seul : aucune écriture. */
const PERIODE_MS = 1000
const nombre = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/* R5B-N2 (rejeu 26/11) — `result.panels`/`result.kwc` ne comptent que le pan de toit : à côté de la barre (« 49 panneaux ·
   34,79 kWc » : toit + champ au sol + ombrière), le résumé disait « 5 panneaux · 3,55 kWc ». UN compte pour tout le
   calepinage : `surfacePose.js::totalPose`, LE total que lit la barre (`usePoseVivante`) ; sans pose comptée, `result`. */
function lireDocument(lireLayout) {
  try { return lireLayout?.() ?? null } catch { return null }
}
function resultatDe(layout) {
  const total = totalPose(layout)
  if (total?.panneaux > 0) return { panneaux: nombre(total.panneaux), kwc: nombre(total.kwc) }
  const r = layout?.result
  return { panneaux: nombre(r?.panels), kwc: nombre(r?.kwc) }
}

export default function ResumeAtelier({ lireLayout, calepinageId, rechargerLe }) {
  const [vivant, setVivant] = useState(() => resultatDe(lireDocument(lireLayout)))
  const garde = useGardeReleve()

  useEffect(() => {
    const id = window.setInterval(() => {
      if (garde.current && !garde.current.aRelever()) return
      const layout = lireDocument(lireLayout)
      if (layout != null) garde.current?.noterReleve()
      const suivant = resultatDe(layout)
      setVivant((a) => (a.panneaux === suivant.panneaux && a.kwc === suivant.kwc ? a : suivant))
    }, PERIODE_MS)
    return () => window.clearInterval(id)
  }, [lireLayout, garde])

  const { p50, resultat } = useSimulationEtDuree(calepinageId, rechargerLe)
  // P90-7 — UNE puissance : celle que sert `GET resultat/` (`pose`, lue par l'en-tête et la carte) tant qu'elle décrit la
  // pose affichée (même compte ; scène modifiée ⇒ pas de résultat). Le document lit un module par défaut sur un pan sans
  // `moduleId` : 8,61 kWc ici pour 8,58 partout ailleurs.
  const servie = resultat?.pose
  const kwc = servie && servie.total_modules === vivant.panneaux ? nombre(servie.kwc) ?? vivant.kwc : vivant.kwc
  // UN SEUL chiffre par valeur — un autre compte que la pose servie : le kWc est recalculé ici, il se dit « non
  // enregistré » (les mots de l'en-tête, `projet.js`). La lecture ne sert plus de résultat quand la scène diffère : la
  // dernière pose servie du même enregistrement est gardée ; jamais lue, la scène modifiée suffit à le dire.
  const modifiee = usePoseModifiee(calepinageId)
  const [derniere, setDerniere] = useState(null)
  if (servie && (derniere?.pose !== servie || derniere.cle !== rechargerLe)) setDerniere({ pose: servie, cle: rechargerLe })
  const reference = derniere && derniere.cle === rechargerLe ? derniere.pose : null
  const enregistres = nombre(reference?.total_modules)
  // La même mention que l'en-tête (`projet.js::sousTitrePose`) : un autre compte, ou sur une scène modifiée une autre
  // puissance (module changé à compte égal).
  const dit = (v) => (nombre(v) === null ? '' : formatNumber(v, { decimals: 2 }))
  const autreKwc = reference !== null && dit(kwc) !== dit(reference.kwc)
  const nonEnregistre = enregistres === null ? modifiee : vivant.panneaux !== enregistres || (modifiee && autreKwc)
  // `resultat/` pas encore lu ou illisible (ou un kWc qui n'est pas le servi) : « estimation », les mots de l'étape Panneaux.
  const estimation = !nonEnregistre && !modifiee && (reference === null ? !servie : autreKwc)
  let mention = ''
  if (nonEnregistre) mention = ' (non enregistré)'
  else if (estimation) mention = ' (estimation)'

  // P95-11 — un P50 servi à 0 n'est pas une production : dit « non calculée », jamais « P50 0 kWh ».
  let production = '—'
  if (p50 !== null) production = p50 > 0 ? `P50 ${formatNumber(p50, { decimals: 0 })} kWh/an (simulation)` : 'Production non calculée'
  return (
    <p className="text-sm text-muted-foreground" data-testid="cal-resume-atelier">
      <span data-testid="cal-resume-panneaux">
        {vivant.panneaux === null ? '—' : `${formatNumber(vivant.panneaux, { decimals: 0 })} panneaux`}
      </span>
      {' · '}
      <span data-testid="cal-resume-kwc">
        {kwc === null ? '—' : `${formatNumber(kwc, { decimals: 2 })} kWc${mention}`}
      </span>
      {' · '}
      <span data-testid="cal-resume-production">{production}</span>
    </p>
  )
}
