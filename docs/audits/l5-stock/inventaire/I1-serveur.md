# I1 - Inventaire serveur du module Stock (lecture seule, HEAD c53c5a64f)

Racine des ancres : `backend/django_core/` (sauf `frontend/`). `S/` = `apps/stock/`, `I/` = `apps/installations/`.
Méthode : lecture de code. Aucun test, aucun Docker, aucune base : rien n'est vérifié à l'exécution.

## 0. Architecture

- Montage : `erp_agentique/urls.py` : `stock/` -> `S/urls.py`, `achats/` -> `apps/achats/urls.py`, `public/stock/` -> `S/public_urls.py`.
- `apps/achats` est une coquille de transition : les modèles d'achat y sont (`apps/achats/models.py`, tables `stock_*`), mais services, vues et sérialiseurs restent dans `apps/stock` et sont réexportés (`apps/achats/services.py`, `views.py`, `serializers.py`). Les routes `/achats/...` sont un miroir sans client (`apps/achats/urls.py`).
- Séries et casiers vivent dans `installations` : `I/models.py::SerieEntrepot`, `BinLocation`, `BinAffectation`.

## 1. Fonctions servies, par métier (préfixe `/api/django/stock/`)

### Catalogue
- Produits, catégories, marques, kits, fiches techniques, conditionnements, codes-barres : `S/urls.py::router`, `S/models.py::Produit`, `Categorie`, `Marque`, `KitProduit`, `ConditionnementProduit`, `RegleCodeBarres`.
- Actions produit (`S/views/produit.py::ProduitViewSet`) : bulk, photo, dupliquer, unarchive, force-delete, étiquettes, resolve (scan), compatibilites, utilise-dans, pret-devis-(ci|agricole|residentiel), export-xlsx.
- Suppression : archive si le produit est référencé, refus 409 si stock non nul (`ProduitViewSet::destroy`, `S/services.py::motif_archivage_refuse`).
- Liste : filtres `?categorie` et `?show_archived`, recherche nom/SKU/description/catégorie, tri (`ProduitViewSet::get_queryset`, `search_fields`). Il n'y a PAS de filtre serveur « sous seuil ».
- Kits : exploser, structure, révisions, composition-au, disponibilite, dupliquer, remplacer-composant (`S/views/kit.py`).

### Quantités
- Total physique `Produit.quantite_stock` (entier) ; ventilation par emplacement `StockEmplacement` avec seuil_min/seuil_max (`S/models.py::StockEmplacement`).
- Seuils : `Produit.seuil_alerte`, `quantite_reappro_cible`, `ProfilSaisonnier`, `SeuilReapproCasier`.
- Détail : previsionnel, atp, casiers, plan-picking, classe-abc, valorisation, valorisation-a-date, rotation, expirant-bientot, previsions-reappro (`ProduitViewSet`).

### Mouvements
- `MouvementStock` : entree, sortie, transfert, ajustement, rebut (`S/models.py::MouvementStock.TypeMouvement`).
- Liste, création, export, agrégation (`S/views/mouvement.py::MouvementStockViewSet`). Créer exige `stock_mouvement` ; modifier ou supprimer est réservé à l'admin.
- Unique écrivain : `S/services.py::record_stock_movement` (verrou de ligne, quantité entière, `emplacement_source` décrémenté sur SORTIE, webhook `stock.seuil_atteint`, événement `mouvement_stock_enregistre`). Garde CI : `scripts/check_mouvement_stock_service.py`.
- Autres services qui changent le stock : `S/services.py::confirm_reception_fournisseur`, `annuler_reception_confirmee`, `apply_retour_fournisseur`, `valider_inventaire_session`, `appliquer_ecart_inventaire`, `appliquer_ecarts_comptage`, `valider_revalorisation`, `rebuter_produit`, `decouper_produit`, `consommer_et_produire_assemblage`, `sortir_lot_entrepot`, `decrementer_stock_dotation_epi`, `transfer_stock` ; `services_transfert_deux_temps.py`, `services_wms.py`, `services_reappro_casier.py`, `services_qualite_reception.py`.
- Écritures hors du module (toutes via `record_stock_movement`) : ventes (`views/bon_commande.py::livrer_partiel`, `_rendre_stock_bc` ; `domain/facturation_ops.py::decompter_stock_lignes`, `creer_avoir_facture` ; `domain/annulation_facture.py::_rejouer_effets`, `_retourner_stock_de_la_vente`) ; `facturation/views/avoir.py::_contre_passer_restockage` ; installations (`services.py::consume_reservations`, `valider_retour_materiel` ; `field_capture.py::validate_consommation`) ; sav (`services.py::retirer_piece`, `creer_pret_equipement`, `retourner_pret_equipement` ; `views.py::_poser`, `supprimer_piece`) ; `dataimport/services.py::_commit_raw`.

