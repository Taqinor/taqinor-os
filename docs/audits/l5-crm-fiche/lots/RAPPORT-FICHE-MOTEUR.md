# Rapport — moteur d'enregistrement de la fiche du lead

Branche `l5-crm-fiche/fiche-moteur`, partie de `origin/main` (`6376250d`), sans PR. Rien n'est déployé, la production n'a pas été touchée.
Les chemins de test sont sous `frontend/src/`. « CV » = `features/crm/workspace/useLeadDraft.conflitVersion.test.jsx`,
« E4 » = `…/useLeadDraft.erreur400.test.jsx`, « EN » = `…/useLeadDraft.enregistrement.test.jsx`, « DC » = `…/draftCore.test.mjs`.

## 1. Tâches

| Tâche | État | Preuve (test) | Reste |
|---|---|---|---|
| L5F-280 (version lue envoyée, tri du refus) | fait, part moteur | CV:117 (version dans chaque écriture), CV:171 (tri champ par champ ; deux onglets même champ CV:172, champs différents CV:248, trois renvois au plus CV:306), CV:324 (réponse perdue), CV:412 (fiche reçue pendant la saisie), CV:492 (groupes), CV:531 (400 et version), CV:563 (quitter), CV:607 (brouillon de session), CV:684 (étape), CV:746 (deux personnes au hasard), CV:826, CV:842 | le bandeau de conflit est à l'écran (demande E-1) ; rejeu « deux onglets » sur l'ERP d'essai non fait ici |
| L5F-136 (champs qui voyagent ensemble) | fait | E4:303 ; DC:466, 474, 479 | — |
| L5F-137 (un champ refusé ne retient pas les autres) | fait | E4:355 (un refus puis deux requêtes en tout E4:365) | — |
| L5F-138 (enveloppe du refus) | fait | E4:445 ; DC:488 | — |
| L5F-139 (« Nom requis ») | fait | E4:473 | — |
| L5F-140 (reprises espacées, un seul message) | fait | E4:552 ; DC:497, 503 | — |
| L5F-141 (retour du réseau, refus de droit) | fait | E4:640 (`online` E4:647, 403 E4:673 et 683) | événement `online` réel non vérifié dans un navigateur |
| L5F-239 | remplacée par 279 + 280 | — | — |
| L5F-237 (quitter un champ envoie) | fait | EN:390 | `focusout` réel non vérifié dans un navigateur |
| L5F-236 (état « Modifié ») | part moteur faite | EN:457 ; DC:513, 528 | l'affichage est à l'écran (demande E-2) |
| L5F-297 (note du report de relance) | fait | `api/crmApi.reporterRelance.test.js:15` | — |
| L5F-294 (devis retenu = drapeau du serveur ; ferme 284, remplace 115) | fait | `features/crm/stages.devisRetenu.test.jsx:51` (fonction), `:85` liste, `:92` carte, `:96` fiche ; `features/crm/stages.test.mjs` | — |
| L5F-142 | pas refait : déjà dans la PR 1819 (`LeadWorkspace` reçoit `ficheLue`, `LeadDetailPage` vide la fiche préchargée) | — | à relire sur `main` une fois la PR 1819 fusionnée (elle ne l'est pas à l'heure de ce rapport) |
| L5F-286 (trace) | tracée : la cause est au serveur | voir §4, demande S-1 | correction serveur, hors de mes fichiers |
| L5F-204 (règles par section sorties de `draftCore.js`) | fait | gel posé avant : `features/crm/workspace/draftCore.exports.test.mjs:68` et `:73` | les composants importent encore depuis `draftCore.js` (demande E-4) |
| L5F-208 (actions et tranche mortes) | fait | `draftCore.exports.test.mjs:68` ; DC:534 | — |
| L5F-209, part `patchServer` | fait (`patchServer` retiré du moteur ; commentaires `LeadForm` du moteur retirés) | suite du moteur verte | parts `ContextRail` (demande E-6) ; commentaire `LeadForm` de `LeadDetailPage.jsx` laissé jusqu'à la fusion de la PR 1819, qui modifie ce fichier |
| L5F-182 (express : nom + un moyen de contact) | fait dans la fenêtre | `pages/crm/leads/LeadExpressModal.test.jsx:77` | « premier geste » et « Formulaire complet » : branchement dans `LeadsPage.jsx` (demande L-1) |
| L5F-183 (canal jamais « Visite » d'office) | fait (fenêtre express et fiche neuve) | `LeadExpressModal.test.jsx:160` ; EN:520 ; DC:541 | — |
| L5F-185 (doublon dès 8 chiffres) | fait dans la fenêtre express seulement | `LeadExpressModal.test.jsx:191` | « Ouvrir » n'apparaît que si `LeadsPage.jsx` passe `onOuvrirDoublon` (L-1) ; même règle dans le formulaire complet : `SectionContact.jsx` (demande E-5). **Non tenue en entier.** |
| L5F-184 | pas fait : `LeadsPage.jsx` m'est interdit | — | demande L-1 |
| L5F-268, part moteur de L5F-269 (E56) | **pas fait** | — | le suivi n'a pas livré SE18 : aucun écran n'émet `?lead=&file=suivi&etape=` sur `main` (`relances/EnteteEtape.jsx:41-53` ouvre encore `/crm/leads?lead=<id>`). SS22 est là (`backend/django_core/apps/crm/file_suivi.py`), l'ordre de la file aussi (`GET crm/relance-etapes/?scope=all&ordre=1`, clé `ordre`). Voir demande V-1. |

Rouge avant, vert après (ancien moteur rejoué contre les nouveaux tests) : 280 : 59 rouges sur 64 ; 136 : 14/14 ; 137 : 7/8 ; 138 : 4/4 ;
139 : 7/7 ; 140 : 7/11 ; 141 : 3/4 ; 237 : 7/9 ; 236 : 8/8 ; express : 14 rouges sur 18 ; 294 : « 90 000 MAD » au lieu de « 48 500 MAD ».

## 2. Ce que l'écran doit lire (`useLeadDraft`)

- `etatEnregistrement` : `'repos' | 'modifie' | 'enregistrement' | 'enregistre' | 'erreur' | 'conflit'`. **« Modifié » = `'modifie'`** (dès la frappe,
  sans attendre le délai). `'conflit'` passe avant tout autre état.
- `conflits` : `[{ champ, valeurServeur, valeurSaisie, groupe }]` — un champ en conflit n'est pas envoyé, la saisie reste à l'écran.
- `garderLaMienne(champ)` (la saisie repart ; pour `'stage'` rend `{ stage }` : l'écran rejoue son changement d'étape) et `prendreLaSienne(champ)`.
- Option `conflitsMontres` (défaut `false`) : tant que l'écran ne la passe pas à `true`, le moteur dit lui-même le conflit par un message
  « La fiche a changé depuis son ouverture. Rechargez-la avant d'enregistrer. », une fois par champ nouvellement disputé.
- `quitterChamp()` : pour un composant sans champ natif (les champs natifs sont déjà écoutés par `focusout`).
- `saveState`, `state.saveError`, `retry`, `leaveGuard` : inchangés de nom. `leaveGuard` rend `false` sans question tant qu'un conflit de champ reste.
- Retirés : `saveAnyway`, `dismissStale`, `patchServer`, `state.stale`, `state.bill`.
- Règles par section : `features/crm/workspace/reglesSections.js` (encore re-servies par `draftCore.js`).
- `crmApi.updateLead(id, data, config)`, `crmApi.reporterRelanceEtape(id, { rappel_le, rappel_heure, mode, note })`.
- `LeadExpressModal` : props facultatives `onOuvrirDoublon(lead)` et `onFormulaireComplet()`.

## 3. Décisions prises seule

1. Message de conflit dit par le moteur tant que l'écran n'a pas son bandeau (`conflitsMontres`), pour qu'un conflit ne soit jamais muet.
2. Un brouillon de session ancien (sans valeur de départ connue) repart comme avant.
3. Un conflit sur l'étape n'empêche pas de quitter la fiche ; un conflit de champ, si.
4. Un nom vidé est retenu à l'écran (« Nom requis ») et ne part pas au serveur.
5. Sortie de champ écoutée une fois sur le document (`focusout`), pas champ par champ.
6. 404 et 429 sont traités comme une panne (reprises espacées) — non couvert par un test.
7. Dernier canal choisi gardé sous la clé `l5f.lead.canal` ; l'ancienne clé est ignorée (elle a pu retenir « Visite »).
8. `draftCore.js` re-sert les règles de `reglesSections.js` (boucle d'import provisoire) pour ne toucher aucun composant.
9. **Fichiers de test hors de ma liste, données seulement** : L5F-294 et L5F-182 changent ce que le serveur et la fenêtre attendent ; pour
   que la suite reste verte j'ai ajouté `retenu: true` aux données de test (et un e-mail aux deux créations express), sans toucher une
   attente ni un composant : `features/crm/workspace/IdentityRail.test.jsx`, `IdentityRail.conception.test.jsx`,
   `pages/crm/leads/views/ForecastView.test.jsx`, `ListView.rendu.test.jsx`, `LeadCard.rendu.test.jsx`, `carteLead.test.js`,
   `pages/crm/leads/LeadsPage.serveurLent.test.jsx`, `LeadsPage.gestes.test.jsx`. La PR 1819 touche aussi `IdentityRail.test.jsx` et
   `LeadsPage.serveurLent.test.jsx`, sur d'autres lignes.
10. Un commentaire de `draftCore.js` a été reformulé : la garde `check_choices_declares` lit « copie de » comme une promesse d'alignement.

## 4. Demandes aux autres sessions

**Session écran**
- E-1 `LeadWorkspace.jsx:887-895` : le bandeau « Modifié par … » lit `state.stale`, `draft.dismissStale`, `draft.saveAnyway`, qui n'existent
  plus (il ne s'affiche donc jamais) : le retirer, construire le bandeau de conflit sur `draft.conflits` avec `garderLaMienne` /
  `prendreLaSienne`, et passer `conflitsMontres: true`. Tests d'écran déjà écrits, rouges : branche `origin/l5-crm-fiche/e-280-preparation`
  (`LeadWorkspace.conflitVersion.test.jsx`, `frontend/src/test/leadWorkspaceHarness.jsx`, plan `docs/audits/l5-crm-fiche/L5F-280-PLAN.md`).
  Le texte de L5F-280 et celui de L5F-302 (message actuel) sont à accorder.
- E-2 afficher « Modifié » quand `etatEnregistrement === 'modifie'` (L5F-236).
- E-3 « Prochaine action » (`relances/ProchaineAction.jsx:111`) n'a pas de prop `etape` et `actionDeLigne` (`ColonneSuivi.jsx:30`) n'est
  pas exportée : nécessaire pour L5F-268.
- E-4 importer les règles par section depuis `reglesSections.js` ; je retirerai alors le re-service de `draftCore.js`.
- E-5 `sections/SectionContact.jsx:50` : ne chercher un doublon qu'à partir de 8 chiffres (`.replace(/\D/g, '').length >= 8`), et
  `:118` libellé « Ouvrir », avec un test (fin de L5F-185).
- E-6 part `localComposer` / `localWa` de L5F-209 dans `ContextRail`.
- E-7 autres écritures de la fiche sans version envoyée : `CallLogPopover.jsx:162`, `relances/PanneauScriptAppel.jsx:215`,
  `IdentityRail.jsx:288`, `useEnvoiDevis.js:101`, `store/crmSlice.js:158`.

**Lot 2 (`pages/crm/leads/`)**
- L-1 `LeadsPage.jsx`, bloc `<LeadExpressModal>` (vers l. 632) : `onOuvrirDoublon={(lead) => { setShowExpressModal(false); onOpenDuplicate(lead.id) }}` ;
  `onFormulaireComplet={() => { setShowExpressModal(false); openNew() }}` ; L5F-184 : ouvrir la fiche du lead créé ; premier geste de
  « Nouveau lead » (`BarreLeads.jsx:299`, `LeadsPage.jsx` l. 514, 656 et `?new=1` l. 286).
- L-2 `hooks/useDuplicateCheck.js:24-27` n'annule pas une réponse en vol : une réponse périmée peut s'afficher.

**Serveur**
- S-1 L5F-286 : `backend/django_core/apps/crm/devis_auto.py:159-167` (`_ville_situee`) ne lit que `lead.ville` et ignore
  `ville_reference` ; utiliser `ville_effective(lead)` (`crm/devis_selectors.py:41-54`). Test proposé, `crm/tests_devis_auto.py`,
  classe `TestChampsManquants` : lead `ville` inconnue + `ville_reference` connue → `'ville'` absent de `champs_manquants`.
- S-2 `noter` et `log-interaction` devraient rendre `lock_version`, sinon l'écriture suivante de la fiche part avec une version dépassée
  et passe par un refus puis un renvoi.

**Suivi**
- V-1 livrer SE18 (L5S-158/159) : l'adresse `?lead=<id>&file=suivi&etape=<id>` émise depuis la file. Dès qu'elle existe, L5F-268 et la
  part moteur de L5F-269 se font dans `useDeepLinkedLead.js` (tests prévus : adresse complète, étape déjà faite, étape d'un autre lead
  ignorée, lead d'une autre société « introuvable », sans paramètre rien ne change, « Retour » ferme la fiche d'abord, pas de flèches
  tant que l'ordre n'est pas servi).

## 5. Contrôles de la dernière poussée (01/01/2027)

- `npx vitest run` (suite entière, dans `frontend/`) : 1 236 fichiers, 20 010 tests, 0 rouge.
- `node --test "src/**/*.test.mjs"` : 4 611 tests, 4 610 verts, 0 rouge, 1 sauté.
- `npm run build` : réussi. `eslint` sur `src/features/crm`, `src/pages/crm/leads`, `src/api` : rien.
- `python scripts/ci_guards.py stage-names` : les noms d'étape sont cohérents ; sur les 202 gardes, 4 sont sorties en code 1 dans ce conteneur :
  `check_forme_code` et `check_test_placement` (clone sans historique : rejouées après récupération de l'historique, vertes toutes les deux),
  et deux tests d'outils (`scripts.tests.test_nightly_qa_scripts`, `scripts.tests.test_ci_guards`, 1 et 2 cas) qui sont rouges à
  l'identique sur une copie propre de `origin/main` — pas de mon fait, non corrigés.
- Non vérifiable ici : rejeux sur l'ERP d'essai (« deux onglets », fiche réelle), `focusout` et `online` dans un vrai navigateur.
- Ajout après relecture : sans valeur de départ connue (fiche lue sans le champ), un champ que le refus du serveur NOMME dans
  `champs_changes` est un conflit (DC:542) ; c'est ce qui tient le test d'écran L5F-302 (`LeadWorkspace.test.jsx:63`).

## 6. Fichiers de test neufs (lus par la garde `scripts/check_test_placement.py`)

Même forme que `docs/audits/l5-crm-fiche/FILE-ECRAN-FAIT.md`. Le registre des tâches reste `TACHES.md` ; ces lignes ne font que justifier les fichiers.

- [x] L5F-280 La fiche envoie la version lue et trie le refus du serveur. Nouveau fichier car : `frontend/src/features/crm/workspace/useLeadDraft.conflitVersion.test.jsx` — le conflit de version est un sujet entier (64 cas) ; les trois fichiers de test du moteur existants (enregistrement, refus 400, étape) ont chacun le leur et dépassent déjà 500 lignes.
- [x] L5F-204 Les règles par section sortent de `draftCore.js`. Nouveau fichier car : `frontend/src/features/crm/workspace/draftCore.exports.test.mjs` — le gel de la liste des exports doit rester lisible seul et ne bouger que par décision ; mêlé aux 57 tests de comportement de `draftCore.test.mjs`, il serait retouché sans y penser.
- [x] L5F-297 La note du report de relance part au serveur. Nouveau fichier car : `frontend/src/api/crmApi.reporterRelance.test.js` — le seul test existant de `crmApi` (`crmApi.jalonsDevis.test.mjs`) tourne sous `node --test` sans simulacre d'`axios` ; celui-ci a besoin du simulacre de vitest.
- [x] L5F-294 Le devis retenu est celui que le serveur marque. Nouveau fichier car : `frontend/src/features/crm/stages.devisRetenu.test.jsx` — la tâche exige le même lead vu en liste, en carte et en fiche ; aucun fichier existant ne monte les trois, et `stages.test.mjs` (`node --test`) ne peut rien afficher.
