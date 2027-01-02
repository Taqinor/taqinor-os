// ODY2 — Le Menu d'accueil plein écran : la porte d'entrée de l'ERP.
// ----------------------------------------------------------------------------
// Paradigme ODY (fondateur 2026-08-01, « comme Odoo, en mieux ») : à l'ouverture
// on voit SES apps — celles installées par la société (ModuleToggle, ODX6) ET
// autorisées pour le rôle (ARC47). Rien d'autre.
//
// Règles tenues ici :
//   • source UNIQUE de la liste d'apps = `useInstalledApps()` (ODY1) — jamais
//     un 2ᵉ registre, jamais un filtrage recopié ;
//   • favoris = LA clé partagée VX9/VX10 (`lib/apps/appPrefs.js`), jamais une
//     2ᵉ clé localStorage ; récents = 3 max, même clé que le lanceur VX9 ;
//   • AUCUN fetch bloquant : tout vient du bootstrap `/auth/me/` + du registre ;
//   • type-ahead à la Odoo : taper filtre, Entrée ouvre la première, ↑↓←→
//     naviguent, Échap efface (ODY2) ;
//   • préchargement au survol/focus via la table EXISTANTE `prefetchMap.js`
//     (ODY12) et transition de vue à l'entrée (ODY11) ;
//   • réordonnancement au glisser avec `@dnd-kit/core` SEUL, poignée dédiée
//     donc accessible au clavier (ODY13) ;
//   • fond signature « Lumière sur Nuit » : halo brass ≤8 % sur la surface —
//     seul écran autorisé au dégradé avec ModuleHero (contrainte VXD).
//
// ODY33 (fondateur 2026-08-02, « cet écran et les icônes des apps ne sont PAS
// DU TOUT comme celles d'Odoo ») — le portail est désormais un écran NUIT
// plein écran, dans les DEUX thèmes. Ce n'est pas un oubli du mode clair :
// c'est un seuil, pas un espace de travail, et les tuiles saturées (ODY33,
// ui/AppIcon) n'ont leur éclat que sur la nuit. Tout le contraste de texte du
// portail est donc repris dans index.css (gris lune sur nuit, 6,7 à 14,1:1) au
// lieu des jetons de thème, qui seraient illisibles en clair.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import {
  DndContext, KeyboardSensor, PointerSensor, TouchSensor,
  closestCenter, useDraggable, useDroppable, useSensor, useSensors,
} from '@dnd-kit/core'
import { GripVertical, Inbox, Play, RotateCcw, Search, Star } from 'lucide-react'
import visitesApi from '../../api/visitesApi'
import { etapeTerrain } from '../visites/visiteHelpers'
import useInstalledApps from '../../lib/apps/useInstalledApps'
import {
  readPinned, writePinned, readRecent, pushRecent, readOrder, writeOrder, applyOrder,
  resumeTarget, readLastApp, adopterCompte, readBandeMasquee, writeBandeMasquee,
} from '../../lib/apps/appPrefs'
// ODY29 — préférence « à l'ouverture d'une app » (proposer / toujours
// reprendre / toujours le cockpit), rangée avec les autres réglages VX46.
import { getAppResumePref, APP_RESUME_ALWAYS, APP_RESUME_ASK } from '../preferences/prefs'
import { normalise, grouperApps } from '../../lib/apps/appSearch'
import AppIcon from '../../ui/AppIcon'
import { runAppTransition, marquerIconeSortante } from '../../lib/apps/appTransition'
import { prefetchRoute } from '../../router/prefetchMap'
// ODY14 — premier matin : état vide illustré (variante EmptyState VX40).
import { EmptyState } from '../../ui/EmptyState'
import { Button } from '../../ui/Button'
import { useIsAdmin } from '../../hooks/useHasPermission'
import { badgesDepuisLignes, useATraiter } from '../../lib/apps/useAppBadges'
import BandeATraiter from './BandeATraiter'
import CarteAccueil from '../../features/onboarding/priseEnMain/CarteAccueil'
// ODY6 — LE MÊME écran sert d'accueil mobile : sous 768 px la grille passe en
// 3-4 colonnes (CSS) et le type-ahead bureau cède la place à une barre de
// RECHERCHE tactile. Hook média PARTAGÉ (M158) — jamais une 2e détection.
import { useIsMobile } from '../../ui/ResponsiveDialog'

