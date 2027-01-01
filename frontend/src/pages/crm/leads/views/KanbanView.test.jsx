import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { render, cleanup, screen, fireEvent, waitFor, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import LeadCard from './LeadCard'
import CallLogPopover from '../../../../features/crm/CallLogPopover'
import KanbanView from './KanbanView'
import { NombresExacts } from '../nombresExacts'
import { PIPELINE_STAGES, STAGE_LABELS, NEW_STAGE, COLD_STAGE, SIGNED_STAGE, formatMAD,
  EMPTY_FILTERS } from '../../../../features/crm/stages'
import { compterVues, filtrerLeads } from '../vuesLeads'
import { ConfirmProvider } from '../../../../providers/ConfirmProvider'
import { refusEtape } from '../../../../features/crm/raisonsFroid'
import reportingApi from '../../../../api/reportingApi'
import crmApi from '../../../../api/crmApi'
import { resetProbabilitesEtape } from '../useProbabilitesEtape'
import { mockMatchMedia } from '../../../../test/matchMedia'
import paquet from '../../../../../package.json'
import { exempleContrat } from '../../../../test/fixtures/contractSamples'
// Contrat PARTAGÉ (AANA66) chargé tel quel depuis le dépôt.
import contratProbas from '../../../../../../backend/django_core/apps/reporting/contract_samples/probabilites_etape.json'

vi.mock('../../../../api/reportingApi', () => ({
  default: { getProbabilitesEtape: vi.fn() },
}))

// ERR-ACVI9-KANBAN-FROID — le vrai DndContext, dont on capte `onDragEnd` : un
// glisser au pointeur n'est pas jouable dans jsdom.
const dnd = vi.hoisted(() => ({ onDragEnd: null, autoScroll: null }))
const toasts = vi.hoisted(() => ({ withUndo: vi.fn() }))
vi.mock('../../../../lib/toast', async (original) => {
  const reel = await original()
  return {
    ...reel,
    toastError: vi.fn(),
    toastWithUndo: (...a) => { toasts.withUndo(...a); return reel.toastWithUndo(...a) },
  }
})
vi.mock('@dnd-kit/core', async (original) => {
  const reel = await original()
  return {
    ...reel,
    DndContext: (props) => {
      dnd.onDragEnd = props.onDragEnd
      dnd.autoScroll = props.autoScroll
      return <reel.DndContext {...props} />
    },
  }
})

describe('KanbanView · StageMover — SUPPRIMÉ (ordre fondateur 2026-08-02)', () => {
  // « Ne la cache pas, supprime-la complètement. » Le sélecteur d'étape par
  // carte (J140/L151/LB3/LB4) n'existe plus — ni exporté, ni rendu, ni stylé.
  // Chemins restants : glisser-déposer (garde LB4 + recul confirmé round 4)
  // et la pilule d'étape de la fenêtre du lead.
  it("n'est plus exporté par le module", async () => {
    const mod = await import('./KanbanView')
    expect(mod.StageMover).toBeUndefined()
    // Le module garde ses exports légitimes.
    // AANA67 — la table locale de probabilités n'existe plus (table SERVIE).
    expect(mod.STAGE_PROBABILITY).toBeUndefined()
    expect(mod.default).toBeTypeOf('function')
  })
})

// ENF15 — montage réel de LeadCard (remplace les lectures de source
// LeadCardRotting/VX45Emojis/FirstTouchTimer/TouchPII, partie DOM).
afterEach(() => { cleanup() })

const QUOTE_SENT = PIPELINE_STAGES.find((s) => s === 'QUOTE_SENT')
const lead = (over = {}) => ({
  id: 1, nom: 'Test', stage: QUOTE_SENT, stage_since_days: 3, devis: [], ...over,
})
const monter = (l) => render(<LeadCard lead={l} users={[]} />)

describe('LeadCard — data-rot posé sur article.kb-card (LB14)', () => {
  const rotDe = (l) => monter(l).container.querySelector('article.kb-card').getAttribute('data-rot')

  it('QUOTE_SENT à 16 j = danger, 9 j = warning, 3 j = ok', () => {
    expect(rotDe(lead({ stage_since_days: 16 }))).toBe('danger')
    cleanup()
    expect(rotDe(lead({ stage_since_days: 9 }))).toBe('warning')
    cleanup()
    expect(rotDe(lead({ stage_since_days: 3 }))).toBe('ok')
  })

  it("un lead perdu n'est JAMAIS teinté", () => {
    expect(rotDe(lead({ stage_since_days: 30, statut: 'perdu', perdu: true, motif_perte: 'prix' }))).toBe('ok')
  })
})

describe("LeadCard — icônes lucide Zap, pas d'emoji ⚡ (VX45)", () => {
  it('le bouton devis auto rend un <svg> et aucun emoji ⚡', () => {
    const { container } = monter(lead({ devis_auto: { pret: true } }))
    const bouton = container.querySelector('button.kb-flash')
    expect(bouton).not.toBeNull()
    expect(bouton.querySelector('svg')).not.toBeNull()
    expect(bouton.textContent).not.toContain('⚡')
  })

  it("aucun emoji ⚡ nulle part sur la carte (micro-icône « prêt à deviser » comprise)", () => {
    const { container } = monter(lead({ devis_auto: { pret: true } }))
    const icone = container.querySelector('.kb-readi-devis')
    if (icone) expect(icone.querySelector('svg')).not.toBeNull()
    expect(container.textContent).not.toContain('⚡')
  })
})

describe('LeadCard — minuteur premier contact, colonne NEW seulement (QX31)', () => {
  const ilYa = (minutes) => new Date(Date.now() - minutes * 60000 - 5000).toISOString()
  const slaDe = (over, props = { slaHours: 24 }) => render(
    <LeadCard lead={lead({ stage: NEW_STAGE, ...over })} users={[]} {...props} />,
  ).container.querySelector('.kb-sla')

  it('libellé FR compact : min, h, j', () => {
    expect(slaDe({ date_creation: ilYa(12) }).textContent).toContain('À contacter — il y a 12 min, non contacté')
    cleanup()
    expect(slaDe({ date_creation: ilYa(180) }).textContent).toContain('il y a 3 h')
    cleanup()
    expect(slaDe({ date_creation: ilYa(60 * 24 * 2) }).textContent).toContain('il y a 2 j')
  })

  it('ACVI73 — ambre dans le délai servi, rouge quand sla-breach le retient', () => {
    expect(slaDe({ date_creation: ilYa(180) }).className).toContain('kb-actionline-warning')
    cleanup()
    expect(slaDe({ date_creation: ilYa(180) }, { slaHours: 24, slaEnRetard: true }).className)
      .toContain('kb-actionline-danger')
  })

  it('sla désactivé, aucun badge', () => {
    expect(slaDe({ date_creation: ilYa(120) }, { slaHours: 0 })).toBeNull()
  })

  it('premier contact posé, aucun badge', () => {
    expect(slaDe({ date_creation: ilYa(120), first_contacted_at: ilYa(60) })).toBeNull()
  })

  it("aucun minuteur hors de l'étape NEW", () => {
    const { container } = monter(lead({ stage: QUOTE_SENT, date_creation: ilYa(12) }))
    expect(container.querySelector('.kb-sla')).toBeNull()
  })
})

describe('Kanban — liseré des retards lu dans le résumé', () => {
  it('marque les 30 leads de `ids`, pas seulement les 10 lignes servies', () => {
    const creation = new Date(Date.now() - 48 * 3600000).toISOString()
    const leads = Array.from({ length: 31 }, (_, i) => lead(
      { id: i + 1, nom: `Prospect ${i + 1}`, stage: NEW_STAGE, date_creation: creation }))
    const ids = leads.slice(0, 30).map((l) => l.id)
    const sla = {
      ...exempleContrat('crm', 'lead_sla_resume'),
      count: ids.length,
      ids,
      results: leads.slice(0, 10).map(({ id, nom, date_creation }) => ({ id, nom, date_creation })),
    }
    const { container } = render(<KanbanView leads={leads} users={[]} sla={sla} />)
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 26 suivantes' }))
    expect(container.querySelectorAll('.kb-sla')).toHaveLength(31)
    expect(container.querySelectorAll('.kb-sla.kb-actionline-danger')).toHaveLength(30)
  })

  it('serveur ancien (pas de `ids`) : les leads de `results` sont marqués', () => {
    const creation = new Date(Date.now() - 48 * 3600000).toISOString()
    const leads = Array.from({ length: 26 }, (_, i) => lead(
      { id: i + 1, nom: `Prospect ${i + 1}`, stage: NEW_STAGE, date_creation: creation }))
    const sla = { count: 25, sla_hours: 24, results: leads.slice(0, 25) }
    const { container } = render(<KanbanView leads={leads} users={[]} sla={sla} />)
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 21 suivantes' }))
    expect(container.querySelectorAll('.kb-sla.kb-actionline-danger')).toHaveLength(25)
  })

  it('délai désactivé (contrat vide) : aucune carte marquée', () => {
    const { container } = render(<KanbanView
      leads={[lead({ stage: NEW_STAGE, date_creation: new Date(Date.now() - 48 * 3600000).toISOString() })]}
      users={[]} sla={exempleContrat('crm', 'lead_sla_resume', 'exemple_vide')} />)
    expect(container.querySelector('.kb-card')).not.toBeNull()
    expect(container.querySelector('.kb-sla')).toBeNull()
  })
})

describe('Kanban — glisser vers Froid (ERR-ACVI9-KANBAN-FROID)', () => {
  const deposer = (l, cible) => dnd.onDragEnd({
    active: { data: { current: { lead: l } } }, over: { id: cible },
  })
  const monterBoard = (l, onChangeStage) => render(
    <KanbanView leads={[l]} users={[]} onChangeStage={onChangeStage} />,
  )

  it('demande la raison avant le PATCH, puis la transporte', async () => {
    const onChangeStage = vi.fn()
    const l = lead()
    monterBoard(l, onChangeStage)
    deposer(l, COLD_STAGE)
    const bouton = await screen.findByRole('button', { name: 'Mettre au Froid' })
    expect(bouton).toBeDisabled()
    expect(onChangeStage).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Raison de mise au Froid'), { target: { value: 'budget' } })
    fireEvent.click(bouton)
    await waitFor(() => expect(onChangeStage).toHaveBeenCalledWith(
      l, COLD_STAGE, expect.objectContaining({ parcRaison: 'budget' })))
  })

  it("annuler la question n'écrit rien", async () => {
    const onChangeStage = vi.fn()
    const l = lead()
    monterBoard(l, onChangeStage)
    deposer(l, COLD_STAGE)
    fireEvent.click(await screen.findByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByLabelText('Raison de mise au Froid')).toBeNull())
    expect(onChangeStage).not.toHaveBeenCalled()
  })

  it('une autre étape ne pose aucune question', async () => {
    const onChangeStage = vi.fn()
    const l = lead()
    monterBoard(l, onChangeStage)
    const cible = PIPELINE_STAGES[PIPELINE_STAGES.indexOf(QUOTE_SENT) + 1]
    await deposer(l, cible)
    expect(onChangeStage).toHaveBeenCalledWith(l, cible, { confirmeRecul: false, parcRaison: undefined })
    expect(screen.queryByLabelText('Raison de mise au Froid')).toBeNull()
  })

  it('le refus 409 est lu, quelle que soit sa forme', () => {
    expect(refusEtape({ parc_raison: ['Raison de mise au Froid obligatoire.'] }))
      .toBe('Raison de mise au Froid obligatoire.')
    expect(refusEtape({ detail: 'Refus.' })).toBe('Refus.')
    expect(refusEtape({ stage: ['On ne recule pas une étape.'] })).toBe('On ne recule pas une étape.')
    expect(refusEtape({})).toBe('')
  })
})

