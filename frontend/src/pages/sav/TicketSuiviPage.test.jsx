import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

/* XSAV10/FG86 — page publique de suivi (statut) + enquête CSAT, sans login.
   api (axios) mocké. */

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}))

import api from '../../api/axios'
import TicketSuiviPage from './TicketSuiviPage'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const renderPage = (token = 'tok-1') => render(
  <MemoryRouter initialEntries={[`/suivi/${token}`]}>
    <Routes>
      <Route path="/suivi/:token" element={<TicketSuiviPage />} />
    </Routes>
  </MemoryRouter>,
)

describe('TicketSuiviPage (public, XSAV10/FG86)', () => {
  it('affiche le statut public du ticket résolu par token', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        reference: 'SAV-2026-001', statut: 'en_cours',
        statut_display: 'En cours', date_modification: '2026-07-01T10:00:00Z',
      },
    })
    renderPage('tok-1')
    expect(api.get).toHaveBeenCalledWith('/public/sav/ticket/tok-1/', { suppressErrorToast: true })
    expect(await screen.findByText('SAV-2026-001')).toBeInTheDocument()
    expect(screen.getByText('En cours')).toBeInTheDocument()
  })

  it('le message du client garde son sens de lecture ; la mention « photo jointe » est à part', async () => {
    api.get.mockResolvedValueOnce({ data: {
      reference: 'SAV-3', statut: 'nouveau', statut_display: 'Nouveau', messages: [
        { le: '2027-01-02T10:00:00Z', du_client: true, texte: 'Voyant rouge.\n(Photo jointe)' }],
    } })
    renderPage('tok-3')
    expect(await screen.findByText('Voyant rouge.')).toHaveAttribute('dir', 'auto')
    expect(screen.getByText('(Photo jointe)')).toBeInTheDocument()
  })

  it('PT-38 — réseau coupé pendant la réponse : le texte reste, le bouton propose de réessayer', async () => {
    api.get.mockResolvedValueOnce({ data: { reference: 'SAV-4', statut: 'nouveau', messages: [], peut_repondre: true } })
    renderPage('tok-4')
    fireEvent.change(await screen.findByLabelText('Votre message'), { target: { value: 'Toujours en panne' } })
    api.post.mockRejectedValueOnce(new Error('Network Error'))
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }))
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
    expect(screen.getByLabelText('Votre message')).toHaveValue('Toujours en panne')
  })

  it('lien inconnu (404) : il n’est plus valide et on dit quoi faire, sans bouton réessayer', async () => {
    api.get.mockRejectedValueOnce({
      response: { status: 404, data: { detail: 'Introuvable.' } },
    })
    renderPage('bad-token')
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent(/n'est plus valide. Répondez au message/)
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })

  it.each([
    ['réseau coupé', {}],
    ['erreur serveur', { response: { status: 502 } }],
    ['trop de demandes', { response: { status: 429 } }],
  ])('%s : « Réessayer » relance sans recharger', async (_nom, erreur) => {
    api.get.mockRejectedValueOnce(erreur)
    api.get.mockResolvedValueOnce({ data: { reference: 'SAV-8', statut: 'nouveau' } })
    renderPage()
    const bouton = await screen.findByRole('button', { name: 'Réessayer' })
    expect(screen.getByRole('alert')).toHaveTextContent('Votre lien de suivi reste valable.')
    expect(screen.queryByText(/n'est plus valide/)).toBeNull()
    fireEvent.click(bouton)
    expect(await screen.findByText('SAV-8')).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledTimes(2)
  })

  it('le chargement est annoncé', () => {
    api.get.mockReturnValueOnce(new Promise(() => {}))
    renderPage()
    expect(screen.getByRole('status')).toHaveTextContent('Chargement')
  })

  it('envoi de la note sans réseau : la saisie reste et « Réessayer » renvoie', async () => {
    api.get.mockResolvedValueOnce({ data: { reference: 'SAV-2', statut: 'resolu' } })
    api.post.mockRejectedValueOnce({})
    api.post.mockResolvedValueOnce({ data: { note: 5 } })
    renderPage()
    await screen.findByText('SAV-2')
    fireEvent.click(screen.getByRole('radio', { name: '5 étoiles' }))
    fireEvent.change(screen.getByPlaceholderText('Commentaire (optionnel)'), { target: { value: 'Bien' } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer ma réponse' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Votre réponse n'est pas partie")
    expect(screen.getByPlaceholderText('Commentaire (optionnel)').value).toBe('Bien')
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Merci pour votre retour !')).toBeInTheDocument()
  })

  it('propose le CSAT pour un ticket résolu et envoie la note', async () => {
    api.get.mockResolvedValueOnce({
      data: { reference: 'SAV-2', statut: 'resolu', statut_display: 'Résolu' },
    })
    api.post.mockResolvedValueOnce({ data: { note: 5, commentaire: '' } })
    renderPage('tok-2')
    await screen.findByText('SAV-2')
    fireEvent.click(screen.getByRole('radio', { name: '5 étoiles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer ma réponse' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      '/public/sav/ticket/tok-2/satisfaction/', { note: 5, commentaire: undefined }, { suppressErrorToast: true }))
    expect(await screen.findByText('Merci pour votre retour !')).toBeInTheDocument()
  })

  it('ne propose pas le CSAT pour un ticket non résolu', async () => {
    api.get.mockResolvedValueOnce({
      data: { reference: 'SAV-3', statut: 'nouveau', statut_display: 'Nouveau' },
    })
    renderPage('tok-3')
    await screen.findByText('SAV-3')
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
  })
})

describe('TicketSuiviPage — mise en page publique (XS-S9, XS-B5)', () => {
  it('étoiles : un groupe de boutons radio nommé, choisi au clavier et annoncé', async () => {
    api.get.mockResolvedValueOnce({ data: { reference: 'SAV-2', statut: 'resolu' } })
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findByText('SAV-2')
    expect(screen.getByRole('group', { name: 'Note de satisfaction' })).toBeInTheDocument()
    expect(screen.getAllByRole('radio')).toHaveLength(5)
    const trois = screen.getByRole('radio', { name: '3 étoiles' })
    await user.click(trois)
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: '4 étoiles' })).toBeChecked()
    expect(screen.getByRole('status')).toHaveTextContent('4 étoiles sur 5')
    // Couleurs en jetons seulement : aucune couleur posée à la main.
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}|style="[^"]*color/i)
  })

  it('porte le nom de la société rendu par le serveur et un titre principal', async () => {
    api.get.mockResolvedValueOnce({ data: {
      reference: 'SAV-1', statut: 'en_cours', statut_display: 'En cours', societe: { nom: 'Soleil du Sud', telephone: null, adresse: null } } })
    renderPage()
    expect(await screen.findByText('Soleil du Sud')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Suivi de votre demande')
  })
})

