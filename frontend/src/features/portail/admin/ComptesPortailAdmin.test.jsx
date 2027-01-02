import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/* PACT96 — Comptes portail (accès client) : liste + création + bascule Actif
   (révocation) + provisionnement d'accès. portailApi/crmApi mockés. */

vi.mock('../../../api/portailApi', () => ({
  default: {
    admin: {
      comptes: {
        liste: vi.fn(),
        creer: vi.fn(),
        ouvrirAcces: vi.fn(),
        patch: vi.fn(),
        provisionnerAcces: vi.fn(),
        renvoyerIdentifiants: vi.fn(),
        lienAcces: vi.fn(),
      },
    },
  },
}))
// ADRG97 — palier administrateur pilotable (défaut : admin, comme avant).
const etatAdmin = vi.hoisted(() => ({ admin: true }))
vi.mock('../../../hooks/useHasPermission', () => ({ useIsAdmin: () => etatAdmin.admin }))
vi.mock('../../../api/crmApi', () => ({
  default: { getClients: vi.fn(() => Promise.resolve({ data: [] })) },
}))

import portailApi from '../../../api/portailApi'
import crmApi from '../../../api/crmApi'
import ComptesPortailAdmin from './ComptesPortailAdmin'
import { toast } from '../../../ui'
import { enveloppe, pagine } from './paginationTest'
import { confirmer, renderPage } from './gestes.testHelpers'

afterEach(() => { cleanup(); vi.clearAllMocks(); etatAdmin.admin = true })

