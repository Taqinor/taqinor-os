# I2 — Inventaire des écrans Stock

Lecture seule, HEAD `c53c5a64f`, 2026-12-26. Chemins relatifs à `frontend/src/`, sauf mention ; `ps/` = `pages/stock/`.

**Portée des preuves.** Rien n'a été affiché ni testé (`frontend/node_modules` absent). Les nombres sont un comptage **statique** du JSX (AST TypeScript) : un bouton conditionnel est compté même s'il est rarement visible, un bouton répété dans une liste est compté une fois. Ils donnent un ordre de grandeur, pas une capture d'écran.

**Magasin et Logistique.** Il n'y a aujourd'hui aucun écran Magasin ni Logistique : aucun dossier `features/magasin` ou `features/logistique` ; `INVENTAIRE_ACCENT_KEY` (`features/stock/inventaireAccent.js::INVENTAIRE_ACCENT_KEY`) n'est importé que par `features/stock/module.config.jsx` (l. 9, 106), alors que le commentaire du fichier parle encore de « trois apps ». Restent des appels API sans écran (`api/installationsApi.js`, blocs XSTK1 / XSTK2 ; recherche de `getPickLists`, `getLivraisons`, `getBinLocations`, `getPutaways`, `getColis`, `getTransporteurs` hors ce fichier : 0 résultat).

## 1. Tous les écrans

Rôles = entrée de menu (`features/stock/module.config.jsx` l. 108-155) : **N** normal, **R** responsable, **A** admin. 27 entrées de menu. Les routes elles-mêmes ne portent pas de rôle (même fichier, l. 162 et suivantes).

Boutons et champs : `page / ligne répétée / dialogue`. Col. = colonnes déclarées, tous tableaux confondus. Ongl. = onglets.

