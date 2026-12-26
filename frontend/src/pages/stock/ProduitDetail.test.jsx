import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'

/* ============================================================================
   ZPUR10 / ZSTK3 — Fiche produit : quantité « en commande » (BCF sources) +
   rapport prévisionnel (disponible + entrées/sorties attendues → solde
   projeté daté). Lecture seule, donnée interne.
   ========================================================================== */

vi.mock('../../api/stockApi', () => ({
  default: {
    produitPrevisionnel: vi.fn(),
    // PV8 — badge de complétude datasheet (onglet « Fiche technique »).
    getFichesTechniques: vi.fn(),
    // WIR221/XSTK10 — mise au rebut.
    rebuterProduit: vi.fn(),
    // STKCAT25 — onglet « Utilisé dans » (devis / leads / chantiers).
    getProduitUtiliseDans: vi.fn(),
    // D-ACAL-169 — désigner / retirer LE panneau par défaut ; (rejeu) l'état servi qui colore la pastille.
    getPanneauParDefaut: vi.fn(),
    definirPanneauParDefaut: vi.fn(),
    retirerPanneauParDefaut: vi.fn(),
  },
}))

import stockApi from '../../api/stockApi'
import { ProduitDetail, RebutModal } from './ProduitDetail.jsx'
// APX21 — la lecture de la courbe vit avec les règles de catalogue.
import { pointsCourbePompe } from '../../features/stock/catalogue'
/* STKCAT25 / PACT10 / PACT13 — la charge utile de l'onglet « Utilisé dans »
   n'est PAS écrite ici : elle est LUE dans l'exemple committé que le backend
   affirme (apps/stock/contract_samples/produit_utilise_dans.json, vérifié par
   apps/stock/test_produit_utilise_dans.py et par scripts/check_api_shapes.py).
   Un mock écrit à la main serait une DEUXIÈME source de vérité — la cause
   racine exacte de l'écran mort du 03/08/2026. */
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

const store = configureStore({
  reducer: { auth: (s = { role: 'Directeur', role_nom: 'Directeur', permissions: [] }) => s },
})
function wrapper({ children }) {
  // VX159 — RelationCounters rend un <Link> : un Router est requis dans le test.
  return <Provider store={store}><MemoryRouter><ThemeProvider>{children}</ThemeProvider></MemoryRouter></Provider>
}

const produit = {
  id: 7,
  nom: 'Panneau 550',
  sku: 'PAN-550',
  quantite_en_commande: 50,
  bcf_sources_en_commande: [
    { bon_commande_id: 12, reference: 'BCF-2026-0012', fournisseur_nom: 'JA Solar', quantite_restante: 50, date_livraison_prevue: '2026-08-01' },
  ],
}

beforeEach(() => {
  vi.clearAllMocks()
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}
  // PV8 — par défaut, aucune fiche technique (les tests qui en ont besoin
  // écrasent ce mock explicitement).
  stockApi.getFichesTechniques.mockResolvedValue({ data: [] })
})

describe('ZPUR10 — onglet « En commande »', () => {
  it('affiche la quantité en commande et ses BCF sources', () => {
    stockApi.produitPrevisionnel.mockResolvedValue({ data: null })
    render(<ProduitDetail produit={produit} onClose={() => {}} />, { wrapper })
    expect(screen.getAllByText('50')[0]).toBeInTheDocument()
    expect(screen.getByText('BCF-2026-0012')).toBeInTheDocument()
    expect(screen.getByText('JA Solar')).toBeInTheDocument()
  })

  it('sans BCF ouvert : message honnête', () => {
    render(<ProduitDetail produit={{ ...produit, quantite_en_commande: 0, bcf_sources_en_commande: [] }} onClose={() => {}} />,
      { wrapper })
    expect(screen.getByText(/Aucun bon de commande ouvert/)).toBeInTheDocument()
  })
})

describe('ZSTK3 — onglet « Prévisionnel »', () => {
  it('affiche le solde projeté et la timeline', async () => {
    stockApi.produitPrevisionnel.mockResolvedValue({
      data: {
        disponible: 10, sorties_attendues: 3, solde_projete: 57,
        timeline: [
          { date: '2026-08-01', type: 'entree', quantite: 50, reference: 'BCF-2026-0012', fournisseur_nom: 'JA Solar', solde_projete: 60 },
          { date: null, type: 'sortie', quantite: -3, reference: null, fournisseur_nom: null, solde_projete: 57 },
        ],
      },
    })
    render(<ProduitDetail produit={produit} onClose={() => {}} />, { wrapper })
    await userEvent.click(screen.getByRole('tab', { name: 'Prévisionnel' }))
    await waitFor(() => expect(stockApi.produitPrevisionnel).toHaveBeenCalledWith(7))
    expect((await screen.findAllByText('57'))[0]).toBeInTheDocument()
    expect(screen.getByText('+50')).toBeInTheDocument()
  })

  it('N5 : un disponible négatif s’écrit 0 et « il en manque N »', async () => {
    stockApi.produitPrevisionnel.mockResolvedValue({ data: { disponible: -20, sorties_attendues: 0, solde_projete: 4, timeline: [] } })
    render(<ProduitDetail produit={produit} onClose={() => {}} />, { wrapper })
    await userEvent.click(screen.getByRole('tab', { name: 'Prévisionnel' }))
    expect(await screen.findByText('il en manque 20')).toBeInTheDocument()
    expect(screen.queryByText('-20')).toBeNull()
  })

  it('en cas d\'échec serveur : message indisponible honnête', async () => {
    stockApi.produitPrevisionnel.mockRejectedValue(new Error('boom'))
    render(<ProduitDetail produit={produit} onClose={() => {}} />, { wrapper })
    await userEvent.click(screen.getByRole('tab', { name: 'Prévisionnel' }))
    expect(await screen.findByText(/indisponible/)).toBeInTheDocument()
  })
})

