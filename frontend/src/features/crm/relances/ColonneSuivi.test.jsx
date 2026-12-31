import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { mockMatchMedia } from '../../../test/matchMedia'
import DispositionSuivi, { EquipeSuivi } from './ColonneSuivi'
import { FiltresFile, SuiteFile, useFiltreEtTranche } from './FileSuivi'
import PastilleFiltre from './PastilleFiltre'
import LigneSuivi from './LigneSuivi'

/* L5S-134 — la disposition du suivi : large, la colonne « Prochaine action » suit la ligne marquée ;
   étroite, le contrôle et l’équipe passent au-dessus de la file, repliés (L5S-286). */
const LIGNES = [
  { id: 1, lead_nom: 'Client Un', libelle: 'Appel de suivi', canal: 'appel', lead_telephone: '+212 500 000 001', overdue: true, statut: 'a_faire' },
  { id: 2, lead_nom: 'Client Deux', libelle: 'Message après devis', canal: 'whatsapp', lead_whatsapp: '+212 500 000 002', statut: 'a_faire' },
]
const file = (
  <ul>
    {LIGNES.map((l) => (
      <li key={l.id} data-testid="relance-etape-row"><button type="button">Ouvrir {l.id}</button></li>
    ))}
  </ul>
)

const matchMediaDorigine = window.matchMedia
afterEach(() => { window.matchMedia = matchMediaDorigine })

function monter({ large, ...props }) {
  window.matchMedia = matchMediaDorigine
  if (large) mockMatchMedia(true)
  return render(
    <MemoryRouter>
      <DispositionSuivi file={file} lignes={LIGNES} onOuvrirMessage={vi.fn()} {...props} />
    </MemoryRouter>,
  )
}
const colonne = () => document.querySelector('.cs-colonne')

