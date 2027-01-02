import { reponseContrat } from '../../test/fixtures/contractSamples'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor, within, fireEvent, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mockMatchMedia } from '../../test/matchMedia'

/* WIR112 — Équipes terrain canoniques (DC40) : CRUD depuis Paramètres. */

const EQUIPES = [
  { id: 1, nom: 'Équipe Nord', membres: [10], chef: 10, nb_membres: 1, actif: true },
  { id: 2, nom: 'Équipe Sud', membres: [], chef: null, nb_membres: 0, actif: false },
]
const USERS = [
  { id: 10, username: 'ahmed' },
  { id: 11, username: 'sara' },
]

const {
  getEquipes, saveEquipe, deleteEquipe, deleteEquipeCom, apiGet, apiPatch, saveEquipeCom, rolesMock, getDispatch, attribuerLead,
  getEquipesCom, getAssignableUsers, getReglesAttribution, saveRegleAttribution, saveReglagesDispatch, getCanaux,
  getCockpitEquipe, saveObjectif, deleteObjectif,
} = vi.hoisted(() => ({
  getEquipes: vi.fn(),
  saveEquipe: vi.fn(() => Promise.resolve({ data: {} })),
  deleteEquipe: vi.fn(() => Promise.resolve({ data: {} })),
  deleteEquipeCom: vi.fn(() => Promise.resolve({ data: {} })),
  apiGet: vi.fn(),
  apiPatch: vi.fn(() => Promise.resolve({ data: {} })),
  saveEquipeCom: vi.fn(() => Promise.resolve({ data: {} })),
  getDispatch: vi.fn(),
  attribuerLead: vi.fn(() => Promise.resolve({ data: {} })),
  getEquipesCom: vi.fn(() => Promise.resolve({ data: [{ id: 7, membres: [4, 5] }] })),
  getAssignableUsers: vi.fn(() => Promise.resolve({ data: [{ id: 4, username: 'sara' }, { id: 5, username: 'amine' }] })),
  getReglesAttribution: vi.fn(() => Promise.resolve({ data: [] })),
  saveRegleAttribution: vi.fn(() => Promise.resolve({ data: {} })),
  saveReglagesDispatch: vi.fn(() => Promise.resolve({ data: {} })),
  getCanaux: vi.fn(() => Promise.resolve({ data: [] })),
  getCockpitEquipe: vi.fn(),
  saveObjectif: vi.fn(() => Promise.resolve({ data: {} })),
  deleteObjectif: vi.fn(() => Promise.resolve({ data: {} })),
  rolesMock: {
    getOrganisation: vi.fn(),
    getPostes: vi.fn(),
    getDepartements: vi.fn(),
    getRoles: vi.fn(),
    savePoste: vi.fn(() => Promise.resolve({ data: {} })),
    saveDepartement: vi.fn(() => Promise.resolve({ data: {} })),
    saveEquipeOrg: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))

vi.mock('../../api/axios', () => ({ default: { get: apiGet, patch: apiPatch } }))
vi.mock('../../api/crmApi', () => ({
  default: {
    saveEquipe: saveEquipeCom, deleteEquipe: deleteEquipeCom, getDispatch, attribuerLead, getEquipes: getEquipesCom,
    getAssignableUsers, getReglesAttribution, saveRegleAttribution, saveReglagesDispatch, getCanaux,
    getCockpitEquipe, saveObjectif, deleteObjectif,
    // Le tableau du jour et la permanence de la page Équipe : lus, pas l'objet de ces essais.
    getControleSuivi: () => Promise.reject(new Error('hors sujet')), getPermanences: () => Promise.reject(new Error('hors sujet')),
  },
}))
vi.mock('../../api/rolesApi', () => ({ default: rolesMock }))

vi.mock('../../api/installationsApi', () => ({
  default: {
    getEquipesTerrain: getEquipes,
    saveEquipeTerrain: saveEquipe,
    deleteEquipeTerrain: deleteEquipe,
  },
}))

import EquipeTerrainSection from './EquipeTerrainSection'
import EquipeSection from './EquipeSection'
import ReglesAttributionEditor from './ReglesAttributionEditor'
import EquipesCommercialesSection from './EquipesCommercialesSection'
import { renderAvecAuth } from '../../test/renderAvecAuth'
import AttributionLeadsPage from '../crm/AttributionLeadsPage'
import CockpitEquipePage from '../crm/CockpitEquipePage'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

// CADV105 — l'écran lit l'utilisateur connecté (« Je le prends »).
const rendreAttribution = () => render(
  <Provider store={configureStore({ reducer: { auth: (state = { user: { id: 1 } }) => state } })}>
    <AttributionLeadsPage />
  </Provider>,
)

afterEach(() => { cleanup(); vi.clearAllMocks() })

const rendreListe = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('EquipeTerrainSection (WIR112, TP-34) : la liste seule', () => {
  it('liste les équipes terrain avec chef, membres, état et le lien vers Équipe', async () => {
    getEquipes.mockResolvedValue({ data: EQUIPES })
    rendreListe(<EquipeTerrainSection assignables={USERS} />)
    const nord = await screen.findByTestId('equipe-terrain-1')
    expect(within(nord).getByText('Équipe Nord')).toBeInTheDocument()
    expect(within(nord).getByText("Chef d'équipe : ahmed")).toBeInTheDocument()
    expect(within(nord).getByText('Membres : ahmed')).toBeInTheDocument()
    expect(within(screen.getByTestId('equipe-terrain-2')).getByText('Archivée')).toBeInTheDocument()
    // Distinct des équipes commerciales/projet — titre propre.
    expect(screen.getByText('Équipes terrain')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Modifier dans Équipe' }))
      .toHaveAttribute('href', '/parametres?onglet=equipe')
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  it('lecture en échec : « Chargement impossible » et « Réessayer »', async () => {
    getEquipes.mockRejectedValueOnce({ response: { status: 500 } }).mockResolvedValue({ data: EQUIPES })
    const user = userEvent.setup()
    rendreListe(<EquipeTerrainSection assignables={USERS} />)
    expect(await screen.findByText('Chargement impossible.')).toBeInTheDocument()
    expect(screen.queryByText('Aucune équipe terrain configurée.')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Équipe Nord')).toBeInTheDocument()
  })
})

/* Vue « Organisation » (EquipeSection) : organigramme Direction → départements →
   équipes → personnes. Le payload est l'`exemple` du contrat committé côté
   serveur (apps/roles/contract_samples/organisation.json), jamais une forme
   recopiée à la main (PACT10). */

const CONTRAT = JSON.parse(readFileSync(join(
  // eslint-disable-next-line no-undef -- vitest tourne sous Node : cwd = frontend/
  process.cwd(), '..', 'backend', 'django_core', 'apps', 'roles',
  'contract_samples', 'organisation.json'), 'utf8'))
const ORG = CONTRAT.exemple

const ROLES = [
  { id: 1, nom: 'Directeur', permissions: ['roles_gerer', 'passe_outre_directeur'] },
  { id: 2, nom: 'Commercial responsable' },
  { id: 3, nom: 'Commercial' },
  { id: 4, nom: 'Technicien' },
]
const POSTES = [
  { id: 20, intitule: 'Chargée de clientèle', departement: 2, role: 3, actif: true },
  { id: 21, intitule: 'Technicien terrain', departement: null, role: 4, actif: true },
]
const DEPARTEMENTS = [
  { id: 1, nom: 'Direction', responsable: 1, est_direction: true, ordre: 0, actif: true },
  { id: 2, nom: 'Commercial', responsable: 2, est_direction: false, ordre: 1, actif: true },
]
const USERS_ORG = [
  { id: 1, username: 'reda', is_active: true },
  { id: 2, username: 'meryem', is_active: true },
  { id: 9, username: 'yassine', is_active: true },
]

function Adresse() {
  const { pathname, search } = useLocation()
  return <p>{pathname + search}</p>
}

function monterOrg(props = { canManageSensitive: true }, store = null) {
  rolesMock.getOrganisation.mockResolvedValue({ data: ORG })
  rolesMock.getPostes.mockResolvedValue({ data: POSTES })
  rolesMock.getDepartements.mockResolvedValue({ data: DEPARTEMENTS })
  rolesMock.getRoles.mockResolvedValue({ data: ROLES })
  apiGet.mockResolvedValue({ data: USERS_ORG })
  const ecran = (
    <MemoryRouter initialEntries={['/parametres']}>
      <Routes>
        <Route path="/parametres" element={<EquipeSection {...props} />} />
        <Route path="*" element={<Adresse />} />
      </Routes>
    </MemoryRouter>
  )
  return render(store ? <Provider store={store}>{ecran}</Provider> : ecran)
}

describe('EquipeSection — Organisation', () => {
  beforeEach(() => mockMatchMedia(false))

  // F3 — `/users/` rend aussi les comptes des clients, fournisseurs et partenaires.
  describe('comptes externes (portail)', () => {
    const PORTAIL = { id: 50, username: 'cliente', is_active: true, portee: 'portail_client' }
    const ouvrir = async (bouton) => {
      monterOrg()
      rolesMock.getRoles.mockResolvedValue({ data: [
        ...ROLES, { id: 6, nom: 'Portail client', permissions: ['portail_client_acces'] }] })
      apiGet.mockResolvedValue({ data: [...USERS_ORG, PORTAIL] })
      await userEvent.click(await screen.findByRole('button', { name: bouton }))
      return screen.findByRole('dialog')
    }
    const choix = (champ) => within(champ).getAllByRole('option').map((o) => o.textContent)

    it('ni chef, ni membre d’une nouvelle équipe', async () => {
      const dialogue = await ouvrir('+ Équipe')
      const chefs = choix(within(dialogue).getByLabelText('Chef d\'équipe'))
      expect(chefs).toContain('yassine')
      expect(chefs.join()).not.toContain('cliente')
      expect(within(dialogue).getByLabelText('yassine')).toBeInTheDocument()
      expect(within(dialogue).queryByLabelText(/cliente/)).toBeNull()
    })

    it('ni responsable d’un nouveau département', async () => {
      const dialogue = await ouvrir('+ Département')
      expect(choix(within(dialogue).getByLabelText('Responsable')).join()).not.toContain('cliente')
    })

    it('déjà responsable : reste visible, nommé, pour être retiré', async () => {
      DEPARTEMENTS[1].responsable = PORTAIL.id
      try {
        const dialogue = await ouvrir('Modifier le département Commercial')
        expect(within(dialogue).getByLabelText('Responsable')).toHaveDisplayValue('cliente (compte externe, à retirer)')
      } finally { DEPARTEMENTS[1].responsable = 2 }
    })

    it('le rôle du portail n’est pas proposé à une fonction', async () => {
      monterOrg()
      rolesMock.getRoles.mockResolvedValue({ data: [
        ...ROLES, { id: 6, nom: 'Portail client', permissions: ['portail_client_acces'] }] })
      await userEvent.click(await screen.findByRole('tab', { name: 'Fonctions' }))
      await userEvent.click(screen.getByRole('button', { name: '+ Fonction' }))
      const roles = choix(screen.getByLabelText('Rôle par défaut'))
      expect(roles).toContain('Commercial')
      expect(roles).not.toContain('Portail client')
    })
  })

  it('affiche Direction, départements, équipes et à compléter (arbre)', async () => {
    monterOrg()
    const direction = await screen.findByTestId('org-direction')
    expect(within(direction).getByText('Reda Kasri')).toBeInTheDocument()
    expect(screen.getByTestId('org-arbre')).toBeInTheDocument()

    const dept = screen.getByTestId('org-dept-2')
    expect(within(dept).getByText('Responsable commerciale')).toBeInTheDocument()
    const com = screen.getByTestId('org-equipe-commerciale-7')
    expect(within(com).getByText('Commerciale')).toBeInTheDocument()
    expect(within(com).getByText('Reçoit les nouveaux leads')).toBeInTheDocument()
    expect(within(com).getByText('Sara')).toBeInTheDocument()

    const orph = screen.getByRole('region', { name: 'Équipes sans département' })
    expect(within(orph).getByTestId('org-equipe-terrain-8')).toBeInTheDocument()

    const manque = screen.getByTestId('org-a-completer')
    expect(within(manque).getByText('Yassine')).toBeInTheDocument()
    expect(within(manque).getByText('fonction manquante')).toBeInTheDocument()
  })

  it('TR-32 : compléter une personne mène à sa fiche, rien ne s’écrit d’ici', async () => {
    const user = userEvent.setup()
    monterOrg()
    const manque = await screen.findByTestId('org-a-completer')
    await user.click(within(manque).getByRole('button', { name: /^Compléter/ }))
    expect(await screen.findByText('/admin/users?compte=9')).toBeInTheDocument()
    expect(apiPatch).not.toHaveBeenCalled()
  })

  it.each([
    [['roles_gerer'], true], [['roles_gerer', 'passe_outre_directeur'], false],
  ])('D-CHL5-71 — droits %j : rôle « Directeur » grisé = %s', async (permissions, grise) => {
    const user = userEvent.setup()
    const auth = { role: 'admin', role_nom: 'Compte', permissions }
    monterOrg(undefined, configureStore({ reducer: { auth: (s = auth) => s } }))
    await user.click(await screen.findByRole('tab', { name: 'Fonctions' }))
    await user.click(await screen.findByRole('button', { name: 'Modifier Technicien terrain' }))
    const option = within(await screen.findByLabelText('Rôle par défaut'))
      .getByRole('option', { name: /^Directeur/ })
    expect(option.disabled).toBe(grise)
    expect(option.textContent.includes('donné par un Directeur')).toBe(grise)
  })

  it('édite une équipe commerciale via crmApi.saveEquipe (département, chef, membres)', async () => {
    const user = userEvent.setup()
    // La relecture d'avant écriture sert la même équipe que l'organisation.
    getEquipesCom.mockResolvedValue({ data: [
      { id: 7, nom: 'Casa', departement: 2, responsable: 3, recoit_leads: true, membres: [4, 5] },
    ] })
    monterOrg()
    await user.click(await screen.findByRole('button', { name: "Modifier l'équipe Casa" }))
    expect(screen.getByLabelText("Type d'équipe")).toBeDisabled()
    // Rien de changé : pas de bouton.
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull()
    await user.type(screen.getByLabelText('Nom'), ' 2')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    // Seul le champ changé part (membres non touchés : jamais retirer un membre caché).
    await waitFor(() => expect(saveEquipeCom).toHaveBeenCalledWith(7, { nom: 'Casa 2' }))
  })

  it("crée une équipe terrain via installationsApi et affiche l'erreur serveur", async () => {
    const user = userEvent.setup()
    saveEquipe.mockRejectedValueOnce({ response: { status: 400, data: { membres: ['Membre invalide.'] } } })
    monterOrg()
    await user.click(await screen.findByRole('button', { name: '+ Équipe' }))
    await user.selectOptions(screen.getByLabelText("Type d'équipe"), 'terrain')
    await user.type(screen.getByLabelText('Nom'), 'Sud')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(saveEquipe).toHaveBeenCalledWith(null, {
      nom: 'Sud', departement: null, membres: [], chef: null,
    }))
    // AERR52 — le refus se lit une fois, sous son champ.
    expect(await screen.findByTestId('erreur-membres')).toHaveTextContent('Membre invalide.')
    expect(screen.queryByText('Membres : Membre invalide.')).toBeNull()
  })

  it('crée un département et archive une fonction (onglets)', async () => {
    const user = userEvent.setup()
    monterOrg()
    await user.click(await screen.findByRole('button', { name: '+ Département' }))
    await user.type(screen.getByLabelText('Nom'), 'Marketing')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(rolesMock.saveDepartement).toHaveBeenCalledWith(
      null, expect.objectContaining({ nom: 'Marketing' })))

    await user.click(screen.getByRole('tab', { name: 'Fonctions' }))
    expect(await screen.findByTestId('poste-20')).toBeInTheDocument()
    await user.click(within(screen.getByTestId('poste-20')).getByRole('button', { name: 'Archiver' }))
    await waitFor(() => expect(rolesMock.savePoste).toHaveBeenCalledWith(20, { actif: false }))
  })

  it("lecture seule pour un non-admin : aucune action d'édition", async () => {
    monterOrg({ canManageSensitive: false })
    await screen.findByTestId('org-direction')
    expect(screen.queryByRole('button', { name: /Modifier/ })).toBeNull()
    expect(screen.queryByRole('button', { name: '+ Équipe' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Compléter/ })).toBeNull()
    expect(rolesMock.getRoles).not.toHaveBeenCalled()
  })

  it("sous 768 px : liste imbriquée repliable au lieu de l'arbre", async () => {
    mockMatchMedia(true)
    monterOrg()
    expect(await screen.findByTestId('org-liste')).toBeInTheDocument()
    expect(screen.queryByTestId('org-arbre')).toBeNull()
  })
})

/* TP-34 (D-PP-46) — tout ce qui se faisait dans Leads et Avancé se fait dans
   Équipe : archiver, réactiver, supprimer, et les équipes terrain restent
   modifiables par un responsable du terrain. */
describe('TP-34 — tout se modifie dans Équipe', () => {
  beforeEach(() => mockMatchMedia(false))
  afterEach(() => vi.restoreAllMocks())

  const ouvrirEquipe = async (user, nom) => {
    await user.click(await screen.findByRole('button', { name: `Modifier l'équipe ${nom}` }))
    return screen.findByRole('dialog')
  }

  it('archive une équipe commerciale et une équipe terrain', async () => {
    const user = userEvent.setup()
    monterOrg()
    let dialogue = await ouvrirEquipe(user, 'Casa')
    await user.click(within(dialogue).getByRole('button', { name: "Archiver l'équipe" }))
    await waitFor(() => expect(saveEquipeCom).toHaveBeenCalledWith(7, { actif: false }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    dialogue = await ouvrirEquipe(user, 'Nord')
    await user.click(within(dialogue).getByRole('button', { name: "Archiver l'équipe" }))
    await waitFor(() => expect(saveEquipe).toHaveBeenCalledWith(8, { actif: false }))
  })

  it('supprime après confirmation seulement, et montre le refus du serveur', async () => {
    const user = userEvent.setup()
    const confirmer = vi.spyOn(window, 'confirm').mockReturnValue(false)
    monterOrg()
    let dialogue = await ouvrirEquipe(user, 'Casa')
    await user.click(within(dialogue).getByRole('button', { name: "Supprimer l'équipe" }))
    expect(deleteEquipeCom).not.toHaveBeenCalled()
    confirmer.mockReturnValue(true)
    // Au-delà de la fenêtre anti-double-clic du bouton (VX66).
    await new Promise((r) => { setTimeout(r, 450) })
    await user.click(within(dialogue).getByRole('button', { name: "Supprimer l'équipe" }))
    await waitFor(() => expect(deleteEquipeCom).toHaveBeenCalledWith(7))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    deleteEquipe.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Utilisée par 1 intervention.' } } })
    dialogue = await ouvrirEquipe(user, 'Nord')
    await user.click(within(dialogue).getByRole('button', { name: "Supprimer l'équipe" }))
    expect(await within(dialogue).findByText('Utilisée par 1 intervention.')).toBeInTheDocument()
    expect(deleteEquipe).toHaveBeenCalledWith(8)
  })

  it('renomme une équipe terrain, change son chef et ajoute un membre', async () => {
    const user = userEvent.setup()
    monterOrg()
    const dialogue = await ouvrirEquipe(user, 'Nord')
    await user.clear(within(dialogue).getByLabelText('Nom'))
    await user.type(within(dialogue).getByLabelText('Nom'), 'Nord 2')
    await user.selectOptions(within(dialogue).getByLabelText("Chef d'équipe"), '9')
    await user.click(within(dialogue).getByRole('checkbox', { name: 'meryem' }))
    await user.click(within(dialogue).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(saveEquipe).toHaveBeenCalledWith(8, {
      nom: 'Nord 2', membres: [2], chef: 9,
    }))
  })

  it('décoche « Reçoit les nouveaux leads » d’une équipe commerciale', async () => {
    const user = userEvent.setup()
    monterOrg()
    const dialogue = await ouvrirEquipe(user, 'Casa')
    await user.click(within(dialogue).getByRole('checkbox', { name: 'Reçoit les nouveaux leads' }))
    await user.click(within(dialogue).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(saveEquipeCom).toHaveBeenCalledWith(7, {
      recoit_leads: false,
    }))
  })

  it('liste les équipes archivées : réactiver et modifier', async () => {
    getEquipes.mockResolvedValue({ data: EQUIPES })
    getEquipesCom.mockResolvedValue({ data: [
      { id: 12, nom: 'Rabat', actif: false, responsable: 2, membres: [9], departement: 2, recoit_leads: false },
    ] })
    const user = userEvent.setup()
    monterOrg()
    const zone = await screen.findByRole('region', { name: 'Équipes archivées' })
    expect(within(zone).getByText('Équipe Sud')).toBeInTheDocument()
    await user.click(within(zone).getByRole('button', { name: "Modifier l'équipe Rabat" }))
    await user.type(await screen.findByLabelText('Nom'), ' 2')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(saveEquipeCom).toHaveBeenCalledWith(12, { nom: 'Rabat 2' }))
    await user.click(await screen.findByRole('button', { name: "Réactiver l'équipe Équipe Sud" }))
    await waitFor(() => expect(saveEquipe).toHaveBeenCalledWith(2, { actif: true }))
  })

  it('lecture des archivées en échec : « Chargement impossible » et « Réessayer »', async () => {
    getEquipesCom.mockRejectedValueOnce({ response: { status: 500 } })
    getEquipes.mockResolvedValue({ data: EQUIPES })
    const user = userEvent.setup()
    monterOrg()
    expect(await screen.findByText('Chargement impossible.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Équipe Sud')).toBeInTheDocument()
    expect(screen.queryByText('Chargement impossible.')).toBeNull()
  })

  it('responsable du terrain : les équipes terrain seulement, avec les personnes de la société, sans lire le CRM', async () => {
    getEquipes.mockResolvedValue({ data: [] })
    const auth = { role: 'responsable', role_nom: 'Chef de chantier', permissions: ['installation_gerer'] }
    const user = userEvent.setup()
    monterOrg({ canManageSensitive: false },
      configureStore({ reducer: { auth: (s = auth) => s } }))
    await screen.findByTestId('org-direction')
    expect(screen.getByRole('button', { name: "Modifier l'équipe Nord" })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: "Modifier l'équipe Casa" })).toBeNull()
    expect(screen.queryByRole('button', { name: '+ Département' })).toBeNull()
    await user.click(screen.getByRole('button', { name: '+ Équipe' }))
    const dialogue = await screen.findByRole('dialog')
    expect(within(within(dialogue).getByLabelText("Type d'équipe")).getAllByRole('option')).toHaveLength(1)
    await user.type(within(dialogue).getByLabelText('Nom'), 'Est')
    await user.click(within(dialogue).getByRole('checkbox', { name: 'yassine' }))
    await user.click(within(dialogue).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(saveEquipe).toHaveBeenCalledWith(null, {
      nom: 'Est', departement: null, membres: [9], chef: null,
    }))
    expect(getEquipesCom).not.toHaveBeenCalled()
  })
})

/* Attribution des leads (fondateur 27/10/2026) : écran du responsable. Les
   payloads sont l'`exemple` / `exemple_vide` du contrat committé côté serveur
   (apps/crm/contract_samples/dispatch_leads.json), jamais une forme retapée. */

const DISPATCH = JSON.parse(readFileSync(join(
  // eslint-disable-next-line no-undef -- vitest tourne sous Node : cwd = frontend/
  process.cwd(), '..', 'backend', 'django_core', 'apps', 'crm',
  'contract_samples', 'dispatch_leads.json'), 'utf8'))

describe('AttributionLeadsPage (attribution des leads)', () => {
  it('affiche le lead du contrat et ses membres, le proposé sélectionné', async () => {
    getDispatch.mockResolvedValue({ data: DISPATCH.exemple })
    rendreAttribution()
    expect(await screen.findByText('Karim Tazi')).toBeInTheDocument()
    expect(screen.getByText('1 en attente')).toBeInTheDocument()
    expect(screen.getByText(/Règle : ville Casablanca/)).toBeInTheDocument()
    expect(screen.getByText('au plafond')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Sara/ })).toHaveAttribute('aria-selected', 'true')
  })

  it('Entrée attribue au proposé ; → puis Entrée attribue au suivant', async () => {
    getDispatch.mockResolvedValue({ data: DISPATCH.exemple })
    const user = userEvent.setup()
    rendreAttribution()
    await screen.findByText('Karim Tazi')
    await user.keyboard('{Enter}')
    await waitFor(() => expect(attribuerLead).toHaveBeenCalledWith(1712, 4))
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('option', { name: /Amine/ })).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{Enter}')
    await waitFor(() => expect(attribuerLead).toHaveBeenLastCalledWith(1712, 5))
  })

  it('un clic sur un membre attribue à ce membre', async () => {
    getDispatch.mockResolvedValue({ data: DISPATCH.exemple })
    const user = userEvent.setup()
    rendreAttribution()
    await user.click(await screen.findByRole('option', { name: /Amine/ }))
    await waitFor(() => expect(attribuerLead).toHaveBeenCalledWith(1712, 5))
  })

  it('état vide quand aucun lead n’attend', async () => {
    getDispatch.mockResolvedValue(reponseContrat('crm', 'dispatch_leads', 'exemple_file_vide'))
    rendreAttribution()
    expect(await screen.findByText('Aucun lead en attente')).toBeInTheDocument()
    expect(attribuerLead).not.toHaveBeenCalled()
  })

  it('sans équipe dirigée : le dit au lieu d’une file vide', async () => {
    getDispatch.mockResolvedValue(reponseContrat('crm', 'dispatch_leads', 'exemple_vide'))
    rendreAttribution()
    expect(await screen.findByText(/ne dirigez aucune équipe commerciale/)).toBeInTheDocument()
  })

  it('panneau de réglages visible avec equipes_reglables, absent sinon', async () => {
    getDispatch.mockResolvedValue({ data: DISPATCH.exemple })
    rendreAttribution()
    expect(await screen.findByRole('button', { name: /Réglages de l’attribution/ })).toBeInTheDocument()
    cleanup()
    getDispatch.mockResolvedValue(reponseContrat('crm', 'dispatch_leads', 'exemple_vide'))
    rendreAttribution()
    await screen.findByText(/ne dirigez aucune équipe commerciale/)
    expect(screen.queryByRole('button', { name: /Réglages de l’attribution/ })).toBeNull()
  })

  it('règle à choix multiples : deux types cochés envoyés en tableau', async () => {
    getDispatch.mockResolvedValue({ data: DISPATCH.exemple })
    const user = userEvent.setup()
    rendreAttribution()
    await user.click(await screen.findByRole('button', { name: /Réglages de l’attribution/ }))
    await user.click(await screen.findByRole('button', { name: /Ajouter une règle/ }))
    await user.click(screen.getByRole('checkbox', { name: 'Résidentiel' }))
    await user.click(screen.getByRole('checkbox', { name: 'Commercial' }))
    // Le sélecteur « Commercial par défaut » (13/11/2026) est un autre combobox.
    const membre = screen.getAllByRole('combobox').find((el) => el.id !== 'defaut-attr-7')
    await waitFor(() => expect(within(membre).getByRole('option', { name: 'Sara' })).toBeInTheDocument())
    await user.selectOptions(membre, 'Sara')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(saveRegleAttribution).toHaveBeenCalledWith(null, expect.objectContaining({
      equipe: 7, types_installation: ['residentiel', 'commercial'], sources: [], membre: 4,
    })))
  })

  it('le délai enregistré passe par saveReglagesDispatch', async () => {
    getDispatch.mockResolvedValue({ data: DISPATCH.exemple })
    const user = userEvent.setup()
    rendreAttribution()
    await user.click(await screen.findByRole('button', { name: /Réglages de l’attribution/ }))
    const champ = await screen.findByLabelText(/Délai avant attribution automatique/)
    await user.clear(champ)
    await user.type(champ, '9')
    await user.tab()
    await waitFor(() => expect(saveReglagesDispatch).toHaveBeenCalledWith(7, { delai_minutes: 9 }))
  })

  it('le commercial par défaut choisi passe par saveReglagesDispatch (Aucun = null)', async () => {
    // Fondateur 13/11/2026 — la responsable désigne qui reçoit les leads
    // qu'elle n'attribue pas avant le délai.
    getDispatch.mockResolvedValue({ data: DISPATCH.exemple })
    const user = userEvent.setup()
    rendreAttribution()
    await user.click(await screen.findByRole('button', { name: /Réglages de l’attribution/ }))
    const defaut = await screen.findByLabelText('Commercial par défaut')
    expect(defaut).toHaveValue('4')
    await user.selectOptions(defaut, 'Amine')
    await waitFor(() => expect(saveReglagesDispatch).toHaveBeenCalledWith(7, { commercial_par_defaut: 5 }))
    await user.selectOptions(defaut, '— Aucun (rotation équilibrée) —')
    await waitFor(() => expect(saveReglagesDispatch).toHaveBeenCalledWith(7, { commercial_par_defaut: null }))
  })
})

