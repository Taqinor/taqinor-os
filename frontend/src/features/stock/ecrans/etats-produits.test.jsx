/* ASTK331 — les états « à dessiner plus tard » de Produits, la fiche et « Est-ce qu'on l'a ? ».
   Les autres états sont déjà épinglés ailleurs : liste en panne, droit manquant, négatif (Produits.test.jsx) ;
   fiche en panne, 404, sans prix (FicheArticle.test.jsx) ; recherche, envoi gardé (Chercher.test.jsx). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../commun/api', async (original) => ({
  ...(await original()),
  lectures: { produits: vi.fn(), compteurs: vi.fn(), promis: vi.fn(), lieux: vi.fn(), aujourdhui: vi.fn() },
}))
vi.mock('../../../api/stockApi', () => ({ default: { getCategories: vi.fn(), etiquettesProduits: vi.fn() } }))
vi.mock('../../../pages/stock/ProduitForm', () => ({ default: () => <p>formulaire article</p> }))
import stockApi from '../../../api/stockApi'
import { lectures } from '../commun/api'
import { ContexteStock } from '../coque/contexteCoque'
import config from '../module.config.jsx'
import echantillon from '../../../../../backend/django_core/apps/stock/contract_samples/promis_et_compteurs.json'
import jourEchantillon from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import lieuxStock from '../../../../../backend/django_core/apps/stock/contract_samples/lieux_stock.json'
import Produits from './Produits'
import Resultats from './chercher/Resultats'
import CombienTelephone from './chercher/Combien'
import CombienFiche from './fichearticle/Combien'
import Numeros from './fichearticle/Numeros'

const JOUR = jourEchantillon.exemple
const CAMIONNETTE = lieuxStock.exemple.lieux.find((l) => l.est_camionnette)
const ARTICLE = {
  ...echantillon.liste.cles_neuves,
  id: echantillon.exemple.produit_id, nom: 'Onduleur réseau Huawei 6 kW', sku: 'OND-HW-6K', unite: 'u', unite_stock: 'u',
  quantite_stock: 5, quantite_reservee: 4, quantite_disponible: 1, seuil_alerte: 3, quantite_suggeree: 5,
  bcf_sources_en_commande: [], fournisseur: { id: 2, nom: 'Atlas Solaire' }, delai_appro_jours: null,
  stock_par_emplacement: [
    { emplacement_id: 1, is_principal: true, emplacement_nom: 'Dépôt principal', quantite: 3 },
    { emplacement_id: CAMIONNETTE.id, is_principal: false, emplacement_nom: CAMIONNETTE.nom, quantite: 2 },
  ],
}
const sans = (droits) => ({ ...JOUR, droits: { ...JOUR.droits, ...droits } })
const monter = (noeud, { role = 'admin', permissions = ['stock_export', 'stock_creer'] } = {}) => {
  const sousTitre = document.body.appendChild(document.createElement('div'))
  return render(
    <Provider store={configureStore({ reducer: { auth: () => ({ role, permissions, role_nom: 'Directeur' }) } })}>
      <MemoryRouter><ContexteStock.Provider value={{ config, placeSousTitre: sousTitre }}>{noeud}</ContexteStock.Provider></MemoryRouter>
    </Provider>)
}
const sansCommande = { role: 'normal', permissions: ['stock_voir'] }

beforeEach(() => {
  lectures.produits.mockReset().mockResolvedValue({ count: 1, next: null, results: [ARTICLE] })
  lectures.compteurs.mockReset().mockResolvedValue(echantillon.compteurs.reponse_200)
  lectures.promis.mockReset().mockResolvedValue(echantillon.exemple)
  lectures.lieux.mockReset().mockResolvedValue(lieuxStock.exemple.lieux)
  lectures.aujourdhui.mockReset().mockResolvedValue(JOUR)
  stockApi.getCategories.mockResolvedValue({ data: [] })
})
afterEach(() => { cleanup(); document.body.innerHTML = '' })

describe('Produits', () => {
  it('un lieu choisi : la colonne le nomme, montre ce qu’il contient et le total dessous', async () => {
    monter(<Produits />)
    fireEvent.click(await screen.findByRole('button', { name: /Tous les lieux/ }))
    fireEvent.click(screen.getByText(CAMIONNETTE.nom))
    expect(await screen.findByRole('columnheader', { name: 'Dans la camionnette Hamza' })).toBeTruthy()
    const ligne = await screen.findByRole('row', { name: /Huawei/ })
    expect(ligne.querySelector('.pr-col--stock').textContent).toBe('2total 5')
  })

  it('avant la fin du premier comptage, le dit ; fini, ne dit rien', async () => {
    lectures.aujourdhui.mockResolvedValue({ ...JOUR, comptage_initial: { comptes: 12, total: 64, fini: false } })
    const { unmount } = monter(<Produits />)
    expect(await screen.findByText(/12 articles comptés sur 64/)).toBeTruthy()
    unmount()
    lectures.aujourdhui.mockResolvedValue(JOUR)
    monter(<Produits />)
    await screen.findByText('Villa Idrissi')
    expect(screen.queryByText(/comptés sur/)).toBeNull()
  })

  it('lecture du jour en panne : ni « 0 comptés » ni bouton inventé', async () => {
    lectures.aujourdhui.mockRejectedValue({ response: { status: 500, data: {} } })
    monter(<Produits />, sansCommande)
    await screen.findByText('Villa Idrissi')
    expect(screen.queryByText(/comptés sur/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Demander au bureau' })).toBeNull()
  })

  it('sans le droit de commander : « Demander au bureau » ouvre le formulaire, sans compteur de commande', async () => {
    lectures.aujourdhui.mockResolvedValue(sans({ commander: false, demander_au_bureau: true }))
    monter(<Produits />, sansCommande)
    await screen.findByText('Villa Idrissi')
    const panneau = within(screen.getByRole('complementary'))
    fireEvent.click(await panneau.findByRole('button', { name: 'Demander au bureau' }))
    expect(panneau.getByRole('form', { name: 'Demander au bureau' })).toBeTruthy()
    expect(panneau.queryByRole('link', { name: /^Commander/ })).toBeNull()
  })

  it('sans le droit de demander : rien', async () => {
    lectures.aujourdhui.mockResolvedValue(sans({ demander_au_bureau: false }))
    monter(<Produits />, sansCommande)
    await screen.findByText('Villa Idrissi')
    expect(screen.queryByRole('button', { name: 'Demander au bureau' })).toBeNull()
  })
})

describe('Fiche', () => {
  it('délai jamais réglé : « délai non renseigné » ; clé non servie : rien', () => {
    const { container, unmount } = monter(<CombienFiche produit={ARTICLE} />)
    expect(container.textContent).toContain('Atlas Solaire, délai non renseigné')
    unmount()
    const { delai_appro_jours: _, ...nonServi } = ARTICLE
    expect(monter(<CombienFiche produit={nonServi} />).container.textContent).not.toContain('délai non renseigné')
  })

  it('sans le droit de commander : « Demander au bureau »', async () => {
    lectures.aujourdhui.mockResolvedValue(sans({ demander_au_bureau: true }))
    monter(<CombienFiche produit={ARTICLE} peutCommander={false} />)
    expect(await screen.findByRole('button', { name: 'Demander au bureau' })).toBeTruthy()
  })

  const serie = (n) => ({ id: n, numero_serie: `HW-${n}`, statut: 'reserve' })
  it('moins de numéros que d’articles : dit combien sont à relever', () => {
    monter(<Numeros produit={{ ...ARTICLE, suivi_serie: true }} lecture={{ donnees: [1, 2, 3, 4].map(serie) }} />)
    expect(screen.getByText('5 en stock, 4 numéros connus : 1 à relever.')).toBeTruthy()
  })

  it('article sans suivi par numéro : le bloc disparaît', () => {
    const { container } = monter(<Numeros produit={{ ...ARTICLE, suivi_serie: false }} lecture={{ donnees: [] }} />)
    expect(container.textContent).toBe('')
  })
})

describe('Au téléphone', () => {
  it('rien de libre : « Tout est promis » à la place du nombre', () => {
    const { container } = monter(<CombienTelephone p={{ ...ARTICLE, quantite_reservee: 5, quantite_disponible: 0 }} />)
    expect(container.querySelector('.ch-nombre').textContent).toBe('Tout est promis')
    expect(screen.queryByText('disponible')).toBeNull()
    expect(screen.queryByText('Tout est promis.')).toBeNull()
  })

  it('rien trouvé : « Créer cet article » avec le droit, jamais sans', async () => {
    lectures.produits.mockResolvedValue({ count: 0, results: [] })
    const { unmount } = monter(<Resultats texte="ondleur" />, sansCommande)
    await screen.findByText('Rien trouvé pour « ondleur »')
    expect(screen.queryByRole('button', { name: 'Créer cet article' })).toBeNull()
    unmount()
    monter(<Resultats texte="ondleur" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Créer cet article' }))
    expect(await screen.findByText('formulaire article')).toBeTruthy()
  })
})
