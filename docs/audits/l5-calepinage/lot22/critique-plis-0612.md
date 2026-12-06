# Critique des trois plis du 06/12 (lot 22) : hérités serveur, réponses à l'écran, refus en clair

Vérificateur en lecture seule. Tête 07698974d. Diffs lus : `git diff 58231c09b^1 58231c09b` (hérités, 12 fichiers),
`git diff 631b5cfbc^1 631b5cfbc` (réponses écran, 9 fichiers), `git diff b928d9dba^1 b928d9dba` (refus, 10 fichiers).
Demandes du fondateur : `reponses-fondateur-0612-b.md` n° 1, 7, 8, 10.

## Défauts (correction ou écart à la demande)

| n° | défaut | fichier::symbole | attendu | servi | correctif en une phrase |
|---|---|---|---|---|---|
| 1 | ACAL1827 : les cotes du « toit entier » peuvent être PÉRIMÉES, donc un chiffre faux sous « Longueur / Largeur ». | `frontend/src/features/calepinage/atelier/coque/etapes/EtapeToit.helpers.js::lireCotes` l. 110-111, qui lit les champs de `#rp9-toit-cotes`. Ces champs ne sont jamais vidés : `apps/web/src/scripts/roofPro11/toitParCotes.ts::monterToitParCotes` l. 114-119 se contente de masquer le formulaire (`rangee.hidden = !deps.vide()`). Aucun autre fichier n'écrit dans ce formulaire (grep `rp9-toit-cotes` : seuls `toitParCotes.ts`, `EtapeToit.helpers.js`, des tests et `acal7.spec.js`). | Les cotes du toit tel qu'il est, ou des champs vides avec « Les cotes du toit entier ne sont pas connues. » | Les deux champs (désactivés) montrent la saisie de « Créer le toit », même après qu'un pan a été tracé à la main en plus, qu'un pan a été recoté (Avancé, « Appliquer les cotes ») ou que le toit a été effacé puis retracé à la main en deux pans. Le chiffre est alors présenté comme celui du toit entier, à tort. | Ne servir `toit` que si le contour courant est encore le rectangle créé par cotes (sinon `null`), ou vider `#rp9-toit-cotes` à l'effacement et au premier geste de tracé. |
| 2 | ACAL1827 : avec deux pans ou plus, l'étape guidée ne permet plus de modifier la cote du pan sélectionné (fonction retirée sans demande). | Avant le pli (`git show 631b5cfbc^1:…/EtapeToit.jsx`, `Dimensions`), on avait `desactive = cotes.mode === 'aucun' \|\| cotes.desactive` et `surSortie = cotes.mode === 'pan' ? appliquer : undefined` : la cote d'un pan rectangulaire se modifiait, quel que soit le nombre de pans. Après le pli (`EtapeToit.jsx::Dimensions` l. 62-63, 72) : `desactive = toitEntier \|\| …` et pas de `surSortie`. Le test « Dimensions renvoyées au constructeur » a été ramené à un seul pan (`EtapeToit.test.jsx` l. 843-844). Seul autre chemin restant : le panneau du script `#rp9-pan-geometry`, « Appliquer les cotes » (`zones.ts::ensureGeometryPanel` l. 739-752, clic l. 943), qui n'est visible qu'en Avancé (en-tête d'`EtapeToit.jsx` : « masqués en guidé, visibles en Avancé »). Le glisser des coins sur la carte change la forme, pas une cote chiffrée. | Réponse n° 8 : les champs portent le toit entier et la cote du pan sélectionné passe en ligne secondaire. Rien ne demande de retirer la modification. | En guidé, la ligne secondaire est un simple texte. Changer la cote d'un pan oblige à passer en Avancé. | Rendre la cote du pan modifiable dans la ligne secondaire (deux champs, ou un lien « Modifier les cotes du pan » qui ouvre le panneau du pan). |
| 3 | Refus serveur : le libellé de la phrase n'est PAS celui du `<label>` du champ (le commit l'affirme pourtant). | `services/groupe_appoint.py::LIBELLES` (« Seuil de démarrage du groupe », « Seuil d'arrêt du groupe ») et `services/hors_reseau.py::LIBELLES_SEUILS` (« Seuil de mise en veille », « Seuil de recharge d'entretien », « Seuil d'arrêt complet ») recopient `PanneauBatterie.helpers.js::LIBELLES_SIMPLES` l. 176-181. Or les `<label>` à l'écran sont `GroupeAppoint.jsx::CHAMPS_GROUPE` l. 19-20 (« Démarre à (% de charge) », « S'arrête à (% de charge) ») et `SeuilsHorsReseau.jsx::SEUILS` l. 11-13 (« Mise en veille (% de la capacité utile) », « Recharge d'entretien (…) », « Arrêt complet (…) »). | Règle n° 10 et brief : la phrase nomme le champ avec le mot de l'écran. | Sous le champ « Démarre à (% de charge) », l'écran affiche « Seuil de démarrage du groupe : à saisir… ». Le champ reste reconnaissable, mais les mots ne sont pas ceux de son libellé. Sont conformes : « Puissance du groupe », « Heures de marche maximum par jour », « Jours d'autonomie », « Plafond d'injection » (`PanneauBatterie.jsx` l. 75). | Aligner un seul jeu de mots (`<label>` ou `LIBELLES_SIMPLES` avec les deux dictionnaires serveur) et faire porter le test sur le `<label>`. |
| 4 | Lane « hérités » : des jumeaux AFFICHÉS du jargon « est omis » n'ont pas été mis à jour, et le même bloc « batterie » se dit de deux façons. | `services/etapes/batterie.py::MOTIF_SANS_DECLARATION`, `MOTIF_SANS_STRATEGIE`, `MOTIF_SANS_CAPACITE`, `MOTIF_SANS_PRODUCTION`, `MOTIF_DECALAGE_PAS_NON_HORAIRE`, `MOTIF_TARIF_PAS_NON_HORAIRE` (l. 110-149), plus l. 174 et 185 : « Le bloc « batterie » est omis ». Ces phrases sont servies dans `motif_absence` et affichées par `PanneauBatterie.jsx::BlocBatterie` l. 305-313, qui garde aussi en repli « le bloc « batterie » est omis ». Même cas dans `etapes/hors_reseau.py` l. 63-80 (« Le bloc « hors_reseau » est omis », avec en plus une clé en snake_case), dans `etapes/autoconsommation.py` l. 107-113 et dans `services/electrique.py::_motifs_de_la_norme` l. 2533 (« sont OMISES »). Le jumeau direct `courbe_charge.py::MOTIF_BATTERIE` a été réécrit (« Le calcul de la batterie n'est donc pas fait. »). | Le commit 1a892e5f5 annonce : « Jumeaux du jargon « OMIS » affichés ». | Selon la cause, l'onglet Batterie dit « est omis » ou « n'est donc pas fait ». Les gardes posées (`assertNotIn('OMIS', …)`) distinguent les majuscules et laissent passer « omis ». | Réécrire ces motifs comme `MOTIF_BATTERIE`, puis passer la garde en `assertNotRegex(motif, r'(?i)\bomis')`. |

