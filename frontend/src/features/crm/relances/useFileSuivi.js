import { useEffect, useRef, useState } from 'react'
import crmApi from '../../../api/crmApi'
import useGestesSuivi from './useGestesSuivi'
import { DUREE_REPLI } from './marqueSuivi'
import { lignesEntieres } from './suiviApi'
import { appliquerFicheRendue, fusionnerFiche } from './fusionSuivi'
import { aujourdhuiCasa } from './datesSuivi'
import { toastError } from '../../../lib/toast'

/** La logique de la file « À faire aujourd'hui » : lecture des touches dues et
 *  gestes qui écrivent. L'affichage reste dans `RelancesDuJourWidget.jsx`. */
const SILENCE = { suppressErrorToast: true }

/** L5S-124/125 — mettre la file à jour pour UNE fiche. Une lecture entière encore en vol est relancée : partie
    avant l'écriture, sa réponse la déferait. */
function useFusionFiche({ demande, segment, enVol, monte, charger, setEtapes, setFile, setError }) {
  const compter = (bloc) => { if (bloc) setFile((avant) => ({ ...avant, ...bloc })) }

  // Fiche illisible : ses lignes restent telles quelles.
  const relireFiche = (lead) => {
    if (enVol.current || lead == null) { charger(); return Promise.resolve() }
    const depart = demande.current
    return crmApi.getRelanceEtapesDues({ lead, scope: 'all' }, SILENCE).then((r) => {
      if (r.data?.next) throw new Error('liste partielle')  // cette route rend tout ; une suite annoncée ne se devine pas
      const lues = lignesEntieres(r)
      // Une lecture entière partie depuis est plus fraîche que celle-ci.
      if (depart !== demande.current) return
      setEtapes((prev) => fusionnerFiche(prev, lead, lues, segment.current, aujourdhuiCasa()))
      compter(r.data?.file)
    }).catch(() => {
      console.warn('useFileSuivi (relireFiche) : ligne non rafraîchie.')
      setError(true)  // AERR101 — les lignes restent, l'avis « Pas à jour » le dit
    })
  }

  // L5S-145 — la ligne traitée se replie en 0,2 s, puis quitte la liste.
  const oterPartie = (id) => setTimeout(() => setEtapes((prev) => prev.filter((e) => e.id !== id || !e.part)), DUREE_REPLI)

  const appliquerGeste = ({ id, res, lead, replier = false, annulation = false }) => {
    const bloc = res?.data?.file
    compter(bloc?.comptes)
    // Le bloc rendu avec le geste décrit la file « Maintenant » : il suffit, sans aucune lecture.
    if (bloc && segment.current === 'all' && !enVol.current) {
      setEtapes((prev) => appliquerFicheRendue(prev, bloc, replier ? id : null))
      if (replier) oterPartie(id)
      return
    }
    if (!annulation) {
      // Les autres étapes que ce geste a retirées partent tout de suite : leurs boutons écriraient à tort.
      const autres = (res?.data?.etapes_retirees ?? []).map((e) => e.id)
      if (autres.length) setEtapes((prev) => prev.filter((e) => !autres.includes(e.id)))
      setEtapes((prev) => (replier
        ? prev.map((e) => (e.id === id ? { ...e, statut: 'fait', part: true } : e))
        : prev.filter((e) => e.id !== id)))
      if (replier) oterPartie(id)
    }
    if (enVol.current) { charger(); return }
    // Sans bloc : la seule fiche est relue, après un geste une fois la ligne repliée (1 s).
    if (annulation) relireFiche(lead)
    else setTimeout(() => { if (monte.current) relireFiche(lead) }, 1000)
  }

  return { appliquerGeste, relireFiche }
}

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
  // Une lecture de la file entière est partie et n'a pas encore répondu.
  const enVol = useRef(false)
  // La fiche de chaque étape traitée dans la séance, pour « Annuler ».
  const leads = useRef(new Map())
  const monte = useRef(true)
  useEffect(() => { monte.current = true; return () => { monte.current = false } }, [])
  const charger = () => {
    const laDemande = { active: true, numero: ++demande.current }
    const perimee = estPerimee.bind(null, laDemande, demande)
    const demandee = segment.current
    enVol.current = true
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
      .finally(() => { if (!perimee()) { enVol.current = false; setLoading(false) } })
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

  const { appliquerGeste, relireFiche } = useFusionFiche({ demande, segment, enVol, monte, charger, setEtapes, setFile, setError })
  // L5S-159 — la fiche a changé (à côté, visite, message ouvert) : la page le sait, seules SES lignes sont relues.
  const relireLead = (lead) => { signaler(); return relireFiche(lead) }

  // Un refus NOMMÉ est relancé à la ligne, qui l'affiche sous le geste ; voir `refusGeste.js`.
  // Le geste fait quitte la liste ; `useGestesSuivi` en garde le journal, pour « Dernier geste ».
  const gestes = useGestesSuivi({
    trouver: (id) => etapes.find((e) => e.id === id),
    // L5S-124 — la réponse du geste se fusionne dans la file : jamais la file entière.
    apresGeste: (id, _action, res, replier) => {
      const lead = res?.data?.lead ?? etapes.find((e) => e.id === id)?.lead
      leads.current.set(id, lead)
      appliquerGeste({ id, res, lead, replier })
      signaler()
    },
    // CAD50 — la touche redevient `a_faire` : le serveur la rend à sa place.
    apresAnnulation: (id, res) => {
      appliquerGeste({ id, res, lead: res?.data?.lead ?? leads.current.get(id), annulation: true })
      signaler()
    },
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
    signaler, charger, retirer, retirerFiche, relireLead, relireFiche, arreterCadenceLead, ...gestes,
  }
}
