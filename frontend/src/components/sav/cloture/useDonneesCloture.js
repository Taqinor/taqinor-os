// Lectures de l'écran de clôture : référentiels, produits, interventions.
import { useEffect, useState } from 'react'
import savApi from '../../../api/savApi'
import stockApi from '../../../api/stockApi'
import installationsApi from '../../../api/installationsApi'
import { lireToutesLesPages } from '../../../utils/fetchAllPages'

const lignes = (r) => r.data?.results ?? r.data ?? []

export function useReferentiels() {
  const [etat, setEtat] = useState({ causes: [], remedes: [], erreur: null })
  useEffect(() => {
    let vivant = true
    Promise.all([savApi.getCausesDefaillance(), savApi.getRemedesDefaillance()])
      .then(([c, r]) => { if (vivant) setEtat({ causes: lignes(c), remedes: lignes(r), erreur: null }) })
      .catch(() => {
        if (vivant) {
          setEtat({ causes: [], remedes: [], erreur: 'Référentiels cause/remède indisponibles pour le moment.' })
        }
      })
    return () => { vivant = false }
  }, [])
  return etat
}

// Pièces compatibles avec l'équipement d'abord, puis le reste du catalogue.
export function useProduits(ticketId, actif) {
  const [produits, setProduits] = useState([])
  useEffect(() => {
    if (!actif) return undefined
    let vivant = true
    const compatibles = Promise.resolve(savApi.getPiecesCompatibles?.(ticketId))
      .then((r) => (r?.data?.results ?? []).map((p) => (
        { id: String(p.piece_id), nom: p.nom, sku: p.sku, compatible: true })))
      .catch(() => [])
    const catalogue = lireToutesLesPages((params) => stockApi.getProduits(params))
      .then((liste) => liste.map((p) => ({ id: String(p.id), nom: p.nom, sku: p.sku })))
      .catch(() => [])
    Promise.all([compatibles, catalogue]).then(([c, tous]) => {
      if (vivant) setProduits([...c, ...tous.filter((p) => !c.some((x) => x.id === p.id))])
    })
    return () => { vivant = false }
  }, [ticketId, actif])
  return produits
}

// Le compte rendu vit sur l'intervention (`compte_rendu`) ; sans intervention
// lisible (droit absent, lecture en échec), il part en note sur le ticket.
export function useInterventions(ticketId, actif) {
  const [etat, setEtat] = useState({ chargees: !actif, illisibles: false, liste: [] })
  useEffect(() => {
    if (!actif) return undefined
    let vivant = true
    lireToutesLesPages((params) => installationsApi.getInterventions({ ticket: ticketId, ...params }))
      .then((liste) => {
        if (vivant) setEtat({ chargees: true, illisibles: false, liste: [...liste].sort((a, b) => b.id - a.id) })
      })
      .catch(() => { if (vivant) setEtat({ chargees: true, illisibles: true, liste: [] }) })
    return () => { vivant = false }
  }, [ticketId, actif])
  return etat
}

// D9 / XS-F8 — les alarmes non résolues liées au ticket (case de clôture).
export function useAlarmesOuvertes(ticketId, actif) {
  const [alarmes, setAlarmes] = useState([])
  useEffect(() => {
    if (!actif) return undefined
    let vivant = true
    Promise.resolve()
      .then(() => savApi.getAlarmesDuTicket(ticketId))
      .then((r) => { if (vivant) setAlarmes(Array.isArray(r.data) ? r.data : []) })
      .catch(() => {})
    return () => { vivant = false }
  }, [ticketId, actif])
  return alarmes
}
