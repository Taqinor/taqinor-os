# Fiche du lead — tâches prouvées, deuxième passage

**Sha jugé : `c48502f44906572543cdfe968c5e9412cc75de6b`** (`origin/l5-crm-fiche/fiche`, 01/01/2027 23:30 UTC ; tête distante relue le 02/01 : inchangée). Premier passage : `e5c944ffd0`.
Périmètre : la fiche (écran, moteur, rangement). La liste et le serveur sont à l'autre vérificateur. L5F-142, déjà cochée, n'est pas rejugée.

Abréviations : W/ = `frontend/src/features/crm/workspace/` ; L/ = `frontend/src/pages/crm/leads/` ; CSS/ = `frontend/src/styles/lead/`.
ATTEND L'ESSAI = code et tests lus et bons, mais une clause « ERP d'essai », « mesuré » ou « contrôle E » ne se prouve pas par lecture.

## Ce que j'ai joué moi-même
| Contrôle | Résultat |
|---|---|
| Tests d'écran de `W/`, essai 1 | 1 252 tests, 1 244 verts, 8 rouges (plus des fichiers non chargés : il manquait des fichiers à mon export) |
| Fichiers rouges de l'essai 1 + `L/`, essai 2 | 1 126 tests, 1 101 verts, 25 rouges |
| Les 6 fichiers encore rouges, essai 3 (limite 120 s au lieu de 20, fuseau UTC) | 128 sur 128 verts. Les rouges de l'essai 2 tenaient à la durée ou à l'heure de mon poste, pas au code |
| `node --test` (`W/`, `features/crm`) | 239 tests, 238 verts ; le rouge venait de `STAGES.py` absent de mon export ; fichier ajouté, `stages.test.mjs` 84 sur 84 |
| `check_duplicats_litteraux.py` | OK, 128 blocs, tous dans la base de dette |
| `check_choices_declares.py` | OK, 90 listes alignées |
| `check_routes_appelees.py` | **ROUGE** : `/api/django/crm/leads/<>/devis-auto` sans appelant |
| `check_forme_code.py` | non jugé (exige un clone git) |
| `vite build` | non jugé : mon build sort en erreur sur deux modules hors CRM (`calepinage/commun/EcartsDevis`, `stock/ecrans/mouvements/Journal`), deux fichiers de même nom à la casse près, confondus sous Windows. L'auteur annonce un build à 0 |

Aucun test serveur, aucun test Playwright et pas d'eslint joués par moi. Les `node_modules` utilisés sont plus anciens que le `package.json` de la branche.