/* ============================================================================
   APX20 — Onglet « Fiche technique ». `marque`, `garantie` (texte) et
   `description` alimentaient déjà les fiches produits des PDF de devis, mais
   aucun écran ne les MONTRAIT ni ne permettait de les saisir.
   ========================================================================== */

describe('APX20 — onglet « Fiche technique »', () => {
  const ficheProduit = (over = {}) => ({
    ...produit,
    marque: 'JA Solar',
    garantie: '12 ans produit, 25 ans performance',
    description: 'Monocristallin demi-cellule, cadre alu anodisé.',
    ...over,
  })

  it('rend marque, garantie et description — celles qui partent sur le devis', async () => {
    render(<ProduitDetail produit={ficheProduit()} onClose={() => {}} />, { wrapper })
    await userEvent.click(screen.getByRole('tab', { name: 'Fiche technique' }))
    expect(await screen.findByText('JA Solar')).toBeInTheDocument()
    expect(screen.getByText('12 ans produit, 25 ans performance')).toBeInTheDocument()
    expect(screen.getByText(/Monocristallin demi-cellule/)).toBeInTheDocument()
  })

  it('un champ vide dit « Non renseigné » au lieu de disparaître', async () => {
    render(
      <ProduitDetail produit={ficheProduit({ marque: null, garantie: '' })} onClose={() => {}} />,
      { wrapper },
    )
    await userEvent.click(screen.getByRole('tab', { name: 'Fiche technique' }))
    // Marque ET garantie manquantes : deux mentions, pas un silence.
    expect((await screen.findAllByText('Non renseigné')).length).toBe(2)
  })

  it('les caractéristiques de pompage n\'apparaissent que sur une pompe', async () => {
    render(<ProduitDetail produit={ficheProduit()} onClose={() => {}} />, { wrapper })
    await userEvent.click(screen.getByRole('tab', { name: 'Fiche technique' }))
    await screen.findByTestId('pdet-fiche-technique')
    expect(screen.queryByText('Puissance pompe (kW)')).toBeNull()
    expect(screen.queryByText('Tension (V)')).toBeNull()
  })

  it('une pompe affiche sa puissance et sa tension', async () => {
    render(
      <ProduitDetail
        produit={ficheProduit({ nom: 'Pompe OSP 30-15', pompe_kw: '4.00', tension_v: 380 })}
        onClose={() => {}}
      />, { wrapper },
    )
    await userEvent.click(screen.getByRole('tab', { name: 'Fiche technique' }))
    expect(await screen.findByText('Puissance pompe (kW)')).toBeInTheDocument()
    expect(screen.getByText('4.00')).toBeInTheDocument()
    expect(screen.getByText('380')).toBeInTheDocument()
  })

  it('n\'expose jamais le prix d\'achat (loi fondateur)', async () => {
    const { container } = render(
      <ProduitDetail produit={ficheProduit({ prix_achat: '742.50' })} onClose={() => {}} />,
      { wrapper },
    )
    await userEvent.click(screen.getByRole('tab', { name: 'Fiche technique' }))
    await screen.findByTestId('pdet-fiche-technique')
    expect(container.textContent).not.toMatch(/742[.,]50/)
  })
})

/* ============================================================================
   PV8 — Badge « complétude datasheet » sur l'onglet « Fiche technique » :
   complet / partiel / absent, calculé depuis la FicheTechnique (PV5) du
   produit (`stockApi.getFichesTechniques(produitId)`, filtrée serveur).
   ========================================================================== */

describe('PV8 — badge de complétude datasheet', () => {
  it("affiche « Fiche absente » quand le produit n'a pas de fiche technique", async () => {
    stockApi.getFichesTechniques.mockResolvedValue({ data: [] })
    render(<ProduitDetail produit={produit} onClose={() => {}} />, { wrapper })
    await userEvent.click(screen.getByRole('tab', { name: 'Fiche technique' }))
    expect(await screen.findByText('Fiche absente')).toBeInTheDocument()
    expect(stockApi.getFichesTechniques).toHaveBeenCalledWith(7, expect.any(Object))
  })

  it('affiche « Fiche complète » quand tous les champs requis du type sont renseignés', async () => {
    stockApi.getFichesTechniques.mockResolvedValue({
      data: [{
        id: 1, produit: 7, type_fiche: 'module',
        longueur_mm: 2278, largeur_mm: 1134, pmax_wc: '550.00',
        voc_v: '49.50', vmp_v: '41.50', isc_a: '14.00', imp_a: '13.30',
        temp_coeff_pmax_pct_c: '-0.300',
      }],
    })
    render(<ProduitDetail produit={produit} onClose={() => {}} />, { wrapper })
    await userEvent.click(screen.getByRole('tab', { name: 'Fiche technique' }))
    expect(await screen.findByText('Fiche complète')).toBeInTheDocument()
  })

  it('affiche « Fiche partielle » quand des champs requis du type manquent', async () => {
    stockApi.getFichesTechniques.mockResolvedValue({
      data: [{
        id: 1, produit: 7, type_fiche: 'module',
        longueur_mm: 2278, largeur_mm: 1134, pmax_wc: '550.00',
        voc_v: null, vmp_v: '41.50', isc_a: '14.00', imp_a: '13.30',
        temp_coeff_pmax_pct_c: null,
      }],
    })
    render(<ProduitDetail produit={produit} onClose={() => {}} />, { wrapper })
    await userEvent.click(screen.getByRole('tab', { name: 'Fiche technique' }))
    const badge = await screen.findByText('Fiche partielle')
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveAttribute('title', expect.stringContaining('Voc'))
  })
})

