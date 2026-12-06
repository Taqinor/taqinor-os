# Preuves en direct — R77 : Résultats, onglets Production, Pertes, Économie (SIMULE)

- Code servi : `702c2e3f5` (main, lot 21 compris). Pile de revue : front http://127.0.0.1:5251, API :8041, compte `anon_admin`.
- Date : 06/12/2026. Relecteur neuf. Les corrections du lot 22 (`dev-lot22`) ne sont PAS servies ; touchent mes fichiers :
  `28e01919b` (ACAL700), `2192bf61b` (ACAL710), `facb90364` (ACAL1633), `840d5c1b2` (ACAL1612), `7dbdb7d5f` (devis lié à l'écran Résultats).
- Scripts, réponses API et captures : `C:/dev/taqinor-pile-revue/tmp/preuves/R77/` (chemins ci-dessous relatifs à ce dossier).
- Aucun réglage société écrit, aucun devis envoyé. Simulations lancées une à une (journal `sim_<id>.log.json`).

## Objets créés (à nettoyer plus tard)

| Objet | id | Remarque |
|---|---|---|
| Lead « Preuve-R77 A 1796525788047 » | 1817 | ville, factures et GPS repris du lead 1511 ; téléphone d'essai, aucune donnée client |
| Calepinage « Preuve-R77 copie 241 » | 545 | `POST calepinages/241/dupliquer/` sur le lead 1817 ; 6 panneaux, 4,29 kWc ; JAMAIS simulé (voir ci-dessous) |
| Variante « Preuve-R77 variante A » | 13 (sur 545) | `POST 545/variantes/ {nom}` puis `PATCH variantes/13/ {roof_layout}` = la pose de 545 (`GET 545/layout/`) ; simulée (job 661) |
| Variante « Preuve-R77 variante B » | 14 (sur 545) | idem, simulée (job 662) |

## Simulations lancées (une à la fois)

| Calepinage | Job | Fin | Message exact |
|---|---|---|---|
| 545 (essai 1) | 659 | `failed`, 5 % | « La simulation a échoué sur une erreur inattendue du serveur : relancez-la ; si cela se reproduit, signalez-le à l'administrateur. » (`job_659.json`, `sim_545_essai1.log.json`) |
| 545 (essai 2) | 660 | `failed`, 5 % | même message mot pour mot (`job_660.json`, `sim_545.log.json`) |
| 545 variante 13 (essai 1, sans conception) | — | refus 409 | « La variante n'a pas de conception : dessinez-la avant de la simuler. » (`var_545.log.json` ; `POST variantes/ {nom}` crée une variante à `roof_layout: null` : mon geste API, pas un défaut) |
| 545 variante 13 | 661 | `done`, 100 % en 105 s | « Simulation de la variante 13 lancée : le résultat sera écrit sur la variante, le résultat du calepinage reste intact. » (`var2_545.log.json`, `var_job_661.json`) |
| 545 variante 14 | 662 | `done`, 100 % en 118 s | idem (`var_job_662.json`) |

Fin : `GET 545/resultat/` ⇒ `simulation_automatique = {en_cours: false, job_id: null}` (`var2_545.log.json`). Constat : la MÊME
pose, simulée comme variante (tâche `calepinage.simuler`), aboutit (P50 7 580,4 kWh, PR 78,6 %, deux fois) ; simulée comme
calepinage (bouton « Simuler », tâche `calepinage.relancer_moteur`) elle échoue à 5 % — ce qui situe la panne dans la seule
voie « relancer le moteur », pas dans la pose ni dans PVGIS.

Après les deux échecs, `GET 545/resultat/` : `simule:false`, `conception:null`, `simulation_automatique.en_cours:false`
(`res_545_apres.json`). Ouvrir l'écran ne relance rien (aucune écriture, `o1_545.json`) ; « Raccorder automatiquement »
n'écrit que `entree-electrique/` et `evaluer-electrique/` (`o2.json`), pas la pose : la copie reste non simulée.
Cause déjà écrite par l'éclaireur (`docs/audits/l5-calepinage/lot22/cause-simulation-534.md`) : le bouton passe par
`calepinage/tasks.py::relancer_moteur_calepinage` hors du contexte « la tâche simule la pose » ⇒ `SimulationEnCours`
publié en « erreur inattendue ». Constat nouveau : le cas n'exige PAS de batterie — une simple copie de 241
(`dupliquer`, aucune autre saisie) y tombe aussi, deux fois sur deux. Je n'ai pas contourné (pas de réécriture de la pose
par l'API) : conformément à la consigne, je passe aux calepinages DÉJÀ simulés, lus à l'écran en lecture seule (toute
requête autre que GET de la page est bloquée par le script, `page.route`).

## Verdicts

Calepinage lu en lecture seule pour 1948, 1612, 1633, 710, 1304 : **533** « Preuve-R76 copie 241 » (objet de R76, simulé,
à jour, 6 panneaux, 4,29 kWc, conception au même kWc, aucun devis lié, aucune désignation ⇒ `uniqueChiffre` vrai ;
source du chiffrage `calepinage_enregistre`). Scripts `s1.mjs 533`, `s2.mjs 533` : toute requête autre que GET bloquée
(`bloque: []` dans `s1_533_mesures.json`, `s2_533_mesures.json` : la page n'a rien tenté d'écrire).

| id | verdict | clauses vues, texte lu | capture | reproduction (DEFAUT) |
|---|---|---|---|---|
| ACAL1948 | PROUVEE | Expert > onglet Pertes > déplier « Reflet sur la vitre des panneaux » (étape appliquée dont l'entrée est un objet ; « inter-rangées » n'est pas appliquée sur une pose d'une rangée) : « Entrée Modèle de reflet Fresnel ; indice du verre 1,526 ; revêtement antireflet : non ; table des facteurs par angle servie. » ; mesure DOM `objectObject: false` sur tout le panneau. | `s1_533_21_pertes_iam_depliee.png` | — |
| ACAL1612 | DEFAUT (corrigé au lot 22 `840d5c1b2`, non servi) | Clause « aucune dégradation inventée » PROUVÉE : « Année 1 ~7 581 kWh/an (…). Dans la durée : non estimée — la fiche du module ne porte pas sa dégradation. » Clause « estimation · simulation : P50 (écart N %) » NON servie : la barre « TOTAL — TOUTES LES ZONES » lit « 7 581 kWh/an · simulation : 7 580 kWh/an PRODUCTION ESTIMÉE », sans écart. | `s2_533_01_total_atelier.png`, `s2_533_02_dans_la_duree.png` | Ouvrir `/calepinage/533`, rail « Résultats », « Expert », descendre à « TOTAL — TOUTES LES ZONES ». Attendu « · simulation : 7 580 kWh/an (écart −0,0 %) » ou équivalent ; servi : pas d'écart. `apps/web/src/scripts/roofPro11/affichageErp.ts::texteSimulation` lit `simulation.ecart_pct`, jamais servi. |
| ACAL1633 | DEFAUT (clause « colonne absente » ; corrigé au lot 22 `facb90364`, non servi) — les 6 colonnes PROUVÉES sur 533 | 533 : Expert > Production > « Production mensuelle » : en-têtes « Mois · Irradiation horizontale · Irradiation du plan · Température · Production · PR », 12 lignes remplies (ex. « Juillet 236,6 kWh/m² 221,8 kWh/m² 23,7 °C 734 kWh 77,1 % ») ; « Par pan » à côté. 519 (lecture seule, bloc `gain_inclinaison` non servi) : en-têtes « Mois · Irradiation du plan · Température · Production · PR » — la colonne « Irradiation horizontale » DISPARAÎT ; motif lu une seule fois sous le tableau : « Irradiation horizontale non publiée : Le gain d'inclinaison n'a pas pu être calculé : le service d'ensoleillement (PVGIS) n'a pas répondu pour la série horizontale. La production publiée n'est pas touchée. » (motif une fois : conforme ; colonne gardée avec « — » : non). | `s2_533_03_expert_tableau_mensuel.png`, `s4_519_01_expert_tableau_mensuel.png` | Ouvrir `/calepinage/519`, rail « Résultats », « Expert », onglet Production, tableau mensuel. Attendu : la colonne « Irradiation horizontale » reste, « — » dans ses cellules, motif une fois. Servi : colonne retirée. `apps/web/src/components/calepinage/PanneauProduction.jsx::TableauMensuelComplet` (`.filter(([, , valeurs]) => valeurs !== null)`). |
| ACAL710 | NON-JOUEE (84,9 % / Dans 25 ans) ; repli PROUVÉ | Il faudrait une fiche module portant dégradation ET garantie : écrire la fiche = toucher au catalogue, interdit ; aucun calepinage simulé de la pile n'en a (balayage `x5_chiffrage.json`, `x6_scan.json`). Repli vu : « La fiche du module ne porte pas sa dégradation : le tableau pluriannuel est OMIS et seule l'année 1 est publiée. Non renseigné(s) : « dégradation annuelle du module (%/an) », « dégradation du module la première année (%) ». Voir la fiche du module » ; aucun « % » seul en fin de ligne (la ligne `acal710-ligne` court sur 5 lignes à 1188 px, « (%) » reste collé à « année »). | `s2_533_05_expert_ligne_duree.png` | — |
| ACAL1304 | PROUVEE (clauses VOIR) ; écarts à la maquette en « Autres observations » (O2, O3, O4) | Guidé, rail « Résultats » de 533 : plein largeur, ni carte ni panneau de droite ; en-tête « Simulation à jour · 03:14 » (servie : le serveur publie l'heure) ; hero « Production la première année 7 580 kWh · 1 767 kWh par kWc · année moyenne (P50) » ; note « 13 réglages utilisent des valeurs publiées, non mesurées sur ce chantier (…). Voir les sources » ; carte « Ce que ce résultat suppose — Poussière et salissure : 3,0 % · Vieillissement initial : 1,5 % · Écarts entre panneaux : 2,0 % » ; pied « Année basse (variabilité météo, modèle de simulation, biais à long terme et incertitude de la fiche, 9 années sur 10 au-dessus) : 7 140 kWh » ; bouton « Préparer les documents → ». Comparé à `maquettes-v2/Resultats.dc.html` (`maquette_Resultats.png`). | `s1_533_01_guide_resultats.png` à `s1_533_05_guide_resultats_defile.png`, `maquette_Resultats.png` | — |
| ACAL700 | NON-JOUEE (état incomplet) ; titre de l'état complet PROUVÉ | Aucun des 130 calepinages simulés de la pile n'a `production.total.complete = false` (`x2_scan.json`) ; en fabriquer un exige de vider un réglage société, ce qui m'est interdit. Sur l'état complet (533) le titre lit déjà « Production la première année 7 580 kWh ». La maquette incomplète (`maquette_ResultatsIncomplet.png`) dit « Production la première année · au plus » + chip « Plafond » : non vérifiable sans résultat incomplet. Le titre lot 22 `28e01919b` n'est pas servi. | `s1_533_01_guide_resultats.png`, `maquette_ResultatsIncomplet.png` | — |
| ACAL995 | DEFAUT (état « devis lié non à jour ») ; état « même kWc, `standard_ville` » PROUVÉ avec le libellé voulu par T4-U4-006 | Même kWc, source `standard_ville`, aucun devis lié — **370** (lecture seule, 6 panneaux, 4,29 kWc), Expert, sous la vue 3D : « Estimation rapide de l'atelier — avant la simulation — Simulation : P50 7 580 kWh/an, chaîne de pertes du 05/12/2026 — voir la Production » puis « Moteur du devis sur cette pose (4,29 kWc enregistrés) — aucun devis lié à ce calepinage : 6 744 kWh/an — production standard de la ville (étude technique : +12,4 %) ». Le libellé « Le devis annonce » est volontairement remplacé quand aucun devis n'est lié ; l'écart est dit. Devis lié non à jour — **7** (8 panneaux, 5,68 kWc) et **22** (40 panneaux, 28,60 kWc), en-tête « Resynchroniser le devis » : Expert > Production, la ligne de provenance lit seulement « Conception du lead (4,97 kWc) : 7 813 kWh/an — production standard de la ville » (7 ; même forme sur 22). Aucun écart, aucune explication, rien sur le devis lié ni sur la resynchronisation, alors que l'API sert `ecart_devis_motif` = « Écart au devis non calculé : devis à resynchroniser, il décrit une autre conception que cette pose. » En bas de Résultats (Expert), seulement « Devis lié : <référence> », sans motif. | `s4_370_03_expert_production_devis.png`, `s3_7_03_onglet_production_devis.png`, `s3_22_02_expert_bandeau.png`, `s4_7_02_guide_devis_lie.png`, `s4_22_02_guide_devis_lie.png` | Ouvrir `/calepinage/7`, rail « Résultats », « Expert », onglet Production. Attendu : « … (étude technique : ±X %) » ou l'absence d'écart expliquée (devis à resynchroniser). Servi : « Conception du lead (4,97 kWc) : 7 813 kWh/an — production standard de la ville », sans plus. `apps/web/src/components/calepinage/BandeauProvenanceProduction.jsx::DevisAnnonce` : la branche `tailleDifferente` (l. 166-171) rend tôt et saute l'écart, `phraseDuDevis` et le motif. Le commit lot 22 `7dbdb7d5f` ne touche que `EtapeResultats::DevisSansEcart` : ce défaut n'y est pas corrigé. À vérifier : en Guidé, `DevisSansEcart` affiche-t-il le motif ? Mes captures `s4_*_02` sont restées en Expert. |
| ACAL883 | PROUVEE (API) ; phrase à l'écran NON-JOUEE | Copie 545 (« Simuler » du calepinage en échec, voir plus haut) ; variantes 13 et 14 de même pose simulées sous les mêmes réglages (jobs 661, 662 `done`). `GET calepinage/calepinages/545/comparer/` : `hypotheses = {identiques: true, comparees: 2, differences: []}` ; la ligne « Conception courante » porte `simulee: false`. Phrase « Mêmes hypothèses de pertes et de météo pour toutes les variantes comparées » : non ouverte à l'écran (script `s5.mjs` prêt, non lancé, fin de budget). | `var_545_comparer.json` (réponse API, pas une capture) | — |

## Autres observations

- O1 — Écart nul signé. Sur 533 et 468, la ligne de provenance lit « (étude technique : −0,0 %) » pour 7 581 contre 7 580 kWh/an. Le signe « − » devant un zéro fait hésiter. `BandeauProvenanceProduction.jsx::DevisAnnonce`, l. 185 (`ecart<0?'−':'+'` avant l'arrondi à 1 décimale). Captures `s2_533_06_*.png`, `s3_468_03_*.png`.
- O2 — Échelle du graphique mensuel en Guidé. L'axe monte à 1 500 pour un maximum de 734 kWh (juillet) : les barres n'occupent que le bas du cadre et l'axe coupe à 500. Vu sur 533 (`s1_533_01`) et 370 (`s4_370_01_guide_resultats.png`).
- O3 — Guidé 533 : la note dit « 13 réglages utilisent des valeurs publiées », mais la carte « Ce que ce résultat suppose » n'en montre que 3. Un bloc détaché « Ce qui est supposé allée technique de 0,60 m » s'y ajoute (`s1_533_0*`).
- O4 — Écarts à la maquette `Resultats.dc.html` : pas de tuile « Écart avec PVGIS », pas de chips « Année basse » / « Dans 25 ans » dans le hero (`maquette_Resultats.png` contre `s1_533_01`).
- O5 — Même pose, deux voies : « Simuler » du calepinage échoue (jobs 659 et 660, « erreur inattendue »), la simulation en variante aboutit (jobs 661 et 662). Détail dans « Simulations lancées ».
- O6 — Guidé 370, cascade « Du soleil au réseau » (`s4_370_01_guide_resultats.png`) :
  - La ligne « Ombres proches » porte, à la place de la barre, un pavé de 5 lignes : « non compté — déjà compté : horizon du site ; non calculé : aucun obstacle saisi ; non calculé : ombre par panneau ; non calculé : vue du ciel ; non calculé : géométrie des rangées ».
  - Sur le même écran, « Pertes au total 21,4 % » et « Électricité produite 78,7 % » ne font pas 100 (21,4 + 78,7 = 100,1).
- À vérifier, non capturé : sur 533, la carte de recommandation Expert lirait « 78 % DE LA CONSOMMATION », alors que l'onglet Production et Résultats guidé disent la part de consommation « non calculée ». Le parcours `s4` de 533 n'a pas abouti (script bloqué après connexion, arrêté), aucune capture : non prouvé.

## Non joué

- ACAL700, état incomplet : aucun résultat `complete=false` sur la pile, et en fabriquer un exige d'écrire un réglage société, ce qui m'est interdit.
- ACAL710, 84,9 % / « Dans 25 ans » : il faudrait une fiche module avec dégradation, donc toucher au catalogue, ce qui est interdit.
- ACAL883, phrase à l'écran : budget épuisé.
- ACAL995, guidé `DevisSansEcart` : mes captures sont restées en Expert.

Fin de session : `GET calepinage/calepinages/545/resultat/` ⇒ `simulation_automatique = {"en_cours":false,"job_id":null,"manquants":[]}` (`fin.mjs`). Aucun script ne tourne encore.
