import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* XPLT23 — Onglet « Confidentialité » : registre des traitements CNDP (CRUD)
   + demandes de personnes concernées (soumission/suivi), réservé
   admin/responsable. */

const {
  listRegistre, createRegistre, exportCsv,
  listDsr, createDsr, traiterDsr,
} = vi.hoisted(() => ({
  listRegistre: vi.fn(() => Promise.resolve({
    data: [{ id: 1, code: 'leads_clients', finalite: 'Gestion des prospects', base_legale: 'Consentement', actif: true }],
  })),
  createRegistre: vi.fn(() => Promise.resolve({ data: {} })),
  exportCsv: vi.fn(() => Promise.resolve({ data: new Blob(['x']), headers: {} })),
  listDsr: vi.fn(() => Promise.resolve({
    data: [{ id: 5, subject_identifier: 'client@x.ma', kind: 'acces', statut: 'recue' }],
  })),
  createDsr: vi.fn(() => Promise.resolve({ data: {} })),
  traiterDsr: vi.fn(() => Promise.resolve({ data: {} })),
}))

vi.mock('../../api/coreApi', () => ({
  default: {
    confidentialite: {
      registreTraitements: {
        list: listRegistre, create: createRegistre, exportCsv,
      },
      dsrRequests: { list: listDsr, create: createDsr, traiter: traiterDsr },
    },
  },
}))

vi.mock('../../api/importApi', () => ({
  downloadBlob: vi.fn(),
  filenameFromResponse: vi.fn(() => 'registre-traitements-cndp.csv'),
}))

/* PACT119 — le bloc « Registre de consentement » consomme
   `/core/consent-records/` directement via l'instance axios. */
const { axiosGet, axiosPost, axiosPatch } = vi.hoisted(() => ({
  axiosGet: vi.fn(() => Promise.resolve({
    data: [{
      id: 3, subject_identifier: 'prospect@x.ma', purpose: 'marketing',
      granted: true, version_texte: 'v1-2026-07', ip_confirmation: '41.10.0.1',
    }],
  })),
  axiosPost: vi.fn(() => Promise.resolve({ data: {} })),
  axiosPatch: vi.fn(() => Promise.resolve({ data: {} })),
}))
vi.mock('../../api/axios', () => ({
  default: { get: axiosGet, post: axiosPost, patch: axiosPatch },
}))

import ConfidentialiteSection from './ConfidentialiteSection'

afterEach(() => { cleanup(); vi.clearAllMocks() })

function renderWithRole(role, auth = { role }) {
  const store = configureStore({ reducer: { auth: (state = auth) => state } })
  return render(<Provider store={store}><ConfidentialiteSection /></Provider>)
}

