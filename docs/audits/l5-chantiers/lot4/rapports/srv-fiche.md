# Lot 4, chantier « srv-fiche » : champs de la fiche et écran Réception (25/12/2026)

Base : `origin/dev-l5-chantiers-lot3` (e6b4595e47) + fusion de `origin/lane/l5ch4-reserve-conflit` (`dc81825ad7`).
Branche de travail `lane/l5ch4-srv-fiche`, poussée sous le nom `claude/focused-ritchie-d22ac9` (seule branche du lot 4
que cette session a le droit de pousser). Points faits en ligne, sans sous-agent : ils touchent les mêmes fichiers.

**Rien n'a été rejoué sur la pile** : ni serveur, ni base. Les tests du serveur qui demandent une base sont écrits mais
**non lancés** ; ceux qui n'en demandent pas l'ont été (Django installé hors du dépôt). Les tests d'écran ont été
lancés. Réception a été mesurée sur des pages fixes (`file://`), sorties du composant avec les données des contrats :
ce ne sont pas les vrais chantiers 73 et 75.

## Ce qui est fait

| Point | Commit | Ce que la route ou l'écran dit maintenant | Test |
|---|---|---|---|
| 1 | `76f4d2e955` | Le détail sert `reserves_ouvertes` et `sans_nouvelle_jours`, lus de la carte du tableau (calculée une fois) | `tests_fiche_lot4.py` |
| 2 | `97f4e738bf` | `equipements_parc {nombre, visibles, code, motif}` au détail | `tests_fiche_lot4.py`, `tests_rejeu_droits_tour7.py` |
| 3 | `fc8306aa45` | « Tout est prêt de notre côté. Pose du … : le client n'a pas encore confirmé. », seulement si acompte, matériel, dossier et date avec équipe sont acquis | `tests_prochaine_action.py` |
| 4 | `5e255b9a51` | `compteurs.photos` = images du chantier + images de ses interventions ; ni son, ni PDF, ni double compte | `tests_fil_chantier.py` |
| 5 | `c61e2029ed` | « Date à fixer » ; « Réserve ajoutée : … » / « Réserve bloquante ajoutée : … » ; dossier « à déposer », « déposé, pas encore approuvé », « refusé » | cinq fichiers de tests |
| 8 | `fff0bb8587` | Mémo hors portée : `audio_hors_portee`, l'écran dit « Enregistrement réservé à l'équipe du chantier » | `tests_argent_chantier.py`, `ReceptionChantier.test.jsx` |
| 7 | `9b24ccaf66` | Cases « Remis au client », notice, numéros de série, texte entier à 360 px | `tests_fiche_lot4.py`, `ReceptionChantier.test.jsx` |

Contrats mis à jour avec chaque champ ; un contrat neuf : `chantier_remise_client.json`. Requêtes constantes sur la
liste : test du point 1 (écrit, non lancé). Le point 2 n'ajoute rien à la liste.

## Réception, point par point

Référence commune : `docs/audits/l5-chantiers/maquettes/captures/Reception.png` et `maquettes/Reception.dc.html`.

- **6. « Modifier »** : comparé au code de la maquette. À droite de la carte, 48 px de haut, 18 px de marge, coins de
  12 px, fond clair : conforme, rien à corriger. La maquette ne dessine aucun dialogue : celui qui existe reste.
  « Lever » et « Retirer » le précèdent (écart gardé, E4).
- **Cases « Remis au client »** (carte de droite de la maquette) : une pièce au dossier se coche ; une pièce qui manque
  garde « manque », sans case. Route `POST chantiers/<id>/remise-client/`. **Aucune migration** : la coche est une ligne
  du journal du chantier, avec qui et quand ; la décocher écrit une seconde ligne. « N sur M » compte désormais ce qui
  est remis, plus ce qui est au dossier (exception des PV déjà signés : voir la deuxième
  livraison). Mêmes droits que joindre une photo à une réserve ; chantier annulé : le Directeur seul, par le passe-outre commun.
