import savApi from '../../api/savApi'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within, fireEvent } from '@testing-library/react'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'

/* ERR-QAH-CHANTIERS-PREPARATION-MATERIEL-DISAPPEARS — cocher la première
   ligne de matériel dans l'onglet « Préparation » faisait disparaître les 10
   lignes (« Aucun matériel à préparer. »), le corps affichait « 0 % »
   alors que le badge d'onglet disait « 10% », et « Confirmer « Tout est
   chargé » » s'activait à tort.

   Root cause : `withOfflineFallback` (offline/fieldOutbox.js) enveloppe la
   réponse en ligne dans `{ queued: false, data: <réponse axios brute> }` —
   `data` est l'objet AxiosResponse, pas encore désenveloppé. `toggleMateriel`
   faisait `setPrep(r.data)`, posant `prep` = l'objet AxiosResponse (pas de
   `materiel`/`outils`/`completion`), au lieu de `r.data.data` (le corps JSON
   réellement renvoyé par `cocher-materiel`, miroir de `_prep_response` côté
   serveur). Reproduit ici avec le MÊME wrapper réel (pas un mock simplifié)
   que `InterventionCapturePanels.wir210.test.jsx` utilise pour le même
   helper, afin que ce test capture le vrai bug d'enveloppe. */

const outbox = vi.hoisted(() => ({
  FIELD_OPS: { COCHER_MATERIEL: 'intervention.cocher_materiel', COCHER_OUTIL: 'intervention.cocher_outil' },
  enqueue: vi.fn(() => Promise.resolve('op-1')),
  // Reproduit fidèlement le vrai helper offline/fieldOutbox.js : `data` est la
  // réponse AXIOS BRUTE (`{data: ...}`) renvoyée par l'appel en ligne, jamais
  // désenveloppée ici — exactement le piège du bug réel.
  withOfflineFallback: async (onlineCall) => {
    const data = await onlineCall()
    return { queued: false, data }
  },
}))

const file = vi.hoisted(() => ({ etat: null, flush: null, photos: null }))
vi.mock('./offline/fieldOutbox', () => ({
  withOfflineFallback: outbox.withOfflineFallback,
  FIELD_OPS: outbox.FIELD_OPS,
  BINARY_OPS: { PHOTO_INTERVENTION: 'intervention.photo' },
  fieldOutbox: { pending: () => Promise.resolve([]) },
  queuePhoto: vi.fn(),
  OutboxQuotaError: class OutboxQuotaError extends Error {},
  // ACHT1350 — état d'envoi PAR photo : la file binaire existante.
  binaryOutbox: { pending: () => Promise.resolve(file.photos ?? [
    { client_op_id: 'p1', op_type: 'intervention.photo', meta: { intervention: 31, slot: 'etiquettes' } }]) },
}))
vi.mock('./offline/useFieldOutbox', () => ({
  useFieldOutbox: () => ({ pending: 2, pendingPhotos: 1, failed: [], online: true, flushing: false,
    persistentPhotos: true, flush: file.flush, ...file.etat }),
}))

const api = vi.hoisted(() => ({
  getPreparation: vi.fn(),
  cocherMateriel: vi.fn(),
  cocherOutil: vi.fn(),
  confirmerCharge: vi.fn(),
  commanderManques: vi.fn(),
  getPhotos: vi.fn(),
  supprimerPhoto: vi.fn(),
  getSafety: vi.fn(),
  getChecklist: vi.fn(),
  cocherChecklistMuet: vi.fn(),
  getSerials: vi.fn(() => Promise.resolve({ data: [] })),
  getSerialsAttendus: vi.fn(() => Promise.resolve({ data: [] })),
  getMemos: vi.fn(() => Promise.resolve({ data: [] })),
  getInstallation: vi.fn(() => Promise.resolve({ data: {} })),
}))
// « Arrivée » (TrajetPanel) lit le résumé client du SAV : rien à servir ici.
vi.mock('../../api/savApi', () => ({ default: {
  getEquipements: vi.fn(() => Promise.resolve({ data: [] })),
  getTickets: vi.fn(() => Promise.resolve({ data: [] })),
} }))
vi.mock('../../api/installationsApi', () => ({ default: api }))

const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('../../ui', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, toast: { ...actual.toast, success: toasts.success, error: toasts.error } }
})

// `../../ui` re-exports `ErrorBoundary`, qui importe `../lib/monitoring`, qui
// tente un `import("@sentry/react")` dynamique littéral (chunk paresseux,
// no-op sans DSN) — un package absent de ce node_modules partagé (jamais une
// dépendance déclarée, cf. package.json/package-lock.json) fait échouer
// l'ANALYSE STATIQUE de Vite au transform, même si l'appel réel est dans un
// try/catch. Sans rapport avec ce correctif : on neutralise juste ce module
// pour pouvoir exécuter ce test sur ce host.
vi.mock('../../lib/monitoring', () => ({
  captureException: vi.fn(), initMonitoring: vi.fn(), suivreSocieteDuStore: vi.fn(),
}))

vi.mock('./offline/OfflineSyncIndicator', () => ({ default: () => <div data-testid="bandeau-synchro" /> }))

import { PreparationPanel, PhotosPanel, SurLeToit, TrajetPanel } from './InterventionFieldExecution'
import { exempleContrat } from '../../test/fixtures/contractSamples'
import http from '../../api/axios'

const INTERVENTION = { id: 11 }

// Miroir de `InterventionPreparationSerializer` (10 lignes matériel, 0 outil) :
// c'est exactement la forme du corps que `cocher-materiel`/`preparation`
// renvoient côté serveur (`_prep_response`).
function prepPayload(materielCharge) {
  return {
    materiel: Array.from({ length: 10 }, (_, i) => ({
      id: i + 1, designation: `Ligne ${i + 1}`, quantite_requise: 1,
      charge: materielCharge.includes(i + 1), manquant: false,
    })),
    outils: [],
    completion: materielCharge.length === 0 ? 0 : materielCharge.length * 10,
    nb_manques: 0,
    tout_charge: false,
    kit_nom: null,
  }
}

beforeEach(() => {
  file.etat = null; file.photos = null
  file.flush = vi.fn()
  api.getPreparation.mockResolvedValue({ data: prepPayload([]) })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PreparationPanel — ERR-QAH-CHANTIERS-PREPARATION-MATERIEL-DISAPPEARS', () => {
  it('cocher la première ligne garde les 10 lignes, 1 cochée, 10 % — jamais « Aucun matériel »', async () => {
    const user = userEvent.setup()
    // Réponse réelle de `cocher-materiel` : 10 lignes, la 1ʳᵉ chargée, 10 %.
    api.cocherMateriel.mockResolvedValue({ data: prepPayload([1]) })
    render(<MemoryRouter><PreparationPanel intervention={INTERVENTION} /></MemoryRouter>)

    const cases = await screen.findAllByRole('checkbox')
    expect(cases).toHaveLength(10)
    await user.click(cases[0])

    // Les 10 lignes restent visibles — jamais « Aucun matériel à préparer. ».
    await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(10))
    expect(screen.queryByText('Aucun matériel à préparer.')).not.toBeInTheDocument()
    // 1 case cochée, 10 % affiché (badge + corps sont le MÊME `completion`).
    expect(screen.getAllByRole('checkbox')
      .filter((c) => c.getAttribute('aria-checked') === 'true')).toHaveLength(1)
    expect(screen.getByText('10%')).toBeInTheDocument()
    // « Confirmer « Tout est chargé » » ne s'active pas tant que tout n'est
    // pas coché (9 lignes encore décochées) — le bug l'activait à tort en
    // vidant `prep.materiel` (every() sur un tableau vide = true).
    expect(screen.getByRole('button', { name: 'Confirmer « Tout est chargé »' }))
      .toBeDisabled()
  })
})

// Une écriture servie `false` retire son bouton ; servie `true` ou non servie (copie ancienne), rien ne change.
const PRESENT_OU_NON = [['refusée', false, 0], ['ouverte', true, 1], ['non servie', undefined, 1]]
const servies = (cles, valeur) => (valeur === undefined ? { ecritures: undefined }
  : { ecritures: Object.fromEntries(cles.map((c) => [c, valeur])) })

