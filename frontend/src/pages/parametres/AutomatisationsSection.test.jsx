import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CONVERSION_STAGE } from '../../features/crm/stages'

/* XPLT18 — "Générer une règle (IA)" : propose→confirme. La proposition
   appelle POST /api/django/agent/actions/automation-draft/ (via
   automationApi.proposeDraft) qui crée TOUJOURS une règle désactivée ; la
   confirmation reste le bouton "Activer" déjà existant de la liste. */

const {
  proposeDraft, getRules, getRuns, getApprovals, getTemplates,
  getWebhooks, createWebhook, rotateWebhook, updateWebhook, deleteWebhook,
  saveRule, toastError,
} = vi.hoisted(() => ({
  proposeDraft: vi.fn(() => Promise.resolve({
    data: { id: 99, nom: 'Relance J+2', enabled: false, trigger_type: 'devis_accepted', action_type: 'create_activity' },
  })),
  getRules: vi.fn(() => Promise.resolve({ data: { results: [] } })),
  getRuns: vi.fn(() => Promise.resolve({ data: { results: [] } })),
  getApprovals: vi.fn(() => Promise.resolve({ data: { results: [] } })),
  getTemplates: vi.fn(() => Promise.resolve({ data: [] })),
  // WIR61 — webhooks entrants (panneau IncomingWebhookPanel).
  getWebhooks: vi.fn(() => Promise.resolve({ data: { results: [] } })),
  createWebhook: vi.fn(() => Promise.resolve({ data: {} })),
  rotateWebhook: vi.fn(() => Promise.resolve({ data: {} })),
  updateWebhook: vi.fn(() => Promise.resolve({ data: {} })),
  deleteWebhook: vi.fn(() => Promise.resolve({ data: {} })),
  // AMSG94 — ajout d'une règle (refus 400 par champ simulé dans le test).
  saveRule: vi.fn(() => Promise.resolve({ data: {} })),
  toastError: vi.fn(),
}))

vi.mock('../../api/automationApi', () => ({
  default: {
    proposeDraft, getRules, getRuns, getApprovals, getTemplates,
    getWebhooks, createWebhook, rotateWebhook, updateWebhook, deleteWebhook,
    saveRule,
  },
}))

vi.mock('../../ui/confirm', async (importOriginal) => {
  const reel = await importOriginal()
  return { ...reel, toast: { ...reel.toast, error: toastError } }
})

import AutomatisationsSection from './AutomatisationsSection'
import { renderAvecAuth } from '../../test/renderAvecAuth'

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('AutomatisationsSection — XPLT18 générer une règle (IA)', () => {
  it('propose un brouillon désactivé et le signale confirmable', async () => {
    // delay:null — supprime le délai inter-frappe de userEvent : `user.type`
    // (30 caractères) + re-rendus Radix rendaient ce test lent (~9 s) et il
    // dépassait le timeout de 20 s sous forte charge parallèle. Sans délai il
    // tombe à ~1-2 s, avec une large marge.
    const user = userEvent.setup({ delay: null })
    render(<AutomatisationsSection />)

    await screen.findByText('Automatisations')
    await user.click(screen.getByRole('button', { name: /Générer une règle \(IA\)/ }))

    const desc = screen.getByPlaceholderText(/Décrivez la règle/)
    await user.type(desc, 'Relance J+2 après devis accepté')
    await user.click(screen.getByRole('button', { name: 'Proposer le brouillon' }))

    await waitFor(() => expect(proposeDraft).toHaveBeenCalledWith(expect.objectContaining({
      nom: 'Relance J+2 après devis accepté',
      trigger_type: 'lead_stage_change',
      action_type: 'create_activity',
    })))
    expect(await screen.findByText(/désactivé — activez-le/)).toBeInTheDocument()
    // Recharge la liste des règles après la proposition (pour voir le brouillon désactivé).
    expect(getRules).toHaveBeenCalledTimes(2)
  })

  it("refuse de proposer sans description", async () => {
    const user = userEvent.setup({ delay: null })
    render(<AutomatisationsSection />)

    await screen.findByText('Automatisations')
    await user.click(screen.getByRole('button', { name: /Générer une règle \(IA\)/ }))
    await user.click(screen.getByRole('button', { name: 'Proposer le brouillon' }))

    expect(await screen.findByText('Décrivez la règle souhaitée.')).toBeInTheDocument()
    expect(proposeDraft).not.toHaveBeenCalled()
  })
})

