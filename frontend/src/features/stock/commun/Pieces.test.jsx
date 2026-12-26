import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AttenteBureau, Compteur } from './Pieces'
import useEnvois from './useEnvois'
import { trajet } from '../ecrans/mouvements/journal'
import { libre, nombreDe, quantite, uniteDe } from './mots'

vi.mock('./useEnvois', () => ({ default: vi.fn() }))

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

describe('Compteur, touche « Suivant »', () => {
  it('Entrée fait le geste de l’écran quand il est donné', () => {
    const onEntree = vi.fn()
    render(<Compteur valeur={5} onChange={() => {}} libelle="Quantité" onEntree={onEntree} />)
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' })
    expect(onEntree).toHaveBeenCalledTimes(1)
  })
})

describe('AttenteBureau', () => {
  afterEach(() => useEnvois.mockReset())
  const avec = (etat) => { useEnvois.mockReturnValue({ aEnvoyer: 0, sansReseau: false, refuses: [], ...etat }); render(<AttenteBureau />) }
  it('rien n’attend : rien à l’écran', () => {
    avec({})
    expect(screen.queryByRole('status')).toBeNull()
  })
  it('un geste gardé se dit, sans réseau puis au retour du réseau', () => {
    avec({ aEnvoyer: 1 })
    expect(screen.getByRole('status')).toHaveTextContent('1 à envoyer')
    avec({ sansReseau: true, aEnvoyer: 1 })
    expect(screen.getByText('Sans réseau : gardé sur cet ordinateur')).toBeInTheDocument()
  })
  it('un envoi refusé se compte dans le bandeau et s’ouvre sur sa raison', () => {
    avec({ refuses: [{ cle: 'a', titre: 'Sortie', raison: 'Refusé par le stock.' }] })
    expect(screen.getByText('1 envoi refusé')).toBeInTheDocument()
    expect(screen.getByText('Refusé par le stock.')).toBeInTheDocument()
  })
})

describe('journal', () => {
  it('le motif du serveur se lit sans sigle, le numéro reste', () => {
    expect(trajet({ genre: 'entree', articles: [], note: 'Réception REC-1 (BCF BCF-202612-0004)' })).toBe('Réception REC-1 (commande BCF-202612-0004)')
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
