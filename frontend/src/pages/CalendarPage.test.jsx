import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import authReducer from '../features/auth/store/authSlice'

/* ATST11 (C-ATST-028) — « Régénérer le lien » iCal JOUÉ sur l'écran rendu
   (plus une regex sur le source) : rougit sur `if (!ok) return` →
   `if (ok) return` et sur `setSubUrl('')`. */

vi.mock('../api/reportingApi', () => ({
  default: {
    getCalendar: vi.fn(),
    getCalendarSubscription: vi.fn(),
    regenererCalendarSubscription: vi.fn(),
    rescheduleCalendar: vi.fn(),
  },
}))
vi.mock('../api/crmApi', () => ({ default: { getAssignableUsers: vi.fn() } }))
const navigateMock = vi.fn()
vi.mock('react-router-dom', async (orig) => ({ ...(await orig()), useNavigate: () => navigateMock }))

import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveCss } from '../test/readCss.mjs'
import { DialogContent, Dialog, DialogTitle } from '../ui/Dialog'
import reportingApi from '../api/reportingApi'
import crmApi from '../api/crmApi'
import CalendarPage from './CalendarPage'
import { demanderPasseOutre, effetDuPasseOutre, estRefusFranchissable, messageDuRefus } from '../lib/passeOutre'
import { ThemeProvider } from '../design/ThemeProvider'
import { ConfirmProvider } from '../providers/ConfirmProvider'

const ANCIEN = 'https://erp.example.invalid/ics/ancien'
const NOUVEAU = 'https://erp.example.invalid/ics/nouveau'

// La marge haute qu'une fenêtre reçoit de la coquille : la dernière règle qui la vise.
const COQUILLE = resolveCss(join(dirname(fileURLToPath(import.meta.url)), '../styles/deploy/02-coquille.css')).replace(/\/\*[\s\S]*?\*\//g, '')
const margeHaute = (fenetre) => [...COQUILLE.matchAll(/(?:^|\})\s*(\.safe-top[^{]*)\{([^}]*)(?=\})/g)]
  .filter(([, cible]) => cible.trim().replace(/:where\(([^)]*)\)/g, '$1').split(',').some((s) => fenetre.matches(s.trim())))
  .map(([, , corps]) => corps.match(/padding-top:\s*([^;]+);/)?.[1]).filter(Boolean).at(-1)

// ADRG113 — l'écran lit les droits (useCanListAssignableUsers) : store auth réel.
const ADMIN = { role: 'admin', role_nom: 'Directeur', permissions: [] }
function rendre(auth = ADMIN) {
  const store = configureStore({
    reducer: { auth: authReducer },
    preloadedState: { auth: { user: { id: 1 }, isAuthenticated: true, loading: false, ...auth } },
  })
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <ThemeProvider>
          <ConfirmProvider>
            <CalendarPage />
          </ConfirmProvider>
        </ThemeProvider>
      </MemoryRouter>
    </Provider>,
  )
}

async function ouvrirAbonnementPuisFenetre() {
  const user = userEvent.setup()
  await ouvrirAbonnement(user)
  await user.click(screen.getByRole('button', { name: 'Régénérer le lien' }))
  return user
}

async function ouvrirAbonnement(user) {
  rendre()
  await user.click(screen.getByRole('button', { name: "S'abonner au calendrier" }))
  const champ = screen.getByPlaceholderText('Génération du lien…')
  await waitFor(() => expect(champ).toHaveValue(ANCIEN))
  return champ
}

async function regenerer(user, bouton) {
  await user.click(screen.getByRole('button', { name: 'Régénérer le lien' }))
  const dialogue = await screen.findByRole('alertdialog')
  await user.click(within(dialogue).getByRole('button', { name: bouton }))
}

beforeEach(() => {
  vi.clearAllMocks()
  reportingApi.getCalendar.mockResolvedValue({ data: { events: [] } })
  reportingApi.getCalendarSubscription.mockResolvedValue({ data: { url: ANCIEN } })
  reportingApi.regenererCalendarSubscription.mockResolvedValue({ data: { url: NOUVEAU } })
  crmApi.getAssignableUsers.mockResolvedValue({ data: [] })
})

