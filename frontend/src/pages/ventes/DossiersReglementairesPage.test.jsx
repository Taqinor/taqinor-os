import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

/* WIR104 — cet écran est le CONSOMMATEUR du cluster réglementaire de ventes
   (FG245, FG268-287), qui était complet côté serveur et appelé nulle part.
   Le test verrouille : un appel réel par ressource, un rendu générique des
   champs renvoyés, et le changement de ressource qui rappelle l'API. */

beforeAll(polyfillResizeObserver)

// WIR224 — le panneau « Échéances à venir » (FG273) est chargé au montage :
// sans ce wrapper dans le mock, les trois tests WIR104 ci-dessous casseraient.
const CALENDRIER_VIDE = {
  today: '2026-08-26', seuil_imminent_jours: 30, validite_accord_jours: 365,
  echeances: [], resume: { expire: 0, imminent: 0, a_venir: 0, sans_echeance: 0 },
}

vi.mock('../../api/ventesApi', () => ({
  default: {
    getReglementaire: vi.fn((resource) => Promise.resolve({
      data: resource === 'dossiers-reglementaires'
        ? [{ id: 1, reference: 'DR-2026-001', operateur: 'ONEE', statut: 'depose' }]
        : [{ id: 2, reference: 'CK-2026-001', etape: 'depot', statut: 'en_cours' }],
    })),
    getCalendrierReglementaire: vi.fn(() => Promise.resolve({
      data: {
        today: '2026-08-26', seuil_imminent_jours: 30, validite_accord_jours: 365,
        echeances: [], resume: { expire: 0, imminent: 0, a_venir: 0, sans_echeance: 0 },
      },
    })),
  },
}))

import ventesApi from '../../api/ventesApi'
import DossiersReglementairesPage from './DossiersReglementairesPage'
import { polyfillResizeObserver } from '../../test/selectNatif'

describe('DossiersReglementairesPage (WIR104)', () => {
  it('charge la première ressource et rend ses champs', async () => {
    render(<MemoryRouter><DossiersReglementairesPage /></MemoryRouter>)
    await waitFor(() => expect(ventesApi.getReglementaire)
      .toHaveBeenCalledWith('dossiers-reglementaires', expect.anything()))
    expect(await screen.findByText('DR-2026-001')).toBeInTheDocument()
    expect(screen.getByText('ONEE')).toBeInTheDocument()
  })

  it('rappelle l\'API en changeant de ressource', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><DossiersReglementairesPage /></MemoryRouter>)
    await screen.findByText('DR-2026-001')

    await user.click(screen.getByRole('radio', { name: 'Checklists' }))
    await waitFor(() => expect(ventesApi.getReglementaire)
      .toHaveBeenCalledWith('dossiers-checklist', expect.anything()))
    expect(await screen.findByText('CK-2026-001')).toBeInTheDocument()
  })

  it('expose toutes les ressources du cluster', () => {
    render(<MemoryRouter><DossiersReglementairesPage /></MemoryRouter>)
    for (const label of [
      'Dossiers', 'Checklists', 'Échanges opérateur', 'Subventions',
      'Régularisation 82-21', 'Recette IEC 62446', 'Courbes I-V',
      'Packs as-built', 'Attestations conformité', 'Tests PR réception',
      'Attestations RE', 'Calepinages',
    ]) {
      expect(screen.getAllByRole('radio', { name: label }).length).toBeGreaterThan(0)
    }
  })
})

/* WIR224/FG273 — `GET /ventes/calendrier-reglementaire/` agrégeait depuis
   toujours les échéances des dossiers ET calculait leur statut d'alerte
   (expiré / imminent / à venir). Rien ne le lisait : une échéance DÉPASSÉE
   n'était visible nulle part. Les statuts viennent du SERVEUR — jamais d'un
   recalcul de date côté écran, qui divergerait au premier changement du seuil
   « imminent » (réglage serveur). */
