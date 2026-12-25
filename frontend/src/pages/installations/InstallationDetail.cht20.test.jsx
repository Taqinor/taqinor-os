import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { screen, cleanup, waitFor } from '@testing-library/react'
import { renderInstallationDetail } from '../../test/installationDetailHarness'
import { polyfillResizeObserver } from '../../test/selectNatif'
import userEvent from '@testing-library/user-event'

/* ============================================================================
   CHT20 — Fiche chantier : la passerelle vers ses satellites.
   ----------------------------------------------------------------------------
   La section « Autour de ce chantier » (onglet Aperçu) rassemble des liens
   pré-remplis `?chantier=<id>` vers les écrans satellites btp_chantier
   (Réserves, RFI, Journal, Avenants, DGD) — chacun un deep-link RÉEL déjà lu
   par l'écran cible (CHT19), jamais une URL ad hoc (règle WIR176) — + un
   lien vers le RegulatoryDossier du devis quand il existe (couche SÉPARÉE de
   la section 82-21 inline). Fin du parcours « re-sélectionner le même
   chantier dans 4 menus ».
   ========================================================================== */

beforeAll(polyfillResizeObserver)

const mocks = vi.hoisted(() => ({
  getReglementaire: vi.fn(),
  getVisitesResume: vi.fn(),
  getVisite: vi.fn(),
  getEquipements: vi.fn(),
  getTickets: vi.fn(),
  getContrats: vi.fn(),
}))

vi.mock('../../api/visitesApi', () => ({
  default: {
    getVisitesResume: (...a) => mocks.getVisitesResume(...a),
    getVisite: (...a) => mocks.getVisite(...a),
  },
}))

vi.mock('../../api/installationsApi', async () => ({
  default: {
    ...(await import('../../test/selectNatif')).installationsLecturesVides,
  },
}))

vi.mock('../../api/savApi', () => ({
  default: {
    getEquipements: (...a) => mocks.getEquipements(...a),
    getTickets: (...a) => mocks.getTickets(...a),
    getContrats: (...a) => mocks.getContrats(...a),
  },
}))

vi.mock('../../api/crmApi', async () => (await import('../../test/selectNatif')).crmApiMock)

vi.mock('../../api/ventesApi', async () => ({
  default: {
    ...(await import('../../test/selectNatif')).ventesApiMock.default,
    getReglementaire: (...args) => mocks.getReglementaire(...args),
  },
}))

const navigateMock = vi.fn()
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, useNavigate: () => navigateMock }
})

import InstallationDetail from './InstallationDetail'
import { exempleContrat } from '../../test/fixtures/contractSamples'

const CHANTIER = {
  id: 601,
  reference: 'CH-CHT20-601',
  statut: 'signe',
  annule: false,
  client: 12,
  client_nom: 'Client CHT20',
  devis: 88,
  devis_reference: 'DEV-CHT20-0088',
  bom: [],
}

afterEach(() => { cleanup(); vi.clearAllMocks() })

beforeEach(() => {
  mocks.getReglementaire.mockResolvedValue({ data: { results: [] } })
  for (const k of ['getEquipements', 'getTickets', 'getContrats']) mocks[k].mockResolvedValue({ data: [] })
})

describe('InstallationDetail — « Autour de ce chantier » (CHT20)', () => {
  it('ACHT65 — aucun bouton ne mène à /btp-chantier/* (module parqué, aucune route)', async () => {
    renderInstallationDetail(CHANTIER)
    await screen.findByRole('button', { name: /Voir le devis/ })
    for (const label of ['Réserves', 'RFI', 'Journal', 'Avenants', 'DGD']) {
      expect(screen.queryByRole('button', { name: label })).toBeNull()
    }
    expect(navigateMock).not.toHaveBeenCalledWith(expect.stringContaining('/btp-chantier'))
  })

  it('affiche le lien « Dossier réglementaire » quand un RegulatoryDossier existe pour le devis, et navigue vers la liste', async () => {
    mocks.getReglementaire.mockResolvedValue({
      data: { results: [{ id: 3, devis: CHANTIER.devis, statut: 'depose', statut_label: 'Déposé' }] },
    })
    const user = userEvent.setup()
    renderInstallationDetail(CHANTIER)

    const bouton = await screen.findByRole('button', { name: /Dossier réglementaire \(Déposé\)/ })
    await user.click(bouton)
    expect(navigateMock).toHaveBeenCalledWith('/ventes/dossiers-reglementaires')
    expect(mocks.getReglementaire).toHaveBeenCalledWith(
      'dossiers-reglementaires', expect.objectContaining({ devis: CHANTIER.devis }))
  })

  it("masque le lien « Dossier réglementaire » quand aucun dossier n'existe", async () => {
    renderInstallationDetail(CHANTIER)
    await waitFor(() => expect(mocks.getReglementaire).toHaveBeenCalled())
    await waitFor(() => expect(
      screen.queryByRole('button', { name: /Dossier réglementaire/ }),
    ).toBeNull())
  })
})

