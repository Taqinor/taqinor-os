// Nouveau fichier car : composant partagé neuf (page publique à jeton + aperçu interne).
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import { INSTALLATION_STATUSES, statusLabel } from '../statuses'

const api = vi.hoisted(() => ({ getInterventionPublique: vi.fn() }))
vi.mock('../../../api/installationsApi', () => ({ default: api }))

import SuiviClient from './SuiviClient'
import InterventionSuiviPublicPage from '../../../pages/installations/InterventionSuiviPublicPage'

/* ACHT1371 — « Suivi du client » : les sept étapes avec les MOTS DU CLIENT
   servis par le contrat ; rien que la liste blanche (aucun montant) ; pas de
   « Je confirme » (ACHT1902) ; documents = seulement ceux servis. */
const SUIVI = reponseContrat('installations', 'chantier_suivi_client').data
const DOCUMENT = exempleContrat('installations', 'chantier_suivi_client', 'exemple_document')

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('SuiviClient — ACHT1371', () => {
  it('sept étapes en mots du client ; aucun montant hors documents servis', () => {
    const { container } = render(<SuiviClient suivi={SUIVI} />)
    const liste = screen.getByRole('region', { name: 'Les étapes de votre installation' })
    const textes = within(liste).getAllByRole('listitem').map((li) => li.querySelector('.ch-suivi__libelle').firstChild.textContent)
    expect(textes).toEqual(SUIVI.etapes.map((e) => e.libelle))
    expect(textes).toHaveLength(7)
    // Mutant « étape en mot interne » : un libellé interne différent ne doit jamais apparaître.
    const internes = INSTALLATION_STATUSES.map(statusLabel).filter((l) => !SUIVI.etapes.some((e) => e.libelle === l))
    expect(internes.length).toBeGreaterThan(0)
    internes.forEach((l) => expect(textes).not.toContain(l))
    expect(within(liste).getByText('étape 3 sur 7')).toBeInTheDocument()
    expect(within(liste).getByText('Vous êtes ici').closest('li')).toHaveAttribute('aria-current', 'step')
    expect(container.textContent).not.toMatch(/\bDH\b|MAD|€|prix|marge|montant/i)
  })

  it('date, équipe et personne à joindre, sans bouton de confirmation', () => {
    render(<SuiviClient suivi={SUIVI} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Votre pose est prévue mercredi 23 décembre')
    expect(screen.getByText("L'équipe de Hamza arrive entre 8 h et 9 h.")).toBeInTheDocument()
    expect(screen.getByText('Trois personnes, pendant deux jours.')).toBeInTheDocument()
    expect(screen.getByText('Bonjour Bennani')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByText(/Confirmer|autre date/)).toBeNull()
    expect(screen.getByText('Salma,')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute('href', 'https://wa.me/212522000000')
    expect(screen.getByRole('link', { name: /Appeler/ })).toHaveAttribute('href', 'tel:+212522000000')
  })

  it('documents : seulement ceux servis', () => {
    render(<SuiviClient suivi={SUIVI} />)
    const docs = screen.getByRole('region', { name: 'Vos documents' })
    expect(within(docs).queryAllByRole('link')).toHaveLength(0)
    expect(within(docs).getByText(/Aucun document/)).toBeInTheDocument()
    expect(within(docs).queryByText(/Devis signé|acompte/i)).toBeNull()
    cleanup()
    render(<SuiviClient suivi={{ ...SUIVI, documents: [DOCUMENT] }} />)
    const lien = within(screen.getByRole('region', { name: 'Vos documents' })).getByRole('link')
    expect(lien).toHaveAttribute('href', DOCUMENT.url)
    expect(lien).toHaveTextContent("Compte rendu d'intervention")
  })
})

describe('InterventionSuiviPublicPage — ACHT1371', () => {
  const rendre = () => render(
    <MemoryRouter initialEntries={['/intervention/JETON']}>
      <Routes><Route path="/intervention/:token" element={<InterventionSuiviPublicPage />} /></Routes>
    </MemoryRouter>,
  )

  it('monte le suivi servi et garde l’intervention du jour', async () => {
    api.getInterventionPublique.mockResolvedValue({ data: {
      statut: 'en_route', statut_display: 'En route', technicien_nom: 'Hamza', eta_minutes: 12, distance_km: 4,
      fenetre_debut: null, fenetre_fin: null, site_ville: 'Casablanca', suivi_client: SUIVI,
    } })
    rendre()
    expect(await screen.findByText('Votre pose est prévue', { exact: false })).toBeInTheDocument()
    // compact : technicien + arrivée, sans répéter statut, site ni créneau
    expect(screen.queryByTestId('suivi-statut')).toBeNull()
    expect(screen.getByTestId('suivi-eta')).toHaveTextContent('Arrivée estimée dans environ 12 minutes (4 km).')
  })

  it('jeton invalide → le message neutre existant', async () => {
    api.getInterventionPublique.mockRejectedValue({ response: { status: 404 } })
    rendre()
    expect(await screen.findByRole('alert')).toHaveTextContent(/introuvable ou a expiré/)
  })
})