describe('DispositionSuivi', () => {
  it('large : la prochaine action est la première ligne, puis suit la ligne marquée', () => {
    const onOuvrirMessage = vi.fn()
    monter({ large: true, onOuvrirMessage })
    expect(within(colonne()).getByRole('heading', { name: 'Rappeler Client Un' })).toBeInTheDocument()
    expect(within(colonne()).getByText('Appel de suivi')).toBeInTheDocument()
    expect(screen.getAllByTestId('relance-etape-row')[0]).toHaveAttribute('data-marquee', 'oui')

    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir 2' }))
    expect(within(colonne()).getByRole('heading', { name: 'Écrire à Client Deux' })).toBeInTheDocument()
    expect(screen.getAllByTestId('relance-etape-row')[0]).not.toHaveAttribute('data-marquee')

    fireEvent.click(within(colonne()).getByRole('button', { name: 'WhatsApp' }))
    expect(onOuvrirMessage).toHaveBeenCalledWith(LIGNES[1])
  })

  it('large : le numéro masqué et le « ne plus contacter » ne donnent ni numéro ni envoi', () => {
    monter({
      large: true,
      lignes: [{ ...LIGNES[1], lead_pii_masquee: true, lead_ne_plus_contacter: true }],
    })
    expect(within(colonne()).queryByText('+212 500 000 002')).not.toBeInTheDocument()
    expect(within(colonne()).queryByRole('button', { name: 'WhatsApp' })).not.toBeInTheDocument()
  })

  it('large : la file précède la colonne, qui porte le contrôle et l’équipe', () => {
    monter({ large: true, controle: <p>Contrôle servi</p>, equipe: <p>Équipe servie</p> })
    const racine = document.querySelector('.cs-suivi')
    expect(racine).toHaveAttribute('data-disposition', 'large')
    expect(racine.firstElementChild).toHaveClass('cs-file')
    expect(within(colonne()).getByText('Contrôle servi')).toBeInTheDocument()
    expect(within(colonne()).getByText('Équipe servie')).toBeInTheDocument()
  })

  it('L5S-286 étroite : le contrôle et l’équipe AU-DESSUS de la file, repliés sur leur résumé', () => {
    monter({
      large: false, controle: <p>Contrôle servi</p>, equipe: <p>Équipe servie</p>,
      resumeControle: 'À surveiller · 2 en retard', resumeEquipe: '3 personnes',
    })
    expect(colonne()).toBeNull()
    const [bas, piece] = document.querySelector('.cs-suivi').children
    expect(bas).toHaveClass('cs-etages')
    expect(piece).toHaveClass('cs-file')
    expect(document.querySelector('.cs-suivi').children).toHaveLength(2)
    expect(within(bas).getByText('À surveiller · 2 en retard')).toBeVisible()
    expect(within(bas).getByText('3 personnes')).toBeVisible()
    expect(within(bas).getByText('Contrôle servi')).not.toBeVisible()
    expect(within(bas).getByText('Équipe servie')).not.toBeVisible()
    fireEvent.click(within(bas).getByRole('button', { name: /^Contrôle/ }))
    expect(within(bas).getByText('Contrôle servi')).toBeVisible()
    expect(within(bas).getByText('Équipe servie')).not.toBeVisible()
  })

  it('large : une liste filtrée vide garde la prochaine action de la file entière', () => {
    monter({ large: true, lignes: [], entiere: LIGNES })
    expect(within(colonne()).getByRole('heading', { name: 'Rappeler Client Un' })).toBeInTheDocument()
    expect(within(colonne()).queryByText('Rien de prévu')).not.toBeInTheDocument()
  })

  it('large : une file jamais lue ne dit pas « Rien de prévu »', () => {
    monter({ large: true, lignes: [], illisible: true })
    expect(within(colonne()).queryByText('Rien de prévu')).not.toBeInTheDocument()
  })

  it('large : le numéro se lit à la marocaine, le lien d’appel garde le numéro servi', () => {
    window.matchMedia = matchMediaDorigine
    mockMatchMedia(true)
    render(
      <MemoryRouter>
        <DispositionSuivi file={file} lignes={LIGNES} onOuvrirMessage={vi.fn()} />
      </MemoryRouter>,
    )
    const lien = within(colonne()).getByRole('link', { name: /05 00 00 00 01/ })
    expect(lien.getAttribute('href').replace(/\s|%20/g, '')).toBe('tel:+212500000001')
  })

  it('la file dit en pied ce qu’elle sait', () => {
    monter({ large: false })
    expect(screen.getByText('D’après ce que vous notez : l’ERP ne lit pas WhatsApp.')).toBeInTheDocument()
  })
})

/* L5S-136 — filtres et tranches : 50 lignes à l'ouverture, les comptes restent ceux de la liste entière. */
const BEAUCOUP = [
  ...Array.from({ length: 120 }, (_, i) => ({ id: i + 1, canal: 'appel' })),
  { id: 201, canal: 'email' }, { id: 202, canal: 'whatsapp' }, { id: 203, canal: 'appel', est_tache: true },
  { id: 204, canal: 'appel', exemple: true },
]

function Liste() {
  const { filtre, setFiltre, limite, garde, voirSuite } = useFiltreEtTranche('jour')
  const retenues = BEAUCOUP.filter(garde)
  const montrees = retenues.slice(0, limite)
  return (
    <>
      <FiltresFile lignes={BEAUCOUP} actif={filtre} onChoisir={setFiltre} />
      <ul>{montrees.map((l) => <li key={l.id}>{l.id}</li>)}</ul>
      <SuiteFile reste={retenues.length - montrees.length} onSuite={voirSuite} />
    </>
  )
}

