import { describe, it, expect, vi, afterEach } from 'vitest'
// Harnais partagé en premier : ses `vi.mock` couvrent les API du montage.
import { rendreParametresEntreprise, definirProfil } from '../../test/parametresEntrepriseHarness'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import parametresApi from '../../api/parametresApi'
import ventesApi from '../../api/ventesApi'
import stockApi from '../../api/stockApi'
import DocumentsSection from './DocumentsSection'
import TarificationSection from './TarificationSection'
import StatutsSection from './StatutsSection'
import MonitoringSection from './MonitoringSection'
import TraductionsSection from './TraductionsSection'
import EmailSection from './EmailSection'
import ReferentielsSection from './ReferentielsSection'
import AchatsParametresPage from './AchatsParametresPage'
import GammesMarquesPage from './GammesMarquesPage'
import ReliabilitySettingsPage from './ReliabilitySettingsPage'
import UxParametresPage from './UxParametresPage'
import ReglesAttributionEditor from './ReglesAttributionEditor'
import api from '../../api/axios'
import crmApi from '../../api/crmApi'

vi.mock('../../api/monitoringApi', () => ({
  default: {
    getSettings: () => Promise.resolve({ data: { underperf_threshold_pct: '20' } }),
    saveSettings: () => Promise.resolve({ data: {} }),
  },
}))

// TP-08 — fermer ou recharger l'onglet avec une saisie non enregistrée avertit.
const avertit = () => {
  const e = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(e)
  return e.defaultPrevented
}

const rendre = (noeud) => {
  const store = configureStore({
    reducer: { auth: (s = { role: 'admin', permissions: [], user: {} }) => s },
  })
  return render(<Provider store={store}><MemoryRouter>{noeud}</MemoryRouter></Provider>)
}

// Rien n'avertit tant que rien n'est modifié ; la saisie suffit ensuite.
const saisirEtVerifier = async (trouver, valeur) => {
  const champ = await waitFor(trouver, { timeout: 4000 })
  expect(avertit()).toBe(false)
  fireEvent.change(champ, { target: { value: valeur } })
  await waitFor(() => expect(avertit()).toBe(true))
}

const repond = (fn, data) => fn.mockImplementation(() => Promise.resolve({ data }))

