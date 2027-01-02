// WR5 — Onglet « Données » de la page Paramètres (admin / INTERNE).
// Regroupe des opérations stock avancées jusque-là sans écran :
//   • sessions d'inventaire physique (brouillon → valider / annuler) ;
//   • explosion d'un kit (nomenclature) en lignes composant ;
//   • fiches techniques (datasheets) rattachées à un produit ;
//   • rappel vers la page « Export / Sauvegarde » (déjà existante).
// Section autonome : charge ses propres données et s'enregistre seule.
// Prix d'achat/marges jamais exposés ici (données de vente uniquement pour
// l'explosion de kit — client-facing OK).
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ClipboardCheck, FileText, Archive, Plus, ExternalLink, Pencil, X,
} from 'lucide-react'
import stockApi from '../../api/stockApi'
import { fetchAllPages } from '../../utils/fetchAllPages'
import { formatMAD } from '../../lib/format'
import {
  Button, IconButton, Badge, Spinner, EmptyState,
  Input, Label, Checkbox, FileUpload,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  CarteContenu,
} from '../../ui'
import BoutonSupprimerIcone from '../../ui/BoutonSupprimerIcone'
import { SectionTitle, ErreurChamp } from './peComponents'
import { useConfirmDialog } from '../../ui/confirm'
import { frErrChamps } from '../../lib/frErr'
import { TableauLignes } from '../../ui/TableauDefilant'
import { useBrouillon } from './useBrouillonGarde'
import { useEcritureSure } from './ecrituresConcurrentes'
import { useResultatEnregistrement } from './enregistrement'
import { ErreursChamps, erreursDeReponse } from './valeursAvant'
import { confirmLeaveIfDirty } from '../../ui/useDirtyGuard'
import useDroitsReglages from './useDroitsReglages'
import useDroitMetier from '../../features/sav/useDroitMetier'
import { PhraseLectureSeule } from './SectionEnregistrement'
import EchecLecture from './EchecLecture'

const frErr = (err, fallback = 'Une erreur est survenue. Réessayez.') => frErrChamps(err, fallback)

// APAR40 — liste COMPLÈTE (suit les pages DRF, 200 par page max) au lieu d'un
// `page_size: 1000/500` que le serveur plafonne à 200 : avec 311 produits le
// sélecteur en propose 311. Une réponse non paginée passe inchangée.
async function toutesLesPages(appel) {
  const res = await fetchAllPages(
    (page) => appel({ page, page_size: 200 }).then((r) => r?.data))
  return Array.isArray(res) ? res : (res?.results ?? [])
}

// Deux cartes montrent le catalogue : ouvertes ensemble, elles partagent la lecture.
let lectureProduits = null
function lireProduits() {
  lectureProduits ??= toutesLesPages(stockApi.getProduits).finally(() => { lectureProduits = null })
  return lectureProduits
}

const INV_STATUT = {
  brouillon: { label: 'Brouillon', tone: 'warning' },
  valide: { label: 'Validé', tone: 'success' },
  annule: { label: 'Annulé', tone: 'muted' },
}

const fmtDateFR = (iso) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('fr-FR')
}

