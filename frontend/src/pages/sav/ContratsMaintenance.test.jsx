import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, fireEvent, screen, waitFor, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { ContratStatutPill } from './ContratsMaintenance.jsx'

/* J144 — refonte SAV : les contrats de maintenance affichent leur statut via
   StatusPill. `ContratStatutPill` encode le mapping (inactif > visite due >
   à jour) ; la couleur n'est jamais le seul signal — le libellé FR reste. */

// WIR230/WIR231 — Tournée préventive, Rentabilité (gardée prix_achat_voir).
// savApi/crmApi/installationsApi/axios mockés (patron
// EquipementFiabilitePanel.test.jsx pour le store redux).
const { getContrats, getTourneePreventive, planifierTournee, getMessageClient,
  getRentabiliteContrats, saveContratOm, genererVisitesDues } = vi.hoisted(() => ({
  genererVisitesDues: vi.fn(),
  getContrats: vi.fn(() => Promise.resolve({ data: [] })),
  getTourneePreventive: vi.fn(),
  planifierTournee: vi.fn(),
  getMessageClient: vi.fn(),
  getRentabiliteContrats: vi.fn(),
  saveContratOm: vi.fn(),
}))
vi.mock('../../api/savApi', () => ({
  default: {
    saveContratOm: (...a) => saveContratOm(...a),
    genererVisitesDues: (...a) => genererVisitesDues(...a),
    getContrats: (...a) => getContrats(...a),
    getTourneePreventive: (...a) => getTourneePreventive(...a),
    planifierTournee: (...a) => planifierTournee(...a),
    getMessageClient: (...a) => getMessageClient(...a),
    getRentabiliteContrats: (...a) => getRentabiliteContrats(...a),
    getTickets: vi.fn(() => Promise.resolve({ data: [] })),
    getEquipements: vi.fn(() => Promise.resolve({ data: [] })),
  },
}))
vi.mock('../../api/crmApi', () => ({
  default: { getClients: vi.fn(() => Promise.resolve({ data: [] })) },
}))
vi.mock('../../api/installationsApi', () => ({
  default: { getInstallations: vi.fn(() => Promise.resolve({ data: [] })) },
}))
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(() => Promise.resolve({ data: [] })) },
}))

import { Component as ContratsMaintenance, PrestationsOmEditor } from './ContratsMaintenance.jsx'
import { documentContrat } from '../../test/fixtures/contractSamples'
import api from '../../api/axios'

function makeStore(permissions = [], role) {
  return configureStore({
    reducer: { auth: (state = { role_nom: 'Responsable', role, permissions }) => state },
  })
}
// D8 — compte de bureau hérité par défaut : il écrit les contrats.
function renderPage(permissions = [], role = 'responsable') {
  // DataTable a besoin d'un <Router> (useSearchParams) et d'un <ThemeProvider>
  // (useDensity) — patron DataTable.test.jsx.
  return render(
    <Provider store={makeStore(permissions, role)}>
      <MemoryRouter>
        <ThemeProvider>
          <ContratsMaintenance />
        </ThemeProvider>
      </MemoryRouter>
    </Provider>,
  )
}

beforeEach(() => { vi.clearAllMocks(); getContrats.mockResolvedValue({ data: [] }) })
afterEach(() => cleanup())

