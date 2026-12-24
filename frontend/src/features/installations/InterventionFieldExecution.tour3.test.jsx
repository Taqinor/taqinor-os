import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

// Tour 3 — « Sur le toit » : envois en cours, images sans réseau, pied, noms des tuiles, signature.
const api = vi.hoisted(() => Object.fromEntries([
  'getPhotos', 'getSafety', 'getChecklist', 'ajouterPhotoMuet', 'getSerials', 'getSerialsAttendus',
  'cocherChecklistMuet', 'getMemos', 'getInstallation', 'cocherSafety', 'signerSafety', 'supprimerSerial', 'getPreparation', 'syncField', 'departDepot', 'retourDepot',
].map((nom) => [nom, vi.fn()])))
const vignettes = vi.hoisted(() => ({ garderDepuisImage: vi.fn(), lireVignette: vi.fn() }))
vi.mock('../../api/installationsApi', () => ({ default: api }))
vi.mock('./terrain/vignettes', async (vrai) => ({ ...(await vrai()), ...vignettes }))
const annulable = vi.hoisted(() => vi.fn())
vi.mock('../../lib/toast', async (vrai) => ({ ...(await vrai()), toastWithUndo: annulable }))
vi.mock('./SignatureClientPanel', () => ({ SignatureClientPanel: () => <p>cadre de signature</p> }))
vi.mock('../../lib/monitoring', async () => (await import('../../test/mocksMaJournee')).monitoringMuet())
vi.mock('../../pages/preferences/prefs', async (vrai) => (await import('../../test/mocksMaJournee')).sansCompression(vrai))

import { toast } from '../../ui/Toaster'
import { SurLeToit, TrajetPanel } from './InterventionFieldExecution'
import { SafetyPanel, SerialsPanel } from './InterventionCapturePanels'
import { binaryOutbox, fieldOutbox, FIELD_OPS, withOfflineFallback } from './offline/fieldOutbox'
import { ConfirmContext } from '../../providers/confirm-context'
import { readCache } from '../offlinesync/readCache'
import { cleBrouillonMot } from './terrain/etatJournee'
import { todayLocalIso } from '../../lib/dateLocale'
import { exempleContrat } from '../../test/fixtures/contractSamples'

const ARRET = {
  ...exempleContrat('installations', 'ma_tournee_journee').stops[0],
  id: 77, installation: 40, client_nom: 'Ferme Essai', statut: 'en_cours',
  arrivee_site_le: new Date().toISOString(), retour_depot_le: null, signe_le: null,
  jour_chantier: null, photos_demandees: { faits: 0, total: 1 },
}
const slot = (cle, libelle, photos = []) => ({ cle, libelle, obligatoire: true, photos })
const PHOTOS = (slots = [slot('rails', 'Rails')]) => ({
  data: { autres: [], obligatoires_manquants: [], groupes: { pendant: slots } } })
const PRISE = { id: 5, url: 'http://x/p.jpg', created_at: '2026-12-20T03:41:00Z' }
const reseau = vi.spyOn(window.navigator, 'onLine', 'get')
const CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)),
  '../../styles/chantiers/68-sur-le-toit.css'), 'utf8')

beforeEach(() => {
  reseau.mockReturnValue(true)
  vignettes.lireVignette.mockResolvedValue(null)
  api.getPhotos.mockResolvedValue(PHOTOS())
  api.getSafety.mockResolvedValue({ data: { signe: true, items: [] } })
  api.getChecklist.mockResolvedValue({ data: { items: [] } })
  for (const nom of ['getSerials', 'getSerialsAttendus', 'getMemos', 'getPreparation']) api[nom].mockResolvedValue({ data: [] })
  api.getInstallation.mockResolvedValue({ data: {} })
  api.ajouterPhotoMuet.mockResolvedValue({ data: {} })
})
afterEach(async () => {
  cleanup()
  localStorage.clear()
  await Promise.all([fieldOutbox.clear(), binaryOutbox.clear(), readCache.vider()])
  vi.clearAllMocks()
})

const toit = (stop = {}, adresse = '/') => render(
  <MemoryRouter initialEntries={[adresse]}><SurLeToit intervention={{ ...ARRET, ...stop }} /></MemoryRouter>)
