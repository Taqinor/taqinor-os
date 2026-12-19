ecran: Main (« Aujourd'hui », /chantiers/aujourdhui)
maquette: docs/audits/l5-chantiers/maquettes/Main.dc.html + maquettes/captures/Main.png
taille: 1440 × 900
profil: directeur (+ achats_commander, comme l'outil)
sha: 6161091d8d (branche integ-l5ch) — tour 2, relecteur neuf, port 5272
verdict: PROCHE

Instrument : vite local 5272 + capturer.mjs (MESURE=1) + mon script de parcours ; AUCUN serveur réel, routes simulées depuis
les contrats. 0 erreur console à l'ouverture. Preuves : /tmp/claude-0/s/967666534202/scratchpad/t2-5272/ (Main-paire.png,
Main-reel.png, Main-ouvert.png, Main-g-*.png, Main.json).

## Contre-vérification du tour 1 (écarts FORME)
| n° T1 | écart | verdict T2 | preuve |
|---|---|---|---|
| 1 | coque globale, défilement | ok | plein cadre rail + en-tête du module ; docH 900 = fenêtre, aucun défilement (Main.json) |
| 2 | bandeau sans recherche / état / « Nouveau chantier » | non-fait | en-tête = icône apps + « Chantiers  Samedi 19 décembre » seulement (Main-reel.png) |
| 3 | « Replanifier et prévenir » = simple lien | ok | ouvre « Planifier la pose · Hôtel Al Kasbah » + annonce du message WhatsApp proposé après enregistrement (Main-g-replanifier.png) ; date vide, rien proposé |
| 4 | colonnes resserrées, textes coupés | partiel | noms sur 1 ligne, statut à droite, compteurs sur 1 ligne ; mais « Matériel / commandé » de la frise encore sur 2 lignes (maquette : 1) |
| 5 | « Commander les manques » ≠ Matériel | ok | ouvre « Préparer la commande » : Riad Fassi : Coffret AC, Câble 6 mm² (Main-g-commander-manques.png) |
| 6 | identifiant « directeur » visible | ok | aucun identifiant dans le texte visible |
| 7 | « Voir le planning » noir souligné sous le texte | non-fait | lien noir souligné (Main-reel.png, x≈950 y≈712) ; maquette : bleu sans soulignement |
| 8 | onglet « TAQINOR — ERP Agentique » | non-fait | document.title = « TAQINOR — ERP Agentique » |

## Écarts (œil neuf)
| n° | où | maquette dit | réel montre | cause | gravité |
|---|---|---|---|---|---|
| N1 | bandeau | recherche Ctrl K, « Tout est à jour · 08:41 », « Nouveau chantier » navy | absents (voir T1-2) ; une icône « apps » en plus à gauche | FORME | S2 |
| N2 | dialogue « Planifier la pose » | — | titre collé au bord haut de la boîte : padding haut 0 px, titre à 1 px du bord (mesure DOM : boîte y=266, titre y=267) | FORME | S3 |
| N3 | « Fixer la réception » (Chraibi), « Donner des nouvelles » (Aït Lahcen) | un geste de réception / un message au client | simples liens vers la fiche (/chantiers?id=106, ?id=107), même cible que le nom ; aucun geste ouvert. Dans l'instrument la fiche plante (`historique.map`), voir « à vérifier » | FORME (geste) | S3 |
| N4 | carte noire « Chantiers en cours » | 608 px, frise sur une ligne | 683 px (colonne élargie, cartes voisines resserrées) ; frise sur 2 lignes | FORME | S4 |
| N5 | dialogue Al Kasbah | « Replanifier » | titre « Planifier la pose » pour un chantier en cours en retard ; date vide, technicien « Garder le technicien actuel » | FORME | S4 |

## Mesures DOM (réel)
Cibles < 44 px : noms de chantier 21 px (maquette 17-18 px), cartes terrain 39 px ; plus petit texte 12 px ; boutons dorés 1
(« Replanifier et prévenir ») ; clés brutes : aucune ; « DH » : À encaisser (directeur : attendu) ; identifiant : aucun ;
débordement horizontal : aucun (1440) ; vertical : aucun (900).

## 3 gestes
1. « Replanifier et prévenir » → dialogue « Planifier la pose · Hôtel Al Kasbah », date vide (N2, N5).
2. « Commander les manques » → « Préparer la commande » limité à Riad Fassi (bien).
3. « Fixer la réception » / « Donner des nouvelles » / noms → fiche ; « Voir le planning » / « Ouvrir le planning » →
   /planification générique. Cartes KPI et lignes des 7 jours : aucun effet (comme la maquette).

À vérifier (pile réelle) : la fiche des chantiers 104/106/107 plante dans l'instrument (`historique.map is not a function`,
InstallationDetail.jsx) alors que la 101 s'ouvre ; probable réponse simulée, non imputée à l'écran.

Ce qui empêcherait FIDÈLE : bandeau sans recherche / état / « Nouveau chantier » (N1) ; titre de dialogue collé au bord
(N2) ; « Fixer la réception » et « Donner des nouvelles » qui n'ouvrent que la fiche (N3).