## Tâche par tâche
| Tâche | Verdict | Preuve | Clause manquante ou réserve |
|---|---|---|---|
| 115 | ATTEND L'ESSAI | `frontend/src/features/crm/stages.test.mjs:689-696` | Le test écrit lui-même « NON vérifié sur l'ERP d'essai » |
| 136, 138, 139, 141, 183, 237, 294, 297 | PROUVÉE | Différences relues, aucune attente affaiblie | Rien ne les a défaites |
| 137 | ATTEND L'ESSAI | moteur et tests `W/useLeadDraft.*` | Lead 2312 |
| 140 | ATTEND L'ESSAI | idem | Navigateur, réseau coupé |
| 182 | PROUVÉE | `L/LeadExpressModal.jsx::valider` ; `LeadExpressModal.test.jsx:78,86,94,107,152` | |
| 184 | PROUVÉE | `L/LeadsPage.parcours.test.jsx:390,397,404,1191` | Voir défaut 9 (e2e) |
| 185 | PROUVÉE | `LeadExpressModal.test.jsx:194,213` ; `LeadsPage.parcours.test.jsx` vers 1232 ; `W/sections/SectionsRender.test.jsx` | |
| 194 | ATTEND L'ESSAI | `frontend/e2e/fiche-forme.spec.js`, cas « doublon probable » (image par image, un lead) | 0 px sur 3 leads |
| 197 | ATTEND L'ESSAI | `W/SectionsPane.leadChange.test.jsx:131,142,149,158` | Les repères n'existent plus que dans le formulaire de création (`W/LeadWorkspace.jsx:552`) : la clause « trois leads » ne s'applique plus à la fiche, à écrire dans la PR |
| 198 | PROUVÉE | `W/fieldLabels.js:395-398` ; `W/libelleFacture.test.jsx` ; garde des listes verte | « Fini quand » tenu. Écart avec le titre : le journal écrit « Facture Été » et « Facture Hiver » (`crm/activity.py:41,418`), l'écran « Facture d'été », « Facture d'hiver » |
| 199 | ATTEND L'ESSAI | `W/LeadWorkspace.skeleton.test.jsx:36,56,70,84` | 0,3 s chronométrées |
| 200, 201, 202, 203, 213, 214, 232 | PROUVÉE | Différences relues | 202 : `SectionPompage.jsx` a toujours 407 lignes. 213 : l'accord de la session suivi n'est écrit nulle part |
| 204 | PROUVÉE, sous réserve | `W/reglesSections.js`, `champsLead.js` ; garde des doublons et `node --test` verts | Contrôle R : build et `leads.spec.js` verts selon l'auteur seulement |
| 205 | PROUVÉE, sous réserve | Cinq commits, un par composant : 200711d3b4, 284d3f2b9d, d7c3883059, bd1f928eb9, fc747dd464 | Même réserve |
| 206 | PROUVÉE | | `CadenceFrise.jsx` retouché APRÈS le déplacement (+4/−2, prop `sansGestes`, 9c2295722e), pour une tâche d'écran |
| 207 | PARTIELLE (minime) | Action et dialogue retirés | `toiture-3d` encore dans deux tests (`W/IdentityRail.test.jsx:214`, `W/LeadWorkspace.toiture3d.test.jsx:23,50`) et un commentaire (`frontend/e2e/calepinage-parite-crm.spec.js:3`) |
| 208 | PARTIELLE (minime) | Autres noms à 0 | `sectionCoeurKeys` dans le commentaire de `W/draftCore.exports.test.mjs:11` |
| 209 | PARTIELLE | `patchServer`, `localComposer`, `localWa` : 0 | Commentaires `LeadForm` restants : `L/LeadDetailPage.jsx:23`, `W/LeadWorkspace.jsx:63`, `W/DevisTab.jsx:50`, `W/validationCreation.js:6`, `W/AppointmentBooker.jsx:274` |
| 210 | **NON FAITE** | `W/TimelineTab.jsx:300,475` ne lit pas `useCanaux` | Tout ; l'auteur dit que le serveur refuse le canal |
| 211 | PARTIELLE | | Deux `SEGMENTS_PRO` (`W/reglesSections.js:27`, `features/crm/relances/appelGuidance.js:42`) et la liste recopiée (`W/sections/SectionEnergie.jsx:55`) |
| 212 | ATTEND L'ESSAI | Un seul `useDuplicateCheck` | Journal réseau |
| 215, 217, 219 | ATTEND L'ESSAI | `W/LeadWorkspace.assemblage.test.jsx` | Contrôle E ; 217 au téléphone |
| 216 | ATTEND L'ESSAI | `W/LeadWorkspace.uneSeulePlace.test.jsx` | Contrôle E |
| 218 | PARTIELLE | Flèches et rang testés dans la fenêtre ; frappe enregistrée avant de changer | En pleine page : `L/LeadDetailPage.jsx:141-149` ne passe ni `leadsQueue` ni `onNavigateLead`, donc pas de flèches |
| 220, 221 | ATTEND L'ESSAI | `fiche-forme.spec.js` | Gestes sur 3 leads ; 2 zones de défilement au plus avec DEUX bandeaux |
| 222, 223, 224, 262 | ATTEND L'ESSAI | `W/TimelineTab.fil.test.jsx`, `W/RondCanal.test.jsx` | Contrôle E ; arabe à l'écran |
| 225 | ATTEND L'ESSAI | `W/BlocEnergie.test.jsx:27-98` | Contrôle E |
| 226 | ATTEND L'ESSAI | `W/groupesFiche.test.js` : 0 champ perdu, 0 en double, 4 types | « Changer le type ne déplace rien au-dessus » |
| 227 | ATTEND L'ESSAI | `W/ManqueDevis.test.jsx:47,54` | Contrôle E |
| 228 | PARTIELLE | `W/useAspectVide.js` | Les champs date gardent l'aspect du navigateur (dit dans son en-tête) : pas « un seul aspect » |
| 229 | PARTIELLE | `W/ChiffresDossier.test.jsx:42,52,113` | La pastille de puissance diffère sans explication pendant un recalcul, et après un devis accepté suivi d'un brouillon (défaut 1) |
| 230, 231 | ATTEND L'ESSAI | `W/StageControl.parcours.test.jsx`, `StageControl.gestes.test.jsx` | Contrôle E, 1 s |
| 233 | PARTIELLE | `docs/audits/l5-crm-fiche/lots/ANALYSE-APPEL-GUIDE.md` | « Réponse de la session suivi : pas encore reçue » |
| 234 | **NON FAITE** | `features/crm/CallLogPopover.jsx:150-178` | Jusqu'à trois requêtes au lieu d'une ; chrono avant/après |
| 235, 259 | ATTEND L'ESSAI | `W/MessagePrepare.test.jsx:48,56,88` ; `W/PanneauAction.test.jsx` | Contrôle E |
| 236, 238 | ATTEND L'ESSAI | `W/LeadWorkspace.etatEnregistrement.test.jsx:27-71` ; `BandeauChampsFaux` | 0,1 s ; curseur à 2 400 px |
| 239 | sans objet | | Remplacée par 280 |
| 240, 241 | ATTEND L'ESSAI | `W/CorpsFiche.jsx`, `W/BarrePouce.jsx` | Contrôle E au téléphone |
| 242 | ATTEND L'ESSAI | `fiche-forme.spec.js`, 390 et 1024 | Le test ne mesure que la HAUTEUR, groupes fermés |
| 243 | PARTIELLE | | Tailles et graisses fixes restantes (défaut 8) |
| 244 | PARTIELLE | Contraste 4,5 mesuré en e2e, clair et sombre | Part de couleurs vives et contour 3:1 de la note : mesurés nulle part |
| 245 | ATTEND L'ESSAI | Bandeaux tardifs sans saut (e2e) | Film sur 3 leads ; animations réduites = 0 |
| 258, 260, 261, 263 | ATTEND L'ESSAI | `W/ChiffresDossier.test.jsx`, `W/TableFiche.test.jsx`, `W/groupesFiche.test.js:62-80` | Contrôle E ; 260 : rejouer le défaut 1 |
| 268 | **NON FAITE** | `features/crm/lienSuivi.js` importé par son seul test | Rien n'est branché dans la fiche |
| 269 | **NON FAITE** | Aucun code | Tout |
| 280 | ATTEND L'ESSAI | `W/useLeadDraft.conflitVersion.test.jsx`, `W/LeadWorkspace.conflitVersion.test.jsx` | « Deux onglets, même champ » |
| 284 | PARTIELLE | `crm/devis_retenu.py::devis_retenu` ; `stages.devisRetenu.test.jsx` ; `tests_ntcrm4_forecast_entry.py:48-64` ; `tests_refine.py:326` (tests serveur lus, non joués) | Montant, statut et référence sont bons. « Un seul endroit porte la règle » ne l'est pas : la pastille lit le devis le plus récent (défaut 1) |
| 285 | ATTEND L'ESSAI | | 9 ouvertures à 390×844 |
| 286 | PROUVÉE | `devis_auto.py:159-170` ; `tests_devis_auto.py:419` (lu) ; `W/missingFields.test.mjs` | |
| 287 | PARTIELLE | Journal : corrigé (4577fb87, 2cbb01a0) | Recherche sans résultat et plantage au téléphone : ni reproduits ni écartés par écrit |

