// VX137 — la table de lignes du générateur utilise `ui/Input` (design system)
// au lieu de `<input className="form-control">` natif, comme les 9 autres
// cartes du même fichier (VX17 avait déjà retiré les hex codés en dur des
// styles ; ce delta ne portait que sur le remplacement du composant). Garde
// absolue : le formulaire reste `noValidate`/`step="any"` — aucune saisie
// tapée (quantité, prix, TVA) n'est jamais snapée/rejetée.

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, fireEvent } from '@testing-library/react'


vi.mock('../../api/crmApi', async () => (await import('../../test/mocksApiDevis.js')).crmApiMock())
vi.mock('../../api/stockApi', async () => (await import('../../test/mocksApiDevis.js')).stockApiDuplication())
vi.mock('../../api/parametresApi', async () => (await import('../../test/mocksApiDevis.js')).parametresApiMock())
vi.mock('../../api/ventesApi', async () => (await import('../../test/mocksApiDevis.js')).ventesApiMock({
    getDevisById: vi.fn(() => Promise.resolve({ data: {} })),
}))

// VX188 — espionne les rendus de ProduitPicker (sans changer son comportement
// réel) pour prouver que DevisLineRow (React.memo) saute le re-rendu d'une
// ligne inchangée quand un état SANS RAPPORT (« Note ») change ailleurs dans
// DevisGenerator.
const produitPickerRenderSpy = vi.fn()
vi.mock('../../components/ProduitPicker', async (importOriginal) => {
  const actual = await importOriginal()
  const Real = actual.default
  return {
    default: (props) => {
      produitPickerRenderSpy(props.value)
      return <Real {...props} />
    },
  }
})

import crmApi from '../../api/crmApi'
import stockApi from '../../api/stockApi'
import DevisGenerator from './DevisGenerator'
import { bancCreation, renderGeneratorPage } from './devisGenerator.testHelpers.jsx'
import { htFromTtc, formatMoney } from '../../features/ventes/solar'

const PRODUITS = [
  { id: 10, nom: 'Smart Meter Huawei DTSU666', prix_vente: 1500, tva: 20, is_archived: false, prix_achat: 900 },
]

const { renderGenerator } = bancCreation({ DevisGenerator, crmApi, stockApi, produits: PRODUITS })


// V-E-12 — la saisie d'un test ne doit pas revenir dans le suivant.
beforeEach(() => { window.localStorage.clear() })

describe('VX137 — table de lignes : champs design system, saisie jamais rejetée', () => {
  it('le formulaire reste noValidate et les champs de ligne acceptent step="any"', async () => {
    renderGenerator()
    const designation = await screen.findByDisplayValue('Smart Meter Huawei DTSU666')
    const row = designation.closest('tr')
    const qte = row.querySelector('td[data-label="Qté"] input')
    const prix = row.querySelector('td[data-label="Prix unit. TTC"] input')
    const tva = row.querySelector('td[data-label="TVA %"] input')

    expect(document.getElementById('gen-form')).toHaveAttribute('novalidate')
    expect(qte).toHaveAttribute('step', 'any')
    expect(prix).toHaveAttribute('step', 'any')
    expect(tva).toHaveAttribute('step', 'any')
  })

  it('accepte une saisie décimale précise sans la snapper (step="any") ni la rejeter', async () => {
    renderGenerator()
    const designation = await screen.findByDisplayValue('Smart Meter Huawei DTSU666')
    const row = designation.closest('tr')
    const prix = row.querySelector('td[data-label="Prix unit. TTC"] input')

    // `step="any"` : une décimale « impaire » n'est jamais arrondie à l'entier
    // le plus proche (le vrai contrat « ne snappe jamais », form noValidate).
    fireEvent.change(prix, { target: { value: '12.7' } })
    expect(prix.value).toBe('12.7')

    fireEvent.change(prix, { target: { value: '1234.567' } })
    expect(prix.value).toBe('1234.567')
  })

  // R1-10 (recette 22/11, décision Q1) — un Chrome en anglais/arabe filtrait la
  // virgule et l'espace d'un champ « number » : « 4 800,50 » devenait 480050.
  it('« 4 800,50 » tapé dans le prix : la ligne vaut 4 800,50 × la quantité, jamais 480 050', async () => {
    renderGenerator()
    const designation = await screen.findByDisplayValue('Smart Meter Huawei DTSU666')
    const row = designation.closest('tr')
    const qte = row.querySelector('td[data-label="Qté"] input')
    const prix = row.querySelector('td[data-label="Prix unit. TTC"] input')
    fireEvent.change(qte, { target: { value: '2' } })
    fireEvent.change(prix, { target: { value: '4 800,50' } })
    expect(prix.value).toBe('4 800,50')
    expect(qte.value).toBe('2')
    const attendu = formatMoney((parseFloat(qte.value) || 0) * 4800.5)
    const normalise = (s) => s.replace(/\s+/g, ' ')
    expect(normalise(row.querySelector('td[data-label="Total TTC"]').textContent)).toContain(normalise(attendu))
    expect(normalise(row.textContent)).not.toContain(normalise(formatMoney((parseFloat(qte.value) || 0) * 480050)))
  })

  it('la table de lignes ne contient plus aucun <input class="form-control"> natif', async () => {
    renderGenerator()
    await screen.findByDisplayValue('Smart Meter Huawei DTSU666')
    const table = document.querySelector('.lines-table')
    expect(table.querySelectorAll('input.form-control').length).toBe(0)
  })

  // U4 (fondateur 20/08/2026) — le HT unitaire dérivé (lecture seule) doit
  // s'afficher pour une ligne réelle du générateur, calculé avec le MÊME
  // helper que la production (htFromTtc) à partir des valeurs TTC/TVA
  // actuellement affichées — sans dépendre du fil d'auto-remplissage.
  it('affiche le HT unitaire dérivé et le total HT de la ligne, sans ajouter de champ éditable', async () => {
    renderGenerator()
    const designation = await screen.findByDisplayValue('Smart Meter Huawei DTSU666')
    const row = designation.closest('tr')
    const qte = row.querySelector('td[data-label="Qté"] input')
    const prix = row.querySelector('td[data-label="Prix unit. TTC"] input')
    const tva = row.querySelector('td[data-label="TVA %"] input')

    const uniteHt = htFromTtc(prix.value, tva.value || 20)
    const lineHt = (parseFloat(qte.value) || 0) * (parseFloat(uniteHt) || 0)

    // toHaveTextContent normalise les espaces du DOM mais PAS la chaîne
    // attendue : formatMoney émet une espace insécable fine (U+202F) que la
    // normalisation réduit en espace simple côté DOM seulement — on normalise
    // donc LES DEUX côtés (rouge CI 20/08, classe « espaces Intl fr-FR »).
    const normalise = (s) => s.replace(/\s+/g, ' ')
    const prixCell = row.querySelector('td[data-label="Prix unit. TTC"]')
    expect(normalise(prixCell.textContent))
      .toContain(normalise(`HT : ${formatMoney(uniteHt)}`))
    // Toujours un seul input éditable dans la cellule TTC (le HT reste dérivé).
    expect(prixCell.querySelectorAll('input').length).toBe(1)

    const totalCell = row.querySelector('td[data-label="Total TTC"]')
    expect(normalise(totalCell.textContent))
      .toContain(normalise(`HT : ${formatMoney(lineHt)}`))
  })
})