### Achats
- BCF : statuts brouillon, envoye, recu, annule (`apps/achats/models.py::BonCommandeFournisseur.Statut`). Actions : envoyer, envoyer-email, whatsapp, reviser, annuler, rouvrir, confirmer, recevoir, facturer, pdf, lignes-import, dupliquer, fusionner, en-retard, historique-prix, bcf-similaires, achats-hors-contrat, suggestions-consolidation (`S/views/bon_commande_fournisseur.py`).
- Droits (`...::get_permissions`) : commander = `achats_commander`, recevoir = `achats_receptionner`, facturer = `achats_payer`, PDF et historique des prix = `prix_achat_voir`.
- Factures (a_payer, partiellement_payee, payee ; contrôle normale/exception/resolue), paiements, acomptes, avoirs (brouillon, valide, impute), retours (`S/views/facture_fournisseur.py` etc.). Aussi : modèles de BCF, catalogue d'achat, budgets, engagements, tolérances de rapprochement.

### Réception
- Statuts brouillon, confirme, annule (`apps/achats/models.py::ReceptionFournisseur.Statut`).
- confirmer, annuler, facturer, scan-gs1, étiquettes, suggestions de rangement, cross-dock, pesées, contrôle qualité (`S/views/reception_fournisseur.py`, `catch_weight.py`, `qualite_reception.py`).
- `recevoir` sur un BCF crée et confirme la réception en une transaction (`bon_commande_fournisseur.py::recevoir`, corps `{"receptions":[{"ligne","quantite"}]}`).
- La confirmation alimente côté chantier : GR/IR, séries entrepôt, réservation du chantier d'origine (`I/receivers.py`).

### Inventaire
- Sessions (brouillon, valide, annule), tout réservé à l'admin (`S/views/inventaire_session.py::InventaireSessionViewSet.get_permissions`) ; inventaires annuels (figer, export) ; revalorisations (valider) ; plans de comptage tournant (generer).
- Un second mécanisme de comptage existe dans installations (`/installations/sessions-comptage/`, `frontend/src/api/installationsApi.js`).

### Lots et séries
- `LotEntrepot` en lecture, avec fefo et sortir (`S/views/lot_entrepot.py`) ; séries lues via `I/selectors.py::series_en_stock` ; tracer et tracabilite (`ProduitViewSet`).

### Entrepôt
- Emplacements, transferts (demande, expedie, recu, annule : `S/models.py::TransfertStock.Statut` ; un transfert ne change jamais le total), van-stock, kanban.
- WMS (`S/views/wms.py`, `models_wms.py`) : vagues, unités logistiques, quais, rendez-vous, expéditions, rappels, blocages qualité, retours client, rebuts, plans de chargement ; réappro de casier ; hazmat.
- Cockpit (`S/selectors_entrepot.py::cockpit_entrepot`, responsable ou admin) : `{date, zones, zones_en_surcapacite, vagues, vagues_en_retard, comptages_dus, expeditions_du_jour, lots_peremption, horizon_peremption_jours, ...}`.
- Scanner : resoudre, mouvement (`stock_mouvement`), retour-fournisseur (`S/views/scanner.py`).

