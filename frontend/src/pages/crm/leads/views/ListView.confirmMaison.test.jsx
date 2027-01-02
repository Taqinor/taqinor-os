import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../../design/ThemeProvider'
import { ConfirmProvider } from '../../../../providers/ConfirmProvider'
import crmReducer from '../../../../features/crm/store/crmSlice'

/* ALEA22 — la suppression d'un lead passe par le dialogue de confirmation
   MAISON (jamais `window.confirm`), et l'échec 409 « lead lié à un devis »
   s'affiche dans un toast (jamais `window.alert`). Réducteur et vue RÉELS ;
   seul l'appel réseau `crmApi.deleteLead` est simulé. */

const { deleteLead, archiverLead, toastError, toastWithUndo } = vi.hoisted(() => ({
  deleteLead: vi.fn(),
  archiverLead: vi.fn(),
  toastError: vi.fn(),
  toastWithUndo: vi.fn(),
}))
vi.mock('../../../../api/crmApi', () => ({
  default: {
    deleteLead: (...a) => deleteLead(...a), restaurerCorbeille: vi.fn(),
    archiverLead: (...a) => archiverLead(...a),
  },
}))
vi.mock('../../../../lib/toast', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    toastError: (...a) => toastError(...a),
    toastWithUndo: (...a) => toastWithUndo(...a),
  }
})

import ListView from './ListView'
import { SIGNE_INTERCEPT } from '../signeIntercept'
import { polyfillResizeObserver } from '../../../../test/selectNatif'

beforeAll(polyfillResizeObserver)

const LEAD = {
  id: 9, nom: 'Benali', prenom: 'Aziz', stage: 'NEW', is_archived: false,
  date_creation: '2026-09-01T10:00:00Z', score: 10, devis: [], tags: [],
}

function rendre({ lead = LEAD, onInlineSave } = {}) {
  const store = configureStore({
    reducer: {
      crm: crmReducer,
      auth: (s = { role: 'admin', permissions: [], user: { id: 1 } }) => s,
    },
  })
  return render(
    <Provider store={store}>
      <ThemeProvider>
        <MemoryRouter>
          <ConfirmProvider>
            <ListView leads={[lead]} onRefetch={vi.fn()} onInlineSave={onInlineSave} />
          </ConfirmProvider>
        </MemoryRouter>
      </ThemeProvider>
    </Provider>,
  )
}

