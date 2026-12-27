PAS PRÊT

# Lot 90, cloud A (serveur) : rapport

Branche `lot90/cloud-a-serveur`, tirée de `origin/main` 11dee73e6c.

## À lire d'abord

- **Chiffres vus par un client qui changent avec les réponses du 27/12/2026. Aucun devis envoyé ou signé ne bouge.**
  - **12 barres mensuelles (D-ACAL-384)** : devis résidentiel sans pose simulée, brouillon ou envoyé après la mise en service. Sur mon devis d'essai, janvier passe de 832 à 1 026 kWh ; l'année ne
    bouge pas (15 563 kWh).
  - **Eau d'un brouillon de pompage (D-ACAL-386)** : le m³/jour suit les pans dessinés. Devis d'essai, météo simulée : 143,5 m³/jour à 20° sud, 87,3 à 35°, 57,1 à 45°.
  - **Ligne en double (D-ACAL-387)** : à la révision, l'ancienne ligne sans rôle est retirée, donc le total de la V2 baisse de son prix. La réponse nomme la ligne et son prix.
  - **Nettoyage vendu sous l'article « Installation » (C19)** : il garde son prix quand le nombre de panneaux change (350 HT dans l'essai), au lieu de prendre le barème de la pose (5 000 HT).
- **Une question reste pour le fondateur, elle change des prix** : dans une variante, toutes les structures et le kit de fixation doivent-ils suivre le nombre de panneaux (C21) ? Je recommande oui.
- **A34, A37, A39, A40, `acal.spec.js` et C13 sont passés à cloud B** (décision de l'orchestrateur) : je n'y touche pas.
- **Rouge de la PR #1770 (budget de requêtes, devis commerciaux et industriels) : corrigé par 7ef793c07a..a85cde6ebc.** C8
  demandait la date de mise en service à la base pour chaque devis de la liste, même sans prestation. Elle n'est plus lue que
  si l'ancienne et la nouvelle règle se contredisent. Rejoué : `test_yopsb13_devis_query_budget`, 10 tests, OK, fichier non
  modifié ; avant : `27 != 51`.
- **Rouge `api-fuzz-pr (1)`, `POST devis/{id}/dupliquer-variante/` : corrigé ; le 500 existe déjà sur `origin/main`.** Rejoué sur
  les deux codes, base semée comme la CI (`seed_demo`, `seed_catalogue`) : sur les devis semés, 201 ; dès qu'une ligne n'a pas de quantité
  (titre, note, quantité vide) et que le devis s'ajuste ligne par ligne, 500 sur `main` comme ici (`TypeError` dans
  `lignes.porter_quantite`). Le lot n'y est pour rien. Le journal du serveur de la CI n'a pas pu être lu (hôte fermé ici) : c'est le seul 500 trouvé
  parmi 137 états essayés avec le corps du fuzz. Après : la ligne sans quantité est recopiée telle quelle, 201. Test :
  `ventes/tests/test_qj15_variants.py::TestDupliquerVariante::test_lot90_une_ligne_sans_quantite_se_recopie_telle_quelle`, rouge sans
  le correctif. Aucune exception ajoutée au fuzz.
- **A65, un chiffre change sur les nouveaux devis** : un panneau dont la ligne porte un autre nom (« Entretien inclus ») compte dans l'étude commerciale et
  industrielle, 18 panneaux au lieu de 0 dans mon cas d'essai. « Structure de montage pour panneaux » prend sa quantité de la règle des structures quand le nombre de
  panneaux change : 10 pour 10 panneaux au sol, au lieu de rester à 3. Un devis déjà envoyé garde ses chiffres.
- **A66** : l'écran de la liste faisait 24 lectures complètes de simulation pour afficher 24 vignettes. Corrigé.
- **C16, un vrai défaut de contenu, corrigé** : « Nettoyage des panneaux » créé avant C8, vendu sous l'article « Installation » et
  jamais retouché, était retiré de la V2 à la révision. Il y reste. Seules des versions neuves changent.
