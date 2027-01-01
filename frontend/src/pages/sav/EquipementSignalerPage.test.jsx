import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

/* XSAV19 — page publique « Signaler un problème » via QR équipement, sans
   login. api (axios) mocké. */

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}))

import api from '../../api/axios'
import EquipementSignalerPage from './EquipementSignalerPage'

beforeEach(() => { api.get.mockResolvedValue({ data: { valide: true } }) })
afterEach(() => { cleanup(); vi.resetAllMocks() })

const renderPage = (token = 'eq-tok-1') => render(
  <MemoryRouter initialEntries={[`/e/${token}`]}>
    <Routes>
      <Route path="/e/:token" element={<EquipementSignalerPage />} />
    </Routes>
  </MemoryRouter>,
)

describe('EquipementSignalerPage (public, XSAV19)', () => {
  it('envoie le signalement avec la description et affiche la référence créée', async () => {
    api.post.mockResolvedValueOnce({ data: { reference: 'SAV-2026-042' } })
    renderPage('eq-tok-1')

    fireEvent.change(screen.getByLabelText('Description du problème'), {
      target: { value: "L'onduleur ne s'allume plus." },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le signalement' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
    const [url, form] = api.post.mock.calls[0]
    expect(url).toBe('/public/sav/equipement/eq-tok-1/signaler/')
    expect(form.get('description')).toBe("L'onduleur ne s'allume plus.")

    expect(await screen.findByText(/SAV-2026-042/)).toBeInTheDocument()
  })

  it('affiche un message honnête si le lien est invalide (404)', async () => {
    api.post.mockRejectedValueOnce({
      response: { status: 404, data: { detail: 'Introuvable.' } },
    })
    renderPage('bad-token')
    fireEvent.change(screen.getByLabelText('Description du problème'), {
      target: { value: 'Panne' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le signalement' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Ce lien n'est pas valide")
    // Le texte saisi reste lisible : rien n'est perdu sur un échec d'envoi.
    expect(screen.getByText('Panne')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })

  it.each([
    ['réseau coupé', {}],
    ['erreur serveur', { response: { status: 500, data: { detail: 'Traceback' } } }],
    ['trop de demandes', { response: { status: 429 } }],
  ])('%s à l’envoi : saisie conservée, « Réessayer » renvoie', async (_nom, erreur) => {
    api.post.mockRejectedValueOnce(erreur)
    api.post.mockResolvedValueOnce({ status: 201, data: { reference: 'SAV-2026-050' } })
    renderPage()
    fireEvent.change(screen.getByLabelText('Description du problème'), {
      target: { value: 'Panne' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le signalement' }))
    const bouton = await screen.findByRole('button', { name: 'Réessayer' })
    expect(screen.getByRole('alert')).not.toHaveTextContent('Traceback')
    expect(screen.getByLabelText('Description du problème').value).toBe('Panne')
    fireEvent.click(bouton)
    expect(await screen.findByText(/SAV-2026-050/)).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledTimes(2)
  })

  it('désactive le bouton tant que la description est vide', () => {
    renderPage()
    expect(screen.getByRole('button', { name: 'Envoyer le signalement' })).toBeDisabled()
  })
})

describe('EquipementSignalerPage — lien vérifié à l’ouverture (XS-F18)', () => {
  it('lien mort (404) : message dès l’ouverture, pas de formulaire', async () => {
    api.get.mockRejectedValue({ response: { status: 404 } })
    renderPage('mort')
    expect(await screen.findByRole('alert')).toHaveTextContent("Ce lien n'est pas valide")
    expect(api.get).toHaveBeenCalledWith(
      '/public/sav/equipement/mort/signaler/', { suppressErrorToast: true })
    expect(screen.queryByLabelText('Description du problème')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Envoyer le signalement' })).toBeNull()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('appareil retiré (410) : dit la phrase du serveur, pas « lien pas valide »', async () => {
    api.get.mockRejectedValue({ response: { status: 410, data: {
      detail: "Cet appareil n'est plus en service chez vous : contactez-nous." } } })
    renderPage('retire')
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent("n'est plus en service chez vous")
    expect(alerte).not.toHaveTextContent("Ce lien n'est pas valide")
    expect(screen.queryByLabelText('Description du problème')).toBeNull()
  })

  it.each([
    ['réseau coupé', {}],
    ['erreur serveur', { response: { status: 503 } }],
    ['route absente', { response: { status: 405 } }],
  ])('vérification en échec (%s) : le formulaire reste utilisable', async (_nom, erreur) => {
    api.get.mockRejectedValue(erreur)
    api.post.mockResolvedValueOnce({ status: 201, data: { reference: 'SAV-2026-060' } })
    renderPage()
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
    fireEvent.change(screen.getByLabelText('Description du problème'), {
      target: { value: 'Panne' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le signalement' }))
    expect(await screen.findByText(/SAV-2026-060/)).toBeInTheDocument()
  })

  it('vérification lente : annoncée, sans bloquer la saisie ; un 404 tardif garde le texte', async () => {
    let refuser
    api.get.mockReturnValue(new Promise((_ok, ko) => { refuser = ko }))
    renderPage()
    expect(screen.getByRole('status')).toHaveTextContent('Vérification du lien')
    fireEvent.change(screen.getByLabelText('Description du problème'), {
      target: { value: 'Voyant rouge' },
    })
    refuser({ response: { status: 404 } })
    expect(await screen.findByRole('alert')).toHaveTextContent("Ce lien n'est pas valide")
    expect(screen.getByText('Voyant rouge')).toBeInTheDocument()
  })
})

describe('EquipementSignalerPage — mise en page publique (XS-B5)', () => {
  it('porte le nom de la société rendu par le serveur ; la photo choisie est nommée en français', async () => {
    api.get.mockResolvedValueOnce({ data: { valide: true, societe: 'Soleil du Sud' } })
    renderPage()
    expect(await screen.findByText('Soleil du Sud')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Signaler un problème')
    fireEvent.change(screen.getByLabelText(/Ajouter une photo/), {
      target: { files: [new File(['x'], 'panne.png', { type: 'image/png' })] },
    })
    expect(screen.getByText(/panne\.png/)).toBeInTheDocument()
  })
})

describe('EquipementSignalerPage — type d’appareil (D2)', () => {
  it('dit le type d’appareil quand le serveur le donne', async () => {
    api.get.mockResolvedValue({ data: { valide: true, type_appareil: 'Onduleur' } })
    renderPage()
    expect(await screen.findByText('Appareil : Onduleur')).toBeInTheDocument()
  })

  it('ne dit rien de l’appareil quand le type est inconnu', async () => {
    renderPage()
    await waitFor(() => expect(screen.queryByText('Vérification du lien…')).toBeNull())
    expect(screen.queryByText(/^Appareil :/)).toBeNull()
  })
})
