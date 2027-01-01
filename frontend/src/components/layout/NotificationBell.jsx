// I38 — Cloche de notifications in-app (aucun email) + invite d'activation des
// notifications push (web-push VAPID, branché plus tard côté backend).
//
// Agrège, à la volée : activités en retard, garanties expirant sous 90 j,
// factures impayées/en retard. Compte + liste cliquable. Périmètre société
// côté serveur.
//
// PUSH : l'invite d'autorisation apparaît UNIQUEMENT à l'ouverture de la cloche
// (jamais au chargement), avec une justification courte. Tout se dégrade en
// no-op silencieux si `Notification` / `serviceWorker` / la clé VAPID manquent —
// aucune erreur, aucun blocage. Le backend web-push n'existe pas encore : on ne
// fait qu'enregistrer la PERMISSION ; l'abonnement réel sera ajouté ensuite.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Bell, X, Check, Settings } from 'lucide-react'
// ODY27/ODY7 — visibilité « app installée ∩ rôle » (source unique ODY1) et
// bascule de coquille sur les liens inter-apps.
import { useAppVisibility, useCrossAppNavigate } from '../../lib/apps/ActiveAppContext'
import reportingApi from '../../api/reportingApi'
import { retirerTraitees } from '../../features/pwa/retirerTraitees'
import notificationsApi from '../../api/notificationsApi'
import { toastError, toastInfo, toastWithUndo } from '../../lib/toast'
import { retourCourt } from '../../lib/format'
// VX86 — compteur partagé des approbations en attente (même source que le
// badge nav Sidebar et la carte Dashboard) : rangée « N approbations » en
// tête de la cloche.
import { useApprobationsCount } from '../../hooks/useApprobationsCount'
// VX56 — sondage sensible à la visibilité de l'onglet (patron partagé avec
// `useChatPolling`) : cesse de sonder un onglet caché.
import useVisibilityAwarePolling from '../../hooks/useVisibilityAwarePolling'
import { signalerNotificationsRecues } from '../../lib/evenementsNotification'
// VX217(a) — aperçu sans naviguer (survol desktop / appui long mobile).
import AttentionPeek from '../../features/queue/AttentionPeek'
// NTADM19 — onglet « Annonces » (nouveautés produit de l'éditeur, NTADM18).
import adminopsApi from '../../api/adminopsApi'
import AnnoncesTab from './AnnoncesTab'
import LigneNotification from './LigneNotification'
import GestesNotification from './GestesNotification'
import EcheancesCloche from './EcheancesCloche'
import { compterEcheances, visibles } from './echeances'
import { lireVues, nonVues, retenirVues } from './clocheVues'

// Bip court (Web Audio) joué à l'arrivée d'une nouvelle notification quand
// l'app est ouverte. Best-effort : échoue silencieusement si l'autoplay audio
// est bloqué (aucun geste utilisateur récent) — aucun asset son embarqué.
function playBeep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.type = 'sine'
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45)
    osc.start()
    osc.stop(ctx.currentTime + 0.45)
    osc.onended = () => { try { ctx.close() } catch { /* noop */ } }
  } catch { /* best-effort : pas de son si l'autoplay est bloqué */ }
}

// VX208(a) — regroupe les notifications partageant le même `link` non vide :
// « 5 notifs même facture » ne doit plus faire 5 lignes mais UNE, pliée, avec
// son compteur. Les items sans `link` ne sont JAMAIS fusionnés (pas de fausse
// identité). `feed` est déjà trié du plus récent au plus ancien par le
// backend : la première occurrence rencontrée porte donc le titre le plus
// récent, conservé tel quel. `read` de l'entrée pliée n'est vrai que si
// TOUTES les occurrences sous-jacentes le sont (sinon elle reste « non lue »).
// NT-09 — seul le lien d'UN objet (`?id=12`, `/visites/12`) regroupe : deux alertes
// de stock qui ouvrent la même liste restent deux lignes.
const LIEN_D_UN_OBJET = /[=/][^=/?&]*\d/
function dedupeByLink(items) {
  const order = []
  const byKey = new Map()
  for (const n of items) {
    const key = LIEN_D_UN_OBJET.test(n.link || '') ? `link:${n.link}` : `id:${n.id}`
    const existing = byKey.get(key)
    if (existing) {
      existing.count += 1
      existing.ids.push(n.id)
      existing.read = existing.read && n.read
    } else {
      const entry = { ...n, count: 1, ids: [n.id] }
      byKey.set(key, entry)
      order.push(entry)
    }
  }
  return order
}

