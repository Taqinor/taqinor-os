# Lot 3 de la liste des leads — rapport de la session « écran »

**À la session « moteur » : DÉJÀ FAITES ici, ne pas les réécrire — L5F-144, 145, 146, 148, 149, 152, 153 (déjà sur `main`) ; 154, 155, 156, 158, 159, 160, 161, 184, 186, 187, 188, 189.** Reste à toi, de ta plage : L5F-157 (`src/api/crmApi.js`) et L5F-185.

Branche `l5-crm-fiche/lot-3-liste`, partie de `ade4a679d6` (tête de la PR 1819). **Elle existe seulement en local : la pousser attend l'accord de Reda.**
Mesures : ERP d'essai local, Chromium, 01/01/2027. Aucun lead d'essai n'y était en retard ce jour-là : tout ce qui dépend d'un retard affiché est « non vu à l'écran ».

## Tableau

| Tâche | État | Preuve | Reste |
|---|---|---|---|
| L5F-144, 145, 146, 148, 149, 152, 153, 164, 168 | déjà fait sur `main` | tri tâche par tâche du 01/01 ; 152 : `views/LeadCard.rendu.test.jsx:161` | rien |
| L5F-147 | fait | `LeadsPage.jsx` 595 lignes (659 avant) ; `ModalesLeads.jsx`, `useLecturesAnnexes.js` | mêlé au commit « Liste des leads », pas à part |
| L5F-150 | fait | `ListView.jsx` 419 lignes (534 avant) ; `useDefilementTableau.js`, `usePalierTableau.js` ; aucun test changé | rien |
| L5F-154, 155, 156 | fait dans mon périmètre | `nomLeadModale.js` (`nomLead`) | voir « Chez les autres sessions » |
| L5F-157 | pas fait | `src/api/crmApi.js`, fichier de la session « moteur et défauts » | à elle |
| L5F-158 | fait, compte administrateur seulement | tableau plus bas, trois passages | autres rôles non mesurés |
| L5F-159 | fait, écart écrit | première ligne en 1,4 à 1,9 s (3 s permises) ; 26 requêtes au plus avant elle (20 permises) | la coque, hors CRM |
| L5F-160 | fait | `LeadsPage.parcours.test.jsx`, « la première page d'abord » | rien |
| L5F-161 | fait | `useApprobationsCount.test.jsx`, « L5F-161 » ; relevé : 0 requête doublée, identité lue une fois | la liste de fichiers de la tâche est périmée : la cause était `src/hooks/useApprobationsCount.js` |
| L5F-163 | fait | `groupesUrgence.test.mjs` et `LeadsPage.vueATraiter.test.jsx`, « L5F-163 » | contrôle E avec des retards |
| L5F-165, 169, 175, 176, 180, 251, 252, 254, 255, 256 | fait sauf contrôle E | tests cités au tri | contrôle E complet |
| L5F-167, 171, 178, 179 | mesuré, seuil non tenu | voir « Densité » | texte à faire accepter par Reda |
| L5F-170, 249 | pas fini | l'écran lit déjà `jours_ouvres_retard` (`carteLead.js`, `prochaineActionListe.js`) | contrôle E une fois réuni avec le serveur |
| L5F-177, 253 | fait pour la liste et le kanban | `LeadsPage.gestes.test.jsx`, `VX95ForgivenessKanbanArchive.test.mjs` | la fiche (`useLeadDraft.js`) |
| L5F-184 | fait | `LeadsPage.parcours.test.jsx`, « après une création » : 3 cas ; `e2e/helpers.js` | rien |
| L5F-186 | fait en partie | 0 texte sous 4,5 pour 1 sur liste et kanban (1440, 1366, 390) ; contour de la recherche 3,19 | repère de focus et ligne survolée non mesurés ; contour à montrer à Reda |
| L5F-187 | fait en partie | légende de la carte stylée ; « Nouveau lead » bleu nuit au téléphone aussi (il était doré) ; tests dans `LeadsBoardFeuilleStyle.test.mjs` | part des couleurs vives non mesurée |
| L5F-188 | fait en partie | squelette aux colonnes réelles, rien avant 1 s : `LeadsPage.etats.test.jsx` | pas de film « aucun saut » |
| L5F-189 | fait pour la liste, la carte et la file WhatsApp | `ListView.rendu.test.jsx`, `CallNudgeDesktop.ez2.test.jsx` ; numéro entier à 1280, 1366, 1440, 1600 et 1920 | rien dans mon périmètre |
| L5F-205 | fait | un commit par composant ; 1 213 tests passent | les renvois d'une ligne dans `pages/crm/leads` partent quand la fiche importe le nouveau chemin |
| L5F-248 | fait par la session serveur, `2fba1ce86e` sur `l5-crm-fiche/lot-3-serveur` | lu dans son historique, pas rejoué ici | à réunir avec ce lot |
| « 3 devis » en sombre | fait | `LeadsBoardFeuilleStyle.test.mjs`, « pastille « N devis » » ; relevé à l'écran : texte clair sur fond nuit | le clair ne change pas |
| « Depuis » coupé dans Clients | fait à 1440 et 1920 | `ClientList.test.jsx`, « ne passent pas sous la colonne figée » ; mesuré : 1 134 px de tableau pour 1 134 visibles | à 1366 il manque 66 px : il faut encore faire défiler. Des noms ou ICE longs élargissent le tableau |
| Bouton « Nouveau lead » du téléphone (78 px) | pas changé | la réserve de 78 px vient de `.layout-content` ; laisser passer les cartes dessous ne montrerait pas une carte entière de plus, le bouton (143 × 52) la couvrirait | le déplacer dans la barre du haut : au choix de Reda |
| Trois cartes à 1366 | pas changé | voir « Densité » | retirer une information de la carte : au choix de Reda |
| L5F-270 | périmé | note de suivi, `TACHES.md:1508` | rien |
| L5F-291, 299 | livrés au lot 2 | `RAPPORT-LOT-2-ECRAN.md` | rien |