describe('LeadCard — état de parcage servi (ACVI74)', () => {
  it('la carte porte la date de reprise du standby, rien sans parcage', () => {
    const { container } = monter(lead({ parc_etat: 'standby', parc_raison: 'plus_tard_date', parc_jusqu_au: '2026-12-15' }))
    expect(container.textContent).toContain("En attente jusqu'au 15/12/2026")
    cleanup()
    expect(monter(lead({ parc_etat: null })).container.querySelector('[data-testid="badge-parcage"]')).toBeNull()
  })
})

describe('LeadCard — cible tactile et PII (LB17)', () => {
  it('la case de sélection est enveloppée du label .kb-check-hit, sans style inline', () => {
    const { container } = render(<LeadCard lead={lead()} users={[]} onToggleSelect={() => {}} />)
    const case_ = container.querySelector('label.kb-check-hit input.kb-card-check')
    expect(case_).not.toBeNull()
    expect(case_.getAttribute('style')).toBeNull()
  })

  it("PII masquée : cadenas tooltipé à la place des actions d'appel", () => {
    const { container } = monter(lead({ pii_masked: true, telephone: null, whatsapp: null }))
    const cadenas = container.querySelector('.kb-quick-lock')
    expect(cadenas.getAttribute('title')).toBe('Coordonnées masquées (permission PII)')
    expect(cadenas.querySelector('svg')).not.toBeNull()
  })

  it('PII non masquée : pas de cadenas', () => {
    const { container } = monter(lead({ pii_masked: false, telephone: '0600000000' }))
    expect(container.querySelector('.kb-quick-lock')).toBeNull()
  })
})

describe('LeadCard — Devis auto (ALEA63)', () => {
  it('désactivé quand catalogue_ci.pret est faux, motif nommé', () => {
    const { container } = monter(lead({ devis_auto: {
      pret: true, catalogue_ci: { pret: false, manquants: ['a', 'b', 'c'] } } }))
    const bouton = container.querySelector('button.kb-flash')
    expect(bouton).toBeDisabled()
    expect(bouton.getAttribute('title')).toContain('3 postes sans prix')
  })

  it.each([['admin', 'dans Paramètres ou Produits'], ['normal', "par l'administrateur"]])(
    'compte « %s » : le motif dit « %s »', (role, suite) => {
      const store = configureStore({ reducer: { auth: () => ({ role }) } })
      const { container } = render(<Provider store={store}><LeadCard users={[]} lead={lead({ devis_auto: {
        pret: true, catalogue_ci: { pret: false, manquants: ['a'] } } })} /></Provider>)
      expect(container.querySelector('button.kb-flash').title).toBe(`1 poste sans prix — à régler ${suite}`)
    })

  it('actif quand le catalogue est prêt ou non servi', () => {
    const { container } = monter(lead({ devis_auto: { pret: true, catalogue_ci: { pret: true, manquants: [] } } }))
    expect(container.querySelector('button.kb-flash')).not.toBeDisabled()
  })
})

