// QJR534 — le panneau devis du cockpit lead : « Édition complète » seulement si
// le serveur dit le devis modifiable, sinon « Réviser » ; un envoyé s'ouvre en
// édition sur SON id (DevisGenerator monté avec editId). Droits lus de
// l'exemple COMMITTÉ `devis_modifiabilite.json` (PACT10).
// Run : npx vitest run src/pages/crm/leads/LeadDevisPanelEdition.test.jsx
import { useState } from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

// EDC (gardes CI) : fabriques partagées — src/test/mocksApiDevis.js.
vi.mock('../../../api/ventesApi', async () => (await import('../../../test/mocksApiDevis.js')).ventesApiPanneauMock())
vi.mock('../../../api/stockApi', async () => (await import('../../../test/mocksApiDevis.js')).stockApiMock())
// EDC8 — `montageGenerateur` compte chaque rendu du générateur : « jamais monté »
// se prouve par 0 appel, pas par un test fait après coup sur le DOM.
const { montageGenerateur } = vi.hoisted(() => ({ montageGenerateur: vi.fn() }))
vi.mock('../../ventes/DevisGenerator', () => ({
  default: ({ editId }) => {
    montageGenerateur(editId)
    return <div data-testid="generateur-monte">editId={String(editId)}</div>
  },
}))

// La fenêtre de téléchargement s'ouvre dans le geste : seul l'ordre des appels compte.
vi.mock('../../../utils/downloadBlob', async (importOriginal) => ({
  ...(await importOriginal()),
  downloadBlobInGesture: vi.fn(),
}))

import ventesApi from '../../../api/ventesApi'
import { downloadBlobInGesture } from '../../../utils/downloadBlob'
import { toast } from '../../../ui/confirm'
import LeadDevisPanel from './LeadDevisPanel'
import ConfirmProvider from '../../../providers/ConfirmProvider'
import DevisTab from '../../../features/crm/workspace/DevisTab'
import { leadState } from '../../../test/devisTabHarness'

const LEAD = { id: 77, nom: 'Khalid' }

function rendre(props = {}) {
  const store = configureStore({ reducer: { r: (s = {}) => s } })
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <LeadDevisPanel lead={LEAD} mode="view" onClose={vi.fn()} existingDevisId={414} {...props} />
      </MemoryRouter>
    </Provider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  ventesApi.getProposalPdf.mockImplementation(() => new Promise(() => {}))
})

describe('QJR534 — LeadDevisPanel : Édition complète ou Réviser selon le serveur', () => {
  it('accepté → pas d\'« Édition complète », « Réviser » présent et appelle le serveur', async () => {
    ventesApi.getDevisById.mockResolvedValue({
      data: exempleContrat('ventes', 'devis_modifiabilite', 'exemple_accepte'),
    })
    ventesApi.reviserDevis.mockResolvedValue({ data: { id: 99, reference: 'DEV-V2' } })
    rendre()
    const reviser = await screen.findByRole('button', { name: /Réviser/ })
    expect(screen.queryByRole('button', { name: /Édition complète/ })).toBeNull()
    // P95-04 — un accepté se confirme : « non » n'envoie rien.
    const confirmer = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    await userEvent.click(reviser)
    await waitFor(() => expect(confirmer).toHaveBeenCalledWith(expect.stringContaining('reste signé et consultable')))
    expect(ventesApi.reviserDevis).not.toHaveBeenCalled()
    // Le bouton ignore un second clic pendant la fenêtre d'un double-tap (ui/Button) : on reclique après.
    await waitFor(async () => {
      await userEvent.click(reviser)
      expect(ventesApi.reviserDevis).toHaveBeenCalledWith(414, undefined, expect.objectContaining({ idempotencyKey: expect.any(String) }))
    }, { timeout: 4000 })
  })

  it('envoyé → « Édition complète » ; le clic monte DevisGenerator avec editId', async () => {
    ventesApi.getDevisById.mockResolvedValue({
      data: exempleContrat('ventes', 'devis_modifiabilite', 'exemple_envoye'),
    })
    rendre({ existingDevisId: 413 })
    const edition = await screen.findByRole('button', { name: /Édition complète/ })
    expect(screen.queryByRole('button', { name: /Réviser/ })).toBeNull()
    await userEvent.click(edition)
    expect((await screen.findByTestId('generateur-monte')).textContent).toBe('editId=413')
  })

  it('mode edit sur un devis existant → ouvre directement l\'édition sur son id', async () => {
    ventesApi.getDevisById.mockResolvedValue({
      data: exempleContrat('ventes', 'devis_modifiabilite', 'exemple_envoye'),
    })
    rendre({ existingDevisId: 413, mode: 'edit' })
    expect((await screen.findByTestId('generateur-monte')).textContent).toBe('editId=413')
  })
})

