import { useEffect, useRef, useState } from 'react'
import calepinageApi from '../../api/calepinageApi'
import { ECRITURE_LENTE, relireApresEcriture } from './delaiReseau'
import { refusServeur } from './commun/refusServeur'

/* Lot 69 (fondateur 21/12/2026, D-ACAL-73) — « Mettre à jour le devis » sur un devis ENVOYÉ crée une version 2 ; le devis
   envoyé ne change pas, et l'écran le DIT avant d'agir. Le serveur tient la règle : `sync-devis` sans aperçu confirmé
   n'écrit rien et répond 409 `version_a_confirmer` (`{detail, code, version_annoncee}`) ; la confirmation est
   `{apercu_confirme: true, jeton_apercu}` où le jeton est celui de l'aperçu de resynchronisation (`apercu-resync`).
   Ce hook sert les écrans qui postent `sync-devis` sans passer par la carte d'aperçu de « Resynchroniser le devis » :
   sur ce 409, ils annoncent au lieu d'afficher une erreur, puis confirment avec le jeton de l'aperçu relu. */

export const CODE_VERSION_A_CONFIRMER = 'version_a_confirmer'
const CODE_APERCU_PERIME = 'apercu_perime'
export const CODE_CALEPINAGE_OCCUPE = 'calepinage_occupe'
/* ACAL2146 — le numéro est celui que le serveur SERT (`version_creee.version` : 2, puis 3…) ; sans numéro servi,
   « une nouvelle version », jamais un 2 supposé. */
const numeroServi = (version) => Number.isFinite(version)
export const libelleBoutonVersion = (version) => (numeroServi(version)
  ? `Créer la version ${version}` : 'Créer une nouvelle version')
export const messageCalepinageOccupeVersion = (version) => 'Une simulation est en cours sur ce calepinage : '
  + `${numeroServi(version) ? `la version ${version}` : 'la nouvelle version'} n’a pas été créée et rien n’a été écrit. `
  + `Réessayez dans un instant avec « ${libelleBoutonVersion(version)} ».`
export const MESSAGE_APERCU_RELU_VERSION = 'La conception ou le devis a changé depuis l’aperçu : voici ce que la '
  + 'mise à jour changera maintenant.'
const MESSAGE_APERCU_ILLISIBLE = 'Le détail de la mise à jour n’a pas pu être lu. Rien n’a été écrit : réessayez.'
const messageVersionNonConfirmee = (version) => 'Le serveur n’a pas répondu à temps et la nouvelle version du devis '
  + `n’apparaît pas encore. Patientez un instant, puis cliquez de nouveau sur « ${libelleBoutonVersion(version)} ».`
export const MESSAGE_VERSION_NON_CONFIRMEE = messageVersionNonConfirmee(2)

/* Lot 69 (version2-duree) — créer une version 2 recompose le devis et recalcule ses études : la requête peut durer une
   minute et plus. Le délai de CE geste est celui du serveur (gunicorn et nginx coupent à 120 s), jamais les 60 s des
   écritures ordinaires. Sans réponse, l'écran relit l'aperçu toutes les 10 s pendant 3 minutes avant de rien affirmer :
   jamais « le serveur n'a pas répondu » si la version existe. */
export const DELAI_CREATION_VERSION_MS = 120000
export const INTERVALLE_RELECTURE_VERSION_MS = 10000
export const DUREE_RELECTURE_VERSION_MS = 180000
export const libelleCreationVersion = (version) => (numeroServi(version)
  ? `Création de la version ${version}…` : 'Création d’une nouvelle version…')
const attendreRelectureVersion = () => new Promise((resolve) => {
  globalThis.setTimeout(resolve, INTERVALLE_RELECTURE_VERSION_MS)
})
/** La relecture d'une création de version restée sans réponse : 3 minutes au plus, une lecture toutes les 10 s. */
export const relireCreationVersion = (lire, estFaite, options = {}) => relireApresEcriture(lire, estFaite, { ...options,
  essais: 1 + DUREE_RELECTURE_VERSION_MS / INTERVALLE_RELECTURE_VERSION_MS, attendre: attendreRelectureVersion })

