import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import DevisRow from './DevisRow'
import { actionPrincipale } from './actionPrincipale.js'
import { menuDevis } from './actionsDevis.js'
import { contenuDuMenu } from '../devisList.testHelpers.jsx'
import visitesApi from '../../../api/visitesApi'

vi.mock('../../../api/visitesApi', () => ({ default: { getVisitesResume: vi.fn() } }))
import { exempleContrat } from '../../../test/fixtures/contractSamples'

// ADEV8 — le VRAI DevisRow est rendu ; une version envoyée REMPLACÉE
// (is_active=false) n'offre ni Relancer / Accepter / Refuser / Copier le lien
// et affiche « Remplacée par <réf> ». La version active garde tous ses gestes.
afterEach(() => cleanup())

const noop = () => {}
function ctx() {
  return {
    selectedIds: [], toggleSelected: noop, histoCache: {}, lectureClientCache: {},
    variantesEtat: {}, superieurStatus: {}, pdfGenerating: {}, pdfDownloading: {}, pdfSlowPoll: {}, convertingId: null, basculerVersions: noop, toggleHistorique: noop,
    canValiderVente: true, canDelete: true, role: 'admin',
    dispatch: noop, navigate: noop, setFacturerTarget: noop, setRoofOpenId: noop,
  }
}
function rendre(d, auth = { user: {} }, plus = {}) {
  const store = configureStore({
    reducer: { auth: (s = auth) => s, ventes: (s = {}) => s },
  })
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <table><tbody><DevisRow d={d} ctx={{ ...ctx(), ...plus }} /></tbody></table>
      </MemoryRouter>
    </Provider>,
  )
}
const BASE = {
  id: 1, reference: 'DEV-1', statut: 'envoye', version: 1, client_nom: 'X',
  total_ttc: 1000, is_active: true,
}

describe('ADEV8 — version remplacée en lecture seule', () => {
  it('V1 remplacée : aucun geste, libellé « Remplacée par »', async () => {
    rendre({ ...BASE, is_active: false, superseded_by_ref: 'DEV-2' })
    expect(screen.queryByRole('button', { name: /relancer/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /accepter/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /refuser/i })).toBeNull()
    expect(screen.getByTestId('devis-remplacee-par').textContent).toMatch(/Remplacée par DEV-2/)
    expect((await contenuDuMenu(screen.getByRole('table'))).toutes.join()).not.toMatch(/Copier le lien du client|sans prévenir/)
  })

  it('V2 active : garde tous ses gestes', async () => {
    rendre({ ...BASE, reference: 'DEV-2', version: 2 })
    expect(screen.getByRole('button', { name: /relancer/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /accepter/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /refuser/i })).toBeTruthy()
    expect(screen.queryByTestId('devis-remplacee-par')).toBeNull()
    expect((await contenuDuMenu(screen.getByRole('table'))).toutes).toContain('Copier le lien du client')
  })
})

