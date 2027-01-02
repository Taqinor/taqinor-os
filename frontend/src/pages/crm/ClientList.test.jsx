import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import ClientList from './ClientList'
import { resolveCss } from '../../test/readCss.mjs'

/* VX144(c) — cellule Client de ClientList (colonne « nom », 200px) : nom +
   pastille (ClientTypeToggle) + badge ICE devaient s'empiler dans un ORDRE
   GARANTI (le badge ICE toujours SOUS le nom), jamais mélangés par le wrap du
   flex. On vérifie ici que le badge ICE est un DESCENDANT du conteneur nom
   placé APRÈS le bloc nom+pastille dans le DOM (empilement 2 lignes
   déterministe, `flex-col`) — jamais avant. */

vi.mock('../../features/crm/store/crmSlice', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    fetchClients: () => ({ type: 'crm/fetchClients/noop' }),
  }
})

vi.mock('../../api/crmApi', () => ({
  default: {
    // NTCRM15 — filtre dédié comptes dormants (appel paresseux, jamais au montage).
    getClient: vi.fn((id) => Promise.resolve({ data: { id: Number(id), nom: 'Client hors page', type_client: 'particulier' } })),
    getComptesDormants: vi.fn(() => Promise.resolve({
      data: { seuil: 90, count: 1, results: [{ id: 1 }] },
    })),
  },
}))
vi.mock('../../api/ventesApi', () => ({ default: {} }))
vi.mock('../../ui/confirm', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
  useConfirmDialog: () => ({ confirmDelete: vi.fn(() => Promise.resolve(false)) }),
}))

afterEach(() => { cleanup(); vi.clearAllMocks() })

function makeStore({ clients = [], error = null } = {}) {
  return configureStore({
    reducer: {
      crm: (state = { clients, loading: false, error }) => state,
      auth: (state = { role: 'admin', permissions: [], role_nom: 'Admin' }) => state,
    },
  })
}

function renderList(opts) {
  const store = makeStore(opts)
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/crm/clients']}>
        <ThemeProvider>
          <ClientList />
        </ThemeProvider>
      </MemoryRouter>
    </Provider>,
  )
}

const entrepriseSansIce = {
  id: 1, nom: 'ACME', prenom: '', type_client: 'entreprise', ice: '',
}

