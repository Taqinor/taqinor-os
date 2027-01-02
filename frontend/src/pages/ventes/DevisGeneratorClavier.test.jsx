// EDC5 — clavier de l'Édition complète : Entrée n'enregistre JAMAIS le devis
// (la soumission implicite du navigateur faisait quitter l'éditeur) ; Entrée
// dans une cellule de la table passe au même champ de la ligne suivante, et
// sur la dernière ligne ajoute une ligne ; Ctrl/Cmd+S enregistre (même chemin
// qu'un clic) ; Entrée dans le ProduitPicker ouvert garde son sens (sélection).
//
// `user-event` simule la soumission implicite (Entrée dans un champ ⇒ clic du
// bouton submit) : sans la garde, ces tests verraient `replaceLignesDevis`.
// Écran RÉEL rendu, API mockées.
//
// Ventes L5, lot 5 — même écran, devis de 39 lignes : V-E-11 (un seul bouton), V-E-12 (la saisie est retrouvée),
// V-E-15 (toute la colonne au clavier). La géométrie demande un vrai navigateur : e2e/devis-edition-complete.spec.js.
// Run : npx vitest run src/pages/ventes/DevisGeneratorClavier.test.jsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  DEVIS_EDITION, PANNEAU, ONDULEUR, makeStoreGenerateur, renderGenerateurEdition, renderGenerateurPage,
  preparerApisGenerateur, attendreEdition,
} from '../../test/generateurEmbarque'

// EDC (gardes CI) : fabriques partagées — src/test/mocksApiDevis.js.
vi.mock('../../api/crmApi', async () => (await import('../../test/mocksApiDevis.js')).crmApiMock({
  getClient: vi.fn(() => Promise.resolve({ data: null })),
}))
vi.mock('../../api/stockApi', async () => (await import('../../test/mocksApiDevis.js')).stockApiMock())
vi.mock('../../api/parametresApi', async () => (await import('../../test/mocksApiDevis.js')).parametresApiMock())
vi.mock('../../api/ventesApi', async () => (await import('../../test/mocksApiDevis.js')).ventesApiMock())

import crmApi from '../../api/crmApi'
import stockApi from '../../api/stockApi'
import ventesApi from '../../api/ventesApi'

const PANNEAU_JINKO = {
  id: 103, nom: 'Panneau Jinko Tiger 600W', prix_vente: 1000, tva: 10,
  is_archived: false, prix_achat: 700,
}

// Commercial responsable + `stock_creer` : la désignation est modifiable (QP2)
// — c'est elle qui reçoit le focus d'une ligne ajoutée par Entrée.
const RENOMMEUR = { roleNom: 'Commercial responsable', permissions: ['stock_creer'] }

const lignes = () => [...document.querySelectorAll('table.lines-table tbody tr[data-line-key]')]
const qteDe = (tr) => tr.querySelector('[data-role="line-qty"]')
const pause = (ms) => new Promise((r) => setTimeout(r, ms))

beforeEach(() => preparerApisGenerateur({
  stockApi, ventesApi, produits: [PANNEAU, PANNEAU_JINKO, ONDULEUR],
}))

async function ouvrir({ peutRenommer = true } = {}) {
  renderGenerateurEdition({}, { store: makeStoreGenerateur(peutRenommer ? RENOMMEUR : {}) })
  await attendreEdition({ designation: ONDULEUR.nom })
}

