/* Filtres, adresse, session et vues enregistrées de la page des leads. */
import { useEffect, useMemo, useRef, useState, useCallback, useDeferredValue } from 'react'
import crmApi from '../../../api/crmApi'
import { EMPTY_FILTERS } from '../../../features/crm/stages'
import { useSaisieCourte } from '../../../features/crm/useSaisieCourte'
import useCanaux from '../../../features/crm/useCanaux'
import { toastError } from '../../../lib/toast'
// LB49 — vues DE COMPTE (serveur, crm.SavedView) : useSavedViews
// (localStorage) reste aux autres écrans, la page leads passe au variant
// serveur — rang 1 = défaut de connexion, réordonnable.
import { useAccountViews } from '../../../hooks/useAccountViews'
// VX236 — `?equipe=<id>` (lien depuis MesEquipesCard) filtre la liste sur les
// membres de cette équipe — filtre client-side, aucun endpoint nouveau.
import { useEquipeMembreIds } from '../../../hooks/useEquipeMembreIds'
import { buildLeadFacets } from './leadFacets'
import { ajusterVue, bilanRecherche, cherche, etatRouvert, filtrerLeads } from './vuesLeads'
// LB22 — URL partageable (blueprint D5/I7) : module PUR encode/decode
// filtres+vue ↔ URLSearchParams (urlFilters.js) — VALID_VIEWS y vit
// désormais en SEULE source (jamais une 2e liste déclarée ici).
import {
  FILTERS_KEY, VALID_VIEWS, VIEW_KEY, etatDOuverture, hasUrlFilterState, vueOuverture, writeFiltersToParams,
} from './urlFilters'
import useDeepLinkedLead from './useDeepLinkedLead'