describe('ClientList — VX144(c) empilement 2 lignes déterministe (cellule Client)', () => {
  it('place le badge ICE manquant APRÈS le nom dans le DOM (jamais avant)', () => {
    renderList({ clients: [entrepriseSansIce] })
    // Desktop table uniquement (le repli carte mobile duplique le même texte).
    const table = document.querySelector('[data-dt-table]')
    const nameCell = within(table).getByText('ACME').closest('td')
    expect(nameCell).not.toBeNull()
    const badge = within(nameCell).getByText('ICE manquant')
    // Ordre DOM garanti : le nœud "nom" précède le badge dans le markup —
    // condition nécessaire à un empilement flex-col déterministe (nom en
    // premier, badge en second, jamais l'inverse).
    const position = nameCell.compareDocumentPosition(badge)
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('n\'affiche aucun badge ICE quand le client entreprise a un ICE renseigné', () => {
    renderList({ clients: [{ ...entrepriseSansIce, id: 2, ice: '000123456000045' }] })
    expect(screen.queryByText('ICE manquant')).toBeNull()
  })
})

describe('ClientList — NTCRM15 filtre comptes dormants', () => {
  it('ne filtre que les clients renvoyés par /clients/dormants/ après activation', async () => {
    const clients = [
      { id: 1, nom: 'Dormant', prenom: '', type_client: 'particulier' },
      { id: 2, nom: 'Actif', prenom: '', type_client: 'particulier' },
    ]
    renderList({ clients })
    // Desktop table uniquement (le repli carte mobile duplique le même texte).
    const table = document.querySelector('[data-dt-table]')
    expect(within(table).getByText('Actif')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Comptes dormants'))
    await waitFor(() => expect(within(table).queryByText('Actif')).toBeNull())
    expect(within(table).getByText('Dormant')).toBeInTheDocument()
  })
})

describe('ClientList — AERR111 relecture en échec', () => {
  it('relecture en échec : les lignes restent, avis + Réessayer', () => {
    renderList({ clients: [entrepriseSansIce], error: 'boom' })
    const table = document.querySelector('[data-dt-table]')
    expect(within(table).getByText('ACME')).toBeInTheDocument()
    expect(screen.getByTestId('clients-pas-a-jour')).toHaveTextContent('Liste pas à jour')
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
    expect(screen.queryByText(/Impossible de charger les clients/)).toBeNull()
  })

  it('premier chargement en échec (aucune ligne) : le bloc plein écran reste', () => {
    renderList({ clients: [], error: 'boom' })
    expect(screen.getByText(/Impossible de charger les clients/)).toBeInTheDocument()
    expect(screen.queryByTestId('clients-pas-a-jour')).toBeNull()
  })
})

describe('ClientList — identité CRM : ligne de contrôle, pastille d’accent, compteur', () => {
  it('le titre, le compteur et les actions tiennent dans la ligne de contrôle CRM', () => {
    const { container } = renderList({ clients: [entrepriseSansIce] })
    const titre = screen.getByRole('heading', { level: 2 })
    const barre = titre.closest('.lp-controlbar')
    expect(barre).toHaveClass('page-header', 'crm-controlbar')
    expect(titre).toHaveClass('lp-cb-title')
    expect(titre.querySelector('.count-badge')).toHaveTextContent('1')
    // La pastille est décorative : jamais un nom accessible parasite.
    expect(titre.querySelector('.crm-accent-dot')).toHaveAttribute('aria-hidden', 'true')
    expect(barre.querySelector('.page-header-actions')).toHaveClass('lp-header-actions')
    expect(container.querySelectorAll('.page-header:not(.lp-controlbar)')).toHaveLength(0)
    expect(container.querySelector('[data-dt-table]')).not.toBeNull()
  })

  it('la feuille de style livrée donne à la pastille l’accent azur et met la ligne en flex', () => {
    const style = document.createElement('style')
    style.textContent = resolveCss(`${globalThis.process.cwd()}/src/index.css`)
    document.head.appendChild(style)
    try {
      renderList({ clients: [entrepriseSansIce] })
      const pastille = document.querySelector('.crm-controlbar .crm-accent-dot')
      expect(getComputedStyle(pastille).background).toContain('var(--module-accent-azur)')
      expect(getComputedStyle(pastille.closest('.lp-controlbar')).display).toBe('flex')
    } finally {
      style.remove()
    }
  })
})

describe('ClientList — « Devis » et « Depuis » ne passent pas sous la colonne figée', () => {
  it('à la souris, les actions rapides ne réservent plus de place ; e-mail et adresse bornés', () => {
    const { container } = renderList({ clients: [{
      ...entrepriseSansIce, email: 'adresse.tres.longue@exemple.invalid', adresse: 'Rue de test 12' }] })
    const cadre = container.querySelector('[data-row-quick-actions]')
      .closest('[class*="data-row-quick-actions"]')
    expect(cadre).not.toBeNull()
    expect(cadre.className).toContain('[@media(hover:hover)]:[&_[data-row-quick-actions]]:absolute')
    // À 1366, 8 px de marge au lieu de 12 par côté de cellule.
    expect(cadre.className).toContain('[@media(max-width:1439px)]:[&_td]:px-2')
    const email = container.querySelector('a[href^="mailto:"]')
    expect(email).toHaveClass('truncate')
    expect(email).toHaveAttribute('title', 'adresse.tres.longue@exemple.invalid')
  })
})

describe('ClientList — lien direct vers une fiche (NT-08)', () => {
  it('ouvre le client de ?id= même absent de la liste chargée', async () => {
    const store = configureStore({
      reducer: {
        crm: (state = { clients: [entrepriseSansIce], loading: true, error: null }, action) => (
          action.type === 'lu' ? { ...state, loading: false } : state),
        auth: (state = { role: 'admin', permissions: [], role_nom: 'Admin' }) => state,
      },
    })
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/crm?id=77']}>
          <ThemeProvider><ClientList /></ThemeProvider>
        </MemoryRouter>
      </Provider>,
    )
    act(() => { store.dispatch({ type: 'lu' }) })
    expect((await screen.findAllByText(/Client hors page/)).length).toBeGreaterThan(0)
  })
})
