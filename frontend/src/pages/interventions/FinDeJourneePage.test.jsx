// La page ouverte par son adresse, avec le VRAI client HTTP et son message commun.
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AxiosError } from 'axios'

const toasts = vi.hoisted(() => [])
vi.mock('../../lib/toast', async (vrai) => {
  const v = await vrai()
  return { ...v, toastError: (m) => { toasts.push(m) } }
})
vi.mock('../../lib/monitoring', async () => (await import('../../test/mocksMaJournee')).monitoringMuet())

// La vraie « Fin de journée », sauf quand un cas ne juge que la page autour.
const doublure = vi.hoisted(() => ({ active: false, terminee: null }))
vi.mock('../../features/installations/terrain/FinDeJournee', async (vrai) => {
  const { default: Vraie, ...reste } = await vrai()
  function Choisie(props) {
    if (!doublure.active) return <Vraie {...props} />
    doublure.terminee = props.onTerminee
    return <p>Fin de journée de {props.stop.id}</p>
  }
  return { ...reste, default: Choisie }
})

import api from '../../api/axios'
import { finDeCoupure } from '../../lib/apiError'
import { FinDeJourneePage } from './MaJourneePage'
import { ConfirmContext } from '../../providers/confirm-context'
import { binaryOutbox, fieldOutbox, FIELD_OPS, queuePhoto, withOfflineFallback } from '../../features/installations/offline/fieldOutbox'
import installationsApi from '../../api/installationsApi'
import { readCache } from '../../features/offlinesync/readCache'
import { todayLocalIso } from '../../lib/dateLocale'
import { exempleContrat } from '../../test/fixtures/contractSamples'

const TOURNEE = exempleContrat('installations', 'ma_tournee_journee')
const ARRET = { ...TOURNEE.stops[0], statut: 'sur_site', retour_depot_le: null, jour_chantier: { n: 2, total: 4 } }
const TOURNEE_DU_JOUR = todayLocalIso()
const adaptateur = api.defaults.adapter
let coupe = false

beforeEach(() => {
  coupe = false
  toasts.length = 0
  localStorage.clear()
  finDeCoupure()
  api.defaults.adapter = async (config) => {
    if (coupe) throw new AxiosError('Network Error', 'ERR_NETWORK', config)
    const data = config.url.includes('ma-tournee') ? { ...TOURNEE, stops: [ARRET] } : config.url.includes('historique') ? [] : {}
    return { status: 200, data, headers: {}, config, statusText: '' }
  }
})
afterEach(async () => {
  api.defaults.adapter = adaptateur
  await Promise.all([fieldOutbox.clear(), binaryOutbox.clear(), readCache.vider()])
})

it('T4-FIN-2 — terminer sans réseau, mot compris : gardé et dit ; « Connexion perdue » ne sort jamais', async () => {
  render(
    <ConfirmContext.Provider value={() => Promise.resolve(true)}>
      <MemoryRouter initialEntries={[`/ma-journee/fin-de-journee/${ARRET.id}`]}>
        <Routes><Route path="/ma-journee/fin-de-journee/:id" element={<FinDeJourneePage />} /></Routes>
      </MemoryRouter>
    </ConfirmContext.Provider>)
  await userEvent.type(await screen.findByLabelText("Note pour l'équipe de demain"), 'Quatre rails')
  coupe = true
  await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
  expect(await screen.findByText(/Journée terminée à .*Gardé sur le téléphone, envoyé au retour du réseau/)).toBeInTheDocument()
  await waitFor(async () => expect((await fieldOutbox.pending()).map((o) => o.op_type)).toEqual([FIELD_OPS.RETOUR]))
  expect(await binaryOutbox.count()).toBe(1)
  expect(toasts).toEqual([])
})

it('FID6-10 — le chantier de demain, servi avec la journée, arrive jusqu’au pied de l’écran', async () => {
  const servir = api.defaults.adapter
  api.defaults.adapter = async (config) => (config.url.includes('photos-client')
    ? { status: 200, data: exempleContrat('installations', 'intervention_photos_client'), headers: {}, config, statusText: '' }
    : config.url.includes('ma-tournee')
      ? { status: 200, data: { ...TOURNEE, stops: [{ ...ARRET, installation: TOURNEE.demain.installation }] }, headers: {}, config, statusText: '' }
      : servir(config))
  render(
    <MemoryRouter initialEntries={[`/ma-journee/fin-de-journee/${ARRET.id}`]}>
      <Routes><Route path="/ma-journee/fin-de-journee/:id" element={<FinDeJourneePage />} /></Routes>
    </MemoryRouter>)
  expect(await screen.findByText(/^Le client verra : étape, .* par le bureau, retour demain\.$/)).toBeInTheDocument()
})

