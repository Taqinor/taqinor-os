import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* VX234 — le dialogue de réassignation (avant suppression d'un rôle assigné)
   listait TOUS les rôles sans tri ni annotation : un clic hâtif pouvait
   réassigner des commerciaux vers « Administrateur » sans avertissement. On
   verrouille : (1) le <Select> trie les rôles par nombre de permissions
   CROISSANT (le moins large en premier) ; (2) un badge « plus large »
   apparaît une fois une cible plus permissive que l'original sélectionnée. */

const { apiMock, rolesApiMock } = vi.hoisted(() => ({
  apiMock: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  rolesApiMock: {
    getRoles: vi.fn(),
    getPermissionsDisponibles: vi.fn(() => Promise.resolve({ data: { permissions: [] } })),
    deleteRole: vi.fn(),
    createRole: vi.fn(),
  },
}))
vi.mock('../../api/axios', () => ({ default: apiMock }))
vi.mock('../../api/rolesApi', () => ({ default: rolesApiMock }))
// ODY26 — l'axe « Applications visibles » monte les entrees de nav des apps
// installees ; celle d'adsengine embarque un badge (`TodayNavIcon`) qui appelle
// `adsengineApi.today.get()` au montage. Sans ce stub il rend `undefined.then`
// et fait tomber tout le rendu. Meme motif que les tests adsengine existants.
vi.mock('../../features/adsengine/adsengineApi', () => ({
  default: { today: { get: () => Promise.resolve({ data: {} }) } },
}))

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

import RolesManagement from './RolesManagement'
import { ThemeProvider } from '../../design/ThemeProvider'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import { confirmerSuppression } from './confirmation.testHelpers.js'

const ROLES = [
  {
    id: 1, nom: 'Commercial', est_systeme: false, users_count: 1,
    users: [{ id: 10, username: 'sam' }],
    permissions: ['crm_voir', 'crm_creer'],
  },
  {
    id: 2, nom: 'Administrateur', est_systeme: true, users_count: 0, users: [],
    permissions: ['crm_voir', 'crm_creer', 'crm_supprimer', 'roles_gerer', 'stock_voir'],
  },
  {
    id: 3, nom: 'Lecteur', est_systeme: false, users_count: 0, users: [],
    permissions: ['crm_voir'],
  },
]

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

/* ODY26 — l'écran consomme désormais `useInstalledApps()` (ODY1) pour l'axe
   « Applications visibles » : il lui faut donc le store Redux, comme en
   production. Aucun autre changement de rendu. */
/* La liste nomme les rôles ; `ouvrir` choisit l'un d'eux et rend sa page. */
async function ouvrir(user, nom) {
  const liste = await screen.findByRole('navigation', { name: 'Rôles' })
  const replie = within(liste).queryByRole('button', { name: /sans personne/, expanded: false })
  if (replie && !within(liste).queryByRole('button', { name: new RegExp(`^${nom}`) })) await user.click(replie)
  await user.click(within(liste).getByRole('button', { name: new RegExp(`^${nom}`) }))
  return screen.findByRole('heading', { name: nom })
}

function renderPage({ role = 'admin', permissions = [], modulesDesactives = [] } = {}) {
  const store = configureStore({
    reducer: { auth: (s = { role, permissions, modulesDesactives, user: null }) => s },
  })
  return render(
    <Provider store={store}>
      <ThemeProvider>
        <MemoryRouter>
          <ConfirmProvider>
            <RolesManagement />
          </ConfirmProvider>
        </MemoryRouter>
      </ThemeProvider>
    </Provider>,
  )
}

describe('RolesManagement (VX234 — dialogue de réassignation)', () => {
  it('trie les rôles cibles par nombre de permissions croissant', async () => {
    rolesApiMock.getRoles.mockResolvedValue({ data: ROLES })
    // deleteRole rejette (rôle assigné) pour ouvrir le dialogue de réassignation.
    rolesApiMock.deleteRole.mockRejectedValue({
      response: { data: { detail: 'Ce rôle est assigné à des utilisateurs.' } },
    })
    const user = userEvent.setup()
    renderPage()

    await ouvrir(user, 'Commercial')
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))

    // Confirmation maison (AlertDialog du ConfirmProvider), JAMAIS window.confirm.
    // On clique « Supprimer » DANS la boîte de dialogue (portée dans le body).
    await confirmerSuppression(user)

    await waitFor(() => screen.getByText('Réassigner avant de supprimer'))
    const combo = screen.getByRole('combobox')
    await user.click(combo)

    const options = await screen.findAllByRole('option')
    const texts = options.map(o => o.textContent)
    // Lecteur (1 permission) doit précéder Administrateur (5 permissions).
    const idxLecteur = texts.findIndex(t => t.includes('Lecteur'))
    const idxAdmin = texts.findIndex(t => t.includes('Administrateur'))
    expect(idxLecteur).toBeGreaterThanOrEqual(0)
    expect(idxAdmin).toBeGreaterThanOrEqual(0)
    expect(idxLecteur).toBeLessThan(idxAdmin)
    // Administrateur porte l'annotation "plus large" (5 > 2 permissions du rôle original).
    expect(texts[idxAdmin]).toMatch(/plus large/)
    // Lecteur (1 < 2) n'est pas annoté plus large.
    expect(texts[idxLecteur]).not.toMatch(/plus large/)
  })

  it('affiche un badge d\'avertissement quand la cible choisie est plus large', async () => {
    rolesApiMock.getRoles.mockResolvedValue({ data: ROLES })
    rolesApiMock.deleteRole.mockRejectedValue({
      response: { data: { detail: 'Ce rôle est assigné à des utilisateurs.' } },
    })
    const user = userEvent.setup()
    renderPage()

    await ouvrir(user, 'Commercial')
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))

    await confirmerSuppression(user)

    await waitFor(() => screen.getByText('Réassigner avant de supprimer'))
    const combo = screen.getByRole('combobox')
    await user.click(combo)
    const adminOption = await screen.findByRole('option', { name: /Administrateur/ })
    await user.click(adminOption)

    expect(await screen.findByText(/plus large que « Commercial »/)).toBeInTheDocument()
  })
})