// D3 (relecture lot 5) — un devis réellement signé dit AVANT l'éditeur pourquoi
// il est fermé, au Directeur aussi ; accepté au bureau, il s'ouvre pour lui.
describe('D3 — « Modifier » d’un devis accepté, vu par le Directeur', () => {
  const RAISON = 'Devis signé électroniquement : il ne peut plus être modifié.'
  const ouvrir = async (extra) => {
    rendre({ ...BASE, statut: 'accepte', modifiable: false, ...extra }, undefined, { estDirecteur: true })
    await userEvent.click(screen.getByRole('button', { name: /plus d'actions/i }))
    return screen.getByRole('menuitem', { name: 'Modifier' })
  }

  it('signé par le client : éteint, la raison servie est écrite dessous', async () => {
    const editer = await ouvrir({ gel_par_statut: false, raison_non_modifiable: RAISON })
    expect(editer).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText(RAISON)).toBeTruthy()
  })

  it('accepté au bureau : allumé, aucune raison affichée', async () => {
    const editer = await ouvrir({ gel_par_statut: true, raison_non_modifiable: 'Devis accepté : révisez-le' })
    expect(editer).not.toHaveAttribute('aria-disabled', 'true')
    expect(screen.queryByText('Devis accepté : révisez-le')).toBeNull()
  })
})

// VNT79 — sur un accepté, le bouton unique « Facturer… » suit `vente.peut` et
// n'existe jamais sur une version remplacée (exemples committés vente_etat.json).
describe('VNT79 — « Facturer… » jamais sur une version remplacée', () => {
  const accepte = (variante) => {
    const ex = exempleContrat('ventes', 'vente_etat', variante)
    return {
      ...BASE, id: ex.id, reference: ex.reference, statut: 'accepte',
      is_active: ex.vente.est_tete, vente: ex.vente,
    }
  }

  it('V1 remplacée acceptée : aucun « Facturer… »', () => {
    rendre(accepte('exemple_version_remplacee'))
    expect(screen.queryByRole('button', { name: 'Facturer…' })).toBeNull()
  })

  it('tête acceptée : un seul « Facturer… »', () => {
    rendre(accepte('exemple'))
    expect(screen.getAllByRole('button', { name: /^Facturer/ })).toHaveLength(1)
  })

  // T4-V1-007 — « Facturé 0 · Payé 0 · Reste 34 000 » sur une vente de 49 000 : le
  // reste déduisait l'acompte en BROUILLON (non émis) sans le nommer. ACAL1241
  // (D-ADEV-7) : la puce dit le RESTE À PAYER, le brouillon est « prévu » à part.
  it('acompte en brouillon : reste à payer = prix convenu, acompte « prévu » à part', () => {
    rendre(accepte('exemple_acompte_brouillon'))
    const ligne = screen.getByRole('button', { name: /^Vente de / }).textContent.replace(/\s/g, ' ')
    expect(ligne).toMatch(/Reste à payer 49 000,00 MAD · Payé 0,00 MAD · Facturé 0,00 MAD · Prévu \(brouillon\) 15 000,00 MAD/)
    cleanup()
    rendre(accepte('exemple'))
    expect(screen.getByRole('button', { name: /^Vente de / }).textContent).not.toMatch(/brouillon/)
  })
})

// AVIS15/AVIS17 — lien « Visite technique » (statut + date) du lead du devis.
describe('AVIS15 — lien « Visite technique » du devis', () => {
  const AUTH = { user: {}, permissions: ['visites_voir'] }

  it('lien direct : la visite la plus récente du lead, en lien vers son écran', async () => {
    visitesApi.getVisitesResume.mockResolvedValue({ data: [
      { id: 5, statut: 'planifiee', statut_libelle: 'Planifiée', date_prevue: '2026-10-01', url: '/visites/5' },
      { id: 9, statut: 'validee', statut_libelle: 'Validée (feu vert)', date_prevue: '2026-11-17', heure_debut: '09:30', url: '/visites/9' },
    ] })
    rendre({ ...BASE, lead: 77, lead_nom: 'Aziz' }, AUTH)
    // AVIS335 — plus de bouton à déplier : le lien est direct.
    const lien = await screen.findByRole('link', { name: /Validée \(feu vert\)/ })
    expect(lien).toHaveAttribute('href', '/visites/9')
    expect(visitesApi.getVisitesResume).toHaveBeenCalledWith(expect.objectContaining({ lead: 77 }))
  })

  it('sans lead ou sans le droit visites_voir : aucun lien', () => {
    rendre({ ...BASE, lead: 77 })
    expect(screen.queryByText(/Visite technique/)).toBeNull()
    cleanup()
    rendre({ ...BASE, lead: null }, AUTH)
    expect(screen.queryByText(/Visite technique/)).toBeNull()
  })
})

describe('Chips BC / facture — ouvrent la liste filtrée sur le document', () => {
  it('porte la référence du document en ?q=', async () => {
    const navigate = vi.fn()
    rendre({
      ...BASE, statut: 'accepte',
      factures_liees: [{ id: 11, reference: 'FAC-11', statut: 'emise', statut_display: 'Émise' }],
      bon_commande_etat: { exists: true, id: 5, reference: 'BC-5', statut: 'confirme', statut_display: 'Confirmé' },
    }, undefined, { navigate })
    await userEvent.click(screen.getByTitle(/^Bon de commande BC-5/))
    expect(navigate).toHaveBeenLastCalledWith('/ventes/bons-commande?q=BC-5')
    await userEvent.click(screen.getByTitle(/^Facture FAC-11/))
    expect(navigate).toHaveBeenLastCalledWith('/ventes/factures?q=FAC-11')
  })
})

// Lot 8 (V-E-10) — la table est la source unique de la rangée, de la carte du téléphone et du pied du panneau.
describe('V-E-10 — une action par devis, selon son état', () => {
  const { vente } = exempleContrat('ventes', 'vente_etat')
  const droits = { peutModifier: true, peutPdf: true }
  it.each([
    ['brouillon', {}, droits, 'Envoyer'],
    ['brouillon', {}, { ...droits, peutModifier: false }, 'Voir le PDF'],
    ['envoye', {}, droits, 'Relancer'],
    ['envoye', { is_expired: true }, droits, 'Relancer'],
    ['envoye', {}, { ...droits, peutModifier: false }, 'Voir le PDF'],
    ['envoye', { is_active: false }, droits, 'Voir le PDF'],
    ['accepte', { vente }, droits, 'Facturer'],
    ['accepte', exempleContrat('ventes', 'vente_etat', 'exemple_tout_facture'), droits, 'Voir le PDF'],
    ['accepte', exempleContrat('ventes', 'vente_etat', 'exemple_version_remplacee'), droits, 'Voir le PDF'],
    ['accepte', {}, droits, 'Voir le PDF'],
    ['refuse', {}, droits, 'Voir le PDF'],
    ['refuse', {}, { peutModifier: true, peutPdf: false }, undefined],
  ])('%s %j', (statut, extra, quelsDroits, attendu) => {
    expect(actionPrincipale({ ...BASE, statut, ...extra }, quelsDroits)?.libelle).toBe(attendu)
  })

  it('la rangée porte cette seule action et le menu, rien d’autre', () => {
    rendre({ ...BASE, statut: 'accepte', vente }, undefined, { disposition: 'liste', peutModifier: true, peutPdf: true })
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent.trim())).toEqual([
      'Ouvrir le devis DEV-1, X', 'Facturer', "Plus d'actions — DEV-1"])
  })

  it('« Vieux brouillons » : « Reprendre » ouvre l’éditeur, et seulement à qui peut modifier', async () => {
    const openEdit = vi.fn()
    const vieux = { ...BASE, statut: 'brouillon', modifiable: true }
    const vue = { disposition: 'brouillons', peutPdf: true, openEdit }
    const { unmount } = rendre(vieux, undefined, { ...vue, peutModifier: true })
    await userEvent.click(screen.getByRole('button', { name: 'Reprendre' }))
    expect(openEdit).toHaveBeenCalledWith(vieux)
    // Le bouton de la rangée étant pris, l'envoi est dans le menu.
    expect((await contenuDuMenu(screen.getByRole('table'))).tete).toContain('Envoyer')
    unmount()
    rendre(vieux, undefined, { ...vue, peutModifier: false })
    expect(screen.queryByRole('button', { name: 'Reprendre' })).toBeNull()
  })
})

