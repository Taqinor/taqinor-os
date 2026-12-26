import { useState, useEffect, useRef, useCallback } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Plus, X, Star, Trash2, Pencil, ImagePlus } from 'lucide-react'
import {
  createProduit,
  updateProduit,
  fetchCategories,
  fetchFournisseurs,
  createCategorie,
  createFournisseur,
} from '../../features/stock/store/stockSlice'
import { useIsAdmin } from '../../hooks/useHasPermission'
import { usePermissionAchats, useVoitPrixAchat } from '../../features/stock/useVoitPrixAchat'
import stockApi from '../../api/stockApi'
import { lireToutesLesPages } from '../../utils/fetchAllPages'
import { formatMAD, formatPercent } from '../../lib/format'
import {
  Button, Badge, Switch,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
  Form, FormSection, FormField, useDirtyGuard, confirmLeaveIfDirty,
  Input, Textarea, Label,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  toast,
} from '../../ui'
import { isDirty } from '../../ui/form-utils'
import { compressImage, validateFile } from '../../ui/file-utils'
import { frenchError } from '../../lib/frenchError'
import { useServerFieldErrors } from '../../hooks/useServerFieldErrors'
import CustomFieldsInput from '../../components/CustomFieldsInput'
import ChampsRendementEtPvMaxOnduleur from './ChampsRendementEtPvMaxOnduleur'
import FicheChampsElectriques from './FicheChampsElectriques'
import ImportFichePvsyst from './ImportFichePvsyst'
// PVOND (fondateur 18/08) — la classification produit reste UNE seule
// source : la même que le générateur de devis, jamais réimplémentée ici.
import { classifyProduct, isPompe } from '../../features/ventes/calc/classification.js'
import { libellesTarifForfaitaire, libelleRoleDevis, aideRoleDevis, useChampInitial } from '../../features/stock/libellesProduitCi.js'
// STKCAT20 — la même source que le sélecteur de structures (STKCAT11) : la
// famille RÉELLE d'un produit vient de sa catégorie TYPÉE, jamais du seul nom.
import {
  typeOfProduit, erreursCourbePompe, ROLES_POMPAGE, TYPES_POMPE, ALIMENTATIONS,
  // CIQ104 — usage C&I : logique pure (catalogue.js), libellés de rôle/pose
  // servis par l'API (OPTIONS), jamais recopiés ici.
  typeFicheCi, CHAMPS_FICHE_CI, LIBELLES_FICHE_CI, choixChampFicheCi,
  estChampFicheCiNumerique, ficheCiDepuisServeur, patchFicheCi, choixDepuisOptions,
} from '../../features/stock/catalogue.js'
import api from '../../api/axios'
import {
  // PVOND-H (fondateur 19/08/2026) — la plage de tension batterie s'édite
  // désormais sur le CHAMP DÉDIÉ de FicheTechnique (ond_bat_aucune/
  // ond_bat_v_min/ond_bat_v_max), plus dans une ligne de texte de la
  // description : `plageBatterieAbsenteChamps` en lit l'état, jamais
  // `plageBatterieAbsenteLocale`/`lirePlageBatterieDescription` (conservées
  // dans pvondFicheTechnique.js pour la lecture d'une fiche pré-migration
  // côté moteur, mais plus utilisées par cet écran).
  plageBatterieAbsenteChamps,
  manquantesOnduleurLocal, typeFicheBackend, ficheFieldsVides,
  champsFicheDepuisServeur, champsFichePourType,
  // CALX355 — nouveaux champs de fiche (courbes point par point, chimie,
  // bloc optimiseur) : toute la logique reste PURE, testée par
  // pvondFicheTechnique.test.mjs (node --test).
  typeFicheFormulaire, COURBES_FICHE, CHOIX_CHIMIE_BATTERIE, ligneCourbeVide,
  erreursCourbesPourType, messageRefusFiche, LIBELLES_FICHE, CHOIX_TRI, CHAMPS_BLOC_NUMERIQUE,
} from './pvondFicheTechnique.js'
import { TYPES_EQUIPEMENT } from './typesEquipement'
import { AlerteErreurStock } from './BandeauxListeStock'
import { TableauLignes } from '../../ui/TableauDefilant'
import { useCreerUnAutre } from '../../hooks/useCreerUnAutre'
import SwitchCreerUnAutre from '../../ui/SwitchCreerUnAutre'
import { useRetraitPrixFournisseur, fmtAchatDate } from './useRetraitPrixFournisseur'
import { erreursEntiersProduit } from './validationEntiers'

/* CALX355 — saisie d'une courbe de fiche point par point : une ligne par
   point, ajout/suppression ligne par ligne, et CHAQUE erreur affichée sous
   la cellule fautive (jamais un « courbe invalide » global). Les valeurs
   restent des chaînes pendant la frappe (jamais arrondies ni rejetées) ; la
   conversion et le contrôle vivent dans `validerCourbe` (logique pure). */