let confirmNatif
let alertNatif
beforeEach(() => {
  vi.clearAllMocks()
  // L5F-169 — « Actions » est une colonne au choix : montrée ici, tout est coché.
  localStorage.setItem('taqinor.leads.columns.v2.columnPrefs', JSON.stringify({
    order: [], pinned: {}, widths: {}, hidden: {},
  }))
  confirmNatif = vi.spyOn(window, 'confirm').mockReturnValue(true)
  alertNatif = vi.spyOn(window, 'alert').mockImplementation(() => {})
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

// « Supprimer » est rangé dans le menu « ⋯ » de la ligne.
async function supprimerDepuisLeMenu(user) {
  await user.click(await screen.findByRole('button', { name: 'Actions du lead' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Supprimer' }))
}

describe('AERR113 — ListView : archiver/supprimer nomment le lead', () => {
  it('Archiver depuis la liste : confirmation qui nomme le lead', async () => {
    archiverLead.mockResolvedValue({ data: { ...LEAD, is_archived: true } })
    const user = userEvent.setup()
    rendre()
    await user.click(await screen.findByRole('button', { name: 'Archiver' }))
    let dialogue = await screen.findByRole('alertdialog')
    expect(dialogue).toHaveTextContent('Archiver « Benali Aziz » ?')
    await user.click([...dialogue.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'Annuler'))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(archiverLead).not.toHaveBeenCalled()

    // CAD177 — le verrou anti-double-clic du Button tombe après 400 ms sans
    // rendu du bouton (Annuler ne le re-rend pas).
    await new Promise((r) => setTimeout(r, 450))
    await user.click(screen.getByRole('button', { name: 'Archiver' }))
    dialogue = await screen.findByRole('alertdialog')
    await user.click([...dialogue.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'Archiver'))
    await waitFor(() => expect(archiverLead).toHaveBeenCalledWith(9))
    expect(archiverLead).toHaveBeenCalledTimes(1)
  })

  it('Supprimer : la boîte nomme le lead', async () => {
    const user = userEvent.setup()
    rendre()
    await supprimerDepuisLeMenu(user)
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Benali Aziz')
  })
})

describe('ListView — relevé du point d\'eau requis (R11-30)', () => {
  it('« Devis auto » désactivé, la raison au survol', async () => {
    rendre({ lead: { ...LEAD, devis_auto: { pret: true, visite_point_eau_avant_devis: {
      requise: true, motifs: ["niveau d'eau du forage inconnu"], motifs_detail: [] } } } })
    const bouton = await screen.findByRole('button', { name: /Devis auto/ })
    expect(bouton.disabled).toBe(true)
    expect(bouton.title).toBe("Relevé du point d'eau à faire avant le devis : niveau d'eau du forage inconnu")
  })
})

describe('ALEA22 — ListView : confirmation maison', () => {
  it('Supprimer → dialogue maison rendu, aucun window.confirm', async () => {
    deleteLead.mockResolvedValue({ data: { corbeille_id: 3 } })
    const user = userEvent.setup()
    rendre()
    await supprimerDepuisLeMenu(user)
    const dialogue = await screen.findByRole('alertdialog')
    expect(dialogue).toHaveTextContent(/Supprimer ce lead/)
    expect(confirmNatif).not.toHaveBeenCalled()
    expect(deleteLead).not.toHaveBeenCalled()
    const bouton = [...dialogue.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'Supprimer')
    await user.click(bouton)
    await waitFor(() => expect(deleteLead).toHaveBeenCalledWith(9))
  })

  it('Annuler dans le dialogue → rien n’est supprimé', async () => {
    const user = userEvent.setup()
    rendre()
    await supprimerDepuisLeMenu(user)
    const dialogue = await screen.findByRole('alertdialog')
    await user.click([...dialogue.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'Annuler'))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(deleteLead).not.toHaveBeenCalled()
  })

  it('409 « lead lié à un devis » → toast d’erreur, aucun window.alert', async () => {
    deleteLead.mockRejectedValue({
      response: { status: 409, data: { detail: 'Ce lead est lié à un devis.' } },
    })
    const user = userEvent.setup()
    rendre()
    await supprimerDepuisLeMenu(user)
    const dialogue = await screen.findByRole('alertdialog')
    await user.click([...dialogue.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'Supprimer'))
    await waitFor(() => expect(toastError).toHaveBeenCalled())
    expect(alertNatif).not.toHaveBeenCalled()
  })
})

/* ERR-W33-INLINE-STAGE — la cellule Stade passe par l'enveloppe d'undo : ses
   marqueurs doivent atteindre l'enregistrement (sinon 409 après que
   l'utilisatrice a choisi sa raison), et l'annulation doit porter `undo`. */
describe('ListView : marqueurs de la cellule Stade à travers l’undo', () => {
  const choisirEtape = async (user, etape) => {
    await user.click(screen.getByRole('button', { name: /Nouveau|Contacté/ }))
    const select = document.querySelector('select.ie-input')
    fireEvent.change(select, { target: { value: etape } })
    fireEvent.blur(select)
  }

  it('Froid : la raison choisie part avec le PATCH, « Annuler » renvoie l’étape d’avant', async () => {
    const onInlineSave = vi.fn(() => Promise.resolve({}))
    const user = userEvent.setup()
    rendre({ onInlineSave })
    await choisirEtape(user, 'COLD')
    const bouton = await screen.findByRole('button', { name: 'Mettre au Froid' })
    fireEvent.change(screen.getByLabelText('Raison de mise au Froid'), { target: { value: 'budget' } })
    fireEvent.click(bouton)
    await waitFor(() => expect(onInlineSave).toHaveBeenCalledWith(
      LEAD, 'stage', 'COLD', expect.objectContaining({ parcRaison: 'budget' })))
    await waitFor(() => expect(toastWithUndo).toHaveBeenCalledTimes(1))
    await toastWithUndo.mock.calls[0][0].onUndo()
    expect(onInlineSave).toHaveBeenLastCalledWith(LEAD, 'stage', 'NEW', { undo: true })
  })

  it('fiche signée vers le Froid : ni question ni raison, la demande part et le serveur refuse', async () => {
    const onInlineSave = vi.fn(() => Promise.reject({ stage: ['Cette fiche est signée.'] }))
    const user = userEvent.setup()
    const signee = { ...LEAD, stage: 'SIGNED' }
    rendre({ onInlineSave, lead: signee })
    await user.click(screen.getByRole('button', { name: /Signé/ }))
    const select = document.querySelector('select.ie-input')
    fireEvent.change(select, { target: { value: 'COLD' } })
    fireEvent.blur(select)
    await waitFor(() => expect(onInlineSave).toHaveBeenCalledTimes(1))
    expect(onInlineSave.mock.calls[0].slice(0, 3)).toEqual([signee, 'stage', 'COLD'])
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.queryByLabelText('Raison de mise au Froid')).toBeNull()
    expect(toastWithUndo).not.toHaveBeenCalled()
  })

  it('Froid refusé par le serveur : aucun « Annuler » pour un changement qui n’a pas eu lieu', async () => {
    const onInlineSave = vi.fn(() => Promise.reject({ detail: 'Refusé.' }))
    const user = userEvent.setup()
    rendre({ onInlineSave })
    await choisirEtape(user, 'COLD')
    const bouton = await screen.findByRole('button', { name: 'Mettre au Froid' })
    fireEvent.change(screen.getByLabelText('Raison de mise au Froid'), { target: { value: 'budget' } })
    fireEvent.click(bouton)
    await waitFor(() => expect(onInlineSave).toHaveBeenCalledTimes(1))
    // L5F-308 — le refus reste sous la raison ; le dialogue quitté, la cellule n'a pas bougé.
    expect(await screen.findByText('Refusé.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.getByRole('button', { name: /Nouveau/ })).toBeInTheDocument())
    expect(toastWithUndo).not.toHaveBeenCalled()
  })

  it('avancée : « Annuler » renvoie l’étape d’avant avec le marqueur undo', async () => {
    const onInlineSave = vi.fn(() => Promise.resolve({}))
    const user = userEvent.setup()
    rendre({ onInlineSave })
    await choisirEtape(user, 'CONTACTED')
    await waitFor(() => expect(toastWithUndo).toHaveBeenCalled())
    expect(onInlineSave).toHaveBeenCalledWith(
      LEAD, 'stage', 'CONTACTED', { confirmeRecul: false, parcRaison: undefined })
    await toastWithUndo.mock.calls[0][0].onUndo()
    expect(onInlineSave).toHaveBeenLastCalledWith(LEAD, 'stage', 'NEW', { undo: true })
  })

  it('« Signé » : le dialogue s’ouvre sans faux toast d’erreur', async () => {
    const onInlineSave = vi.fn(() => Promise.reject(SIGNE_INTERCEPT))
    const user = userEvent.setup()
    rendre({ onInlineSave })
    await choisirEtape(user, 'SIGNED')
    await waitFor(() => expect(onInlineSave).toHaveBeenCalled())
    expect(toastError).not.toHaveBeenCalled()
    expect(toastWithUndo).not.toHaveBeenCalled()
  })
})

describe('D-CHL5-61 — client qui ne veut plus être contacté : la liste', () => {
  it('le lien WhatsApp laisse place à sa raison, « Appeler » reste', async () => {
    rendre({ lead: { ...LEAD, telephone: '0612345678', whatsapp: '0612345678', ne_plus_contacter: true } })
    expect(await screen.findByRole('img', { name: 'Ce client ne veut plus être contacté : pas de message WhatsApp.' })).toBeInTheDocument()
    expect(document.querySelector('a[href*="wa.me"]')).toBeNull()
    expect(document.querySelector('.lv-lead-contact a[href^="tel:"]')).not.toBeNull()
  })
})
