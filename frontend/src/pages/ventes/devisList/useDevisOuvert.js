// Lot 8 (V-B-07, D-VENTES-7) — le devis ouvert À CÔTÉ de la liste. Il vit dans l'adresse : `?devis=<id>` le montre, au
// rechargement aussi (`?variantes=` et `?design3d=` ouvrent le même devis sur leur section). Ce crochet sait lequel
// est ouvert, quel est son rang, passe au voisin (même d'une page à l'autre), le ferme et rend le focus à sa rangée.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useDispatch } from 'react-redux'
import { devisInsere, devisPatched } from '../../../features/ventes/store/ventesSlice.js'
import ventesApi from '../../../api/ventesApi.js'

const PERSONNE = { devis: null, variantes: null, design3d: null }
const entier = (v) => (/^\d+$/.test(v ?? '') && Number(v) > 0 ? Number(v) : null)

// Les flèches gardent leur sens là où l'on tape, choisit ou tourne une vue.
const GARDE_SES_FLECHES = 'input, textarea, select, canvas, [contenteditable="true"], [role="tablist"], [role="radiogroup"], [role="toolbar"], [role="slider"], [role="application"]'
const PAR_DESSUS = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'

export const rangeeOuvrable = (id) => document.querySelector(`[data-devis-ouvrir="${id}"]`)
const focusDansLaListe = () => !!document.activeElement?.closest('.devis-liste')

// Au clavier : ← et → passent au voisin, ↑ et ↓ aussi depuis la liste, Échap ferme.
export function useClavier({ aller, fermer }) {
  const gestes = useRef({ aller, fermer })
  useEffect(() => { gestes.current = { aller, fermer } })
  useEffect(() => {
    const auClavier = (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      const cible = e.target instanceof Element ? e.target : document.body
      if (cible.closest(GARDE_SES_FLECHES) || document.querySelector(PAR_DESSUS)) return
      const dansLaListe = !!cible.closest('.devis-liste')
      const sens = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: dansLaListe && -1, ArrowDown: dansLaListe && 1 }[e.key]
      if (e.key === 'Escape') gestes.current.fermer()
      else if (sens) { e.preventDefault(); gestes.current.aller(sens) }
    }
    document.addEventListener('keydown', auClavier)
    return () => document.removeEventListener('keydown', auClavier)
  }, [])
}

/* Ouvrir ou fermer un devis refait les cellules de la liste, et le focus retombe sur la page. Fermé (Échap, croix,
   retour du téléphone), ou ouvert au clavier depuis la liste (`suivre`), il revient au nom de la rangée APRÈS le rendu. */
function useFocusRangee({ highlightId, loading, visibles }) {
  const ouvert = useRef(null)
  const attendu = useRef(null)
  useEffect(() => {
    if (!highlightId && ouvert.current) attendu.current = { id: ouvert.current, ferme: true }
    ouvert.current = highlightId
    const { id, ferme } = attendu.current ?? {}
    if (!id || (ferme ? highlightId : highlightId !== id)) return
    const nom = rangeeOuvrable(id)
    if (!nom || nom.closest('[inert]')) {
      if (!loading) attendu.current = null
      return
    }
    attendu.current = null
    const ailleurs = document.activeElement && document.activeElement !== document.body
    if (ailleurs && (ferme || !focusDansLaListe())) return
    if (ferme) nom.scrollIntoView?.({ block: 'nearest' })
    nom.focus({ preventScroll: true })
  }, [highlightId, loading, visibles])
  return useCallback((id) => { attendu.current = { id } }, [])
}