/* ============================================================================
   APX21 — La courbe constructeur est enfin TRACÉE. Les 11 pompes OSP 30
   embarquent leur courbe débit→HMT : elle servait uniquement au
   dimensionnement et n'apparaissait qu'en badge TEXTE « courbe constructeur ».
   ========================================================================== */

const COURBE = { debits_m3h: [0, 6, 12, 18], hmt_m: [91, 85, 70, 40] }

describe('APX21 — lecture de la courbe (logique pure)', () => {
  it('appaire débits et hauteurs dans l\'ordre du constructeur', () => {
    expect(pointsCourbePompe(COURBE)).toEqual([
      { debit: 0, hmt: 91 },
      { debit: 6, hmt: 85 },
      { debit: 12, hmt: 70 },
      { debit: 18, hmt: 40 },
    ])
  })

  it('refuse une courbe absente, incomplète ou incohérente', () => {
    expect(pointsCourbePompe(null)).toBeNull()
    expect(pointsCourbePompe({})).toBeNull()
    // Un seul point : rien à tracer.
    expect(pointsCourbePompe({ debits_m3h: [0], hmt_m: [91] })).toBeNull()
    // Longueurs différentes : on ne devine pas un appariement.
    expect(pointsCourbePompe({ debits_m3h: [0, 6], hmt_m: [91] })).toBeNull()
    // Valeurs non numériques : jamais un NaN sur un axe.
    expect(pointsCourbePompe({ debits_m3h: [0, 'x'], hmt_m: [91, 85] })).toBeNull()
  })
})

describe('APX21 — rendu du graphe dans l\'onglet Fiche technique', () => {
  const pompe = (over = {}) => ({
    ...produit,
    nom: 'Pompe OSP 30-15',
    pompe_kw: '4.00',
    tension_v: 380,
    courbe_pompe: COURBE,
    ...over,
  })

  it('une pompe à courbe affiche le graphe, en lecture seule', async () => {
    render(<ProduitDetail produit={pompe()} onClose={() => {}} />, { wrapper })
    await userEvent.click(screen.getByRole('tab', { name: 'Fiche technique' }))
    expect(await screen.findByTestId('pdet-courbe-pompe')).toBeInTheDocument()
    // ChartFrame donne au graphe un nom accessible + un repli tabulaire :
    // la donnée chiffrée reste lisible sans voir les pixels.
    expect(screen.getByRole('img', { name: /Courbe de pompe de Pompe OSP 30-15/ }))
      .toBeInTheDocument()
    // Lecture seule : aucun champ de saisie dans la carte de courbe.
    expect(screen.getByTestId('pdet-courbe-pompe').querySelector('input')).toBeNull()
  })

  it('une pompe SANS courbe ne rend RIEN (jamais de carte vide)', async () => {
    render(
      <ProduitDetail produit={pompe({ courbe_pompe: null })} onClose={() => {}} />,
      { wrapper },
    )
    await userEvent.click(screen.getByRole('tab', { name: 'Fiche technique' }))
    await screen.findByTestId('pdet-fiche-technique')
    expect(screen.queryByTestId('pdet-courbe-pompe')).toBeNull()
    expect(screen.queryByText(/Courbe constructeur/)).toBeNull()
  })

  it('un produit qui n\'est pas une pompe n\'a pas de carte de courbe', async () => {
    render(<ProduitDetail produit={{ ...produit, marque: 'JA Solar' }} onClose={() => {}} />,
      { wrapper })
    await userEvent.click(screen.getByRole('tab', { name: 'Fiche technique' }))
    await screen.findByTestId('pdet-fiche-technique')
    expect(screen.queryByTestId('pdet-courbe-pompe')).toBeNull()
  })
})

/* ============================================================================
   PVFCH (fondateur 20/08/2026) — la fiche STRUCTURÉE est VISIBLE et MODIFIABLE
   depuis le visualiseur. « i am expecting a fiche produit that includes all the
   data separately, that I can change — number of MPPT, range of each MPPT,
   battery voltage… » : ces champs existaient (FicheTechnique) et étaient
   éditables dans ProduitForm, mais cet onglet n'affichait que de la prose.
   ========================================================================== */

