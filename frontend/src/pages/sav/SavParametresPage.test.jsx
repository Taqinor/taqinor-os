import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* ZSAV2/ZMFG1/ZMFG2/XSAV14/XSAV23 — Paramètres SAV : référentiels édités
   par responsable/admin. savApi mocké. */

vi.mock('../../api/savApi', () => ({
  default: {
    getCategoriesTicket: vi.fn(() => Promise.resolve({ data: [] })),
    saveCategorieTicket: vi.fn(),
    getCausesDefaillance: vi.fn(() => Promise.resolve({ data: [] })),
    saveCauseDefaillance: vi.fn(),
    getRemedesDefaillance: vi.fn(() => Promise.resolve({ data: [] })),
    saveRemedeDefaillance: vi.fn(),
    getReponsesType: vi.fn(() => Promise.resolve({ data: [] })),
    saveReponseType: vi.fn(),
    getEquipesMaintenance: vi.fn(() => Promise.resolve({ data: [] })),
    saveEquipeMaintenance: vi.fn(),
    getCategoriesEquipement: vi.fn(() => Promise.resolve({ data: [] })),
    saveCategorieEquipement: vi.fn(),
    // WIR119 — modèles de feuille de maintenance.
    getWorksheetModeles: vi.fn(() => Promise.resolve({ data: [] })),
    saveWorksheetModele: vi.fn(() => Promise.resolve({ data: {} })),
    deleteWorksheetModele: vi.fn(() => Promise.resolve({ data: {} })),
    // WIR117 — compatibilités pièces (picker compatibles d'abord).
    getCompatibilitesPiece: vi.fn(() => Promise.resolve({ data: [] })),
    saveCompatibilitePiece: vi.fn(),
    deleteCompatibilitePiece: vi.fn(),
    // D4 — délais fabricant par marque.
    getMarquesParc: vi.fn(() => Promise.resolve({ data: ['Deye'] })),
    getSlaSettings: vi.fn(() => Promise.resolve({ data: {} })),
    saveSlaSettings: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))

// WIR30/WIR117 — GET/POST /sav/sla-settings/ + GET /stock/produits/ (api axios
// direct, hors savApi). Produits renvoyés en tableau pour le picker WIR117.
vi.mock('../../api/axios', () => ({
  default: {
    get: vi.fn((url) => Promise.resolve(
      url && url.includes('/stock/produits/')
        ? { data: [{ id: 1, nom: 'Onduleur', sku: 'OND' }, { id: 2, nom: 'Carte', sku: 'CRT' }] }
        : { data: {} },
    )),
    post: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))

// ADRG46 — la page lit le droit `parametres_modifier` (réglages SLA) ; pas de
// store Redux dans ce test : compte autorisé.
const { droit } = vi.hoisted(() => ({ droit: { modifier: true } }))
vi.mock('../../features/parametres/useCanModifierParametres', () => ({
  useCanModifierParametres: () => droit.modifier,
  default: () => droit.modifier,
}))

import savApi from '../../api/savApi'
import api from '../../api/axios'
import SavParametresPage from './SavParametresPage'
import ReglageDelaisMarques from '../../components/sav/ReglageDelaisMarques'

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('SavParametresPage', () => {
  it('affiche l\'onglet Catégories de ticket par défaut et ajoute une catégorie', async () => {
    savApi.saveCategorieTicket.mockResolvedValue({ data: {} })
    render(<SavParametresPage />)
    await screen.findByText('Aucune catégorie')
    fireEvent.change(screen.getByPlaceholderText('Nouveau catégorie…'), { target: { value: 'Onduleur' } })
    fireEvent.click(screen.getByRole('button', { name: /Ajouter/ }))
    await waitFor(() => expect(savApi.saveCategorieTicket).toHaveBeenCalledWith(
      null, { libelle: 'Onduleur' }))
  })

  it('bascule vers l\'onglet Réponses types et crée une macro', async () => {
    savApi.saveReponseType.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    render(<SavParametresPage />)
    await user.click(screen.getByRole('tab', { name: 'Réponses types' }))
    fireEvent.change(await screen.findByPlaceholderText('Titre'), { target: { value: 'Relance client' } })
    fireEvent.change(screen.getByPlaceholderText('Corps du message'), { target: { value: 'Bonjour {client}...' } })
    fireEvent.click(screen.getByRole('button', { name: /Ajouter/ }))
    await waitFor(() => expect(savApi.saveReponseType).toHaveBeenCalledWith(
      null, expect.objectContaining({ titre: 'Relance client', corps: 'Bonjour {client}...' })))
  })

  describe('WIR117 — catégories d\'équipement + pièces compatibles', () => {
    it('ajoute une catégorie avec alias e-mail (champ jusqu\'ici non éditable)', async () => {
      savApi.saveCategorieEquipement.mockResolvedValue({ data: {} })
      const user = userEvent.setup()
      render(<SavParametresPage />)
      await user.click(screen.getByRole('tab', { name: "Catégories d'équipement" }))
      fireEvent.change(await screen.findByPlaceholderText('Nouvelle catégorie…'),
        { target: { value: 'Batteries' } })
      fireEvent.change(screen.getByPlaceholderText('Alias e-mail (optionnel)…'),
        { target: { value: 'sav-batt@x.ma' } })
      fireEvent.click(screen.getByRole('button', { name: /Ajouter/ }))
      await waitFor(() => expect(savApi.saveCategorieEquipement).toHaveBeenCalledWith(
        null, expect.objectContaining({ nom: 'Batteries', alias_email: 'sav-batt@x.ma' })))
    })

    it('ajoute une compatibilité pièce (produit d\'équipement → pièce)', async () => {
      savApi.saveCompatibilitePiece.mockResolvedValue({ data: {} })
      const user = userEvent.setup()
      render(<SavParametresPage />)
      await user.click(screen.getByRole('tab', { name: 'Pièces compatibles' }))

      await user.click(await screen.findByRole('combobox', { name: "Produit d'équipement" }))
      await user.click(await screen.findByRole('option', { name: 'Onduleur (OND)' }))
      await user.click(screen.getByRole('combobox', { name: 'Pièce compatible' }))
      await user.click(await screen.findByRole('option', { name: 'Carte (CRT)' }))
      fireEvent.click(screen.getByRole('button', { name: /Ajouter/ }))

      await waitFor(() => expect(savApi.saveCompatibilitePiece).toHaveBeenCalledWith(
        null, expect.objectContaining({ produit_equipement: '1', piece: '2' })))
    })
  })

  it("ADRG132 — Commercial responsable : catégories d'équipement en lecture seule", async () => {
    savApi.getCategoriesEquipement.mockResolvedValue({ data: [{ id: 1, nom: 'Batteries' }] })
    const store = configureStore({ reducer: { auth: (s = {
      role: 'responsable', role_nom: 'Commercial responsable', permissions: ['sav_voir', 'sav_gerer'],
    }) => s } })
    const user = userEvent.setup()
    render(<Provider store={store}><SavParametresPage /></Provider>)
    await user.click(screen.getByRole('tab', { name: "Catégories d'équipement" }))
    await screen.findByText('Batteries')
    expect(screen.queryByPlaceholderText('Nouvelle catégorie…')).toBeNull()
    expect(screen.queryByRole('button', { name: /Ajouter/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
  })

  describe('WIR30 — onglet SLA / Automatisation', () => {
    it('charge les réglages via GET /sav/sla-settings/ et affiche les 7 toggles', async () => {
      const user = userEvent.setup()
      render(<SavParametresPage />)
      await user.click(screen.getByRole('tab', { name: 'SLA / Automatisation' }))
      await waitFor(() => expect(api.get).toHaveBeenCalledWith('/sav/sla-settings/'))
      expect(await screen.findByRole('switch',
        { name: 'Génération automatique des visites préventives dues' })).toBeInTheDocument()
      expect(screen.getByRole('switch',
        { name: 'Escalader au responsable à la violation du SLA' })).toBeInTheDocument()
    })

    it("active generation_auto_visites et persiste via POST /sav/sla-settings/", async () => {
      const user = userEvent.setup()
      render(<SavParametresPage />)
      await user.click(screen.getByRole('tab', { name: 'SLA / Automatisation' }))
      const toggle = await screen.findByRole('switch',
        { name: 'Génération automatique des visites préventives dues' })
      expect(toggle).toHaveAttribute('aria-checked', 'false')
      await user.click(toggle)
      expect(toggle).toHaveAttribute('aria-checked', 'true')
      await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
      await waitFor(() => expect(api.post).toHaveBeenCalledWith(
        '/sav/sla-settings/', expect.objectContaining({ generation_auto_visites: true })))
    })
  })

  describe('NTSRV33 — onglet Service client', () => {
    it('rassemble les réglages du groupe NTSRV (heures ouvrées : onglet SLA seul)', async () => {
      const user = userEvent.setup()
      render(<SavParametresPage />)
      await user.click(screen.getByRole('tab', { name: 'Service client' }))
      await waitFor(() => expect(api.get).toHaveBeenCalledWith('/sav/sla-settings/'))
      expect(await screen.findByRole('switch',
        { name: 'Affecter uniquement des techniciens qualifiés' })).toBeInTheDocument()
      expect(screen.queryByRole('switch',
        { name: 'Décompter le SLA en heures ouvrées' })).toBeNull()
      expect(screen.getByRole('switch',
        { name: 'Enquête de satisfaction détaillée' })).toBeInTheDocument()
    })

    it('écrit le MÊME enregistrement SavSlaSettings (aucun doublon de state)', async () => {
      const user = userEvent.setup()
      render(<SavParametresPage />)
      await user.click(screen.getByRole('tab', { name: 'Service client' }))
      const toggle = await screen.findByRole('switch',
        { name: 'Enquête de satisfaction détaillée' })
      expect(toggle).toHaveAttribute('aria-checked', 'false')
      await user.click(toggle)
      await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
      await waitFor(() => expect(api.post).toHaveBeenCalledWith(
        '/sav/sla-settings/', expect.objectContaining({ csat_detaille_actif: true })))
    })

    it("n'envoie QUE ses propres drapeaux (jamais ceux de l'onglet SLA)", async () => {
      const user = userEvent.setup()
      render(<SavParametresPage />)
      await user.click(screen.getByRole('tab', { name: 'Service client' }))
      await user.click(await screen.findByRole('button', { name: 'Enregistrer' }))
      await waitFor(() => expect(api.post).toHaveBeenCalled())
      const envoye = api.post.mock.calls[0][1]
      expect(Object.keys(envoye).sort()).toEqual([
        'affectation_par_competence', 'csat_detaille_actif',
      ])
    })
  })

  describe('WIR119 — onglet Feuilles de maintenance', () => {
    it('crée un modèle de feuille de maintenance', async () => {
      const user = userEvent.setup()
      render(<SavParametresPage />)
      await user.click(screen.getByRole('tab', { name: 'Feuilles de maintenance' }))
      fireEvent.change(await screen.findByPlaceholderText('Nom du modèle'), { target: { value: 'Visite préventive' } })
      fireEvent.click(screen.getByRole('button', { name: /Ajouter/ }))
      await waitFor(() => expect(savApi.saveWorksheetModele).toHaveBeenCalledWith(
        null, expect.objectContaining({ nom: 'Visite préventive', champs: [], actif: true })))
    })
  })

  describe('D6 — points à vérifier', () => {
    const modele = (n) => ({ id: 4, nom: 'Entretien', actif: true, type_ticket_applicable: 'tous',
      champs: Array.from({ length: n }, (_, i) => ({ cle: `p${i}`, libelle: `Point ${i}`, type: 'point' })) })
    const ouvrir = async (n) => {
      savApi.getWorksheetModeles.mockResolvedValue({ data: [modele(n)] })
      const user = userEvent.setup()
      render(<SavParametresPage />)
      await user.click(screen.getByRole('tab', { name: 'Feuilles de maintenance' }))
      await screen.findByTestId('ws-modele-4')
      return user
    }
    const AVIS = 'Une longue liste se coche sans regarder.'

    it('propose le type « Point à vérifier »', async () => {
      const user = await ouvrir(0)
      const types = screen.getByTestId('ws-modele-4').querySelector('[role="combobox"]')
      types.focus()
      await user.keyboard('{Enter}')
      expect(await screen.findByRole('option', { name: 'Point à vérifier' })).toBeInTheDocument()
    })

    it('ne dit rien à 10 points', async () => {
      await ouvrir(10)
      expect(screen.queryByText(AVIS)).toBeNull()
    })

    it('avertit au-delà de 10 points sans bloquer l\'ajout', async () => {
      await ouvrir(11)
      expect(screen.getByText(AVIS)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Champ/ })).toBeEnabled()
    })
  })
})

describe('SavParametresPage — D1/D18 textes des messages au client', () => {
  const CHAMPS = ['Demande reçue', 'Demande rouverte', 'Rendez-vous posé',
    'Rendez-vous déplacé', 'Rendez-vous annulé']
  const ouvrir = async () => {
    const user = userEvent.setup()
    render(<SavParametresPage />)
    await user.click(screen.getByRole('tab', { name: 'Messages au client' }))
    await screen.findByRole('textbox', { name: 'Demande reçue' })
    return user
  }
  afterEach(() => { droit.modifier = true })

  it('cinq champs vides, la liste des variables, aucun aperçu ni enregistrement seul', async () => {
    await ouvrir()
    for (const nom of CHAMPS) {
      const champ = screen.getByRole('textbox', { name: nom })
      expect(champ).toHaveValue('')
      expect(champ).not.toHaveAttribute('placeholder')
    }
    expect(screen.getByText(/Tant qu’un texte est vide, aucun message n’est proposé\./)).toBeInTheDocument()
    for (const v of ['{reference}', '{date}', '{ancienne_date}', '{societe}', '{lien}']) {
      expect(screen.getByText(v)).toBeInTheDocument()
    }
    expect(screen.queryByText(/Aperçu sur un exemple/)).toBeNull()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('aperçu sur un exemple, puis envoi des cinq textes seuls', async () => {
    await ouvrir()
    fireEvent.change(screen.getByRole('textbox', { name: 'Demande reçue' }),
      { target: { value: 'Reçu : {reference} chez {societe}' } })
    expect(screen.getByText('Reçu : SAV-EXEMPLE chez (votre société)')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/sav/sla-settings/', {
      textes_client: {
        recue: 'Reçu : {reference} chez {societe}', rouverte: '', rdv_pose: '',
        rdv_deplace: '', rdv_annule: '',
      },
    }, { suppressErrorToast: true }))
  })

  it('un refus du serveur (variable inconnue) s’affiche en clair', async () => {
    api.post.mockRejectedValueOnce({ response: { status: 400,
      data: { textes_client: ['« recue » : variable inconnue {prenom}.'] } } })
    await ouvrir()
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('variable inconnue {prenom}')
  })

  it('lecture impossible : pas de formulaire vide qui écraserait les textes', async () => {
    api.get.mockRejectedValueOnce(new Error('panne'))
    const user = userEvent.setup()
    render(<SavParametresPage />)
    await user.click(screen.getByRole('tab', { name: 'Messages au client' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull()
  })

  it('sans le droit « Modifier » : lecture seule', async () => {
    droit.modifier = false
    await ouvrir()
    expect(screen.getByRole('textbox', { name: 'Demande reçue' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull()
  })
})

describe('ReglageDelaisMarques — D4', () => {
  it('retrouve les délais d’une marque écrite autrement, une seule clé par marque', async () => {
    savApi.getMarquesParc.mockResolvedValueOnce({ data: ['HUAWEI'] })
    savApi.getSlaSettings.mockResolvedValueOnce({
      data: { delais_garantie_marques: { huawei: { declarer_jours: 10, renvoyer_jours: null } } },
    })
    render(<ReglageDelaisMarques peutModifier />)
    fireEvent.click(await screen.findByRole('button', { name: 'HUAWEI' }))
    expect(screen.getByLabelText(/Déclarer la panne au fabricant/)).toHaveValue(10)
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(savApi.saveSlaSettings).toHaveBeenCalledWith({
      delais_garantie_marques: { HUAWEI: { declarer_jours: 10, renvoyer_jours: null } },
    }))
  })

  it('part de champs vides et enregistre les jours saisis', async () => {
    render(<ReglageDelaisMarques peutModifier />)
    fireEvent.click(await screen.findByRole('button', { name: 'Deye' }))
    const declarer = screen.getByLabelText(/Déclarer la panne au fabricant/)
    expect(declarer).toHaveValue(null)
    expect(screen.getByText('Source : papiers de votre distributeur')).toBeInTheDocument()
    fireEvent.change(declarer, { target: { value: '30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(savApi.saveSlaSettings).toHaveBeenCalledWith({
      delais_garantie_marques: { Deye: { declarer_jours: 30, renvoyer_jours: null } },
    }))
  })
})
