/* ASTK332 — les états « à dessiner plus tard » d'Achats, de la réception au téléphone et du démarrage.
   Les états déjà construits sont tenus ailleurs : Achats.test.jsx (envoi, pas partie, sans prix, brouillons),
   Reception.test.jsx (saisie, refus, sans réseau, droit), Demarrage.test.jsx (droit, refus d'annulation). */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import echantillon from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import envois from '../../../../../backend/django_core/apps/stock/contract_samples/envois_commande.json'
import abimes from '../../../../../backend/django_core/apps/stock/contract_samples/reception_abimes.json'
import guideStock from '../../../../../backend/django_core/apps/stock/contract_samples/demarrage_guide.json'
import importApi from '../../../api/importApi'
import stockApi from '../../../api/stockApi'
import { ecrire, lectures } from '../commun/api'
import { heure } from '../commun/mots'
import { ContexteStock } from '../coque/contexteCoque'
import config from '../module.config.jsx'
import Achats from './Achats'
import Demarrage from './Demarrage'
import RecevoirTelephone from './RecevoirTelephone'

const etat = vi.hoisted(() => ({ envoyer: null, reception: null }))
vi.mock('../useVoitPrixAchat', () => ({ default: () => true, useVoitPrixAchat: () => true }))
vi.mock('../commun/useEnvois', () => ({ default: () => ({ envoyer: (g) => etat.envoyer(g) }) }))
vi.mock('./reception/useReception', () => ({ default: () => etat.reception }))
vi.mock('./reception/AutreChose', () => ({ default: () => null }))
vi.mock('../../../api/importApi', () => ({ default: { dryRun: vi.fn() } }))
vi.mock('../../../api/stockApi', () => ({
  default: {
    getBonsCommandeFournisseur: vi.fn(), getBonCommandeFournisseur: vi.fn(), getFournisseurs: vi.fn(), getRetoursFournisseur: vi.fn(),
    getFacturesFournisseur: vi.fn(), getProduitPrixFournisseurs: vi.fn(), performanceFournisseur: vi.fn(),
  },
}))
vi.mock('../commun/api', async (importe) => ({
  ...(await importe()),
  lectures: { aujourdhui: vi.fn(), produit: vi.fn(), promis: vi.fn(), lieux: vi.fn(), compteurs: vi.fn(), demarrage: vi.fn(), seuils: vi.fn(), reclamations: vi.fn() },
  ecrire: vi.fn(),
}))

const SERVI = echantillon.exemple
const GUIDE = guideStock.exemple
const groupe = SERVI.a_commander.fournisseurs[0]
const PANNE = { response: { status: 502, data: {} } }
const page = (results) => Promise.resolve({ data: { count: results.length, next: null, results } })
const BON = {
  id: 31, reference: 'CF-0031', statut: 'envoye', fournisseur: 1, fournisseur_nom: 'Atlas Solaire', date_commande: '2026-12-21',
  date_livraison_prevue: '2099-01-05', envoi: envois.exemple.envoi,
  lignes: [
    { id: 1, produit_nom: 'Panneau 710', quantite: 72, quantite_recue: 70, quantite_restante: 2 },
    { id: 2, produit_nom: 'Onduleur Deye', quantite: 2, quantite_recue: 1, quantite_restante: 1 },
  ],
}

function monterAchats() {
  const place = () => document.body.appendChild(document.createElement('div'))
  return render(
    <MemoryRouter initialEntries={['/stock/achats']}>
      <ContexteStock.Provider value={{ config: {}, telephone: false, placeSousTitre: place(), placeAction: place(), poserTitre: () => {} }}>
        <Achats />
      </ContexteStock.Provider>
    </MemoryRouter>,
  )
}