### Négoce
- ATP (`S/selectors_negoce.py::atp_produit`), consignations (déclaration, relevé, PDF, export), accords RFA (calcul, avoir), catalogue B2B, paramètres négoce, stock véhicule (`S/views/negoce.py`, `models_van_sales.py::StockVehicule`, `models_rfa.py`, `models_consignation.py`).

### Fournisseurs
- Fiche, vue-360, performance, otif, score-risque, onboarding, documents de conformité, contacts, catégories, prix et paliers (`PrixFournisseur`), jetons de portail, candidature (`S/views/fournisseur.py`, `fournisseur_scm.py`, `prix_fournisseur.py`). Portail public par jeton : `S/public_urls.py`.
- Statut de blocage : actif, bloque_commandes, bloque_paiements, bloque_total (`S/models.py::Fournisseur.Statut`).

### Pilotage
- a-reapprovisionner, generer-bcf-reappro, previsions-reappro, rotation, expirant-bientot, analyse-achats, tableau-bord-achats, cockpit entrepôt, assistant/niveaux.

### Événements
- Émis (`core.events`) : `mouvement_stock_enregistre`, `reception_fournisseur_confirmee`, `reception_fournisseur_annulee`, `retour_fournisseur_valide`, `bon_commande_fournisseur_annule`, `facture_fournisseur_creee` (`S/services.py`) ; `produit_modifie` (`S/views/produit.py::perform_update` et bulk) ; `paiement_fournisseur_enregistre` (`S/views/paiement_fournisseur.py`, `facture_fournisseur.py`).
- Abonnés vus : `I/receivers.py` (réception, annulation, retour) ; `apps/ventes/apps.py` -> `ventes/services.py::on_produit_modifie` (resynchronise les devis).
- Reçus par stock : aucun abonnement à un événement métier de ventes, installations ou sav vu ; ces apps appellent les services. Récepteurs internes : `S/tiers_bridge.py` (Fournisseur), `S/receivers_casier.py` (BinLocation). `apps/sav/receivers.py` n'importe aucun événement stock.
- Réservations : `I/services.py::reserver_stock_depuis_bc`, `liberer_reservation_bc`, `consommer_reservation_bc` (appelés par `ventes/views/bon_commande.py`), `reserver_stock_recu_pour_chantier`, `consume_reservations`.

### Permissions et prix
- `S/permissions.py` : `PeutVoirPrixAchat`, `MasqueMontantsAchatMixin`, `MasqueAchatRapportsProduitMixin` (hérité par `ProduitViewSet`), `MasquePrixVente*`, `PeutSupprimerStock`.
- `prix_achat_voir` = `User.can_view_buy_prices` (`authentication/models.py`). Superuser et compte hérité SANS rôle fin voient les prix. La clé est RETIRÉE de la réponse (pas mise à zéro) : `S/serializers.py::ProduitSerializer.get_fields`, `PrixFournisseurSerializer`, `LigneBonCommandeFournisseurSerializer`.
- Rôles système (`apps/roles/permissions_registre.py`) :

| Rôle | Stock | Achats | Prix d'achat | Prix de vente |
|---|---|---|---|---|
| Directeur, Administrateur | voir, modifier, mouvement, supprimer (Directeur : aussi créer) | commander, réceptionner, payer | oui | oui |
| Technicien responsable | voir, modifier, mouvement, export | réceptionner | non | non |
| Technicien | voir, mouvement | - | non | non |
| Commercial responsable | voir, créer | - | non | oui |
| Commercial | voir | - | non | oui |

Aucun rôle système « magasinier » ni « responsable achats » (`CANONICAL_SYSTEM_ROLES`).

## 2. Règles de quantité

