import { createElement, useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle, History, Pencil, Trash2, PackageSearch, PackagePlus,
  TrendingDown, PackageX, Layers,
} from 'lucide-react'
import {
  Badge, Button, Checkbox, DataTable, EditableCell, Progress,
} from '../../ui'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'
import {
  categorieIcone, jaugeStock, keySpec, prixTtc, sansPrix, severiteStock,
  SEV_BAS, SEV_OK, SEV_RUPTURE,
  produitsPompageACompleter, kitPompageChiffrable, roleDuProduitPompage,
  produitCiACompleter, raisonCiACompleter,
  etatPrixCi, TEXTE_TARIF_PARAMETRES_CI, TEXTE_PRIX_BAREME_CI, ROUTE_PARAMETRES_PRESTATIONS_CI,
} from '../../features/stock/catalogue'
import { formatMAD, formatNumber } from '../../lib/format'
import {
  estResumePanneau, panneauDefautInutilisable, LIBELLE_DEFAUT_INUTILISABLE,
} from '../../features/stock/panneauParDefaut'
import {
  FICHE_ABSENTE, FICHE_PARTIELLE, FICHE_COMPLETE,
  completudeFiche, TON_FICHE, LABEL_FICHE,
} from './ficheCompletude'
// PVOND (fondateur 18/08) — même verrou de complétude que la bannière
// « Onduleur(s) non chiffrable(s) » du générateur de devis : visible ICI,
// avant qu'un onduleur incomplet ne surprenne un devis.
import { onduleurSpecsManquantes } from '../../features/ventes/calc/classification.js'

/* ============================================================================
   J142 — Stock refonte : le catalogue produits passe au moteur DataTable
   unifié (la même grille premium que les autres listes de l'ERP).

   Apports par rapport à l'ancien rendu en cartes groupées :
   - virtualisation automatique au-delà de ~100 lignes (gros catalogue) ;
   - édition de cellule sur le contrat clavier EditableCell (double-clic ou
     Entrée/F2 ouvre, Entrée valide, Échap annule) — prix HT, stock, seuil ;
   - états vide / chargement gérés par le moteur (squelettes calqués sur la
     vraie disposition, jamais de spinner en parallèle) + useDelayedLoading
     pour ne rien clignoter sur une attente imperceptible ;
   - cartes mobiles : repli automatique du moteur sous 768 px (data-dt-cards).

   APX18 — vignette 40 px en 1ʳᵉ colonne : la photo du produit, ou l'icône de
   sa catégorie. La boîte est identique dans les deux cas.

   APX19 — le niveau de stock se lit sans le lire : jauge colorée, sévérité
   RUPTURE ≠ SOUS SEUIL (elles partageaient un badge unique), et surtout UNE
   SEULE hauteur de ligne — chaque zone de cellule est réservée même vide, et
   le réassort a quitté la grille pour le menu de ligne.

   STATUS / DONNÉES INTERNES : `prix_achat` n'est JAMAIS exposé ici (donnée
   interne). On affiche prix de vente HT, TTC, stock, seuil — comme l'écran
   historique.
   ========================================================================== */

const fmtNum2 = (n) => formatMAD(n, { withSymbol: false })

/* APX18 — Vignette 40 px de la 1re colonne : la photo si le produit en a une,
   sinon l'ICÔNE de sa catégorie, teintée. La boîte fait exactement la même
   taille dans les deux cas (`.pcat-vignette`, dimensions fixes en CSS) : la
   hauteur de ligne ne dépend jamais de la présence d'une photo.
   La photo est INTERNE — cette vignette ne sort jamais vers un PDF ni vers un
   document client, et n'est jamais rendue à côté de `prix_achat`. */
function VignetteProduit({ produit }) {
  // `categorieIcone` renvoie un composant lucide STABLE issu d'une table de
  // correspondance — mais le lier a une variable PascalCase pendant le rendu
  // ressemble a « creer un composant au rendu » pour le compilateur React.
  // `createElement` avec la resolution en ligne dit la meme chose sans l'ambiguite.
  return (
    <span className="pcat-vignette" data-testid="pcat-vignette" aria-hidden="true">
      {produit.image_url
        ? <img src={produit.image_url} alt="" loading="lazy" />
        : createElement(categorieIcone(produit), { className: 'size-5' })}
    </span>
  )
}

