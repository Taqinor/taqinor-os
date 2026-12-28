import { useEffect, useState, useMemo, useRef } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Plus, Upload, Download, Truck, Calculator, Wallet, AlertTriangle, Archive,
  PackageOpen, Pencil, Trash2, RotateCcw, Package, QrCode, ScanLine, LineChart,
  PackageX,
} from 'lucide-react'
import {
  fetchProduits,
  fetchProduitsArchived,
  fetchCategories,
  updateProduit,
  deleteProduit,
  unarchiveProduit,
  forceDeleteArchivedProduit,
} from '../../features/stock/store/stockSlice'
import ProduitForm from './ProduitForm'
import ProduitDetail, { RebutModal } from './ProduitDetail'
import usePeutEcrireStock from './usePeutEcrireStock'
import { CatalogueTable } from './CatalogueTable'
import PretDevisCi from './PretDevisCi'
import { usePanneauParDefaut } from '../../features/stock/panneauParDefaut'  // D-ACAL-169
import PilotageStock from './PilotageStock'
import BulkProductBar from './BulkProductBar'
import ExcelImport from '../../components/ExcelImport'
import stockApi from '../../api/stockApi'
import fetchAllPages from '../../utils/fetchAllPages'
import api from '../../api/axios'
import { formatNumber, formatMAD } from '../../lib/format'
import { toggleId, pruneSelection, bulkResultMessage } from '../../features/crm/bulk'
import {
  groupCatalogue, searchCatalogue, sansPrix, severiteStock, SEV_OK,
} from '../../features/stock/catalogue'
import { validateTransfert, totalVentile, quantiteEmplacement, produitDansEmplacement } from '../../features/stock/emplacements'
import { normalizeCode, isValidCode, resolveTarget } from '../../features/stock/labels'
import BarcodeScanner from '../../features/pwa/BarcodeScanner'
import { toastError, toastSuccess, toastWithUndo } from '../../lib/toast'
import { idChampFiche } from './pvondFicheTechnique.js'
import { openPdfInGesture } from '../../utils/pdfBlob'
import { downloadBlobInGesture } from '../../utils/downloadBlob'
import { useCanCreateProduit, useHasPermission, useIsAdmin, useIsAdminOrResponsable } from '../../hooks/useHasPermission'
import { usePermissionAchats, useVoitPrixVente } from '../../features/stock/useVoitPrixAchat'
import {
  Button, Badge, Input, Spinner, Skeleton, Dialog, DialogContent, DialogHeader,
  DialogTitle, DialogDescription, DialogFooter, AlertDialog, EmptyState,
  DataTable, Progress, Select, SelectTrigger, SelectValue, SelectContent,
  SelectItem, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem,
} from '../../ui'
import DialogueSuppressionDefinitive from './DialogueSuppressionDefinitive'
import { MoreHorizontal } from 'lucide-react'
import { useServerSavedViews } from '../../features/uxviews/useServerSavedViews'
import ViewsManagerPopover from '../../features/uxviews/ViewsManagerPopover'
// ODY17 — identité de cockpit VX15 (bandeau KPI d'app), posée AU-DESSUS de
// l'en-tête de liste existant (inchangé — il porte déjà les actions rapides).
import { ModuleHero, ModuleDashboard } from '../../ui/module'
// APX24 — en-tête UNIQUE de l'app (VX28) + accent de la famille inventaire :
// les 15 écrans Stock parlaient chacun leur propre idiome d'en-tête.
import { PageHeader } from '../../ui/PageHeader'
import { INVENTAIRE_ACCENT } from '../../features/stock/inventaireAccent'
// EZ16 — message d'erreur FRANÇAIS, jamais du JSON brut.
import { frenchError } from '../../lib/frenchError'
import { useServerFieldErrors } from '../../hooks/useServerFieldErrors'
// ASTK231 — confirmations par l'AlertDialog commune (aucune boîte native).
import { useConfirmation } from '../../features/stock/useConfirmation'

// WIR21 — vues sauvegardées côté serveur (apps.uxviews.SavedView, NTUX1/2).
const SL_ECRAN = 'stock.produits'

const fmtNum2 = (n) => formatNumber(n, { decimals: 2 })

// Suggestion de quantité à commander pour un produit en stock bas :
// vise un réassort à 2× le seuil d'alerte, jamais négative.
const suggestionCommande = (p) => {
  const seuil = Number(p.seuil_alerte) || 0
  const stock = Number(p.quantite_stock) || 0
  return Math.max(seuil * 2 - stock, 0)
}

