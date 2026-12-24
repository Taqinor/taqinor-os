// Nouveau fichier car : défauts du tour 3 (choix sans réseau, carte des photos, bandeau, heure du pied, forme).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { render, screen, within, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FinDeJournee from './FinDeJournee'
import { readCache } from '../../offlinesync/readCache'
import { suivreEnvoi } from '../offline/envoisEnCours'
import { ConfirmContext } from '../../../providers/confirm-context'
import { noterMotEnvoye } from './etatJournee'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

const h = vi.hoisted(() => ({
  ops: [], photos: [], abonnes: new Set(), envois: {},
  api: {
    noterMuet: vi.fn(), retourDepotMuet: vi.fn(), getPhotosClient: vi.fn(), choisirPhotosClient: vi.fn(),
    getHistoriqueMuet: vi.fn(), getPhotos: vi.fn(),
  },
  horsFile: vi.fn(), filerMot: vi.fn(), filer: vi.fn(), oublier: vi.fn(),
}))

vi.mock('../../../api/installationsApi', () => ({ default: h.api }))
vi.mock('../offline/fieldOutbox', () => ({
  FIELD_OPS: { RETOUR: 'intervention.retour' },
  BINARY_OPS: { PHOTO_INTERVENTION: 'photo', CHOIX_PHOTOS_CLIENT: 'choix', MOT_POUR_DEMAIN: 'mot' },
  laisserMot: ({ chantier, corps }) => h.api.noterMuet(chantier, corps), filerMot: h.filerMot,
  fieldOutbox: { pending: async () => h.ops }, binaryOutbox: { pending: async () => h.photos },
  withOfflineFallback: (appel) => h.horsFile(appel),
  filerChoixPhotos: h.filer, oublierChoixPhotos: h.oublier,
}))
vi.mock('../../../lib/offlineOutbox', async (original) => ({
  ...(await original()),
  onOfflineOutboxChange: (f) => { h.abonnes.add(f); return () => h.abonnes.delete(f) },
}))
vi.mock('../offline/useFieldOutbox', async () => {
  const { useEnvoisEnCours } = await import('../offline/envoisEnCours')
  return {
    useFieldOutbox: () => {
      const enCours = useEnvoisEnCours()
      return { failed: [], pending: 0, pendingPhotos: 0, online: false, enCours, ...h.envois }
    },
  }
})
vi.mock('../InterventionFieldExecution', () => ({
  envoyerPhoto: async () => true, PreparationPanel: () => null, ImageChantier: () => null,
}))

const JOUR = '2026-03-10'
const base = reponseContrat('installations', 'ma_tournee_journee', 'exemple').data.stops[0]
const arret = (extra = {}) => ({
  ...base, installation: 12, statut: 'sur_site', retour_depot_le: null, depart_depot_le: null, arrivee_site_le: null,
  jour_chantier: { n: 2, total: 4 }, bilan_du_jour: { ...base.bilan_du_jour, duree_sur_site_min: null }, ...extra,
})
const lot = (choisies = [], creneaux = ['coffret', 'cablage', 'compteur', 'toiture_avant']) => ({
  max: 3, peut_choisir: true,
  photos: creneaux.map((creneau, i) => ({ id: i + 1, url: `/p/${i + 1}`, creneau, etat: choisies.includes(i + 1) ? 'choisie' : null })),
})
const confirmer = vi.fn()
const ouvrir = (stop = arret()) => render(
  <ConfirmContext.Provider value={confirmer}>
    <FinDeJournee stop={stop} date={JOUR} onRetour={() => {}} />
  </ConfirmContext.Provider>,
)
const reseau = () => Object.assign(new Error('Network Error'), { response: undefined })
const bloc = () => screen.findByRole('region', { name: 'Photos pour le client' })
const bandeau = () => document.querySelector('.ch-fin__etat')
const pied = () => document.querySelector('.ch-fin__pied')
const champ = () => screen.getByLabelText("Note pour l'équipe de demain")
const appuyer = async (nom) => userEvent.click(await screen.findByRole('button', { name: nom }))
const changerFile = () => act(async () => { h.abonnes.forEach((f) => f()) })
const enFileChoix = (stop, ids) => ({ client_op_id: 'c1', op_type: 'choix', meta: { intervention: stop.id, photos: ids } })

