# Lot 11 — vérification des preuves en direct (qui peut être coché), 2026-12-04

Relecteur adverse, lecture seule. Matière lue : les traces `docs/audits/acceptation/ACAL/traces/2026-12-04/lot11-{R1a,R1b,R2a,R2b,R3a,R3b,R6a,R6b,R7,R11}.md` (`lot11-R4a.md` et `lot11-R4b.md` n'existent pas : ignorés), les deux tris de défauts, le texte de chaque tâche au plan (ligne `- [ ] <id>` du `PLAN_AUDIT_*.md` propriétaire) et les artefacts sous `C:/dev/taqinor-pile-revue/tmp/lot11/` (captures ouvertes, JSON et scripts relus). Hors champ : `lot11-L11-corrections.md` (ids C1-C12, pas des tâches du plan).

Règle appliquée (la même pour toutes les lignes) :
- COCHABLE : la trace ou un artefact montre un geste réel sur la pile et une lecture précise qui tient la clause « fini quand » ET le champ « Preuve en direct » de la tâche, et aucune clause du Given/When/Then n'est contredite par ce qui a été vu.
- PARTIELLE : une partie est prouvée, mais une clause du « fini quand » ou de la « Preuve en direct » n'est pas lue, ou une clause du Then est contredite par la trace elle-même (réserve).
- NON : pas jouée, défaut constaté, ou clause décisive non tenue.
- Une clause du Then qui n'est qu'une non-régression (« comme aujourd'hui », « le nombre de pages ne change pas ») et qui n'a pas été rejouée ne bloque pas. Elle est notée dans la colonne « clause ».
- Une preuve rédigée en mots génériques (« conforme à la clause ») ne compte que si j'ai retrouvé dans les artefacts la lecture précise (texte ou capture).

## Tableau

| id | plan propriétaire | verdict du relecteur | MON verdict | clause non couverte (ou note) | trace et capture |
|---|---|---|---|---|---|
| ACAL1552 | CALEPINAGE | PROUVEE | PARTIELLE | Then (D-ACAL-75 « rejouer ») : « enregistrer n'écrit rien ». La réserve de la trace (`modifie_le` avance au 2e enregistrement sans geste) montre une écriture. Les 55 panneaux relus et le hash de pose inchangé sont bien vus. | R1b ; `R1b/u8c.png`, `u8d.png` |
| ACAL1632 | CALEPINAGE | PROUVEE (générique) | COCHABLE | Lecture précise retrouvée : la note « 13 réglages utilisent des valeurs publiées… » liste 13 libellés en clair (Guidé et Expert), sans clé `electrique_societe.*` ni tolérance polystring. Voir la remarque OPTIONNELLE 1. | R2a ; `R2a/a6_1.json`, `a6_1_guide.png`, `a6_1_prod.png` |
| ACAL1643 | CALEPINAGE | PROUVEE | NON | « fini quand les douze barres se lisent entières » : « facture » et « estimé » sont coupés en milieu de mot (`overflow-wrap:anywhere`). Le tri tranche : défaut réel. | R2a ; `R2a/c4_1440.png`, `c8_375.png` ; tri-defauts-R2-R7 |
| ACAL1645 | CALEPINAGE | PROUVEE | PARTIELLE | « postée, enregistrée » non prouvé. Le script cherche le littéral `climatisation` dans le corps POST et dans le GET du calepinage, et ne le trouve dans aucun des deux (`clim:false`, « absent de la fiche »). Or le type posté est `clim` (`chargesAvenir.ts` l. 24), donc la vérification est muette. La relecture après rechargement (« Climatisation 12000 BTU/h · EER 10 · 6 h ») peut venir d'un brouillon serveur. Le Then « corps posté porte `charges.climatisation` » n'est pas lu. | R2a ; `R2a/d3.json`, `d3.mjs`, `d3_relue.png` |
| ACAL1653 | CALEPINAGE | PROUVEE (générique) | COCHABLE | Lecture précise retrouvée. Sans rechargement (`g.mjs` attend la fin du calcul, aucun `reload`), le bandeau passe de « Enregistré à 16:21 » à « Simulation à jour · 16:33 », et la pastille « 1 à régler » de Résultats disparaît. | R2b ; `R2b/ACAL1653_avant.png`, `ACAL1653_apres.png`, `g.mjs` |
| ACAL1657 | CALEPINAGE | PROUVEE (générique) | PARTIELLE | Le « fini quand » vise le cas « météo seule » : il n'a pas été vu. La ligne lue nomme quatre composantes (« variabilité météo, modèle de simulation, biais à long terme et incertitude de la fiche, 9 années sur 10 au-dessus »), mais les `incertitude.composantes` servies n'ont pas été enregistrées (`m.mjs` sans sortie). Rien ne prouve donc que la ligne nomme ce qui est servi. | R2b ; `R2b/k.json`, `o.json` |
| ACAL1658 | CALEPINAGE | PROUVEE (générique) | COCHABLE | Lecture précise : dernière ligne « Énergie livrée 14310 kWh · 60,1 % », sans « (pertes totales) ». Voir la remarque OPTIONNELLE 2 (format du nombre). | R2b ; `R2b/ACAL1658.png` |
| ACAL1664 | CALEPINAGE | PROUVEE (générique) | COCHABLE | Lecture précise : titre « Série journalière (météo pluriannuelle) » et ligne de motif « …publiée agrégée au jour… ». Note : la clause du Then « la Journée type se tait en le disant » n'a pas été lue. | R2b ; `R2b/ACAL1664.png` |
| ACAL1724 | CALEPINAGE | PROUVEE | COCHABLE | Phrase exacte dans le DOM de la carte « Note de calcul ». À l'écran, la carte coupe le texte à « Conception enregistrée — il manque le … » (remarque OPTIONNELLE 3). | R3a ; `R3a/a5.json`, `a5_docs.png` |
| ACAL1707 | CALEPINAGE | PROUVEE | PARTIELLE | Les réserves touchent deux clauses. (1) Then « 4 panneaux (répartis sur les deux pans) » : ils sont tous sur un seul pan, ce qui contredit la clause. (2) « fini quand … (≈ 65 %) » et Then « la ligne ≈ N % est celle d'avant la découpe » : le pourcentage d'avant n'a pas été vu. Seul le nombre conservé (6 = 6) est prouvé. | R3a ; `R3a/a4.json`, `a4_reload_panneaux.png`, `a8.json` |
| ACAL1676 | CALEPINAGE | PROUVEE | COCHABLE | Les cinq postes sont vus. « Ombres proches » est sans barre, avec « non compté — … non calculé : aucun obstacle saisi … » à 1440 × 900. | R3a ; `R3a/d1_51.json`, `d1_51.png` |
| ACAL1714 | CALEPINAGE | PROUVEE | COCHABLE | La réserve (cal 58 au lieu de 1974/1945, absents de la pile) ne touche aucune clause. En Expert, le rail « Documents » montre le titre « Documents » sans défiler, et « Créer les variantes et comparer » affiche le tableau en Expert. Note : l'arrivée directe par l'URL `?onglet=` (Then « ET par `?onglet=` ») n'a été exercée que par la navigation qui suit la création. | R3a ; `R3a/h1_expert_docs.png`, `h3_apres_creation.png` |
| ACAL1738 | CALEPINAGE | PROUVEE | COCHABLE | La consigne apparaît une seule fois, dans le cadre « Confirmer et générer ». Ni bandeau, ni sous-ligne, ni bulle, à 1,2 s comme à 4 s. | R3b ; `R3b/g3.json`, `ACAL1738c_t1.png`, `ACAL1738c_t2.png` |
| ACAL1819 | CALEPINAGE | PROUVEE | PARTIELLE | Le « fini quand » est tenu (nom de la première carte à y ≈ 443 < 664, haut de la carte à 247 ≤ 300). L'écart que note la trace contredit le Then « recherche et « Filtres » sur une autre [ligne] » : Filtres est sur une 3e rangée. La capture « avant » demandée par la preuve PA4 manque. | R3b ; `R3b/ACAL1819.png`, `l1.json` |
| ACAL1825 | CALEPINAGE | PROUVEE | NON | Le « fini quand » exige le verdict FIDÈLE d'un relecteur neuf, ou que chaque écart soit listé AVEC sa correction chiffrée. Le verdict est PROCHE, et les écarts (texte du bouton, carte 325 vs 334, aperçu) sont listés sans correction chiffrée. La preuve exige aussi une planche v1 \| v2 \| réel. Or la trace a des captures séparées (clair, sombre, maquette) et aucune colonne v1. | R3b ; `R3b/ACAL1825_clair.png`, `ACAL1825_sombre.png`, `maquette_liste.png` |
| ACAL1823 | CALEPINAGE | PROUVEE | COCHABLE | Clair et sombre lus sur les huit panneaux (Course du soleil sans champ). La garde est vérifiée en code : `git grep -E "bg-(black\|white)/" -- frontend/src/features/calepinage ':!*__golden__*'` ne rend que des lignes de test, et `langageVisuel.test.mjs` l. 38 porte la garde ACAL1823. La réserve (trois champs `rp9`) est hors périmètre (ACAL1802). | R3b ; `R3b/ACAL1823_*.png`, `f1.json`, `j1.json` |
| ACAL1815 | CALEPINAGE | PROUVEE | NON | La réserve touche le « fini quand » (« aucun de ces éléments ne se chevauche ») : le message d'enregistrement (y 595-675) passe sous la barre du bas (y 600). En plus, le chemin Given `?onglet=horizon&mode=expert` rend un panneau de 0 px, et il faut ouvrir le tiroir à la main. | R3b ; `R3b/ACAL1815.png`, `m1.json`, `m2.json` |
| ACAL1206 | GENERATEUR | PROUVEE | COCHABLE | Le texte du refus nomme les deux gestes. Le lien « fiche du lead » qui mène à la fiche est vu dans la même séance (ligne ACAL1211 de la trace). | R6a ; `R6a/1206_auto.png`, `1211_c_fiche.png` |
| ACAL1208 | GENERATEUR | PROUVEE | COCHABLE | Le champ « N° de Devis » montre « DEV-202606-0012 » en édition. Note : le cas « création ⇒ Généré automatiquement » n'est pas relu (non-régression). | R6a ; `R6a/1208_edit72.png` |
| ACAL1210 | GENERATEUR | PROUVEE | COCHABLE | Le « fini quand » est vérifié en code : `git grep 'type="number"' -- frontend/src/pages/ventes/generator frontend/src/pages/ventes/DevisGenerator.jsx` ne rend que deux commentaires. Preuve en direct : Chrome en-US, « 12,5 » reste 12,5 (18 panneaux, 12,87 kWc). Note : la saisie à séparateur de milliers du panneau industriel n'a pas été rejoué. | R6a ; `R6a/1210_cible.png` |
| ACAL1261 | DEVIS | PROUVEE | COCHABLE | Les cinq valeurs sont en français (Immergée, Gasoil, Pompe neuve, Goutte-à-goutte, Triphasé). Lead d'essai au lieu de 156/151, qui ne sont pas agricoles sur la pile. | R6b ; `R6b/g3_a.png` |
| ACAL1262 | GENERATEUR | PROUVEE | COCHABLE | L'onglet « Débit souhaité » est sélectionné, avec le texte « calculé depuis le débit souhaité ». | R6b ; `R6b/g3_a.png` |
| ACAL1233 | DEVIS | PROUVEE | PARTIELLE | Le « fini quand » est un affichage (« s'affiche « il y a … » à partir de 15 h 20 ») et la preuve demande l'historique du lead. Seule l'API est lue (heure réelle servie). La capture de l'historique ne montre que des dates (« 26/11/2026 »), pas l'heure ni « il y a ». | R7 ; `R7/e3.mjs`, `ACAL1233_1235_timeline_devis.png` |
| ACAL1235 | LEAD | PROUVEE | PARTIELLE | Le « fini quand » est tenu à l'écran (« Devis signé … — par anon_resp »). La même capture contredit le Then « sans acteur connu … l'écran n'affiche rien (jamais « ? ») » : les jalons « Devis envoyé — automatique » portent un avatar « ? ». | R7 ; `R7/ACAL1233_1235_timeline_devis.png` |
| ACAL1234 | LEAD | PROUVEE | PARTIELLE | Le « fini quand » est tenu à l'API (`lead_valeurs_modifiees` = horaires et équipes, relu 2 fois). La preuve « lead modifié ⇒ bannière sur le devis » n'a pas été lue à l'écran. Le Then « estampille ancienne ⇒ rien ; aucun devis existant n'allume la bannière » n'est pas vérifié. | R7 ; `R7/e10.mjs` |
| ACAL1277 | DEPLOY | PROUVEE | COCHABLE | La croix mesure 44 × 44 px sur iPhone 390 × 664. Touchée, elle ferme le bandeau et pose la clé. | R7 ; `R7/ACAL1277_avant.png`, `ACAL1277_apres.png`, `s2.json` |
| ACAL1325 | GENERATEUR | PROUVEE | COCHABLE | Aucun toast pendant 80 s, ni avant le clic. L'état « en cours » est tenu (start 302 ms → released 50 371 ms). Le devis créé est affiché. | R7 ; `R7/s7.json`, `ACAL1325b_pendant.png` |
| ACAL1224 | DEVIS | PROUVEE | COCHABLE | `retour_dixieme_ans` 2.8 est servi, et le PDF imprime « Sans batterie — remboursé en 2,8 ans » : les deux sont égaux. | R11 ; `R11/eco637.json`, `p637.txt` |
| ACAL1225 | DEVIS | PROUVEE | COCHABLE | 0 « D-CIQ » dans `economie-ci/` (12 devis) ni dans `etude-ci/preview`. `libelle` est servi, les clés `poste` et `motif` sont gardées. | R11 |
| ACAL1226 | DEVIS | PROUVEE | COCHABLE | Verdict `horizon_marginal` ⇒ `calcule` avec la source attendue. Une taille saisie reste `declare`. | R11 ; `R11/prev636.json`, `prev637.json` |
| ACAL1227 | DEVIS | PROUVEE | PARTIELLE | L'alerte et `champ_lead` `facture_ete` sont servis. La clause du « fini quand » « et qu'aucun chiffre ne change » n'a pas été comparée (lead neuf, pas d'avant/après), et « jamais imprimée au PDF » n'a pas été lu. | R11 |
| ACAL1217 | MOTEUR | PROUVEE | PARTIELLE | Le « fini quand » est tenu sur un brouillon avec lignes (adresse une fois, téléphone formaté), et l'envoyé garde son texte brut. Mais la note de la trace contredit le Then (« brouillon résidentiel ⇒ téléphone formaté ») : un brouillon sans aucune ligne imprime encore le téléphone brut. C'est un chiffre lisible par le client. | R11 ; `R11/adr_one.txt`, `env_640.txt` |
| ACAL1266 | MOTEUR | PROUVEE | COCHABLE | « Niveau statique » apparaît une seule fois, sur la ligne « déclaré par vous …, à confirmer par la visite » (grep -c = 1, sur 4 PDF). Note : les non-régressions « entrée mesurée » et « nombre de pages » n'ont pas été rejouées. | R11 ; `R11/ag_629.txt` à `ag_632.txt` |
| ACAL1628 | CALEPINAGE | PROUVEE | COCHABLE | Le 409 dit « Passez la fenêtre météo à une année (Réglages simulation) pour dimensionner par objectif ». La preuve est « API seulement » et elle est tenue. Note : le 202 « comme aujourd'hui » en fenêtre d'un an n'a pas été rejoué (réglage partagé). | R11 |
| ACAL1719 | CALEPINAGE | PROUVEE | PARTIELLE | La flèche foncée à liseré, la pointe pleine, les « + » et « − » et la légende à 9,1 pt sont vus sur deux chaînes de 8. Le Then « y compris pour une chaîne de 3 modules » (le cœur du constat sur 1934) n'est pas joué, et le plan de pose (When « plan de câblage ET plan de pose ») n'est pas lu. | R11 ; `R11/ACAL1719.png`, `ACAL1719_tete.png` |
| ACAL1293 | CALEPINAGE | DEFAUT | NON | 36-37 contrôles pour un plafond de 33 (tri : défaut réel). | R1a ; tri-defauts-R1a |
| ACAL1331 | CALEPINAGE | DEFAUT | NON | La pose ne suit pas la cible (tri : défaut réel). | R1a |
| ACAL1448 | CALEPINAGE | DEFAUT | NON | Même racine qu'ACAL1331. | R1a |
| ACAL450 | CALEPINAGE | NON-JOUEE | PARTIELLE | La clause « aucun conseil ⇒ aucune carte » n'est pas vue. | R1a ; `ACAL450.png` |
| ACAL1276 | DEPLOY | DEFAUT | NON | Jouée sur une route sans menu ERP (tri : erreur du relecteur). La tâche n'est pas prouvée. | R1a |
| ACAL1239 | DEVIS | NON-JOUEE | NON | Devis non généré. | R1a |
| ACAL1286 | CALEPINAGE | NON-JOUEE | NON | Spec non lancée ; plafond dépassé. | R1a |
| ACAL1347 | CALEPINAGE | NON-JOUEE | NON | Non mesurée. | R1a |
| ACAL1532 | CALEPINAGE | NON-JOUEE | PARTIELLE | La phrase de seuil est vue. Après rechargement, l'alerte est absente sans explication. | R1b ; `s2b.png`, `s2c.png` |
| ACAL1606 | CALEPINAGE | NON-JOUEE | NON | File de calcul bloquée. | R1b |
| ACAL1608 | CALEPINAGE | NON-JOUEE | NON | File de calcul bloquée. | R1b |
| ACAL1620 | CALEPINAGE | NON-JOUEE | NON | Non jouée. | R1b |
| ACAL1629 | CALEPINAGE | NON-JOUEE | NON | Non jouée. | R1b |
| ACAL1630 | CALEPINAGE | NON-JOUEE | NON | Clause par clause non vérifiée. | R1b |
| ACAL1631 | CALEPINAGE | NON-JOUEE | PARTIELLE | Seul le cas « sans courbe » est vu. | R1b ; `res_1.png` |
| ACAL1634 | CALEPINAGE | NON-JOUEE | PARTIELLE | La moitié « avec dégradation » n'est pas jouée. | R2a |
| ACAL1638 | CALEPINAGE | NON-JOUEE | NON | Aucune simulation terminée. | R2a |
| ACAL1641 | CALEPINAGE | DEFAUT | NON | Infobulle sans chaîne (tri : défaut réel). | R2a ; `b3_1_c1.png` |
| ACAL1644 | CALEPINAGE | DEFAUT | NON | Le toast montre le chemin technique (tri : défaut réel). | R2a ; `f5_refus_1440.png` |
| ACAL1646 | CALEPINAGE | NON-JOUEE | NON | Aucune simulation terminée. | R2a |
| ACAL1650 | CALEPINAGE | NON-JOUEE | NON | Réglage partagé. | R2b |
| ACAL1652 | CALEPINAGE | NON-JOUEE | NON | Cas inatteignable sur la pile. | R2b |
| ACAL1655 | CALEPINAGE | DEFAUT | NON | Tri : erreur du relecteur (26 étapes jamais ouvertes sur 55). La tâche reste non prouvée. | R2b |
| ACAL1665 | CALEPINAGE | NON-JOUEE | PARTIELLE | Absence de sentinelle vue ; scénario « cible chiffrée » non joué. | R2b ; `ACAL1665.png` |
| ACAL1735 | CALEPINAGE | DEFAUT | NON | Pente non propagée après rechargement (tri : défaut réel). | R3a ; `a7.json` |
| ACAL1666 | CALEPINAGE | DEFAUT | NON | Champs masqués vidés (tri : défaut réel). | R3a ; `e1_retour.png` |
| ACAL1668 | CALEPINAGE | NON-JOUEE | PARTIELLE | La moitié « devis lié, sa ligne par défaut » n'est pas jouée. | R3a ; `f1_batterie.png` |
| ACAL1667 | CALEPINAGE | DEFAUT | NON | Aucun avertissement affiché (tri : défaut réel). | R3a ; `g1.json` |
| ACAL1737 | CALEPINAGE | DEFAUT | NON | Section d'arrivée hors écran. | R3b ; `ACAL1737_lien.png` |
| ACAL1808 | CALEPINAGE | DEFAUT | NON | « Touchez le premier coin pour fermer » jamais vu. | R3b ; `ACAL1808_4pts.png` |
| ACAL1824 | CALEPINAGE | NON-JOUEE | NON | Spec non rejouée ; la mesure de 1815 contredit la garde. | R3b |
| ACAL1211 | GENERATEUR | NON-JOUEE | PARTIELLE | Le lien du message Auto-remplir est vu. La branche « graphique masqué » de l'aperçu n'est jamais rendue. | R6a ; `1211_b_carte.png` |
| ACAL1212 | GENERATEUR | NON-JOUEE | NON | Lignes C&I non composées. | R6a |
| ACAL1204 | GENERATEUR | NON-JOUEE | NON | Aperçu indisponible. | R6a |
| ACAL1205 | GENERATEUR | NON-JOUEE | NON | Non rejouée. | R6a |
| ACAL1228 | DEVIS | NON-JOUEE | NON | Aucun brouillon C&I constructible. | R6a |
| ACAL1256 | GENERATEUR | NON-JOUEE | NON | Non jouée. | R6a |
| ACAL1260 | DEVIS | DEFAUT | NON | kW tiré des CV non posé (tri : défaut réel). | R6b ; `h7_s1.png` |
| ACAL1259 | GENERATEUR | NON-JOUEE | NON | Production absente (conséquence d'ACAL1260). | R6b |
| ADEV155 | DEVIS | NON-JOUEE | PARTIELLE | Seule la moitié « niveau 14 » est vue. | R6b ; `devisC.json` |
| ACAL1240 | DEVIS | NON-JOUEE | NON | Site public absent de la pile. | R6b |
| ACAL1244 | LEAD | NON-JOUEE | PARTIELLE | Les PATCH sont vus. L'étude de 8 h et le questionnaire public ne sont pas joués. | R7 ; `e6.mjs` |
| ACAL1243 | LEAD | DEFAUT | NON | Le toast persiste au rafraîchissement (tri : défaut réel). | R7 ; `ACAL1243c_apres.png` |
| ACAL1245 | TRANSVERSE | NON-JOUEE | NON | Cas non reproduit. | R7 |
| ACAL1269 | LEAD | NON-JOUEE | NON | Non vérifiable clause par clause. | R7 |
| ACAL1237 | DEVIS | NON-JOUEE | NON | Aucun devis de niveau 15. | R11 |
| ACAL1238 | DEVIS | NON-JOUEE | NON | Aucun devis de niveau 15. | R11 |
| ACAL1674 | CALEPINAGE | NON-JOUEE | PARTIELLE | La moitié « avec bandes » n'est pas jouée. | R11 |
| ACAL1961 | CALEPINAGE | NON-JOUEE | NON | Branche « hors tolérance » non exercée. | R11 |
| ACAL1236 | DEVIS | NON-JOUEE | NON | Non jouée. | R11 |
| ACAL1716 | CALEPINAGE | NON-JOUEE | NON | Aucun rapport rendu. | R11 |
| ACAL1722 | CALEPINAGE | NON-JOUEE | NON | Cas absent de la pile. | R11 |

## Constats à ouvrir (hors cochage)

- ACAL1235 : avatar « ? » encore affiché sur les jalons « Devis envoyé — automatique » de l'historique du lead (`R7/ACAL1233_1235_timeline_devis.png`). C'est contraire au Then de la tâche (« jamais « ? » »).
- ACAL1217 : un brouillon résidentiel sans ligne imprime encore le téléphone brut au format une page (note de la trace R11). Le document est lisible par le client.
- ACAL1645 : la preuve de l'écriture est à refaire en cherchant `"type":"clim"` dans le corps POST du layout et dans le `roof_layout` relu. Le script cherchait le mauvais littéral.

## Remarques OPTIONNELLES (ne changent aucun verdict)

1. ACAL1632 : la note compte « Pas de temps de la simulation » parmi les 13 réglages. Ce n'est pas clairement un réglage de pertes, alors que le Then dit « le compte est celui des réglages de pertes ». Le filtre (`LigneValeursPubliees.helpers.js` l. 25-29) n'exclut que `electrique_societe.*`.
2. ACAL1658 : « 14310 kWh » est écrit sans espace de milliers, alors que la carte du haut écrit « 14 310 ».
3. ACAL1724 : la sous-ligne de la carte « Note de calcul » est coupée à l'écran (« il manque le … ») : le geste « lancez la simulation à l'étape Résultats » ne se lit qu'au survol ou dans le DOM.
4. ACAL1664 (capture) : après rechargement, le bandeau Expert dit « Enregistré à 16:21 » alors que la simulation a fini à 16:33 (vu dans `R2b/ACAL1664.png`, `k_production.png`). C'est à rapprocher d'ACAL1653, qui ne couvre que le cas sans rechargement.

## Ids COCHABLES

ACAL1632, ACAL1653, ACAL1658, ACAL1664, ACAL1724, ACAL1676, ACAL1714, ACAL1738, ACAL1823, ACAL1206, ACAL1208, ACAL1210, ACAL1261, ACAL1262, ACAL1277, ACAL1325, ACAL1224, ACAL1225, ACAL1226, ACAL1266, ACAL1628

## Deuxième passe (R4a, R4b, R5a, R5b)

Relecteur adverse neuf, lecture seule, 2026-12-04. Matière : `lot11-R4a.md`, `lot11-R4b.md`, `lot11-R5a.md`, `lot11-R5b.md` ; texte de chaque tâche au plan (`PLAN_AUDIT_CALEPINAGE.md`) ; captures ouvertes, JSON et scripts relus sous `C:/dev/taqinor-pile-revue/tmp/lot11/`. Règle : celle de la première passe. Une lecture au DOM (texte exact) vaut lecture, comme pour ACAL1724. La présentation « à côté de la maquette » n'est pas exigée quand aucune clause ne dépend de la comparaison. Rien n'a été lancé contre la pile.

| id | plan propriétaire | verdict du relecteur | MON verdict | clause non couverte (ou note) | trace et capture |
|---|---|---|---|---|---|
| ACAL1915 | CALEPINAGE | PROUVEE | COCHABLE | Le motif « Écart au devis non calculé : ce devis imprime une production recalculée à son rendu… » est lu au DOM (`acal1915-ecart-motif`). Le code ne l'affiche que si `ecart_devis` n'est pas servi (`PanneauEconomie.jsx::EcartProduction` l. 247), et la phrase n'existe que côté serveur (`services/ecart_devis.py::MOTIFS_ECART_DEVIS`) : l'API sert donc `ecart_devis` null et le motif. Note : calepinage 80 (devis brouillon) au lieu de 2040, absent de la pile. La phrase est sous le pli de la capture. | R4a ; `R4a/m1.json`, `m1.mjs`, `m1_eco.png` |
| ACAL1918 | CALEPINAGE | PROUVEE | COCHABLE | La cible valait 6 et non 5. Aucune clause n'en dépend : ce qui compte, c'est une cible plus petite que ce que le toit porte (20 tiennent), et c'est le cas. Ligne « Recommandé » 6, en-tête après le clic « 6 panneaux », 171 lignes, 0 doublon. Note : le clic n'a rien écrit (`puts: []`), car la pose était déjà la pose recommandée. L'« enregistrement » est donc celui relu à l'ouverture (« Enregistré à 17:58 », 6 panneaux). | R4a ; `R4a/c2b.json`, `c2.mjs`, `c2b_apres_clic.png` |
| ACAL1919 | CALEPINAGE | PROUVEE | COCHABLE | La carte dit « 6 panneaux … 20 tiennent au total à 0°, paysage, 6 posés pour votre cible. » : l'autre nombre est nommé, comme le Then le permet. | R4a ; `R4a/c4.json`, `c4_densite.png` |
| ACAL1925 | CALEPINAGE | PROUVEE | PARTIELLE | Le « fini quand » est tenu en clair : les 5 champs sont en colonne (champ = étiquette + 20 px), et le sélecteur occupe x 1087-1377 dans un panneau de 1040-1424. La « Preuve en direct » exige une capture « clair et sombre » : aucune capture sombre n'existe. | R4a ; `R4a/c4.json`, `c4_pan.png`, `d1.json`, `d1_module.png` |
| ACAL1926 | CALEPINAGE | PROUVEE | COCHABLE | Calepinage 80 au lieu de 2036, mais il a la propriété décisive : rouvert avec un toit enregistré, et 0 marqueur avant « Effacer ». Après « Effacer » confirmé : 1 `.maplibregl-marker`, et « 1 · Localisez le toit » est vu. Note : « Effacer » n'est pas enregistré, donc la persistance n'a pas d'objet. | R4a ; `R4a/e1.json`, `e1.mjs`, `e1_apres.png` |
| ACAL1936 | CALEPINAGE | PROUVEE | COCHABLE | Les trois « Régler » amènent chacun leur section d'arrivée dans la zone visible (titre et début du contenu au-dessus de 801). La réserve (« Dossier » et « Terre » ouvrent tous deux « Décisions ») ne touche aucune clause : la cible de « Dossier » est celle que sert le point (`PretAEnvoyer.helpers.js`, `controles[].points[].cible`). Note : la branche « Dossier ⇒ onglet d'ouverture Verdict » (`EtapeElectrique.jsx` l. 263) n'a pas été exercée sur la pile. | R4b ; `R4b/e2.json`, `e2.mjs`, `e2_dossier.png`, `e2_terre.png`, `e2_chutes.png` |
| ACAL1942 | CALEPINAGE | PROUVEE | COCHABLE | Toit sans contour (Guidé) : « Localiser » est blanc à filet, et le seul aplat doré est « Poser les panneaux ». Expert > Résultats > Pertes : « Recalculer » est blanc à filet, et le relevé ne trouve aucun bouton doré. | R4b ; `R4b/t1.json`, `t1_toit.png`, `x2.json`, `x2.mjs`, `x2_b.png` |
| ACAL1945 | CALEPINAGE | PROUVEE | PARTIELLE | Le « fini quand » est tenu : aucun panneau à l'étape Toit (Guidé), et les 20 reviennent à l'étape Panneaux. Mais la clause « la pose n'est pas modifiée » n'est pas prouvée, et la capture la contredit : après l'aller-retour Toit → Panneaux, l'en-tête passe de « Enregistré à 18:29 » à « Modifications non enregistrées », sans autre geste. Aucune comparaison de la pose n'a été faite. | R5a ; `R5a/b1.json`, `b1.mjs`, `b1_toit.png`, `b1_retour_panneaux.png` |
| ACAL1973 | CALEPINAGE | PROUVEE | COCHABLE | Étiquette lue au DOM : « Coupure d'urgence DC / arrêt rapide exigé ? ». L'écran n'a plus que le repli « Arrêt rapide » (`DecisionsElectriques.jsx` l. 82 et 184). Le texte complet ne peut donc venir que de `protections.questions[].question`, servi par `services/protections.py::LIBELLE_ARRET_RAPIDE`. Le champ est hors cadre sur la capture, mais lu au DOM : cela vaut lecture. Note : le Then nomme un « GET evaluation-electrique/ » qui n'existe pas. La lecture passe par `POST evaluer-electrique/` à corps vide, la seule route (`views/electrique.py` l. 298). | R5a ; `R5a/l3.json`, `l3.mjs`, `l3_electrique.png` |
| ACAL1978 | CALEPINAGE | PROUVEE | COCHABLE | Depuis l'atelier (calepinage 89) à 1440 × 900 : le pied « Retour à l'atelier » et « Envoyer le lien » sont en haut à droite (y 28), et la carte nuit flotte (largeur 372). Le clic sur « Retour à l'atelier » rouvre `/calepinage/89`. Note : la scène 3D n'était pas encore rendue (« La vue 3D se prépare… »), ce qui ne touche aucune clause. | R5b ; `R5b/c2.json`, `c2.mjs`, `ACAL1978_client.png`, `ACAL1978_retour.png` |

Constats à ouvrir (deuxième passe, hors cochage) :
- ACAL1945 : l'aller-retour Toit → Panneaux en Guidé fait passer l'en-tête à « Modifications non enregistrées » sans geste d'édition (`R5a/b1_retour_panneaux.png`). C'est à rapprocher du défaut ACAL1916 (R4a). Il faut prouver que la pose est inchangée, par un hash de pose avant et après.
- ACAL1925 : capture sombre à prendre. Par ailleurs, « Largeur de l'allée (m) » garde l'étiquette à gauche (`inline-flex`, `R4a/c4.json`). Ce champ est hors des cinq que la tâche nomme (remarque OPTIONNELLE).

Ids COCHABLES (deuxième passe) : ACAL1915, ACAL1918, ACAL1919, ACAL1926, ACAL1936, ACAL1942, ACAL1973, ACAL1978