## Défauts à corriger avant la PR
1. **La pastille de puissance suit le devis le plus récent, pas le devis accepté.** `ventes/selectors_calepinage.py::conception_pour_lead` sert `devis` = dernier par date ; `W/lectureConception.js:34-59` en tire le texte. Lead signé avec un brouillon postérieur : la pastille du groupe « Devis et conception » dit « <kWc du brouillon> devisés », infobulle « pas encore accepté », à côté du montant et du statut du devis ACCEPTÉ. Jumeau oublié de L5F-284 ; déjà sur main. De plus, pendant un recalcul, la pastille garde l'ancien chiffre sans le dire : `useConceptionEnRecalcul` n'est lu par aucun composant. Établi par lecture, pas rejoué à l'écran.
2. **« Ne plus contacter » en un clic, sans confirmation ni « Annuler »**, par la case `W/sections/SectionPipeline.jsx:439-440`. Le menu ⋯ a les deux (`useOppositionContact`) : le jumeau de la case n'a pas été corrigé (essai 2, N5).
3. **Deux écritures de la fiche sans `lock_version`** : `features/crm/CallLogPopover.jsx:162` et `features/crm/relances/PanneauScriptAppel.jsx:215`. Sans version, le serveur écrit sans comparer (`core/verrou_optimiste.py`, « ABSENTE → comportement d'avant ») : la modification d'un collègue peut être écrasée en silence.
4. **Garde de CI rouge** : `check_routes_appelees.py` (joué) ; `/crm/leads/<>/devis-auto` n'a plus d'appelant depuis le retrait de `checkDevisAuto`.
5. Flèches absentes en pleine page (218).
6. Non livrés : canaux du journal (210), journal en un envoi (234), lien du suivi et sa file (268, 269).
7. Après la levée de « ne plus contacter », la relance prévue n'est pas remise (dit par l'auteur, non vérifié par moi).
8. Tailles et graisses fixes (243) : `CSS/102-fiche-etapes.css:184`, `29-workspace-lw.css:560,697,1316,1334,1337,1349,1361,1398` (graisses : `660,698,1321,1504`), `14-chatter.css:41-201`, `15-call-log-popover.css:20-73`, `04-badge-devis-contextrail.css:13-39`, et 12 `font-medium` dans `W/`.
9. Annoncés rouges par l'auteur, non rejoués : `check_forme_code` (`cadence_reponses.py`, +4 lignes) et `e2e/leads-board.spec.js:34` (LB33, budget de temps, depuis 184).

