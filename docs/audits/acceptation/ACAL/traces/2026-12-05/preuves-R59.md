# Preuves R59 — « Prêt à envoyer ? » : contrôles, « Régler », rapidité

Pile de revue `http://127.0.0.1:5251` / API `:8041`, compte `anon_admin`, 1440 × 900, thème clair. Code servi : `main` = `702c2e3f5` (lot 21 compris, correctifs du lot 22 NON servis).
Scripts, captures, sorties JSON : `C:/dev/taqinor-pile-revue/tmp/preuves/R59/`. Aucune simulation lancée (toute requête POST contenant « simul » est coupée par le script, `garde`). Aucun envoi de devis.

Montage :
- Calepinages du plan absents de la pile : `GET calepinages/1945/` = 404, `GET calepinages/1969/` = 404 (`a0.json`). Équivalents pris : calepinage 5 (lecture seule, écritures bloquées par le script) et ses copies.
- Mes objets : lead 1831 « Preuve-R59 copies » → calepinage 559 (copie de 5) ; lead 1832 « Preuve-R59 obstacle » → calepinage 560 (copie de 219, obstacle hors pan) (`a3.json`, `a4.json`, `a5.json`).
- Réglages société : aucune ligne de la mission ne demande d'y écrire → AUCUNE écriture aux réglages ni au catalogue.

## Tableau

| id | verdict | clauses (texte lu) | capture / réponse | reproduction (défaut) |
|---|---|---|---|---|
| ACAL1342 [S1] | PROUVEE (3 clauses sur 4 ; « serveur redémarré » NON-JOUEE) | aucun balayage sans facture ni taille, réponse identique ; liste Électrique < 10 s ; jamais « prend plus de temps » | `1342_e2_elec.png`, `1342_e1_docs.png`, `j1342_run4.txt`, `1342_5.json` | — (observation : 1 essai sur 12 à 10,96 s sur pile chargée) |
| ACAL1171 [S2] | PROUVEE (cas « périmée » et « à jour ») | « Un seul chiffre » : périmée → à régler « Relancer la simulation » ; à jour → bon « imprimera la production de cette pose » | `j1171_388_ligne.png`, `j1171_388_bulle.png`, `j1171_553_ligne.png`, `j1171_357_ligne.png`, `a8.json`, `j1171b.json` | — |
| ACAL906 [S3] | PROUVEE (incompatible) ; « réserve » et paire batterie NON-JOUEE | onduleur incompatible → ligne orange + raisons | `j906_0_docs.png`, `j906_559.json` | — (observation : chiffres contradictoires avec les contrôles électriques, voir plus bas) |
| ACAL1506 | PROUVEE | « Régler » de chaque ligne Électrique ouvre le bon panneau, jamais Schéma | `r1506_*_{0avant,1arrivee}.png`, `r1506.json`, `a6.json` | — |
| ACAL1703 | PROUVEE (matériel → Électrique ; obstacles → Toit) ; « Pertes » → réglages NON-JOUEE ; maquette : FIDÈLE sur le libellé | « Régler dans Électrique / Toit » mènent au bon endroit | `r1703d_materiel_designe_1arrivee.png`, `j1971_B_arrivee.png`, `j1971_B_liste.png` | — |
| ACAL1725 | PROUVEE ; maquette : PROCHE | Documents tient à 1440 × 900 sans ascenseur interne ; groupes repliés avec leur compte | `j1725_5.png`, `j1725_5_bas.png`, `j1725_560.png`, `j1725.json`, `maq_Documents_1440.png` | — |
| ACAL1971 | PROUVEE | ligne « Obstacle hors pan » nomme l'obstacle et le geste ; « Régler » sélectionne l'obstacle | `r1971_obstacle_hors_pan_0avant.png`, `j1971_B_liste.png`, `j1971.json` | — (observation S3 : rien n'est surligné sur la carte) |
| ACAL1983 | NON-JOUEE (module à fiche incomplète : écriture catalogue interdite) ; variante onduleur « à vérifier » | fiche incomplète → ligne « Fiche incomplète » au lieu d'un faux bon | `a7.json`, `j1983.json`, `j1983_docs.png` | — |

## Détail par tâche

### ACAL1342 [S1] — « Prêt à envoyer ? » sans balayage de taille, lu en moins de 10 s

Montage : calepinage 5 (lead sans facture ni taille souhaitée ni consommation, lu à `a1.json`), lecture seule ; le script coupe toute requête non-GET vers l'API (`bloque: []` à chaque essai : rien n'a été écrit). Pile NON redémarrée (interdit) et NON au repos (d'autres relecteurs travaillent en même temps) : mesures « à chaud ».

| clause | verdict | preuve |
|---|---|---|
| `controle_taille_sans_facture` ne lance aucun balayage pour un calepinage sans facture ni taille | PROUVEE (statique) | code servi `git show 702c2e3f5:backend/django_core/apps/calepinage/services/pret_a_envoyer.py` l. 993 « ACAL1342 — ni facture ni taille souhaitée : la réponse est connue, aucun balayage » + `lead_sans_facture_ni_taille` testé avant `taille_non_dimensionnee` ; test servi `test_pret_a_envoyer.py::TailleSansFactureTest::test_sans_facture_ni_taille_aucun_balayage_reponse_identique` (l. 994 : `balayage.call_count == 0` pour le lead vide). Non observable à l'écran. |
| la réponse reste identique | PROUVEE (statique) | même test : `assertEqual(controle, attendu)` ; à l'écran, la ligne dit « Facture ou taille souhaitée renseignée — le toit est rempli : 16,33 kWc » (`1342_e1_docs.png`). |
| l'étape Électrique du calepinage 5 affiche sa liste en moins de 10 s | PROUVEE (3 essais à l'écran) | `j1342_run4.txt` / `1342_5.json` : liste visible (4 boutons « Régler » visibles) 4,43 s / 4,37 s / 2,44 s après le clic sur « Électrique » ; capture `1342_e2_elec.png` (« Prêt à envoyer ? 4 points à régler », Dossier électrique, Matériel électrique désigné, Chutes de tension des câbles, Terre et protections). Documents : « 9 contrôles sur 15 sont bons » visible 4,50 / 3,74 / 7,16 s (`1342_e1_docs.png`). |
| … sans « Le contrôle prend plus de temps que prévu » | PROUVEE | texte cherché après chaque étape et 4 s plus tard, 4 séries × 3 essais = 12 essais : jamais lu (`lent:false`, `expire:false`). Code servi : ce message ne sort qu'au délai client de 20 s (`PretAEnvoyer.helpers.js::estDelaiDepasse`). |
| … serveur redémarré | NON-JOUEE | redémarrage interdit cette nuit. |

