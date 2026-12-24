// Nouveau fichier car : défauts du tour 2 (réouverture, rechargement, hors réseau), avec de vraies files doublées.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { render, screen, within, waitFor, fireEvent, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FinDeJournee from './FinDeJournee'
import { journeeTermineeIci } from './etatJournee'
import { readCache } from '../../offlinesync/readCache'
import { ConfirmContext } from '../../../providers/confirm-context'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

const h = vi.hoisted(() => ({
  ops: [], photos: [], abonnes: new Set(), envois: {},
  api: {
    noterMuet: vi.fn(), retourDepotMuet: vi.fn(), getPhotosClient: vi.fn(), choisirPhotosClient: vi.fn(),
    getHistoriqueMuet: vi.fn(), getPhotos: vi.fn(),
  },
  horsFile: vi.fn(),
}))

vi.mock('../../../api/installationsApi', () => ({ default: h.api }))
vi.mock('../offline/fieldOutbox', () => ({
  FIELD_OPS: { RETOUR: 'intervention.retour' }, BINARY_OPS: { PHOTO_INTERVENTION: 'photo', MOT_POUR_DEMAIN: 'mot' },
  laisserMot: ({ chantier, corps, cle }) => h.api.noterMuet(chantier, corps, cle), filerMot: async () => {},
  filerChoixPhotos: async () => {}, oublierChoixPhotos: async () => {},
  fieldOutbox: { pending: async () => h.ops }, binaryOutbox: { pending: async () => h.photos },
  withOfflineFallback: (appel) => h.horsFile(appel),
}))
vi.mock('../../../lib/offlineOutbox', async (original) => ({
  ...(await original()),
  onOfflineOutboxChange: (f) => { h.abonnes.add(f); return () => h.abonnes.delete(f) },
}))
vi.mock('../offline/useFieldOutbox', () => ({ useFieldOutbox: () => ({ failed: [], pending: 0, pendingPhotos: 0, online: false, ...h.envois }) }))
vi.mock('../InterventionFieldExecution', () => ({
  envoyerPhoto: async (id, f, s, { apresEnvoi }) => { apresEnvoi(); return true }, PreparationPanel: () => null, ImageChantier: () => null,
}))

const MAINTENANT = new Date('2026-03-10T14:00:00Z')
const JOUR = '2026-03-10'
const base = reponseContrat('installations', 'ma_tournee_journee', 'exemple').data.stops[0]
// Jour intermédiaire (2 sur 4) sans retour servi : le cas « retour encore en file ».
const arret = (extra = {}) => ({
  ...base, installation: 12, statut: 'sur_site', retour_depot_le: null, depart_depot_le: null, arrivee_site_le: null,
  jour_chantier: { n: 2, total: 4 }, bilan_du_jour: { ...base.bilan_du_jour, duree_sur_site_min: null }, ...extra,
})
const confirmer = vi.fn()
const ouvrir = (stop, props = {}) => render(
  <ConfirmContext.Provider value={confirmer}>
    <FinDeJournee stop={stop} date={JOUR} onRetour={() => {}} {...props} />
  </ConfirmContext.Provider>,
)
const champ = () => screen.queryByLabelText("Note pour l'équipe de demain")
const terminer = () => userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
const vider = () => act(async () => { h.ops = []; h.photos = []; h.abonnes.forEach((f) => f()) })
const enFile = (stop) => async () => {
  h.ops = [{ op_type: 'intervention.retour', payload: { intervention: stop.id } }]
  return { queued: true }
}

beforeEach(async () => {
  await readCache.vider()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(MAINTENANT)
  vi.clearAllMocks()
  localStorage.clear()
  Object.assign(h, { ops: [], photos: [], envois: {} })
  confirmer.mockResolvedValue(true)
  h.horsFile.mockImplementation((appel) => appel().then((data) => ({ queued: false, data })))
  h.api.noterMuet.mockResolvedValue({ data: {} })
  h.api.retourDepotMuet.mockResolvedValue({ data: {} })
  for (const nom of ['getPhotosClient', 'getPhotos']) h.api[nom].mockRejectedValue(new Error('non servi'))
  h.api.getHistoriqueMuet.mockResolvedValue({ data: [] })
})
afterEach(() => { vi.useRealTimers() })

