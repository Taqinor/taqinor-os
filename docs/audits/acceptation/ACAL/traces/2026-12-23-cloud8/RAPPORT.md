# Preuves en direct du calepinage — session cloud8 (23-24/12/2026)

Branche `lot69/cloud8-preuves`. Aucune tâche n'est cochée par cette session. PVGIS est bouchonné (réponse figée,
`pile/bouchon_pvgis.py`) : aucun chiffre de production n'est prouvé, seulement des écrans, phrases, états et égalités.

## FAIT FOI
sha joué : f0d34ca399 (`origin/main`, lots 82 et 83) — tête du code 789c08823d. Le rapport à lire est désormais
`docs/audits/l5-calepinage/cloud/cloud8-RAPPORT.md` (verdict par tâche, contrôles, réserves). Enregistrement :
`docs/audits/acceptation/ACAL/2026-12-25-f0d34ca39.md`, 27 tâches couvertes. Nouveau défaut du produit établi : ACAL2178
(`BoutonDevis.jsx::syncConfirmee`, la question « Quel matériel garder ? » reste après la mise à jour du devis).

## Historique (lot 81, 728c389e12 — remplacé par ce qui précède)
sha joué : 728c389e12 (`origin/main`, lot 81) — rejeu complet du 25/12/2026, 13 specs l'une après l'autre sur une pile propre, 144 étapes, 32 rouges. Tableau : `sorties-728c389e1/TABLEAU.md` ; sorties brutes à côté ; traces Playwright des étapes couvertes : `playwright-728c389e1/` ; enregistrement : `../../2026-12-25-728c389e1.md`. Le rejeu du lot 80 (235d6c3b2a, 40 rouges) reste à côté (`sorties-235d6c3b2/`, `../../2026-12-25-235d6c3b2.md`).

