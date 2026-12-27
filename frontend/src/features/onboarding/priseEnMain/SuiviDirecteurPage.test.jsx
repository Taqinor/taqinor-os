/* PEM45 — le suivi et la fiche, sur l'échantillon du contrat. */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_suivi.json'
import listeReferents from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_referents.json'
import SuiviDirecteurPage from './SuiviDirecteurPage'
import FicheEmployePage from './FicheEmployePage'
import { envoyerMot, lireReferents, lireSuivi, relancerGeste, validerPret } from './directeurApi'
import { compter, de } from './outils'
import { buildModuleRoutes, moduleConfigs, moduleNavSections } from '../../../router/moduleRoutes'
import { filterNavSections } from '../../../router/moduleGating'
import { buildInstalledApps } from '../../../lib/apps/useInstalledApps'

vi.mock('./directeurApi', () => ({
  lireSuivi: vi.fn(), lireReferents: vi.fn(), poserAccord: vi.fn(),
  marquerSaitDeja: vi.fn(), envoyerMot: vi.fn(), relancerGeste: vi.fn(), validerPret: vi.fn(),
}))

const suivi = contrat.exemple
const anas = suivi.employes[0]
const store = configureStore({ reducer: { auth: (s = { user: { id: 1 } }) => s } })
const monter = (url = '/prises-en-main') => render(
  <Provider store={store}>
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/prises-en-main" element={<SuiviDirecteurPage />} />
        <Route path="/prises-en-main/:id" element={<FicheEmployePage />} />
      </Routes>
    </MemoryRouter>
  </Provider>,
)