### Puissance de la fenêtre « Signé » (essai 2, N1)
**Corrigée dans le code** par a87cc6ddd0 : `L/signeOptions.js::optionsDetail` calcule la puissance de chaque option (`kwcPanneauxOption`), et `L/SigneDialogEntreprise.test.jsx` attend 5,68 et 10,65 kWc. f960f7427a : après signature, l'option acceptée commande le chiffre de la fiche.
Réserve : la fenêtre compte les lignes du DEVIS, la fiche lit la CONCEPTION. Les deux peuvent encore différer si le devis ne suit plus la conception : à comparer à l'écran.

### Recherché et non trouvé
Aucun test affaibli : `hautUnePiece` et `zonesDefilement` (lecture des feuilles de style) sont remplacés par des mesures dans le navigateur, plus exigeantes. Aucun prix d'achat ni marge affiché, aucun texte d'écran en anglais, aucun nom d'étape écrit en dur dans ce que j'ai lu.

## À jouer à l'écran, par tâche
- **Contrôle E** (creux, moyen, professionnel ; 1440×900, 1366×768, 390×844, puis 1440 menu ERP ouvert ; à côté de la maquette v5) : 215, 216, 219, 222, 223, 225, 227, 228, 230, 231, 235, 236, 240, 241, 258 à 263.
- **115** : devis à deux options ; le montant de la liste, du kanban et de la fiche est le total montré au client.
- **229, 260, 284** : lead signé puis brouillon plus récent d'une autre taille : lire la pastille à côté des chiffres. Changer la facture : la pastille dit-elle le recalcul ? Fenêtre « Signé » contre fiche.
- **137** : lead 2312, un refus puis un seul envoi. **140** : réseau coupé 60 s, 5 requêtes au plus, un seul message.
- **194, 285** : déplacement de la note, 0 px : 3 leads sur ordinateur, dont un à deux bandeaux ; 9 ouvertures à 390×844.
- **197** : formulaire de création, un clic sur chaque repère. **199** : 0,3 s au plus, ordinateur et téléphone.
- **212** : journal réseau, un seul `check-duplicates`, même nombre sur les deux boutons.
- **217** : lead opposé, ordinateur et téléphone : mots lisibles, aucun bouton WhatsApp.
- **218** : de la liste à la pleine page : flèches et rang ; lien collé : pas de flèches.
- **220, 221** : 1 clic puis écrire, Ctrl+Entrée, dictée, pièce jointe ; note visible en saisissant les 10 champs ; lead à deux bandeaux : 2 zones au plus.
- **224** : note arabe de trois lignes et plus, numéros non inversés. **226** : changer le type, rien ne bouge au-dessus.
- **236** : « Modifié » en 0,1 s. **238** : 1 clic, curseur dans un champ 2 400 px plus loin.
- **241, 242** : clavier ouvert, champ visible ; largeur ET hauteur des cibles à 390 et 1024, groupes ouverts.
- **244** : part de couleurs vives, contour de la note. **245** : film sur 3 leads, puis animations réduites.
- **280** : deux onglets, même champ.

## Non couvert
- Aucun navigateur, aucun ERP d'essai, aucun test serveur, aucun build concluant.
- Les écritures sans version de la LISTE (`L/useGestesLead.js`, `useActionsMasse.js`) : vues, laissées à l'autre vérificateur.
- Les défauts de l'essai 2 sont jugés sur le code et les tests seulement ; l'essai 3 doit les confirmer.
- Chiffres de l'auteur, non vérifiés : suite d'écran 20 354 verts, 1 rouge corrigé et non rejoué en entier ; Playwright 75 verts, 2 rouges, 2 sautés.

## OPTIONNEL (style, durcissement)
- Couleurs en dur déjà sur main : `W/sections/VilleCheckDialog.jsx:116,121`, `L/LeadDetailPage.jsx:136`.
- Replis en dur dans `CSS/15-call-log-popover.css:22-80` (et `color: #fff` ligne 80) et `14-chatter.css:42,48`.
- `W/sections/SectionPipeline.cad48.test.jsx:89` lit le jour de la machine : il peut tomber autour de minuit selon le fuseau du poste ; l'écran est juste.
- `W/draftCore.js` garde 816 lignes et réexporte les règles sorties par 204.
