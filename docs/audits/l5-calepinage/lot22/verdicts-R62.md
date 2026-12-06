# Verdicts sur la trace R62 (rapport d'étude PDF) — vérificateur lecture seule, 06/12/2026

Pièces : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R62.md`. Pièces brutes : `C:/dev/taqinor-pile-revue/tmp/preuves/R62/`.
Code servi : `702c2e3f5`, ancêtre de `origin/main` (`git merge-base --is-ancestor` : oui). Correctifs : `origin/main..HEAD` (`dev-lot22`).
Aucun test lancé : les tests cités sont des tests serveur, lus dans `702c2e3f5` mais NON LANCÉS ici. Aucun montant, aucun nom de client.

Règle appliquée. Une clause est une promesse observable du « fini quand » ou du Then, faite sur une branche de code distincte.
Une répétition de la même branche n'est pas une clause (exemple : deux charges au lieu d'une, même boucle `consommation.py::_charges`).
Une précision d'emplacement ou de fichier n'est pas une clause non plus.
Les calepinages du plan (1898, 1983, 1976, 2025) sont absents de la pile. Les équivalents 575, 488, 532, 208 et 325 sont acceptés.

## Ce que j'ai rouvert moi-même
- 575, page 11. `r575_p11.png` regardée, puis un rendu ×3 de la zone du diagramme (PyMuPDF sur `pdf/rapport_575.pdf`) et les boîtes de mots :
  - bornes de gauche et de droite entières, en kWh entiers, dans le cadre ;
  - aucune étiquette de % ne chevauche sa voisine (abscisses relues) ;
  - aucune étiquette coupée.
- 575, page 12. `r575_p12.png` regardée : « Ombres proches — non calculé — Le document ne porte aucune matrice d'ombrage 12×24… ».
  C'est le texte exact du `motif_omission` de l'étape `ombrage_proche` de `res/575.json`, et pas celui de `horizon`.
- Mots hors page. `grep -c "HORS PAGE"` sur les 6 `pdf/r*.txt` (contrôle de `outils/rend.py`) donne 0 partout.
- 488, page 14. `r488_p14.png` regardée. Je l'ai confrontée champ par champ à `res/488.json` `consommation` :
  - origine « saisie du calepinage » pour `layout` ;
  - les trois totaux ;
  - la charge, avec sa méthode, sa source et ses 3 hypothèses ;
  - les 12 mois en lettres, chaque valeur égale à celle servie.
- 532. `consommation` = null dans l'API.
  - Le sommaire passe de « Production 13 » à « Autoconsommation et batterie 14 ».
  - Les mentions de consommation restantes sont : la page 12 (schéma ACAL1635), la page 18 (avertissements du moteur) et l'étape « auxiliaires » de l'annexe.
- 208, page 15. `r208_p15.png` regardée : « Janvier … Novembre », puis « Décembre (mois le plus défavorable) ».
  `grep -c -w layout` vaut 0 sur les 5 rapports en français. La seule occurrence est dans `r575_en.txt` (« layout entry », traduction voulue de `libelles_document.py` l. 341).
- 575, page 22 (`r575_p22.png`), et 575 en anglais, page 21 (`r575_en_p21.png`), regardées.
  Les 4 limites y sont imprimées dans la langue du rapport : 4 sur 4 `texte_fr` et 4 sur 4 `texte_en`, recherche normalisée dans le texte extrait.
  Aucun `texte_fr` dans le rapport anglais.
- Annexe « Non calculé ». Chaque étape à `motif_omission` non vide de l'API a sa ligne, avec son libellé et son `motif_lisible` :
  575 = 14/14, 325 = 15/15, 488 = 12/12, 532 = 14/14, 208 = 14/14 (script Python sur `res/*.json` et `pdf/r*.txt`).

## Verdicts

| tâche | verdict | preuve | reste |
|---|---|---|---|
| ACAL1635 | **SANS RÉSERVE** | R62 : 575, pages 11 et 12 (`r575_p11.png`, `r575_p12.png`, rendu ×3) ; 0 mot hors page ; motif = `ombrage_proche` servi | — |
| ACAL832 | **SANS RÉSERVE** | R62 : 488, page 14 (`r488_p14.png`) confrontée à l'API ; 532 sans section ni ligne « non calculé » (`r532.txt`, sommaire et annexe) | — |
| ACAL1744 | **NON COCHABLE** | R62 : 208, page 15 et 488, page 14 vus ; 0 « layout » en français | Clause manquante : le Then « l'origine est … « profil de la facture » » (voir ci-dessous) |
| ACAL751 | **AVEC TEST NOMMÉ** | R62 : 575 fr, page 22 et 575 en, page 21 (4/4 servis) ; + `test_calx330_annexe_hypotheses.py::LimitesConnuesTest::test_sans_limites_le_titre_et_la_mention` (non lancé) | — |
| ACAL1626 | **AVEC TEST NOMMÉ** | R62 : 5 rapports, chaque étape omise une ligne au motif lisible ; + `test_calx330_annexe_hypotheses.py::NonCalculeTest::test_un_resultat_complet_ne_publie_aucune_omission` (non lancé) | — |
| ACAL694 | déjà `[x]` (plan l. 968) | non rejugée | — |

Détail par tâche :
- **ACAL1635.** Les 3 clauses du « fini quand » sont vues :
  - étiquettes entières ;
  - rien ne sort de la page ;
  - « Ombres proches » porte le motif de l'ombrage proche.
  Le Then « énergies au kWh » est vu aussi (pages 11 et 12 : kWh entiers).
  Le regroupement de l'écrêtage sous « Câbles et onduleur » (défaut 10) ne contredit aucune clause.
- **ACAL832.** Les 5 clauses du « fini quand » sont vues : origine, total, charge avec sa méthode, profil mensuel, et rien sans consommation.
  Le titre anglais « Consumption and assumptions » est présent dans `r575_en.txt`.
  Le défaut « .; » ne contredit aucune clause. Chaque hypothèse est imprimée TELLE QUE SERVIE ; seul le séparateur `'; '.join` de `rapport/consommation.py::_charges` est ajouté après le point final servi. C'est un défaut esthétique, trié plus bas.
- **ACAL1744.** Le « fini quand » (ni 1…12 ni « layout » dans Hors réseau et Consommation) est vu.
  Le Then promet en plus « profil de la facture », sur la branche distincte `cons_origine_facture_lead` (`libelles_document.py` l. 348). Cette branche n'est vue ni en direct ni par un test :
  - `test_calx297_rapport_etude.py::ConsommationEtSectionsOmisesTest::test_acal1744_mois_en_lettres_et_origine_traduite` ne rend que `layout`, et ne vérifie que l'égalité des ensembles de clés ;
  - `git grep "profil de la facture\|cons_origine"` dans les tests de `702c2e3f5` : aucun rendu de `facture_lead`.
  Geste à rejouer : sur une copie de calepinage SANS courbe saisie, rattachée à un lead qui porte une facture, simuler, puis `GET …/rapport-etude.pdf/` et lire la page Consommation.
  Autre voie : un test nommé dans `test_calx297` qui rend `courbe_origine='facture_lead'` et affirme « profil de la facture ».
- **ACAL751.** Clause 1 vue en direct, en français et en anglais.
  Clause 2 (« sans `limites_connues` ») : non rejouable, car les 188 résultats de la pile portent tous les 4 limites. Le test l. 298 affirme le titre, la mention « aucune limite déclarée par cette version », l'absence de `<li>` et la présence de « Non calculé ».
- **ACAL1626.** Le « fini quand » est vu sur 5 équivalents de 1983 (12 à 15 étapes chacun).
  Le Then « un résultat complet dit « aucune » » est non rejouable : le minimum observé est de 12 étapes omises. Le test l. 197 vide tous les `motif_omission` de l'exemple, puis affirme 2 lignes et `<td colspan="2">aucune</td>`.
- **ACAL694.** Déjà cochée : `- [x] ACAL694` (plan l. 968). L'omission vue en page 13 de 575 lui est conforme.

Une preuve a-t-elle été faussée par un défaut de la même trace ? Non.
- L'année partielle ne touche que 325 : `production.mensuel` d'août à décembre vaut null. Les rapports 575, 488, 532 et 208 portent 12 mois servis, sur la fenêtre `seriescalc` 2014-2023.
- Sur 325, seul ACAL1626 s'appuie. Il compte des étapes omises, sans rapport avec la production.
- Le défaut « Conforme oui » ne touche aucune clause jugée ici.

## Tri des défauts de la trace

Ordre de gravité : chiffre ou message faux > blocage > confort > esthétique. « HEAD inchangé » signifie que `git log --oneline origin/main..HEAD -- <fichier>` ne montre aucun correctif.

1. **Année partielle imprimée comme annuelle (325) — RÉEL — chiffre faux (document client).** HEAD inchangé.
   - Preuves. Dans `res/325.json` : `meteo.service` = `fichier`, `mensuel` d'août à décembre = null, `total.complete` = true, `portee` = `annee_moyenne`, `annees_fenetre` = 1, `specific_yield_kwh_kwc` calculé sur 7 mois.
     `performance.periode` vaut « partielle (mois : janvier … juillet) » : le serveur SAIT que la période est partielle.
     `consommation.profil_mensuel` n'a que 7 mois. `r325.txt` page 3 : « Production annuelle P50 ». Page 12 : août à décembre en « — », aucune mention « partielle ».
   - Causes :
     - `services/meteo_fichier.py::_verifier_calendrier` refuse les trous, les doublons et le désordre, mais pas une série contiguë de moins de 12 mois. Sa docstring promet pourtant d'éviter « une année incomplète qui aurait l'air entière ».
     - `services/chaine_pertes.py::_bloc_production` (HEAD l. 1329 et 1392) : `annees_fenetre = len(annuel)` = 1 ; `'portee': PORTEE_ANNEE_MOYENNE` sans condition ; `'complete'` vient de `completude_de_la_chaine`, qui ne lit que le socle de pertes et jamais la couverture des mois ; `_rendement(total_kwh, kwc)` donne le productible spécifique sur 7 mois.
     - `services/courbe_charge.py::construire_courbe_charge` : `total_kwh = moyenne(bilan['total_kwh'], annees)` sur les seuls instants de la série.
     - `services/performance.py::_periode` produit la mention partielle, mais aucun rédacteur de `services/rapport/` ne lit `periode` (`git grep periode` : 0) ; `rapport/production.py` ne lit que `total.complete is False`.
   - À décider par la lane : refuser à l'import un fichier qui ne couvre pas 12 mois, ou publier une portée partielle (`complete` false et mention dans le rapport).
2. **« Conforme : oui » contre les verdicts non conformes (575, 208, 532) — RÉEL — verdict faux (document client).** HEAD inchangé (`chaines.py` l. 1533).
   - Preuves (API). Pour les trois calepinages, `electrique.onduleurs[0].conforme` = true. Dans le même bloc, `electrique.verdicts` porte `ratio_dc_ac` conforme false, et `courant_par_entree_mppt` conforme false (`bloquant` true sur 575 et 208). `r575.txt` page 6 imprime « … | 2 | oui ».
   - Cause : `services/chaines.py::bloc_electrique` écrit `'conforme': not evaluation.bloquants`.
     Cette valeur ne lit que les bloquants du dimensionnement (`evaluer_onduleurs`). Elle ignore les `verdicts` reçus par la MÊME fonction, qui les publie juste à côté (`'verdicts': list(verdicts)`).
   - Imprimé tel quel par `rapport/systeme.py::_table_onduleurs` (l. 157-161) et `rapport/electrique.py::_table_onduleurs` (l. 96-98). Ce sont les deux seuls lecteurs (`git grep` HEAD).
3. **ACAL376 : PVGIS nommé sur une étude faite sur fichier — RÉEL — message faux (source attribuée à tort).** La tâche est déjà `[x]` (plan l. 561) : il faut la reprendre. HEAD inchangé.
   - `services/pvgis_serie.py::MOTIF_COMPOSANTES_ABSENTES` (HEAD l. 165-167, « pour cette réponse PVGIS ») ;
   - `services/chaine_resolution.py::note_de_resolution` (HEAD l. 43, « PVGIS sert une ligne par heure ») ;
   - preuve : `res/325.json` `meteo.note_resolution` avec `appels_pvgis` = 0.
4. **PV*SOL « une donnée = une donnée » (6 rapports) — RÉEL — message faux (formule de référence illisible).** HEAD inchangé.
   - Source : `services/etapes/onduleur.py` l. 62 (« P_AC = P_DC · η… »).
   - Défiguré par `services/rapport/champs_lisibles.py::_technique_en_prose` (via `_nettoyer`) : `P_AC` et `P_DC` sont pris pour des identifiants techniques et remplacés par `UNE_DONNEE`. La même référence de `etapes/mppt.py` l. 69 est exposée au même traitement.
5. **ACAL1928 « Réglages utilisés » en clés brutes — DÉJÀ CORRIGÉ dans `dev-lot22` (063695683), non servi, non rejoué.**
   - `BandeauProvenanceProduction.jsx::ReglagesUtilises` passe par `BandeauProvenanceProduction.helpers.js::nomDuReglage`, `valeurDuReglage` et `libelleSource` ; le tableau σ par `nomDeComposante`.
   - Écart avec la tâche. `seuil_bas_dc_ac` s'écrira « Taille minimale des panneaux face à l'onduleur » (`reglages/profilDepart.js` l. 30), et non « Rapport panneaux / onduleur trop bas » comme l'exige le « fini quand » d'ACAL1928. Il faut un amendement du texte de la tâche, ou une décision. La clause rapport (pages 3 et 12) reste NON-JOUÉE.
   - « source : lead_gps » (Contexte géographique) n'est pas touché par ce commit : non vérifié.
   - Gravité : confort (écran interne).
6. **Code brut « hors_reseau », page 16 de 208 — DÉJÀ CORRIGÉ dans `dev-lot22` (4f06bbe35), non servi.**
   - Cause : `services/etapes/autoconsommation.py::MOTIF_HORS_RESEAU` (« c'est le bloc « hors_reseau » qui… »). Il dit désormais « le fonctionnement hors réseau » (`git log -S` sur le fichier).
   - Gravité : confort.
7. **Mois affichés 1..12 — RÉEL — esthétique (le jumeau d'ACAL1744 n'a pas été suivi).** HEAD inchangé.
   - `rapport/autoconsommation.py::_bloc_autoconsommation` l. 105 (`_n(m.get('mois'))`) ;
   - `rapport/validation.py::_table_mensuelle` (`'<td>%d</td>' % m`).
   - Ne contredit pas ACAL1744, dont le périmètre se limite à Hors réseau et Consommation.
8. **« Adresse du site » barrée — DÉCISION (voulue par CALX295) — esthétique.**
   - `services/documents/gabarit_document.py` l. 407-408 : « BARRE ce qui ne l'est pas » ; `<s>` en l. 481.
   - Changer ce rendu est une décision du fondateur ; `decisions.yml` n'en contient aucune.
9. **Rapport anglais à moitié en français — RÉEL — confort.**
   - `rapport/annexe_hypotheses.py::html_de_section` garde ses titres en français en dur (l. 151, 211, 328-329), hors périmètre d'ACAL751 par le texte même de la tâche.
   - Les motifs et les sources servis n'existent qu'en français.
10. **Écrêtage rangé sous « Câbles et onduleur » — RÉEL — confort.**
    - `services/regroupement_pertes.py::POSTES` met `ecretage` dans `cables_et_onduleur`. Le libellé ne nomme pas la première perte de 575 (page 11 : 45,127 %).
11. **« .; » entre les hypothèses — RÉEL — esthétique.**
    - `rapport/consommation.py::_charges` : `'; '.join(...)` sur des textes servis qui finissent déjà par un point. Ne contredit pas ACAL832.

## OPTIONNEL (hors verdicts)
- ACAL751 : le Then « jamais le /proposal » n'a pas été joué (la trace le dit). La tâche met « le rapport remis au client » hors périmètre : je le lis comme une borne, pas comme un livrable. Un `GET` du PDF /proposal avec recherche de « Limites connues » / « Known limitations » la fermerait.
- 575, page 11 : les pourcentages restent à 3 décimales (« 45,127 % », « 4,665 % »). Le « fini quand » d'ACAL1635 ne vise que les énergies.
- 208, page 15 : des nombres au point décimal dans un texte français (« 98.0 % », « 61237.2 kWh sur 3652.0 jour(s) »). Non tracé au code.
- 325, page 3 : le PR (0,61) est imprimé sans sa période partielle, alors que `performance.periode` la sert. C'est un sous-cas du défaut 1.

Non couvert : aucun test lancé ; /proposal non ouvert ; « source : lead_gps » non tracé ; les planches 1 à 4 des 6 rapports n'ont pas toutes été rouvertes (seulement les pages citées ci-dessus).

COCHABLES: ACAL1635=preuves-R62.md ACAL832=preuves-R62.md ACAL751=preuves-R62.md ACAL1626=preuves-R62.md
