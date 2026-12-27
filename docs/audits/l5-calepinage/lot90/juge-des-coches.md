# Lot 90 — juge des coches (27/12/2026)

Lecture seule, tête `48394e5884` (= tête de la PR #1770). Aucune case de plan n'a été modifiée.

**Règle.** Cochable seulement si chaque clause est prouvée : par un test présent à la tête et joué par la CI, ou par une fiche « TENUE » sur deux passes.

**Ce que « joué par la CI » veut dire ici.** J'ai lu les tests, je ne les ai pas exécutés. Leur passage repose sur les contrôles de la PR #1770, tous verts sur cette tête (`gh pr checks`).
- Joués par la PR : tests Django, `node --test`, vitest (`frontend` et `apps/web`), et les e2e `calepinage-parcours`, `calepinage-onglets`, `calepinage-mesures-hauteurs`.
- Non joués par la PR : `calepinage-perf`, `calepinage-mesures-ecran`, `calepinage_tactile`, `calepinage-visuel`, `calepinage-studio`, `calepinage-horizon-telephone`, `calepinage-parite-crm`. Ils ne tournent que dans `release-verify`, dont les cinq dernières exécutions sur `main` (22 au 26/12) sont en échec (`gh run list`). Ils ne comptent donc pas comme preuve.

**Fiches citées.**
- `preuves/` = `docs/audits/l5-calepinage/lot90/preuves/`.
- « Fiche 26/12 » = `C:/dev/taqinor-pile-revue/preuves-2612/` (hors dépôt), résumée dans `lot90/tri/clauses-manquantes-2612.txt`.
- « Accept. » = `docs/audits/acceptation/ACAL/`.

Résultat : **12 COCHABLES** (dont ACAL987, déjà cochée) et **27 PAS COCHABLES** (dont ACAL440, 988 et 1819, déjà cochées).

## 1. COCHABLES

| Tâche | Verdict | Preuve par clause |
|---|---|---|
| ACAL1732 | COCHABLE | Panneau posé partout, phrase simple, trois anciens textes absents, tenu au rechargement : fiche `preuves/ACAL1732.md`, 4 clauses TENUES, deux passes. Test `apps/web/src/scripts/roofPro11/cablageModules.test.ts` (464-489). `moduleSelect.ts` n'a pas changé depuis. Le plan la dit encore « BLOCKED: attend ACAL1663 » : libellé à lever. |
| ACAL2158 | COCHABLE | Virgule française, hypothèse par colonne, point au-dessus du débit souhaité : fiche `preuves/ACAL2158.md`, 3 clauses TENUES, deux passes. Tests `apps/calepinage/tests/test_calx297_rapport_etude.py` (672), `pompage/PompagePanel.test.jsx` (223), `ventes/tests/test_agr125_parite_devis.py` (718). Réserve : la phrase « Débit actuel déclaré … » n'a été obtenue ni à l'écran ni dans un test ; elle passe par la même fonction `core/pompage/conception.py::_fr`. |
| ACAL589 | COCHABLE | Route, société, technicien affecté (200), non affecté (404), motif servi : `apps/installations/tests_cal245_bloc_calepinage.py` (421-509). Image `data:`, relecture du cache avec sa mention d'âge, taille réelle, pincement, motif tel quel : `features/installations/PlanPoseTerrain.test.jsx` (25-111). Onglet monté : `MaJourneePage.test.jsx` (202). Requêtes de `ma-tournee/` : `tests_aud324_n1_dispatch.py` (113). Les deux clauses NON TENUES du 26/12 sont celles que ces tests couvrent. Réserve : non rejoué à l'écran depuis la correction. |
| ACAL2152 | COCHABLE | Chaîne de pertes, électrique, refus de modèles, tronçon : `test_calx141_contrat_cascade.py::AucuneInsistanceDansLesTextesServisTest` lit toutes les chaînes de ces fichiers ; `::TextesServisDesEtapesSansMajusculeTest` ; `test_calx145…::test_aucun_mot_d_insistance_en_capitales` ; `test_calx224_troncons_longueur.py` (157). Réglages à l'écran : fiche `preuves/L90D-A8.md`, deux passes. |
| ACAL2144 (`PLAN_AUDIT_CALEPINAGE.md` l.2138) | COCHABLE | Sans coefficient, incomplet, champ `temp_coeff_pmax_pct_c` nommé, ni PR ni P75/P90/P95 ; avec coefficient, résultat identique : `test_calx163_etape_thermique.py` (1199, 1221, 1236). **Attention : le même identifiant existe, déjà coché, dans `PLAN_AUDIT_DEVIS.md` l.1144 pour une autre tâche.** L'acceptation du 20/12 qui cite ACAL2144 ne dit pas laquelle ; elle n'est pas retenue comme preuve. |
| ACAL1216 | COCHABLE | Aucun chiffre sans facture, toutes les cartes disent de renseigner la facture, y compris avec une taille en kWc : `pages/ventes/DevisGeneratorPaybackMoteur.test.jsx` (390-427, trois cas). Avec une facture, chiffres servis : même fichier (93, 156, 194). La clause NON TENUE du 26/12 (« 0 MAD ») est celle que B10 corrige. Réserve : écran non rejoué après B10. |
| ACAL987 (déjà cochée) | COCHABLE, à maintenir | Ouverture de chaque onglet sans 4xx/5xx, `console.error` ni `pageerror`, et « simulation manquante » : `frontend/e2e/calepinage-parcours.spec.js` « ACAL987 » (joué par la PR). Serveur : `test_calx321_manque_par_document.py::InventaireEtatIntermediaireTest`. |
| ACAL1252 | COCHABLE | Liste collée dans la PR #1564, fusionnée (« relevé pluriannuel : 4 lus, 0 concerné ») ; `docs/audits/l5-calepinage/T5/dryrun-annee-moyenne-2026-11-26.md` ; lecture seule : `test_acal_annee_moyenne.py::test_dry_run_liste_sans_ecrire` (789). |
| ACAL2160 | COCHABLE | Génération du devis : `ventes/tests/test_acal_pans_du_document.py::test_surface_sans_puissance_refusee`, `BoutonDevis.test.jsx` (« ACAL935 »). Chemin lu sans clic : `commun/PretAEnvoyer.test.jsx` (« B33 »). Optimisation refusée : `atelier/PanneauOptimiser.test.jsx` (200-207). Fiche `preuves/ACAL2160.md` : clauses 1 et 2 TENUES, deux passes. |
| ACAL813 | COCHABLE | Douze mois et « Toute l'année », phrase des deux inclinaisons, écart en kWh, application, 44 px : `atelier/PanneauOptimiser.test.jsx` (cas ACAL813 et B27). La fiche 26/12 lit aussi la phrase à l'écran sur un balayage du 21/12. Réserve : balayage neuf non joué (PVGIS en panne) ; il relève de la « preuve en direct », pas du « fini quand ». |
| ACAL853 | COCHABLE, avec réserve | Un pan : même nombre ; deux pans : somme des zones : `apps/web/tests/estimatorRuntimePro10Pro11.test.ts` (« tracé de T1-S1-005, un pan puis deux », B25) ; `panStats.test.ts` (324-347), `zones.test.ts` (1651+). Réserve : les coordonnées de T1-S1-005 n'ont jamais été archivées ; le test joue un rectangle qui redonne les 182 modules. Si vous exigez le tracé d'origine à la lettre, la tâche ne sera jamais cochable sans changer son texte. |
| ACAL792 | COCHABLE | Corps exact, listes à `null`, limite de 3, refus sous la fenêtre fautive, part et plafond sans défaut : `atelier/PanneauBatterie.test.jsx` (950-1050), 44 px (1359). Serveur : `test_acal_batterie_declaration.py` (275, 523). Texte ≥ 12 px : mesuré le 26/12, et rejeu PASS du 18/12 (Accept. `2026-12-18-a63e65d30.md`). Fichiers inchangés depuis `497c21adc`. Réserve : état de charge visé non relu après une simulation (preuve en direct). |

## 2. PAS COCHABLES

| Tâche | Ce qui est prouvé | Ce qui manque exactement |
|---|---|---|
| ACAL1917 | — | « À chaque étape » est contredit : après l'enregistrement, la carte dit « en attente de la simulation », sans % (`EtapePanneaux.test.jsx` 2313 ; Accept. `2026-12-26-8b8099a44.md` l.98). Rejouer, PVGIS revenu : le % présent à chaque étape avant et après simulation, deux passes ; ou une décision qui admet l'attente. |
| ACAL2173 | Nombre de requêtes : `test_calx390_budgets_requetes.py` (298, 330) | « Moins de 5 s, 50 lignes » est NON TENUE le 26/12 (9 à 27,9 s). `preuves/L90D-A5` n'a mesuré que 24 et 200 lignes, avec un pire cas à 10,7 s. Il faut `GET calepinages/?page_size=50` sous 5 s, deux passes, et le cas d'une ancienne simulation relue une seule fois. |
| ACAL2052 | `preuves/L90D-A1` : PARTIELLE | Aucun enregistrement `acceptation/ACAL/<date>-<sha9>.md` après correction ne cite ACAL2052. |
| ACAL999 | Base annuelle, devis envoyé relu (fiche 26/12) ; `test_acal_ombrage_etude_devis.py` (292-338) | **Chiffre client.** Les douze mois de la page publique différaient de la base servie (janvier 678 contre 876 kWh). La correction A4 n'est pas prouvée à l'écran (`preuves/L90D-A4` : NON PROUVÉE). Le test 292-315 a une branche `if base is not None … else` qui peut passer sans base servie. Il faut un devis résidentiel de niveau 15 lié à une simulation complète : douze mois = `kwh_kwc_mensuel` × kWc, et un devis déjà envoyé inchangé, deux passes. |
| ACAL2024 | — | Deux clauses sont déclarées restantes par la ligne du plan elle-même. |
| ACAL2025 | Toutes les clauses de code : `apps/calepinage/tests/test_acal_design_context_devis.py::LignesDuDevisPlusSourceTest` (fonctions supprimées, liste fermée des lecteurs) | Seul le texte bloque : « jamais comme source » est contredit par l'exception voulue `devis_apercu.onduleur_du_calepinage_lie` (D-ACAL-362, « à confirmer par le fondateur »). Confirmer la décision et l'ajouter au « fini quand » ; aucun nouveau test à écrire. |
| ACAL2026 | `test_plan_par_defaut.py` (43, 71, 91, 126) | D-ACAL-230 demande le geste en ligne de commande PA2.5 : NON JOUÉ. |
| ACAL927 | Composition : `ventes/tests/test_qjr403_quantites_soeurs.py` (148-317) | Devis 839 (26/12) sans ligne de fixation : l'article 1265 « Kit de fixation toiture inclinée » est à 0,00. Reda doit donner son prix ; puis rejouer un devis neuf, l'avertissement à l'écran, et un devis envoyé inchangé. |
| ACAL1253 | Onduleur repris et relu : `preuves/ACAL1253.md`, deux passes ; `test_acal_regle_de_copie.py` | « Même P50 que l'original » : NON JOUÉ, et aucun test ne l'affirme. A22 a changé le code après la fiche. Simuler l'original et sa copie, ou écrire un test qui compare les deux P50. |
| ACAL2178 | — | Clause 5 NON TENUE le 26/12 : pompe et variateur absents de la carte de choix (dossier 853). Après A23, rejouer la carte, la boucle du 409 et l'effet sur le devis, deux passes. |
| ACAL973 | La phrase en gras : `ventes/tests/test_dimensionnement_exemples.py` (1221, 1231, 1254, 1294, 1309) | **Chiffre client.** « Avec facture, PDF = bloc rangé = page publique à 1 kWh » n'a été vu qu'une fois (devis 834) ; le test 1231 joue le cas sans facture et au niveau des fonctions. « C&I et agricole inchangés » : aucun test trouvé. Il faut un test avec facture sur les trois chiffres et un test C&I / agricole, ou une seconde passe. |
| ACAL2035 | Trace `acceptation/ACAL/traces/2026-12-15-cloud/ACAL2035.md` : « Réviser le devis » joué | Pas d'enregistrement d'acceptation. Le rapport PDF ne nommait pas la production du devis (défaut D2), la proposition n'a pas été lue, le PDF n'a pas été régénéré. Retirer du texte la clause que D-ACAL-96 rend sans objet, puis rejouer. |
| ACAL1312 | — | Clause 1 NON TENUE : des règles `@media` de la coque restent dans `42-trace-toit.css` (95, 115, 124…). Aucune capture jugée FIDÈLE à 1180 × 820. |
| ACAL890 | Plafond 2 000 : `limiteModules.ts` | `calepinage-perf.limite.json` ne porte que la mesure de 500 modules. Mesurer les trois tailles sur le runner, ou amender le texte (`tri/questions-reda.md` n° 8). |
| ACAL2166 | Clauses 1, 2, 3, 5 : `ReleveVisite.test.jsx` (1259), `VueClient.test.jsx` (1209+, 1385), `BarreProjet.test.jsx` (864, 1382), `BandeauxCoque.test.jsx` (413). Consigne immobile après B20 : `preuves/L90C-B20.md`, deux passes, téléphone | Même fiche : sur un dessin neuf à 390 × 844, la consigne est entièrement cachée sous « 5 à régler » (0 point visible sur 55, passes 1 et 2). « Les cinq points sont tenus quand on les regarde » n'est donc pas vrai. De plus B29 a retouché ensuite `50-coque-atelier.css` et `56-coque-responsive.css`. Corriger ce recouvrement, puis rejouer 390 × 844 avec et sans brouillon. |
| ACAL1347 | — | La spec échoue avant de mesurer (400 modules posés au lieu de 500, `calepinage-perf.spec.js` 216) ; médiane connue 216 ms > 200. Il faut trois mesures au repos sous 200 ms, ou la cause écrite avec sa mesure. |
| ACAL1426 | — | Aucune image de référence dans git. Produire les 8 images, les relire, les ranger, puis obtenir une nuit verte. |
| ACAL384 | — | Même manque qu'ACAL1426. |
| ACAL440 (déjà cochée) | Mesure consignée | « Sous 200 ms » n'est pas tenu : 216 / 248 / 192, médiane 216 ms. La coche actuelle ne respecte pas la règle stricte. |
| ACAL988 (déjà cochée) | Tests écrits : `calepinage_tactile.spec.js` (519, 599, 1064) | Spec non jouée par la PR et nuits rouges ; l'échec WebKit `ResizeObserver` (B17) n'est pas corrigé. Il faut une exécution verte, souris et iPhone 390 px. |
| ACAL1819 (déjà cochée) | Trace WebKit 390 × 664 du 15/12 : haut de la première carte à 203 px, nom et client visibles (`verdicts-R97-R98.md` « sans réserve ») ; règles CSS : `CalepinageList.test.jsx` (377), `themeAtelier.test.mjs` (443) | Une seule mesure retrouvée, deux passes non établies ; l'e2e qui mesure la position n'a jamais tourné vert. Une seconde mesure à 390 × 664 suffit. Je n'ai trouvé aucune régression : rien n'impose de décocher avant ce rejeu. |
| ACAL865 | Clauses 1, 2, 4 : `preuves/ACAL865.md` | Clause 3 NON TENUE (dossier 984 : « Régler » ouvrait « Verdict » sans champ), corrigée par A19, B33 et B36 mais non rejouée. `Rail.test.jsx` (619) affirme que « Voir les n contrôles réussis » n'existe pas, contre le texte. Rejouer le dossier 984 et réécrire la clause du repli. |
| ACAL700 | Liste, raisons, « Renseigner », démarrage rapide, « déjà sûr », état complet sans ces blocs : `production/PanneauProduction.test.jsx` (1297-1516) | Le texte exige « <n> pertes ne sont pas encore comptées », comme la maquette, et un autre calcul de n ; l'écran et son test disent « 3 pertes manquantes ». Changement voulu (L62A-G2-05, R3-06), mais la clause est fausse à la lettre. Réécrire cette phrase et la règle de n ; tout le reste est alors prouvé. |
| ACAL1302 | Trois ou quatre tuiles, « — » sans valeur, pastilles : `BandeauProvenanceProduction.acal.test.jsx` (188-219), `EtapeResultats.test.jsx` (117, 455) | « 58 px » : mesuré le 26/12, une passe, aucun test. Verdict de fidélité « PROCHE ». La note du lot 70 demande de réécrire le texte avant toute coche. Il faut une seconde mesure à 58 px et ce texte réécrit. |
| ACAL1314 | Fiche antérieure à B23 et B29 : PROCHE | Un nouveau jugement FIDÈLE par un relecteur neuf, deux passes. |
| ACAL1835 | Hauteurs : `calepinage-mesures-hauteurs.spec.js` (188) | B22 est postérieur à la fiche ; aucun jugement FIDÈLE. Même geste qu'ACAL1314. |
| ACAL1834 | Fiche antérieure à B13 et B32 | Même geste qu'ACAL1314. |

## 3. Tâches au texte périmé (aucune n'est cochée)

| Tâche | Le fait est-il prouvé par le code ? | Réécriture minimale du « fini quand » |
|---|---|---|
| ACAL457 | OUI. `apps/calepinage/services/incertitude.py:84-88` : `DEPASSEMENTS` s'arrête à P95, « P99 n'est pas publié » (D-ACAL-34 = b). | « fini quand `quantiles` publie P50, P75, P90 et P95 et jamais `p99_kwh` (D-ACAL-34) » |
| ACAL1219 | OUI. `montant(s)_dans_un_saut` est calculé dans `ventes/quote_engine/bareme.py:623-638` et lu par `features/ventes/etudeHorairePreviewPur.js:347-353` ; aucun rendu PDF de `quote_engine` ne le lit (D-AMOT-12 = écran seulement). | « fini quand le recalage de la facture est dit à l'écran du générateur et que le PDF n'en imprime rien (D-AMOT-12) » |
| ACAL1242 | OUI. `ventes/public/lecture_views.py:199` `_stamp_view_si_public` : le jeton interne est servi sans connexion et sans écriture (D-APUB-6 = garder). | « fini quand le jeton interne d'un brouillon répond 200 sans session et n'écrit aucune trace de lecture » |
| ACAL1255 | OUI. `apps/stock/serializers.py:399-406` ne retire que `prix_achat` et `marge_pct` ; `politique_facturation_achat` reste servie (l.786) (D-ALEC-6 = laisser). | « fini quand un Technicien ne reçoit ni `prix_achat` ni marge, `politique_facturation_achat` restant servie (D-ALEC-6) » |
| ACAL1316 | OUI. `apps/web/src/scripts/roofPro11/hypotheses.ts:36-47` : « confirmée » ou « par défaut — à confirmer », pas d'état « inconnue » (D-ACAL-67 = garder_depart). | « fini quand « Je ne la connais pas » garde la valeur de départ, marquée « à confirmer » (D-ACAL-67) » |
| ACAL1350 | OUI, par la décision : D-ACAL-79 = valides (15/12) ; les mots sont dans `production/nomsPertes.js::NOMS_PERTES`. Je n'ai pas comparé les trois listes mot à mot. | « fini quand D-ACAL-79 valide les trois listes et que leurs mots sont inchangés » |
| ACAL1756 | OUI. `reglages/ReglagesGabarits.jsx:42-46, 211` : trois genres français et « Autre dossier… », aucun intitulé marocain (D-ACAL-87 = generique). | « fini quand aucun intitulé marocain officiel n'est inventé et que « Autre dossier… » permet de nommer le dossier (D-ACAL-87) » |
| ACAL1923 | OUI. `calepinage/services/valeurs.py:141` `pente_du_pan`, `traduction.py:485` `_pente_et_azimut`, `core/calepinage/pans_poses.py:93`, `ventes/domain/geometrie.py:108`. Tests : `test_traduction_layout.py` (378), `test_cal171_planche.py` (102), `ventes/tests/test_acal_orientation_pose.py` (162). | « fini quand les lecteurs du calepinage et des ventes lisent 0 pour un toit plat dans les nouveaux rendus, sans réécrire `pitchDeg`, un devis signé avant la coupure gardant sa planche au bit (D-ACAL-145, D-ACAL-149) » |

Une fois réécrites, 457, 1219, 1242, 1255, 1316 et 1756 demandent encore de citer un test qui affirme la nouvelle phrase : je n'ai vérifié que le code.

## 4. Non couvert

- Aucun test ni écran n'a été rejoué par moi.
- Aucune simulation neuve n'est possible tant que PVGIS est en panne : cela bloque 1917, 999, 1253 et les preuves en direct de 792 et 813.
- Les captures d'écran citées par les fiches n'ont pas été rouvertes.
- Les fiches du 26/12 et `preuves/` ne sont pas dans git à cette tête : une coche qui les cite doit les ranger d'abord.

## 5. Facultatif

- L'identifiant ACAL2144 sert à deux tâches ; renuméroter évite une coche au mauvais endroit.
- `test_acal_ombrage_etude_devis.py` (292-315) : retirer la branche conditionnelle pour que le test exige la base servie.
