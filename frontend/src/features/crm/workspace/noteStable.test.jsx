import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { cleanup, act, fireEvent, waitFor } from '@testing-library/react'
import { renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'
import { LEAD_A, mockMatchMedia } from '../../../test/leadWorkspaceMocks'

/* Nouveau fichier car : la tenue de la zone de note au téléphone demande un
   ResizeObserver et une géométrie simulés, propres à ce seul comportement. */
vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
vi.mock('../../../api/crmApi', async () => {
  const m = (await import('../../../test/leadWorkspaceMocks')).crmApiLeadWorkspace()
  m.default.getLeadPhotoToit = vi.fn(() => Promise.resolve({ data: {} }))
  return m
})

let observateurs
beforeEach(() => {
  observateurs = []
  vi.stubGlobal('ResizeObserver', class {
    constructor(cb) { this.cb = cb; this.cibles = []; observateurs.push(this) }
    observe(el) { this.cibles.push(el) }
    unobserve() {}
    disconnect() { this.cibles = [] }
  })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

// Géométrie : cadre 0..800 ; la note est à `bloc.dessus - scrollTop`.
async function monter(mobile) {
  mockMatchMedia(false)
  // Téléphone : la requête de tablette (min-width: 768px) ne doit pas répondre.
  const base = window.matchMedia
  if (mobile) window.matchMedia = (q) => ({ ...base(q), matches: !q.includes('min-width') })
  renderLeadWorkspace({ lead: LEAD_A }, 42, { role: 'admin' })
  const body = await waitFor(() => {
    const el = document.querySelector('.lw-body--edit:not([aria-hidden])')
    expect(el.querySelector('textarea.chatter-note-input')).toBeTruthy()
    return el
  })
  const bloc = { dessus: 4500 }
  let defilement = 3900
  Object.defineProperty(body, 'scrollTop', { get: () => defilement, set: (v) => { defilement = v }, configurable: true })
  const note = body.querySelector('textarea.chatter-note-input')
  body.getBoundingClientRect = () => ({ top: 0, bottom: 800 })
  note.getBoundingClientRect = () => ({ top: bloc.dessus - defilement, bottom: bloc.dessus - defilement + 80 })
  const grandir = (px) => act(() => {
    bloc.dessus += px
    observateurs.filter((o) => o.cibles.includes(body.querySelector('.lw-center'))).forEach((o) => o.cb([]))
  })
  act(() => { fireEvent.scroll(body) })
  return { body, note, grandir }
}

describe('zone de note au téléphone', () => {
  it('ne bouge pas quand le contenu au-dessus grandit après une lecture tardive', async () => {
    const { note, grandir } = await monter(true)
    const avant = note.getBoundingClientRect().top
    grandir(190)
    grandir(40)
    expect(note.getBoundingClientRect().top).toBe(avant)
  })

  it('ne recale rien après un clic dans les sections (dépliage voulu)', async () => {
    const { body, grandir } = await monter(true)
    fireEvent.click(body.querySelector('.lw-center'))
    grandir(190)
    expect(body.scrollTop).toBe(3900)
  })

  it('ne recale rien sur ordinateur', async () => {
    const { body, grandir } = await monter(false)
    grandir(190)
    expect(body.scrollTop).toBe(3900)
  })
})