- **C17 et A60, tranché le 27/12/2026** : un onduleur ou une batterie ajoutés à la main à un devis de pompage sont acceptés avec un
  avertissement, jamais refusés (réponse « Garder l'avertissement » reçue dans cette session). C'est ce qui est construit. Aucun prix,
  total ou document ne change.
- **A58, un document change** : le rapport d'étude PDF gagne une phrase quand un devis a été envoyé (production retenue, source).
  Aucun chiffre existant ne bouge.
- **A50 : ma coupure C8 fuyait sur des devis déjà envoyés. Corrigé, rien n'avait été mis en ligne.** Détail en A50.
- **A49 et A51 : ACAL440 n'est pas tenue sur ma pile** : médianes 224, 240, 232 puis 208 ms machine au repos, pour 200 ms. Mais le même
  geste sur 12 modules y prend déjà 176 ms : la mesure dépend surtout de la machine. Réécriture proposée en A51.
- **C8, chiffre client faux, déjà vrai sur `origin/main`** (test rouge joué sur 133d81852c : 20 panneaux comptés pour 18
  vendus). Après : un devis qui vend 18 panneaux et un nettoyage × 2 imprime 18 panneaux et 9,9 kWc, avant 20 et 11.
  Changent : les brouillons et les devis envoyés après la mise en service. Un devis déjà envoyé garde ses chiffres.
- **Question sur les 12 barres (A41, C12) : répondue le 27/12/2026, « suivre l'étude » (D-ACAL-384).** Construite, voir la première puce.
- **Rouge `bandit` de la PR #1770 : corrigé par 44bb8de994.** Deux B608, pas un : la requête de `lecture_liste.py` et une
  requête de mon test `test_calx390_budgets_requetes.py`. La première est écrite en toutes lettres, seuls la société et
  les identifiants sont liés ; la seconde passe par l'ORM. B310 de `pvgis_profils.py` : c'est l'ancien appel, déplacé ;
  la baseline le reconnaît toujours (il n'apparaît pas quand bandit est lancé depuis la racine avec `-b`). Joué :
  `bandit -r backend/django_core -ll -b .bandit.baseline`, code 0 ; semgrep, règles maison, sur les fichiers changés,
  code 0. **Pas joué** : le pack public `p/django` (semgrep.dev fermé ici). Ni baseline ni `nosec` touchés.
- **Un chiffre servi au client change (A4)** : les barres mensuelles de la page client et du PDF résidentiel. Exemple
  recalculé sur la pose d'essai du test, 12 668 kWh par an (total inchangé), en kWh de janvier à décembre :
  avant 678, 781, 1076, 1253, 1414, 1449, 1449, 1300, 1105, 900, 661, 602 ;
  après 686, 781, 1052, 1190, 1359, 1415, 1462, 1365, 1120, 926, 706, 606. L'écart dépend du toit et du lieu. Concernés : devis résidentiels de niveau de règles 15 ou
  plus dont la base de production porte douze mois, **brouillons et devis envoyés après la mise en service seulement**
  (C2). Un devis envoyé ou signé avant garde ses 12 barres et l'empreinte de son PDF au bit près.
- **Deux autres valeurs servies changent, sur les nouvelles créations et resynchronisations seulement.** A13 : la toiture
  d'un devis dont la pose est un champ au sol disait « Zone 2, Nord, 0 panneau, 0 kWc » ; elle dit la vraie pose (cas
  d'essai : 28 panneaux, 20,02 kWc, Sud). A14 : le ratio DC/AC d'un devis à plusieurs onduleurs passe de 14,59 à 0,97
  (verdict conforme). Les données rangées des devis envoyés ou signés ne sont pas touchées.
- **C7, C15 et C18 sont remplacés par la réponse du fondateur (D-ACAL-387)** : à la révision, la ligne qui fait double est retirée et la réponse le dit.
- **A15 est répondu (D-ACAL-386)** : l'eau d'un brouillon suit les pans dessinés. Construit.
- **Deux règles se contredisent sur ce point, à trancher par l'orchestrateur** : ACAL999 dit « devis déjà envoyés :
  inchangés », D-ACAL-181 (05/12/2026) dit que toute correction touche aussi les devis envoyés, sans nouvelle coupure.
  J'ai suivi la plus stricte, celle de la commande C2, avec le mécanisme déjà en place (clé posée au premier démarrage).
  Pour appliquer D-ACAL-181 : une ligne, `regles_calcul.barres_de_la_pose_ouvertes`.
- **Une désignation de ligne change (A9)** : seulement pour une composition neuve, et seulement si la fiche de l'article
  porte sa tension. Les articles semés par `seed_catalogue` n'en portent pas : sans saisie en Stock, rien ne change.
- **Une migration (A8)** : `calepinage/0046`, une colonne et la réécriture de textes, réversible.
- **Deux clauses d'A6 contestées**, et **rien à corriger pour A3 et A7** : raisons ci-dessous.
- **Pour cloud B (A2)** : `reviser` rend une clé `revision` (forme plus bas) et peut répondre 409 `calepinage_occupe`.

**Limite de l'environnement** : base PostgreSQL locale dont les tables viennent des modèles, sans rejouer les
migrations. Les tests Django cités ont tourné là ; la CI reste le juge.

**Échecs dus à l'environnement** : pas de MinIO ici (port 9000). `test_cal206_feu_vert` échoue donc à l'envoi d'une photo de
visite, et `test_acal_remise_document` n'a pas fini en 105 s. À lire en CI.

## Pour cloud B

### Relecture du code serveur de cloud B (A53)

Lus : 74bc71fc15 (B1), a4cb049155 (B3), 5f43f77a24 (B46), 037a9de1d0 (B48). Rien modifié chez lui.

- **À corriger, prouvé par un essai** : `calepinage/services/arbitrage_devis.py::_refuser_l_hybride_sans_batterie`. Devis avec un
  onduleur réseau et une batterie au prix tapé à la main, l'onduleur aussi en écart. Choix `{onduleur: devis, batterie:
  calepinage}` : réponse 200, alors que la mise à jour gardera la batterie et que la question reviendra. Le même devis avec
  `{onduleur: calepinage, batterie: calepinage}` répond bien 409. Cause : dès que l'onduleur est dans la question, la première
  branche est prise, `nom` vaut `None` pour un onduleur réseau, et `_batterie_non_retiree` n'est jamais appelée. Il manque le
  test de cette combinaison.
- **Tenu** : société toujours filtrée (`get_object`, `_devis_lie_actif`, `get_produit_scoped`, `suivre_le_calepinage`) ; seul un
  brouillon est arbitré (`_brouillon_a_arbitrer`), l'écriture au devis relit le statut sous verrou ; `arbitrer` est dans une
  transaction ; aucun prix d'achat servi ; les tests passent par l'API (33 rejoués à sa tête, OK).
- **Facultatif** : `_batterie_saisie_a_la_main` recopie la règle de ventes (`_est_au_prix_catalogue`, `_quantite_verrouillee`) au
  lieu d'appeler un sélecteur ; le calepinage n'est pas verrouillé entre la lecture du jeton et l'écriture (deux choix
  simultanés : le dernier gagne) ; `pompe_gardee` n'est pas lié aux deux produits, à la différence du variateur.

### Règle des prestations : à recopier dans `calc/classification.js` (A61)

La règle serveur a changé. Tant que l'écran garde l'ancienne, « Panneau solaire bifacial sans maintenance » est un panneau au serveur et
pas à l'écran. Remplacer `isPrestation` par ce bloc (`ENTRETIEN_RE` et `POSE_RE` ne changent pas) :

```js
// « sans maintenance », « sans pose » : le travail est nié, il n'est pas vendu.
const TRAVAIL_NIE_RE = new RegExp(`\\bsans\\s+(?:aucune?\\s+)?(?:${ENTRETIEN_RE.source}|${POSE_RE.source})`, 'g')
// Un kit vendu par sa puissance : « Kit installation solaire 3 kWc : 6 panneaux ».
const KIT_KWC_RE = /\bkit\b.*\d\s*kwc\b/
export const isPrestation = (nom) => {
  const n = _norm(nom).replace(TRAVAIL_NIE_RE, ' ')
  const entretien = n.search(ENTRETIEN_RE)
  const travail = entretien >= 0 ? entretien
    : (WATT_RE.test(n) || KIT_KWC_RE.test(n) ? -1 : n.search(POSE_RE))
  if (travail < 0) return false
  const avant = n.slice(0, travail)
  return !avant.includes('fourniture') && !(_ditPanneau(avant) && !isPrestation(avant))
}
```

Joué ici avec node sur une copie : 830 noms (les 810 textes du catalogue de semis, puis ceux du test A61), même réponse que le serveur sur tous.

### Avertissement d'un onduleur ou d'une batterie sur un pompage (A60)

`POST devis/{id}/replace-lines/` (200) et `POST devis/atomic/` (201) servent `alertes`, toujours présente, `[]` quand il n'y a rien à dire :

```json
{"alertes": [{"code": "pompage_onduleur_ou_batterie",
              "message": "« Onduleur réseau 10 kW » : un pompage solaire fonctionne sans onduleur ni batterie. La ligne est enregistrée telle quelle ; retirez-la si elle n'était pas voulue."}]}
```

Une entrée par ligne, à chaque enregistrement tant que la ligne reste. Lu dans `usePersistanceDevis.js`, pas joué à l'écran :
- **modification** : déjà affichée (l.554), mais sous le titre « 1 ajustement à l'enregistrement », qui ne convient pas : rien n'a été
  ajusté. Reconnaître le `code` et titrer autrement.
- **création** : `alertes` est neuve dans cette réponse ; il reste à la lire comme pour la modification.

### Carte « Quel matériel garder ? » d'un pompage (A59)

Rien ne manque au serveur. `GET calepinages/{id}/ecarts-devis/` rend, pour un pompage :

```json
{"ecarts": [{"element": "pompe", "libelle": "Pompe",
             "devis": {"produit": 1, "designation": "Pompe 5,5 kW", "quantite": 1, "marque": null, "puissance_kw": null, "capacite_kwh": null},
             "calepinage": {"produit": 2, "designation": "Pompe 7,5 kW", "quantite": null, "marque": null, "puissance_kw": null, "capacite_kwh": null},
             "reprise_possible": true, "geste": "…", "choisi": null},
            {"element": "variateur", "…": "même forme"}],
 "devis": {"id": 1, "reference": "…"}, "phrase": "…", "jeton": "…", "onduleur_du_devis": null, "motif": null}
```

Valeurs d'illustration ; l'exemple tenu par un test est `exemple_pompage` de `contract_samples/calepinage_ecarts_devis.json`. `devis` est l'ancien
matériel, `calepinage` le nouveau. `EcartsDevis.jsx` connaît déjà le variateur.

### Rôle rangé « panneau » sur une prestation (C16)

`calc/classification.js::_roleDeLigne` lit `role_devis` de la ligne avant tout. Un brouillon créé avant C8 porte encore
`role_devis: 'panneau'` sur « Nettoyage des panneaux » : rouvert dans le générateur, il compterait la prestation comme un panneau
(lu dans le code, pas joué). Même règle que le serveur (`domain/classe_ligne.py::role_range`) : ce rôle-là ne compte pas.
`lignesEcran.js` renvoie ensuite ce rôle au serveur, qui l'ignore.

- **C8, règle de la prestation, version finale (A50)** : la seule source est `core/product_roles.py::est_prestation`. Un mot
  d'entretien fait une prestation, sauf écrit après un panneau au wattage lisible (« Module Jinko 550 W garantie maintenance »
  est un panneau). Un mot de pose ou de transport fait une prestation, sauf wattage lisible, panneau écrit avant (« Panneau
  solaire (pose comprise) ») ou « fourniture » écrit avant (« Fourniture et pose de panneaux »). `classifyProduct` : une
  prestation n'est jamais une batterie, même si son nom en cite une (« Pose panneaux + batterie » : installation).
- **C8, `frontend/src/features/ventes/calc/classification.js::isPanel` (l. 84)** : à aligner sur `core/product_roles.py`
  (`est_prestation`) et `solar_classification.is_panel`. Règle : (1) nom du produit = prestation : jamais un panneau ; (2) nom
  du produit = panneau : panneau, quoi que dise la ligne ; (3) sinon, une désignation de prestation n'est pas un panneau.
  Prestation : `nettoyage|lavage|entretien|maintenance|dépannage|visite|main d'œuvre`, sauf écrit après « panneau » avec un
  wattage lisible ; ou `\bpose\b|installation|montage|dépose|transport|livraison|manutention|mise en service` sans wattage et sans « panneau » écrit avant.
  Je n'ai pas ajouté de cas à `classification_lignes.json` : le test de parité de l'écran serait rouge avant son alignement.
  Cas à y mettre avec le correctif : « Nettoyage des panneaux, 1re année » sur « Installation » : pas un panneau ;
  « Fourniture et pose panneaux 710 W » : panneau.
- **C11, `ChangementsVersion.jsx`** : `revision.lignes_changees[]` porte aussi `prix_avant` et `prix_apres` (texte, prix
  unitaire HT remise de ligne déduite ; `null` si la ligne n'existe pas de ce côté ; « 10.00 / 12.00 » si plusieurs prix).
  `avant` égal à `apres` veut dire : seul le prix change, l'écran ne doit pas écrire deux fois la même quantité. Et
  `revision.total_ttc_avant` / `total_ttc_apres` (texte, « 43800.00 », option recommandée d'un devis à deux options).
- **C13, `calepinage/services/arbitrage_devis.py::arbitrer`** (cause lue, pas rejouée) : le choix « Calepinage : Aucune »
  écrit le scénario « sans » dans le calepinage (`_choisir_sans_batterie`) et marque l'article à suivre ; il ne retire aucune
  ligne. C'est la mise à jour qui suit qui doit la retirer. À vérifier là : `resynchronisation._batterie_a_retirer` n'enlève
  qu'une batterie au prix du catalogue, sans quantité tapée, et si la fiche du lead demande « sans » ; un choix explicite du
  vendeur devrait passer outre ces trois conditions, et la réponse nommer les lignes retirées.
- **A38, `frontend/e2e/acceptation/acal.spec.js`** (pas dans ta liste ; voir la question en tête) : deux corrections à la section A38.
- **A31, `acal10.spec.js`** : le helper `enregistrer` (l. 298) attend que le bouton redevienne actif après l'enregistrement ;
  il disparaît (« Enregistré à … »). Et `#rp9-layout-toggle` est caché en mode Guidé.
- **A30** : `studio:68,92`, `mesures-ecran:1031` et les quatre rouges de `calepinage_tactile.spec.js` (détail à la section A30).
- **A17** : « Bloqué : Terre et protections » vient seulement de l'écran, `documents/ColonneDocuments.jsx:127`
  (`etatSelonLesControles`) : le premier contrôle bloquant de « Prêt à envoyer ? » est écrit sur toute carte prête. Le
  serveur ne refuse aucun téléchargement pour ce motif. La carte doit lire `disponible` et `motif_indisponible` de
  `GET sorties/` ; le contrôle reste un avertissement (« À régler avant l'envoi : … »), pas « Bloqué ».
- **A13** : nouvelle clé `etude_params.toiture.pans[].kind`, valeurs `sol`, `ombriere`, `facade` ; absente sur un pan de toit.
- **A2** : le champ reste `revision.lignes_changees`.
- **C7** : `revision.non_appliquees[]` garde sa forme `{champ, raison}`. Une ligne douteuse y arrive avec `champ: 'composition'` et
  `raison: « <ligne> : gardée, à vérifier : peut faire double avec « <ligne décidée> » »`. L'écran doit montrer cette liste
  après « Réviser » comme après « Mettre à jour » (`BandeauConception.jsx` la lit déjà ; je n'ai pas vérifié l'autre).
- **A21** : `GET resultat/`, `suppose[]`, nouvelle entrée `{code: 'puissance_module_surface', libelle, valeur, champ, cible}` par
  champ au sol ou ombrière dont la puissance du module est vide ; `cible` = `{onglet: 'terrain', champ: 'cal-terrain-puissanceWc'}`
  (ou `ombriere` ; `null` pour une façade). « Ce que ce résultat suppose » la reçoit sans changement. L'en-tête
  (`atelier/coque/projet.js:101`) écrit toujours le kWc seul : à lui d'ajouter « supposé » quand cette entrée est là.
- **A20** : le contrôle « Matériel électrique désigné » peut dire « Désigné, absent du catalogue de vente » (`a_regler`).

## Rouges de la PR #1770 à f520321d1c : les deux corrigés
- `check_money_rounding` : le prix de `revision_lignes.py` passe par `core.money.quantize_mad`. Aucune exception ajoutée.
- `test_pv16_cible_depuis_lignes…designation_muette` : vert, **sans modifier le test**. Deux causes. (1) Le produit d'une ligne
  lue sans être chargé était ignoré, donc « Panneau solaire (pose comprise) » était jugée sur son seul nom. (2) Ce nom même
  était pris pour une prestation. Un mot de pose ou de transport écrit APRÈS « panneau » n'exclut plus ; « Pose des panneaux »,
  « Nettoyage des panneaux » restent des prestations. **Pour cloud B : même règle dans `isPanel`.**
- `ci_guards.py backend-lint-fast` et `stage-names` joués. Restent rouges ici, et pas à cause du code : un test de
  `test_ci_guards` (aussi rouge sur `origin/main` ici) et un test de `test_nightly_qa_scripts` (`pwsh` absent de ma machine).

## Constats de la critique (C1 à C7)

### C1, onduleur désigné et refusé : corrigée
- Commit : c279e9f0e7. `ventes/conception/moteur.py` importait un nom que j'avais renommé en A1 : la conception tombait.
- Le test existant doublait ce nom, il cachait l'import mort ; il ne double plus que le catalogue.
- Tests : `ventes/tests/test_pvcompat_verdicts.py::RefusJugeLOnduleurDesigneTest`, dont
  `test_lot90_designe_refuse_le_materiel_du_moteur_prend_le_relais_et_c_est_dit` ; rouges avant (3 erreurs).
- Balayage par script des noms retirés par la branche dans les fichiers changés : seul celui-là avait encore un lecteur.

### C2, les 12 barres d'un devis déjà parti : corrigée
- Commit : 6e9b81a304. Clé de mise en service `en-service:ventes.barres_de_la_pose`, comme les règles précédentes.
- Test : `ventes/tests/test_acal_ombrage_etude_devis.py::OmbrageEtudeDevisTest::test_acal1237_…` : brouillon et envoyé après,
  barres de la pose ; envoyé avant, données et empreinte identiques à celles d'avant ; signé avant, mêmes barres.
  34 OK ; rouge avec la coupure neutralisée. Voisins `test_regles_calcul_*` : 117 OK.
- Fichiers : `ventes/selectors_deploiement.py`, `ventes/domain/regles_calcul.py`, `ventes/quote_engine/etude_chiffrage.py`.

### C3, réviser reconnaît une ancienne ligne à son rôle et à sa fiche : corrigée
- Commit : 69680f60bb. Le nom seul laissait passer deux onduleurs ou deux batteries sur la version révisée.
- Test : `ventes/tests/test_err_qjr570_ligne_composee.py::ReviserSansPerdreUneLigneTests::test_lot90_contredite_par_le_role_ou_la_fiche_avant_le_nom`.
- Fichier : `ventes/domain/revision_lignes.py`.

### C4, ligne de provenance inconnue en commercial, industriel et agricole : corrigée
- Commit : f997b3786d. Elle est maintenant gardée et dite, comme en résidentiel.
- Tests : même classe, `test_lot90_ligne_inconnue_gardee_commercial`, `…_industriel`, `…_agricole`. Fichier de test
  rejoué avec `test_qjr403_quantites_soeurs` : 54 OK. `test_ciq120_devis_auto_ci` : 94 OK.
- Fichiers : `ventes/domain/revision_lignes.py`, `ventes/conception/brouillons.py`.

### C5, rouges de la PR #1770 : corrigés
- Commits : f225284a28, 9c35bf432e (contrat OpenAPI régénéré, 0 avertissement, réponse de « réviser » décrite ; `VarianteEnum`
  est scindée, `LigneDevisVarianteEnum` en sort). `sans_insistance` devient privée (son seul lecteur est dans son module). `test_mettre_a_jour_le_brouillon…` :
  la doublure de devis porte des lignes. `test_public_views_importe_les_poids…` exige maintenant que la page passe par la
  dérivation unique et que celle-ci importe les poids. 14 OK.

### C6, pompage : ni onduleur, ni batterie, ni accessoire de batterie : corrigée
- Commit : f154a91d2d. En agricole, le rôle C&I déclaré ou lu sur la fiche compte aussi, puis le nom. La ligne écartée est dite
  dans `revision.lignes_changees`.
- Test : `ventes/tests/test_err_qjr570_ligne_composee.py::ReviserSansPerdreUneLigneTests::test_lot90_pompage_ni_onduleur_ni_batterie_ni_accessoire_de_batterie_garde`,
  par la route `reviser/` : boîtier BOS-B-PDU-2-A, rack BOS-B Pro, onduleur et batterie qui n'ont que `role_ci`, « Coffret pour
  batterie ». Rouge avant ; vert sur ce commit seul (5 tests du même sujet OK).
- Fichier : `ventes/domain/revision_lignes.py`.

### C7, lignes sans « Rôle de devis » à côté du tableau et de l'installation : corrigée selon la décision en tête
- Commit : 462fc0a26a. (a) fiche « protection » face à un coffret décidé du même côté (AC, DC, ou les deux) : la ligne part, dite
  dans `lignes_changees`. Un rôle déclaré sur le produit garde la main. (b) sans rôle ni fiche : gardée, et la réponse
  nomme la ligne qu'elle peut doubler (protection, pose, transport, suivi).
- Conséquence à savoir : un « Coffret parafoudre » ajouté à la main sera aussi signalé à côté d'un tableau. Il reste sur le devis.
- Tests : même classe, `test_lot90_double_possible_sans_role_ni_fiche_garde_et_dit` et
  `test_lot90_fiche_protection_face_au_coffret_decide_contredite`, rouges sans le correctif. La classe : 10 OK ; le reste du fichier :
  6 OK ; `test_reviser_devis_service`, `test_qjr407_…`, `test_acal_devis_revise_evenement` : 45 OK.
- Contrat OpenAPI : la forme de la réponse n'a pas changé ; résultat de la vérification dans « Gardes ».
- Fichiers : `ventes/domain/revision_lignes.py`, `ventes/conception/brouillons.py`.

### C8, « Nettoyage des panneaux » compté comme des panneaux : corrigée (chiffre client, voir en tête)
- Commit : 76729a8c2c. Cause : la ligne prend son rôle à sa création sur le seul mot « panneaux » de sa désignation.
- La règle vit à un seul endroit, `core/product_roles.py::est_prestation`, lue par le PDF, le calcul, la resynchronisation et la
  révision (`domain/classe_ligne.py`). Le nom du produit passe avant celui de la ligne. Un rôle « panneau » rangé hier à tort
  sur un brouillon est ignoré. Clé de mise en service : `en-service:ventes.prestation_jamais_panneau`.
- Test : `ventes/tests/test_err_qjr570_ligne_composee.py`, `test_lot90_un_nettoyage_des_panneaux_n_est_pas_un_panneau` : le
  brouillon, le brouillon d'hier au rôle faux, et le devis déjà envoyé inchangé. Rouge avant, ici et sur `origin/main`.
- Le HTML des PDF d'essai du dépôt est le même avec et sans le correctif (`test_split_devis_solar`, comparé ici). L'empreinte de
  code de `is_panel` (`golden/split_sd_classif.json`) est mise à jour : le corps a changé, volontairement.
- Limite : le tableau des garanties (`residential/theme.py`, `agricole/garanties.py`) lit le nom sans connaître le devis ; sur un
  devis déjà envoyé, une prestation n'y est plus classée « panneau ». Cas non rejoué.

### C9, la révision qui fait tomber le nombre de panneaux : corrigée
- Commit : 5e7c4e22d3. Reproduit ici : 18 → 9, puis 18 → 11 une fois C8 corrigée. Deuxième cause : une ligne tapée à la main
  rend le devis « retouché », et la mise à jour refaisait alors un dimensionnement neuf (celui « sans batterie », sans la pose)
  au lieu de prendre le compte de la conception du lead. Elle prend maintenant ce compte.
- Test : même fichier, `test_lot90_reviser_un_devis_avec_nettoyage_garde_les_panneaux` : 18 → 18, aucune ligne changée, total
  inchangé, et la version part (`share-link`, 200, statut « envoyé »).
- Voisin vu, non touché : le bouton « Reprendre les valeurs du lead » (`pipeline._reconcilier_sur_le_lead`) garde ce
  dimensionnement « sans batterie » même pour un devis vendu avec batterie seule.

### C10, l'envoi refusé que resynchroniser ne débloque pas : corrigée par C8
- Commit : 273d48c767 (test). La ligne comptait pour deux panneaux : l'écart ne se fermait jamais, l'empreinte de la conception
  n'était donc jamais posée, et l'envoi restait refusé.
- Test : `ventes/tests/test_acal_resync_ecart_residuel.py`,
  `test_lot90_un_nettoyage_saisi_ne_bloque_pas_la_resynchronisation`. Rouge sans la règle (« Quantité verrouillée… 2 panneau(x) »).
- Limite : le test prouve que l'empreinte est posée ; le parcours complet avec un calepinage lié n'est pas rejoué à l'écran.

### C11, liste des changements incomplète : corrigée
- Commit : eefdac72da. Champs ajoutés : section « Pour cloud B ». `docs/openapi-schema.yml` régénéré par
  `check_openapi_schema.py --write` : fichier identique (il ne liste que les opérations et les noms de composants).
- Test : `test_lot90_lignes_changees_par_option` (prix changé dans une option, puis remise de ligne) et le test de C9 (totaux).

### C12, deux séries de douze mois ; onduleur encore nommé : causes établies, rien changé
- **721 ou 889 : confirmé.** 721 = 13 488 kWh × part de janvier du profil du pays (83,99 sur 1 570,28, soit 5,35 %), calcul
  refait. C'est le repli de `quote_engine/productible.py::production_mensuelle` quand aucune pose simulée n'est servie, donc
  pendant la panne PVGIS. 889 : l'autre série servie est celle de l'étude horaire du devis
  (`etude_params.etude_horaire.mois[].production_kwh`), calculée au lieu et à l'inclinaison. Je n'ai pas le devis du
  constat ; sur mon devis d'essai les deux séries existent bien ensemble et diffèrent.
- C'est un désaccord réel dans le même document. Correctif prêt : dans `etude_chiffrage._roi_principal`, sans base de pose,
  prendre les douze mois de l'étude horaire comme répartition (total annuel inchangé), sous une clé de mise en service. Il
  changerait les barres de tous les brouillons résidentiels sans pose simulée : décision du fondateur.
- **Onduleur retiré encore nommé : contesté, d'après le code.** La conception du lead se recalcule quand la fiche du lead ou la
  pose change (`conception/receivers.py`), et après un changement du catalogue à la lecture suivante, en file
  (`conception/societe.py`). Retirer une ligne du devis ne la relance pas : le devis ne décide pas la conception. La fiche
  `L90D-A2.md` de `dev-lot90` ne décrit pas ce geste ; il me faut lequel (ligne du devis, étape Électrique ou catalogue).

### C14, une V2 recomposée refusée à l'envoi : corrigée

Cause : la révision composait les lignes sur la conception courante, mais laissait à la V2 le dessin et l'empreinte de la V1. L'envoi
compare les deux empreintes : 409 `conception_a_resynchroniser`. Après : une fois le calepinage re-lié, la même resynchronisation que
le bouton est jouée dans la transaction de la révision (`porte_calepinage.synchroniser_sans_changer_une_ligne`). Elle est gardée si
aucune ligne ne bouge, annulée sinon : une conception restée à un autre compte que la pose laisse donc la V2 « à resynchroniser »,
et son envoi reste refusé. Le devis envoyé n'est pas touché.

Test : `calepinage/tests/test_api_generer_devis.py::LongueurDeCableAuDevisTest::test_lot90_c14_reviser_sur_la_conception_puis_envoyer_sans_autre_geste`
(les deux cas), rouge sans le correctif. L'envoi y passe par le service `mark_devis_sent`, celui qui rend le 409.

Même forme, non traitée : un **brouillon** que « Mettre à jour » recompose garde lui aussi l'ancienne empreinte (lu dans
`brouillons._realigner`, pas joué).

### C15, doubles possibles jamais signalés : corrigée

Pourquoi l'avis manquait : il n'était calculé que par la recomposition. Or une V1 où le vendeur a tapé une quantité, un prix ou une
remise, ou ajouté une ligne à l'écran, est « retouchée » : la révision la met à jour sans la recomposer. Une révision qui ne suit pas la conception
copie. Ces deux chemins gardaient les lignes sans un mot. Après : la réponse de « réviser » relit la V2 finie
(`revision_lignes.doubles_possibles`), quel que soit le chemin, une fois par ligne. L'avis est dans `revision.non_appliquees`, comme avant.

Test par la route : `test_err_qjr570_ligne_composee.py::ReviserSansPerdreUneLigneTests::test_lot90_c15_l_avis_de_double_est_dit_quel_que_soit_le_chemin_de_la_revision`.
Sans le correctif : « recomposée » verte, « retouchée » et « copie » rouges.

### C16, rôle « panneau » rangé sur une prestation : deux lecteurs corrigés

`grep role_devis` sur `apps/` et `core/`, hors tests et migrations. Lecteurs du rôle rangé sur la LIGNE (les autres lisent celui du produit) :

| Lecteur | Compte la prestation comme un panneau ? |
|---|---|
| `domain/revision_lignes.py` (`classe_de_la_ligne`, `_double_possible`) | **oui, corrigé** : la ligne partait de la V2 |
| `calepinage/services/devis_apercu.py::_role_de_ligne` (lu aussi par `onduleurs_minimum` et `arbitrage_devis`) | **oui, corrigé** : elle pouvait être prise pour le module du devis |
| `domain/classe_ligne.py` (`role_stocke`, `classe_de_ligne`, `cle_prestation`) | non, C8, avec la coupure |
| `selectors_puissance.py`, `commercial/equip.py`, `agricole/garanties.py` | non, C8 |
| `utils/options.py`, `quote_engine/builder.py` (paniers sans / avec) | sans effet : panneau et prestation vont dans les deux paniers |
| `electrical_service.py`, `onduleurs_du_schema.py`, `creation_calepinage.py` | ne cherchent que batterie ou onduleur |
| `bordereau.py`, `bordereau_organes.py`, `conditions_commerciales.py` | ne cherchent que câble, coffret, structure ou pose |
| `generate_devis_premium.py::icon_img` | la vignette seule ; le mot « panneaux » du nom donne déjà la même |
| `lignes_classement.py`, `lignes.py` (copie), `serializers.py` | transportent la valeur, ne comptent rien |
| `acal_dryrun_prestation_panneau.py` | la cherche exprès (A43) |

Aucun lecteur dans les listes, exports, statistiques, cockpit, SAV, garanties ou stock : ces modules lisent le rôle du produit.
L'écran, lui, le lit : voir « Pour cloud B ».

Tests : `test_lot90_c16_une_prestation_rangee_panneau_hier_reste_a_la_revision` (rouge avant) et
`calepinage/tests/test_api_sync_devis.py::ApercuBrouillonLibreSansBaseTest::test_role_fige_puis_mots_cles_et_aucun_onduleur` (rouge avant).

### C17, onduleur et batterie ajoutés à un pompage : établi, rien changé

Ce que fait la révision, test `test_lot90_c17_pompage_onduleur_et_batterie_ajoutes_a_la_main` :
- V1 non retouchée, révision sur la conception : les deux lignes partent et `lignes_changees` le dit ;
- quantité tapée à la main sur ces lignes, ou révision sans suivre la conception : elles sont gardées, sans avis.

Règle écrite : « une composition de pompage ne contient ni onduleur ni batterie » (CLAUDE.md) ; le contrôle de nuit
`DOC_POMPAGE_SANS_ONDULEUR_BATTERIE` la signale en gravité critique après coup. Aucune règle ne dit quoi faire à l'enregistrement
d'une ligne ajoutée à la main : question en tête de rapport.

### Gardes d'architecture rouges sur b8b641af76 (PR #1770) : les cinq corrigées
- **1, `test_qjr_pipeline_appliquer`** (A12) : `suivre_le_lien_calepinage` appelait `appliquer`. Un lien ne change aucune ligne :
  il relit maintenant les études par `rafraichir_etudes_du_devis`, comme le fait déjà `calepinage/services/devis.py`. Liste
  des chemins **non élargie**.
- **2, `test_imports_croises_ventes`** (A21) : `suppositions.py` était le 47e fichier à importer `ventes`. Il lit la même
  primitive à sa source, `core.calepinage.pans_poses.lire_pans`. Plafond **inchangé** (46).
- **3, `test_qjr165_lecteur_layout`** (A13) : `toiture_avec_les_surfaces` relisait le compte de la racine. Elle demande ce
  compte à `lire_layout`, le lecteur unique. Liste **inchangée**.
- **4, `test_services_surface`** (A12) : nom `suivre_le_lien_calepinage` **ajouté à la liste**, comme la garde le demande pour un nom public neuf.
- **5, `test_split_devis_domaine`** (A13) : empreinte de `_calepinage_range` **recapturée**, elle seule. La fonction a été changée
  exprès après son déplacement ; même geste que les recaptures des 18, 20 et 23/12.
- **Cause commune** : je ne jouais que les tests voisins de chaque tâche. Je joue désormais, avant chaque poussée, les modules
  de `ventes`, `calepinage` et `core` qui lisent les sources, puis ceux qui portent un cliquet ou une empreinte.
- Commit 0c9628e259. Les gardes, rejouées ensemble avec leurs modules : 1, 4 et 5 « Ran 29 tests, OK » ; 2, 3 et
  `test_services_liens` (A12) « Ran 30 tests, OK ». Rouges reproduits d'abord pour les gardes 1 à 4 ; pour la 5, l'écart relevé
  directement (un seul symbole).
- **Les 129 modules qui lisent les sources** : 2 339 tests, 2 erreurs, `core.tests.test_parquer_app` (`test_coquille_complete`,
  `test_relance_est_un_noop`) : migration d'essai non créée, ma base étant montée sans migrations. Cause probable, à lire en CI.
- **Les 44 modules à cliquet ou à empreinte** : 1 382 tests, 9 échecs, `test_calx182_module_par_module` (8 sous-tests) et
  `test_split_devis_solar` (1). Rejoués sur `origin/main` dans ce même environnement : mêmes 9 échecs, donc pas de cette
  branche. Le premier dit lui-même dépendre de l'image de production.

## Tâches

### A1, ACAL2052 : corrigée
- Commits : 4c65109f7a, 17ba46af33, 24c681407a, et celui qui porte ce rapport.
- Un onduleur actif dont la fiche est incomplète dit maintenant « sa fiche technique est à compléter : <champs> ».
  « plus au catalogue » reste réservé au produit supprimé, archivé ou d'une autre société.
- Jumeaux : module et onduleur désignés sur le lead (`porte_calepinage.py`) disent « sans prix » ou « autre genre »
  quand c'est la vraie cause. Batterie : distinguait déjà « introuvable » et « sans prix »
  (`ventes/domain/creation_calepinage.py`), rien à changer.
- Tests : `calepinage/tests/test_acal_regle_de_copie.py::OnduleurReprisCheminReelTest::test_lot90_un_onduleur_actif_a_fiche_incomplete_dit_le_champ_a_remplir_jamais_plus_au_catalogue` ;
  `ventes/tests/test_conception_lead.py::test_e6b1_designation_sans_prix_jamais_un_refus` et `…archivee…`.
- Joué : `manage.py test apps.calepinage.tests.test_acal_regle_de_copie`, 63 tests OK ; `test_conception_lead -k e6b1` OK ;
  rouge constaté avec le correctif retiré.
- Fichiers : `calepinage/services/{equipements,devis,variantes}.py`, `ventes/conception/porte_calepinage.py`, les deux tests.

### A2, « Réviser le devis » : corrigée
- Commit : fb5c6dc71d (golden `split_dm_rev` recapturé dans b55b9923dd).
- Une ligne que la conception ne décide pas et dont on ignore la provenance est gardée ; chaque ligne qui change est
  dite. Rouge avant : « Câble solaire 6 mm² 60 m » et « Coffret parafoudre maison » disparaissaient sans un mot.
- Attente : la source météo n'est plus attendue qu'une fois par geste, le calepinage est rattaché dans la transaction,
  et un calepinage occupé répond tout de suite 409 sans rien écrire. La cause des 240 s (verrou tenu par un calcul de fond
  qui réessaie la météo) est la plus probable, **pas prouvée en production**.
- **Champ servi en plus, pour cloud B** : `revision` = `{lignes_changees: [{designation, avant: "18"|null, apres: "27"|null,
  variante: ""|"sans"|"avec"}], non_appliquees: [{champ, raison}], simulation_a_relancer: bool, message_simulation: str}`.
  `avant` nul = ligne ajoutée, `apres` nul = ligne retirée. Refus possible : 409 `{detail, code: "calepinage_occupe"}`.
- À savoir : un câble remplacé par un câble composé, et un nombre de batteries décidé par la conception, sont listés,
  pas gardés. Commercial, industriel et agricole : voir C4.
- Vu, non corrigé : sur un devis retouché, la version suivante gardait 11 panneaux quand la conception en recommande 27,
  et le lien vers la conception avançait quand même.
- Tests : `ventes/tests/test_err_qjr570_ligne_composee.py::ReviserSansPerdreUneLigneTests` (3 `test_lot90_…`), OK.
- Voisins joués, OK : `test_ciq120_devis_auto_ci` (94), `test_ciq116_taille_ci` + `test_agent_actions` (177),
  `test_agr223_copies_devis_agricole` + `test_adev42_garde_actions_modifiabilite` (8), `test_qjr_empreintes_etudes` (16).
  `test_pv78_conception_lead` : 50 OK en trois parts (16, 11, 23). **Trois de ses classes n'ont pas fini en 15 min**, sans
  échec affiché : `ConceptionSurLaFicheLeadTest`, `FicheEtDevisMemeVerdictTests`, `RecommandationSuivieOuChoisieTests`
  (le temps passe dans le balayage des tailles, fichiers non touchés ici). À lire en CI.
- Fichiers : `ventes/domain/{revision_lignes,revision}.py`, `ventes/conception/brouillons.py`,
  `ventes/views/devis_cycle.py`, `parametres/{pvgis_profils,temperatures_tmy}.py`.

### A3, ACAL589 : déjà corrigée sur main pour le Technicien, le reste contesté
- Commit (test seul) : b55b9923dd.
- Le 403 des commerciaux sur le plan de pose du **chantier** est une décision du fondateur (19/12/2026, ACHT1427,
  `installations/permissions.py`). Le plan de pose du **calepinage** suit déjà le droit de sa fiche.
- Test : `installations/tests_cal245_bloc_calepinage.py::PlanPoseRouteTest::test_lot90_commerciaux_lisent_l_etat_du_chantier_et_le_plan_au_calepinage`, 8 OK.

### A4, ACAL999 : corrigée (chiffre client, voir en tête)
- Commit : b222417798. La page et le PDF servent les douze mois de la base de production, plus un profil réparti.
- Tests : `ventes/tests/test_acal_ombrage_etude_devis.py` (34 OK, dont
  `test_lot90_la_page_sert_les_douze_mois_de_la_base_sinon_le_profil_du_maroc`) ; `test_quote_engine_residential` 8 OK ;
  `test_split_devis_public` 9 OK après recapture de `split_pv_economie.json`.
- L'empreinte des données du PDF change : un PDF déjà rendu est refait à la demande suivante.
- Fichiers : `ventes/quote_engine/{productible,etude_chiffrage,builder}.py`, `residential/charts.py`,
  `ventes/public/payload_economie.py`.

### A5, ACAL2173 : corrigée ; les 5 s sont à mesurer sur la pile de revue
- Commits : b6cfab1399, 44bb8de994. Cause : une seule requête, mais qui décompressait douze fois la série horaire de chaque ligne.
- Mesuré ici, 50 calepinages simulés : page 0,64 s → 0,15 s ; blocs lus 11 155 → 1 872.
- Test : `calepinage/tests/test_calx390_budgets_requetes.py`, `test_lot90_cinquante_simulations_lourdes_ne_sont_ouvertes_qu_une_fois_chacune`
  (rouge sans le correctif). `test_api_liste` 129 OK.
- `test_acal_liste_forme` : 1 échec, `test_tri_titre_suit_le_nom_affiche_sans_casse_ni_accents`, **aussi rouge sans mon
  changement** (tri des accents de la base locale, cause probable). À relire en CI.
- Fichier : `calepinage/services/lecture_liste.py`.

### A6, ACAL2024 : corrigée pour le verdict de batterie, deux clauses contestées
- Commit : be3b48365c. `batterie_verdict.py` lit l'autoconsommation directe dans ses flux, sans second bilan ; même chiffre.
- Test : `calepinage/tests/test_calx188_batterie.py::…::test_acal793_faits_de_deux_jours_connus` (0 appel au bilan), 41 OK.
  Voisins et goldens : 51, 67 et 125 OK, aucun golden déplacé.
- Contestée, `etapes/autoconsommation.py` : D-ACAL-324 (23/12/2026) dit l'inverse pour un résidentiel sans batterie, la
  simulation horaire prime la conception.
- Impossible, `cible_couverture.py` : le tableau de tailles de la conception ne couvre que les tailles proches de la
  recommandation ; il faudrait y ranger plus de données.

### A7, ACAL2025 : rien à corriger, preuve ajoutée
- Commit (test seul) : 0ebf4d13fd. D-ACAL-362 inscrit la seule exception : le devis lié donne l'onduleur quand la
  conception n'en donne aucun.
- Tests : `calepinage/tests/test_acal_design_context_devis.py::LignesDuDevisPlusSourceTest`, les deux `test_lot90_…` : l'onduleur de la
  conception ne lit pas le devis, et la liste fermée des lecteurs. 3 OK.
- Pour l'orchestrateur : le « fini quand » du plan reste à aligner sur D-ACAL-235 et D-ACAL-362.

### A8, ACAL2152 (D-ACAL-377) : corrigée
- Commits : 18ae008212, 0b43ea55c1.
- Les textes du code étaient déjà en minuscules ; restaient ceux rangés chez les sociétés, sur cinq réglages. La migration
  `0046_acal2152_textes_sans_insistance` ne réécrit qu'un texte resté égal à l'original.
- Piège évité : ce texte entre dans l'empreinte des simulations, une réécriture simple les aurait toutes périmées.
  L'original est gardé dans `ParametresCalepinage.textes_d_origine`, lu par l'empreinte, jamais servi.
- Migration jouée sur une base jetable avec le texte exact : aller, retour, texte d'origine rendu.
- Effet voulu : « Retirer le profil » reconnaît de nouveau ces valeurs. Les textes figés dans un résultat déjà rangé
  changent à la simulation suivante.
- Test : `calepinage/tests/test_calx145_parametres_simulation.py::ProfilDepartApplicationTest::test_lot90_acal2152_les_textes_d_origine_perdent_leurs_majuscules_sans_perimer`.
  Joués avec les voisins (empreinte, réglages, liste, goldens) : 149, 102 et 65 OK.

### A9, tension des protections DC (D-ACAL-380) : corrigée
- Commit : 1ab463722e. « Protection DC par chaîne 1000 V », « Parafoudre DC par chaîne 1500 V » : la tension est celle de la
  fiche de l'article vendu (`prot_tension_v`). Fiche muette ou à zéro : ligne identique au caractère près.
- Devis envoyés et signés : inchangés, la désignation est rangée à la création. Une version révisée est recomposée : si la
  fiche a reçu sa tension entre-temps, l'ancien et le nouveau libellé sont listés comme retiré et ajouté.
- Test : `ventes/tests/test_ciq115_composition_ci.py::CompositionTests::test_lot90_la_tension_de_la_fiche_est_ecrite_sur_les_deux_lignes_dc`
  (rouge sans le correctif ; prix, quantité et classement panneau / onduleur / batterie inchangés).
- Joués : composition + bordereau + conception électrique 135 OK, PDF commercial 51 OK, devis automatique 64 OK, flux C&I
  68 OK, goldens de conception 22 OK sans recapture.
- Côté cloud B : `frontend/src/features/ventes/quote/profilCi.js` reprend déjà la désignation servie, rien à y changer (lu,
  pas joué). `solar.js` : non joué.
- Fichier : `ventes/moteur_ci/composition.py`.

### A10, ACAL2026 : les deux preuves ajoutées, aucun défaut trouvé
- Commit (tests seuls) : f3f1dfac84, dans `calepinage/tests/test_plan_par_defaut.py::PlanParDefautTest`, 16 OK.
- `test_lot90_le_toit_suppose_n_a_aucune_ombre_proche` : le mutant `shading12x24` à 0,5 est maintenant tué.
- `test_lot90_les_quatre_pertes_de_depart_pesent_leur_valeur_sur_le_plan` : salissure 3 %, dégradation 1,5 % (PERC) ou 1 %
  (TOPCon), indisponibilité 2 %, câbles 1,5 % et 1 %. Chaque étape retire exactement sa valeur, posée par le profil de
  départ ou saisie. Effet sur le cas d'essai : 202,8 → 189,5 (PERC). Mutant « indisponibilité à 3 » tué.
- Geste en ligne de commande (D-ACAL-230), à jouer dans `backend/django_core` sur l'ERP d'essai, avec une société au
  profil de départ appliqué. **Pas joué jusqu'au bout ici** : base vide et PVGIS fermé ; il s'arrête sur le refus nommé
  « Choisissez le mode météo ». Attendu : pente 20 puis 18, `False` pour l'ombre proche, 0 calepinage créé.

```bash
python manage.py shell <<'PY'
from apps.calepinage.models import Calepinage
from apps.calepinage.services.plan_par_defaut import simuler_plan_par_defaut
from authentication.models import Company
societe = Company.objects.order_by('pk').first()
avant = Calepinage.objects.count()
for pente in (None, 18):
    plan = simuler_plan_par_defaut(societe, 33.5731, -7.5898, 21.6, pente=pente)
    print(plan['nb_panneaux'], 'panneaux', plan['kwc'], 'kWc, pente', plan['pente_deg'], ':', plan['production_annuelle'], 'kWh/an')
    print(plan['production_mensuelle'], plan['version_moteur'], 'ombre proche :', 'shading12x24' in plan['document'])
    print([s['message'] for s in plan['suppositions']])
print('calepinages créés :', Calepinage.objects.count() - avant)
PY
```

### A11, ACAL927 : corrigée
- Commit : 389a43c3fe. Le kit de fixation se reconnaît à sa fiche, puis à son nom : un kit tarifé n'est plus dit absent.
- Tests : `ventes/tests/test_qjr403_quantites_soeurs.py`, `test_lot90_le_kit_se_reconnait_a_sa_fiche_puis_a_son_nom` et
  `test_lot90_le_kit_nomme_autrement_suit_aussi`. `test_composition_source_unique` : 57 OK.
- Fichiers : `ventes/domain/composition_residentielle.py`, `ventes/domain/pipeline.py`.

### A12, « aucun calepinage lié » alors qu'il l'est : corrigée
- Commits : 2b9de73bd1, cdc98dbc78. Deux causes : lier ou délier ne relisait pas l'étude du brouillon ; et une pose liée mais
  pas simulée rendait le même motif qu'une absence de lien. Elle dit maintenant « aucune simulation du calepinage ».
- Seuls les brouillons actifs sont relus ; envoyés et acceptés comparés ligne à ligne, identiques.
- Test : `calepinage/tests/test_services_liens.py::LierDevisTest::test_lot90_lier_puis_delier_relit_l_etude_du_brouillon_jamais_d_un_envoye`
  (l'étude de pompage y est doublée).
- Le second commit corrige une régression de ma première version : la révision calculait les études de la V2 deux fois
  (`test_acal_resync_annonce::…::test_version2_duree_etudes_de_la_v2_calculees_une_fois_forcees`, rouge puis OK).
- Joués : liens, archivage, unicité 38 OK ; `test_acal_reviser_relie` 28 OK.
- Fichiers : `ventes/domain/{etudes,pompage_pose}.py`, `ventes/services.py`, `calepinage/services/{liens,archivage}.py`,
  `calepinage/selectors_devis.py`.

### A13, toiture servie d'un champ au sol : corrigée (valeur servie, voir en tête)
- Commits : 19104ada5d, ca6db27f57. Cause : la lecture de la toiture ne voyait que les zones de toit, jamais les surfaces de pose.
- Test : `ventes/tests/test_lire_layout_surfaces_pose.py`, `test_lot90_la_toiture_du_devis_dit_le_champ_au_sol_jamais_une_zone_vide`, 13 OK.
- Joués : `test_pv18_sync_layout` + `test_acal_resultat_servi_livrables` 87 OK ; `test_acal_resync_annonce` : 67 OK et un rouge,
  celui d'A12 ci-dessus, corrigé depuis.
- Fichiers : `ventes/domain/{geometrie,creation_calepinage,resynchronisation,pose_dessinee}.py`.

### A14, ratio DC/AC de 14,59 : corrigée (valeur servie, voir en tête)
- Commit : 41a8cae7b7. Le ratio était rapporté à un seul onduleur quand quinze sont retenus.
- Test : `ventes/tests/test_pv41_conception_electrique.py::VerdictHybrideCalepinageDevisTest::test_lot90_le_ratio_se_lit_sur_tous_les_onduleurs_retenus`.
- Fichiers : `ventes/conception/{porte_calepinage,valeurs}.py`.

### A15, m³/jour d'un pompage sur la vraie pose : impossible sans décision
- ACAL1201 demande que l'eau suive la pose, donc une simulation ; or un pompage ne se simule pas (`moteur.pose_reelle` rend
  `None` pour l'agricole). La pose n'est donc jamais lue. D-ACAL-325 accepte les pans dessinés sans simulation, mais
  seulement en résidentiel, commercial et industriel. Les lire en pompage change le m³/jour imprimé au client.
- **Question** : pour un devis de pompage en brouillon, le m³/jour doit-il se calculer sur l'inclinaison et l'orientation des
  pans dessinés, sans simulation, ou rester sur le plan de référence du site ? Aucun code changé.

### A16, simulation périmée aussitôt relancée : corrigée
- Commit : 69d45dbf98. La relance prenait l'onduleur de l'option « avec » quand le calepinage lit celui de l'option portée par
  le devis. Les deux messages disent « La simulation affichée n'est donc pas à jour ».
- Test : `calepinage/tests/test_moteur_async.py`, `test_lot90_la_pose_se_simule_avec_l_onduleur_de_l_option_que_porte_le_devis` ;
  54 OK. Voisins : 19 et 43 OK.
- Fichiers : `calepinage/services/{equipements,pose_pour_moteur}.py`, `calepinage/tasks.py`, échantillon `calepinage_resultat.json`.

### A17, carte « Bloqué » dont le bouton télécharge : écran pour cloud B, un vrai désaccord serveur corrigé
- Commit : 10d550811c. Le « Bloqué » du constat vient de l'écran (section « Pour cloud B »).
- Désaccord inverse trouvé : quand la société exige l'approbation ou le feu vert, l'inventaire disait « disponible » une pièce
  d'exécution que son téléchargement refusait (409). Il lit maintenant la même porte et sert le texte du refus.
- Test : `calepinage/tests/test_acal_portee_approbation.py`, `test_lot90_l_inventaire_dit_disponible_ce_qui_se_telecharge`
  (rouge avant). Avec les voisins : 66 OK ; `test_cal175_sorties` et contrats : 85 OK.
- Fichier : `calepinage/views/sorties.py`.

### A18, liste en 500 sur une page tardive : corrigée pour la cause trouvée
- Commit : 0c7975ad76. Un seul dossier dont le dernier verdict « Prêt à envoyer ? » est illisible faisait tomber toute sa page.
  Il est maintenant servi sans compte de points.
- Test : `calepinage/tests/test_acal_liste_forme.py`, `test_lot90_toutes_les_pages_se_lisent_avec_des_dossiers_abimes` : toutes les
  pages d'un jeu de dossiers abîmés (résultat nul ou non objet, document illisible, devis supprimé, module hors catalogue,
  lead disparu, pertes et verdicts illisibles). Rouge avant. Seul le verdict illisible faisait tomber la page.
- **Pas prouvé** : que ce soit la cause exacte du 500 vu à l'écran, dont je n'ai pas la trace. `page_size` est plafonné à 200.
- Joués : le fichier hors tri par titre 58 OK ; `test_api_liste` + budgets 172 OK.
- Fichier : `calepinage/services/lecture_liste.py`.

### A19, « Dossier électrique · À compléter » sans champ : corrigée
- Commit : 18b8d06beb. La cible servie est la première case de raccordement vraiment vide (onglet et champ).
- Test : `calepinage/tests/test_calx245_terre_continuite.py::CibleDeLaJustificationTest::test_lot90_dossier_a_completer_mene_a_la_premiere_case_vide`,
  rouge avant, fichier 16 OK. Voisins : 129 et 62 OK. L'id du champ est lu dans `Raccordement.jsx`, l'écran n'est pas joué.
- Fichiers : `calepinage/services/{raccordement,pret_a_envoyer}.py`.

### A20, onduleur « introuvable » et « Désigné » : corrigée
- Commit : be4fbdc5c5. Cause : le calepinage acceptait tout produit de la société avec une fiche, le moteur exige le catalogue
  vendable (actif, avec prix, bon genre). Le contrôle lit maintenant le jugement du bandeau, avec sa phrase.
- Test : `calepinage/tests/test_acal_regle_de_copie.py::OnduleurReprisCheminReelTest::test_lot90_un_onduleur_designe_hors_du_catalogue_de_vente_n_est_pas_dit_designe`
  (sans prix, puis archivé), rouge sans le correctif. Voisins : 167, 108 et 78 OK.
- Fichiers : `calepinage/services/pret_a_envoyer.py`, `ventes/conception/porte_calepinage.py`, `ventes/selectors_conception.py`.

### A21, kWc d'un champ sans puissance de module : corrigée côté serveur (supposition dite)
- Commit : 003a4f9641. Cause : `chaines.bloc_pose` compte un pan sans module au module désigné à l'étape Électrique (16 × 715 Wc =
  11,44 kWc) sans le dire, alors que le devis exige la puissance saisie sur la surface et refuse.
- Le kWc servi ne change pas : la simulation est faite avec ce module. Il est maintenant annoncé, avec la case à remplir. Entrée
  posée à la lecture : ni résultat rangé, ni empreinte de document changés.
- Un pan de toit sans module n'est pas annoncé ici : le constat porte sur les surfaces de pose, que le devis refuse.
- Test : `calepinage/tests/test_acal_regle_de_copie.py::OnduleurReprisCheminReelTest::test_lot90_un_champ_au_sol_sans_puissance_de_module_dit_celle_qui_est_supposee`,
  par la route `resultat/`, rouge avant (11,36 kWc servis, rien de dit). Voisins : 135, 132, 115, 74 et 72 OK.
- Fichiers : `calepinage/services/suppositions.py`, `calepinage/views/electrique.py`, `core/calepinage/pans_poses.py`.

### A22, ACAL1253, copie sans « repris de l'original » : corrigée
- Commit : e18ccf0bc7. Cause : quand la conception du lead ne donne pas d'onduleur, l'original affiche celui de son devis lié ;
  la copie ne lisait que la conception et n'écrivait rien. Elle reprend maintenant l'onduleur du devis lié, avec sa marque.
- Deux cas n'écrivent toujours rien, exprès : un original sans devis lié (l'onduleur affiché n'est qu'une proposition du calcul),
  et une copie sur le même lead. Je n'ai pas pu vérifier que les deux dossiers du constat sont dans le cas corrigé.
- Test : même classe, `test_lot90_la_copie_reprend_l_onduleur_du_devis_quand_la_conception_n_en_donne_aucun`, rouge avant.
  Le fichier et ses voisins (`test_acal_dupliquer_cible`, `test_api_variantes`) : 23 + 92 OK.
- Fichier : `calepinage/services/variantes.py`.

### A23, ACAL2178 clause 5 (la pompe) : tenue par B3, et un défaut voisin corrigé
- **La clause** : la carte « Quel matériel garder ? » ne montrait que l'onduleur sur un dossier de pompage. Corrigé après
  le relevé par cloud B (`a4cb049155`). Test rejoué : `apps.calepinage.tests.test_api_equipements` (dont
  `test_lot90_pompage_compare_pompe_et_variateur_jamais_un_onduleur`), 31 OK.
- **Le défaut que B3 me laissait** : un devis qui vend une pompe sans être du marché agricole était recomposé comme une
  maison par la mise à jour depuis le calepinage. Rouge d'abord : « Tableau De Protection AC/DC », « Accessoires » et
  « Installation » ajoutés à une pompe et ses panneaux. Cause : `resynchronisation._avertissements_de_depart` ne lisait
  que le marché. Correctif : `pompage_resync.vend_un_pompage` (une pompe, ni onduleur ni batterie) ; ce devis suit alors
  seulement le nombre de panneaux. Une maison qui vend aussi une pompe garde son onduleur et sa composition.
- **À savoir** : le contenu d'un tel devis change seulement quand quelqu'un le met à jour après la mise en service. Un
  devis de ce genre déjà envoyé reste modifiable sur place, comme avant : le gel de l'agricole envoyé, lui, lit toujours le marché.
- Commit 483bfef4f8. Test : `test_acal_verrou_predicat_ventes.py`,
  `test_lot90_un_devis_qui_vend_une_pompe_sans_mode_agricole_ne_recoit_ni_onduleur_ni_kit` ; fichier entier 21 OK ; voisins
  `test_pv18_sync_layout` 69 OK, `test_acal_resync_annonce` 68 OK, sept fichiers voisins de resynchronisation côté ventes 155 OK.
- Fichiers : `ventes/domain/pompage_resync.py`, `ventes/domain/resynchronisation.py`, le test.
- **À rejouer** : dossier 853, étape Documents, 1440 × 900 : la carte nomme la pompe et le variateur des deux côtés.

### A24, ACAL2035 : clause 6 tenue par un test, clause 10 à rejouer ; clause 2 non construite (D-ACAL-96)
- **Clause 6** (ACAL1956, sans devis) : le code la tenait déjà. `test_acal_ecart_devis.py`,
  `test_acal1956_production_retenue_par_le_devis_les_trois_etats` (sans devis : rien ; brouillon : rien ; envoyé : la
  production du devis) et `test_acal1755_un_seul_chiffre_quand_devis_et_simulation_sont_egaux`. Rejoués : 2 OK. Aucun code changé.
- **Clause 10, à rejouer par l'orchestrateur** : l'enregistrement `docs/audits/acceptation/ACAL/<date>-<sha9>.md` décrit une
  séance à l'écran. Geste : (1) lead 1742, devis envoyé dont la production diffère de la simulation : générer le rapport
  d'étude, y lire les deux chiffres et l'écart ; (2) un dossier aux productions égales : un seul chiffre ; (3) un
  calepinage sans devis : aucune phrase de devis ; (4) « Réviser le devis » : la version 2 naît, le devis envoyé reste identique.

### A25, ACAL2170 : rien côté serveur, à rejouer
- Clauses 2 et 3 : écran seulement. Cloud B a corrigé les noms de mois après le relevé (`b99fbccc88`). Geste : jouer
  « Lot 69 (a) » de `frontend/e2e/calepinage-mesures-hauteurs.spec.js`, puis regarder l'étape Résultats à 1440 × 900 sans défiler.

### A26, ACAL973 : les trois clauses non jouées sont tenues par des tests
- Dans `ventes/tests/test_dimensionnement_exemples.py`, rejoués : 5 OK. Aucun code changé.
- **Clause 1** (niveau 15, sans facture, calepinage simulé) : `…niveau_15_imprime_la_pose_et_nomme_le_calepinage`, 98 576 kWh.
- **Clause 4** (niveau 14 et avant, inchangé) : `…pdf_sans_bloc_niveau_15_et_niveau_14`, valeur de référence ville × pertes. Le test
  compare la valeur, pas un ancien PDF au bit.
- **Clause 5** (envoyé puis re-simulé) : `…envoye_puis_calepinage_resimule_toujours_98576_sur_le_chemin_servi`.

### A27, ACAL792 clause 6 : tenue, test ajouté, sans appel météo
- Le test déclare par la vraie route « charger de 10 h à 14 h jusqu'à 80 % », clique « Simuler » (vraie vue, vraie tâche,
  météo rejouée), puis lit l'état de charge heure par heure : maximum 80,0 % ; sans objectif, il dépasse 80 %.
