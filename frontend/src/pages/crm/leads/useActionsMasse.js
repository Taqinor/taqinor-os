/* Sélection multiple et actions en masse de la page des leads. */
import { useEffect, useMemo, useState, useCallback } from 'react'
import { useDispatch } from 'react-redux'
import { ecrireLeads, leadsRetires, updateLead } from '../../../features/crm/store/crmSlice'
import { COLD_STAGE, STAGE_LABELS, isSortieSigne } from '../../../features/crm/stages'
import annulerEtape from '../../../features/crm/signesListe/annulerEtape'
import { refusEtape } from '../../../features/crm/raisonsFroid'
import { useConfirmDialog } from '../../../ui/confirm'
import crmApi from '../../../api/crmApi'
import { downloadBlobInGesture } from '../../../utils/downloadBlob'
import {
  toggleId, toggleAll, pruneSelection, bulkResultMessage, rejouerSautsPasseOutre,
} from '../../../features/crm/bulk'
import { avecPasseOutre, CHAMP_MOTIF_PASSE_OUTRE, demanderPasseOutre } from '../../../lib/passeOutre'
import { toastWithUndo, toastError } from '../../../lib/toast'

// Échap revient d'abord à la fenêtre ouverte (critique Fable LB #6) : un
// dialogue, menu ou popover Radix pose `defaultPrevented` en se fermant, ou vit
// encore dans [data-state="open"]. La page n'agit (plein écran, sélection) que
// si rien de tel ne le consomme.
export function echapDejaPris(e) {
  return e.defaultPrevented || Boolean(document.querySelector(
    '[role="dialog"][data-state="open"], [role="menu"][data-state="open"], [data-radix-popper-content-wrapper]',
  ))
}

// L5F-306 — « Annuler » d'un déplacement en masse : une écriture par fiche
// (chacune vers SON étape d'avant), 3 à la fois ; rend le nombre de refus.
async function remettreEtapes(dispatch, fiches) {
  const file = [...fiches]
  let refus = 0
  const suivant = async () => {
    while (file.length) {
      const { id, stage } = file.shift()
      try {
        await dispatch(updateLead({ id, data: { stage, undo: true } })).unwrap()
      } catch { refus += 1 }
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, fiches.length) }, suivant))
  return refus
}

