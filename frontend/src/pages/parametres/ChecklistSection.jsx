// N74 — Onglet « Checklists » de la page Paramètres : modèles NOMMÉS de
// checklist chantier/onboarding, auto-sélectionnés par type d'installation.
//
// Chaque modèle regroupe des étapes ordonnées. À la création d'un chantier, le
// modèle dont le type correspond est sélectionné automatiquement ; sinon c'est
// le modèle « Défaut » (protégé) qui porte EXACTEMENT les étapes d'aujourd'hui
// — le comportement reste donc identique tant qu'aucun modèle typé n'est créé.
//
// Section autonome : charge ses propres données (comme le reste des Paramètres,
// elle s'enregistre seule, sans le bouton « Enregistrer » global). Tout le
// texte est en français ; les identifiants techniques (clés) restent en anglais.
import { useEffect, useState } from 'react'
import { Plus, Trash2, ChevronUp, Lock, ChevronDown, AlertCircle } from 'lucide-react'
import { toast, useConfirmDialog } from '../../ui/confirm'
import installationsApi from '../../api/installationsApi'
import toutesLesPages from './toutesLesPages'
import api from '../../api/axios'
import { apiErrorMessage } from '../../lib/apiError'
import {
  Card, CardContent, Input, Button, IconButton, Badge, Spinner, EmptyState,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { SectionTitle } from './peComponents'
import { EtatChargementSection, BoutonActifInactif } from './EtatsSection'
import ChampLigne, { RefusSousChamp } from './ChampLigne'
import useRefusCreation from './useRefusCreation'
import useDirtyGuard from '../../ui/useDirtyGuard'

// Types d'installation qui peuvent auto-sélectionner un modèle (miroir des
// choix serveur Installation.TypeInstallation). « __none__ » = repli « Défaut ».
// source-choix: installations.Installation.type_installation +__none__
const TYPE_CHOICES = [
  ['__none__', 'Aucun (modèle « Défaut »)'],
  ['residentiel', 'Résidentiel'],
  ['industriel', 'Industriel / Commercial'],
  ['agricole', 'Agricole (pompage)'],
]
const TYPE_LABELS = Object.fromEntries(TYPE_CHOICES)

// Clé technique stable dérivée d'un libellé (anglais/ASCII, sans accents).
const slugify = (s) => s.trim().toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40)

