// F7/F8 — Onglet « Documentation terrain » de la page Paramètres : la SHOT LIST
// des prises de vue guidées d'une intervention. Chaque créneau définit une vue
// attendue, groupée par phase (avant/pendant/après). `Obligatoire` pilote
// l'application F8 : une intervention ne peut passer à « Terminée » tant qu'un
// créneau obligatoire n'a pas au moins une photo.
//
// Section autonome : charge ses propres données et s'enregistre seule (sans le
// bouton « Enregistrer » global). Texte en français ; clés techniques en anglais.
import { useEffect, useState } from 'react'
import { Plus, Trash2, ChevronUp, ChevronDown, AlertCircle } from 'lucide-react'
import installationsApi from '../../api/installationsApi'
import toutesLesPages from './toutesLesPages'
import api from '../../api/axios'
import { apiErrorMessage } from '../../lib/apiError'
import {
  Card, CardContent, Input, Button, IconButton, Badge, Spinner, EmptyState,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { SectionTitle, CarteSection } from './peComponents'
import { EtatChargementSection, ActionsLigneParam } from './EtatsSection'
import { slugifyCle as slugify, permuterOrdre } from './listeOrdonnee'
import ChampLigne, { RefusSousChamp } from './ChampLigne'
import useRefusCreation from './useRefusCreation'
import useDirtyGuard from '../../ui/useDirtyGuard'
import { toast, useConfirmDialog } from '../../ui/confirm'

const PHASES = [
  ['avant', 'Avant'],
  ['pendant', 'Pendant'],
  ['apres', 'Après'],
]
const PHASE_LABELS = Object.fromEntries(PHASES)


export default function ShotListSection() {
  const { confirmDelete } = useConfirmDialog()
  const [slots, setSlots] = useState([])
  const [loading, setLoading] = useState(true)
  // ERR62 — un échec de chargement affiche une erreur + Réessayer (pas un état
  // « vide » trompeur faisant croire qu'aucun créneau n'existe).
  const [loadError, setLoadError] = useState(false)
  const [newLibelle, setNewLibelle] = useState('')
  const [newPhase, setNewPhase] = useState('avant')

  const load = () => toutesLesPages((params) => api.get('/installations/shotlist-slots/', { params }))
    .then((rows) => { setSlots(rows); setLoadError(false) })
    .catch(() => setLoadError(true))
    .finally(() => setLoading(false))
  useEffect(() => { load() }, [])
  const relire = (id) => () => toutesLesPages((params) => api.get('/installations/shotlist-slots/', { params }))
    .then((rows) => rows.find((r) => r.id === id))
  const creation = useRefusCreation()
  useDirtyGuard(Boolean(newLibelle.trim()))

  const add = async () => {
    const libelle = newLibelle.trim()
    if (!libelle) return
    try {
      await installationsApi.saveShotlistSlot(null, {
        cle: slugify(libelle) || `shot_${Date.now()}`,
        libelle, phase: newPhase, ordre: slots.length,
      })
      setNewLibelle(''); setNewPhase('avant'); creation.effacer(); load()
    } catch (e) {
      if (!creation.noter(e, ['libelle'])) toast.error(apiErrorMessage(e, 'Ajout impossible.'))
    }
  }
  const setPhase = async (s, phase) => {
    try { await installationsApi.saveShotlistSlot(s.id, { phase }); load() } catch (e) { toast.error(apiErrorMessage(e, 'Modification impossible.')) }
  }
  const toggleObligatoire = async (s) => {
    try { await installationsApi.saveShotlistSlot(s.id, { obligatoire: !s.obligatoire }); load() }
    catch (e) { toast.error(apiErrorMessage(e, 'Modification impossible.')) }
  }
  const toggleActif = async (s) => {
    try { await installationsApi.saveShotlistSlot(s.id, { actif: !s.actif }); load() } catch (e) { toast.error(apiErrorMessage(e, 'Modification impossible.')) }
  }
  const move = (idx, dir) => permuterOrdre({
    slots, idx, dir, recharger: load,
    sauver: (id, patch) => installationsApi.saveShotlistSlot(id, patch),
    erreur: (e) => toast.error(apiErrorMessage(e, 'Modification impossible.')),
  })
  const del = async (s) => {
    if (!(await confirmDelete({ title: `Supprimer le créneau « ${s.libelle} » ?`, description: 'Cette action est définitive.' }))) return
    try { await installationsApi.deleteShotlistSlot(s.id); load() }
    catch (e) { toast.error(apiErrorMessage(e, 'Suppression impossible (créneau protégé ?).')) }
  }

  if (loading || loadError) {
    return <EtatChargementSection loading={loading} loadError={loadError} message="Shot list indisponible (serveur ?)." onRetry={load} />
  }

  return (
    <CarteSection>
        <SectionTitle label="Documentation terrain — Shot list"
          icon={<><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></>}/>
        <p className="mb-3.5 text-[11.5px] text-muted-foreground">
          Composez la liste des prises de vue attendues lors d'une intervention,
          groupées par phase (avant / pendant / après). Un créneau marqué
          « Obligatoire » doit avoir au moins une photo avant que l'intervention
          puisse passer à « Terminée ». Désactiver un créneau le retire des
          nouvelles interventions sans toucher à l'historique.
        </p>

        <div className="flex flex-col gap-2">
          {slots.length === 0 && (
            <EmptyState title="Aucun créneau"
              description="Ajoutez votre premier créneau de shot list ci-dessous." className="py-6" />
          )}
          {slots.map((s, i) => (
            <div key={s.id} className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border p-2">
              <ChampLigne ligne={s} champ="libelle" nom="Libellé du créneau"
                classeBoite="min-w-[140px] flex-[1_1_140px]"
                className={s.actif ? '' : 'opacity-50'}
                relire={relire(s.id)}
                ecrire={(c) => installationsApi.saveShotlistSlot(s.id, c).then(load)} />
              <div className="w-[120px]">
                <Select value={s.phase} onValueChange={(v) => setPhase(s, v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PHASES.map(([v, lbl]) => (
                      <SelectItem key={v} value={v}>{lbl}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type="button" size="sm"
                variant={s.obligatoire ? 'default' : 'outline'}
                title="Photo requise pour passer à « Terminée »"
                onClick={() => toggleObligatoire(s)}>
                Obligatoire
              </Button>
              <ActionsLigneParam s={s} i={i} total={slots.length} move={move} toggleActif={toggleActif} del={del}
                labelSupprimer="Supprimer le créneau" titreActif />
            </div>
          ))}
        </div>

        {/* ── Ajout d'un créneau ── */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Input className="min-w-[160px] flex-[1_1_160px]" placeholder="Nouveau créneau (ex. Toiture après pose)"
            value={newLibelle} onChange={(e) => { creation.effacer(); setNewLibelle(e.target.value) }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
          <div className="w-[140px]">
            <Select value={newPhase} onValueChange={setNewPhase}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {PHASES.map(([v]) => (
                  <SelectItem key={v} value={v}>{PHASE_LABELS[v]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="button" onClick={add}>
            <Plus className="size-4" aria-hidden="true" /> Ajouter
          </Button>
        </div>
        <RefusSousChamp champ="libelle" phrase={creation.refus.libelle} />
    </CarteSection>
  )
}