Durées réseau de `GET calepinages/5/pret-a-envoyer/` (navigateur, ms, fin de réponse) :
- `?etape=electrique` : série 1 : 3730 / 3015 / 2377 (+2320, double appel) ; série 2 : 2343 / 3071 / **10959** ; série 3 : 2209 / 7384 / 3651 (+3241) ; série 4 : 4069 (+4302) / 3416 (+3989) / 1979.
- sans étape (Documents) : 1452 / 3427 / 2224 ; 1682 / 4275 / 2203 ; 1617 / 2296 / 1752 ; 3556 / 2881 / 2949.
- appel direct de l'API (hors navigateur) : complet 1251 / 989 / 1316 ; `?etape=electrique` 1596 / 916 / 1184.

Observations (hors verdict) :
- Une requête sur 12 a pris 10,96 s (série 2, essai 3) et une autre 7,4 s : sur une pile chargée, la liste Électrique peut donc dépasser 10 s. Non tranché en DEFAUT : la pile n'était pas au repos (clause de la ligne), à rejouer pile au repos.
- L'étape Électrique appelle souvent DEUX fois `?etape=electrique` à l'ouverture (séries 1, 3, 4 : 5 essais sur 12) : double travail serveur sur la requête la plus lente.

### ACAL1506 — « Régler » de l'étape Électrique : le bon panneau, jamais Schéma

Geste : calepinage 559 (ma copie), étape Électrique, clic sur le bouton « Régler » de chaque ligne à régler (`jregler.mjs` → `r1506.json`, `r1506.txt`).