describe('AutomatisationsSection — WIR61 (12 déclencheurs + webhooks)', () => {
  it('sait libeller les 5 déclencheurs jusqu’ici manquants', async () => {
    // Une règle par nouveau déclencheur : la liste affiche son libellé FR
    // (triggerLabel) — ce qui prouve que TRIGGERS couvre les 12 clés backend.
    getRules.mockResolvedValue({
      data: {
        results: [
          { id: 1, nom: 'R1', enabled: true, trigger_type: 'webhook_inbound', action_type: 'send_email', trigger_config: {}, action_config: {} },
          { id: 2, nom: 'R2', enabled: true, trigger_type: 'record_state_change', action_type: 'send_email', trigger_config: {}, action_config: {} },
          { id: 3, nom: 'R3', enabled: true, trigger_type: 'date_echeance_champ', action_type: 'send_email', trigger_config: {}, action_config: {} },
          { id: 4, nom: 'R4', enabled: true, trigger_type: 'projet_status_change', action_type: 'send_email', trigger_config: {}, action_config: {} },
          { id: 5, nom: 'R5', enabled: true, trigger_type: 'projet_phase_change', action_type: 'send_email', trigger_config: {}, action_config: {} },
        ],
      },
    })
    render(<AutomatisationsSection />)
    await screen.findByText('Automatisations')
    for (const label of [
      'Webhook entrant', "Changement d'état d'un enregistrement",
      'Échéance de champ (± N jours)', 'Changement de statut de projet',
      'Changement de phase de projet',
    ]) {
      expect(await screen.findByText(label)).toBeInTheDocument()
    }
  })

  it('charge le panneau des webhooks entrants au montage', async () => {
    render(<AutomatisationsSection />)
    await screen.findByText('Webhooks entrants')
    await waitFor(() => expect(getWebhooks).toHaveBeenCalled())
  })
})

describe('AutomatisationsSection — AMSG94 refus du serveur sous « Config action »', () => {
  it("le 400 action_config s'affiche sous Config action, pas « Ajout impossible. »", async () => {
    saveRule.mockRejectedValueOnce({
      response: { status: 400, data: { action_config: ["« Envoyer un email » : corps obligatoire (clé « body »)."] } },
    })
    render(<AutomatisationsSection />)
    await screen.findByText('Automatisations')
    fireEvent.change(screen.getByPlaceholderText('Nom de la règle'), { target: { value: 'Relance' } })
    const config = screen.getByPlaceholderText(/^Config action \(JSON, ex\./)
    fireEvent.change(config, { target: { value: '{"subject": "Relance"}' } })
    fireEvent.click(screen.getByRole('button', { name: /Ajouter la règle/ }))

    await waitFor(() => expect(saveRule).toHaveBeenCalled())
    expect(await screen.findByText(/corps obligatoire/)).toBeInTheDocument()
    expect(config).toHaveAttribute('aria-invalid', 'true')
    expect(toastError).not.toHaveBeenCalledWith('Ajout impossible.')
    // L'erreur s'efface à la frappe dans ce champ.
    fireEvent.change(config, { target: { value: '{"subject": "Relance", "body": "x"}' } })
    expect(screen.queryByText(/corps obligatoire/)).toBeNull()
  })
})

describe('AutomatisationsSection — M-17 des choix, jamais du JSON à écrire', () => {
  it('l’étape se choisit, le texte se tape, la règle part avec les clés du moteur', async () => {
    const user = userEvent.setup({ delay: null })
    render(<AutomatisationsSection />)
    await user.type(await screen.findByPlaceholderText('Nom de la règle'), 'Rappel')
    await user.click(screen.getByRole('combobox', { name: 'Nouvelle étape du lead' }))
    await user.click(await screen.findByRole('option', { name: 'Signé' }))
    await user.type(screen.getByLabelText('Texte de la note'), 'Appeler')
    await user.click(screen.getByRole('button', { name: /Ajouter la règle/ }))
    await waitFor(() => expect(saveRule).toHaveBeenCalled())
    expect(saveRule.mock.calls.at(-1)[1]).toMatchObject({
      trigger_config: { stage: CONVERSION_STAGE }, action_config: { body: 'Appeler' } })
  })

  it('une règle enregistrée dit son étape', async () => {
    getRules.mockResolvedValueOnce({ data: { results: [{ id: 1, nom: 'R', enabled: true,
      trigger_type: 'lead_stage_change', action_type: 'create_activity',
      trigger_config: { stage: CONVERSION_STAGE }, action_config: {} }] } })
    render(<AutomatisationsSection />)
    expect(await screen.findByText('Signé')).toBeInTheDocument()
  })
})

describe('AutomatisationsSection — seuil d’approbation selon le profil (D-CHL5-69)', () => {
  const ajouter = async (auth) => {
    const user = userEvent.setup({ delay: null })
    renderAvecAuth(<AutomatisationsSection />, auth)
    await user.click(await screen.findByRole('checkbox', { name: 'Exiger une approbation' }))
    return user
  }
  it('Technicien responsable : « réservé » à la place du seuil, jamais envoyé', async () => {
    const user = await ajouter({ role: 'responsable', role_nom: 'Technicien responsable', permissions: ['parametres_voir'] })
    expect(screen.getByText('Seuil : réservé')).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('Seuil (ex. remise %)')).toBeNull()
    fireEvent.change(screen.getByPlaceholderText(/Nom de la règle/), { target: { value: 'Relance' } })
    await user.click(screen.getByRole('button', { name: /Ajouter la règle/ }))
    await waitFor(() => expect(saveRule).toHaveBeenCalled())
    expect(saveRule.mock.calls[0][1]).toHaveProperty('requires_approval', true)
    expect(saveRule.mock.calls[0][1]).not.toHaveProperty('approval_threshold')
  })
  it('Technicien : aucune mention du seuil', async () => {
    await ajouter({ role: 'normal', role_nom: 'Technicien', permissions: ['parametres_voir'] })
    expect(screen.queryByText(/Seuil/)).toBeNull()
    expect(screen.queryByPlaceholderText('Seuil (ex. remise %)')).toBeNull()
  })
})

