// Nouveau fichier car : le format des valeurs des groupes ouverts, avec les API des devis simulées pour tout le
// fichier.
// « Le reste de la fiche » comme la table de la maquette : une date et un montant se lisent
// en clair (le champ reste celui du navigateur, montré à la saisie), un vide dit
// « + Ajouter », et des devis envoyés non lus disent « Non chargé », jamais une liste vide.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { initState } from './draftCore'
import SectionPipeline from './sections/SectionPipeline'

vi.mock('../../../api/crmApi', () => ({
  default: {
    getRelanceEtapesLead: vi.fn(() => Promise.resolve({ data: { results: [] } })),
    getCanaux: vi.fn(() => Promise.resolve({ data: [] })),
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