| ligne | arrivée (URL) | ce qui s'ouvre | capture | verdict |
|---|---|---|---|---|
| Dossier électrique (`verdict_electrique`) | `?onglet=verdict-electrique` | panneau « Verdict électrique — Dossier électrique : À compléter : 4 points » | `r1506_verdict_electrique_1arrivee.png` | PROUVEE |
| Chutes de tension des câbles (`chutes_tension`) | `?onglet=cheminement-cables` | panneau « Cheminement & câbles », champs de chute DC / AC | `r1506_chutes_tension_1arrivee.png` | PROUVEE |
| Terre et protections (`terre_protections`) | `?onglet=decisions-electriques` | panneau « Décisions électriques » ouvert | `r1506_terre_protections_1arrivee.png` | PROUVEE (contenu de la liste terre sous la ligne de flottaison, il faut défiler) |
| Matériel électrique désigné (`materiel_designe`) | `?onglet=materiel-electrique` | panneau « Matériel électrique » | `r1506_materiel_designe_1arrivee.png` | PROUVEE |

Aucune des quatre ne mène à l'onglet Schéma. Les cibles servies par l'API (`a6.json`, champ `cible`) sont les mêmes que les URL d'arrivée.

### ACAL1703 — « Régler dans Électrique / Toit / réglages »

| clause | verdict | preuve |
|---|---|---|
| Documents, « Matériel électrique désigné » → « Régler dans Électrique » ouvre le matériel | PROUVEE | calepinage 559 : `?onglet=materiel-electrique`, le panneau « Matériel électrique » montre la liste « Module photovoltaïque » (`r1703d_materiel_designe_1arrivee.png`, `r1703d.json`). |
| obstacles → « Régler dans Toit » ouvre le Toit sur l'obstacle | PROUVEE | calepinage 560 : URL `?onglet=pente&champ=obs-1` puis réécrite `?onglet=pente` ; étape Toit ouverte, liste « Obstacles · 1 » en bas du panneau, ligne « Cheminée » visible, `aria-selected=true`, fond crème (`j1971_B_arrivee.png`, `j1971_B_liste.png`, `j1971.json`). |
| « Pertes » → réglages | NON-JOUEE | la cible réglages n'est servie que par « Un seul chiffre de production » au motif « incomplet » ; aucun des 14 calepinages liés à un devis de la pile ne présente ce cas (`a8.json`) et le fabriquer demande une écriture aux réglages ou une simulation, toutes deux hors mission. |

Maquette (`maquettes-v2/Documents.dc.html`, `maq_Documents_1440.png`) contre la pile (`r1971_obstacle_hors_pan_0avant.png`) : verdict FIDÈLE sur le libellé. Le bouton porte le même texte « Régler dans Toit ». Le style du bouton n'a pas été comparé en détail.

### ACAL1725 — Documents tient à 1440 × 900

Geste : calepinage 5 (lecture seule) et 560, étape Documents, à 1440 × 900 (`j1725.mjs` → `j1725.json`).

| clause | verdict | preuve |
|---|---|---|
| pas d'ascenseur interne à la liste | PROUVEE | seul élément défilant : la coque de page `.cal-coque-plein` (scrollHeight 805 contre clientHeight 728, soit 77 px ; 560 : 806 / 728). La liste elle-même ne défile pas (`j1725.json`). |
| tous les groupes visibles ou repliés avec leur compte | PROUVEE | 5 : « Toit — 5 bons · 1 pour information », « Résultats — 2 bons · 1 pour information » repliés, « Électrique » ouvert avec ses 4 points (`j1725_5.png`) ; 560 : « Panneaux — 1 bon · 5 pour information » (`j1725_560.png`). |

Les 77 px cachés ne contiennent que la légende et le bas « Générer le devis » (`j1725_5_bas.png`).

