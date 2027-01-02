import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { CONVERSION_STAGE } from '../../features/crm/stages'
import { CHAMPS_MODIFIABLES, actionsProposees, ficheVisee, versionsUtiles } from './reglesAutomatisation'

/* XPLT18 — "Générer une règle (IA)" : propose→confirme. La proposition
   appelle POST /api/django/agent/actions/automation-draft/ (via
   automationApi.proposeDraft) qui crée TOUJOURS une règle désactivée ; la
   confirmation reste le bouton "Activer" déjà existant de la liste. */

const {
  proposeDraft, getRules, getRuns, getApprovals, getTemplates,
  getWebhooks, createWebhook, rotateWebhook, updateWebhook, deleteWebhook,
  saveRule, toastError,
  simuler, getVersions, restaurerVersion, getLeads, getAssignableUsers, confirm,
} = vi.hoisted(() => ({
  simuler: vi.fn(() => Promise.resolve({ data: { effets: [] } })),
  getVersions: vi.fn(() => Promise.resolve({ data: { results: [] } })),
  restaurerVersion: vi.fn(() => Promise.resolve({ data: {} })),
  getLeads: vi.fn(() => Promise.resolve({ data: { results: [{ id: 41, nom: 'Alami', prenom: 'Sara' }] } })),
  getAssignableUsers: vi.fn(() => Promise.resolve({ data: [{ id: 7, username: 'sami', first_name: 'Sami', last_name: 'Idrissi' }] })),
  confirm: vi.fn(() => Promise.resolve(true)),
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
    saveRule, simuler, getVersions, restaurerVersion,
  },
}))

vi.mock('../../api/crmApi', () => ({ default: { getLeads, getAssignableUsers } }))

vi.mock('../../ui/confirm', async (importOriginal) => {
  const reel = await importOriginal()
  return {
    ...reel,
    toast: { ...reel.toast, error: toastError },
    useConfirmDialog: () => ({ confirm, confirmDelete: confirm }),
  }
})

import AutomatisationsSection from './AutomatisationsSection'
import FormulaireRegle from './FormulaireRegle'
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
    expect(await screen.findByText(/désactivé\. Activez-le/)).toBeInTheDocument()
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
  // Le serveur réserve l'ajout à l'administrateur : l'écran ne montre plus le
  // formulaire aux autres. La règle du seuil se vérifie sur le formulaire seul.
  const envoyer = vi.fn(() => Promise.resolve())
  const ajouter = async (auth) => {
    const user = userEvent.setup({ delay: null })
    renderAvecAuth(<FormulaireRegle onEnregistrer={envoyer} />, auth)
    await user.click(await screen.findByRole('checkbox', { name: 'Exiger une approbation' }))
    return user
  }
  it('Technicien responsable : « réservé » à la place du seuil, jamais envoyé', async () => {
    const user = await ajouter({ role: 'responsable', role_nom: 'Technicien responsable', permissions: ['parametres_voir'] })
    expect(screen.getByText('Seuil : réservé')).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('Seuil (ex. remise %)')).toBeNull()
    fireEvent.change(screen.getByPlaceholderText(/Nom de la règle/), { target: { value: 'Relance' } })
    await user.click(screen.getByRole('button', { name: /Ajouter la règle/ }))
    await waitFor(() => expect(envoyer).toHaveBeenCalled())
    expect(envoyer.mock.calls[0][0]).toHaveProperty('requires_approval', true)
    expect(envoyer.mock.calls[0][0]).not.toHaveProperty('approval_threshold')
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
  const gestes = /Activer|Désactiver|Modifier|Essayer|Historique|Supprimer|Générer|modèle|Ajouter la règle/

  it('responsable sans parametres_modifier : aucun formulaire ni bouton', async () => {
    await monter({ role: 'responsable', role_nom: 'Chef', permissions: [] })
    expect(screen.queryByRole('button', { name: gestes })).toBeNull()
    expect(screen.queryByPlaceholderText('Nom de la règle')).toBeNull()
  })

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
    expect(screen.getByText('Activée')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Désactiver' })).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Nom de la règle')).toBeInTheDocument()
    expect(screen.getByTestId('webhook-panel')).toBeInTheDocument()
  })
})

