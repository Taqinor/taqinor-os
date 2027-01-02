import { describe, it, expect, vi, afterEach, beforeEach, beforeAll } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'

/* APX27 — Avant/Après appariés : la preuve qui vend.
   Couvre (1) la galerie UNIFIÉE en lecture (chantier + photos des
   interventions liées, badge d'origine, aucune action d'écriture sur les
   photos d'intervention) ; (2) la vue « Comparer » (paires avant/après CSS
   slider) ; (3) le compteur de complétion VX44 reste scopé au chantier
   (non éteint par une photo d'intervention). Tout le réseau est mocké. */

const { installationsApiMock, recordsApiMock } = vi.hoisted(() => ({
  installationsApiMock: {
    getInterventions: vi.fn(() => Promise.resolve({ data: [] })),
    getPhotos: vi.fn(() => Promise.resolve({ data: { groupes: {} } })),
  },
  recordsApiMock: {
    getAttachments: vi.fn(() => Promise.resolve({ data: [] })),
    uploadAttachment: vi.fn(),
    deleteAttachment: vi.fn(() => Promise.resolve({})),
    restaurerAttachment: vi.fn(() => Promise.resolve({})),
    setAttachmentPhase: vi.fn(),
  },
}))
// jsdom ne décode aucune image : la compression rend le fichier tel quel.
vi.mock('../../ui/file-utils', async (original) => ({ ...(await original()), compressImage: async (f) => f }))
vi.mock('../../api/installationsApi', () => ({ default: installationsApiMock }))
vi.mock('../../api/recordsApi', () => ({ default: recordsApiMock }))

import ChantierPhotos from './ChantierPhotos'
import { toast } from '../../ui'
import { polyfillResizeObserver } from '../../test/selectNatif'

beforeAll(polyfillResizeObserver)

function authReducer(role) {
  return (state = typeof role === 'string' ? { role } : role) => state
}

function renderPage(role = 'admin', installation = undefined) {
  const store = configureStore({ reducer: { auth: authReducer(role) } })
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <ThemeProvider>
          <ChantierPhotos installationId={42} installation={installation} />
        </ThemeProvider>
      </MemoryRouter>
    </Provider>,
  )
}

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => cleanup())

