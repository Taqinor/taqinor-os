import { useEffect, useMemo, useState } from 'react'
import { onOfflineOutboxChange } from '../../../lib/offlineOutbox'
import { binaryOutbox, fieldOutbox } from '../../installations/offline/fieldOutbox'
import { CHANGEMENT, lireAvecCopie, marquer, ouverturesGardees } from './copieLocale'
import { aFaire } from './commun'
import { lirePriseEnMain, signalerOuverture } from './priseEnMainApi'

const RIEN = { ops: [], ouvertures: [] }
// Un geste vient d'être coché : la carte, l'aide et l'accueil relisent tous la réponse « moi ».
const COCHEE = 'priseEnMain:cochee'
// Les écrans déjà signalés comme ouverts (jour compris) : une écriture par jour et par session.
const signales = new Set()
globalThis.window?.addEventListener('taqinor:auth-logout', () => signales.clear())

// Z10 N-02 — l'écran hôte dit qu'un geste vient d'être fait : la carte relit la réponse « moi ».
export const relirePriseEnMain = () => window.dispatchEvent(new Event(COCHEE))

/* La réponse « moi » pour l'employé connecté. Rend null tant qu'il n'y a rien à montrer : non
   accordé, ou interrupteur éteint. Sans réseau : la dernière copie (PEM38), et les gestes encore
   dans une file sont marqués « à envoyer » ou « à refaire ».
   `lire` nul (fonction éteinte pour la société) : aucune lecture, pas même la copie.
   `ecran` : la clé du geste prouvé par l'ouverture de l'écran hôte (K6). Il se coche d'où qu'on
   vienne (menu, adresse, carte) ; rien ne part sans accord ni pour un geste déjà coché. */
export default function usePriseEnMain(lire = lirePriseEnMain, ecran = null) {
  const [donnees, setDonnees] = useState(null)
  const [saisies, setSaisies] = useState(RIEN)
  const [tour, setTour] = useState(0)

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
    let vivant = true
    let gardees = 0
    const relire = async () => {
      const [ops, photos, ouvertures] = await Promise.all(
        [fieldOutbox.pending(), binaryOutbox.pending(), ouverturesGardees()].map((p) => p.catch(() => [])))
      if (!vivant) return
      const reste = [...ops, ...photos, ...ouvertures].filter((o) => !o.serverError && !o.refus).length
      if (reste < gardees) setTour((t) => t + 1) // un envoi est parti : la coche vient du serveur
      gardees = reste
      setSaisies({ ops: [...ops, ...photos], ouvertures })
    }
    relire()
    const desabonner = onOfflineOutboxChange(relire)
    const recharger = () => setTour((t) => t + 1)
    window.addEventListener(CHANGEMENT, relire)
    window.addEventListener(COCHEE, recharger)
    return () => {
      vivant = false
      desabonner()
      window.removeEventListener(CHANGEMENT, relire)
      window.removeEventListener(COCHEE, recharger)
    }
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

  return useMemo(() => (lire ? marquer(donnees, saisies) : null), [lire, donnees, saisies])
}
