# V1 — Vérification contre le code de huit constats sur le serveur du Stock

**Méthode.** Lecture du code (`backend/django_core`, noté `B/` ; `frontend/src`, noté `F/`), puis exécution sans Docker.

- **Tests existants** : 105 tests joués, 105 verts (11 modules : quantité appliquée, comptage cyclique, ATP, sortie par emplacement, en commande, envoi BCF, réservation, FG324, déjà-sorti, balai des permissions, méthode de réservation).
- **Sonde** : un script temporaire hors dépôt rejoue chaque scénario par l'API. Les lignes « Sonde » ci-dessous sont ses sorties.
- **Limite** : base Postgres locale au schéma construit depuis les modèles, sans rejouer les migrations (colonnes « vector » de la GED remplacées par du texte). Les écrans ont été lus, pas exécutés dans un navigateur.
- Code du produit identique entre `26e46f113` et `9087b9462` (`git diff --stat` vide sur `backend`, `frontend`, `apps`).

| N° | Constat | Verdict |
|---|---|---|
| 1 | Inventaire contre le total, pas le lieu | CONFIRMÉ |
| 2 | Sortie manuelle ne solde pas la réservation | CONFIRMÉ |
| 3 | Une seule quantité, pas de reste par lieu | PARTIEL |
| 4 | 80 pour 72 ramené à 72 sans message | PARTIEL |
| 5 | « Envoyer au fournisseur » n'envoie rien | PARTIEL |
| 6 | « Disponible » de quatre façons | CONFIRMÉ (il y en a davantage) |
| 7 | Libérer / réserver un article | PARTIEL |
| 8 | Magasinier et droits du Technicien | PARTIEL (trois sous-points RÉFUTÉS) |

---

## 1. Inventaire : écart contre le total — CONFIRMÉ

**Preuve**
- `B/apps/stock/services.py:3182` `theorique_a_la_saisie` : renvoie `quantite_stock` du produit, sans paramètre de lieu.
- `B/apps/stock/services.py:3151` `appliquer_ecart_inventaire` : `avant = produit.quantite_stock` ; `apres = avant + ecart` ; mouvement AJUSTEMENT sans emplacement.
- `B/apps/installations/views/comptage.py:110` : `quantite_theorique=getattr(produit, 'quantite_stock', 0)`.
- La session de comptage cyclique porte bien un champ `emplacement`, mais il ne sert qu'au filtre et au contrôle de société (l.54-66), jamais au calcul. `InventaireSession` (`B/apps/stock/models.py:1911-1945`) n'a aucun lieu.

**Sonde** : 148 au total, dont 136 au dépôt et 12 dans la camionnette.

| Geste | Théorique | Écart | Après validation |
|---|---|---|---|
| Comptage cyclique du dépôt, 136 comptés (juste) | 148 | −12 | total 136, dépôt 124, camionnette 12 |
| Session d'inventaire, camionnette, 12 comptés (juste) | 148 | **−136** | **total 12**, dépôt 0, camionnette 12 |

**Test existant** : `test_astk_comptage_cyclique.py` et `tests_fg324_comptage.py:90` vérifient l'écart contre le total. Aucun test trouvé avec deux lieux.

**À savoir aussi** : la saisie du comptage cyclique est ouverte au Technicien (sonde : création 201) ; seule sa clôture (`terminer`) et toute la session d'inventaire sont réservées à l'administrateur. « Tout est réservé à l'administrateur » (A1-inventaire) est donc inexact.

**Conséquence** : ne pas dessiner « compter ce lieu » sans correction du serveur ; d'ici là, l'écran doit demander le total de tous les lieux et le dire.

## 2. Sortie manuelle pour un chantier — CONFIRMÉ

**Preuve**
- `B/apps/stock/views/mouvement.py:218` `perform_create` : appelle seulement `record_stock_movement` ; la référence est un texte libre ; ni chantier, ni lieu, ni solde de réservation. Le contrôle « Stock insuffisant » porte sur le total et la quarantaine, jamais sur le réservé.
- `F/pages/stock/MouvementsPage.jsx` (formulaire vers l.474-560) : ni chantier ni lieu.
- `B/apps/installations/services.py:1326` `consume_reservations` : ressort la quantité réservée entière au passage à « Installé ».

