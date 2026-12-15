# Lot 26 — défauts vus à l'écran par les deux sessions de rejeu (15/12/2026)

Branche `cloud/lot26-defauts-ecran`, partie de `origin/lot25/pli-2` (d5320259). Session cloud.
Matière : `lot25/ecran-1.md` (`origin/cloud/ecran-1`), `lot25/ecran-2.md` (`origin/cloud/ecran-2`), `lot25/tests-refuses.md` (`origin/cloud/tests-refuses`).
Rien de coché, aucune PR, aucune fusion, rien contre la production. Aucun golden, `contract_samples`, capture de référence ni liste d'exceptions modifié.

## Bilan

Quinze défauts confiés. Les quinze existaient encore sur d5320259 (pour ACAL1713, la nomenclature vide était déjà corrigée sur la base ; il restait une ligne manquante).

| Résultat | Nombre | Défauts |
|---|---|---|
| Corrigé, test nommé, rejoué à l'écran | 6 | ACAL1272, ACAL1519, ACAL1441, ACAL2030, ACAL1904 (≥ 640 px), ACAL2088 hors clause |
| Corrigé, test nommé, pas rejoué à l'écran | 7 | ACAL1713, ACAL1639, ACAL1623, ACAL2037 hors clause, ACAL1301, ACAL508, ACAL1641 |
| Corrigé en partie, une question à décider | 1 | ACAL1505 |
| Pas dans cette branche : correctif à part, à décider | 1 | ACAL1239 (branche `cloud/lot26-acal1239-a-decider`) |

## Par défaut

« Rouge vu » veut dire : le test a été lancé avant le correctif et a échoué avec le message cité.

