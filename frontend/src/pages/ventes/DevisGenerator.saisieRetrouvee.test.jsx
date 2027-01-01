// Ventes L5, lot 5 — l'éditeur de devis sur un devis de 39 lignes :
//   V-E-11 un seul bouton pour enregistrer, qui dit qu'il attend ;
//   V-E-12 la saisie est retrouvée après un enregistrement refusé, une session
//          expirée ou un rechargement, sans clic ; jamais celle d'un autre compte ;
//   V-E-15 le clavier parcourt les lignes dans l'ordre et enregistre.
// Écran RÉEL, API mockées. (La géométrie — total visible après défilement à
// 390 / 1 024 / 1 440 px — demande un vrai navigateur : e2e/devis-editeur-l5.spec.js.)
//
// Run : npx vitest run src/pages/ventes/DevisGenerator.saisieRetrouvee.test.jsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  DEVIS_EDITION, PANNEAU, attendreEdition, preparerApisGenerateur, renderGenerateurEdition, renderGenerateurPage,
} from '../../test/generateurEmbarque'

vi.mock('../../api/crmApi', async () => (await import('../../test/mocksApiDevis.js')).crmApiMock({
  getClient: vi.fn(() => Promise.resolve({ data: null })),
}))
vi.mock('../../api/stockApi', async () => (await import('../../test/mocksApiDevis.js')).stockApiMock())
vi.mock('../../api/parametresApi', async () => (await import('../../test/mocksApiDevis.js')).parametresApiMock())
vi.mock('../../api/ventesApi', async () => (await import('../../test/mocksApiDevis.js')).ventesApiMock())

import crmApi from '../../api/crmApi'
import stockApi from '../../api/stockApi'
import ventesApi from '../../api/ventesApi'

const CLE = 'taqinor:draft:devis:edit:42'
const NOUVEAU = 'taqinor:draft:devis:new'
const DEVIS_39 = {
  ...DEVIS_EDITION,
  lignes: Array.from({ length: 39 }, (_, i) => ({
    ...DEVIS_EDITION.lignes[i === 1 ? 1 : 0], id: i + 1, ordre: i,
  })),
}
const lu = (cle) => JSON.parse(window.localStorage.getItem(cle) || 'null')
const qte = (i) => document.querySelectorAll('input[data-role="line-qty"]')[i]
const boutonsEnregistrer = () => screen.getAllByRole('button')
  .filter((b) => b.getAttribute('type') === 'submit' && (b.getAttribute('form') === 'gen-form' || b.closest('#gen-form')))
// Recharger la page : l'écran est démonté (ce que le navigateur annonce par `pagehide`), puis remonté.
const recharger = (route) => {
  window.dispatchEvent(new Event('pagehide'))
  cleanup()
  return renderGenerateurPage(route)
}

beforeEach(() => {
  preparerApisGenerateur({ stockApi, ventesApi, devis: DEVIS_39 })
  crmApi.getLead.mockResolvedValue({ data: null })
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
})

describe('V-E-11 — un seul bouton', () => {
  it('39 lignes : un seul bouton d’enregistrement, et le total dit ce qu’il compte', async () => {
    renderGenerateurPage()
    await screen.findByRole('button', { name: 'Enregistrer les modifications' })
    await waitFor(() => expect(document.querySelectorAll('tr[data-line-key]')).toHaveLength(39))
    expect(boutonsEnregistrer()).toHaveLength(1)
    expect(within(screen.getByTestId('gen-barre-actions')).getByText('Total TTC, 39 lignes')).toBeTruthy()
  })

  it('création : un seul bouton « Créer le devis »', async () => {
    renderGenerateurPage('/ventes/devis/nouveau')
    await screen.findByRole('button', { name: 'Créer le devis' })
    expect(boutonsEnregistrer()).toHaveLength(1)
  })

  it('pendant l’enregistrement, le bouton le dit et n’accepte pas un second clic', async () => {
    let repondre
    ventesApi.replaceLignesDevis.mockReturnValue(new Promise((r) => { repondre = r }))
    renderGenerateurPage()
    await attendreEdition({ designation: null })
    await waitFor(() => expect(qte(0)).toBeTruthy())
    fireEvent.change(qte(0), { target: { value: '9' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }))
    const attente = await screen.findByRole('button', { name: 'Enregistrement...' })
    expect(attente).toBeDisabled()
    expect(attente).toHaveAttribute('aria-busy', 'true')
    repondre({ data: { updated_at: '2026-10-09T09:30:00Z' } })
  })
})

