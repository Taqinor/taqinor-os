import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { initState } from './draftCore'
import TimelineTab from './TimelineTab'

/* L5 CRM fiche — le dessin du fil du lead (L5F-262). */

vi.mock('../../../api/axios', () => ({
  default: { get: vi.fn(() => Promise.resolve({ data: [] })), post: vi.fn(() => Promise.resolve({ data: {} })) },
}))
vi.mock('../../../api/crmApi', () => ({
  default: {
    getLeadPointsContact: vi.fn(() => Promise.resolve({ data: { count: 0, timeline: [] } })),
    createPointContact: vi.fn(() => Promise.resolve({ data: {} })),
    getLeadJalonsDevis: vi.fn(() => Promise.resolve({ data: { results: [] } })),
    logInteraction: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))

afterEach(cleanup)

const lead = (extra = {}) => initState({ lead: { id: 7, nom: 'Yasmine El Exemple', ...extra }, mode: 'edit' })

function monter(historique, props = {}) {
  return render(
    <TimelineTab
      state={lead()}
      historique={historique}
      refreshHistorique={vi.fn()}
      composer={{ note: '', file: null }}
      setComposer={vi.fn()}
      resetComposer={vi.fn()}
      {...props}
    />,
  )
}

const lignes = () => [...document.querySelectorAll('.lw-fil__suite .lw-fil__ev')]

describe('L5F-262 — le dessin du fil', () => {
  it('date à gauche sur deux lignes (fuseau société), rond, titre puis détail « par … »', () => {
    monter([
      { id: 2, kind: 'appel', outcome: 'non_joint', body: 'messagerie', user_nom: 'Commercial 1', created_at: '2026-12-25T15:42:00Z' },
      { id: 1, kind: 'whatsapp', body: 'Demande de facture', user_nom: 'Commercial 2', created_at: '2026-12-24T10:05:00Z' },
    ])
    const [appel, wa] = lignes()
    const date = appel.querySelector('.lw-fil__date')
    expect(date.firstChild.textContent).toBe('Ven. 25')
    // Maroc à l'heure GMT depuis le 20/09/2026 (P94-08).
    expect(date.lastChild.textContent).toBe('15:42')
    expect(date).toHaveAttribute('title', '25/12/2026 à 15:42')
    expect(appel.children[0]).toBe(date)
    expect(appel.children[1]).toHaveClass('lw-rond', 'lw-rond--appel-sans-reponse')
    expect(appel.querySelector('.lw-fil__titre').textContent).toBe('Appel sans réponse : messagerie')
    expect(appel.querySelector('.lw-fil__detail').textContent).toContain('par Commercial 1')
    expect(within(wa).getByRole('img', { name: 'WhatsApp' })).toBeInTheDocument()
    expect(wa.querySelector('.lw-fil__detail').textContent).toContain('WhatsApp')
  })

  it('tout est trié du plus récent au plus ancien, même si le serveur sert l’épinglée en premier', () => {
    monter([
      { id: 1, kind: 'note', body: 'ancienne épinglée', pinned: true, user_nom: 'Commercial 1', created_at: '2026-12-01T09:00:00Z' },
      { id: 2, kind: 'note', body: 'récente', user_nom: 'Commercial 1', created_at: '2026-12-20T09:00:00Z' },
    ])
    expect(lignes().map((l) => l.querySelector('.lw-fil__titre').textContent)).toEqual(['récente', 'ancienne épinglée'])
  })

  it('une entrée d’un type inconnu s’affiche sans planter ; une date nue n’invente pas d’heure', () => {
    monter([
      { id: 9, kind: 'pigeon_voyageur', body: 'Message étrange', user_nom: 'Commercial 1', created_at: '2026-12-20' },
    ])
    const [l] = lignes()
    expect(l.textContent).toContain('Message étrange')
    expect(l.querySelector('.lw-fil__date').textContent).toBe('Dim. 20')
  })

  it('le mois est redit quand on remonte sur un mois passé', () => {
    monter([
      { id: 2, kind: 'note', body: 'a', user_nom: 'Commercial 1', created_at: '2026-03-20T09:00:00Z' },
      { id: 1, kind: 'note', body: 'b', user_nom: 'Commercial 1', created_at: '2026-02-01T09:00:00Z' },
    ])
    expect([...document.querySelectorAll('.lw-fil__mois')].map((m) => m.textContent))
      .toEqual(['Mars 2026', 'Février 2026'])
  })

  it('garde les détails d’une entrée : champ modifié, en masse, pièce jointe, titre du fil', async () => {
    monter([
      { id: 1, kind: 'note', body: 'photo du toit', bulk: true, attachment_url: '/x/toit.png', attachment_filename: 'toit.png', user_nom: 'Commercial 1', created_at: '2026-12-20T09:00:00Z' },
    ])
    expect(screen.getByRole('heading', { name: 'Le fil du lead' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /toit\.png/ })).toHaveAttribute('href', '/x/toit.png')
    expect(lignes()[0].textContent).toContain('en masse')
  })

  it('la feuille pose la colonne de date, la ligne de temps fine et aucune couleur en dur', () => {
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/lead/95-fiche-fil.css`, 'utf8')
    expect(css).toMatch(/grid-template-columns: 44px 28px minmax\(0, 1fr\)/)
    expect(css).toMatch(/\.lw-fil__ev::before[^}]*width: 2px/)
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|\bwhite\b(?!-)|\bblack\b/i)
  })
})