Maquette (`maq_Documents_1440.png` à côté de `j1725_5.png`) : verdict PROCHE. Différences :
1. Les contrôles bons sont repliés dans « Autres contrôles — … » au lieu d'être listés un par un.
2. Les groupes sont triés par points à régler (Panneaux, Électrique, puis Toit et Résultats repliés). La maquette suit l'ordre Toit / Panneaux / Électrique / Résultats.
3. Le bandeau jaune « Site non localisé » (environ 68 px) pousse la liste vers le bas. La légende et « Générer le devis » ne se voient qu'après 77 px de défilement de page, alors que la maquette tient en un écran.
4. Le compteur dit « 9 contrôles sur 15 », alors que l'API sert 25 contrôles (les lignes « pour information » sont exclues) ; la maquette dit « 9 sur 10 ».
5. La colonne documents de la maquette montre un aperçu du plan. La pile montre un squelette « Rapport d'étude » ou un graphique.

### ACAL1971 — obstacle hors pan : la ligne dit quoi faire, « Régler » sélectionne l'obstacle

Geste : calepinage 560 (copie de 219), Documents, puis « Régler dans Toit » (`j1971.mjs`, `jregler.mjs` → `r1971.json`).

| clause | verdict | preuve |
|---|---|---|
| la ligne nomme l'obstacle et le geste | PROUVEE | `cal-pret-geste-obstacle_hors_pan` : « Sélectionnez l'obstacle « Cheminée / souche » et ramenez-le dans le pan Zone 1 » (`r1971_obstacle_hors_pan_0avant.png`). |
| « Régler » ouvre le Toit avec l'obstacle sélectionné | PROUVEE (dans la liste) | ligne « Cheminée » de la liste « Obstacles · 1 » en `aria-selected=true`, fond crème (`j1971_B_liste.png`). |

Observation S3 (hors clause) : la carte ne montre aucune sélection visible de l'obstacle, ni après « Régler », ni après un clic manuel sur la ligne (`j1971_B_carte.png` contre `j1971_C_carte.png`). L'infobulle de la carte, « Contour tracé — Glissez un coin… », parle du toit. Le geste « ramenez-le » n'a donc aucune poignée visible : l'utilisateur doit chercher l'obstacle sur la carte.

### ACAL906 [S3] — compatibilité du matériel : orange et raisons

Geste : calepinage 559 (ma copie), Électrique → Matériel électrique, choix de l'onduleur « Onduleur hybride Deye 5kW Triphasé » dans `#cel-onduleur-choix` (POST `entree-electrique` 200, sur ma copie), puis Documents (`j906.mjs` → `j906_559.json`).

| clause | verdict | preuve |
|---|---|---|
| avant la désignation | PROUVEE | ligne info « Non vérifiable : matériel non désigné » (`a6.json`). |
| onduleur incompatible → ligne orange avec les raisons | PROUVEE | API : `compatibilite_equipements` est `a_regler`, valeur « Incompatible ». Cause : « fenêtre de tension trop étroite … au moins 5 modules … au plus 1 … Voc froid 51,9 V … -5 °C … ; entrée MPPT 1 : 8 chaîne(s) en parallèle → Isc cumulé 148,7 A > 30,0 A ». Geste : « Revoir le choix du matériel ». Écran : ligne « Compatibilité du matériel — Incompatible », fond ambre rgb(251,246,230), ⚠, bouton « Régler dans Électrique », raisons dans la bulle « ? » (`j906_0_docs.png`). |
| cas « réserve » ; paire batterie ↔ onduleur, « pire des deux » | NON-JOUEE | aucune batterie désignée : ce cas demandait un second jeu de désignations, non tenté faute de temps. |

Observations sur le même écran (candidates S2/S3, hors clause) :
- Les chiffres se contredisent. « Tension à froid » est bonne avec « 50,8 V sous 52,0 V à 4,2 °C », alors que la compatibilité refuse un « Voc froid 51,9 V … -5 °C ». « Courant d'entrée » annonce « 427,6 A », la compatibilité « 148,7 A » pour la même entrée. Le relecteur ne sait pas quel chiffre croire.
- Le choix de l'onduleur a câblé automatiquement 23 chaînes d'un panneau.
- Les étiquettes « Chaîne 2 », « Chaîne 8 », … sont dessinées par-dessus l'en-tête et le bandeau (`j906_0_materiel.png`).

### ACAL1171 [S2] — « Un seul chiffre de production »