| Défaut | Commit | Test nommé | Rouge vu | Ce qui change |
|---|---|---|---|---|
| ACAL1272 (S2) | 74f03a52 | `frontend/src/features/calepinage/themeAtelier.test.mjs` :: « ACAL1272 : tablette et téléphone, la pastille d'état ne recouvre aucune part… » | « tablette : rangée 164,208 / pastille 172,173 se chevauchent » | Sur tablette (640 à 1023 px), la pastille d'état passe au-dessus de la rangée « Terminer le tracé » / « Annuler le dernier point ». Le téléphone n'avait pas le défaut. |
| ACAL2088, hors clause (S3) | dc056bde, f925c7cc | même fichier :: « ACAL2088 : Expert 640-1023 px… » et « ACAL2088 (rejeu)… » | « le corps de l'Expert passe à la ligne » ; second test : 35 verts, 1 rouge sur la feuille d'avant | En Expert de 640 à 1023 px : le panneau passe sous le centre, le champ Adresse retrouve sa largeur, la carte garde 360 px de haut, la bulle et la pastille se rangent dans le flux. Rien ne change à 1024 px et plus, ni en Guidé. |
| ACAL2030 (S4) | 81e1e2cf | même fichier :: « ACAL2030 : Expert, les listes déroulantes… » | « une règle Expert vise les select du constructeur » | Les listes déroulantes de l'Expert prennent le cadre du champ : filet fort, fond de surface, 44 px. Rayon laissé à 8 px (le texte de la tâche dit « rayon de champ », jeton v2). |
| ACAL1904 (S3) | b0a8d2d6, 03a17c2b, b0190ea5 | `frontend/src/features/calepinage/atelier/coque/etapes/EtapeToit.test.jsx` :: « ACAL1904 — … » (bloc « Lot 26 ») | « expected … not to match /white-space:\s*nowrap/ » ; reprise : 3 tests rouges sur la feuille d'avant | La bande de résumé de l'étape Toit grandit avec son texte, s'arrête avant la pile de zoom et ne passe plus sous le panneau. **Choix à confirmer** : sur un site sans toit, tant que la bande s'affiche (tracé en cours), la carte d'adresse et la consigne « Localisez le toit… » se retirent. |
| ACAL1519 (S4) | 7032701f | même fichier :: « ACAL1519 — deux colonnes du total des zones tiennent dans les 254 px… » | « expected 264 to be less than or equal to 254 » | La règle jumelle du total des zones passe de 7,5 rem à 7 rem, comme la classe du composant : deux chiffres par ligne. |
| ACAL1441 (S4) | 215773aa | `apps/web/src/scripts/roofPro11/obstaclesUi.test.ts` :: « ACAL1441 — phrase de dégagement de la carte obstacle » ; `EtapeToit.test.jsx` :: « ACAL1441 — la parenthèse de dégagement est une note à part… » | note `undefined` ; règle absente | La mesure et le dégagement tiennent sur une ligne ; l'origine du chiffre (« recul de base, aucun dégagement société pour ce type ») passe en note dessous. Aucun mot retiré. |
| ACAL1505 (S3) | 610aba0d, 4f5588a8 | `apps/web/src/scripts/roofPro11/optimizer.test.ts` :: « ACAL1505 : cible servie ⇒ la carte « Couvre le besoin » dit la cible servie… » | reçu « 9 panneaux suffisent (estimation : 112 % du besoin)… » | Quand l'ERP sert une cible (ex. « 6 panneaux, Factures du lead »), la carte « Couvre le besoin » dit ce nombre et sa source, plus un second nombre estimé par le navigateur. **Reste à décider**, voir plus bas. |
| ACAL508 | 8520a317 | `apps/web/src/scripts/roofPro11/mapDraw.test.ts` :: « ACAL508 — la ligne « Image : » est en 12 px… » | l'opacité était présente | La note de source d'image prend la couleur d'un jeton (`text-lune-faint`, qui mène à `--muted-foreground` dans l'ERP), sans opacité. |
| ACAL1641 | d4dfe8cf | `apps/web/src/scripts/roofPro11/cablageHooks2.test.ts` :: « ACAL1641 — survol joué en « Déplacer les panneaux »… » | rouge sur le branchement avant l'extraction ; deux mutants rouges (texte vidé, affectation forcée à vide) | Le survol et la pose de l'affectation sortent dans `survolModules.ts` (comportement inchangé) et sont joués : module raccordé « · chaîne 1 », non raccordé « · non raccordé », bulle cachée hors module. Un test existant qui épinglait l'ancienne fermeture par son texte pointe maintenant sur le nouveau module. |
| ACAL1713 (S2) | 367a3756 | `backend/django_core/apps/calepinage/tests/test_acal_sld_conception_reelle.py` :: `ConceptionReelle::test_acal1713_sans_norme_la_nomenclature_servie_liste_ce_que_la_planche_dessine` | `None != ['1 u']` | La nomenclature vide était déjà corrigée sur la base (commit 0fda5494, absent du code rejoué). Le test passe par `GET schema-unifilaire/` sur un calepinage en base sans norme. Il manquait la barrette de terre, que la planche dessine : ajoutée (1 u, aucun calibre). Une assertion exacte de `core/tests/test_electrique_schema.py` gagne cette ligne. |
| ACAL1639 | e7aacc09 | `…/tests/test_acal_refus_simulation.py` :: `PreVerificationApiTest::test_acal1639_toit_trace_sans_module_409_vers_l_etape_panneaux` | cible `toit`, trois cas | Un toit tracé sans module mène le refus à l'étape Panneaux. Corrigé dans `manquants_simulation.py::_cible_sans_module` ; `chaines.py` n'est pas touché. |
| ACAL1623 (S3) | 7e73cbb9 | `…/tests/test_parcours_guide_service.py` :: `AvertissementsServisNonFusionnesTest` ; `EtapeResultats.test.jsx` :: « ACAL1623 » (Guidé et Expert) | 0 occurrence de la phrase ; élément introuvable | Deux avertissements de texte différent ne sont plus fondus en une ligne « × n ». La phrase du rendement hors plage a son code et se lit à l'étape Résultats, en Guidé comme en Expert. |
| ACAL2037, hors clause (S4) | 68f5104d | `frontend/src/features/calepinage/production/PanneauProduction.test.jsx` :: « ACAL1623 deux textes différents restent deux lignes ; ACAL2037 un texte identique n'est dit qu'une fois » | 2 lignes au lieu de 1 | Cause : deux contrôles électriques servent la même phrase de norme. Corrigé à l'écran (une ligne par texte identique) ; le serveur garde une ligne par contrôle, parce que le compte du rail doit rester égal à la pastille. |
| ACAL1301 | dedfc8c7 | `frontend/src/features/calepinage/SchemaUnifilairePanel.test.jsx` :: « ACAL1301 sans norme… » | 0 `tspan` | La phrase du côté réseau passe à la ligne, entière, et s'arrête avant la carte Onduleur. |