// Message FR d'une erreur serveur (jamais de JSON brut).
// ── Sessions d'inventaire (FG63) ─────────────────────────────────────────────
function InventaireSessions() {
  // APAR41 — dialogue de confirmation MAISON (jamais window.confirm).
  const { confirm: confirmerAction } = useConfirmDialog()
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [info, setInfo] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [echec, setEchec] = useState(null)

  const load = () => {
    toutesLesPages((params) => stockApi.getInventaireSessions({ ...params, ordering: '-date_creation' }))
      .then((rows) => { setSessions(rows); setEchec(null) })
      .catch((e) => setEchec(e || true))
      .finally(() => setLoading(false))
  }
  // `loading` démarre à true ; load() ne setState que dans ses callbacks async.
  useEffect(() => { load() }, [])

  const valider = async (s) => {
    setBusyId(s.id); setError(null); setInfo(null)
    try {
      const r = await stockApi.validerInventaireSession(s.id)
      const d = r.data ?? {}
      setInfo(`Session ${s.reference} validée : ${d.ajustes ?? 0} ajustement(s), ${d.inchanges ?? 0} inchangé(s).`)
      load()
    } catch (e) {
      setError(frErr(e, 'La validation de la session a échoué.'))
    } finally { setBusyId(null) }
  }

  const annuler = async (s) => {
    // TP-43 — la fenêtre nomme l'acte (jamais le « Confirmer » par défaut).
    const accord = await confirmerAction({
      title: `Annuler la session ${s.reference} ?`,
      description: 'Le stock ne change pas. Une session annulée ne peut plus être validée.',
      confirmLabel: 'Annuler la session',
      cancelLabel: 'Garder la session',
    })
    if (!accord) return
    setBusyId(s.id); setError(null); setInfo(null)
    try {
      await stockApi.annulerInventaireSession(s.id)
      setInfo(`Session ${s.reference} annulée.`)
      load()
    } catch (e) {
      setError(frErr(e, "L'annulation de la session a échoué."))
    } finally { setBusyId(null) }
  }

  return (
    <CarteContenu contenu="pt-4 sm:pt-5">
      <SectionTitle label="Sessions d'inventaire"
        icon={<><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></>} />
      <p className="mb-3.5 text-[11.5px] text-muted-foreground">
        Comptages physiques du stock. La validation d&apos;une session émet les
        ajustements de stock pour chaque écart ; l&apos;annulation n&apos;est
        possible que sur un brouillon. Donnée interne.
      </p>

      {error && (
        <div role="alert" className="mb-2 rounded-lg border border-destructive/30 bg-destructive/10 p-2 text-sm text-destructive">{error}</div>
      )}
      {info && (
        <div role="status" className="mb-2 rounded-lg border border-success/30 bg-success/10 p-2 text-sm text-success">{info}</div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground"><Spinner /> Chargement…</div>
      ) : echec ? (
        <EchecLecture erreur={echec} onRetry={load} />
      ) : sessions.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title="Aucune session d'inventaire"
                    description="Les sessions de comptage physique apparaîtront ici." />
      ) : (
        <TableauLignes enveloppe="pe-grand-tableau rounded-lg border border-border" className="w-full min-w-[32rem] text-sm"
          tete={(
            <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Référence</th>
                <th className="px-3 py-2 text-left font-semibold">Statut</th>
                <th className="px-3 py-2 text-left font-semibold">Lignes</th>
                <th className="px-3 py-2 text-left font-semibold">Créée le</th>
                <th className="px-3 py-2 text-right font-semibold">Actions</th>
              </tr>
            </thead>
          )}>
          {sessions.map((s) => {
            const meta = INV_STATUT[s.statut] ?? INV_STATUT.brouillon
            const isBrouillon = s.statut === 'brouillon'
            return (
              <tr key={s.id} className="border-t border-border">
                <td className="px-3 py-2 font-mono text-xs">{s.reference}</td>
                <td className="px-3 py-2"><Badge tone={meta.tone}>{meta.label}</Badge></td>
                <td className="px-3 py-2 tabular-nums">{(s.lignes ?? []).length}</td>
                <td className="px-3 py-2">{fmtDateFR(s.date_creation)}</td>
                <td className="px-3 py-2">
                  <div className="flex items-center justify-end gap-1">
                    {isBrouillon && (
                      <>
                        <Button type="button" size="sm" variant="success"
                                loading={busyId === s.id} onClick={() => valider(s)}>
                          Valider
                        </Button>
                        <Button type="button" size="sm" variant="outline"
                                loading={busyId === s.id} onClick={() => annuler(s)}>
                          Annuler
                        </Button>
                      </>
                    )}
                    {!isBrouillon && <span className="text-xs text-muted-foreground">—</span>}
                  </div>
                </td>
              </tr>
            )
          })}
        </TableauLignes>
      )}
    </CarteContenu>
  )
}

