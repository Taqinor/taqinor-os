// Nouveau fichier car : composant neuf
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import ClientChantier from './ClientChantier'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

/* ACHT1204 — la carte lit les champs du détail existant (InstallationSerializer :
   client_nom, contact_site_*, site_adresse, site_ville, acces_instructions,
   gps_lat/gps_lng). Contrat partagé : n/a (aucune forme neuve). Valeurs fictives
   des maquettes (CORRECTIONS-1 §2). */
const detail = {
  id: 101,
  client_nom: 'Bennani Youssef',
  contact_site_nom: 'Youssef Bennani',
  contact_site_telephone: '06 61 23 45 67',
  site_adresse: '14, rue des Orangers, Californie',
  site_ville: 'Casablanca',
  acces_instructions: 'Sonner au portail vert · chien dans le jardin',
  horaires_acces: null,
  gps_lat: null,
  gps_lng: null,
}

describe('ACHT1204 — ClientChantier', () => {
  it('nom, adresse, consignes et trois boutons avec leurs liens', () => {
    render(<ClientChantier installation={detail} />)
    expect(screen.getByRole('heading', { name: 'Bennani Youssef' })).toBeInTheDocument()
    expect(screen.getByText(/14, rue des Orangers, Californie, Casablanca/)).toBeInTheDocument()
    expect(screen.getByText(/Sonner au portail vert/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Appeler' })).toHaveAttribute('href', 'tel:0661234567')
    expect(screen.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', 'https://wa.me/212661234567')
    expect(screen.getByRole('link', { name: 'Itinéraire' }).getAttribute('href'))
      .toBe(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent('14, rue des Orangers, Californie, Casablanca')}`)
    expect(screen.queryByText(/suivi par/)).toBeNull()
    expect(screen.queryByText(/DH/)).toBeNull()
  })

  it('client_site servi (contrat chantier_pret_a_poser) : la personne en titre, la ville une seule fois', () => {
    const { client_site: site } = reponseContrat('installations', 'chantier_pret_a_poser').data
    render(<ClientChantier installation={{ ...detail, client_nom: 'Villa Bennani — Casablanca', client_site: site }} />)
    expect(screen.getByRole('heading', { name: site.nom })).toBeInTheDocument()
    expect(screen.getByText(`suivi par ${site.suivi_par}`)).toBeInTheDocument()
    const infos = screen.getByText(/rue des Orangers/)
    expect(infos.textContent.match(/Casablanca/g)).toHaveLength(1)
    expect(infos).toHaveTextContent(site.acces)
    expect(screen.getByRole('link', { name: 'Appeler' })).toHaveAttribute('href', `tel:${site.telephone}`)
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['Appeler', 'WhatsApp', 'Itinéraire'])
  })

  it('adresse du chantier portant déjà la ville : la ville n’est pas répétée', () => {
    render(<ClientChantier installation={{ ...detail, site_adresse: '14, rue des Orangers, Casablanca' }} />)
    expect(screen.getByText(/rue des Orangers/).textContent.match(/Casablanca/g)).toHaveLength(1)
  })

  it('sans téléphone ni Appeler ni WhatsApp', () => {
    render(<ClientChantier installation={{ ...detail, contact_site_telephone: '' }} />)
    expect(screen.queryByText('Appeler')).toBeNull()
    expect(screen.queryByText('WhatsApp')).toBeNull()
    expect(screen.getByRole('link', { name: 'Itinéraire' })).toBeInTheDocument()
  })

  it('champs non servis (sans client_pii_voir) ⇒ ni adresse, ni consignes, ni bouton', () => {
    render(<ClientChantier installation={{ id: 101 }} />)
    expect(screen.getByRole('heading', { name: 'Client à renseigner' })).toBeInTheDocument()
    expect(screen.queryByText(/Appeler|WhatsApp|Itinéraire/)).toBeNull()
    expect(screen.queryByRole('paragraph')).toBeNull()
  })

  it('GPS servi ⇒ itinéraire vers le point ; « suivi par » seulement s’il est servi', () => {
    render(<ClientChantier installation={{ ...detail, gps_lat: '33.573110', gps_lng: '-7.589843', commercial_nom: 'Salma' }} />)
    expect(screen.getByRole('link', { name: 'Itinéraire' }))
      .toHaveAttribute('href', 'https://www.google.com/maps/dir/?api=1&destination=33.573110,-7.589843')
    expect(screen.getByText('suivi par Salma')).toBeInTheDocument()
  })
})