describe('TP-08 — avertissement à la fermeture ou au rechargement', () => {
  afterEach(cleanup)

  it('formulaire principal de la page', async () => {
    definirProfil({ nom: 'Taqinor' })
    rendreParametresEntreprise()
    await saisirEtVerifier(() => screen.getByDisplayValue('Taqinor'), 'Taqinor SARL')
  })

  it('message client, dont la saisie vit dans la page', async () => {
    repond(parametresApi.getMessages, [
      { cle: 'devis', label: 'Devis', corps_fr: 'Bonjour', corps_darija: 'Salam' },
    ])
    rendreParametresEntreprise(undefined, '/?onglet=messages')
    await saisirEtVerifier(() => screen.getByDisplayValue('Bonjour'), 'Bonsoir')
  })

  it('Documents', async () => {
    repond(parametresApi.getDocumentTemplates, { validite_onepage: 'trente jours' })
    rendre(<DocumentsSection />)
    await saisirEtVerifier(() => screen.getByDisplayValue('trente jours'), 'x')
  })

  it('Tarification', async () => {
    repond(parametresApi.getTariffSettings, { tolerance_kwh: 12 })
    rendre(<TarificationSection />)
    await saisirEtVerifier(() => screen.getByDisplayValue('12'), '13')
  })

  it('Statuts', async () => {
    repond(parametresApi.getStatutsEffective, {
      results: [{ cle: 'a', libelle: 'Ouvert', libelle_defaut: 'Ouvert', actif: true }],
    })
    rendre(<StatutsSection />)
    await saisirEtVerifier(() => screen.getAllByDisplayValue('Ouvert')[0], 'Neuf')
  })

  it('Supervision', async () => {
    rendre(<MonitoringSection />)
    await saisirEtVerifier(() => screen.getByDisplayValue('20'), '25')
  })

  it('Traductions', async () => {
    repond(parametresApi.getTranslationOverrides, { overrides: {} })
    rendre(<TraductionsSection />)
    await saisirEtVerifier(() => screen.getAllByRole('textbox')[1], 'Libellé')
  })

  it('Modèles d’e-mail', async () => {
    repond(ventesApi.getEmailConfig, { configured: true })
    repond(parametresApi.getEmailTemplates, [
      { cle: 'envoi_devis', label: 'Envoi', sujet: 'Votre devis', corps: 'Bonjour' },
    ])
    rendre(<EmailSection />)
    await saisirEtVerifier(() => screen.getByDisplayValue('Votre devis'), 'Devis')
  })

  it('page Achats', async () => {
    repond(stockApi.getAchatsParametres, { id: 1, tolerance_prix_pct: '7' })
    rendre(<AchatsParametresPage />)
    await saisirEtVerifier(() => screen.getByDisplayValue('7'), '8')
  })

  it('page Gammes et marques', async () => {
    repond(ventesApi.getParametresGammes, { id: 1, nom_essentielle: 'Eco' })
    rendre(<GammesMarquesPage />)
    await saisirEtVerifier(() => screen.getByDisplayValue('Eco'), 'Economique')
  })

  it('formulaires « Ajouter » (référentiels)', async () => {
    for (const lire of ['getTauxTva', 'getConditionsPaiement', 'getUnitesMesure']) {
      parametresApi[lire]?.mockImplementation?.(() => Promise.resolve({ data: [] }))
    }
    rendre(<ReferentielsSection />)
    await saisirEtVerifier(() => screen.getAllByRole('textbox')[0], 'tva_10')
  })

  // Après un enregistrement accepté, plus rien n'avertit.
  const enregistrerEtVerifier = async () => {
    fireEvent.click(screen.getByRole('button', { name: /^Enregistrer/ }))
    await waitFor(() => expect(avertit()).toBe(false))
  }

  it('Fiabilité', async () => {
    parametresApi.getReliabilitySettings = vi.fn(() => Promise.resolve({ data: { notifier_incident_region: 'Casablanca' } }))
    parametresApi.saveReliabilitySettings = vi.fn((d) => Promise.resolve({ data: d }))
    rendre(<ReliabilitySettingsPage />)
    await saisirEtVerifier(() => screen.getByDisplayValue('Casablanca'), 'Rabat')
    await enregistrerEtVerifier()
  })

  it('Réglages UX', async () => {
    const lire = vi.spyOn(api, 'get').mockImplementation((url) => Promise.resolve(
      { data: url === '/uxviews/parametres/' ? { max_favoris_par_utilisateur: 31 } : [] }))
    const ecrire = vi.spyOn(api, 'patch').mockResolvedValue({ data: {} })
    rendre(<UxParametresPage />)
    await saisirEtVerifier(() => screen.getByDisplayValue('31'), '40')
    await enregistrerEtVerifier()
    lire.mockRestore(); ecrire.mockRestore()
  })

  it('règle d’attribution : un refus avertit encore, une réussite plus', async () => {
    crmApi.getReglesAttribution = vi.fn(() => Promise.resolve(
      { data: [{ id: 1, villes: 'Rabat', membre: 4, actif: true, ordre: 0 }] }))
    crmApi.saveRegleAttribution = vi.fn()
      .mockRejectedValueOnce({ response: { status: 500 } }).mockResolvedValue({ data: { id: 1 } })
    rendre(<ReglesAttributionEditor onSaveReglages={vi.fn()}
      equipe={{ id: 7, nom: 'Casa', confirmation_responsable: true }}
      membres={[{ id: 4, username: 'nadia' }]} />)
    await saisirEtVerifier(() => screen.getByDisplayValue('Rabat'), 'Salé')
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText(/votre saisie est gardée/)
    expect(avertit()).toBe(true)
    await enregistrerEtVerifier()
  })
})

// TP-39 — un niveau refusé garde ce qui a été tapé ; les autres sont enregistrés.
describe('TP-39 — niveau de relance refusé', () => {
  afterEach(cleanup)

  it('la saisie refusée reste, et reste signalée', async () => {
    repond(ventesApi.getNiveauxRelance, [
      { id: 1, nom: 'Rappel', ordre: 1, delai_jours: 7, message: '' },
      { id: 2, nom: 'Ferme', ordre: 2, delai_jours: 30, message: '' },
    ])
    ventesApi.saveNiveauRelance = vi.fn((id) => (id === 2
      ? Promise.reject({ response: { status: 400 } }) : Promise.resolve({ data: {} })))
    rendreParametresEntreprise(undefined, '/?onglet=messages')
    fireEvent.change(await screen.findByDisplayValue('Rappel'), { target: { value: 'Rappel doux' } })
    fireEvent.change(screen.getByDisplayValue('Ferme'), { target: { value: 'Très ferme' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les niveaux' }))
    expect(await screen.findByText(/non enregistré\(s\) : « Très ferme »/)).toBeTruthy()
    expect(screen.getByDisplayValue('Très ferme')).toBeTruthy()
    expect(screen.getByDisplayValue('Rappel doux')).toBeTruthy()
    expect(avertit()).toBe(true)
    // Le niveau accepté ne compte plus comme non enregistré.
    fireEvent.change(screen.getByDisplayValue('Très ferme'), { target: { value: 'Ferme' } })
    await waitFor(() => expect(avertit()).toBe(false))
  })
})