describe('VX188 — DevisLineRow mémoïsé : taper dans Note ne re-rend pas les lignes inchangées', () => {
  it('taper dans « Note » ne ré-invoque PAS ProduitPicker pour la ligne existante', async () => {
    renderGenerator()
    await screen.findByDisplayValue('Smart Meter Huawei DTSU666')
    produitPickerRenderSpy.mockClear()

    const note = screen.getByPlaceholderText('Conditions particulières, précisions pour le client…')
    fireEvent.change(note, { target: { value: 'r' } })
    fireEvent.change(note, { target: { value: 'rd' } })
    fireEvent.change(note, { target: { value: 'rda' } })

    // Le composant DevisGenerator entier re-rend à chaque frappe (state
    // « note » au niveau parent) mais React.memo(DevisLineRow) doit sauter
    // le re-rendu de la ligne inchangée : ProduitPicker n'est jamais
    // ré-invoqué pour elle.
    expect(produitPickerRenderSpy).not.toHaveBeenCalled()
  })
})

// Forfaits au panneau — l'écran pose le prix que le serveur écrira
// (`retarifer_forfaits_par_panneau`) : barème du catalogue sur le compte de
// panneaux des lignes, jamais `prix_vente` ; un prix TAPÉ n'est jamais ramené.
describe('forfait au panneau : barème du catalogue sur le compte des lignes', () => {
  const CATALOGUE_FORFAIT = [
    ...PRODUITS,
    { id: 11, nom: 'Installation', prix_vente: 4000, tva: 20, is_archived: false,
      prix_fixe_ht: '2000.00', prix_par_panneau_ht: '250.0000' },
  ]

  it('aucune ligne panneau : la ligne Installation vaut la part fixe (2 000 HT → 2 400 TTC), pas prix_vente', async () => {
    renderGeneratorPage(DevisGenerator, { crmApi, stockApi, produits: CATALOGUE_FORFAIT })
    const designation = await screen.findByDisplayValue('Installation')
    const prix = designation.closest('tr').querySelector('td[data-label="Prix unit. TTC"] input')
    expect(prix.value).toBe('2400')
  })

  it('un prix tapé sur la ligne forfait reste tel quel (jamais ramené au barème)', async () => {
    renderGeneratorPage(DevisGenerator, { crmApi, stockApi, produits: CATALOGUE_FORFAIT })
    const designation = await screen.findByDisplayValue('Installation')
    const prix = designation.closest('tr').querySelector('td[data-label="Prix unit. TTC"] input')
    fireEvent.change(prix, { target: { value: '3000.5' } })
    expect(prix.value).toBe('3000.5')
  })
})