// AVIS16/AVIS17 — bloc « Visite technique » du chantier (feu vert, photos, mesures).
describe('InstallationDetail — AVIS16 : visite technique du chantier', () => {
  const AUTH = { role: 'admin', permissions: ['installation_gerer', 'visites_voir'] }

  it('feu vert + vignettes par emplacement + mesures de la visite validée', async () => {
    mocks.getVisitesResume.mockResolvedValue({ data: [{
      id: 88, statut: 'validee', statut_libelle: 'Validée (feu vert)', date_prevue: '2026-11-17',
      heure_debut: '09:30', duree_minutes: 60, technicien: null, completude_pourcent: 100,
      photos_count: 1, url: '/visites/88',
    }] })
    mocks.getVisite.mockResolvedValue({ data: {
      checklist: [{ categorie: 'toiture', libelle: 'Toiture', slots: [{
        code: 'toit_vue', libelle: 'Vue générale du toit',
        photos: [{ id: 31, url: '/api/django/records/attachments/31/telecharger/', filename: 'toit-1.jpg' }],
      }] }],
      mesures: { toiture: { pente_deg: 15, orientation: 'sud', obstacles_notes: '' } },
    } })
    renderInstallationDetail(CHANTIER, AUTH)
    await waitFor(() => expect(screen.getByTestId('visite-chantier-feu')).toHaveTextContent('Feu vert'))
    expect(mocks.getVisitesResume).toHaveBeenCalledWith(expect.objectContaining({ installation: CHANTIER.id }))
    expect(mocks.getVisite).toHaveBeenCalledWith(88)
    await waitFor(() => expect(screen.getByAltText('toit-1.jpg')).toBeInTheDocument())
    expect(screen.getByText('pente deg')).toBeInTheDocument()
    expect(screen.getByText('sud')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ouvrir' })).toHaveAttribute('href', '/visites/88')
  })

  it('sans visite : état vide explicite', async () => {
    mocks.getVisitesResume.mockResolvedValue({ data: [] })
    renderInstallationDetail(CHANTIER, AUTH)
    await waitFor(() => expect(screen.getByText('Aucune visite technique pour ce chantier.')).toBeInTheDocument())
    expect(mocks.getVisite).not.toHaveBeenCalled()
  })
})

// ACHT1447 — pas de refus 403 SAV à l'ouverture pour un profil sans droit de lecture SAV.
describe('InstallationDetail — ACHT1447 : lectures SAV conditionnées au droit', () => {
  it('sans droit SAV, la fiche n\'appelle ni getEquipements ni getTickets ni getContrats', async () => {
    renderInstallationDetail(CHANTIER, { role: 'responsable', role_nom: 'Admin Ventes', permissions: ['installation_gerer'] })
    await waitFor(() => expect(mocks.getReglementaire).toHaveBeenCalled())
    expect(mocks.getEquipements).not.toHaveBeenCalled()
    expect(mocks.getTickets).not.toHaveBeenCalled()
    expect(mocks.getContrats).not.toHaveBeenCalled()
  })

  it('avec les droits SAV, les trois lectures partent comme avant', async () => {
    renderInstallationDetail(CHANTIER, { role: 'responsable', role_nom: 'Responsable SAV', permissions: ['installation_gerer', 'equipement_voir', 'sav_voir'] })
    await waitFor(() => expect(mocks.getEquipements).toHaveBeenCalled())
    await waitFor(() => expect(mocks.getTickets).toHaveBeenCalled())
    await waitFor(() => expect(mocks.getContrats).toHaveBeenCalled())
  })

  it('équipements : « Aucun » seulement au compte qui peut les lire, sinon le droit manquant est dit', async () => {
    const compte = (permissions) => ({ role: 'responsable', role_nom: 'Technicien', permissions })
    const ouvrir = async () => userEvent.setup().click(await screen.findByRole('tab', { name: /Matériel/ }))
    const { unmount } = renderInstallationDetail(CHANTIER, compte(['installation_gerer']))
    await ouvrir()
    expect(await screen.findByText('Équipements : votre compte n’a pas le droit de les voir.')).toBeInTheDocument()
    expect(screen.queryByText('Aucun équipement enregistré sur ce chantier.')).toBeNull()
    unmount()
    renderInstallationDetail(CHANTIER, compte(['installation_gerer', 'equipement_voir']))
    await ouvrir()
    expect(await screen.findByText('Aucun équipement enregistré sur ce chantier.')).toBeInTheDocument()
  })

  it.each([
    ['réservé', { nombre: 3, visibles: 0, code: 'droit_manquant', motif: '3 équipements — réservés au SAV' }, 'Équipements : 3 équipements — réservés au SAV.'],
    ['zéro', { nombre: 0, visibles: 0, code: null, motif: null }, 'Aucun équipement enregistré sur ce chantier.'],
  ])('`equipements_parc` servi, %s : il passe avant le droit lu par l’écran', async (_cas, equipements_parc, phrase) => {
    renderInstallationDetail({ ...CHANTIER, equipements_parc }, { role: 'responsable', role_nom: 'Technicien', permissions: ['installation_gerer'] })
    await userEvent.setup().click(await screen.findByRole('tab', { name: /Matériel/ }))
    expect(await screen.findByText(phrase)).toBeInTheDocument()
  })

  // P47-05 — « Aucun ticket » ne se dit que si le serveur a compté zéro.
  const AUCUN = 'Aucun ticket SAV sur ce chantier.'
  const ADMIN_VENTES = { role: 'responsable', role_nom: 'Admin Ventes', permissions: ['installation_gerer'] }
  const LECTEUR_SAV = { role: 'responsable', role_nom: 'Technicien', permissions: ['installation_gerer', 'sav_voir'] }
  const sectionTickets = async (ticketsSav, auth) => {
    renderInstallationDetail({ ...CHANTIER, tickets_sav: ticketsSav }, auth)
    await userEvent.setup().click(await screen.findByRole('tab', { name: /Interventions/ }))
    await screen.findByText(/Le suivi détaillé/)
  }

  it('P47-05 — sans le droit : le nombre et la raison servis, jamais « Aucun ticket »', async () => {
    await sectionTickets({ nombre: 1, visibles: 0, code: 'droit_manquant', motif: '1 ticket — réservé au SAV' }, ADMIN_VENTES)
    expect(screen.getByText('Tickets SAV : 1 ticket — réservé au SAV.')).toBeInTheDocument()
    expect(screen.queryByText(AUCUN)).toBeNull()
    expect(mocks.getTickets).not.toHaveBeenCalled()
  })

  it('P47-05 — ticket hors de la portée du lecteur : la raison servie, jamais « Aucun ticket »', async () => {
    const { tickets_sav: resume } = exempleContrat('installations', 'chantier_pret_a_poser', 'exemple_technicien_sans_ventes')
    await sectionTickets(resume, LECTEUR_SAV)
    expect(screen.getByText(`Tickets SAV : ${resume.motif}.`)).toBeInTheDocument()
    expect(screen.queryByText(AUCUN)).toBeNull()
  })

  it('P47-05 — zéro ticket compté : « Aucun ticket », même sans le droit de lecture SAV', async () => {
    const { tickets_sav: resume } = exempleContrat('installations', 'chantier_pret_a_poser', 'exemple_vide')
    await sectionTickets(resume, ADMIN_VENTES)
    expect(screen.getByText(AUCUN)).toBeInTheDocument()
  })

  it('P47-05 — lecture en échec ou résumé absent : l\'écran n\'affirme rien', async () => {
    mocks.getTickets.mockRejectedValue(new Error('réseau'))
    await sectionTickets({ nombre: 1, visibles: 1, code: null, motif: null }, LECTEUR_SAV)
    expect(screen.getByText('1 ticket SAV sur ce chantier.')).toBeInTheDocument()
    cleanup()
    await sectionTickets(undefined, ADMIN_VENTES)
    expect(screen.getByText('Tickets SAV non chargés.')).toBeInTheDocument()
    expect(screen.queryByText(AUCUN)).toBeNull()
  })

  it('P47-05 — tickets lus : le tableau, sans phrase', async () => {
    mocks.getTickets.mockResolvedValue({ data: [{ id: 5, reference: 'SAV-0005', statut: 'nouveau', type: 'correctif' }] })
    await sectionTickets({ nombre: 1, visibles: 1, code: null, motif: null }, LECTEUR_SAV)
    expect(await screen.findByText('SAV-0005')).toBeInTheDocument()
    expect(screen.queryByText('1 ticket SAV sur ce chantier.')).toBeNull()
    expect(screen.queryByText(AUCUN)).toBeNull()
  })
})
