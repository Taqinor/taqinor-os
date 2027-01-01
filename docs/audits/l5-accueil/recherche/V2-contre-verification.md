# V2 — Contre-vérification de R12, R13 et R5 (points « page lue »)

Relecture faite le 01/01/2027 par un agent neuf, avec `WebFetch`, aux seules adresses données (github.com, www.microsoft.com).

Méthode et réserves :
- `WebFetch` résume à travers un petit modèle : « confirmé » veut dire que la phrase ou le nombre a été rendu tel quel, pas comparé au fichier brut octet par octet.
- Pour les six PDF de R5, `WebFetch` n’a pas su les décoder mais a enregistré les fichiers ; leur texte a été extrait sur place (`pdftotext`, `pdftoppm` pour la figure 1), sans autre accès réseau.
- Tous les points demandés ont été vérifiés, et en fait tous les points (52 + 46 + 24). Aucun non vérifié. Environ 112 appels d’outils (plafond 110, léger dépassement), dont 98 `WebFetch`.
- « Dans un constat » = point cité par une section de fin. Pour R13, dont les sections de fin citent aussi des faits sans id, les points 02, 07, 08, 11, 12, 30, 44 et 45 sont comptés « oui ».

## R12 — normes de facilité

| id | dans un constat ? | verdict | formulation réelle / note |
|---|---|---|---|
| R12-01 | oui | confirmé |  |
| R12-02 | oui | confirmé | « Make custom targets at least 44 by 44 pixels. » (niveau renforcé). |
| R12-03 | oui | confirmé |  |
| R12-04 | oui | confirmé |  |
| R12-05 | oui | confirmé |  |
| R12-06 | oui | confirmé |  |
| R12-07 | oui | confirmé | Première puce citée mot pour mot ; le texte « abandon / annulation » n’est pas reproduit, seulement expliqué. |
| R12-08 | oui | confirmé |  |
| R12-09 | oui | confirmé | Citation = rubrique « What to do » ; le texte formel du critère n’est pas sur la page. |
| R12-10 | oui | confirmé | « combine the messages in a single notification banner » ; sinon « only show the highest priority ». |
| R12-11 | oui | confirmé |  |
| R12-12 | oui | reformulé | Cause vérifiée (des utilisateurs cliquaient les statuts). L’« efficacité » n’est pas mentionnée : ce qui reste à tester est que le bénéfice de la ligne entière dépasse le risque de clic accidentel. |
| R12-13 | oui | confirmé |  |
| R12-14 | oui | confirmé |  |
| R12-15 | non | confirmé |  |
| R12-16 | oui | confirmé |  |
| R12-17 | non | confirmé |  |
| R12-18 | non | confirmé |  |
| R12-19 | oui | confirmé |  |
| R12-20 | oui | confirmé |  |
| R12-21 | oui | confirmé |  |
| R12-22 | oui | confirmé |  |
| R12-23 | oui | confirmé | Contexte : deux bannières bleues côte à côte (26/02/2026). |
| R12-24 | oui | confirmé |  |
| R12-25 | oui | confirmé |  |
| R12-26 | oui | confirmé |  |
| R12-27 | non | confirmé |  |
| R12-28 | non | confirmé |  |
| R12-29 | oui | confirmé |  |
| R12-30 | non | non trouvé (en partie) | 15 filtres au plus et pas de plein texte : confirmés. La liste des filtres par défaut (assigné, participant, relecture, mentions) n’est pas sur la page. |
| R12-31 | oui | confirmé |  |
| R12-32 | non | confirmé |  |
| R12-33 | oui | confirmé | 20 pouces et 3 cœurs retrouvés. Une réponse (jfullstackdev) dit qu’on peut se réabonner depuis « Done ». |
| R12-34 | oui | confirmé |  |
| R12-35 | oui | confirmé |  |
| R12-36 | oui | confirmé |  |
| R12-37 | oui | reformulé | La phrase est dans une réponse de jidanni du 09/12/2023, pas dans le message d’ouverture (qui parle de « done » impossible à annuler, ce que des réponses démentent : c’est récupérable). |
| R12-38 | non | confirmé | Une réponse : les balayages se configurent mais ne se désactivent pas. |
| R12-39 | oui | confirmé |  |
| R12-40 | oui | confirmé |  |
| R12-41 | oui | confirmé | « Hiding bulk actions means a merchant can’t select multiple items at once ». Mais la même page recommande de les masquer sous 490 px. |
| R12-42 | oui | reformulé | Citation exacte ; la glose « pour ce qui se récupère mal » n’a pas été retrouvée. Retenue : « Be thoughtful about using critical buttons ». |
| R12-43 | oui | confirmé |  |
| R12-44 | oui | confirmé |  |
| R12-45 | oui | confirmé |  |
| R12-46 | oui | confirmé |  |
| R12-47 | oui | confirmé |  |
| R12-48 | oui | confirmé |  |
| R12-49 | oui | confirmé |  |
| R12-50 | oui | confirmé | « limit of three digits, with the last character using a plus symbol » ; point si nombre « unknown or irrelevant » ; 2 puis 3 éléments : contradiction bien présente. |
| R12-51 | oui | confirmé |  |
| R12-52 | non | confirmé |  |

