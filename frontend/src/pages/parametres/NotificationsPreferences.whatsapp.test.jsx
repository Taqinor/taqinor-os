import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useNavigate } from 'react-router-dom'

vi.mock('../../lib/monitoring', () => ({
  isMonitoringEnabled: () => false,
  initMonitoring: () => Promise.resolve(false),
  captureException: () => {},
  bindCompany: () => {},
}))
vi.mock('../../api/notificationsApi', () => ({
  default: {
    getPreferences: vi.fn(), regler: vi.fn(), mesHeures: vi.fn(), reglerMesHeures: vi.fn(),
    essai: vi.fn(),
  },
}))
vi.mock('../../features/pwa/pushSubscribe', () => ({
  lireCanaux: vi.fn(),
  subscribeToPush: vi.fn(),
  unsubscribeFromPush: vi.fn(() => Promise.resolve({ ok: true })),
  noterChoixPush: vi.fn(),
}))

import notificationsApi from '../../api/notificationsApi'
import { lireCanaux, noterChoixPush, subscribeToPush } from '../../features/pwa/pushSubscribe'
import { nombreErreursEmises } from '../../lib/toast'
import NotificationsPreferences from './NotificationsPreferences'

const type = (event_type, event_label, famille, push, plus = {}) => ({
  event_type, event_label, famille, push, push_conseille: push, email: false,
  email_conseille: false, in_app: true, whatsapp: false, routable: false,
  obligatoire: false, personnel: false, ...plus,
})
const LISTE = [
  type('devis_accepted', 'Devis accepté', 'Devis et signatures', true),
  type('devis_opened', 'Proposition ouverte par le client', 'Devis et signatures', false),
  type('stock_low', 'Stock bas', 'Stock et achats', true, { email: true, personnel: true }),
  type('bcf_late', 'Bon de commande fournisseur en retard', 'Stock et achats', true),
  type('chat_mention', 'Vous avez été mentionné', 'Messages et annonces', true, { obligatoire: true }),
]
const CANAUX = { push: 'inactif', email_configure: true, adresse: 'salma@exemple.ma' }
const ouvrir = () => render(
  <MemoryRouter initialEntries={[`/${window.location.hash}`]}><NotificationsPreferences /></MemoryRouter>)

beforeEach(() => {
  notificationsApi.getPreferences.mockResolvedValue({ data: LISTE })
  lireCanaux.mockResolvedValue(CANAUX)
  const societe = { societe_debut: '08:30', societe_fin: '19:00', a_toute_heure: ['une alerte de sécurité', 'un nouveau prospect'] }
  const heures = (corps) => ({ data: {
    ...societe, debut: corps.debut || '08:30', fin: corps.fin || '19:00',
    personnelles: Boolean(corps.debut) } })
  notificationsApi.mesHeures.mockResolvedValue(heures({}))
  notificationsApi.reglerMesHeures.mockImplementation((corps) => Promise.resolve(heures(corps)))
  notificationsApi.regler.mockImplementation((reglages) => Promise.resolve({
    data: LISTE.map((t) => {
      const r = reglages.find((x) => x.event_type === t.event_type)
      return r && !r.defaut ? { ...t, ...r, personnel: true } : t
    }),
  }))
})
afterEach(() => { cleanup(); vi.clearAllMocks(); window.location.hash = '' })