/* ODY26 — « installée pour la société » (ModuleToggle) et « visible pour ce
   rôle » avaient DEUX systèmes sans surface commune. L'axe « Applications
   visibles » les réunit dans la matrice de rôles, sans nouveau champ backend :
   il n'écrit que des permissions `app_<clé>_voir` dans `Role.permissions`. */
describe('RolesManagement — axe « Applications visibles » (ODY26)', () => {
  async function ouvrirFormulaire(user, options) {
    rolesApiMock.getRoles.mockResolvedValue({ data: ROLES })
    renderPage(options)
    await user.click(await screen.findByRole('button', { name: /Nouveau rôle/ }))
    return screen.getByTestId('role-apps-axis')
  }

  const casesApps = () =>
    within(screen.getByTestId('role-apps-axis')).getAllByRole('checkbox')

  it('par défaut aucun rôle n’est restreint (comportement historique préservé)', async () => {
    const user = userEvent.setup()
    const axe = await ouvrirFormulaire(user)

    expect(within(axe).getAllByRole('checkbox').length).toBeGreaterThan(1)
    expect(screen.getByText(/Aucune restriction/)).toBeInTheDocument()
    // Rien n'est écrit tant que l'admin n'a rien décoché.
    expect(screen.getByRole('button', { name: 'Toutes les applications' }))
      .toBeDisabled()
  })

  it('décocher une app bascule le rôle en liste blanche (les autres restent visibles)', async () => {
    const user = userEvent.setup()
    await ouvrirFormulaire(user)
    const total = casesApps().length

    await user.click(casesApps()[0])

    expect(await screen.findByText(
      new RegExp(`Ce rôle n.ouvre que ${total - 1} application`),
    )).toBeInTheDocument()
    const apres = casesApps()
    expect(apres[0]).not.toBeChecked()
    expect(apres[1]).toBeChecked()
  })

  it('« Toutes les applications » efface la restriction', async () => {
    const user = userEvent.setup()
    await ouvrirFormulaire(user)

    await user.click(casesApps()[0])
    await screen.findByText(/Ce rôle n.ouvre que/)

    await user.click(screen.getByRole('button', { name: 'Toutes les applications' }))

    expect(await screen.findByText(/Aucune restriction/)).toBeInTheDocument()
    casesApps().forEach(c => expect(c).toBeChecked())
  })

  it('n’expose que les apps INSTALLÉES pour la société (ODX6 respecté)', async () => {
    const user = userEvent.setup()
    await ouvrirFormulaire(user)
    const total = casesApps().length
    cleanup()

    await ouvrirFormulaire(user, { modulesDesactives: ['crm'] })

    expect(casesApps().length).toBe(total - 1)
  })
})

