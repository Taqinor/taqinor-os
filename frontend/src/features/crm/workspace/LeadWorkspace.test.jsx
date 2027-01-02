import { describe, it, expect, vi } from 'vitest'
import { fileDuSuivi } from '../lienSuivi'
import { renderLeadWorkspace, echecReseauAutosaveVille } from '../../../test/leadWorkspaceHarness'
import { LEAD_A, dupMatches, assigneeReel, installerHooksLeadWorkspace, mockMatchMedia, ouvrirGroupe } from '../../../test/leadWorkspaceMocks'
import { render, screen, fireEvent, waitFor, cleanup, act, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import crmApi from '../../../api/crmApi'
import LeadWorkspace from './LeadWorkspace'
import SectionContact from './sections/SectionContact'
import StageControl from './StageControl'
import TimelineTab from './TimelineTab'
import { Provider } from 'react-redux'
import { makeStore } from '../../../test/leadWorkspaceHarness'
import { initState } from './draftCore'
import { toast } from '../../../ui'
import FicheACote from '../relances/FicheACote'
import { fileDuSuivi } from '../lienSuivi'

/* LW37 — sémantiques MIGRÉES des anciennes suites LeadForm.test.jsx +
   LeadFormVX89ResponsiveDialog.test.jsx sur le NOUVEAU cockpit, PLUS les tests
   d'ADVERSITÉ du moteur d'autosauvegarde (blueprint D2) exigés au DoD LW37.

   L'ancienne fiche n'a plus de bouton « Mettre à jour » : l'édition est
   AUTOSAUVÉE (PATCH partiel débouncé) et la fenêtre reste ouverte (SaveChip
   « ✓ Enregistré »). Les rails (IdentityRail/CorpsFiche) sont interceptés —
   mêmes idiomes que LeadWorkspace.onAction.test.jsx — pour cibler le SHELL + le
   MOTEUR + les SECTIONS RÉELLES (frappe de champ → PATCH partiel). Le lien
   SIGNED→SigneDialog est prouvé ici au niveau du shell (le lien
   StageControl→onSigne est couvert par StageControl.test.jsx — non dupliqué). */

// AERR108 — doublons pilotables par test : `dupMatches` du module de mocks partagé.
vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
// SigneDialog rendu en sonde : prouve l'ouverture par onAction('signe').
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => <div data-testid="signe-dialog" /> }))
// IdentityRail intercepté en harnais onAction (patron onAction.test.jsx) —
// expose un bouton « signe » pour le câblage SIGNED→SigneDialog du shell, et
// (F4) « relance-cadence » pour le raccourci « ⋯ » qui doit recharger la
// frise de cadence rendue plus bas dans SectionPipeline.
vi.mock('./IdentityRail', async () => (await import('../../../test/leadWorkspaceMocks'))
  .identityRailMock([[['signe'], 'rail-signe'], [['relance-cadence'], 'rail-relance-cadence']]))


vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiSections())

installerHooksLeadWorkspace()

function renderEdit(props = {}) {
  return renderLeadWorkspace({ lead: LEAD_A, ...props })
}

function renderCreate(props = {}) {
  return renderLeadWorkspace({ ...props })
}

// Attend que le GET complet d'ouverture (LW25 loadFresh) ait bien atterri avant
// toute frappe — évite une course où l'écho serveur écraserait le brouillon.
async function settled() {
  await waitFor(() => expect(crmApi.getLead).toHaveBeenCalled())
}

