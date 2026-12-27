import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import CONTRAT from '../../../../backend/django_core/apps/installations/contract_samples/intervention_serials_attendus.json'
import MOI from '../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import REGISTRE from '../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_registre.json'

/* Revue chantier 26/10/2026 — écran « N° série » : jauge par produit depuis
   `serials-attendus` (PAYLOAD = l'exemple du contrat, jamais inventé), choix
   du composant dans une liste fermée (produit envoyé), scanner code-barres
   qui remplit le numéro (source « scan »), repli quand le navigateur ne sait
   pas scanner. */

const outbox = vi.hoisted(() => ({
  enqueue: vi.fn(() => Promise.resolve('op-1')),
  queuePhoto: vi.fn(() => Promise.resolve('photo-1')),
  FIELD_OPS: { SERIAL: 'intervention.serial' },
  withOfflineFallback: async (onlineCall) => {
    const data = await onlineCall('cle-1')
    return { queued: false, data }
  },
}))
vi.mock('./offline/fieldOutbox', () => (
  import('./InterventionCapturePanels.testkit.js').then((m) => m.fieldOutboxMock(outbox))
))

const api = vi.hoisted(() => ({
  getSerials: vi.fn(),
  getSerialsAttendus: vi.fn(),
  ajouterSerial: vi.fn(),
  supprimerSerial: vi.fn(),
}))
vi.mock('../../api/installationsApi', () => ({ default: api }))

vi.mock('../../pages/preferences/prefs', () => (
  import('./InterventionCapturePanels.testkit.js').then((m) => m.prefsMock())
))

const scanner = vi.hoisted(() => ({ supported: true, onDetected: null }))
vi.mock('../pwa/useBarcodeScanner', () => ({
  barcodeScanSupported: () => scanner.supported,
  default: ({ onDetected }) => {
    scanner.onDetected = onDetected
    return {
      supported: true, active: true, error: null,
      videoRef: { current: null }, start: () => {}, stop: () => {},
    }
  },
}))

const priseEnMain = vi.hoisted(() => ({
  lirePriseEnMain: vi.fn(() => Promise.resolve(null)), remettrePlusTard: vi.fn(() => Promise.resolve()),
}))
vi.mock('../onboarding/priseEnMain/priseEnMainApi', () => priseEnMain)

const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('../../ui', (importOriginal) => (
  import('./InterventionCapturePanels.testkit.js').then((m) => m.uiMock(importOriginal, toasts))
))

import { SerialsPanel } from './InterventionCapturePanels'
import { readCache } from '../offlinesync/readCache'

beforeEach(() => readCache.vider())

const INTERVENTION = { id: 12 }