describe('ChantierPhotos — galerie unifiée (APX27)', () => {
  it('fusionne les photos chantier + intervention par phase, avec un badge d’origine sur les secondes', async () => {
    recordsApiMock.getAttachments.mockResolvedValueOnce({
      data: [
        { id: 1, filename: 'chantier-avant.jpg', mime: 'image/jpeg', phase: 'avant', url: '/a/1' },
      ],
    })
    installationsApiMock.getInterventions.mockResolvedValueOnce({
      data: [{ id: 9, type_intervention_display: 'Pose', date_realisee: '2026-07-12' }],
    })
    installationsApiMock.getPhotos.mockResolvedValueOnce({
      data: {
        groupes: {
          avant: [{
            cle: 'avant-general', libelle: 'Avant', phase: 'avant', obligatoire: false,
            photos: [{ id: 100, filename: 'interv-avant.jpg', mime: 'image/jpeg', url: '/a/100' }],
          }],
          pendant: [],
          apres: [],
        },
      },
    })

    renderPage()

    await waitFor(() => expect(installationsApiMock.getInterventions)
      .toHaveBeenCalledWith(expect.objectContaining({ installation: 42 })))
    await screen.findByAltText('chantier-avant.jpg')
    await screen.findByAltText('interv-avant.jpg')

    // Badge d'origine : le libellé de l'intervention (type + date) est visible.
    expect(await screen.findByText(/Pose/)).toBeInTheDocument()

    // Seule la photo CHANTIER a un bouton Supprimer (rôle admin) — la photo
    // d'intervention reste EN LECTURE (elle appartient à sa propre fiche).
    expect(screen.getAllByRole('button', { name: 'Retirer' })).toHaveLength(1)
  })

  const ouvrirLeRetrait = async () => {
    recordsApiMock.getAttachments.mockResolvedValueOnce({
      data: [{ id: 7, filename: 'toit.jpg', mime: 'image/jpeg', phase: 'avant', url: '/a/7' }],
    })
    renderPage()
    await screen.findByAltText('toit.jpg')
    await userEvent.click(screen.getByRole('button', { name: 'Retirer' }))
    return screen.findByRole('alertdialog')
  }

  it('D2 — le dialogue dit ce qui se passe : corbeille, 30 jours, trace au fil ; jamais « irréversible »', async () => {
    const dialogue = await ouvrirLeRetrait()
    expect(dialogue).toHaveTextContent('Retirer ce fichier du chantier ?')
    expect(dialogue).toHaveTextContent(/part à la corbeille : il peut être restauré pendant 30 jours/)
    expect(dialogue).toHaveTextContent(/Le fil\s+du chantier garde qui l’a retiré et quand/)
    expect(dialogue).not.toHaveTextContent(/irréversible|supprim/i)
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Retirer' }))
    await waitFor(() => expect(recordsApiMock.deleteAttachment).toHaveBeenCalledWith(7))
  })

  it('SEM-02 — une photo retirée par erreur revient par « Annuler »', async () => {
    const annonce = vi.spyOn(toast, 'success')
    const dialogue = await ouvrirLeRetrait()
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Retirer' }))
    await waitFor(() => expect(annonce).toHaveBeenCalledWith('« toit.jpg » est dans la corbeille.', expect.anything()))
    const lectures = recordsApiMock.getAttachments.mock.calls.length
    await annonce.mock.calls[0][1].action.onClick()
    expect(recordsApiMock.restaurerAttachment).toHaveBeenCalledWith(7)
    await waitFor(() => expect(recordsApiMock.getAttachments.mock.calls.length).toBeGreaterThan(lectures))
    annonce.mockRestore()
  })

  it('D2 — un retrait refusé se dit, la photo reste à l’écran', async () => {
    recordsApiMock.deleteAttachment.mockRejectedValueOnce(new Error('500'))
    const dialogue = await ouvrirLeRetrait()
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Retirer' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Le fichier n’a pas été retiré')
    expect(screen.getByAltText('toit.jpg')).toBeInTheDocument()
  })

  const RAISON = 'Cette photo est portée par une réserve du PV de réception signé : elle ne se retire plus et ne se remplace plus.'
  const EQUIPE = { role: 'admin', role_nom: 'Administrateur', permissions: ['installation_gerer'] }
  const DIRECTEUR = { role: 'admin', role_nom: 'Directeur', permissions: ['installation_gerer', 'passe_outre_directeur'] }
  const afficherFigee = async (compte, attente = {}) => {
    recordsApiMock.getAttachments.mockResolvedValueOnce({ data: [
      { id: 7, filename: 'signee.jpg', mime: 'image/jpeg', phase: 'avant', url: '/a/7', photo_figee: RAISON, ...attente },
      { id: 8, filename: 'libre.jpg', mime: 'image/jpeg', phase: 'pendant', url: '/a/8', photo_figee: null },
    ] })
    renderPage(compte)
    await screen.findByAltText('signee.jpg')
    return screen.getAllByRole('button', { name: 'Retirer' })
  }

  it('D-CHL5-96 — équipe : « Retirer » éteint avec la raison sur la photo d’un PV signé, la photo libre garde le sien', async () => {
    const [figee, libre] = await afficherFigee(EQUIPE)
    expect(figee).toBeDisabled()
    expect(figee).toHaveAccessibleDescription(RAISON)
    expect(screen.getByText(RAISON)).toBeVisible()
    expect(libre).toBeEnabled()
    await userEvent.click(figee)
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('D-CHL5-96 — Directeur : le geste part ; « Annuler » du passe-outre ne dit rien', async () => {
    recordsApiMock.deleteAttachment.mockRejectedValueOnce({ response: { status: 409, data: { detail: RAISON, passe_outre: 'directeur' } } })
    const [figee] = await afficherFigee(DIRECTEUR)
    expect(screen.queryByText(RAISON)).toBeNull()
    await userEvent.click(figee)
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Retirer' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(recordsApiMock.deleteAttachment).toHaveBeenCalledWith(7)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('D-CHL5-96 — PV signé entre-temps : le refus du serveur est dit', async () => {
    recordsApiMock.deleteAttachment.mockRejectedValueOnce({ response: { status: 409, data: { detail: RAISON } } })
    const [bouton] = await afficherFigee(EQUIPE, { photo_figee: null })
    await userEvent.click(bouton)
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Retirer' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(RAISON)
  })

  it('RF2-3 — le compteur ne compte que les images : un PDF ou un son n’est pas une photo', async () => {
    recordsApiMock.getAttachments.mockResolvedValueOnce({
      data: [
        { id: 1, filename: 'toit.jpg', mime: 'image/jpeg', phase: 'avant', url: '/a/1' },
        { id: 2, filename: 'plan.pdf', mime: 'application/pdf', phase: 'avant', url: '/a/2' },
        { id: 3, filename: 'memo.webm', mime: 'audio/webm', phase: 'pendant', url: '/a/3' },
      ],
    })
    renderPage()
    await screen.findByAltText('toit.jpg')
    expect(screen.getByText(/phases? couvertes?/)).toHaveTextContent(/^1 photo · 2\/3 phases couvertes$/)
  })

  it('ACHT1982 — les photos d’intervention sans phase se voient et se comptent, comme la pastille « Photos »', async () => {
    installationsApiMock.getInterventions.mockResolvedValueOnce({
      data: [{ id: 9, type_intervention_display: 'Pose', date_realisee: '2026-07-12' }],
    })
    installationsApiMock.getPhotos.mockResolvedValueOnce({ data: {
      groupes: { avant: [], pendant: [], apres: [] },
      autres: [{ cle: 'retire', libelle: 'retire', phase: '', photos: [
        { id: 101, filename: 'ancien-creneau.jpg', mime: 'image/jpeg', url: '/a/101' }] }],
      sans_creneau: [
        { id: 102, filename: 'libre-1.jpg', mime: 'image/jpeg', url: '/a/102' },
        { id: 103, filename: 'libre-2.jpg', mime: 'image/jpeg', url: '/a/103' },
        { id: 104, filename: 'memo.webm', mime: 'audio/webm', url: '/a/104' }],
    } })
    renderPage()
    for (const nom of ['ancien-creneau.jpg', 'libre-1.jpg', 'libre-2.jpg']) {
      expect(await screen.findByAltText(nom)).toBeInTheDocument()
    }
    expect(screen.queryByTitle('memo.webm')).toBeNull()
    expect(screen.getByText('Autres photos des interventions (3)')).toBeInTheDocument()
    expect(screen.getByText(/phases? couvertes?/)).toHaveTextContent(
      /^3 photos, dont 3 des interventions · 0\/3 phase couverte$/)
    // En lecture : rien à y déposer, rien à y supprimer, aucune obligation de plus.
    expect(screen.getAllByRole('button', { name: 'Ajouter' })).toHaveLength(3)
    expect(screen.queryByRole('button', { name: 'Retirer' })).toBeNull()
    expect(screen.getAllByText('À compléter')).toHaveLength(3)
  })

  it('DT-30 — au téléphone, chaque phase propose « Photo » et « Fichier » ; la photo part dans sa phase', async () => {
    const ancien = window.matchMedia
    window.matchMedia = (q) => ({ matches: q.includes('max-width: 767px'), media: q, addEventListener() {}, removeEventListener() {} })
    renderPage()
    expect(await screen.findByRole('button', { name: 'Photo, Avant' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fichier, Pendant' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ajouter' })).toBeNull()
    await userEvent.upload(screen.getByLabelText('Prendre une photo, Après'), new File(['x'], 'fin.pdf', { type: 'image/webp' }))
    await waitFor(() => expect(recordsApiMock.uploadAttachment).toHaveBeenCalledWith(
      'installations.installation', expect.anything(), expect.any(File), 'apres', expect.anything()))
    window.matchMedia = ancien
  })

  it('DT-27 — toucher une photo l’ouvre en grand ; Échap et la croix ne ferment que la photo', async () => {
    recordsApiMock.getAttachments.mockResolvedValueOnce({ data: [
      { id: 1, filename: 'un.jpg', mime: 'image/jpeg', phase: 'avant', url: '/a/1' },
      { id: 2, filename: 'deux.jpg', mime: 'image/jpeg', phase: 'avant', url: '/a/2' },
    ] })
    const surEchap = vi.fn()
    const ecouteur = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) surEchap() }
    window.addEventListener('keydown', ecouteur)
    const { container } = renderPage()
    await userEvent.click((await screen.findByAltText('un.jpg')).closest('button'))
    const fenetre = await screen.findByRole('dialog', { name: /un\.jpg/ })
    expect(container).not.toContainElement(fenetre)
    expect(within(fenetre).getByRole('img', { name: 'un.jpg' })).toHaveAttribute('src', '/a/1')
    await userEvent.keyboard('{ArrowRight}')
    expect(await screen.findByRole('dialog', { name: /deux\.jpg/ })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    window.removeEventListener('keydown', ecouteur)
    expect(surEchap).not.toHaveBeenCalled()
    await userEvent.click(screen.getByAltText('deux.jpg').closest('button'))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('DT-28, DT-29 — date et auteur sous la photo ; le technicien ne retire que la sienne', async () => {
    recordsApiMock.getAttachments.mockResolvedValueOnce({ data: [
      { id: 1, filename: 'mienne.jpg', mime: 'image/jpeg', phase: 'avant', url: '/a/1', uploaded_by_nom: 'hamza', created_at: '2026-12-30T10:00:00Z', peut_retirer: true },
      { id: 2, filename: 'autre.jpg', mime: 'image/jpeg', phase: 'avant', url: '/a/2', uploaded_by_nom: 'salma', created_at: '2026-12-31T10:00:00Z', peut_retirer: false },
    ] })
    renderPage('normal')
    expect(await screen.findByText('30/12/2026 · hamza')).toBeInTheDocument()
    expect(screen.getByText('31/12/2026 · salma')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retirer' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Retirer' }))
    await waitFor(() => expect(recordsApiMock.deleteAttachment).toHaveBeenCalledWith(1))
  })

  it('DT-28 — une phase documentée par une intervention n’est plus « À compléter », et le compteur le dit aussi', async () => {
    // Le chantier a lui-même documenté "pendant" et "après", mais RIEN en
    // "avant" — seule une intervention liée en fournit une.
    recordsApiMock.getAttachments.mockResolvedValueOnce({
      data: [
        { id: 2, filename: 'chantier-pendant.jpg', mime: 'image/jpeg', phase: 'pendant', url: '/a/2' },
        { id: 3, filename: 'chantier-apres.jpg', mime: 'image/jpeg', phase: 'apres', url: '/a/3' },
      ],
    })
    installationsApiMock.getInterventions.mockResolvedValueOnce({
      data: [{ id: 9, type_intervention_display: 'Pose', date_realisee: '2026-07-12' }],
    })
    installationsApiMock.getPhotos.mockResolvedValueOnce({
      data: {
        groupes: {
          avant: [{
            cle: 'avant-general', libelle: 'Avant', phase: 'avant', obligatoire: false,
            photos: [{ id: 100, filename: 'interv-avant.jpg', mime: 'image/jpeg', url: '/a/100' }],
          }],
          pendant: [], apres: [],
        },
      },
    })

    renderPage()

    await screen.findByAltText('interv-avant.jpg')
    expect(screen.queryByText('À compléter')).toBeNull()
    expect(screen.getByText(/phases? couvertes?/)).toHaveTextContent(/3\/3 phases couvertes$/)
  })
})