// L5F-302 — 409 de version à l'autosauvegarde : le texte à l'écran, sans attribuer le changement.
describe('L5F-302 — la fiche a changé depuis son ouverture', () => {
  it('l\'écran le dit, sans nommer quelqu\'un ni montrer le code machine', async () => {
    const annonce = vi.spyOn(toast, 'error')
    crmApi.updateLead.mockRejectedValueOnce({ response: { status: 409, data: {
      detail: 'Cet enregistrement a été modifié par quelqu\'un d\'autre depuis son ouverture.',
      code: 'conflit_version', lock_version: 4, actuel: { id: 1, ville: 'Fès', lock_version: 4 },
      champs_changes: [{ champ: 'ville', libelle: 'Ville', valeur_actuelle: 'Fès' }],
    } } })
    renderEdit()
    await settled()
    fireEvent.change(document.querySelector('#lf-ville'), { target: { value: 'Rabat' } })
    // L5F-280 — le bandeau de conflit remplace le message volant.
    const dit = await screen.findByText('Cette fiche a changé pendant votre saisie.', undefined, { timeout: 4000 })
    expect(dit.closest('[role="alert"]')).toHaveTextContent('vous avez écrit « Rabat », la fiche dit maintenant « Fès »')
    expect(annonce).not.toHaveBeenCalled()
    expect(document.body).not.toHaveTextContent(/quelqu'un|conflit_version/)
    annonce.mockRestore()
    cleanup()
    sessionStorage.clear() // la saisie refusée ne doit pas passer au test suivant
    localStorage.clear()
  })
})

describe('LW37 — fenêtre : édition autosauvée (migré de LeadForm.test / VX89)', () => {
  it('une édition autosauvée garde la fenêtre OUVERTE et affiche « ✓ Enregistré »', async () => {
    const onClose = vi.fn()
    renderEdit({ onClose })
    await settled()
    fireEvent.change(document.querySelector('#lf-ville'), { target: { value: 'Rabat' } })
    await waitFor(() => expect(screen.getByText('✓ Enregistré')).toBeInTheDocument(), { timeout: 3000 })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('Échap ferme la fenêtre via la garde de sortie (non modifiée → ferme)', async () => {
    const onClose = vi.fn()
    renderEdit({ onClose })
    await settled()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  // VX89 — l'auto-focus du Nom en création se teste au niveau de SectionContact
  // (autoFocus={mode==='create'}) SANS l'enveloppe Radix : le FocusScope du
  // Dialog focalise sa 1re cible tabbable au montage, ce qui rend l'assertion de
  // focus initial peu fiable au niveau du shell (raison pour laquelle
  // LeadWorkspaceCreate.test ne teste que le RE-focus après reset de rafale).
  it('en création, le champ Nom (#lf-nom) porte l’auto-focus (SectionContact)', () => {
    render(<SectionContact state={initState({ mode: 'create' })} setField={vi.fn()} errors={{}} mode="create" refData={{}} />)
    expect(document.activeElement?.id).toBe('lf-nom')
  })
})

/* ADRG121 (C-ADRG-VER2-012) — la fiche est en lecture seule pour un rôle sans
   `crm_modifier` (Viewer : que des `*_voir`) ; le Commercial garde tout. */
describe('R2-01 — téléphone : la fiche (Sheet) ne se ferme pas sur un geste hors du panneau', () => {
  it('un pointeur sur un portail frère (boîte de confirmation racine) ne ferme pas la fiche ; Échap oui', async () => {
    const origine = window.matchMedia
    window.matchMedia = (q) => ({
      matches: q === '(max-width: 767px)', media: q,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
    })
    try {
      const onClose = vi.fn()
      renderEdit({ onClose })
      await settled()
      expect(document.querySelector('.lw-sheet')).toBeInTheDocument()
      // Radix arme son écoute « extérieur » au tick suivant le montage.
      await act(() => new Promise((r) => { setTimeout(r, 20) }))
      const frere = document.createElement('div')
      document.body.appendChild(frere)
      // Le toucher complet sur « Visite faite » de la boîte (portail frère).
      fireEvent.pointerDown(frere, { button: 0 })
      fireEvent.pointerUp(frere, { button: 0 })
      fireEvent.click(frere, { button: 0 })
      fireEvent.focusIn(frere)
      await act(() => new Promise((r) => { setTimeout(r, 20) }))
      expect(onClose).not.toHaveBeenCalled()
      frere.remove()
      fireEvent.keyDown(document, { key: 'Escape' })
      await waitFor(() => expect(onClose).toHaveBeenCalled())
    } finally {
      window.matchMedia = origine
    }
  })
})

describe('ADRG121 — fiche lead en lecture seule sans crm_modifier', () => {
  const VIEWER = { permissions: ['crm_voir', 'ventes_voir'] }
  const COMMERCIAL = { permissions: ['crm_voir', 'crm_modifier', 'ventes_creer'] }
  const stateEdit = () => initState({ lead: { ...LEAD_A, stage: 'CONTACTED', stage_since_days: 3 }, mode: 'edit' })
  const composerVide = { note: '', file: null }
  const rendreGestes = (auth) => {
    crmApi.getLeadJalonsDevis ??= vi.fn(() => Promise.resolve({ data: { results: [] } }))
    return render(
    <Provider store={makeStore(42, auth)}>
      <StageControl state={stateEdit()} onChangeStage={vi.fn()} onSigne={vi.fn()} disabled={!auth.permissions.includes('crm_modifier')} />
      <TimelineTab state={stateEdit()} historique={[]} refreshHistorique={vi.fn()}
        composer={composerVide} setComposer={vi.fn()} resetComposer={vi.fn()} />
    </Provider>,
    )
  }

  it('Viewer : fiche en lecture seule (étape et champs inertes, ni note ni Créer le chantier)', async () => {
    renderLeadWorkspace({ lead: LEAD_A }, 42, VIEWER)
    await settled()
    expect(document.querySelector('#lf-ville')).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Créer le chantier/ })).toBeNull()
    cleanup()
    const { container } = rendreGestes(VIEWER)
    expect(container.querySelector('.lw-stagepill')).toBeDisabled()
    expect(screen.queryByPlaceholderText(/Écrire une note/)).toBeNull()
  })

  it('Commercial : étape, champs et composeur de note présents et actifs', async () => {
    renderLeadWorkspace({ lead: LEAD_A }, 42, COMMERCIAL)
    await settled()
    expect(document.querySelector('#lf-ville')).not.toBeDisabled()
    cleanup()
    const { container } = rendreGestes(COMMERCIAL)
    expect(container.querySelector('.lw-stagepill')).not.toBeDisabled()
    expect(screen.getByPlaceholderText(/Écrire une note/)).toBeInTheDocument()
  })
})

describe('AERR108 — quitter la fiche ne perd plus la frappe', () => {
  it('démontage avant le débounce : le brouillon part', async () => {
    const { unmount } = renderEdit()
    await settled()
    fireEvent.change(document.querySelector('#lf-ville'), { target: { value: 'Rabat' } })
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    unmount()
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(1, { ville: 'Rabat' }))
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
  })

  it('ouvrir un doublon : flush avant de basculer', async () => {
    dupMatches.current = [{ id: 77, nom: 'Doublon' }]
    try {
      const onOpenDuplicate = vi.fn()
      renderEdit({ onOpenDuplicate })
      await settled()
      await ouvrirGroupe('contact')
      fireEvent.change(document.querySelector('#lf-ville'), { target: { value: 'Rabat' } })
      fireEvent.click(await screen.findByRole('button', { name: /Doublon/ }))
      await waitFor(() => expect(onOpenDuplicate).toHaveBeenCalledWith(77))
      expect(crmApi.updateLead).toHaveBeenCalledWith(1, { ville: 'Rabat' })
      expect(crmApi.updateLead.mock.invocationCallOrder[0])
        .toBeLessThan(onOpenDuplicate.mock.invocationCallOrder[0])
    } finally { dupMatches.current = [] }
  })
})

describe('AERR166 — Abandonner respecté, refus de A jamais posé sur B', () => {
  it('AERR166 — Abandonner : aucun PATCH au démontage', async () => {
    const confirmNatif = vi.spyOn(window, 'confirm').mockReturnValue(true)
    try {
      crmApi.updateLead.mockRejectedValueOnce({ response: { status: 500 } })
      const onClose = vi.fn()
      const { unmount } = renderEdit({ onClose })
      await settled()
      fireEvent.change(document.querySelector('#lf-ville'), { target: { value: 'Rabat' } })
      fireEvent.keyDown(document, { key: 'Escape' })
      await waitFor(() => expect(onClose).toHaveBeenCalled())
      expect(confirmNatif).toHaveBeenCalled()
      unmount()
      await new Promise((r) => { setTimeout(r, 30) })
      expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
      expect(sessionStorage.getItem('taqinor.lead.draft.1')).toBeNull()
    } finally { confirmNatif.mockRestore() }
  })

  it('AERR166 — refus de A après passage à B : rien sous B', async () => {
    let rejeter
    crmApi.updateLead.mockImplementationOnce(() => new Promise((_, r) => { rejeter = r }))
    crmApi.getLead.mockImplementation((id) => Promise.resolve({ data: { ...LEAD_A, id } }))
    try {
      const store = makeStore()
      const fiche = (lead) => (
        <Provider store={store}><MemoryRouter>
          <LeadWorkspace lead={lead} onClose={vi.fn()} onSaved={vi.fn()} />
        </MemoryRouter></Provider>
      )
      const { rerender } = render(fiche(LEAD_A))
      await settled()
      fireEvent.change(document.querySelector('#lf-email'), { target: { value: 'ali@' } })
      rerender(fiche({ ...LEAD_A, id: 2, nom: 'Sara' }))
      await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(1, expect.objectContaining({ email: 'ali@' })))
      await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(2))
      await act(async () => { rejeter({ response: { status: 400, data: { email: ['Saisissez une adresse e-mail valide.'] } } }) })
      expect(screen.queryByText('Saisissez une adresse e-mail valide.')).toBeNull()
      expect(screen.queryByRole('button', { name: /Réessayer/ })).toBeNull()
    } finally {
      crmApi.getLead.mockImplementation(() => Promise.resolve({ data: { ...LEAD_A } }))
      sessionStorage.clear()  // le brouillon local de A (refusé) garde sa saisie : ne pas la prêter aux suites
    }
  })

  it('AERR166 — fiche en création : Ouvrir le doublon demande', async () => {
    dupMatches.current = [{ id: 77, nom: 'Doublon' }]
    const confirmNatif = vi.spyOn(window, 'confirm').mockReturnValue(false)
    try {
      const onOpenDuplicate = vi.fn()
      renderCreate({ onOpenDuplicate })
      fireEvent.change(document.querySelector('#lf-nom'), { target: { value: 'Karim' } })
      fireEvent.click(await screen.findByRole('button', { name: /Doublon/ }))
      await waitFor(() => expect(confirmNatif).toHaveBeenCalled())
      expect(onOpenDuplicate).not.toHaveBeenCalled()
      expect(crmApi.createLead).not.toHaveBeenCalled()
    } finally { dupMatches.current = []; confirmNatif.mockRestore() }
  })
})

