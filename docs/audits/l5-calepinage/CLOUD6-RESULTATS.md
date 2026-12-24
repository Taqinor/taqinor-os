# Cloud 6 — étape Résultats du calepinage (constats R104)

Branche `lot69/cloud6-resultats`, partie de `origin/lot69/base-73b` (`92cf61fe8`). Aucun fichier serveur modifié : tout est
corrigé à l'écran, en lisant ce que `GET resultat/` et `GET variantes/comparer/` servent déjà. Chaque défaut a été vérifié
à cette tête par un test écrit d'abord et vu rouge, puis vert après la correction.

## Constats

| Constat | Commit | Ce qui change à l'écran | Preuve exécutée |
|---|---|---|---|
| R104-9 (majeur) | `f43557847a` | Scène modifiée depuis l'enregistrement (signal de la coque) : un bandeau dit que les chiffres sont ceux de la pose enregistrée de N panneaux, donne le compte de la pose à l'écran quand il diffère, et le geste (enregistrer puis relancer). Le héros se nomme « … · pose enregistrée » et la phrase de la conception dit « la pose enregistrée », plus « votre pose ». | `production/lectureUnique.test.jsx`, bloc R104-9 : 2 rouges sur 3 avant, 3 verts après. |
| R104-13 | `ad3ade1562` | Une seule lecture du devis reçu (`devisRecuServi`). Quand l'étape cite un devis envoyé du lead qui n'est pas lié au calepinage, la ligne de l'annonce le nomme (« le devis … envoyé du lead n'est pas lié à ce calepinage ») au lieu de « aucun devis lié ». | `production/BandeauProvenanceProduction.test.jsx`, test R104-13 rouge puis vert ; l'ancienne assertion T4-X7-013 (« aucun devis lié » à côté d'un devis envoyé servi) est remplacée par la nouvelle phrase. |
| R104-3 | `30782bacf2` | Une seule vérité, le verdict servi (`simule`, `simulation_perimee`). Le motif rangé par le calcul sans consommation proposait « ou relancez la simulation si elle l'est déjà » à côté de « Simulation à jour » : la proposition est retirée quand le serveur dit la simulation à jour (tuile, « Mois par mois », « Où va l'énergie »). Périmée, le motif reste entier. | `production/BandeauProvenanceProduction.acal.test.jsx`, bloc R104-3 : 1 rouge avant, 2 verts après. |
| R104-4 / R104-6 | `de94366ccb` | Tuile « De la consommation » sans valeur : la raison (bloc non servi, ou motif servi) et, quand la simulation n'a eu aucun profil de consommation, le champ de la fiche du lead à renseigner pour la part couverte, l'autoconsommation et le surplus, avec le lien vers la fiche quand le lead est connu. « Où va l'énergie » ne dit plus « non calculé » sans raison. | même module, bloc R104-4 / R104-6 : 3 rouges sur 4 avant, 4 verts après. |
| R104-11 | `efb2dc3946` | La phrase et le geste servis (`batterie_du_devis_non_simulee`) restent sur chaque état : part d'une autre taille, part non servie, résultat incomplet (sans tuiles). | bloc R104-11 du même module (2 rouges puis verts) et `lectureUnique.test.jsx` (résultat incomplet : rouge sans la correction, vert avec). |
| R104-10 / R104-5 | `faa1c7eaaf` | Variantes : après « Retenir », « Revenir à la pose précédente » retient de nouveau la variante d'avant, compare l'empreinte de la pose avant / après et dit si elle est exactement celle de départ. Chaque « — » du comparatif dit sa raison au survol, dans la cellule et dans une légende sous le tableau. Les deux constats touchent les deux mêmes fichiers : un seul commit. | `VariantesCompare.test.jsx` : 9 rouges avant, 53 verts après. |

## Contrôles joués sur la tête de la branche

- vitest `src/features/calepinage` : 127 fichiers, 4 102 tests verts.
- eslint sur tous les fichiers modifiés : rien.
- `node --test frontend/src/features/calepinage/e2eHooks.test.mjs` : 3 verts (aucun `data-testid="cal-*"` neuf ; les repères neufs sont des `data-zone` / `data-tuile`).
- `python scripts/check_frontend_errors.py` : OK. `python scripts/check_api_shapes.py` : OK.
- `python scripts/check_forme_code.py --base origin/main` et `check_test_placement.py --base origin/main` : OK (aucun fichier de test neuf, aucun fichier de 2 000 lignes grossi).
- Tests Django et flake8 : sans objet, aucun fichier Python modifié.

## Restes

