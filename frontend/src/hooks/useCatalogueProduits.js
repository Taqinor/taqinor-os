/* Lot 90 (B80) — le catalogue du générateur de devis, lu EN ENTIER. Une page refusée (502) laissait toutes les lignes à
   « — Produit — » et la recherche à « Aucun produit » : l'échec est tenu ici, dit par la bannière ET par la liste des
   produits, avec le même « Réessayer ». */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import stockApi from '../api/stockApi'
import { fetchAllPages } from '../utils/fetchAllPages'

const abonnes = new Set()
let relire = null // la relecture offerte, `null` tant que rien n'a échoué
const poser = (f) => { relire = f; abonnes.forEach((a) => a()) }
const suivre = (a) => { abonnes.add(a); return () => abonnes.delete(a) }

/** La fonction « Réessayer » quand le catalogue n'a pas pu être lu, sinon `null`. */
export const useCatalogueNonLu = () => useSyncExternalStore(suivre, () => relire, () => null)

export function useCatalogueProduits() {
  const [produits, setProduits] = useState([])
  const lireProduits = useCallback(function lire() {
    poser(null)
    return fetchAllPages((page, { page_size: pageSize } = {}) => stockApi.getProduits({ page, page_size: pageSize }).then((r) => r.data))
      .then(setProduits, () => poser(lire))
  }, [])
  useEffect(() => () => poser(null), [])
  return { produits, setProduits, lireProduits }
}
