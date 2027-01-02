# L5 CRM — tâches prouvées, lot 3 « liste » et lot 3 « serveur » (second passage, 02/01/2027)

Vérificateur neuf, lecture seule : code et tests lus par `git show`, diffs, gardes sans base de données jouées sur des exports.
**Je n'ai joué aucun test Django, aucun test d'écran, aucun Playwright.** « PROUVÉE » = le code et le test lus tiennent toute la phrase « Fini quand » ; que ces tests passent vient des rapports des auteurs et reste à confirmer par la CI.

## Sha jugés (relus après `git fetch`, inchangés)

| Branche | Sha |
|---|---|
| `origin/main` | `e9e648d01f060981c66d48ba6f6e07085e7a3418` |
| LISTE `origin/claude/focused-ramanujan-syzdet` | `f1fef96eccfeeb9281d007454b09aa5c78d318ee` |
| SERVEUR `origin/l5-crm-fiche/lot-3-serveur` | `96e0f912403cd168e9d66c61b3a5ff30802669fd` |

La branche LISTE contient déjà le code de la fiche et le serveur jusqu'à `e814b21b6e`. Il lui manque `e7f920d3a1` (lenteurs) et `96e0f91240` (rapport).

## Défauts à corriger avant la PR

### Rouges certains (joués par moi)

1. **`check_routes_appelees` : rc=1** sur la branche LISTE. `/api/django/crm/leads/<>/devis-auto` n'a plus d'appelant. La cause est **L5F-157 elle-même** (commit `10f5e3c8ec`, qui retire `checkDevisAuto` de `src/api/crmApi.js`), et non la fiche comme l'écrit le rapport liste l. 31-35. La tâche dit « sans toucher à la route du serveur », la garde demande un appelant ou le retrait de la route : les deux ne tiennent pas ensemble. À trancher par le coordinateur.
2. **`check_api_shapes` : rc=1** sur LISTE. `features/crm/workspace/LeadWorkspace.opposition.test.jsx:27` : réponse de `getRelanceEtapesLead` écrite à la main ; importer `reponseContrat('crm', 'relance_etape_v2')`. Code de la fiche.
3. **`check_liste_page1` : rc=1** sur LISTE. `features/crm/workspace/useOppositionContact.js:37` lit la page 1 d'une liste paginée. Code de la fiche. Un commit ultérieur de la branche fiche, `e8ca58c487`, touche ce fichier (« lecture complète ») : je n'ai pas rejoué la garde dessus.
4. **`check_raisons_froid` : rc=1** sur SERVEUR seul, quatre libellés (`achete_ailleurs`, `injoignable`, `pas_maintenant_sans_date`, `trop_cher`) ; rc=0 sur LISTE. La PR serveur ne peut donc pas passer seule : la réunir à la liste, ou la faire passer après.
5. **Conflits de fusion** (`git merge-tree`) : main + serveur → `crm/tests_cad54_reattribution.py`, `docs/CODEMAP.md`, `docs/openapi-schema.yml` ; main + liste → `docs/CODEMAP.md`, `docs/openapi-schema.yml` ; liste + serveur → `docs/CODEMAP.md`.

### Comportement

6. **Signé → Froid, une fiche à la fois : l'écran propose un geste que le serveur refuse toujours.** `crm/fiche_ecritures.py:863-865` lève un 409 « Cette fiche est signée : elle ne passe pas au Froid… » (ce refus est aussi dans la branche LISTE). L'écran laisse choisir « Froid… » (`views/LeadCardTete.jsx:16-20`), fait confirmer « Ramener », fait choisir une raison, puis reçoit le refus. Le commercial est bien averti (`useGestesLead.js:217`), rien n'est perdu, mais il a fait trois gestes pour rien. Et `LeadsPage.gestes.test.jsx:1035-1060` (« la sortie de « Signé » vers le Froid ») tient pour réussi ce que le serveur refuse : test à remplacer par le refus.
7. **La même sortie passe par l'action de masse.** `crm/fiche_bulk.py:588-594` laisse aller de Signé au Froid et dés-accepte le devis ; le serveur et l'écran le veulent ainsi (rapport serveur, demande 1 ; `LeadsPage.gestes.test.jsx:560-590`). Une fiche cochée seule donne donc l'inverse de la même fiche déplacée à la main. Voulu d'après l'auteur : à faire confirmer par Reda.
8. **L5F-076, moitié écran absente** : le serveur sert `portee`, mais `pages/crm/KpiRelancesPanel.jsx` ne le lit pas (0 occurrence sur liste, fiche et main). Un commercial lit un chiffre sans savoir qu'il ne porte que sur ses leads.

