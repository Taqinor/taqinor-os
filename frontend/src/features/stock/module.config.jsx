import { createElement, lazy } from 'react'
import {
  Package, Boxes, Truck, ArrowLeftRight, ClipboardList, PackageCheck, Receipt,
  Undo2, ScanLine, Layers, Lock, TrendingUp, PackagePlus, Banknote, Gauge,
  LayoutGrid, MoreHorizontal, Link2, Handshake, Sun, ShoppingCart, ClipboardCheck, BadgePercent, PackageOpen, ShieldAlert, Blocks, ShieldCheck,
} from 'lucide-react'
import { appGlyph } from '../../lib/apps/appGlyph'
// APX22 - accent unique de la famille inventaire (Stock/Magasin/Logistique).
import { INVENTAIRE_ACCENT_KEY } from './inventaireAccent'
import CoqueStock from './coque/CoqueStock'
import { enCoque } from './coque/enCoque'
import Reserve from './coque/Reserve'

/* ============================================================================
   ARC48 — Migration des routes legacy Stock vers le registre de modules.
   ----------------------------------------------------------------------------
   Pilote ARC48 (avec `sav`) : `index.jsx` gardait ~90 routes hard-codées pour
   les apps métier legacy (stock/crm/ventes/installations/sav/reporting/admin/
   parametres) après ODX7 (qui ne migre que la NAV de Sidebar.jsx). Ce fichier
   migre les ROUTES SEULES (section `nav` ajoutée depuis par ODX7, voir plus
   bas). Les titres de page (`routes.meta.js` → `BASE_PAGE_TITLES`
   /`SECTION_LABELS`) restent déjà déclarés là-bas pour ces chemins et ne sont
   PAS dupliqués ici.
   Toutes les routes Stock legacy utilisaient `authLoader` (aucun rôle/perm) —
   préservé à l'identique : aucune entrée `roles` ci-dessous, donc
   `buildModuleRoutes` applique `authLoader` (cf. router/moduleRoutes.jsx).

   ODX7 — la section `nav` ci-dessous est le littéral STOCK qui vivait dans
   `Sidebar.jsx` (`NAV_SECTIONS`), déplacé ici À L'IDENTIQUE (mêmes routes,
   libellés, i18n `k`, gardes de rôles, icônes taille 17/1.75 — même rendu que
   `mk()` dans Sidebar.jsx) : regroupement fonctionnel only, zéro changement
   visuel. Sidebar lit désormais cette section par clé (`navFor('stock')`),
   À LA MÊME PLACE dans l'ordre d'affichage qu'avant.
   ========================================================================== */

const navIcon = (Comp) => createElement(Comp, { size: 17, strokeWidth: 1.75, 'aria-hidden': 'true' })

// Stock L5 (26/12/2026) — chaque écran du module est servi dans la coque de la maquette : cinq vues et
// « Plus » (features/stock/vues.js).
const coque = enCoque((ecran) => <CoqueStock config={config}><Reserve config={config}>{ecran}</Reserve></CoqueStock>)

