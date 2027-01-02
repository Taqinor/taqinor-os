import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'

/* VX31 — boîte de réception SAV : sur grand viewport (≥1280px), `TicketDetail`
   rend un panneau latéral PERSISTANT (aside) à côté de la liste au lieu du
   `Sheet` plein-tiroir ; sous ce seuil, le `Sheet` reste le fallback mobile/
   tablette inchangé. On simule `matchMedia` aux deux points de rupture, comme
   `ResponsiveDialog.test.jsx` (M158) le fait déjà pour le même mécanisme. */

vi.mock('../../api/savApi', async () => (await import('./__tests__/ticketDetailTestKit')).savApiDetailMock({
  // AERR25 — le PATCH de « Enregistrer » (thunk updateTicket réel).
  updateTicket: vi.fn((id, data) => Promise.resolve({ data: { id, ...data } })),
  // XS-F5 — la date de tournée passe par l'action `replanifier` (lecture seule au PATCH).
  replanifierTicket: vi.fn((id, date) => Promise.resolve({
    data: { id, reference: 'SAV-1', statut: 'en_cours', date_tournee: date },
  })),
  getTicket: vi.fn(() => Promise.resolve({ data: { id: 1, reference: 'SAV-1', statut: 'en_cours' } })),
}))

vi.mock('../../api/axios', async () => (await import('./__tests__/ticketDetailTestKit')).axiosVideMock())

vi.mock('../../api/installationsApi', async () => {
  const kit = await import('./__tests__/ticketDetailTestKit')
  // XS-F4 — la liste des chantiers (le serveur n'a pas de filtre par client).
  return { default: { ...kit.installationsApiVideMock().default, getInstallations: vi.fn(() => Promise.resolve({ data: [] })) } }
})

// XS-B4 — la fiche de l'équipement s'ouvre par-dessus le ticket (module réel
// éprouvé par EquipementsPage.test.jsx).
vi.mock('./EquipementsPage', () => ({
  EquipementDetail: ({ equipement }) => <div>Fiche {equipement.numero_serie}</div>,
}))

import api from '../../api/axios'
import savApi from '../../api/savApi'
import installationsApi from '../../api/installationsApi'
import userEvent from '@testing-library/user-event'
import { TicketDetail } from '../../components/sav/TicketDetail'
import { makeTicketStore } from './__tests__/ticketDetailTestKit'
import { mockMatchMedia } from '../../test/matchMedia'
import { isAnyFormDirty } from '../../ui/useDirtyGuard'
import { ymdLocal } from './ticketsLogique'

afterEach(() => { cleanup(); vi.clearAllMocks() })

// Stub matchMedia déterministe : `desktop=true` fait matcher la requête
// `min-width: 1280px` (chemin panneau latéral) ; `desktop=false` la fait
// échouer (chemin Sheet plein-tiroir).

const baseTicket = {
  id: 1, reference: 'SAV-1', statut: 'en_cours', type: 'correctif',
  priorite: 'normale', sous_garantie: 'non', sous_garantie_effectif: 'non',
  couverture: 'a_determiner', devis_id_ext: null, facture_id_ext: null,
}

function renderDetail(auth) {
  const store = makeTicketStore(auth)
  return render(
    <Provider store={store}>
      <TicketDetail ticket={baseTicket} onClose={() => {}} onSaved={() => {}} />
    </Provider>,
  )
}

