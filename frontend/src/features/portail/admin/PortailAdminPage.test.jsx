import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'

/* BUR-2 — chaque rôle ne voit que les onglets que le serveur lui lit
   (`apps/portail/tests/test_bur_roles.py::test_bur1_ce_que_chaque_role_lit`). */
vi.mock('./ATraiterPortail', () => ({ default: () => 'écran à traiter' }))
vi.mock('./ComptesPortailAdmin', () => ({ default: () => 'écran comptes' }))
vi.mock('./LiensEnvoyesAdmin', () => ({ default: () => 'écran liens' }))
vi.mock('./ActiviteClientsAdmin', () => ({ default: () => 'écran activité' }))
vi.mock('./AcceptationsDevisPortailAdmin', () => ({ default: () => 'écran acceptations' }))
vi.mock('./PaiementsFacturePortailAdmin', () => ({ default: () => 'écran paiements' }))
vi.mock('./DocumentsClientPortailAdmin', () => ({ default: () => 'écran documents' }))
vi.mock('./JalonsChantierPortailAdmin', () => ({ default: () => 'écran jalons' }))
vi.mock('./DemandesTicketPortailAdmin', () => ({ default: () => 'écran demandes' }))
import PortailAdminPage from './PortailAdminPage'

const ouvrir = (auth, onglet = '') => render(
  <Provider store={configureStore({ reducer: { auth: () => auth } })}>
    <MemoryRouter initialEntries={[`/portail/administration${onglet && `?onglet=${onglet}`}`]}><PortailAdminPage /></MemoryRouter>
  </Provider>)
const onglets = () => screen.queryAllByRole('tab').map((t) => t.textContent)
const TOUS = ["À traiter", "Comptes d'accès", 'Liens envoyés', 'Activité des clients', 'Acceptations de devis', 'Paiements de facture',
  'Documents client', 'Jalons de chantier', 'Demandes de ticket']

afterEach(cleanup)

describe('BUR-2 — les onglets suivent les droits', () => {
  it('Directeur : tous', () => {
    ouvrir({ role: 'admin', role_nom: 'Directeur', permissions: [] })
    expect(onglets()).toEqual(TOUS)
  })

  it('Commercial responsable : pas les jalons, même par un lien gardé', () => {
    ouvrir({ role: 'responsable', role_nom: 'Commercial responsable', permissions: ['crm_voir', 'ventes_voir', 'encaisser', 'sav_voir'] }, 'jalons-chantier')
    expect(onglets()).toEqual(TOUS.filter((o) => o !== 'Jalons de chantier'))
    expect(screen.getByText('écran à traiter')).toBeInTheDocument()
  })

  it('Technicien responsable : la page s\'ouvre sur un onglet qui répond', () => {
    ouvrir({ role: 'responsable', role_nom: 'Technicien responsable', permissions: ['installation_voir', 'sav_voir'] })
    expect(onglets()).toEqual(['À traiter', 'Jalons de chantier', 'Demandes de ticket'])
    expect(screen.getByText('écran à traiter')).toBeInTheDocument()
  })

  it('aucun de ces droits (Admin RH) : une phrase, pas des erreurs', () => {
    ouvrir({ role: 'responsable', role_nom: 'Admin RH', permissions: ['rh_voir'] })
    expect(onglets()).toEqual([])
    expect(screen.getByText('Rien à gérer ici avec votre rôle')).toBeInTheDocument()
  })
})
