import { useCallback, useEffect, useRef, useState } from 'react'

/* VX62 — Brouillon auto pour les formulaires longs (générateur de devis, 20 min
   de saisie). Sauvegarde débouncée du snapshot dans localStorage, restauration au
   montage, purge au succès. Zéro dépendance externe, défensif face à un
   localStorage indisponible (Safari privé, QuotaExceededError).

   Usage :
     const { restored, restore, discard, clear } = useDraftAutosave(key, snapshot, {
       enabled: dirty,      // n'écrit que quand il y a réellement du contenu
     })
   - `restored` : l'objet brouillon trouvé au montage (ou null), avec `savedAt`.
   - `restore()` : renvoie le payload sauvegardé et masque le bandeau.
   - `discard()` : ignore le brouillon (le purge + masque le bandeau).
   - `clear()`  : purge sans toucher au bandeau (à appeler après un submit réussi).
   - QJR581 — option `version` (ex. `devis.updated_at`) : stockée avec le
     brouillon (`restored.version`) pour que l'appelant ne propose « Reprendre »
     que si l'objet serveur n'a pas bougé depuis (sinon il le purge).
   - V-E-12 — option `auteur` : l'identifiant du compte qui tape, rangé avec le
     brouillon (`restored.auteur`) ; sur un poste partagé, la saisie de l'un
     n'est jamais remise sous les yeux de l'autre.
   - Option `annexe` (fonction stable) : champs rangés à côté de `data` (ex. `creation`, la demande de création en cours) ;
     option `renvoi` ({ cle, valeur }) : un second enregistrement écrit AVEC chaque brouillon.
   - `garder()` : écrit tout de suite, même sans modification en attente.
   - V-E-12 — les 800 dernières millisecondes de frappe ne se perdent plus :
     page cachée, fermée ou écran quitté ⇒ l'écriture en attente part aussitôt.
*/

const DEBOUNCE_MS = 800
const PREFIX = 'taqinor:draft:'

function safeGet(storageKey) {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function safeSet(storageKey, value) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(value))
  } catch {
    /* localStorage plein / indisponible → on renonce silencieusement au brouillon */
  }
}

function safeRemove(storageKey) {
  try {
    window.localStorage.removeItem(storageKey)
  } catch {
    /* no-op */
  }
}

export function useDraftAutosave(key, snapshot, { enabled = true, version, auteur, annexe = null, renvoi = null } = {}) {
  const storageKey = key ? PREFIX + key : null

  // Lecture UNE fois au montage (avant tout écrasement par l'autosave).
  const [restored, setRestored] = useState(() => (storageKey ? safeGet(storageKey) : null))
  // EZ4 — horodatage de la DERNIÈRE écriture réussie : la confiance vient de la
  // continuité VISIBLE (« Brouillon enregistré à HH:MM », patron Docs/Notion).
  // Ajout purement additif : les consommateurs existants l'ignorent.
  const [savedAt, setSavedAt] = useState(null)
  const timerRef = useRef(null)
  // Tant que l'utilisateur n'a pas tranché (restaurer/ignorer), on ne réécrit pas
  // par-dessus le brouillon existant — sinon un montage vide l'effacerait aussitôt.
  const decidedRef = useRef(restored == null)

  // L'écriture en attente (null : rien à écrire). Cet effet est déclaré AVANT
  // celui du délai : au démontage, son nettoyage passe donc le premier.
  const enAttenteRef = useRef(null)
  useEffect(() => {
    const ecrireMaintenant = () => enAttenteRef.current?.()
    const surVisibilite = () => { if (document.visibilityState === 'hidden') ecrireMaintenant() }
    window.addEventListener('pagehide', ecrireMaintenant)
    document.addEventListener('visibilitychange', surVisibilite)
    return () => {
      window.removeEventListener('pagehide', ecrireMaintenant)
      document.removeEventListener('visibilitychange', surVisibilite)
      ecrireMaintenant()
    }
  }, [])

  const annulerAttente = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    enAttenteRef.current = null
  }, [])

  const garder = useCallback(() => {
    if (!storageKey) return
    annulerAttente()
    const stamp = new Date().toISOString()
    safeSet(storageKey, {
      savedAt: stamp,
      ...(version === undefined ? {} : { version }),
      ...(auteur == null ? {} : { auteur }),
      ...(annexe ? annexe() : {}),
      data: snapshot,
    })
    if (renvoi) safeSet(PREFIX + renvoi.cle, renvoi.valeur)
    setSavedAt(stamp)
  }, [storageKey, snapshot, version, auteur, annexe, renvoi, annulerAttente])

  useEffect(() => {
    if (!storageKey || !enabled || !decidedRef.current) return undefined
    enAttenteRef.current = garder
    timerRef.current = setTimeout(garder, DEBOUNCE_MS)
    return annulerAttente
  }, [storageKey, enabled, garder, annulerAttente])

  const restore = useCallback(() => {
    const payload = restored?.data ?? null
    decidedRef.current = true
    setRestored(null)
    return payload
  }, [restored])

  const discard = useCallback(() => {
    annulerAttente()
    if (storageKey) safeRemove(storageKey)
    decidedRef.current = true
    setRestored(null)
  }, [storageKey, annulerAttente])

  const clear = useCallback(() => {
    if (storageKey) safeRemove(storageKey)
    annulerAttente()
    decidedRef.current = true
    setRestored(null)
    setSavedAt(null)
  }, [storageKey, annulerAttente])

  return { restored, restore, discard, clear, savedAt, garder }
}

export default useDraftAutosave