describe('LW37 — adversité du moteur (blueprint D2)', () => {
  it('autosauvegarde : n’envoie QUE les clés modifiées (PATCH partiel)', async () => {
    renderEdit()
    await settled()
    fireEvent.change(document.querySelector('#lf-ville'), { target: { value: 'Rabat' } })
    await waitFor(
      () => expect(crmApi.updateLead).toHaveBeenCalledWith(1, { ville: 'Rabat' }),
      { timeout: 3000 },
    )
  })

  it('écho canonisé du serveur ré-hydrate le champ (jamais la valeur optimiste)', async () => {
    crmApi.updateLead.mockResolvedValueOnce({
      data: { id: 1, telephone: '212612345678', date_modification: '2026-07-19T10:00:00Z' },
    })
    renderEdit()
    await settled()
    fireEvent.change(document.querySelector('#lf-telephone'), { target: { value: '0612345678' } })
    await waitFor(
      () => expect(document.querySelector('#lf-telephone').value).toBe('212612345678'),
      { timeout: 3000 },
    )
  })

  it('échec réseau : le brouillon reste intact + affordance « Réessayer »', async () => {
    await echecReseauAutosaveVille(LEAD_A)
    // Le brouillon n'est jamais perdu : le champ garde la valeur tapée.
    expect(document.querySelector('#lf-ville').value).toBe('Rabat')
  })

  it('SIGNED via le rail ouvre SigneDialog, jamais un PATCH d’étape direct', async () => {
    renderEdit()
    await settled()
    fireEvent.click(screen.getByText('rail-signe'))
    expect(screen.getByTestId('signe-dialog')).toBeInTheDocument()
    expect(crmApi.updateLead).not.toHaveBeenCalledWith(1, expect.objectContaining({ stage: 'SIGNED' }))
  })

  // F4 — le raccourci « Relancer la cadence » du menu « ⋯ » du rail identité
  // (onAction('relance-cadence'), hors de SectionPipeline) doit recharger la
  // frise de cadence (CadenceFrise, montée réellement ici par SectionPipeline
  // en mode édition) — avant le correctif, seul le compteur LOCAL de
  // SectionPipeline (ses propres boutons Relancer/Arrêter) la rechargeait.
  it('F4 — le raccourci « ⋯ » du rail recharge la frise de cadence (CadenceFrise)', async () => {
    crmApi.getLeadVisites = vi.fn(() => Promise.resolve({ data: { visites: [] } }))
    renderEdit()
    await settled()
    // Les lecteurs des étapes (frise, champ « Relance le », ligne d'action)
    // montent dans le même rendu : ils partagent UNE requête. Idem les visites.
    await waitFor(() => expect(crmApi.getRelanceEtapesLead).toHaveBeenCalledTimes(1))
    expect(crmApi.getLeadVisites).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByText('rail-relance-cadence'))
    await waitFor(() => expect(crmApi.initialiserRelance).toHaveBeenCalledWith(1, { cadence: 'contact' }, { suppressErrorToast: true }))
    // Le raccourci bump `relanceVersion` : une seule relecture, partagée.
    await waitFor(() => expect(crmApi.getRelanceEtapesLead).toHaveBeenCalledTimes(2))
  })
})