export default function ChecklistSection() {
  const { confirmDelete } = useConfirmDialog()
  const [templates, setTemplates] = useState([])
  const [loading, setLoading] = useState(true)
  // ERR62 — un échec de chargement affiche une erreur + Réessayer (pas un état
  // « vide » trompeur faisant croire qu'aucun modèle n'existe).
  const [loadError, setLoadError] = useState(false)
  const [newTemplate, setNewTemplate] = useState('')
  const [newType, setNewType] = useState('__none__')
  const [newEtape, setNewEtape] = useState({}) // { [templateId]: libellé }
  // VX244 — un modèle de checklist chantier est repris par TOUT futur chantier
  // du type correspondant : suppression à confirmation tapée (severity="high"),
  // au lieu d'un `window.confirm` générique.
  const [pendingDeleteTemplate, setPendingDeleteTemplate] = useState(null)
  const [deletingTemplate, setDeletingTemplate] = useState(false)

  const load = () => toutesLesPages((params) => api.get('/installations/checklist-templates/', { params }))
    .then(rows => { setTemplates(rows); setLoadError(false) })
    .catch(() => setLoadError(true))
    .finally(() => setLoading(false))
  useEffect(() => { load() }, [])
  const relireModeles = () => toutesLesPages((params) => api.get('/installations/checklist-templates/', { params }))
  const creation = useRefusCreation()
  const [refusEtape, setRefusEtape] = useState(null) // modèle dont l'ajout est refusé
  const ajoutEtape = useRefusCreation()
  useDirtyGuard(Boolean(newTemplate.trim() || Object.values(newEtape).some(v => v?.trim())))

  // ── Modèles ──
  const addTemplate = async () => {
    const nom = newTemplate.trim()
    if (!nom) return
    try {
      await installationsApi.saveChecklistTemplate(null, {
        nom,
        type_installation: newType === '__none__' ? null : newType,
        ordre: templates.length,
      })
      setNewTemplate(''); setNewType('__none__'); creation.effacer(); load()
    } catch (e) {
      if (!creation.noter(e, ['nom'])) toast.error(apiErrorMessage(e, 'Ajout impossible.'))
    }
  }
  const setTemplateType = async (t, type) => {
    try {
      await installationsApi.saveChecklistTemplate(t.id, {
        type_installation: type === '__none__' ? null : type })
      load()
    } catch (e) { toast.error(apiErrorMessage(e, 'Type impossible à changer.')) }
  }
  const toggleTemplateActif = async (t) => {
    try { await installationsApi.saveChecklistTemplate(t.id, { actif: !t.actif }); load() }
    catch (e) { toast.error(apiErrorMessage(e, 'Modification impossible.')) }
  }
  const moveTemplate = async (idx, dir) => {
    const j = idx + dir
    if (j < 0 || j >= templates.length) return
    const a = templates[idx]; const b = templates[j]
    try {
      await Promise.all([
        installationsApi.saveChecklistTemplate(a.id, { ordre: b.ordre }),
        installationsApi.saveChecklistTemplate(b.id, { ordre: a.ordre }),
      ])
      load()
    } catch (e) { toast.error(apiErrorMessage(e, 'Modification impossible.')) }
  }
  const delTemplate = (t) => setPendingDeleteTemplate(t)

  const confirmDeleteTemplate = async () => {
    if (!pendingDeleteTemplate) return
    setDeletingTemplate(true)
    try {
      await installationsApi.deleteChecklistTemplate(pendingDeleteTemplate.id)
      setPendingDeleteTemplate(null)
      load()
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Suppression impossible (modèle protégé ?).'))
    } finally {
      setDeletingTemplate(false)
    }
  }

  // ── Étapes d'un modèle ──
  const addEtape = async (t) => {
    const libelle = (newEtape[t.id] ?? '').trim()
    if (!libelle) return
    try {
      await installationsApi.saveChecklistEtape(null, {
        template: t.id, cle: slugify(libelle) || `etape_${Date.now()}`,
        libelle, ordre: (t.etapes ?? []).length,
      })
      setNewEtape(p => ({ ...p, [t.id]: '' })); ajoutEtape.effacer(); load()
    } catch (e) {
      setRefusEtape(t.id)
      if (!ajoutEtape.noter(e, ['libelle'])) toast.error(apiErrorMessage(e, 'Ajout impossible.'))
    }
  }
  const toggleEtapeActif = async (et) => {
    try { await installationsApi.saveChecklistEtape(et.id, { actif: !et.actif }); load() }
    catch (e) { toast.error(apiErrorMessage(e, 'Modification impossible.')) }
  }
  const toggleCaptureSerie = async (et) => {
    try { await installationsApi.saveChecklistEtape(et.id, { capture_serie: !et.capture_serie }); load() }
    catch (e) { toast.error(apiErrorMessage(e, 'Modification impossible.')) }
  }
  const moveEtape = async (t, idx, dir) => {
    const etapes = t.etapes ?? []
    const j = idx + dir
    if (j < 0 || j >= etapes.length) return
    const a = etapes[idx]; const b = etapes[j]
    try {
      await Promise.all([
        installationsApi.saveChecklistEtape(a.id, { ordre: b.ordre }),
        installationsApi.saveChecklistEtape(b.id, { ordre: a.ordre }),
      ])
      load()
    } catch (e) { toast.error(apiErrorMessage(e, 'Modification impossible.')) }
  }
  const delEtape = async (et) => {
    if (!(await confirmDelete({ title: `Supprimer l'étape « ${et.libelle} » ?`, description: 'Cette action est définitive.' }))) return
    try { await installationsApi.deleteChecklistEtape(et.id); load() }
    catch (e) { toast.error(apiErrorMessage(e, 'Suppression impossible (étape protégée ?).')) }
  }

  if (loading || loadError) {
    return <EtatChargementSection loading={loading} loadError={loadError} message="Modèles de checklist indisponibles (serveur ?)." onRetry={load} />
  }

  return (
    <Card>
      <CardContent className="pt-4 sm:pt-5">
        <SectionTitle label="Chantiers — Modèles de checklist"
          icon={<><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></>}/>
        <p className="mb-3.5 text-[11.5px] text-muted-foreground">
          Un nouveau chantier reçoit la checklist de son type d'installation.
          Sans modèle pour ce type, il reçoit le modèle « Défaut ». Une étape
          désactivée ne vient plus sur les nouveaux chantiers ; les chantiers
          en cours ne changent pas.
        </p>

        {/* ── Liste des modèles + leurs étapes ── */}
        <div className="flex flex-col gap-3">
          {templates.length === 0 && (
            <EmptyState title="Aucun modèle"
              description="Ajoutez votre premier modèle de checklist ci-dessous." className="py-6" />
          )}
          {templates.map((t, ti) => (
            <div key={t.id} role="group" aria-label={t.nom} className="rounded-lg border border-border p-3">
              {/* En-tête du modèle */}
              <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
                <ChampLigne ligne={t} champ="nom" nom="Nom du modèle"
                  classeBoite="basis-full sm:min-w-[8.75rem] sm:flex-[1_1_8.75rem]"
                  className={['font-medium', t.actif ? '' : 'opacity-50'].join(' ')}
                  relire={() => relireModeles().then(rows => rows.find(x => x.id === t.id))}
                  ecrire={(c) => installationsApi.saveChecklistTemplate(t.id, c).then(load)} />
                {t.protege ? (
                  <Badge tone="info">Défaut</Badge>
                ) : (
                  <div className="w-[180px]">
                    <Select value={t.type_installation || '__none__'}
                      onValueChange={v => setTemplateType(t, v)}>
                      <SelectTrigger aria-label="Type d'installation du modèle"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {TYPE_CHOICES.map(([v, lbl]) => (
                          <SelectItem key={v} value={v}>{lbl}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {t.protege && (
                  <Badge tone="neutral" title="Modèle de repli (type vide)">
                    {TYPE_LABELS[t.type_installation || '__none__']}
                  </Badge>
                )}
                <div className="ml-auto flex items-center gap-1">
                  <IconButton size="sm" variant="ghost" label="Monter"
                    disabled={ti === 0} onClick={() => moveTemplate(ti, -1)}>
                    <ChevronUp className="size-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton size="sm" variant="ghost" label="Descendre"
                    disabled={ti === templates.length - 1} onClick={() => moveTemplate(ti, 1)}>
                    <ChevronDown className="size-4" aria-hidden="true" />
                  </IconButton>
                  <Button type="button" size="sm"
                    variant={t.actif ? 'success' : 'secondary'}
                    title={t.actif ? 'Désactiver' : 'Activer'}
                    onClick={() => toggleTemplateActif(t)}>
                    {t.actif ? 'Actif' : 'Inactif'}
                  </Button>
                  {!t.protege && (
                    <IconButton size="sm" variant="outline" label="Supprimer le modèle"
                      className="text-destructive hover:text-destructive"
                      onClick={() => delTemplate(t)}>
                      <Trash2 className="size-4" aria-hidden="true" />
                    </IconButton>
                  )}
                </div>
              </div>

              {/* Étapes du modèle */}
              {(t.etapes ?? []).map((et, ei) => (
                <div key={et.id} role="group" aria-label={et.libelle} className="mb-1.5 flex flex-wrap items-center gap-1.5 max-sm:border-t max-sm:border-border max-sm:pt-1.5">
                  <ChampLigne ligne={et} champ="libelle" nom="Libellé de l'étape"
                    classeBoite="basis-full sm:min-w-[7.5rem] sm:flex-[1_1_7.5rem]"
                    className={et.actif ? '' : 'opacity-50'}
                    relire={() => relireModeles().then(rows => rows.flatMap(x => x.etapes ?? []).find(x => x.id === et.id))}
                    ecrire={(c) => installationsApi.saveChecklistEtape(et.id, c).then(load)} />
                  <Button type="button" size="sm"
                    variant={et.capture_serie ? 'default' : 'outline'}
                    aria-pressed={Boolean(et.capture_serie)}
                    title="Demander le n° de série à cette étape"
                    onClick={() => toggleCaptureSerie(et)}>
                    N° série
                  </Button>
                  <IconButton size="sm" variant="ghost" label="Monter l'étape"
                    disabled={ei === 0} onClick={() => moveEtape(t, ei, -1)}>
                    <ChevronUp className="size-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton size="sm" variant="ghost" label="Descendre l'étape"
                    disabled={ei === (t.etapes ?? []).length - 1} onClick={() => moveEtape(t, ei, 1)}>
                    <ChevronDown className="size-4" aria-hidden="true" />
                  </IconButton>
                  <BoutonActifInactif actif={et.actif}
                    onClick={() => toggleEtapeActif(et)} />
                  {et.protege ? (
                    <><Badge tone="info" className="max-sm:hidden">système</Badge>
                      <Lock className="size-4 text-muted-foreground sm:hidden" aria-label="Étape système, ne se supprime pas" role="img" /></>
                  ) : (
                    <IconButton size="sm" variant="outline" label="Supprimer l'étape"
                      className="text-destructive hover:text-destructive"
                      onClick={() => delEtape(et)}>
                      <Trash2 className="size-4" aria-hidden="true" />
                    </IconButton>
                  )}
                </div>
              ))}
              <div className="mt-1.5 flex gap-1.5">
                <Input className="flex-1" placeholder="Nouvelle étape"
                  value={newEtape[t.id] ?? ''}
                  onChange={e => { ajoutEtape.effacer(); setNewEtape(p => ({ ...p, [t.id]: e.target.value })) }}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addEtape(t) } }} />
                <Button type="button" size="sm" onClick={() => addEtape(t)}>
                  <Plus className="size-4" aria-hidden="true" /> Étape
                </Button>
              </div>
              {refusEtape === t.id && <RefusSousChamp champ="libelle" phrase={ajoutEtape.refus.libelle} />}
            </div>
          ))}
        </div>

        {/* ── Ajout d'un modèle ── */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Input className="min-w-[10rem] flex-[1_1_10rem]" placeholder="Nouveau modèle de checklist"
            value={newTemplate} onChange={e => { creation.effacer(); setNewTemplate(e.target.value) }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTemplate() } }} />
          <div className="w-[200px]">
            <Select value={newType} onValueChange={setNewType}>
              <SelectTrigger aria-label="Type d'installation du nouveau modèle"><SelectValue /></SelectTrigger>
              <SelectContent>
                {TYPE_CHOICES.map(([v, lbl]) => (
                  <SelectItem key={v} value={v}>{lbl}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="button" onClick={addTemplate}>
            <Plus className="size-4" aria-hidden="true" /> Ajouter
          </Button>
        </div>
        <RefusSousChamp champ="nom" phrase={creation.refus.nom} />

        <ConfirmDialog
          open={!!pendingDeleteTemplate}
          onOpenChange={(o) => { if (!o) setPendingDeleteTemplate(null) }}
          severity="high"
          title="Supprimer ce modèle de checklist"
          description={
            `« ${pendingDeleteTemplate?.nom ?? ''} » et toutes ses étapes seront `
            + 'supprimés définitivement. Les chantiers déjà créés avec ce modèle ne '
            + 'sont pas affectés ; les futurs chantiers du type correspondant '
            + 'retomberont sur le modèle « Défaut ».'
          }
          confirmText={pendingDeleteTemplate?.nom}
          confirmLabel="Supprimer définitivement"
          loading={deletingTemplate}
          onConfirm={confirmDeleteTemplate}
        />
      </CardContent>
    </Card>
  )
}