## R13 — systèmes de design

| id | dans un constat ? | verdict | formulation réelle / note |
|---|---|---|---|
| R13-01 | non | confirmé |  |
| R13-02 | oui | confirmé |  |
| R13-03 | non | confirmé |  |
| R13-04 | non | confirmé | « Limit the number of metrics » est un titre de rubrique, sans chiffre. |
| R13-05 | non | confirmé |  |
| R13-06 | non | confirmé | « almost 20 percent », attribué par la page à Human Factors International. |
| R13-07 | oui | confirmé |  |
| R13-08 | oui | confirmé |  |
| R13-09 | non | confirmé |  |
| R13-10 | non | confirmé |  |
| R13-11 | oui | confirmé | 17 tailles, 12 à 92 px ; productive 14 px, expressive 16 px. |
| R13-12 | oui | confirmé | 15 + 15 styles, 11 tailles, 11 à 57 sp. |
| R13-13 | oui | confirmé |  |
| R13-14 | non | confirmé | Phrase retrouvée à la seconde lecture. |
| R13-15 | non | confirmé |  |
| R13-16 | oui | confirmé |  |
| R13-17 | non | confirmé |  |
| R13-18 | oui | confirmé |  |
| R13-19 | oui | confirmé | 13 valeurs identiques. |
| R13-20 | oui | confirmé |  |
| R13-21 | oui | confirmé |  |
| R13-22 | oui | confirmé | La phrase citée décrit la densité « Normal (default) ». |
| R13-23 | oui | confirmé |  |
| R13-24 | non | reformulé | « Up to 2 » colonnes à 768 px, « Up to 3 » à 1400 ; ce sont des paddings (pas des marges) : 16 px, 24 px aux paliers xlarge/xxlarge ; 1280 px = largeur max au palier xlarge. « 1 colonne sous 768 » non cité. |
| R13-25 | non | confirmé |  |
| R13-26 | non | confirmé |  |
| R13-27 | non | confirmé |  |
| R13-28 | oui | confirmé |  |
| R13-29 | oui | confirmé |  |
| R13-30 | oui | confirmé |  |
| R13-31 | non | confirmé |  |
| R13-32 | oui | confirmé |  |
| R13-33 | oui | confirmé |  |
| R13-34 | oui | confirmé |  |
| R13-35 | oui | confirmé |  |
| R13-36 | non | confirmé |  |
| R13-37 | non | confirmé |  |
| R13-38 | oui | confirmé |  |
| R13-39 | non | confirmé |  |
| R13-40 | oui | confirmé | 16 et 24 px ; trait 1,5 px. |
| R13-41 | non | confirmé |  |
| R13-42 | non | confirmé |  |
| R13-43 | oui | confirmé |  |
| R13-44 | oui | confirmé |  |
| R13-45 | oui | confirmé | 16 jetons, 50 à 1000 ms ; écarts avec les défauts par composant réels. |
| R13-46 | non | confirmé |  |

## R5 — première minute (points « page lue »)