describe('V-E-12 — la saisie est retrouvée', () => {
  it('édition : session expirée à l’enregistrement, page rouverte ⇒ lignes remises en place sans clic', async () => {
    ventesApi.replaceLignesDevis.mockRejectedValue({ response: { status: 401, data: {} } })
    renderGenerateurPage()
    await attendreEdition({ designation: null })
    await waitFor(() => expect(qte(38)).toBeTruthy())
    fireEvent.pointerDown(qte(38))
    fireEvent.change(qte(38), { target: { value: '12.5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }))
    await waitFor(() => expect(ventesApi.replaceLignesDevis).toHaveBeenCalled())
    // Le refus du serveur est amené sous les yeux, et rien n'est vidé à l'écran.
    await waitFor(() => expect(window.HTMLElement.prototype.scrollIntoView).toHaveBeenCalled())
    expect(qte(38).value).toBe('12.5')

    recharger()
    expect(await screen.findByTestId('draft-repris-banner')).toHaveTextContent(/Votre saisie .*remise en place/)
    expect(qte(38).value).toBe('12.5')
    expect(screen.queryByTestId('draft-restore-banner')).toBeNull()
    // Ce qui vient d'être remis n'est PAS « déjà enregistré », même passée la fenêtre de référence (1,5 s).
    await new Promise((r) => setTimeout(r, 1700))
    fireEvent.pointerDown(document.body)
    expect(screen.getByTestId('gen-barre-non-enregistre')).toBeTruthy()
  }, 20000)

  it('création : frappe puis fermeture immédiate (avant les 800 ms) ⇒ retrouvée, un second rechargement aussi', async () => {
    renderGenerateurPage('/ventes/devis/nouveau')
    await waitFor(() => expect(qte(0)).toBeTruthy())
    fireEvent.change(qte(0), { target: { value: '7.25' } })
    recharger('/ventes/devis/nouveau')
    await screen.findByTestId('draft-repris-banner')
    expect(qte(0).value).toBe('7.25')
    expect(lu(NOUVEAU).auteur).toBe(1)
    recharger('/ventes/devis/nouveau')
    await screen.findByTestId('draft-repris-banner')
    expect(qte(0).value).toBe('7.25')
  })

  it('arrivée par un client : le pré-remplissage n’écrase pas la facture remise en place', async () => {
    window.localStorage.setItem('taqinor:draft:devis:client:9', JSON.stringify({
      savedAt: new Date().toISOString(), auteur: 1, data: { clientId: '9', fHiver: '1234', consoMensuelle: '321' },
    }))
    ventesApi.getPrefillSite.mockResolvedValue({ data: { profil: { facture_hiver: '9999', conso_mensuelle_kwh: 800 } } })
    renderGenerateurPage('/ventes/devis/nouveau?client=9')
    await screen.findByTestId('draft-repris-banner')
    await new Promise((r) => setTimeout(r, 200))
    expect(screen.getByDisplayValue('1234')).toBeTruthy()
    expect(screen.queryByDisplayValue('9999')).toBeNull()
  })

  it('arrivée par un lead : la saisie revient, la fiche ne la réécrit pas', async () => {
    window.localStorage.setItem('taqinor:draft:devis:lead:7', JSON.stringify({
      savedAt: new Date().toISOString(), auteur: 1, data: { leadId: '7', fHiver: '1234', note: 'Toit nord' },
    }))
    crmApi.getLead.mockResolvedValue({ data: { id: 7, nom: 'Karim', facture_hiver: '2000', ete_differente: false } })
    renderGenerateurPage('/ventes/devis/nouveau?lead=7')
    await screen.findByTestId('draft-repris-banner')
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 200))
    expect(screen.getByDisplayValue('1234')).toBeTruthy()
    expect(screen.getByDisplayValue('Toit nord')).toBeTruthy()
    expect(screen.queryByDisplayValue('2000')).toBeNull()
  })

  it('arrivée par un lead sans rien toucher : le pré-remplissage n’est pas une saisie, rien n’est gardé', async () => {
    crmApi.getLead.mockResolvedValue({ data: { id: 7, nom: 'Karim', facture_hiver: '2000', ete_differente: false } })
    renderGenerateurPage('/ventes/devis/nouveau?lead=7')
    await waitFor(() => expect(screen.getAllByDisplayValue('2000').length).toBeGreaterThan(0))
    await new Promise((r) => setTimeout(r, 1000))
    window.dispatchEvent(new Event('pagehide'))
    cleanup()
    expect(Object.keys(window.localStorage).filter((c) => c.startsWith('taqinor:draft:devis'))).toEqual([])
  })

  it('« Repartir de zéro » : la saisie est effacée, l’écran revient au devis enregistré', async () => {
    window.localStorage.setItem(CLE, JSON.stringify({
      savedAt: new Date().toISOString(), version: DEVIS_39.updated_at, auteur: 1, data: { note: 'à jeter' },
    }))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderGenerateurPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Repartir de zéro' }))
    await waitFor(() => expect(screen.queryByTestId('draft-repris-banner')).toBeNull())
    await attendreEdition({ designation: null })
    expect(screen.queryByDisplayValue('à jeter')).toBeNull()
    expect(window.localStorage.getItem(CLE)).toBeNull()
  })

  it('poste partagé : la saisie d’un autre compte n’est ni montrée ni écrasée', async () => {
    const autre = { savedAt: '2026-12-30T10:00:00Z', auteur: 2, data: { note: 'à Meryem' } }
    window.localStorage.setItem(NOUVEAU, JSON.stringify(autre))
    renderGenerateurPage('/ventes/devis/nouveau')
    await waitFor(() => expect(qte(0)).toBeTruthy())
    expect(screen.queryByDisplayValue('à Meryem')).toBeNull()
    expect(screen.queryByTestId('draft-restore-banner')).toBeNull()
    fireEvent.change(qte(0), { target: { value: '3' } })
    window.dispatchEvent(new Event('pagehide'))
    expect(lu(NOUVEAU)).toEqual(autre)
    expect(lu(`${NOUVEAU}:u1`).auteur).toBe(1)
  })

  it('« Abandonner » confirmé : la saisie ne revient pas toute seule', async () => {
    const onCancel = vi.fn()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const vue = renderGenerateurEdition({ onCancel })
    await attendreEdition({ designation: null })
    await waitFor(() => expect(qte(0)).toBeTruthy())
    fireEvent.pointerDown(qte(0))
    fireEvent.change(qte(0), { target: { value: '5' } })
    fireEvent.click(within(screen.getByTestId('gen-barre-actions')).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(onCancel).toHaveBeenCalled())
    vue.unmount()
    expect(window.localStorage.getItem(CLE)).toBeNull()
  })
})

describe('V-E-15 — au clavier', () => {
  it('Entrée descend la colonne ligne après ligne, Tab passe à la case suivante, Ctrl+S enregistre', async () => {
    const user = userEvent.setup()
    renderGenerateurPage()
    await attendreEdition({ designation: null })
    await waitFor(() => expect(qte(38)).toBeTruthy())
    qte(0).focus()
    for (let i = 1; i < 39; i += 1) {
      await user.keyboard('{Enter}')
      expect(document.activeElement).toBe(qte(i))
    }
    expect(ventesApi.replaceLignesDevis).not.toHaveBeenCalled()
    const ligne = qte(38).closest('tr')
    await user.tab()
    expect(ligne.contains(document.activeElement)).toBe(true)
    expect(document.activeElement).not.toBe(qte(38))
    fireEvent.change(qte(38), { target: { value: '4' } })
    await user.keyboard('{Control>}s{/Control}')
    await waitFor(() => expect(ventesApi.replaceLignesDevis).toHaveBeenCalledTimes(1))
    expect(PANNEAU.id).toBe(ventesApi.replaceLignesDevis.mock.calls[0][1][0].produit * 1)
  }, 20000)
})
