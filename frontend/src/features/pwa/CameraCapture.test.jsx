// NTMOB11 — mode `multiple` (pellicule + géoloc best-effort) de CameraCapture.
// Même patron de mocks caméra que VoiceRecorder.test.jsx (getUserMedia/tracks),
// étendu au canvas (snap → Blob) et à `navigator.geolocation`.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CameraCapture from './CameraCapture'
import {
  PHOTO_GRAND_COTE_MAX, SEUIL_FLOU, SEUIL_SOMBRE,
  jugerQualite, mesurerPixels, messageQualite, tailleCapture, analyserSource,
} from './qualitePhoto'

function installCameraMocks() {
  const track = { stop: vi.fn() }
  navigator.mediaDevices = {
    getUserMedia: vi.fn(() => Promise.resolve({ getTracks: () => [track] })),
  }
  HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve())
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', {
    configurable: true, value: 640,
  })
  Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', {
    configurable: true, value: 480,
  })
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() }))
  HTMLCanvasElement.prototype.toDataURL = vi.fn(() => 'data:image/jpeg;base64,fake')
  HTMLCanvasElement.prototype.toBlob = vi.fn((cb) => {
    cb(new Blob(['x'], { type: 'image/jpeg' }))
  })
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:fake')
  globalThis.URL.revokeObjectURL = vi.fn()
}

function installGeolocation(behavior) {
  navigator.geolocation = {
    getCurrentPosition: vi.fn((onSuccess, onError) => {
      if (behavior === 'success') {
        onSuccess({ coords: { latitude: 33.5, longitude: -7.6, accuracy: 12 } })
      } else {
        onError(new Error('refused'))
      }
    }),
  }
}

// Le bouton « Prendre la photo » est rendu DÉSACTIVÉ tant que le flux caméra
// (getUserMedia → play → setActive) n'a pas démarré — démarrage déféré par
// requestAnimationFrame. `findByRole` le trouve avant ce moment, et un clic
// sur un bouton désactivé ne fait rien : la photo n'était jamais prise et le
// test attendait « Garder et continuer » jusqu'au timeout (instable, ~1 run
// sur 2). On attend donc que le bouton soit ACTIVÉ avant de cliquer.
async function takeOnePhoto(user) {
  const bouton = await screen.findByRole('button', { name: /prendre la photo|photo suivante/i }, { timeout: 5000 })
  await waitFor(() => expect(bouton).toBeEnabled())
  await user.click(bouton)
}