| id | dans un constat ? | verdict | formulation réelle / note |
|---|---|---|---|
| R5-01 | oui | confirmé |  |
| R5-02 | non | confirmé |  |
| R5-03 | oui | confirmé | 333/251 s p=.03 ; 871/609 s p=.0001 ; 32 personnes, 5 jours, automne 2012. |
| R5-04 | oui | confirmé |  |
| R5-05 | oui | contredit | La phrase existe (« majority of participants report being most Bored at … 9 a.m. »), mais le même article dit « Bored reports peak at 1 p.m. », « boredom is highest in early afternoon » ; début contre fin de journée : simple tendance, p=.10. |
| R5-06 | oui | confirmé |  |
| R5-07 | oui | confirmé |  |
| R5-08 | oui | confirmé |  |
| R5-09 | oui | confirmé |  |
| R5-10 | oui | confirmé |  |
| R5-11 | oui | confirmé | « slightly over half » en plusieurs passages ; 46 %. |
| R5-12 | oui | confirmé |  |
| R5-13 | oui | confirmé |  |
| R5-14 | oui | confirmé |  |
| R5-15 | oui | confirmé | Figure 1 regardée : env. 1,5 % à 0, env. 11 % au-delà de 20. |
| R5-16 | oui | reformulé | « about 14% of the examples are positive » : réponse, réponse à tous ou transfert dans une session ULTÉRIEURE ; les messages déjà traités à la première session sont retirés des 10 551. |
| R5-17 | oui | confirmé |  |
| R5-18 | oui | confirmé | S.D. = 13 min 15 s (alertes courriel). |
| R5-19 | oui | confirmé |  |
| R5-20 | oui | confirmé |  |
| R5-21 | oui | confirmé |  |
| R5-22 | oui | confirmé | Le résumé de l’article ajoute une part plus grande de la première heure passée dans les applications de production. |
| R5-23 | oui | confirmé | Pas de différence sur la courbe ; petit gain « première heure » avec le dialogue centré tâche, non maintenu. À lire avec le résumé de l’article (R5-22). |
| R5-24 | oui | confirmé |  |

## Comptes par verdict

| fichier | vérifiés | confirmé | reformulé | non trouvé | contredit | illisible |
|---|---|---|---|---|---|---|
| R12 | 52 | 48 | 3 (12, 37, 42) | 1 en partie (30) | 0 | 0 |
| R13 | 46 | 45 | 1 (24) | 0 | 0 | 0 |
| R5 | 24 | 22 | 1 (16) | 0 | 1 (05) | 0 |

## Taux d'échec de l'échantillon (points hors constats)

- Échantillon demandé (ids multiples de 5) : R12 : 15, 30 → 1/2 (partiel) ; R13 : 05, 10, 15, 25 → 0/4 ; R5 : 02 seul point hors constats → 0/1. Total : **1/7**.
- Sur tous les points hors constats : R12 1/9, R13 1/21, R5 0/1, soit **2/31**.

## Constats qui perdent (tout ou partie de) leur appui

1. **R13, règle 3** « La couleur est réservée au sens, pas au décor » : les citations sont exactes, mais aucune des pages relues (Polaris, Primer, Carbon couleur) ne dit « réservée » ni « pas au décor ». Elles donnent des rôles à la couleur ; R13-35 porte sur ne pas s'appuyer sur la couleur seule. À écrire comme une lecture, pas comme une règle partagée.
2. **R5, contre-argument** « ennui le plus signalé à 9 h » (R5-05) : ne tient pas, le pic global est à 13 h. La seconde moitié (concentration maximale en milieu d'après-midi) reste juste.
3. **R12, constat 11**, clause « disponible aussi sur petit écran si l'action compte » : c'est une déduction. Polaris dit que masquer retire la sélection multiple, mais recommande justement de masquer sous 490 px. Le reste du constat tient.
4. **R12, constat 6** « geste de tri sans retour possible » : les plaintes existent, mais dans les fils lus le retour existe (liste « Done », se réabonner). Dire « retour introuvable ».

Nuances sans perte d'appui : R12-30 (filtres par défaut non sourcés, aussi repris dans le tableau « à garder » de R12) ; « Polaris préfère ... les grilles » (contre-argument R13) : seule la règle sur les filets a été retrouvée.

## Nombres corrigés

Aucun nombre des trois fichiers n'est faux à la lecture. Précisions à porter :
- R5-05 : pic global de l'ennui à 13 h (et non 9 h).
- R5-16 : « env. 14 % » porte sur les messages marqués non encore traités à la première session (réponse ou transfert plus tard), pas sur les 10 551.
- R13-24 : « jusqu'à » 2 et 3 colonnes ; 16/24 px sont des paddings ; 24 px aux paliers xlarge et xxlarge ; 1280 px est la largeur maximale.
- R12-41 : seuil Polaris de 490 px (absent du point d'origine).

