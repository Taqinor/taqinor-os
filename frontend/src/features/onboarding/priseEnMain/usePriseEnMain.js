import { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../../../api/axios'
import { onOfflineOutboxChange } from '../../../lib/offlineOutbox'
import { binaryOutbox, fieldOutbox } from '../../installations/offline/fieldOutbox'
import { CHANGEMENT, lireAvecCopie, marquer, ouverturesGardees } from './copieLocale'
import { usePourLeCompte } from './acces'
import { COCHEE, aFaire } from './commun'
import { lirePriseEnMain, signalerOuverture } from './priseEnMainApi'

const RIEN = { ops: [], ouvertures: [] }
// Les écrans déjà signalés comme ouverts (jour compris) : une écriture par jour et par session.
const signales = new Set()
globalThis.window?.addEventListener('taqinor:auth-logout', () => signales.clear())

// Z10 N-02 — l'écran hôte dit qu'un geste vient d'être fait : la carte relit la réponse « moi ».
export const relirePriseEnMain = () => window.dispatchEvent(new Event(COCHEE))

/* Ce qui attend encore sur le téléphone, relu à chaque changement de file. `onEnvoi` (stable) :
   quelque chose est parti. */
function useSaisies(onEnvoi) {
  const [saisies, setSaisies] = useState(RIEN)
  useEffect(() => {
    let vivant = true
    let gardees = 0
    const relire = async () => {
      const [ops, photos, ouvertures] = await Promise.all(
        [fieldOutbox.pending(), binaryOutbox.pending(), ouverturesGardees()].map((p) => p.catch(() => [])))
      if (!vivant) return
      const attendent = [...ops, ...photos, ...ouvertures].filter((o) => !o.serverError && !o.refus).length
      if (attendent < gardees) onEnvoi?.() // un envoi est parti : la coche vient du serveur
      gardees = attendent
      setSaisies({ ops: [...ops, ...photos], ouvertures })
    }
    relire()
    const desabonner = onOfflineOutboxChange(relire)
    window.addEventListener(CHANGEMENT, relire)
    return () => {
      vivant = false
      desabonner()
      window.removeEventListener(CHANGEMENT, relire)
    }
  }, [onEnvoi])
  return saisies
}

// Les écritures qui peuvent cocher un geste, terrain compris : en ligne, il part sans file (WK-3).
const COCHABLE = /^(\/api\/django)?\/(crm|ventes|visites|installations\/(interventions|chantiers))\//

/* Z18 — la coquille le monte une fois : quand la file part, tout ce qui affiche la réponse « moi »
   (« ? Aide » de l'en-tête compris, panneau fermé ou ouvert) la relit, sans attendre un autre écran.
   A4-05 — de même après un geste envoyé en ligne (appel noté, WhatsApp ouvert, devis) : une écriture
   acceptée suffit. `actif` : rien à relire pour qui n'a pas d'accord. */
export function useRelireApresEnvoi(actif = true) {
  useSaisies(relirePriseEnMain)
  useEffect(() => {
    if (!actif) return undefined
    const ecoute = api.interceptors?.response.use((reponse) => {
      const { method, url } = reponse.config || {}
      if (method !== 'get' && COCHABLE.test(url || '')) relirePriseEnMain()
      return reponse
    })
    return () => { if (ecoute != null) api.interceptors.response.eject(ecoute) }
  }, [actif])
}

// Pour qui reçoit déjà la réponse « moi » (« ? Aide ») : les mêmes marques que la carte.
export function useMarquage(donnees) {
  const saisies = useSaisies()
  return usePourLeCompte(useMemo(() => marquer(donnees, saisies), [donnees, saisies]))
}

/* La réponse « moi » pour l'employé connecté. Rend null tant qu'il n'y a rien à montrer : non
   accordé, ou interrupteur éteint. Sans réseau : la dernière copie (PEM38), et les gestes encore
   dans une file sont marqués « à envoyer » ou « à refaire ».
   `lire` nul (fonction éteinte pour la société) : aucune lecture, pas même la copie.
   `ecran` : la clé du geste prouvé par l'ouverture de l'écran hôte (K6). Il se coche d'où qu'on
   vienne (menu, adresse, carte) ; rien ne part sans accord ni pour un geste déjà coché. */
export default function usePriseEnMain(lire = lirePriseEnMain, ecran = null) {
  const [donnees, setDonnees] = useState(null)
  const [tour, setTour] = useState(0)
  const saisies = useSaisies(useCallback(() => setTour((t) => t + 1), []))

  useEffect(() => {
    if (!lire) return undefined
    let vivant = true
    lireAvecCopie(lire)
      .then((d) => { if (vivant) setDonnees(d?.accorde && d.paliers?.length ? d : null) })
      // Une relecture ratée (serveur en panne ou débordé) n'efface pas ce qui est affiché ; un accès retiré, si.
      .catch((err) => { if (vivant && [401, 403, 404].includes(err?.response?.status)) setDonnees(null) })
    return () => { vivant = false }
  }, [lire, tour])

  useEffect(() => {
    const recharger = () => setTour((t) => t + 1)
    window.addEventListener(COCHEE, recharger)
    return () => window.removeEventListener(COCHEE, recharger)
  }, [])

  const du = Boolean(ecran) && Boolean(lire) && Boolean(donnees?.paliers.some(
    (p) => p.gestes.some((g) => g.cle === ecran && aFaire(g))))
  useEffect(() => {
    if (!du) return
    const marque = `${ecran}:${new Date().toDateString()}`
    if (signales.has(marque)) return
    signales.add(marque)
    signalerOuverture(ecran).then(() => window.dispatchEvent(new Event(COCHEE))).catch(() => {})
  }, [du, ecran])

  return usePourLeCompte(useMemo(() => (lire ? marquer(donnees, saisies) : null), [lire, donnees, saisies]))
}
