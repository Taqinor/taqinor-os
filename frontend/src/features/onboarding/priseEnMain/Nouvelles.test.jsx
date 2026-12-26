/* Ce que le référent ou le Directeur dit à l'employé se voit dès que c'est écrit (C-10, D-11),
   et la validation se voit à la prochaine ouverture (C-18). */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import CartePriseEnMain from './CartePriseEnMain'
import PanneauAide from './PanneauAide'

vi.mock('./priseEnMainApi', () => ({
  lirePriseEnMain: vi.fn(),
  remettrePlusTard: vi.fn(() => Promise.resolve()),
  signalerOuverture: vi.fn(() => Promise.resolve()),
  lireFicheExemple: vi.fn(() => Promise.reject(new Error('404'))),
  creerFicheExemple: vi.fn(),
  retirerFicheExemple: vi.fn(),
}))

const base = contrat.exemple // ni mot, ni réponse, ni validation
const mot = { texte: 'Appelez-moi avant vos rappels.', le: '2027-01-14T11:05:00+01:00', auteur: 'Salma Idrissi' }
const carte = (donnees, variante = 'bureau') => render(
  <MemoryRouter><CartePriseEnMain variante={variante} donnees={donnees} /></MemoryRouter>)
const nouvelles = () => screen.queryByRole('region', { name: 'Nouvelles' })

describe('Les nouvelles sur la carte et dans l’aide', () => {
  beforeEach(() => window.localStorage.clear())

  it('rien à dire : aucun bloc', () => {
    carte(base)
    expect(nouvelles()).toBeNull()
  })

  it.each(['bureau', 'journee', 'paliers'])('le mot signé et daté, avant toute validation (%s)', (variante) => {
    carte({ ...base, mot }, variante)
    expect(nouvelles()).toHaveTextContent('« Appelez-moi avant vos rappels. »')
    expect(nouvelles()).toHaveTextContent('Salma Idrissi, le jeu. 14 janv. à 10 h 05')
  })

  it('« pas encore » avec sa raison, sans reproche', () => {
    carte({ ...base, mot, reponse_referent: { reponse: 'pas_encore', le: mot.le } })
    const texte = nouvelles().textContent
    expect(texte).toContain('Salma Idrissi a répondu « pas encore », le jeu. 14 janv. à 10 h 05.')
    expect(texte).toContain('Appelez-moi avant vos rappels.')
    expect(texte).not.toMatch(/échec|raté|insuffisant|trop/i)
  })

  it.each([
    ['le référent', 'Salma Idrissi', false],
    ['le Directeur', 'Reda Alaoui', true],
  ])('validée par %s : la carte le dit, même repliée', (_, par, soiMeme) => {
    carte({ ...base, plus_tard_le: mot.le, pret: { le: '2027-01-15T16:10:00+01:00', par, valide_soi_meme: soiMeme } })
    expect(nouvelles()).toHaveTextContent(`${par} a validé votre prise en main, le ven. 15 janv. à 15 h 10.`)
    expect(screen.getByRole('link', { name: 'Voir le détail' })).toHaveAttribute('href', '/prise-en-main')
  })

  it('le plus récent en tête', () => {
    carte({ ...base, mot, pret: { le: '2027-01-15T16:10:00+01:00', par: 'Reda Alaoui', valide_soi_meme: true } })
    const texte = nouvelles().textContent
    expect(texte.indexOf('a validé')).toBeLessThan(texte.indexOf('Appelez-moi'))
  })

  it('l’aide les montre aussi', () => {
    render(<MemoryRouter><PanneauAide donnees={{ ...base, mot }} ecran="/crm/relances" onFermer={() => {}} /></MemoryRouter>)
    expect(nouvelles()).toHaveTextContent('Appelez-moi avant vos rappels.')
  })
})