describe('ChantierPhotos — vue Comparer (APX27)', () => {
  it('bascule sur "Comparer" et rend une paire avant/après avec un curseur natif (aucune paire = message)', async () => {
    const user = userEvent.setup()
    recordsApiMock.getAttachments.mockResolvedValueOnce({
      data: [
        { id: 1, filename: 'avant.jpg', mime: 'image/jpeg', phase: 'avant', url: '/a/1' },
      ],
    })
    installationsApiMock.getInterventions.mockResolvedValueOnce({
      data: [{ id: 9, type_intervention_display: 'Pose', date_realisee: '2026-07-12' }],
    })
    installationsApiMock.getPhotos.mockResolvedValueOnce({
      data: {
        groupes: {
          avant: [],
          pendant: [],
          apres: [{
            cle: 'apres-general', libelle: 'Après', phase: 'apres', obligatoire: false,
            photos: [{ id: 200, filename: 'apres.jpg', mime: 'image/jpeg', url: '/a/200' }],
          }],
        },
      },
    })

    renderPage()
    await screen.findByAltText('avant.jpg')

    await user.click(screen.getByRole('radio', { name: 'Comparer' }))

    const slider = await screen.findByRole('slider')
    // `input[type=range]` expose sa valeur en CHAÎNE (seul `type=number` est
    // converti en nombre par jest-dom) — le curseur démarre au milieu.
    expect(slider).toHaveValue('50')
    // Les deux photos sont rendues empilées (avant recadrée par clip-path).
    expect(screen.getByAltText('Avant — avant.jpg')).toBeInTheDocument()
    expect(screen.getByAltText('Après — apres.jpg')).toBeInTheDocument()
  })

  it('sans paire complète (seulement des "avant"), affiche le message au lieu d’inventer une paire', async () => {
    const user = userEvent.setup()
    recordsApiMock.getAttachments.mockResolvedValueOnce({
      data: [
        { id: 1, filename: 'avant.jpg', mime: 'image/jpeg', phase: 'avant', url: '/a/1' },
      ],
    })

    renderPage()
    await screen.findByAltText('avant.jpg')

    await user.click(screen.getByRole('radio', { name: 'Comparer' }))

    expect(await screen.findByText(/Ajoutez au moins une photo/)).toBeInTheDocument()
    expect(screen.queryByRole('slider')).not.toBeInTheDocument()
  })
})