const ECHEANCES = [
  {
    type: 'piece', sous_type: 'depot', dossier_id: 7,
    libelle: 'Attestation ONEE', date_echeance: '2026-07-01',
    statut_alerte: 'expire', jours_restants: -56, relance_due: true,
  },
  {
    type: 'depot', sous_type: 'net_metering', dossier_id: 8,
    libelle: 'Dépôt en instruction — devis 42', date_echeance: '2026-09-05',
    statut_alerte: 'imminent', jours_restants: 10, relance_due: false,
  },
  {
    type: 'validite_accord', sous_type: 'net_metering', dossier_id: 9,
    libelle: 'Date limite MES (validité accord) — devis 42',
    date_echeance: '2027-01-15', statut_alerte: 'a_venir',
    jours_restants: 142, relance_due: false,
  },
]

describe('DossiersReglementairesPage (WIR224 — échéances à venir)', () => {
  it('charge le calendrier au montage et rend les TROIS statuts', async () => {
    ventesApi.getCalendrierReglementaire.mockResolvedValueOnce({
      data: {
        ...CALENDRIER_VIDE,
        echeances: ECHEANCES,
        resume: { expire: 1, imminent: 1, a_venir: 1, sans_echeance: 0 },
      },
    })
    render(<MemoryRouter><DossiersReglementairesPage /></MemoryRouter>)
    await waitFor(() => expect(ventesApi.getCalendrierReglementaire).toHaveBeenCalled())
    expect(await screen.findByText('Attestation ONEE')).toBeInTheDocument()
    expect(screen.getByText('Dépôt en instruction — devis 42')).toBeInTheDocument()
    expect(screen.getByText(/Date limite MES/)).toBeInTheDocument()
  })

  it('une échéance passée est marquée « expiré » (rouge), avec son retard', async () => {
    ventesApi.getCalendrierReglementaire.mockResolvedValueOnce({
      data: {
        ...CALENDRIER_VIDE,
        echeances: ECHEANCES,
        resume: { expire: 1, imminent: 1, a_venir: 1, sans_echeance: 0 },
      },
    })
    const { container } = render(<MemoryRouter><DossiersReglementairesPage /></MemoryRouter>)
    await screen.findByText('Attestation ONEE')
    const ligne = container.querySelector('li[data-statut="expire"]')
    expect(ligne).toBeTruthy()
    expect(ligne.className).toMatch(/destructive/)
    // Les jours restants viennent du serveur (négatif = dépassé).
    expect(ligne.textContent).toMatch(/en retard de 56 j/)
    // …et l'écran n'invente aucun statut : la ligne « à venir » n'est pas rouge.
    expect(container.querySelector('li[data-statut="a_venir"]').className)
      .not.toMatch(/destructive/)
  })

  it('cliquer un compteur RECHARGE du serveur avec ?statut=', async () => {
    const user = userEvent.setup()
    ventesApi.getCalendrierReglementaire.mockResolvedValueOnce({
      data: {
        ...CALENDRIER_VIDE,
        echeances: ECHEANCES,
        resume: { expire: 1, imminent: 1, a_venir: 1, sans_echeance: 0 },
      },
    })
    render(<MemoryRouter><DossiersReglementairesPage /></MemoryRouter>)
    await screen.findByText('Attestation ONEE')

    ventesApi.getCalendrierReglementaire.mockResolvedValueOnce({
      data: {
        ...CALENDRIER_VIDE,
        echeances: [ECHEANCES[1]],
        resume: { expire: 0, imminent: 1, a_venir: 0, sans_echeance: 0 },
      },
    })
    await user.click(screen.getByRole('button', { name: /Imminent/ }))
    await waitFor(() => expect(ventesApi.getCalendrierReglementaire)
      .toHaveBeenCalledWith({ statut: 'imminent' }))
    await waitFor(() => expect(screen.queryByText('Attestation ONEE')).toBeNull())
    // Les compteurs restent ceux de la vue COMPLÈTE : filtrer ne les remet
    // pas à zéro (le serveur ne résume que ce qu'il renvoie).
    expect(screen.getByRole('button', { name: /Expiré/ }).textContent).toMatch(/1/)
  })

  it('écran sain quand il n’y a aucune échéance', async () => {
    render(<MemoryRouter><DossiersReglementairesPage /></MemoryRouter>)
    expect(await screen.findByText('Aucune échéance')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Expiré/ }).textContent).toMatch(/0/)
  })
})