- **Numéros de série** : « 15 sur 15 relevés », le compte déjà servi à l'intervention.
- **Notice simple d'utilisation** : lue dans les documents du chantier (type « Manuel d'exploitation et maintenance ») ;
  sinon « à joindre ». Aucune notice type n'existe dans le dépôt : c'est un document à écrire, pas du code.
  Notice et séries restent hors du compte, car le dossier de remise ne les exige pas ; la maquette, elle, les compte.
- **Civilité** : déjà servie (`entete_chantier._avec_civilite`, « M. Youssef Bennani » si elle est saisie sur le lead).
- **RC12-1** : sous 480 px, l'état d'un temps passe à la ligne au lieu d'être coupé. À revoir à 360 px.
- **RC7-6, RC7-7** : déjà corrigés au lot 3 (`039a8fa649`).

## Deuxième livraison : verdicts 10 et 12

`origin/dev-l5-chantiers-lot3` (cd45cec818) fusionné : `1ce713d6ac`.

| Écart | Commit | Ce qui change | Preuve |
|---|---|---|---|
| T10-2 | `8347583938` | Aucun article compté (liste vide, ou prestations seules) : « Liste du matériel · à renseigner », comme la carte. Plus de coche « Aucun matériel à livrer » | route dans `tests_carte_chantier.py` (non lancé), `PretAPoser.test.jsx` |
| Fil, « Date à fixer » (69, 72, 74) | `20dc6c73b7` | La précision se tait dès que la pose a une date ; le journal n'est pas réécrit | route dans `tests_rejeu_droits_tour7.py` (non lancé) |
| F-10 | `3cba83b514` | « Garder le technicien actuel : Anas Idrissi » ; sans nom connu, l'ancien texte | `PlanificationPage.report.test.jsx` |
| T10-3 | `3cba83b514` | Horaires trop longs : une seule phrase, dans les mots de l'écran, et rien ne part | `FicheChantier.test.jsx` |
| F12-1 | `3cba83b514` | « … dans l'onglet « Photos & fichiers » » | `FicheChantier.test.jsx` |
| Photos sans nombre | `3cba83b514` | « Photos 0 » : le compteur couvre maintenant les interventions | `FilChantier.test.jsx` |
| T6-3 | `3cba83b514` | Déjà fermé par le point 1 : l'en-tête dit aussi les réserves ouvertes. Test ajouté | `FicheChantier.test.jsx` |
| RC10-1 | `0d90c7a075` | « Goulotte à refermer… », « Le coffret AC n'est pas fermé » : ni « : » en tête, ni « Tant que » orphelin | `core/tests/test_montants_ecrits.py`, 12 tests **lancés, verts** |
| RC10-2 | `85fb168e5f`, `712365584f` | Précisions rangées dans la liste, un seul rang de liens, textes plus courts | mesure ci-dessous |
| RC10-3 | `85fb168e5f` | Photo coupée : la réserve s'affiche et est dite notée ; l'en-tête dit « La photo n'est pas enregistrée » ; « Réessayer » n'envoie que la photo. Une relecture coupée n'affiche plus « introuvable » | `ReceptionChantier.test.jsx` |
| RC10-4 | `712365584f` | Le bouton de signature n'est plus coupé | mesure ci-dessous |
| RC8-5 | `6bafc87a1f`, `85fb168e5f` | « Dossier administratif de l'installation » (« loi 82-21 » en petit), « Compte rendu de mise en marche », « Vérification de la solidité du support » | `ReceptionChantier.test.jsx` |
| RC7-3 (reste) | `ff968bf645` | « Modifier » corrige aussi le responsable et la date ; la trace dit l'ancien et le nouveau | route dans `tests_argent_chantier.py` (non lancé), `ReceptionChantier.test.jsx` |

RC7-8, RC7-9 et RC12-1 étaient déjà fermés par la première livraison.

