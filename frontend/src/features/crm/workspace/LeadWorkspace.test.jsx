import { describe, it, expect, vi } from 'vitest'
import { renderLeadWorkspace, echecReseauAutosaveVille } from '../../../test/leadWorkspaceHarness'
import { LEAD_A, dupMatches, assigneeReel, installerHooksLeadWorkspace, mockMatchMedia } from '../../../test/leadWorkspaceMocks'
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
import { oublierEchanges } from './useLeadDraft'

/* LW37 — sémantiques MIGRÉES des anciennes suites LeadForm.test.jsx +
   LeadFormVX89ResponsiveDialog.test.jsx sur le NOUVEAU cockpit, PLUS les tests
   d'ADVERSITÉ du moteur d'autosauvegarde (blueprint D2) exigés au DoD LW37.

   L'ancienne fiche n'a plus de bouton « Mettre à jour » : l'édition est
   AUTOSAUVÉE (PATCH partiel débouncé) et la fenêtre reste ouverte (SaveChip
   « ✓ Enregistré »). Les rails (IdentityRail/ContextRail) sont interceptés —
   mêmes idiomes que LeadWorkspace.onAction.test.jsx — pour cibler le SHELL + le
   MOTEUR + les SECTIONS RÉELLES (frappe de champ → PATCH partiel). Le lien
   SIGNED→SigneDialog est prouvé ici au niveau du shell (le lien
   StageControl→onSigne est couvert par StageControl.test.jsx — non dupliqué). */

// AERR108 — doublons pilotables par test : `dupMatches` du module de mocks partagé.
vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
// SigneDialog rendu en sonde : prouve l'ouverture par onAction('signe').
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => <div data-testid="signe-dialog" /> }))
// ContextRail neutralisé : ses appels réseau (historique/records/marketing) sont
// hors sujet ici — couverts par ContextRail.test.jsx / TimelineTab.test.jsx.
vi.mock('./ContextRail', () => ({ default: () => null }))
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

  // Un envoi resté sans réponse laisse un doute dans la session. Il ne fait jamais taire une frappe faite sur une fiche à jour :
  // « Alami » → « Autre » (perdu) → « Alami », fiche fermée pendant la panne ; un collègue écrit « Benali » ; la fiche est
  // rouverte depuis la liste À JOUR et « Alami » est retapé par-dessus « Benali ».
  it.each([['relecture en échec', 'panne'], ['relecture lente, frappe avant sa réponse', 400]])(
    'doute ancien, fiche rouverte sur le nom mis par un collègue (%s) : le nom retapé part et se dit enregistré', async (_, relecture) => {
      sessionStorage.clear(); oublierEchanges()
      let base = { ...LEAD_A, id: 31, nom: 'Alami', date_modification: '2026-01-01T00:00:00Z' }
      let envoi = 'ok'
      let lecture = 0
      const envois = []
      const dormir = (ms) => new Promise((fin) => { setTimeout(fin, ms) })
      crmApi.getLead.mockImplementation(async () => {
        const [issue, lue] = [lecture, { ...base }]
        await dormir(issue === 'panne' ? 100 : issue)
        if (issue === 'panne') throw Object.assign(new Error('panne'), { response: { status: 503, data: '' } })
        return { data: lue }
      })
      crmApi.updateLead.mockImplementation(async (id, corps) => {
        const issue = envoi
        envois.push(corps)
        await dormir(200)
        if (issue === 'panne') throw new Error('réseau')
        base = { ...base, ...corps, date_modification: `2026-01-02T00:00:0${envois.length}Z` }
        return { data: { ...base } }
      })
      const avancer = (ms) => act(() => vi.advanceTimersByTimeAsync(ms))
      const nom = () => document.querySelector('#lf-nom')
      const taper = (valeur) => fireEvent.change(nom(), { target: { value: valeur } })
      vi.useFakeTimers()
      try {
        let vue = renderLeadWorkspace({ lead: { ...base } })
        await avancer(3000)
        envoi = 'panne'; lecture = 'panne'
        taper('Autre')
        await avancer(2500)
        expect(envois).toEqual([{ nom: 'Autre' }])
        taper('Alami')
        await avancer(500)
        vue.unmount()
        await avancer(4000)
        base = { ...base, nom: 'Benali', date_modification: '2026-01-02T00:00:00Z' }
        envoi = 'ok'; lecture = relecture
        vue = renderLeadWorkspace({ lead: { ...base } })
        await avancer(relecture === 'panne' ? 2000 : 250)
        expect(nom().value).toBe('Benali')
        taper('Alami')
        await avancer(4000)
        expect(envois.slice(1)).toEqual([{ nom: 'Alami' }])
        expect(base.nom).toBe('Alami')
        expect(nom().value).toBe('Alami')
        expect(document.querySelector('.lw-savechip--saved')).toHaveTextContent('Enregistré')
        expect(document.querySelector('.lw-savechip--error')).toBeNull()
        vue.unmount()
        await avancer(3000)
        expect(envois).toHaveLength(2)
      } finally {
        vi.useRealTimers()
        crmApi.getLead.mockReset(); crmApi.updateLead.mockReset()
        sessionStorage.clear(); oublierEchanges()
      }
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
    renderEdit()
    await settled()
    // CAD48 — l'assertion « appelé 1 fois » est PÉRIMÉE : depuis CAD48, le
    // champ « Relance le » (SectionPipeline, en LECTURE SEULE) lit lui aussi
    // `getRelanceEtapesLead` pour savoir si une cadence est encore active —
    // en plus du chargement initial de CadenceFrise. Deux lecteurs, deux
    // appels légitimes au montage, jamais une seule requête dupliquée.
    await waitFor(() => expect(crmApi.getRelanceEtapesLead).toHaveBeenCalledTimes(2))
    fireEvent.click(screen.getByText('rail-relance-cadence'))
    await waitFor(() => expect(crmApi.initialiserRelance).toHaveBeenCalledWith(1, { cadence: 'contact' }))
    // CAD48 — même raison : le raccourci bump `relanceVersion`, qui refait
    // recalculer LES DEUX lecteurs (CadenceFrise ET le champ « Relance le »
    // de SectionPipeline) — deux appels de plus après résolution.
    await waitFor(() => expect(crmApi.getRelanceEtapesLead).toHaveBeenCalledTimes(4))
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
      const notes = screen.getAllByRole('note').filter((n) => n.textContent.includes(BANDEAU))
      expect(notes).toHaveLength(1)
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
