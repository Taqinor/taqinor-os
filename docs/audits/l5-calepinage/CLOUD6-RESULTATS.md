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
