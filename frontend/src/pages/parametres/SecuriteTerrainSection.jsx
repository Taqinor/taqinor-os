// F18/F12/F14/F20 — Onglet « Sécurité & terrain » de la page Paramètres :
//   * F18 — checklist des consignes de sécurité (EPI portés, consignation
//     électrique…), éditable, signée par le technicien sur chaque intervention ;
//   * F12 — seuil (%) de dépassement de consommation déclenchant la revue ;
//   * F14/F9/F20 — fournisseurs des interfaces SWAPPABLES (transcription, OCR
//     n° de série, QA photo IA). Vide = no-op total (aucun coût, aucune clé).
// Section autonome (charge/enregistre seule). Texte en français.
import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { Plus, Trash2, ChevronUp, ChevronDown, AlertCircle } from 'lucide-react'
import installationsApi from '../../api/installationsApi'
import toutesLesPages from './toutesLesPages'
import api from '../../api/axios'
import { apiErrorMessage } from '../../lib/apiError'
import parametresApi from '../../api/parametresApi'
import { saveProfile as saveProfileThunk } from '../../features/parametres/store/parametresSlice'
import {
  Card, CardContent, Input, Button, IconButton, Badge, Spinner, EmptyState,
  toast,
} from '../../ui'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { SectionTitle, CarteSection } from './peComponents'
import { EtatChargementSection, ActionsLigneParam } from './EtatsSection'
import useDroitsReglages from './useDroitsReglages'
import { PhraseLectureSeule } from './SectionEnregistrement'
import { slugifyCle as slugify, permuterOrdre } from './listeOrdonnee'
import ChampLigne, { RefusSousChamp } from './ChampLigne'
import useRefusCreation from './useRefusCreation'
import useDirtyGuard from '../../ui/useDirtyGuard'