describe('ConfidentialiteSection (XPLT23)', () => {
  it('un rôle non-admin/responsable voit un accès restreint', async () => {
    renderWithRole('normal')
    expect(await screen.findByText('Accès restreint')).toBeInTheDocument()
    expect(listRegistre).not.toHaveBeenCalled()
  })

  it('liste le registre des traitements et les demandes DSR pour un admin', async () => {
    renderWithRole('admin')

    expect(await screen.findByText('leads_clients')).toBeInTheDocument()
    expect(screen.getByText('Gestion des prospects')).toBeInTheDocument()
    expect(screen.getByText('client@x.ma')).toBeInTheDocument()
    expect(screen.getAllByText('Accès (export)').length).toBeGreaterThan(0)
  })

  it('une ligne du registre ne propose ni interrupteur ni suppression : le serveur les refuse toujours', async () => {
    renderWithRole('admin')
    await screen.findByText('Gestion des prospects')
    expect(screen.queryByRole('switch')).toBeNull()
    expect(screen.queryByRole('button', { name: /supprimer/i })).toBeNull()
  })

  it('montre un 403 DSR comme un refus nommant le droit, pas comme une panne (ERR-APFS-DSR-ECRAN-REFUS-GENERIQUE)', async () => {
    listDsr.mockImplementationOnce(() => Promise.reject({ response: { status: 403 } }))
    renderWithRole('admin')

    expect(await screen.findByText('Accès refusé')).toBeInTheDocument()
    expect(screen.getByText(/dsr_traiter/)).toBeInTheDocument()
    expect(screen.queryByText('Impossible de charger les demandes')).not.toBeInTheDocument()
  })

  it('Commercial responsable sans dsr_traiter : aucune lecture des demandes, refus qui nomme le droit', async () => {
    // ADRG112 — rôle fin au palier responsable, sans le code : la liste n'est
    // jamais demandée (aucun 403 ni erreur console au chargement).
    renderWithRole('responsable', {
      role: 'responsable', role_nom: 'Commercial responsable', permissions: ['crm_voir', 'users_voir'],
    })
    expect(await screen.findByText('Accès refusé')).toBeInTheDocument()
    expect(screen.getByText(/dsr_traiter/)).toBeInTheDocument()
    expect(listDsr).not.toHaveBeenCalled()
  })

  it('Directeur (dsr_traiter) : la liste des demandes est lue et rendue', async () => {
    renderWithRole('admin', { role: 'admin', role_nom: 'Directeur', permissions: ['dsr_traiter'] })
    expect(await screen.findByText('client@x.ma')).toBeInTheDocument()
    expect(listDsr).toHaveBeenCalled()
  })

  it('soumet une nouvelle demande de personne concernée', async () => {
    const user = userEvent.setup()
    renderWithRole('responsable')
    await screen.findByText('client@x.ma')

    // Le placeholder « personne concernée » existe aussi dans le bloc
    // Registre de consentement (PACT119, plus bas dans l'écran) : on prend
    // celui du bloc DSR, rendu en premier (même convention que le test
    // « ajoute un consentement… » plus bas, qui prend le dernier des deux).
    const champsSujet = screen.getAllByPlaceholderText(
      'Email ou téléphone de la personne concernée')
    await user.type(champsSujet[0], 'nouveau@x.ma')
    await user.click(screen.getByRole('button', { name: 'Soumettre' }))

    await waitFor(() => expect(createDsr).toHaveBeenCalledWith({
      subject_identifier: 'nouveau@x.ma', kind: 'acces',
    }))
  })

  it('traite une demande reçue', async () => {
    const user = userEvent.setup()
    renderWithRole('admin')
    await screen.findByText('client@x.ma')

    await user.click(screen.getByRole('button', { name: /Traiter/ }))

    await waitFor(() => expect(traiterDsr).toHaveBeenCalledWith(5))
  })

  it('confirme un effacement avant de le traiter et montre le résultat d\'un accès', async () => {
    // ASOC64 — annuler la confirmation ⇒ aucun POST ; un accès traité montre
    // ses sources et se télécharge en JSON.
    const { downloadBlob } = await import('../../api/importApi')
    listDsr.mockResolvedValueOnce({
      data: [
        { id: 6, subject_identifier: 'efface@x.ma', kind: 'effacement', statut: 'recue' },
        { id: 7, subject_identifier: 'acces@x.ma', kind: 'acces', statut: 'traitee',
          resultat: { crm: { leads: 1 }, ventes: { devis: 2 } } },
      ],
    })
    const confirmer = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const user = userEvent.setup()
    renderWithRole('admin')
    await screen.findByText('efface@x.ma')

    await user.click(screen.getByRole('button', { name: /Traiter/ }))
    expect(confirmer).toHaveBeenCalled()
    expect(traiterDsr).not.toHaveBeenCalled()

    expect(screen.getByTestId('dsr-sources')).toHaveTextContent('crm, ventes')
    await user.click(screen.getByRole('button', { name: /Télécharger \(JSON\)/ }))
    expect(downloadBlob).toHaveBeenCalledWith(
      expect.stringContaining('"crm"'), 'dsr-acces-7.json')
    confirmer.mockRestore()
  })

  it('montre une demande partielle, ses sources en échec et la relance', async () => {
    // ASOC103 — « en_verification » reste traitable ; « partielle » montre ses
    // sources en erreur et « Relancer » POSTe `traiter` puis relit la ligne.
    const partielle = { id: 9, subject_identifier: 'partiel@x.ma', kind: 'effacement',
      statut: 'partielle', resultat: { crm: 1, stock: { erreur: 'stockage indisponible' } } }
    listDsr.mockResolvedValueOnce({ data: [
      { id: 8, subject_identifier: 'verif@x.ma', kind: 'acces', statut: 'en_verification' }, partielle,
    ] }).mockResolvedValueOnce({ data: [{ ...partielle, statut: 'traitee', resultat: { crm: 1, stock: 2 } }] })
    const user = userEvent.setup()
    renderWithRole('admin')
    await screen.findByText('partiel@x.ma')

    expect(screen.getByText("En vérification d'identité")).toBeInTheDocument()
    expect(screen.getByText('Partiellement traitée')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Traiter/ })).toBeInTheDocument()
    expect(screen.getByTestId('dsr-echecs')).toHaveTextContent('Sources en échec : stock — stockage indisponible')

    await user.click(screen.getByRole('button', { name: /Relancer/ }))
    await waitFor(() => expect(traiterDsr).toHaveBeenCalledWith(9))
    expect(await screen.findByText('Traitée')).toBeInTheDocument()
  })

  it('liste les consentements par sujet et finalité avec leur statut (PACT119)', async () => {
    renderWithRole('admin')

    expect(await screen.findByText('prospect@x.ma')).toBeInTheDocument()
    expect(axiosGet).toHaveBeenCalledWith('/core/consent-records/', { params: { page: 1 } })
    const ligne = screen.getByTestId('consent-row')
    expect(ligne).toHaveTextContent('marketing')
    expect(ligne).toHaveTextContent('Donné')
    expect(ligne).toHaveTextContent('v1-2026-07')
  })

  it('ajoute un consentement sans jamais envoyer company (PACT119)', async () => {
    const user = userEvent.setup()
    renderWithRole('admin')
    await screen.findByText('prospect@x.ma')

    await user.type(
      screen.getByPlaceholderText('Finalité (ex. marketing)'), 'whatsapp')
    // Le champ « personne concernée » existe aussi dans le bloc DSR : on prend
    // celui du formulaire de consentement (le second rendu).
    const champsSujet = screen.getAllByPlaceholderText(
      'Email ou téléphone de la personne concernée')
    await user.type(champsSujet[champsSujet.length - 1], 'nouveau@x.ma')
    await user.click(screen.getByRole('button', { name: /Enregistrer le consentement/ }))

    await waitFor(() => expect(axiosPost).toHaveBeenCalledWith(
      '/core/consent-records/',
      { subject_identifier: 'nouveau@x.ma', purpose: 'whatsapp', granted: true, version_texte: '' },
    ))
    expect(Object.keys(axiosPost.mock.calls[0][1])).not.toContain('company')
  })

  it('révoque un consentement au lieu de le supprimer (PACT119)', async () => {
    const user = userEvent.setup()
    renderWithRole('admin')
    await screen.findByText('prospect@x.ma')

    await user.click(screen.getByRole('button', { name: 'Révoquer' }))

    await waitFor(() => expect(axiosPatch).toHaveBeenCalledWith(
      '/core/consent-records/3/', { granted: false }))
  })

  it('exporte le registre en CSV', async () => {
    const user = userEvent.setup()
    renderWithRole('admin')
    await screen.findByText('leads_clients')

    await user.click(screen.getByRole('button', { name: /Exporter en CSV/ }))

    await waitFor(() => expect(exportCsv).toHaveBeenCalled())
  })

  it('ADRG84 — le consentement de benchmarking ne s\u2019écrit qu\u2019avec parametres_modifier', async () => {
    renderWithRole('responsable', { role: 'responsable', role_nom: 'Commercial responsable',
      permissions: ['parametres_voir', 'users_voir', 'crm_voir', 'crm_modifier'] })
    const caseCR = await screen.findByRole('checkbox', { name: 'Consentir au benchmarking anonymisé' })
    await waitFor(() => expect(caseCR).toBeDisabled())
    cleanup()
    renderWithRole('admin', { role: 'admin', role_nom: 'Directeur',
      permissions: ['parametres_voir', 'parametres_modifier', 'roles_gerer'] })
    const caseDir = await screen.findByRole('checkbox', { name: 'Consentir au benchmarking anonymisé' })
    await waitFor(() => expect(caseDir).not.toBeDisabled())
  })
})