// Pages chargées à la demande (code-splitting préservé — <Suspense> côté routeur).
const StockList = lazy(() => import('../../pages/stock/StockList').then(coque))
const MouvementsPage = lazy(() => import('../../pages/stock/MouvementsPage').then(coque))
const CategoriesStock = lazy(() => import('../../pages/stock/CategoriesStock').then(coque))
const FournisseursStock = lazy(() => import('../../pages/stock/FournisseursStock').then(coque))
// XPUR25/WIR27 — fiche fournisseur 360 (BCF/factures/retours/conformité/
// accords de prix), jusqu'ici construite mais routée nulle part. Atteinte
// depuis un lien de `FournisseursStock.jsx` (pas d'entrée de menu dédiée).
const FournisseurFiche360 = lazy(() => import('../../pages/stock/FournisseurFiche360').then(coque))
// ENF15 (D-ENF15-STOCK-22) — pièces qui expirent, conformité (+ export Excel), délai réel vs annoncé.
const ConformiteFournisseurs = lazy(() => import('../../pages/stock/ConformiteFournisseurs').then(coque))
const BonsCommandeFournisseur = lazy(() => import('../../pages/stock/BonsCommandeFournisseur').then(coque))
const ModelesBcf = lazy(() => import('../../pages/stock/ModelesBcf').then(coque))
const ReceptionsFournisseur = lazy(() => import('../../pages/stock/ReceptionsFournisseur').then(coque))
const FacturesFournisseur = lazy(() => import('../../pages/stock/FacturesFournisseur').then(coque))
const RetoursFournisseur = lazy(() => import('../../pages/stock/RetoursFournisseur').then(coque))
// PACT51 — registre consolidé des paiements fournisseur + relevé RAS-TVA
// (XPUR2/XPUR6). La ressource autonome `/stock/paiements-fournisseur/` existait
// sans aucun appelant : l'export Simpl-TVA, la vue trésorerie tous fournisseurs
// confondus et le flag d'escompte n'étaient atteignables nulle part.
const PaiementsFournisseurLedgerPage = lazy(() => import('../../pages/stock/PaiementsFournisseurLedgerPage').then(coque))
const OcrStockImport = lazy(() => import('../../pages/stock/OcrStockImport').then(coque))
// WIR109 — inventaire/stock avancé (XSTK6/13/14/15), jusqu'ici backend-only.
const LotsEntrepot = lazy(() => import('../../pages/stock/LotsEntrepot').then(coque))
const InventairesAnnuels = lazy(() => import('../../pages/stock/InventairesAnnuels').then(coque))
const RevalorisationsStock = lazy(() => import('../../pages/stock/RevalorisationsStock').then(coque))
const ConditionnementsProduit = lazy(() => import('../../pages/stock/ConditionnementsProduit').then(coque))
// NTWMS29 — cockpit entrepôt (remplissage par zone, vagues en retard,
// comptages dus, expéditions du jour, lots proches de péremption).
const CockpitEntrepot = lazy(() => import('../../pages/stock/CockpitEntrepot').then(coque))
// ASTK215 — casiers : seuils, tâches de réappro, étiquettes, reslotting.
const CasiersPage = lazy(() => import('../../pages/stock/wms/CasiersPage').then(coque))
// ASTK216 — poste scanner (résoudre un code, mouvement scanné, retour fournisseur).
const PosteScannerPage = lazy(() => import('../../pages/stock/wms/PosteScannerPage').then(coque))
// ASTK217 — picking : vagues, prélèvement, comptages tournants, productivité.
const PickingPage = lazy(() => import('../../pages/stock/wms/PickingPage').then(coque))
// ASTK218 — quais, planning, rendez-vous transporteur, ASN.
const QuaisPage = lazy(() => import('../../pages/stock/wms/QuaisPage').then(coque))
// ASTK220 — expéditions : unités logistiques, plans de chargement, retours, rebuts.
const ExpeditionsPage = lazy(() => import('../../pages/stock/wms/ExpeditionsPage').then(coque))
// ASTK224 — qualité et rappels : rappels de lots, blocages, échantillonnage, hazmat.
const QualitePage = lazy(() => import('../../pages/stock/wms/QualitePage').then(coque))
// ASTK223 — liens 3PL (portails-tiers) : générer, lister, révoquer.
const PortailsTiersPage = lazy(() => import('../../pages/stock/negoce/PortailsTiersPage').then(coque))
// ASTK221 — consignation : dépôts chez les clients, déclarations, réglages négoce.
const ConsignationsPage = lazy(() => import('../../pages/stock/negoce/ConsignationsPage').then(coque))
// ASTK222 — remises arrière fournisseur (RFA) : accords, calcul, avoir.
const RfaPage = lazy(() => import('../../pages/stock/negoce/RfaPage').then(coque))
// ASTK229 — nomenclatures de stock (kits vendables) : créer, éditer, dupliquer.
const KitsStock = lazy(() => import('../../pages/stock/KitsStock').then(coque))
// Stock L5 — « Plus » : tout ce qui sert de temps en temps, rangé, rien de supprimé.
const PlusStock = lazy(() => import('./plus/PlusStock').then(coque))

// Stock L5 — les écrans de la maquette. `adresses/` : une adresse à deux dessins, bureau et téléphone.
const EcranAujourdhui = lazy(() => import('./adresses/Aujourdhui').then(coque))
const EcranProduits = lazy(() => import('./adresses/Produits').then(coque))
const EcranFiche = lazy(() => import('./adresses/Fiche').then(coque))
const EcranReception = lazy(() => import('./adresses/Reception').then(coque))
const EcranMouvements = lazy(() => import('./adresses/Mouvements').then(coque))
const EcranInventaire = lazy(() => import('./adresses/Inventaire').then(coque))
const EcranNumero = lazy(() => import('./adresses/Numero').then(coque))
const EcranChercher = lazy(() => import('./ecrans/Chercher').then(coque))
const EcranAchats = lazy(() => import('./ecrans/Achats').then(coque))
const EcranCharger = lazy(() => import('./ecrans/ChargerTelephone').then(coque))
const EcranRendre = lazy(() => import('./ecrans/RendreTelephone').then(coque))
const EcranDemarrage = lazy(() => import('./ecrans/Demarrage').then(coque))

