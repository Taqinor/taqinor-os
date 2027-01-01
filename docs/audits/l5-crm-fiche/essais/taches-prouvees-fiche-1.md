# Fiche du lead : verdict tâche par tâche (vérificateur neuf, lecture seule)

Date : 01/01/2027. Branches jugées : `l5-crm-fiche/fiche` à e5c944ffd0, qui contient `l5-crm-fiche/fiche-moteur` à a02210e0d9. `origin/main` : d9ad2c2444.
Chemins courts : `W/` = `frontend/src/features/crm/workspace/`, `L/` = `frontend/src/pages/crm/leads/`.
« ATTEND L'ESSAI » : le code et les tests lus suffisent, mais le « Fini quand » demande une lecture sur l'ERP d'essai. **La case ne se coche pas encore.**

Tests joués par moi, sous Windows, sur un export de la branche avec les `node_modules` du dépôt principal (un peu plus anciens que `package.json`) :
- passage large (94 fichiers) : 8 fichiers rouges, 1 354 tests verts sur 1 377 ;
- rejeu de `relanceCadence409`, `LeadWorkspace.test` et `shortcuts`, avec `apps/web/src` ajouté à l'export : 51 verts sur 52. L'échec « Réessayer » du passage large ne s'est pas reproduit ;
- rejeu d'`IdentityRail`, `assemblage`, `nestedShortcuts` et `shortcuts` après UNE correction dans ma copie (défaut 1) : 155 verts sur 155 ;
- restent rouges chez moi deux fichiers que la branche ne modifie pas : `LeadWorkspaceCreate.test.jsx` (cas « agricole », délai de 30 s dépassé) et `ArbreHistorique.test.jsx` (heure attendue « 01:23 », fuseau). Non rejoués.

Le « 4 234 tests verts » de l'auteur, sur 80b33722b4, n'a pas été rejoué.

## Tableau

### Rangement