// CIQ127 — « Devis automatique » d'un lead commercial / industriel : UN appel
// `POST /ventes/devis/auto/` ; les alertes du moteur sont listées, les
// INTERNES marquées « vendeur seulement » ; un 422 affiche le message serveur.
describe('CIQ127 — LeadDevisPanel : devis automatique C&I par le serveur', () => {
  const LEAD_INDUS = { id: 91, nom: 'Usine', type_installation: 'industriel' }
  const rendreAuto = () => render(
    <Provider store={configureStore({ reducer: { r: (s = {}) => s } })}>
      <MemoryRouter>
        <LeadDevisPanel lead={LEAD_INDUS} mode="auto" onClose={vi.fn()} />
      </MemoryRouter>
    </Provider>,
  )

  it('lead industriel : un seul appel serveur, alertes listées, internes marquées', async () => {
    const alertes = exempleContrat('ventes', 'etude_ci_preview').alertes
    ventesApi.creerDevisAuto.mockResolvedValueOnce({ data: { id: 615, alertes } })
    ventesApi.getDevisById.mockResolvedValue({ data: { id: 615, reference: 'DEV-615' } })
    rendreAuto()
    const bloc = await screen.findByTestId('ldp-alertes-auto')
    expect(ventesApi.creerDevisAuto).toHaveBeenCalledTimes(1)
    expect(ventesApi.creerDevisAuto.mock.calls[0][0]).toMatchObject({ lead: 91 })
    for (const a of alertes) expect(bloc).toHaveTextContent(a.message)
    expect(screen.getAllByTestId('ldp-alerte-interne'))
      .toHaveLength(alertes.filter((a) => a.interne === true).length)
  })

  it('422 du serveur : le message est affiché tel quel', async () => {
    const detail = 'Consommation du site absente : renseignez les kWh mensuels du lead.'
    ventesApi.creerDevisAuto.mockRejectedValueOnce({ response: { status: 422, data: { detail, field: 'consommation' } } })
    rendreAuto()
    expect(await screen.findByText(detail)).toBeInTheDocument()
  })
})