/* L'inventaire de la rangée d'AVANT le lot 8 (ses boutons et son menu de 30 entrées), avec les conditions de statut et
   de droit qu'elle portait. Le geste est celui du parent qui part au clic. */
const AVANT = (d, r) => {
  const actif = d.is_active !== false
  const ouvert = d.statut === 'brouillon' || d.statut === 'envoye'
  const brouillon = d.statut === 'brouillon'
  const accepte = d.statut === 'accepte'
  const concevable = ouvert && !d.is_expired
  const reponse = d.statut === 'envoye' && actif && r.canValiderVente
  return {
    openPdfModal: r.peutPdf,
    handleEnvoyer: brouillon && r.peutModifier,
    handleRelancer: d.statut === 'envoye' && actif && r.peutModifier,
    openAcceptModal: reponse,
    openRefusModal: reponse,
    setFacturerTarget: accepte && actif && !!d.vente,
    openEdit: r.peutModifier && d.modifiable === true && actif,
    copierLienInterne: true,
    handlePreview: r.peutPdf,
    handleTelechargerPdf: !!d.fichier_pdf,
    handlePartagerPdf: !!d.fichier_pdf,
    handleCopierLienProposition: r.peutModifier && ouvert && actif,
    handleCopierApercuInterne: r.peutModifier && ouvert && actif,
    openVarianteModal: brouillon && r.peutModifier,
    openGammeModal: brouillon && r.peutModifier,
    'navigate /ventes/devis/1/design': concevable,
    'navigate /ventes/devis/1/3d': !concevable && !!d.a_plan_toiture,
    setRoofOpenId: !!d.a_plan_toiture,
    'fenêtre 3D': !!d.a_plan_toiture,
    handleConvertBC: accepte && r.peutCreer,
    handleChantier: accepte,
    handleRevoquerLienPublic: accepte && r.peutModifier,
    toggleHistorique: true,
    handleProformaPdf: r.peutPdf,
    handleBonCommandePdf: r.peutPdf && !!d.bon_commande_etat?.exists,
    toggleSuiviPartage: true,
    setConceptionOpenId: true,
    setEtudeOpenId: true,
    réviser: d.revision_possible === true && actif && r.peutCreer,
    'confirm Approuver la remise': r.role === 'admin' && brouillon && d.remise_globale > 0,
    handleContacterSuperieur: ouvert && r.peutModifier,
    openEmailModal: ouvert && r.peutModifier,
    handleDelete: (r.canDelete && brouillon) || (r.estDirecteur && actif),
    basculerVersions: d.version > 1,
    setPanneauVenteOpenId: !!d.vente,
  }
}

