# I3 — Stock : parcours, décisions, frontières

Lecture seule le 26/12/2026, `main` à `c53c5a64f`, lot 5 Chantiers à `5c89c2a8d`. Aucun test joué : « figé par un
test » veut dire que le test existe (retrouvé par son numéro de tâche), pas qu'il est vert ce jour.
Chemins abrégés : `apps/…` = `backend/django_core/apps/…`, `core/…` = `backend/django_core/core/…`.

## 1. Points de couture

### 1.1 Bus `core/events/stock.py`
`reception_fournisseur_confirmee`, `reception_fournisseur_annulee`, `retour_fournisseur_valide`,
`facture_fournisseur_creee`, `bon_commande_fournisseur_annule` (abonnés dans `apps/installations/receivers.py`),
`paiement_fournisseur_enregistre`, `mouvement_stock_enregistre` (compta), `produit_modifie`
(`apps/ventes/apps.py::VentesConfig.ready`), `demande_achat_approuvee`, `rfq_attribuee`.

### 1.2 Devis
- Prix du catalogue vers devis : `apps/ventes/domain/catalogue_events.py::on_produit_modifie` — seul le BROUILLON
  est réécrit. Le commentaire de `core/events/stock.py` (l. 124) dit encore « BROUILLON/ENVOYÉ » : il est périmé.
- Lectures : `apps/ventes/selectors_stock.py` (co-achat, compatibilités, verdicts panneau/batterie-onduleur,
  `devis_utilisant_produit`), `apps/crm/stock_selectors.py::leads_utilisant_produit`, `core/product_roles.py`.
- Panneau par défaut (un seul pour l'ERP et le site) : `apps/stock/selectors_panneau_defaut.py`,
  `services_panneau_defaut.py`, `apps/web/src/pages/api/panneau-defaut.ts`.
- Accepter un devis réserve le stock : `apps/installations/services.py::seed_reservations`.

### 1.3 Chantiers
- Réservations : `apps/installations/services.py::seed_reservations`, `solder_reservations_consommation_terrain`,
  `consume_reservations`, `release_reservations`, `reserver_stock_recu_pour_chantier`, `reserver_stock_depuis_bc`.
- Sorties et retours : `installations/field_capture.py` (F11), `sortie_quarantaine.py`, `views/retour_materiel.py`,
  `views/comptage.py` (comptage cyclique), `views/demande_achat.py`.
- Lecture « Matériel » : `apps/installations/materiel_chantiers.py`, `carte_chantier.py::etat_de_ligne` et `comptes_materiel`.

### 1.4 SAV
Les pièces d'un ticket passent par le stock (`apps/sav/{models,serializers,services,views}.py`) ; le droit de
mouvement de stock est exigé (D-ACSV-3). `apps/stock/selectors.py::equipement_scoped_by_serial` lit le parc via
`apps.sav.selectors`.

### 1.5 Facturation et ventes
`apps/ventes/domain/facturation_ops.py::decompter_stock_lignes`, `solder_reservations_chantier_vente`,
`reserver_stock_devis_facture` ; `apps/ventes/domain/annulation_facture.py::stock_a_rendre_de_la_vente`,
`_retourner_stock_de_la_vente` ; `apps/ventes/selectors_sorties_vente.py` (relu par
`apps/stock/selectors_fournisseur.py`).

### 1.6 Calepinage
`apps/calepinage/services/{disponibilite_stock,modules_stock,kits_catalogue,kits,equipements,devis}.py`,
`apps/calepinage/selectors_catalogue_materiel.py`, mention « En stock » (D-ACAL-71). Les fichiers de fiche
technique sous `apps/stock` (`models_fiche_technique.py`, `views/fiche_technique.py`,
`importers/fiche_pan_ond.py`…) sont la propriété de la voie calepinage.

### 1.7 Assistant
`apps/stock/agent_actions.py` : trois actions — `stock.mouvement.create` (entrée ou sortie, à confirmer, droit
`stock_mouvement`, jamais « fixer le stock à »), `stock.bon_commande_fournisseur.create` (brouillon sans prix, à
confirmer, `achats_commander`), `stock.produit.niveau` (quantités sans prix, « disponible » jamais le stock brut,
`stock_voir`). Voir aussi `apps/stock/selectors_assistant.py`.

### 1.8 Autres consommateurs et écart de frontière
`reporting`, `publicapi`, `dataimport`, `documents`, `notifications`, `portail`, `compta`, `parametres`.
`apps/stock` importe `installations.models` (`selectors_entrepot.py`, `services_hazmat`, `services_reappro_casier`) :
entorse à la règle selectors/services, à ne pas aggraver.

## 2. NE PAS CHANGER

Sources : « mémoire » = fichier de `docs/claude-memory/` ; « D- » = `docs/audits/decisions.yml` ou le plan cité.
Fondateur : ne pas reposer les questions d'`astk-decisions-fondateur.md`.

### Quantités et journal
1. Le journal de stock ne se contourne jamais : une erreur se corrige par un mouvement. Mémoire
   `directeur-peut-tout.md` ; `apps/stock/test_astk_registre_append_only.py`, `test_astk_mouvement_via_service.py`.
2. `quantite_stock` est en lecture seule à la modification d'une fiche ; la quantité initiale pose un mouvement.
   `apps/stock/test_astk_quantite_stock_ro.py`.
3. Écart d'inventaire = compté moins stock AU MOMENT de la saisie (session et comptage cyclique). ASTK37/39 ;
   `apps/stock/test_astk_ecart_inventaire_regle.py`, `apps/installations/tests_astk39_comptage_cyclique_snapshot.py`.
4. Clôturer un comptage d'entrepôt = droit d'administration, comme côté stock. D-ADRG-11.
5. Une fiche qui a des mouvements ne se supprime pour personne : elle s'archive. Mémoire `directeur-peut-tout.md`,
   D-ASUP-3 (journal des mouvements gardé 10 ans).

### Prix et droits
6. Prix et montants d'achat servis UNIQUEMENT avec `prix_achat_voir`, partout (demandes d'achat comprises).
   D-ASTK-2, D-ACHT-90 ; `apps/stock/test_astk_garde_prix_achat.py`, `test_astk_prix_achat_bcf.py`.