describe('TicketDetail — ERR-SAV-TECH-USERS-403 liste des utilisateurs', () => {
  const appelsUsers = () => api.get.mock.calls.filter(([url]) => url === '/users/')

  it("n'appelle pas GET /users/ pour un Technicien (permission servie absente)", async () => {
    mockMatchMedia(true)
    renderDetail({ role: 'normal', role_nom: 'Technicien', permissions: ['sav_voir'] })
    await screen.findByText('SAV-1', { exact: false })
    expect(appelsUsers()).toHaveLength(0)
  })

  it("ne propose comme technicien ni un compte de portail ni un compte désactivé", async () => {
    mockMatchMedia(true)
    const avant = api.get.getMockImplementation()
    api.get.mockImplementation((url, opts) => (url === '/users/' ? Promise.resolve({ data: [
      { id: 1, username: 'sami', portee: 'interne' },
      { id: 2, username: 'amal' },
      { id: 3, username: 'client-portail', portee: 'portail_client' },
      { id: 4, username: 'ancien', is_active: false },
    ] }) : avant(url, opts)))
    const user = userEvent.setup()
    renderDetail({ role: 'normal', permissions: ['users_gerer', 'sav_gerer', 'sav_reassign'] })
    await waitFor(() => expect(appelsUsers().length).toBeGreaterThan(0))
    await user.click(screen.getByRole('combobox', { name: 'Technicien responsable' }))
    await screen.findByRole('option', { name: 'sami' })
    expect(screen.getByRole('option', { name: 'amal' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'client-portail' })).not.toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'ancien' })).not.toBeInTheDocument()
    api.get.mockImplementation(avant)
  })

  it('appelle GET /users/ quand users_gerer est servie', async () => {
    mockMatchMedia(true)
    renderDetail({ role: 'normal', permissions: ['users_gerer'] })
    await screen.findByText('SAV-1', { exact: false })
    expect(appelsUsers()).toHaveLength(1)
  })

  it('appelle GET /users/ pour le palier admin', async () => {
    mockMatchMedia(true)
    renderDetail({ role: 'admin', permissions: [] })
    await screen.findByText('SAV-1', { exact: false })
    expect(appelsUsers()).toHaveLength(1)
  })
})