describe('AutomatisationsSection — modifier, essayer, revenir en arrière', () => {
  const REGLE = {
    id: 5, nom: 'Rappel', enabled: true, trigger_type: 'lead_stage_change',
    action_type: 'create_activity', trigger_config: {}, action_config: { body: 'Appeler' },
  }
  const monter = async () => {
    getRules.mockResolvedValue({ data: { results: [REGLE] } })
    getTemplates.mockResolvedValue({ data: [{
      nom: 'Modele M', trigger_type: 'lead_stage_change', action_type: 'create_activity',
      trigger_config: {}, action_config: {} }] })
    const user = userEvent.setup({ delay: null })
    render(<AutomatisationsSection />)
    const carte = await screen.findByRole('group', { name: 'Rappel' })
    return { user, carte: within(carte) }
  }

  it('« Modifier » ouvre le formulaire rempli et enregistre la même règle', async () => {
    const { user, carte } = await monter()
    await user.click(carte.getByRole('button', { name: 'Modifier' }))
    const nom = carte.getByPlaceholderText('Nom de la règle')
    expect(nom).toHaveValue('Rappel')
    expect(carte.getByLabelText('Texte de la note')).toHaveValue('Appeler')
    await user.clear(nom)
    await user.type(nom, 'Relance')
    await user.click(carte.getByRole('button', { name: 'Enregistrer la règle' }))
    await waitFor(() => expect(saveRule).toHaveBeenCalled())
    expect(saveRule.mock.calls.at(-1)[0]).toBe(5)
    expect(saveRule.mock.calls.at(-1)[1]).toMatchObject({ nom: 'Relance', action_config: { body: 'Appeler' } })
    expect(saveRule.mock.calls.at(-1)[1]).not.toHaveProperty('ordre')
  })

  it('la carte et l’approbation en attente disent le champ, la valeur ou la personne', async () => {
    const regle = (id, nom, action_type, action_config) => ({ ...REGLE, id, nom, action_type, action_config })
    getRules.mockResolvedValue({ data: { results: [
      regle(5, 'Urgent', 'set_field', { field: 'priorite', value: 'haute' }),
      regle(6, 'Confier', 'assign_record', { user_id: 7 }),
    ] } })
    getApprovals.mockResolvedValueOnce({ data: { results: [
      { id: 1, rule: 5, rule_nom: 'Urgent', target_model: 'crm.lead', target_id: 5 }] } })
    getRuns.mockResolvedValueOnce({ data: { results: [
      { id: 1, rule: null, rule_nom: null, status: 'success', status_display: 'Réussi', message: 'Champ « priorite » mis à jour.' }] } })
    render(<AutomatisationsSection />)
    expect(await screen.findByText('À Sami Idrissi')).toBeInTheDocument()
    expect(screen.getByText('Priorité : Haute')).toBeInTheDocument()
    expect(screen.getByText('Mettre à jour un champ, Priorité : Haute')).toBeInTheDocument()
    expect(screen.getByText('Règle supprimée')).toBeInTheDocument()
    expect(screen.getByText('Champ « Priorité » mis à jour.')).toBeInTheDocument()
  })

  it('une version identique à la suivante ne se montre pas', () => {
    const etat = { nom: 'A', enabled: true, action_config: { body: 'x' }, approval_threshold: null }
    const v = (id, snapshot) => ({ id, version: id, snapshot })
    expect(versionsUtiles([v(3, etat), v(2, { ...etat, nom: 'B' }), v(1, { ...etat, nom: 'B' })], etat)
      .map((x) => x.id)).toEqual([2])
  })

  it('une règle modifiée puis quittée demande d’abord, et garde la saisie si on continue', async () => {
    const { user, carte } = await monter()
    await user.click(carte.getByRole('button', { name: 'Modifier' }))
    await user.type(carte.getByPlaceholderText('Nom de la règle'), ' bis')
    confirm.mockResolvedValueOnce(false)
    await user.click(screen.getByRole('button', { name: 'Créer depuis un modèle' }))
    await user.click(await screen.findByText('Modele M'))
    expect(confirm).not.toHaveBeenCalled()
    const ajout = screen.getAllByPlaceholderText('Nom de la règle').at(-1)
    await user.type(ajout, ' à moi')
    await user.click(screen.getByRole('button', { name: 'Créer depuis un modèle' }))
    await user.click(await screen.findByText('Modele M'))
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Abandonner votre saisie ?' }))
    expect(screen.getAllByPlaceholderText('Nom de la règle').at(-1)).toHaveValue('Modele M à moi')
    expect(carte.getByPlaceholderText('Nom de la règle')).toHaveValue('Rappel bis')
  })

  it('« Essayer » dit en français ce qui se passerait, sur la première fiche', async () => {
    simuler.mockResolvedValueOnce({ data: { effets: [
      { action_type: 'create_activity', effet: 'Une activité serait créée.', corps: 'Appeler' },
    ] } })
    const { user, carte } = await monter()
    await user.click(carte.getByRole('button', { name: 'Essayer' }))
    expect(carte.getByText(/rien n’est envoyé ni modifié/)).toBeInTheDocument()
    await user.click(await carte.findByRole('button', { name: 'Voir le résultat' }))
    expect(simuler).toHaveBeenCalledWith(5, { target_model: 'crm.lead', target_id: 41 })
    expect(await carte.findByText('Une activité serait créée.')).toBeInTheDocument()
  })

  it('« Historique » montre date et auteur, et revient après confirmation', async () => {
    getVersions.mockResolvedValue({ data: { results: [{
      id: 12, version: 1, auteur_username: 'sami', date_creation: '2026-12-30T10:00:00Z',
      snapshot: { ...REGLE, nom: 'Ancien nom' },
    }] } })
    const { user, carte } = await monter()
    await user.click(carte.getByRole('button', { name: 'Historique' }))
    expect(await carte.findByText(/Version 1 · remplacée le .*30.* par Sami Idrissi/)).toBeInTheDocument()
    confirm.mockResolvedValueOnce(false)
    const revenir = () => carte.getByRole('button', { name: 'Revenir à cette version' })
    await user.click(revenir())
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(restaurerVersion).not.toHaveBeenCalled()
    await waitFor(() => expect(revenir()).toBeEnabled())
    await new Promise((ok) => setTimeout(ok, 600))
    await user.click(revenir())
    await waitFor(() => expect(restaurerVersion).toHaveBeenCalledWith(12))
  })
})

