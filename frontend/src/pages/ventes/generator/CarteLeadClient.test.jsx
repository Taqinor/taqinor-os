import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, renderHook, act } from '@testing-library/react'
import CarteLeadClient from './CarteLeadClient'
import { useSaisiesSansLead } from './hooks/useVilleSansLead'

afterEach(cleanup)

const rendre = (props) => render(
  <CarteLeadClient
    clients={[]} saving={false} errors={{}} editDevis={{ client_nom: 'Client Essai' }}
    leadId="" clientId="5" leadsListe={[]} selectedLead={null} selectedClient={null}
    champVille={{ refus: null, value: 'Agadir', onChange: () => {}, phase: 'triphase', onPhase: () => {} }}
    {...props}
  />,
)

describe('R11-20 — devis SANS lead rouvert', () => {
  it('« Ville » et « Phases du compteur » restent à l\'écran avec un editId', () => {
    rendre({ editId: 77 })
    expect(screen.getByText('Ville')).toBeTruthy()
    expect(screen.getByText('Phases du compteur')).toBeTruthy()
  })

  it('devis avec lead : aucun des deux champs', () => {
    rendre({ editId: 77, leadId: '12' })
    expect(screen.queryByText('Ville')).toBeNull()
    expect(screen.queryByText('Phases du compteur')).toBeNull()
  })

  it('une valeur vidée à la main est signalée, pas une valeur jamais saisie', () => {
    const { result } = renderHook(() => useSaisiesSansLead('5', { client: '5', ville: 'Agadir', phase: 'triphase' }))
    expect([result.current.villeVidee, result.current.phaseVidee]).toEqual([false, false])
    act(() => result.current.setVille(''))
    act(() => result.current.setPhase(''))
    expect([result.current.ville, result.current.villeVidee]).toEqual(['', true])
    expect([result.current.phase, result.current.phaseVidee]).toEqual(['', true])
  })
})