describe('EDC5 — Entrée n\'enregistre jamais le devis', () => {
  it('Entrée dans « Qté » : aucune soumission, focus sur la Qté de la ligne suivante', async () => {
    const user = userEvent.setup()
    await ouvrir()
    const [premiere, seconde] = lignes()
    await user.click(qteDe(premiere))
    await user.keyboard('{Enter}')
    await pause(300)
    expect(ventesApi.replaceLignesDevis).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(qteDe(seconde))
    // Écran inchangé : toujours l'éditeur, même nombre de lignes.
    expect(screen.getByRole('button', { name: /Enregistrer les modifications/ })).toBeInTheDocument()
    expect(lignes()).toHaveLength(2)
  })

  it('Entrée dans « Prix unit. » de la dernière ligne : une ligne de plus, focus sur sa désignation', async () => {
    const user = userEvent.setup()
    await ouvrir()
    const derniere = lignes().at(-1)
    await user.click(derniere.querySelector('td[data-label="Prix unit. TTC"] input'))
    await user.keyboard('{Enter}')
    await waitFor(() => expect(lignes()).toHaveLength(3))
    const nouvelle = lignes().at(-1)
    await waitFor(() => expect(document.activeElement)
      .toBe(nouvelle.querySelector('td[data-label="Désignation"] input')))
    expect(ventesApi.replaceLignesDevis).not.toHaveBeenCalled()
  })

  it('rôle sans droit de renommer (désignation verrouillée) : la ligne ajoutée reçoit le focus sur son sélecteur produit', async () => {
    const user = userEvent.setup()
    await ouvrir({ peutRenommer: false })
    await user.click(qteDe(lignes().at(-1)))
    await user.keyboard('{Enter}')
    await waitFor(() => expect(lignes()).toHaveLength(3))
    const nouvelle = lignes().at(-1)
    await waitFor(() => expect(document.activeElement)
      .toBe(within(nouvelle.querySelector('td[data-label="Produit (stock)"]')).getByRole('button')))
    expect(ventesApi.replaceLignesDevis).not.toHaveBeenCalled()
  })

  it('Entrée dans un champ hors table (puissance cible) et dans la désignation : aucune soumission', async () => {
    const user = userEvent.setup()
    await ouvrir()
    await user.click(screen.getByLabelText('Puissance cible (kWc)'))
    await user.keyboard('{Enter}')
    await user.click(lignes()[0].querySelector('td[data-label="Désignation"] input'))
    await user.keyboard('{Enter}')
    await pause(300)
    expect(ventesApi.replaceLignesDevis).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /Enregistrer les modifications/ })).toBeInTheDocument()
  })

  it('Ctrl+S : enregistre UNE fois, par le chemin normal (replace-lines)', async () => {
    const user = userEvent.setup()
    await ouvrir()
    await user.click(screen.getByPlaceholderText(/Conditions particulières/))
    await user.keyboard('{Control>}s{/Control}')
    await waitFor(() => expect(ventesApi.replaceLignesDevis).toHaveBeenCalledTimes(1))
    expect(ventesApi.replaceLignesDevis.mock.calls[0][0]).toBe(42)
    await pause(200)
    expect(ventesApi.replaceLignesDevis).toHaveBeenCalledTimes(1)
  })

  it('Ctrl+Entrée dans une cellule : enregistre aussi', async () => {
    const user = userEvent.setup()
    await ouvrir()
    await user.click(qteDe(lignes()[0]))
    await user.keyboard('{Control>}{Enter}{/Control}')
    await waitFor(() => expect(ventesApi.replaceLignesDevis).toHaveBeenCalledTimes(1))
  })

  it('Entrée dans le ProduitPicker ouvert garde son sens : elle SÉLECTIONNE, sans soumettre', async () => {
    const user = userEvent.setup()
    await ouvrir()
    const premiere = lignes()[0]
    const cellule = premiere.querySelector('td[data-label="Produit (stock)"]')
    await user.click(within(cellule).getByRole('button', { name: /Canadien Solar/ }))
    const recherche = await screen.findByPlaceholderText(/Chercher un produit/)
    await user.type(recherche, 'Jinko')
    await user.keyboard('{Enter}')
    await waitFor(() => expect(within(cellule).getByRole('button', { name: /Jinko Tiger/ })).toBeInTheDocument())
    await waitFor(() => expect(premiere.querySelector('td[data-label="Désignation"] input'))
      .toHaveValue(PANNEAU_JINKO.nom))
    await pause(200)
    expect(ventesApi.replaceLignesDevis).not.toHaveBeenCalled()
    expect(lignes()).toHaveLength(2)
  })
})

// ═══ Ventes L5, lot 5 ═══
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

const preparer39 = () => {
  preparerApisGenerateur({ stockApi, ventesApi, devis: DEVIS_39 })
  crmApi.getLead.mockResolvedValue({ data: null })
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
}

