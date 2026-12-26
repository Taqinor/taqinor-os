import { useCallback, useEffect, useRef, useState } from 'react'
import { frenchError } from '../../../../lib/frenchError'
import { adresses } from '../../commun/api'
import useEnvois from '../../commun/useEnvois'
import { VIDE, garderBrouillon, lireBrouillon } from './donnees'

/* La liste qu'on charge : les lignes du serveur, les articles ajoutés à la main, « Prêt » (marque partagée,
   montrée tout de suite) et le brouillon du téléphone. */
export default function useListe({ cle, chantier, attendues, relire }) {
  const { envoyer, gardes = [] } = useEnvois()
  const [brouillon, setBrouillon] = useState(() => lireBrouillon(cle))
  const [marques, setMarques] = useState({})
  const [alerte, setAlerte] = useState(null)
  useEffect(() => { garderBrouillon(cle, brouillon) }, [cle, brouillon])

  // Les « Prêt » d'une page fermée trop tôt : montrés tant qu'ils attendent, et la liste se relit quand ils sont partis.
  const enRoute = new Map(gardes.filter((g) => g.url === adresses.preparer && g.corps.installation === chantier).map((g) => [g.corps.produit, g.corps.pret]))
  const restes = [...enRoute.keys()].filter((id) => !(id in marques)).length
  const avant = useRef(restes)
  useEffect(() => {
    if (restes < avant.current) relire?.()
    avant.current = restes
  }, [restes, relire])

  const changer = (suite) => setBrouillon((b) => ({ ...b, ...suite(b) }))
  const partagee = (id) => Boolean(chantier) && attendues.some((l) => l.id === id)
  const ajouts = brouillon.ajoutes.filter((a) => !attendues.some((l) => l.id === a.id))
  const lignes = [...attendues, ...ajouts].map((l) => ({
    ...l, quantite: brouillon.qtes[l.id] ?? l.quantite ?? 1,
    pret: marques[l.id] ?? enRoute.get(l.id) ?? Boolean(l.pret), series: brouillon.series[l.id] ?? [], sans: Boolean(brouillon.sans[l.id]),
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
    /* Un numéro par pièce : au-delà de la quantité, le dernier est remplacé. Sans numéro : « à compléter ». */
    donnerSerie: (id, serie, combien) => {
      changer((b) => {
        if (!serie) return { sans: { ...b.sans, [id]: true } }
        const lus = b.series[id] ?? []
        return lus.includes(serie) ? {} : { series: { ...b.series, [id]: [...lus.slice(0, Math.max(0, combien - 1)), serie] } }
      })
      marquer(id, true)
    },
    /* Après l'envoi : seules les lignes parties s'effacent ; les corrections des autres restent. */
    vider: useCallback((partis) => {
      const reste = (o) => Object.fromEntries(Object.entries(o).filter(([id]) => !partis.includes(Number(id))))
      const sans = (b) => ({ qtes: reste(b.qtes), series: reste(b.series), sans: reste(b.sans), ajoutes: b.ajoutes.filter((a) => !partis.includes(a.id)) })
      garderBrouillon(cle, sans(lireBrouillon(cle))) // l'écran peut être déjà quitté : l'état ne s'écrirait plus
      setBrouillon(sans)
      setMarques(reste)
    }, [cle]),
  }
}