7. Jamais de prix d'achat ni de marge dans un PDF, une page client ou un texte client, même pour le Directeur.
   CLAUDE.md, D-CHL5-65, mémoire `copilote-commercial.md`. Seule nuance : le fournisseur voit les totaux de SES
   factures, pas le prix unitaire (D-ASTK239-PORTAIL-MONTANTS).
8. Droits d'achat séparés `achats_commander`, `achats_receptionner`, `achats_payer` (défaut Directeur/Admin,
   réception aussi Technicien responsable) et `catalogue_prix_modifier` pour le prix de vente. D-ASTK-3 ;
   `apps/stock/test_astk_perm_achats_*.py`, `test_astk_perm_prix_vente.py`.
9. Technicien et Technicien responsable ne voient aucun prix de vente. D-ACAL-152/165.
10. Exports stock sous `stock_export` sur toutes les sorties (bouton masqué, genre grisé avec raison, jamais un 403
    nu) ; les rôles Commercial ne l'ont pas. D-ADRG-15, D-ASEC-VER4-1 ; `apps/stock/tests_bulk.py`.
11. Cloisonnement : toute FK reçue est bornée à la société. `apps/stock/test_astk_garde_fk_societe.py`.

### Catalogue
12. Une correction de prix catalogue ne recale QUE les brouillons ; un envoyé reste figé avec une note ; une ligne
    négociée n'est jamais recalée. D-ASTK-1 ; `apps/ventes/tests/test_pvsync_produit_modifie.py`.
13. Tout geste de prix émet `produit_modifie`. `apps/stock/test_astk_garde_prix_evenement.py`.
14. `seed_catalogue` ne remplit que le VIDE (marque, description, garantie, TVA, renommages) ; écraser seulement à
    la main (`--reappliquer-fiches`). ASTK172/176 ; `apps/stock/test_astk_seed_additif.py`.
15. Le catalogue ne porte pas de garantie inventée (D-AGQ-4) ; les prix de service C&I se règlent dans Paramètres
    seulement, la fiche le dit (D-ACI-4).
16. Un seul panneau par défaut pour tout l'ERP, montré dans le stock. D-ACAL-169.

### Devis, chantiers, ventes
17. Une V2 acceptée réaligne nomenclature et réservations non consommées tant que le chantier n'est pas
    « Installé ». ASTK173/177 ; `apps/installations/tests_astk_resa3_v2.py`.
18. Une facture n'est jamais bloquée par le stock, même marchandise rappelée ou en quarantaine : la sortie est posée
    et le devis le note. D-ASTK-VER-1 ; `apps/ventes/tests/test_facture_stock_reservation.py`.
19. Annuler une facture émise rend le stock. D-ASTK-VER4-1 ; `apps/ventes/tests/test_acompte_annulation.py`.
20. Supprimer une facture rend le stock vendu ; un avoir dont le retour a été remis en stock ne se supprime pour
    personne ; un BC livré annulé par le Directeur rend le stock une seule fois. Mémoire `directeur-peut-tout.md`.
21. Refus pour tous : chantier avec matériel sorti non revenu ; ticket SAV avec pièces sorties du stock. Même source.
22. Valider la F11 d'une intervention ne libère que les réservations des produits de cette F11. D-AAPV-3 ;
    `apps/installations/tests_field_capture.py`.