// Le push n'est tentable que si l'API navigateur ET une clé VAPID publique
// (exposée au build) sont présentes. Sinon : no-op total.
const VAPID_PUBLIC_KEY = import.meta.env?.VITE_VAPID_PUBLIC_KEY || ''

function pushSupported() {
  try {
    return (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      'serviceWorker' in navigator &&
      'PushManager' in window
    )
  } catch {
    return false
  }
}

// État d'autorisation initial — lu UNE fois au montage (jamais demandé).
// 'default' | 'granted' | 'denied' | 'unsupported'.
function initialPerm() {
  if (!pushSupported()) return 'unsupported'
  try { return Notification.permission } catch { return 'unsupported' }
}

// VX204 — seuil d'échecs consécutifs de sondage (compteur badge) au-delà
// duquel on affiche un indicateur discret « Mise à jour interrompue ».
const STALL_THRESHOLD = 3

// NT-19 — les deux vues de la cloche. Chaque vue charge ses propres lignes : 40
// informations ne chassent plus ce qui attend un geste.
const PAR_VUE = 20
const lignesDe = (r) => {
  const items = r?.data?.results ?? r?.data ?? []
  return Array.isArray(items) ? items.slice(0, PAR_VUE) : []
}

export default function NotificationBell() {
  const [data, setData] = useState(null)
  // L11 — distinguer un échec de fetch d'un vrai « rien à signaler ».
  const [derivedError, setDerivedError] = useState(false)
  // L11 — état de chargement (panneau vide → « Chargement… » au 1er fetch).
  const [loaded, setLoaded] = useState(false)
  // N75 — notifications in-app PERSISTÉES (moteur unifié) : feed + compteur.
  const [feed, setFeed] = useState([])
  // AERR127 — sondage du fil rejeté : le fil affiché reste (jamais vidé).
  const [feedError, setFeedError] = useState(false)
  // VX208(b)/NT-13 — non lues (`unread` = `actions` + `infos`) et, pour la
  // pastille, `non_vues` : les « à faire » que la cloche n'a jamais montrés.
  const [compte, setCompte] = useState({ unread: 0, actions: 0, infos: 0, non_vues: 0, a_faire: 0 })
  const { unread: feedUnread, infos: infosNonLues } = compte
  const utilisateurId = useSelector((s) => s.auth?.user?.id)
  const [vues, setVues] = useState(() => lireVues(utilisateurId))
  const [open, setOpen] = useState(false)
  // NTADM19 — annonces produit. Chargées PARESSEUSEMENT à la première
  // ouverture du panneau (jamais au montage) : la cloche vit sur toute la
  // coquille, on ne paie pas une requête de plus à chaque chargement de page.
  // Elles sont INFORMATIVES : comme les DIGEST (VX208(b)), elles ne gonflent
  // jamais le badge ACTIONS rouge de la cloche.
  const [annonces, setAnnonces] = useState([])
  const [vue, setVue] = useState('a_faire')
  const [nonLuesSeules, setNonLuesSeules] = useState(false)
  // VX204 — compteur d'échecs consécutifs du sondage léger (`checkUnread`) :
  // rien ne détectait auparavant une SÉRIE d'échecs (silence total).
  const unreadFailRef = useRef(0)
  const [stalled, setStalled] = useState(false)
  // État de l'autorisation push — lu une fois au montage, jamais demandé ici.
  const [perm, setPerm] = useState(initialPerm)
  // L'invite reste masquée tant que l'utilisateur n'a pas ouvert la cloche.
  const [promptDismissed, setPromptDismissed] = useState(false)
  const ref = useRef(null)
  // Dernier compteur non-lu connu : sert à détecter l'ARRIVÉE d'une nouvelle
  // notification (compteur en hausse) pour déclencher le bip + le toast.
  const prevUnreadRef = useRef(null)
  // ODY7/ODY27 — ouvrir une notification d'une AUTRE app passe par le point
  // d'entrée nommé, qui fait basculer proprement la coquille sur l'app cible.
  const navigate = useCrossAppNavigate()
  // ODY27 — source UNIQUE de la visibilité des apps (ODY1), zéro liste locale.
  const { isPathVisible } = useAppVisibility()
  // VX82 — chaque changement de route peut poser un NOUVEAU titre de page
  // (`useDocumentTitle` dans la page elle-même) : on réapplique le préfixe
  // juste après pour qu'il survive à la navigation.
  const location = useLocation()
  // VX86 — même hook que le badge nav Sidebar et la carte Dashboard : un seul
  // total cohérent affiché partout.
  const { total: approbationsTotal, loading: approbationsLoading, error: approbationsError, relire: relireApprobations } = useApprobationsCount()
  const showApprobationsRow = !approbationsLoading && !approbationsError && approbationsTotal > 0

  // NTADM19 — (re)charge les annonces produit. Best-effort et sans toast :
  // un échec laisse simplement l'onglet vide (cf. `adminopsApi`).
  const refreshAnnonces = useCallback(() => {
    adminopsApi.listAnnonces()
      .then((r) => {
        const items = r.data?.results ?? r.data ?? []
        setAnnonces(Array.isArray(items) ? items : [])
      })
      .catch(() => setAnnonces([]))
  }, [])

  const annoncesNonLues = annonces.filter((a) => !a.lu).length

  const marquerAnnonceLue = (id) => {
    // Optimiste : la pastille « Nouveau » retombe tout de suite, puis on
    // resynchronise sur la vérité serveur.
    setAnnonces((liste) => liste.map(
      (a) => (a.id === id ? { ...a, lu: true } : a)))
    adminopsApi.marquerAnnonceLue(id)
      .then(() => refreshAnnonces())
      .catch(() => { /* best-effort : l'état optimiste reste affiché */ })
  }

  // Recharge la liste in-app persistée (best-effort).
  const refreshFeed = (signaler = false) => {
    Promise.all([
      notificationsApi.list({ vue: 'a_faire' }), notificationsApi.list({ vue: 'info' }),
    ])
      .then(([aFaire, info]) => {
        const items = [...lignesDe(aFaire), ...lignesDe(info)]
        setFeed(items)
        setFeedError(false)
        // Historique du lead : une fiche ouverte relit SON historique dès qu'une notification non lue la concerne.
        if (signaler) {
          signalerNotificationsRecues(items.filter((n) => !n.read && n.link).map((n) => n.link))
        }
      })
      .catch(() => setFeedError(true))
  }

  // Sondage léger du compteur non-lu. Si une nouvelle notification est arrivée
  // (compteur en hausse) ET que ce n'est pas le tout premier chargement, on
  // ALERTE immédiatement : bip sonore + toast + rafraîchit la liste — pour ne
  // pas attendre un rechargement de page. Le push système (bannière OS) reste le
  // canal temps réel quand l'app est fermée ; ceci couvre l'app OUVERTE.
  const checkUnread = () => {
    notificationsApi.unreadCount()
      .then((r) => {
        const n = r.data?.unread ?? 0
        const prev = prevUnreadRef.current
        if (prev !== null && n > prev) {
          playBeep()
          toastInfo('🔔 Nouvelle notification')
          refreshFeed(true)
        }
        prevUnreadRef.current = n
        // `?? 0` couvre un backend pas encore redéployé.
        setCompte({
          unread: n, actions: r.data?.actions ?? 0, infos: r.data?.infos ?? 0,
          non_vues: r.data?.non_vues ?? r.data?.actions ?? 0,
          a_faire: r.data?.a_faire ?? r.data?.actions ?? 0,
        })
        // Un succès lève immédiatement l'indicateur de panne prolongée.
        unreadFailRef.current = 0
        setStalled(false)
        retirerTraitees()
      })
      .catch(() => {
        unreadFailRef.current += 1
        if (unreadFailRef.current >= STALL_THRESHOLD) setStalled(true)
      })
  }

  const load = () => {
    reportingApi.getNotifications()
      .then((r) => { setData(r.data); setDerivedError(false) })
      .catch(() => { setData(null); setDerivedError(true) })
      .finally(() => setLoaded(true))
    refreshFeed()
  }

  // VX56 — les deux cadences (rafraîchissement complet 3 min, sondage léger
  // 30 s) sont désormais SUSPENDUES quand l'onglet est masqué et rafraîchies
  // immédiatement au retour, via le hook partagé avec `useChatPolling`.
  // `checkUnread` n'est plus appelé À L'INTÉRIEUR de `load` (VX56) : le hook
  // partagé les programme déjà tous les deux au montage — les enchaîner ici
  // aurait doublé chaque appel (mount + tous les ~3 min quand les deux
  // cadences coïncident).
  const { resume: resumePolling } = useVisibilityAwarePolling([
    { fn: load, intervalMs: 3 * 60 * 1000 },
    { fn: checkUnread, intervalMs: 30 * 1000 },
  ])

  // NT-13 — les compteurs suivent le geste, sans attendre le sondage : les
  // lignes `ids` passent à lu (ou à non lu). Le repère du sondage suit aussi :
  // remettre une ligne « non lue » n'est pas une arrivée (ni bip, ni toast).
  const basculer = (ids, lu) => {
    const changees = feed.filter((n) => ids.includes(n.id) && Boolean(n.read) !== lu)
    const actions = changees.filter((n) => n.is_action).length
    const sens = lu ? -1 : 1
    const borne = (v) => Math.max(0, v)
    setFeed((prev) => prev.map((n) => (ids.includes(n.id) ? { ...n, read: lu } : n)))
    setCompte((c) => ({
      ...c,
      unread: borne(c.unread + sens * changees.length),
      actions: borne(c.actions + sens * actions),
      infos: borne(c.infos + sens * (changees.length - actions)),
      non_vues: lu ? borne(c.non_vues - actions) : c.non_vues,
    }))
    if (prevUnreadRef.current !== null) {
      prevUnreadRef.current = borne(prevUnreadRef.current + sens * changees.length)
    }
  }

  // Marque une notification persistée comme lue, puis recharge le compteur.
  // On ne met à jour l'UI QUE si le serveur a confirmé (succès) : un échec ne
  // doit pas faire chuter le compteur faussement — le prochain poll fait foi.
  const markOne = (id) => {
    notificationsApi.markRead(id).then(() => basculer([id], true)).catch(() => {})
  }

  // VX208(c) — bouton « Marquer non-lu » : `mark_unread` (`views.py:68`,
  // `notificationsApi.js:11`) existait déjà sans le moindre consommateur.
  const markOneUnread = (id) => {
    notificationsApi.markUnread(id).then(() => basculer([id], false)).catch(() => {})
  }

  // VX208(c) — « Tout lu » cesse d'être irréversible : le backend renvoie
  // désormais les `ids` précisément marqués (`mark_all_read`, `views.py`),
  // capturés AVANT la mise à jour — l'« Annuler » restaure PRÉCISÉMENT ces
  // notifications (jamais « toutes les non lues au moment du clic », qui
  // pourrait en inclure de nouvelles arrivées entre-temps) via `mark_unread`
  // un par un (best-effort, chaque échec individuel n'empêche pas les autres).
  const markAll = () => {
    notificationsApi.markAllRead().then((r) => {
      const ids = r.data?.ids ?? []
      const prevFeed = feed
      const prevCompte = compte
      setFeed((prev) => prev.map((n) => ({ ...n, read: true })))
      setCompte((c) => ({ ...c, unread: 0, actions: 0, infos: 0, non_vues: 0 }))
      prevUnreadRef.current = 0
      toastWithUndo({
        message: `${ids.length || 'Tout'} marqué${ids.length > 1 ? 's' : ''} lu.`,
        onUndo: () => {
          setFeed(prevFeed)
          setCompte(prevCompte)
          prevUnreadRef.current = prevCompte.unread
          ids.forEach((id) => { notificationsApi.markUnread(id).catch(() => {}) })
        },
      })
    }).catch(() => {})
  }

  // VX217(b) — « Tout marquer lu » sur un GROUPE plié (VX208 dédoublonnage
  // par `link`, `n.ids` = les ids UNITAIRES sous-jacents). Boucle sur les
  // mêmes mutations `markRead`/`markUnread` déjà existantes — aucune
  // nouvelle mutation serveur — avec un `toastWithUndo` restaurant EXACTEMENT
  // l'état d'avant (mêmes ids, jamais « tout »).
  const markGroupRead = (n) => {
    const idsToMark = (n.ids || [n.id]).filter((id) => {
      const original = feed.find((f) => f.id === id)
      return original && !original.read
    })
    if (idsToMark.length === 0) return
    const prevFeed = feed
    const prevCompte = compte
    basculer(idsToMark, true)
    idsToMark.forEach((id) => { notificationsApi.markRead(id).catch(() => {}) })
    toastWithUndo({
      message: `${idsToMark.length} notification${idsToMark.length > 1 ? 's' : ''} marquée${idsToMark.length > 1 ? 's' : ''} lue${idsToMark.length > 1 ? 's' : ''}.`,
      onUndo: () => {
        setFeed(prevFeed)
        setCompte(prevCompte)
        prevUnreadRef.current = prevCompte.unread
        idsToMark.forEach((id) => { notificationsApi.markUnread(id).catch(() => {}) })
      },
    })
  }

  // NT-20 — `geste(id)` sur chaque notification de la ligne : elle part tout de
  // suite, revient si le serveur refuse, et « Annuler » la rouvre.
  const retirer = (n, geste, message) => {
    const ids = n.ids || [n.id]
    const avant = { feed, compte, repere: prevUnreadRef.current }
    const remettre = () => {
      setFeed(avant.feed)
      setCompte(avant.compte)
      prevUnreadRef.current = avant.repere
    }
    basculer(ids, true)
    setFeed((prev) => prev.filter((f) => !ids.includes(f.id)))
    setCompte((c) => ({ ...c, a_faire: Math.max(0, c.a_faire - ids.length) }))
    Promise.all(ids.map(geste)).then(() => toastWithUndo({
      message,
      onUndo: () => Promise.all(ids.map((id) => notificationsApi.rouvrir(id)))
        .then(() => { prevUnreadRef.current = null; refreshFeed(); checkUnread() }).catch(() => toastError('La ligne n’a pas pu être rouverte.')),
    })).catch(() => {
      remettre()
      toastError('Le geste n’a pas été enregistré. Réessayez.')
    })
  }
  const terminer = (n) => retirer(n, (id) => notificationsApi.terminer(id), 'Terminé.')
  const reporter = (n, c) => retirer(
    n, (id) => notificationsApi.reporter(id, c.choix), `Reporté : ${c.libelle}, ${retourCourt(c.quand)}.`)

  // NT-21 — répondre à une citation : une note sur la fiche du prospect, qui
  // prévient à son tour la personne citée ; la ligne est alors terminée.
  const repondre = (n, lead, texte) => import('../../api/crmApi')
    .then(({ default: crmApi }) => crmApi.noterLead(
      lead, n.auteur_compte ? `@${n.auteur_compte} ${texte}` : texte))
    .then(() => terminer(n))

  // NTADM19 — chargement PARESSEUX des annonces : uniquement quand le panneau
  // est ouvert (jamais au montage de la coquille).
  useEffect(() => {
    if (open) refreshAnnonces()
  }, [open, refreshAnnonces])

  // NT-13 — la pastille : les « à faire » jamais vus (notifications, échéances
  // calculées, approbations du compteur partagé VX207). Jamais une information.
  const approbations = showApprobationsRow ? approbationsTotal : 0
  const calculees = visibles(data, isPathVisible)
    .flatMap((g) => data[g.id].map((e) => `${g.id}-${e.id}`))
  // Cloche ouverte = tout est vu, y compris ce qui arrive pendant ce temps.
  const total = open ? 0 : compte.non_vues + nonVues(calculees, approbations, vues)

  const toutEstVu = () => {
    setVues(retenirVues(utilisateurId, calculees, approbations))
    if (compte.non_vues === 0) return
    setCompte((c) => ({ ...c, non_vues: 0 }))
    notificationsApi.marquerVues().catch(() => {})
  }
  const ouvrir = () => { toutEstVu(); setOpen(true) }
  const fermer = () => { toutEstVu(); setOpen(false) }

  // Un clic hors du panneau ouvert le ferme.
  useEffect(() => {
    if (!open) return undefined
    const onDoc = (e) => {
      // « Annuler » vit dans le message, hors du panneau : il ne le ferme pas.
      if (e.target.closest?.('[data-sonner-toaster]')) return
      if (ref.current && !ref.current.contains(e.target)) fermer()
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  })

  // VX82 — préfixe `(N)` sur le titre d'onglet quand des notifications sont
  // non lues (chrome navigateur vivant). La cloche vit dans le header, monté
  // pour toute la durée de vie du SPA — contrairement à `useDocumentTitle`
  // (page-scoped, restaure l'ancien titre au démontage), on RETIRE puis
  // RÉAPPLIQUE juste le préfixe à chaque changement de `total`, sans jamais
  // toucher au reste du titre — ainsi ça compose sans ordre imposé avec le
  // titre de page posé par `useDocumentTitle` (peu importe lequel des deux
  // effets tourne en dernier après une navigation).
  useEffect(() => {
    const stripped = document.title.replace(/^\(\d+\+?\)\s*/, '')
    document.title = total > 0 ? `(${total > 99 ? '99+' : total}) ${stripped}` : stripped
     
  }, [total, location.pathname])

  // APRF43 : un lien de téléchargement servi par Django (`/api/…`) est un
  // chargement complet du navigateur, jamais une route de l'application.
  const goto = (path) => {
    if (path.startsWith('/api/')) window.location.assign(path)
    else navigate(path)
    fermer()
  }

  // Demande l'autorisation à la DEMANDE de l'utilisateur (clic), jamais avant.
  // Ne lève jamais : tout échec → no-op silencieux.
  const askPush = async () => {
    if (!pushSupported()) { setPerm('unsupported'); return }
    try {
      const res = await Notification.requestPermission()
      setPerm(res)
      // Le backend web-push (abonnement VAPID) n'existe pas encore ; on s'arrête
      // proprement ici. Si une clé VAPID et un service worker sont présents,
      // l'abonnement réel pourra être branché plus tard sans changer cette UI.
    } catch {
      // Permission refusée / API indisponible : on ne casse rien.
      setPerm('unsupported')
    }
  }

  // Un type que le serveur ne dit pas « à faire » est une information (NT-12).
  const lignes = dedupeByLink(feed.filter((n) => Boolean(n.is_action) === (vue === 'a_faire')))
  const sections = [
    ['Nouveau', lignes.filter((n) => !n.read)],
    ['Précédent', nonLuesSeules ? [] : lignes.filter((n) => n.read)],
  ].filter(([, l]) => l.length > 0)
  const echeances = compterEcheances(data, approbations, isPathVisible)
  const onglets = [
    ['a_faire', 'À faire', compte.a_faire + echeances],
    ['info', 'Pour information', infosNonLues + annoncesNonLues],
  ]
  const vide = lignes.length === 0
    && (vue === 'a_faire' ? echeances === 0 : annonces.length === 0)

  // L'invite ne s'affiche QUE : cloche ouverte, push supporté, permission encore
  // « default » (jamais demandée), clé VAPID présente, et non fermée par l'user.
  const showPrompt =
    open && perm === 'default' && pushSupported() &&
    Boolean(VAPID_PUBLIC_KEY) && !promptDismissed

  return (
    <div className="nb-wrap" ref={ref}>
      <button
        type="button"
        className="nb-btn"
        // « Notifications : 4 », pas « Notifications (4) » : axe-core 4.14 retire du nom ce qui est entre parenthèses,
        // le chiffre de la pastille doit y être un mot (label-content-name-mismatch). Même forme que la cloche de Tâches.
        aria-label={`Notifications : ${total > 99 ? '99+' : total}`}
        onClick={open ? fermer : ouvrir}
      >
        <Bell size={19} aria-hidden="true" />
        {total > 0 && <span className="nb-badge">{total > 99 ? '99+' : total}</span>}
      </button>
      {open && (
        <div className="nb-panel" role="menu">
          {stalled && (
            <button
              type="button"
              className="nb-stalled"
              onClick={() => { unreadFailRef.current = 0; setStalled(false); resumePolling() }}
            >
              Mise à jour interrompue — reprendre
            </button>
          )}
          <div className="nb-header">
            Notifications
            <span className="nb-header-actions">
              {feedUnread > 0 && (
                <button type="button" className="nb-link-btn" onClick={markAll}>
                  <Check size={13} aria-hidden="true" /> Tout marquer lu
                </button>
              )}
              <button type="button" className="nb-link-btn"
                      onClick={() => goto('/parametres/notifications')}
                      aria-label="Préférences de notifications">
                <Settings size={13} aria-hidden="true" />
              </button>
            </span>
          </div>

          {showPrompt && (
            <div className="nb-push-prompt">
              <button type="button" className="nb-push-close"
                      onClick={() => setPromptDismissed(true)}
                      aria-label="Masquer l'invite">
                <X size={13} aria-hidden="true" />
              </button>
              <div className="nb-push-title">Activer les notifications</div>
              <div className="nb-push-text">
                Recevez une alerte pour vos relances, garanties et impayés, même
                quand l'onglet est fermé.
              </div>
              <button type="button" className="nb-push-btn" onClick={askPush}>
                Autoriser
              </button>
            </div>
          )}

          {!loaded ? (
            <div className="nb-empty">Chargement…</div>
          ) : (
            <>
              <div className="nb-vues" role="tablist" aria-label="Notifications">
                {onglets.map(([id, libelle, n]) => (
                  <button key={id} type="button" role="tab" aria-selected={vue === id}
                          className="nb-vue" onClick={() => setVue(id)}>
                    {libelle}{n > 0 && ` · ${n > 99 ? '99+' : n}`}
                  </button>
                ))}
              </div>
              {lignes.length > 0 && (
                <label className="nb-filtre">
                  <input type="checkbox" checked={nonLuesSeules}
                         onChange={(e) => setNonLuesSeules(e.target.checked)} />
                  Non lues seulement
                </label>
              )}
              {(derivedError || feedError) && vide ? (
                <div className="nb-empty nb-error" role="alert">
                  Notifications indisponibles
                </div>
              ) : vide ? (
                <div className="nb-empty">
                  {vue === 'a_faire' ? 'Rien n’attend un geste de vous.' : 'Aucune information récente.'}
                </div>
              ) : nonLuesSeules && lignes.length > 0 && sections.length === 0 ? (
                <div className="nb-empty">Tout est lu.</div>
              ) : null}
              {sections.map(([titre, liste]) => (
                <section key={titre} aria-label={titre}>
                  <div className="nb-section">{titre}</div>
                  {liste.map((n, i) => (
                    <AttentionPeek key={`peek-${n.id}`} item={n}
                                   onOpen={(it) => it.link && goto(it.link)}>
                      <LigneNotification
                        n={n}
                        onOuvrir={(it) => { if (!it.read) markOne(it.id); if (it.link) goto(it.link) }}
                        onRegler={(it) => goto(`/parametres/notifications#${it.event_type}`)}
                        onLu={(it) => markOne(it.id)}
                        onNonLu={(it) => markOneUnread(it.id)}
                      >
                        {vue === 'a_faire' && (
                          <GestesNotification n={n} principale={i === 0 && !n.read}
                                              onTerminer={terminer} onReporter={reporter}
                                              onRepondre={repondre} />
                        )}
                      </LigneNotification>
                      {/* VX217(b) — plusieurs notifications du même dossier. */}
                      {n.count > 1 && !n.read && (
                        <div className="nb-group-actions">
                          <button type="button" className="nb-link-btn"
                                  onClick={(e) => { e.stopPropagation(); markGroupRead(n) }}>
                            <Check size={12} aria-hidden="true" /> Tout marquer lu ({n.count})
                          </button>
                        </div>
                      )}
                    </AttentionPeek>
                  ))}
                </section>
              ))}
              {vue === 'a_faire' && (
                <EcheancesCloche data={data} approbations={approbations}
                                 isPathVisible={isPathVisible} onOuvrir={goto}
                                 onDecidee={relireApprobations} />
              )}
              {/* NTADM19 — les nouveautés de l'ERP sont des informations. */}
              {vue === 'info' && annonces.length > 0 && (
                <AnnoncesTab annonces={annonces} onMarquerLu={marquerAnnonceLue} />
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
