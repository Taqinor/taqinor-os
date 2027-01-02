import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import VirementEffectue, { VirementAnnonce } from './VirementEffectue'

const facture = { id: 5, reference: 'FAC-5', montant_du: '1200.00' }
const annonce = { date: '2026-12-30', montant: '1200.00', recu_joint: true }

describe('C9 — au doigt', () => {
  it('« J’ai effectué le virement » fait 44 px de haut sur téléphone', () => {
    render(<VirementEffectue facture={facture} annoncer={vi.fn()} onAnnonce={vi.fn()} />)
    expect(screen.getByRole('button', { name: /J’ai effectué le virement/ })).toHaveClass('min-h-11')
  })
})

describe('question P — corriger un virement annoncé', () => {
  it('rouvre le formulaire rempli, envoie la correction et relit la réponse du serveur', async () => {
    const suite = { ...annonce, montant: '900.00' }
    const annoncer = vi.fn().mockResolvedValue({ data: { virement_annonce: suite } })
    const onAnnonce = vi.fn()
    render(<VirementAnnonce annonce={annonce} facture={facture} annoncer={annoncer} onAnnonce={onAnnonce} />)
    fireEvent.click(screen.getByRole('button', { name: /Corriger mon annonce/ }))
    expect(screen.getByLabelText('Date du virement')).toHaveValue('2026-12-30')
    fireEvent.change(screen.getByLabelText('Montant viré (MAD)'), { target: { value: '900' } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer la correction' }))
    await waitFor(() => expect(onAnnonce).toHaveBeenCalledWith(suite))
    expect(annoncer).toHaveBeenCalledWith(5, expect.objectContaining({ montant: '900', date: '2026-12-30', corrige: true }))
  })

  it('« Annuler » revient à l’annonce, sans rien envoyer ; déjà vérifiée, le refus est dit', async () => {
    const detail = 'Nous avons déjà vérifié votre annonce : elle ne se corrige plus. Rechargez la page, ou contactez-nous.'
    const annoncer = vi.fn().mockRejectedValue({ response: { status: 409, data: { detail } } })
    render(<VirementAnnonce annonce={annonce} facture={facture} annoncer={annoncer} onAnnonce={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Corriger mon annonce/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(screen.getByText('Virement en vérification')).toBeInTheDocument()
    expect(annoncer).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Corriger mon annonce/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer la correction' }))
    expect(await screen.findByText(detail)).toBeInTheDocument()
  })
})