describe('TicketDetail — VX31 split-view desktop vs Sheet mobile/tablette', () => {
  it('sur grand viewport (≥1280px) rend un panneau latéral persistant (aside), jamais un tiroir', async () => {
    mockMatchMedia(true)
    renderDetail()
    await screen.findByText('SAV-1', { exact: false })
    // Panneau latéral : un <aside> nommé, pas de rôle dialog (aucun tiroir/portail modal).
    const aside = document.querySelector('aside')
    expect(aside).toBeTruthy()
    expect(aside.getAttribute('aria-label')).toMatch(/SAV-1/)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('sous 1280px retombe sur le Sheet plein-tiroir (fallback inchangé)', async () => {
    mockMatchMedia(false)
    renderDetail()
    await screen.findByText('SAV-1', { exact: false })
    // Tiroir Sheet : rôle dialog rendu via portail Radix ; aucun <aside>.
    expect(document.querySelector('[role="dialog"]')).toBeTruthy()
    expect(document.querySelector('aside')).toBeNull()
  })
})

describe('TicketDetail — AERR25 la fiche suit le ticket sélectionné', () => {
  it('rerender A → B puis Enregistrer : PATCH de B avec les champs de B', async () => {
    mockMatchMedia(true)
    const ticketA = {
      ...baseTicket, id: 1, reference: 'SAV-1', priorite: 'urgente', description: 'Onduleur HS',
    }
    const ticketB = {
      ...baseTicket, id: 2, reference: 'SAV-2', priorite: 'normale', description: 'Panneau fissuré',
    }
    const store = makeTicketStore()
    const fiche = (t) => (
      <Provider store={store}>
        <TicketDetail ticket={t} onClose={() => {}} onSaved={() => {}} />
      </Provider>
    )
    const { rerender } = render(fiche(ticketA))
    await screen.findByText('SAV-1', { exact: false })
    rerender(fiche(ticketB))
    await screen.findByText('SAV-2', { exact: false })
    expect(document.querySelector('aside').getAttribute('aria-label')).toMatch(/SAV-2/)
    fireEvent.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await waitFor(() => expect(savApi.updateTicket).toHaveBeenCalled())
    const [id, data] = savApi.updateTicket.mock.calls[0]
    expect(id).toBe(2)
    // Rien n'a été touché : rien n'est envoyé. Une fiche restée sur A enverrait
    // ses propres priorité et description (≠ celles de B) : le garde AERR25 tient.
    expect(data).toEqual({})
  })

  it('AERR159 — note tapée puis autre ticket : demande d\'abord', async () => {
    mockMatchMedia(true)
    renderDetail()
    const note = await screen.findByPlaceholderText(/Écrire une note/)
    expect(isAnyFormDirty()).toBe(false)
    fireEvent.change(note, { target: { value: 'Pièce remplacée sur site' } })
    // `selectionner` demande par isAnyFormDirty() : la note seule doit le rendre vrai.
    await waitFor(() => expect(isAnyFormDirty()).toBe(true))
    fireEvent.change(note, { target: { value: '' } })
    await waitFor(() => expect(isAnyFormDirty()).toBe(false))
  })

  it('AERR160 — champ modifié puis Fermer : demande', async () => {
    mockMatchMedia(true)
    const onClose = vi.fn()
    render(
      <Provider store={makeTicketStore()}><ConfirmProvider>
        <TicketDetail ticket={{ ...baseTicket, description: 'Onduleur HS' }} onClose={onClose} onSaved={() => {}} />
      </ConfirmProvider></Provider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1)) // rien saisi : fermeture directe
    fireEvent.change(await screen.findByDisplayValue('Onduleur HS'), { target: { value: 'Onduleur HS + fusible' } })
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }))
    const boite = await screen.findByRole('alertdialog')
    expect(boite.textContent).toContain('Quitter sans enregistrer ?')
    fireEvent.click(within(boite).getByRole('button', { name: 'Rester' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.getByDisplayValue('Onduleur HS + fusible')).toBeInTheDocument()
  })

  it('AERR184 — panneau étroit : note tapée puis Échap demande, Rester garde la note', async () => {
    mockMatchMedia(false)
    const onClose = vi.fn()
    render(
      <Provider store={makeTicketStore()}><ConfirmProvider>
        <TicketDetail ticket={baseTicket} onClose={onClose} onSaved={() => {}} />
      </ConfirmProvider></Provider>,
    )
    const note = await screen.findByPlaceholderText(/Écrire une note/)
    fireEvent.change(note, { target: { value: 'Pièce remplacée sur site' } })
    fireEvent.keyDown(note, { key: 'Escape', code: 'Escape' })
    const boite = await screen.findByRole('alertdialog')
    fireEvent.click(within(boite).getByRole('button', { name: 'Rester' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByDisplayValue('Pièce remplacée sur site')).toBeInTheDocument()
  })

  it('rerender A → B puis Annuler le ticket : la boîte nomme SAV-2', async () => {
    mockMatchMedia(true)
    const store = makeTicketStore()
    const fiche = (t) => (
      <Provider store={store}>
        <TicketDetail ticket={t} onClose={() => {}} onSaved={() => {}} />
      </Provider>
    )
    const { rerender } = render(fiche({ ...baseTicket, id: 1, reference: 'SAV-1' }))
    await screen.findByText('SAV-1', { exact: false })
    rerender(fiche({ ...baseTicket, id: 2, reference: 'SAV-2' }))
    await screen.findByText('SAV-2', { exact: false })
    fireEvent.click(screen.getByRole('button', { name: /Annuler le ticket/ }))
    const boite = await screen.findByRole('alertdialog')
    expect(boite.textContent).toContain('Annuler ce ticket ?')
    expect(boite.textContent).toContain('SAV-2')
  })
})

describe('TicketDetail — XS-S4 en-tête de décision', () => {
  it('statut, priorité, technicien et « Mettre à jour » sont en tête, une seule fois chacun', async () => {
    mockMatchMedia(true)
    renderDetail()
    await screen.findByText('SAV-1', { exact: false })
    const decision = screen.getByRole('region', { name: 'Décision' })
    for (const nom of ['Statut', 'Priorité', 'Technicien responsable']) {
      expect(within(decision).getByRole('combobox', { name: nom })).toBeInTheDocument()
    }
    expect(within(decision).getByRole('button', { name: 'Mettre à jour' })).toBeInTheDocument()
    // Pas de doublon dans le corps : un seul de chaque dans toute la fiche.
    expect(screen.getAllByRole('combobox').filter((c) => c.textContent === 'Normale')).toHaveLength(1)
    expect(screen.getAllByRole('combobox').filter((c) => c.textContent === 'En cours')).toHaveLength(1)
    expect(screen.getAllByRole('combobox').filter((c) => c.textContent === '— Non assigné —')).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: /Mettre à jour/ })).toHaveLength(1)
  })
})

