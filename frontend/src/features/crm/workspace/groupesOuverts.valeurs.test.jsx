// Nouveau fichier car : le format des valeurs des groupes ouverts, avec les API des devis simulées pour tout le
// fichier.
// « Le reste de la fiche » comme la table de la maquette : une date et un montant se lisent
// en clair (le champ reste celui du navigateur, montré à la saisie), un vide dit
// « + Ajouter », et des devis envoyés non lus disent « Non chargé », jamais une liste vide.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { initState } from './draftCore'
import SectionPipeline from './sections/SectionPipeline'
import SectionContact from './sections/SectionContact'
import ChampDecimal from './ChampDecimal'
import { LiensContact } from './PiecesIdentite'

vi.mock('../../../api/crmApi', () => ({
  default: {
    getRelanceEtapesLead: vi.fn(() => Promise.resolve({ data: { results: [] } })),
    getCanaux: vi.fn(() => Promise.resolve({ data: [] })),
    checkDuplicates: vi.fn(() => Promise.resolve({ data: [] })),
    villeStatut: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))
vi.mock('../../../api/ventesApi', () => ({ default: { getDevis: vi.fn() } }))

import ventesApi from '../../../api/ventesApi'

const REF_DATA = { users: [], tagOptions: [], motifOptions: [] }

afterEach(() => { cleanup(); vi.clearAllMocks() })

const rendre = (lead) => render(
  <SectionPipeline
    state={initState({ lead: { id: 77, ...lead }, mode: 'edit' })}
    setField={vi.fn()} errors={{}} refData={REF_DATA}
  />,
)
const lu = (libelle) => screen.getByLabelText(libelle).closest('.lw-lu')
  ?.querySelector('.lw-lu__texte')?.textContent.replace(/\s/g, ' ')

describe('les valeurs des groupes ouverts se lisent formatées', () => {
  it('dates en clair, montant avec séparateur et unité', () => {
    rendre({ date_cloture_prevue: '2027-01-15', relance_date: '2027-03-02', montant_estime: '125000.00' })
    expect(lu('Clôture prévue le')).toBe('15 janvier 2027')
    expect(lu('Relance le')).toBe('2 mars 2027')
    expect(lu('Montant estimé (MAD)')).toBe('125 000 MAD')
  })

  it('vides : « + Ajouter »', () => {
    rendre({})
    expect(lu('Clôture prévue le')).toBe('+ Ajouter')
    expect(lu('Montant estimé (MAD)')).toBe('+ Ajouter')
  })

  it('devis envoyés non lus : « Non chargé », puis « Réessayer » relit', async () => {
    ventesApi.getDevis
      .mockRejectedValueOnce(new Error('réseau'))
      .mockResolvedValue({ data: { results: [{ id: 1, reference: 'DEV-X', statut: 'envoye' }] } })
    rendre({ contact_secondaire_nom: 'Associé' })
    expect(await screen.findByText(/Non chargé : les devis envoyés/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('option', { name: 'DEV-X' })).toBeInTheDocument()
    expect(screen.queryByText(/Non chargé/)).toBeNull()
  })
})

const etat = (lead) => initState({ lead: { id: 77, ...lead }, mode: 'edit' })

describe('les numéros et les décimales se lisent formatés', () => {
  it('téléphone, WhatsApp et lien d\'appel écrits comme le bandeau, la saisie reste brute', () => {
    const lead = { telephone: '212600000000', whatsapp: '0600000001' }
    render(<SectionContact state={etat(lead)} setField={vi.fn()} mode="edit" refData={{ leadId: 77 }} />)
    expect(lu('Téléphone')).toBe('+212 6 00 00 00 00')
    expect(lu('WhatsApp')).toBe('+212 6 00 00 00 01')
    expect(screen.getByLabelText('Téléphone')).toHaveValue('212600000000')
    cleanup()
    render(<LiensContact state={etat(lead)} />)
    expect(screen.getByRole('link', { name: '+212 6 00 00 00 00' })).toHaveAttribute('href', 'tel:212600000000')
  })

  it('décimales du serveur : lues sans zéros inutiles, la saisie garde la valeur', () => {
    render(<><ChampDecimal lu aria-label="A" value="650000.50" onValue={vi.fn()} />
      <ChampDecimal lu aria-label="B" value="2.00" onValue={vi.fn()} />
      <ChampDecimal lu aria-label="C" value="33.589886" onValue={vi.fn()} /></>)
    expect(lu('A')).toBe('650 000,5')
    expect(screen.getByLabelText('A')).toHaveValue('650000.50')
    expect(lu('B')).toBe('2')
    expect(lu('C')).toBe('33.589886')
  })

  it('hors des groupes de la fiche, le champ décimal reste nu (aucun « + Ajouter »)', () => {
    const { container } = render(<ChampDecimal aria-label="D" value="" onValue={vi.fn()} />)
    expect(container.textContent).toBe('')
    expect(container.firstChild).toBe(screen.getByLabelText('D'))
  })
})