function EditeurCourbeFiche({ cle, lignes, erreurs, onCellule, onAjouter, onRetirer }) {
  const spec = COURBES_FICHE[cle]
  return (
    <div className="sm:col-span-2 flex flex-col gap-2 border-t border-border pt-3"
         data-testid={`pf-courbe-${cle}`}>
      <Label>{spec.libelle}</Label>
      <p className="text-xs text-muted-foreground">{spec.aide}</p>
      {lignes.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Aucun point — courbe non publiée : le champ reste vide.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {lignes.map((ligne, i) => (
            <div key={i} className="flex flex-wrap items-start gap-2">
              {spec.colonnes.map((col) => {
                const err = erreurs?.[i]?.[col.cle]
                const idErreur = `pf-courbe-${cle}-${i}-${col.cle}-erreur`
                return (
                  <div key={col.cle} className="flex w-44 flex-col gap-1">
                    <Input type="number" step="any" inputMode="decimal"
                           placeholder={col.libelle}
                           aria-label={`${col.libelle} — point ${i + 1}`}
                           invalid={!!err}
                           aria-describedby={err ? idErreur : undefined}
                           value={ligne?.[col.cle] ?? ''}
                           onChange={(e) => onCellule(i, col.cle, e.target.value)} />
                    {err && (
                      <p id={idErreur} role="alert" className="text-xs text-destructive">{err}</p>
                    )}
                  </div>
                )
              })}
              <Button type="button" variant="ghost" size="icon"
                      aria-label={`Retirer le point ${i + 1} — ${spec.libelle}`}
                      onClick={() => onRetirer(i)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
      <Button type="button" variant="outline" size="sm" className="self-start"
              aria-label={`Ajouter un point — ${spec.libelle}`}
              onClick={onAjouter}>
        <Plus className="h-4 w-4 mr-1" /> Ajouter un point
      </Button>
    </div>
  )
}

// APX18 — photo produit : seules les images, bornées à 10 Mo — le MÊME
// plafond que la primitive plateforme `records.storage` côté serveur, pour
// qu'un refus se voie AVANT le réseau plutôt qu'en 400. `image/*` reste large
// à dessein : la compression VX77 réencode en JPEG (bord long 1600 px) ce que
// le navigateur sait décoder, HEIC d'iPhone compris, et le serveur reste
// l'autorité (octets magiques : PNG/JPEG/WebP).
// La photo est INTERNE : elle n'entre dans aucun PDF ni sortie client.
const PHOTO_ACCEPT = 'image/*'
const PHOTO_MAX_SIZE = 10 * 1024 * 1024

// STKCAT5 — libellé du type à côté du nom dans le sélecteur de catégorie
// (liste des types : ./typesEquipement.js, source unique).
const TYPE_LABEL_PAR_VALEUR = Object.fromEntries(
  TYPES_EQUIPEMENT.filter((t) => t.value !== '__none').map((t) => [t.value, t.label]))

// VX92 — « Créer un autre » : persisté par utilisateur/poste (localStorage),
// défaut OFF (comportement historique inchangé). Un salon = 10 leads/produits
// créés d'affilée ; sans ce toggle chaque création coûte un cycle
// fermer/rouvrir (~10-30 s).
const CREER_UN_AUTRE_KEY = 'taqinor.produitForm.creerUnAutre'

// VX93 — défaut intelligent : dernier taux de TVA saisi (création seulement),
// mémorisé par localStorage. Repli sur '20' (cas le plus courant) si absent.
const LAST_TVA_KEY = 'taqinor.produitForm.lastTva'
function lireLastTva() {
  try {
    return window.localStorage.getItem(LAST_TVA_KEY) || '20'
  } catch {
    return '20'
  }
}
function ecrireLastTva(v) {
  try {
    if (v !== '' && v != null) window.localStorage.setItem(LAST_TVA_KEY, String(v))
  } catch {
    // Dernier taux de TVA non mémorisé : simple confort.
    console.warn('Dernier taux de TVA non mémorisé : stockage indisponible.')
  }
}

// VX171 — traduit le message SKU (contrainte d'unicité serveur) en phrase
// française lisible AVANT de le confier à useServerFieldErrors — les autres
// champs (nom, prix_vente…) sont mappés génériquement par le hook.
function frSkuMessage(msg) {
  return /unique|already exists|existe/i.test(msg)
    ? 'Ce SKU est déjà utilisé par un autre produit.'
    : msg
}

// N17 — listes de prix multi-fournisseurs par SKU. Le prix d'achat est INTERNE
// (jamais sur un document client). Le moins cher est proposé en rédigeant un
// bon de commande. Section éditable seulement en mode édition d'un produit.
function PrixFournisseursSection({ produitId, fournisseurs, isAdmin = false }) {
  const [rows, setRows] = useState([])
  const [fId, setFId] = useState('')
  const [prix, setPrix] = useState('')
  const [error, setError] = useState(null)
  const [editId, setEditId] = useState(null)   // ligne en édition
  const [editPrix, setEditPrix] = useState('')
  // WR4 / FG58 — comparaison des fournisseurs (endpoint dédié, admin).
  const [comparaison, setComparaison] = useState(null)
  const [comparBusy, setComparBusy] = useState(false)
  // NTSCM26 — coût total d'acquisition par fournisseur (colonne additionnelle).
  const [tco, setTco] = useState([])

  const load = useCallback(() => stockApi.getProduitPrixFournisseurs(produitId)
    .then((r) => setRows(r.data ?? [])).catch(() => {}), [produitId])
  useEffect(() => { load() }, [load])

  const comparer = () => {
    setComparBusy(true); setError(null)
    stockApi.comparerFournisseurs(produitId)
      .then((r) => setComparaison(r.data ?? []))
      .catch((e) => setError(e?.response?.status === 403
        ? 'Comparaison réservée à l\'administrateur.'
        : 'Comparaison indisponible.'))
      .finally(() => setComparBusy(false))
    // NTSCM26 — colonne TCO ADDITIONNELLE : le prix nu reste la colonne de
    // référence, le TCO ajoute le coût du retard mesuré (NTSCM11) et le coût
    // qualité moyen (NTSCM9). Best-effort : indisponible = colonne « — »,
    // jamais un échec de la comparaison de prix elle-même.
    stockApi.comparerTcoFournisseurs(produitId)
      .then((r) => setTco(r.data?.fournisseurs ?? []))
      .catch(() => setTco([]))
  }

  const sorted = [...rows].sort((a, b) => Number(a.prix_achat) - Number(b.prix_achat))
  const used = new Set(rows.map((r) => String(r.fournisseur)))
  const dispo = (fournisseurs ?? []).filter((f) => !used.has(String(f.id)))
  const moinsCher = sorted.length ? Number(sorted[0].prix_achat) : 0

  const add = () => {
    setError(null)
    const p = parseFloat(prix)
    if (!fId) { setError('Choisissez un fournisseur.'); return }
    if (!Number.isFinite(p) || p <= 0) { setError('Prix d\'achat invalide.'); return }
    // Doublon de fournisseur : interdit (unicité ('produit','fournisseur')).
    if (used.has(String(fId))) {
      setError('Ce fournisseur a déjà un prix pour ce produit — modifiez-le.'); return
    }
    stockApi.createPrixFournisseur({ produit: produitId, fournisseur: fId, prix_achat: p })
      .then(() => { setFId(''); setPrix(''); return load() })
      .catch((e) => setError(e.response?.data?.detail
        ?? (e.response?.data?.fournisseur?.[0] && 'Ce fournisseur a déjà un prix pour ce produit.')
        ?? 'Échec de l\'ajout.'))
  }
  const [remove, dialogueRetrait] = useRetraitPrixFournisseur({ load, setError })  // AERR80 — retrait nommé, échec dit

  const startEdit = (r) => { setEditId(r.id); setEditPrix(String(r.prix_achat)); setError(null) }
  const cancelEdit = () => { setEditId(null); setEditPrix('') }
  const saveEdit = (id) => {
    const p = parseFloat(editPrix)
    if (!Number.isFinite(p) || p <= 0) { setError('Prix d\'achat invalide.'); return }
    stockApi.updatePrixFournisseur(id, { prix_achat: p })
      .then(() => { cancelEdit(); return load() })
      .catch((e) => setError(e.response?.data?.detail ?? 'Échec de la modification.'))
  }

  return (
    <section className="sm:col-span-2 flex flex-col gap-2 border-t border-border pt-4">
      {dialogueRetrait}
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-medium text-foreground">Prix fournisseurs (interne)</p>
        <p className="text-xs text-muted-foreground">
          Plusieurs fournisseurs possibles ; le moins cher est proposé à la commande.
          Mis à jour automatiquement à la réception d&apos;un bon de commande.
        </p>
      </div>
      {sorted.length > 0 && (
        <TableauLignes enveloppe="overflow-x-auto rounded-lg border border-border" className="w-full min-w-[30rem] text-sm"
          tete={(
            <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Fournisseur</th>
                <th className="px-3 py-2 text-left font-semibold">Prix d&apos;achat HT</th>
                <th className="px-3 py-2 text-left font-semibold">Dernier achat</th>
                <th className="w-10 px-3 py-2" />
              </tr>
            </thead>
          )}>
          {sorted.map((r, i) => {
            const ecart = (i > 0 && moinsCher > 0)
              ? ((Number(r.prix_achat) - moinsCher) / moinsCher) * 100
              : null
            return (
              <tr key={r.id} className="border-t border-border">
                <td className="px-3 py-2">
                  <span className="inline-flex items-center gap-1">
                    {r.fournisseur_nom}
                    {i === 0 && <Star className="size-3.5 fill-warning text-warning" aria-label="Le moins cher" />}
                  </span>
                </td>
                <td className="px-3 py-2 tabular-nums">
                  {editId === r.id ? (
                    <Input type="number" min="0" step="any" inputMode="decimal" className="h-8 w-28"
                           value={editPrix} onChange={(e) => setEditPrix(e.target.value)} />
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      {formatMAD(r.prix_achat, { withSymbol: false })} DH
                      {ecart != null && ecart > 0 && (
                        <span className="text-xs text-warning">+{formatPercent(ecart, { decimals: 0 })} vs le moins cher</span>
                      )}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-muted-foreground">{fmtAchatDate(r.date_dernier_achat)}</td>
                <td className="px-3 py-2">
                  {editId === r.id ? (
                    <span className="flex gap-1">
                      <Button type="button" variant="outline" size="sm" onClick={() => saveEdit(r.id)}>OK</Button>
                      <Button type="button" variant="ghost" size="sm" onClick={cancelEdit}>×</Button>
                    </span>
                  ) : (
                    <span className="flex gap-0.5">
                      <Button type="button" variant="ghost" size="icon" className="size-7"
                              aria-label="Modifier le prix" onClick={() => startEdit(r)}>
                        <Pencil className="size-3.5" />
                      </Button>
                      {isAdmin && <Button type="button" variant="ghost" size="icon" className="size-7"
                              aria-label="Supprimer" onClick={() => remove(r)}>{/* ADRG37 : admin seul */}
                        <Trash2 className="text-destructive" />
                      </Button>}
                    </span>
                  )}
                </td>
              </tr>
            )
          })}
        </TableauLignes>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <Select value={fId || '__none'} onValueChange={(v) => setFId(v === '__none' ? '' : v)}>
            <SelectTrigger><SelectValue placeholder="— Fournisseur —" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">— Fournisseur —</SelectItem>
              {dispo.map((f) => <SelectItem key={f.id} value={String(f.id)}>{f.nom}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Input type="number" min="0" step="any" inputMode="decimal" className="w-40"
               placeholder="Prix d'achat HT" value={prix} onChange={(e) => setPrix(e.target.value)} />
        <Button type="button" variant="outline" onClick={add}>Ajouter</Button>
        {isAdmin && (
          <Button type="button" variant="ghost" loading={comparBusy} onClick={comparer}>
            Comparer (interne)
          </Button>
        )}
      </div>

      {comparaison && (
        comparaison.length === 0 ? (
          <p className="text-xs text-muted-foreground">Aucun prix fournisseur à comparer.</p>
        ) : (
          <TableauLignes enveloppe="overflow-x-auto rounded-lg border border-border" className="w-full min-w-[24rem] text-sm"
            tete={(
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Rang</th>
                  <th className="px-3 py-2 text-left font-semibold">Fournisseur</th>
                  <th className="px-3 py-2 text-left font-semibold">Prix d&apos;achat HT</th>
                  {/* NTSCM26 — le TCO COMPLÈTE le prix nu, il ne le remplace jamais. */}
                  <th className="px-3 py-2 text-left font-semibold" title="Prix nu + coût du retard mesuré + coût qualité moyen">TCO (interne)</th>
                  <th className="px-3 py-2 text-left font-semibold">Dernier achat</th>
                </tr>
              </thead>
            )}>
            {comparaison.map((c, i) => (
              <tr key={c.fournisseur_id} className="border-t border-border">
                <td className="px-3 py-2 tabular-nums">
                  {i === 0 ? <Star className="size-3.5 fill-warning text-warning" aria-label="Le moins cher" /> : i + 1}
                </td>
                <td className="px-3 py-2">{c.fournisseur_nom}</td>
                <td className="px-3 py-2 tabular-nums">{formatMAD(c.prix_achat, { withSymbol: false })} DH</td>
                <td className="px-3 py-2 tabular-nums">
                  {(() => {
                    const t = tco.find((x) => x.fournisseur_id === c.fournisseur_id)
                    return t ? `${formatMAD(t.tco, { withSymbol: false })} DH` : '—'
                  })()}
                </td>
                <td className="px-3 py-2 text-muted-foreground">
                  {c.date_dernier_achat ? new Date(c.date_dernier_achat).toLocaleDateString('fr-FR') : '—'}
                </td>
              </tr>
            ))}
          </TableauLignes>
        )
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-2 text-sm text-destructive">
          {error}
        </div>
      )}
    </section>
  )
}

// ── ASTK230 — champs maîtres de la fiche produit ─────────────────────────────
// Valeurs de saisie (chaînes / booléens) depuis le produit SERVEUR, puis
// conversion vers la forme API — et SEULEMENT pour les champs modifiés.
const MAITRES_TEXTE_NULLABLE = ['role_devis', 'code_barres', 'code_sh', 'pays_origine', 'periodicite_defaut']
const MAITRES_TEXTE = ['unite_stock', 'avertissement_vente', 'politique_facturation_achat', 'classe_danger']
const MAITRES_BOOLEENS = ['avertissement_bloquant', 'suivi_serie', 'louable', 'est_recurrent']
const MAITRES_DECIMAUX = ['tarif_location_jour', 'tarif_location_semaine', 'tarif_location_mois']

function champsMaitresInitiaux(produit) {
  const out = {}
  for (const k of [...MAITRES_TEXTE_NULLABLE, ...MAITRES_TEXTE]) out[k] = produit?.[k] ?? ''
  for (const k of MAITRES_BOOLEENS) out[k] = !!produit?.[k]
  for (const k of MAITRES_DECIMAUX) out[k] = produit?.[k] != null ? String(produit[k]) : ''
  out.quantite_reappro_cible = produit?.quantite_reappro_cible != null ? String(produit.quantite_reappro_cible) : ''
  out.paliers_prix_vente = (Array.isArray(produit?.paliers_prix_vente) ? produit.paliers_prix_vente : [])
    .map((p) => ({
      seuil_min: p?.seuil_min != null ? String(p.seuil_min) : '',
      seuil_max: p?.seuil_max != null ? String(p.seuil_max) : '',
      prix_vente_ttc: p?.prix_vente_ttc != null ? String(p.prix_vente_ttc) : '',
    }))
  return out
}

function champsMaitresModifies(fields, initiaux) {
  const out = {}
  const change = (k) => JSON.stringify(fields[k]) !== JSON.stringify(initiaux[k])
  for (const k of MAITRES_TEXTE_NULLABLE) if (change(k)) out[k] = fields[k].trim() || null
  for (const k of MAITRES_TEXTE) if (change(k)) out[k] = fields[k].trim()
  for (const k of MAITRES_BOOLEENS) if (change(k)) out[k] = !!fields[k]
  for (const k of MAITRES_DECIMAUX) if (change(k)) out[k] = fields[k] !== '' ? fields[k] : null
  if (change('quantite_reappro_cible')) {
    out.quantite_reappro_cible = fields.quantite_reappro_cible !== '' ? Number(fields.quantite_reappro_cible) : null
  }
  if (change('paliers_prix_vente')) {
    out.paliers_prix_vente = fields.paliers_prix_vente.map((p) => ({
      seuil_min: p.seuil_min !== '' ? Number(p.seuil_min) : null,
      seuil_max: p.seuil_max !== '' ? Number(p.seuil_max) : null,
      prix_vente_ttc: p.prix_vente_ttc,
    }))
  }
  return out
}

/* Après une réponse perdue : le serveur porte-t-il déjà ce que ce formulaire voulait enregistrer ? Seules les
   valeurs changées depuis l'ouverture comptent ; vide, `null` et objet vide se valent, « 7200 » vaut « 7200.00 ». */
function valeurNue(v) {
  if (v === null || v === undefined || v === '') return null
  if (typeof v !== 'object') return typeof v !== 'boolean' && /^-?\d+(\.\d+)?$/.test(v) && (typeof v === 'number' || String(v).includes('.')) ? Number(v) : v
  if (!Array.isArray(v) && 'id' in v) return valeurNue(v.id)
  const paires = Object.entries(v).map(([k, x]) => [k, valeurNue(x)]).filter(([, x]) => x !== null).sort()
  return paires.length ? JSON.stringify(paires) : null
}
const memeValeur = (a, b) => {
  const [x, y] = [valeurNue(a), valeurNue(b)]
  return x === null || y === null ? x === y : typeof x === 'number' || typeof y === 'number' ? Number(x) === Number(y) : x === y
}
function dejaEnregistre(voulu, avant, serveur) {
  const cle = (k) => (k === 'categorie_id' || k === 'fournisseur_id' ? k.slice(0, -3) : k)
  const changes = Object.keys(voulu).filter((k) => k !== 'lock_version' && !memeValeur(voulu[k], avant[cle(k)]))
  return changes.length > 0 && changes.every((k) => memeValeur(voulu[k], serveur[cle(k)]))
}

export default function ProduitForm({ produit = null, onClose, onSaved, champInitial = null }) {
  const dispatch = useDispatch(); useChampInitial(champInitial) // CCAT12
  const { categories, fournisseurs, produits } = useSelector(s => s.stock)
  const isAdmin = useIsAdmin()
  const isEdit = !!produit
  // ASTK21 (D-ASTK-3) — changer le prix de vente d'un produit existant exige
  // `catalogue_prix_modifier` (le serveur refuse sinon, 403) : champ figé.
  const peutModifierPrix = usePermissionAchats('catalogue_prix_modifier')
  // D-ACAL-152 — `prixVenteMasque` : fiche servie SANS prix de vente (Technicien) → aucun prix exigé.
  const prixVenteFige = isEdit && !peutModifierPrix, voitPrixAchat = useVoitPrixAchat(), prixVenteMasque = isEdit && !('prix_vente' in produit)  // ADRG142

  const [saving, setSaving] = useState(false)
  // VX171 — vérité serveur → champ ; le rouge s'efface à la frappe.
  const { errors, setErrors, setFromResponse, clearField } = useServerFieldErrors()
  // B14 — la fiche telle qu'ouverte, et la trace d'un envoi resté sans réponse.
  const [ficheOuverte] = useState(produit)
  const reponsePerdue = useRef(false)

  // VX92 — « Créer un autre » : uniquement pertinent à la création (jamais en
  // édition), persisté (localStorage), défaut OFF.
  const [creerUnAutre, changerCreerUnAutre] = useCreerUnAutre(CREER_UN_AUTRE_KEY, !isEdit, { avertir: true })
  const nomRef = useRef(null)

  // VX249(b) — tva : 1 des 4 champs VX93 exactement (avec owner/ville sur
  // LeadForm.jsx et payMode sur FactureList.jsx). « Suggéré » n'a de sens
  // qu'à la création (VX93 ne pré-remplit jamais en édition).
  const [tvaTouched, setTvaTouched] = useState(false)
  const [tvaFocused, setTvaFocused] = useState(false)
  const tvaSuggested = !isEdit && !tvaTouched

  const [newCatName, setNewCatName] = useState('')
  // STKCAT5 — type + ordre en un geste ; défauts (« Non typée », 100) gardent
  // le chemin rapide « juste un nom » utilisable exactement comme avant.
  const [newCatType, setNewCatType] = useState('__none')
  const [newCatOrdre, setNewCatOrdre] = useState(100)
  const [showNewCat, setShowNewCat] = useState(false)
  const [catSaving, setCatSaving] = useState(false)
  const [catError, setCatError] = useState(null)
  const newCatRef = useRef(null)

  const [newFouName, setNewFouName] = useState('')
  const [showNewFou, setShowNewFou] = useState(false)
  const [fouSaving, setFouSaving] = useState(false)
  const [fouError, setFouError] = useState(null)
  const newFouRef = useRef(null)

  const initialFields = {
    nom:            produit?.nom            ?? '',
    sku:            produit?.sku            ?? '',
    // APX20 — `marque` et `garantie` (TEXTE) existaient au modèle et
    // alimentaient déjà les fiches produits des PDF de devis, mais AUCUN écran
    // ne permettait de les saisir : la création rapide promettait « vous
    // pourrez compléter (catégorie, marque, garantie…) plus tard depuis
    // Stock » et Stock ne le permettait pas. Promesse tenue ici.
    marque:         produit?.marque         ?? '',
    garantie:       produit?.garantie       ?? '',
    description:    produit?.description    ?? '',
    prix_vente:     String(produit?.prix_vente  ?? ''),
    prix_achat:     String(produit?.prix_achat  ?? '0'),
    // L-STOCKUI (fondateur 24/08) — tarification forfaitaire par composition
    // (partie fixe + partie par panneau, DH HT) : nullable, vide par défaut —
    // ne remplace le prix de vente que si le fondateur les renseigne.
    prix_fixe_ht:        produit?.prix_fixe_ht        != null ? String(produit.prix_fixe_ht)        : '',
    prix_par_panneau_ht: produit?.prix_par_panneau_ht != null ? String(produit.prix_par_panneau_ht) : '',
    // VX93 — nouveau produit : dernier taux TVA saisi (localStorage, défaut 20 %) ;
    // l'édition conserve la valeur existante (y compris « Sans TVA »).
    // Le serveur sert « 20.00 » ; la liste des taux dit « 20 ».
    tva:            produit?.tva != null ? String(Number(produit.tva)) : (isEdit ? '' : lireLastTva()),
    quantite_stock: String(produit?.quantite_stock ?? '0'),
    seuil_alerte:   String(produit?.seuil_alerte  ?? '0'),
    categorie_id:   produit?.categorie?.id  ? String(produit.categorie.id) : '',
    fournisseur_id: produit?.fournisseur?.id ? String(produit.fournisseur.id) : '',
    garantie_mois:            produit?.garantie_mois != null ? String(produit.garantie_mois) : '',
    garantie_production_mois: produit?.garantie_production_mois != null ? String(produit.garantie_production_mois) : '',
    // STKCAT20 — spécifications pompage : champs PLATS du modèle Produit
    // (pas de FicheTechnique), donc dans `fields`/le payload principal comme
    // les autres, éditables dès la création comme le reste de l'écran.
    pompe_cv:   produit?.pompe_cv   != null ? String(produit.pompe_cv)   : '',
    hmt_m:      produit?.hmt_m      != null ? String(produit.hmt_m)      : '',
    debit_m3j:  produit?.debit_m3j  != null ? String(produit.debit_m3j)  : '',
    pompe_kw:   produit?.pompe_kw   != null ? String(produit.pompe_kw)   : '',
    tension_v:  produit?.tension_v  != null ? String(produit.tension_v) : '',
    // AGR105 — champs structurés pompage (AGR100) : vide = « non publié »,
    // jamais un défaut. La provenance de la courbe (document / date / page)
    // et la fréquence de référence se saisissent à plat, partent en objet.
    role_pompage:  produit?.role_pompage  ?? '',
    type_pompe:    produit?.type_pompe    ?? '',
    alimentation:  produit?.alimentation  ?? '',
    courbe_frequence_hz: produit?.courbe_frequence_hz != null ? String(produit.courbe_frequence_hz) : '',
    courbe_source_document: produit?.courbe_source?.document ?? '',
    courbe_source_date:     produit?.courbe_source?.date ?? '',
    courbe_source_page:     produit?.courbe_source?.page != null ? String(produit.courbe_source.page) : '',
    // CIQ104 — usage C&I (contrat produit_ci.json) : vide = non déclaré.
    role_ci:   produit?.role_ci   ?? '',
    type_pose: produit?.type_pose ?? '',
    delai_appro_jours: produit?.delai_appro_jours != null ? String(produit.delai_appro_jours) : '',
    // ASTK230 (C-ASTK-045, CAT-8) — champs maîtres LUS par les consommateurs
    // (générateur, comptoir, achats, rangement, réappro, location, contrats)
    // mais jusqu'ici sans geste d'écriture. Seuls ceux MODIFIÉS partent au
    // PATCH (`champsMaitresModifies`) : enregistrer sans toucher laisse
    // l'objet serveur identique.
    ...champsMaitresInitiaux(produit),
  }
  const [initialFieldsSnapshot] = useState(initialFields)
  const [fields, setFields] = useState(initialFields)

  // STKCAT20 — courbe constructeur : saisie assistée en table débit/HMT,
  // convertie en `{debits_m3h: [...], hmt_m: [...]}` au submit (jamais
  // renvoyée telle quelle : le garde serveur — miroir de l'admin — refuse de
  // toute façon la vider silencieusement). Deux lignes vides par défaut pour
  // que la forme (≥ 2 points) attendue par `debitAtHmt` soit visible d'emblée ;
  // ajout/suppression libres, jamais de nombre imposé/arrondi à la saisie.
  const courbeInitiale = () => {
    const c = produit?.courbe_pompe
    if (c && Array.isArray(c.debits_m3h) && c.debits_m3h.length
        && Array.isArray(c.hmt_m) && c.hmt_m.length === c.debits_m3h.length) {
      return c.debits_m3h.map((d, i) => ({
        debit: d != null ? String(d) : '',
        hmt:   c.hmt_m[i] != null ? String(c.hmt_m[i]) : '',
      }))
    }
    return [{ debit: '', hmt: '' }, { debit: '', hmt: '' }]
  }
  const [courbeRows, setCourbeRows] = useState(courbeInitiale)
  const setCourbeRow = (i, cle, valeur) => setCourbeRows(
    rows => rows.map((r, idx) => (idx === i ? { ...r, [cle]: valeur } : r)))
  const ajouterCourbeRow = () => setCourbeRows(rows => [...rows, { debit: '', hmt: '' }])
  const retirerCourbeRow = (i) => setCourbeRows(rows => rows.filter((_, idx) => idx !== i))

  // WIR67 — champs personnalisés du module « produit » (le backend valide/
  // persiste `custom_data` du Produit, même motif que Lead/Client).
  const [customData, setCustomData] = useState(produit?.custom_data || {})

  // ── APX18 — photo produit ────────────────────────────────────────────────
  // `photoFile` = nouvelle image choisie (déjà compressée VX77) ; `photoRetiree`
  // = l'utilisateur a supprimé la photo existante. Les deux sont envoyés APRÈS
  // la création/mise à jour (un PATCH multipart séparé — le payload JSON ne
  // peut pas porter de fichier). Aucune des deux n'entre dans un PDF.
  const [photoFile, setPhotoFile] = useState(null)
  const [photoApercu, setPhotoApercu] = useState(null)   // objectURL local
  const [photoRetiree, setPhotoRetiree] = useState(false)
  const [photoErreur, setPhotoErreur] = useState(null)
  const photoInputRef = useRef(null)
  // URL servie par l'action authentifiée quand une photo est déjà enregistrée.
  const photoExistante = (!photoRetiree && !photoApercu) ? (produit?.image_url ?? null) : null

  // L'objectURL de l'aperçu est révoqué dès qu'il est remplacé/abandonné :
  // sans ça chaque essai de photo fuit un blob pour la durée de la session.
  useEffect(() => () => { if (photoApercu) URL.revokeObjectURL(photoApercu) }, [photoApercu])

  const choisirPhoto = async (file) => {
    setPhotoErreur(null)
    if (!file) return
    const check = validateFile(file, { accept: PHOTO_ACCEPT, maxSize: PHOTO_MAX_SIZE })
    if (!check.ok) { setPhotoErreur(check.message); return }
    // VX77 — compression cliente : une photo d'appareil moderne fait 4-8 Mo,
    // intenable sur la 3G rurale. Le helper est un passthrough silencieux si
    // le canvas n'est pas disponible — il ne fait JAMAIS échouer l'envoi.
    const compresse = await compressImage(file)
    setPhotoFile(compresse)
    setPhotoRetiree(false)
    setPhotoApercu((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(compresse) : null
    })
  }

  const retirerPhoto = () => {
    setPhotoErreur(null)
    setPhotoFile(null)
    setPhotoApercu((prev) => { if (prev) URL.revokeObjectURL(prev); return null })
    // Ne marque « retirée » que s'il y avait bien une photo enregistrée :
    // annuler un choix local ne doit pas déclencher un PATCH de suppression.
    setPhotoRetiree(!!produit?.image_url)
    if (photoInputRef.current) photoInputRef.current.value = ''
  }

  // ── PVOND (fondateur 18/08) — section « Fiche technique » ──────────────────
  // Complétée en SECOND, après le produit, exactement comme la photo APX18 :
  // un échec d'enregistrement de la fiche ne perd JAMAIS le produit déjà
  // sauvegardé. `ficheId` = id de la `FicheTechnique` (PV5) existante, ou
  // `null` si ce produit n'en a pas encore. `ficheChargee` évite d'afficher
  // l'indicateur de complétude une fraction de seconde avec des champs
  // encore vides pendant le chargement (même garde que ProduitDetail.jsx).
  const [ficheId, setFicheId] = useState(null)
  const [ficheFields, setFicheFields] = useState(ficheFieldsVides())
  // Vrai « en attente » UNIQUEMENT en édition d'un produit persisté : les
  // autres cas n'ont rien à charger (règle react-hooks/set-state-in-effect —
  // pas de setState synchrone dans le corps de l'effet).
  const [ficheChargee, setFicheChargee] = useState(!isEdit || !produit?.id)
  // CALX355 — `type_fiche` de la fiche ENREGISTRÉE (une fiche déjà typée
  // « optimiseur » garde son bloc même si le nom ne le dit pas), et drapeau
  // « une tentative d'enregistrement a eu lieu » : les erreurs de courbe ne
  // s'affichent qu'après elle (le rouge ne ment pas pendant la frappe —
  // VX171), puis se recalculent en direct à chaque correction.
  const [ficheTypeServeur, setFicheTypeServeur] = useState('')
  const [courbesTentees, setCourbesTentees] = useState(false)
  // CIQ104 — champs C&I de la fiche : l'état SERVEUR relu (`ficheCiInitial`)
  // et la saisie (`ficheCi`) ; seul l'écart part en PATCH (rien → aucun appel).
  const [ficheCiInitial, setFicheCiInitial] = useState(() => ficheCiDepuisServeur(null))
  const [ficheCi, setFicheCi] = useState(() => ficheCiDepuisServeur(null))
  const setFicheCiField = (k, v) => setFicheCi((f) => ({ ...f, [k]: v }))
  // CIQ104 — libellés FR des rôles C&I / types de pose : servis par l'API
  // (choix de `role_ci` / `type_pose` lus par OPTIONS) — aucun miroir JS.
  const [choixCi, setChoixCi] = useState({
    roles: [], poses: [],
    // ASTK230 — listes des champs maîtres, servies par l'API (OPTIONS).
    rolesDevis: [], classesDanger: [], periodicites: [], politiquesAchat: [],
  })
  useEffect(() => {
    if (typeof api?.options !== 'function') return undefined
    let active = true
    Promise.resolve(api.options('/stock/produits/'))
      .then((r) => {
        if (!active) return
        setChoixCi({
          roles: choixDepuisOptions(r?.data, 'role_ci'),
          poses: choixDepuisOptions(r?.data, 'type_pose'),
          rolesDevis: choixDepuisOptions(r?.data, 'role_devis'),
          classesDanger: choixDepuisOptions(r?.data, 'classe_danger'),
          periodicites: choixDepuisOptions(r?.data, 'periodicite_defaut'),
          politiquesAchat: choixDepuisOptions(r?.data, 'politique_facturation_achat'),
        })
      })
      .catch(() => {})
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!isEdit || !produit?.id) return undefined
    let active = true
    // ENF15 — toutes les pages (jamais la seule page 1) ; la fiche la plus récente d'abord.
    lireToutesLesPages((p) => stockApi.getFichesTechniques(produit.id, p))
      .then((liste) => {
        if (!active) return
        const f = liste[0] ?? null
        setFicheId(f?.id ?? null)
        setFicheTypeServeur(f?.type_fiche ?? '')
        setFicheFields(champsFicheDepuisServeur(f))
        setFicheCiInitial(ficheCiDepuisServeur(f))
        setFicheCi(ficheCiDepuisServeur(f))
        setFicheChargee(true)
      })
      .catch(() => { if (active) setFicheChargee(true) })
    return () => { active = false }
  }, [isEdit, produit?.id])

  // CALX357 — fiche écrite par l'import PVsyst confirmé : on recharge l'état
  // local depuis la fiche renvoyée par le serveur (même chemin que le chargement).
  const appliquerFicheImportee = (f) => {
    if (!f) return
    setFicheId(f.id ?? null)
    setFicheTypeServeur(f.type_fiche ?? '')
    setFicheFields(champsFicheDepuisServeur(f))
    setFicheCiInitial(ficheCiDepuisServeur(f))
    setFicheCi(ficheCiDepuisServeur(f))
  }
  const setFicheField = (k, v) => setFicheFields((f) => ({ ...f, [k]: v }))
  // CALX355 — courbes : ajout / modification / suppression LIGNE PAR LIGNE.
  const setCelluleCourbe = (cle, i, col, v) => setFicheFields((f) => ({
    ...f,
    [cle]: (f[cle] ?? []).map((ligne, idx) => (idx === i ? { ...ligne, [col]: v } : ligne)),
  }))
  const ajouterLigneCourbe = (cle) => setFicheFields((f) => ({
    ...f, [cle]: [...(f[cle] ?? []), ligneCourbeVide(cle)],
  }))
  const retirerLigneCourbe = (cle, i) => setFicheFields((f) => ({
    ...f, [cle]: (f[cle] ?? []).filter((_, idx) => idx !== i),
  }))

  // Type détecté depuis le NOM tapé — même classification que le générateur
  // de devis (`classifyProduct`, solar.js), jamais réimplémentée ici.
  // CALX355 — repli « optimiseur » UNIQUEMENT quand `classifyProduct` ne
  // classe pas le produit (`typeFicheFormulaire`, pvondFicheTechnique.js).
  // AGR105 — pompe / variateur de pompage : le rôle DÉCLARÉ d'abord, puis la
  // famille lue (catégorie typée, nom) tant qu'aucune fiche d'un autre type
  // n'est enregistrée.
  const categorieTapee = categories.find(c => String(c.id) === String(fields.categorie_id))
  const nomVariateur = /variateur/i.test(fields.nom) && !/afficheur/i.test(fields.nom)
  const estVariateurPompageLu = typeOfProduit({ categorie: categorieTapee }) === 'variateur'
    ? !/afficheur/i.test(fields.nom) : nomVariateur
  // Rôle de devis DÉCLARÉ d'abord, puis le nom, puis le rôle effectif serveur
  // (même ordre que `role_devis_effectif`, STKCAT21) : un onduleur nommé par
  // sa seule référence (« SUN-12K-SG05LP3 ») mais déclaré `onduleur_hybride`
  // n'avait sinon AUCUNE section fiche — donc non chiffrable dans le devis.
  const ficheType = typeFicheFormulaire({
    typeClient: fields.role_devis || classifyProduct(fields.nom) || produit?.role_devis_effectif || null, nom: fields.nom, typeFicheServeur: ficheTypeServeur,
    rolePompage: fields.role_pompage,
    estPompe: typeOfProduit({ categorie: categorieTapee }) === 'pompe' || isPompe(fields.nom),
    estVariateurPompage: estVariateurPompageLu,
  })
  const estPompeFicheType = ficheType === 'pompe'
  const estVariateurFicheType = ficheType === 'variateur_pompage'
  const estOnduleurHybride = ficheType === 'onduleur_hybride'
  const estOnduleurReseau = ficheType === 'onduleur_reseau'
  const estOnduleur = estOnduleurHybride || estOnduleurReseau
  const estPanneauFiche = ficheType === 'panneau'
  const estBatterieFiche = ficheType === 'batterie'
  const estOptimiseurFiche = ficheType === 'optimiseur'
  // CIQ104 — le bloc de fiche C&I : celui du rôle C&I DÉCLARÉ, sinon celui de
  // la fiche déjà typée C&I, sinon (onduleur réseau) les champs onduleur C&I.
  const typeFicheCiCourant = typeFicheCi(fields.role_ci)
    ?? (['limiteur', 'logger', 'protection', 'cable', 'structure'].includes(ficheTypeServeur)
      ? ficheTypeServeur : null)
    ?? (estOnduleurReseau ? 'onduleur' : null)
  const libTarif = libellesTarifForfaitaire(fields.role_ci)
  // CALX355 — erreurs de courbe du type courant, recalculées en direct.
  const erreursCourbes = erreursCourbesPourType(typeFicheBackend(ficheType), ficheFields)
  const propsCourbe = (cle) => ({
    cle,
    lignes: ficheFields[cle] ?? [],
    erreurs: courbesTentees ? erreursCourbes.parCourbe[cle] : undefined,
    onCellule: (i, col, v) => setCelluleCourbe(cle, i, col, v),
    onAjouter: () => ajouterLigneCourbe(cle),
    onRetirer: (i) => retirerLigneCourbe(cle, i),
  })
  // STKCAT20 (@after STKCAT11) — la catégorie TAPÉE dans le formulaire décide
  // en premier (`typeOfProduit`, même contrat que le sélecteur de structures
  // du devis) ; `isPompe(fields.nom)` reste un REPLI pour le catalogue pas
  // encore typé, jamais la SEULE porte d'entrée (une catégorie « Pompes »
  // explicitement choisie doit déclencher la section même si le nom tapé ne
  // contient pas « pompe »).
  const categorieChoisie = categories.find(c => String(c.id) === String(fields.categorie_id))
  const estPompeFiche = typeOfProduit({ categorie: categorieChoisie }) === 'pompe' || isPompe(fields.nom)
  const afficherFicheTechnique = estOnduleur || estPanneauFiche || estBatterieFiche || estPompeFiche
    || estOptimiseurFiche || estPompeFicheType || estVariateurFicheType
  // AGR105 — la section « Pompage » (rôle, type, alimentation, provenance de
  // la courbe) : détail seulement pour une pompe / un variateur ; le rôle se
  // déclare sur tout article du kit (sonde, clapet, bassin…).
  const roleEstPompeOuVariateur = ['pompe', 'variateur_pompage'].includes(fields.role_pompage)
  const afficherDetailPompage = roleEstPompeOuVariateur || estPompeFiche || estPompeFicheType
    || estVariateurFicheType
  // AGR105 — erreurs de courbe de pompe, recalculées en direct (selon AGR102).
  const erreursCourbePompeLive = erreursCourbePompe(courbeRows)
  const [courbePompeTentee, setCourbePompeTentee] = useState(false)

  // Plage de tension batterie : éditable ici UNIQUEMENT pour un onduleur
  // HYBRIDE (règle fondateur 18/08) — un onduleur réseau n'en porte jamais.
  // PVOND-H (19/08) — champ DÉDIÉ de FicheTechnique (ond_bat_aucune/
  // ond_bat_v_min/ond_bat_v_max), plus une ligne de texte devinée dans la
  // description libre.
  const plageBatterieActuelle = estOnduleurHybride
    ? { aucune: !!ficheFields.ond_bat_aucune, min: ficheFields.ond_bat_v_min, max: ficheFields.ond_bat_v_max }
    : null
  // RÈGLE CORRIGÉE (commit ed34ced9, ordre fondateur du 18/08) : la plage
  // n'est plus jamais réclamée à un RÉSEAU (sa famille vaut « aucune », même
  // sur un produit tout juste en cours de création — jamais besoin d'un
  // aller-retour serveur pour l'éteindre) ; un HYBRIDE reste jugé sur son
  // champ déclaré ; toute autre famille retombe sur le dernier état SERVEUR
  // connu (`plageBatterieAbsenteChamps`, testé par pvondFicheTechnique.test.mjs).
  const plageBatterieAbsente = plageBatterieAbsenteChamps({
    estHybride: estOnduleurHybride,
    estReseau: estOnduleurReseau,
    ficheFields,
    plageBatterieServeurAbsente: produit?.specs_solaire?.plage_batterie_v == null,
  })
  // PVOND — verrou de complétude, recalculé EN LOCAL pendant la frappe :
  // l'exact miroir de la bannière « Onduleur(s) non chiffrable(s) » du
  // générateur de devis (`onduleurSpecsManquantes`, solar.js), qui ne lit
  // que le dernier état SERVEUR — remplir ce formulaire éteint donc
  // visiblement l'avertissement avant même l'enregistrement.
  const manquantesOnduleur = estOnduleur
    ? manquantesOnduleurLocal({ ficheFields, garantieTexte: fields.garantie, plageBatterieAbsente })
    : []

  const dirty = isDirty(initialFieldsSnapshot, fields)
  useDirtyGuard(dirty)

  useEffect(() => {
    dispatch(fetchCategories())
    dispatch(fetchFournisseurs())
  }, [dispatch])

  useEffect(() => {
    if (showNewCat) newCatRef.current?.focus()
  }, [showNewCat])

  useEffect(() => {
    if (showNewFou) newFouRef.current?.focus()
  }, [showNewFou])

  const handleCreateCategorie = async () => {
    const nom = newCatName.trim()
    if (!nom) return
    setCatSaving(true)
    setCatError(null)
    try {
      const result = await dispatch(createCategorie({
        nom,
        type_equipement: newCatType === '__none' ? null : newCatType,
        ordre: Number(newCatOrdre) || 100,
      })).unwrap()
      setField('categorie_id', String(result.id))
      setNewCatName('')
      setNewCatType('__none')
      setNewCatOrdre(100)
      setShowNewCat(false)
    } catch (err) {
      setCatError(err?.nom?.[0] ?? err?.detail ?? 'Erreur lors de la création.')
    } finally {
      setCatSaving(false)
    }
  }

  const handleCreateFournisseur = async () => {
    const nom = newFouName.trim()
    if (!nom) return
    setFouSaving(true)
    setFouError(null)
    try {
      const result = await dispatch(createFournisseur({ nom })).unwrap()
      setField('fournisseur_id', String(result.id))
      setNewFouName('')
      setShowNewFou(false)
    } catch (err) {
      setFouError(err?.nom?.[0] ?? err?.detail ?? 'Erreur lors de la création.')
    } finally {
      setFouSaving(false)
    }
  }

  // VX171 — le rouge ne doit jamais mentir pendant que l'utilisateur corrige.
  const setField = (k, v) => { clearField(k); setFields(f => ({ ...f, [k]: v })) }
  // ASTK230 — paliers de prix de vente (lignes éditables).
  const setPalier = (i, cle, valeur) => {
    clearField('paliers_prix_vente')
    setFields(f => ({
      ...f,
      paliers_prix_vente: f.paliers_prix_vente.map((p, idx) => (idx === i ? { ...p, [cle]: valeur } : p)),
    }))
  }
  const ajouterPalier = () => setFields(f => ({
    ...f, paliers_prix_vente: [...f.paliers_prix_vente, { seuil_min: '', seuil_max: '', prix_vente_ttc: '' }],
  }))
  const retirerPalier = (i) => setFields(f => ({
    ...f, paliers_prix_vente: f.paliers_prix_vente.filter((_, idx) => idx !== i),
  }))

  // Doublon de SKU détecté localement (unicité ('company','sku') côté serveur).
  // Le serveur reste l'autorité ; ceci évite un aller-retour pour un cas courant.
  const skuTrimmed = fields.sku.trim().toLowerCase()
  const skuDuplicate = skuTrimmed
    ? (produits ?? []).find(
        (p) => p.id !== produit?.id
          && (p.sku ?? '').trim().toLowerCase() === skuTrimmed,
      )
    : null

  const validate = () => {
    const e = {}
    if (!fields.nom.trim())               e.nom        = 'Nom requis'
    // Prix de vente : doit être strictement positif (0/négatif rejeté en JS au
    // submit, jamais via min/step HTML5 qui snapperait la saisie).
    if (!prixVenteMasque && !(parseFloat(fields.prix_vente) > 0))
                                           e.prix_vente = 'Prix de vente requis (> 0)'
    if (skuDuplicate)
      e.sku = `SKU déjà utilisé par « ${skuDuplicate.nom} »`
    Object.assign(e, erreursEntiersProduit(fields, { edition: isEdit }))  // AERR87/AERR132 — « 7.5 » refusé sous le champ, jamais tronqué
    setErrors(e)
    // CALX355 — une courbe fautive bloque TOUT l'enregistrement (rien n'est
    // écrit, ni le produit ni la fiche) : l'erreur s'affiche sous la cellule
    // fautive et le bandeau la nomme. Jamais une courbe tronquée en silence.
    const courbesOk = !erreursCourbes.bandeau
    if (!courbesOk) setCourbesTentees(true)
    // AGR105 — la courbe de pompe doit être lisible (AGR102) : erreur sous la
    // cellule fautive, AUCUN envoi tant qu'elle est fausse.
    const courbePompeOk = !erreursCourbePompeLive.bandeau
    if (!courbePompeOk) setCourbePompeTentee(true)
    return Object.keys(e).length === 0 && courbesOk && courbePompeOk
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!validate()) return
    setSaving(true)
    try {
      // STKCAT20 — courbe constructeur : seules les lignes COMPLÈTES et
      // numériques comptent (une ligne à moitié remplie est ignorée plutôt que
      // de faire échouer tout l'enregistrement) ; en dessous de 2 points
      // valides on envoie `null` — le garde serveur (miroir de l'admin)
      // refusera lui-même la transition si une courbe RÉELLE existait déjà.
      const courbePointsValides = courbeRows
        .map(r => ({ debit: parseFloat(r.debit), hmt: parseFloat(r.hmt) }))
        .filter(r => Number.isFinite(r.debit) && Number.isFinite(r.hmt))
      const courbePompePayload = courbePointsValides.length >= 2 ? {
            debits_m3h: courbePointsValides.map(r => r.debit),
            hmt_m:      courbePointsValides.map(r => r.hmt),
          }
        : null
      const payload = {
        nom:            fields.nom.trim(),
        sku:            fields.sku.trim() || null,
        // APX20 — vidés → null (le modèle est nullable) : effacer une marque
        // doit vraiment l'effacer, pas y laisser une chaîne vide.
        marque:         fields.marque.trim() || null,
        garantie:       fields.garantie.trim() || null,
        description:    fields.description.trim() || null,
        prix_vente:     fields.prix_vente,
        ...(voitPrixAchat ? { prix_achat: fields.prix_achat } : {}),
        // L-STOCKUI — vidés → null (nullable côté serveur), jamais 0 : un
        // champ vide doit vraiment dire « pas de tarification forfaitaire »,
        // pas « fixe à 0 DH ».
        prix_fixe_ht:        fields.prix_fixe_ht        !== '' ? fields.prix_fixe_ht        : null,
        prix_par_panneau_ht: fields.prix_par_panneau_ht !== '' ? fields.prix_par_panneau_ht : null,
        tva:            fields.tva !== '' ? parseFloat(fields.tva) : null,
        // ASTK33 (C-ASTK-005) — le stock n'est envoyé qu'à la CRÉATION : une
        // édition de fiche ne réécrit jamais `quantite_stock` (une réception
        // arrivée entre-temps serait écrasée). Il se corrige par un mouvement
        // ou un ajustement d'inventaire tracé.
        ...(isEdit ? {} : { quantite_stock: parseInt(fields.quantite_stock) || 0 }),
        ...(isEdit ? { lock_version: produit.lock_version } : {}),  // AERR76 — verrou optimiste (409 si modifié entre-temps)
        seuil_alerte:   parseInt(fields.seuil_alerte)   || 0,
        categorie_id:   fields.categorie_id   ? parseInt(fields.categorie_id)   : null,
        fournisseur_id: fields.fournisseur_id ? parseInt(fields.fournisseur_id) : null,
        garantie_mois:            fields.garantie_mois            !== '' ? parseInt(fields.garantie_mois)            : null,
        garantie_production_mois: fields.garantie_production_mois !== '' ? parseInt(fields.garantie_production_mois) : null,
        // STKCAT20 — spécifications pompage (champs plats du modèle, jamais
        // vidés pour un produit qui n'est pas une pompe : `fields` reste
        // initialisé depuis les valeurs serveur existantes même quand la
        // section n'est pas affichée, donc rien n'est perdu pour un
        // variateur qui porte déjà `pompe_kw`/`tension_v`).
        pompe_cv:  fields.pompe_cv  !== '' ? fields.pompe_cv : null,
        hmt_m:     fields.hmt_m     !== '' ? fields.hmt_m    : null,
        debit_m3j: fields.debit_m3j !== '' ? fields.debit_m3j : null,
        pompe_kw:  fields.pompe_kw  !== '' ? fields.pompe_kw : null,
        tension_v: fields.tension_v !== '' ? parseInt(fields.tension_v) : null,
        courbe_pompe: courbePompePayload,
        // AGR105 — champs structurés pompage : vide = '' / null (non publié),
        // jamais un défaut ni un nombre arrondi.
        role_pompage: fields.role_pompage,
        type_pompe: fields.type_pompe,
        alimentation: fields.alimentation,
        courbe_frequence_hz: fields.courbe_frequence_hz !== '' ? Number(fields.courbe_frequence_hz) : null,
        courbe_source: {
          document: fields.courbe_source_document.trim(),
          date: fields.courbe_source_date || null,
          page: fields.courbe_source_page !== '' ? Number(fields.courbe_source_page) : null,
        },
        // CIQ104 — usage C&I : vide = '' / null (non déclaré, jamais un défaut).
        role_ci: fields.role_ci,
        type_pose: fields.type_pose,
        delai_appro_jours: fields.delai_appro_jours !== '' ? Number(fields.delai_appro_jours) : null,
        // WIR67 — champs personnalisés du module « produit ».
        custom_data: customData,
        // ASTK230 — seuls les champs maîtres MODIFIÉS (jamais un écrasement).
        ...champsMaitresModifies(fields, initialFieldsSnapshot),
      }
      let enregistre
      if (isEdit) {
        try {
          enregistre = await dispatch(updateProduit({ id: produit.id, data: payload })).unwrap()
        } catch (refus) {
          // B14 — « conflit » après une réponse perdue : c'est souvent notre propre envoi qui est passé.
          if (refus?.code !== 'conflit_version' || !reponsePerdue.current) throw refus
          const serveur = (await stockApi.getProduit(produit.id)).data
          if (!dejaEnregistre(payload, ficheOuverte, serveur)) throw refus
          enregistre = serveur
        }
      } else {
        enregistre = await dispatch(createProduit(payload)).unwrap()
        ecrireLastTva(fields.tva)  // VX93 — mémorise la TVA pour le prochain produit
      }
      // APX18 — la photo part en SECOND, en multipart, une fois l'id connu
      // (création) ou sur l'id existant (édition). Un échec d'upload ne perd
      // JAMAIS le produit déjà enregistré : on le signale sans annuler.
      const cibleId = enregistre?.id ?? produit?.id
      if (cibleId && (photoFile || photoRetiree)) {
        try {
          await stockApi.uploadProduitImage(cibleId, photoFile)
        } catch (errPhoto) {
          // Le serveur renvoie déjà un message français (format refusé,
          // fichier trop lourd…) : on le montre plutôt qu'un « échec ».
          const raison = errPhoto?.response?.data?.detail
          toast.error(raison
            ? `Produit enregistré, mais la photo a été refusée : ${raison}`
            : 'Produit enregistré, mais la photo n\'a pas pu être envoyée.')
        }
      }
      // PVOND (fondateur 18/08) — la fiche technique part en SECOND elle
      // aussi, même patron que la photo : un échec ne perd JAMAIS le produit
      // déjà enregistré. On n'écrit que si le type a un bloc FicheTechnique
      // ET qu'il y a quelque chose à écrire (au moins un champ rempli, ou une
      // fiche existante à mettre à jour — y compris pour la vider).
      const typeFicheServeur = typeFicheBackend(ficheType)
      // CIQ104 — id de la fiche CONNU dans ce même envoi (une fiche créée
      // juste ci-dessous reçoit ensuite les champs C&I, jamais une seconde).
      let ficheIdCourant = ficheId
      if (cibleId && typeFicheServeur) {
        const payloadFiche = champsFichePourType(ficheType, ficheFields)
        // PVOND-H — « quelque chose à écrire » ignore `ond_bat_aucune: false` :
        // c'est le DÉFAUT du booléen (non nul par contrat), pas une saisie —
        // sans ce filtre, un formulaire vierge sans fiche existante créait
        // une fiche vide à chaque enregistrement (rouge CI vitest 19/08).
        // CALX355 — idem pour un choix vide ('' : la chimie non renseignée),
        // qui n'est pas une saisie non plus.
        const aDesDonnees = Object.entries(payloadFiche).some(
          ([k, v]) => v !== null && v !== '' && !(k === 'ond_bat_aucune' && v === false))
        if (aDesDonnees || ficheId) {
          try {
            if (ficheId) {
              // `type_fiche` est reposé à chaque enregistrement : si le nom
              // tapé a changé de classification (onduleur → panneau…) entre
              // deux modifications, la fiche existante suit plutôt que de
              // rester étiquetée sur l'ancien type pendant que ces champs du
              // NOUVEAU type s'y écrivent.
              await stockApi.updateFicheTechnique(
                ficheId, { type_fiche: typeFicheServeur, ...payloadFiche })
            } else {
              const resFiche = await stockApi.createFicheTechnique({
                produit: cibleId, type_fiche: typeFicheServeur, ...payloadFiche,
              })
              ficheIdCourant = resFiche.data?.id ?? null
              setFicheId(ficheIdCourant)
            }
          } catch (errFiche) {
            // CALX355 — le refus serveur NOMME le champ fautif (libellé
            // d'écran) au lieu d'un échec muet.
            const raison = messageRefusFiche(errFiche?.response?.data)
            toast.error(raison
              ? `Produit enregistré, mais la fiche technique a été refusée — ${raison}`
              : 'Produit enregistré, mais la fiche technique n\'a pas pu être enregistrée.')
          }
        }
      }
      // CIQ104 — champs de fiche C&I : SEULS les champs modifiés partent
      // (enregistrer sans toucher = aucun PATCH). Même patron que ci-dessus :
      // un refus ne perd jamais le produit déjà enregistré.
      if (cibleId && typeFicheCiCourant) {
        const patchCi = patchFicheCi(typeFicheCiCourant, ficheCiInitial, ficheCi)
        // Une fiche existante d'un autre type (ou non typée) prend le type C&I,
        // sauf l'onduleur, déjà typé par le bloc ci-dessus.
        const retyper = typeFicheCiCourant !== 'onduleur'
          && ficheTypeServeur !== typeFicheCiCourant
        if (Object.keys(patchCi).length || (retyper && ficheIdCourant)) {
          try {
            if (ficheIdCourant) {
              await stockApi.updateFicheTechnique(ficheIdCourant, {
                ...(retyper ? { type_fiche: typeFicheCiCourant } : {}), ...patchCi,
              })
            } else {
              const resCi = await stockApi.createFicheTechnique({
                produit: cibleId, type_fiche: typeFicheCiCourant, ...patchCi,
              })
              setFicheId(resCi.data?.id ?? null)
            }
            setFicheCiInitial(ficheCi)
            setFicheTypeServeur(typeFicheCiCourant === 'onduleur' ? ficheTypeServeur : typeFicheCiCourant)
          } catch (errCi) {
            const raison = messageRefusFiche(errCi?.response?.data)
            toast.error(raison
              ? `Produit enregistré, mais la fiche commerce et industrie a été refusée — ${raison}`
              : 'Produit enregistré, mais la fiche commerce et industrie n\'a pas pu être enregistrée.')
          }
        }
      }
      onSaved?.(); if (isEdit) toast.success('Produit mis à jour.')  // AERR177
      // VX92 — « Créer un autre » (uniquement à la création) : on vide le
      // formulaire et on refocalise le champ 1 au lieu de fermer le dialog.
      if (!isEdit && creerUnAutre) {
        toast.success('Produit créé.')
        // VX93 — le formulaire vidé ré-applique la dernière TVA saisie.
        setFields({ ...initialFields, tva: lireLastTva() })
        setErrors({})
        // VX249(b) — le produit SUIVANT reçoit un NOUVEAU défaut TVA : «
        // suggéré » redevient vrai.
        setTvaTouched(false)
        // APX18 — le produit SUIVANT repart sans photo (sinon la photo du
        // précédent serait re-téléversée en boucle).
        retirerPhoto()
        // PVOND — le produit SUIVANT repart sans fiche technique (sinon
        // celle du précédent serait ré-écrite dessus).
        setFicheId(null)
        setFicheFields(ficheFieldsVides())
        setFicheTypeServeur('')
        setCourbesTentees(false)
        setFicheCiInitial(ficheCiDepuisServeur(null))
        setFicheCi(ficheCiDepuisServeur(null))
        nomRef.current?.focus()
      } else {
        onClose()
      }
    } catch (err) {
      // VX171 — mapping DRF générique (detail, champ → liste de messages ou array) ; le
      // message SKU (contrainte d'unicité) reste traduit en français lisible.
      // B14 — réponse perdue : le thunk ne rend que le message du navigateur. On le dit en français et on relit.
      if (isEdit && typeof err === 'string' && /^(Network Error|timeout |Request aborted)/.test(err)) {
        reponsePerdue.current = true
        setFromResponse({ detail: frenchError({ message: 'Network Error' }) })
        onSaved?.()
        return
      }
      const skuMsg = err && typeof err === 'object'
        ? (Array.isArray(err.sku) ? err.sku[0] : err.sku)
        : null
      setFromResponse(
        typeof skuMsg === 'string' ? { ...err, sku: frSkuMessage(skuMsg) } : (err?.code === 'conflit_version' ? { detail: err.detail } : err),
      )
    } finally {
      setSaving(false)
    }
  }

  // Indicateur de marge — GÉNÉRATEUR/INTERNE uniquement (jamais client-facing).
  const venteN = parseFloat(fields.prix_vente)
  const achatN = voitPrixAchat ? parseFloat(fields.prix_achat) : NaN
  const tvaN   = fields.tva !== '' ? parseFloat(fields.tva) : null
  const marge  = (venteN > 0 && achatN > 0) ? ((venteN - achatN) / venteN) * 100 : null
  const margeNegative = venteN > 0 && achatN > 0 && venteN < achatN

  return (
    <Dialog open onOpenChange={(o) => { if (!o) confirmLeaveIfDirty(dirty).then((ok) => ok && onClose()) }}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Éditer — ${produit.nom}` : 'Nouveau produit'}</DialogTitle>
          <DialogDescription>
            Les prix d&apos;achat et la marge sont internes — jamais sur un document client.
          </DialogDescription>
        </DialogHeader>

        <Form onSubmit={handleSubmit} className="gap-6">
          <FormSection>
            <FormField label="Nom" required htmlFor="pf-nom" error={errors.nom}>
              {/* VX240(b) — sans autofocus, la modale s'ouvrait sans qu'aucun
                  champ ne soit prêt à recevoir la frappe. */}
              <Input id="pf-nom" ref={nomRef} autoFocus invalid={!!errors.nom} value={fields.nom}
                     onChange={e => setField('nom', e.target.value)} placeholder="Nom du produit" />
            </FormField>
            <FormField label="SKU / Référence" htmlFor="pf-sku" error={errors.sku}>
              <Input id="pf-sku" invalid={!!errors.sku} value={fields.sku}
                     onChange={e => setField('sku', e.target.value)} placeholder="REF-001" />
            </FormField>

            {/* APX20 — marque : consommée par la fiche produit des PDF de devis
                (et par le groupement CATÉGORIE → MARQUE du catalogue). */}
            <FormField label="Marque" htmlFor="pf-marque" error={errors.marque}
                       hint="Apparaît sur la fiche produit des devis.">
              <Input id="pf-marque" invalid={!!errors.marque} value={fields.marque}
                     onChange={e => setField('marque', e.target.value)}
                     placeholder="JA Solar, Deye, VEICHI…" />
            </FormField>

            {/* Catégorie (avec création inline) */}
            <FormField label="Catégorie" htmlFor="pf-cat" error={catError}>
              {showNewCat ? (
                <div className="flex flex-wrap gap-1.5">
                  <Input
                    ref={newCatRef}
                    className="min-w-[9rem] flex-1"
                    value={newCatName}
                    onChange={e => setNewCatName(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleCreateCategorie() } }}
                    placeholder="Nom de la catégorie"
                  />
                  {/* STKCAT5 — type + ordre en un geste ; défauts (« Non
                      typée », 100) gardent le chemin rapide « juste un nom ». */}
                  <Select value={newCatType} onValueChange={setNewCatType}>
                    <SelectTrigger className="w-40" aria-label="Type d'équipement"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {TYPES_EQUIPEMENT.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Input type="number" step="any" inputMode="numeric" className="w-16"
                         aria-label="Ordre" value={newCatOrdre}
                         onChange={e => setNewCatOrdre(e.target.value)} />
                  <Button type="button" loading={catSaving} disabled={!newCatName.trim()}
                          onClick={handleCreateCategorie}>Créer</Button>
                  <Button type="button" variant="outline" size="icon" aria-label="Annuler"
                          onClick={() => {
                            setShowNewCat(false); setNewCatName('')
                            setNewCatType('__none'); setNewCatOrdre(100); setCatError(null)
                          }}>
                    <X />
                  </Button>
                </div>
              ) : (
                <div className="flex gap-1.5">
                  <div className="flex-1">
                    <Select value={fields.categorie_id || '__none'}
                            onValueChange={v => setField('categorie_id', v === '__none' ? '' : v)}>
                      <SelectTrigger id="pf-cat"><SelectValue placeholder="— Aucune catégorie —" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none">— Aucune catégorie —</SelectItem>
                        {categories.map(c => (
                          <SelectItem key={c.id} value={String(c.id)}>
                            {/* STKCAT5 — le type s'affiche à côté du nom
                                (« Structures & fixation — Structure »). */}
                            {c.type_equipement && TYPE_LABEL_PAR_VALEUR[c.type_equipement]
                              ? `${c.nom} — ${TYPE_LABEL_PAR_VALEUR[c.type_equipement]}`
                              : c.nom}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button type="button" variant="outline" size="icon"
                          aria-label="Créer une nouvelle catégorie" title="Créer une nouvelle catégorie"
                          onClick={() => setShowNewCat(true)}>
                    <Plus />
                  </Button>
                </div>
              )}
            </FormField>

            {/* Fournisseur (avec création inline) */}
            <FormField label="Fournisseur" htmlFor="pf-fou" error={fouError}>
              {showNewFou ? (
                <div className="flex gap-1.5">
                  <Input
                    ref={newFouRef}
                    value={newFouName}
                    onChange={e => setNewFouName(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleCreateFournisseur() } }}
                    placeholder="Nom du fournisseur"
                  />
                  <Button type="button" loading={fouSaving} disabled={!newFouName.trim()}
                          onClick={handleCreateFournisseur}>Créer</Button>
                  <Button type="button" variant="outline" size="icon" aria-label="Annuler"
                          onClick={() => { setShowNewFou(false); setNewFouName(''); setFouError(null) }}>
                    <X />
                  </Button>
                </div>
              ) : (
                <div className="flex gap-1.5">
                  <div className="flex-1">
                    <Select value={fields.fournisseur_id || '__none'}
                            onValueChange={v => setField('fournisseur_id', v === '__none' ? '' : v)}>
                      <SelectTrigger id="pf-fou"><SelectValue placeholder="— Aucun fournisseur —" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none">— Aucun fournisseur —</SelectItem>
                        {fournisseurs.map(f => <SelectItem key={f.id} value={String(f.id)}>{f.nom}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button type="button" variant="outline" size="icon"
                          aria-label="Créer un nouveau fournisseur" title="Créer un nouveau fournisseur"
                          onClick={() => setShowNewFou(true)}>
                    <Plus />
                  </Button>
                </div>
              )}
            </FormField>

            <FormField label="Description" htmlFor="pf-desc" fullWidth>
              <Textarea id="pf-desc" rows={2} value={fields.description}
                        onChange={e => setField('description', e.target.value)}
                        placeholder="Description optionnelle…" />
            </FormField>

            {/* APX18 — Photo produit. INTERNE : elle sert la vignette du
                catalogue et l'en-tête de la fiche, jamais un document client
                (aucun PDF ne la lit) et jamais à côté du prix d'achat. */}
            <FormField
              label="Photo du produit" htmlFor="pf-photo" fullWidth
              error={photoErreur}
              hint="Facultatif — affichée dans le catalogue et sur la fiche. Jamais sur un document client."
            >
              <div className="flex flex-wrap items-center gap-3">
                <div
                  className="pf-photo-apercu flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40"
                  data-testid="pf-photo-apercu"
                >
                  {(photoApercu || photoExistante)
                    ? (
                      <img
                        src={photoApercu || photoExistante}
                        alt={`Photo de ${fields.nom || 'ce produit'}`}
                        className="size-full object-cover"
                      />
                    )
                    : <ImagePlus className="size-6 text-muted-foreground" aria-hidden="true" />}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="pf-photo"
                    ref={photoInputRef}
                    type="file"
                    accept={PHOTO_ACCEPT}
                    className="pf-photo-input"
                    onChange={(e) => choisirPhoto(e.target.files?.[0] ?? null)}
                  />
                  {(photoApercu || photoExistante) && (
                    <Button type="button" variant="ghost" size="sm" onClick={retirerPhoto}>
                      Retirer la photo
                    </Button>
                  )}
                </div>
              </div>
            </FormField>
          </FormSection>

          <FormSection title="Prix & TVA">
            <FormField label="Prix de vente HT" required htmlFor="pf-vente" error={errors.prix_vente}
                       hint={prixVenteFige ? 'Le prix de vente se change avec le droit des prix du catalogue' : undefined}>
              {/* step="any" + saisie libre : ne jamais snapper/rejeter un nombre tapé. */}
              <Input id="pf-vente" type="number" min="0" step="any" inputMode="decimal"
                     invalid={!!errors.prix_vente} value={fields.prix_vente}
                     readOnly={prixVenteFige || prixVenteMasque} disabled={prixVenteFige || prixVenteMasque}
                     onChange={e => setField('prix_vente', e.target.value)} />
              {/* Avertissement marge négative — interne, jamais bloquant. */}
              {margeNegative && (
                <p className="mt-1 text-xs text-warning">
                  Marge négative : le prix de vente est inférieur au prix d&apos;achat (interne).
                </p>
              )}
            </FormField>
            {/* B22 — sans le droit, ni champ ni faux « 0 » : le serveur ne sert pas ce prix. */}
            {voitPrixAchat && (
              <FormField label="Prix d'achat HT" htmlFor="pf-achat" hint="Interne — jamais sur un document client.">
                <Input id="pf-achat" type="number" min="0" step="any" inputMode="decimal"
                       value={fields.prix_achat} onChange={e => setField('prix_achat', e.target.value)} />
              </FormField>
            )}
            {/* VX249(b) — tva : 1 des 4 champs VX93 exactement. Contour
                pointillé + micro-libellé au focus tant que le dernier taux
                mémorisé n'a pas été touché — retiré dès la première
                modification. */}
            <FormField
              label="TVA (%)"
              htmlFor="pf-tva"
              hint={tvaSuggested && tvaFocused ? 'Suggéré — modifiable' : undefined}
            >
              <Select
                value={fields.tva || '__none'}
                onValueChange={v => { setField('tva', v === '__none' ? '' : v); setTvaTouched(true) }}
              >
                <SelectTrigger
                  id="pf-tva"
                  className={tvaSuggested ? 'vx-suggested-field' : undefined}
                  onFocus={() => setTvaFocused(true)}
                  onBlur={() => setTvaFocused(false)}
                >
                  <SelectValue placeholder="— Sans TVA —" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">— Sans TVA —</SelectItem>
                  <SelectItem value="0">0%</SelectItem>
                  <SelectItem value="7">7%</SelectItem>
                  <SelectItem value="10">10%</SelectItem>
                  <SelectItem value="14">14%</SelectItem>
                  <SelectItem value="20">20%</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            {/* Récap TVA TTC + marge interne */}
            {(tvaN !== null && venteN > 0) || marge !== null ? (
              <div className="sm:col-span-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {tvaN !== null && venteN > 0 && (
                  <span>
                    Vente TTC : <strong className="text-foreground">{formatMAD(venteN * (1 + tvaN / 100), { withSymbol: false })} DH</strong>
                    {achatN > 0 && <> · Achat TTC : {formatMAD(achatN * (1 + tvaN / 100), { withSymbol: false })} DH</>}
                  </span>
                )}
                {marge !== null && (
                  <Badge tone={marge >= 0 ? 'success' : 'danger'}>
                    Marge {formatMAD(venteN - achatN, { withSymbol: false })} DH · {formatPercent(marge, { decimals: 1 })} (interne)
                  </Badge>
                )}
              </div>
            ) : null}

            {/* L-STOCKUI (fondateur 24/08) — tarification forfaitaire par
                composition : une partie FIXE + une partie PAR PANNEAU (DH HT),
                que le devis pourra coter à la place du prix de vente. Visible
                sur TOUTE fiche produit — aucun filtrage par catégorie, c'est
                le fondateur qui décide où il les remplit (Installation,
                Tableau AC-DC, Accessoires…) — mais REPLIÉE par défaut (bloc
                secondaire), même patron `<details>` que le « Plusieurs
                propriétés ? » de DevisGenerator.jsx. Rien ici ne calcule ni
                ne cote le devis : ce sont deux champs de saisie ; la
                composition (fixe + par-panneau × nb panneaux) est le travail
                d'une lane séparée côté générateur de devis. */}
            <details className="sm:col-span-2 rounded-lg border border-border bg-muted/30">
              <summary id="pf-tarif-summary" className="cursor-pointer select-none px-3 py-3 font-display text-sm font-semibold tracking-tight sm:px-4">
                Tarification forfaitaire (composition)
                {(fields.prix_fixe_ht !== '' || fields.prix_par_panneau_ht !== '') && (
                  <span className="ml-2 text-xs font-normal text-muted-foreground">(renseignée)</span>
                )}
              </summary>
              <div className="grid gap-4 border-t border-border p-3 sm:grid-cols-2 sm:p-4">
                <p className="text-xs text-muted-foreground sm:col-span-2">{libTarif.aide}</p>
                <FormField label={libTarif.fixe} htmlFor="pf-tarif-fixe">
                  <Input id="pf-tarif-fixe" type="number" min="0" step="any" inputMode="decimal"
                         value={fields.prix_fixe_ht} disabled={prixVenteMasque}
                         onChange={e => setField('prix_fixe_ht', e.target.value)} />
                </FormField>
                <FormField label={libTarif.panneau} htmlFor="pf-tarif-panneau">
                  <Input id="pf-tarif-panneau" type="number" min="0" step="any" inputMode="decimal"
                         value={fields.prix_par_panneau_ht} disabled={prixVenteMasque}
                         onChange={e => setField('prix_par_panneau_ht', e.target.value)} />
                </FormField>
              </div>
            </details>
          </FormSection>

          <FormSection title="Stock & alerte">
            <FormField
              label="Quantité en stock" htmlFor="pf-qte" error={errors.quantite_stock}
              hint={isEdit ? 'Modifiez via un mouvement de stock' : undefined}
            >
              <Input id="pf-qte" type="number" min="0" step="1" inputMode="numeric"
                     value={fields.quantite_stock}
                     onChange={e => setField('quantite_stock', e.target.value)}
                     disabled={isEdit}
                     title={isEdit ? 'Utilisez un mouvement de stock pour modifier la quantité' : ''} />
            </FormField>
            <FormField label="Seuil d'alerte" htmlFor="pf-seuil" error={errors.seuil_alerte}>
              <Input id="pf-seuil" type="number" min="0" step="1" inputMode="numeric"
                     value={fields.seuil_alerte}
                     onChange={e => setField('seuil_alerte', e.target.value)} />
            </FormField>
          </FormSection>

          <FormSection
            title="Garantie"
            description="Le texte part sur la fiche produit des devis ; les durées en mois alimentent les horloges de garantie du parc d'équipements. Tout est optionnel."
          >
            {/* APX20 — garantie TEXTE, distincte des durées numériques
                ci-dessous : c'est elle que lisent les fiches produits des PDF
                de devis, et aucun écran ne permettait de la saisir. */}
            <FormField label="Texte de garantie" htmlFor="pf-gar-txt" fullWidth
                       hint="Phrase constructeur telle qu'elle doit apparaître sur le devis.">
              <Input id="pf-gar-txt" value={fields.garantie}
                     onChange={e => setField('garantie', e.target.value)}
                     placeholder="ex : 12 ans produit, 25 ans performance" />
            </FormField>
            <FormField label="Garantie équipement (mois)" htmlFor="pf-gar" error={errors.garantie_mois}
                       hint="Laisser vide si non renseignée.">
              <Input id="pf-gar" type="number" min="0" step="1" inputMode="numeric"
                     value={fields.garantie_mois}
                     onChange={e => setField('garantie_mois', e.target.value)}
                     placeholder="ex : 120 (10 ans)" />
            </FormField>
            <FormField label="Garantie production (mois)" htmlFor="pf-garprod" error={errors.garantie_production_mois}
                       hint="Pour les panneaux. Optionnel.">
              <Input id="pf-garprod" type="number" min="0" step="1" inputMode="numeric"
                     value={fields.garantie_production_mois}
                     onChange={e => setField('garantie_production_mois', e.target.value)}
                     placeholder="ex : 300 (panneaux, 25 ans)" />
            </FormField>
          </FormSection>

          {/* AGR105 — « Pompage » : le rôle DÉCLARÉ de l'article dans un kit
              pompage (AGR100), puis, pour une pompe / un variateur, le type,
              l'alimentation et la provenance de la courbe constructeur
              (document / date / page) avec sa fréquence de référence. Vide =
              « non publié » : jamais une valeur par défaut. */}
          <FormSection
            title="Pompage"
            description="Rôle dans un kit de pompage solaire. Laissez vide pour tout autre article."
          >
            <FormField label="Rôle pompage" htmlFor="pf-role-pompage" error={errors.role_pompage}>
              <Select
                value={fields.role_pompage || '__none'}
                onValueChange={v => setField('role_pompage', v === '__none' ? '' : v)}
              >
                <SelectTrigger id="pf-role-pompage"><SelectValue placeholder="— Aucun —" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">— Aucun —</SelectItem>
                  {ROLES_POMPAGE.map(([valeur, libelle]) => (
                    <SelectItem key={valeur} value={valeur}>{libelle}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            {afficherDetailPompage && (
              <>
                {(roleEstPompeOuVariateur ? fields.role_pompage === 'pompe' : (estPompeFiche || estPompeFicheType)) && (
                  <FormField label="Type de pompe" htmlFor="pf-type-pompe">
                    <Select
                      value={fields.type_pompe || '__none'}
                      onValueChange={v => setField('type_pompe', v === '__none' ? '' : v)}
                    >
                      <SelectTrigger id="pf-type-pompe"><SelectValue placeholder="— Non publié —" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none">— Non publié —</SelectItem>
                        {TYPES_POMPE.map(([valeur, libelle]) => (
                          <SelectItem key={valeur} value={valeur}>{libelle}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                )}
                <FormField label="Alimentation" htmlFor="pf-alimentation">
                  <Select
                    value={fields.alimentation || '__none'}
                    onValueChange={v => setField('alimentation', v === '__none' ? '' : v)}
                  >
                    <SelectTrigger id="pf-alimentation"><SelectValue placeholder="— Non publiée —" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none">— Non publiée —</SelectItem>
                      {ALIMENTATIONS.map(([valeur, libelle]) => (
                        <SelectItem key={valeur} value={valeur}>{libelle}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField label="Provenance de la courbe — document" htmlFor="pf-courbe-doc">
                  <Input id="pf-courbe-doc" value={fields.courbe_source_document}
                         onChange={e => setField('courbe_source_document', e.target.value)} />
                </FormField>
                <FormField label="Provenance de la courbe — date" htmlFor="pf-courbe-date">
                  <Input id="pf-courbe-date" type="date" value={fields.courbe_source_date}
                         onChange={e => setField('courbe_source_date', e.target.value)} />
                </FormField>
                <FormField label="Provenance de la courbe — page" htmlFor="pf-courbe-page">
                  <Input id="pf-courbe-page" type="number" step="any" inputMode="decimal"
                         value={fields.courbe_source_page}
                         onChange={e => setField('courbe_source_page', e.target.value)} />
                </FormField>
                <FormField label="Fréquence de référence de la courbe (Hz)" htmlFor="pf-courbe-hz"
                           hint="Fréquence à laquelle le constructeur publie la courbe (Hz) ; vide = non publiée.">
                  <Input id="pf-courbe-hz" type="number" step="any" inputMode="decimal"
                         value={fields.courbe_frequence_hz}
                         onChange={e => setField('courbe_frequence_hz', e.target.value)} />
                </FormField>
              </>
            )}
          </FormSection>

          {/* CIQ104 — « Usage C&I » : rôle C&I DÉCLARÉ (fin du classement par
              le nom), type de pose d'une structure, délai d'appro, puis le
              bloc de fiche C&I du rôle. Libellés de rôle/pose servis par
              l'API ; saisie libre (step="any", jamais arrondie). Vide = non
              publié : jamais une valeur par défaut. */}
          <FormSection
            title="Usage commerce et industrie"
            description="Rôle dans une composition commerciale ou industrielle. Laissez vide pour tout autre article."
          >
            <FormField label="Rôle commerce et industrie" htmlFor="pf-role-ci" error={errors.role_ci}>
              <Select
                value={fields.role_ci || '__none'}
                onValueChange={v => setField('role_ci', v === '__none' ? '' : v)}
              >
                <SelectTrigger id="pf-role-ci"><SelectValue placeholder="— Aucun —" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">— Aucun —</SelectItem>
                  {fields.role_ci && !choixCi.roles.some(([v]) => v === fields.role_ci) && (
                    <SelectItem value={fields.role_ci}>{fields.role_ci}</SelectItem>
                  )}
                  {choixCi.roles.map(([valeur, libelle]) => (
                    <SelectItem key={valeur} value={valeur}>{libelle}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            {(fields.role_ci === 'structure_ci' || fields.role_ci === 'pose_structure'
              || fields.type_pose) && (
              <FormField label="Type de pose" htmlFor="pf-type-pose" error={errors.type_pose}>
                <Select
                  value={fields.type_pose || '__none'}
                  onValueChange={v => setField('type_pose', v === '__none' ? '' : v)}
                >
                  <SelectTrigger id="pf-type-pose"><SelectValue placeholder="— Non publié —" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">— Non publié —</SelectItem>
                    {fields.type_pose && !choixCi.poses.some(([v]) => v === fields.type_pose) && (
                      <SelectItem value={fields.type_pose}>{fields.type_pose}</SelectItem>
                    )}
                    {choixCi.poses.map(([valeur, libelle]) => (
                      <SelectItem key={valeur} value={valeur}>{libelle}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            )}
            <FormField label="Délai d'approvisionnement (jours)" htmlFor="pf-delai-appro"
                       error={errors.delai_appro_jours}
                       hint="Article « sur commande » ; vide = tenu en stock ou non saisi.">
              <Input id="pf-delai-appro" type="number" step="any" inputMode="decimal"
                     value={fields.delai_appro_jours}
                     onChange={e => setField('delai_appro_jours', e.target.value)} />
            </FormField>
            {produit?.etat_ci && !produit.etat_ci.eligible_ci && produit.etat_ci.motif_exclusion && (
              <p role="status" className="text-sm text-amber-700 dark:text-amber-400">
                Exclu du dimensionnement C&amp;I : {produit.etat_ci.motif_exclusion}
              </p>
            )}
            {typeFicheCiCourant && (ficheChargee || !isEdit) && (
              (CHAMPS_FICHE_CI[typeFicheCiCourant] ?? []).map((cle) => {
                const choix = choixChampFicheCi(cle)
                  ?? (cle === 'struct_type_pose' ? choixCi.poses : null)
                const id = `pf-ci-${cle}`
                if (choix) {
                  return (
                    <FormField key={cle} label={LIBELLES_FICHE_CI[cle]} htmlFor={id}>
                      <Select
                        value={ficheCi[cle] || '__none'}
                        onValueChange={v => setFicheCiField(cle, v === '__none' ? '' : v)}
                      >
                        <SelectTrigger id={id}><SelectValue placeholder="— Non publié —" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none">— Non publié —</SelectItem>
                          {choix.map(([valeur, libelle]) => (
                            <SelectItem key={valeur} value={valeur}>{libelle}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormField>
                  )
                }
                const numerique = estChampFicheCiNumerique(cle)
                return (
                  <FormField key={cle} label={LIBELLES_FICHE_CI[cle]} htmlFor={id}>
                    <Input id={id}
                           type={numerique ? 'number' : (cle === 'struct_notice_date' ? 'date' : 'text')}
                           {...(numerique ? { step: 'any', inputMode: 'decimal' } : {})}
                           value={ficheCi[cle] ?? ''}
                           onChange={e => setFicheCiField(cle, e.target.value)} />
                  </FormField>
                )
              })
            )}
          </FormSection>

          {/* PVOND (fondateur 18/08) — « Fiche technique » : la promesse de
              ProduitDetail.jsx (« se modifie depuis l'édition du produit »)
              enfin tenue. Section par TYPE, auto-détecté depuis le nom tapé —
              rien à cocher, rien à ouvrir en plus. Chargée en attendant
              `ficheChargee` pour ne jamais flasher un indicateur faux le
              temps du chargement (édition). */}
          {afficherFicheTechnique && ficheChargee && (
            <FormSection
              title="Fiche technique"
              description={estOnduleur
                ? "Ce que le générateur de devis exige pour chiffrer cet onduleur — les mêmes variables que sa bannière « à renseigner »."
                : 'Caractéristiques techniques, lues par le dimensionnement et les fiches produits des devis.'}
            >
              {/* CALX357 — import .PAN/.OND : produit déjà enregistré seulement
                  (l'action serveur exige son id). */}
              {isEdit && produit?.id && (estOnduleur || estPanneauFiche) && (
                <div className="sm:col-span-2">
                  <ImportFichePvsyst produitId={produit.id} onApplique={appliquerFicheImportee} />
                </div>
              )}
              {estOnduleur && (
                <div className="sm:col-span-2">
                  {manquantesOnduleur.length === 0 ? (
                    <Badge tone="success">Chiffrable ✓</Badge>
                  ) : (
                    <Badge tone="warning">
                      Non chiffrable — il manque : {manquantesOnduleur.join(', ')}
                    </Badge>
                  )}
                </div>
              )}

              {estOnduleur && (
                <>
                  <FormField label="Puissance AC (kW)" htmlFor="pf-ft-ackw">
                    <Input id="pf-ft-ackw" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.ond_ac_kw}
                           onChange={e => setFicheField('ond_ac_kw', e.target.value)} />
                  </FormField>
                  <FormField label="Phases" htmlFor="pf-ft-phases">
                    <Select
                      value={ficheFields.ond_phases || '__none'}
                      onValueChange={v => setFicheField('ond_phases', v === '__none' ? '' : v)}
                    >
                      <SelectTrigger id="pf-ft-phases"><SelectValue placeholder="— Non renseigné —" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none">— Non renseigné —</SelectItem>
                        <SelectItem value="1">Monophasé</SelectItem>
                        <SelectItem value="3">Triphasé</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField label="Nombre d'entrées MPPT" htmlFor="pf-ft-nmppt">
                    <Input id="pf-ft-nmppt" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.ond_n_mppt}
                           onChange={e => setFicheField('ond_n_mppt', e.target.value)} />
                  </FormField>
                  <FormField label="Courant maxi par MPPT (A)" htmlFor="pf-ft-imax">
                    <Input id="pf-ft-imax" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.ond_i_max_mppt_a}
                           onChange={e => setFicheField('ond_i_max_mppt_a', e.target.value)} />
                  </FormField>
                  <FormField label="Plage MPPT — tension mini (V)" htmlFor="pf-ft-mpptmin">
                    <Input id="pf-ft-mpptmin" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.ond_mppt_v_min}
                           onChange={e => setFicheField('ond_mppt_v_min', e.target.value)} />
                  </FormField>
                  <FormField label="Plage MPPT — tension maxi (V)" htmlFor="pf-ft-mpptmax">
                    <Input id="pf-ft-mpptmax" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.ond_mppt_v_max}
                           onChange={e => setFicheField('ond_mppt_v_max', e.target.value)} />
                  </FormField>
                  <FormField label="Tension DC maximale (V)" htmlFor="pf-ft-vmax">
                    <Input id="pf-ft-vmax" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.ond_v_max_abs}
                           onChange={e => setFicheField('ond_v_max_abs', e.target.value)} />
                  </FormField>
                  <FormField label="Rendement européen (%)" htmlFor="pf-ft-rend">
                    <Input id="pf-ft-rend" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.ond_rendement_euro_pct}
                           onChange={e => setFicheField('ond_rendement_euro_pct', e.target.value)} />
                  </FormField>
                  {/* PVOND-H (fondateur 19/08/2026) — deux variables que le
                      moteur électrique sait déjà lire (core.electrique.types.
                      SpecOnduleur) mais qui n'étaient éditables NULLE PART :
                      OPTIONNELLES (jamais exigées par le badge « Chiffrable »
                      ci-dessus, un repli sûr s'applique en leur absence). */}
                  <FormField label="Tension de démarrage (V)" htmlFor="pf-ft-vdem"
                             hint="Optionnel — à défaut, le bas de la plage MPPT fait foi.">
                    <Input id="pf-ft-vdem" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.ond_v_demarrage_v}
                           onChange={e => setFicheField('ond_v_demarrage_v', e.target.value)} />
                  </FormField>
                  <FormField label="Isc maxi par MPPT (A)" htmlFor="pf-ft-iscmax"
                             hint="Optionnel — court-circuit, distinct du courant maxi ci-dessus. À défaut, ce dernier fait foi.">
                    <Input id="pf-ft-iscmax" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.ond_isc_max_mppt_a}
                           onChange={e => setFicheField('ond_isc_max_mppt_a', e.target.value)} />
                  </FormField>
                  {!fields.garantie.trim() && (
                    <p className="sm:col-span-2 text-xs text-muted-foreground">
                      Garantie constructeur — renseignez le champ « Texte de garantie »
                      ci-dessus (section Garantie) : c&apos;est lui que lit le contrat.
                    </p>
                  )}

                  {/* Plage de tension batterie — HYBRIDE uniquement (règle
                      fondateur 18/08). PVOND-H (19/08) : champ DÉDIÉ de
                      FicheTechnique (ond_bat_aucune/ond_bat_v_min/
                      ond_bat_v_max) — plus une ligne devinée dans la
                      description libre. */}
                  {estOnduleurHybride && (
                    <div className="sm:col-span-2 flex flex-col gap-2 border-t border-border pt-3">
                      <Label>Plage de tension batterie (hybride)</Label>
                      <label className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Switch
                          checked={!!plageBatterieActuelle?.aucune}
                          onCheckedChange={(v) => {
                            setFicheField('ond_bat_aucune', v)
                            if (v) {
                              setFicheField('ond_bat_v_min', '')
                              setFicheField('ond_bat_v_max', '')
                            }
                          }}
                          aria-label="Aucune batterie compatible (onduleur réseau)"
                        />
                        Aucune batterie compatible
                      </label>
                      {!plageBatterieActuelle?.aucune && (
                        <div className="flex flex-wrap gap-2">
                          <Input
                            id="pf-ft-bat-vmin" type="number" min="0" step="any" inputMode="decimal" className="w-32"
                            placeholder="mini (V)" aria-label="Plage batterie — tension mini (V)"
                            value={plageBatterieActuelle?.min ?? ''}
                            onChange={e => setFicheField('ond_bat_v_min', e.target.value)}
                          />
                          <Input
                            id="pf-ft-bat-vmax" type="number" min="0" step="any" inputMode="decimal" className="w-32"
                            placeholder="maxi (V)" aria-label="Plage batterie — tension maxi (V)"
                            value={plageBatterieActuelle?.max ?? ''}
                            onChange={e => setFicheField('ond_bat_v_max', e.target.value)}
                          />
                        </div>
                      )}
                      <p className="text-xs text-muted-foreground">
                        La fenêtre de tension que la batterie doit respecter pour
                        s&apos;accrocher à cet onduleur.
                      </p>
                    </div>
                  )}

                  {/* CALX355 — bloc « rendement onduleur » : le rendement
                      européen ci-dessus est une MOYENNE pondérée ; l'étape
                      « onduleur » de la chaîne de pertes lit d'abord la
                      courbe, puis ces valeurs publiées. Tous optionnels —
                      vides = non publiés, jamais envoyés à 0. */}
                  <p className="sm:col-span-2 border-t border-border pt-3 text-xs uppercase tracking-wide text-muted-foreground">
                    Rendement onduleur
                  </p>
                  <ChampsRendementEtPvMaxOnduleur ficheFields={ficheFields} setFicheField={setFicheField} />
                  <EditeurCourbeFiche {...propsCourbe('ond_courbe_rendement')} />
                </>
              )}

              {estPanneauFiche && (
                <>
                  <FormField label="Puissance crête (Wc)" htmlFor="pf-ft-pmax">
                    <Input id="pf-ft-pmax" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.pmax_wc}
                           onChange={e => setFicheField('pmax_wc', e.target.value)} />
                  </FormField>
                  {/* PVOND-H (fondateur 19/08/2026) — Voc/Isc/Vmp/Imp et les
                      deux coefficients de température EXISTAIENT déjà sur
                      FicheTechnique (lus par le moteur électrique via
                      specs_for_produit) mais n'étaient éditables nulle part à
                      l'écran — champs réutilisés, aucune duplication. */}
                  <FormField label="Tension circuit ouvert — Voc (V)" htmlFor="pf-ft-voc">
                    <Input id="pf-ft-voc" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.voc_v}
                           onChange={e => setFicheField('voc_v', e.target.value)} />
                  </FormField>
                  <FormField label="Courant court-circuit — Isc (A)" htmlFor="pf-ft-isc">
                    <Input id="pf-ft-isc" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.isc_a}
                           onChange={e => setFicheField('isc_a', e.target.value)} />
                  </FormField>
                  <FormField label="Tension au point de puissance max — Vmp (V)" htmlFor="pf-ft-vmp">
                    <Input id="pf-ft-vmp" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.vmp_v}
                           onChange={e => setFicheField('vmp_v', e.target.value)} />
                  </FormField>
                  <FormField label="Courant au point de puissance max — Imp (A)" htmlFor="pf-ft-imp">
                    <Input id="pf-ft-imp" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.imp_a}
                           onChange={e => setFicheField('imp_a', e.target.value)} />
                  </FormField>
                  <FormField label="Coefficient de température Voc (%/°C)" htmlFor="pf-ft-tcvoc"
                             hint="Négatif : le Voc monte quand il fait froid — nécessaire au calcul du Voc à froid.">
                    <Input id="pf-ft-tcvoc" type="number" step="any" inputMode="decimal"
                           value={ficheFields.temp_coeff_voc_pct_c}
                           onChange={e => setFicheField('temp_coeff_voc_pct_c', e.target.value)} />
                  </FormField>
                  <FormField label="Coefficient de température Pmax (%/°C)" htmlFor="pf-ft-tcpmax"
                             hint="Sert aussi au calcul de dérive du Vmp.">
                    <Input id="pf-ft-tcpmax" type="number" step="any" inputMode="decimal"
                           value={ficheFields.temp_coeff_pmax_pct_c}
                           onChange={e => setFicheField('temp_coeff_pmax_pct_c', e.target.value)} />
                  </FormField>
                  <FormField label="Longueur (mm)" htmlFor="pf-ft-long">
                    <Input id="pf-ft-long" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.longueur_mm}
                           onChange={e => setFicheField('longueur_mm', e.target.value)} />
                  </FormField>
                  <FormField label="Largeur (mm)" htmlFor="pf-ft-larg">
                    <Input id="pf-ft-larg" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.largeur_mm}
                           onChange={e => setFicheField('largeur_mm', e.target.value)} />
                  </FormField>
                  {/* CALX355 — NOCT (CAL111), bifacialité (CAL112), tolérance
                      de puissance et courbe à faible éclairement (CALX60) :
                      en base, lus par la chaîne de pertes, jamais saisissables
                      jusqu'ici. Tous optionnels — vides = non publiés. */}
                  <FormField label="NOCT — température nominale de fonctionnement (°C)" htmlFor="pf-ft-noct"
                             hint="Optionnel — condition 800 W/m², 20 °C, 1 m/s.">
                    <Input id="pf-ft-noct" type="number" step="any" inputMode="decimal"
                           value={ficheFields.noct_c}
                           onChange={e => setFicheField('noct_c', e.target.value)} />
                  </FormField>
                  <FormField label="Facteur de bifacialité (%)" htmlFor="pf-ft-bifa"
                             hint="Optionnel — vide = non publié : aucun gain face arrière calculé.">
                    <Input id="pf-ft-bifa" type="number" step="any" inputMode="decimal"
                           value={ficheFields.bifacialite_pct}
                           onChange={e => setFicheField('bifacialite_pct', e.target.value)} />
                  </FormField>
                  <FormField label="Tolérance de puissance — borne basse (%)" htmlFor="pf-ft-tolmin"
                             hint="Ex. 0 pour un tri « 0/+3 % », −3 pour « ±3 % ».">
                    <Input id="pf-ft-tolmin" type="number" step="any" inputMode="decimal"
                           value={ficheFields.tolerance_pmax_min_pct}
                           onChange={e => setFicheField('tolerance_pmax_min_pct', e.target.value)} />
                  </FormField>
                  <FormField label="Tolérance de puissance — borne haute (%)" htmlFor="pf-ft-tolmax"
                             hint="Ex. 3 pour un tri « 0/+3 % ».">
                    <Input id="pf-ft-tolmax" type="number" step="any" inputMode="decimal"
                           value={ficheFields.tolerance_pmax_max_pct}
                           onChange={e => setFicheField('tolerance_pmax_max_pct', e.target.value)} />
                  </FormField>
                  <EditeurCourbeFiche {...propsCourbe('rendement_par_irradiance')} />
                  <p className="sm:col-span-2 text-xs text-muted-foreground">
                    Garantie produit/performance : champs « Texte de garantie » et
                    « Garantie production (mois) » ci-dessus.
                  </p>
                </>
              )}

              {estBatterieFiche && (
                <>
                  <FormField label="Capacité nominale (kWh)" htmlFor="pf-ft-kwhnom">
                    <Input id="pf-ft-kwhnom" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.bat_kwh_nominal}
                           onChange={e => setFicheField('bat_kwh_nominal', e.target.value)} />
                  </FormField>
                  <FormField label="Capacité utilisable (kWh)" htmlFor="pf-ft-kwhutil">
                    <Input id="pf-ft-kwhutil" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.bat_kwh_usable}
                           onChange={e => setFicheField('bat_kwh_usable', e.target.value)} />
                  </FormField>
                  <FormField label="Tension nominale (V)" htmlFor="pf-ft-vnom">
                    <Input id="pf-ft-vnom" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.bat_v_nominal}
                           onChange={e => setFicheField('bat_v_nominal', e.target.value)} />
                  </FormField>
                  <FormField label="Profondeur de décharge — plage utile (%)" htmlFor="pf-ft-dod">
                    <Input id="pf-ft-dod" type="number" min="0" step="any" inputMode="decimal"
                           value={ficheFields.bat_dod_pct}
                           onChange={e => setFicheField('bat_dod_pct', e.target.value)} />
                  </FormField>
                  <FormField label="Max modules par banc — vide = illimité" htmlFor="pf-ft-maxmod"
                             hint="Nombre maximum de modules identiques qu'un même banc peut empiler pour ce produit. 0 n'est pas une limite valide : laissez vide pour illimité.">
                    {/* F3 (revue 26/08/2026) — min="1" : 0 rendrait toute
                        banque candidate impossible pour ce produit (rejetée
                        en sélection, y compris un module déjà engagé par un
                        devis) ; vide reste le seul « illimité » valide. */}
                    <Input id="pf-ft-maxmod" type="number" min="1" step="1" inputMode="numeric"
                           value={ficheFields.bat_max_modules_par_banc}
                           onChange={e => setFicheField('bat_max_modules_par_banc', e.target.value)} />
                  </FormField>
                  {/* CALX355 — C-rate, plage de température et chimie
                      (CALX60) : se SAISISSENT, ne se déduisent jamais des kW
                      ci-dessus. Tous optionnels — vides = non publiés. */}
                  <FormField label="C-rate de charge (C)" htmlFor="pf-ft-ccharge"
                             hint="Optionnel — ex. 0,5 C. Jamais déduit des kW saisis.">
                    <Input id="pf-ft-ccharge" type="number" step="any" inputMode="decimal"
                           value={ficheFields.bat_c_rate_charge}
                           onChange={e => setFicheField('bat_c_rate_charge', e.target.value)} />
                  </FormField>
                  <FormField label="C-rate de décharge (C)" htmlFor="pf-ft-cdecharge"
                             hint="Optionnel — ex. 1 C. Jamais déduit des kW saisis.">
                    <Input id="pf-ft-cdecharge" type="number" step="any" inputMode="decimal"
                           value={ficheFields.bat_c_rate_decharge}
                           onChange={e => setFicheField('bat_c_rate_decharge', e.target.value)} />
                  </FormField>
                  <FormField label="Température de fonctionnement mini (°C)" htmlFor="pf-ft-tmin">
                    <Input id="pf-ft-tmin" type="number" step="any" inputMode="decimal"
                           value={ficheFields.bat_temp_min_c}
                           onChange={e => setFicheField('bat_temp_min_c', e.target.value)} />
                  </FormField>
                  <FormField label="Température de fonctionnement maxi (°C)" htmlFor="pf-ft-tmax">
                    <Input id="pf-ft-tmax" type="number" step="any" inputMode="decimal"
                           value={ficheFields.bat_temp_max_c}
                           onChange={e => setFicheField('bat_temp_max_c', e.target.value)} />
                  </FormField>
                  <FormField label="Chimie de cellule" htmlFor="pf-ft-chimie">
                    <Select
                      value={ficheFields.bat_chimie || '__none'}
                      onValueChange={v => setFicheField('bat_chimie', v === '__none' ? '' : v)}
                    >
                      <SelectTrigger id="pf-ft-chimie"><SelectValue placeholder="— Non renseignée —" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none">— Non renseignée —</SelectItem>
                        {CHOIX_CHIMIE_BATTERIE.map(([valeur, libelle]) => (
                          <SelectItem key={valeur} value={valeur}>{libelle}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                </>
              )}

              {/* ACAL663 — champs électriques de fiche (cellules, Isc, réduction, MPPT, SKU). */}
              <FicheChampsElectriques ficheType={ficheType} ficheFields={ficheFields} setFicheField={setFicheField} />

              {/* CALX355 — la SORTIE de l'optimiseur / du micro-onduleur
                  (CALX60) : ce qui décide du câblage. Un micro-onduleur
                  remplit les champs « Micro-onduleur — … » (sortie
                  alternative), un optimiseur les champs « Optimiseur — … »
                  (sortie continue) ; aucun n'est déduit de l'autre. */}
              {estOptimiseurFiche && (
                <>
                  <p className="sm:col-span-2 text-xs text-muted-foreground">
                    Remplissez les champs de VOTRE composant : « Micro-onduleur — … » pour
                    une sortie alternative, « Optimiseur — … » pour une sortie continue.
                    Laissez vides ceux qui ne s&apos;appliquent pas.
                  </p>
                  {/* Libellés = LIBELLES_FICHE, mot pour mot ceux du visualiseur. */}
                  {CHAMPS_BLOC_NUMERIQUE.optimiseur.map((cle) => (
                    <FormField key={cle} label={LIBELLES_FICHE[cle]} htmlFor={`pf-ft-${cle}`}>
                      <Input id={`pf-ft-${cle}`} type="number" step="any" inputMode="decimal"
                             value={ficheFields[cle]}
                             onChange={e => setFicheField(cle, e.target.value)} />
                    </FormField>
                  ))}
                </>
              )}

              {/* AGR105 — fiche « pompe » : valeurs publiées par la fiche du modèle
                  EXACT. Champ vide = « non publié » (jamais 0). Unités affichées. */}
              {estPompeFicheType && (
                <>
                  <p className="sm:col-span-2 text-xs text-muted-foreground">
                    Fiche pompe — recopiez la fiche constructeur du modèle exact ; laissez
                    vide ce qui n&apos;est pas publié.
                  </p>
                  {CHAMPS_BLOC_NUMERIQUE.pompe.map((cle) => (
                    <FormField key={cle} label={LIBELLES_FICHE[cle]} htmlFor={`pf-ft-${cle}`}>
                      <Input id={`pf-ft-${cle}`} type="number" step="any" inputMode="decimal"
                             value={ficheFields[cle]}
                             onChange={e => setFicheField(cle, e.target.value)} />
                    </FormField>
                  ))}
                </>
              )}

              {/* AGR105 — fiche « variateur de pompage » : fenêtre DC, courant,
                  tension de sortie (champs onduleur réutilisés + var_*). Aucune
                  plage constructeur codée : fiche vide = « à saisir ». */}
              {estVariateurFicheType && (
                <>
                  <p className="sm:col-span-2 text-xs text-muted-foreground">
                    Fiche variateur — la compatibilité champ / variateur ne se vérifie
                    que sur ces valeurs publiées ; vides, elle reste « non vérifiable ».
                  </p>
                  {CHAMPS_BLOC_NUMERIQUE.variateur_pompage.map((cle) => (
                    <FormField key={cle} label={LIBELLES_FICHE[cle]} htmlFor={`pf-ft-${cle}`}>
                      <Input id={`pf-ft-${cle}`} type="number" step="any" inputMode="decimal"
                             value={ficheFields[cle]}
                             onChange={e => setFicheField(cle, e.target.value)} />
                    </FormField>
                  ))}
                  <FormField label={LIBELLES_FICHE.ond_phases} htmlFor="pf-ft-var-phases">
                    <Select
                      value={ficheFields.ond_phases || '__none'}
                      onValueChange={v => setFicheField('ond_phases', v === '__none' ? '' : v)}
                    >
                      <SelectTrigger id="pf-ft-var-phases"><SelectValue placeholder="— Non publié —" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none">— Non publié —</SelectItem>
                        <SelectItem value="1">Monophasé</SelectItem>
                        <SelectItem value="3">Triphasé</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField label={LIBELLES_FICHE.var_protection_marche_a_sec} htmlFor="pf-ft-var-marche-a-sec">
                    <Select
                      value={ficheFields.var_protection_marche_a_sec || '__none'}
                      onValueChange={v => setFicheField('var_protection_marche_a_sec', v === '__none' ? '' : v)}
                    >
                      <SelectTrigger id="pf-ft-var-marche-a-sec"><SelectValue placeholder="— Non publié —" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none">— Non publié —</SelectItem>
                        {CHOIX_TRI.map(([valeur, libelle]) => (
                          <SelectItem key={valeur} value={valeur}>{libelle}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                </>
              )}

              {/* STKCAT20 — la section « Pompage » est désormais ÉDITABLE ici :
                  ces 5 champs + la courbe sont des colonnes PLATES du modèle
                  Produit (pas une FicheTechnique séparée), donc dans le MÊME
                  payload que le reste du formulaire, dès la création. Plus de
                  passage obligé par l'admin Django. */}
              {estPompeFiche && (
                <div className="sm:col-span-2 flex flex-col gap-4">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
                    <FormField label="Puissance (CV)" htmlFor="pf-pompe-cv" error={errors.pompe_cv}>
                      <Input id="pf-pompe-cv" type="number" step="any" inputMode="decimal"
                             invalid={!!errors.pompe_cv} value={fields.pompe_cv}
                             onChange={e => setField('pompe_cv', e.target.value)} />
                    </FormField>
                    <FormField label="Puissance (kW)" htmlFor="pf-pompe-kw" error={errors.pompe_kw}
                               hint="Pompe ou variateur.">
                      <Input id="pf-pompe-kw" type="number" step="any" inputMode="decimal"
                             invalid={!!errors.pompe_kw} value={fields.pompe_kw}
                             onChange={e => setField('pompe_kw', e.target.value)} />
                    </FormField>
                    <FormField label="Tension (V)" htmlFor="pf-pompe-tension" error={errors.tension_v}>
                      <Input id="pf-pompe-tension" type="number" step="any" inputMode="decimal"
                             invalid={!!errors.tension_v} value={fields.tension_v}
                             onChange={e => setField('tension_v', e.target.value)} />
                    </FormField>
                    <FormField label="HMT d'arrêt (m)" htmlFor="pf-pompe-hmt" error={errors.hmt_m}>
                      <Input id="pf-pompe-hmt" type="number" step="any" inputMode="decimal"
                             invalid={!!errors.hmt_m} value={fields.hmt_m}
                             onChange={e => setField('hmt_m', e.target.value)} />
                    </FormField>
                    <FormField label="Débit indicatif (non garanti) (m³/j)" htmlFor="pf-pompe-debitj" error={errors.debit_m3j}>
                      <Input id="pf-pompe-debitj" type="number" step="any" inputMode="decimal"
                             invalid={!!errors.debit_m3j} value={fields.debit_m3j}
                             onChange={e => setField('debit_m3j', e.target.value)} />
                    </FormField>
                  </div>

                  {/* Courbe constructeur : saisie assistée en table débit/HMT
                      — jamais un JSON brut à taper. Les valeurs restent des
                      chaînes tant que la ligne est en cours de frappe (jamais
                      arrondies/rejetées) ; converties en nombres au submit. */}
                  <div data-testid="pf-courbe-pompe">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground mb-1">
                      Courbe constructeur (débit m³/h → HMT m)
                    </p>
                    <div className="flex flex-col gap-2">
                      {courbeRows.map((row, i) => {
                        const errLigne = courbePompeTentee ? erreursCourbePompeLive.parLigne[i] : undefined
                        return (
                          <div key={i} className="flex items-start gap-2">
                            <div className="flex w-44 flex-col gap-1">
                              <Input type="number" step="any" inputMode="decimal"
                                     placeholder="Débit (m³/h)" aria-label={`Débit point ${i + 1}`}
                                     invalid={!!errLigne?.debit}
                                     aria-describedby={errLigne?.debit ? `pf-courbe-pompe-${i}-debit-erreur` : undefined}
                                     value={row.debit}
                                     onChange={e => { clearField('courbe_pompe'); setCourbeRow(i, 'debit', e.target.value) }} />
                              {errLigne?.debit && (
                                <p id={`pf-courbe-pompe-${i}-debit-erreur`} role="alert"
                                   className="text-xs text-destructive">{errLigne.debit}</p>
                              )}
                            </div>
                            <div className="flex w-44 flex-col gap-1">
                              <Input type="number" step="any" inputMode="decimal"
                                     placeholder="HMT (m)" aria-label={`HMT point ${i + 1}`}
                                     invalid={!!errLigne?.hmt}
                                     aria-describedby={errLigne?.hmt ? `pf-courbe-pompe-${i}-hmt-erreur` : undefined}
                                     value={row.hmt}
                                     onChange={e => { clearField('courbe_pompe'); setCourbeRow(i, 'hmt', e.target.value) }} />
                              {errLigne?.hmt && (
                                <p id={`pf-courbe-pompe-${i}-hmt-erreur`} role="alert"
                                   className="text-xs text-destructive">{errLigne.hmt}</p>
                              )}
                            </div>
                            <Button type="button" variant="ghost" size="icon"
                                    aria-label={`Retirer le point ${i + 1}`}
                                    onClick={() => { clearField('courbe_pompe'); retirerCourbeRow(i) }}>
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        )
                      })}
                    </div>
                    <Button type="button" variant="outline" size="sm" className="mt-2"
                            onClick={() => { clearField('courbe_pompe'); ajouterCourbeRow() }}>
                      <Plus className="h-4 w-4 mr-1" /> Ajouter un point
                    </Button>
                    {errors.courbe_pompe && (
                      <p className="mt-1 text-xs text-destructive">{errors.courbe_pompe}</p>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Alimente le dimensionnement du mode Agricole (sélection de pompe par
                    débit/HMT). Au moins 2 points valides pour qu'une courbe soit prise en
                    compte ; une courbe déjà enregistrée ne peut pas être vidée.
                  </p>
                </div>
              )}
            </FormSection>
          )}

          {/* ASTK230 (C-ASTK-045, CAT-8) — champs maîtres lus par les
              consommateurs. Listes de choix servies par l'API (OPTIONS),
              jamais retapées ; un 400 serveur s'affiche sous le champ. */}
          <FormSection
            title="Données maîtres"
            description="Rôle de devis, logistique, ventes, achats, location et abonnement."
          >
            <FormField label="Rôle de devis" htmlFor="pf-role-devis" error={errors.role_devis}
                       hint={aideRoleDevis(isEdit ? produit : null, fields.role_devis)}>
              <Select value={fields.role_devis || '__none'}
                      onValueChange={v => setField('role_devis', v === '__none' ? '' : v)}>
                <SelectTrigger id="pf-role-devis"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">Non déclaré (déduit)</SelectItem>
                  {fields.role_devis && !choixCi.rolesDevis.some(([v]) => v === fields.role_devis) && (
                    <SelectItem value={fields.role_devis}>{libelleRoleDevis(fields.role_devis)}</SelectItem>
                  )}
                  {choixCi.rolesDevis.map(([valeur]) => (
                    <SelectItem key={valeur} value={valeur}>{libelleRoleDevis(valeur)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Unité de stock" htmlFor="pf-unite-stock" error={errors.unite_stock}>
              <Input id="pf-unite-stock" value={fields.unite_stock}
                     onChange={e => setField('unite_stock', e.target.value)} placeholder="unité" />
            </FormField>
            <FormField label="Code-barres" htmlFor="pf-code-barres" error={errors.code_barres}>
              <Input id="pf-code-barres" value={fields.code_barres}
                     onChange={e => setField('code_barres', e.target.value)} />
            </FormField>
            <FormField label="Code SH" htmlFor="pf-code-sh" error={errors.code_sh}>
              <Input id="pf-code-sh" value={fields.code_sh}
                     onChange={e => setField('code_sh', e.target.value)} />
            </FormField>
            <FormField label="Pays d'origine" htmlFor="pf-pays-origine" error={errors.pays_origine}>
              <Input id="pf-pays-origine" value={fields.pays_origine}
                     onChange={e => setField('pays_origine', e.target.value)} />
            </FormField>
            <FormField label="Politique de facturation d'achat" htmlFor="pf-politique-achat"
                       error={errors.politique_facturation_achat}>
              <Select value={fields.politique_facturation_achat || '__none'}
                      onValueChange={v => setField('politique_facturation_achat', v === '__none' ? '' : v)}>
                <SelectTrigger id="pf-politique-achat"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {!fields.politique_facturation_achat && <SelectItem value="__none">Par défaut</SelectItem>}
                  {choixCi.politiquesAchat.map(([valeur, libelle]) => (
                    <SelectItem key={valeur} value={valeur}>{libelle}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Avertissement de vente" htmlFor="pf-avert-vente" fullWidth
                       error={errors.avertissement_vente}>
              <Textarea id="pf-avert-vente" rows={2} value={fields.avertissement_vente}
                        onChange={e => setField('avertissement_vente', e.target.value)} />
            </FormField>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={!!fields.avertissement_bloquant} aria-label="Avertissement bloquant"
                      onCheckedChange={v => setField('avertissement_bloquant', !!v)} />
              Avertissement bloquant
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={!!fields.suivi_serie} aria-label="Suivi par n° de série"
                      onCheckedChange={v => setField('suivi_serie', !!v)} />
              Suivi par n° de série
            </label>
            <FormField label="Classe de danger" htmlFor="pf-classe-danger" error={errors.classe_danger}>
              <Select value={fields.classe_danger || '__none'}
                      onValueChange={v => setField('classe_danger', v === '__none' ? '' : v)}>
                <SelectTrigger id="pf-classe-danger"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {!fields.classe_danger && <SelectItem value="__none">Par défaut</SelectItem>}
                  {choixCi.classesDanger.map(([valeur, libelle]) => (
                    <SelectItem key={valeur} value={valeur}>{libelle}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Quantité cible de réappro" htmlFor="pf-qte-cible"
                       error={errors.quantite_reappro_cible} hint="Vide = seuil × 2.">
              <Input id="pf-qte-cible" type="number" step="any" inputMode="numeric"
                     value={fields.quantite_reappro_cible}
                     onChange={e => setField('quantite_reappro_cible', e.target.value)} />
            </FormField>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={!!fields.louable} aria-label="Louable aux clients"
                      onCheckedChange={v => setField('louable', !!v)} />
              Louable aux clients
            </label>
            {[['tarif_location_jour', 'Tarif location / jour'],
              ['tarif_location_semaine', 'Tarif location / semaine'],
              ['tarif_location_mois', 'Tarif location / mois']].map(([cle, libelle]) => (
              <FormField key={cle} label={libelle} htmlFor={`pf-${cle}`} error={errors[cle]}>
                <Input id={`pf-${cle}`} type="number" step="any" inputMode="decimal"
                       value={fields[cle]} onChange={e => setField(cle, e.target.value)} disabled={prixVenteMasque} />
              </FormField>
            ))}
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={!!fields.est_recurrent} aria-label="Produit récurrent (abonnement)"
                      onCheckedChange={v => setField('est_recurrent', !!v)} />
              Produit récurrent (abonnement)
            </label>
            <FormField label="Périodicité par défaut" htmlFor="pf-periodicite"
                       error={errors.periodicite_defaut}>
              <Select value={fields.periodicite_defaut || '__none'}
                      onValueChange={v => setField('periodicite_defaut', v === '__none' ? '' : v)}>
                <SelectTrigger id="pf-periodicite"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">Non précisée (annuel)</SelectItem>
                  {choixCi.periodicites.map(([valeur, libelle]) => (
                    <SelectItem key={valeur} value={valeur}>{libelle}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <div className="flex flex-col gap-2 sm:col-span-2" data-testid="pf-paliers">
              <span className="text-sm font-medium">Paliers de prix de vente (TTC)</span>
              {fields.paliers_prix_vente.map((pal, i) => (
                <div key={i} className="flex flex-wrap items-end gap-2">
                  <Input aria-label={`Palier ${i + 1} — quantité min`} type="number" step="any" className="w-28"
                         value={pal.seuil_min} onChange={e => setPalier(i, 'seuil_min', e.target.value)} disabled={prixVenteMasque} />
                  <Input aria-label={`Palier ${i + 1} — quantité max`} type="number" step="any" className="w-28"
                         value={pal.seuil_max} placeholder="∞" disabled={prixVenteMasque}
                         onChange={e => setPalier(i, 'seuil_max', e.target.value)} />
                  <Input aria-label={`Palier ${i + 1} — prix TTC`} type="number" step="any" className="w-32"
                         value={pal.prix_vente_ttc} onChange={e => setPalier(i, 'prix_vente_ttc', e.target.value)} disabled={prixVenteMasque} />
                  <Button type="button" variant="ghost" size="sm" onClick={() => retirerPalier(i)}
                          aria-label={`Retirer le palier ${i + 1}`}>
                    <X className="size-4" />
                  </Button>
                </div>
              ))}
              {errors.paliers_prix_vente && (
                <p className="text-xs text-destructive">{String(errors.paliers_prix_vente)}</p>
              )}
              <div>
                <Button type="button" variant="outline" size="sm" onClick={ajouterPalier} disabled={prixVenteMasque}>
                  <Plus className="size-4" /> Ajouter un palier
                </Button>
              </div>
            </div>
          </FormSection>

          {/* WIR67 — champs personnalisés (module « produit »). */}
          <CustomFieldsInput module="produit" value={customData} onChange={setCustomData} />

          {isEdit && voitPrixAchat && (
            <PrixFournisseursSection produitId={produit.id} fournisseurs={fournisseurs} isAdmin={isAdmin} />
          )}

          <AlerteErreurStock error={errors.submit} />
          {/* CALX355 — le bandeau NOMME la cellule de courbe fautive (courbe,
              point, colonne) ; il disparaît dès qu'elle est corrigée. */}
          {courbesTentees && erreursCourbes.bandeau && (
            <div role="alert" data-testid="pf-courbes-bandeau"
                 className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              Non enregistré — {erreursCourbes.bandeau}
            </div>
          )}

          {courbePompeTentee && erreursCourbePompeLive.bandeau && (
            <div role="alert" data-testid="pf-courbe-pompe-bandeau"
                 className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              Non enregistré — {erreursCourbePompeLive.bandeau}
            </div>
          )}

          <DialogFooter>
            <div className="mr-auto flex flex-col gap-1">
              {dirty && <span className="text-xs text-warning">Modifications non enregistrées</span>}
              {/* VX92 — « Créer un autre » : seulement à la création. */}
              {!isEdit && (
                <SwitchCreerUnAutre checked={creerUnAutre} onChange={changerCreerUnAutre}
                                    className="flex items-center gap-2 text-sm text-muted-foreground" />
              )}
            </div>
            <Button type="button" variant="ghost" onClick={() => confirmLeaveIfDirty(dirty).then((ok) => ok && onClose())}>Annuler</Button>
            <Button type="submit" loading={saving}>
              {saving ? 'Enregistrement…' : (isEdit ? 'Mettre à jour' : 'Créer le produit')}
            </Button>
          </DialogFooter>
        </Form>

      </DialogContent>
    </Dialog>
  )
}