| Notion | Formule | Où |
|---|---|---|
| Physique | `Produit.quantite_stock` | écrit par `record_stock_movement` |
| Par emplacement | principal = total moins la somme des autres | `S/models.py::EmplacementStock` (docstring), `StockEmplacement` |
| Réservé | réservations chantier actives non consommées + réservations d'assemblage | `I/selectors.py::reserved_quantity_for_produit`, `reserved_quantities_for_company` ; relais `S/services.py::reserved_quantities` |
| Quarantaine | blocages qualité | `S/services_wms.py::quantite_en_quarantaine` |
| En commande (catalogue) | somme (quantité moins reçu) des BCF BROUILLON et ENVOYE | `S/selectors.py::quantite_en_commande_produit`, `bcf_sources_en_commande_map` |
| En commande (chantier) | ENVOYE seul réduit le manque ; brouillon servi à part ; BCF de ce chantier | `S/services.py::en_commande_chantier_par_statut`, `compute_besoin_materiel` |
| Cible / suggéré | cible moins disponible moins en commande ; cible effective ou seuil x 2 | `S/services.py::quantite_suggeree_nette`, `seuil_effectif_produit` |
| En retard | ENVOYE, (date confirmée sinon prévue) < aujourd'hui, pas entièrement reçu | `S/services.py::bcf_en_retard` |

« Disponible » a plusieurs définitions :

| Où | Formule |
|---|---|
| Liste produits `quantite_disponible` (`S/serializers.py::ProduitSerializer.get_quantite_disponible`) | stock - quarantaine - réservé, sans plancher (peut être négatif) |
| Drapeau `is_low_stock_disponible` (même classe) | stock - réservé <= `seuil_alerte` fixe (ni quarantaine, ni saison) |
| Drapeau `is_low_stock` | stock brut <= `seuil_alerte` |
| `S/services.py::available_quantity`, `produits_a_reapprovisionner` | stock - réservé (sans quarantaine) |
| Assistant (`S/selectors_assistant.py::_ligne`) | disponible = stock - réservé - quarantaine ; `sous_seuil` = stock - réservé <= seuil saisonnier |
| ATP (`S/selectors_negoce.py::atp_produit`) | max(stock - réservé - quarantaine, 0), puis date d'après les BCF confirmés par le fournisseur dans l'horizon |
| Chantier (`S/services.py::compute_besoin_materiel`) | max(stock - réservations antérieures, 0), sans quarantaine |
| Ventes (`S/selectors_disponibilite.py::produits_en_stock`) | physique > 0 |

## 3. Routes qu'aucun écran du frontend n'appelle

Méthode : routes extraites par AST puis comparées aux littéraux d'URL de `frontend/src` hors tests (forme du chemin, pas le verbe HTTP), recoupées par grep de mots-clés. Une URL construite entièrement à l'exécution échapperait à ce contrôle.

### Aucun littéral d'appel (préfixe `/stock/`)
- Produits : `decoupes/`, `{id}/historique-prix/`, `{id}/casiers/`, `{id}/classe-abc/`, `{id}/plan-picking/`, `{id}/atp/`, `etiquettes-prix/`, `analyse-achats/` (JSON ; le PDF et le XLSX sont appelés), `tracer/`.
- Transferts : `demander/`, `{id}/expedier/`, `{id}/receptionner/`, `{id}/bon-pdf/`, détail (seuls liste et création sont appelés : `frontend/src/api/stockApi.js`).
- Réceptions : `suggestions-rangement/`, `proposer-cross-dock/`, `affecter-cross-dock/`, `pesees/`, `lignes/{id}/pesee/`, `rapprocher-pesees/`.
- Achats et fournisseurs : `bons-commande-fournisseur/{id}/lignes-import/`, `factures-fournisseur/depuis-ubl/`, `{id}/echeancier/`, `retours-fournisseur/{id}/valider-scanne/`, `fournisseurs/{id}/otif/`, `tolerances-rapprochement-categorie/`, `budgets-departement/` (seul `disponible/` est appelé), `engagements-budget/`, `dossiers-onboarding-fournisseur/{id}/progression/`, `documents-fournisseur/{id}/telecharger/`.
- Autres : `catalogue-b2b/`, `tableau-bord-achats/`, `assistant/niveaux/` (contrat destiné à l'assistant : `S/contract_samples/assistant_niveaux.json` ; relais non vérifié), `mouvements/telecharger-export/{token}/` (l'URL est peut-être renvoyée par le serveur : non vérifié), et tout le miroir `/achats/`.