Changements du lot 80 au lot 81 (étapes passées de rouge à vert, aucune de vert à rouge) : pans superposés `L74.P102-01-DEVIS-APPROBATEUR`, `-NON-APPROBATEUR`, `-CORRIGE` (le serveur refuse maintenant) ; `C7.2146`, `P81.ACAL2146-ecran`, `P81.ACAL2146-variante` ; `P81.ACAL2167-voir-pan-a-la-main` ; `P76.montrer-client`.
- ACAL1314 passe à PROUVÉE (verte dans `acal20` et `acal23`).
- ACAL2146 reste rouge par `C7.2146-assistant` et `P81.ACAL2146-assistant` seulement (« corrigé en place » dans la confirmation de l'assistant).
- ACAL2167 reste rouge par `L73.2167-AUTO` seulement.
Ce qui suit vaut pour le lot 81 avec ces trois corrections ; le reste des listes est inchangé.

PROUVÉE (toutes étapes vertes à ce rejeu) : ACAL1298, 1311, 1314, 2052, 2150, 2152, 2153, 2154, 2161, 2162, 2163, 2170, 2171, 2172, 2174, 2175, 2176, 2177, 792, 813.
- Nouvelles depuis b8fbad3093 : ACAL2150 (parcours à toutes clauses `acal21`, la ligne d'écart du PDF est affirmée), ACAL792 et ACAL813 (clauses manquantes jouées dans `acal23`).

DÉFAUT (rouge à ce rejeu, défaut du produit lu dans le code) : ACAL2158 (« 1.1 KW », `PompagePanel.jsx` ~776) ; ACAL2159 (20° « supposée » au lieu des 25° saisis, `inclinaison_residentielle.py::plan_du_devis`) ; ACAL2166 (la consigne du tracé bouge encore au téléphone, 6,4 px, `BandeauxCoque.jsx`) ; ACAL2146 (annonce 83 800 MAD et câble 60→120, la V2 créée vaut 82 900 et garde 60, `apercu_resynchro.py::apercu_de_resynchronisation` ; « corrigé en place » dans `agent_actions.py` `PUBLIER_DEVIS.confirm_summary`) ; ACAL2164 (« 1 posés », « 1 panneaux », `affichageErp.ts`, `chiffresVariante.ts`, `constructeur.js::accorderNote`) ; ACAL2088 (toit à 29 % de la carte, `cadrageToit.ts::cadrerALaFermeture`) ; ACAL1312 et ACAL1835 (28 contrôles visibles pour 22 au plus) ; ACAL700 (« Renseigner » donne le focus à « Nom », `ResultatIncomplet.jsx::ficheDuPanneau`, `StockList.jsx` ~1071) ; pans superposés P102-01 (le serveur ne bloque pas ; lot 81 annoncé).
À ARBITRER (rouge par le libellé de la tâche, comportement voulu dans le code) : ACAL2160 (le refus en mode Expert omet « (mode Expert) », `PanneauOptimiser.jsx` ~295) ; ACAL935 (cadre « 5 points (toutes les étapes) », résumé « 3 points », commit 02b77c0646) ; ACAL2035 (la proposition ne nomme pas l'autre chiffre, la tâche met `/proposal` hors périmètre).

INSTABLE (verte dans un rejeu isolé, rouge au rejeu complet — ne pas cocher) :
- ACAL2167 : `L73.2167-AUTO` rouge ici et sur b8fbad3093 ; son parcours `P81.ACAL2167-voir-pan-a-la-main` vert chez la lane K et à mon rejeu isolé, rouge au rejeu complet.
- ACAL2173 : `L73.2173-TEL` rouge (49 lignes sur 50, ordre de la liste), `P75.liste-TEL` et le parcours `acal21` verts.
- ACAL2178 : étapes L73 et parcours `acal21` verts ; les deux étapes L74 rouges (409 pendant un recalcul).
- ACAL1917, ACAL1641, ACAL2165 : parcours `acal22` verts ; `C7.1917` et `C7.1641-passage1/2` rouges.
- ACAL1253, ACAL1713, ACAL1314 : rouges dans `acal20` au rejeu complet (vertes sur b8fbad3093 ; `acal20` a été réécrite depuis pour retirer les attentes à durée fixe) ; ACAL1314 verte dans `acal23`.
PARTIEL : ACAL815 (la valeur « 2,4 m³/h » de l'exemple dépend de PVGIS, bouchonné) ; ACAL1280 (`Tuile` n'a aucun consommateur ; pastille et carte d'étape non mesurées) ; ACAL1252 (0 ligne concernée sur la démonstration).
Hors enregistrement : ACAL385 (lane I, spec existante, non rejouée par l'orchestrateur).

Gardes au commit de ce rapport : `eslint` propre sur `e2e/acceptation/` ; `check_test_determinism.py` vert (six specs reprises de `lot69/integration-85`) ; `check_acceptation.py` OK ; `check_test_placement.py` rouge tant qu'aucune tâche cochée ne porte la phrase « Nouveau dossier car : » (essai rc=0 décrit plus bas) ; un test de `stage-names` exige `pwsh`, absent du conteneur.
Rejouer sans modèle : `pile/rejeu_complet.sh <arbre> <url> <base> <redis> <sha> <sortie>` écrit `TABLEAU.md`. Rapports des lanes : `RAPPORT-lane-K.md`, `-L.md`, `-M.md`.

### Détail — rejeu sur l'arbre fusionné (`origin/lot69/base-73b` b8fbad3093 + les specs), 24/12/2026
Tout ce qui suit cette section est l'historique des rejeux précédents (d6783e354, a7553a71e, 9c4be7175) : leurs enregistrements sont retirés, leurs sorties restent dans `sorties-*/` et `etapes-*.json`. Seul `../../2026-12-24-b8fbad309.md` couvre des tâches.

Arbre joué : la branche `lot69/cloud8-preuves` après fusion de b8fbad3093 (aucun fichier du produit n'y diffère de b8fbad3093). Pile : celle de `pile/README.md`, remontée après un redémarrage du conteneur, base propre recopiée. Une seule exécution à la fois (deux exécutions simultanées se volent le fichier de connexion : `acal20-pileA.txt` en est la trace, sans valeur de preuve).

### Réponse aux quatre points du second jugement
1. **`check_test_placement.py --base origin/main` : ÉCHEC, 10 fichiers — non corrigeable sans cocher.** Le code de la garde (`juger`) n'admet un fichier de test neuf que par une ligne de tâche COCHÉE par la PR ; une ligne dans le fichier de test n'est pas lue. Essai fait sur une copie jetable (jamais poussée) : en cochant ACAL2153 et en ajoutant à sa ligne « Nouveau dossier car : les parcours de preuve en direct des lots 73 à 75 vont par lane dans `frontend/e2e/acceptation/acal11.spec.js` à `acal20.spec.js`, les specs ACAL existantes dépassant déjà 900 lignes. », la garde rend `OK — placement des tests conforme (AMET84)`, rc=0. La session qui coche n'a que cette phrase à poser.
2. **ACAL2162 / ACAL2172 : pas de contradiction dans le produit.** Le test du produit `test_cal211_plan_pose.py::test_lot69_aucune_cote_ni_lettre_dans_la_colonne_de_la_legende` lit « aucune cote dans la légende » comme « aucun texte d'un groupe de cote au-delà de x = 214 mm ». La spec affirme cela (aucune valeur tournée ni lettre seule dans la colonne) ; les lignes « Sud : 0,04 m » de la légende sont la liste en toutes lettres d'ACAL2172. La preuve fausse était l'enregistrement d6783e354 (ancienne assertion) : retiré. Les deux étapes sont vertes sur la base à jour.
3. **Sorties brutes** : `sorties-b8fbad309/acalNN.txt`, commande en première ligne, heure de début, code de sortie en dernière ligne. ACAL2154 et ACAL2174 : `acal11.txt`.
4. **Traces Playwright** : `playwright-b8fbad309/<étape>.zip`, une par étape couverte (27), ouvrables par `npx playwright show-trace`. Les images du film en sont retirées pour le poids (20 Mo au lieu de 57) ; instantanés du DOM, réseau et console y sont. Les étapes non couvertes n'ont pas leur trace au dépôt. ACAL1252 et ACAL385 : non jouées en navigateur par moi (voir plus bas).

### Verdicts sur l'arbre fusionné
| Tâche | Verdict | Étapes | Remarque |
|---|---|---|---|
| ACAL2153, 2154, 2161, 2171, 2172, 2174, 2175, 2177 | PROUVÉES | toutes vertes | |
| ACAL2162 | PROUVÉE | L73.2162 | lecture du point 2 |
| ACAL2176 | PROUVÉE | TEL, BUREAU | vertes 3 fois ; 1 rouge au rejeu des traces = nettoyage de la spec (suppression du lead refusée par une clé étrangère), `acal14-traces.txt` |
| ACAL2163, ACAL2052 | PROUVÉES | C7.2163, C7.2052 | 2163 : la carte écrit désormais le % avant le nombre ; l'assertion n'impose plus l'ordre, les trois valeurs restent exigées |
| ACAL2152, ACAL1298 | PROUVÉES | C7.2152, P75.panneaux-bureau | en défaut sur les bases précédentes, corrigées par la base |
| ACAL2170 | PROUVÉE à l'écran | L73.2170, P75.resultats-mois | le test nommé par la tâche n'est plus en `fixme` ; il n'a pas été lancé ici |
| ACAL1253, 1713, 1311 | PROUVÉES | P76.copie-onduleur, schema-sans-norme, demarrage-rapide | 1253 sur des données de démonstration (pas « le calepinage 9 ») ; 1713 : 320 px non mesuré |
| ACAL385 | PROUVÉE par la lane I, non rejouée par l'orchestrateur | spec existante `calepinage-mesures-ecran` | hors enregistrement ; détail dans `RAPPORT-lane-I.md` |
| ACAL2167 | DÉFAUT (recul) | L73.2167-AUTO rouge 2 fois | après l'aller-retour, la note du pan passe de « Aucune cible de puissance… » à « 126 posés / 126 à poser. » ; verte sur a7553a71e |
| ACAL2158, 2159, 2160, 2166, 2146, 2164, 2035, 2088, 1312, 1835 | DÉFAUT | inchangé | voir « Défauts trouvés » |
| ACAL2178 | DÉFAUT | L74.2178-* rouges | les trois étapes L73 sont vertes |
| ACAL700 | DÉFAUT | P76.resultat-incomplet | « Renseigner » n'ouvre pas le champ servi (`ResultatIncomplet.jsx::ficheDuPanneau`, `lienManque.js`, `StockList.jsx`) |
| ACAL935 | DÉFAUT sur « même phrase » | P76.a-completer | cadre « 5 points (toutes les étapes) », résumé « 3 points » ; voulu par le commit 02b77c0646 : tâche ou produit à réaligner |
| ACAL1917 | DÉFAUT | C7.1917 rouge 3 fois | |
| ACAL2173 | PARTIEL | L73.2173-TEL rouge, P75.liste-TEL verte | |
| ACAL2150 | PARTIEL | C7.2150 verte | la spec n'affirme pas la ligne « Écart simulation / devis 0,0 % » du PDF |
| ACAL1641, ACAL2165 | À REJOUER | vertes ici, rouges sur a7553a71e | course à l'ouverture pendant un recalcul |
| ACAL792, 813, 815, 1314, 1280 | PARTIEL | vertes | clauses non jouées listées dans `RAPPORT-lane-I.md` et, pour 1314 et 1280, ci-dessous |
| ACAL1252 | PARTIEL | hors navigateur | `--dry-run` rend 0 ligne concernée sur la démonstration (`../../captures/P76-ACAL1252-dryrun-demo.txt`) ; liste de production non jouable ici |
| Pans superposés (P102-01) | DÉFAUT | 2 rouges | le serveur rend 201 |
| R105-7, R104-9, P102-12 | verts | | constats du lot 74, dans aucun `couvre:` ; R104-9-APRES-ENREGISTREMENT est verte ici (rouge sur a7553a71e) |

ACAL1314 : sans devis, « Envoyer le lien » est grisé avec sa raison au lieu d'être absent ; le bouton du relevé s'appelle « Voir en 3D ». ACAL1280 : `Tuile` n'a aucun consommateur dans le calepinage ; pastille et carte d'étape non mesurées.
C7.2164-LISTE est rouge par la pile seule (images du toit perdues par le stockage au redémarrage, 404) ; ACAL2164 reste en défaut par C7.2164-ACCORDS.

## Où lire quoi
- Enregistrements (tâches PROUVÉES seulement dans `couvre:`) : `../../2026-12-24-a7553a71e.md` (tête de `main`, lot 74
  fusionné, base propre) et `../../2026-12-24-d6783e354.md` (premier rejeu, `main` avant le lot 74).
- Toutes les étapes jouées, y compris celles des tâches NON couvertes : `etapes-a7553a71e.json`, `etapes-d6783e354.json`.
- Sorties brutes de Playwright du rejeu sur a7553a71e : `sorties-a7553a71e/*.txt` (`--trace off`, règle de l'environnement).
- Specs : `frontend/e2e/acceptation/acal11.spec.js` à `acal15.spec.js`, `acal17.spec.js`. Captures : `../../captures/`.
- Pile : `pile/` (Postgres 16 local, Redis, moto à la place de MinIO, gunicorn, Celery, `vite preview`, données `seed_demo`).

## Verdict par tâche (rejeu sur a7553a71e, pile isolée, base propre)
| Tâche | Verdict | Étapes | Remarque |
|---|---|---|---|
| ACAL2153 | PROUVÉE | L73.2153 | 158 textes lus, aucune phrase anglaise hors titres de pages publiées |
| ACAL2154 | PROUVÉE | L73.2154-SANS, -AVEC | carte, avis, geste, DXF sans puis avec chaînes |
| ACAL2161 | PROUVÉE | L73.2161 | une seule échelle ; pièce ancienne : carte non imprimée, motif daté |
| ACAL2167 | PROUVÉE | L73.2167-AUTO, -NEUF, -MAIN | « Voir » un pan ne change pas le mode du besoin |
| ACAL2171 | PROUVÉE | L73.2171-BUREAU, -TEL, -ZERO | phrase sous le chiffre, bouton vers Électrique |
| ACAL2172 | PROUVÉE | L73.2172-BUREAU, -TEL | « Nord : … m » en légende, lettres seules sur le dessin |
| ACAL2174 | PROUVÉE | L73.2174-BUREAU, -TEL | « Relancer » sur échec seulement |
| ACAL2175 | PROUVÉE | L73.2175-BUREAU, -TEL | même ligne « N panneaux · kWc » aux deux tailles |
| ACAL2176 | PROUVÉE | L73.2176-TEL, -BUREAU | « Montrer au client » d'un toucher (44 × 44 px) |
| ACAL2177 | PROUVÉE | L73.2177-BUREAU, -TEL | « Onduleur enregistré », heure de la barre changée |
| ACAL2163 | PROUVÉE | C7.2163 | mêmes cartes à l'ouverture et au rechargement |
| ACAL2052 | PROUVÉE | C7.2052 | reprise d'un onduleur désigné sur l'original, phrase du refus lue |
| ACAL2162 | À TRANCHER | L73.2162 (verte) | sortie du cadre, trait de rappel et valeur prouvés ; « aucune cote dans la légende » lu comme « aucune cote DESSINÉE dans la colonne de la légende » (la ligne « Sud : 0,04 m » est celle qu'exige ACAL2172) |
| ACAL2165 | À TRANCHER | C7.2165-OBSTACLES, -ESTOUEST, -MONTRER vertes | son point « info-bulle » partage l'étape C7.1641-passage1, rouge pour ACAL1641 ; vert dans passage2 |
| ACAL2170 | PARTIEL | L73.2170 (verte) | mesure à l'écran verte ; la preuve nommée par la tâche (cas CI « Lot 69 (a) ») reste en `test.fixme` |
| ACAL2173 | PARTIEL | L73.2173-BUREAU verte, -TEL rouge au rejeu | moins de 5 s et aucune mise en file prouvés au bureau ; clause du repli des anciennes simulations sans rien à observer |
| ACAL2178 | PARTIEL | L73.2178-* vertes | seul l'onduleur est joué ; la pompe (D-ACAL-322) n'est pas comparée (`arbitrage_devis.py::LIBELLES`) |
| ACAL2150 | PARTIEL | C7.2150 (verte) | écran bon ; le rapport PDF imprime encore « Écart simulation / devis 0,0 % » (voir défauts) |
| ACAL1917 | PARTIEL | C7.1917 (verte) | valeurs stables bonnes ; la part « ≈ 50 % » disparaît quelques secondes après rechargement |
| ACAL2158 | DÉFAUT | L73.2158 | voir 1 |
| ACAL2159 | DÉFAUT | L73.2159-CHAMP-AU-SOL | voir 2 |
| ACAL2160 | DÉFAUT (Expert) | L73.2160-OPTIMISER-EXPERT | voir 3 |
| ACAL2166 | DÉFAUT (1 point sur 5) | L73.2166-TRACE | voir 4 |
| ACAL2146 | DÉFAUT | C7.2146, -assistant, -V3 | voir 5 |
| ACAL2152 | DÉFAUT | C7.2152 | voir 6 |
| ACAL2164 | DÉFAUT (1 point) | C7.2164-ACCORDS | voir 7 |
| ACAL1641 | DÉFAUT | C7.1641-passage1 | voir 8 |
| ACAL2035 | À TRANCHER | C7.2035 (rouge) | voir 9 |

## Défauts trouvés (promis / vu / où)
1. **ACAL2158** — virgule décimale partout / l'écran du pompage écrit « POMPE RETENUE · 1.1 KW » / `frontend/src/features/calepinage/pompage/PompagePanel.jsx:776` (`pompe.pompe_kw` sans mise en forme). Le PDF écrit bien « 1,1 kW ».
2. **ACAL2159** — le champ au sol saisi à 25° doit servir l'étude du devis / l'étude enregistre `inclinaison_deg: 20`, `inclinaison_source: 'supposee_pose_reelle'`, sans rien dire à l'écran ni au PDF / lu, non vérifié par test : `backend/django_core/apps/ventes/domain/inclinaison_residentielle.py::plan_du_devis` rend la main avant `plan_des_surfaces_de_pose`.
3. **ACAL2160** — le refus nomme étape, onglet ET mode / en Expert, « …ouvrez l'étape Toit, onglet « Terrain ». » sans le mode / `frontend/src/features/calepinage/atelier/PanneauOptimiser.jsx::poserSurLeChamp` (tenu par `PanneauOptimiser.test.jsx:180` : voulu par le code, à trancher).
4. **ACAL2166** — la consigne du tracé ne bouge pas / à 390 × 844 en Expert, au premier coin, elle descend de 40,4 px (attendu ≤ 1) : l'en-tête passe à trois rangées avec « Modifications non enregistrées » / `atelier/BarreEnregistrement.jsx:49`, `56-coque-responsive.css:458` et `:465`. Les quatre autres points de la tâche sont verts.
5. **ACAL2146** — (a) l'aperçu annonce « Câble solaire 60 → 120 » et 83 800 MAD, la version 2 créée garde 60 et vaut 82 900 ; le toast répète 83 800 ; (b) `agent_actions.py::PUBLIER_DEVIS.confirm_summary` dit « un devis envoyé est corrigé en place » alors que la route crée une version 2 ; (c) sur un devis déjà en version 2, l'écran annonce encore « version 2 » (`BoutonDevis.jsx::MESSAGE_ENVOYE_VERSION_2`).
6. **ACAL2152** — aucun mot d'insistance en majuscules / écran batterie : « dispatchés comme UNE banque », « ne sont donc PAS publiés » / `services/etapes/batterie.py::MENTION_PLUSIEURS_GROUPES`.
7. **ACAL2164** — accords au singulier / « 1 posés / 8 à poser » (`affichageErp.ts::texteSurDevis`), « re-résolu : 1 panneaux » (`optimizer.ts`), « 1 panneaux · 0,71 kWc » (`chiffresVariante.ts` ou `zones.ts`, attribution à la lecture). Les six autres points sont verts.
8. **ACAL1641** — la bulle d'un module nomme sa chaîne / « Accès solaire … » seul quand l'atelier s'ouvre pendant un recalcul de la conception, même après sa fin / `useAtelierBoot.js::pousserAffectationAtelier` pousse `null` à l'hydratation et rien ne repousse.
9. **ACAL2035** — la proposition et le rapport nomment chacun l'autre chiffre / la proposition n'affiche que 12 453 kWh/an ; mais la même tâche met le PDF `/proposal` hors périmètre et D-ACAL-86 répond « un seul chiffre » : à trancher.
10. **ACAL2150** — aucune mention d'écart à 0,0 % / le rapport d'étude PDF imprime « Écart simulation / devis 0,0 % » / `apps/calepinage/services/rapport/production.py::_bloc_ecart_devis` (vu dans `captures/ACAL2150-rapport.txt` ; la spec ne l'asserte pas encore).

Hors tâches, vus en jouant : la matrice 12 × 24 du rapport d'ombrage déborde de la page A4 (colonnes après 19 h coupées,
`captures/ACAL2161-rapport-recent-page-2.png`) ; en Expert à 390 px, `#rp9-studio-scene` grandit sans fin (26 233 →
101 181 px, boucle entre `BandeauxCoque.jsx:214` et `56-coque-responsive.css:1359`/`:660`) ; bandeau « Calcul de la
conception du lead en cours » qui reste après la fin du calcul ; « Devis à jour » affiché juste après avoir désigné un
autre onduleur ; le produit appelle `power.larc.nasa.gov` (refusé par le réseau de la session, rien n'est sorti).

## Non joué
- ACAL2144, ACAL2155 : attendent PVGIS (fermé jusqu'au 4 janvier).
- WebKit, vrai téléphone (390 × 844 émulé seulement), fond satellite (403 déclaré), rechargement entièrement hors ligne.
- Les tâches « acceptation » de groupe (ACAL351, 490, 1031, 1254, 1327, 1449, 1554, 1673, 1757, 1841, 1975, 2028, 2029),
  ACAL1828/1831 (fidélité à la maquette, jugée à l'œil), ACAL1286/1346/1347 (corrections de specs), ACAL2147/2149/2156.

## Pour la session qui cochera
- `check_test_placement.py --base origin/main` REFUSE les specs `acal11` à `acal17` : fichiers de test neufs sans
  « Nouveau fichier car : ». La garde n'admet un fichier neuf que si une ligne de tâche COCHÉE porte cette phrase (ou
  « Nouveau dossier car : ») et cite le chemin entre backticks ; cette session ne coche rien, donc ne peut pas la
  rendre verte. À la coche, ajouter sur une ligne cochée : « Nouveau dossier car : une spec d'acceptation par lot de
  preuves, `frontend/e2e/acceptation/acal11.spec.js` ».
- Piège du harnais corrigé dans les specs : `expect.soft` dans le corps d'une étape faisait écrire PASS à
  `_oracles.js` sur un test rouge (vu sur ACAL2166). Les specs lèvent maintenant ; le harnais lui-même n'est pas modifié.
- Écart de méthode : une tentative d'appel réel à PVGIS a eu lieu pendant la mise au point du bouchon ; le réseau de
  la session l'a refusée (403), rien n'est parti.

## Lot 74 (fusionné dans `main` a7553a71e) — parcours prioritaires, spec `acal16.spec.js`, rejeu sur a7553a71e
Les étapes portent les numéros de constat du lot (R105-7, P102-01, R104-9, P102-12) : elles ne sont dans aucun `couvre:` ;
leurs résultats sont dans `etapes-a7553a71e.json` et `sorties-a7553a71e/acal16.txt`.
| Parcours | Verdict | Étapes |
|---|---|---|
| 1. Saisies électriques dans deux onglets (R105-7) | PROUVÉ | MEME-CHAMP (409, « modifiés ailleurs », Recharger / Garder ma saisie), CHAMPS-DIFFERENTS vertes |
| 2. « Quel matériel garder ? » par article (ACAL2178) | DÉFAUT | le choix et l'écriture sont justes dans les deux sens ; l'écran ment ensuite (deux étapes rouges) |
| 3. Pans superposés (P102-01) | DÉFAUT | dits à l'écran (SUPERPOSES, COTE-A-COTE vertes) ; non bloquants (deux étapes rouges) ; CORRIGE verte chez la lane, rouge au rejeu (« l'aire dite suit le tracé ») : à rejouer |
| 4. Résultats avec une pose non enregistrée (R104-9) | PROUVÉ + défaut voisin | bandeau aux deux nombres vert ; APRES-ENREGISTREMENT rouge |
| 5. Devis signé qui garde l'ancien dessin (P102-12) | PROUVÉ | SIGNE-RESEAU, SIGNE-HYBRIDE vertes (JSON public et SVG ; page client et annexe PDF non jouées) |

Défauts du lot 74 :
11. **P102-01 — le serveur ne bloque pas.** Un devis sort (201) sur des pans superposés, sans mention ni dérogation ; un compte non approbateur est bloqué à l'écran mais un POST direct sur `generer-devis/` rend 201. `apps/calepinage/services/devis.py` ne lit pas `controle_pans_superposes` (`services/pret_a_envoyer.py:1271`) ; côté écran `BoutonDevis.jsx` (`bloqueAvant = !peutDeroger && …`).
12. **R104-9 — Résultats après enregistrement : chiffre de l'ancienne pose.** L'étape restée ouverte montre 15 069 kWh (13 panneaux) sous « 11 panneaux · Simulation à jour » alors que le serveur sert 12 751 ; part après un aller-retour par Panneaux. Lu : `EtapeResultats.jsx`, `useResource(…, id)` ne relit pas après un enregistrement.
13. **ACAL2178 — « Resynchroniser » sans issue.** Après une mise à jour réussie, le devis reste « à rejouer » ; le bouton répond « Rien n'a été réécrit : le devis porte déjà cette conception » et l'alerte demeure. `apps/ventes/domain/concordance_calepinage.py` (`ecart_d_economie`), `apps/ventes/selectors_conception.py:288`, `BlocCalepinageDevis.jsx`.
14. **ACAL2178 — question déjà réglée encore posée.** « Quel matériel garder ? » reste affichée après la mise à jour alors que le serveur compte 0 écart ; part après « J'ai lu » ou un rechargement. `features/calepinage/commun/EcartsDevis.jsx`.
15. Mineurs : refus du module désigné imputé à l'onduleur avec une fausse raison (`apps/ventes/conception/moteur.py:305`) ; bulle rouge `#rp9-superposition` qui déborde ; sous charge, confirmations refusées en 409 `calepinage_occupe` après 31 à 38 s.

## Base du lot 75 (`origin/lot69/base-73b` 9c4be71757) — spec `acal18.spec.js` et rejeu de 2161, 2162, 2172
Enregistrement : `../../2026-12-24-9c4be7175.md`. Sorties : `sorties-9c4be7175/`.
| Tâche | Verdict | Étapes | Remarque |
|---|---|---|---|
| ACAL2161 | PROUVÉE | L73.2161 | rejouée sur cette base |
| ACAL2172 | PROUVÉE | L73.2172-BUREAU, -TEL | rejouée sur cette base |
| ACAL2162 | À TRANCHER | L73.2162 (verte) | même réserve de lecture que plus haut |
| ACAL2170 | PROUVÉE à l'écran | P75.resultats-mois | 12 mois, hauteurs mesurées à 1440 × 900 ; le test nommé par la tâche (« Lot 69 (a) ») reste en `test.fixme` dans `calepinage-mesures-hauteurs.spec.js` |
| ACAL2173 | PROUVÉE | P75.liste-BUREAU, -TEL, ancienne-simulation | 50 lignes en 3,1 à 3,3 s, aucune mise en file, ancien dossier jugé périmé à l'ouverture |
| ACAL1298 | DÉFAUT | P75.panneaux-bureau | « En stock » absent de la carte fermée du panneau (`EtapePanneaux.jsx::moduleAffiche`) |
| ACAL1312 | DÉFAUT | P75.panneaux-tablette | règles `@media` de la coque dans plusieurs feuilles (`coque/tablette.css`, `styles/roofbuilder.css:663`), constat par lecture |
| ACAL1835 | DÉFAUT | P75.panneaux-tablette | 29 contrôles visibles pour 22 au plus ; légende et lecteur du soleil empilés au lieu de côte à côte |
| ACAL2088 | DÉFAUT + clauses non prouvées | P75.rejeu-cadrage rouge ; retraits, report, soleil, toit-sombre vertes | « Créer le toit » 12,4 × 8,6 en Expert : toit à 29 % de la largeur (attendu 40 %) ; 1408 et 1515 partiels ; couleurs de la page publique non jouables (apps/web non servi) |

## Contrôles en fin de session
- `eslint` sur `acal11` à `acal18` : propre. `check_acceptation.py` : OK. `check_test_placement.py --base origin/main` : ÉCHEC attendu, 8 fichiers (voir « Pour la session qui cochera »).
- Une trace manque : `ACCEPTATION-ACAL-C7.2052.jpg` (le harnais n'a pas pu la prendre, page fermée en fin d'étape) ; la preuve visuelle d'ACAL2052 est dans `../../captures/ACAL2052-*.png`.