export default function SecuriteTerrainSection() {
  const dispatch = useDispatch()
  // TP-42 — consignes : administrateur ; réglages de société : `parametres_modifier`.
  const { admin, reglages } = useDroitsReglages()
  const [slots, setSlots] = useState([])
  const [loading, setLoading] = useState(true)
  // ERR62 — un échec de chargement affiche une erreur + Réessayer (au lieu d'un
  // état « vide » trompeur et d'un profil non chargé silencieux).
  const [loadError, setLoadError] = useState(false)
  const [newLibelle, setNewLibelle] = useState('')
  const [profile, setProfile] = useState(null)
  // VX244 — une consigne de sécurité (EPI, consignation électrique…) est
  // signée par le technicien à CHAQUE intervention : suppression à
  // confirmation tapée (severity="high"), plus jamais un `window.confirm`.
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const load = () => Promise.all([
    toutesLesPages((params) => api.get('/installations/consignes-securite/', { params })),
    parametresApi.getProfile(),
  ]).then(([consignes, pr]) => {
    setSlots(consignes)
    setProfile(pr.data)
    setLoadError(false)
  }).catch((e) => setLoadError(e?.response?.status === 403 ? 'refus' : true)).finally(() => setLoading(false))
  useEffect(() => { load() }, [])
  const relireConsigne = (id) => () => toutesLesPages((params) => api.get('/installations/consignes-securite/', { params }))
    .then((rows) => rows.find((r) => r.id === id))
  const creation = useRefusCreation()
  useDirtyGuard(Boolean(newLibelle.trim()))

  const add = async () => {
    const libelle = newLibelle.trim()
    if (!libelle) return
    try {
      await installationsApi.saveConsigneSecurite(null, {
        cle: slugify(libelle) || `consigne_${Date.now()}`,
        libelle, ordre: slots.length,
      })
      setNewLibelle(''); creation.effacer(); load()
    } catch (e) {
      if (!creation.noter(e, ['libelle'])) toast.error(apiErrorMessage(e, 'Ajout impossible.'))
    }
  }
  const toggleActif = async (s) => {
    try { await installationsApi.saveConsigneSecurite(s.id, { actif: !s.actif }); load() } catch (e) { toast.error(apiErrorMessage(e, 'Modification impossible.')) }
  }
  const move = (idx, dir) => permuterOrdre({
    slots, idx, dir, recharger: load,
    sauver: (id, patch) => installationsApi.saveConsigneSecurite(id, patch),
    erreur: (e) => toast.error(apiErrorMessage(e, 'Modification impossible.')),
  })
  const del = (s) => setPendingDelete(s)

  const confirmDelete = async () => {
    if (!pendingDelete) return
    setDeleting(true)
    try {
      await installationsApi.deleteConsigneSecurite(pendingDelete.id)
      setPendingDelete(null)
      load()
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Suppression impossible (protégée ?).'))
    } finally {
      setDeleting(false)
    }
  }
  const saveProfile = async (patch) => {
    // APAR82 — par le thunk du store : le profil du store (donc le verrou
    // `updated_at` que « Enregistrer » enverra) suit la réponse du serveur.
    setProfile(await dispatch(saveProfileThunk(patch)).unwrap())
    toast.success('Enregistré.')
  }
  // Réglage de société : relu avant écriture, comme une ligne de liste. Un
  // champ vidé part aussi (il désactive le service).
  const reglage = (champ, nom) => ({
    ligne: profile, champ, nom, valeurDe: (v) => v, disabled: !reglages,
    relire: () => parametresApi.getProfile().then((r) => r.data), ecrire: saveProfile,
  })

  // Un refus de droit n'est pas une panne : ni « serveur ? », ni « Réessayer ».
  if (loadError === 'refus') {
    return <p role="status" className="text-sm text-muted-foreground">Ces réglages sont réservés aux profils autorisés à les modifier. Demandez à un administrateur.</p>
  }
  if (loading || loadError) {
    return <EtatChargementSection loading={loading} loadError={loadError} message="Réglages sécurité & terrain indisponibles (serveur ?)." onRetry={load} />
  }

  return (
    <div className="flex flex-col gap-4">
      {/* ── F18 — Consignes de sécurité ── */}
      <CarteSection>
          <SectionTitle label="Consignes de sécurité"
            icon={<><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>} />
          <p className="mb-3.5 text-[11.5px] text-muted-foreground">
            Points cochés et signés par le technicien sur chaque intervention
            (EPI portés, consignation électrique…). Désactiver retire le point
            des nouvelles interventions sans toucher à l'historique.
          </p>
          {!admin && <PhraseLectureSeule />}
          <div className="flex flex-col gap-2">
            {slots.length === 0 && (
              <EmptyState title="Aucune consigne"
                description="Ajoutez votre première consigne ci-dessous." className="py-6" />
            )}
            {slots.map((s, i) => (
              <div key={s.id} className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border p-2">
                <ChampLigne ligne={s} champ="libelle" nom="Libellé de la consigne"
                  classeBoite="min-w-[200px] flex-[1_1_200px]"
                  className={s.actif ? '' : 'opacity-50'}
                  disabled={!admin} relire={relireConsigne(s.id)}
                  ecrire={(c) => installationsApi.saveConsigneSecurite(s.id, c).then(load)} />
                {admin && (
                  <ActionsLigneParam s={s} i={i} total={slots.length} move={move} toggleActif={toggleActif} del={del}
                    labelSupprimer="Supprimer" />
                )}
              </div>
            ))}
          </div>
          {admin && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Input className="min-w-[200px] flex-[1_1_200px]"
                placeholder="Nouvelle consigne (ex. Harnais antichute si > 2 m)"
                value={newLibelle} onChange={(e) => { creation.effacer(); setNewLibelle(e.target.value) }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
              <Button type="button" onClick={add}>
                <Plus className="size-4" aria-hidden="true" /> Ajouter
              </Button>
            </div>
          )}
          <RefusSousChamp champ="libelle" phrase={creation.refus.libelle} />
      </CarteSection>

      {/* ── F12 — Seuil de dépassement de consommation ── */}
      <CarteSection>
          <SectionTitle label="Revue des dépassements (F12)"
            icon={<><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></>} />
          <p className="mb-3 text-[11.5px] text-muted-foreground">
            Seuil de dépassement de la consommation prévue au-delà duquel une
            intervention est signalée à la revue.
          </p>
          {admin && !reglages && <PhraseLectureSeule />}
          <div className="flex max-w-xs items-center gap-2">
            <ChampLigne {...reglage('overage_seuil_pct', 'Seuil de dépassement (%)')}
              type="number" step="any" />
            <span className="text-sm text-muted-foreground">%</span>
          </div>
      </CarteSection>

      {/* ── F9/F14/F20 — Fournisseurs des interfaces swappables ── */}
      <CarteSection>
          <SectionTitle label="Services optionnels (OCR / transcription / IA photo)"
            icon={<><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2z"/><path d="M12 8v4l3 3"/></>} />
          <p className="mb-3 text-[11.5px] text-muted-foreground">
            Laissez vide pour désactiver (aucun coût, aucune clé). Tant qu'un
            champ est vide : la saisie de n° de série reste manuelle, les mémos
            vocaux portent « Non transcrit — service non configuré », et le
            contrôle qualité IA des photos ne signale rien.
          </p>
          <div className="grid max-w-xl gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">
              Fournisseur OCR n° de série (F9)
              <ChampLigne {...reglage('ocr_serie_provider', 'Fournisseur OCR')}
                placeholder="vide = désactivé" />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">
              Fournisseur de transcription (F14)
              <ChampLigne {...reglage('transcription_provider', 'Fournisseur de transcription')}
                placeholder="vide = désactivé" />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">
              Fournisseur QA photo IA (F20)
              <ChampLigne {...reglage('photo_qa_provider', 'Fournisseur QA photo')}
                placeholder="vide = désactivé" />
            </label>
          </div>
      </CarteSection>

      <ConfirmDialog
        open={!!pendingDelete}
        onOpenChange={(o) => { if (!o) setPendingDelete(null) }}
        severity="high"
        title="Supprimer cette consigne de sécurité"
        description={
          `« ${pendingDelete?.libelle ?? ''} » sera supprimée définitivement — `
          + 'elle ne sera plus proposée à la signature sur les interventions futures.'
        }
        confirmText={pendingDelete?.libelle}
        confirmLabel="Supprimer définitivement"
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
