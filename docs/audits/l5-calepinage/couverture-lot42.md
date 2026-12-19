# Couverture clause par clause — lot 42 (`lot42/serveur-divers`)

Dix-neuf tâches trouvées déjà construites. Pour chacune : chaque clause du « fini quand » et du Given / When / Then, le test nommé qui l'exerce, ou le geste à faire à l'écran, ou « NON COUVERTE ».

Méthode : quatre relecteurs ont lu la ligne entière de chaque tâche et le corps des tests ; les tests manquants ont été écrits dans les modules de test existants, chacun avec son mutant joué (code cassé, rouge vu, code rétabli) ; puis TOUS les tests nommés ont été rejoués d'un coup le 18/12/2026 :

- serveur : `python manage.py test <41 modules> apps.ventes.tests.test_quote_engine --noinput --keepdb -v 2` ⇒ « Ran 972 tests in 317.367s — OK » ;
- garde des refus : `python -m unittest scripts.tests.test_check_calepinage_refus_clairs -v` ⇒ « Ran 6 tests — OK » ; `python scripts/check_calepinage_refus_clairs.py` ⇒ « OK — 356 source(s) lue(s) … 17 dette(s) gelée(s) » ;
- écran : `npx vitest run <16 fichiers>` ⇒ « Test Files 16 passed (16) — Tests 531 passed (531) » ; `node --test` sur 8 fichiers `.test.mjs` ⇒ « # fail 0 » partout.

Limites dites : aucune clause n'a été vue à l'écran ni sur un PDF réel dans cette session (pas de pile montée ici pour cela) ; la base de test est construite sans rejouer les migrations ; rien n'est coché dans le plan.

Verdicts des clauses : TEST = couverte par le test nommé ; ÉCRAN = à voir à l'écran, geste donné ; NON COUVERTE ; FAUSSE ? = le code contredit la clause. `B/` et `BDC/` = `backend/django_core/` ; dans les tableaux d'ACAL1233, 1227, 1228, 1234 et 1244, les chemins de test partent de `backend/django_core/`.

## Bilan par tâche

