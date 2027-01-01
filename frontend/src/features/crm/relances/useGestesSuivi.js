import { useEffect, useRef, useState } from 'react'
import crmApi from '../../../api/crmApi'
import { traiterGesteTouche, erreursDuRefus } from './refusGeste'
import { effacerBrouillon, messageProchaineTouche, messageRefus } from './brouillonTouche'
import { direGeste, messageApres } from './direGeste'

/* Les gestes de la ligne qui écrivent, communs au cockpit et au suivi : l'envoi, puis le journal de la
   séance que montre « Dernier geste » (L5S-146). Rien n'est annulé ici sans le serveur : il dit si un geste
   se défait (`annulation`), et seuls « Fait » et « Sauter » se défont (un report n'a pas d'annulation servie). */

const CLOTURES = ['fait', 'sauter']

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
function phraseDuRefus(err) {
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

  const reussir = (id, action, payload, res) => {
    const etape = trouver(id)
    effacerBrouillon(id)
    if (etape) {
      const annulation = res?.data?.statut && res.data.statut !== 'a_faire' ? res.data.annulation : null
      setJournal((j) => [...j.filter((g) => g.id !== id), {
        id, etape, action, texte: direGeste(etape, action, payload),
        suite: messageProchaineTouche(res?.data?.prochaine_touche),
        annulable: CLOTURES.includes(action) && annulation?.possible !== false,
        message: messageApres(etape, action, payload), refus: '',
      }])
      setMontre(true)
      setMouvement({ genre: 'traite', id })
    }
    apresGeste(id, action, res, peutReplier())
  }

  const traiter = (id, action, payload) => traiterGesteTouche({
    action, id, payload, setBusyId,
    surSucces: (res) => reussir(id, action, payload, res),
  })

  // Le refus remonte à l'appelant : « Fait aujourd'hui » l'écrit sur sa ligne, le bandeau sous le geste.
  const annuler = async (id) => {
    const res = await crmApi.annulerRelanceEtape(id)
    setJournal((j) => j.filter((g) => g.id !== id))
    setMouvement({ genre: 'annule', id })
    apresAnnulation(id, res)
  }

  const dernier = montre ? journal.at(-1) ?? null : null
  const annulerDernier = async () => {
    setBusyId(dernier.id)
    try {
      await annuler(dernier.id)
    } catch (err) {
      const refus = phraseDuRefus(err)
      // Un refus du serveur est définitif ; une panne laisse « Annuler » offert.
      const definitif = [400, 403, 409].includes(err?.response?.status)
      setJournal((j) => j.map((g) => (g.id === dernier.id ? { ...g, refus, annulable: !definitif } : g)))
    } finally {
      setBusyId(null)
    }
  }

  return {
    busyId, traiter, annuler, mouvement,
    bandeau: { geste: dernier, occupe: busyId === dernier?.id, onAnnuler: annulerDernier, onCacher: () => setMontre(false) },
  }
}
