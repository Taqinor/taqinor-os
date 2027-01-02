import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import gedApi from '../../../api/gedApi'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { renderAvecAuth } from '../../../test/renderAvecAuth.jsx'
import { AUTH_COMMERCIAL_RESP, AUTH_DIRECTEUR } from './gedPage.testHelpers.jsx'
import CorbeillePage from './CorbeillePage.jsx'
import LiensOuvertsPage from './LiensOuvertsPage.jsx'
import config from '../module.config.jsx'

/* GED26 — Corbeille : liste des documents supprimés, restauration + purge
   confirmée. gedApi mocké : on vérifie que les bons endpoints sont appelés. */

vi.mock('../../../api/gedApi', () => ({
  default: {
    getCorbeille: vi.fn(),
    restaurerCorbeille: vi.fn(() => Promise.resolve({ data: {} })),
    purgerDocument: vi.fn(() => Promise.resolve({ data: {} })),
    getPartages: vi.fn(),
    getDepotsPublics: vi.fn(),
    updatePartage: vi.fn(() => Promise.resolve({ data: {} })),
    updateDepotPublic: vi.fn(() => Promise.resolve({ data: {} })),
    revoquerPartage: vi.fn(() => Promise.resolve({ data: {} })),
    revoquerDepotPublic: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))

vi.mock('../../../ui', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }
})

// ADRG85 — purge et legal holds suivent `ged_gouvernance` (Directeur ;
// le Commercial responsable ne le porte pas) : comptes partagés du harnais GED.
function renderPage(auth = AUTH_DIRECTEUR) {
  return renderAvecAuth(<CorbeillePage />, auth, { theme: true })
}

beforeEach(() => {
  vi.clearAllMocks()
  gedApi.getCorbeille.mockResolvedValue({
    data: [{
      id: 3, nom: 'ancien.pdf', folder_nom: 'Archives',
      supprime_par_nom: 'Reda', supprime_le: '2026-06-10T09:00:00Z',
    }],
  })
})