describe('ATST11 — CalendarPage : régénérer le lien d’abonnement', () => {
  // Une ouverture de boîte par test (réouverture instable sous jsdom/Radix).
  it('annuler la confirmation ne régénère rien : l’ancien lien reste', async () => {
    const user = userEvent.setup()
    const champ = await ouvrirAbonnement(user)
    await regenerer(user, 'Annuler')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(reportingApi.regenererCalendarSubscription).not.toHaveBeenCalled()
    expect(champ).toHaveValue(ANCIEN)
  })

  it('confirmer régénère une fois et affiche la nouvelle URL', async () => {
    const user = userEvent.setup()
    const champ = await ouvrirAbonnement(user)
    await regenerer(user, 'Régénérer')
    await waitFor(() => expect(champ).toHaveValue(NOUVEAU))
    expect(reportingApi.regenererCalendarSubscription).toHaveBeenCalledTimes(1)
  })

  it('une régénération refusée affiche « Régénération du lien impossible. »', async () => {
    reportingApi.regenererCalendarSubscription.mockRejectedValue(new Error('500'))
    const user = userEvent.setup()
    await ouvrirAbonnement(user)
    await regenerer(user, 'Régénérer')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Régénération du lien impossible.')
  })
})

describe('AERR109 — CalendarPage : lecture rejetée ≠ mois vide', () => {
  it('lecture rejetée : jamais « Aucun évènement ce mois-ci », avis + Réessayer', async () => {
    reportingApi.getCalendar.mockRejectedValueOnce(new Error('500'))
    const user = userEvent.setup()
    rendre()
    expect(await screen.findByTestId('calendrier-lecture-echec')).toHaveTextContent('Calendrier indisponible')
    expect(screen.queryByText('Aucun évènement ce mois-ci')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByTestId('calendrier-lecture-echec')).not.toBeInTheDocument())
    expect(await screen.findByText('Aucun évènement ce mois-ci')).toBeInTheDocument()
  })

  it('AERR168 — glisser réussi puis relecture rejetée : évènements gardés', async () => {
    const jour = new Date()
    const mois = String(jour.getMonth() + 1).padStart(2, '0')
    const le = (j) => `${jour.getFullYear()}-${mois}-${j}`
    reportingApi.getCalendar.mockResolvedValue({ data: { events: [
      { id: 'v1', type: 'intervention', type_label: 'Intervention', title: 'Visite Ali', date: le('12'), editable: true, obj_id: 3 },
      { id: 'v2', type: 'intervention', type_label: 'Intervention', title: 'Pose Sara', date: le('20'), editable: true, obj_id: 4 },
    ] } })
    reportingApi.rescheduleCalendar.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    const { container } = rendre()
    const puce = await screen.findByText('Visite Ali')
    const caseCible = [...container.querySelectorAll('.cal-cell')].find((c) =>
      c.querySelector('.cal-day-number')?.textContent === '14' && !c.className.includes('cal-cell-out'))
    reportingApi.getCalendar.mockRejectedValueOnce(new Error('500'))
    fireEvent.dragStart(puce)
    fireEvent.drop(caseCible)
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Déplacer' }))
    await waitFor(() => expect(reportingApi.rescheduleCalendar).toHaveBeenCalledTimes(1))
    expect(await screen.findByTestId('calendrier-lecture-echec')).toHaveTextContent('Calendrier pas à jour')
    expect(screen.getByText('Visite Ali')).toBeInTheDocument()
    expect(screen.getByText('Pose Sara')).toBeInTheDocument()
  })
})

