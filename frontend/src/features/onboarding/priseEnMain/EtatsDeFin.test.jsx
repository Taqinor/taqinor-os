import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import BienvenuePage from './BienvenuePage'
import { moduleConfigs } from '../../../router/moduleRoutes'
import { estAutoriseEntree } from '../../../router/moduleGating'
import { lireFicheExemple, signalerOuverture } from './priseEnMainApi'

vi.mock('./priseEnMainApi', () => ({
  lirePriseEnMain: vi.fn(),
  remettrePlusTard: vi.fn(() => Promise.resolve()),
  signalerOuverture: vi.fn(() => Promise.resolve()),
  lireFicheExemple: vi.fn(() => Promise.resolve({ fiche: null })),
}))

const lireInterventions = vi.fn()
vi.mock('../../../api/installationsApi', () => ({ default: { getInterventions: (...a) => lireInterventions(...a) } }))

const valide = contrat.exemple_valide
// Le même accord sans geste neuf : tous les « nouveau » remis « fait ».
const sansNeuf = (reponse) => ({
  ...reponse,
  paliers: reponse.paliers.map((p) => ({
    ...p,
    faits: p.total,
    gestes: p.gestes.map((g) => (g.etat === 'sait_deja' ? g : { ...g, etat: 'fait' })),
  })),
})

// Le même accord porté par les gestes d'un autre métier.
const gestesDUnAutre = (reponse, premier, ecran) => ({
  ...reponse,
  paliers: reponse.paliers.map((p, i) => ({
    ...p,
    gestes: p.gestes.map((g, j) => ({ ...g, cle: i + j === 0 ? premier : `${premier}_${i}_${j}`, chemin: ecran })),
  })),
})
// La garde de la route (module.config), telle que le routeur l'applique.
const ouvrable = (chemin, palier, permissions) => {
  if (chemin === '/apps') return true
  const route = moduleConfigs.flatMap((c) => c.routes ?? []).find((r) => r.path === chemin)
  return Boolean(route) && estAutoriseEntree(route, palier, permissions, null)
}
const TECHNICIEN = ['installation_voir', 'installation_gerer', 'intervention_gerer', 'stock_voir']

// Les heures s'affichent à l'heure légale du Maroc (GMT en 2027), pas au décalage écrit.
function monter(reponse, auth = { user: { first_name: 'Yasmine' } }) {
  const lire = () => Promise.resolve(reponse)
  const store = configureStore({ reducer: { auth: (s = auth) => s } })
  return render(
    <Provider store={store}>
      <MemoryRouter><BienvenuePage lire={lire} /></MemoryRouter>
    </Provider>,
  )
}