describe('AutomatisationsSection — ce qui manque se dit sous le champ', () => {
  it('nom vide : le champ est marqué, rien ne part', async () => {
    render(<AutomatisationsSection />)
    const nom = await screen.findByPlaceholderText('Nom de la règle')
    fireEvent.click(screen.getByRole('button', { name: /Ajouter la règle/ }))
    expect(screen.getByText('Donnez un nom à la règle.')).toBeInTheDocument()
    expect(nom).toHaveAttribute('aria-invalid', 'true')
    expect(saveRule).not.toHaveBeenCalled()
  })

  it('assigner sans personne et mettre à jour sans champ : refusés avec une phrase', async () => {
    const user = userEvent.setup({ delay: null })
    render(<AutomatisationsSection />)
    await user.type(await screen.findByPlaceholderText('Nom de la règle'), 'R')
    const choisir = async (liste, option) => {
      await user.click(screen.getByRole('combobox', { name: liste }))
      await user.click(await screen.findByRole('option', { name: option }))
    }
    const ajouter = () => user.click(screen.getByRole('button', { name: /Ajouter la règle/ }))
    await choisir('Alors', 'Assigner un enregistrement')
    await ajouter()
    expect(screen.getByText('Choisissez une personne.')).toBeInTheDocument()
    await choisir('Alors', 'Mettre à jour un champ')
    await ajouter()
    expect(screen.getByText('Choisissez le champ à modifier.')).toBeInTheDocument()
    await choisir('Champ à modifier', 'Priorité')
    await ajouter()
    expect(screen.getByText('Indiquez la nouvelle valeur.')).toBeInTheDocument()
    expect(saveRule).not.toHaveBeenCalled()
    await choisir('Nouvelle valeur', 'Haute')
    await ajouter()
    await waitFor(() => expect(saveRule).toHaveBeenCalled())
    expect(saveRule.mock.calls.at(-1)[1]).toMatchObject({
      action_type: 'set_field', action_config: { field: 'priorite', value: 'haute' } })
  })

  it('les champs proposés sont tous acceptés par le serveur', () => {
    const source = readFileSync('../backend/django_core/apps/automation/actions.py', 'utf8')
    const registre = source.split('SET_FIELD_TARGETS = {')[1].split('\n}')[0]
    for (const [fiche, champs] of Object.entries(CHAMPS_MODIFIABLES)) {
      const acceptes = registre.split(`'${fiche}': {`)[1].split('}')[0]
      for (const { cle } of champs) expect(acceptes).toContain(`'${cle}'`)
    }
  })
})