describe('LW37 — rafale J/K + suggestions + icônes (migré VX224/VX249/VX45)', () => {
  it('la touche J navigue vers le lead suivant de la file (gardée par le moteur)', async () => {
    const onNavigateLead = vi.fn()
    const queue = [LEAD_A, { id: 2, nom: 'Sara', prenom: '', stage: 'NEW' }]
    renderEdit({ leadsQueue: queue, onNavigateLead })
    await settled()
    // La touche J est écoutée sur `window` ; un keydown sur `document` y remonte.
    fireEvent.keyDown(document, { key: 'j' })
    await waitFor(() => expect(onNavigateLead).toHaveBeenCalledWith(queue[1]))
  })

  it.each([
    ['sans paramètres du suivi : les flèches de la liste', '/crm/leads?lead=1', 1],
    ['L5F-269 — ouverte depuis le suivi, ordre non servi : ni flèches ni J', '/crm/leads?lead=1&file=suivi&etape=12', 0],
    ['L5F-269 — le suivi passe SA file : flèches et J dans son ordre', '/crm/relances?lead=1&file=suivi&etape=12', 1, true],
  ])('%s', async (_cas, adresse, fois, fileSuivi = false) => {
    const onNavigateLead = vi.fn()
    const queue = [LEAD_A, { id: 2, nom: 'Sara', prenom: '', stage: 'NEW' }]
    render(
      <Provider store={makeStore(42, {})}>
        <MemoryRouter initialEntries={[adresse]}>
          <LeadWorkspace lead={LEAD_A} leadsQueue={queue} onNavigateLead={onNavigateLead} onClose={vi.fn()} fileSuivi={fileSuivi} />
        </MemoryRouter>
      </Provider>,
    )
    await settled()
    expect(screen.queryAllByRole('button', { name: /Lead suivant/ })).toHaveLength(fois)
    fireEvent.keyDown(document, { key: 'j' })
    await act(() => new Promise((r) => { setTimeout(r, 20) }))
    expect(onNavigateLead).toHaveBeenCalledTimes(fois)
  })

  it('L5F-269 — file du suivi de trois étapes : la fiche de la deuxième lit « 2 sur 3 » ; file vide : ni rang ni flèches', async () => {
    const file = fileDuSuivi([{ id: 11, lead: 7 }, { id: 12, lead: LEAD_A.id }, { id: 13, lead: 9 }])
    const onNavigateLead = vi.fn()
    const monter = (leadsQueue) => render(
      <Provider store={makeStore(42, {})}>
        <MemoryRouter initialEntries={[`/crm/relances?lead=${LEAD_A.id}&file=suivi&etape=12`]}>
          <LeadWorkspace lead={LEAD_A} leadsQueue={leadsQueue} onNavigateLead={onNavigateLead} onClose={vi.fn()} fileSuivi />
        </MemoryRouter>
      </Provider>,
    )
    const { unmount } = monter(file)
    await settled()
    expect(document.querySelector('.lw-nav-pos')).toHaveTextContent('2 sur 3')
    fireEvent.click(screen.getByRole('button', { name: /Lead suivant/ }))
    await waitFor(() => expect(onNavigateLead).toHaveBeenCalledWith({ id: 9, etape: 13 }))
    unmount()
    monter(fileDuSuivi(undefined))
    await settled()
    expect(document.querySelector('.lw-nav-pos')).toBeNull()
    expect(screen.queryAllByRole('button', { name: /Lead (suivant|précédent)/ })).toHaveLength(0)
  })

  it('VX249 — un champ suggéré (ville VX93) porte le style suggéré, retiré à la 1re frappe', () => {
    localStorage.setItem('vx93.lead.ville', 'Casablanca')
    renderCreate()
    const ville = document.querySelector('#lf-ville')
    expect(ville.value).toBe('Casablanca')
    expect(ville.className).toContain('vx-suggested-field')
    // Deux champs suggérés rendent le même hint (owner VX93 + ville) — on
    // vérifie CELUI de la ville par son id d'accessibilité.
    expect(document.querySelector('#lf-ville-hint')).toHaveTextContent('Suggéré — modifiable')
    fireEvent.change(ville, { target: { value: 'Casablanca-Anfa' } })
    expect(document.querySelector('#lf-ville').className).not.toContain('vx-suggested-field')
  })

  it('VX45 — la navigation des sections rend des icônes lucide (SVG), pas des emojis bruts', () => {
    renderCreate()
    const nav = document.querySelector('.lw-secnav')
    expect(nav.querySelectorAll('svg.lw-secnav-icon').length).toBeGreaterThan(0)
  })
})

