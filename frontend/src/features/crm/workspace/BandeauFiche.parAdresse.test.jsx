// Nouveau fichier car : monte BandeauFiche seul, fiche ouverte par son adresse, avec le menu et le responsable simulés
// pour tout le fichier.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import BandeauFiche from './BandeauFiche'

vi.mock('react-redux', () => ({ useSelector: (f) => f({ auth: { user: { username: 'essai' } } }) }))
vi.mock('../../../components/AssigneePicker', () => ({ default: () => null }))
vi.mock('../../sav/useDroitMetier', () => ({ default: () => true }))
vi.mock('./MenuFiche', () => ({ default: () => null }))

// Fiche ouverte par son adresse : aucune liste derrière, le bandeau ramène à la liste (maquette).
const etat = { server: { id: 1 }, draft: { nom: 'Essai' }, dirty: {} }

afterEach(cleanup)

describe('L5F-215 — bandeau d’une fiche ouverte par son adresse', () => {
  it('en pleine page : « Retour à la liste » à gauche, pas de croix', () => {
    const onFermer = vi.fn()
    render(<BandeauFiche state={etat} pleinePage onFermer={onFermer} onAction={vi.fn()} />)
    const retour = screen.getByRole('button', { name: 'Retour à la liste' })
    expect(screen.queryByRole('button', { name: 'Fermer' })).toBeNull()
    expect(screen.getByTestId('lw-bandeau').firstElementChild).toBe(retour)
    fireEvent.click(retour)
    expect(onFermer).toHaveBeenCalledTimes(1)
  })

  it('en fenêtre, sur la liste : la croix « Fermer »', () => {
    render(<BandeauFiche state={etat} onFermer={vi.fn()} onAction={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Fermer' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Retour à la liste' })).toBeNull()
  })
})
