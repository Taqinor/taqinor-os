import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

const { apiMock, rolesApiMock } = vi.hoisted(() => ({
  apiMock: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  rolesApiMock: {
    getRoles: vi.fn(),
    getPermissionsDisponibles: vi.fn(() => Promise.resolve({ data: { permissions: [] } })),
    deleteRole: vi.fn(),
    createRole: vi.fn(),
    patchRole: vi.fn(),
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

import { comparerRoles } from './comparerDroits'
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

describe('RolesManagement — supprimer un rôle porté (TR-51, VX234)', () => {
  const ouvrirSuppression = async () => {
    rolesApiMock.getRoles.mockResolvedValue({ data: ROLES })
    const user = userEvent.setup()
    renderPage()
    await ouvrir(user, 'Commercial')
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    const boite = await screen.findByRole('dialog', { name: 'Supprimer le rôle « Commercial »' })
    const choisir = async (nom) => {
      await user.click(within(boite).getByRole('combobox'))
      await user.click(await screen.findByRole('option', { name: nom }))
    }
    return { user, boite, choisir }
  }
  const confirmer = 'Donner ce rôle et supprimer'

  it('nomme les personnes et range les rôles du moins large au plus large', async () => {
    const { user, boite, choisir } = await ouvrirSuppression()
    expect(within(boite).getByText(/^sam porte ce rôle/)).toBeInTheDocument()
    expect(within(boite).getByRole('button', { name: confirmer })).toBeDisabled()
    await user.click(within(boite).getByRole('combobox'))
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual(['Lecteur', 'Administrateur (plus large)'])
    await user.keyboard('{Escape}')
    await choisir(/Administrateur/)
    expect(within(boite).getByText('Gagne 3 droits')).toBeInTheDocument()
    expect(rolesApiMock.deleteRole).not.toHaveBeenCalled()
  })

  it('le rôle reste tant que quelqu’un n’a pas changé ; la reprise finit le travail', async () => {
    apiMock.patch.mockRejectedValueOnce({ response: { status: 403, data: { detail: 'Refus du serveur.' } } })
      .mockResolvedValue({ data: {} })
    rolesApiMock.deleteRole.mockResolvedValue({})
    const { user, boite, choisir } = await ouvrirSuppression()
    await choisir('Lecteur')
    await user.click(within(boite).getByRole('button', { name: confirmer }))
    expect(await within(boite).findByRole('alert')).toHaveTextContent(/N'ont pas changé de rôle : sam\. Refus du serveur\./)
    expect(rolesApiMock.deleteRole).not.toHaveBeenCalled()
    await new Promise((r) => { setTimeout(r, 450) })
    await user.click(within(boite).getByRole('button', { name: confirmer }))
    await waitFor(() => expect(rolesApiMock.deleteRole).toHaveBeenCalledWith(1))
    expect(apiMock.patch.mock.calls.map(([url, corps]) => [url, corps])).toEqual([['/users/10/', { role: 3 }], ['/users/10/', { role: 3 }]])
  })
})

describe('RolesManagement — comparer et prévenir (lot 6)', () => {
  const montrer = async () => {
    rolesApiMock.getRoles.mockResolvedValue({ data: ROLES })
    rolesApiMock.getPermissionsDisponibles.mockResolvedValue({ data: {
      permissions: ['crm_voir', 'crm_creer', 'crm_supprimer', 'ventes_voir', 'ventes_creer', 'prix_vente_voir'],
      demandes: { ventes_creer: ['ventes_voir', 'prix_vente_voir'] },
    } })
    const user = userEvent.setup()
    renderPage()
    await ouvrir(user, 'Commercial')
    return user
  }

  it('TR-48 : deux rôles ne montrent que leurs différences', async () => {
    const user = await montrer()
    await user.click(screen.getByRole('button', { name: 'Comparer à un autre rôle' }))
    expect(screen.queryByRole('table')).toBeNull()
    await user.click(screen.getByLabelText('Avec'))
    await user.click(await screen.findByRole('option', { name: 'Administrateur' }))
    const lignes = within(screen.getByRole('table')).getAllByRole('rowheader').map((c) => c.textContent)
    expect(lignes).toEqual(['Clients', 'Stock', 'Personnes et rôles'])
    const gain = screen.getByText('En plus : Supprimer un client')
    expect(within(gain.closest('td')).getByText('+ 1')).toBeInTheDocument()
    // Le plus large des deux se dit, quel que soit son côté.
    const voit = (...permissions) => ({ permissions })
    expect(comparerRoles(voit('crm_voir'), voit('crm_voir', 'records_scope_soi')).plusLarge).toBe(0)
    expect(comparerRoles(voit('crm_voir', 'records_scope_soi'), voit('crm_voir', 'records_scope_equipe')).plusLarge).toBe(1)
    expect(screen.getByText('2 droits sont identiques et cachés ici.')).toBeInTheDocument()
    expect(screen.getByText(/^Aucun des deux ne peut : voir les prix de vente, .*encaisser un paiement/)).toBeInTheDocument()
    // La case décochée montre aussi ce qui est pareil, et ne répète plus « cachés ici ».
    await user.click(screen.getByRole('checkbox', { name: 'Seulement les différences' }))
    expect(within(screen.getByRole('table')).getByRole('rowheader', { name: 'Dossiers visibles' })).toBeInTheDocument()
    expect(screen.queryByText('plus large')).toBeNull()
    expect(screen.queryByText(/cachés ici/)).toBeNull()
    // Le second rôle se donne d'ici à qui porte le premier, l'écart sous les yeux ; un refus reste à l'écran.
    const donner = within(screen.getByRole('region', { name: 'Donner ce rôle' }))
    expect(donner.getByText('Gagne 3 droits')).toBeInTheDocument()
    apiMock.patch.mockRejectedValueOnce({ response: { status: 403, data: { detail: 'Refus du serveur.' } } }).mockResolvedValueOnce({ data: {} })
    await user.click(donner.getByRole('button', { name: 'Donner ce rôle à sam' }))
    expect(await donner.findByRole('alert')).toHaveTextContent('Refus du serveur.')
    await new Promise((r) => { setTimeout(r, 450) })
    await user.click(donner.getByRole('button', { name: 'Donner ce rôle à sam' }))
    expect(await screen.findByRole('heading', { name: 'Administrateur' })).toBeInTheDocument()
    expect(apiMock.patch).toHaveBeenLastCalledWith('/users/10/', { role: 2 }, { suppressErrorToast: true })
  })

  it('TR-50, TR-52 : un droit qui en demande un autre le dit ; enregistrer nomme d’abord les personnes', async () => {
    rolesApiMock.patchRole.mockResolvedValue({ data: { id: 1 } })
    const user = await montrer()
    await user.click(screen.getByRole('button', { name: 'Modifier' }))
    expect(screen.getByText('1 personne : sam')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Devis et factures/ }))
    await user.click(screen.getByRole('checkbox', { name: /^Créer un devis/ }))
    expect(screen.getByText(/« Créer un devis[^»]*» demande aussi : .* et Voir les prix de vente\./)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ajouter ces droits' }))
    expect(screen.queryByText(/demande aussi/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    const boite = await screen.findByRole('dialog', { name: 'Ce changement touche 1 personne' })
    expect(within(boite).getByText('sam')).toBeInTheDocument()
    expect(within(boite).getByText('Gagne 3 droits')).toBeInTheDocument()
    expect(rolesApiMock.patchRole).not.toHaveBeenCalled()
    await user.click(within(boite).getByRole('button', { name: 'Enregistrer pour 1 personne' }))
    await waitFor(() => expect(rolesApiMock.patchRole).toHaveBeenCalledWith(1, {
      nom: 'Commercial', permissions: ['crm_voir', 'crm_creer', 'ventes_creer', 'ventes_voir', 'prix_vente_voir'],
    }))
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

describe('RolesManagement — le rôle « Directeur » et ses copies', () => {
  it('un Administrateur les lit avec la raison, sans pouvoir y toucher', async () => {
    const raison = 'Ce rôle porte les pouvoirs du Directeur : seul un Directeur le modifie ou le supprime. Vous pouvez le lire.'
    rolesApiMock.getRoles.mockResolvedValue({ data: [
      { ...ROLES[0], nom: 'Co-gérant', permissions: ['crm_voir', 'passe_outre_directeur'], refus_gestion: raison }, ROLES[2]] })
    const user = userEvent.setup()
    renderPage({ role: 'admin' })
    await ouvrir(user, 'Co-gérant')
    expect(screen.getByText(raison)).toBeInTheDocument()
    for (const nom of ['Modifier', 'Supprimer']) expect(screen.queryByRole('button', { name: nom })).toBeNull()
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
    await user.click(await screen.findByRole('button', { name: '3 personnes, dont 1 inactive' }))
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
    expect(within(bloc('Voit')).getByText('Ses dossiers, et ceux des personnes encadrées')).toBeInTheDocument()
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

  it('à 390 px, de longs noms ne poussent pas la liste hors de l’écran', async () => {
    montrer()
    // Mesuré dans le navigateur : 1004 px de large sans cette borne, 367 avec.
    const liste = await screen.findByRole('navigation', { name: 'Rôles' })
    expect(liste.closest('.grid')).toHaveClass('grid-cols-[minmax(0,1fr)]')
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
    // Ce que le rôle permet se relit en mots à chaque case.
    const permet = within(screen.getByRole('region', { name: 'Ce que ce rôle permet' }))
    expect(within(permet.getByRole('heading', { name: 'Fait' }).closest('section')).getByText('Créer et modifier un client')).toBeInTheDocument()
    expect(screen.getByText(/Presque le même que « Vendeur » : un seul droit de plus \(Modifier un client\)/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Créer le rôle' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Le nom du rôle est obligatoire.')
    expect(screen.getByLabelText(/Nom du rôle/)).toHaveFocus()
    await new Promise((r) => { setTimeout(r, 450) })
    await user.type(screen.getByLabelText(/Nom du rôle/), 'Vendeuse')
    await user.click(screen.getByRole('button', { name: 'Créer le rôle' }))
    await waitFor(() => expect(rolesApiMock.createRole).toHaveBeenCalledWith({
      nom: 'Vendeuse', permissions: [...LIVRE.permissions, 'crm_modifier'], entites_visibles: [3],
    }))
  })

  it('un rôle nomme chaque donnée sensible et chaque export qu’il porte', async () => {
    const { roleEnClair } = await import('./lectureRole')
    const plein = roleEnClair({ permissions: ['prix_achat_voir', 'marge_voir', 'cpq_marge_voir', 'ao_rentabilite_voir',
      'cout_non_qualite_voir', 'salaires_voir', 'paie_voir', 'journal_activite_voir', 'client_pii_voir', 'ged_gouvernance',
      'crm_export', 'stock_export'] })
    for (const mot of ['Les prix d\'achat et les marges', 'L\'indicateur de marge', 'La marge des offres',
      'Le coût et le bénéfice des appels d\'offres', 'Le coût des défauts de qualité', 'Les salaires', 'Les bulletins de paie',
      'Le journal d\'activité de chacun', 'Les coordonnées des clients']) expect(plein.voit).toContain(mot)
    expect(plein.fait).toEqual(expect.arrayContaining(['Modifier les salaires', 'Emporter en fichier : clients et stock']))
    expect(roleEnClair({ permissions: ['crm_voir'] }).jamais).toEqual(expect.arrayContaining(
      ['Voir les prix d\'achat et les marges', 'Voir et modifier les salaires', 'Emporter des données en fichier']))
  })

  it('« Lecture seule » laisse décoché ce qui est sensible ; coché exprès, le résumé le nomme', async () => {
    const SENSIBLES = ['prix_achat_voir', 'marge_voir', 'cpq_marge_voir', 'ao_rentabilite_voir',
      'cout_non_qualite_voir', 'salaires_voir', 'paie_voir', 'journal_activite_voir']
    const user = userEvent.setup()
    rolesApiMock.getRoles.mockResolvedValue({ data: [LIVRE] })
    rolesApiMock.createRole.mockResolvedValue({ data: {} })
    rolesApiMock.getPermissionsDisponibles.mockResolvedValue({ data: {
      permissions: ['crm_voir', 'crm_creer', 'crm_export', 'taches_voir', 'prix_vente_voir', 'client_pii_voir', ...SENSIBLES] } })
    renderPage()
    await user.click(await screen.findByRole('button', { name: /Nouveau rôle/ }))
    await user.click(screen.getByRole('button', { name: 'Lecture seule' }))
    const bloc = (titre) => within(within(screen.getByRole('region', { name: 'Ce que ce rôle permet' }))
      .getByRole('heading', { name: titre }).closest('section'))
    expect(bloc('Voit').getByText('Les prix de vente')).toBeInTheDocument()
    expect(bloc('Voit').getByText('Les coordonnées des clients')).toBeInTheDocument()
    expect(bloc('Voit').queryByText("Les prix d'achat et les marges")).toBeNull()
    expect(bloc('Ne fait jamais').getByText('Voir et modifier les salaires')).toBeInTheDocument()
    expect(bloc('Ne fait jamais').getByText('Emporter des données en fichier')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/Nom du rôle/), 'Lecteur')
    await user.click(screen.getByRole('button', { name: 'Créer le rôle' }))
    await waitFor(() => expect(rolesApiMock.createRole).toHaveBeenCalled())
    expect([...rolesApiMock.createRole.mock.calls[0][0].permissions].sort()).toEqual(['client_pii_voir', 'crm_voir', 'prix_vente_voir'])
  })

  it('un nom refusé se lit sous son champ, ici comme au retour du serveur', async () => {
    const user = userEvent.setup()
    rolesApiMock.createRole.mockRejectedValue({ response: { status: 400, data: { nom: ['Ce nom est réservé.'] } } })
    montrer()
    await user.click(await screen.findByRole('button', { name: 'Créer un rôle semblable' }))
    const champ = screen.getByLabelText(/Nom du rôle/)
    await user.type(champ, 'vendeur')
    await user.click(screen.getByRole('button', { name: 'Créer le rôle' }))
    expect(champ).toHaveAccessibleDescription('Un rôle portant ce nom existe déjà.')
    expect(champ).toBeInvalid()
    await new Promise((r) => { setTimeout(r, 450) })
    await user.type(champ, 'x')
    expect(screen.queryByRole('alert')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Créer le rôle' }))
    await waitFor(() => expect(champ).toHaveAccessibleDescription('Ce nom est réservé.'))
    expect(champ).toHaveFocus()
  })
})
