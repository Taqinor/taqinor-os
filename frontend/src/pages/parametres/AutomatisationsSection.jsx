// N72 / N73 / FG3 — Onglet « Automatisations » de la page Paramètres.
//
// Moteur sans code « si ceci → alors cela » sur les ÉVÉNEMENTS PROPRES de l'app
// (changement d'étape lead, devis accepté, statut chantier, facture en retard,
// stock sous seuil…). Chaque règle est éditable, activable/désactivable, et
// chaque exécution est journalisée. Une règle peut exiger une APPROBATION
// propriétaire avant de lancer son action (N73) ; les approbations en attente
// sont listées et décidées ici.
//
// Section autonome : charge ses propres données et s'enregistre seule (sans le
// bouton « Enregistrer » global). Texte en français ; clés techniques en anglais.
// Le formulaire, l'essai et l'historique d'une règle ont leur fichier.
import { useEffect, useState } from 'react'
import { Plus, Trash2, RefreshCw, Wand2, Sparkles } from 'lucide-react'
import { toast, useConfirmDialog } from '../../ui/confirm'
import automationApi from '../../api/automationApi'
import crmApi from '../../api/crmApi'
import useBrouillonGarde from './useBrouillonGarde'
import useRefusCreation from './useRefusCreation'
import useEchecsLecture from './useEchecsLecture'
import EchecLecture from './EchecLecture'
import { ErreursChamps } from './valeursAvant'
import { formatDateTime } from '../../lib/format'
import {
  Card, CardContent, Input, Button, IconButton, Badge, Spinner,
  EmptyState, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import useDroitsReglages from './useDroitsReglages'
import { PhraseLectureSeule } from './SectionEnregistrement'
import { SectionTitle, CarteSection, ErreurChamp } from './peComponents'
import ConfigAutomatisation from './ConfigAutomatisation'
import FormulaireRegle from './FormulaireRegle'
import Pli from './Pli'
import EssaiRegle from './EssaiRegle'
import HistoriqueRegle from './HistoriqueRegle'
import {
  TRIGGERS, NOMS_FICHES, actionsProposees, conditionEnMots, detailAction, enMots, ficheVisee, lire,
  libelleAction, libelleDeclencheur, manquesDeLAction,
} from './reglesAutomatisation'
import { BoutonSupprimerLigne } from './EtatsSection'
import toutesLesPages from './toutesLesPages'
import { toastErreurNonAffichee } from '../../lib/toast'

const TRIGGERS_PROPOSES = TRIGGERS.filter((t) => !t.indisponible)

const RUN_TONE = {
  success: 'success', noop: 'info', skipped: 'neutral',
  pending_approval: 'warning', failed: 'danger',
}

// WIR61 / XPLT4 — Panneau des webhooks entrants tokenisés. Chaque webhook est
// attaché à UNE règle de type `webhook_inbound` : le POST externe reçu sur son
// URL tokenisée devient le contexte des conditions/actions. Le token/URL sont
// générés côté serveur ; la rotation invalide immédiatement l'ancien token.
function IncomingWebhookPanel({ rules }) {
  // APAR41 — dialogue de confirmation MAISON (jamais window.confirm).
  const { confirmDelete: confirmerSuppression } = useConfirmDialog()
  const [hooks, setHooks] = useState([])
  const [ruleId, setRuleId] = useState('')
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState(false)
  // ALEC38 — l'URL complète n'est servie qu'une fois (création / rotation).
  const [urlNeuve, setUrlNeuve] = useState(null)
  const saisie = { rule: ruleId, hmac_secret: secret }
  useBrouillonGarde(saisie, { depuisLeDepart: true })
  const refus = useRefusCreation()
  const [echecs, suivre] = useEchecsLecture()

  const load = () => suivre('hooks', toutesLesPages((params) => automationApi.getWebhooks(params))
    .then((rows) => setHooks(rows)))
  useEffect(() => { load() }, [])

  // Seules les règles de type `webhook_inbound` peuvent porter un webhook.
  const webhookRules = rules.filter((r) => r.trigger_type === 'webhook_inbound')
  // Une règle n'a qu'une adresse : « Changer l'adresse » la renouvelle.
  const sansAdresse = webhookRules.filter((r) => !hooks.some((h) => h.rule === r.id))

  const create = async () => {
    if (!ruleId) { toast.error('Choisissez une règle « Webhook entrant ».'); return }
    setBusy(true)
    try {
      const r = await automationApi.createWebhook({ rule: Number(ruleId), hmac_secret: secret })
      setUrlNeuve(r?.data?.url_path || null)
      setRuleId(''); setSecret(''); refus.effacer(); load()
      toast.success('Webhook créé.')
    } catch (e) { if (!refus.noter(e, ['rule', 'hmac_secret'])) toastErreurNonAffichee(e, 'Création impossible.') }
    finally { setBusy(false) }
  }
  const rotate = async (h) => {
    try {
      const r = await automationApi.rotateWebhook(h.id)
      setUrlNeuve(r?.data?.url_path || null); load(); toast.success('Adresse changée.')
    }
    catch (e) { toastErreurNonAffichee(e, 'Changement impossible.') }
  }
  const toggle = async (h) => {
    try { await automationApi.updateWebhook(h.id, { enabled: !h.enabled }); load() }
    catch (e) { toastErreurNonAffichee(e, 'Modification impossible.') }
  }
  const remove = async (h) => {
    if (!(await confirmerSuppression({ title: 'Supprimer ce webhook ? Son adresse cessera de fonctionner.' }))) return
    try { await automationApi.deleteWebhook(h.id); load() }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }

  return (
    <CarteSection data-testid="webhook-panel">
        <SectionTitle label="Webhooks entrants"
          icon={<><path d="M18 16.98h-5.99c-1.66 0-3.01-1.34-3.01-3s1.34-3 3.01-3H18"/><path d="m21 12-3-3v6z"/><circle cx="6" cy="18" r="3"/></>}/>
        <p className="mb-3.5 text-[11.5px] text-muted-foreground">
          Donnez une adresse web secrète à une règle « Webhook entrant » : quand
          un autre logiciel envoie des informations à cette adresse, la règle se
          déclenche. Vous pouvez aussi exiger un mot de passe partagé. Changer
          l’adresse coupe tout de suite l’ancienne.
        </p>

        {webhookRules.length === 0 ? (
          <EmptyState title="Aucune règle « Webhook entrant »"
            description="Créez d'abord une règle dont le déclencheur est « Webhook entrant »." className="py-6" />
        ) : sansAdresse.length > 0 && !echecs.hooks && (
          <ErreursChamps.Provider value={refus.refus}>
          <div className="mb-3 flex flex-wrap items-end gap-2">
            <div className="min-w-[12.5rem] flex-1">
              <Select value={ruleId} onValueChange={setRuleId}>
                <SelectTrigger aria-label="Règle webhook"><SelectValue placeholder="Règle « Webhook entrant »" /></SelectTrigger>
                <SelectContent>
                  {sansAdresse.map((r) => (
                    <SelectItem key={r.id} value={String(r.id)}>{r.nom}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <ErreurChamp champ="rule" />
            </div>
            <div className="max-w-[220px]">
              <Input placeholder="Mot de passe partagé (optionnel)" value={secret}
                onChange={(e) => setSecret(e.target.value)} />
              <ErreurChamp champ="hmac_secret" />
            </div>
            <Button onClick={create} disabled={busy}><Plus size={16} /> Créer l’adresse</Button>
          </div>
          </ErreursChamps.Provider>
        )}

        {urlNeuve && (
          <div role="status" className="mb-3 rounded-lg border border-border bg-muted p-3 text-xs">
            Adresse complète. Copiez-la maintenant, elle ne sera plus affichée :
            <code className="mt-1 block break-all">{urlNeuve}</code>
          </div>
        )}
        <EchecLecture erreur={echecs.hooks} onRetry={load} />
        <div className="flex flex-col gap-2">
          {hooks.map((h) => (
            <div key={h.id} role="group" aria-label={h.rule_nom ?? 'Règle supprimée'} className="rounded-lg border border-border p-3 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium">{h.rule_nom ?? 'Règle supprimée'}</span>
                <Badge tone={h.enabled ? 'success' : 'neutral'}>
                  {h.enabled ? 'Actif' : 'Inactif'}
                </Badge>
                <code className="ml-auto break-all rounded bg-muted px-1.5 py-0.5">{h.url_path}</code>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Button size="sm" variant="ghost" onClick={() => rotate(h)}>
                  <RefreshCw size={14} /> Changer l’adresse
                </Button>
                <Button size="sm" variant="ghost" onClick={() => toggle(h)}>
                  {h.enabled ? 'Désactiver' : 'Activer'}
                </Button>
                <IconButton size="sm" variant="ghost" label="Supprimer"
                  onClick={() => remove(h)}>
                  <Trash2 className="size-4" aria-hidden="true" />
                </IconButton>
              </div>
            </div>
          ))}
        </div>
    </CarteSection>
  )
}

export default function AutomatisationsSection() {
  // APAR41 — dialogue de confirmation MAISON (jamais window.confirm).
  const { confirm, confirmDelete: confirmerSuppression } = useConfirmDialog()
  const [rules, setRules] = useState([])
  const [runs, setRuns] = useState([])
  const [approvals, setApprovals] = useState([])
  // TP-42 — règles, modèles, IA et webhooks : administrateur ; approuver ou
  // rejeter : palier responsable.
  const { admin, decideur, reglages } = useDroitsReglages()
  const [loading, setLoading] = useState(true)
  // FG3 — modèles prédéfinis.
  const [templates, setTemplates] = useState([])
  const [showTemplates, setShowTemplates] = useState(false)
  // XPLT18 — génération de règle par l'IA (propose→confirme). Le brouillon
  // proposé crée TOUJOURS une règle désactivée : la confirmation se fait en
  // l'activant depuis la liste ci-dessus, comme toute règle manuelle.
  const [showAiDraft, setShowAiDraft] = useState(false)
  const [aiDraft, setAiDraft] = useState({
    nom: '', trigger_type: 'lead_stage_change', trigger_config: '',
    action_type: 'create_activity', action_config: '',
  })
  const [aiDraftBusy, setAiDraftBusy] = useState(false)
  const [aiDraftError, setAiDraftError] = useState(null)
  const [aiDraftResult, setAiDraftResult] = useState(null)
  // Modèle choisi : le formulaire d'ajout repart de lui.
  const [modele, setModele] = useState({ rang: 0, depart: null })
  // La règle en cours de modification, et le volet ouvert (essai ou historique).
  const [enModification, setEnModification] = useState(null)
  const [volet, setVolet] = useState(null)
  // Saisie pas enregistrée : règle en modification, règle à ajouter.
  const [modifSaisie, setModifSaisie] = useState(false)
  const [ajoutSaisi, setAjoutSaisi] = useState(false)
  const quitterSaisie = (saisie) => !saisie || confirm({
    title: 'Abandonner votre saisie ?',
    description: 'La règle en cours n’est pas enregistrée.',
    confirmLabel: 'Abandonner', cancelLabel: 'Continuer la saisie',
  })
  const [personnes, setPersonnes] = useState(() => new Map())
  // Ce qu'une approbation en attente fera, dit avant le bouton.
  const detailDe = (a) => {
    const regle = rules.find((r) => r.id === a.rule)
    return regle ? [libelleAction(regle), detailAction(regle, personnes)].filter(Boolean).join(', ') : ''
  }
  const [echecs, suivre] = useEchecsLecture()
  const recalerAi = useBrouillonGarde(aiDraft, { depuisLeDepart: true })
  const refusAi = useRefusCreation()

  const loadRules = () => suivre('regles', toutesLesPages((params) => automationApi.getRules(params))
    .then((rows) => setRules(rows)))
  const loadRuns = () => suivre('journal', toutesLesPages((params) => automationApi.getRuns(params), { ordering: '-timestamp' })
    .then((rows) => setRuns(rows.slice(0, 30))))
  const loadApprovals = () => suivre('approbations', toutesLesPages((params) => automationApi.getApprovals(params), { status: 'pending' })
    .then((rows) => setApprovals(rows)))

  useEffect(() => {
    Promise.all([loadRules(), loadRuns(), loadApprovals()])
      .finally(() => setLoading(false))
    // FG3 — charge les modèles au montage (best-effort).
    automationApi.getTemplates()
      .then((r) => setTemplates(Array.isArray(r.data) ? r.data : []))
      .catch(() => {})
    crmApi.getAssignableUsers()
      .then((r) => setPersonnes(new Map((r.data ?? []).map((u) => [String(u.id),
        [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username]))))
      .catch(() => {})
  }, [])

  // FG3 — préremplir le formulaire depuis un modèle.
  const applyTemplate = async (tpl) => {
    if (!(await quitterSaisie(ajoutSaisi))) return
    setModele((m) => ({ rang: m.rang + 1, depart: { ...tpl, approval_threshold: '' } }))
    setShowTemplates(false)
  }

  // XPLT18 — propose : envoie le brouillon (description + déclencheur/action
  // choisis dans le catalogue fermé) à l'agent, qui crée une règle TOUJOURS
  // désactivée. Rien ne s'exécute avant que l'admin ne l'active ci-dessus.
  const proposeAiDraft = async () => {
    const nom = aiDraft.nom.trim()
    if (!nom) { setAiDraftError('Décrivez la règle souhaitée.'); return }
    const trigCfg = lire(aiDraft.trigger_config)
    const actCfg = lire(aiDraft.action_config)
    if (trigCfg === null || actCfg === null) {
      setAiDraftError('Le réglage avancé est mal écrit (déclencheur ou action).')
      return
    }
    const [manque] = Object.values(manquesDeLAction(
      aiDraft.action_type, actCfg, ficheVisee(aiDraft.trigger_type, trigCfg)))
    if (manque) { setAiDraftError(manque); return }
    setAiDraftBusy(true); setAiDraftError(null); setAiDraftResult(null)
    try {
      const { data } = await automationApi.proposeDraft({
        nom,
        trigger_type: aiDraft.trigger_type,
        trigger_config: trigCfg,
        action_type: aiDraft.action_type,
        action_config: actCfg,
      })
      setAiDraftResult(data)
      recalerAi(); refusAi.effacer()
      loadRules()
    } catch (e) {
      if (!refusAi.noter(e, ['nom', 'trigger_config', 'action_config'])) {
        setAiDraftError(e?.response?.data?.detail ?? 'Génération impossible.')
      }
    } finally { setAiDraftBusy(false) }
  }

  const resetAiDraft = () => {
    setAiDraft({
      nom: '', trigger_type: 'lead_stage_change', trigger_config: '',
      action_type: 'create_activity', action_config: '',
    })
    setAiDraftError(null); setAiDraftResult(null)
  }

  const ajouter = async (charge) => {
    await automationApi.saveRule(null, { ...charge, ordre: rules.length })
    loadRules()
  }
  const modifier = async (r, charge) => {
    await automationApi.saveRule(r.id, charge)
    setEnModification(null)
    toast.success('Règle modifiée.')
    loadRules()
  }
  const ouvrir = async (r, panneau) => {
    if (!(await quitterSaisie(modifSaisie))) return
    setEnModification(null)
    setVolet((v) => (v?.id === r.id && v.panneau === panneau ? null : { id: r.id, panneau }))
  }

  const toggle = async (r) => {
    try { await automationApi.toggleRule(r.id); loadRules() } catch (e) { toastErreurNonAffichee(e, 'Modification impossible.') }
  }
  const delRule = async (r) => {
    if (!(await confirmerSuppression({ title: `Supprimer la règle « ${r.nom} » ?` }))) return
    try { await automationApi.deleteRule(r.id); loadRules() }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }

  const decide = async (a, ok) => {
    try {
      if (ok) await automationApi.approve(a.id)
      else await automationApi.reject(a.id)
      loadApprovals(); loadRuns()
    } catch (e) { toastErreurNonAffichee(e, 'Décision impossible.') }
  }

  if (loading) return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <Spinner className="size-4 text-primary" /> Chargement…
    </p>
  )

  return (
    <div className="flex flex-col gap-4">
      {/* ── Règles (N72) ── */}
      <CarteSection>
          <SectionTitle label="Automatisations"
            icon={<><path d="M12 2v4"/><path d="m16.2 7.8 2.9-2.9"/><path d="M18 12h4"/><circle cx="12" cy="12" r="4"/></>}/>
          <p className="mb-3.5 text-[11.5px] text-muted-foreground">
            Composez des règles « si ceci → alors cela » sur les événements de
            votre activité (étape d'un lead, devis accepté, statut de chantier,
            facture en retard, stock sous le seuil…). Chaque règle est
            activable/désactivable et chaque exécution est notée dans le journal.
            Sans règle activée, rien ne change.
          </p>
          {!admin && reglages && <PhraseLectureSeule />}

          <EchecLecture erreur={echecs.regles} onRetry={loadRules} />
          {!echecs.regles && (
          <>
          <div className="flex flex-col gap-3">
            {rules.length === 0 && (
              <EmptyState title="Aucune règle"
                description="Ajoutez votre première automatisation ci-dessous." className="py-6" />
            )}
            {rules.map((r) => (
              <div key={r.id} role="group" aria-label={r.nom} className="rounded-lg border border-border p-3">
                {enModification === r.id ? (
                  <FormulaireRegle depart={r} onEnregistrer={(charge) => modifier(r, charge)}
                    onAnnuler={() => setEnModification(null)} onSaisie={setModifSaisie} />
                ) : (
                  <>
                    <div className="flex items-start gap-1.5">
                      <span className={['min-w-0 flex-1 self-center font-medium text-sm', r.enabled ? '' : 'opacity-50'].join(' ')}>
                        {r.nom}
                      </span>
                      {admin && (
                        <BoutonSupprimerLigne label="Supprimer la règle" onClick={() => delRule(r)} />
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Badge tone={r.enabled ? 'success' : 'neutral'}>
                        {r.enabled ? 'Activée' : 'Désactivée'}
                      </Badge>
                      <Badge tone="info">{libelleDeclencheur(r)}</Badge>
                      {conditionEnMots(r) && <Badge tone="info">{conditionEnMots(r)}</Badge>}
                      <span className="text-muted-foreground text-xs">→</span>
                      <Badge tone="primary">{libelleAction(r)}</Badge>
                      {r.requires_approval && (
                        <Badge tone="warning">Approbation requise</Badge>
                      )}
                    </div>
                    {detailAction(r, personnes) && (
                      <p className="mt-1 break-words text-xs text-muted-foreground">{detailAction(r, personnes)}</p>
                    )}
                    {admin && (
                      <div className="mt-2 grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
                        <Button type="button" size="sm" variant="outline" className="min-h-11 sm:min-h-0"
                          onClick={() => toggle(r)}>
                          {r.enabled ? 'Désactiver' : 'Activer'}
                        </Button>
                        <Button type="button" size="sm" variant="outline" className="min-h-11 sm:min-h-0"
                          onClick={async () => {
                            if (!(await quitterSaisie(modifSaisie))) return
                            setVolet(null); setEnModification(r.id)
                          }}>
                          Modifier
                        </Button>
                        <Button type="button" size="sm" variant="outline" className="min-h-11 sm:min-h-0"
                          aria-expanded={volet?.id === r.id && volet.panneau === 'essai'}
                          onClick={() => ouvrir(r, 'essai')}>
                          Essayer
                        </Button>
                        <Button type="button" size="sm" variant="outline" className="min-h-11 sm:min-h-0"
                          aria-expanded={volet?.id === r.id && volet.panneau === 'historique'}
                          onClick={() => ouvrir(r, 'historique')}>
                          Historique
                        </Button>
                      </div>
                    )}
                    {admin && volet?.id === r.id && volet.panneau === 'essai' && (
                      <EssaiRegle regle={r} onEssaye={loadRuns} />
                    )}
                    {admin && volet?.id === r.id && volet.panneau === 'historique' && (
                      <HistoriqueRegle regle={r} onRestaure={loadRules} />
                    )}
                  </>
                )}
              </div>
            ))}
          </div>

          {admin && (
            <>
            {/* ── XPLT18 : Générer une règle (IA) — propose→confirme ── */}
            <div className="mt-2">
              <Button type="button" size="sm" variant="outline"
                onClick={() => setShowAiDraft((v) => !v)}>
                <Sparkles className="size-4" aria-hidden="true" />
                Générer une règle (IA)
              </Button>
              {showAiDraft && (
                <div className="mt-2 rounded-lg border border-border bg-muted/30 p-3">
                  <p className="mb-2 text-xs text-muted-foreground">
                    Décrivez la règle souhaitée et choisissez son déclencheur/action
                    dans le catalogue existant. La règle proposée est TOUJOURS créée
                    <strong> désactivée</strong> : confirmez-la en l'activant dans la
                    liste ci-dessus, après relecture.
                  </p>
                  <ErreursChamps.Provider value={refusAi.refus}>
                  <Input className="w-full" placeholder="Décrivez la règle (ex. « Relancer 2 jours après un devis accepté »)"
                    value={aiDraft.nom}
                    onChange={(e) => setAiDraft((d) => ({ ...d, nom: e.target.value }))} />
                  <ErreurChamp champ="nom" />
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <div className="min-w-[11.25rem] flex-1">
                      <Select value={aiDraft.trigger_type}
                        onValueChange={(v) => setAiDraft((d) => ({
                          ...d, trigger_type: v, trigger_config: '',
                          ...(d.action_type === 'set_field' && { action_type: 'create_activity', action_config: '' }),
                        }))}>
                        <SelectTrigger aria-label="Quand"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {TRIGGERS_PROPOSES.map((t) => (
                            <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="min-w-[11.25rem] flex-1">
                      <Select value={aiDraft.action_type}
                        onValueChange={(v) => setAiDraft((d) => ({ ...d, action_type: v, action_config: '' }))}>
                        <SelectTrigger aria-label="Alors"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {actionsProposees(
                            ficheVisee(aiDraft.trigger_type, lire(aiDraft.trigger_config)), aiDraft.action_type,
                          ).map((a) => (
                            <SelectItem key={a.key} value={a.key}>{a.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <ConfigAutomatisation type={aiDraft.trigger_type} placeholder='Config déclencheur (JSON, optionnel)'
                      texte={aiDraft.trigger_config}
                      onChange={(v) => setAiDraft((d) => ({ ...d, trigger_config: v }))} />
                    <ConfigAutomatisation type={aiDraft.action_type} placeholder='Config action (JSON, optionnel)'
                      fiche={ficheVisee(aiDraft.trigger_type, lire(aiDraft.trigger_config))}
                      texte={aiDraft.action_config}
                      onChange={(v) => setAiDraft((d) => ({ ...d, action_config: v }))} />
                  </div>
                  <ErreurChamp champ="trigger_config" />
                  <ErreurChamp champ="action_config" />
                  </ErreursChamps.Provider>
                  {aiDraftError && (
                    <p className="mt-1.5 text-xs text-destructive">{aiDraftError}</p>
                  )}
                  {aiDraftResult && (
                    <p className="mt-1.5 text-xs text-success">
                      Brouillon « {aiDraftResult.nom} » créé, désactivé. Activez-le
                      dans la liste ci-dessus pour le confirmer.
                    </p>
                  )}
                  <div className="mt-1.5 flex items-center gap-2">
                    <Button type="button" onClick={proposeAiDraft} disabled={aiDraftBusy}>
                      {aiDraftBusy ? 'Génération…' : 'Proposer le brouillon'}
                    </Button>
                    <Button type="button" variant="outline" onClick={resetAiDraft} disabled={aiDraftBusy}>
                      Réinitialiser
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* ── FG3 : Créer depuis un modèle ── */}
            {templates.length > 0 && (
              <div className="mt-2">
                <Button type="button" size="sm" variant="outline"
                  onClick={() => setShowTemplates((v) => !v)}>
                  <Wand2 className="size-4" aria-hidden="true" />
                  Créer depuis un modèle
                </Button>
                {showTemplates && (
                  <div className="mt-2 rounded-lg border border-border bg-muted/30 p-2">
                    <p className="mb-1.5 text-xs text-muted-foreground">
                      Sélectionnez un modèle pour préremplir le formulaire :
                    </p>
                    <div className="flex flex-col gap-1.5">
                      {templates.map((tpl) => (
                        <button key={tpl.id} type="button"
                          className="group flex flex-col items-start rounded-md border border-border bg-background px-3 py-2 text-left hover:border-primary hover:bg-primary/5 transition-colors"
                          onClick={() => applyTemplate(tpl)}>
                          <span className="text-sm font-medium group-hover:text-primary">{tpl.nom}</span>
                          <span className="text-xs text-muted-foreground">{tpl.description}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            </>
          )}

          {admin && (
            <Pli className="mt-2" titre="Ajouter une règle" ancrage={{}} valeurs="Quand ceci arrive, faire cela"
              ouvre={rules.length === 0 || modele.rang > 0} signal={modele.rang} aEnregistrer={ajoutSaisi}>
              <FormulaireRegle key={modele.rang} depart={modele.depart} onEnregistrer={ajouter}
                onSaisie={setAjoutSaisi} />
            </Pli>
          )}
          </>
          )}
      </CarteSection>

      {/* ── Approbations en attente (N73) ── */}
      <CarteSection>
          <SectionTitle label="Approbations en attente"
            icon={<><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></>}/>
          {echecs.approbations ? (
            <EchecLecture erreur={echecs.approbations} onRetry={loadApprovals} />
          ) : approvals.length === 0 ? (
            <EmptyState title="Aucune approbation en attente"
              description="Les actions exigeant une validation apparaîtront ici." className="py-6" />
          ) : (
            <div className="flex flex-col gap-2">
              {approvals.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border p-2.5">
                  <span className="min-w-[10rem] flex-[1_1_10rem] text-sm">
                    {enMots(a.description || a.rule_nom || `Règle n° ${a.rule}`)}
                    {detailDe(a) && <span className="block text-xs text-muted-foreground">{detailDe(a)}</span>}
                  </span>
                  {a.target_model && (
                    <Badge tone="info">{NOMS_FICHES[a.target_model] ?? 'Fiche'} n° {a.target_id}</Badge>
                  )}
                  {decideur && (
                    <div className="ml-auto flex items-center gap-1">
                      <Button type="button" size="sm" variant="success"
                        onClick={() => decide(a, true)}>Approuver</Button>
                      <Button type="button" size="sm" variant="secondary"
                        onClick={() => decide(a, false)}>Rejeter</Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
      </CarteSection>

      {/* ── Journal d'exécutions (N72) ── */}
      <CarteSection>
          <div className="flex items-center justify-between">
            <SectionTitle label="Journal d'exécutions"
              icon={<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/></>}/>
            <IconButton size="sm" variant="ghost" label="Rafraîchir"
              onClick={loadRuns}>
              <RefreshCw className="size-4" aria-hidden="true" />
            </IconButton>
          </div>
          {echecs.journal ? (
            <EchecLecture erreur={echecs.journal} onRetry={loadRuns} />
          ) : runs.length === 0 ? (
            <EmptyState title="Aucune exécution"
              description="Les déclenchements de vos règles seront tracés ici." className="py-6" />
          ) : (
            <div className="flex flex-col gap-1.5">
              {runs.map((run) => (
                <div key={run.id} className="flex flex-wrap items-center gap-1.5 text-xs">
                  <Badge tone={RUN_TONE[run.status] ?? 'neutral'}>{run.status_display}</Badge>
                  <span className="font-medium">{run.rule_nom ?? 'Règle supprimée'}</span>
                  <span className="text-muted-foreground">{enMots(run.message)}</span>
                  <span className="ml-auto text-muted-foreground">
                    {run.timestamp ? formatDateTime(run.timestamp) : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
      </CarteSection>

      {/* WIR61 / XPLT4 — Webhooks entrants tokenisés (par règle webhook_inbound). */}
      {admin && !echecs.regles && <IncomingWebhookPanel rules={rules} />}
    </div>
  )
}
