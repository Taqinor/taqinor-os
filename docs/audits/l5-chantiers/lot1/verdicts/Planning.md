ecran: Planning (/planification, vue semaine)
maquette: docs/audits/l5-chantiers/maquettes/Planning.dc.html + maquettes/captures/Planning.png
taille: 1440 × 900
profil: directeur
sha: b168d8f032 (branche integ-l5ch)
verdict: ÉLOIGNÉ

Instrument : vite local port 5232 + capturer.mjs ; AUCUN serveur réel, routes simulées depuis le contrat
`chantiers_planning_semaine` (une seule équipe, météo / indisponibilités / à confirmer = null). 0 erreur console à
l'ouverture. Preuves : preuve/Planning-reel.png, Planning-paire.png, Planning-rel5232-geste1..4.png.

| n° | où | maquette dit | réel montre | cause | gravité |
|---|---|---|---|---|---|
| 1 | grille | colonnes de jour de 131 px, cartes lisibles en mots entiers | barre latérale globale 240 px + rail : colonnes de 86 px ; mots coupés au trait d'union (« Usine At-las Plast », « Moham-media », « Casa-blanca ») ; « Deux chantiers le même jour » sur 4 lignes ; carte Villa Bennani de 7 lignes | FORME (coque globale, ACHT1101) | S2 |
| 2 | bandeau + tête de grille | recherche, « Tout est à jour », « Nouveau chantier » ; sélecteur « Semaine / Mois / Carte » dans la tête de la grille | bandeau remplacé par 6 onglets (Planning, Calendrier techniciens, Ma tournée, Plan de charge, Camionnettes, Outils chantier) ; ni recherche, ni état, ni « Nouveau chantier », ni Semaine/Mois/Carte | FORME (hiérarchie changée) | S2 |
| 3 | bouton or « Régler le conflit de lundi » | réaffecter Riad Fassi jeudi 24 à l'Équipe Karim, client prévenu | dialogue « Planifier la pose · Riad Fassi » : date 24/12 pré-remplie, mais Technicien = « Garder le technicien actuel » (Hamza) alors que la carte dit « avec Karim » ; rien ne dit que le client sera prévenu | FORME (+ DONNÉE : le remède n'a que `technicien_nom`) | S2 |
| 4 | ligne météo | « Météo sur les sites » par jour | absente | DÉCISION (météo) | S3 |
| 5 | « À placer » | poignée de glisser + « Glissez une carte sur un jour libre de la grille » ; « 10 panneaux · 5,8 kWc » ; « Se place dès que le matériel est commandé » | bouton navy « Planifier » ajouté, pas d'aide au glisser ; « 5,8 kWc » seul ; Boulangerie sans la phrase d'attente | FORME (bloc en trop) + DONNÉE (panneaux) | S3 |
| 6 | barre du haut | — | fil d'Ariane « CHANTIERS / ERP Agentique » au lieu de « Planning » ; « directeur » (identifiant de connexion) | FORME (coque globale) | S3 |
| 7 | équipes | 3 équipes, cases « Libre », congé et véhicule hachurés, cartes pointillées « à confirmer » / « proposé » | 1 équipe, cases « Aucun chantier », aucun hachuré ni pointillé | DONNÉE + DÉCISION (indisponibilités, confirmation client) | S3 |
| 8 | légende | 4 entrées | 2 entrées (Plein : planifié ; Bordure orange : deux chantiers le même jour) | DÉCISION | S4 |
| 9 | Villa Bennani | carte étalée mer. 23 + jeu. 24 | carte mer. 23 seule « Jour 1 sur 2 », jeu. 24 « Aucun chantier » (contrat : jeu. 24 vide), alors que « Aujourd'hui » dit « Jeu. 24 Villa Bennani, jour 2 » | DONNÉE (à revérifier sur pile réelle) | S3 |

Mesures DOM (réel / maquette) : cibles visibles 21 / 22 ; cibles < 44 px : noms « À placer » 21 px (maquette : 18 px,
et Semaine/Mois/Carte 36 px) ; plus petit texte 12 / 12 px ; boutons dorés 1 (« Régler le conflit de lundi ») / 1 ;
clés brutes : aucune ; montants : aucun ; identifiant visible : « directeur » ; débordement horizontal : aucun ;
vertical : 877 px pour 848 (léger défilement).

3 gestes :
1. Semaine suivante → requête `planning-semaine/?debut=2026-12-28` partie ; l'instrument rend la même semaine (réponse
   fixe) : non jugeable ici.
2. Changer de vue « Calendrier techniciens » → page « Une erreur est survenue » (TypeError `(data ?? []).map is not a
   function` dans GrilleJour) sur une réponse simulée `{count, results}` : À VÉRIFIER sur pile réelle, pas imputé.
3. Action principale « Régler le conflit de lundi » → dialogue « Planifier la pose » (écart 3). « Planifier » (Villa
   Idrissi) → même dialogue, date vide.

Ce qui empêcherait FIDÈLE : la grille écrasée à 86 px par colonne avec des mots coupés (1) ; le bandeau remplacé par une
barre de 6 onglets sans Semaine/Mois/Carte ni « Nouveau chantier » (2) ; le bouton or qui ne reprend pas Karim (3).