describe('LeadCard — relevé du point d\'eau requis (R11-30)', () => {
  it('ni « Prêt à deviser » ni « Devis auto » actif, la raison au survol', () => {
    monter(lead({ devis_auto: { pret: true, visite_point_eau_avant_devis: {
      requise: true, motifs: ["niveau d'eau du forage inconnu"], motifs_detail: [] } } }))
    expect(screen.queryByRole('img', { name: 'Prêt à deviser en 1 clic' })).toBeNull()
    const bouton = screen.getByRole('button', { name: 'Devis auto' })
    expect(bouton.disabled).toBe(true)
    expect(bouton.title).toBe("Relevé du point d'eau à faire avant le devis : niveau d'eau du forage inconnu")
  })
})

describe('AERR135 — réassignation refusée', () => {
  it('refus 400 : ni Responsable modifié ni Annuler', async () => {
    toasts.withUndo.mockClear()
    // Comme `LeadsPage.reassign` : le refus n'est relancé qu'avec `relancer`.
    const onReassign = vi.fn((l, id, opts) => (opts?.relancer
      ? Promise.reject({ response: { status: 400, data: { owner: ['Utilisateur inactif.'] } } })
      : Promise.resolve()))
    const users = [{ id: 1, username: 'sami' }, { id: 2, username: 'nadia' }]
    render(<KanbanView leads={[lead({ owner: 1 })]} users={users} onReassign={onReassign} />)
    fireEvent.click(screen.getByTitle('Responsable : sami'))
    fireEvent.click(await screen.findByRole('button', { name: /nadia/ }))
    await waitFor(() => expect(onReassign).toHaveBeenCalledWith(
      expect.anything(), 2, { relancer: true }))
    expect(toasts.withUndo).not.toHaveBeenCalled()
    expect(screen.queryByText('Responsable modifié.')).toBeNull()
    expect(screen.getByTitle('Responsable : sami')).toBeInTheDocument()
  })
})

// AERR189 (rejeu en direct, run 44731105916) — « ⋯ » → « Planifier une relance »
// montait la fenêtre de relance puis la refermait ~0,4 s plus tard : à sa
// fermeture, le menu rendait le focus à son bouton « Actions du lead », hors de
// la fenêtre, qui le lisait comme un « focus dehors » → onOpenChange(false).
// Câblage identique à LeadsPage (fenêtre contrôlée, gardée montée).
describe('AERR189 — la fenêtre de relance ouverte depuis le menu ⋯ reste ouverte', () => {
  function Harnais() {
    const [relanceLead, setRelanceLead] = useState(null)
    const [ouverte, setOuverte] = useState(false)
    return (
      <>
        <LeadCard
          lead={lead({ nom: 'Relance' })}
          users={[]}
          onPlanifierRelance={(l) => { setRelanceLead(l); setOuverte(true) }}
        />
        {relanceLead && (
          <CallLogPopover
            leadId={relanceLead.id}
            mode="planification"
            open={ouverte}
            onOpenChange={setOuverte}
            trigger={<span aria-hidden="true" />}
          />
        )}
      </>
    )
  }

  it('le retour de focus du menu ne referme pas la fenêtre ; Échap la referme', async () => {
    render(<Harnais />)
    const bouton = screen.getByRole('button', { name: /Actions du lead/ })
    fireEvent.pointerDown(bouton, { button: 0, ctrlKey: false, pointerType: 'mouse' })
    fireEvent.click(bouton)
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Planifier une relance' }))
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
    // Laisse passer le retour de focus différé du menu (FocusScope : setTimeout 0).
    await new Promise((r) => setTimeout(r, 50))
    expect(document.querySelector('[data-call-log-popover]')).toBeInTheDocument()
    expect(document.activeElement).not.toBe(bouton)
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    await waitFor(() => expect(document.querySelector('[data-call-log-popover]')).not.toBeInTheDocument())
  })
})

describe('D-CHL5-61 — client qui ne veut plus être contacté : la carte', () => {
  it('la carte le dit en toutes lettres ; le bouton WhatsApp laisse place à sa raison, « Appeler » reste', () => {
    const { container, getByRole, getByText } = monter(lead({
      telephone: '0612345678', whatsapp: '0612345678', ne_plus_contacter: true }))
    expect(container.querySelector('.kb-quick-wa')).toBeNull()
    expect(getByRole('img', { name: 'Ce client ne veut plus être contacté : pas de message WhatsApp.' })).toBeInTheDocument()
    expect(container.querySelector('.kb-quick-tel')).not.toBeNull()
    expect(getByText('Ne plus contacter')).toBeInTheDocument()
  })
})

/* Gel du board : colonnes, compteurs, glisser à la souris, menu et téléphone. */
describe('KanbanView — colonnes et compteurs', () => {
  afterEach(() => { localStorage.clear() })
  const colonnes = () => screen.getAllByRole('region', { name: /^Étape / })
  const fiches = () => [
    lead({ id: 11, nom: 'Alpha', stage: PIPELINE_STAGES[0] }),
    lead({ id: 12, nom: 'Bravo', stage: PIPELINE_STAGES[0] }),
    lead({ id: 13, nom: 'Charlie', stage: PIPELINE_STAGES[2] }),
  ]
  const attendu = (cle) => fiches().filter((l) => l.stage === cle).length

  it('une colonne par étape, dans l’ordre et avec les libellés de stages.js, même vide', () => {
    render(<KanbanView leads={fiches()} users={[]} />)
    expect(colonnes().map((c) => c.querySelector('.kb-col-title').textContent))
      .toEqual(PIPELINE_STAGES.map((cle) => STAGE_LABELS[cle]))
  })

  it('chaque colonne compte ses fiches, en texte et dans son nom accessible', () => {
    render(<KanbanView leads={fiches()} users={[]} />)
    colonnes().forEach((col, i) => {
      const cle = PIPELINE_STAGES[i]
      const n = attendu(cle)
      expect(col.querySelector('.kb-col-count').textContent).toBe(String(n))
      expect(col.getAttribute('aria-label'))
        .toMatch(new RegExp(`^Étape ${STAGE_LABELS[cle]} — ${n} leads?$`))
      expect(within(col).queryByText('Déposer un lead ici') !== null).toBe(n === 0)
    })
  })

  it('une colonne repliée cache ses cartes et garde son compteur, même après remontage', () => {
    render(<KanbanView leads={fiches()} users={[]} />)
    const libelle = STAGE_LABELS[PIPELINE_STAGES[0]]
    fireEvent.click(screen.getByRole('button', { name: `Replier la colonne ${libelle}` }))
    expect(screen.queryByText('Alpha')).toBeNull()
    cleanup()
    render(<KanbanView leads={fiches()} users={[]} />)
    expect(screen.queryByText('Alpha')).toBeNull()
    expect(colonnes()[0].querySelector('.kb-col-count').textContent).toBe('2')
    expect(screen.getByRole('button', { name: `Déplier la colonne ${libelle}` })).toBeInTheDocument()
  })
})