describe('L5F-269 — les flèches par la file du suivi, fiche ouverte à côté', () => {
  // Les étapes telles que SERVIES : le lead 1 au milieu, dans un ordre que rien ne retrie.
  const ETAPES = [{ id: 10, lead: 9 }, { id: 11, lead: 1 }, { id: 12, lead: 2 }]
  const parLeSuivi = async (file) => {
    const onAller = vi.fn()
    render(
      <Provider store={makeStore(42, {})}>
        <MemoryRouter initialEntries={['/crm/relances?lead=1&file=suivi&etape=11']}>
          <FicheACote lead={LEAD_A.id} large onModifiee={vi.fn()} onFermer={vi.fn()} file={file} onAller={onAller} />
        </MemoryRouter>
      </Provider>,
    )
    await waitFor(() => expect(document.querySelector('#lf-ville')).not.toBeNull(), { timeout: 4000 })
    return onAller
  }

  it.each([['suivant', 2, 12], ['précédent', 9, 10]])(
    'trois étapes : « 2 sur 3 », et « %s » suit l’ordre servi', async (sens, lead, etape) => {
      const onAller = await parLeSuivi(fileDuSuivi(ETAPES))
      expect(document.querySelector('.lw-nav-pos')).toHaveTextContent('2 sur 3')
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`Lead ${sens}`) }))
      await waitFor(() => expect(onAller).toHaveBeenCalledWith({ id: lead, etape }))
      cleanup()
    })

  it.each([
    ['réponse du suivi absente ou en échec : file vide', () => fileDuSuivi(undefined)],
    ['aucune file passée', () => null],
  ])('%s — ni flèches ni rang, J sans effet', async (_cas, file) => {
    const onAller = await parLeSuivi(file())
    expect(document.querySelector('.lw-nav')).toBeNull()
    expect(screen.queryByRole('button', { name: /Lead (suivant|précédent)/ })).toBeNull()
    fireEvent.keyDown(document, { key: 'j' })
    await act(() => new Promise((r) => { setTimeout(r, 20) }))
    expect(onAller).not.toHaveBeenCalled()
    cleanup()
  })
})