## Rejeu à l'écran

Pile de démonstration locale (Postgres, base créée sans rejouer les migrations, `seed_demo`, Vite ; Chromium seul). Mesures par `getBoundingClientRect` et `elementFromPoint`, captures ouvertes.

| Défaut | Vu à l'écran après correctif |
|---|---|
| ACAL1272 | 820 × 1180, 3 coins : pastille y 902-944, boutons y 972-1016, disjoints ; boutons 139 × 44 et 181 × 44, une ligne. Même résultat à 390, Guidé et Expert. |
| ACAL2088 | Expert 700 / 768 / 1000 : champ Adresse large (449 px à 768, environ 90 avant), carte de 360 px, pile de zoom entière, rien de recouvert. 1024 et 1440 : mêmes mesures qu'avant. |
| ACAL1904 | 1440, 3 points : bande entière (95 = 95), plus rien dessus ni dessous, boutons de zoom atteignables. Vérifié aussi à 820, 1024, 1280. |
| ACAL1519 | 1024 × 800 : grille 115 px + 115 px, deux chiffres par ligne. |
| ACAL1441 | Une ligne « … · Dégagement autour : 0,3 m », note dessous, « − » et « + » libres. |
| ACAL2030 | Quatre listes et celle de l'assureur : 44 px, même filet et même fond que le champ Adresse. |