describe('TicketDetail — XS-F5 date de tournée dans l\'en-tête', () => {
  const planifie = { ...baseTicket, date_tournee: '2026-07-10', description: 'Onduleur HS' }
  const ouvrir = async (ticket = planifie, auth) => {
    mockMatchMedia(true)
    render(
      <Provider store={makeTicketStore(auth)}>
        <TicketDetail ticket={ticket} onClose={() => {}} onSaved={() => {}} />
      </Provider>,
    )
    await screen.findByText('SAV-1', { exact: false })
    return screen.getByLabelText('Date de tournée')
  }
  const enregistrer = () => fireEvent.click(screen.getByRole('button', { name: 'Mettre à jour' }))

  it('montre la date du calendrier ; une nouvelle date passe par « replanifier » seul', async () => {
    const date = await ouvrir()
    expect(date).toHaveValue('2026-07-10')
    fireEvent.change(date, { target: { value: '2026-07-12' } })
    enregistrer()
    await waitFor(() => expect(savApi.replanifierTicket).toHaveBeenCalledWith(1, '2026-07-12'))
    expect(savApi.updateTicket).not.toHaveBeenCalled()
  })

  it('« Demain » pose la date de demain sans ouvrir de calendrier', async () => {
    const date = await ouvrir({ ...baseTicket, date_tournee: null })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Demain' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Demain' }))
    const demain = new Date()
    demain.setDate(demain.getDate() + 1)
    expect(date).toHaveValue(ymdLocal(demain))
  })

  it('« Demain » un samedi : le bouton pose et nomme le lundi, jamais le dimanche', async () => {
    const reel = savApi.getJourTravaille
    savApi.getJourTravaille = vi.fn((d) => Promise.resolve({ data: {
      date: d, travaille: d === '2099-03-09', prochain: '2099-03-09' } }))
    const date = await ouvrir({ ...baseTicket, date_tournee: null })
    const lundi = await screen.findByRole('button', { name: 'lun. 9' })
    expect(screen.queryByRole('button', { name: 'Demain' })).toBeNull()
    fireEvent.click(lundi)
    expect(date).toHaveValue('2099-03-09')
    expect(screen.queryByText(/jour non travaillé/)).toBeNull()
    savApi.getJourTravaille = reel
  })

  it('une date non travaillée tapée à la main : l’écran avertit et propose le jour suivant', async () => {
    savApi.getJourTravaille = vi.fn((d) => Promise.resolve({ data: {
      date: d, travaille: d === '2099-03-09', prochain: '2099-03-09' } }))
    const date = await ouvrir({ ...baseTicket, date_tournee: null })
    fireEvent.change(date, { target: { value: '2099-03-08' } })
    expect(await screen.findByText(/jour non travaillé\. Le client verra cette date\./)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /lundi 9 mars/ }))
    expect(date).toHaveValue('2099-03-09')
    await waitFor(() => expect(screen.queryByText(/jour non travaillé/)).toBeNull())
  })

  it('date refusée : dit que le reste est enregistré, pas la date', async () => {
    savApi.replanifierTicket.mockRejectedValueOnce({ response: { data: { detail: 'Refusé.' } } })
    const date = await ouvrir()
    fireEvent.change(screen.getByDisplayValue('Onduleur HS'), { target: { value: 'Onduleur HS + fusible' } })
    fireEvent.change(date, { target: { value: '2026-07-12' } })
    enregistrer()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Vos modifications sont enregistrées, mais pas la date de tournée : Refusé.')
    expect(savApi.updateTicket).toHaveBeenCalledWith(1, { description: 'Onduleur HS + fusible' })
  })

  it('champs refusés : la date n\'est pas envoyée, et le message le dit', async () => {
    savApi.updateTicket.mockRejectedValueOnce({ response: { data: { detail: 'Refusé.' } } })
    const date = await ouvrir()
    fireEvent.change(screen.getByDisplayValue('Onduleur HS'), { target: { value: 'autre' } })
    fireEvent.change(date, { target: { value: '2026-07-12' } })
    enregistrer()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Refusé. La date de tournée n\'est pas enregistrée non plus.')
    expect(savApi.replanifierTicket).not.toHaveBeenCalled()
  })

  it('une date vidée est annoncée puis retirée', async () => {
    const date = await ouvrir()
    fireEvent.change(date, { target: { value: '' } })
    expect(screen.getByText('La date du vendredi 10 juillet sera retirée avec « Mettre à jour ».')).toBeInTheDocument()
    enregistrer()
    await waitFor(() => expect(savApi.replanifierTicket).toHaveBeenCalledWith(1, null))
    await waitFor(() => expect(screen.queryByText(/sera retirée/)).toBeNull())
    expect(date).toHaveValue('')
    expect(savApi.updateTicket).not.toHaveBeenCalled()
  })

  it('sans « sav_gerer », la date se lit seulement', async () => {
    const date = await ouvrir(planifie, { role: 'normal', permissions: ['sav_voir'] })
    expect(date).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Demain' })).not.toBeInTheDocument()
  })
})

