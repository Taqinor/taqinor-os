import { describe, it, expect, vi } from 'vitest'
import { renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'
import { LEAD_A, installerHooksLeadWorkspace, ouvrirGroupe } from '../../../test/leadWorkspaceMocks'
import { screen, fireEvent, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import crmApi from '../../../api/crmApi'
import { RAISONS_FROID } from '../raisonsFroid'
import { QUOTE_SENT_STAGE } from '../stages'

/* LW16-wire — le contrat `onAction` du rail (IdentityRail/StageControl, lane 2)
   gagne deux cas : 'set-field' (édition rapide responsable/relance) et
   'change-stage' (StageControl, transitions non-SIGNED — passe par le MÊME
   moteur `changeStage` que le raccourci clavier « 1-4 », LW23), avec un toast
   d'erreur unique côté moteur (useLeadDraft.js) sur un recul de funnel (400). */
vi.mock('sonner', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, toast: { ...actual.toast, error: vi.fn(), success: vi.fn() } }
})

vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({
  default: (props) => <div data-testid="panneau-devis" data-kwc={props.targetKwc ?? ''} />,
}))
const signe = vi.hoisted(() => ({ props: null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: (props) => { signe.props = props; return null } }))

// IdentityRail réel n'est encore qu'un placeholder (LW14-18 pas construit) —
// on l'intercepte pour exposer le contrat `onAction` à des boutons de test,
// EXACTEMENT le patron déjà établi (AssigneePicker/CustomFieldsInput ci-dessus).
vi.mock('./IdentityRail', async () => (await import('../../../test/leadWorkspaceMocks'))
  .identityRailMock([
    [['set-field', { key: 'owner', value: '7' }], 'set-field-owner'],
    [['change-stage', 'CONTACTED'], 'change-stage-contacted'],
    [['set-field', { key: 'batterie_souhaitee', value: 'les_deux' }], 'set-field-batterie'],
    [['open-devis', 'auto'], 'open-devis-auto'],
    [['relance-arreter'], 'relance-arreter'],
    [['signe'], 'signe'],
    [['change-stage', (await import('../stages')).COLD_STAGE], 'change-stage-froid'],
  ]))

vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiLeadWorkspace())


installerHooksLeadWorkspace()

function renderEdit(lead = LEAD_A) {
  return renderLeadWorkspace({ lead })
}

