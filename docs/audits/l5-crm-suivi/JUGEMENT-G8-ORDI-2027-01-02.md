# JUGEMENT ORDINATEUR — 1440 et 1279, clair et sombre
ERP d'essai, branche suivi/groupe8-pr e069ee1b7, 2 janvier 2027 (samedi), 07:12 à 08:12. Captures : `ordi/cap/`, mesures : `ordi/*.json`, journal : `ordi/journal-constats.md`.

## Verdict : PAS PRÊT
Les gestes, les annulations, les refus et les contrastes tiennent. Deux phrases fausses s'affichent pendant le travail normal (B1, B2), et l'une fausse aussi l'ordre de la file. Les temps visés ne sont pas atteints sur cet ERP d'essai, et des 502 y apparaissent par moments.

## Bloquants
**B1. Une étape à venir est annoncée « déjà en retard » après « Pas joint » (3 fois sur 3).**
- Refaire : anon_commercial, /crm/relances, un appel en retard de 4 jours (étapes 623, 629, 637), « Pas joint ».
- Vu : « Étape suivante déjà en retard : « Appel », prévue le 4 janvier à 09:00 (4 jours ouvrés de retard) ». On est le 2 janvier.
- Attendu : « prévue lundi 4 janvier », sans retard.
- Cause lue dans le code : `cadence_views.py` (l. 221-233, 678, 1079) passe à l'étape nouvelle le retard de l'étape traitée ; la réponse porte `jours_ouvres_retard: 4`.
- Captures : g2-1440light-pasjoint.png, g5-1440dark-c2.png.

**B2. « promis au client » est écrit après un simple report interne.**
- Refaire : étape 534 (fiche 2402, jamais contactée), « Reporter », jour proposé. Puis onglet « 7 prochains jours ».
- Vu : « promis au client, 11:00 » sur un « Message d'identité ». Même mention sur R5D-3 Ville et R5B-1.
- Conséquence : au cockpit, le premier groupe « Le client nous attend · 6 » ne contient que des « Message d'identité » (CRL-Retard 10/3/1, Essai4L-Retard 10/3/1). Ils passent devant 749 retards. Je n'ai pas vérifié un par un comment ces six-là ont été reportés.
- Cause lue : `file_suivi.py` l. 86, tout report posé par une personne compte comme une promesse.
- Attendu : « promis » seulement si un rappel a été convenu avec le client.
- Captures : g8-note-7j.png, g11-sla.png.

## À trancher avant la mise en service : des 502 par moments
- 07:13 : toutes les lectures du cockpit en 502, file absente. Ensuite des 502 isolés sur auth/me, controle, compteurs, suivi, relance-etapes/<id>, et le 4e chargement sur 5 de la première série de mesures.
- Vers 08:00 et 08:06 : premier chargement du cockpit, controle + compteurs en 502 ; « Leads actifs » n'est jamais venu en 45 s. Rejoué dans trois navigateurs neufs (08:08-08:10) : aucun 502.
- Je ne sais pas séparer l'instrument (deux relecteurs en même temps) du produit. La tâche 250 n'est donc pas prouvée.
- Quand auth/me tombe, l'écran d'attente « Le serveur met du temps à répondre… Réessayer » est sans mise en forme et décentré (g9light-panne.png).

## A. Vérifications demandées
| Point | Résultat |
|---|---|
| 1. Fiche ouverte depuis /crm/relances à 1440 | PROUVÉ : elle remplace la colonne de droite ; étape, historique et fil lisibles, rien de recouvert (g12-anon_admin-fiche, g13-fil1, g13-fil2) |
| 2. Étape signal : « Client joint », pas « Fait » ; Annuler | PROUVÉ (étape 1107) |
| 3. « Rangées avant la règle » | PROUVÉ pour anon_resp et anon_admin : 266 fiches, la liste s'ouvre, « Voir la suite » marche (3,0 s) |
| 4. « Pas sur WhatsApp » à part de « Numéro invalide », sans Perdu | PROUVÉ (étape 504) |
| 5. D1 refus de Classer en sombre | PROUVÉ : 4,94 |
| 5. D2 ligne sœur | PROUVÉ : partie en 150 ms au plus après la réponse (675/674) |
| 5. Erreur passagère | PROUVÉ : réponse perdue → « Vérifié : c'était bien enregistré, rien à renvoyer », un seul envoi, pas de doublon ; demande jamais partie → « Non enregistré », ce qui est vrai |