beforeEach(async () => {
  await readCache.vider()
  vi.clearAllMocks()
  localStorage.clear()
  Object.assign(h, { ops: [], photos: [], envois: {} })
  confirmer.mockResolvedValue(true)
  h.horsFile.mockImplementation((appel) => appel().then((data) => ({ queued: false, data })))
  h.api.getPhotosClient.mockResolvedValue({ data: lot() })
  h.api.getPhotos.mockRejectedValue(reseau())
  h.api.getHistoriqueMuet.mockResolvedValue({ data: [] })
  h.api.retourDepotMuet.mockResolvedValue({ data: {} })
  h.filer.mockImplementation(async (id, ids) => { h.photos = [enFileChoix({ id }, ids)]; h.abonnes.forEach((f) => f()) })
  h.oublier.mockResolvedValue()
})
afterEach(() => vi.useRealTimers())

describe('M1 — choix des photos sans réseau', () => {
  it('sans réponse du serveur, le choix est gardé : compte et rangs avancent, aucune erreur', async () => {
    h.api.choisirPhotosClient.mockRejectedValue(reseau())
    h.envois = { pending: 1 }
    const stop = arret()
    ouvrir(stop)
    await appuyer('Photo Compteur, pas choisie')
    await appuyer('Photo Coffret, pas choisie')
    const b = await bloc()
    expect(h.filer).toHaveBeenLastCalledWith(stop.id, [3, 1])
    expect(within(b).getByText('2 sur 3 choisies')).toBeInTheDocument()
    expect(within(b).getByRole('button', { name: 'Photo Coffret, choisie en deuxième' })).toBeInTheDocument()
    expect(within(b).queryByRole('alert')).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(`taqinor.fin-ordre-photos.${stop.id}`))).toEqual([3, 1])
    await waitFor(() => expect(bandeau()).toHaveTextContent('Votre choix de 2 photos partira'))
  })

  it('refus du serveur : dit, et le choix d’avant revient ; rien n’est mis en file', async () => {
    h.api.choisirPhotosClient.mockRejectedValue(Object.assign(new Error('400'), { response: { status: 400, data: { detail: 'Choix fermé.' } } }))
    ouvrir()
    await appuyer('Photo Coffret, pas choisie')
    const b = await bloc()
    expect(await within(b).findByRole('alert')).toHaveTextContent('Choix non enregistré : Choix fermé.')
    expect(within(b).getByText('0 sur 3 choisies')).toBeInTheDocument()
    expect(h.filer).not.toHaveBeenCalled()
  })

  it('file saturée : le refus est dit et le choix d’avant remis', async () => {
    h.api.choisirPhotosClient.mockRejectedValue(reseau())
    h.filer.mockRejectedValue(new Error('Mémoire du téléphone pleine.'))
    ouvrir()
    await appuyer('Photo Coffret, pas choisie')
    const b = await bloc()
    expect(await within(b).findByRole('alert')).toHaveTextContent('Choix non enregistré : Mémoire du téléphone pleine.')
    expect(within(b).getByText('0 sur 3 choisies')).toBeInTheDocument()
  })

  it('accepté en ligne : le choix gardé plus ancien est oublié, et « Envoi en cours… » pendant l’appel', async () => {
    let finir
    h.envois = { online: true }
    h.api.choisirPhotosClient.mockImplementation(() => new Promise((ok) => { finir = ok }))
    const stop = arret()
    ouvrir(stop)
    await appuyer('Photo Coffret, pas choisie')
    expect(bandeau()).toHaveTextContent('Envoi en cours…')
    await act(async () => finir({ data: lot([1]) }))
    expect(h.oublier).toHaveBeenCalledWith(stop.id)
    expect(bandeau()).toHaveTextContent('Tout est envoyé.')
  })

  it('à l’ouverture le choix en file prime ; la file vidée, le serveur est relu', async () => {
    const stop = arret()
    h.api.getPhotosClient.mockResolvedValue({ data: lot([4]) })
    h.photos = [enFileChoix(stop, [2, 1])]
    h.envois = { pending: 1 }
    ouvrir(stop)
    expect(await screen.findByRole('button', { name: 'Photo Cablage, choisie en premier' })).toBeInTheDocument()
    expect(within(await bloc()).getByText('2 sur 3 choisies')).toBeInTheDocument()
    expect(bandeau()).toHaveTextContent('Votre choix de 2 photos partira dès qu\'il y a du réseau. Rien n’est perdu.')
    h.api.getPhotosClient.mockResolvedValue({ data: lot([1, 2]) })
    h.photos = []
    h.envois = {}
    await changerFile()
    await waitFor(() => expect(h.api.getPhotosClient).toHaveBeenCalledTimes(2))
    expect(await screen.findByRole('button', { name: 'Photo Coffret, choisie en premier' })).toBeInTheDocument()
  })

  it('un autre envoi attend aussi : le bandeau compte des envois', async () => {
    const stop = arret()
    h.photos = [enFileChoix(stop, [2, 1])]
    h.envois = { pending: 2 }
    ouvrir(stop)
    await bloc()
    expect(bandeau()).toHaveTextContent('2 envois partiront')
  })
})

