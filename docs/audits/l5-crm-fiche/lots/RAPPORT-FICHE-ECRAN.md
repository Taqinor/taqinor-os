# Rapport — l'écran de la fiche du lead (branche `l5-crm-fiche/fiche`)

Tenu à jour à chaque poussée. Maquette qui fait foi : `docs/audits/l5-crm-fiche/maquette/maquette.html`
(branche de notes `claude/loving-mclaren-fe7288`). « À jouer à l'écran » = la clause demande l'ERP d'essai
(trois leads, mesures, captures) : elle n'est PAS prouvée par cette branche tant que la ligne ne dit pas le contraire.

## Où en est la branche (01/01/2027, vers 16:00 UTC)

- **Ce qui est sur la branche** : le rangement (L5F-200, 201, 202, 203, 206, 207, part de 209) et les PIÈCES de l'écran,
  chacune testée seule : barres d'étape, chiffres du dossier, table « Le reste de la fiche », panneau « Prochaine action »
  avec « Message préparé », bloc Énergie, fil du lead, réglage des raccourcis.
- **Ce qui n'y est pas encore** : l'ASSEMBLAGE. La page affiche encore l'ancienne mise en page (rail, sections, onglets) ;
  les pièces neuves ne sont pas posées. À l'écran, seuls le fil et les barres d'étape ont changé. Ne pas juger l'écran
  sur cette poussée : elle sert à montrer l'avancement.
- Rangement TERMINÉ (L5F-211, 212, 213, 214 fusionnés). En cours : l'assemblage en quatre passes (bandeau et pose des pièces ; note,
  enregistrement, responsable ; téléphone ; finitions et thème sombre).
- PR : pas encore ouverte (elle attend la fusion de la PR 1819, en file de fusion à 15:41 UTC).
- Refusions : `l5-crm-fiche/fiche-moteur`, `lot-3-serveur`, `lot-3-liste` : aucune encore (branches absentes de GitHub à
  16:00 UTC).
- Ajouté à mes tâches par l'orchestrateur : L5F-235 / L5F-069 côté fiche (le bouton WhatsApp et le message préparé
  appellent `POST leads/<id>/discussion-ouverte/`, une fois par ouverture, sans bloquer si l'appel échoue) — la fonction
  n'existe pas dans `crmApi.js` sur `main` à cette heure : branchée dès qu'elle arrive par une refusion ; la pastille
  « 3 devis » illisible en thème sombre.
- Pile locale (Postgres, Redis, Django, données de démonstration) : en cours de montage dans cet environnement, pour jouer
  les specs Playwright et les captures. Pas encore prête : aucune capture, aucun spec joué à cette heure.

## Tâches