- Aucun défaut trouvé : le test a été vert dès sa première version complète, le cas sans objectif montre qu'il distingue les deux.
- Commit 03b1b6caa7. `test_acal_batterie_declaration.py`,
  `test_acal792_charger_jusqu_a_80_pour_cent_relance_et_lit_l_etat_de_charge_vise` ; fichier entier OK (59).
- **À rejouer quand la météo répond** : étape Résultats, Batterie, fenêtre 10 h à 14 h à 80 %, « Enregistrer et relancer la
  simulation » : le graphique d'état de charge plafonne à 80 %.

### A28, ACAL1836 et ACAL1839 : aucune part serveur
- **ACAL1836 clause 6** : écran ; cloud B l'a corrigée après le relevé (`23955080cd`, `e04d800c3b`). Geste : relevé de visite
  à 390 × 844, « reprises du toit » lisible sans rien toucher.
- **ACAL1839 clause 9** : l'export glTF est fait dans le navigateur ; test existant `exportGltf.test.js`, **pas joué ici**.
  **Clause 11** : il faut une vraie personne, aucun test ne la remplace.

### A29, ACAL2144 : tenue sans simulation neuve, un test ajouté
- **Clause 1** : `CoefficientDeChaleurAbsentTest.test_sans_coefficient_le_resultat_est_incomplet_et_le_dit` (champ nommé,
  ni PR, ni P75, ni P90), météo rejouée.
