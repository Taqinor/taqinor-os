import { useMemo, useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { ListShell } from '../../../ui/module'
import {
  Button, Label, Input, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  StatusPill, MultiSelect, Tag, toast,
} from '../../../ui'
import gedApi from '../../../api/gedApi'
import {
  toutesLesPages, unpage, useChargementGed, actionAvecToast, actionsActivation,
} from './shared.js'
import { ChampCabinet } from './ChampsGed.jsx'
import DialogueFormulaire from './DialogueFormulaire.jsx'
import { toastSiMuet } from '../listesGed'
import { CARTES_AU_DOIGT } from '../../../components/annonceAnnulable'
import { useConfirmDialog } from '../../../ui/confirm'

/* ============================================================================
   PACT136 — Routage documentaire automatique (ZGED6).
   ----------------------------------------------------------------------------
   Un `source` (code de module libre, ex. `paie_bulletin`) résout un
   `dossier_cible` — chemin en SEGMENTS séparés par `/`, chaque segment
   pouvant porter des jetons `{{ champ }}` résolus par l'émetteur au moment
   de l'envoi (contexte non disponible ici : l'aperçu montre la STRUCTURE des
   segments — statique ou jeton — jamais une valeur résolue inventée). Sans
   réglage pour une source donnée, le comportement reste strictement
   inchangé (no-op).
   ========================================================================== */

// Fichiers que l'application sait ranger aujourd'hui (la valeur envoyée reste le code).
const SOURCES = [
  { value: 'ventes_facture', label: 'Factures clients' },
  { value: 'ventes_avoir', label: 'Avoirs clients' },
  { value: 'ventes_note_debit', label: 'Notes de débit' },
  { value: 'ventes_remise', label: 'Bordereaux de remise' },
]
const AUTRES_SOURCES = {
  paie_bulletin: 'Bulletins de paie',
  rh_document: 'Documents des ressources humaines',
  sav_piece_jointe: 'Pièces jointes du service après-vente',
}
const libelleSource = (code) => SOURCES.find((s) => s.value === code)?.label
  || AUTRES_SOURCES[code] || String(code || '—').replace(/_/g, ' ')

// Exemple de ce que donne une partie variable du chemin.
const EXEMPLES = {
  annee: () => String(new Date().getFullYear()),
  client: () => 'nom du client',
  client_id: () => 'numéro du client',
  reference: () => 'référence',
}
const avecExemples = (chemin) => String(chemin || '').replace(/\{\{\s*(\w+)\s*\}\}/g,
  (_m, cle) => EXEMPLES[cle]?.() || cle.replace(/_/g, ' '))

// Saisie « [année] » / « [client] » → écriture attendue par le serveur.
const versServeur = (chemin) => chemin.trim()
  .replace(/\[\s*ann[ée]e\s*\]/gi, '{{ annee }}')
  .replace(/\[\s*(nom du )?client\s*\]/gi, '{{ client }}')

const pourSaisie = (chemin) => chemin
  .replace(/\{\{\s*annee\s*\}\}/g, '[année]').replace(/\{\{\s*client\s*\}\}/g, '[client]')

function Segments({ dossierCible }) {
  const segments = (dossierCible || '').split('/').filter(Boolean)
  if (segments.length === 0) return <span className="text-muted-foreground">—</span>
  return (
    <div className="flex flex-wrap items-center gap-1">
      {segments.map((seg, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <span className="text-muted-foreground">/</span>}
          {seg.includes('{{') ? <Tag>{avecExemples(seg)}</Tag> : <span>{seg}</span>}
        </span>
      ))}
    </div>
  )
}

