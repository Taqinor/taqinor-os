// Nouveau fichier car : composant neuf (« Ce que voit le client », ACHT1370 côté fiche)
import { readFileSync } from 'node:fs'
import { useState } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

const api = vi.hoisted(() => ({}))
vi.mock('../../../api/installationsApi', () => ({ default: api }))

import ApercuClient from './ApercuClient'
import SuiviClient from '../client/SuiviClient'
import InterventionSuiviPublicPage from '../../../pages/installations/InterventionSuiviPublicPage'
import { dateLongue, heureParlee } from './dates'

// Les photos de l'aperçu sont lues par la session, en blob (jsdom n'a pas d'adresse d'objet).
beforeEach(() => {
  let n = 0
  URL.createObjectURL = vi.fn(() => `blob:apercu-${++n}`)
  URL.revokeObjectURL = vi.fn()
  api.getPhotoApercuClient = vi.fn(() => Promise.resolve({ data: new Blob(['image']) }))
})
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); })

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

  // Sortie de lot 5, D6 — Échap rendait le focus à la page entière : le clavier repartait du haut.
  it('ouvert au clavier puis Échap : le focus revient au bouton qui l’a ouvert', async () => {
    api.getSuiviClient = vi.fn(() => Promise.resolve(suivi))
    function Fiche() {
      const [ouvert, setOuvert] = useState(false)
      return (<><button type="button">Autre</button><button type="button" onClick={() => setOuvert(true)}>Ce que voit le client</button>
        {ouvert && <ApercuClient id={101} onFermer={() => setOuvert(false)} />}</>)
    }
    render(<Fiche />)
    const bouton = screen.getByRole('button', { name: 'Ce que voit le client' })
    bouton.focus()
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByText(/^Bonjour/)).toBeInTheDocument()
    expect(bouton).not.toHaveFocus()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(bouton).toHaveFocus())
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

  /* Rejeu final P1 — le bureau lisait une autre visite que la page du client. Les deux pages montées
     pour de vrai sur la même réponse servie, comparées ligne à ligne. */
  const etapes = (n) => suivi.data.etapes.map((e, i) => ({ ...e, etat: i < n - 1 ? 'fait' : i === n - 1 ? 'en_cours' : 'a_venir' }))
  const passage = { date_prevue: '2026-12-28', fenetre_debut: null, fenetre_fin: null, en_route: false }
  const POSE = { ...suivi.data.pose, fenetre_debut: null, fenetre_fin: null, confirmation_client: null }
  const PHASES = [
    ['pose planifiée', 3, { ...POSE, date_debut: '2026-12-27', date_fin: '2026-12-27', a_venir: true }, passage, 'Passage prévu lundi 28 décembre.'],
    ['pose en cours', 4, { ...POSE, date_debut: '2026-12-23', date_fin: '2026-12-26', a_venir: false, commencee: true, jour: { n: 2, total: 4 } }, passage, 'Passage prévu lundi 28 décembre.'],
    ['équipe en route', 4, { ...POSE, date_debut: '2026-12-23', date_fin: '2026-12-26', a_venir: false, commencee: true }, { ...passage, date_prevue: '2026-12-24', en_route: true }, 'Votre équipe est en route'],
    ['réceptionné', 6, { ...POSE, date_debut: '2026-12-10', date_fin: '2026-12-11', a_venir: false }, null, null],
  ]
  it.each(PHASES)('rejeu final P1 — %s : l’aperçu et la page du client disent les mêmes lignes', async (_, n, pose, prochain_passage, attendu) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T10:00:00Z') })
    const servi = { ...suivi.data, etape_courante: n, etapes: etapes(n), pose, prochain_passage }
    const lignes = (racine) => [...racine.querySelectorAll('.ch-suivi :is(h1, h2, h3, h4, p, li, a)')].map((e) => e.textContent.replace(/\s/g, ' '))
    api.getSuiviClient = vi.fn(() => Promise.resolve({ data: servi }))
    // La visite du lien est une autre : elle ne change rien à ce que la page dit.
    api.getInterventionPubliqueSilencieuse = vi.fn(() => Promise.resolve({ data: { statut: 'a_preparer', date_prevue: '2026-12-30', fenetre_debut: null, fenetre_fin: null, eta_minutes: null, distance_km: null, suivi_client: servi } }))
    render(<ApercuClient id={70} ouvert onFermer={() => {}} />)
    const boite = screen.getByRole('dialog', { name: 'Ce que voit le client' })
    await within(boite).findByText(`étape ${n} sur 7`)
    const bureau = lignes(boite)
    cleanup()
    const { container } = render(<MemoryRouter initialEntries={['/intervention/JETON']}><Routes><Route path="/intervention/:token" element={<InterventionSuiviPublicPage />} /></Routes></MemoryRouter>)
    await screen.findByText(`étape ${n} sur 7`)
    expect(bureau).toEqual(lignes(container))
    if (attendu) expect(bureau.join(' ')).toContain(attendu)
    else expect(bureau.join(' ')).not.toMatch(/Passage|en route/)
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

  it('ACHT1963 — la photo relue est lue à son adresse signée, en image locale ; une photo illisible est dite en mots, jamais cassée', async () => {
    const adresse = (n) => `/api/django/public/installations/photo-client/WzEs${n}XQ:1vYabc:signature/`
    const ligne = (n) => ({ type: 'photo', date: '2026-12-22', texte: 'Photo de votre chantier', photo_url: adresse(n) })
    api.getSuiviClient = vi.fn(() => Promise.resolve({ data: { ...suivi.data, nouvelles: [ligne(1), ligne(2)] } }))
    api.getPhotoApercuClient = vi.fn((url) => (url === adresse(1)
      ? Promise.resolve({ data: new Blob(['image']) }) : Promise.reject({ response: { status: 404 } })))
    const { unmount } = render(<ApercuClient id={101} ouvert onFermer={() => {}} />)
    const boite = screen.getByRole('dialog', { name: 'Ce que voit le client' })
    expect(await within(boite).findByText("Une photo n'a pas pu être chargée ici.")).toBeInTheDocument()
    expect(api.getPhotoApercuClient.mock.calls).toEqual([[adresse(1)], [adresse(2)]])
    expect([...boite.querySelectorAll('.ch-suivi__vignette img')].map((i) => i.getAttribute('src'))).toEqual(['blob:apercu-1'])
    expect(boite.innerHTML).not.toContain('/api/django/')
    unmount()
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:apercu-1'))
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
