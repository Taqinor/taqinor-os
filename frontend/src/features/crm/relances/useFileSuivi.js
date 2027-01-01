import { useEffect, useRef, useState } from 'react'
import crmApi from '../../../api/crmApi'
import useGestesSuivi from './useGestesSuivi'
import { DUREE_REPLI } from './marqueSuivi'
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
  // Seule la réponse à la DERNIÈRE demande écrit l'écran, et une relecture
  // différée (après un geste) demande le segment AFFICHÉ au moment où elle part.
  const demande = useRef(0)
  const segment = useRef(scope)
  const lu = useRef(null)
  const monte = useRef(true)
  useEffect(() => { monte.current = true; return () => { monte.current = false } }, [])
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
        lu.current = demandee
        setReussite({ scope: demandee, instant: new Date().toISOString() })
      })
      .catch(() => { if (!perimee()) setError(true) })
      .finally(() => { if (!perimee()) setLoading(false) })
    return () => { laDemande.active = false }
  }

  useEffect(() => {
    segment.current = scope
    // Une relecture du même segment se fait en place : la file ne se vide jamais pour se remplir.
    if (lu.current !== scope) queueMicrotask(() => setLoading(true))
    return charger()
  }, [scope, rafraichir])  // `rafraichir` : la page signale une écriture voisine (liste froide)

  const retirer = (id) => setEtapes((prev) => prev.filter((e) => e.id !== id))
  // Fiche classée ou perdue : le serveur a arrêté son suivi, aucune de ses lignes n'attend la relecture pour partir.
  const retirerFiche = (lead) => setEtapes((prev) => prev.filter((e) => e.lead !== lead))

  // L5S-159 — la fiche ouverte à côté a changé : seules SES lignes sont relues, à leur place. Une étape qui n'est plus
  // à faire, ou passée à un autre jour que celui montré, quitte la liste ; une panne laisse la ligne telle quelle.
  const relireLead = (lead) => {
    signaler()
    return crmApi.getRelanceEtapesDues({ lead, scope: 'lead' }, { suppressErrorToast: true }).then(({ data }) => {
      if (data?.next) throw new Error('liste partielle')  // cette route rend tout ; une suite annoncée ne se devine pas
      const servies = new Map((data?.results ?? []).map((e) => [e.id, e]))
      setEtapes((prev) => prev.flatMap((e) => {
        if (e.lead !== lead) return [e]
        const lue = servies.get(e.id)
        return lue?.statut === 'a_faire' && (segment.current === 'week' || lue.due_date === e.due_date) ? [{ ...e, ...lue }] : []
      }))
    }).catch(() => console.warn('useFileSuivi (relireLead) : ligne non rafraîchie.'))
  }

  // Un refus NOMMÉ est relancé à la ligne, qui l'affiche sous le geste ; voir `refusGeste.js`.
  // Le geste fait quitte la liste ; `useGestesSuivi` en garde le journal, pour « Dernier geste ».
  const gestes = useGestesSuivi({
    trouver: (id) => etapes.find((e) => e.id === id),
    apresGeste: (id, _action, res, replier) => {
      // Les autres étapes que ce geste a retirées partent tout de suite : leurs boutons écriraient à tort.
      const autres = (res?.data?.etapes_retirees ?? []).map((e) => e.id)
      if (autres.length) setEtapes((prev) => prev.filter((e) => !autres.includes(e.id)))
      // L5S-145 — la ligne n'est plus à faire tout de suite ; elle se replie en 0,2 s, puis quitte la liste.
      if (replier) {
        setEtapes((prev) => prev.map((e) => (e.id === id ? { ...e, statut: 'fait', part: true } : e)))
        setTimeout(() => retirer(id), DUREE_REPLI)
      } else retirer(id)
      signaler()
      // MRY9/MRY11 — une action peut faire naître une NOUVELLE touche due
      // (report, clôture de cadence…) : refetch silencieux, jamais bloquant.
      setTimeout(() => { if (monte.current) charger() }, 1000)
    },
    // CAD50 — la touche redevient `a_faire` : la relecture la rend à sa place, dans l'ordre du serveur.
    apresAnnulation: () => { charger(); signaler() },
  })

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
    scope, setScope, loading, error, etapes, reussite, file,
    signaler, charger, retirer, retirerFiche, relireLead, arreterCadenceLead, ...gestes,
  }
}
