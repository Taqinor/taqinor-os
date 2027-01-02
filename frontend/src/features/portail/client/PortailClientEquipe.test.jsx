import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { documentContrat, exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'

/* ADOC138 — « Mon équipe » : l'administrateur invite et révoque, le membre
   (peut_gerer:false) ne voit aucun bouton. Charges = contrat mon_equipe.json. */

vi.mock('../../../api/portailApi', () => ({
  default: { equipe: { liste: vi.fn(), inviter: vi.fn(), revoquer: vi.fn(), renvoyer: vi.fn() } },
}))

import portailApi from '../../../api/portailApi'
import PortailClientEquipe from './PortailClientEquipe.jsx'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const contrat = documentContrat('portail', 'mon_equipe')

function renderPage() {
  return render(
    <MemoryRouter><ThemeProvider><ConfirmProvider><PortailClientEquipe /></ConfirmProvider></ThemeProvider></MemoryRouter>,
  )
}

describe('PortailClientEquipe — ADOC138', () => {
  it('l’admin invite (corps du contrat) puis la liste rechargée est relue', async () => {
    portailApi.equipe.liste.mockResolvedValue(reponseContrat('portail', 'mon_equipe'))
    portailApi.equipe.inviter.mockResolvedValue({ data: contrat.invitation.reponses['201'] })
    renderPage()
    await screen.findByText('collegue@exemple.ma')
    expect(screen.getByLabelText(/^E-mail/)).toBeRequired() // D1 — et c'est écrit
    expect(screen.getByText(/obligatoire/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/^E-mail/),
      { target: { value: contrat.invitation.exemple_corps.email } })
    fireEvent.click(screen.getByRole('button', { name: 'Inviter' }))
    await waitFor(() => expect(portailApi.equipe.inviter)
      .toHaveBeenCalledWith(contrat.invitation.exemple_corps))
    await waitFor(() => expect(portailApi.equipe.liste).toHaveBeenCalledTimes(2))
    expect(screen.getByText('En attente')).toBeTruthy()
    expect(screen.getByText('Invitation envoyée.')).toBeTruthy()
  })

  it('e-mail non parti : le message le dit, jamais « Invitation envoyée. »', async () => {
    portailApi.equipe.liste.mockResolvedValue(reponseContrat('portail', 'mon_equipe'))
    portailApi.equipe.inviter.mockResolvedValue({
      data: { ...contrat.invitation.reponses['201'], email_envoye: false },
    })
    renderPage()
    await screen.findByText('collegue@exemple.ma')
    fireEvent.change(screen.getByLabelText(/^E-mail/), { target: { value: 'a@b.ma' } })
    fireEvent.click(screen.getByRole('button', { name: 'Inviter' }))
    expect(await screen.findByText(
      "Invitation enregistrée, mais l'e-mail n'est pas parti : votre collègue ne l'a pas reçue."))
      .toHaveAttribute('role', 'alert')
    expect(screen.queryByText('Invitation envoyée.')).toBeNull()
  })

  it('C2 — une invitation en attente se renvoie ; un envoi raté est une erreur', async () => {
    const renvoi = contrat.renvoi.reponses['200']
    portailApi.equipe.liste.mockResolvedValue(reponseContrat('portail', 'mon_equipe'))
    portailApi.equipe.renvoyer.mockResolvedValue({ data: { ...renvoi, email_envoye: false } })
    renderPage()
    await screen.findByText('collegue@exemple.ma')
    const boutons = screen.getAllByRole('button', { name: 'Renvoyer l’invitation' })
    expect(boutons).toHaveLength(1) // pas sur l'invitation déjà acceptée
    fireEvent.click(boutons[0])
    expect(await screen.findByRole('alert')).toHaveTextContent('n\'est pas parti')
    expect(portailApi.equipe.renvoyer).toHaveBeenCalledWith(renvoi.id)
  })

  it('C3 — chaque choix de rôle dit ce que le collègue pourra faire', async () => {
    portailApi.equipe.liste.mockResolvedValue(reponseContrat('portail', 'mon_equipe'))
    renderPage()
    const role = await screen.findByLabelText('Rôle')
    expect(role).toHaveAccessibleDescription(/tout consulter, montants compris/)
    fireEvent.change(role, { target: { value: 'ecriture' } })
    expect(role).toHaveAccessibleDescription(/accepter un devis/)
  })

  it('PT-20 : l’admin révoque un membre — question nommée, puis POST et relecture', async () => {
    portailApi.equipe.liste.mockResolvedValue(reponseContrat('portail', 'mon_equipe'))
    portailApi.equipe.revoquer.mockResolvedValue({ data: contrat.revocation.reponses['200'] })
    renderPage()
    await screen.findByText('collegue@exemple.ma')
    const boutons = screen.getAllByRole('button', { name: 'Révoquer' })
    expect(boutons).toHaveLength(2)
    fireEvent.click(boutons[0])
    const question = await screen.findByRole('alertdialog')
    expect(within(question).getByText(
      `Révoquer l’accès de ${exempleContrat('portail', 'mon_equipe').results[0].email} ?`)).toBeTruthy()
    fireEvent.click(within(question).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(portailApi.equipe.revoquer).not.toHaveBeenCalled()

    await new Promise((r) => { setTimeout(r, 450) }) // `ui/Button` ignore un second clic pendant 400 ms
    fireEvent.click(screen.getAllByRole('button', { name: 'Révoquer' })[0])
    fireEvent.click(within(await screen.findByRole('alertdialog'))
      .getByRole('button', { name: 'Révoquer l’accès' }))
    await waitFor(() => expect(portailApi.equipe.revoquer).toHaveBeenCalledWith(5))
    await waitFor(() => expect(portailApi.equipe.liste).toHaveBeenCalledTimes(2))
  })

  it('le membre (peut_gerer:false) voit la liste sans aucun bouton', async () => {
    portailApi.equipe.liste.mockResolvedValue(
      reponseContrat('portail', 'mon_equipe', 'exemple_membre_non_admin'))
    renderPage()
    await screen.findByText(
      exempleContrat('portail', 'mon_equipe', 'exemple_membre_non_admin').results[0].email)
    expect(screen.queryByRole('button', { name: 'Inviter' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Révoquer' })).toBeNull()
  })

  it('le refus 403 du serveur est affiché', async () => {
    portailApi.equipe.liste.mockResolvedValue(reponseContrat('portail', 'mon_equipe'))
    portailApi.equipe.inviter.mockRejectedValue({
      response: { status: 403, data: contrat.invitation.reponses['403'] },
    })
    renderPage()
    await screen.findByText('collegue@exemple.ma')
    fireEvent.change(screen.getByLabelText(/^E-mail/), { target: { value: 'a@b.ma' } })
    fireEvent.click(screen.getByRole('button', { name: 'Inviter' }))
    expect(await screen.findByText(contrat.invitation.reponses['403'].detail)).toBeTruthy()
  })
})