describe('AERR110 — CalendarPage : glisser demande une confirmation nommée', () => {
  it('glisser : rien ne part sans confirmation nommée', async () => {
    const jour = new Date()
    const mois = String(jour.getMonth() + 1).padStart(2, '0')
    const date = `${jour.getFullYear()}-${mois}-12`
    const cible = `${jour.getFullYear()}-${mois}-14`
    reportingApi.getCalendar.mockResolvedValue({ data: { events: [
      { id: 'v1', type: 'intervention', type_label: 'Intervention', title: 'Visite Ali', date, editable: true, obj_id: 3 },
    ] } })
    reportingApi.rescheduleCalendar.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    const { container } = rendre()
    const puce = await screen.findByText('Visite Ali')
    const cases = [...container.querySelectorAll('.cal-cell')]
    const caseCible = cases.find((c) => c.querySelector('.cal-day-number')?.textContent === '14'
      && !c.className.includes('cal-cell-out'))
    expect(caseCible).toBeTruthy()

    fireEvent.dragStart(puce)
    fireEvent.drop(caseCible)
    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent('Visite Ali')
    expect(boite).toHaveTextContent(`12/${mois}`)
    expect(boite).toHaveTextContent(`14/${mois}`)
    await user.click(within(boite).getByRole('button', { name: 'Annuler' }))
    expect(reportingApi.rescheduleCalendar).not.toHaveBeenCalled()

    fireEvent.dragStart(puce)
    fireEvent.drop(caseCible)
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Déplacer' }))
    await waitFor(() => expect(reportingApi.rescheduleCalendar)
      .toHaveBeenCalledWith({ type: 'intervention', id: 3, date: cible }))
    expect(reportingApi.rescheduleCalendar).toHaveBeenCalledTimes(1)
  })
})

