import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import useDroitsLecturesSav from '../../../installations/useDroitsLecturesSav'
import useLecture from '../../commun/useLecture'
import { chercherNumero, cleDe, lireFiche } from './donnees'

/* L'adresse porte le numéro (`?n=`) et, s'il existe sur deux articles, l'article choisi (`?article=`). */
export default function useNumero() {
  const [params, setParams] = useSearchParams()
  const n = (params.get('n') ?? '').trim()
  const article = Number(params.get('article')) || null
  const { voitEquipements } = useDroitsLecturesSav()
  const recherche = useLecture(useMemo(() => (n ? () => chercherNumero(n, voitEquipements) : null), [n, voitEquipements]))
  const exacts = recherche.donnees?.exacts
  const choisi = exacts?.length === 1 ? exacts[0] : exacts?.find((u) => u.produit === article)
  const cle = choisi ? cleDe(choisi) : null
  // eslint-disable-next-line react-hooks/exhaustive-deps -- la clé suffit à désigner l'appareil
  const fiche = useLecture(useMemo(() => (cle ? () => lireFiche(choisi, voitEquipements) : null), [cle, voitEquipements]))
  const chercher = useCallback((numero, produit = null) => {
    const v = numero.trim()
    setParams(v ? { n: v, ...(produit ? { article: String(produit) } : {}) } : {})
  }, [setParams])
  return { n, recherche, choisi, fiche, chercher }
}