| Tâche | État | Preuve | Ce qui reste |
|---|---|---|---|
| L5F-200 | fait | `useActionsFiche.js` (237 lignes) ; test qui fige a1400308, déplacement 5a7c1786 ; `LeadWorkspace.onAction.test.jsx` vert sans modification | — |
| L5F-201 | fait | `regleEtape.js`, `validationCreation.js` + tests purs (c614b1c4, 60a3b544) ; test qui fige 17b1a576 ; `LeadWorkspaceCreate.test.jsx` inchangé | — |
| L5F-202 | fait | rail coupé : IdentityRail 261 lignes, BandeauxIdentite 297, ActionsIdentite 222, PucesIdentite 119, FaitsIdentite 112, SuiviIdentite 93, FenetreAppel 80, lectureConception 59, useAppelLead 41 ; `lw:open-appel` figé par `IdentityRail.appel.test.jsx` (3ea8a673) ; tests du rail inchangés | — |
| L5F-203 | fait | `SectionEnergie.jsx` 254 lignes, `SectionEquipements.jsx` 322, `SectionPompage.jsx` 407 ; ids et `name` figés par test (9ca1da45) ; `check_choices_declares` : « OK : 90 liste(s) » avant et après | — |
| L5F-206 | fait | `choixPipeline.js`, `BlocCadence.jsx` ; props de `RelanceEtapeRow` figées par test (8321af90) ; `CadenceFrise.jsx` non modifié | — |
| L5F-207 | fait | 6e6762e9 ; `LeadWorkspace.toiture3d.test.jsx` : 5 garanties réécrites sur le chemin vivant (page Conception 3D, `createAutoQuote`) + 1 test d'absence | commentaires périmés dans `frontend/e2e/calepinage-parite-crm.spec.js:3-13` (hors de mes fichiers) |
| L5F-209 | part `ContextRail` faite | dc5ce44b (test : changer de lead vide la note et le WhatsApp en cours), b08556e2 ; `git grep localComposer localWa` : 0 | `patchServer` et les commentaires `LeadForm` du moteur : demande à la session moteur (plus bas) |
| L5F-211 | fait | d8943caf8c (test), f2840058d2, 4affe3d18e ; `SEGMENTS_PRO` n'a plus qu'une définition (`draftCore.js:247`) | listes de sections gardées différentes là où l'écran diffère aujourd'hui (palette : 6 repères ; registre de `SectionsPane` : sections conditionnelles) |
| L5F-212 | fait | 3f95009f26 (test), a1e8749c19, 95657f965f : un seul appel à `check-duplicates` à l'ouverture, même numéro WhatsApp aux deux boutons | relevé réseau réel à jouer à l'écran |
| L5F-213 | fait | 3d4e4b53c5 (rouge), 4e682ad7f6 : `useRelanceCadence.js` + `QuestionsRelance.jsx`, même question du 409 depuis le menu et depuis la section | accord de la session suivi : rien n'est écrit dans `relances/` |
| L5F-214 | fait, sans changer le code | 419586d77f : 5 tests « une saisie en cours survit » (segment, relance, relance après envoi de devis, CIN, recontact froid) ; raisons une par une en tête de `LeadWorkspace.ecrituresACote.test.jsx` | — |
| L5F-210 | prête, NON livrée | branche locale `l5f-210-en-attente` (c65c9646 rouge, 207dbb12 vert) | le serveur refuse encore un canal ajouté aux Paramètres sur un point de contact : demande à la session serveur (plus bas). Livrée dès que le serveur l'accepte |
| L5F-230 | fait côté code | `StageControl.parcours.test.jsx` (:45 à :109), `StageControl.gestes.test.jsx` (:51) | contrôle E à jouer à l'écran |
| L5F-231 | fait côté code | `StageControl.gestes.test.jsx` (:67, :74, :95-125), `useLeadDraft.changeStage.test.jsx:834` | « réponse en 1 s » et « Annuler rétablit » à jouer à l'écran |
| L5F-232 | fait côté code | `LeadWorkspace.shortcuts.test.jsx` (4 cas ajoutés) ; réglage gardé par appareil (`localStorage`) | l'interrupteur `ReglageRaccourcis` se pose dans le menu « ⋯ » du bandeau (assemblage) |
| L5F-233 | page écrite | `docs/audits/l5-crm-fiche/lots/ANALYSE-APPEL-GUIDE.md` | la session « suivi » n'a pas répondu (question en fin de page) |
| L5F-260 | composant fait | `ChiffresDossier.test.jsx` (10 cas) | pose dans la page (assemblage), contrôle E |
| L5F-263, part de 226 | composant fait | `TableFiche.test.jsx`, `groupesFiche.test.js` (15 cas : 0 champ perdu, 0 en double, trois types) | pose dans la page (assemblage), contrôle E |

| L5F-222, 223, 224, 262 | faits côté code | `TimelineTab.fil.test.jsx`, `RondCanal.test.jsx` | contrôle E, rendu de l'arabe et « visible sans défiler » à jouer à l'écran |
| L5F-287 (part fil) | défaut confirmé et corrigé | « Chargement du journal… » au lieu de « Aucune activité » pendant la lecture (4577fb87, 2cbb01a0) | recherche sans résultat et plantage de la liste au téléphone : à rejouer sur la pile |
| L5F-258, 259, 235 | composant fait | `PanneauAction.test.jsx` (:37 à :220), `MessagePrepare.test.jsx` (:46-100) | pose dans la page ; `discussion-ouverte` ; contrôle E |
| L5F-225, 227 | composant fait | `BlocEnergie.test.jsx` (:25, :33, :47, :122), `ManqueDevis.test.jsx` (:31, :45, :52) | pose dans la page ; contrôle E |