describe('CockpitEquipePage (cockpit d’équipe)', () => {
  const store = configureStore({ reducer: { auth: (s = { role: 'responsable', permissions: [] }) => s } })
  const monter = () => render(
    <Provider store={store}><MemoryRouter><CockpitEquipePage /></MemoryRouter></Provider>,
  )
  // Les lignes des trois tableaux de la période (le tableau du jour a les siennes).
  const rangees = () => ['Objectifs', 'Discipline de suivi', 'Pipeline']
    .flatMap((nom) => within(screen.getByRole('region', { name: nom })).getAllByRole('row'))

  it('affiche les membres avec réalisé / cible et pourcentage', async () => {
    getCockpitEquipe.mockResolvedValue(reponseContrat('crm', 'cockpit_equipe', 'exemple'))
    monter()
    expect(await screen.findByText('Octobre 2026')).toBeInTheDocument()
    const ligne = rangees().find((r) => within(r).queryByText('Sara'))
    expect(within(ligne).getByText('36')).toBeInTheDocument()
    expect(within(ligne).getByText(/\/ 40/)).toBeInTheDocument()
    expect(within(ligne).getByText('90 %')).toBeInTheDocument()
    expect(screen.getByTestId('cockpit-total-objectifs')).toBeInTheDocument()
  })

  it('responsable badgé et leads en attente par membre affichés', async () => {
    getCockpitEquipe.mockResolvedValue(reponseContrat('crm', 'cockpit_equipe', 'exemple'))
    monter()
    await screen.findByText('Octobre 2026')
    const lignes = rangees()
    // Badge « Responsable » sur la ligne du responsable (une fois par tableau), jamais sur un membre.
    const meryem = lignes.filter((r) => within(r).queryByText('Meryem'))
    expect(meryem).toHaveLength(3)
    meryem.forEach((r) => expect(within(r).getByText('Responsable')).toBeInTheDocument())
    lignes.filter((r) => within(r).queryByText('Sara'))
      .forEach((r) => expect(within(r).queryByText('Responsable')).toBeNull())
    // Suivi de Sara : sa colonne « En attente d’attribution » montre son chiffre, pas « — ».
    const suiviSara = lignes.filter((r) => within(r).queryByText('Sara'))[1]
    const cellules = within(suiviSara).getAllByRole('cell')
    expect(cellules[cellules.length - 1]).toHaveTextContent('1')
  })

  it('exemple vide : message sans équipe', async () => {
    getCockpitEquipe.mockResolvedValue(reponseContrat('crm', 'cockpit_equipe', 'exemple_vide'))
    monter()
    expect(await screen.findByText('Vous ne dirigez aucune équipe commerciale.')).toBeInTheDocument()
  })

  it('cellule sans objectif : création par saveObjectif(null, …)', async () => {
    getCockpitEquipe.mockResolvedValue(reponseContrat('crm', 'cockpit_equipe', 'exemple'))
    const user = userEvent.setup()
    monter()
    await screen.findByText('Octobre 2026')
    const ligne = rangees().find((r) => within(r).queryByText('Sara'))
    await user.click(within(ligne).getByRole('button', { name: /Fixer un objectif/ }))
    await user.type(await screen.findByLabelText('Cible'), '30')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(saveObjectif).toHaveBeenCalledWith(null, {
      owner: 4, metric: 'nb_contacts', period_type: 'month', period_year: 2026, period_month: 10, cible: '30.00',
    }))
  })

  it('cellule avec objectif : modification par saveObjectif(id, { cible })', async () => {
    getCockpitEquipe.mockResolvedValue(reponseContrat('crm', 'cockpit_equipe', 'exemple'))
    const user = userEvent.setup()
    monter()
    await screen.findByText('Octobre 2026')
    const ligne = rangees().find((r) => within(r).queryByText('Sara'))
    await user.click(within(ligne).getByText(/\/ 40/))
    const champ = await screen.findByLabelText('Cible')
    await user.clear(champ)
    await user.type(champ, '50')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(saveObjectif).toHaveBeenCalledWith(31, { cible: '50.00' }))
  })
})