function monterDemarrage(adresse = '/stock/demarrage') {
  const auth = { role: 'admin', permissions: ['stock_creer'], role_nom: 'Directeur', user: { id: 1 } }
  const place = document.body.appendChild(document.createElement('div'))
  return render(
    <Provider store={configureStore({ reducer: { auth: () => auth } })}>
      <MemoryRouter initialEntries={[adresse]}>
        <ContexteStock.Provider value={{ placeSousTitre: place }}><Demarrage /></ContexteStock.Provider>
      </MemoryRouter>
    </Provider>,
  )
}
const fichier = (contenu) => new File([contenu], 'stock.csv')
const choisir = (contenu) => fireEvent.change(screen.getByTestId('dm-fichier'), { target: { files: [fichier(contenu)] } })
const APERCU = { mapping: { nom: 'nom', 'référence': 'sku', 'quantité': 'quantite_stock' }, non_mappees: [], conflits: [] }

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  etat.envoyer = vi.fn(() => Promise.resolve({ etat: 'envoye', donnees: { id: 90, reference: 'CF-0090' } }))
  lectures.aujourdhui.mockResolvedValue(SERVI)
  lectures.produit.mockResolvedValue({ prix_achat: '620' })
  lectures.promis.mockResolvedValue({ lignes: [] })
  lectures.reclamations.mockResolvedValue([])
  lectures.lieux.mockResolvedValue([{ id: 1, nom: 'Dépôt principal' }])
  lectures.compteurs.mockResolvedValue({ total: 0, seuil_a_definir: 0 })
  lectures.demarrage.mockResolvedValue({ ...GUIDE, imports: [] })
  ecrire.mockResolvedValue({})
  importApi.dryRun.mockResolvedValue({ data: APERCU })
  stockApi.getBonsCommandeFournisseur.mockImplementation(() => page([]))
  stockApi.getFournisseurs.mockImplementation(() => page([{ id: groupe.fournisseur_id, nom: groupe.nom, email: 'ventes@exemple.ma' }]))
  stockApi.getRetoursFournisseur.mockImplementation(() => page([]))
  stockApi.getFacturesFournisseur.mockImplementation(() => page([]))
  stockApi.getProduitPrixFournisseurs.mockResolvedValue({ data: [] })
  stockApi.performanceFournisseur.mockResolvedValue({ data: { otd_nb_mesures: 2 } })
})
afterEach(() => { cleanup(); document.body.innerHTML = '' })