| Route | Sert à | Rôles | Boutons | Champs | Col. | Ongl. |
|---|---|---|---|---|---|---|
| `/stock` (`ps/StockList.jsx`) | Voir le catalogue et les quantités, agir sur le stock | N R A | 22/1/9 + 8 entrées du menu mobile | 4/0/11 | 7 (archivés) | 0 |
| — `ps/CatalogueTable.jsx` (dans `/stock`) | Liste des produits | idem | 3/0/0 + actions de ligne | 1 | 9 | 0 |
| — `ps/BulkProductBar.jsx` | Actions sur la sélection | idem | 9 | 6 | 0 | 0 |
| — `ps/PretDevisCi.jsx` | Fiches à compléter avant de chiffrer | idem | 3/1/0 | 0 | 0 | 3 (C&I, Agricole, Résidentiel) |
| — `ps/PilotageStock.jsx` | Ruptures, rotation, commandes proposées | idem | 5 | 0 | 19 | 0 |
| — `ps/ProduitDetail.jsx` (dialogue) | Fiche d'un produit | idem | 2/0/5 | 0/0/4 | 11 | 6 |
| — `ps/ProduitForm.jsx` (dialogue) | Créer / modifier un produit | idem | 21 en tout | 103 en tout, variantes selon le type (jamais tous à la fois) | 9 | 0 |
| `/stock/categories` | Catégories et marques | R A | 3/4/0 | 4/4/0 | 5 | 0 |
| `/stock/fournisseurs` | Liste des fournisseurs | R A | 12/0/6 | 0/0/13 | 14 (deux variantes) | 0 |
| `/stock/fournisseurs/:id/360` | Tout sur un fournisseur | pas d'entrée de menu | 13/8/0 | 2/0/25 | non compté | 13, filtrés selon les droits (`ps/FournisseurFiche360.jsx` l. 1505-1524) |
| `/stock/fournisseurs/conformite` | Pièces qui expirent, délais | R A | 2/0/0 | 5 | 11 | 0 |
| `/stock/mouvements` | Journal des entrées, sorties, ajustements, transferts | N R A | 5/0/2 | 1/0/5 | 21 (liste 9, transferts 6, groupé 6) | 5 (`ps/MouvementsPage.jsx::TABS`) |
| `/stock/bons-commande-fournisseur` | Commander aux fournisseurs | R A | 8/1/27 | 1/0/26 | 6 liste + 18 dialogue | 0 |
| `/stock/modeles-bcf` | Modèles de commande | R A | 6/0/5 | 0/0/5 | 4 + 3 | 0 |
| `/stock/receptions-fournisseur` | Réceptionner une commande | R A | 2/0/12 | 0/0/7 | 6 + 5 | 0 |
| `/stock/factures-fournisseur` | Factures, échéances, acomptes, TVA | R A | 7/0/9 (+1 `ReleveDeductionsTva`) | 0/0/13 (+2) | 13 + 6 (+4) | 0 |
| `/stock/retours-fournisseur` | Retours et avoirs | R A | 0/0/2 | 0 | 6 | 0 |
| `/stock/paiements-fournisseur` | Régler, relevé RAS-TVA | R A | 2 | 6 | 6 | 0 |
| `/stock/ocr-import` | Lire un document fournisseur et créer les lignes | R A | 9/1/0 | 15 | 0 | 0 |
| `/stock/lots-entrepot` | Lots, péremption, traçabilité | R A | 2 (+3 `TracabiliteLotSerie`) | 3/0/3 (+1) | 8 | 0 (bascule lot / série) |
| `/stock/inventaires-annuels` | Figer la valeur légale d'un exercice | A | 1/1/0 (+1 `ValorisationADate`) | 0/0/1 (+1) | 5 | 0 |
| `/stock/revalorisations` | Corriger un coût moyen | A | 1/2/0 | 0/0/3 | 0 | 0 |
| `/stock/conditionnements` | Unités d'achat (carton, touret…) | R A | 2 | 0/0/4 | 5 | 0 |
| `/stock/kits` | Nomenclatures de kits | R A | 6/6/0 | 4/3/0 | 4 | 0 |
| `/stock/entrepot` (`ps/CockpitEntrepot.jsx`) | Remplissage, retards, péremptions | R A | 2 | 2 | 5 | 0 |
| `/stock/entrepot/casiers` | Casiers, seuils, étiquettes | R A | 4/6/0 | 5 | 24 (plusieurs tableaux) | 0 |
| `/stock/entrepot/scanner` | Déplacer ou retourner au scanner | R A | 5/2/0 | 4 | 0 | 0 |
| `/stock/entrepot/picking` | Préparation groupée, comptages tournants, pertes | R A | 7/1/0 | 8 | 1 | 3 (`ps/wms/PickingPage.jsx::Onglets`) |
| `/stock/entrepot/quais` | Rendez-vous transporteurs, bordereaux | R A | 3/2/0 | 12 | 0 | 0 |
| `/stock/entrepot/expeditions` | Colis, chargements, expéditions, retours, rebuts | R A | 9/9/0 | 19/1/0 (20 libellés) | 0 | 0 |
| `/stock/entrepot/qualite` | Rappels de lots, quarantaine | R A | 4/3/0 | 8 | 0 | 0 |
| `/stock/negoce/consignations` | Stock déposé chez un client | R A | 5/1/0 | 7 | 0 | 2 (Dépôts, Réglages) |
| `/stock/negoce/rfa` | Remises de fin d'année | R A | 1/3/0 | 6 | 0 | 0 |
| `/stock/negoce/portails-tiers` | Liens de consultation pour un dépôt tiers | A | 1/3/0 | 1 | 0 | 0 |
| `/quai/checkin` (public) | Le transporteur annonce son arrivée | sans compte | 1 | 2 | 0 | 0 |
| `/depot-tiers/:token` (public) | Voir son solde de stock | lien | 0 | 0 | 4 | 0 |
| `/fournisseur/lien/:token` (public) | Portail fournisseur | lien | 2 | 4/1/0 | 0 | 0 |

Routes publiques : `router/index.jsx` l. 500-504.