## Points tranchés (B)

1. **ACAL1827.** Oui : avant le pli, on pouvait modifier la cote du pan sélectionné depuis ces champs, avec plusieurs pans (défaut 2).
   Un autre moyen existe, mais seulement en Avancé (`#rp9-pan-geometry`). En guidé, cette fonction est perdue.
   Toit tracé à la main, cotes absentes : les champs sont vides et désactivés, et la ligne dit « Les cotes du toit entier ne sont pas connues. ». Ce cas n'est pas trompeur.
   Ce qui est trompeur, ce sont les cotes PÉRIMÉES (défaut 1).
2. **Refus serveur.** Le libellé ne correspond pas mot pour mot au `<label>` pour les seuils du groupe et les trois seuils de protection (défaut 3).
   Les bornes sont gardées partout : « en kW, au-dessus de 0 », « de 0 à 100 % », « au-dessus de 0 et jusqu'à 24 », « strictement positif », « positif ou nul, en kWh ».
   Information perdue : la valeur reçue (101, 25, −1…) n'est plus recopiée. Elle reste visible dans le champ, donc la perte est faible.
   Le refus « plafond d'injection » ne nomme plus la stratégie choisie. C'était une clé technique : la perte est voulue.
   Les clés du corps de refus n'ont pas changé : tous les `champ=` / `'hors_reseau.groupe.%s'` du diff sont identiques, et le test vérifie `refus.exception.champ`.
   `RefusEnMotsHorsReseauTest` : j'ai compté 22 cas. Chacun vérifie trois choses : le chemin `champ`, un mot attendu, et l'absence de `[a-z]+_[a-z_]+|None|null`.
   Mais pour 6 cas sur 22, le « mot » est générique (« groupe », « seuils », « hors réseau », « mode hors réseau »), et les autres vérifient `LIBELLES_SIMPLES`, pas le `<label>`.
   La clause « pas de nom technique » est donc portée, la clause « le mot de l'écran » ne l'est pas.
   Test NON exécuté (Django absent sur l'hôte : `ModuleNotFoundError: No module named 'django'`). Je n'ai fait qu'une relecture statique de ces cas contre le code.
3. **Amorces du front.** Je n'ai trouvé aucune amorce cassée.
   `frontend/src/features/calepinage/production/LigneSurLaDuree.helpers.js::cibleDuMotifDuree` l. 27-31 (`/fiche du module ne porte pas sa dégradation/i`, `/« simulation\.(\w+) »/`) et `apps/web/src/scripts/roofPro11/affichageErp.ts` l. 66 trouvent encore leur amorce dans les nouveaux textes de `vieillissement.py` (l. 152 : « La fiche du module ne porte pas sa dégradation : … » ; l. 208 et 237-238 : « « simulation.{CLE} » »).
   `PanneauBatterie.helpers.js` l. 239 (`/groupe démarre sous le seuil de veille/`) lit `_avertir_demarrage`, qui n'a pas été touché.
   `refusEnMots` : `PREFIXE_TECHNIQUE` ne retire que « batterie… : » ou « hors_reseau… : ». Les nouvelles phrases sont donc servies telles quelles, sans libellé ajouté deux fois.
4. **Titre du rapport.** Côté français, c'est conforme. Pour l'anglais, voir « optionnel ».
   Aucun jumeau de l'ancien titre dans un gabarit : `git grep "Production simulée de la pose|Simulated yield"` sur `backend` ne trouve que les `assertNotIn` de `test_acal_ecart_devis.py` l. 194 et 198.
5. **Tests.** Aucune assertion du serveur ne porte encore un ancien littéral (grep des anciennes phrases sur `*/tests/*`, `*.test.*` et `*.spec.*`).
   Il reste seulement des données fictives (mocks) côté front avec l'ancien texte (voir « optionnel »).
   Aucun fichier de test nouveau : `check_test_placement` indique « 0 fichier(s) de test neuf(s) ».

## Gardes (C)

- `check_tests_source_regex.py` : ÉCHEC sur `frontend/src/features/calepinage/themeAtelier.test.mjs`. C'est **antérieur** : ce fichier n'est dans aucun des trois diffs, et son dernier commit, 3510682f4, est un ancêtre de 58231c09b^1.
- `check_test_placement.py --base origin/main` : OK (« 0 fichier(s) de test neuf(s) »).
- `check_forme_code.py --base origin/main` : ÉCHEC, deux constats C20, tous deux **antérieurs**. FICHIER_MUR porte sur `services/electrique.py` (absent des diffs, dernier commit 7a4f07c4d, ancêtre). FACADE porte sur `services/plan_par_defaut.py::SimulationRefusee` (commit 0428fed2c, ancêtre de 58231c09b^1). Le pli « refus » touche `views/electrique.py`, pas `services/electrique.py`.
- `check_api_shapes.py` : OK (« 361 endpoint(s) … 0 dette(s) historique(s) »).

## Optionnel (style, cohérence, durcissement)

- Libellé anglais : « First-year production (kWh/year) » se trouve dans la même table que « Yield — quote %s… » et « Yield used by quote %s… » (`libelles_document.py` l. 264 et 268). Le vocabulaire anglais est donc mélangé dans un même tableau.
- La ligne à chiffre unique `prod_devis_et_simulation` dit toujours « devis %s et simulation de la pose » (`rapport/production.py::_bloc_ecart_devis` l. 344-346). C'est un nom voisin de l'ancien titre, hors du texte strict de la réponse n° 1.
- ACAL1648 : quand `valeur` est servie (longueur lue sur la conception, `suppositions.py::reference_de_longueur`), le libellé serveur dit encore « (N modules par défaut, à confirmer) » (`_libelle_longueur` l. 78) et le titre n'a pas « à confirmer ». Pour une valeur saisie dans la conception, « par défaut » est inexact. Je n'ai pas vérifié si un lead sans onduleur peut porter `chaines.longueur`.
- « Énergie de départ de la banque », les modes de recharge du véhicule et « COP par température » n'ont aucun champ à l'écran (grep : 0 occurrence dans `frontend/src`). Ce sont des mots choisis par la lane, sans `<label>` auquel les comparer.
- Les mocks front gardent l'ancien texte « tableau pluriannuel est OMIS » (`PanneauProduction.test.jsx` l. 1398, 1420-1421 et 1452 ; `zones.test.ts` l. 1406). Ils testent toujours l'amorce, mais ne reflètent plus le serveur.
- `groupe_appoint.py` : `%g` affiche un point décimal (« 20.5 % »), et non une virgule.
- `contract_samples/calepinage_simulation.json` l. 1482 : « le bloc « batterie » est OMIS. » alors que le code dit « omis. ». Écart antérieur.

## Non vérifié

- Aucun test Django exécuté (Django absent de l'hôte) et aucun vitest lancé : les verdicts sur les tests viennent de la lecture des assertions.
- Rien n'a été vu à l'écran. Je n'ai pas vérifié que les motifs « hors_reseau » et « autoconsommation » du défaut 4 sont rendus tels quels (pour « batterie », c'est prouvé par `BlocBatterie`).
- Je n'ai pas vérifié que le panneau `#rp9-areas-window` est bien visible en Avancé : seuls le commentaire d'`EtapeToit.jsx` et la règle CSS « Panneau Expert (ACAL1442) » l'indiquent.
- Je n'ai pas vérifié le cas ACAL1648 où la longueur est servie et l'onduleur absent.
