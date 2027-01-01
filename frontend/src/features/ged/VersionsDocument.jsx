// Ce que l'on fait des versions d'un document depuis son aperçu : caviarder une
// copie, scinder, comparer, restaurer.
import { useState, useEffect } from 'react'
import { Loader2, EyeOff, Plus, X, RotateCcw } from 'lucide-react'
import gedApi from '../../api/gedApi'
import { formatDate } from '../../lib/format'
import { toNumber } from '../../lib/format'
import {
  Button, Select, SelectTrigger, SelectValue, SelectContent, SelectItem, Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, Input, toast,
} from '../../ui'
import { toastSiMuet } from './listesGed'

// ── XGED24 — Dialogue : zones à caviarder (rédaction PDF, copie publiée) ───
// Chaque zone : { page (0-based), x0, y0, x1, y1 } en POURCENTAGE (0-100) de
// la page (même convention que les annotations XGED16). Le texte sous la
// zone est SUPPRIMÉ côté serveur (PyMuPDF) — jamais un simple rectangle
// visuel — sur une COPIE ; l'original n'est jamais modifié.
// ADOC11 — aucune zone par défaut n'est envoyée sans geste : les
// coordonnées partent VIDES et « Caviarder » reste inactif tant qu'une zone
// n'est pas complète et non vide ; la page se choisit parmi 1..N.
const EMPTY_ZONE = { page: '0', x0: '', y0: '', x1: '', y1: '' }

// AERR73 — « 12,5 » lu par toNumber ; vide, hors 0-100 ou zone plate = invalide.
const COORDS = [['x0', 'X0 %'], ['y0', 'Y0 %'], ['x1', 'X1 %'], ['y1', 'Y1 %']]
const coord = (z, k) => { const n = toNumber(z[k]); return n !== null && n >= 0 && n <= 100 ? n : null }
const coordsInvalides = (z) => {
  const fautes = COORDS.filter(([k]) => coord(z, k) === null).map(([k]) => k)
  if (fautes.length) return fautes
  return coord(z, 'x1') === coord(z, 'x0') || coord(z, 'y1') === coord(z, 'y0') ? ['x1', 'y1'] : []
}