/* ODY13 — annonces FR du glisser-déposer (le défaut de dnd-kit est anglais).
   Un lecteur d'écran doit pouvoir suivre tout le trajet au clavier. */
function construireAnnonces(nomPour) {
  return {
    onDragStart: ({ active }) => `Déplacement de ${nomPour(active.id)} commencé.`,
    onDragOver: ({ active, over }) => (over
      ? `${nomPour(active.id)} sera placée à la position de ${nomPour(over.id)}.`
      : `${nomPour(active.id)} n’est au-dessus d’aucune position valide.`),
    onDragEnd: ({ active, over }) => (over
      ? `${nomPour(active.id)} déposée à la position de ${nomPour(over.id)}.`
      : `${nomPour(active.id)} reposée à sa place.`),
    onDragCancel: ({ active }) => `Déplacement de ${nomPour(active.id)} annulé.`,
  }
}

const INSTRUCTIONS_LECTEUR = {
  draggable:
    'Appuyez sur Entrée ou Espace sur la poignée pour commencer à déplacer une '
    + 'application. Utilisez les flèches pour choisir sa nouvelle position, '
    + 'Entrée ou Espace pour déposer, Échap pour annuler.',
}

/* CelluleApp — une app de la grille. Trois contrôles FRÈRES, jamais imbriqués
   (un contrôle dans un contrôle est une violation axe `nested-interactive`) :
     1. la tuile (ouvre l'app) — c'est elle qui porte la navigation clavier ;
     2. l'étoile (favori) ;
     3. la poignée de déplacement (ODY13) — SÉPARÉE de la tuile exprès : le
        capteur clavier de dnd-kit s'active sur Entrée/Espace, qui sont déjà
        l'activation native du bouton d'ouverture. Les deux sur le même
        élément se voleraient la touche. */
