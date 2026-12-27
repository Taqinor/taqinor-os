/* Lot 90 (B69) — le nombre de panneaux du devis lié, à côté de celui de la pose. Rien n'est compté ici : un brouillon le
   sert par `ecarts-devis/` (l'écart « panneau »), un devis envoyé par `conception.devis_envoye.ecart_devis`. Sans valeur
   servie, `null` : l'en-tête n'affirme rien. */
import { useEffect, useState } from 'react'
import calepinageApi from '../../../../api/calepinageApi'
import { ecouterMateriel } from '../../../../api/calepinageMateriel'

const nombre = (v) => (Number.isInteger(v) && v >= 0 ? v : null)

const panneauxDuDevisEnvoye = (resultat, devisId) => {
  const envoye = resultat?.conception?.devis_envoye
  if (!envoye || envoye.devis !== devisId || !Array.isArray(envoye.ecart_devis)) return null
  return nombre(envoye.ecart_devis.find((e) => e?.valeur === 'nb_panneaux')?.devis)
}

/** `contexte` relu (devis resynchronisé, autre devis lié) ou `relecture` (enregistrement) : l'écart est relu. */
export function usePanneauxDuDevis({ calepinageId, contexte, resultat, actif, relecture }) {
  const lie = contexte?.calepinage?.devis_lie ?? null
  const brouillon = actif && calepinageId != null && lie?.id != null && lie.statut === 'brouillon'
  const [lu, setLu] = useState({ devis: null, panneaux: null })
  const [tour, setTour] = useState(0)
  useEffect(() => (brouillon ? ecouterMateriel(calepinageId, () => setTour((n) => n + 1)) : undefined), [brouillon, calepinageId])
  useEffect(() => {
    if (!brouillon) return undefined
    let vivant = true
    Promise.resolve().then(() => calepinageApi.calepinages.ecartsDevis(calepinageId, { suppressErrorToast: true })).then(
      (res) => {
        const ecart = (res?.data?.ecarts ?? []).find((e) => e?.element === 'panneau')
        if (vivant) setLu({ devis: res?.data?.devis?.id ?? null, panneaux: nombre(ecart?.devis?.quantite) })
      },
      () => { if (vivant) setLu({ devis: null, panneaux: null }) },
    )
    return () => { vivant = false }
  }, [brouillon, calepinageId, lie, relecture, tour])
  if (!actif || lie?.id == null) return null
  if (brouillon) return lu.devis === lie.id ? lu.panneaux : null
  return lie.statut === 'envoye' ? panneauxDuDevisEnvoye(resultat, lie.id) : null
}