/* Lot 69 (A3) — la création d'une version dont la réponse n'est pas revenue (délai dépassé, réseau) a pu aboutir : le
   serveur va au bout. L'écran RELIT l'aperçu servi avant de proposer de réessayer. Le calepinage suit la version créée :
   l'aperçu relu dit un BROUILLON dont la référence n'est plus celle du devis envoyé remplacé ⇒ la version existe. */
export function versionCreeeRelue(apercu, annonce) {
  const remplace = annonce?.remplace?.reference
  if (!apercu || apercu.statut !== 'brouillon' || !apercu.reference || !remplace) return null
  if (apercu.reference === remplace) return null
  const version = annonce?.version ?? null
  // Lot 69 (version2-fin) — `devis_id` de l'aperçu relu : l'id de la version créée, pour son lien.
  return { id: apercu.devis_id ?? null, version, reference: apercu.reference,
    message: `La version ${version ?? 'suivante'} du devis (${apercu.reference}) a été créée ; `
      + `le devis envoyé ${remplace} ne change pas.` }
}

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
  const monte = useRef(true) // écran quitté : la relecture d'une création s'arrête
  useEffect(() => { monte.current = true; return () => { monte.current = false } }, [])

  // Le droit de passer outre est celui que le serveur SERT dans le détail du calepinage (`permissions.peut_deroger`), lu
  // seulement quand l'aperçu annonce un refus que la dérogation lèverait ; illisible = pas de droit (le bouton reste caché).
  const lireDroitDeroger = async (apercu) => {
    if (!apercu?.refus_confirmation?.derogation_possible) return false
    try {
      const detail = await calepinageApi.calepinages.get(calepinageId)
      return !!detail?.data?.permissions?.peut_deroger
    } catch { return false }
  }

  const lireApercu = async (annonce, avis) => {
    try {
      const res = await calepinageApi.calepinages.apercuResync(calepinageId,
        { params: paramsApercu(corpsRef.current), suppressErrorToast: true })
      const apercu = res?.data ?? {}
      if (apercu.inchange) setEtat({ annonce, inchange: true, apercu: null, avis: null, refus: null, enCours: false })
      else setEtat({ annonce, apercu, avis, refus: null, enCours: false, peutDeroger: await lireDroitDeroger(apercu) })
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

  const relireVersionCreee = async (annonce) => relireCreationVersion(async () => {
    try {
      const res = await calepinageApi.calepinages.apercuResync(calepinageId,
        { params: paramsApercu(corpsRef.current), suppressErrorToast: true })
      return versionCreeeRelue(res?.data, annonce)
    } catch {
      return null // la relecture échoue aussi : rien n'est affirmé, le message dit de patienter
    }
  }, (creee) => creee != null, { poursuivre: () => monte.current })

  const confirmer = async () => {
    const jeton = etat?.apercu?.jeton
    if (enVol.current || !jeton) return
    enVol.current = true // un seul envoi, même au double clic
    const version = etat.apercu.version_creee?.version ?? etat.annonce?.version
    setEtat((avant) => ({ ...avant, enCours: true, refus: null, reessayer: false }))
    try {
      const res = await calepinageApi.calepinages.syncDevis(calepinageId,
        { ...corpsRef.current, apercu_confirme: true, jeton_apercu: jeton },
        { ...ECRITURE_LENTE, timeout: DELAI_CREATION_VERSION_MS })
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
      } else if (err?.response?.status === 409 && donnees?.code === CODE_CALEPINAGE_OCCUPE) {
        // Lot 69 (version2-fin) — une simulation tient le calepinage : rien n'a été écrit. L'aperçu (et son jeton) reste :
        // « Créer la version 2 » est le « Réessayer » du même geste.
        setEtat((avant) => ({ ...avant, enCours: false, reessayer: true,
          refus: (typeof donnees.detail === 'string' && donnees.detail.trim()) || messageCalepinageOccupeVersion(version) }))
      } else if (!err?.response) {
        const creee = await relireVersionCreee(etat.annonce)
        if (creee) {
          setEtat({ creee, inchange: false, annonce: etat.annonce, apercu: null, refus: null, enCours: false })
          onCreee?.({ version_creee: creee })
        } else {
          setEtat((avant) => ({ ...avant, enCours: false, refus: messageVersionNonConfirmee(version) }))
        }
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

  return { etat, annoncer, confirmer, annuler, calepinageId }
}
