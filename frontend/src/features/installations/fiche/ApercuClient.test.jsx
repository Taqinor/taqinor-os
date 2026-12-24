// Nouveau fichier car : composant neuf (« Ce que voit le client », ACHT1370 côté fiche)
import { readFileSync } from 'node:fs'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

const api = vi.hoisted(() => ({}))
vi.mock('../../../api/installationsApi', () => ({ default: api }))

import ApercuClient from './ApercuClient'
import SuiviClient from '../client/SuiviClient'
import { dateLongue, heureParlee } from './dates'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const suivi = reponseContrat('installations', 'chantier_suivi_client')

describe('ApercuClient — « Ce que voit le client »', () => {
  it('lit suivi-client : mots du client, sept étapes, pose en toutes lettres, aucun prix', async () => {
    api.getSuiviClient = vi.fn(() => Promise.resolve(suivi))
    render(<ApercuClient id={101} ouvert onFermer={() => {}} />)
    const boite = screen.getByRole('dialog', { name: 'Ce que voit le client' })
    expect(await within(boite).findByText(/^Bonjour/)).toBeInTheDocument()
    expect(api.getSuiviClient).toHaveBeenCalledWith(101)
    expect(within(boite).getByRole('heading', { level: 3 })).toHaveTextContent('Votre pose est prévue mercredi 23 décembre')
    expect(within(boite).getByText(/^L'équipe de Hamza arrive entre 8\sh et 9\sh\.$/)).toBeInTheDocument()
    expect(within(boite).getByText('Trois personnes, pendant deux jours.')).toBeInTheDocument()
    expect(within(boite).getByText('étape 3 sur 7')).toBeInTheDocument()
    expect(within(boite).getByText('Aucun document à consulter pour le moment.')).toBeInTheDocument()
    expect(boite.querySelector('.ch-suivi').textContent).not.toMatch(/DH|MAD|€|prix|marge|\d[\d\s\u00a0\u202f]*[.,]\d{2}\b/i)
    expect(within(boite).queryByRole('textbox')).toBeNull()
  })

  it('rejeu P5 — l\'aperçu rend EXACTEMENT ce que rend la page publique pour la même réponse', async () => {
    const enPose = { ...suivi.data, pose: { ...suivi.data.pose, equipe_sur_place: true } }
    api.getSuiviClient = vi.fn(() => Promise.resolve({ data: enPose }))
    render(<ApercuClient id={101} ouvert onFermer={() => {}} />)
    const boite = screen.getByRole('dialog', { name: 'Ce que voit le client' })
    await within(boite).findByText("Votre équipe est sur place aujourd'hui.")
    const apercu = boite.querySelector('.ch-suivi').textContent
    cleanup()
    const { container } = render(<SuiviClient suivi={enPose} />)
    expect(apercu).toBe(container.querySelector('.ch-suivi').textContent)
  })

  it('ACHT1406 écart 1 — dans l’aperçu, la page du client prend la hauteur de son contenu (pas de vide sous le pied)', async () => {
    api.getSuiviClient = vi.fn(() => Promise.resolve(suivi))
    render(<ApercuClient id={101} ouvert onFermer={() => {}} />)
    const boite = screen.getByRole('dialog', { name: 'Ce que voit le client' })
    await within(boite).findByText('étape 3 sur 7')
    expect(boite).toHaveClass('ch-apercu')
    expect(boite.querySelector('.ch-suivi')).toHaveClass('chantiers-v2')
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/70-suivi-client.css`, 'utf8')
    expect(css).toMatch(/\.chantiers-v2\.ch-apercu \.chantiers-v2\.ch-suivi\s*\{\s*min-height:\s*0;\s*\}/)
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
