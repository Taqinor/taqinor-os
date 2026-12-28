// Nouveau fichier car : composants neufs (signes du suivi, montés par un lot suivant).
import { describe, it, expect, afterEach, vi } from 'vitest'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import PastilleRetard, { SEUIL_RETARD_FORT } from './PastilleRetard'
import SigneEtat from './SigneEtat'
import RondPersonne from './RondPersonne'
import PastilleFiltre from '../relances/PastilleFiltre'

afterEach(cleanup)

describe('Pastille de retard', () => {
  it.each([0, undefined, null])('sans retard (%s) : rien', (jours) => {
    const { container } = render(<PastilleRetard jours={jours} />)
    expect(container).toBeEmptyDOMElement()
  })

  it.each([
    [1, '1 jour ouvré de retard', false],
    [4, '4 jours ouvrés de retard', false],
    [5, '5 jours ouvrés de retard', true],
    [12, '12 jours ouvrés de retard', true],
  ])('%s : « j » à l’écran, nom lu en entier, forte dès le seuil', (jours, nom, fort) => {
    const { container } = render(<PastilleRetard jours={jours} />)
    expect(screen.getByText(`${jours} j`)).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText(nom)).toHaveClass('sr-only')
    expect(container.firstChild.classList.contains('cs-retard--fort')).toBe(fort)
  })

  it('le seuil des vieux retards est de cinq jours ouvrés', () => {
    expect(SEUIL_RETARD_FORT).toBe(5)
  })
})

describe('Signe d’état', () => {
  it.each([
    ['regler', 'à régler'],
    ['surveiller', 'à surveiller'],
    ['ok', 'tout va bien'],
  ])('%s : toujours avec le mot, et sa propre forme', (etat, mot) => {
    render(<SigneEtat etat={etat} />)
    expect(screen.getByText(mot)).toHaveClass(`cs-signe--${etat}`)
  })

  it('un texte précis remplace le mot ; un état inconnu n’écrit rien', () => {
    render(<SigneEtat etat="regler">3 points à voir</SigneEtat>)
    expect(screen.getByText('3 points à voir')).toHaveClass('cs-signe--regler')
    cleanup()
    const { container } = render(<SigneEtat etat="toString" />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('Rond de personne', () => {
  it.each([
    ['Client Test', 'C'],
    ['de Test Client', 'T'],
    ['commerciale.test', 'C'],
    ['زبون', 'ز'],
  ])('%s : une seule initiale %s, nom entier lu', (nom, attendu) => {
    render(<RondPersonne nom={nom} />)
    expect(screen.getByRole('img', { name: nom }).textContent).toBe(attendu)
  })

  it('32 px par défaut, 28 px sur demande (liste d’équipe)', () => {
    render(<RondPersonne nom="Client Test" />)
    expect(screen.getByRole('img')).not.toHaveClass('cs-rond--28')
    cleanup()
    render(<RondPersonne nom="Client Test" taille={28} />)
    expect(screen.getByRole('img')).toHaveClass('cs-rond--28')
  })

  it('sans nom : « ? » en pointillé ; décoratif : non lu', () => {
    render(<RondPersonne />)
    expect(screen.getByRole('img', { name: 'Personne non désignée' })).toHaveClass('cs-rond--vide')
    cleanup()
    render(<RondPersonne nom="Client Test" decoratif />)
    expect(screen.queryByRole('img')).toBeNull()
  })
})

describe('Pastille de filtre', () => {
  it('le compte est à côté du mot, le choix est annoncé, le clic remonte', () => {
    const choisir = vi.fn()
    render(<PastilleFiltre actif compte={0} onClick={choisir}>Appels</PastilleFiltre>)
    const bouton = screen.getByRole('button', { name: /Appels/ })
    expect(bouton).toHaveTextContent('Appels0')
    expect(bouton).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(bouton)
    expect(choisir).toHaveBeenCalledTimes(1)
  })

  it('sans compte servi, aucun chiffre ; non choisie par défaut', () => {
    render(<PastilleFiltre>Tout</PastilleFiltre>)
    expect(screen.getByRole('button', { name: 'Tout' })).toHaveAttribute('aria-pressed', 'false')
  })
})