describe('EquipeSuivi', () => {
  const rendreEquipe = (props) => render(<MemoryRouter><EquipeSuivi {...props} /></MemoryRouter>)

  it('par personne, les retards servis ; « à l’heure » à zéro ; rien quand le chiffre n’est pas servi', () => {
    rendreEquipe({
      commerciaux: [
        { id: 1, nom: 'Personne A', retards: 4 }, { id: 2, nom: 'Personne B', retards: 1 },
        { id: 3, nom: 'Personne C', retards: 0 }, { id: 4, nom: 'Personne D' },
      ],
    })
    const [a, b, c, d] = screen.getAllByRole('listitem')
    expect(a).toHaveTextContent('Personne A4 retards')
    expect(b).toHaveTextContent('Personne B1 retard')
    expect(c).toHaveTextContent('Personne Cà l’heure')
    expect(d).not.toHaveTextContent(/retard|heure/)
    expect(screen.getByRole('link', { name: 'Ouvrir le cockpit d’équipe' }))
      .toHaveAttribute('href', '/crm/cockpit-equipe')
  })

  it('dit le segment servi et que les chiffres ne sont pas à jour', () => {
    rendreEquipe({ commerciaux: [{ id: 1, nom: 'Personne A', retards: 2 }], segment: 'Industriel', perime: true })
    expect(screen.getByText('Segment : Industriel · Pas à jour')).toBeInTheDocument()
  })
})

describe('Pièce repliée — un seul titre à l’écran', () => {
  it('étroite : le titre visible est celui de la barre ; celui de la pièce reste son nom accessible', () => {
    monter({ large: false, equipe: <EquipeSuivi commerciaux={[{ id: 1, nom: 'Personne A' }]} /> })
    fireEvent.click(screen.getByRole('button', { name: 'Équipe' }))
    expect(screen.getByRole('heading', { name: 'Équipe' })).toHaveClass('sr-only')
  })

  it('large : la pièce de la colonne garde son titre visible', () => {
    monter({ large: true, equipe: <EquipeSuivi commerciaux={[{ id: 1, nom: 'Personne A' }]} /> })
    expect(screen.getByRole('heading', { name: 'Équipe' })).not.toHaveClass('sr-only')
  })
})

