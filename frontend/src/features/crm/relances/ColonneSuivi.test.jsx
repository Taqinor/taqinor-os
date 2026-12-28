import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { mockMatchMedia } from '../../../test/matchMedia'
import DispositionSuivi from './ColonneSuivi'

/* L5S-134 — la disposition du suivi : large, la colonne « Prochaine action » suit la ligne marquée ;
   étroite, contrôle et équipe tiennent en une ligne au-dessus de la file. */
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

  it('étroite : pas de colonne, contrôle et équipe repliés au-dessus de la file', () => {
    monter({ large: false, controle: <p>Contrôle servi</p>, equipe: <p>Équipe servie</p> })
    expect(colonne()).toBeNull()
    const replis = [...document.querySelectorAll('details.cs-repli')]
    expect(replis.map((d) => [d.querySelector('summary').textContent, d.open]))
      .toEqual([['Contrôle', false], ['Équipe', false]])
    expect(document.querySelector('.cs-suivi').lastElementChild).toHaveClass('cs-file')
  })

  it('la file dit en pied ce qu’elle sait', () => {
    monter({ large: false })
    expect(screen.getByText('D’après ce que vous notez : l’ERP ne lit pas WhatsApp.')).toBeInTheDocument()
  })
})
