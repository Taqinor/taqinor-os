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
vi.mock('../../features/parametres/useCanModifierParametres', () => ({
  useCanModifierParametres: () => true,
  default: () => true,
}))

import savApi from '../../api/savApi'
import api from '../../api/axios'
import SavParametresPage from './SavParametresPage'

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
