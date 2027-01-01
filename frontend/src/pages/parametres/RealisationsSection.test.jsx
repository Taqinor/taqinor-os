import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, act, cleanup, waitFor, fireEvent, within } from '@testing-library/react'

/* Onglet « Réalisations » (08/09/2026) : il se monte, liste le catalogue, et
   la création envoie EXACTEMENT les champs saisis — jamais `company` (forcée
   côté serveur), jamais une puissance ou un mois inventés quand ils sont
   laissés vides. */

vi.mock('../../api/parametresApi', () => ({
  default: {
    getRealisations: vi.fn(async () => ({
      data: [
        {
          id: 1,
          titre: 'Villa à Bouskoura',
          ville: 'Bouskoura',
          puissance_kwc: '6.60',
          mise_en_service: '2026-07-01',
          url_page: 'https://exemple.ma/realisations/villa-bouskoura/',
          lien_suivi: '',
          actif: true,
        },
        {
          id: 2,
          titre: 'Ferme à Mechraa Bel Ksiri',
          ville: 'Mechraa Bel Ksiri',
          puissance_kwc: null,
          mise_en_service: null,
          url_page: 'https://exemple.ma/realisations/ferme/',
          lien_suivi: '',
          actif: false,
        },
      ],
    })),
    createRealisation: vi.fn(async () => ({ data: {} })),
    updateRealisation: vi.fn(async () => ({ data: {} })),
    deleteRealisation: vi.fn(async () => ({ data: {} })),
  },
}))

import parametresApi from '../../api/parametresApi'
import { ThemeProvider } from '../../design/ThemeProvider'
import RealisationsSection from './RealisationsSection'
import contratRealisation from '../../../../backend/django_core/apps/parametres/contract_samples/realisation.json'
import { renderAvecAuth } from '../../test/renderAvecAuth'

const ADMIN = { role: 'admin', role_nom: null, permissions: [] }
const LECTEUR = { role: 'responsable', role_nom: 'Lecteur', permissions: ['parametres_voir'] }
const afficher = (ui, auth = ADMIN) => renderAvecAuth(ui, auth, { routeur: false })

beforeEach(() => {
  parametresApi.getRealisations.mockClear()
  parametresApi.createRealisation.mockClear()
})
afterEach(() => cleanup())

const renderSection = async (auth = ADMIN) => {
  await act(async () => {
    renderAvecAuth(
      <ThemeProvider>
        <RealisationsSection />
      </ThemeProvider>,
      auth, { routeur: false },
    )
  })
}