// Glisser à la SOURIS : le vrai MouseSensor de dnd-kit. jsdom ne met rien en
// page, on donne donc un rectangle à chaque colonne (300 px par étape).
describe('KanbanView — glisser à la souris', () => {
  const rectOrigine = Element.prototype.getBoundingClientRect
  // Après un glisser, dnd-kit avale encore les clics du document pendant 50 ms :
  // on attend qu'un clic témoin arrive, sinon le test d'après perd le sien.
  async function clicsRendus() {
    const temoin = document.body.appendChild(document.createElement('button'))
    const recu = vi.fn()
    temoin.addEventListener('click', recu)
    await waitFor(() => { fireEvent.click(temoin); expect(recu).toHaveBeenCalled() })
    temoin.remove()
  }
  afterEach(async () => {
    await clicsRendus()
    Element.prototype.getBoundingClientRect = rectOrigine
    localStorage.clear()
  })

  // La copie qui suit le pointeur (DragOverlay, hors colonnes) reçoit le
  // rectangle de la carte d'origine : c'est lui que dnd-kit compare aux colonnes.
  function placer(depuisIndex) {
    Element.prototype.getBoundingClientRect = function rect() {
      const colonnes = [...document.querySelectorAll('section[aria-label^="Étape "]')]
      const col = this.closest('section[aria-label^="Étape "]')
      const i = col ? colonnes.indexOf(col) : -1
      const carte = this.closest('[data-lead-id]')
        || (!col && (this.querySelector('article.kb-card') || this.closest('article.kb-card')))
      const [x, y, width, height] = carte ? [(i < 0 ? depuisIndex : i) * 300 + 10, 10, 260, 100]
        : col ? [i * 300, 0, 290, 600] : [0, 0, 0, 0]
      return { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height, toJSON() {} }
    }
  }
  const souffle = () => new Promise((r) => { setTimeout(r, 30) })

  async function glisser(nom, versIndex, { depuisIndex }) {
    const carte = screen.getByText(nom).closest('[data-lead-id]')
    const depart = { clientX: depuisIndex * 300 + 100, clientY: 50 }
    const arrivee = { clientX: versIndex * 300 + 100, clientY: 50 }
    fireEvent.mouseDown(carte, { button: 0, ...depart })
    fireEvent.mouseMove(document, { clientX: depart.clientX + 10, clientY: 50 })
    await souffle()
    fireEvent.mouseMove(document, arrivee)
    await souffle()
    fireEvent.mouseUp(document, arrivee)
    await clicsRendus()
  }

  function monterBoard(stage) {
    const onChangeStage = vi.fn()
    const fiche = lead({ id: 21, nom: 'Delta', stage })
    render(
      <ConfirmProvider>
        <KanbanView leads={[fiche]} users={[]} onChangeStage={onChangeStage} />
      </ConfirmProvider>,
    )
    placer(PIPELINE_STAGES.indexOf(stage))
    return { onChangeStage, fiche }
  }

  it('en avant : enregistré sans question', async () => {
    const { onChangeStage, fiche } = monterBoard(PIPELINE_STAGES[1])
    await glisser('Delta', 2, { depuisIndex: 1 })
    await waitFor(() => expect(onChangeStage).toHaveBeenCalledWith(
      fiche, PIPELINE_STAGES[2], { confirmeRecul: false, parcRaison: undefined }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('en arrière : une question nomme la fiche et les deux étapes ; « Annuler » n’enregistre rien', async () => {
    const { onChangeStage } = monterBoard(PIPELINE_STAGES[2])
    await glisser('Delta', 1, { depuisIndex: 2 })
    const dialogue = await screen.findByRole('alertdialog')
    expect(dialogue).toHaveTextContent(
      `Ramener « Delta » de ${STAGE_LABELS[PIPELINE_STAGES[2]]} à ${STAGE_LABELS[PIPELINE_STAGES[1]]} ?`)
    expect(onChangeStage).not.toHaveBeenCalled()
    fireEvent.click(within(dialogue).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(onChangeStage).not.toHaveBeenCalled()
  })

  it('en arrière confirmé : enregistré avec le marqueur confirmeRecul', async () => {
    const { onChangeStage, fiche } = monterBoard(PIPELINE_STAGES[2])
    await glisser('Delta', 1, { depuisIndex: 2 })
    const dialogue = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialogue).getByRole('button', { name: 'Ramener' }))
    await waitFor(() => expect(onChangeStage).toHaveBeenCalledWith(
      fiche, PIPELINE_STAGES[1], { confirmeRecul: true, parcRaison: undefined }))
  })

  it('lâcher dans la même colonne n’enregistre rien', async () => {
    const { onChangeStage } = monterBoard(PIPELINE_STAGES[1])
    await glisser('Delta', 1, { depuisIndex: 1 })
    expect(onChangeStage).not.toHaveBeenCalled()
  })

  it('une colonne repliée reste une cible : survolée puis lâchée, elle enregistre', async () => {
    const { onChangeStage, fiche } = monterBoard(PIPELINE_STAGES[1])
    const libelle = STAGE_LABELS[PIPELINE_STAGES[2]]
    // dnd-kit avale les clics pendant 50 ms après un glisser (cas précédent).
    await souffle()
    await souffle()
    fireEvent.click(screen.getByRole('button', { name: `Replier la colonne ${libelle}` }))
    const cible = screen.getByRole('region', { name: new RegExp(`^Étape ${libelle} `) })
    expect(cible.classList.contains('kb-col-collapsed')).toBe(true)
    const carte = screen.getByText('Delta').closest('[data-lead-id]')
    fireEvent.mouseDown(carte, { button: 0, clientX: 400, clientY: 50 })
    fireEvent.mouseMove(document, { clientX: 410, clientY: 50 })
    await souffle()
    fireEvent.mouseMove(document, { clientX: 700, clientY: 50 })
    await souffle()
    expect(cible.classList.contains('kb-over')).toBe(true)
    fireEvent.mouseUp(document, { clientX: 700, clientY: 50 })
    await souffle()
    expect(onChangeStage).toHaveBeenCalledWith(
      fiche, PIPELINE_STAGES[2], { confirmeRecul: false, parcRaison: undefined })
  })

  // Le parent déplace la fiche (mise à jour optimiste) : elle change de colonne,
  // son nœud est remonté, et le repère doit revenir dessus.
  function BoardVivant({ depart }) {
    const [fiches, setFiches] = useState([lead({ id: 21, nom: 'Delta', stage: depart })])
    return (
      <ConfirmProvider>
        <KanbanView leads={fiches} users={[]}
          onChangeStage={(l, cle) => setFiches([{ ...l, stage: cle }])} />
      </ConfirmProvider>
    )
  }
  const carteDe = (nom) => screen.getByText(nom).closest('[data-lead-id]')
  const colonneDe = (noeud) => noeud.closest('section').getAttribute('aria-label')

  it('après un déplacement à la souris, le focus revient sur la carte, dans sa nouvelle colonne', async () => {
    render(<BoardVivant depart={PIPELINE_STAGES[1]} />)
    placer(1)
    const avant = carteDe('Delta')
    await glisser('Delta', 2, { depuisIndex: 1 })
    await waitFor(() => expect(document.activeElement).toBe(carteDe('Delta')))
    expect(document.activeElement).not.toBe(avant)
    expect(colonneDe(document.activeElement)).toContain(STAGE_LABELS[PIPELINE_STAGES[2]])
  })

  it('au clavier : Espace, flèches, Espace déplacent la fiche et gardent le focus dessus', async () => {
    render(<BoardVivant depart={PIPELINE_STAGES[1]} />)
    placer(1)
    const carte = carteDe('Delta')
    expect(carte).toHaveAttribute('tabindex', '0')
    act(() => { carte.focus() })
    fireEvent.keyDown(carte, { code: 'Space', key: ' ' })
    await act(souffle)
    // KeyboardSensor avance de 25 px par flèche : 12 flèches = une colonne.
    for (let i = 0; i < 12; i += 1) {
      fireEvent.keyDown(document, { code: 'ArrowRight', key: 'ArrowRight' })
    }
    await act(souffle)
    fireEvent.keyDown(document, { code: 'Space', key: ' ' })
    await waitFor(() => expect(colonneDe(carteDe('Delta')))
      .toContain(STAGE_LABELS[PIPELINE_STAGES[2]]))
    await waitFor(() => expect(document.activeElement).toBe(carteDe('Delta')))
  })

  it('un lâcher sur place ne vole pas le focus', async () => {
    render(<BoardVivant depart={PIPELINE_STAGES[1]} />)
    placer(1)
    const board = screen.getByLabelText('Board du pipeline')
    act(() => { board.focus() })
    await glisser('Delta', 1, { depuisIndex: 1 })
    await act(souffle)
    expect(document.activeElement).toBe(board)
  })

  it('en arrière : ni question native ni message « On ne recule pas »', async () => {
    const native = vi.spyOn(window, 'confirm').mockReturnValue(true)
    monterBoard(PIPELINE_STAGES[2])
    await glisser('Delta', 1, { depuisIndex: 2 })
    await screen.findByRole('alertdialog')
    expect(native).not.toHaveBeenCalled()
    expect(document.body.textContent).not.toContain('On ne recule pas')
    native.mockRestore()
  })
})

describe('KanbanView — menu de la carte et téléphone', () => {
  it('le menu propose les gestes câblés (jamais « Archiver » depuis le board) et « Ouvrir » ouvre la fiche', async () => {
    const onOpenLead = vi.fn()
    const fiche = lead({ id: 31, nom: 'Echo' })
    render(<KanbanView leads={[fiche]} users={[]} onOpenLead={onOpenLead}
      onPlanifierRelance={vi.fn()} onMarkPerdu={vi.fn()} />)
    const bouton = screen.getByRole('button', { name: 'Actions du lead Echo' })
    fireEvent.pointerDown(bouton, { button: 0, ctrlKey: false, pointerType: 'mouse' })
    const items = await screen.findAllByRole('menuitem')
    expect(items.map((i) => i.textContent.trim()))
      .toEqual(['Ouvrir', 'Planifier une relance', '✗ Marquer perdu'])
    fireEvent.click(items[0])
    expect(onOpenLead).toHaveBeenCalledWith(fiche)
  })

  it('le téléphone est un lien tel: qui n’ouvre pas la fiche', () => {
    const onOpenLead = vi.fn()
    render(<KanbanView leads={[lead({ id: 32, nom: 'Foxtrot', telephone: '06 00 00 00 00' })]}
      users={[]} onOpenLead={onOpenLead} />)
    const lien = screen.getByRole('link', { name: 'Appeler Foxtrot' })
    expect(lien).toHaveAttribute('href', 'tel:0600000000')
    fireEvent.click(lien)
    expect(onOpenLead).not.toHaveBeenCalled()
  })
})

/* En-têtes de colonne : montant, repli, clavier. */
describe('KanbanView — en-tête, repli et clavier', () => {
  afterEach(() => { localStorage.clear(); vi.mocked(reportingApi.getProbabilitesEtape).mockReset() })
  const avecDevis = () => [lead({ id: 41, nom: 'Golf', devis: [{ total_ttc: '100000' }] })]
  const colonne = (cle) => screen.getByRole('region', { name: new RegExp(`^Étape ${STAGE_LABELS[cle]} `) })

  it("l'en-tête ne porte que le repli, le titre, le compteur et les retards : aucune barre d'activité", () => {
    render(<KanbanView leads={[lead({ id: 42, nom: 'Hotel', devis: [{ total_ttc: '100000' }],
      next_activity: { due_date: '2020-01-01', summary: 'Relancer' } })]} users={[]} />)
    const entete = colonne(QUOTE_SENT).querySelector('header')
    expect([...entete.children].map((n) => n.className)).toEqual(['kb-col-title-row', 'kb-col-retard'])
    expect([...entete.firstElementChild.children].map((n) => n.tagName)).toEqual(['BUTTON', 'SPAN', 'SPAN'])
  })

  it('sous le titre, aucun montant : ni total de devis ni « Prév. », même table servie', async () => {
    resetProbabilitesEtape()
    reportingApi.getProbabilitesEtape.mockResolvedValue({ data: contratProbas.exemple })
    render(<KanbanView leads={avecDevis()} users={[]} />)
    await act(async () => {})
    const entete = colonne(QUOTE_SENT).querySelector('header')
    expect(entete.textContent).not.toContain(formatMAD(100000))
    expect(entete.textContent).not.toMatch(/MAD|Prév\./)
    expect(within(entete).queryByTitle(/Prévisionnel/)).toBeNull()
  })

  it('le board se focalise au clavier, pas les corps de colonne ; une colonne vide ne dit pas « Aucun lead »', () => {
    render(<KanbanView leads={avecDevis()} users={[]} />)
    expect(screen.getByLabelText('Board du pipeline')).toHaveAttribute('tabindex', '0')
    const corps = [...document.querySelectorAll('.kb-col-body')]
    expect(corps).toHaveLength(PIPELINE_STAGES.length)
    corps.forEach((c) => expect(c.hasAttribute('tabindex')).toBe(false))
    const vide = colonne(PIPELINE_STAGES[0])
    expect(within(vide).getByText('Déposer un lead ici')).toBeInTheDocument()
    expect(vide.textContent).not.toContain('Aucun lead')
  })

  it('rien de replié par défaut ; replier laisse un rail (chevron, compteur, libellé), déplier se retient', () => {
    render(<KanbanView leads={avecDevis()} users={[]} />)
    const libelle = STAGE_LABELS[QUOTE_SENT]
    const chevrons = screen.getAllByRole('button', { name: /^Replier la colonne / })
    expect(chevrons).toHaveLength(PIPELINE_STAGES.length)
    chevrons.forEach((b) => expect(b).toHaveAttribute('aria-expanded', 'true'))
    fireEvent.click(screen.getByRole('button', { name: `Replier la colonne ${libelle}` }))
    const rail = colonne(QUOTE_SENT)
    expect(screen.getByRole('button', { name: `Déplier la colonne ${libelle}` }))
      .toHaveAttribute('aria-expanded', 'false')
    expect(rail.classList.contains('kb-col-collapsed')).toBe(true)
    expect(rail.querySelector('.kb-col-rail-label').textContent).toBe(libelle)
    expect(rail.querySelector('.kb-col-count').textContent).toBe('1')
    expect(rail.querySelector('article')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: `Déplier la colonne ${libelle}` }))
    cleanup()
    render(<KanbanView leads={avecDevis()} users={[]} />)
    expect(screen.getByText('Golf')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `Replier la colonne ${libelle}` })).toBeInTheDocument()
  })
})

