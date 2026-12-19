// Nouveau fichier car : composant neuf (« Ce que voit le client », ACHT1370 côté fiche)
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

const api = vi.hoisted(() => ({}))
vi.mock('../../../api/installationsApi', () => ({ default: api }))

import ApercuClient from './ApercuClient'
import { dateLongue, heureParlee } from './dates'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const suivi = reponseContrat('installations', 'chantier_suivi_client')

describe('ApercuClient — « Ce que voit le client »', () => {
  it('lit suivi-client : mots du client, sept étapes, pose en toutes lettres, aucun prix', async () => {
    api.getSuiviClient = vi.fn(() => Promise.resolve(suivi))
    render(<ApercuClient id={101} ouvert onFermer={() => {}} />)
    const boite = screen.getByRole('dialog', { name: 'Ce que voit le client' })
    expect(await within(boite).findByText('Bonjour, Bennani')).toBeInTheDocument()
    expect(api.getSuiviClient).toHaveBeenCalledWith(101)
    expect(within(boite).getByText('Votre pose est prévue mercredi 23 décembre.')).toBeInTheDocument()
    expect(within(boite).getByText(/^L'équipe de Hamza arrive entre 8\sh et 9\sh\.$/)).toBeInTheDocument()
    expect(within(boite).getByText('3 personnes, pendant 2 jours.')).toBeInTheDocument()
    expect(within(boite).getByRole('heading', { name: 'Les étapes · étape 3 sur 7' })).toBeInTheDocument()
    const etapes = within(boite).getAllByRole('listitem')
    expect(etapes.map((li) => li.firstChild.textContent)).toEqual(suivi.data.etapes.map((e) => e.libelle))
    expect(etapes[0]).toHaveTextContent('fait le mardi 1er décembre')
    expect(etapes[2]).toHaveTextContent('en cours')
    expect(within(boite).getByText("Aucun document pour l'instant.")).toBeInTheDocument()
    expect(boite.querySelector('.ch-apercu__corps').textContent).not.toMatch(/DH|MAD|€|prix|marge|\d[\d\s\u00a0\u202f]*[.,]\d{2}\b/i)
    expect(within(boite).queryByRole('textbox')).toBeNull()
  })

  it('refus (403) dit en clair pourquoi ; « Fermer l’aperçu » remonte la fermeture', async () => {
    api.getSuiviClient = vi.fn(() => Promise.reject({ response: { status: 403 } }))
    const onFermer = vi.fn()
    render(<ApercuClient id={101} ouvert onFermer={onFermer} />)
    expect(await screen.findByRole('alert')).toHaveTextContent("Vous n'avez pas accès à la page de suivi de ce chantier.")
    await userEvent.click(screen.getByRole('button', { name: "Fermer l'aperçu" }))
    expect(onFermer).toHaveBeenCalled()
  })

  it('fermé : aucune lecture', () => {
    api.getSuiviClient = vi.fn()
    render(<ApercuClient id={101} ouvert={false} onFermer={() => {}} />)
    expect(api.getSuiviClient).not.toHaveBeenCalled()
  })

  it('dates en toutes lettres lues en UTC ; heures parlées', () => {
    expect(dateLongue('2026-12-23')).toBe('mercredi 23 décembre')
    expect(dateLongue('2026-12-01')).toBe('mardi 1er décembre')
    expect(dateLongue(null)).toBeNull()
    expect(heureParlee('08:30:00')).toBe('8\u00a0h\u00a030')
  })
})