describe("LW16-wire — onAction('set-field'/'change-stage')", () => {
  it("'set-field' pousse la valeur dans le draft (autosauvegarde débouncée, comme toute frappe)", () => {
    renderEdit()
    fireEvent.click(screen.getByText('set-field-owner'))
    // Pas de PATCH immédiat (débounce 1.5s) — c'est du SET_FIELD, pas un
    // point-write : la preuve est l'ABSENCE d'appel synchrone à updateLead.
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })

  it("'change-stage' appelle le même moteur que le raccourci clavier « 2 » (PATCH {stage})", async () => {
    renderEdit()
    fireEvent.click(screen.getByText('change-stage-contacted'))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(1, { stage: 'CONTACTED' }))
  })

  // LW42 — CONTRAT MIS À JOUR. Avant : un toast FIXE « Retour d'étape non
  // autorisé » pour TOUT 400 (donc un message faux pour un lead perdu
  // verrouillé), et SILENCE total hors-400 (un clic hors-ligne ne disait rien).
  // Les deux étaient les bugs décrits par LW42 ; ces tests actent le nouveau
  // comportement, ils ne l'assouplissent pas.
  it('un recul de funnel refusé (400) surface le VRAI message serveur, une seule fois', async () => {
    crmApi.updateLead.mockRejectedValueOnce({ response: { status: 400, data: { detail: 'stage backward' } } })
    renderEdit()
    fireEvent.click(screen.getByText('change-stage-contacted'))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('stage backward'))
    expect(toast.error).toHaveBeenCalledTimes(1)
  })

  // L5F-308 — la fiche : le refus de mise au Froid se lit sous la raison.
  it('mise au Froid refusée : le texte du serveur sous la raison, dialogue ouvert, aucun toast', async () => {
    const refus = 'Ce lead n\'a encore jamais été contacté : notez d\'abord un premier contact.'
    crmApi.updateLead.mockRejectedValueOnce({
      response: { status: 409, data: { parc_raison: [refus], detail: refus } },
    })
    renderEdit()
    fireEvent.click(screen.getByText('change-stage-froid'))
    const raison = await screen.findByRole('combobox', { name: 'Raison de mise au Froid' })
    fireEvent.change(raison, { target: { value: RAISONS_FROID[0][0] } })
    fireEvent.click(screen.getByRole('button', { name: 'Mettre au Froid' }))
    await waitFor(() => expect(raison).toHaveAttribute('aria-invalid', 'true'))
    expect(raison).toHaveAccessibleDescription(refus)
    expect(raison).toBeInTheDocument()
    expect(toast.error).not.toHaveBeenCalled()
  })

  // L5F-302 — 409 de version : la fiche a changé, sans dire par qui.
  const VERSION = {
    response: {
      status: 409,
      data: {
        detail: 'Cet enregistrement a été modifié par quelqu\'un d\'autre depuis son ouverture. '
          + 'Rechargez-le avant d\'enregistrer.',
        code: 'conflit_version', lock_version: 4, actuel: {},
        champs_changes: [{ champ: 'ville', libelle: 'Ville', valeur_actuelle: 'Fès' }],
      },
    },
  }
  it('409 de version au changement d\'étape : le bandeau de conflit le dit, sans message volant', async () => {
    crmApi.updateLead.mockRejectedValueOnce({ response: { status: 409, data: {
      ...VERSION.response.data, actuel: { id: 1, stage: QUOTE_SENT_STAGE, lock_version: 4 },
    } } })
    renderEdit()
    fireEvent.click(screen.getByText('change-stage-contacted'))
    await screen.findByText('Cette fiche a changé pendant votre saisie.')
    expect(screen.getByRole('group', { name: 'Étape' })).toBeInTheDocument()
    expect(toast.error).not.toHaveBeenCalled()
  })

  // DEV-202611-0061 (13/11/2026) — choix batterie changé puis « devis
  // automatique » 1 s après : le devis partait avant l'autosauvegarde et le
  // serveur lisait l'ancien choix. Le panneau (qui crée le devis) n'ouvre
  // qu'APRÈS l'enregistrement de la fiche.
  it("'open-devis' attend l'enregistrement de la fiche avant d'ouvrir le panneau devis", async () => {
    let resoudre
    crmApi.updateLead.mockImplementationOnce(() => new Promise((r) => { resoudre = r }))
    renderEdit()
    fireEvent.click(screen.getByText('set-field-batterie'))
    fireEvent.click(screen.getByText('open-devis-auto'))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(
      1, expect.objectContaining({ batterie_souhaitee: 'les_deux' })))
    expect(screen.queryByTestId('panneau-devis')).toBeNull()
    resoudre({ data: { id: 1, batterie_souhaitee: 'les_deux' } })
    expect(await screen.findByTestId('panneau-devis')).toBeTruthy()
  })

  it('fiche déjà enregistrée : le panneau devis s’ouvre tout de suite, sans PATCH', async () => {
    renderEdit()
    fireEvent.click(screen.getByText('open-devis-auto'))
    expect(await screen.findByTestId('panneau-devis')).toBeTruthy()
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })

  it('une autre erreur (réseau/500) n’est plus muette : toast générique distinct', async () => {
    crmApi.updateLead.mockRejectedValueOnce({ response: { status: 500 } })
    renderEdit()
    fireEvent.click(screen.getByText('change-stage-contacted'))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalled())
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Échec du changement d'étape — réessayez."))
    expect(toast.error).toHaveBeenCalledTimes(1)
  })
})