export default function useFiltresLeads({ searchParams, leads, currentUser, roleTier, telephone }) {
  // L5F-307 — vue d'ouverture selon la taille, lue une fois à l'arrivée.
  const [ouverture] = useState(() => vueOuverture(telephone))
  // LB22/LB49 — l'adresse, puis la session, puis le défaut : lu UNE fois, par le même
  // calcul que la lecture faite au démarrage (L5F-247). Le défaut de connexion (vue
  // rang 1 du compte) ne s'applique que si ni l'adresse ni la session n'ont décidé.
  const [depart] = useState(() => etatDOuverture(searchParams, telephone))
  const initSource = depart.source
  // Vue active, persistée en session.
  const [view, setView] = useState(depart.view)
  useEffect(() => {
    try { sessionStorage.setItem(VIEW_KEY, view) } catch { console.warn('LeadsPage (LeadsPage) : stockage indisponible') }
  }, [view])

  // Filtres partagés par les quatre vues, gardés en session. Un filtre dans l'adresse
  // la rend seule source ; sinon, VX224 : « Mes leads » pour le rôle `normal`, au tout
  // premier chargement seulement (un choix déjà fait n'est JAMAIS écrasé).
  const [filters, ecrireFiltres] = useState(() => {
    if (hasUrlFilterState(searchParams)) return etatRouvert(depart.filters)
    return (!depart.filtresGardes && roleTier === 'normal') ? { ...depart.filters, mesLeads: true } : depart.filters
  })
  // Barre, panneau, recherche : tout changement passe par `ajusterVue`.
  const setFilters = useCallback((suivant) => ecrireFiltres(
    (avant) => ajusterVue(avant, typeof suivant === 'function' ? suivant(avant) : suivant),
  ), [])
  useEffect(() => {
    try {
      sessionStorage.setItem(FILTERS_KEY, JSON.stringify(filters))
    } catch { console.warn('LeadsPage (onKey) : stockage indisponible') }
  }, [filters])
  // VX187 — `filtrerLeads` recalculait en SYNCHRONE dans le commit de CHAQUE
  // frappe de la recherche (le filtre est mis à jour à chaque `onChange`) :
  // `useDeferredValue` dérive `filtered` d'une valeur qui suit `filters` avec
  // un léger retard (React garde l'input dans la lane URGENTE, le recalcul
  // lourd dans la lane DIFFÉRÉE). `isFiltersStale` (repli visuel possible :
  // atténuer la liste pendant que React rattrape) est vrai UNIQUEMENT durant
  // la fenêtre transitoire — jamais persistant.
  const deferredFilters = useDeferredValue(filters)
  const isFiltersStale = deferredFilters !== filters
  // VX236 — `?equipe=<id>` : filtre additif sur les membres de l'équipe
  // (posé APRÈS filtrerLeads, jamais une 2e logique de filtre dupliquée).
  // LB52 — facettes desktop (rangée sœur conditionnelle) : même helper pur
  // que le panneau mobile de FilterBar.
  const { options: canalOptions } = useCanaux()
  const facets = useMemo(() => buildLeadFacets(filters, canalOptions), [filters, canalOptions])
  const equipeId = searchParams.get('equipe')
  const equipeMembreIds = useEquipeMembreIds(equipeId)
  // Cockpit d'équipe (28/10/2026) : `?owner=<id>` ouvre la liste d'UN membre
  // (même filtre additif client que `?equipe=`).
  const ownerId = searchParams.get('owner')
  const parProprietaire = useCallback(
    (liste) => (ownerId ? liste.filter((l) => String(l.owner) === ownerId) : liste),
    [ownerId])
  // Les liens d'une personne ou d'une équipe restreignent la liste…
  const restreindre = useCallback((liste) => {
    const base = parProprietaire(liste)
    if (!equipeId || !equipeMembreIds) return base
    return base.filter((l) => equipeMembreIds.has(l.owner))
  }, [equipeId, equipeMembreIds, parProprietaire])
  // … sauf sous une recherche, qui porte sur tous les leads lus.
  const retenus = useCallback((filtres) => {
    const trouves = filtrerLeads(leads, filtres, { myUsername: currentUser?.username })
    return cherche(filtres) ? trouves : restreindre(trouves)
  }, [leads, currentUser?.username, restreindre])
  const filtered = useMemo(() => retenus(deferredFilters), [retenus, deferredFilters])
  // Les vues d'analyse (Graphiques, Calendrier, Carte, Prévision) comptent tout
  // le pipeline : les filtres de la personne s'y appliquent, pas la vue d'urgence.
  const pourAnalyse = useMemo(
    () => (deferredFilters.vue ? retenus({ ...deferredFilters, vue: '' }) : filtered),
    [retenus, deferredFilters, filtered],
  )
  // Pool KPI : les leads APRÈS le filtre additif équipe (mais AVANT les
  // filtres utilisateur — la tuile force sa dimension par-dessus `filters`).
  const enRecherche = cherche(filters)
  const kpiPool = useMemo(
    () => (enRecherche ? leads : restreindre(leads)),
    [enRecherche, leads, restreindre],
  )
  const lien = (ownerId && 'owner') || (equipeId && equipeMembreIds && 'equipe') || null
  const recherche = useMemo(
    () => bilanRecherche(leads, deferredFilters, filtered, {
      myUsername: currentUser?.username, restreindre, lien,
    }),
    [leads, deferredFilters, filtered, currentUser?.username, restreindre, lien],
  )

  // LB49 — vues enregistrées DE COMPTE (crm.SavedView) : listées par rang,
  // la n°1 est le défaut appliqué à toute nouvelle connexion, réordonnables
  // depuis les chips (▲▼). L'adaptateur conserve la forme {name, state}
  // attendue par SavedViewsBar/applySavedView/buildShareUrl.
  const {
    views: accountViews, loaded: viewsLoaded, saveView, deleteView, moveView, refresh: refreshViews,
  } = useAccountViews('crm.leads')
  const savedViews = useMemo(
    () => accountViews.map((v) => ({ id: v.id, name: v.name, state: v.payload })),
    [accountViews],
  )
  // AERR117 — boîte maison (plus de `window.prompt`).
  const { demanderSaisie, dialogueSaisie } = useSaisieCourte()
  const saveCurrentView = async () => {
    const name = await demanderSaisie('Enregistrer la vue', 'Nom de la vue enregistrée')
    if (!name) return
    const ok = await saveView(name, { filters, view })
    if (!ok) toastError('Enregistrement impossible — la vue n’est pas enregistrée (nom déjà pris ou serveur injoignable).')
  }
  // L5F-110 — le hook rend `false` quand l'écriture échoue : on le dit, et l'écran ne change pas.
  const deleteSavedView = async (name) => {
    const v = savedViews.find((x) => x.name === name)
    if (v && !(await deleteView(v.id))) {
      toastError(`La vue « ${name} » n’a pas été supprimée.`)
      return
    }
    // Supprimer la vue ACTIVE rend son nom mensonger — retour au libellé neutre.
    setActiveViewName((actif) => (actif === name ? 'Pipeline' : actif))
  }
  const moveSavedView = async (v, dir) => {
    if (!(await moveView(v.id, dir))) toastError('L’ordre des vues n’a pas été enregistré.')
  }
  // L5F-110 — le hook tait une LECTURE en échec (liste vide) : à l'ouverture d'un menu sans vue, on relit pour
  // distinguer « aucune vue » de « pas lue ».
  const [erreurVues, setErreurVues] = useState(false)
  const verifierVues = (ouvert) => {
    if (!ouvert || savedViews.length > 0) return
    crmApi.listSavedViews('crm.leads')
      .then((r) => {
        setErreurVues(false)
        if ((r?.data?.results ?? r?.data)?.length) refreshViews()
      })
      .catch(() => setErreurVues(true))
  }
  // LB50 — libellé du trigger du picker : « Pipeline » par défaut, le nom
  // de la vue enregistrée après application (le compteur, lui, vit toujours).
  const [activeViewName, setActiveViewName] = useState('Pipeline')
  const applySavedView = useCallback((v) => {
    setActiveViewName(v.name)
    ecrireFiltres(etatRouvert({ ...EMPTY_FILTERS, ...(v.state?.filters || v.filters || {}) }))
    const savedView = v.state?.view ?? v.view
    if (VALID_VIEWS.includes(savedView)) setView(savedView)
  }, [])
  // L5F-163 — une vue ou une liste choisie dans la rangée remplace la vue
  // enregistrée : son nom ne reste pas affiché.
  const choisirFiltres = (suivant) => {
    setActiveViewName('Pipeline')
    setFilters(suivant)
  }
  // LB49 — défaut de connexion : la vue RANG 1 s'applique une seule fois,
  // uniquement quand ni l'URL ni la session n'ont déjà décidé (nouvelle
  // connexion nue) — jamais un écrasement d'un état choisi.
  const defaultViewApplied = useRef(false)
  useEffect(() => {
    if (defaultViewApplied.current || !viewsLoaded) return
    defaultViewApplied.current = true
    if (initSource.url || initSource.session) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- réaction à l'ARRIVÉE des vues serveur (une seule fois, gardée par ref) : le défaut de connexion ne peut s'appliquer qu'après la réponse (D-ENF22)
    if (savedViews.length > 0) applySavedView(savedViews[0])
  }, [viewsLoaded, savedViews, initSource, applySavedView])
  // LB26 — « Copier le lien » d'une vue enregistrée (blueprint D5) : sérialise
  // via urlFilters.js (même module que l'URL live) sur une base VIERGE (pas
  // de `?lead=` résiduel dans un lien partagé) — le partage Reda→Meriem
  // devient un simple collage WhatsApp.
  const buildShareUrl = (v) => {
    const vFilters = { ...EMPTY_FILTERS, ...(v.state?.filters || v.filters || {}) }
    // La vue d'une vue enregistrée est un choix : le lien la porte toujours.
    const vView = v.state?.view ?? v.view
    const params = writeFiltersToParams(new URLSearchParams(), vFilters, vView)
    if (vView) params.set('view', vView)
    // Sans vue d'urgence, le lien le dit : une adresse nue ouvrirait « À traiter ».
    if (!vFilters.vue) params.set('vue', '')
    const qs = params.toString()
    return `${window.location.origin}${window.location.pathname}${qs ? `?${qs}` : ''}`
  }

  return {
    ouverture, view, setView, filters, setFilters, isFiltersStale, facets, filtered, pourAnalyse, kpiPool, recherche,
    savedViews, saveCurrentView, deleteSavedView, moveSavedView, erreurVues, verifierVues,
    activeViewName, applySavedView, buildShareUrl, dialogueSaisie, choisirFiltres,
  }
}

