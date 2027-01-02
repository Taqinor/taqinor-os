import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, within, cleanup, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/* J145 — Admin Utilisateurs migré sur le DataTable unifié (cellule avatar,
   pastilles de rôle StatusPill, actions groupées) + édition cohérente en
   ResponsiveDialog (Sheet sur mobile). Ce test verrouille :
   • le rendu DataTable (lignes <tr> + en-têtes connus) ;
   • les contrats e2e (heading, bouton « + Nouvel utilisateur », ligne <tr>
     par utilisateur, action « Modifier », fenêtre « Employé — … » avec
     aucun champ de mot de passe (TR-27)) ;
   • le flux CRUD/permissions inchangé (création POST /users/, suppression via
     confirmation maison, garde « dernier admin »). */

// ── Mocks réseau : l'API axios + l'API rôles (aucun appel réel) ──
// `vi.hoisted` : les définitions sont remontées avec les `vi.mock`, donc les
// fabriques peuvent y accéder sans erreur d'initialisation.
const { apiMock, rolesApiMock, compteMock } = vi.hoisted(() => ({
  apiMock: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  rolesApiMock: { getRoles: vi.fn(), getPostes: vi.fn() },
  compteMock: { actuel: {} },
}))
vi.mock('../../api/axios', () => ({ default: apiMock }))
vi.mock('../../api/rolesApi', () => ({ default: rolesApiMock }))
const { navigateMock } = vi.hoisted(() => ({ navigateMock: vi.fn() }))
vi.mock('react-router-dom', async (importer) => ({ ...(await importer()), useNavigate: () => navigateMock }))

// useSelector → username courant (sert à masquer la suppression de soi-même).
vi.mock('react-redux', () => ({
  useSelector: (sel) => sel({ auth: { user: { username: 'demo_admin' }, ...compteMock.actuel } }),
}))

// jsdom n'implémente ni ResizeObserver (utilisé par Radix Dialog/Sheet) ni
// scrollIntoView : on pose des stubs minimaux pour que la modale se monte.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
if (typeof window.HTMLElement !== 'undefined' && !window.HTMLElement.prototype.scrollIntoView) {
  window.HTMLElement.prototype.scrollIntoView = () => {}
}

// matchMedia déterministe (ResponsiveDialog s'appuie dessus). Bureau par défaut.

import { MemoryRouter } from 'react-router-dom'
import UsersManagement from './UsersManagement'
import { phraseDuRole } from './droitsParDomaine'
import { trierDesactivation } from './roleReserveDirecteur'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import { ThemeProvider } from '../../design/ThemeProvider'
import { confirmerSuppression } from './confirmation.testHelpers.js'
import { toast } from '../../ui/confirm'
import { errorMessageFrom } from '../../lib/toast'
import { mockMatchMedia } from '../../test/matchMedia'
import { derniereConnexion } from './etatCompte'
import registre from '../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_registre.json'
import referents from '../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_referents.json'

const ROLES = [
  { id: 1, nom: 'Administrateur', est_systeme: true, permissions: ['roles_gerer'] },
  { id: 2, nom: 'Utilisateur', est_systeme: true, permissions: [] },
]

const USERS = [
  {
    id: 10, username: 'demo_admin', email: 'admin@taqinor.ma', poste: 'Directeur',
    role: 1, role_nom: 'Administrateur', is_active: true, is_superuser: true,
    is_protected: true, permissions: ['roles_gerer'], avatar_url: null,
  },
  {
    id: 11, username: 'sami', email: 'sami@taqinor.ma', poste: 'Commercial',
    role: 2, role_nom: 'Utilisateur', is_active: true, is_superuser: false,
    is_protected: false, permissions: [], avatar_url: null,
  },
]