describe('ACAL1245 — responsable servi dans le sélecteur de la fiche', () => {
  it('ACAL1245 — liste des utilisateurs vide, responsable servi : « #lf-owner » montre son nom, jamais « Non assigné »', async () => {
    assigneeReel.current = true
    const servi = { ...LEAD_A, id: 119, owner: 70, owner_nom: 'Responsable Servi', owner_avatar: null }
    crmApi.getLead.mockResolvedValue({ data: servi })
    renderEdit({ lead: servi })
    await settled()
    const bouton = await waitFor(() => {
      const b = document.querySelector('#lf-owner button')
      expect(b).toHaveTextContent('Responsable Servi')
      return b
    })
    expect(bouton).not.toHaveTextContent('Non assigné')
    assigneeReel.current = false
  })
})

describe('PEM44 — bandeau de la fiche d’exemple', () => {
  const BANDEAU = 'Fiche d’exemple — rien n’est envoyé à un client'

  it('la fiche d’exemple ouverte le montre, une vraie fiche non', async () => {
    crmApi.getLead.mockResolvedValueOnce({ data: { ...LEAD_A, exemple: true } })
    renderEdit({ lead: { ...LEAD_A, exemple: true } })
    await settled()
    expect(screen.getByRole('note')).toHaveTextContent(BANDEAU)
    cleanup()
    renderEdit()
    await settled()
    expect(screen.queryByText(BANDEAU)).toBeNull()
  })

  it('A4-06 — au téléphone il défile avec la fiche, au bureau il reste au-dessus', async () => {
    const dansLeCorps = async () => {
      crmApi.getLead.mockResolvedValueOnce({ data: { ...LEAD_A, exemple: true } })
      renderEdit({ lead: { ...LEAD_A, exemple: true } })
      await settled()
      // Au téléphone la fiche s’expose une fois les étapes lues (L5F-285) ; le rail est ici
      // simulé et ne les lit pas : c’est le plafond de 3 s qui l’expose.
      const lire = () => screen.queryAllByRole('note').filter((n) => n.textContent.includes(BANDEAU))
      await waitFor(() => expect(lire()).toHaveLength(1), { timeout: 4000 })
      const notes = lire()
      return Boolean(notes[0].closest('.lw-body--edit'))
    }
    expect(await dansLeCorps()).toBe(false)
    cleanup()
    mockMatchMedia(true)
    expect(await dansLeCorps()).toBe(true)
  })
})

