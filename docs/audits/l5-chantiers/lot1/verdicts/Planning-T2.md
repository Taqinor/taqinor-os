ecran: Planning (/planification, vue semaine)
maquette: docs/audits/l5-chantiers/maquettes/Planning.dc.html + maquettes/captures/Planning.png
taille: 1440 × 900
profil: directeur
sha: 6161091d8d (branche integ-l5ch) — tour 2, relecteur neuf, port 5272
verdict: PROCHE

Instrument : vite local 5272 + capturer.mjs (MESURE=1) + mon script de parcours ; AUCUN serveur réel, routes simulées
(contrat chantiers_planning_semaine : 1 équipe, météo / indisponibilités / à confirmer = null). 0 erreur console.
Preuves : /tmp/claude-0/s/967666534202/scratchpad/t2-5272/ (Planning-paire.png, Planning-reel.png, Planning-g-*.png, Planning.json).

## Contre-vérification du tour 1 (écarts FORME)
| n° T1 | écart | verdict T2 | preuve |
|---|---|---|---|
| 1 | colonnes 86 px, mots coupés | ok | colonnes de 131 px ; « Usine Atlas Plast », « Casablanca » entiers ; « Deux chantiers le même jour » sur 2 lignes |
| 2 | bandeau remplacé par 6 onglets ; ni recherche, état, « Nouveau chantier », Semaine/Mois/Carte | partiel | en-tête du module « Planning  Samedi 19 décembre » rétabli ; mais les 6 onglets restent dans une bande de 66 px au-dessus de la grille, et recherche / état / « Nouveau chantier » / Semaine-Mois-Carte sont absents |
| 3 | bouton or ne reprend pas Karim, client pas prévenu | ok | dialogue « Planifier la pose · Riad Fassi » : 24/12/2026, Technicien = Karim (« proposé, présélectionné ») ; « Planifier la pose » → POST planifier-pose {2026-12-24, technicien 12}, toast « Pose planifiée le jeudi 24 décembre », puis « Prévenir Riad Fassi » avec message WhatsApp prêt (Planning-g-regler-puis-valider.png) |
| 5 | « À placer » : bouton « Planifier » en trop, pas d'aide au glisser ; Boulangerie sans phrase d'attente | partiel | bouton navy « Planifier » toujours là, ni poignée ni « Glissez une carte… » ; Boulangerie : « Attend le matériel » présent, « Se place dès que le matériel est commandé » absent |
| 6 | fil d'Ariane « ERP Agentique », « directeur » | ok | titre « Planning », aucun identifiant |

## Écarts (œil neuf)
| n° | où | maquette dit | réel montre | cause | gravité |
|---|---|---|---|---|---|
| N1 | haut de la zone | bandeau unique puis la grille à y=88 | bande d'onglets en plus (y 88-154), grille descendue à y=170 ; « Charge de la semaine » touche le bas de la fenêtre (docH 901) | FORME (bloc en trop) | S2 |
| N2 | tête de grille | sélecteur Semaine / Mois / Carte | absent ; les vues passent par la bande d'onglets (Calendrier techniciens s'ouvre sans erreur : « Aucune intervention sur la période ») | FORME | S3 |
| N3 | dialogue « Planifier la pose » | — | titre collé au bord haut de la boîte (padding haut 0 px, même composant que Aujourd'hui / Matériel) | FORME | S3 |
| N4 | ligne météo | « Météo sur les sites » | absente, sans trou | DÉCISION | S4 |
| N5 | équipes / hachurés / pointillés | 3 équipes, congé, à confirmer, proposé | 1 équipe ; légende à 2 entrées | DONNÉE + DÉCISION | S4 |

## Mesures DOM (réel)
Cibles < 44 px : noms « À placer » 21 px (zone 28) ; plus petit texte 12 px ; boutons dorés 1 (« Régler le conflit de
lundi ») ; clés brutes : aucune ; montants : aucun ; identifiant : aucun ; débordement horizontal : aucun ; vertical 901.

## 3 gestes
1. « Semaine suivante » / « précédente » → requêtes `?debut=2026-12-28` / `?debut=2026-12-14` parties ; l'instrument
   rend la même semaine (réponse fixe) : non jugeable ici.
2. Onglet « Calendrier techniciens » → vue Jour/Semaine vide, sans plantage (le tour 1 plantait).
3. « Régler le conflit de lundi » → voir T1-3 : fait ce qu'il dit. « Planifier » (Villa Idrissi) → même dialogue, date vide.

À vérifier : cartes de la grille → /chantiers?id=… (capture prise pendant le chargement) ; fiches 102/106 qui plantent
dans l'instrument (`historique.map`) ; Boulangerie et Villa Chraibi partagent l'id 106 dans les exemples des contrats.

Ce qui empêcherait FIDÈLE : la bande d'onglets en trop qui pousse la grille (N1) ; Semaine / Mois / Carte, recherche et
« Nouveau chantier » absents (T1-2, N2) ; bouton « Planifier » à la place de l'aide au glisser (T1-5).
