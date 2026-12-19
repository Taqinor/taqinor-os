ecran: Materiel (/chantiers/materiel)
maquette: docs/audits/l5-chantiers/maquettes/Materiel.dc.html + maquettes/captures/Materiel.png
taille: 1440 × 900
profil: directeur (+ achats_commander) ; et technicien (pas de maquette : attendu « la liste à charger seule »)
sha: 6161091d8d (branche integ-l5ch) — tour 2, relecteur neuf, port 5272
verdict: PROCHE

Instrument : vite local 5272 + capturer.mjs (MESURE=1) + mon script de parcours ; AUCUN serveur réel, routes simulées
(contrat chantiers_materiel, variante `exemple`). 0 erreur console à l'ouverture. Preuves :
/tmp/claude-0/s/967666534202/scratchpad/t2-5272/ (Materiel-paire.png, Materiel-reel.png, Materiel-bas.png, Materiel-g-*.png,
Materiel.json, Materiel-reel-technicien.png, Materiel-technicien.json).

## Contre-vérification du tour 1 (écarts FORME)
| n° T1 | écart | verdict T2 | preuve |
|---|---|---|---|
| 1 | coque globale, défilement | partiel | plein cadre (rail + en-tête du module) ; mais la page défile encore de 31 px (docH 931) : le bouton « Imprimer… » est coupé au bas et le pied « La liste… vient du devis signé » est sous la flottaison (Materiel-reel.png, -bas.png) |
| 2 | ligne de chantier sur 2 étages | ok | une ligne par chantier, ~77 px |
| 3 | « Commander les manques » en trop sur Riad Fassi | ok | pastille seule |
| 4 | bandeau sans Ctrl K ni « Nouveau chantier » | non-fait | recherche + « Tout est à jour » seulement ; Ctrl K ouvre la palette GLOBALE « Recherche rapide », pas la recherche de l'écran |
| 5 | bouton or « (3 articles) » après filtre | ok | filtre « Riad » → « Préparer la commande (2 articles) », dialogue limité à Riad Fassi |
| 6 | « Liste de chargement » ouvre la fiche | partiel | libellé changé en « Ouvrir la fiche » (honnête), mais la maquette demande la liste de chargement du chantier |
| 7 | « Fixer la date » = lien générique | ok | ouvre « Planifier la pose · Villa Idrissi » |
| 8 | même icône pour les 3 articles | ok | coffret, câble, crochet distincts |
| 9 | « directeur » / onglet | partiel | identifiant disparu ; onglet toujours « TAQINOR — ERP Agentique » |

## Écarts (œil neuf)
| n° | où | maquette dit | réel montre | cause | gravité |
|---|---|---|---|---|---|
| N1 | technicien | (attendu) la liste à charger, dite clairement | « Accès refusé (403) — Votre rôle ne permet pas d'accéder à cette page » dans l'ANCIENNE coque globale, identifiant « hamza.idrissi » visible ; aucune liste. La route est réservée à responsable/admin (module.config.jsx l.155) alors que l'écran a une vue technicien réduite | FORME (garde de route) | S2 |
| N2 | lignes « Par chantier » | 2e ligne « Équipe Hamza · électricité mar. 22 » | texte tronqué par « … » : « électricité … », « équipe à choi… », « Équipe Ha… » ; la date du conflit électricité disparaît | FORME | S3 |
| N3 | haut de page | rien entre en-tête et cartes | ligne « Liste limitée à 60 chantiers à venir sur 64 » qui pousse tout de 42 px (cause du défilement T1-1) et contredit « 4 à venir » | DONNÉE (exemple du contrat incohérent) + FORME (place) | S3 |
| N4 | « Donner des nouvelles », « Voir la demande » | un message / la demande de l'équipe | liens vers la fiche (/chantiers?id=107, ?id=105), même cible que le nom ; la fiche 105 s'ouvre « à renseigner » partout puis plante dans l'instrument | FORME (geste) | S3 |
| N5 | dialogues « Planifier la pose » | — | titre collé au bord haut (padding haut 0 px) | FORME | S3 |
| N6 | sous-titre après filtre | — | « 4 à venir, 1 sur le chantier » reste affiché pour 1 ligne visible | FORME | S4 |

## Mesures DOM (réel, directeur)
Cibles < 44 px : noms 21 px (maquette 18), champ de recherche 24 px (cadre visible ~44) ; plus petit texte 12 px ; boutons
dorés 1 ; clés brutes : aucune ; montants / DH / prix / marge : aucun ; identifiant : aucun ; débordement horizontal : aucun ;
vertical 931 > 900. Technicien : plus petit texte 9,6 px (coque globale), 15 cibles < 44 px, identifiant visible.

## 3 gestes
1. Filtrer « Riad » → 1 ligne, 2 articles, bouton « (2 articles) » (bien) ; « zzzz » → « Aucun chantier / article ne
   correspond » (bien).
2. « Préparer la commande (3 articles) » → dialogue par fournisseur ; « Créer les bons en brouillon » envoie 2 POST
   commander-besoin (103, 105) puis dit « 0 bon de commande créé » (réponse simulée {ok:true} : à vérifier).
3. « Imprimer la liste de chargement » → window.print appelé (bien). « Fixer la date » → dialogue (bien).

À vérifier : « À charger demain matin — sam. 19 » alors que l'en-tête dit « Samedi 19 décembre » (horloge réelle contre
exemple daté du 18) ; « 0 bon créé » ; fiches 103/105/107 qui plantent (`historique.map`).

Ce qui empêcherait FIDÈLE : le technicien refusé en 403 au lieu de sa liste à charger (N1) ; textes de ligne tronqués (N2) ;
bandeau sans « Nouveau chantier » / Ctrl K et page qui défile encore (T1-4, T1-1).