describe('ContratsMaintenance — Tournée préventive (WIR230)', () => {
  it('affiche la file dans l’ordre SERVEUR et planifie exactement {ticket_ids, date_tournee, technicien_id}', async () => {
    getTourneePreventive.mockResolvedValue({
      data: {
        results: [
          { id: 2, reference: 'SAV-PROCHE', client_nom: 'Client B', distance_km: 1.2 },
          { id: 1, reference: 'SAV-LOIN', client_nom: 'Client A', distance_km: 9.4 },
        ],
      },
    })
    planifierTournee.mockResolvedValue({ data: { tickets_planifies: 1 } })
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('radio', { name: 'Tournée' }))
    await waitFor(() => expect(getTourneePreventive).toHaveBeenCalled())

    const refs = (await screen.findAllByText(/SAV-(PROCHE|LOIN)/))
      .map((el) => el.textContent)
    // Ordre SERVEUR respecté (jamais retrié côté écran) : PROCHE avant LOIN.
    expect(refs[0]).toMatch(/SAV-PROCHE/)
    expect(refs[1]).toMatch(/SAV-LOIN/)

    await user.click(screen.getByLabelText('Sélectionner SAV-PROCHE'))
    const dateInput = screen.getByLabelText('Date de tournée')
    await user.type(dateInput, '2026-09-01')
    await user.click(screen.getByRole('button', { name: 'Planifier la tournée' }))

    await waitFor(() => expect(planifierTournee).toHaveBeenCalledWith({
      ticket_ids: [2], date_tournee: '2026-09-01', technicien_id: null,
    }))
  })

  it('propose le message D18 du rendez-vous posé ou déplacé, un par un', async () => {
    getTourneePreventive.mockResolvedValue({
      data: {
        results: [
          { id: 4, reference: 'SAV-4', date_tournee: null },
          { id: 5, reference: 'SAV-5', date_tournee: '2099-03-01' },
        ],
      },
    })
    planifierTournee.mockResolvedValue({ data: { tickets_planifies: 2 } })
    getMessageClient.mockResolvedValue({ data: { texte: 'Bonjour', lien_wa: 'https://wa.me/1' } })
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('radio', { name: 'Tournée' }))
    await screen.findByText(/SAV-4/)
    await user.click(screen.getByLabelText('Sélectionner SAV-4'))
    await user.click(screen.getByLabelText('Sélectionner SAV-5'))
    await user.type(screen.getByLabelText('Date de tournée'), '2099-03-06')
    await user.click(screen.getByRole('button', { name: 'Planifier la tournée' }))

    expect(await screen.findByText('Clients à prévenir')).toBeInTheDocument()
    expect(getMessageClient).toHaveBeenCalledWith(4, { cas: 'rdv_pose' })
    expect(getMessageClient).toHaveBeenCalledWith(5, { cas: 'rdv_deplace', ancienne_date: '2099-03-01' })
  })

  it('affiche l’erreur FR du serveur sans planifier', async () => {
    getTourneePreventive.mockResolvedValue({
      data: { results: [{ id: 3, reference: 'SAV-3', client_nom: 'Client C' }] },
    })
    planifierTournee.mockRejectedValue({
      response: { data: { detail: 'Technicien inconnu.' } },
    })
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('radio', { name: 'Tournée' }))
    await screen.findByText(/SAV-3/)
    await user.click(screen.getByLabelText('Sélectionner SAV-3'))
    await user.type(screen.getByLabelText('Date de tournée'), '2026-09-01')
    await user.click(screen.getByRole('button', { name: 'Planifier la tournée' }))

    expect(await screen.findByText('Technicien inconnu.')).toBeInTheDocument()
  })

  // ADRG114 — `/users/` est réservé au palier admin ou à `users_gerer` (ASEC10).
  it('sans droit de lister les comptes : aucun GET /users/ au montage', async () => {
    const appelsUsers = () => api.get.mock.calls.filter(([url]) => url === '/users/').length
    for (const [permissions, role] of [[['sav_voir'], 'normal'], [['sav_gerer'], 'normal']]) {
      renderPage(permissions, role) // Commercial puis Technicien du registre
      await waitFor(() => expect(getContrats).toHaveBeenCalled())
      cleanup()
    }
    expect(appelsUsers()).toBe(0)
    renderPage([], 'admin')
    await waitFor(() => expect(appelsUsers()).toBe(1))
  })
})

describe('ContratsMaintenance — D-ACAL-165 contrat servi sans prix (Technicien)', () => {
  it('le contrat est listé ; ni « NaN » ni « 0 DH » quand `prix` est absent', async () => {
    getContrats.mockResolvedValue({ data: [{
      id: 7, client: 3, client_nom: 'Client D165', periodicite: 'annuelle', actif: true,
      due: false, prochaine_visite: null, prestations: [],
    }] })
    renderPage(['sav_voir'], 'normal')
    expect((await screen.findAllByText(/Client D165/)).length).toBeGreaterThan(0)
    const texte = document.body.textContent
    expect(texte).not.toMatch(/NaN/)
    expect(texte).not.toMatch(/(^|\D)0(,00)? DH/)
  })
})

