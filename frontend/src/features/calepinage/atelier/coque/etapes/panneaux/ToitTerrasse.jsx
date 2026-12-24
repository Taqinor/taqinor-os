import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useModeExpert } from '../../../modeExpert'
import { PARAM_ONGLET } from '../../../onglets'
import useTablette from '../../useTablette'
import { formatNumber } from '../../../../../../lib/format'

/* Toit en Guidé : la marge de rive (tous les toits) et, en terrasse, les valeurs que la pose APPLIQUE, lues et jamais recalculées.
   Inclinaison : le document de l'outil. Pas entre rangées et reculs : publiés par l'outil
   (`#rp9-row-pitch[data-pas-m]`, `.rp9-setbacks[data-recul-*]`). Une valeur absente n'est pas écrite. */

const nombre = (brut) => {
  const n = brut == null || brut === '' ? NaN : Number(brut)
  return Number.isFinite(n) ? n : null
}
const fr = (n) => formatNumber(n, { maxDecimals: 2 })

/* GUIDE-RIVE — la marge que la pose applique, dite avec les mots de l'Avancé ; l'acrotère n'existe que sur toit plat. */
function phraseMarge(plat) {
  const d = document.querySelector('.rp9-setbacks')?.dataset
  if (!d) return null
  const [lateral, extremite, acrotere] = [d.reculLateralM, d.reculExtremiteM, d.reculAcrotereM].map(nombre)
  if (lateral === null || extremite === null || acrotere === null) return null
  if (d.margeRetiree === 'oui') return 'Pleine rive : les panneaux vont jusqu’au bord du toit.'
  return `Marge gardée : côtés ${fr(lateral)} m · bouts ${fr(extremite)} m${plat ? ` · acrotère ${fr(acrotere)} m` : ''}`
}

export default function ToitTerrasse({ documentOutil }) {
  const [, basculerExpert] = useModeExpert()
  const [, setParametres] = useSearchParams()
  const tablette = useTablette()
  const [ouvert, setOuvert] = useState(false)
  const zone = documentOutil?.zones?.find((z) => z?.id === documentOutil.activeAreaId)
  const pose = zone?.geometry
  if (!pose || !(pose.count > 0)) return null
  const plat = zone.roofType === 'flat' && !pose.flush
  const marge = phraseMarge(zone.roofType === 'flat')
  if (!plat) return marge && <section className="cal-pan-section"><p className="cal-pan-note">{marge}</p></section>
  const inclinaison = nombre(pose.tiltDeg)
  const pas = nombre(document.getElementById('rp9-row-pitch')?.dataset.pasM)

  const modifier = () => {
    basculerExpert(true)
    // Les réglages n'apparaissent qu'au rendu suivant.
    window.requestAnimationFrame(() => document.getElementById('rp9-flat-only')?.scrollIntoView?.({ block: 'start' }))
  }
  const voirLestage = () => {
    basculerExpert(true)
    setParametres((p) => {
      const suivants = new URLSearchParams(p)
      suivants.set(PARAM_ONGLET, 'masse-lestage')
      return suivants
    })
  }

  const actions = (
    <div className="cal-pan-alerte-actions">
      <button type="button" className="underline text-sm" onClick={modifier}>Modifier</button>
      <button type="button" className="underline text-sm" onClick={voirLestage}>Masse et lestage</button>
    </div>
  )

  return (
    <section className="cal-pan-section" data-testid="cal-panneaux-toit-terrasse">
      <h2 className="cal-pan-titre">Toit terrasse</h2>
      {inclinaison !== null && <p className="cal-pan-note">{`Inclinaison des panneaux : ${fr(inclinaison)}°`}</p>}
      {pas > 0 && <p className="cal-pan-note">{`Espacement entre rangées : ${fr(pas)} m`}</p>}
      {marge && <p className="cal-pan-note">{marge}</p>}
      {/* P89-9 — sur tablette, les deux gestes sont derrière un « Plus » nommé ; montés ouvert seulement. */}
      {!tablette ? actions : (
        <details open={ouvert}>
          <summary className="cal-pan-titre" onClick={(e) => { e.preventDefault(); setOuvert((o) => !o) }}>Plus : réglages du toit</summary>
          {ouvert && actions}
        </details>
      )}
    </section>
  )
}