Le premier rejeu a refusé deux correctifs (ACAL1904 : bande recouverte par la carte d'adresse ; ACAL2088 : carte réduite à 187 px). Ils ont été repris et mesurés de nouveau : c'est l'origine des commits « suite au rejeu ».

## Ce qui reste

- **ACAL1239 (S2), pas dans cette branche.** Cause établie : « Générer le devis » sur une pose complète pas encore simulée fige la production « standard de la ville », puis la conception se recalcule sur la pose et l'atelier relu dit un autre chiffre ; rien ne met le devis à jour. Le test existant donne la même conception doublée aux deux côtés et ne voit pas cet écart de temps. Un correctif est écrit et prouvé sur `cloud/lot26-acal1239-a-decider` (trois commits, partis de la même base) : la génération lance la simulation et refuse en clair (« La simulation de la pose est en cours : réessayez dans une minute. ») tant qu'elle n'a pas rendu. Il n'est pas réuni ici pour deux raisons : la sortie du refus dépend d'un marqueur en cache (cache vidé ou en panne : le bouton pourrait refuser sans fin, non vérifié) ; et sur le chemin réel le devis et l'atelier sont alors d'accord, mais sur le chiffre de la ville, parce que la simulation de la pose se périme dès que la conception est enregistrée (son empreinte contient la consommation et le tarif de la conception). **À décider** : les nouveaux devis doivent-ils porter le chiffre de la pose (correctif dans l'empreinte de simulation ou dans la conception, hors de ce paquet), et le refus « simulation en cours » est-il acceptable sur le bouton ?
- **ACAL1505, à décider.** Pour une même pose, le tableau des variantes dit « % du besoin » (production ÷ besoin estimé d'après la facture) et sa production estimée par le navigateur ; la carte dit la part de la consommation et la production servies par l'ERP. Faut-il que le tableau montre les valeurs servies, ou seulement renommer sa colonne (« % du besoin estimé ») ? Les fichiers concernés sont `matrix.ts` et `TableauComparatif.jsx`.
- **ACAL1904 au téléphone (390 px).** La carte d'adresse couvre encore la bande : règle du téléphone non touchée, déjà là sur la base. À 820 px, le long message « Surface du toit refusée… » reste sur une ligne et sort de la bande ; le faire passer à la ligne donne une bande de 247 px qui couvre les boutons du tracé. Il faut un message plus court ou un autre emplacement : choix de conception.
- **ACAL1272 au bureau.** À 1024 et 1440 px, en Guidé, la pastille « Double-cliquez… » mord d'environ 10 px sur « Annuler le dernier point ». Déjà là sur la base, non corrigé.
- **ACAL2037, deux suites.** `ResultatAvantSimulation.jsx` liste aussi les manques sans retirer les doublons (non vérifié). La source du doublon est côté serveur (`pret_a_envoyer.py` / `electrique.py`).
- **Vu en passant, Expert 768 px** : « Générer le devis » coupé à droite de l'écran ; déjà là avant les correctifs.

## Relecture

- **Premier relecteur neuf (opus) : PAS PRÊTE, un point bloquant.** ACAL1505 : avec une cible servie qui tient sur le toit, la carte « Couvre le besoin » disait la cible et la note juste dessous disait « Aucune pose ne couvre le besoin » (estimation du navigateur). Les 14 tests nommés étaient verts sur la branche et rouges sans leur correctif.
- **Corrigé par 4f5588a8** : une seule règle (`cibleProduction.ts::panneauxDeCouverture`) sert à la carte et à la note. Cible servie qui tient : aucune note. Cible servie qui ne tient sur aucune pose : « Aucune pose ne tient la cible (origine, N panneaux) : le toit en tient au plus M. », sans pourcentage estimé. Sans cible servie : rien ne change. Test : `optimizer.test.ts` :: « ACAL1505 : cible servie qui tient ⇒ carte de la cible, aucune note… » (rouge vu : « expected 'Aucune pose ne couvre le besoin, même…' to be null » ; deux mutants rouges).
- **Second relecteur neuf (opus), sur b92261b6 : PRÊTE, aucun point bloquant.** Il a revu rouge sans correctif chacun des tests nommés (ou un mutant pour ACAL1641), relancé 2 059 tests de l'outil du toit, 36 de `themeAtelier`, 443 d'écran et 341 du serveur, tous verts. Non couvert par lui : rejeu à l'écran, Safari, `tsc`, suites complètes.
- Remarques facultatives des relecteurs, laissées en l'état : le test d'ACAL2037 est parti dans le commit d'ACAL1623 (7e73cbb9) ; `ListeManques` montre une ligne quand le rail en compte plusieurs identiques ; un `!important` sur `#rp9-etat-vide` ; la règle Expert d'ACAL2088 sur `.cal-coque-sur-carte` n'exclut pas l'étape Résultats ; un commentaire ACAL1987 resté au-dessus de `RendementHorsPlage` dans `EtapeResultats.jsx`.

## Contrôles

- `python -m flake8 --isolated --max-line-length=120` sur les fichiers Python touchés : propre.
- `eslint` sur les fichiers d'écran touchés : propre.
- `vitest`, `frontend/src/pages/ventes` et `frontend/src/features/calepinage` : 274 fichiers, 4 453 tests verts. `themeAtelier.test.mjs` (lancé par `node --test`) : 36 verts.
- `vitest`, `apps/web/src/scripts/roofPro11` : 61 fichiers, 2 059 tests verts.
- Serveur, 108 modules de test liés aux fichiers touchés, lancés en série sur la branche (avant les commits « suite au rejeu », qui ne touchent que des feuilles CSS et leurs tests) et sur la base : 2 642 tests sur la branche, 2 638 sur la base, les **mêmes cinq échecs** des deux côtés, tous dus à la base locale (deux tests qui rejouent une migration, deux qui déposent un fichier sans stockage, un budget de requêtes).

## Limites

- Base locale créée sans rejouer les migrations ; pas de stockage de fichiers ; PVGIS fermé (les tests le doublent) ; aucune CI (pas de PR).
- Pas de rejeu à l'écran pour ACAL1713, 1639, 1623, 2037, 1301, 508, 1641, 1505 : aucune simulation ne tourne sur la pile locale et la norme n'y est pas réglable simplement. ACAL1301 : la largeur d'un caractère est estimée à 7,2 px, pas mesurée au rendu.
- Chromium seul : iPhone et iPad sous Safari restent à voir au poste (ACAL1272).
- `eslint` ne tourne pas dans `apps/web` (pas de configuration) ; `tsc` y signale des erreurs déjà présentes hors des lignes touchées, les deux de `optimizer.ts` (l. 636 et `majChiffrage`) existent à l'identique avant le dernier commit.
- Trois défauts ont deux ou trois commits (correctif, puis reprise après le rejeu) au lieu d'un seul.