describe('RealisationsSection', () => {
  it('liste le catalogue de la société', async () => {
    await renderSection()
    await waitFor(() => expect(parametresApi.getRealisations).toHaveBeenCalled())
    expect(await screen.findByText('Villa à Bouskoura')).toBeInTheDocument()
    expect(screen.getByText('Ferme à Mechraa Bel Ksiri')).toBeInTheDocument()
    expect(screen.getByText('Inactive')).toBeInTheDocument()
  })

  it('affiche le mois en français et rien quand il est inconnu', async () => {
    await renderSection()
    await screen.findByText('Villa à Bouskoura')
    const liste = screen.getByTestId('realisations-liste')
    expect(within(liste).getByText(/juillet 2026/)).toBeInTheDocument()
    // La ligne sans mois ni puissance n'affiche que sa ville — aucun chiffre
    // par défaut ne vient boucher le trou, et surtout aucune autre date.
    expect(within(liste).getByText('Mechraa Bel Ksiri')).toBeInTheDocument()
    expect(within(liste).queryAllByText(/mise en service/)).toHaveLength(1)
    expect(within(liste).queryAllByText(/kWc/)).toHaveLength(1)
  })

  it('crée une réalisation avec les bons champs, sans company', async () => {
    await renderSection()
    await screen.findByText('Villa à Bouskoura')
    const form = screen.getByTestId('realisation-formulaire')
    fireEvent.change(within(form).getByLabelText('Titre'),
      { target: { value: 'Toiture à Settat' } })
    fireEvent.change(within(form).getByLabelText('Ville'),
      { target: { value: 'Settat' } })
    fireEvent.change(within(form).getByLabelText('Puissance en kWc'),
      { target: { value: '9.9' } })
    fireEvent.change(within(form).getByLabelText('Mois de mise en service'),
      { target: { value: '2026-05' } })
    fireEvent.change(within(form).getByLabelText('Lien de la page publique'),
      { target: { value: 'https://exemple.ma/realisations/toiture-settat/' } })
    fireEvent.click(within(form).getByRole('button', { name: /Ajouter la réalisation/ }))
    await waitFor(() =>
      expect(parametresApi.createRealisation).toHaveBeenCalledWith({
        titre: 'Toiture à Settat',
        ville: 'Settat',
        url_page: 'https://exemple.ma/realisations/toiture-settat/',
        lien_suivi: '',
        puissance_kwc: '9.9',
        mise_en_service: '2026-05-01',
      }))
    expect(Object.keys(parametresApi.createRealisation.mock.calls[0][0]))
      .not.toContain('company')
  })

  it('AGR515 — segment : rien de pré-coché, et créer avec « Agricole » l\'envoie', async () => {
    await renderSection()
    await screen.findByText('Villa à Bouskoura')
    const form = screen.getByTestId('realisation-formulaire')
    const choix = within(form).getByLabelText('Segment')
    expect(choix).toHaveValue('')
    expect(within(form).getByText(/ne sert de preuve qu'aux leads agricoles/))
      .toBeInTheDocument()
    fireEvent.change(within(form).getByLabelText('Titre'),
      { target: { value: 'Pompage à Berkane' } })
    fireEvent.change(within(form).getByLabelText('Ville'),
      { target: { value: 'Berkane' } })
    fireEvent.change(within(form).getByLabelText('Lien de la page publique'),
      { target: { value: 'https://exemple.ma/realisations/pompage-berkane/' } })
    fireEvent.change(choix, { target: { value: 'agricole' } })
    fireEvent.click(within(form).getByRole('button', { name: /Ajouter la réalisation/ }))
    await waitFor(() => expect(parametresApi.createRealisation).toHaveBeenCalled())
    expect(parametresApi.createRealisation.mock.calls[0][0].segment).toBe('agricole')
  })

  it('AGR515 — sans segment choisi, la création n\'envoie pas la clé segment', async () => {
    await renderSection()
    await screen.findByText('Villa à Bouskoura')
    const form = screen.getByTestId('realisation-formulaire')
    fireEvent.change(within(form).getByLabelText('Titre'), { target: { value: 'Hangar' } })
    fireEvent.change(within(form).getByLabelText('Ville'), { target: { value: 'Berrechid' } })
    fireEvent.change(within(form).getByLabelText('Lien de la page publique'),
      { target: { value: 'https://exemple.ma/realisations/hangar/' } })
    fireEvent.click(within(form).getByRole('button', { name: /Ajouter la réalisation/ }))
    await waitFor(() => expect(parametresApi.createRealisation).toHaveBeenCalled())
    expect(parametresApi.createRealisation.mock.calls[0][0]).not.toHaveProperty('segment')
  })

  it('AGR515 — choisir Agricole, rouvrir, ne rien toucher : même segment, aucun envoi', async () => {
    // Le « serveur » est l'échantillon de contrat, jamais un mock écrit à la main.
    let serveur = JSON.parse(JSON.stringify(contratRealisation.exemple_liste))
    parametresApi.getRealisations.mockImplementation(
      async () => ({ data: JSON.parse(JSON.stringify(serveur)) }))
    parametresApi.updateRealisation.mockImplementation(async (id, patch) => {
      serveur = serveur.map(r => (r.id === id ? { ...r, ...patch } : r))
      return { data: serveur.find(r => r.id === id) }
    })
    const premiere = afficher(<ThemeProvider><RealisationsSection /></ThemeProvider>)
    const ligne = await screen.findByLabelText('Segment de Ferme à Mechraa Bel Ksiri')
    expect(ligne).toHaveValue('')
    fireEvent.change(ligne, { target: { value: 'agricole' } })
    await waitFor(() => expect(parametresApi.updateRealisation)
      .toHaveBeenCalledWith(13, { segment: 'agricole' }))
    const apres = JSON.parse(JSON.stringify(serveur))
    premiere.unmount()
    parametresApi.updateRealisation.mockClear()
    afficher(<ThemeProvider><RealisationsSection /></ThemeProvider>)
    await waitFor(() => expect(
      screen.getByLabelText('Segment de Ferme à Mechraa Bel Ksiri'),
    ).toHaveValue('agricole'))
    expect(parametresApi.updateRealisation).not.toHaveBeenCalled()
    expect(serveur).toEqual(apres)
    expect(serveur[0].segment).toBe('residentiel')
  })

  it('n envoie ni puissance ni mois quand ils sont laissés vides', async () => {
    await renderSection()
    await screen.findByText('Villa à Bouskoura')
    const form = screen.getByTestId('realisation-formulaire')
    fireEvent.change(within(form).getByLabelText('Titre'),
      { target: { value: 'Hangar' } })
    fireEvent.change(within(form).getByLabelText('Ville'),
      { target: { value: 'Berrechid' } })
    fireEvent.change(within(form).getByLabelText('Lien de la page publique'),
      { target: { value: 'https://exemple.ma/realisations/hangar/' } })
    fireEvent.click(within(form).getByRole('button', { name: /Ajouter la réalisation/ }))
    await waitFor(() => expect(parametresApi.createRealisation).toHaveBeenCalled())
    const envoye = parametresApi.createRealisation.mock.calls[0][0]
    expect(envoye).not.toHaveProperty('puissance_kwc')
    expect(envoye).not.toHaveProperty('mise_en_service')
  })

  it('lit TOUTES les pages du catalogue (51 objets ⇒ la 51e est affichée)', async () => {
    const tout = Array.from({ length: 51 }, (_, i) => ({
      id: 500 + i, titre: `Réal ${i + 1}`, ville: 'Rabat', puissance_kwc: null,
      mise_en_service: null, url_page: `https://exemple.ma/r/${i + 1}/`, lien_suivi: '', actif: true,
    }))
    parametresApi.getRealisations.mockImplementation(async ({ page = 1 } = {}) => ({
      data: {
        count: 51,
        next: page === 1 ? 'http://x/?page=2' : null,
        results: page === 1 ? tout.slice(0, 50) : tout.slice(50),
      },
    }))
    await renderSection()
    expect(await screen.findByText('Réal 51')).toBeInTheDocument()
  })
})

// TP-11 — « Aucune réalisation » seulement après une lecture réussie.
describe('TP-11 réalisations illisibles', () => {
  it('dit « Chargement impossible », jamais le catalogue vide, puis relit', async () => {
    parametresApi.getRealisations.mockImplementationOnce(
      () => Promise.reject({ response: { status: 500 } }))
    await renderSection()
    expect(await screen.findByText('Chargement impossible.')).toBeInTheDocument()
    expect(screen.queryByText(/Aucune réalisation enregistrée/)).toBeNull()
    parametresApi.getRealisations.mockImplementationOnce(async () => ({
      data: [{ id: 9, titre: 'Ferme relue', ville: 'Settat', url_page: 'https://exemple.ma/r/9/', actif: true }],
    }))
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Ferme relue')).toBeInTheDocument()
  })
})

// TP-42 — rôle lecture : aucun bouton d’enregistrement et une phrase le dit.
describe('TP-42 RealisationsSection en lecture seule', () => {
  it('ne propose aucun bouton d’enregistrement', async () => {
    parametresApi.getRealisations.mockResolvedValue({ data: [{ id: 1, titre: 'Villa à Bouskoura', actif: true }] })
    await renderSection(LECTEUR)
    expect(await screen.findByText('Villa à Bouskoura')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Enregistrer|Ajouter/ })).toBeNull()
    expect(screen.getByTestId('section-lecture-seule')).toBeInTheDocument()
  })
})

describe('Réalisations au téléphone', () => {
  it('la ligne d’une réalisation passe à la ligne', async () => {
    await renderSection()
    const [segment] = await screen.findAllByLabelText(/^Segment de /)
    expect(segment.parentElement).toHaveClass('flex-wrap')
  })
})