// Hook à part : il s'appelle après `useRetourCouche`, qui fournit `adresseLibre`.
export function useAdresseLeads(filters, view, setSearchParams, adresseLibre, ouverture) {
  // LB22 — URL partageable (blueprint D5, invariant I7 : une seule écriture
  // d'URL) : chaque changement de filtres/vue réécrit l'URL en `replace`
  // (jamais un spam d'historique — l'utilisatrice n'a jamais navigué),
  // débouncé 300ms pour ne pas fragmenter chaque frappe de recherche.
  // `applySavedView` (setFilters+setView) traverse ce même effet, aucun
  // câblage séparé nécessaire. `writeFiltersToParams` ne touche QUE ses
  // propres clés : les deep-links `?lead=`/`?new=`/`?equipe=` traversent
  // intacts (mise à jour fonctionnelle sur les derniers params réels, jamais
  // une valeur `searchParams` figée par une closure obsolète).
  // Une navigation en cours (l'utilisatrice part, ou l'étape du Retour bouge)
  // passe avant : l'écriture attend, sinon elle l'annulerait.
  useEffect(() => {
    let t
    const ecrire = () => {
      if (adresseLibre()) setSearchParams((prev) => writeFiltersToParams(prev, filters, view, ouverture), { replace: true })
      else t = setTimeout(ecrire, 50)
    }
    t = setTimeout(ecrire, 300)
    return () => clearTimeout(t)
  }, [filters, view, setSearchParams, adresseLibre, ouverture])
}