function CelluleApp({
  app, index, actif, estFavori, reordonnable, badge, reprise,
  onOuvrir, onBasculerFavori, onReprendre, onFocusTuile, onKeyDownTuile, registerRef,
}) {
  const { attributes, listeners, setNodeRef: setDrag, isDragging } = useDraggable({
    id: app.key, disabled: !reordonnable,
  })
  const { setNodeRef: setDrop, isOver } = useDroppable({
    id: app.key, disabled: !reordonnable,
  })
  const setRefs = useCallback((node) => { setDrag(node); setDrop(node) }, [setDrag, setDrop])

  return (
    <div
      ref={setRefs}
      role="listitem"
      // ODY6/ODY31 — ancre DOM stable de la tuile, même convention que
      // `aside.sidebar[data-app]` (ODY4) : les specs Playwright désignent une
      // app par sa CLÉ, jamais par un libellé (que le badge ODY10 rallonge).
      data-app={app.key}
      className={[
        'home-menu-cell',
        isDragging ? 'home-menu-cell--drag' : '',
        isOver ? 'home-menu-cell--over' : '',
      ].filter(Boolean).join(' ')}
      style={app.accent ? { '--module-accent': `var(--module-accent-${app.accent})` } : undefined}
    >
      <button
        type="button"
        ref={(node) => { registerRef(index, node) }}
        className="home-menu-tile"
        tabIndex={actif ? 0 : -1}
        onMouseEnter={() => prefetchRoute(app.to)}
        onFocus={() => { onFocusTuile(index); prefetchRoute(app.to) }}
        onClick={(e) => onOuvrir(app, e.currentTarget.closest('.home-menu-cell'))}
        onKeyDown={(e) => onKeyDownTuile(e, index)}
      >
        <span className="home-menu-tile-iconwrap">
          {/* ODY33 — la tuile du portail est la plus grande des quatre
              surfaces ODY9 : `size="lg"` garde le contrat (64 px, et c'est
              cette valeur qui sert de repli), et `--app-icon-size` est
              rehaussé à la taille du portail — une VARIABLE définie sur
              `.home-menu` (76 px bureau / 64 px au pouce), jamais un nombre
              écrit ici. `appKey` fixe la variante de teinte de l'app. */}
          <AppIcon
            icon={app.icon}
            accent={app.accent}
            appKey={app.key}
            size="lg"
            style={{ '--app-icon-size': 'var(--home-tile-size, 64px)' }}
          />
        </span>
        <span className="home-menu-tile-label">{app.label}</span>
        {/* L5 H2 — ce qui attend la personne dans cette app, avec son mot ;
            rien n'attend → aucun chiffre, la place reste (rien ne bouge). */}
        <span className="home-menu-tile-compte">{badge}</span>
      </button>
      <button
        type="button"
        className="home-menu-tile-pin"
        tabIndex={-1}
        aria-label={estFavori
          ? `Retirer ${app.label} des favoris`
          : `Ajouter ${app.label} aux favoris`}
        onClick={(e) => onBasculerFavori(e, app.key)}
      >
        <Star size={13} strokeWidth={1.75} aria-hidden="true" fill={estFavori ? 'currentColor' : 'none'} />
      </button>
      {reordonnable && (
        <button
          type="button"
          className="home-menu-tile-grip"
          aria-label={`Déplacer ${app.label}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical size={13} strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
      {/* ODY29 — « Reprendre » : QUATRIÈME contrôle frère (jamais imbriqué dans
          la tuile — `nested-interactive`). Il n'apparaît que si cette app a
          vraiment un ailleurs à proposer, et seulement sous la préférence
          « proposer » : sous « toujours reprendre » c'est la tuile elle-même
          qui y mène, sous « toujours le cockpit » rien n'est proposé.
          `tabIndex={-1}` comme l'étoile et la poignée : la grille garde son
          parcours clavier tuile-à-tuile (une tuile = une tabulation), et le
          chemin clavier de la reprise est la préférence « toujours reprendre ». */}
      {reprise && (
        <button
          type="button"
          className="home-menu-tile-resume"
          tabIndex={-1}
          title={`Reprendre : ${reprise}`}
          aria-label={`Reprendre ${app.label} où vous en étiez`}
          onClick={(e) => onReprendre(e, app, reprise)}
        >
          <RotateCcw size={11} strokeWidth={2} aria-hidden="true" />
          <span className="home-menu-tile-resume-label">Reprendre</span>
        </button>
      )}
    </div>
  )
}

/* AVIS62 — « Ma journée » du technicien, lue UNE fois (aucun appel sans l'app
   Visites ; un échec de lecture ne casse jamais le menu). E6 : « aucune visite »
   et « lecture en panne » sont deux états distincts ; `relire` réessaie, et rien
   ne s'affiche la première seconde d'attente. AVIS330 : cette
   lecture sert la carte « Reprendre la visite » (arrivée pointée, non terminée,
   même règle que `MaJourneePage`). */
function useMaJournee(aAppVisites) {
  const [visites, setVisites] = useState([])
  // 'attente' → 'lente' (1 s) → 'lue' | 'panne' → 'relance' (nouvel essai).
  const [etat, setEtat] = useState('attente')
  const [essai, setEssai] = useState(0)
  useEffect(() => {
    if (!aAppVisites) return undefined
    let actif = true
    const lenteur = setTimeout(() => setEtat((e) => (e === 'attente' ? 'lente' : e)), 1000)
    visitesApi.getMaJournee()
      .then((res) => {
        if (!actif) return
        // `jourServi` : la date du serveur, pour ne proposer QUE la visite du jour.
        const jour = res?.data?.date ?? null
        setVisites((res?.data?.visites ?? []).map((v) => ({ ...v, jourServi: jour })))
        setEtat('lue')
      })
      // 403 = ce compte n’a pas ce droit : réessayer n’y changerait rien.
      .catch((e) => { if (actif) setEtat(e?.response?.status === 403 ? 'lue' : 'panne') })
      .finally(() => clearTimeout(lenteur))
    return () => { actif = false; clearTimeout(lenteur) }
  }, [aAppVisites, essai])
  const relire = () => { setEtat('relance'); setEssai((n) => n + 1) }
  return { visites, etat, relire }
}

/* Finale L5 (K6 : démarrer la visite du jour en 2 gestes depuis l'ouverture) —
   le prochain jalon de la visite DU JOUR se pointe dès l'accueil, par la même
   file hors ligne que « Ma journée » (chargée à la demande). */
async function pointerJalonAccueil(visiteId, jalon) {
  const { pointerJalon, positionAppareil } = await import('../../features/visites/visitesOffline')
  return pointerJalon(visiteId, jalon, await positionAppareil())
}

/* L5 H9 — la tuile « Approbations », posée par l'accueil (pas un module du
   registre) : la boîte vit dans ANALYSE, ouverte à tous les paliers — qui n'a
   pas ANALYSE n'a pas la tuile. En dernière place de la grille par défaut. */
function avecTuileApprobations(apps) {
  const analyse = apps.find((a) => a.key === 'reporting')
  if (!analyse) return apps
  return [...apps, {
    key: 'approbations',
    label: 'APPROBATIONS',
    to: '/approbations',
    accent: analyse.accent,
    description: 'Les demandes à approuver',
    icon: <Inbox size={17} strokeWidth={1.75} aria-hidden="true" />,
  }]
}

export default function HomeMenu() {
  const navigate = useNavigate()
  const appsInstallees = useInstalledApps()
  const apps = useMemo(() => avecTuileApprobations(appsInstallees), [appsInstallees])
  const {
    visites: maJournee, etat: etatJournee, relire: relireJournee,
  } = useMaJournee(apps.some((a) => a.key === 'visites'))
  const visiteCommencee = maJournee.find(
    (v) => etapeTerrain(v, {}, { parHorodatage: true }) === 'terminer' && v.arrivee_le,
  ) ?? null
  const visiteADemarrer = visiteCommencee ? null : (maJournee.find((v) => (
    v.jourServi && v.date_prevue === v.jourServi
    && ['route', 'arrivee'].includes(etapeTerrain(v, {}, { parHorodatage: true }))
  )) ?? null)
  const etapeADemarrer = visiteADemarrer
    ? etapeTerrain(visiteADemarrer, {}, { parHorodatage: true }) : null
  const [jalonEnVol, setJalonEnVol] = useState(false)
  const [jalonErreur, setJalonErreur] = useState('')
  const pointerDepuisAccueil = async () => {
    setJalonEnVol(true); setJalonErreur('')
    try {
      await pointerJalonAccueil(
        visiteADemarrer.id, etapeADemarrer === 'route' ? 'demarrer_route' : 'arriver')
      navigate(etapeADemarrer === 'route' ? '/visites' : `/visites/${visiteADemarrer.id}`)
    } catch {
      setJalonErreur('Départ non enregistré. Ouvrez Visites et réessayez.')
    } finally {
      setJalonEnVol(false)
    }
  }
  // ODY6 — au pouce, la page n'est plus « un champ qu'on tape » mais « une
  // grille qu'on touche » : le champ ne prend PAS le focus au chargement
  // (le clavier logiciel masquerait la moitié des apps avant tout geste).
  const tactile = useIsMobile()
  // ODY29 — la mémoire de reprise est propre à l'utilisateur ET à la session.
  const userId = useSelector((s) => s.auth.user?.id)
  // Poste partagé — les listes de CE compte, avant leur première lecture ci-dessous.
  const utilisateur = useSelector((s) => s.auth.user)
  useState(() => adopterCompte(utilisateur))
  // L5 E10 — l'interrupteur : sans bande, l'accueil d'avant, au choix du compte.
  const [bandeMasquee, setBandeMasquee] = useState(readBandeMasquee)
  const basculerBande = (masquee) => { writeBandeMasquee(masquee); setBandeMasquee(masquee) }
  // Lues UNE fois au montage : la grille est justement l'écran où l'on revient
  // APRÈS avoir quitté une app, donc l'état du stockage y est déjà à jour.
  const [reprisePref] = useState(getAppResumePref)
  // ODY32 — l'app d'où l'on ressort : c'est SA tuile qui doit récupérer le
  // focus, pour que sortir et revenir ne perde jamais la place du clavier.
  const [derniereApp] = useState(readLastApp)
  // L5 H1/H2 — ce qui attend la personne : la bande ET le chiffre des tuiles,
  // d'un seul appel JAMAIS bloquant (la grille est peinte d'abord).
  const aTraiter = useATraiter()
  const badges = useMemo(() => badgesDepuisLignes(aTraiter.lignes), [aTraiter.lignes])
  const [query, setQuery] = useState('')
  const [pinned, setPinned] = useState(readPinned)
  const [recent] = useState(readRecent)
  const [ordrePerso, setOrdrePerso] = useState(readOrder)
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef(null)
  // Refs des tuiles, indexées par POSITION dans l'ordre de parcours : on y rend
  // le focus impérativement (jamais via un effet sur un nœud conditionnel).
  const tileRefs = useRef([])
  const registerRef = useCallback((index, node) => { tileRefs.current[index] = node }, [])

  // ODY13 — l'ordre PERSONNEL s'applique à la liste issue de la source unique ;
  // une app absente de l'ordre enregistré (nouvellement installée) reste
  // visible, à la fin — jamais perdue.
  const appsOrdonnees = useMemo(() => applyOrder(apps, ordrePerso), [apps, ordrePerso])

  // ODY29 — pour chaque app, la route où l'utilisateur s'était arrêté, ou ''
  // si elle n'existe pas / vaut déjà le cockpit (proposer « Reprendre » vers
  // l'écran où le clic mène déjà serait un faux choix). Odoo, lui, oublie.
  const reprises = useMemo(() => {
    const table = {}
    apps.forEach((a) => {
      const cible = resumeTarget(a.key, userId, a.to)
      if (cible) table[a.key] = cible
    })
    return table
  }, [apps, userId])

  const sections = useMemo(
    () => grouperApps(appsOrdonnees, { query, pinned, recent }),
    [appsOrdonnees, query, pinned, recent],
  )
  // Ordre de parcours clavier = concaténation des sections dans l'ordre affiché.
  const ordre = useMemo(() => sections.flatMap((s) => s.apps), [sections])

  // Réordonner une grille FILTRÉE n'a pas de sens (l'utilisateur ne voit pas où
  // l'app atterrit) : le glisser n'est actif qu'au repos.
  const recherche = !!normalise(query)
  const reordonnable = !recherche
  // ODY14 — le CTA « Ouvrir Applications » n'a de sens que pour un admin : un
  // non-admin n'y accéderait qu'à un refus (ODX5 est gaté Directeur).
  const estAdmin = useIsAdmin()

  // La requête a changé : la première tuile redevient l'active (« Entrée ouvre
  // la première »). Ajustement en phase de rendu (patron React « ajuster l'état
  // quand une valeur change »), pas d'effet-setState.
  const [lastQuery, setLastQuery] = useState(query)
  if (query !== lastQuery) {
    setLastQuery(query)
    setActiveIndex(0)
  }

  // ODY11 — entrer dans une app : la pastille cliquée est animée à part (View
  // Transitions quand dispo), sinon le fondu de route existant (VX134(c))
  // suffit, et sous `prefers-reduced-motion` c'est INSTANTANÉ. La navigation
  // n'est JAMAIS conditionnée à la réussite de l'effet (cf. appTransition.js).
  // ODY29 — où mène un clic sur la tuile : le cockpit, SAUF sous la préférence
  // « toujours reprendre », qui entre directement là où l'utilisateur s'était
  // arrêté. Le clavier (Entrée sur la recherche) suit la MÊME règle.
  const destinationDe = useCallback((app) => {
    if (!app) return ''
    const reprise = reprises[app.key]
    return reprisePref === APP_RESUME_ALWAYS && reprise ? reprise : app.to
  }, [reprises, reprisePref])

  const ouvrir = useCallback((app, node, cible) => {
    if (!app) return
    const destination = cible || destinationDe(app)
    pushRecent(app.key)
    const nettoyer = marquerIconeSortante(node)
    const transition = runAppTransition(() => navigate(destination))
    if (transition?.finished?.then) transition.finished.then(nettoyer, nettoyer)
    else nettoyer()
  }, [navigate, destinationDe])

  // « Reprendre » : même entrée d'app, destination explicite.
  const reprendre = useCallback((event, app, cible) => {
    event.stopPropagation()
    event.preventDefault()
    ouvrir(app, event.currentTarget.closest('.home-menu-cell'), cible)
  }, [ouvrir])

  const basculerFavori = useCallback((event, key) => {
    event.stopPropagation()
    event.preventDefault()
    setPinned((courant) => {
      const suivant = courant.includes(key)
        ? courant.filter((k) => k !== key)
        : [...courant, key]
      writePinned(suivant)
      return suivant
    })
  }, [])

  const focusTuile = useCallback((index) => {
    setActiveIndex(index)
    const node = tileRefs.current[index]
    if (node && typeof node.focus === 'function') node.focus()
  }, [])

  // Clavier du CHAMP de recherche : ↓/→ entrent dans la grille, Entrée ouvre la
  // première app, Échap efface la requête.
  const onSearchKeyDown = useCallback((event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      setQuery('')
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      ouvrir(ordre[0], tileRefs.current[0]?.closest?.('.home-menu-cell'))
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      if (ordre.length === 0) return
      event.preventDefault()
      focusTuile(0)
    }
  }, [ordre, ouvrir, focusTuile])

  // Clavier des TUILES : flèches (grille linéarisée — l'ordre visuel suit
  // l'ordre du DOM), Home/Fin, Entrée/Espace ouvre (sémantique native du
  // bouton), Échap efface et rend le focus au champ. Toute autre touche
  // imprimable renvoie la frappe dans le champ : le type-ahead reste vrai même
  // le focus dans la grille.
  const onTileKeyDown = useCallback((event, index) => {
    const { key } = event
    if (key === 'ArrowRight' || key === 'ArrowDown') {
      event.preventDefault()
      focusTuile(Math.min(index + 1, ordre.length - 1))
      return
    }
    if (key === 'ArrowLeft' || key === 'ArrowUp') {
      event.preventDefault()
      if (index === 0) { inputRef.current?.focus(); return }
      focusTuile(index - 1)
      return
    }
    if (key === 'Home') { event.preventDefault(); focusTuile(0); return }
    if (key === 'End') { event.preventDefault(); focusTuile(ordre.length - 1); return }
    if (key === 'Escape') {
      event.preventDefault()
      setQuery('')
      inputRef.current?.focus()
      return
    }
    // Espace est EXCLU : sur un <button>, il active (sémantique native), il ne
    // se tape pas dans la recherche.
    if (key.length === 1 && key !== ' ' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault()
      setQuery((q) => q + key)
      inputRef.current?.focus()
    }
  }, [ordre.length, focusTuile])

  // ODY13 — capteurs : souris/tactile avec seuil d'activation (un clic ne doit
  // jamais démarrer un glisser) + capteur CLAVIER natif de @dnd-kit/core.
  // `@dnd-kit/sortable` n'est PAS installé et reste interdit (NE PAS FAIRE VX).
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  )

  const nomPour = useCallback(
    (key) => appsOrdonnees.find((a) => a.key === key)?.label ?? String(key),
    [appsOrdonnees],
  )
  const announcements = useMemo(() => construireAnnonces(nomPour), [nomPour])

  const onDragEnd = useCallback(({ active, over }) => {
    if (!over || over.id === active.id) return
    const cles = appsOrdonnees.map((a) => a.key)
    const depuis = cles.indexOf(active.id)
    const vers = cles.indexOf(over.id)
    if (depuis < 0 || vers < 0) return
    const [deplacee] = cles.splice(depuis, 1)
    cles.splice(vers, 0, deplacee)
    setOrdrePerso(cles)
    // Persistance par utilisateur (localStorage) + notification : le lanceur
    // VX9 lit la MÊME clé, donc grille et lanceur restent dans le même ordre.
    writeOrder(cles)
  }, [appsOrdonnees])

  // Focus initial, UNE fois par montage de l'écran :
  //   • ODY32 — si l'on ressort d'une app, le focus revient sur SA tuile (le
  //     voyage aller-retour ne perd pas la place du clavier) ;
  //   • sinon, sur BUREAU, le champ : la page EST le type-ahead ;
  //   • ODY6 — au pouce, ni l'un ni l'autre : donner le focus au champ ferait
  //     surgir le clavier logiciel par-dessus la grille avant tout geste.
  // `RouteFocus` (VX197) pose le focus sur `<main>` à chaque navigation ; cet
  // effet, monté PLUS BAS dans l'arbre, s'exécute après lui et précise la
  // cible. Si l'ordre changeait un jour, le repli resterait `<main>` — moins
  // fin, jamais cassé.
  const focusInitialFait = useRef(false)
  // Focus initial UNE SEULE FOIS (garde par ref) : ni boucle, ni cascade —
  // `focusTuile` pose l'index actif pour que le focus DOM et l'etat restent
  // d'accord. La garde rend l'effet strictement non reentrant.
  useEffect(() => {
    if (focusInitialFait.current) return
    focusInitialFait.current = true
    if (tactile) return
    const index = ordre.findIndex((a) => a.key === derniereApp)
    if (index >= 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- focus initial de la tuile (effet de bord DOM) (D-ENF22)
      focusTuile(index)
      return
    }
    inputRef.current?.focus()
  }, [tactile, ordre, derniereApp, focusTuile])

  // Index de parcours clavier = position à plat, toutes sections confondues.
  // Calculé une fois par section (décalage cumulé) plutôt qu'en incrémentant une
  // variable PENDANT le rendu : une mutation au fil du JSX se rejoue faux si
  // React re-rend partiellement (StrictMode, rendu concurrent).
  const decalages = useMemo(() => {
    const acc = []
    let n = 0
    for (const s of sections) { acc.push(n); n += s.apps.length }
    return acc
  }, [sections])

  // Les visites en panne ne se disent qu'une fois : par la bande quand elle le
  // sait, et son « Réessayer » relit aussi la journée.
  const bandeDitVisites = !bandeMasquee && (aTraiter.nonCharge.includes('visites') || (
    (aTraiter.etat === 'panne' || aTraiter.etat === 'relance')
    && aTraiter.lignes.length === 0 && aTraiter.nonCharge.length === 0))
  const reessayerBande = () => {
    aTraiter.relire()
    if (etatJournee === 'panne') relireJournee()
  }

  const recherchePortail = (
    <div className="home-menu-searchbar">
      <Search size={16} strokeWidth={1.75} aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        className="home-menu-search-input"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={onSearchKeyDown}
        placeholder="Rechercher une application…"
        aria-label="Rechercher une application"
        autoComplete="off"
        // ODY6 — clavier logiciel de RECHERCHE (touche « Rechercher »
        // plutôt que « Entrée ») ; la taille ≥16px imposée en CSS empêche
        // iOS de zoomer sur le champ au focus.
        inputMode="search"
        enterKeyHint="search"
      />
    </div>
  )

  return (
    <div
      className={`home-menu${tactile ? ' home-menu--tactile' : ''}`}
      data-testid="home-menu"
    >
      {/* Fond signature « Lumière sur Nuit » — purement décoratif. */}
      <div className="home-menu-glow" aria-hidden="true" />

      <div className="home-menu-inner">
        <header className="home-menu-head">
          <h2 className="home-menu-title">Mes applications</h2>
          <p className="home-menu-subtitle">
            {tactile
              ? 'Touchez une application pour y entrer.'
              : 'Choisissez une application pour y entrer. Tapez pour filtrer.'}
          </p>
          {bandeMasquee && (
            <Button type="button" variant="ghost" className="home-menu-bande-remettre" onClick={() => basculerBande(false)}>
              Afficher « À traiter »
            </Button>
          )}
        </header>

        {/* C-03 — la connexion mène ici : au téléphone, la prise en main s'y lit. */}
        {tactile && <CarteAccueil className="mb-4" />}

        {bandeMasquee && recherchePortail}

        {etatJournee === 'lente' && (
          <p role="status" className="mb-3 text-sm">Visites du jour : chargement…</p>
        )}
        {!bandeDitVisites && (etatJournee === 'panne' || etatJournee === 'relance') && (
          <div role="status" className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>Visites du jour : non chargé</span>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={etatJournee === 'relance'}
              onClick={relireJournee}
            >
              Réessayer
            </Button>
          </div>
        )}

        {visiteCommencee && (
          <Button
            type="button"
            className="mb-3 min-h-14 w-full"
            onClick={() => navigate(`/visites/${visiteCommencee.id}`)}
          >
            <Play size={16} strokeWidth={1.75} aria-hidden="true" />
            {`Reprendre la visite — ${visiteCommencee.lead_nom ?? ''}`.replace(/ — $/, '')}
          </Button>
        )}

        {visiteADemarrer && (
          <div className="mb-3">
            <Button
              type="button"
              className="min-h-14 w-full"
              disabled={jalonEnVol}
              onClick={pointerDepuisAccueil}
            >
              <Play size={16} strokeWidth={1.75} aria-hidden="true" />
              {`${etapeADemarrer === 'route' ? 'En route' : 'Arrivé'} — ${visiteADemarrer.lead_nom ?? 'visite du jour'}${visiteADemarrer.heure_debut ? ` · ${visiteADemarrer.heure_debut}` : ''}`}
            </Button>
            {jalonErreur && <p role="alert" className="mt-1 text-sm text-destructive">{jalonErreur}</p>}
          </div>
        )}

        {!bandeMasquee && (
          <>
            <BandeATraiter
              etat={aTraiter.etat}
              lignes={aTraiter.lignes}
              nonCharge={aTraiter.nonCharge}
              tactile={tactile}
              sansBoutonPlein={Boolean(visiteCommencee || visiteADemarrer)}
              onReessayer={reessayerBande}
              onMasquer={() => basculerBande(true)}
            />
            {recherchePortail}
          </>
        )}

        {sections.length === 0 ? (
          <EmptyState
            illustrated={!recherche}
            className="home-menu-vide"
            title={recherche ? 'Aucun résultat' : 'Aucune app activée'}
            description={recherche
              ? 'Aucune application ne correspond à cette recherche.'
              : (estAdmin
                ? 'Aucune application n’est activée pour votre société. Activez-en dans Paramètres → Applications.'
                : 'Aucune application n’est activée pour votre société, ou votre rôle n’en autorise aucune. Demandez à votre administrateur.')}
            action={!recherche && estAdmin ? (
              <Button asChild>
                <Link to="/parametres?onglet=applications">Ouvrir Applications</Link>
              </Button>
            ) : null}
          />
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            accessibility={{ announcements, screenReaderInstructions: INSTRUCTIONS_LECTEUR }}
            onDragEnd={onDragEnd}
          >
            {sections.map((section, sectionIndex) => (
              <section key={section.id} className="home-menu-section">
                <h3 className="home-menu-section-title">{section.titre}</h3>
                <div className="home-menu-grid" role="list">
                  {section.apps.map((app, appIndex) => {
                    const index = decalages[sectionIndex] + appIndex
                    return (
                      <CelluleApp
                        key={app.key}
                        app={app}
                        index={index}
                        actif={index === activeIndex}
                        estFavori={pinned.includes(app.key)}
                        reordonnable={reordonnable}
                        badge={badges[app.key]}
                        // ODY29 — « Reprendre » n'est proposé QUE sous la
                        // préférence par défaut : les deux autres choix sont
                        // des décisions déjà prises, on ne les redemande pas.
                        // AVIS330 — la carte « Reprendre la visite » tient lieu de pastille.
                        reprise={reprisePref === APP_RESUME_ASK
                          && !(app.key === 'visites' && visiteCommencee)
                          ? reprises[app.key] : ''}
                        onOuvrir={ouvrir}
                        onBasculerFavori={basculerFavori}
                        onReprendre={reprendre}
                        onFocusTuile={setActiveIndex}
                        onKeyDownTuile={onTileKeyDown}
                        registerRef={registerRef}
                      />
                    )
                  })}
                </div>
              </section>
            ))}
          </DndContext>
        )}
      </div>
    </div>
  )
}
