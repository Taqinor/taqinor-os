import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../api/axios'
import MesDroits from '../../pages/admin/MesDroits'
import { renderAvecAuth } from '../../test/renderAvecAuth'
import AccesRefuse from './AccesRefuse'

const TECHNICIEN = { role: 'normal', role_nom: 'Technicien', permissions: ['sav_voir', 'sav_gerer', 'stock_voir'] }

describe('Ce qu’un rôle ne peut pas ouvrir', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('TR-59 : nomme le droit qui manque, qui peut l’ouvrir, et offre un retour', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: [{ nom: 'Nadia Essai', role: 'Directeur' }] })
    renderAvecAuth(<AccesRefuse />, TECHNICIEN, { adresse: '/403?droit=ventes_voir' })
    expect(screen.getByText('Voir les devis et les factures')).toBeInTheDocument()
    expect(screen.getByText('Technicien')).toBeInTheDocument()
    expect(await screen.findByText('Nadia Essai')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Retour à l\'accueil' })).toHaveAttribute('href', '/')
    const ouvre = screen.getByRole('heading', { name: 'Ce que vous pouvez ouvrir' }).closest('section')
    expect(within(ouvre).getByRole('link', { name: 'Stock' })).toBeInTheDocument() // pas « STOCK »
    expect(within(ouvre).queryByRole('link', { name: /Ventes/i })).toBeNull()
  })

  it('TR-60 : demander l’accès en un appui, et lire la réponse ; un échec laisse réessayer', async () => {
    const user = userEvent.setup()
    vi.spyOn(api, 'get').mockResolvedValue({ data: [{ nom: 'Nadia Essai', role: 'Directeur' }] })
    const envoi = vi.spyOn(api, 'post').mockRejectedValueOnce(new Error('panne'))
      .mockResolvedValue({ data: { deja: false, detail: 'Demande envoyée aux administrateurs.' } })
    renderAvecAuth(<AccesRefuse />, TECHNICIEN, { adresse: '/403?droit=ventes_voir&page=%2Fventes%2Fdevis' })
    const bouton = await screen.findByRole('button', { name: 'Demander l\'accès' })
    await user.click(bouton)
    expect(await screen.findByText(/n'est pas partie/)).toBeInTheDocument()
    await user.click(bouton)
    expect(await screen.findByText('Demande envoyée aux administrateurs.')).toBeInTheDocument()
    expect(envoi).toHaveBeenLastCalledWith('/auth/demander-acces/',
      { page: '/ventes/devis', droit: 'ventes_voir' }, { suppressErrorToast: true })
    expect(screen.queryByRole('button', { name: 'Demander l\'accès' })).toBeNull()
  })

  it('TR-59 : sans droit nommé, ou sans la liste, la page reste juste', async () => {
    vi.spyOn(api, 'get').mockRejectedValue(new Error('panne'))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    renderAvecAuth(<AccesRefuse />, TECHNICIEN, { adresse: '/403' })
    expect(await screen.findByText(/réservée aux responsables/)).toBeInTheDocument()
    expect(screen.queryByText(/Il vous manque/)).toBeNull()
    expect(screen.queryByText('Qui peut vous l\'ouvrir')).toBeNull()
  })

  it('une page du Directeur et des administrateurs ne se dit jamais « réservée aux responsables »', () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: [] })
    renderAvecAuth(<AccesRefuse />, { role: 'responsable', role_nom: 'Responsable', permissions: ['crm_voir'] }, { adresse: '/403?niveau=admin' })
    expect(screen.getByText('Cette page est réservée au Directeur et aux administrateurs.')).toBeInTheDocument()
    expect(screen.queryByText(/réservée aux responsables/)).toBeNull()
  })

  it('TR-62 : « Mes droits » dit oui ou non, et la cause', async () => {
    const user = userEvent.setup()
    renderAvecAuth(<MesDroits />, TECHNICIEN, { adresse: '/mes-droits' })
    expect(screen.getByText(/Tout vient du rôle/)).toHaveTextContent('Technicien')
    expect(screen.getByRole('heading', { name: 'Vous ne faites jamais' })).toBeInTheDocument()
    expect(screen.queryByText(/^Ses dossiers/)).toBeNull()
    await user.type(screen.getByLabelText('Chercher un droit'), 'tickets')
    const reponse = (nom) => screen.getByText(nom, { selector: 'p > span' })
    expect(reponse(/Traiter les tickets/)).toHaveTextContent(/^Oui/)
    expect(reponse(/Exporter les tickets/)).toHaveTextContent(/^Non/)
  })
})