// EDC1 — panneau d'Édition complète pleine largeur : la classe large n'existe
// qu'en phase `edit`, le générateur vit dans `.ldp-edit-inner` (le défileur
// `.ldp-edit` n'a plus de padding) et l'en-tête dit la référence + le statut.
describe("EDC1 — LeadDevisPanel : panneau d'Édition complète pleine largeur", () => {
  const envoye = () => ({
    data: exempleContrat('ventes', 'devis_modifiabilite', 'exemple_envoye'),
  })

  it('phase edit : SheetContent large (1 800 px) et générateur dans .ldp-edit-inner', async () => {
    ventesApi.getDevisById.mockResolvedValue(envoye())
    rendre({ existingDevisId: 413 })
    await userEvent.click(await screen.findByRole('button', { name: /Édition complète/ }))
    const generateur = await screen.findByTestId('generateur-monte')
    const panneau = screen.getByRole('dialog')
    expect(panneau.className).toContain('w-[min(1800px,100%)]')
    expect(panneau.className).not.toContain('w-[min(1500px,100%)]')
    const interieur = generateur.closest('.ldp-edit-inner')
    expect(interieur).not.toBeNull()
    // Le défileur est le parent direct : c'est lui qui perd son padding (CSS),
    // le retrait de 16 px vit sur l'intérieur.
    expect(interieur.parentElement).toHaveClass('ldp-edit')
    expect(interieur.parentElement.parentElement).toHaveClass('ldp-body')
  })

  it('phase preview : le panneau garde sa largeur de 1 500 px, pas la classe large', async () => {
    ventesApi.getDevisById.mockResolvedValue(envoye())
    rendre({ existingDevisId: 413 })
    await screen.findByRole('button', { name: /Édition complète/ })
    const panneau = screen.getByRole('dialog')
    expect(panneau.className).toContain('w-[min(1500px,100%)]')
    expect(panneau.className).not.toContain('w-[min(1800px,100%)]')
    expect(screen.queryByTestId('generateur-monte')).toBeNull()
  })

  it("l'en-tête montre la référence et le badge de statut du devis chargé", async () => {
    ventesApi.getDevisById.mockResolvedValue(envoye())
    rendre({ existingDevisId: 413 })
    const badge = await screen.findByTestId('ldp-statut')
    expect(badge).toHaveTextContent('Envoyé')
    expect(screen.getByText('DEV-202609-0012')).toBeInTheDocument()
  })

  it('un devis accepté porte le libellé « Accepté » (libellés de devisStatuts.js)', async () => {
    ventesApi.getDevisById.mockResolvedValue({
      data: exempleContrat('ventes', 'devis_modifiabilite', 'exemple_accepte'),
    })
    rendre({ existingDevisId: 414 })
    expect(await screen.findByTestId('ldp-statut')).toHaveTextContent('Accepté')
  })
})