## B. Tâche par tâche
| Tâche | Verdict | Mesure ou capture |
|---|---|---|
| 134 | PROUVÉ | première ligne à 211 px (1440), 255 (1279) ; cockpit 291 à 1279. 1279↔1280 quatre fois : ligne marquée et saisie gardées |
| 135 | PROUVÉ | 229+521+3+0 = 753 ; « En retard · 749 » replié garde son compte |
| 136 | EN PARTIE | 50 lignes puis 50 de plus : oui. Première ligne 7 à 9 s, visé 1,5 s |
| 138 | EN PARTIE | 60 px à 1280/1366/1440/1920 ; 7/8/10/13 lignes entières ; nom de 40 lettres non essayé |
| 139 | PROUVÉ | gestes selon canal et âge, colonnes alignées |
| 140 | PROUVÉ | numéro par deux ; copie identique |
| 142 | PROUVÉ (réserve R1) | un clic ouvre le texte à lire, rien ne part ; « Ouvrir WhatsApp » non pressé |
| 144 | EN PARTIE | chaque réponse dit sa suite ; confirmation de « Ne plus me contacter » et date obligatoire non prouvées |
| 145 | PROUVÉ | ligne suivante marquée, Annuler, clavier, mouvement réduit ; délai de 0,2 s non chronométré |
| 152 | EN PARTIE | dimanche et 23:00 refusés sous le champ, note gardée ; note relue en dépliant la ligne, pas sur la ligne pliée ; jour dit non vérifiable ; table des fériés vide (11 et 14 janvier acceptés) |
| 155 | PROUVÉ | 0 doré pendant l'appel ; numéro et issues visibles sans défiler à 1440 et 1279 |
| 160 | PROUVÉ | 871+942 = 1813 = titre = rail ; panne écrite |
| 161 | PROUVÉ | ligne et défilement gardés ; barre 131/146 px pour 211/235 |
| 163, 165, 166 | PROUVÉ | Poser une suite, Classer, Confier, Reprendre : 200, erreurs sous le champ |
| 164 | NON PROUVÉ | repères non mesurés |
| 168 | EN PARTIE | tableau, permanence, absences présents ; pas comparé geste par geste à l'ancien bloc |
| 173 | PROUVÉ | trois textes différents : panne, filtre vide, période vide ; « pas à jour » en panne |
| 174 | EN PARTIE | file 0 px ; à droite la carte action passe de 310 à 340 px et le Contrôle saute (388→366→418) |
| 181 | PROUVÉ | 1 doré, 0 en appel ; lisible en noir et blanc (g11-nb-relances, -reporter, -controle) ; cadre clavier net sur le doré |
| 182, 288 | PROUVÉ | minimum 4,71 en clair et en sombre |
| 183 | NON (défaut vu) | R2 |
| 184 | PROUVÉ (réserve) | titres justes ; les noms affichés sont des identifiants anon_*, données d'essai |
| 187 | PROUVÉ | message à chaque passage, Annuler rétablit |
| 209 | EN PARTIE | états présents ; carte d'attente 310 px contre 340 |
| 211 | EN PARTIE | F5 et Retour justes, 0 défilement de côté de 1279 à 1920 ; technicien 403 sur trois vues, mais /crm/cockpit-equipe montre une phrase dans une coque vide |
| 213 | EN PARTIE | trois marches distinctes, aucun bloc blanc, un doré ; mais R4 |
| 226 | NON | R3 |
| 252 | PROUVÉ | entrée absente pour commercial et technicien, présente pour responsable et directeur |
| 255 | PROUVÉ | aujourd'hui + retard 0 = 0 ; 7 prochains 16 = 16 ; 7 derniers 23 = 23 |
| 286 | EN PARTIE | même structure ; manquent la raison propre au client, les signes ▲ ○ et leur légende, le troisième nombre du Contrôle |

