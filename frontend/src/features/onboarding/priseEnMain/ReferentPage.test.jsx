/* PEM42 — l'écran du référent, sur l'échantillon du contrat ; puis son entrée. */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_suivi.json'
import api from '../../../api/axios'
import ReferentPage from './ReferentPage'
import AccesReferent from './AccesReferent'
import { mesSuivis, oublierSuivis } from './referentAcces'
import { jour, jourFinDePhrase } from './outils'
import { envoyerMot, lireSuivi, relancerGeste, validerPret } from './directeurApi'

vi.mock('./directeurApi', () => ({ lireSuivi: vi.fn(), envoyerMot: vi.fn(), relancerGeste: vi.fn(), validerPret: vi.fn() }))
vi.mock('../../../api/axios', () => ({ default: { get: vi.fn() } }))

const telephone = vi.fn(() => false)
vi.mock('../../../hooks/useEstTelephone', () => ({ default: () => telephone() }))

const suivi = contrat.exemple
const anas = suivi.employes[0]
const prete = { ...anas, blocage: null, validation_possible: true, validation_raison: null }
const avec = (fiche) => ({ ...suivi, employes: [fiche] })

const monter = (element, user = { id: anas.referent.id, accompagne: true }, url = '/prise-en-main/suivi/31', modulesDesactives = []) => render(
  <Provider store={configureStore({ reducer: { auth: (s = { user, modulesDesactives }) => s } })}>
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/prise-en-main/suivi/:id" element={element} />
      </Routes>
    </MemoryRouter>
  </Provider>,
)
const page = (user, url) => monter(<ReferentPage />, user, url)