describe('CalendarPage : glisser refusé par le serveur', () => {
  const caseDu = (container, jour) => [...container.querySelectorAll('.cal-cell')].find((c) =>
    c.querySelector('.cal-day-number')?.textContent === jour && !c.className.includes('cal-cell-out'))

  // Les corps de `calendar_reschedule` : gel de statut `{detail, field, code}` (`PoseRefusee.corps`), absence
  // `{date_prevue: [phrase], detail}` sans `code` (`garde_absence` levé en `ConflitEtat`).
  const ABSENCE = 'Pose refusée le 14/12/2026 : Équipe Nord, congé (jusqu\'au 16/12/2026 inclus). Choisissez une autre date ou une autre équipe.'

  it.each([
    ['chantier clôturé', { response: { status: 409, data: {
      detail: 'Ce chantier est clôturé : sa pose ne se planifie plus.', field: 'chantier', code: 'chantier_cloture' } } },
    'Ce chantier est clôturé : sa pose ne se planifie plus.'],
    ['équipe absente ce jour-là', { response: { status: 409, data: { detail: ABSENCE, date_prevue: [ABSENCE] } } }, ABSENCE],
    ['refus sans raison servie', { response: { status: 409, data: {} } }, 'Replanification impossible.'],
  ])('%s : la phrase est affichée, la carte reste à sa date', async (_cas, refus, phrase) => {
    const date = `${new Date().toISOString().slice(0, 8)}12`
    reportingApi.getCalendar.mockResolvedValue({ data: { events: [
      { id: 'pose-1', type: 'pose', type_label: 'Pose', title: 'Pose — CH-1', date, editable: true, obj_id: 1 },
    ] } })
    reportingApi.rescheduleCalendar.mockRejectedValue(refus)
    const user = userEvent.setup()
    const { container } = rendre()
    fireEvent.dragStart(await screen.findByText('Pose — CH-1'))
    fireEvent.drop(caseDu(container, '14'))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Déplacer' }))
    await waitFor(() => expect(screen.getByText(phrase)).toHaveAttribute('role', 'alert'))
    expect(within(caseDu(container, '12')).getByText('Pose — CH-1')).toBeInTheDocument()
    expect(within(caseDu(container, '14')).queryByText('Pose — CH-1')).toBeNull()
  })

  // Au Directeur, le même refus revient marqué, sans le conseil de choisir une autre date. Le faux d'API rejoue
  // l'intercepteur de `api/axios.js` avec les vraies fonctions de `lib/passeOutre.js` et le dialogue commun.
  it.each([
    ['absence', { detail: 'Pose refusée le 14/12/2026 : Équipe Nord, congé.', date_prevue: ['Pose refusée le 14/12/2026 : Équipe Nord, congé.'],
      passe_outre: 'directeur', passe_outre_effet: "La pose sera placée ce jour-là malgré cette absence ; ce sera inscrit au journal." }],
    ['chantier clôturé', { detail: 'Ce chantier est clôturé : sa pose ne se planifie plus.', field: 'chantier', code: 'chantier_cloture', passe_outre: 'directeur' }],
  ])('Directeur, %s : « Annuler » ne laisse aucun refus, « Passer outre » déplace la pose', async (_cas, corps) => {
    const mois = new Date().toISOString().slice(0, 8)
    const servir = (jour) => reportingApi.getCalendar.mockResolvedValue({ data: { events: [
      { id: 'pose-1', type: 'pose', type_label: 'Pose', title: 'Pose — CH-1', date: `${mois}${jour}`, editable: true, obj_id: 1 }] } })
    servir('12')
    reportingApi.rescheduleCalendar.mockImplementation(async () => {
      const erreur = { config: {}, response: { status: 409, data: corps } }
      if (estRefusFranchissable(erreur) && await demanderPasseOutre(messageDuRefus(erreur), effetDuPasseOutre(erreur))) {
        servir('14')
        return { data: { ok: true, date: `${mois}14` } }
      }
      throw erreur
    })
    const user = userEvent.setup()
    const { container } = rendre()
    const deplacer = async (reponse) => {
      fireEvent.dragStart(await screen.findByText('Pose — CH-1'))
      fireEvent.drop(caseDu(container, '14'))
      await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Déplacer' }))
      const boite = await screen.findByRole('alertdialog', { name: /Passer outre/ })
      expect(boite).toHaveTextContent(corps.detail)
      await user.click(within(boite).getByRole('button', { name: reponse }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    }
    await deplacer('Annuler')
    expect(screen.queryByText(corps.detail)).toBeNull()
    expect(within(caseDu(container, '12')).getByText('Pose — CH-1')).toBeInTheDocument()
    await deplacer('Passer outre')
    await waitFor(() => expect(within(caseDu(container, '14')).getByText('Pose — CH-1')).toBeInTheDocument())
    expect(screen.queryByText(corps.detail)).toBeNull()
    reportingApi.rescheduleCalendar.mockReset()
  })
})

describe('CalendarPage : le titre d’une fenêtre ne touche plus le haut', () => {
  it('la fenêtre commune garde sa marge de 20 px ; une fenêtre sans marge voulue reste sans marge', async () => {
    const user = await ouvrirAbonnementPuisFenetre()
    expect(margeHaute(await screen.findByRole('alertdialog'))).toBe('max(1.25rem, env(safe-area-inset-top))')
    await user.keyboard('{Escape}')
    render(<Dialog open><DialogContent className="p-0"><DialogTitle>Plein bord</DialogTitle></DialogContent></Dialog>)
    expect(margeHaute(await screen.findByRole('dialog', { name: 'Plein bord' }))).toBe('env(safe-area-inset-top)')
  })
})

describe('AVIS18 — CalendarPage : visites terrain', () => {
  it('une visite s’affiche avec le libellé texte « Visite » et un filtre de type', async () => {
    const d = new Date()
    const jour = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-15`
    reportingApi.getCalendar.mockResolvedValue({ data: { events: [{
      id: 'visite-terrain-7', type: 'visite', type_label: 'Visite', title: 'Visite — Alaoui',
      date: jour, editable: false, obj_id: 7, url: '/visites/7' }] } })
    rendre()
    expect(await screen.findByText('Visite — Alaoui')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Visites' })).toBeInTheDocument()
  })
})

describe('AVIS336 — CalendarPage : heure, repli « +N », légende', () => {
  const jour15 = () => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-15`
  }
  const visite = (n, heure) => ({
    id: `visite-terrain-${n}`, type: 'visite', type_label: 'Visite', title: `Visite — Client ${n}`,
    date: jour15(), debut: `${jour15()}T${heure}:00+01:00`, journee_entiere: false,
    assignee_nom: 'Karim', editable: false, obj_id: n, url: `/visites/${n}`,
  })

  it('une visite à heure affiche « 09:00 » devant son titre ; le survol donne titre + heure + technicien', async () => {
    reportingApi.getCalendar.mockResolvedValue({ data: { events: [visite(7, '09:00')] } })
    rendre()
    expect(await screen.findByText('09:00')).toBeInTheDocument()
    const puce = (await screen.findByText(/Visite — Client 7/)).closest('.cp-event')
    expect(puce.getAttribute('title')).toMatch(/Visite — Client 7.*09:00.*Karim/)
  })

  it('5 événements le même jour : 3 rendus puis « +2 » qui ouvre la journée ; le clic ouvre /visites/<id>', async () => {
    reportingApi.getCalendar.mockResolvedValue({ data: { events: [1, 2, 3, 4, 5].map((n) => visite(n, `0${n}:00`)) } })
    const user = userEvent.setup()
    rendre()
    await screen.findByText(/Visite — Client 1/)
    expect(screen.queryByText(/Visite — Client 4/)).toBeNull()
    await user.click(screen.getByRole('button', { name: '+2' }))
    expect(screen.getByText(/Visite — Client 4/)).toBeInTheDocument()
    expect(screen.getByText(/Visite — Client 5/)).toBeInTheDocument()
    await user.click(screen.getByText(/Visite — Client 5/))
    expect(navigateMock).toHaveBeenCalledWith('/visites/5')
  })
})

describe('P42-07 — CalendarPage : glisser offert à qui peut changer la date', () => {
  const jour = `${new Date().toISOString().slice(0, 8)}15`
  const ev = (type, title, n) => ({ id: `${type}-${n}`, type, type_label: type, title, date: jour, editable: true, obj_id: n })
  const EVENEMENTS = [ev('pose', 'Pose — CH-1', 1), ev('intervention', 'Contrôle Atlas', 2), ev('activite', 'Rappeler Samira', 3)]
  const glissables = async (auth) => {
    reportingApi.getCalendar.mockResolvedValue({ data: { events: EVENEMENTS } })
    const { unmount } = rendre(auth)
    await screen.findByText('Contrôle Atlas')
    const recu = EVENEMENTS.map((e) => screen.getByText(e.title).closest('.cp-event').getAttribute('draggable'))
    unmount()
    return recu
  }

  it('Technicien : ni pose ni intervention à glisser, son activité oui ; Technicien responsable : tout', async () => {
    const permissions = ['installation_voir', 'installation_gerer', 'intervention_gerer']
    expect(await glissables({ role: 'normal', role_nom: 'Technicien', permissions })).toEqual(['false', 'false', 'true'])
    expect(await glissables({ role: 'responsable', role_nom: 'Technicien responsable', permissions })).toEqual(['true', 'true', 'true'])
  })
})

describe('CalendarPage : le glisser suit le droit servi pour chaque évènement', () => {
  const mois = new Date().toISOString().slice(0, 8)
  const ev = (n, title, editable) => ({ id: `pose-${n}`, type: 'pose', type_label: 'Pose', title, date: `${mois}12`, editable, obj_id: n })

  it('editable faux : lisible, pas à glisser, un dépôt ne demande rien et n’écrit rien ; vrai : à glisser', async () => {
    reportingApi.getCalendar.mockResolvedValue({ data: { events: [ev(1, 'Pose — lue seule', false), ev(2, 'Pose — à moi', true)] } })
    reportingApi.rescheduleCalendar.mockClear()
    const { container } = rendre({ role: 'responsable', role_nom: 'Technicien responsable', permissions: ['installation_voir', 'installation_gerer', 'intervention_gerer'] })
    const lue = await screen.findByText('Pose — lue seule')
    const carte = (n) => screen.getByText(n).closest('.cp-event')
    expect(carte('Pose — lue seule')).toHaveAttribute('draggable', 'false')
    expect(carte('Pose — lue seule').style.cursor).toBe('pointer')
    expect(carte('Pose — à moi')).toHaveAttribute('draggable', 'true')
    const caseDu14 = [...container.querySelectorAll('.cal-cell')].find((c) => c.querySelector('.cal-day-number')?.textContent === '14' && !c.className.includes('cal-cell-out'))
    fireEvent.dragStart(lue)
    fireEvent.drop(caseDu14)
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(reportingApi.rescheduleCalendar).not.toHaveBeenCalled()
    fireEvent.dragStart(screen.getByText('Pose — à moi'))
    fireEvent.drop(caseDu14)
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
  })
})

describe('TT-64 — CalendarPage : toucher une activité ouvre cette activité', () => {
  it('l’adresse porte son identifiant', async () => {
    const date = `${new Date().toISOString().slice(0, 8)}15`
    reportingApi.getCalendar.mockResolvedValue({ data: { events: [
      { id: 'activite-41', type: 'activite', type_label: 'Activité', title: 'Rappeler Samira', date, obj_id: 41, link_type: 'activite', link_id: 41 },
    ] } })
    const user = userEvent.setup()
    rendre()
    await user.click(await screen.findByText('Rappeler Samira'))
    expect(navigateMock).toHaveBeenCalledWith('/activites?activite=41')
  })
})

describe('TT-63 — CalendarPage : vues Jour et Semaine', () => {
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const ev = (title, type) => ({
    id: title, type, type_label: 'Visite', title, date: ymd(new Date()),
    debut: `${ymd(new Date())}T14:30:00+01:00`, journee_entiere: false, url: '/visites/3',
  })
  const telephone = () => vi.stubGlobal('matchMedia', (q) => ({
    matches: q === '(max-width: 767px)', media: q, addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {},
  }))

  afterEach(() => vi.unstubAllGlobals())

  it('au téléphone : la vue Jour d’abord, heure et titre entiers, lue sur le seul jour, même filtre', async () => {
    telephone()
    reportingApi.getCalendar.mockResolvedValue({ data: { events: [ev('Visite — toiture de la villa Benali', 'visite')] } })
    const user = userEvent.setup()
    rendre()
    const puce = await screen.findByRole('button', { name: /Visite — toiture de la villa Benali/ })
    expect(puce).toHaveTextContent('14:30')
    expect(screen.getByRole('radio', { name: 'Jour' })).toHaveAttribute('aria-checked', 'true')
    expect(reportingApi.getCalendar).toHaveBeenLastCalledWith({ from: ymd(new Date()), to: ymd(new Date()) })
    await user.click(puce)
    expect(navigateMock).toHaveBeenCalledWith('/visites/3')
    await user.click(screen.getByRole('button', { name: 'Visites' }))
    expect(screen.getByText('Rien de prévu.')).toBeInTheDocument()
  })

  it('au bureau : le mois d’abord, puis la semaine du lundi au dimanche', async () => {
    reportingApi.getCalendar.mockResolvedValue({ data: { events: [ev('Pose Sara', 'visite')] } })
    const user = userEvent.setup()
    rendre()
    await screen.findByText('Pose Sara')
    expect(screen.getByRole('radio', { name: 'Mois' })).toHaveAttribute('aria-checked', 'true')
    await user.click(screen.getByRole('radio', { name: 'Semaine' }))
    const j = new Date()
    const lundi = new Date(j.getFullYear(), j.getMonth(), j.getDate() - ((j.getDay() + 6) % 7))
    const dimanche = new Date(lundi.getFullYear(), lundi.getMonth(), lundi.getDate() + 6)
    await waitFor(() => expect(reportingApi.getCalendar)
      .toHaveBeenLastCalledWith({ from: ymd(lundi), to: ymd(dimanche) }))
    expect(screen.getAllByRole('region')).toHaveLength(7)
    expect(screen.getByRole('button', { name: /Pose Sara/ })).toHaveTextContent('14:30')
  })
})

describe('ADRG113 — CalendarPage : employés assignables selon les droits', () => {
  it('Technicien : aucune lecture des employés assignables', async () => {
    rendre({ role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir', 'installation_gerer', 'sav_gerer'] })
    await waitFor(() => expect(reportingApi.getCalendar).toHaveBeenCalled())
    expect(crmApi.getAssignableUsers).not.toHaveBeenCalled()
  })
  it('Viewer non ; Commercial oui', async () => {
    rendre({ role: 'normal', role_nom: 'Viewer', permissions: ['crm_voir', 'installation_voir', 'ventes_voir'] })
    await waitFor(() => expect(reportingApi.getCalendar).toHaveBeenCalled())
    expect(crmApi.getAssignableUsers).not.toHaveBeenCalled()
    rendre({ role: 'normal', role_nom: 'Commercial', permissions: ['crm_voir', 'crm_creer', 'crm_modifier'] })
    await waitFor(() => expect(crmApi.getAssignableUsers).toHaveBeenCalled())
  })
})
