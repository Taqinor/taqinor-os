# Critique des lots 7 (liste des devis) et 5 (éditeur), avant la revue en direct

Base `origin/l5-ventes/lot1` (c9dea308c9). Lot 7 : `origin/l5-ventes/lot7-liste-devis` (226984d71d). Lot 5 :
`origin/l5-ventes/lot5-editeur` (a37bdd5d59). Lecture seule ; essais faits sur des copies hors du dépôt.
« Exécuté » = lancé pendant cette critique. « Lu » = conclu à la lecture du code.

## Lot 7 : constats

**7-1. Après un geste sur une ligne, la ligne perd ses champs de liste (exécuté).**
`frontend/src/features/ventes/store/ventesSlice.js:418-423` (`devisPatched`) remplace la ligne par la réponse de
`GET devis/<id>/`. Les champs `ville`, `date_modification`, `vieux_brouillon`, `range_le`, `corrige_non_relu`,
`a_facturer`, `expire_bientot` n'existent que sur `DevisListeSerializer` (`serializers.py:1194`,
`serializers_onglets.py:17`), pas sur la fiche. `DevisList.jsx` appelle `rafraichirDevis` après chaque geste (lignes 626,
645, 777, 840, 866, 885, 1152). Essai avec le vrai slice et le vrai `ouEnEst` :

    AVANT {"texte":"Corrigé après envoi, pas relu depuis","alerte":true} Settat 2026-12-01T00:00:00Z
    APRES {"texte":"Pas d'ouverture vue","alerte":false} undefined undefined

Scénarios :
- Relancer un devis corrigé non relu : l'alerte disparaît et la ville aussi, alors que l'onglet compte toujours ce devis.
  Même effet sur « À facturer » et « Expire le ».
