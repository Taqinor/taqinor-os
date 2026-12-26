import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Compteur } from './Pieces'
import { libre, quantite } from './mots'

function Essai() {
  const [v, setV] = useState(5)
  return <><Compteur valeur={v} onChange={setV} libelle="Quantité" /><output>{JSON.stringify(v)}</output></>
}
const taper = (value) => fireEvent.change(screen.getByRole('textbox', { name: 'Quantité' }), { target: { value } })

describe('Compteur', () => {
  it('« 2,5 » ne devient jamais 25 : refusé en clair, rien à envoyer', () => {
    render(<Essai />)
    taper('2,5')
    expect(screen.getByRole('textbox')).toHaveValue('2,5')
    expect(screen.getByRole('alert')).toHaveTextContent('Un nombre entier seulement')
    expect(screen.getByText('""')).toBeInTheDocument()
    taper('25')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('25')).toBeInTheDocument()
  })
  it('compte de un en un et ne descend pas sous le minimum', () => {
    render(<Essai />)
    fireEvent.click(screen.getByRole('button', { name: 'Un de plus' }))
    expect(screen.getByText('6')).toBeInTheDocument()
    taper('0')
    expect(screen.getByRole('button', { name: 'Un de moins' })).toBeDisabled()
  })
})

describe('mots', () => {
  it('un disponible négatif se dit 0 et un manque', () => {
    expect(libre(-2)).toEqual({ disponible: 0, manque: 2 })
    expect(libre(null)).toEqual({ disponible: null, manque: 0 })
    expect(quantite(640, 'm')).toBe('640 m')
    expect(quantite(null)).toBeNull()
  })
})