/* TCH130 — la case `taches_voir` a son libellé et son groupe « Tâches » (le texte
   d'activation dit « dans l'éditeur des rôles, coche « Tâches » ») : jamais son
   code brut dans le groupe « Autres ». */
describe('RolesManagement — case « Tâches » (TCH130)', () => {
  it('range `taches_voir` dans le groupe « Tâches », avec un nom', async () => {
    rolesApiMock.getRoles.mockResolvedValue({ data: ROLES })
    rolesApiMock.getPermissionsDisponibles.mockResolvedValueOnce({
      data: { permissions: ['crm_voir', 'taches_voir'], modules: { taches_voir: 'taches' } },
    })
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: /Nouveau rôle/ }))

    await user.click(await screen.findByRole('button', { name: /^Tâches/ }))
    expect(screen.getByRole('checkbox', { name: 'Ouvrir ses tâches et son agenda' })).toBeInTheDocument()
    expect(screen.queryByText('Autres')).toBeNull()
    expect(screen.queryByText('taches_voir')).toBeNull()
  })
})

describe('RolesManagement — suppression refusée par le serveur', () => {
  const supprimerLecteur = async (refus) => {
    rolesApiMock.getRoles.mockResolvedValue({ data: ROLES })
    rolesApiMock.deleteRole.mockRejectedValue(refus)
    const user = userEvent.setup()
    renderPage()
    await ouvrir(user, 'Lecteur')
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    await confirmerSuppression(user)
    await waitFor(() => expect(rolesApiMock.deleteRole).toHaveBeenCalledWith(3))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  }

  it('la liste reste et la page ne répète pas le message déjà affiché', async () => {
    const detail = 'Ce rôle est plus large que le vôtre.'
    await supprimerLecteur({ response: { status: 403, data: { detail, code: 'role_plus_large' } } })
    expect(screen.getByRole('heading', { name: 'Lecteur' })).toBeInTheDocument()
    expect(screen.queryByText('Rôles indisponibles')).toBeNull()
    expect(screen.queryByText(detail)).toBeNull()
  })
})

describe('RolesManagement — rôle plus large que le sien', () => {
  it('se lit avec la raison : rien à cocher, ni Modifier ni Supprimer', async () => {
    const raison = 'Ce rôle porte des droits que vous n\'avez pas.'
    rolesApiMock.getRoles.mockResolvedValue({ data: [{ ...ROLES[0], refus_gestion: raison }, ROLES[2]] })
    rolesApiMock.getPermissionsDisponibles.mockResolvedValue({ data: { permissions: ['crm_voir', 'crm_creer'] } })
    const user = userEvent.setup()
    renderPage({ role: 'responsable' })
    await ouvrir(user, 'Lecteur')
    expect(screen.getByRole('button', { name: 'Modifier' })).toBeInTheDocument()
    await ouvrir(user, 'Commercial')
    expect(screen.getByText(raison)).toBeInTheDocument()
    for (const nom of ['Modifier', 'Supprimer', 'Créer un rôle semblable']) {
      expect(screen.queryByRole('button', { name: nom })).toBeNull()
    }
    await user.click(screen.getByRole('button', { name: /^Clients/ }))
    expect(screen.getAllByText('Créer un client')).toHaveLength(2)
    expect(screen.queryByRole('checkbox')).toBeNull()
  })
})

describe('RolesManagement — qui porte ce rôle (TR-33)', () => {
  it('compte les actifs, les inactifs à part ; le clic montre les noms, chacun mène à sa fiche', async () => {
    rolesApiMock.getRoles.mockResolvedValue({ data: [{
      ...ROLES[0], users_count: 3,
      users: [
        { id: 10, username: 'sam', nom: 'Sam Idrissi', actif: true },
        { id: 11, username: 'lina', nom: 'Lina B.', actif: true },
        { id: 12, username: 'omar', nom: 'Omar K.', actif: false },
      ],
    }] })
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: '2 utilisateurs, 1 inactif' }))
    const fenetre = await screen.findByRole('dialog')
    expect(within(fenetre).getByText('Actifs (2)')).toBeInTheDocument()
    expect(within(fenetre).getByText('Inactifs (1)')).toBeInTheDocument()
    expect(within(fenetre).getByRole('link', { name: 'Omar K.' })).toHaveAttribute('href', '/admin/users?compte=12')
  })
})

