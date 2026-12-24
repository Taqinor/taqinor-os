// ACHT1529 — valider une intervention est réservé au bureau : l'écran n'offre « Validée »
// que si le serveur sert `peut_valider` vrai, et affiche en clair un refus reçu quand même.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import InterventionsPage from './InterventionsPage'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

const { erreur, dnd } = vi.hoisted(() => ({ erreur: vi.fn(), dnd: { fin: null, cartes: {} } }))
vi.mock('../../api/installationsApi', () => ({
  default: {
    getInterventions: vi.fn(),
    getIntervention: vi.fn(),
    updateIntervention: vi.fn(),
    getInterventionHistorique: vi.fn(),
  },
}))
vi.mock('../../hooks/useHasPermission', async (importOriginal) => ({
  ...(await importOriginal()), useCanListAssignableUsers: () => true,
}))
vi.mock('../../api/crmApi', () => ({ default: { getAssignableUsers: vi.fn() } }))
// Radix Select ne s'ouvre pas sous jsdom : <select> natif, à la source (fiche ET items partagés).
vi.mock('../../ui/Select', async (importActual) => (
  (await import('../../test/selectNatif')).avecSelectNatif(await importActual())
))
vi.mock('../../ui', async (importActual) => ({
  ...(await importActual()), toast: Object.assign(vi.fn(), { success: vi.fn(), error: erreur }),
}))
// Le glisser réel ne se joue pas sous jsdom : on garde la fin de geste et l'état de chaque carte.
vi.mock('@dnd-kit/core', async (importOriginal) => {
  const orig = await importOriginal()
  return {
    ...orig,
    DndContext: (props) => { dnd.fin = props.onDragEnd; return <orig.DndContext {...props} /> },
    useDraggable: (o) => { dnd.cartes[o.id] = o; return orig.useDraggable(o) },
  }
})

import installationsApi from '../../api/installationsApi'
import crmApi from '../../api/crmApi'

const REFUS = 'Refus du serveur, dit en clair.'
const interv = (plus) => ({
  id: 42, installation_reference: 'CH-042', client_nom: 'Client Quarante',
  type_intervention: 'pose', statut: 'sur_site', ...plus,
})
// Les droits tels que le serveur les sert : le Technicien n'en a aucun, le bureau les a tous.
const TECHNICIEN = { peut_valider: false, peut_annuler: false, peut_redater: false }
const BUREAU = { peut_valider: true, peut_annuler: true, peut_redater: true }

const rendre = (item, vue = 'kanban') => {
  localStorage.setItem('taqinor.interventions.view', vue)
  installationsApi.getInterventions.mockResolvedValue({ data: [item] })
  render(
    <MemoryRouter initialEntries={[vue === 'liste' ? `/interventions?id=${item.id}` : '/interventions']}>
      <ConfirmProvider><InterventionsPage /></ConfirmProvider>
    </MemoryRouter>,
  )
}
const NOM_CARTE = 'Changer le statut de Client Quarante'
const valeurs = (select) => within(select).getAllByRole('option').map((o) => o.value).filter(Boolean)
const TERRAIN = ['a_preparer', 'prete', 'en_route', 'sur_site', 'terminee']

beforeEach(() => {
  vi.clearAllMocks()
  dnd.fin = null
  dnd.cartes = {}
  installationsApi.getInterventionHistorique.mockResolvedValue({ data: [] })
  installationsApi.updateIntervention.mockResolvedValue({ data: {} })
  crmApi.getAssignableUsers.mockResolvedValue({ data: [{ id: 5, username: 'karim' }] })
})

