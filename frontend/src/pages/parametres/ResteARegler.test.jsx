import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
// Exemple tenu par le serveur (tests_reste_a_regler.py).
import contrat from '../../../../backend/django_core/apps/parametres/contract_samples/reste_a_regler.json'
import parametresApi from '../../api/parametresApi'
import ResteARegler from './ResteARegler'

vi.mock('../../api/parametresApi', () => ({ default: { getResteARegler: vi.fn() } }))

const rendre = (props) => {
  const ouvrir = vi.fn()
  const vue = render(
    <ResteARegler onOuvrir={ouvrir} {...props} />,
  )
  return { ouvrir, vue }
}

describe('Il reste à régler', () => {
  beforeEach(() => {
    parametresApi.getResteARegler.mockReset().mockResolvedValue({ data: contrat.exemple })
  })

  it('liste le manque avec sa raison et ouvre le champ', async () => {
    const { ouvrir } = rendre()
    const ligne = await screen.findByRole('button', { name: /ICE/ })
    expect(ligne).toHaveTextContent('Mention obligatoire sur vos factures.')
    fireEvent.click(ligne)
    expect(ouvrir).toHaveBeenCalledWith('societe', '#pe-ice')
  })

  it('la ligne disparaît quand le profil relu est rempli', async () => {
    const { vue } = rendre({ profile: { ice: '' } })
    await screen.findByText('Il reste à régler')
    parametresApi.getResteARegler.mockResolvedValue({ data: { manques: [] } })
    vue.rerender(<ResteARegler profile={{ ice: '1' }} onOuvrir={() => {}} />)
    await waitFor(() => expect(screen.queryByText('Il reste à régler')).toBeNull())
  })

  it('montre trois manques, puis le reste à la demande', async () => {
    const [modele] = contrat.exemple.manques
    const manques = [1, 2, 3, 4, 5].map((n) => ({ ...modele, cle: `m${n}`, libelle: `Manque ${n}` }))
    parametresApi.getResteARegler.mockResolvedValue({ data: { manques } })
    rendre()
    await screen.findByText('Manque 3')
    expect(screen.queryByText('Manque 4')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 2 autres réglages' }))
    expect(screen.getByText('Manque 5')).toBeInTheDocument()
  })

  it('n’affiche rien quand tout est réglé', async () => {
    parametresApi.getResteARegler.mockResolvedValue({ data: { manques: [] } })
    const { container } = render(<ResteARegler onOuvrir={() => {}} />)
    await waitFor(() => expect(parametresApi.getResteARegler).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })

  it('dit l’échec de lecture et permet de réessayer', async () => {
    parametresApi.getResteARegler.mockRejectedValueOnce(new Error('panne'))
    rendre()
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Il reste à régler')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
