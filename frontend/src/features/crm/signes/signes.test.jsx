// Nouveau fichier car : les signes communs de la maquette sont des composants neufs
// (features/crm/signes/), sans test existant à étendre.
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import PastilleRetard, { SEUIL_RETARD_FORT } from './PastilleRetard'
import RondPersonne, { Responsable } from './RondPersonne'
describe('PastilleRetard', () => {
  it.each([0, -1, -7, null, undefined, 1.5, 4.5, NaN, '3'])('ne montre rien à %s', (jours) => {
    const { container } = render(<PastilleRetard jours={jours} />)
    expect(container).toBeEmptyDOMElement()
  })

  it.each([
    [1, false, 'En retard de 1 jour ouvré'],
    [4, false, 'En retard de 4 jours ouvrés'],
    [5, true, 'En retard de 5 jours ouvrés'],
    [12, true, 'En retard de 12 jours ouvrés'],
  ])('%s jours : chiffre du serveur, soutenue = %s', (jours, fort, phrase) => {
    render(<PastilleRetard jours={jours} />)
    const pastille = screen.getByTitle(phrase)
    expect(screen.getByText(`${jours} j`)).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText(phrase)).toHaveClass('sr-only')
    expect(pastille.classList.contains('sg-jr-fort')).toBe(fort)
  })

  it('le seuil est de 5 jours ouvrés', () => {
    expect(SEUIL_RETARD_FORT).toBe(5)
  })
})

// Contraste WCAG et teinte (degrés) d'une couleur `#rrggbb`.
const canaux = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
const clarte = (hex) => canaux(hex)
  .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  .reduce((somme, c, i) => somme + c * [0.2126, 0.7152, 0.0722][i], 0)
const contraste = (a, b) => (Math.max(clarte(a), clarte(b)) + 0.05) / (Math.min(clarte(a), clarte(b)) + 0.05)
const teinte = (hex) => {
  const [r, v, b] = canaux(hex)
  const max = Math.max(r, v, b)
  const d = max - Math.min(r, v, b)
  if (!d) return null
  let h = (r - v) / d + 4
  if (max === r) h = ((v - b) / d) % 6
  else if (max === v) h = (b - r) / d + 2
  return (h * 60 + 360) % 360
}

describe('RondPersonne', () => {
  const couleurs = (nom) => {
    const { container, unmount } = render(<RondPersonne nom={nom} />)
    const { background, color } = container.firstChild.style
    unmount()
    return `${background}|${color}`
  }

  const paires = () => new Set(['Ab', 'Ac', 'Ad', 'Ae', 'Af', 'Ag', 'Ah', 'Ai', 'Aj', 'Ak', 'Al', 'Am'].map(couleurs))
  const enHex = (rgb) => `#${rgb.match(/\d+/g).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`

  it('le même nom rend la même paire de couleurs', () => {
    expect(couleurs('Yasmine Exemple')).toBe(couleurs('Yasmine Exemple'))
    expect(paires().size).toBeGreaterThan(1)
  })

  it('six paires au plus, lisibles à 4,5 pour 1, ni rouge du retard ni vert de « gagné »', () => {
    expect(paires().size).toBeLessThanOrEqual(6)
    paires().forEach((paire) => {
      const [fond, texte] = paire.split('|').map(enHex)
      expect(contraste(fond, texte)).toBeGreaterThanOrEqual(4.5)
      for (const t of [teinte(fond), teinte(texte)]) {
        expect(t > 22 && t < 345).toBe(true)
        expect(t > 90 && t < 180).toBe(false)
      }
    })
  })

  it('écrit les initiales des lettres, le nom au survol et au lecteur d’écran', () => {
    render(<RondPersonne nom="Omar (Démonstration)" />)
    const rond = screen.getByRole('img', { name: 'Omar (Démonstration)' })
    expect(rond.textContent).toBe('O')
    expect(rond).toHaveAttribute('title', 'Omar (Démonstration)')
  })

  it.each([
    ['de la Tour Fatima', 'TF'],
    ['عميل تجريبي', 'ع'],
  ])('« %s » : initiales selon la règle commune, « %s »', (nom, attendu) => {
    const { container } = render(<RondPersonne nom={nom} />)
    expect(container.firstChild).toHaveTextContent(attendu, { normalizeWhitespace: true })
    expect(container.firstChild.textContent).toBe(attendu)
  })

  it.each([[1, 'T'], [2, 'TF']])('lettres = %s : « %s »', (lettres, attendu) => {
    const { container } = render(<RondPersonne nom="de la Tour Fatima" lettres={lettres} />)
    expect(container.firstChild.textContent).toBe(attendu)
  })

  it('compte arrêté : rond grisé, « compte inactif » dit en plus du nom', () => {
    render(<RondPersonne nom="Salma Fictive" arrete />)
    const rond = screen.getByRole('img', { name: 'Salma Fictive, compte inactif' })
    expect(rond).toHaveClass('sg-rond-arrete')
    expect(rond).toHaveAttribute('title', 'Salma Fictive, compte inactif')
    expect(rond.style.background).toBe('')
  })

  it('compte arrêté et nom écrit à côté : « compte inactif » reste dit', () => {
    render(<RondPersonne nom="Salma Fictive" arrete muet />)
    expect(screen.getByRole('img', { name: 'compte inactif' })).toHaveClass('sg-rond-arrete')
  })

  it.each(['', '   ', null, undefined])('personne non désignée (%s) : rond pointillé « ? »', (nom) => {
    render(<RondPersonne nom={nom} />)
    const rond = screen.getByRole('img', { name: 'Personne non désignée' })
    expect(rond).toHaveClass('sg-rond-vide')
    expect(rond).toHaveAttribute('title', 'Personne non désignée')
    expect(rond.textContent).toBe('?')
    expect(rond.style.background).toBe('')
  })

  it.each([24, 26, 28, 32, 40])('taille %s : diamètre en px', (taille) => {
    const { container } = render(<RondPersonne nom="Salma Fictive" taille={taille} />)
    expect(container.firstChild.style.width).toBe(`${taille}px`)
    expect(container.firstChild.style.height).toBe(`${taille}px`)
  })

  it('se tait quand le nom est déjà écrit à côté', () => {
    const { container } = render(<RondPersonne nom="Salma Fictive" muet />)
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('Responsable', () => {
  const rond = (moi) => {
    const { container, unmount } = render(<Responsable nom="compte.un" moi={moi} />)
    const classes = [...container.querySelector('.sg-rond').classList]
    unmount()
    return classes
  }

  it('le même responsable est « moi » pour un compte, pâle pour l’autre', () => {
    expect(rond('compte.un')).toContain('sg-rond-moi')
    expect(rond('compte.deux')).toContain('sg-rond-autre')
    expect(rond(undefined)).toContain('sg-rond-autre')
  })

  it('écrit le nom à côté du rond et au survol', () => {
    render(<Responsable nom="compte.un" moi="compte.deux" />)
    expect(screen.getByText('compte.un')).toHaveClass('sg-resp-nom')
    expect(screen.getByTitle('compte.un')).toBeInTheDocument()
  })

  it.each([null, '', undefined])('sans responsable (%s), le dit en toutes lettres', (nom) => {
    render(<Responsable nom={nom} moi="compte.un" />)
    expect(screen.getByText('Sans responsable')).not.toHaveClass('sg-resp-nom')
    // La feuille du tableau l'écrit sur deux lignes : jamais coupé.
    expect(screen.getByText('Sans responsable')).toHaveClass('sg-resp-aucun')
  })
})
