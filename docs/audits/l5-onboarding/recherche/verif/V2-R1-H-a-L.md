# V2 — Contre-vérification des registres R1 H, I, J, K, L et F (2026-12-26)

Vérificateur neuf. Aucun registre modifié. WebSearch : 0. Python `random.Random(2612).sample(ids, 20)` par fichier.

## Bilan
| fichier | contrôlées | EXACT | PROCHE | INTROUVABLE | FAUX | PAGE ILLISIBLE |
|---|---|---|---|---|---|---|
| F | 21 | 21 | 0 | 0 | 0 | 0 |
| H (les 100 lignes) | 100 | 98 | 2 | 0 | 0 | 0 |
| I (tirage + chiffres + 40 Trustpilot) | 69 | 51 | 0 | 0 | 0 | 18 |
| J | 22 | 22 | 0 | 0 | 0 | 0 |
| K | 24 | 24 | 0 | 0 | 0 | 0 |
| L (+ C1-C8 recalculés) | 20 | 20 | 0 | 0 | 0 | 0 |
| Total | 256 | 236 | 2 | 0 | 0 | 18 |

**Taux d'erreur de texte** : 0 introuvable / 0 faux sur 238 citations vérifiables ; 2 PROCHE (0,8 %). Les 18 illisibles ne sont pas comptées, ni pour ni contre.
**Taux d'erreur d'usage** (texte exact mais attribution, omission ou implication fautive) : au moins 13 lignes sur 238 (5,5 %) : H22, H23, H40, H80, I153, K089, L036, L112, L113, L150, L202, L203, B054. C'est un plancher : les implications n'ont pas été relues sur toutes les lignes.

## Limites de ce contrôle
- **Non vérifié : 18 lignes de I sur www.microsoft.com** (I082, I083, I087, I088, I089, I090, I092-I096, I098, I101, I102, I107, I108, I110, I112), dont les 12 chiffres que les motifs de I utilisent. Le site a répondu 403 à curl ; mon nouvel essai avec d'autres en-têtes a été refusé par le mode auto ; je n'ai tenté aucune autre route. Les motifs 2, 5, 7, 8, 9, 10, 11, 12 et 21 de I reposent en partie ou surtout sur ces lignes. Si l'utilisateur l'autorise, une lane peut les relire.
- **116 citations (76 de H sur github.com, 40 Trustpilot de I) n'ont été relues que par WebFetch**, qui passe par un petit modèle et à qui j'ai nommé les fragments cherchés : « EXACT » y est plus faible que sur texte brut. Les 122 autres ont été comparées par script au texte téléchargé (espaces et apostrophes normalisés).
- L : C1-C8 recalculés sur le fichier de corpus de l'auteur, sans nouvelle collecte des 1 360 pages.
- Les rangs `*` dans les tableaux = tirage, chiffres porteurs ou chiffres contrôlés ; les autres = contrôle élargi (H entier, Trustpilot).

## H : licences, versions, React (relu aujourd'hui sur raw.githubusercontent.com et registry.npmjs.org)
| lib | LICENSE du dépôt | dernière version npm | React (peer) | verdict |
|---|---|---|---|---|
| shepherd.js / react-shepherd | LICENSE.md : double AGPL-3.0 + commerciale ; package.json AGPL-3.0 | 16.0.0 et 8.0.0, 2026-11-11 | react-shepherd ^18 \|\| ^19 | exact |
| intro.js | license.md : AGPL-3.0 + licence commerciale ; package.json AGPL-3.0 | 8.8.0, 2026-12-22 | pas de peer React | exact |
| driver.js (dépôt renommé nilbuild/driver.js) | `license` : MIT | 1.14.0, 2026-11-13 | aucun peer, 0 dépendance | exact |
| react-joyride | LICENSE : MIT | 3.2.0, 2026-07-09 | 16.8 - 19 | exact |
| @reactour/tour | LICENSE : MIT | 3.8.0, 2025-05-07 | 16.x à 19.x | exact |