describe('Mes notifications — par famille (NT-30)', () => {
  it('« Rien » coupe le stock en un geste, et « Annuler » rend chaque réglage d’avant', async () => {
    ouvrir()
    const stock = await screen.findByRole('radiogroup', { name: 'Stock et achats' })
    expect(within(stock).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Tout', 'Rien'])
    fireEvent.click(within(stock).getByRole('radio', { name: 'Rien' }))
    expect(notificationsApi.regler).toHaveBeenCalledWith([
      { event_type: 'stock_low', push: false, email: false },
      { event_type: 'bcf_late', push: false, email: false },
    ])
    fireEvent.click(within(stock).getByRole('radio', { name: 'Rien' }))
    expect(notificationsApi.regler).toHaveBeenCalledTimes(1) // double tape
    expect(await screen.findByText('Enregistré : Stock et achats sur « Rien »')).toBeInTheDocument()
    expect(within(stock).getByRole('radio', { name: 'Rien' })).toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: /^Annuler : / }))
    expect(notificationsApi.regler).toHaveBeenLastCalledWith([
      { event_type: 'stock_low', in_app: true, push: true, email: true },
      { event_type: 'bcf_late', defaut: true },
    ])
    await waitFor(() => expect(within(stock).getByRole('radio', { name: 'Tout' })).toBeChecked())
    expect(screen.queryByRole('button', { name: /^Annuler : / })).not.toBeInTheDocument()
  })

  it('offre « L’important » quand la famille mêle les deux, et le détail se cherche', async () => {
    ouvrir()
    const devis = await screen.findByRole('radiogroup', { name: 'Devis et signatures' })
    expect(within(devis).getByRole('radio', { name: 'L’important' })).toBeChecked()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Chercher un réglage' }), { target: { value: 'accepte' } })
    expect(screen.queryByRole('radiogroup', { name: 'Stock et achats' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('switch', { name: 'Devis accepté sur mes appareils' }))
    expect(notificationsApi.regler).toHaveBeenCalledWith([{ event_type: 'devis_accepted', push: false }])
  })

  it('ce qui part toujours n’est pas proposé', async () => {
    ouvrir()
    expect(await screen.findByText(/Toujours envoyées, sans réglage/)).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Messages et annonces' })).not.toBeInTheDocument()
  })

  it('« Régler » depuis la cloche ouvre la bonne famille', async () => {
    window.location.hash = '#stock_low'
    Element.prototype.scrollIntoView = vi.fn()
    ouvrir()
    expect(await screen.findByRole('switch', { name: 'Stock bas par e-mail' })).toBeChecked()
  })

  it('trois alertes aux noms voisins disent chacune quand elles partent', async () => {
    notificationsApi.getPreferences.mockResolvedValue({ data: [
      type('premier_contact_depasse', 'Nouveau lead sans premier contact', 'Prospects et relances', true),
      type('lead_non_contacte', 'Lead non contacté (SLA)', 'Prospects et relances', true),
      type('hot_lead_unread', 'Lead chaud pas encore contacté', 'Prospects et relances', true)] })
    window.location.hash = '#lead_non_contacte'
    Element.prototype.scrollIntoView = vi.fn()
    ouvrir()
    for (const quand of [/^Quelques minutes après/, /^Plus tard, si le prospect attend/, /publicité Meta/]) {
      expect(await screen.findByText(quand)).toBeInTheDocument()
    }
  })

  it('« Régler » sur la page déjà ouverte ouvre la famille et défile', async () => {
    const defiler = vi.fn()
    Element.prototype.scrollIntoView = defiler
    let aller
    const Navigateur = () => { aller = useNavigate(); return null }
    render(<MemoryRouter><Navigateur /><NotificationsPreferences /></MemoryRouter>)
    await screen.findByRole('radiogroup', { name: 'Stock et achats' })
    expect(screen.queryByRole('switch', { name: 'Stock bas par e-mail' })).not.toBeInTheDocument()
    act(() => { aller('/#stock_low') })
    expect(await screen.findByRole('switch', { name: 'Stock bas par e-mail' })).toBeInTheDocument()
    expect(defiler).toHaveBeenCalled()
  })

  it('un échec le dit et relit les réglages', async () => {
    ouvrir()
    const stock = await screen.findByRole('radiogroup', { name: 'Stock et achats' })
    notificationsApi.regler.mockRejectedValueOnce(new Error('réseau'))
    fireEvent.click(within(stock).getByRole('radio', { name: 'Rien' }))
    await waitFor(() => expect(notificationsApi.getPreferences).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(within(stock).getByRole('radio', { name: 'Tout' })).toBeChecked())
  })
})