23. « Matériel commandé » exige un bon fournisseur ENVOYÉ, pas un brouillon. D-CHL5-17 ;
    `apps/installations/tests_materiel_chantiers.py::test_seul_un_bon_envoye_met_en_attente_de_livraison`.
24. Désaccepter un devis est refusé (409) si un bon fournisseur est envoyé. D-ADVS-5.
25. Annoncer « accepter » par l'assistant passe par une carte d'un toucher (acompte, chantier, réservation). D-ADNV-3
    (tâche ADNV38 encore ouverte).

### Achats
26. Frais annexes après réception : seulement par le flux tracé, coût moyen recalculé. D-ASTK63.
27. RAS-TVA sur toute la TVA de la facture (moins celle des avoirs), étalée sur les règlements, le dernier porte le
    solde. ASTK171, D-AAPV-1/2 ; `apps/stock/test_astk_ras_tva_acompte.py`.
28. `type_achat` prérempli depuis le fournisseur et modifiable (D-AAPV-4) ; la politique de facturation d'achat
    reste visible (D-ALEC-6) ; les interrupteurs, dont la relance des commandes en retard, restent visibles dans
    Paramètres (D-ACEL-2).
29. Les surfaces servies sans écran ont été BRANCHÉES (entrepôt, conformité, jetons fournisseur, kits) : une
    simplification les range, elle ne les retire pas sans nouvelle décision. D-ASTK-4, D-ENF15-STOCK-22.
30. L'assistant n'écrit jamais sans confirmation et ne fixe jamais un niveau. `apps/stock/agent_actions.py`,
    `apps/stock/test_agent_actions.py`.

### Figé par des tests d'écran
31. `/stock` sans débordement horizontal au téléphone, tiroir de navigation atteignable
    (`frontend/e2e/mobile.spec.js`).
32. Le compteur du catalogue égale le total réel (`frontend/e2e/comptes-justes.spec.js`).
33. Captures de référence du catalogue, clair et sombre (`frontend/e2e/visual.spec.js`,
    `apx-stock-catalogue-{light,dark}`) : une refonte les change volontairement, avec recapture.

Note : les quantités de l'ERP réel sont des valeurs de départ, pas un inventaire (mémoire `strategie-v2-2311.md`) ;
ne rien en déduire sans le fondateur. Aucun écran de la maquette ne doit présenter un chiffre inventé comme réel.

## 3. Tâches et questions ouvertes

### Tâches non cochées
| Tâche | Objet |
|---|---|
| ASTK265 (`PLAN_AUDIT_STOCK.md`) | La fiche produit doit saisir dégradation, garanties à 10/25 ans et champs optimiseur |
| ACHT1960 (`PLAN_AUDIT_STOCK.md`) | Enregistrer le jour d'envoi d'un bon fournisseur |
| ACHT1984 (`PLAN_AUDIT_CHANTIERS.md`) | « Posé » des panneaux/onduleurs tiré des numéros de série, la sortie de stock suit |
| ACAL464 (`PLAN_AUDIT_CALEPINAGE.md`, GATED) | Attend deux champs de fiche module absents d'`apps/stock` |
| ADNV38 (`PLAN_AUDIT_DEVIS.md`) | Carte à un toucher pour « accepter » par l'assistant |
| APOD61, APOD64, APOD72 (`PLAN_AUDIT_FACTURATION.md`) | Stock et suppression/annulation de facture ; commits présents sur le lot 5, cases encore vides |