export default function RoutagesPage() {
  const { confirmDelete } = useConfirmDialog()
  const [routages, setRoutages] = useState([])
  const [cabinets, setCabinets] = useState([])
  const [tags, setTags] = useState([])
  const [aRegler, setARegler] = useState(null) // {} : en créer un ; un rangement : le modifier

  const { loading, error, load } = useChargementGed(async () => {
    const [r, c, t] = await Promise.all([
      // ADOC31 — toutes les pages, jamais la seule première.
      toutesLesPages(gedApi.getRoutagesDocumentaires),
      toutesLesPages(gedApi.getCabinets),
      toutesLesPages(gedApi.getTags),
    ])
    setRoutages(unpage(r.data))
    setCabinets(unpage(c.data))
    setTags(unpage(t.data))
  }, 'Impossible de charger les règles de rangement.')

  const columns = useMemo(() => [
    { id: 'source', header: 'Fichiers', accessor: (r) => libelleSource(r.source), width: 180 },
    { id: 'cabinet', header: 'Armoire', accessor: (r) => r.cabinet_cible_nom, width: 160 },
    {
      id: 'dossier', header: 'Dossier',
      accessor: (r) => avecExemples(r.dossier_cible),
      cell: (_v, r) => <Segments dossierCible={r.dossier_cible} />,
    },
    {
      id: 'actif', header: 'État', width: 100,
      accessor: (r) => (r.actif ? 'actif' : 'inactif'),
      cell: (v) => <StatusPill status={v} tone={v === 'actif' ? 'success' : 'neutral'} label={v === 'actif' ? 'Actif' : 'Inactif'} />,
    },
  ], [])

  const toggleActif = (r) => actionAvecToast(
    () => gedApi.updateRoutageDocumentaire(r.id, { actif: !r.actif }),
    r.actif ? 'Rangement désactivé.' : 'Rangement activé.', load)

  const supprimer = async (r) => await confirmDelete({ title: 'Supprimer ce rangement ?', description: `Le rangement « ${libelleSource(r.source)} » vers ${r.cabinet_cible_nom || 'son armoire'} sera supprimé.` }) && actionAvecToast(
    () => gedApi.deleteRoutageDocumentaire(r.id), 'Rangement supprimé.', load)

  const rowActions = (r) => [
    { id: 'modifier', label: 'Modifier', icon: Pencil, onClick: () => setARegler(r) },
    ...actionsActivation(r, toggleActif, supprimer),
  ]
  // Une seule règle par sorte de fichiers : celles qui en ont une se modifient.
  const libres = SOURCES.filter((s) => !routages.some((r) => r.source === s.value))

  return (
    <>
      <ListShell
        className={CARTES_AU_DOIGT}
        title="Rangement automatique"
        subtitle="Choisissez dans quel dossier ranger les fichiers créés ailleurs dans l'application. Sans réglage, rien ne change."
        actions={!loading && !error && libres.length > 0 && <Button onClick={() => setARegler({})}><Plus /> Nouveau rangement</Button>}
        columns={columns} rows={routages} loading={loading} error={error}
        rowActions={rowActions} searchable exportName="routages-documentaires"
        emptyTitle="Aucun rangement automatique" emptyDescription="Créez-en un pour retrouver vos factures au même endroit."
      />

      {aRegler && (
        <RoutageDialog
          regle={aRegler} sources={libres} cabinets={cabinets} tags={tags}
          onClose={() => setARegler(null)}
          onDone={() => { setARegler(null); load() }}
        />
      )}
    </>
  )
}

// ── Dialogue ──────────────────────────────────────────────────────────────

function RoutageDialog({ regle, sources, cabinets, tags, onClose, onDone }) {
  const [source, setSource] = useState(regle.source ?? '')
  const [cabinetId, setCabinetId] = useState(String(regle.cabinet_cible ?? ''))
  const [dossierCible, setDossierCible] = useState(pourSaisie(regle.dossier_cible ?? ''))
  const [tagIds, setTagIds] = useState((regle.tags_defaut ?? []).map(String))
  const [saving, setSaving] = useState(false)

  const tagOptions = useMemo(
    () => tags.map((t) => ({ value: String(t.id), label: t.nom })),
    [tags],
  )

  const ajouter = (partie) => setDossierCible(
    (d) => (d && !d.endsWith('/') ? `${d}/${partie}` : `${d}${partie}`))

  const submit = async () => {
    if (!source) { toast.error('Choisissez les fichiers à ranger.'); return }
    if (!cabinetId) { toast.error('Choisissez une armoire.'); return }
    if (!dossierCible.trim()) { toast.error('Indiquez le dossier de rangement.'); return }
    setSaving(true)
    try {
      const corps = { cabinet_cible: cabinetId, dossier_cible: versServeur(dossierCible), tags_defaut: tagIds }
      if (regle.id) await gedApi.updateRoutageDocumentaire(regle.id, corps)
      else await gedApi.createRoutageDocumentaire({ source, ...corps })
      toast.success(regle.id ? 'Rangement modifié.' : 'Rangement créé.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <DialogueFormulaire titre={regle.id ? `Ranger : ${libelleSource(source)}` : 'Nouveau rangement automatique'}
      libelle={regle.id ? 'Enregistrer' : undefined} libelleEnCours={regle.id ? 'Enregistrement…' : undefined}
      onClose={onClose} submit={submit} saving={saving}>
      {!regle.id && <div>
        <Label>Fichiers à ranger</Label>
        <Select value={source} onValueChange={setSource}>
          <SelectTrigger aria-label="Fichiers à ranger"><SelectValue placeholder="Choisir…" /></SelectTrigger>
          <SelectContent>
            {sources.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>}
      <ChampCabinet label="Armoire" ariaLabel="Choisir une armoire cible"
        cabinets={cabinets} cabinetId={cabinetId} setCabinetId={setCabinetId} />
      <div>
        <Label>Dossier de rangement</Label>
        <Input aria-label="Dossier de rangement" placeholder="Ex. Factures/[année]"
          value={dossierCible} onChange={(e) => setDossierCible(e.target.value)} />
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => ajouter('[année]')}>Ajouter l’année</Button>
          {source !== 'ventes_remise' && ( // une remise réunit les chèques de plusieurs clients
            <Button type="button" variant="outline" size="sm" onClick={() => ajouter('[client]')}>Ajouter le nom du client</Button>
          )}
        </div>
        {dossierCible.trim() && (
          <p className="mt-1 text-xs text-muted-foreground">
            Exemple : <span>{avecExemples(versServeur(dossierCible))}</span>
          </p>
        )}
      </div>
      <div>
        <Label htmlFor="routage-tags">Étiquettes ajoutées (facultatif)</Label>
        <MultiSelect
          id="routage-tags" options={tagOptions} value={tagIds} onChange={setTagIds}
          placeholder="Choisir des étiquettes…"
        />
      </div>
    </DialogueFormulaire>
  )
}
