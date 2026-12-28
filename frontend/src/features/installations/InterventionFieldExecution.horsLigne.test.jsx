import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

// « Sur le toit », ses photos et ses gestes avec la VRAIE file et la VRAIE copie du téléphone (en mémoire sous jsdom).
const api = vi.hoisted(() => Object.fromEntries([
  'getPhotos', 'getSafety', 'getChecklist', 'ajouterPhotoMuet', 'getSerials', 'getSerialsAttendus',
  'cocherChecklistMuet', 'getMemos', 'getInstallation', 'cocherSafety', 'signerSafety', 'supprimerSerial', 'getPreparation', 'syncField', 'departDepot', 'retourDepot',
  'getMaTournee', 'getMonConsentementGps', 'accepterConsentementGps', 'ajouterPhoto',
].map((nom) => [nom, vi.fn()])))
const vignettes = vi.hoisted(() => ({ garderDepuisImage: vi.fn(), lireVignette: vi.fn() }))
vi.mock('../../api/installationsApi', () => ({ default: api }))
// La réponse « moi » : nulle ici, sauf pour la bulle du geste désigné.
const moi = vi.hoisted(() => ({ donnees: null }))
vi.mock('./terrain/useAideTerrain', async (vrai) => {
  const lire = (await vrai()).default
  return { default: (...a) => { const lu = lire(...a); return moi.donnees ?? lu } }
})
vi.mock('./terrain/vignettes', async (vrai) => ({ ...(await vrai()), ...vignettes }))
const annulable = vi.hoisted(() => vi.fn())
vi.mock('../../lib/toast', async (vrai) => ({ ...(await vrai()), toastWithUndo: annulable }))
vi.mock('./SignatureClientPanel', () => ({ SignatureClientPanel: () => <p>cadre de signature</p> }))
vi.mock('../../lib/monitoring', async () => (await import('../../test/mocksMaJournee')).monitoringMuet())
vi.mock('../../pages/preferences/prefs', async (vrai) => (await import('../../test/mocksMaJournee')).sansCompression(vrai))

import { toast } from '../../ui/Toaster'
import { PhotosPanel, PreparationPanel, SurLeToit, SurLeToitPage, TrajetPanel } from './InterventionFieldExecution'
import { SafetyPanel, SerialsPanel } from './InterventionCapturePanels'
import { binaryOutbox, fieldOutbox, FIELD_OPS, withOfflineFallback } from './offline/fieldOutbox'
import { notifyOfflineOutboxChange } from '../../lib/offlineOutbox'
import axiosApi from '../../api/axios'
import { ConfirmContext } from '../../providers/confirm-context'
import { readCache } from '../offlinesync/readCache'
import { direRefus } from './terrain/saisiesEnAttente'
import { cleBrouillonMot, noterJourneeTerminee } from './terrain/etatJournee'
import { todayLocalIso } from '../../lib/dateLocale'
import { exempleContrat } from '../../test/fixtures/contractSamples'

const reseau = vi.spyOn(window.navigator, 'onLine', 'get')

afterEach(async () => {
  cleanup()
  localStorage.clear()
  await Promise.all([fieldOutbox.clear(), binaryOutbox.clear(), readCache.vider()])
  vi.clearAllMocks()
})