describe('PVFCH — fiche technique structurée dans le visualiseur', () => {
  const onduleur = { ...produit, id: 9, nom: 'Onduleur hybride Deye 10kW', sku: 'OND-H-10' }

  const ficheOnduleur = (over = {}) => ({
    id: 3, produit: 9, type_fiche: 'onduleur',
    ond_ac_kw: '10.00', ond_phases: 3, ond_n_mppt: 2,
    ond_mppt_v_min: '200.0', ond_mppt_v_max: '650.0',
    ond_v_max_abs: '800.0', ond_i_max_mppt_a: '26.0',
    ond_rendement_euro_pct: '97.0',
    ond_v_demarrage_v: '160.0', ond_isc_max_mppt_a: '39.0',
    ond_bat_aucune: false, ond_bat_v_min: '40.0', ond_bat_v_max: '60.0',
    ...over,
  })

  const ouvrirOnglet = async (props = {}) => {
    render(<ProduitDetail produit={onduleur} onClose={() => {}} {...props} />, { wrapper })
    await userEvent.click(screen.getByRole('tab', { name: 'Fiche technique' }))
    return screen.findByTestId('pdet-fiche-structuree')
  }

  it('affiche chaque variable SÉPARÉMENT, avec son libellé français', async () => {
    stockApi.getFichesTechniques.mockResolvedValue({ data: [ficheOnduleur()] })
    stockApi.produitPrevisionnel.mockResolvedValue({ data: null })
    const bloc = await ouvrirOnglet()

    expect(bloc).toHaveTextContent("Nombre d'entrées MPPT")
    expect(screen.getByTestId('pdet-ft-ond_n_mppt')).toHaveTextContent('2')
    // La plage MPPT : deux bornes, deux lignes — jamais un intervalle opaque.
    expect(screen.getByTestId('pdet-ft-ond_mppt_v_min')).toHaveTextContent('200.0')
    expect(screen.getByTestId('pdet-ft-ond_mppt_v_max')).toHaveTextContent('650.0')
    // La tension batterie, l'autre variable nommée par le fondateur.
    expect(screen.getByTestId('pdet-ft-ond_bat_v_min')).toHaveTextContent('40.0')
    expect(screen.getByTestId('pdet-ft-ond_bat_v_max')).toHaveTextContent('60.0')
    // La borne BLOQUANTE du dimensionnement, et les phases en toutes lettres.
    expect(screen.getByTestId('pdet-ft-ond_v_max_abs')).toHaveTextContent('800.0')
    expect(screen.getByTestId('pdet-ft-ond_phases')).toHaveTextContent('Triphasé')
  })

  it('un champ vide dit « à renseigner » — jamais un défaut ni un zéro', async () => {
    stockApi.getFichesTechniques.mockResolvedValue({
      data: [ficheOnduleur({ ond_v_max_abs: null, ond_n_mppt: null })],
    })
    stockApi.produitPrevisionnel.mockResolvedValue({ data: null })
    await ouvrirOnglet()

    expect(screen.getByTestId('pdet-ft-ond_v_max_abs')).toHaveTextContent('à renseigner')
    expect(screen.getByTestId('pdet-ft-ond_n_mppt')).toHaveTextContent('à renseigner')
    // Le trou doit se VOIR comme un trou : surtout pas « 600 » ni « 2 ».
    expect(screen.getByTestId('pdet-ft-ond_v_max_abs')).not.toHaveTextContent('600')
    expect(screen.getByTestId('pdet-ft-ond_n_mppt')).not.toHaveTextContent('2')
  })

  it('« aucune batterie » se DIT plutôt que de laisser deux lignes vides', async () => {
    stockApi.getFichesTechniques.mockResolvedValue({
      data: [ficheOnduleur({ ond_bat_aucune: true, ond_bat_v_min: null, ond_bat_v_max: null })],
    })
    stockApi.produitPrevisionnel.mockResolvedValue({ data: null })
    await ouvrirOnglet()
    expect(screen.getByTestId('pdet-ft-ond_bat_v_min'))
      .toHaveTextContent('Aucune batterie compatible')
  })

  it('« Modifier la fiche » ouvre l\'édition du MÊME produit', async () => {
    stockApi.getFichesTechniques.mockResolvedValue({ data: [ficheOnduleur()] })
    stockApi.produitPrevisionnel.mockResolvedValue({ data: null })
    const onEdit = vi.fn()
    await ouvrirOnglet({ onEdit })

    await userEvent.click(screen.getByTestId('pdet-modifier-fiche'))
    expect(onEdit).toHaveBeenCalledTimes(1)
    expect(onEdit.mock.calls[0][0]).toMatchObject({ id: 9 })
  })

  it('sans droit d\'écriture (pas de `onEdit`), aucun bouton de modification', async () => {
    stockApi.getFichesTechniques.mockResolvedValue({ data: [ficheOnduleur()] })
    stockApi.produitPrevisionnel.mockResolvedValue({ data: null })
    await ouvrirOnglet()
    expect(screen.queryByTestId('pdet-modifier-fiche')).not.toBeInTheDocument()
  })

  it('un produit SANS fiche ne rend aucun bloc structuré vide', async () => {
    stockApi.getFichesTechniques.mockResolvedValue({ data: [] })
    stockApi.produitPrevisionnel.mockResolvedValue({ data: null })
    render(<ProduitDetail produit={onduleur} onClose={() => {}} />, { wrapper })
    await userEvent.click(screen.getByRole('tab', { name: 'Fiche technique' }))
    await screen.findByTestId('pdet-fiche-technique')
    expect(screen.queryByTestId('pdet-fiche-structuree')).not.toBeInTheDocument()
  })
})