// TP-42 — règles et webhooks : administrateur ; approbations : responsable aussi.
describe('TP-42 automatisations en lecture seule', () => {
  const monter = async (auth) => {
    getRules.mockResolvedValue({ data: { results: [
      { id: 1, nom: 'Relance', enabled: true, trigger_type: 'webhook_inbound', action_type: 'send_email', trigger_config: {}, action_config: {} },
    ] } })
    getApprovals.mockResolvedValue({ data: { results: [{ id: 3, rule_nom: 'Remise' }] } })
    getTemplates.mockResolvedValue({ data: [{ id: 't', nom: 'Modèle', description: 'D' }] })
    renderAvecAuth(<AutomatisationsSection />, auth)
    await screen.findByText('Relance')
  }
  const gestes = /Activée|Désactivée|Supprimer|Générer|modèle|Ajouter la règle/

  it('responsable : phrase, aucun geste sur les règles, approbations gardées', async () => {
    await monter({ role: 'responsable', role_nom: 'Chef', permissions: ['parametres_modifier'] })
    expect(screen.getByTestId('section-lecture-seule')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: gestes })).toBeNull()
    expect(screen.queryByPlaceholderText('Nom de la règle')).toBeNull()
    expect(screen.queryByTestId('webhook-panel')).toBeNull()
    expect(screen.getByText('Activée')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Approuver' })).toBeInTheDocument()
    expect(getWebhooks).not.toHaveBeenCalled()
  })

  it('rôle sans palier responsable : pas de décision non plus', async () => {
    await monter({ role: 'normal', role_nom: 'Lecteur', permissions: ['parametres_voir'] })
    expect(screen.queryByRole('button', { name: /Approuver|Rejeter/ })).toBeNull()
    expect(screen.getByText('Remise')).toBeInTheDocument()
  })

  it('administrateur : rien ne change', async () => {
    await monter({ role: 'admin', role_nom: null, permissions: [] })
    expect(screen.queryByTestId('section-lecture-seule')).toBeNull()
    expect(screen.getByRole('button', { name: 'Activée' })).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Nom de la règle')).toBeInTheDocument()
    expect(screen.getByTestId('webhook-panel')).toBeInTheDocument()
  })
})