### Enveloppe écrite dans `stockApi.js` / `negoceApi` mais utilisée par aucun écran
`getProduit`, `setFavorisCatalogueAchat`, `getFournisseursArchived`, `getVanStockAReapprovisionner`, `creerTransfertVanStock`, `deleteBonCommandeFournisseur`, `annulerRetourFournisseur`, `scanGs1ReceptionFournisseur`, `deleteFactureFournisseur`, `updateRegleCodeBarres`, `getInventaireSession`, `createInventaireSession`, `getKitCompositionAu`, `getAcomptesFournisseur`, `updateAcompteFournisseur`, `deleteAcompteFournisseur`, `getZonesSurcapacite`, `negoceApi.releve`.

Conséquence notable : aucun écran trouvé ne CRÉE une session d'inventaire `stock` ; `frontend/src/pages/parametres/DonneesSection.jsx::InventaireSessions` les liste, les valide et les annule seulement.

## 4. Données pour un écran « Aujourd'hui » du stock

| Besoin | Route qui le sert | Forme | Ce qui manque |
|---|---|---|---|
| Ruptures / sous seuil | `GET /stock/produits/` (lecture du module) | liste paginée (50 par défaut, 200 max) avec `quantite_stock`, `quantite_reservee`, `quantite_disponible`, `seuil_alerte`, `is_low_stock`, `is_low_stock_disponible` | pas de filtre ni de compteur serveur : lire toutes les pages |
| idem, résumé | `GET /stock/assistant/niveaux/?sous_seuil=true` | `total` + lignes (10 par défaut, `limite` bornée) `{produit_id, nom, marque, sku, categorie, unite, stock, reserve, disponible, en_commande, en_quarantaine, seuil_alerte, sous_seuil, quantite_suggeree, a_faire, lien}` ; sans aucun prix | pensée pour l'assistant ; sans pagination |
| À commander (seuils) | `GET /stock/produits/a-reapprovisionner/` puis `POST generer-bcf-reappro/` | `{produit_id, nom, sku, quantite_stock, seuil_alerte, quantite_suggere, quantite_suggeree, disponible, en_commande, fournisseur_id, fournisseur_nom, prix_achat, action, kit_id}` (`S/services.py::produits_a_reapprovisionner`) | admin seul (`ProduitViewSet.get_permissions`) ; exclut `seuil_alerte=0` sans profil saisonnier ; `en_commande` calculé produit par produit |
| Transferts à faire | `GET /stock/emplacements/suggestions-reappro/` | `{produit_id, produit_nom, emplacement_id, emplacement_nom, quantite_actuelle, seuil_min, seuil_max, qte_suggere_transfert, source_id, source_nom}` | admin seul ; lu par `frontend/src/pages/stock/StockList.jsx` |
| Chantiers à servir | `GET /installations/chantiers/materiel/` (`I/materiel_chantiers.py::materiel_tous_chantiers`) | `{date, a_charger{jour, equipes[{equipe, chantier, lignes[{designation, quantite, unite, etat}]}]}, poses_7_jours, complets, en_attente_livraison, manques_a_commander, chantiers[], deja_sur_chantier, a_commander[{produit_id, designation, quantite, fournisseur_nom, stock_total, chantiers[]}], demandes_terrain, tronque}` ; sans prix ; contrat `I/contract_samples/chantiers_materiel.json` | sans `stock_modifier` ni `achats_commander` : seuls `date` et `a_charger` ; portée = chantiers du compte ; plafonds (`tronque`) |
| Besoin d'un chantier | `GET /installations/chantiers/{id}/besoin-materiel/` | lignes `{produit_id, sku, designation, requis, disponible, reserve, deja_sorti, manque_brut, en_commande, manque, ...}` | un chantier à la fois |
| Retards fournisseur | `GET /stock/bons-commande-fournisseur/en-retard/` (lecture du module) | liste non paginée de `BonCommandeFournisseurSerializer` (lignes, dates prévue et confirmée) | pas de nombre de jours de retard servi à part |
| À recevoir | AUCUNE route dédiée | - | la liste BCF ne filtre que `?fournisseur` (pas `?statut`), avec recherche et tri : il faut tout lire et filtrer `statut=envoye` côté client, ou ajouter une route. `materiel.en_attente_livraison` ne couvre que les chantiers |
| Entrepôt du jour | `GET /stock/entrepot/cockpit/` | voir 1 | responsable ou admin |

