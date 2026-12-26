// Nouveau fichier car : composant neuf
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { reponseContrat } from '../../../test/fixtures/contractSamples'
import ProchaineAction from './ProchaineAction'
import Carte from './Carte'

/* ACHT1104 — le bloc affiche `prochaine_action` servi ; un seul bouton or, qui
   n'existe que si l'appelant branche le code servi. Aucun nombre de points en dur. */
const { data: fiche } = reponseContrat('installations', 'chantier_pret_a_poser')
const action = fiche.prochaine_action
const codeServi = typeof action.geste === 'object' && action.geste ? action.geste.code : action.geste
const tableAvec = (onClick) => ({ [codeServi]: { libelle: 'Faire le geste servi', onClick } })

describe('ACHT1104 — ProchaineAction', () => {
  it('un seul bouton or, branché sur le gestionnaire du code servi', async () => {
    const onClick = vi.fn()
    render(<ProchaineAction action={action} gestes={tableAvec(onClick)} />)
    expect(screen.getByText(action.libelle)).toBeInTheDocument()
    const boutons = screen.getAllByRole('button')
    expect(boutons).toHaveLength(1)
    expect(boutons[0]).toHaveClass('ch-prochaine__bouton')
    await userEvent.click(boutons[0])
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('chantier clôturé : le bloc le dit, rien n’est « À renseigner » ; sans fin dite, la donnée manque', () => {
    const { rerender } = render(<ProchaineAction action={null} fin="Chantier clôturé" />)
    expect(screen.getByText('Chantier clôturé')).toBeInTheDocument()
    expect(screen.queryByText('À renseigner')).toBeNull()
    rerender(<ProchaineAction action={null} />)
    expect(screen.getByText('À renseigner')).toBeInTheDocument()
  })

  it('code inconnu ⇒ aucun bouton, le texte servi reste', () => {
    render(<ProchaineAction action={{ ...action, geste: 'geste_que_personne_ne_branche' }} gestes={tableAvec(vi.fn())} />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText(action.libelle)).toBeInTheDocument()
  })

  it('geste servi absent ⇒ aucun bouton', () => {
    render(<ProchaineAction action={{ ...action, geste: null }} gestes={tableAvec(vi.fn())} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('C2 — sans bouton, le bloc dit QUI doit agir (aucun bouton mort)', () => {
    const { unmount } = render(<ProchaineAction action={{ ...action, cle: 'demander_acompte', geste: null }} gestes={{}} />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText(/À faire depuis la vente, par un profil qui voit les montants/)).toBeInTheDocument()
    unmount()
    render(<ProchaineAction action={{ ...action, cle: 'cloturer', geste: null }} gestes={{}} />)
    expect(screen.getByText(/À faire par le responsable du chantier/)).toBeInTheDocument()
  })

  it('C2 — avec bouton, pas de ligne « qui agit »', () => {
    render(<ProchaineAction action={action} gestes={tableAvec(vi.fn())} />)
    expect(document.querySelector('.ch-prochaine__qui')).toBeNull()
  })

  it('le libellé servi par un geste objet prime sur la table', () => {
    render(<ProchaineAction action={{ ...action, geste: { code: codeServi, libelle: 'Libellé du serveur' } }} gestes={tableAvec(vi.fn())} />)
    expect(screen.getByRole('button', { name: 'Libellé du serveur' })).toBeInTheDocument()
  })

  it('détail rendu seulement s’il est servi ; sans données « À renseigner »', () => {
    const { unmount } = render(<ProchaineAction action={{ ...action, detail: null }} />)
    expect(document.querySelector('.ch-prochaine__detail')).toBeNull()
    unmount()
    render(<ProchaineAction />)
    expect(screen.getByText('À renseigner')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  const aConfirmer = {
    cle: 'confirmer_pose', libelle: 'Confirmer la pose avec M. Bennani',
    detail: 'La phrase servie.', geste: 'confirmer_pose',
  }

  it('confirmer la pose : titre, phrase servie, bouton branché', async () => {
    const onClick = vi.fn()
    const gestes = {
      confirmer_pose: { libelle: 'Envoyer le rappel par WhatsApp', onClick, icone: <svg data-testid="icone" /> },
    }
    render(<ProchaineAction action={aConfirmer} gestes={gestes} />)
    expect(screen.getByText('Confirmer la pose avec M. Bennani')).toBeInTheDocument()
    expect(screen.getByText('La phrase servie.')).toBeInTheDocument()
    expect(screen.getByTestId('icone')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer le rappel par WhatsApp' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('confirmer la pose sans geste : le bloc dit que le bureau agit', () => {
    render(<ProchaineAction action={aConfirmer} gestes={{}} />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('À faire par le bureau : il appelle ou écrit au client.')).toBeInTheDocument()
  })

  it('refus annoncé avant le bouton ; occupé ⇒ bouton inactif', async () => {
    const onClick = vi.fn()
    const { rerender } = render(<ProchaineAction action={action} gestes={tableAvec(onClick)} />)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button')).toBeEnabled()
    expect(screen.getByRole('button')).not.toHaveAttribute('aria-busy')
    rerender(<ProchaineAction action={action} gestes={tableAvec(onClick)} refus="Envoi refusé." occupe />)
    const alerte = screen.getByRole('alert')
    const bouton = screen.getByRole('button')
    expect(alerte).toHaveTextContent('Envoi refusé.')
    expect(alerte).toHaveClass('ch-prochaine__detail')
    expect(alerte.compareDocumentPosition(bouton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(bouton).toBeDisabled()
    expect(bouton).toHaveAttribute('aria-busy', 'true')
    await userEvent.click(bouton)
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('ACHT1104 — Carte', () => {
  const pret = fiche.pret_a_poser

  it('porte titre, compteur servi et enfants', () => {
    render(
      <Carte titre="Prêt à poser" compteur={{ fait: pret.nombre_ok, total: pret.total }}>
        <ul>{pret.points.map((p) => <li key={p.cle}>{p.libelle}</li>)}</ul>
      </Carte>,
    )
    expect(screen.getByRole('heading', { level: 2, name: 'Prêt à poser' })).toBeInTheDocument()
    expect(screen.getByText(`${pret.nombre_ok} sur ${pret.total}`)).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(pret.points.length)
  })

  it('compteur absent ou incomplet ⇒ aucun nombre affiché', () => {
    render(<Carte titre="Prêt à poser" compteur={{ fait: pret.nombre_ok, total: null }}>corps</Carte>)
    expect(document.querySelector('.ch-carte__compteur')).toBeNull()
    expect(screen.getByText('corps')).toBeInTheDocument()
  })
})