describe('CameraCapture — NTMOB11 (mode multiple + géoloc)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    installCameraMocks()
  })
  afterEach(() => {
    cleanup()
    delete navigator.geolocation
  })

  it('mode simple (inchangé) : confirmer une photo appelle onCapture(file, geo) puis onClose', async () => {
    installGeolocation('success')
    const onCapture = vi.fn()
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(<CameraCapture onCapture={onCapture} onClose={onClose} />)

    await takeOnePhoto(user)
    await user.click(await screen.findByRole('button', { name: /utiliser cette photo/i }, { timeout: 5000 }))

    await waitFor(() => expect(onCapture).toHaveBeenCalledTimes(1))
    const [file, geo] = onCapture.mock.calls[0]
    expect(file).toBeInstanceOf(File)
    expect(geo).toEqual({ latitude: 33.5, longitude: -7.6, precision_m: 12 })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('géoloc refusée → geo est null, la capture n’est jamais bloquée', async () => {
    installGeolocation('error')
    const onCapture = vi.fn()
    const user = userEvent.setup()
    render(<CameraCapture onCapture={onCapture} onClose={vi.fn()} />)

    await takeOnePhoto(user)
    await user.click(await screen.findByRole('button', { name: /utiliser cette photo/i }, { timeout: 5000 }))

    await waitFor(() => expect(onCapture).toHaveBeenCalledTimes(1))
    expect(onCapture.mock.calls[0][1]).toBeNull()
  })

  it('mode multiple : plusieurs photos appellent onCapture à chaque fois SANS fermer, jusqu’à « Terminé »', async () => {
    installGeolocation('success')
    const onCapture = vi.fn()
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(<CameraCapture onCapture={onCapture} onClose={onClose} multiple />)

    // 1re photo.
    await takeOnePhoto(user)
    await user.click(await screen.findByRole('button', { name: /garder et continuer/i }, { timeout: 5000 }))
    await waitFor(() => expect(onCapture).toHaveBeenCalledTimes(1))
    expect(onClose).not.toHaveBeenCalled()

    // 2e photo — le bouton devient « Photo suivante », la pellicule affiche 1 miniature.
    expect(await screen.findByText('1 photo')).toBeInTheDocument()
    await takeOnePhoto(user)
    await user.click(await screen.findByRole('button', { name: /garder et continuer/i }, { timeout: 5000 }))
    await waitFor(() => expect(onCapture).toHaveBeenCalledTimes(2))
    expect(onClose).not.toHaveBeenCalled()
    expect(await screen.findByText('2 photos')).toBeInTheDocument()

    // Fichiers distincts (jamais le même nom, malgré la valeur par défaut partagée).
    const names = onCapture.mock.calls.map(([file]) => file.name)
    expect(new Set(names).size).toBe(2)

    // Validation finale.
    await user.click(await screen.findByRole('button', { name: /terminé/i }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

// ERR-QAH-VISITES-PHOTOS-CAMERA-BLOQUEE — caméra bloquée (Permissions-Policy /
// refus) : l'écran promettait « Utilisez le choix de fichier » sans AUCUN
// input fichier → 0/5 photos, visite impossible à clôturer.
describe('CameraCapture — repli choix de fichier quand la caméra est bloquée', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    installCameraMocks()
  })
  afterEach(() => {
    cleanup()
    delete navigator.geolocation
  })

  it('getUserMedia refusé → un input fichier image existe et alimente onCapture', async () => {
    navigator.mediaDevices.getUserMedia = vi.fn(() => Promise.reject(
      Object.assign(new Error('camera is not allowed in this document'), { name: 'NotAllowedError' }),
    ))
    installGeolocation('error')
    const onCapture = vi.fn()
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(<CameraCapture onCapture={onCapture} onClose={onClose} multiple />)

    const input = await screen.findByTestId('camera-file-fallback', {}, { timeout: 5000 })
    expect(input).toHaveAttribute('type', 'file')
    expect(input).toHaveAttribute('accept', 'image/*')
    const photo = new File(['x'], 'toiture.jpg', { type: 'image/jpeg' })
    await user.upload(input, photo)

    await waitFor(() => expect(onCapture).toHaveBeenCalledTimes(1))
    expect(onCapture.mock.calls[0][0]).toBe(photo)
    expect(onCapture.mock.calls[0][1]).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('navigateur sans getUserMedia → input fichier présent (mode simple : ferme après la photo)', async () => {
    delete navigator.mediaDevices
    installGeolocation('error')
    const onCapture = vi.fn()
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(<CameraCapture onCapture={onCapture} onClose={onClose} />)

    const input = screen.getByTestId('camera-file-fallback')
    await user.upload(input, new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
    await waitFor(() => expect(onCapture).toHaveBeenCalledTimes(1))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

// AVPH1 — L5 Visites : cadrage, contrôle local flou/sombre (jamais bloquant),
// « Reprendre » / « Suivante », définition utile gardée (≥ 2000 px).
describe('CameraCapture — AVPH1 (cadrage, qualité, suivante)', () => {
  // Pixels servis à l'analyse : `valeur` uniforme (0-255) ou damier net.
  function installPixels(mode) {
    const draws = []
    HTMLCanvasElement.prototype.getContext = vi.fn(function getContext() {
      const canvas = this
      return {
        drawImage: vi.fn((...args) => draws.push({ w: canvas.width, h: canvas.height, args })),
        getImageData: vi.fn((x, y, w, h) => {
          const data = new Uint8ClampedArray(w * h * 4)
          for (let i = 0; i < w * h; i += 1) {
            const px = i % w
            const py = Math.floor(i / w)
            const v = mode === 'sombre' ? 10 : ((px + py) % 2 ? 230 : 40)
            data[i * 4] = v; data[i * 4 + 1] = v; data[i * 4 + 2] = v; data[i * 4 + 3] = 255
          }
          return { data }
        }),
      }
    })
    return draws
  }

  beforeEach(() => {
    vi.clearAllMocks()
    installCameraMocks()
    installGeolocation('error')
  })
  afterEach(() => {
    cleanup()
    delete navigator.geolocation
  })

  it('affiche l’exemple de cadrage sur le flux, puis le retire sur l’aperçu', async () => {
    installPixels('net')
    const user = userEvent.setup()
    render(<CameraCapture onCapture={vi.fn()} cadrage="Compteur en gros plan, chiffres lisibles." />)
    expect(screen.getByTestId('camera-cadrage')).toHaveTextContent('Compteur en gros plan, chiffres lisibles.')
    await takeOnePhoto(user)
    await screen.findByRole('button', { name: /utiliser cette photo/i }, { timeout: 5000 })
    expect(screen.queryByTestId('camera-cadrage')).toBeNull()
  })

  it('photo sombre et floue : propose « Reprendre » sans bloquer la photo', async () => {
    installPixels('sombre')
    const onCapture = vi.fn()
    const user = userEvent.setup()
    render(<CameraCapture onCapture={onCapture} onClose={vi.fn()} />)
    await takeOnePhoto(user)
    expect(await screen.findByTestId('camera-qualite', {}, { timeout: 5000 }))
      .toHaveTextContent(/sombre et floue/i)
    expect(screen.getByRole('button', { name: /reprendre/i })).toBeEnabled()
    const garder = screen.getByRole('button', { name: /utiliser cette photo/i })
    expect(garder).toBeEnabled()
    await user.click(garder)
    await waitFor(() => expect(onCapture).toHaveBeenCalledTimes(1))
  })

  it('photo nette et claire : aucun avertissement', async () => {
    installPixels('net')
    const user = userEvent.setup()
    render(<CameraCapture onCapture={vi.fn()} />)
    await takeOnePhoto(user)
    await screen.findByRole('button', { name: /utiliser cette photo/i }, { timeout: 5000 })
    expect(screen.queryByTestId('camera-qualite')).toBeNull()
  })

  it('« Reprendre » relance la caméra et efface l’avertissement', async () => {
    installPixels('sombre')
    const user = userEvent.setup()
    render(<CameraCapture onCapture={vi.fn()} />)
    await takeOnePhoto(user)
    await user.click(await screen.findByRole('button', { name: /reprendre/i }, { timeout: 5000 }))
    await waitFor(() => expect(screen.queryByTestId('camera-qualite')).toBeNull())
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(2)
  })

  it('« Suivante » garde la photo PUIS passe à l’emplacement suivant', async () => {
    installPixels('net')
    const ordre = []
    const onCapture = vi.fn(() => ordre.push('capture'))
    const onSuivante = vi.fn(() => ordre.push('suivante'))
    const user = userEvent.setup()
    render(<CameraCapture multiple onCapture={onCapture} onSuivante={onSuivante} suivant="Plaque du compteur" />)
    await takeOnePhoto(user)
    await user.click(await screen.findByRole('button', { name: 'Suivante : Plaque du compteur' }, { timeout: 5000 }))
    await waitFor(() => expect(onSuivante).toHaveBeenCalledTimes(1))
    expect(ordre).toEqual(['capture', 'suivante'])
  })

  it('finale L5 (K6) — garde directe : une bonne photo part dès la prise, sans aperçu ; une sombre garde son aperçu', async () => {
    installPixels('net')
    const onCapture = vi.fn()
    const onSuivante = vi.fn()
    const user = userEvent.setup()
    const { unmount } = render(
      <CameraCapture multiple gardeDirecte pellicule={false} onCapture={onCapture} onSuivante={onSuivante} suivant="Plaque du compteur" />)
    await takeOnePhoto(user)
    await waitFor(() => expect(onCapture).toHaveBeenCalledTimes(1), { timeout: 5000 })
    expect(await screen.findByText('Photo gardée.')).toBeInTheDocument()
    // T11 (K8) — le parent montre déjà la vignette servie : pas de miniature en double.
    expect(screen.queryByLabelText('Photos déjà prises')).toBeNull()
    expect(screen.queryByRole('button', { name: /reprendre/i })).toBeNull()
    // T11 (K8) — une seule action principale pleine largeur ; reprendre ici reste secondaire ;
    // la fermeture est libellée, jamais un « × » seul.
    expect(screen.getByRole('button', { name: 'Suivante : Plaque du compteur' }).className).toContain('min-h-14')
    expect(screen.getByRole('button', { name: 'Encore une photo ici' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^terminé$/i })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Suivante : Plaque du compteur' }))
    expect(onSuivante).toHaveBeenCalledTimes(1)
    unmount()
    installPixels('sombre')
    const onCapture2 = vi.fn()
    render(<CameraCapture multiple gardeDirecte pleinEcran cadrage="Tout le toit." onCapture={onCapture2} onSuivante={vi.fn()} suivant="X" />)
    // T11 (K8) — plein écran : le viseur couvre l'écran, la consigne est en haut (hors du sujet).
    expect(screen.getByTestId('camera-plein-ecran').className).toMatch(/fixed inset-0/)
    expect(screen.getByTestId('camera-cadrage').className).toMatch(/top-1/)
    // T13 — barre de prise : déclencheur rond NOMMÉ, grille de cadrage sur le flux.
    expect(within(screen.getByTestId('camera-barre')).getByRole('button', { name: 'Prendre la photo' })).toBeInTheDocument()
    expect(screen.getByTestId('camera-grille')).toBeInTheDocument()
    await takeOnePhoto(user)
    expect(await screen.findByTestId('camera-qualite', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(onCapture2).not.toHaveBeenCalled()
  })

  it('plus aucun emplacement manquant : le bouton dit « Terminer »', async () => {
    installPixels('net')
    const onSuivante = vi.fn()
    const user = userEvent.setup()
    render(<CameraCapture onCapture={vi.fn()} onSuivante={onSuivante} suivant={null} />)
    await takeOnePhoto(user)
    await user.click(await screen.findByRole('button', { name: /^terminer$/i }, { timeout: 5000 }))
    await waitFor(() => expect(onSuivante).toHaveBeenCalledTimes(1))
  })

  it('demande la haute définition et borne la prise à 2560 px (≥ 2000 gardés)', async () => {
    const draws = installPixels('net')
    Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, value: 4032 })
    Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { configurable: true, value: 3024 })
    const user = userEvent.setup()
    render(<CameraCapture onCapture={vi.fn()} />)
    await takeOnePhoto(user)
    await screen.findByRole('button', { name: /utiliser cette photo/i }, { timeout: 5000 })
    const contraintes = navigator.mediaDevices.getUserMedia.mock.calls[0][0].video
    expect(contraintes.width.ideal).toBeGreaterThanOrEqual(2000)
    const prise = draws.find((d) => d.w > 1000)
    expect(prise).toMatchObject({ w: 2560, h: 1920 })
  })

  it('cibles tactiles ≥ 48 px sur l’aperçu', async () => {
    installPixels('net')
    const user = userEvent.setup()
    render(<CameraCapture onCapture={vi.fn()} onClose={vi.fn()} onSuivante={vi.fn()} suivant="Façade" />)
    const fermer = screen.getByRole('button', { name: /fermer la caméra/i })
    expect(fermer.className).toMatch(/min-h-12/)
    expect(fermer).toHaveTextContent('Fermer')
    await takeOnePhoto(user)
    const boutons = [
      await screen.findByRole('button', { name: /reprendre/i }, { timeout: 5000 }),
      screen.getByRole('button', { name: /suivante : façade/i }),
    ]
    boutons.forEach((b) => expect(b.className).toMatch(/min-h-12/))
  })
})

// AVPH1 — mesures pures du contrôle qualité photo (qualitePhoto.js, sans canvas).

function image(w, h, f) {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const v = f(x, y)
      const i = (y * w + x) * 4
      data[i] = v; data[i + 1] = v; data[i + 2] = v; data[i + 3] = 255
    }
  }
  return data
}

describe('qualitePhoto — AVPH1', () => {
  it('tailleCapture garde ≥ 2000 px et borne à 2560, sans jamais agrandir', () => {
    expect(PHOTO_GRAND_COTE_MAX).toBeGreaterThanOrEqual(2000)
    expect(tailleCapture(4032, 3024)).toEqual({ width: 2560, height: 1920 })
    expect(tailleCapture(3024, 4032)).toEqual({ width: 1920, height: 2560 })
    expect(tailleCapture(1920, 1080)).toEqual({ width: 1920, height: 1080 })
  })

  it('image uniforme sombre ⇒ sombre et floue', () => {
    const m = mesurerPixels(image(40, 30, () => 12), 40, 30)
    expect(m.luminance).toBeLessThan(SEUIL_SOMBRE)
    expect(m.nettete).toBeLessThan(SEUIL_FLOU)
    expect(jugerQualite(m)).toEqual({ sombre: true, floue: true })
  })

  it('damier clair ⇒ ni sombre ni floue', () => {
    const m = mesurerPixels(image(40, 30, (x, y) => ((x + y) % 2 ? 240 : 60)), 40, 30)
    expect(jugerQualite(m)).toEqual({ sombre: false, floue: false })
  })

  it('dégradé doux et clair ⇒ floue seulement', () => {
    const m = mesurerPixels(image(40, 30, (x) => 120 + x), 40, 30)
    expect(jugerQualite(m)).toEqual({ sombre: false, floue: true })
  })

  it('mesure impossible ⇒ rien à signaler (jamais bloquant)', () => {
    expect(jugerQualite(null)).toEqual({ sombre: false, floue: false })
    expect(mesurerPixels(null, 10, 10)).toBeNull()
    expect(analyserSource({}, 0, 0)).toEqual({ sombre: false, floue: false })
  })

  it('messages : un par cas, aucun si bonne photo', () => {
    expect(messageQualite({ sombre: false, floue: false })).toBeNull()
    expect(messageQualite({ sombre: true, floue: false })).toMatch(/sombre/i)
    expect(messageQualite({ sombre: false, floue: true })).toMatch(/floue/i)
    expect(messageQualite({ sombre: true, floue: true })).toMatch(/sombre et floue/i)
  })
})