describe('ContratsMaintenance — ACNC35 génération des visites dues', () => {
  it('« Générer les visites dues » désactivé pendant genererVisitesDues', async () => {
    let finir
    genererVisitesDues.mockImplementationOnce(() => new Promise((ok) => { finir = ok }))
    renderPage()
    const bouton = await screen.findByRole('button', { name: /Générer les visites dues/ })
    await userEvent.click(bouton)
    expect(genererVisitesDues).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByRole('button', { name: /Générer les visites dues/ })).toBeDisabled())
    finir({ data: { ok: true, tickets_generes: 0 } })
    await waitFor(() => expect(screen.getByRole('button', { name: /Générer les visites dues/ })).not.toBeDisabled())
  })
})

describe('ContratsMaintenance — Rentabilité (WIR231, gardée prix_achat_voir)', () => {
  it('n’expose PAS l’onglet Rentabilité sans la permission (aucune valeur de coût dans le DOM)', () => {
    renderPage([]) // pas de prix_achat_voir
    expect(screen.queryByRole('radio', { name: 'Rentabilité' })).not.toBeInTheDocument()
  })

  it('avec la permission : affiche revenu/coût/marge triés par le SERVEUR', async () => {
    // Fable review — le sélecteur réel (apps/sav/selectors.py:811-821,
    // rentabilite_contrat) ne renvoie QUE contrat_id/client_id/
    // installation_id/revenu/cout/marge/nb_visites/marge_par_visite —
    // jamais `client_nom`. Le mock reflète cette forme réelle ; l'écran
    // retombe donc sur son fallback « Contrat #N » (jamais un nom inventé).
    getRentabiliteContrats.mockResolvedValue({
      data: {
        results: [
          { contrat_id: 1, client_id: 11, revenu: 100, cout: 900, marge: -800, marge_par_visite: -800 },
          { contrat_id: 2, client_id: 22, revenu: 2000, cout: 200, marge: 1800, marge_par_visite: 1800 },
        ],
      },
    })
    const user = userEvent.setup()
    renderPage(['prix_achat_voir'])

    await user.click(screen.getByRole('radio', { name: 'Rentabilité' }))
    await waitFor(() => expect(getRentabiliteContrats).toHaveBeenCalled())
    expect(await screen.findByText('Contrat #1')).toBeInTheDocument()
    expect(screen.getByText('Contrat #2')).toBeInTheDocument()
  })
})

const DOT_CLASS = {
  neutral: 'bg-muted-foreground', success: 'bg-success', danger: 'bg-destructive',
}

describe('ContratStatutPill (J144 — statut contrat → ton + libellé FR)', () => {
  it('contrat inactif → point neutre, libellé « Inactif »', () => {
    const { container } = render(<ContratStatutPill contrat={{ actif: false }} />)
    expect(screen.getByText('Inactif')).toBeInTheDocument()
    expect(container.querySelector(`.${DOT_CLASS.neutral}`)).toBeTruthy()
  })

  it('contrat actif avec visite due → point danger, libellé « Visite due »', () => {
    const { container } = render(<ContratStatutPill contrat={{ actif: true, due: true }} />)
    expect(screen.getByText('Visite due')).toBeInTheDocument()
    expect(container.querySelector(`.${DOT_CLASS.danger}`)).toBeTruthy()
  })

  it('contrat actif à jour → point succès, libellé « À jour »', () => {
    const { container } = render(<ContratStatutPill contrat={{ actif: true, due: false }} />)
    expect(screen.getByText('À jour')).toBeInTheDocument()
    expect(container.querySelector(`.${DOT_CLASS.success}`)).toBeTruthy()
  })

  it('inactif l’emporte même si une visite est due', () => {
    render(<ContratStatutPill contrat={{ actif: false, due: true }} />)
    expect(screen.getByText('Inactif')).toBeInTheDocument()
  })
})

/* CIQ648 — prestations O&M, fréquences et prix « à renseigner », délai
   d'intervention en heures. Les charges utiles viennent du contrat PARTAGÉ
   `apps/sav/contract_samples/contrat_om.json` (PACT10), jamais d'un mock. */