describe('InterventionsPage — ACHT1529 « Validée » réservée au bureau', () => {
  it.each([
    ['Technicien', TECHNICIEN, TERRAIN],
    ['clé non servie', {}, TERRAIN],
    ['bureau (responsable, Directeur)', BUREAU, [...TERRAIN, 'validee']],
  ])('%s : statuts offerts sur la carte et dans la fiche', async (_nom, droits, attendus) => {
    rendre(interv(droits))
    expect(valeurs(await screen.findByLabelText(NOM_CARTE))).toEqual(attendus)
    fireEvent.click(screen.getByText('Client Quarante'))
    const fiche = await screen.findByRole('dialog')
    expect(valeurs(within(fiche).getByLabelText('Statut'))).toEqual(attendus)
    expect(within(fiche).queryByRole('button', { name: /Annuler l.intervention/ })).toBeNull()
  })

  it('Technicien : déposer la carte sur « Validée » est refusé en clair, rien ne part', async () => {
    const it42 = interv(TECHNICIEN)
    rendre(it42)
    await screen.findByLabelText(NOM_CARTE)
    dnd.fin({ active: { data: { current: { it: it42 } } }, over: { id: 'validee' } })
    await waitFor(() => expect(erreur).toHaveBeenCalledWith('Seul le bureau valide une intervention.'))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(installationsApi.updateIntervention).not.toHaveBeenCalled()
  })

  it('Technicien : son geste de terrain part toujours', async () => {
    rendre(interv({ ...TECHNICIEN, statut: 'prete' }))
    fireEvent.change(await screen.findByLabelText(NOM_CARTE), { target: { value: 'en_route' } })
    await waitFor(() => expect(installationsApi.updateIntervention).toHaveBeenCalledWith(
      42, { statut: 'en_route' }, { suppressErrorToast: true }))
  })

  it('Technicien : une intervention validée se lit, sans sélecteur ni glisser', async () => {
    rendre(interv({ ...TECHNICIEN, statut: 'validee' }))
    fireEvent.click(await screen.findByText('Client Quarante'))
    const fiche = await screen.findByRole('dialog')
    expect(within(fiche).queryByLabelText('Statut')).toBeNull()
    expect(within(fiche).getByText('Validée')).toBeInTheDocument()
    expect(screen.queryByLabelText(NOM_CARTE)).toBeNull()
    expect(dnd.cartes[42].disabled).toBe(true)
  })

  it('bureau : une intervention validée garde son sélecteur', async () => {
    rendre(interv({ ...BUREAU, statut: 'validee' }), 'liste')
    const fiche = await screen.findByRole('dialog')
    expect(within(fiche).getByLabelText('Statut')).toHaveValue('validee')
  })
})

describe('InterventionsPage — ACHT1529 refus du serveur affiché en clair', () => {
  beforeEach(() => {
    installationsApi.updateIntervention.mockRejectedValue({ response: { status: 403, data: { detail: REFUS } } })
  })

  it('fiche : la phrase du serveur paraît sous le statut', async () => {
    rendre(interv(TECHNICIEN), 'liste')
    const fiche = await screen.findByRole('dialog')
    fireEvent.change(within(fiche).getByLabelText('Statut'), { target: { value: 'prete' } })
    expect(await within(fiche).findByRole('alert')).toHaveTextContent(REFUS)
  })

  it('carte : la phrase du serveur, pas « Changement de statut impossible »', async () => {
    rendre(interv(TECHNICIEN))
    fireEvent.change(await screen.findByLabelText(NOM_CARTE), { target: { value: 'prete' } })
    await waitFor(() => expect(erreur).toHaveBeenCalledWith(REFUS))
    expect(erreur).toHaveBeenCalledTimes(1)
  })

  it('réaffectation refusée : la phrase du serveur, une seule fois', async () => {
    rendre(interv(TECHNICIEN), 'liste')
    const fiche = await screen.findByRole('dialog')
    fireEvent.change(within(fiche).getByLabelText('Technicien'), { target: { value: '5' } })
    await waitFor(() => expect(erreur).toHaveBeenCalledWith(REFUS))
    expect(erreur).toHaveBeenCalledTimes(1)
  })
})
