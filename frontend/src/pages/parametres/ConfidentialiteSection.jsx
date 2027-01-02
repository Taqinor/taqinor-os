// XPLT23 — Onglet « Confidentialité » de la page Paramètres (loi 09-08 / CNDP).
//
// Blocs autonomes :
//  1. Registre des traitements CNDP (`core.RegistreTraitement`) — lecture et
//     ajout seulement (AUD809, append-only) + export CSV (déclaration à la CNDP).
//  2. Demandes de personnes concernées (`core.DataSubjectRequest`) — soumission
//     (accès / effacement / rectification) + suivi + exécution (« traiter »,
//     déléguée aux fournisseurs DSR enregistrés côté serveur : `core.dsr`).
//  3. PACT119 — Registre de consentement (`core.ConsentRecord`) : la preuve du
//     double opt-in, personne par personne et finalité par finalité.
//  4. Benchmarking anonymisé (booléen d'entreprise, SCA46).
//
// Réservé admin/responsable (le backend re-vérifie : IsAdminOrResponsableTier).
// Section autonome : charge et enregistre ses propres données, sans le bouton
// « Enregistrer » global. Texte en français ; clés techniques en anglais.
import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { useIsAdminOrResponsable } from '../../hooks/useHasPermission'
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import useDroitMetier from '../../features/sav/useDroitMetier'
import { Plus, Trash2, Download, Lock, FileCheck2, ShieldCheck } from 'lucide-react'
import { useConfirmDialog } from '../../ui/confirm'
import coreApi from '../../api/coreApi'
// PACT119 — le registre de consentement consomme `/core/consent-records/`
// directement via l'instance axios (aucun ajout au client partagé coreApi :
// ce bloc reste entièrement contenu dans son propre écran).
import api from '../../api/axios'
import { downloadBlob, filenameFromResponse } from '../../api/importApi'
import {
  Card, CardContent, Input, Button, IconButton, Badge, EmptyState, Select,
  SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { SectionTitle, ErreurChamp } from './peComponents'
import { majVerrouProfil } from '../../features/parametres/store/parametresSlice'
import toutesLesPages from './toutesLesPages'
import { ChargementTexte, ErreurChargementListe } from './EtatsSection'
import { toastErreurNonAffichee } from '../../lib/toast'
import useBrouillonGarde from './useBrouillonGarde'
import useRefusCreation from './useRefusCreation'
import { ErreursChamps } from './valeursAvant'

const KIND_LABELS = {
  acces: 'Accès (export)',
  effacement: 'Effacement',
  rectification: 'Rectification',
}
const STATUT_TONE = {
  recue: 'warning', en_verification: 'warning', partielle: 'warning', traitee: 'success', refusee: 'danger',
}
const STATUT_LABELS = {
  recue: 'Reçue', en_verification: "En vérification d'identité", partielle: 'Partiellement traitée',
  traitee: 'Traitée', refusee: 'Refusée',
}
// ASOC103 — sources d'un effacement partiel restées en erreur (`{erreur}` par source).
const sourcesEnEchec = (resultat) => Object.entries(resultat ?? {})
  .filter(([, v]) => v && typeof v === 'object' && 'erreur' in v)

// ── Bloc 1 : registre des traitements CNDP ───────────────────────────────────
function RegistreTraitements() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [draft, setDraft] = useState({ code: '', finalite: '', base_legale: '' })
  useBrouillonGarde(draft, { depuisLeDepart: true }) // TP-08
  const refus = useRefusCreation()
  const [busy, setBusy] = useState(false)

  // RegistreTraitementViewSet : pagination_class=None (core/views.py:1580) — liste complète, jamais de ?page=.
  const load = () => coreApi.confidentialite.registreTraitements.list()
    .then((r) => { setRows(Array.isArray(r.data) ? r.data : []); setLoadError(false) })
    .catch(() => setLoadError(true))
    .finally(() => setLoading(false))

  useEffect(() => { load() }, [])

  const addRow = async () => {
    const code = draft.code.trim()
    const finalite = draft.finalite.trim()
    if (!code || !finalite) return
    setBusy(true)
    try {
      await coreApi.confidentialite.registreTraitements.create({
        code, finalite, base_legale: draft.base_legale.trim(),
      })
      setDraft({ code: '', finalite: '', base_legale: '' })
      refus.effacer()
      load()
    } catch (e) {
      if (!refus.noter(e, ['code', 'finalite', 'base_legale'])) toastErreurNonAffichee(e, 'Ajout impossible.')
    }
    finally { setBusy(false) }
  }

  const exportCsv = async () => {
    try {
      const res = await coreApi.confidentialite.registreTraitements.exportCsv()
      downloadBlob(res.data, filenameFromResponse(res, 'registre-traitements-cndp.csv'))
    } catch (e) { toastErreurNonAffichee(e, 'Export impossible.') }
  }

  if (loading) return <ChargementTexte />
  if (loadError) {
    return <ErreurChargementListe title="Impossible de charger le registre" />
  }

  return (
    <Card role="group" aria-label="Registre des traitements (CNDP)">
      <CardContent className="pt-4 sm:pt-5">
        <div className="flex items-center justify-between">
          <SectionTitle label="Registre des traitements (CNDP)"
            icon={<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/></>}/>
          <Button type="button" size="sm" variant="outline" onClick={exportCsv}>
            <Download className="size-4" aria-hidden="true" /> Exporter en CSV
          </Button>
        </div>
        <p className="mb-3.5 text-[11.5px] text-muted-foreground">
          Déclaration des traitements de données personnelles auprès de la CNDP
          (loi 09-08) : une ligne par finalité (ex. « gestion des prospects »,
          « paie »). Le CSV exporté sert de base à la déclaration officielle.
          Une ligne enregistrée ne se modifie plus et ne se supprime plus : le
          registre garde la preuve de ce qui a été déclaré.
        </p>

        <div className="flex flex-col gap-2">
          {rows.length === 0 && (
            <EmptyState title="Aucun traitement déclaré"
              description="Ajoutez votre premier traitement ci-dessous." className="py-6" />
          )}
          {rows.map((row) => (
            <div key={row.id} className="rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={['min-w-[8.75rem] flex-[1_1_8.75rem] font-medium text-sm',
                  row.actif ? '' : 'opacity-50'].join(' ')}>{row.code}</span>
                <span className="text-xs text-muted-foreground">{row.finalite}</span>
                {!row.actif && <Badge tone="muted" className="ml-auto">Inactif</Badge>}
              </div>
              {row.base_legale && (
                <p className="mt-1 text-xs text-muted-foreground">Base légale : {row.base_legale}</p>
              )}
            </div>
          ))}
        </div>

        <ErreursChamps.Provider value={refus.refus}>
        <div className="mt-3 rounded-lg border border-dashed border-border p-3">
          <div className="flex flex-wrap gap-1.5">
            <div className="min-w-[8.75rem] flex-[1_1_8.75rem]">
              <Input placeholder="Code (ex. leads_clients)"
                value={draft.code} onChange={(e) => setDraft((d) => ({ ...d, code: e.target.value }))} />
              <ErreurChamp champ="code" />
            </div>
            <div className="min-w-[12.5rem] flex-[2_1_12.5rem]">
              <Input placeholder="Finalité (ex. prospects)"
                value={draft.finalite} onChange={(e) => setDraft((d) => ({ ...d, finalite: e.target.value }))} />
              <ErreurChamp champ="finalite" />
            </div>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <div className="min-w-[12.5rem] flex-1">
              <Input placeholder="Base légale (ex. contrat)"
                value={draft.base_legale} onChange={(e) => setDraft((d) => ({ ...d, base_legale: e.target.value }))} />
              <ErreurChamp champ="base_legale" />
            </div>
            <Button type="button" onClick={addRow} disabled={busy}>
              <Plus className="size-4" aria-hidden="true" /> Ajouter
            </Button>
          </div>
        </div>
        </ErreursChamps.Provider>
      </CardContent>
    </Card>
  )
}

