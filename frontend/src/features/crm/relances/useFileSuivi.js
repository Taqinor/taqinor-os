import { useEffect, useState } from 'react'
import crmApi from '../../../api/crmApi'
import { traiterGesteTouche } from './refusGeste'
import { toastError } from '../../../lib/toast'
import { fusionnerFile } from './fusionSuivi'
import { aujourdhuiCasa } from './datesSuivi'

/** La logique de la file « À faire aujourd'hui » : lecture des touches dues et
 *  gestes qui écrivent. L'affichage reste dans `RelancesDuJourWidget.jsx`. */
export default function useFileSuivi({ onChange, rafraichir }) {
  // COCKPIT-CONTRÔLE — un geste réussi de la file change ce que dit le « Contrôle du
  // suivi » voisin (un retard traité, un premier contact posé…) : la page le relit.
  // `onChange` est facultatif (le widget vit aussi seul) et n'est appelé QUE sur un
  // geste qui a réellement écrit côté serveur.
  const signaler = () => { if (typeof onChange === 'function') onChange() }
  const [scope, setScope] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  // La file affichée : les touches, le bloc `file` du contrat (compteurs
  // Maintenant / Demain / 7 jours + traitées aujourd'hui) et le segment qu'elles
  // décrivent. Le bloc est gardé d'un chargement à l'autre : un serveur qui ne
  // le sert pas (ou pas encore) laisse simplement les libellés sans compteur.
  const [liste, setListe] = useState({ etapes: [], file: null, scope: 'all' })
  const { etapes, file } = liste
  const [busyId, setBusyId] = useState(null)
  // CAD50 — étapes traitées (Fait/Sauter) DANS CETTE session, offertes au
  // retour arrière (`annulerRelanceEtape`, fenêtre serveur 24h — voir la note
  // d'en-tête). Purement local : le serveur ne renvoie plus ces étapes une
  // fois traitées (`relance_etapes_dues` ne sert que du `a_faire`).
  const [justeTraitees, setJusteTraitees] = useState([])

  const charger = () => {
    let active = true
    crmApi.getRelanceEtapesDues({ scope })
      .then((r) => {
        if (!active) return
        setError(false)  // AERR101 — une relecture réussie efface l'avis
        setListe((prev) => ({
          etapes: r.data?.results ?? [], file: r.data?.file || prev.file, scope,
        }))
      })
      .catch(() => { if (active) setError(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }

  useEffect(() => {
    queueMicrotask(() => setLoading(true))
    return charger()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `charger` referme `scope`, déjà en dépendance ; l'ajouter provoquerait la même relecture à chaque rendu sans rien changer. (D-ENF22)
  }, [scope, rafraichir])  // `rafraichir` : la page signale une écriture voisine (liste froide)

  const retirer = (id) => setListe((prev) => (
    { ...prev, etapes: prev.etapes.filter((e) => e.id !== id) }))

  const fusionner = (ids, servies) => setListe((prev) => (
    fusionnerFile(prev, ids, servies, aujourdhuiCasa())))

  /** Après un geste, on relit les touches du SEUL lead (`?lead=`, tous statuts)
   *  et on les fusionne, comme le « Suivi des relances ». Un échec ne retire
   *  rien : la liste est seulement dite « pas à jour ». */
  const rafraichirLead = (leadId) => {
    if (!leadId) return Promise.resolve()
    return crmApi.getRelanceEtapesDues({ lead: leadId }, { suppressErrorToast: true })
      .then((r) => {
        const servies = r?.data?.results
        if (!Array.isArray(servies)) return
        setListe((prev) => fusionnerFile(
          prev,
          new Set(prev.etapes.filter((e) => e.lead === leadId).map((e) => e.id)),
          servies.filter((e) => e.lead === leadId),
          aujourdhuiCasa()))
      })
      .catch(() => setError(true))
  }

  // CKP4 / SUIVI-REFUS / F2 — voir `traiterGesteTouche` (`features/crm/relances/
  // refusGeste.js`) : un refus NOMMÉ (400/409 `erreurs`/`detail`, 403 rôle) est
  // relancé à la ligne qui l'affiche sous le geste (panneau ouvert, touche
  // gardée) ; réseau, 5xx et réponse sans message restent signalés par le toast.
  const traiter = (id, action, payload) => {
    const etape = etapes.find((e) => e.id === id)
    return traiterGesteTouche({
      action, id, payload, setBusyId,
      surSucces: (res) => {
        const rendue = res?.data?.id === id ? res.data : null
        // CAD50 — Fait/Sauter : la touche quitte cette liste, mais reste offerte
        // au retour arrière (`justeTraitees`) — Reporter, lui, ne clôt rien.
        if (action === 'fait' || action === 'sauter') {
          // Le GESTE fait est gardé avec la touche : sa ligne « Annuler » dit « Faite » ou
          // « Sautée » — le `statut_libelle` de la copie date d'AVANT le geste (« À faire »).
          if (etape) {
            setJusteTraitees((prev) => [
              ...prev.filter((e) => e.id !== id), { ...etape, gesteFait: action }])
          }
          const statut = action === 'fait' ? 'fait' : 'sautee'
          fusionner(new Set([id]), [{ ...etape, id, ...rendue, statut }])
        } else {
          // Reporter : la ligne est remplacée par la touche rendue (ou retirée).
          fusionner(new Set([id]), rendue ? [rendue] : [])
        }
        signaler()
        // MRY9/MRY11 — une action peut faire naître, annuler ou décaler les
        // touches du même lead : on relit ce lead (jamais toute la file),
        // en silence et jamais bloquant.
        setTimeout(() => { rafraichirLead(etape?.lead) }, 1000)
      },
    })
  }

  // CAD50 — retour arrière (24h, refus motivé du serveur au-delà — voir
  // `apps/crm/services.py annuler_touche_relance`) : la touche redevient
  // `a_faire`, reprise de la réponse puis de la relecture de son lead.
  const annulerTouche = async (id) => {
    const traitee = justeTraitees.find((e) => e.id === id)
    try {
      const res = await crmApi.annulerRelanceEtape(id)
      setJusteTraitees((prev) => prev.filter((e) => e.id !== id))
      if (traitee?.gesteFait === 'fait') {
        setListe((prev) => (typeof prev.file?.traitees_aujourdhui === 'number'
          ? {
            ...prev,
            file: { ...prev.file, traitees_aujourdhui: Math.max(0, prev.file.traitees_aujourdhui - 1) },
          }
          : prev))
      }
      if (res?.data?.id === id) fusionner(new Set([id]), [res.data])
      signaler()
      await rafraichirLead(traitee?.lead)
    } catch {
      toastError('Annulation impossible pour le moment.')
    }
  }

  // CAD50 — motif OBLIGATOIRE porté par `ArreterCadenceControl` (même contrat
  // que `SectionPipeline.jsx`). Un refetch retire les touches désormais
  // arrêtées de la liste. Renvoie `true`/`false` (jamais un throw non
  // capturé) : le contrôle referme SEULEMENT sur succès, même patron que
  // `RelanceCadenceControls.arreter` de `SectionPipeline.jsx`.
  const arreterCadenceLead = async (leadId, motif) => {
    try {
      await crmApi.arreterCadence(leadId, { motif })
      charger()
      signaler()
      return true
    } catch {
      toastError('Arrêt de la cadence impossible pour le moment.')
      return false
    }
  }

  return {
    scope, setScope, loading, error, etapes, file, busyId, justeTraitees,
    signaler, charger, retirer, fusionner, rafraichirLead, traiter, annulerTouche,
    arreterCadenceLead,
  }
}
