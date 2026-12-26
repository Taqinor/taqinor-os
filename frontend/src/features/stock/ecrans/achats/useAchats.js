import { useCallback, useMemo } from 'react'
import stockApi from '../../../../api/stockApi'
import { lireToutesLesPages } from '../../../../utils/fetchAllPages'
import { lectures } from '../../commun/api'
import useLecture from '../../commun/useLecture'

/* Stock L5 — Achats : les lectures. Une lecture de détail qui échoue (droit absent) vaut « non servi », jamais zéro. */
const liste = (appel) => () => lireToutesLesPages(appel)
export const lireBons = liste((p) => stockApi.getBonsCommandeFournisseur(p))
const lireFournisseurs = liste((p) => stockApi.getFournisseurs(p))
const lireRetours = liste((p) => stockApi.getRetoursFournisseur(p))
const lireFactures = liste((p) => stockApi.getFacturesFournisseur(p))
const sinonRien = (promesse) => promesse.then((v) => v, () => null)
const parId = async (ids, lire) => Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await sinonRien(lire(id))])))

export default function useAchats({ voitPrix, ajouts }) {
  const aujourdhui = useLecture(lectures.aujourdhui)
  const bons = useLecture(lireBons)
  const fournisseurs = useLecture(lireFournisseurs)
  const retours = useLecture(lireRetours)
  const factures = useLecture(voitPrix ? lireFactures : null)

  const groupes = aujourdhui.donnees?.a_commander
  const demandes = ajouts.join()
  const cle = useMemo(() => {
    const articles = [...(groupes?.fournisseurs ?? []).flatMap((f) => f.articles), ...(groupes?.sans_fournisseur ?? [])]
    const ids = new Set(articles.map((a) => a.produit_id))
    demandes.split(',').filter(Boolean).forEach((id) => ids.add(Number(id)))
    /* Les lignes d'un brouillon ouvert rejoignent la carte de son fournisseur : leurs fiches se lisent aussi. */
    const chez = new Set((groupes?.fournisseurs ?? []).map((f) => f.fournisseur_id))
    for (const b of bons.donnees ?? []) {
      if (b.statut === 'brouillon' && chez.has(b.fournisseur)) (b.lignes ?? []).forEach((l) => l.produit && ids.add(l.produit))
    }
    return JSON.stringify([[...ids], (groupes?.fournisseurs ?? []).map((f) => f.fournisseur_id)])
  }, [groupes, demandes, bons.donnees])

  const lireDetails = useCallback(async () => {
    const [ids, ponctuels] = JSON.parse(cle)
    const [fiches, promis, tarifs, performances] = await Promise.all([
      parId(ids, lectures.produit),
      parId(ids, lectures.promis),
      voitPrix ? parId(ids, (id) => stockApi.getProduitPrixFournisseurs(id).then((r) => r.data?.results ?? r.data)) : {},
      parId(ponctuels, (id) => stockApi.performanceFournisseur(id).then((r) => r.data)),
    ])
    return { fiches, promis, tarifs, performances }
  }, [cle, voitPrix])
  const details = useLecture(lireDetails)

  const relire = () => { aujourdhui.relire(); bons.relire(); factures.relire() }
  return { aujourdhui, bons, fournisseurs, retours, factures, details: details.donnees, relire }
}
