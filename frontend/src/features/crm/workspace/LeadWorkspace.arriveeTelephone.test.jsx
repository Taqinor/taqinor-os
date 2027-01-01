/* Nouveau fichier car : L5F-240, l'arrivée sur téléphone traverse le bandeau, le haut (chiffres) et le bas (carte
   « La fiche ») ; les tests de chaque pièce la neutralisent. */
import {
  installerHooksLeadWorkspace, crmApiLeadWorkspace, LEAD_A,
} from '../../../test/leadWorkspaceMocks'
import {
  describe, it, expect, vi, beforeEach,
} from 'vitest'
import {
  screen, waitFor, fireEvent, within, act,
} from '@testing-library/react'
import api from '../../../api/axios'
import crmApi from '../../../api/crmApi'
import { renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'
import { jumpToField } from './jumpToField'

vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
vi.mock('../../../api/crmApi', () => crmApiLeadWorkspace())

installerHooksLeadWorkspace()

const TELEPHONE = '(max-width: 767px)'
const ecran = (telephone) => {
  window.matchMedia = (media) => ({
    media,
    matches: telephone && media === TELEPHONE,
    addEventListener: () => {},
    removeEventListener: () => {},
  })
}

const journal = [
  { id: 3, kind: 'whatsapp', body: 'Photo envoyée', created_at: '2026-03-03T09:00:00Z' },
  { id: 2, kind: 'appel', outcome: 'joint', body: 'Envoie sa facture', created_at: '2026-03-02T16:00:00Z' },
  { id: 1, kind: 'note', body: 'Décide avec un proche', pinned: true, created_at: '2026-03-01T09:00:00Z' },
]
beforeEach(() => {
  ecran(true)
  sessionStorage.clear()
  window.history.replaceState({ fiche: 'ouverte' }, '')
  api.get.mockImplementation((url) => Promise.resolve({ data: String(url).includes('/historique/') ? journal : [] }))
  crmApi.getLead.mockImplementation(() => Promise.resolve({ data: LEAD_A }))
})

const ouvrirFiche = async () => {
  const rendu = renderLeadWorkspace({ lead: LEAD_A }, 42, { role: 'admin' })
  await waitFor(() => expect(document.querySelector('.lw-context-timeline')).not.toBeNull())
  await waitFor(() => expect(document.querySelector('.lw-apercu')).not.toBeNull())
  return rendu
}
const ligne = (cle) => document.querySelector(`[data-groupe="${cle}"]`)
const bas = () => screen.getByTestId('lw-context-rail')

describe('L5F-240 — la fiche à l’arrivée sur téléphone', () => {
  it('la note épinglée et le dernier appel sont en haut ; le fil et l’énergie sont des lignes fermées', async () => {
    await ouvrirFiche()
    const apercu = document.querySelector('.lw-apercu')
    expect(within(apercu).getByText(/Note épinglée/)).toBeInTheDocument()
    expect(within(apercu).getByText('Décide avec un proche')).toBeInTheDocument()
    expect(within(apercu).getByText(/Dernier appel/)).toBeInTheDocument()
    expect(within(apercu).getByText('Envoie sa facture')).toBeInTheDocument()
    expect(ligne('energie')).toHaveAttribute('aria-expanded', 'false')
    expect(ligne('fil')).toHaveAttribute('aria-expanded', 'false')
    expect(ligne('fil')).toHaveTextContent('1 note, 1 appel, 1 message')
    expect(ligne('energie')).toHaveTextContent(/\d+ sur \d+/)
    expect(bas()).not.toHaveAttribute('data-fil')
    expect(bas()).not.toHaveAttribute('data-energie')
  })

  it('« Tout ouvrir » ouvre aussi le fil et l’énergie', async () => {
    await ouvrirFiche()
    fireEvent.click(screen.getByRole('button', { name: /Tout ouvrir/ }))
    expect(bas()).toHaveAttribute('data-fil', 'ouvert')
    expect(bas()).toHaveAttribute('data-energie', 'ouvert')
  })

  it('un saut vers un champ de l’énergie ouvre sa ligne', async () => {
    await ouvrirFiche()
    act(() => { jumpToField({ section: 'energie', field: 'lf-facture-hiver' }) })
    expect(bas()).toHaveAttribute('data-energie', 'ouvert')
  })

  it('« Devis et conception » porte les chiffres, Devis auto et Calepinage', async () => {
    await ouvrirFiche()
    const groupe = document.querySelector('.lw-table-grille [data-groupe="devis"]').nextElementSibling
    await waitFor(() => expect(within(groupe).getByTestId('chiffres-dossier')).toBeInTheDocument())
    expect(screen.getAllByTestId('chiffres-dossier')).toHaveLength(1)
  })

  it('l’en-tête est court : « Leads » pour revenir, pas de rond', async () => {
    await ouvrirFiche()
    const bandeau = screen.getByTestId('lw-bandeau')
    const retour = within(bandeau).getByRole('button', { name: /Leads/ })
    expect(retour).toHaveTextContent('Leads')
    expect(retour).toHaveClass('modal-close')
    expect(bandeau.querySelector(':scope > .sg-rond')).toBeNull()
  })

  it('sur bureau rien ne change : ni aperçu ni lignes Énergie et Le fil', async () => {
    ecran(false)
    renderLeadWorkspace({ lead: LEAD_A }, 42, { role: 'admin' })
    await waitFor(() => expect(document.querySelector('.lw-context-timeline')).not.toBeNull())
    expect(document.querySelector('.lw-apercu')).toBeNull()
    expect(ligne('fil')).toBeNull()
    expect(ligne('energie')).toBeNull()
  })
})

describe('L5F-241 — la barre du pouce', () => {
  it('Note, WhatsApp, puis Appeler en or, sans emoji', async () => {
    await ouvrirFiche()
    const barre = screen.getByRole('toolbar', { name: 'Actions rapides' })
    const boutons = within(barre).getAllByRole('button')
    expect(boutons.map((b) => b.textContent)).toEqual(['Note', 'WhatsApp', 'Appeler'])
    expect(boutons[2]).toHaveClass('lw-pouce--appeler')
    boutons.forEach((b) => expect(b.querySelector('svg')).not.toBeNull())
  })
})