function renderPage(url = '/admin/users') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ThemeProvider>
        <ConfirmProvider>
          <UsersManagement />
        </ConfirmProvider>
      </ThemeProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  mockMatchMedia(false)
  apiMock.get.mockReset().mockResolvedValue({ data: USERS })
  apiMock.post.mockReset().mockResolvedValue({ data: { compte: { id: 41, username: 'nouveau' }, courriel_parti: true } })
  apiMock.patch.mockReset().mockResolvedValue({ data: {} })
  apiMock.delete.mockReset().mockResolvedValue({ data: {} })
  rolesApiMock.getRoles.mockReset().mockResolvedValue({ data: ROLES })
  rolesApiMock.getPostes.mockReset().mockResolvedValue({ data: [] })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('UsersManagement — DataTable (J145)', () => {
  it('affiche le titre et le bouton de création (contrats e2e)', async () => {
    renderPage()
    expect(
      screen.getByRole('heading', { name: 'Gestion des utilisateurs' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: '+ Nouvel utilisateur' }),
    ).toBeInTheDocument()
  })

  it('charge utilisateurs + rôles et rend le DataTable unifié (lignes <tr> + grille)', async () => {
    const { container } = renderPage()
    await waitFor(() => expect(apiMock.get).toHaveBeenCalledWith('/users/', expect.anything()))
    expect(rolesApiMock.getRoles).toHaveBeenCalled()

    // Marqueurs DATATABLE (migration J145) : conteneur + grille ARIA + recherche.
    await screen.findAllByText('sami')
    expect(container.querySelector('[data-dt-table]')).toBeTruthy()
    expect(container.querySelector('table[role="grid"]')).toBeTruthy()
    expect(screen.getByLabelText('Recherche globale')).toBeInTheDocument()

    // Le DataTable rend bien des lignes <tr> (contrat e2e) — une par utilisateur.
    const rows = container.querySelectorAll('table tbody tr')
    expect(rows.length).toBeGreaterThanOrEqual(USERS.length)
    expect(screen.getAllByText('demo_admin').length).toBeGreaterThanOrEqual(1)
  })

  it('rend la pastille de rôle (StatusPill) et la cellule avatar', async () => {
    const { container } = renderPage()
    await screen.findAllByText('sami')
    // Pastilles de rôle visibles.
    expect(screen.getAllByText('Utilisateur').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Administrateur').length).toBeGreaterThanOrEqual(1)
    // StatusPill : pastille avec point coloré (span aria-hidden rond) — preuve
    // qu'on utilise le primitif de statut unifié, pas un Badge nu.
    expect(container.querySelector('span[aria-hidden="true"].rounded-full')).toBeTruthy()
    // Cellule avatar : un <img> (photo) ou les initiales colorées par défaut.
    // L'Avatar par défaut rend les initiales (title = username).
    expect(container.querySelector('[title="sami"]')).toBeTruthy()
  })

  it('crée un utilisateur via le formulaire (POST /users/inviter/, sans mot de passe)', async () => {
    renderPage()
    await screen.findAllByText('sami')

    fireEvent.click(screen.getByRole('button', { name: '+ Nouvel utilisateur' }))

    // Le formulaire de création : champ sans type (username), email,
    // et le bouton « Créer » exact (contrats e2e).
    const createBtn = screen.getByRole('button', { name: 'Créer' })
    const form = createBtn.closest('form')
    expect(form).toBeTruthy()
    const username = form.querySelector('input:not([type])')
    const email = form.querySelector('input[type="email"]')
    expect(username).toBeTruthy()
    expect(email).toBeTruthy()
    expect(form.querySelector('input[type="password"]')).toBeNull()

    fireEvent.change(username, { target: { value: 'nouveau' } })
    fireEvent.change(email, { target: { value: 'nouveau@taqinor.ma' } })
    fireEvent.click(createBtn)

    await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith('/users/inviter/', expect.objectContaining({
      username: 'nouveau',
      email: 'nouveau@taqinor.ma',
    })))
  })

  it('téléphone : saisi à la création, refus du serveur dit sous le champ', async () => {
    const refus = new Error('400')
    refus.response = { status: 400, data: { phone_number: ['Numéro de téléphone invalide.'] } }
    apiMock.post.mockRejectedValueOnce(refus)
    renderPage()
    await screen.findAllByText('sami')
    fireEvent.click(screen.getByRole('button', { name: '+ Nouvel utilisateur' }))
    const createBtn = screen.getByRole('button', { name: 'Créer' })
    const form = createBtn.closest('form')
    fireEvent.change(form.querySelector('input:not([type])'), { target: { value: 'nouveau' } })
    fireEvent.change(within(form).getByLabelText('Téléphone'), { target: { value: '06 12' } })
    fireEvent.click(createBtn)

    const message = await screen.findByText('Numéro de téléphone invalide.')
    expect(message.closest('#new-phone-error')).toBeTruthy()
    expect(apiMock.post).toHaveBeenCalledWith('/users/inviter/', expect.objectContaining({ phone_number: '06 12' }))
  })

  it('téléphone : l\'édition reprend le numéro du compte et l\'envoie', async () => {
    apiMock.get.mockResolvedValue({ data: [USERS[0], { ...USERS[1], phone_number: '0612000001' }] })
    renderPage()
    await screen.findAllByText('sami')
    const editButtons = screen.getAllByRole('button', { name: 'Modifier' })
    fireEvent.click(editButtons[editButtons.length - 1])
    const champ = await screen.findByLabelText('Téléphone')
    expect(champ).toHaveValue('0612000001')
    fireEvent.change(champ, { target: { value: '0612000002' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(apiMock.patch).toHaveBeenCalledWith(
      '/users/11/', expect.objectContaining({ phone_number: '0612000002' })))
  })

  it('AERR54 — identifiant refusé : message sous le champ, jamais Request failed', async () => {
    const refus = new Error('Request failed with status code 400')
    refus.response = { status: 400, data: { username: ['Ce nom d\'utilisateur est déjà pris.'] } }
    apiMock.post.mockRejectedValueOnce(refus)
    renderPage()
    await screen.findAllByText('sami')
    fireEvent.click(screen.getByRole('button', { name: '+ Nouvel utilisateur' }))
    const createBtn = screen.getByRole('button', { name: 'Créer' })
    const form = createBtn.closest('form')
    fireEvent.change(form.querySelector('input:not([type])'), { target: { value: 'nouveau' } })
    fireEvent.click(createBtn)

    const message = await screen.findByText('Ce nom d\'utilisateur est déjà pris.')
    expect(message.closest('#new-username-error')).toBeTruthy()
    expect(screen.queryByText(/Request failed/)).toBeNull()
    expect(form.querySelector('input:not([type])').value).toBe('nouveau')
  })

  it('AERR60 — échec puis Réessayer réussi : la liste revient', async () => {
    // La 1re lecture de /users/ échoue (le bandeau des sièges lit aussi via
    // api.get : un rejet « Once » non ciblé tombait sur /adminops/licences/).
    let echoue = false
    apiMock.get.mockImplementation((url) => {
      if (url === '/users/' && !echoue) { echoue = true; return Promise.reject(new Error('panne')) }
      return Promise.resolve({ data: USERS })
    })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect((await screen.findAllByText('sami')).length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByText('Données indisponibles')).toBeNull()
  })

  // Organigramme (27/10/2026) : la fonction est obligatoire à la création quand
  // la société en a défini, et pose le rôle par défaut.
  it('fonction obligatoire à la création : bloque sans fonction, envoie fonction + rôle de la fonction', async () => {
    rolesApiMock.getPostes.mockResolvedValue({ data: [
      { id: 20, intitule: 'Chargée de clientèle', departement: 2, role: 1, actif: true },
    ] })
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByText('sami')
    await user.click(screen.getByRole('button', { name: '+ Nouvel utilisateur' }))
    const createBtn = screen.getByRole('button', { name: 'Créer' })
    const form = createBtn.closest('form')
    fireEvent.change(form.querySelector('input:not([type])'), { target: { value: 'nouvelle' } })

    await user.click(createBtn)
    expect(await screen.findByText('Choisissez une fonction.')).toBeInTheDocument()
    expect(apiMock.post).not.toHaveBeenCalled()

    await user.click(within(form).getByRole('combobox', { name: /Fonction/i }))
    await user.click(await screen.findByRole('option', { name: 'Chargée de clientèle' }))
    await user.click(createBtn)
    await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith('/users/inviter/', expect.objectContaining({
      username: 'nouvelle', fonction: 20, role: 1,
    })))
  })

  // D-CHL5-71 — le rôle du Directeur ne se donne que par un Directeur.
  it.each([
    ['Administrateur', ['roles_gerer'], true],
    ['Directeur', ['roles_gerer', 'passe_outre_directeur'], false],
  ])('%s : le rôle « Directeur » est grisé = %s', async (roleNom, permissions, grise) => {
    compteMock.actuel = { role: 'admin', role_nom: roleNom, permissions }
    rolesApiMock.getRoles.mockResolvedValue({ data: [...ROLES,
      { id: 3, nom: 'Directeur', est_systeme: true, permissions: ['roles_gerer', 'passe_outre_directeur'] }] })
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByText('sami')
    await user.click(screen.getByRole('button', { name: '+ Nouvel utilisateur' }))
    const form = screen.getByRole('button', { name: 'Créer' }).closest('form')
    await user.click(within(form).getByRole('combobox', { name: /^Rôle/ }))
    const option = await screen.findByRole('option', { name: /^Directeur/ })
    if (grise) {
      expect(option).toHaveAttribute('aria-disabled', 'true')
      expect(option).toHaveTextContent('donné par un Directeur seulement')
    } else {
      expect(option).not.toHaveAttribute('aria-disabled')
      expect(option).toHaveTextContent(/^Directeur \(Système\)$/)
    }
    compteMock.actuel = {}
  })

  // REP-4 — ce que le serveur fera d'une adresse changée, dit avant d'enregistrer.
  it.each([['Administrateur', ['roles_gerer'], true], ['Directeur', ['roles_gerer', 'passe_outre_directeur'], false],
  ])('%s : changer une adresse annonce l’attente = %s', async (roleNom, permissions, annonce) => {
    compteMock.actuel = { role: 'admin', role_nom: roleNom, permissions }
    apiMock.get.mockResolvedValue({ data: [USERS[1]] })
    const user = userEvent.setup()
    const { container } = renderPage()
    await waitFor(() => expect(container.querySelector('table tbody tr')).not.toBeNull())
    await user.click(within(container.querySelector('table tbody tr')).getByRole('button', { name: 'Modifier' }))
    const courriel = (await screen.findByRole('dialog')).querySelector('#edit-email')
    expect(courriel).not.toHaveAccessibleDescription(/24 heures/)
    await user.type(courriel, 'x')
    if (annonce) expect(courriel).toHaveAccessibleDescription(/L'ancienne adresse sera prévenue.*24 heures, sauf envoyé par un Directeur/)
    else expect(screen.queryByText(/24 heures/)).toBeNull()
  })

  // D-CHL5-73 — le mot de passe d'un Directeur ne se réinitialise que par un Directeur.
  it.each([
    ['Administrateur', ['roles_gerer'], true],
    ['Directeur', ['roles_gerer', 'passe_outre_directeur'], false],
  ])('%s : lien d’un Directeur réservé, raison dite = %s', async (roleNom, permissions, eteint) => {
    compteMock.actuel = { role: 'admin', role_nom: roleNom, permissions }
    apiMock.get.mockResolvedValue({ data: [USERS[1], { ...USERS[1], id: 12, username: 'patron', role: 3,
      role_nom: 'Directeur', permissions: ['roles_gerer', 'passe_outre_directeur'] }] })
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findAllByText('patron')
    const ouvrir = async (nom) => {
      const ligne = [...container.querySelectorAll('table tbody tr')].find((tr) => tr.textContent.includes(nom))
      await user.click(within(ligne).getByRole('button', { name: 'Modifier' }))
      return screen.findByRole('dialog')
    }
    const fiche = await ouvrir('patron')
    const lien = () => screen.queryByRole('button', { name: 'Envoyer un lien de mot de passe' })
    const courriel = fiche.querySelector('#edit-email')
    if (eteint) {
      expect(courriel).toBeDisabled()
      expect(courriel).toHaveAccessibleDescription(/change l'adresse e-mail d'un Directeur/)
      expect(lien()).toBeNull()
      expect(within(fiche).getByText(/un autre Directeur le lui envoie/)).toBeInTheDocument()
      expect(fiche.querySelector('#edit-role')).toBeDisabled()
      expect(fiche.querySelector('#edit-role')).toHaveAccessibleDescription(/retirer le rôle « Directeur »/)
    } else {
      expect(lien()).toBeInTheDocument()
      expect(courriel).toBeEnabled()
      expect(fiche.querySelector('#edit-role')).toBeEnabled()
      expect(within(fiche).queryByText(/un autre Directeur le lui envoie/)).toBeNull()
    }
    await user.click(within(fiche).getByRole('button', { name: 'Annuler' }))
    await ouvrir('sami')
    expect(lien()).toBeInTheDocument()
    compteMock.actuel = {}
  })

  // D-CHL5-95 — un Directeur ne sort que par un Directeur, et le dernier actif jamais.
  const DIRECTEUR = { ...USERS[1], id: 12, username: 'patron', role: 3, role_nom: 'Directeur',
    permissions: ['roles_gerer', 'passe_outre_directeur'] }
  const SUPER = { ...USERS[1], id: 13, username: 'racine', is_superuser: true }
  const ligneDe = (container, nom) => [...container.querySelectorAll('table tbody tr')]
    .find((tr) => tr.textContent.includes(nom))

  it.each([
    ['Administrateur, compte Directeur', ['roles_gerer'], [DIRECTEUR, SUPER], 'patron', /Seul un Directeur désactive/],
    ['Administrateur, super-administrateur', ['roles_gerer'], [DIRECTEUR, SUPER], 'racine', /Seul un Directeur désactive/],
    ['Directeur, dernier actif', ['roles_gerer', 'passe_outre_directeur'],
      [DIRECTEUR, { ...SUPER, is_active: false }], 'patron', /dernier Directeur actif/],
    ['Directeur, l’autre a une fin d’accès', ['roles_gerer', 'passe_outre_directeur'],
      [DIRECTEUR, { ...SUPER, acces_jusquau: '2099-01-31' }], 'patron', /dernier Directeur actif/],
    ['Directeur, un autre reste', ['roles_gerer', 'passe_outre_directeur'], [DIRECTEUR, SUPER], 'patron', null],
  ])('%s : désactivation éteinte avec sa raison, ou permise', async (_cas, permissions, comptes, nom, raison) => {
    compteMock.actuel = { role: 'admin', role_nom: 'Administrateur', permissions }
    apiMock.get.mockResolvedValue({ data: [...USERS.slice(1), ...comptes] })
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findAllByText(nom)
    const kebab = within(ligneDe(container, nom)).queryByRole('button', { name: /^Plus d'actions sur la ligne/ })
    if (kebab) await user.click(kebab)
    const sorties = screen.queryAllByRole('menuitem', { name: /Désactiver|Supprimer/ })
    expect(sorties).toHaveLength(raison ? 0 : 2)
    if (kebab) await user.keyboard('{Escape}')
    await user.click(within(ligneDe(container, nom)).getByRole('button', { name: 'Modifier' }))
    const actif = within(await screen.findByRole('dialog')).getByRole('switch', { name: /Compte actif/ })
    if (raison) {
      expect(actif).toBeDisabled()
      expect(actif).toHaveAccessibleDescription(raison)
    } else expect(actif).toBeEnabled()
    compteMock.actuel = {}
  })

  // D-CHL5-95 — la barre groupée suit la ligne : jamais un bouton offert que le serveur refusera.
  it.each([
    ['Administrateur, un Directeur coché', ['roles_gerer'], ['sami', 'patron'], /contient un Directeur : seul un Directeur gère ce compte \(patron\)/],
    ['Administrateur, un super-utilisateur coché', ['roles_gerer'], ['racine'], /contient un Directeur : seul un Directeur gère ce compte \(racine\)/],
    ['Administrateur, un collègue coché', ['roles_gerer'], ['sami'], null],
    ['Directeur, un autre Directeur coché', ['roles_gerer', 'passe_outre_directeur'], ['sami', 'patron'], null],
  ])('actions groupées — %s', async (_cas, permissions, choisis, raison) => {
    compteMock.actuel = { role: 'admin', role_nom: 'Administrateur', permissions }
    apiMock.get.mockResolvedValue({ data: [...USERS, DIRECTEUR, SUPER] })
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findAllByText('patron')
    for (const nom of choisis) {
      await user.click(within(ligneDe(container, nom)).getByRole('checkbox', { name: /Sélectionner la ligne/ }))
    }
    const barre = screen.getByRole('region', { name: `${choisis.length} ligne(s) sélectionnée(s)` })
    const desactiver = within(barre).getByRole('button', { name: 'Désactiver' })
    expect(within(barre).getByRole('button', { name: 'Activer' })).toBeEnabled()
    if (raison) {
      expect(desactiver).toBeDisabled()
      expect(desactiver).toHaveAccessibleDescription(raison)
      expect(within(barre).getByText(raison)).toBeInTheDocument()
      // Décocher le compte réservé rend l'action.
      if (choisis.length > 1) {
        await user.click(within(ligneDe(container, 'patron')).getByRole('checkbox', { name: /Sélectionner la ligne/ }))
        const reste = screen.getByRole('region', { name: '1 ligne(s) sélectionnée(s)' })
        expect(within(reste).getByRole('button', { name: 'Désactiver' })).toBeEnabled()
        expect(screen.queryByText(raison)).toBeNull()
      }
    } else {
      expect(desactiver).toBeEnabled()
      expect(within(barre).queryByText(/seul un Directeur/)).toBeNull()
    }
    compteMock.actuel = {}
  })

  it('désactivation groupée : les Directeurs réservés et le dernier administrateur restent', () => {
    const estAdmin = (u) => u.role_nom === 'Administrateur' || u.role_nom === 'Directeur'
    const trier = (choisis, comptes, estDirecteur) => {
      const { aDesactiver, laisses } = trierDesactivation(choisis, comptes, { soi: 'demo_admin', estDirecteur, estAdmin })
      return [aDesactiver.map((u) => u.username), laisses]
    }
    const tous = [...USERS, DIRECTEUR, { ...DIRECTEUR, id: 14, username: 'associe' }]
    expect(trier(tous, tous, false)).toEqual([['sami'], ['demo_admin (votre compte)',
      'patron (géré par un Directeur seulement)', 'associe (géré par un Directeur seulement)']])
    expect(trier(tous, tous, true)).toEqual([['sami', 'patron', 'associe'], ['demo_admin (votre compte)']])
    const sansProprietaire = [USERS[1], ...tous.slice(2)]
    expect(trier(sansProprietaire, sansProprietaire, true)).toEqual([['sami', 'patron'], ['associe (dernier administrateur actif)']])
    // Un administrateur dont l'accès a une fin ne compte pas : le jour venu, il ne resterait personne.
    const aFin = sansProprietaire.map((u) => (u.username === 'associe' ? { ...u, role_nom: 'Administrateur', role: 9, acces_jusquau: '2099-01-31' } : u))
    expect(trier(aFin, aFin, true)[1].join()).toMatch(/patron \(dernier/)
  })

  it('refus 409 du dernier Directeur : pas de bloc « Désactiver le compte »', async () => {
    apiMock.delete.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'x', code: 'dernier_directeur' } } })
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findAllByText('sami')
    await user.click(within(ligneDe(container, 'sami')).getByRole('button', { name: /^Plus d'actions sur la ligne/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Supprimer' }))
    await confirmerSuppression(user)
    await waitFor(() => expect(apiMock.delete).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.queryByRole('button', { name: 'Désactiver le compte' })).toBeNull()
  })

  // VX104 — le superviseur se règle dès la création (mêmes options que
  // EquipeSection.jsx) ; sans lien, la hiérarchie était oubliée en silence.
  it('VX104 — règle le superviseur dès la création (supervisor envoyé)', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByText('sami')

    await user.click(screen.getByRole('button', { name: '+ Nouvel utilisateur' }))
    const createBtn = screen.getByRole('button', { name: 'Créer' })
    const form = createBtn.closest('form')

    fireEvent.change(form.querySelector('input:not([type])'), { target: { value: 'stagiaire' } })

    // Sélectionne « sami » comme superviseur direct.
    await user.click(within(form).getByRole('combobox', { name: /Responsable direct/i }))
    await user.click(await screen.findByRole('option', { name: 'sami' }))

    await user.click(createBtn)

    await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith('/users/inviter/', expect.objectContaining({
      username: 'stagiaire', supervisor: 11,
    })))
  })

  it('N-04 — un compte portail n’est jamais proposé comme superviseur', async () => {
    apiMock.get.mockImplementation((url) => Promise.resolve({
      data: url.startsWith('/users/')
        ? [{ id: 11, username: 'sami', portee: 'interne' }, { id: 12, username: 'client-portail', portee: 'portail_client' }]
        : [],
    }))
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByText('sami')
    await user.click(screen.getByRole('button', { name: '+ Nouvel utilisateur' }))
    const form = screen.getByRole('button', { name: 'Créer' }).closest('form')
    await user.click(within(form).getByRole('combobox', { name: /Responsable direct/i }))
    expect(await screen.findByRole('option', { name: 'sami' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'client-portail' })).toBeNull()
  })

  it('un compte portail n’est ni une personne de l’équipe, ni candidat à un rôle de l’équipe', async () => {
    const client = { id: 12, username: 'client-portail', first_name: 'Omar', portee: 'portail_client', role: 9, role_nom: 'Portail client', is_active: true }
    apiMock.get.mockImplementation((url) => Promise.resolve({
      data: url.startsWith('/users/') ? [...USERS, client] : [],
    }))
    apiMock.patch.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByText('sami')
    expect(screen.queryByText('Omar')).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'Clients et partenaires (1)' }))
    expect(screen.queryByText('sami')).toBeNull()
    const ligne = screen.getAllByText('Omar')[0].closest('tr')
    expect(within(ligne).getByText('Client')).toBeInTheDocument()

    await user.click(within(ligne).getByRole('button', { name: /actions/i }))
    await user.click(await screen.findByRole('menuitem', { name: 'Modifier' }))
    const fiche = await screen.findByRole('dialog', { name: 'Accès client — Omar' })
    for (const champ of ['Rôle', 'Fonction', 'Responsable direct']) expect(within(fiche).queryByLabelText(champ)).toBeNull()
    await user.click(within(fiche).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(apiMock.patch).toHaveBeenCalled())
    const [adresse, corps] = apiMock.patch.mock.calls.at(-1)
    expect(adresse).toBe('/users/12/')
    for (const champ of ['role', 'motif_role', 'fonction', 'poste', 'supervisor']) expect(corps).not.toHaveProperty(champ)
  })

  it('VX104 — création SANS superviseur affiche un toast de rappel avec lien', async () => {
    const messageSpy = vi.spyOn(toast, 'message')
    apiMock.post.mockResolvedValueOnce({ data: { compte: { id: 41, username: 'sans-sup', email: 's@x.ma' }, courriel_parti: true } })
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByText('sami')

    await user.click(screen.getByRole('button', { name: '+ Nouvel utilisateur' }))
    const createBtn = screen.getByRole('button', { name: 'Créer' })
    const form = createBtn.closest('form')

    fireEvent.change(form.querySelector('input:not([type])'), { target: { value: 'sans-sup' } })
    await user.click(createBtn)

    await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith('/users/inviter/', expect.objectContaining({
      username: 'sans-sup', supervisor: null,
    })))
    // Toast de rappel (pas un succès plat) : description explicite + action
    // de lien vers sa fiche, où le responsable direct reste réglable.
    await waitFor(() => expect(messageSpy).toHaveBeenCalledWith('Utilisateur créé. Son lien est parti à s@x.ma.', expect.objectContaining({
      description: 'Pensez à définir son responsable direct.',
      action: expect.objectContaining({ label: 'Ouvrir sa fiche' }),
    })))
    messageSpy.mock.calls[0][1].action.onClick()
    expect(navigateMock).toHaveBeenCalledWith('/admin/users?compte=41')
    messageSpy.mockRestore()
  })

  it('ouvre l\'édition dans une fenêtre « Employé — … », sans champ de mot de passe', async () => {
    renderPage()
    await screen.findAllByText('sami')

    // Action « Modifier » sur la ligne (rapide ou kebab) → ouvre la ResponsiveDialog.
    const editButtons = screen.getAllByRole('button', { name: 'Modifier' })
    fireEvent.click(editButtons[0])

    // Fenêtre portée dans le body.
    const dialog = await waitFor(() => {
      const d = document.querySelector('[role="dialog"]')
      expect(d).toBeTruthy()
      return d
    })
    expect(within(dialog).getByText(/Employé — /)).toBeInTheDocument()
    expect(dialog.querySelector('input[type="password"]')).toBeNull()
    // Input fichier (upload photo) présent dans la modale.
    expect(dialog.querySelector('input[type="file"]')).toBeTruthy()
  })

  it('enregistre l\'édition via PATCH /users/<id>/', async () => {
    renderPage()
    await screen.findAllByText('sami')
    const editButtons = screen.getAllByRole('button', { name: 'Modifier' })
    // La 2e ligne (sami) est éditable sans garde admin.
    fireEvent.click(editButtons[editButtons.length - 1])

    const dialog = await waitFor(() => {
      const d = document.querySelector('[role="dialog"]')
      expect(d).toBeTruthy()
      return d
    })
    const save = within(dialog).getByRole('button', { name: 'Enregistrer' })
    fireEvent.click(save)
    await waitFor(() =>
      expect(apiMock.patch).toHaveBeenCalledWith(
        expect.stringMatching(/^\/users\/\d+\/$/),
        expect.any(Object),
      ),
    )
  })

  it('TR-27 — « Envoyer un lien » demande d’abord, puis dit où il est parti ; un refus se lit', async () => {
    const dit = vi.spyOn(toast, 'success').mockImplementation(() => {})
    const refuse = vi.spyOn(toast, 'error').mockImplementation(() => {})
    const user = userEvent.setup()
    renderPage('/admin/users?compte=11')
    await screen.findByRole('dialog', { name: /Employé — sami/ })
    const demander = async () => {
      await user.click(screen.getByRole('button', { name: 'Envoyer un lien de mot de passe' }))
      const boite = await screen.findByRole('alertdialog')
      expect(boite).toHaveTextContent('Il part à sami@taqinor.ma et sert une fois, pendant 30 minutes.')
      await user.click(within(boite).getByRole('button', { name: 'Envoyer le lien' }))
    }
    apiMock.post.mockResolvedValueOnce({ data: { envoye_a: 'sami@taqinor.ma' } })
    await demander()
    await waitFor(() => expect(dit).toHaveBeenCalledWith('Le lien est parti à sami@taqinor.ma.'))
    expect(apiMock.post).toHaveBeenCalledWith('/users/11/reinitialiser-mot-de-passe/', {}, { suppressErrorToast: true })
    await new Promise((resolve) => setTimeout(resolve, 450)) // garde anti-double-clic de `ui/Button`
    apiMock.post.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Ce compte n\'a pas d\'adresse e-mail.' } } })
    await demander()
    await waitFor(() => expect(refuse).toHaveBeenCalledWith('Ce compte n\'a pas d\'adresse e-mail.'))
    dit.mockRestore()
    refuse.mockRestore()
  })

  it('supprime un utilisateur via la confirmation maison (DELETE /users/<id>/)', async () => {
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findAllByText('sami')

    // La suppression vit dans le menu kebab « Plus d'actions sur la ligne »
    // (action destructive, séparée) — disponible uniquement pour les comptes
    // non protégés et différents de soi-même → on cible la ligne de « sami ».
    const samiRow = [...container.querySelectorAll('table tbody tr')]
      .find((tr) => tr.textContent.includes('sami'))
    expect(samiRow).toBeTruthy()
    const kebab = within(samiRow).getByRole('button', { name: /^Plus d'actions sur la ligne/ })
    await user.click(kebab)

    // L'entrée de menu « Supprimer » (role menuitem) déclenche la confirmation.
    const delItem = await screen.findByRole('menuitem', { name: 'Supprimer' })
    await user.click(delItem)

    // Confirmation maison (AlertDialog), JAMAIS window.confirm. On clique
    // « Supprimer » dans la boîte portée dans le body.
    await confirmerSuppression(user)

    await waitFor(() =>
      expect(apiMock.delete).toHaveBeenCalledWith(expect.stringMatching(/^\/users\/\d+\/$/)),
    )
  })

  it('refus 409 pour traces : motif affiché et bouton Désactiver le compte', async () => {
    // ASUP6 (D-ASUP-2) — le serveur refuse (409) la suppression d'un compte à
    // traces : le motif s'affiche avec un bouton qui désactive le compte.
    const motif = 'Cette personne a déjà utilisé le logiciel (auteur de 1 paiement) : désactivez-le.'
    apiMock.delete.mockRejectedValueOnce({ response: { status: 409, data: { detail: motif, code: 'compte_avec_traces' } } })
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findAllByText('sami')
    const samiRow = [...container.querySelectorAll('table tbody tr')]
      .find((tr) => tr.textContent.includes('sami'))
    await user.click(within(samiRow).getByRole('button', { name: /^Plus d'actions sur la ligne/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Supprimer' }))
    const dialogue = await screen.findByRole('alertdialog')
    expect(dialogue.textContent).not.toContain('sera définitivement supprimé')
    await confirmerSuppression(user)

    expect(await screen.findByText(motif, { exact: false })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Désactiver le compte' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /^Désactiver / }))
    await waitFor(() => expect(apiMock.patch).toHaveBeenCalledWith('/users/11/', { is_active: false }))
    await waitFor(() => {
      const ligne = [...container.querySelectorAll('table tbody tr')]
        .find((tr) => tr.textContent.includes('sami'))
      expect(ligne.textContent).toContain('Inactif')
    })
    expect(screen.queryByRole('button', { name: 'Désactiver le compte' })).toBeNull()
  })
})

// ── TR-04 — couper l'accès de quelqu'un se confirme toujours ──
describe('UsersManagement — désactiver un compte (TR-04)', () => {
  const KARIM = { ...USERS[1], first_name: 'Karim', last_name: 'Alami' }
  const ligneDe = (container, nom) => [...container.querySelectorAll('table tbody tr')]
    .find((tr) => tr.textContent.includes(nom))
  const choisir = async (user, container, nom, action) => {
    await user.click(within(ligneDe(container, nom)).getByRole('button', { name: /^Plus d'actions sur la ligne/ }))
    await user.click(await screen.findByRole('menuitem', { name: action }))
  }
  const repondre = async (user, bouton) => user.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', { name: bouton }))
  let succes
  beforeEach(() => { succes = vi.spyOn(toast, 'success').mockImplementation(() => {}) })
  afterEach(() => { succes.mockRestore(); compteMock.actuel = {} })

  it('TR-04 — le premier clic n’écrit rien ; confirmer désactive et le dit', async () => {
    apiMock.get.mockResolvedValue({ data: [USERS[0], KARIM] })
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findAllByText('sami')

    await choisir(user, container, 'sami', 'Désactiver')
    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent('Désactiver le compte de Karim Alami ?')
    expect(boite).toHaveTextContent(/déconnectée tout de suite de tous ses appareils et ne peut plus se connecter/)
    expect(boite).toHaveTextContent(/clés d'accès qu'elle a créées .* ne répondent plus/) // TR-07
    expect(boite).toHaveTextContent(/reste en place/)
    expect(apiMock.patch).not.toHaveBeenCalled()

    // Annuler n'écrit rien et ne dit rien.
    await repondre(user, /^Garder /)
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(apiMock.patch).not.toHaveBeenCalled()
    expect(succes).not.toHaveBeenCalled()
    expect(ligneDe(container, 'sami')).not.toHaveTextContent('Inactif')

    await choisir(user, container, 'sami', 'Désactiver')
    await repondre(user, /^Désactiver /)
    await waitFor(() => expect(succes).toHaveBeenCalledWith('Le compte de Karim Alami est désactivé.', { id: 'etat-compte' }))
    expect(apiMock.patch.mock.calls).toEqual([['/users/11/', { is_active: false }]])
    expect(ligneDe(container, 'sami')).toHaveTextContent('Inactif')
  })

  it('TR-04 — la ligne, la fiche et la question portent le même nom, l’identifiant sous le nom', async () => {
    apiMock.get.mockResolvedValue({ data: [USERS[0], KARIM] })
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findAllByText('sami')
    const ligne = within(ligneDe(container, 'sami'))
    expect(ligne.getByText('Karim Alami')).toBeInTheDocument()
    expect(ligne.getByText('sami')).toBeInTheDocument()
    await user.click(ligne.getByRole('button', { name: 'Modifier' }))
    expect(await screen.findByRole('heading', { name: 'Employé — Karim Alami' })).toBeInTheDocument()
  })

  it('TR-04 — réactiver le dit, à la place du message « désactivé »', async () => {
    apiMock.get.mockResolvedValue({ data: [USERS[0], { ...KARIM, is_active: false }] })
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findAllByText('sami')
    await choisir(user, container, 'sami', 'Activer')
    // Même identifiant de message que la désactivation : l'un remplace l'autre.
    await waitFor(() => expect(succes).toHaveBeenCalledWith('Le compte de Karim Alami est réactivé.', { id: 'etat-compte' }))
    expect(ligneDe(container, 'sami')).not.toHaveTextContent('Inactif')
  })

  it('TR-04 — refusé par le serveur : rien n’est annoncé, le compte reste actif', async () => {
    apiMock.patch.mockRejectedValue({ response: { status: 403, data: { detail: 'Refus.' } } })
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findAllByText('sami')
    await choisir(user, container, 'sami', 'Désactiver')
    await repondre(user, /^Désactiver /)
    await waitFor(() => expect(apiMock.patch).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(succes).not.toHaveBeenCalled()
    expect(ligneDe(container, 'sami')).not.toHaveTextContent('Inactif')
  })

  it('TR-04 — en groupe : une seule question, les personnes y sont nommées', async () => {
    apiMock.get.mockResolvedValue({ data: [USERS[0], KARIM, { ...USERS[1], id: 15, username: 'nour' }] })
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findAllByText('nour')
    for (const nom of ['sami', 'nour']) {
      await user.click(within(ligneDe(container, nom)).getByRole('checkbox', { name: /Sélectionner la ligne/ }))
    }
    const barre = screen.getByRole('region', { name: '2 ligne(s) sélectionnée(s)' })
    await user.click(within(barre).getByRole('button', { name: 'Désactiver' }))
    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent('Désactiver 2 comptes ?')
    expect(boite).toHaveTextContent('Karim Alami')
    expect(boite).toHaveTextContent('nour')
    expect(apiMock.patch).not.toHaveBeenCalled()
    await repondre(user, /^Désactiver /)
    await waitFor(() => expect(succes).toHaveBeenCalledWith('2 comptes sont désactivés.', { id: 'etat-compte' }))
    expect(apiMock.patch.mock.calls.map(([url]) => url).sort()).toEqual(['/users/11/', '/users/15/'])
  })

  it('TR-04 — en groupe : la question dit qui n’est pas touché, et pourquoi', async () => {
    compteMock.actuel = { role: 'admin', permissions: ['passe_outre_directeur'], role_nom: 'Directeur' }
    const parti = { ...USERS[1], id: 15, username: 'nour', is_active: false }
    apiMock.get.mockResolvedValue({ data: [USERS[0], KARIM, parti] })
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByText('nour')
    await user.click(screen.getByRole('checkbox', { name: 'Tout sélectionner sur cette page' }))
    const barre = screen.getByRole('region', { name: '3 ligne(s) sélectionnée(s)' })
    await user.click(within(barre).getByRole('button', { name: 'Désactiver' }))
    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent('Désactiver le compte de Karim Alami ?')
    expect(boite).toHaveTextContent('Ne changent pas : demo_admin (votre compte), nour (déjà inactif).')
  })

  it('TR-04 — depuis la fiche : rien ne part avant la confirmation', async () => {
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findAllByText('sami')
    await user.click(within(ligneDe(container, 'sami')).getByRole('button', { name: 'Modifier' }))
    const fiche = await screen.findByRole('dialog')
    await user.click(within(fiche).getByRole('switch', { name: /Compte actif/ }))
    await user.click(within(fiche).getByRole('button', { name: 'Enregistrer' }))
    await repondre(user, /^Garder /)
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(apiMock.post).not.toHaveBeenCalled()
    expect(apiMock.patch).not.toHaveBeenCalled()

    // Le bouton ignore un second clic pendant 400 ms (garde anti-double-clic de `ui/Button`, VX66/CAD177) :
    // une personne qui annule puis recommence met plus longtemps ; l'essai attend donc cette fenêtre.
    await new Promise((resolve) => setTimeout(resolve, 450))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Enregistrer' }))
    await repondre(user, /^Désactiver /)
    await waitFor(() => expect(apiMock.patch).toHaveBeenCalledWith(
      '/users/11/', expect.objectContaining({ is_active: false })))
    await waitFor(() => expect(succes).toHaveBeenCalledWith('Le compte de sami est désactivé.', { id: 'etat-compte' }))
  })

  it('TR-05 — sa propre ligne n’offre ni Désactiver ni Supprimer, sa fiche dit pourquoi', async () => {
    // Rien d'autre ne protège ce compte : ni propriétaire protégé, ni dernier administrateur ou Directeur.
    const MOI = { ...USERS[0], is_superuser: false, is_protected: false }
    apiMock.get.mockResolvedValue({ data: [MOI, { ...MOI, id: 16, username: 'associee' }, KARIM] })
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findAllByText('associee')
    const sorties = async (nom) => {
      const kebab = within(ligneDe(container, nom)).queryByRole('button', { name: /^Plus d'actions sur la ligne/ })
      if (kebab) await user.click(kebab)
      const noms = screen.queryAllByRole('menuitem', { name: /Désactiver|Supprimer/ }).map((m) => m.textContent.trim())
      if (kebab) await user.keyboard('{Escape}')
      return noms
    }
    expect(await sorties('associee')).toEqual(['Désactiver', 'Supprimer'])
    expect(await sorties('demo_admin')).toEqual([])

    await user.click(within(ligneDe(container, 'demo_admin')).getByRole('button', { name: 'Modifier' }))
    const actif = within(await screen.findByRole('dialog')).getByRole('switch', { name: /Compte actif/ })
    expect(actif).toBeDisabled()
    expect(actif).toHaveAccessibleDescription(/pas désactiver votre propre compte/)
  })

  it('TR-05 — refus « propre_compte » du serveur : son message, une seule fois', async () => {
    const detail = 'Vous ne pouvez pas désactiver votre propre compte : demandez à une autre personne habilitée de le faire.'
    const refus = { response: { status: 403, data: { detail, code: 'propre_compte' } } }
    apiMock.patch.mockRejectedValue(refus)
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findAllByText('sami')

    // Depuis la ligne : `api/axios` affiche déjà ce texte ; la page n'en ajoute pas un second.
    expect(errorMessageFrom(refus)).toBe(detail)
    await choisir(user, container, 'sami', 'Désactiver')
    await repondre(user, /^Désactiver /)
    await waitFor(() => expect(apiMock.patch).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(erreur).not.toHaveBeenCalled()
    expect(succes).not.toHaveBeenCalled()

    // Depuis la fiche : le message est écrit dans le formulaire.
    await user.click(within(ligneDe(container, 'sami')).getByRole('button', { name: 'Modifier' }))
    const fiche = await screen.findByRole('dialog')
    await user.click(within(fiche).getByRole('switch', { name: /Compte actif/ }))
    await user.click(within(fiche).getByRole('button', { name: 'Enregistrer' }))
    await repondre(user, /^Désactiver /)
    expect(await screen.findByText(detail)).toBeInTheDocument()
    erreur.mockRestore()
  })
})

// ── PEM44 — la prise en main accordée dès la création du compte ──
describe('UsersManagement — accorder la prise en main à la création (PEM44)', () => {
  const gestes = registre.exemple.gestes.filter((g) => g.role === 'Commercial')
  const COMMERCIAL = { id: 4, nom: 'Commercial', est_systeme: true, permissions: gestes.map((g) => g.droit) }
  const SALMA = { ...USERS[1], id: 12, username: 'salma', role: 4, role_nom: 'Commercial' }
  const ACCORD = '/onboarding/prise-en-main/employes/77/accord/'
  const lu = () => apiMock.get.mock.calls.some(([url]) => url.includes('prise-en-main'))
  const postes = () => apiMock.post.mock.calls.map(([url]) => url)
  const servir = (lu, comptes) => (url) => Promise.resolve({
    data: (url.endsWith('/registre/') && lu) || (url.endsWith('/referents/') && referents.exemple) || comptes,
  })

  beforeEach(() => {
    vi.spyOn(toast, 'success')
    rolesApiMock.getRoles.mockResolvedValue({ data: [...ROLES, COMMERCIAL] })
    apiMock.get.mockImplementation(servir(registre.exemple, [...USERS, SALMA]))
    apiMock.post.mockImplementation((url, corps) => Promise.resolve({
      data: url === '/users/inviter/' ? { compte: { ...SALMA, id: 77, username: corps.username }, courriel_parti: true } : {},
    }))
  })
  afterEach(() => { compteMock.actuel = {} })

  async function ouvrir(user, role) {
    renderPage()
    await screen.findAllByText('sami')
    await user.click(screen.getByRole('button', { name: '+ Nouvel utilisateur' }))
    const form = screen.getByRole('button', { name: 'Créer' }).closest('form')
    await user.type(form.querySelector('input:not([type])'), 'yasmine')
    await user.click(within(form).getByRole('combobox', { name: /^Rôle/ }))
    await user.click(await screen.findByRole('option', { name: new RegExp(`^${role} `) }))
    return form
  }
  // Les deux gestes de plus : l'interrupteur et le référent.
  async function accorder(user) {
    await user.click(await screen.findByRole('switch', { name: 'Accorder la prise en main' }))
    await user.selectOptions(screen.getByRole('combobox', { name: /^Référent/ }), 'Salma Idrissi (Commercial)')
  }

  it('D-04 — depuis « Nouvel employé » : le formulaire est ouvert, le rôle demandé d’abord, la carte visible', async () => {
    const user = userEvent.setup()
    renderPage('/admin/users?nouveau=employe')
    const carte = await screen.findByRole('region', { name: 'Prise en main' })
    expect(screen.getByRole('heading', { name: 'Nouvel employé' })).toBeInTheDocument()
    expect(carte.textContent).toContain('Choisissez le rôle')
    expect(screen.queryByRole('button', { name: '+ Nouvel utilisateur' })).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('grid')).toBeNull()
    const rail = screen.getByRole('navigation', { name: 'Prises en main' })
    expect(within(rail).getByRole('link', { name: 'Nouvel employé' })).toHaveAttribute('aria-current', 'page')
    const form = screen.getByRole('button', { name: 'Créer' }).closest('form')
    const role = within(form).getByRole('combobox', { name: /^Rôle/ })
    // Maquette DirNouvelEmploye : sous le titre, « Le compte de <Prénom Nom> ».
    await user.type(within(form).getByLabelText('Prénom'), 'Yasmine')
    await user.type(within(form).getByLabelText('Nom'), 'El Fassi')
    expect(screen.getByText('Le compte de Yasmine El Fassi')).toBeInTheDocument()
    // Demandé en premier, et aucun rôle pris à la place du Directeur.
    expect(role.textContent).toContain('Choisir un rôle')
    expect(role.compareDocumentPosition(form.querySelector('#new-username')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await user.type(form.querySelector('#new-username'), 'yasmine')
    await user.click(screen.getByRole('button', { name: 'Créer' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Choisissez un rôle.')
    expect(postes()).toEqual([])
    await user.click(role)
    await user.click(await screen.findByRole('option', { name: /^Commercial / }))
    expect(await screen.findByRole('switch', { name: 'Accorder la prise en main' })).toBeInTheDocument()
  })

  it('TR-27 — « Nouvel employé » sans adresse : le lien à copier d’abord, puis sa prise en main', async () => {
    apiMock.post.mockImplementation((url) => Promise.resolve({ data: url.endsWith('/lien/')
      ? { lien: 'https://erp.exemple.ma/nouveau-mot-de-passe#abc', expire_le: '2027-01-09T10:00:00Z' }
      : { compte: { id: 77, username: 'yasmine' }, courriel_parti: false } }))
    const user = userEvent.setup()
    renderPage('/admin/users?nouveau=employe')
    const form = (await screen.findByRole('button', { name: 'Créer' })).closest('form')
    await user.type(form.querySelector('#new-username'), 'yasmine')
    await user.click(within(form).getByRole('combobox', { name: /^Rôle/ }))
    await user.click(await screen.findByRole('option', { name: /^Commercial / }))
    await user.click(screen.getByRole('button', { name: /^Créer/ }))
    const fenetre = await screen.findByRole('dialog', { name: 'Inviter yasmine' })
    await waitFor(() => expect(within(fenetre).getByLabelText('Lien d\'invitation')).toHaveValue('https://erp.exemple.ma/nouveau-mot-de-passe#abc'))
    expect(navigateMock).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/prises-en-main'))
  })

  it('D-05 — prénom et nom saisis à la création : envoyés, et affichés à la place de l’identifiant', async () => {
    const user = userEvent.setup()
    const form = await ouvrir(user, 'Commercial')
    await user.type(within(form).getByLabelText('Prénom'), 'Yasmine')
    await user.type(within(form).getByLabelText('Nom'), 'El Fassi')
    await user.click(await screen.findByRole('switch', { name: 'Accorder la prise en main' }))
    await user.selectOptions(screen.getByRole('combobox', { name: /^Référent/ }), 'Salma Idrissi (Commercial)')
    expect(screen.getByText(/la prise en main de Yasmine est terminée/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Créer le compte de Yasmine' }))
    await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith('/users/inviter/', expect.objectContaining({
      username: 'yasmine', first_name: 'Yasmine', last_name: 'El Fassi',
    })))
  })

  it('D-15 — « A déjà du métier » : « Ensuite » à 0 geste (maquette), et rien de masqué n’est envoyé', async () => {
    const user = userEvent.setup()
    await ouvrir(user, 'Commercial')
    await accorder(user)
    await user.click(screen.getByRole('checkbox', { name: 'Sait déjà : Fixer un rappel' }))
    await user.click(screen.getByRole('checkbox', { name: 'Sait déjà : Encaisser un paiement' }))
    await user.click(screen.getByRole('button', { name: /A déjà du métier/ }))
    expect(screen.getByText('9 gestes, tirés de ce que le rôle Commercial a le droit de faire')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Ensuite' })).toBeInTheDocument()
    expect(screen.getByText('Rien ensuite : ce profil reçoit l’essentiel de la maison.')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Sait déjà : Encaisser un paiement' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Créer le compte de yasmine' }))
    await waitFor(() => expect(apiMock.post).toHaveBeenLastCalledWith(ACCORD, {
      accorde: true, profil: 'metier', referent: 12, sait_deja: ['fixer_rappel'],
    }, { suppressErrorToast: true }))
  })

  it('A4-02 — accordée sans numéro : une phrase prévient, le champ reste facultatif', async () => {
    const user = userEvent.setup()
    const form = await ouvrir(user, 'Commercial')
    const phrase = 'Sans numéro, cette personne ne pourra pas s’exercer à appeler.'
    await accorder(user)
    expect(screen.getByText(phrase)).toBeInTheDocument()
    expect(within(form).getByLabelText('Téléphone')).not.toBeRequired()
    await user.type(within(form).getByLabelText('Téléphone'), '0600000000')
    expect(screen.queryByText(phrase)).toBeNull()
  })

  it('crée puis accorde', async () => {
    const user = userEvent.setup()
    await ouvrir(user, 'Commercial')
    await accorder(user)
    expect(screen.getByText('11 gestes, tirés de ce que le rôle Commercial a le droit de faire')).toBeInTheDocument()
    expect(screen.getByText('C’est Salma qui dira quand la prise en main de yasmine est terminée.')).toBeInTheDocument()
    // DirNouvelEmploye — le bouton doré reste dans la fenêtre : sa barre colle au bas de l'écran.
    expect(screen.getByRole('button', { name: /^Créer le compte/ }).parentElement).toHaveClass('sticky')
    // D-03 — la liste est celle du serveur, pour ce rôle, avec le rôle à côté du nom.
    expect(apiMock.get).toHaveBeenCalledWith('/onboarding/prise-en-main/referents/',
      { params: { role: 4 }, suppressErrorToast: true })
    expect([...screen.getByRole('combobox', { name: /^Référent/ }).options].map((o) => o.textContent))
      .toEqual(['Choisir un référent…', 'Salma Idrissi (Commercial)', 'Reda Kasri (Directeur)'])
    expect(screen.getByText(/Une fiche d’exemple sera proposée à yasmine\. Elle n’entre dans aucun chiffre\./)).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Sait déjà : Fixer un rappel' }))
    await user.click(screen.getByRole('button', { name: /A déjà du métier/ }))
    await user.click(screen.getByRole('button', { name: 'Créer le compte de yasmine' }))

    await waitFor(() => expect(postes()).toEqual(['/users/inviter/', ACCORD]))
    expect(apiMock.post).toHaveBeenLastCalledWith(ACCORD, {
      accorde: true, profil: 'metier', referent: 12, sait_deja: ['fixer_rappel'],
    }, { suppressErrorToast: true }) // le refus se lit dans le formulaire, sans second message
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Prise en main' })).toBeNull())
  })

  it('l’accord raté se réessaie sans recréer le compte', async () => {
    const user = userEvent.setup()
    const reussir = apiMock.post.getMockImplementation()
    let rate = true
    apiMock.post.mockImplementation((url, corps) => {
      if (url !== ACCORD || !rate) return reussir(url, corps)
      rate = false
      return Promise.reject({ response: { status: 400, data: {
        referent: ['Choisissez un collègue actif du même rôle.'],
        // L'enveloppe que core/exceptions.py ajoute à côté des champs.
        error: { code: 'validation_error', message: 'Requête invalide.', fields: {}, request_id: 'r1' },
      } } })
    })
    await ouvrir(user, 'Commercial')
    await accorder(user)
    await user.click(screen.getByRole('button', { name: 'Créer le compte de yasmine' }))

    expect(await screen.findByText(/^Le compte de yasmine est créé, mais sa prise en main n’est pas accordée\. Choisissez un collègue actif du même rôle\.$/))
      .toHaveAttribute('role', 'alert')
    await user.click(await screen.findByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Prise en main accordée.'))
    expect(postes()).toEqual(['/users/inviter/', ACCORD, ACCORD])
  })

  it('sans accord, le compte seul est créé ; le réglage « nouveaux comptes » allume l’accord d’office', async () => {
    const user = userEvent.setup()
    await ouvrir(user, 'Commercial')
    expect(await screen.findByRole('switch', { name: 'Accorder la prise en main' })).toHaveAttribute('aria-checked', 'false')
    await user.click(screen.getByRole('button', { name: 'Créer le compte de yasmine' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Prise en main' })).toBeNull())
    expect(postes()).toEqual(['/users/inviter/'])

    cleanup()
    apiMock.get.mockImplementation(servir({ ...registre.exemple, proposer_nouveaux_comptes: true }, USERS))
    await ouvrir(user, 'Commercial')
    expect(await screen.findByRole('switch', { name: 'Accorder la prise en main' })).toHaveAttribute('aria-checked', 'true')
  })

  it('Z19 — un technicien à créer : « sait déjà » part même sur un geste qu’il ne verra qu’ensuite', async () => {
    const siens = registre.exemple.gestes.filter((g) => g.role === 'Technicien')
    rolesApiMock.getRoles.mockResolvedValue({ data: [...ROLES,
      { id: 6, nom: 'Technicien', est_systeme: true, permissions: siens.map((g) => g.droit) }] })
    const user = userEvent.setup()
    await ouvrir(user, 'Technicien')
    await accorder(user)
    // Le registre ignore `offert` (aucun compte encore) : le serveur les accepte sans les compter.
    await user.click(screen.getByRole('checkbox', { name: 'Sait déjà : Remplir la fiche' }))
    await user.click(screen.getByRole('checkbox', { name: 'Sait déjà : Signaler une réserve' }))
    await user.click(screen.getByRole('button', { name: 'Créer le compte de yasmine' }))

    await waitFor(() => expect(postes()).toEqual(['/users/inviter/', ACCORD]))
    expect(apiMock.post).toHaveBeenLastCalledWith(ACCORD,
      expect.objectContaining({ accorde: true, sait_deja: ['remplir_fiche', 'signaler_reserve'] }),
      { suppressErrorToast: true })
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Prise en main' })).toBeNull())
  })

  it('un geste hors des droits du rôle n’est pas montré ; un geste masqué non plus', async () => {
    const [premier, second, ...reste] = gestes
    rolesApiMock.getRoles.mockResolvedValue({ data: [...ROLES,
      { ...COMMERCIAL, permissions: gestes.map((g) => g.droit).filter((d) => d !== premier.droit) }] })
    apiMock.get.mockImplementation(servir({ ...registre.exemple, gestes: [premier, { ...second, masque: true }, ...reste] }, USERS))
    const user = userEvent.setup()
    await ouvrir(user, 'Commercial')
    await user.click(await screen.findByRole('switch', { name: 'Accorder la prise en main' }))
    expect(screen.getAllByRole('checkbox', { name: /^Sait déjà/ })).toHaveLength(gestes.length - 2)
  })

  it('fonction éteinte ou autre rôle : l’écran de création est celui d’avant', async () => {
    const user = userEvent.setup()
    // Les textes du formulaire d'avant PEM44, figés.
    const avant = ['Nouvel utilisateur', 'Prénom', 'Nom', 'Nom d\'utilisateur', 'Email', 'La personne y reçoit un lien pour choisir son mot de passe. Sans adresse, vous copiez ce lien.', 'Téléphone', 'Rôle',
      'Responsable direct (facultatif)',
      'Annuler', 'Créer']
    const textes = (form) => [...form.querySelectorAll('h3, label, button:not([role]), p')]
      .map((e) => e.textContent.replace('*', '').trim())
    // Les identifiants de Radix changent à chaque montage.
    const html = (form) => form.parentElement.outerHTML.replace(/radix-[^"\s]+|_r_\w+_|«\w+»|:r\w+:/g, 'ID')

    compteMock.actuel = { modulesDesactives: ['prise_en_main'] }
    const eteinte = await ouvrir(user, 'Commercial')
    expect(lu()).toBe(false)
    expect(textes(eteinte)).toEqual(avant)
    cleanup()
    const rendus = []
    for (const modulesDesactives of [['prise_en_main'], []]) {
      compteMock.actuel = { modulesDesactives }
      rendus.push(html(await ouvrir(user, 'Administrateur')))
      cleanup()
    }
    expect(lu()).toBe(true)
    expect(rendus[1]).toBe(rendus[0])
  })
})

describe('UsersManagement — inviter une personne (TR-23 à TR-26)', () => {
  const INVITEE = {
    ...USERS[1], id: 30, username: 'salma.b', email: 'salma.b@x.ma', is_active: true,
    invitation: { envoyee_le: '2027-01-02T10:00:00Z', expire_le: '2027-01-09T10:00:00Z', expiree: false },
  }
  const LECTURE = { id: 7, nom: 'Lecture seule', permissions: ['crm_voir'] }
  const VENDEUR = { id: 8, nom: 'Vendeur', permissions: ['crm_voir', 'crm_creer', 'stock_voir'] }
  let succes
  beforeEach(() => {
    succes = vi.spyOn(toast, 'success').mockImplementation(() => {})
    rolesApiMock.getRoles.mockResolvedValue({ data: [VENDEUR, LECTURE] })
  })
  afterEach(() => succes.mockRestore())
  const ouvrir = async () => {
    const user = userEvent.setup()
    const vue = renderPage()
    await screen.findAllByText('sami')
    await user.click(screen.getByRole('button', { name: 'Inviter une personne' }))
    return { user, ...vue, fenetre: await screen.findByRole('dialog') }
  }

  it('deux champs, aucun mot de passe, le rôle le plus limité avec sa phrase', async () => {
    apiMock.post.mockResolvedValue({ data: { compte: INVITEE, courriel_parti: true } })
    const { user, fenetre } = await ouvrir()
    expect(fenetre.querySelectorAll('input:not([type=hidden])')).toHaveLength(1)
    expect(within(fenetre).getByRole('combobox')).toHaveTextContent('Lecture seule')
    expect(within(fenetre).getByText('Lit seulement : Clients.')).toBeInTheDocument()
    await user.type(within(fenetre).getByLabelText(/Adresse e-mail/), 'salma.b@x.ma')
    expect(within(fenetre).queryByText(/lue par plusieurs personnes/)).toBeNull()
    await user.click(within(fenetre).getByRole('button', { name: "Envoyer l'invitation" }))
    expect(await screen.findByText('Invitation envoyée')).toBeInTheDocument()
    expect(apiMock.post.mock.calls[0].slice(0, 2)).toEqual(
      ['/users/inviter/', { email: 'salma.b@x.ma', role: 7 }])
    // Aucun lien n'est créé tant qu'on ne le demande pas.
    expect(apiMock.post).toHaveBeenCalledTimes(1)
  })

  it('la phrase dit ce que le rôle fait et ce qu’il lit, même hors des cartes de l’éditeur', () => {
    expect(phraseDuRole({ permissions: ['visites_voir', 'visites_creer', 'prix_vente_voir', 'kb_voir', 'stock_voir'] }))
      .toBe("Travaille dans : Visites techniques. Lit seulement : Stock et Base d'aide.")
    expect(phraseDuRole({ permissions: [] })).toBe("N'ouvre aucune application pour le moment.")
  })

  it('un envoi vide demande l’adresse e-mail, le seul champ de la fenêtre, sans rien envoyer', async () => {
    const { user, fenetre } = await ouvrir()
    await user.click(within(fenetre).getByRole('button', { name: "Envoyer l'invitation" }))
    expect(await within(fenetre).findByText('Donnez une adresse e-mail.')).toBeInTheDocument()
    expect(apiMock.post).not.toHaveBeenCalled()
  })

  it('une adresse commune avertit sans rien empêcher ; un refus se lit sous le champ', async () => {
    apiMock.post.mockRejectedValue({ response: { status: 409, data: { email: ['Un compte existe déjà pour cette adresse : nour.'] } } })
    const { user, fenetre } = await ouvrir()
    await user.type(within(fenetre).getByLabelText(/Adresse e-mail/), 'Contact@x.ma')
    expect(within(fenetre).getByRole('status')).toHaveTextContent(/lue par plusieurs personnes/)
    await user.click(within(fenetre).getByRole('button', { name: "Envoyer l'invitation" }))
    expect(await within(fenetre).findByText(/existe déjà pour cette adresse : nour/)).toBeInTheDocument()
    expect(within(fenetre).getByLabelText(/Adresse e-mail/)).toHaveValue('Contact@x.ma')
  })

  it('courriel non parti : le lien à copier est donné tout de suite', async () => {
    apiMock.post.mockImplementation((url) => Promise.resolve({
      data: url.endsWith('/lien/')
        ? { lien: 'https://erp.exemple.ma/nouveau-mot-de-passe#abc', expire_le: '2027-01-09T10:00:00Z' }
        : { compte: INVITEE, courriel_parti: false },
    }))
    const { user, fenetre } = await ouvrir()
    await user.type(within(fenetre).getByLabelText(/Adresse e-mail/), 'salma.b@x.ma')
    await user.click(within(fenetre).getByRole('button', { name: "Envoyer l'invitation" }))
    expect(await screen.findByText("Le courriel n'est pas parti")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText("Lien d'invitation")).toHaveValue(
      'https://erp.exemple.ma/nouveau-mot-de-passe#abc'))
    await user.click(screen.getByRole('button', { name: 'Copier le lien' }))
    await waitFor(() => expect(succes).toHaveBeenCalledWith('Lien copié.'))
    expect(await navigator.clipboard.readText()).toContain('#abc')
  })

  it('la ligne dit les dates ; renvoyer et annuler, après question', async () => {
    apiMock.get.mockResolvedValue({ data: [USERS[0], INVITEE] })
    apiMock.post.mockResolvedValue({ data: { compte: INVITEE, courriel_parti: true } })
    apiMock.delete.mockResolvedValue({})
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findAllByText('salma.b')
    const ligne = within([...container.querySelectorAll('table tbody tr')].find((tr) => tr.textContent.includes('salma.b')))
    expect(ligne.getByText('Invité le 2 janvier 2027, pas encore venu. Le lien expire le 9 janvier 2027.')).toBeInTheDocument()
    expect(ligne.queryByText('Actif')).toBeNull()
    await user.click(ligne.getByRole('button', { name: "Renvoyer l'invitation" }))
    await waitFor(() => expect(succes).toHaveBeenCalledWith("Invitation renvoyée à salma.b@x.ma. L'ancien lien ne sert plus."))
    await user.click(ligne.getByRole('button', { name: /^Plus d'actions sur la ligne/ }))
    await user.click(await screen.findByRole('menuitem', { name: "Annuler l'invitation" }))
    const boite = await screen.findByRole('alertdialog')
    expect(apiMock.delete).not.toHaveBeenCalled()
    await user.click(within(boite).getByRole('button', { name: "Annuler l'invitation" }))
    await waitFor(() => expect(apiMock.delete).toHaveBeenCalledWith('/users/30/invitation/'))
  })
})

describe('UsersManagement — la liste et la fiche (TR-28 à TR-40)', () => {
  const ilYA = (jours) => new Date(Date.now() - jours * 24 * 3600 * 1000).toISOString()
  const NOUR = {
    ...USERS[1], id: 20, username: 'nour', first_name: 'Nour', last_name: 'Alaoui', email: 'nour@x.ma',
    last_login: ilYA(2), totp_enabled: true, supervisor: null,
  }
  const ligneDe = async (container, nom) => {
    await screen.findAllByText(nom)
    return within([...container.querySelectorAll('table tbody tr')].find((tr) => tr.textContent.includes(nom)))
  }

  it('TR-28 : jamais connecté et absent depuis 90 jours se lisent sans ouvrir de fiche', async () => {
    apiMock.get.mockResolvedValue({ data: [
      USERS[0], NOUR,
      { ...NOUR, id: 21, username: 'karim', first_name: '', last_name: '', last_login: null, totp_enabled: false },
      { ...NOUR, id: 22, username: 'hind', first_name: '', last_name: '', last_login: ilYA(120), totp_enabled: null },
    ] })
    const { container } = renderPage()
    const karim = await ligneDe(container, 'karim')
    expect(karim.getByText('Jamais connecté')).toHaveClass('font-semibold')
    expect(karim.getByText('Absente')).toBeInTheDocument()
    expect((await ligneDe(container, 'hind')).getByText(/, il y a 120 jours$/)).toHaveClass('font-semibold')
    // Qui lit les comptes sans les gérer ne reçoit pas cette réponse : ni oui, ni non.
    expect((await ligneDe(container, 'hind')).queryByText('Absente')).toBeNull()
    const nour = await ligneDe(container, 'nour')
    expect(nour.getByText('Active')).toBeInTheDocument()
    expect(nour.queryByText(/il y a/)).toBeNull()
  })

  it('maquette Équipe : « Vous », dernière connexion en mots, et pas de colonne coupée', async () => {
    const maintenant = new Date(2027, 0, 2, 12, 0)
    const dit = (...d) => derniereConnexion({ last_login: new Date(...d).toISOString(), is_active: true }, maintenant.getTime()).texte
    expect(dit(2027, 0, 2, 8, 42)).toBe('Aujourd\'hui, 08:42')
    expect(dit(2027, 0, 1, 17, 20)).toBe('Hier, 17:20')
    expect(dit(2026, 11, 28, 17, 20)).toBe('Lundi, 17:20')
    expect(dit(2026, 11, 22, 9, 0)).toBe('22 décembre')
    expect(dit(2025, 11, 22, 9, 0)).toMatch(/^22 décembre 2025, il y a/)
    apiMock.get.mockResolvedValue({ data: [
      { ...USERS[0], first_name: 'Reda', is_active: true }, NOUR, { ...NOUR, id: 21, username: 'karim', is_active: false },
    ] })
    const { container } = renderPage()
    expect(await screen.findByText(/^3 personnes, dont 1 inactive\. Personne ne peut/)).toBeInTheDocument()
    expect((await ligneDe(container, 'Reda')).getByText('Vous')).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: /Email/ })).toBeNull()
  })
  const ouvrirFiche = async (donnees = [USERS[0], NOUR]) => {
    apiMock.get.mockResolvedValue({ data: donnees })
    const user = userEvent.setup()
    const { container } = renderPage()
    await user.click((await ligneDe(container, 'nour')).getByRole('button', { name: 'Modifier' }))
    return { user, fiche: await screen.findByRole('dialog') }
  }
  const saisir = (fiche, champs) => Object.entries(champs).forEach(([id, value]) => fireEvent.change(
    fiche.querySelector(`#edit-${id}`), { target: { value } }))
  const enregistrer = (user, fiche) => user.click(within(fiche).getByRole('button', { name: 'Enregistrer' }))

  it('TR-29 : prénom, nom et responsable se modifient dans la fiche', async () => {
    const { user, fiche } = await ouvrirFiche()
    expect(fiche.querySelector('#edit-first_name')).toHaveValue('Nour')
    saisir(fiche, { last_name: 'Bennani ' })
    await user.click(within(fiche).getByRole('combobox', { name: 'Responsable direct' }))
    await user.click(await screen.findByRole('option', { name: 'demo_admin' }))
    await enregistrer(user, fiche)
    await waitFor(() => expect(apiMock.patch).toHaveBeenCalledWith('/users/20/', expect.objectContaining(
      { first_name: 'Nour', last_name: 'Bennani', supervisor: 10 })))
  })

  it('TR-30 : un refus se lit dans la fiche, qui reste ouverte', async () => {
    const { user, fiche } = await ouvrirFiche()
    apiMock.patch.mockRejectedValueOnce({ response: { status: 400, data: { email: ['Saisissez une adresse e-mail valide.'] } } })
    await enregistrer(user, fiche)
    expect(await within(fiche).findByRole('alert')).toHaveTextContent('Saisissez une adresse e-mail valide.')
  })

  it('TR-32 : l’adresse ouvre la fiche ; la fonction remplace le poste écrit à la main', async () => {
    rolesApiMock.getPostes.mockResolvedValue({ data: [{ id: 5, intitule: 'Technicien terrain', role: 2 }] })
    apiMock.get.mockResolvedValue({ data: [USERS[0], { ...NOUR, poste: 'Technicien' }] })
    const user = userEvent.setup()
    renderPage('/admin/users?compte=20')
    const fiche = await screen.findByRole('dialog')
    expect(fiche.querySelector('#edit-poste')).toBeNull()
    expect(within(fiche).getByText('Notée à la main : Technicien. Choisissez-la dans la liste.')).toBeInTheDocument()
    await user.click(within(fiche).getByRole('combobox', { name: 'Fonction' }))
    await user.click(await screen.findByRole('option', { name: 'Technicien terrain' }))
    await enregistrer(user, fiche)
    await waitFor(() => expect(apiMock.patch).toHaveBeenCalledWith('/users/20/', expect.objectContaining({ fonction: 5, role: 2 })))
    expect(apiMock.patch.mock.calls[0][1]).not.toHaveProperty('poste')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('TR-49 : changer le rôle dit ce que la personne gagne et perd, et le bouton nomme le geste', async () => {
    rolesApiMock.getRoles.mockResolvedValue({ data: [
      { id: 2, nom: 'Vendeur', est_systeme: false, permissions: ['crm_voir', 'crm_creer', 'records_scope_soi'] },
      { id: 3, nom: 'Magasin', est_systeme: false, permissions: ['crm_voir', 'stock_voir'] },
    ] })
    const { user, fiche } = await ouvrirFiche([USERS[0], { ...NOUR, role: 2 }])
    expect(within(fiche).queryByText(/devient/)).toBeNull()
    await user.click(within(fiche).getByRole('combobox', { name: /^Rôle/ }))
    await screen.findByRole('option', { name: /^Magasin/ })
    expect(screen.queryByRole('option', { name: '—' })).toBeNull() // un rôle se remplace, il ne se vide pas
    await user.click(screen.getByRole('option', { name: /^Magasin/ }))
    expect(within(fiche).getByText(/devient Magasin$/)).toBeInTheDocument()
    expect(within(fiche).getByText('Gagne 1 droit')).toBeInTheDocument()
    expect(fiche).not.toHaveClass('modal') // l'ancienne classe coupait la fiche avant le bas de l'écran
    // Une seule surface défile : une liste à part cachait les droits perdus sur un téléphone.
    expect(within(fiche).getByText('Gagne 1 droit').parentElement.parentElement).not.toHaveClass('overflow-y-auto')
    expect(within(fiche).getByText('Perd 1 droit')).toBeInTheDocument()
    expect(within(fiche).getByText(/Tous les dossiers de la société\. Avant : Ses dossiers/)).toBeInTheDocument()
    await user.click(within(fiche).getByRole('button', { name: 'Enregistrer et donner ce rôle' }))
    await waitFor(() => expect(apiMock.patch).toHaveBeenCalledWith('/users/20/', expect.objectContaining({ role: 3 })))
  })

  it('TR-73, TR-76 : le motif du changement de rôle et le dernier jour d’accès partent avec la fiche', async () => {
    rolesApiMock.getRoles.mockResolvedValue({ data: [
      { id: 2, nom: 'Vendeur', est_systeme: false, permissions: ['crm_voir'] },
      { id: 3, nom: 'Magasin', est_systeme: false, permissions: ['stock_voir'] },
    ] })
    const { user, fiche } = await ouvrirFiche([USERS[0], { ...NOUR, role: 2 }])
    expect(fiche.querySelector('#edit-motif')).toBeNull()
    await user.click(within(fiche).getByRole('combobox', { name: /^Rôle/ }))
    await user.click(await screen.findByRole('option', { name: /^Magasin/ }))
    saisir(fiche, { motif: 'Remplace une collègue', fin: '2027-06-30' })
    await user.click(within(fiche).getByRole('button', { name: 'Enregistrer et donner ce rôle' }))
    await waitFor(() => expect(apiMock.patch).toHaveBeenCalledWith('/users/20/', expect.objectContaining({
      motif_role: 'Remplace une collègue', acces_jusquau: '2027-06-30' })))
  })

  it('TR-76 : passer le dernier jour d’accès à une date passée se confirme d’abord', async () => {
    const { user, fiche } = await ouvrirFiche()
    saisir(fiche, { fin: '2026-01-31' })
    await enregistrer(user, fiche)
    const question = await screen.findByRole('alertdialog')
    expect(apiMock.patch).not.toHaveBeenCalled()
    expect(question).toHaveTextContent("Terminer l'accès de Nour Alaoui ?")
    await user.click(within(question).getByRole('button', { name: 'Terminer son accès' }))
    await waitFor(() => expect(apiMock.patch).toHaveBeenCalledWith(
      '/users/20/', expect.objectContaining({ acces_jusquau: '2026-01-31', is_active: true })))
  })

  it('TR-76 : une date déjà passée ne redemande rien', async () => {
    const { user, fiche } = await ouvrirFiche([USERS[0], { ...NOUR, acces_jusquau: '2026-01-31' }])
    await enregistrer(user, fiche)
    await waitFor(() => expect(apiMock.patch).toHaveBeenCalled())
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('le choix de la photo et le menu de la ligne disent de qui il s’agit', async () => {
    const { fiche } = await ouvrirFiche()
    expect(within(fiche).getByLabelText('Photo de Nour Alaoui')).toHaveAttribute('type', 'file')
    expect(document.querySelector('[aria-label="Plus d\'actions sur la ligne : Nour Alaoui"]')).not.toBeNull()
  })

  it.each(['Nour', 'Alaoui', 'Magasin', 'nour@x.ma'])('chercher « %s » trouve la personne', async (mot) => {
    apiMock.get.mockResolvedValue({ data: [USERS[0], { ...NOUR, username: 'na20', role: 3, role_nom: 'Magasin' }] })
    const { container } = renderPage()
    await ligneDe(container, 'Nour Alaoui')
    fireEvent.change(screen.getByPlaceholderText(/^Rechercher un nom/), { target: { value: mot } })
    await waitFor(() => expect(container.querySelectorAll('table tbody tr')).toHaveLength(1))
    expect(container.querySelector('table tbody tr')).toHaveTextContent('Nour Alaoui')
  })

  it('TR-76 : la liste dit « Accès terminé » et « Actif jusqu’au »', async () => {
    apiMock.get.mockResolvedValue({ data: [
      { ...NOUR, acces_jusquau: '2026-01-31' }, { ...NOUR, id: 21, username: 'ali', acces_jusquau: '2099-01-31' }] })
    const { container } = renderPage()
    expect((await ligneDe(container, 'nour')).getByText(/^Accès terminé le 31/)).toBeInTheDocument()
    expect((await ligneDe(container, 'ali')).getByText(/^Actif jusqu'au 31/)).toBeInTheDocument()
  })

  it('TR-76 : une personne dont l’accès est terminé n’est plus proposée comme responsable', async () => {
    const { user, fiche } = await ouvrirFiche([USERS[0], NOUR, { ...NOUR, id: 21, username: 'ali', first_name: 'Ali', acces_jusquau: '2026-01-31' },
      { ...NOUR, id: 22, username: 'sara', first_name: 'Sara', acces_jusquau: '2099-01-31' }])
    await user.click(within(fiche).getByRole('combobox', { name: 'Responsable direct' }))
    expect(await screen.findByRole('option', { name: /Sara/ })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /Ali/ })).toBeNull()
  })

  describe('historique du compte', () => {
    const ligne = (id, plus) => ({ id, quand: '2026-12-30T09:15:00Z', qui: 'Reda', geste: 'Rôle', avant: 'Magasin', apres: 'Directeur', note: '', ...plus })
    const jouer = async (journal, permissions = ['roles_gerer', 'journal_activite_voir']) => {
      compteMock.actuel = { role: 'admin', role_nom: 'Directeur', permissions }
      const ouverte = await ouvrirFiche()
      apiMock.get.mockImplementation((url, config) => (url.includes('/journal/')
        ? journal(url, config) : Promise.resolve({ data: [USERS[0], NOUR] })))
      return ouverte
    }

    it('dit qui a changé quoi, et la suite se demande', async () => {
      const { user, fiche } = await jouer((_url, { params }) => Promise.resolve({ data: params.debut
        ? { total: 3, suite: null, lignes: [ligne(1, { geste: 'Personne invitée', qui: 'Automatique', avant: '' })] }
        : { total: 3, suite: 2, lignes: [ligne(3), ligne(2, { geste: 'Mot de passe', avant: '', apres: '', note: "Le mot de passe n'est jamais affiché." })] } }))
      await user.click(within(fiche).getByRole('button', { name: 'Historique du compte' }))
      const fenetre = await screen.findByRole('dialog', { name: /Historique du compte de Nour/ })
      const lignes = await within(fenetre).findAllByRole('listitem')
      expect(lignes[0]).toHaveTextContent(/RôleMagasin → Directeur30.*Reda/)
      expect(lignes[1]).toHaveTextContent("Le mot de passe n'est jamais affiché.")
      await user.click(within(fenetre).getByRole('button', { name: 'Voir plus ancien' }))
      expect(await within(fenetre).findByText('Personne invitée')).toBeInTheDocument()
      expect(within(fenetre).queryByRole('button', { name: 'Voir plus ancien' })).toBeNull()
      await user.click(within(fenetre).getByRole('button', { name: /Télécharger/ }))
      await waitFor(() => expect(apiMock.get).toHaveBeenCalledWith('/users/20/journal/export/', expect.objectContaining({ responseType: 'blob' })))
    })

    it('une lecture en échec se dit et se recommence', async () => {
      let essais = 0
      const { user, fiche } = await jouer(() => {
        essais += 1
        return essais === 1 ? Promise.reject(new Error('502')) : Promise.resolve({ data: { total: 0, suite: null, lignes: [] } })
      })
      await user.click(within(fiche).getByRole('button', { name: 'Historique du compte' }))
      expect(await screen.findByText(/L'historique n'a pas pu être lu/)).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: /Réessayer/ }))
      expect(await screen.findByText("Rien n'a encore changé sur ce compte")).toBeInTheDocument()
    })

    it('sans le droit du journal, le bouton n’est pas proposé', async () => {
      const { fiche } = await jouer(() => Promise.reject(new Error('jamais')), ['roles_gerer'])
      expect(within(fiche).queryByRole('button', { name: 'Historique du compte' })).toBeNull()
    })
  })

  it('TR-36 : « Bloqué jusqu’à », puis Débloquer depuis la ligne', async () => {
    const fin = new Date(Date.now() + 60 * 1000)
    const heure = fin.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    apiMock.get.mockResolvedValue({ data: [USERS[0], { ...NOUR, bloque_jusqua: fin.toISOString() }] })
    apiMock.post.mockResolvedValue({ data: { ...NOUR, bloque_jusqua: null } })
    const succes = vi.spyOn(toast, 'success')
    const user = userEvent.setup()
    const { container } = renderPage()
    const nour = await ligneDe(container, 'nour')
    expect(nour.getByText(new RegExp(`^Bloqué jusqu'à .*${heure}$`))).toBeInTheDocument()
    await user.click(nour.getByRole('button', { name: 'Débloquer' }))
    await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith('/users/20/debloquer/', {}, expect.anything()))
    expect((await ligneDe(container, 'nour')).getByText('Actif')).toBeInTheDocument()
    expect(succes).toHaveBeenCalledWith('Le compte de Nour Alaoui est débloqué : la personne peut se connecter.')
  })

  it('TR-37 : fermer tous ses appareils depuis la fiche, après question ; jamais les siens', async () => {
    apiMock.post.mockResolvedValue({ data: { fermes: 2 } })
    const succes = vi.spyOn(toast, 'success')
    const { user, fiche } = await ouvrirFiche([{ ...USERS[0], last_login: ilYA(0) }, NOUR])
    await user.click(within(fiche).getByRole('button', { name: 'Fermer tous ses appareils' }))
    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent(/Nour Alaoui/)
    expect(apiMock.post).not.toHaveBeenCalled()
    await user.click(within(boite).getByRole('button', { name: 'Fermer les appareils' }))
    await waitFor(() => expect(succes).toHaveBeenCalledWith('2 appareils fermés pour Nour Alaoui.'))
    expect(apiMock.post.mock.calls[0][0]).toBe('/users/20/fermer-appareils/')
    await user.click(within(fiche).getByRole('button', { name: 'Annuler' }))
    await user.click((await ligneDe(document, 'demo_admin')).getByRole('button', { name: 'Modifier' }))
    expect(within(await screen.findByRole('dialog')).queryByRole('button', { name: /appareils/ })).toBeNull()
  })

  it('TR-68 : « Téléphone perdu » remet la double vérification à zéro, après question ; jamais la sienne', async () => {
    apiMock.post.mockResolvedValue({ data: { ...NOUR, totp_enabled: false } })
    const { user, fiche } = await ouvrirFiche([{ ...USERS[0], totp_enabled: true }, NOUR])
    await user.click(within(fiche).getByRole('button', { name: 'Téléphone perdu' }))
    const boite = await screen.findByRole('alertdialog')
    expect(apiMock.post).not.toHaveBeenCalled()
    await user.click(within(boite).getByRole('button', { name: 'Retirer la double vérification' }))
    expect(await within(fiche).findByText(/Double vérification : absente/)).toBeInTheDocument()
    expect(apiMock.post.mock.calls[0][0]).toBe('/users/20/retirer-double-verification/')
    expect(within(fiche).queryByRole('button', { name: 'Téléphone perdu' })).toBeNull()
    await user.click(within(fiche).getByRole('button', { name: 'Annuler' }))
    await user.click((await ligneDe(document, 'demo_admin')).getByRole('button', { name: 'Modifier' }))
    expect(within(await screen.findByRole('dialog')).queryByRole('button', { name: 'Téléphone perdu' })).toBeNull()
  })

  it('TR-31 : Admin Ventes lit la liste sans aucun bouton d’écriture', async () => {
    compteMock.actuel = { role: 'responsable', role_nom: 'Admin Ventes', permissions: ['users_voir', 'crm_voir'] }
    apiMock.get.mockResolvedValue({ data: [USERS[0], NOUR] })
    const { container } = renderPage()
    expect((await ligneDe(container, 'nour')).queryAllByRole('button')).toEqual([])
    expect(container.querySelector('[role="checkbox"], input[type="checkbox"]')).toBeNull()
    for (const nom of [/Nouvel utilisateur/, /Inviter/]) expect(screen.queryByRole('button', { name: nom })).toBeNull()
    compteMock.actuel = {}
  })

  it('TR-34 : « Voir prix d’achat » donne les noms ; le rôle aussi', async () => {
    apiMock.get.mockResolvedValue({ data: [
      USERS[0], { ...NOUR, permissions: ['prix_achat_voir'] }, { ...USERS[1], role: 1 },
    ] })
    const user = userEvent.setup()
    const { container } = renderPage()
    await ligneDe(container, 'sami')
    const noms = () => [...container.querySelectorAll('table tbody tr')].map((tr) => ['demo_admin', 'nour', 'sami'].find((n) => tr.textContent.includes(n)))
    await user.selectOptions(screen.getByLabelText('Filtrer par droit'),
      screen.getByRole('option', { name: "Voir les prix d'achat et les marges" }))
    await waitFor(() => expect(noms()).toEqual(['demo_admin', 'nour']))
    await user.selectOptions(screen.getByLabelText('Filtrer par rôle'), 'Administrateur')
    await waitFor(() => expect(noms()).toEqual(['demo_admin']))
    await user.click(screen.getByRole('button', { name: 'Tout montrer' }))
    await waitFor(() => expect(noms()).toHaveLength(3))
  })

  it('TR-38 : une seule personne administre, l’écran avertit ; à deux, il se tait', async () => {
    const second = { ...NOUR, permissions: ['roles_gerer'] }
    apiMock.get.mockResolvedValue({ data: [USERS[0], { ...second, is_active: false }] })
    const vue = renderPage()
    expect(await screen.findByText(/demo_admin est la seule personne à administrer/)).toBeInTheDocument()
    vue.unmount()
    apiMock.get.mockResolvedValue({ data: [USERS[0], second] })
    const { container } = renderPage()
    await ligneDe(container, 'nour')
    expect(screen.queryByText(/seule personne à administrer/)).toBeNull()
  })

  it('TR-39 : changer le nom et l’adresse ensemble propose une invitation', async () => {
    const { user, fiche } = await ouvrirFiche()
    saisir(fiche, { first_name: 'Hind' })
    expect(within(fiche).queryByText(/Une autre personne/)).toBeNull()
    saisir(fiche, { email: 'hind@x.ma' })
    expect(within(fiche).getByText(/garde tout ce que Nour Alaoui a fait/)).toBeInTheDocument()
    await user.click(within(fiche).getByRole('button', { name: 'Inviter une personne' }))
    expect(await screen.findByLabelText(/Adresse e-mail/)).toBeInTheDocument()
    expect(apiMock.patch).not.toHaveBeenCalled()
  })
})