describe('AutomatisationsSection — ce que le serveur attend', () => {
  it('une adresse se crée avec le numéro de la règle, et seulement pour une règle sans adresse', async () => {
    const regle = (id, nom) => ({ id, nom, enabled: true, trigger_type: 'webhook_inbound',
      action_type: 'send_email', trigger_config: {}, action_config: {} })
    getRules.mockResolvedValue({ data: { results: [regle(2, 'Libre'), regle(3, 'Prise')] } })
    getWebhooks.mockResolvedValue({ data: { results: [{ id: 1, rule: 3, rule_nom: 'Prise', enabled: true, url_path: '••••' }] } })
    const user = userEvent.setup({ delay: null })
    render(<AutomatisationsSection />)
    const panneau = within(await screen.findByTestId('webhook-panel'))
    await user.click(await panneau.findByRole('combobox', { name: 'Règle webhook' }))
    expect(screen.queryByRole('option', { name: 'Prise' })).toBeNull()
    await user.click(screen.getByRole('option', { name: 'Libre' }))
    await user.click(panneau.getByRole('button', { name: /Créer l’adresse/ }))
    expect(createWebhook).toHaveBeenCalledWith({ rule: 2, hmac_secret: '' })
  })

  it('« assigner » n’est proposé que pour une fiche qui a un responsable', () => {
    const cles = (fiche) => actionsProposees(fiche).map((a) => a.key)
    expect(cles('crm.lead')).toContain('assign_record')
    expect(cles('facturation.facture')).not.toContain('assign_record')
    expect(ficheVisee('facture_overdue', {})).toBe('facturation.facture')
  })
})

describe('AutomatisationsSection — échec de chargement', () => {
  it('dit l’échec et propose de réessayer, jamais « Aucune règle »', async () => {
    getRules.mockRejectedValueOnce(new Error('réseau')).mockResolvedValueOnce({ data: { results: [] } })
    render(<AutomatisationsSection />)
    const bouton = await screen.findByRole('button', { name: 'Réessayer' })
    expect(screen.queryByText('Aucune règle')).toBeNull()
    expect(screen.queryByPlaceholderText('Nom de la règle')).toBeNull()
    fireEvent.click(bouton)
    expect(await screen.findByText('Aucune règle')).toBeInTheDocument()
  })
})