describe('ChantierPhotos — droit de déposer servi par le serveur', () => {
  const afficher = async (installation) => {
    recordsApiMock.getAttachments.mockResolvedValueOnce({
      data: [{ id: 1, filename: 'avant.jpg', mime: 'image/jpeg', phase: 'avant', url: '/a/1' }],
    })
    const { container } = renderPage('admin', installation)
    await screen.findByAltText('avant.jpg')
    return container
  }

  it('droit fermé : ni ajout, ni champ de fichier, ni changement de phase ; la photo reste lisible', async () => {
    const container = await afficher({ id: 42, ecritures: { joindre: false } })
    expect(screen.queryByRole('button', { name: 'Ajouter' })).toBeNull()
    expect(container.querySelector('input[type="file"]')).toBeNull()
    expect(screen.queryByLabelText('Déplacer vers une autre phase')).toBeNull()
    expect(screen.getByAltText('avant.jpg')).toBeInTheDocument()
  })

  it.each([
    ['ouvert', { id: 42, ecritures: { joindre: true } }],
    ['non servi', { id: 42 }],
  ])('droit %s : ajout et changement de phase présents', async (_cas, installation) => {
    await afficher(installation)
    expect(screen.getAllByRole('button', { name: 'Ajouter' })).toHaveLength(3)
    expect(screen.getByLabelText('Déplacer vers une autre phase')).toBeInTheDocument()
  })
})