## Requêtes à l'ouverture (L5F-158, L5F-159)

| Page | 1re ligne, trois passages | Requêtes de données avant elle | Doublées |
|---|---|---|---|
| Liste | 1,89 · 1,84 · 1,88 s | 26 · 26 · 26 | 0 |
| Par étape | 1,45 · 1,88 · 1,86 s | 26 · 26 · 26 | 0 |

- 17 viennent de la coque de l'ERP (cloche, thème, entités, maintenance…) : hors de mon périmètre, à donner à leur propriétaire.
- 5 viennent de la liste : première page, compteurs, canaux, vues enregistrées, probabilités.
- 4 ne partent qu'une fois la première page reçue (L5F-160) ; elles tombent pendant son dessin, d'où 26 et non 22.
- Un seul compte, administrateur. La tâche demande trois passages par rôle.

## Densité (L5F-167, 171, 178, 179)

| Format | Lignes ou cartes entières | Demandé |
|---|---|---|
| Liste 1440 × 900 | 15 | 16 |
| Liste 1366 × 768 | 12 | 13 |
| Par étape 1440 × 900 | 4 | 5 |
| Par étape 1366 × 768 | 3 | non fixé |
| Téléphone 390 × 844 | 5 | 8 |

Texte proposé : « la maquette, moins les 53 px de l'en-tête de l'ERP : 15 et 12 lignes, 4 cartes à 1440, 3 à 1366 ». Pour le téléphone, l'en-tête n'explique pas tout l'écart (5 pour 8) : les barres du haut et du bas comptent aussi.
« Par étape » à 1366 : je garde la carte entière (3 par colonne). En montrer plus demanderait de retirer une information.

## Décisions prises, visibles à l'écran

1. Après une création, la fiche du lead s'ouvre, saisie express comprise. « Créer un autre » n'ouvre rien.
2. Un lead s'écrit partout « nom prénom ». Les fenêtres d'archivage et de suppression et le cockpit écrivaient « prénom nom ».
3. Une vue garde son dernier nombre exact quand « Archivés » est ouvert. Il s'efface dès qu'on écrit sur un lead ou qu'on change un autre filtre. Un changement fait par un collègue n'est vu qu'à la relecture.
4. Pendant la première seconde, seul « Lecture des leads… » s'affiche (L5F-312), puis le squelette.
5. À 1366, la colonne Téléphone perd sa marge droite pour montrer le numéro entier.

## Tests dont l'attente a changé, et pourquoi

- `LeadsPage.etats` « créer un lead relit la liste » devient « ne relit que lui » : demandé par L5F-184.
- `LeadsPage.gestes`, `LeadsPage.serveurLent` (saisie express) : la fiche est maintenant ouverte devant la liste.
- `e2e/helpers.js`, `e2e/parcours-budget.spec.js` : vérifient que la fiche s'ouvre, puis la ferment.
- `VX95ForgivenessKanbanArchive`, `ListView.rendu`, `CallNudgeDesktop.ez2`, `ListView.confirmMaison` : nouveau message d'annulation, format du numéro, ordre du nom.

## Défaut trouvé en route, corrigé

L'envoi WhatsApp en masse ne proposait que la première page des modèles de message. Le défaut existait avant ce lot ; la garde `check_liste_page1` l'a vu quand la lecture a changé de fichier. Toutes les pages sont lues maintenant : `LeadsPage.gestes.test.jsx`, modèles servis page par page.

## Chez les autres sessions

- Nom du lead (L5F-155) ou commentaires morts : `stages.js:144,211,469`, `CadenceFrise.jsx:66`, `relances/datesSuivi.js:8`, `IdentityRail.jsx`, `SectionContact.jsx:119`, `DevisTab.jsx:229`, `LeadWorkspace.jsx:724,799`, `useLeadDraft.js:427`.
- `LeadWorkspace.jsx` : la liste compte sur `onSaved()` sans argument, puis `onClose()`, à la création. Garder cet ordre.

## Vérifications

- Sur le code final : tests de l'écran (`features/crm`, `pages/crm`, `features/kanban`, `hooks`) 3 509 passent ; `node --test` 4 593 passent, 0 échec ; eslint sans erreur ; build réussi.
- Playwright sur le code final, Chromium et téléphone : 43 passent, 1 ignoré (`leads-density`, `leads-board`, `leads`, `ux-bulk-edit-undo`, `mobile`). `activities` et `parcours-budget` ont passé juste avant les deux derniers réglages de style.
- Gardes `backend-lint-fast` : seul `lint-imports` échoue ici, l'outil n'étant pas installé. Gardes `stage-names` : restent rouges ici 2 cas de `test_ci_guards`, et 1 de `test_nightly_qa_scripts`, déjà rouges en local avant ce lot. Aucun fichier Python modifié.
- Safari mobile : non joué, ce navigateur manque ici.
