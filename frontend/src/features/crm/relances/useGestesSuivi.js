import { useEffect, useRef, useState } from 'react'
import crmApi from '../../../api/crmApi'
import { traiterGesteTouche, erreursDuRefus } from './refusGeste'
import { effacerBrouillon, messageProchaineTouche, messageRefus } from './brouillonTouche'
import { oublierAppel } from './appelPasse'
import { effacerReponses } from './reponsesAppel'
import { dateRendue } from './datesSuivi'
import suiviApi, { lignesEntieres } from './suiviApi'
import { direGeste, direPassage, direRetirees, direVeille, messageApres } from './direGeste'

/* Les gestes de la ligne qui écrivent, communs au cockpit et au suivi : l'envoi, puis le journal de la
   séance que montre « Dernier geste » (L5S-146). Rien n'est annulé ici sans le serveur : il dit si un geste
   se défait : `annulation` pour « Fait » et « Sauter », le jeton `annulation_report` pour un report. */

const CLOTURES = ['fait', 'sauter']

// Sans réponse, ou en erreur 5xx, l'écriture a pu se faire (502 rendu après l'enregistrement) : on relit avant de
// dire « Non enregistré ». Un refus 4xx, lui, n'a rien écrit.
const sansConfirmation = (err) => !err?.response || err.response.status >= 500

/** L5S-145 — vrai quand la ligne faite peut se replier : le dernier geste est un clic ou un toucher (jamais le
    clavier), et la personne n'a pas demandé « moins d'animations ». */
