# Vérification des preuves du relecteur P46 (lot 16, b)

Trace jugée : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P46.md`. Preuves : `C:/dev/taqinor-pile-revue/tmp/preuves/P46/`.
Plan : `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (lignes 1006, 1005, 1004, 989, 990, 1246, 1232, 1261, 1282).
Pile : front 127.0.0.1:5251, branche servie dev-lot12. `git merge-base --is-ancestor dev-lot12 HEAD` donne « dev-lot12 ancestor of HEAD ».
Leads de la pile : 1669 (calepinage 396, sans facture) et 1671 (calepinage 398, avec facture).
Je n'ai exécuté aucun test. Chaque test cité ci-dessous a été LU, pas exécuté.

## Tableau

| Tâche | Annoncé | Verdict | Clause manquante |
|---|---|---|---|
| ACAL853 | PROUVEE | NON COCHABLE | La règle « deux pans : le Total est la somme des zones, la zone active porte le kWh de sa carte » n'est ni jouée ni testée. Le cas à un pan est prouvé. |
| ACAL852 | PROUVEE | COCHABLE | — |
| ACAL851 | PROUVEE | NON COCHABLE | « Même kWc que l'onglet Production » : la capture montre « Simulation en cours », sans kWc. Cas « module par défaut, × 720 W » et « deux modules : nombre seul » non joués. Le cas « pmaxWc null » n'est ni jouable ni testé. |
| ACAL780 | PROUVEE | NON COCHABLE (mineur) | Les champs PAC (puissance + COP) et clim (BTU + EER + heures) ne sont pas montrés à l'écran. |
| ACAL781 | PROUVEE (réserve) | NON COCHABLE | « La ligne disparaît sans charge » : jouable, mais pas jouée. |
| ACAL755 | PROUVEE (réserve) | COCHABLE | — (la moyenne et la somme sur une série horaire sont prouvées par un test lu) |
| ACAL738 | non jouable | COCHABLE par test | — (l'impossibilité est vérifiée ; le test a été lu) |
| ACAL774 | non jouable | NON COCHABLE (jouable) | Le refus « modules posés sans kWc » et le lien vers Matériel électrique. Le cas se monte, voir le geste plus bas. |
| ACAL813 | non jouable | NON COCHABLE (jouable) | Toute la Preuve en direct. 398 est un toit plat à châssis, ce qui suffit. |

## Détail par tâche

### ACAL853, NON COCHABLE
**Prouvé** : avec un pan fermé, les deux cartes affichent le même kWh.
- 398 avant le choix du module (`c1.out` et `c1_853_avant_module.png`) : `#rp9-reco-prod` = `#rp9-areas-total-prod`.
- 396 (`k1.out`, `k1_396_reco.png` et `k1_396_total.png`) : les deux cartes affichent « … kWh/an · simulation ».
- « Carte pas encore peinte : le calcul du solveur sert » est couvert par `apps/web/src/scripts/roofPro11/zones.test.ts::ACAL853 — liveActiveResult…` (deux cas, lus).
- `estimatorRuntimePro10Pro11.test.ts` (lignes 2159-2185) a été lu. Il ne compte qu'un pan.

**Manque** :
- Les preuves ne contiennent aucun calepinage à deux pans.
- Aucun test à deux pans n'a été repéré.
- La trace décrit la clause comme « pas de chiffre tant qu'aucun module n'est posé » : ce n'est pas la clause du plan.

**Geste** : sur 398, « + Ajouter une zone », tracer et fermer un second pan, puis capturer :
- la carte de chaque zone ;
- le Total (somme) ;
- la Recommandation de la zone active (égale au kWh de sa carte).

**Observation (hors 853)** : sur 398, le Total ajoute « · simulation : … (écart …) » et la carte Recommandation ne le fait pas.
- Cause : `affichageErp.ts::texteTotalProduction` appelle `texteSimulation`, alors que `optimizer.ts` (ligne 1145) peint `rp9-reco-prod` avec la production servie seule.
- Le plan exclut de 853 l'écart atelier/simulation. Ce point est à verser à ACAL1612/2022 s'il n'est pas voulu.

### ACAL852, COCHABLE
- Écran :
  - 396 sans facture : « — facture inconnue » et « Facture inconnue — saisissez-la… » ; la bande ne contient aucun montant.
  - 398 avec facture : couverture et économie servies.
  - Sources : `k1.out` et les captures k1.
- « Non viable » et « aucun panneau » restent intacts : ces messages passent avant la phrase de couverture (`optimizer.ts`, lignes 882-892 et 1461-1470, lues).
- Test : `estimatorRuntimePro10Pro11.test.ts`, lignes 2089-2122, lu.

### ACAL851, NON COCHABLE
**Prouvé** : Canadian 710 puis Jinko 710 donnent « 6 × 710 W » et « 4,26 kWc » sur les deux cartes (`c1.out`, `c2.out` et `c2_851_jinko710.png`).

**Manque** :
- `c2_851_production.png` affiche « Simulation en cours… Calcul de fond n°474 — 5 % ». Le kWc de l'onglet Production n'y figure pas. Les lignes kWc de `c2.out` viennent de l'en-tête de page et des cartes.
- Les cas « module par défaut, N × 720 W » et « deux modules différents, N panneaux » ne sont pas joués.
- Le code est conforme :
  - `zones.ts`, lignes 580-603 : `watts.size > 1` donne le nombre seul, `kwc` null donne « — », avec repli sur `MODULE_PAR_DEFAUT_ATELIER`.
  - Les tests demandés par le plan manquent dans `estimatorRuntimePro10Pro11.test.ts`, lignes 2042-2087 : seuls deux cas y figurent, ni « deux modules » ni « pmaxWc null ».

**Gestes** :
1. Sur 398, attendre la fin de la simulation, puis lire le kWc du héros de l'onglet Production.
2. Choisir « Module par défaut de l'atelier » et lire « 6 × 720 W ».
3. Ajouter une seconde zone avec un autre module et lire « N panneaux », sans unité.
4. « pmaxWc null » n'est pas jouable (il faudrait écrire au catalogue). Il faut ajouter un test.

### ACAL780, NON COCHABLE (mineur)
**Prouvé** :
- saisie de la voiture et liste « … de 22 h à 24 h · 2 h par jour » (`d1_saisie.png` et `d1_ajoutee.png`) ;
- case « déjà dans mes factures » ;
- formulaire suivant vide ;
- document `charges[]` (`d2.out`) ;
- relecture après rechargement (`e1_rechargement.png`) ;
- énergie servie (`res398.json`, `consommation.charges[0].code = vehicule`, et `g1_781_charges.png`).

Le premier rechargement vide (d1) est bien un artefact : `d2.out` montre la charge présente dans le document.

**Manque** : les champs propres à la PAC et à la clim ne sont pas montrés à l'écran.
- Le code est conforme : `chargesAvenir.ts::CHAMPS_PAR_TYPE`, lignes 47-67.
- La clim est testée (ACAL1645 dans `chargesAvenir.test.ts`). La PAC ne l'est pas.

**Geste** : dans `[data-cons-charge-type]`, choisir « Pompe à chaleur » puis « Climatisation », et capturer les champs de chacune.

**Énoncé du plan à corriger** : le plan écrit `[22, 23, 0]`, soit 3 h, ce qui contredit « 22-24 h ».
- Le livré `[22, 23]` (fin exclue, commentaire de `chargesAvenir.ts::fenetreDepuisTexte`) concorde avec le « 2 h/jour » du serveur.
- Ce n'est pas un défaut produit.

**Trace** : e1 n'a qu'une capture, sans `.out`.

### ACAL781, NON COCHABLE
**Prouvé** : la ligne « Charges ajoutées » et le détail (libellé, énergie, méthode « 2 h/jour ») dans `g1_781_charges.png`, qui concordent avec `res398.json`.
- « prévue » est absente à juste titre, puisque `planifie` vaut false.
- « prévue » et « plafonnée par la borne » sont couvertes par `PanneauProduction.test.jsx`, lignes 852-922 (lues).

**Manque** : « disparaît sans charge », jouable à l'écran.

**Geste** : sur 396 (simulé, sans charge), Résultats > Production. Constater l'absence de `[data-testid="calx-charges-ajoutees"]` et capturer.

### ACAL755, COCHABLE
- Le menu « Pas : jour » est présent (`i2_pas_jour.png`).
- `diff serie_horaire.csv serie_jour.csv` : seule la ligne 10 diffère. En pas jour, c'est la ligne « Pas de temps;jour — puissances = moyenne…, énergies = sommes ». Le paramètre est donc bien reçu par le serveur.
- Le fichier contient une ligne par jour, et une série déjà au jour est rendue telle quelle (données identiques).
- La règle moyenne et somme sur une série horaire n'est pas jouable : la fenêtre pluriannuelle est déjà agrégée au jour. Elle est couverte par `test_calx313_colonnes_export.py::PasJourTest::test_une_ligne_par_jour_moyenne_des_puissances_somme_des_energies` et `::test_une_serie_deja_au_jour_n_est_pas_agregee_deux_fois` (lus).
- Le refus du pas 15 min est couvert par `PasDeTempsTest::test_pas_15min_refuse_explicitement_et_aucun_fichier` (lu).

### ACAL738, COCHABLE par test
- L'impossibilité est vérifiée :
  - `TapisHoraire.jsx::journeesTypes` (ligne 165) saute les points `heure === null` ;
  - le bloc n'est rendu que si `journees.length > 0` (ligne 390) ;
  - `g1_781_charges.png` montre « Série journalière (météo pluriannuelle) ».
- Les trois repères sont couverts par `TapisHoraire.test.jsx`, describe ACAL738, lignes 385-423, trois cas, lus :
  - courbe P_DC en `strokeDasharray="4 3"` ;
  - limite de l'onduleur ;
  - phrase du motif quand la puissance ou la borne manque.
- **Trace** : h1 et h2 n'ont ni sortie ni capture, et `g1_738_journee.png` est absent.

### ACAL774, NON COCHABLE, jouable
- « Effacer ne retire pas les panneaux » est un artefact du script :
  - `j1.mjs` attend un `dialog` natif ;
  - l'écran pose la question dans la page (« Effacer 1 pan ? Effacer / Garder », `bandeauAnnuler.ts::demanderEffacer`), qui n'a jamais été cliquée (`j1_efface.png`).
- Le compteur qui s'arrête à 1 est voulu (`optimizer.ts`, ligne 644).
- Même un pan vide ne montre pas le lien attendu. `manquants_simulation.py::_cible_sans_module` (ACAL1639) donne :
  - aucun pan : étape « toit » ;
  - un pan sans module : étape « panneaux ».

  Le lien « Ouvrir le matériel électrique » n'apparaît que si des modules sont posés sans kWc (`plans_equipes`, `simulation.py`, ligne 740 ; `suiviSimulation.js::CIBLES_HORS_REGLAGES`).

**Geste** :
1. Créer un calepinage neuf (lead de test) et y tracer un pan.
2. Poser des modules avec « Module par défaut de l'atelier ». Ne désigner aucun module PV dans Matériel électrique et ne lier aucun devis.
3. Enregistrer, puis Résultats > Production > « Lancer la simulation » : le refus doit afficher le lien.
4. Cliquer le lien et constater l'URL `?onglet=materiel-electrique`.
5. Second cas : un site non localisé donne `site.pin`, qui renvoie vers l'atelier.

Le comportement de repli est couvert par `PanneauProduction.test.jsx`, lignes 425-466 (lues).

**Non vérifié** : je ne sais pas si, sur la pile, le module par défaut de l'atelier produit bien un kWc nul côté serveur. Il faut le constater en jouant le geste.

### ACAL813, NON COCHABLE, jouable
- Le balayage vaut aussi pour un « toit plat à châssis » (`PanneauOptimiser.jsx`, ligne 128 ; `balayage.py`, ligne 11). 398 est un toit plat à châssis, plein sud.
- Un budget d'appels épuisé n'est pas une limite de la pile.
- Aucune preuve ne figure dans le dossier.

**Geste** :
1. Sur 398, Résultats > Optimiser, choisir juillet dans `#acal813-critere`.
2. Lancer, attendre, puis lire « X° pour juillet, Y° pour l'année : + N kWh en juillet ».
3. Cliquer « Appliquer pour ce mois » et constater l'inclinaison appliquée.

## Classement des trois observations
1. **Deux ajouts de la même charge créent un doublon** : c'est voulu. Deux voitures sont un cas légitime et le plan ne l'interdit pas (`d2.out` et `e1_rechargement.png`). En revanche, le doublon révèle un DÉFAUT PRODUIT mineur, décrit plus bas.
2. **« Effacer » ne retire pas les panneaux et le compteur s'arrête à 1** : ce n'est pas un défaut. Le premier point est un artefact du script (question posée dans la page, jamais cliquée), le second est voulu. Pour monter 774, voir le geste ci-dessus : des modules posés sans kWc, et non un pan vide.
3. **La simulation se relance après chaque enregistrement** : c'est voulu (décision « la simulation part seule »). Cela n'empêche pas 774, puisqu'un refus ne produit pas de résultat. L'affichage du refus en relance automatique n'a pas été vérifié.

## Corrections proposées
- **DÉFAUT PRODUIT (mineur), `frontend/.../ChargesAjoutees.jsx`** : `<li key={c.code} data-testid={`calx-charge-${c.code}`}>`, or `courbe_charge.py` (ligne 971) pose `code = type`. Deux charges du même type produisent donc des clés React et des testid en double.
  - Correction : `charges.map((c, i) => <li key={`${c.code}-${i}`} data-testid={`calx-charge-${c.code}-${i}`}>`
  - Les sélecteurs de test sont à ajuster.
- **Plan, ACAL780** : remplacer `[22, 23, 0]` par `[22, 23]` (fin exclue, 2 h).
- **Tests manquants, ACAL851** : ajouter les cas « deux modules : nombre seul » et « pmaxWc null : kWc — » dans `estimatorRuntimePro10Pro11.test.ts`.
- **Test manquant, ACAL780** : ajouter les champs PAC (`puissance_kw`, `cop`, `heures_fonctionnement`) à `chargesAvenir.test.ts`.
- **Trace P46** :
  - corriger l'énoncé de 853 ;
  - joindre les `.out` de e1, h1 et h2 ;
  - reclasser 774 et 813 en « jouables ».

## Non couvert
- Aucun test n'a été exécuté.
- Je n'ai rien rejoué sur la pile : mes verdicts reposent sur les fichiers de preuve et sur le code de HEAD.
- La conformité de dev-lot12 avec HEAD n'est vérifiée que par l'ascendance.

## Remarques optionnelles
- En pas jour, la note de troncature disparaît du CSV, et le fichier reste nommé `calepinage-398-horaire.csv`.
- `chaine_pertes.py` (ligne 957) : la note de troncature dit « moyenne de chaque colonne », alors que `_agreger_au_jour` (lignes 1013-1023) SOMME les énergies.
- L'asymétrie Recommandation/Total sur le suffixe « simulation » (voir ACAL853).