describe('GED26 CorbeillePage', () => {
  it('liste les documents supprimés et restaure', async () => {
    renderPage()
    // ListShell rend une vue table + une vue carte : le nom apparaît 2×.
    expect((await screen.findAllByText('ancien.pdf')).length).toBeGreaterThan(0)

    await userEvent.click(screen.getAllByRole('button', { name: 'Restaurer' })[0])
    await waitFor(() => expect(gedApi.restaurerCorbeille).toHaveBeenCalledWith(3))
  })

  it('DT-41 — au téléphone, la date est une ligne nommée, pas le gros titre de la carte', async () => {
    const { container } = renderPage()
    await screen.findAllByText('ancien.pdf')
    const carte = within(container.querySelector('[data-dt-cards]'))
    expect(carte.getByText('Supprimé le').nextSibling).toHaveTextContent('10/06/2026')
    // 44 px au doigt, pour chaque bouton des cartes.
    expect(container.querySelector('[class*="[data-dt-cards]_button]:min-h-11"]')).toContainElement(
      carte.getByRole('button', { name: 'Restaurer' }))
  })

  it('purge définitivement après confirmation', async () => {
    renderPage()
    await screen.findAllByText('ancien.pdf')

    await userEvent.click(
      screen.getAllByRole('button', { name: 'Supprimer définitivement' })[0])
    // La modale de confirmation apparaît ; on confirme.
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(
      await within(dialog).findByRole('button', { name: 'Supprimer définitivement' }))

    await waitFor(() => expect(gedApi.purgerDocument).toHaveBeenCalledWith(3))
  })

  it('ADRG85 — palier responsable sans ged_gouvernance : pas de purge', async () => {
    renderPage(AUTH_COMMERCIAL_RESP)
    await screen.findAllByText('ancien.pdf')
    expect(screen.getAllByRole('button', { name: 'Restaurer' }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Supprimer définitivement' })).toBeNull()
  })

  it('DT-06 — ouverte à tous les rôles ; le commercial restaure, le lecteur non', async () => {
    for (const liste of [config.nav.items.filter((i) => i.to === '/ged/corbeille'), config.routes.filter((r) => r.path === '/ged/corbeille')]) {
      expect(liste.map((e) => e.roles)).toEqual([['normal', 'responsable', 'admin']])
    }
    const { unmount } = renderPage({ role: 'normal', role_nom: 'Commercial', permissions: ['ged_voir', 'ged_gerer'] })
    await screen.findAllByText('ancien.pdf')
    await userEvent.click(screen.getAllByRole('button', { name: 'Restaurer' })[0])
    await waitFor(() => expect(gedApi.restaurerCorbeille).toHaveBeenCalledWith(3))
    unmount()
    renderPage({ role: 'normal', role_nom: 'Viewer', permissions: ['ged_voir'] })
    await screen.findAllByText('ancien.pdf')
    expect(screen.queryByRole('button', { name: 'Restaurer' })).toBeNull()
  })
})

const LECTEUR = { role: 'normal', role_nom: 'Viewer', permissions: ['ged_voir'] }
const PARTAGE = {
  id: 7, document_nom: 'Devis signé.pdf', token: 'abc', created_by_nom: 'Salma', telechargements: 2,
  expires_at: '2099-02-01T12:00:00Z', is_accessible: true, created_at: '2027-01-01T10:00:00Z',
}
const DEPOT = {
  id: 7, folder_nom: 'Pièces clients', created_by_nom: 'Nadia', depots_effectues: 0,
  expires_at: null, is_accessible: true, created_at: '2027-01-02T10:00:00Z',
}

const renderLiens = (auth = AUTH_COMMERCIAL_RESP) =>
  renderAvecAuth(<ConfirmProvider><LiensOuvertsPage /></ConfirmProvider>, auth, { theme: true })

/* DT-04 — « Liens ouverts » : partages et dépôts dans une liste, chacun se
   coupe après confirmation ; un lien fermé n'y figure pas. */
describe('DT-04 LiensOuvertsPage', () => {
  beforeEach(() => {
    gedApi.getPartages.mockResolvedValue({ data: [PARTAGE, { ...PARTAGE, id: 8, document_nom: 'Échu.pdf', is_accessible: false }] })
    gedApi.getDepotsPublics.mockResolvedValue({ data: [DEPOT, { ...DEPOT, id: 9, folder_nom: 'Coupé', is_accessible: false }] })
  })

  it('liste partages et dépôts ouverts, sans les liens fermés', async () => {
    renderLiens()
    expect(await screen.findByText('Liens ouverts · 2')).toBeInTheDocument()
    expect(screen.getAllByText('Devis signé.pdf').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Ouvert 2 fois').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Dossier « Pièces clients »').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Sans date de fin').length).toBeGreaterThan(0)
    expect(screen.queryByText('Échu.pdf')).toBeNull()
    expect(screen.queryByText('Dossier « Coupé »')).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: 'Dépôts de fichiers · 1' }))
    expect(screen.queryByText('Devis signé.pdf')).toBeNull()
  })

  it('coupe un dépôt après confirmation, et rien sans elle', async () => {
    renderLiens()
    const couper = () => screen.getAllByRole('button', { name: 'Couper le lien : Dossier « Pièces clients »' })[0]
    await screen.findByText('Liens ouverts · 2')
    await userEvent.click(couper())
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Annuler' }))
    expect(gedApi.revoquerDepotPublic).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await new Promise((r) => { setTimeout(r, 450) }) // ui/Button ignore un second clic pendant 400 ms
    await userEvent.click(couper())
    gedApi.getDepotsPublics.mockResolvedValue({ data: [{ ...DEPOT, is_accessible: false }] })
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Couper le lien' }))
    await waitFor(() => expect(gedApi.revoquerDepotPublic).toHaveBeenCalledWith(7))
    expect(gedApi.revoquerPartage).not.toHaveBeenCalled()
    expect(await screen.findByText('Liens ouverts · 1')).toBeInTheDocument()
  })

  it('DT-03 — un dépôt sans date en reçoit une ; un jour passé est refusé', async () => {
    renderLiens()
    await screen.findByText('Liens ouverts · 2')
    await userEvent.click(screen.getAllByRole('button', { name: 'Donner une date de fin : Dossier « Pièces clients »' })[0])
    const fenetre = await screen.findByRole('dialog')
    await userEvent.click(within(fenetre).getByRole('radio', { name: 'Autre date' }))
    const jour = within(fenetre).getByLabelText('Dernier jour du lien')
    const enregistrer = within(fenetre).getByRole('button', { name: 'Enregistrer la date' })
    fireEvent.change(jour, { target: { value: '2020-01-01' } })
    expect(enregistrer).toBeDisabled()
    fireEvent.change(jour, { target: { value: '2098-02-03' } })
    await userEvent.click(enregistrer)
    await waitFor(() => expect(gedApi.updateDepotPublic).toHaveBeenCalledTimes(1))
    const [id, corps] = gedApi.updateDepotPublic.mock.calls[0]
    expect([id, new Date(corps.expires_at).toDateString()]).toEqual([7, new Date(2098, 1, 3).toDateString()])
  })

  it('DT-13 — la date d’un partage se change depuis la liste', async () => {
    renderLiens()
    await screen.findByText('Liens ouverts · 2')
    await userEvent.click(screen.getAllByRole('button', { name: 'Changer la date de fin : Devis signé.pdf' })[0])
    const fenetre = await screen.findByRole('dialog')
    await userEvent.click(within(fenetre).getByRole('radio', { name: '7 jours' }))
    await userEvent.click(within(fenetre).getByRole('button', { name: 'Enregistrer la date' }))
    const prevu = new Date(); prevu.setDate(prevu.getDate() + 7)
    await waitFor(() => expect(gedApi.updatePartage).toHaveBeenCalledTimes(1))
    const [id, corps] = gedApi.updatePartage.mock.calls[0]
    expect([id, new Date(corps.expires_at).toDateString()]).toEqual([7, prevu.toDateString()])
    expect(gedApi.updateDepotPublic).not.toHaveBeenCalled()
  })

  it('« Copier » donne l’adresse entière, et seulement si le serveur la rend', async () => {
    const ecrire = vi.fn(() => Promise.resolve())
    renderLiens()
    await screen.findByText('Liens ouverts · 2')
    const boutons = screen.getAllByRole('button', { name: /^Copier le lien/ })
    expect(new Set(boutons.map((b) => b.getAttribute('aria-label')))).toEqual(new Set(['Copier le lien : Devis signé.pdf']))
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: ecrire }, configurable: true })
    await userEvent.click(boutons[0])
    expect(ecrire).toHaveBeenCalledWith(`${window.location.origin}/ged/partage/abc`)
  })

  it('un lecteur voit la liste sans pouvoir couper ; l’écran est au menu de tous', async () => {
    renderLiens(LECTEUR)
    await screen.findByText('Liens ouverts · 2')
    expect(screen.queryByRole('button', { name: /^Couper/ })).toBeNull()
  })

  it("DT-40 — le technicien coupe son lien, jamais celui du Directeur", async () => {
    gedApi.getPartages.mockResolvedValue({ data: [
      { ...PARTAGE, id: 21, document_nom: 'À moi.pdf', created_by: 5 },
      { ...PARTAGE, id: 22, document_nom: 'Au Directeur.pdf', created_by: 1 }] })
    renderLiens({ role: 'normal', role_nom: 'Technicien', permissions: ['ged_voir', 'ged_gerer'], user: { id: 5 } })
    expect((await screen.findAllByRole('button', { name: 'Couper le lien : À moi.pdf' })).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Couper le lien : Au Directeur.pdf' })).toBeNull()
  })

  it('DT-04 — la page est ouverte à tous les paliers', () => {
    for (const liste of [config.nav.items.filter((i) => i.to === '/ged/liens'), config.routes.filter((r) => r.path === '/ged/liens')]) {
      expect(liste.map((e) => e.roles)).toEqual([['normal', 'responsable', 'admin']])
    }
  })
})

describe('DT-41 — menu Documents (D-PP-13)', () => {
  it('quatre entrées, « Numériser » comprise ; les écrans cachés gardent leur adresse et leurs droits', async () => {
    const { default: config } = await import('../module.config.jsx')
    expect(config.nav.items.map((i) => [i.to, i.label])).toEqual([
      ['/ged', 'Documents'], ['/ged/numeriser', 'Numériser'], ['/ged/liens', 'Liens ouverts'], ['/ged/corbeille', 'Corbeille'],
    ])
    // DT-54 — « À classer » s'ouvre par un bouton de la page Documents.
    const ouverts = ['/ged/a-classer', ...config.nav.items.map((i) => i.to)]
    const caches = config.routes.filter((r) => !ouverts.includes(r.path))
    expect(caches.map((r) => r.path)).toEqual([
      '/ged/checklist', '/ged/approbation', '/ged/retention', '/ged/tags', '/ged/coffres',
      '/ged/regles-dossier', '/ged/regles-acl', '/ged/routages', '/ged/planifications',
    ])
    for (const r of caches) expect(r.roles).toEqual(['responsable', 'admin'])
  })
})
