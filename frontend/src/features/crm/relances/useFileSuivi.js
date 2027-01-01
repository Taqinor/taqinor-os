import { useEffect, useRef, useState } from 'react'
import crmApi from '../../../api/crmApi'
import { traiterGesteTouche } from './refusGeste'
import { toastError } from '../../../lib/toast'

/** La logique de la file « À faire aujourd'hui » : lecture des touches dues et
 *  gestes qui écrivent. L'affichage reste dans `RelancesDuJourWidget.jsx`. */
// Une demande est périmée dès qu'elle est abandonnée ou qu'une autre est partie.
function estPerimee(d, derniere) { return !d.active || d.numero !== derniere.current }

export default function useFileSuivi({ onChange, rafraichir }) {
  // COCKPIT-CONTRÔLE — un geste réussi de la file change ce que dit le « Contrôle du
  // suivi » voisin (un retard traité, un premier contact posé…) : la page le relit.
  // `onChange` est facultatif (le widget vit aussi seul) et n'est appelé QUE sur un
  // geste qui a réellement écrit côté serveur.
  const signaler = () => { if (typeof onChange === 'function') onChange() }
  const [scope, setScope] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [etapes, setEtapes] = useState([])
  // La dernière lecture réussie (sa fenêtre et son heure) : une relecture ratée
  // garde les lignes et dit de quand elles datent.
  const [reussite, setReussite] = useState(null)
  // Le bloc `file` du contrat (compteurs Maintenant / Demain / 7 jours +
  // traitées aujourd'hui). Gardé d'un chargement à l'autre : un serveur qui ne
  // le sert pas (ou pas encore) laisse simplement les libellés sans compteur.
  const [file, setFile] = useState(null)
  const [busyId, setBusyId] = useState(null)
  // CAD50 — étapes traitées (Fait/Sauter) DANS CETTE session, offertes au
  // retour arrière (`annulerRelanceEtape`, fenêtre serveur 24h — voir la note
  // d'en-tête). Purement local : le serveur ne renvoie plus ces étapes une
  // fois traitées (`relance_etapes_dues` ne sert que du `a_faire`).
  const [justeTraitees, setJusteTraitees] = useState([])

  // Seule la réponse à la DERNIÈRE demande écrit l'écran, et une relecture
  // différée (après un geste) demande le segment AFFICHÉ au moment où elle part.
  const demande = useRef(0)
  const segment = useRef(scope)
  const charger = () => {
    const laDemande = { active: true, numero: ++demande.current }
    const perimee = estPerimee.bind(null, laDemande, demande)
    const demandee = segment.current
    crmApi.getRelanceEtapesDues({ scope: demandee })
      .then((r) => {
        if (perimee()) return
        setError(false)  // AERR101 — une relecture réussie efface l'avis
        setEtapes(r.data?.results ?? [])
        if (r.data?.file) setFile(r.data.file)
        setReussite({ scope: demandee, instant: new Date().toISOString() })
      })
      .catch(() => { if (!perimee()) setError(true) })
      .finally(() => { if (!perimee()) setLoading(false) })
    return () => { laDemande.active = false }
  }

  useEffect(() => {
    segment.current = scope
    queueMicrotask(() => setLoading(true))
    return charger()
  }, [scope, rafraichir])  // `rafraichir` : la page signale une écriture voisine (liste froide)

  const retirer = (id) => setEtapes((prev) => prev.filter((e) => e.id !== id))

  // CKP4 / SUIVI-REFUS / F2 — voir `traiterGesteTouche` (`features/crm/relances/
  // refusGeste.js`) : un refus NOMMÉ (400/409 `erreurs`/`detail`, 403 rôle) est
  // relancé à la ligne qui l'affiche sous le geste (panneau ouvert, touche
  // gardée) ; réseau, 5xx et réponse sans message restent signalés par le toast.
  const traiter = (id, action, payload) => traiterGesteTouche({
    action, id, payload, setBusyId,
    surSucces: () => {
      // CAD50 — Fait/Sauter : la touche quitte cette liste (retirer), mais
      // reste offerte au retour arrière (`justeTraitees`) — Reporter, lui,
      // ne clôt rien, rien à annuler.
      if (action === 'fait' || action === 'sauter') {
        const etape = etapes.find((e) => e.id === id)
        // Le GESTE fait est gardé avec la touche : sa ligne « Annuler » dit « Faite » ou
        // « Sautée » — le `statut_libelle` de la copie date d'AVANT le geste (« À faire »).
        if (etape) {
          setJusteTraitees((prev) => [
            ...prev.filter((e) => e.id !== id), { ...etape, gesteFait: action }])
        }
      }
      retirer(id)
      signaler()
      // MRY9/MRY11 — une action peut faire naître une NOUVELLE touche due
      // (report, clôture de cadence…) : refetch silencieux, jamais bloquant.
      setTimeout(() => { charger() }, 1000)
    },
  })

  // CAD50 — retour arrière (24h, refus motivé du serveur au-delà — voir
  // `apps/crm/services.py annuler_touche_relance`) : la touche redevient
  // `a_faire`, donc un refetch la fait réapparaître dans la liste normale.
  // L5S-147 — `annulerFaite` laisse passer le refus : « Fait aujourd'hui » l'écrit sur sa ligne.
  const annulerFaite = async (id) => {
    await crmApi.annulerRelanceEtape(id)
    setJusteTraitees((prev) => prev.filter((e) => e.id !== id))
    charger()
    signaler()
  }
  const annulerTouche = async (id) => {
    try {
      await annulerFaite(id)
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
      toastError('Arrêt du suivi impossible pour le moment.')
      return false
    }
  }

  return {
    scope, setScope, loading, error, etapes, reussite, file, busyId, justeTraitees,
    signaler, charger, retirer, traiter, annulerTouche, annulerFaite, arreterCadenceLead,
  }
}
