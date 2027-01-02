# Jugement ORDINATEUR — L5 CRM suivi commercial, groupe 10
ERP d'essai, samedi 2 janvier 2027, 10:38 → 11:33. 1440 et 1279, clair et sombre. Comptes anon_commercial, anon_resp, anon_tech.
Captures : `ordi/cap/`. Mesures brutes : `ordi/*.json`. Journal : `ordi/journal-constats.md`.

## Verdict : PAS PRÊT
Les deux bloquants d'hier sont levés tels qu'ils étaient décrits. Mais le contrôle demandé autour de B2 échoue : « À rappeler le… » n'écrit pas de promesse, contre la règle D-SUIVI-34. Un bloquant, puis deux défauts importants à corriger dans le même passage.

## Bloquant
**O1. « À rappeler le… » perd la promesse faite au client (2 essais sur 2).**
Pas : commercial, 1440 clair, /crm/relances, appel d'ouverture en retard (étapes 675 puis 698) → « Il a répondu » → « À rappeler le… » → 05/01/2027, 15:00 → « Confirmer » (200).
Vu : la ligne du mardi 5 dit « 15 h · Message d'identité · WhatsApp », sans « promis au client » ; `rappel_convenu_le` est nul. Le rappel téléphonique convenu devient un WhatsApp de présentation ; aucune étape d'appel n'est posée ce jour-là (la suivante est le 12/01).
Attendu : « promis au client, 15 h », comme après « Plus tard » (même panneau, qui l'écrit bien).
Preuves : `cap/e6-rappeler-panneau.png`, `cap/e6-rappeler-ligne.png`, `e6.json`, `e7.json`.
Piste (code lu, non essayée) : `geste_touche.py` l. 501 appelle `reporter_prochaine_touche(..., compter_report=False)`, qui saute l'écriture de la date convenue. Lignes datées du 27/12 : probablement antérieur à ce groupe.

## Importants
**O2. « Plus tard — pas maintenant » : « Annuler » est proposé, puis refusé (2 sur 2, étapes 713 et 728).**
Pas : « Il a répondu » → « Plus tard — pas maintenant » → 08/01, 15:00 → « Confirmer » → fermer la fenêtre de message → « Annuler » dans le bandeau. Réponse 409 et texte « Cette étape n'a pas été traitée par quelqu'un : il n'y a rien à annuler. », alors que le commercial vient de la traiter. Une erreur de clic ne se rattrape pas par là. Texte relevé dans la page ; pas de capture après le refus (`e7.json`, `e8.json`).

**O3. Fenêtre de message coupée à droite après « Plus tard ».**
Fenêtre de 512 px, contenu de 651 : titre, texte d'aide et avertissement tronqués, « Ouvrir WhatsApp » (le bouton doré) presque entièrement caché ; il faut faire défiler de côté. Identique à 1440 clair et 1279 sombre. `cap/e6-plustard-fait.png`. Nouveau ou ancien : non établi.

## A. Bloquants précédents
| Point | Résultat | Preuve |
|---|---|---|
| B1 « Pas joint » | LEVÉ, 3 sur 3 (623, 629, 637) : « Prochain appel programmé le 4 janvier à 09:00 », plus de « déjà en retard » | `cap/b1-pj-629.png` |
| B2 « Reporter » | LEVÉ (504 au 4/01, 514 au 11/01) : date convenue nulle, pas de « promis au client », pas dans « Le client nous attend » | `cap/b1-rep-7j-504.png`, `cap/b3-cockpit.png` |
| B2, note | NON CONFORME à l'écran : la ligne dépliée montre la note brute, deux fois, et jamais « Note du report : … » (le serveur compose la phrase, l'écran ne la lit pas) | `cap/b1-rep-7j-504.png` |
| B2, heure du jour | NON JOUABLE aujourd'hui : samedi refusé, message clair, saisie gardée | `cap/b3-jour-fait.png` |
| Connu, plus de 7 jours | CONFIRMÉ, non compté : 531 au 13/01 écrit encore « Rappel promis au client » et « à la demande du client ». Corrigé dans 04ad0f6fd0, pas servi par l'essai | journal |
| « À rappeler le… » | N'EST PAS une promesse → O1 | |
| « Plus tard » | Est une promesse, 3 sur 3 | `cap/e6-plustard-ligne.png` |