describe('Achats', () => {
  it('rien à commander : la prochaine livraison est nommée', async () => {
    lectures.aujourdhui.mockResolvedValue({ ...SERVI, a_commander: { ...SERVI.a_commander, total: 0, fournisseurs: [], sans_fournisseur: [] } })
    monterAchats()
    expect(await screen.findByText(new RegExp(`Rien à commander\\. Prochaine livraison : .*${SERVI.livraisons[0].fournisseur}`))).toBeTruthy()
  })

  it('avant le premier comptage : le compte servi et « Reprendre le démarrage »', async () => {
    lectures.aujourdhui.mockResolvedValue({
      ...SERVI, comptage_initial: { comptes: 12, total: 64, fini: false },
      a_commander: { ...SERVI.a_commander, total: 0, fournisseurs: [], sans_fournisseur: [] },
    })
    monterAchats()
    expect(await screen.findByText('12 articles comptés sur 64. Les propositions viendront après.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reprendre le démarrage' })).toBeTruthy()
  })

  it('la commande déjà partie par un collègue le nomme, sans second envoi', async () => {
    stockApi.getBonCommandeFournisseur.mockResolvedValue({ data: { id: 90, reference: 'CF-0090', statut: 'envoye', lignes: [], envoi: envois.exemple.envoi } })
    monterAchats()
    const carte = within((await screen.findByRole('heading', { level: 3, name: groupe.nom })).closest('article'))
    await userEvent.click(await carte.findByRole('button', { name: /Relire et envoyer/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Envoyer par courriel' }))
    expect(await screen.findByText(new RegExp(`Déjà envoyée par Reda.* à ${heure(envois.exemple.envoi.le)}\\.`))).toBeTruthy()
    expect(etat.envoyer.mock.calls.filter(([g]) => g.url.includes('envoyer-email'))).toEqual([])
  })

  it('reçue en partie : ce qui est encore attendu se dit', async () => {
    stockApi.getBonsCommandeFournisseur.mockImplementation(() => page([BON]))
    monterAchats()
    expect(await screen.findByText(/2 .*et 1 .* encore attendus/)).toBeTruthy()
  })

  it('réception commencée : la carte le dit et propose de reprendre', async () => {
    stockApi.getBonsCommandeFournisseur.mockImplementation(() => page([BON]))
    lectures.aujourdhui.mockResolvedValue({ ...SERVI, livraisons: [{ ...SERVI.livraisons[0], bon_commande_id: 31, reception_commencee: { id: 77, reference: 'REC-0077' } }] })
    monterAchats()
    expect(await screen.findByRole('button', { name: 'Reprendre' })).toBeTruthy()
    expect(screen.getByText('Réception commencée')).toBeTruthy()
  })

  it('retours illisibles : la panne se dit et se relit, jamais une tuile tue', async () => {
    stockApi.getRetoursFournisseur.mockRejectedValue(PANNE)
    monterAchats()
    const bloc = await screen.findByTestId('achats-retours-erreur')
    const appels = stockApi.getRetoursFournisseur.mock.calls.length
    await userEvent.click(within(bloc).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(stockApi.getRetoursFournisseur.mock.calls.length).toBeGreaterThan(appels))
  })
})

describe('Achats : la carte Réclamations', () => {
  const R = abimes.reclamations.reponse_200.results[0]
  const servir = (liste = [R], telephone = '0522000000') => {
    lectures.reclamations.mockResolvedValue(liste)
    stockApi.getBonsCommandeFournisseur.mockImplementation(() => page([BON]))
    stockApi.getFournisseurs.mockImplementation(() => page([{ id: BON.fournisseur, nom: BON.fournisseur_nom, telephone }]))
  }
  const carte = () => within(screen.getByRole('region', { name: 'Réclamations' }))

  it('la réclamation servie : fournisseur, quantité, photos, attente, numéros ; aucune relance inventée', async () => {
    servir()
    monterAchats()
    expect(await screen.findByRole('heading', { name: 'Réclamations · 1 ouverte' })).toBeTruthy()
    expect(carte().getByText(R.fournisseur)).toBeTruthy()
    expect(carte().getByText('2 panneaux Jinko Tiger Neo 710 Wc, à part chez nous, 1 photo')).toBeTruthy()
    expect(carte().getByText('On attend un remplacement depuis 20 jours')).toBeTruthy()
    expect(carte().getByText(`N° ${R.numeros_serie[0]}`)).toBeTruthy()
    expect(carte().queryByText(/Relancée/)).toBeNull()
  })

  it('« Relancer » : WhatsApp du fournisseur avec un message prêt, rien n’est dit envoyé ni écrit', async () => {
    servir()
    window.open = vi.fn()
    monterAchats()
    await userEvent.click(await screen.findByRole('button', { name: 'Relancer' }))
    const lien = window.open.mock.calls[0][0]
    expect(lien.startsWith('https://wa.me/212522000000?text=')).toBe(true)
    expect(decodeURIComponent(lien)).toContain('Commande CF-0031 : 2 panneaux')
    expect(carte().getByRole('status').textContent).toBe('WhatsApp est ouvert avec le message prêt.')
    expect(etat.envoyer).not.toHaveBeenCalled()
  })

  it('sans numéro de téléphone : « Voir la commande »', async () => {
    servir([R], '')
    monterAchats()
    const lien = await screen.findByRole('link', { name: 'Voir la commande' })
    expect(lien.getAttribute('href')).toBe('/stock/bons-commande-fournisseur?ref=CF-0031')
    expect(carte().queryByRole('button', { name: 'Relancer' })).toBeNull()
  })

  it('« Réglée » : demandé, puis clos par la route du serveur, et la liste se relit', async () => {
    servir()
    monterAchats()
    await userEvent.click(await screen.findByRole('button', { name: 'Réglée' }))
    expect(etat.envoyer).not.toHaveBeenCalled()
    lectures.reclamations.mockResolvedValue([])
    await userEvent.click(carte().getByRole('button', { name: 'Oui, réglée' }))
    expect(etat.envoyer.mock.calls[0][0]).toMatchObject({ url: `/stock/abimes-reception/${R.id}/regler/`, corps: { clore: true }, gardable: false })
    expect(etat.envoyer.mock.calls[0][0].cle).toBeTruthy()
    expect(await screen.findByText('Aucune réclamation ouverte')).toBeTruthy()
  })

  it('plusieurs : la première, puis « Voir 1 autre » ; les retours à valider restent dits', async () => {
    servir([R, { ...R, id: 15, fournisseur: 'Pompes du Sud', attente: 'a_decider' }])
    stockApi.getRetoursFournisseur.mockImplementation(() => page([{ id: 1, statut: 'brouillon' }]))
    monterAchats()
    expect(await screen.findByRole('heading', { name: 'Réclamations · 2 ouvertes' })).toBeTruthy()
    expect(carte().getByRole('link', { name: 'Voir' }).getAttribute('href')).toBe('/stock/retours-fournisseur')
    expect(carte().getByText(/1 retour à valider/)).toBeTruthy()
    await userEvent.click(carte().getByRole('button', { name: 'Voir 1 autre' }))
    expect(carte().getByText('Remplacement ou avoir à décider, depuis 20 jours')).toBeTruthy()
  })

  it('aucune : la phrase', async () => {
    monterAchats()
    expect(await screen.findByText('Aucune réclamation ouverte')).toBeTruthy()
  })

  it('panne : dite dans la carte avec « Réessayer », jamais « aucune »', async () => {
    lectures.reclamations.mockRejectedValue(PANNE)
    monterAchats()
    const c = within(await screen.findByRole('region', { name: 'Réclamations' }))
    expect(await c.findByRole('alert')).toBeTruthy()
    expect(screen.queryByText('Aucune réclamation ouverte')).toBeNull()
    const avant = lectures.reclamations.mock.calls.length
    await userEvent.click(c.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(lectures.reclamations.mock.calls.length).toBeGreaterThan(avant))
  })
})

describe('Réception au téléphone', () => {
  it('application fermée au milieu : la saisie reprise dit où l’on en était', () => {
    etat.reception = {
      commande: '31', bc: { reference: 'CF-0031', fournisseur_nom: 'Atlas Solaire' }, changer: () => {}, setSaisie: () => {}, signalerRefus: () => {},
      lignes: [{ id: 1, produit: 5, produit_nom: 'Rail', quantite: 2, quantite_recue: 0, article: { nom: 'Rail' } }], saisie: {}, photosBon: [], perimes: [], autres: [],
      photosOubliees: [], lecture: {}, essai: 0, validable: false, rienAValider: true, recu: [], droit: true,
      repriseA: Date.parse('2026-12-28T08:54:00Z'),
    }
    render(<MemoryRouter><RecevoirTelephone /></MemoryRouter>)
    expect(screen.getByText(`Vous en étiez là, à ${heure('2026-12-28T08:54:00Z')}`)).toBeTruthy()
  })
})

describe('Démarrage', () => {
  it('lecture en panne : la phrase et « Réessayer », jamais « 0 comptés »', async () => {
    lectures.demarrage.mockRejectedValue(PANNE)
    lectures.lieux.mockRejectedValue(PANNE)
    monterDemarrage('/stock/demarrage?etape=lieux')
    const bloc = await screen.findByTestId('dm-panne')
    expect(within(bloc).getByRole('button', { name: 'Réessayer' })).toBeTruthy()
    expect(screen.queryByText(/0 compté/)).toBeNull()
  })

  it('lieu pas encore compté : la phrase, jamais un zéro', async () => {
    lectures.demarrage.mockResolvedValue({ ...GUIDE, imports: [], comptage: [{ id: 1, nom: 'Dépôt principal', etat: 'a_faire', comptes: 0, total: 64 }] })
    monterDemarrage('/stock/demarrage?etape=comptage')
    expect(await screen.findByText('pas encore compté')).toBeTruthy()
    expect(screen.queryByText(/0 comptés sur/)).toBeNull()
    // « C'est fait » serait refusé : le geste mis en avant est l'inventaire.
    expect(screen.getByRole('link', { name: "Ouvrir l'inventaire" }).className).toContain('st-bouton--or')
    expect(document.querySelectorAll('.st-bouton--or')).toHaveLength(1)
  })

  it('étape commencée par un collègue : son nom et son heure', async () => {
    monterDemarrage()
    expect(await screen.findByText(new RegExp(`Commencé par Reda, .+ à ${heure(GUIDE.etapes[0].commence.le)}`))).toBeTruthy()
  })

  it('sans fichier : déposer, modèle, ou ajouter à la main', async () => {
    monterDemarrage()
    expect(screen.getByRole('link', { name: 'Télécharger un modèle' }).getAttribute('download')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'ajouter à la main' }).getAttribute('href')).toBe('/stock')
    expect(config.routes.map((r) => r.path)).toContain('/stock')
    fireEvent.drop(screen.getByText('Déposez votre tableur ici'), { dataTransfer: { files: [fichier('nom;quantité\nRail;2\n')] } })
    await waitFor(() => expect(importApi.dryRun).toHaveBeenCalled())
  })

  it('fichier illisible : la phrase dit quoi faire', async () => {
    importApi.dryRun.mockRejectedValue({ response: { status: 400, data: {} } })
    monterDemarrage()
    choisir('x')
    expect(await screen.findByText("Ce fichier ne se lit pas. Essayez de l'enregistrer en .xlsx ou .csv.")).toBeTruthy()
  })

  it('l’aperçu demande de ne pas ajouter le message global à la phrase', async () => {
    monterDemarrage()
    choisir('nom;quantité\nRail;2\n')
    await waitFor(() => expect(importApi.dryRun).toHaveBeenCalled())
    expect(importApi.dryRun.mock.calls[0][2]).toMatchObject({ muet: true })
    const reel = (await vi.importActual('../../../api/importApi')).default
    const post = vi.spyOn((await vi.importActual('../../../api/axios')).default, 'post').mockResolvedValue({})
    await reel.dryRun(fichier('a'), 'products', { muet: true })
    expect(post.mock.calls[0][2]).toEqual({ suppressErrorToast: true })
    post.mockRestore()
  })

  it('quantités à zéro et articles déjà au catalogue : dits avant d’écrire', async () => {
    importApi.dryRun.mockResolvedValue({ data: { ...APERCU, conflits: [{ ligne: 1, action: 'ignoree', raison: 'doublon : référence' }] } })
    monterDemarrage()
    choisir('nom;référence;quantité\nCâble;CAB;3\nRail;R;0\nVis;V;0\n')
    expect(await screen.findByText('1 article existe déjà : il ne sera pas touché.')).toBeTruthy()
    expect(screen.getByText('2 articles sur 3 ont une quantité de 0. Est-ce voulu ?')).toBeTruthy()
  })

  it('import annulé : ce qui a été retiré, tel que le serveur le dit', async () => {
    const annuler = guideStock.autres_routes.annuler.exemple
    lectures.demarrage.mockResolvedValue({ ...GUIDE, imports: [{ ...annuler.import, annule: null, annulable: true }] })
    etat.envoyer = vi.fn(() => Promise.resolve({ etat: 'envoye', donnees: annuler }))
    monterDemarrage()
    await userEvent.click(await screen.findByRole('button', { name: 'Annuler cet import' }))
    await userEvent.click(screen.getByRole('button', { name: "Confirmer l'annulation" }))
    expect(await screen.findByText('61 articles retirés, quantités remises à zéro par un mouvement inverse.')).toBeTruthy()
  })

  it('les quatre étapes faites : « Le stock est en route »', async () => {
    lectures.demarrage.mockResolvedValue({ ...GUIDE, imports: [], etapes: GUIDE.etapes.map((e) => ({ ...e, etat: 'fait' })) })
    lectures.aujourdhui.mockResolvedValue({ ...SERVI, comptage_initial: { comptes: 64, total: 64, fini: true } })
    monterDemarrage()
    expect(await screen.findByText('Le stock est en route. 64 articles comptés.')).toBeTruthy()
  })
})