// Petit tableau interne stylé (lecture seule) — utilisé dans les modals.
// overflow-x-auto : défile horizontalement sur mobile sans casser la mise en page.
function MiniTable({ head, children, className = '' }) {
  return (
    <div className={`overflow-x-auto rounded-lg border border-border ${className}`}>
      <table className="w-full min-w-[28rem] text-sm">
        <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
          <tr>{head.map((h, i) => <th key={i} className="px-3 py-2 text-left font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

// ── N16 — Inventaire physique : comptage par produit → ajustement de stock ──
// ASTK209 — même message que le serveur (apply_inventory_count).
const QTE_ENTIERE_ATTENDUE = 'Quantité entière ≥ 0 attendue.'
function InventaireModal({ produits, onClose, onDone }) {
  const [motif, setMotif] = useState('')
  const [counts, setCounts] = useState({}) // { produitId: '12' }
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  // ASTK209 — erreur par produit, affichée SOUS son champ « Compté ».
  const [ligneErrors, setLigneErrors] = useState({})
  const [recherche, setRecherche] = useState('')
  const allRows = (produits ?? []).filter((p) => !p.is_archived)
  // Recherche interne (grand catalogue) sur nom/SKU.
  const rows = recherche.trim()
    ? searchCatalogue(allRows, recherche)
    : allRows

  const submit = async () => {
    // On collecte sur TOUT le catalogue (les comptages saisis avant un filtre
    // de recherche ne doivent pas être perdus).
    // ASTK209 (MVT-22) — plus de parseInt muet : 7.5 n'est plus tronqué en
    // 7, un négatif n'est plus écarté en silence. Toute saisie non entière
    // ou négative est signalée sous SON champ et RIEN n'est envoyé.
    const saisies = allRows.filter((p) => counts[p.id] !== undefined && counts[p.id] !== '')
    const erreurs = {}
    const lignes = saisies.map((p) => {
      const n = Number(counts[p.id])
      if (!Number.isInteger(n) || n < 0) erreurs[p.id] = QTE_ENTIERE_ATTENDUE
      return { produit: p.id, quantite_comptee: n }
    })
    setLigneErrors(erreurs)
    if (Object.keys(erreurs).length > 0) {
      setError('Corrigez les quantités signalées : rien n\'a été enregistré.')
      return
    }
    if (lignes.length === 0) { setError('Saisissez au moins un comptage.'); return }
    setSaving(true); setError(null)
    try {
      const r = await stockApi.inventaire({ motif, lignes })
      onDone?.(r.data)
      onClose()
    } catch (err) {
      // 400 serveur (lignes indexées par position → messages) → sous le champ du produit.
      const parIndex = err.response?.data?.lignes
      if (parIndex && typeof parIndex === 'object' && !Array.isArray(parIndex)) {
        const parProduit = {}
        for (const [i, msgs] of Object.entries(parIndex)) {
          const ligne = lignes[Number(i)]
          if (ligne) parProduit[ligne.produit] = Array.isArray(msgs) ? msgs[0] : String(msgs)
        }
        setLigneErrors(parProduit)
        setError('Corrigez les quantités signalées : rien n\'a été enregistré.')
      } else {
        setError(err.response?.data?.detail ?? "Échec de l'inventaire.")
      }
    } finally { setSaving(false) }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Inventaire physique</DialogTitle>
          <DialogDescription>
            Saisissez la quantité comptée ; seuls les écarts sont ajustés (mouvement
            « Ajustement » audité). Laissez vide pour ne pas toucher un produit.
          </DialogDescription>
        </DialogHeader>

        {/* STKCAT14 — périmètre explicite : ce comptage porte sur le catalogue
            actif affiché derrière (rail/recherche/filtres), jamais
            silencieusement « tout le catalogue ». */}
        <p className="text-xs text-muted-foreground">
          Périmètre : {allRows.length} produit{allRows.length !== 1 ? 's' : ''} du catalogue actuellement affiché.
        </p>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium" htmlFor="inv-motif">Motif (optionnel)</label>
          <Input id="inv-motif" value={motif} onChange={(e) => setMotif(e.target.value)}
                 placeholder="Ex. comptage annuel" />
        </div>

        <Input type="search" leading={<Package className="size-4" />}
               placeholder="Filtrer les produits à compter…"
               value={recherche} onChange={(e) => setRecherche(e.target.value)} />

        <div className="max-h-80 overflow-auto">
          <MiniTable head={['Produit', 'SKU', 'Stock actuel', 'Compté', 'Écart']}>
            {rows.map((p) => {
              const saisie = counts[p.id]
              const compte = saisie === undefined || saisie === '' ? null : Number(saisie)
              const delta = compte === null || !Number.isInteger(compte) ? null : compte - p.quantite_stock
              const ligneError = ligneErrors[p.id]
              return (
                <tr key={p.id} className="border-t border-border">
                  <td className="px-3 py-2">{p.nom}</td>
                  <td className="px-3 py-2 font-mono text-xs">{p.sku ?? '—'}</td>
                  <td className="px-3 py-2 tabular-nums">{p.quantite_stock}</td>
                  <td className="px-3 py-2">
                    <Input type="number" min="0" step="any" inputMode="numeric" className="h-9 w-24"
                           aria-label={`Compté — ${p.nom}`}
                           aria-invalid={ligneError ? true : undefined}
                           aria-describedby={ligneError ? `inv-err-${p.id}` : undefined}
                           invalid={!!ligneError}
                           value={counts[p.id] ?? ''}
                           placeholder={String(p.quantite_stock)}
                           onChange={(e) => {
                             setCounts((c) => ({ ...c, [p.id]: e.target.value }))
                             setLigneErrors((errs) => {
                               const reste = { ...errs }
                               delete reste[p.id]
                               return reste
                             })
                           }} />
                    {ligneError && (
                      <p id={`inv-err-${p.id}`} className="mt-1 text-xs text-destructive">{ligneError}</p>
                    )}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {delta === null
                      ? <span className="text-muted-foreground">—</span>
                      : (
                        <span className={delta > 0 ? 'text-success' : delta < 0 ? 'text-destructive' : 'text-muted-foreground'}>
                          {delta > 0 ? '+' : ''}{delta}
                        </span>
                      )}
                  </td>
                </tr>
              )
            })}
          </MiniTable>
        </div>
        {error && (
          <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
        )}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>Annuler</Button>
          <Button type="button" loading={saving} onClick={submit}>
            {saving ? 'Enregistrement…' : "Valider l'inventaire"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── N18 — Valorisation du stock par emplacement (coût moyen d'achat, INTERNE) ──
function ValorisationModal({ onClose }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [exporting, setExporting] = useState(false)
  useEffect(() => {
    stockApi.valorisation()
      .then((r) => setData(r.data))
      .catch(() => setError('Échec du chargement de la valorisation.'))
  }, [])
  const isEmpty = data && (!data.lignes || data.lignes.length === 0)
  const sourceLabel = (s) => (s === 'achats' ? 'Achats reçus' : s === 'catalogue' ? 'Prix catalogue' : '—')
  // Export Excel (admin/INTERNE — coûts jamais client-facing).
  const exportXlsx = async () => {
    const pending = downloadBlobInGesture()
    setExporting(true)
    try {
      // PACT5 — l'action vit sur le ViewSet des PRODUITS (`/stock/produits/`) :
      // `/stock/valorisation-xlsx/` n'a jamais existe, ce bouton etait mort.
      const res = await api.get('/stock/produits/valorisation-xlsx/', { responseType: 'blob' })
      pending.deliver(new Blob([res.data]), 'valorisation.xlsx')
    } catch { setError('Export indisponible.') } finally { setExporting(false) }
  }
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Valorisation du stock par emplacement</DialogTitle>
          <DialogDescription>
            Valeur au coût moyen d&apos;achat (historique des réceptions, sinon prix
            d&apos;achat catalogue). Donnée interne — jamais sur un document client.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
        )}
        {!data && !error && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner /> Chargement…</div>
        )}
        {isEmpty && (
          <EmptyState icon={Wallet} title="Aucun stock à valoriser"
                      description="Aucune quantité en stock à valoriser pour le moment." />
        )}
        {data && !isEmpty && (
          <>
            <MiniTable head={['Emplacement', 'Quantité', 'Valeur']}>
              {data.par_emplacement.map((t) => (
                <tr key={t.emplacement_id} className="border-t border-border">
                  <td className="px-3 py-2">{t.emplacement_nom}{t.is_principal ? ' (principal)' : ''}</td>
                  <td className="px-3 py-2 tabular-nums">{t.quantite}</td>
                  <td className="px-3 py-2 tabular-nums">{fmtNum2(t.valeur)} DH</td>
                </tr>
              ))}
              <tr className="border-t-2 border-border bg-muted/40">
                <td className="px-3 py-2 font-semibold">Total</td>
                <td className="px-3 py-2" />
                <td className="px-3 py-2 font-semibold tabular-nums">{fmtNum2(data.total)} DH</td>
              </tr>
            </MiniTable>
            <div className="max-h-80 overflow-auto">
              <MiniTable head={['Produit', 'Emplacement', 'Qté', 'Coût moyen', 'Source', 'Valeur']}>
                {data.lignes.map((l, i) => (
                  <tr key={`${l.produit_id}-${l.emplacement_nom}-${i}`} className="border-t border-border">
                    <td className="px-3 py-2">{l.designation}</td>
                    <td className="px-3 py-2">{l.emplacement_nom}</td>
                    <td className="px-3 py-2 tabular-nums">{l.quantite}</td>
                    <td className="px-3 py-2 tabular-nums">{fmtNum2(l.cout_moyen)} DH</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">{sourceLabel(l.source)}</td>
                    <td className="px-3 py-2 tabular-nums">{fmtNum2(l.valeur)} DH</td>
                  </tr>
                ))}
              </MiniTable>
            </div>
          </>
        )}

        <DialogFooter>
          {data && !isEmpty && (
            <Button type="button" variant="outline" loading={exporting} onClick={exportXlsx}>
              <Download /> Exporter Excel
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose}>Fermer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── WIR221/XSTK10 — rapport « Pertes de la période » (admin, agrégé par
// motif) : au coût moyen, jamais un document client. ──────────────────────
function PertesModal({ onClose }) {
  const [dateDebut, setDateDebut] = useState('')
  const [dateFin, setDateFin] = useState('')
  const [rapport, setRapport] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const generer = async () => {
    setBusy(true); setError(null)
    try {
      const r = await stockApi.getRapportPertes({
        date_debut: dateDebut || undefined, date_fin: dateFin || undefined,
      })
      setRapport(r.data ?? [])
    } catch {
      setError('Le rapport a échoué.')
    } finally { setBusy(false) }
  }

  const valeurTotale = (rapport ?? []).reduce((s, r) => s + (Number(r.valeur_totale) || 0), 0)

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Pertes de la période</DialogTitle>
          <DialogDescription>
            Quantités et valeur (au coût moyen) mises au rebut, par produit et par
            motif. Donnée interne, jamais un document client.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className="text-xs font-medium" htmlFor="pertes-debut">Du</label>
            <Input id="pertes-debut" type="date" className="h-9" value={dateDebut}
                   onChange={(e) => setDateDebut(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium" htmlFor="pertes-fin">Au</label>
            <Input id="pertes-fin" type="date" className="h-9" value={dateFin}
                   onChange={(e) => setDateFin(e.target.value)} />
          </div>
          <Button type="button" loading={busy} onClick={generer}>{busy ? '…' : 'Générer'}</Button>
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
        )}

        {rapport !== null && (
          rapport.length === 0 ? (
            <EmptyState icon={AlertTriangle} title="Aucune perte sur cette période"
                        description="Aucun produit mis au rebut sur la période choisie." />
          ) : (
            <>
              <MiniTable head={['Produit', 'Quantité', 'Valeur', 'Motifs']}>
                {rapport.map((r) => (
                  <tr key={r.produit_id} className="border-t border-border">
                    <td className="px-3 py-2">{r.produit_nom}</td>
                    <td className="px-3 py-2 tabular-nums">{r.quantite_totale}</td>
                    <td className="px-3 py-2 tabular-nums">{fmtNum2(r.valeur_totale)} DH</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {Object.entries(r.par_motif ?? {}).map(([m, v]) => `${m} (${v.quantite})`).join(', ')}
                    </td>
                  </tr>
                ))}
                <tr className="border-t-2 border-border bg-muted/40">
                  <td className="px-3 py-2 font-semibold">Total</td>
                  <td className="px-3 py-2" />
                  <td className="px-3 py-2 font-semibold tabular-nums">{fmtNum2(valeurTotale)} DH</td>
                  <td className="px-3 py-2" />
                </tr>
              </MiniTable>
            </>
          )
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Fermer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── N15 — Transfert de stock entre emplacements (dépôt principal / camionnette) ──
// Le total du produit ne change jamais : un transfert ne fait que déplacer la
// quantité d'un emplacement vers un autre. Gestion d'emplacements inline (admin).
function TransfertModal({ produits, isAdmin, onClose, onDone }) {
  const [emplacements, setEmplacements] = useState([])
  const [produitId, setProduitId] = useState('')
  const [breakdown, setBreakdown] = useState([])
  const [source, setSource] = useState('')
  const [destination, setDestination] = useState('')
  const [quantite, setQuantite] = useState('')
  const [note, setNote] = useState('')
  const [transferts, setTransferts] = useState([])
  const [transfertsTotal, setTransfertsTotal] = useState(null)
  const [newEmp, setNewEmp] = useState('')
  const [error, setError] = useState(null)
  // AERR84 — refus serveur par champ (quantité sous « Quantité », le reste dans l'alerte).
  const { errors: refus, setErrors: setRefus, setFromResponse } = useServerFieldErrors()
  const [saving, setSaving] = useState(false)
  const cleTransfert = useRef(null)  // ACNC22 — clé gardée entre deux clics, neuve après un succès
  // WR4 / FG62 — suggestions de réappro par emplacement (admin).
  const [suggestions, setSuggestions] = useState([])
  const rows = (produits ?? []).filter((p) => !p.is_archived)

  // setState arrive dans les callbacks .then (jamais synchrone dans l'effet).
  const loadEmplacements = () => fetchAllPages((page, { page_size: pageSize } = {}) =>
    stockApi.getEmplacements({ page, page_size: pageSize }).then((r) => r.data))
    .then((rows) => setEmplacements((Array.isArray(rows) ? rows : (rows?.results ?? [])))).catch(() => {})
  // ENF15 — page 1 VOULUE (les 8 plus récents) : demandée au serveur, total affiché.
  const loadTransferts = () => stockApi.getTransferts({ ordering: '-date', page: 1, page_size: 8 })
    .then((r) => {
      setTransferts((r.data?.results ?? r.data ?? []).slice(0, 8))
      setTransfertsTotal(r.data?.count ?? null)
    })
    .catch(() => {})
  const loadSuggestions = () => {
    if (!isAdmin) return
    stockApi.suggestionsReapproEmplacement()
      .then((r) => setSuggestions(r.data ?? [])).catch(() => {})
  }
  useEffect(() => { loadEmplacements(); loadTransferts(); loadSuggestions() }, []) // eslint-disable-line react-hooks/exhaustive-deps -- chargement initial des emplacements, transferts et suggestions au montage uniquement (D-ENF22)

  const loadBreakdown = (pid) => {
    if (!pid) { setBreakdown([]); return Promise.resolve() }
    return stockApi.getProduitEmplacements(pid)
      .then((r) => setBreakdown(r.data ?? [])).catch(() => {})
  }
  const onPickProduit = (pid) => { setProduitId(pid); setError(null); loadBreakdown(pid) }

  const submit = async () => {
    const msg = validateTransfert({ breakdown, source, destination, quantite })
    if (!produitId) { setError('Choisissez un produit.'); return }
    if (msg) { setError(msg); return }
    setSaving(true); setError(null); setRefus({})
    try {
      // AAPV74 (rejeu 08/11) — les Select rendent des chaînes ; le corps du
      // transfert exige des identifiants ENTIERS (garde stricte côté serveur).
      cleTransfert.current ??= globalThis.crypto?.randomUUID?.() ?? `tr-${Date.now()}-${Math.random()}`
      await stockApi.createTransfert({
        produit: Number(produitId), source: Number(source), destination: Number(destination),
        quantite: parseInt(quantite, 10), note,
      }, { idempotencyKey: cleTransfert.current })
      cleTransfert.current = null
      await loadBreakdown(produitId)
      await loadTransferts()
      setQuantite(''); setNote('')
      onDone?.()
    } catch (err) {
      // Réponse perdue ou transfert encore en vol : relire le stock (même clé au prochain clic).
      if (!err?.response || err.response.data?.code === 'idempotency_en_cours') { loadBreakdown(produitId); loadTransferts() }
      setFromResponse(err?.response?.data, { fallback: frenchError(err, 'Le transfert a été refusé.') })
    } finally { setSaving(false) }
  }

  const addEmplacement = async () => {
    const nom = newEmp.trim()
    if (!nom) return
    try {
      await stockApi.saveEmplacement(null, { nom })
      setNewEmp('')
      await loadEmplacements()
    } catch (err) {
      setError(frenchError(err, "L'emplacement n'a pas pu être ajouté."))
    }
  }
  const removeEmplacement = async (id) => {
    try { await stockApi.deleteEmplacement(id); await loadEmplacements() }
    catch (err) { setError(messageSuppressionEmplacement(err)) }
  }

  const empOptions = emplacements.filter((e) => !e.archived)
  // Quantité disponible à la source (plafonne et guide la saisie — N15).
  const dispoSource = quantiteEmplacement(breakdown, source)

  // Améliore le message FR si une suppression d'emplacement échoue (409).
  const messageSuppressionEmplacement = (err) => {
    const detail = err.response?.data?.detail
    if (err.response?.status === 409 || /stock|transf/i.test(detail || '')) {
      return detail || 'Cet emplacement détient du stock — transférez-le d\'abord.'
    }
    return detail || 'Suppression impossible.'
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Transférer du stock entre emplacements</DialogTitle>
          <DialogDescription>
            Déplacez une quantité d&apos;un emplacement à un autre (ex. dépôt principal →
            camionnette). Le stock total du produit ne change pas — seule la
            répartition change.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium" htmlFor="tr-produit">Produit</label>
          <Select value={produitId || '__none'} onValueChange={(v) => onPickProduit(v === '__none' ? '' : v)}>
            <SelectTrigger id="tr-produit"><SelectValue placeholder="— Choisir un produit —" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">— Choisir un produit —</SelectItem>
              {rows.map((p) => (
                <SelectItem key={p.id} value={String(p.id)}>
                  {p.nom}{p.sku ? ` (${p.sku})` : ''} — stock {p.quantite_stock}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {produitId && (
          <MiniTable head={['Emplacement', 'Quantité']}>
            {breakdown.map((b) => (
              <tr key={b.emplacement_id} className="border-t border-border">
                <td className="px-3 py-2">{b.emplacement_nom}{b.is_principal ? ' (principal)' : ''}</td>
                <td className="px-3 py-2 tabular-nums">{b.quantite}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-border bg-muted/40">
              <td className="px-3 py-2 font-semibold">Total</td>
              <td className="px-3 py-2 font-semibold tabular-nums">{totalVentile(breakdown)}</td>
            </tr>
          </MiniTable>
        )}

        <div className="flex flex-wrap gap-2">
          <div className="min-w-40 flex-1 flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="tr-src">De</label>
            <Select value={source || '__none'} onValueChange={(v) => setSource(v === '__none' ? '' : v)}>
              <SelectTrigger id="tr-src"><SelectValue placeholder="— Source —" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">— Source —</SelectItem>
                {empOptions.map((e) => <SelectItem key={e.id} value={String(e.id)}>{e.nom}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-40 flex-1 flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="tr-dst">Vers</label>
            <Select value={destination || '__none'} onValueChange={(v) => setDestination(v === '__none' ? '' : v)}>
              <SelectTrigger id="tr-dst"><SelectValue placeholder="— Destination —" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">— Destination —</SelectItem>
                {empOptions.map((e) => <SelectItem key={e.id} value={String(e.id)}>{e.nom}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="w-28 flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="tr-qte">Quantité</label>
            <Input id="tr-qte" type="number" min="1" max={dispoSource || undefined} inputMode="numeric"
                   value={quantite} onChange={(e) => setQuantite(e.target.value)} />
            {source && (
              <span className="text-xs text-muted-foreground">dispo : {dispoSource}</span>
            )}
            {refus.quantite && <span role="alert" className="text-xs text-destructive">{refus.quantite}</span>}
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium" htmlFor="tr-note">Note (optionnel)</label>
          <Input id="tr-note" value={note} onChange={(e) => setNote(e.target.value)}
                 placeholder="Ex. chargement chantier Casablanca" />
        </div>

        {(error || Object.keys(refus).some((k) => k !== 'quantite')) && (
          <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {error || Object.entries(refus).filter(([k]) => k !== 'quantite').map(([, m]) => m).join(' ')}
          </div>
        )}

        <div className="flex justify-end">
          <Button type="button" loading={saving} onClick={submit}>
            {saving ? 'Transfert…' : 'Transférer'}
          </Button>
        </div>

        {isAdmin && suggestions.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <h4 className="text-sm font-semibold">Réapprovisionnement par emplacement</h4>
            <p className="text-xs text-muted-foreground">
              Emplacements sous leur seuil minimal — transfert suggéré depuis le dépôt principal.
            </p>
            <div className="max-h-48 overflow-auto">
              <MiniTable head={['Produit', 'Emplacement', 'Qté', 'Seuil min', 'À transférer', 'Depuis']}>
                {suggestions.map((s, i) => (
                  <tr key={`${s.produit_id}-${s.emplacement_id}-${i}`} className="border-t border-border">
                    <td className="px-3 py-2">{s.produit_nom}</td>
                    <td className="px-3 py-2">{s.emplacement_nom}</td>
                    <td className="px-3 py-2 tabular-nums">{s.quantite_actuelle}</td>
                    <td className="px-3 py-2 tabular-nums">{s.seuil_min}</td>
                    <td className="px-3 py-2 font-semibold tabular-nums">{s.qte_suggere_transfert}</td>
                    <td className="px-3 py-2">{s.source_nom ?? <span className="text-muted-foreground">—</span>}</td>
                  </tr>
                ))}
              </MiniTable>
            </div>
          </div>
        )}

        {transferts.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <h4 className="text-sm font-semibold">
              Derniers transferts
              {transfertsTotal > transferts.length && ` (${transferts.length} sur ${transfertsTotal})`}
            </h4>
            <div className="max-h-44 overflow-auto">
              <MiniTable head={['Produit', 'De → Vers', 'Qté']}>
                {transferts.map((t) => (
                  <tr key={t.id} className="border-t border-border">
                    <td className="px-3 py-2">{t.produit_nom}</td>
                    <td className="px-3 py-2">{t.source_nom} → {t.destination_nom}</td>
                    <td className="px-3 py-2 tabular-nums">{t.quantite}</td>
                  </tr>
                ))}
              </MiniTable>
            </div>
          </div>
        )}

        {isAdmin && (
          <details className="rounded-lg border border-border p-3">
            <summary className="cursor-pointer text-sm font-medium">Gérer les emplacements</summary>
            <div className="mt-2 flex gap-2">
              <Input value={newEmp} onChange={(e) => setNewEmp(e.target.value)}
                     placeholder="Nouvel emplacement (ex. Camionnette 2)" />
              <Button type="button" variant="outline" onClick={addEmplacement}>Ajouter</Button>
            </div>
            <ul className="mt-2 flex flex-col">
              {emplacements.map((e) => (
                <li key={e.id} className="flex items-center justify-between py-1 text-sm">
                  <span>{e.nom}{e.is_principal ? ' (principal)' : ''}</span>
                  {!e.is_principal && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => removeEmplacement(e.id)}>
                      Supprimer
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </details>
        )}
      </DialogContent>
    </Dialog>
  )
}


// ── Confirmation suppression définitive (AlertDialog + saisie de confirmation) ──
function ForceDeleteModal({ produit, onCancel, onConfirm, loading }) {
  const fmtDate = (iso) => {
    if (!iso) return '—'
    return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
  }

  return (
    <DialogueSuppressionDefinitive
      description={(
        <>
          Cette action supprimera le produit et tout son historique de mouvements.
          Elle est <strong>irréversible</strong>.
        </>
      )}
      resume={(
        <>
          <div><span className="inline-block min-w-32 text-muted-foreground">Produit</span><strong>{produit.nom}</strong></div>
          <div><span className="inline-block min-w-32 text-muted-foreground">SKU / Référence</span><code className="rounded bg-muted px-1.5 py-0.5">{produit.sku || '—'}</code></div>
          <div><span className="inline-block min-w-32 text-muted-foreground">Créé le</span>{fmtDate(produit.date_creation)}</div>
          {produit.nb_mouvements != null && (
            <div>
              <span className="inline-block min-w-32 text-muted-foreground">Mouvements</span>
              {produit.nb_mouvements} mouvement{produit.nb_mouvements !== 1 ? 's' : ''}
              {produit.premiere_date_mouvement && (
                <span className="text-muted-foreground"> ({fmtDate(produit.premiere_date_mouvement)} → {fmtDate(produit.derniere_date_mouvement)})</span>
              )}
            </div>
          )}
        </>
      )}
      expected={produit.sku || produit.nom} idChamp="fd-confirm" loading={loading}
      onCancel={onCancel} onConfirm={() => onConfirm(produit)} />
  )
}

// ── Page principale ────────────────────────────────────────────────────────
// Stock L5 — trois lignes de « Plus » mènent à un geste de cette liste : on le dit en une phrase.
const MODE_D_EMPLOI = {
  export: 'Pour exporter : « Exporter », au-dessus de la liste des produits.',
  etiquettes: 'Pour imprimer des étiquettes : cochez les articles dans la liste, puis « Étiquettes ».',
  fiches: 'Ces articles n’ont pas de prix de vente : complétez leur fiche avant un devis.',
  saisons: 'Pour régler un seuil selon le mois : ouvrez la fiche d’un article.',
}

export default function StockList() {
  const [confirmer, dialogueConfirmation] = useConfirmation()
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { produits, produitsArchived, categories, loading, error } = useSelector(s => s.stock)
  // ARC47 — gating via le hook partagé (plus de lecture directe de state.auth
  // pour un droit). Rôle fin (ex. « Commerciale » lecture seule) : les
  // permissions priment ; comptes hérités sans rôle fin : repli par palier.
  // Les deux hooks sont appelés inconditionnellement (règle des hooks) ;
  // `hasFinePermissions` (présence de codes ERP, PAS un droit) choisit ensuite
  // la branche — sémantique identique à l'ancien ternaire.
  const hasFinePermissions = useSelector(s => (s.auth.permissions || []).length > 0)
  const canWriteViaPerm = useHasPermission('stock_modifier')
  const canWriteViaRole = useIsAdminOrResponsable()
  const canWrite = hasFinePermissions ? canWriteViaPerm : canWriteViaRole
  // ADRG24 — l'export serveur de la sélection exige `stock_export` (ASEC70).
  const canExportViaPerm = useHasPermission('stock_export')
  const canExport = hasFinePermissions ? canExportViaPerm : canWriteViaRole
  // ASTK21 (D-ASTK-3) — édition en place du prix de vente du catalogue.
  const canEditPrix = usePermissionAchats('catalogue_prix_modifier')
  // D-ACAL-169 — LE panneau par défaut de la société (ligne en tête du catalogue).
  const [panneauParDefaut, relirePanneauParDefaut] = usePanneauParDefaut()
  // D-ACAL-152 — sans « voir les prix de vente » (Technicien, Technicien
  // responsable), le serveur ne sert aucun prix de vente : colonnes, filtre
  // « Sans prix », jauge et compteur de prix ne sont pas rendus.
  const voitPrixVente = useVoitPrixVente([...(produits ?? []), ...(produitsArchived ?? [])])
  const canDelete = useIsAdmin()
  // ADRG106 — « Supprimer » suit la route (PeutSupprimerStock) : administrateur ou `stock_supprimer`.
  const peutSupprimer = useHasPermission('stock_supprimer') || canDelete
  const peutMouvement = usePeutEcrireStock('stock_magasin')  // ADRG107 — « Mettre au rebut » suit sa route
  const peutTransferer = usePeutEcrireStock('stock_magasin')  // ASTK283 — « Transférer » aussi
  // QG5 — la CRÉATION de produit est restreinte à Directeur + Commercial
  // responsable (UX miroir de la garde backend QG4) ; canWrite reste pour la
  // modification/l'import, séparés de la création.
  const canCreateProduit = useCanCreateProduit()

  // Stock L5 — `/stock/catalogue?ouvrir=<outil>` : les outils rangés sous « Plus » s'ouvrent directement.
  const [searchParams] = useSearchParams()
  const outil = searchParams.get('ouvrir')

  const [search, setSearch]           = useState('')
  const [showForm, setShowForm]       = useState(false)
  const [editProduit, setEditProduit] = useState(null)
  const [champInitial, setChampInitial] = useState(null) // CCAT12
  // ZPUR10/ZSTK3 — fiche produit (quantité en commande + prévisionnel).
  const [detailProduit, setDetailProduit] = useState(null)
  const [filterLow, setFilterLow]     = useState(false)
  const [filterNoPrice, setFilterNoPrice] = useState(outil === 'fiches')  // produits sans prix de vente
  const [filterNoSku, setFilterNoSku]     = useState(false)  // produits sans SKU
  const [filterMarque, setFilterMarque]   = useState('')     // '' = toutes les marques
  const [filterEmplacement, setFilterEmplacement] = useState('') // '' = tous les emplacements
  const [emplacementsList, setEmplacementsList]   = useState([])
  // STKCAT14 — liste d'ids de catégorie ([] = tout le catalogue, [id] = une
  // catégorie, [null] = facette « Sans catégorie »). Remplace l'ancien
  // `activeCat` (nom, jamais appliqué au filtre depuis la régression 851e1e3c).
  const [activeCatIds, setActiveCatIds] = useState([])
  const [showArchived, setShowArchived]   = useState(outil === 'archives' && canDelete)
  // WIR21 — vues sauvegardées côté serveur (remplace le localStorage FG11 :
  // vues EQUIPE désormais visibles par l'équipe, cf. ViewsManagerPopover).
  const { createView: createStockView } = useServerSavedViews(SL_ECRAN)
  const saveCurrentStockView = () => {
    const name = window.prompt('Nom de la vue enregistrée :')
    const trimmed = (name || '').trim()
    if (!trimmed) return
    createStockView({
      nom: trimmed,
      configuration: { search, activeCatIds, filterMarque, filterEmplacement, filterLow, filterNoPrice, filterNoSku },
      visibilite: 'PERSONNELLE',
    }).catch(() => toastError('Enregistrement de la vue impossible.'))
  }
  // STKCAT14 — une vue enregistrée AVANT ce changement porte l'ancien champ
  // `activeCat` (nom de catégorie, string) : migré en id à la lecture via le
  // référentiel `categories` (toujours chargé, contrairement à `allGroups` qui
  // ne connaît que les catégories ayant au moins un produit actif). Un nom
  // inconnu (catégorie renommée/supprimée depuis) est IGNORÉ — on ne force
  // jamais un filtre cassé, le rail garde sa sélection courante.
  const applyStockView = (configuration) => {
    const s = configuration || {}
    if (s.search !== undefined) setSearch(s.search)
    if (s.activeCatIds !== undefined) {
      setActiveCatIds(Array.isArray(s.activeCatIds) ? s.activeCatIds : [])
    } else if (s.activeCat !== undefined) {
      if (!s.activeCat) {
        setActiveCatIds([])
      } else {
        const found = categories.find((c) => c.nom === s.activeCat)
        if (found) setActiveCatIds([found.id])
        // nom inconnu : ignoré, le filtre courant n'est pas touché.
      }
    }
    if (s.filterMarque !== undefined) setFilterMarque(s.filterMarque)
    if (s.filterEmplacement !== undefined) setFilterEmplacement(s.filterEmplacement)
    if (s.filterLow !== undefined) setFilterLow(s.filterLow)
    if (s.filterNoPrice !== undefined) setFilterNoPrice(s.filterNoPrice)
    if (s.filterNoSku !== undefined) setFilterNoSku(s.filterNoSku)
  }
  const [archiveNotif, setArchiveNotif]   = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [deleting, setDeleting]           = useState(false)
  // Multi-sélection + édition en masse (T8).
  const [selected, setSelected]   = useState(() => new Set())
  const [marquesList, setMarques] = useState([])
  const [bulkBusy, setBulkBusy]   = useState(false)
  const [bulkMsg, setBulkMsg]     = useState(null)
  const [showImport, setShowImport] = useState(outil === 'import' && canWrite)
  const [showInventaire, setShowInventaire] = useState(false)
  const [invMsg, setInvMsg] = useState(null)
  const [showTransfert, setShowTransfert] = useState(false)
  const [showValorisation, setShowValorisation] = useState(outil === 'valeur' && canDelete)
  // WIR221/XSTK10 — mise au rebut (produit ciblé depuis la grille) + rapport
  // « Pertes de la période » (admin, agrégé par motif, jamais client-facing).
  const [rebutProduit, setRebutProduit] = useState(null)
  const [showPertes, setShowPertes] = useState(outil === 'pertes' && canDelete)
  // VX33 — panneau « Pilotage stock » (analytics + auto-BCF) : la tour de
  // contrôle du stock, ouverte PAR DÉFAUT (le bouton reste pour la masquer).
  const [showPilotage, setShowPilotage] = useState(!outil || outil === 'pilotage')
  // N20 — étiquettes QR/code-barres + champ de scan (résolution serveur).
  const [labelsBusy, setLabelsBusy]   = useState(false)
  // WIR268/XSTK20 — cartes kanban deux-bacs (réservées à un emplacement précis).
  const [kanbanBusy, setKanbanBusy]   = useState(false)
  // NTMOB20 — raccourci PWA « Scanner un code-barres » : `/stock?scan=1`
  // ouvre directement le panneau de scan (appui long sur l'icône de l'app).
  const [scanOpen, setScanOpen]       = useState(() => searchParams.get('scan') === '1')
  const [scanCode, setScanCode]       = useState('')
  const [scanBusy, setScanBusy]       = useState(false)
  const [camOpen, setCamOpen]         = useState(false) // FG384 — scan caméra
  // PV8 — Map(produit_id → FicheTechnique), chargée UNE fois pour tout le
  // catalogue (jamais un appel par ligne) : alimente le badge de complétude
  // datasheet de CatalogueTable.
  const [fichesTechniques, setFichesTechniques] = useState(() => new Map())

  useEffect(() => {
    dispatch(fetchProduits()); dispatch(fetchCategories())
    const lireTout = (appel) => fetchAllPages((page, { page_size: pageSize } = {}) =>
      appel({ page, page_size: pageSize }).then((r) => r.data))
      .then((rows) => (Array.isArray(rows) ? rows : (rows?.results ?? [])))
    lireTout((params) => stockApi.getMarques(params)).then(setMarques).catch(() => {})
    lireTout((params) => stockApi.getEmplacements(params))
      .then((rows) => setEmplacementsList(rows.filter(e => !e.archived)))
      .catch(() => {})
    lireTout((params) => stockApi.getFichesTechniques(undefined, params))
      .then((rows) => setFichesTechniques(new Map(rows.map((f) => [f.produit, f]))))
      .catch(() => {})
  }, [dispatch])

  // Sélection effective (élague les produits disparus après refetch/filtre).
  const visibleSelected = useMemo(
    () => pruneSelection(selected, (produits ?? []).map(p => p.id)),
    [selected, produits],
  )
  const onToggleSelect = (id) => setSelected(s => toggleId(s, id))
  const clearSelection = () => setSelected(new Set())

  const runBulk = async (action, params = {}) => {
    if (!visibleSelected.size) return
    setBulkBusy(true)
    try {
      const { data } = await stockApi.bulkProduits({ ids: [...visibleSelected], action, ...params })
      setBulkMsg(bulkResultMessage(data))
      dispatch(fetchProduits())
      return true
    } catch (e) {
      setBulkMsg(e?.response?.data?.detail ?? "L'action en masse a échoué.")
      dispatch(fetchProduits())  // ACNC24 — relire les prix après un échec (jamais ré-appliquer à l'aveugle)
      return false
    } finally { setBulkBusy(false) }
  }
  const exportSelection = async () => {
    if (!visibleSelected.size) return
    const pending = downloadBlobInGesture()
    setBulkBusy(true)
    try {
      const res = await stockApi.exportProduitsXlsx([...visibleSelected])
      pending.deliver(new Blob([res.data]), 'produits.xlsx')
    } catch { setBulkMsg('Export indisponible.') } finally { setBulkBusy(false) }
  }
  // N20 — Imprime des étiquettes QR pour la sélection (PDF ; jamais de prix
  // d'achat — l'étiquette ne porte que nom + SKU + jeton PRODUIT:<id>).
  // VX48 — onglet pré-ouvert SYNCHRONE avant l'await (Safari iOS bloque
  // silencieusement un window.open() post-await).
  const printLabels = async () => {
    if (!visibleSelected.size) return
    const pending = openPdfInGesture()
    setLabelsBusy(true)
    try {
      const res = await stockApi.etiquettesProduits([...visibleSelected])
      const blob = new Blob([res.data], { type: 'application/pdf' })
      if (!pending.deliver(blob, 'etiquettes.pdf')) {
        toastError('Ouverture bloquée par le navigateur.')
      }
    } catch { toastError('Génération des étiquettes indisponible.') }
    finally { setLabelsBusy(false) }
  }
  // WIR268/XSTK20 — cartes kanban deux-bacs POUR l'emplacement filtré (le
  // jeton KANBAN:<produit>:<emplacement> n'a de sens que rattaché à un
  // emplacement précis — jamais « tous les emplacements »).
  const printKanban = async () => {
    if (!visibleSelected.size || !filterEmplacement) return
    const pending = openPdfInGesture()
    setKanbanBusy(true)
    try {
      const res = await stockApi.etiquettesKanbanEmplacement(filterEmplacement, [...visibleSelected])
      const blob = new Blob([res.data], { type: 'application/pdf' })
      if (!pending.deliver(blob, 'cartes-kanban.pdf')) {
        toastError('Ouverture bloquée par le navigateur.')
      }
    } catch { toastError('Génération des cartes kanban indisponible.') }
    finally { setKanbanBusy(false) }
  }
  // N20 — Résout un code scanné/saisi (PRODUIT:<id> / SYSTEME:<id>) et navigue
  // vers la fiche correspondante (lecture seule côté serveur).
  const runScan = async (rawCode) => {
    const code = normalizeCode(typeof rawCode === 'string' ? rawCode : scanCode)
    if (!isValidCode(code)) {
      toastError('Code illisible. Attendu : PRODUIT:<id> ou SYSTEME:<id>.')
      return
    }
    setScanBusy(true)
    try {
      const { data } = await stockApi.resolveCode(code)
      const target = resolveTarget(data)
      if (!target) { toastError('Code introuvable.'); return }
      setScanOpen(false); setScanCode('')
      if (target.route === '/stock') {
        // Reste sur le catalogue : on filtre sur le produit résolu.
        setSearch(target.search); setActiveCatIds([]); setFilterLow(false)
        toastSuccess(`Produit trouvé : ${data.label}`)
      } else {
        toastSuccess(`Système trouvé : ${data.label}`)
        navigate(target.route)
      }
    } catch (e) {
      const msg = e?.response?.status === 404
        ? 'Aucun enregistrement pour ce code.'
        : 'Résolution indisponible.'
      toastError(msg)
    } finally { setScanBusy(false) }
  }
  // FG384 — un code détecté par la caméra remplit le champ, ferme la caméra et
  // lance la résolution existante (lecture seule côté serveur).
  const onCameraDetected = (value) => {
    const code = normalizeCode(value)
    setScanCode(code)
    setCamOpen(false)
    if (isValidCode(code)) runScan(code)
    else toastError('Code lu, mais illisible. Attendu : PRODUIT:<id> ou SYSTEME:<id>.')
  }
  useEffect(() => {
    if (!bulkMsg) return undefined
    const t = setTimeout(() => setBulkMsg(null), 8000)
    return () => clearTimeout(t)
  }, [bulkMsg])

  // Édition en place (T4) : PATCH d'UN seul champ produit (prix de vente,
  // quantité, catégorie). Validation serveur ; renvoie la promesse pour
  // qu'InlineEdit restaure la valeur si l'enregistrement échoue.
  const onInlineSave = (p, field, value) =>
    dispatch(updateProduit({ id: p.id, data: { [field]: value } })).unwrap()
  // ASTK33 (C-ASTK-005) — la cellule « Stock » pose un comptage d'inventaire
  // one-shot (niveau compté → mouvement d'ajustement tracé), puis relit le
  // catalogue : la valeur affichée est celle du SERVEUR. Un refus rejette la
  // promesse → la cellule restaure l'ancienne valeur.
  const onAjusterStock = async (p, value) => {
    await stockApi.inventaire({
      motif: 'Correction depuis le catalogue',
      lignes: [{ produit: p.id, quantite_comptee: Number(value) }],
    })
    await dispatch(fetchProduits())
  }

  useEffect(() => {
    if (showArchived) dispatch(fetchProduitsArchived())
  }, [showArchived, dispatch])

  // Catalogue hiérarchisé : la recherche traverse TOUT (nom, SKU, marque,
  // catégorie, spec) ; sans recherche, le rail filtre par catégorie (ID —
  // STKCAT14 : `activeCatIds`, jamais appliqué depuis la régression 851e1e3c).
  const actifs = useMemo(() => produits.filter(p => !p.is_archived), [produits])
  const searching = search.trim().length > 0
  const filtered = useMemo(() => {
    // STKCAT17 — « Stock bas » couvre TOUTE sévérité anormale (rupture
    // COMPRISE), via la même règle que la grille (`severiteStock`) : le
    // drapeau serveur `is_low_stock` est calculé sur `seuil_alerte > 0`, donc
    // un produit à {stock:0, seuil:0} (rupture) n'était jamais compté.
    let list = filterLow ? actifs.filter(p => severiteStock(p) !== SEV_OK) : actifs
    // D-ACAL-152 — prix non servis : une vue enregistrée « Sans prix » ne vide pas la liste.
    if (filterNoPrice && voitPrixVente) list = list.filter(p => sansPrix(p))
    if (filterNoSku) list = list.filter(p => !(p.sku ?? '').trim())
    if (filterMarque) list = list.filter(p => ((p.marque || '').trim() || 'Génériques') === filterMarque)
    if (filterEmplacement) list = list.filter(p => produitDansEmplacement(p, filterEmplacement))
    // Court-circuit : le rail de catégories ne s'applique JAMAIS pendant une
    // recherche — la recherche traverse tout le catalogue, quelle que soit la
    // catégorie active dans le rail.
    if (!searching && activeCatIds.length > 0) {
      list = list.filter(p => activeCatIds.includes(p.categorie?.id ?? null))
    }
    list = searchCatalogue(list, search)
    return list
  }, [actifs, search, searching, filterLow, filterNoPrice, voitPrixVente, filterNoSku, filterMarque, filterEmplacement, activeCatIds])

  // Compteurs des filtres rail (sur le catalogue actif complet).
  const noPriceCount = useMemo(() => actifs.filter(p => sansPrix(p)).length, [actifs])
  const noSkuCount = useMemo(() => actifs.filter(p => !(p.sku ?? '').trim()).length, [actifs])
  // VX33 — jauge « santé catalogue » : % de produits actifs avec prix / SKU
  // renseignés (dérivé des mêmes compteurs, aucun nouvel appel réseau).
  const pctAvecPrix = useMemo(
    () => (actifs.length ? Math.round(((actifs.length - noPriceCount) / actifs.length) * 100) : 100),
    [actifs.length, noPriceCount],
  )
  const pctAvecSku = useMemo(
    () => (actifs.length ? Math.round(((actifs.length - noSkuCount) / actifs.length) * 100) : 100),
    [actifs.length, noSkuCount],
  )
  const toneSante = (pct) => (pct >= 90 ? 'success' : pct >= 60 ? 'warning' : 'danger')
  // Liste des marques présentes (pour le filtre par marque).
  const marquesPresentes = useMemo(() => {
    const set = new Set(actifs.map(p => (p.marque || '').trim() || 'Génériques'))
    return [...set].sort((a, b) => a.localeCompare(b))
  }, [actifs])
  // Export Excel (T9), serveur xlsx (`stockApi.exportProduitsXlsx`). STKCAT26 —
  // délégué au moteur DataTable de CatalogueTable (`onExport`, ci-dessous) :
  // le bouton d'export dupliqué de l'en-tête a disparu (desktop + menu mobile).
  const exportProduitsIds = async (ids) => {
    if (!ids.length) return
    const pending = downloadBlobInGesture()
    try {
      const res = await stockApi.exportProduitsXlsx(ids)
      pending.deliver(new Blob([res.data]), 'produits.xlsx')
    } catch { toastError('Export indisponible.') }
  }
  const exportCatalogueTable = (rows) => exportProduitsIds((rows ?? []).map(p => p.id))
  // Rail de catégories (catalogue actif complet) — pilote le filtre `activeCatIds`.
  const allGroups = useMemo(() => groupCatalogue(actifs), [actifs])

  // STKCAT17 — même règle que le filtre ci-dessus (severiteStock !== OK,
  // rupture comprise à seuil 0) : le badge « Stock bas » du header comptait
  // moins que ce que la grille affiche réellement en rupture/sous seuil.
  const lowCount = useMemo(
    () => produits.filter(p => !p.is_archived && severiteStock(p) !== SEV_OK).length,
    [produits]
  )

  const openNew   = () => { setEditProduit(null); setShowForm(true) }
  const openEdit  = (p, champ = null) => { setEditProduit(p); setChampInitial(typeof champ === 'string' ? champ : null); setShowForm(true) }
  const closeForm = () => { setShowForm(false);   setEditProduit(null); setChampInitial(null) }
  const onSaved   = () => {
    dispatch(fetchProduits())
    if (showArchived) dispatch(fetchProduitsArchived())
  }
  // R42-11 — `/stock?produit=<id>` (« Compléter la fiche … » du calepinage) ouvre LA fiche de ce produit, une fois,
  // dès qu'il est chargé : l'édition si le rôle écrit, la fiche en lecture sinon. Un id inconnu laisse la liste.
  // (Mise à jour pendant le rendu, gardée par `ficheDemandee` : une seule fois, sans effet en cascade.)
  // L92K-5 — `&champ=<clé de fiche>` pose le curseur sur ce champ. L'article est aussi lu SEUL : sa fiche n'attend plus
  // tout le catalogue ; introuvable (archivé, supprimé), l'écran le dit au lieu de montrer la liste sans un mot.
  const [ficheDemandee, setFicheDemandee] = useState(() => Number(searchParams.get('produit')) || null)
  const [champDemande] = useState(() => idChampFiche(searchParams.get('champ')))
  const [produitLu, setProduitLu] = useState(null)
  const [articleIntrouvable, setArticleIntrouvable] = useState(false)
  useEffect(() => {
    if (!ficheDemandee) return undefined
    let actif = true
    Promise.resolve(stockApi.getProduit(ficheDemandee)).then(
      (r) => { if (actif && r?.data?.id === ficheDemandee) setProduitLu(r.data) },
      (err) => { if (actif && err?.response?.status === 404) setArticleIntrouvable(true) },
    )
    return () => { actif = false }
  }, [ficheDemandee])
  const produitDemande = ficheDemandee
    ? (produits.find((x) => x.id === ficheDemandee) ?? (produitLu?.id === ficheDemandee ? produitLu : null)) : null
  if (produitDemande) {
    setFicheDemandee(null)
    if (canWrite) { setEditProduit(produitDemande); setChampInitial(champDemande); setShowForm(true) } else setDetailProduit(produitDemande)
  }

  const handleDelete = async (p) => {
    if (!(await confirmer({ title: `Supprimer le produit « ${p.nom} » ?`, confirmLabel: 'Supprimer' }))) return
    try {
      const result = await dispatch(deleteProduit(p.id)).unwrap()
      if (result.archived) {
        setArchiveNotif(result.detail)
        setTimeout(() => setArchiveNotif(null), 6000)
        // VX95 — archivage (produit avec mouvements) déjà commis serveur :
        // « Annuler » relance l'action inverse (unarchiveProduit). Un vrai
        // delete (204, non archivé) n'est pas réversible ici — pas de toast.
        toastWithUndo({
          message: 'Produit archivé.',
          onUndo: async () => {
            try {
              await dispatch(unarchiveProduit(p.id)).unwrap()
              dispatch(fetchProduitsArchived())
            } catch { toastError('Désarchivage impossible.') }
          },
        })
      }
    } catch (err) {
      toastError(err?.detail ?? 'Erreur lors de la suppression.')
    }
  }

  const handleUnarchive = async (p) => {
    if (!(await confirmer({ title: `Désarchiver le produit « ${p.nom} » ?`, confirmLabel: 'Désarchiver', severity: 'low' }))) return
    try {
      await dispatch(unarchiveProduit(p.id)).unwrap()
      dispatch(fetchProduitsArchived())
      toastWithUndo({
        message: 'Produit désarchivé.',
        // ASTK83 (C-ASTK-017) — « Annuler » RÉ-ARCHIVE le produit (PATCH
        // is_archived), jamais une suppression : un produit sans relation
        // aurait sinon disparu pour de bon.
        onUndo: async () => {
          try {
            await stockApi.patchProduit(p.id, { is_archived: true })
            dispatch(fetchProduitsArchived())
            dispatch(fetchProduits())
          } catch (err) {
            toastError(err?.response?.data?.detail ?? 'Ré-archivage impossible.')
          }
        },
      })
    } catch (err) {
      toastError(err?.detail ?? 'Erreur lors du désarchivage.')
    }
  }

  const handleForceDelete = async (p) => {
    setDeleting(true)
    try {
      await dispatch(forceDeleteArchivedProduit(p.id)).unwrap()
      setConfirmDelete(null)
    } catch (err) {
      toastError(err?.detail ?? 'Erreur lors de la suppression définitive.')
    } finally {
      setDeleting(false)
    }
  }

  // ── Colonnes du tableau des produits archivés (DataTable) ──
  const archivedColumns = useMemo(() => [
    { id: 'sku', header: 'SKU', width: 120,
      accessor: (p) => p.sku ?? '—',
      cell: (v) => <span className="font-mono text-xs line-through">{v}</span> },
    { id: 'nom', header: 'Nom', minWidth: 160,
      cell: (v) => <span className="line-through">{v}</span> },
    { id: 'categorie', header: 'Catégorie', minWidth: 120, searchable: false,
      accessor: (p) => p.categorie?.nom ?? '—' },
    { id: 'fournisseur', header: 'Fournisseur', minWidth: 120, searchable: false,
      accessor: (p) => p.fournisseur?.nom ?? '—' },
    { id: 'quantite_stock', header: 'Stock', align: 'right', width: 80, searchable: false },
    { id: 'nb_mouvements', header: 'Mouvements', align: 'right', width: 110, searchable: false,
      accessor: (p) => p.nb_mouvements ?? null,
      cell: (v, p) => (v != null
        ? <span title={p.premiere_date_mouvement
            ? `${new Date(p.premiere_date_mouvement).toLocaleDateString('fr-FR')} → ${new Date(p.derniere_date_mouvement).toLocaleDateString('fr-FR')}`
            : ''}>{v}</span>
        : '—') },
    ...(voitPrixVente ? [{ id: 'prix_vente', header: 'Prix vente HT', align: 'right', width: 120, searchable: false,
      accessor: (p) => p.prix_vente,
      cell: (v) => `${formatMAD(v, { withSymbol: false })} DH` }] : []),
  ], [voitPrixVente])

  const archivedRowActions = (p) => [
    { id: 'edit', label: 'Éditer', icon: Pencil, onClick: () => openEdit(p) },
    { id: 'unarchive', label: 'Désarchiver', icon: RotateCcw, onClick: () => handleUnarchive(p) },
    { id: 'delete', label: 'Supprimer', icon: Trash2, destructive: true, onClick: () => setConfirmDelete(p) },
  ]

  // Squelette de chargement de premier rendu (avant données) — L92K-5 : une fiche déjà ouverte (`?produit=`) reste ouverte.
  if (loading && actifs.length === 0 && !showForm) {
    return (
      <div className="ui-root flex flex-col gap-4 px-4 py-5 sm:px-5">
        <Skeleton className="h-8 w-56" />
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }).map((u, i) => <Skeleton key={i} className="h-14 w-full" />)}
        </div>
      </div>
    )
  }
  // AERR33 — écran d'erreur plein SEULEMENT si rien n'a jamais été chargé ;
  // une relecture ratée garde le catalogue affiché (avis « pas à jour » plus bas).
  const reessayer = (
    <Button type="button" size="sm" variant="outline" onClick={() => dispatch(fetchProduits())}>Réessayer</Button>
  )
  if (error && produits.length === 0 && !showForm) {
    return (
      <div className="ui-root px-4 py-5 sm:px-5">
        <EmptyState icon={AlertTriangle} title="Erreur de chargement" action={reessayer}
                    description={frenchError(error, 'Chargement du catalogue impossible.')} className="border-destructive/40" />
      </div>
    )
  }

  const actifsCount = produits.filter(p => !p.is_archived).length

  // ODY17 — bandeau KPI du cockpit Stock : réutilise les compteurs DÉJÀ
  // calculés ci-dessus (actifsCount, lowCount, noPriceCount/pctAvecPrix,
  // noSkuCount/pctAvecSku, VX33) — zéro appel réseau supplémentaire.
  const heroStats = [
    { label: 'Produits actifs', value: actifsCount, icon: Package },
    {
      label: 'Stock bas', value: lowCount, icon: AlertTriangle,
      hint: "Rupture ou sous le seuil d'alerte",
    },
    ...(voitPrixVente ? [{
      label: 'Sans prix', value: noPriceCount, icon: Wallet,
      hint: `${pctAvecPrix}% du catalogue avec prix`,
    }] : []),
    {
      label: 'Sans SKU', value: noSkuCount, icon: QrCode,
      hint: `${pctAvecSku}% du catalogue avec SKU`,
    },
  ]

  return (
    <div className="ui-root flex flex-col gap-4 px-4 py-5 sm:px-5">
      {confirmDelete && (
        <ForceDeleteModal
          produit={confirmDelete}
          loading={deleting}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={handleForceDelete}
        />
      )}

      {error && (
        <div role="status" data-testid="catalogue-pas-a-jour" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>Catalogue pas à jour — la dernière relecture a échoué ; les produits affichés datent du dernier chargement réussi.</span>
          {reessayer}
        </div>
      )}

      {/* ODY17 — ModuleHero VX15 : identité de cockpit + KPI de synthèse.
          Les « actions rapides » (Nouveau produit, Importer, Exporter,
          Scanner, Transférer, Valorisation, Inventaire, Pilotage, Archivés…)
          restent dans l'en-tête de liste existant juste en dessous —
          inchangé, déjà riche, jamais dupliqué ici. */}
      <ModuleHero
        title="Stock"
        subtitle="Gestion des stocks, mouvements et fournisseurs."
        accent={INVENTAIRE_ACCENT}
        kpiSlot={<ModuleDashboard stats={heroStats} accent={INVENTAIRE_ACCENT} />}
      />

      {/* APX24 — en-tête UNIQUE de l'app (VX28) + icône et accent de la
          famille inventaire (le ModuleHero ci-dessus reste le titre d'app). */}
      <PageHeader
        style={{ '--module-accent': INVENTAIRE_ACCENT }}
        className="app-accent-rail mb-0"
        icon={Package}
        title={(
          <>
            Produits en stock
            {actifsCount > 0 && <Badge tone="primary">{actifsCount}</Badge>}
          </>
        )}
        actions={(
          <>
          {lowCount > 0 && (
            <Button
              variant={filterLow ? 'destructive' : 'outline'} size="sm"
              onClick={() => setFilterLow(v => !v)}
              title="Filtrer les produits en rupture ou sous le seuil d'alerte"
            >
              <AlertTriangle /> Stock bas ({lowCount})
            </Button>
          )}
          {/* Actions secondaires : inline sur écran large, repliées en menu « … » sur mobile. */}
          <div className="hidden flex-wrap items-center gap-2 sm:flex">
            <Button variant={showPilotage ? 'secondary' : 'outline'} size="sm"
                    onClick={() => setShowPilotage(v => !v)}
                    title="Pilotage stock : réapprovisionnement, prévisions, rotation, péremptions">
              <LineChart /> Pilotage
            </Button>
            {canDelete && (
              <Button variant={showArchived ? 'secondary' : 'outline'} size="sm"
                      onClick={() => setShowArchived(v => !v)}>
                <Archive /> {showArchived ? 'Masquer archivés' : `Archivés${produitsArchived.length > 0 ? ` (${produitsArchived.length})` : ''}`}
              </Button>
            )}
            {canDelete && (
              <Button variant="outline" size="sm" onClick={() => setShowInventaire(true)}
                      title="Inventaire physique : saisir un comptage et ajuster le stock">
                <Calculator /> Inventaire
              </Button>
            )}
            {canDelete && (
              <Button variant="outline" size="sm" onClick={() => setShowValorisation(true)}
                      title="Valorisation du stock par emplacement (coût moyen, interne)">
                <Wallet /> Valorisation
              </Button>
            )}
            {canDelete && (
              <Button variant="outline" size="sm" onClick={() => setShowPertes(true)}
                      title="Pertes de la période (quantités mises au rebut, par motif)">
                <PackageX /> Pertes
              </Button>
            )}
            {peutTransferer && (
              <Button variant="outline" size="sm" onClick={() => setShowTransfert(true)}
                      title="Transférer du stock entre emplacements (dépôt / camionnette)">
                <Truck /> Transférer
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setScanOpen(v => !v)}
                    title="Scanner un code QR / code-barres et ouvrir la fiche">
              <ScanLine /> Scanner
            </Button>
            {/* STKCAT26 — bouton retiré : redondant avec l'export désormais natif
                de CatalogueTable (même endpoint xlsx serveur, `onExport` ci-dessous). */}
            {canWrite && (
              <Button variant="outline" size="sm" onClick={() => setShowImport(true)}>
                <Upload /> Importer
              </Button>
            )}
          </div>

          {/* Menu compact « … » — uniquement sur mobile. */}
          <div className="sm:hidden">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" aria-label="Plus d'actions">
                  <MoreHorizontal /> Actions
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setShowPilotage(v => !v)}>
                  <LineChart /> Pilotage
                </DropdownMenuItem>
                {canDelete && (
                  <DropdownMenuItem onSelect={() => setShowArchived(v => !v)}>
                    <Archive /> {showArchived ? 'Masquer archivés' : 'Archivés'}
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <DropdownMenuItem onSelect={() => setShowInventaire(true)}>
                    <Calculator /> Inventaire
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <DropdownMenuItem onSelect={() => setShowValorisation(true)}>
                    <Wallet /> Valorisation
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <DropdownMenuItem onSelect={() => setShowPertes(true)}>
                    <PackageX /> Pertes
                  </DropdownMenuItem>
                )}
                {peutTransferer && (
                  <DropdownMenuItem onSelect={() => setShowTransfert(true)}>
                    <Truck /> Transférer
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => setScanOpen(v => !v)}>
                  <ScanLine /> Scanner
                </DropdownMenuItem>
                {/* STKCAT26 — item retiré : redondant avec l'export natif de
                    CatalogueTable (même endpoint xlsx serveur). */}
                {canWrite && (
                  <DropdownMenuItem onSelect={() => setShowImport(true)}>
                    <Upload /> Importer
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {canCreateProduit && (
            <Button onClick={openNew}>
              <Plus /> Nouveau produit
            </Button>
          )}
          </>
        )}
      />

      {MODE_D_EMPLOI[outil] && (outil !== 'fiches' || (voitPrixVente && filterNoPrice && filtered.length > 0)) && <p role="status" className="text-sm font-medium">{MODE_D_EMPLOI[outil]}</p>}

      {scanOpen && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/40 px-4 py-3">
          <QrCode className="size-4 text-muted-foreground" />
          <span className="text-sm text-muted-foreground">Scanner / saisir un code</span>
          <Input
            autoFocus className="h-9 w-64 font-mono"
            placeholder="PRODUIT:123 ou SYSTEME:45"
            value={scanCode}
            onChange={(e) => setScanCode(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); runScan() } }}
          />
          <Button size="sm" loading={scanBusy} disabled={!scanCode.trim()} onClick={() => runScan()}>
            Ouvrir la fiche
          </Button>
          <Button size="sm" variant="outline"
                  onClick={() => setCamOpen(v => !v)}
                  title="Scanner un code avec la caméra">
            <ScanLine /> {camOpen ? 'Fermer la caméra' : 'Caméra'}
          </Button>
          <Button size="sm" variant="ghost"
                  onClick={() => { setScanOpen(false); setScanCode(''); setCamOpen(false) }}>
            Fermer
          </Button>
          {camOpen && (
            <div className="mt-2 w-full max-w-sm">
              <BarcodeScanner
                onDetected={onCameraDetected}
                onClose={() => setCamOpen(false)}
              />
            </div>
          )}
        </div>
      )}

      {showImport && (
        <ExcelImport target="products" onClose={() => setShowImport(false)}
                     onDone={() => dispatch(fetchProduits())} />
      )}

      {showInventaire && (
        <InventaireModal produits={filtered} onClose={() => setShowInventaire(false)}
                         onDone={(res) => {
                           dispatch(fetchProduits())
                           if (res) {
                             setInvMsg(`Inventaire enregistré : ${res.ajustes} ajustement(s), ${res.inchanges} inchangé(s).`)
                             setTimeout(() => setInvMsg(null), 8000)
                           }
                         }} />
      )}

      {invMsg && (
        <div className="rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
          {invMsg}
        </div>
      )}

      {showPilotage && (
        <PilotageStock onBcfGenere={() => dispatch(fetchProduits())} />
      )}

      {showTransfert && (
        <TransfertModal produits={produits} isAdmin={canDelete}
                        onClose={() => setShowTransfert(false)}
                        onDone={() => dispatch(fetchProduits())} />
      )}

      {showValorisation && (
        <ValorisationModal onClose={() => setShowValorisation(false)} />
      )}

      {articleIntrouvable && ficheDemandee && (
        <p role="alert" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
          L’article demandé n’est plus au catalogue : il est archivé ou supprimé. Choisissez un autre article, ou demandez
          à un administrateur de le désarchiver.
        </p>
      )}
      {archiveNotif && (
        <div className="flex items-center gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-foreground">
          <Package className="size-4 text-warning" />
          <span>{archiveNotif}</span>
          <Button variant="outline" size="sm" className="ml-auto"
                  onClick={() => { setShowArchived(true); setArchiveNotif(null) }}>
            Voir les archivés
          </Button>
        </div>
      )}

      {canWrite && visibleSelected.size > 0 && (
        <BulkProductBar
          count={visibleSelected.size}
          prixExemple={(produits ?? []).find((p) => visibleSelected.has(p.id))?.prix_vente}
          categories={categories}
          marques={marquesList}
          busy={bulkBusy}
          labelsBusy={labelsBusy}
          kanbanBusy={kanbanBusy}
          onAction={runBulk}
          onExport={canExport ? exportSelection : null}
          onPrintLabels={printLabels}
          onPrintKanban={filterEmplacement ? printKanban : null}
          onClear={clearSelection}
        />
      )}
      {bulkMsg && (
        <div className="rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
          {bulkMsg}
        </div>
      )}

      {showForm && (
        <ProduitForm produit={editProduit} champInitial={champInitial} onClose={closeForm} onSaved={onSaved} />
      )}
      {detailProduit && (
        /* PVFCH — « Modifier la fiche » depuis le visualiseur : on ferme le
           détail et on rouvre le MÊME produit dans le formulaire existant
           (sa section « Fiche technique »). `onEdit` n'est passé qu'avec le
           droit d'écriture — sans lui, le bouton n'existe pas. */
        <ProduitDetail
          produit={detailProduit}
          onClose={() => setDetailProduit(null)}
          onEdit={canWrite ? ((prod, champ) => { setDetailProduit(null); openEdit(prod, champ) }) : null}
          onRebut={peutMouvement ? () => dispatch(fetchProduits()) : null}
          onPanneauParDefaut={() => { relirePanneauParDefaut(); dispatch(fetchProduits()) }}
        />
      )}
      {/* WIR221/XSTK10 — mise au rebut depuis la grille catalogue. */}
      {rebutProduit && (
        <RebutModal produit={rebutProduit} emplacements={emplacementsList}
                    onClose={() => setRebutProduit(null)}
                    onDone={() => { setRebutProduit(null); dispatch(fetchProduits()) }} />
      )}
      {showPertes && (
        <PertesModal onClose={() => setShowPertes(false)} />
      )}

      <PretDevisCi />

      <div className="flex flex-col gap-4 lg:flex-row">
        <aside className="flex shrink-0 flex-col gap-1 lg:w-60">
          <Input
            type="search" leading={<Package className="size-4" />}
            placeholder="Chercher partout…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <div className="mt-1 flex items-center gap-1.5">
            <button type="button" className="lp-saved-view-apply text-xs" onClick={saveCurrentStockView}>
              ⭐ Enregistrer cette vue
            </button>
            <ViewsManagerPopover ecran={SL_ECRAN} onApply={applyStockView} />
          </div>

          {/* VX33 — mini-jauge « santé catalogue », au-dessus du rail de
              catégories : % de produits actifs avec prix / SKU renseignés. */}
          {actifs.length > 0 && (
            <div className="mt-1 flex flex-col gap-2 rounded-md border border-border p-2.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Santé catalogue
              </span>
              {voitPrixVente && <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Prix renseigné</span>
                  <span className="font-medium tabular-nums text-foreground">{pctAvecPrix}%</span>
                </div>
                <Progress value={pctAvecPrix} tone={toneSante(pctAvecPrix)} aria-label="Part du catalogue avec un prix renseigné" />
              </div>}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>SKU renseigné</span>
                  <span className="font-medium tabular-nums text-foreground">{pctAvecSku}%</span>
                </div>
                <Progress value={pctAvecSku} tone={toneSante(pctAvecSku)} aria-label="Part du catalogue avec un SKU renseigné" />
              </div>
            </div>
          )}

          <button type="button"
                  className={`mt-1 flex items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors ${activeCatIds.length === 0 && !searching ? 'bg-primary/10 font-medium text-foreground' : 'text-muted-foreground hover:bg-muted/60'}`}
                  onClick={() => { setActiveCatIds([]); setSearch('') }}>
            <span>Tout le catalogue</span>
            <Badge>{actifs.length}</Badge>
          </button>
          {allGroups.map(c => {
            // STKCAT14 — le rail filtre par ID (jamais par nom) : l'id se lit
            // sur les items du groupe ; un groupe sans catégorie réelle
            // (`categorie` absente sur ses produits) devient la facette
            // « Sans catégorie » (id null).
            const catId = c.items[0]?.categorie?.id ?? null
            const label = catId === null ? 'Sans catégorie' : c.nom
            const active = activeCatIds.length === 1 && activeCatIds[0] === catId && !searching
            return (
              <button key={catId === null ? '__sans_categorie__' : catId} type="button"
                      className={`flex items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors ${active ? 'bg-primary/10 font-medium text-foreground' : 'text-muted-foreground hover:bg-muted/60'}`}
                      onClick={() => { setActiveCatIds([catId]); setSearch('') }}>
                <span className="truncate">{label}</span>
                <Badge>{c.count}</Badge>
              </button>
            )
          })}

          {/* Filtres transverses : qualité de catalogue (prix/SKU manquants) + marque.
              STKCAT14 — TOUJOURS rendus (jamais masqués : une facette absente
              du DOM se confond avec un bug) ; désactivés + `title` explicatif
              quand leur compteur est à zéro. */}
          <div className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
            <span className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Filtres</span>
            {voitPrixVente && <button type="button" disabled={noPriceCount === 0}
                    title={noPriceCount === 0 ? 'Aucun produit sans prix.' : undefined}
                    className={`flex items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${filterNoPrice ? 'bg-warning/15 font-medium text-foreground' : 'text-muted-foreground hover:bg-muted/60'}`}
                    onClick={() => setFilterNoPrice(v => !v)}>
              <span>Sans prix (à renseigner)</span>
              <Badge tone="warning">{noPriceCount}</Badge>
            </button>}
            <button type="button" disabled={noSkuCount === 0}
                    title={noSkuCount === 0 ? 'Aucun produit sans SKU.' : undefined}
                    className={`flex items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${filterNoSku ? 'bg-warning/15 font-medium text-foreground' : 'text-muted-foreground hover:bg-muted/60'}`}
                    onClick={() => setFilterNoSku(v => !v)}>
              <span>Sans SKU</span>
              <Badge tone="warning">{noSkuCount}</Badge>
            </button>
            <div className="px-1 pt-1" title={marquesPresentes.length === 0 ? 'Aucune marque dans le catalogue actif.' : undefined}>
              <Select value={filterMarque || '__all'} disabled={marquesPresentes.length === 0}
                      onValueChange={v => setFilterMarque(v === '__all' ? '' : v)}>
                <SelectTrigger className="h-9"><SelectValue placeholder="Toutes les marques" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all">Toutes les marques</SelectItem>
                  {marquesPresentes.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {/* N15 — filtre par emplacement : ne montre que le stock détenu dans
                l'emplacement choisi (ex. Camionnette). */}
            <div className="px-1 pt-1" title={emplacementsList.length === 0 ? 'Aucun emplacement configuré.' : undefined}>
              <Select value={filterEmplacement || '__all'} disabled={emplacementsList.length === 0}
                      onValueChange={v => setFilterEmplacement(v === '__all' ? '' : v)}>
                <SelectTrigger className="h-9"><SelectValue placeholder="Tous les emplacements" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all">Tous les emplacements</SelectItem>
                  {emplacementsList.map(e => (
                    <SelectItem key={e.id} value={String(e.id)}>{e.nom}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          {searching && (
            <p className="mb-3 text-sm text-muted-foreground">
              {filtered.length} résultat{filtered.length !== 1 ? 's' : ''} pour
              « {search} » dans tout le catalogue
            </p>
          )}
          {/* J142 — Catalogue unifié sur le moteur DataTable (virtualisation des
              grandes listes, édition de cellule clavier, cartes mobiles, ligne de
              sous-totaux). Le rail de catégories à gauche pilote toujours le filtre. */}
          {filtered.length > 0 && (
            <CatalogueTable
              produits={filtered}
              loading={loading}
              canWrite={canWrite}
              canEditPrix={canEditPrix}
              voitPrixVente={voitPrixVente}
              canDelete={peutSupprimer}
              onEdit={openEdit}
              onDelete={handleDelete}
              onHistorique={(prod) => navigate(`/stock/mouvements?produit=${prod.id}`)}
              onDetail={(prod) => setDetailProduit(prod)}
              onRebut={peutMouvement ? (prod) => setRebutProduit(prod) : null}
              onReapprovisionner={canWrite ? (prod) => navigate('/stock/bons-commande-fournisseur', {
                state: { prefillBcf: {
                  produit: prod.id,
                  fournisseur: prod.fournisseur?.id ?? null,
                  quantite: suggestionCommande(prod) || 1,
                } },
              }) : null}
              onInlineSave={canWrite ? onInlineSave : null}
              onAjusterStock={canDelete ? onAjusterStock : null /* ASTK251 — même droit que « Inventaire » (POST admin) */}
              selected={visibleSelected}
              onToggleSelect={canWrite ? onToggleSelect : null}
              fichesParProduit={fichesTechniques}
              onExport={canExport ? exportCatalogueTable : null /* ADRG129 — route : stock_export */}
              panneauParDefaut={panneauParDefaut}
            />
          )}
          {filtered.length === 0 && !loading && (
            actifs.length === 0 ? (
              // Catalogue réellement vide : encart d'amorçage.
              <EmptyState
                icon={PackageOpen}
                title="Aucun produit"
                description="Créez votre premier produit pour démarrer le catalogue."
                action={canCreateProduit
                  ? <Button size="sm" onClick={openNew}><Plus /> Nouveau produit</Button>
                  : undefined}
              />
            ) : (
              // Vide après filtre/recherche : on propose d'effacer les filtres.
              <EmptyState
                icon={PackageOpen}
                title={filterLow ? 'Aucun produit en stock bas' : 'Aucun résultat'}
                description={filterLow
                  ? 'Tous les produits sont au-dessus de leur seuil d’alerte.'
                  : search
                    ? `Aucun résultat pour « ${search} » avec ces filtres`
                    : 'Aucun produit ne correspond aux filtres actifs.'}
                action={(
                  <Button size="sm" variant="outline" onClick={() => {
                    setSearch(''); setFilterLow(false); setFilterNoPrice(false)
                    setFilterNoSku(false); setFilterMarque(''); setFilterEmplacement(''); setActiveCatIds([])
                  }}>Effacer les filtres</Button>
                )}
              />
            )
          )}
        </main>
      </div>

      {showArchived && (
        <div className="mt-6 flex flex-col gap-2">
          <h3 className="flex items-center gap-2 font-display text-base font-semibold tracking-tight text-muted-foreground">
            Produits archivés
            {produitsArchived.length > 0 && <Badge tone="warning">{produitsArchived.length}</Badge>}
          </h3>
          {produitsArchived.length === 0 ? (
            <EmptyState icon={Archive} title="Aucun produit archivé"
                        description="Les produits supprimés avec historique apparaissent ici." />
          ) : (
            <div className="opacity-80">
              <DataTable codeExport="stock_export"
                data={produitsArchived}
                columns={archivedColumns}
                getRowId={(p) => p.id}
                rowActions={archivedRowActions}
                searchPlaceholder="Rechercher un produit archivé…"
                globalColumns={['sku', 'nom']}
                emptyTitle="Aucun produit archivé"
                emptyDescription="Les produits supprimés avec historique apparaissent ici."
                aria-label="Produits archivés"
              />
            </div>
          )}
        </div>
      )}
      {dialogueConfirmation}
    </div>
  )
}