describe('FileSuivi — filtres et tranches', () => {
  const pastilles = () => screen.getByRole('group', { name: 'Filtrer par type' })
  const textes = () => within(pastilles()).getAllByRole('button').map((b) => b.textContent)

  it('50 lignes, puis les suivantes ; les comptes ne bougent pas', () => {
    render(<Liste />)
    const comptes = ['Tout123', 'Appels120', 'Messages1', 'Tâches1', 'E-mails1']
    expect(textes()).toEqual(comptes)
    expect(screen.getAllByRole('listitem')).toHaveLength(50)
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 50 suivantes' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(100)
    expect(textes()).toEqual(comptes)
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 24 suivantes' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(124)
    expect(screen.queryByRole('button', { name: /^Voir/ })).not.toBeInTheDocument()
  })

  it('changer de filtre repart de 50 et ne garde que le type demandé', () => {
    render(<Liste />)
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 50 suivantes' }))
    fireEvent.click(within(pastilles()).getByRole('button', { name: /^E-mails/ }))
    expect(screen.getAllByRole('listitem').map((l) => l.textContent)).toEqual(['201'])
    fireEvent.click(within(pastilles()).getByRole('button', { name: /^Tout/ }))
    expect(screen.getAllByRole('listitem')).toHaveLength(50)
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

/* L5S-285 — au téléphone la rangée de filtres défile de côté : elle dit, mesure à l'appui, de quel côté il
   reste des pastilles. Rien quand tout tient. */
describe('FiltresFile — l’indice de défilement', () => {
  const rangee = () => screen.getByRole('group', { name: 'Filtrer par type' })
  const mesures = (el, { large, vue, parcouru }) => {
    Object.defineProperty(el, 'scrollWidth', { configurable: true, value: large })
    Object.defineProperty(el, 'clientWidth', { configurable: true, value: vue })
    Object.defineProperty(el, 'scrollLeft', { configurable: true, value: parcouru })
    fireEvent.scroll(el)
  }

  it('L5S-285 la rangée qui dépasse le dit du bon côté ; celle qui tient ne dit rien', () => {
    render(<FiltresFile lignes={LIGNES} actif="tout" onChoisir={() => {}} />)
    const el = rangee()
    mesures(el, { large: 480, vue: 340, parcouru: 0 })
    expect(el).toHaveAttribute('data-suite', 'oui')
    expect(el).not.toHaveAttribute('data-avant')
    mesures(el, { large: 480, vue: 340, parcouru: 70 })
    expect(el).toHaveAttribute('data-suite', 'oui')
    expect(el).toHaveAttribute('data-avant', 'oui')
    mesures(el, { large: 480, vue: 340, parcouru: 140 })
    expect(el).not.toHaveAttribute('data-suite')
    expect(el).toHaveAttribute('data-avant', 'oui')
    mesures(el, { large: 340, vue: 340, parcouru: 0 })
    expect(el).not.toHaveAttribute('data-suite')
    expect(el).not.toHaveAttribute('data-avant')
  })
})

// L5S-134 — la bascule à 1280 px se joue écran ouvert : la largeur change, les écouteurs sont prévenus.
function fenetreQuiChange(largeur) {
  const ecouteurs = new Set()
  let px = largeur
  window.matchMedia = (query) => ({
    media: query,
    get matches() { return query === '(min-width: 1280px)' && px >= 1280 },
    addEventListener: (_, f) => { if (query === '(min-width: 1280px)') ecouteurs.add(f) },
    removeEventListener: (_, f) => { ecouteurs.delete(f) },
    addListener: () => {}, removeListener: () => {},
  })
  return (suivante) => act(() => { px = suivante; ecouteurs.forEach((f) => f({ matches: px >= 1280 })) })
}

describe('DispositionSuivi — L5S-134 de 1279 à 1280 px', () => {
  it('L5S-134 passer de 1279 à 1280 px (et retour) garde la ligne marquée et la saisie', () => {
    const redimensionner = fenetreQuiChange(1279)
    const etapes = LIGNES.map((l) => ({ ...l, lead: 100 + l.id, cadence: 'contact' }))
    const gestes = { onFait: vi.fn(), onSauter: vi.fn(), onReporter: vi.fn(), onOuvrirMessage: vi.fn() }
    render(
      <MemoryRouter>
        <DispositionSuivi
          lignes={etapes} onOuvrirMessage={vi.fn()}
          file={<ul>{etapes.map((e) => <LigneSuivi key={e.id} etape={e} {...gestes} />)}</ul>}
        />
      </MemoryRouter>,
    )
    const disposition = () => document.querySelector('.cs-suivi').dataset.disposition
    const marquee = () => [...document.querySelectorAll('[aria-current="true"]')].map((l) => l.dataset.ligne)
    fireEvent.click(screen.getByRole('button', { name: 'Plus de gestes pour Client Deux' }))
    fireEvent.click(screen.getByRole('button', { name: 'Noter' }))
    const saisie = document.querySelector('[data-ligne="2"] textarea')
    fireEvent.change(saisie, { target: { value: 'Rappeler après la facture' } })
    expect(disposition()).toBe('etroite')
    expect(marquee()).toEqual(['2'])

    redimensionner(1280)
    expect(disposition()).toBe('large')
    expect(marquee()).toEqual(['2'])
    expect(document.querySelector('[data-ligne="2"] textarea')).toHaveValue('Rappeler après la facture')
    expect(within(colonne()).getByRole('heading', { name: 'Écrire à Client Deux' })).toBeInTheDocument()

    redimensionner(1279)
    expect(disposition()).toBe('etroite')
    expect(marquee()).toEqual(['2'])
    expect(document.querySelector('[data-ligne="2"] textarea')).toHaveValue('Rappeler après la facture')
  })
})