export function RedactZonesDialog({ documentId, versionId, onClose, onDone }) {
  const [zones, setZones] = useState([{ ...EMPTY_ZONE }])
  const [busy, setBusy] = useState(false)
  const [nbPages, setNbPages] = useState(null)
  const [invalides, setInvalides] = useState(null)

  useEffect(() => {
    if (!versionId) return
    let alive = true
    gedApi.getVersionPages(versionId)
      .then((r) => { if (alive) setNbPages(Number(r?.data?.pages) || 0) })
      .catch(() => { if (alive) setNbPages(0) })
    return () => { alive = false }
  }, [versionId])
  const pages = Array.from({ length: nbPages || 0 }, (_, i) => i)
  const pret = pages.length > 0 && zones.some((z) => COORDS.some(([k]) => z[k] !== ''))

  const updateZone = (i, field, value) =>
    setZones((prev) => prev.map((z, idx) => (idx === i ? { ...z, [field]: value } : z)))
  const addZone = () => setZones((prev) => [...prev, { ...EMPTY_ZONE }])
  const removeZone = (i) => setZones((prev) => prev.filter((_, idx) => idx !== i))

  const submit = async (e) => {
    e.preventDefault()
    if (busy || !pret) return
    const fautes = zones.map(coordsInvalides)
    setInvalides(fautes)
    if (fautes.some((f) => f.length)) return
    setBusy(true)
    try {
      const payload = zones.map((z) => ({
        page: Number(z.page) || 0,
        x0: coord(z, 'x0'), y0: coord(z, 'y0'), x1: coord(z, 'x1'), y1: coord(z, 'y1'),
      }))
      await gedApi.caviarderDocument(documentId, { zones: payload, version: versionId })
      toast.success('Copie caviardée créée dans le dossier.')
      onDone()
    } catch (err) {
      toastSiMuet(err, 'Caviardage impossible.')
    } finally { setBusy(false) }
  }

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Caviarder ce document</DialogTitle>
          <DialogDescription>
            Une COPIE est créée avec les zones ci-dessous définitivement noircies
            (texte supprimé) ; l&apos;original reste intact. Coordonnées en % de
            la page.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex flex-col gap-3">
          {zones.map((z, i) => (
            <div key={i} className="flex items-end gap-1.5">
              <div className="flex flex-col gap-0.5">
                <label className="text-xs text-muted-foreground" htmlFor={`z-page-${i}`}>Page</label>
                <select id={`z-page-${i}`} className="h-9 w-20 rounded-md border border-border bg-background px-2 text-sm"
                  value={z.page} disabled={!pages.length}
                  onChange={(e) => updateZone(i, 'page', e.target.value)}>
                  {pages.map((p) => <option key={p} value={String(p)}>{p + 1}</option>)}
                </select>
              </div>
              {COORDS.map(([k, libelle]) => (
                <div key={k} className="flex flex-col gap-0.5">
                  <label className="text-xs text-muted-foreground" htmlFor={`z-${k}-${i}`}>{libelle}</label>
                  <Input id={`z-${k}-${i}`} type="text" inputMode="decimal" className="w-16"
                    aria-invalid={invalides?.[i]?.includes(k) || undefined}
                    value={z[k]} onChange={(e) => updateZone(i, k, e.target.value)} />
                  {invalides?.[i]?.includes(k) && <span className="text-xs text-destructive">0 à 100, zone non plate</span>}
                </div>
              ))}
              {zones.length > 1 && (
                <Button type="button" variant="ghost" size="sm"
                  aria-label="Retirer cette zone" onClick={() => removeZone(i)}>
                  <X size={14} />
                </Button>
              )}
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" className="self-start" onClick={addZone}>
            <Plus /> Ajouter une zone
          </Button>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={busy || !pret}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <EyeOff />} Caviarder
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ── XGED10 — Dialogue : scinder un PDF en segments ──────────────────────────
// `pointsDeCoupe` : numéros de page 1-based où commence chaque nouveau
// segment (ex. "1,3" sur un PDF de 6 pages → [1-2] puis [3-6]).
export function SplitDocumentDialog({ documentId, versionId, onClose, onDone }) {
  const [points, setPoints] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    const pointsDeCoupe = points.split(',').map((p) => p.trim()).filter(Boolean).map(Number)
    if (pointsDeCoupe.length === 0 || pointsDeCoupe.some((p) => !Number.isInteger(p) || p < 1)) {
      toast.error('Indiquez au moins un numéro de page (entiers ≥ 1) séparés par des virgules.')
      return
    }
    setBusy(true)
    try {
      await gedApi.scinderDocument(documentId, { pointsDeCoupe, version: versionId })
      toast.success('Document scindé en segments.')
      onDone()
    } catch (err) {
      toastSiMuet(err, 'Scission impossible.')
    } finally { setBusy(false) }
  }

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Scinder ce document</DialogTitle>
          <DialogDescription>
            Chaque segment devient un nouveau document ; l&apos;original reste
            intact. Indiquez les numéros de PAGE (1 = première page) où
            commence chaque nouveau segment, séparés par des virgules
            (ex. « 1, 3 » sur un PDF de 6 pages donne [1-2] et [3-6]).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-sm text-muted-foreground" htmlFor="split-points">
              Points de coupe
            </label>
            <Input id="split-points" placeholder="1, 3"
              value={points} onChange={(e) => setPoints(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Scinder
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ── XGED17 — Dialogue : comparer deux versions d'un document ───────────────
export function CompareVersionsDialog({ documentId, versions, onClose }) {
  // ADOC34 — clé `version` du contrat (jamais `numero`).
  const sorted = [...versions].sort((a, b) => (b.version || 0) - (a.version || 0))
  const [v1, setV1] = useState(String(sorted[1]?.id ?? sorted[0]?.id ?? ''))
  const [v2, setV2] = useState(String(sorted[0]?.id ?? ''))
  const [diff, setDiff] = useState(null)
  const [busy, setBusy] = useState(false)

  const compare = async () => {
    if (!v1 || !v2) return
    setBusy(true)
    try {
      const r = await gedApi.comparerVersions(documentId, v1, v2)
      setDiff(r.data)
    } catch (err) {
      toastSiMuet(err, 'Comparaison impossible.')
    } finally { setBusy(false) }
  }

  const metaEntries = diff?.metadonnees ? Object.entries(diff.metadonnees) : []

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Comparer deux versions</DialogTitle>
        </DialogHeader>
        <div className="flex items-end gap-2">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-muted-foreground" htmlFor="cmp-v1">Version A</label>
            <Select value={v1} onValueChange={setV1}>
              <SelectTrigger id="cmp-v1" aria-label="Version A" className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                {sorted.map((v) => (
                  <SelectItem key={v.id} value={String(v.id)}>v{v.version}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-muted-foreground" htmlFor="cmp-v2">Version B</label>
            <Select value={v2} onValueChange={setV2}>
              <SelectTrigger id="cmp-v2" aria-label="Version B" className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                {sorted.map((v) => (
                  <SelectItem key={v.id} value={String(v.id)}>v{v.version}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="button" onClick={compare} disabled={busy || v1 === v2}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Comparer
          </Button>
        </div>
        {diff && (
          <div className="mt-3 flex flex-col gap-3">
            {metaEntries.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune différence de métadonnées.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th>Champ</th><th>Version A</th><th>Version B</th>
                  </tr>
                </thead>
                <tbody>
                  {metaEntries.map(([champ, { v1: a, v2: b }]) => (
                    <tr key={champ} className="border-t border-border">
                      <td className="py-1 font-medium">{champ}</td>
                      <td className="py-1">{String(a ?? '—')}</td>
                      <td className="py-1">{String(b ?? '—')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {diff.texte_disponible ? (
              <pre className="max-h-64 overflow-auto rounded-md border border-border bg-muted/40 p-2 text-xs">
                {(diff.diff_texte || []).join('\n')}
              </pre>
            ) : (
              <p className="text-xs text-muted-foreground">{diff.message}</p>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Fermer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── GED15 — Dialogue : versions du document + restauration non destructive ──
// Restaurer crée une NOUVELLE version copiée depuis la version choisie —
// l'historique reste entièrement préservé (jamais de suppression/écrasement).
// Utilise le champ RÉEL `version` renvoyé par `DocumentVersionSerializer`
// (jamais `numero`, absent du serializer).
export function VersionsDialog({ documentId, versions, peutGerer, onClose, onDone }) {
  const sorted = [...versions].sort((a, b) => (b.version || 0) - (a.version || 0))
  const [busyId, setBusyId] = useState(null)

  const restaurer = async (v) => {
    setBusyId(v.id)
    try {
      await gedApi.restaurerVersionDocument(documentId, v.id)
      toast.success(`Version ${v.version} restaurée (nouvelle version créée).`)
      onDone()
    } catch (err) {
      toastSiMuet(err, 'Restauration impossible.')
    } finally { setBusyId(null) }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Versions du document</DialogTitle></DialogHeader>
        <ul className="flex flex-col gap-1.5">
          {sorted.map((v, i) => (
            <li key={v.id}
              className="flex items-center justify-between gap-2 rounded-md border border-border px-2.5 py-1.5 text-sm">
              <span className="truncate">
                v{v.version}{i === 0 ? ' (actuelle)' : ''}
                {v.restored_from_version
                  ? ` · restaurée depuis v${v.restored_from_version}` : ''}
                {v.created_at ? ` · ${formatDate(v.created_at)}` : ''}
              </span>
              {i !== 0 && peutGerer && (
                <Button size="sm" variant="outline"
                  onClick={() => restaurer(v)} disabled={busyId === v.id}>
                  {busyId === v.id
                    ? <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    : <RotateCcw className="size-4" aria-hidden="true" />}
                  Restaurer
                </Button>
              )}
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Fermer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
