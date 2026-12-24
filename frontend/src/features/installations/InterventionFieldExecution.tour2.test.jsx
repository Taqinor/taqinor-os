import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// Tour 2 — « Sur le toit » sans réseau, avec la VRAIE file et la VRAIE copie (en mémoire sous jsdom).
const api = vi.hoisted(() => Object.fromEntries([
  'getMaTournee', 'getMonConsentementGps', 'getPhotos', 'getSafety', 'getChecklist', 'ajouterPhoto', 'ajouterPhotoMuet',
  'getSerials', 'getSerialsAttendus', 'getMemos', 'getInstallation',
].map((nom) => [nom, vi.fn()])))
vi.mock('../../api/installationsApi', () => ({ default: api }))
vi.mock('../../lib/monitoring', async () => (await import('../../test/mocksMaJournee')).monitoringMuet())
vi.mock('../../pages/preferences/prefs', async (vrai) => (await import('../../test/mocksMaJournee')).sansCompression(vrai))

import { PhotosPanel, SurLeToit, SurLeToitPage } from './InterventionFieldExecution'
import { binaryOutbox, fieldOutbox } from './offline/fieldOutbox'
import { readCache } from '../offlinesync/readCache'
import { noterJourneeTerminee } from './terrain/etatJournee'
import { todayLocalIso } from '../../lib/dateLocale'
import { exempleContrat } from '../../test/fixtures/contractSamples'

const ARRET = {
  ...exempleContrat('installations', 'ma_tournee_journee').stops[0],
  id: 77, installation: 40, client_nom: 'Ferme Essai', statut: 'en_cours',
  arrivee_site_le: new Date().toISOString(), retour_depot_le: null,
  photos_demandees: { faits: 0, total: 1 },
}
const PHOTOS = (photos = []) => ({ data: { autres: [], obligatoires_manquants: [], groupes: {
  pendant: [{ cle: 'rails', libelle: 'Rails', obligatoire: true, photos }] } } })
const PRISE = { id: 5, url: 'http://x/p.jpg', created_at: '2026-12-20T03:41:00Z' }
const panne = () => Promise.reject(new Error('Network Error'))
const reseau = vi.spyOn(window.navigator, 'onLine', 'get')

function serveur() {
  reseau.mockReturnValue(true)
  api.getMaTournee.mockResolvedValue({ data: { stops: [ARRET] } })
  api.getMonConsentementGps.mockResolvedValue({ data: null })
  api.getPhotos.mockResolvedValue(PHOTOS())
  api.getSafety.mockResolvedValue({ data: { signe: true, items: [
    'Harnais (EPI)', 'Ligne de vie (ancrages)', 'Balisage de la zone', 'Consignation électrique du tableau',
  ].map((libelle, i) => ({ cle: String(i), libelle, coche: true })) } })
  api.getChecklist.mockResolvedValue({ data: { items: [{ cle: 'a', libelle: 'Rails posés', fait: false }] } })
  api.ajouterPhoto.mockResolvedValue({ data: {} })
  api.ajouterPhotoMuet.mockResolvedValue({ data: {} })
  for (const nom of ['getSerials', 'getSerialsAttendus', 'getMemos']) api[nom].mockResolvedValue({ data: [] })
  api.getInstallation.mockResolvedValue({ data: {} })
}
function coupure() {
  reseau.mockReturnValue(false)
  Object.values(api).forEach((f) => f.mockImplementation(panne))
}
const page = () => render(
  <MemoryRouter initialEntries={['/ma-journee/sur-le-toit/77']}>
    <Routes><Route path="/ma-journee/sur-le-toit/:id" element={<SurLeToitPage />} /></Routes>
  </MemoryRouter>)
const toit = (stop) => render(<MemoryRouter><SurLeToit intervention={stop} /></MemoryRouter>)
const photo = () => new File(['jpg'], 'p.jpg', { type: 'image/jpeg' })
const onglet = () => render(<MemoryRouter><PhotosPanel intervention={ARRET} /></MemoryRouter>)

beforeEach(serveur)
afterEach(async () => {
  cleanup()
  localStorage.clear()
  await Promise.all([fieldOutbox.clear(), binaryOutbox.clear(), readCache.vider()])
  vi.clearAllMocks()
})