const config = {
  key: 'stock',
  order: 20,
  // ODY17 — métadonnées d'app pour le futur registre unifié (ODY1
  // `useInstalledApps()` / ODY9 `AppIcon.jsx`, aucun des deux livré ici) :
  // MIROIR EXACT du manifest backend (`apps/stock/apps.py::module_manifest`
  // — icône 'package', description identique) pour que ce futur registre
  // n'ait rien à réconcilier entre backend et frontend.
  icon: Package,
  description: 'Gestion des stocks, mouvements et fournisseurs.',
  nav: {
    label: 'STOCK', labelKey: 'nav.section.stock',
    // ODY34 — glyphe d’APP (contrat APX1 `nav.icon`, prioritaire sur
    // `items[0].icon`) : le portail montre le métier du module, jamais
    // l’icône de son premier écran. Unique sur tout le portail — garanti
    // par `lib/apps/appGlyph.test.jsx`.
    icon: appGlyph(Boxes),
    // APX22 - accent de la FAMILLE INVENTAIRE : Stock, Magasin et
    // Logistique portent desormais la MEME cle (celle-ci, inchangee cote
    // Stock). Source unique : `features/stock/inventaireAccent.js`.
    accent: INVENTAIRE_ACCENT_KEY,
    items: [
      { to: '/stock/aujourdhui',     label: "Aujourd'hui",      icon: navIcon(Sun), roles: ['normal','responsable','admin'] },
      { to: '/stock',                label: 'Produits',         k: 'nav.produits',   icon: navIcon(Package),     roles: ['normal','responsable','admin'] },
      { to: '/stock/categories',     label: 'Catégories & marques', k: 'nav.categories', icon: navIcon(Boxes), roles: ['responsable','admin'] },
      { to: '/stock/fournisseurs',   label: 'Fournisseurs',     k: 'nav.fournisseurs', icon: navIcon(Truck), roles: ['responsable','admin'] },
      { to: '/stock/mouvements',     label: 'Mouvements',       k: 'nav.mouvements', icon: navIcon(ArrowLeftRight),   roles: ['normal','responsable','admin'] },
      // ENF15 — pas de clé `k` (catalogue i18n fermé, `tr()` retombe sur le FR).
      { to: '/stock/fournisseurs/conformite', label: 'Conformité fournisseurs', icon: navIcon(ShieldCheck), roles: ['responsable','admin'] },
      { to: '/stock/achats',         label: 'Achats',           icon: navIcon(ShoppingCart), roles: ['responsable','admin'] },
      // Compter : le magasin (droit `stock_magasin`) ; compte sans rôle fin : responsable et administrateur.
      { to: '/stock/inventaire',     label: 'Inventaire',       icon: navIcon(ClipboardCheck), roles: ['responsable','admin'], perm: 'stock_magasin', permRepliPalier: true },
      { to: '/stock/recevoir',       label: 'Recevoir une livraison', icon: navIcon(PackageCheck), roles: ['responsable','admin'], perm: 'achats_receptionner', permRepliPalier: true },
      // ── ACHATS — sous-groupe prêt à déplacer (ODX20 pas livré : `apps/achats`
      // existe déjà côté backend — manifest `key:'achats'`, `depends:['stock']`
      // — mais sa vue/frontend n'a pas atterri ; en attendant, ces 5 écrans
      // restent ici). `group: 'achats'` marque EXACTEMENT le lot que ODX20
      // devra extraire vers `features/achats/module.config.jsx` (nav ET
      // routes ci-dessous portent le même tag — grep `group: 'achats'`) : la
      // « Fournisseurs » (répertoire fournisseur lui-même, PrixFournisseur
      // exclu) et l'Import OCR restent des écrans Stock, hors de ce lot.
      { to: '/stock/bons-commande-fournisseur', label: 'Commandes fournisseur', k: 'nav.commandes_fournisseur', icon: navIcon(ClipboardList), roles: ['responsable','admin'], group: 'achats' },
      { to: '/stock/modeles-bcf',    label: 'Modèles de commande', k: 'nav.modeles_bcf', icon: navIcon(ClipboardList),    roles: ['responsable','admin'], group: 'achats' },
      { to: '/stock/receptions-fournisseur', label: 'Réceptions fournisseur', k: 'nav.receptions_fournisseur', icon: navIcon(PackageCheck), roles: ['responsable','admin'], group: 'achats' },
      { to: '/stock/factures-fournisseur', label: 'Factures fournisseur', k: 'nav.factures_fournisseur', icon: navIcon(Receipt), roles: ['responsable','admin'], group: 'achats' },
      { to: '/stock/retours-fournisseur', label: 'Retours fournisseur', k: 'nav.retours_fournisseur', icon: navIcon(Undo2), roles: ['responsable','admin'], group: 'achats' },
      // PACT51 — registre consolidé des paiements + relevé RAS-TVA (Simpl-TVA).
      // Pas de clé `k` : le catalogue i18n du chrome est un ensemble fermé
      // (fr/en/ar strictement identiques) — `tr()` retombe sur le libellé FR.
      { to: '/stock/paiements-fournisseur', label: 'Paiements fournisseur', icon: navIcon(Banknote), roles: ['responsable','admin'], group: 'achats' },
      // ── fin du sous-groupe ACHATS ──
      { to: '/stock/ocr-import',     label: 'Import OCR',       k: 'nav.import_ocr', icon: navIcon(ScanLine),   roles: ['responsable','admin'] },
      // WIR109 — lots FEFO, inventaire annuel, revalorisations, conditionnements.
      { to: '/stock/lots-entrepot',  label: 'Lots (FEFO)',      k: 'nav.lots_entrepot', icon: navIcon(Layers), roles: ['responsable','admin'] },
      { to: '/stock/inventaires-annuels', label: 'Inventaires annuels', k: 'nav.inventaires_annuels', icon: navIcon(Lock), roles: ['admin'] },
      { to: '/stock/revalorisations', label: 'Revalorisations', k: 'nav.revalorisations', icon: navIcon(TrendingUp), roles: ['admin'] },
      { to: '/stock/conditionnements', label: 'Conditionnements', k: 'nav.conditionnements', icon: navIcon(PackagePlus), roles: ['responsable','admin'] },
      // ASTK229 — pas de clé `k` (catalogue i18n fermé, `tr()` retombe sur le FR).
      { to: '/stock/kits', label: 'Nomenclatures (kits)', icon: navIcon(Blocks), roles: ['responsable','admin'] },
      // NTWMS29 — cockpit entrepôt. Pas de clé `k` : le catalogue i18n du
      // chrome est un ensemble fermé (fr/en/ar identiques) — `tr()` retombe
      // sur le libellé FR.
      // `Gauge` (cadran de cockpit) et non `Warehouse` : ce dernier est le
      // glyphe d'APP du module Magasin — le réutiliser ici brouillerait la
      // lecture du portail (contrat APX1/ODY34).
      { to: '/stock/entrepot', label: 'Tableau de bord entrepôt', icon: navIcon(Gauge), roles: ['responsable','admin'] },
      { to: '/stock/entrepot/casiers', label: 'Casiers', icon: navIcon(LayoutGrid), roles: ['responsable','admin'] },
      { to: '/stock/entrepot/scanner', label: 'Poste scanner', icon: navIcon(ScanLine), roles: ['responsable','admin'] },
      { to: '/stock/entrepot/picking', label: 'Picking', icon: navIcon(ClipboardList), roles: ['responsable','admin'] },
      { to: '/stock/entrepot/quais', label: 'Quais et rendez-vous', icon: navIcon(Truck), roles: ['responsable','admin'] },
      { to: '/stock/entrepot/expeditions', label: 'Expéditions', icon: navIcon(PackageOpen), roles: ['responsable','admin'] },
      { to: '/stock/entrepot/qualite', label: 'Qualité et rappels', icon: navIcon(ShieldAlert), roles: ['responsable','admin'] },
      { to: '/stock/negoce/consignations', label: 'Consignation', icon: navIcon(Handshake), roles: ['responsable','admin'] },
      { to: '/stock/negoce/rfa', label: 'Remises arrière (RFA)', icon: navIcon(BadgePercent), roles: ['responsable','admin'] },
      { to: '/stock/negoce/portails-tiers', label: 'Dépôts tiers (3PL)', icon: navIcon(Link2), roles: ['admin'] },
      { to: '/stock/plus', label: 'Plus', icon: navIcon(MoreHorizontal), roles: ['normal','responsable','admin'] },
    ],
  },
  routes: [
    // Stock L5 — `plein: 'bureau'` : la coque du module remplace le cadre de l'ERP au bureau ; au téléphone,
    // l'écran d'avant garde le cadre mobile. `plein: true` : écran de la maquette, sans cadre partout.
    { path: '/stock', component: EcranProduits, plein: 'bureau' },
    { path: '/stock/aujourdhui', component: EcranAujourdhui, plein: true },
    { path: '/stock/produits/:id', component: EcranFiche, plein: true },
    { path: '/stock/chercher', component: EcranChercher, plein: true },
    { path: '/stock/achats', component: EcranAchats, plein: 'bureau' },
    { path: '/stock/recevoir', component: EcranReception, plein: true },
    { path: '/stock/charger', component: EcranCharger, plein: true },
    { path: '/stock/rendre', component: EcranRendre, plein: true },
    { path: '/stock/inventaire', component: EcranInventaire, plein: true },
    { path: '/stock/numero', component: EcranNumero, plein: true },
    { path: '/stock/demarrage', component: EcranDemarrage, plein: 'bureau' },
    // Même écran, adresse stable des outils rangés sous « Plus » (`?ouvrir=import`, `archives`, `valeur`…).
    { path: '/stock/catalogue', component: StockList, plein: 'bureau' },
    { path: '/stock/plus', component: PlusStock, plein: true },
    { path: '/stock/mouvements', component: EcranMouvements, plein: 'bureau' },
    // Le journal d'avant (transferts, groupé par article ou par mois), ouvert depuis Mouvements.
    { path: '/stock/mouvements/detail', component: MouvementsPage, plein: 'bureau' },
    { path: '/stock/categories', component: CategoriesStock, plein: 'bureau' },
    { path: '/stock/fournisseurs', component: FournisseursStock, plein: 'bureau' },
    { path: '/stock/fournisseurs/conformite', component: ConformiteFournisseurs, plein: 'bureau' },
    { path: '/stock/fournisseurs/:id/360', component: FournisseurFiche360, plein: 'bureau' },
    // ── ACHATS — même sous-groupe que la nav ci-dessus (miroir `group`). ──
    { path: '/stock/bons-commande-fournisseur', component: BonsCommandeFournisseur, plein: 'bureau', group: 'achats' },
    { path: '/stock/modeles-bcf', component: ModelesBcf, plein: 'bureau', group: 'achats' },
    { path: '/stock/receptions-fournisseur', component: ReceptionsFournisseur, plein: 'bureau', group: 'achats' },
    { path: '/stock/factures-fournisseur', component: FacturesFournisseur, plein: 'bureau', group: 'achats' },
    { path: '/stock/retours-fournisseur', component: RetoursFournisseur, plein: 'bureau', group: 'achats' },
    { path: '/stock/paiements-fournisseur', component: PaiementsFournisseurLedgerPage, plein: 'bureau', group: 'achats' },
    // ── fin du sous-groupe ACHATS ──
    { path: '/stock/ocr-import', component: OcrStockImport, plein: 'bureau' },
    // WIR109 — lots FEFO, inventaire annuel, revalorisations, conditionnements.
    { path: '/stock/lots-entrepot', component: LotsEntrepot, plein: 'bureau' },
    { path: '/stock/inventaires-annuels', component: InventairesAnnuels, plein: 'bureau' },
    { path: '/stock/revalorisations', component: RevalorisationsStock, plein: 'bureau' },
    { path: '/stock/conditionnements', component: ConditionnementsProduit, plein: 'bureau' },
    { path: '/stock/kits', component: KitsStock, plein: 'bureau' },
    // NTWMS29 — route ET entrée de nav déclarées ENSEMBLE (motif PACT150 :
    // un écran livré sans l'une des deux est un écran mort).
    { path: '/stock/entrepot', component: CockpitEntrepot, plein: 'bureau' },
    { path: '/stock/entrepot/casiers', component: CasiersPage, plein: 'bureau' },
    { path: '/stock/entrepot/scanner', component: PosteScannerPage, plein: 'bureau' },
    { path: '/stock/entrepot/picking', component: PickingPage, plein: 'bureau' },
    { path: '/stock/entrepot/quais', component: QuaisPage, plein: 'bureau' },
    { path: '/stock/entrepot/expeditions', component: ExpeditionsPage, plein: 'bureau' },
    { path: '/stock/entrepot/qualite', component: QualitePage, plein: 'bureau' },
    { path: '/stock/negoce/consignations', component: ConsignationsPage, plein: 'bureau' },
    { path: '/stock/negoce/rfa', component: RfaPage, plein: 'bureau' },
    { path: '/stock/negoce/portails-tiers', component: PortailsTiersPage, plein: 'bureau' },
  ],
}

export default config