describe('PreparationPanel — écritures servies', () => {
  const LISTE = {
    ...prepPayload([1]), nb_manques: 1, outils: [{ id: 5, libelle: 'Perceuse', coche: true }],
  }
  LISTE.materiel[1].manquant = true
  const ouvrir = async (droits, liste = LISTE) => {
    api.getPreparation.mockResolvedValue({ data: liste })
    render(<MemoryRouter><PreparationPanel intervention={{ id: 11, installation: 12, ...droits }} /></MemoryRouter>)
    await screen.findByText('Ligne 2')
  }

  it.each(PRESENT_OU_NON)('« Commander les manques » %s : le manque reste lu', async (_cas, valeur, n) => {
    await ouvrir(servies(['commander_manques'], valeur))
    expect(screen.queryAllByRole('button', { name: /Commander les manques/ })).toHaveLength(n)
    expect(screen.getByText('Manquant')).toBeInTheDocument()
    expect(screen.queryAllByText(/^Lignes manquantes : 1$/)).toHaveLength(1 - n)
    // Une autre écriture refusée ne touche pas la demande d'achat, simple lien.
    expect(screen.getByRole('button', { name: /Nouvelle demande d'achat/ })).toBeInTheDocument()
  })

  it.each(PRESENT_OU_NON)('coches du matériel et de l’outillage %s : l’état de chaque ligne reste lu', async (_cas, valeur, n) => {
    await ouvrir(servies(['cocher_materiel', 'cocher_outil'], valeur))
    expect(screen.queryAllByRole('checkbox')).toHaveLength(n * 11)
    expect(screen.queryAllByText('Chargé')).toHaveLength((1 - n) * 2)
    expect(screen.queryAllByText('À charger')).toHaveLength((1 - n) * 9)
    expect(screen.getByText('Perceuse')).toBeInTheDocument()
  })

  it('chaque coche suit sa clé : outillage seul refusé, le matériel se coche encore', async () => {
    await ouvrir({ ecritures: { cocher_materiel: true, cocher_outil: false } })
    expect(screen.getAllByRole('checkbox')).toHaveLength(10)
    expect(screen.getAllByText('Chargé')).toHaveLength(1)
  })

  it.each(PRESENT_OU_NON)('« Confirmer « Tout est chargé » » %s : le bouton et sa consigne vont ensemble', async (_cas, valeur, n) => {
    await ouvrir(servies(['confirmer_charge'], valeur))
    expect(screen.queryAllByRole('button', { name: 'Confirmer « Tout est chargé »' })).toHaveLength(n)
    expect(screen.queryAllByText(/est requise avant de quitter/)).toHaveLength(n)
  })

  it('déjà confirmée, confirmation refusée à ce compte : « Tout est chargé » se lit, sans bouton', async () => {
    await ouvrir(servies(['confirmer_charge'], false), { ...LISTE, tout_charge: true })
    expect(screen.getByText('Tout est chargé')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Tout est chargé/ })).not.toBeInTheDocument()
  })
})

describe('TrajetPanel — écritures servies', () => {
  const PHRASE = /^Acceptez d'abord la notice de position dans/
  const ecran = (droits) => <MemoryRouter><TrajetPanel intervention={{ id: 11, ...droits }} /></MemoryRouter>
  const nombre = (name) => screen.queryAllByRole('button', { name }).length

  it.each([['depart_depot', 'Départ dépôt', 'Check-in (arrivée)'], ['checkin', 'Check-in (arrivée)', 'Départ dépôt'],
    ['retour', 'Retour dépôt', 'Départ dépôt']])(
    '%s : son bouton suit sa clé, l’autre geste reste', (cle, bouton, autre) => {
      for (const [, valeur, n] of PRESENT_OU_NON) {
        const { unmount } = render(ecran(servies([cle], valeur)))
        expect(nombre(bouton)).toBe(n)
        expect(nombre(autre)).toBe(1)
        expect(screen.queryByText(PHRASE)).not.toBeInTheDocument()
        unmount()
      }
    })

  it('notice de position pas acceptée : la phrase et son lien à la place des deux boutons, qui reviennent à la relecture', () => {
    const { rerender } = render(ecran({ ecritures: { depart_depot: true, checkin: true, position: false } }))
    expect(nombre('Départ dépôt') + nombre('Check-in (arrivée)')).toBe(0)
    // Le retour ne relève pas la position : il reste.
    expect(nombre('Retour dépôt')).toBe(1)
    expect(screen.getByText(PHRASE)).toHaveTextContent("Acceptez d'abord la notice de position dans « Ma journée ».")
    expect(screen.getByRole('link', { name: 'Ma journée' })).toHaveAttribute('href', '/ma-journee')
    rerender(ecran({ ecritures: { depart_depot: true, checkin: true, position: true } }))
    expect(nombre('Départ dépôt') + nombre('Check-in (arrivée)')).toBe(2)
    expect(screen.queryByText(PHRASE)).not.toBeInTheDocument()
  })

  it('gestes refusés à ce compte : accepter la notice n’y changerait rien, la phrase ne se montre pas', () => {
    render(ecran({ ecritures: { depart_depot: false, checkin: false, position: false } }))
    expect(screen.queryByText(PHRASE)).not.toBeInTheDocument()
    // Les heures notées restent lues.
    expect(screen.getByText('Arrivée sur site')).toBeInTheDocument()
  })
})

describe('PhotosPanel — suppression avec motif (ACHT117)', () => {
  it('intervention terminée : 409 affiché, motif saisi, renvoi avec motif', async () => {
    const user = userEvent.setup()
    api.getPhotos.mockResolvedValue({ data: {
      groupes: { avant: [{ cle: 's1', libelle: 'Toit', photos: [
        { id: 9, url: 'http://x/p.jpg', filename: 'p.jpg', created_at: null }] }] },
      autres: [], obligatoires_manquants: [] } })
    api.supprimerPhoto
      .mockRejectedValueOnce({ response: { status: 409, data: {
        detail: 'Intervention terminée : indiquez le motif de la suppression.' } } })
      .mockResolvedValueOnce({ data: null })
    render(<ConfirmProvider><MemoryRouter><PhotosPanel intervention={{ id: 11 }} /></MemoryRouter></ConfirmProvider>)
    await user.click(await screen.findByTitle('Mettre la photo à la corbeille'))
    await user.click(await screen.findByRole('button', { name: 'Mettre à la corbeille' }))
    expect(await screen.findByText(
      'Intervention terminée : indiquez le motif de la suppression.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Motif de la suppression'), 'Doublon')
    await user.click(screen.getByRole('button', { name: 'Confirmer la suppression' }))
    await waitFor(() => expect(api.supprimerPhoto).toHaveBeenCalledTimes(2))
    expect(api.supprimerPhoto.mock.calls[0]).toEqual([11, 9, ''])
    expect(api.supprimerPhoto.mock.calls[1]).toEqual([11, 9, 'Doublon'])
  })

  it('P410-03 — le son d’un mémo n’est pas une photo : ni vignette, ni corbeille', async () => {
    const son = { id: 21, url: 'http://x/m.wav', filename: 'm.wav', mime: 'audio/wav', created_at: null }
    const image = { id: 22, url: 'http://x/t.jpg', filename: 't.jpg', mime: 'image/jpeg', created_at: null }
    api.getPhotos.mockResolvedValue({ data: { groupes: {}, autres: [{ cle: 'vieux', photos: [son] }], sans_creneau: [son, image], obligatoires_manquants: [] } })
    render(<MemoryRouter><PhotosPanel intervention={{ id: 11 }} /></MemoryRouter>)
    expect(await screen.findByRole('button', { name: 'Mettre la photo t.jpg à la corbeille' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /m\.wav/ })).toBeNull()
  })

  it('photo d’un créneau retiré : la confirmation dit son nom, jamais « chantier_nettoye »', async () => {
    api.getPhotos.mockResolvedValue({ data: { groupes: {}, obligatoires_manquants: [], autres: [{ cle: 'chantier_nettoye', libelle: 'chantier_nettoye',
      photos: [{ id: 23, url: 'http://x/n.jpg', filename: 'n.jpg', mime: 'image/jpeg', created_at: null, peut_supprimer: true }] }] } })
    render(<ConfirmProvider><MemoryRouter><PhotosPanel intervention={{ id: 11 }} /></MemoryRouter></ConfirmProvider>)
    await userEvent.click(await screen.findByRole('button', { name: 'Mettre la photo n.jpg à la corbeille' }))
    expect(await screen.findByText(/Chantier nettoyé/)).toBeInTheDocument()
    expect(screen.queryByText(/chantier_nettoye/)).toBeNull()
  })

  it('la corbeille demande d’abord ; « Garder » ne supprime rien, « Mettre à la corbeille » le fait et le dit', async () => {
    const user = userEvent.setup()
    const native = vi.spyOn(window, 'confirm')
    const onChanged = vi.fn()
    toasts.success.mockClear(); api.supprimerPhoto.mockReset()
    api.supprimerPhoto.mockResolvedValue({ data: null })
    api.getPhotos.mockResolvedValue({ data: {
      groupes: { avant: [{ cle: 's1', libelle: 'Toit', photos: [
        { id: 9, url: 'http://x/p.jpg', filename: 'p.jpg', created_at: '2026-12-25T08:12:00Z' }] }] },
      autres: [], obligatoires_manquants: [] } })
    render(<ConfirmProvider><MemoryRouter><PhotosPanel intervention={{ id: 11 }} onChanged={onChanged} /></MemoryRouter></ConfirmProvider>)
    await user.click(await screen.findByTitle('Mettre la photo à la corbeille'))
    expect(await screen.findByText(/^Photo « Toit » du 25\/12\/2026.*Elle part à la corbeille : elle peut être restaurée pendant 30 jours/)).toBeInTheDocument()
    expect(api.supprimerPhoto).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Garder' }))
    await waitFor(() => expect(screen.queryByText('Mettre cette photo à la corbeille ?')).not.toBeInTheDocument())
    expect(api.supprimerPhoto).not.toHaveBeenCalled()
    await user.click(screen.getByTitle('Mettre la photo à la corbeille'))
    await user.click(await screen.findByRole('button', { name: 'Mettre à la corbeille' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
    expect(api.supprimerPhoto.mock.calls).toEqual([[11, 9, '']])
    expect(toasts.success).toHaveBeenCalledWith('Photo mise à la corbeille.')
    expect(native).not.toHaveBeenCalled()
    native.mockRestore()
  })
})

describe('PhotosPanel — rejeu P4-1', () => {
  const avecPhoto = { data: { groupes: { avant: [{ cle: 's1', libelle: 'Toiture avant pose', obligatoire: true, photos: [
    { id: 9, url: 'http://x/p.jpg', filename: 'p.jpg', created_at: null }] }] }, autres: [], obligatoires_manquants: [] } }
  it('défaut 7 — Photo, Rafale et Caméra passent à la ligne au lieu de sortir de l’écran', async () => {
    api.getPhotos.mockResolvedValue(avecPhoto)
    render(<MemoryRouter><PhotosPanel intervention={{ id: 11 }} /></MemoryRouter>)
    const gestes = (await screen.findByRole('button', { name: 'Caméra' })).parentElement
    expect(within(gestes).getAllByRole('button').map((b) => b.textContent.trim())).toEqual(['Photo', 'Rafale', 'Caméra'])
    expect(gestes).toHaveClass('flex-wrap')
    expect(gestes.closest('[data-tete-creneau]')).toHaveClass('flex-wrap')
  })
  it.each(PRESENT_OU_NON)('ajout de photo %s : les gestes de prise vont ensemble, la photo prise se voit toujours', async (_cas, valeur, n) => {
    api.getPhotos.mockResolvedValue(avecPhoto)
    const { container } = render(<MemoryRouter><PhotosPanel intervention={{ id: 11, ...servies(['ajouter_photo'], valeur) }} /></MemoryRouter>)
    expect(await screen.findByRole('button', { name: 'Voir la photo p.jpg' })).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: /^(Photo|Rafale|Caméra)$/ })).toHaveLength(n * 3)
    expect(container.querySelectorAll('input[type=file]')).toHaveLength(n * 2)
    expect(screen.getByText('Obligatoire')).toBeInTheDocument()
  })
  it.each(PRESENT_OU_NON)('photos non chargées, ajout %s : « Prendre une photo sans emplacement » suit la clé', async (_cas, valeur, n) => {
    api.getPhotos.mockRejectedValue(new Error('Network Error'))
    render(<MemoryRouter><PhotosPanel intervention={{ id: 987, ...servies(['ajouter_photo'], valeur) }} /></MemoryRouter>)
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: 'Prendre une photo sans emplacement' })).toHaveLength(n)
  })
  it('défaut 1 — image en 404 : dite en clair, sur la vignette et en grand, jamais une image cassée', async () => {
    api.getPhotos.mockResolvedValue(avecPhoto)
    render(<MemoryRouter><PhotosPanel intervention={{ id: 11 }} /></MemoryRouter>)
    const vignette = await screen.findByRole('button', { name: 'Voir la photo p.jpg' })
    fireEvent.error(within(vignette).getByRole('img'))
    expect(vignette).toHaveTextContent('Image non affichée')
    expect(within(vignette).queryByRole('img')).not.toBeInTheDocument()
    await userEvent.click(vignette)
    const grand = await screen.findByRole('dialog')
    fireEvent.error(within(grand).getByRole('img', { name: 'p.jpg' }))
    expect(grand).toHaveTextContent('La photo est enregistrée, mais son image ne s’affiche pas.')
  })
})