// TP-42 — équipes en lecture seule selon le droit que le serveur exige.
const EQUIPE_COM = {
  id: 7, nom: 'Casa', membres: [4, 5], responsable: 3, confirmation_responsable: true, actif: true,
}

describe('TP-42 équipes commerciales et terrain en lecture seule', () => {
  const lecteur = { role: 'responsable', role_nom: 'Lecteur', permissions: ['parametres_voir', 'crm_voir'] }

  it('terrain : Équipe n’offre aucun geste à un lecteur', async () => {
    const auth = { ...lecteur, permissions: ['parametres_voir', 'parametres_modifier'] }
    monterOrg({ canManageSensitive: false }, configureStore({ reducer: { auth: (s = auth) => s } }))
    await screen.findByTestId('org-direction')
    expect(screen.queryByRole('button', { name: /Modifier|Archiver|Réactiver|Supprimer/ })).toBeNull()
    expect(screen.queryByRole('button', { name: '+ Équipe' })).toBeNull()
  })

  const monterCom = async (auth, reglables = []) => {
    getEquipesCom.mockResolvedValue({ data: [EQUIPE_COM] })
    getDispatch.mockResolvedValue({ data: { equipes_reglables: reglables } })
    renderAvecAuth(<EquipesCommercialesSection
      assignables={[{ id: 4, username: 'sara' }, { id: 5, username: 'amine' }]} />, auth)
    await screen.findByText('Casa')
  }

  it('responsable avec les paramètres : les règles sont en lecture seule', async () => {
    await monterCom({ role: 'responsable', role_nom: 'Chef', permissions: ['crm_modifier', 'parametres_modifier'], user: { id: 9 } })
    expect(screen.getByTestId('section-lecture-seule')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ajouter une règle|Supprimer|Archiver/ })).toBeNull()
    expect(screen.getByRole('combobox', { name: 'Commercial par défaut' })).toBeDisabled()
  })

  it('responsable de l’équipe : il garde le réglage des règles, pas l’équipe', async () => {
    await monterCom({ role: 'responsable', role_nom: 'Chef', permissions: ['crm_modifier'], user: { id: 3 } })
    expect(screen.queryByDisplayValue('Casa')).toBeNull()
    expect(await screen.findByRole('button', { name: /Ajouter une règle/ })).toBeEnabled()
    expect(screen.getByRole('combobox', { name: 'Commercial par défaut' })).toBeEnabled()
  })

  it('administrateur : la liste, le lien et les règles', async () => {
    await monterCom({ role: 'admin', role_nom: null, permissions: [], user: { id: 1 } })
    expect(screen.queryByDisplayValue('Casa')).toBeNull()
    expect(screen.getByRole('link', { name: 'Modifier dans Équipe' })).toBeInTheDocument()
    expect(screen.getByText('Membres : sara, amine')).toBeInTheDocument()
    expect(screen.queryByTestId('section-lecture-seule')).toBeNull()
    expect(screen.getByRole('button', { name: /Ajouter une règle/ })).toBeEnabled()
    expect(getDispatch).not.toHaveBeenCalled()
  })
})

