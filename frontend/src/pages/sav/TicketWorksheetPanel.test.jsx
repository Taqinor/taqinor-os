import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/* WIR119 — Panneau de feuille de maintenance (worksheet) sur le ticket. */

const sav = vi.hoisted(() => ({
  getTicketWorksheet: vi.fn(),
  creerTicketWorksheet: vi.fn(() => Promise.resolve({ data: {} })),
  updateTicketWorksheet: vi.fn(),
  getWorksheetModeles: vi.fn(() => Promise.resolve({ data: [] })),
  getSlaSettings: vi.fn(() => Promise.resolve({ data: {} })),
}))
vi.mock('../../api/savApi', () => ({ default: sav }))

/* APX31 — ce panneau a rejoint le kit : le <select> natif du choix de modele est
   devenu un Radix Select, que jsdom n'ouvre pas de facon fiable (portail +
   pointer events). Pattern etabli du depot (paie/PaieDeclarations.test.jsx,
   monitoring/ClientPortalPage.test.jsx) : on remplace les primitives Select par
   un <select> natif pour piloter le choix ; tout le reste de `../../ui` reste
   REEL, donc le test continue de valider le vrai panneau. */
vi.mock('../../ui', async (importActual) => (await import('../../test/selectNatif'))
  .avecSelectNatifSimple(await importActual(), { role: 'combobox', label: 'Modèle' }))

import TicketWorksheetPanel from './TicketWorksheetPanel'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const notFound = (detail) => Promise.reject({ response: { status: 404, data: { detail } } })

describe('TicketWorksheetPanel (WIR119)', () => {
  it('affiche une note d\'activation quand la fonctionnalité est désactivée', async () => {
    // ENF50 — fonction éteinte sur un ticket existant : 409 (état), plus 404.
    sav.getTicketWorksheet.mockReturnValue(Promise.reject({ response: { status: 409, data: { detail: 'Feuilles de maintenance non activées pour cette société.' } } }))
    render(<TicketWorksheetPanel ticketId={1} />)
    expect(await screen.findByText(/ne sont pas activées/)).toBeInTheDocument()
  })

  it('propose la création depuis un modèle quand aucune feuille n\'existe', async () => {
    sav.getTicketWorksheet.mockReturnValue(notFound('Aucune feuille sur ce ticket.'))
    sav.getWorksheetModeles.mockResolvedValue({ data: [{ id: 3, nom: 'Visite PV', actif: true, champs: [] }] })
    const user = userEvent.setup()
    render(<TicketWorksheetPanel ticketId={1} />)
    await screen.findByText('Modèle')
    await user.selectOptions(screen.getByLabelText('Modèle'), '3')
    await user.click(screen.getByRole('button', { name: 'Créer la feuille' }))
    await waitFor(() => expect(sav.creerTicketWorksheet).toHaveBeenCalledWith(1, 3))
  })

  it('remplit une feuille existante et la marque complétée', async () => {
    sav.getTicketWorksheet.mockResolvedValue({
      data: {
        id: 8, ticket: 1, modele: 3, modele_nom: 'Visite PV',
        valeurs: {}, complete: false, champs_requis_manquants: ['pression'],
      },
    })
    sav.getWorksheetModeles.mockResolvedValue({
      data: [{ id: 3, nom: 'Visite PV', actif: true, champs: [
        { cle: 'pression', libelle: 'Pression', type: 'nombre', requis: true },
      ] }],
    })
    sav.updateTicketWorksheet.mockResolvedValue({
      data: { id: 8, modele: 3, modele_nom: 'Visite PV', valeurs: { pression: '5' }, complete: true, champs_requis_manquants: [] },
    })
    const user = userEvent.setup()
    render(<TicketWorksheetPanel ticketId={1} />)
    const input = await screen.findByLabelText(/Pression/)
    await user.type(input, '5')
    await user.click(screen.getByRole('button', { name: 'Marquer complétée' }))
    await waitFor(() => expect(sav.updateTicketWorksheet).toHaveBeenCalledWith(
      1, expect.objectContaining({ valeurs: { pression: '5' }, complete: true })))
    expect(await screen.findByText('Complétée')).toBeInTheDocument()
  })

  const feuille = (valeurs, plus = {}) => ({ data: { id: 8, ticket: 1, modele: 3, modele_nom: 'Visite PV',
    valeurs, complete: false, champs_requis_manquants: [], ...plus } })
  const MASQUE = 'Nacelle (montant réservé au bureau)'
  const ouvrir = async () => {
    sav.getTicketWorksheet.mockResolvedValue(feuille({ consigne: MASQUE, pression: '4' }))
    sav.getWorksheetModeles.mockResolvedValue({ data: [{ id: 3, nom: 'Visite PV', actif: true, champs: [
      { cle: 'consigne', libelle: 'Consigne', type: 'texte' },
      { cle: 'pression', libelle: 'Pression', type: 'nombre' },
    ] }] })
    render(<TicketWorksheetPanel ticketId={1} />)
    return screen.findByLabelText('Consigne')
  }

  it.each([
    ['Enregistrer', { valeurs: { pression: '5' } }],
    ['Marquer complétée', { valeurs: { pression: '5' }, complete: true }],
  ])('%s : seule la valeur changée part', async (bouton, charge) => {
    sav.updateTicketWorksheet.mockResolvedValue(feuille({ consigne: MASQUE, pression: '5' }))
    const user = userEvent.setup()
    await ouvrir()
    await user.clear(screen.getByLabelText('Pression'))
    await user.type(screen.getByLabelText('Pression'), '5')
    await user.click(screen.getByRole('button', { name: bouton }))
    await waitFor(() => expect(sav.updateTicketWorksheet).toHaveBeenCalledWith(1, charge))
  })

  it.each(['consigne', 'valeurs.consigne'])('champ « %s » laissé intact par le serveur : dit près du champ, valeur servie remise', async (champ) => {
    sav.updateTicketWorksheet.mockResolvedValue(feuille({ consigne: MASQUE, pression: '4' },
      { champs_ignores: [{ champ, motif: 'montant_reserve_au_bureau' }] }))
    const user = userEvent.setup()
    const consigne = await ouvrir()
    await user.type(consigne, ' bis')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    const avis = await screen.findByText("Ce texte contient un montant réservé au bureau : il n'a pas été modifié. Le reste est enregistré.")
    expect(consigne.parentElement).toContainElement(avis)
    expect(consigne).toHaveValue(MASQUE)
  })

  it('ERR-QAH-SAV-WORKSHEET-PROBE-404 — fonctionnalité OFF : aucune requête worksheet', async () => {
    sav.getSlaSettings.mockResolvedValueOnce({ data: { worksheets_maintenance_actifs: false } })
    render(<TicketWorksheetPanel ticketId={1} />)
    expect(await screen.findByText(/ne sont pas activées/)).toBeInTheDocument()
    expect(sav.getTicketWorksheet).not.toHaveBeenCalled()
  })
})
