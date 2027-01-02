# L5 CRM partie 1 — fiche du lead et liste des leads — ÉTAT

## REPRENDRE ICI (31/12/2026, 21:55 UTC — campagne relancée par Reda)

- Worktree des notes : `C:/dev/taqinor-os/.claude/worktrees/l5-crm-fiche-notes` (l'ancien `loving-mclaren-fe7288` n'existe plus).
- État vérifié à 21:30 UTC : `main` = `47fd109476` ; la PR 1813 n'est PAS déployée (le serveur sert `d95807cef1`) ; aucune
  PR de campagne ouverte ; les deux sessions cloud sont arrêtées proprement ; l'aiguilleur
  (`local_2dca6334-…`) dort depuis le 30/12 (quota) ; la règle « une seule PR en CI » n'est écrite que dans la mémoire de
  session (`sessions/2026-12-27-l5-acceleration-suivi.md`), pas dans le dépôt.
- Les cinq questions de `PASSATION.md` §3 ont leur réponse : voir `lots/LOT-LISTE-FIN.md` (thème sombre partout, donc le
  suivi doit suivre ; objection de prix gardée ; L5F-300 : garder les points, corriger le mot ; L5F-307 : liste au
  téléphone ; finir la liste d'abord).
- **Lot en cours : `lots/LOT-LISTE-FIN.md`** (branches `l5-crm-fiche/liste-fin-serveur` sans PR et
  `l5-crm-fiche/liste-fin`, la seule qui aura une PR). Les nocturnes `release-verify` des 29, 30 et 31/12 sur
  `47fd109476` sont rouges : lecture dans `C:/dev/taqinor-pile-revue/preuves-crm-fiche/nocturne-3112-leads.md`.
- À dire à la session suivi : rendre `/crm/relances` sombre en thème sombre (décision 1).
- Ensuite : la fiche du lead, maquette montrée à Reda avant tout code d'écran.

### PR 1817 FUSIONNÉE le 01/01/2027 à 08:12 UTC (commit de fusion `3586b18780`) — NON DÉPLOYÉE

- `main` = `3586b18780`. La production sert toujours `d95807cef1` : ni la PR 1813 ni la PR 1817 ne sont en ligne.
- Tâches : **124 cochées sur 312** (19 de plus : 151, 162, 173, 181, 274, 298, 300-312 sauf 299). Verdict du
  vérificateur final : `preuves-crm-fiche/taches-prouvees-pr1817-final.md` ; trois essais à l'écran :
  `essai-liste-fin.md`, `essai-liste-fin-rejeu.md`, `essai-liste-fin-rejeu2.md`.
- Restes de la liste (notés sur chaque tâche dans TACHES.md) : 299, 165, 256, 163, 164 partielles ; densité 167, 171,
  178, 179 ouvertes (amendement à faire accepter par Reda) ; bandeau « N mis à jour » 6 s après « Annuler » ; détail du
  score qui n'additionne pas au total (`scoring.py::score_reasons`, déjà sur main) ; quatre images de référence de la
  liste à refaire ; `release-verify` jamais vert sur la tête finale ; L5F-300 : « Dernière activité il y a N jours »
  jamais vue à l'écran.
- Coût de la session locale au tarif API : 40 $ (orchestrateur 22 $, 10 agents 18 $) ; sessions cloud non mesurées.
- Serveur d'essai : `livrer.sh` abandonne sous 1 500 Mo libres ; lancer d'abord `bash /opt/taqinor-essai/arreter.sh`.
- Demandes du suivi en attente : L5S-286 (rail « Contrôle », avec L5F-291), `DEMANDES-SERVEUR-3B.md` (branche
  `claude/l5-crm-suivi-notes`), libellés de `Lead.ParcRaison` relus dans l'historique.
- SUITE : lot 2 (restes de la liste + serveur hors liste, TRI-SERVEUR.md), une seule PR ; puis la FICHE, maquette
  montrée à Reda avant tout code d'écran.

### Relevé du 01/01/2027, 02:30 UTC environ (heure non relue : voir `git log`)

- Sessions cloud NEUVES (les deux anciennes sont arrêtées) : serveur `session_011QAenaScmyLzPMTjz4pysJ`, écran
  `session_011QAenaudyF9EZkT3JcHoHo` ; on leur écrit par leur titre (« CRM L5 liste-fin : serveur » / « : écran »),
  on les lit par `mcp__claude-code-remote__list_events`. Reda autorise jusqu'à quatre sessions : deux cartes proposées
  (« serveur, restes hors liste », « fiche, avant la maquette »), pas démarrées.
- **PR 1817** ouverte (`l5-crm-fiche/liste-fin`), CI verte à `ae736367fc`, fusion automatique NON demandée.
- Essai sur l'ERP d'essai (`preuves-crm-fiche/essai-liste-fin.md`) : 31 PASS, 7 ECHEC. Vérificateur
  (`preuves-crm-fiche/taches-prouvees-pr1817.md`) : 6 prouvées (274, 298, 300, 301, 306, 310 — la 310 est contredite par
  l'essai : tout se monte sans geste au téléphone), 18 partielles. Bloquants renvoyés aux sessions : nombre de fiches
  masquées absent, cartes montées sans geste au téléphone.
- Quatre tests d'écran hors lot, cassés par le passage à 2027, sont réparés dans la 1817 (horloge figée, tests seuls).
- Densité : la maquette n'a pas l'en-tête de l'ERP (53 px). « Fini quand » amendés proposés dans le verdict du
  vérificateur, à faire accepter par Reda au rapport de fusion ; question du bouton flottant au téléphone (5 leads
  contre 8 dans la maquette).
- Demandes de la session suivi (`local_99b4e8d6-…`) : deux clés dans `_FAMILLE_PAR_CLE` de `tests_scission_golden.py`
  (confiées à la session serveur, pour la 1817) ; L5S-286 : entrée de rail et route « Contrôle » dans
  `module.config.jsx`, à faire avec L5F-291 ; plus tard : relire le diff de ses huit fichiers de gel (D-SUIVI-18),
  six phrases « touche → étape » (L5S-273), `_lignes_deja_annulees`.
- Tris : `lots/TRI-SERVEUR.md` (44 tâches) et `lots/TRI-FICHE-ECRAN.md` (82 tâches), aucune question H.
- Docker a été démarré sur le poste pour `livrer.sh`.

## Section précédente (28/12/2026, 21:40 UTC — arrêt sur consigne de Reda, quota de la semaine à 99 %)

Consigne de Reda (28/12, 21:32 UTC) : plus aucune nouvelle tâche, tout sauvegarder, fusionner le plus possible, une seule et dernière PR par session.

**Mise à jour du 29/12, 00:20 UTC — campagne arrêtée ici sur consigne de Reda** : la PR **1813** est FUSIONNÉE dans `main` (00:10 UTC, commit 47fd109476 : nouvelle liste des leads, groupe serveur 04, correction du chargement), NON déployée ; aucune migration. Dix fusions au total ; les neuf premières sont en ligne depuis le déploiement du 29/12 à 00:00 UTC (d95807cef1). Deux essais sur l'ERP d'essai : `essai-liste.md` (sept parcours bons) et `essai-liste-b1.md` (chargement bon). Tâches prouvées par la 1813 : `C:/dev/taqinor-pile-revue/preuves-crm-fiche/taches-prouvees-pr1813.md`. Défauts restants de l'essai : L5F-305 à L5F-312. Questions à poser à Reda à la reprise (outil de question, recommandation d'abord) : 1) thème sombre, le suivi reste clair quand la liste est sombre ; 2) une mise au Froid à la main « Trop cher » ou « Budget » compte comme objection de prix dans l'analyse des pubs : garder ou exclure ; 3) raison de score « Lead récent » (L5F-300) ; 4) vue d'ouverture au téléphone (L5F-307). Branches sauvées sans PR : voir le tableau plus bas et `reprise/` sur `l5-crm-fiche/reprise-notes`. Reprise : une session neuve, par les tâches ouvertes de la fiche (la liste est livrée).

