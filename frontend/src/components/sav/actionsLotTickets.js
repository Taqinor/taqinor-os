// XS-S11 — actions groupées de la liste : techniciens affectables et échecs
// nommés par référence (jamais un simple compteur).
import { useEffect, useMemo, useState } from 'react'
import api from '../../api/axios'
import savApi from '../../api/savApi'
import { useCanListUsers } from '../../hooks/useHasPermission'
import { toast } from '../../ui'
import { lireToutesLesPages } from '../../utils/fetchAllPages'
import { parseBulkResult } from '../../pages/sav/ticketsLogique'
import { techniciensPossibles } from './techniciens'
import { messagesDuLot } from './messagesRendezVous'

// Repli : les techniciens déjà affectés aux tickets chargés.
function techniciensDesTickets(items) {
  const parId = new Map()
  for (const it of items) {
    if (it.technicien_responsable && it.technicien_nom) {
      parId.set(String(it.technicien_responsable), it.technicien_nom)
    }
  }
  return [...parId].map(([id, label]) => ({ id, label }))
}

/** Tous les collaborateurs actifs si l'appelant a le droit de les lister, sinon le repli. */
export function useTechniciensAffectables(items) {
  const peutLister = useCanListUsers()
  const [comptes, setComptes] = useState([])
  useEffect(() => {
    if (!peutLister) return undefined
    let actif = true
    lireToutesLesPages((params) => api.get('/users/', { params }))
      .then((lus) => { if (actif) setComptes(lus) })
      .catch(() => { /* repli sur les techniciens des tickets */ })
    return () => { actif = false }
  }, [peutLister])
  return useMemo(() => {
    const actifs = techniciensPossibles(comptes)
      .map((u) => ({ id: String(u.id), label: u.username }))
    const liste = actifs.length ? actifs : techniciensDesTickets(items)
    return liste.sort((a, b) => a.label.localeCompare(b.label, 'fr'))
  }, [comptes, items])
}

function annoncerLot(echecs, lignes, total) {
  if (!echecs.length) { toast.success('Tickets mis à jour'); return true }
  const references = new Map(lignes.map((l) => [String(l.id), l.reference]))
  const nom = (id) => references.get(String(id)) ?? `ticket n° ${id}`
  const noms = [...new Set(echecs.map((e) => nom(e.id)))]
  toast.error(`${noms.length} ticket(s) sur ${total} non mis à jour : ${noms.join(', ')}.`, {
    description: echecs.map((e) => `${nom(e.id)} : ${e.raison ?? 'refusé.'}`).join(' '),
    duration: 12000,
  })
  return false
}

/** Applique une suite d'opérations `[operation, extra]` au lot sélectionné puis
    annonce le résultat. Rend `true` quand aucun ticket n'a échoué. */
export async function appliquerLot(ids, lignes, operations, surMessages) {
  const echecs = []
  for (const [operation, extra] of operations) {
    try {
      const { data } = await savApi.actionsGroupeesTickets(ids, operation, extra)
      echecs.push(...parseBulkResult(data).echecs)
    } catch {
      echecs.push(...ids.map((id) => ({ id, raison: 'Mise à jour groupée impossible.' })))
    }
  }
  surMessages?.(messagesDuLot(lignes, operations, echecs)) // D18
  return annoncerLot(echecs, lignes, ids.length)
}