describe('Reçu ces 7 derniers jours (NT-47)', () => {
  it('trente jours sans ouverture : une proposition, qui se refuse (NT-55)', async () => {
    const ignorer = (data) => data.map((t) => ({
      ...t, jamais_ouverte: t.event_type === 'bcf_late' && !t.personnel }))
    notificationsApi.getPreferences.mockResolvedValue({ data: ignorer(LISTE) })
    notificationsApi.regler.mockImplementation((reglages) => Promise.resolve({
      data: ignorer(LISTE.map((t) => (reglages[0].event_type === t.event_type && !reglages[0].defaut
        ? { ...t, ...reglages[0], personnel: true } : t))) }))
    ouvrir()
    const bloc = await screen.findByRole('region', { name: 'Jamais ouvertes depuis 30 jours' })
    expect(notificationsApi.regler).not.toHaveBeenCalled()
    fireEvent.click(within(bloc).getByRole('button', { name: /^Garder/ }))
    expect(notificationsApi.regler).toHaveBeenCalledWith([{ event_type: 'bcf_late', push: true, email: false }])
    await waitFor(() => expect(bloc).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /^Annuler : / }))
    fireEvent.click(await screen.findByRole('button', { name: /^Cloche seulement/ }))
    expect(notificationsApi.regler).toHaveBeenLastCalledWith([{ event_type: 'bcf_late', push: false, email: false }])
  })

  it('range par nombre reçu et coupe sur place, avec retour en arrière', async () => {
    const recues = { stock_low: 2, devis_accepted: 6, devis_opened: 4, chat_mention: 1 }
    const avec = (data) => data.map((t) => ({ ...t, recues_7_jours: recues[t.event_type] || 0 }))
    notificationsApi.getPreferences.mockResolvedValue({ data: avec(LISTE) })
    notificationsApi.regler.mockImplementation((reglages) => Promise.resolve({
      data: avec(LISTE.map((t) => ({ ...t, ...reglages.find((r) => r.event_type === t.event_type) }))) }))
    ouvrir()
    const bloc = await screen.findByRole('region', { name: 'Reçu ces 7 derniers jours' })
    expect(within(bloc).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Devis accepté6Couper', 'Proposition ouverte par le client4Cloche seule',
      'Stock bas2Couper', 'Vous avez été mentionné1'])
    fireEvent.click(within(bloc).getByRole('button', { name: 'Couper : Stock bas' }))
    expect(notificationsApi.regler).toHaveBeenCalledWith(
      [{ event_type: 'stock_low', push: false, email: false }])
    expect(await screen.findByText('Enregistré : Stock bas coupé')).toBeInTheDocument()
    expect(within(bloc).getAllByText('Cloche seule')).toHaveLength(2)
    expect(screen.getByRole('button', { name: /^Annuler : / })).toBeInTheDocument()
  })
})

describe('Par où l’on est prévenu (NT-29)', () => {
  it('un appareil oublié du serveur se réactive en un geste', async () => {
    lireCanaux.mockResolvedValueOnce({ ...CANAUX, push: 'perdu' }).mockResolvedValue({ ...CANAUX, push: 'actif' })
    subscribeToPush.mockResolvedValue({ ok: true })
    ouvrir()
    fireEvent.click(await screen.findByRole('button', { name: /^Réactiver les notifications/ }))
    expect(await screen.findByRole('button', { name: /^Couper les notifications/ })).toBeInTheDocument()
    expect(noterChoixPush).toHaveBeenCalledWith(true)
  })

  it('couper les e-mails les coupe partout', async () => {
    ouvrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Couper les e-mails' }))
    expect(notificationsApi.regler).toHaveBeenCalledWith([{ event_type: 'stock_low', email: false }])
  })
})

