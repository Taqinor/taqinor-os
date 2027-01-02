import { createElement, useCallback, useMemo, useRef, useState } from 'react'

import { annulerGeste, creerProjet, listerTousLesProjets, traiterLot } from '../../../api/tachesApi'
import { frenchError } from '../../../lib/frenchError'
import { estEnLigne } from './enLigne'
import { annoncer, proposerAnnuler } from './gestes'
import { accord, jourCourt } from './textes'
import SelecteurQuand from '../ui/SelecteurQuand'
import { signalerEcrite } from './fiche'
import { versionsVues } from './versions'

/* ============================================================================
   TT-103 — la sélection multiple, la même sur Aujourd'hui, À trier et un projet : l'état, le lot
   (`taches/lot/`, un seul geste, un seul « Annuler ») et, pour les listes, la barre Déplacer · Quand · Terminer.
   ========================================================================== */

const PREFIXE = 'tache:'
const estTache = (item) => (item.type ?? 'tache') === 'tache'
const cleDe = (item) => `${item.type ?? 'tache'}:${item.id}`
const vide = () => ({ actif: false, ids: new Set() })

/** Le toast d'un lot, au nombre de tâches réellement traitées. */
function messageLot(action, valeurs, n, { jour, projet }) {
  if (action === 'deplacer') return `${accord(n, 'déplacée')} dans « ${projet ?? 'ce projet'} »`
  if (action === 'planifier') {
    if (valeurs?.quelque_jour) return `${n} pour plus tard`
    return valeurs?.jour_prevu ? `Prévues ${jourCourt(valeurs.jour_prevu, jour)}` : accord(n, 'sans jour', 'sans jour')
  }
  return accord(n, { terminer: 'faite', abandonner: 'abandonnée', supprimer: 'supprimée' }[action] ?? 'modifiée')
}

/**
 * L'état de la sélection et le lot. `poser(appliquees)` met l'écran à jour et rend `annuler(gesteId)`.
 * `selection` porte aussi `toutChoisir(items)` (les tâches seulement).
 */
export function useSelectionLot() {
  const [etat, setEtat] = useState(vide)
  const vues = useRef(new Map()) // CONC — la version affichée au moment où la ligne est cochée
  const selectionner = useCallback((item) => {
    vues.current.set(item.id, item.lock_version)
    setEtat((avant) => {
      const ids = new Set(avant.ids)
      if (!ids.delete(cleDe(item))) ids.add(cleDe(item))
      return { actif: true, ids }
    })
  }, [])
  const toutChoisir = useCallback((items) => {
    items.filter(estTache).forEach((t) => vues.current.set(t.id, t.lock_version))
    setEtat({ actif: true, ids: new Set(items.filter(estTache).map(cleDe)) })
  }, [])
  const quitter = useCallback(() => setEtat(vide()), [])
  const basculer = useCallback(() => setEtat((s) => ({ actif: !s.actif, ids: new Set() })), [])
  const selection = useMemo(() => ({ ...etat, toutChoisir }), [etat, toutChoisir])

  const lot = useCallback(async (action, valeurs = null, { poser, jour, projet } = {}) => {
    if (!estEnLigne()) { annoncer('Possible une fois connecté'); return }
    const ids = [...etat.ids].filter((cle) => cle.startsWith(PREFIXE)).map((cle) => Number(cle.slice(PREFIXE.length)))
    if (ids.length === 0) return
    try {
      const { data } = await traiterLot({ ids, action, ...(valeurs ? { valeurs } : {}),
        ...versionsVues(ids.map((id) => ({ id, lock_version: vues.current.get(id) }))) })
      const appliquees = new Set(data.appliquees ?? [])
      const annuler = poser?.(appliquees, data.versions ?? {})
      quitter()
      proposerAnnuler({
        message: messageLot(action, valeurs, appliquees.size, { jour, projet }),
        onAnnuler: data.geste_id && annuler ? () => annuler(data.geste_id) : undefined,
      })
      if ((data.refusees ?? []).length > 0) {
        annoncer(accord(data.refusees.length, 'tâche refusée', 'tâches refusées'))
        signalerEcrite() // les listes se relisent
      }
    } catch (err) {
      annoncer(frenchError(err))
    }
  }, [etat, quitter])

  return { selection, selectionner, quitter, basculer, lot }
}

const ACTIONS_LISTE = [
  { code: 'deplacer', libelle: 'Déplacer' }, { code: 'planifier', libelle: 'Quand' }, { code: 'terminer', libelle: 'Terminer' },
]

/** La liste des projets et la création, lues à la première demande. */
function useProjetsDuLot() {
  const [projets, setProjets] = useState(null)
  const charger = () => {
    if (!projets) listerTousLesProjets().then(setProjets).catch((err) => annoncer(frenchError(err)))
  }
  const creer = async (nom) => {
    try {
      const { data } = await creerProjet({ nom }, { erreurSousLeChamp: true })
      const cree = data?.projet ?? data
      setProjets((liste) => [...(liste ?? []), cree])
      return cree
    } catch (err) {
      annoncer(frenchError(err))
      return null
    }
  }
  return { projets, charger, creer }
}

/**
 * La sélection d'une LISTE (À trier, un projet) : la barre et ses deux feuilles. `poser(appliquees, action, valeurs)`
 * met la liste à jour et rend `relire()`, appelée après « Annuler ».
 */
export function useLotDeListe({ aujourdhui, poser }) {
  const sel = useSelectionLot()
  const { projets, charger, creer } = useProjetsDuLot()
  const [demande, setDemande] = useState(null)
  const fermer = () => setDemande(null)
  const appliquer = (action, valeurs, projet) => {
    fermer()
    return sel.lot(action, valeurs, {
      jour: aujourdhui,
      projet,
      poser: (appliquees) => {
        const relire = poser(appliquees, action, valeurs)
        return async (gesteId) => { await annulerGeste(gesteId); await relire() }
      },
    })
  }
  const vers = (projet) => { if (projet) appliquer('deplacer', { projet_id: projet.id }, projet.nom) }
  const surBarre = (code) => {
    if (code === 'terminer') { appliquer('terminer'); return }
    setDemande(code)
    if (code === 'deplacer') charger()
  }
  return {
    ...sel,
    ouvert: demande !== null,
    barre: sel.selection.actif
      ? { n: sel.selection.ids.size, actions: ACTIONS_LISTE, onAction: surBarre, onFermer: sel.quitter } : null,
    feuille: demande === 'planifier' ? {
      ouverte: true, onFermer: fermer, titre: 'Quand ?',
      children: createElement(SelecteurQuand, {
        aujourdhui,
        onChoisir: (q) => appliquer('planifier', q.quelque_jour ? { quelque_jour: true } : { jour_prevu: q.jour_prevu }),
      }),
    } : null,
    selecteurProjet: demande === 'deplacer' ? {
      ouverte: true, onFermer: fermer, titre: 'Changer de projet', projets: projets ?? [], chargement: projets === null,
      sansProjet: false,
      onChoisir: (id) => vers((projets ?? []).find((p) => p.id === id)),
      onNouveau: async (nom) => { fermer(); vers(await creer(nom)) },
    } : null,
  }
}

/** La prop `selection` d'une ligne de tâche. */
export const choixDe = ({ selection, selectionner }, item) => (selection.actif && estTache(item)
  ? { actif: true, selectionnee: selection.ids.has(cleDe(item)), onBasculer: () => selectionner(item) }
  : null)