### Déclarés par les auteurs, non rejoués par moi

9. `ChiffresDossier.test.jsx:169-173` : rouge (attend « 5,7 kWc », l'écran rend « 4,56 ou 5,7 kWc » depuis `fcb39ccc34`).
10. `check_frontend_query_params` : rouge (`LeadWorkspace.jsx:133` envoie `page` et `page_size` à `assignable-users/`, non déclarés). `e8ca58c487` de la fiche dit les retirer.
11. Playwright : 3 échecs (`leads-density.spec.js:206` deux fois, `:749`), liés d'après l'auteur à une base de plus de 50 leads ; `e2e/activities.spec.js:6` cherche un onglet disparu.
12. 2 cas de `test_ci_guards` rouges en local, dits antérieurs au lot ; `lint-imports` non joué côté liste.

### À accepter ou à noter dans la PR

13. Une exception ajoutée à une garde : `scripts/check_garde_contact.py`, `MessagePrepare.jsx::ouvrir`. Sa raison est vraie (`if (refus) return`, et le serveur refuse en 409).
14. L5F-047 : les deux reports de touche n'utilisent pas le service écrit pour eux (voir le tableau). Aucun effet visible aujourd'hui, mais deux copies à tenir.
15. L5F-156 : `StageMover` reste dans un commentaire, `styles/lead/30-board-lb.css:388`.
16. L5F-248, reste déclaré : des filtres et compteurs (`leads_selectors.py:793`, `cadence_selectors.py:609,715,858`, `cockpit_equipe.py:263`, `delegation.py:159`, `views_assistant.py:206`) ignorent le congé du responsable. Pendant ce congé, une fiche peut être comptée en retard et afficher 0 jour.
17. Défaut antérieur au lot, déclaré : « N villas identiques » affiche dans la fenêtre « Signé » la puissance d'une villa face au total du projet.

## Contrôles prioritaires

| Point | Résultat |
|---|---|
| Multi-société, droits | Tenus dans le code lu : `leads_visibles(user, company)`, 404 autre société, 400 hors bornes (`tests_cad54_reattribution.py`) |
| `prix_achat` servi | Aucun cas vu dans les diffs lus |
| Statuts des devis | Inchangés ; Signé → Froid refusé laisse devis et chantier intacts (`tests_sortie_signe_desaccepte.py:305-321`) |
| Migration `0169_libelles_raisons_de_parcage` | Libellés seulement ; `main` s'arrête à 0168 |
| Étapes | `check_stages` rc=0 sur LISTE |
| Captures `golden/` | Toutes nommées par un commit (`8d1d2aef4d`, `73cd71811d`, `2b4ddb4eed`, `27f12dad9e`, `299fc5a650`…) |
| Lectures GET qui écrivent | Aucune dans ce qui est ajouté |
| Tests affaiblis | Aucun `skip` ajouté côté serveur ; un `test.skip(telephone…)` dans `e2e/fiche-forme.spec.js` (fiche, motif écrit) ; `VX95ForgivenessKanbanArchive.test.mjs` retiré, remplacé (L5F-095). Les anciens tests Signé → Froid visent maintenant Relance, justifié par la demande 1 |
| Gardes, LISTE | rc=0 : `check_raisons_froid`, `check_version_en_vigueur`, `check_choices_declares`, `check_garde_contact`, `check_openapi_shapes`, `check_stages`. rc=1 : points 1 à 3 |

## Serveur, tâche par tâche

Chemins relatifs à `backend/django_core/apps/crm/`.

| Tâche | Verdict | Preuve ou manque |
|---|---|---|
| 002, 022, 023, 024, 030, 031, 032, 050 à 057, 071, 264, 289, 292 | PROUVÉES, non défaites | relues contre le premier verdict ; 031 a une assertion de plus ; 057 élargie à `models*.py`. 054 : `lint-imports` non joué par moi |
| 067 | PROUVÉE | `tests_bulk.py::test_les_gestes_passent_tous_par_la_meme_porte`, `tests_cad54…::test_la_route_ne_confie_que_les_fiches_cochees` |
| 072 | PROUVÉE | 18 noms retirés de `selectors.py`, aucun importeur restant |
| 198 | PROUVÉE | `tests_alea_chatter_champs_fiche.py::test_la_facture_porte_le_nom_de_l_ecran_selon_la_case` ; écran `workspace/libelleFacture.test.jsx:19-38` ; `check_choices_declares` rc=0 |
| 248 | PROUVÉE | `tests_alea_retard_unique.py`, dont congé et budget constant ; reste noté, défaut 16 |
| 265 | PROUVÉE | `tests_cad49…::test_trois_leads_deux_reportes_le_rappel_promis_ecarte`. La ligne pour la commerciale reste à écrire dans la PR |
| 267 | PROUVÉE | les +3 points pour « visite acceptée » n'y sont plus ; `tests_cad133_score_comportement.py::test_joint_la_meme_definition_que_le_cockpit_et_le_controle` |
| 277 | PROUVÉE | cause forcée par test, départage par identifiant ; les 20 passages ne tiennent qu'au rapport (l. 210) |
| 284 | PROUVÉE | serveur `retenu` + `stages.js:221` + `stages.devisRetenu.test.jsx` (liste, carte, fiche). **294 est prouvée par la même preuve** |
| 286 | PROUVÉE | `tests_devis_auto.py::test_l5f286_la_ville_de_rattachement_situe_le_lead` |
| 293 | PROUVÉE | `tests_acrm_pipeline_pondere.py::test_les_montants_lisent_le_devis_retenu` ; liste des totaux au rapport |
| 064 | ATTEND L'ESSAI | mesure locale seulement |
| 288 | ATTEND L'ESSAI | valeurs et budget prouvés ; durée sur l'ERP d'essai manquante |
| 076 | PARTIELLE | serveur prouvé (`tests_mry19…::test_chacun_voit_le_chiffre_de_sa_portee`) ; texte de l'écran absent, défaut 8 |
| 266 | PARTIELLE | absences servies ; remarques (SS33) inexistantes côté suivi |
| 035 | PARTIELLE | l'auteur la dit sans objet (PR 1752 déjà fusionnée) et propose un nouveau texte (rapport serveur, l. 196) : à accepter par le coordinateur |
| 036 | PARTIELLE | relevés faits dans le rapport (prochaine migration = 0170) ; texte proposé l. 197, à recopier par le coordinateur |
| 044 | PARTIELLE | `locataire` reste dans `views.py`, raison écrite en tête de `geo_views.py` ; texte proposé l. 198, à accepter |
| 047 | PARTIELLE | **travail restant, pas seulement un texte** : le service du suivi existe (`report_touche.py::reporter_depuis_la_fiche`, L5S-027, écrit pour ces deux chemins) et aucun code produit ne l'appelle, seul `tests_mry10_journal_rappel.py` ; `fiche_ecritures.py:656` et `:777` refont chacun l'appel à `reporter_prochaine_touche`. Le texte proposé l. 199 fermerait la tâche sans la faire |

Ajouts depuis le premier verdict, code et tests lus, tous tenus :

- refus Signé → Froid (`TestSigneVersFroidRefuse`) ;
- `lead_ids` et schéma de `leads/deleguer` (`test_une_fiche_hors_portee_refuse_tout_le_geste`) ;
- `?owner=` (`LeadListeParResponsableTests`) ;
- liste froide (`tests_mry30…`) ;
- annuler un passage au Froid (`tests_suivi_e19…`, trois tests ; **aucun appelant produit encore**, L5S-089) ;
- anciens libellés lisibles ;
- L5S-223 et L5S-225 (`tests_fg_features.py`) ;
- départage par `pk` (`ProchaineActiviteDepartageTests`) ;
- lectures de la fiche (`TestLecturesDeLaFicheLegeres`, 4 tests). La lenteur de 27 à 40 s de `compteurs/` n'est **pas reproduite** par l'auteur : rien ne prouve qu'elle est réglée.

## Liste, tâche par tâche

Chemins relatifs à `frontend/src/pages/crm/leads/`.

| Tâche | Verdict | Preuve ou manque |
|---|---|---|
| 085 | PROUVÉE | `stages.test.mjs` (un cas par filtre + complétude) |
| 086 | PROUVÉE | `crmSliceEditionPendantFetch.test.js` ; page en échec `:762` (titre lu) |
| 087, 088 | PROUVÉES | `LeadsPage.parcours.test.jsx:83-300` ; `:300-346` au titre |
| 089 | PROUVÉE | `views/ListView.rendu.test.jsx:90-330` |
| 090 | PROUVÉE | `LeadCard.rendu.test.jsx` ; `KanbanView.test.jsx:374-615` lu aux titres |
| 094, 095 | PROUVÉES | `parcours:645-871` (titres), `StockList.test.jsx` ; « rouge sous sabotage » = parole de l'auteur |
| 126, 127 | PROUVÉES | `vueATraiter.test.jsx:429-453`, `:230-293` ; `LeadsPage.serveurLent.test.jsx:465-490` |
| 129, 130 | PROUVÉES | `LeadsPage.retourTelephone.test.jsx:95-330`, en 390 × 844 simulé |
| 144, 145, 146, 148, 153 | PROUVÉES | déjà sur `main` : les modules existent et sont branchés ; 148 : un seul registre, `colonnesLeads.js`, anciens choix relus (`useColonnesTableau.js:38-41`) |
| 147 | PROUVÉE | `LeadsPage.jsx` 598 lignes (600 au plus) |
| 149, 152 | PROUVÉES | modules branchés ; réserve : leurs parcours Playwright doivent être verts dans la CI (défaut 11) |
| 150 | PROUVÉE | `ListView.jsx` 413 lignes (450 au plus) |
| 154, 155 | PROUVÉES | `stages.test.mjs`, `SigneDialogEntreprise.test.jsx` |
| 157 | PROUVÉE | plus aucun `checkDevisAuto` ; build vert = parole de l'auteur ; **entraîne le défaut 1** |
| 160 | PROUVÉE | `parcours:418-447`, `:1252-1265` |
| 182, 183, 184, 185 | PROUVÉES | `LeadExpressModal.test.jsx:77-213`, `parcours:365-416, 1175-1250`, `draftCore.test.mjs:555-565` |
| 189 | PROUVÉE | `ListView.rendu:1297-1334`, `LeadCard.rendu:399` |
| 205 | PROUVÉE | cinq commits (`200711d3b4` à `fc747dd464`) |
| 159 | PROUVÉE | 26 requêtes pour 20, mais « l'écart et sa cause sont écrits » ; à confirmer sur l'ERP d'essai |
| 111, 115, 121, 125, 128, 161, 163, 165, 168, 169, 175, 176, 177, 180, 186, 187, 247, 249, 251 à 256 | ATTENDENT L'ESSAI | code et tests faits ; voir « À jouer » |
| 156 | PARTIELLE | commentaire `StageMover` en CSS |
| 158 | PARTIELLE | compte administrateur seul ; trois passages par rôle manquent |
| 167 | PARTIELLE | première ligne à 267 px pour 225 ; texte amendé à accepter par Reda |
| 170 | PARTIELLE | « · Rappeler » coupé (65 → 26 px) : « se lit sans survol » n'est pas tenu partout |
| 171 | PARTIELLE | 15 et 12 lignes pour 16 et 13 |
| 178 | PARTIELLE | 4 et 3 cartes pour 5 |
| 179 | PARTIELLE | 5 leads pour 8 |
| 188 | PARTIELLE | « Par étape », plus de 50 leads : la première carte descend (267 → 517 px) |
| 143 | NON FAITE | aucune mesure |
| 270 | NON FAITE | déclarée périmée (`TACHES.md:1508`) : à fermer par le coordinateur |
| 151, 164, 166, 172, 173, 174, 181, 250, 300 | déjà cochées | non rejugées |

## À jouer à l'écran, par tâche

Tailles : 1440 × 900, 1366 × 768, téléphone 390 × 844. L'auteur dit ces contrôles « tenus » sur 62 leads inventés ; une autre personne doit les refaire.

- **064** : cinq recherches sur environ 1 500 leads ; temps du serveur 300 ms au plus.
- **288** : temps de `motifs-perte/`, `tags/`, `canaux/` sur l'ERP d'essai.
- **111** : changer une étape en bas de liste : 0 appel à `GET /crm/leads/`, même position. Refaire avec plus de 25 leads cochés (là, toute la liste est relue, voulu).
- **115** : ouvrir un devis à deux options : le montant est celui montré au client, partout.
- **121** : au doigt et au clavier, « ⋯ » → « Déplacer vers… » → étape → « Annuler ». Depuis « Signé », pas d'« Annuler » (décision du 08/10/2026). Essayer aussi « Froid… » depuis « Signé » (défaut 6).
- **125** : ouvrir le 40e lead, revenir : même ligne, même position.
- **128** : vue vide : 20 captures en 10 s, jamais « aucun lead » pendant le chargement.
- **161** : relevé réseau à l'ouverture : résumé d'attention et identité, une fois chacun.
- **163** : additionner En retard + Aujourd'hui + Rien de prévu + Plus tard = À traiter ; changer de vue, les nombres restent. Dire dans la PR la place de « Rappels », « Chauds », « Touche due », « ≥ 7 tentatives ».
- **165** : bandeaux et états de « À traiter » face à la maquette.
- **168** : Saisie express, Importer, Exporter, Doublons, Plein écran : souris, clavier, doigt ; rien n'est recouvert.
- **169** : neuf colonnes, 0 défilement latéral, menu ouvert et réduit ; « Jamais » ; premier clic sur Score = meilleurs d'abord.
- **175** : sommes des colonnes = À traiter ; déposer une carte sur une bande étroite.
- **176** : noms de 28 caractères, rien de coupé ; dire dans la PR où vont montant, score, ancienneté.
- **177** : glisser une carte, puis annuler.
- **180** : au téléphone, toucher la recherche et taper trois lettres aussitôt ; texte de 16 px.
- **186** : script de contraste sur les trois écrans ; montrer le contour de la recherche à Reda.
- **187** : un seul bouton plein ; couleurs vives mesurées sous 2,44 %.
- **247** : environ 1 530 leads : premiers groupes en 1 s, page 20 comprise.
- **249, 251, 252, 254, 255** : traits de tentatives, rond du responsable, traits d'étape, état du devis, titres de groupe, face à la maquette.
- **253** : message « Passée de … à … », 10 s, au téléphone, sans rien couvrir ; sur liste, tableau et fiche.
- **256** : une carte par groupe, une ombre ; titre « En retard · N » avec les fiches masquées et « Tout montrer ».
- **Compteurs** : pendant l'essai, relever la durée de `leads/compteurs/` dans le journal du serveur.

## Non couvert

- Aucun test, build, film ni Playwright joué par moi ; `lint-imports`, `makemigrations --check` et `check_frontend_query_params` non plus.
- Les fichiers de la fiche, réunis dans LISTE, n'ont été lus que lorsqu'ils touchent une tâche jugée. 191, 234, 238, 246 non jugées.
- Tests lus aux titres seulement : signalés dans les tableaux. Le détail de L5F-144, 145, 146, 149, 152, 153 n'a pas été comparé ligne à ligne avec l'avant.
- Aucun essai sur l'ERP d'essai ni sur téléphone réel ; Safari non joué.

## OPTIONNEL

- `DoublonsPanel.jsx:130` montre le téléphone brut, avec un emoji, au lieu du format marocain.
- Nom et prénom encore composés à la main dans huit endroits (`LeadExpressModal.jsx:97,298`, `ParrainagePage.jsx:143`, `BandeauFiche.jsx:46`…), même ordre.
- `signes.test.jsx` écrit « six paires », le code a cinq teintes.
- Rapport liste : « le serveur ne sert pas la puissance par option » est périmé (`comparaison_options.*.kwc`, `ventes/serializers.py:960`).
- `useLecturesAnnexes.js` appelle `getAssignableUsers()` sans page.