// ── Explosion d'un kit (FG66 / DC36) ─────────────────────────────────────────
function KitExplosion() {
  const [kits, setKits] = useState([])
  const [kitId, setKitId] = useState('')
  const [quantite, setQuantite] = useState('1')
  const [result, setResult] = useState(null)
  // ZMFG9 — disponibilité multi-niveaux (kits assemblables + goulots).
  const [dispo, setDispo] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  // WIR268/XMFG18 — duplication (facteur d'échelle) + historique des révisions.
  const [facteurEchelle, setFacteurEchelle] = useState('')
  const [dupliquant, setDupliquant] = useState(false)
  const [dupliqueInfo, setDupliqueInfo] = useState(null)
  const [revisions, setRevisions] = useState(null)
  const [revisionsBusy, setRevisionsBusy] = useState(false)
  const [echec, setEchec] = useState(null)

  const dupliquer = async () => {
    if (!kitId) { setError('Choisissez un kit.'); return }
    setDupliquant(true); setError(null); setDupliqueInfo(null)
    try {
      const facteur = facteurEchelle.trim() ? Number(facteurEchelle) : undefined
      const r = await stockApi.dupliquerKit(kitId, facteur)
      setDupliqueInfo(`Kit dupliqué : « ${r.data?.nom ?? '—'} » (révision 1).`)
      setKits(await toutesLesPages(stockApi.getKits))
    } catch (e) {
      setError(frErr(e, 'La duplication a échoué.'))
    } finally { setDupliquant(false) }
  }

  const voirRevisions = async () => {
    if (!kitId) { setError('Choisissez un kit.'); return }
    setRevisionsBusy(true); setError(null); setRevisions(null)
    try {
      const r = await stockApi.getKitRevisions(kitId)
      setRevisions(r.data ?? [])
    } catch (e) {
      setError(frErr(e, "L'historique des révisions a échoué."))
    } finally { setRevisionsBusy(false) }
  }

  const lireKits = () => toutesLesPages(stockApi.getKits)
    .then((rows) => { setKits(rows); setEchec(null) })
    .catch((e) => setEchec(e || true))
  useEffect(() => { lireKits() }, [])

  const exploser = async () => {
    if (!kitId) { setError('Choisissez un kit.'); return }
    setBusy(true); setError(null); setDispo(null)
    try {
      const q = Number(quantite) > 0 ? Number(quantite) : 1
      const r = await stockApi.exploserKit(kitId, q)
      setResult(r.data)
      // ZMFG9 — best-effort : la disponibilité récursive accompagne
      // l'explosion (jamais bloquante pour l'affichage des lignes).
      try {
        const d = await stockApi.getKitDisponibilite(kitId)
        setDispo(d.data)
      } catch (e) { console.warn('Disponibilité du kit indisponible', e) } // cosmétique : la fiche s'affiche sans disponibilité
    } catch (e) {
      setError(frErr(e, "L'explosion du kit a échoué."))
    } finally { setBusy(false) }
  }

  const lignes = result?.lignes ?? []

  return (
    <CarteContenu contenu="pt-4 sm:pt-5">
      <SectionTitle label="Explosion de kit (nomenclature)"
        icon={<><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /></>} />
      <p className="mb-3.5 text-[11.5px] text-muted-foreground">
        Décompose un kit en ses lignes composant (prix de vente / TVA / marque
        lus sur chaque produit). Le prix d&apos;achat n&apos;est jamais exposé.
      </p>

      <EchecLecture erreur={echec} onRetry={lireKits} />
      {!echec && <>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <Select value={kitId || '__none'} onValueChange={(v) => setKitId(v === '__none' ? '' : v)}>
            {/* Ce Select n'a ni <Label> visible ni aria-label : son nom
                accessible était VIDE (Radix ne peuple `SelectValue` qu'après
                une première ouverture). Même patron que les Selects
                « Produit » / « Type de fiche » plus bas. */}
            <SelectTrigger aria-label="Kit"><SelectValue placeholder="— Choisir un kit —" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">— Choisir un kit —</SelectItem>
              {kits.map((k) => (
                <SelectItem key={k.id} value={String(k.id)}>
                  {k.nom}{k.sku ? ` (${k.sku})` : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-28">
          <Input type="number" min="1" step="any" inputMode="decimal"
                 placeholder="Quantité" value={quantite}
                 onChange={(e) => setQuantite(e.target.value)} />
        </div>
        <Button type="button" loading={busy} onClick={exploser}>Exploser</Button>
      </div>

      {/* WIR268/XMFG18 — duplication (facteur d'échelle) + historique des
          révisions de nomenclature (jamais aucun prix). */}
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <div className="w-48">
          <Label htmlFor="kit-facteur">Facteur d&apos;échelle (dupliquer, optionnel)</Label>
          <Input id="kit-facteur" type="number" min="0" step="any" inputMode="decimal"
                 placeholder="ex. 1.67" value={facteurEchelle}
                 onChange={(e) => setFacteurEchelle(e.target.value)} />
        </div>
        <Button type="button" variant="outline" disabled={!kitId} loading={dupliquant} onClick={dupliquer}>
          Dupliquer
        </Button>
        <Button type="button" variant="outline" disabled={!kitId} loading={revisionsBusy} onClick={voirRevisions}>
          Historique des révisions
        </Button>
      </div>

      {dupliqueInfo && (
        <div role="status" className="mt-2 rounded-lg border border-success/30 bg-success/10 p-2 text-sm text-success">{dupliqueInfo}</div>
      )}

      {revisions !== null && (
        revisions.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Ce kit n&apos;a aucune révision enregistrée.</p>
        ) : (
          <TableauLignes enveloppe="mt-2 pe-grand-tableau rounded-lg border border-border" className="w-full min-w-[26rem] text-sm"
            tete={(
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Révision</th>
                  <th className="px-3 py-2 text-left font-semibold">Date</th>
                  <th className="px-3 py-2 text-left font-semibold">Utilisateur</th>
                </tr>
              </thead>
            )}>
            {revisions.map((rv) => (
              <tr key={rv.id ?? rv.numero} className="border-t border-border">
                <td className="px-3 py-2 tabular-nums">{rv.numero}</td>
                <td className="px-3 py-2">{fmtDateFR(rv.date_creation)}</td>
                <td className="px-3 py-2">{rv.user_nom ?? '—'}</td>
              </tr>
            ))}
          </TableauLignes>
        )
      )}

      {error && (
        <div role="alert" className="mt-2 rounded-lg border border-destructive/30 bg-destructive/10 p-2 text-sm text-destructive">{error}</div>
      )}

      {dispo && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 p-2 text-sm">
          <Badge tone={dispo.kits_assemblables > 0 ? 'success' : 'warning'}>
            {dispo.kits_assemblables} kit{dispo.kits_assemblables > 1 ? 's' : ''} assemblable{dispo.kits_assemblables > 1 ? 's' : ''}
          </Badge>
          {(dispo.goulots ?? []).length > 0 && (
            <span className="text-muted-foreground">
              Goulot{dispo.goulots.length > 1 ? 's' : ''} :{' '}
              {dispo.goulots.map((g) => g.designation).join(', ')}
            </span>
          )}
        </div>
      )}

      {result && (
        lignes.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Ce kit n&apos;a aucun composant.</p>
        ) : (
          <TableauLignes enveloppe="mt-3 pe-grand-tableau rounded-lg border border-border" className="w-full min-w-[30rem] text-sm"
            tete={(
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Composant</th>
                  <th className="px-3 py-2 text-left font-semibold">SKU</th>
                  <th className="px-3 py-2 text-right font-semibold">Quantité</th>
                  <th className="px-3 py-2 text-right font-semibold">Prix vente U.</th>
                  <th className="px-3 py-2 text-right font-semibold">Dispo</th>
                </tr>
              </thead>
            )}>
            {lignes.map((l) => (
              <tr key={l.produit_id} className="border-t border-border">
                <td className="px-3 py-2">{l.designation}</td>
                <td className="px-3 py-2 font-mono text-xs">{l.sku || '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums">{l.quantite}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatMAD(l.prix_vente_unitaire, { withSymbol: false })} DH</td>
                <td className="px-3 py-2 text-right tabular-nums">{l.disponible}</td>
              </tr>
            ))}
          </TableauLignes>
        )
      )}
      </>}
    </CarteContenu>
  )
}

// ── Fiches techniques (DC35 / FG254 / PV7) ───────────────────────────────────
// PV5 (backend) porte 3 blocs de champs supplémentaires selon `type_fiche` —
// les 6 champs électriques historiques restent le socle « module »/« autre ».
const CHAMPS_FICHE = [
  ['pmax_wc', 'Pmax (Wc)'], ['voc_v', 'Voc (V)'], ['isc_a', 'Isc (A)'],
  ['vmp_v', 'Vmp (V)'], ['imp_a', 'Imp (A)'], ['rendement_pct', 'Rendement (%)'],
]
const CHAMPS_MODULE_NUM = [
  ['longueur_mm', 'Longueur (mm)'], ['largeur_mm', 'Largeur (mm)'],
  ['epaisseur_mm', 'Épaisseur (mm)'], ['poids_kg', 'Poids (kg)'],
  ['temp_coeff_voc_pct_c', 'Coeff. temp. Voc (%/°C)'],
  ['temp_coeff_pmax_pct_c', 'Coeff. temp. Pmax (%/°C)'],
  // ACAL571 — zone de serrage fabricant (sourcée : voir LIBELLE_SERRAGE_SOURCE).
  ['serrage_min_mm', 'Zone de serrage min (mm)'],
  ['serrage_max_mm', 'Zone de serrage max (mm)'],
]
const LIBELLE_SERRAGE_SOURCE = 'Source de la zone de serrage'
const CHAMPS_ONDULEUR_NUM = [
  ['ond_n_mppt', 'Nombre de MPPT'],
  ['ond_mppt_v_min', 'Tension MPPT min (V)'],
  ['ond_mppt_v_max', 'Tension MPPT max (V)'],
  ['ond_v_max_abs', 'Tension DC max absolue (V)'],
  ['ond_prot_dc_integrees_v', 'Protections DC intégrées (V)'],
  ['ond_i_max_mppt_a', 'Courant max par MPPT (A)'],
  ['ond_ac_kw', 'Puissance AC nominale (kW)'],
  ['ond_rendement_euro_pct', 'Rendement européen (%)'],
  // L-DECH — le port batterie de l'hybride borne le chemin batterie dans les
  // deux sens ; le fondateur doit pouvoir lire et corriger ces deux valeurs.
  ['ond_bat_max_charge_kw', 'Charge max port batterie (kW)'],
  ['ond_bat_max_decharge_kw', 'Décharge max port batterie (kW)'],
]
const CHAMPS_BATTERIE_NUM = [
  ['bat_kwh_nominal', 'Capacité nominale (kWh)'],
  ['bat_kwh_usable', 'Capacité utilisable (kWh)'],
  ['bat_dod_pct', 'Profondeur de décharge (%)'],
  ['bat_v_nominal', 'Tension nominale (V)'],
  ['bat_max_charge_kw', 'Puissance de charge max (kW)'],
  // L-DECH — par PACK : la borne d'une composition est la somme sur les
  // lignes batterie (valeur de fiche × quantité).
  ['bat_max_decharge_kw', 'Puissance de décharge max (kW)'],
]
const TYPE_FICHE_OPTIONS = [
  ['module', 'Module (panneau)'], ['onduleur', 'Onduleur'],
  ['batterie', 'Batterie'], ['autre', 'Autre'],
]
const TYPE_FICHE_LABELS = Object.fromEntries(TYPE_FICHE_OPTIONS)

// Champs numériques actifs pour un type donné (le bloc « module »/« autre »
// englobe le socle historique — onduleur/batterie sont des blocs dédiés).
function champsNumeriquesPour(type) {
  if (type === 'module') return [...CHAMPS_FICHE, ...CHAMPS_MODULE_NUM]
  if (type === 'onduleur') return CHAMPS_ONDULEUR_NUM
  if (type === 'batterie') return CHAMPS_BATTERIE_NUM
  return CHAMPS_FICHE
}

// La fiche telle que le formulaire la tient (texte saisi).
function valeursDeFiche(f) {
  const v = {}
  for (const [k] of [
    ...CHAMPS_FICHE, ...CHAMPS_MODULE_NUM, ...CHAMPS_ONDULEUR_NUM, ...CHAMPS_BATTERIE_NUM,
  ]) {
    if (f[k] != null) v[k] = String(f[k])
  }
  v.techno_cellule = f.techno_cellule || ''
  v.bifacial = Boolean(f.bifacial)
  v.serrage_source = f.serrage_source || ''
  if (f.ond_phases != null) v.ond_phases = String(f.ond_phases)
  return v
}

// Le produit se compare par son identifiant mais ne se dit pas : « (changé) ».
const saisieDeFiche = (produit, type, vals) => (
  { produit: produit ? [Number(produit)] : [], type_fiche: type, ...vals })

const NOMS_FICHE = Object.fromEntries([
  ['produit', 'Produit'], ['type_fiche', 'Type de fiche'], ...CHAMPS_FICHE,
  ...CHAMPS_MODULE_NUM, ...CHAMPS_ONDULEUR_NUM, ...CHAMPS_BATTERIE_NUM,
  ['techno_cellule', 'Technologie de cellule'], ['bifacial', 'Bifacial'],
  ['serrage_source', LIBELLE_SERRAGE_SOURCE], ['ond_phases', 'Phases'],
])

function FichesTechniques({ peutEcrire, peutSupprimer }) {
  // APAR41 — dialogue de confirmation MAISON (jamais window.confirm).
  const { confirmDelete: confirmerSuppression } = useConfirmDialog()
  const [produits, setProduits] = useState([])
  const [fiches, setFiches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [pdfActuelUrl, setPdfActuelUrl] = useState(null)
  const [produitId, setProduitId] = useState('')
  const [typeFiche, setTypeFiche] = useState('')
  const [vals, setVals] = useState({})
  const [pdfFile, setPdfFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [echec, setEchec] = useState(null)
  const saisie = saisieDeFiche(produitId, typeFiche, vals)
  const { recaler, modifie, lu } = useBrouillon(
    { ...saisie, pdf_choisi: Boolean(pdfFile) }, { depuisLeDepart: true })
  const refus = useResultatEnregistrement(saisie)
  const ecritureSure = useEcritureSure()

  const lireFiches = () => toutesLesPages((p) => stockApi.getFichesTechniques(undefined, p))
  const load = () => {
    lireFiches()
      .then((rows) => { setFiches(rows); setEchec(null) })
      .catch((e) => setEchec(e || true))
      .finally(() => setLoading(false))
  }
  const chargerProduits = () => lireProduits()
    .then(setProduits).catch((e) => setEchec(e || true))
  const reessayer = () => {
    setEchec(null); setLoading(true); load(); chargerProduits()
  }
  // `loading` démarre à true ; les setState n'arrivent que dans les callbacks
  // asynchrones (jamais synchrone dans l'effet).
  useEffect(() => {
    load()
    chargerProduits()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lecture unique au montage
  }, [])

  // Produits sans fiche (une fiche par produit, OneToOne) — sauf la fiche en
  // cours d'édition, dont le produit doit rester sélectionnable.
  const dispo = useMemo(() => {
    const used = new Set(
      fiches.filter((f) => f.id !== editingId).map((f) => String(f.produit)),
    )
    return produits.filter((p) => !used.has(String(p.id)))
  }, [produits, fiches, editingId])

  const setVal = (k, v) => setVals((s) => ({ ...s, [k]: v }))

  const resetForm = () => {
    setEditingId(null); setPdfActuelUrl(null)
    setProduitId(''); setTypeFiche(''); setVals({}); setPdfFile(null)
    setError(null); refus.reussir()
    recaler()
  }
  const quitter = (suite) => confirmLeaveIfDirty(modifie).then((ok) => ok && suite())

  const commencerEdition = (f) => {
    setEditingId(f.id); setPdfActuelUrl(f.pdf || null)
    setProduitId(String(f.produit)); setTypeFiche(f.type_fiche || '')
    setVals(valeursDeFiche(f)); setPdfFile(null); setError(null); refus.reussir()
    recaler()
  }

  const buildPayload = () => {
    const payload = { produit: Number(produitId), type_fiche: typeFiche }
    for (const [k] of champsNumeriquesPour(typeFiche)) {
      if (vals[k] !== undefined && vals[k] !== '') payload[k] = vals[k]
    }
    if (typeFiche === 'module') {
      if (vals.techno_cellule) payload.techno_cellule = vals.techno_cellule
      payload.bifacial = Boolean(vals.bifacial)
      if (vals.serrage_source?.trim()) payload.serrage_source = vals.serrage_source
    }
    if (typeFiche === 'onduleur' && vals.ond_phases !== undefined && vals.ond_phases !== '') {
      payload.ond_phases = Number(vals.ond_phases)
    }
    return payload
  }

  const champsForm = champsNumeriquesPour(typeFiche)
  const affiches = ['produit', 'type_fiche', ...champsForm.map(([k]) => k),
    ...(typeFiche === 'module' ? ['techno_cellule', 'serrage_source', 'bifacial'] : []),
    ...(typeFiche === 'onduleur' ? ['ond_phases'] : [])]

  const enregistrer = async () => {
    if (!produitId) { setError('Choisissez un produit.'); return }
    setBusy(true); setError(null)
    try {
      const payload = buildPayload()
      let id = editingId
      if (editingId) {
        const changes = await ecritureSure({
          lu, saisi: saisie, noms: NOMS_FICHE,
          champs: Object.keys({ ...lu, ...saisie }).filter((c) => c !== 'pdf_choisi'),
          lire: async () => {
            const f = (await lireFiches()).find((x) => x.id === editingId)
            return f && saisieDeFiche(f.produit, f.type_fiche || '', valeursDeFiche(f))
          },
        })
        if (!changes) return
        // PATCH : seuls les champs changés partent ; un champ vidé à l'écran est
        // vidé dans la fiche (rien pour un nombre, texte vide sinon).
        const vide = (c) => (['techno_cellule', 'serrage_source'].includes(c) ? '' : null)
        const envoi = Object.fromEntries(Object.keys(changes)
          .filter((c) => affiches.includes(c)).map((c) => [c, c in payload ? payload[c] : vide(c)]))
        if (Object.keys(envoi).length) await stockApi.updateFicheTechnique(editingId, envoi)
      } else {
        const r = await stockApi.createFicheTechnique(payload)
        id = r.data?.id
      }
      if (pdfFile && id) {
        await stockApi.uploadFicheTechniquePdf(id, pdfFile)
      }
      resetForm()
      load()
    } catch (e) {
      refus.echouer(e)
      // Le bandeau ne répète pas un refus déjà écrit sous son champ.
      const refuses = Object.keys(erreursDeReponse(e))
      if (!refuses.length || refuses.some((c) => !affiches.includes(c))) {
        setError(frErr(e, "L'enregistrement de la fiche a échoué."))
      }
    } finally { setBusy(false) }
  }

  const supprimer = async (f) => {
    const accord = await confirmerSuppression({
      title: `Supprimer la fiche de « ${f.produit_nom} » ?`,
      description: 'La fiche, ses valeurs et son PDF seront supprimés définitivement.',
      confirmLabel: 'Supprimer la fiche',
    })
    if (!accord) return
    setError(null)
    try {
      await stockApi.deleteFicheTechnique(f.id)
      if (editingId === f.id) resetForm()
      load()
    } catch (e) { setError(frErr(e, 'Suppression impossible.')) }
  }


  return (
    <CarteContenu contenu="pt-4 sm:pt-5">
      <SectionTitle label="Fiches techniques"
        icon={<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></>} />
      <p className="mb-3.5 text-[11.5px] text-muted-foreground">
        Paramètres électriques/dimensionnels (module, onduleur ou batterie)
        et PDF constructeur, rattachés à un produit. Un produit a au plus
        une fiche.
      </p>

      {error && (
        <div role="alert" className="mb-2 rounded-lg border border-destructive/30 bg-destructive/10 p-2 text-sm text-destructive">{error}</div>
      )}

      {echec ? (
        <EchecLecture erreur={echec} onRetry={reessayer} />
      ) : loading ? (
        <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground"><Spinner /> Chargement…</div>
      ) : fiches.length === 0 ? (
        <EmptyState icon={FileText} title="Aucune fiche technique"
                    description="Ajoutez-en une pour un produit ci-dessous." />
      ) : (
        <TableauLignes enveloppe="pe-grand-tableau rounded-lg border border-border" className="w-full min-w-[36rem] text-sm"
          tete={(
            <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Produit</th>
                <th className="px-3 py-2 text-left font-semibold">Type</th>
                <th className="px-3 py-2 text-left font-semibold">PDF</th>
                <th className="w-20 px-3 py-2" />
              </tr>
            </thead>
          )}>
          {fiches.map((f) => (
            <tr key={f.id} className="border-t border-border">
              <td className="px-3 py-2">{f.produit_nom}</td>
              <td className="px-3 py-2">
                <Badge tone="outline">{TYPE_FICHE_LABELS[f.type_fiche] || '—'}</Badge>
              </td>
              <td className="px-3 py-2">
                {f.pdf ? (
                  <a href={f.pdf} target="_blank" rel="noopener noreferrer"
                     className="inline-flex items-center gap-1 text-primary-text hover:underline">
                    Voir <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                ) : '—'}
              </td>
              <td className="px-3 py-2">
                <div className="flex items-center justify-end gap-1">
                  {peutEcrire && <IconButton size="md" variant="ghost" label="Modifier la fiche"
                              onClick={() => quitter(() => commencerEdition(f))}>
                    <Pencil className="size-4" aria-hidden="true" />
                  </IconButton>}
                  {peutSupprimer && <BoutonSupprimerIcone size="md" variant="ghost" label="Supprimer la fiche"
                                        onClick={() => supprimer(f)} />}
                </div>
              </td>
            </tr>
          ))}
        </TableauLignes>
      )}

      {/* Ajout / édition d'une fiche */}
      {!peutEcrire && <div className="mt-3"><PhraseLectureSeule /></div>}
      {peutEcrire && !echec && <div className="mt-3 flex flex-col gap-2 rounded-lg border border-border p-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">
            {editingId ? 'Modifier la fiche' : 'Nouvelle fiche'}
          </span>
          {editingId && (
            <Button type="button" size="sm" variant="ghost" onClick={() => quitter(resetForm)}>
              <X className="size-4" aria-hidden="true" /> Annuler
            </Button>
          )}
        </div>
        <ErreursChamps.Provider value={refus.erreurs}>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="min-w-48">
            <Select value={produitId || '__none'} onValueChange={(v) => setProduitId(v === '__none' ? '' : v)}>
              <SelectTrigger aria-label="Produit"><SelectValue placeholder="— Produit —" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">— Produit —</SelectItem>
                {dispo.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.nom}{p.sku ? ` (${p.sku})` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <ErreurChamp champ="produit" />
          </div>
          <div className="min-w-48">
            <Select value={typeFiche || '__none'} onValueChange={(v) => setTypeFiche(v === '__none' ? '' : v)}>
              <SelectTrigger aria-label="Type de fiche"><SelectValue placeholder="— Type de fiche —" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">— Type de fiche —</SelectItem>
                {TYPE_FICHE_OPTIONS.map(([v, label]) => (
                  <SelectItem key={v} value={v}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <ErreurChamp champ="type_fiche" />
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          {champsForm.map(([k, label]) => (
            <div key={k}>
              <Input type="number" step="any" inputMode="decimal"
                     placeholder={label} value={vals[k] ?? ''}
                     onChange={(e) => setVal(k, e.target.value)} />
              <ErreurChamp champ={k} />
            </div>
          ))}
        </div>

        {typeFiche === 'module' && (
          <div className="grid gap-2 sm:grid-cols-3 sm:items-center">
            <div>
              <Input placeholder="Technologie de cellule" value={vals.techno_cellule ?? ''}
                     onChange={(e) => setVal('techno_cellule', e.target.value)} />
              <ErreurChamp champ="techno_cellule" />
            </div>
            <div>
              <Input placeholder={LIBELLE_SERRAGE_SOURCE} aria-label={LIBELLE_SERRAGE_SOURCE}
                     value={vals.serrage_source ?? ''}
                     onChange={(e) => setVal('serrage_source', e.target.value)} />
              <ErreurChamp champ="serrage_source" />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox id="fiche-bifacial" checked={Boolean(vals.bifacial)}
                        onCheckedChange={(v) => setVal('bifacial', Boolean(v))}
                        aria-label="Bifacial" />
              <Label htmlFor="fiche-bifacial" className="font-normal">Bifacial</Label>
              <ErreurChamp champ="bifacial" />
            </div>
          </div>
        )}

        {typeFiche === 'onduleur' && (
          <div className="min-w-48">
            <Select value={vals.ond_phases || '__none'}
                    onValueChange={(v) => setVal('ond_phases', v === '__none' ? '' : v)}>
              <SelectTrigger aria-label="Phases"><SelectValue placeholder="— Phases —" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">— Phases —</SelectItem>
                <SelectItem value="1">Monophasé</SelectItem>
                <SelectItem value="3">Triphasé</SelectItem>
              </SelectContent>
            </Select>
            <ErreurChamp champ="ond_phases" />
          </div>
        )}

        </ErreursChamps.Provider>

        <div className="flex flex-col gap-1.5">
          <FileUpload accept="application/pdf" onFiles={(files) => setPdfFile(files[0] || null)}
                      hint="Fiche PDF constructeur (optionnel)" />
          {pdfFile && (
            <p className="text-xs text-muted-foreground">Fichier sélectionné : {pdfFile.name}</p>
          )}
          {!pdfFile && pdfActuelUrl && (
            <a href={pdfActuelUrl} target="_blank" rel="noopener noreferrer"
               className="inline-flex w-fit items-center gap-1 text-xs text-primary-text hover:underline">
              Voir le PDF actuel <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          )}
        </div>

        {(!editingId || modifie) && (
          <div>
            <Button type="button" loading={busy} onClick={enregistrer}>
              <Plus /> {editingId ? 'Enregistrer les modifications' : 'Ajouter la fiche'}
            </Button>
          </div>
        )}
      </div>}
    </CarteContenu>
  )
}

// ── Remplacement de masse d'un composant (XMFG19) ────────────────────────────
// Dialogue préview (dry_run) → confirmer : remplace un produit par un autre
// dans TOUTES les nomenclatures (kits stock + kits de pré-assemblage), avec
// ratio de quantité optionnel. L'application est atomique côté serveur et
// chaque kit modifié crée sa révision (XMFG18).
function RemplacementComposant() {
  const [produits, setProduits] = useState([])
  const [ancien, setAncien] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [ratio, setRatio] = useState('')
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(null)

  const [echec, setEchec] = useState(null)
  const chargerProduits = () => lireProduits()
    .then((rows) => { setProduits(rows); setEchec(null) })
    .catch((e) => setEchec(e || true))
  useEffect(() => { chargerProduits() }, [])

  const payload = () => ({
    produit_ancien: ancien,
    produit_nouveau: nouveau,
    ...(ratio ? { ratio_quantite: ratio } : {}),
  })

  const previsualiser = async () => {
    if (!ancien || !nouveau) { setError('Choisissez les deux produits.'); return }
    setBusy(true); setError(null); setDone(null)
    try {
      const r = await stockApi.remplacerComposantKits({ ...payload(), dry_run: true })
      setPreview(r.data)
    } catch (e) { setError(frErr(e, 'La préview a échoué.')); setPreview(null) }
    finally { setBusy(false) }
  }

  const confirmer = async () => {
    setBusy(true); setError(null)
    try {
      const r = await stockApi.remplacerComposantKits({ ...payload(), dry_run: false })
      setDone(r.data); setPreview(null)
    } catch (e) { setError(frErr(e, 'Le remplacement a échoué.')) }
    finally { setBusy(false) }
  }

  const lignes = (res) => [
    ...(res?.kits_stock ?? []).map((k) => ({ ...k, module: 'Kit stock' })),
    ...(res?.kits_installations ?? []).map((k) => ({ ...k, module: 'Pré-assemblage' })),
  ]

  return (
    <CarteContenu contenu="pt-4 sm:pt-5">
      <SectionTitle label="Remplacement de composant (nomenclatures)"
        icon={<><path d="M16 3h5v5" /><path d="M8 3H3v5" /><path d="M21 3l-7 7" /><path d="M3 3l7 7" /><path d="M16 21h5v-5" /><path d="M8 21H3v-5" /><path d="M21 21l-7-7" /><path d="M3 21l7-7" /></>} />
      <p className="mb-3.5 text-[11.5px] text-muted-foreground">
        Remplace un produit par un autre dans toutes les nomenclatures
        (kits stock et kits de pré-assemblage). Prévisualisez d&apos;abord les
        kits touchés, puis remplacez : tout change en une fois et chaque kit
        modifié garde une révision de sa composition.
      </p>

      <EchecLecture erreur={echec} onRetry={chargerProduits} />
      {!echec && <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <Select value={ancien || '__none'} onValueChange={(v) => { setAncien(v === '__none' ? '' : v); setPreview(null) }}>
            <SelectTrigger aria-label="Produit remplacé"><SelectValue placeholder="— Produit remplacé —" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">— Produit remplacé —</SelectItem>
              {produits.map((p) => (
                <SelectItem key={p.id} value={String(p.id)}>{p.nom}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-48 flex-1">
          <Select value={nouveau || '__none'} onValueChange={(v) => { setNouveau(v === '__none' ? '' : v); setPreview(null) }}>
            <SelectTrigger aria-label="Produit de remplacement"><SelectValue placeholder="— Produit de remplacement —" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">— Produit de remplacement —</SelectItem>
              {produits.filter((p) => String(p.id) !== ancien).map((p) => (
                <SelectItem key={p.id} value={String(p.id)}>{p.nom}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-32">
          <Input type="number" step="any" inputMode="decimal" min="0"
                 placeholder="Ratio qté (opt.)" value={ratio}
                 onChange={(e) => { setRatio(e.target.value); setPreview(null) }} />
        </div>
        <Button type="button" loading={busy} variant="outline" onClick={previsualiser}>
          Prévisualiser
        </Button>
      </div>}

      {error && (
        <div role="alert" className="mt-2 rounded-lg border border-destructive/30 bg-destructive/10 p-2 text-sm text-destructive">{error}</div>
      )}

      {preview && (
        lignes(preview).length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Aucune nomenclature n&apos;utilise ce produit.
          </p>
        ) : (
          <div className="mt-3">
            <TableauLignes enveloppe="pe-grand-tableau rounded-lg border border-border" className="w-full min-w-[28rem] text-sm"
              tete={(
                <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Kit impacté</th>
                    <th className="px-3 py-2 text-left font-semibold">Module</th>
                    <th className="px-3 py-2 text-right font-semibold">Qté avant</th>
                    <th className="px-3 py-2 text-right font-semibold">Qté après</th>
                  </tr>
                </thead>
              )}>
              {lignes(preview).map((k) => (
                <tr key={`${k.module}-${k.kit_id}`} className="border-t border-border">
                  <td className="px-3 py-2">{k.kit_nom}</td>
                  <td className="px-3 py-2 text-xs">{k.module}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{k.quantite_avant}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{k.quantite_apres}</td>
                </tr>
              ))}
            </TableauLignes>
            <div className="mt-2 flex items-center gap-2">
              <Button type="button" loading={busy} onClick={confirmer}>
                Remplacer le composant dans {preview.nb_total} kit{preview.nb_total > 1 ? 's' : ''}
              </Button>
              <Button type="button" variant="outline" onClick={() => setPreview(null)}>Annuler</Button>
            </div>
          </div>
        )
      )}

      {done && (
        <div className="mt-3 rounded-lg border border-border bg-muted/40 p-2 text-sm">
          Remplacement appliqué à {done.nb_total} nomenclature{done.nb_total > 1 ? 's' : ''}
          {' '}(« {done.produit_ancien} » → « {done.produit_nouveau} »).
        </div>
      )}
    </CarteContenu>
  )
}

export default function DonneesSection() {
  const navigate = useNavigate()
  const { admin } = useDroitsReglages() // sessions d'inventaire, export : `IsAdminRole` au serveur
  const peutEcrireStock = useDroitMetier('stock_modifier') // fiches et nomenclatures
  return (
    <div className="flex flex-col gap-4">
      {admin && <InventaireSessions />}
      <KitExplosion />
      <FichesTechniques peutEcrire={peutEcrireStock} peutSupprimer={admin} />

      {/* Export / sauvegarde : surface existante (page dédiée, administrateur seul). */}
      {admin && <CarteContenu contenu="pt-4 sm:pt-5">
        <SectionTitle label="Export & sauvegarde"
          icon={<><path d="M21 8v13H3V8" /><path d="M1 3h22v5H1z" /><path d="M10 12h4" /></>} />
        <p className="mb-3 text-[11.5px] text-muted-foreground">
          Exportez vos données par objet ou générez une sauvegarde ZIP
          complète (prix d&apos;achat et marges jamais inclus).
        </p>
        <Button type="button" variant="outline" onClick={() => navigate('/parametres/export')}>
          <Archive className="size-4" aria-hidden="true" />
          Ouvrir l&apos;export / sauvegarde
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </Button>
      </CarteContenu>}

      {/* TP-43 — les gestes qui écrasent beaucoup de données : en bas, à part. */}
      {peutEcrireStock && <section aria-labelledby="donnees-gestes-a-risque"
               className="mt-4 flex flex-col gap-2 border-t border-border pt-4">
        <h3 id="donnees-gestes-a-risque" className="text-sm font-semibold text-destructive">
          Gestes à risque
        </h3>
        <RemplacementComposant />
      </section>}
    </div>
  )
}