- Vue « Vieux brouillons » : menu puis « Étude bancable » (`DevisRow.jsx:398`) relit le devis (`DevisList.jsx:636-655`,
  `detail_partiel` toujours vrai) ; `vieux_brouillon` devient absent ; le filtre de `DevisList.jsx:932` retire la ligne
  et le panneau qu'on venait d'ouvrir. Le brouillon semble perdu (lu, suite directe de l'essai). Vaut aussi pour la vue des
  brouillons rangés et `range_le`.
- Même origine : `devisInsere` (`ventesSlice.js:426`) pour un lien `?devis=` hors de la page.
Les tests simulent le slice : aucun ne couvre ce cas.
Correction attendue : garder les champs de liste, ou les servir aussi sur la relecture d'une ligne.

**7-2. Trois gardes de CI échouent ; les trois passent sur lot1 (exécuté, clone avec `origin/main`).**
- `check_frontend_query_params.py` : « NON RÉSOLU ventesSlice.js:45 », envoi `ventesApi.js:74` (`getDevisOnglets`). Il
  manque la déclaration `// parametres-requete: …`. Lot 1 et lot 5 : OK.
- `check_test_placement.py` : `devisList/listeOngletsFiltres.test.jsx` est neuf sans « Nouveau fichier car : ».
- `codemap_fingerprint.py --check` : empreinte de structure périmée (attendue 3354aed3…, rangée a116d62f…). Le lot 5
  change aussi l'empreinte (22b8013f…) : à régénérer de nouveau après la fusion des deux.

**7-3. V-E-07 tenu en partie (lu).**
- `pages/crm/ClientDetailPanel.jsx:148` : « N devis » ouvre encore `?q=<nom>`. Deux clients homonymes : la liste montre
  les devis des deux, et le nombre du lien n'est pas celui de la liste. `?client=<id>` existe maintenant.
- `VentesCockpit.jsx:51-52` : « Devis en cours » et « Devis acceptés » ouvrent la liste entière, sans filtre.
- `Rapports.jsx:689` : « Brouillon » compte tous les brouillons, la liste ouverte cache les vieux : deux nombres.

**7-4. Une vue enregistrée n'efface pas le client filtré (lu).**
`devisList/useListeUrlEtat.js:120-131` (`appliquerVue`) ne remet à zéro ni `client` ni `equipe`, alors que son commentaire
promet « ce qu'elle ne nomme pas est remis à zéro » ; `DevisList.jsx:108-114` (`configurationVue`) ne les enregistre pas.
Depuis la liste d'un client, appliquer « Mes envoyés » ne montre que ce client, total compris. La puce du client reste
visible.

**7-5. Une taille de texte neuve sous 12 px (lu).**
`styles/devis/32-apercu-pdf-boards-ventes.css:298` : `0.66rem` (10,6 px) pour les étiquettes de la carte au téléphone.
V-B-03 (« aucune sous 12 px ») relève du lot 8, mais cette ligne est neuve dans le lot 7.

## Lot 7 : ce qui tient

- Aucun non-brouillon caché : `PredicatsDevis.sans_vieux_ni_ranges` = pas brouillon, ou récent et non rangé.
- Masquage demandé par le seul écran (`brouillons=recents`). Sans paramètre, la liste est celle d'avant : exports,
  assistant, fiche du lead et devis automatique ne perdent rien (lu, plus un test serveur dédié, non exécuté).
- La recherche par référence lève le masque.
- Ranger : brouillons seulement, réversible, dans la portée de l'utilisateur ; un id d'une autre société rend « Devis
  introuvable. » ; société jamais lue dans le corps.
- Nombres, total et lignes passent par le même `filter_queryset`.
- Migration `0166_lot7_devis_range_le` : ajout nullable, suit 0165, pas de doublon vu ; garde `check_migration_safety` OK.
- Aucun prix d'achat ni marge ajouté. Aucun fichier de plus de 2000 lignes n'a grossi.

| Critère | Verdict | Preuve |
|---|---|---|
| V-F-03 | tenu | un seul prédicat pour le nombre et les lignes ; l'écran perd la mention après un geste (7-1) |
| V-F-04 | tenu | caché, filtre, référence, rien supprimé ; voir 7-1 dans la vue des vieux |
| V-F-12 | en partie | filtre servi OK ; mention perdue après un geste (7-1) |
| V-E-07 | en partie | 7-3 |
| V-E-08 | tenu pour les devis | tri en base ; Encaissements et Relances sont aux lots 9 et 10 |
| V-E-09 | tenu | état dans l'URL ; réserve 7-4 |
| V-E-17 | tenu | total servi sur toute la vue, montants en attente dits |
| V-B-01 | non vérifié | demande une mesure sur six écrans |
| V-E-10 | non tenu (lot 8) | `DevisRow.jsx:489-605` : jusqu'à 5 boutons par ligne et un menu plat d'environ 25 entrées |
| V-B-03, V-B-04 | non tenus (lot 8) | 7-5 ; hauteur fixée à 5rem mais boutons et puces restent |
| V-B-07, V-B-10 | absents (lot 8) | pas d'aperçu de côté ni « 3 sur 27 » (D-VENTES-7), pas de ligne de vie |

La table des lots de la synthèse donne V-E-10, V-B-03, V-B-04, V-B-07 et V-B-10 au lot 8. Rien de cela n'est livré ici.

Écarts avec la maquette :
- une action par ligne dans la maquette, plusieurs boutons ici, dont « Générer facture » inactif avec sa phrase ;
- « Ranger » s'ouvre sans rien de coché, la maquette coche tout (« Ranger les 10 brouillons ») ;
- échéance : « Expire le 24/08 » sans les ouvertures, la maquette dit « Expire dans 6 jours, ouvert 5 fois ».

## Lot 5 : constats

**5-1. Création enregistrée à moitié, page rechargée : un second devis part (exécuté).**
`features/ventes/quote/hooks/usePersistanceDevis.js:846` : sur une réserve (devis créé, étude refusée), le brouillon local
reste sous la clé de création. Le devis créé (`setEditDevis`) et la clé d'idempotence ne vivent qu'en mémoire. Au
rechargement de la même adresse, le lot 5 remet la saisie seul, en création. Essai sur l'écran réel, lead 77, création
acceptée (id 900) puis étude refusée, page remontée :

    CLES ["taqinor:draft:devis:lead:77"]
    BANNIERE Votre saisie de 09:00 a été retrouvée sur cet appareil et remise en place.
    BOUTON [" Créer le devis"] LIGNES 14
    POST APRES RECHARGEMENT 1 {"idempotencyKey":"fe167ac4-…"}

Le lead porte alors deux devis, et rien à l'écran ne cite le premier. Avant le lot, il fallait cliquer « Reprendre » : le
risque existait, il devient le chemin par défaut. Le test existant « jamais un second » ne recharge pas la page.
Le même cas est à craindre quand la réponse de création est perdue en route (lu, non essayé).
Correction attendue : dès que le devis existe, passer le brouillon sous `devis:edit:<id>`, ou garder l'id et la clé avec.

**5-2. V-E-15 tenu en partie (lu).** Lignes de l'éditeur et Ctrl+S faits. « Chercher, encaisser sans souris » et « une
touche seule peut être coupée » ne sont pas dans cette branche ; la synthèse donne aussi V-E-15 au lot 11.

## Lot 5 : ce qui tient

- Aucun fichier serveur, `quote_engine/` ou calcul solaire dans le diff. `noValidate` en place (`DevisGenerator.jsx:1698`) ;
  aucun champ de saisie modifié ; aucun `type="number"` sans `step="any"` trouvé dans `generator/`.
- Écran toujours TTC. Marge toujours dans le rail interne, rien d'ajouté ailleurs.
- Saisie retrouvée contre version serveur plus récente : le brouillon porte `updated_at` ; s'il diffère il est ignoré et c'est
  dit ; l'enregistrement porte le jeton (409). Pas d'écrasement muet trouvé.
- Brouillon d'un autre compte : ni montré ni écrasé.

| Critère | Verdict | Preuve |
|---|---|---|
| V-E-11 | tenu | un seul bouton (`BarreActionsDevis.jsx`) ; e2e à 390, 1 024, 1 440 lu, non exécuté |
| V-E-12 | tenu | test 401 puis rechargement, passé ; réserve 5-1 |
| V-E-15 | en partie | 5-2 |
| V-E-18 | tenu | 3 clics réels plus l'envoi dans WhatsApp, 0 champ, même adresse ; test passé |

Écarts avec la maquette :
- la tête dit « Nouveau devis » ou la référence, pas le nom du client (`BarreActionsDevis.jsx:121`) ;
- « Voir le PDF » seulement dans la fiche du lead, sur un devis existant ;
- onglets Client / Lignes / Options / Conditions et bloc HT, TVA 10, TVA 20, TTC : non ajoutés par ce lot ;
- « Pas encore créé, saisie gardée à … » : dans le rail seulement, donc absent au téléphone.

## Tests

- Fichiers de test modifiés, exécutés : lot 7, 174 passés sur 174 ; lot 5, 132 sur 133. Le rouge (`DevisGeneratorPaybackMoteur`,
  « rejeu 25 ») échoue de la même façon sur lot1 avec les mêmes paquets installés (« Element type is invalid »,
  `BlocCalepinageDevis`) : pas dû au lot 5.
- Lot 5 : les tests agissent sur l'écran réel (401, rechargement, clavier) et tomberaient si le comportement partait.
- Lot 7, serveur : les tests comparent nombre et lignes, portée, autre société, tri sur plusieurs pages. Ils sont sérieux à
  la lecture, mais non exécutés (pas de base). Côté écran, ils simulent le slice, d'où le trou de 7-1.
- Aucun test affaibli vu : les e2e suivent le nouveau texte de recherche et le bouton « Filtres ».

## Gardes exécutées

| Garde | Lot 7 | Lot 5 |
|---|---|---|
| check_forme_code | OK | OK |
| check_api_contract | OK | non conclu (délai) |
| check_frontend_query_params | **échec** | OK |
| check_page_size_front | OK | OK |
| check_ownership | OK | OK |
| check_test_placement | **échec** | OK |
| codemap_fingerprint | **échec** | OK |
| check_duplicats_litteraux | OK | OK |
| check_migration_safety | OK | OK |

## Non vérifié

Tests serveur, import-linter, `check_api_shapes` (délai dépassé), schéma OpenAPI, e2e, vrai navigateur, contrastes, thème
sombre, hauteurs mesurées, CI des deux branches, fusion des deux lots ensemble.

## FACULTATIF

- « Acceptés à facturer » ne compte qu'à partir de 7 jours après l'accord, sans le dire.
- Les cartes de synthèse comptent les vieux brouillons que la liste cache.
- Un brouillon local n'a pas d'âge maximal : une saisie de plusieurs semaines revient avec ses anciens prix, bandeau daté.
- `devis:new` laissé en route revient au prochain « Nouveau devis », même pour un autre client.
- « Refuser » dit encore « motif obligatoire » (`DevisRow.jsx`), contre D-VENTES-5, d'un autre lot.