const photo = () => new File(['jpg'], 'p.jpg', { type: 'image/jpeg' })
const pastille = (c) => c.querySelector('.ch-toit__envoi')
const tuile = (c) => c.querySelector('.ch-toit__tuile')
const dore = () => screen.getByRole('button', { name: 'Prendre la photo suivante' })

describe('Sur le toit — tour 3', () => {
  it('M1 — pendant l’envoi : « 1 à envoyer » et la tuile « à envoyer », puis « Tout est envoyé »', async () => {
    let repondre
    api.ajouterPhotoMuet.mockReturnValue(new Promise((ok) => { repondre = ok }))
    const { container } = toit()
    await userEvent.click(await screen.findByRole('button', { name: /^Rails/ }))
    await userEvent.upload(container.querySelector('footer input[type=file]'), photo())
    expect(pastille(container)).toHaveTextContent('1 à envoyer')
    expect(tuile(container)).toHaveAttribute('data-attente')
    api.getPhotos.mockResolvedValue(PHOTOS([slot('rails', 'Rails', [PRISE])]))
    await act(async () => { repondre({ data: {} }) })
    await screen.findByRole('button', { name: 'Voir la photo Rails' })
    await waitFor(() => expect(pastille(container)).toHaveTextContent('Tout est envoyé'))
  })

  it('M1 — il ne reste que le mot pour demain : « Mot à envoyer », sans bouton', async () => {
    localStorage.setItem(cleBrouillonMot(77), JSON.stringify({ jour: todayLocalIso(), texte: 'Rappeler' }))
    const { container } = toit()
    await screen.findByText('Rails')
    expect(pastille(container)).toHaveTextContent('Mot à envoyer')
    expect(pastille(container).tagName).toBe('SPAN')
    expect(screen.queryByText('Tout est envoyé')).not.toBeInTheDocument()
  })

  it('pastille « Tout est envoyé » : neutre, coche verte', async () => {
    const { container } = toit()
    await screen.findByText('Rails')
    expect(pastille(container)).toHaveAttribute('data-etat', 'tout')
    expect(CSS).toMatch(/\.ch-toit__envoi\[data-etat='tout'\] \{ border-color: var\(--ch-filet\); background: var\(--ch-surface\)/)
    expect(CSS).toMatch(/\.ch-toit__envoi\[data-etat='tout'\] svg \{ color: var\(--ch-ok\)/)
  })

  it('M2 — image vue : vignette gardée ; illisible : la vignette ; au retour du réseau, l’original', async () => {
    api.getPhotos.mockResolvedValue(PHOTOS([slot('rails', 'Rails', [PRISE])]))
    vignettes.lireVignette.mockResolvedValue('data:image/jpeg;base64,AAAA')
    const { container } = toit()
    await screen.findByRole('button', { name: 'Voir la photo Rails' })
    const img = () => container.querySelector('.ch-toit__tuile img')
    fireEvent.load(img())
    expect(vignettes.garderDepuisImage).toHaveBeenCalledWith(PRISE.url, img())
    fireEvent.error(img())
    await waitFor(() => expect(img()).toHaveAttribute('src', 'data:image/jpeg;base64,AAAA'))
    await act(async () => { window.dispatchEvent(new Event('online')) })
    expect(img()).toHaveAttribute('src', PRISE.url)
  })

  it('M2 — sans vignette : une icône et un texte pour lecteur d’écran, rien sur le nom', async () => {
    api.getPhotos.mockResolvedValue(PHOTOS([slot('rails', 'Rails', [PRISE])]))
    const { container } = toit()
    await screen.findByRole('button', { name: 'Voir la photo Rails' })
    fireEvent.error(container.querySelector('.ch-toit__tuile img'))
    const repli = container.querySelector('.ch-toit__illisible')
    expect(repli.querySelector('svg')).not.toBeNull()
    expect(repli.querySelector('.sr-only')).toHaveTextContent('Image non affichée')
    expect(CSS).toMatch(/> \.ch-toit__illisible \{\s*top: 5px; right: auto; bottom: auto; left: 5px/)
  })

  it('pied hors ligne : une phrase d’une ligne ; elle dit pourquoi le micro est fermé', async () => {
    reseau.mockReturnValue(false)
    const { container } = toit()
    await screen.findByText('Rails')
    expect(container.querySelector('footer p').textContent).toBe('Tout est gardé. La dictée demande le réseau.')
    expect(screen.getByRole('button', { name: 'Note vocale, au retour du réseau' })).toBeDisabled()
    expect(CSS).toMatch(/\.ch-toit__pied p > span \{[^}]*white-space: nowrap; text-overflow: ellipsis/)
  })

  it('noms de tuile courts à l’écran, entiers à la voix ; « (avant) » à part', async () => {
    api.getPhotos.mockResolvedValue(PHOTOS([
      slot('o', 'Onduleur installé et raccordé'), slot('v', "Vue d'ensemble de l'installation"),
      slot('t', 'Tableau électrique (avant)')]))
    const { container } = toit()
    await screen.findByRole('button', { name: /^Onduleur installé et raccordé/ })
    expect([...container.querySelectorAll('.ch-toit__nom')].map((n) => n.textContent)).toEqual(
      ['Onduleur installé', "Vue d'ensemble", 'Tableau (avant)'])
    expect(screen.getByRole('button', { name: /^Vue d'ensemble de l'installation/ })).toBeInTheDocument()
    expect([...container.querySelectorAll('.ch-toit__nom[data-suffixe] > span')].map((n) => n.textContent))
      .toEqual(['Tableau', '(avant)'])
    expect(CSS).toMatch(/\.ch-toit__nom > span \{[^}]*-webkit-line-clamp: 2/)
  })

  it('numéros de série : la feuille compte et liste ce qui attend dans la file', async () => {
    api.getSerialsAttendus.mockResolvedValue({ data: { nb_releves: 1, nb_attendus: 4, produits: [
      { produit_id: 9, designation: 'Panneau', releve: 1, attendu: 4, manquant: 3 }] } })
    reseau.mockReturnValue(false)
    const gardes = () => Promise.reject(new Error('Network Error'))
    await withOfflineFallback(gardes, FIELD_OPS.SERIAL, { intervention: 77, produit: '9', numero_serie: 'SN-42' })
    render(<MemoryRouter><SerialsPanel intervention={ARRET} /></MemoryRouter>)
    await waitFor(() => expect(screen.getByTestId('serials-progression'))
      .toHaveTextContent('2/4 relevés'))
    expect(screen.getByTestId('serials-progression')).toHaveTextContent('2/4 relevésPanneau 2/4')
    expect(screen.getByTestId('serie-a-envoyer')).toHaveTextContent('SN-42')
  })

  it('toasts de cet écran : au-dessus du pied, plus sur la barre d’avancement', () => {
    expect(CSS).toMatch(/\[data-y-position='top'\] \{ top: auto; bottom: calc\(98px/)
    expect(CSS).not.toMatch(/\[data-y-position='top'\] \{ top: 72px/)
  })

  it('« Tout le détail » : un long libellé reste à côté de sa case', () => {
    expect(CSS).toMatch(/label\.flex:has\(> button\[role='checkbox'\]\) \{ flex-wrap: nowrap/)
  })

  it('G7 — arrivée non notée : bouton doré fermé, raison lue et affichée', async () => {
    toit({ arrivee_site_le: null })
    await screen.findByRole('button', { name: 'Prendre la photo suivante' })
    expect(dore()).toBeDisabled()
    expect(dore()).toHaveAccessibleDescription('Photo possible une fois l’arrivée notée.')
  })

  it('G7 — sécurité non signée : fermé ; sécurité non lue (réseau) : ouvert', async () => {
    api.getSafety.mockResolvedValue({ data: { signe: false, items: [] } })
    const premier = toit()
    await waitFor(() => expect(dore()).toHaveAccessibleDescription('Photo possible une fois la sécurité signée.'))
    expect(dore()).toBeDisabled()
    premier.unmount()
    // Une autre intervention : la copie gardée pour la première, écrite en différé, ne la concerne pas.
    api.getSafety.mockRejectedValue(new Error('Network Error'))
    toit({ id: 78 })
    await screen.findByRole('button', { name: 'Prendre la photo suivante' })
    await waitFor(() => expect(dore()).toBeEnabled())
  })

  it('G9 — jour 2 sur 4 : pas de cadre de signature, sauf à le demander', async () => {
    toit({ jour_chantier: { n: 2, total: 4 } }, '/?detail=signature')
    expect(await screen.findByText('Le client signe le dernier jour.')).toBeInTheDocument()
    expect(screen.queryByText('cadre de signature')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Faire signer aujourd\'hui quand même' }))
    expect(screen.getByText('cadre de signature')).toBeInTheDocument()
  })
})

describe('Sur le toit — tour 4', () => {
  const ITEMS = [{ cle: 'epi', libelle: 'EPI portés', coche: false }, { cle: 'ligne', libelle: 'Ligne de vie', coche: false }]
  const attente = () => { let r; const p = new Promise((ok, ko) => { r = { ok, ko } }); return { p, ...r } }
  it('T4-TOIT-1 — signature en cours : « 1 à envoyer » et « Envoi… », puis « Tout est envoyé »', async () => {
    api.getSafety.mockResolvedValue({ data: { signe: false, items: ITEMS.map((i) => ({ ...i, coche: true })) } })
    const a = attente()
    api.signerSafety.mockReturnValue(a.p)
    const { container } = toit()
    await userEvent.click(await screen.findByRole('button', { name: 'Signer les consignes' }))
    expect(pastille(container)).toHaveTextContent('1 à envoyer')
    expect(screen.getByRole('button', { name: 'Envoi…' })).toBeDisabled()
    await act(async () => a.ok({ data: {} }))
    await waitFor(() => expect(pastille(container)).toHaveTextContent('Tout est envoyé'))
  })
  it('T4-TOIT-2 — la case répond tout de suite, les autres restent utilisables ; un refus la vide', async () => {
    api.getSafety.mockResolvedValue({ data: { signe: false, items: ITEMS } })
    const [un, deux] = [attente(), attente()]
    api.cocherSafety.mockReturnValueOnce(un.p).mockReturnValueOnce(deux.p)
    render(<SafetyPanel intervention={ARRET} />)
    const epi = await screen.findByRole('checkbox', { name: 'EPI portés' })
    const ligne = screen.getByRole('checkbox', { name: 'Ligne de vie' })
    await userEvent.click(epi)
    expect(epi).toBeChecked()
    expect(ligne).toBeEnabled()
    await userEvent.click(ligne)
    expect(api.cocherSafety.mock.calls).toEqual([[77, 'epi', true], [77, 'ligne', true]])
    expect(screen.getByRole('button', { name: 'Signer les consignes' })).toBeDisabled()
    await act(async () => un.ko({ response: { status: 409, data: { detail: 'Refus.' } } }))
    await waitFor(() => expect(epi).not.toBeChecked())
    expect(ligne).toBeChecked()
    // Un envoi laissé sans réponse compterait encore dans les tests suivants.
    await act(async () => deux.ok({ data: {} }))
  })
  it('T4-TOIT-3 et 4 — la corbeille demande d’abord ; supprimer fait relire le compte de l’écran', async () => {
    api.getSerials.mockResolvedValue({ data: [{ id: 5, numero_serie: 'SN-1', designation: 'Onduleur' }] })
    api.supprimerSerial.mockResolvedValue({ data: null })
    const relire = vi.fn()
    render(<SerialsPanel intervention={ARRET} onChanged={relire} />)
    await userEvent.click(await screen.findByTitle('Supprimer'))
    await userEvent.click(screen.getByRole('button', { name: 'Garder' }))
    expect(api.supprimerSerial).not.toHaveBeenCalled()
    await userEvent.click(screen.getByTitle('Supprimer'))
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(relire).toHaveBeenCalledTimes(1))
  })
  it('T4-TOIT-5 — consignes en erreur du serveur : bouton fermé ; « Réessayer » le rouvre', async () => {
    api.getSafety.mockRejectedValue({ response: { status: 500, data: {} } })
    toit()
    await waitFor(() => expect(dore()).toHaveAccessibleDescription('Photo possible une fois les consignes lues.'))
    expect(dore()).toBeDisabled()
    api.getSafety.mockResolvedValue({ data: { signe: true, items: [] } })
    await userEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(dore()).toBeEnabled())
  })
  it('T4-TOIT-6 et G8 — chevron dans « Check-list » ; « Arrivée » s’ouvre sur place et mène au détail', async () => {
    const { container } = toit()
    await screen.findByRole('button', { name: /^Rails/ })
    expect(container.querySelector('.ch-toit__rang-lien > span:first-child > svg')).not.toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /^Arrivée, faite/ }))
    expect(await screen.findByRole('dialog', { name: 'Arrivée' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tout le détail de l’intervention' }))
    expect(await screen.findByText('Tout le détail')).toBeInTheDocument()
  })
})

describe('Sur le toit — tour 5', () => {
  const deuxTuiles = (prise) => PHOTOS([slot('rails', 'Rails', prise ? [PRISE] : []), slot('coffret', 'Coffret')])
  it('T5-TOIT-1 et 3 — photo en vol : image locale, rien de bloqué, elle s’ouvre en grand ; une seconde part aussi', async () => {
    const [creer, oublier] = [URL.createObjectURL, URL.revokeObjectURL]
    URL.createObjectURL = () => 'blob:locale'
    URL.revokeObjectURL = () => {}
    const reponses = []
    api.ajouterPhotoMuet.mockImplementation(() => new Promise((ok) => { reponses.push(ok) }))
    api.getPhotos.mockResolvedValue(deuxTuiles())
    api.getChecklist.mockResolvedValue({ data: { items: [{ cle: 'a', libelle: 'Serrage', fait: false }] } })
    const { container } = toit()
    const champ = () => container.querySelector('footer input[type=file]')
    await userEvent.click(await screen.findByRole('button', { name: /^Rails/ }))
    await userEvent.upload(champ(), photo())
    const attente = await screen.findByRole('button', { name: 'Voir la photo Rails, à envoyer' })
    await waitFor(() => expect(attente.querySelector('img')).toHaveAttribute('src', 'blob:locale'))
    await waitFor(() => expect(reponses).toHaveLength(1))
    // « Synchroniser » (stockage fragile de jsdom) n'est pas un geste de travail.
    expect([...container.querySelectorAll('.ch-toit :disabled')].filter((e) => !e.closest('[data-testid]'))).toEqual([])
    const clic = vi.spyOn(champ(), 'click')
    await userEvent.click(attente)
    expect(clic).not.toHaveBeenCalled()
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Rails' })).getByRole('button', { name: 'Fermer' }))
    // Prise pendant l'envoi de la première : elle n'attend pas le prochain retour du réseau.
    await userEvent.click(dore())
    await userEvent.upload(champ(), photo())
    await waitFor(() => expect(container.querySelector('.ch-toit__a-envoyer')).toHaveTextContent('2 à envoyer'))
    api.getPhotos.mockResolvedValue(PHOTOS([slot('rails', 'Rails', [PRISE]), slot('coffret', 'Coffret', [PRISE])]))
    await waitFor(() => expect(pastille(container)).toHaveTextContent('2 à envoyer'))
    await act(async () => { reponses[0]({ data: {} }) })
    await waitFor(() => expect(reponses).toHaveLength(2))
    await act(async () => { reponses[1]({ data: {} }) })
    await waitFor(() => expect(pastille(container)).toHaveTextContent('Tout est envoyé'))
    expect(api.ajouterPhotoMuet.mock.calls.map((c) => c[2])).toEqual(['rails', 'coffret'])
    URL.createObjectURL = creer
    URL.revokeObjectURL = oublier
  })

  it('T5-TOIT-5 — « Tout est envoyé » attend que la tuile soit relue', async () => {
    const { container } = toit()
    await userEvent.click(await screen.findByRole('button', { name: /^Rails/ }))
    let relire
    api.getPhotos.mockImplementation(() => new Promise((ok) => { relire = ok }))
    await userEvent.upload(container.querySelector('footer input[type=file]'), photo())
    await waitFor(() => expect(relire).toBeTypeOf('function'))
    expect(await binaryOutbox.count()).toBe(0)
    expect(pastille(container)).toHaveTextContent('1 à envoyer')
    expect(tuile(container)).toHaveAttribute('data-attente')
    api.getPhotos.mockResolvedValue(PHOTOS([slot('rails', 'Rails', [PRISE])]))
    await act(async () => { relire(PHOTOS([slot('rails', 'Rails', [PRISE])])) })
    await waitFor(() => expect(pastille(container)).toHaveTextContent('Tout est envoyé'))
    expect(tuile(container)).not.toHaveAttribute('data-attente')
  })

  it('T5-TOIT-3 — l’image vient du fichier pris, même si le navigateur donne `bytes()` aux fichiers', async () => {
    const [creer, oublier] = [URL.createObjectURL, URL.revokeObjectURL]
    const images = []
    URL.createObjectURL = (b) => { images.push(b); return 'blob:prise' }
    URL.revokeObjectURL = () => {}
    let repondre
    api.ajouterPhotoMuet.mockReturnValue(new Promise((ok) => { repondre = ok }))
    const { container } = toit()
    await userEvent.click(await screen.findByRole('button', { name: /^Rails/ }))
    const fichier = Object.assign(photo(), { bytes: () => Promise.resolve(new Uint8Array(3)) })
    await userEvent.upload(container.querySelector('footer input[type=file]'), fichier)
    await waitFor(() => expect(tuile(container).querySelector('img')).toHaveAttribute('src', 'blob:prise'))
    expect(images[0].size).toBe(3)
    // Tour 8 — prise, elle compte ; « à envoyer » le dit à côté.
    expect(container.querySelector('[data-compteur="photos"]')).toHaveTextContent('1 à envoyer1 sur 1')
    // Une fois envoyée, l'image prise reste le repli de l'image servie.
    api.getPhotos.mockResolvedValue(PHOTOS([slot('rails', 'Rails', [PRISE])]))
    await waitFor(() => expect(repondre).toBeTypeOf('function'))
    await act(async () => { repondre({ data: {} }) })
    await waitFor(() => expect(tuile(container).querySelector('img')).toHaveAttribute('src', PRISE.url))
    fireEvent.error(tuile(container).querySelector('img'))
    await waitFor(() => expect(tuile(container).querySelector('img')).toHaveAttribute('src', 'blob:prise'))
    URL.createObjectURL = creer
    URL.revokeObjectURL = oublier
  })

  it('T6-TOIT-1 — coche refusée : la case revient, « 1 en échec » avec son motif ; l’appui réessaie', async () => {
    api.getChecklist.mockResolvedValue({ data: { items: [{ cle: 'a', libelle: 'Serrage', fait: false }] } })
    api.cocherChecklistMuet.mockRejectedValue({ response: { status: 500, data: { detail: 'Le serveur a refusé.' } } })
    api.syncField.mockRejectedValue({ response: { status: 500, data: { detail: 'Le serveur a refusé.' } } })
    const { container } = toit()
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Serrage' }))
    const reessayer = await screen.findByRole('button', { name: '1 en échec. Réessayer maintenant' })
    expect(screen.getByRole('checkbox', { name: 'Serrage' })).not.toBeChecked()
    expect(pastille(container)).not.toHaveTextContent('Tout est envoyé')
    expect(await screen.findByText(/Serrage — Le serveur a refusé/)).toBeInTheDocument()
    api.syncField.mockImplementation(async (ops) => ({ data: { results: ops.map((o) => ({ client_op_id: o.client_op_id, status: 'applied' })) } }))
    await waitFor(() => expect(reessayer).toBeEnabled())
    const retirer = vi.spyOn(toast, 'dismiss')
    await userEvent.click(reessayer)
    await waitFor(() => expect(pastille(container)).toHaveTextContent('Tout est envoyé'))
    expect(retirer).toHaveBeenCalledWith('checklist:40:a') // tour 8 — le message « refusé » part avec le refus
    const [op] = api.syncField.mock.calls.at(-1)[0]
    expect(op).toMatchObject({ op_type: FIELD_OPS.COCHER_CHECKLIST, payload: { cle: 'a', fait: true } })
    expect(op).not.toHaveProperty('libelle')
  })

  it('photo refusée par le serveur : la tuile redevient à prendre, l’envoi est dit en échec', async () => {
    api.ajouterPhotoMuet.mockRejectedValue({ response: { status: 400, data: { detail: 'Format refusé.' } } })
    const { container } = toit()
    await userEvent.click(await screen.findByRole('button', { name: /^Rails/ }))
    await userEvent.upload(container.querySelector('footer input[type=file]'), photo())
    await waitFor(() => expect(pastille(container)).toHaveTextContent('1 en échec'))
    expect(tuile(container)).not.toHaveAttribute('data-attente')
  })

  describe('T5-TOIT-2 — heures déjà notées', () => {
    const monter = (reponse, stop = {}) => {
      const confirmer = vi.fn(() => Promise.resolve(reponse))
      render(<MemoryRouter><ConfirmContext.Provider value={confirmer}>
        <TrajetPanel intervention={{ ...ARRET, depart_depot_le: ARRET.arrivee_site_le, ...stop }} /></ConfirmContext.Provider></MemoryRouter>)
      return confirmer
    }
    it('départ refait : question d’abord ; un refus n’envoie rien', async () => {
      const confirmer = monter(false)
      await userEvent.click(screen.getByRole('button', { name: /Changer l’heure du départ dépôt/ }))
      expect(confirmer.mock.calls[0][0]).toMatchObject({ title: 'Remplacer l’heure de départ ?', confirmLabel: 'Remplacer' })
      expect(await fieldOutbox.count()).toBe(0)
      expect(annulable).not.toHaveBeenCalled()
      expect(api.departDepot).not.toHaveBeenCalled()
    })
    it('retour confirmé : gardé avec l’heure de l’appui ; « Annuler » le retire', async () => {
      monter(true)
      await userEvent.click(screen.getByRole('button', { name: /Retour dépôt/ }))
      await waitFor(() => expect(annulable).toHaveBeenCalledTimes(1))
      const [op] = await fieldOutbox.pending()
      expect(op).toMatchObject({ op_type: FIELD_OPS.RETOUR, payload: { intervention: 77 }, client_ts: expect.any(String) })
      expect(api.syncField).not.toHaveBeenCalled()
      await act(() => annulable.mock.calls[0][0].onUndo())
      expect(await fieldOutbox.count()).toBe(0)
    })
    it('sans « Annuler », il part au bout du délai', async () => {
      api.syncField.mockImplementation(async (ops) => ({ data: { results: ops.map((o) => ({ client_op_id: o.client_op_id, status: 'applied' })) } }))
      monter(true)
      await userEvent.click(screen.getByRole('button', { name: /Retour dépôt/ }))
      await waitFor(() => expect(annulable).toHaveBeenCalledTimes(1))
      await act(() => annulable.mock.calls[0][0].onCommit())
      expect(api.syncField).toHaveBeenCalledTimes(1)
      expect(await fieldOutbox.count()).toBe(0)
    })
    it('premier départ : un seul toucher, sans question', async () => {
      api.departDepot.mockResolvedValue({ data: {} })
      const confirmer = monter(true, { depart_depot_le: null })
      await userEvent.click(screen.getByRole('button', { name: /Départ dépôt/ }))
      expect(confirmer).not.toHaveBeenCalled()
      expect(api.departDepot).toHaveBeenCalledWith(77)
    })
  })

  it('T5-TOIT-4 et 6 — consignes à signer hors ligne : le micro dit pourquoi ; la note vient sous les cases', async () => {
    api.getSafety.mockResolvedValue({ data: { signe: false, items: [{ cle: 'epi', libelle: 'EPI portés', coche: false }] } })
    await fieldOutbox.enqueue(FIELD_OPS.COCHER_SAFETY, { intervention: 77, cle: 'epi', coche: true })
    reseau.mockReturnValue(false)
    toit()
    expect(await screen.findByRole('button', { name: 'Note vocale, au retour du réseau' })).toHaveAccessibleDescription('La dictée demande le réseau.')
    const note = await screen.findByText(/Sans réseau, les cases cochées/)
    const caseEpi = screen.getByRole('checkbox', { name: 'EPI portés' })
    expect(caseEpi.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