## B. Gestes et régressions
- /crm/relances 1279 sombre et /crm/cockpit 1440 clair : Client joint, Question de prix, Client refuse, Reporter, puis Annuler → tout en 200, annulation en 0,8 à 2,4 s. « Ne plus me contacter » : avertissement, case, bouton inactif ; non confirmé.
- Contrôle : « Poser une suite » (1806 → 1805), « Reprendre » au Froid (5 → 4) : 200. « Confier » sans choix : message, rien d'écrit.
- Clavier j, k, flèches, Entrée, Échap : bon. Fiche depuis la file : F5 garde l'adresse, Retour rend les 50 lignes.
- Erreurs : aucune 4xx/5xx inattendue hors O2 et les 502 ci-dessous ; 409 attendu sur « Classer » une fiche jamais contactée. Aucune erreur console sur les tours de gestes.
- Affichage des écrans du suivi, 4 combinaisons : 0 débordement, contraste minimal 4,71 (hors boutons inactifs). Seul débordement : O3.
- Fiche en sombre : onglet « 1 devis » à 1,06 de contraste, illisible (`cap/d1-fiche.png`). Cause ancienne, pas de ce groupe.
- Mineurs : après « Annuler », le panneau « Il a répondu » reste ouvert et les panneaux s'empilent (`cap/t1-relances1279dark-stop-2.png`) ; les cartes disent « demain » un samedi alors que l'étape tombe lundi ; « Classer » propose quatre motifs qu'il refusera ; à 1440 avec la fiche ouverte, la phrase « Ordre : » est coupée à gauche (`cap/e2-fiche.png`).
- 502 isolés, tous passés au second essai : 10:47, 10:56, 10:58, 11:01, 11:02, 11:03, 11:05, 11:15, 11:19, 11:23. L'écran dit « indisponible, réessayer », jamais un faux zéro.