// TP-39 — « Enregistrer » d'une règle répond à côté du bouton.
describe('TP-39 règle d’attribution : retour près du bouton', () => {
  const REGLE = { id: 1, villes: 'Rabat', membre: 4, actif: true, ordre: 0 }

  const monter = async () => {
    getReglesAttribution.mockResolvedValue({ data: [REGLE] })
    render(<ReglesAttributionEditor
      equipe={{ id: 7, nom: 'Casa', confirmation_responsable: true, membres: [4, 5] }}
      assignables={[{ id: 4, username: 'nadia' }]} onSaveReglages={vi.fn()} />)
    return (await screen.findAllByTestId('regle-attribution'))[0]
  }
  const enregistrer = (ligne) => fireEvent.click(within(ligne).getByRole('button', { name: 'Enregistrer' }))

  it('réussite : « Enregistré » dans la ligne, effacé à la modification suivante', async () => {
    const ligne = await monter()
    // Rien de changé : pas de bouton.
    expect(within(ligne).queryByRole('button', { name: 'Enregistrer' })).toBeNull()
    fireEvent.change(within(ligne).getByDisplayValue('Rabat'), { target: { value: 'Fès' } })
    enregistrer(ligne)
    expect(await within(ligne).findByRole('status')).toHaveTextContent('Enregistré')
    fireEvent.change(within(ligne).getByDisplayValue('Fès'), { target: { value: 'Salé' } })
    expect(within(ligne).queryByRole('status')).toBeNull()
  })

  it('échec : la phrase est près du bouton et la saisie reste', async () => {
    saveRegleAttribution.mockRejectedValueOnce({ response: { status: 500 } })
    const ligne = await monter()
    fireEvent.change(within(ligne).getByDisplayValue('Rabat'), { target: { value: 'Salé' } })
    enregistrer(ligne)
    expect(await within(ligne).findByRole('alert')).toHaveTextContent('Non enregistré, votre saisie est gardée.')
    expect(within(ligne).getByDisplayValue('Salé')).toBeInTheDocument()
  })

  it('nouvelle règle : « Enregistré » reste après le rechargement', async () => {
    saveRegleAttribution.mockResolvedValueOnce({ data: { id: 2 } })
    getReglesAttribution.mockResolvedValueOnce({ data: [] })
      .mockResolvedValue({ data: [{ ...REGLE, id: 2 }] })
    render(<ReglesAttributionEditor
      equipe={{ id: 7, nom: 'Casa', confirmation_responsable: true, membres: [4, 5] }}
      assignables={[{ id: 4, username: 'nadia' }]} onSaveReglages={vi.fn()} />)
    // La première lecture (liste vide) doit être rendue avant d'ajouter.
    await act(async () => {})
    fireEvent.click(screen.getByRole('button', { name: /Ajouter une règle/ }))
    const neuve = screen.getByTestId('regle-attribution')
    fireEvent.change(within(neuve).getByRole('combobox'), { target: { value: '4' } })
    enregistrer(neuve)
    expect(await screen.findByRole('status')).toHaveTextContent('Enregistré')
    expect(screen.getByDisplayValue('Rabat')).toBeInTheDocument()
  })
})

describe('Organisation à 320 px', () => {
  it('les trois onglets passent à la ligne au lieu de sortir de l’écran', async () => {
    mockMatchMedia(false)
    monterOrg()
    expect(await screen.findByRole('tablist', { name: 'Organisation' })).toHaveClass('flex-wrap')
  })
})