// EDC8 — plus de flash « ouvre puis referme » : le panneau ne monte le
// générateur qu'une fois le devis lu et modifiable. « Édition complète » n'est
// plus offerte AVANT la lecture (editable ne vaut plus `true` par défaut).
describe("EDC8 — LeadDevisPanel : le générateur ne se monte qu'après la lecture du devis", () => {
  const differe = () => {
    let resolve
    let reject
    const promesse = new Promise((a, b) => { resolve = a; reject = b })
    return { promesse, resolve, reject }
  }
  const exemple = (cas) => ({ data: exempleContrat('ventes', 'devis_modifiabilite', cas) })

  it('devis non modifiable ouvert en edit : jamais de générateur, toast de la raison serveur, aperçu', async () => {
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    ventesApi.getDevisById.mockResolvedValue(exemple('exemple_accepte'))
    rendre({ existingDevisId: 414, mode: 'edit' })
    // « Réviser » est offert dans l'aperçu (revision_possible côté serveur).
    expect(await screen.findByRole('button', { name: /Réviser/ })).toBeInTheDocument()
    expect(erreur).toHaveBeenCalledWith('Devis accepté : révisez-le')
    expect(montageGenerateur).not.toHaveBeenCalled()
    expect(screen.queryByTestId('generateur-monte')).toBeNull()
    expect(screen.queryByRole('button', { name: /Édition complète/ })).toBeNull()
    erreur.mockRestore()
  })

  it('devis modifiable ouvert en edit : spinner puis générateur monté APRÈS la lecture', async () => {
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    const lecture = differe()
    ventesApi.getDevisById.mockReturnValue(lecture.promesse)
    rendre({ existingDevisId: 412, mode: 'edit' })
    expect(await screen.findByText(/Ouverture du devis/)).toBeInTheDocument()
    expect(montageGenerateur).not.toHaveBeenCalled()
    await act(async () => { lecture.resolve(exemple('exemple_brouillon')) })
    expect((await screen.findByTestId('generateur-monte')).textContent).toBe('editId=412')
    expect(screen.queryByText(/Ouverture du devis/)).toBeNull()
    expect(erreur).not.toHaveBeenCalled()
    erreur.mockRestore()
  })

  it('aperçu AVANT la lecture : pas de bouton « Édition complète » ; il apparaît une fois le devis lu modifiable', async () => {
    const lecture = differe()
    ventesApi.getDevisById.mockReturnValue(lecture.promesse)
    rendre({ existingDevisId: 413 })
    expect(screen.queryByRole('button', { name: /Édition complète/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Réviser/ })).toBeNull()
    await act(async () => { lecture.resolve(exemple('exemple_envoye')) })
    expect(await screen.findByRole('button', { name: /Édition complète/ })).toBeInTheDocument()
  })

  it("lecture impossible d'un devis ouvert en edit : message d'erreur, aucun générateur, aucune édition offerte", async () => {
    ventesApi.getDevisById.mockRejectedValue(new Error('réseau'))
    rendre({ existingDevisId: 412, mode: 'edit' })
    expect(await screen.findByRole('alert')).toHaveTextContent(/n'a pas pu être ouvert/)
    expect(montageGenerateur).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /édition complète/i })).toBeNull()
    expect(screen.getByRole('button', { name: 'Fermer' })).toBeInTheDocument()
  })

  it("échec de la création automatique (aucun devis) : l'éditeur reste offert pour créer à la main", async () => {
    const detail = 'Consommation du site absente : renseignez les kWh mensuels du lead.'
    ventesApi.creerDevisAuto.mockRejectedValueOnce({ response: { status: 422, data: { detail } } })
    render(
      <Provider store={configureStore({ reducer: { r: (s = {}) => s } })}>
        <MemoryRouter>
          <LeadDevisPanel lead={{ id: 91, nom: 'Usine', type_installation: 'industriel' }}
                          mode="auto" onClose={vi.fn()} />
        </MemoryRouter>
      </Provider>,
    )
    expect(await screen.findByText(detail)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Ouvrir l'édition complète/ }))
    expect((await screen.findByTestId('generateur-monte')).textContent).toBe('editId=null')
  })
})

// T4-U1-029 / T4-U3-016 — téléphone : les cases « Inclure l'étude » / « Devis final » du panneau sont des cases (la règle
// tactile de l'ERP, `button { min-height: 44px }` en pointer: coarse, les étirait en hauts rectangles — la case Radix est un
// <button>) ; la barre d'actions passe à la ligne au lieu de couper « Télécharger le PDF » ; la pastille de référence
// ne s'écrase pas. Lu dans la feuille de style (CSSOM), comme le relevé au téléphone.
describe('T4-U1-029 / T4-U3-016 — panneau devis au téléphone', () => {
  const feuille = async () => {
    const { readFileSync } = await import('node:fs')
    const { resolve } = await import('node:path')
    const style = document.createElement('style')
    style.textContent = readFileSync(resolve(globalThis.process.cwd(), 'src/styles/lead/19-lead-devis-panel.css'), 'utf8')
    document.head.appendChild(style)
    return style
  }
  const reglesDe = (style, filtre) => [...style.sheet.cssRules].filter(filtre)
  const regle = (regles, selecteur) => regles.flatMap((r) => (r.media ? [...r.cssRules] : [r]))
    .find((r) => r.selectorText === selecteur)

  it('au toucher, la case du panneau garde sa taille ; le libellé porte la cible de 44 px', async () => {
    const style = await feuille()
    try {
      const tactile = reglesDe(style, (r) => r.media && r.conditionText?.includes('pointer: coarse'))
      expect(regle(tactile, '.ldp-etude-toggle [role="checkbox"]')?.style.minHeight).toBe('0px')
      expect(regle(tactile, '.ldp-etude-toggle')?.style.minHeight).toBe('44px')
    } finally { style.remove() }
  })

  it('à 640 px et moins, les actions passent à la ligne ; la référence ne se plie pas', async () => {
    const style = await feuille()
    try {
      const mobile = reglesDe(style, (r) => r.media && r.conditionText?.includes('max-width: 640px'))
      expect(regle(mobile, '.ldp-toolbar-actions')?.style.flexWrap).toBe('wrap')
      const ref = regle([...style.sheet.cssRules], '.ldp-ref')
      expect(ref.style.whiteSpace).toBe('nowrap')
      expect(ref.style.flexShrink).toBe('0')
    } finally { style.remove() }
  })
})