## C. Tâches
| Tâche | État | Mesure |
|---|---|---|
| 136 | EN PARTIE | 50 puis 100 lignes ; première ligne à 7-11 s contre 1,5 s visées (serveur d'essai lent) |
| 138 | EN PARTIE | 60 px, 9-10 lignes entières ; 3 couleurs à 1440, 5 à 1279 ; nom de 40 lettres non essayé |
| 144 | EN PARTIE | réponses essayées : suite écrite ; arrêt définitif non confirmé |
| 152 | EN PARTIE | refus sous le champ, saisie gardée ; note relue brute et en double |
| 160 | PROUVÉ pour 0 | 860 + 945 = 1805 ; 228 + 234 = 462 ; « 0 décision attendue » non ajouté. Jamais vu au-dessus de 0 |
| 161 | PROUVÉ | quatre cartes de même hauteur, barres 212/218/228/202 ; « Voir le détail » garde ligne et défilement |
| 164 | PROUVÉ | pourcentage et repère ; « 0 sur 6 à temps » pour 6 cas ; définition de « joint » écrite |
| 167 | PROUVÉ en lecture | 103 fiches, « 30 sur 103 affichées », 30 lignes ; reprise non jouée |
| 168 | EN PARTIE | tous les blocs présents ; ancien lien non essayé |
| 174 | EN PARTIE | la colonne de droite du cockpit saute encore à l'arrivée du contenu : décalage 0,217 |
| 183 | EN PARTIE | reste « Le dossier est signé : aucune autre étape n'est posée. » (bouton « Pas joint » inactif) sur /crm/relances et /crm/cockpit ; aucune « touche » ni « cadence » |
| 209 | EN PARTIE | erreurs avec « Réessayer » vues ; hauteur du chargement non mesurée |
| 211 | PROUVÉ | technicien : « Accès refusé (403) » ; commercial sur Équipe : message clair ; F5 et Retour bons |
| 213 | EN PARTIE | sombre lisible, un seul doré ; cartes presque noires contre bleu nuit sur la maquette |
| 226 | EN PARTIE | carte SLA 1245 contre Contrôle 1244 (et 1246 contre 1245 plus tôt) ; règle écrite, écart expliqué côté Contrôle seulement |
| 286 | EN PARTIE | écarts ci-dessous |
| 288 | PROUVÉ sur le suivi | 4,71 minimum dans les deux thèmes ; hors fiche (1,06) |

**226, même page :** « plus longue attente : 9 jours ouvrés » voisine avec « attend depuis 44 jours ouvrés » (`cap/e1-ctl-pc.png`).
**Équipe :** total « En retard » 642 (3 personnes) contre « En retard maintenant » 860 (4 personnes), sans explication (`cap/a1-resp-1440-light-equipe.png`).

### 286, écarts restants avec la maquette
1. File : aucune raison propre au client ; « Le client nous attend » montre 9 lignes « Message d'identité » sans dire pourquoi. Même manque dans « Prochaine action ».
2. File : pas de section « Arrivées depuis vendredi soir » ni d'heure d'arrivée.
3. Cockpit : « Action requise » au lieu de « N points à voir » ; « Voir le détail » en plus ; carte Équipe sans « Sans responsable » ni phrase de synthèse.
4. Équipe : pas de carte « À confier », ni « aucune activité depuis N jours », ni « Sans responsable ».
5. Contrôle : section « Décisions attendues » absente à 0 ; blocs ajoutés « Rangées avant la règle », « Tâches en attente », « Reportées » ; à 1440, carte de 292 px au bas vide contre 175 ; 14e jour rejeté sur une seconde ligne.
6. Partout : le badge 1805 couvre l'icône Contrôle ; avatars pâles au lieu de bleu nuit.

## D. Temps (anon_resp, 5 chargements, un à la fois, 11:05-11:07)
| Mesure | Médiane | Détail |
|---|---|---|
| Cockpit, première ligne | 8,2 s | 8,5 / 13,1 / 7,3 / 8,2 / 7,6 |
| `controle/?jours=14` seul | 1,6 s (21 ko) | 1,7 / 3,7 / 1,6 / 1,6 / 1,5 ; 7,4 s pendant le chargement de la page |
| `?scope=all` seul | 2,2 s, 1 502 ko | 1,9 / 2,4 / 2,2 / 2,0 / 3,3 ; 7,8 s pendant le chargement de la page |
| « Leads actifs » | environ 5,5 s | premier chargement indisponible (502) |

## Style (à part)
« À rappeler le…. » (double ponctuation) ; « Prochain whatsapp » en minuscule ; anglais : « SLA premier contact — Leads NEW ».

## Fiches modifiées sur l'essai
Restées modifiées : étapes 623 (fiche 2497), 504 (2312), 514 (2344), 531 (2396) ; fiche 2879 (appel posé le 11/01) ; fiche 1249 (reprise du Froid) ; étapes 682, 713, 728 au 08/01 15:00 (713 et 728 : annulation refusée, O2 ; 682 : non annulée).
Faites puis annulées : 629, 637, 669, 675, 698, 556, 705, 562. Aucun message envoyé, aucun fichier du produit modifié.

## Non couvert
« Reporter » à l'heure du jour (samedi) ; « Ne plus me contacter » confirmé ; « Visite acceptée » ; « Confier » et « Classer » menés au bout ; refus de reprise en liste froide ; ancien lien (168) ; nom de 40 lettres ; « décisions attendues » au-dessus de 0 ; hauteur des états de chargement.