// `annonces` : les leads que l'écran courant annonce (« Exporter ») ; la
// sélection, elle, suit `filtered`.
export default function useActionsMasse({ leads, filtered, annonces = filtered }) {
  const dispatch = useDispatch()
  const { confirm } = useConfirmDialog()

  // ── Sélection multiple (actions en masse, T3) ───────────────────────────
  const [selected, setSelected] = useState(() => new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkMsg, setBulkMsg] = useState(null)
  // WIR229/FG33 — file de liens wa.me pré-remplis (jamais un envoi auto : la
  // commerciale ouvre chaque lien un par un depuis cette liste).
  const [waQueue, setWaQueue] = useState(null)
  // ERR-CADV-WA-MOTIF (CADV10) — les leads écartés de la file, avec le motif du serveur.
  const [waSkipped, setWaSkipped] = useState([])

  // Le bilan d'une action en masse disparaît après quelques secondes.
  useEffect(() => {
    if (!bulkMsg) return undefined
    const t = setTimeout(() => setBulkMsg(null), 8000)
    return () => clearTimeout(t)
  }, [bulkMsg])

  // Sélection effective : on ignore (sans muter l'état `selected`) les leads
  // disparus après un refetch OU masqués par un filtre. Dérivé → pas d'effet
  // ni de rendu en cascade.
  // LB8 — bug recon2-03 #6 : élaguait contre `leads` (TOUS les leads chargés,
  // filtre ou pas) — un lead sélectionné puis masqué par un filtre restait
  // bulk-actionnable EN INVISIBLE (la barre bulk agissait sur un lead que
  // l'utilisateur ne voyait plus à l'écran). Élague désormais contre
  // `filtered` (blueprint I5) : `selected` (l'état brut) N'EST PAS touché —
  // retirer le filtre fait réapparaître naturellement les leads déjà cochés.
  const visibleSelected = useMemo(
    () => pruneSelection(selected, filtered.map((l) => l.id)),
    [selected, filtered],
  )

  // Au moins un lead archivé dans la sélection ? Sert à griser « Restaurer »
  // (sans effet en vue « Actifs » où aucun lead n'est archivé).
  const hasArchivedSelected = useMemo(
    () => leads.some((l) => visibleSelected.has(l.id) && l.is_archived),
    [leads, visibleSelected],
  )

  // LB6 — useCallback : passées à CHAQUE carte/ligne via viewProps ;
  // `setSelected` (useState) est stable par définition, `[]` suffit (bug #4).
  const onToggleSelect = useCallback((id) => setSelected((s) => toggleId(s, id)), [])
  const onToggleAll = useCallback(
    (visibleIds) => setSelected((s) => toggleAll(s, visibleIds)),
    [],
  )
  // LB25 — useCallback : référence stable pour le raccourci Échap ci-dessous
  // (barre bulk flottante) sans le ré-abonner à chaque rendu.
  const clearSelection = useCallback(() => setSelected(new Set()), [])
  // LB25 — barre bulk FLOTTANTE (blueprint D5) : Échap la ferme, même geste
  // que le bouton « Effacer » — n'écoute que tant qu'une sélection existe
  // (jamais de listener global superflu sur le reste de la page).
  useEffect(() => {
    if (visibleSelected.size === 0) return undefined
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return
      if (echapDejaPris(e)) return
      clearSelection()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [visibleSelected.size, clearSelection])

  // Action en masse : la règle métier (funnel, garde-fous, Historique) vit
  // côté serveur. On rafraîchit, on affiche le bilan et on garde la sélection
  // (élaguée aux leads encore présents par l'effet ci-dessus).
  // Passe-outre du directeur — archiver un lead signé dont la vente a une
  // suite : ses sauts marqués se proposent, puis se rejouent avec l'en-tête.
  // Chaque envoi, réussi ou refusé, finit par la relecture de ses leads ; les supprimés sortent sans être lus.
  const ecrireEnMasse = (ids, action, envoyer) => dispatch(ecrireLeads(ids, envoyer, {
    deplace: ['archive', 'unarchive', 'delete'].includes(action),
    aRelire: ({ data }) => {
      if (action !== 'delete') return ids
      const sautes = (data?.skipped ?? []).map((s) => s.id)
      dispatch(leadsRetires(ids.filter((id) => !sautes.includes(id))))
      return sautes
    },
  }))
  const bilanLot = (action, data) => (action === 'archive'
    ? rejouerSautsPasseOutre(data, {
      demander: demanderPasseOutre,
      // Le motif, facultatif, part dans le corps s'il est écrit (décision du 25/12/2026).
      relancer: async (sautes, motif) => (await ecrireEnMasse(sautes, action, () => crmApi.bulkLeads(
        { ids: sautes, action, ...(motif ? { [CHAMP_MOTIF_PASSE_OUTRE]: motif } : {}) }, avecPasseOutre()))).data,
    })
    : data)
  // Après un déplacement : les fiches écartées par le serveur et les sorties de
  // « Signé » (irréversibles) ne sont pas remises.
  const offrirAnnulation = (avant, vers, sautes) => {
    const deplacees = avant.filter((l) => !sautes.has(l.id) && l.stage !== vers)
    const aRemettre = deplacees.filter((l) => !isSortieSigne(l.stage, vers))
    const total = aRemettre.length
    if (!total) return
    annulerEtape({
      de: aRemettre[0].stage,
      vers,
      message: total > 1 ? `${total} fiches passées à ${STAGE_LABELS[vers] ?? vers}` : undefined,
      description: total < deplacees.length ? 'La sortie de « Signé » ne s\'annule pas.' : undefined,
      onUndo: async () => {
        setBulkMsg(null)  // « N mis à jour » n'est plus vrai
        const refus = await remettreEtapes(dispatch, aRemettre)
        if (!refus) return
        toastError(total === 1
          ? 'La fiche n\'a pas pu être remise à son étape.'
          : `${refus} fiche${refus > 1 ? 's' : ''} sur ${total} ${refus > 1
            ? 'n\'ont pas pu être remises à leur étape.' : 'n\'a pas pu être remise à son étape.'}`)
      },
    })
  }
  // L5F-308 — toute la mise au Froid refusée : les motifs du serveur (sinon `null`).
  const refusFroid = (params, data) => (
    params.parc_raison && data?.skipped?.length && !data.updated && !data.unchanged
      // Le serveur donne sa phrase par champ (`erreurs.parc_raison`) ; sinon celles des fiches.
      ? (data.erreurs?.parc_raison?.length ? data.erreurs.parc_raison
        : [...new Set(data.skipped.map((s) => s.reason))]) : null)
  const runBulk = async (action, params = {}) => {
    if (!visibleSelected.size) return
    const ids = [...visibleSelected]
    // L5F-306 — l'étape de chaque fiche AVANT l'envoi.
    const avant = action === 'set_stage'
      ? leads.filter((l) => visibleSelected.has(l.id)).map(({ id, stage }) => ({ id, stage }))
      : []
    // En masse, le serveur ne laisse quitter « Signé » que vers le Froid.
    const signes = params.stage === COLD_STAGE
      ? avant.filter((l) => isSortieSigne(l.stage, params.stage)).length : 0
    if (signes && !(await confirm({
      title: `Passer ${signes > 1 ? `${signes} fiches` : '1 fiche'} de « Signé » à « ${STAGE_LABELS[COLD_STAGE]} » ?`,
      description: 'Le devis accepté repassera en « Envoyé » et le chantier créé à la signature '
        + 'sera annulé. Cette sortie ne pourra pas être annulée. Continuer ?',
      confirmLabel: 'Ramener',
      cancelLabel: 'Annuler',
      destructive: false,
    }))) return
    setBulkBusy(true)
    try {
      const envoyer = () => crmApi.bulkLeads({ ids, action, ...params })
      const { data } = await (action === 'prepare_whatsapp' ? envoyer() : ecrireEnMasse(ids, action, envoyer))
      // WIR229/FG33 — `prepare_whatsapp` ne modifie rien côté serveur : il
      // renvoie une file de liens wa.me à ouvrir un par un, jamais un bilan
      // de mise à jour (le bandeau `bulkMsg` habituel n'a pas de sens ici).
      if (action === 'prepare_whatsapp') {
        // L5F-069 — chaque lien garde son modèle : l'ouvrir écrit « Discussion ouverte ».
        setWaQueue((data?.queue ?? []).map((q) => ({ ...q, modele: Number(params.template_id) })))
        setWaSkipped(data?.skipped ?? [])
        return
      }
      const motifs = refusFroid(params, data)
      if (motifs) return motifs
      const bilan = await bilanLot(action, data)
      setBulkMsg(bulkResultMessage(bilan))
      if (action === 'set_stage') {
        offrirAnnulation(avant, params.stage, new Set((data?.skipped ?? []).map((s) => s.id)))
      }
      // VX95 — archivage en masse déjà commis serveur : « Annuler » relance
      // l'action inverse (unarchive) sur le même lot d'ids.
      if (action === 'archive' || action === 'unarchive') {
        const reverse = action === 'archive' ? 'unarchive' : 'archive'
        toastWithUndo({
          message: action === 'archive' ? 'Leads archivés.' : 'Leads restaurés.',
          onUndo: async () => {
            setBulkMsg(null)
            try {
              await ecrireEnMasse(ids, reverse, () => crmApi.bulkLeads({ ids, action: reverse }))
            } catch { toastError('Annulation impossible.') }
          },
        })
      }
    } catch (err) {
      const refus = params.parc_raison ? refusEtape(err?.response?.data) : ''
      if (refus) return [refus]
      setBulkMsg(err?.response?.data?.detail
        ?? "L'action en masse a échoué — réessayez.")
    } finally {
      setBulkBusy(false)
    }
  }

  // LB7 — même signal que exportFiltered (toastError FR, I8) : au lieu du
  // bandeau `bulkMsg` local (une bannière pensée pour le BILAN d'une action
  // en masse déjà commise, pas pour un échec réseau).
  const exportSelection = async () => {
    if (!visibleSelected.size) return
    const pending = downloadBlobInGesture()
    setBulkBusy(true)
    try {
      const res = await crmApi.exportLeadsXlsx([...visibleSelected])
      pending.deliver(new Blob([res.data]), 'leads.xlsx')
    } catch {
      toastError('Export indisponible — réessayez.')
    } finally {
      setBulkBusy(false)
    }
  }

  // Export Excel de la liste filtrée courante (T9) — respecte les filtres.
  // VX172 — geste ouvert AVANT le premier `await` (voir downloadBlob.js).
  // LB7 — bug recon2-03 #11 : catch silencieux (`/* ignore */`), l'export
  // échouait sans AUCUN signal visible. toastError FR désormais (I8).
  const exportFiltered = async () => {
    const ids = annonces.map((l) => l.id)
    if (!ids.length) return
    const pending = downloadBlobInGesture()
    try {
      const res = await crmApi.exportLeadsXlsx(ids)
      pending.deliver(new Blob([res.data]), 'leads.xlsx')
    } catch {
      toastError('Export indisponible — réessayez.')
    }
  }

  return {
    visibleSelected, hasArchivedSelected, onToggleSelect, onToggleAll, clearSelection,
    runBulk, exportSelection, exportFiltered, bulkBusy, bulkMsg, setBulkMsg,
    waQueue, setWaQueue, waSkipped, setWaSkipped,
  }
}