describe('FinDeJournee — tour 2', () => {
  it('la journée terminée est notée sur le téléphone, avec le mot parti', async () => {
    const stop = arret()
    ouvrir(stop)
    await userEvent.type(champ(), 'Prévoir 2 rails.')
    await terminer()
    await waitFor(() => expect(journeeTermineeIci(stop)).toMatchObject({ mot: 'Prévoir 2 rails.' }))
  })

  it('retour refusé : rien n’est noté', async () => {
    h.horsFile.mockRejectedValue({ response: { status: 409, data: { detail: 'Refusé.' } } })
    const stop = arret()
    ouvrir(stop)
    await terminer()
    expect(await screen.findByText(/Retour au dépôt non enregistré/)).toBeInTheDocument()
    expect(journeeTermineeIci(stop)).toBeNull()
  })

  it('confirmation annulée : ni mot, ni retour ; le texte dit ce qui se passe', async () => {
    confirmer.mockResolvedValue(false)
    ouvrir(arret())
    await userEvent.type(champ(), 'Reste la toiture.')
    await terminer()
    const { description } = confirmer.mock.calls[0][0]
    expect(description).toMatch(/retour au dépôt est noté.*position n’est plus relevée.*mot pour demain part avec/)
    expect(h.api.noterMuet).not.toHaveBeenCalled()
    expect(h.api.retourDepotMuet).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /Terminer la journée/ })).toBeEnabled()
  })

  it('réouverture, retour encore en file : terminée « en attente », le mot relu ; file vidée : « envoyée »', async () => {
    const stop = arret()
    h.horsFile.mockImplementation(enFile(stop))
    const premier = ouvrir(stop)
    await userEvent.type(champ(), 'Voir le coffret.')
    await terminer()
    await screen.findByText(/Journée terminée.*Gardé sur le téléphone/)
    premier.unmount()

    ouvrir(stop)
    expect(screen.getByRole('button', { name: /Journée terminée/ })).toBeDisabled()
    expect(await screen.findByText(/Journée terminée à \d\d:\d\d\. Gardé sur le téléphone/)).toBeInTheDocument()
    expect(screen.getByText(/Mot laissé pour demain/)).toHaveTextContent('Voir le coffret.')
    await vider()
    expect(await screen.findByText(/Journée terminée, envoyée/)).toBeInTheDocument()
  })

  it('brouillon : Retour ou rechargement le rend, un autre jour non', async () => {
    const stop = arret()
    ouvrir(stop).unmount()
    const premier = ouvrir(stop)
    await userEvent.type(champ(), 'Échelle à rapporter.')
    premier.unmount()
    const second = ouvrir(stop)
    expect(champ()).toHaveValue('Échelle à rapporter.')
    second.unmount()
    ouvrir(stop, { date: '2026-03-11' })
    expect(champ()).toHaveValue('')
  })

  it('mot refusé par le serveur : le brouillon reste, l’écran le dit, le geste l’envoie même journée finie', async () => {
    const stop = arret()
    h.api.noterMuet.mockRejectedValue({ response: { status: 503, data: {} } })
    h.horsFile.mockImplementation(enFile(stop))
    const premier = ouvrir(stop)
    await userEvent.type(champ(), 'Manque un connecteur.')
    await terminer()
    await screen.findByText(/Mot gardé sur ce téléphone, pas encore envoyé/)
    premier.unmount()

    ouvrir(stop)
    expect(champ()).toHaveValue('Manque un connecteur.')
    h.api.noterMuet.mockResolvedValue({ data: {} })
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer le mot' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Envoyer le mot' })).not.toBeInTheDocument())
    expect(h.api.noterMuet).toHaveBeenLastCalledWith(12, 'Un mot pour demain : Manque un connecteur.', expect.any(String))
    // Le même texte réessayé garde sa clé : un premier essai déjà écrit n'est pas doublé.
    expect(new Set(h.api.noterMuet.mock.calls.map((c) => c[2])).size).toBe(1)
    expect(localStorage.getItem(`taqinor.fin-mot.${stop.id}`)).toBeNull()
    expect(journeeTermineeIci(stop)).toMatchObject({ mot: 'Manque un connecteur.' })
  })

  it('l’ordre des photos choisies survit au rechargement, sans rappeler une photo retirée du choix', async () => {
    const lot = (choisies) => ({ data: {
      max: 3, peut_choisir: true,
      photos: [3, 2, 1].map((id) => ({ id, url: '', creneau: `vue_${id}`, etat: choisies.includes(id) ? 'choisie' : null })),
    } })
    h.api.getPhotosClient.mockResolvedValue(lot([]))
    h.api.choisirPhotosClient.mockResolvedValue({ data: {} })
    const premier = ouvrir(arret())
    for (const [n, rang] of [[1, 'en premier'], [3, 'en deuxième'], [2, 'en troisième']]) {
      await userEvent.click(await screen.findByRole('button', { name: `Photo Vue ${n}, pas choisie` }))
      await screen.findByRole('button', { name: `Photo Vue ${n}, choisie ${rang}` })
    }
    premier.unmount()
    // Le serveur rend le choix sans ordre, et la photo 3 n'y est plus.
    h.api.getPhotosClient.mockResolvedValue(lot([2, 1]))
    ouvrir(arret())
    expect(await screen.findByRole('button', { name: 'Photo Vue 1, choisie en premier' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Photo Vue 2, choisie en deuxième' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Photo Vue 3, pas choisie' })).toBeInTheDocument()
  })

  it('le compte de photos suit la file, et la journée est relue quand elle se vide', async () => {
    const stop = arret()
    h.photos = [{ op_type: 'photo', meta: { intervention: stop.id, slot: 'cablage' } }]
    const onTerminee = vi.fn()
    ouvrir(stop, { onTerminee })
    const auj = screen.getByRole('region', { name: "Aujourd'hui" })
    expect(await within(auj).findByText(String(stop.bilan_du_jour.photos + 1))).toBeInTheDocument()
    await vider()
    await waitFor(() => expect(onTerminee).toHaveBeenCalledWith(null))
  })

  it('photo du chantier nettoyé prise ici : la journée est relue', async () => {
    const onTerminee = vi.fn()
    const stop = arret()
    ouvrir({ ...stop, bilan_du_jour: { ...stop.bilan_du_jour, chantier_nettoye: false } }, { onTerminee })
    fireEvent.change(screen.getByLabelText('Photo du chantier nettoyé'), { target: { files: [new File(['x'], 'p.jpg')] } })
    await waitFor(() => expect(onTerminee).toHaveBeenCalledWith(null))
  })

  it.each([
    ['arrivée il y a 90 min', '2026-03-10T12:30:00Z', true],
    ['arrivée la veille', '2026-03-09T12:30:00Z', false],
    ['arrivée dans le futur', '2026-03-10T15:00:00Z', false],
    ['aucune arrivée', null, false],
  ])('durée avant le retour, %s', (_, arrivee, dite) => {
    ouvrir(arret({ arrivee_site_le: arrivee }))
    const auj = screen.getByRole('region', { name: "Aujourd'hui" })
    if (dite) expect(within(auj).getByText('sur site').parentElement).toHaveTextContent('1 h 30')
    else expect(within(auj).queryByText('sur site')).not.toBeInTheDocument()
  })

  it.each([[1, '1 envoi partira dès'], [2, '2 envois partiront dès']])('%i en file : %s', (n, texte) => {
    h.envois = { pending: n }
    ouvrir(arret())
    expect(screen.getByRole('status')).toHaveTextContent(texte)
  })

  it('noms de photos : « nettoyé » garde son accent, « avant » reste entier et le nom complet est dit', async () => {
    h.api.getPhotosClient.mockResolvedValue({ data: {
      peut_choisir: true, photos: ['chantier_nettoye', 'tableau_electrique_avant'].map((creneau, id) => ({ id, url: '', creneau })),
    } })
    ouvrir(arret())
    expect(await screen.findByRole('button', { name: 'Photo Chantier nettoyé, pas choisie' })).toBeInTheDocument()
    const longue = screen.getByRole('button', { name: 'Photo Tableau electrique avant, pas choisie' })
    expect(longue.querySelector('.ch-fin__moment')).toHaveTextContent(/^avant$/)
  })

  it('la pastille du nom tient sur une ligne de 22 px', () => {
    const css = readFileSync('src/styles/chantiers/69-fin-de-journee.css', 'utf8')
    const regle = /\.ch-fin__photo-nom \{([^}]*)\}/.exec(css)[1]
    expect(regle).toContain('height: 22px')
    expect(regle).toContain('white-space: nowrap')
    expect(css).not.toContain('data-long') // plus de variante sur deux lignes
  })
})