describe('ContratsMaintenance — prestations O&M (CIQ648)', () => {
  const CONTRAT = documentContrat('sav', 'contrat_om')

  it('contrat créé depuis un devis → 4 prestations « à renseigner », aucun nombre pré-rempli', () => {
    render(<PrestationsOmEditor contrat={CONTRAT.exemple_vide} />)
    for (const p of CONTRAT.exemple_vide.prestations) {
      const ligne = screen.getByTestId(`prestation-${p.id}`)
      expect(ligne).toHaveTextContent(p.libelle)
      const frequence = screen.getByLabelText(`${p.libelle} — fréquence par an`)
      expect(frequence).toHaveValue(null)
      expect(frequence).toHaveAttribute('step', 'any')
      expect(screen.getByLabelText(`${p.libelle} — prix HT`)).toHaveValue(null)
    }
    expect(screen.getAllByText('à renseigner')).toHaveLength(8)
    expect(screen.getByLabelText("Délai d'intervention (heures)")).toHaveValue(null)
    expect(screen.getByText('Vide : non engagé.')).toBeInTheDocument()
  })

  it('fréquence 2 saisie → PATCH du contrat avec la valeur telle quelle', async () => {
    saveContratOm.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    const contrat = CONTRAT.exemple_vide
    render(<PrestationsOmEditor contrat={contrat} />)
    await user.type(screen.getByLabelText('Nettoyage des modules — fréquence par an'), '2')
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(() => expect(saveContratOm).toHaveBeenCalledTimes(1))
    const [id, corps] = saveContratOm.mock.calls[0]
    expect(id).toBe(contrat.id)
    expect(corps.delai_intervention_heures).toBeNull()
    expect(corps.prestations).toEqual(contrat.prestations.map((p) => ({
      id: p.id, incluse: false,
      frequence_an: p.type === 'nettoyage' ? '2' : null, prix_ht: null,
    })))
  })

  it('le refus 400 du serveur s’affiche sous le champ fautif', async () => {
    saveContratOm.mockRejectedValue({ response: { data: {
      delai_intervention_heures: ['Doit être supérieur ou égal à 0.'] } } })
    const user = userEvent.setup()
    render(<PrestationsOmEditor contrat={CONTRAT.exemple_vide} />)
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('supérieur ou égal')
    expect(screen.getByLabelText("Délai d'intervention (heures)"))
      .toHaveAttribute('aria-invalid', 'true')
  })

  it('enregistrer → rouvrir → enregistrer sans toucher = même PATCH', async () => {
    saveContratOm.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    render(<PrestationsOmEditor contrat={CONTRAT.exemple} />)
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(() => expect(saveContratOm).toHaveBeenCalledTimes(1))
    const premier = saveContratOm.mock.calls[0][1]
    expect(premier.delai_intervention_heures).toBe('48')
    cleanup()
    // Rouvrir = la charge utile renvoyée par le serveur, ré-affichée telle quelle.
    const rouvert = {
      ...CONTRAT.exemple,
      delai_intervention_heures: premier.delai_intervention_heures,
      prestations: CONTRAT.exemple.prestations.map((p) => ({
        ...p, ...premier.prestations.find((q) => q.id === p.id),
      })),
    }
    render(<PrestationsOmEditor contrat={rouvert} />)
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(() => expect(saveContratOm).toHaveBeenCalledTimes(2))
    expect(saveContratOm.mock.calls[1][1]).toEqual(premier)
  })
})

describe('ContratsMaintenance — D8 le technicien lit sans prix ni geste', () => {
  it('ni prix, ni création, ni édition ; le bureau les garde', async () => {
    getContrats.mockResolvedValue({ data: [{ id: 3, client_nom: 'Ferme Nord', periodicite: 'annuel', actif: true }] })
    renderPage(['sav_voir', 'sav_gerer', 'equipement_voir'], 'normal')
    expect((await screen.findAllByText('Ferme Nord')).length).toBeGreaterThan(0)
    expect(screen.queryByText('Prix')).toBeNull()
    expect(screen.queryByText('Récurrent')).toBeNull()
    expect(screen.queryByRole('button', { name: /Générer les visites dues|Ajouter|Désactiver|O&M/ })).toBeNull()
    // Dater une tournée touche des tickets, pas des contrats : il le garde.
    getTourneePreventive.mockResolvedValue({ data: [{ id: 1, reference: 'SAV-1' }] })
    fireEvent.click(screen.getByRole('radio', { name: 'Tournée' }))
    expect(await screen.findByRole('button', { name: 'Planifier la tournée' })).toBeInTheDocument()
    cleanup()
    renderPage(['sav_voir', 'sav_gerer', 'prix_vente_voir'], 'responsable')
    expect((await screen.findAllByText('Prix')).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /Générer les visites dues/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ajouter/ })).toBeInTheDocument()
  })
})
