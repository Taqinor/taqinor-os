/* Nouveau fichier car : KanbanView.test.jsx (déjà regardé) monte LeadCard pour
   des signaux précis (stagnation, SLA, PII, devis auto, relance) et
   KanbanView ne câble pas « Archiver » ; aucun fichier de test ne fige le rendu
   de la carte seule : identité, téléphone, ouverture et menu complet. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import LeadCard from './LeadCard'
import { NEW_STAGE, CONTACTED_STAGE } from '../../../../features/crm/stages'

afterEach(() => { cleanup() })

const fiche = (over = {}) => ({
  id: 7, nom: 'Golf', prenom: 'Hotel', societe: 'Société Inventée',
  stage: CONTACTED_STAGE, stage_since_days: 1, devis: [], ...over,
})
const rappels = () => ({
  onOpen: vi.fn(), onPlanifierRelance: vi.fn(), onAutoQuote: vi.fn(),
  onMarkPerdu: vi.fn(), onArchive: vi.fn(),
})
const monter = (lead, props = {}) => render(<LeadCard lead={lead} users={[]} {...props} />)
async function ouvrirMenu(user) {
  await user.click(screen.getByRole('button', { name: /^Actions du lead / }))
  return screen.findAllByRole('menuitem')
}
const libelles = (items) => items.map((i) => i.textContent.trim())

describe('LeadCard — identité et ouverture', () => {
  it('nom puis prénom, société à côté', () => {
    monter(fiche())
    expect(screen.getByText('Golf Hotel')).toBeInTheDocument()
    expect(screen.getByText('Société Inventée')).toBeInTheDocument()
  })

  it('sans nom : la société tient lieu de nom, une seule fois', () => {
    monter(fiche({ nom: '', prenom: '' }))
    expect(screen.getAllByText('Société Inventée')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Actions du lead Société Inventée' })).toBeInTheDocument()
  })

  it('un clic sur la carte ouvre la fiche', async () => {
    const user = userEvent.setup()
    const r = rappels()
    const lead = fiche()
    monter(lead, r)
    await user.click(screen.getByText('Golf Hotel'))
    expect(r.onOpen).toHaveBeenCalledWith(lead)
  })
})

describe('LeadCard — téléphone', () => {
  it('lien tel: nettoyé, qui n’ouvre pas la fiche', async () => {
    const user = userEvent.setup()
    const r = rappels()
    monter(fiche({ telephone: '+212 6 00-00-00-00' }), r)
    const lien = screen.getByRole('link', { name: 'Appeler Golf Hotel' })
    expect(lien).toHaveAttribute('href', 'tel:+212600000000')
    await user.click(lien)
    expect(r.onOpen).not.toHaveBeenCalled()
  })

  it('sans numéro : aucun lien d’appel', () => {
    monter(fiche({ telephone: '' }))
    expect(screen.queryByRole('link', { name: /^Appeler/ })).toBeNull()
  })
})

describe('LeadCard — menu de la carte', () => {
  const pret = { devis_auto: { pret: true } }

  it('tous les gestes, dans cet ordre', async () => {
    const user = userEvent.setup()
    monter(fiche(pret), rappels())
    expect(libelles(await ouvrirMenu(user))).toEqual([
      'Ouvrir', 'Planifier une relance', 'Devis auto', '✗ Marquer perdu', 'Archiver',
    ])
  })

  it.each([
    ['Ouvrir', 'onOpen'],
    ['Planifier une relance', 'onPlanifierRelance'],
    ['Devis auto', 'onAutoQuote'],
    ['Archiver', 'onArchive'],
  ])('« %s » appelle son rappel avec la fiche', async (libelle, rappel) => {
    const user = userEvent.setup()
    const r = rappels()
    const lead = fiche(pret)
    monter(lead, r)
    await ouvrirMenu(user)
    await user.click(screen.getByRole('menuitem', { name: libelle }))
    expect(r[rappel]).toHaveBeenCalledWith(lead)
    for (const [nom, f] of Object.entries(r)) if (nom !== rappel) expect(f).not.toHaveBeenCalled()
  })

  it('« Marquer perdu » ouvre le choix du motif sans rien écrire encore', async () => {
    const user = userEvent.setup()
    const r = rappels()
    monter(fiche(), r)
    await ouvrirMenu(user)
    fireEvent.click(screen.getByRole('menuitem', { name: '✗ Marquer perdu' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    expect(r.onMarkPerdu).not.toHaveBeenCalled()
  })

  it('fiche perdue : plus de « Marquer perdu » ; rappel absent : geste absent', async () => {
    const user = userEvent.setup()
    monter(fiche({ stage: NEW_STAGE, perdu: true, statut: 'perdu' }),
      { onOpen: vi.fn(), onMarkPerdu: vi.fn() })
    expect(libelles(await ouvrirMenu(user))).toEqual(['Ouvrir'])
  })
})