describe('A-12 — barre du pouce : la raison d’un bouton grisé est écrite au-dessus', () => {
  it.each([
    [{}, 'Aucun numéro sur cette fiche'],
    [{ telephone: '123' }, 'Numéro de téléphone invalide'],
    [{ telephone: '0612345678' }, null],
  ])('%j', async (contact, raison) => {
    mockMatchMedia(true)
    crmApi.getLead.mockResolvedValueOnce({ data: { ...LEAD_A, ...contact } })
    renderEdit({ lead: { ...LEAD_A, ...contact } })
    await settled()
    const barre = screen.getByRole('toolbar', { name: 'Actions rapides' })
    if (raison) expect(barre.previousElementSibling).toHaveTextContent(raison)
    else expect(screen.queryByText(/Numéro de téléphone invalide|Aucun numéro sur cette fiche/)).toBeNull()
  })
})

describe('D-CHL5-61 — client qui ne veut plus être contacté : la barre du téléphone', () => {
  it('« WhatsApp » laisse place à sa raison ; « Appeler » et « Note » restent', async () => {
    const origine = window.matchMedia
    window.matchMedia = (q) => ({
      matches: q === '(max-width: 767px)', media: q,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
    })
    try {
      const lead = { ...LEAD_A, telephone: '0612345678', ne_plus_contacter: true }
      crmApi.getLead.mockResolvedValueOnce({ data: lead })
      renderEdit({ lead })
      await settled()
      const barre = within(screen.getByRole('toolbar', { name: 'Actions rapides' }))
      expect(barre.queryByRole('button', { name: /WhatsApp/ })).toBeNull()
      expect(barre.getByText('Ce client ne veut plus être contacté : pas de message WhatsApp.')).toBeInTheDocument()
      expect(barre.getByRole('button', { name: /Appeler/ })).toBeEnabled()
      expect(barre.getByRole('button', { name: /Note/ })).toBeInTheDocument()
    } finally {
      window.matchMedia = origine
    }
  })
})

describe('Barre du pouce — chaque bouton émet le geste attendu', () => {
  it.each([
    [/Appeler/, 'lw:open-appel'],
    [/WhatsApp/, 'lw:open-whatsapp'],
    [/Note/, 'lw:open-note-composer'],
  ])('%s → %s', async (nom, evenement) => {
    mockMatchMedia(true)
    const lead = { ...LEAD_A, telephone: '0612345678' }
    crmApi.getLead.mockResolvedValueOnce({ data: lead })
    renderEdit({ lead })
    await settled()
    const recus = []
    const ecoute = (e) => recus.push(e.detail ?? null)
    window.addEventListener(evenement, ecoute)
    try {
      const barre = within(screen.getByRole('toolbar', { name: 'Actions rapides' }))
      fireEvent.click(barre.getByRole('button', { name: nom }))
      expect(recus.length).toBeGreaterThan(0)
      if (evenement === 'lw:open-appel') expect(recus[0]).toMatchObject({ leadId: LEAD_A.id })
    } finally {
      window.removeEventListener(evenement, ecoute)
    }
  })
})