## Phrases de « Résumé » / « Motifs » qui disent plus que leurs preuves

### H
- Résumé F et motif 1 (« LA panne type », « toutes les librairies lues ») : aucune mesure de fréquence (le fichier l'avoue) et intro.js n'est pas citée. Dire : « Une cible absente ou masquée est une panne signalée plusieurs fois (react-joyride, Shepherd, driver.js) ; fréquence non mesurée. »
- Résumé S et motif 9 (« les tours à bulles cassent au téléphone ») : « peuvent casser au téléphone (quelques cas rapportés, surtout de petits projets) ».
- Motif 12 : reactour MIT est vrai mais la preuve citée manque : ajouter H98.
- Motif 13 (React 19) : les issues citées sont fermées et react-joyride 3.2.0 déclare React 19 (H95). Dire : « ont bougé (2024-2026) ; React 19 est géré aujourd'hui par joyride et reactour ».
- H40 : « 2 589 échecs d'ancre, tous d'un seul identifiant (boucle) » ; l'enseignement est aussi d'arrêter après le premier échec.

### I
- Motif 21 (« WhatsApp est l'étalon de simplicité ») : I072 est un seul employé, I107/I113/I115 parlent d'usage ou d'entraide, pas de simplicité comparée (et ne sont pas vérifiés ici). Dire : « WhatsApp est un canal déjà familier ; un avis le trouve plus commode ».
- Motif 1 (« fait fuir ») : ce sont des plaintes, pas des départs mesurés. Dire « rebute ».
- Motif 5 (« effet mesuré 6 % vers 100 % ») : NON VÉRIFIÉ ici ; porte sur des sujets non lecteurs et une tâche précise. Ne pas le citer avant relecture.
- Résumé F / motif 20 (« le Directeur voit l'avancement ») : un seul avis Capterra (I065) parle de suivi d'achèvement.
- Résumé « Fiabilité » : les extraits Trustpilot ont été retrouvés (40/40) ; corriger l'auteur de I153.

### J
- Motif 14 : J199 (prospect jamais rappelé par un commercial de Housecall Pro) et J200 (mise en service d'un client Pipedrive par un sous-traitant) ne parlent pas de l'accueil d'un employé. Les retirer ; le motif tient sur J128-J138 et J150.
- Compteurs : « chiffre : 1 ; citations : 201 » est faux : 2 chiffres (J111, J112) et 200 citations.

### K
- Résumé « Délai d'autonomie : des mois pour un technicien (K081, K039) » : K039 est un patron qui parle d'apprendre le logiciel Jobber. Dire : « (K081, un seul patron de plomberie-chauffage) ».
- Motif 1 : K036 (contournement pour recopier un titre) ne montre ni mini-guide ni fonction changée.
- Motif 19 (« le Directeur veut voir qui a lu et où chacun en est ») : K056 et K072 parlent de traçabilité et de suivi d'activité, pas de l'accueil.
- Motif 14 (« moins d'étapes sautées, utiles à l'accueil ») : porté par K109 (support informatique, pas le chantier) ; K060 parle d'inspections rapides. Le dire.
- K089 « accueil court et motivant » : non tiré de la source.

### L
- Motif 9 et C1 (« le premier accès casse plus souvent que le contenu », « risque n° 1 ») : C1 compte toutes les connexions, à tout moment. Dire : « la connexion est, parmi les mots comptés, le sujet le plus mal noté (71 % de 1-2★) ; le premier accès pose des problèmes (L033, L034, L040, L044) ». Retirer L036.
- Motif 5 (« devoir montrer un tutoriel trahit une interface mal faite ») : seul L057 le dit ; L153-L155 disent « pas intuitif » et L310 « lent, rien ne marche », sans parler de tutoriel.
- Motif 23 (« célébrations discrètes appréciées ») : L230 et L231 sont des félicitations entre collègues et des anniversaires, pas des fins d'étape.
- C3 : libellé « confus/compliqué » : « complicated » anglais non compté. « La confusion fait fuir » → « va avec des notes basses ».
- C5 « Expliquer avant de demander » et C7 « forte chez les gens de terrain » : le comptage par mot ne le mesure pas.
- Colonne « implication » recopiée par motif et parfois sans rapport avec la citation : L112 (inversée), L248 (plainte d'argent → « beauté louée »), L249/L250 (→ « célébration »), L036.

### F
- Motif 9 : B054 vise les demandes de note insistantes, pas mascottes ni ton enfantin d'accueil. Le retirer.
- Motif 6 : « fin d'accueil, premier chantier clos » ne sont pas dans les preuves citées : c'est une proposition.
- Motif 21 / hors réseau : B088 parle des niveaux d'un tutoriel de jeu ; rien sur un technicien.
- Résumé « thème sombre réclamé par le terrain (B115-B120) » : B120 (avis Salesforce FR) n'est pas du terrain.

## Doublons entre registres (gonflent le volume)
Même commentaire compté deux fois : B062 = J111, B063 = J112, B088 = J126, B026 = J166, H85 = J057 ; H89 et J062 viennent du même commentaire (c36849628). Liste non exhaustive (relevée en passant).

## F-beaute (21 citations contrôlées sur 148 lignes)

Graine 2612, tirage de 20 : B045, B110, B002, B057, B033, B032, B126, B102, B087, B062, B090, B075, B096, B132, B018, B056, B054, B148, B034, B101

Verdicts : EXACT 21, PROCHE 0, INTROUVABLE 0, PAGE ILLISIBLE 0, FAUX 0

| id | verdict | note |
|---|---|---|
| B002 * | EXACT |  |
| B018 * | EXACT |  |
| B032 * | EXACT |  |
| B033 * | EXACT |  |
| B034 * | EXACT |  |
| B045 * | EXACT |  |
| B054 * | EXACT | Texte exact, mais l'avis vise les demandes de note dans l'app, pas un ton enfantin d'accueil (motif 9 : hors sujet). |
| B056 * | EXACT |  |
| B057 * | EXACT |  |
| B062 * | EXACT | 2 % → 10 %, 2019 : auto-déclaré (fondateur de Polar), effectif non donné ; le texte le dit bien. |
| B063 * | EXACT | ~50 % : même auteur, même réserve. |
| B075 * | EXACT |  |
| B087 * | EXACT |  |
| B090 * | EXACT |  |
| B096 * | EXACT |  |
| B101 * | EXACT |  |
| B102 * | EXACT | Vu au 2e passage (1er : 403 Apple). |
| B110 * | EXACT |  |
| B126 * | EXACT |  |
| B132 * | EXACT |  |
| B148 * | EXACT | 156 + 96 étudiants : chiffre rapporté par un commentateur, étude primaire non ouverte. |

## H-architecture-dynamique (100 citations contrôlées sur 100 lignes)

Graine 2612, tirage de 20 : H23, H88, H55, H01, H29, H17, H16, H63, H51, H44, H31, H80, H45, H38, H48, H92, H66, H09, H96, H28

Verdicts : EXACT 98, PROCHE 2, INTROUVABLE 0, PAGE ILLISIBLE 0, FAUX 0

| id | verdict | note |
|---|---|---|
| H01 * | EXACT | [WebFetch] |
| H02 | EXACT | [WebFetch] |
| H03 | PROCHE | [WebFetch] PROCHE : 2e moitié exacte ; la 1re « some targets only based on backend configuration » est un résumé d'outil présenté entre guillemets. Texte vu : « Let's say some options will be available based on the configurations sent from the backend ». |
| H04 | EXACT | [WebFetch] |
| H05 | EXACT | [WebFetch] |
| H06 | EXACT | [WebFetch] |
| H07 | EXACT | [WebFetch] |
| H08 | EXACT | [WebFetch] |
| H09 * | EXACT | [WebFetch] |
| H10 | EXACT | [WebFetch] |
| H11 | EXACT | [WebFetch] |
| H12 | EXACT | [WebFetch] |
| H13 | EXACT | [WebFetch] |
| H14 | EXACT | [WebFetch] |
| H15 | EXACT | [WebFetch] |
| H16 * | EXACT | [WebFetch] |
| H17 * | EXACT | [WebFetch] |
| H18 | EXACT | [WebFetch] |
| H19 | EXACT | [WebFetch] |
| H20 | EXACT | [WebFetch] |
| H21 | EXACT | [WebFetch] |
| H22 | EXACT | [WebFetch] Titres exacts. « Depuis des années » : #580 ouvert depuis 08/2023, #664 depuis 03/2025 seulement. |
| H23 * | EXACT | [WebFetch] Titres exacts. #1854 wontfix ; #1387 fermé le 09/09/2026 : « non géré » dit trop. |
| H24 | EXACT | [WebFetch] Phrase dans un commit signé Copilot (co-auteur humain) ; la description dit « The "Take a tour" flow had drifted from the app. » |
| H25 | EXACT | [WebFetch] |
| H26 | EXACT | [WebFetch] |
| H27 | EXACT | [WebFetch] |
| H28 * | EXACT | [WebFetch] |
| H29 * | EXACT | [WebFetch] |
| H30 | EXACT | [WebFetch] |
| H31 * | EXACT | [WebFetch] |
| H32 | EXACT | [WebFetch] |
| H33 | EXACT | [WebFetch] |
| H34 | EXACT | [WebFetch] |
| H35 | EXACT | [WebFetch] |
| H36 | EXACT | [WebFetch] |
| H37 | EXACT | [WebFetch] |
| H38 * | EXACT | [WebFetch] |
| H39 * | EXACT | [WebFetch] 2 h 43 (14/10/2026), second cas le 20/10 : confirmés. |
| H40 * | EXACT | [WebFetch] Chiffres exacts (68 + 2 521 = 2 589 ; 13 jours) mais la ligne omet que les 2 589 viennent d'UN SEUL identifiant, 2 sessions. |
| H41 | EXACT | [WebFetch] Exact ; GitHub indique que la description a été modifiée après publication. |
| H42 | EXACT | [WebFetch] |
| H43 | EXACT | [WebFetch] |
| H44 * | EXACT | [WebFetch] |
| H45 * | EXACT | [WebFetch] |
| H46 | EXACT | [WebFetch] |
| H47 | EXACT | [WebFetch] |
| H48 * | EXACT |  |
| H49 | EXACT |  |
| H50 | EXACT |  |
| H51 * | EXACT | [WebFetch] |
| H52 | EXACT | [WebFetch] |
| H53 | EXACT | [WebFetch] |
| H54 | EXACT | [WebFetch] |
| H55 * | EXACT | [WebFetch] |
| H56 | EXACT | [WebFetch] |
| H57 | EXACT | [WebFetch] |
| H58 | EXACT | [WebFetch] |
| H59 | EXACT | [WebFetch] |
| H60 | EXACT | [WebFetch] |
| H61 | EXACT | [WebFetch] |
| H62 | EXACT | [WebFetch] |
| H63 * | EXACT | [WebFetch] |
| H64 | EXACT | [WebFetch] |
| H65 | EXACT | [WebFetch] |
| H66 * | EXACT | [WebFetch] |
| H67 | EXACT | [WebFetch] |
| H68 | EXACT | [WebFetch] |
| H69 | EXACT | [WebFetch] |
| H70 | EXACT | [WebFetch] |
| H71 | EXACT |  |
| H72 | EXACT | [WebFetch] |
| H73 | EXACT | [WebFetch] |
| H74 | EXACT |  |
| H75 | EXACT | [WebFetch] |
| H76 | EXACT | [WebFetch] |
| H77 | EXACT | [WebFetch] |
| H78 | EXACT | [WebFetch] |
| H79 | EXACT | [WebFetch] |
| H80 * | EXACT | Texte exact, attribution FAUSSE : c'est le texte de lancement de Frigade lui-même (post Launch HN, brownrout), pas une citation par un commentateur. |
| H81 | EXACT |  |
| H82 | EXACT |  |
| H83 | EXACT |  |
| H84 | EXACT |  |
| H85 | EXACT |  |
| H86 | EXACT |  |
| H87 | EXACT |  |
| H88 * | EXACT |  |
| H89 | EXACT |  |
| H90 * | EXACT | 16.0.0, 2026-11-11, AGPL-3.0, 367 933 : relu au registre. |
| H91 | EXACT | [WebFetch] |
| H92 * | EXACT | 8.8.0, 2026-12-22, AGPL-3.0, 1 381 827 : relu. |
| H93 | EXACT | [WebFetch] |
| H94 * | EXACT | 1.14.0, 2026-11-13, MIT, 0 dépendance, 355 805 : relu. |
| H95 * | EXACT | 3.2.0, 2026-07-09, MIT, pairs 16.8 - 19, 10 dépendances, 720 031 : relu. |
| H96 * | PROCHE | [WebFetch] PROCHE (déclaré non mot à mot). v3.0.0 : réécriture, callback→onEvent, getHelpers→useJoyride() confirmés. |
| H97 | EXACT | [WebFetch] Titres exacts ; ces issues sont toutes fermées (2025-2026). |
| H98 * | EXACT | 3.8.0, 2025-05-07, MIT, React 16.x-19.x (registre) ; 73 issues ouvertes (page GitHub). |
| H99 * | EXACT | 8.0.0, 2026-11-11, AGPL-3.0, ^18 \|\| ^19 : relu. |
| H100 | EXACT | Exact (texte brut GitLab, 2022) ; effectif absent. |

## I-francophone-aisance (69 citations contrôlées sur 158 lignes)

Graine 2612, tirage de 20 : I045, I110, I002, I057, I033, I032, I126, I102, I087, I062, I090, I075, I096, I132, I018, I056, I054, I148, I034, I101

Verdicts : EXACT 51, PROCHE 0, INTROUVABLE 0, PAGE ILLISIBLE 18, FAUX 0

| id | verdict | note |
|---|---|---|
| I002 * | EXACT |  |
| I018 * | EXACT |  |
| I032 * | EXACT |  |
| I033 * | EXACT |  |
| I034 * | EXACT |  |
| I045 * | EXACT |  |
| I054 * | EXACT |  |
| I056 * | EXACT |  |
| I057 * | EXACT |  |
| I062 * | EXACT |  |
| I075 * | EXACT |  |
| I082 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I083 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I087 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I088 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I089 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I090 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I092 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I093 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I094 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I095 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I096 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I098 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I101 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I102 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I107 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I108 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I110 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I112 * | PAGE ILLISIBLE | microsoft.com : 403 à curl ; nouvel essai refusé par le mode auto ; pas contourné. NON VÉRIFIÉ. |
| I119 | EXACT | [WebFetch] |
| I120 | EXACT | [WebFetch] |
| I121 | EXACT | [WebFetch] |
| I122 | EXACT | [WebFetch] |
| I123 | EXACT | [WebFetch] |
| I124 | EXACT | [WebFetch] |
| I125 | EXACT | [WebFetch] |
| I126 * | EXACT | [WebFetch] Sophie, 5★, 29/09/2026 (page 2). |
| I127 | EXACT | [WebFetch] |
| I128 | EXACT | [WebFetch] |
| I129 | EXACT | [WebFetch] |
| I130 | EXACT | [WebFetch] |
| I131 | EXACT | [WebFetch] |
| I132 * | EXACT | [WebFetch] Valérie Cocco, 5★, 30/10/2026. |
| I133 | EXACT | [WebFetch] |
| I134 | EXACT | [WebFetch] |
| I135 | EXACT | [WebFetch] |
| I136 | EXACT | [WebFetch] |
| I137 | EXACT | [WebFetch] |
| I138 | EXACT | [WebFetch] |
| I139 | EXACT | [WebFetch] |
| I140 | EXACT | [WebFetch] |
| I141 | EXACT | [WebFetch] |
| I142 | EXACT | [WebFetch] |
| I143 | EXACT | [WebFetch] |
| I144 | EXACT | [WebFetch] |
| I145 | EXACT | [WebFetch] |
| I146 | EXACT | [WebFetch] |
| I147 | EXACT | [WebFetch] |
| I148 * | EXACT | [WebFetch] Liliya, 1★, 06/03/2024 (filtre 1★). |
| I149 | EXACT | [WebFetch] |
| I150 | EXACT | [WebFetch] |
| I151 | EXACT | [WebFetch] |
| I152 | EXACT | [WebFetch] |
| I153 | EXACT | [WebFetch] Texte exact ; auteur FAUX : la page donne « V.BROCARD » (5★, 10/12/2026), pas « Camille ». |
| I154 | EXACT | [WebFetch] |
| I155 | EXACT | [WebFetch] Exact ; vient d'un avis 5★ qui critique l'ancien concurrent ou Pennylane : contexte tronqué par la page, sens à ne pas forcer. |
| I156 | EXACT | [WebFetch] |
| I157 | EXACT | [WebFetch] |
| I158 | EXACT | [WebFetch] |

## J-ce-que-les-gens-detestent (22 citations contrôlées sur 202 lignes)

Graine 2612, tirage de 20 : J045, J175, J110, J002, J057, J033, J032, J126, J102, J087, J062, J160, J090, J075, J096, J183, J132, J018, J191, J056

Verdicts : EXACT 22, PROCHE 0, INTROUVABLE 0, PAGE ILLISIBLE 0, FAUX 0

| id | verdict | note |
|---|---|---|
| J002 * | EXACT |  |
| J018 * | EXACT |  |
| J032 * | EXACT |  |
| J033 * | EXACT | Exact jusqu’au « […] » ajouté par l’auteur. |
| J045 * | EXACT |  |
| J056 * | EXACT |  |
| J057 * | EXACT |  |
| J062 * | EXACT |  |
| J075 * | EXACT |  |
| J087 * | EXACT |  |
| J090 * | EXACT |  |
| J096 * | EXACT |  |
| J102 * | EXACT |  |
| J110 * | EXACT |  |
| J111 * | EXACT | 2 % → 10 %, 2019, auto-déclaré, effectif non donné. |
| J112 * | EXACT | ~50 %, même source. |
| J126 * | EXACT |  |
| J132 * | EXACT |  |
| J160 * | EXACT |  |
| J175 * | EXACT |  |
| J183 * | EXACT |  |
| J191 * | EXACT |  |

## K-metiers-solaire (24 citations contrôlées sur 118 lignes)

Graine 2612, tirage de 20 : K023, K088, K055, K001, K029, K017, K016, K063, K051, K044, K031, K080, K045, K038, K048, K092, K104, K066, K009, K096

Verdicts : EXACT 24, PROCHE 0, INTROUVABLE 0, PAGE ILLISIBLE 0, FAUX 0

| id | verdict | note |
|---|---|---|
| K001 * | EXACT |  |
| K009 * | EXACT |  |
| K016 * | EXACT |  |
| K017 * | EXACT |  |
| K023 * | EXACT |  |
| K029 * | EXACT |  |
| K031 * | EXACT |  |
| K038 * | EXACT |  |
| K044 * | EXACT |  |
| K045 * | EXACT |  |
| K048 * | EXACT |  |
| K051 * | EXACT |  |
| K055 * | EXACT |  |
| K063 * | EXACT |  |
| K066 * | EXACT |  |
| K080 * | EXACT |  |
| K088 * | EXACT | Exact ; la source dit de reconnaître les progrès, pas de féliciter « à chaque étape ». |
| K089 * | EXACT | Chiffres exacts (13/10/9 ; 15/11/8). L'implication « accueil court » n'est pas dans la source : c'est un boot camp de 12 semaines. |
| K092 * | EXACT |  |
| K096 * | EXACT |  |
| K097 * | EXACT | « roughly half » exact ; enquête AGC rapportée par RIDGID, effectif non donné. |
| K098 * | EXACT | 62 % exact (AGC 2024, % d’entrepreneurs répondants) ; effectif non donné. |
| K099 * | EXACT | 65 % contre 52 %, > 1 400 professionnels, près de 200 employeurs : exact ; NCCER (organisme de formation) rapporté par RIDGID. |
| K104 * | EXACT |  |

## L-avis-apps-mobile (20 citations contrôlées sur 311 lignes)

Graine 2612, tirage de 20 : L089, L220, L003, L113, L066, L063, L252, L203, L174, L124, L179, L150, L191, L263, L036, L112, L108, L296, L068, L202

Verdicts : EXACT 20, PROCHE 0, INTROUVABLE 0, PAGE ILLISIBLE 0, FAUX 0

| id | verdict | note |
|---|---|---|
| L003 * | EXACT |  |
| L036 * | EXACT | Texte exact mais INUTILISABLE : l'auteur voulait recharger un véhicule électrique et s'est trompé d'application (« charge your EV … Lyriq »). |
| L063 * | EXACT |  |
| L066 * | EXACT |  |
| L068 * | EXACT |  |
| L089 * | EXACT |  |
| L108 * | EXACT |  |
| L112 * | EXACT | Exact ; l'implication (« courbe raide ») est à l'inverse : l'avis dit que ce n'est PAS confus. |
| L113 * | EXACT | Exact ; dit qu'un responsable explique facilement, pas qu'un nouveau réussit seul. |
| L124 * | EXACT |  |
| L150 * | EXACT | Exact ; « confiance » non dite. |
| L174 * | EXACT |  |
| L179 * | EXACT |  |
| L191 * | EXACT |  |
| L202 * | EXACT | Exact (avis 5★ sur un nouveau design proposé) ; « confiance » non dite. |
| L203 * | EXACT | Exact (titre de l’avis, sans le point). « Confiance » n’est pas dans l’avis. |
| L220 * | EXACT |  |
| L252 * | EXACT |  |
| L263 * | EXACT |  |
| L296 * | EXACT |  |

Chiffres C1-C8 (« Chiffres mesurés ») : recalculés sur le corpus enregistré par l’auteur (`scratchpad/data/reviews.json`, 24 129 avis, 20 339 « travail », 35 % de 1-2★ confirmés). Ce n’est PAS une nouvelle collecte.

| id | valeurs | verdict | note |
|---|---|---|---|
| C1 | 906 ; 4,45 % ; 71 % | EXACT (recalcul) | recalculé 906 / 4,45 / 71. Compte TOUTE mention de connexion ; ~59/906 seulement contiennent un mot de première fois / invitation / inscription (mon filtre, approximatif). |
| C2 | 1 376 ; 6,77 % ; 4 % | EXACT (recalcul) | recalculé identique. |
| C3 | 365 ; 1,79 % ; 56 % | EXACT (recalcul) | recalculé identique avec « confus|pas clair|compliqu », qui ne prend pas l'anglais « complicated » (avec lui : ~520). |
| C4 | 1 056 ; 5,19 % ; 47 % | EXACT (recalcul) | recalculé identique. |
| C5 | 232 ; 1,14 % ; 41 % | EXACT (recalcul) | recalculé 232. Tout « location » compte ; ~79 seulement parlent de suivi/permission (mon filtre). |
| C6 | 48 ; 21 ; 23 % ; 29 % | EXACT (recalcul) | recalculé identique. |
| C7 | 114 ; 0,56 % ; 39 % | EXACT (recalcul) | recalculé identique ; « forte chez les gens de terrain » non mesuré. |
| C8 | 70 ; 0,34 % ; 30 % | EXACT (recalcul) | recalculé identique. |
