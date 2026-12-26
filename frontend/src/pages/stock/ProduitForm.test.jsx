import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { documentContrat } from '../../test/fixtures/contractSamples'

/* ============================================================================
   ASTK230 (C-ASTK-045, CAT-8) — la fiche produit rend saisissables les champs
   maîtres lus par les consommateurs (rôle de devis, unité, code-barres, code
   SH, pays d'origine, avertissement de vente, paliers, suivi série, politique
   d'achat, classe de danger, cible de réappro, location, abonnement). Contrat
   partagé : produit_champs_maitres.json — LU dans le fichier (PACT10). Les
   listes de choix viennent de la réponse OPTIONS (jamais retapées) ; seuls les
   champs modifiés partent au PATCH (enregistrer sans toucher = rien d'écrasé).
   ========================================================================== */

const contrat = documentContrat('stock', 'produit_champs_maitres')
const enChoix = (paires) => paires.map(([value, display_name]) => ({ value, display_name }))
const OPTIONS_PRODUIT = {
  actions: {
    PUT: {
      role_devis: { choices: contrat.choices.role_devis.valeurs.map((v) => ({ value: v, display_name: v })) },
      classe_danger: { choices: enChoix(contrat.choices.classe_danger.valeurs) },
      periodicite_defaut: { choices: enChoix(contrat.choices.periodicite_defaut.valeurs) },
      politique_facturation_achat: { choices: enChoix(contrat.choices.politique_facturation_achat.valeurs) },
    },
  },
}

const reseau = vi.hoisted(() => ({
  options: vi.fn(),
  get: vi.fn(() => Promise.resolve({ data: [] })),
  post: vi.fn(),
}))
vi.mock('../../api/axios', () => ({ default: reseau }))
vi.mock('../../api/stockApi', async () => ({
  default: (await import('../../test/fixtures/produitFormHarness.jsx')).stockApiSimule(),
}))
vi.mock('../../ui', async (importActual) => {
  const harnais = await import('../../test/fixtures/produitFormHarness.jsx')
  return harnais.uiAvecSelectNatif(await importActual())
})

import ProduitForm from './ProduitForm.jsx'
import stockApi from '../../api/stockApi'
import { toast } from '../../ui'
import { wrapperProduitForm, espionsStock } from '../../test/fixtures/produitFormHarness.jsx'

const BATTERIE = {
  ...contrat.exemple,
  ...contrat.exemple_nouveau_astk214,
  sku: 'BAT-5', marque: '', description: '', garantie: '',
  prix_vente: '7200', prix_achat: '0', tva: 20, quantite_stock: 3, seuil_alerte: 0,
  categorie: null, fournisseur: null,
}
const CLES_MAITRES = [
  ...Object.keys(contrat.exemple_corps_patch), 'paliers_prix_vente',
  ...contrat.cles_nouvelles_astk214,
]

async function ouvrir(produit = BATTERIE) {
  render(<ProduitForm produit={produit} onClose={() => {}} onSaved={() => {}} />,
    { wrapper: wrapperProduitForm })
  await screen.findByText('Données maîtres')
  await waitFor(() => expect(reseau.options).toHaveBeenCalledWith('/stock/produits/'))
}

const enregistrer = () => fireEvent.click(screen.getByRole('button', { name: 'Mettre à jour' }))
const dernierPatch = () => espionsStock.updateProduitApi.mock.calls.at(-1)[1]

beforeEach(() => {
  vi.clearAllMocks()
  reseau.options.mockResolvedValue({ data: OPTIONS_PRODUIT })
  espionsStock.getFichesTechniques.mockResolvedValue({ data: [] })
  espionsStock.updateProduitApi.mockImplementation((id, data) => Promise.resolve({ data: { id, ...data } }))
})