**Écrans de stock rangés hors du module** : `/parametres`, onglet Données (route R A, `features/parametres/module.config.jsx` l. 245), `pages/parametres/DonneesSection.jsx` :
- `::InventaireSessions` : sessions de comptage physique (5 colonnes ; seuls « Valider » et « Annuler ») ; aucun écran n'en crée ni n'y saisit (`stockApi.createInventaireSession` n'a aucun appelant) ;
- `::KitExplosion` (besoin et disponibilité d'un kit), `::RemplacementComposant`, `::FichesTechniques`.

Écran voisin hors périmètre : `/chantiers/materiel` (`features/installations/ecrans/MaterielChantiers.jsx`), liste à charger par équipe.

## 2. Recouvrements et répétitions

| Besoin | Endroits |
|---|---|
| Recevoir une commande | dialogue du bon de commande « Recevoir les quantités » (`ps/BonsCommandeFournisseur.jsx` l. 1227-1229) **et** `/stock/receptions-fournisseur` |
| Faire entrer ou corriger du stock | Mouvements « Saisir mouvement » ; import OCR ; modification de la cellule Stock (`ps/CatalogueTable.jsx`, colonne `quantite_stock`) ; dialogue « Inventaire physique » ; poste scanner « Valider le mouvement » |
| Compter | dialogue Inventaire (`ps/StockList.jsx::InventaireModal`) ; sessions dans Paramètres ; « Comptages tournants » dans Picking ; « Inventaires annuels » (valeur figée, pas un comptage) |
| Réapprovisionner | action de ligne du catalogue ; Pilotage « Générer un BCF » ; Casiers « Générer les tâches » ; Transfert « réapprovisionnement par emplacement » ; `ps/ProfilsSaisonniersSection.jsx` |
| Valeur du stock | modale Valorisation de `/stock` ; `ps/ValorisationADate.jsx` ; Inventaires annuels ; Revalorisations |
| Pertes | modale « Pertes de la période » ; Picking « Productivité et pertes » ; Expéditions (rebuts) ; action « Mettre au rebut » |
| Retour fournisseur | page Retours ; dialogue du bon de commande (l. 1233) ; poste scanner |
| Scanner | bouton « Scanner » de `/stock` ; « Poste scanner » |
| Traçabilité / rappel | Lots (FEFO) ; Qualité et rappels |
| Tableaux de bord | bandeau `ModuleHero` de `/stock` ; panneau Pilotage ; « Tableau de bord entrepôt » |
| Transferts | historique dans Mouvements (onglet Transferts) et « Derniers transferts » dans le dialogue Transférer |
| Accès externes | « Dépôts tiers (3PL) » ; portail fournisseur et liens à jeton de la fiche 360 |

`/stock` a aussi **deux en-têtes superposés** : `ModuleHero` « Stock » (l. 1237) puis `PageHeader` « Produits en stock » (l. 1246).

## 3. Gestes comptés

Départ : application ouverte, menu visible (sur téléphone, +1 pour l'ouvrir). Un clic = 1 ; choisir dans une liste = 2 ; toucher un champ = 1, la frappe n'est pas comptée.

**a) Savoir si un article est disponible — 2 touches + frappe.** Menu Produits (1) → champ « Chercher partout… » (1, `ps/StockList.jsx` l. 1510) → lire la colonne Stock. La cellule montre « N rés. · M dispo » s'il y a une réservation (`ps/CatalogueTable.jsx::detailStock`).
Depuis un devis, ce n'est **pas visible** : `components/ProduitPicker.jsx` ne contient aucun `quantite_stock` ni « dispo » de stock. La commerciale doit quitter son devis. Le menu Produits est ouvert au rôle normal.

**b) Entrer du matériel reçu sans commande — 6 touches + quantité, par article.** Menu Mouvements (1) → « Saisir mouvement » (1) → Produit (2, `Select` sans recherche) → Type « Entrée » déjà choisi → champ Quantité (1) → « Enregistrer le mouvement » (1). (`ps/MouvementsPage.jsx`, dialogue `MouvementForm`.) Ce menu est le seul chemin manuel ; 5 articles = 5 dialogues.

**c) Sortir du matériel pour un chantier — le technicien ne peut pas finir.** Depuis la fiche d'intervention : onglet « Consommation » (1, `features/installations/InterventionFieldExecution.jsx::PANNEAUX_DETAIL`) → champ « Utilisé » par ligne (1 chacun) → lignes en plus via « Ligne hors devis (câble, vis, MC4…) ». Puis le texte « La validation, qui sort le matériel du stock, se fait au bureau. » (`InterventionCapturePanels.jsx::ConsommationPanel`, l. 714). Au bureau : « Valider la consommation » (1) + confirmation (1).
Autre voie : Mouvements → Saisir → Produit (2) → Type Sortie (2) → Quantité (1) → Enregistrer (1) = 8 touches avec le menu ; le formulaire n'a **pas de champ chantier**.