Les autres tâches de la consigne ne sont pas commencées ou sont en cours : elles entrent dans ce tableau à mesure.

## Contrôles joués

(lignes de résultat collées à chaque poussée)

- Poussée du 01/01 vers 16:10 UTC, tête ceee7310a1 (avant 211-214), copie propre de la branche :
  `vitest run src/features/crm src/providers` : « Test Files 133 passed (133) / Tests 2176 passed (2176) » ;
  `eslint src/features/crm src/providers` : aucune erreur ; `node --test "src/**/*.test.mjs"` : « pass 4594 / fail 0 ».
  Non joués à cette poussée : build, specs Playwright (pile locale pas prête), `ci_guards.py stage-names` en entier.
- Gardes connues rouges sur cette poussée, corrigées par l'assemblage : `check_ecrans_atteignables.py` (ChiffresDossier,
  TableFiche, ReglageRaccourcis pas encore posés dans la page), `check_duplicats_litteraux.py` (6 lignes recopiées entre
  deux tests), `codemap_fingerprint.py --check` (carte du code à rafraîchir avant l'ouverture de la PR).

- `python scripts/ci_guards.py stage-names` : la garde `test_ci_guards.py::TestControleBranche` (2 cas,
  « node:test interrompu ») est rouge DANS CET ENVIRONNEMENT aussi sur `origin/main` sans aucun de mes commits
  (`2 failed, 18 passed`, arbre de travail séparé à 6376250d) : cause d'environnement, à juger par la CI.

## Demandes aux autres sessions

1. **Session serveur (lot 2)** — L5F-210 : `PointContact.canal` (`backend/django_core/apps/crm/models.py:2425`,
   `choices=Lead.Canal.choices`, `max_length=20`) refuse tout canal ajouté aux Paramètres ; `PointContactSerializer`
   (`serializers.py:146-157`) ne le remplace pas. Demande : accepter les canaux gérés, comme `validate_canal` de
   `serializers_lead.py` le fait pour le lead. Sans cela, l'écran proposerait un canal que le serveur rejette en 400.
2. **Session moteur** — L5F-209 : retirer `patchServer` (`useLeadDraft.js:485, 611` ; le test
   `useLeadDraft.changeStage.test.jsx:170, 176, 310` s'en sert) et les commentaires qui parlent de `LeadForm`
   (`useLeadDraft.js:30, 531`, `draftCore.js:14, 418`, `LeadDetailPage.jsx:22`).
3. **Session suivi** — L5F-233 : répondre à la question de fin de `ANALYSE-APPEL-GUIDE.md`.

## Décisions prises seul

- Fil : les puces Devis, E-mails et Système disparaissent (la maquette en montre quatre) ; leurs entrées restent dans
  « Échanges » ou « Tout le détail ». Sans note épinglée, le haut du fil montre « Dernière note · date ».
- Bloc Énergie : pour un lead commercial ou industriel, 5 champs (« N sur 5 ») — le questionnaire « maison » y est déjà
  masqué aujourd'hui ; agricole : les 10. Les libellés de « Il manque… » sont ceux du serveur.
- Panneau : pas de ligne « numéro » (la maquette n'en a pas) ; sans étape de cadence, Fait / Reporter / Sauter sont absents.
- À trancher côté serveur : `log-interaction` est réservé à Responsable / Admin ; un autre rôle verra « WhatsApp ouvert,
  mais pas noté au journal » (sera levé par `discussion-ouverte`).

- Feuilles de style de la fiche : six feuilles neuves `styles/lead/92` à `97`, une par pièce, plus `29-workspace-lw.css`
  pour la mise en page ; importées à la fin d'`index.css`.
- « Devis et conception » est un groupe de « Le reste de la fiche » aussi sur ordinateur (la maquette ne le dessine
  qu'au téléphone) : l'onglet Devis d'aujourd'hui doit garder une place.
- L5F-232 : le réglage est gardé par appareil ; il se pose dans le menu « ⋯ » du bandeau.
- L5F-230 : une étape sautée est verte sans date ; pour un lead Froid, seules les étapes vues dans l'historique sont
  dites franchies.
- L5F-210 retenue tant que le serveur refuse le canal (voir demande 1).