describe('M2 — la carte des photos sans réseau', () => {
  it('rouverte sans réseau : la dernière copie est montrée', async () => {
    h.api.getPhotosClient.mockResolvedValue({ data: lot([1]) })
    const premier = ouvrir()
    await bloc()
    premier.unmount()
    h.api.getPhotosClient.mockRejectedValue(reseau())
    ouvrir()
    expect(within(await bloc()).getByText('1 sur 3 choisies')).toBeInTheDocument()
  })

  it('ni réponse ni copie : la carte reste et le dit, puis se relit au retour du réseau', async () => {
    h.api.getPhotosClient.mockRejectedValue(reseau())
    ouvrir()
    expect(await bloc()).toHaveTextContent(
      'Photos non chargées : pas de réseau, ou serveur injoignable. Elles reviendront avec le réseau.')
    h.api.getPhotosClient.mockResolvedValue({ data: lot() })
    await act(async () => { window.dispatchEvent(new Event('online')) })
    expect(await screen.findByRole('button', { name: 'Photo Coffret, pas choisie' })).toBeInTheDocument()
  })

  it('refus 403 : pas de carte', async () => {
    h.api.getPhotosClient.mockRejectedValue(Object.assign(new Error('403'), { response: { status: 403 } }))
    ouvrir()
    await waitFor(() => expect(h.api.getPhotosClient).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.queryByRole('region', { name: 'Photos pour le client' })).not.toBeInTheDocument()
  })
})

describe('bandeau, fenêtre et pied', () => {
  it('mot écrit non parti : jamais « Tout est envoyé. », et le pied ne le tait pas avec des photos choisies', async () => {
    h.envois = { online: true }
    h.api.getPhotosClient.mockResolvedValue({ data: lot([1]) })
    ouvrir()
    await bloc()
    expect(bandeau()).toHaveTextContent('Tout est envoyé.')
    await userEvent.type(champ(), 'Voir le coffret.')
    expect(bandeau()).toHaveTextContent('Le mot pour demain partira avec « Terminer la journée ».')
    expect(bandeau()).toHaveAttribute('data-etat', 'attente')
    expect(pied()).toHaveTextContent('Le client verra les photos relues par le bureau. Le mot part aussi.')
  })

  it('journée finie, mot non parti : « n’est pas encore envoyé »', async () => {
    h.envois = { online: true }
    localStorage.setItem(`taqinor.fin-mot.${base.id}`, JSON.stringify({ jour: JOUR, texte: 'Voir le coffret.' }))
    ouvrir(arret({ statut: 'terminee', retour_depot_le: '2026-03-10T17:00:00Z' }))
    expect(bandeau()).toHaveTextContent('Le mot pour demain n’est pas encore envoyé.')
  })

  it('un envoi en ligne sans réponse : « Envoi en cours… »', async () => {
    h.envois = { online: true }
    ouvrir()
    let finir
    act(() => { suivreEnvoi(() => new Promise((ok) => { finir = ok })) })
    expect(bandeau()).toHaveTextContent('Envoi en cours…')
    await act(async () => finir())
    expect(bandeau()).toHaveTextContent('Tout est envoyé.')
  })

  it('un retour déjà noté : la fenêtre dit qu’il sera remplacé', async () => {
    confirmer.mockResolvedValue(false)
    ouvrir(arret({ retour_depot_le: '2026-03-10T16:42:00Z', depart_depot_le: '2026-03-10T17:10:00Z' }))
    await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
    expect(confirmer.mock.calls[0][0].description).toMatch(/^Un retour est déjà noté à \d\d:42 : il sera remplacé\. /)
  })

  it('retour en file : le pied garde l’heure du geste', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-03-10T16:42:00Z'))
    const stop = arret()
    h.horsFile.mockImplementation(async () => {
      h.ops = [{ op_type: 'intervention.retour', payload: { intervention: stop.id } }]
      return { queued: true }
    })
    ouvrir(stop)
    await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
    expect(await screen.findByText(/Journée terminée à \d\d:42\. Gardé sur le téléphone/)).toBeInTheDocument()
  })
})

