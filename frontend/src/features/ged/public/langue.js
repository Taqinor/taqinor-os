import { createContext, useCallback, useContext, useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ensureArabicFontLoaded } from '../../../i18n/arabicFont'
import { formatDate } from '../../../lib/format'
import { jourLong } from '../dureeLien'
import { ARABE_RELU } from './relecture'
import { TEXTES_AR } from './textesAr'

/* DT-57 — la langue d'une page publique : celle du client (`langue`, servie avec
   le lien), sauf si la personne en choisit une autre (`?lang=`, tenue par
   l'adresse). Sans rapport avec la langue de l'ERP : un collègue garde la sienne. */

// Isole un nom ou un nombre : « facture-12.pdf » se lit dans son ordre au milieu de l'arabe.
const isoler = (valeur) => `\u2068${valeur}\u2069`
const remplir = (phrase, champs, poser) => phrase.replace(/\{(\w+)\}/g, (tout, cle) => (cle in champs ? poser(champs[cle]) : tout))

const dire = (ar) => (phrase, champs = {}) => {
  const arabe = ar ? TEXTES_AR[phrase] : undefined
  return arabe ? remplir(arabe, champs, isoler) : remplir(String(phrase ?? ''), champs, String)
}

export const FRANCAIS = { ar: false, t: dire(false), date: jourLong }
export const LanguePubliqueContext = createContext(FRANCAIS)

/** Dans un composant partagé avec l'ERP : le français, sauf sur une page publique en arabe. */
export const useTextes = () => useContext(LanguePubliqueContext).t

/** À appeler une fois par page publique ; à passer au cadre (`LanguePubliqueContext`). */
export function useLanguePublique(duClient) {
  const [params, setParams] = useSearchParams()
  const choisie = params.get('lang')
  const ar = (choisie ?? (ARABE_RELU ? duClient : null)) === 'ar'
  useEffect(() => { if (ar) ensureArabicFontLoaded() }, [ar])
  const basculer = useCallback(() => setParams((avant) => {
    const suite = new URLSearchParams(avant)
    suite.set('lang', ar ? 'fr' : 'ar')
    return suite
  }, { replace: true }), [ar, setParams])
  return useMemo(() => ({
    ar, basculer: ARABE_RELU || choisie ? basculer : null, t: dire(ar), date: ar ? (d) => formatDate(d, { long: true, locale: 'ar' }) : jourLong,
  }), [ar, basculer, choisie])
}
