import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

/* ============================================================================
   CALX38 — TÉLÉVERSER UNE PHOTO DE SITE.
   ----------------------------------------------------------------------------
   Deux invariants du « Done » de la tâche : genre ou date absents refusent le
   dépôt AVANT tout envoi réseau, chacun pointant SON champ (jamais un refus
   générique) ; après un dépôt réussi, l'état vide disparaît et la photo
   déposée est immédiatement sélectionnable pour le calage.

   Même patron de double Leaflet que `photo_site_calage.test.jsx` (CAL53) :
   jsdom ne fournit ni tuiles ni géométrie de carte, et ce fichier ne teste
   PAS le calage lui-même — seulement le dépôt, en tête du panneau.
   ========================================================================== */

const photos = vi.fn()
const get = vi.fn()
const calerPhoto = vi.fn()
const ajouterPhoto = vi.fn()
vi.mock('../../../api/calepinageApi', async () => (await import('../../../test/fixtures/calepinageApiMock'))
  .apiCalepinages({ photos, get, calerPhoto, ajouterPhoto }))

vi.mock('leaflet', async () => (await import('./leafletFauxMock')).leafletFauxMock())
vi.mock('leaflet/dist/leaflet.css', () => ({}))

const { default: PhotoSiteCalage } = await import('../PhotoSiteCalage')
const { anciennesEnFile, compterEnAttente, deposerOuMettreEnFile, rejouerFile, genresEnAttente, mettreReleveEnFile, rejouerReleve } = await import('../fileEnvoiPhotos')
const { createBinaryOutboxStore } = await import('../../../lib/offlineStore')
const { store } = await import('../../../store')
const { setCredentials, logout } = await import('../../auth/store/authSlice')

const PHOTO_NEUVE = {
  id: 5, genre: 'drone', legende: '', filename: 'photo.png',
  url: 'https://minio/photo-5.png', calage: null,
}

const fichierPNG = () => new File(['contenu'], 'photo.png', { type: 'image/png' })

const rendre = () => render(
  <MemoryRouter initialEntries={['/calepinage/9/photos']}>
    <PhotoSiteCalage calepinageId={9} />
  </MemoryRouter>,
)

const choisirGenre = async (libelle) => {
  fireEvent.click(screen.getByTestId('cal-photo-depot-genre'))
  fireEvent.click(await screen.findByRole('option', { name: libelle }))
}

beforeEach(() => {
  vi.clearAllMocks()
  // Revue ACAL1949 — la file n'appartient qu'à un utilisateur CONNECTÉ : sans session, rien n'y est rejoué.
  store.dispatch(setCredentials({ user: { id: 1 } }))
  get.mockResolvedValue({ data: { contexte_geographique: null } })
})
afterEach(() => { cleanup() })

