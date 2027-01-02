import { ancre } from './ancres'
import { useIsAdmin } from '../../hooks/useHasPermission'
import { useEffect, useState } from 'react'
import { Plus, Trash2, Send, CheckCircle2, XCircle } from 'lucide-react'
import notificationsApi from '../../api/notificationsApi'
import {
  Badge, Button, Card, CardContent, IconButton, Input, Label, Spinner, Switch, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem, toast,
} from '../../ui'
import { estFerieFixeMa } from '../../lib/feriesMaroc'
import toutesLesPages from './toutesLesPages'
import Chiffres from '../../features/notifications/admin/Chiffres'
import CiblesAnnonce from '../../features/notifications/admin/CiblesAnnonce'
import { AUCUNE_CIBLE, cibleEnvoyee, cibleIncomplete } from '../../features/notifications/admin/cibles'
import SuiviEnvois from '../../features/notifications/admin/SuiviEnvois'
import DefautsRole from '../../features/notifications/admin/DefautsRole'
import { formatDate } from '../../lib/format'
import { toastErreurNonAffichee } from '../../lib/toast'
import { useConfirmDialog } from '../../ui/confirm'
import useBrouillonGarde, { useBrouillon } from './useBrouillonGarde'
import { useEcritureSure } from './ecrituresConcurrentes'
import { ErreursChamps } from './valeursAvant'
import { ErreurChamp } from './peComponents'
import { useResultatEnregistrement } from './enregistrement'
import { EtatEnregistrement, PhraseLectureSeule } from './SectionEnregistrement'

/* ============================================================================
   WIR154 — Administration Notifications (Paramètres > Notifications). Quatre
   backends complets sans UI, désormais gérables :
     - FG4  NotificationRoutingRule : routage par événement/rôle ;
     - FG5  WorkingHoursConfig + Holiday : calendrier ouvré + jours fériés ;
     - XKB5 Annonce : annonces internes (créer/publier/cibler) ;
     - XMKT25 WhatsAppTemplate : registre + cycle d'approbation.
   Tout est admin-gated côté backend ; company posée serveur.
   ========================================================================== */

const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']

/* ERR-QAH-PARAMETRES-NOTIFICATIONS-WORKING-DAYS — l'API rend `working_days`
   en ENTIER masque de bits (bit 0 = Lundi … bit 6 = Dimanche, ex. 31 = lun→ven,
   cf. WorkingHoursConfig / calendar_utils.py) ; l'écran manipule une LISTE
   d'indices. On convertit à la frontière (chargement ↔ enregistrement) ;
   une liste reçue telle quelle reste tolérée. */
function masqueVersJours(v) {
  if (Array.isArray(v)) return [...v].sort((a, b) => a - b)
  const m = Number(v) || 0
  return JOURS.map((_, i) => i).filter((i) => (m & (1 << i)) !== 0)
}
function joursVersMasque(jours) {
  return (jours || []).reduce((m, i) => m | (1 << i), 0)
}
// « 8.00 » en base se lit « 8 ».
const versEcran = (data) => ({ ...data, hours_per_day: data?.hours_per_day && Number(data.hours_per_day), working_days: masqueVersJours(data?.working_days) })

const ROLES = [
  { value: 'admin', label: 'Direction (accès complet)' },
  { value: 'responsable', label: 'Responsables' },
  { value: 'normal', label: 'Toutes les autres personnes' },
]
// M-18 — le routage vise un NIVEAU d'accès, pas un rôle de la société.
const nomDuNiveau = (r) => ROLES.find((x) => x.value === r.target_role)?.label
  || r.target_role_label || `#${r.target_user}`