**Mise à jour de 22:40 UTC** : la dernière PR est la **1813** (`l5-crm-fiche/groupe-final-2`, tête 7fee6a6c41 ; la 1812 a été fermée, même contenu). L'essai sur l'ERP d'essai est FAIT : les sept parcours marchent, sombre lisible, mais un défaut bloquant (pendant le chargement, des colonnes pleines se disaient vides et aucun retard n'apparaissait) ; fusion automatique RETIRÉE. La correction est sur `l5-crm-fiche/liste-chargement` (5a376b4b96, sans PR) ; elle sera poussée sur la 1813 avec la tête de la PR 1811 du calepinage, puis ce seul point est à rejuger sur l'ERP d'essai avant de redemander la fusion automatique. Défauts non bloquants de l'essai : tâches L5F-305 à L5F-311.

**Fusionné dans `main`** : 9 PR (1771, 1772, 1773, 1777, 1789, 1803, 1805, 1806, 1809). Les 8 premières sont en ligne (déploiement du 28/12 à 17:51 UTC) ; la 1809 (rangement serveur, rien de visible) attend un déploiement.

**Compteur** : 100 tâches cochées sur 304 (`TACHES.md`).

**Dernière PR, en cours d'ouverture par la session cloud « file écran »** : branche `l5-crm-fiche/groupe-final` = la liste des leads + le groupe serveur 04 (`l5-crm-fiche/serveur-groupe-04`, 67459ec97b : L5F-296, correctif de L5F-292) + la PR 1810 du suivi. Fusion automatique demandée à l'ouverture.
- Relue par deux relecteurs neufs (liste : `verdict-pr-liste.md` ; mise au Froid : `verdict-serveur-s45.md`, dans `C:/dev/taqinor-pile-revue/preuves-crm-fiche/`), corrections faites.
- NON FAIT : l'essai de la liste sur l'ERP d'essai (1440 et 390 × 844, clair et sombre, à côté de la maquette). À faire AVANT de déployer la liste, ou tout de suite après : les parcours Playwright adaptés n'ont jamais tourné contre un vrai serveur.
- Après la fusion : vérifier chaque tâche annoncée contre son « fini quand » avant de cocher ; prévenir la session calepinage (elle seule déploie) et la session suivi (elle branche `leads_premier_contact.retirer_premier_contact_annule`, et lit `selectors.libelle_raison_froid`).