ERROR_PLAN : aucune ligne `- [ ]` contenant `ERR-ASTK`. Section « ASTK — GATED » du plan stock : tout est coché
(la note « partiel » d'ASTK39 sur le comptage cyclique est couverte depuis par le test cité au n° 3).
Recherche limitée aux titres de tâches contenant stock, fournisseur, catalogue, matériel, etc. : pas exhaustive.

### Questions réellement ouvertes
- D-CHL5-10 : « Matériel » ne montre que « à charger » au technicien et au commercial sans droit d'achat — défaut
  posé en l'absence du fondateur, « à confirmer, réversible ».
- CLAUDE.md (l. 146-147) dit encore que `seed_catalogue` « re-applies product sheets », contraire à ASTK172 ;
  correction réservée au fondateur.
- Pistes notées par les vérifications, jamais instruites : une facture annulée après la pose remet en stock jusqu'à la
  facture suivante, et l'avoir client n'est pas déduit des sorties de vente (`2026-11-10-stock-verifie.md`) ; la
  consommation terrain ignore la quarantaine (`2026-11-01-stock-verifie.md`).

## 4. Frontière avec « Matériel » (Chantiers) et le lot 5

### Déjà livré : ne pas refaire
`frontend/src/features/installations/ecrans/MaterielChantiers.jsx`, route `/chantiers/materiel` (ACHT1320/1321,
lot 3, jugé FIDÈLE avec 2 mineurs : `docs/audits/l5-chantiers/ETAT.md`). Maquette opposable :
`docs/audits/l5-chantiers/maquettes/Materiel.dc.html` (et `chantiers-decisions-l5.md`).
- À lui : la vue PAR CHANTIER — à charger, manquant, en route, sans nomenclature ; « Commander les manques » (bons
  fournisseur BROUILLONS, droit `achats_commander`) ; liste de chargement imprimable ; nouvelle par WhatsApp.
- Règles figées : aucun prix ; un chantier sans nomenclature n'est jamais « complet » ; une seule définition du
  manque (`carte_chantier.py`) ; 82-21 avertit sans bloquer ; plafonds 60 à venir et 20 en pose.
- Au module Stock : la vue PAR PRODUIT (disponible, réservé, en commande, emplacements, mouvements, inventaire,
  achats). Il peut renvoyer vers « Matériel » mais ne doit ni recalculer le manque ni créer un second écran.
- Langage visuel L5 déjà décidé pour Chantiers : calepinage v2 (bleu nuit, un seul bouton doré par écran, papier
  chaud). Le reprendre évite deux styles.

### PR #1743 « L5 Chantiers — lot 5 » (brouillon, ouverte, non fusionnée)
`git diff --stat origin/main...origin/dev-l5-chantiers-lot5` : 274 fichiers. **Aucun fichier** sous `apps/stock`,
`apps/achats`, `frontend/src/pages/stock` ni `frontend/src/features/stock`. Elle touche, côté stock et achats :
- `apps/ventes/domain/annulation_facture.py` (APOD64, APOD72), `apps/ventes/views/bon_commande.py` (APOD72) ;
- `apps/facturation/suppression.py` (APOD61, lit `apps.stock.selectors.mouvements_par_reference`),
  `apps/facturation/views/facture_cycle.py` ;
- tests `apps/ventes/tests/test_acompte_annulation.py`, `apps/facturation/tests/test_aud103_suppression_facture.py` ;
- `MaterielChantiers.jsx` et son test (le dialogue de commande dit pourquoi le chantier reste « Signé ») ;
- masquage des montants écrits, côté SAV (`apps/sav/textes_reserves.py`, `views.py`, `dsr_provider.py`).

Conséquence : une refonte des écrans Stock ne rencontre pas la PR dans les fichiers ; partir de `main` après sa
fusion dès qu'on touche `MaterielChantiers.jsx`, l'annulation ou la suppression de facture.

## 5. Ce qu'aucun audit n'a jamais vérifié

Constat : les six dossiers `docs/audits/*stock*.md` ne contiennent aucune occurrence de « mobile », « téléphone »,
« ergonom », « beauté », « esthét », « accessib », « lisibil », « tactile » (grep du 26/12). Ils jugent la justesse.
- **Facilité d'usage** : aucune mesure des gestes (réceptionner, sortir pour un chantier, « est-ce qu'on l'a ? »,
  compter). La barre latérale porte de l'ordre de 27 entrées `/stock…`
  (`frontend/src/features/stock/module.config.jsx`) pour une petite société ; leur utilité n'a jamais été jugée.
- **Beauté** : seules les captures du catalogue existent ; elles disent « ça a changé », pas « c'est beau ».
  Fournisseurs, commandes, réceptions, mouvements, inventaire, entrepôt, négoce : aucune référence visuelle stock
  trouvée.
- **Téléphone** : la seule garde trouvée pour `/stock` est le non-débordement et le tiroir. Les rejeux qui fixent une
  vue la fixent au bureau (`acceptation/astk2.spec.js` 1920×1080, `adrg11` à `adrg15` 1600×1000) ; aucun rejeu
  `astk*` ne fixe une vue de téléphone. Poste scanner, réception, sortie magasinier, scan caméra,
  hors-ligne : jamais joués au téléphone.
- **Accessibilité** : aucun `/stock` trouvé dans `apps-a11y.spec.js` ni `installations-a11y.spec.js`.
- **Parcours** : `frontend/e2e/stock.spec.js` (réception vers quantité) est un `test.fixme` jamais exécuté ;
  `procure-to-pay-rfq.spec.js` aussi.
- **Jamais joués à l'écran** : page fournisseur à jeton, borne, deux sociétés, PDF d'un bon fournisseur ouvert,
  flux entrepôt/négoce rendus mais non manipulés (dossiers 10/06 et 10/10).

Non couvert par cet inventaire : lecture des écrans Stock eux-mêmes (autres missions), essai en direct, exécution
de tests, relecture intégrale des 349 tâches cochées.