/* CHT26 — la File de travail groupe les dossiers réglementaires (FG268) par
   les 7 statuts canoniques (models_regulatory.py) et les trie par urgence :
   le statut d'alerte déjà calculé par le calendrier (CHT25 y ajoute la
   prochaine action explicite), jamais un recalcul de date côté écran. Chaque
   carte porte un lien vers le chantier rattaché quand il existe. */
const DOSSIERS_FILE = [
  { id: 101, reference_dossier: 'REF-101', statut: 'depose', chantier: 55, devis: 10 },
  { id: 102, reference_dossier: 'REF-102', statut: 'depose', chantier: null, devis: 11 },
  { id: 103, reference_dossier: 'REF-103', statut: 'approuve', chantier: null, devis: 12 },
]

const ECHEANCES_FILE = [
  {
    type: 'depot', sous_type: 'x', dossier_id: 101,
    libelle: 'Dépôt en instruction', date_echeance: '2026-09-25',
    statut_alerte: 'a_venir', jours_restants: 13, relance_due: false,
  },
  {
    type: 'prochaine_action', sous_type: 'x', dossier_id: 102,
    libelle: 'Relancer opérateur', date_echeance: '2026-09-05',
    statut_alerte: 'expire', jours_restants: -7, relance_due: false,
  },
]

function renderFileDeTravail() {
  ventesApi.getReglementaire.mockResolvedValueOnce({ data: DOSSIERS_FILE })
  ventesApi.getCalendrierReglementaire.mockResolvedValueOnce({
    data: {
      ...CALENDRIER_VIDE, echeances: ECHEANCES_FILE,
      resume: { expire: 1, imminent: 0, a_venir: 1, sans_echeance: 0 },
    },
  })
  return render(
    <MemoryRouter>
      <DossiersReglementairesPage />
    </MemoryRouter>,
  )
}

describe('DossiersReglementairesPage (CHT26 — file de travail)', () => {
  it('regroupe les dossiers réglementaires par statut (les 7 groupes canoniques)', async () => {
    renderFileDeTravail()
    const user = userEvent.setup()
    await user.click(screen.getByRole('radio', { name: 'File de travail' }))
    for (const label of [
      'En constitution', 'Déposé', 'En instruction', 'Complément demandé',
      'Approuvé', 'Refusé', 'Comptage posé',
    ]) {
      expect(await screen.findByText(label)).toBeInTheDocument()
    }
    expect(await screen.findByText('REF-101')).toBeInTheDocument()
    expect(screen.getByText('REF-103')).toBeInTheDocument()
  })

  it('trie chaque groupe par urgence : le dossier expiré passe avant le dossier à venir', async () => {
    const { container } = renderFileDeTravail()
    const user = userEvent.setup()
    await user.click(screen.getByRole('radio', { name: 'File de travail' }))
    await screen.findByText('REF-101')
    const groupe = container.querySelector('[data-statut-groupe="depose"]')
    const ids = Array.from(groupe.querySelectorAll('[data-dossier-id]'))
      .map((li) => li.getAttribute('data-dossier-id'))
    // 102 (échéance « expiré ») passe avant 101 (échéance « à venir »).
    expect(ids).toEqual(['102', '101'])
  })

  it('un lien vers le chantier apparaît quand il existe, jamais sinon', async () => {
    renderFileDeTravail()
    const user = userEvent.setup()
    await user.click(screen.getByRole('radio', { name: 'File de travail' }))
    const carte101 = (await screen.findByText('REF-101')).closest('li')
    expect(within(carte101).getByRole('link', { name: /Voir le chantier/ }))
      .toHaveAttribute('href', '/chantiers?id=55')
    const carte103 = screen.getByText('REF-103').closest('li')
    expect(within(carte103).queryByRole('link')).toBeNull()
  })
})
