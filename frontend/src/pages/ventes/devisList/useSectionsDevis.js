// Lot 8 (V-B-07) — ce qui s'ouvre DANS un devis : versions, historique et notes, lecture du client, toiture 3D,
// paiements, conception électrique, étude. Une section ouverte appartient à un devis. Dans la liste, l'ouvrir ouvre
// aussi le panneau de ce devis (`montrer`) ; sur la fiche, elle se déplie sous la ligne.
import { useEffect, useRef, useState } from 'react'
import { toast } from '../../../ui'
import ventesApi from '../../../api/ventesApi.js'
import { frenchError } from './devisListHelpers.js'

const AUCUNE_VARIANTE = { id: null, rows: [], loading: false, error: false }

/* WIR225 — la comparaison des variantes est servie par le SERVEUR (`getVariantes`), seul à connaître le groupe entier :
   une chaîne reconstruite à partir des devis chargés perdait ceux d'une autre page. */
function useVersions(searchParams, montrer) {
  // QG10 — `?variantes=<id>` ouvre la comparaison au montage.
  const [versionsOpenId, setVersionsOpenId] = useState(() => {
    const v = searchParams.get('variantes')
    return v ? Number(v) : null
  })
  const [variantesEtat, setVariantesEtat] = useState(AUCUNE_VARIANTE)
  const demande = useRef(null)
  const charger = (id) => {
    demande.current = id
    if (id == null) { setVariantesEtat(AUCUNE_VARIANTE); return }
    setVariantesEtat({ id, rows: [], loading: true, error: false })
    const poser = (etat) => { if (demande.current === id) setVariantesEtat({ id, rows: [], loading: false, error: false, ...etat }) }
    ventesApi.getVariantes(id)
      .then((r) => poser({ rows: Array.isArray(r.data) ? r.data : (r.data?.results ?? []) }))
      .catch(() => poser({ error: true }))
  }
  const ouvrirVersions = (id) => {
    setVersionsOpenId(id)
    charger(id)
    if (id != null) montrer(id)
  }
  useEffect(() => {
    if (versionsOpenId == null) return undefined
    // Déféré d'un tick : jamais un `setState` synchrone dans un effet ; annulé au démontage.
    const tick = setTimeout(() => charger(versionsOpenId), 0)
    return () => clearTimeout(tick)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- chargement du lien profond ?variantes= au montage uniquement (D-ENF22)
  }, [])
  return {
    versionsOpenId, setVersionsOpenId, variantesEtat, ouvrirVersions,
    basculerVersions: (id) => ouvrirVersions(versionsOpenId === id ? null : id),
  }
}

/* VX97 — journal des changements (qui, quand, ancien → nouveau ; jamais `prix_achat`). WIR274 — et une note écrite à la
   main, réservée au palier responsable comme la garde du serveur. Le fil est relu du serveur, jamais complété ici. */
function useHistorique(role, montrer) {
  const [histoOpenId, setHistoOpenId] = useState(null)
  const [histoCache, setHistoCache] = useState({}) // id → entrées
  const [histoLoadingId, setHistoLoadingId] = useState(null)
  const [noteBrouillon, setNoteBrouillon] = useState({}) // id → texte
  const [noteBusyId, setNoteBusyId] = useState(null)
  const recharger = (id) => {
    setHistoLoadingId(id)
    return ventesApi.historiqueDevis(id)
      .then(res => setHistoCache(c => ({ ...c, [id]: res.data || [] })))
      .catch(() => setHistoCache(c => ({ ...c, [id]: c[id] ?? [] })))
      .finally(() => setHistoLoadingId(l => (l === id ? null : l)))
  }
  const ecrireNote = (id, texte) => setNoteBrouillon(b => ({ ...b, [id]: texte }))
  return {
    histoOpenId, setHistoOpenId, histoCache, histoLoadingId, noteBrouillon, noteBusyId, ecrireNote,
    peutNoter: ['admin', 'responsable'].includes(role),
    toggleHistorique: (id) => {
      if (histoOpenId === id) { setHistoOpenId(null); return }
      setHistoOpenId(id)
      montrer(id)
      if (histoCache[id] === undefined) recharger(id)
    },
    publierNote: async (id) => {
      const texte = (noteBrouillon[id] || '').trim()
      if (!texte) return
      setNoteBusyId(id)
      try {
        await ventesApi.noterDevis(id, texte)
        ecrireNote(id, '')
        await recharger(id)
      } catch (err) {
        toast.error(frenchError(err, "La note n'a pas pu être ajoutée."))
      } finally {
        setNoteBusyId(null)
      }
    },
  }
}

