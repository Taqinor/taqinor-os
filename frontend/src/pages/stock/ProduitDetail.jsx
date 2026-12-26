import { createElement, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { History, PackageSearch, Pencil, Trash2 } from 'lucide-react'
import {
  CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import stockApi from '../../api/stockApi'
import fetchAllPages from '../../utils/fetchAllPages'
import {
  ChartFrame, ChartTooltip, CHART_GRID_STYLE, CHART_TOKENS,
  CHART_ANIM_EASING, animationDuration, resolveColor,
} from '../../ui/charts'
import {
  categorieIcone, estPompage, pointsCourbePompe,
  libelleRolePompage, libelleTypePompe, libelleAlimentation,
  libelleTypePose, libellePrixCi,
} from '../../features/stock/catalogue'
import { champCibleMotif } from '../../features/stock/libellesProduitCi.js'
import { libre, quantite } from '../../features/stock/commun/mots'
import { useHasPermission, useIsAdmin } from '../../hooks/useHasPermission'
import {
  Spinner, Badge, RelationCounters,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
  Button, Tabs, TabsList, TabsTrigger, TabsContent,
  Input, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
// PV8 — badge de complétude datasheet, même règle que CatalogueTable (grille
// catalogue) : un seul calcul, réutilisé sur les deux écrans.
import { BadgeCompletudeFiche } from './CatalogueTable.jsx'
// PVFCH — libellés et mise en forme des champs de fiche : logique PURE
// partagée avec ProduitForm (mêmes intitulés d'un écran à l'autre).
import { groupeFicheAffichage } from './pvondFicheTechnique.js'
import ProfilsSaisonniersSection from './ProfilsSaisonniersSection.jsx'
// STKCAT25 — onglet « Utilisé dans » : les libellés d'étape/statut viennent de
// LEUR source canonique, jamais d'une seconde liste écrite ici (règle #2 de
// CLAUDE.md pour les étapes du pipeline ; liste fermée des chantiers N14).
import { STAGE_LABELS } from '../../features/crm/stages.js'
import { STATUT_DEVIS_LABELS } from '../../features/ventes/devisStatuts.js'
import { STATUS_LABELS as CHANTIER_STATUT_LABELS } from '../../features/installations/statuses.js'
import { AlerteErreur } from '../../ui/AlertesServeur'
import { TableauLignes } from '../../ui/TableauDefilant'
import { estEntierSaisi, MESSAGE_ENTIER } from './validationEntiers'
// D-ACAL-169 — pastille + geste « panneau par défaut » sur la fiche d'un panneau.
import { ActionPanneauParDefaut } from './PanneauParDefaut.jsx'

// ZPUR10 / ZSTK3 — Fiche produit (au-delà du catalogue) : quantité « en
// commande » (BCF brouillon/envoyé, jamais annulé/reçu) + rapport
// prévisionnel (disponible + entrées/sorties attendues → solde projeté
// daté). Donnée INTERNE (prix d'achat jamais client-facing) — la fiche ne
// modifie jamais aucun stock/mouvement, lecture seule.

const fmtDateFR = (iso) => {
  if (!iso) return 'Date inconnue'
  const d = new Date(`${iso}T00:00:00`)
  return Number.isNaN(d.getTime()) ? 'Date inconnue' : d.toLocaleDateString('fr-FR')
}

function Chargement() {
  return (
    <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
      <Spinner /> Chargement…
    </div>
  )
}

/* APX18 — En-tête visuel de la fiche : la photo du produit quand il en a une.
   Sans photo, AUCUNE boîte vide n'est rendue (l'icône de catégorie suffit déjà
   dans le titre du dialogue) — on ne montre pas un cadre gris pour rien.
   INTERNE : cette image ne part dans aucun PDF ni document client, et n'est
   jamais rendue à côté d'une donnée d'achat. */
function EnTetePhoto({ produit }) {
  if (!produit.image_url) return null
  return (
    <img
      className="pdet-photo mb-3"
      data-testid="pdet-photo"
      src={produit.image_url}
      alt={`Photo de ${produit.nom}`}
    />
  )
}

/* ── APX20 — Onglet « Fiche technique » ────────────────────────────────────
   Les champs `marque`, `garantie` (texte) et `description` alimentent depuis
   toujours les fiches produits des PDF de devis, mais AUCUN écran ne les
   MONTRAIT : on ne pouvait pas vérifier ce qui allait partir chez le client.
   Ici, lecture seule et honnête — un champ vide dit « non renseigné » plutôt
   que de disparaître, sinon on ne saurait pas qu'il manque.
   Les caractéristiques de pompage (kW, tension) ne s'affichent QUE pour un
   produit qui en porte : pas de ligne vide pour un panneau. */
const CHAMP_VIDE = 'Non renseigné'

/* CCAT12 — bouton « Compléter » d'une ligne C&I : rouvre l'édition du produit
   sur le champ que corrige `motif` (rien sans droit d'écriture ni champ connu). */
function boutonCompleter(onEdit, produit, motif) {
  const champ = champCibleMotif(motif)
  if (!onEdit || !champ) return null
  return (
    <Button type="button" variant="outline" size="sm" className="sm:ml-auto"
            data-testid="pdet-completer-ci" onClick={() => onEdit(produit, champ)}>
      Compléter
    </Button>
  )
}

function Ligne({ label, valeur, action = null }) {
  const rempli = valeur !== null && valeur !== undefined && String(valeur).trim() !== ''
  return (
    <div className="flex flex-col gap-0.5 border-b border-border py-2 last:border-b-0 sm:flex-row sm:gap-4">
      <span className="w-full shrink-0 text-xs uppercase tracking-wide text-muted-foreground sm:w-48">
        {label}
      </span>
      <span className={rempli ? 'text-sm text-foreground' : 'text-sm italic text-muted-foreground'}>
        {rempli ? String(valeur) : CHAMP_VIDE}
      </span>
      {action}
    </div>
  )
}

/* ── APX21 — La courbe constructeur, enfin TRACÉE ───────────────────────────
   Les 11 pompes OSP 30 embarquent leur courbe débit→HMT du constructeur
   (`Produit.courbe_pompe`). Elle servait UNIQUEMENT au dimensionnement
   (`solar.js debitAtHmt`) et n'apparaissait à l'écran que sous forme d'un
   badge TEXTE « courbe constructeur » : personne ne l'a jamais vue.
   La lecture de la courbe (`pointsCourbePompe`) vit avec les autres règles de
   catalogue ; ce fichier-ci ne contient que des composants. */
function CourbePompe({ produit }) {
  const points = useMemo(
    () => pointsCourbePompe(produit?.courbe_pompe), [produit?.courbe_pompe])
  // Pas de courbe → RIEN. Une carte « aucune donnée » sur les dizaines de
  // produits sans courbe serait du bruit pur.
  if (!points) return null

  const couleur = resolveColor('info')
  const duree = animationDuration()   // 0 sous prefers-reduced-motion

  return (
    <div className="rounded-lg border border-border p-3" data-testid="pdet-courbe-pompe">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">
        Courbe constructeur
      </p>
      <p className="mb-2 text-xs text-muted-foreground">
        Débit délivré (m³/h) selon la hauteur manométrique totale (m).
      </p>
      <ChartFrame
        label={`Courbe de pompe de ${produit.nom} : débit en m³/h selon la HMT en m`}
        caption="Points de la courbe constructeur"
        columns={[
          { key: 'debit', header: 'Débit (m³/h)', align: 'right' },
          { key: 'hmt', header: 'HMT (m)', align: 'right' },
        ]}
        rows={points}
        getRowKey={(r, i) => i}
      >
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={points} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
            <CartesianGrid {...CHART_GRID_STYLE} />
            <XAxis
              dataKey="debit"
              type="number"
              domain={[0, 'auto']}
              tick={{ fontSize: 11, fill: CHART_TOKENS.axis }}
              tickLine={false}
              axisLine={false}
              label={{ value: 'm³/h', position: 'insideBottomRight',
                       offset: -2, fontSize: 10, fill: CHART_TOKENS.axis }}
            />
            <YAxis
              dataKey="hmt"
              type="number"
              domain={[0, 'auto']}
              width={38}
              tick={{ fontSize: 11, fill: CHART_TOKENS.axis }}
              tickLine={false}
              axisLine={false}
              label={{ value: 'm', position: 'insideTopLeft',
                       offset: 0, fontSize: 10, fill: CHART_TOKENS.axis }}
            />
            <Tooltip
              cursor={{ stroke: CHART_TOKENS.grid }}
              content={<ChartTooltip
                labelFormatter={(v) => `${v} m³/h`}
                format={(v) => `${v} m`} />}
            />
            <Line
              type="monotone"
              dataKey="hmt"
              name="HMT"
              stroke={couleur}
              strokeWidth={2}
              dot={{ r: 2, strokeWidth: 0, fill: couleur }}
              activeDot={{ r: 4, strokeWidth: 0 }}
              isAnimationActive={duree > 0}
              animationDuration={duree}
              animationEasing={CHART_ANIM_EASING}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartFrame>
    </div>
  )
}

// PV8 — fiche technique (PV5, datasheet du produit) : complet/partiel/absent
// selon `type_fiche`. UN appel réseau, filtré serveur par `?produit=` (jamais
// la liste entière) — cohérent avec le reste de l'écran (fiche = 1 produit).
function useFicheTechnique(produitId) {
  // L'état est CLÉ PAR PRODUIT : un changement d'id rend `undefined` (en cours)
  // par dérivation, sans setState synchrone dans l'effet (règle
  // react-hooks/set-state-in-effect — les rendus en cascade).
  const [etat, setEtat] = useState({ id: null, fiche: undefined })
  useEffect(() => {
    let active = true
    fetchAllPages((page, { page_size: pageSize } = {}) =>
      stockApi.getFichesTechniques(produitId, { page, page_size: pageSize }).then((r) => r.data))
      .then((rows) => {
        if (!active) return
        const liste = Array.isArray(rows) ? rows : (rows?.results ?? [])
        setEtat({ id: produitId, fiche: liste[0] ?? null })
      })
      .catch(() => { if (active) setEtat({ id: produitId, fiche: null }) })
    return () => { active = false }
  }, [produitId])
  return etat.id === produitId ? etat.fiche : undefined
}

/* ── PVFCH (fondateur 20/08/2026) — la fiche STRUCTURÉE, enfin visible ──────
   « i am expecting a fiche produit that includes all the data separately,
   that I can change — number of MPPT, range of each MPPT, battery voltage… »

   Ces champs existaient (FicheTechnique, PV5/PVOND-H) et étaient éditables
   dans ProduitForm, mais cet onglet ne montrait que marque/garantie/
   description en PROSE : le fondateur regardait la fiche et n'y voyait aucune
   donnée séparée — il en a conclu qu'elle n'existait pas.

   Un champ vide s'affiche « — à renseigner », JAMAIS un défaut ni un zéro :
   c'est la règle « never invent numbers » côté écran, le pendant du refus
   explicite du calcul (apps/ventes/electrical_service.py). Un trou doit se
   VOIR comme un trou, parce que c'est lui qui bloque le chiffrage. */
function FicheStructuree({ fiche }) {
  const groupe = useMemo(() => groupeFicheAffichage(fiche), [fiche])
  if (!groupe) return null
  return (
    <div className="rounded-lg border border-border" data-testid="pdet-fiche-structuree">
      <p className="border-b border-border px-3 py-2 text-xs uppercase tracking-wide text-muted-foreground">
        {groupe.titre} — caractéristiques constructeur
      </p>
      <div className="px-3 py-1">
        {groupe.lignes.map(({ cle, libelle, valeur, absente }) => (
          <div
            key={cle}
            data-testid={`pdet-ft-${cle}`}
            className="flex flex-col gap-0.5 border-b border-border py-2 last:border-b-0 sm:flex-row sm:gap-4"
          >
            <span className="w-full shrink-0 text-xs uppercase tracking-wide text-muted-foreground sm:w-64">
              {libelle}
            </span>
            <span className={absente
              ? 'text-sm italic text-muted-foreground'
              : 'text-sm font-medium tabular-nums text-foreground'}>
              {valeur}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function OngletFicheTechnique({ produit, onEdit }) {
  const fiche = useFicheTechnique(produit.id)
  return (
    <div className="flex flex-col gap-3" data-testid="pdet-fiche-technique">
      {/* PV8 — badge de complétude, même règle que la grille catalogue.
          `fiche === undefined` (chargement) → rien, pour ne pas afficher
          « Fiche absente » une fraction de seconde avant la vraie réponse. */}
      {fiche !== undefined && (
        <div className="flex flex-wrap items-center gap-2" data-testid="pdet-fiche-completude">
          <span className="text-xs uppercase tracking-wide text-muted-foreground">
            Fiche technique (PV5)
          </span>
          <BadgeCompletudeFiche fiche={fiche} />
          {/* PVFCH — « data … that I can change » : modifier la fiche part de
              LÀ OÙ on la regarde. Le bouton n'existe que si l'appelant sait
              ouvrir l'édition (et donc que l'utilisateur a le droit d'écrire :
              StockList ne passe `onEdit` que dans ce cas). */}
          {onEdit && (
            <Button
              type="button" variant="outline" size="sm" className="ml-auto"
              data-testid="pdet-modifier-fiche"
              onClick={() => onEdit(produit)}
            >
              <Pencil className="size-4" aria-hidden="true" /> Modifier la fiche
            </Button>
          )}
        </div>
      )}

      {/* Les caractéristiques SÉPARÉES, une ligne par variable. */}
      <FicheStructuree fiche={fiche} />

      <div className="rounded-lg border border-border">
        <div className="px-3 py-1">
          <Ligne label="Marque" valeur={produit.marque} />
          <Ligne label="Garantie" valeur={produit.garantie} />
          <Ligne label="Description" valeur={produit.description} />
          {estPompage(produit) && (
            <>
              <Ligne label="Puissance pompe (kW)" valeur={produit.pompe_kw} />
              <Ligne label="Tension (V)" valeur={produit.tension_v} />
            </>
          )}
          {/* AGR105 — rôle pompage déclaré, type, alimentation et provenance
              de la courbe constructeur : une valeur vide se lit « non publié »,
              jamais un défaut. */}
          {(produit.role_pompage || estPompage(produit)) && (
            <>
              <Ligne label="Rôle pompage" valeur={libelleRolePompage(produit.role_pompage) || null} />
              <Ligne label="Type de pompe" valeur={libelleTypePompe(produit.type_pompe) || null} />
              <Ligne label="Alimentation" valeur={libelleAlimentation(produit.alimentation) || null} />
              <Ligne label="Provenance de la courbe" valeur={produit.courbe_source?.document
                ? [produit.courbe_source.document,
                  produit.courbe_source.date,
                  produit.courbe_source.page != null ? `p. ${produit.courbe_source.page}` : null,
                ].filter(Boolean).join(' · ')
                : null} />
              <Ligne label="Fréquence de la courbe (Hz)" valeur={produit.courbe_frequence_hz} />
            </>
          )}
          {/* CIQ104 — usage C&I : rôle (libellé servi par l'API), type de
              pose, délai d'appro et, si l'article est exclu du dimensionnement
              C&I, le MOTIF nommé par le serveur. */}
          {produit.etat_ci && (
            <>
              <Ligne label="Rôle commerce et industrie" valeur={produit.etat_ci.libelle} />
              {produit.type_pose ? <Ligne label="Type de pose" valeur={libelleTypePose(produit.type_pose)} /> : null}
              <Ligne label="Délai d'approvisionnement (jours)" valeur={produit.delai_appro_jours} />
              {/* CCAT12 — « Compléter » ouvre le formulaire d'édition sur le champ à remplir. */}
              {!produit.etat_ci.eligible_ci && (
                <Ligne label="Exclu du commerce et industrie" valeur={produit.etat_ci.motif_exclusion}
                       action={boutonCompleter(onEdit, produit, produit.etat_ci.motif_exclusion)} />
              )}
              {/* CCAT4 — une prestation est tarifée dans Paramètres, un coffret au
                  barème : jamais « prix à renseigner » pour eux. */}
              {libellePrixCi(produit) && (
                <Ligne label="Prix commerce et industrie" valeur={libellePrixCi(produit)}
                       action={boutonCompleter(onEdit, produit, libellePrixCi(produit))} />
              )}
            </>
          )}
        </div>
      </div>
      {/* APX21 — la courbe constructeur, quand le produit en porte une. */}
      <CourbePompe produit={produit} />
      <p className="text-xs text-muted-foreground">
        Ces caractéristiques alimentent le chiffrage, le schéma unifilaire et le
        tableau AC/DC : une valeur « à renseigner » n&apos;est jamais remplacée
        par une valeur par défaut — le calcul refuse et dit ce qui manque.
      </p>
    </div>
  )
}

// ── Onglet « En commande » — BCF sources contribuant à la quantité engagée ──
function OngletEnCommande({ produit }) {
  const enCommande = produit.quantite_en_commande ?? 0
  const sources = produit.bcf_sources_en_commande ?? []
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-lg border border-border bg-muted/30 p-3">
        <p className="text-xs text-muted-foreground">Quantité en commande</p>
        <p className="mt-1 text-lg font-semibold tabular-nums">{enCommande}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Somme des restants sur les BCF brouillon/envoyé (jamais annulé/reçu).
        </p>
      </div>
      {sources.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">Aucun bon de commande ouvert pour ce produit.</p>
      ) : (
        <TableauLignes enveloppe="overflow-x-auto rounded-lg border border-border" className="w-full min-w-[28rem] text-sm"
          tete={(
            <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Bon de commande</th>
                <th className="px-3 py-2 text-left font-semibold">Fournisseur</th>
                <th className="px-3 py-2 text-left font-semibold">Livraison prévue</th>
                <th className="px-3 py-2 text-right font-semibold">Reste à recevoir</th>
              </tr>
            </thead>
          )}>
          {sources.map((s) => (
            <tr key={s.bon_commande_id} className="border-t border-border">
              <td className="px-3 py-2 font-mono text-xs">{s.reference}</td>
              <td className="px-3 py-2">{s.fournisseur_nom ?? <span className="text-muted-foreground">—</span>}</td>
              <td className="px-3 py-2">{fmtDateFR(s.date_livraison_prevue)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{s.quantite_restante}</td>
            </tr>
          ))}
        </TableauLignes>
      )}
    </div>
  )
}

// ── Onglet « Prévisionnel » — solde projeté daté (ZSTK3) ────────────────────
function OngletPrevisionnel({ produitId }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    stockApi.produitPrevisionnel(produitId)
      .then((r) => { if (active) setData(r.data ?? null) })
      .catch(() => { if (active) setError('Rapport prévisionnel indisponible.') })
    return () => { active = false }
  }, [produitId])

  if (error) return <p className="py-3 text-sm text-muted-foreground">{error}</p>
  if (!data) return <Chargement />

  const timeline = data.timeline ?? []
  const { disponible, manque } = libre(data.disponible)

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-border bg-muted/30 p-3">
          <p className="text-xs text-muted-foreground">Disponible</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{disponible}</p>
          {manque > 0 && <p className="text-xs text-destructive">il en manque {quantite(manque)}</p>}
        </div>
        <div className="rounded-lg border border-border bg-muted/30 p-3">
          <p className="text-xs text-muted-foreground">Sorties attendues</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{data.sorties_attendues ?? 0}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/30 p-3">
          <p className="text-xs text-muted-foreground">Solde projeté</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{data.solde_projete}</p>
        </div>
      </div>
      {timeline.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">Aucun mouvement attendu.</p>
      ) : (
        <TableauLignes enveloppe="overflow-x-auto rounded-lg border border-border" className="w-full min-w-[28rem] text-sm"
          tete={(
            <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Date</th>
                <th className="px-3 py-2 text-left font-semibold">Type</th>
                <th className="px-3 py-2 text-left font-semibold">Référence</th>
                <th className="px-3 py-2 text-right font-semibold">Quantité</th>
                <th className="px-3 py-2 text-right font-semibold">Solde projeté</th>
              </tr>
            </thead>
          )}>
          {timeline.map((t, i) => (
            <tr key={i} className="border-t border-border">
              <td className="px-3 py-2">{fmtDateFR(t.date)}</td>
              <td className="px-3 py-2">
                <Badge tone={t.type === 'entree' ? 'success' : 'warning'}>
                  {t.type === 'entree' ? 'Entrée attendue' : 'Sortie réservée'}
                </Badge>
              </td>
              <td className="px-3 py-2">
                {t.reference
                  ? <span className="font-mono text-xs">{t.reference}{t.fournisseur_nom ? ` · ${t.fournisseur_nom}` : ''}</span>
                  : <span className="text-muted-foreground">—</span>}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                <span className={t.quantite >= 0 ? 'text-success' : 'text-destructive'}>
                  {t.quantite >= 0 ? '+' : ''}{t.quantite}
                </span>
              </td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums">{t.solde_projete}</td>
            </tr>
          ))}
        </TableauLignes>
      )}
    </div>
  )
}

/* ── PVCOMPAT (fondateur 20/08/2026) — onglet « Compatibilités » ───────────
   « don't only show whether the fiche is complete — show COMPATIBILITIES and
   INSTALLABILITY ». Le calcul (apps/ventes/compatibilites.py, exposé via le
   selector stock côté backend) tourne SERVEUR ; cet onglet ne fait qu'AFFICHER
   son verdict — même règle « never invent numbers » que le reste de l'écran :
   les phrases de `bilan.problemes` et les `raison` sont des phrases françaises
   COMPLÈTES envoyées par le serveur, jamais réécrites ni tronquées ici.
   Même style de data-fetch que `useFicheTechnique` : état CLÉ PAR PRODUIT,
   pas de setState synchrone au début de l'effet (pas de flash d'un produit
   sur l'autre pendant un changement rapide d'onglet/produit). */
function useCompatibilites(produitId) {
  const [etat, setEtat] = useState({ id: null, data: undefined, error: false })
  useEffect(() => {
    let active = true
    stockApi.getCompatibilites(produitId)
      .then((r) => { if (active) setEtat({ id: produitId, data: r.data ?? null, error: false }) })
      .catch(() => { if (active) setEtat({ id: produitId, data: null, error: true }) })
    return () => { active = false }
  }, [produitId])
  return etat.id === produitId ? etat : { id: produitId, data: undefined, error: false }
}

// Libellés français par famille. Repli humanisé (underscores → espaces,
// première lettre en majuscule) pour toute famille future non encore
// mappée ici — le contrat dit « extensible … sans changer la forme ».
const FAMILLE_LABELS = {
  panneau: 'Panneaux',
  batterie: 'Batteries',
  onduleur: 'Onduleurs',
  onduleur_hybride: 'Onduleurs hybrides',
  onduleur_reseau: 'Onduleurs réseau',
}
function libelleFamille(famille) {
  if (FAMILLE_LABELS[famille]) return FAMILLE_LABELS[famille]
  const humain = String(famille).replace(/_/g, ' ')
  return humain.charAt(0).toUpperCase() + humain.slice(1)
}

// Une famille de produits potentiellement compatibles : ✓/✗ par produit,
// raison en texte atténué pour un ✗, en ton avertissement pour un ✓ « avec
// réserve » (raison non vide malgré `ok: true` — ex. donnée manquante qui
// n'empêche pas le verdict mais mérite d'être vue).
function FamilleCompat({ famille }) {
  const produits = famille.produits ?? []
  return (
    <div className="rounded-lg border border-border" data-testid={`pdet-compat-famille-${famille.famille}`}>
      <p className="border-b border-border px-3 py-2 text-xs uppercase tracking-wide text-muted-foreground">
        {libelleFamille(famille.famille)}
      </p>
      {produits.length === 0 ? (
        <p className="px-3 py-2 text-sm text-muted-foreground">
          Aucun produit de cette famille dans le stock.
        </p>
      ) : (
        <ul className="px-3 py-1">
          {produits.map((p) => (
            <li
              key={p.id}
              className="flex flex-col gap-0.5 border-b border-border py-2 last:border-b-0 sm:flex-row sm:items-baseline sm:gap-3"
            >
              <span className={p.ok ? 'text-sm text-success' : 'text-sm text-destructive'}>
                <span aria-hidden="true">{p.ok ? '✓' : '✗'}</span>{' '}
                <span className="sr-only">{p.ok ? 'Compatible : ' : 'Non compatible : '}</span>
                {p.nom}
              </span>
              {p.raison && (
                <span className={p.ok ? 'text-xs text-warning' : 'text-xs text-muted-foreground'}>
                  {p.raison}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function OngletCompatibilites({ produit }) {
  const { data, error } = useCompatibilites(produit.id)

  if (error) {
    return <p className="py-3 text-sm text-muted-foreground">Compatibilités indisponibles.</p>
  }
  if (data === undefined) return <Chargement />
  if (!data) {
    return <p className="py-3 text-sm text-muted-foreground">Compatibilités indisponibles.</p>
  }

  const ficheIncomplete = data.fiche_incomplete ?? []
  const { installable, bilan } = data
  const familles = data.familles ?? []

  return (
    <div className="flex flex-col gap-3" data-testid="pdet-compatibilites">
      {ficheIncomplete.length > 0 && (
        <div
          className="rounded-lg border border-warning/40 bg-warning/10 p-3"
          data-testid="pdet-compat-fiche-incomplete"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-warning">
            Fiche technique incomplète
          </p>
          <ul className="mt-1 list-disc pl-5 text-sm text-foreground">
            {ficheIncomplete.map((label) => <li key={label}>{label}</li>)}
          </ul>
          <p className="mt-1 text-xs text-muted-foreground">
            Ces champs alimentent le chiffrage, le schéma unifilaire — et ce calcul de
            compatibilité : un verdict ci-dessous peut rester incertain tant qu&apos;ils
            manquent.
          </p>
        </div>
      )}

      {bilan && (
        <div className="rounded-lg border border-border" data-testid="pdet-compat-bilan">
          <div className="flex items-center gap-2 border-b border-border px-3 py-2">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">
              Installable avec le stock actuel
            </span>
            <Badge tone={installable ? 'success' : 'warning'} className="ml-auto">
              {bilan.verdict}
            </Badge>
          </div>
          <div className="flex flex-col gap-2 px-3 py-2">
            {bilan.composition.length > 0 && (
              <ul className="flex flex-col gap-2" data-testid="pdet-compat-composition">
                {bilan.composition.map((item) => (
                  <li
                    key={`${item.role}-${item.produit_id}`}
                    className="border-b border-border pb-2 last:border-b-0 last:pb-0"
                  >
                    <p className="text-sm font-medium text-foreground">
                      {item.nom} × {item.quantite}
                    </p>
                    {item.detail && <p className="text-xs text-muted-foreground">{item.detail}</p>}
                  </li>
                ))}
              </ul>
            )}
            {bilan.problemes.length > 0 && (
              <ul className="flex flex-col gap-1" data-testid="pdet-compat-problemes">
                {bilan.problemes.map((p) => (
                  <li key={p} className="text-sm text-warning">{p}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {familles.map((f) => <FamilleCompat key={f.famille} famille={f} />)}

      <p className="text-xs text-muted-foreground">
        Marque préférée par gamme :{' '}
        <Link to="/parametres/gammes" className="underline">Paramètres → Gammes &amp; marques</Link>.
      </p>
    </div>
  )
}

/* ── STKCAT25 — Onglet « Utilisé dans » : devis / leads / chantiers ─────────
   OÙ ce produit sert-il ? Les trois listes viennent d'UN appel agrégé
   (`/stock/produits/<id>/utilise-dans/`) dont chaque moitié est produite par
   l'app propriétaire via son `selectors.py` et rejoue SA portée : un devis que
   /ventes masque à ce rôle n'apparaît pas ici non plus.

   Le panneau est monté PARESSEUSEMENT : Radix démonte l'onglet inactif, donc
   l'appel ne part qu'à l'ouverture de l'onglet (même patron que
   « Prévisionnel » et « Compatibilités »).

   Les liens pointent des paramètres RÉELLEMENT LUS par leur page (WIR176) :
     * `/ventes/devis?devis=<id>`  — DevisList.jsx lit `searchParams.get('devis')`
       (QX12, deep-link qui ouvre/surligne le devis) ;
     * `/crm/leads/<id>`           — route `/crm/leads/:id` (LeadDetailPage,
       `useParams()`), jamais un `?lead=` inventé ;
     * `/chantiers?id=<id>`        — InstallationsPage.jsx lit
       `searchParams.get('id')` (VX79).
   Aucun prix d'achat, aucune marge ne transite par cet onglet.            */

// Libellés des statuts de DEVIS. Vocabulaire fermé du domaine ventes, repli
// sur la valeur brute pour tout statut futur (jamais un tiret muet).
// QJR654 — la table unique (devisStatuts.js).
const DEVIS_STATUT_LABELS = STATUT_DEVIS_LABELS

function SectionUtiliseDans({ titre, vide, lignes, testid, children }) {
  return (
    <div className="rounded-lg border border-border" data-testid={testid}>
      <p className="border-b border-border px-3 py-2 text-xs uppercase tracking-wide text-muted-foreground">
        {titre}
      </p>
      {lignes.length === 0 ? (
        <p className="px-3 py-2 text-sm text-muted-foreground">{vide}</p>
      ) : (
        <ul className="px-3 py-1">{children}</ul>
      )}
    </div>
  )
}

function LigneUtiliseDans({ to, principal, secondaire, statut, date }) {
  return (
    <li className="flex flex-col gap-0.5 border-b border-border py-2 last:border-b-0 sm:flex-row sm:items-baseline sm:gap-3">
      <Link to={to} className="text-sm font-medium text-foreground underline-offset-2 hover:text-primary hover:underline">
        {principal}
      </Link>
      {secondaire && <span className="text-sm text-muted-foreground">{secondaire}</span>}
      <span className="text-xs text-muted-foreground sm:ml-auto">
        {statut} · {fmtDateFR(date)}
      </span>
    </li>
  )
}

function OngletUtiliseDans({ produitId }) {
  const [data, setData] = useState(undefined)
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true
    stockApi.getProduitUtiliseDans(produitId)
      .then((r) => { if (active) setData(r.data ?? null) })
      .catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [produitId])

  if (error) return <p className="py-3 text-sm text-muted-foreground">Utilisations indisponibles.</p>
  if (data === undefined) return <Chargement />
  if (!data) return <p className="py-3 text-sm text-muted-foreground">Utilisations indisponibles.</p>

  const devis = data.devis ?? []
  const leads = data.leads ?? []
  const chantiers = data.chantiers ?? []
  const limite = data.limite ?? 0

  return (
    <div className="flex flex-col gap-3" data-testid="pdet-utilise-dans">
      <SectionUtiliseDans
        titre="Devis" testid="pdet-utilise-dans-devis" lignes={devis}
        vide="Aucun devis ne chiffre ce produit."
      >
        {devis.map((d) => (
          <LigneUtiliseDans
            key={d.id} to={`/ventes/devis?devis=${d.id}`}
            principal={d.reference} secondaire={d.client_nom}
            statut={DEVIS_STATUT_LABELS[d.statut] ?? d.statut} date={d.date}
          />
        ))}
      </SectionUtiliseDans>

      <SectionUtiliseDans
        titre="Leads" testid="pdet-utilise-dans-leads" lignes={leads}
        vide="Aucun lead ne dépend de ce produit."
      >
        {leads.map((l) => (
          <LigneUtiliseDans
            key={l.id} to={`/crm/leads/${l.id}`}
            principal={l.nom} secondaire={l.ville}
            statut={STAGE_LABELS[l.stage] ?? l.stage} date={l.date}
          />
        ))}
      </SectionUtiliseDans>

      <SectionUtiliseDans
        titre="Chantiers" testid="pdet-utilise-dans-chantiers" lignes={chantiers}
        vide="Aucun chantier n'a réservé ce produit."
      >
        {chantiers.map((c) => (
          <LigneUtiliseDans
            key={c.id} to={`/chantiers?id=${c.id}`}
            principal={c.reference} secondaire={c.client_nom}
            statut={CHANTIER_STATUT_LABELS[c.statut] ?? c.statut} date={c.date}
          />
        ))}
      </SectionUtiliseDans>

      {limite > 0 && (
        <p className="text-xs text-muted-foreground">
          Au plus {limite} lignes par liste, des plus récentes aux plus anciennes.
          Un devis, un lead ou un chantier hors de votre périmètre de visibilité
          n&apos;apparaît pas ici — exactement comme dans son propre module.
        </p>
      )}
    </div>
  )
}

// ── WIR221/XSTK10 — mise au rebut (motif obligatoire) ───────────────────────
// Casse/obsolescence/péremption/vol/défaut/erreur/autre : crée un mouvement
// de SORTIE et décrémente le stock, jamais un simple ajustement silencieux.
// Réutilisé depuis StockList (catalogue) ET la fiche produit (ci-dessous).
const MOTIFS_REBUT = [
  { value: 'casse', label: 'Casse' },
  { value: 'obsolete', label: 'Obsolète' },
  { value: 'perime', label: 'Périmé' },
  { value: 'vol', label: 'Vol' },
  { value: 'defaut', label: 'Défaut' },
  { value: 'erreur', label: 'Erreur' },
  { value: 'autre', label: 'Autre' },
]

export function RebutModal({ produit, emplacements = [], onClose, onDone }) {
  const [quantite, setQuantite] = useState('1')
  const [motif, setMotif] = useState('')
  const [emplacementId, setEmplacementId] = useState('')
  const [referenceChantier, setReferenceChantier] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [erreurQte, setErreurQte] = useState(null)  // AERR87 — sous le champ Quantité

  const submit = async () => {
    const qte = parseInt(quantite, 10)
    setErreurQte(null)
    if (String(quantite).trim() && !estEntierSaisi(quantite)) { setErreurQte(MESSAGE_ENTIER); return }
    if (!Number.isInteger(qte) || qte <= 0) { setErreurQte('Saisissez une quantité positive.'); return }
    if (!motif) { setError('Le motif est obligatoire.'); return }
    setBusy(true); setError(null)
    try {
      const r = await stockApi.rebuterProduit(produit.id, {
        quantite: qte,
        motif,
        ...(emplacementId ? { emplacement: Number(emplacementId) } : {}),
        ...(referenceChantier.trim() ? { reference_chantier: referenceChantier.trim() } : {}),
      })
      onDone?.(r.data)
      onClose()
    } catch (err) {
      setError(err?.response?.data?.detail ?? 'La mise au rebut a échoué.')
    } finally { setBusy(false) }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Mettre au rebut — {produit.nom}</DialogTitle>
          <DialogDescription>
            Crée un mouvement de sortie et décrémente le stock. Donnée interne,
            jamais sur un document client.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium" htmlFor="rebut-qte">Quantité</label>
          <Input id="rebut-qte" type="number" min="1" max={produit.quantite_stock || undefined}
                 inputMode="numeric" value={quantite}
                 onChange={(e) => setQuantite(e.target.value)} />
          {erreurQte && <p role="alert" className="text-xs text-destructive">{erreurQte}</p>}
          <p className="text-xs text-muted-foreground">Stock actuel : {produit.quantite_stock ?? 0}</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium" htmlFor="rebut-motif">Motif</label>
          <Select value={motif || '__none'} onValueChange={(v) => setMotif(v === '__none' ? '' : v)}>
            <SelectTrigger id="rebut-motif"><SelectValue placeholder="— Choisir un motif —" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">— Choisir un motif —</SelectItem>
              {MOTIFS_REBUT.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {emplacements.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="rebut-emplacement">Emplacement (optionnel)</label>
            <Select value={emplacementId || '__none'} onValueChange={(v) => setEmplacementId(v === '__none' ? '' : v)}>
              <SelectTrigger id="rebut-emplacement"><SelectValue placeholder="— Dépôt principal —" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">— Dépôt principal —</SelectItem>
                {emplacements.map((e) => <SelectItem key={e.id} value={String(e.id)}>{e.nom}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium" htmlFor="rebut-chantier">Référence chantier (optionnel)</label>
          <Input id="rebut-chantier" value={referenceChantier}
                 onChange={(e) => setReferenceChantier(e.target.value)} />
        </div>

        <AlerteErreur error={error} />

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>Annuler</Button>
          <Button type="button" variant="destructive" loading={busy} onClick={submit}>
            {busy ? '…' : 'Mettre au rebut'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// Export nommé : testé directement. `onRebut` suit le même patron que
// `onEdit` : le PARENT le passe seulement quand le rôle a le droit
// d'écriture (`canWrite ? refresh : null`) — sans lui, aucun bouton.
export function ProduitDetail({ produit, onClose, onEdit, onRebut, onPanneauParDefaut }) {
  // VX98 — bouton « Historique » → Journal pré-filtré sur CE produit, visible
  // uniquement avec la permission journal_activite_voir (AuditLog couvre tous
  // les modèles ; le backend re-vérifie la permission).
  const canViewJournal = useHasPermission('journal_activite_voir')
  const estAdmin = useIsAdmin()
  const canDeleteStock = useHasPermission('stock_supprimer') || estAdmin  // ADRG131 — PeutSupprimerStock
  // WIR221/XSTK10 — mise au rebut : modale gérée LOCALEMENT (la fiche reste
  // ouverte pendant/après l'action, contrairement à « Modifier » qui ferme
  // cette fiche pour ouvrir le formulaire).
  const [showRebut, setShowRebut] = useState(false)
  // APX18 — icône de catégorie en titre (repli visuel construit d'office) ;
  // repli générique `PackageSearch` si le produit n'a pas de catégorie.
  // Cf. CatalogueTable : resoudre l'icone en ligne via `createElement` plutot
  // que de la lier a une variable PascalCase pendant le rendu (le compilateur
  // React y voit une creation de composant au rendu).
  const iconeTitre = produit.categorie?.nom ? categorieIcone(produit) : PackageSearch
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {createElement(iconeTitre, {
              className: 'size-4 text-muted-foreground', 'aria-hidden': 'true',
            })}
            {produit.nom}{produit.sku ? ` (${produit.sku})` : ''}
          </DialogTitle>
          <DialogDescription>
            Engagements d&apos;achat, rapport prévisionnel et fiche technique —
            donnée interne, lecture seule.
          </DialogDescription>
        </DialogHeader>

        <EnTetePhoto produit={produit} />

        {/* D-ACAL-169 — rien pour un produit qui n'est pas un panneau ; le geste
            seulement pour qui porte `catalogue_prix_modifier` (droit du serveur). */}
        {/* La clé = produit + drapeau SERVI : un autre produit (ou le même relu avec
            un autre drapeau) remonte l'action, jamais un état d'un produit précédent. */}
        <ActionPanneauParDefaut key={`${produit.id}:${Boolean(produit.panneau_par_defaut)}`}
                                produit={produit} onChange={onPanneauParDefaut} />

        {/* VX159/VX250 — RelationCounters : réutilise `produit.bcf_sources_en_commande`
            déjà chargé (prop, ZÉRO appel réseau nouveau).
            STKCAT25 — le compteur PERD son `to` : il menait à la liste NUE des
            bons de commande fournisseur, sans filtre par produit (aucun n'existe
            sur BonsCommandeFournisseur.jsx). Un lien qui abandonne le lecteur
            sur une liste entière n'est pas un lien, c'est une fausse piste —
            même arbitrage que le compteur « chantiers » de ClientDetailPanel,
            qui reste un nombre STATIQUE faute de pré-filtre réel. Le détail des
            BCF sources est de toute façon juste en dessous, dans l'onglet « En
            commande ». `prix_achat` ne transite jamais par ce composant. */}
        <RelationCounters
          className="mb-3"
          counters={[{
            label: 'bons de commande en cours',
            count: produit.bcf_sources_en_commande?.length ?? 0,
          }]}
        />

        <Tabs defaultValue="en-commande">
          <TabsList>
            <TabsTrigger value="en-commande">En commande</TabsTrigger>
            <TabsTrigger value="previsionnel">Prévisionnel</TabsTrigger>
            {/* APX20 — 3ᵉ onglet, à côté des deux onglets achats. */}
            <TabsTrigger value="fiche">Fiche technique</TabsTrigger>
            {/* PVCOMPAT — 4ᵉ onglet : compatibilités + installabilité. */}
            <TabsTrigger value="compat">Compatibilités</TabsTrigger>
            {/* STKCAT25 — 6ᵉ onglet : où ce produit est-il utilisé ? */}
            <TabsTrigger value="utilise-dans">Utilisé dans</TabsTrigger>
            {/* AGR623 — saison de réappro (irrigation) : profils saisonniers. */}
            <TabsTrigger value="saison">Saison de réappro</TabsTrigger>
          </TabsList>
          <TabsContent value="en-commande">
            <OngletEnCommande produit={produit} />
          </TabsContent>
          <TabsContent value="previsionnel">
            <OngletPrevisionnel produitId={produit.id} />
          </TabsContent>
          <TabsContent value="fiche">
            <OngletFicheTechnique produit={produit} onEdit={onEdit} />
          </TabsContent>
          <TabsContent value="compat">
            <OngletCompatibilites produit={produit} />
          </TabsContent>
          {/* STKCAT25 — monté seulement à l'ouverture (Radix démonte l'onglet
              inactif) : aucun appel réseau tant que l'onglet n'est pas lu. */}
          <TabsContent value="utilise-dans">
            <OngletUtiliseDans produitId={produit.id} />
          </TabsContent>
          {/* AGR623 — monté à l'ouverture seulement ; écriture réservée aux
              rôles qui reçoivent `onEdit` (même règle que « Modifier »). */}
          <TabsContent value="saison">
            <ProfilsSaisonniersSection produit={produit} canWrite={Boolean(onEdit)} canDelete={canDeleteStock} />
          </TabsContent>
        </Tabs>

        <DialogFooter>
          {canViewJournal && (
            <Button asChild type="button" variant="outline">
              <Link to={`/journal?model=produit&object_id=${produit.id}`}>
                <History className="size-4" aria-hidden="true" /> Historique
              </Link>
            </Button>
          )}
          {/* WIR221/XSTK10 — mise au rebut (motif obligatoire). */}
          {onRebut && (
            <Button type="button" variant="outline" onClick={() => setShowRebut(true)}>
              <Trash2 className="size-4" aria-hidden="true" /> Mettre au rebut
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>Fermer</Button>
        </DialogFooter>
      </DialogContent>
      {showRebut && (
        <RebutModal produit={produit} onClose={() => setShowRebut(false)}
                    onDone={() => { onRebut?.(); setShowRebut(false) }} />
      )}
    </Dialog>
  )
}

export default ProduitDetail