// ── Bloc 2 : demandes de personnes concernées (DSR) ──────────────────────────
function DsrRequests() {
  // ASOC64 — un effacement est IRRÉVERSIBLE : confirmation maison d'abord.
  const { confirm } = useConfirmDialog()
  // ADRG112 — sans `dsr_traiter`, la liste n'est pas lue : refus posé d'emblée.
  const peutTraiter = useDroitMetier('dsr_traiter')
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(peutTraiter)
  const [loadError, setLoadError] = useState(peutTraiter ? false : 'refus')
  const [draft, setDraft] = useState({ subject_identifier: '', kind: 'acces' })
  useBrouillonGarde(draft, { depuisLeDepart: true }) // TP-08
  const refus = useRefusCreation()
  const [busy, setBusy] = useState(false)
  const [traitingId, setTraitingId] = useState(null)

  const load = () => toutesLesPages((params) => coreApi.confidentialite.dsrRequests.list(params))
    .then((rows) => { setRows(rows); setLoadError(false) })
    .catch((e) => setLoadError(e?.response?.status === 403 ? 'refus' : true))
    .finally(() => setLoading(false))

  useEffect(() => { if (peutTraiter) load() }, [peutTraiter])

  const submit = async () => {
    const subject = draft.subject_identifier.trim()
    if (!subject) return
    setBusy(true)
    try {
      await coreApi.confidentialite.dsrRequests.create({
        subject_identifier: subject, kind: draft.kind,
      })
      setDraft({ subject_identifier: '', kind: 'acces' })
      refus.effacer()
      load()
    } catch (e) {
      if (!refus.noter(e, ['subject_identifier', 'kind'])) toastErreurNonAffichee(e, 'Soumission impossible.')
    }
    finally { setBusy(false) }
  }

  const traiter = async (row) => {
    // ASOC103 — une relance (partielle) reprend un effacement déjà confirmé.
    if (row.kind === 'effacement' && row.statut !== 'partielle') {
      const ok = await confirm({
        title: `Effacer les données de ${row.subject_identifier} ?`,
        description: 'Irréversible : les données de cette personne seront effacées.',
        confirmLabel: 'Effacer', cancelLabel: 'Annuler', destructive: true,
      })
      if (!ok) return
    }
    setTraitingId(row.id)
    try { await coreApi.confidentialite.dsrRequests.traiter(row.id); load() }
    catch (e) { toastErreurNonAffichee(e, 'Traitement impossible.') }
    finally { setTraitingId(null) }
  }

  // ASOC64 — le résultat d'un ACCÈS (relu de la demande, jamais un état en
  // mémoire) : les sources exportées et leur téléchargement JSON.
  const telechargerAcces = (row) => downloadBlob(
    JSON.stringify(row.resultat, null, 2), `dsr-acces-${row.id}.json`)

  if (loading) return <ChargementTexte />
  // ERR-APFS-DSR-ECRAN-REFUS-GENERIQUE — un 403 (droit `dsr_traiter` manquant)
  // se montre COMME un refus qui nomme le droit, pas comme une panne.
  if (loadError === 'refus') {
    return (
      <EmptyState title="Accès refusé"
        description="Les demandes de personnes concernées exigent le droit « Traiter les demandes de personnes concernées » (dsr_traiter). Demandez-le à un administrateur."
        className="py-6" />
    )
  }
  if (loadError) {
    return <ErreurChargementListe title="Impossible de charger les demandes" />
  }

  return (
    <Card role="group" aria-label="Demandes de personnes concernées">
      <CardContent className="pt-4 sm:pt-5">
        <SectionTitle label="Demandes de personnes concernées"
          icon={<><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></>}/>
        <p className="mb-3.5 text-[11.5px] text-muted-foreground">
          Accès, effacement ou rectification des données d'une personne
          concernée (loi 09-08). Le traitement exécute l'export/effacement
          réel (fournisseurs DSR internes) ; la rectification reste manuelle.
        </p>

        <div className="flex flex-col gap-2">
          {rows.length === 0 && (
            <EmptyState title="Aucune demande" data-testid="dsr-empty"
              description="Soumettez votre première demande ci-dessous." className="py-6" />
          )}
          {rows.map((row) => (
            <div key={row.id} data-testid="dsr-row"
              className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border p-3">
              <span className="min-w-[8.75rem] flex-[1_1_8.75rem] font-medium text-sm">
                {row.subject_identifier}
              </span>
              <Badge tone="info">{KIND_LABELS[row.kind] ?? row.kind}</Badge>
              <Badge tone={STATUT_TONE[row.statut] ?? 'neutral'}>
                {STATUT_LABELS[row.statut] ?? row.statut}
              </Badge>
              <div className="ml-auto flex items-center gap-1">
                {['recue', 'en_verification', 'partielle'].includes(row.statut) && (
                  <Button type="button" size="sm" variant="outline"
                    disabled={traitingId === row.id}
                    onClick={() => traiter(row)}>
                    <FileCheck2 className="size-4" aria-hidden="true" />
                    {traitingId === row.id ? 'Traitement…' : (row.statut === 'partielle' ? 'Relancer' : 'Traiter')}
                  </Button>
                )}
                {row.kind === 'acces' && row.statut === 'traitee' && row.resultat && (
                  <Button type="button" size="sm" variant="outline"
                    onClick={() => telechargerAcces(row)}>
                    <Download className="size-4" aria-hidden="true" /> Télécharger (JSON)
                  </Button>
                )}
              </div>
              {row.kind === 'acces' && row.statut === 'traitee' && row.resultat && (
                <p className="w-full text-[11.5px] text-muted-foreground" data-testid="dsr-sources">
                  Sources exportées : {Object.keys(row.resultat).join(', ') || '—'}
                </p>
              )}
              {row.statut === 'partielle' && (
                <p className="w-full text-[11.5px] text-destructive" data-testid="dsr-echecs">
                  Sources en échec : {sourcesEnEchec(row.resultat).map(([n, v]) => `${n} — ${v.erreur}`).join(', ')}
                </p>
              )}
            </div>
          ))}
        </div>

        <ErreursChamps.Provider value={refus.refus}>
        <div className="mt-3 rounded-lg border border-dashed border-border p-3">
          <div className="flex flex-wrap gap-1.5">
            <div className="min-w-[12.5rem] flex-[2_1_12.5rem]">
              <Input
                aria-label="E-mail ou téléphone de la personne concernée"
                placeholder="E-mail ou téléphone"
                value={draft.subject_identifier}
                onChange={(e) => setDraft((d) => ({ ...d, subject_identifier: e.target.value }))} />
              <ErreurChamp champ="subject_identifier" />
            </div>
            <div className="min-w-[10rem] flex-1">
              <Select value={draft.kind} onValueChange={(v) => setDraft((d) => ({ ...d, kind: v }))}>
                <SelectTrigger aria-label="Type de demande"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(KIND_LABELS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <ErreurChamp champ="kind" />
            </div>
            <Button type="button" onClick={submit} disabled={busy}>
              <Plus className="size-4" aria-hidden="true" /> Soumettre
            </Button>
          </div>
        </div>
        </ErreursChamps.Provider>
      </CardContent>
    </Card>
  )
}

// ── Bloc 4 : registre de consentement (PACT119, loi 09-08 / CNDP) ────────────
// `core.ConsentRecord` (FG394/XMKT4) porte la PREUVE du double opt-in : sujet
// (email/téléphone), finalité, état donné/révoqué, version du texte présenté et
// IP de confirmation. Le modèle et son ViewSet existaient sans aucun écran.
//
// À NE PAS CONFONDRE avec les deux blocs voisins : le registre des TRAITEMENTS
// déclare les finalités de l'entreprise à la CNDP, les DEMANDES sont les
// exercices de droits d'une personne ; celui-ci trace, personne par personne,
// SON consentement. Le bloc « benchmarking » plus bas est un simple booléen
// d'entreprise — un tout autre mécanisme.
//
// `company` n'est jamais envoyée : imposée côté serveur (TenantMixin) ; l'accès
// est réservé au palier admin/responsable, re-vérifié côté serveur.
function ConsentRecords() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [draft, setDraft] = useState({ subject_identifier: '', purpose: '', version_texte: '' })
  useBrouillonGarde(draft, { depuisLeDepart: true }) // TP-08
  const refus = useRefusCreation()
  const [busy, setBusy] = useState(false)

  const load = () => toutesLesPages((params) => api.get('/core/consent-records/', { params }))
    .then((rows) => { setRows(rows); setLoadError(false) })
    .catch(() => setLoadError(true))
    .finally(() => setLoading(false))

  useEffect(() => { load() }, [])

  const addRow = async () => {
    const subject = draft.subject_identifier.trim()
    const purpose = draft.purpose.trim()
    if (!subject || !purpose) return
    setBusy(true)
    try {
      await api.post('/core/consent-records/', {
        subject_identifier: subject,
        purpose,
        granted: true,
        version_texte: draft.version_texte.trim(),
      })
      setDraft({ subject_identifier: '', purpose: '', version_texte: '' })
      refus.effacer()
      load()
    } catch (e) {
      if (!refus.noter(e, ['subject_identifier', 'purpose', 'version_texte'])) toastErreurNonAffichee(e, 'Ajout impossible.')
    }
    finally { setBusy(false) }
  }

  // Un consentement ne se supprime pas (c'est une preuve) : il se RÉVOQUE —
  // et peut être re-accordé si la personne redonne son accord.
  const basculer = async (row) => {
    try {
      await api.patch(`/core/consent-records/${row.id}/`, { granted: !row.granted })
      load()
    } catch (e) { toastErreurNonAffichee(e, 'Modification impossible.') }
  }

  if (loading) return <ChargementTexte />
  if (loadError) {
    return <ErreurChargementListe title="Impossible de charger le registre de consentement" />
  }

  return (
    <Card role="group" aria-label="Registre de consentement">
      <CardContent className="pt-4 sm:pt-5">
        <SectionTitle label="Registre de consentement"
          icon={<><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></>} />
        <p className="mb-3.5 text-[11.5px] text-muted-foreground">
          Preuve du double opt-in (loi 09-08) : pour chaque personne et chaque
          finalité, l'état du consentement, la version du texte présenté et l'IP
          de confirmation. Un consentement ne se supprime pas — il se révoque.
        </p>

        <div className="flex flex-col gap-2">
          {rows.length === 0 && (
            <EmptyState icon={ShieldCheck} title="Aucun consentement enregistré"
              description="Ajoutez le premier consentement ci-dessous." className="py-6" />
          )}
          {rows.map((row) => (
            <div key={row.id} data-testid="consent-row"
              className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border p-3">
              <span className="min-w-[8.75rem] flex-[1_1_8.75rem] font-medium text-sm">
                {row.subject_identifier}
              </span>
              <Badge tone="info">{row.purpose}</Badge>
              <Badge tone={row.granted ? 'success' : 'danger'}>
                {row.granted ? 'Donné' : 'Révoqué'}
              </Badge>
              {row.version_texte && (
                <span className="text-xs text-muted-foreground">
                  Texte {row.version_texte}
                </span>
              )}
              {row.ip_confirmation && (
                <span className="text-xs text-muted-foreground">
                  IP {row.ip_confirmation}
                </span>
              )}
              <div className="ml-auto flex items-center gap-1">
                <Button type="button" size="sm" variant="outline"
                  onClick={() => basculer(row)}>
                  {row.granted ? 'Révoquer' : 'Rétablir'}
                </Button>
              </div>
            </div>
          ))}
        </div>

        <ErreursChamps.Provider value={refus.refus}>
        <div className="mt-3 rounded-lg border border-dashed border-border p-3">
          <div className="flex flex-wrap gap-1.5">
            <div className="min-w-[12.5rem] flex-[2_1_12.5rem]">
              <Input
                aria-label="E-mail ou téléphone de la personne concernée"
                placeholder="E-mail ou téléphone"
                value={draft.subject_identifier}
                onChange={(e) => setDraft((d) => ({ ...d, subject_identifier: e.target.value }))} />
              <ErreurChamp champ="subject_identifier" />
            </div>
            <div className="min-w-[8.75rem] flex-[1_1_8.75rem]">
              <Input
                placeholder="Finalité (ex. marketing)"
                value={draft.purpose}
                onChange={(e) => setDraft((d) => ({ ...d, purpose: e.target.value }))} />
              <ErreurChamp champ="purpose" />
            </div>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <div className="min-w-[10rem] flex-1">
              <Input
                placeholder="Version (ex. v1-2026-07)"
                value={draft.version_texte}
                onChange={(e) => setDraft((d) => ({ ...d, version_texte: e.target.value }))} />
              <ErreurChamp champ="version_texte" />
            </div>
            <Button type="button" onClick={addRow} disabled={busy}>
              <Plus className="size-4" aria-hidden="true" /> Enregistrer le consentement
            </Button>
          </div>
        </div>
        </ErreursChamps.Provider>
      </CardContent>
    </Card>
  )
}