function useRepli() {
  const souris = useRef(false)
  useEffect(() => {
    const clic = () => { souris.current = true }
    const frappe = () => { souris.current = false }
    document.addEventListener('pointerdown', clic, true)
    document.addEventListener('keydown', frappe, true)
    return () => {
      document.removeEventListener('pointerdown', clic, true)
      document.removeEventListener('keydown', frappe, true)
    }
  }, [])
  return () => souris.current && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/** La phrase d'une annulation refusée : celle du serveur d'abord. */
export function phraseDuRefus(err) {
  const nomme = Object.values(erreursDuRefus(err) ?? {}).flat()[0]
  return typeof nomme === 'string' && nomme ? nomme : messageRefus(err)
}

/** `apresGeste(id, action, reponse, replier)` et `apresAnnulation(id, reponse)` : ce que la page fait de sa liste. */
export default function useGestesSuivi({ trouver, apresGeste, apresAnnulation }) {
  const [busyId, setBusyId] = useState(null)
  const peutReplier = useRepli()
  const [journal, setJournal] = useState([])
  const [montre, setMontre] = useState(false)
  // Le dernier mouvement de la file : la disposition y marque la ligne suivante, ou la ligne rendue.
  const [mouvement, setMouvement] = useState(null)

  // L5S-148 — l'échec de chaque ligne : `perdu` (rien n'est parti), `verif` (on relit), `doute` (relecture ratée).
  const [echecs, setEchecs] = useState({})
  const direEchec = (id, echec) => setEchecs((avant) => ({ ...avant, [id]: echec }))

  const reussir = (id, action, payload, res, verifie = false) => {
    const etape = trouver(id)
    effacerBrouillon(id)
    oublierAppel(id)
    effacerReponses(id)
    direEchec(id, null)
    if (etape) {
      // R1 — « Fait » et « Sauter » : « Annuler » seulement si le serveur le dit possible (« Plus tard » laisse
      // l'étape à faire : refusé), sinon son motif. Un report, lui, se juge à son jeton.
      const annulation = CLOTURES.includes(action) ? res?.data?.annulation : null
      setJournal((j) => [...j.filter((g) => g.id !== id), {
        id, etape, action, texte: direGeste(etape, action, action === 'reporter' ? { ...payload, ...dateRendue(res?.data) } : payload),
        suite: verifie ? 'Vérifié : c’était bien enregistré, rien à renvoyer.' : [direPassage(etape, res?.data), action === 'reporter' && direVeille(etape, payload, res?.data), messageProchaineTouche(res?.data?.prochaine_touche), direRetirees(res?.data?.etapes_retirees)].filter(Boolean).join(' ') || null,
        // Un report se défait avec le jeton que sa réponse porte ; sans jeton (longue veille), il ne s'annule pas.
        jeton: action === 'reporter' ? res?.data?.annulation_report ?? null : null,
        annulable: action === 'reporter' ? Boolean(res?.data?.annulation_report) : annulation?.possible === true,
        motif: annulation?.possible === false ? annulation.motif : '',
        message: messageApres(etape, action, payload, res?.data), refus: '',
      }])
      setMontre(true)
      setMouvement({ genre: 'traite', id })
    }
    apresGeste(id, action, res, peutReplier())
  }

  // Relit l'étape sur le serveur. Enregistré : le geste finit comme s'il avait répondu, et l'étape est rendue.
  // `null` : il ne l'est pas. Une relecture ratée remonte.
  const relire = async (id, action, payload) => {
    const etape = trouver(id)
    direEchec(id, { etat: 'verif', action, payload, texte: direGeste(etape, action, payload) })
    const lues = lignesEntieres(await crmApi.getRelanceEtapesDues(
      { lead: etape.lead, scope: 'lead' }, { suppressErrorToast: true }))
    const servie = lues.find((e) => e.id === id)
    const inchangee = servie?.statut === 'a_faire'
      && (action !== 'reporter' || (servie.due_at === etape.due_at && servie.due_date === etape.due_date))
    if (inchangee) return null
    reussir(id, action, payload, { data: servie }, true)
    return servie ?? {}
  }

  const envoyer = async (id, action, payload) => {
    const texte = trouver(id) ? direGeste(trouver(id), action, payload) : ''
    try {
      return await traiterGesteTouche({
        action, id, payload, setBusyId,
        surSucces: (res) => reussir(id, action, payload, res),
        surPanne: (err) => { if (!sansConfirmation(err)) direEchec(id, { etat: 'perdu', action, payload, texte }) },
      })
    } catch (err) {
      if (!sansConfirmation(err)) throw err
      // Reçu sans réponse, ou jamais reçu : seul le serveur le sait, rien n'est renvoyé avant de l'avoir relu.
      const servie = await relire(id, action, payload).catch(() => {
        direEchec(id, { etat: 'doute', action, payload, texte })
        // Ni confirmé ni relu : la phrase sous le geste ne dit pas un échec non plus (`reponsePerdue`).
        throw Object.assign(err, { nonRelu: true })
      })
      if (servie) return servie
      direEchec(id, { etat: 'perdu', action, payload, texte })
      throw err
    }
  }

  // Après un échec, tout nouvel envoi relit d'abord la fiche (bouton « Réessayer » ou panneau resté ouvert).
  const traiter = async (id, action, payload) => {
    const echec = echecs[id]
    if (!echec) return envoyer(id, action, payload)
    const servie = await relire(id, echec.action, echec.payload).catch((err) => {
      direEchec(id, { ...echec, etat: echec.etat === 'perdu' ? 'perdu' : 'doute' })
      throw err
    })
    if (servie) return servie
    direEchec(id, null)
    return envoyer(id, action, payload)
  }
  // « Réessayer » et « Vérifier » : l'échec éventuel se relit sur la ligne, rien d'autre à dire.
  const reessayer = (id) => traiter(id, echecs[id].action, echecs[id].payload).then(() => true, () => false)

  // Le refus remonte à l'appelant : « Fait aujourd'hui » l'écrit sur sa ligne, le bandeau sous le geste.
  const annuler = async (id, jeton = null) => {
    const res = await (jeton ? suiviApi.annulerReport(id, jeton) : crmApi.annulerRelanceEtape(id))
    setJournal((j) => j.filter((g) => g.id !== id))
    setMouvement({ genre: 'annule', id })
    apresAnnulation(id, res)
  }

  const dernier = montre ? journal.at(-1) ?? null : null
  const annulerDernier = async () => {
    setBusyId(dernier.id)
    try {
      await annuler(dernier.id, dernier.jeton)
    } catch (err) {
      const refus = phraseDuRefus(err)
      // Un refus du serveur est définitif ; une panne laisse « Annuler » offert.
      const definitif = [400, 403, 409].includes(err?.response?.status)
      setJournal((j) => j.map((g) => (g.id === dernier.id ? { ...g, refus, annulable: !definitif } : g)))
    } finally {
      setBusyId(null)
    }
  }

  // L5S-142 — le message prêt est celui de l'étape WhatsApp qui suit : elle se lit au clic, rien ne part.
  const etapeDuMessage = async () => {
    const { id, etape } = dernier
    try {
      const lues = lignesEntieres(await crmApi.getRelanceEtapesDues({ lead: etape.lead, scope: 'lead' }, { suppressErrorToast: true }))
      const prete = lues.find((e) => e.statut === 'a_faire' && e.canal === 'whatsapp')
      if (prete) return prete
      setJournal((j) => j.map((g) => (g.id === id ? { ...g, message: false, refus: 'Aucun message WhatsApp n’attend plus sur cette fiche.' } : g)))
    } catch {
      setJournal((j) => j.map((g) => (g.id === id ? { ...g, refus: 'Message indisponible pour le moment : réessayez.' } : g)))
    }
    return null
  }

  return {
    busyId, traiter, annuler, mouvement, echecs, reessayer,
    bandeau: { geste: dernier, occupe: busyId === dernier?.id, onAnnuler: annulerDernier, etapeDuMessage, onCacher: () => setMontre(false) },
  }
}