// Valeur de vente HT du catalogue affiché (somme prix_vente × quantité) — sert
// à la ligne de sous-totaux du moteur.
const valeurVente = (rows) => rows.reduce(
  (s, p) => s + (parseFloat(p.prix_vente) || 0) * (Number(p.quantite_stock) || 0), 0)

// ASTK207 (MVT-21) — la suggestion de réassort (« commander ~N ») est LUE du
// serveur (`quantite_suggeree` du ProduitSerializer = `quantite_suggeree_nette`,
// la même fonction que a-reapprovisionner et previsions-reappro : cible
// effective − disponible − en commande). Plus aucune formule ici (l'ancien
// « seuil × 2 » ignorait la cible de réappro et le seuil saisonnier).

/* APX19 — Ton de la jauge par sévérité. La logique de sévérité elle-même
   (`severiteStock`) et le barème de la jauge (`jaugeStock`) vivent dans
   `features/stock/catalogue.js` avec le reste des règles de catalogue : ce
   fichier-ci ne contient que des composants (règle fast-refresh). */
const TON_SEV = {
  [SEV_RUPTURE]: 'danger',
  [SEV_BAS]: 'warning',
  [SEV_OK]: 'success',
}

// Badge réutilisé par ProduitDetail.jsx — un seul rendu pour les deux écrans.
export function BadgeCompletudeFiche({ fiche }) {
  const { statut, manquants } = completudeFiche(fiche)
  const titre = statut === FICHE_COMPLETE
    ? 'Tous les champs requis sont renseignés.'
    : statut === FICHE_PARTIELLE
      ? `Champs manquants : ${manquants.join(', ')}.`
      : (fiche
        ? 'Type de fiche non renseigné — complétude non évaluable.'
        : 'Aucune fiche technique pour ce produit.')
  return <Badge tone={TON_FICHE[statut]} title={titre}>{LABEL_FICHE[statut]}</Badge>
}

// Ligne de détail du stock — TOUJOURS rendue (vide si rien à dire) : c'est ce
// qui garantit une hauteur de ligne unique quelles que soient les données.
function detailStock(p) {
  if ((Number(p.quantite_reservee) || 0) > 0) {
    return `${p.quantite_reservee} rés. · ${p.quantite_disponible} dispo`
  }
  // N15 — ventilation par emplacement (lecture) si le stock est réparti.
  if (Array.isArray(p.stock_par_emplacement) && p.stock_par_emplacement.length > 1) {
    return p.stock_par_emplacement
      .map((b) => `${b.emplacement_nom} ${b.quantite}`).join(' · ')
  }
  return ''
}

// Validation partagée : nombre fini ≥ 0 (stock, seuil, prix). Renvoie un
// message FR ou null. Le formulaire reste « libre » côté saisie ; cette
// validation est volontairement minimale (refuse seulement l'absurde).
const validatePositif = (v) => {
  if (v === '' || v === null || v === undefined) return 'Valeur requise'
  const n = Number(v)
  if (!Number.isFinite(n) || n < 0) return 'Valeur invalide'
  return null
}

// ERR-ASTK209 — la cellule « Stock » pose un comptage d'inventaire : seul un
// ENTIER est accepté (7,5 ne doit jamais être tronqué en 7 en silence).
const validateEntierPositif = (v) => {
  const base = validatePositif(v)
  if (base) return base
  return Number.isInteger(Number(v)) ? null : 'Entier requis'
}

/** D-ACAL-169 — « Panneau par défaut : <nom> (<Pmax> Wc) », ou « Aucun panneau
 *  par défaut » et la raison servie (contrat `panneau_par_defaut.json`, lu par
 *  `usePanneauParDefaut` de l'écran). Aucun prix ; rien sans résumé servi. */