export function useLienLead({ searchParams, setSearchParams, leads, leadsLoading }) {
  // Lien profond depuis les ventes : /crm/leads?lead=<id> ouvre la fiche du
  // lead (liste chargée, sinon la fiche elle-même) ; fermer retire le paramètre de l'URL
  // pour que la fiche ne se ré-ouvre pas.
  const wantedLeadId = searchParams.get('lead')
  // Incident 02/10/2026 — repli sur la fiche elle-même quand le lead n'est
  // pas dans la liste chargée (lead ARCHIVÉ) : voir useDeepLinkedLead.
  const [echecLien, setEchecLien] = useState(null)
  const deepLead = useDeepLinkedLead(wantedLeadId, leads, leadsLoading, setEchecLien)

  // Retire le lien profond ?lead=<id> : fiche fermée ou remplacée par une autre,
  // il la rouvrirait.
  const oublierLienProfond = () => {
    if (!searchParams.has('lead')) return
    setSearchParams(prev => {
      const next = new URLSearchParams(prev)
      next.delete('lead')
      return next
    }, { replace: true })
  }

  return { wantedLeadId, echecLien, setEchecLien, deepLead, oublierLienProfond }
}

export function useModeDeplacement(view) {
  /* (B1) — « MODE DÉPLACEMENT » du board au doigt. Le TouchSensor de dnd-kit
     pose un `touchmove` NON PASSIF permanent sur `window` dès qu'il est monté,
     ce qui alourdit TOUT le défilement au doigt de la page, drag ou pas. On ne
     le monte donc, en pointeur grossier, que lorsque ce mode est actif —
     allumé par l'entrée « Réorganiser par glisser » du menu ⋯ ci-dessous,
     éteint par la chip du board. Volontairement NON persisté : il retombe OFF
     à la navigation (ce n'est pas une préférence, c'est un geste). */
  const [dragMode, setDragMode] = useState(false)
  const exitDragMode = useCallback(() => setDragMode(false), [])
  // L'entrée n'a de sens que sur le board : les autres vues n'ont pas de drag.
  const dragModeOffert = view === 'kanban'

  return { dragMode, setDragMode, exitDragMode, dragModeOffert }
}