function RoutingRulesPanel() {
  const estAdmin = useIsAdmin()
  const { confirmDelete } = useConfirmDialog()
  const [rules, setRules] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ event_type: '', target_role: 'responsable' })
  const recaler = useBrouillonGarde(form, { depuisLeDepart: true })
  const { erreurs, echouer } = useResultatEnregistrement(form)
  // APAR21 — seuls les événements ROUTABLES (liste unique du serveur, clé
  // `routable` des préférences) sont proposés : plus de clé tapée à la main.
  const [routables, setRoutables] = useState([])
  useEffect(() => {
    notificationsApi.getPreferences()
      .then((r) => setRoutables((Array.isArray(r.data) ? r.data : []).filter((p) => p.routable)))
      .catch(() => setRoutables([]))
  }, [])

  const load = () => {
    setLoading(true)
    toutesLesPages((params) => notificationsApi.getRoutingRules(params))
      .then((rows) => setRules(rows))
      .catch((err) => toastErreurNonAffichee(err, 'Chargement des règles impossible.'))
      .finally(() => setLoading(false))
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount: reuses the shared `load` refresh helper (D-ENF22)
  useEffect(() => { load() }, [])

  const creer = async () => {
    if (!form.event_type.trim()) { toast.error('Choisissez une notification.'); return }
    try {
      await notificationsApi.saveRoutingRule(null, {
        event_type: form.event_type.trim(), target_role: form.target_role, enabled: true,
      })
      toast.success('Règle ajoutée.')
      setForm({ event_type: '', target_role: 'responsable' })
      recaler()
      load()
    } catch (e) { echouer(e); toastErreurNonAffichee(e, 'La règle n’a pas été ajoutée.') }
  }
  const supprimer = async (r) => {
    // AERR147 — la boîte nomme l'événement et le rôle avant toute suppression.
    if (!await confirmDelete({ title: `Supprimer la règle « ${r.event_label || r.event_type} → ${nomDuNiveau(r)} » ?` })) return
    try { await notificationsApi.deleteRoutingRule(r.id); load() }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }

  return (
    <Card role="group" aria-label="Qui reçoit quoi" className="mb-4"><CardContent className="pt-4 sm:pt-5">
      <h3 {...ancre('Qui reçoit quoi')} className="mb-3 text-lg font-semibold">Qui reçoit quoi</h3>
      <p className="mb-3 text-sm text-muted-foreground">
        Le groupe prévenu quand une notification n’a pas de destinataire désigné.
      </p>
      <ErreursChamps.Provider value={erreurs}>
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <div className="max-sm:w-full">
          <Label>Notification</Label>
          <Select value={form.event_type}
                  onValueChange={(v) => setForm((f) => ({ ...f, event_type: v }))}>
            <SelectTrigger className="w-64 max-sm:w-full" aria-label="Notification"><SelectValue placeholder="Choisir une notification" /></SelectTrigger>
            <SelectContent>
              {routables.map((p) => (
                <SelectItem key={p.event_type} value={p.event_type}>{p.event_label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ErreurChamp champ="event_type" />
        </div>
        <div className="max-sm:w-full">
          <Label>Destinataires</Label>
          <Select value={form.target_role}
                  onValueChange={(v) => setForm((f) => ({ ...f, target_role: v }))}>
            <SelectTrigger className="w-64 max-sm:w-full" aria-label="Destinataires de la règle"><SelectValue /></SelectTrigger>
            <SelectContent>
              {ROLES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <ErreurChamp champ="target_role" />
        </div>
        {estAdmin && <Button type="button" onClick={creer}><Plus className="size-4" /> Ajouter</Button>}
      </div>
      </ErreursChamps.Provider>
      {loading ? <Spinner /> : rules.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune règle définie.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {rules.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
              <span className="flex min-w-0 flex-wrap items-center gap-2">
                <Badge tone="info">{r.event_label || r.event_type}</Badge>
                <span className="text-muted-foreground">→ {nomDuNiveau(r)}</span>
                {!r.enabled && <Badge tone="neutral">désactivée</Badge>}
              </span>
              <IconButton size="md" variant="ghost" label={`Supprimer : ${r.event_label || r.event_type}, ${nomDuNiveau(r)}`}
                          className="text-destructive hover:text-destructive"
                          onClick={() => supprimer(r)}>
                <Trash2 className="size-4" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </CardContent></Card>
  )
}

function CalendrierPanel() {
  const estAdmin = useIsAdmin()
  const { confirmDelete } = useConfirmDialog()
  const [wh, setWh] = useState(null)
  const [holidays, setHolidays] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [holForm, setHolForm] = useState({ date: '', nom: '', recurrent_annuel: false })
  const { recaler, modifie, lu } = useBrouillon(wh)
  const { resultat, erreurs, reussir, echouer } = useResultatEnregistrement(wh)
  const verifier = useEcritureSure()
  const recalerFerie = useBrouillonGarde(holForm, { depuisLeDepart: true })
  const { erreurs: erreursFerie, echouer: echouerFerie } = useResultatEnregistrement(holForm)

  const load = () => {
    setLoading(true)
    Promise.all([notificationsApi.getWorkingHours(), toutesLesPages((params) => notificationsApi.getHolidays(params))])
      .then(([w, jours]) => {
        setWh(versEcran(w.data))
        setHolidays(jours)
        recaler()
      })
      .catch((err) => toastErreurNonAffichee(err, 'Chargement du calendrier impossible.'))
      .finally(() => setLoading(false))
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount: reuses the shared `load` refresh helper (D-ENF22)
  useEffect(() => { load() }, [])
  // Après un férié ajouté ou retiré, on ne relit que la liste : relire le
  // calendrier effacerait les jours pas encore enregistrés.
  const rechargerFeries = () => toutesLesPages((params) => notificationsApi.getHolidays(params))
    .then(setHolidays)
    .catch((err) => toastErreurNonAffichee(err, 'Chargement du calendrier impossible.'))

  const toggleJour = (idx) => setWh((w) => {
    const days = new Set(w.working_days || [])
    if (days.has(idx)) days.delete(idx); else days.add(idx)
    return { ...w, working_days: [...days].sort((a, b) => a - b) }
  })
  const saveWh = async () => {
    setSaving(true)
    try {
      const corps = await verifier({
        lire: () => notificationsApi.getWorkingHours().then((r) => versEcran(r.data)),
        lu, saisi: wh, champs: ['working_days', 'hours_per_day'],
        noms: { working_days: 'Jours travaillés', hours_per_day: 'Heures par jour' },
      })
      if (!corps) return
      if (corps.working_days) corps.working_days = joursVersMasque(corps.working_days)
      const r = await notificationsApi.saveWorkingHours(corps)
      setWh(versEcran(r.data))
      recaler()
      reussir()
    } catch (e) { echouer(e) }
    finally { setSaving(false) }
  }
  const ajouterFerie = async () => {
    if (!holForm.date) { toast.error('Date requise.'); return }
    try {
      await notificationsApi.createHoliday(holForm)
      toast.success('Jour férié ajouté.')
      setHolForm({ date: '', nom: '', recurrent_annuel: false })
      recalerFerie()
      rechargerFeries()
    } catch (e) { echouerFerie(e); toastErreurNonAffichee(e, 'Ajout impossible.') }
  }
  const supprimerFerie = async (h) => {
    if (!await confirmDelete({ title: `Supprimer le jour férié « ${formatDate(h.date)}${h.nom ? `, ${h.nom}` : ''} » ?` })) return
    try { await notificationsApi.deleteHoliday(h.id); rechargerFeries() }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }

  if (loading || !wh) return <Card className="mb-4"><CardContent className="pt-4 sm:pt-5"><Spinner /></CardContent></Card>

  return (
    <Card role="group" aria-label="Calendrier ouvré &amp; jours fériés" className="mb-4"><CardContent className="pt-4 sm:pt-5">
      <h3 className="mb-3 text-lg font-semibold">Calendrier ouvré &amp; jours fériés</h3>
      <ErreursChamps.Provider value={erreurs}>
      <div className="mb-3 flex flex-wrap gap-2">
        {JOURS.map((j, idx) => (
          <label key={j} className="flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-sm">
            <input type="checkbox" checked={(wh.working_days || []).includes(idx)}
                   onChange={() => toggleJour(idx)} aria-label={j} />
            {j.slice(0, 3)}
          </label>
        ))}
        <ErreurChamp champ="working_days" />
      </div>
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <div className="max-sm:w-full">
          <Label>Heures par jour</Label>
          <Input type="number" step="any" aria-label="Heures par jour" value={wh.hours_per_day ?? ''}
                 onChange={(e) => setWh((w) => ({ ...w, hours_per_day: e.target.value }))} />
          <ErreurChamp champ="hours_per_day" />
        </div>
        {estAdmin && (modifie || saving) && <Button type="button" onClick={saveWh} disabled={saving}>Enregistrer le calendrier</Button>}
        <EtatEnregistrement resultat={resultat} />
      </div>
      </ErreursChamps.Provider>

      <h4 className="mb-1 mt-3 text-sm font-semibold">Jours fériés</h4>
      <ErreursChamps.Provider value={erreursFerie}>
      <div className="mb-2 flex flex-wrap items-end gap-2">
        <div className="max-sm:w-full">
          <Label>Date</Label>
          <Input type="date" value={holForm.date} aria-label="Date du jour férié"
                 onChange={(e) => setHolForm((f) => ({ ...f, date: e.target.value }))} />
          <ErreurChamp champ="date" />
        </div>
        <div className="max-sm:w-full">
          <Label>Nom</Label>
          <Input value={holForm.nom} placeholder="Fête du Travail" aria-label="Nom du jour férié"
                 onChange={(e) => setHolForm((f) => ({ ...f, nom: e.target.value }))} />
          <ErreurChamp champ="nom" />
        </div>
        <label className="flex items-center gap-1.5 text-sm">
          <Switch checked={holForm.recurrent_annuel} aria-label="Récurrent chaque année"
                  onCheckedChange={(v) => setHolForm((f) => ({ ...f, recurrent_annuel: !!v }))} />
          Chaque année
        </label>
        {estAdmin && <Button type="button" onClick={ajouterFerie}><Plus className="size-4" /> Ajouter</Button>}
      </div>
      </ErreursChamps.Provider>
      {/* CAD42 — « Chaque année » figerait une fête lunaire sur la même date
          grégorienne, pour toujours. On avertit à la SAISIE plutôt que de
          refuser : la case reste utilisable, l'utilisateur décide. */}
      {holForm.recurrent_annuel && holForm.date
        && !estFerieFixeMa(holForm.date) && (
        <p role="status" data-testid="cad42-avertissement-recurrent"
           className="mb-2 rounded-md border border-amber-300 bg-amber-50 p-2.5
                      text-[12.5px] text-amber-900 dark:border-amber-700/60
                      dark:bg-amber-950/40 dark:text-amber-100">
          Cette date ne fait pas partie des 9 jours fériés fixes du Maroc :
          c'est probablement une fête religieuse, dont la date change chaque
          année. Laissée « Chaque année », elle bloquerait le même jour du
          calendrier en {Number(String(holForm.date).slice(0, 4)) + 1} et
          au-delà. Décochez « Chaque année » et saisissez la fête chaque année.
        </p>
      )}
      {holidays.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {holidays.map((h) => (
            <li key={h.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
              <span>{formatDate(h.date)}{h.nom && `, ${h.nom}`}{h.recurrent_annuel ? ' (chaque année)' : ''}</span>
              <IconButton size="md" variant="ghost" label={`Supprimer : ${h.nom || formatDate(h.date)}`}
                          className="text-destructive hover:text-destructive"
                          onClick={() => supprimerFerie(h)}>
                <Trash2 className="size-4" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </CardContent></Card>
  )
}

function AnnoncesPanel() {
  const estAdmin = useIsAdmin()
  const { confirmDelete } = useConfirmDialog()
  const [annonces, setAnnonces] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ titre: '', corps: '', lecture_obligatoire: false })
  const [cible, setCible] = useState(AUCUNE_CIBLE)
  const recaler = useBrouillonGarde([form, cible], { depuisLeDepart: true })
  const { erreurs, echouer } = useResultatEnregistrement(form)

  const load = () => {
    setLoading(true)
    toutesLesPages((params) => notificationsApi.getAnnonces(params))
      .then((rows) => setAnnonces(rows))
      .catch((err) => toastErreurNonAffichee(err, 'Chargement des annonces impossible.'))
      .finally(() => setLoading(false))
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount: reuses the shared `load` refresh helper (D-ENF22)
  useEffect(() => { load() }, [])

  const creer = async () => {
    if (!form.titre.trim()) { toast.error('Titre requis.'); return }
    if (cibleIncomplete(cible)) { toast.error('Choisissez au moins un destinataire.'); return }
    try {
      await notificationsApi.createAnnonce({
        titre: form.titre.trim(), corps: form.corps,
        ...cibleEnvoyee(cible), lecture_obligatoire: form.lecture_obligatoire,
      })
      toast.success('Annonce créée, en brouillon.')
      setForm({ titre: '', corps: '', lecture_obligatoire: false })
      setCible(AUCUNE_CIBLE)
      recaler()
      load()
    } catch (e) { echouer(e); toastErreurNonAffichee(e, 'Création impossible.') }
  }
  const publier = async (id) => {
    try { await notificationsApi.publierAnnonce(id); toast.success('Annonce publiée.'); load() }
    catch (e) { toastErreurNonAffichee(e, 'Publication impossible.') }
  }
  const supprimer = async (a) => {
    if (!await confirmDelete({ title: `Supprimer l'annonce « ${a.titre} » ?` })) return
    try { await notificationsApi.deleteAnnonce(a.id); load() }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }

  return (
    <Card role="group" aria-label="Annonces internes" className="mb-4"><CardContent className="pt-4 sm:pt-5">
      <h3 className="mb-3 text-lg font-semibold">Annonces internes</h3>
      <ErreursChamps.Provider value={erreurs}>
      <div className="mb-4 grid justify-items-start gap-3">
        <div className="w-full">
          <Label htmlFor="annonce-titre">Titre</Label>
          <Input id="annonce-titre" value={form.titre}
                 onChange={(e) => setForm((f) => ({ ...f, titre: e.target.value }))} />
          <ErreurChamp champ="titre" />
        </div>
        <div className="w-full">
          <Label htmlFor="annonce-message">Message</Label>
          <Textarea id="annonce-message" autoResize rows={2} value={form.corps}
                 onChange={(e) => setForm((f) => ({ ...f, corps: e.target.value }))} />
          <ErreurChamp champ="corps" />
        </div>
        {estAdmin && <CiblesAnnonce valeur={cible} onChange={setCible} />}
        <label className="flex items-center gap-1.5 min-h-11 text-sm">
          <Switch checked={form.lecture_obligatoire}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, lecture_obligatoire: !!v }))} />
          Lecture obligatoire
        </label>
        {estAdmin && <Button type="button" onClick={creer}><Plus className="size-4" /> Créer</Button>}
      </div>
      </ErreursChamps.Provider>
      {loading ? <Spinner /> : annonces.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune annonce.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {annonces.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
              <span className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="font-medium">{a.titre}</span>
                <span className="text-muted-foreground">{a.cible_noms?.join(', ') || a.cible_type_label}</span>
                <Badge tone={a.publiee ? 'success' : 'neutral'}>{a.publiee ? 'Publiée' : 'Brouillon'}</Badge>
                {a.lecture_obligatoire && <Badge tone="warning">Lecture obligatoire</Badge>}
                {a.corps && <span className="w-full whitespace-pre-line text-muted-foreground">{a.corps}</span>}
              </span>
              <span className="ml-auto flex shrink-0 items-center gap-1.5">
                {!a.publiee && (
                  <Button type="button" variant="outline" size="sm" onClick={() => publier(a.id)}>
                    <Send className="size-3.5" /> Publier
                  </Button>
                )}
                <IconButton size="md" variant="ghost" label={`Supprimer : ${a.titre}`}
                            className="text-destructive hover:text-destructive"
                            onClick={() => supprimer(a)}>
                  <Trash2 className="size-4" />
                </IconButton>
              </span>
            </li>
          ))}
        </ul>
      )}
    </CardContent></Card>
  )
}

function WhatsAppTemplatesPanel() {
  const estAdmin = useIsAdmin()
  const { confirmDelete } = useConfirmDialog()
  const [templates, setTemplates] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ name: '', body_fr: '', language: 'fr' })
  const recaler = useBrouillonGarde(form, { depuisLeDepart: true })
  const { erreurs, echouer } = useResultatEnregistrement(form)

  const load = () => {
    setLoading(true)
    toutesLesPages((params) => notificationsApi.getWhatsAppTemplates(params))
      .then((rows) => setTemplates(rows))
      .catch((err) => toastErreurNonAffichee(err, 'Chargement des modèles impossible.'))
      .finally(() => setLoading(false))
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount: reuses the shared `load` refresh helper (D-ENF22)
  useEffect(() => { load() }, [])

  const creer = async () => {
    if (!form.name.trim()) { toast.error('Nom requis.'); return }
    try {
      await notificationsApi.createWhatsAppTemplate({
        name: form.name.trim(), body_fr: form.body_fr, language: form.language,
      })
      toast.success('Modèle créé, en brouillon.')
      setForm({ name: '', body_fr: '', language: 'fr' })
      recaler()
      load()
    } catch (e) { echouer(e); toastErreurNonAffichee(e, 'Création impossible.') }
  }
  const soumettre = async (id) => {
    try { await notificationsApi.submitWhatsAppTemplate(id); toast.success('Modèle envoyé pour approbation.'); load() }
    catch (e) { toastErreurNonAffichee(e, 'Soumission impossible.') }
  }
  const decider = async (id, statut) => {
    try {
      await notificationsApi.decisionWhatsAppTemplate(
        id, statut, statut === 'rejete' ? 'Rejeté' : '')
      toast.success('Décision enregistrée.')
      load()
    } catch (e) { toastErreurNonAffichee(e, 'Décision impossible.') }
  }
  const supprimer = async (t) => {
    if (!await confirmDelete({ title: `Supprimer le modèle « ${t.name} » ?` })) return
    try { await notificationsApi.deleteWhatsAppTemplate(t.id); load() }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }

  return (
    <Card role="group" aria-label="Modèles de messages WhatsApp" className="mb-4"><CardContent className="pt-4 sm:pt-5">
      <h3 {...ancre('Modèles de messages WhatsApp')} className="mb-3 text-lg font-semibold">Modèles de messages WhatsApp</h3>
      <ErreursChamps.Provider value={erreurs}>
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <div className="max-sm:w-full">
          <Label>Nom</Label>
          <Input aria-label="Nom du modèle" value={form.name}
                 onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          <ErreurChamp champ="name" />
        </div>
        <div className="min-w-[10rem] flex-1">
          <Label>Message en français</Label>
          <Input aria-label="Message en français" value={form.body_fr}
                 onChange={(e) => setForm((f) => ({ ...f, body_fr: e.target.value }))} />
          <ErreurChamp champ="body_fr" />
        </div>
        {estAdmin && <Button type="button" onClick={creer}><Plus className="size-4" /> Créer</Button>}
      </div>
      </ErreursChamps.Provider>
      {loading ? <Spinner /> : templates.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun modèle.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {templates.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
              <span className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="font-medium">{t.name}</span>
                <Badge tone="info">{t.statut_approbation_label || t.statut_approbation}</Badge>
              </span>
              <span className="ml-auto flex shrink-0 items-center gap-1.5">
                {t.statut_approbation === 'brouillon' && (
                  <Button type="button" variant="outline" size="sm" onClick={() => soumettre(t.id)}>
                    <Send className="size-3.5" /> Soumettre
                  </Button>
                )}
                {t.statut_approbation === 'soumis' && (
                  <>
                    <Button type="button" variant="outline" size="sm" onClick={() => decider(t.id, 'approuve')}>
                      <CheckCircle2 className="size-3.5" /> Approuver
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => decider(t.id, 'rejete')}>
                      <XCircle className="size-3.5" /> Rejeter
                    </Button>
                  </>
                )}
                <IconButton size="md" variant="ghost" label={`Supprimer : ${t.name}`}
                            className="text-destructive hover:text-destructive"
                            onClick={() => supprimer(t)}>
                  <Trash2 className="size-4" />
                </IconButton>
              </span>
            </li>
          ))}
        </ul>
      )}
    </CardContent></Card>
  )
}

export default function NotificationsAdminSection() {
  const estAdmin = useIsAdmin() // TP-42 — écritures `IsAdminRole` côté serveur
  return (
    <div>
      {!estAdmin && <PhraseLectureSeule />}
      <Chiffres />
      {estAdmin && <><SuiviEnvois /><DefautsRole /></>}
      <fieldset disabled={!estAdmin} className="contents">
      <RoutingRulesPanel />
      <CalendrierPanel />
      <AnnoncesPanel />
      <WhatsAppTemplatesPanel />
      </fieldset>
    </div>
  )
}