export function LignePanneauParDefaut({ resume }) {
  if (!estResumePanneau(resume)) return null
  if (resume.source === 'designe') {
    return (
      <p data-testid="panneau-par-defaut-ligne" className="text-sm text-foreground">
        Panneau par défaut : <strong>{resume.nom}</strong>
        {resume.pmax_wc != null && ` (${formatNumber(resume.pmax_wc)} Wc)`}
      </p>
    )
  }
  // D-ACAL-169 (rejeu) — un produit désigné mais inutilisable n'est pas « aucun » : le motif servi le nomme.
  const titre = panneauDefautInutilisable(resume) ? LIBELLE_DEFAUT_INUTILISABLE : 'Aucun panneau par défaut'
  return (
    <p data-testid="panneau-par-defaut-ligne" className="text-sm text-muted-foreground">
      <span className="font-medium text-foreground">{titre}</span>
      {resume.motif && <> — {resume.motif}</>}
    </p>
  )
}

export function CatalogueTable({
  produits,
  loading = false,
  canWrite = false,
  canDelete = false,
  onEdit,
  onDelete,
  onHistorique,
  onReapprovisionner,
  onInlineSave,
  // ASTK33 (C-ASTK-005) — la cellule « Stock » pose un comptage d'inventaire
  // (ajustement tracé, `onAjusterStock(produit, niveau)`), jamais un PATCH de
  // `quantite_stock` ; sans ce rappel, la cellule reste en lecture seule.
  onAjusterStock,
  // ASTK21 (D-ASTK-3) — édition en place du prix de vente réservée au code
  // `catalogue_prix_modifier` (calculé par l'écran, qui a le store).
  canEditPrix = true,
  // D-ACAL-152 — faux pour un compte sans « voir les prix de vente »
  // (Technicien) : les colonnes « Prix vente HT » / « Prix TTC » et le
  // sous-total de valeur ne sont PAS rendus (jamais une colonne de « — »).
  voitPrixVente = true,
  onDetail,
  // WIR221/XSTK10 — mise au rebut (motif obligatoire).
  onRebut,
  selected,
  onToggleSelect,
  // PV8 — Map(produit_id → FicheTechnique) chargée une seule fois par l'écran
  // liste (jamais un appel par ligne) ; absente/vide → toutes les lignes
  // affichent « Fiche absente ».
  fichesParProduit,
  // STKCAT26 — export délégué par l'écran (StockList) au serveur (xlsx) ;
  // sans lui, repli CSV client du moteur (comportement historique inchangé).
  onExport,
  // D-ACAL-169 — résumé « panneau par défaut » servi par le stock (contrat
  // panneau_par_defaut.json) ; absent → aucune ligne (rendu d'hier).
  panneauParDefaut,
}) {
  // L153 — n'affiche les squelettes que si l'attente se prolonge (anti-clignotement).
  const { showSkeleton } = useDelayedLoading(loading && (produits?.length ?? 0) === 0)
  const editable = canWrite && typeof onInlineSave === 'function'

  const selectable = canWrite && typeof onToggleSelect === 'function' && selected instanceof Set

  // STKCAT26 — bascule « Grouper par catégorie » (moteur DataTable, `groupBy`).
  // OFF par défaut : rendu strictement identique à avant tant qu'elle n'est
  // pas activée (le rail de StockList filtre déjà sur UNE catégorie ; grouper
  // aide surtout en vue « Tout le catalogue »).
  const [grouped, setGrouped] = useState(false)

  // AGR106 — « Pompage à compléter » : filtre OFF par défaut (rendu identique
  // tant qu'on ne l'active pas) + bandeau « kit pompage chiffrable ». Lecture
  // seule ; rien n'apparaît sur un catalogue sans aucun article pompage.
  // CCAT9 — `/stock?ci=a_completer` / `/stock?pompage=a_completer` (liens de
  // l'encadré « Prêt pour les devis ») ouvrent ces filtres, au montage ET à
  // chaque navigation (l'encadré vit sur /stock : le clic ne remonte rien).
  const [paramsUrl] = useSearchParams()
  const { key: cleNavigation } = useLocation()
  const filtreUrl = (nom) => paramsUrl.get(nom) === 'a_completer'
  // Les articles en cause nommés par l'encadré (`&articles=12,34`) : le filtre
  // les montre même quand sa règle locale ne reconnaît pas leur motif (type de
  // pompe, calibre, plage batterie… calculés côté serveur).
  const idsUrl = () => new Set((paramsUrl.get('articles') ?? '').split(',')
    .map(Number).filter((n) => n > 0))
  const [idsEnCause, setIdsEnCause] = useState(idsUrl)
  const [pompageACompleterSeul, setPompageACompleterSeul] = useState(() => filtreUrl('pompage'))
  const aDuPompage = useMemo(
    () => (produits ?? []).some((p) => !p?.is_archived && roleDuProduitPompage(p)),
    [produits])
  const aCompleter = useMemo(
    () => produitsPompageACompleter(produits, fichesParProduit, { prixMasques: !voitPrixVente }),
    [produits, fichesParProduit, voitPrixVente])
  const kitPompage = useMemo(
    () => kitPompageChiffrable(produits, fichesParProduit),
    [produits, fichesParProduit])
  // CIQ104 — « C&I à compléter » : rôle C&I sans prix ou exclu (fiche
  // incomplète…), lu sur `etat_ci` servi par l'API. OFF par défaut ; absent
  // d'un catalogue sans aucun article C&I.
  const [ciACompleterSeul, setCiACompleterSeul] = useState(() => filtreUrl('ci'))
  // Ajustement pendant le rendu (pas d'effet) : une fois par navigation.
  const [navigationVue, setNavigationVue] = useState(cleNavigation)
  if (navigationVue !== cleNavigation) {
    setNavigationVue(cleNavigation)
    setIdsEnCause(idsUrl())
    if (filtreUrl('ci')) setCiACompleterSeul(true)
    if (filtreUrl('pompage')) setPompageACompleterSeul(true)
  }
  const aDuCi = useMemo(
    () => (produits ?? []).some((p) => !p?.is_archived && p?.etat_ci),
    [produits])
  const ciACompleter = useMemo(
    () => (produits ?? []).filter((p) => !p?.is_archived && produitCiACompleter(p)),
    [produits])
  const donneesAffichees = useMemo(() => {
    let liste = produits ?? []
    if (pompageACompleterSeul) {
      const ids = new Set(aCompleter.map((x) => x.produit.id))
      liste = liste.filter((p) => ids.has(p.id) || idsEnCause.has(p.id))
    }
    if (ciACompleterSeul) {
      liste = liste.filter((p) => produitCiACompleter(p) || idsEnCause.has(p.id))
    }
    return liste
  }, [produits, pompageACompleterSeul, aCompleter, ciACompleterSeul, idsEnCause])
  const basculer = (setFiltre) => () => {
    setIdsEnCause(new Set())
    setFiltre((v) => !v)
  }

  const columns = useMemo(() => [
    // Colonne de selection (multi-selection pilotee par StockList → BulkProductBar).
    // Rendue uniquement quand l'ecran fournit un Set + un toggle (droit d'ecriture).
    ...(selectable ? [{
      id: '__select',
      header: '',
      width: 44,
      searchable: false,
      sortable: false,
      hideable: false,
      reorderable: false,
      pinnable: false,
      exportValue: () => '',
      cell: (value, p) => (
        <span onClick={(e) => e.stopPropagation()}>
          <Checkbox
            checked={selected.has(p.id)}
            onCheckedChange={() => onToggleSelect(p.id)}
            aria-label={`Sélectionner ${p.nom}`}
          />
        </span>
      ),
    }] : []),
    {
      id: 'nom',
      header: 'Produit',
      // APX18 — +40 px de vignette + gouttière : la largeur mini suit, sinon
      // le nom se tronque plus tôt qu'avant l'ajout du visuel.
      minWidth: 272,
      // Titre mobile (1re colonne) — vignette (APX18) + nom + SKU + marque.
      cell: (value, p) => {
        // PVOND — onduleur GRISÉ par le verrou de complétude (même donnée
        // que la bannière du générateur de devis, `produit.specs_solaire`,
        // déjà servie par la liste des produits — aucun appel réseau de plus).
        const manquantesOnduleur = onduleurSpecsManquantes(p)
        return (
          <div className="flex min-w-0 items-center gap-2.5">
            <VignetteProduit produit={p} />
            <div className="min-w-0">
              <div className="truncate font-medium text-foreground">{p.nom}</div>
              <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                {p.sku
                  ? <span className="font-mono">{p.sku}</span>
                  : <Badge tone="warning">SKU manquant</Badge>}
                {(p.marque || '').trim() && <span>· {p.marque}</span>}
                {p.panneau_par_defaut && (panneauDefautInutilisable(panneauParDefaut)
                  ? <Badge tone="warning" title={panneauParDefaut.motif}>{LIBELLE_DEFAUT_INUTILISABLE}</Badge>
                  : <Badge tone="success">Panneau par défaut</Badge>)}
                {manquantesOnduleur.length > 0 && (
                  <Badge
                    tone="warning"
                    title={`Non chiffrable — il manque : ${manquantesOnduleur.join(', ')}`}
                  >
                    Non chiffrable
                  </Badge>
                )}
              </div>
            </div>
          </div>
        )
      },
      exportValue: (p) => `${p.nom}${p.sku ? ` (${p.sku})` : ''}`,
    },
    {
      id: 'categorie',
      header: 'Catégorie',
      minWidth: 130,
      // STKCAT17 — colonne désormais cherchable (le moteur DataTable, pas la
      // recherche transverse déjà servie par StockList en amont).
      searchable: true,
      accessor: (p) => p.categorie?.nom ?? '—',
      // STKCAT17 — `categorie_type_display` (déjà sérialisé sur chaque produit
      // par le backend) sous le nom de catégorie : le TYPE (ex. « Onduleur »)
      // que le chantier/le dimensionnement lisent, jusqu'ici invisible ici.
      cell: (value, p) => (
        <div className="min-w-0">
          <div className="truncate">{value}</div>
          {p.categorie_type_display && (
            <Badge tone="neutral">{p.categorie_type_display}</Badge>
          )}
        </div>
      ),
      exportValue: (p) => p.categorie?.nom ?? '—',
    },
    {
      id: 'spec',
      header: 'Caractéristique',
      minWidth: 140,
      searchable: false,
      sortable: false,
      accessor: (p) => keySpec(p) ?? '',
      cell: (v) => (v ? <Badge tone="primary">{v}</Badge> : <span className="text-muted-foreground">—</span>),
      exportValue: (p) => keySpec(p) ?? '',
    },
    {
      id: 'fiche_technique',
      header: 'Fiche technique',
      minWidth: 140,
      searchable: false,
      sortable: false,
      accessor: (p) => fichesParProduit?.get(p.id),
      cell: (fiche) => <BadgeCompletudeFiche fiche={fiche} />,
      exportValue: (p) => LABEL_FICHE[completudeFiche(fichesParProduit?.get(p.id)).statut],
    },
    ...(voitPrixVente ? [{
      id: 'prix_vente',
      header: 'Prix vente HT',
      align: 'right',
      numeric: true,
      width: 150,
      searchable: false,
      accessor: (p) => p.prix_vente,
      // STKCAT17 — le badge « prix à renseigner » vivait UNIQUEMENT dans la
      // branche lecture seule : un éditeur (celui qui peut justement corriger
      // le prix) ne le voyait jamais, juste une cellule éditable à « 0.00 HT ».
      // Le format de la colonne porte désormais la même règle des DEUX côtés.
      cell: (value, p) => {
        // ASTK254 (D-ACI-4=a) — une prestation C&I n'est tarifée que dans
        // Paramètres › Devis › Prestations C&I : le badge le dit (avec le lien)
        // au lieu d'inviter à saisir un prix que le moteur ignore.
        const fmt = (v, r) => {
          if (!sansPrix(r)) return `${formatMAD(v, { withSymbol: false })} HT`
          if (etatPrixCi(r) === 'parametres') {
            return (
              <Link to={ROUTE_PARAMETRES_PRESTATIONS_CI}
                 data-testid="tarif-parametres-ci"
                 onClick={(e) => e.stopPropagation()}>
                <Badge tone="info">{TEXTE_TARIF_PARAMETRES_CI}</Badge>
              </Link>
            )
          }
          // CCAT3 — coffret C&I tarifé par barème (par onduleur / par panneau) :
          // le prix est connu, seul le prix de vente fixe est absent.
          if (etatPrixCi(r) === 'bareme') {
            return <Badge tone="info">{TEXTE_PRIX_BAREME_CI}</Badge>
          }
          return <Badge tone="warning">prix à renseigner</Badge>
        }
        if (!editable || !canEditPrix) return <span className="tabular-nums">{fmt(value, p)}</span>
        return (
          <EditableCell
            value={value}
            row={p}
            align="right"
            inputType="number"
            format={fmt}
            validate={validatePositif}
            onSave={(v, r) => onInlineSave(r, 'prix_vente', v)}
          />
        )
      },
      exportValue: (p) => p.prix_vente,
      // Sous-total : valeur de vente HT du catalogue affiché (prix × quantité).
      summaryFormat: (n) => `${fmtNum2(n)} DH HT`,
      summaryRender: (n) => <span className="text-foreground">{fmtNum2(n)} DH HT</span>,
    },
    {
      id: 'ttc',
      header: 'Prix TTC',
      align: 'right',
      numeric: true,
      width: 140,
      searchable: false,
      // Métrique clé en carte mobile (montant en grand).
      mobileMetric: true,
      accessor: (p) => prixTtc(p),
      cell: (v, p) => (
        sansPrix(p)
          ? <span className="text-muted-foreground">—</span>
          : (
            <span className="font-semibold tabular-nums">
              {formatMAD(v, { withSymbol: false })} DH{' '}
              <span className="text-xs font-normal text-muted-foreground">TTC · TVA {parseFloat(p.tva ?? 20)}%</span>
            </span>
          )
      ),
      exportValue: (p) => prixTtc(p),
    }] : []),
    {
      id: 'quantite_stock',
      header: 'Stock',
      align: 'right',
      numeric: true,
      // APX19 — la jauge et sa ligne de détail ont besoin d'un peu d'air.
      width: 150,
      searchable: false,
      accessor: (p) => p.quantite_stock,
      // APX19 — trois zones de hauteur FIXE : le chiffre, la jauge, une ligne
      // de détail toujours présente (vide si rien à dire). La ligne du tableau
      // a donc une seule hauteur, quelles que soient les données.
      cell: (value, p) => {
        const sev = severiteStock(p)
        const body = canWrite && typeof onAjusterStock === 'function'
          ? (
            <EditableCell
              value={value}
              row={p}
              align="right"
              inputType="number"
              validate={validateEntierPositif}
              onSave={(v, r) => onAjusterStock(r, v)}
            />
          )
          : <strong className={sev === SEV_OK ? '' : 'text-destructive'}>{value}</strong>
        const detail = detailStock(p)
        return (
          <div className="pcat-stock">
            <div className="pcat-stock-val">{body}</div>
            <Progress
              className="pcat-jauge"
              value={jaugeStock(p)}
              tone={TON_SEV[sev]}
              aria-label={`Niveau de stock : ${value} en stock, seuil d'alerte ${p.seuil_alerte ?? 0}`}
            />
            <span className="pcat-stock-detail" data-testid="pcat-stock-detail">{detail}</span>
          </div>
        )
      },
      exportValue: (p) => p.quantite_stock,
    },
    {
      id: 'seuil_alerte',
      header: 'Seuil',
      align: 'right',
      numeric: true,
      // APX19 — la cellule ne porte plus que le seuil + un badge : elle n'a
      // plus besoin de la largeur qu'exigeait le bouton « Réapprovisionner ».
      width: 128,
      searchable: false,
      accessor: (p) => p.seuil_alerte,
      // APX19 — DEUX zones de hauteur fixe : le seuil, puis UN emplacement de
      // badge (occupé ou vide). Avant, cette cellule empilait jusqu'à quatre
      // éléments (seuil + badge + « commander ~N » + bouton) : c'est elle qui
      // faisait varier la hauteur de ligne d'un produit à l'autre. Le « commander
      // ~N » et l'action de réassort ont rejoint le menu de ligne (≤ 2 clics,
      // 1 seul au survol) — rien n'est perdu, la hauteur ne bouge plus.
      cell: (value, p) => {
        const sev = severiteStock(p)
        return (
          <div className="pcat-seuil">
            <div className="pcat-seuil-val">
              {editable
                ? (
                  <EditableCell
                    value={value}
                    row={p}
                    align="right"
                    inputType="number"
                    validate={validatePositif}
                    onSave={(v, r) => onInlineSave(r, 'seuil_alerte', v)}
                  />
                )
                : <span className="tabular-nums">{value}</span>}
            </div>
            <span className="pcat-sev" data-testid="pcat-sev">
              {sev === SEV_RUPTURE && (
                <Badge tone="danger"><AlertTriangle className="size-3" /> Rupture</Badge>
              )}
              {sev === SEV_BAS && (
                <Badge tone="warning"><TrendingDown className="size-3" /> Sous seuil</Badge>
              )}
            </span>
          </div>
        )
      },
      exportValue: (p) => p.seuil_alerte,
    },
  ], [editable, canWrite, canEditPrix, voitPrixVente, onInlineSave, onAjusterStock, selectable, selected, onToggleSelect, fichesParProduit, panneauParDefaut])

  // Actions de ligne (≤2 rapides + menu kebab) — historique / éditer / supprimer.
  const rowActions = (p) => {
    const acts = []
    // APX19 — le réassort passe en PREMIÈRE action : le moteur révèle les deux
    // premières au survol (et en permanence au toucher), donc réapprovisionner
    // coûte 1 clic à la souris et 2 par le menu. Il n'apparaît que sur un
    // produit qui en a besoin, et la quantité suggérée est DANS le libellé —
    // c'est elle qui vivait en 3ᵉ ligne de la cellule Seuil.
    if (onReapprovisionner && severiteStock(p) !== SEV_OK) {
      const suggestion = Number(p.quantite_suggeree) || 0
      acts.push({
        id: 'reappro',
        label: suggestion > 0
          ? `Réapprovisionner (commander ~${suggestion})`
          : 'Réapprovisionner',
        icon: PackagePlus,
        onClick: () => onReapprovisionner(p),
      })
    }
    // ZPUR10/ZSTK3 — fiche produit : quantité « en commande » + prévisionnel.
    if (onDetail) acts.push({ id: 'detail', label: 'Fiche produit (en commande, prévisionnel)', icon: PackageSearch, onClick: () => onDetail(p) })
    if (onHistorique) acts.push({ id: 'hist', label: 'Historique des mouvements', icon: History, onClick: () => onHistorique(p) })
    if (canWrite && onEdit) acts.push({ id: 'edit', label: 'Éditer', icon: Pencil, onClick: () => onEdit(p) })
    // WIR221/XSTK10 — mise au rebut (motif obligatoire) : distincte de la
    // suppression (icône dédiée), séparée du bloc édition. ADRG107 : le parent
    // décide (`onRebut` fourni sous `stock_mouvement`, le droit de la route).
    if (onRebut) acts.push({ id: 'rebut', label: 'Mettre au rebut', icon: PackageX, separatorBefore: true, onClick: () => onRebut(p) })
    if (canDelete && onDelete) acts.push({ id: 'del', label: 'Supprimer', icon: Trash2, destructive: true, separatorBefore: !onRebut, onClick: () => onDelete(p) })
    return acts
  }

  // Ligne de sous-totaux : valeur de vente HT du catalogue affiché. La clé
  // correspond à la colonne `prix_vente`, où summaryFormat/summaryRender la rendent.
  const summary = useMemo(
    () => (voitPrixVente ? { prix_vente: (values, rows) => valeurVente(rows) } : undefined), [voitPrixVente])

  // Le moteur gère lui-même le vide ET le chargement (squelettes calqués sur la
  // vraie disposition). useDelayedLoading n'arme le squelette que si l'attente
  // se prolonge — on ne fait clignoter aucun écran sur une attente brève.
  return (
    <div className="flex flex-col gap-2">
      <LignePanneauParDefaut resume={panneauParDefaut} />
      {/* STKCAT26 — bascule groupement (moteur DataTable `groupBy`), à côté
          de l'export propre au moteur (celui de l'en-tête StockList a disparu,
          devenu redondant — même export xlsx serveur des deux côtés). */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {(aDuPompage || pompageACompleterSeul) && (
          <Button type="button" variant={pompageACompleterSeul ? 'secondary' : 'outline'} size="sm"
                  aria-pressed={pompageACompleterSeul}
                  data-testid="filtre-pompage-a-completer"
                  onClick={basculer(setPompageACompleterSeul)}
                  title="Articles pompage sans prix, pompes sans courbe, variateurs sans fiche">
            <AlertTriangle /> Pompage à compléter ({aCompleter.length})
          </Button>
        )}
        {(aDuCi || ciACompleterSeul) && (
          <Button type="button" variant={ciACompleterSeul ? 'secondary' : 'outline'} size="sm"
                  aria-pressed={ciACompleterSeul}
                  data-testid="filtre-ci-a-completer"
                  onClick={basculer(setCiACompleterSeul)}
                  title="Articles commerce et industrie sans prix ou exclus du dimensionnement (fiche incomplète…)">
            <AlertTriangle /> Commerce et industrie à compléter ({ciACompleter.length})
          </Button>
        )}
        <Button type="button" variant={grouped ? 'secondary' : 'outline'} size="sm"
                onClick={() => setGrouped(v => !v)}
                title="Regrouper les lignes par catégorie">
          <Layers /> {grouped ? 'Catégories groupées' : 'Grouper par catégorie'}
        </Button>
      </div>
      {aDuPompage && voitPrixVente && (
        <div role="status" data-testid="bandeau-kit-pompage"
             className="rounded-lg border border-border bg-muted/40 p-3 text-sm">
          <span className="font-medium">
            Kit pompage chiffrable : {kitPompage.chiffrable ? 'oui' : 'non'}
          </span>
          {!kitPompage.chiffrable && (
            <span className="text-muted-foreground"> — il manque : {kitPompage.manques.join(' ; ')}</span>
          )}
        </div>
      )}
      {aDuPompage && pompageACompleterSeul && (
        <ul data-testid="pompage-raisons" className="text-xs text-muted-foreground list-disc pl-5">
          {aCompleter.map(({ produit, raisons }) => (
            <li key={produit.id}>{produit.nom} — {raisons.join(', ')}</li>
          ))}
        </ul>
      )}
      {aDuCi && ciACompleterSeul && (
        <ul data-testid="ci-raisons" className="text-xs text-muted-foreground list-disc pl-5">
          {ciACompleter.map((p) => (
            <li key={p.id}>{p.nom} — {raisonCiACompleter(p)}</li>
          ))}
        </ul>
      )}
      <DataTable
        data={donneesAffichees}
        columns={columns}
        getRowId={(p) => p.id}
        loading={showSkeleton}
        searchable={false}
        rowActions={rowActions}
        virtualize={donneesAffichees.length > 100}
        pageSize={50}
        pageSizeOptions={[25, 50, 100, 200]}
        summary={summary}
        summaryLabel="Valeur vente du catalogue affiché"
        // STKCAT26 — groupement par catégorie (opt-in, cf. `grouped` ci-dessus)
        // et export délégué au serveur xlsx (fourni par StockList) ; sans
        // `onExport`, repli CSV client du moteur (inchangé).
        groupBy={grouped ? 'categorie' : undefined}
        onExport={onExport}
        emptyTitle={(produits?.length ?? 0) === 0 ? 'Aucun produit' : 'Aucun résultat'}
        emptyDescription="Aucun produit ne correspond au catalogue affiché."
        // VX40 — pictogramme solaire illustré réservé au vrai catalogue vide
        // (jamais au cas « filtres sans résultat », routine et non « rare »).
        emptyIllustrated={(produits?.length ?? 0) === 0}
        aria-label="Catalogue produits en stock"
        className="min-w-0"
      />
    </div>
  )
}

export default CatalogueTable