describe('KanbanView — une sélection en cours révèle la case de toutes les cartes', () => {
  const deux = [lead({ id: 1, nom: 'Delta' }), lead({ id: 2, nom: 'Echo', stage: NEW_STAGE })]
  const actives = () => screen.getAllByRole('article')
    .map((a) => a.classList.contains('kb-card-selection-active'))

  it('une fiche cochée arme toutes les cartes ; une sélection vide, aucune', () => {
    const vue = (selected) => (
      <KanbanView leads={deux} users={[]} selected={selected} onToggleSelect={() => {}} />
    )
    const { rerender } = render(vue(new Set()))
    expect(actives()).toEqual([false, false])
    rerender(vue(new Set([1])))
    expect(actives()).toEqual([true, true])
    expect(screen.getByRole('checkbox', { name: 'Sélectionner Delta' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Sélectionner Echo' })).not.toBeChecked()
    rerender(vue(new Set()))
    expect(actives()).toEqual([false, false])
  })
})

describe('KanbanView — au doigt', () => {
  const fiches = () => [lead({ id: 31, nom: 'Delta', stage: NEW_STAGE })]
  const matchMediaOrigine = window.matchMedia
  afterEach(() => {
    window.matchMedia = matchMediaOrigine
    delete HTMLElement.prototype.onscrollend
    delete navigator.vibrate
    vi.restoreAllMocks()
    localStorage.clear()
  })

  // Seuls les événements « pointer » sont émis : un capteur qui les écoute
  // soulèverait la carte au début d'un balayage.
  it('un balayage (événements pointer tactiles) ne soulève jamais la carte', async () => {
    const { container } = render(<KanbanView leads={fiches()} users={[]} />)
    const carte = screen.getByText('Delta').closest('[data-lead-id]')
    const doigt = { pointerType: 'touch', isPrimary: true, button: 0, clientY: 50 }
    fireEvent.pointerDown(carte, { ...doigt, clientX: 100 })
    fireEvent.pointerMove(document, { ...doigt, clientX: 160 })
    await act(() => new Promise((r) => { setTimeout(r, 60) }))
    expect(document.querySelector('.kb-drag-overlay')).toBeNull()
    expect(container.querySelector('.kb-drag-source')).toBeNull()
    fireEvent.pointerUp(document, { ...doigt, clientX: 160 })
  })

  function monterPager(tactile) {
    mockMatchMedia(tactile)
    HTMLElement.prototype.onscrollend = null
    navigator.vibrate = vi.fn()
    const ecoutes = vi.spyOn(HTMLElement.prototype, 'addEventListener')
    const { container } = render(<KanbanView leads={fiches()} users={[]} />)
    const board = container.querySelector('.kb-board')
    fireEvent(board, new Event('scrollend'))
    return { board, ecoutes }
  }

  it('pointeur grossier : un souffle de 5 ms quand le pager se pose, écouteur passif', () => {
    const { ecoutes } = monterPager(true)
    expect(navigator.vibrate).toHaveBeenCalledWith(5)
    expect(ecoutes).toHaveBeenCalledWith('scrollend', expect.any(Function), { passive: true })
  })

  it('pointeur fin : aucune vibration', () => {
    monterPager(false)
    expect(navigator.vibrate).not.toHaveBeenCalled()
  })

  it('sans `navigator.vibrate`, la pose ne lève rien', () => {
    const { board } = monterPager(true)
    delete navigator.vibrate
    const erreurs = vi.fn()
    window.addEventListener('error', erreurs)
    fireEvent(board, new Event('scrollend'))
    window.removeEventListener('error', erreurs)
    expect(erreurs).not.toHaveBeenCalled()
  })
})

describe('KanbanView — plafond d’affichage', () => {
  const matchMediaOrigine = window.matchMedia
  afterEach(() => { window.matchMedia = matchMediaOrigine; localStorage.clear() })
  const ETAPE = PIPELINE_STAGES[0]
  const fiches = (n) => Array.from({ length: n }, (_, i) => lead({
    id: 100 + i, nom: `Fiche ${i}`, stage: ETAPE, devis: [{ total_ttc: '1000' }],
  }))
  const colonneEtape = () => screen.getByRole('region', { name: new RegExp(`^Étape ${STAGE_LABELS[ETAPE]} `) })
  const cartes = () => colonneEtape().querySelectorAll('[data-lead-id]')

  it('cinq cartes montrées, compteur réel, « Voir les N suivantes » montre le reste sans rien relire', () => {
    const reseau = vi.spyOn(globalThis, 'fetch')
    render(<KanbanView leads={fiches(31)} users={[]} />)
    expect(cartes()).toHaveLength(5)
    expect(colonneEtape().querySelector('.kb-col-count').textContent).toBe('31')
    expect(colonneEtape().getAttribute('aria-label')).toContain('31 leads')
    // N = le nombre de la colonne moins les cartes montrées.
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 26 suivantes' }))
    expect(cartes()).toHaveLength(31)
    expect(screen.queryByRole('button', { name: /Voir/ })).toBeNull()
    expect(reseau).not.toHaveBeenCalled()
    reseau.mockRestore()
  })

  it('à 5 fiches aucun bouton ; à 6, « Voir la suivante »', () => {
    const { unmount } = render(<KanbanView leads={fiches(5)} users={[]} />)
    expect(screen.queryByRole('button', { name: /Voir/ })).toBeNull()
    unmount()
    render(<KanbanView leads={fiches(6)} users={[]} />)
    expect(screen.getByRole('button', { name: 'Voir la suivante' })).toBeTruthy()
  })

  it('fenêtre basse : quatre cartes, N suit', () => {
    window.matchMedia = (query) => ({
      matches: query === '(max-height: 800px)',
      media: query,
      addEventListener() {},
      removeEventListener() {},
    })
    render(<KanbanView leads={fiches(31)} users={[]} />)
    expect(cartes()).toHaveLength(4)
    expect(screen.getByRole('button', { name: 'Voir les 27 suivantes' })).toBeTruthy()
  })

  it.each(['recent', 'urgence'])('les retards d’abord dans la colonne (tri %s)', (tri) => {
    const liste = fiches(8).map((l, i) => (i >= 6 ? { ...l, touche_en_retard: true } : l))
    render(<KanbanView leads={liste} users={[]} tri={tri} />)
    const montres = [...cartes()].map((c) => c.getAttribute('data-lead-id'))
    expect(montres.slice(0, 2).sort()).toEqual(['106', '107'])
  })

  // L5F-310 — l'ordre du 2026-08-01 (aucun bouton au doigt, tout s'atteint en
  // défilant) tient : le paquet suivant n'arrive que quand la personne a défilé
  // jusqu'à la fin de la colonne.
  const HAUTEUR_COLONNE = 600
  const suites = () => document.querySelectorAll('.kb-col-suite')

  // La mise en page réelle du téléphone, mesurée : l'observateur déclarait la fin
  // de colonne en vue dès qu'on l'y branchait.
  function observateurToujoursEnVue() {
    vi.stubGlobal('IntersectionObserver', class {
      constructor(rappel) { this.rappel = rappel }
      observe(cible) { this.rappel([{ isIntersecting: true, target: cible }]) }
      disconnect() {}
    })
  }

  // Géométrie factice : une carte = 150 px, la colonne en montre 600.
  function geometrie() {
    const colonne = colonneEtape()
    let haut = 0
    Object.defineProperty(colonne, 'scrollTop', { configurable: true, get: () => haut })
    Object.defineProperty(colonne, 'clientHeight', { configurable: true, value: HAUTEUR_COLONNE })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
      const top = this.classList.contains('kb-col-suite') ? cartes().length * 150 - haut : 0
      return { top, bottom: this === colonne ? HAUTEUR_COLONNE : top, left: 0, right: 0, width: 0, height: 0 }
    })
    return (y) => act(() => { haut = y; fireEvent.scroll(colonne) })
  }

  it('L5F-310 — au doigt, sans geste : 20 cartes par colonne au plus, même après une lecture en plusieurs pages', () => {
    observateurToujoursEnVue()
    mockMatchMedia(true)
    const liste = fiches(150)
    const { rerender } = render(<KanbanView leads={liste.slice(0, 50)} users={[]} />)
    rerender(<KanbanView leads={liste.slice(0, 100)} users={[]} />)
    rerender(<KanbanView leads={liste} users={[]} />)
    expect(cartes()).toHaveLength(20)
    expect(colonneEtape().querySelector('.kb-col-count').textContent).toBe('150')
    expect(screen.queryByRole('button', { name: /Voir/ })).toBeNull()
    expect(within(colonneEtape()).queryByRole('combobox')).toBeNull()
    vi.unstubAllGlobals()
  }, 60000)

  it('L5F-310 — jamais plus de cartes que de fiches : un identifiant reçu deux fois ne fait qu’une carte', () => {
    mockMatchMedia(true)
    const liste = fiches(6)
    render(<KanbanView leads={[...liste, liste[0], liste[3]]} users={[]} />)
    expect(cartes()).toHaveLength(6)
    expect(colonneEtape().querySelector('.kb-col-count').textContent).toBe('6')
  })

  it('L5F-310 — un défilement jusqu’à la fin monte le paquet suivant, un seul à la fois', () => {
    mockMatchMedia(true)
    render(<KanbanView leads={fiches(60)} users={[]} />)
    const defiler = geometrie()
    expect(cartes()).toHaveLength(20)
    defiler(0) // défilement horizontal du tableau : rien ne descend
    defiler(900) // au milieu de la colonne
    expect(cartes()).toHaveLength(20)
    defiler(20 * 150 - HAUTEUR_COLONNE)
    expect(cartes()).toHaveLength(40)
    defiler(20 * 150 - HAUTEUR_COLONNE) // même position : la fin est repartie plus bas
    expect(cartes()).toHaveLength(40)
    defiler(40 * 150 - HAUTEUR_COLONNE)
    expect(cartes()).toHaveLength(60)
    expect(suites()).toHaveLength(0)
  }, 60000)

  it('L5F-310 — à la souris rien ne change : cinq cartes, le bouton, aucune fin de colonne guettée', () => {
    render(<KanbanView leads={fiches(60)} users={[]} />)
    expect(cartes()).toHaveLength(5)
    expect(screen.getByRole('button', { name: 'Voir les 55 suivantes' })).toBeTruthy()
    expect(suites()).toHaveLength(0)
  })

  it('le glisser fait défiler le board près des bords', () => {
    render(<KanbanView leads={fiches(1)} users={[]} />)
    expect(dnd.autoScroll).toEqual({ thresholds: { x: 0.18, y: 0.22 } })
  })

  it('aucune bibliothèque de virtualisation ni de tri dnd-kit n’est installée', () => {
    const installees = Object.keys({ ...paquet.dependencies, ...paquet.devDependencies })
    for (const interdite of [
      'react-window', 'react-virtualized', 'react-virtuoso', '@tanstack/react-virtual',
      '@dnd-kit/sortable',
    ]) expect(installees).not.toContain(interdite)
  })
})

describe('KanbanView — le glisser clavier ne part que de la carte elle-même', () => {
  const fiche = lead({ id: 71, nom: 'Delta' })
  const monterBoard = (props) => render(
    <ConfirmProvider><KanbanView leads={[fiche]} users={[]} {...props} /></ConfirmProvider>,
  )
  const carte = () => document.querySelector('[data-lead-id="71"]')
  const saisie = () => document.body.textContent.includes('Carte Delta saisie.')

  it('Entrée sur la carte ouvre la fiche, sans saisir la carte', async () => {
    const onOpenLead = vi.fn()
    monterBoard({ onOpenLead })
    act(() => { carte().focus() })
    await userEvent.keyboard('{Enter}')
    expect(onOpenLead).toHaveBeenCalledWith(fiche)
    expect(saisie()).toBe(false)
  })

  it('l’espace tapé dans le motif de perte s’écrit', async () => {
    vi.spyOn(crmApi, 'getMotifsPerte').mockImplementation(() => Promise.resolve({ data: [] }))
    monterBoard({ onMarkPerdu: vi.fn() })
    await userEvent.click(screen.getByRole('button', { name: 'Actions du lead Delta' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /Marquer perdu/ }))
    const champ = await screen.findByPlaceholderText('Motif de perte')
    await userEvent.type(champ, 'Trop cher')
    expect(champ).toHaveValue('Trop cher')
    expect(saisie()).toBe(false)
  })

  it('les consignes lues disent qu’Entrée ouvre la fiche', () => {
    monterBoard()
    expect(document.getElementById(carte().getAttribute('aria-describedby')).textContent)
      .toContain('Entrée ouvre la fiche')
  })
})

describe('KanbanView — « Déplacer vers… » dans le menu ⋯ de la carte', () => {
  const [, ETAPE_2, ETAPE_3] = PIPELINE_STAGES
  const SIGNE = PIPELINE_STAGES[PIPELINE_STAGES.indexOf(COLD_STAGE) - 1]

  function board(stage) {
    const onChangeStage = vi.fn()
    const fiche = lead({ id: 21, nom: 'Delta', stage })
    render(
      <ConfirmProvider>
        <KanbanView leads={[fiche]} users={[]} onChangeStage={onChangeStage} />
      </ConfirmProvider>,
    )
    return { onChangeStage, fiche }
  }
  const actions = () => screen.getByRole('button', { name: 'Actions du lead Delta' })
  async function ouvrirSousMenu() {
    await userEvent.click(actions())
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Déplacer vers…' }))
  }
  const choisir = async (etape) => userEvent.click(
    await screen.findByRole('menuitem', { name: new RegExp(`^${STAGE_LABELS[etape]}`) }))

  it('propose chaque étape de stages.js ; celle d’aujourd’hui est marquée « en cours » et inerte', async () => {
    board(ETAPE_2)
    await ouvrirSousMenu()
    const courante = await screen.findByRole('menuitem', { name: `${STAGE_LABELS[ETAPE_2]} (en cours)` })
    expect(courante).toHaveAttribute('aria-disabled', 'true')
    const noms = screen.getAllByRole('menuitem').map((n) => n.textContent)
    for (const etape of PIPELINE_STAGES) {
      expect(noms.filter((n) => n.startsWith(STAGE_LABELS[etape]))).toHaveLength(1)
    }
    expect(noms).toContain(`${STAGE_LABELS[SIGNE]}…`)
    expect(noms).toContain(`${STAGE_LABELS[COLD_STAGE]}…`)
  })

  it('au clavier : menu, sous-menu, étape suivante, sans question', async () => {
    const { onChangeStage, fiche } = board(ETAPE_2)
    act(() => { actions().focus() })
    await userEvent.keyboard('{Enter}')
    const entree = await screen.findByRole('menuitem', { name: 'Déplacer vers…' })
    act(() => { entree.focus() })
    await userEvent.keyboard('{ArrowRight}')
    const cible = await screen.findByRole('menuitem', { name: STAGE_LABELS[ETAPE_3] })
    act(() => { cible.focus() })
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(onChangeStage).toHaveBeenCalledWith(
      fiche, ETAPE_3, { confirmeRecul: false, parcRaison: undefined }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('reculer demande confirmation avant tout changement', async () => {
    const { onChangeStage, fiche } = board(ETAPE_3)
    await ouvrirSousMenu()
    await choisir(ETAPE_2)
    const dialogue = await screen.findByRole('alertdialog')
    expect(onChangeStage).not.toHaveBeenCalled()
    fireEvent.click(within(dialogue).getByRole('button', { name: 'Ramener' }))
    await waitFor(() => expect(onChangeStage).toHaveBeenCalledWith(
      fiche, ETAPE_2, { confirmeRecul: true, parcRaison: undefined }))
  })

  it('« Froid… » ouvre la fenêtre de raison, jamais un changement direct', async () => {
    const { onChangeStage } = board(ETAPE_2)
    await ouvrirSousMenu()
    await choisir(COLD_STAGE)
    expect(await screen.findByLabelText('Raison de mise au Froid')).toBeInTheDocument()
    expect(onChangeStage).not.toHaveBeenCalled()
  })

  it('sans le droit de modifier : pas de « Déplacer vers… »', async () => {
    render(<KanbanView leads={[lead({ id: 21, nom: 'Delta' })]} users={[]} />)
    await userEvent.click(actions())
    await screen.findByRole('menu')
    expect(screen.queryByRole('menuitem', { name: 'Déplacer vers…' })).toBeNull()
  })
})

describe('KanbanView — quatre colonnes et deux bandes « hors de cette liste » (L5F-175)', () => {
  afterEach(() => { localStorage.clear() })
  const actives = PIPELINE_STAGES.filter((s) => s !== SIGNED_STAGE && s !== COLD_STAGE)
  const enRetard = { touche_en_retard: true }
  const pool = [
    lead({ id: 1, nom: 'Alpha', stage: actives[0], ...enRetard }),
    lead({ id: 2, nom: 'Bravo', stage: actives[0] }),
    lead({ id: 3, nom: 'Charlie', stage: actives[1], next_activity: { state: 'overdue', due_date: '2020-01-01' } }),
    lead({ id: 4, nom: 'Delta', stage: actives[3], ...enRetard }),
    lead({ id: 5, nom: 'Echo', stage: SIGNED_STAGE, ...enRetard }),
    lead({ id: 6, nom: 'Foxtrot', stage: COLD_STAGE }),
  ]
  const aTraiter = { ...EMPTY_FILTERS, vue: 'a_traiter' }
  const monterVue = (filtres = aTraiter) => render(
    <KanbanView leads={filtrerLeads(pool, filtres, {})} users={[]}
      poolHorsListe={pool} filtres={filtres} onToggleSelect={vi.fn()} />,
  )
  const region = (cle) => screen.getByRole('region', { name: new RegExp(`^Étape ${STAGE_LABELS[cle]} `) })
  const nombre = (noeud) => Number.parseInt(noeud.textContent, 10)

  it('les quatre colonnes totalisent « À traiter » et leurs retards la vue « En retard »', () => {
    monterVue()
    const compte = compterVues(pool, EMPTY_FILTERS, { complet: true })
    expect(actives.reduce((t, cle) => t + nombre(region(cle).querySelector('.kb-col-count')), 0))
      .toBe(compte.a_traiter)
    expect(actives.reduce((t, cle) => t + nombre(region(cle).querySelector('.kb-col-retard')), 0))
      .toBe(compte.retard)
  })

  it('une bande compte ses fiches hors de la liste, s’ouvre d’un clic, sans case à cocher, et se referme', () => {
    monterVue()
    const bande = region(SIGNED_STAGE)
    expect(bande.querySelector('.kb-col-count').textContent).toBe('1')
    expect(bande.querySelector('article')).toBeNull()
    const libelle = STAGE_LABELS[SIGNED_STAGE]
    // Le nom du bouton commence par ce qui est écrit dessus (libellé et nombre).
    const bouton = screen.getByRole('button', { name: `${libelle} 1, hors de cette liste, ouvrir` })
    expect(bouton.textContent).toBe(`${libelle} 1`)
    fireEvent.click(bouton)
    expect(within(region(SIGNED_STAGE)).getByText('Echo')).toBeInTheDocument()
    expect(region(SIGNED_STAGE).querySelector('.kb-check-hit')).toBeNull()
    expect(region(actives[0]).querySelector('.kb-check-hit')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: `Replier la colonne ${libelle}` }))
    expect(region(SIGNED_STAGE).querySelector('article')).toBeNull()
  })

  it('une bande ouverte au bord droit défile jusqu’à se montrer en entier', () => {
    const avant = Element.prototype.scrollIntoView
    const montrees = []
    Element.prototype.scrollIntoView = function montrer(o) { montrees.push([this.className, o.inline]) }
    try {
      monterVue()
      expect(montrees).toEqual([])
      fireEvent.click(screen.getByRole('button', { name: `${STAGE_LABELS[SIGNED_STAGE]} 1, hors de cette liste, ouvrir` }))
      expect(montrees).toEqual([['kb-col', 'nearest']])
    } finally { Element.prototype.scrollIntoView = avant }
  })

  it('liste entière (sans vue d’urgence) : six colonnes, aucune bande', () => {
    monterVue(EMPTY_FILTERS)
    expect(screen.queryByRole('button', { name: /hors de cette liste/ })).toBeNull()
    expect(within(region(COLD_STAGE)).getByText('Foxtrot')).toBeInTheDocument()
    expect(region(SIGNED_STAGE).querySelector('.kb-col-retard')).toBeNull()
  })
})

const PARTIE = /La liste n’est pas entièrement lue/
const partielle = (ui) => <NombresExacts.Provider value={false}>{ui}</NombresExacts.Provider>

describe('KanbanView — liste lue en partie', () => {
  it('sans aucun résultat : jamais « Aucun lead »', () => {
    render(partielle(<KanbanView leads={[]} totalLeads={0} />))
    expect(screen.getByText('Rien parmi les leads déjà lus')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/Aucun lead|créez votre premier/i)
  })

  it('une colonne sans carte ne se dit jamais vide : elle dit que la lecture continue', () => {
    render(partielle(<KanbanView leads={[{ id: 1, nom: 'Seul', stage: NEW_STAGE, devis: [] }]} users={[]} totalLeads={1} />))
    expect(screen.queryByText('Déposer un lead ici')).toBeNull()
    expect(screen.getAllByText('Lecture en cours…').length).toBeGreaterThan(0)
    // Aucun nombre ni « en retard » affirmé sur une liste lue en partie.
    expect(document.querySelector('.kb-col-count')).toBeNull()
    expect(document.querySelector('.kb-col-retard')).toBeNull()
  })

  it('liste entièrement lue : la colonne vide redevient une cible de dépôt', () => {
    render(<KanbanView leads={[{ id: 1, nom: 'Seul', stage: NEW_STAGE, devis: [] }]} users={[]} totalLeads={1} />)
    expect(screen.getAllByText('Déposer un lead ici').length).toBeGreaterThan(0)
    expect(screen.queryByText('Lecture en cours…')).toBeNull()
  })
})

describe('KanbanView — un rappel manuel dépassé est un retard', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-28T11:00:00Z')) })
  afterEach(() => { vi.useRealTimers(); localStorage.clear() })

  it('la carte le dit avec sa date et la colonne le compte', () => {
    render(
      <ConfirmProvider>
        <KanbanView
          leads={[{ id: 1, nom: 'Vieux', stage: NEW_STAGE, relance_date: '2026-12-07', devis: [] }]}
          onOpenLead={vi.fn()} onUpdateLead={vi.fn()}
        />
      </ConfirmProvider>,
    )
    // L'action d'abord, en entier ; la date ensuite, en court.
    expect(document.querySelector('.kb-quoi-retard').textContent).toBe('Premier appelEn retard · 7 déc.')
    expect(document.querySelector('.kb-col-retard')).toHaveTextContent('1 en retard')
  })

  it('avec un nombre de jours servi, la carte garde la date à côté de la pastille', () => {
    render(
      <ConfirmProvider>
        <KanbanView
          leads={[{ id: 1, nom: 'Vieux', stage: NEW_STAGE, relance_date: '2026-12-07', jours_ouvres_retard: 15, devis: [] }]}
          onOpenLead={vi.fn()} onUpdateLead={vi.fn()}
        />
      </ConfirmProvider>,
    )
    const quoi = document.querySelector('.kb-quoi-retard')
    expect(quoi).toHaveTextContent('15 j')
    expect(quoi).toHaveTextContent('Premier appelEn retard · 7 déc.')
  })
})
