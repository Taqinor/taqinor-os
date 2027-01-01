// L5F-258/259 — le panneau « Prochaine action » de la fiche : il pose le
// composant du suivi et branche les gestes de la fiche.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, render, screen, waitFor, fireEvent } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/crmApi', async () => (await import('../../../test/cadenceFriseMocks')).crmApiFrise({
  getMessageTemplates: vi.fn(),
  renderMessageTemplate: vi.fn(),
  logInteraction: vi.fn(() => Promise.resolve({ data: {} })),
  getMotifsPerte: vi.fn(() => Promise.resolve({ data: [] })),
}))
vi.mock('../../../lib/toast', async (orig) => ({ ...(await orig()), toastError: vi.fn() }))

import crmApi from '../../../api/crmApi'
import PanneauAction from './PanneauAction'

const MODELE = exempleContrat('crm', 'relance_etape_v2').results[0]
const etape = (plus = {}) => ({
  ...MODELE, id: 11, lead: 7, lead_nom: 'Yasmine El Exemple', lead_telephone: '0600000001',
  lead_whatsapp: '0600000001', statut: 'a_faire', canal: 'appel', overdue: true, jours_ouvres_retard: 2,
  due_date: '2026-12-28', due_at: '2026-12-28T18:30:00Z', rappel_convenu_le: null, ...plus,
})
const servir = (...etapes) => crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { results: etapes } })
const rendre = (props = {}) => render(
  <PanneauAction leadId={7} prenom="Yasmine" nom="El Exemple" telephone="0600000001" {...props} />,
)
const titre = () => screen.findByRole('heading', { level: 2, name: /Rappeler Yasmine/ })

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-30T10:00:00Z')); servir(etape()) })
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers() })

describe('L5F-258 le panneau', () => {
  it('« Rappeler <prénom> » (dans un bdi), puis le retard servi et la date en clair', async () => {
    const { container } = rendre()
    const h = await titre()
    expect(h.querySelector('bdi')).toHaveTextContent('Yasmine')
    expect(container.querySelector('.cs-action__retard')).toHaveTextContent(
      'En retard de 2 jours ouvrés · prévu lundi 28 décembre à 18:30')
    expect(crmApi.getRelanceEtapesLead).toHaveBeenCalledWith(7)
  })

  it('un seul élément or plein : « Appeler », qui ouvre la fenêtre d’appel de la fiche', async () => {
    const ecoute = vi.fn()
    window.addEventListener('lw:open-appel', ecoute)
    const { container } = rendre()
    await titre()
    const dores = container.querySelectorAll('.cs-action__principal--dore')
    expect(dores).toHaveLength(1)
    expect(dores[0]).toHaveTextContent('Appeler')
    fireEvent.click(dores[0])
    expect(ecoute.mock.calls[0][0].detail).toEqual({ leadId: 7 })
    window.removeEventListener('lw:open-appel', ecoute)
  })

  it('rien de prévu : son dessin, « Appeler » reste offert', async () => {
    servir()
    const { container } = rendre()
    expect(await screen.findByRole('heading', { name: 'Rien de prévu' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Appeler/ })).toBeInTheDocument()
    expect(container.querySelector('.cs-action__retard')).toBeNull()
  })

  it('« ne plus contacter » : son dessin, aucun geste de contact', async () => {
    servir()
    rendre({ nePlusContacter: true })
    expect(await screen.findByText('Ne plus contacter')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Appeler/ })).toBeNull()
  })

  it('sans numéro : aucun bouton mort, la raison est écrite', async () => {
    rendre({ telephone: '' })
    await titre()
    expect(screen.queryByRole('button', { name: /^Appeler/ })).toBeNull()
    expect(screen.getByText('Aucun numéro sur cette fiche')).toBeInTheDocument()
  })

  it('lecture en échec : le panneau le dit et propose de réessayer', async () => {
    crmApi.getRelanceEtapesLead.mockRejectedValueOnce(new Error('boom'))
    rendre()
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    await titre()
  })

  it('relit quand reloadToken change ; rien sans lead', async () => {
    const { rerender } = rendre({ reloadToken: 0 })
    await titre()
    rerender(<PanneauAction leadId={7} prenom="Yasmine" telephone="0600000001" reloadToken={1} />)
    await waitFor(() => expect(crmApi.getRelanceEtapesLead).toHaveBeenCalledTimes(2))
    cleanup()
    const { container } = render(<PanneauAction leadId={null} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('L5F-258 la feuille de la fiche', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/styles/lead/94-fiche-action.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')

  it('aucune couleur ni ombre écrite sur place ; bouton or de 52 px', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|\b(white|black)\b/)
    for (const [, ombre] of css.matchAll(/box-shadow:([^;}]+)/g)) expect(ombre).toMatch(/var\(--/)
    expect(css).toMatch(/\.cs-action__principal[^{]*\{[^}]*min-height:\s*52px/)
  })
})