describe('Référent — son écran', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    telephone.mockReturnValue(false)
    lireSuivi.mockResolvedValue(suivi)
  })

  it('bouton inactif si un geste manque : la raison du serveur à la place', async () => {
    const { container } = page()
    expect(await screen.findByText(anas.validation_raison)).toBeInTheDocument()
    expect(screen.getByText('Vous direz quand la prise en main d’Anas est terminée.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Je l’ai vu faire' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Pas encore' })).toBeEnabled()
    expect(container.textContent).toContain('Bloqué depuis 3 jours sur')
    expect(container.textContent).toContain('Ouvert 4 fois, jamais terminé')
    expect(container.textContent).toContain('4 sur 6')
    expect(container.innerHTML).not.toMatch(/onboarding|checklist|tutoriel|\btour\b/i)
  })

  it.each([false, true])('A5-14 — rien d’offert faute de visite (téléphone : %s) : une phrase, rien à confirmer', async (tel) => {
    telephone.mockReturnValue(tel)
    const sans = {
      ...anas, attente: 'Ces gestes se feront à votre première vraie visite.', validation_possible: true,
      validation_raison: null, blocage: null, paliers: anas.paliers.map((p) => ({ ...p, faits: 0, total: 0, gestes: [] })),
    }
    lireSuivi.mockResolvedValue({ ...suivi, employes: [sans] })
    const { container } = page()
    expect(await screen.findByText('Ses gestes commenceront à sa première visite attribuée.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Je l’ai vu faire' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Pas encore' })).toBeEnabled()
    expect(container.textContent).not.toContain('Vous avez vu')
    expect(container.textContent).not.toContain('votre première vraie visite')
    expect(container.textContent).not.toContain('Cette semaine')
  })

  it('Z10 N-11 — le titre élide : « d’Anas », jamais « de Anas »', async () => {
    page()
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(`La prise en main d’${anas.employe.nom}`)
  })

  it('au téléphone : le geste bloqué, avec Appeler et WhatsApp', async () => {
    telephone.mockReturnValue(true)
    const { container } = page()
    expect(await screen.findByRole('link', { name: 'Appeler Anas' })).toHaveAttribute('href', 'tel:+212600000031')
    expect(screen.getByRole('link', { name: 'WhatsApp Anas' }).getAttribute('href')).toContain('212600000031')
    expect(container.textContent).toContain('Bloqué depuis 3 jours sur')
    expect(container.textContent).toContain('4 sur 6')
  })

  // Z32 — maquette TelReferent : le doré mène au geste quand l'employé a un chantier ce jour.
  it.each([
    ['un chantier ce jour', 88, '/ma-journee/sur-le-toit/88?detail=serials'],
    ['aucun chantier', null, null],
  ])('au téléphone, %s : le doré et le rappel à leur rang', async (_nom, intervention, adresse) => {
    telephone.mockReturnValue(true)
    lireSuivi.mockResolvedValue(avec({ ...anas, blocage: { ...anas.blocage, intervention_du_jour: intervention } }))
    page()
    const rappel = await screen.findByRole('button', { name: 'Rappeler ce geste à Anas' })
    const montrer = screen.queryByRole('link', { name: 'Lui montrer sur le chantier' })
    expect(montrer?.getAttribute('href') ?? null).toBe(adresse)
    expect(rappel.className.includes('#e2b54a')).toBe(!intervention)
    // Rien à valider : la phrase une seule fois, « Pas encore » sous les contacts.
    expect(screen.getAllByText('Vous direz quand la prise en main d’Anas est terminée.')).toHaveLength(1)
    const appeler = screen.getByRole('link', { name: 'Appeler Anas' })
    expect(appeler.compareDocumentPosition(screen.getByRole('button', { name: 'Pas encore' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  // Z5-6 — un palier entièrement « déjà su » ne se lit pas « 0 sur 0 » en vert (un seul décompte : `commun.js`).
  const toutSu = {
    ...anas,
    paliers: anas.paliers.map((p, i) => (i !== 1 ? p
      : { ...p, faits: 0, total: 0, gestes: p.gestes.map((g) => ({ ...g, etat: 'sait_deja' })) })),
  }
  const attendu = `${toutSu.paliers[1].gestes.length} déjà sus`

  it.each([['bureau', false], ['téléphone', true]])('Z5-6 — %s : « déjà sus », jamais « 0 sur 0 »', async (_nom, tel) => {
    telephone.mockReturnValue(tel)
    lireSuivi.mockResolvedValue(avec(toutSu))
    const { container } = page()
    expect(await screen.findByRole('region', { name: toutSu.paliers[1].titre })).toHaveTextContent(attendu)
    expect(screen.getByText(attendu).className).not.toContain('--v)')
    expect(container.textContent).not.toMatch(/0 sur 0/)
  })

  it('FB-06 — la barre d’un palier n’a que les gestes comptés : un segment pour « 1 sur 1 »', async () => {
    telephone.mockReturnValue(true)
    const [jourJ, ...autres] = anas.paliers
    const gestes = jourJ.gestes.map((g, i) => ({ ...g, etat: ['fait', 'nouveau'][i] ?? 'sait_deja' }))
    lireSuivi.mockResolvedValue(avec({ ...anas, paliers: [{ ...jourJ, gestes }, ...autres] }))
    page()
    const palier = await screen.findByRole('region', { name: jourJ.titre })
    expect(palier.textContent).toContain('1 sur 1')
    expect(palier.querySelectorAll('[aria-hidden="true"] > span')).toHaveLength(1)
  })

  it('au téléphone, sans numéro : une phrase utile, jamais un bouton mort', async () => {
    telephone.mockReturnValue(true)
    lireSuivi.mockResolvedValue(avec({ ...anas, employe: { ...anas.employe, telephone: null } }))
    page()
    expect(await screen.findByText('Pas encore de numéro pour Anas : il s’ajoute dans « Mes préférences ».')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Appeler|WhatsApp/ })).toBeNull()
  })

  it('le geste bloqué se rappelle par sa clé', async () => {
    relancerGeste.mockResolvedValue(anas)
    page()
    await userEvent.click(await screen.findByRole('button', { name: 'Rappeler ce geste à Anas' }))
    expect(relancerGeste).toHaveBeenCalledWith(31, { cle: 'scanner_series' })
    expect(await screen.findByText('Rappel envoyé. Anas le verra à sa prochaine connexion.')).toBeInTheDocument()
  })

  it('deux réponses, pas de note : « pas encore » reste réversible', async () => {
    lireSuivi.mockResolvedValue(avec(prete))
    validerPret.mockResolvedValue({ ...prete, reponse_referent: { reponse: 'pas_encore', le: '2027-01-05T10:00:00+01:00' } })
    const { container } = page()
    // Maquette Referent (CORRECTIONS-v1.2 J) : la phrase sous le bouton actif.
    expect(await screen.findByText('Tout est fait. Vous confirmez que le travail est bon.')).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Pas encore' }))
    expect(validerPret).toHaveBeenCalledWith(31, { decision: 'pas_encore' })
    expect(await screen.findByText(/Vous avez répondu « pas encore »/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Je l’ai vu faire' })).toBeEnabled()
    expect(container.querySelectorAll('input')).toHaveLength(1)
    expect(container.querySelector('select, [type="radio"], [type="range"], [type="number"]')).toBeNull()
  })

  it('le mot part avec la validation, qui est datée et nominative', async () => {
    lireSuivi.mockResolvedValue(avec(prete))
    validerPret.mockResolvedValue({ ...prete, pret: { le: '2027-01-05T10:00:00+01:00', par: 'Hamza Alaoui', valide_soi_meme: false } })
    page()
    await userEvent.type(await screen.findByLabelText('Un mot pour Anas'), 'Beau travail')
    await userEvent.click(screen.getByRole('button', { name: 'Je l’ai vu faire' }))
    // Z10 N-15 — un appui ne valide pas : on peut revenir, ou confirmer.
    expect(validerPret).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(screen.queryByRole('group', { name: 'Confirmer la validation' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Je l’ai vu faire' }))
    await userEvent.click(screen.getByRole('button', { name: 'Oui, je l’ai vu faire' }))
    expect(validerPret).toHaveBeenCalledWith(31, { decision: 'vu_faire', mot: 'Beau travail' })
    expect(await screen.findByText(/Vu faire par Hamza Alaoui/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pas encore' })).toBeNull()
  })

  it('une date en fin de phrase ne double jamais le point (« 26 déc.. »)', async () => {
    const decembre = '2026-12-26T09:00:00+00:00'
    expect(jour(decembre)).toBe('sam. 26 déc.')
    expect(jourFinDePhrase(decembre)).toBe('sam. 26 déc')
    expect(jourFinDePhrase('2026-05-02T09:00:00+00:00')).toBe('sam. 2 mai')
    for (const fiche of [
      { ...prete, pret: { le: decembre, par: 'Hamza Alaoui', valide_soi_meme: false } },
      { ...prete, reponse_referent: { reponse: 'pas_encore', le: decembre } },
    ]) {
      lireSuivi.mockResolvedValue(avec(fiche))
      const { container, unmount } = page()
      expect(await screen.findByText(/le sam\. 26 déc\./)).toBeInTheDocument()
      expect(container.textContent).not.toContain('..')
      unmount()
    }
  })

  it('Z10 N-07 — le référent lit aussi le mot du Directeur, sous le sien', async () => {
    const mots = [
      { texte: 'Beau travail.', auteur: 'Hamza', le: '2027-01-05T10:00:00+01:00' },
      { texte: 'Bienvenue.', auteur: 'Reda', le: '2027-01-04T09:00:00+01:00' }]
    lireSuivi.mockResolvedValue(avec({ ...anas, mot: mots[0], mots }))
    page()
    const liste = await screen.findByRole('list', { name: 'Mots laissés' })
    expect(liste.textContent.indexOf('Beau travail.')).toBeLessThan(liste.textContent.indexOf('Bienvenue.'))
    expect(screen.queryByRole('button', { name: 'Retirer le mot' })).toBeNull()
  })

  it('le mot part aussi seul, et le refus du serveur s’affiche près du geste', async () => {
    envoyerMot.mockRejectedValue({ response: { data: { mot: ['Le mot est trop long.'] } } })
    page()
    await userEvent.type(await screen.findByLabelText('Un mot pour Anas'), 'Courage')
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer ce mot sans répondre' }))
    expect(envoyerMot).toHaveBeenCalledWith(31, { mot: 'Courage' })
    expect(await screen.findByRole('alert')).toHaveTextContent('Le mot est trop long.')
  })

  it('B5-05 — qui attend sa confirmation se lit « À valider », et la coque est relue après', async () => {
    const aya = { ...anas, employe: { ...anas.employe, id: 32, nom: 'Aya Alami' } }
    lireSuivi.mockResolvedValue({ ...suivi, a_valider: 1, employes: [prete, aya] })
    validerPret.mockResolvedValue({ ...prete, validation_possible: false, pret: { par: 'Salma Idrissi', le: '2026-12-26', valide_soi_meme: false } })
    api.get.mockResolvedValue({ data: suivi })
    await mesSuivis(anas.referent.id)
    page()
    const liste = await screen.findByRole('navigation', { name: 'Les collègues que vous accompagnez' })
    expect(liste.textContent).toContain('1 à valider')
    // D4 — le compte ne défile pas avec les noms : au téléphone, il sortait de l'écran.
    expect(within(liste).getByText('1 à valider').closest('.overflow-x-auto')).toBeNull()
    expect(within(liste).getByRole('link', { name: `${anas.employe.nom} À valider` })).toBeInTheDocument()
    expect(within(liste).getByRole('link', { name: 'Aya Alami' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Je l’ai vu faire' }))
    await userEvent.click(screen.getByRole('button', { name: /^Oui/ }))
    expect(await within(liste).findByRole('link', { name: anas.employe.nom })).toBeInTheDocument()
    expect(liste.textContent).not.toContain('à valider')
    api.get.mockClear()
    await mesSuivis(anas.referent.id)
    expect(api.get).toHaveBeenCalledTimes(1)
  })

  it('un autre collègue reçoit « introuvable »', async () => {
    page({ id: 99 })
    expect(await screen.findByText('Cette prise en main est introuvable.')).toBeInTheDocument()
    expect(screen.queryByText(/Anas/)).toBeNull()
  })

  it('refus 403 : « introuvable »', async () => {
    lireSuivi.mockRejectedValue({ response: { status: 403 } })
    page()
    expect(await screen.findByText('Cette prise en main est introuvable.')).toBeInTheDocument()
  })
})

describe('Référent — son entrée dans la coque', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    oublierSuivis()
    api.get.mockResolvedValue({ data: suivi })
  })

  it('n’apparaît que s’il suit quelqu’un, avec une seule lecture par session', async () => {
    const premier = monter(<AccesReferent />)
    expect(await screen.findByRole('link', { name: 'Accompagner Anas' })).toHaveAttribute('href', '/prise-en-main/suivi/31')
    premier.unmount()
    monter(<AccesReferent />)
    expect(await screen.findByRole('link', { name: 'Accompagner Anas' })).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledTimes(1)
  })

  it('B5-05 — une pastille dit qu’un collègue attend, à l’en-tête comme au tiroir', async () => {
    api.get.mockResolvedValue({ data: { ...suivi, employes: [prete] } })
    const entete = monter(<AccesReferent />)
    const lien = await screen.findByRole('link', { name: 'Accompagner Anas · 1 à valider' })
    expect(lien.querySelector('[data-pastille]')).toHaveTextContent('1')
    entete.unmount()
    telephone.mockReturnValue(true)
    monter(<AccesReferent tiroir />)
    expect(await screen.findByRole('link', { name: 'Accompagner Anas · 1 à valider' })).toBeInTheDocument()
    telephone.mockReturnValue(false)
  })

  it('qui n’accompagne personne (/auth/me/) : aucune lecture de suivi/, donc aucun 403', async () => {
    monter(<AccesReferent />, { id: 99, accompagne: false })
    monter(<AccesReferent />, { id: 98 }) // profil pas encore relu (juste après la connexion)
    await new Promise((fini) => setTimeout(fini, 0))
    expect(api.get).not.toHaveBeenCalled()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('rien pour qui ne suit personne (403), ni fonction éteinte (aucun appel)', async () => {
    api.get.mockRejectedValue({ response: { status: 403 } })
    monter(<AccesReferent />, { id: 99, accompagne: true })
    await Promise.resolve()
    expect(screen.queryByRole('link')).toBeNull()
    api.get.mockClear()
    oublierSuivis()
    monter(<AccesReferent />, undefined, undefined, ['prise_en_main'])
    await Promise.resolve()
    expect(api.get).not.toHaveBeenCalled()
  })
})