**Chantiers déjà réceptionnés** (`6bafc87a1f`, `85fb168e5f`) : `remise.compte_presentes` vaut `true` quand le PV de
réception est signé et qu'aucune case n'a jamais été touchée. L'écran compte alors les pièces au dossier, comme avant,
et montre un lien « Noter les pièces remises une à une » à qui peut cocher. Dès la première coche, le compte est celui
des cases. Dit dans `chantier_reception.json`. Route testée dans les deux cas (`tests_fiche_lot4.py`, non lancé) ;
écran testé et vert.
Un chantier réceptionné **sans** PV signé n'entre pas dans cette règle : il part de « 0 sur N ».

**Mesure à 1180 × 820** (pages fixes, dossier de remise non généré, une réserve ouverte). Rien ne dépasse du volet de
droite dans les cinq cas : hauteur du contenu 716 px pour 716 px visibles.

| Cas | Lignes de pièces visibles (2 au verdict 10) | Bas du bouton doré |
|---|---|---|
| Installé, PV lisible | 5 | 697 px |
| Installé, avec envoi WhatsApp | 4 | 697 px |
| Trop tôt, avec le reste à régler | 3 | 737 px |
| Trop tôt, sans le droit des ventes | 4 | 788 px |
| Réceptionné sans PV signé | 3 | 737 px |

La maquette en montre six : elle n'a ni liens de PV, ni bandeau. À 390 px, rien ne déborde en largeur.

Restent ouverts :

- « À vérifier » du verdict 12 (dates de pose réelles) : cela peut venir des données de la pile ; non jugé ici.
- **« Il n'a pas encore répondu au message du 16 »** (maquette de la fiche) : la date du message n'est pas servie ; le
  texte ne l'invente pas.
- Le commit `3cba83b514` porte un test rouge (espion manquant), réparé au commit suivant `c7c1c7d45f`.

## Questions pour Reda (rien n'est construit)

1. **RC7-10, « Dicter » une réserve depuis Réception ?** a) Oui, avec le son (demande une migration). b) Oui, texte
   seul, par la dictée du clavier. c) Non.
2. **RC7-11, prévenir le client quand une réserve est levée ?** a) Oui, un message WhatsApp prêt, envoyé d'un toucher.
   b) Non, et la phrase de la maquette reste absente.
3. **RC7-12, la promesse sous la signature (« le client reçoit son dossier par WhatsApp ») ?** a) Oui, un message prêt
   après la signature. b) Non, on garde la phrase actuelle.
4. **RC7-13, qui fournit la notice ?** a) Une notice TAQINOR unique, jointe à chaque chantier. b) Une notice par
   marque d'onduleur. c) Chacun la joint à la main, comme aujourd'hui.
5. **RC7-14, « Créer maintenant » les identifiants de l'application ?** a) Un champ pour noter l'accès créé chez le
   fabricant. b) Un lien vers le site du fabricant. c) Pas de bouton.

## Contrôles lancés (fin de la deuxième livraison)

- `npx vitest run src/features/installations src/pages/installations src/styles` : 82 fichiers, 1 715 tests passés.
- `eslint` sur les fichiers d'écran changés, `flake8` (120) et `py_compile` sur les fichiers Python changés : OK.
- `lint-imports` : 22 gardés, 0 rompu.
- `check_api_contract`, `check_api_shapes` (après `--write`), `check_openapi_shapes`, `check_ownership`,
  `check_tenant_isolation`, `check_tests_source_regex`, `check_stages` : OK.
- `manage.py spectacular --validate` (sans base, sortie hors du dépôt) : 0 erreur, 2 avertissements.
  `docs/openapi-schema.yml` n'est pas modifié : il reste à régénérer.
- `check_forme_code --base origin/main` : **OK** depuis la fusion de `def50bce00` (lot 3). Avant elle, ÉCHEC sur
  `apps/documents/tests/test_contrats_api.py`, **déjà rouge sur la base** : 2 001 lignes à `e6b4595e47` comme ici,
  1 977 sur `origin/main`, aucune différence sur ce fichier entre le lot 3 et cette branche. La hausse venait du
  commit `228ab5b8b6` du lot 3 ; aucun test de cette branche n'y était.

## Pour le pli

