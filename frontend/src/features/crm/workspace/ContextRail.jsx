import {
  useState, useEffect, useCallback, useRef,
} from 'react'
import { useInRouterContext, useSearchParams } from 'react-router-dom'
import { Tabs, TabsList, TabsTrigger, TabsContent, Button } from '../../../ui'
import ActivitiesPanel from '../../../components/ActivitiesPanel'
import VoletPieces from '../../../components/VoletPieces'
import gedApi from '../../../api/gedApi'
import recordsApi from '../../../api/recordsApi'
import fetchAllPages from '../../../utils/fetchAllPages'
import TimelineTab from './TimelineTab'
import NonCharge from './NonCharge'
import DevisTab from './DevisTab'
// VT5 — visite technique terrain (fondateur 2026-09-09) : bouton de création
// depuis la fiche lead + liste des visites déjà planifiées.
import VisiteTab from './VisiteTab'
import CarteConception from './CarteConception'
// WIR14/NTCRM13 — checklist du playbook (progression auto-générée à chaque
// changement de stage, apps/crm/receivers.py) : portée de l'ancien LeadForm
// (section « Playbook », origin/main 2026-07-19) vers un onglet du rail.
import PlaybookChecklistPanel from '../../../pages/crm/leads/PlaybookChecklistPanel'
import { ecrireStockage } from '../../../lib/stockageBestEffort.js'

// LW19 — Rail contexte (zone droite) : `ui/Tabs` (clavier/ARIA gratuits,
// remplace le rail maison sans ARIA — recon 04 §6) avec 4 onglets — Historique
// (défaut), Devis (N), Activités (N), Pièces (N) — mémorisation de l'onglet
// actif PAR SESSION (sessionStorage, blueprint D3). Masqué entièrement en
// création par le shell (LeadWorkspace ne rend `<ContextRail>` qu'en édition).

const TAB_KEY = 'taqinor.lw.contextTab'
const COMPTES = ['nombre d’activités', 'nombre de pièces']
// T2-02 — un lien de notification ouvre un onglet précis (`?onglet=visite`).
const ONGLETS_PAR_LIEN = ['visite', 'devis', 'historique', 'activites', 'pieces']
const readTab = () => {
  const demande = new URLSearchParams(window.location.search).get('onglet')
  if (ONGLETS_PAR_LIEN.includes(demande)) return demande
  try { return sessionStorage.getItem(TAB_KEY) || 'historique' } catch { return 'historique' }
}
const writeTab = (v) => {
  ecrireStockage('session', TAB_KEY, v)
}

// F2 (revue r4) — retire `?onglet=` par le routeur, une seule fois au montage
// (l'onglet a déjà été lu par `readTab` au premier rendu du rail).
function RetirerOngletDuLien() {
  const [params, setParams] = useSearchParams()
  const aOnglet = params.has('onglet')
  const fait = useRef(false)
  useEffect(() => {
    if (fait.current) return
    fait.current = true
    if (!aOnglet) return
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('onglet')
      return next
    }, { replace: true })
  }, [aOnglet, setParams])
  return null
}