// ── WIR221/XSTK10 — mise au rebut (motif obligatoire) ───────────────────────
describe('WIR221 — bouton « Mettre au rebut » sur la fiche produit', () => {
  it('sans `onRebut` (pas de droit d\'écriture) : aucun bouton', () => {
    stockApi.produitPrevisionnel.mockResolvedValue({ data: null })
    render(<ProduitDetail produit={produit} onClose={() => {}} />, { wrapper })
    expect(screen.queryByRole('button', { name: /Mettre au rebut/ })).toBeNull()
  })

  it('avec `onRebut` : le bouton ouvre la modale de rebut', async () => {
    stockApi.produitPrevisionnel.mockResolvedValue({ data: null })
    render(<ProduitDetail produit={produit} onClose={() => {}} onRebut={() => {}} />, { wrapper })
    await userEvent.click(screen.getByRole('button', { name: /Mettre au rebut/ }))
    expect(await screen.findByText(`Mettre au rebut — ${produit.nom}`)).toBeInTheDocument()
  })

  it('après un rebut réussi, appelle `onRebut` (rafraîchissement du parent) et ferme la modale', async () => {
    stockApi.produitPrevisionnel.mockResolvedValue({ data: null })
    stockApi.rebuterProduit.mockResolvedValue({ data: { mouvement_id: 1, valeur_perdue: '150.00' } })
    const onRebut = vi.fn()
    render(<ProduitDetail produit={produit} onClose={() => {}} onRebut={onRebut} />, { wrapper })
    await userEvent.click(screen.getByRole('button', { name: /Mettre au rebut/ }))
    // Deux dialogues imbriqués (fiche + modale de rebut) partagent le même
    // libellé de bouton « Mettre au rebut » — on scope à la modale via son titre.
    const modalTitle = await screen.findByText(`Mettre au rebut — ${produit.nom}`)
    const modal = modalTitle.closest('[role="dialog"]')

    await userEvent.clear(within(modal).getByLabelText('Quantité'))
    await userEvent.type(within(modal).getByLabelText('Quantité'), '3')

    await userEvent.click(within(modal).getByRole('combobox'))
    await userEvent.click(await screen.findByRole('option', { name: 'Casse' }))
    await userEvent.click(within(modal).getByRole('button', { name: 'Mettre au rebut' }))

    await waitFor(() => expect(stockApi.rebuterProduit).toHaveBeenCalledWith(7, expect.objectContaining({
      quantite: 3, motif: 'casse',
    })))
    await waitFor(() => expect(onRebut).toHaveBeenCalled())
  })
})

describe('WIR221 — RebutModal (composant réutilisable)', () => {
  const p = { id: 42, nom: 'Onduleur X', quantite_stock: 10 }

  it('refuse une quantité invalide ou un motif manquant', async () => {
    render(<RebutModal produit={p} onClose={() => {}} onDone={() => {}} />, { wrapper })
    await userEvent.clear(screen.getByLabelText('Quantité'))
    await userEvent.click(screen.getByRole('button', { name: 'Mettre au rebut' }))
    expect(screen.getByRole('alert').textContent).toMatch(/quantité positive/)
    expect(stockApi.rebuterProduit).not.toHaveBeenCalled()
  })

  it('rebut 7.5 : message sous le champ, aucun appel (AERR87)', async () => {
    render(<RebutModal produit={p} onClose={() => {}} onDone={() => {}} />, { wrapper })
    await userEvent.click(screen.getByRole('combobox'))
    await userEvent.click(await screen.findByRole('option', { name: 'Obsolète' }))
    fireEvent.change(screen.getByLabelText('Quantité'), { target: { value: '7.5' } })
    await userEvent.click(screen.getByRole('button', { name: 'Mettre au rebut' }))
    expect(screen.getByRole('alert').textContent).toMatch(/quantité entière/)
    expect(stockApi.rebuterProduit).not.toHaveBeenCalled()

    stockApi.rebuterProduit.mockResolvedValue({ data: { mouvement_id: 9 } })
    fireEvent.change(screen.getByLabelText('Quantité'), { target: { value: '7' } })
    await userEvent.click(screen.getByRole('button', { name: 'Mettre au rebut' }))
    await waitFor(() => expect(stockApi.rebuterProduit).toHaveBeenCalledWith(42, expect.objectContaining({ quantite: 7 })))
  })

  it('affiche l\'erreur serveur (ex. stock négatif refusé) sans planter', async () => {
    stockApi.rebuterProduit.mockRejectedValue({ response: { data: { detail: 'Stock insuffisant.' } } })
    render(<RebutModal produit={p} onClose={() => {}} onDone={() => {}} />, { wrapper })
    const combo = screen.getByRole('combobox')
    await userEvent.click(combo)
    await userEvent.click(await screen.findByRole('option', { name: 'Obsolète' }))
    await userEvent.click(screen.getByRole('button', { name: 'Mettre au rebut' }))
    expect(await screen.findByText('Stock insuffisant.')).toBeInTheDocument()
  })

  it('envoie emplacement et référence chantier quand renseignés', async () => {
    stockApi.rebuterProduit.mockResolvedValue({ data: { mouvement_id: 9, valeur_perdue: '50.00' } })
    const onDone = vi.fn()
    render(
      <RebutModal produit={p} emplacements={[{ id: 5, nom: 'Camionnette 1' }]}
                  onClose={() => {}} onDone={onDone} />,
      { wrapper },
    )
    const combos = screen.getAllByRole('combobox')
    await userEvent.click(combos[0])
    await userEvent.click(await screen.findByRole('option', { name: 'Vol' }))
    await userEvent.click(combos[1])
    await userEvent.click(await screen.findByRole('option', { name: 'Camionnette 1' }))
    await userEvent.type(screen.getByLabelText('Référence chantier (optionnel)'), 'CH-2026-01')
    await userEvent.click(screen.getByRole('button', { name: 'Mettre au rebut' }))

    await waitFor(() => expect(stockApi.rebuterProduit).toHaveBeenCalledWith(42, {
      quantite: 1, motif: 'vol', emplacement: 5, reference_chantier: 'CH-2026-01',
    }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ mouvement_id: 9, valeur_perdue: '50.00' }))
  })
})