describe('ComptesPortailAdmin — PACT96', () => {
  // AUD141 — l'API ne sert PLUS le jeton en clair : la liste ne porte qu'un
  // aperçu non réutilisable (`token_apercu`, 4 derniers caractères), et le lien
  // complet ne s'obtient que par une action serveur journalisée.
  // Le fixture garde volontairement un `token_acces` (charge utile périmée ou
  // hostile) pour prouver que l'écran ne le rend JAMAIS, même s'il lui arrive.
  it('affiche la liste des comptes avec email, accès ouvert, sans aucun code technique', async () => {
    portailApi.admin.comptes.liste.mockResolvedValue({
      data: enveloppe([{
        id: 1, client: 12, client_nom: 'Omar Tazi', email: 'client@exemple.ma',
        identifiant: 'client@exemple.ma', token_acces: 'tok-abc123', token_apercu: '••••c123',
        actif: true, derniere_connexion: null, date_creation: '2026-08-01T10:00:00Z',
      }]),
    })
    renderPage(<ComptesPortailAdmin />)
    await waitFor(() => expect(
      screen.getAllByText('client@exemple.ma').length).toBeGreaterThan(0))
    expect(screen.queryByText('••••c123')).toBeNull()
    expect(screen.getAllByText('Ouvert').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Omar Tazi').length).toBeGreaterThan(0)
    // Statut actif : la bascule est rendue et cochée.
    expect(screen.getAllByRole('switch')[0]).toBeChecked()
    // Le jeton COMPLET n'apparaît nulle part — ni en cellule, ni ailleurs.
    expect(screen.queryAllByText('tok-abc123')).toHaveLength(0)
    expect(document.body.textContent).not.toContain('tok-abc123')
  })

  it('affiche un état vide quand aucun compte', async () => {
    portailApi.admin.comptes.liste.mockResolvedValue({ data: enveloppe([]) })
    renderPage(<ComptesPortailAdmin />)
    expect((await screen.findAllByText('Aucun compte portail')).length).toBeGreaterThan(0)
  })

  it('PT-47 — ouvre l’accès du client choisi dans la foulée, après confirmation', async () => {
    portailApi.admin.comptes.liste.mockResolvedValue({ data: enveloppe([]) })
    crmApi.getClients.mockResolvedValue({ data: [{ id: 5, nom: 'Alaoui', prenom: 'Nadia', email: 'n@x.ma' }, { id: 6, nom: 'Alaoui', prenom: 'Omar', telephone: '+212600000000' }] })
    let repondre
    portailApi.admin.comptes.ouvrirAcces.mockReturnValue(new Promise((ok) => { repondre = ok }))
    const user = userEvent.setup()
    renderPage(<ComptesPortailAdmin />)
    await user.click(await screen.findByRole('combobox', { name: 'Client' }))
    expect(await screen.findByRole('option', { name: 'Omar Alaoui — +212600000000' })).toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Nadia Alaoui — n@x.ma' }))
    await user.click(screen.getAllByRole('button', { name: 'Ouvrir un accès' })[0])
    // F2 — la question est posée, rien n'est encore écrit.
    await screen.findByText(/Ouvrir l'accès de Nadia Alaoui — n@x.ma/)
    // Question K — dit sur l'écran et dans la question : qui ne doit pas voir les montants reçoit le lien de suivi.
    expect(screen.getAllByText(/montre les montants .* seulement le lien de suivi du chantier\./)).toHaveLength(2)
    expect(portailApi.admin.comptes.ouvrirAcces).not.toHaveBeenCalled()
    await confirmer('Ouvrir l’accès')
    // N2 — l'attente se voit, et un second appui ne peut rien envoyer.
    const attente = await screen.findByRole('button', { name: 'En cours…' })
    expect(attente).toBeDisabled()
    expect(screen.getByText(/Ouverture de l’accès de Nadia Alaoui — n@x.ma en cours/)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    fireEvent.submit(attente.closest('form'))
    await new Promise((ok) => { setTimeout(ok, 50) })
    expect(screen.queryByRole('alertdialog')).toBeNull()
    repondre({ data: { compte_id: 31, cree: true, username: 'acme', email_envoye: true, detail: 'Accès portail créé.' } })
    expect(await screen.findByText('Accès portail créé.')).toBeInTheDocument()
    expect(portailApi.admin.comptes.ouvrirAcces.mock.calls).toEqual([['5']])
    expect(portailApi.admin.comptes.creer).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByText(/en cours/)).toBeNull())
  })

  it('F2 — annuler la question, ou un client sans e-mail : aucune ligne, aucun envoi', async () => {
    portailApi.admin.comptes.liste.mockResolvedValue({ data: enveloppe([]) })
    crmApi.getClients.mockResolvedValue({ data: [{ id: 5, nom: 'Alaoui', prenom: 'Nadia', email: 'n@x.ma' }, { id: 6, nom: 'Alaoui', prenom: 'Omar', telephone: '+212600000000' }] })
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    const user = userEvent.setup()
    renderPage(<ComptesPortailAdmin />)
    const choisirPuisOuvrir = async (nom) => {
      await user.click(await screen.findByRole('combobox', { name: 'Client' }))
      await user.click(await screen.findByRole('option', { name: nom }))
      await user.click(screen.getAllByRole('button', { name: 'Ouvrir un accès' })[0])
    }
    await choisirPuisOuvrir('Nadia Alaoui — n@x.ma')
    await confirmer('Annuler')
    await choisirPuisOuvrir('Omar Alaoui — +212600000000')
    await waitFor(() => expect(erreur).toHaveBeenCalledWith(expect.stringMatching(/adresse e-mail du client/)))
    expect(portailApi.admin.comptes.ouvrirAcces).not.toHaveBeenCalled()
    expect(portailApi.admin.comptes.provisionnerAcces).not.toHaveBeenCalled()
    erreur.mockRestore()
  })

  it('PT-47 — une ligne sans identifiant dit « Pas encore ouvert », sans interrupteur allumé', async () => {
    portailApi.admin.comptes.liste.mockResolvedValue({
      data: enveloppe([{ id: 3, client: 9, email: 'a@b.ma', identifiant: '', actif: true }]),
    })
    renderPage(<ComptesPortailAdmin />)
    expect((await screen.findAllByText('Pas encore ouvert')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('switch')).toBeNull()
    expect(screen.getAllByRole('button', { name: /Ouvrir l'accès/ }).length).toBeGreaterThan(0)
    // PT-48 — aucun mot de la machine.
    expect(document.body.textContent).not.toMatch(/jeton|serveur|hérité|provisionn/i)
  })

  it('révoque un compte actif via la bascule (jamais de filtrage client)', async () => {
    portailApi.admin.comptes.liste.mockResolvedValue({
      data: enveloppe([{
        id: 3, client: 9, email: 'a@b.ma', identifiant: 'a@b.ma', token_acces: 'tok-xyz',
        actif: true, derniere_connexion: null, date_creation: '2026-08-01T10:00:00Z',
      }]),
    })
    portailApi.admin.comptes.patch.mockResolvedValue({ data: {} })
    renderPage(<ComptesPortailAdmin />)
    await waitFor(() => expect(screen.getAllByText('a@b.ma').length).toBeGreaterThan(0))
    fireEvent.click(screen.getAllByRole('switch')[0])
    await confirmer('Révoquer')
    await waitFor(() => expect(portailApi.admin.comptes.patch)
      .toHaveBeenCalledWith(3, { actif: false }))
  })

  it('PT-20 — un premier appui sur « Révoquer » ne change rien : la confirmation nomme la personne', async () => {
    portailApi.admin.comptes.liste.mockResolvedValue({
      data: enveloppe([{ id: 3, client: 9, client_nom: 'Omar Tazi', email: 'a@b.ma', identifiant: 'a@b.ma', actif: true }]),
    })
    renderPage(<ComptesPortailAdmin />)
    await waitFor(() => expect(screen.getAllByText('a@b.ma').length).toBeGreaterThan(0))
    fireEvent.click(screen.getAllByRole('switch')[0])
    const dialogue = await confirmer("Garder l'accès")
    expect(dialogue).toHaveTextContent('Omar Tazi — a@b.ma')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(portailApi.admin.comptes.patch).not.toHaveBeenCalled()
  })

  it('PT-20 — rouvrir un accès révoqué ne demande pas de confirmation', async () => {
    portailApi.admin.comptes.liste.mockResolvedValue({
      data: enveloppe([{ id: 4, client: 9, email: 'a@b.ma', actif: false }]),
    })
    portailApi.admin.comptes.patch.mockResolvedValue({ data: {} })
    renderPage(<ComptesPortailAdmin />)
    await waitFor(() => expect(screen.getAllByText('a@b.ma').length).toBeGreaterThan(0))
    fireEvent.click(screen.getAllByRole('switch')[0])
    await waitFor(() => expect(portailApi.admin.comptes.patch).toHaveBeenCalledWith(4, { actif: true }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it("ADRG97 — hors administrateur, un compte révoqué n'offre pas d'interrupteur", async () => {
    etatAdmin.admin = false
    portailApi.admin.comptes.liste.mockResolvedValue({
      data: enveloppe([
        { id: 4, client: 14, email: 'revoque@exemple.ma', actif: false },
        { id: 5, client: 15, email: 'actif@exemple.ma', identifiant: 'actif@exemple.ma', actif: true },
      ]),
    })
    renderPage(<ComptesPortailAdmin />)
    await waitFor(() => expect(screen.getAllByRole('switch').length).toBeGreaterThanOrEqual(1))
    const actif = screen.getAllByRole('switch', { name: /Révoquer le compte actif@exemple\.ma/ })[0]
    expect(screen.queryByRole('switch', { name: /Activer le compte revoque@exemple\.ma/ })).toBeNull()
    expect(actif).not.toBeDisabled()
  })

  it('provisionne un accès et affiche le message renvoyé par le serveur', async () => {
    portailApi.admin.comptes.liste.mockResolvedValue({
      data: enveloppe([{
        id: 7, client: 4, email: 'c@d.ma', token_acces: 'tok-777',
        actif: true, derniere_connexion: null, date_creation: '2026-08-01T10:00:00Z',
      }]),
    })
    portailApi.admin.comptes.provisionnerAcces.mockResolvedValue({
      data: { detail: 'Accès portail créé — mot de passe temporaire envoyé par email.' },
    })
    renderPage(<ComptesPortailAdmin />)
    await waitFor(() => expect(screen.getAllByText('c@d.ma').length).toBeGreaterThan(0))
    fireEvent.click(screen.getAllByRole('button', { name: /Ouvrir l'accès/ })[0])
    await confirmer('Ouvrir l’accès')
    await waitFor(() => expect(portailApi.admin.comptes.provisionnerAcces).toHaveBeenCalledWith(7))
    expect(await screen.findByText('Accès portail créé — mot de passe temporaire envoyé par email.')).toBeTruthy()
  })

  it('PT-06 — e-mail non parti : dit, identifiant et adresse montrés, renvoi proposé', async () => {
    const ligne = { id: 7, client: 4, client_nom: 'Omar Tazi', email: 'c@d.ma', actif: true }
    portailApi.admin.comptes.liste
      .mockResolvedValueOnce({ data: enveloppe([ligne]) })
      .mockResolvedValue({ data: enveloppe([{ ...ligne, identifiant: 'c@d.ma' }]) })
    portailApi.admin.comptes.provisionnerAcces.mockResolvedValue({ data: {
      username: 'c@d.ma', adresse: 'https://erp.test/portail/client', email_envoye: false,
      detail: 'Accès portail créé — e-mail non opérationnel : identifiants non envoyés.',
    } })
    portailApi.admin.comptes.renvoyerIdentifiants.mockResolvedValue({ data: {
      username: 'c@d.ma', email_envoye: true, detail: 'Nouveaux identifiants envoyés à c@d.ma.',
    } })
    const succes = vi.spyOn(toast, 'success')
    renderPage(<ComptesPortailAdmin />)
    fireEvent.click((await screen.findAllByRole('button', { name: /Ouvrir l'accès/ }))[0])
    await confirmer('Ouvrir l’accès')
    const echec = await screen.findByRole('alert')
    expect(echec.textContent).toContain('identifiants non envoyés')
    expect(echec.textContent).toContain('Identifiant : c@d.ma')
    expect(echec.textContent).toContain('https://erp.test/portail/client')
    expect(succes).not.toHaveBeenCalled()
    fireEvent.click(within(echec).getByRole('button', { name: 'Renvoyer par e-mail' }))
    expect(portailApi.admin.comptes.renvoyerIdentifiants).not.toHaveBeenCalled()
    await confirmer('Renvoyer')
    expect(await screen.findByText('Nouveaux identifiants envoyés à c@d.ma.')).toBeTruthy()
    expect(portailApi.admin.comptes.renvoyerIdentifiants).toHaveBeenCalledWith(7)
    expect((await screen.findAllByRole('button', { name: 'Renvoyer les identifiants à c@d.ma' })).length)
      .toBeGreaterThan(0)
  })
})

describe("ZB-3 — aucun lien n'ouvre l'accès : l'écran dit comment le client entre", () => {
  it("copie l'adresse de connexion servie, sans promettre qu'elle donne accès", async () => {
    portailApi.admin.comptes.liste.mockResolvedValue({
      data: enveloppe([{ id: 8, client: 6, email: 'e@f.ma', identifiant: 'e@f.ma-2', actif: true }]),
    })
    const adresse = 'https://exemple.ma/portail/client'
    portailApi.admin.comptes.lienAcces.mockResolvedValue({ data: { lien: adresse } })
    const user = userEvent.setup()
    const ecrire = vi.spyOn(navigator.clipboard, 'writeText')
    const succes = vi.spyOn(toast, 'success')
    renderPage(<ComptesPortailAdmin />)
    await waitFor(() => expect(screen.getAllByText('e@f.ma').length).toBeGreaterThan(0))
    expect(screen.queryByRole('button', { name: /Copier le lien/ })).toBeNull()
    expect(document.body.textContent).toContain(
      'il reçoit par e-mail son identifiant et un mot de passe temporaire')
    expect(document.body.textContent).not.toContain('invalide l\'ancien lien')
    await user.click(screen.getAllByRole('button', {
      name: "Copier l'adresse de connexion pour e@f.ma",
    })[0])
    await waitFor(() => expect(ecrire).toHaveBeenCalledWith(adresse))
    await waitFor(() => expect(succes).toHaveBeenCalledWith(expect.stringContaining(
      "le client s'y connecte avec l'identifiant e@f.ma-2 et son mot de passe")))
    // PT-07 — rien ne dit que le client a reçu un e-mail.
    expect(succes.mock.calls.flat().join(' ')).not.toMatch(/re[çc]u|e-mail/)
    expect(portailApi.admin.comptes.lienAcces).toHaveBeenCalledWith(8)
  })

  it('PT-07 — aucun accès ouvert : la phrase copiée le dit', async () => {
    portailApi.admin.comptes.liste.mockResolvedValue({
      data: enveloppe([{ id: 9, client: 6, email: 'e@f.ma', identifiant: '', actif: true }]),
    })
    portailApi.admin.comptes.lienAcces.mockResolvedValue({ data: { lien: 'https://exemple.ma/portail/client' } })
    userEvent.setup()
    const succes = vi.spyOn(toast, 'success')
    renderPage(<ComptesPortailAdmin />)
    fireEvent.click((await screen.findAllByRole('button', {
      name: "Copier l'adresse de connexion pour e@f.ma",
    }))[0])
    await waitFor(() => expect(succes).toHaveBeenCalledWith(
      expect.stringContaining("aucun accès n'est encore ouvert")))
  })
})

describe('ERR-QAH-PORTAIL-CLIENTS-TRONQUES-50 — tous les clients sont proposés', () => {
  it('suit la pagination : les clients au-delà de la page 1 sont sélectionnables', async () => {
    portailApi.admin.comptes.liste.mockResolvedValue({ data: enveloppe([]) })
    const page = (n, ids) => ({
      data: {
        count: 3,
        next: n === 1 ? '/crm/clients/?page=2' : null,
        results: ids.map((id) => ({ id, nom: `Client ${id}` })),
      },
    })
    crmApi.getClients.mockImplementation((params) => Promise.resolve(
      params?.page === 2 ? page(2, [3]) : page(1, [1, 2]),
    ))
    renderPage(<ComptesPortailAdmin />)
    await waitFor(() => expect(crmApi.getClients).toHaveBeenCalledWith({ page: 2, page_size: 200 }))
    const user = userEvent.setup()
    await user.click(screen.getByRole('combobox', { name: 'Client' }))
    expect(await screen.findByRole('option', { name: 'Client 3' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Client 1' })).toBeInTheDocument()
  })
})

describe('ADOC32 — toutes les pages des comptes portail', () => {
  it('57 comptes sur deux pages', async () => {
    // Ordering serveur -id : la page 1 porte les ids 57..8, la page 2 les 7..1.
    // Le plus ancien (id 1) n'était donc JAMAIS affiché ni révocable.
    const revoques = new Set()
    portailApi.admin.comptes.liste.mockImplementation(pagine(57, (n) => {
      const id = 58 - n
      return {
        id, client: 100 + id, email: `c${id}@x.ma`, identifiant: `c${id}@x.ma`,
        actif: !revoques.has(id), derniere_connexion: null, date_creation: '2026-08-01T10:00:00Z',
      }
    }))
    portailApi.admin.comptes.patch.mockImplementation((id, payload) => {
      if (payload.actif === false) revoques.add(id)
      return Promise.resolve({ data: {} })
    })
    renderPage(<ComptesPortailAdmin />)
    expect((await screen.findAllByText('1–25 sur 57')).length).toBeGreaterThan(0)
    expect(portailApi.admin.comptes.liste).toHaveBeenCalledWith({ page: 2, page_size: 200 })
    // Aller à la dernière page de l'écran : le plus ancien compte est là.
    fireEvent.click(screen.getAllByRole('button', { name: 'Page suivante' })[0])
    fireEvent.click(screen.getAllByRole('button', { name: 'Page suivante' })[0])
    await waitFor(() => expect(screen.getAllByText('c1@x.ma').length).toBeGreaterThan(0))
    fireEvent.click(screen.getAllByRole('switch', { name: 'Révoquer le compte c1@x.ma' })[0])
    await confirmer('Révoquer')
    await waitFor(() => expect(portailApi.admin.comptes.patch)
      .toHaveBeenCalledWith(1, { actif: false }))
    // Persistance : le rechargement relit TOUTES les pages et le statut révoqué.
    await waitFor(() => expect(portailApi.admin.comptes.liste.mock.calls.length).toBeGreaterThanOrEqual(4))
  })
})

describe('BUR-2 — le responsable sans droit d\'administrateur', () => {
  it('ferme un accès ; les gestes que le serveur lui refuse ne sont pas proposés, et il lit qui les fait', async () => {
    etatAdmin.admin = false
    portailApi.admin.comptes.liste.mockResolvedValue({ data: enveloppe([{ id: 1, client: 12, client_nom: 'Omar Tazi',
      email: 'o@exemple.ma', identifiant: '', actif: true, derniere_connexion: null, date_creation: '2026-08-01T10:00:00Z' }]) })
    renderPage(<ComptesPortailAdmin />)
    await waitFor(() => expect(screen.getAllByText('Omar Tazi').length).toBeGreaterThan(0))
    for (const nom of [/Ouvrir l'accès/, /Copier l'adresse de connexion/]) {
      expect(screen.queryByRole('button', { name: nom })).toBeNull()
    }
    expect(screen.getByText(/réservés à un administrateur/)).toBeInTheDocument()
    // F13 — la liste se cherche par le nom du client.
    fireEvent.change(screen.getByPlaceholderText('Rechercher…'), { target: { value: 'introuvable' } })
    await waitFor(() => expect(screen.queryByText('Omar Tazi')).toBeNull())
    fireEvent.change(screen.getAllByPlaceholderText('Rechercher…')[0], { target: { value: 'Tazi' } })
    // La recherche surligne le mot trouvé : le nom est alors coupé en deux éléments.
    await waitFor(() => expect(document.body.textContent).toContain('Omar Tazi'))
  })
})
