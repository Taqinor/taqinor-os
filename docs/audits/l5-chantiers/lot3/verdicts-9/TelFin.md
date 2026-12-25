# Fin de journée (téléphone, 390×844) : verdict du tour 9 (relecteur neuf)

Pile locale 5261/8051, tête servie a564847dc (index servi identique à `front-dist`), profil `rev_technicien`, intervention 4 (Usine Atlas Plast, chantier 73), 24/12/2026, 16:01 à 16:28 (heures des journaux).
Maquette : `maquettes/captures/TelPhotos.png`. Captures : `lot3/preuve-9/TelToitFin-NN-*.png` (cité « NN »), planche `TelToitFin-fin-cote-a-cote.png`.

## Verdict : PROCHE
La forme est tenue (3 px au plus) et « Connexion perdue » n'apparaît plus après un retour hors ligne. **Un point moyen nouveau empêche FIDÈLE** : avec un réseau qui ne répond pas, l'écran reste vide 20 secondes.
**Réserve : « Terminer la journée » n'a pas été joué.** Il devait l'être sur `rev_technicien2`, dont la journée est vide : aucun bouton n'y mène (04, 05, 08). Je ne l'ai pas joué sur un autre compte.

## Ce qui sépare de FIDÈLE

| Id | Gravité | Écart | Fermable |
|---|---|---|---|
| T9-FIN-1, nouveau | Moyen | **Réseau présent mais muet (aucune réponse, ni refus) : « Fin de journée », déjà ouverte juste avant, n'affiche que « Chargement… », sans bouton retour, pendant 20,1 s et 20,4 s.** Puis elle s'affiche avec ce que le téléphone avait gardé. « Retour » vers « Ma journée » fait pareil : trois blocs gris pendant 20 s (quatre fois), alors que la pastille dit « Tout est envoyé ». En vrai hors ligne, tout s'affiche aussitôt. Attendu : montrer d'abord ce qui est gardé. (51, 52 ; 48, 50) | Par le code |
| T9-FIN-2, nouveau | Mineur | Téléphone « connecté » mais sans internet (chaque appel échoue aussitôt), rien en attente, « Retour » : « Connexion perdue. Vérifiez le réseau, puis réessayez. » pendant 12,2 s et 12,3 s, sur le nom et la ville du chantier. Avec un geste en attente, elle n'apparaît pas. (46 ; 49) | Par le code |

## T4-FIN-2, chronométré image par image
Navigateur mis hors ligne, sauf l'essai 7. Durée comptée depuis le geste « Retour ».

| Essai | Avant « Retour » | « Connexion perdue » | Surveillé |
|---|---|---|---|
| 1 et 2 | Rien en attente, venu par « Plus » | 0 s, 0 s | 15 s |
| 3 | Rien en attente, venu du toit | 0 s | 15 s |
| 4 | Choix de photo gardé (1 à envoyer) | 0 s | 15 s |
| 5 | Mot écrit, pas envoyé | 0 s | 15 s |
| 6 | Case cochée gardée (1 à envoyer) | 0 s | 25 s |
| 7 | Case cochée gardée, connecté sans internet | 0 s | 19 s |

L'essai 6 est l'un des cas du tour 8 (4,3 s alors). L'autre, « Terminer » hors ligne puis « Retour », n'est pas rejoué : **T4-FIN-2 est RÉGLÉ pour le retour hors ligne, à vérifier après « Terminer ».**

## Sort des points précédents
| Point | Sort | Preuve |
|---|---|---|
| T4-FIN-2, reste | RÉGLÉ pour le retour ; non rejoué après « Terminer » | 41 à 45, 47, 49 |
| T4-FIN-4 | Tient : fenêtre aérée, deux grands boutons | 66 |
| T4-FIN-6 | Tient : « Votre choix de 1 photo partira dès qu'il y a du réseau. », parti seul au retour | 44 |
| T4-FIN-7 | Tient sur les réouvertures hors ligne avant la fin | 45 |
| T6-FIN-1, avant l'envoi | Tient : « 900 DH » relu mot pour mot après être sorti et revenu hors ligne | 45 |
| T4-FIN-1, T4-FIN-3, T5-FIN-1, T6-FIN-1 après l'envoi | Non vérifiés : il faut terminer | |
| T4-FIN-5 | Non mesuré ce tour ; place finale identique | 60 |

Aucune régression vue.

## Mesures (réel / maquette ou tour 8)
Aujourd'hui y 78, h 195,5 ; Pour le client y 281,5, h 238 ; Un mot y 527,5, h 112 ; bandeau sur deux lignes y 646 / 648 (tour 8 : 650), h 60 ; pied y 720, h 124. Page 844 sur 844 au repos, 846 avec un mot de trois lignes.

## Tâche ACHT1408 : TENUE À L'ÉCRAN, sauf ce qui suit « Terminer »
Trois photos numérotées et relues au rechargement, quatrième refusée (« Au plus 3 photos pour le client : retirez-en une d'abord. »), bilan en texte, tiret devant « Chantier nettoyé » (60 à 64). L'enregistrement de la fin et du mot n'est pas rejoué.

## Bon, à ne pas casser
- Hors ligne, « Ma journée » s'affiche aussitôt : « Hors ligne · données de 16:13 », « 1 à envoyer ».
- Au retour du réseau, tout part seul en moins d'une seconde, sans alerte (44).
- Le refus de la quatrième photo s'écrit dans la carte, pas par-dessus l'écran (63).
- « Annuler » dans la fenêtre garde le mot écrit (66).

## Pas essayé, ou à vérifier
- « Terminer la journée », en ligne comme hors ligne, et le refus par le serveur.
- À vérifier sur une version installée : « Retour » sans réseau quand « Ma journée » n'a jamais été ouverte. Ici, page d'erreur en anglais ; la pile n'a pas de service worker : pas compté.
- Vraie dictée ; ce que lisent l'équipe du lendemain et le bureau ; fin au dernier jour ; signature du client (interdite).
- Règle des textes libres (montant masqué) : je n'ai rien vu à l'écran qui la concerne, aucun mot n'étant parti.

## Changé dans la base (chantier 73, intervention 4)
- Conditions GPS acceptées pour `rev_technicien` et `rev_technicien2`.
- 12 consignes de sécurité cochées et signées ; 1 photo demandée ajoutée (« Toiture avant pose »).
- Remis comme avant : « Coffret DC » (6/11), photos pour le client (aucune choisie), mot (vide). Relu à 16:26.
- Aucune fin de journée notée, aucun mot envoyé, rien supprimé. Rapports d'erreur créés seuls par l'application pendant mes coupures.
