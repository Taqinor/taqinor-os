/* Nouveau fichier car : la saisie de note au téléphone traverse la barre du bas, la fiche, le rail et le brouillon ;
   `LeadWorkspace.test.jsx` et `LeadWorkspace.shortcuts.test.jsx` (regardés) neutralisent le rail, donc la note. */
import {
  installerHooksLeadWorkspace, crmApiLeadWorkspace, LEAD_A,
} from '../../../test/leadWorkspaceMocks'
import {
  describe, it, expect, vi, beforeEach, afterEach,
} from 'vitest'
import {
  screen, waitFor, fireEvent, within, act,
} from '@testing-library/react'
import api from '../../../api/axios'
import crmApi from '../../../api/crmApi'
import { renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'

vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
vi.mock('../../../api/crmApi', () => crmApiLeadWorkspace())

installerHooksLeadWorkspace()

const TELEPHONE = '(max-width: 767px)'
const ecran = (telephone) => {
  window.matchMedia = (media) => ({
    media,
    matches: telephone && media === TELEPHONE,
    addEventListener: () => {},
    removeEventListener: () => {},
  })
}

const fil = [{ id: 1, kind: 'note', body: 'Premier appel fait', created_at: '2026-03-02T09:00:00Z' }]
let journal
beforeEach(() => {
  ecran(true)
  sessionStorage.clear()
  window.history.replaceState({ fiche: 'ouverte' }, '')
  journal = [...fil]
  api.get.mockImplementation((url) => Promise.resolve({ data: String(url).includes('/historique/') ? journal : [] }))
  api.post = vi.fn((url, corps) => {
    journal = [{ id: 2, kind: 'note', body: corps.body, created_at: '2026-03-03T09:00:00Z' }, ...fil]
    return Promise.resolve({ data: {} })
  })
  crmApi.getLead.mockImplementation(() => Promise.resolve({ data: LEAD_A }))
})
afterEach(() => { delete api.post })

const TITRE = { name: 'Nouvelle note' }
const feuille = () => screen.queryByRole('dialog', TITRE)
const champ = () => within(feuille()).getByRole('textbox')
const boutonNote = () => within(screen.getByRole('toolbar', { name: 'Actions rapides', hidden: true }))
  .getByRole('button', { name: /Note/, hidden: true })
const filPret = () => waitFor(() => expect(document.querySelector('.lw-context-timeline')).not.toBeNull())
const ouvrirFiche = async (props = {}, auth = { role: 'admin' }) => {
  const rendu = renderLeadWorkspace({ lead: LEAD_A, ...props }, 42, auth)
  await filPret()
  return rendu
}
const ouvrirNote = async () => {
  fireEvent.click(boutonNote())
  await waitFor(() => expect(feuille()).toBeInTheDocument())
  await waitFor(() => expect(champ()).toHaveFocus())
}
const taper = (texte) => fireEvent.change(champ(), { target: { value: texte } })
const fermee = () => waitFor(() => expect(feuille()).toBeNull())

describe('Note au téléphone — une feuille fixée en bas, hors du fil de la page', () => {
  it('le bouton « Note » ouvre la feuille ; la fiche reste sur son onglet et ne défile pas', async () => {
    const defile = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
    try {
      await ouvrirFiche()
      fireEvent.mouseDown(screen.getByRole('tab', { name: /Activités/ }))
      await ouvrirNote()
      expect(screen.getByRole('tab', { name: /Activités/, hidden: true })).toHaveAttribute('data-state', 'active')
      expect(defile).not.toHaveBeenCalled()
      expect(within(feuille()).getByRole('button', { name: 'Noter' })).toBeInTheDocument()
      expect(within(feuille()).getByRole('button', { name: 'Fermer' })).toBeInTheDocument()
    } finally {
      defile.mockRestore()
    }
  })

  it('« n » ouvre la même feuille', async () => {
    await ouvrirFiche()
    fireEvent.keyDown(document.body, { key: 'n' })
    await waitFor(() => expect(champ()).toHaveFocus())
  })

  it('un seul brouillon : fermé, rouvert, relu dans l’onglet Historique', async () => {
    await ouvrirFiche()
    await ouvrirNote()
    taper('Rappeler jeudi')
    fireEvent.click(within(feuille()).getByRole('button', { name: 'Fermer' }))
    await fermee()
    expect(document.querySelector('.lw-context-timeline textarea')).toHaveValue('Rappeler jeudi')
    await ouvrirNote()
    expect(champ()).toHaveValue('Rappeler jeudi')
  })

  it('ouverte avant l’arrivée de la fiche complète : le texte tapé et le curseur y survivent', async () => {
    let servir
    crmApi.getLead.mockImplementation(() => new Promise((ok) => { servir = ok }))
    renderLeadWorkspace({ lead: LEAD_A }, 42, { role: 'admin' })
    await ouvrirNote()
    const avant = champ()
    taper('Il attend un devis')
    await act(async () => { servir({ data: { ...LEAD_A, ville: 'Rabat', chatter_recent: fil } }) })
    await filPret()
    expect(champ()).toBe(avant)
    expect(champ()).toHaveFocus()
    expect(champ()).toHaveValue('Il attend un devis')
  })

  it('« Noter » envoie, la note entre au journal, la feuille se ferme et le brouillon est vide', async () => {
    await ouvrirFiche()
    await ouvrirNote()
    taper('Toiture en tuiles')
    fireEvent.click(within(feuille()).getByRole('button', { name: 'Noter' }))
    await fermee()
    expect(api.post.mock.calls).toEqual([['/crm/leads/1/noter/', { body: 'Toiture en tuiles' }]])
    await waitFor(() => expect(document.querySelector('.lw-context-timeline'))
      .toHaveTextContent('Note : Toiture en tuiles'))
    expect(document.querySelector('.lw-context-timeline textarea')).toHaveValue('')
  })

  it('l’envoi échoue : la feuille reste ouverte avec le texte', async () => {
    await ouvrirFiche()
    await ouvrirNote()
    taper('Compteur triphasé')
    api.post.mockImplementationOnce(() => Promise.reject({ response: { status: 503 } }))
    fireEvent.click(within(feuille()).getByRole('button', { name: 'Noter' }))
    await waitFor(() => expect(within(feuille()).getByRole('button', { name: 'Noter' })).toBeEnabled())
    expect(champ()).toHaveValue('Compteur triphasé')
  })

  it('fermée pendant l’envoi puis rouverte : la note ne peut pas partir deux fois', async () => {
    let finir
    await ouvrirFiche()
    await ouvrirNote()
    taper('Une seule fois')
    api.post.mockImplementationOnce(() => new Promise((ok) => { finir = ok }))
    fireEvent.click(within(feuille()).getByRole('button', { name: 'Noter' }))
    fireEvent.click(within(feuille()).getByRole('button', { name: 'Fermer' }))
    await fermee()
    await ouvrirNote()
    fireEvent.keyDown(champ(), { key: 'Enter', ctrlKey: true })
    expect(within(feuille()).getByRole('button', { name: '…' })).toBeDisabled()
    expect(api.post).toHaveBeenCalledTimes(1)
    await act(async () => { finir({ data: {} }) })
    await fermee()
  })

  it('fermer rend le curseur au bouton « Note »', async () => {
    await ouvrirFiche()
    await ouvrirNote()
    fireEvent.keyDown(champ(), { key: 'Escape' })
    await fermee()
    await waitFor(() => expect(boutonNote()).toHaveFocus())
  })
})

describe('Note au téléphone — le retour du téléphone', () => {
  it('ferme la feuille d’abord, pas la fiche, et garde le texte', async () => {
    const onClose = vi.fn()
    await ouvrirFiche({ onClose })
    await ouvrirNote()
    taper('En cours')
    await waitFor(() => expect(window.history.state).not.toEqual({ fiche: 'ouverte' }))
    window.history.back()
    await fermee()
    expect(window.history.state).toEqual({ fiche: 'ouverte' })
    expect(onClose).not.toHaveBeenCalled()
    expect(document.querySelector('.lw-context-timeline textarea')).toHaveValue('En cours')
  })

  it('fermée par le bouton : aucune entrée de trop ne reste dans l’historique', async () => {
    await ouvrirFiche()
    await ouvrirNote()
    await waitFor(() => expect(window.history.state).not.toEqual({ fiche: 'ouverte' }))
    fireEvent.click(within(feuille()).getByRole('button', { name: 'Fermer' }))
    await fermee()
    await waitFor(() => expect(window.history.state).toEqual({ fiche: 'ouverte' }))
  })
})

describe('Note — là où rien ne change', () => {
  it('à l’ordinateur, « n » met le curseur dans la note du rail, sans feuille', async () => {
    ecran(false)
    await ouvrirFiche()
    fireEvent.keyDown(document.body, { key: 'n' })
    await waitFor(() => expect(document.querySelector('.lw-context-timeline textarea')).toHaveFocus())
    expect(feuille()).toBeNull()
  })

  it('au téléphone sans le droit d’écrire : l’onglet Historique, jamais une feuille qui refuserait', async () => {
    await ouvrirFiche({}, { role: 'viewer' })
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Activités/ }))
    fireEvent.click(boutonNote())
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Historique' })).toHaveAttribute('data-state', 'active'))
    expect(feuille()).toBeNull()
  })
})