describe('Réglages en panne (NT-23)', () => {
  it('le dit, et « Réessayer » relit les réglages', async () => {
    notificationsApi.getPreferences.mockRejectedValueOnce(new Error('panne'))
    ouvrir()
    expect(await screen.findByRole('alert')).toHaveTextContent('Vos réglages n’ont pas pu être chargés.')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('radiogroup', { name: 'Stock et achats' })).toBeInTheDocument()
  })
})

describe('Mes heures calmes (NT-40)', () => {
  it('partent de celles de la société, se changent en deux gestes et s’annulent', async () => {
    ouvrir()
    expect(await screen.findByText(/Heures calmes : de 19 h à 8 h 30.*sauf une alerte de sécurité et un nouveau prospect\./)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Changer mes heures' }))
    const debut = screen.getByRole('combobox', { name: 'Me prévenir de' })
    expect(within(debut).getAllByRole('option')[0]).toHaveTextContent('8 h 30')
    fireEvent.change(debut, { target: { value: '10:00' } })
    expect(notificationsApi.reglerMesHeures).toHaveBeenCalledWith({ debut: '10:00', fin: '19:00' })
    expect(await screen.findByText('Enregistré : prévenu de 10 h à 19 h')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reprendre les heures de la société' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Annuler : / }))
    expect(await screen.findByText(/Heures calmes : de 19 h à 8 h 30/)).toBeInTheDocument()
    expect(notificationsApi.reglerMesHeures).toHaveBeenLastCalledWith({})
  })

  it('refusées par le serveur : aucune seconde bulle, et « Enregistré » s’efface', async () => {
    ouvrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Changer mes heures' }))
    const debut = screen.getByRole('combobox', { name: 'Me prévenir de' })
    fireEvent.change(debut, { target: { value: '10:00' } })
    expect(await screen.findByText('Enregistré : prévenu de 10 h à 19 h')).toBeInTheDocument()
    const avant = nombreErreursEmises()
    notificationsApi.reglerMesHeures.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Non.' } } })
    fireEvent.change(debut, { target: { value: '11:00' } })
    await waitFor(() => expect(screen.queryByText(/Enregistré :/)).not.toBeInTheDocument())
    expect(nombreErreursEmises()).toBe(avant)
    expect(screen.getByText(/Heures calmes : de 19 h à 10 h/)).toBeInTheDocument()
  })
})

describe('M’envoyer un essai (NT-43)', () => {
  const pages = new EventTarget()
  const brancher = () => Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: Object.assign(pages, {
      getRegistration: () => Promise.resolve({ pushManager: {
        getSubscription: () => Promise.resolve({ endpoint: 'https://push.example/ici' }) } }),
    }),
  })
  const essayer = async (nom) => {
    ouvrir()
    fireEvent.click(await screen.findByRole('button', { name: nom }))
  }
  afterEach(() => { vi.useRealTimers(); delete navigator.serviceWorker })

  it('dit « arrivé » seulement quand l’appareil le confirme', async () => {
    brancher()
    lireCanaux.mockResolvedValue({ ...CANAUX, push: 'actif' })
    notificationsApi.essai.mockResolvedValue({ data: { etat: 'parti', motif: '' } })
    await essayer('M’envoyer un essai sur cet appareil')
    await waitFor(() => expect(notificationsApi.essai).toHaveBeenCalledWith('push', 'https://push.example/ici'))
    expect(screen.getByText('Essai en cours…')).toBeInTheDocument()
    pages.dispatchEvent(new MessageEvent('message', { data: { type: 'ESSAI_ARRIVE' } }))
    expect(await screen.findByText(/^Essai arrivé sur cet appareil/)).toBeInTheDocument()
  })

  it('dit que rien n’est arrivé au bout de vingt secondes', async () => {
    brancher()
    lireCanaux.mockResolvedValue({ ...CANAUX, push: 'actif' })
    notificationsApi.essai.mockResolvedValue({ data: { etat: 'parti', motif: '' } })
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await essayer('M’envoyer un essai sur cet appareil')
    await waitFor(() => expect(notificationsApi.essai).toHaveBeenCalled())
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000) })
    expect(screen.getByText(/cet appareil ne l’a pas reçu/)).toBeInTheDocument()
  })

  it('deux tapes ne font qu’un essai, même si la réponse est immédiate', async () => {
    notificationsApi.essai.mockResolvedValue({ data: { etat: 'parti', motif: '' } })
    await essayer('M’envoyer un essai par e-mail')
    await screen.findByText(/^Essai envoyé/)
    fireEvent.click(screen.getByRole('button', { name: 'M’envoyer un essai par e-mail' }))
    expect(notificationsApi.essai).toHaveBeenCalledTimes(1)
  })

  it('donne le motif quand l’e-mail n’est pas parti', async () => {
    notificationsApi.essai.mockResolvedValue({ data: { etat: 'non_envoye', motif: 'canal non configuré' } })
    await essayer('M’envoyer un essai par e-mail')
    expect(await screen.findByText('L’essai n’est pas parti : canal non configuré.')).toBeInTheDocument()
  })
})