describe('V-E-11 — un seul bouton', () => {
  beforeEach(preparer39)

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
  beforeEach(preparer39)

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
  beforeEach(preparer39)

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

  // Tab jusqu'à l'élément attendu : il est donc atteignable sans souris, dans l'ordre de la page.
  const tabulerJusqua = async (user, trouver, max = 120) => {
    for (let i = 0; i < max; i += 1) {
      const cible = trouver()
      if (cible && document.activeElement === cible) return cible
      await user.tab()
    }
    throw new Error('jamais atteint au clavier')
  }

  it('sans souris : chercher le client, chercher un produit, saisir la quantité, créer le devis', async () => {
    const user = userEvent.setup()
    // Le serveur filtre sur ce qui est tapé (`search`).
    crmApi.getClients.mockImplementation((criteres) => Promise.resolve({
      data: [{ id: 9, nom: 'Karim Alaoui' }, { id: 10, nom: 'Salma Idrissi' }]
        .filter((c) => c.nom.includes(criteres?.search ?? '')),
    }))
    crmApi.getClient.mockResolvedValue({ data: { id: 10, nom: 'Salma Idrissi' } })
    ventesApi.createDevisAtomic = vi.fn().mockResolvedValue({ data: { id: 900, reference: 'DEV-202610-0900' } })
    renderGenerateurPage('/ventes/devis/nouveau')
    await waitFor(() => expect(qte(0)).toBeTruthy())

    const client = await tabulerJusqua(user, () => document.getElementById('gen-client'))
    await user.keyboard('{Enter}')
    await user.keyboard('Salma')
    await screen.findByRole('option', { name: /Salma Idrissi/ })
    await waitFor(() => expect(screen.queryByRole('option', { name: /Karim/ })).toBeNull())
    await user.keyboard('{Enter}')
    await waitFor(() => expect(client).toHaveTextContent('Salma Idrissi'))

    const choisirProduit = async (ligne, texte) => {
      const cellule = () => lignes()[ligne]?.querySelector('td[data-label="Produit (stock)"]')
      await tabulerJusqua(user, () => cellule()?.querySelector('button'))
      await user.keyboard('{Enter}')
      await user.type(await screen.findByPlaceholderText(/Chercher un produit/), texte)
      await user.keyboard('{Enter}')
      await waitFor(() => expect(cellule().querySelector('button')).toHaveTextContent(texte))
    }
    await choisirProduit(0, 'Panneau Canadien')
    await tabulerJusqua(user, () => qte(0))
    await user.keyboard('{Control>}a{/Control}8')
    await choisirProduit(1, 'Onduleur')
    await tabulerJusqua(user, () => qte(1))
    await user.keyboard('{Control>}a{/Control}1')
    await user.keyboard('{Control>}s{/Control}')
    // Les lignes du modèle restées sans produit sont annoncées (AGNR73) : le même Ctrl+S confirme, sans souris.
    await screen.findByTestId('lignes-ecartees')
    await user.keyboard('{Control>}s{/Control}')
    await waitFor(() => expect(ventesApi.createDevisAtomic,
      screen.queryByTestId('erreur-enregistrement')?.textContent).toHaveBeenCalledTimes(1))
    const [corps] = ventesApi.createDevisAtomic.mock.calls[0]
    expect(corps.client).toBe(10)
    expect(corps.lignes.map((l) => [l.produit * 1, l.quantite * 1])).toEqual([[PANNEAU.id, 8], [ONDULEUR.id, 1]])
  }, 30000)

  it('l’éditeur ne réagit à aucune touche seule : lettres et chiffres hors d’un champ ne font rien', async () => {
    renderGenerateurPage()
    await attendreEdition({ designation: null })
    await waitFor(() => expect(qte(38)).toBeTruthy())
    const bouton = screen.getByRole('button', { name: 'Enregistrer les modifications' })
    bouton.focus()
    for (const key of 'abcdefghijklmnopqrstuvwxyz0123456789?/') {
      expect(fireEvent.keyDown(bouton, { key }), `touche « ${key} »`).toBe(true) // jamais retenue par l'écran
    }
    expect(document.activeElement).toBe(bouton)
    expect(lignes()).toHaveLength(39)
    expect(screen.queryByTestId('gen-barre-non-enregistre')).toBeNull()
    expect(ventesApi.replaceLignesDevis).not.toHaveBeenCalled()
  })
})
