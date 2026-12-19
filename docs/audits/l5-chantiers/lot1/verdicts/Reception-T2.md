ecran: Reception (tour 2, relecteur neuf, port 5274)
maquette: docs/audits/l5-chantiers/maquettes/Reception.dc.html (+ captures/Reception.png)
taille: 1180 × 820 (tablette)
profil: directeur — URL /chantiers/reception?id=101
sha: 6161091d8d (branche integ-l5ch)
verdict: PROCHE
instrument: réponses SIMULÉES (capturer.mjs ; pour émettre/signer, le relecteur sert la forme du contrat acte_contractuel.exemple_pv_reception), PAS de serveur réel ; 0 erreur console ; routes vides : parametres/traductions/effective/, core/health/ready/.
preuves: scratchpad/t2-5274/ : Reception-paire.png, Reception-reel.png, rec-3-ajout.png, rec-4-lever-neuve.png, rec-7-zone-signer.png, rec-c3-apres-emettre.png, rec-c4-trace.png, rec-c6-apres.png, rec-c7-bas.png, rec-a.json, rec-c.json

Contre-vérification des écarts FORME du tour 1 :
| T1 | écart | verdict T2 | preuve |
|---|---|---|---|
| 1 | « vérifié ensemble » réduit à une phrase qui renvoie aux Jalons | partiel | grille 2 colonnes de 5 essais, plus de renvoi ; mais mots de technicien (Ω, W/m², « rendement 0,81 · 0,78 au devis », « Courbes I-V », « Relevé, sans verdict »), icônes « i » au lieu de coches, ni « 6 sur 6 · fini à », ni photo |
| 2 | deux cartes à droite, pas de liste des documents | partiel | une colonne : 6 pièces Prêt / Manquant puis la signature ; libellés de bureau (« as-built / schéma unifilaire », « IEC 62446-1 », « loi 82-21 »), bouton en trop « Générer le pack de remise », encart « Identifiants de l'application · Créer maintenant » absent |
| 3 | étape d'émission en trop, signature et doré désactivés | partiel | doré actif (56 px) ; mais toucher « Signer ici » ou le doré ouvre « Émettre « Réception des travaux » ? … fige le texte et le PDF… version suivante » puis une fenêtre modale de signature : 2 fenêtres au lieu de la zone en place |
| 4 | Réserves sans Photo, Dicter, phrase, « Aucune autre réserve » | partiel | « Aucune autre réserve » + « Rien d'autre à noter ? » présents ; Photo, Dicter, phrase « Une réserve n'empêche pas de signer… », pastille « en cours », photo et Modifier absents |
| 5 | parcours en pastilles, contradiction, 12-13 px | ok | barres ; « Réserves · En cours · 1 ouverte » cohérent avec la liste ; sous-textes 14 px |
| 6 | colonne gauche à moitié vide | ok | Réserves finit à y ≈ 817 |
| 7 | bandeau : référence interne, ni date ni équipe, « À l'heure » | non-fait | « CHT-202612-0101 · Résidentiel · 12 panneaux… » ; « ✓ À l'heure » 12 px |
| 8 | promesse « Après la signature… » manquante | non-fait | remplacée par « Un seul geste : l'acte… émis (texte et PDF figés)… » ; « Reste à régler… 40 % à la livraison du matériel » toujours là |
| 10 | lien en trop « Tout le détail du chantier » | non-fait | toujours là (y 868, sous le pli) |
| geste | titre de la boîte collé au bord haut | non-fait | « Faire signer « Réception des travaux » » à ~2 px du haut de la boîte (rec-c3) ; idem « Émettre » (rec-7) |

| n° | où | maquette dit | réel montre | cause | gravité |
|---|---|---|---|---|---|
| T2-1 | après la signature | la signature remplace la zone ; la suite est annoncée | la zone « Signer ici » reste VIDE (pâlie) et le doré pâli « Faire signer la réception » reste ; seule une ligne grise 13 px « Signé le 23/12/2026 par Youssef EL EXEMPLE » dit que c'est fait ; le toast couvre le bouton (rec-c6-apres.png) | FORME | S2 |
| T2-2 | fenêtre « Émettre » devant le client | aucune | « fige le texte et le PDF… rouvrir… version suivante » : jargon de bureau lu au client, un geste de plus | FORME | S2 |
| T2-3 | hauteur | tout tient en 820 | page de 928 px : 108 px à défiler ; le fond crème du module s'arrête à 820, dessous un fond bleuté (rec-c7-bas.png) | FORME | S3 |
| T2-4 | message après « Lever » | — | levée immédiate, sans annuler ; le message « Réserve notée : « Goulotte… ». Elle s'affiche dans la liste » reste affiché sous une réserve marquée « Levée » (rec-4) | FORME | S3 |
| T2-5 | signataire, lieu, essais | M. Omar Chraibi, client du bandeau | « M. Youssef EL EXEMPLE », lieu « Bouskoura », « Valeur saisie (illustrative) », « à lever avant le 26 oct. » | DONNÉE (exemples de contrats mêlés) | S4 |

Mesures DOM (1180 × 820, ouverture) : 13 cibles, aucune < 44 (retour 44, temps 68, Lever 44, champ 44, Ajouter 44, Aucune autre 44, Générer 44, zone 96, doré 56, lien 44 ; maquette 48) ; boutons de la fenêtre de signature 44 ; plus petit texte 12 px (bandeau, « À l'heure », valeurs d'essais ; maquette 14) ; dorés visibles : 1 ; clés brutes : aucune ; identifiant de connexion : aucun ; « 43 400 DH » visible (directeur : permis) ; débordement horizontal : aucun ; vertical : 108 px.

Gestes demandés :
1. Ajouter une réserve (« Goulotte du garage à refixer » + Ajouter) : POST reserves/ {origine recette, bloquante false} ; la réserve apparaît avec « Ouverte », compteurs « 2 ouvertes sur 2 notées » et parcours mis à jour, message de confirmation (rec-3).
2. La lever : POST reserves/1000/lever/ au premier toucher, sans confirmation ni annulation ; « Levée », « 1 ouverte sur 2 » ; message d'ajout resté affiché (T2-4).
3. Lancer la signature : fenêtre « Émettre » (jargon, T2-2) → POST actes/34/emettre/ → fenêtre « Faire signer » (nom prérempli, lieu, zone 470×160, « Enregistrer » grisé tant que vide) → tracé → POST actes/34/signer/ → toast « Signature enregistrée », temps 4 « Fait · Signée », zone vide toujours montrée (T2-1). Avec la réponse brute de l'outil ({ok:true}), l'écran dit « l'acte est émis, mais le serveur ne l'ouvre pas encore à la signature : voyez l'onglet Contrats » : à vérifier sur serveur réel.

Ce qui empêcherait FIDÈLE :
1. « Vérifié ensemble » et « Remis au client » parlent la langue du technicien, sans coches ni photo.
2. La signature passe par deux fenêtres au lieu de la zone en place, et l'état « signé » montre encore une zone vide.
3. Bandeau (référence interne), Photo/Dicter, promesse d'après signature : toujours absents.