describe('forme', () => {
  it('« Au total » : une seule phrase, « appareils », sans le relevé du jour', () => {
    ouvrir(arret({ bilan_du_jour: { ...base.bilan_du_jour, panneaux_poses: 97, series_jour: 98, series_total: 98 }, series: { total: 222, faits: 98, jour: 98 } }))
    const ligne = screen.getByText(/^Au total/).closest('li')
    expect(ligne.textContent).toBe('Au total : 98 sur 222 appareils relevés')
  })

  it('noms de photo courts : un ou deux mots, sans coupe, le nom complet dit', async () => {
    const creneaux = ['vue_ensemble', 'pose', 'onduleur', 'tableau', 'toiture']
    const libelles = ["Vue d'ensemble de l'installation", 'Pose des panneaux', 'Onduleur installé et raccordé',
      'Tableau électrique (après)', 'Toiture avant pose']
    h.api.getPhotosClient.mockResolvedValue({ data: lot([], creneaux) })
    h.api.getPhotos.mockResolvedValue({ data: { groupes: { a: creneaux.map((cle, i) => ({ cle, libelle: libelles[i] })) } } })
    ouvrir()
    expect(await screen.findByRole('button', { name: `Photo ${libelles[0]}, pas choisie` })).toBeInTheDocument()
    expect([...document.querySelectorAll('.ch-fin__photo-nom')].map((n) => [...n.children].map((c) => c.textContent).join(' ')))
      .toEqual(['Ensemble', 'Panneaux', 'Onduleur', 'Tableau après', 'Toiture avant'])
  })

  it('la dictée : « Dicter » hors écoute, « Arrêter » pendant, basculés par la feuille', () => {
    window.SpeechRecognition = class { start() {} stop() {} }
    ouvrir()
    expect([...document.querySelectorAll('.ch-fin__dictee-libelle')].map((e) => [e.dataset.ecoute, e.textContent]))
      .toEqual([['non', 'Dicter'], ['oui', 'Arrêter']])
    delete window.SpeechRecognition
    const css = readFileSync('src/styles/chantiers/69-fin-de-journee.css', 'utf8')
    expect(css).toContain(".ch-fin__dictee:has(button[aria-pressed='true']) .ch-fin__dictee-libelle[data-ecoute='oui'] { display: block; }")
    expect(css).toContain(".ch-fin__dictee-libelle[data-ecoute='oui'] { display: none; }")
  })

  it('la feuille : titre à x 70, corps à y 78, phrase du pied centrée sur 36 px', () => {
    const css = readFileSync('src/styles/chantiers/69-fin-de-journee.css', 'utf8')
    expect(css).toMatch(/\.ch-fin__entete \{\s*display: flex; align-items: center; gap: 6px/)
    expect(css).toMatch(/\.ch-fin__corps \{[^}]*padding: 4px 4px 0;/)
    expect(css).toMatch(/\.ch-fin__aide \{\s*display: flex; align-items: center; justify-content: center; min-height: 36px;/)
  })
})

describe('Tour 4 — le mot pour demain sans réseau', () => {
  const garde = (stop, serverError) => ({ client_op_id: 'm1', op_type: 'mot', serverError,
    meta: { intervention: stop.id, chantier: 12, corps: 'Un mot pour demain : Rangée nord' } })
  it('il rejoint la file, et l’écran dit « gardé », pas « envoyé » ; sorti de la file, la mention part', async () => {
    const stop = arret()
    h.api.noterMuet.mockRejectedValue(reseau())
    h.filerMot.mockImplementation(async () => { h.photos = [garde(stop)] })
    ouvrir(stop)
    await userEvent.type(champ(), 'Rangée nord')
    await appuyer(/Terminer la journée/)
    await waitFor(() => expect(h.filerMot).toHaveBeenCalledTimes(1))
    await changerFile()
    const carte = screen.getByRole('region', { name: 'Un mot pour demain' })
    expect(carte).toHaveTextContent('Rangée nord')
    expect(within(carte).getByText('Gardé sur le téléphone, envoyé au retour du réseau.')).toBeInTheDocument()
    h.photos = []
    await changerFile()
    expect(within(carte).queryByText(/Gardé sur le téléphone/)).not.toBeInTheDocument()
  })
  it('refusé à l’envoi : la raison est dite, le mot reste lu', async () => {
    const stop = arret()
    h.photos = [garde(stop, 'Chantier archivé.')]
    ouvrir(stop)
    expect(await screen.findByText(/Mot refusé par le serveur \(Chantier archivé\)\. Il reste sur le téléphone\./)).toBeInTheDocument()
  })
})

describe('Tour 5 — Fin de journée', () => {
  it('T4-FIN-5 — la place de « Pour le client » est tenue pendant la lecture', async () => {
    let repondre
    h.api.getPhotosClient.mockImplementation(() => new Promise((ok) => { repondre = ok }))
    const { container } = ouvrir()
    expect(container.querySelector('.ch-fin__attente')).toBeInTheDocument()
    await act(async () => repondre({ data: lot() }))
    await bloc()
    expect(container.querySelector('.ch-fin__attente')).toBeNull()
  })
  it('T4-FIN-6 — la dernière photo retirée : « Votre choix de photos partira »', async () => {
    const stop = arret()
    h.photos = [enFileChoix(stop, [])]
    h.envois = { pending: 1 }
    ouvrir(stop)
    await waitFor(() => expect(bandeau()).toHaveTextContent('Votre choix de photos partira dès qu\'il y a du réseau.'))
  })
  it('T4-FIN-7 — mot non relu sans réseau : relu quand le réseau revient', async () => {
    h.api.getHistoriqueMuet.mockRejectedValue(reseau())
    ouvrir(arret({ statut: 'terminee', retour_depot_le: `${JOUR}T17:00:00Z` }))
    expect(await screen.findByText(/n’a pas pu être relu/)).toBeInTheDocument()
    h.api.getHistoriqueMuet.mockResolvedValue({ data: [{ body: 'Un mot pour demain : Rangée nord', created_at: `${JOUR}T17:00:00Z` }] })
    await act(async () => { window.dispatchEvent(new Event('online')) })
    expect(await screen.findByText(/Mot laissé pour demain.*Rangée nord/)).toBeInTheDocument()
  })
  it('T5-FIN-1 et T4-FIN-3 — un seul point ; refus et bandeau restent au-dessus du pied', async () => {
    h.horsFile.mockRejectedValue({ response: { status: 500, data: { detail: 'Prévenez-nous si cela persiste.' } } })
    ouvrir()
    await appuyer(/Terminer la journée/)
    const refus = await screen.findByRole('alert')
    expect(refus.textContent).toMatch(/[^.]\.$/)
    const bas = document.querySelector('.ch-fin__bas')
    for (const e of [refus, bandeau(), pied()]) expect(bas).toContainElement(e)
  })
})

describe('Tour 6 — Fin de journée', () => {
  const FINI = { statut: 'terminee', retour_depot_le: `${JOUR}T17:00:00Z` }
  const ligne = (id, body, heure) => ({ id, body, created_at: `${JOUR}T${heure}:00Z` })
  const PRECEDENT = ligne(4, 'Un mot pour demain : Rangée nord', '09:00')
  const MASQUEE = ligne(9, '[montant réservé au bureau]', '17:00')
  const carte = () => screen.findByRole('region', { name: 'Un mot pour demain' })

  it('T5-FIN-1 — le refus du mot se lit dans sa carte, pas dans le bas collé', async () => {
    h.api.noterMuet.mockRejectedValue({ response: { status: 500, data: { detail: 'Refus du serveur.' } } })
    ouvrir()
    await userEvent.type(champ(), 'Rangée sud')
    await appuyer(/Terminer la journée/)
    const refus = await screen.findByText(/note non enregistrée/)
    expect(await carte()).toContainElement(refus)
    expect(document.querySelector('.ch-fin__bas')).not.toContainElement(refus)
    expect(champ()).toHaveValue('Rangée sud')
  })
  it('T6-FIN-1 — ligne masquée en entier, reconnue par son identifiant : jamais le mot précédent', async () => {
    const stop = arret(FINI)
    noterMotEnvoye(stop.id, 9)
    h.api.getHistoriqueMuet.mockResolvedValue({ data: [PRECEDENT, MASQUEE] })
    ouvrir(stop)
    expect(await screen.findByText(/Votre mot est enregistré\. Il contient un montant réservé au bureau/)).toBeInTheDocument()
    expect(await carte()).not.toHaveTextContent('Rangée nord')
  })
  it('T6-FIN-1 — ligne masquée non reconnue : « n’a pas pu être relu », jamais le mot précédent', async () => {
    h.api.getHistoriqueMuet.mockResolvedValue({ data: [MASQUEE, PRECEDENT] })
    ouvrir(arret(FINI))
    expect(await screen.findByText(/n’a pas pu être relu/)).toBeInTheDocument()
    expect(await carte()).not.toHaveTextContent('Rangée nord')
  })
  it('T6-FIN-1 — seule l’expression est masquée : le mot se relit, le reste intact', async () => {
    h.api.getHistoriqueMuet.mockResolvedValue({ data: [PRECEDENT, ligne(9, 'Un mot pour demain : prévoir [montant réservé au bureau] et la nacelle', '17:00')] })
    ouvrir(arret(FINI))
    expect(await screen.findByText(/prévoir \[montant réservé au bureau\] et la nacelle/)).toBeInTheDocument()
  })
})