**Sonde** : stock 20, chantier qui réserve 10.

| Étape | Stock | Réservé | Disponible |
|---|---|---|---|
| Départ | 20 | 10 | 10 |
| Sortie manuelle de 10 | 10 | 10 | **0** |
| Chantier « Installé » | **0** | soldé | 0 |

Deux mouvements SORTIE de 10 sous la même référence `CHT-…` : 20 sortis pour 10 posés.

**Nuance** : si la référence saisie est exactement celle d'un chantier né d'un devis, la sortie est reconnue au prochain recalcul de la réservation (`services.py:1194` et `:1221`). Sonde : après un appel à `reserver-stock`, le réservé passe à 0 et « Installé » ne ressort rien. Mais aucun écran n'appelle cette route, et rien ne se fait au moment de la sortie.

**Test existant** : aucun trouvé sur la sortie manuelle. `tests_acht_deja_sorti.py` couvre la consommation terrain, qui solde correctement.

**Conséquence** : l'écran de sortie doit faire choisir le chantier dans une liste, et le serveur doit solder la réservation dans la même opération ; à défaut, renvoyer vers la consommation du chantier.

## 3. Une seule quantité, pas de reste par lieu — PARTIEL

**Exact** : `Produit.quantite_stock` est la seule quantité totale, par article et par société.

**Inexact** : un reste par lieu existe et il est déjà servi (`stock_par_emplacement`, liste des produits, `B/apps/stock/serializers.py:1206`).

| Donnée | Où | Nature |
|---|---|---|
| Lieux autres que le dépôt | `StockEmplacement.quantite` | enregistrée |
| Dépôt principal | `B/apps/stock/services.py:339` `stock_breakdown_map` | **calculée** : total − autres − transit, jamais sous 0 |
| Transit | même fonction | calculée |
| Casiers, lots, séries | `BinAffectation`, `LotEntrepot`, `SerieEntrepot` | registres à part |

**Fiabilité** : juste tant que l'on passe par les transferts, la réception vers un lieu, la consommation terrain (sortie de la camionnette) ou l'assemblage. Faux après une sortie manuelle, un passage à « Installé » ou un inventaire, qui ne touchent que le total.

**Sonde** : 20 au total (dépôt 12, camionnette 8). Sortie manuelle de 15 : total **5**, mais camionnette toujours **8** ; le dépôt, à 0, disparaît de la réponse. La somme des lieux dépasse le total, sans alerte.

**Test existant** : `test_ystck3_sortie_emplacement.py`, `test_emplacements.py`. Aucun trouvé sur cette incohérence.

**Conséquence** : le reste par lieu peut être affiché, avec la mention « calculé » pour le dépôt et une alerte quand la somme des lieux dépasse le total.

## 4. Réception de 80 pour 72 — PARTIEL

**Serveur : exact.**
- `B/apps/stock/services.py:1650` et `B/apps/stock/views/bon_commande_fournisseur.py:800` : `qte = min(qte, … quantite_restante)`.
- Sonde : par `recevoir`, 200, reçu 72, stock 72, aucun avertissement. Par réception puis `confirmer`, 201 puis 200, stock 72, aucun avertissement.

**Inexact pour les écrans actuels** : ce sont eux qui réduisent, avant l'envoi. `F/features/stock/procurement.js:48` et `F/pages/stock/ReceptionsFournisseur.jsx:133` font `Math.min(saisie, reste)`. 80 tapé, 72 envoyé : **le serveur ne voit jamais 80**, et le surplus n'est enregistré nulle part.

**À savoir aussi**
- Par l'API, la réception garde les deux nombres : `quantite` 80 et `quantite_appliquee` 72. Mais la réponse de `confirmer` rend `quantite_appliquee` **vide** ; il faut relire la réception pour obtenir 72 (sonde : `80 None`, puis `80 72`).
- Refus qui existent déjà : reste nul, autre réception en brouillon sur la même ligne, trop de numéros de série.