describe('Prises en main — Directeur', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    lireSuivi.mockResolvedValue(suivi)
    lireReferents.mockResolvedValue(listeReferents.exemple)
  })

  it('« à aider » vient du serveur', async () => {
    // Le serveur seul décide : un blocage rendu sans « à aider » ne change rien à l'écran.
    lireSuivi.mockResolvedValue({ ...suivi, en_cours: 7, a_aider: 0, employes: [{ ...anas, a_aider: false }] })
    const { container } = monter()
    const carte = await screen.findByRole('article', { name: 'Anas Berrada' })
    expect(container.textContent).toContain('7 en cours · 0 à aider')
    expect(within(carte).queryByText('à aider')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Aider Anas' })).toBeNull()
  })

  it('B5-05 — qui attend sa confirmation porte « À valider », et le résumé les compte', async () => {
    lireSuivi.mockResolvedValue({ ...suivi, a_valider: 1, employes: [{ ...anas, blocage: null, a_aider: false, validation_possible: true }] })
    const { container } = monter()
    const carte = await screen.findByRole('article', { name: 'Anas Berrada' })
    expect(within(carte).getByText('À valider')).toBeInTheDocument()
    expect(container.textContent).toContain('1 à valider')
  })

  it('montre l’employé à aider sans ouvrir de fiche, puis les autres', async () => {
    const { container } = monter()
    const carte = await screen.findByRole('article', { name: 'Anas Berrada' })
    expect(carte.textContent).toContain('à aider')
    expect(carte.textContent).toContain('Bloqué depuis 3 jours sur')
    expect(carte.textContent).toContain('Ouvert 4 fois, jamais terminé')
    expect(carte.textContent).toContain('4 sur 6')
    expect(screen.getByRole('link', { name: 'Aider Anas' })).toHaveAttribute('href', '/prises-en-main/31')
    expect(screen.getByRole('heading', { name: 'Les autres' })).toBeInTheDocument()
    expect(container.textContent).toContain('Non accordée')
    expect(container.innerHTML).not.toMatch(/onboarding|checklist|tutoriel|\btour\b/i)
  })

  it('la fiche dit la preuve de chaque coche', async () => {
    monter('/prises-en-main/31')
    const jourJ = await screen.findByRole('region', { name: "Aujourd'hui" })
    const gestes = anas.paliers[0].gestes
    within(jourJ).getAllByRole('listitem').forEach((ligne, i) => expect(ligne.textContent).toContain(`Fait · ${gestes[i].preuve}`))
    expect(screen.getByRole('region', { name: 'Cette semaine' }).textContent).toContain('Pas encore · se coche quand')
    // Maquette DirFiche (CORRECTIONS-v1.2 F) : la condition dit le palier qui reste et l'avancement.
    expect(screen.getByText('Possible quand Cette semaine est terminé. Anas en est à 4 sur 6.')).toBeInTheDocument()
    // Le Directeur n'est pas le référent : ses deux réponses ne lui sont pas proposées.
    expect(screen.queryByRole('button', { name: 'Je l’ai vu faire' })).toBeNull()
  })

  it('D-03 — la fiche ne propose que les référents servis, rôle à côté du nom', async () => {
    monter('/prises-en-main/31')
    const liste = await screen.findByRole('combobox', { name: /^Référent/ })
    await within(liste).findByRole('option', { name: 'Salma Idrissi (Commercial)' })
    expect(lireReferents).toHaveBeenCalledWith({ employe: 31 })
    const attendus = ['Aucun', 'Salma Idrissi (Commercial)', 'Reda Kasri (Directeur)']
    // Le référent en place qui n'est plus permis reste lisible, sans être un choix.
    const enPlace = anas.referent && !listeReferents.exemple.referents.some((r) => r.id === anas.referent.id)
    if (enPlace) attendus.splice(1, 0, anas.referent.nom)
    expect([...liste.options].map((o) => o.textContent)).toEqual(attendus)
    expect([...liste.options].filter((o) => o.disabled).map((o) => o.textContent)).toEqual(enPlace ? [anas.referent.nom] : [])
  })

  it('« Valider moi-même » est tracé comme tel, après confirmation', async () => {
    const pret = { le: '2027-01-05T10:00:00+01:00', par: 'Reda Kasri', valide_soi_meme: true }
    validerPret.mockResolvedValue({ ...anas, pret })
    monter('/prises-en-main/31')
    await userEvent.click(await screen.findByRole('button', { name: 'Valider moi-même' }))
    expect(validerPret).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Oui, valider' }))
    expect(validerPret).toHaveBeenCalledWith(31, { decision: 'moi_meme' })
    expect(await screen.findByText(/Validée directement par Reda Kasri/)).toBeInTheDocument()
  })

  it('B4-05 — la confirmation compte les gestes non prouvés et ne dit « sans le référent » qu’à un autre', async () => {
    const ouvrir = async () => {
      await userEvent.click(await screen.findByRole('button', { name: 'Valider moi-même' }))
      return screen.getByRole('group', { name: 'Confirmer la validation' }).textContent
    }
    const autre = monter('/prises-en-main/31')
    expect(await ouvrir()).toContain('Valider Anas sans le référent ? 2 gestes sur 11 ne sont pas encore prouvés.')
    autre.unmount()
    lireSuivi.mockResolvedValue({ ...suivi, employes: [{ ...anas, referent: { ...anas.referent, id: 1 } }] })
    monter('/prises-en-main/31')
    const texte = await ouvrir()
    expect(texte).toContain('Valider Anas alors que 2 gestes sur 11 ne sont pas encore prouvés ?')
    expect(texte).not.toContain('sans le référent')
  })

  it('B4-04 — au téléphone, la colonne de la fiche n’impose pas de largeur', async () => {
    monter('/prises-en-main/31')
    const titre = await screen.findByRole('heading', { level: 1 })
    expect(titre.closest('section').className.split(' ')).not.toContain('min-w-[560px]')
    expect(titre.closest('section').className.split(' ')).toContain('min-w-0')
  })

  it('affiche le refus du serveur à côté du geste', async () => {
    validerPret.mockRejectedValue({ response: { status: 400, data: { detail: 'Sa prise en main est validée.' } } })
    monter('/prises-en-main/31')
    await userEvent.click(await screen.findByRole('button', { name: 'Valider moi-même' }))
    await userEvent.click(screen.getByRole('button', { name: 'Oui, valider' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Sa prise en main est validée.')
  })

  it('refus : le motif seul, sans l’enveloppe technique', async () => {
    validerPret.mockRejectedValue({ response: { status: 400, data: {
      detail: 'Sa prise en main est validée.',
      error: { code: 'validation_error', message: 'Requête invalide.', fields: {}, request_id: 'r1' },
    } } })
    monter('/prises-en-main/31')
    await userEvent.click(await screen.findByRole('button', { name: 'Valider moi-même' }))
    await userEvent.click(screen.getByRole('button', { name: 'Oui, valider' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Sa prise en main est validée.')
  })

  it('D-04 — « Nouvel employé » ouvre le formulaire, et le rail est sur les écrans du Directeur', async () => {
    const RAIL = { 'Qui en est où': '/prises-en-main', 'Nouvel employé': '/admin/users?nouveau=employe', 'Réglages': '/prises-en-main/reglages' }
    for (const url of ['/prises-en-main', '/prises-en-main/31']) {
      const { unmount } = monter(url)
      const rail = await screen.findByRole('navigation', { name: 'Prises en main' })
      for (const [nom, href] of Object.entries(RAIL)) {
        expect(within(rail).getByRole('link', { name: nom })).toHaveAttribute('href', href)
      }
      expect(within(rail).getByRole('link', { name: 'Qui en est où' })).toHaveAttribute('aria-current', 'page')
      unmount()
    }
  })

  it('D-06 — « de » s’élide devant une voyelle ou un h, pas devant une consonne ni un y semi-voyelle', async () => {
    expect(['Nour', 'Anas', 'Élise', 'Hamid', 'Youssef', 'Yasmine', 'Yves'].map(de))
      .toEqual(['de Nour', 'd’Anas', 'd’Élise', 'd’Hamid', 'de Youssef', 'de Yasmine', 'd’Yves'])
    lireSuivi.mockResolvedValue({ ...suivi, employes: [{ ...anas, employe: { ...anas.employe, nom: 'Nour Haddad' } }] })
    monter('/prises-en-main/31')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/^La prise en main de Nour Haddad$/)
  })

  it('D-07 — la fiche attend la validation sans accord de genre', async () => {
    const yasmine = { ...anas, employe: { ...anas.employe, nom: 'Yasmine El Fassi' }, pret: null }
    lireSuivi.mockResolvedValue({ ...suivi, employes: [yasmine] })
    const { container, unmount } = monter('/prises-en-main/31')
    expect(await screen.findByRole('heading', { name: /dira quand la prise en main de Yasmine est terminée$/ })).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/prête?\b/i)
    unmount()
    lireSuivi.mockResolvedValue({ ...suivi, employes: [{ ...yasmine, pret: { le: '2027-01-05T10:00:00+01:00', par: 'Reda Kasri', valide_soi_meme: false } }] })
    monter('/prises-en-main/31')
    expect(await screen.findByRole('heading', { name: 'La prise en main de Yasmine est terminée' })).toBeInTheDocument()
    // Z10 N-13 — l'état se lit en tête de fiche, avec l'heure.
    expect(screen.getByRole('heading', { level: 1 }).parentElement).toHaveTextContent('Terminée le mar. 5 janv. à 9 h 00')
  })

  it('B5-09 — le référent connecté lit « Vous direz quand… », pas son propre prénom', async () => {
    lireSuivi.mockResolvedValue({ ...suivi, employes: [{ ...anas, pret: null, referent: { ...anas.referent, id: 1 } }] })
    monter('/prises-en-main/31')
    expect(await screen.findByRole('heading', { name: /^Vous direz quand la prise en main .+ est terminée$/ })).toBeInTheDocument()
  })

  it('B5-08 — sous le nom du référent : « validera », jamais « valide »', async () => {
    lireSuivi.mockResolvedValue({ ...suivi, employes: [{ ...anas, pret: null }] })
    monter()
    expect(await screen.findByText('validera')).toBeInTheDocument()
  })

  // Z5-6 — un palier entièrement « déjà su » ne se lit pas « 0 sur 0 » en vert (un seul décompte : `commun.js`).
  const toutSu = {
    ...anas,
    paliers: anas.paliers.map((p, i) => (i !== 1 ? p
      : { ...p, faits: 0, total: 0, gestes: p.gestes.map((g) => ({ ...g, etat: 'sait_deja' })) })),
  }
  const attendu = `${toutSu.paliers[1].gestes.length} déjà sus`

  it.each(['/prises-en-main', '/prises-en-main/31'])('Z5-6 — %s : « déjà sus », jamais « 0 sur 0 »', async (url) => {
    lireSuivi.mockResolvedValue({ ...suivi, employes: [toutSu] })
    const { container } = monter(url)
    await screen.findAllByText(toutSu.paliers[1].titre)
    expect(container.textContent).toContain(attendu)
    expect(container.textContent).not.toMatch(/0 sur 0/)
  })

  it('D-13 — un seul geste, un seul jour : au singulier', async () => {
    expect([compter(0, 'geste'), compter(1, 'geste'), compter(2, 'jour')]).toEqual(['0 geste', '1 geste', '2 jours'])
    lireSuivi.mockResolvedValue({ ...suivi, employes: [{ ...anas, blocage: { ...anas.blocage, jours: 1 } }] })
    const { container } = monter()
    await screen.findByRole('article', { name: 'Anas Berrada' })
    expect(container.textContent).toContain('Bloqué depuis 1 jour sur')
  })

  it('D-12 — « Dernier fait » dit l’heure', async () => {
    monter()
    const carte = await screen.findByRole('article', { name: 'Yasmine El Fassi' })
    expect(carte.textContent).toContain('M. Karim Bennis (Casablanca) · lun. 4 janv. 9 h 31')
  })

  it('D-08 — la relance laisse sa trace, et le second clic le dit avant d’envoyer', async () => {
    const relancee = { ...anas, relances: [{ geste: anas.blocage.geste, le: '2026-12-29T09:31:00+01:00' }] }
    lireSuivi.mockResolvedValue({ ...suivi, employes: [relancee, ...suivi.employes.slice(1)] })
    relancerGeste.mockResolvedValue(relancee)
    monter('/prises-en-main/31')
    const traces = await screen.findByRole('list', { name: 'Relances envoyées' })
    expect(traces.textContent).toBe('Scanner les numéros de série : relancé le mar. 29 déc. à 8 h 31')
    await userEvent.click(screen.getByRole('button', { name: 'Relancer ce geste' }))
    expect(relancerGeste).not.toHaveBeenCalled()
    expect(screen.getByRole('group', { name: 'Confirmer la relance' }).textContent).toContain('Déjà relancé le mar. 29 déc. à 8 h 31.')
    await userEvent.click(screen.getByRole('button', { name: 'Oui, relancer' }))
    expect(relancerGeste).toHaveBeenCalledTimes(1)
    expect(await screen.findByRole('status')).toHaveTextContent('Rappel envoyé. Anas le verra à sa prochaine connexion.')
  })

  it('D-09 — « Un mot » : envoi confirmé avec l’heure, champ vidé, mot gardé sur la fiche', async () => {
    const mot = { texte: 'Courage', auteur: 'Reda', le: '2026-12-29T09:31:00+01:00' }
    const avant = { texte: 'Bienvenue.', auteur: 'Salma', le: '2026-12-28T10:00:00+01:00' }
    const avec = { ...anas, mot, mots: [mot, avant] }
    envoyerMot.mockResolvedValue(avec)
    monter('/prises-en-main/31')
    const champ = await screen.findByRole('textbox', { name: 'Un mot pour Anas' })
    await userEvent.type(champ, 'Courage')
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer le mot' }))
    expect(envoyerMot).toHaveBeenCalledWith(31, { mot: 'Courage' })
    expect(await screen.findByRole('status')).toHaveTextContent('Envoyé à Anas, 8 h 31')
    expect(champ).toHaveValue('')
    expect(screen.getByText('« Courage »')).toBeInTheDocument()
    expect(screen.getByText('mar. 29 déc. à 8 h 31, par Reda')).toBeInTheDocument()
    // Z10 N-07 — le mot d'avant reste lisible, sous le dernier.
    expect(screen.getByText('lun. 28 déc. à 9 h 00, par Salma')).toBeInTheDocument()
    // D3-01 — retirer le dernier mot fait remonter le précédent : la
    // confirmation ne doit pas dire que CE mot vient d'être envoyé.
    envoyerMot.mockResolvedValue({ ...avec, mot: avant, mots: [avant] })
    await userEvent.click(screen.getByRole('button', { name: 'Retirer le mot' }))
    expect(envoyerMot).toHaveBeenLastCalledWith(31, { mot: '' })
    expect(await screen.findByText('Mot retiré.')).toHaveAttribute('role', 'status')
    expect(screen.queryByText(/Envoyé à Anas/)).toBeNull()
  })

  it('Z10 N-15 — Directeur référent : « Je l’ai vu faire » se confirme ou s’annule', async () => {
    const sien = { ...anas, referent: { ...anas.referent, id: 1 }, validation_possible: true, validation_raison: null }
    lireSuivi.mockResolvedValue({ ...suivi, employes: [sien, ...suivi.employes.slice(1)] })
    validerPret.mockResolvedValue(sien)
    monter('/prises-en-main/31')
    await userEvent.click(await screen.findByRole('button', { name: 'Je l’ai vu faire' }))
    expect(validerPret).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(validerPret).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Je l’ai vu faire' }))
    await userEvent.click(screen.getByRole('button', { name: 'Oui, je l’ai vu faire' }))
    expect(validerPret).toHaveBeenCalledWith(31, { decision: 'vu_faire' })
  })

  it('A5-14 — rien d’offert faute de visite : une phrase, « Je l’ai vu faire » inactif', async () => {
    const sien = {
      ...anas, referent: { ...anas.referent, id: 1 }, validation_possible: true, validation_raison: null,
      attente: 'Ces gestes se feront à votre première vraie visite.', blocage: null,
      paliers: anas.paliers.map((p) => ({ ...p, faits: 0, total: 0, gestes: [] })),
    }
    lireSuivi.mockResolvedValue({ ...suivi, employes: [sien] })
    const { container } = monter('/prises-en-main/31')
    expect(await screen.findByText('Ses gestes commenceront à sa première visite attribuée.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Je l’ai vu faire' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Valider moi-même' })).toBeEnabled()
    expect(container.textContent).not.toContain('Cette semaine')
  })

  it('N-12 — le serveur dit « pas d’écriture » : ni champ ni bouton du mot, le dernier reste lisible', async () => {
    const lecteur = { ...anas, peut_ecrire: false }
    lireSuivi.mockResolvedValue({ ...suivi, employes: [lecteur] })
    const { unmount } = monter('/prises-en-main/31')
    expect(await screen.findByRole('button', { name: 'Valider moi-même' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Un mot pour Anas' })).toBeNull()
    unmount()
    const courage = { texte: 'Courage', auteur: 'Reda', le: '2026-12-29T09:31:00+01:00' }
    lireSuivi.mockResolvedValue({ ...suivi, employes: [{ ...lecteur, mot: courage, mots: [courage] }] })
    monter('/prises-en-main/31')
    expect(await screen.findByText('« Courage »')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button', { name: /le mot$/ })).toBeNull()
  })

  it('interrupteur éteint (404) : rien n’est montré', async () => {
    lireSuivi.mockRejectedValue({ response: { status: 404 } })
    monter()
    expect(await screen.findByRole('alert')).toHaveTextContent('Cette page n’est pas disponible.')
  })
})

describe('Prises en main — la fonction éteinte ne montre rien', () => {
  const menu = (eteints) => filterNavSections(moduleNavSections, eteints)
    .flatMap((s) => s.items.map((i) => i.to)).filter((to) => to.startsWith('/prises-en-main'))
  const tuiles = (eteints) => buildInstalledApps(moduleConfigs, {
    disabledModules: eteints, role: 'admin', permissions: ['users_gerer'],
  }).filter((a) => a.key === 'prise_en_main')

  it('ni entrée de menu ni tuile éteinte, les deux allumée', () => {
    expect(menu(['prise_en_main'])).toEqual([])
    expect(tuiles(['prise_en_main'])).toEqual([])
    expect(menu([])).toEqual(['/prises-en-main'])
    expect(tuiles([])).toHaveLength(1)
  })

  it('ses six routes passent par la garde de module, sous la clé de la fonction', () => {
    const Cadre = ({ children }) => children
    const routes = buildModuleRoutes({
      WithLayout: Cadre, authLoader: null, roleLoader: () => null, moduleLoader: (cle) => cle,
    }).filter((r) => /^\/prises?-en-main/.test(r.path))
    expect(routes.map((r) => [r.path, r.loader])).toEqual([
      ['/prise-en-main', 'prise_en_main'],
      ['/prise-en-main/gestes', 'prise_en_main'],
      ['/prise-en-main/suivi/:id', 'prise_en_main'],
      ['/prises-en-main', 'prise_en_main'],
      ['/prises-en-main/reglages', 'prise_en_main'],
      ['/prises-en-main/:id', 'prise_en_main'],
    ])
  })
})