describe('Lu par un lecteur d’écran', () => {
  const noms = (role) => screen.getAllByRole(role).map((e) => e.getAttribute('aria-label') || e.textContent.trim())

  it('chaque interrupteur et chaque bouton dit, seul, ce qu’il coupe', async () => {
    lireCanaux.mockResolvedValue({ ...CANAUX, push: 'actif' })
    notificationsApi.getPreferences.mockResolvedValue({ data: LISTE.map((t) => (
      t.event_type === 'stock_low' ? { ...t, in_app: false } : t)) })
    ouvrir()
    await screen.findByRole('radiogroup', { name: 'Stock et achats' })
    for (const famille of ['Devis et signatures', 'Stock et achats']) {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(famille), expanded: false }))
    }
    fireEvent.click(screen.getByRole('button', { name: 'Changer mes heures' }))
    expect(noms('switch')).toEqual(LISTE.filter((t) => !t.obligatoire).flatMap((t) => [
      `${t.event_label} sur mes appareils`, `${t.event_label} par e-mail`]))
    const boutons = noms('button')
    expect(boutons).toEqual(expect.arrayContaining([
      'Couper les notifications sur cet ordinateur', 'Couper le son', 'Couper les e-mails',
      'Remettre dans la cloche : Stock bas', 'Fermer le choix des heures']))
    expect(boutons.filter((nom) => /^(Couper|Activer|Annuler|Fermer|)$/.test(nom))).toEqual([])
    expect(new Set(boutons).size).toBe(boutons.length)
    expect(screen.getByRole('combobox', { name: 'Me prévenir jusqu’à' })).toHaveValue('19:00')
  })

  it('le geste est annoncé, et « Annuler » dit quoi', async () => {
    window.location.hash = '#stock_low'
    ouvrir()
    fireEvent.click(await screen.findByRole('switch', { name: 'Stock bas sur mes appareils' }))
    expect(await screen.findByRole('button', { name: 'Annuler : Stock bas coupé sur mes appareils' }))
      .toBeInTheDocument()
    expect(screen.getAllByRole('status')[0]).toHaveTextContent('Enregistré : Stock bas coupé sur mes appareils')
  })
})

describe('« Mes notifications » au clavier (NT-37)', () => {
  it('un bouton qui disparaît laisse le focus sur sa ligne', async () => {
    const recues = [{ ...LISTE[0], recues_7_jours: 4 }, { ...LISTE[2], recues_7_jours: 2 }]
    notificationsApi.getPreferences.mockResolvedValue({ data: recues })
    notificationsApi.regler.mockResolvedValue({
      data: [{ ...recues[0], push: false }, recues[1]] })
    ouvrir()
    const couper = await screen.findByRole('button', { name: 'Couper : Devis accepté' })
    couper.focus()
    fireEvent.keyDown(couper, { key: 'Enter' })
    fireEvent.click(couper)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Couper : Stock bas' })).toHaveFocus())
  })
})