/* ============================================================================
   STKCAT25 — onglet « Utilisé dans » : devis / leads / chantiers.
   La charge utile est l'exemple COMMITTÉ (jamais retapé ici) ; les liens
   pointent des paramètres réellement lus par leur page (WIR176).
   ========================================================================== */
describe('STKCAT25 — onglet « Utilisé dans »', () => {
  const CONTRAT = exempleContrat('stock', 'produit_utilise_dans')

  const ouvrir = async () => {
    render(<ProduitDetail produit={produit} onClose={() => {}} />, { wrapper })
    await userEvent.click(screen.getByRole('tab', { name: 'Utilisé dans' }))
  }

  it('n\'appelle le serveur qu\'à l\'ouverture de l\'onglet (montage paresseux)', async () => {
    stockApi.getProduitUtiliseDans.mockResolvedValue(
      reponseContrat('stock', 'produit_utilise_dans'))
    render(<ProduitDetail produit={produit} onClose={() => {}} />, { wrapper })
    expect(stockApi.getProduitUtiliseDans).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('tab', { name: 'Utilisé dans' }))
    await waitFor(() => expect(stockApi.getProduitUtiliseDans).toHaveBeenCalledWith(produit.id))
  })

  it('liste les devis, leads et chantiers de l\'exemple committé', async () => {
    stockApi.getProduitUtiliseDans.mockResolvedValue(
      reponseContrat('stock', 'produit_utilise_dans'))
    await ouvrir()

    const premierDevis = CONTRAT.devis[0]
    const premierLead = CONTRAT.leads[0]
    const premierChantier = CONTRAT.chantiers[0]

    expect(await screen.findByText(premierDevis.reference)).toBeInTheDocument()
    expect(screen.getByText(premierLead.nom)).toBeInTheDocument()
    expect(screen.getByText(premierChantier.reference)).toBeInTheDocument()
    // Les libellés viennent de LEUR source canonique, pas d'une clé brute.
    expect(screen.getByText(/Devis envoyé/)).toBeInTheDocument()
    expect(screen.getByText(/En cours/)).toBeInTheDocument()
  })

  it('chaque ligne pointe le paramètre que sa page lit vraiment', async () => {
    stockApi.getProduitUtiliseDans.mockResolvedValue(
      reponseContrat('stock', 'produit_utilise_dans'))
    await ouvrir()

    const devis = CONTRAT.devis[0]
    const lead = CONTRAT.leads[0]
    const chantier = CONTRAT.chantiers[0]

    // DevisList.jsx lit ?devis=<pk> (QX12) — jamais un ?id= inventé.
    expect((await screen.findByRole('link', { name: devis.reference }))
      .getAttribute('href')).toBe(`/ventes/devis?devis=${devis.id}`)
    // Route réelle /crm/leads/:id (LeadDetailPage, useParams).
    expect(screen.getByRole('link', { name: lead.nom }).getAttribute('href'))
      .toBe(`/crm/leads/${lead.id}`)
    // InstallationsPage.jsx lit ?id=<pk> (VX79).
    expect(screen.getByRole('link', { name: chantier.reference }).getAttribute('href'))
      .toBe(`/chantiers?id=${chantier.id}`)
  })

  it('produit inutilisé : trois messages honnêtes, jamais une liste muette', async () => {
    stockApi.getProduitUtiliseDans.mockResolvedValue(
      reponseContrat('stock', 'produit_utilise_dans', 'exemple_vide'))
    await ouvrir()
    expect(await screen.findByText(/Aucun devis ne chiffre ce produit/)).toBeInTheDocument()
    expect(screen.getByText(/Aucun lead ne dépend de ce produit/)).toBeInTheDocument()
    expect(screen.getByText(/Aucun chantier n'a réservé ce produit/)).toBeInTheDocument()
  })

  it('serveur en erreur : message, jamais un onglet blanc', async () => {
    stockApi.getProduitUtiliseDans.mockRejectedValue(new Error('boom'))
    await ouvrir()
    expect(await screen.findByText('Utilisations indisponibles.')).toBeInTheDocument()
  })

  it('le compteur « bons de commande » n\'est plus un lien mort', () => {
    stockApi.produitPrevisionnel.mockResolvedValue({ data: null })
    render(<ProduitDetail produit={produit} onClose={() => {}} />, { wrapper })
    const compteur = screen.getByText('1 bons de commande en cours')
    expect(compteur).toBeInTheDocument()
    expect(compteur.closest('a')).toBeNull()
  })
})

/* CCAT4 — usage C&I de la fiche : type de pose en français, ligne « Prix C&I »
   jamais « prix à renseigner » pour une prestation ni pour un coffret au barème. */
describe('CCAT4 — fiche C&I : type de pose et prix', () => {
  const ciProduit = (role, etat = {}, over = {}) => ({
    ...produit, prix_vente: '0.00', role_ci: role,
    etat_ci: {
      role_ci: role, libelle: role, prix_connu: false, eligible_ci: true,
      motif_exclusion: null, ...etat,
    },
    ...over,
  })
  const ouvrir = async (p) => {
    render(<ProduitDetail produit={p} onClose={() => {}} />, { wrapper })
    await userEvent.click(screen.getByRole('tab', { name: 'Fiche technique' }))
    await screen.findByTestId('pdet-fiche-technique')
  }

  it('type de pose : libellé français, jamais le code brut', async () => {
    await ouvrir(ciProduit('structure_ci', {}, { type_pose: 'toit_plat_leste' }))
    expect(screen.getByText('Toit plat — lesté')).toBeInTheDocument()
    expect(screen.queryByText('toit_plat_leste')).toBeNull()
  })

  it('prestation : « tarif réglé dans Paramètres », pas « prix à renseigner »', async () => {
    await ouvrir(ciProduit('pose_modules'))
    expect(screen.getByText(/tarif réglé dans Paramètres › Devis › Prestations commerce et industrie/)).toBeInTheDocument()
    expect(screen.queryByText('prix à renseigner')).toBeNull()
  })

  it('coffret au barème : « au barème (par onduleur / par panneau) »', async () => {
    await ouvrir(ciProduit('coffret_dc', { prix_connu: true }))
    expect(screen.getByText('au barème (par onduleur / par panneau)')).toBeInTheDocument()
    expect(screen.queryByText('prix à renseigner')).toBeNull()
  })

  it('matériel sans prix : « prix à renseigner » conservé', async () => {
    await ouvrir(ciProduit('compteur_injection'))
    expect(screen.getByText('prix à renseigner')).toBeInTheDocument()
  })

  /* CCAT12 — « Compléter » rouvre l'édition sur le champ que corrige le motif. */
  it('motif « puissance AC » : Compléter → onEdit(produit, champ puissance AC)', async () => {
    const onEdit = vi.fn()
    const p = ciProduit('onduleur_hybride', {
      prix_connu: true, eligible_ci: false, motif_exclusion: 'fiche incomplète : puissance AC',
    })
    render(<ProduitDetail produit={p} onClose={() => {}} onEdit={onEdit} />, { wrapper })
    await userEvent.click(screen.getByRole('tab', { name: 'Fiche technique' }))
    await screen.findByTestId('pdet-fiche-technique')
    await userEvent.click(screen.getByTestId('pdet-completer-ci'))
    expect(onEdit).toHaveBeenCalledWith(p, 'pf-ft-ackw')
  })

  it('« Prix C&I : prix à renseigner » : Compléter → champ prix de vente', async () => {
    const onEdit = vi.fn()
    const p = ciProduit('compteur_injection')
    render(<ProduitDetail produit={p} onClose={() => {}} onEdit={onEdit} />, { wrapper })
    await userEvent.click(screen.getByRole('tab', { name: 'Fiche technique' }))
    await screen.findByTestId('pdet-fiche-technique')
    await userEvent.click(screen.getByTestId('pdet-completer-ci'))
    expect(onEdit).toHaveBeenCalledWith(p, 'pf-vente')
  })

  it('sans droit d\'écriture (pas de onEdit) ou motif inconnu : aucun bouton', async () => {
    await ouvrir(ciProduit('onduleur_hybride', { eligible_ci: false, motif_exclusion: 'fiche incomplète : puissance AC' }))
    expect(screen.queryByTestId('pdet-completer-ci')).toBeNull()
  })
})


/* D-ACAL-169 — la fiche d'un PANNEAU porte la pastille « Panneau par défaut »
   (tous) et le geste « Définir comme panneau par défaut » / « Retirer » (droit
   `catalogue_prix_modifier`, celui du serveur). Charges utiles LUES dans
   apps/stock/contract_samples/panneau_par_defaut.json, jamais tapées ici. */
describe('D-ACAL-169 — panneau par défaut sur la fiche produit', () => {
  const contrat = exempleContrat('stock', 'panneau_par_defaut')
  const panneau = (over = {}) => ({
    id: contrat.produit_id, nom: contrat.nom, sku: 'PAN-715',
    role_devis_effectif: 'panneau', panneau_par_defaut: false,
    quantite_en_commande: 0, bcf_sources_en_commande: [], ...over,
  })
  const avecDroits = (permissions) => {
    const s = configureStore({
      reducer: { auth: (x = { role: 'normal', role_nom: 'Rôle', permissions }) => x },
    })
    return function Enveloppe({ children }) {
      return <Provider store={s}><MemoryRouter><ThemeProvider>{children}</ThemeProvider></MemoryRouter></Provider>
    }
  }
  const RESPONSABLE = avecDroits(['stock_voir', 'catalogue_prix_modifier'])
  const TECHNICIEN = avecDroits(['stock_voir', 'stock_mouvement'])

  it('responsable : « Définir » appelle le serveur, puis pastille + « Retirer »', async () => {
    stockApi.definirPanneauParDefaut.mockResolvedValue(reponseContrat('stock', 'panneau_par_defaut'))
    const onPanneauParDefaut = vi.fn()
    render(<ProduitDetail produit={panneau()} onClose={() => {}} onPanneauParDefaut={onPanneauParDefaut} />,
      { wrapper: RESPONSABLE })
    const zone = screen.getByTestId('panneau-par-defaut-action')
    expect(within(zone).queryByText('Panneau par défaut')).toBeNull()
    await userEvent.click(within(zone).getByRole('button', { name: 'Définir comme panneau par défaut' }))
    expect(stockApi.definirPanneauParDefaut).toHaveBeenCalledWith(contrat.produit_id)
    expect(await within(zone).findByRole('button', { name: 'Retirer' })).toBeInTheDocument()
    expect(within(zone).getByText('Panneau par défaut')).toBeInTheDocument()
    expect(onPanneauParDefaut).toHaveBeenCalledWith(contrat)
  })

  it('responsable : « Retirer » sur le panneau désigné', async () => {
    stockApi.retirerPanneauParDefaut.mockResolvedValue(reponseContrat('stock', 'panneau_par_defaut', 'exemple_aucun'))
    render(<ProduitDetail produit={panneau({ panneau_par_defaut: true })} onClose={() => {}} />,
      { wrapper: RESPONSABLE })
    const zone = screen.getByTestId('panneau-par-defaut-action')
    await userEvent.click(within(zone).getByRole('button', { name: 'Retirer' }))
    expect(stockApi.retirerPanneauParDefaut).toHaveBeenCalledWith(contrat.produit_id)
    expect(await within(zone).findByRole('button', { name: 'Définir comme panneau par défaut' })).toBeInTheDocument()
    expect(within(zone).queryByText('Panneau par défaut')).toBeNull()
  })

  it('refus du serveur : la phrase servie sous le bouton', async () => {
    const refus = exempleContrat('stock', 'panneau_par_defaut', 'exemple_erreur_400')
    stockApi.definirPanneauParDefaut.mockRejectedValue({ response: { status: 400, data: refus } })
    render(<ProduitDetail produit={panneau()} onClose={() => {}} />, { wrapper: RESPONSABLE })
    await userEvent.click(screen.getByRole('button', { name: 'Définir comme panneau par défaut' }))
    expect((await screen.findByRole('alert')).textContent).toBe(refus.panneau_par_defaut[0])
  })

  it('D-ACAL-169 (rejeu) — désigné mais inutilisable : la pastille de la fiche dit le même état que la ligne', async () => {
    const resume = exempleContrat('stock', 'panneau_par_defaut', 'exemple_watt_contradictoire')
    stockApi.getPanneauParDefaut.mockResolvedValue(reponseContrat('stock', 'panneau_par_defaut', 'exemple_watt_contradictoire'))
    render(<ProduitDetail produit={panneau({ panneau_par_defaut: true })} onClose={() => {}} />,
      { wrapper: TECHNICIEN })
    const zone = screen.getByTestId('panneau-par-defaut-action')
    expect(await within(zone).findByText('Panneau par défaut non utilisable')).toBeInTheDocument()
    expect(within(zone).getByText(resume.motif)).toBeInTheDocument()
    expect(within(zone).queryByText('Panneau par défaut')).toBeNull()
  })

  it('Technicien : voit QUEL panneau est le défaut, jamais le geste', () => {
    render(<ProduitDetail produit={panneau({ panneau_par_defaut: true })} onClose={() => {}} />,
      { wrapper: TECHNICIEN })
    const zone = screen.getByTestId('panneau-par-defaut-action')
    expect(within(zone).getByText('Panneau par défaut')).toBeInTheDocument()
    expect(within(zone).queryByRole('button')).toBeNull()
  })

  it('la fiche passe à un autre produit sans se refermer : l’état suit le produit affiché', () => {
    const { rerender } = render(
      <ProduitDetail produit={panneau({ panneau_par_defaut: true })} onClose={() => {}} />,
      { wrapper: RESPONSABLE })
    expect(within(screen.getByTestId('panneau-par-defaut-action')).getByText('Panneau par défaut'))
      .toBeInTheDocument()
    rerender(<ProduitDetail produit={panneau({ id: contrat.produit_id + 1, nom: 'Panneau Jinko 710W' })}
                            onClose={() => {}} />)
    const zone = screen.getByTestId('panneau-par-defaut-action')
    expect(within(zone).queryByText('Panneau par défaut')).toBeNull()
    expect(within(zone).getByRole('button', { name: 'Définir comme panneau par défaut' })).toBeInTheDocument()
  })

  it('produit qui n’est pas un panneau : rien', () => {
    render(<ProduitDetail produit={panneau({ role_devis_effectif: 'onduleur_reseau' })} onClose={() => {}} />,
      { wrapper: RESPONSABLE })
    expect(screen.queryByTestId('panneau-par-defaut-action')).toBeNull()
  })
})
