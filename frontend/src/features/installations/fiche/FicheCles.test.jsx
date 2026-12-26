// Nouveau fichier car : FicheChantier.test souche les blocs ; ici les vrais blocs
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

/* Fiche v2 avec les clés du détail SERVIES (entete, frise, etape_rang,
   etape_total, equipe_pose, client_site, resume_materiel) puis sans elles :
   chaque bloc dit la donnée servie, ou son état « à renseigner » ; jamais un
   trou, jamais « undefined » / « null ». */

const api = vi.hoisted(() => ({}))
vi.mock('../../../api/installationsApi', () => ({ default: api }))

import FicheChantier from './FicheChantier'
import useContactClient from './useContactClient'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const servi = reponseContrat('installations', 'chantier_pret_a_poser').data
const CLES = ['entete', 'frise', 'etape_rang', 'etape_total', 'equipe_pose', 'client_site', 'resume_materiel']

const STORE = configureStore({ reducer: { auth: (s = { role: null, permissions: [] }) => s } })

// La fiche telle que `InstallationDetail` la monte : le contact est lu dans le chantier servi.
function FicheEtContact({ installation }) {
  return <FicheChantier installation={installation} contact={useContactClient(installation)} />
}

async function rendre(installation) {
  api.getChantierArgent = vi.fn(() => Promise.reject({ response: { status: 403 } }))
  api.getChantierFil = vi.fn(() => Promise.resolve(reponseContrat('installations', 'chantier_fil')))
  const { container } = render(<Provider store={STORE}><MemoryRouter><FicheEtContact installation={installation} /></MemoryRouter></Provider>)
  await screen.findByRole('heading', { name: 'Le fil du chantier' })
  return container
}

describe('Fiche v2 — clés du détail servies ou absentes', () => {
  it('servies : en-tête, frise datée, pose, client du site', async () => {
    const c = await rendre({ id: 101, reference: 'CHT-202612-0101', statut: 'planifie', ...servi })
    expect(screen.getByText('Villa Bennani — Casablanca')).toBeInTheDocument()
    expect(c.textContent).toContain(servi.entete.resume_materiel)
    expect(c.querySelector('.ch-fiche__haut').textContent).toMatch(/pose le .+, Équipe Hamza/)
    const client = screen.getByRole('region', { name: 'Le client' })
    expect(within(client).getByRole('heading', { name: servi.client_site.nom })).toBeInTheDocument()
    expect(within(client).getByText(`suivi par ${servi.client_site.suivi_par}`)).toBeInTheDocument()
    const dates = servi.frise.map((e) => e.date).filter(Boolean)
    expect(dates.length).toBeGreaterThan(0)
    expect(c.textContent).not.toMatch(/undefined|null|NaN/)
  })

  it('client opposé, aucun numéro servi (ACHT1923) : « Appeler » et « WhatsApp » restent, éteints, sans lien, raison dite', async () => {
    const motif = 'Contact refusé : la personne a demandé à ne plus être contactée'
    const { telephone } = servi.client_site
    expect(telephone).toBeTruthy()
    const c = await rendre({ id: 101, reference: 'CHT-202612-0101', statut: 'planifie', ...servi,
      client_site: { ...servi.client_site, telephone: null, peut_appeler: false, motif } })
    const client = within(screen.getByRole('region', { name: 'Le client' }))
    for (const nom of ['Appeler', 'WhatsApp']) {
      const bouton = client.getByRole('button', { name: nom })
      expect(bouton).toBeDisabled()
      expect(bouton).not.toHaveAttribute('href')
      expect(bouton).toHaveAccessibleDescription(motif)
      expect(client.queryByRole('link', { name: nom })).toBeNull()
    }
    expect(client.getByRole('status')).toHaveTextContent(motif)
    expect(c.querySelector('a[href*="wa.me"]')).toBeNull()
    expect(c.innerHTML).not.toContain(telephone.slice(-9))
  })

  it('aucun numéro et aucun refus : ni « Appeler » ni « WhatsApp »', async () => {
    await rendre({ id: 101, statut: 'planifie', ...servi, client_site: { ...servi.client_site, telephone: null, peut_appeler: false, motif: null } })
    expect(within(screen.getByRole('region', { name: 'Le client' })).queryByText(/^(Appeler|WhatsApp)$/)).toBeNull()
  })

  it('absentes : « à renseigner », les 7 étapes restent, aucun texte brut', async () => {
    const minimal = { id: 101, reference: 'CHT-202612-0101', statut: 'planifie', ...servi }
    CLES.forEach((k) => delete minimal[k])
    const c = await rendre(minimal)
    // Frise : les étapes restent sans aucune date inventée.
    ;['Signé', 'Planifié'].forEach((e) => expect(screen.getAllByText(e).length).toBeGreaterThan(0))
    expect(c.textContent).not.toContain('reçu le 15')
    expect(c.querySelector('.ch-bandeau').textContent).toContain('Chantier : à renseigner')
    expect(within(screen.getByRole('region', { name: 'Le client' }))
      .getByRole('heading', { name: 'Client à renseigner' })).toBeInTheDocument()
    expect(c.querySelector('.ch-fiche__haut').textContent).not.toContain('pose le')
    expect(c.textContent).not.toMatch(/undefined|null|NaN/)
  })

  it('sans en-tête, la ville n’est pas redite quand le nom du client la porte', async () => {
    const minimal = { id: 101, statut: 'planifie', ...servi, client_nom: 'Villa Bennani — Casablanca', site_ville: 'Casablanca' }
    CLES.forEach((k) => delete minimal[k])
    const c = await rendre(minimal)
    expect(c.querySelector('.ch-bandeau').textContent).toContain('Villa Bennani — Casablanca')
    expect(screen.queryByText(/Casablanca — Casablanca/)).toBeNull()
  })

  it('F-1 — fil en chargement, en panne puis relu : trois états, jamais « Rien dans le fil » à tort', async () => {
    let repondre
    api.getChantierArgent = vi.fn(() => Promise.reject({ response: { status: 403 } }))
    api.getChantierFil = vi.fn(() => new Promise((_ok, ko) => { repondre = ko }))
    render(<Provider store={STORE}><MemoryRouter><FicheChantier installation={{ id: 101, statut: 'planifie', ...servi }} /></MemoryRouter></Provider>)
    expect(await screen.findByText('Chargement du fil…')).toBeInTheDocument()
    expect(screen.queryByText(/Rien dans le fil/)).toBeNull()
    await act(async () => { repondre(new Error('500')) })
    expect(screen.getByText('Le fil n’a pas pu être chargé.')).toBeInTheDocument()
    expect(screen.queryByText(/Rien dans le fil/)).toBeNull()
    api.getChantierFil = vi.fn(() => Promise.resolve({ data: { entrees: [], compteurs: {}, suite: 0, page: 1 } }))
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText(/Rien dans le fil pour l’instant/)).toBeInTheDocument()
    expect(screen.queryByText(/pas pu être chargé/)).toBeNull()
  })
})
