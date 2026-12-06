# Lot 22 du calepinage — REPRENDRE ICI (écrit le 06/12/2026 vers 13 h 45 UTC)

Écrit par la session du portable (« go L5 — calepinage, suite ») au moment où son quota arrive à 100 %.
Pour : la session de l'AUTRE poste, sur l'autre compte Claude. Tout ce qui compte est sur GitHub ; rien ne dépend de
la mémoire de la session du portable.

## 1. État en une minute

- PR **Taqinor/taqinor-os#1635**, branche **`dev-lot22`**. Auto-fix allumé. Mise en file de fusion demandée
  (`gh pr merge 1635 --repo Taqinor/taqinor-os --auto`) : elle fusionne SEULE dès que les contrôles sont verts.
- Dernier passage complet des contrôles (sur `9ae40a02f`) : tout vert sauf `backend-tests-shard (0)` (5 tests).
  Les 5 sont corrigés par la lane `lot22/ci-shard0` (pliée, `a63cd7b06`). Le passage lancé par la poussée de cette
  note est le premier à pouvoir être entièrement vert : **le lire d'abord** (`gh pr checks 1635 --repo Taqinor/taqinor-os`).
- Plan : **864 tâches cochées** (84 dans ce lot), 449 non cochées (inventaire exact : `inventaire-restes.md`).
- **LOT GELÉ** (fondateur, 06/12) : plus rien n'entre dans le lot 22, sauf un rouge des contrôles. Tout défaut
  trouvé désormais part au lot 23.
- Production : sert toujours le lot 21 (`702c2e3f5e`). Rien du lot 22 n'est en ligne.

## 2. Ce qui reste, dans l'ordre

1. **Rouge éventuel du nouveau passage** : une lane courte par rouge (`lane-legere`), pli, UNE poussée. Chaque
   poussée sur `dev-lot22` annule et relance les contrôles (≈ 1 h) : ne jamais pousser pendant un passage utile.
