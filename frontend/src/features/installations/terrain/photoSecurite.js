// Nouveau fichier car : « Sur le toit », « Photos du jour », la plaque, la check-list et la fin de journée posent la même question.
import { useCallback, useEffect, useState } from 'react'
import { lireSecurite, suivreSecurite } from './copieTerrain'
import { useSignaturesGardees } from './saisiesEnAttente'

/* D-CHL5-75 — aucune photo de chantier avant la signature de la sécurité de l'intervention. Une signature gardée sur le
   téléphone vaut signature. Des consignes jamais lues faute de réseau ne ferment
   rien : sans elles il n'y a rien à signer, rien ne débloquerait la photo sur place.
   La règle vit sur les écrans : un refus du serveur, au rejeu de la file, laisserait une photo prise sans issue. */

/** La phrase qui dit pourquoi la photo attend, ou `null`. `enPanne` : le serveur a répondu par une erreur. */
export function motifPhotoSecurite({ safety, enPanne } = {}) {
  if (safety) return safety.signe ? null : 'Photo possible une fois la sécurité signée.'
  return enPanne ? 'Photo possible une fois les consignes lues.' : null
}

const JAMAIS_LUE = { safety: null, enPanne: false, lu: false }

/** Sécurité de chaque intervention de `ids` : `{ [id]: { safety, enPanne, lu } }`, et `relire`. Une lecture faite par
    un autre panneau (la signature, juste à côté) vaut ici aussi. */
export function useSecurites(ids) {
  const cle = JSON.stringify(ids)
  const [lues, setLues] = useState({})
  const noter = useCallback((id, fiche) => setLues((avant) => (
    { ...avant, [id]: { ...JAMAIS_LUE, ...avant[id], ...fiche, lu: true } })), [])
  const relire = useCallback(() => Promise.all(JSON.parse(cle).map((id) => lireSecurite(id, () => undefined)
    .catch((err) => noter(id, { enPanne: !!err?.response })))), [cle, noter])
  useEffect(() => suivreSecurite((id, safety) => {
    if (JSON.parse(cle).some((x) => String(x) === String(id))) noter(id, { safety: safety ?? null, enPanne: false })
  }), [cle, noter])
  useEffect(() => { relire() }, [relire])
  useEffect(() => {
    window.addEventListener('online', relire)
    return () => window.removeEventListener('online', relire)
  }, [relire])
  const gardees = useSignaturesGardees()
  const signees = ids.filter((id) => gardees.has(String(id)))
  if (!signees.length) return { lues, relire }
  return { relire, lues: { ...lues, ...Object.fromEntries(signees.map((id) => (
    [id, { safety: { ...lues[id]?.safety, signe: true }, enPanne: false, lu: true }]))) } }
}

const verdictDe = (fiche, relire) => {
  const motif = motifPhotoSecurite(fiche)
  return { motif, ferme: !fiche.lu || !!motif, enPanne: !fiche.safety && fiche.enPanne, relire }
}

/** Pour un écran d'intervention. `id` nul (bureau, hors intervention) : aucune lecture, la photo est libre.
    `ferme` couvre aussi le temps de la lecture. */
export function usePhotoSecurite(id) {
  const { lues, relire } = useSecurites(id == null ? [] : [id])
  if (id == null) return { motif: null, ferme: false, enPanne: false, relire }
  return verdictDe(lues[id] ?? JAMAIS_LUE, relire)
}

const AUCUN = []
/** « Fin de journée » (D-CHL5-76) : `securite`, celle de l'arrêt affiché, et `alerte`, la phrase qui nomme les chantiers
    du jour restés sans signature ('' s'il n'y en a pas). Un arrêt où l'équipe n'est pas passée ne compte pas ; des
    consignes qui n'ont pas pu être lues ne sont pas dites « non signées ». */
export function useSecuriteDuJour(stop, arrets = AUCUN) {
  const duJour = [stop, ...arrets.filter((a) => String(a.id) !== String(stop.id) && (a.arrivee_site_le || a.retour_depot_le))]
  const { lues, relire } = useSecurites(duJour.map((a) => a.id))
  const sans = duJour.filter((a) => lues[a.id]?.safety && !lues[a.id].safety.signe)
    .map((a) => a.client_nom || a.installation_reference || 'intervention du jour')
  return {
    securite: verdictDe(lues[stop.id] ?? JAMAIS_LUE, relire),
    alerte: sans.length ? `Sécurité non signée : ${[...new Set(sans)].join(', ')}. ` : '',
  }
}
