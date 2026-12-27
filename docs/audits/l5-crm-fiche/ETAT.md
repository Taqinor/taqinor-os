# L5 CRM partie 1 — fiche du lead et liste des leads — ÉTAT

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