describe('EtatsDeFin', () => {
  beforeEach(() => vi.clearAllMocks())

  it('validé : autonome, les dates, qui a validé, le mot, le retour à la file', async () => {
    monter(sansNeuf(valide))
    expect(await screen.findByRole('heading', { name: 'Vous êtes autonome, Yasmine.' })).toBeInTheDocument()
    // La forme de la maquette remplace la phrase épicène de Z5-4 (le produit ignore le genre).
    // CORRECTIONS-v1.2 G, rendu sans genre (F2) : la prise en main est « Validée », pas la personne.
    expect(screen.getByText('Salma a validé votre prise en main, le ven. 15 janv. à 15 h 10')).toBeInTheDocument()
    expect(screen.getByText('Validée')).toBeInTheDocument()
    expect(screen.getByText(`« ${valide.mot.texte} »`)).toBeInTheDocument()
    expect(screen.getByText('Fait le lun. 4 janv. à 8 h 12')).toBeInTheDocument()
    expect(screen.getByText('Vous saviez déjà, noté par Reda')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Retour à ma file du jour/ })).toHaveAttribute('href', '/crm/relances')
  })

  it.each([
    ['technicien', 'ouvrir_ma_journee', '/ma-journee', 'Retour à ma journée', '/ma-journee', TECHNICIEN],
    ['commerciale', 'ouvrir_file_du_jour', '/crm/relances', 'Retour à ma file du jour', '/crm/relances', ['crm_voir']],
    ['autre rôle', 'lire_un_rapport', '/reporting', 'Retour à l’accueil', '/apps', []],
  ])('B3-03 — le bouton de fin suit le métier : %s', async (_, premier, ecran, libelle, vers, droits) => {
    monter(gestesDUnAutre(sansNeuf(valide), premier, ecran))
    const lien = await screen.findByRole('link', { name: new RegExp(libelle) })
    expect(lien).toHaveAttribute('href', vers)
    expect(ouvrable(lien.getAttribute('href'), 'responsable', droits)).toBe(true)
  })

  // Z18 — droits des rôles système (apps/roles/permissions_registre.py), la part qui ouvre une route.
  it.each([
    ['Commercial', 'normal', ['crm_voir', 'crm_modifier', 'visites_voir'], '/crm/relances', 'Retour à ma file du jour'],
    ['Commercial responsable', 'responsable', ['crm_voir', 'crm_modifier', 'visites_voir', 'visites_valider'], '/crm/relances', 'Retour à ma file du jour'],
    ['Commercial terrain', 'normal', ['visites_voir', 'visites_creer', 'visites_modifier'], '/visites', 'Retour à l’accueil'],
    ['Technicien', 'normal', ['installation_voir', 'intervention_gerer', 'visites_voir'], '/visites', 'Retour à l’accueil'],
    ['Technicien responsable', 'responsable', ['installation_voir', 'intervention_gerer', 'visites_voir', 'visites_valider'], '/visites', 'Retour à l’accueil'],
    ['sans CRM ni terrain', 'normal', ['stock_voir'], '/apps', 'Retour à l’accueil'],
  ])('Z18 — %s : « Le faire maintenant » et le bouton de fin ne mènent qu’à un écran ouvrable', async (nom, palier, permissions, vers, fin) => {
    const auth = { user: { first_name: 'Yasmine' }, role: palier, permissions, role_nom: nom }
    const visite = contrat.exemple.paliers.flatMap((p) => p.gestes).find((g) => g.cle === 'planifier_visite')
    const paliers = [{ ...contrat.exemple.paliers[0], faits: 1, total: 2, gestes: [
      { ...visite, cle: 'deja_vu', titre: 'Déjà vu', etat: 'fait' }, visite,
    ] }]
    const enCours = { ...contrat.exemple, pret: null, mot: null, geste_suivant: visite.cle, paliers }
    const courant = monter(enCours, auth)
    const faire = await screen.findAllByRole('link', { name: /Le faire maintenant/ })
    for (const lien of faire) {
      expect(lien).toHaveAttribute('href', vers)
      expect(ouvrable(lien.getAttribute('href'), palier, permissions)).toBe(true)
    }
    // Sur un écran de repli, le toucher ne va pas chercher la fiche d'exemple (fiche CRM).
    if (vers !== '/crm/relances') {
      // La carte lit la fiche une fois à son affichage, après le premier rendu : on attend cette
      // lecture-là avant de compter, sinon elle tombe parfois après la remise à zéro.
      await waitFor(() => expect(lireFicheExemple).toHaveBeenCalledTimes(1))
      lireFicheExemple.mockClear()
      await userEvent.click(faire.at(-1))
      expect(lireFicheExemple).not.toHaveBeenCalled()
    }
    courant.unmount()
    monter(sansNeuf({ ...valide, paliers: [{ ...valide.paliers[0], gestes: paliers[0].gestes }] }), auth)
    const retour = await screen.findByRole('link', { name: new RegExp(fin) })
    expect(ouvrable(retour.getAttribute('href'), palier, permissions)).toBe(true)
  })

  it('B3-03 — la file de la commerciale n’est pas ouvrable au technicien', () => {
    expect(ouvrable('/crm/relances', 'responsable', TECHNICIEN)).toBe(false)
  })

  it('B3-03 — un geste nouveau du technicien ne parle pas de devis', async () => {
    monter(gestesDUnAutre(valide, 'ouvrir_ma_journee', '/ma-journee'))
    const essai = await screen.findByRole('link', { name: 'Essayer sur ma prochaine intervention' })
    expect(essai).toHaveAttribute('href', '/ma-journee')
    // B4-07 — aller essayer ne range pas la nouveauté : Ma journée la montre encore.
    signalerOuverture.mockClear()
    await userEvent.click(essai)
    expect(signalerOuverture).not.toHaveBeenCalled()
  })

  it('B4-07 — sans aucune intervention à venir : la phrase, jamais un écran vide', async () => {
    lireInterventions.mockResolvedValue({ data: { count: 0, results: [] } })
    monter(gestesDUnAutre(valide, 'ouvrir_ma_journee', '/ma-journee'))
    expect(await screen.findByText('Vous n’avez pas encore d’intervention : ce geste se fera sur la prochaine.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Essayer sur ma prochaine intervention' })).toBeNull()
    expect(lireInterventions.mock.calls.at(-1)[0]).toHaveProperty('date_from')
  })

  it.each([
    ['une intervention à venir', () => Promise.resolve({ data: [{ id: 9 }] })],
    ['lecture en échec (hors ligne)', () => Promise.reject(new Error('réseau'))],
  ])('B4-07 — %s : le lien reste', async (_nom, reponse) => {
    lireInterventions.mockImplementation(reponse)
    monter(gestesDUnAutre(valide, 'ouvrir_ma_journee', '/ma-journee'))
    await new Promise((fini) => setTimeout(fini, 0))
    expect(screen.getByRole('link', { name: 'Essayer sur ma prochaine intervention' })).toBeInTheDocument()
  })

  it('validé par le Directeur : dit qui, sans « autonome » quand des gestes restent', async () => {
    // Un seul geste fait ; les « sait déjà » notés depuis la fiche (sans « à l'accord »).
    let premier = true
    const paliers = valide.paliers.map((p) => {
      const gestes = p.gestes.map((g) => {
        if (g.etat === 'sait_deja') return { ...g, preuve: 'Coché par Reda' }
        const etat = premier ? 'fait' : 'a_faire'
        premier = false
        return { ...g, etat }
      })
      return { ...p, gestes, faits: gestes.filter((g) => g.etat === 'fait').length }
    })
    const total = paliers.reduce((n, p) => n + p.total, 0)
    const sus = paliers.flatMap((p) => p.gestes).filter((g) => g.etat === 'sait_deja').length
    monter({ ...valide, paliers, pret: { le: valide.pret.le, par: 'Reda Alaoui', valide_soi_meme: true } })
    expect(await screen.findByRole('heading', { name: 'Votre prise en main est validée, Yasmine.' })).toBeInTheDocument()
    expect(screen.getByText('Reda Alaoui a validé votre prise en main, le ven. 15 janv. à 15 h 10')).toBeInTheDocument()
    expect(screen.getByText(`1 geste fait sur ${total}, ${sus} que vous saviez déjà. Voici les dates, palier par palier.`)).toBeInTheDocument()
    expect(screen.getByText('Vous saviez déjà, noté par Reda')).toBeInTheDocument()
    expect(screen.getByText(`${valide.mot.auteur}, le ven. 15 janv. à 15 h 10`)).toBeInTheDocument()
    expect(screen.queryByText(/autonome|vous-même/)).not.toBeInTheDocument()
  })

  it('Z5-6 — validé sans aucun geste fait : pas de « Voici les dates »', async () => {
    const paliers = valide.paliers.map((p) => ({ ...p, faits: 0, termine_le: null, gestes: p.gestes.map((g) => ({ ...g, etat: 'a_faire', fait_le: null })) }))
    monter({ ...valide, paliers })
    expect(await screen.findByText(/^0 geste fait sur/)).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('Voici les dates')
  })

  it('jamais « Validée » sans validation, même tous les gestes faits', async () => {
    monter({ ...sansNeuf(valide), pret: null, mot: null })
    expect(await screen.findByRole('heading', { name: 'Ma prise en main' })).toBeInTheDocument()
    expect(screen.queryByText('Validée')).not.toBeInTheDocument()
    expect(screen.queryByText(/autonome/)).not.toBeInTheDocument()
  })

  it('« Nouveau » garde les coches ; la croix dit la nouveauté vue', async () => {
    monter(valide)
    expect(await screen.findByText('Nouveau pour vous · 1 geste')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Encaisser un paiement' })).toBeInTheDocument()
    expect(screen.getByText('Prise en main terminée, rien n’a été décoché.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Plus tard' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'L’essayer maintenant' })).toHaveAttribute('href', '/ventes/paiements')
    await userEvent.click(screen.getByRole('button', { name: 'Fermer pour de bon' }))
    expect(signalerOuverture).toHaveBeenCalledWith('encaisser_paiement')
    expect(screen.queryByText(/Nouveau pour vous/)).not.toBeInTheDocument()
  })
})