À noter : installations a déjà un écran du matin sur le même principe (`GET /installations/chantiers/aujourdhui/`, `I/views/chantier_synthese.py::aujourdhui`). Aucune route d'agrégat « Aujourd'hui » du stock n'a été trouvée.

## 5. Risques si on refait les écrans

1. Chiffres contradictoires : les définitions de « disponible » du §2 donneraient des valeurs différentes entre liste, alerte, réappro, ATP et chantier. Choisir un nom et une formule par notion avant la maquette (« en stock », « réservé », « disponible », « en commande »).
2. « En commande » inclut les brouillons côté catalogue et réappro, pas côté manque chantier : libeller « dont brouillon ».
3. 403 : les rapports de réappro, prévisions, rotation et péremption sont admin seul (`frontend/src/pages/stock/PilotageStock.jsx` évite l'appel). Un magasinier ou un Technicien responsable ne peut pas alimenter « à commander ».
4. Prix : des clés disparaissent selon le rôle (achat ET vente). Ne jamais afficher 0 à la place ; ne jamais recomposer un montant côté client. `prix_achat` et marge ne doivent atteindre aucun PDF client.
5. `get_permissions` prime sur le `permission_classes` d'une `@action` (commenté dans `ProduitViewSet`) : toute nouvelle action doit y être inscrite, sinon elle tombe en admin seul.
6. Envois doublés : conserver l'en-tête `Idempotency-Key` et traiter le 409 `idempotency_en_cours` (`frontend/src/api/stockApi.js::avecCle`).
7. Pagination : 50 par défaut, 200 max (`core/pagination.py::StandardPagination`) ; un compteur calculé sur la première page est faux.
8. Verrou optimiste sur Produit et BCF (`VerrouOptimisteMixin`) et conflits 409 : afficher le message serveur tel quel (`frontend/src/features/stock/api/erreurs.js`).
9. Modifier un produit (unitaire ou en masse) émet `produit_modifie` et peut resynchroniser des devis : une « édition rapide » de prix a un effet sur ventes.
10. Ne pas créer d'écriture directe de quantité : tout passe par `record_stock_movement` (ventes, chantiers, sav et import écrivent aussi).
11. Unifier les deux comptages (sessions stock admin, sessions-comptage installations) sans perdre l'historique de l'un des deux.
12. Supprimer un écran peut laisser des fonctions sans accès : vérifier la liste du §3 et les routes appelées hors `pages/stock` (paramètres, chantiers, sav, `apps/web/src/pages/api/panneau-defaut.ts` pour `public/stock/panneau-par-defaut/`).

## Non vérifié
- Aucune exécution (tests, serveur, base).
- Formes complètes des réponses du tableau de bord achats et de certaines clés du cockpit ; statuts détaillés du WMS.
- Relais de `assistant/niveaux` côté FastAPI ; rôles réellement en place chez la société (seuls les rôles système sont lus).
- Le cloisonnement par société n'a pas été audité route par route (hors mission).