Fusions simulées à nouveau (`git merge-tree`). Lot 3 (`def50bce00`) : inclus. Avec `dev-l5-chantiers-lot4`
(`2c4f857ed5`), un conflit dans `docs/CODEMAP.md`. Avec `l5ch4-reponses-2412` (`c16a206b17`), un conflit dans
`tests_montants_reserves.py`, déjà présent entre le lot 3 et cette lane. Cette branche ne touche aucun des deux
fichiers.

## Troisième livraison : « Lever » sur la fiche de recette (P410-04)

L'ordre d'arrêt a été annulé ; les points des verdicts 10 et 12 étaient déjà livrés (section précédente).

Commit `7e6da2d23e` :

- **Un seul verdict** : `views/chantier_fiche.py::peut_lever_une_reserve` interroge les permissions mêmes de la route
  `reserves/<id>/lever/` (`get_permissions` de l'action `lever_reserve`), jugées comme une écriture. L'action
  `reception` ne recopie plus la règle : elle l'appelle.
- **Servi aussi au détail du chantier** : clé additive `peut_lever_reserve` (contrat `chantier_pret_a_poser.json`),
  parce que la fiche de recette s'ouvre depuis la fiche, sans lire la réception.
- **Écran** : `ChantierGateTimeline.jsx::ReservesPanel` et `ReceptionChantier.jsx` lisent la même fonction,
  `statuses.js::peutLeverReserve` ; clé absente : bouton affiché.
- **Tests d'écran** : clé fausse, vraie, absente dans `ChantierGateTimelineRecette.test.jsx`.
- **Test par la route**, écrit et **non lancé** (base requise) : `tests_rejeu_droits_tour7.py`, quatre profils, même
  valeur sur la fiche et la réception, et 200 ou 403 de la route en accord avec elle.
- **Essai sans base** de la fonction, avec les listes de droits du registre : Admin Ventes non ; Technicien,
  Responsable et Directeur oui.

Contrôles : 82 fichiers et 1 718 tests d'écran passés ; eslint, flake8 (120), lint-imports (22 gardés, 0 rompu),
check_api_contract, check_api_shapes, check_openapi_shapes, check_ownership, check_tenant_isolation,
check_tests_source_regex, check_stages et check_forme_code OK. `docs/openapi-schema.yml` est à régénérer (clé ajoutée).

Vu, pas touché : dans ce même panneau, « Ajouter la réserve » reste offert à tout compte alors que la route
d'ajout porte les mêmes gardes que « Lever ».

## Passation : ce qui reste après cette session

Tout est commité et poussé sur `claude/focused-ritchie-d22ac9`. Dernier commit de code : `712365584f` ; viennent ensuite
`16e73a66f4` (contrats régénérés), `a44730d9f8` (fusion du lot 3) et les commits de ce rapport. Le SHA de chaque point
est dans les deux tableaux ci-dessus. Aucun sous-agent lancé, aucun point entamé et laissé à moitié.

Reste à faire :

1. Plier cette branche dans le lot 4 (conflit simulé : `docs/CODEMAP.md`).
2. Régénérer `docs/openapi-schema.yml`.
3. Lancer les tests serveur qui demandent une base. Écrits ou modifiés par cette branche, **jamais lancés** :
   `tests_fiche_lot4`, `tests_argent_chantier`, `tests_carte_chantier`, `tests_rejeu_droits_tour7`,
   `tests_prochaine_action`, `tests_fil_chantier`, et les autres fichiers du point 5 (commit `c61e2029ed`).
4. Rejouer sur la pile : Réception des chantiers 73 et 75 à 1180 × 820, un chantier au PV signé sans coche, l'écran à
   360 px, la photo coupée par le réseau, le fil de 69, 72 et 74.
5. Trancher « À vérifier » du verdict 12 (dates de pose réelles), non jugé ici.

Questions fermées pour Reda : les cinq de la section « Questions pour Reda », toujours sans réponse, plus une :

6. **Chantier réceptionné sans PV signé : que compter dans « Remis au client » ?** a) Les cases cochées, donc
   « 0 sur N » au départ (en place). b) Les pièces au dossier, comme pour un PV signé.