describe('RolesManagement — un rôle en clair (lot 5)', () => {
  const droits = ['crm_voir', 'crm_creer', 'crm_modifier', 'crm_export', 'crm_supprimer', 'stock_voir', 'ventes_export']
  const LIVRE = {
    id: 8, nom: 'Vendeur', est_systeme: true, users_count: 1, users: [{ id: 4, username: 'salma', nom: 'Salma', actif: true }],
    permissions: ['crm_voir', 'crm_creer', 'stock_voir', 'records_scope_soi'], entites_visibles: [3], perimetre: null,
  }
  const vides = Array.from({ length: 8 }, (_, i) => ({ id: 20 + i, nom: `Vide ${i}`, est_systeme: true, users_count: 0, users: [], permissions: ['crm_voir'] }))
  const montrer = (options) => {
    rolesApiMock.getRoles.mockResolvedValue({ data: [...vides, LIVRE] })
    rolesApiMock.getPermissionsDisponibles.mockResolvedValue({ data: { permissions: droits } })
    return renderPage(options)
  }

  it('TR-42, TR-44 : un rôle livré dit ce qu’il voit, fait, ne fait jamais, et ne se modifie pas', async () => {
    montrer()
    expect(await screen.findByRole('heading', { name: 'Vendeur' })).toBeInTheDocument()
    const bloc = (titre) => screen.getByRole('heading', { name: titre }).closest('section')
    expect(within(bloc('Voit')).getByText("Ses dossiers, et ceux des personnes qu'il encadre")).toBeInTheDocument()
    expect(within(bloc('Voit')).getByText('Sans rien y changer : Stock')).toBeInTheDocument()
    expect(within(bloc('Fait')).getByText('Créer un client')).toBeInTheDocument()
    expect(within(bloc('Ne fait jamais')).getByText('Modifier un client')).toBeInTheDocument()
    expect(within(bloc('Ne fait jamais')).getByText("Voir les prix d'achat et les marges")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Modifier' })).toBeNull()
  })

  it('TR-43 : chercher « export » trouve tous les droits d’export, avec « 2 sur 5 » par domaine', async () => {
    const user = userEvent.setup()
    montrer()
    expect(await screen.findByRole('button', { name: /^Clients.*2 sur 5$/ })).toBeInTheDocument()
    await user.type(screen.getByLabelText('Chercher un droit'), 'export')
    expect(screen.getByText('Exporter la liste des clients')).toBeInTheDocument()
    expect(screen.getByText('Exporter les devis et les factures')).toBeInTheDocument()
    expect(screen.queryByText('Créer un client', { selector: 'p span' })).toBeNull()
  })

  it('TR-45 : huit rôles sans personne tiennent en une ligne', async () => {
    const user = userEvent.setup()
    montrer()
    const ligne = await screen.findByRole('button', { name: '8 rôles sans personne' })
    expect(screen.queryByText('Vide 0')).toBeNull()
    await user.click(ligne)
    expect(screen.getByText('Vide 7')).toBeInTheDocument()
  })

  it('TR-44, TR-46 : la copie demande un nom, garde la limite d’entités et cite le rôle voisin', async () => {
    const user = userEvent.setup()
    rolesApiMock.createRole.mockResolvedValue({ data: { id: 99 } })
    montrer()
    await user.click(await screen.findByRole('button', { name: 'Créer un rôle semblable' }))
    expect(screen.getByLabelText(/Nom du rôle/)).toHaveValue('')
    expect(screen.getByText(/« Vendeur » donne exactement les mêmes droits/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Clients/ }))
    await user.click(screen.getByRole('checkbox', { name: 'Modifier un client' }))
    expect(screen.getByText(/Presque le même que « Vendeur » : un seul droit de plus \(Modifier un client\)/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Créer le rôle' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Le nom du rôle est obligatoire.')
    await new Promise((r) => { setTimeout(r, 450) })
    await user.type(screen.getByLabelText(/Nom du rôle/), 'Vendeuse')
    await user.click(screen.getByRole('button', { name: 'Créer le rôle' }))
    await waitFor(() => expect(rolesApiMock.createRole).toHaveBeenCalledWith({
      nom: 'Vendeuse', permissions: [...LIVRE.permissions, 'crm_modifier'], entites_visibles: [3],
    }))
  })
})