describe('V-E-10 — aucune action perdue, aucun droit changé', () => {
  // Chaque geste du parent note son nom ; `confirm` répond non : rien ne part au serveur.
  const noter = (droits, vus) => new Proxy({ ...droits, disposition: 'liste', pdfGenerating: {}, pdfDownloading: {} }, {
    get: (t, cle) => {
      if (cle in t || typeof cle !== 'string') return t[cle]
      if (cle === 'navigate') return (ou) => vus.add(`navigate ${ou}`)
      if (cle === 'confirm') return async (q) => { vus.add(`confirm ${q.confirmLabel}`); return false }
      if (/^(handle|open[A-Z](?!.*Id$)|set|toggle|copier|basculer)/.test(cle)) return () => vus.add(cle)
      return undefined
    },
    has: () => true,
    ownKeys: () => [...new Set([...Object.keys(droits), 'navigate', 'confirm', 'disposition', ...GESTES])],
    getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
  })
  const GESTES = Object.keys(AVANT(BASE, {})).filter((g) => /^[a-zA-Z]+$/.test(g))

  const cas = []
  for (const statut of ['brouillon', 'envoye', 'accepte', 'refuse', 'expire']) {
    for (const is_active of [true, false]) {
      for (const is_expired of [false, true]) {
        for (const garni of [false, true]) {
          for (const tous of [true, false]) cas.push([statut, is_active, is_expired, garni, tous])
        }
      }
    }
  }

  it.each(cas)('%s, active %s, expiré %s, documents %s, tous les droits %s', async (statut, is_active, is_expired, garni, tous) => {
    const d = { ...BASE, statut, is_active, is_expired, modifiable: true, remise_globale: garni ? '10' : '0',
      ...(garni && { version: 2, fichier_pdf: '/x.pdf', a_plan_toiture: true, revision_possible: true,
        bon_commande_etat: { exists: true }, vente: exempleContrat('ventes', 'vente_etat').vente }) }
    const droits = { peutModifier: tous, peutPdf: tous, peutCreer: tous, canValiderVente: tous, canDelete: tous,
      estDirecteur: tous, role: tous ? 'admin' : 'responsable' }
    const vus = new Set()
    const ctxNote = noter(droits, vus)
    const fenetre = vi.spyOn(window, 'open').mockImplementation(() => { vus.add('fenêtre 3D'); return null })
    const menu = menuDevis(d, ctxNote)
    const entrees = [...menu.tete, ...menu.groupes.flatMap((g) => g.entrees), ...menu.fin]
    for (const e of entrees.filter((x) => !x.desactive)) {
      if (e.cle === 'reviser') vus.add('réviser')
      else await e.faire()
    }
    fenetre.mockRestore()
    const geste = { envoyer: 'handleEnvoyer', relancer: 'handleRelancer', facturer: 'setFacturerTarget', pdf: 'openPdfModal' }
    const principale = actionPrincipale(d, droits)
    if (principale) vus.add(geste[principale.cle])
    const attendus = Object.entries(AVANT(d, droits)).filter(([, oui]) => oui).map(([nom]) => nom)
    expect([...vus].sort()).toEqual(attendus.sort())
    // Dix entrées au plus au premier niveau, groupes compris ; les groupes n'ont jamais d'entrée en double.
    expect(menu.tete.length + menu.groupes.length + menu.fin.length).toBeLessThanOrEqual(10)
    expect(new Set(entrees.map((e) => e.cle)).size).toBe(entrees.length)
  })

  it('le menu affiché suit l’ordre de la maquette, « Supprimer » en dernier', async () => {
    rendre({ ...BASE, modifiable: true }, undefined, { estDirecteur: true })
    expect((await contenuDuMenu(screen.getByRole('table'))).tete).toEqual([
      'Modifier', 'Voir le PDF', 'Envoyer par email', 'Le client a dit oui', 'Le client a dit non',
      'Liens et PDF', 'Versions et variantes', 'Étude et 3D', 'Commande et chantier', 'Supprimer'])
  })

  it('pas encore accepté : « Générer facture » reste visible, éteinte, et dit pourquoi', () => {
    const facturer = menuDevis(BASE, ctx()).groupes.find((g) => g.cle === 'commande').entrees[0]
    expect(facturer).toMatchObject({ libelle: 'Générer facture', desactive: true })
    expect(facturer.raison).toMatch(/« Accepté »/)
  })
})

// Lot 8 (V-B-04) — ce qui a quitté la rangée est dans le panneau ; une anomalie, jamais.
describe('V-B-04 — une anomalie reste sur la rangée', () => {
  it.each(['liste', 'compacte', 'brouillons'])('disposition « %s »', (disposition) => {
    const d = { ...BASE, statut: disposition === 'brouillons' ? 'brouillon' : 'accepte', ville: 'Rabat',
      bon_commande_etat: { exists: false, mismatch: true } }
    const { container } = rendre(d, undefined, { disposition, pdfEchec: { [d.id]: true } })
    const phrase = container.querySelector('.devis-phrase-alerte')
    expect(phrase).toHaveTextContent('PDF en échec (+1)')
    expect(phrase).toHaveAttribute('title', 'PDF en échec · Sans bon de commande')
  })
})
