import { useRef, useState } from 'react'
import calepinageApi from '../../api/calepinageApi'
import { ECRITURE_LENTE } from './delaiReseau'
import { refusServeur } from './commun/refusServeur'

/* Lot 69 (fondateur 21/12/2026, D-ACAL-73) — « Mettre à jour le devis » sur un devis ENVOYÉ crée une version 2 ; le devis
   envoyé ne change pas, et l'écran le DIT avant d'agir. Le serveur tient la règle : `sync-devis` sans aperçu confirmé
   n'écrit rien et répond 409 `version_a_confirmer` (`{detail, code, version_annoncee}`) ; la confirmation est
   `{apercu_confirme: true, jeton_apercu}` où le jeton est celui de l'aperçu de resynchronisation (`apercu-resync`).
   Ce hook sert les écrans qui postent `sync-devis` sans passer par la carte d'aperçu de « Resynchroniser le devis » :
   sur ce 409, ils annoncent au lieu d'afficher une erreur, puis confirment avec le jeton de l'aperçu relu. */

export const CODE_VERSION_A_CONFIRMER = 'version_a_confirmer'
const CODE_APERCU_PERIME = 'apercu_perime'
export const MESSAGE_APERCU_RELU_VERSION = 'La conception ou le devis a changé depuis l’aperçu : voici ce que la '
  + 'mise à jour changera maintenant.'
const MESSAGE_APERCU_ILLISIBLE = 'Le détail de la mise à jour n’a pas pu être lu. Rien n’a été écrit : réessayez.'

/** Le corps servi d'un 409 `version_a_confirmer`, ou null quand l'erreur est autre chose. */
export function donneesVersionAConfirmer(err) {
  const donnees = err?.response?.data
  return err?.response?.status === 409 && donnees?.code === CODE_VERSION_A_CONFIRMER ? donnees : null
}

const paramsApercu = (corps) => {
  const params = {}
  if (Array.isArray(corps?.surfaces_chiffrees) && corps.surfaces_chiffrees.length) {
    params.surfaces = corps.surfaces_chiffrees.join(',')
  }
  if (corps?.devis != null) params.devis = corps.devis
  return params
}

export default function useVersion2AConfirmer({ calepinageId, onCreee } = {}) {
  const [etat, setEtat] = useState(null)
  const corpsRef = useRef({})
  const enVol = useRef(false)

  const lireApercu = async (annonce, avis) => {
    try {
      const res = await calepinageApi.calepinages.apercuResync(calepinageId,
        { params: paramsApercu(corpsRef.current), suppressErrorToast: true })
      const apercu = res?.data ?? {}
      if (apercu.inchange) setEtat({ annonce, inchange: true, apercu: null, avis: null, refus: null, enCours: false })
      else setEtat({ annonce, apercu, avis, refus: null, enCours: false })
    } catch (err) {
      const lu = err?.response ? refusServeur(err).message : null
      setEtat({ annonce, apercu: null, avis: null, enCours: false, refus: lu || MESSAGE_APERCU_ILLISIBLE })
    }
  }

  /** `true` quand l'erreur était l'annonce (l'écran l'a prise en charge) ; `false` sinon : l'appelant garde son chemin. */
  const annoncer = async (err, corps = {}) => {
    const donnees = donneesVersionAConfirmer(err)
    if (!donnees) return false
    corpsRef.current = corps
    const annonce = donnees.version_annoncee ?? { message: donnees.detail ?? null }
    await lireApercu(annonce, null)
    return true
  }

  const confirmer = async () => {
    const jeton = etat?.apercu?.jeton
    if (enVol.current || !jeton) return
    enVol.current = true // un seul envoi, même au double clic
    setEtat((avant) => ({ ...avant, enCours: true, refus: null }))
    try {
      const res = await calepinageApi.calepinages.syncDevis(calepinageId,
        { ...corpsRef.current, apercu_confirme: true, jeton_apercu: jeton }, ECRITURE_LENTE)
      const donnees = res?.data ?? {}
      setEtat({ creee: donnees.version_creee ?? null, inchange: donnees.inchange === true,
        annonce: etat.annonce, apercu: null, refus: null, enCours: false })
      onCreee?.(donnees)
    } catch (err) {
      const donnees = err?.response?.data
      if (err?.response?.status === 409 && donnees?.code === CODE_APERCU_PERIME) {
        await lireApercu(etat.annonce, MESSAGE_APERCU_RELU_VERSION)
      } else if (donneesVersionAConfirmer(err)) {
        await lireApercu(donnees.version_annoncee ?? etat.annonce, MESSAGE_APERCU_RELU_VERSION)
      } else {
        // « Déjà remplacé » et tout autre refus : le texte du serveur, en clair, rien d'écrit.
        const lu = err?.response ? refusServeur(err).message : null
        setEtat((avant) => ({ ...avant, enCours: false, refus: lu || MESSAGE_APERCU_ILLISIBLE }))
      }
    } finally {
      enVol.current = false
    }
  }

  const annuler = () => setEtat(null)

  return { etat, annoncer, confirmer, annuler }
}