/* ANALYT1 — « Lecture par le client » : chargée seulement pour un rôle responsable ou admin, le périmètre du serveur. */
function useLecture(canSeeLectureClient, montrer) {
  const [suiviOpenId, setSuiviOpenId] = useState(null)
  const [lectureClientCache, setLectureClientCache] = useState({})
  return {
    suiviOpenId, setSuiviOpenId, lectureClientCache, canSeeLectureClient,
    toggleSuiviPartage: (id) => {
      if (suiviOpenId === id) { setSuiviOpenId(null); return }
      setSuiviOpenId(id)
      montrer(id)
      if (!canSeeLectureClient || lectureClientCache[id] !== undefined) return
      const poser = (lecture) => setLectureClientCache(c => ({ ...c, [id]: lecture }))
      ventesApi.getLectureClientDevis(id).then(res => poser(res.data || null)).catch(() => poser(null))
    },
  }
}

export function useSectionsDevis({ fiche, searchParams, ouvertId, montrer, devis, lireDetail, role, canSeeLectureClient }) {
  const aCote = (id) => { if (!fiche) montrer(id) }
  const { setVersionsOpenId, ...versions } = useVersions(searchParams, aCote)
  const historique = useHistorique(role, aCote)
  const lecture = useLecture(canSeeLectureClient, aCote)
  // QG11 — toiture (`?design3d=<id>` l'ouvre au montage) ; VNT79 — la vente ; PV43, PV76 — conception et étude.
  const [roofOpenId, setRoof] = useState(() => {
    const r = searchParams.get('design3d')
    return r ? Number(r) : null
  })
  const [panneauVenteOpenId, setVente] = useState(null)
  const [conceptionOpenId, setConception] = useState(null)
  const [etudeOpenId, setEtude] = useState(null)
  // Un autre devis est ouvert, ou plus aucun (croix, retour du téléphone, autre page) : ses sections se ferment.
  const [vu, setVu] = useState(ouvertId)
  if (!fiche && vu !== ouvertId) {
    setVu(ouvertId)
    const posers = [setVersionsOpenId, historique.setHistoOpenId, lecture.setSuiviOpenId, setRoof, setVente, setConception, setEtude]
    for (const poser of posers) poser((id) => (id === ouvertId ? id : null))
  }
  const ouvrir = (poser) => (id) => { poser(id); if (id != null) aCote(id) }

  // Le plan de toiture et l'étude lisent le devis COMPLET. Un échec referme la section et le dit, sans boucle.
  const demande = useRef(new Set())
  useEffect(() => {
    for (const id of [roofOpenId, etudeOpenId]) {
      const ligne = id != null ? devis.find(x => x.id === id) : null
      if (ligne?.detail_partiel !== true || demande.current.has(id)) continue
      demande.current.add(id)
      lireDetail(ligne).then((complet) => {
        demande.current.delete(id)
        if (complet) return
        if (roofOpenId === id) setRoof(null)
        if (etudeOpenId === id) setEtude(null)
        toast.error('Ce devis n’a pas pu être lu — rouvrez le panneau pour réessayer.')
      })
    }
  }, [roofOpenId, etudeOpenId, devis, lireDetail])

  return {
    ...versions, ...historique, ...lecture,
    roofOpenId, setRoofOpenId: ouvrir(setRoof), panneauVenteOpenId, setPanneauVenteOpenId: ouvrir(setVente),
    conceptionOpenId, setConceptionOpenId: ouvrir(setConception), etudeOpenId, setEtudeOpenId: ouvrir(setEtude),
  }
}