- **R104-9 non rejoué dans un navigateur.** Pas de pile locale dans cette session : la preuve est le rendu du composant sous vitest. Le bandeau dépend du signal « scène modifiée » de la coque (`publierPoseModifiee`) : à rejouer à l'écran avec une pose de 24 panneaux non enregistrée sur un dossier simulé à 10.
- **Garde VX75 rouge sur la base.** `frontend/src/lib/format.guard.test.mjs` échoue sur `atelier/coque/etapes/EtapeToit.helpers.js:295`, fichier identique à `lot69/base-73b` et hors de ce périmètre : non corrigé ici.
- **R104-3.** `simulation_non_verifiee` et le verdict en cache ne sont servis que par la LISTE des calepinages, pas par `GET resultat/` ; l'étape lit donc le verdict que `resultat/` sert (`simulation_perimee`). Si le constat visait la liste, il reste à regarder de ce côté.
- **R104-11, côté serveur.** La clé n'est servie que pour un devis LIÉ au calepinage et quand la part de la consommation est un nombre (`services/ecart_devis.py`). Un devis à batterie seulement rattaché au lead, ou une simulation sans consommation, ne déclenche rien : l'écran ne peut pas le dire. Non modifié (la clé entre dans le rapport d'étude).
- **R104-10.** Sans variante retenue avant le choix, aucun bouton : le serveur n'a pas d'action pour « ne plus retenir », l'écran dit la marche à suivre (dupliquer, puis restaurer la version). Le retour exact n'est prouvé que contre un serveur simulé ; l'empreinte comparée couvre le dessin, pas l'entrée électrique. L'offre de retour ne dure que la session de l'onglet.
- **R104-4 / R104-6.** Le champ à renseigner est nommé par l'écran (le serveur ne sert ni champ ni cible pour une consommation absente) ; un calepinage sans lead n'a pas de lien.

---

# Seconde passe : côté serveur (branche `lot69/cloud6-resultats-serveur`, 23/12/2026)

Branche partie de `origin/lot69/base-73b`, avec `lot69/cloud6-resultats` fusionnée dedans (la base ne portait pas encore la première passe), puis la base à jour (`ffbd2de254`) fusionnée le soir : quatre conflits additifs, les deux côtés gardés.

| Constat | Commits | Ce qui change | Preuve exécutée |
|---|---|---|---|
| R104-3 | `ae1a5c7ee4`, `3dba80a557` | Une seule règle de fraîcheur, `services/fraicheur.py`, servie sous `production_nature` par la liste ET par `GET resultat/` (`simulation_a_jour` / `simulation_perimee` ; la liste dit `simulation_non_verifiee`). L'étape lit cette clé. | Vitest rouge 3 puis vert ; `test_calx70_resultat_sert_la_simulation`, `test_api_liste` verts sur Postgres. |
| R104-11 | `b8c8340d30`, `0b136b7d51` | Clé neuve `batterie_du_devis` {reference, lie, phrase, geste} : dite aussi pour un devis seulement rattaché au lead et sans consommation ; « propose une option avec batterie » quand l'option retenue est « sans ». Posée par la vue seule : le résultat rangé, son empreinte et le rapport d'étude ne changent pas. | `test_acal_ecart_devis` 55 verts (le test de bout en bout livré était faux : son résultat d'essai avait une batterie simulée, corrigé). |
| R104-4 / R104-6 | `1fbfcb78ef`, `ac73519cd6` | Clé neuve `consommation_a_renseigner` {raison, champ, cible} ; l'écran la lit d'abord et le lien ouvre la fiche du lead SUR le champ (`?champ=facture_hiver`). | Vitest rouge 2 puis vert ; tests Django verts. |
| R104-10 | `b484ec73da`, `6f64c9d487`, `802b7e5690`, `a7c87e393c`, puis le commit « le comparatif nomme ses deux clés » | `POST variantes/<id>/ne-plus-retenir/` : même verrou et même 409 que « Retenir », dessin ET entrée électrique d'avant remis, historique qui ne fait que s'allonger. `GET comparer/` sert `retour_possible` et `dernier_retour` (empreinte du dessin et de l'entrée électrique) : l'offre survit à l'onglet, `sessionStorage` retiré. | `test_api_variantes` + `test_services_variantes` verts ; route inscrite à la garde du verrou, au registre des contrats, aux clés d'API (153) et au schéma OpenAPI. |
| R104-9 | (rejeu) | Aucun code neuf. | Rejoué dans Chromium contre une pile locale, voir plus bas. |

## Relecture adverse de R104-10 (un relecteur neuf, lecture seule)

Deux défauts prouvés par exécution, corrigés dans `a7c87e393c` avec leur test rouge d'abord :
- « Ne plus retenir » effaçait l'étude de pompage (`pompage_saisie`, `pompage_dernier`) enregistrée depuis « Retenir » : elle est maintenant gardée.
- `dernier_retour` restait servi après qu'une AUTRE variante avait été retenue, et l'écran l'aurait dite « de nouveau retenue » : le verdict s'éteint.

Rien trouvé sur le cloisonnement par société, le verrou, le 409 d'un devis accepté, ni la ligne d'un devis envoyé.

## Rejeu de R104-9 dans un navigateur (ce qui est joué, exactement)

- Code : commit `10e27ae979` (base + première passe), dans une copie de travail à part.
- Pile : Postgres 16 local, schéma construit depuis les modèles (sans rejouer les migrations), `seed_demo`, `seed_catalogue`, Django `runserver`, frontend `vite build` puis `vite preview` sur une seule origine.
- Ensoleillement : bouchonné hors du produit (module de réglages local qui remplace l'appel réseau de `pvgis_serie` par les fixtures du dépôt, avec une répartition direct / diffus / réfléchi inventée) : les kWh affichés ne valent rien comme production réelle. Tout autre hôte extérieur refusé et tracé ; le proxy de la machine refuse de toute façon `re.jrc.ec.europa.eu`.
- Gestes : calepinage créé par l'API locale à 10 panneaux enregistrés, simulé ; à l'écran, mode Guidé, Panneaux > « Personnaliser la disposition » > 14 fois « Ajouter un panneau » (10 → 24), sans enregistrer, puis Résultats.
- Lu mot pour mot : « Les chiffres de cette étape sont ceux de la pose enregistrée de 10 panneaux ; la pose à l’écran en compte 24, pas encore enregistrés. » et « Enregistrez la pose, puis relancez la simulation pour voir ses résultats. » ; tuile « Production la première année · pose enregistrée » ; `GET resultat/` sert toujours `pose.total_modules = 10`. Contre-épreuve : zone absente avant toute modification et après rechargement.
- Non joué : mode Expert, téléphone, reprise du brouillon, enregistrement à 24 puis relance, pose déplacée à nombre égal, l'état d'avant le correctif.
- Vu en passant, non corrigé ici : « 1 objet voisin qui font de l’ombre » (accord) sur la carte « Ombres à compter » ; en-tête coupé à 1 440 px (« enregistré : 10 panneau… ») ; `seed_catalogue --help` plante.

## Contrôles de la seconde passe

- Tests Django sur une vraie base Postgres dont le schéma vient des MODÈLES, pas des 2 454 migrations (leur rejeu aurait pris plus de trois heures sur cette machine ; arrêté à 921). Modules touchés : 401 tests verts après la fusion de la base.
- Tout `apps.calepinage` (avant la fusion de la base) : 9 455 tests, 78 rouges. Les mêmes modules rejoués sur le code de départ : 77 rouges, les mêmes (dépôts de fichiers, GED, PDF, tri par titre, chiffres d'or d'un calcul : environnement sans stockage ni migrations de données). Le 78e, `test_acal_horizon_document…test_simulation_accepte_le_profil_du_document`, passe rejoué seul sur la tête : dépendance à l'ordre, non élucidée.
- Vitest : dossier `src/features/calepinage` 127 fichiers, 4 141 tests verts (après fusion) ; tout `frontend` 1 150 fichiers, 14 652 tests verts (avant la fusion de la base et avant les deux derniers commits, qui ne touchent que du Python).
- eslint propre ; `e2eHooks`, garde VX75 (`format.guard`), clés d'API (golden, lireSource) : 40 tests node verts.
- `check_frontend_errors`, `check_api_shapes`, `check_services_appeles`, `check_forme_code --base origin/main`, `check_test_placement --base origin/main`, `check_openapi_schema` (instantané réécrit une fois) : OK. `lint-imports` : 22 contrats tenus. flake8 (120) propre sur le Python modifié.

## Restes de la seconde passe

- **Aucune passe sur une base construite par les migrations** ni avec stockage de fichiers : c'est la CI qui le dira.
- **Appels réseau dans des tests existants** : des tests du calepinage (helper `calepinage_simule_reel`, `test_acal_regle_de_copie`) tentent de joindre PVGIS ; le proxy les a tous refusés (403), aucun n'est parti. À bouchonner dans ces tests.
- **R104-3** : un ancien P50 rangé sans empreinte donne `simulation_non_verifiee` dans la liste et rien dans `resultat/`. `PanneauBatterie`, `simulationFraiche.js`, `partPubliee.js`, `sources.js`, `DiagrammePertes` lisent encore `simulation_perimee` directement (même verdict aujourd'hui).
- **R104-11** : la décision vit dans `services/ecart_devis.py` (le geste vient de `batterie_du_devis.py`), pas dans le seul `batterie_du_devis.py`. La vue client lit encore l'ancienne clé.
- **R104-4** : sans lead, `cible` vaut `null` (aucun champ de l'atelier à viser).
- **R104-10** (relecture, non corrigé, à trancher) : une simulation faite depuis « Retenir » est remplacée par l'ancienne sans avertissement ; avec une seule version conservée, « Avant de retenir » est purgée et l'offre n'existe jamais ; `retour_possible` reste servi sur un devis accepté alors que le geste répondra 409 ; A, B, jumelle de B, puis B : l'offre annonce A. Rendus PDF et page client d'un devis envoyé non prouvés après un retour ; deux requêtes simultanées non jouées ; bouton non rejoué dans un navigateur.

## Troisième passe (23-24/12) : Documents, cycle de vie, téléphone, relectures adverses

Base `54d65502cb` fusionnée sans conflit (fusion `47edc7bfd3`). Un commit par constat ; test rouge d'abord.

| Constat | État | Commits |
|---|---|---|
| Documents : le public de chaque document | fait à l'écran (table `documents/publics.js`, aucune clé servie) ; la table et la liste appartiennent désormais à la lane `lot69/docs-107b`, qui applique la décision du fondateur du 24/12 | `4df79a4d9d`, `2c46741d26` |
| Documents : deux versions d'un plan de pose indiscernables | partiel : la remise dit la version, la date et l'heure ; la liste des versions d'un plan de pose n'existe pas (le serveur ne sert pas `versions[]` pour cette sortie) | `fd3eb9817f`, `2417ce7222` |
| Documents : l'attente dite avec sa durée | fait ; après un 202, « Préparation en cours » et le temps écoulé, sans maximum promis | `d519b0cd1d`, `162ce86961` |
| Documents : échec du dossier de fin de chantier | fait : dit en clair avec « Réessayer » ; l'appel attend réellement deux minutes ; « à temps » seulement sur un vrai dépassement | `ec9db35204`, `4d58f423f3`, `7ea46e7385`, `858d28f77e` |
| Devis envoyé lié, dit sur Résultats et Documents | déjà dit par la coque sur toutes les étapes (`BandeauDevisLie.jsx`) ; Documents ne dit plus que le devis reçu NON lié | `179c37996d`, `85a7a50640` |
| Versions d'un dossier introuvables | fait : « Versions de la pose (N) » depuis Résultats en Guidé ; la version restaurée est dite ; l'étape d'origine reste allumée | `fe74df3ff5`, `93b94e4df6` |
| Téléphone 390 px, Résultats et Documents | fait (CSS seul) : bascule de période, titres, postes, détails coupés, bandeau brouillon 255 → 109 px, sous-titre entier | `3738d76f36`, `f41d0796f8`, `0312699997`, `98da4fc05f`, `d2e24552c9`, `6a7c552f77` |
| Appels PVGIS dans des tests existants | fait : bouchonnés (92 modules) | `1ae5af9547`, `b3bf0e3c3b` |

Corrections issues des relectures adverses et du rejeu :

- R104-4 : la cible du lien vise le champ nommé (`conso_mensuelle_kwh`), aussi dans « ce qui est supposé » : `2842420e58`, `8612c3ef3f`.
- R104-3 : en Expert, une simulation à jour ne propose plus de la relancer : `6d49074619`.
- R104-6 : une seule raison pour la part absente ; périmée ou jamais lancée, l'écran dit cette cause : `513bb32cc9`, `0925c6d13b`.
- R104-11 : météo partielle, la batterie du devis et la consommation absente restent dites : `4a94943146`.
- Bascule « Année / Journée type » : le choix en cours se voit (jetons du segment) : `14951f7201`, `6dd4c5a009`.
- N12 (bloquant du rejeu) : après « Enregistrer » depuis Résultats, l'ancienne production restait sous « Simulation à jour » ; l'étape suit la dernière lecture publiée : `bbffcf09a9`.
- N4 : « En savoir plus » absent quand rien n'est coupé : `e5087597f8`.

### Rejeu dans un navigateur (commit `8612c3ef3f`, avant N12)

Pile locale : Postgres, schéma depuis les modèles, `seed_demo`, PVGIS bouchonné (chiffres sans valeur réelle), pas de stockage de fichiers, pas de clé de carte. Rapport et captures hors dépôt.

- PASS : consommation absente (raison, champ, lien qui ouvre la fiche sur le champ) ; batterie du devis dite une fois ; versions et restauration ; « ne plus retenir » (offre gardée après rechargement, 12 → 10 → 12 panneaux, même empreinte) ; publics lus sur chaque carte ; attente dite ; échec du dossier de fin de chantier dit avec « Réessayer » ; 390 px sans défilement horizontal.
- FAIL au moment du rejeu : fraîcheur après enregistrement (N12, corrigé ensuite, **non rejoué dans un navigateur depuis**).
- NON PROUVÉ : « Remettre » un document jusqu'au bout et un dépôt réussi du dossier de fin de chantier (pas de stockage).

### Suite de la troisième passe (24/12) : constats du rejeu et relecture adverse du serveur

Base `54d65502cb` fusionnée (elle contient `1e42e5cf2f`). Sous-agents selon les règles A à D : lanes sur Sonnet (`MODEL-REASON` pour deux lanes à risque), relecteur adverse sur Opus.

- N12 en Expert : onglet Production, diagramme de pertes et histogramme d'écrêtage suivent la dernière lecture publiée : `d4d3cc7bbc`, `da758ff537`. N12 en Guidé reprouvé dans un navigateur : 16 → 17 panneaux, « Simulation en cours… », puis 19 627 kWh à l'écran pour 19 626,8 servis, sans rechargement.
- N2 : la confirmation de restauration ne dit plus « la simulation devient périmée » (faux) : `d81e84fdc5`.
- N7 : « Versions de la pose » garde allumée l'étape d'où l'on vient : `93b94e4df6`.
- N3 : la phrase de l'onduleur ne dit « du devis » que si un devis du dossier le porte : `76f2ed61a6`, puis `b2130b1ede`.
- N18 : « Pourquoi ce chiffre ? » ne sert plus le code de règle interne (valeur rangée inchangée) : `6096e9a3e5`.
- R104-10 : « Revenir » n'est plus offert quand le geste serait refusé (archivé, devis figé, verdict électrique bloquant, feu vert manquant, rôle sans écriture), la raison est servie et dite : `54c925ed58`, `491bd0306a` ; les versions « Avant de… » ne sont jamais purgées : `f05d1c747b`.
- R104-3 : un ancien calcul rangé sans empreinte est dit « non vérifié : relancez la simulation » par la liste, par `resultat/` et par l'écran : `707552d230`, `dcc9007bf9`.
- Points à régler de l'étape Documents : « le toit est rempli » remplacé par « taille non vérifiée faute de facture : X kWc posés » (`4b7f1b49d1`) ; ce point a son bouton vers Panneaux (`a9586256b4`) ; l'hypothèse de consommation est lue dans `suppose[]`, comme aux Résultats (`92f17f34e6`, `609d897145`, `27ff79e3f1`).

**Régression trouvée par le relecteur adverse, corrigée avant toute fusion.** `76f2ed61a6` (phrase de l'onduleur) et `8612c3ef3f` (cible du lien) changeaient ce que `resultat_calepinage()` range dans `suppose[]`, que l'empreinte des livrables hache : un document déjà remis devenait « périmé » sans changement de pose (empreinte `2fb03fb7a4eec142` → `70dff9ff8c083b4c`, `remettre-document` créait une v2 aux octets identiques). Corrigé par `b2130b1ede` et `4d69efad37` : le résultat rangé redevient celui de la base, la phrase et la cible justes sont posées par la vue seule. Preuve rejouée par l'orchestratrice avec l'essai du relecteur : empreintes égales avant et après, pour les deux cas. Conséquence assumée : l'export JSON et le rapport, qui lisent le résultat rangé, gardent l'ancienne phrase « du devis ».

**Choix à confirmer par le fondateur** : l'hypothèse de consommation tirée de la facture du lead est dite pour information et ne retire pas « Prêt à envoyer » (aucun changement d'état par rapport à la base, vérifié par le relecteur) ; chaque « Retenir » ou « Revenir » ajoute une version jamais purgée (croissance sans plafond, environ une par geste).

### Second rejeu dans un navigateur (tête `9563119768`) et ses corrections

Même pile locale, avec un worker de simulation lancé pour le rejeu. Les dix points passent : N12 en Guidé (20 781 kWh à l'écran pour 20 781 servis) et en Expert (22 973 pour 22 972,8), restauration d'une version, étape d'origine allumée, phrase de l'onduleur sans devis, aucun code de règle, « Revenir » offert puis refusé avec sa raison sur un calepinage archivé, points à régler des Documents, bascule « Année / Journée type », 390 px sans défilement horizontal. Réserve : le refus de « Revenir » sur un devis ACCEPTÉ n'est pas joué (créer ce devis déclenche courriels et notifications).

Constats neufs corrigés ensuite (non rejoués dans un navigateur) :

- N25 : « Comparer les variantes » relit `comparer/` quand la simulation relancée finit : `75cc61bc78`.
- N26 : en lecture seule (archivé), aucun geste d'écriture n'est offert sur les variantes : `1770c556da`.
- N23, N22 en partie : pendant l'enregistrement, « Enregistrez la pose, puis relancez… » ne s'affiche plus à côté de « repartie d'elle-même » ; la coque ne dit plus « Simulation à jour » sur la lecture d'avant : `2929eefc5e`, `127878a28f`.
- N24 : après une restauration, l'étape d'origine reste allumée : `e7119b5540`.
- N27 : les deux bulles d'aide suivent les lignes corrigées : `2f33d04461`.

### Contrôles (tête `127878a28f`, rejoués après la fusion de la dernière base : 4 208 tests d'écran du calepinage, 177 gardes node, 587 tests Django, gardes du dépôt, tous verts)

- Vitest `src/features/calepinage` : 127 fichiers, 4 208 tests verts. Une première passe a montré un rouge dans `DiagrammePertes.test.jsx` (« simulation périmée (CALX70), sans poste saisi »), non reproduit seul (3 passes) ni au second passage du dossier : instable sous charge, cause non élucidée. Tout `frontend` : 1 150 fichiers, 14 762 tests verts (lancé sur `27ff79e3f1`, non relancé après les derniers commits d'écran).
- Node : `e2eHooks`, `themeAtelier`, garde VX75, clés d'API : 164 verts (APX2 : vert sur `491bd0306a`).
- Django, onze modules touchés : 573 tests verts sur `491bd0306a`, puis 222 sur les modules de la dernière lane (schéma depuis les modèles) ; `lint-imports` : 22 contrats tenus ; flake8 (120) propre sur le Python modifié.
- `check_api_shapes`, `check_services_appeles`, `check_frontend_errors`, `check_forme_code --base origin/main`, `check_test_placement --base origin/main`, `check_openapi_schema` : OK.
- Playwright de la CI (pile complète locale, sans Celery) : 9 cas sur 10 verts ; CALX386 rouge à l'identique sur la base (simulation jamais finie sans worker). Aucune spec jouée ne mesure Résultats ou Documents à 390 px.

### Restes de la troisième passe

- **Serveur, non fait ici** : clé `public` servie par `documents/` et `sorties/` ; heure d'enregistrement de la pose par version ; `versions[]` du plan de pose ; le contrat `calepinage_documents.json` liste v1 puis v2 alors que le serveur sert la plus récente d'abord.
- **Constats du rejeu non corrigés** : « Devis à jour » en vert alors que l'Expert dit calepinage et devis différents sur la batterie (concordance : autre lane) ; septembre vaut 1 037 kWh page 12 et 1 036 page 14 du rapport d'étude (rendu : autre lane) ; « Journée type » déborde de sa carte à 1 440 px ; en-tête et bandeau fixes prennent encore 275 à 295 px sur 844 au téléphone ; le point « facture ou taille » n'a pas de lien direct vers la fiche du lead (la cible servie ne porte pas le lead) ; deux bulles d'aide de `data/explications.json` (`controle.taille_sans_facture`, `controle.hypotheses_conso`) ne suivent pas les lignes corrigées.
- **Autres écrans qui peuvent garder un chiffre ancien après un enregistrement** (lus dans le code, hors du périmètre Résultats et Documents, non prouvés) : `atelier/PanneauBatterie.jsx:648`, `economie/PanneauEconomie.jsx:349`, `atelier/coque/etapes/EtapeSchema.jsx:167`, `client/vueClient.helpers.js:302` (tuiles montrées au client, cache de 15 s), et côté électrique `EtapeElectrique.jsx:405`, `VerdictElectrique.jsx:222`, `CarteChaineOmbragee.jsx:22`, `plan/AffectationChaines.jsx:303`.
- **Constats du second rejeu non corrigés** (hors du périmètre Résultats et Documents, ou diagnostic seul) : en Expert à l'étape Panneaux, avec des panneaux non raccordés, « 17 003 kWh/an · simulation » contre 20 781 ailleurs (un retrait compté deux fois, selon le rejeu) ; sur téléphone en Expert, toucher Résultats ou Documents laisse la carte à l'écran, et la hauteur de défilement grandit seule ; l'en-tête revient environ 1,7 s à l'ancien nombre de panneaux après un enregistrement (`sousTitrePose`) ; la bulle du point « facture ou taille » montre le geste servi « Saisir la facture » alors que le bouton dit « Régler dans Panneaux » ; « 367 jour(s) » sur la série horaire de 2020 (à vérifier).
- **Non rejoué dans un navigateur depuis leur correction** : N25, N26, N23, N24, N27 ; le refus de « Revenir » sur un devis accepté ; « Remettre » un document et un dépôt réussi du dossier de fin de chantier (pas de stockage local). Un fichier vide `/x` créé par erreur à la racine de la machine du rejeu n'a pas pu être supprimé (refus du contrôle automatique).
- **Baselines d'écran** (`calepinage-mesures-ecran.baseline.json`) dépassées pour ACAL385 et ACAL478, déjà sur la base : à confirmer sur la vraie pile.
- La lecture de `resultat/` par l'étape Documents peut lever un toast global en Expert (lecture partagée avec la coque, non changée).
- Un `V1` reçu dont le brouillon `V2` est lié est dit « non lié » sur Documents.

## Quatrième passe (24/12) : un seul chiffre par valeur — branche `lot69/cloud6b-suite`

Branche ouverte depuis `origin/lot69/base-73b`, avec la branche précédente (`bc4e6b18e4`) reprise dedans (fusion `dc2e16669a`) parce que deux des quatre demandes s'appuient sur elle. Un commit par fait, test rouge d'abord. Aucune PR, aucune fusion vers `main`, aucun déploiement, aucun accès à la production, rien de coché.

**Écart de procédure.** À la seconde refusion de la base, la référence lue venait d'être remplacée par une synchronisation de `main` : le commit `b4824e5fdf` fusionne la tête de `main` (`c18d34dc4a`) au lieu de la base. Vérifié après coup : `main` contient la base et leurs arbres sont identiques ; aucun fichier de plus n'est entré. Autre écart : mon correctif de test `b7ca5f9e5c` avait converti les fins de ligne de `useAtelierBoot.test.js` ; rétabli octet pour octet par `c9650df63d` (l'historique garde deux commits intermédiaires bruyants).

### 1. Production à l'étape Panneaux en Expert : 17 003 contre 20 781 kWh

- **Cause** (`apps/web/src/scripts/roofPro11/affichageErp.ts`) : `production.total.p50_kwh` est déjà calculé par le serveur sur les seuls panneaux raccordés ; le constructeur le multipliait une seconde fois par raccordés ÷ posés (18 ÷ 22). Source gardée : celle du serveur, lue telle quelle (`p50ADate`).
- **Commits** : `ed7f4df3ff` (correction), `def13d02e9` (Total « — » quand le calcul d'écran vaut 0), `9ddfca939c` puis `348aa6a9da` (carte de la variante posée ; lecteur passé en paramètre, sans état de module), `641f392617` (test de composition 18 sur 22), `e34d9100de`, `38fba0a879`, `d96c425c80` (« Comparer les poses » : la pose installée dit le chiffre de la carte, les autres « estimation » ; ligne « Pose actuelle » si elle n'est pas candidate), `98dfeb3ff4`, `1caa17442c`, `d1f03d642e` (mentions « non enregistré » du constructeur), `b3f83b8371`, `b7450b4299`, `189252e63a` (une réponse d'avant l'enregistrement n'est plus lue par le bandeau de provenance, l'onglet Production, le diagramme de pertes).
- **Vu dans un navigateur** (rejeux 3 et 4) : 20 781 sur la carte, « Année 1 », le Total, Résultats et la réponse du serveur ; carte de la variante posée égale au Total sur un dossier partiellement raccordé (22 186 partout).
- **Exécuté par test seulement** : « Comparer les poses » après sa seconde correction (le premier correctif passait ses tests et échouait à l'écran : 7 633 « estimation » contre 8 677 « simulation ») ; l'ancienne production écartée après un enregistrement.

### 2. `VariantesCompare` et les raisons de fermeture

- Source unique `fermetureAtelier(contexte)` / `motifFermeture(fermeture)` (`conflitEcriture.js`). `outilsFermes` ne convenait pas : il vaut faux sur une variante et n'arrive pas au rail.
- **Commits** : `190870017f` (variantes), puis série `FERMETURE` : `ef714e3988`, `952117f405`, `bca4de4cbe`, `2b54346b7c`, `59bea9cb68`, `16685cb8b7`, `fdb44c8f19`, `0516ff8465`, `9777e2806d`, `b3d991ef99`, `55c072c4fe`, `034a662c32`, `f75ba6cee2`, `875135e8e0`, `29221503a1`, `82748448b3`, `768ace36a5`, `06b0693e1d`, `4ccbd1b0db`, `cd57a62dfd`, `e3d9a5582c`, `976a30dff8`, `949be641f1`, `c5dd770c66`, `1220e45afa`, `532dc3f0df`.
- **Relecture adverse** (157 écrans montés avant et après) : aucun bouton fermé ne s'est ouvert, aucun geste n'a disparu ; elle a trouvé la raison perdue en Guidé et la raison dite deux ou trois fois en Expert, corrigées ensuite.
- **Vu dans un navigateur** : sur une variante, la raison une seule fois avec « Ouvrir le calepinage principal » ; dossier archivé, un seul bandeau et « Restaurer le dossier » fonctionne ; devis accepté sans pose (comptes Responsable et Directeur, 1440 px Guidé et Expert, 390 px Guidé) : motif et « Réviser » visibles sans défiler, l'invitation « Placez le repère » ne s'affiche plus.
- **Non vu** : onglet « Comparer les variantes » rempli ; rôle Commercial ; devis accepté avec une vraie pose ; remplacé, archivé et variante après le dernier tour ; Expert au téléphone.

### 3. Chasse aux valeurs recalculées

Inventaire en lecture seule des sept valeurs sur Guidé, Expert, Résultats, Documents, fiche et « Montrer au client ». **Taux d'autoconsommation, taux de couverture, économies an 1 : tout est lu, aucun recalcul trouvé.** Corrigé :

| Valeur | Endroit | Avant | Commit |
|---|---|---|---|
| Nombre de panneaux | « Montrer au client » | recompte du document (8 pour une pose de 12) | `fa4461e966`, `82426fa70b`, `0fb36c35b7`, `9ccc04552e` |
| kWc | Expert, « Puissance installée » | puissance des seuls raccordés (5,76 pour 8,64) | `30da27d10e`, `56127eed8f` |
| kWc | étape Panneaux, cartes et bande | panneaux × watt, non dit | `932145fafa`, `b654854adb`, `56690d83b5`, `731a64a32e`, `349c1f4cc4`, `11ec09915e`, `684ad07431` |
| kWc et production | étape Panneaux après enregistrement | chiffres de l'ancienne pose | `57b83cc668`, `b7a269fc22`, `1d7c46c8c7`, `ef414cad9e` |
| Pertes totales | diagramme et onglet Pertes | 100 − somme des postes (78,1 % livrés contre 79,9 %) | `09c007e41b`, `ee04939360`, `d258acc483` |
| Production | bulle « ? » | « Votre installation de 5,76 kWc » à côté de 8,64 | `5d5fa38096`, `a620c43dd4` |
| Productible | Expert | 1 504,6 contre 1 505 | `9459c886d0`, `f3dcf47e09` |
| Formats | carte du lead, encart du chantier, batterie, comparaison de projets, étude du devis, résumé, constructeur | « 7,1 », « 7.1 », taux à une décimale | `6b1804ca5f`, `6a51633055`, `c9ab11ac20`, `bc9d6d647b`, `5af9be7ee8`, `4738925c07`, `a39000cb98`, `84c4cdccc6`, `857273dad0`, `c26f98f4b7`, `4ec78a5ad8`, `d240727197` |

Tests de parité par valeur : `production/lectureUnique.test.jsx` (`3a1091a6a7`, `427ed43ab2`), `client/VueClient.test.jsx`, `EtapePanneaux.test.jsx`. Une relecture adverse a remis l'ancien code dans une copie : ils redeviennent rouges. Elle a aussi prouvé sept défauts, dont trois régressions de nos corrections, toutes reprises ci-dessus.

**Vu dans un navigateur** : en-tête, Panneaux, Résultats, « Montrer au client » et fiche concordent sur un dossier (22 panneaux, 15,62 kWc, 20 781 kWh, 54 %, 26,0 %) ; bulle « 12,78 kWc sur 15,62 kWc posés » ; panne de la vue client lisible et « Réessayer » relit ; poignée dans l'écran à 390 et 360 px.

### 4. Toit plat : production « — »

- **Côté serveur, non reproduit** : la production est servie pour un toit plat orienté sud, à plat et en est-ouest (`7bcb32a5bd`, trois tests) ; « — » seulement sans simulation.
- **Côté écran, un « — » fautif trouvé et corrigé** (`583f12a172` le prouve, `def13d02e9` le corrige) : le Total du constructeur disait « — » quand son calcul d'écran valait 0 alors qu'une production à jour était servie. Qu'un toit plat mène à ce 0 est raisonné, pas rejoué.
- **Vu dans un navigateur** : toit plat enregistré et simulé, 34 109 kWh affichés.
- À arbitrer, non corrigé : un pan plat sans inclinaison au document est calculé à 22° par le serveur (`core/calepinage/pans_poses.orientation_du_pan`) ; le corriger changerait des chiffres déjà servis.

### Contrôles (tête `9ccc04552e`, avant les deux derniers tours)

- Suite complète du frontend sur `5e76ff2ac8` : 1 150 fichiers, 14 932 tests verts.
- Sur `9ccc04552e` : calepinage, ventes, CRM, installations 398 fichiers et 7 356 tests verts ; 149 tests de garde ; Django `test_explications` et `test_acal_est_ouest_deux_jambes` 25 verts ; `check_forme_code`, `check_test_placement`, `check_frontend_errors`, `check_api_shapes`, `check_services_appeles`, `check_openapi_schema` OK ; flake8 et eslint propres sur les fichiers modifiés.
- Moteur `apps/web` : sans `node_modules` ici, lancé sur une copie avec des échecs d'environnement identiques avant et après ; ni contrôle de types ni eslint. À faire passer par la CI.

### Restes

- Page publique du site : le tableau par pan et le tableau Site écrivent le kWc à deux décimales, les lignes de zone et le Total publics encore à une.
- Tri de « Comparer les poses » : il suit toujours l'estimation d'écran.
- `HistogrammeEcretage.jsx` garde sa propre lecture et n'écarte pas une réponse d'une autre pose.
- Le serveur ne sert pas de puissance pour un compte de panneaux quelconque : les cartes « Le plus de panneaux » et « Couvrir la facture » disent « estimation » hors de la pose enregistrée.
- « N panneaux sur M sont raccordés » reste une soustraction à l'écran (`client/`, `production/chiffresServis.js`) : aucune clé servie.
- Sans simulation, à 18 raccordés sur 22, la carte du constructeur montre l'économie entière à côté d'une production réduite aux raccordés : à trancher.
- Sur un devis figé, deux textes du constructeur invitent encore à écrire (`apps/web/src/lib/roofConfig.ts:239`, `roofPro11/etatVide.ts:12-15`) et les outils « Créer le toit » / « Poser les panneaux » paraissent actifs (non cliqués).
- Directeur sur devis accepté : la barre et un bandeau disent « lecture seule » alors que son atelier est ouvert (comportement voulu par un test existant, non changé).
- `frontend/src/pages/ventes/ToitureDesign.jsx` (autre session) garde un repli de phrase et ne transmet pas la raison d'un refus d'accès au panneau des variantes.
- « ≈ 56 % de la consommation » inchangé de 42,60 à 30,00 kWc : contesté, saturation sans batterie d'après un calcul local qui n'est pas l'état exact du rejeu.
- Lenteurs mesurées une fois dans un navigateur sans carte graphique (50 s de Résultats Expert à Panneaux Guidé ; 33 s après « Ouvrir le calepinage principal ») : à remesurer sur un vrai poste.
- Libellés différents pour la même valeur, non changés : « Production annuelle (P50) » (`production/ResultatHeros.jsx:43`) contre « Production la première année » (maquette v2) ; « Pertes au total » / « Pertes totales » ; « modules » / « panneaux ».
- Choix à confirmer : « Montrer au client » n'affiche aucun nombre tant que le résultat du serveur n'est pas lu.
- Base locale d'essai : pistes 18 à 20 et calepinages 15 à 17 créés par les rejeux, laissés en place.

## Cinquième passe (24/12) : prix de la carte d'offre, cinquième rejeu, fusion de `integration-83`

Branche `lot69/cloud6b-suite`, tête de code `2de805a5f5` (fusion de `origin/lot69/integration-83` `86ead7b84b` : `ced698fbb3`). Rien d'ouvert, rien de fusionné vers `main`, rien de déployé, aucun accès à la production, rien de coché.

### Prix : la carte d'offre et le devis (commits `PRIX-CARTE`)

Causes exactes :
- (a) transport 900 / 1 000 : `apps/ventes/domain/composition.py::_completer_kit_residentiel` ne recevait pas la ville du lead quand la resynchronisation recréait la ligne ; la carte, elle, la passait (`9a7210ec07`).
- (b) carte 68 200 / devis 65 900, et à deux options 109 900 / 86 900 : `apps/ventes/offres_tailles.py::_carte_moteur` recomposait un kit neuf (autre onduleur, autre batterie) alors que `appliquer_au_devis` → `domain/resynchronisation.py::reconcilier` ne portait que des quantités.
- (c) câble tapé à 75 m (« Éco 80 000 » contre « Recommandé 67 500 ») : MÊME cause que (b) — la carte ignorait les lignes du devis, donc le câble saisi. Reproduit à 75 m sur le catalogue de test (carte 51 600, devis 52 700) ; les montants exacts du signalement ne sont pas rejoués (catalogue de test fictif).

Correction : une seule fonction, `apps/ventes/domain/plan_taille.py::plan_de_taille` ; la carte la chiffre, `appliquer_au_devis` l'écrit (`614a962fe2`, `4077069055`). Direction prise : le devis reçoit le système promis par la carte (onduleur et batterie suivent la taille), les prix, quantités et câbles saisis à la main restent.

Deux jugements Opus ont rejoué le travail ; leurs défauts prouvés sont corrigés :
- plusieurs villas : la carte chiffre ce que l'application écrit, villa par villa (`ff8a1101ea`) ; une structure et deux socles par panneau de CHAQUE villa au lieu du surcompte sur la plus grosse (`af18f5501f` : 12+12 → 22 panneaux donne 22 structures, moins cher qu'à 24) ; jamais une villa à 0 panneau, même refus dans les trois scénarios (`47ac432ceb`) ;
- une taille que le devis refuserait (quantité verrouillée, onduleur remisé à remplacer, calcul en échec) n'a plus de prix sur sa carte ; le vendeur lit la même phrase que le refus d'« Appliquer » (`b9fd8e3e29`, `df20e56490`) ;
- un devis réseau avec une ligne batterie libre range ses cartes sous « avec batterie » (`0a445b862a`) ;
- un prix qui ne diffère du catalogue que parce que le catalogue a bougé n'est plus dit « saisi à la main » ; les avertissements du plan s'affichent sur l'écran du vendeur (`0d90ce15c9`, `535e7c7305`, `2de805a5f5`) ;
- une ligne au produit archivé ou à prix 0 (structures, socles) reste au devis et suit la quantité — régression de la première passe, corrigée (`bbbb264af3`) ;
- devis ENVOYÉ dont les tailles datent d'avant la mise en service (clé `en-service:ventes.cartes_sur_les_lignes`) : la carte garde le prix reçu par le client, « Appliquer » est refusé en clair et le bloc servi porte `a_recalculer`, qui renvoie au geste existant (PATCH `offres-tailles/config/`) ; après recalcul, carte = devis (`48a2ad28ed`). Montrer directement le prix du plan a été écarté : un devis envoyé aurait changé de prix sans geste du vendeur.

Exécuté :
- `apps.ventes.tests.test_composer_sonde_parite` en entier, cas lents compris, sur la tête : 43 tests, 726 s, OK. La propriété « prix de la carte == total du devis après application, au centime » tire 200 dossiers à graine fixe (une et deux options, avec et sans batterie, Éco / Recommandé / Max / taille réglée, villas, quantité verrouillée, onduleur remisé, batterie libre, câble solaire composé et tapé à la main).
- Second juge (sur `ec7e34ac0b`) : les cinq cas chiffrés du premier juge égaux ; 1 020 mesures égales ; cartes, totaux et lignes de 108 devis envoyés et acceptés à trois instants IDENTIQUES (324 sur 324) à l'arbre d'avant le travail (`62ad96c4cf`) ; `prix_achat` absent des blocs vendeur et public (9 cas, valeur témoin) ; `apps/ventes/quote_engine/**` non touché ; `prix_indisponible` absent du JSON public.
- 68 modules de `apps/ventes` : 3 272 tests, 9 échecs + 1 erreur (`test_split_devis_public::test_regions_deplacees_fideles` × 9, `test_pvcompat_verdicts::test_mettre_a_jour_le_brouillon_relit_la_pose_du_calepinage`) — les MÊMES noms échouent sur `origin/lot69/integration-83` seule (rejoué sur un arbre à part) : ils viennent de la base fusionnée, pas de cette branche.

Raisonné ou lu seulement : les corrections D1, D2, D4 du second juge et le refus sur taille d'avant ne sont PAS rejugés par un tiers (tests de la lane seuls) ; page client avec une carte sans prix (« Prix communiqué par votre conseiller », lu dans `apps/web/src/lib/offresTailles.ts`) ; trois villas ou plus ; rendus PDF ; écran du vendeur dans un navigateur.

À décider par le fondateur :
- appliquer une taille change désormais l'onduleur et la batterie (avertissement au vendeur) ; un onduleur au prix négocié est gardé, avec avertissement s'il est trop petit ; une quantité de panneaux verrouillée fait refuser l'application ; un devis « avec batterie » seul ne montre plus de carte « sans » ;
- villas : les câbles ont le même surcompte que les structures avaient (12+12 → 22 : câble DC 240 → 300 m alors que les panneaux baissent) ; carte et devis restent égaux, le chiffre est contestable ;
- agricole et C&I n'ont pas de carte ; « Dupliquer en variantes » garde sa propre recomposition (`variantes_taille.py`) ; le curseur batterie de la page client est un chemin de prix séparé (`public/payload_batterie.py`), non mesuré ;
- `domain/composition.py` dit « composé SANS batterie » quand la batterie est archivée alors que la ligne reste (lu).

### Cinquième rejeu dans un navigateur (tête `4077069055`) et ses corrections

Vu dans Chromium (`rejeu-5`) : « Comparer les poses » porte la simulation sur la pose installée (ligne « Pose actuelle ») ; après un enregistrement, « — » puis le nouveau nombre partout ; parité du dossier 11 (22 panneaux, 15,62 kWc, 20 781 kWh, 26,0 %) sur En-tête, Guidé, Expert, Résultats, aperçus des Documents ; aucun débordement à 390 et 360.

Défauts trouvés, corrigés par test (aucun n'est revu dans un navigateur) :
- R5-1, antérieur (déjà sur `main`) : ouvert depuis `/ventes/devis/:id/design`, « Comparer les variantes » prenait le numéro du DEVIS pour celui du calepinage — il lisait, ouvrait et visait le dossier d'un autre client. `VariantesCompare.jsx` suit `calepinageId` reçu de l'atelier (`4489c2ab5d`) ; même correction pour `production/LigneSurLaDuree.jsx`, `production/PiedResultats.jsx` (`cdb5ec0505`) et le pied de l'étape Résultats (`84916baed5`, `492a8c69d6`, `ec7e34ac0b`).
- R5-3 : pose non enregistrée, les blocs de Résultats › Production disent « Chiffres de la pose enregistrée », une fois par bloc (`5bba618faa`, `260b450fa2`, `31534a33f1`) ; R5-8 : la tuile Productible dit « Sur les seuls panneaux raccordés » quand raccordé ≠ posé (`dd7457411e`).
- R5-4 : devis accepté, refusé ou expiré — plus d'invitation à tracer, contrôles du constructeur réellement désactivés avec la raison en infobulle, y compris ceux que le script insère après coup (`e0103ec27f`).
- R5-2 : NON retenu. Une première correction fermait toute édition d'une variante ouverte depuis son devis (`2f0a748125`) ; c'était contraire à ACON80 (l'atelier ouvert depuis le devis B édite et enregistre la variante V) : rétabli par `95911f3730`. Le constat du rejeu était en partie faux : « Enregistrer » écrit bien sur la variante.

Restes de ce rejeu :
- variante : le bandeau dit « LECTURE SEULE » alors que le constructeur reste éditable ; la clé du brouillon vise le calepinage PRINCIPAL (`frontend/src/pages/ventes/ToitureDesign.jsx:186`, fichier d'une autre session) et le serveur ne garde qu'une case de brouillon par utilisateur et par calepinage : variante et principal peuvent s'écraser, « Reprendre » pourrait poser l'une sur l'autre (lu, non reproduit) ;
- R5-5 : Directeur sur devis accepté, l'atelier entier agit sous « n'est plus modifiable » et « Enregistrer la conception » envoie sans confirmation (passe-outre tenu par un test existant, non changé) ;
- `atelier/OutilsVue.jsx:41` nomme la vidéo exportée avec l'`id` de la route (numéro du devis depuis un devis) ; `HeureLegale` et `atelier/coque/BarreProjet.jsx:143` ne reconnaissent que `/calepinage/:id` ;
- mineurs : « Recommandé » peu lisible dans « Comparer les poses » ; l'en-tête perd le nombre de panneaux environ 3 s après un enregistrement ; « Cherchez votre adresse, puis cliquez les coins » (`etatVide.consigneTrace`) encore dit sur un dossier fermé ;
- base locale d'essai : calepinages 15 à 17 modifiés, 18 (brouillon), 19 et 20 créés par le rejeu, laissés en place.

### Fusion de `origin/lot69/integration-83`

`ced698fbb3` : 20 fichiers du front en conflit (27 conflits), résolus en gardant les deux intentions (liste par fichier dans le message du commit de correction `7fd29e7b0f` et dans le compte rendu de la lane) ; `useAtelierBoot.test.js` garde ses fins de ligne d'origine. `frontend/src/pages/ventes/ToitureDesign.jsx` : aucune modification de cette branche.

Hérités de `integration-83`, non corrigés ici :
- `scripts/check_openapi_schema.py` ÉCHOUE : l'instantané `docs/openapi-schema.yml` n'a pas trois composants (`DevisErreurFigeOuTotal`, `DevisErreurTailleOuTotal`, `DevisTotalConfirmeRequestRequest`) venus de `7bed1151c0` ; absent aussi de l'instantané d'`integration-83` ;
- les 10 tests Django rouges cités plus haut.

### Contrôles (tête `2de805a5f5`)

- Front, suite complète : 1 150 fichiers, 15 141 tests, verts.
- Gardes node (`e2eHooks`, `themeAtelier`, `format.guard`) : 129, vertes. eslint sur les fichiers changés : propre.
- `apps/web` `roofPro11` (sur la copie, faute de `node_modules`) : 2 631 tests verts sur 60 fichiers ; `allerRetourDocument.test.ts` ne se charge pas (dépendance absente de la copie), non exécuté.
- Django : parité des prix 43 OK ; `test_explications`, `test_acal_est_ouest_deux_jambes` verts ; les 10 rouges hérités ci-dessus.
- `check_forme_code`, `check_test_placement`, `check_api_shapes`, `check_services_appeles`, `check_frontend_errors` : OK ; `lint-imports` : 22 contrats tenus ; flake8 : propre ; `check_openapi_schema` : rouge hérité (ci-dessus).
- Non lancés : tests marqués `pdf`, build et E2E, CI.
- Un test de `production/DiagrammePertes` (« simulation périmée ») a échoué une fois sous charge puis passé ; vert dans la suite complète.
