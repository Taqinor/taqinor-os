// Nouveau fichier car : le champ « Ville » du devis sans lead (R11-20) n'a encore aucun module de test.
import { describe, it, expect, vi } from 'vitest'
import { render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import ChampVilleSansLead from './ChampVilleSansLead'
import { corpsApercuConception } from './hooks/useConceptionEcran'
import { useVilleSansLead } from './hooks/useVilleSansLead'

const refus = {
  champ: 'ville', villes: ['Casablanca', 'Rabat'],
  message: 'Ville inconnue du moteur : choisissez la ville dans le champ « Ville » du devis.',
}

describe('R11-20 — la ville d’un devis sans lead', () => {
  it('le refus de ville fait apparaître le champ « Ville », qu’il nomme ; la saisie reste affichée ensuite', async () => {
    const onChange = vi.fn()
    const { rerender } = render(<ChampVilleSansLead refus={refus} value="" onChange={onChange} />)
    expect(screen.getByText(refus.message)).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('Ville'))
    await userEvent.click(await screen.findByRole('option', { name: 'Rabat' }))
    expect(onChange).toHaveBeenCalledWith('Rabat')
    rerender(<ChampVilleSansLead refus={null} value="Rabat" onChange={onChange} />)
    expect(screen.getByLabelText('Ville')).toHaveTextContent('Rabat')
    expect(screen.queryByText(refus.message)).toBeNull()
  })

  it('sans refus de ville, aucun champ', () => {
    render(<ChampVilleSansLead refus={{ champ: 'facture_hiver' }} value="" onChange={() => {}} />)
    expect(screen.queryByLabelText('Ville')).toBeNull()
  })

  it('l’aperçu sans lead part avec le client choisi et la ville saisie ; avec un lead, ni l’un ni l’autre', () => {
    const base = { modeInstallation: 'residentiel', fHiver: '1234.5', clientId: '12', ville: 'Rabat' }
    expect(corpsApercuConception(base)).toMatchObject({
      client: 12, entrees: { facture_hiver: '1234.5', ville: 'Rabat', type_installation: 'residentiel' },
    })
    const avecLead = corpsApercuConception({ ...base, leadId: '7' })
    expect(avecLead.client).toBeUndefined()
    expect(avecLead.entrees.ville).toBeUndefined()
    expect(corpsApercuConception({ modeInstallation: 'residentiel', clientId: '12', ville: 'Rabat' })).toBeNull()
  })

  it('la ville saisie ne suit pas un autre client', () => {
    const { result, rerender } = renderHook((id) => useVilleSansLead(id), { initialProps: '1' })
    result.current[1]('Rabat')
    rerender('1')
    expect(result.current[0]).toBe('Rabat')
    rerender('2')
    expect(result.current[0]).toBe('')
  })
})