**Test existant** : `test_astk_quantite_appliquee.py:124` `test_sur_livraison_plafonnee_et_persistee` (vert).

**Conséquence** : le nouvel écran doit arrêter de réduire en silence, dire « 80 comptés, 72 attendus, 8 en trop », et relire la réception après confirmation.

## 5. « Envoyer au fournisseur » — PARTIEL

Il y a trois boutons, avec trois effets différents (`B/apps/stock/views/bon_commande_fournisseur.py`).

| Bouton | Envoi réel | Statut après | Sonde |
|---|---|---|---|
| « Envoyer au fournisseur » (`envoyer`, l.519) | **aucun** | envoyé | 200, envoyé |
| « Envoyer par WhatsApp » (`whatsapp`, l.169) | aucun : renvoie un lien à ouvrir | envoyé **tout de suite** | 200, envoyé, lien rendu |
| « Envoyer par email » (`envoyer_email`, l.226) | **oui**, PDF joint | envoyé seulement si l'e-mail part | sans clé d'envoi : 502, reste brouillon |

Donc exact pour les deux premiers, faux pour l'e-mail. L'info-bulle du premier bouton l'avoue : « Marque le BCF « envoyé » (sans email/WhatsApp) » (`F/pages/stock/BonsCommandeFournisseur.jsx:1222`).

**Test existant** : `test_qs3_bcf_send.py:82, 124, 139, 152` (verts).

**Non établi** : si la clé d'envoi est posée en production ; à lever par un e-mail réel ou la lecture des réglages de production.

**Conséquence** : nommer le premier geste « Marquer comme envoyée », garder « Envoyer par e-mail » comme vrai envoi, et demander « Le message est-il parti ? » après WhatsApp.

## 6. « Disponible » calculé différemment — CONFIRMÉ

| Où | Formule |
|---|---|
| Liste, `quantite_disponible` (`B/apps/stock/serializers.py:981`) | stock − réservé − quarantaine (peut être négatif) |
| Alerte sur le disponible (`serializers.py:1186`, `services.py:2480`) | stock − réservé ≤ seuil, **sans** la quarantaine |
| Alerte historique `is_low_stock` (`serializers.py:1181`) et notification de seuil (`services.py:3102`) | stock **brut** ≤ seuil |
| `atp_produit` (`B/apps/stock/selectors_negoce.py:61`) | stock − réservé − quarantaine, jamais sous 0 |
| `forecast_produit` (`services.py:6238`) | `disponible` = stock **brut** ; solde projeté = stock + en commande − réservé |

**Sonde**

| Cas | Liste | Alerte sur le disponible | ATP | Prévisionnel | Solde projeté |
|---|---|---|---|---|---|
| Stock 20, réservé 12, quarantaine 5, seuil 5, brouillon 10 | **3** | non (calculée sur 8) | 3 | **20** | 18 |
| Stock 10, réservé 12, seuil 5 | **−2** | oui | **0** | **10** | −2 |

Premier cas : 3 disponibles pour un seuil de 5, et aucune alerte.

**Commandes en BROUILLON : oui, elles comptent dans « en commande »** (`B/apps/stock/selectors.py:687`, `:711`, `:744` : BROUILLON et ENVOYE).
- Où : liste des produits (sonde : 10 en commande avec un seul brouillon), prévisionnel (alors que son texte dit « envoyés »), calculs de réapprovisionnement.
- `atp_produit` ne les lit que si le fournisseur a confirmé une date.
- Exception : le besoin matériel d'un chantier sépare `en_commande` et `en_commande_brouillon` (`services.py:2579-2624`).

**Test existant** : `test_astk_atp_disponible.py`, `test_zpur10_produit_en_commande.py:80` (verts). Aucun trouvé qui compare liste et alerte avec une quarantaine.

**Conséquence** : un seul « disponible » (stock − réservé − quarantaine) partout, alerte comprise, et « en commande » séparé en « envoyé » et « brouillon ».

## 7. Libérer et réserver un article — PARTIEL