it('pendant le chargement, et journée non lue : « Retour à Ma journée » reste offert', async () => {
  let echouer
  api.defaults.adapter = (config) => (config.url.includes('ma-tournee')
    ? new Promise((_ok, ko) => { echouer = () => ko(new AxiosError('Network Error', 'ERR_NETWORK', config)) })
    : Promise.resolve({ status: 200, data: {}, headers: {}, config, statusText: '' }))
  render(
    <MemoryRouter initialEntries={[`/ma-journee/fin-de-journee/${ARRET.id}`]}>
      <Routes>
        <Route path="/ma-journee/fin-de-journee/:id" element={<FinDeJourneePage />} />
        <Route path="/ma-journee" element={<p>ma journée ouverte</p>} />
      </Routes>
    </MemoryRouter>)
  expect(screen.getByText(/Chargement…/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Retour à Ma journée' })).toBeInTheDocument()
  await waitFor(() => expect(echouer).toBeTypeOf('function'))
  echouer()
  await screen.findByText(/Journée non chargée/)
  await userEvent.click(screen.getByRole('link', { name: 'Retour à Ma journée' }))
  expect(screen.getByText('ma journée ouverte')).toBeInTheDocument()
})

describe('un geste gardé dans la file ne déclenche jamais « Connexion perdue »', () => {
  const cocher = () => withOfflineFallback(() => installationsApi.cocherChecklist(12, { cle: 'a', fait: true }),
    FIELD_OPS.COCHER_CHECKLIST, { chantier: 12, cle: 'a', fait: true })
  // Ce que le cadre de l'ERP lit en arrivant sur « Ma journée », sans rien demander de muet.
  const lireLeCadre = () => Promise.allSettled([api.get('/notifications/attention-summary/'), api.get('/parametres/')])
  let enLigne
  beforeEach(() => { enLigne = vi.spyOn(window.navigator, 'onLine', 'get') })
  afterEach(() => enLigne.mockRestore())

  it.each([['téléphone hors ligne', false], ['réseau mort, téléphone « en ligne »', true]])('%s : coche puis écran suivant, aucun message', async (_nom, etat) => {
    coupe = true
    enLigne.mockReturnValue(etat)
    expect(await cocher()).toMatchObject({ queued: true })
    await lireLeCadre()
    expect(toasts).toEqual([])
  })
  it('photo prise hors ligne puis écran suivant : aucun message', async () => {
    coupe = true
    enLigne.mockReturnValue(false)
    await queuePhoto(new File(['x'], 'p.jpg', { type: 'image/jpeg' }), { intervention: 4, slot: 'rails' })
    await lireLeCadre()
    expect(toasts).toEqual([])
  })
  it('sans aucun geste, une lecture hors ligne ne dit rien ; une écriture perdue se dit', async () => {
    coupe = true
    enLigne.mockReturnValue(false)
    await lireLeCadre()
    expect(toasts).toEqual([])
    await Promise.allSettled([api.post('/installations/essai/', {})])
    expect(toasts).toHaveLength(1)
  })
  it('le réseau revenu, une nouvelle coupure sans geste est redite une fois', async () => {
    coupe = true
    await cocher()
    coupe = false
    await lireLeCadre()
    coupe = true
    await lireLeCadre()
    expect(toasts).toHaveLength(1)
    expect(toasts[0]).toMatch(/Connexion perdue/)
  })
})

describe('sur les écrans de « Ma journée », seul l’écran dit ses pannes', () => {
  const ADRESSE = window.location.pathname
  afterEach(() => window.history.replaceState({}, '', ADRESSE))

  it.each([['réseau coupé', 'ERR_NETWORK'], ['délai dépassé', 'ECONNABORTED']])('%s : une lecture de fond ne lève aucun message, une écriture se dit', async (_nom, code) => {
    api.defaults.adapter = async (config) => { throw new AxiosError('sans réponse', code, config) }
    window.history.replaceState({}, '', '/ma-journee')
    await Promise.allSettled([api.get('/notifications/attention-summary/'), api.get('/core/jobs-status/')])
    expect(toasts).toEqual([])
    await Promise.allSettled([api.post('/installations/essai/', {})])
    expect(toasts).toHaveLength(1)
    // Ailleurs dans l'ERP, la même lecture se dit comme avant.
    finDeCoupure()
    window.history.replaceState({}, '', '/chantiers')
    await Promise.allSettled([api.get('/core/jobs-status/')])
    expect(toasts).toHaveLength(2)
  })

  it('numéro de série déjà relevé : le message commun se tait, la feuille le dit', async () => {
    api.defaults.adapter = async (config) => {
      throw new AxiosError('409', 'ERR_BAD_REQUEST', config, null, { status: 409, data: { numero_serie: ['N° de série déjà relevé.'] }, headers: {}, config })
    }
    await expect(installationsApi.ajouterSerial(4, { designation: 'Onduleur', numero_serie: 'SN-1' })).rejects.toMatchObject({ response: { status: 409 } })
    expect(toasts).toEqual([])
  })
})

describe('Page gardée quand le réseau tombe', () => {
  const TITRE = `Fin de journée de ${ARRET.id}`

  const ouvrir = () => render(
    <MemoryRouter initialEntries={[`/ma-journee/fin-de-journee/${ARRET.id}`]}>
      <Routes><Route path="/ma-journee/fin-de-journee/:id" element={<FinDeJourneePage />} /></Routes>
    </MemoryRouter>)

  beforeEach(() => { doublure.active = true })
  afterEach(() => { doublure.active = false })

  // Le retour noté fait passer à « Terminée » : ce second envoi ne part pas s'il sera refusé.
  it.each([
    ['refusé', { statut: false }, 0, false],
    ['accepté', { statut: true }, 1, true],
    ['clé non servie', undefined, 1, true],
  ])('changement de statut %s après le retour', async (_nom, ecritures, envois, applique) => {
    const changer = vi.spyOn(installationsApi, 'updateIntervention').mockResolvedValue({ data: { id: ARRET.id, statut: 'terminee' } })
    onTestFinished(() => changer.mockRestore())
    const normal = api.defaults.adapter
    api.defaults.adapter = async (config) => (config.url.includes('ma-tournee')
      ? { status: 200, data: { ...TOURNEE, stops: [{ ...ARRET, ecritures, retour_depot_le: '2026-12-18T17:30:00Z' }] }, headers: {}, config, statusText: '' }
      : normal(config))
    ouvrir()
    await screen.findByText(TITRE)
    let issue
    await act(async () => { issue = await doublure.terminee({ ...ARRET, ecritures }) })
    expect(issue).toMatchObject({ cible: 'terminee', applique })
    expect(changer).toHaveBeenCalledTimes(envois)
  })

  describe('Fin de journée ouverte par son adresse', () => {
    it('terminer sans réseau ne vide pas l’écran, et la rouvrir sans réseau la montre', async () => {
      const { unmount } = ouvrir()
      await screen.findByText(TITRE)
      coupe = true
      await act(() => doublure.terminee(null))
      expect(screen.getByText(TITRE)).toBeInTheDocument()
      unmount()
      ouvrir()
      expect(await screen.findByText(TITRE)).toBeInTheDocument()
    })

    it('jamais lue et sans réseau : la panne est dite, pas « pas dans votre journée »', async () => {
      coupe = true
      ouvrir()
      expect(await screen.findByText(/Journée non chargée/)).toBeInTheDocument()
      coupe = false
      await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
      await waitFor(() => expect(screen.getByText(TITRE)).toBeInTheDocument())
    })
  })
})

describe('réseau muet (connecté, aucune réponse)', () => {
  it('la journée gardée s’affiche avec son heure et le bouton retour ; la réponse tardive la remplace', async () => {
    await readCache.put('tournee', TOURNEE_DU_JOUR, [ARRET])
    let repondre
    const normal = api.defaults.adapter
    api.defaults.adapter = (config) => (config.url.includes('ma-tournee')
      ? new Promise((ok) => { repondre = () => ok(normal(config)) }) : normal(config))
    render(
      <MemoryRouter initialEntries={[`/ma-journee/fin-de-journee/${ARRET.id}`]}>
        <Routes><Route path="/ma-journee/fin-de-journee/:id" element={<FinDeJourneePage />} /></Routes>
      </MemoryRouter>)
    expect(await screen.findByText(/^données de \d{2}:\d{2}$/, {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retour à Ma journée' })).toBeInTheDocument()
    await act(async () => { repondre() })
    expect(await screen.findByText("rempli par l'appli")).toBeInTheDocument()
    expect(toasts).toEqual([])
  })
})

// B4-01 — la signature ne se fait pas sur cet écran : il dit où, et y mène.
describe('B4-01 — dernier jour sans signature', () => {
  const REPERE = '[data-aide="geste-signer-fin-journee"]'
  const monter = (plus) => {
    const servir = api.defaults.adapter
    api.defaults.adapter = async (config) => (config.url.includes('ma-tournee')
      ? { status: 200, data: { ...TOURNEE, stops: [{ ...ARRET, jour_chantier: { n: 1, total: 1 }, ...plus }] }, headers: {}, config, statusText: '' }
      : servir(config))
    return render(
      <MemoryRouter initialEntries={[`/ma-journee/fin-de-journee/${ARRET.id}`]}>
        <Routes>
          <Route path="/ma-journee/fin-de-journee/:id" element={<FinDeJourneePage />} />
          <Route path="/ma-journee/sur-le-toit/:id" element={<AdresseDite />} />
        </Routes>
      </MemoryRouter>)
  }
  const AdresseDite = () => { const { pathname, search } = useLocation(); return <p>ouvert {pathname + search}</p> }

  it('pas signé : dit où le client signe et y mène ; « Terminer » ne porte pas le repère', async () => {
    const { container } = monter({ signe_le: null })
    const aller = await screen.findByRole('button', { name: 'Faire signer le client' })
    expect(screen.getByText(/Le client n’a pas encore signé/)).toBeInTheDocument()
    expect(container.querySelector(REPERE)).toBeNull()
    await userEvent.click(aller)
    expect(screen.getByText(`ouvert /ma-journee/sur-le-toit/${ARRET.id}?detail=signature`)).toBeInTheDocument()
  })

  it('signé : rien à redire, le repère est sur « Terminer la journée »', async () => {
    const { container } = monter({ signe_le: '2026-12-18T16:00:00Z' })
    const terminer = await screen.findByRole('button', { name: /Terminer la journée/ })
    expect(terminer).toHaveAttribute('data-aide', 'geste-signer-fin-journee')
    expect(container.querySelectorAll(REPERE)).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Faire signer le client' })).toBeNull()
  })
})

// B4-02 — revenu après un refus, l'écran dit la raison que le serveur sert, et son geste la lève.
describe('B4-02 — intervention non terminée relue', () => {
  const monter = (plus) => {
    const servir = api.defaults.adapter
    api.defaults.adapter = async (config) => (config.url.includes('ma-tournee')
      ? { status: 200, headers: {}, config, statusText: '', data: { ...TOURNEE, stops: [{ ...ARRET,
        statut: 'a_preparer', jour_chantier: { n: 1, total: 1 }, retour_depot_le: new Date().toISOString(),
        journee_terminee_le: new Date().toISOString(), ...plus }] } }
      : servir(config))
    return render(
      <MemoryRouter initialEntries={[`/ma-journee/fin-de-journee/${ARRET.id}`]}>
        <Routes>
          <Route path="/ma-journee/fin-de-journee/:id" element={<FinDeJourneePage />} />
          <Route path="/ma-journee/sur-le-toit/:id" element={<AdresseDite />} />
        </Routes>
      </MemoryRouter>)
  }
  const AdresseDite = () => { const { pathname, search } = useLocation(); return <p>ouvert {pathname + search}</p> }

  it('photos manquantes : la vraie raison, et « Ajouter les photos » y mène', async () => {
    const motif = 'Photos obligatoires manquantes avant « Terminée » : Avant.'
    monter({ refus_terminee: { motif, partie: 'photos' } })
    expect(await screen.findByRole('alert')).toHaveTextContent(motif)
    expect(screen.getByRole('alert')).not.toHaveTextContent('encore')
    expect(screen.queryByRole('button', { name: 'Ouvrir la liste de préparation' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter les photos' }))
    expect(screen.getByText(`ouvert /ma-journee/sur-le-toit/${ARRET.id}?detail=photos`)).toBeInTheDocument()
  })

  it('plus rien ne manque : le dit, sans envoyer vers la préparation', async () => {
    monter({ refus_terminee: { motif: null, partie: null } })
    expect(await screen.findByRole('alert')).toHaveTextContent('Plus rien ne manque')
    expect(screen.queryByRole('button', { name: 'Ouvrir la liste de préparation' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Terminer l’intervention' })).toBeInTheDocument()
  })
})