**d) Commander ce qui manque — 3 à 4 touches par produit, sans envoi réel.** Menu Produits (1) → « Stock bas (N) » (1, facultatif) → action de ligne « Réapprovisionner (commander ~N) » (1, `ps/CatalogueTable.jsx` l. 558, présente seulement sous le seuil) → bon pré-rempli, prix vide (`ps/BonsCommandeFournisseur.jsx` l. 1424-1434) → « Envoyer au fournisseur » (1), qui n'envoie rien : « Marque le BCF « envoyé » (sans email/WhatsApp) » (l. 1222). WhatsApp et email n'apparaissent qu'après un premier enregistrement (l. 1196, `!isNew`). Un produit à la fois par cette voie ; la voie groupée est Pilotage → « Générer un BCF (brouillon) ».

**e) Recevoir une commande — 6 touches.** Menu Réceptions (1) → « Nouvelle réception » (1) → « — Choisir un bon de commande — » (2) → « Tout recevoir » (1) → « Confirmer la réception » (1, crée et confirme : `ps/ReceptionsFournisseur.jsx::submit`). Le bouton est inactif sans bon envoyé (l. 581).

**f) Inventorier un rayon — 4 touches + 1 champ par produit, admin seulement.** Menu Produits (1) → choisir la catégorie à gauche (1) → « Inventaire » (1 ; téléphone : « Actions » puis Inventaire) → un champ « Compté » par produit (1 chacun) → « Valider l'inventaire » (1). La modale reçoit la liste filtrée ; elle n'offre **aucun filtre par rayon, casier ou emplacement** (`ps/StockList.jsx::InventaireModal`, l. 149-240). Picking → Comptages liste des plans « Classe A — tous les N jours » sans saisie (`ps/wms/PickingPage.jsx` l. 313-332).

**g) Ajouter un produit — 5 touches + nom et prix.** Menu Produits (1) → « Nouveau produit » (1) → Nom (1) → Prix de vente HT (1) → « Créer le produit » (1). Seuls ces deux champs bloquent, plus le SKU s'il est en double (`ps/ProduitForm.jsx::validate`, l. 871-879) ; le formulaire en montre beaucoup plus.

**h) Retrouver un n° de série — 4 touches + frappe.** Menu « Lots (FEFO) » (1) → « N° de série » (1 ; « lot » est le choix par défaut, `ps/TracabiliteLotSerie.jsx` l. 46) → champ Numéro (1) → « Tracer » (1). Menu réservé R A : un technicien ne l'a pas. Le nom du menu n'évoque pas les numéros de série.

**i) Transférer du dépôt à la camionnette — 10 touches, un produit à la fois.** Menu Produits (1) → « Transférer » (1) → Produit (2) → De (2) → Vers (2) → Quantité (1) → « Transférer » (1). Aucune valeur par défaut pour De / Vers (`ps/StockList.jsx::TransfertModal`, l. 425-429). La camionnette n'existe que comme « emplacement » saisi à la main (« ex. Camionnette 2 », l. 660).

## 4. Jargon visible