beforeEach(() => {
  scanner.supported = true
  scanner.onDetected = null
  api.getSerials.mockResolvedValue({ data: [] })
  api.getSerialsAttendus.mockResolvedValue({ data: CONTRAT.exemple })
  api.ajouterSerial.mockResolvedValue({ data: { id: 1 } })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('SerialsPanel — séries attendues (revue chantier 26/10/2026)', () => {
  it('affiche la progression globale et par produit', async () => {
    render(<SerialsPanel intervention={INTERVENTION} />)
    const bloc = await screen.findByTestId('serials-progression')
    expect(bloc.textContent).toContain('N° de série : 3/11 relevés')
    expect(bloc.textContent).toContain('Panneau Canadian Solar 710W 2/10')
    expect(bloc.textContent).toContain('Onduleur Huawei 10 kW triphasé 1/1')
  })

  it('le relevé part du produit choisi dans la liste fermée', async () => {
    const user = userEvent.setup()
    render(<SerialsPanel intervention={INTERVENTION} />)
    const liste = await screen.findByRole('combobox', { name: 'Composant' })
    // Un seul produit encore incomplet (les panneaux) : défaut automatique.
    expect(liste.value).toBe('34')
    await user.type(screen.getByLabelText('N° de série'), 'CS710-0003')
    await user.click(screen.getByRole('button', { name: /Ajouter le relevé/ }))
    await waitFor(() => expect(api.ajouterSerial).toHaveBeenCalled())
    const [, corps] = api.ajouterSerial.mock.calls[0]
    expect(corps).toMatchObject({
      produit: 34, designation: 'Panneau Canadian Solar 710W',
      numero_serie: 'CS710-0003', capture_source: 'saisie',
      caracteristiques: { fabricant: 'Canadian Solar' },
    })
  })

  it('plusieurs produits incomplets : aucun défaut, ajout refusé sans choix', async () => {
    const user = userEvent.setup()
    const deux = JSON.parse(JSON.stringify(CONTRAT.exemple))
    deux.produits.forEach((p) => { p.releve = 0; p.manquant = p.attendu })
    api.getSerialsAttendus.mockResolvedValue({ data: deux })
    render(<SerialsPanel intervention={INTERVENTION} />)
    const liste = await screen.findByRole('combobox', { name: 'Composant' })
    expect(liste.value).toBe('')
    expect(screen.getByRole('option', { name: 'Choisir le composant…' })).toBeTruthy()
    await user.type(screen.getByLabelText('N° de série'), 'INV-0001')
    await user.click(screen.getByRole('button', { name: /Ajouter le relevé/ }))
    expect((await screen.findByRole('alert')).textContent).toBe('Choisissez le composant')
    expect(api.ajouterSerial).not.toHaveBeenCalled()
    await user.selectOptions(liste, String(deux.produits[1].produit_id))
    await user.click(screen.getByRole('button', { name: /Ajouter le relevé/ }))
    await waitFor(() => expect(api.ajouterSerial).toHaveBeenCalled())
    expect(api.ajouterSerial.mock.calls[0][1].produit).toBe(deux.produits[1].produit_id)
  })

  it('« Autre composant » rouvre la désignation libre', async () => {
    const user = userEvent.setup()
    render(<SerialsPanel intervention={INTERVENTION} />)
    const liste = await screen.findByRole('combobox', { name: 'Composant' })
    await user.selectOptions(liste, 'Autre composant')
    await user.type(
      screen.getByPlaceholderText('Composant (onduleur, panneau…)'), 'Smart meter')
    await user.click(screen.getByRole('button', { name: /Ajouter le relevé/ }))
    await waitFor(() => expect(api.ajouterSerial).toHaveBeenCalled())
    const [, corps] = api.ajouterSerial.mock.calls[0]
    expect(corps.produit).toBeUndefined()
    expect(corps.designation).toBe('Smart meter')
  })

  it('porte l’ancre du scan', async () => {
    render(<SerialsPanel intervention={INTERVENTION} />)
    const scanner = await screen.findByRole('button', { name: /Scanner/ })
    expect(scanner.getAttribute('data-aide')).toBe('geste-scanner-series')
  })

  it('le scan remplit le numéro et marque la source « scan »', async () => {
    const user = userEvent.setup()
    render(<SerialsPanel intervention={INTERVENTION} />)
    await screen.findByRole('combobox', { name: 'Composant' })
    await user.click(screen.getByRole('button', { name: /Scanner/ }))
    await waitFor(() => expect(scanner.onDetected).toBeTypeOf('function'))
    act(() => { scanner.onDetected('CS710-0042') })
    expect(screen.getByLabelText('N° de série').value).toBe('CS710-0042')
    await user.click(screen.getByRole('button', { name: /Ajouter le relevé/ }))
    await waitFor(() => expect(api.ajouterSerial).toHaveBeenCalled())
    expect(api.ajouterSerial.mock.calls[0][1]).toMatchObject({
      numero_serie: 'CS710-0042', capture_source: 'scan' })
  })

  it('navigateur sans scanner : message de repli, saisie manuelle', async () => {
    scanner.supported = false
    const user = userEvent.setup()
    render(<SerialsPanel intervention={INTERVENTION} />)
    await screen.findByRole('combobox', { name: 'Composant' })
    await user.click(screen.getByRole('button', { name: /Scanner/ }))
    expect(screen.getByRole('status').textContent).toBe(
      'Scanner non disponible sur ce navigateur — saisissez le numéro')
  })

  it('doublon refusé par le serveur : message sous le champ', async () => {
    const user = userEvent.setup()
    api.ajouterSerial.mockRejectedValue({
      response: { status: 400, data: { numero_serie: 'N° de série déjà relevé.' } },
    })
    render(<SerialsPanel intervention={INTERVENTION} />)
    await screen.findByRole('combobox', { name: 'Composant' })
    await user.type(screen.getByLabelText('N° de série'), 'CS710-0001')
    await user.click(screen.getByRole('button', { name: /Ajouter le relevé/ }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'N° de série déjà relevé.')
    expect(toasts.error).not.toHaveBeenCalled() // dit une fois, sous le champ
  })

  it.each([
    ['phrase du serveur', { produit: 'Produit inconnu.' }, 'Produit inconnu.'],
    ['phrases rangées', { caracteristiques: { p_max: ['La puissance doit être un nombre.'] } }, 'La puissance doit être un nombre.'],
    ['phrase toute faite, sans sens hors d’un formulaire', { capture_source: ['Ce champ est obligatoire.'] }, 'Enregistrement impossible.'],
  ])('relevé refusé, %s : jamais le nom technique du champ', async (_cas, data, dit) => {
    const user = userEvent.setup()
    api.ajouterSerial.mockRejectedValue({ response: { status: 400, data } })
    render(<SerialsPanel intervention={INTERVENTION} />)
    await screen.findByRole('combobox', { name: 'Composant' })
    await user.type(screen.getByLabelText('N° de série'), 'CS710-0001')
    await user.click(screen.getByRole('button', { name: /Ajouter le relevé/ }))
    await waitFor(() => expect(toasts.error).toHaveBeenCalledTimes(1))
    expect(toasts.error.mock.calls[0][0]).toBe(dit)
  })

  it('intervention terminée : 409 affiché, motif saisi, renvoi avec motif (ACHT117)', async () => {
    const user = userEvent.setup()
    api.getSerials.mockResolvedValue({ data: [{ id: 5, numero_serie: 'SN-1', designation: 'Onduleur' }] })
    api.supprimerSerial
      .mockRejectedValueOnce({ response: { status: 409, data: {
        detail: 'Intervention terminée : indiquez le motif de la suppression.' } } })
      .mockResolvedValueOnce({ data: null })
    render(<SerialsPanel intervention={INTERVENTION} />)
    await user.click(await screen.findByTitle('Supprimer'))
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    expect(await screen.findByText(
      'Intervention terminée : indiquez le motif de la suppression.')).toBeInTheDocument()
    expect(api.supprimerSerial.mock.calls[0]).toEqual([12, 5, ''])
    await user.type(screen.getByLabelText('Motif de la suppression'), 'Doublon')
    await user.click(screen.getByRole('button', { name: 'Confirmer la suppression' }))
    await waitFor(() => expect(api.supprimerSerial).toHaveBeenCalledTimes(2))
    expect(api.supprimerSerial.mock.calls[1]).toEqual([12, 5, 'Doublon'])
  })

  it('intervention en cours : la ligne demande d’abord, puis suppression sans champ motif (ACHT117)', async () => {
    const user = userEvent.setup()
    api.getSerials.mockResolvedValue({ data: [{ id: 5, numero_serie: 'SN-1', designation: 'Onduleur' }] })
    api.supprimerSerial.mockResolvedValue({ data: null })
    render(<SerialsPanel intervention={INTERVENTION} />)
    await user.click(await screen.findByTitle('Supprimer'))
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(api.supprimerSerial).toHaveBeenCalledTimes(1))
    expect(screen.queryByLabelText('Motif de la suppression')).not.toBeInTheDocument()
  })
})

// AERR78 — une lecture rejetée n'est pas « aucun » : avis + « Réessayer ».
describe('SerialsPanel — aide du scan (PEM37)', () => {
  const avec = (etat) => ({
    ...MOI.exemple, plus_tard_le: null,
    paliers: [{ cle: 'cette_semaine', titre: 'Cette semaine', faits: 0, total: 1,
      gestes: [{ ...REGISTRE.exemple.gestes.find((g) => g.cle === 'scanner_series'), etat }] }],
  })

  it('l’aide est au-dessus du scan et se replie', async () => {
    const user = userEvent.setup()
    priseEnMain.lirePriseEnMain.mockResolvedValue(avec('a_faire'))
    render(<SerialsPanel intervention={INTERVENTION} />)
    const aide = await screen.findByRole('complementary', { name: 'Aide pour scanner' })
    const scan = screen.getByRole('button', { name: /^Scanner/ })
    expect(aide.compareDocumentPosition(scan) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Z32 — la phrase nomme d'abord le bouton que l'on voit, au pied de l'écran.
    expect(aide).toHaveTextContent('Touchez « Scanner »')
    // B14 — en HAUT de la liste (maquette TelGeste), jamais entre deux champs du relevé.
    const composant = screen.getByRole('combobox', { name: 'Composant' })
    expect(aide.compareDocumentPosition(composant) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const compte = screen.queryByTestId('serials-progression')
    if (compte) expect(aide.compareDocumentPosition(compte) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(aide.textContent).toContain('Sans réseau, c’est gardé sur le téléphone.')
    await user.type(screen.getByLabelText('N° de série'), 'CS710-0003')
    await user.click(screen.getByRole('button', { name: /Ajouter le relevé/ }))
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Aide pour scanner' })).toBeNull())
  })

  it('fonction éteinte pour la société : aucune lecture, aucune aide', async () => {
    priseEnMain.lirePriseEnMain.mockResolvedValue(avec('a_faire'))
    const auth = { user: { id: 7 }, modulesDesactives: ['prise_en_main'] }
    render(<Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
      <SerialsPanel intervention={INTERVENTION} /></Provider>)
    await screen.findByRole('combobox', { name: 'Composant' })
    await act(async () => {})
    expect(priseEnMain.lirePriseEnMain).not.toHaveBeenCalled()
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('un geste déjà fait ne montre rien', async () => {
    priseEnMain.lirePriseEnMain.mockResolvedValue(avec('fait'))
    render(<SerialsPanel intervention={INTERVENTION} />)
    await screen.findByRole('combobox', { name: 'Composant' })
    await act(async () => {})
    expect(screen.queryByText(/Aide pour scanner/)).toBeNull()
    expect(screen.queryByRole('complementary')).toBeNull()
  })
})

describe('SerialsPanel — AERR78 lecture rejetée', () => {
  it('lecture des séries rejetée : avis + Réessayer, jamais l’état vide', async () => {
    api.getSerials.mockRejectedValueOnce(new Error('réseau'))
    render(<SerialsPanel intervention={INTERVENTION} />)
    expect(await screen.findByText('Numéros de série non chargés.')).toBeInTheDocument()
    expect(screen.queryByText('Aucun relevé.')).not.toBeInTheDocument()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(api.getSerials).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByText('Numéros de série non chargés.')).not.toBeInTheDocument())
  })
})

describe('SerialsPanel — photo de la plaque en français (lot 2, fid-tel)', () => {
  it('un bouton « Choisir une photo », jamais le champ de fichier natif ; le nom choisi s’affiche', async () => {
    const user = userEvent.setup()
    const { container } = render(<SerialsPanel intervention={INTERVENTION} />)
    await screen.findByRole('combobox', { name: 'Composant' })
    const champ = container.querySelector('input[type="file"]')
    expect(champ).toHaveClass('sr-only')
    expect(screen.getByTestId('serie-plaque-nom')).toHaveTextContent('Aucune photo choisie')
    const bouton = screen.getByRole('button', { name: 'Choisir une photo' })
    expect(bouton).toBeInTheDocument()
    await user.upload(champ, new File(['x'], 'plaque.jpg', { type: 'image/jpeg' }))
    expect(screen.getByTestId('serie-plaque-nom')).toHaveTextContent('plaque.jpg')
  })
})

describe('SerialsPanel — gestes selon le droit servi', () => {
  const RELEVE = { id: 5, numero_serie: 'SN-1', designation: 'Onduleur', plaque_url: '/p.jpg' }
  const monter = async (intervention, releves) => {
    api.getSerials.mockResolvedValue({ data: releves })
    render(<SerialsPanel intervention={intervention} />)
    await screen.findByText(releves[0].numero_serie)
  }

  it('corbeille : absente du seul relevé servi non supprimable, qui reste lisible', async () => {
    await monter(INTERVENTION, [{ ...RELEVE, peut_supprimer: false },
      { ...RELEVE, id: 6, numero_serie: 'SN-2', peut_supprimer: true }, { ...RELEVE, id: 7, numero_serie: 'SN-3' }])
    expect(screen.queryByRole('button', { name: 'Supprimer le numéro SN-1' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Supprimer le numéro SN-2' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Supprimer le numéro SN-3' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'plaque' })).toHaveLength(3)
  })

  it('ajout refusé : ni bouton, ni champ, ni scanner, ni photo ; relevés et jauge restent', async () => {
    await monter({ id: 12, ecritures: { ajouter_serial: false } }, [RELEVE])
    for (const nom of [/Ajouter le relevé/, /Scanner/, 'Choisir une photo']) {
      expect(screen.queryByRole('button', { name: nom })).toBeNull()
    }
    expect(screen.queryByLabelText('N° de série')).toBeNull()
    expect(screen.queryByRole('combobox', { name: 'Composant' })).toBeNull()
    expect(document.querySelector('input')).toBeNull()
    expect(screen.queryByText(/Choisissez le composant/)).toBeNull()
    expect(screen.getByTestId('serials-progression')).toHaveTextContent('3/11 relevés')
  })

  it.each([[{ ajouter_serial: true }], [{}], [undefined]])('ajout avec %o : comme avant', async (ecritures) => {
    await monter({ id: 12, ecritures }, [RELEVE])
    expect(screen.getByRole('button', { name: /Ajouter le relevé/ })).toBeInTheDocument()
    expect(screen.getByLabelText('N° de série')).toBeInTheDocument()
  })

  it('ajout refusé et lecture en panne : rien n’invite à saisir', async () => {
    api.getSerials.mockRejectedValue(new Error('réseau'))
    render(<SerialsPanel intervention={{ id: 12, ecritures: { ajouter_serial: false } }} />)
    expect(await screen.findByText('Numéros de série non chargés.')).toBeInTheDocument()
    expect(screen.queryByText(/Vous pouvez saisir/)).toBeNull()
  })
})