/* `devis` : la page servie ; `visibles` : ses rangées affichées ; `total` : le nombre servi par le serveur. */
export function useDevisOuvert({
  fiche, searchParams, ecrire, devis, visibles, loading, pageDejaServie, page, nbPages, taillePage, total,
}) {
  const dispatch = useDispatch()
  const highlightId = entier(searchParams.get('devis'))
    ?? (fiche ? null : entier(searchParams.get('variantes')) ?? entier(searchParams.get('design3d')))
  const [introuvableId, setIntrouvableId] = useState(null)
  // T4-X4-005 — un lien peut désigner un devis absent de la page : il y est posé en tête, sans rang.
  const [insereId, setInsereId] = useState(null)
  if (loading && insereId) setInsereId(null)

  const servis = insereId ? visibles.filter((d) => d.id !== insereId) : visibles
  const index = highlightId ? servis.findIndex((d) => d.id === highlightId) : -1
  // Le devis reste affiché pendant qu'une page se lit, ou quand un geste le sort de l'onglet : on garde sa dernière
  // lecture et sa place, d'où l'on passe encore au suivant.
  const present = highlightId ? devis.find((d) => d.id === highlightId) ?? null : null
  const [garde, setGarde] = useState(null)
  if (!highlightId) {
    if (garde) setGarde(null)
  } else if (present && (present !== garde?.source || (index >= 0 && index !== garde.index))) {
    const suite = garde?.source.id === present.id ? garde : null
    setGarde({
      source: present, index: index >= 0 ? index : suite?.index ?? -1,
      d: { ...suite?.d, ...present, detail_partiel: present.detail_partiel === true },
    })
  }
  const ouvert = !fiche && introuvableId !== highlightId && garde?.d.id === highlightId ? garde.d : null

  // ── La ligne légère de la liste ne dit pas tout : le devis ouvert est relu en entier, une fois par lecture de page.
  const [detailEchecId, setDetailEchecId] = useState(null)
  const demandes = useRef(new Set())
  const lireDetail = useCallback(async (ligne) => {
    if (ligne?.detail_partiel !== true) return ligne
    try {
      const { data } = await ventesApi.getDevisById(ligne.id)
      if (data?.id !== ligne.id) return null
      // La ligne porte aussi ce que le détail ne sert pas (ville, corrigé pas relu…) : on complète, on n'efface rien.
      const complet = { ...ligne, ...data, detail_partiel: false }
      dispatch(devisPatched(complet))
      return complet
    } catch {
      return null
    }
  }, [dispatch])
  const partiel = !fiche && present?.detail_partiel === true ? present : null
  useEffect(() => {
    if (!partiel || loading || demandes.current.has(partiel)) return
    demandes.current.add(partiel)
    lireDetail(partiel).then((complet) => setDetailEchecId(complet ? null : partiel.id))
  }, [partiel, loading, lireDetail])
  const relireDetail = () => { if (partiel) lireDetail(partiel).then((c) => setDetailEchecId(c ? null : partiel.id)) }

  // ── Passer au voisin. En bout de page, la page suivante se lit et son premier devis s'ouvre.
  const suivre = useFocusRangee({ highlightId, loading, visibles })
  const passage = useRef(null)
  const rechercheLien = useRef(null)
  // Ouvrir ajoute une étape à l'historique (le geste « retour » du téléphone ferme) ; passer au voisin la remplace.
  // La liste se resserre et refait ses cellules : qui était au clavier dans la liste y reste, sur la rangée ouverte.
  const montrer = useCallback((id, depuisListe = focusDansLaListe()) => {
    if (depuisListe && id !== highlightId) suivre(id)
    ecrire({ ...PERSONNE, devis: id }, { etape: !highlightId })
  }, [ecrire, highlightId, suivre])
  useEffect(() => {
    if (!highlightId || loading || !pageDejaServie) return
    const saut = passage.current
    if (saut) {
      if (saut.page !== page || !visibles.length || visibles[0].id === saut.tete) return
      passage.current = null
      montrer(visibles[saut.sens > 0 ? 0 : visibles.length - 1].id, saut.depuisListe)
      return
    }
    if (devis.some((d) => d.id === highlightId)) { rechercheLien.current = null; return }
    if (rechercheLien.current === highlightId) return
    rechercheLien.current = highlightId
    ventesApi.getDevisById(highlightId)
      .then((r) => {
        if (r?.data?.id !== highlightId) { setIntrouvableId(highlightId); return }
        setInsereId(highlightId)
        dispatch(devisInsere(r.data))
      })
      .catch(() => setIntrouvableId(highlightId))
  }, [highlightId, loading, pageDejaServie, devis, visibles, page, dispatch, montrer])

  // Sorti de la liste par un geste, le devis laisse sa place au suivant : le voisin de droite est à son ancien rang.
  const rang = garde?.index ?? -1
  const voisin = (sens) => (rang < 0 ? null : servis[sens < 0 ? rang - 1 : index >= 0 ? rang + 1 : rang] ?? null)
  const autrePage = (sens) => rang >= 0 && (sens < 0 ? page > 1 : page < nbPages)
  const peutAller = (sens) => !loading && (!!voisin(sens) || autrePage(sens))
  const aller = (sens) => {
    if (!peutAller(sens)) return
    const cible = voisin(sens)
    if (cible) { montrer(cible.id); return }
    passage.current = { page: page + sens, sens, tete: visibles[0]?.id, depuisListe: focusDansLaListe() }
    ecrire({ page: page + sens })
  }

  const fermer = () => {
    passage.current = null
    ecrire(PERSONNE)
  }

  // QX12 — une seule fois par devis ouvert, sa rangée vient à l'écran ; une relecture ne redéplace rien.
  const defile = useRef(null)
  useEffect(() => {
    if (!highlightId) defile.current = null
    if (!highlightId || loading || defile.current === highlightId) return
    const row = document.getElementById(`devis-row-${highlightId}`)
    if (!row) return
    defile.current = highlightId
    row.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
  }, [highlightId, loading, devis])

  return {
    highlightId, introuvableId, ouvert, montrer, fermer, aller, peutAller, lireDetail, relireDetail,
    detailEchec: !!partiel && detailEchecId === highlightId,
    position: index >= 0 && total != null ? { rang: (page - 1) * taillePage + index + 1, total } : null,
  }
}