describe('Réseau tombé, puis revenu', () => {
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

  beforeEach(async () => {
    serveur()
    // Ici les vignettes gardées sur le téléphone sont les vraies.
    const vraies = await vi.importActual('./terrain/vignettes')
    for (const nom of Object.keys(vignettes)) vignettes[nom].mockImplementation(vraies[nom])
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

    it('pendant le chargement : « Retour à Ma journée » est déjà là', () => {
      api.getMaTournee.mockReturnValue(new Promise(() => {}))
      page()
      expect(screen.getByText(/Chargement…/)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Retour à Ma journée' })).toHaveAttribute('href', '/ma-journee')
    })

    it('ouverture hors réseau : la copie de la journée est montrée', async () => {
      await readCache.put('tournee', todayLocalIso(), [ARRET])
      coupure()
      page()
      expect(await screen.findByText('Ferme Essai')).toBeInTheDocument()
      expect(screen.queryByText(/pas dans votre journée/)).not.toBeInTheDocument()
    })

    it('arrêt gardé avant que le serveur ne dise les écritures : tous les gestes restent', async () => {
      await readCache.put('tournee', todayLocalIso(), [{ ...ARRET, ecritures: undefined, arrivee_site_le: null }])
      coupure()
      page()
      for (const name of ['Départ dépôt', 'Check-in (arrivée)', 'Retour dépôt']) {
        expect(await screen.findByRole('button', { name })).toBeInTheDocument()
      }
      expect(screen.queryByText(/la notice de position/)).not.toBeInTheDocument()
    })

    it('notice de position acceptée ici : l’arrêt est relu, « Check-in » revient sans recharger la page', async () => {
      const arret = (position) => ({ data: { stops: [
        { ...ARRET, arrivee_site_le: null, ecritures: { ...ARRET.ecritures, position } }] } })
      api.getMonConsentementGps.mockResolvedValue({ data: { statut: 'a_accepter' } })
      api.getMaTournee.mockResolvedValue(arret(false))
      api.accepterConsentementGps.mockImplementation(async () => {
        api.getMaTournee.mockResolvedValue(arret(true))
        return { data: { statut: 'actif' } }
      })
      page()
      await userEvent.click(await screen.findByRole('button', { name: "J'ai lu et j'accepte" }))
      expect(await screen.findByRole('button', { name: 'Check-in (arrivée)' })).toBeInTheDocument()
      expect(screen.queryByText(/la notice de position/)).not.toBeInTheDocument()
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

  describe('« Tout le détail » — la bulle du geste désigné (Z32)', () => {
    afterEach(() => { moi.donnees = null })

    it.each([['trajet', 'pointer_arrivee', 'Pointer l’arrivée'], ['safety', 'signer_securite', 'Contrôle sécurité']])(
      'onglet %s : la même bulle que les autres gestes, avec « Plus tard »', async (onglet, cle, titre) => {
        moi.donnees = { accorde: true, geste_suivant: cle, plus_tard_le: null, paliers: [{ cle: 'aujourd_hui',
          gestes: [{ cle, ancre: `geste-${cle.replaceAll('_', '-')}`, etat: 'a_faire', titre,
            pourquoi: 'Raison.', se_coche_quand: 'c’est noté' }] }] }
        api.getMaTournee.mockResolvedValue({ data: { stops: [{ ...ARRET, arrivee_site_le: null }] } })
        api.getSafety.mockResolvedValue({ data: { signe: false, items: [{ cle: 'epi', libelle: 'EPI portés', coche: false }] } })
        render(<MemoryRouter initialEntries={[`/ma-journee/sur-le-toit/77?detail=${onglet}`]}>
          <Routes><Route path="/ma-journee/sur-le-toit/:id" element={<SurLeToitPage />} /></Routes>
        </MemoryRouter>)
        const bulle = await screen.findByRole('region', { name: 'Aide pour ce geste' })
        expect(within(bulle).getByRole('heading', { name: titre })).toBeInTheDocument()
        expect(within(bulle).getByRole('button', { name: 'Plus tard' })).toBeInTheDocument()
      })
  })

  describe('Pointer l’arrivée sans réseau (B08)', () => {
    const AVANT = { ...ARRET, arrivee_site_le: null, retour_depot_le: null, statut: 'en_route' }
    const applique = async (ops) => ({ data: { results: ops.map((o) => ({ client_op_id: o.client_op_id, status: 'applied' })) } })
    const pointer = async () => {
      api.getMaTournee.mockResolvedValue({ data: { stops: [AVANT] } })
      api.getSafety.mockResolvedValue({ data: { signe: false, items: [{ cle: 'epi', libelle: 'EPI portés', coche: false }] } })
      const vue = page()
      const bouton = await screen.findByRole('button', { name: 'Check-in (arrivée)' })
      await waitFor(async () => expect(await readCache.get('securite', 77)).toBeTruthy())
      coupure()
      await userEvent.click(bouton)
      return vue
    }

    it('l’arrivée se lit « à envoyer », ne se refait pas, et la sécurité s’ouvre', async () => {
      const { container } = await pointer()
      await waitFor(() => expect(container.querySelector('.ch-toit__courante')).toHaveAttribute('data-etape', 'Sécurité'))
      expect(screen.queryByRole('button', { name: /Check-in|heure d’arrivée/ })).not.toBeInTheDocument()
      const arrivee = container.querySelector('[data-etape="Arrivée"]')
      expect(arrivee).toHaveAttribute('data-etat', 'fait')
      expect(arrivee).toHaveTextContent(/\d{2}:\d{2}/)
      expect(arrivee).toHaveTextContent('Fait — à envoyer')
      expect(await screen.findByRole('checkbox', { name: 'EPI portés' })).toBeEnabled()
      expect((await fieldOutbox.pending()).map((o) => o.op_type)).toEqual([FIELD_OPS.CHECKIN])

      // Rouverte sur place : l'heure, sa mention, et aucun second pointage.
      await userEvent.click(screen.getByRole('button', { name: /^Arrivée, faite/ }))
      const volet = await screen.findByRole('dialog', { name: 'Arrivée' })
      expect(within(volet).getByText(/\d{2}:\d{2} · fait — à envoyer/)).toBeInTheDocument()
      expect(within(volet).queryByRole('button', { name: /Check-in|heure d’arrivée/ })).not.toBeInTheDocument()
    })

    it('au retour du réseau : un seul envoi, et le bouton ne revient pas pendant la relecture', async () => {
      const { container } = await pointer()
      await screen.findByText(/Fait — à envoyer/)
      const [gardee] = await fieldOutbox.pending()

      serveur()
      api.syncField.mockImplementation(applique)
      api.getMaTournee.mockReturnValue(new Promise(() => {})) // la relecture tarde
      await act(async () => { window.dispatchEvent(new Event('online')) })
      await waitFor(async () => expect(await fieldOutbox.count()).toBe(0))
      await act(async () => {})
      expect(api.syncField).toHaveBeenCalledTimes(1)
      expect(api.syncField.mock.calls[0][0].map((o) => o.client_op_id)).toEqual([gardee.client_op_id])
      expect(screen.queryByRole('button', { name: 'Check-in (arrivée)' })).not.toBeInTheDocument()
      expect(container.querySelector('[data-etape="Arrivée"]')).not.toHaveTextContent('à envoyer')
    })

    it('« Annuler » rend le bouton : une heure annulée ne se retient pas', async () => {
      reseau.mockReturnValue(true)
      render(<MemoryRouter><ConfirmContext.Provider value={() => Promise.resolve(true)}>
        <TrajetPanel intervention={{ ...ARRET, retour_depot_le: null }} /></ConfirmContext.Provider></MemoryRouter>)
      await userEvent.click(screen.getByRole('button', { name: 'Retour dépôt' }))
      await waitFor(() => expect(screen.queryByRole('button', { name: /Retour dépôt|heure du retour/ })).not.toBeInTheDocument())
      await act(() => annulable.mock.calls[0][0].onUndo())
      expect(await screen.findByRole('button', { name: 'Retour dépôt' })).toBeEnabled()
    })
  })

  describe('Sécurité et chargement sans réseau (B11)', () => {
    const applique = async (ops) => ({ data: { results: ops.map((o) => ({ client_op_id: o.client_op_id, status: 'applied' })) } })
    const CONSIGNES = { signe: false, items: [{ cle: 'epi', libelle: 'EPI portés', coche: false }] }
    const PREPARATION = { tout_charge: false, completion: 0, nb_manques: 0, outils: [],
      materiel: [{ id: 5, designation: 'Panneau', quantite_requise: '2', charge: false }] }
    const revenir = async () => {
      serveur()
      api.syncField.mockImplementation(applique)
      // Panneau seul : personne d'autre ne vide la file ni ne l'annonce.
      await act(async () => { await fieldOutbox.flush(); notifyOfflineOutboxChange() })
      await waitFor(async () => expect(await fieldOutbox.count()).toBe(0))
      await act(async () => {})
    }

    it('la signature se garde après les coches, ne se refait pas, et part au retour', async () => {
      await readCache.put('securite', 77, CONSIGNES)
      coupure()
      const onglet = render(<SafetyPanel intervention={ARRET} />)
      await userEvent.click(await screen.findByRole('checkbox', { name: 'EPI portés' }))
      const signer = screen.getByRole('button', { name: 'Signer les consignes' })
      await waitFor(() => expect(signer).toBeEnabled())
      await userEvent.click(signer)
      expect(await screen.findByText('Signé — à envoyer')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Signer les consignes' })).not.toBeInTheDocument()
      expect(screen.getByRole('checkbox', { name: 'EPI portés' })).toBeDisabled()
      expect((await fieldOutbox.pending()).map((o) => o.op_type))
        .toEqual([FIELD_OPS.COCHER_SAFETY, FIELD_OPS.SIGNER_SAFETY])
      expect(api.signerSafety).not.toHaveBeenCalled()

      // Rouvert sans réseau : toujours signé, sans second bouton.
      onglet.unmount()
      render(<SafetyPanel intervention={ARRET} />)
      expect(await screen.findByText('Signé — à envoyer')).toBeInTheDocument()

      await revenir()
      expect(api.syncField.mock.calls.flatMap((c) => c[0].map((o) => o.op_type)))
        .toEqual([FIELD_OPS.COCHER_SAFETY, FIELD_OPS.SIGNER_SAFETY])
    })

    it('sur le toit : arrivée puis signature gardées ouvrent la pose et les photos', async () => {
      api.getMaTournee.mockResolvedValue({ data: { stops: [{ ...ARRET, arrivee_site_le: null, statut: 'en_route' }] } })
      api.getSafety.mockResolvedValue({ data: CONSIGNES })
      const { container } = page()
      const arriver = await screen.findByRole('button', { name: 'Check-in (arrivée)' })
      await waitFor(async () => expect(await readCache.get('securite', 77)).toBeTruthy())
      coupure()
      await userEvent.click(arriver)
      await userEvent.click(await screen.findByRole('checkbox', { name: 'EPI portés' }))
      const signer = screen.getByRole('button', { name: 'Signer les consignes' })
      await waitFor(() => expect(signer).toBeEnabled())
      await userEvent.click(signer)
      await waitFor(() => expect(container.querySelector('.ch-toit__courante')).toHaveAttribute('data-etape', 'Pose et photos'))
    })

    it('« Tout est chargé » se confirme sans réseau, une fois, sur la liste gardée', async () => {
      await readCache.put('preparation', 77, PREPARATION)
      coupure()
      const vue = render(<MemoryRouter><PreparationPanel intervention={ARRET} versDemandeAchat={false} /></MemoryRouter>)
      await userEvent.click(await screen.findByRole('checkbox'))
      // B5-10 — la barre suit les cases gardées sur le téléphone, jamais « 0 % » quand tout est coché.
      expect(await screen.findByText('100%')).toBeInTheDocument()
      const confirmer = screen.getByRole('button', { name: 'Confirmer « Tout est chargé »' })
      await waitFor(() => expect(confirmer).toBeEnabled())
      await userEvent.click(confirmer)
      expect(await screen.findByRole('button', { name: 'Tout est chargé — à envoyer' })).toBeDisabled()
      expect((await fieldOutbox.pending()).map((o) => o.op_type))
        .toEqual([FIELD_OPS.COCHER_MATERIEL, FIELD_OPS.CONFIRMER_CHARGE])

      vue.unmount()
      render(<MemoryRouter><PreparationPanel intervention={ARRET} versDemandeAchat={false} /></MemoryRouter>)
      expect(await screen.findByRole('checkbox')).toBeChecked()
      expect(screen.getByRole('button', { name: 'Tout est chargé — à envoyer' })).toBeDisabled()

      api.getPreparation.mockResolvedValue({ data: { ...PREPARATION, tout_charge: true,
        materiel: [{ ...PREPARATION.materiel[0], charge: true }] } })
      await revenir()
      api.getPreparation.mockResolvedValue({ data: { ...PREPARATION, tout_charge: true } })
      expect(await screen.findByRole('button', { name: 'Tout est chargé' })).toBeDisabled()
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

    it('Sécurité : les consignes du catalogue par leur mot du métier (maquette), jamais leur phrase', async () => {
      api.getSafety.mockResolvedValue({ data: { signe: true, items: [
        ['epi_portes', 'EPI portés (casque, gants, chaussures, harnais si hauteur)'], ['consignation_electrique', 'Consignation électrique effectuée (VAT)'],
        ['zone_securisee', 'Zone de travail balisée et sécurisée'],
      ].map(([cle, libelle]) => ({ cle, libelle, coche: true })) } })
      toit(ARRET)
      expect(await screen.findByText('EPI, consignation, balisage')).toBeInTheDocument()
    })

    it.each([
      ['panneaux', [['Panneau mono 550W', 216]]],
      ['panneaux et onduleurs', [['Panneau mono 550W', 216], ['Onduleur 100 kW', 2]]],
      ['appareils', [['Panneau mono 550W', 10], ['Batterie 5 kWh', 1]]],
      ['appareils', []],
    ])('Numéros de série : « %s » selon ce que le total compte', async (mot, produits) => {
      api.getSerialsAttendus.mockResolvedValue({ data: { produits: produits.map(([designation, attendu]) => ({ designation, attendu })) } })
      const { container } = toit({ ...ARRET, series: { jour: 0, faits: 96, total: 216 } })
      await screen.findByText('Rails posés')
      await waitFor(() => expect(container.querySelector('[data-compteur="series"] > span > span').textContent).toBe(`96 / 216 ${mot}`))
    })

    it('hors réseau, ni photo gardée ni case cochée n’ouvrent de message : la tuile et « à envoyer » le disent', async () => {
      const dire = vi.spyOn(toast, 'success')
      const { container } = toit(ARRET)
      const caseRails = await screen.findByRole('checkbox', { name: /Rails posés/ })
      await userEvent.click(await screen.findByRole('button', { name: /^Rails/ }))
      coupure()
      await userEvent.upload(container.querySelector('footer input[type=file]'), photo())
      await waitFor(() => expect(container.querySelector('.ch-toit__tuile')).toHaveAttribute('data-attente'))
      await userEvent.click(caseRails)
      await waitFor(async () => expect(await fieldOutbox.pending()).toHaveLength(1))
      expect(await screen.findByText(/2 à envoyer/)).toBeInTheDocument()
      expect(dire).not.toHaveBeenCalled()
      dire.mockRestore()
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
})

describe('Envois, images et gestes refusés', () => {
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
  const CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)),
    '../../styles/chantiers/68-sur-le-toit.css'), 'utf8')

  beforeEach(() => {
    reseau.mockReturnValue(true)
    vignettes.garderDepuisImage.mockReset()
    vignettes.lireVignette.mockResolvedValue(null)
    api.getPhotos.mockResolvedValue(PHOTOS())
    api.getSafety.mockResolvedValue({ data: { signe: true, items: [] } })
    api.getChecklist.mockResolvedValue({ data: { items: [] } })
    for (const nom of ['getSerials', 'getSerialsAttendus', 'getMemos', 'getPreparation']) api[nom].mockResolvedValue({ data: [] })
    api.getInstallation.mockResolvedValue({ data: {} })
    api.ajouterPhotoMuet.mockResolvedValue({ data: {} })
  })

  const toit = (stop = {}, adresse = '/') => render(
    <MemoryRouter initialEntries={[adresse]}><SurLeToit intervention={{ ...ARRET, ...stop }} /></MemoryRouter>)
  const photo = () => new File(['jpg'], 'p.jpg', { type: 'image/jpeg' })
  const pastille = (c) => c.querySelector('.ch-toit__envoi')
  const tuile = (c) => c.querySelector('.ch-toit__tuile')
  const dore = () => screen.getByRole('button', { name: 'Prendre la photo suivante' })

  it('« ? Aide » dans le bandeau du chantier et du détail, et ouvre le panneau (B05)', async () => {
    const moi = vi.spyOn(axiosApi, 'get').mockResolvedValue({ data: exempleContrat('onboarding', 'prise_en_main_moi') })
    try {
      const { container } = toit()
      const bouton = await screen.findByRole('button', { name: 'Aide' })
      expect(container.querySelector('.ch-toit__tete')).toContainElement(bouton)
      await userEvent.click(bouton)
      expect(await screen.findByRole('complementary', { name: 'Aide' })).toBeInTheDocument()
    } finally { moi.mockRestore() }
  })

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
      expect(pastille(container).querySelector('svg')).toHaveClass('lucide-check')
      expect(CSS).toMatch(/\.ch-envoi\[data-etat='tout'\], [^{]+\{ border-color: var\(--ch-filet\); background: var\(--ch-surface\)/)
      expect(CSS).toMatch(/\.ch-envoi\[data-etat='tout'\] svg \{ color: var\(--ch-ok\)/)
    })

    it('pastille sans réseau et rien à envoyer : « Hors ligne », sans coche verte', async () => {
      const { container } = toit()
      await screen.findByText('Rails')
      reseau.mockReturnValue(false)
      await act(async () => { window.dispatchEvent(new Event('offline')) })
      expect(pastille(container)).toHaveTextContent(/^Hors ligne$/)
      expect(pastille(container)).toHaveAttribute('data-etat', 'hors-ligne')
      reseau.mockReturnValue(true)
      await act(async () => { window.dispatchEvent(new Event('online')) })
      expect(pastille(container)).toHaveAttribute('data-etat', 'tout')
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

    it('le bouton photo fermé se voit fermé : ni fond doré, ni ombre d’action', () => {
      const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'styles', 'chantiers', '68-sur-le-toit.css'), 'utf8')
      const ferme = css.split('}').find((r) => r.split('{')[0].trim().endsWith('.chantiers-v2.ch-toit .ch-toit__or:disabled')) ?? ''
      expect(ferme).toContain('background: var(--ch-surface-2)')
      expect(ferme).toContain('color: var(--ch-texte-2)')
      expect(ferme).toContain('box-shadow: inset 0 0 0 1px var(--ch-filet)')
      expect(ferme).toContain('cursor: not-allowed')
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
      // Le panneau lit les consignes APRÈS l'écran : le serveur ne se rétablit qu'une fois son échec affiché.
      const reessayer = await screen.findByRole('button', { name: 'Réessayer' })
      api.getSafety.mockResolvedValue({ data: { signe: true, items: [] } })
      await userEvent.click(reessayer)
      await waitFor(() => expect(dore()).toBeEnabled())
    })
    it('consignes ratées par l’écran, lues par le panneau juste après : le bouton s’ouvre sans « Réessayer »', async () => {
      api.getSafety.mockRejectedValueOnce({ response: { status: 500, data: {} } })
      toit()
      await waitFor(() => expect(dore()).toBeEnabled())
      expect(api.getSafety).toHaveBeenCalledTimes(2)
      expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument()
    })
    it('corbeille d’un relevé et d’une photo : cachée si le serveur la refuserait, offerte sinon', async () => {
      const lignes = [{ peut_supprimer: false }, { peut_supprimer: true }, {}]
      api.getSerials.mockResolvedValue({ data: lignes.map((l, i) => ({ id: i, numero_serie: `SN-${i}`, ...l })) })
      const vue = render(<SerialsPanel intervention={ARRET} />)
      expect(await screen.findByText('SN-0')).toBeInTheDocument()
      expect(screen.getAllByTitle('Supprimer').map((b) => b.getAttribute('aria-label')))
        .toEqual(['Supprimer le numéro SN-1', 'Supprimer le numéro SN-2'])
      vue.unmount()
      api.getPhotos.mockResolvedValue(PHOTOS([slot('rails', 'Rails', lignes.map((l, i) => ({ ...PRISE, id: i, filename: `p${i}.jpg`, ...l })))]))
      render(<MemoryRouter><PhotosPanel intervention={ARRET} /></MemoryRouter>)
      expect(await screen.findByRole('button', { name: 'Voir la photo p0.jpg' })).toBeInTheDocument()
      expect(screen.getAllByTitle('Mettre la photo à la corbeille').map((b) => b.getAttribute('aria-label')))
        .toEqual(['Mettre la photo p1.jpg à la corbeille', 'Mettre la photo p2.jpg à la corbeille'])
    })
    it('T4-TOIT-6 et G8 — chevron dans « Check-list » ; « Arrivée » s’ouvre sur place et mène au détail', async () => {
      const { container } = toit()
      await screen.findByRole('button', { name: /^Rails/ })
      expect(container.querySelector('.ch-toit__rang-lien > span:first-child > svg')).not.toBeNull()
      await userEvent.click(screen.getByRole('button', { name: /^Arrivée, faite/ }))
      expect(await screen.findByRole('dialog', { name: 'Arrivée' })).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Tout le détail de l’intervention' }))
      expect(await screen.findByRole('navigation', { name: 'Parties de l’intervention' })).toBeInTheDocument()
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

    it('refus déjà renvoyé avec succès quand le message allait sortir : rien ne reste à l’écran', async () => {
      const dire = vi.spyOn(toast, 'error')
      const err = { refusGarde: true }
      expect(await direRefus('checklist:40:a', 'Erreur serveur.', err)).toBe(false)
      expect(dire).not.toHaveBeenCalled()
      // Un refus que la file n'a pas gardé se dit toujours.
      expect(await direRefus('checklist:40:a', 'Refusé.', {})).toBe(true)
      expect(dire).toHaveBeenCalledWith('Refusé.', { id: 'checklist:40:a' })
      dire.mockRestore()
    })

    it('T6-TOIT-1 — coche refusée : la case revient, « 1 en échec » avec son motif ; l’appui réessaie', async () => {
      api.getChecklist.mockResolvedValue({ data: { items: [{ cle: 'a', libelle: 'Serrage', fait: false }] } })
      api.cocherChecklistMuet.mockRejectedValue({ response: { status: 500, data: { detail: 'Le serveur a refusé.' } } })
      api.syncField.mockRejectedValue({ response: { status: 500, data: { detail: 'Le serveur a refusé.' } } })
      const { container } = toit()
      await userEvent.click(await screen.findByRole('checkbox', { name: 'Serrage' }))
      const reessayer = await screen.findByRole('button', { name: '1 en échec. Réessayer maintenant' })
      expect(screen.getByRole('checkbox', { name: 'Serrage' })).not.toBeChecked()
      expect(pastille(container)).toHaveAttribute('data-etat', 'echec')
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

    it('coche refusée puis acceptée au renvoi : le point est fait dès l’accord, le texte du refus part avec lui', async () => {
      api.getChecklist.mockResolvedValue({ data: { items: [{ cle: 'a', libelle: 'Serrage', fait: false }] } })
      const refus = { response: { status: 500, data: { detail: 'Le serveur a refusé.' } } }
      api.cocherChecklistMuet.mockRejectedValue(refus)
      api.syncField.mockRejectedValue(refus)
      const { container } = toit()
      await userEvent.click(await screen.findByRole('checkbox', { name: 'Serrage' }))
      const reessayer = await screen.findByRole('button', { name: '1 en échec. Réessayer maintenant' })
      await waitFor(() => expect(reessayer).toBeEnabled())
      api.syncField.mockImplementation(async (ops) => ({ data: { results: ops.map((o) => ({ client_op_id: o.client_op_id, status: 'applied' })) } }))
      api.getChecklist.mockReturnValue(new Promise(() => {})) // la relecture tarde
      await userEvent.click(reessayer)
      await waitFor(() => expect(pastille(container)).toHaveTextContent('Tout est envoyé'))
      expect(screen.queryByText(/Le serveur a refusé/)).toBeNull()
      // La carte ne montre que les points à faire : le point accepté en sort.
      await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Serrage' })).toBeNull())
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
})

describe('Rafale — chaque photo à son emplacement', () => {
  const slot = (cle, libelle) => ({ cle, libelle, obligatoire: false, photos: [] })
  const photo = (nom) => new File([nom], `${nom}.jpg`, { type: 'image/jpeg' })

  beforeEach(() => {
    reseau.mockReturnValue(true)
    URL.createObjectURL ??= () => 'blob:x'
    api.getPhotos.mockResolvedValue({ data: { autres: [], obligatoires_manquants: [],
      groupes: { pendant: [slot('rails', 'Rails'), slot('coffret', 'Coffret')] } } })
    api.ajouterPhoto.mockResolvedValue({ data: {} })
  })

  const prendre = async (container, rang, nom) => {
    await userEvent.click((await screen.findAllByRole('button', { name: /Rafale/ }))[rang])
    await userEvent.upload(container.querySelector('input[type=file][multiple]'), photo(nom))
  }

  describe('PhotosPanel — rafale, tour 4', () => {
    it('« à vérifier », jamais « en attente » ; chaque geste fait 44 px', async () => {
      const { container } = render(<MemoryRouter><PhotosPanel intervention={{ id: 77 }} /></MemoryRouter>)
      await prendre(container, 0, 'a')
      expect(await screen.findByText(/^1 photo à vérifier — Rails$/)).toBeInTheDocument()
      expect(screen.queryByText(/en attente/)).not.toBeInTheDocument()
      for (const nom of ['Pivoter la photo', 'Retirer la photo']) expect(screen.getByRole('button', { name: nom })).toHaveClass('size-11')
      for (const nom of [/^Envoyer 1 photo$/, 'Tout effacer']) expect(screen.getByRole('button', { name: nom })).toHaveClass('min-h-11')
      // Rien ne doit partir seul pendant le test suivant (une rafale fermée est gardée et envoyée).
      await userEvent.click(screen.getByRole('button', { name: 'Tout effacer' }))
    })

    it('deux emplacements avant l’envoi : chaque photo garde le sien', async () => {
      const { container } = render(<MemoryRouter><PhotosPanel intervention={{ id: 77 }} /></MemoryRouter>)
      await prendre(container, 0, 'a')
      await prendre(container, 1, 'b')
      expect(await screen.findByText('2 photos à vérifier — Rails, Coffret')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Envoyer 2 photos' }))
      await waitFor(() => expect(api.ajouterPhoto).toHaveBeenCalledTimes(2))
      expect(api.ajouterPhoto.mock.calls.map((c) => c[2])).toEqual(['rails', 'coffret'])
    })
  })
})

// Sortie de lot 5, D2 — après le check-in, « Sur le toit » taisait le chargement non confirmé que « Ma journée » dit.
describe('Sur le toit — arrivée déclarée, chargement pas confirmé', () => {
  const arret = (plus) => ({
    ...exempleContrat('installations', 'ma_tournee_journee').stops[0], id: 77, installation: 40, statut: 'a_preparer',
    arrivee_site_le: new Date().toISOString(), retour_depot_le: null, preparation_confirmee: false, ...plus,
  })
  const monter = async (plus) => {
    render(<MemoryRouter><SurLeToit intervention={arret(plus)} /></MemoryRouter>)
    await screen.findByText((_t, el) => /^Étape \d sur 5$/.test(el.textContent.trim()), { selector: 'p' })
  }
  beforeEach(() => {
    reseau.mockReturnValue(true)
    api.getPhotos.mockResolvedValue({ data: { autres: [], obligatoires_manquants: [], groupes: {} } })
    api.getSafety.mockResolvedValue({ data: { signe: true, items: [] } })
    api.getChecklist.mockResolvedValue({ data: { items: [] } })
    api.getSerialsAttendus.mockResolvedValue({ data: [] })
    api.getPreparation?.mockResolvedValue({ data: { completion: 0, materiel: [], outils: [] } })
  })

  it('le rappel de Ma journée est dit, et son geste ouvre la préparation', async () => {
    await monter()
    expect(screen.getByText(/^Arrivée déclarée à .*« À préparer » : le chargement n.est pas confirmé\.$/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer le chargement' }))
    expect(await screen.findByRole('navigation', { name: 'Parties de l’intervention' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Préparation', pressed: true })).toBeInTheDocument()
  })

  it.each([
    ['chargement confirmé', { preparation_confirmee: true }],
    ['statut déjà « sur site »', { statut: 'sur_site' }],
  ])('%s : rien à rappeler', async (_cas, plus) => {
    await monter(plus)
    expect(screen.queryByText(/chargement n.est pas confirmé/)).toBeNull()
  })

  it('sans le droit de confirmer : prévenir le responsable, sans bouton', async () => {
    await monter({ ecritures: { confirmer_charge: false } })
    expect(screen.getByText(/pas confirmé\. Prévenez votre responsable\.$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirmer le chargement' })).toBeNull()
  })
})

describe('D-CHL5-75 — aucune photo de chantier avant la sécurité signée', () => {
  const PHRASE = 'Photo possible une fois la sécurité signée.'
  const consignes = (signe) => ({ data: { signe, items: [{ cle: 'epi', libelle: 'EPI portés', coche: true }] } })
  const monter = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>)
  const gestes = () => [/Photo$/, /Rafale$/, /Caméra$/].map((name) => screen.getByRole('button', { name }))

  beforeEach(() => {
    reseau.mockReturnValue(true)
    api.getPhotos.mockResolvedValue({ data: { autres: [], obligatoires_manquants: [],
      groupes: { pendant: [{ cle: 'rails', libelle: 'Rails', obligatoire: false, photos: [] }] } } })
    api.getSafety.mockResolvedValue(consignes(false))
    for (const nom of ['getSerials', 'getSerialsAttendus']) api[nom].mockResolvedValue({ data: [] })
  })

  it('photos de l’équipe : les trois prises attendent et disent pourquoi', async () => {
    monter(<PhotosPanel intervention={{ id: 77 }} terrain />)
    expect(await screen.findByText(PHRASE)).toBeInTheDocument()
    for (const geste of gestes()) expect(geste).toBeDisabled()
  })

  it('B5-11 — sous la phrase, un bouton mène à la signature de la sécurité', async () => {
    const Adresse = () => { const l = useLocation(); return <span data-testid="adresse">{l.pathname + l.search}</span> }
    monter(<><PhotosPanel intervention={{ id: 77 }} terrain /><Adresse /></>)
    await userEvent.click(await screen.findByRole('button', { name: 'Signer la sécurité' }))
    expect(screen.getByTestId('adresse')).toHaveTextContent('/ma-journee/sur-le-toit/77?detail=safety')
  })

  it('B5-11 — dans « Tout le détail », le même bouton ouvre la partie Sécurité, même si l’adresse la nommait déjà', async () => {
    render(<MemoryRouter initialEntries={['/x?detail=safety']}><SurLeToit intervention={{ id: 77 }} /></MemoryRouter>)
    const parties = within(await screen.findByRole('navigation', { name: 'Parties de l’intervention' }))
    await userEvent.click(parties.getByRole('button', { name: 'Photos' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Signer la sécurité' }))
    expect(parties.getByRole('button', { name: 'Sécurité' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('la signature, posée dans le panneau d’à côté, libère la photo sans quitter l’écran', async () => {
    api.signerSafety.mockImplementation(async () => { api.getSafety.mockResolvedValue(consignes(true)); return { data: {} } })
    monter(<><SafetyPanel intervention={{ id: 77 }} /><PhotosPanel intervention={{ id: 77 }} terrain /></>)
    await screen.findByText(PHRASE)
    await userEvent.click(await screen.findByRole('button', { name: 'Signer les consignes' }))
    await waitFor(() => expect(screen.queryByText(PHRASE)).not.toBeInTheDocument())
    for (const geste of gestes()) expect(geste).toBeEnabled()
  })

  it('sans réseau et sans consignes gardées, la photo reste possible', async () => {
    api.getSafety.mockRejectedValue(new Error('Network Error'))
    monter(<PhotosPanel intervention={{ id: 77 }} terrain />)
    await screen.findByText('Rails')
    await waitFor(() => { for (const geste of gestes()) expect(geste).toBeEnabled() })
    expect(screen.queryByText(/^Photo possible/)).not.toBeInTheDocument()
  })

  it('erreur du serveur : la photo attend, et les consignes se relisent sur place', async () => {
    api.getSafety.mockRejectedValueOnce({ response: { status: 500, data: {} } }).mockResolvedValue(consignes(true))
    monter(<PhotosPanel intervention={{ id: 77 }} terrain />)
    expect(await screen.findByText('Photo possible une fois les consignes lues.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Relire les consignes' }))
    await waitFor(() => { for (const geste of gestes()) expect(geste).toBeEnabled() })
  })

  it('au bureau, la photo ne dépend pas de la signature', async () => {
    monter(<PhotosPanel intervention={{ id: 77 }} />)
    await screen.findByText('Rails')
    for (const geste of gestes()) expect(geste).toBeEnabled()
    expect(api.getSafety).not.toHaveBeenCalled()
  })

  it('numéros de série : la photo de la plaque attend, le numéro se saisit', async () => {
    monter(<SerialsPanel intervention={{ id: 77 }} terrain />)
    expect(await screen.findByText(PHRASE)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Photo de la plaque' })).toBeDisabled()
    expect(screen.getByRole('textbox', { name: 'N° de série' })).toBeEnabled()
    expect(screen.getByRole('button', { name: /Ajouter le relevé/ })).toBeEnabled()
  })
})
