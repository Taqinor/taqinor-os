import { useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, ShieldCheck } from 'lucide-react'
import installationsApi from '../../api/installationsApi'
import {
  Card, CardContent, Button, Input, Label, Switch, Badge, Spinner, toast,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '../../ui'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { formatMAD } from '../../lib/format'
import toutesLesPages from './toutesLesPages'
import { useBrouillon } from './useBrouillonGarde'
import { confirmLeaveIfDirty } from '../../ui/useDirtyGuard'
import { useResultatEnregistrement } from './enregistrement'
import { useEcritureSure } from './ecrituresConcurrentes'
import { ErreursChamps, erreursDeReponse } from './valeursAvant'
import { Field } from './peComponents'
import useDroitsReglages, { lectureSi } from './useDroitsReglages'
import useEchecsLecture from './useEchecsLecture'
import EchecLecture from './EchecLecture'
import { PhraseLectureSeule } from './SectionEnregistrement'

/* ============================================================================
   NTP2P32 — Paramètres → Achats → Règles d'approbation des demandes d'achat.
   ----------------------------------------------------------------------------
   CRUD complet (créer/modifier/désactiver) sur `installations.
   RegleApprobationAchat` (NTP2P2, endpoint EXISTANT `regles-approbation-
   achat/`) — même UX que l'écran `contrats.RegleApprobation`
   (`EcheancesPage.jsx` onglet « Règles ») : liste + dialogue de création/
   édition, seuil de montant + nombre d'approbateurs + périmètre chantier
   optionnel. Aucun nouveau modèle ni endpoint côté serveur.
   ========================================================================== */

const NIVEAUX = [
  { value: 'responsable', label: 'Responsable' },
  { value: 'administrateur', label: 'Administrateur' },
  { value: 'direction', label: 'Direction' },
]

function errMsg(e, fallback) {
  const data = e?.response?.data
  if (!data) return fallback
  if (typeof data === 'string') return data
  if (data.detail) return data.detail
  const first = Object.values(data)[0]
  return (Array.isArray(first) ? first[0] : first) || fallback
}

const NOMS = {
  libelle: 'Libellé', montant_min: 'Seuil minimum', montant_max: 'Seuil maximum',
  chantier: 'Chantier', niveau_approbation: 'Niveau d’approbation',
  nombre_approbateurs: 'Nombre d’approbateurs', priorite: 'Priorité',
}

const versSaisie = (regle) => ({
  libelle: regle?.libelle || '',
  montant_min: regle?.montant_min ?? '',
  montant_max: regle?.montant_max ?? '',
  chantier: regle?.chantier ?? '',
  niveau_approbation: regle?.niveau_approbation || 'responsable',
  nombre_approbateurs: regle?.nombre_approbateurs ?? 1,
  priorite: regle?.priorite ?? 0,
})

const nombreOuVide = (v) => (v === '' ? null : Number(v))

const versCorps = (s) => ({
  libelle: s.libelle.trim(),
  montant_min: nombreOuVide(s.montant_min),
  montant_max: nombreOuVide(s.montant_max),
  chantier: nombreOuVide(s.chantier),
  niveau_approbation: s.niveau_approbation,
  nombre_approbateurs: Number(s.nombre_approbateurs) || 1,
  priorite: Number(s.priorite) || 0,
})

function RegleDialog({ regle, chantiers, onClose, onDone }) {
  const [saisie, setSaisie] = useState(() => versSaisie(regle))
  const maj = (cle) => (e) => setSaisie((s) => ({ ...s, [cle]: e.target.value }))
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState(null)
  const { modifie, lu } = useBrouillon(saisie, { depuisLeDepart: true })
  const { erreurs, echouer } = useResultatEnregistrement(saisie)
  const verifier = useEcritureSure()
  const fermer = () => confirmLeaveIfDirty(modifie).then((ok) => { if (ok) onClose() })

  const submit = async (e) => {
    e.preventDefault()
    if (regle && !modifie) return
    if (!saisie.libelle.trim()) { setErr('Le libellé est requis.'); return }
    setErr(null)
    setSaving(true)
    try {
      let corps = versCorps(saisie)
      if (regle) {
        const changes = await verifier({
          lire: () => toutesLesPages((params) => installationsApi.getReglesApprobationAchat(params))
            .then((rows) => {
              const actuelle = rows.find((r) => r.id === regle.id)
              return actuelle && versSaisie(actuelle)
            }),
          lu, saisi: saisie, noms: NOMS,
        })
        if (!changes) return
        corps = Object.fromEntries(Object.keys(changes).map((c) => [c, corps[c]]))
      }
      await installationsApi.saveRegleApprobationAchat(regle?.id, corps)
      onDone()
    } catch (e2) {
      echouer(e2)
      // Un refus qui vise un champ se lit sous lui, pas deux fois.
      if (Object.keys(erreursDeReponse(e2)).length === 0) {
        setErr(errMsg(e2, "L'enregistrement a échoué."))
      }
    } finally { setSaving(false) }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) fermer() }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{regle ? "Modifier la règle d'approbation" : "Nouvelle règle d'approbation"}</DialogTitle>
        </DialogHeader>
        <ErreursChamps.Provider value={erreurs}>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <Field label="Libellé" htmlFor="raa-libelle" required champ="libelle">
            <Input id="raa-libelle" value={saisie.libelle}
              onChange={maj('libelle')}
              placeholder="ex. Achats grands montants" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Seuil minimum (MAD)" htmlFor="raa-min" champ="montant_min">
              <Input id="raa-min" type="number" step="any" noValidate
                value={saisie.montant_min} onChange={maj('montant_min')}
                placeholder="Optionnel" />
            </Field>
            <Field label="Seuil maximum (MAD)" htmlFor="raa-max" champ="montant_max">
              <Input id="raa-max" type="number" step="any" noValidate
                value={saisie.montant_max} onChange={maj('montant_max')}
                placeholder="Optionnel" />
            </Field>
          </div>
          <Field label="Chantier ciblé (optionnel)" htmlFor="raa-chantier" champ="chantier">
            <select id="raa-chantier" value={saisie.chantier}
              onChange={maj('chantier')}
              className="h-9 rounded-md border border-border bg-card px-3 text-sm">
              <option value="">Tous chantiers (règle générique)</option>
              {chantiers.map((c) => (
                <option key={c.id} value={c.id}>{c.reference || `Chantier #${c.id}`}</option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Niveau d'approbation" htmlFor="raa-niveau" champ="niveau_approbation">
              <select id="raa-niveau" value={saisie.niveau_approbation}
                onChange={maj('niveau_approbation')}
                className="h-9 rounded-md border border-border bg-card px-3 text-sm">
                {NIVEAUX.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}
              </select>
            </Field>
            <Field label="Nombre d'approbateurs" htmlFor="raa-nb-approbateurs" champ="nombre_approbateurs">
              <Input id="raa-nb-approbateurs" type="number" step="1" min="1" noValidate
                value={saisie.nombre_approbateurs}
                onChange={maj('nombre_approbateurs')} />
            </Field>
          </div>
          <Field label="Priorité (départage entre règles concurrentes)" htmlFor="raa-priorite" champ="priorite">
            <Input id="raa-priorite" type="number" step="1" noValidate
              value={saisie.priorite} onChange={maj('priorite')} />
          </Field>
          {err && <p className="text-sm text-destructive" role="alert">{err}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={fermer}>Annuler</Button>
            {(!regle || modifie) && (
              <Button type="submit" disabled={saving}>
                {saving ? 'Enregistrement…' : (regle ? 'Enregistrer' : 'Créer la règle')}
              </Button>
            )}
          </DialogFooter>
        </form>
        </ErreursChamps.Provider>
      </DialogContent>
    </Dialog>
  )
}

export default function ReglesApprobationAchatSection() {
  // TP-42 — écriture réservée à l'administrateur.
  const { admin, reglages, litChantiers } = useDroitsReglages()
  const [regles, setRegles] = useState([])
  const [chantiers, setChantiers] = useState([])
  const [loading, setLoading] = useState(true)
  const [echecs, suivre] = useEchecsLecture()
  const [dialogRegle, setDialogRegle] = useState(undefined) // undefined=fermé, null=création, objet=édition
  const [aSupprimer, setASupprimer] = useState(null)
  const [busy, setBusy] = useState(false)

  const charger = () => {
    suivre('regles', lectureSi(litChantiers,
      () => toutesLesPages((params) => installationsApi.getReglesApprobationAchat(params)))
      .then((rows) => setRegles(rows)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    charger()
    lectureSi(litChantiers,
      () => toutesLesPages((params) => installationsApi.getInstallations(params), { page_size: 200 }))
      .catch(() => [])
      .then((rows) => setChantiers(rows))
  // eslint-disable-next-line react-hooks/exhaustive-deps -- chargement initial, une fois
  }, [])

  const toggleActif = async (regle) => {
    try {
      await installationsApi.saveRegleApprobationAchat(regle.id, { actif: !regle.actif })
      charger()
    } catch {
      toast.error("La mise à jour a échoué.")
    }
  }

  const confirmerSuppression = async () => {
    if (!aSupprimer) return
    setBusy(true)
    try {
      await installationsApi.deleteRegleApprobationAchat(aSupprimer.id)
      setASupprimer(null)
      charger()
    } catch {
      toast.error('La suppression a échoué.')
    } finally { setBusy(false) }
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-3 pt-4 sm:pt-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <ShieldCheck className="size-4 text-muted-foreground" aria-hidden="true" />
            Règles d&apos;approbation des demandes d&apos;achat
          </h2>
          {admin && (
            <Button type="button" size="sm" variant="outline"
              onClick={() => setDialogRegle(null)}>
              <Plus className="size-4" aria-hidden="true" /> Nouvelle règle
            </Button>
          )}
        </div>
        {!admin && reglages && <PhraseLectureSeule />}
        <p className="text-xs text-muted-foreground">
          La règle ACTIVE la plus spécifique (seuil + chantier) s&apos;applique
          aux nouvelles demandes d&apos;achat dépassant son seuil.
        </p>

        {loading && (
          <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Spinner /> Chargement…
          </p>
        )}

        <EchecLecture erreur={echecs.regles} onRetry={charger} />
        {!loading && !echecs.regles && regles.length === 0 && (
          <p className="text-sm text-muted-foreground">Aucune règle pour l&apos;instant.</p>
        )}

        {!loading && regles.length > 0 && (
          <div className="flex flex-col gap-2">
            {regles.map((r) => (
              <div key={r.id} data-testid={`regle-achat-${r.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{r.libelle}</span>
                    <Badge tone={r.actif ? 'success' : 'neutral'}>
                      {r.actif ? 'Active' : 'Inactive'}
                    </Badge>
                    {r.chantier && (
                      <Badge tone="info">
                        {chantiers.find((c) => c.id === r.chantier)?.reference || `Chantier #${r.chantier}`}
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {r.montant_min != null || r.montant_max != null
                      ? [
                        r.montant_min != null ? `≥ ${formatMAD(r.montant_min)}` : null,
                        r.montant_max != null ? `≤ ${formatMAD(r.montant_max)}` : null,
                      ].filter(Boolean).join(' · ')
                      : 'Tout montant'}
                    {' · '}{r.niveau_approbation_display || r.niveau_approbation}
                    {' · '}{r.nombre_approbateurs} approbateur(s)
                  </div>
                </div>
                {admin && (
                  <div className="flex items-center gap-1">
                    <Switch checked={r.actif} onCheckedChange={() => toggleActif(r)}
                      aria-label={`Activer/désactiver ${r.libelle}`} />
                    <Button type="button" size="sm" variant="ghost" aria-label={`Modifier ${r.libelle}`}
                      onClick={() => setDialogRegle(r)}>
                      <Pencil className="size-4" aria-hidden="true" />
                    </Button>
                    <Button type="button" size="sm" variant="ghost" aria-label={`Supprimer ${r.libelle}`}
                      onClick={() => setASupprimer(r)}>
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>

      {dialogRegle !== undefined && (
        <RegleDialog
          regle={dialogRegle}
          chantiers={chantiers}
          onClose={() => setDialogRegle(undefined)}
          onDone={() => {
            setDialogRegle(undefined)
            toast.success(dialogRegle ? 'Règle mise à jour.' : 'Règle créée.')
            charger()
          }}
        />
      )}

      <ConfirmDialog
        open={!!aSupprimer}
        onOpenChange={(o) => { if (!o) setASupprimer(null) }}
        severity="medium"
        title="Supprimer cette règle d'approbation ?"
        description={aSupprimer
          ? `« ${aSupprimer.libelle} » sera définitivement supprimée.`
          : ''}
        confirmLabel="Supprimer"
        loading={busy}
        onConfirm={confirmerSuppression}
      />
    </Card>
  )
}