2. **Fusion** : automatique au vert. Si la file retire la PR : corriger, re-mettre en file, jamais forcer.
3. **Après la fusion** (règle du fondateur du 06/12 pour CETTE campagne : la session déploie elle-même) :
   - coût : `PYTHONIOENCODING=utf-8 python .claude/skills/go-deep/outils/cout_session.py "<dossier de la session>"`,
     le dire au fondateur ;
   - déploiement : `scripts/deploy-prod.ps1` à jour depuis `origin/main`, un seul à la fois, jamais la minuterie
     `taqinor-autodeploy.timer`, ne jamais interrompre un `manage.py migrate` (le lot n'a AUCUNE migration) ;
   - tour court en LECTURE SEULE (curl racine 200 / api 401, `git log -1` dans `/opt/taqinor-os`,
     `/opt/autodeploy/deploy.log`, 12 conteneurs) ; jamais un rejeu qui écrit sur une vraie fiche ;
   - écrire au fondateur la liste de ce que le client et l'équipe voient changer (liste au § 6) ;
   - `plan_claims.py release` (voir § 7).
4. **Les 81 tâches « mission écrite, pas encore jugée »** : priorité du fondateur (« tu dois commencer par les 81 »).
   Voir § 3.
5. Puis le lot 23 (§ 5).

## 3. Les 81 tâches à juger (preuves en direct)

Missions : `missions-R84-suite.md` (R84 à R91, 73 tâches) et `missions-R72-suite.md` (R78, R79, R80, 22 tâches ;
recoupement : 81 identifiants uniques non cochés, liste case A de `inventaire-restes.md`).

| Mission | Sujet | État au moment de cette note |
|---|---|---|
| R91 | réglages société (7 tâches) | JOUÉE, trace commitée ; vérificateur lancé → `verdicts-R91.md` (s'il n'existe pas : le relancer) |
| R84 | Toit (10) | en cours ; trace `docs/audits/acceptation/ACAL/traces/2026-12-06/preuves-R84.md` |
| R85 | Panneaux, simule (10) | en cours ; `preuves-R85.md` |
| R89 | téléphone, tablette (8) | en cours ; `preuves-R89.md` |
| R86, R87, R88, R90 | Électrique, Résultats, Documents, fixation / pompage | PAS lancées |
| R78, R79, R80 | rapport d'étude, fixation / pompage, liste / vue client | PAS lancées |

Une trace « en cours » peut être incomplète si le quota s'est arrêté avant la fin : lire sa dernière section ; les
tâches sans verdict du relecteur sont à rejouer.

**La pile de revue ne vit QUE sur le portable** : `C:/dev/taqinor-pile-revue` (front `http://127.0.0.1:5251`,
API `http://127.0.0.1:8041`, comptes dans `comptes.txt`, compte `anon_admin`), copie anonymisée de la production,
code servi `c1ac88ed8`. Elle ne va jamais dans le cloud, et aucune donnée (montant, nom de client) ne sort.
- Sur l'autre poste : les rejeux ne sont possibles que s'il a SA propre pile (même dossier, `bash rebatir.sh origin/<ref>`).
  Sinon l'autre poste fait le lot 23 (corrections, § 5) et les rejeux attendent le portable.
- Règles de la pile : UN relecteur qui simule à la fois (enregistrer un calepinage lance une simulation) ; UN qui
  écrit le catalogue ; UN qui écrit les réglages société (lire avant, remettre à l'identique, relire) ; jamais
  envoyer un devis ; seulement ses propres objets (« Preuve-R<n> »). Brief : `lot11/brief-relecteur-v2.md`.
- Après chaque trace : un `verificateur-leger` **opus / effort high** avec `brief-verificateur.md` → `verdicts-R<n>.md`,
  dernière ligne `COCHABLES: ACALnnn=preuves-R<n>.md …`. On ne coche QUE « sans réserve » ou « avec test nommé ».
- Cocher (aucun `git merge` pendant que l'outil tourne) :
  `PYTHONIOENCODING=utf-8 python docs/audits/l5-calepinage/lot22/outils/cocher22.py c1ac88ed8 "<étiquette>" "<phrase>" ACALnnn=preuves-R91.md …`
  puis `python scripts/check_acceptation.py`, `git add -A docs/plans docs/audits/acceptation/ACAL docs/audits/l5-calepinage/lot22/verdicts-R*.md`,
  commit. L'outil réécrit EN ENTIER l'enregistrement du code servi : lui repasser TOUS les identifiants déjà cochés
  sur `c1ac88ed8` (aucun encore au moment de cette note ; l'enregistrement `2026-12-06-702c2e3f5` porte les 70 de la nuit,
  ne pas y toucher).
- Si la fusion du lot 22 est déjà faite : cocher sur une branche neuve depuis `main` (PR docs seule, 2 min de contrôles).

## 4. Agents : règles du fondateur (inchangées)

Orchestrateur seulement. `lane-legere` (build, worktree, UN agent à worktree par message, 5 tâches au plus),
`relecteur-leger` (pile), `verificateur-leger` (lecture seule) ; modèle ET effort explicites ; jamais `general-purpose` ;
bloc d'ancrage mot pour mot dans chaque prompt ; environ 8 agents en permanence ; la CI est la première barrière,
pas de Docker local en barrière ; questions au fondateur par l'outil de question, recommandation d'abord ; un refus
à l'écran dit en clair ce qui ne va pas et dans quel champ (D-ACAL-228) ; aucune taille n'est un critère (D-ACAL-244) ;
fichiers de référence : texte seul, chiffres vérifiés (D-ACAL-242).

## 5. Lot 23 (rien n'est commencé)

- **Branche prête mais NON pliée** : `lot22/garde-novalidate` (durcit deux tests du formulaire public : `novalidate`
  lu sur la balise `<form>`, aucune sortie anticipée liée à la surface). Le produit est juste ; seul le test est
  trop faible (`critique-reprise-finale.md`). À plier au lot 23 si elle n'est pas dans `dev-lot22`.
- 10 défauts réels à corriger avant rejeu : section « Défauts réels non corrigés » de `missions-R84-suite.md`.
- 31 tâches qui attendent une réponse ou une réécriture de texte : section « Attend une réponse du fondateur » du
  même fichier + `questions-ouvertes-lot22.md`.
- 125 tâches rejouées cette nuit sans coche, sort non établi : case F de `inventaire-restes.md` — à TRIER d'abord
  (lire le verdict de chacune : défaut, réserve, preuve incomplète).
- 86 « sans écran » (classement large) : test nommé à lancer.
- 106 à construire (14 attendent une décision).
- Renvoyés par la critique finale (`critique-finale.md`) : code de tâche resté dans un motif
  (`calepinage/services/coffrets.py:396`) ; la garde « résultat à relancer » (`services/electrique.py:1621-1626`)
  déplace l'empreinte des livrables figés sur un ancien résultat (voulu, à dire à la mise en service) ; `5b0b705c4`
  change la borne basse de `verdict_panneau_onduleur` sans rejeu sur le catalogue réel.
- Restes plus anciens : recharge complète du constructeur de toit (`useAtelierBoot.js:211`), production de la carte
  de liste lue sans la garde de fraîcheur (`lecture_liste.production_annuelle`, `views/calepinages.py:1906`),
  `core/pompage/champ.py:839`, titre du schéma sans taille minimale, `FicheCalepinage.jsx:857`, fil d'Ariane de
  `DemarrageRapidePage.jsx` à 375 px, refus serveur au-delà de 10 ha, erreurs `tsc` de `shadingUi.ts` et
  `mapDraw.ts:598`, ACAL447, ACAL866 (a) (« Voir le devis » ouvre la fiche : D-ACAL-247, à construire).
- À blanc sur la pile seulement, jamais d'écriture en production : coupure n° 11 (ACAL2061), marque du lot 10
  (ACAL2059), montée au niveau 15 (ACAL2065) : appliquer seulement si la liste sort VIDE, sinon la montrer.
- Critique du pli `ci-shard0` : lancée, sortie attendue `critique-ci-shard0.md`. Si elle manque, la relancer
  (opus, lecture seule, cinq commits `c1ac3c7df e388eec29 6bc06522c 5b7cbe63f 48f62539a`). Un « à reprendre » = lot 23.

## 6. Ce que le lot 22 change à l'écran et dans les documents (pour le message d'après déploiement)

Refus qui nomment le champ en clair ; textes et titres du schéma électrique jamais coupés ; période météo partielle
dite ; perte par chaleur d'un champ au sol et d'une ombrière, avec recalcul et comparatif « périmé » ; mention de
chaleur en clair sur les anciens résultats ; poteaux d'ombrière ; messages de la page publique du toit (pose libre,
puissance, 10 hectares : message sous le champ, la demande part toujours — D-ACAL-245) ; « Effacer les ombres »
remet les chiffres à jour ; phrases des factures cibles ; textes du rapport d'étude et du PDF de pompage (la réserve
sur le variateur n'est PAS dans le PDF client — D-ACAL-246 ; libellé anglais « Insufficient drive ») ; motif de la
batterie ; rail guidé ; deux messages hors connexion du relevé au téléphone ; un seul avertissement par cause sur
le rapport panneaux / onduleur ; « Teinter par MPPT ».

## 7. Divers

- Réponses du fondateur du 06/12 : `reponses-fondateur-0612*.md` (cinq séances), décisions D-ACAL-236 à 248.
- Questions encore à lui poser (outil de question, 4 à la fois, recommandation d'abord) : celles de
  `questions-ouvertes-lot22.md` non répondues + la liste « Attend une réponse du fondateur ».
- Claims du plan : tenus par `Reda_Laptop/dev-lot22` (`app:calepinage`, `file:docs/plans/PLAN_AUDIT_CALEPINAGE.md`),
  renouvelés vers 09 h 50 UTC, durée 6 h : ils tombent seuls vers 15 h 50 UTC. L'autre poste prend les siens ensuite
  (`python scripts/plan_claims.py claim --owner <hôte>/<branche> app:calepinage file:docs/plans/PLAN_AUDIT_CALEPINAGE.md`).
- Organisation décidée : à la fusion du lot 22, une session « Preuves » (là où vit la pile) et une session
  « Corrections » (lot 23). L'essai de dix minutes du cloud n'a pas été fait.
- Ne jamais nettoyer le disque du portable (une autre session s'en charge) ; Docker n'est redémarré que sur ordre.

## 8. Ajouts après la poussée de la PR (commits sur la branche `lot22/suite-preuves`, PAS dans la PR)

Pour ne pas relancer les contrôles de la PR, tout ce qui est écrit après `87f1ef3d2` (traces finies, verdicts, coches,
cette section) est poussé sur **`origin/lot22/suite-preuves`** (= `dev-lot22` + commits de documents). Après la fusion
du lot 22 : ouvrir une PR de documents depuis cette branche (fusionner `origin/main` dedans d'abord).

- R89 (téléphone, tablette) : JOUÉE, 6 prouvées et 2 défauts selon le relecteur ; vérificateur lancé → `verdicts-R89.md`.
- `lot22/garde-novalidate` (`6930ee449`) : prête, NON pliée dans le lot gelé (tests seulement, vitest lancé avec une
  configuration temporaire : à voir verte en CI). À plier au lot 23.
- Défauts vus par R89, pour le lot 23 : ACAL1836 (la Largeur lue est celle du pan, cotes du toit entier vides, aussi au
  relevé téléphone) ; ACAL1801 (tablette : pastille sous le zoom, Soleil sous le panneau, avis d'imagerie sur la barre
  Électrique ; téléphone : Annuler / Rétablir hors de la barre) ; **visible du client** : sur un même calepinage, l'étape
  Résultats affiche la production simulée « Simulation à jour » alors que le grand écran et le téléphone client
  affichent une autre valeur « Estimation » (à instruire en premier : règle « un seul chiffre par valeur ») ; graphe de
  Résultats coupé en bas à 1440 × 900 ; arbre en cylindre avec deux poignées d'édition sur la vue client ; la spec de
  contrôle des 13 maquettes sort 4 réussis / 11 échoués (libellés manquants).
- Critique du pli `ci-shard0` : FAITE, `critique-ci-shard0.md`, « A REPRENDRE: AUCUN ». Pour le lot 23 : le PDF client
  du pompage imprime encore une ligne « Variateur insuffisant : non » (toujours « non », écrit en dur dans
  `views/pompage.py:474`) : à retirer du document client (esprit de D-ACAL-246) ; PDF pompage du devis côté ventes
  (`ventes/domain/pompage.py:1706`) non relu.
- R84 (Toit) : JOUÉE ; 4 défauts (ACAL1422 cadrage du toit, ACAL1904 clic de tracé perdu après une position posée,
  ACAL1407 trois lectures d'ombre qui ne concordent pas, ACAL551 cause écrite hors de l'écran pendant le glisser),
  ACAL1445 éloignée de la maquette ; nouveau défaut : « Proposer ce contour » sans calque ne fait rien et ne dit rien
  (`PlanImporteCalage.jsx` l.400) ; vérificateur lancé → `verdicts-R84.md`.
- R91 : 3 cochées (ACAL1662, ACAL1985, ACAL719) sur l'enregistrement `2026-12-06-c1ac88ed8` ; défaut ACAL1504 : la carte
  « Le plus de panneaux » dit « Aucun panneau ne tient… » sans la cause (retrait de rive) quand le lead n'a pas de
  facture (`EtapePanneaux.jsx::CombienDePanneaux`, `motifMaxSansChiffre`) ; ACAL962, ACAL1509 : geste à rejouer écrit
  dans `verdicts-R91.md` ; ACAL1540 : texte de la tâche à amender.

## 9. État à 14 h 40 UTC — coches, tri des 125, lot 23 ouvert

- **869 tâches cochées** sur `lot22/suite-preuves` (864 dans la PR + ACAL1662, ACAL1985, ACAL719, ACAL1812, ACAL500,
  toutes sur l'enregistrement `2026-12-06-c1ac88ed8` : repasser ces 5 identifiants à `cocher22.py` à chaque nouvelle coche).
- Verdicts rendus : `verdicts-R84.md` (1 cochable sur 10), `verdicts-R89.md` (1 sur 8), `verdicts-R91.md` (3 sur 7) ;
  chaque fichier donne le geste exact à rejouer ou le défaut. R85 (Panneaux) : encore en cours.
- **Tri des 125 « sort non établi »** : `tri-F-a.md` et `tri-F-b.md`. Résultat : **100 n'ont AUCUN verdict** (citées
  dans `missions-R40-suite.md`, jamais jugées : à rejouer ou à juger sur leur trace si elle existe), 13 défauts du
  produit, 4 gestes à rejouer, 7 textes à amender ou décisions, 1 jugée cochable non cochée (ACAL1549 : retenue
  exprès, sa preuve s'appuie sur une trace plus ancienne — à trancher par un vérificateur sur `c1ac88ed8`).
  Donc à rejouer en tout : les 81 de la case A + environ 100.
- **Lot 23 ouvert** : branche d'intégration `origin/dev-lot23` (= tête de la PR du lot 22). Lanes lancées, chacune
  pousse après chaque commit :
  - `lot23/vue-client-chiffres` (opus) : la vue client affiche une autre production que l'atelier et un pourcentage de
    consommation forfaitaire (`client/vueClient.helpers.js::tuilesClient`) — PRIORITÉ, chiffre vu par un client ;
  - `lot23/atelier-react` (sonnet) : ACAL1504, ACAL1705, ACAL866 (a), ACAL1443, « Proposer ce contour » muet.
  À plier sur `dev-lot23` après critique (opus, lecture seule), puis PR du lot 23 quand le lot 22 est fusionné
  (fusionner `origin/main` dans `dev-lot23` d'abord).

## 10. 15 h UTC — dernier rouge de la PR et sa suite

- Le passage sur `87f1ef3d2` : tout vert SAUF `backend-tests-shard (7)`, un seul test,
  `test_acal_verdict_unique.ChiffrageEgalDevis.test_chiffrage_egal_devis` : sur son jeu d'essai,
  `production_imprimee_du_devis` rend `None` alors que le chiffrage du calepinage donne une production, et l'économie
  imprimée est arrondie à l'unité (chiffrage au centime). Ce test est NEUF dans le lot ; `12e5b7ae7` l'avait renforcé
  (vrais sélecteurs du document au lieu d'un lecteur recopié).
- Décision de l'orchestrateur (lot gelé) : `9f19b3dad` annule `12e5b7ae7` → test et sélecteur reviennent à l'état de
  `ce51d7ed6`, VERT au passage précédent. ACAL1010 (la tâche que ce test garde) n'est PAS cochée : rien n'est caché.
- **Lot 23, à instruire en priorité** : le renforcement `12e5b7ae7` est encore sur `origin/dev-lot23` (et le rouge avec).
  Question à trancher par lecture puis en CI : le devis du jeu d'essai n'imprime-t-il vraiment aucune production
  (vrai écart « le calepinage chiffre, le devis n'imprime pas »), ou le jeu d'essai est-il incomplet ? Comparer
  l'économie à la précision imprimée. Tant que ce n'est pas tranché, `dev-lot23` a ce test rouge.
- La PR 1635 est repoussée avec cette annulation + les commits de documents de `lot22/suite-preuves` (869 coches).
  `lot22/suite-preuves` et `dev-lot22` sont de nouveau la même branche à ce moment-là ; les commits de documents
  suivants repartent sur `lot22/suite-preuves` seule.

## 11. 15 h 20 UTC — R85 jugé, lot 23 en marche

- **874 tâches cochées** (10 sur l'enregistrement `2026-12-06-c1ac88ed8` : ACAL1662, 1985, 719, 1812, 500, 1448, 1728,
  925, 1526, 552 — les repasser TOUTES à `cocher22.py` à chaque nouvelle coche).
- `verdicts-R85.md` : 5 cochables sur 10. Défauts : ACAL1330 (un calepinage rangé avec 0 panneau se rouvre avec 5 panneaux
  dessinés et « Enregistré » : `apps/web/src/scripts/roofPro11/layoutEditor.ts::hydrateLayout` vers l.1688, cause
  probable) ; ACAL1501 (après l'enregistrement, faux « Simulation à refaire » pendant ≈ 2 min : le serveur sert
  `simulation_perimee` vrai avec `en_cours` faux tant que la simulation est en file ; phrase dans
  `BandeauProvenanceProduction.helpers.js::phraseSimulationARefaire`) ; ACAL1552 (« Remplir » pose 42 au lieu de 60) ;
  ACAL1515 (teintes identiques) ; ACAL1523 (texte à amender : « multiple de 20 ») ; un défaut à rattacher à ACAL1331
  (cochée) : pendant « Calcul de la conception en cours », le geste pose le maximum.
- R86 (Électrique, simule) : EN COURS, trace `preuves-R86.md`. Restent à lancer, une à la fois : R87, R88, R90, R78, R79, R80.
- Lanes du lot 23 (toutes poussent après chaque commit ; base `origin/dev-lot23`) :
  - `lot23/atelier-react` FINIE (ACAL1504, ACAL1705, ACAL1443, « Proposer ce contour ») — critique lancée →
    `critique-lot23-atelier-react.md` ; ACAL866 (a) non faite : il n'existe AUCUNE route de fiche de devis
    (`/ventes/devis/:id`) ; il faut créer l'écran et la route (`features/ventes/module.config.jsx`) — décision D-ACAL-247 ;
  - `lot23/serveur` FINIE (ligne « Variateur insuffisant » retirée du PDF client, code « CALX210 » sorti d'un motif ;
    ACAL1625 et ACAL2018 DÉJÀ corrigées avant : à rejuger) — critique à lancer ;
  - `lot23/vue-client-chiffres`, `lot23/outil-toit`, `lot23/chiffrage-devis`, `lot23/etats-simulation`,
    `lot23/defauts-tri-1` : en cours.
  Aucune n'est pliée sur `dev-lot23`. Ordre : critique (opus, lecture seule) → pli → PR du lot 23 après la fusion du lot 22.

## 12. État au 06/12, après-midi (suite du §11)

- **PR 1635 (lot 22)** : tête `356b15909`, 32 contrôles verts, 2 en cours (`e2e-shard (2)`, `backend-tests-shard (7)`), 0 rouge,
  fusion automatique demandée. Rien à pousser dessus.
- **Lot 23, branche d'intégration `origin/dev-lot23`** (tête `1d6df664a4`) : pliées = `lot23/serveur`, `lot23/atelier-react`.
  Pli SANS worktree : `git fetch -q origin dev-lot23 lot23/<lane> && T=$(git merge-tree --write-tree origin/dev-lot23 origin/lot23/<lane>)
  && C=$(git commit-tree $T -p origin/dev-lot23 -p origin/lot23/<lane> -m "Fold lot23/<lane>") && git push -q origin $C:refs/heads/dev-lot23`.
- **Lanes rendues, critique opus en cours (ne pas plier avant la ligne `A REPRENDRE`)** :
  - `lot23/outil-toit` (`73a8e2306` ACAL1422, `231cbbd3d` ACAL2030, `c389ddd1d` ACAL551 ; ACAL1828 et ACAL1407 contestées) →
    `lot22/critique-lot23-outil-toit.md`.
  - `lot23/vue-client-chiffres` (`5ab82c39e`, `317b8d5a7`, `5b4b334e6`, `ba9b9ae70`) : la vue client du calepinage montre le chiffre de
    l'atelier (simulation à jour) et tait la part de consommation que la simulation ne sert pas. CHANGEMENT VISIBLE PAR LE CLIENT :
    à dire à Reda à la fusion du lot 23. Jumeaux listés à faire (page publique de proposition, PDF, « Envoyer le lien ») →
    `lot22/critique-lot23-vue-client-chiffres.md`.
  - `lot23/chiffrage-devis` (`68bf0dd35`, `69886181a`, `a66dbaf50`) : ACAL1010, verdict de la lane « le produit est juste, le test lisait
    mal » (devis automatique à deux options de tailles différentes = une production par option). Aucun test Django joué sur l'hôte :
    la CI du lot 23 tranchera → `lot22/critique-lot23-chiffrage-devis.md`.
- **Lanes en cours** : `lot23/etats-simulation` (ACAL1501, « kWh · simulation » sous une pose jamais simulée),
  `lot23/outil-toit-2` (ACAL1330, cause écrite quand 0 module tient, ACAL1552, ACAL1515/1408, ACAL1904).
- **`lot23/defauts-tri-1`** (`f56b197af`, note seule) : ACAL710, 554, 574, 584 DÉJÀ corrigées par des commits postérieurs au rejeu →
  à REJOUER (missions `lot22/missions-R92-suite.md`, en écriture) ; ACAL515 = question au fondateur (pivot du site).
- **Rejeux** : R86 (Électrique, simule) en cours ; ensuite, un seul à la fois pour ceux qui simulent : R87, R88, R90, R78, R79, R80.
  R92 (sans simulation) peut tourner en parallèle d'un rejeu qui simule.
- **`lot22/garde-novalidate`** (`6930ee449`) : à plier sur `dev-lot23` (pas encore fait).

## 13. Lot 22 FUSIONNÉ et DÉPLOYÉ (06/12, 14:21 puis 14:30 UTC) — état d'après

- **Lot 22** : PR 1635 fusionnée (`5fd1d2c6e`), déployée par `scripts/deploy-prod.ps1` (14:24 → 14:30 UTC, « OK », aucune migration).
  Tour en lecture seule : racine 200, API 401, 12 conteneurs, Django recréé, serveur sur `5fd1d2c6ed`, minuterie toujours désactivée.
  Le même déploiement a mis en ligne les lots « visites » t12 et t13 (PR 1633, 1634) fusionnés par l'autre session.
  Coût de la session à la fusion (`cout_session.py`) : 792 $ au tarif API (orchestrateur 129 $, 250 agents 664 $ ; 0 % au-dessus de 200k).
- **PR 1636** (documents seuls, branche `lot22/suite-preuves`) : les 874 coches, traces R84/R85/R89/R91, critiques du lot 23, missions R92/R93,
  cette note. Fusion automatique demandée, Auto-fix allumé. NE PLUS POUSSER sur `lot22/suite-preuves` : la suite des documents va sur
  **`lot23/suite-preuves`** (même principe : `git push origin HEAD:refs/heads/lot23/suite-preuves`), à ouvrir en PR de documents avec les prochaines coches.
- **PR 1637 = lot 23** (branche `dev-lot23`, tête `a799005bb`, `main` déjà ramené dedans) : pliées et critiquées = `serveur`, `atelier-react`,
  `garde-novalidate`, `chiffrage-devis`, `vue-client-chiffres` (reprise `fa9ceb002` : « Estimation de la pose », D-ACAL-88). Fusion automatique
  demandée, Auto-fix allumé. LOT GELÉ : rien n'y entre sauf la correction d'un contrôle rouge. À sa fusion : coût, déploiement, tour en lecture
  seule, et dire à Reda le changement visible par le client (la vue client du calepinage montre la production de l'atelier ; plus de part
  de consommation fixe). La CI de cette PR tranche ACAL1010 (`test_chiffrage_egal_devis`, jamais joué sur l'hôte).
- **Lot 24 (à ouvrir sur `dev-lot24`, parti de `origin/dev-lot23`)** : lanes rendues ou en cours, PAS dans la PR 1637 :
  - `lot23/etats-simulation` (`736f7c407`, `008abf4ae`, `2ea160838`, `b5787f2c7`) : critique en cours → `critique-lot23-etats-simulation.md`.
  - `lot23/fiche-devis` (`7df26cced` route `/ventes/devis/:id` = D-ACAL-247 ; `ebb808bc1` ACAL1836 cotes de tous les pans) : critique en cours.
  - `lot23/outil-toit` + `lot23/outil-toit-reprise` (3 reprises : ACAL1422, ACAL1407, ACAL551) : lane en cours.
  - `lot23/outil-toit-2` (ACAL1330, cause écrite quand 0 module tient, ACAL1552, ACAL1515/1408, ACAL1904) : lane en cours.
  - `lot23/economie-arrondi` (économie TRONQUÉE à la synchronisation du devis, `etude_schema.py:546` : 1 MAD de moins au PDF qu'à l'écran) : en cours.
  - `lot23/simulation-en-cours` (le serveur ne sert pas `en_cours` sur le chemin du moteur, `simulation_auto.py:199-206`) : en cours.
  - À ouvrir : `apps/web/.../tailleAuto.ts:23-36` (un document enregistré sans panneau est pris pour « jamais conçu » et re-pavé au chargement :
    cause de fond d'ACAL1330, à croiser avec le rendu d'`outil-toit-2`).
- **Rejeux en cours sur la pile** : R86 (simule), R92a (ACAL554, 1527, 574, 710, 1829) et R92b (ACAL1625, 404, 701, 1280, 1425, 1549), sans
  enregistrement. Ensuite : vérificateur opus par trace, puis coche. R93 (4 tâches, simule) après R86.
- **Baux du plan** : `app:calepinage` et `file:docs/plans/PLAN_AUDIT_CALEPINAGE.md`, propriétaire `Reda_Laptop/dev-lot22`, renouvelés à 14:08 UTC
  (valables 6 h). Ils se renouvellent UNIQUEMENT depuis `C:/dev/taqinor-os/.claude/worktrees/lot20-integration` (le bail porte ce chemin) :
  `python scripts/plan_claims.py renew app:calepinage file:docs/plans/PLAN_AUDIT_CALEPINAGE.md --owner Reda_Laptop/dev-lot22`.
  L'autre poste prend ses propres baux une fois ceux-ci relâchés ou périmés.

## 14. ARRÊT SUR QUOTA (06/12, vers 15 h UTC) — reprendre ICI, sur l'autre poste ou l'autre compte

**Où lire cette note** : branche `lot23/suite-preuves` (`git fetch origin lot23/suite-preuves && git show origin/lot23/suite-preuves:docs/audits/l5-calepinage/lot22/REPRENDRE-ICI.md`).
Les sections 1 à 12 seront aussi sur `main` dès la fusion de la PR 1636. Lire dans l'ordre : §14, §13, puis §1 à §7 pour les règles.

### État exact
1. **Lot 22** : fusionné (PR 1635) et DÉPLOYÉ en production (14:30 UTC, sain). Rien à refaire.
2. **PR 1636** (documents, `lot22/suite-preuves`) : verte au dernier relevé (9 verts, 17 sautés), fusion automatique demandée. Si elle n'est pas
   fusionnée : `gh pr view 1636 --repo Taqinor/taqinor-os` ; ne rien pousser dessus.
3. **PR 1637 = lot 23** (`dev-lot23`, tête `a799005bb`) : CI en cours au dernier relevé (13 verts, 21 en cours), fusion automatique demandée.
   - Rouge → une lane courte par rouge, un seul push sur `dev-lot23`. Le test à surveiller : `test_chiffrage_egal_devis` (ACAL1010).
   - Fusionnée → `cout_session.py`, puis `powershell -File scripts/deploy-prod.ps1` (vérifier AVANT par ssh en lecture seule qu'aucun déploiement
     ne tourne), tour en lecture seule (racine 200, API 401, 12 conteneurs, `git log -1` dans `/opt/taqinor-os`), et dire à Reda le changement
     visible par le client (vue client du calepinage = production de l'atelier ; « Estimation de la pose » avant un résultat complet).
4. **Lot 24** (pas encore ouvert) : créer `dev-lot24` depuis `origin/dev-lot23`, y plier, APRÈS critique sans reprise, les branches ci-dessous.

| Branche | Contenu | État au moment de l'arrêt |
|---|---|---|
| `lot23/etats-simulation` | O-2 `736f7c407`, O-1 `008abf4ae`, O-7 `2ea160838`, note `b5787f2c7` | critique rendue (`critique-lot23-etats-simulation.md`) : REPRENDRE `2ea160838` — hook `cal-puce-simulation-en-cours` non déclaré (`e2eHooks.test.mjs` rouge) ; relecture plafonnée à 60 s et arrêtée au premier échec réseau. Reprise ENVOYÉE à la lane, résultat non reçu : regarder les commits après `b5787f2c7`. |
| `lot23/fiche-devis` | `7df26cced` route `/ventes/devis/:id` (D-ACAL-247), `ebb808bc1` ACAL1836 | critique LANCÉE, non rendue : `critique-lot23-fiche-devis.md` absent = à relancer (mission : la liste lit-elle `?devis=<id>&apercu=1` ; conflit avec `/ventes/devis/nouveau` ; cotes d'un pan tourné). |
| `lot23/economie-arrondi` | `41a2256b0`, `c8a4c4426` (`entier_annuel` dans `quote_engine/montants.py`, touche `pricing.py:1323-1325`), `07eae6af0` | critique LANCÉE, non rendue : `critique-lot23-economie-arrondi.md` absent = à relancer. MOTEUR DE DEVIS : ne pas plier sans critique. Trouvaille à ouvrir en tâche : `savings` du layout imposé aux deux options du PDF (`pricing.py:1803`), chemin dormant. |
| `lot23/outil-toit` + `lot23/outil-toit-reprise` | reprises ACAL1422 (appelant sans `margesPx`), ACAL1407 (deux pertes d'ombre), ACAL551 (bulle sous le panneau) | lane de reprise EN COURS à l'arrêt : lire `git log origin/lot23/outil-toit-reprise` ; critique à faire. |
| `lot23/outil-toit-2` | ACAL1330, cause écrite quand 0 module tient, ACAL1552, ACAL1515/1408, ACAL1904 | lane EN COURS à l'arrêt ; critique à faire. |
| `lot23/simulation-en-cours` | serveur : servir `en_cours` sur le chemin du moteur (`simulation_auto.py:199-206`) | lane EN COURS à l'arrêt ; critique à faire. |

À ouvrir ensuite (jamais lancé) : `apps/web/src/scripts/roofPro11/tailleAuto.ts:23-36` (document enregistré sans panneau re-pavé au chargement) ;
carte « Le plus de panneaux » qui garde l'ancienne taille après un changement de module (`constructeur.js:199`, `EtapePanneaux.jsx:365`) ;
ACAL1801, ACAL1445, ACAL1828/2042 (gris du thème sombre, pistes `scene3d.ts:1819`, `:2216`) ; ACAL942 (`inventaire_des_documents`).

### Rejeux (les 81 d'abord — ordre de Reda)
- Traces EN COURS à l'arrêt, peut-être incomplètes (commitées telles quelles dans ce commit) : `preuves-R86.md` (Électrique, simule),
  `preuves-R92a.md` (ACAL554, 1527, 574, 710, 1829), `preuves-R92b.md` (ACAL1625, 404, 701, 1280, 1425, 1549), sous
  `docs/audits/acceptation/ACAL/traces/2026-12-06/`. Une trace sans verdict final par tâche = mission à REJOUER en entier.
- Ensuite, un seul rejeu qui simule à la fois : R93, R87, R88, R90, R78, R79, R80 (missions : `lot22/missions-R92-suite.md`,
  `missions-R84-suite.md`, `missions-R72-suite.md`). Puis un vérificateur opus par trace (brief `lot22/brief-verificateur.md`), puis la coche
  (commande au §4 ; l'enregistrement `2026-12-06-c1ac88ed8` se réécrit en entier : repasser les 10 identifiants déjà dedans).
- **La pile de revue ne vit que sur le portable** (`C:/dev/taqinor-pile-revue`, code `c1ac88ed8`). Un autre poste ne peut PAS rejouer : il peut
  critiquer les lanes, plier, suivre les PR, déployer, écrire des missions. Pour rejouer ailleurs il faut y rebâtir une pile (§3).

### Baux du plan
Valables jusqu'à environ 20:08 UTC le 06/12 (propriétaire `Reda_Laptop/dev-lot22`). Passé ce délai ils sont périmés et l'autre poste prend
les siens : `python scripts/plan_claims.py claim app:calepinage file:docs/plans/PLAN_AUDIT_CALEPINAGE.md --owner <poste>/dev-lot23`.

### Questions à poser à Reda (outil de question, 4 à la fois, recommandation d'abord)
ACAL515 (pivot du site : seule une pose faite à la main bloque le pivot — recommandé), ACAL1523 (« multiple de 20 »), ACAL1540 (formulation),
ACAL579 (portée 2,4 ou 2,7 m), ACAL1410 (clé de géocodage absente de la pile), et la liste « Attend une réponse du fondateur » de
`lot22/missions-R84-suite.md` + `lot22/questions-ouvertes-lot22.md`.

### Ajout après l'arrêt (06/12) — critique de `lot23/fiche-devis` RENDUE
`critique-lot23-fiche-devis.md` : `A REPRENDRE: AUCUN` → la branche `lot23/fiche-devis` (`7df26cced`, `ebb808bc1`) est PRÊTE À PLIER sur `dev-lot24`
(remplace la ligne « critique lancée, non rendue » du tableau ci-dessus). Non couvert par la critique : ni vitest ni navigateur relancés.
Question à ajouter pour Reda (D-ACAL-247) : la « fiche du devis » ouverte par « Voir le devis » est la liste des devis avec l'aperçu PDF de ce
devis par-dessus (il n'existe aucun écran de détail d'un devis) ; aperçu fermé, on est sur la liste. Recommandé : garder ainsi ; autre choix :
construire un vrai écran de détail. Points facultatifs notés dans la critique : jour de 5 à 10 cm entre deux pans compté dans la cote d'ensemble ;
cotes vues du dessus sans le dire ; toit sans aucun pan rectangulaire = rien d'affiché.

## 15. ARRÊT COMPLET demandé par Reda (06/12) — « arrête aussi tes lanes, mets tout sur GitHub, garde juste le lot 23 ici »

TOUS les agents sont arrêtés (3 rejeux, 3 lanes). Cette section REMPLACE le tableau de la section 14 pour l'état des branches.
**La session du portable ne garde que le lot 23 (PR 1637). Tout le reste est à reprendre par l'autre poste / l'autre compte.**

### Lot 23 = PR 1637 (reste sur le portable)
Branche `dev-lot23`, tête `f5d74f9b3`. Seul rouge de la première CI : `stage-names` (empreinte de structure de `docs/CODEMAP.md`), corrigé par
`f5d74f9b3` (`codemap_fingerprint.py --write`, `--check` vert sur l'hôte). CI relancée par ce push ; fusion automatique demandée, Auto-fix allumé.
Après fusion : coût, déploiement, tour en lecture seule, changement visible par le client à dire à Reda (§14, point 3).

### Lot 24 — branches sur GitHub, à reprendre par l'autre poste (base : `origin/dev-lot23`)
| Branche (tête) | État | À faire |
|---|---|---|
| `lot23/fiche-devis` (`ebb808bc1`) | critiquée, `A REPRENDRE: AUCUN` | PRÊTE À PLIER |
| `lot23/economie-arrondi` (`07eae6af0`) | critiquée (`critique-lot23-economie-arrondi.md`), `A REPRENDRE: AUCUN` ; aucun test Django joué | PRÊTE À PLIER ; la CI tranche. Tâche à ouvrir : `savings` d'un ancien layout imposé aux deux options du PDF (`pricing.py:1799-1805`) |
| `lot23/etats-simulation` (`c886da3a1`) | reprise 1 FAITE (hook déclaré, `c886da3a1`) ; reprise 2 NON FAITE | reprendre `EtapePanneaux.jsx:98-108` : la relecture ne doit pas s'arrêter à 60 s ni au premier échec réseau (détail : `critique-lot23-etats-simulation.md`), puis plier |
| `lot23/outil-toit-reprise` (`dedeaff95`) | `b9e3d5852` ACAL1422 et `dd32b73fe` ACAL1407 commités par la lane ; **`dedeaff95` = TRAVAIL EN COURS non terminé (ACAL551, 5 fichiers), sauvegardé à l'arrêt, jamais testé** | finir ACAL551 (bulle bornée à la zone libre, au-dessus de la carte), retester, puis critique opus des trois reprises |
| `lot23/outil-toit-2` (`4ac867b88`) | lane FINIE, non critiquée | critique opus, puis plier. ACAL1330 : `rejouerPoseEnregistree` existe mais N'EST PAS CÂBLÉE dans `roof-tool-pro11.ts` (rien ne change à l'écran) → à câbler + test `cablageLot2.test.ts`. ACAL1552 : 42 est le vrai maximum, texte de la tâche à amender (question à Reda). `tsc` signale `mapDraw.ts:598` (hors de la lane). |
| `lot23/simulation-en-cours` (`9b788f12c`) | `452eaa5f9` = constat confirmé ; **`9b788f12c` = TRAVAIL EN COURS non terminé (5 fichiers), sauvegardé à l'arrêt, jamais vérifié** | relire le diff, finir, vérifs hôte, critique opus |
| `lot23/outil-toit` (`5a91a949c`) | remplacée par `outil-toit-reprise` (qui la contient) | ne pas plier seule |

### Rejeux — traces INCOMPLÈTES (agents arrêtés en cours)
`preuves-R86.md`, `preuves-R92a.md`, `preuves-R92b.md` (sous `docs/audits/acceptation/ACAL/traces/2026-12-06/`) sont commitées telles quelles.
Aucune n'a de verdict final : **les trois missions sont à REJOUER en entier** (R86 : `missions-R84-suite.md` ; R92a / R92b : `missions-R92-suite.md`),
sur le portable seulement (la pile de revue n'existe que là). Aucune coche nouvelle : 874.
Objets laissés sur la pile par les rejeux arrêtés : copies nommées « Preuve-R86 », « Preuve-R92a » (sans effet, pile de revue seulement).

### Documents
Cette branche `lot23/suite-preuves` porte les sections 13 à 15, les critiques du lot 23 et les traces en cours : à ouvrir en PR de documents
(après la fusion de la PR 1636) avec les prochaines coches.