**Branches sauvées, sans PR** (toutes sous `l5-crm-fiche/`) :
- `s48-dernier-contact-et-409` (898a69164b) : L5F-298 côté serveur et L5F-302 ; fini, pas relu ; touche `apps/visites/selectors_delais.py`, accord de l'unité visites à obtenir.
- `s49-compteurs-et-libelles` (8d9d372fb8) : L5F-299 côté serveur et L5F-301 ; fini, pas relu ; trois gardes rouges (route sans écran, deux fichiers neufs sans ligne de plan).
- `e-291-menu` (3d9b3fec4c) : L5F-291, menu par équipe ; pas relu ; à refaire sur `main` après la PR 1810 (même fichier `module.config.jsx`).
- `s30b-nom-facture` (03adbbccfd), `s15b-extractions` (7beb9c9f51) : anciens, à reprendre sur `main` à jour.
- `reprise-notes` : note de la session serveur (`reprise/gel-a-blanc-suivi-3b.md`) : le gel à blanc sur le rameau du suivi `suivi/groupe3b-formes` (6394e25d0a) change six captures et 12 valeurs de `motif` (le suivi en annonçait 7 : à confronter). Le commit de régénération se pose sur la tête finale du suivi, rameau `golden-suivi-3b`, à la reprise.
- Pas commencés à l'écran : L5F-274 (« Annuler » après Froid), L5F-297 (note du report), L5F-294 (devis retenu), et TOUS les écrans de la fiche.

**Questions ouvertes pour Reda** (outil de question, recommandation en premier) :
1. Thème sombre : l'écran du suivi reste clair, la liste devient sombre ; deux écrans voisins. Montrer les deux captures.
2. Analyse des objections (publicité) : une mise au Froid à la main « Trop cher » ou « Budget » compte désormais comme objection de prix (comme celles du moteur). Accepté par l'orchestrateur ; l'exclure serait une ligne chez l'unité acquisition.
3. L5F-300 : la raison de score « Lead récent » (+7 sur une fiche de 9 jours), règle lue dans `apps/crm/scoring.py:227-256`.