describe('TicketDetail — XS-F4 chantier et équipement bornés au client', () => {
  const chantiers = [
    { id: 12, reference: 'CH-1', site_ville: 'Rabat', client: 5 },
    { id: 13, reference: 'CH-AUTRE', client: 6 },
    { id: 14, reference: 'CH-2', client: 5 },
  ]
  const sansChantier = { ...baseTicket, statut: 'nouveau', client: 5, client_nom: 'Alaoui' }
  const rendre = (ticket, auth) => {
    mockMatchMedia(true)
    return render(
      <Provider store={makeTicketStore(auth)}>
        <MemoryRouter>
          <TicketDetail ticket={ticket} onClose={() => {}} onSaved={() => {}} />
        </MemoryRouter>
      </Provider>,
    )
  }
  const servirChantiers = () => installationsApi.getInstallations.mockImplementation(
    () => Promise.resolve({ data: chantiers }))

  it('sans chantier : dit pourquoi il en faut un, puis le choisir et « Planifier » passe', async () => {
    const user = userEvent.setup()
    servirChantiers()
    savApi.planifierTicket = vi.fn(() => Promise.resolve({
      data: { ...sansChantier, statut: 'planifie', installation: 12 },
    }))
    rendre(sansChantier)
    expect(screen.getByText(/aucune intervention ne peut être planifiée/)).toBeInTheDocument()
    await user.click(await screen.findByRole('combobox', { name: 'Chantier' }))
    expect(screen.queryByRole('option', { name: /CH-AUTRE/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'CH-1 — Rabat' }))
    await waitFor(() => expect(savApi.getEquipements).toHaveBeenCalledWith(
      expect.objectContaining({ installation: 12 })))
    await user.click(screen.getByRole('combobox', { name: 'Statut' }))
    await user.click(await screen.findByRole('option', { name: 'Planifié' }))
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await waitFor(() => expect(savApi.planifierTicket).toHaveBeenCalledWith(1))
    expect(savApi.updateTicket).toHaveBeenCalledWith(1, { installation: 12 })
    expect(savApi.updateTicket.mock.invocationCallOrder[0])
      .toBeLessThan(savApi.planifierTicket.mock.invocationCallOrder[0])
  }, 60000)

  it("l'appareil déjà lié se lit même si la liste du chantier n'arrive pas", async () => {
    savApi.getEquipements.mockImplementationOnce(() => new Promise(() => {}))
    rendre({ ...sansChantier, installation: 12, equipement: 9,
      equipement_produit: 'Onduleur 5 kW', equipement_serie: 'SN-9' })
    expect(await screen.findByRole('combobox', { name: /Équipement/ }))
      .toHaveTextContent('Onduleur 5 kW — SN-9')
  })

  it("sans date d'ouverture saisie, « Ouvert le » montre la date de création", () => {
    rendre({ ...sansChantier, date_ouverture: null, date_creation: '2026-12-30T10:00:00Z' })
    expect(screen.getByDisplayValue('30/12/2026')).toBeInTheDocument()
  })

  it("changer de chantier retire l'équipement de l'ancien", async () => {
    const user = userEvent.setup()
    servirChantiers()
    rendre({ ...sansChantier, installation: 12, installation_reference: 'CH-1', equipement: 7 })
    await user.click(await screen.findByRole('combobox', { name: 'Chantier' }))
    await user.click(screen.getByRole('option', { name: 'CH-2' }))
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await waitFor(() => expect(savApi.updateTicket).toHaveBeenCalledWith(
      1, { installation: 14, equipement: null }))
  }, 60000)

  it('sans le droit de lire les chantiers : valeur en lecture seule, aucun appel', () => {
    rendre({ ...sansChantier, installation: 12, installation_reference: 'CH-1' },
      { role: 'normal', permissions: ['sav_voir', 'sav_gerer'] })
    expect(screen.getByDisplayValue('CH-1')).toHaveAttribute('readonly')
    expect(screen.queryByRole('combobox', { name: 'Chantier' })).not.toBeInTheDocument()
    expect(installationsApi.getInstallations).not.toHaveBeenCalled()
  })

  it('liste des chantiers refusée : la fiche reste en lecture seule, sans erreur', async () => {
    installationsApi.getInstallations.mockImplementation(
      () => Promise.reject({ response: { status: 403, data: { detail: 'Interdit.' } } }))
    rendre({ ...sansChantier, installation: 12, installation_reference: 'CH-1' })
    await waitFor(() => expect(installationsApi.getInstallations).toHaveBeenCalled())
    expect(screen.getByDisplayValue('CH-1')).toHaveAttribute('readonly')
    expect(screen.queryByRole('combobox', { name: 'Chantier' })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('TicketDetail — XS-B4 sections repliées, fil humain, équipement en un clic', () => {
  const rendre = (ticket = baseTicket) => {
    mockMatchMedia(true)
    return render(
      <Provider store={makeTicketStore({ role: 'admin', permissions: ['sav_gerer'] })}>
        <MemoryRouter>
          <TicketDetail ticket={ticket} onClose={() => {}} onSaved={() => {}} />
        </MemoryRouter>
      </Provider>,
    )
  }

  it('les sections secondaires sont repliées, l’historique reste ouvert', () => {
    rendre()
    for (const titre of ['Cause et remède', 'Pièces jointes et étiquettes', 'Suivi client & SLA',
      'Interventions', 'Pièces consommées', 'Instructions']) {
      expect(screen.getByText(titre).closest('details')).not.toHaveAttribute('open')
    }
    expect(screen.getByText('Historique').closest('details')).toHaveAttribute('open')
  })

  it('les notes se lisent ; les événements automatiques attendent derrière un bouton', async () => {
    const avant = savApi.getTicketHistorique.getMockImplementation()
    savApi.getTicketHistorique.mockImplementation(() => Promise.resolve({ data: [
      { id: 3, kind: 'modification', field_label: 'Priorité', old_value: 'Normale', new_value: 'Haute', created_at: '2026-07-02T10:00:00Z' },
      { id: 2, kind: 'note', body: 'Carte à remplacer.', created_at: '2026-07-02T09:00:00Z' },
      { id: 1, kind: 'creation', body: 'Ticket créé', created_at: '2026-07-01T10:00:00Z' },
    ] }))
    rendre()
    expect(await screen.findByText('Carte à remplacer.')).toBeInTheDocument()
    expect(screen.queryByText('Ticket créé')).not.toBeInTheDocument()
    expect(screen.queryByText('Priorité :')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'voir 2 événements automatiques' }))
    expect(screen.getByText('Ticket créé')).toBeInTheDocument()
    expect(screen.getByText('Priorité :')).toBeInTheDocument()
    savApi.getTicketHistorique.mockImplementation(avant)
  })

  it('client, chantier, équipement et garantie précèdent le reste ; la fiche équipement s’ouvre en un clic', async () => {
    savApi.getEquipement = vi.fn(() => Promise.resolve({ data: { id: 7, numero_serie: 'SN-4471' } }))
    rendre({ ...baseTicket, client_nom: 'Alaoui', equipement: 7 })
    const contexte = screen.getByRole('region', { name: 'Client et équipement' })
    expect(within(contexte).getByText('Alaoui')).toBeInTheDocument()
    expect(within(contexte).getByText(/Sous garantie :/)).toBeInTheDocument()
    expect(contexte.compareDocumentPosition(screen.getByText('Ouvert le'))
      & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(within(contexte).getByRole('button', { name: /Fiche de l’équipement/ }))
    expect(await screen.findByText('Fiche SN-4471')).toBeInTheDocument()
    expect(savApi.getEquipement).toHaveBeenCalledWith(7)
  })
})