// ── Bloc 3 : consentement au benchmarking anonymisé (SCA46) ──────────────────
// Le CONSENTEMENT est une donnée (Company.benchmarking_opt_in, défaut False) ;
// aucune agrégation n'existe encore. Bloc autonome : lit le profil, écrit via
// PATCH /parametres/update/ (posé côté serveur sur la société de l'appelant).
function BenchmarkingConsent() {
  const dispatch = useDispatch()
  const [optIn, setOptIn] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const peutModifier = useCanModifierParametres() // ADRG84 — `parametres/update/` l'exige

  useEffect(() => {
    let actif = true
    import('../../api/parametresApi').then(({ default: parametresApi }) =>
      parametresApi.getProfile()
        .then((r) => { if (actif) setOptIn(!!r.data?.benchmarking_opt_in) })
        .catch(() => {})
        .finally(() => { if (actif) setLoading(false) }))
    return () => { actif = false }
  }, [])

  const toggle = async () => {
    setBusy(true)
    const next = !optIn
    try {
      const { default: parametresApi } = await import('../../api/parametresApi')
      const r = await parametresApi.updateProfile({ benchmarking_opt_in: next })
      setOptIn(next)
      // APAR73 — le verrou du profil avance (le « Enregistrer » suivant porte
      // ce nouvel horodatage) sans resynchroniser le formulaire.
      dispatch(majVerrouProfil(r?.data?.updated_at))
    } catch (e) { toastErreurNonAffichee(e, 'Modification impossible.') }
    finally { setBusy(false) }
  }

  return (
    <Card role="group" aria-label="Benchmarking anonymisé">
      <CardContent className="pt-4 sm:pt-5">
        <SectionTitle
          label="Benchmarking anonymisé"
          hint="Consentement d'entreprise (désactivé par défaut)"
        />
        <label className="flex items-start gap-3" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={optIn}
            disabled={loading || busy || !peutModifier}
            onChange={toggle}
            aria-label="Consentir au benchmarking anonymisé"
          />
          <span>
            J'accepte que des indicateurs <strong>agrégés et anonymisés</strong>{' '}
            de mon entreprise (jamais de données nominatives, jamais de
            documents) puissent être utilisés pour des comparatifs sectoriels.
            Ce consentement est révocable à tout moment ; aucune agrégation
            n'est réalisée tant qu'il n'est pas donné.
          </span>
        </label>
      </CardContent>
    </Card>
  )
}

export default function ConfidentialiteSection() {
  const canManage = useIsAdminOrResponsable()

  if (!canManage) {
    return (
      <EmptyState
        icon={Lock}
        title="Accès restreint"
        description="La Confidentialité (registre CNDP, demandes de personnes concernées) est réservée aux comptes Administrateur/Responsable."
        className="my-6"
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <RegistreTraitements />
      <DsrRequests />
      {/* PACT119 — quatrième bloc : registre de consentement par personne. */}
      <ConsentRecords />
      <BenchmarkingConsent />
    </div>
  )
}