**Restes écrits en tâches le 28/12** : L5F-303 (33 px de trop sur l'en-tête de la vue « Par étape ») et L5F-304 (test de densité au doigt, carte de 181 px) : rouges attendus en nocturne. L5F-292 reste ouverte tant que le suivi n'a pas branché la fonction ; L5F-277 manque la sortie des 20 passages ; L5F-050 partielle (`resume_associe`).

**Prochain pas** : l'essai de la liste, puis les écrans de la FICHE (captures côte à côte avec la maquette, accord de Reda avant le code).


## Mise à jour du 27/12, soir

**La maquette VERSION 5 est approuvée par le fondateur le 27/12/2026 (« Oui, passe aux tâches »).** Le cahier `TACHES.md` est remis à jour dessus : 86 lots, 270 tâches (avant : 74 et 247). Tâches neuves : L5F-248 à L5F-270.

### Ce qui a changé de la version 3 à la version 5
1. Un panneau bleu nuit porte la prochaine action ; « Appeler » est le seul bouton or.
2. Les trois chiffres du dossier (facture d'hiver, puissance, devis) sont sous les étapes, avec « Devis auto » et « Calepinage ».
3. La liste se range sous « En retard », « Aujourd'hui », « Rien de prévu », « Plus tard », avec cinq traits d'étape et des ronds à initiales ; la carte par étape tient en trois lignes.
4. Le fil a un rond par canal ; « Le reste de la fiche » devient une table des matières ; au téléphone, une seule carte par groupe.
5. Version 5, après le verdict : chaque geste déplacé a sa place écrite, les comptes sont justes entre eux, le retard se compte en jours ouvrés.

### Fichiers qui font foi
- `maquette/maquette.html` (source `maquette/maquette-source.html`), `maquette/CHOIX.md`, `maquette/VERDICT-V4.md` (verdict sur la version 4, d'où vient la 5).
- `recherche/beaute-2.md` (gestes), `docs/audits/l5-crm-commun/jetons-maquette.css` (couleurs, ombres, tailles, communes avec le suivi).

### Décisions prises par le fondateur, toutes le 27/12/2026
1. Tri par défaut de la liste : la plus urgente d'abord. « Le dernier lead en haut » reste à un clic ; cette réponse remplace sa demande du 01/09.
2. « Déplacer vers… » sur la carte par étape : gardé, avec « Annuler » après chaque déplacement et une confirmation pour reculer.
3. Ordre avec la PR 1752 : elle passe d'abord. **C'est fait** : fusionnée dans `main` le 27/12/2026 à 10:15 UTC. Les lots qui l'attendaient sont levés ; S11 et E35 refont d'abord les captures et le gel.
4. Touches 1 à 4 de la fiche : retirées, dans un lot DÉFAUT à part (E55). L5F-084, qui les fige, ne change pas : E55 changera cette seule attente.
5. `TerritoireCommercial` : à retirer si la table est vide en production. La session locale compte d'abord, en lecture seule ; si elle n'est pas vide, montrer le contenu au fondateur avant de toucher.
6. Accord sur les écrans : « tout d'un coup à la fin ». Une branche d'assemblage par écran, `l5-crm-fiche/ecran-liste` puis `l5-crm-fiche/ecran-fiche` ; deux accords seulement, puis une fusion vers `main` par écran.
7. Pas d'essai préalable de la maquette avec la commerciale.

### Encore ouvert pour le fondateur
- Le seuil de 5 jours ouvrés pour le retard fort, posé par la session « suivi ». Valeur 5 en attendant, rien n'est bloqué.
- Restes plus anciens, trouvés sans réponse écrite en relisant le cahier : L5F-076 (indicateur du premier contact : société ou portée de chacun), les textes des messages de L5F-235, et la question Q3 du suivi (une visite acceptée compte-t-elle comme « joint » ?).

### Sessions cloud
- Deux sessions demandées, une PR par lot : file serveur (S01, puis S02), branches `l5-crm-fiche/s01-…` ; file écran (E01 à E03), branches `l5-crm-fiche/e0N-…`.
- Relevé à l'écriture de cette section : E01 en PR 1771, ouverte, fusion automatique demandée ; branche `l5-crm-fiche/e02-gel-brouillon` poussée, sans PR ; aucune branche S01 ni E03 visible.

### Incident
Le worktree de cette session a été vidé vers 07:36, puis recréé par `git worktree add`. Rien de perdu : tout était commité.

### Accords avec la session « suivi »
- Jetons de style communs ; retard en jours ouvrés ; adresse `?lead=<id>&file=suivi&etape=<id>`, sans flèches tant qu'elle n'a pas nommé sa réponse d'ordre.
- Noms qu'elle nous doit, fichiers communs et lots en attente : `TACHES.md`, chapitre B3 (S26 à S29, E56, E57).
- À lui dire : son cahier ne cite pas encore le fichier de jetons ; notre champ `jours_ouvres_retard` (S25) doit rendre le même nombre que le sien, alors qu'un congé du responsable n'est retiré que dans sa règle par étape.

### Prochaines étapes
1. Juger chaque PR de gel (S01, S02, E01 à E03) à la CI, puis la laisser fusionner.
2. Lancer S03 à S10, S25 et E04 à E28 ; en parallèle S11 et E35, qui ouvrent la suite.
3. Assembler la liste (E29 à E34, E51, E52), la juger sur l'ERP d'essai, la montrer entière ; puis la fiche (E42 à E49, E53, E54).
4. Cette session ne déploie pas.

La suite de ce fichier est plus ancienne : en cas de désaccord, cette section l'emporte.

### Réponses de Reda, 27/12 (suite)
- Indicateur du premier contact : chacun voit sa portée (« vos leads ») ; Directeur et Administrateur voient toute l'équipe (L5F-076).
- « Message préparé » : les modèles déjà dans les Paramètres, tels quels ; aucun texte neuf (L5F-235).
- « Joint » : une visite acceptée compte (Q3 du suivi, L5F-267) ; transmis à la session suivi.
- Reste ouvert : le seuil de 5 jours ouvrés, posé par la session suivi.

## Reprendre ici (27/12/2026, session de lancement)

Branche de notes : `claude/loving-mclaren-fe7288`. Base : `origin/main@11dee73e6c`. Régime : EXISTANT.
Ordre imposé par Reda : comprendre → recherche (plusieurs rounds, trois points : fonctionnalités, facilité, beauté) →
standards de code retenus → maquette → tâches avec « fini quand » → lots de restructuration (comportement figé) → lots
d'écran → revues à l'écran → fusion. Ce L5 ne déploie pas (seule la session calepinage déploie).

### Fait
- Comprendre (5 lanes de lecture + production) : `comprendre/{modele,api,ecran-fiche,ecran-liste,deja-fait,prod-usage}.md`.
- Recherche round 1 : `recherche/{crm-generaux,crm-solaire,voix-utilisateurs,standards-code}.md`.
- Briefs : `comprendre/BRIEF.md`, `recherche/BRIEF.md` (règles, trois points, rounds, arrêt).

### En cours (agents du poste, 5 au plus)
- Écrans réels par rôle sur l'ERP d'essai → `comprendre/ecrans-reels.md`.
- Recherche round 1 : `etudes-standards` ; round 2 (zooms) : `voix-utilisateurs`, `crm-generaux`, `crm-solaire`.

### À faire ensuite, dans l'ordre
1. Rounds de zoom jusqu'à l'arrêt (deux rounds de suite ≤ 5 % de thèmes nouveaux sur les trois points).
2. Contre-lecture par un agent NEUF (opus) : toute affirmation qui change l'écran + 20 % des autres ; idem `standards-code`.
3. Synthèse `recherche/SYNTHESE.md` (tableau d'exigences) et `STANDARDS-CODE.md` (règles retenues).
4. Maquette (rangée dans `maquette/`, choix pris à la place de Reda listés), puis verdict par exigence par un autre agent.
5. Tâches avec « fini quand » : réutiliser CRXB2/6/7/8 de `docs/PLAN2.md` (étaient en attente du mot « lance CRXB ») ;
   propriétaires : `PLAN_AUDIT_LEAD.md` (models, serializers, écrans), `PLAN_AUDIT_CRM.md` (views, selectors, services).
6. Questions à Reda en UNE fois (outil de question).

### Sessions cloud — PAS ENCORE DÉMARRÉES
L'application refuse de démarrer une session pendant un tour déclenché par un agent : deux cartes attendent un clic de
Reda — « CRM L5 : figer le serveur » (branche prévue `claude/crm-l5-fige-serveur`) et « CRM L5 : figer l'écran »
(`claude/crm-l5-fige-ecran`). Chacune : liste 1 = tests qui figent (aucun fichier produit), liste 2 = deux premiers
rangements. Aucun agent du poste n'écrit ce code à leur place (règle de Reda).

### Faits à ne pas redécouvrir
- Une première scission du serveur a déjà eu lieu : famille SPL70-SPL95 (cochée), filets `apps/crm/tests_scission_golden.py`
  (`golden/scission_crm/`, `golden/scission_crm_http/` : 23 réponses, aucune écriture de lead).
- `Lead` : 209 champs directs ; déplacer des champs existants vers des mixins change l'ordre de `_meta` → interdit.
- Côté écran : 47 tests sur 75 de `pages/crm/leads` lisent le code source → à remplacer AVANT toute découpe.
- `/crm` = liste des clients ; la liste des leads = `/crm/leads`.
- PR brouillon #1752 (« Prise en main ») touche `models.py`, `views.py`, la fiche côté écran, migration crm 0167 :
  à ordonner avec nos lots ; prévenir cette session avant tout lot qui touche ces fichiers.
- Production : 228 champs, ≈ 30 remplis sur plus de 40 % des fiches ; la note libre = 45 % des gestes.

### Questions gardées pour Reda (à poser en une fois)
1. CRXB3 (étape, responsable, priorité… écrits par un service et liste de champs explicite) : rangement ou changement ?
2. Un lot qui change l'écran de Meryem fusionne-t-il sans qu'il ait vu la maquette (accord relayé par une autre session) ?
3. Défauts trouvés en lisant (création sans « ne plus contacter », liste réduite à la page 1 après un échec, touches 1-4
   qui changent l'étape, conversion comptant Froid comme Signé) : corrigés dans ce L5, en lots séparés du rangement ?
4. Champs jamais remplis : repliés selon le type d'installation (proposé) ; aucun supprimé sans son accord.
5. Territoires commerciaux (modèle sans lecteur ni route) : retirer ?

### Coût
Quota hebdomadaire à 24 % au lancement. Mesure par `cout_session.py` à la première fusion.

## Mise à jour (27/12/2026, après la phase « comprendre »)

- **Comprendre : terminé.** `comprendre/ecrans-reels.md` (3 rôles + téléphone, 15 irritants mesurés),
  `comprendre/recouvrement-pr1752.md`.
- **Standards de code retenus : écrits et contre-lus** → `STANDARDS-CODE.md` (S-01 à S-55), transmis à la session
  « Cockpit et relances CRM » (partie 2). Accord avec elle : partage des fichiers, S-30 (golden services : chacune ses
  lignes), tests à cheval répartis ; ses demandes D1 à D5 sont à mettre dans nos lots de rangement.
- **Recherche** : `crm-generaux` 4 rounds (nouveauté 30 % → ≈ 60 % → 11 %), `crm-solaire` 4 rounds (57 % → 57 % → 12 %),
  `voix-utilisateurs` 5 rounds (57 % → 24 % → 18 % → 23 %, arrêtée au plafond de rounds, règle des 5 % NON atteinte),
  `etudes-standards` round 3 en cours, `beaute` (round dédié, opus) en cours, `CONTRE-LECTURE.md` (opus) en cours.
- **Ordre avec la PR #1752 (« Prise en main », brouillon, CI rouge)** : elle ajoute le champ `exemple` sur Lead et Client
  (migration crm 0167) et change le gestionnaire par défaut (`Lead.objects` exclut les fiches d'exemple) ; collisions
  certaines : `models.py`, `views.py`, `IdentityRail.jsx`, `LeadWorkspace.jsx` ; aucune sur la liste des leads.
  Conséquence : nos tests figeants et le rangement de `serializers.py` et de la LISTE peuvent partir ; aucun déplacement
  dans `models.py`, `views.py` ni la fiche tant qu'elle n'est pas fusionnée ou fermée (S-08) ; nos captures HTTP seront
  refaites après elle ; notre prochaine migration serait 0168. Sa session n'est pas joignable d'ici : à dire à Reda.
- **Décision déjà prise retrouvée** : `decisions.yml::D-CRXB` = « lancer CRXB » (Reda, 07/11) pour CRXB1-6 et 8. La
  question 1 ci-dessus tombe. CRXB7 est couverte par la demande de ce L5.

### Questions pour Reda (remplace la liste plus haut ; à poser en UNE fois, avec la maquette)
1. Les deux sessions cloud attendent son clic (cartes « figer le serveur » et « figer l'écran »).
2. PR #1752 : elle change la base du CRM (champ, migration, gestionnaire par défaut) alors que ce L5 en est le seul
   propriétaire. Recommandé : elle fusionne d'abord, nous repartons de son `models.py` / `views.py`.
3. Lots qui changent l'écran de Meryem : fusion sans qu'il ait vu la maquette (accord relayé par une autre session) ?
4. Défauts trouvés (création sans « ne plus contacter », liste réduite à la page 1 après un échec, touches 1-4 qui
   changent l'étape, conversion comptant Froid comme Signé, un e-mail invalide qui bloque tout l'enregistrement, la note
   poussée hors écran) : corrigés dans ce L5, en lots séparés du rangement ? Recommandé : oui.
5. Champs jamais remplis : repliés selon le type d'installation, les dix champs d'énergie toujours visibles ; aucun
   supprimé. Territoires commerciaux (modèle sans lecteur ni route) : retirer ?
6. Ce que le web ne donne pas : 20 minutes avec Meryem sur ses irritants ; un compte d'essai chez un éditeur solaire
   pour voir une vraie fiche de bureau (son accord est nécessaire pour créer un compte).

## REPRENDRE ICI (27/12/2026, fin de la session de lancement — contexte de l'orchestrateur à 87 %)

Tout ce qui précède reste vrai. État exact au moment d'écrire :
- **Recherche terminée par lane** : `crm-generaux` (4 rounds), `crm-solaire` (4), `voix-utilisateurs` (5),
  `etudes-standards` (4 ; courbe 100 / 43 / 36 / 22 %). Aucune n'a atteint « 5 % deux rounds de suite » : toutes
  arrêtées à « moins de 3 constats neufs par point » ou au plafond de rounds — à dire tel quel dans la synthèse.
- **Encore en cours au moment d'écrire** (agents de la session de lancement) : `recherche/beaute.md` (opus, écrans
  réellement regardés) et `recherche/CONTRE-LECTURE.md` (opus, sources rouvertes). S'ils manquent ou sont incomplets à la
  reprise : les relancer avec les mêmes consignes (voir `recherche/BRIEF.md`).
- **Ce que le web ne donnera pas** : voix en arabe / darija, installateurs à la première personne, une fiche solaire de
  bureau réelle, l'écran pendant un appel sortant, le conflit d'édition. Suite utile : observer les deux commerciales,
  essayer à deux comptes sur l'ERP d'essai.

### Prochaines étapes, dans l'ordre (une session NEUVE, ouverte sur ce fichier)
1. Lire `CONTRE-LECTURE.md` et `beaute.md` ; retirer de la suite toute affirmation « sans fondement ».
2. Faire écrire par UN agent opus `recherche/SYNTHESE.md` : notre usage (prod + écrans réels) ; par point F / U / B : les
   meilleurs / nous / l'écart / la proposition ; tableau d'exigences (id, point, preuve, référence nommée, exigence
   observable, « fini quand », décision retenue / différenciateur / rejetée) ; courbe des rounds par lane.
3. Maquette de la fiche et de la liste (ordinateur 1440 × 900 et téléphone 390 × 844), rangée dans `maquette/`, avec la
   liste des choix pris à la place de Reda ; puis verdict par exigence par un AUTRE agent (tenue / en partie / non).
4. Tâches avec « fini quand » : réutiliser CRXB2/3/6/7/8 (`docs/PLAN2.md`, D-CRXB = lancer) ; nouvelles tâches dans
   `PLAN_AUDIT_LEAD.md` (models, serializers, écrans) et `PLAN_AUDIT_CRM.md` (views, selectors, services) ; demandes
   D1-D5 de la session « suivi » ; défauts mesurés (`comprendre/ecran-*.md`, `ecrans-reels.md`, `api.md`).
5. Questions à Reda en UNE fois (liste « Questions pour Reda » ci-dessus), avec l'outil de question.
6. Sessions cloud : les deux cartes proposées (« figer le serveur », « figer l'écran ») ne démarrent que sur un clic ou
   un mot de Reda ; à corriger avant de les lancer : S-08 (pas de déplacement dans `models.py` / `views.py` / la fiche
   avant la PR #1752) → leur liste 2 se limite à `serializers.py` et à la LISTE des leads ; S-02 / S-03 / S-05 / S-06
   à ajouter à la liste 1 du serveur.
7. Réveil toutes les 30 minutes une fois les sessions cloud lancées (chôment-elles ? plier, relever la CI).

### Instruments
- ERP d'essai : `bash C:/dev/taqinor-pile-revue/serveur-essai/tunnel.sh` → http://127.0.0.1:5260 ; lead d'essai n° 2312
  (préfixe `CRM-`) laissé par le relecteur ; captures dans `C:/dev/taqinor-pile-revue/preuves-crm-fiche/` (hors dépôt).
- Le panneau navigateur est PARTAGÉ entre agents : un seul agent à la fois y a droit ; les autres lisent par texte brut.
- Session voisine : « Cockpit et relances CRM » (partie 2) — accords écrits plus haut ; ses standards Celery :
  `docs/audits/l5-crm-suivi/STANDARDS-SUIVI.md` (branche `claude/l5-crm-suivi-notes`).

### Coût
Quota hebdomadaire : 24 % au lancement, 29 % à cette écriture (toutes sessions du compte confondues). Environ 25 agents
lancés par cette session. Mesure fine à faire par `cout_session.py` à la première fusion.

## Après la contre-lecture (27/12/2026)
- `recherche/CONTRE-LECTURE.md` : 71 lignes contrôlées, 38 confirmées, 31 corrigées, 2 sans fondement, aucune invention.
- **Décision de l'orchestrateur sur les sites qui refusent** : un refus vaut pour TOUTES les voies. Les verdicts marqués
  « R » (page d'un site qui a refusé le téléchargement direct puis a été lue par l'outil à résumé : forum HubSpot, aide
  Jobber, Trustpilot, Product Hunt) ne fondent AUCUNE exigence — surtout VU-3, 4, 19, 22, 33 et CG-70, 85, 87. Ils
  restent cités comme indices, étiquetés.
- `beaute.md` et `etudes-standards.md` n'ont pas été contre-lus : à faire avant de figer la maquette (un agent neuf, opus).
- À corriger avant de dessiner : ne pas masquer tous les champs vides (replier par type d'installation, dix champs
  d'énergie visibles, « voir tout ») ; pas d'Entrée / Échap pour enregistrer (l'enregistrement automatique reste) ;
  fusion : délai de grâce plutôt qu'« annulable » ; précédent / suivant, recherche conservée, ancienneté sur les cartes
  et bouton WhatsApp EXISTENT déjà chez nous — les vrais manques sont la fiche ouverte par son adresse, le Retour du
  téléphone, la recherche côté serveur.
- Synthèse `recherche/SYNTHESE.md` : lancée (agent opus).

## Mise à jour du 27/12 (après la maquette)

- Seconde contre-lecture faite (`recherche/CONTRE-LECTURE-2.md`) : 70 lignes contrôlées, aucune exigence retirée, 20 corrigées dans `recherche/SYNTHESE.md`, 13 contradictions listées à la fin de la synthèse.
- Maquette écrite et regardée à l'écran : `maquette/maquette.html` (cinq écrans), choix pris dans `maquette/CHOIX.md`. Teinte : bleu nuit `#0c1335` et or `#e8b54a` de `frontend/src/design/tokens.css`.
- En cours : verdict par exigence par un autre agent (`maquette/VERDICT.md`) ; liste ordonnée des tâches (`TACHES.md`).
- Ensuite : corriger la maquette d'après le verdict ; poser les questions à Reda en une fois ; ajuster les deux cartes cloud d'après `TACHES.md` (elles ne démarrent que sur son clic) ; reporter les tâches dans les plans au premier lot.
- Toujours vrai : aucun fichier de produit modifié, aucun test lancé, aucune PR ouverte.

## PR 1819 FUSIONNÉE le 01/01/2027 à 20:00 UTC (`0bf8ae9939`) — NON DÉPLOYÉE

Lot 2 (restes de la liste et serveur hors liste). Sortie une première fois de la file à 16:55 UTC (deux contrôles de file
rouges, `api-fuzz-pr (3)` et `backend-tests`, que la CI d'une PR ne joue pas), puis conflits avec `main` résolus ; remise
en file à 19:13 UTC sur `d27a278db1`, file verte.

- **Cochées (14), total 138 sur 312** : 033, 046, 058, 059, 060, 068, 070, 074, 142, 164, 289, 291, 295, 299.
  Preuves : `taches-prouvees-pr1819.md` et `essai-lot2.md` (dossier de preuves hors dépôt).
- **Laissées ouvertes** : 069 (le bouton WhatsApp de la fiche n'appelle pas encore `discussion-ouverte` ; vu à l'essai),
  034 (deux fonctions restent dans `serializers.py`), 071 (l'action en masse n'écrit ni auteur ni date), 073, 163, 165, 256.
- **En construction, pas encore en PR** (une seule PR à venir, `l5-crm-fiche/fiche`) : fiche écran, fiche moteur et part de
  la liste, lot 3 serveur, lot 3 liste. Vérificateurs du 01/01 : 16 tâches de la fiche et 19 du serveur jugées prouvées à la
  lecture, à cocher après fusion ; défauts renvoyés aux sessions (`taches-prouvees-fiche-1.md`,
  `taches-prouvees-lot3-serveur.md`, `essai-fiche-1.md`).
- **Décision prise sans Reda, à lui redire** : L5F-267, les 3 points de score « visite acceptée » sont retirés (la tâche
  interdit de changer une décision automatique).
- **ERP d'essai** : partagé avec la campagne suivi ; lire `/opt/taqinor-essai/code-courant-sha` et prévenir avant de livrer.

## État au 02/01/2027, 03:25 UTC

- **Cochées : 138 sur 312.** Rien de neuf sur `main` depuis la PR 1819 ; les 174 ouvertes sont toutes dans le paquet en cours.
- **Plan : deux PR au lieu d'une.**
  1. **Liste + serveur**, depuis `claude/focused-ramanujan-syzdet` (liste f1fef96ecc + `l5-crm-fiche/lot-3-serveur` 983c43471b + `main`). La session liste s'est arrêtée à 02:14 UTC (commande tuée), relancée à 03:20. Ouverture par l'orchestrateur, une seule fois, à notre tour après la PR 1833 (calepinage). Dire « prêt » à la session « Accélérer les L5 ».
  2. **Fiche**, depuis `l5-crm-fiche/fiche` (2a86087df1 à 03:06) : attend le commit « prête pour essai 4 », puis essai sur l'ERP d'essai (lire `code-courant-sha`, prévenir calepinage et suivi, attendre leur réponse), vérificateur neuf, puis réouverture de la PR 1830 (fermée provisoirement).
- **Verdicts publiés** : `essais/essai-fiche-3.md`, `essais/essai-liste-3.md`, `essais/taches-prouvees-fiche-2.md`, `essais/taches-prouvees-liste-serveur-2.md`. À la fusion de la PR liste + serveur, cocher ce que le vérificateur a prouvé ET que l'essai 3 a tenu, après relecture du « fini quand ».
- **Décisions prises sans Reda, à lui dire** : +3 points « visite acceptée » retirés (L5F-267) ; Signé → Froid refusé sur tous les chemins ; route `devis-auto` parquée ; bouton « Nouveau lead » du téléphone non déplacé ; aucune information retirée des cartes (167, 171, 178, 179 restent ouvertes, avec mesures).
- **Encore ouverts après l'essai 3** : première ligne de la liste en 5,6 à 7,8 s, fiche lisible en 5 à 9 s, « Chercher les doublons » 12 à 14 s, L5F-064, 115, 168, 247, 253, 140, 216, 224, 238, 242, 245, 260, 285, 143, 270.
- **Production** : un deploy a tourné le 01/01 à 23:52 UTC (pas lancé d'ici) ; on ne sait pas si `0bf8ae9939` est en ligne.