| Texte exact | Ancre |
|---|---|
| « Lots (FEFO) » ; « Lots en entrepôt (FEFO) » ; « Suggestion FEFO » | `module.config.jsx` l. 134 ; `ps/LotsEntrepot.jsx` l. 221, 117 |
| « Picking » ; « Vagues de prélèvement, comptages tournants, productivité et pertes. » ; « Lancer la vague » | `module.config.jsx` l. 149 ; `ps/wms/PickingPage.jsx` l. 251-252, 91 |
| « Classe {A/B/C} » | `ps/wms/PickingPage.jsx` l. 327 |
| « Remises arrière (RFA) » | `ps/negoce/RfaPage.jsx` l. 100 |
| « Dépôts tiers (3PL) » | `ps/negoce/PortailsTiersPage.jsx` l. 54 |
| « Horizon ATP (jours) » ; « réglages négoce » | `ps/negoce/ConsignationsPage.jsx` l. 148, 216 |
| « bordereaux ASN » ; « ASN (bordereau d'expédition) » ; « Exporter l'ASN » ; « Fichier ASN » ; « SSCC » | `ps/wms/QuaisPage.jsx` l. 155, 282, 291, 293, 301 |
| « suggestions de reslotting » | `ps/wms/CasiersPage.jsx` l. 168, 334 |
| « CMR » | `ps/wms/ExpeditionsPage.jsx` l. 418 |
| « Classe de danger » (le mot « hazmat » n'est que dans le code) | `ps/wms/QualitePage.jsx` l. 259, 270 ; `ps/ProduitForm.jsx` l. 2205 |
| « TCO (interne) » ; « Code SH » | `ps/ProduitForm.jsx` l. 349, 2169 |
| « Incoterm » | `ps/BonsCommandeFournisseur.jsx` l. 906 |
| « RAS-TVA » | `ps/PaiementsFournisseurLedgerPage.jsx` l. 219, 225, 248 |
| « Snapshot légal figé de la valorisation du stock (CGNC). Interne, jamais client-facing. » | `ps/InventairesAnnuels.jsx` l. 118 |
| « donnée interne, jamais client-facing » ; « Onboarding » ; « Liens à jeton » | `ps/FournisseurFiche360.jsx` en-tête, l. 1520, 1177 |
| « Cartes kanban » (« deux-bacs » en infobulle) | `ps/BulkProductBar.jsx` l. 97-100 |
| « BCF » (colonnes, boutons) | `ps/ReceptionsFournisseur.jsx`, `ps/FacturesFournisseur.jsx`, `ps/PilotageStock.jsx` |
| « SKU », « Sans SKU » ; « PRODUIT:123 ou SYSTEME:45 » | `ps/StockList.jsx` l. 1588, 1381 |
| « Nomenclatures (kits) » ; « Import OCR » ; « Revalorisations » | `module.config.jsx` l. 139, 132, 136 |

## 5. Sur téléphone (lu dans le code, non vu)

**Ce qui est prévu**
- Cibles ≥ 44 px et champs 16 px pour tout écran tactile, règle globale (`styles/deploy/01-base.css`, `@media (pointer: coarse)`, l. 273-283 ; importée par `index.css` l. 11). Seule la hauteur est garantie par cette règle.
- Sous 768 px, les listes `DataTable` deviennent des cartes avec balayage (`ui/datatable/DataTable.jsx`, l. 1515-1575) ; les actions de ligne restent visibles sans survol (l. 1858).
- `/stock` regroupe ses boutons dans « Actions » (`ps/StockList.jsx` l. 1321).

**Faiblesses**
- Aucun écran de `ps/` n'utilise `ResponsiveDialog` ni `Sheet` (tiroir bas) : ce sont des dialogues centrés qui défilent (`ui/Dialog.jsx` l. 46), dont le formulaire produit et le bon de commande, très longs.
- Aucune classe `sm:`/`md:`/`lg:` trouvée dans `ps/wms/` ni `ps/negoce/` : la mise en page repose sur le retour à la ligne et le défilement horizontal (`CasiersPage` : `min-w-[40rem]`). Le poste scanner, destiné au dépôt, est dans ce cas.
- Plusieurs tableaux de dialogue restent des tableaux à défilement horizontal (`min-w-[28rem]`, `[32rem]`, `[34rem]`).
- Un compte au rôle normal (cas probable du magasinier et du technicien, non vérifié) n'a au menu du Stock que Produits et Mouvements : ni poste scanner, ni réception, ni série.

## 6. Écarts avec `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`

- **Accent.** `lune` (gris-bleu `#8d96b4`, « Documents/Intelligence », `design/tokens.css` l. 132) au lieu du couple marine / or ; il est partagé avec d'autres modules (GED, portail, IA…).
- **Une seule action « or » par écran.** Boutons verts ou rouges `variant="success"`/`"destructive"` dans 7 fichiers (13 occurrences : Réceptions 5, BCF 3, …) ; `/stock` aligne 10 boutons d'en-tête de même poids (l. 1259-1369) ; le pied du dialogue BCF en a une dizaine (l. 1140-1233).
- **Trois façons de faire un en-tête** : `EnteteStock` (la plupart), `PageHeader` direct (Mouvements, OCR, Paiements), `ModuleHero` + `PageHeader` (`/stock`) ; `h1` nu sur les pages publiques.
- **Texte sous 12 px** : `styles/stock/08-stock-historique.css`, `styles/stock/10-catalogue-cat.css` (0.625rem, 0.6875rem), `text-[10px]` dans `ps/OcrStockImport.jsx` l. 114 et `components/ProduitPicker.jsx`.
- **Couleurs en dur** hors jetons : `08-stock-historique.css` (`#fff7ed`, `#d97706`, `#475569`, `#94a3b8`, `#b91c1c`…, police Courier New), `10-catalogue-cat.css` (`#94a3b8`, `#dc2626`).
- **CSS mort probable** : aucune des classes `cat-*` de `10-catalogue-cat.css` n'apparaît dans un `.jsx` (recherche par mot entier, hors tests).
- **Deux styles de liste déroulante** : `<select>` natif (`ps/wms/constantesEcran.js::SELECT_CLS`, Picking, Quais, Expéditions, Qualité, Casiers, Kits, RFA, Consignations) contre `Select` partagé ailleurs.
- **Emoji** dans un libellé : « ⭐ Enregistrer cette vue » (`ps/StockList.jsx` l. 1517).
- **En-têtes de tableau en petites majuscules** (`text-xs uppercase`, `DonneesSection.jsx::InventaireSessions`) et cadres bordés autour des blocs, là où le langage demande des filets très légers.

## 7. Composants réutilisables

| Besoin | Composant |
|---|---|
| En-tête, bandeaux, réservé admin | `ps/EnteteStock.jsx::EnteteStock`, `::BandeauxStock`, `::ReserveAdminStock` |
| Liste avec chargement / erreur / vide | `ps/BandeauxListeStock.jsx::ListeStock`, `::ChargementStock`, `::AlerteErreurStock`, `::InfoStock`, `::MessagesStock` |
| Tableau, choix produit / fournisseur, actions | `ps/ComposantsStock.jsx::TableauStock`, `::OptionsProduits`, `::SelectFournisseur`, `::BoutonsModifierSupprimer`, `::CelluleRetirerLigne` |
| Dialogues | `ps/DialogueFormulaireStock.jsx` (formulaire), `ps/PiedDialogueFermer.jsx`, `ps/DialogueSuppressionDefinitive.jsx`, `features/stock/useConfirmation.jsx` |
| Entrepôt | `ps/wms/ElementsEcran.jsx::Section`, `::Vide` ; `ps/wms/constantesEcran.js` |
| Kit général (`ui/index.js`) | `DataTable`, `EmptyState`, `Segmented`, `Combobox` (liste avec recherche : à préférer en 3b et 3i), `Sheet`, `Stat` ; aussi `ui/ResponsiveDialog.jsx` |
| Métier | `components/ProduitPicker.jsx`, `components/ExcelImport.jsx`, `components/StateBlock.jsx::StateBlock`, `features/pwa/BarcodeScanner` (utilisé par `/stock`) |

## Non couvert

Aucun rendu à 390 px ni à l'écran large ; droits fins (codes de permission) non vérifiés écran par écran ; colonnes de la fiche 360 non comptées ; contenu des PDF non lu.