- **Clause 3** : le test existant partait d'une fiche déjà remplie. Ajouté : le même calepinage, d'abord incomplet, fiche
  remplie, resimulé ; identique au bit près à celui d'une fiche toujours remplie
  (`test_acal2144_la_fiche_completee_puis_resimulee_rend_le_resultat_complet_au_bit`). Vert d'emblée, aucun défaut.
- Commit 0417471778. `test_calx163_etape_thermique.py` et `test_acal_batterie_declaration.py` ensemble : 132 OK.

### A30, ACAL1286, ACAL1346, ACAL351 : pas de part serveur, à rejouer
- **Aucune des trois n'est tenue par un test que je puisse écrire** : ce sont des specs d'écran et une séance.
- **ACAL1286** : rouges du 26/12, `studio:68,92` (« + Nouveau lead » introuvable) et `mesures-ecran:1031` (brouillon recouvert
  par l'alerte). Pour cloud B, puis les six specs vertes.
- **ACAL1346** : quatre rouges de `calepinage_tactile.spec.js`. `:949` vient, selon le relevé du tri, du bandeau système vu par
  un compte super-utilisateur. `seed_demo` crée ses comptes sans ce droit (`seed_demo.py:448`) : la cause serait le compte
  de cette pile, pas le semis (non vérifié sur la pile). `:1003` est une erreur ResizeObserver sous WebKit. Pour cloud B.
- **ACAL351** : séance P1.1 à P9.3, scénarios S-A à S-H, à 1440 × 900 et 390 × 844, par l'orchestrateur ; les étapes qui
  simulent attendent le retour de la météo.

### A31, ACAL1287 : le semis fonctionne ; pourquoi les deux specs n'ont pas été jouées
- **Pourquoi** : elles sèment par `manage.py shell`. Sans `E2E_DJANGO_EXEC`, `acal10.spec.js` appelle `docker compose exec`,
  hors de portée du rejeu du 26/12.
- **Joué ici, sans Docker**, sur une base jetable : le vrai `_django.js` et les vraies fonctions de semis d'`acal10.spec.js`
  (création, document, matériel, réglage météo et sa remise, nettoyage) passent. Le matériel exige `seed_catalogue` ; sans lui,
  la spec se dit « NON JOUABLE ». Rien à corriger côté serveur.
- **Commande**, depuis `frontend`, pile levée et `seed_demo` puis `seed_catalogue` passés, base du backend dans l'environnement :

```bash
E2E_ACCEPTATION=1 E2E_BASE_URL=http://localhost E2E_DJANGO_EXEC="env -C <chemin absolu>/backend/django_core" npx playwright test --project=acceptation --trace off acal.spec.js acal10.spec.js
```

- **Pas joué** : les specs elles-mêmes (ni pile ni écran ici), et le semis d'`acal.spec.js` (deux appels ; `lier_devis` existe
  toujours avec cette signature). `PA2.5-ACAL401` simule avec PVGIS : elle attend la météo.
- **Il reste un rouge connu dans la spec** : voir « Pour cloud B ».

### A32, A33, A35, A36 : fichiers de cloud B
Les specs d'ACAL1286 et ACAL1346, `calepinage-mesures-hauteurs.spec.js` et `EtapeResultats.jsx` (ACAL2170), `ReleveVisite.jsx`
(ACAL1836) sont tous dans `git diff origin/main...origin/lot90/cloud-b-ecran`. Pas touchés, specs non jouées ici.

### A34 (ACAL351), A37 (ACAL1839), A39 (ACAL2035 clause 10, ACAL2170) : bloquées
Elles demandent d'écrire dans `frontend/**` : voir la question en tête. Joué en lecture pour A37 : `exportGltf.test.js` et
`releve/ReleveVisite.test.jsx`, 94 tests verts. Écarts à la maquette : non mesurés.

### A38, ACAL1287 : les deux specs jouées sur une pile sans Docker
Pile : gunicorn, PostgreSQL et Redis locaux, front construit avec `VITE_E2E=1`, `vite preview`, base `seed_demo` et
`seed_catalogue`. Sans clé de carte, sans MinIO, sans worker Celery, sans WebKit.
- **`acal.spec.js`, sur 48394e5884 : 8 vertes, 8 rouges** (connexion comprise). Vertes : P1.1, P1.2, P2.5, P6.1, P6.3, P2.3, P3.1.
  - ACAL250, 251, 279, 282, 311 : pas de clé de carte ici (`PUBLIC_MAPTILER_KEY`).
  - ACAL289 : le PDF du rapport reste en attente, aucun worker ici.
  - ACAL280 (l. 413) : **la spec est dépassée.** Le serveur refuse bien (409, bon motif), mais le compte de la spec est
    administrateur : l'écran ouvre « Passer outre en tant que directeur ? » avec ce motif, au lieu de l'écrire dans le
    panneau. À faire : attendre cette fenêtre et son texte, cliquer « Annuler », puis vérifier le document inchangé.
  - ACAL284 (l. 507) : l'alerte est servie par le serveur et l'écran la dit dans la carte de l'onduleur ; la ligne
    `acal284-alerte-…` du verdict n'est pas visible à l'ouverture de `?onglet=verdict-electrique`. Section repliée ou défaut
    d'écran : **pas tranché**.
- **`acal10.spec.js` : pas de résultat complet.** Un redémarrage de la machine a coupé le premier passage ; j'ai ensuite joué des
  étapes une à une. Verte : ACAL411. Rouges : ACAL401, 402, 418, 424, 425, 431, 433, 459, 460, 472. Non conclues : les autres.
  - ACAL424 : le dépôt de la photo répond 500, probablement faute de MinIO (cause non lue).
  - ACAL418, 459, 460, 472 : même message, le bouton « Enregistrer le calepinage » a disparu (cause déjà écrite, A31).
  - ACAL402 : l'inspecteur n'a pas défilé jusqu'au nombre d'onduleurs. ACAL425 : pas de ligne repère. ACAL431 : une animation
    là où la spec n'en veut pas. ACAL433 : choix paysage caché. Causes non cherchées : la spec est à cloud B.

