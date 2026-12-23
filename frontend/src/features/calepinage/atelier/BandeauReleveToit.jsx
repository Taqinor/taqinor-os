import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import calepinageApi from '../../../api/calepinageApi'
import { champsDuReleve } from '../releve/corpsReleve'
import { aDesCotesDeToit, ecartReleveToit } from '../releve/releveTelephone'
import { zonesDuDocument } from '../SaisiePente.helpers'
import { PARAM_ONGLET } from './onglets'

/* P89-1 — le relevé de terrain INFORME, il ne corrige jamais le toit en silence : quand ses cotes diffèrent du toit
   enregistré, l'atelier le dit et mène au panneau « Relevé terrain », où « Appliquer la cote au pan » reste un geste
   explicite. `rechargerLe` change à chaque enregistrement du document : la comparaison est refaite. */
export default function BandeauReleveToit({ calepinageId, rechargerLe }) {
  const [ecart, setEcart] = useState(null)
  const [, setParametres] = useSearchParams()

  useEffect(() => {
    if (!calepinageId) return undefined
    let annule = false
    const lire = async () => {
      const { releves, releve_courant_id: courantId } = (await calepinageApi.calepinages.releve(calepinageId))?.data ?? {}
      const courant = (releves ?? []).find((r) => r.id === courantId)
      if (!courant) return null
      const chaines = champsDuReleve(courant).chaines
      if (!aDesCotesDeToit(chaines)) return null // aucune longueur ni largeur relevée : le toit n'est pas relu
      const document = (await calepinageApi.calepinages.layout(calepinageId))?.data?.roof_layout
      return ecartReleveToit({ releveLe: courant.releve_le, chaines, zones: zonesDuDocument(document) })
    }
    lire().then((e) => { if (!annule) setEcart(e) }).catch(() => { if (!annule) setEcart(null) })
    return () => { annule = true }
  }, [calepinageId, rechargerLe])

  if (!ecart) return null
  const voir = () => setParametres((p) => { const n = new URLSearchParams(p); n.set(PARAM_ONGLET, 'releve'); return n })
  return (
    <div className="cal-alerte-entiere mt-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted p-4"
      role="status" data-testid="cal-releve-differe">
      <p className="text-sm text-foreground">{ecart}</p>
      <button type="button" onClick={voir} data-testid="cal-releve-differe-voir"
        className="min-h-[44px] rounded-md border border-border px-4 text-sm text-foreground">
        Voir le relevé
      </button>
    </div>
  )
}