describe('TicketSuiviPage — où en est la demande (D2)', () => {
  const ticket = (plus = {}) => ({
    reference: 'SAV-7', statut: 'en_cours', statut_display: 'En cours',
    societe: { nom: 'Soleil SARL', telephone: null, adresse: null },
    etapes: [
      { cle: 'recue', etat: 'fait', date: '2026-07-01' },
      { cle: 'prise_en_charge', etat: 'fait', date: null },
      { cle: 'intervention', etat: 'en_cours', date: null },
      { cle: 'resolu', etat: 'a_venir', date: null },
    ],
    contact: { telephone: null, lien_whatsapp: null },
    ...plus,
  })
  const ouvrir = async (data) => {
    api.get.mockResolvedValueOnce({ data })
    renderPage()
    await screen.findByText('SAV-7')
  }

  it('montre les quatre étapes, datées quand la date est connue', async () => {
    await ouvrir(ticket())
    const etapes = screen.getAllByRole('listitem')
    expect(etapes.map((li) => li.textContent)).toEqual([
      'Demande reçueFait le 1 juillet 2026', 'Prise en chargeFait',
      'InterventionÉtape actuelle', 'RésoluÀ venir',
    ])
    expect(etapes[2]).toHaveAttribute('aria-current', 'step')
  })

  it('D6 — le titre dit l’étape en cours, jamais un statut en retard sur elle', async () => {
    await ouvrir(ticket({ statut: 'planifie', statut_display: 'Planifié' }))
    expect(screen.getAllByText('Intervention')).toHaveLength(2) // le titre et l’étape
    expect(screen.queryByText('Planifié')).toBeNull()
  })

  it('ticket « Nouveau » : « Demande reçue », jamais « Prise en charge » en titre', async () => {
    await ouvrir(ticket({ statut: 'nouveau', statut_display: 'Nouveau', etapes: [
      { cle: 'recue', etat: 'fait', date: '2026-07-01' },
      ...['prise_en_charge', 'intervention', 'resolu'].map((cle) => ({ cle, etat: 'a_venir', date: null })),
    ] }))
    expect(screen.getAllByText('Demande reçue')).toHaveLength(2) // le titre et l’étape
    expect(screen.getAllByText('Prise en charge')).toHaveLength(1)
  })

  it.each([
    ['client', 'Nous attendons votre réponse.'],
    ['piece', 'Nous attendons une pièce.'],
    ['fabricant', 'Nous attendons la réponse du fabricant.'],
    ['retour', 'Une nouvelle visite est à prévoir.'],
  ])('dit l’attente « %s » en clair', async (motif, phrase) => {
    await ouvrir(ticket({ attente_motif: motif }))
    expect(screen.getByText(phrase)).toBeInTheDocument()
  })

  it.each([
    ['rendez_vous', 'Rendez-vous prévu le 9 juillet 2026'],
    ['point', 'Nous refaisons le point le 9 juillet 2026'],
  ])('annonce la prochaine date (%s)', async (type, phrase) => {
    await ouvrir(ticket({ prochaine_date: { type, date: '2026-07-09' } }))
    expect(screen.getByText(phrase)).toBeInTheDocument()
  })

  it('propose de nous joindre avec le téléphone de la société', async () => {
    await ouvrir(ticket({
      contact: { telephone: '0612345678', lien_whatsapp: 'https://wa.me/212612345678?text=x' },
    }))
    expect(screen.getByRole('link', { name: 'Nous écrire sur WhatsApp' }))
      .toHaveAttribute('href', 'https://wa.me/212612345678?text=x')
    expect(screen.getByRole('link', { name: 'Appeler le 0612345678' }))
      .toHaveAttribute('href', 'tel:0612345678')
  })

  it('sans téléphone au profil : aucun bouton de contact, aucune attente inventée', async () => {
    await ouvrir(ticket())
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.queryByText(/Nous attendons|Rendez-vous/)).toBeNull()
  })
})