describe('LeadDevisPanel — télécharger et revoir le PDF depuis l\'aperçu', () => {
  const envoye = () => ({
    data: exempleContrat('ventes', 'devis_modifiabilite', 'exemple_envoye'),
  })

  it('QJR652 — la fenêtre s\'ouvre dans le geste, avant la requête, et reçoit le fichier', async () => {
    const livrer = vi.fn()
    downloadBlobInGesture.mockReturnValue({ deliver: livrer, win: null })
    ventesApi.getDevisById.mockResolvedValue(envoye())
    rendre({ existingDevisId: 413 })
    const bouton = await screen.findByRole('button', { name: /Télécharger le PDF/ })
    ventesApi.getProposalPdf.mockClear()
    ventesApi.getProposalPdf.mockResolvedValue({ data: 'octets', headers: {} })
    await userEvent.click(bouton)
    await waitFor(() => expect(livrer).toHaveBeenCalledTimes(1))
    expect(downloadBlobInGesture.mock.invocationCallOrder[0])
      .toBeLessThan(ventesApi.getProposalPdf.mock.invocationCallOrder[0])
    expect(livrer.mock.calls[0][0]).toBe('octets')
  })

  it('QJR653 — changer de format interrompt le rendu en vol, fermer le panneau aussi', async () => {
    ventesApi.getDevisById.mockResolvedValue(envoye())
    const { unmount } = rendre({ existingDevisId: 413 })
    await waitFor(() => expect(ventesApi.getProposalPdf).toHaveBeenCalledTimes(1))
    const signal = (i) => ventesApi.getProposalPdf.mock.calls[i][2].signal
    await userEvent.click(await screen.findByRole('radio', { name: '1 page' }))
    await waitFor(() => expect(ventesApi.getProposalPdf).toHaveBeenCalledTimes(2))
    expect(signal(0).aborted).toBe(true)
    expect(signal(1).aborted).toBe(false)
    unmount()
    expect(signal(1).aborted).toBe(true)
  })

  it('QJR653 — échec réseau : le repli partagé offre le téléchargement et le nouvel onglet', async () => {
    ventesApi.getDevisById.mockResolvedValue(envoye())
    ventesApi.getProposalPdf.mockRejectedValue(new Error('réseau'))
    rendre({ existingDevisId: 413 })
    expect(await screen.findByRole('button', { name: /Ouvrir dans un nouvel onglet/ })).toBeInTheDocument()
  })

  it('QJR589 — dérive lead → devis servie par le détail : la bannière propose les deux gestes', async () => {
    ventesApi.getDevisById.mockResolvedValue({
      data: { ...envoye().data, lead_valeurs_modifiees: ['facture_hiver'] },
    })
    rendre({ existingDevisId: 413 })
    expect(await screen.findByRole('button', { name: /Reprendre les valeurs du lead/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Garder les valeurs du devis/ })).toBeInTheDocument()
  })
})