## Réserves non bloquantes
- **R1, texte vu par le client.** Étape 15, en retard de 26 jours, ouverte un samedi par anon_resp : « je suis anon_commercial… je vous rappelle dans quelques minutes ». Le message signe du nom du responsable de la fiche, pas de celui qui l'envoie, et promet un appel immédiat alors que le script d'appel dit « Aujourd'hui n'est pas un jour d'appel » (g12-anon_resp-wa.png, g12-anon_resp-appel1279.png).
- **R2, mots interdits.** Fiche ouverte depuis la file, « Suivi commercial » : « Une cadence est active : modifier cette date déplace la prochaine touche », « Relancer la cadence », « Arrêter la cadence » (g13-fil1.png). Ligne de la file : « Perdu — clore le dossier » (g8-note-7j.png).
- **R3, nombres voisins sans explication.** « SLA premier contact 1246 » contre « 1 245 » au Contrôle ; 777 relances au cockpit contre 753 ou 754 sur /crm/relances ; 7 jours : 179 contre 203.
- **R4, sombre.** Pièces #0f1421, contre #121a3f pour la maquette et les Chantiers ; doré #eace86 contre #e8be58 alors que la tâche dit qu'il ne change pas. D-SUIVI-20 demande le thème de l'ERP : à trancher.

## Défauts de style
- Bouton principal sur trois lignes, collé aux bords (« Devis envoyé — passer à la suite »).
- Pastille 1804 qui cache l'icône Contrôle ; aucune entrée du rail allumée sur /crm/relances.
- Trois cartes du Contrôle presque vides ; « sam. 2 » seul à la ligne dans la frise ; textes d'issue coupés par « … » à 1440.
- « Annulées automatiquement » dans le filtre, « Annulée (moteur) » sur la ligne.
- Équipe : anon_admin « Restantes 100 » et « En retard 211 » côte à côte ; la note sous le tableau l'explique mal.
- Fiche : bande vide d'environ 50 px en bas du panneau.

## C. Temps (anon_resp, cinq lectures, médiane)
| Mesure | Première série (ERP chargé) | Reprise 08:00-08:08 | Visé |
|---|---|---|---|
| Cockpit, première ligne | 13,0 s (4 lues, 1 en échec) | 7,9 s | 1,5 s |
| Cockpit, tout chargé | 15,6 s (4 lues) | 8,2 s (un à 48,8 s) | – |
| « Leads actifs » | 12,2 s (4 lues) | 5,4 s (4 lues, 1 jamais venue) | 5 s (256) |
| controle/?jours=14 | 2,3 s | 1,75 s, 21 ko | 1,5 s (227) |
| relance-etapes/?scope=all | 2,5 s | 1,95 s, 1,51 Mo | 1,5 s et 150 ko |
| leads/sla-breach/ | 8,1 s | 4,1 s, 8,6 Mo | 1 s et 100 ko (225) |
| leads/sla-breach/?resume=1 (celui du cockpit) | – | 0,2 s, 7 ko | tenu |

225 : tenu pour le cockpit, pas pour la liste complète. 227 : non tenu. 250 : non prouvé. 256 : 5,4 s à chaud, juste au-dessus du seuil ; mesure à froid non faite. Le paramètre `page=1` ne réduit pas la réponse de la file (1,51 Mo).

## Non couvert
- Férié refusé, note le jour dit, nom de 40 lettres, repères (164), « Ne plus me contacter » jusqu'à la confirmation.
- Chantiers « Aujourd'hui » en sombre : vu seulement pendant son chargement (cadre et rail).
- Arrêt d'un processus serveur (250) : pas d'accès au serveur.
- Aucun message envoyé. Le 390 revient à l'autre relecteur.

## Fiches modifiées sur l'ERP d'essai
2509 (questionnaire, étape 1107), 2869 (suite le 11/01), 1270 (sortie du Froid), 2408 (veille au 11/01), 2402 (report au 4/01), 380 (confiée à anon_admin2), 971 (Froid, fiche de test). Faits puis annulés : étapes 623, 629, 637, 1107, 504, 675, 649, 537.
