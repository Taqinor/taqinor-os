// NT-34 — les lignes de la page « Toutes les notifications » : ce que montrent
// les filtres, la suite, les arrivées tenues à part (NT-35) et l'annulation.
import { useCallback, useEffect, useRef, useState } from 'react'
import notificationsApi from '../../../api/notificationsApi'
import { fusionner, pourChacune } from '../../../components/layout/clocheVues'
import { toastErreurNonAffichee } from '../../../lib/toast'
import {
  ecouterNotificationsRecues, signalerNotificationsTraitees,
} from '../../../lib/evenementsNotification'

const PAR_PAGE = 30
const instant = (n) => Date.parse(n.created_at) || 0

const RIEN = { vue: null, lignes: [], reste: false, etat: 'lecture' } // etat : lecture | pret | panne

/** `filtres` : { vue, nonLues, recherche }. */
export default function useListe({ vue, nonLues, recherche }) {
  const [page, setPage] = useState(RIEN)
  // Les lignes d'une autre vue ne se montrent jamais, même le temps d'une lecture.
  const { lignes, reste, etat } = page.vue === vue ? page : RIEN
  const setLignes = (calcul) => setPage((p) => ({ ...p, lignes: calcul(p.lignes) }))
  const [arrivees, setArrivees] = useState([])
  const demande = useRef(0)
  // La plus récente des lignes connues à l'affichage : au-delà, c'est une arrivée.
  const repere = useRef(0)
  const gestes = useRef([])

  const lire = useCallback((avant) => notificationsApi.list({
    vue, page_size: PAR_PAGE,
    ...(nonLues && { unread: 1 }), ...(recherche && { search: recherche }),
    ...(avant && { avant }),
  }, { suppressErrorToast: !avant }).then((r) => ({ lues: r.data?.results ?? [], reste: Boolean(r.data?.next) })),
  [vue, nonLues, recherche])

  const charger = useCallback(() => {
    const moi = ++demande.current
    return lire().then((recue) => {
      if (moi !== demande.current) return
      repere.current = Math.max(0, ...recue.lues.map(instant))
      gestes.current = []
      setPage({ vue, lignes: recue.lues, reste: recue.reste, etat: 'pret' })
      setArrivees([])
    }).catch((err) => {
      console.warn('useListe.charger : liste illisible', err)
      if (moi === demande.current) setPage((p) => ({ ...(p.vue === vue ? p : RIEN), vue, etat: 'panne' }))
    })
  }, [lire, vue])

  useEffect(() => { charger() }, [charger])

  const suite = () => {
    const moi = demande.current
    return lire(lignes.at(-1)?.id).then((recue) => {
      if (moi !== demande.current) return
      setPage((p) => ({ ...p, lignes: fusionner(p.lignes, recue.lues), reste: recue.reste }))
    }).catch((err) => {
      console.warn('useListe.suite : suite illisible', err)
      toastErreurNonAffichee(err, 'La suite n’a pas pu être chargée. Réessayez.')
    })
  }

  // NT-35 — une arrivée n'entre pas dans la liste en cours de lecture.
  useEffect(() => ecouterNotificationsRecues(() => {
    const moi = demande.current
    lire().then((recue) => {
      if (moi === demande.current) setArrivees(recue.lues.filter((n) => instant(n) > repere.current))
    }).catch((err) => console.warn('useListe.arrivees : liste illisible', err))
  }), [lire])
  const afficherArrivees = () => {
    repere.current = Math.max(repere.current, ...arrivees.map(instant))
    setLignes((l) => fusionner(l, arrivees))
    setArrivees([])
  }

  /** Montre le geste tout de suite, l'envoie pour chaque notification, le défait
   *  s'il est refusé. Rend la fonction qui l'annule, ou null s'il a échoué. */
  const agir = (avant, { change, envoyer, defaire }, surAnnulation) => {
    const moi = demande.current
    const ids = avant.map((n) => n.id)
    const remettre = () => { if (moi === demande.current) setLignes((l) => fusionner(l, avant)) }
    setLignes((l) => (change
      ? l.map((n) => (ids.includes(n.id) ? { ...n, ...change } : n))
      : l.filter((n) => !ids.includes(n.id))))
    return pourChacune(ids, envoyer).then(() => {
      signalerNotificationsTraitees()
      if (!defaire) return () => {}
      const annuler = () => {
        if (!gestes.current.includes(annuler)) return
        gestes.current = gestes.current.filter((g) => g !== annuler)
        surAnnulation?.()
        pourChacune(ids, defaire).then(() => { remettre(); signalerNotificationsTraitees() })
          .catch((err) => {
            console.warn('useListe.annuler : refusé', err)
            toastErreurNonAffichee(err, 'Le geste n’a pas pu être annulé.')
          })
      }
      gestes.current = [...gestes.current, annuler]
      return annuler
    }).catch((err) => {
      console.warn('useListe.agir : refusé', err)
      remettre()
      toastErreurNonAffichee(err, 'Le geste n’a pas été enregistré. Réessayez.')
      return null
    })
  }
  const annulerDernier = () => gestes.current.at(-1)?.()

  return { lignes, reste, etat, arrivees, afficherArrivees, charger, suite, agir, annulerDernier }
}