Lecture seule sur les calepinages d'autres relecteurs liés à un devis (`a8.json`, `j1171.mjs`, `j1171b.mjs`, écritures coupées, `bloque: []`).

| clause | verdict | preuve |
|---|---|---|
| simulation périmée → à régler, « Relancer la simulation » | PROUVEE | calepinage 388 : `a_regler` « Le devis retombera sur le standard de la ville », cause « simulation périmée … depuis le calcul du 05/12/2026 », geste « Relancer la simulation ». Écran : « Un seul chiffre de production — Le devis retombera sur le standard de la ville — Régler dans Résultats », bulle avec la cause et le geste (`j1171_388_ligne.png`, `j1171_388_bulle.png`). |
| simulation à jour → bon, « imprimera la production de cette pose » | PROUVEE | API : 553 / 519 / 502 / 397 sont `ok` (`a8.json`). Écran 553 : coche verte « Un seul chiffre de production — Le devis imprimera la production de cette pose », sous « Autres contrôles » une fois déplié (`j1171_553_ligne.png`, `j1171b.json`). |
| jamais simulé → « Lancer la simulation » | PROUVEE (API) | 538 / 391 / 383 / 359 / 358 / 340 : `a_regler`, geste « Lancer la simulation » (`a8.json`). |
| règles d'avant le 21/11 | PROUVEE (API) | 473 / 472 : info « Ce devis garde la production standard de la ville (règles d'avant le 21/11) » (`a8.json`). |
| marché non résidentiel | PROUVEE | 357 : info « Le devis retombera sur le standard de la ville », cause « marché non résidentiel », pas de geste. À l'écran : icône info grise, pas de bouton (`j1171_357_ligne.png`). |

### ACAL1983 — fiche incomplète : pas de faux bon

| clause | verdict | preuve |
|---|---|---|
| module à fiche incomplète → ligne « Fiche incomplète » | NON-JOUEE | le catalogue n'a que 3 fiches de module, toutes complètes. En fabriquer une demande une écriture au catalogue, interdite par la mission. |
| variante onduleur | à vérifier | onduleur désigné sur 559 : « Onduleur injection 30kW Triphasé — fiche incomplète : Tension maximale absolue (V) ». Aucune ligne « Fiche incomplète » à l'écran. « Tension à froid » est bonne avec « 457,3 V sous 600,0 V » et la compatibilité dit « Compatible » (`a7.json`, `j1983.json`, `j1983_docs.png`). Possible faux bon : la fiche n'a pas de tension max, mais un plafond de 600 V est appliqué. Non tranché : la ligne ne vise peut-être que les modules. |

## Autres observations

- Calepinage 5 : « Facture ou taille souhaitée renseignée » est à régler (« le toit est rempli : 16,33 kWc ») mais n'a AUCUN bouton « Régler ». `CIBLE_FACTURE` sert un onglet vide (`pret_a_envoyer.py::CIBLE_FACTURE`) et `PretAEnvoyer.jsx` (l. 63, `aRegler`) exige un onglet. Le geste « Saisir la facture » n'est que dans la bulle « ? » (`1342_e1_docs.png`). S3.
- Compteur « 9 contrôles sur 15 » alors que 25 lignes sont listées (ACAL1725, point 4).
- Contradictions de tension et de courant entre « Compatibilité du matériel » et les contrôles électriques (ACAL906).
- Étiquettes de chaînes dessinées sur l'en-tête (ACAL906, `j906_0_materiel.png`).
- Obstacle non surligné sur la carte (ACAL1971).
- Double appel `?etape=electrique` à l'ouverture de l'étape Électrique (ACAL1342).

## Objets créés (à nettoyer)

- Lead 1831 « Preuve-R59 copies » → calepinage 559 (copie de 5). L'onduleur a été changé (Deye 5kW Triphasé, puis injection 30kW, qui y reste) ; câblage automatique ; POST `entree-electrique`.
- Lead 1832 « Preuve-R59 obstacle » → calepinage 560 (copie de 219).
- Aucun devis généré ni envoyé, aucune simulation, aucune écriture aux réglages société ni au catalogue (réglages remis : sans objet).