| Tâche | Verdict | Preuve | Clause manquante |
|---|---|---|---|
| L5F-200 | PROUVÉE | test a1400308f avant 5a7c1786d, déplacement identique | |
| L5F-201 | PROUVÉE | 17b1a5767 avant c614b1c43 et 60a3b544f ; `LeadWorkspaceCreate.test.jsx` non modifié | |
| L5F-202 | PROUVÉE | 3ea8a6732 avant les sept déplacements (a2f12f47e à 189f2f8be) ; fichiers sous 400 lignes. `IdentityRail.test.jsx` réécrit ensuite par les tâches d'écran, pas par le rangement | |
| L5F-203 | PROUVÉE | 9ca1da45d avant 1865fd0f2, 1446d3eff, bf6a3f13f ; ensemble des `source-choix:` identique à main | |
| L5F-204 | PARTIELLE | test 7e0fd3c18 avant c56afc7bc | doublons littéraux, voir défaut 2 |
| L5F-205 | NON FAITE | aucun commit | tout |
| L5F-206 | PROUVÉE | 8321af905 avant 9ce1ceee6 et cd097631e ; `CadenceFrise` intacte | |
| L5F-207 | PARTIELLE | garanties reprises dans `W/LeadWorkspace.toiture3d.test.jsx` | `toiture-3d` encore cité : `IdentityRail.test.jsx:210`, `toiture3d.test.jsx:23,50`, commentaire périmé `e2e/calepinage-parite-crm.spec.js:3` |
| L5F-208 | PARTIELLE (un mot) | actions retirées | « 0 au grep » : `sectionCoeurKeys` reste dans un commentaire, `draftCore.exports.test.mjs:11` |
| L5F-209 | PARTIELLE | dc5ce44bc avant b08556e29 ; `patchServer`, `localComposer`, `localWa` à 0 | `LeadForm` cité : `LeadDetailPage.jsx:22`, `LeadWorkspace.jsx:62`, `DevisTab.jsx:48`, `validationCreation.js:2,6` |
| L5F-210 | NON FAITE | le serveur refuse le canal ajouté (dit par l'auteur) | tout |
| L5F-211 | PARTIELLE | d8943caf8 avant f2840058d et 4affe3d18 | restes `sections/SectionEnergie.jsx:55` et second `SEGMENTS_PRO`, `relances/appelGuidance.js:42` |
| L5F-212 | ATTEND L'ESSAI | un seul `useDuplicateCheck`, `LeadWorkspace.jsx:160` ; `useDuplicateCheckWiring.test.mjs:29-31` | relevé réseau |
| L5F-213 | PROUVÉE | rouge 3d4e4b53c puis 4e682ad7f ; `LeadWorkspace.relanceCadence409.test.jsx`, joué, vert | l'accord de la session suivi n'est écrit nulle part : à dire dans la PR |
| L5F-214 | PROUVÉE | 419586d77, `W/LeadWorkspace.ecrituresACote.test.jsx`, vert | |

Aucun test du rangement affaibli pour passer. Tests retirés avec l'écran qu'ils décrivaient : mémoire de l'onglet, flèches entre onglets, choix de repli gardé, « textarea de 3 lignes » (ordre de Reda du 01/08/2026, remplacé par L5F-220). À dire dans la PR.

### Moteur

| Tâche | Verdict | Preuve | Clause manquante |
|---|---|---|---|
| L5F-280 | ATTEND L'ESSAI | `W/useLeadDraft.conflitVersion.test.jsx` (environ 55 tests, 300 suites au hasard), vert | deux onglets sur l'ERP d'essai ; voir défaut 9 |
| L5F-136 | PROUVÉE | `W/draftCore.test.mjs` vers 430-485, onze groupes écrits. Comparaison avec `serializers_lead.py:647` non refaite par moi | |
| L5F-137 | ATTEND L'ESSAI | `W/useLeadDraft.erreur400.test.jsx` vers 355-430 : 1 refus puis 1 envoi | lead 2312 |
| L5F-138 | PROUVÉE | même fichier vers 445-475 ; `draftCore.test.mjs:488` | |
| L5F-139 | PROUVÉE | même fichier vers 480-535 | |
| L5F-140 | ATTEND L'ESSAI | même fichier : 5 requêtes au plus en 60 s, un message | navigateur, réseau coupé |
| L5F-141 | PROUVÉE | même fichier vers 640-690 | |
| L5F-237 | PROUVÉE | `W/useLeadDraft.enregistrement.test.jsx:397` | |
| L5F-294 | PROUVÉE | `stages.devisRetenu.test.jsx` : liste, carte et fiche | |
| L5F-297 | PROUVÉE | `crmApi.reporterRelance.test.js` | |
| L5F-284 | PARTIELLE | liste, carte, fiche testées ; `crm/lead_devis_payload.py:136` sert le choix | totaux et prévision : pas vus dans un test |
| L5F-115 | PARTIELLE | même règle que 294 | aucun cas « devis à deux options » trouvé |
| L5F-142 | NON FAITE ici | `LeadDetailPage` lit puis `loadFresh` relit. PROUVÉE sur la PR 1819 par un autre vérificateur (`taches-prouvees-pr1819.md`), pas par moi | la réunion des branches doit garder la garde de 1819 |
| L5F-286 | NON FAITE | `crm/devis_auto.py:159` inchangé, comme sur main | tout |
| L5F-182 | PARTIELLE | `LeadExpressModal.test.jsx:78-118` | « premier geste » : défaut 4 |
| L5F-183 | PROUVÉE | `LeadExpressModal.test.jsx:168,176` ; `draftCore.test.mjs:556` | commentaire périmé dans `LeadWorkspace.jsx::handleCreateSubmit` |
| L5F-185 | PARTIELLE | seuil de 8 chiffres testé sur la création courte | « Ouvrir » non branché : défaut 4 ; second formulaire à prouver |
| L5F-268 | NON FAITE | | tout |

### Écran

| Tâche | Verdict | Preuve ou clause manquante |
|---|---|---|
| L5F-215, 219, 222, 223, 224, 225, 227, 230, 231, 236, 259, 260, 261, 262, 263 | ATTEND L'ESSAI | code et tests conformes à la lecture ; contrôle E à faire |
| L5F-217 | ATTEND L'ESSAI | contact opposé traité dans le bandeau, Devis, envoi, questionnaire, visite et action ; `assemblage` vert une fois le défaut 1 corrigé |
| L5F-238 | ATTEND L'ESSAI | deux noms, nombre exact et curseur testés ; distance de 2 400 px à voir |
| L5F-258 | ATTEND L'ESSAI | aucune couleur écrite en dur dans les feuilles 92 à 97 ; contraste à mesurer |
| L5F-285 | ATTEND L'ESSAI | 0 px sur 9 ouvertures mesuré par l'auteur, pile locale seulement |
| L5F-232 | PROUVÉE | `providers/focusedRecordShortcuts.jsx:157` ; `LeadWorkspace.shortcuts.test.jsx`. Dépend du défaut 1 sous Windows ; dire la place (menu « ⋯ ») dans la PR |
| L5F-216 | PARTIELLE | défauts 5 et 6 |
| L5F-198 | PARTIELLE | défaut 3 |
| L5F-218 | PARTIELLE | `LeadDetailPage.jsx` ne passe ni `leadsQueue` ni `onNavigateLead` : pas de suivant/précédent en pleine page |
| L5F-226 | PARTIELLE | groupes figés et testés (`groupesFiche.test.js`) ; « changer le type ne déplace rien » à voir à l'écran |
| L5F-229 | PARTIELLE | défaut 7 ; onglet Devis non comparé (dit par l'auteur) |
| L5F-235 | PARTIELLE | défaut 8 ; `discussion-ouverte` non branché |
| L5F-243 | PARTIELLE | une taille en dur : `styles/lead/93-fiche-etapes.css:184` (`font-size: 12px`) ; mesure à faire |
| L5F-194, 220, 221 | PARTIELLES | dit par l'auteur : note déplacée de 67 px sur un lead à deux bandeaux (0 demandé), zone qui dépasse de 56 px, 3 zones de défilement (2 au plus) |
| L5F-233 | PARTIELLE | page écrite, pas de réponse du suivi |
| L5F-287 | PARTIELLE | journal corrigé ; recherche vide et plantage de la liste au téléphone non rejoués |
| L5F-197, 199, 228, 240, 241, 242, 244, 245 | PARTIELLES | annoncées en cours par l'auteur ; 197 a 4 tests, 199 un début |
| L5F-234 | NON FAITE | |
| L5F-239 | sans objet | remplacée par 280 |

## Défauts à corriger avant la PR

1. **Sous Windows, le menu « ⋯ » fait planter la fiche** (prouvé par exécution). `W/ReglageRaccourcis.jsx` et `W/reglageRaccourcis.js` ne diffèrent que par la casse. `MenuFiche.jsx:7` importe `./ReglageRaccourcis` sans extension : sur un disque qui ignore la casse, `.js` est choisi et le composant vaut `undefined` (« Element type is invalid… Check the render method of MenuFiche »). 20 tests rouges chez moi ; 155 sur 155 verts après `.jsx` ajouté à `MenuFiche.jsx:7` et `LeadWorkspace.shortcuts.test.jsx:11`. Linux (CI, production) ne devrait pas être touché. Correction sûre : renommer l'un des deux fichiers. Le même schéma existe déjà hors CRM (`EcartsDevis`/`ecartsDevis`, `Journal`/`journal`), non vérifié.
2. **CI rouge annoncée** : `scripts/check_duplicats_litteraux.py`, selon l'auteur (non rejoué) : `draftCore.js:56-65` = `reglesSections.js:68-77`, `:105-110` = `:100-105`, et 7 lignes copiées entre trois tests `useLeadDraft.*`.
3. **L5F-198** : le champ s'affiche « Facture d'hiver » (`reglesEnergie.js:26`), mais le bandeau « à corriger » le nomme « Facture mensuelle (MAD/mois) » (`fieldLabels.js:71`), comme le journal serveur (`activity.py:40`). Troisième nom : « Facture mensuelle déclarée (MAD) » (`SectionPro.jsx:180`).
4. **L5F-182 et 185** : `L/LeadsPage.jsx` (vers 632) ne passe à la création courte que `onClose` et `creer`. « Ouvrir » (doublon) et « Formulaire complet » n'apparaissent donc jamais, et « + Nouveau lead » ouvre toujours le formulaire complet (`BarreLeads.jsx:213`).
5. **L5F-216, lien mort** : « Relance non planifiée » vise `lf-relance-date` (`missingFields.js::chipsAComplete`), absent quand une étape de cadence est ouverte (`LeadWorkspace.jsx:593`, `SectionPipeline.jsx:207`).
6. **L5F-216, touche `d`** : `LeadWorkspace.jsx::focusedHandlers` prend le premier `.ap-trigger` de TOUT le document. Fiche ouverte par-dessus les cartes : c'est celui d'une carte derrière (`LeadCardArticle.jsx:124`). Par lecture seulement ; code antérieur à la branche. Chercher dans la fiche.
7. **L5F-229** : le chiffre « Devis » compte les devis actifs, le groupe « Devis et conception » compte tous les devis : deux nombres possibles sans explication.
8. **L5F-235** : un commercial lit « WhatsApp ouvert, mais pas noté au journal » : l'écriture passe par `logInteraction`, réservé aux responsables et administrateurs.
9. **L5F-280, chemins sans version** : `useEnvoiDevis.js:101` pose `relance_date` sans version ; protégé seulement si la fiche affichée connaît déjà une date, donc une date posée entre-temps par un collègue peut être écrasée. Aussi `CallLogPopover.jsx:162` et `PanneauScriptAppel.jsx:215` (suivi).
10. **Conflits avec main (5 fichiers)** : `crm/tests_scission_golden.py`, `docs/CODEMAP.md`, `docs/openapi-schema.yml`, `docs/plans/PLAN_AUDIT_TRANSVERSE.md`, `frontend/src/index.css`.
11. **Rouge admis par l'auteur** : `frontend/e2e/mobile.spec.js` MB6 (l. 421). Empreinte de CODEMAP à rafraîchir.

Contrôles sans défaut : aucun `prix_achat` affiché, aucun texte anglais, aucun nom d'étape nouveau en dur, aucune couleur en dur dans les feuilles de la fiche.
Hors périmètre : la branche contient les commits des lots serveur 2 et 3 et modifie huit tests de `L/` ; le rapport de l'auteur n'en déclare que deux. À dire dans la PR.

## Non couvert

- ERP d'essai, navigateur, mesures en pixels, contrastes : rien joué par moi.
- `node --test`, eslint, build, gardes `scripts/check_*`, tests serveur, Playwright : non joués. Les `e2e/acceptation/*` modifiés n'ont été joués par personne selon l'auteur.
- Lots serveur 2 et 3, présents dans la branche : non relus.
- L5F-142 de la PR 1819 : verdict d'un autre vérificateur, non refait.

## Facultatif

- Aide des raccourcis périmée : « Noter (bascule sur l'onglet Historique) ».
- Note à placeholder coupé, « Devis et conception » tronqué, bande vide d'environ 90 px en pleine page (dits par l'auteur).