### A40, ma section « Pour cloud B » : bloquée
Hors de la liste de B il reste `atelier/coque/projet.js` (A21) et `classification.js` (C8), tous deux sous `frontend/**`.

### A41, les deux séries de douze mois : écrites, rien corrigé
- `test_err_qjr570_ligne_composee.py`, `test_lot90_les_barres_du_pdf_et_l_etude_horaire_disent_les_memes_mois`, en échec attendu.
  Son voisin `…barres_et_etude_portent_la_meme_annee` vérifie à part ce qui est sûr (12 mois, même année à 12 kWh près).
- Mon devis d'essai donne 832 contre 1 026 kWh en janvier, pas 721 contre 889 : ces deux-là sont ceux du constat. Même rapport (0,81).

### A42, garanties d'un devis déjà envoyé : la limite était un vrai défaut, corrigé
- Un devis envoyé avant la règle, dont la prestation portait la seule durée de garantie, perdait sa ligne « Panneaux ». Tous
  les lecteurs qui ne lisent que le texte suivent maintenant la même coupure (garanties résidentielles et de pompage, garantie
  imprimée, équipements C&I, schéma unifilaire, comparaison de pose).
- Test : même fichier, `test_lot90_un_devis_deja_parti_avec_nettoyage_garde_son_html_et_ses_garanties` : rendu comparé à celui de
  l'ancienne règle. Résidentiel : même HTML, même empreinte, mêmes garanties. Pompage : même empreinte et mêmes garanties
  (HTML non comparé). Rouge avant dans les deux cas.

### A43, comptage en lecture seule : écrit
```bash
python manage.py acal_dryrun_prestation_panneau --dry-run
```
- Une ligne par ligne de devis (`devis | référence | statut | ligne | quantité`), puis le total par statut (`brouillon`, `envoye`,
  `signe`, et les autres statuts rencontrés ; `signe` = une signature électronique existe). Ni client ni désignation. Option
  `--company <slug>`. La transaction est ouverte en lecture seule : PostgreSQL refuse toute écriture. La commande doit être
  déployée pour tourner sur la production.
- Test : même fichier, `test_lot90_dry_run_n_ecrit_rien_et_liste_les_prestations_rangees_panneau`.

### A44, ACAL973 : les deux tests existent, verts
- `ventes/tests/test_dimensionnement_exemples.py`, `test_lot90_acal973_avec_facture_pdf_bloc_range_et_page_publique_au_kwh` : devis
  avec facture, 98 576 kWh dans le HTML du PDF, dans l'étude rangée et sur la page publique servie (route réelle).
- Même fichier, `test_lot90_acal973_commercial_industriel_agricole_ne_lisent_pas_la_pose` : mêmes données de rendu avec et sans pose
  simulée ; le résidentiel sert de témoin. Mutant joué (pose lue sur tous les marchés) : rouge.

### A45, ACAL2173 : tenue sur ma pile, aucune dérive
- 320 dossiers (la moitié avec devis, simulations avec série horaire de 8 760 points, périmées, absentes et anciennes),
  `GET calepinages/?page_size=50` par HTTP (gunicorn, 2 processus), trois passes sur les pages 1, 3 et 7 : **0,10 à 0,25 s**.
  Requêtes : **11 ou 12 par page** (plafond 12). Premier appel d'un processus neuf, mesuré hors HTTP : 2,8 s.
- Test : `calepinage/tests/test_calx390_budgets_requetes.py`, `test_lot90_la_page_de_50_coute_autant_a_300_dossiers_qu_a_60`.
- Limite : ma base est plus petite que la pile de revue (1 007 dossiers) ; la mesure officielle reste à refaire là-bas.

### A46, ACAL2024 : réécriture proposée du « fini quand »
D-ACAL-324 dit qu'une simulation à jour prime la conception pour un résidentiel sans batterie. Le texte actuel dit l'inverse. Au plus court :

> fini quand, pour un calepinage de lead, les taux servis viennent de la conception rangée, **sauf résidentiel sans batterie dont
> la simulation horaire est à jour (D-ACAL-324) : ils viennent alors du bilan de la simulation** ; que le verdict de batterie
> n'appelle pas `bilan_autoconsommation` ; et que `plus_petit_nombre_pour_couverture` **lit la série de la simulation rangée,
> sans en relancer une**.

- La dernière clause change pour une autre raison que D-ACAL-324 : la conception ne range pas la couverture de chaque taille.
- D-ACAL-324 est au registre « libellé à confirmer par le fondateur » : la réécriture en dépend.

### A47, ACAL2052 et ACAL2026 : les gestes sont joués par des tests
- **ACAL2052** : `calepinage/tests/test_acal_regle_de_copie.py`, `test_lot90_acal2052_le_geste_complet_vers_le_meme_lead_puis_un_autre` :
  onduleur désigné par la route de l'écran, copie vers le même lead puis un autre, aperçu ouvert puis rouvert, onduleur qui
  convient, qui ne convient pas, puis fiche incomplète complétée. Ne remplace pas la capture 1440 × 900 que la tâche demande.
- **ACAL2026** : `calepinage/tests/test_plan_par_defaut.py`, `test_lot90_acal2026_le_geste_en_ligne_de_commande` : la commande `shell`
  jouée telle quelle, 0 calepinage créé, même production que la même pose enregistrée. Seule la météo est rejouée.
- **Le geste que j'avais écrit en A10 était incomplet** : il lui manquait les produits et le mode météo de la société. Le bon
  texte est la constante `GESTE_PA25` de ce test ; la société doit avoir choisi son mode météo dans les réglages.

### A48, sections 2 et 3 du juge des coches
Tests écrits ou durcis (commit 3f2d6de9f1), verts :
- ACAL999, étude et page sur la même base : `ventes/tests/test_acal_ombrage_etude_devis.py::OmbrageEtudeDevisTest::test_acal999_niveau_15_meme_base_aux_entrees_et_a_la_page`
  (une branche qui ne vérifiait rien est retirée) ; douze mois du PDF : même fichier, `test_acal1237_meme_pdf_rendu_deux_fois_…`.
- ACAL1242 : `ventes/tests/test_l_intprev_apercu_interne.py::test_lot90_acal1242_le_jeton_interne_d_un_brouillon_repond_sans_session_ni_trace`.
- ACAL1255 : `stock/test_zpur1_politique_facturation_achat.py::test_lot90_acal1255_un_technicien_lit_la_politique_jamais_le_prix_d_achat_ni_la_marge`.
- ACAL1253 : `calepinage/tests/test_acal_regle_de_copie.py::OnduleurReprisCheminReelTest::test_lot90_la_copie_reprend_l_onduleur_du_devis_quand_la_conception_n_en_donne_aucun`.
- ACAL1219 : `ventes/tests/test_dimensionnement_exemples.py::ExemplesFondateurTest::test_lot90_acal1219_le_pdf_ne_dit_rien_d_une_facture_recalee`.

Clauses déjà prouvées par un test serveur existant :
- ACAL457 : `calepinage/tests/test_calx186_p95.py::QuantilesPubliesTest` (`test_les_quatre_quantiles_sont_publies`, `test_p99_n_est_pas_publie`).
- ACAL1923 : `calepinage/tests/test_traduction_layout.py::test_un_toit_plat_au_curseur_garde_ses_rangees`,
  `calepinage/tests/test_cal171_planche.py::PenteDuToitPlatTest`, `ventes/tests/test_acal_orientation_pose.py::ToitPlatAuCurseurTest`.
- ACAL2173 : `calepinage/tests/test_calx390_budgets_requetes.py`, les deux tests `test_lot90_…`, et la mesure A45.
- ACAL2052 et ACAL2026 : tests d'A47. ACAL2024 : A6 et A46. ACAL973 : A44. ACAL2025 : A7, décision D-ACAL-362 à confirmer.
- ACAL2178, clause 5 côté serveur, boucle du 409 et effet : `calepinage/tests/test_api_equipements.py`
  (`test_lot90_pompage_compare_pompe_et_variateur_jamais_un_onduleur`, `test_jeton_perime_et_choix_inconnu_refuses`,
  `test_un_choix_par_article_chacun_son_cote`, `test_garder_le_devis_ramene_l_onduleur_du_devis`). La carte à l'écran : cloud B.
- ACAL2035, clause 6 : tests d'A24. Le reste demande l'écran et une acceptation enregistrée.
- ACAL865, clause 3 côté serveur : `calepinage/tests/test_calx245_terre_continuite.py::CibleDeLaJustificationTest::test_lot90_dossier_a_completer_mene_a_la_premiere_case_vide`.
- ACAL1756, trois genres sans intitulé marocain : `calepinage/tests/test_cal193_pack_france.py::GenresFranceTest::test_les_trois_genres_sont_declares`.
  « Autre dossier… » est à l'écran : pour cloud B.

Hors de ma portée :
- ACAL1917 : météo en panne, écran, et peut-être une décision sur l'attente admise.
- ACAL927 : il manque le prix de l'article 1265, que seul Reda peut donner.
- ACAL1312, ACAL2166, ACAL988, ACAL1316, ACAL1350 : écran. Pour cloud B.
- ACAL1314, ACAL1835, ACAL1834 : jugement de fidélité à la maquette par un relecteur neuf.
- ACAL1426, ACAL384 : images de référence à produire et à relire.
- ACAL700, ACAL1302 : texte de la tâche à réécrire, puis mesure à l'écran pour ACAL1302.
- ACAL890, ACAL1347 : mesure de vitesse à refaire sur une machine avec carte graphique (voir A49).

### A49, seconde mesure
Pile montée depuis `origin/dev-lot90` 1f8729fe7e, base semée, machine au repos, Chromium.
- **ACAL440 : seuil de 200 ms NON tenu ici.** `calepinage-perf.spec.js`, « ACAL440: glissé », cinq mesures par passe :
  216 / 208 / 248 / 232 / 224 (médiane 224 ms) ; 248 / 224 / 240 / 248 / 224 (240 ms) ; 264 / 224 / 232 / 232 / 240 (232 ms).
  - **Aucune requête en trop : zéro requête réseau pendant le geste**, sur les cinq mesures de la dernière passe.
  - Le temps du pire geste, le relâcher : 97 à 119 ms d'attente avant le code, 27 à 31 ms de code, puis 91 à 122 ms d'affichage.
  - Cette machine n'a pas de carte graphique : le dessin 3D est calculé par le processeur (SwiftShader). C'est la cause la
    plus probable, non prouvée. Pour trancher : la même commande sur le poste de Reda, au repos. La limite de garde de 432 ms tient.
- **ACAL1819 : tenue, deux passes identiques.** 390 × 664, sans défiler : haut de la première carte à 205 px, nom du client de
  392 à 411 px. Chromium seulement : WebKit n'est pas installé ici, la trace du 15/12 (203 px) était sous WebKit.

### A50, relecture de mon diff complet
Relu par moi et par un relecteur neuf.
- **Fonction sans appelant** : aucune.
- **Test affaibli** : un, `test_conception_lead.py::_hors_catalogue`. La fin de la phrase (le geste à faire) n'était plus
  vérifiée ; elle l'est de nouveau. Aucun test sauté ; un échec attendu, celui de la question A41.
- **Chemins client d'un devis déjà envoyé : quatre défauts, une seule cause.** Pour une ligne sans rôle rangé, des lecteurs
  du nom appliquaient C8 sans la date de mise en service. Corrigés :
  1. puissance en tête des actes de chantier : 9,23 kWc devenait 8,52 sur un devis signé de 12 × 710 W avec une ligne
     « Main d'oeuvre pose panneaux 710W » ;
  2. liste du matériel du PV et du bon de livraison : « Installation des panneaux » en sortait ;
  3. page du client : la capacité de batterie passait de 5 à 10 kWh avec « Pose et installation panneaux + batterie 5 kWh » ;
  4. une puce des conditions commerciales pouvait apparaître sur un PDF déjà envoyé.
- **Trois erreurs de classement, corrigées** : « Pose et installation panneaux + batterie » n'est plus une batterie ; « Module
  Jinko 550 W garantie maintenance » et « Fourniture et pose de panneaux photovoltaïques » restent des panneaux.
- Commits : 7ef793c07a..a85cde6ebc. Le rôle lu dans un nom vit dans `ventes/domain/role_ligne.py` (contrat d'imports des
  modèles). Témoin `split_eh_bat` recapturé : quatre lecteurs de batterie changés volontairement.