// LW20/LW22 — composer (note en cours) + sélection WhatsApp DOIVENT vivre sur
// le MOTEUR (state.composer / state.wa, blueprint D2) pour que la navigation
// J/K/◀▶ (LOAD_LEAD) les vide ATOMIQUEMENT — sinon une note tapée sur le lead A
// ou une sélection de devis pourrait fuiter sur le lead B (recon 05 P1#2/#4).
// Le contrat de props actuel de `ContextRail` (LeadWorkspace.jsx, hors
// périmètre de cette lane) ne transmet PAS encore le `dispatch` du réducteur.
// On accepte un `dispatch` OPTIONNEL et ADDITIF (câblage à venir — voir le
// rapport de fin de lane) : s'il est fourni, on pilote `state.composer`/
// `state.wa` via les actions de l'engine (SET_COMPOSER/RESET_COMPOSER/
// WA_TOGGLE/WA_LANGUE/WA_PREVIEW/WA_RESET, draftCore.js) ; sinon, un repli
// LOCAL réinitialisé sur CHAQUE changement de lead (`state.leadId`) préserve
// la même garantie anti-fuite structurelle, au prix du miroir sessionStorage
// de secours (D2#6) qui reste inactif tant que `dispatch` n'est pas câblé.
export default function ContextRail({
  state, users, historique, historiqueNonLu, refreshHistorique, onAction, dispatch,
  kwcCible, onKwcCibleChange, kwcRefus, onKwcRefusChange, noteEnFeuille = false,
}) {
  const leadId = state.leadId
  const [tab, setTab] = useState(readTab)
  const changeTab = useCallback((v) => { setTab(v); writeTab(v) }, [])

  // T3 — `?onglet=` (lien de notification) ne sert qu'une fois : retiré de l'adresse
  // après lecture, sinon chaque lead ouvert ensuite s'ouvrirait sur cet onglet.
  // F2 (revue r4) — sous un routeur, retiré PAR le routeur (`RetirerOngletDuLien`) :
  // un `history.replaceState` qu'il ne voit pas était remis par `closeForm`.
  const dansRouteur = useInRouterContext()
  useEffect(() => {
    if (dansRouteur) return
    const url = new URL(window.location.href)
    if (!url.searchParams.has('onglet')) return
    url.searchParams.delete('onglet')
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
  }, [dansRouteur])

  // Câblage inter-lanes (lane 4) : « n » / actions de la palette ⌘K ouvrent
  // le bon onglet puis focusent le composer correspondant. Le focus part au
  // frame suivant (l'onglet doit être monté par Radix avant le querySelector).
  useEffect(() => {
    const openNote = () => {
      // Au téléphone, `NoteFeuille` répond à cet événement : le rail et la page ne bougent pas.
      if (noteEnFeuille) return
      changeTab('historique')
      requestAnimationFrame(() => {
        // ORDRE FONDATEUR 2026-08-01 — le composer de note est passé d'une
        // <input> d'une ligne à un <textarea> de trois : ce sélecteur DOIT
        // suivre, sinon le bouton « 📝 Note » du thumbbar ouvre le bon onglet
        // et ne focalise plus rien — un no-op parfaitement silencieux (c'est
        // exactement le bug LW44, sur l'autre composer).
        document.querySelector('.lw-context-timeline .chatter-note-box textarea.chatter-note-input')?.focus()
      })
    }
    const openWa = () => {
      changeTab('devis')
      // LW44 — `ui/Checkbox` est un bouton Radix (`role="checkbox"`), jamais
      // un `<input type="checkbox">` : l'ancien sélecteur ne matchait RIEN,
      // le focus était un no-op silencieux.
      requestAnimationFrame(() => {
        document.querySelector('.lw-context-devis [role="checkbox"]')?.focus()
      })
    }
    // Devis retenu par une cible refusée : l'onglet Devis, sur le champ fautif.
    const montrerCible = () => {
      changeTab('devis')
      requestAnimationFrame(() => {
        const champ = document.getElementById('lw-devis-kwc')
        champ?.scrollIntoView?.({ block: 'center' })
        champ?.focus()
      })
    }
    // Z18 A3-02 — la prise en main ouvre l'onglet qui porte le geste demandé.
    const ouvrirOnglet = (e) => {
      if (ONGLETS_PAR_LIEN.includes(e.detail?.onglet)) changeTab(e.detail.onglet)
      // DT-38 — au téléphone, le rail est sous la fiche : l'amener à l'écran.
      if (e.detail?.montrer) rail.current?.scrollIntoView?.({ block: 'start' })
    }
    window.addEventListener('lw:open-onglet', ouvrirOnglet)
    window.addEventListener('lw:show-kwc-cible', montrerCible)
    window.addEventListener('lw:open-note-composer', openNote)
    window.addEventListener('lw:open-whatsapp-composer', openWa)
    return () => {
      window.removeEventListener('lw:open-onglet', ouvrirOnglet)
      window.removeEventListener('lw:show-kwc-cible', montrerCible)
      window.removeEventListener('lw:open-note-composer', openNote)
      window.removeEventListener('lw:open-whatsapp-composer', openWa)
    }
  }, [changeTab, noteEnFeuille])

  const [openActivites, setOpenActivites] = useState(0)
  const [nbPieces, setNbPieces] = useState(0)
  // Nombres dont la lecture a échoué : nommés sous les onglets, jamais tus.
  const [nonComptes, setNonComptes] = useState([])
  const noterCompte = useCallback((nom, rate) => setNonComptes((l) => {
    const autres = l.filter((x) => x !== nom)
    return rate ? COMPTES.filter((x) => x === nom || autres.includes(x)) : autres
  }), [])

  // LW43 — garde d'identité : `requestedId` capturé À L'ENVOI, comparé au
  // VRAI courant (`leadIdRef`, tenu à jour à chaque rendu) — les compteurs
  // Activités/Pièces du lead A en vol ne peignent plus le lead B après un
  // J/K rapide (même patron `cancelled` que LeadDetailPage.jsx).
  const leadIdRef = useRef(leadId)
  const rail = useRef(null)
  useEffect(() => { leadIdRef.current = leadId })
  const loadCounts = useCallback(() => {
    if (!leadId) return
    const requestedId = leadId
    fetchAllPages((page, { page_size: pageSize } = {}) =>
      recordsApi.getActivities('crm.lead', requestedId, { page, page_size: pageSize }).then((r) => r.data))
      .then((rows) => {
        if (leadIdRef.current !== requestedId) return
        const list = Array.isArray(rows) ? rows : (rows?.results ?? [])
        setOpenActivites(list.filter((a) => !a.done).length)
        noterCompte('nombre d’activités', false)
      })
      .catch(() => { if (leadIdRef.current === requestedId) noterCompte('nombre d’activités', true) })
    gedApi.getPieces({ model: 'crm.lead', id: requestedId })
      .then((r) => {
        if (leadIdRef.current !== requestedId) return
        setNbPieces(r.data.length)
        noterCompte('nombre de pièces', false)
      })
      .catch(() => { if (leadIdRef.current === requestedId) noterCompte('nombre de pièces', true) })
  }, [leadId, noterCompte])

  useEffect(() => { loadCounts() }, [loadCounts])

  const nbDevis = (state.server?.devis ?? []).length

  const [localComposer, setLocalComposer] = useState(state.composer)
  const [localWa, setLocalWa] = useState(state.wa)
  // Réinitialisation garantie à CHAQUE changement de lead (repli local
  // uniquement — l'engine se réinitialise déjà lui-même via LOAD_LEAD).
  // Motif « adjust state during render » (react-hooks v7 interdit le
  // setState synchrone en effet) — même pattern que SectionContact.
  const [localFor, setLocalFor] = useState(leadId)
  if (localFor !== leadId) {
    setLocalFor(leadId)
    setLocalComposer(state.composer)
    setLocalWa(state.wa)
    // Les nombres du lead précédent ne sont pas ceux de celui-ci.
    setOpenActivites(0)
    setNbPieces(0)
    setNonComptes([])
  }

  const composer = dispatch ? state.composer : localComposer
  const setComposer = useCallback((patch) => {
    if (dispatch) dispatch({ type: 'SET_COMPOSER', patch })
    else setLocalComposer((c) => ({ ...c, ...patch }))
  }, [dispatch])
  const resetComposer = useCallback(() => {
    if (dispatch) dispatch({ type: 'RESET_COMPOSER' })
    else setLocalComposer({ note: '', file: null })
  }, [dispatch])

  const wa = dispatch ? state.wa : localWa
  const onWaToggle = useCallback((id) => {
    if (dispatch) { dispatch({ type: 'WA_TOGGLE', id }); return }
    setLocalWa((w) => {
      const set = new Set(w.selected)
      if (set.has(id)) set.delete(id)
      else set.add(id)
      return { ...w, selected: [...set] }
    })
  }, [dispatch])
  const onWaLangue = useCallback((langue) => {
    if (dispatch) { dispatch({ type: 'WA_LANGUE', langue }); return }
    setLocalWa((w) => ({ ...w, langue }))
  }, [dispatch])
  const onWaPreview = useCallback((preview) => {
    if (dispatch) { dispatch({ type: 'WA_PREVIEW', preview }); return }
    setLocalWa((w) => ({ ...w, preview }))
  }, [dispatch])
  const onWaReset = useCallback(() => {
    if (dispatch) { dispatch({ type: 'WA_RESET' }); return }
    setLocalWa((w) => ({ ...w, selected: [], preview: null }))
  }, [dispatch])

  return (
    <aside ref={rail} className="lw-zone lw-rail-context" data-testid="lw-context-rail">
      {dansRouteur && <RetirerOngletDuLien />}
      <Tabs value={tab} onValueChange={changeTab}>
        <TabsList className="lw-context-tabs">
          <TabsTrigger value="historique">Historique</TabsTrigger>
          {/* `.lead-devis-badge` + « N devis » : hook du spec e2e CI-GATED
              devis.spec.js E4 (l'ancien badge d'en-tête LeadForm a disparu
              avec LW13) — la CLASSE est le contrat, le style vient des
              tokens de l'onglet. `.is-zero` (LW31) reprend le modificateur
              atténué de l'ancien en-tête quand le lead n'a encore aucun
              devis. */}
          <TabsTrigger value="devis">
            <span className={`lead-devis-badge${nbDevis ? '' : ' is-zero'}`}>
              {nbDevis ? `${nbDevis} devis` : 'Devis'}
            </span>
          </TabsTrigger>
          <TabsTrigger value="playbook">Playbook</TabsTrigger>
          <TabsTrigger value="activites">Activités{openActivites ? ` (${openActivites})` : ''}</TabsTrigger>
          <TabsTrigger value="pieces">Pièces{nbPieces ? ` (${nbPieces})` : ''}</TabsTrigger>
          {/* VT5 — visite technique terrain. */}
          <TabsTrigger value="visite">Visite</TabsTrigger>
        </TabsList>

        <TabsContent value="historique">
          <TimelineTab
            state={state}
            historique={historique}
            historiqueNonLu={historiqueNonLu}
            refreshHistorique={refreshHistorique}
            onAction={onAction}
            composer={composer}
            setComposer={setComposer}
            resetComposer={resetComposer}
          />
        </TabsContent>

        <TabsContent value="devis">
          <DevisTab
            state={state}
            onAction={onAction}
            wa={wa}
            onWaToggle={onWaToggle}
            onWaLangue={onWaLangue}
            onWaPreview={onWaPreview}
            onWaReset={onWaReset}
            kwcCible={kwcCible}
            onKwcCibleChange={onKwcCibleChange}
            kwcRefus={kwcRefus}
            onKwcRefusChange={onKwcRefusChange}
          />
        </TabsContent>

        <TabsContent value="playbook">
          <PlaybookChecklistPanel leadId={leadId} />
        </TabsContent>

        <TabsContent value="activites">
          <div className="lw-context-activites-head">
            <Button type="button" size="sm" variant="outline" onClick={() => onAction?.('plan')}>
              📋 Appliquer un plan
            </Button>
          </div>
          <ActivitiesPanel model="crm.lead" id={leadId} users={users} onChange={loadCounts} />
        </TabsContent>

        <TabsContent value="pieces">
          <VoletPieces model="crm.lead" id={leadId} onChange={loadCounts} />
        </TabsContent>

        {/* VT5 — visite technique terrain. */}
        <TabsContent value="visite">
          <VisiteTab leadId={leadId} exemple={!!state.server?.exemple}
            datePrevue={state.server?.visite_prevue_le ?? null}
            onConstat={() => onAction?.('refresh')} />
        </TabsContent>
      </Tabs>

      {/* ALEA71 — la conception RANGÉE du lead (moteur unique), lue, jamais calculée.
          Elle arrive après le reste : SOUS les onglets, elle ne pousse ni la note ni le journal. */}
      <div className="lw-context-conception">
        <CarteConception key={leadId} leadId={leadId} creeLe={state.server?.date_creation ?? null} calepinage={state.server?.conception?.calepinage ?? null} />
      </div>

      {/* L'échec arrive après le premier affichage : en bas du rail (collé au bord visible), jamais avant la note. */}
      {nonComptes.length > 0 && (
        <div className="lw-context-nonlu">
          <NonCharge quoi={nonComptes.join(', ')} onReessayer={loadCounts} />
        </div>
      )}
    </aside>
  )
}