// ACHT1350 — « Sur le toit » : arrêt lu du contrat `ma_tournee_journee`, plus les
// champs du sérialiseur d'intervention (arrivée déclarée, client).
describe('SurLeToit — téléphone « Sur le toit » (ACHT1350)', () => {
  const STOP = {
    ...exempleContrat('installations', 'ma_tournee_journee').stops[0],
    installation: 12, client_nom: 'Usine Atlas Plast',
    arrivee_site_le: '2026-12-18T08:12:00Z', arrivee_gps_lat: 33.5, arrivee_gps_lng: -7.5,
  }
  beforeEach(() => {
    api.getSafety.mockResolvedValue({ data: { signe: true, items: [
      { cle: 'harnais', libelle: 'Harnais', coche: true },
      { cle: 'ligne', libelle: 'Ligne de vie', coche: true },
      { cle: 'balisage', libelle: 'Balisage', coche: true }] } })
    api.getPhotos.mockResolvedValue({ data: { groupes: { pendant: [
      { cle: 'rails', libelle: 'Rails', obligatoire: true, photos: [{ id: 1, url: 'http://x/r.jpg' }] },
      { cle: 'etiquettes', libelle: 'Étiquettes', obligatoire: true, photos: [] },
      { cle: 'ensemble', libelle: "Vue d'ensemble", obligatoire: true, photos: [] }] },
    autres: [], obligatoires_manquants: [] } })
    api.getChecklist.mockResolvedValue({ data: { items: [
      { cle: 'a', libelle: 'Rails posés', fait: true },
      { cle: 'b', libelle: 'Câbles attachés', fait: false },
      { cle: 'c', libelle: 'Terre raccordée', fait: false },
      { cle: 'd', libelle: 'Toit nettoyé', fait: false }] } })
  })

  it('un geste fait sur le chantier relit la prise en main, une seule fois (C05)', async () => {
    api.checkin = vi.fn(() => Promise.resolve({ data: {} }))
    const lecture = vi.spyOn(http, 'get').mockResolvedValue({ data: exempleContrat('onboarding', 'prise_en_main_moi') })
    const lectures = () => lecture.mock.calls.filter(([url]) => url === '/onboarding/prise-en-main/moi/').length
    try {
      render(<MemoryRouter><SurLeToit intervention={{ ...STOP, arrivee_site_le: null }} /></MemoryRouter>)
      const bouton = await screen.findByRole('button', { name: 'Check-in (arrivée)' })
      await waitFor(() => expect(lectures()).toBe(1))
      await userEvent.click(bouton)
      await waitFor(() => expect(lectures()).toBe(2))
      await new Promise((r) => setTimeout(r, 100))
      expect(lectures()).toBe(2) // ni boucle, ni double lecture
      expect(api.checkin).toHaveBeenCalledTimes(1)
    } finally { lecture.mockRestore() }
  })

  it('cinq étapes dans l\'ordre ; un seul bouton or', async () => {
    const { container } = render(<MemoryRouter><SurLeToit intervention={STOP} /></MemoryRouter>)
    expect(await screen.findByText('3 sur 3')).toBeInTheDocument()
    expect([...container.querySelectorAll('[data-etape]')].map((e) => e.dataset.etape))
      .toEqual(['Arrivée', 'Sécurité', 'Pose et photos',
        'Fin de journée', 'Signature du client'])
    expect(container.querySelector('.ch-toit__compte').textContent).toBe('Étape 3 sur 5')
    expect(screen.getAllByText(/Étape/)).toHaveLength(1)
    const or = container.querySelectorAll('.ch-toit__or')
    expect(or).toHaveLength(1)
    expect(or[0]).toHaveTextContent('Prendre la photo suivante')
    // Compteurs servis par le contrat (le total des séries est servi : 216).
    expect(screen.getByText('08:12')).toBeInTheDocument()
    expect(container.querySelector('[data-compteur="photos"]')).toHaveTextContent('5 sur 6')
    expect(container.querySelector('[data-compteur="checklist"]')).toHaveTextContent('11 / 11')
    expect(container.querySelector('[data-compteur="series"]')).toHaveTextContent('148 / 216 appareils')
    expect(screen.getByRole('button', { name: /Scanner/ })).toBeInTheDocument()
    // État d'envoi : la photo en file est marquée sur sa vignette.
    expect(await screen.findByText('à envoyer', { selector: '.ch-toit__tuile *' })).toBeInTheDocument()
    // lot 2 (ACHT1407, écart C) — la phrase de la maquette, sans réserve contradictoire.
    expect(screen.getByText('Tout est gardé sur le téléphone, même sans réseau.')).toBeInTheDocument()
    // Les deux points de check-list suivants, cochables ici.
    expect(screen.getByRole('checkbox', { name: 'Câbles attachés' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Terre raccordée' })).toBeInTheDocument()
    expect(screen.queryByText(/MAD|DH|prix/i)).not.toBeInTheDocument()
  })

  // B4-01 — la zone de signature porte le repère du geste ; signée, c'est « Terminer la journée » qui le porte.
  const DERNIER = { ...STOP, jour_chantier: { n: 1, total: 1 }, signe_le: null }
  const REPERE = '[data-aide="geste-signer-fin-journee"]'
  const surLeToit = (stop, adresse = '/') => render(
    <MemoryRouter initialEntries={[adresse]}><SurLeToit intervention={stop} /></MemoryRouter>)

  it('B4-01 — pas signé : la ligne « Signature du client » ouvre la zone, qui porte le repère', async () => {
    const { container } = surLeToit(DERNIER)
    const ligne = () => container.querySelector('[data-etape="Signature du client"]')
    await waitFor(() => expect(ligne()).toHaveTextContent('à faire'))
    expect(ligne()).not.toHaveTextContent('Le dernier jour seulement')
    await userEvent.click(within(ligne()).getByRole('button'))
    const zone = await waitFor(() => {
      const z = container.querySelector(REPERE)
      expect(z).not.toBeNull()
      return z
    })
    expect(within(zone).getByRole('button', { name: /Enregistrer la signature/ })).toBeInTheDocument()
  })

  it('B4-01 — signé : la ligne le dit, et la zone mène à « Terminer la journée »', async () => {
    const signe = { ...DERNIER, signe_le: '2026-12-18T16:00:00Z', signataire_nom: 'M. Alami' }
    const vue = surLeToit(signe)
    const ligne = () => vue.container.querySelector('[data-etape="Signature du client"]')
    await waitFor(() => expect(ligne()).toHaveTextContent('signée'))
    expect(ligne()).toHaveAttribute('data-etat', 'fait')
    vue.unmount()
    const { container } = surLeToit(signe, '/?detail=signature')
    const suite = await screen.findByRole('link', { name: 'Terminer la journée' })
    expect(suite).toHaveAttribute('href', `/ma-journee/fin-de-journee/${STOP.id}`)
    expect(container.querySelector(REPERE)).toBe(suite)
  })

  it.each([[404], [403]])('C7 — check-list refusée (%s) : dit en clair, jamais « 0 / 8 » sans cases ; le reste marche', async (status) => {
    api.getChecklist.mockRejectedValue({ response: { status, data: { detail: 'Not found.' } } })
    const stop = { ...STOP, checklist: { faits: 0, total: 8 } }
    const { container } = render(<MemoryRouter><SurLeToit intervention={stop} /></MemoryRouter>)
    const rang = () => container.querySelector('[data-compteur="checklist"]')
    await waitFor(() => expect(rang()).toHaveTextContent('Check-list du chantier non accessible avec votre profil : prévenez votre responsable.'))
    expect(rang().textContent).not.toMatch(/0\s*\/\s*8/)
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    // Le reste de l'écran n'est pas bloqué.
    expect(container.querySelector('[data-compteur="photos"]')).toHaveTextContent('5 sur 6')
    expect(screen.getByRole('button', { name: /Prendre la photo suivante/ })).toBeEnabled()
  })

  it('fin-tel B — la photo prise s’ouvre SUR PLACE en plein écran, « Fermer » y ramène', async () => {
    const user = userEvent.setup()
    const { container } = render(<MemoryRouter><SurLeToit intervention={STOP} /></MemoryRouter>)
    const photo = await screen.findByRole('button', { name: 'Voir la photo Rails' })
    // Plus aucun lien vers un nouvel onglet du navigateur.
    expect(container.querySelector('a[target="_blank"]')).toBeNull()
    await user.click(photo)
    const vue = await screen.findByRole('dialog', { name: 'Rails' })
    expect(vue.querySelector('img')).toHaveAttribute('src', 'http://x/r.jpg')
    await user.click(within(vue).getByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByText('Pose et photos')).toBeInTheDocument()
  })

  it('lot 3 (ACHT1407 écart 3) — un temps fait se rouvre : « Tout le détail » s’ouvre ICI sur sa partie, retour « Sur le toit »', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/ma-journee/sur-le-toit/31']}>
      <SurLeToit intervention={STOP} retour="/ma-journee" /></MemoryRouter>)
    await screen.findByText('3 sur 3')
    // Le lien « Tout le détail de l'intervention » n'est pas dans la maquette : plus rendu.
    expect(screen.queryByText(/Tout le détail de l’intervention/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Arrivée, faite : 08:12. Rouvrir' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sécurité, faite : 3 sur 3. Rouvrir' }))
    expect(screen.getByRole('navigation', { name: 'Parties de l’intervention' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sécurité' })).toHaveAttribute('aria-pressed', 'true')
    // Les 12 parties restent atteignables d'ici.
    expect(screen.getByRole('navigation', { name: 'Parties de l’intervention' }).querySelectorAll('button')).toHaveLength(12)
    await user.click(screen.getByRole('button', { name: 'Préparation' }))
    await waitFor(() => expect(api.getPreparation).toHaveBeenCalledWith(STOP.id, { suppressErrorToast: true }))
    // Pas de saut vers la page bureau des demandes d'achat (champ « Prix estimé ») depuis le téléphone.
    expect(await screen.findByRole('button', { name: 'Confirmer « Tout est chargé »' })).toBeInTheDocument()
    expect(screen.queryByText(/Nouvelle demande d'achat/)).not.toBeInTheDocument()
    // Ni statut manuel, ni code brut, ni montant.
    expect(screen.queryByRole('combobox', { name: /Statut/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/MAD|DH|prix/i)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sur le toit' }))
    expect(screen.getByText('Pose et photos')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Parties de l’intervention' })).not.toBeInTheDocument()
  })

  it('lot 3 (ACHT1407 écart 3) — avant l’arrivée (aucun temps fait), le lien vers le détail reste, sous l’étape en cours', async () => {
    const user = userEvent.setup()
    const { container } = render(<MemoryRouter>
      <SurLeToit intervention={{ ...STOP, arrivee_site_le: null }} /></MemoryRouter>)
    const detail = await screen.findByRole('button', { name: /Tout le détail de l’intervention/ })
    expect(detail.previousElementSibling).toBe(container.querySelector('.ch-toit__courante'))
    expect(detail.nextElementSibling).toHaveAttribute('data-a-venir')
    await user.click(detail)
    expect(screen.getByRole('button', { name: 'Préparation' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('fix-tel S2 — « Scanner » ouvre la saisie des séries SUR l’écran', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><SurLeToit intervention={STOP} /></MemoryRouter>)
    await screen.findByText('3 sur 3')
    await user.click(screen.getByRole('button', { name: /Scanner/ }))
    const volet = await screen.findByRole('dialog', { name: 'Numéros de série' })
    expect(volet).toHaveTextContent(/même sans réseau/)
    await waitFor(() => expect(api.getSerials).toHaveBeenCalled())
  })

  it('fix-tel S2 — le micro ouvre la note vocale SUR l’écran ; elle part dès la fin de l’enregistrement', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><SurLeToit intervention={STOP} /></MemoryRouter>)
    await screen.findByText('3 sur 3')
    await user.click(screen.getByRole('button', { name: 'Note vocale' }))
    const volet = await screen.findByRole('dialog', { name: 'Note vocale' })
    // lot 2 (ACHT1407, écart C) — plus de « demande du réseau » sous un pied qui dit « même sans réseau ».
    expect(volet).toHaveTextContent('Elle part dès la fin de l’enregistrement.')
    expect(volet).not.toHaveTextContent(/demande du réseau/)
    await waitFor(() => expect(api.getMemos).toHaveBeenCalled())
  })

  it('lot 3 (ACHT1407 écart 1) — consignes : le bouclier ne s’écrase jamais (16 × 16, sans rétrécir)', async () => {
    api.getSafety.mockResolvedValue({ data: { signe: false, items: [
      { cle: 'epi', libelle: 'EPI portés', coche: false },
      { cle: 'extincteur', libelle: 'Extincteur à poudre à moins de dix mètres de la zone de travail, vérifié ce matin', coche: false }] } })
    const { container } = render(<MemoryRouter><SurLeToit intervention={STOP} /></MemoryRouter>)
    await screen.findByText('EPI portés')
    const boucliers = [...container.querySelectorAll('.ch-toit__courante label > svg')]
    expect(boucliers).toHaveLength(2)
    boucliers.forEach((b) => expect(b).toHaveClass('size-4', 'shrink-0'))
  })

  it('lot 3 (ACHT1407 écart 2) — le bandeau dit « Pose · jour 2 sur 4 » ; sans rang servi, le type seul', async () => {
    const stop = { ...STOP, type_intervention_display: 'Pose' }
    const { container, unmount } = render(<MemoryRouter><SurLeToit intervention={stop} /></MemoryRouter>)
    await screen.findByText('3 sur 3')
    expect(container.querySelector('.ch-toit__titre small')).toHaveTextContent(
      `Pose · jour ${STOP.jour_chantier.n} sur ${STOP.jour_chantier.total}`)
    unmount()
    const sans = render(<MemoryRouter><SurLeToit intervention={{ ...stop, jour_chantier: null }} /></MemoryRouter>)
    await screen.findByText('3 sur 3')
    expect(sans.container.querySelector('.ch-toit__titre small').textContent).toBe('Pose')
  })

  it('lot 3 (ACHT1521, R5-3) — journée terminée : le temps 4 ne dit plus « à venir », il dit l’heure du retour', async () => {
    const { container } = render(<MemoryRouter>
      <SurLeToit intervention={{ ...STOP, retour_depot_le: '2026-12-18T17:05:00Z', journee_terminee_le: '2026-12-18T17:05:00Z' }} /></MemoryRouter>)
    await screen.findByText('3 sur 3')
    const temps4 = container.querySelector('[data-etape="Fin de journée"]')
    expect(temps4).toHaveAttribute('data-etat', 'fait')
    expect(temps4.querySelector('.ch-toit__ligne-tete')).toHaveTextContent('Fin de journée17:05')
    expect(temps4).not.toHaveTextContent('à venir')
    expect(temps4.querySelector('small')).toHaveTextContent('Journée terminée, retour au dépôt noté')
    // La signature, elle, reste à venir ; le temps 4 mène toujours à l'écran Fin de journée.
    expect(container.querySelector('[data-etape="Signature du client"]')).toHaveTextContent('à venir')
    expect(screen.getByRole('link', { name: /Fin de journée/ })).toHaveAttribute('href', `/ma-journee/fin-de-journee/${STOP.id}`)
  })

  it.each([
    ['', '2026-12-18T17:05:00Z'],
    [', retour noté avant l’heure d’arrivée', '2026-12-18T02:37:00Z'],
  ])('rejeu P4-1 (défaut 8) — journée finie%s, sécurité non signée : plus de geste de travail, l’état réel de chaque temps', async (_cas, fin) => {
    api.getSafety.mockResolvedValue({ data: { signe: false, items: [{ cle: 'harnais', libelle: 'Harnais', coche: false }] } })
    const { container } = render(<MemoryRouter>
      <SurLeToit intervention={{ ...STOP, retour_depot_le: fin, journee_terminee_le: fin }} /></MemoryRouter>)
    expect(await screen.findByRole('button', { name: 'Sécurité : non signée. Ouvrir' })).toBeInTheDocument()
    expect(container.querySelector('.ch-toit__compte').textContent).toBe('Journée terminée')
    expect(container.querySelector('.ch-toit__courante')).toBeNull()
    expect(screen.queryByText('En cours')).not.toBeInTheDocument()
    expect(screen.queryByText(/Étape \d sur 5/)).not.toBeInTheDocument()
    expect(container.querySelector('.ch-toit__or')).toBeNull()
    expect(screen.queryByRole('button', { name: /Prendre la photo|Note vocale|Scanner/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(container.querySelector('[data-etape="Sécurité"]')).toHaveAttribute('data-etat', 'a-venir')
    expect(container.querySelector('[data-etape="Pose et photos"]')).toHaveTextContent('5 sur 6 demandées')
    expect(screen.getByRole('link', { name: 'Voir le bilan du jour' })).toHaveAttribute('href', `/ma-journee/fin-de-journee/${STOP.id}`)
  })

  it('journée finie sans heure d’arrivée : jamais « Arrivée déclarée » à côté de « non déclarée »', async () => {
    const { container } = render(<MemoryRouter><SurLeToit intervention={{ ...STOP, arrivee_site_le: null, arrivee_gps_lat: null,
      retour_depot_le: '2026-12-18T17:05:00Z', journee_terminee_le: '2026-12-18T17:05:00Z' }} /></MemoryRouter>)
    expect(await screen.findByRole('button', { name: 'Arrivée : non déclarée. Ouvrir' })).toBeInTheDocument()
    expect(container.querySelector('[data-etape="Arrivée"] small').textContent).toBe('Heure et position non enregistrées')
  })

  it('rejeu P4-1 (défaut 1) — tuile dont l’image est en 404 : « Image non affichée », libellé et coche gardés', async () => {
    render(<MemoryRouter><SurLeToit intervention={STOP} /></MemoryRouter>)
    const tuile = await screen.findByRole('button', { name: 'Voir la photo Rails' })
    fireEvent.error(tuile.querySelector('img'))
    expect(tuile).toHaveTextContent('Image non affichéeRails')
    expect(tuile.querySelector('img')).toBeNull()
    expect(tuile.querySelector('.ch-toit__pastille[data-role="prise"]')).toBeInTheDocument()
  })

  it.each([
    ['hiver, GMT', '2026-12-24T08:12:00Z', '08:12'],
    ['été 2026, encore UTC+1', '2026-07-15T08:12:00Z', '09:12'],
    ['été 2027, GMT toute l’année', '2027-07-15T08:12:00Z', '08:12'],
  ])('heure du Maroc (%s) : la même sur tout téléphone', async (_cas, instant, attendu) => {
    render(<MemoryRouter><SurLeToit intervention={{ ...STOP, arrivee_site_le: instant }} /></MemoryRouter>)
    await screen.findByText('3 sur 3')
    expect(screen.getByRole('button', { name: `Arrivée, faite : ${attendu}. Rouvrir` })).toBeInTheDocument()
    // La feuille « Arrivée », ouverte sur place : l'heure par le même formateur.
    await userEvent.click(screen.getByRole('button', { name: /^Arrivée, faite/ }))
    const feuille = await screen.findByRole('dialog', { name: 'Arrivée' })
    expect(within(feuille).getByText(new RegExp(`${attendu}$`))).toBeInTheDocument()
  })

  it('verdict tour 1 — une étape cochée par erreur se décoche dans la liste entière, ouverte ici', async () => {
    api.cocherChecklistMuet.mockResolvedValue({ data: { items: [], completion: 0 } })
    render(<MemoryRouter><SurLeToit intervention={STOP} /></MemoryRouter>)
    await userEvent.click(await screen.findByRole('button', { name: 'Check-list : 11 sur 11. Voir tout, cocher ou décocher' }))
    const volet = await screen.findByRole('dialog', { name: 'Check-list' })
    const faite = await within(volet).findByRole('checkbox', { name: 'Rails posés' })
    expect(faite).toBeChecked()
    await userEvent.click(faite)
    expect(api.cocherChecklistMuet).toHaveBeenCalledWith(12, { cle: 'a', fait: false })
  })

  // `ecritures` de l'arrêt, une clé changée ; non servie : l'arrêt gardé avant ces drapeaux.
  const arretServi = (cle, valeur) => ({ ...STOP, ecritures: valeur === undefined ? undefined : { ...STOP.ecritures, [cle]: valeur } })

  it.each(PRESENT_OU_NON)('check-list %s : cases sur l’écran et dans la liste entière, les étapes se lisent toujours', async (_cas, valeur, n) => {
    const { container } = render(<MemoryRouter><SurLeToit intervention={arretServi('chantier_cocher_checklist', valeur)} /></MemoryRouter>)
    // Les deux points suivants, sur l'écran.
    expect(await screen.findByText('Câbles attachés')).toHaveTextContent(n ? /^Câbles attachés$/ : /^Câbles attachésÀ faire$/)
    expect(screen.queryAllByRole('checkbox')).toHaveLength(n * 2)
    expect(container.querySelector('[data-compteur="checklist"]')).toHaveTextContent('11 / 11')
    // La liste entière.
    const nom = `Check-list : 11 sur 11. Voir tout${n ? ', cocher ou décocher' : ''}`
    await userEvent.click(screen.getByRole('button', { name: nom }))
    const volet = await screen.findByRole('dialog', { name: 'Check-list' })
    const faite = await within(volet).findByText('Rails posés')
    expect(within(volet).queryAllByRole('checkbox')).toHaveLength(n * 4)
    if (!n) {
      expect(faite).toHaveTextContent('Rails posés Fait')
      expect(within(volet).getAllByText('À faire')).toHaveLength(3)
      expect(volet).not.toHaveTextContent(/coche/i)
    }
  })

  it.each(PRESENT_OU_NON)('ajout de photo %s : bouton or et tuiles à prendre suivent la clé, les photos prises s’ouvrent', async (_cas, valeur, n) => {
    file.photos = []
    const { container } = render(<MemoryRouter><SurLeToit intervention={arretServi('ajouter_photo', valeur)} /></MemoryRouter>)
    expect(await screen.findByRole('button', { name: 'Voir la photo Rails' })).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: 'Prendre la photo suivante' })).toHaveLength(n)
    expect(screen.queryAllByRole('button', { name: /^(Étiquettes|Vue d'ensemble)/ })).toHaveLength(n * 2)
    expect(container.querySelectorAll('input[type=file]')).toHaveLength(n)
    // Ce qui manque se lit toujours.
    expect(screen.getByText('Étiquettes').closest('.ch-toit__tuile')).toHaveTextContent(n ? 'Étiquettessuivante' : 'Étiquettesà prendre')
  })

  it('photo refusée à ce compte, avant l’arrivée : pas de « Photo possible une fois… » sans bouton photo', async () => {
    render(<MemoryRouter><SurLeToit intervention={{ ...arretServi('ajouter_photo', false), arrivee_site_le: null }} /></MemoryRouter>)
    await screen.findByRole('button', { name: 'Note vocale' })
    expect(screen.queryByText(/Photo possible/)).not.toBeInTheDocument()
  })

  it.each(PRESENT_OU_NON)('« Scanner » et la note vocale %s : chacun suit sa clé, le compte des séries reste lu', async (_cas, valeur, n) => {
    for (const [cle, bouton, autre] of [['ajouter_serial', 'Scanner', 'Note vocale'], ['ajouter_memo', 'Note vocale', 'Scanner']]) {
      const { container, unmount } = render(<MemoryRouter><SurLeToit intervention={arretServi(cle, valeur)} /></MemoryRouter>)
      await screen.findByText('3 sur 3')
      expect(screen.queryAllByRole('button', { name: bouton })).toHaveLength(n)
      expect(screen.getByRole('button', { name: autre })).toBeInTheDocument()
      expect(container.querySelector('[data-compteur="series"]')).toHaveTextContent('148 / 216 appareils')
      unmount()
    }
  })

  it.each(PRESENT_OU_NON)('hors ligne, note vocale %s : « La dictée demande le réseau » ne se dit qu’avec le micro', async (_cas, valeur, n) => {
    file.etat = { online: false }
    render(<MemoryRouter><SurLeToit intervention={arretServi('ajouter_memo', valeur)} /></MemoryRouter>)
    await screen.findByText('3 sur 3')
    expect(screen.queryAllByText(/La dictée demande le réseau/)).toHaveLength(n)
  })

  it.each(PRESENT_OU_NON)('signature du client %s, avant le dernier jour : la règle se lit, le passage outre suit la clé', async (_cas, valeur, n) => {
    const stop = { ...arretServi('signer_client', valeur), jour_chantier: { n: 2, total: 4 }, signe_le: null }
    render(<MemoryRouter initialEntries={['/ma-journee/sur-le-toit/31?detail=signature']}><SurLeToit intervention={stop} /></MemoryRouter>)
    expect(await screen.findByText('Le client signe le dernier jour.')).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: "Faire signer aujourd'hui quand même" })).toHaveLength(n)
  })

  it('verdict tour 1 — le Retour du téléphone depuis le détail ramène à « Sur le toit », pas à Ma journée', async () => {
    const Retour = () => { const n = useNavigate(); return <button type="button" onClick={() => n(-1)}>Retour du téléphone</button> }
    render(<MemoryRouter initialEntries={['/ma-journee', '/ma-journee/sur-le-toit/31']} initialIndex={1}>
      <Retour />
      <Routes>
        <Route path="/ma-journee" element={<p>Ma journée</p>} />
        <Route path="/ma-journee/sur-le-toit/:id" element={<SurLeToit intervention={STOP} />} />
      </Routes></MemoryRouter>)
    await userEvent.click(await screen.findByRole('button', { name: 'Sécurité, faite : 3 sur 3. Rouvrir' }))
    expect(screen.getByRole('navigation', { name: 'Parties de l’intervention' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retour du téléphone' }))
    expect(await screen.findByText('Pose et photos')).toBeInTheDocument()
    // « Sur le toit » à l'écran referme aussi, sans laisser le détail derrière lui.
    await userEvent.click(await screen.findByRole('button', { name: 'Sécurité, faite : 3 sur 3. Rouvrir' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sur le toit' }))
    await userEvent.click(screen.getByRole('button', { name: 'Retour du téléphone' }))
    expect(await screen.findByText('Ma journée')).toBeInTheDocument()
  })

  it('verdict tour 3 — photos sans emplacement : un seul compte, « 0 sur 6 », sans « prises »', async () => {
    api.getPhotos.mockResolvedValue({ data: { groupes: {}, autres: [{ cle: 'vieux', photos: [{ id: 1 }, { id: 2 }] }],
      sans_creneau: [3, 4, 5, 6].map((id) => ({ id })), obligatoires_manquants: [] } })
    const stop = { ...STOP, photos_demandees: { faits: 0, total: 6 }, bilan_du_jour: { ...STOP.bilan_du_jour, photos: 6 } }
    const { container } = render(<MemoryRouter><SurLeToit intervention={stop} /></MemoryRouter>)
    await waitFor(() => expect(container.querySelector('[data-compteur="photos"]')).toHaveTextContent('0 sur 6'))
    expect(container.querySelector('[data-compteur="photos"]')).not.toHaveTextContent('prise')
  })

  it('verdict tour 1 — libellé long marqué pour deux lignes ; après l’arrivée, « Check-in » n’est plus plein', async () => {
    api.getPhotos.mockResolvedValue({ data: { groupes: { avant: [
      { cle: 'tav', libelle: 'Tableau électrique (avant)', obligatoire: true, photos: [] },
      { cle: 'r', libelle: 'Rails', obligatoire: true, photos: [] }] }, autres: [], obligatoires_manquants: [] } })
    render(<MemoryRouter><SurLeToit intervention={STOP} /></MemoryRouter>)
    expect(await screen.findByRole('button', { name: /Tableau électrique \(avant\)/ })).toHaveAttribute('data-long')
    expect(screen.getByRole('button', { name: /^Rails/ })).not.toHaveAttribute('data-long')
    await userEvent.click(screen.getByRole('button', { name: /^Arrivée, faite/ }))
    const depart = await screen.findByRole('button', { name: /départ dépôt/i })
    expect(screen.getByRole('button', { name: /Check-in|heure d’arrivée/ }).className).toBe(depart.className)
  })

  it('rejeu P4-1 (défaut 8) — dernier jour, retour noté sans « Terminée » : les gestes restent pour compléter', async () => {
    const { container } = render(<MemoryRouter>
      <SurLeToit intervention={{ ...STOP, jour_chantier: { n: 4, total: 4 }, retour_depot_le: '2026-12-18T17:05:00Z', journee_terminee_le: '2026-12-18T17:05:00Z' }} /></MemoryRouter>)
    await screen.findByText('3 sur 3')
    expect(container.querySelector('.ch-toit__or')).toHaveTextContent('Prendre la photo suivante')
  })

  it('lot 3 (ACHT1407) — « Pose et photos » dépliée : tuiles, pastilles, compteurs et Scanner comme la maquette', async () => {
    const { container } = render(<MemoryRouter><SurLeToit intervention={STOP} /></MemoryRouter>)
    await screen.findByText('3 sur 3')
    // Photo prise : l'image, le libellé, la coche dans une pastille (plus un svg nu).
    const prise = screen.getByRole('button', { name: 'Voir la photo Rails' })
    expect(prise.querySelector('img')).toBeInTheDocument()
    expect(prise.querySelector('.ch-toit__pastille[data-role="prise"] svg')).toBeInTheDocument()
    expect(prise.querySelector(':scope > svg')).toBeNull()
    // En file : pastille « à envoyer » ; à prendre : un appareil photo au-dessus du libellé.
    const tuiles = [...container.querySelectorAll('.ch-toit__tuile')]
    const enFile = tuiles.find((t) => 'attente' in t.dataset)
    expect(enFile.querySelector('.ch-toit__pastille[data-role="a-envoyer"]')).toBeInTheDocument()
    const suivante = tuiles.find((t) => t.dataset.etat === 'suivante')
    expect(suivante.firstElementChild.tagName.toLowerCase()).toBe('svg')
    expect(suivante).toHaveTextContent("Vue d'ensemblesuivante")
    // Numéros de série : deux lignes (libellé, « 148 / 216 »), sans troisième ligne.
    const series = container.querySelector('[data-compteur="series"] > span')
    expect([...series.children].map((e) => e.textContent)).toEqual(['Numéros de série', '148 / 216 appareils'])
    // La feuille : tuiles de 62 px, carte cernée par un anneau, Scanner de 48 px, plus de filet au-dessus des séries.
    const { readFileSync } = await import('node:fs')
    const feuilleToit = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/68-sur-le-toit.css`, 'utf8')
    const regle = (selecteur) => feuilleToit.split('}').find((r) => r.trim().split('{')[0].trim().endsWith(selecteur)) ?? ''
    expect(regle('.chantiers-v2 .ch-toit__tuile')).toMatch(/height: 62px/)
    expect(regle('.chantiers-v2 .ch-toit__grille')).toMatch(/grid-auto-rows: 62px/)
    expect(regle('.chantiers-v2 .ch-toit__courante')).toMatch(/box-shadow: 0 0 0 2px var\(--ch-navy\)/)
    expect(regle('.chantiers-v2 .ch-toit__courante')).not.toMatch(/border:/)
    expect(regle('.chantiers-v2 .ch-toit__series button')).toMatch(/height: 48px/)
    expect(regle('.chantiers-v2 .ch-toit__series')).not.toMatch(/border-top/)
    expect(regle('.chantiers-v2.ch-toit')).toMatch(/width: 100%/)
    // Aucun texte sous 13 px : la règle vise la racine (`.chantiers-v2.ch-toit`), pas un descendant introuvable.
    expect(regle('.chantiers-v2.ch-toit small')).toMatch(/font-size: 13px/)
    expect(feuilleToit).not.toMatch(/\.chantiers-v2 \.ch-toit small/)
    expect(regle('.chantiers-v2 .ch-toit__courante h1 small::before')).toMatch(/background: var\(--ch-or\)/)
  })

  it('lot 3 (ACHT1407) — l’état d’envoi tient dans la pastille du bandeau : un appui envoie ; le bandeau détaillé ne reste que pour un refus ou un stockage fragile', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<MemoryRouter><SurLeToit intervention={STOP} /></MemoryRouter>)
    await screen.findByText('3 sur 3')
    expect(screen.queryByTestId('bandeau-synchro')).not.toBeInTheDocument()
    const pastille = screen.getByRole('button', { name: '3 à envoyer. Envoyer maintenant' })
    expect(pastille).toHaveClass('ch-toit__envoi')
    await user.click(pastille)
    expect(file.flush).toHaveBeenCalledTimes(1)
    unmount()
    // Un envoi refusé : le détail (rejouer, abandonner) reste affiché.
    file.etat = { failed: [{ client_op_id: 'x' }] }
    const refus = render(<MemoryRouter><SurLeToit intervention={STOP} /></MemoryRouter>)
    await screen.findByText('3 sur 3')
    expect(screen.getByTestId('bandeau-synchro')).toBeInTheDocument()
    refus.unmount()
    // Photos en attente sur un stockage qui peut les perdre : l'avertissement reste.
    file.etat = { persistentPhotos: false }
    const fragile = render(<MemoryRouter><SurLeToit intervention={STOP} /></MemoryRouter>)
    await screen.findByText('3 sur 3')
    expect(screen.getByTestId('bandeau-synchro')).toBeInTheDocument()
    fragile.unmount()
    // Hors ligne ou rien en attente : un constat, pas un bouton.
    file.etat = { pending: 0, pendingPhotos: 0 }
    file.photos = []
    render(<MemoryRouter><SurLeToit intervention={STOP} /></MemoryRouter>)
    await screen.findByText('3 sur 3')
    expect(screen.getByRole('status')).toHaveTextContent('Tout est envoyé')
    expect(screen.queryByRole('button', { name: /Envoyer maintenant/ })).not.toBeInTheDocument()
  })

  it('lot 2 (ACHT1407, écart F) — le temps 4 « Fin de journée » mène à l’écran Fin de journée', async () => {
    const { container } = render(<MemoryRouter><SurLeToit intervention={STOP} /></MemoryRouter>)
    await screen.findByText('3 sur 3')
    const lien = screen.getByRole('link', { name: /Fin de journée/ })
    expect(lien).toHaveAttribute('href', `/ma-journee/fin-de-journee/${STOP.id}`)
    // Nom et « à venir » sur la même ligne ; la description dessous.
    const temps4 = container.querySelector('[data-etape="Fin de journée"]')
    expect(temps4.querySelector('.ch-toit__ligne-tete')).toHaveTextContent('Fin de journéeà venir')
    expect(temps4.querySelector('small')).toHaveTextContent('Chantier nettoyé, photo, note pour demain')
  })
})

describe('PhotosPanel — verdict P4 n°1 (G4)', () => {
  it('les photos sans emplacement servies par le serveur se voient', async () => {
    const photo = (id) => ({ id, filename: `p${id}.jpg`, url: `/api/django/installations/interventions/11/photos/${id}/fichier/` })
    api.getPhotos.mockResolvedValue({ data: {
      groupes: { avant: [{ cle: 'toit', libelle: 'Toit', phase: 'avant', obligatoire: true, photos: [] }], pendant: [], apres: [] },
      autres: [], sans_creneau: [photo(1), photo(2)], obligatoires_manquants: [] } })
    render(<MemoryRouter><PhotosPanel intervention={{ id: 11 }} /></MemoryRouter>)
    // Tour 2 — chaque photo UNE fois, donc une seule corbeille par photo.
    for (const n of ['p1.jpg', 'p2.jpg']) {
      expect(await screen.findAllByRole('button', { name: `Voir la photo ${n}` })).toHaveLength(1)
      expect(screen.getAllByRole('button', { name: `Mettre la photo ${n} à la corbeille` })).toHaveLength(1)
    }
  })

  it('P411-01 — pas de corbeille sur la photo que le serveur refusera de supprimer', async () => {
    const photo = (id, droit) => ({ id, filename: `p${id}.jpg`, url: `/api/django/installations/interventions/11/photos/${id}/fichier/`, ...droit })
    api.getPhotos.mockResolvedValue({ data: {
      groupes: { avant: [{ cle: 'toit', libelle: 'Toit', phase: 'avant', obligatoire: true, photos: [photo(1, { peut_supprimer: false })] }], pendant: [], apres: [] },
      autres: [], sans_creneau: [photo(2, { peut_supprimer: false }), photo(3, { peut_supprimer: true }), photo(4)], obligatoires_manquants: [] } })
    render(<MemoryRouter><PhotosPanel intervention={{ id: 11 }} /></MemoryRouter>)
    // Toutes se voient ; seules la permise et celle sans drapeau (ancienne réponse) se suppriment.
    for (const [n, corbeilles] of [['p1.jpg', 0], ['p2.jpg', 0], ['p3.jpg', 1], ['p4.jpg', 1]]) {
      expect(await screen.findAllByRole('button', { name: `Voir la photo ${n}` })).toHaveLength(1)
      expect(screen.queryAllByRole('button', { name: `Mettre la photo ${n} à la corbeille` })).toHaveLength(corbeilles)
    }
  })
})

describe('D-CHL5-96 — photo portée par un PV signé', () => {
  const RAISON = 'Cette photo est portée par une réserve du PV de réception signé : elle ne se retire plus et ne se remplace plus.'
  const ouvrir = (peut) => {
    api.getPhotos.mockResolvedValue({ data: { groupes: {}, autres: [], obligatoires_manquants: [], sans_creneau: [
      { id: 31, url: 'http://x/r.jpg', filename: 'r.jpg', mime: 'image/jpeg', created_at: null, peut_supprimer: peut, photo_figee: RAISON },
      { id: 32, url: 'http://x/l.jpg', filename: 'l.jpg', mime: 'image/jpeg', created_at: null, peut_supprimer: true, photo_figee: null }] } })
    render(<ConfirmProvider><MemoryRouter><PhotosPanel intervention={{ id: 11 }} /></MemoryRouter></ConfirmProvider>)
  }

  it('l’équipe : bouton éteint, la raison écrite ; la photo libre garde sa corbeille', async () => {
    ouvrir(false)
    const bouton = await screen.findByRole('button', { name: 'Mettre la photo r.jpg à la corbeille' })
    expect(bouton).toBeDisabled()
    expect(bouton).toHaveAccessibleDescription(RAISON)
    expect(screen.getAllByText(RAISON)).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Mettre la photo l.jpg à la corbeille' })).toBeEnabled()
  })

  it('le Directeur : bouton actif, la fenêtre dit la corbeille, jamais l’effacement', async () => {
    ouvrir(true)
    await userEvent.click(await screen.findByRole('button', { name: 'Mettre la photo r.jpg à la corbeille' }))
    expect(await screen.findByText(/Elle part à la corbeille/)).toBeInTheDocument()
    expect(screen.queryByText(/effacée définitivement/)).toBeNull()
    expect(screen.queryByText(RAISON)).toBeNull()
  })
})

describe('Infos client — P47-05 : « Aucun ticket » seulement si le serveur a compté zéro', () => {
  const infos = (ticketsSav, autres) => {
    api.getInstallation.mockResolvedValue({ data: { tickets_sav: ticketsSav, ...autres } })
    return render(<MemoryRouter><TrajetPanel intervention={{ id: 11, installation: 73 }} /></MemoryRouter>)
  }
  const servi = (variante) => exempleContrat('installations', 'chantier_pret_a_poser', variante).tickets_sav

  it('ticket hors de portée : la raison servie', async () => {
    const resume = servi('exemple_technicien_sans_ventes')
    infos(resume)
    expect(await screen.findByText(`Tickets SAV : ${resume.motif}.`)).toBeInTheDocument()
    expect(screen.queryByText('Aucun ticket SAV ouvert.')).toBeNull()
  })

  it('zéro ticket : « Aucun ticket SAV ouvert. » ; résumé absent : rien n’est affirmé', async () => {
    const { unmount } = infos(servi('exemple_vide'))
    expect(await screen.findByText('Aucun ticket SAV ouvert.')).toBeInTheDocument()
    unmount()
    infos(undefined)
    expect(await screen.findByText('Tickets SAV non chargés.')).toBeInTheDocument()
    expect(screen.queryByText('Aucun ticket SAV ouvert.')).toBeNull()
  })

  it.each([
    ['réservé', { nombre: 3, visibles: 0, code: 'droit_manquant', motif: '3 équipements — réservés au SAV' }, 'Équipements : 3 équipements — réservés au SAV.'],
    ['zéro', { nombre: 0, visibles: 0, code: null, motif: null }, 'Aucun équipement enregistré.'],
  ])('`equipements_parc` servi, %s : la phrase vient du serveur', async (_cas, equipements_parc, phrase) => {
    infos(servi('exemple_vide'), { equipements_parc })
    expect(await screen.findByText(phrase)).toBeInTheDocument()
  })

  it('liste d’équipements vide ou refusée : jamais « Aucun équipement enregistré. »', async () => {
    const { unmount } = infos(servi('exemple_vide'))
    expect(await screen.findByText('Infos client')).toBeInTheDocument()
    expect(screen.queryByText(/Aucun équipement/)).toBeNull()
    unmount()
    savApi.getEquipements.mockRejectedValueOnce({ response: { status: 403 } })
    infos(servi('exemple_vide'))
    expect(await screen.findByText('Infos client')).toBeInTheDocument()
    expect(screen.queryByText(/Aucun équipement/)).toBeNull()
  })

  it('lectures refusées (403) : « réservés », sans « Réessayer » qui ne changerait rien', async () => {
    savApi.getEquipements.mockRejectedValueOnce({ response: { status: 403 } })
    savApi.getTickets.mockRejectedValueOnce({ response: { status: 403 } })
    infos(undefined)
    expect(await screen.findByText('Équipements réservés : votre profil ne permet pas de les lire.')).toBeInTheDocument()
    expect(screen.getByText('Tickets SAV réservés : votre profil ne permet pas de les lire.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
    expect(screen.queryByText(/^Aucun/)).toBeNull()
    // L'écran le dit : le message commun d'erreur se tait.
    for (const lire of [savApi.getEquipements, savApi.getTickets]) expect(lire).toHaveBeenLastCalledWith(expect.anything(), { suppressErrorToast: true })
  })

  it('lecture ratée : l’échec est dit, « Réessayer » relit et rend la vraie phrase', async () => {
    savApi.getEquipements.mockRejectedValueOnce({ response: { status: 500 } })
    infos(servi('exemple_vide'))
    expect(await screen.findByText('Équipements non chargés.')).toBeInTheDocument()
    api.getInstallation.mockResolvedValue({ data: {
      tickets_sav: servi('exemple_vide'), equipements_parc: { nombre: 0, visibles: 0, code: null, motif: null } } })
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Aucun équipement enregistré.')).toBeInTheDocument()
    expect(screen.queryByText('Équipements non chargés.')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })
})

describe('Infos client — P49-04 : la ligne du ticket passe à la ligne, jamais hors du cadre', () => {
  it('une longue description est rendue entière, sans coupe sur une seule ligne', async () => {
    const longue = 'Onduleur en défaut depuis la coupure de courant du quartier, à vérifier sur place'
    savApi.getTickets.mockResolvedValueOnce({ data: [
      { id: 4, reference: 'SAV-202612-0004', statut: 'nouveau', description: longue },
    ] })
    api.getInstallation.mockResolvedValue({ data: {} })
    render(<MemoryRouter><TrajetPanel intervention={{ id: 11, installation: 73 }} /></MemoryRouter>)
    const texte = await screen.findByText((_, el) => el.tagName === 'SPAN' && el.textContent === `— ${longue}`)
    expect(texte.className).toContain('min-w-0')
    expect(texte.className).not.toContain('truncate')
    expect(texte.parentElement.className).toContain('flex-wrap')
  })
})

describe('PhotosPanel — P410-02 / P410-03', () => {
  const photos = { data: { groupes: { avant: [{ cle: 's1', libelle: 'Toit', phase: 'avant', obligatoire: true, photos: [
    { id: 9, url: 'http://x/p.jpg', filename: 'p.jpg', mime: 'image/jpeg', uploaded_by_nom: 'Rachid Tazi', created_at: null },
    { id: 10, url: 'http://x/m.webm', filename: 'memo.webm', mime: 'audio/webm', created_at: null }] }] },
    autres: [], obligatoires_manquants: [],
    sans_creneau: [{ id: 12, url: 'http://x/n.m4a', filename: 'note.m4a', mime: 'audio/mp4', created_at: null }] } }

  it('supprimer demande une confirmation qui nomme la photo ; refusée, elle ne supprime rien', async () => {
    const user = userEvent.setup()
    api.getPhotos.mockResolvedValue(photos)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<MemoryRouter><PhotosPanel intervention={{ id: 11 }} /></MemoryRouter>)
    await user.click(await screen.findByRole('button', { name: 'Mettre la photo p.jpg à la corbeille' }))
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(confirm.mock.calls[0][0]).toContain('« Toit » de Rachid Tazi : p.jpg')
    expect(api.supprimerPhoto).not.toHaveBeenCalled()
    confirm.mockRestore()
  })

  it('un son n’est jamais montré parmi les photos', async () => {
    api.getPhotos.mockResolvedValue(photos)
    render(<MemoryRouter><PhotosPanel intervention={{ id: 11 }} /></MemoryRouter>)
    await screen.findByRole('button', { name: 'Voir la photo p.jpg' })
    expect(screen.getAllByRole('button', { name: /^Voir la photo/ })).toHaveLength(1)
    expect(screen.queryByRole('img', { name: /memo|note/ })).toBeNull()
    expect(screen.queryByText('Hors créneau')).toBeNull()
  })
})

describe('Infos client — réseau coupé', () => {
  it('réseau coupé : ni « aucun équipement » ni « aucun ticket », la panne est dite', async () => {
    const coupe = new Error('Network Error')
    savApi.getEquipements.mockRejectedValueOnce(coupe)
    savApi.getTickets.mockRejectedValueOnce(coupe)
    api.getInstallation.mockRejectedValue(coupe)
    render(<MemoryRouter><TrajetPanel intervention={{ id: 11, installation: 73 }} /></MemoryRouter>)
    expect(await screen.findByText('Équipements non chargés.')).toBeInTheDocument()
    expect(screen.getByText('Tickets SAV non chargés.')).toBeInTheDocument()
    expect(screen.queryByText(/^Aucun /)).toBeNull()
  })
})