describe('CALX38 — genre et date sont OBLIGATOIRES avant tout envoi', () => {
  it('les deux absents : refus AVANT envoi, chacun pointe SON champ', async () => {
    photos.mockResolvedValue({ data: { photos: [] } })
    rendre()
    await screen.findByTestId('cal-photo-calage-vide')

    fireEvent.change(screen.getByTestId('cal-photo-depot-fichier'),
      { target: { files: [fichierPNG()] } })

    expect(await screen.findByTestId('cal-photo-depot-erreur-genre'))
      .toHaveTextContent('obligatoire')
    expect(screen.getByTestId('cal-photo-depot-erreur-date')).toHaveTextContent('obligatoire')
    expect(ajouterPhoto).not.toHaveBeenCalled()
  })

  it('date seule absente : SEUL son champ est pointé', async () => {
    photos.mockResolvedValue({ data: { photos: [] } })
    rendre()
    await screen.findByTestId('cal-photo-calage-vide')
    await choisirGenre('Drone')

    fireEvent.change(screen.getByTestId('cal-photo-depot-fichier'),
      { target: { files: [fichierPNG()] } })

    expect(await screen.findByTestId('cal-photo-depot-erreur-date')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-photo-depot-erreur-genre')).not.toBeInTheDocument()
    expect(ajouterPhoto).not.toHaveBeenCalled()
  })
})

describe('CALX38 — un dépôt réussi', () => {
  it('l’état vide disparaît et la photo devient sélectionnable pour le calage', async () => {
    photos.mockResolvedValueOnce({ data: { photos: [] } })
    ajouterPhoto.mockResolvedValue({ data: { photo: PHOTO_NEUVE, photos: [PHOTO_NEUVE] } })
    rendre()
    await screen.findByTestId('cal-photo-calage-vide')

    await choisirGenre('Drone')
    fireEvent.change(screen.getByTestId('cal-photo-depot-date'), { target: { value: '2026-09-20' } })

    photos.mockResolvedValueOnce({ data: { photos: [PHOTO_NEUVE] } })
    fireEvent.change(screen.getByTestId('cal-photo-depot-fichier'),
      { target: { files: [fichierPNG()] } })

    await waitFor(() => expect(ajouterPhoto).toHaveBeenCalledTimes(1))
    const [idArg, corpsArg] = ajouterPhoto.mock.calls[0]
    expect(idArg).toBe(9)
    expect(corpsArg.get('genre')).toBe('drone')
    expect(corpsArg.get('prise_le')).toBe('2026-09-20')
    expect(corpsArg.get('photo')).toBeTruthy()

    await waitFor(() => expect(screen.queryByTestId('cal-photo-calage-vide')).not.toBeInTheDocument())
    expect(screen.getByTestId('cal-photo-calage-select')).toBeInTheDocument()
  })

  it('un refus SERVEUR (champ nommé) s’affiche sous le bon champ', async () => {
    photos.mockResolvedValue({ data: { photos: [] } })
    ajouterPhoto.mockRejectedValue({ response: { data: { photo: "Ce fichier n'est pas une image." } } })
    rendre()
    await screen.findByTestId('cal-photo-calage-vide')

    await choisirGenre('Oblique (aérienne)')
    fireEvent.change(screen.getByTestId('cal-photo-depot-date'), { target: { value: '2026-09-20' } })
    fireEvent.change(screen.getByTestId('cal-photo-depot-fichier'),
      { target: { files: [fichierPNG()] } })

    expect(await screen.findByTestId('cal-photo-depot-erreur-photo'))
      .toHaveTextContent("n'est pas une image")
  })
})

describe('ACAL892 — photo déposée hors ligne : gardée sur l’appareil, envoyée au retour du réseau', () => {
  let enLigne
  const remplir = async () => {
    await choisirGenre('Drone')
    fireEvent.change(screen.getByTestId('cal-photo-depot-date'), { target: { value: '2026-09-20' } })
    fireEvent.change(screen.getByTestId('cal-photo-depot-fichier'), { target: { files: [fichierPNG()] } })
  }
  const retourReseau = () => { enLigne.mockReturnValue(true); window.dispatchEvent(new Event('online')) }

  beforeEach(() => {
    photos.mockResolvedValue({ data: { photos: [] } })
    enLigne = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  })
  afterEach(async () => {
    enLigne.mockReturnValue(true)
    ajouterPhoto.mockReset()
    ajouterPhoto.mockResolvedValue({ data: { photo: PHOTO_NEUVE, photos: [PHOTO_NEUVE] } })
    await rejouerFile(9) // vide la file partagée du module entre deux cas
    enLigne.mockRestore()
  })

  it('hors ligne ⇒ photo en file, message et compte 1 ; au retour du réseau ⇒ envoi, compte 0, « Photo envoyée »', async () => {
    rendre()
    await screen.findByTestId('cal-photo-calage-vide')
    await remplir()

    const etat = await screen.findByTestId('acal892-file-attente')
    expect(etat).toHaveTextContent('Photo gardée sur cet appareil : elle partira dès le retour du réseau.')
    expect(etat).toHaveTextContent('1 photo en attente d’envoi')
    expect(ajouterPhoto).not.toHaveBeenCalled()

    ajouterPhoto.mockResolvedValue({ data: { photo: PHOTO_NEUVE, photos: [PHOTO_NEUVE] } })
    retourReseau()
    await waitFor(() => expect(ajouterPhoto).toHaveBeenCalledTimes(1))
    const [id, corps] = ajouterPhoto.mock.calls[0]
    expect(id).toBe(9)
    expect(corps.get('genre')).toBe('drone')
    expect(corps.get('prise_le')).toBe('2026-09-20')
    await waitFor(() => expect(screen.getByTestId('acal892-file-attente')).toHaveTextContent('Photo envoyée.'))
    expect(screen.getByTestId('acal892-file-attente')).not.toHaveTextContent('en attente')
    expect(await rejouerFile(9)).toMatchObject({ envoyees: 0, restantes: 0 })
  })

  it('le compte survit au rechargement de l’écran (relu dans la file)', async () => {
    rendre()
    await screen.findByTestId('cal-photo-calage-vide')
    await remplir()
    await screen.findByTestId('acal892-file-attente')
    cleanup()
    rendre()
    expect(await screen.findByTestId('acal892-file-attente')).toHaveTextContent('1 photo en attente d’envoi')
    expect(await genresEnAttente(9)).toEqual(['drone']) // T4-X8-003 — le genre gardé se relit aussi (le relevé au téléphone le montre)
  })

  it('refus serveur (400) au retour du réseau ⇒ retirée de la file, champ nommé', async () => {
    rendre()
    await screen.findByTestId('cal-photo-calage-vide')
    await remplir()
    await screen.findByTestId('acal892-file-attente')
    ajouterPhoto.mockRejectedValue({ response: { status: 400, data: { genre: 'Genre inconnu.' } } })
    retourReseau()
    await waitFor(() => expect(screen.getByTestId('acal892-file-attente')).toHaveTextContent('Photo refusée par le serveur : Genre inconnu.'))
    expect(screen.getByTestId('acal892-file-attente').textContent).not.toMatch(/\(genre/)
    expect(screen.getByTestId('acal892-file-attente')).not.toHaveTextContent('en attente')
    expect(await rejouerFile(9)).toMatchObject({ restantes: 0 })
  })

  it('en ligne mais coupure pendant l’envoi (aucune réponse) ⇒ photo en file ; en ligne normal ⇒ inchangé', async () => {
    enLigne.mockReturnValue(true)
    ajouterPhoto.mockRejectedValueOnce(new Error('Network Error'))
    rendre()
    await screen.findByTestId('cal-photo-calage-vide')
    await remplir()
    expect(await screen.findByTestId('acal892-file-attente')).toHaveTextContent('Photo gardée sur cet appareil')
    expect(ajouterPhoto).toHaveBeenCalledTimes(1)
  })

  it('réponse perdue après le dépôt ⇒ la photo en file porte la clé du premier envoi, et son rejeu repart avec CETTE clé', async () => {
    enLigne.mockReturnValue(true)
    // Le serveur a rangé la photo, mais la réponse n'arrive pas : pour l'écran, c'est une coupure.
    ajouterPhoto.mockRejectedValueOnce(new Error('Network Error'))
    const champs = { genre: 'drone', prise_le: '2026-09-20', legende: 'Vol du matin' }
    expect(await deposerOuMettreEnFile(9, fichierPNG(), champs)).toEqual({ enFile: true })
    expect(await compterEnAttente(9)).toBe(1)

    ajouterPhoto.mockResolvedValueOnce({ data: { photo: PHOTO_NEUVE, photos: [PHOTO_NEUVE] } }) // la réponse mémorisée
    expect(await rejouerFile(9)).toMatchObject({ envoyees: 1, refusees: [], restantes: 0 })
    expect(ajouterPhoto).toHaveBeenCalledTimes(2)
    const [premier, rejeu] = ajouterPhoto.mock.calls
    expect(premier[2].idempotencyKey).toEqual(expect.any(String))
    expect(rejeu[2].idempotencyKey).toBe(premier[2].idempotencyKey)
    // Même corps aux deux envois (l'empreinte serveur porte les champs, le nom, la taille et le contenu).
    for (const nom of ['genre', 'prise_le', 'legende']) expect(rejeu[1].get(nom)).toBe(premier[1].get(nom))
    expect(rejeu[1].get('photo').name).toBe(premier[1].get('photo').name)
    expect(rejeu[1].get('photo').size).toBe(premier[1].get('photo').size)
  })

  it('Lot 69 — une photo restée plus de 20 h en file est dite « ancienne » au rejeu (rien n’est bloqué) ; une récente non', async () => {
    enLigne.mockReturnValue(true)
    const champs = { genre: 'drone', prise_le: '2026-09-20' }
    ajouterPhoto.mockRejectedValueOnce(new Error('Network Error'))
    await deposerOuMettreEnFile(9, fichierPNG(), champs)
    ajouterPhoto.mockResolvedValueOnce({ data: { photo: PHOTO_NEUVE, photos: [PHOTO_NEUVE] } })
    expect(await rejouerFile(9)).toMatchObject({ envoyees: 1, anciennes: [] })

    ajouterPhoto.mockRejectedValueOnce(new Error('Network Error'))
    await deposerOuMettreEnFile(9, fichierPNG(), champs)
    const reel = Date.now()
    const horloge = vi.spyOn(Date, 'now').mockReturnValue(reel + 21 * 3600 * 1000)
    try {
      ajouterPhoto.mockResolvedValueOnce({ data: { photo: PHOTO_NEUVE, photos: [PHOTO_NEUVE] } })
      expect(await rejouerFile(9)).toMatchObject({ envoyees: 1, anciennes: ['drone'], restantes: 0 })
    } finally { horloge.mockRestore() }
  })

  it('Lot 69 — un relevé resté plus de 20 h en file est dit « ancien » au rejeu', async () => {
    const corps = { releve_le: '2026-09-20', chaines: [] }
    await mettreReleveEnFile(9, { corps, releveId: null, cle: 'cle-releve-ancien' })
    const enregistrerReleve = vi.fn().mockResolvedValue({ data: { releve: { id: 4 } } })
    const { default: api } = await import('../../../api/calepinageApi')
    api.calepinages.enregistrerReleve = enregistrerReleve
    const horloge = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 21 * 3600 * 1000)
    try {
      expect(await rejouerReleve(9)).toMatchObject({ envoye: true, ancien: true, restantes: 0 })
    } finally { horloge.mockRestore() }
    expect(enregistrerReleve.mock.calls[0][2]).toEqual({ idempotencyKey: 'cle-releve-ancien' })
  })

  describe('un seul vidage de la file à la fois', () => {
    const PRISE = { data: { photo: PHOTO_NEUVE, photos: [PHOTO_NEUVE] } }
    const garderUnePhoto = async () => {
      await deposerOuMettreEnFile(9, fichierPNG(), { genre: 'drone', prise_le: '2026-09-20' }) // hors ligne : en file
      expect(await compterEnAttente(9)).toBe(1)
      enLigne.mockReturnValue(true)
    }
    const envoiSuspendu = () => {
      const suspendu = {}
      ajouterPhoto.mockImplementationOnce(() => new Promise((resoudre) => { suspendu.liberer = resoudre }))
      return suspendu
    }

    it('deux vidages lancés ensemble dans la page ⇒ un seul envoi, la même réponse pour les deux', async () => {
      await garderUnePhoto()
      const suspendu = envoiSuspendu()
      const premier = rejouerFile(9)
      const second = rejouerFile(9)
      await waitFor(() => expect(ajouterPhoto).toHaveBeenCalledTimes(1))
      suspendu.liberer(PRISE)
      const [a, b] = await Promise.all([premier, second])
      expect(a).toEqual({ envoyees: 1, refusees: [], anciennes: [], restantes: 0 })
      expect(b).toBe(a)
      expect(ajouterPhoto).toHaveBeenCalledTimes(1)
    })

    it('sous le verrou du navigateur (autre onglet, autre écran) : le second vidage attend et ne renvoie rien', async () => {
      const demandes = []
      const chaines = new Map()
      Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: (nom, travail) => {
        demandes.push(nom)
        const tour = (chaines.get(nom) ?? Promise.resolve()).then(() => travail())
        chaines.set(nom, tour.catch(() => {}))
        return tour
      } } })
      try {
        await garderUnePhoto()
        const suspendu = envoiSuspendu()
        const dUnOnglet = rejouerFile(9)
        const dUnAutre = rejouerFile(null) // toutes les photos gardées : une autre entrée, le même verrou
        await waitFor(() => expect(ajouterPhoto).toHaveBeenCalledTimes(1))
        suspendu.liberer(PRISE)
        expect(await dUnOnglet).toEqual({ envoyees: 1, refusees: [], anciennes: [], restantes: 0 })
        expect(await dUnAutre).toEqual({ envoyees: 0, refusees: [], anciennes: [], restantes: 0 })
        expect(ajouterPhoto).toHaveBeenCalledTimes(1)
        expect(demandes.filter((nom) => nom === 'taqinor-envoi-photos-calepinage')).toHaveLength(2)
      } finally {
        delete navigator.locks
      }
    })

    it('l’écran monté puis le retour du réseau pendant l’envoi ⇒ la photo part une seule fois', async () => {
      await garderUnePhoto()
      const suspendu = envoiSuspendu()
      rendre() // le montage vide la file
      await waitFor(() => expect(ajouterPhoto).toHaveBeenCalledTimes(1))
      window.dispatchEvent(new Event('online'))
      window.dispatchEvent(new Event('online'))
      suspendu.liberer(PRISE)
      await waitFor(() => expect(screen.getByTestId('acal892-file-attente')).toHaveTextContent('Photo envoyée.'))
      expect(await compterEnAttente(9)).toBe(0)
      expect(ajouterPhoto).toHaveBeenCalledTimes(1)
    })
  })

  it('deux dépôts distincts ⇒ deux clés distinctes (une clé ne sert qu’à UNE photo)', async () => {
    enLigne.mockReturnValue(true)
    ajouterPhoto.mockResolvedValue({ data: { photo: PHOTO_NEUVE, photos: [PHOTO_NEUVE] } })
    await deposerOuMettreEnFile(9, fichierPNG(), { genre: 'drone', prise_le: '2026-09-20' })
    await deposerOuMettreEnFile(9, fichierPNG(), { genre: 'sol', prise_le: '2026-09-20' })
    const [a, b] = ajouterPhoto.mock.calls.map((appel) => appel[2].idempotencyKey)
    expect(a).not.toBe(b)
  })

  describe('revue ACAL1949 (point 4) — une photo gardée appartient à SON utilisateur', () => {
    const viderLaFile = async () => { await createBinaryOutboxStore().store.save([]) }
    afterEach(viderLaFile)
    const garderSansUtilisateur = async () => {
      store.dispatch(logout()) // la forme d'une photo gardée avant la mise à jour : aucun utilisateur noté
      expect(await deposerOuMettreEnFile(9, fichierPNG(), { genre: 'drone', prise_le: '2026-09-20' })).toEqual({ enFile: true })
      store.dispatch(setCredentials({ user: { id: 1 } }))
    }

    it('photo de A, connexion de B : ni comptée ni envoyée ; A reconnecté : envoyée', async () => {
      rendre()
      await screen.findByTestId('cal-photo-calage-vide')
      await remplir()
      await screen.findByTestId('acal892-file-attente')
      cleanup()
      store.dispatch(setCredentials({ user: { id: 2 } }))
      enLigne.mockReturnValue(true)
      expect(await compterEnAttente(9)).toBe(0)
      expect(await genresEnAttente(9)).toEqual([])
      expect(await rejouerFile(9)).toEqual({ envoyees: 0, refusees: [], anciennes: [], restantes: 0 })
      expect(ajouterPhoto).not.toHaveBeenCalled()

      store.dispatch(setCredentials({ user: { id: 1 } }))
      ajouterPhoto.mockResolvedValue({ data: { photo: PHOTO_NEUVE, photos: [PHOTO_NEUVE] } })
      expect(await rejouerFile(9)).toEqual({ envoyees: 1, refusees: [], anciennes: [], restantes: 0 })
      expect(ajouterPhoto).toHaveBeenCalledTimes(1)
    })

    it('photo gardée avant la règle : montrée, jamais envoyée seule ; « Envoyer sous mon compte » l’envoie', async () => {
      await garderSansUtilisateur()
      enLigne.mockReturnValue(true)
      ajouterPhoto.mockResolvedValue({ data: { photo: PHOTO_NEUVE, photos: [PHOTO_NEUVE] } })
      rendre()
      expect(await screen.findByTestId('releve-anciennes')).toHaveTextContent('1 photo gardée avant la mise à jour — à vérifier')
      expect(ajouterPhoto).not.toHaveBeenCalled()
      fireEvent.click(screen.getByTestId('releve-anciennes-envoyer'))
      await waitFor(() => expect(ajouterPhoto).toHaveBeenCalledTimes(1))
      expect(ajouterPhoto.mock.calls[0][1].get('genre')).toBe('drone')
      await waitFor(() => expect(screen.queryByTestId('releve-anciennes')).toBeNull())
    })

    it('photo gardée avant la règle : « Supprimer » la retire sans rien envoyer', async () => {
      await garderSansUtilisateur()
      enLigne.mockReturnValue(true)
      rendre()
      await screen.findByTestId('releve-anciennes')
      fireEvent.click(screen.getByTestId('releve-anciennes-supprimer'))
      await waitFor(() => expect(screen.queryByTestId('releve-anciennes')).toBeNull())
      expect(await anciennesEnFile(9)).toEqual({ releve: false, photos: 0 })
      expect(ajouterPhoto).not.toHaveBeenCalled()
    })
  })
})