| Tâche | Verdict |
|---|---|
| ACAL1229 | **attend l'écran** — gestes : n° 1 (révision d'environ 25 s) et n° 4 (second clic sans V3). |
| ACAL1236 | **cochable par tests**. |
| ACAL1233 | **attend l'écran** — geste : n° 3 (fuseau de la société). Écart possible à juger à l'écran : l'heure s'affiche dans le fuseau du navigateur, pas dans celui de la société. |
| ACAL1245 | **attend l'écran** — geste : n° 5 (rôle sans droit CRM, lead 119). |
| ACAL1227 | **défaut de ligne** — la clause n° 1 (aperçu / brouillon : la ligne s'affiche et aucun chiffre ne change) est caduque : depuis ACAL1230 / D-CIQ-28, l'été déclaré est lu sur l'aperçu et le brouillon, et un test affirme l'inverse de la clause. L'alerte ne vit plus que pour un devis envoyé dont l'étude a été rangée avant, cas couvert. La ligne est à amender avant de cocher. |
| ACAL1228 | **cochable par tests** (la trace « corrigé après envoi » n'est testée que sur un devis résidentiel). |
| ACAL1234 | **cochable par tests**. |
| ACAL1244 | **cochable par tests** (le questionnaire est testé en unitaire, pas par le formulaire public). |
| ACAL1237 | **cochable par tests**. |
| ACAL1263 | **cochable par tests**. |
| ACAL2054 | **défaut de ligne** — la clause n° 9 « (seule écriture, `update_fields`) » est fausse : sur `inchange`, le code relève le niveau, puis rafraîchit les études et écrit une trace à l'historique (voulu par ACAL1709 et D-ACAL-262, épinglé par un test). Le reste est couvert par tests ; l'écran (PA2.3) reste la preuve en direct. |
| ACAL2063 | **cochable par tests** ; les PDF des devis 75, 125 et 412 restent la preuve en direct. |
| ACAL1217 | **défaut de ligne** — la clause n° 7 « envoyé : identique à avant la tâche » n'est plus vraie pour un envoyé dont l'étude est vide : il imprime le texte corrigé, voulu par D-ACAL-181 et épinglé par deux tests. La ligne est à amender. |
| ACAL2085 | **attend la mesure sur la pile** — aucun test n'affirme « moins de 2 s » (un test de temps serait instable en CI, non écrit). Mesuré dans cette session sur le jeu du test, 25 lignes conçues à deux options : 0,5 s la page, 22 requêtes. Le budget de requêtes, lui, est testé. |
| ACAL2084 | **cochable par tests**. |
| ACAL1239 | **cochable par tests**, « non reproduit » (le jumeau `_depuis_devis` cité par la ligne n'existe plus). |
| ACAL1238 | **cochable par tests** (la ligne annonce un appelant, il y en a deux ; les deux sont maintenant testés). |
| ACAL1260 | **défaut** — la clause « Plaque : puissance (kW) = 5,5 » et sa provenance « tiré des CV du lead » ne sont pas tenues : le code n'écrit volontairement rien dans ce champ (`entreesPompageLead.js`, commentaire ACAL1260 ; choix du commit d0bfd5193c). Aucune décision ne le justifie dans `docs/audits/decisions.yml` ni dans `docs/claude-memory/` ; la plus proche, D-AGM-1, fixe le calcul du kW, pas le champ vide. Les deux « assertions existantes » citées par la ligne n'ont jamais existé. À trancher : écrire le kW, ou réécrire la ligne. |
| ACAL2062 | **attend l'écran** (n° 18) **et reste incomplète** : le refus « dessin trop grand » (n° 7) n'existe pas encore, il dépend d'ACAL1749. |

## ACAL1229 — délai de 120 s pour la révision
| # | Clause (citation courte, mot pour mot) | Verdict | Test nommé ou geste | Assertion qui la porte / remarque |
|---|---|---|---|---|
| 1 | « une révision de 25 s ne finit plus en « La révision a échoué — réessayez » alors que la V2 existe » | ÉCRAN | Pile chargée (rejeu R1-20) : liste des devis, « Réviser » sur un devis dont la révision prend environ 25 s ⇒ la V2 s'ouvre (`/ventes/devis/nouveau?edit=<id V2>`), aucun toast d'échec. | Le délai est porté par la ligne 2 (code `frontend/src/api/ventesApi.js:162` `{ timeout: 120000 }`). |
| 2 | « l'appel attend jusqu'à 120 s » | TEST | `frontend/src/api/ventesApi.acceptation.test.js::« ACAL1229 — R5A-N1 : reviserDevis attend jusqu'à 120 s … »` | `expect(config.timeout).toBe(120000)` sur la config réellement passée à axios simulé. Sortie : `✓ … > ACAL1229 — R5A-N1 : reviserDevis attend jusqu'à 120 s …`. Le 2e cas (`describe 'ACAL1229 — le délai…'`, `toBeGreaterThanOrEqual(120000)`) est redondant, plus faible ; sortie `✓ … reviserDevis attend jusqu'à 120 s (au moins 120 000 ms …) 0ms`. |
| 3 | « et ouvre la V2 » | TEST | `frontend/src/features/ventes/reviserDevis.test.jsx::« succès {id: 99} → toast.success puis navigate('/ventes/devis/nouveau?edit=99') »` | `expect(navigate).toHaveBeenCalledWith('/ventes/devis/nouveau?edit=99')`. Fichier vert (14 fichiers passés). |
| 4 | « aucun second clic ne crée de V3 » | ÉCRAN | Même geste : après l'ouverture de la V2, revenir à la liste, re-cliquer « Réviser » sur la V1 ⇒ refus « déjà remplacé par … » avec « Ouvrir <réf V2> », aucune V3 dans la liste. | Côté écran, seul le chemin du refus est testé : `reviserDevis.test.jsx::« R5A-N1 — un refus qui nomme la version déjà créée … »`. Le refus lui-même vient du serveur, pas de ce changement. |
| 5 | « Persistance : n/a — délai d'appel » | n/a | — | — |
| 6 | « `features/ventes/reviserDevis.test.jsx`, `features/calepinage/BoutonDevis.test.jsx` … restent verts » | TEST | les deux fichiers | Exécutés dans le lot vitest : 14/14 fichiers passés. |

Remarque : le « test rouge d'abord » annoncé dans `reviserDevis.test.jsx` se trouve en fait dans `api/ventesApi.acceptation.test.js` (même assertion, autre module).

Verdict : **attend l'écran** — gestes : n° 1 (révision d'environ 25 s) et n° 4 (second clic sans V3).

Sortie du rejeu (tests nommés ci-dessus) :

```
✓ src/api/ventesApi.acceptation.test.js > budgets et toasts des appels de révision, d’aperçu WhatsApp et d’émission > ACAL1229 — R5A-N1 : reviserDevis attend jusqu’à 120 s (≥ 60 s : la révision recompose les lignes, le défaut de 2
✓ src/api/ventesApi.acceptation.test.js > ACAL1229 — le délai de la révision est celui du texte > reviserDevis attend jusqu’à 120 s (au moins 120 000 ms, la révision recompose les lignes)
```

## ACAL1236 — sonder l'état du PDF après un sondage manqué
| # | Clause | Verdict | Test nommé ou geste | Assertion / remarque |
|---|---|---|---|---|
| 1 | « un 502 isolé pendant la génération ne laisse plus le dialogue PDF attendre pour toujours » | TEST | `frontend/src/pages/ventes/DevisListEnvoiPdf.test.jsx::« ACAL1236 — un 502 puis l'état « prêt » : le PDF est téléchargé, le suivi se referme »` | 1er GET rejeté, puis `pret` ; `telechargerPdfDevis` appelé 1 fois avec 7, `pdfSuivi[7]` false. Sortie `✓ … ACAL1236 — un 502 puis l'état « prêt » …`. |
| 2 | « il replanifie au même pas (2 s … » | TEST | même cas | Fenêtre de 10 s : 2 s (échec) + 2 s (prêt). Avec un pas de 10 s, le téléchargement tomberait à 12 s et `toHaveBeenCalledTimes(1)` échouerait. |
| 3 | « … puis 10 s en lent) » | TEST (textuel) | `frontend/src/pages/ventes/DevisListPdfEchec.test.mjs::« ACAL1236 — 5 sondages manqués de suite … »` | Seulement la regex `setTimeout\(poll, slow \? 10000 : 2000\)` dans le bloc catch (`ok 9 - ACAL1236 …`). Aucun test de comportement d'un manqué en phase lente (le cas 4-1-4 reste sous 15 sondages). |
| 4 | « télécharge dès l'état prêt » | TEST | même cas que 1 | `expect(ventesApi.telechargerPdfDevis).toHaveBeenCalledTimes(1)` ; `autoOpen` vaut true par défaut (`useDevisPdf.js:253`). |
| 5 | « après 5 sondages manqués de suite, il le dit (« la vérification du PDF a échoué — Réessayer ») » | TEST | `DevisListEnvoiPdf.test.jsx::« un serveur qui ne répond jamais : après 5 sondages manqués, « Réessayer » et la ligne se referme »` + `« ACAL1236 — 4 manqués, une réponse, 4 manqués … »` + `DevisListPdfEchec.test.mjs::« ACAL1236 — 5 sondages … »` | Message exact `'DEV-7 : la vérification du PDF a échoué — le PDF est peut-être prêt.'` avec l'action `Réessayer`. « De suite » est porté par le cas 4-1-4 (aucun message d'échec). Le seuil exact 5 n'est porté que par la regex `manquesDeSuite >= 5` (un mutant à 6 passerait les tests de comportement). |
| 6 | « et s'arrête » | TEST (neuf) | `frontend/src/pages/ventes/DevisListEnvoiPdf.test.jsx::« ACAL1236 — un serveur qui ne répond jamais : après le 5e manqué, le sondage s'arrête (5 appels, un seul toast) »` | Test NEUF (lot 42). 5 sondages exactement, un seul toast, encore 5 / 1 dix minutes plus tard. Mutant : `return` retiré après le toast dans `useDevisPdf.js::genererUnPdf` ⇒ rouge « expected 17 to be 5 ». |
| 7 | « Persistance : n/a — sondage d'écran » | n/a | — | — |
| 8 | « `DevisListPdfEchec.test.mjs`, `DevisList.test.jsx`, `DevisList.flux.golden.test.jsx` … restent verts » | TEST | les trois fichiers | node 9/9 `# fail 0` ; les deux .jsx sont dans les 14/14 fichiers passés. |

Verdict : **cochable par tests**.

Sortie du rejeu (tests nommés ci-dessus) :

```
✓ src/pages/ventes/DevisListEnvoiPdf.test.jsx > T4-X1-003 — un PDF « Devis Final » qui n’arrive pas est suivi puis dit > ACAL1236 — un serveur qui ne répond jamais : après le 5e manqué, le sondage s’arrête (5 appels, un seul toast
✓ src/pages/ventes/DevisListEnvoiPdf.test.jsx > T4-X1-003 — un PDF « Devis Final » qui n’arrive pas est suivi puis dit > ACAL1236 — un 502 puis l’état « prêt » : le PDF est téléchargé, le suivi se referme
✓ src/pages/ventes/DevisListEnvoiPdf.test.jsx > T4-X1-003 — un PDF « Devis Final » qui n’arrive pas est suivi puis dit > ACAL1236 — 4 manqués, une réponse, 4 manqués : aucun arrêt (le compteur est « de suite »), puis « prêt » télé
ok 9 - ACAL1236 — 5 sondages manqués de suite : message + Réessayer, arrêt ; un succès remet à zéro
```

## ACAL1233 — heure réelle de l'acceptation dans l'historique du lead
Code : `apps/ventes/selectors.py::devis_events_for_lead` (l. 732-741 : `'at': _iso(acte.created_at if acte else devis.date_acceptation)`) ; `apps/ventes/selectors_cadence.py::lectures_jalons_par_devis` (l. 503-509, `DevisActivity` filtré `company=company`, `field_label='Acceptation'`, posé par `apps/ventes/activity.py::log_devis_acceptance` l. 209) ; frontend `frontend/src/components/ChatterTimeline.jsx::timeAgo`/`lireDate` (l. 57-74).

| # | Clause (citation courte, mot pour mot) | Verdict | Test nommé ou geste | Assertion qui la porte / remarque |
|---|---|---|---|---|
| 1 | « une acceptation de 15 h 20 s'affiche « il y a … » à partir de 15 h 20 » | TEST (neuf) | `frontend/src/components/ChatterTimeline.test.jsx::« ACAL1233 — une acceptation horodatée 15 h 20 se lit « il y a 20 min » à 15 h 40, puis « il y a 2 h » »` | Test NEUF (lot 42). Mutant : ligne « il y a N min » retirée de `ChatterTimeline.jsx::timeAgo` ⇒ rouge « expected '— automatique · il y a 0 h' to contain 'il y a 20 min' ». |
| 2 | « l'entrée « Devis signé » porte l'horodatage de l'activité (15 h 20 » | TEST | `apps/ventes/tests/test_qx32_devis_events_selector.py::Qx32DevisEventsTests::test_acal1233_signe_porte_l_heure_de_l_activite_d_acceptation` | `assertEqual(signed[0]['at'], quand.isoformat())` avec `created_at` forcé à 2026-11-22 15:20 UTC. Le mutant « revenir à la date » échoue. |
| 3 | « fuseau de la société » | ÉCRAN | Fiche lead > Historique d'une société en Africa/Casablanca : l'entrée « Devis signé » est groupée sous le bon jour et son heure est 15 h 20 locale | Le serveur sert un instant ISO avec décalage (`+00:00`). L'écran le convertit avec le fuseau du NAVIGATEUR (`dayLabel`/`toLocaleDateString`), pas celui de la société. Aucun test ne lie l'affichage au fuseau de la société. |
| 4 | « sans activité, la date seule » | TEST | même test que la clause 2 | Premier `assertEqual([... 'signed'], [d.date_acceptation.isoformat()])`, avant toute activité. |
| 5 | « affichée comme une date (sans heure inventée) » | TEST | `frontend/src/components/ChatterTimeline.test.jsx::« ACAL1233 — une date nue du jour reste une date : jamais « il y a … h », sans heure inventée »` (et « une date nue du jalon se lit comme date locale… ») | `expect(meta).toContain('22/11/2026')` et `not.toContain('il y a')` à 7 h, fuseau Europe/Paris. Je n'ai pas lancé ce test. |
| 6 | « Persistance : relire ⇒ même horodatage » | TEST (neuf) | `backend/django_core/apps/ventes/tests/test_qx32_devis_events_selector.py::…::test_acal1233_signe_porte_l_heure_de_l_activite_d_acceptation` | Assertion NEUVE (lot 42) : un second appel du sélecteur rend la même liste. Pas de mutant isolé joué pour cette seule assertion (dit). |
| 7 | « Assertions existantes : test_qx32… et tests_crx37… : réaligner l'horodatage attendu » | TEST | `apps.ventes.tests.test_qx32_devis_events_selector` ; `apps.crm.tests_crx37_jalons_devis` | crx37 n'asserte aucune heure. Il vérifie seulement l'ordre (`test_les_notes_du_contrat_sont_vraies`, horodatages triés décroissants) et la forme. Les deux modules sont à rejouer. |
| 8 | « Contrat partagé : lead_jalons_devis.json (valeur d'exemple avec heure) » | TEST (neuf) | `frontend/src/api/crmApi.jalonsDevis.test.mjs::« ACAL1233 — le jalon « devis signé » du contrat porte une HEURE, pas une date nue »` | Test NEUF (lot 42). Mutant : date nue dans `lead_jalons_devis.json` ⇒ « not ok 5 ». |

Verdict : **attend l'écran** — geste : n° 3 (fuseau de la société). Écart possible à juger à l'écran : l'heure s'affiche dans le fuseau du navigateur, pas dans celui de la société.

Sortie du rejeu (tests nommés ci-dessus) :

```
test_acal1233_signe_porte_l_heure_de_l_activite_d_acceptation ... ok
test_les_notes_du_contrat_sont_vraies ... ok
✓ src/components/ChatterTimeline.test.jsx > ChatterTimeline — date sans heure (ACAL1233) > une date nue du jalon se lit comme date locale : même jour dans un fuseau à l’ouest
✓ src/components/ChatterTimeline.test.jsx > ChatterTimeline — date sans heure (ACAL1233) > ACAL1233 — une date nue du jour reste une date : jamais « il y a … h », sans heure inventée
✓ src/components/ChatterTimeline.test.jsx > ChatterTimeline — date sans heure (ACAL1233) > ACAL1233 — une acceptation horodatée 15 h 20 se lit « il y a 20 min » à 15 h 40, puis « il y a 2 h »
ok 5 - ACAL1233 — le jalon « devis signé » du contrat porte une HEURE, pas une date nue
```

## ACAL1245 — responsable servi dans le sélecteur d'attribution
| # | Clause | Verdict | Test nommé ou geste | Assertion / remarque |
|---|---|---|---|---|
| 1 | « la fiche du lead 119 ouverte par un « Responsable » sans droit `crm_*` ne dit plus « Non assigné » » | TEST | `frontend/src/features/crm/workspace/LeadWorkspace.test.jsx::« ACAL1245 — liste des utilisateurs vide, responsable servi : « #lf-owner » montre son nom, jamais « Non assigné » »` | Vrai `AssigneePicker` (`assigneeReel.current = true`) ; lead 119, owner 70, `getAssignableUsers` ⇒ `[]`. Assertions : `toHaveTextContent('Responsable Servi')` et `not.toHaveTextContent('Non assigné')`. Le rail est simulé, donc `#lf-owner` est le 2e sélecteur (`SectionPipeline.jsx:458`, sans `nomServi`) : il ne tient que par `LeadWorkspace.jsx:219` `usersAvecResponsable`, et retirer cette ligne ferait échouer le test. Cela ferme la « clause manquante » du 15/12. Sortie `✓ … ACAL1245 — liste des utilisateurs vide …`. |
| 2 | « le sélecteur montre le nom servi » (rail) | TEST | `components/AssigneePicker.test.jsx::« ACAL1245 — liste vide + nomServi : le nom servi, jamais « Non assigné » »` + `features/crm/workspace/IdentityRail.test.jsx::« ACAL1245 — le rail passe le nom du responsable servi (owner_nom) au sélecteur, liste vide »` | `.ap-name` = « Sami Alami », titre « Responsable : Sami Alami » ; le rail passe `data-nom-servi='Sami Alami'` (`IdentityRail.jsx:654`). Les deux sont `✓`. |
| 3 | « jamais « Non assigné » quand un responsable existe » | TEST | mêmes cas que 1 et 2 ; garde inverse : `AssigneePicker.test.jsx::« ACAL1245 — sans responsable, nomServi ignoré : « Non assigné » »` | `AssigneePicker.jsx:59` `(hasValue ? nomServi : null)`. |
| 4 | « avec la liste chargée, rendu inchangé » | TEST | `AssigneePicker.test.jsx::« ACAL1245 — liste chargée : le nom de la liste prime sur nomServi »` | `.ap-name` = « Reda Kasri » (pas « Autre »). |
| 5 | Given « un rôle sans `crm_*` (`rec_c`) » (porte réelle `useCanListAssignableUsers`) | ÉCRAN | Pile : se connecter en `rec_c`, ouvrir la fiche du lead 119 ⇒ le rail « Responsable » et le champ « Responsable » de la section Pipeline montrent le nom de l'utilisateur 70. | Le test simule seulement la liste vide ; la porte de rôle n'est pas exercée. |
| 6 | « Persistance : n/a — affichage » | n/a | — | — |
| 7 | « `components/AssigneePicker.test.jsx` et `features/crm/workspace/IdentityRail.test.jsx` restent verts » | TEST | les deux fichiers | Dans les 14/14 fichiers passés. |

Verdict : **attend l'écran** — geste : n° 5 (rôle sans droit CRM, lead 119).

Sortie du rejeu (tests nommés ci-dessus) :

```
✓ src/features/crm/workspace/LeadWorkspace.test.jsx > ACAL1245 — responsable servi dans le sélecteur de la fiche > ACAL1245 — liste des utilisateurs vide, responsable servi : « #lf-owner » montre son nom, jamais « Non assigné »
✓ src/features/crm/workspace/IdentityRail.test.jsx > LW15 — triade responsable · prochaine action · relance > ACAL1245 — le rail passe le nom du responsable servi (owner_nom) au sélecteur, liste vide
✓ src/components/AssigneePicker.test.jsx > AssigneePicker (LW32) > ACAL1245 — liste vide + nomServi : le nom servi, jamais « Non assigné »
✓ src/components/AssigneePicker.test.jsx > AssigneePicker (LW32) > ACAL1245 — liste chargée : le nom de la liste prime sur nomServi
✓ src/components/AssigneePicker.test.jsx > AssigneePicker (LW32) > ACAL1245 — sans responsable, nomServi ignoré : « Non assigné »
```

## ACAL1227 — facture d'été déclarée non prise en compte, dite à la commerciale
Code : `apps/ventes/domain/suppositions_ci.py::alerte_facture_ete_non_lue` (l. 216-235), `CHAMP_LEAD_PAR_CODE['facture_ete_non_lue'] = 'facture_ete'` (l. 46), `alertes_pour_la_commerciale` (l. 238-275) ; appel dans `apps/ventes/domain/etude_ci.py::_gardes_factures` (l. 664-668, `res.ete_lu`).
**ACAL1230 (D-CIQ-28, fondateur 15/12/2026) a remplacé une partie de cette tâche.** Aujourd'hui, `ete_de_la_fiche_lu` (etude_ci.py l. 510-520) renvoie True sans devis (aperçu) ou pour un brouillon. Dans ce cas, l'été EST lu et l'alerte « non lue » n'est plus servie (suppositions_ci.py l. 228-231). Elle ne survit que pour un devis émis dont l'étude a été rangée avant D-CIQ-28. Le commit `2adcd1cb3f` a supprimé les deux tests d'aperçu d'ACAL1227 (`test_acal1227_ete_different_alerte_…`, `test_acal1227_relire_meme_alerte_facture_ete`), qu'il déclare caducs.

| # | Clause (citation courte, mot pour mot) | Verdict | Test nommé ou geste | Assertion qui la porte / remarque |
|---|---|---|---|---|
| 1 | « l'hôtel 117 affiche la ligne et qu'aucun chiffre ne change » (aperçu / brouillon du lead 117) | FAUSSE ? (caduque par ACAL1230 / D-CIQ-28) | `apps/ventes/tests/test_ciq118_etude_ci_preview.py::EteDeLaFicheDciq28::test_ete_declare_applique_aux_mois_d_ete_de_la_table_residentielle` affirme l'inverse | Code : `etude_ci.py:516-517` (aperçu/brouillon ⇒ `ete_lu=True`) et `suppositions_ci.py:228-231` (avec `ete_lu` et un été déclaré ⇒ `[]`). Le test asserte `assertNotIn('facture_ete_non_lue', …)` et des montants d'été qui changent. C'est un changement voulu par une décision, pas un bogue : la ligne du plan est à amender ou à marquer remplacée. |
| 2 | « alertes_pour_la_commerciale sert « Facture d'été non prise en compte : la consommation répète la facture d'hiver sur 12 mois » » | TEST (chemin restant : `ete_lu` faux) | `apps/ventes/tests/test_ciq118_etude_ci_preview.py::FactureEteNonLueAcal1227::test_ete_different_sur_la_feuille_d_hiver_dit_avec_facture_ete` ; `::EteDeLaFicheDciq28::test_devis_envoye_sans_etude_rangee_reste_sur_l_hiver` ; `::EteDeLaFicheDciq28::test_envoye_revise_la_v_plus_1_brouillon_prend_l_ete` | Le test unitaire compare le message mot pour mot. Les deux tests avec base vérifient que le code `facture_ete_non_lue` (et son message) est rangé sur un envoyé. |
| 3 | « avec `champ_lead = facture_ete` » | TEST | `FactureEteNonLueAcal1227::test_ete_different_sur_la_feuille_d_hiver_dit_avec_facture_ete` | `assertEqual([(champ_lead, message, interne)], [('facture_ete', …, True)])`. Les cas négatifs aussi : autre feuille, lead absent, été non coché, été sans montant ⇒ `[]`. |
| 4 | « aucun montant ne change » | TEST (envoyé seulement) | `EteDeLaFicheDciq28::test_devis_envoye_sans_etude_rangee_reste_sur_l_hiver` | `assertEqual(bloc_ete['bilan'], bloc_hiver['bilan'])` et l'alerte est présente. Sur un brouillon ou un aperçu, les montants changent désormais (voir la clause 1). |
| 5 | « jamais imprimée au PDF » | TEST | `apps/ventes/tests/test_ciq307_gabarits_synthese_ci.py::GabaritsLisentSyntheseCi::test_acal1227_alerte_facture_ete_jamais_imprimee_au_pdf` | Sur tous les gabarits : `assertNotIn("Facture d'été non prise en compte", html_avec)` (les deux échappements) et `html_avec == html_sans`. |
| 6 | « Persistance : relire ⇒ même alerte » | TEST (partiel) | `EteDeLaFicheDciq28::test_envoye_revise_la_v_plus_1_brouillon_prend_l_ete` | L'étude de la V1 relue (`Devis.objects.get(...).etude_params['etude_ci']`), qui porte l'alerte, reste égale après la révision. Le test d'aperçu « relire ⇒ même alerte » a été supprimé par `2adcd1cb3f`. |
| 7 | « Assertions existantes : test_ciq118… et test_ciq120_devis_auto_ci.py restent verts » | TEST (à rejouer) | `apps.ventes.tests.test_ciq118_etude_ci_preview` ; `apps.ventes.tests.test_ciq120_devis_auto_ci` | Non exécutés ici. Deux tests ciq118 d'ACAL1227 ont été retirés (`2adcd1cb3f`), sur le motif de D-CIQ-28. |
| 8 | « Contrat partagé : etude_ci_preview.json (alerte d'exemple, si la forme est affirmée) » | sans objet | — | Clause conditionnelle. L'alerte garde les clés communes (`champ_lead` est déjà servi sur chaque alerte, suppositions_ci.py l. 247-249) et le contrat ne contient aucune alerte `facture_ete` (grep vide). |

Verdict : **défaut de ligne** — la clause n° 1 (aperçu / brouillon : la ligne s'affiche et aucun chiffre ne change) est caduque : depuis ACAL1230 / D-CIQ-28, l'été déclaré est lu sur l'aperçu et le brouillon, et un test affirme l'inverse de la clause. L'alerte ne vit plus que pour un devis envoyé dont l'étude a été rangée avant, cas couvert. La ligne est à amender avant de cocher.

Sortie du rejeu (tests nommés ci-dessus) :

```
test_acal1227_alerte_facture_ete_jamais_imprimee_au_pdf ... ok
test_devis_envoye_sans_etude_rangee_reste_sur_l_hiver ... ok
test_envoye_revise_la_v_plus_1_brouillon_prend_l_ete ... ok
test_ete_declare_applique_aux_mois_d_ete_de_la_table_residentielle ... ok
test_ete_different_sur_la_feuille_d_hiver_dit_avec_facture_ete ... ok
```

## ACAL1228 — « Réappliquer le lead » : horaires du lead repris sur un C&I, phrase de taille
Code : `apps/ventes/domain/pipeline.py::reappliquer_lead` (l. 938-947 : `_retirer_copies_du_lead` seulement si non résidentiel ET brouillon ; `PHRASE_TAILLE_CI` pour tout non-résidentiel), `_retirer_copies_du_lead` (l. 967-981).

| # | Clause (citation courte, mot pour mot) | Verdict | Test nommé ou geste | Assertion qui la porte / remarque |
|---|---|---|---|---|
| 1 | « le devis 89 réappliqué reprend 3x8, 8 h → 23 h, avec la phrase « Taille non recalculée » » | TEST | `apps/ventes/tests/test_reappliquer_lead.py::ACAL1228CiReprisRelu::test_acal1228_le_lead_3x8_reprend_et_relire_donne_le_meme_rythme` | Vrai POST `reappliquer-lead` sur un brouillon `rythme` 1x8 / 8-17. Assertions : `PHRASE_TAILLE_CI in avertissements`, `equipes == '3x8'`, `plages == {'ouvre': [[8, 23]]}`. |
| 2 | « l'étude reprend les horaires du lead » | TEST | même test ; `::ACAL1228CiHorairesReprisPhraseDeTaille::test_le_lead_gagne_sur_les_horaires_et_la_phrase_est_dite` | `vu['rythme'] == {'categorie_commerciale': 'bureau'}` : les copies equipes/plages sont retirées AVANT `appliquer`, et la copie `tension` que le lead ne renseigne pas est gardée. Remarque : le test avec base relit la RÉSOLUTION (`resoudre_entrees`), pas le bloc `etude_ci` rangé. |
| 3 | « la réponse porte « Taille non recalculée : la taille d'un devis C&I suit ses lignes ; appliquez une taille pour la recalculer » » | TEST | `ACAL1228CiHorairesReprisPhraseDeTaille::test_le_lead_gagne_sur_les_horaires_et_la_phrase_est_dite` | `assertEqual(reponse['avertissements'], [PHRASE])`, texte littéral du test identique au plan. |
| 4 | « un envoyé reste « corrigé sur place » tracé (QJR5), inchangé dans sa règle » | TEST | `ACAL1228CiHorairesReprisPhraseDeTaille::test_un_envoye_garde_ses_entrees` ; `TestReappliquerLead::test_envoye_corrige_sur_place` | Le premier : un C&I envoyé garde ses `etude_params` (`vu == self._devis().etude_params`). Le second : la trace `correction_apres_envoi` et `corrige_apres_envoi=True` (sur un devis RÉSIDENTIEL ; aucun test avec base sur un C&I envoyé). |
| 5 | « Persistance : relire le devis ⇒ `rythme` = celui du lead » | TEST | `ACAL1228CiReprisRelu::test_acal1228_…` | Lecture par `Devis.objects.get`, puis `equipes == '3x8'`, `plages 8-23` et `rythme.equipes != '1x8'`. |
| 6 | « réappliquer deux fois ⇒ identique » | TEST | `ACAL1228CiReprisRelu::test_acal1228_…` ; `ACAL1228CiHorairesReprisPhraseDeTaille::test_reappliquer_deux_fois_identique` | Second POST, puis `relu[:2] == (equipes, plages)` et `rythme` identique ; version unitaire `assertEqual(second, premier)`. |
| 7 | « Assertions existantes : test_reappliquer_lead.py reste vert ; golden_devis_viewset.json relu » | TEST (à rejouer) | `apps.ventes.tests.test_reappliquer_lead` ; `apps.ventes.tests.test_golden_devis_viewset` | Le golden ne cite l'action que par son nom et son URL (l. 507-509, 830). La forme de la réponse n'a pas changé. |

Verdict : **cochable par tests** (la trace « corrigé après envoi » n'est testée que sur un devis résidentiel).

Sortie du rejeu (tests nommés ci-dessus) :

```
test_acal1228_le_lead_3x8_reprend_et_relire_donne_le_meme_rythme ... ok
test_envoye_corrige_sur_place ... ok
test_le_lead_gagne_sur_les_horaires_et_la_phrase_est_dite ... ok
test_reappliquer_deux_fois_identique ... ok
test_un_envoye_garde_ses_entrees ... ok
```

## ACAL1234 — champs pro du lead déclarés dans la provenance
Code : `apps/crm/fiche_selectors.py::LEAD_PROVENANCE_FIELDS_PRO` (l. 248-252, dont `compteur_puissance_kva` pour la puissance souscrite), ajoutés à `LEAD_PROVENANCE_FIELDS` (l. 280) ; `_RAISON_PRO_CIQ` réécrite (l. 347-353) ; `lead_values_changed_since` (l. 565-566 : `if f in valeurs`, donc une clé absente compte comme non capturée).

| # | Clause (citation courte, mot pour mot) | Verdict | Test nommé ou geste | Assertion qui la porte / remarque |
|---|---|---|---|---|
| 1 | « un lead dont les horaires changent après le devis 89 apparaît dans `lead_valeurs_modifiees` » | TEST | `apps/crm/tests_dc11_provenance.py::LeCheminVivantDeLaProvenance::test_acal1234_le_canal_liste_les_horaires_changes_et_relire_donne_la_meme_liste` | Le test estampille par `pipeline.estampiller_provenance`, change le lead (1x8 / 8-17 ⇒ 3x8 / 0-24), puis lit `DevisSerializer(...).data['lead_valeurs_modifiees']` qui contient les trois champs. |
| 2 | « `lead_valeurs_modifiees` liste `regime_equipes`, `heure_debut`, `heure_fin` » | TEST | même test ; `::TestLeadProvenance::test_acal1234_horaires_changes_apres_le_devis_sont_listes` | `assertIn(champ, changed)` pour les trois. Le mutant « retirer heure_fin » échoue. |
| 3 | « une estampille ancienne sans ces clés ne déclenche rien (clé absente = non capturée) » | TEST | `TestLeadProvenance::test_acal1234_horaires_changes_apres_le_devis_sont_listes` | `assertEqual(lead_values_changed_since(ancienne), [])` sur une estampille sans les trois clés. |
| 4 | « aucun devis existant n'allume la bannière à la mise en ligne » | TEST | même test (même mécanisme) ; `TestLeadProvenance::test_qjr587_ancienne_estampille_sans_les_nouvelles_cles_ne_derive_pas` | Un devis existant porte une estampille sans les clés pro, donc `[]`. Prouvé au niveau du sélecteur, pas à celui du sérialiseur. |
| 5 | « Persistance : relire ⇒ même liste » | TEST | `LeCheminVivantDeLaProvenance::test_acal1234_le_canal_…` | `relu = DevisSerializer(Devis.objects.get(...))…` puis `assertEqual(relu, champs)`. |
| 6 | Titre : « Déclarer … les champs pro que le devis C&I recopie (horaires, équipes, jours, contrat, TVA récupérable…) » + contrat `lead_provenance_fields.json` | TEST | `apps/crm/tests_lead_provenance_fields_contract.py` (`sorted(champs) == sorted(LEAD_PROVENANCE_FIELDS)`) ; `frontend/src/features/crm/workspace/fieldLabels.test.jsx::« QJR656 — un libellé court pour chaque champ de provenance du lead »` | Le contrat liste `regime_equipes`, `heure_fin`, `tva_recuperable`, `compteur_puissance_kva` (grep). Les libellés frontend existent (fieldLabels.js l. 209, 229, 232, 247). |
| 7 | « Assertions existantes : tests_dc11_provenance, tests_ciq401_lead_pro, tests_agr400_lead_pompage, tests_cad149_vague1_champs, tests_cad154_vague2_champs : réaligner la liste » | TEST (à rejouer) | modules ci-dessous | Non exécutés ici. |

Verdict : **cochable par tests**.

Sortie du rejeu (tests nommés ci-dessus) :

```
test_acal1234_horaires_changes_apres_le_devis_sont_listes ... ok
test_acal1234_le_canal_liste_les_horaires_changes_et_relire_donne_la_meme_liste ... ok
test_qjr587_ancienne_estampille_sans_les_nouvelles_cles_ne_derive_pas ... ok
```

## ACAL1244 — plage horaire qui passe minuit acceptée, seule la plage nulle est refusée
Code : `apps/crm/serializers.py::LeadSerializer._valider_colonnes_pro` (l. 1178-1187 : refus 409 seulement si `debut == fin`) ; `apps/crm/questionnaire.py::_champs_pro_depuis_reponses` (l. 1019-1024 : jette seulement si `debut == fin`) ; moteur `apps/ventes/moteur_ci/charge.py::_occupation` (l. 76-87) ; chaînage lead ⇒ `plages` dans `apps/crm/devis_selectors.py` l. 586.

| # | Clause (citation courte, mot pour mot) | Verdict | Test nommé ou geste | Assertion qui la porte / remarque |
|---|---|---|---|---|
| 1 | « PATCH `heure_debut=22, heure_fin=6` rend 200 » | TEST | `apps/crm/tests_ciq401_lead_pro.py::SaisieParLApi::test_acal1244_plage_passant_minuit_acceptee_plage_nulle_refusee` | `assertEqual(resp.status_code, 200)` sur le vrai PATCH `/api/django/crm/leads/<id>/`. |
| 2 | « l'étude compte 8 h d'occupation » | TEST | `apps/ventes/tests/test_ciq108_courbe_declaree.py::TestCourbeDeclaree::test_acal1244_plage_22_a_6_compte_huit_heures_d_occupation` | `sum(_occupation([[22, 6]])) == 8.0` et heures `[0..5, 22, 23]`. Testé au niveau du moteur seulement ; le passage lead ⇒ `[[22, 6]]` (devis_selectors.py:586) n'a pas de test de bout en bout. |
| 3 | « le lead garde 22 → 6 » | TEST | même test que la clause 1 | `refresh_from_db` puis `(heure_debut, heure_fin) == (22, 6)`. |
| 4 | « le questionnaire public garde aussi 22 → 6 » | TEST | `apps/crm/tests_ciq412_questionnaire_pro.py::QuestionnairePro::test_acal1244_plage_de_nuit_gardee_plage_nulle_jetee` | Unitaire sur `_champs_pro_depuis_reponses` : `(22, 6)` gardés, `8 → 8` jetés. Le POST public n'est pas testé. |
| 5 | « `debut == fin` ⇒ refus nommé « une plage de 0 h n'existe pas ; pour 24 h sur 24, choisissez 0 → 24 » » | TEST | même test que la clause 1 | 409, `'heure_fin' in resp.data`, `'0 → 24' in str(...)`, plus le cas « fin seule = début déjà enregistré » ⇒ 409. Le texte servi est préfixé « « Heure de fin » : » (ACAL2062). Le test n'asserte pas le fragment « plage de 0 h ». |
| 6 | « Persistance : relire le lead ⇒ 22 → 6 » | TEST | même test que la clause 1 | `self.lead.refresh_from_db()` puis `(22, 6)`. |
| 7 | « Assertions existantes : tests_ciq401… et tests_ciq412… réaligner ; tests_cad175_segments.py reste vert » | TEST (à rejouer) | modules ci-dessous | Non exécutés ici. |

Verdict : **cochable par tests** (le questionnaire est testé en unitaire, pas par le formulaire public).

Sortie du rejeu (tests nommés ci-dessus) :

```
test_acal1244_plage_22_a_6_compte_huit_heures_d_occupation ... ok
test_acal1244_plage_de_nuit_gardee_plage_nulle_jetee ... ok
test_acal1244_plage_passant_minuit_acceptee_plage_nulle_refusee ... ok
```

## ACAL1237 — base de la pose réelle rangée à l'envoi (niveau 15, sans consommation)
| # | Clause (citation courte, mot pour mot) | Verdict | Test nommé ou geste | Assertion qui la porte / remarque |
|---|---|---|---|---|
| 1 | « le kWh/an d'un tel devis de niveau 15 est le même en brouillon et une fois envoyé » | TEST | `backend/django_core/apps/ventes/tests/test_acal_ombrage_etude_devis.py::OmbrageEtudeDevisTest::test_acal1237_base_non_nulle_avant_envoi_identique_apres_envoi_et_resimulation` | `kwh == kwh_avant` et `base_pose == avant` après `geler_document_engage` + re-simulation, sur `_productible_canonique` (résolveur de `chiffrer_etude`). Porte sur le kWh/kWc ; le kWh/an imprimé est porté par `backend/django_core/apps/ventes/tests/test_dimensionnement_exemples.py::ExemplesFondateurTest::test_acal973_envoye_puis_calepinage_resimule_toujours_98576_sur_le_chemin_servi` (`prod_kwh == 98576` après rangement sous `CLE_BASE_ENVOI`, rangement posé à la main, pas par `geler`). |
| 2 | « la base est rangée à l'envoi dans une clé propre de `etude_params` » | TEST | `…::BaseDeProductionSansBaseTest::test_acal1237_geler_range_la_base_lue_avant_la_bascule` | `devis.etude_params[CLE_BASE_ENVOI] == base` et la base est lue au statut `brouillon` (`vu == ['brouillon']`). Le cas base de données `test_acal1237_sans_conso_meme_kwh_an_brouillon_et_envoye` n'affirme pas `avant` non nul (peut passer à vide None == None) ; le cas bout à bout (#1) le fait (l.425). |
| 3 | « et relue par `_base_rangee` à défaut du bloc horaire » | TEST | `…::BaseDeProductionSansBaseTest::test_acal1237_sans_conso_envoye_relit_la_base_rangee_a_l_envoi` | Envoyé avec la seule clé ⇒ `base == imprimee`, `productible_pose_servi` jamais appelé ; bloc horaire présent ⇒ le bloc gagne (`base == bloc`). |
| 4 | « même kWh/an avant et après l'envoi » | TEST | même cas que #1 | idem #1 (mutant « ne pas ranger » ⇒ la ville, `base_pose != avant`). |
| 5 | « au niveau 14, rien ne change (clé absente) » | TEST | `…::BaseDeProductionSansBaseTest::test_acal1237_niveau_14_rien_a_ranger` + `…::test_acal1237_geler_range_la_base_lue_avant_la_bascule` (dernier bloc) | `base_a_ranger_a_l_envoi` rend None au niveau 14 / C&I ; `geler` avec None laisse `etude_params == {}`. |
| 6 | Persistance « envoyer puis relire ⇒ base identique » | TEST | cas #1 | `refresh_from_db()` puis rendu : `base_pose == avant`. |
| 7 | Persistance « re-rendre deux fois ⇒ même PDF » | TEST | cas #1 | `rendus = [imprimee() for _ in range(2)]`, les deux égaux à l'avant. Partiel : le résolveur du PDF, pas les octets du PDF (aucun rendu PDF comparé). |
| 8 | « la clé est déclarée au schéma `etude_schema.py` (hors empreinte, non copiée en V2) » — déclaration | TEST | cas #1 (via `ecrire(…, proprietaire=ENVOI)` réel dans `geler_document_engage`) | `backend/django_core/apps/ventes/domain/etude_schema.py:224` déclare `base_production_envoi` (ENVOI, DERIVEE) ; une clé non déclarée ferait lever `ecrire`. |
| 9 | « non copiée en V2 » | TEST | `backend/django_core/apps/ventes/tests/test_qjr117_etude_copiee.py::LeJeuPurgeEstCoherentAvecLeSchema::test_la_base_figee_a_l_envoi_n_est_pas_copiee` | `etude_params_pour_copie` retire la clé ; la source la garde. |
| 10 | « hors empreinte » | TEST (neuf) | `backend/django_core/apps/ventes/tests/test_acal_ombrage_etude_devis.py::BaseDeProductionSansBaseTest::test_acal1237_base_rangee_hors_de_toute_empreinte` | Test NEUF (lot 42). Mutant : clé retirée de `etude_ci.py::cles_hors_empreinte` ⇒ rouge « 'base_production_envoi' not found in {…} ». |
| 11 | Assertions existantes « `test_acal_ombrage_etude_devis.py` (teste `_base_rangee`) reste vert » | TEST | module entier à rejouer | Non lancé ici (consigne). |
| 12 | Jumeau « la page publique lit le même productible » | TEST | `…::BaseDeProductionSansBaseTest::test_acal999_les_lecteurs_publics_passent_la_base_au_moteur` | Les lecteurs publics passent `base_de_production` (doublée) au moteur ; `base_de_production` → `_base_rangee` relit la clé (#3) : couverture par composition. |
| 13 | Mutant « ne pas ranger ⇒ productible de la ville, échec » | TEST | cas #1 | Sans rangement, l'envoyé ne relit rien ⇒ ville ⇒ `assertEqual(base_pose, avant)` échoue. |
| 14 | Clause manquante (15/12) « le test bout à bout n'affirme pas `avant` non nul » | TEST | cas #1 | `assertIsNotNone(avant)` + `assertGreater(avant['kwh_kwc_annuel'], 0)` (l.425-426). |

Verdict : **cochable par tests**.

Sortie du rejeu (tests nommés ci-dessus) :

```
test_acal1237_base_non_nulle_avant_envoi_identique_apres_envoi_et_resimulation ... ok
test_acal1237_base_rangee_hors_de_toute_empreinte ... ok
test_acal1237_geler_range_la_base_lue_avant_la_bascule ... ok
test_acal1237_niveau_14_rien_a_ranger ... ok
test_acal1237_sans_conso_envoye_relit_la_base_rangee_a_l_envoi ... ok
test_acal1237_sans_conso_meme_kwh_an_brouillon_et_envoye ... ok
test_acal973_envoye_puis_calepinage_resimule_toujours_98576_sur_le_chemin_servi ... ok
test_acal999_les_lecteurs_publics_passent_la_base_au_moteur ... ok
test_la_base_figee_a_l_envoi_n_est_pas_copiee ... ok
```

## ACAL1263 — pas de modèle résidentiel en Agricole avant Auto-remplir
Implémentation réelle : il n'y a pas de filtre dans `defaultProductLines`. À la place, `lignesDefaut.js::lignesParDefautDuMarche` / `defaultProductLinesPompage` (l.147-166, commit T4-U3-006 acc09b5109 du 24/11) sont appelées par `generator/hooks/useGabaritMarche.js::poserGabarit`, lui-même appelé par `DevisGenerator.jsx:828`. Aucun commit de code ACAL1263 : seulement des tests (98932b4187, 18a95d3e37).
| # | Clause | Verdict | Test nommé ou geste | Assertion / remarque |
|---|---|---|---|---|
| 1 | « le générateur ouvert sur un lead de pompage n'a aucune ligne onduleur ni batterie » | TEST | `frontend/src/pages/ventes/DevisGeneratorEditionLead.test.jsx::« ACAL1263 — ouvert sur un lead de pompage, le générateur n'a aucune ligne onduleur, batterie ni Smart Meter »` | Le générateur entier est rendu sur `lead_pompage` (contrat) ; il attend une ligne « Pompe », puis `queryAllByDisplayValue(/Onduleur\|Batterie\|Smart Meter/i)` hors SELECT `toEqual([])`. Un hook qui ignorerait le marché poserait « Onduleur réseau » et ferait échouer le test : le mutant « survivant » de la note de verdict est donc couvert. Sortie `✓ … ACAL1263 — ouvert sur un lead de pompage … 284ms`. Le Given « HMT 120 m / 15 m³/h » n'est pas reproduit (le lead du contrat est à HMT 60), sans effet sur la table de départ. |
| 2 | « il ne contient ni onduleur » | TEST | même cas + `generator/PanneauAgricole.test.jsx::« agricole, stock chargé ⇒ la pompe, jamais onduleur / batterie / smart meter »` + `features/ventes/solar.agnrLignesDefaut.test.mjs::« T4-U3-006 — modèle agricole … »` | Désignations filtrées par `/onduleur\|batterie\|smart meter/i` égales à `[]` (hook), `doesNotMatch` (fonction pure). |
| 3 | « ni batterie » | TEST | idem | idem |
| 4 | « ni Smart Meter » | TEST | idem | idem ; le cas du hook met au stock un Smart Meter tarifé (1200). |
| 5 | « en Résidentiel le modèle d'aujourd'hui reste, à l'octet » | TEST | `features/ventes/golden/calculsEcran.golden.test.mjs` (`defaultProductLines` contre `calculs_ecran_expected.json`, 314/314) + `solar.agnrLignesDefaut.test.mjs::« T4-U3-006 — modèle agricole … »` (désignations résidentielles = `defaultProductLines`) + `PanneauAgricole.test.jsx::« résidentiel, même stock ⇒ la ligne onduleur est là »` | Dans le code, `lignesParDefautDuMarche(…, 'residentiel')` appelle tel quel `defaultProductLines`, dont la signature est inchangée. |
| 6 | « Persistance : relire un devis agricole enregistré sans Auto-remplir ⇒ aucune ligne onduleur ni batterie » | TEST (neuf) | `frontend/src/pages/ventes/DevisGeneratorEditionLead.test.jsx::« ACAL1263 — rouvrir un devis agricole enregistré : ses lignes de pompage, aucune ligne onduleur, batterie ni Smart Meter »` | Test NEUF (lot 42). Mutants dans `useGabaritMarche.js` : gabarit résidentiel posé à la réouverture ⇒ rouge « expected [] to have a length of 1 » ; gabarit ajouté ⇒ rouge « expected [ 'Onduleur réseau', … ] to deeply equal [] ». |
| 7 | « les 6 tests ci-dessus restent verts (appel sans marché = résidentiel) » | TEST | calculsEcran.golden, solar.agnrLignesDefaut, solar.ordreLignes (node, `# fail 0`), DevisGenerator.agnrRenommage, DevisGeneratorMarquesPinning, DevisGeneratorRename (dans les 14/14 vitest) | Tous verts. |
| 8 | « `features/ventes/golden/calculs_ecran_expected.json` inchangé » | TEST | `git log -- …/calculs_ecran_expected.json` | Dernier commit sur ce fichier : 30db04f48a (RGEN8), antérieur à T4-U3-006 ; le golden passe 314/314. |

Verdict : **cochable par tests**.

Sortie du rejeu (tests nommés ci-dessus) :

```
✓ src/pages/ventes/DevisGeneratorEditionLead.test.jsx > AGR420 — le pompage se pré-remplit des seules entrées du lead > ACAL1263 — ouvert sur un lead de pompage, le générateur n’a aucune ligne onduleur, batterie ni Smart Meter
✓ src/pages/ventes/DevisGeneratorEditionLead.test.jsx > T4-V2-002 — l’édition complète d’un devis agricole rouvre l’étude du lead > ACAL1263 — rouvrir un devis agricole enregistré : ses lignes de pompage, aucune ligne onduleur, ba
✓ src/pages/ventes/generator/PanneauAgricole.test.jsx > ACAL1263 — la table de départ suit le marché (useGabaritMarche) > agricole, stock chargé ⇒ la pompe, jamais onduleur / batterie / smart meter
✓ src/pages/ventes/generator/PanneauAgricole.test.jsx > ACAL1263 — la table de départ suit le marché (useGabaritMarche) > résidentiel, même stock ⇒ la ligne onduleur est là
```

## ACAL2054 — relever le niveau d'un BROUILLON resynchronisé
| # | Clause (citation courte, mot pour mot) | Verdict | Test nommé ou geste | Assertion qui la porte / remarque |
|---|---|---|---|---|
| 1 | « le porte au niveau courant » (fini quand) | TEST | `backend/django_core/apps/ventes/tests/test_acal_resync_parite.py::ResyncParite::test_acal2054_brouillon_ancien_niveau_releve_avant_les_etudes` | `brouillon.regles_calcul == REGLES_COURANTES` après POST `sync-devis` (voie du module). |
| 2 | « la ligne "Un seul chiffre de production" de "Prêt à envoyer ?" passe au vert » | TEST (neuf) | `backend/django_core/apps/ventes/tests/test_acal_resync_parite.py::ResyncParite::test_acal2054_un_seul_chiffre_passe_au_vert_apres_le_releve` | Test NEUF (lot 42), placé ici car `test_pret_a_envoyer.py` dépasse 2 000 lignes. Mutant : relevé du niveau retiré ⇒ rouge « ('un_seul_chiffre', 'a_regler') != ('un_seul_chiffre', 'ok') ». Reste à voir à l'écran : PA2.3. |
| 3 | « `regles_calcul` vaut `REGLES_COURANTES` avant le rafraîchissement des études » | TEST | cas #1 | Espion sur `rafraichir_etudes_du_devis` lisant la BASE : `vu[:1] == [REGLES_COURANTES]`. |
| 4 | « est écrit en base » | TEST | cas #1 | `refresh_from_db()` puis égalité ; trace `DevisActivity(field='regles_calcul', old=14, new=15)` affirmée. |
| 5 | « `production_annoncee_du_devis` rend `regles_a_jour` vrai » | TEST | cas #1 et `…::test_acal1709_brouillon_inchange_passe_au_niveau_courant` | `assertTrue(production_annoncee_du_devis(...)['regles_a_jour'])`. |
| 6 | « sur un devis SORTI du brouillon (envoyé…) le niveau ne bouge pas » | TEST | cas #1 | `envoye.regles_calcul == ancien` après `resynchroniser_conception` ; + envoyé repassé brouillon (`date_envoi` posée) gardé. |
| 7 | « … (…, accepté, signé) le niveau ne bouge pas » | TEST (neuf) | `backend/django_core/apps/ventes/tests/test_acal_resync_parite.py::ResyncParite::test_acal2054_accepte_et_signe_gardent_leur_niveau` | Test NEUF (lot 42), un cas par statut. Mutant : `statut != BROUILLON` remplacé par `== ENVOYE` ⇒ rouge sur accepté et sur signé. |
| 8 | « sur `inchange`, un brouillon est quand même relevé au niveau courant » | TEST | `…::test_acal1709_brouillon_inchange_passe_au_niveau_courant` | `brouillon.regles_calcul == REGLES_COURANTES`, `r.data['inchange']` faux, `MESSAGE_REGLES_RELEVEES`. |
| 9 | « (seule écriture, `update_fields`) » | FAUSSE ? | — | Sur `inchange`, le code relève le niveau PUIS rafraîchit les études (`resynchronisation.py:1660-1662`) et écrit une `DevisActivity` (l.1616-1620) : ce n'est pas la seule écriture ; le test l'épingle (`vu == [REGLES_COURANTES]`). Conforme au commentaire ACAL1709 (« ses études repartent de ce niveau ») et à D-ACAL-262 (vert si rien ne change), mais contraire à la lettre de la ligne : à trancher par l'orchestrateur (sans doute la ligne à réécrire, pas le code). |
| 10 | « et la ligne passe au vert » (sur inchange) | TEST (neuf) | `backend/django_core/apps/ventes/tests/test_acal_resync_parite.py::ResyncParite::test_acal2054_un_seul_chiffre_passe_au_vert_apres_le_releve` | Même test NEUF que le n° 2. |
| 11 | « un devis sorti du brouillon n'est jamais touché » (inchange) | TEST | `…::test_acal1709_brouillon_inchange_passe_au_niveau_courant` | Envoyé inchangé : `rendu['inchange']` vrai, `regles_calcul == ancien`, `etude_params` identique au JSON près. |
| 12 | Persistance « `Devis.regles_calcul` relu après la resynchronisation » | TEST | cas #1 et #8 | `refresh_from_db()` avant l'assertion. |
| 13 | Assertions existantes « `test_resync_inchange_ne_rafraichit_rien` : à garder vert » | TEST | `…::ResyncParite::test_resync_inchange_ne_rafraichit_rien` | Le devis naît au niveau 15 (`backend/django_core/apps/ventes/models.py:226` `default=15`, `REGLES_POSE_REELLE_2111 = 15`) ⇒ pas de relèvement ⇒ `inchange` vrai garde son sens. À rejouer. |
| 14 | « `apercu_resynchro.py` (l'aperçu ne doit pas écrire) » | TEST | `…::test_acal1709_brouillon_inchange_passe_au_niveau_courant` | Après GET `apercu-resync` : `regles_calcul == ancien` en base. |
| 15 | Jumeau « la voie `sync-layout` de ventes (même enveloppe, même effet attendu) » | TEST (neuf) | `backend/django_core/apps/ventes/tests/test_acal_resync_parite.py::ResyncParite::test_acal2054_voie_sync_layout_releve_aussi_le_brouillon` | Test NEUF (lot 42). Mutant : relevé du niveau retiré ⇒ rouge « 14 != 15 ». |
| 16 | Mutant « retirer l'écriture ⇒ échec » | TEST | cas #1 | `assertEqual(brouillon.regles_calcul, REGLES_COURANTES)` et l'espion échoueraient. |

Verdict : **défaut de ligne** — la clause n° 9 « (seule écriture, `update_fields`) » est fausse : sur `inchange`, le code relève le niveau, puis rafraîchit les études et écrit une trace à l'historique (voulu par ACAL1709 et D-ACAL-262, épinglé par un test). Le reste est couvert par tests ; l'écran (PA2.3) reste la preuve en direct.

Sortie du rejeu (tests nommés ci-dessus) :

```
test_acal1709_brouillon_inchange_passe_au_niveau_courant ... ok
test_acal2054_accepte_et_signe_gardent_leur_niveau ... ok
test_acal2054_brouillon_ancien_niveau_releve_avant_les_etudes ... ok
test_acal2054_un_seul_chiffre_passe_au_vert_apres_le_releve ... ok
test_acal2054_voie_sync_layout_releve_aussi_le_brouillon ... ok
test_resync_inchange_ne_rafraichit_rien ... ok
```

## ACAL2063 — garantie d'onduleur par option, lue sur l'option rendue
| # | Clause (citation courte, mot pour mot) | Verdict | Test nommé ou geste | Assertion qui la porte / remarque |
|---|---|---|---|---|
| 1 | « un devis qui propose deux onduleurs de garanties différentes imprime « Onduleur (option 1) » et « Onduleur (option 2) » avec leurs vraies durées » | TEST | `backend/django_core/apps/ventes/tests/test_qjr118_garanties_derivees.py::TestCe2e4GarantieOnduleurParOption::test_une_ligne_par_option_lue_sur_chaque_fiche` | `assertEqual(theme.warranties_for(d) onduleurs, {'Onduleur (option 1)': '10', 'Onduleur (option 2)': '5'})` (bande du premium). Le cas « deux options » n'est PAS dans `test_moteur_garanties_co2.py` comme le demandait « Test rouge d'abord » : il vit dans qjr118 / qjr121. |
| 2 | « un devis réduit à une seule option imprime la durée de son seul onduleur rendu » | TEST | `backend/django_core/apps/ventes/tests/test_moteur_garanties_co2.py::M6GarantiesResidentiellesTests::test_document_mono_lit_la_garantie_de_l_onduleur_rendu` | HTML rendu (`deux_options=False, sans_ok=False, avec_ok=True`, drapeau `CLE_OPTION_RENDUE`) : `assertIn("5 ans</b> — Onduleur")`, `assertNotIn("10 ans</b> — Onduleur")`. Le drapeau est bien posé par le builder : `test_drapeau_garanties_option_rendue_deplace_l_empreinte_du_pdf` (`_avec_regles_pose_reelle` ⇒ `CLE_OPTION_RENDUE is True`). Mutant « relire l'union » : `_annees_onduleur` rend None (deux durées), `assertIn("5 ans")` échoue. |
| 3 | « le premier imprime « Onduleur (option 1) 10 ans » et « Onduleur (option 2) 5 ans » » (120 / 60 mois) | TEST | `backend/django_core/apps/ventes/tests/test_qjr121_page3_tenant_marques.py::TestGarantieOnduleurParOption::test_niveau_15_chaque_option_sa_garantie_et_sa_marque` | Données à 120 / 60 mois : `assertIn("Onduleur (option 1) 10 ans, onduleur (option 2) 5 ans")`, badges « 10 ANS Onduleur (option 1) » / « 5 ANS Onduleur (option 2) » (page 3, lecture `lignes_garantie_onduleur`). Bande premium : ligne 1. |
| 4 | « le second imprime « Onduleur 5 ans » (l'option rendue seule) » | TEST | `…test_moteur_garanties_co2.py::M6GarantiesResidentiellesTests::test_document_mono_lit_la_garantie_de_l_onduleur_rendu` et `::test_niveaux_1_et_2_mono_lisent_l_onduleur_rendu` | Même assertion que n° 2 ; aux niveaux 1 et 2 aussi (sans drapeau, « 10 ans » d'avant : `assertIn("10 ans</b> — Onduleur", …(niveau))`). |
| 5 | « une option dont la fiche ne porte aucune durée est omise (jamais la durée d'un autre produit, CE2E4, M6) » | TEST | `…test_qjr118_garanties_derivees.py::TestCe2e4GarantieOnduleurParOption::test_option_sans_duree_omise_jamais_celle_de_l_autre` ; `…test_qjr121_page3_tenant_marques.py::TestGarantieOnduleurParOption::test_niveau_15_sans_garantie_ecrite_aucune_duree_inventee` | `assertEqual(…, {'Onduleur (option 2)': '5'})` ; `assertNotIn("option 2")`, `assertNotIn("Onduleur 10 ans")`. Cas « document à une option dont l'onduleur rendu n'a pas de durée » non joué (le code y omet : `theme.py:499-500`). |
| 6 | « l'artefact « deux onduleurs non optionnels dans la même option » garde son omission voulue » | TEST | `…test_moteur_garanties_co2.py::M6GarantiesResidentiellesTests::test_acal2063_artefact_deux_onduleurs_dans_la_meme_option_garde_son_omission` ; `::test_acal2063_artefact_deux_onduleurs_garde_son_omission_voulue` | Panier unique portant réseau 120 mois + hybride 60 mois, `sans_ok == avec_ok == True`, drapeau ouvert : `assertNotIn("— Onduleur", html)` et `drapeau_garanties_option_rendue(base, False) == {}`. La note « Non cochée … n'est jouée par aucun test » de la ligne du plan est donc périmée. |
| 7 | « les devis déjà envoyés prennent la ligne à leur prochaine régénération (D-ACAL-181) » | TEST (neuf) | `backend/django_core/apps/ventes/tests/test_moteur_garanties_co2.py::M6GarantiesResidentiellesTests::test_drapeau_garanties_option_rendue_deplace_l_empreinte_du_pdf` | Assertion NEUVE (lot 42) : un devis `envoye` reçoit le drapeau de rendu. Mutant : drapeau réservé au brouillon dans `rib_devis_final.drapeaux_rendu` ⇒ rouge « None is not True ». |
| 8 | « les signés électroniquement ne bougent pas » | TEST | `…test_moteur_garanties_co2.py::M6GarantiesResidentiellesTests::test_drapeau_garanties_option_rendue_deplace_l_empreinte_du_pdf` ; `::test_document_mono_signe_avant_le_retrait_garde_son_rendu` | `signe_avant_retrait_reel` simulé à True ⇒ `assertNotIn(CLE_OPTION_RENDUE, signe)` (empreinte inchangée) ; `drapeau_garanties_option_rendue(base, True) == {}` et sans drapeau la bande lit l'union d'avant (`assertNotIn("— Onduleur")`). |
| 9 | « Persistance : … aucune écriture, la ligne est recalculée à chaque rendu depuis les fiches » | TEST (indirect) | `…test_moteur_garanties_co2.py::M6GarantiesResidentiellesTests` (classe `SimpleTestCase`) | Une écriture en base lèverait dans un `SimpleTestCase` ; le rendu dépend des seules données (`theme._lignes_onduleur`, fonction pure). Aucun test ne rend deux fois pour comparer. |
| 10 | « Assertions existantes : `test_moteur_garanties_co2.py` … » (restent vertes) | TEST (à rejouer) | `backend/django_core/apps/ventes/tests/test_moteur_garanties_co2.py` (module entier) | À rejouer par l'orchestrateur ; non lancé ici (consigne). |

Geste (preuve en direct, non comptée) : `/proposal` des devis 75, 125 et 412 du contrôle 2 régénérés, bande « Nos garanties » : deux options ⇒ « 10 ans — Onduleur (option 1) » et « 5 ans — Onduleur (option 2) » ; rangé « Avec batterie » seul ⇒ « 5 ans — Onduleur ».

Verdict : **cochable par tests** ; les PDF des devis 75, 125 et 412 restent la preuve en direct.

Sortie du rejeu (tests nommés ci-dessus) :

```
test_acal2063_artefact_deux_onduleurs_dans_la_meme_option_garde_son_omission ... ok
test_acal2063_artefact_deux_onduleurs_garde_son_omission_voulue ... ok
test_document_mono_lit_la_garantie_de_l_onduleur_rendu ... ok
test_document_mono_signe_avant_le_retrait_garde_son_rendu ... ok
test_drapeau_garanties_option_rendue_deplace_l_empreinte_du_pdf ... ok
test_niveau_15_chaque_option_sa_garantie_et_sa_marque ... ok
test_niveau_15_sans_garantie_ecrite_aucune_duree_inventee ... ok
test_niveaux_1_et_2_mono_lisent_l_onduleur_rendu ... ok
test_option_sans_duree_omise_jamais_celle_de_l_autre ... ok
test_une_ligne_par_option_lue_sur_chaque_fiche ... ok
```

## ACAL1217 — une page : adresse sans ville répétée, téléphone formaté
| # | Clause (citation courte, mot pour mot) | Verdict | Test nommé ou geste | Assertion qui la porte / remarque |
|---|---|---|---|---|
| 1 | « le PDF une page du devis 72 n'écrit plus « Agadir, Agadir » et montre « +212 6 … » » | TEST | `backend/django_core/apps/ventes/tests/test_quote_engine_amot20_onepage_dernier_bloc.py::OnepageAdresseTelephoneAcal1217Tests::test_brouillon_adresse_sans_ville_repetee_et_telephone_formate` | HTML exact du une-page (`legacy.render_html_for`, `pdf_mode='onepage'`) avec adresse « Agadir, Agadir » : `assertNotIn('Agadir, Agadir')`, `assertIn('margin-top:2px;">Agadir</div>')`, `assertIn('+212 6 12 34 56 78')`, `assertNotIn('0612345678')`. Mutant « retirer `join_meta` » ⇒ échec. Geste : `/proposal` une page du devis 72 brouillon. |
| 2 | « l'adresse imprimée est « Quartier Founty, Agadir » » (adresse + ville « Agadir ») | TEST | même test (dernière assertion) | `assertIn('margin-top:2px;">Quartier Founty, Agadir</div>', self._html('Quartier Founty, Agadir'))` (ville `client_city='Agadir'`). |
| 3 | « le téléphone est formaté comme au premium » | TEST | même test | `assertIn('+212 6 12 34 56 78')`. Même formateur que le premium : `ci/onepage.py::telephone` → `ci/couverture.py::format_telephone`, lu aussi par `residential/cover.py:84-87` (une seule définition, `git grep format_telephone`). |
| 4 | « un devis ENVOYÉ (drapeau de rendu posé par migration …) garde le texte reçu, à l'octet » | TEST | `…::OnepageAdresseTelephoneAcal1217Tests::test_envoye_flagge_garde_le_texte_recu` | Étude portant `regles_pdf_historique_lot10` : `assertIn('…">Agadir, Agadir</div>')`, `assertIn('…">0612345678</div>')`, `assertNotIn('+212 6 12 34 56 78')`. « À l'octet » porté par fragments, pas par un HTML de référence d'avant la tâche. |
| 5 | « drapeau de rendu posé par migration sur les non-brouillons » | TEST (neuf) | `backend/django_core/apps/ventes/tests/test_quote_engine_amot20_onepage_dernier_bloc.py::OnepageAdresseTelephoneAcal1217Tests::test_migration_0164_ne_marque_que_les_non_brouillons` | Test NEUF (lot 42). Mutant : filtre des brouillons retiré de la migration 0164 ⇒ rouge « expected call not found ». |
| 6 | « Persistance : rendre deux fois ⇒ même PDF » | TEST | `…::test_acal1217_brouillon_rendu_deux_fois_meme_rendu` ; `…::test_envoye_flagge_garde_le_texte_recu` | `assertEqual(premier, second)` sur le HTML (brouillon) ; `assertEqual(html, self._html(…, historique=True))` (envoyé). HTML, pas PDF binaire. |
| 7 | « Persistance : … envoyé : identique à avant la tâche » | FAUSSE ? (écart voulu) | `…::test_drapeau_pdf_lot10_sans_coupure_datee` ; `…::test_drapeau_pdf_lot10_dans_la_charge_seulement_si_le_rendu_change` | Un envoyé au une-page dont l'étude est VIDE reçoit `pdf_lot10_neuf` (`ci/onepage.py:27-40`, `drapeau_pdf_lot10_rendu`) et imprime le texte corrigé ; les deux tests l'affirment (`(envoye, {'etude': {}, 'pdf_mode': 'onepage'}, neuf)`). Écart couvert par D-ACAL-181 (`docs/audits/decisions.yml:6714`, réponse `partout_des_maintenant`, 05/12/2026), postérieur à la ligne. Un envoyé à étude non vide garde bien le texte reçu (n° 4). |
| 8 | « Assertions existantes : `test_quote_engine_amot20_onepage_dernier_bloc.py` (reste vert, envoyés à l'octet) ; `test_qjr162_replis_renderer.py` relu » | TEST (à rejouer) | modules nommés | À rejouer ; non lancés ici. |

Verdict : **défaut de ligne** — la clause n° 7 « envoyé : identique à avant la tâche » n'est plus vraie pour un envoyé dont l'étude est vide : il imprime le texte corrigé, voulu par D-ACAL-181 et épinglé par deux tests. La ligne est à amender.

Sortie du rejeu (tests nommés ci-dessus) :

```
test_acal1217_brouillon_rendu_deux_fois_meme_rendu ... ok
test_brouillon_adresse_sans_ville_repetee_et_telephone_formate ... ok
test_drapeau_pdf_lot10_dans_la_charge_seulement_si_le_rendu_change ... ok
test_drapeau_pdf_lot10_sans_coupure_datee ... ok
test_envoye_flagge_garde_le_texte_recu ... ok
test_migration_0164_ne_marque_que_les_non_brouillons ... ok
```

## ACAL2085 — liste des devis : chemin léger, requêtes bornées
| # | Clause (citation courte, mot pour mot) | Verdict | Test nommé ou geste | Assertion qui la porte / remarque |
|---|---|---|---|---|
| 1 | « une page de la liste des devis se sert en moins de 2 s avec des lignes conçues à deux options » | ÉCRAN (mesure) | Pile : ouvrir la liste des devis avec 25 lignes conçues à deux options, lire le temps de la requête de liste dans les outils du navigateur (cible : moins de 2 s). | Aucun test de temps (instable en CI, non écrit). Mesuré ici sur le jeu du test : 0,5 s, 22 requêtes. |
| 2 | « Given une page de 25 devis dont des lignes conçues à deux options » | TEST | `backend/django_core/apps/calepinage/tests/test_calx390_budgets_requetes.py::LignesLuesUneFoisTest::test_q_la_page_de_liste_coute_autant_a_5_qu_a_25_lignes_concues` | `assertEqual((len(lignes_5), len(lignes_25)), (5, 25))`, devis à `LIGNES_DEUX_OPTIONS` (réseau + hybride + batterie, scénario « Les deux »), `assertGreaterEqual(len(self._calepinages_frais()), 10)`, `roi` servi. |
| 3 | « Then la page se sert en moins de 2 s » | ÉCRAN (mesure) | Pile : ouvrir la liste des devis avec 25 lignes conçues à deux options, lire le temps de la requête de liste dans les outils du navigateur (cible : moins de 2 s). | Aucun test de temps (instable en CI, non écrit). Mesuré ici sur le jeu du test : 0,5 s, 22 requêtes. |
| 4 | « avec un nombre de requêtes borné » | TEST | `…::LignesLuesUneFoisTest::test_q_la_page_de_liste_coute_autant_a_5_qu_a_25_lignes_concues` ; `…::test_o_la_liste_des_devis_ne_publie_pas_le_resultat_entier` | `assertEqual(len(capture_25…), len(capture_5…))` (budget constant) et mutant `page_de_liste → lignes_lues_une_fois` ⇒ `≥ 25` requêtes de plus ; test_o : `par_ligne ≤ BORNE_PAR_LIGNE_CONCUE (8)`, `call_count == 0` sur `cles_ecart_devis`, `bloc_production_devis`, `bloc_conception`, et `lignes_5 == complet_5` (contrat « la liste garde ses champs »). |
| 5 | « Persistance : n/a — lecture » | TEST | `…::LignesLuesUneFoisTest::test_r_la_page_de_liste_ne_met_aucun_calcul_en_file` | `assertEqual(mises_en_file, 0)` ; mutant `production_servie_seule → resultat_calepinage` ⇒ `≥ len(frais)`. |
| 6 | « Assertions existantes : `test_calx390_budgets_requetes.py` et `test_quote_engine_amot15_etude_une_chaine.py` restent verts » | TEST (à rejouer) | modules nommés | À rejouer ; non lancés ici. |

Remarques hors clauses : « Jumeaux : le détail d'un devis garde le calcul complet » : le code le garantit (`serializers.py::_display`, `productible_de_liste` ouvert seulement si `self.parent is not None`), mais aucun test n'échouerait si le détail prenait le chemin léger (test_p compare la liste au détail, pas le chemin du détail). Le « mutant : recalculer le productible par ligne » est joué (test_o, docstring : `resultat_servi` rendu à `_servi_pour_le_contrat` ⇒ espions > 0).

Verdict : **attend la mesure sur la pile** — aucun test n'affirme « moins de 2 s » (un test de temps serait instable en CI, non écrit). Mesuré dans cette session sur le jeu du test, 25 lignes conçues à deux options : 0,5 s la page, 22 requêtes. Le budget de requêtes, lui, est testé.

Sortie du rejeu (tests nommés ci-dessus) :

```
test_o_la_liste_des_devis_ne_publie_pas_le_resultat_entier ... ok
test_q_la_page_de_liste_coute_autant_a_5_qu_a_25_lignes_concues ... ok
test_r_la_page_de_liste_ne_met_aucun_calcul_en_file ... ok
```

## ACAL2084 — commande à blanc des verdicts de démarrage
| # | Clause (citation courte, mot pour mot) | Verdict | Test nommé ou geste | Assertion qui la porte / remarque |
|---|---|---|---|---|
| 1 | « une commande à blanc liste, sans rien écrire, les couples du catalogue dont le verdict change » | TEST (neuf) | `backend/django_core/apps/ventes/tests/test_pvcompat_verdicts.py::CommandeMesureVerdictsDemarrageTest::test_la_commande_liste_les_couples_de_la_societe_demandee_sans_ecrire` | Test NEUF (lot 42) : la commande elle-même, par slug et par identifiant, sortie lue, aucun produit écrit, société inconnue refusée. Mutant : catalogue d'une autre société ⇒ rouge. |
| 2 | « Given le catalogue d'une société » | TEST (neuf) | `backend/django_core/apps/ventes/tests/test_pvcompat_verdicts.py::CommandeMesureVerdictsDemarrageTest::test_la_commande_liste_les_couples_de_la_societe_demandee_sans_ecrire` | Même test NEUF : le catalogue lu est celui de la société demandée ; l'onduleur d'une autre société est absent de la sortie. Le filtre du catalogue lui-même reste celui de `catalogue_de_la_societe` (doublé dans ce test). |
| 3 | « Then elle liste, par couple, l'ancien et le nouveau verdict » | TEST | `backend/django_core/apps/ventes/tests/test_pvcompat_verdicts.py::MesureVerdictsDemarrageTest::test_comptes_sur_un_petit_jeu` | `bas_mppt` : `[('Onduleur declare', STATUT_INCOMPATIBLE)]` (champ `actuel`) ; `ancien_90_v` : `[('Onduleur muet', STATUT_INCOMPATIBLE)]` (champ `variante`) ; `statuts` : un incompatible. Chaque entrée porte les deux champs (`mesurer` l.65-66) mais le test n'en vérifie qu'un par variante. La variante `ancien_90_v` reproduit bien la règle d'avant `5b0b705c42` (v_min 90 V quand la fiche est muette, `git show 5b0b705c42`). Mutant « ignorer la borne basse » : l'onduleur déclaré à 90 V ne serait plus incompatible ⇒ `statuts.get(INCOMPATIBLE) == 1` échoue. |
| 4 | « et n'écrit rien » | TEST | `…::MesureVerdictsDemarrageTest::test_aucune_ecriture_et_la_lecture_de_fenetre_est_restituee` ; `…::test_la_lecture_est_restituee_meme_si_un_verdict_leve` | `save` simulé qui lève, fiches inchangées (`vars(o.fiche_technique)`), `cp.fenetre_onduleur_pour_produit` restituée, même sur exception. L'annulation de transaction de `handle` n'est pas testée (voir n° 1). |
| 5 | « Persistance : aucune — lecture seule » | TEST | mêmes tests que n° 4 | Idem. |
| 6 | « Assertions existantes : `test_pvcompat_verdicts.py` reste vert » | TEST (à rejouer) | module nommé | À rejouer ; non lancé ici. « Sans montant » : `test_la_sortie_ne_contient_aucun_prix` (prix de vente seul). |

Verdict : **cochable par tests**.

Sortie du rejeu (tests nommés ci-dessus) :

```
test_aucune_ecriture_et_la_lecture_de_fenetre_est_restituee ... ok
test_comptes_sur_un_petit_jeu ... ok
test_la_commande_liste_les_couples_de_la_societe_demandee_sans_ecrire ... ok
test_la_lecture_est_restituee_meme_si_un_verdict_leve ... ok
test_la_sortie_ne_contient_aucun_prix ... ok
```

## ACAL1239 — économie de l'atelier = économie du PDF
| # | Clause (citation courte, mot pour mot) | Verdict | Test nommé ou geste | Assertion qui la porte / remarque |
|---|---|---|---|---|
| 1 | « les deux chiffres sont égaux à composition égale » (fini quand) — arrondi | TEST | `backend/django_core/apps/ventes/tests/test_chiffrage_conception.py::ChiffrerConceptionTest::test_acal1239_sans_devis_puis_avec_devis_meme_economie` | `[round(a) for a in atelier] == [pdf, pdf]` : même bloc horaire lu par `conception/valeurs._bilan` et par `pricing.calculate_savings_roi(...)['eco_s_ann']`. |
| 2 | « When on lit le chiffrage de l'atelier, puis on génère le devis et on lit son PDF » | TEST (neuf) | `backend/django_core/apps/ventes/tests/test_chiffrage_conception.py::ACAL1239AtelierPuisDevisEnBaseTest::test_acal1239_atelier_puis_devis_genere_meme_economie_annee_1` | Test NEUF (lot 42), en base : atelier 9 687,91 puis devis généré, PDF 9 688, production 7 876 des deux côtés. Mutant : pose servie ignorée par le devis ⇒ rouge « 9688 != 9177 ». Non reproduit : pas de défaut. |
| 3 | « Then l'économie année 1 de l'atelier et celle du PDF sont égales à l'arrondi près du PDF » | TEST | cas #1 | idem #1, pour un bloc donné. |
| 4 | « sinon l'atelier sert la même porte que le PDF » | TEST | cas #1 | Branche conditionnelle sans objet : l'égalité tient (« non reproduit », commit `15f1ff78fa`). |
| 5 | Persistance « relire ⇒ même chiffrage » | TEST | `…::ChiffrerConceptionTest::test_deux_appels_rendent_la_meme_reponse` | `un == deux`. |
| 6 | Assertions existantes « `test_chiffrage_conception.py` reste vert » | TEST | module entier | À rejouer. |
| 7 | Jumeau « `_depuis_devis` (survivant avec devis lié) » | FAUSSE ? | — | `_depuis_devis` / `_depuis_lead` n'existent plus (`git grep` sous `backend/django_core/apps/ventes` : aucun résultat) ; `backend/django_core/apps/ventes/domain/chiffrage_conception.py::chiffrer_conception` lit toujours la conception rangée, avec ou sans devis lié (ADEV153). La ligne décrit un état disparu ; sans effet sur le verdict « non reproduit ». |

Verdict : **cochable par tests**, « non reproduit » (le jumeau `_depuis_devis` cité par la ligne n'existe plus).

Sortie du rejeu (tests nommés ci-dessus) :

```
test_acal1239_atelier_puis_devis_genere_meme_economie_annee_1 ... ok
test_acal1239_sans_devis_puis_avec_devis_meme_economie ... ok
test_deux_appels_rendent_la_meme_reponse ... ok
✓ src/features/calepinage/BoutonDevis.test.jsx > BoutonDevis (CAL38) > ACAL1239 — pose pas encore simulée (409 « simulation_en_cours ») : la phrase servie en clair, le bouton reste là pour réessayer
```

## ACAL1238 — le kit de fixation suit les affleurants, jamais 0
| # | Clause (citation courte, mot pour mot) | Verdict | Test nommé ou geste | Assertion qui la porte / remarque |
|---|---|---|---|---|
| 1 | « la ligne "kit de fixation" ne doit jamais retomber à 0 » (fini quand) | TEST | `backend/django_core/apps/ventes/tests/test_qjr403_quantites_soeurs.py::ACAL1238LeKitSuitLesAffleurants::test_acal1238_kit_au_role_structure_suit_les_affleurants_jamais_0` | Kit au rôle `structure_acier` (le soupçon du constat) ⇒ `'10'`, pas `'0'`. |
| 2 | « Then la ligne "kit de fixation" suit les panneaux affleurants (10) » | TEST | `…::ACAL1238LeKitSuitLesAffleurants::test_tout_affleurant_8_vers_10_le_kit_a_10` | `_appliquer_preseance_quantite` niveau 15, calepinage 10 affleurants ⇒ kit `'10'`. |
| 3 | « jamais 0 » | TEST | cas #1 | idem. |
| 4 | « When le commercial passe à 10 panneaux (réécriture des quantités sœurs) » — voie de la retouche à l'écran | TEST (neuf) | `backend/django_core/apps/ventes/tests/test_qjr403_quantites_soeurs.py::T4X4001PanneauxRetouchesALEcran::test_acal1238_retouche_8_vers_10_tout_affleurant_le_kit_suit_jamais_0` | Test NEUF (lot 42) sur le second appelant. Mutant : affleurants passés à 0 ⇒ rouge « (10.00, 8.00) != (10, 10) ». |
| 5 | « au niveau 14, rien ne change » | TEST | `…::ACAL1238LeKitSuitLesAffleurants::test_niveau_14_le_kit_inchange` | Kit reste `'8'`. |
| 6 | Persistance « réécrire deux fois ⇒ mêmes quantités » | TEST | `…::ACAL1238LeKitSuitLesAffleurants::test_reecrire_deux_fois_donne_les_memes_quantites` | Seconde application égale à la première. |
| 7 | Assertions existantes « `test_qjr403_quantites_soeurs.py` reste vert » | TEST | module entier à rejouer | Non lancé ici. |
| 8 | Mutant « forcer le rôle structure ⇒ 0, échec » | TEST | cas #1 | Le cas pose `role_devis='structure_acier'`. |

Verdict : **cochable par tests** (la ligne annonce un appelant, il y en a deux ; les deux sont maintenant testés).

Sortie du rejeu (tests nommés ci-dessus) :

```
test_acal1238_kit_au_role_structure_suit_les_affleurants_jamais_0 ... ok
test_acal1238_retouche_8_vers_10_tout_affleurant_le_kit_suit_jamais_0 ... ok
test_niveau_14_le_kit_inchange ... ok
test_reecrire_deux_fois_donne_les_memes_quantites ... ok
test_tout_affleurant_8_vers_10_le_kit_a_10 ... ok
```

## ACAL1260 — plaque (kW des CV), alimentation et heures actuelles reprises du lead
| # | Clause | Verdict | Test nommé ou geste | Assertion / remarque |
|---|---|---|---|---|
| 1 | « le lead 151 (7,5 CV, triphasé 380 V, 8 h) ouvre le générateur avec ces trois champs remplis » | FAUSSE ? | Geste : lead 151 ⇒ générateur ⇒ « Pompe existante conservée » ⇒ lire « Plaque : puissance (kW) ». | L'un des trois champs, le kW, reste vide par choix (voir ligne 2). Alimentation et heures : lignes 4 et 5. |
| 2 | « « Plaque : puissance (kW) » vaut 5,5 (7,5 × 0,7355, arrondi d'affichage seulement) » | FAUSSE ? | Les tests affirment le CONTRAIRE : `entreesPompageLead.test.mjs::« ACAL1260 — CV seuls : rien n'est écrit dans le kW de plaque … »` (`'plaque.kw' in res.saisie` === false) ; `PanneauAgricole.test.jsx::« pompe existante, CV seul : le kW dérivé des CV se lit, marqué dérivé, champ laissé vide »` (`gen-plaque-kw.value === ''`). | `frontend/src/features/ventes/quote/entreesPompageLead.js:202-206` (« CV seul … RIEN n'est écrit dans « Plaque : puissance (kW) » ») ; `frontend/src/pages/ventes/generator/PanneauAgricole.jsx:514-516,536-538` : le champ reste vide, avec seulement un texte indicatif `≈ 5,5 (dérivé des CV)` tiré de `pompe.kw_derive` servi (`backend/django_core/core/pompage/conception.py:595-608`). Le serveur ne fait pas un « arrondi d'affichage » mais une normalisation IEC (D-AGM-1, `kw_normalise_depuis_cv`) : 7,5 CV ⇒ 5,5, mais 12,5 CV ⇒ 9,19. Le test dans sa forme du texte (« le kW de plaque est tiré des CV et la provenance le dit », f6bbf80d34) a été remplacé par son inverse dans d0bfd5193c. Décision qui justifierait le champ vide : AUCUNE dans `docs/audits/decisions.yml` ni `docs/claude-memory/` (grep `ACAL1260\|kw_derive\|kW de plaque\|relever sur la plaque`). La plus proche, `D-AGM-1` (decisions.yml:2824), dit : « CV ramené à la puissance normalisée IEC la plus proche quand l'écart relatif est ≤ 2 % … ; pompe et variateur affichent le même kW ». Elle fixe le calcul, pas le champ vide. `calepinage-decisions-fondateur.md:90` est marqué « FAITS TROUVÉS, PAS des décisions ». Le choix n'est justifié que dans le message de d0bfd5193c et la note du contrat `apps/ventes/contract_samples/etude_pompage_preview.json:1321` (« JAMAIS écrit dans `plaque.kw` … l'alerte `kw_plaque_a_relever` reste levée »). Côté serveur, `core/tests/test_agr118_pompe_existante.py::PompeExistante::test_cv_seul_sert_le_kw_derive_sans_l_ecrire_dans_la_plaque` (non lancé, consigne). |
| 3 | « avec la provenance « tiré des CV du lead » » | FAUSSE ? | `entreesPompageLead.test.mjs::« ACAL1260 — CV seuls … »` affirme `provenances.filter(pompe_actuelle_kw).length === 0` | Pas d'entrée dans « Valeurs reprises de la fiche lead ». Le seul texte affiché est la note `PanneauAgricole.jsx:541` « ≈ … kW dérivé des CV, à relever sur la plaque. » (provenance serveur, pas « du lead »). |
| 4 | « l'alimentation est « tri » » | TEST | `features/ventes/quote/sizingReducer.test.mjs::« LEAD_APPLIQUE (ACAL1260) : la tension seule (380 V / 230 V) déduit l'alimentation … »` + `entreesPompageLead.test.mjs::« ACAL1260 — tension seule … »` et `« ACAL1260 — corps envoyé (7,5 CV, 380 V, pompe existante) … »` | `pompeAlim` = 'tri' pour 380 ; `saisie['plaque.phases']` = 'tri' ; `corps.plaque.phases` = 'tri', `corps.plaque.cv` = 7.5. Sorties `ok 25`, `ok 10`, `ok 11`. |
| 5 | « les heures de pompage ACTUELLES valent 8 » | TEST | `entreesPompageLead.test.mjs::besoin::test_debit_et_heures_de_la_pompe_actuelle_font_le_besoin` | `res.saisie['besoin.heures_actuelles_jour'] === '8'` puis `suivant.besoin.heures_actuelles_jour === '8'` (`ok 4`). Le cas « heures seules, sans débit actuel » n'affirme pas la valeur 8 (`test_heures_seules_…` ne vérifie que l'absence de mode). Mécanisme antérieur (T4-U3-022, `BESOIN_PAR_COLONNE`). |
| 6 | « les heures de pompage SOLAIRE restent vides » | TEST (neuf) | `frontend/src/features/ventes/quote/entreesPompageLead.test.mjs::« ACAL1260 — heures du lead : seules les heures ACTUELLES sont remplies, aucune heure de pompage solaire »` | Test NEUF (lot 42). Mutant : `pompage_heures_jour` rangé dans une clé d'heures de l'écran ⇒ « not ok 12 ». |
| 7 | « une donnée absente n'écrit rien » | TEST | `entreesPompageLead.test.mjs::debit_forage::test_origine_jamais_inventee` + `« ACAL1260 — tension seule … »` | Colonne vide ⇒ `null` ; tension 300 V ⇒ pas de `plaque.phases` ; tension 12 V ⇒ `pompeAlim` inchangé (sizingReducer). |
| 8 | « Persistance : enregistrer le devis puis le relire ⇒ les trois valeurs reprises sont celles enregistrées » | TEST (neuf) | `frontend/src/pages/ventes/DevisGeneratorEditionLead.test.jsx::« ACAL1260 — phases de plaque et heures actuelles ENREGISTRÉES se rouvrent et priment sur le lead »` | Test NEUF (lot 42), pour les phases et les heures (le kW de plaque n'est pas écrit : voir clauses FAUSSE ?). Mutant : `appliquerEntreesPompage` écrase la saisie enregistrée ⇒ rouge « expected 'tri' to be 'mono' ». |
| 9 | « cas « pompe_actuelle_cv jamais dans un CV cible » et « heures solaires jamais remplies » restent verts » | NON COUVERTE | — | Ces deux cas N'EXISTENT PAS : `grep -n "^test("` donne 11 cas, aucun de ce nom, et `git log -p` du fichier montre que ni l'un ni l'autre n'a jamais été ajouté. Le fichier est vert (11/11), mais l'assertion citée par la ligne n'existe pas. |

Verdict : **défaut** — la clause « Plaque : puissance (kW) = 5,5 » et sa provenance « tiré des CV du lead » ne sont pas tenues : le code n'écrit volontairement rien dans ce champ (`entreesPompageLead.js`, commentaire ACAL1260 ; choix du commit d0bfd5193c). Aucune décision ne le justifie dans `docs/audits/decisions.yml` ni dans `docs/claude-memory/` ; la plus proche, D-AGM-1, fixe le calcul du kW, pas le champ vide. Les deux « assertions existantes » citées par la ligne n'ont jamais existé. À trancher : écrire le kW, ou réécrire la ligne.

Sortie du rejeu (tests nommés ci-dessus) :

```
test_cv_seul_sert_le_kw_derive_sans_l_ecrire_dans_la_plaque ... ok
✓ src/pages/ventes/DevisGeneratorEditionLead.test.jsx > T4-V2-002 — l’édition complète d’un devis agricole rouvre l’étude du lead > ACAL1260 — phases de plaque et heures actuelles ENREGISTRÉES se rouvrent et priment sur le lead
ok 9 - ACAL1260 — CV seuls : rien n'est écrit dans le kW de plaque (le serveur dérive, l'alerte reste levée)
ok 10 - ACAL1260 — tension seule : les phases de plaque suivent la règle de l'alimentation ; ambiguë ⇒ rien ; phases relevées prioritaires
ok 11 - ACAL1260 — corps envoyé (7,5 CV, 380 V, pompe existante) : CV et phases partent, aucun kW de plaque
ok 12 - ACAL1260 — heures du lead : seules les heures ACTUELLES sont remplies, aucune heure de pompage solaire
ok 23 - LEAD_APPLIQUE (ACAL1260) : sans raccordement, les phases de la pompe actuelle sélectionnent l'alimentation
ok 24 - LEAD_APPLIQUE (ACAL1260) : « Électricité au forage » de la fiche choisit la tension d’alimentation (forme servie du lead agricole)
ok 25 - LEAD_APPLIQUE (ACAL1260) : la tension seule (380 V / 230 V) déduit l'alimentation ; ambiguë ⇒ rien ; phases prioritaires
```

## ACAL2062 — refus du calepinage en clair, garde par classe
| # | Clause (citation courte, mot pour mot) | Verdict | Test nommé ou geste | Assertion qui la porte / remarque |
|---|---|---|---|---|
| 1 | « chaque classe de refus (modèle, sérialiseur, 400/409 d'une vue, exception nommée d'un service) dit en français… » — lecture par la garde | TEST | `scripts/tests/test_check_calepinage_refus_clairs.py::RefusClairsTests::test_un_message_en_clair_passe_dans_chaque_classe` | `lus == {modele:1, serialiseur:1, vue:1, service:1}` : un message lu par classe. Exécuté : OK. |
| 2 | « … et dans quel champ » | TEST (neuf) | `backend/django_core/apps/calepinage/tests/test_models.py::RattachementTest::test_acal2062_refus_du_modele_et_du_serialiseur_en_mots_d_ecran` | Test NEUF (lot 42) : refus réels de `Calepinage.clean()` et de `CalepinageSerializer.validate`, champ nommé en mots de l'écran. Mutants : « Client » remplacé par `client_id` ⇒ rouge, dans le modèle puis dans le sérialiseur. |
| 3 | « la garde échoue au premier message qui porte un code ou un identifiant » | TEST | `…::RefusClairsTests::test_un_code_ou_un_numero_fait_echouer_en_nommant_fichier_et_message` | `E_PLAGE`, `Erreur 409`, `plafond_kw` ⇒ 3 dettes, 3 erreurs. Exécuté : OK. Mutant rejoué sur copie : 1 erreur. |
| 4 | Given « plage horaire incohérente » ⇒ français, sans nom technique | TEST | `backend/django_core/apps/calepinage/tests/test_calx190_autoconsommation.py::PlagesPlafondInjectionTest::test_acal2062_aucun_refus_de_plage_ne_cite_un_nom_technique` | 7 saisies fausses : `assertNotRegex(message, r'[a-z]+_[a-z]+\|\b40[09]\b')` + mots de métier. Classe = celle de la ligne 242 (le cas est l.336). |
| 5 | Given « valeur hors borne » | TEST | `backend/django_core/apps/calepinage/tests/test_acal_batterie_declaration.py::RefusEnMotsHorsReseauTest::test_aucun_refus_ne_sert_un_nom_technique_ni_none_ni_null` | `soc_arret_pct=101`, `heures_max_par_jour=25`… : libellé d'écran présent, aucun snake_case / None / null. |
| 6 | Given « champ manquant » | TEST | même cas | Corps sans `soc_arret_pct` ⇒ `champ` exact + « S’arrête à ». |
| 7 | Given « dessin trop grand » (ACAL1749 volet b, classe vue) | NON COUVERTE | — | Aucun refus « dessin trop grand » trouvé : `git grep ACAL1749 -- B/apps/calepinage` vide. Dépend d'ACAL1749 ; à ajouter dans `backend/django_core/apps/calepinage/tests/` (module de l'import de dessin, `services/io_layout.py`) quand le refus existe. |
| 8 | « sans "400", "409", sans code en majuscules ni identifiant en snake_case » (vue) | TEST | `backend/django_core/apps/calepinage/tests/test_acal_releve_cote_pan.py::AppliquerCotePanTest::test_cote_a_confirmer_refusee` | `assertIn('à confirmer (déduite par fermeture)')`, `assertNotIn('A_CONFIRMER')`. |
| 9 | « la garde lit les littéraux de message de chaque classe et échoue en nommant fichier et message » | TEST | cas #3 | `any("services/plages.py" in e and "E_PLAGE" in e …)`. |
| 10 | « passif gelé dans `refus_calepinage_allow.txt`, qui ne peut que RÉTRÉCIR » — nouvelle dette refusée, clé morte refusée | TEST | `…::RefusClairsTests::test_le_passif_gele_passe_et_une_cle_morte_echoue` + cas #3 (`verifier(dettes, set())`) | Clé morte ⇒ 1 erreur ; dette absente du passif ⇒ erreur. |
| 11 | « mêmes options `--write-baseline` » (refuse d'ajouter) | TEST (neuf) | `scripts/tests/test_check_calepinage_refus_clairs.py::RefusClairsTests::test_write_baseline_refuse_d_ajouter_une_dette` | Test NEUF (lot 42). Mutant : `autoriser_croissance=True` ⇒ rouge « 0 != 1 : Base réécrite ». |
| 12 | « sortie qui dit combien de sources ont été lues » | TEST (neuf) | `scripts/tests/test_check_calepinage_refus_clairs.py::RefusClairsTests::test_main_dit_combien_de_sources_ont_ete_lues` | Test NEUF (lot 42). Mutant : compte des dettes imprimé à la place ⇒ rouge. |
| 13 | « une entrée de garde, fin de liste » dans `scripts/ci_guards.py` | TEST | lecture `scripts/ci_guards.py:739-745` | Les deux entrées (garde + son test) sont les dernières avant `],`. Pas un test, constat de lecture. |
| 14 | Persistance « sans objet » | TEST | — | Sans objet. |
| 15 | Assertions existantes « tests qui épinglent un message de refus : à réaligner dans le même commit » | TEST | `test_acal_releve_cote_pan.py` réaligné dans `7294430385` ; échantillons de contrat modifiés (`calepinage_etiquettes.json`, `calepinage_projet_json.json`, `calepinage_releve.json`) | Les anciennes phrases (« tag_id : », « « tag_id » », « format_version » vaut », « est A_CONFIRMER ») ne se trouvent plus nulle part sous `backend` ni `frontend/src` (git grep vide). Les tests de contrat qui lisent ces échantillons sont à rejouer. |
| 16 | « Contrat partagé : un test de chaque côté quand un écran épingle un message » | TEST | git grep `frontend/src` des anciennes phrases : vide | Aucun écran n'épinglait les phrases réécrites. |
| 17 | Mutant « réintroduire "409" dans un message ⇒ la garde échoue » | TEST | cas #3 + mutant rejoué sur copie | Sortie : « services/limites_livraison.py (service) — le refus « Le plafond d'une plage (erreur 409) ne peut pas être négatif. » porte un numéro d'erreur ». |
| 18 | « When l'écran affiche le refus » (rendu à l'écran) | ÉCRAN | PA2.3 | Atelier, 1440 × 900 : saisir une plage 10 h → 9 h dans les plafonds d'injection ; un SOC d'arrêt à 101 % dans le hors réseau ; une cote « à confirmer » appliquée : lire une phrase française qui nomme le champ, sans « 400/409 », sans `snake_case`. |

Verdict : **attend l'écran** (n° 18) **et reste incomplète** : le refus « dessin trop grand » (n° 7) n'existe pas encore, il dépend d'ACAL1749.

Sortie du rejeu (tests nommés ci-dessus) :

```
test_acal2062_aucun_refus_de_plage_ne_cite_un_nom_technique ... ok
test_aucun_refus_ne_sert_un_nom_technique_ni_none_ni_null ... ok
test_cote_a_confirmer_refusee ... ok
test_le_passif_gele_passe_et_une_cle_morte_echoue (scripts.tests.test_check_calepinage_refus_clairs.RefusClairsTests.test_le_passif_gele_passe_et_une_cle_morte_echoue) ... ok
test_main_dit_combien_de_sources_ont_ete_lues (scripts.tests.test_check_calepinage_refus_clairs.RefusClairsTests.test_main_dit_combien_de_sources_ont_ete_lues) ... ok
test_un_code_ou_un_numero_fait_echouer_en_nommant_fichier_et_message (scripts.tests.test_check_calepinage_refus_clairs.RefusClairsTests.test_un_code_ou_un_numero_fait_echouer_en_nommant_fichier_et_message) ... ok
test_un_message_en_clair_passe_dans_chaque_classe (scripts.tests.test_check_calepinage_refus_clairs.RefusClairsTests.test_un_message_en_clair_passe_dans_chaque_classe) ... ok
test_write_baseline_refuse_d_ajouter_une_dette (scripts.tests.test_check_calepinage_refus_clairs.RefusClairsTests.test_write_baseline_refuse_d_ajouter_une_dette) ... ok
```