- Tests : `ventes/tests/test_err_qjr570_ligne_composee.py`,
  `test_lot90_une_prestation_sans_role_range_actes_batterie_et_page_d_un_devis_deja_parti` (le devis envoyé donne ce que donnait
  l'ancien code) et `test_lot90_un_vrai_panneau_reste_un_panneau_une_prestation_jamais_une_batterie`. Le premier compare aussi le
  HTML et les puces du PDF ; il est rouge quand on retire la coupure de la puce (mutant joué).

### A51, ACAL440 : la mesure dépend surtout de la machine ; aucun correctif, seuil à réécrire

**Ce n'est pas une route.** Le glissé à 500 modules n'envoie aucune requête (5 mesures sur 5), donc aucun SQL : le serveur n'y peut rien.
(À 12 modules, 6 et 8 requêtes sont parties pendant deux des cinq gestes, cause non cherchée : la page finissait sans doute de charger.)

Cinq mesures de chaque, en alternance, machine au repos, même construction de l'écran, rendu logiciel (pas de carte graphique) :

| Modules | Pire interaction (ms) | Médiane |
|---|---|---|
| 500 | 200, 216, 224, 208, 208 | **208** |
| 12 | 184, 176, 192, 164, 176 | **176** |

Avec 40 fois moins de panneaux on ne gagne que 32 ms : 176 ms sur 208 sont le prix du geste sur cette machine. Dans la pire interaction (le
relâché, mesuré en A49) le code compte pour 27 à 31 ms, le reste est l'attente et l'affichage. Pas d'« avant / après » : je n'ai rien
corrigé, le geste vit dans `frontend/**`.

**Réécriture proposée** (je n'ai pas touché au plan) : « Fini quand, sur 500 modules : (1) aucune requête pendant le glissé ;
(2) la médiane de cinq mesures ne dépasse pas de plus de 30 % celle du même geste à 12 modules, sur la même machine et en alternance (mesuré :
18 %) ; (3) 200 ms au plus sur un poste avec carte graphique. » Le point 3 n'a pas été mesuré, je n'ai pas un tel poste. La garde de
`calepinage-perf.limite.json` reste tenue.

**Ouverture de l'atelier, routes comptées** (cinq appels par route, temps médian) : 29 lectures, 474 requêtes SQL. Le compte est le même à 12 et à
500 modules, route par route : pas de requête par panneau.

| Route de `calepinages/{id}/` | SQL | Temps SQL | Temps total |
|---|---|---|---|
| `parcours/` | 79 | 47 ms | 255 ms |
| `pret-a-envoyer/` | 67 | 40 ms | 203 ms |
| `resultat/` | 53 | 34 ms | 190 ms |
| `pret-a-envoyer/?etape=electrique` | 58 | 25 ms | 188 ms |
| `entree-electrique/` | 55 | 30 ms | 183 ms |
| `configurations-onduleur/` | 46 | 22 ms | 160 ms |
| `apercu-devis/` | 44 | 21 ms | 140 ms |
| les 22 autres | 72 | moins de 13 ms chacune | moins de 45 ms chacune |

Temps relevés en mode DEBUG, donc plus longs qu'en service. Sept routes font 402 des 474 requêtes, et l'essentiel de leur temps est hors SQL.

### A52, témoin `split_eh_bat` : quatre lecteurs, un cas réel chacun

Le témoin a été recapturé parce que l'appel est réécrit. Classement rendu par `classer_produit`, `origin/main` puis cette branche :

| Lecteur | Désignation dont la classe change | Avant | Après |
|---|---|---|---|
| `capacite_batterie_du_devis` | Pose et installation panneaux + batterie 5 kWh | panneau | installation |
| `banque_batterie_du_devis` | Main d'oeuvre pose panneaux et batterie 10 kWh | panneau | aucune |
| `puissances_batterie_des_lignes` | Transport des panneaux et de la batterie | panneau | transport |
| `rendement_batterie_des_lignes` | Maintenance panneaux et batterie | panneau | aucune |

Ne changent pas : « Batterie Deye 5 kWh », « Installation batterie 10 kWh » (batterie), « Module Jinko 550 W garantie maintenance »,
« Fourniture et pose de panneaux photovoltaïques » (panneau). Le chiffre rendu par chaque lecteur ne change dans aucun cas : la
ligne n'était pas une batterie avant, elle ne l'est pas après. Un devis déjà envoyé garde la classe d'hier (même coupure).
Test : `test_err_qjr570_ligne_composee.py::ReviserSansPerdreUneLigneTests::test_lot90_a52_les_quatre_lecteurs_de_batterie_changent_de_classe_jamais_de_chiffre`.

### A53, relecture du code serveur de cloud B : faite

Un défaut prouvé et trois remarques facultatives, sous « Pour cloud B ».

### A54, la commande de comptage d'A43 : la ligne exacte, et la preuve qu'elle n'écrit rien

À lancer sur le serveur, une fois le lot déployé (la commande n'existe pas avant) :

```bash
cd /opt/taqinor-os && docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T django_core python manage.py acal_dryrun_prestation_panneau
```

Preuve par lecture de `ventes/management/commands/acal_dryrun_prestation_panneau.py` : l.28, la transaction est mise en lecture seule
côté PostgreSQL, toute écriture serait refusée par la base ; l.35-39, un seul `filter(...).select_related(...)` ; l.43-52, une boucle qui
n'appelle que `stdout.write`. Aucun `.delay`, `apply_async`, `.save(` ni `on_commit` dans la commande ni dans les quatre modules
qu'elle lit (`classe_ligne`, `product_roles`, `regles_calcul`, `solar_classification`) : grep vide. Aucun signal n'est branché sur la
lecture d'un modèle ; le marqueur de mise en service ne se pose que dans un serveur ou un worker, jamais dans une commande
(`core/health.py::est_processus_serveur`). Test : `test_lot90_dry_run_n_ecrit_rien_et_liste_les_prestations_rangees_panneau`.
Pas lancée en production.

### A55, les deux rendus témoins rouges ici : mêmes rouges sur `main`, prouvé

Les deux tests joués sur `origin/main` a5aac50237, même machine, même base, dans un arbre à part ; `apps.ventes` chargé depuis cet arbre (chemin
vérifié). Sortie, identique sur `main` et sur cette branche :

```
FAIL: test_render_html_for_identique_au_golden   AssertionError: {'etude_production_unique': {'segments_differents': [3]}} != {}
FAIL: test_empreintes_html_identiques            AssertionError: {'industriel_qx45': '31a4aad233fd23790061…
Ran 8 tests   FAILED (failures=2)
```

Les listes complètes d'empreintes sont les mêmes au caractère près : pour ces cas, le HTML rendu par la branche est celui de `main`. Les témoins
de rendu ne sont pas modifiés par le lot. Correction de ce rapport : les 8 rouges de `test_calx182_module_par_module` cités plus haut ne
se reproduisent plus, ni sur `main` ni ici ; les 2 de `core.tests.test_parquer_app` sont rouges des deux côtés.

### A56, ACAL973 avec facture : tenue, test ajouté

- Commit 13a9c56299. Test : `ventes/tests/test_dimensionnement_exemples.py::ExemplesFondateurTest::test_lot90_a56_avec_facture_l_annee_et_les_douze_mois_sont_les_memes_partout_au_kwh`.
- Devis résidentiel de 71 kWc, facture de 2 500 MAD, pose aux douze mois inégaux, envoyé. À 1 kWh près, 94 643 kWh par an et les douze
  mois sont les mêmes dans le document `/proposal` (année lue dans le HTML ; mois lus dans la série que son graphique dessine, car
  c'est une image), dans l'étude rangée et dans la réponse de la page publique.
- Deux mutants rouges : barres au profil du pays (document et page) ; page publique seule. Dans les deux cas janvier passe à 5 062 pour 4 970.
- **Mon test d'A44 rendait le moteur de repli**, pas le document résidentiel réel. Celui-ci passe par le vrai rendu.
- Limite : la pose simulée est fournie par une doublure, et le devis part après la mise en service des barres. Un devis envoyé avant garde ses
  anciennes barres (C2) ; sans pose simulée, les mois divergent encore (question A41).

### A57, ACAL2173 : 0,16 s ici ; la cause dominante est corrigée depuis A5

1 050 dossiers semés (la pile de revue en a 1 007), chacun avec une série horaire de 8 760 points, la moitié avec devis.
`GET calepinages/?page_size=50` par HTTP, deux processus, cinq passes par page, en secondes :

| | `main` a5aac50237 | cette branche |
|---|---|---|
| page 1 | 0,44 à 0,46 | **0,16 à 0,20** |
| page 7 | 0,46 à 0,73 | **0,14 à 0,18** |
| page 20 | 0,45 à 0,47 | **0,15 à 0,49** |
| quatre pages à la fois, la plus lente | 1,21 | **0,60** |

Profil d'une page, 7 requêtes sur les deux codes :

| Étape | `main` | branche |
|---|---|---|
| lire les valeurs rangées des 50 simulations (1 requête) | 384 ms | **83 ms** |
| les 6 autres requêtes | 8 ms | 9 ms |
| Python (jugement de péremption, mise en forme) | environ 63 ms | environ 58 ms |

La cause dominante était cette lecture, qui rouvrait la même simulation plusieurs fois (A5, b6cfab1399). Pas de nouveau correctif. Le premier appel d'un
processus neuf prend 2,6 à 2,9 s, chargement du code compris.
Budget : `test_calx390_budgets_requetes.py`, `test_lot90_la_page_de_50_coute_autant_a_300_dossiers_qu_a_60` et
`test_lot90_cinquante_simulations_lourdes_ne_sont_ouvertes_qu_une_fois_chacune`.

**Je n'ai pas reproduit les 9 à 27,9 s**, même sur `main`. Le relevé de 10,7 s dit que d'autres relectures chargeaient le serveur. Limite : mes 44 simulations par
page sortent toutes « périmées ». À rejouer sur la pile de revue au repos ; si elle dépasse encore 5 s, il me faut son journal SQL.

### A58, ACAL2035 (défaut D2) : corrigée

- Commit 50b419ba0f. Le rapport nommait déjà le devis quand les productions différaient. Il se taisait quand elles étaient égales, ou sans conception
  rangée au dossier. Il écrit maintenant, par exemple : « Production retenue par le devis DEV-… : 10 340 kWh par an, lue dans son étude heure par heure. »
  Égales : « le même chiffre que cette étude ». Déjà nommé dans un tableau : seule la source s'ajoute, sans répéter le chiffre. En français et en anglais.
- Le chiffre est celui que le serveur sert (`production_devis`), sans recalcul.
- Rien sans devis lié ni devis envoyé. Rien non plus quand le devis imprime une production recalculée à son rendu : le rapport garde alors son explication.
  Un brouillon lié garde sa ligne « inscrite au devis », sans la source.
- Version du rendu 14 → 15, empreinte refigée. Tests : `test_acal_ecart_devis.py`, `test_lot90_a58_le_rapport_nomme_la_production_du_devis_recu_et_sa_source` et
  `test_lot90_a58_un_tableau_qui_nomme_le_devis_dit_aussi_la_source`, rouges sans la phrase. Modules voisins : 932 tests, 4 rouges,
  tous sur un dépôt d'image (pas de MinIO ici).

### A59, ACAL2178 clause 5 : tenue côté serveur

La réponse porte la pompe et le variateur, chacun avec le côté devis et le côté calepinage, depuis B3 (a4cb049155). Test par la route :
`calepinage/tests/test_api_equipements.py::…::test_lot90_pompage_compare_pompe_et_variateur_jamais_un_onduleur` (vert en A23).
La carte reste vide dans trois cas : aucun dimensionnement de pompage rangé au calepinage, devis qui n'est plus un brouillon, articles d'accord. Une pompe en ligne
libre, sans produit, n'est pas comparée. Si le dossier 853 ne montre toujours rien, vérifier d'abord que son calcul de pompage a été lancé. Pas rejoué à l'écran ici.

### A60, onduleur ou batterie ajoutés à un pompage : avertissement construit

- Commit 6cd5f48149. À la création et à la modification, la réponse porte un avertissement par ligne ; rien n'est refusé ni retiré.
- Le variateur de pompage n'est jamais signalé, même si son nom contient « onduleur ». Seul le marché agricole est visé, comme le contrôle de nuit.
- Tests par la vue : `test_agr217_tva_base_legale.py::OnduleurOuBatterieAuPompageTests` (modification, création, maison sans avertissement).
- Pas couvert : l'ajout d'une ligne par l'assistant, et la route `lignes-devis/`, que je n'ai trouvée dans aucun écran.

### Les deux rouges de la CI (part 2) : corrigés

- `test_forme_des_alertes` : mon A60 rendait `devis` obligatoire dans `_alertes_d_ecriture`. Il est facultatif, le test n'est pas touché (7fd1f89c0a).
  Trois appels dans le dépôt : les deux de la vue passent le devis, le troisième est ce test.
- `test_aucune_hausse` : `devis_apercu.py` lit le rôle rangé par `services/equipements.py`, qui importait déjà ventes. 46 fichiers, plafond
  inchangé (886b291c29). `arbitrage_devis.py` n'importe pas ventes : il ne le cite que dans un commentaire.

### A61, un vrai panneau qui parle d'entretien (M1) : corrigée

- Commit 6ac402de97. Un mot de travail écrit après le panneau, après « fourniture » ou nié (« sans maintenance ») ne fait plus une prestation.
  Un kit chiffré en kWc non plus.
- Test `test_err_qjr570_ligne_composee.py::…::test_lot90_a61_un_panneau_qui_parle_d_entretien_reste_un_panneau` : les sept noms du critique et
  quatre autres sont des panneaux ; neuf prestations, dont « Nettoyage des panneaux », n'en sont pas.
- Catalogue de semis : aucun panneau ne change. Une batterie « … sans entretien, usage solaire » n'est plus vue comme une prestation ; elle reste une batterie.
- Reste ambigu, et choisi : « Panneaux solaires : nettoyage annuel » (le travail après le panneau) est un panneau, comme sur `main`.

### A62, fausse alerte 82-21 (M2) : corrigée, sans coupure

- Commit 2a7a7f5689. La liste figée est relue par la règle du jour, comme le devis en face. Une coupure sur la date du devis aurait laissé la fausse
  alerte sur une révision créée après la mise en service. La liste figée en base n'est pas réécrite.
- Test `test_ciq620_equipements_figes.py::…::test_lot90_a62_un_nettoyage_fige_hier_n_est_pas_une_modification`, rouge sans le correctif. Un vrai changement
  d'onduleur alerte toujours.
- Le critique citait aussi `pompage.py::facture_du_devis` : il passe par la coupure de C8, un devis déjà parti garde son compte. Pas de test propre ; les
  tests agricoles voisins sont verts.

### A63, réponse selon que le produit est chargé (M3) : corrigée

- Même commit qu'A61. Une ligne rangée « panneau » dont le nom désigne un panneau en est un, sans lire le produit. Rangée « panneau » sous un autre nom
  (« Nettoyage annuel »), elle fait lire le produit.
- Test `…::test_lot90_a63_meme_reponse_que_le_produit_soit_charge_ou_non`, rouge sans le correctif ; il vérifie aussi qu'un vrai panneau n'ajoute aucune requête. Ma
  première version en ajoutait trois à l'aperçu de resynchronisation (245 pour 242) : retirée.
- Conséquence : une ligne rangée « panneau », nommée « Panneau 550 W » mais liée à un article de service, reste un panneau, comme sur `main`.
  L'écran la lit comme une prestation (cas « Panneau 550 W » / « Installation » de son test).

### A64, « 11 panneaux pour 9 » : C16 le couvrait déjà

- Le code rejoué, 2426f9751, ne contient ni e5139df618 ni f97cb07a81 (`git merge-base --is-ancestor`).
- Test par la route `ecarts-devis/` (e9e95bb50d) : `test_api_equipements.py::…::test_lot90_a64_un_nettoyage_range_panneau_n_est_pas_compte`. 9 avec C16 ; en retirant
  C16, `11 != 9`. La pose du calepinage est fournie par une doublure. À rejouer à l'écran sur les devis 907 et 919.

### A65, les deux points « à aligner » : corrigés, sous la coupure de C8 (940c8db5da, 926d5a16f4)

- **(a) Étude commerciale et industrielle.** `economie_ci._est_panneau` lit maintenant la règle de `classe_ligne`. Un panneau dont la ligne s'appelle « Entretien
  inclus » compte : 18 panneaux au lieu de 0 dans le test. Un nettoyage ne compte toujours pas.
- **(b) « Structure de montage pour panneaux »** (et « Structure aluminium pour pose de panneaux ») est rangée `structure` par `classer_produit`, et n'est plus
  ni un panneau ni « rien ». Son nombre suit donc la règle de la structure : une par panneau posé en surélévation, **zéro** quand la pose est affleurante. Il ne
  suit pas le compte de panneaux comme une ligne de panneaux. « Pose de la structure et des panneaux » reste un travail.
- **Devis déjà envoyés** : inchangés. `pipeline._categorie_soeur` ne passait pas par la coupure ; il y passe. Les deux tests rejouent un devis envoyé avant la clé.
- **Tests** : `ventes/tests/test_err_qjr570_ligne_composee.py`, `test_lot90_a65_un_panneau_renomme_est_compte_par_l_etude_economique` et
  `test_lot90_a65_la_structure_pour_panneaux_suit_sa_regle_jamais_le_compte`. Trois mutants (chaque fichier remis à hier) : rouges (`0 != 18.0`,
  `[None, None] != ['structure', 'structure']`, `['0', '0'] != ['3', '3']`).
- **Catalogue de semis** : `classer_produit` avant et après sur les 810 textes de ma liste (les 806 noms compris) : aucune différence.
- **Modules voisins** : 71 modules qui lisent un classement ou l'étude C&I. Tous joués en entier, en passes séparées : aucun rouge.

### A66, ACAL2173 à l'écran : 44 appels par ouverture, les 24 vignettes dominaient ; corrigé (fa9802cf8e, c10e9e8c0f)

**Pourquoi 9 à 27,9 s le 26/12 et 0,16 à 0,49 s chez moi : ce n'est pas le même code.** La mesure du 26/12 porte sur 497c21adc, et A5 (b6cfab1399) n'y est pas
(`git merge-base --is-ancestor` : non). Elle visait l'appel `?page_size=50` lui-même, dont chaque simulation était décompressée douze fois. C'est ce
qu'A5 a corrigé. La mesure du 27/12, après A5 (`preuves/L90D-A5.md`), donne 1,4 et 3,3 s à l'écran. L'écran demande d'ailleurs 24 lignes, pas 50.

**Ce que l'écran appelle vraiment**, relevé par le navigateur sur l'écran construit (`/calepinage`, 1 050 dossiers, 30 avec une simulation de 3,3 Mo, 3 processus de
4 fils comme en production, ordinateur à 4 cœurs, tests en parallèle) :

| Appel | Nombre | Temps, 1re ouverture | Qui le demande |
|---|---|---|---|
| `calepinages/<id>/roof-image/fichier/` | **24** | avant : 167 à 1 153 ms, **17,1 s cumulées** ; après : 54 à 629 ms, 5,8 s | une vignette par carte |
| `calepinages/?page_size=24` | 1 | 411 ms (360 avant) | la liste, compteurs compris |
| `stock/produits/?page_size=1` | 1 | 380 ms | cadre de l'ERP |
| `notifications/attention-summary/` | 2 | 266 et 326 ms | cadre |
| `parametres/` | 1 | 249 ms | cadre |
| `core/theme/courant/` | 1 | 234 ms | cadre |
| `notifications/messages-accueil/a-lire/` | 1 | 206 ms | cadre |
| `core/maintenance-windows/actives/` | 1 | 179 ms | cadre |
| `entites/entites/mes-entites/` | 1 | 175 ms | cadre |
| `notifications/notifications/?unread=0` | 1 | 162 ms | cadre |
| `monitoring/configs/co2-fleet/` | 1 | 150 ms | cadre |
| `adminops/impersonation/session-active/` | 1 | 145 ms | cadre |
| `users/` | 1 | 129 ms | noms des responsables |
| `reporting/notifications/` | 1 | 112 ms | cadre |
| `notifications/notifications/unread-count/` | 1 | 66 ms | cadre |
| `auth/me/`, `adminops/tracker-usage/`, `parametres/traductions/effective/`, `core/health/ready/`, `core/jobs-status/` | 5 | 37 à 48 ms | cadre |

- **Cause corrigée** : pour servir un fichier image, la route chargeait tout le dossier, donc la simulation entière. 24 fois par ouverture, sur les douze fils du serveur.
  Elle ne lit plus que les colonnes légères. Seule, une vignette répond en 16 ms (médiane), 30 ms au pire. La dernière image arrive 2,2 s après l'ouverture,
  contre 3,4 s. À la seconde ouverture, le navigateur les a gardées (4 à 15 ms).
- **La liste après correction** : `?page_size=50`, onze pages réparties sur les 1 050 dossiers, médiane 0,18 s, pire 0,48 s ; second passage 0,16 et 0,45 s. La clause « moins de
  5 s pour 50 lignes » tient ici. La mesure sur l'ERP d'essai chargé reste à refaire.
- **Test** : `calepinage/tests/test_api_image.py::ActionRoofImageTest::test_lot90_la_vignette_ne_recharge_pas_la_simulation`, rouge sans le correctif
  (`"resultat" unexpectedly found`). Module entier : 7 tests, OK.
- **Limites** : pas de MinIO ici, donc le temps de lecture du fichier n'est pas compté. L'écran relevé est celui de ma branche.
- **Pour cloud B, sans urgence** : charger les vignettes des cartes hors écran à la demande (`loading="lazy"`), et l'écran relance une fois la liste après 20 s d'attente
  (`lireAvecReprise`), ce qui double la charge d'un serveur déjà lent. `attention-summary/` part deux fois.

### A67, les coches candidates côté serveur

La liste reconstruite depuis les plans : 87 tâches non cochées sur `origin/main`, 77 ici (dix fermées sur le lot), 43 une fois retirées celles de `juge-des-coches.md`. Trente-deux
demandent un écran, un spec, une acceptation en direct ou une décision du fondateur (`GATED`). Voici les onze qui touchent au serveur. Tous les tests cités ont été joués
verts aujourd'hui, modules entiers.

| Tâche | Clause du « fini quand » | Preuve | Verdict |
|---|---|---|---|
| ACAL2044 | vingt simulations différentes dans un processus, sous un plafond écrit dans le test | `test_acal_empreinte_simulation.py::test_vingt_simulations_la_memoire_ne_grossit_pas_au_dela_du_plafond` (étiquette `slow`, jouée à part : OK en 16 s), `::test_vingt_simulations_le_cache_reste_borne`, `::test_acal2044_le_cache_reel_du_processus_porte_la_borne_apres_vingt_simulations` | TENUE |
| ACAL2044 | preuve en direct : `remplir_conceptions --ecarts-sans-toit --limite 60` dans 1 500 Mo, sur la copie de la production | je n'ai pas cette copie | MANQUE |
| ACAL2060 | le retrait lit un instant posé une fois par le déploiement | `test_regles_calcul_nouveaux_rendus.py::InstantRetraitCoupuresTests` (cinq tests) et `test_regles_calcul_rendu_origine.py::test_annexe_avant_et_apres_la_pose_de_l_instant_reel` | TENUE |
| ACAL2060 | aucune date écrite pour ces deux coupures | `RETRAIT_COUPURES_LOT21_LE` : 0 occurrence dans le code ; `test_retrait_du_schema_a_l_instant_reel_du_deploiement` | TENUE |
| ACAL2060 | question de `RETRAIT_COUPURES_LE` posée avec sa cause | elle est posée et répondue : `docs/claude-memory/calepinage-decisions-fondateur.md` l.160, aucune signature entre cette date (23:00 UTC) et le déploiement (23:24 UTC), constante gardée. Pas d'entrée dans `decisions.yml` | TENUE |
| ACAL2060 | preuve en direct PA2.3 : l'annexe d'un devis envoyé et d'un signé, en captures | aucune capture | MANQUE |
| ACAL2149 | la commande imprime les devis touchés sans rien écrire | `test_acal_ecart_devis.py::test_lot69_liste_des_devis_deux_productions_lecture_seule` | TENUE |
| ACAL2149 | la liste est montrée au fondateur | jamais montrée | MANQUE |
| ACAL2150 | un écart arrondi à zéro n'imprime aucune mention | `test_acal_ecart_devis.py::test_lot69_un_ecart_arrondi_a_zero_ne_porte_aucune_mention` et `::test_acal2150_la_carte_de_l_assistant_ne_recoit_aucun_ecart_a_zero` | TENUE |
| ACAL1201 | le m³/jour d'un brouillon de niveau 15 suit le plan servi | `test_agr123_rafraichir_pompage.py::PoseReellePompageTests::test_niveau_15_m3_jour_de_la_pose_besoin_inchange` | TENUE |
| ACAL1201 | un devis envoyé garde le sien après une nouvelle simulation | `…::test_envoye_garde_son_m3_jour_apres_re_simulation` | TENUE |
| ACAL1201 | niveau 14 ou moins : dérivées et empreinte identiques | `…::test_niveau_14_derivees_et_empreinte_identiques` | TENUE |
| ACAL2019 | le bouton et l'enregistrement passent par le moteur, aucun appel direct | `test_calx5_simulation.py::SimulationParLeMoteurTest` et `test_moteur_async.py` (cas ACAL2019) au niveau 15 | TENUE |
| ACAL2019 | la même clause sous le niveau 15 | l'appel direct reste, voulu par D-ACAL-97 (`views/simulation.py`, `simulation_auto.py`) ; le libellé cité par la tâche est périmé (D-ACAL-146) | texte à réécrire |
| ACAL1606 | la perte envoyée à PVGIS exclut réflexion, température, éclairement, spectre | `test_calx195_validation.py::test_la_perte_envoyee_exclut_iam_et_thermique` et `::test_acal1606_le_poste_principal_est_nomme_par_l_appelant_et_le_bloc_se_range_tel_quel` | TENUE |
| ACAL1606 | la tuile du calepinage 1898 n'affiche plus + 17,3 % | écran ; phrase remplacée par ACAL1933 | MANQUE |
| ACAL1675 | 400 au lieu de 409 | sans objet : D-ACAL-360 garde 409, plage nommée par son rang (`test_calx190_autoconsommation.py`) | contestée, à confirmer par le fondateur |
| ACAL464, ACAL2147, ACAL2148 | fiches de module, production du rapport, option batterie | `GATED` : champs du plan stock, puis liste à montrer au fondateur | hors périmètre |

Prêtes à cocher sur leur « fini quand » : **ACAL1201 et ACAL2150**. **ACAL2044 et ACAL2060** le sont aussi si une preuve par tests suffit à la place de la preuve en direct (D-ACAL-230 le
permet pour une tâche sans écran ; ACAL2060 touche un PDF). Rien n'a été construit pour A67 : aucune clause serveur ne manquait de test.

### A68, ACAL2026 : le geste en ligne de commande est joué ; il n'écrit rien

Joué par `manage.py shell` (`GESTE_PA25`, le texte exact de `test_plan_par_defaut.py`) sur ma base semée de 1 050 dossiers. La connexion était mise en **lecture seule** par
PostgreSQL : une écriture aurait fait échouer le geste. Seule la météo est rejouée, PVGIS étant en panne.

```
pente non dite : pente_deg 20.0, 30 panneaux, 21,3 kWc, azimut 180, moteur 3.1.0, production 142.0, complete True
pente 18       : pente_deg 18.0, 30 panneaux, 21,3 kWc, azimut 180, moteur 3.1.0, production 141.2, complete True
CREES 0
27 requêtes, 0 écriture ; 752 tables comptées avant et après : aucune différence
```

La production est petite parce que la météo rejouée ne couvre que quelques heures : c'est une preuve de chemin, pas un chiffre. Le toit supposé ne porte aucune ombre proche, et la même pose
enregistrée à plat plein sud rend la même production (`test_lot90_acal2026_le_geste_en_ligne_de_commande`, vert).

**Sûr sur la production ?** Oui pour les données : rien n'est écrit en base. Trois précautions. (1) Il appelle PVGIS pour de vrai et, si PVGIS est en panne, il pose
un repère de panne temporaire dans le cache partagé : les autres simulations n'appellent plus cette source tant qu'il dure. (2) Il prend la **première** société, qui doit avoir une fiche de module de 710 Wc et une fiche d'onduleur,
sinon il s'arrête sur une erreur Python. (3) Sans mode météo réglé, il refuse avec « Choisissez le mode météo » (vu ici avant réglage). Je ne l'ai pas joué en production.

### A69, la fenêtre de déploiement : mêmes chiffres, clé absente puis posée (test ajouté, 7c788c217d)

| Clé neuve du lot | Ce qu'elle ouvre | Qui la pose |
|---|---|---|
| `en-service:ventes.barres_de_la_pose` | les 12 barres suivent la pose | le **démarrage** : à la toute première connexion à la base d'un processus qui sert (gunicorn, uvicorn, daphne, celery) |
| `en-service:ventes.prestation_jamais_panneau` | une prestation n'est plus un panneau (C8, A65) | la même écriture, en une fois |

- Ni une migration, ni une première lecture, ni une commande : `migrate`, `shell` et `test` ne posent rien. Le premier processus gagne, les suivants ne changent rien. Si la mise en ligne
  échoue et revient en arrière, `scripts/auto-deploy.sh` efface les clés posées dans ce cycle.
- **Clé absente, devis envoyé** : lu comme parti avant, donc avec la règle d'hier. **Clé posée ensuite** : sa date d'envoi est antérieure, donc encore la règle d'hier. Mêmes chiffres. Un brouillon lit
  toujours la règle neuve.
- **Test** : `ventes/tests/test_acal_ombrage_etude_devis.py::OmbrageEtudeDevisTest::test_lot90_a69_un_devis_envoye_pendant_le_deploiement_garde_ses_chiffres`. Le même devis, avec pose
  simulée et nettoyage × 2 : données du PDF et empreinte identiques dans les deux états (26 panneaux comptés, barres d'hier) ; envoyé après la clé, 24 panneaux et barres de la pose. Module entier :
  35 tests, OK. Mutant (clé absente lue comme règle neuve) : rouge.
- **Reste un trou étroit, non testé** : pendant le remplacement des conteneurs, un ancien processus encore vivant peut envoyer un devis juste **après** la pose de la clé. Ce devis sort
  avec l'ancienne règle et serait relu avec la neuve. Il faut un devis avec une ligne de nettoyage, ou une pose simulée, envoyé dans ces secondes. Déployer hors des heures de travail suffit.

### C18 à C22

| Tâche | État | Commit | Test |
|---|---|---|---|
| C18 double signalé même quand l'article est classé | corrigée, puis remplacée par D4 à la révision ; l'avis reste sur un devis retouché et sur la copie | 819f5ffdbb | `test_err_qjr570_ligne_composee.py::…::test_lot90_c18_le_double_est_dit_meme_quand_l_article_est_classe` |
| C19 un nettoyage vendu sous l'article « Installation » prenait son barème (350 devenait 5 000 HT) | corrigée | c10dc086be, a422d20a1d, 8afabcd0a4 | `…::test_lot90_c19_un_nettoyage_n_herite_pas_du_bareme_de_l_installation` |
| C20 l'avertissement de C17 aussi sur `POST` et `PATCH devis-lignes/` | corrigée ; la réponse porte toujours `alertes: [{code, message}]` | 99a140925c | `…::test_lot90_c17_pompage_onduleur_et_batterie_ajoutes_a_la_main` |
| C21 variante × 1,5 et structures | analysée : déjà sur `main`, pas dû au lot | aucun | rejoué sur les deux codes |
| C22 « Préparation en cours » du rapport d'étude | analysée : jamais sans fin | aucun | `test_acal_rapport_etude_servi.py` |

**C21.** Un devis de 18 panneaux, variante × 1,5, route `dupliquer-variante`, joué sur `main` et sur le lot :

- Même résultat des deux côtés quand les structures ont leur rôle : 18 panneaux deviennent 27, et une seule ligne de structure suit (la principale). Une seconde ligne ne bouge pas (acier 6 reste 6),
  « Kit fixation toiture » reste à 18, et un « Rail alu » rangé en structure reste à 18 pendant que ses socles passent de 36 à 54.
- Une différence, à l'avantage du lot : « Structure de montage pour panneaux », sans rôle, était comptée comme un panneau sur `main` (36 panneaux, onduleurs à 6, socles à 108). Le lot rend 27.
- **Question pour le fondateur, elle change le prix des variantes** : « Dans une variante plus grande ou plus petite, toutes les lignes de structure et le kit de fixation doivent-ils suivre le nombre de
  panneaux ? » Je recommande oui.

**C22.** La première demande lance une seule préparation et répond 202 « en cours ». Les suivantes attendent la même. Un échec répond 409 avec sa raison, une fois, puis la demande suivante relance. File
injoignable : 409 tout de suite. Si le processus meurt en route, « en cours » dure 15 minutes au plus (`PERIME_S` = 900), puis 409. Le rendu prend 90 à 120 s.

### Les six réponses du fondateur (D-ACAL-384 à 389)

| Réponse | État | Commit | Test |
|---|---|---|---|
| D1, D-ACAL-384 : les 12 barres suivent l'étude heure par heure | construite | c073163032 | `test_err_qjr570_ligne_composee.py::…::test_d_acal_384_les_douze_barres_suivent_l_etude_horaire`, deux mutants rouges |
| D2, D-ACAL-385 : onduleur ou batterie à la main sur un pompage, accepter et avertir | construite (C17, C20) | 99a140925c | cité en C20 |
| D3, D-ACAL-386 : m³/jour d'un brouillon de pompage sur les pans dessinés | construite | 2b78af9645 | `test_agr123_rafraichir_pompage.py::PoseReellePompageTests`, les trois `test_d_acal_386_…`, un mutant rouge |
| D4, D-ACAL-387 : l'ancienne ligne sans rôle qui fait double est retirée | construite, à la révision | c2dd7d4f0c | `…::test_d_acal_387_l_ancienne_ligne_qui_fait_double_part_et_c_est_dit` |
| D5, D-ACAL-388 : réécrire le seuil d'ACAL440 | texte proposé ci-dessous | registre 3d2f59e008 | |
| D6, D-ACAL-389 : garder le 6 décembre | rien à construire ; tient tant qu'aucune signature n'est tombée entre cette date et la mise en ligne | registre 3d2f59e008 | |

**D3, l'écart chiffré.** Devis d'essai : pompe 7,5 CV, 10 panneaux, besoin de 135 m³/jour. Météo **simulée dans le test** (PVGIS est en panne) : ces chiffres montrent le sens et l'ordre de grandeur,
pas une vraie irradiation.

| Pans dessinés | m³/jour imprimé |
|---|---|
| référence du site, 20° sud (avant) | 143,5 |
| 35° | 87,3 |
| 45° | 57,1 |

Seule l'eau suit les pans ; le champ, la pompe et le variateur ne bougent pas. Sans GPS ou sans réponse de PVGIS, la référence du site reste, avec sa raison. Un devis envoyé garde son volume.

**D4, ce qui se passe.** À la révision d'un devis non retouché, la ligne part et la réponse le dit : `revision.lignes_changees[]` porte `motif: « retirée : faisait double avec « X » »` et `prix_avant`. Un devis
retouché à la main n'est pas recomposé : la ligne reste, avec l'avis « peut faire double ». Le nettoyage reste toujours.

**D5, le nouveau « fini quand » d'ACAL440 :**

> fini quand, sur un champ de 500 modules et un vrai rendu WebGL, (1) aucune requête serveur ne part pendant le glissé d'un panneau, et (2) la médiane de cinq pires interactions ne dépasse pas de plus de 30 %
> celle du même geste à 12 modules, mesurée en alternance sur la même machine et dans la même passe ; les dix mesures et la charge de la machine sont consignées.

Mesuré en A51 : aucune requête, et 208 ms contre 176 ms, soit 18 %. À écrire par cloud B dans `frontend/e2e/calepinage-perf.spec.js` : le témoin à 12 modules et le compteur de requêtes n'y sont pas encore.

### A70, relecture adversariale des fichiers non lus par le critique

| Fichier | Changement | Risque | Preuve |
|---|---|---|---|
| `conception/moteur.py` | le module et l'onduleur simulés sont lus par le rôle ; le refus nomme l'onduleur désigné (C1) | un nettoyage pris pour le module. Interne au lead, aucun chiffre client direct | mutants rouges : `(1, …) != (2, …)`, et `test_pvcompat_verdicts` pour C1 |
| `conception/valeurs.py` | rôle rangé d'abord ; le ratio DC/AC servi est le ratio jugé (A14) | 14,59 affiché au lieu de 0,97. Écran interne | mutants rouges : `14.586 != 0.972` |
| `domain/apercu_etude.py` | rôle rangé d'abord | compte de panneaux d'un aperçu | mutant rouge |
| `domain/comparaison_pose.py` | compte de panneaux sous la coupure ; barème par panneau (C19) | la page client lit un bloc **rangé** par la commande `comparer_pose` : elle ne change pas toute seule | deux mutants rouges (règle, coupure) |
| `selectors_calepinage.comparaison_calepinage_devis` | même compte | brouillon seulement pour appliquer ; lignes du devis reçu, donc de sa société | même fonction `texte_de_panneau` |
| `management/commands/comparer_pose.py` | aucun | sans `--company`, la commande parcourt toutes les sociétés. C'est voulu, elle se lance à la main | lecture du code |
| `pompage.facture_du_devis` et ses trois lecteurs (`etudes_lignes`, `pompage_resync`, `economie_pompage`) | rôle avec coupure (A62) | un nettoyage × 2 agrandissait le champ d'un pompage, 12 panneaux au lieu de 10, donc l'eau imprimée | deux mutants rouges : `(12, 2) != (10, 1)` et l'inverse pour un devis parti |

- **Devis déjà partis** : les cinq lecteurs rendent leur lecture d'hier pour un devis envoyé avant la règle, c'est dans les mêmes tests.
- **Le défaut trouvé est dans mes tests, pas dans le code** : huit de ces neuf changements n'avaient, dans les sept modules que j'ai joués, aucun test qui tombait sans eux. Trois tests ajoutés (634de45722) :
  `test_classification_parite.py::…::test_lot90_a70_une_prestation_n_est_le_module_d_aucun_lecteur`, `…::test_lot90_a70_la_conception_sert_le_ratio_juge`,
  `test_agr123_rafraichir_pompage.py::NettoyageHorsDuChampTests::test_lot90_a70_un_nettoyage_ne_compte_pas_dans_le_champ_facture`. Les neuf mutants rejoués ensuite sont tous rouges.

### A71, ACAL1201 et ACAL2150, clause par clause

**ACAL2150** (`PLAN_AUDIT_CALEPINAGE.md`) — la ligne complète :

> - [ ] ACAL2150 — **Ne porter aucune mention d'écart quand l'écart du devis s'arrondit à 0,0 % ; fini quand un écart arrondi à zéro n'imprime aucune mention** : Constat : reste de l'arrêt au lot 68 ; code écrit au lot 69 (commit dbba130e13). Given un écart devis arrondi à 0,0 % When on lit la mention d'écart Then elle est absente. Persistance : n/a — affichage ou calcul sans nouvelle donnée. Emplacement : `backend/django_core/apps/calepinage/services/ecart_devis.py::_ecart_devis_et_motif`. Test rouge d'abord : `backend/django_core/apps/calepinage/tests/test_acal_ecart_devis.py::test_lot69_un_ecart_arrondi_a_zero_ne_porte_aucune_mention`. Code net : n/a — code déjà écrit au lot 69, commits cités au constat. Appelants : n/a — aucune modification. Assertions existantes : n/a — aucune modification en dehors des tests du lot 69 cités. Jumeaux : n/a — aucune tâche voisine. Listes figées : n/a — aucune liste figée. Contrat partagé : n/a — aucune route nouvelle. Hors périmètre : n/a — voir D-ACAL-315 à 320 pour les questions ouvertes. Preuve en direct : devis à écart nul, lecture de la carte d'écart. Code écrit au lot 69 (PR 1715), preuve à l'écran à faire. Files: `backend/django_core/apps/calepinage/services/ecart_devis.py`, `backend/django_core/apps/calepinage/tests/test_acal_ecart_devis.py` (ROUTINE) (@model: sonnet)

| Clause | Preuve | Verdict |
|---|---|---|
| « fini quand un écart arrondi à zéro n'imprime aucune mention » | `test_acal_ecart_devis.py::test_lot69_un_ecart_arrondi_a_zero_ne_porte_aucune_mention`, `::test_acal2150_le_rapport_n_imprime_aucune_ligne_d_ecart_a_zero` (rapport en français et en anglais) | TENUE |
| Given 0,0 % / Then la mention est absente | les mêmes ; 4 808,2 et 4 808 kWh, écart −0,004 %, mention vide ; témoin à 4 000 kWh, mention présente | TENUE |
| test rouge d'abord, celui que la ligne nomme | il existe et passe (module entier, 63 tests, OK) | TENUE |
| preuve en direct : « devis à écart nul, lecture de la carte d'écart » | côté serveur, `::test_acal2150_la_carte_de_l_assistant_ne_recoit_aucun_ecart_a_zero` | **DEMANDE L'ÉCRAN** : le 26/12 le Copilote n'avait rien répondu en 60 s |

**ACAL1201** (`PLAN_AUDIT_DEVIS.md`, pas le plan calepinage) — la ligne complète :

> - [BLOCKED: code livré le 2026-11-22 sur dev-acal-lot2 ; preuve en direct due à ACAL1031 (acceptation de la vague 2)] ACAL1201 — **Faire calculer la production d'eau d'un NOUVEAU devis agricole de niveau 15 sur le plan réel des panneaux : `etudier_pompage` passe `profils_horaires_pose` au calcul heure par heure d'une pompe neuve, range le plan dans `pvgis_fige.plan`, publie `production.plan_irradiation` et fait entrer le plan dans l'empreinte ; fini quand le `m3_jour` rangé d'un brouillon de niveau 15 suit le plan servi, qu'un devis envoyé garde le sien après une re-simulation, et qu'un devis de niveau ≤ 14 rend ses dérivées et son empreinte à l'octet** : Constat : C-ACAL-L5-1201 (C1, S2, STATIQUE (lecture du 21/11 sur 684d77f02)) — D-ACAL-46 ; lu : le m³/jour imprimé est `m3_jour`, production du mois critique (`backend/django_core/apps/ventes/domain/pompage.py::derivees_de_l_etude`), rangé par `backend/django_core/apps/ventes/domain/pompage.py::rafraichir_etude_pompage_devis`, calculé par `backend/django_core/apps/ventes/domain/pompage.py::etudier_pompage` sur les profils de `_site_du_calcul` (PVGIS, 30° plein sud), relu par `backend/django_core/apps/ventes/quote_engine/agricole/synthese.py::synthese_agricole` ; ces profils servent aussi `backend/django_core/apps/ventes/domain/pompage.py::_besoin` et les heures-pic de `_conception` : le besoin déclaré (D-AGR-3) reste tel quel ; une pompe existante calcule sur son débit DÉCLARÉ (`_systeme_facture`, D-AGR-7, D-AMOT-7) ; Priorité : P1. Given un brouillon agricole de niveau 15 (posé par le test tant qu'ACAL1001 n'a pas activé le niveau), pompe neuve à courbe, `plan_pose_pompage` rendant deux pans et `profils_horaires_pose` des profils distincts de ceux du site When `rafraichir_etude_pompage_devis` calcule Then `commun['profils_horaires']` (tailles, champ, système facturé) reçoit les profils de la pose, tandis que `_besoin` et les deux `_conception` gardent les profils du site ; `production.plan_irradiation` = `{source: 'pose_calepinage', pans, plan_reference: null, motif: null}` (forme d'ACAL1198, ajoutée aussi à `exemple`) et `source_irradiation` reste `pvgis` ; `pvgis_fige.plan` range le plan, et `derivees_de_l_etude` ne garde le `pvgis_fige` rangé que si lat, lon ET `plan` sont égaux ; `_empreinte` gagne la clé `plan_pose` seulement quand un plan est servi ; pompe existante, pompe sans courbe, plan `None` ou profils `None` : profils du site, `source: 'site_reference'`, `plan_reference` = `{inclinaison_deg: PVGIS_ANGLE_DEG, aspect_deg: PVGIS_ASPECT_DEG}` (constantes de `backend/django_core/apps/parametres/pvgis_profils.py`, lues jamais recopiées) et le motif (`diagnostic_plan_pose_pompage` ou « pompe existante : débit déclaré ») ; repli plat : `source: 'repli'`. Chiffre client : nouveaux rendus seulement ; devis déjà envoyés inchangés ; écarts montrés à Reda avant activation (ACAL1203, ACAL1000, ACAL1001). Persistance : `etude_params.pvgis_fige.plan` et `etude_params.production.plan_irradiation` des nouveaux rendus de niveau 15, écrits par l'écrivain existant (`etude_schema.ecrire`) ; aucune migration ; aucun devis existant réécrit. Emplacement : `_site_du_calcul` (≈ 8 l.), `etudier_pompage` (≈ 8 l.), `_forme_production` (≈ 3 l.), `derivees_de_l_etude` (≈ 4 l.), `_empreinte` (≈ 4 l.), `rafraichir_etude_pompage_devis` (≈ 3 l.). Code net : lignes nettes ≤ 35 dans `backend/django_core/apps/ventes/domain/pompage.py` (1 726 l.). Appelants : `etudier_pompage` ← `creation_auto_agricole.py::_build_devis_auto_agricole` (sans devis : site), `rafraichir_etude_pompage_devis`, `backend/django_core/apps/ventes/economie_pompage.py::economie_pompage_pour_devis`, `etude_pompage_view.py::etude_pompage_preview` (4) ; `rafraichir_etude_pompage_devis` ← `etudes.py::_rafraichir_etude_pompage` (1 : lien au calepinage, resynchronisation, lignes). Assertions existantes : `backend/django_core/apps/ventes/tests/test_agr123_rafraichir_pompage.py::EtudeSuitLaPompeFactureeTests` (niveau < 15 : restent verts, dont « second appel sans changement zéro écriture ») ; `backend/django_core/apps/ventes/tests/test_agr121_etude_pompage_preview.py::ContratTests::test_reponse_conforme_au_contrat` (à réaligner par l'`exemple` du contrat) ; `backend/django_core/apps/calepinage/tests/test_agr125_parite_devis.py::PariteVolumesDevisCalepinageTest` (devis sans calepinage : reste vert). Jumeaux : ACAL1170 (résidentiel) et ACAL1195 (C&I) : même niveau, même gel ; `pvgis_fige` (même rôle de reproductibilité). Listes figées : les clés de `production` du contrat (une ajoutée) ; les clés de l'empreinte (une, seulement quand un plan est servi). Contrat partagé : `backend/django_core/apps/ventes/contract_samples/etude_pompage_preview.json` (ACAL1198) affirmé par ce test. Test rouge d'abord : `backend/django_core/apps/ventes/tests/test_agr123_rafraichir_pompage.py` (nouvelle classe « PoseReellePompageTests » : « niveau 15 + plan ⇒ `m3_jour` des profils de la pose ; besoin déclaré identique au niveau 14 ; envoyé puis plan servi changé ⇒ `m3_jour` inchangé ; pompe existante ⇒ site + motif ; pompe sans courbe ⇒ aucun m³/jour ; niveau 14 ⇒ dérivées et empreinte identiques ») ; mutants : passer les profils de la pose à `_besoin` ⇒ échec ; relire le plan vivant d'un envoyé ⇒ échec. Preuve en direct : pile locale, brouillon agricole forcé au niveau 15 (tant qu'ACAL1001 n'a pas activé le niveau, qui attend cette tâche) lié à un calepinage est-ouest simulé : PDF `/proposal` relu (m³/jour changé, mise en page de 3 pages identique) ; un devis envoyé relu : inchangé. Hors périmètre : la forme du PDF agricole (D-ACAL-41 ; la ligne d'annexe « PVGIS, profil horaire du site » reste vraie), l'onglet Pompage du calepinage, le devis automatique créé sans devis lié, relancer le calcul à chaque re-simulation (la resynchronisation existante le fait), l'ombrage du calepinage. (gen manuel 684d77f) Files: `backend/django_core/apps/ventes/domain/pompage.py`, `backend/django_core/apps/ventes/contract_samples/etude_pompage_preview.json`, `backend/django_core/apps/ventes/tests/test_agr123_rafraichir_pompage.py`, `backend/django_core/apps/ventes/tests/test_agr121_etude_pompage_preview.py` (ARCH) (@after: ACAL998, ACAL1198, ACAL1199, ACAL1200) (@lane: devis/pompage-pose) (@model: opus)

| Clause | Preuve (`test_agr123_rafraichir_pompage.py::PoseReellePompageTests` sauf mention) | Verdict |
|---|---|---|
| fini quand : le m³/jour d'un brouillon de niveau 15 suit le plan servi | `test_niveau_15_m3_jour_de_la_pose_besoin_inchange` | TENUE |
| fini quand : un envoyé garde le sien après une nouvelle simulation | `test_envoye_garde_son_m3_jour_apres_re_simulation` | TENUE |
| fini quand : niveau 14 ou moins, dérivées et empreinte identiques | `test_niveau_14_derivees_et_empreinte_identiques` | TENUE |
| le besoin et les deux conceptions gardent les profils du site | `test_acal1201_besoin_et_conceptions_gardent_les_profils_du_site` | TENUE |
| `plan_irradiation` = `{source, pans, plan_reference, motif}`, plan rangé dans `pvgis_fige.plan`, `plan_pose` dans l'empreinte | `test_niveau_15_…` et le contrat, `test_agr121_etude_pompage_preview.py::ContratTests::test_reponse_conforme_au_contrat` | TENUE, avec un ajout de D3 : `estimee` et `part` quand les pans sont seulement dessinés |
| « plan `None` : profils du site » | **remplacée par D-ACAL-386** : un brouillon sans simulation suit ses pans dessinés ; un envoyé, un niveau 14, un lieu inconnu gardent le site | `test_d_acal_386_…` ; texte à compléter au plan |
| pompe existante ou sans courbe : site et motif | `test_d_acal_386_ni_envoye_ni_sans_courbe`, `PlanDuCalculTests::test_site_et_repli_avec_motif` | TENUE |
| appelants et assertions existantes restent verts | `test_agr123`, `test_agr121`, `test_agr125_parite_devis`, `test_agr_economie_pompage` : modules entiers, OK | TENUE |
| preuve en direct : PDF relu, m³/jour changé, mise en page de 3 pages identique ; un envoyé relu, inchangé | `test_d_acal_386_ecran_et_deux_pdf_disent_le_meme_volume` lit les deux PDF, sans PVGIS réel | **DEMANDE L'ÉCRAN** et une réponse de PVGIS |

Correction de mon A67 : j'y disais ces deux tâches prêtes à cocher sur leur « fini quand ». C'est vrai du serveur seulement ; leur preuve en direct manque.

### A72, deux réécritures proposées

**ACAL2019.** Décisions : D-ACAL-97 (un seul moteur), D-ACAL-279 (les variantes et « Tout recalculer » aussi), D-ACAL-146 (le libellé).

> fini quand, au niveau de règles 15, pour un calepinage rattaché à un lead et hors appel d'offres, « Recalculer » / « Relancer la simulation », la simulation d'une variante et l'enregistrement d'une pose changée
> mettent en file la tâche du moteur unique (`relancer_moteur_calepinage` ou la file du moteur) et jamais `simuler_calepinage`.

Les exceptions sont dans `simulation_auto.par_le_moteur` : un calepinage sans lead et un appel d'offres simulent directement. Déjà tenu par `SimulationParLeMoteurTest` et `test_moteur_async.py`.
**Aucune question au fondateur** : ses deux réponses suffisent.

**ACAL1675.** Décision : D-ACAL-360, garder 409, prise par l'orchestrateur le 23/12.

> fini quand `POST raccordement` avec deux plages 16-18 et 17-19, puis avec une plage 18-16, répond 409 avec l'erreur sous `plages_plafond_injection[<rang de la plage fautive>]`, en français, sans rien écrire, et
> qu'une plage valide reste acceptée.

Tenu au niveau du service par `test_calx190_autoconsommation.py` : refus à état 409, champ `plages_plafond_injection[1]` ; plage à l'envers refusée. Aucun test ne joue le `POST` lui-même.
**Question** : « Quand deux plages horaires de plafond se contredisent, l'ERP refuse en montrant la plage fautive ; garde-t-on le code technique actuel (409),
invisible à l'écran ? » Je recommande oui.

### A73, ACAL2149 : la commande à lancer

```bash
python manage.py lister_devis_deux_productions --company-id 1 > devis_touches.csv
```

Mettre l'identifiant de votre société à la place de 1. Lignes citées de `calepinage/management/commands/lister_devis_deux_productions.py` :

- **N'écrit rien en base** : l. 302, toute la lecture passe sous `connection.execute_wrapper(garde)` ; l. 101 à 107, la garde refuse INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, TRUNCATE et COPY (l. 78) avant
  l'exécution ; l. 316 à 319, une écriture refusée est dite dans la ligne du devis. Limite : elle juge le premier mot de la requête, une écriture cachée derrière un `WITH` ne serait pas vue ; le code lu n'en a pas.
- **Ne met rien en file** : l. 237, chaque devis est lu sous `productible_seul()` et `lecture_de_liste()`, les deux portes qui coupent la relance de simulation et le premier calcul du lead ; l. 194, de même
  pour l'onduleur.
- **Épinglé par un test** (e0f03ccb38) : `test_acal_ecart_devis.py::…::test_lot69_liste_des_devis_deux_productions_lecture_seule` vérifie aucune écriture, aucun `apply_async`, aucun travail d'après
  transaction, aucun nom de client. Ma preuve porte sur la base d'essai du test, pas sur la production.
- **Sortie**, un CSV séparé par des virgules : `devis, reference, statut, date_envoi, cas, option, valeur_actuelle_kwh, valeur_future_kwh, ecart_kwh, ecart_pct, effet_economies, motif, kwc_actuel, kwc_juste,
  ecart_prix_ttc, change_au_rendu`. `devis` est le numéro interne, `reference` le numéro du devis. Le résumé (total par cas, devis qui changent, plus grand écart) sort à l'écran, hors du fichier.
- **Avant de la coller dans le dépôt public** : relire la colonne `motif` des lignes `erreur`, qui reprend le message d'exception (200 caractères au plus). Je n'ai pas vu de nom y passer, mais rien ne l'interdit.

### Pour cloud B, champs ajoutés dans cette vague

- `POST` / `PATCH devis-lignes/` : `alertes: [{code, message}]`, toujours présent, souvent vide. Aucun écran n'appelle cette route aujourd'hui.
- `revision.lignes_changees[].motif` : `''` ou « retirée : faisait double avec « X » ». À montrer dans `ChangementsVersion.jsx`.
- Étude de pompage, `production.plan_irradiation` : `estimee: true` (clé absente sinon) et `pans[].part`. `PanneauAgricole.jsx` montre déjà la source ; il peut ajouter « pans dessinés, sans simulation ».
- D5 : le témoin à 12 modules et le compteur de requêtes de `calepinage-perf.spec.js`.

### Points optionnels du critique : mon avis (rien corrigé)

- **Arrondi du taux sans batterie** : laisser. Diviser les sommes brutes est plus juste ; l'écart possible est d'une unité à la 4e décimale, à une nouvelle simulation.
- **`economie_ci._est_panneau`** et **« Structure de montage pour panneaux »** : corrigés, voir A65.
- **Commande à blanc sur toutes les sociétés** : laisser. Elle ne fait que lire, et `--company` existe.
- **Exception avalée dans `suivre_le_lien_calepinage`** : laisser. Poser un lien ne doit pas échouer à cause d'une étude, et l'erreur est journalisée avec sa trace.
- **Table `ventes_devis` en SQL brut dans `lecture_liste`** : laisser. L'ORM la traversait déjà, et c'est ce SQL qui tient les temps d'A57.

## Gardes avant la dernière poussée

**A65 à A69**, `origin/dev-lot90` (b850bce921) fusionnée : marqueurs de conflit, `flake8`, `check_forme_code`, `check_test_placement`,
`codemap_fingerprint --check`, `lint-imports` (22 contrats), `check_duplicats_litteraux`, `check_money_rounding` : verts. `ci_guards.py backend-lint-fast` : 58 gardes
vertes sur 59 ; la 59e, `lint-imports`, n'était pas sur le chemin de ce lancement (code 127) et est verte jouée à part.
Modules entiers des fichiers touchés : `test_err_qjr570_ligne_composee` (dans les voisins d'A65), `test_api_image` (7, OK),
`test_acal_ombrage_etude_devis` (35, OK). `test_acal_liste_forme` : un rouge ici, le tri par titre, rouge aussi sur mon code d'avant A65 (ordre alphabétique de ma base) ; la CI doit juger.

Le rouge `FICHIER_MUR` de `views/calepinages.py`, venu d'A66 (fa9802cf8e), est corrigé par c10e9e8c0f, sans dérogation.

**Rouge `stage-names` de la PR #1770, corrigé par 5b0a9d6fa6** : `check_test_determinism` refusait l'heure réelle dans le test d'A65. L'heure y est gelée
(`testkit.time.frozen`), rien n'est ajouté à la liste blanche. Garde verte ; module `test_err_qjr570_ligne_composee` entier : 42 tests, OK (un échec attendu, A41) ;
`economie_ci` remis à hier : toujours rouge (`0 != 18.0`). `ci_guards.py stage-names` rejoué en entier : 198 gardes vertes sur 200. Les deux rouges sont propres à cette machine :
`test_nightly_qa_scripts` (« pwsh introuvable ») et `test_ci_guards::test_feuille_neuve_jugee_par_les_tests_de_logique_pure` (« node:test interrompu », rouge aussi
sur `origin/main` ici). La CI doit les juger.

**Avant A65 :**

Rejouées après fusion de `dev-lot90` (703c51eea9) : marqueurs de conflit, `flake8`, `check_forme_code`, `check_test_placement`,
`codemap_fingerprint --check`, `lint-imports` (22 contrats tenus), `check_duplicats_litteraux`, `check_money_rounding` : verts.
`ci_guards.py backend-lint-fast` : vert, code 0. `ci_guards.py stage-names` : voir ci-dessus.

Rejoués après la fusion, modules entiers : `test_err_qjr570_ligne_composee`, `test_ciq620_equipements_figes`, `test_qx21_edition_atomique`,
`test_classification_parity`, `test_dimensionnement_exemples` (99, OK) ; `test_agr217_tva_base_legale`, `test_imports_croises_ventes`,
`test_calepinage_purete`, les modules agricoles, `test_agnr40_atomic_idempotent`, `test_adev21_portee_lignes` (392, OK) ;
`test_acal_resync_annonce`, `test_api_sync_devis`, `test_calx390_budgets_requetes`, `test_acal_ecart_devis` (206, OK) ;
`test_api_equipements` (34, OK).

Avant la fusion, sur A61 à A63 : 105 modules lecteurs d'un classement ou d'un budget de requêtes (3 170 tests). Un rouge : le rendu témoin
`test_split_devis_solar`, rouge aussi sur `main` ici (A55). Deux modules mis à part : `test_acal_dossier_reglementaire_generation` (5 rouges, dépôt de fichier,
pas de MinIO) et `test_ciq101_produit_ci` (test de migration, mes bases sont créées sans les migrations). La CI doit les juger. Après ce passage, la règle
d'A61 n'a gagné que le cas du kit en kWc.
