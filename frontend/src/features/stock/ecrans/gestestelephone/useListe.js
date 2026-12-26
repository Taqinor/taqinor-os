import { useCallback, useEffect, useState } from 'react'
import { frenchError } from '../../../../lib/frenchError'
import { adresses } from '../../commun/api'
import useEnvois from '../../commun/useEnvois'
import { VIDE, garderBrouillon, lireBrouillon } from './donnees'

/* La liste qu'on charge : les lignes du serveur, les articles ajoutés à la main, « Prêt » (marque partagée,
   montrée tout de suite) et le brouillon du téléphone. */
export default function useListe({ cle, chantier, attendues }) {
  const { envoyer } = useEnvois()
  const [brouillon, setBrouillon] = useState(() => lireBrouillon(cle))
  const [marques, setMarques] = useState({})
  const [alerte, setAlerte] = useState(null)
  useEffect(() => { garderBrouillon(cle, brouillon) }, [cle, brouillon])

  const changer = (suite) => setBrouillon((b) => ({ ...b, ...suite(b) }))
  const partagee = (id) => Boolean(chantier) && attendues.some((l) => l.id === id)
  const ajouts = brouillon.ajoutes.filter((a) => !attendues.some((l) => l.id === a.id))
  const lignes = [...attendues, ...ajouts].map((l) => ({
    ...l, quantite: brouillon.qtes[l.id] ?? l.quantite ?? 1,
    pret: marques[l.id] ?? Boolean(l.pret), serie: brouillon.series[l.id] ?? '',
    corrigee: brouillon.qtes[l.id] != null,
  }))

  const marquer = async (id, pret) => {
    if (!partagee(id)) {
      changer((b) => ({ ajoutes: b.ajoutes.map((a) => (a.id === id ? { ...a, pret } : a)) }))
      return
    }
    setMarques((m) => ({ ...m, [id]: pret }))
    setAlerte(null)
    try {
      await envoyer({ titre: pret ? 'Article prêt' : 'Article pas encore prêt', url: adresses.preparer, corps: { installation: chantier, produit: id, pret } })
    } catch (e) {
      setMarques((m) => ({ ...m, [id]: !pret }))
      setAlerte(frenchError(e, "La marque « Prêt » n'a pas été gardée."))
    }
  }
  const ajouter = (a) => {
    if (lignes.some((l) => l.id === a.id)) marquer(a.id, true)
    else changer((b) => ({ ajoutes: [...b.ajoutes, { ...a, pret: true }] }))
  }

  return {
    lignes, alerte, marquer, ajouter,
    corriger: (id, n) => changer((b) => ({ qtes: { ...b.qtes, [id]: n } })),
    donnerSerie: (id, serie) => { changer((b) => ({ series: { ...b.series, [id]: serie } })); marquer(id, true) },
    /* Après l'envoi : seuls les articles ajoutés et non chargés restent. */
    vider: useCallback(() => setBrouillon((b) => ({ ...VIDE, ajoutes: b.ajoutes.filter((a) => !a.pret) })), []),
  }
}
