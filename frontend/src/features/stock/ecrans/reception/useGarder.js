import { useEffect, useRef } from 'react'
import { frenchError } from '../../../../lib/frenchError'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { lignesDuBrouillon, nomAutre } from './modele'
import { contenu, enregistrer, passager } from './serveur'
import { ecrireLocal, lireLocal, oublierLocal, sansPhotos } from './local'

export const sansReseau = () => typeof navigator !== 'undefined' && navigator.onLine === false
const REPRISE = 30000 // tant que l'écran est ouvert et qu'une saisie attend sur l'appareil

/* Stock L5 — « Garder en brouillon » : sur l'appareil, puis sur la commande. Rend le geste du bouton. */
export default function useGarder({ nom, donnees, envoyer, moi, agir, etat, brouillon, setBrouillon, attend, setAttend, frais }) {
  const pousse = useRef(false)
  /* Un brouillon ne passe jamais par la file : écrit sur l'appareil d'abord, puis mis sur la commande si le serveur
     répond. Sans réponse il reste là ; refusé, l'écran garde la saisie et dit pourquoi. */
  const mettreSurLaCommande = async (local, tout) => {
    if (sansReseau()) return {}
    let note = local
    const noter = (plus) => {
      note = { ...note, ...plus }
      if (lireLocal(nom)?.le === note.le) ecrireLocal(nom, note)
      return note
    }
    pousse.current = true
    try {
      const servie = await enregistrer({ bc: donnees.bc, local, noter, envoyer, moi })
      if (lireLocal(nom)?.le === local.le) oublierLocal(nom)
      setBrouillon(servie)
      setAttend(null)
      return tout.repris ? { avis: 'Repris de cet appareil et enregistré sur la commande, en brouillon.' } : {}
    } catch (err) {
      if (passager(err)) return {}
      // Refusé : d'un appui, la saisie reste à l'écran ; reprise toute seule, elle reste gardée et n'est plus renvoyée.
      if (tout.auto) noter({ refus: err.response.data?.detail || frenchError(err, 'Refusé par le serveur.'), servi: err.response.data })
      else { oublierLocal(nom); setAttend(null) }
      throw err
    } finally { pousse.current = false }
  }

  const garderBrouillon = () => agir(async () => {
    const { corpsLignes, autres, saisie, enPlus, bl, photos: nombre } = frais()
    const avant = lireLocal(nom)
    const photos = nombre ? { avis: 'Les photos ne sont pas gardées avec le brouillon.' } : {}
    if (!avant && brouillon && contenu(corpsLignes, autres, bl)
      === contenu(lignesDuBrouillon(brouillon), brouillon.autres, brouillon.numero_bon)) return photos
    const local = {
      le: makeOpId(), a: Date.now(), saisie: sansPhotos(saisie), bl, lignes: corpsLignes, autres,
      enPlus: enPlus.map((a) => ({ produit: a.produit, quantite: a.quantite, series: a.series, nom: nomAutre(a) })),
      brouillon: brouillon?.id ?? avant?.brouillon ?? null, lu: brouillon?.modifiee_le ?? avant?.lu ?? null,
      confirmees: donnees.confirmees, envois: avant?.envois ?? [], cles: avant?.cles ?? {},
    }
    if (!ecrireLocal(nom, local)) return { erreur: "La mémoire de l'appareil est pleine : rien n'a été gardé." }
    setAttend({ repris: false, le: local.le })
    return { ...photos, ...await mettreSurLaCommande(local, {}) }
  })

  // Écran ouvert et réseau là : la saisie gardée part, à la reprise, au retour du réseau, puis toutes les 30 s.
  const reprendre = useRef(null)
  useEffect(() => {
    reprendre.current = () => {
      const local = lireLocal(nom)
      if (!donnees?.bc || !local || local.refus || pousse.current || etat.encours || etat.fait || sansReseau()) return
      agir(() => mettreSurLaCommande(local, { auto: true, repris: attend?.repris }))
    }
  })
  const repris = attend?.repris ? attend.le : null
  useEffect(() => { if (repris) reprendre.current() }, [repris])
  const enAttente = Boolean(attend)
  useEffect(() => {
    if (!enAttente) return undefined
    const essayer = () => reprendre.current()
    window.addEventListener('online', essayer)
    const minuterie = setInterval(essayer, REPRISE)
    return () => { window.removeEventListener('online', essayer); clearInterval(minuterie) }
  }, [enAttente])

  return garderBrouillon
}