describe('Sur le toit — sans réseau (tour 2)', () => {
  it('prise hors réseau : l’écran reste, puis la photo part seule au retour du réseau', async () => {
    const { container } = page()
    await userEvent.click(await screen.findByRole('button', { name: /^Rails/ }))
    coupure()
    await userEvent.upload(container.querySelector('footer input[type=file]'), photo())
    const tuile = () => container.querySelector('.ch-toit__tuile')
    await waitFor(() => expect(tuile()).toHaveAttribute('data-attente'))
    expect(screen.queryByText(/pas dans votre journée/)).not.toBeInTheDocument()
    expect(screen.queryByText('Tout est envoyé')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Check-list/ })).toBeInTheDocument()
    expect(screen.getByText('Rails posés')).toBeInTheDocument()
    const ecran = container.querySelector('.ch-toit')
    api.ajouterPhotoMuet.mockClear()

    serveur()
    api.getPhotos.mockResolvedValue(PHOTOS([PRISE]))
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await screen.findByRole('button', { name: 'Voir la photo Rails' })
    expect(await screen.findByText('Tout est envoyé')).toBeInTheDocument()
    expect(screen.queryByText(/à envoyer/)).not.toBeInTheDocument()
    expect(api.ajouterPhotoMuet).toHaveBeenCalledTimes(1)
    // La position et l'heure de la PRISE partent avec la photo gardée.
    expect(api.ajouterPhotoMuet.mock.calls[0][4]).toHaveProperty('client_ts')
    expect(container.querySelector('.ch-toit')).toBe(ecran)
    expect(api.getMaTournee).toHaveBeenLastCalledWith(todayLocalIso(), { suppressErrorToast: true })
  })

  it('ouverture hors réseau : la copie de la journée est montrée', async () => {
    await readCache.put('tournee', todayLocalIso(), [ARRET])
    coupure()
    page()
    expect(await screen.findByText('Ferme Essai')).toBeInTheDocument()
    expect(screen.queryByText(/pas dans votre journée/)).not.toBeInTheDocument()
  })

  it('ouverture hors réseau sans copie : la raison et « Réessayer », jamais « pas dans votre journée »', async () => {
    coupure()
    page()
    expect(await screen.findByText(/Journée non chargée : pas de réseau/)).toBeInTheDocument()
    expect(screen.queryByText(/pas dans votre journée/)).not.toBeInTheDocument()
    serveur()
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Ferme Essai')).toBeInTheDocument()
  })

  it('le serveur répond sans cet arrêt : « pas dans votre journée »', async () => {
    api.getMaTournee.mockResolvedValue({ data: { stops: [] } })
    page()
    expect(await screen.findByText(/n'est pas dans votre journée/)).toBeInTheDocument()
  })

  it('onglet Photos : les emplacements de la copie, avec son heure, et la prise', async () => {
    const enLigne = onglet()
    await screen.findByText('Rails')
    enLigne.unmount()
    coupure()
    onglet()
    expect(await screen.findByText(/Copie gardée sur ce téléphone à \d{2}:\d{2}/)).toBeInTheDocument()
    expect(screen.getByText('Rails')).toBeInTheDocument()
    expect(screen.queryByText(/Photos indisponibles/)).not.toBeInTheDocument()
  })

  it('onglet Photos sans copie : la raison, « Réessayer » et une prise sans emplacement', async () => {
    coupure()
    const { container } = onglet()
    expect(await screen.findByText(/Photos non chargées : pas de réseau/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Prendre une photo sans emplacement' }))
    fireEvent.change(container.querySelector('input[type=file]'), { target: { files: [photo()] } })
    expect(await screen.findByText('1 à envoyer')).toBeInTheDocument()
  })
})

describe('Sur le toit — ce qui se lit (tour 2)', () => {
  it('journée terminée notée sur le téléphone', async () => {
    noterJourneeTerminee(ARRET)
    toit(ARRET)
    expect((await screen.findAllByText(/Journée terminée/)).length).toBeGreaterThan(0)
  })

  it('Sécurité : des noms courts entiers, puis « et N autres »', async () => {
    toit(ARRET)
    expect(await screen.findByText('Harnais, Ligne de vie et 2 autres')).toBeInTheDocument()
  })

  it('Trajet : l’heure seule pour un fait du jour, et le geste fait se dit fait', async () => {
    const depart = new Date().toISOString()
    toit({ ...ARRET, arrivee_site_le: null, depart_depot_le: depart })
    expect(await screen.findByRole('button', { name: /Changer l’heure du départ dépôt/ })).toBeEnabled()
    expect(screen.getByRole('button', { name: /Check-in \(arrivée\)$/ })).toBeInTheDocument()
    expect(screen.getByText('Départ dépôt', { selector: 'span' }).parentElement.textContent)
      .toMatch(/^Départ dépôt\s*\d{2}:\d{2}$/)
  })

  it('vignette : l’horodatage n’est pas coupé', async () => {
    api.getPhotos.mockResolvedValue(PHOTOS([PRISE]))
    const { container } = onglet()
    await screen.findByText('Rails')
    expect(container.querySelector('[data-horodatage]')).toHaveTextContent(/\d{2}:\d{2}$/)
    expect(container.querySelector('[data-horodatage]')).not.toHaveClass('truncate')
  })

  it('feuille : « suivante » à 12 px, chevron dans la colonne, « En cours » en Hanken', () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'styles', 'chantiers', '68-sur-le-toit.css'), 'utf8')
    expect(css).toMatch(/\[data-etat='suivante'\] > small \{ font-size: 12px/)
    expect(css).toMatch(/\.ch-toit__rang-lien svg \{ display: inline-block/)
    expect(css).toMatch(/font-family: var\(--font-brand\); font-size: 13px; font-weight: 600/)
    expect(css).toMatch(/label\.ch-toit__case:has\(> button\[role='checkbox'\]\) \{ gap: 12px/)
  })
})

describe('Photos — rafale et état du réseau (tour 3)', () => {
  const rafale = async (vue, n = 2) => {
    await userEvent.click(await screen.findByRole('button', { name: 'Rafale' }))
    await userEvent.upload(vue.container.querySelector('input[type=file][multiple]'),
      Array.from({ length: n }, (_, i) => new File([`jpg${i}`], `p${i}.jpg`, { type: 'image/jpeg' })))
    await screen.findByRole('button', { name: `Envoyer ${n} photo${n > 1 ? 's' : ''}` })
  }
  beforeEach(() => { URL.createObjectURL ??= () => 'blob:x' })

  it('T3-J2 — sans réseau, feuille fermée avant « Envoyer » : les photos sont dans la file', async () => {
    const vue = onglet()
    await rafale(vue)
    coupure()
    vue.unmount()
    await waitFor(async () => expect(await binaryOutbox.pending()).toHaveLength(2))
    expect((await binaryOutbox.pending()).map((o) => o.meta.slot)).toEqual(['rails', 'rails'])
    expect(api.ajouterPhoto).not.toHaveBeenCalled()
  })

  it('T3-J2 — avec réseau, feuille fermée avant « Envoyer » : elles partent, une fois chacune', async () => {
    api.ajouterPhoto.mockResolvedValue({ data: {} })
    const vue = onglet()
    await rafale(vue)
    vue.unmount()
    await waitFor(() => expect(api.ajouterPhotoMuet).toHaveBeenCalledTimes(2))
    await waitFor(async () => expect(await binaryOutbox.pending()).toHaveLength(0))
  })

  it('T3-J2 — « Tout effacer » ou « Envoyer » puis fermer : rien n’est refilé', async () => {
    api.ajouterPhoto.mockResolvedValue({ data: {} })
    const vue = onglet()
    await rafale(vue, 1)
    await userEvent.click(screen.getByRole('button', { name: 'Tout effacer' }))
    await rafale(vue, 1)
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer 1 photo' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Envoyer/ })).not.toBeInTheDocument())
    vue.unmount()
    await act(async () => {})
    expect(api.ajouterPhoto).toHaveBeenCalledTimes(1)
    expect(await binaryOutbox.pending()).toHaveLength(0)
  })

  it('T3-J3, J7 — hors ligne : un seul état, et l’accord juste', async () => {
    const vue = onglet()
    await screen.findByRole('button', { name: 'Rafale' })
    coupure()
    act(() => { window.dispatchEvent(new Event('offline')) })
    expect(await screen.findByTestId('offline-sync-indicator')).toHaveTextContent('Hors ligne — rien en attente d’envoi.')
    expect(vue.container).not.toHaveTextContent('Connexion rétablie')
    await rafale(vue, 1)
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer 1 photo' }))
    expect(await screen.findByTestId('offline-photos-pending')).toHaveTextContent(/^1 photo en attente/)
  })
})

describe('Sur le toit — au chargement (rejeu P4 n° 2, P42-09)', () => {
  it('aucun temps « En cours » avant la réponse sur la sécurité, puis le bon', async () => {
    let repondre
    api.getSafety.mockReturnValue(new Promise((ok) => { repondre = ok }))
    const { container } = toit(ARRET)
    expect(await screen.findByText('Chargement de la journée…')).toBeInTheDocument()
    expect(screen.queryByText('En cours')).not.toBeInTheDocument()
    expect(screen.queryByText('Sécurité')).not.toBeInTheDocument()
    await act(async () => { repondre({ data: { signe: true, items: [] } }) })
    expect(await screen.findByText('En cours')).toBeInTheDocument()
    expect(container.querySelector('.ch-toit__courante')).toHaveAttribute('data-etape', 'Pose et photos')
    expect(screen.queryByText('Chargement de la journée…')).not.toBeInTheDocument()
  })
  it('lecture en échec sans copie : l’écran s’ouvre, sans dire la sécurité « En cours »', async () => {
    api.getSafety.mockImplementation(panne)
    const { container } = toit(ARRET)
    await waitFor(() => expect(container.querySelector('.ch-toit__courante')).toHaveAttribute('data-etape', 'Sécurité'))
    expect(screen.queryByText('En cours')).not.toBeInTheDocument()
  })
})