describe('ASTK230 — champs maîtres saisissables', () => {
  it('saisir rôle de devis et unité', async () => {
    await ouvrir()
    // Les choix du rôle viennent de la réponse OPTIONS du serveur.
    // CCAT5 — libellés français (roleLabel), la valeur envoyée reste le code.
    expect(await screen.findByRole('option', { name: 'Panneaux' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Rôle de devis'), { target: { value: 'panneau' } })
    fireEvent.change(screen.getByLabelText('Unité de stock'), { target: { value: 'm' } })
    enregistrer()
    await waitFor(() => expect(espionsStock.updateProduitApi).toHaveBeenCalled())
    expect(dernierPatch()).toMatchObject({ role_devis: 'panneau', unite_stock: 'm' })
  })

  it('cocher récurrent et choisir la périodicité', async () => {
    await ouvrir({ ...BATTERIE, est_recurrent: false, periodicite_defaut: null })
    fireEvent.click(screen.getByRole('switch', { name: 'Produit récurrent (abonnement)' }))
    fireEvent.change(screen.getByLabelText('Périodicité par défaut'), { target: { value: 'mensuel' } })
    fireEvent.change(screen.getByLabelText('Classe de danger'), { target: { value: 'INFLAMMABLE' } })
    fireEvent.change(screen.getByLabelText('Tarif location / jour'), { target: { value: '150.00' } })
    enregistrer()
    await waitFor(() => expect(espionsStock.updateProduitApi).toHaveBeenCalled())
    expect(dernierPatch()).toMatchObject({
      est_recurrent: true, periodicite_defaut: 'mensuel',
      classe_danger: 'INFLAMMABLE', tarif_location_jour: '150.00',
    })
  })

  it('D-ACAL-152 — fiche servie sans prix de vente (Technicien) : enregistrer passe, aucun « Prix de vente requis »', async () => {
    const { prix_vente: _pv, paliers_prix_vente: _pal, ...sansPrix } = BATTERIE
    await ouvrir({ ...sansPrix, seuil_alerte: 0 })
    // D-ACAL-165 — aucun champ de prix de vente modifiable.
    for (const libelle of ['Prix de vente HT', 'Tarif location / jour', 'Tarif location / mois']) {
      expect(screen.getByLabelText(libelle, { exact: false })).toBeDisabled()
    }
    expect(screen.getByRole('button', { name: /Ajouter un palier/ })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Code SH'), { target: { value: '8507.80' } })
    enregistrer()
    await waitFor(() => expect(espionsStock.updateProduitApi).toHaveBeenCalled())
    expect(screen.queryByText('Prix de vente requis (> 0)')).toBeNull()
    expect(dernierPatch()).toMatchObject({ code_sh: '8507.80' })
  })

  it("enregistrer sans toucher n'envoie aucun champ modifié", async () => {
    await ouvrir()
    // Les valeurs serveur sont relues dans les champs.
    expect(screen.getByLabelText('Code-barres')).toHaveValue(contrat.exemple.code_barres)
    expect(screen.getByLabelText('Code SH')).toHaveValue(contrat.exemple.code_sh)
    expect(screen.getByLabelText('Rôle de devis')).toHaveValue(contrat.exemple.role_devis)
    enregistrer()
    await waitFor(() => expect(espionsStock.updateProduitApi).toHaveBeenCalled())
    const patch = dernierPatch()
    for (const cle of CLES_MAITRES) expect(patch).not.toHaveProperty(cle)
  })

  it('un palier modifié part au format serveur', async () => {
    await ouvrir()
    fireEvent.change(screen.getByLabelText('Palier 2 — prix TTC'), { target: { value: '6800.00' } })
    enregistrer()
    await waitFor(() => expect(espionsStock.updateProduitApi).toHaveBeenCalled())
    expect(dernierPatch().paliers_prix_vente).toEqual([
      { seuil_min: 1, seuil_max: 9, prix_vente_ttc: '7200.00' },
      { seuil_min: 10, seuil_max: null, prix_vente_ttc: '6800.00' },
    ])
  })

  it('un 400 serveur (choix invalide) s\'affiche sous le champ', async () => {
    espionsStock.updateProduitApi.mockRejectedValueOnce({
      response: { status: 400, data: { error: 'x', tarif_location_jour: ['Le tarif de location ne peut pas être négatif.'] } },
    })
    await ouvrir()
    fireEvent.change(screen.getByLabelText('Tarif location / jour'), { target: { value: '-1' } })
    enregistrer()
    expect(await screen.findByText('Le tarif de location ne peut pas être négatif.')).toBeInTheDocument()
  })
})

describe('AERR76 — verrou de version à l’enregistrement', () => {
  it('édition : payload avec lock_version ; 409 ⇒ fiche ouverte', async () => {
    espionsStock.updateProduitApi.mockRejectedValueOnce({
      response: { status: 409, data: { detail: 'Modifié entre-temps.', code: 'conflit_version', lock_version: 4 } },
    })
    const onClose = vi.fn()
    render(<ProduitForm produit={{ ...BATTERIE, lock_version: 3 }} onClose={onClose} onSaved={() => {}} />,
      { wrapper: wrapperProduitForm })
    await screen.findByText('Données maîtres')
    await waitFor(() => expect(reseau.options).toHaveBeenCalledWith('/stock/produits/'))
    fireEvent.change(screen.getByLabelText('Code-barres'), { target: { value: 'CB-NOUVEAU' } })
    enregistrer()
    await waitFor(() => expect(espionsStock.updateProduitApi).toHaveBeenCalled())
    expect(dernierPatch()).toMatchObject({ lock_version: 3 })
    expect(await screen.findByText('Modifié entre-temps.')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Code-barres')).toHaveValue('CB-NOUVEAU')
  })
})

describe('B14 — « Régler le seuil » quand la réponse se perd', () => {
  it('message en français, fiche relue, et le second appui reconnaît sa propre valeur', async () => {
    espionsStock.updateProduitApi.mockRejectedValueOnce(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
      .mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Modifié par quelqu’un d’autre.', code: 'conflit_version' } } })
    const fiche = { ...BATTERIE, lock_version: 3 }
    stockApi.getProduit = vi.fn(() => Promise.resolve({ data: { ...fiche, seuil_alerte: 4, lock_version: 4 } }))
    const onClose = vi.fn()
    const onSaved = vi.fn()
    render(<ProduitForm produit={fiche} champInitial="seuil_alerte" onClose={onClose} onSaved={onSaved} />,
      { wrapper: wrapperProduitForm })
    await screen.findByText('Données maîtres')
    await waitFor(() => expect(reseau.options).toHaveBeenCalledWith('/stock/produits/'))
    fireEvent.change(screen.getByLabelText(/Seuil d.alerte/), { target: { value: '4' } })
    enregistrer()
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('Network Error')).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    enregistrer()
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(stockApi.getProduit).toHaveBeenCalledWith(fiche.id)
    expect(screen.queryByText(/quelqu’un d’autre/)).toBeNull()
  })
})

describe('CCAT5 — rôle de devis : libellés français et aide batterie C&I', () => {
  it('les options sont en français, le « Rôle effectif » aussi', async () => {
    await ouvrir({ ...BATTERIE, role_devis_effectif: 'onduleur_hybride', role_devis_source: 'déclaré' })
    expect(await screen.findByRole('option', { name: 'Onduleur Hybride' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'onduleur_hybride' })).toBeNull()
    expect(screen.getByText(/Rôle effectif : Onduleur Hybride \(déclaré\)/)).toBeInTheDocument()
  })

  it("onduleur hybride et batterie : l'aide « avec batterie » des devis C&I s'affiche", async () => {
    await ouvrir({ ...BATTERIE, role_devis: 'batterie' })
    expect(screen.getByText(/option « avec batterie » des devis commerce et industrie/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Rôle de devis'), { target: { value: 'onduleur_hybride' } })
    expect(screen.getByText(/option « avec batterie » des devis commerce et industrie/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Rôle de devis'), { target: { value: 'panneau' } })
    expect(screen.queryByText(/option « avec batterie » des devis commerce et industrie/)).toBeNull()
  })
})

describe('AERR132 — fiche à stock négatif', () => {
  it('édition d’un produit à stock -3 : changer le prix ⇒ updateProduit appelé', async () => {
    const onClose = vi.fn()
    render(
      <ProduitForm produit={{ ...BATTERIE, nom: 'Câble 6 mm²', quantite_stock: -3, prix_vente: '12' }}
                   onClose={onClose} onSaved={() => {}} />,
      { wrapper: wrapperProduitForm })
    await screen.findByText('Données maîtres')
    fireEvent.change(screen.getByLabelText(/Prix de vente HT/), { target: { value: '13' } })
    enregistrer()
    await waitFor(() => expect(espionsStock.updateProduitApi).toHaveBeenCalled())
    expect(dernierPatch()).toMatchObject({ prix_vente: '13' })
    expect(dernierPatch()).not.toHaveProperty('quantite_stock')
    expect(screen.queryByText('Saisissez un nombre entier.')).toBeNull()
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })
})

describe('AERR142 — retrait d’un prix fournisseur', () => {
  it('Annuler ⇒ aucun appel ; confirmé ⇒ un appel ; rejet dit', async () => {
    const lignes = [
      { id: 71, fournisseur: 5, fournisseur_nom: 'Solarys', prix_achat: '1250.00' },
      { id: 72, fournisseur: 6, fournisseur_nom: 'Atlas Energie', prix_achat: '1400.00' },
    ]
    const lire = vi.spyOn(stockApi, 'getProduitPrixFournisseurs').mockResolvedValue({ data: lignes })
    const retirer = vi.spyOn(stockApi, 'deletePrixFournisseur').mockResolvedValue({ data: {} })
    await ouvrir()
    const supprimerLigne = async (nom) => fireEvent.click(within((await screen.findByText(nom)).closest('tr'))
      .getByRole('button', { name: 'Supprimer' }))
    await supprimerLigne('Solarys')
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(retirer).not.toHaveBeenCalled()
    const lecturesAvant = lire.mock.calls.length
    await new Promise((r) => setTimeout(r, 450))  // verrou anti-double-clic (CAD177)
    await supprimerLigne('Solarys')
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(retirer).toHaveBeenCalledWith(71))
    await waitFor(() => expect(lire.mock.calls.length).toBe(lecturesAvant + 1))
    await new Promise((r) => setTimeout(r, 450))
    retirer.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Prix lié à un bon de commande.' } } })
    await supprimerLigne('Atlas Energie')
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }))
    expect(await screen.findByText('Prix lié à un bon de commande.')).toBeInTheDocument()
    expect(retirer).toHaveBeenCalledTimes(2)
    lire.mockRestore()
    retirer.mockRestore()
  })
})

describe('ADRG142 — prix fournisseurs selon le droit', () => {
  const enveloppe = (permissions) => ({ children }) => (
    <Provider store={configureStore({
      reducer: {
        auth: (s = { role: 'admin', role_nom: 'Responsable', permissions }) => s,
        stock: (s = { categories: [], fournisseurs: [], produits: [] }) => s,
      },
    })}>
      <MemoryRouter><ThemeProvider>{children}</ThemeProvider></MemoryRouter>
    </Provider>
  )
  const ouvrirAvec = async (permissions) => {
    const lire = vi.spyOn(stockApi, 'getProduitPrixFournisseurs').mockResolvedValue({ data: [] })
    render(<ProduitForm produit={BATTERIE} onClose={() => {}} onSaved={() => {}} />,
      { wrapper: enveloppe(permissions) })
    await screen.findByText('Données maîtres')
    return lire
  }
  it('sans prix_achat_voir : aucun appel prix-fournisseurs', async () => {
    const lire = await ouvrirAvec(['stock_voir', 'stock_modifier'])
    expect(lire).not.toHaveBeenCalled()
    lire.mockRestore()
  })
  it('avec prix_achat_voir : la section charge les lignes', async () => {
    const lire = await ouvrirAvec(['stock_voir', 'stock_modifier', 'prix_achat_voir'])
    await waitFor(() => expect(lire).toHaveBeenCalled())
    lire.mockRestore()
  })
})

describe('B22 — sans le droit des prix d’achat', () => {
  it('ni champ ni envoi du prix d’achat, une phrase simple, et la TVA servie s’affiche', async () => {
    const produit = { ...BATTERIE, tva: '20.00' }
    delete produit.prix_achat
    render(<ProduitForm produit={produit} onClose={() => {}} onSaved={() => {}} />, {
      wrapper: ({ children }) => (
        <Provider store={configureStore({ reducer: {
          auth: (s = { role: 'responsable', permissions: ['stock_voir', 'stock_modifier'] }) => s,
          stock: (s = { categories: [], fournisseurs: [], produits: [] }) => s,
        } })}>
          <MemoryRouter><ThemeProvider>{children}</ThemeProvider></MemoryRouter>
        </Provider>
      ),
    })
    await screen.findByText('Données maîtres')
    expect(screen.queryByLabelText(/Prix d'achat HT/)).toBeNull()
    expect(screen.getByText('Le prix de vente se change avec le droit des prix du catalogue')).toBeTruthy()
    expect(document.getElementById('pf-tva').value).toBe('20')
    enregistrer()
    await waitFor(() => expect(espionsStock.updateProduitApi).toHaveBeenCalled())
    expect(dernierPatch()).not.toHaveProperty('prix_achat')
    expect(dernierPatch().tva).toBe(20)
  })
})

describe('AERR177 — toast de mise à jour', () => {
  it('l’enregistrement d’une modification dit Produit mis à jour', async () => {
    const succes = vi.spyOn(toast, 'success')
    await ouvrir()
    fireEvent.change(screen.getByLabelText(/Prix de vente HT/), { target: { value: '7300' } })
    enregistrer()
    await waitFor(() => expect(succes).toHaveBeenCalledWith('Produit mis à jour.'))
    succes.mockRestore()
  })
})

describe('AERR187 — « Annuler » de la fiche produit modifiée demande avant de perdre la saisie', () => {
  const rendre = (onClose) => render(
    <ConfirmProvider>
      <ProduitForm produit={BATTERIE} onClose={onClose} onSaved={() => {}} />
    </ConfirmProvider>,
    { wrapper: wrapperProduitForm },
  )
  const annuler = () => screen.getByRole('button', { name: 'Annuler' })

  it('Annuler demande avant de perdre la saisie : Rester garde la valeur', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    rendre(onClose)
    await screen.findByText('Données maîtres')
    fireEvent.change(screen.getByLabelText(/Prix de vente HT/), { target: { value: '7300' } })
    await user.click(annuler())
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Rester' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByLabelText(/Prix de vente HT/)).toHaveValue(7300)
  })

  it('Quitter ferme une seule fois ; sans saisie Annuler ferme sans demande', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    const { unmount } = rendre(onClose)
    await screen.findByText('Données maîtres')
    fireEvent.click(annuler())
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    unmount()
    onClose.mockClear()
    rendre(onClose)
    await screen.findByText('Données maîtres')
    fireEvent.change(screen.getByLabelText(/Prix de vente HT/), { target: { value: '7300' } })
    await user.click(annuler())
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Quitter' }))
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })
})