**Exact**
- `release_reservations` (`B/apps/installations/services.py:1397`) sait se limiter à un produit, mais aucune route ne l'ouvre (sonde : liste complète des routes contenant « reserv » ou « liber »).
- `reserver-stock` (`B/apps/installations/views/installation.py:1662`) prend toute la nomenclature du chantier, sans corps. Aucun écran ne l'appelle.

**Inexact**
- La libération se produit déjà, comme effet d'autres gestes : annuler ou clôturer un chantier, annuler un bon de commande, dés-accepter un devis, valider une consommation.
- `reserver-stock` n'est pas limité aux seuls « responsable ou administrateur » au sens courant : **le Technicien passe** (sonde : 200).

**Piège** : la route `series-entrepot/{id}/reserver/` existe et répond 200, mais ne change que le statut de la fiche. Sonde : disponible inchangé (10 avant, 10 après). Son jumeau `sortir` ne retire rien du stock (20 après).

**Test existant** : `tests_zstk11_methode_reservation_stock.py`, `tests_reservation.py` (verts).

**Conséquence** : « Libérer » et « Réserver cet article » demandent deux routes nouvelles ; ne pas les brancher sur les routes de séries.

## 8. Magasinier et droits du Technicien — PARTIEL

**Exact** : aucun rôle « Magasinier » livré (`B/apps/roles/permissions_registre.py`, `CANONICAL_SYSTEM_ROLES`). Un rôle personnalisé peut être créé.

**Sonde, avec les rôles livrés**

| Geste | Technicien | Technicien responsable | Responsable | Administrateur |
|---|---|---|---|---|
| Recevoir une commande | **403** | 200 | **403** | 200 |
| Créer puis valider un retour de matériel | 201 / 200 | oui | oui | oui |
| Enregistrer un n° de série (entrepôt) | 201 | 201 | 201 | 201 |
| Terminer un bon de prélèvement | 200 | 200 | 200 | 200 |
| Valider la consommation d'une intervention | 200 | 200 | 200 | 200 |
| Sortie manuelle | 201 | 201 | 201 | 201 |
| Rapports de réappro (3 routes) | 403 | 403 | 403 | 200 |
| Créer une session d'inventaire | 403 | 403 | 403 | 201 |
| Annuler un chantier (libère le réservé) | 403 | 200 | 200 | 200 |

- **Recevoir** : constat VRAI pour le Technicien. Le code exigé est `achats_receptionner` (`B/apps/stock/views/reception_fournisseur.py:104`). Le rôle Responsable est refusé aussi.
- **Rendre du matériel, enregistrer une série, terminer une sortie** : RÉFUTÉ. La garde `IsResponsableOrAdmin` laisse passer tout rôle qui porte un droit d'écriture du module, ce qui est le cas du Technicien. Il relève aussi les séries sur son intervention (`ajouter-serial`, sonde : 201, écran existant).
- **Ce qui manque est l'écran, pas le droit** : aucun écran n'utilise les retours de matériel, les séries d'entrepôt ni les bons de prélèvement (les bons ont seulement leurs appels dans `F/api/installationsApi.js:453-461`).
- **Piège** : « terminer » un bon de prélèvement ne change que son statut (`B/apps/installations/views/picklist.py:97`) : 0 mouvement de stock (sonde). La vraie sortie de chantier est la consommation validée, ou « Installé ».
- **Rapports de réappro** : VRAI pour ces trois routes. Exceptions, par lecture : le réappro des casiers (`B/apps/stock/views/reappro_casier.py:161`, garde plus large) ; et `quantite_suggeree` est lisible par le Technicien sur la fiche produit (sonde).

**Test existant** : `tests_acht79_balai_permissions.py`, `tests_fg324_comptage.py:191` (verts).

**Conséquence** : dessiner retours, séries et prélèvement pour le Technicien sans nouveau droit ; pour la réception, décider d'abord si on lui donne `achats_receptionner`.

---

## Non couvert

- Navigateur : aucun écran exécuté.
- Rôles modifiés dans la société réelle : la sonde utilise les rôles tels que livrés.
- Clé d'envoi d'e-mail en production.