// EDC10 — la règle LDPQ1 (980 px) reste intacte et la règle EDC2, qui la neutralise,
// vient APRÈS dans la cascade. Lu dans la feuille assemblée (jsdom ne met pas en page).
describe('EDC10 — largeur du générateur embarqué dans le panneau', () => {
  it('980 px d\'origine intacts, neutralisés plus bas ; .gen-root est le conteneur', async () => {
    const { resolve } = await import('node:path')
    const { resolveCss } = await import('../../../test/readCss.mjs')
    const style = document.createElement('style')
    const css = resolveCss(resolve(globalThis.process.cwd(), 'src/index.css'))
    const origine = css.indexOf('.ldp-edit .gen-embedded { max-width: 980px; margin: 0 auto; }')
    const neutre = css.indexOf('.ldp-body .ldp-edit .gen-embedded {')
    expect(origine).toBeGreaterThan(-1)
    expect(neutre).toBeGreaterThan(origine)
    style.textContent = css.slice(neutre, css.indexOf('@container gen', neutre))
    document.head.appendChild(style)
    try {
      const regle = (selecteur) => [...style.sheet.cssRules].find((r) => r.selectorText === selecteur)
      expect(regle('.ldp-body .ldp-edit .gen-embedded').style.maxWidth).toBe('none')
      expect(regle('.gen-root').style.getPropertyValue('container-type')).toBe('inline-size')
    } finally { style.remove() }
  })
})

// ═══ V-E-18 — « Le chemin "fiche lead → devis → WhatsApp" reste à 4 clics, 0 champ, 0 changement de page. »
// Les vrais écrans (onglet Devis, panneau, boîte d'envoi) reliés comme dans LeadWorkspace ; chaque clic passe par
// `cliquer`. Le 4e est l'envoi DANS WhatsApp, hors de l'ERP : compté, pas joué. ═══
const ENVOI_DANS_WHATSAPP = 1
const etat = leadState()

function FicheLead() {
  const [mode, setMode] = useState(null)
  return (
    <>
      <output data-testid="adresse">{useLocation().pathname}</output>
      <DevisTab state={etat} wa={{ selected: [], langue: 'fr', preview: null }} onAction={(nom, intention) => nom === 'open-devis' && setMode(intention?.mode ?? intention)} />
      {mode && <LeadDevisPanel lead={etat.server} mode={mode} onClose={() => setMode(null)} onDevisChanged={() => {}} />}
    </>
  )
}

it('fiche lead → devis → WhatsApp : 4 clics, 0 champ, 0 changement de page', async () => {
  const user = userEvent.setup()
  const devis = { ...exempleContrat('ventes', 'devis_modifiabilite', 'exemple_brouillon'), id: 42 }
  ventesApi.creerDevisAuto.mockResolvedValue({ data: { devis, ...devis, alertes: [] } })
  ventesApi.getDevisById.mockResolvedValue({ data: devis })
  ventesApi.getProposalPdf.mockImplementation(() => new Promise(() => {})) // le dessin du PDF n'entre dans aucun clic
  ventesApi.shareLinkDevis = vi.fn().mockResolvedValue({ data: { token: 'tok', path: '/proposition/karim/tok', niveau: 'standard' } })
  const ouvrir = vi.spyOn(window, 'open').mockReturnValue(null)
  const saisies = vi.fn()
  document.addEventListener('input', saisies)
  let clics = 0
  const cliquer = async (bouton) => { clics += 1; await user.click(bouton) }
  render(
    <Provider store={configureStore({ reducer: { r: (x = {}) => x } })}>
      <MemoryRouter initialEntries={['/crm/leads/7']}><ConfirmProvider><FicheLead /></ConfirmProvider></MemoryRouter>
    </Provider>,
  )
  await cliquer(screen.getByRole('button', { name: 'Devis automatique' }))
  await cliquer(await screen.findByTestId('ldp-envoyer'))
  await cliquer(await screen.findByRole('button', { name: 'WhatsApp' }))
  await waitFor(() => expect(ouvrir).toHaveBeenCalledWith(expect.stringMatching(/wa\.me|whatsapp/), '_blank', 'noopener'))
  expect(clics + ENVOI_DANS_WHATSAPP).toBe(4)
  expect(saisies).not.toHaveBeenCalled()
  expect(screen.getByTestId('adresse')).toHaveTextContent('/crm/leads/7')
  document.removeEventListener('input', saisies)
})
