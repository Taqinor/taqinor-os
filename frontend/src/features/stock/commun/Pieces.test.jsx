import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Compteur } from './Pieces'
import { libre, nombreDe, quantite, uniteDe } from './mots'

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
  it('l’unité d’un produit est unite_stock, jamais l’identifiant `unite`', () => {
    expect(uniteDe({ unite: 3, unite_stock: 'm' })).toBe('m')
    expect(uniteDe({ unite: 3 })).toBe('')
    expect(uniteDe({ unite: 'm' })).toBe('m')
  })
  it.each([
    [72, { nom: 'Panneau Jinko Tiger Neo 710 Wc', nom_court: 'Panneau Jinko 710 Wc' }, '72 panneaux Jinko 710 Wc'],
    [1, { nom: 'Pompe OSP 7,5 CV' }, '1 pompe OSP 7,5 CV'],
    [40, { nom: 'Câble 6 mm² noir', unite: 'm' }, '40 m de câble 6 mm² noir'],
    [3, { nom: 'Jinko Tiger Neo' }, '3 × Jinko Tiger Neo'],
  ])('nombreDe %s %j', (n, article, texte) => expect(nombreDe(n, article)).toBe(texte))
  it('un disponible négatif se dit 0 et un manque', () => {
    expect(libre(-2)).toEqual({ disponible: 0, manque: 2 })
    expect(libre(null)).toEqual({ disponible: null, manque: 0 })
    expect(quantite(640, 'm')).toBe('640 m')
    expect(quantite(null)).toBeNull()
  })
})