// D-ACAL-154 — le bouton « Devis automatique » du rail lit la taille tapée dans
// l'onglet Devis (même analyseur que le bouton de l'onglet : devisIntent).
describe("D-ACAL-154 — onAction('open-devis', 'auto') du rail reprend la taille tapée", () => {
  it('taille tapée dans l’onglet Devis → le panneau s’ouvre avec cette taille', async () => {
    crmApi.getLead.mockImplementation((id) => Promise.resolve({
      data: { id, nom: 'Ali', prenom: 'Ben', stage: 'NEW', is_archived: false, devis_auto: { pret: true, manquants: [] } },
    }))
    renderEdit()
    await ouvrirGroupe('devis')
    fireEvent.change(await screen.findByTestId('lw-devis-kwc'), { target: { value: '4.2' } })
    fireEvent.click(screen.getByText('open-devis-auto'))
    expect((await screen.findByTestId('panneau-devis')).getAttribute('data-kwc')).toBe('4.2')
    sessionStorage.clear()
  })

  it('cible refusée (« 1.234,5 ») → le bouton du rail retient le devis', async () => {
    crmApi.getLead.mockImplementation((id) => Promise.resolve({
      data: { id, nom: 'Ali', prenom: 'Ben', stage: 'NEW', is_archived: false, devis_auto: { pret: true, manquants: [] } },
    }))
    renderEdit()
    await ouvrirGroupe('devis')
    const champ = await screen.findByTestId('lw-devis-kwc')
    fireEvent.change(champ, { target: { value: '4.2' } })
    fireEvent.blur(champ)
    fireEvent.change(champ, { target: { value: '1.234,5' } })
    fireEvent.blur(champ)
    fireEvent.click(screen.getByText('open-devis-auto'))
    expect(screen.queryByTestId('panneau-devis')).toBeNull()
    expect(screen.getByText(/Écrivez par exemple 1234,5/)).toBeInTheDocument()
    sessionStorage.clear()
  })

  it('rien tapé → aucune taille (comportement d’avant)', async () => {
    renderEdit()
    fireEvent.click(screen.getByText('open-devis-auto'))
    expect((await screen.findByTestId('panneau-devis')).getAttribute('data-kwc')).toBe('')
  })
})

describe("AERR117 — onAction('relance-arreter') : boîte maison, aucun window.prompt", () => {
  it('ouvre une boîte « Motif », puis arrête la cadence avec ce motif', async () => {
    const prompt = vi.spyOn(window, 'prompt')
    crmApi.arreterCadence = vi.fn(() => Promise.resolve({ data: {} }))
    renderEdit()
    fireEvent.click(screen.getByText('relance-arreter'))
    const champ = await screen.findByLabelText("Motif d'arrêt de la cadence")
    fireEvent.change(champ, { target: { value: 'Client injoignable' } })
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }))
    await waitFor(() => expect(crmApi.arreterCadence).toHaveBeenCalledWith(1, { motif: 'Client injoignable' }))
    expect(prompt).not.toHaveBeenCalled()
    prompt.mockRestore()
  })
})

/* MAJEUR2 — en pleine page la fiche reste ouverte après « Signé » : `onSaved` recharge la ligne de la page, que le moteur
   ignore pour un lead déjà ouvert. La fiche se relit donc elle-même (étape, cadence, historique). */
describe('MAJEUR2 — « Signé » en pleine page : la fiche ouverte se relit', () => {
  const ouvrirSigne = async (props) => {
    renderLeadWorkspace({ lead: LEAD_A, ...props })
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByText('signe'))
  }

  it.each([['onAccepted'], ['onFailed']])('%s : GET de la fiche, puis la page est prévenue', async (retour) => {
    const onSaved = vi.fn()
    await ouvrirSigne({ variant: 'page', onSaved })
    signe.props.onConfirmed()
    signe.props[retour]()
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
  })

  it('en fenêtre, la fiche se ferme au clic : aucune relecture, la liste est prévenue', async () => {
    const onSaved = vi.fn()
    const onClose = vi.fn()
    await ouvrirSigne({ onSaved, onClose })
    signe.props.onConfirmed()
    signe.props.onAccepted()
    expect(onClose).toHaveBeenCalled()
    expect(onSaved).toHaveBeenCalled()
    expect(crmApi.getLead).toHaveBeenCalledTimes(1)
  })
})
