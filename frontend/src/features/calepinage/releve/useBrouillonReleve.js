import { useCallback, useState, useSyncExternalStore } from 'react'
import { store } from '../../../store'

/* T4-U4-020 / T4-U4-022 — ce qui est TAPÉ au relevé n'est jamais perdu.
   * Le BROUILLON : chaque mesure tapée (Longueur, Largeur, pente, orientation tapée ou boussole + précision) est gardée
     sur le téléphone dès la frappe ; elle est relue à la réouverture et retirée seulement quand le serveur l'a prise.
   * Le PAN EN ATTENTE : la pente et l'orientation à écrire sur le pan quand « Terminer le relevé » se fait sans réseau ;
     elles repartent par la MÊME écriture que l'envoi en ligne (`layout/section/`), au retour du réseau.
   Stockage du navigateur : il peut manquer (navigation privée) — chaque accès est protégé et l'écran marche sans. */

/* ACAL1949 — sur un poste partagé, le brouillon et le pan en attente sont ceux de l'utilisateur CONNECTÉ : sa marque
   est dans la clé (le nom d'utilisateur, posé dès « Se connecter », sinon l'identifiant), un brouillon d'un autre n'est
   jamais relu ni rejoué ; sans session connue, rien n'est lu ni gardé. Le préfixe `taqinor.releve.` est vidé à chaque
   déconnexion (`providers/session-bridge.js::PREFIXES_VIDES_A_LA_DECONNEXION`). */
const proprietaire = () => {
  try {
    const u = store.getState()?.auth?.user
    if (u?.username) return `n:${u.username}`
    return u?.id != null ? `i:${u.id}` : null
  } catch { return null }
}
const cle = (id, quoi) => { const qui = proprietaire(); return qui ? `taqinor.releve.${quoi}.${qui}.${id}` : null }

function lire(k) {
  if (!k) return null
  try {
    const brut = window.localStorage.getItem(k)
    return brut ? JSON.parse(brut) : null
  } catch {
    return null
  }
}

/** Écrit (ou retire) la clé ; rend `false` quand le téléphone refuse (stockage plein, navigation privée) —
  * l'écran garde alors la valeur en mémoire et le DIT (`stockageIndisponible`). */
function ecrire(k, valeur) {
  if (!k) return false
  try {
    if (valeur === null) window.localStorage.removeItem(k)
    else window.localStorage.setItem(k, JSON.stringify(valeur))
    return true
  } catch {
    return false
  }
}

const videOuNul = (v) => v === undefined || v === null || v === ''

/** Le brouillon gardé sur ce téléphone pour ce calepinage (`{}` sans brouillon). */
export const lireBrouillon = (id) => lire(cle(id, 'brouillon')) ?? {}
/** Le pan en attente (`{ zoneId, champs }`) ou `null`. */
export const lirePanEnAttente = (id) => lire(cle(id, 'pan'))

/** Le nombre de MESURES gardées (Longueur, Largeur, pente, orientation, chaque obstacle) — ce que la note compte. */
export function compterMesures(brouillon) {
  const b = brouillon ?? {}
  return ['Longueur', 'Largeur', 'pente'].filter((k) => !videOuNul(b[k])).length
    + (!videOuNul(b.azimutMain) || !videOuNul(b.boussole?.azimutDeg) ? 1 : 0)
    + (b.obstacles?.length ?? 0)
}

export default function useBrouillonReleve(calepinageId) {
  const [brouillon, setBrouillon] = useState(() => (calepinageId ? lireBrouillon(calepinageId) : {}))
  const [pan, setPan] = useState(() => (calepinageId ? lirePanEnAttente(calepinageId) : null))
  const [stockageIndisponible, setStockageIndisponible] = useState(false)
  /* Un autre utilisateur connecté sans que l'écran soit démonté : ce qui est en mémoire est relu sous SA clé. */
  const qui = useSyncExternalStore(store.subscribe, proprietaire)
  const [quiLu, setQuiLu] = useState(qui)
  if (quiLu !== qui) {
    setQuiLu(qui)
    setBrouillon(calepinageId ? lireBrouillon(calepinageId) : {})
    setPan(calepinageId ? lirePanEnAttente(calepinageId) : null)
  }
  const noter = useCallback((ecrit) => { if (!ecrit) setStockageIndisponible(true) }, [])

  /** Pose (ou retire, valeur vide) des champs du brouillon. */
  const garder = useCallback((champs) => {
    if (!calepinageId) return
    setBrouillon((courant) => {
      const suivant = { ...courant }
      Object.entries(champs).forEach(([k, v]) => { if (videOuNul(v)) delete suivant[k]; else suivant[k] = v })
      noter(ecrire(cle(calepinageId, 'brouillon'), Object.keys(suivant).length ? suivant : null))
      return suivant
    })
  }, [calepinageId, noter])

  /** Retire les champs nommés (tous si `noms` est absent) : le serveur les a pris. */
  const oublier = useCallback((noms = null) => {
    if (!calepinageId) return
    setBrouillon((courant) => {
      const suivant = noms ? Object.fromEntries(Object.entries(courant).filter(([k]) => !noms.includes(k))) : {}
      ecrire(cle(calepinageId, 'brouillon'), Object.keys(suivant).length ? suivant : null)
      return suivant
    })
  }, [calepinageId])

  const garderPan = useCallback((attente) => {
    if (!calepinageId) return
    noter(ecrire(cle(calepinageId, 'pan'), attente))
    setPan(attente)
  }, [calepinageId, noter])

  const oublierPan = useCallback(() => {
    if (!calepinageId) return
    ecrire(cle(calepinageId, 'pan'), null)
    setPan(null)
  }, [calepinageId])

  return { brouillon, garder, oublier, pan, garderPan, oublierPan, stockageIndisponible }
}
