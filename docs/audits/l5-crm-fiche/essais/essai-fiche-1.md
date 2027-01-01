# Essai 1 de la FICHE — code servi e5c944ffd — 01/01/2027

**Fenêtre valable : tout ce qui suit a été relevé AVANT 19:04:03 UTC** (dernière capture `8-cree.png`, 19:04:03 UTC).
Après : tunnel tombé (connexion refusée), rouvert à 19:06:19 UTC, l'ERP n'a jamais répondu à une connexion. `8-p3.json` et `2-p4.json` (19:06) ne contiennent que cette erreur : **à ignorer**.
**Essai interrompu** (autre code relivré à 19:08 UTC) : il n'est pas complet, voir « Non joué ».

Captures : `C:/dev/taqinor-pile-revue/preuves-crm-fiche/essai-fiche-1/`. Suffixe `-c` clair, `-s` sombre.
Leads d'essai, **gardés pour le rejeu** : **2679** (creux), **2680** (moyen), **2681** (pro), **2682** (créé à l'écran, nom seul). Les leads 543 et 1 autre ont été ouverts en lecture seule. 2680 a été modifié (adresse, ville, facture 1 975, toiture, 2 notes, 1 appel) ; étape revenue à Nouveau.

Deux façons d'ouvrir la fiche, deux écrans différents :
- **adresse directe** `/crm/leads/<id>` : fiche encastrée dans la page, sous l'en-tête de l'ERP et une bande vide avec une étoile ;
- **depuis la liste** : fenêtre par-dessus la liste, nettement plus proche de la maquette, avec « 10 sur 1886 » et ses flèches.
Les mesures de la maquette ci-dessous comparent surtout l'adresse directe (3 leads, 3 tailles) ; la fiche ouverte depuis la liste n'a été vue qu'en clair, à 1440 et 390, sur un lead chacune.

## 1. Fidélité à la maquette
La maquette n'a pas de thème sombre : le sombre est jugé au point 2 seulement.

| Zone | Ordinateur | Téléphone 390 | Ce qui diffère (maquette → écran) | Capture |
|---|---|---|---|---|
| Bandeau du haut | PROCHE depuis la liste, ÉLOIGNÉ en adresse directe | ÉLOIGNÉ | pas de retour « ← », une croix à la place ; « 12 sur 163 » présent depuis la liste, absent en adresse directe ; 16,16 1408×56 → 288,157 1104×56 en direct ; téléphone : carte fixe de ~180 px, ligne d'infos sur 3 lignes, point « · » orphelin en bout de ligne, pas de « ‹ Leads » | `maq-1440`, `7-ret-bureau-fiche`, `f-pro-1440-c`, `7-ret-tel-fiche`, `6-pouce-apres` |
| Rail (Ma file / Leads / Cockpit / Devis) | ABSENT | sans objet | menu de l'ERP de 240 px à la place (adresse directe) ; caché derrière la fenêtre depuis la liste | `f-pro-1440-c`, `maq-1440` |
| Prochaine action | PROCHE | PROCHE | couleurs, polices, bouton doré 142×52 conformes ; 2e rangée de boutons 32 → 44 px ; titre « Message d'identité » mais le bouton doré est « Appeler » ; téléphone en direct : sous le pli à l'arrivée (visible depuis la liste) | `f-pro-1440-c`, `7-defil-c1` |
| Chiffres du dossier | PROCHE | ÉLOIGNÉ | téléphone : « Devis » tombe seul sur une 2e ligne avec une barre verticale orpheline (1 lead) ou désaligné de 8 px (autre lead) ; sans facture « En calcul » à l'ordinateur, « Aucun » au téléphone | `6-pouce-apres`, `7-ret-tel-fiche`, `f-creux-1440-c`, `f-creux-390-c` |
| Étapes en cinq barres | PROCHE | PROCHE | cinq barres + Froid en pointillé conformes ; « Froid » en gras foncé au lieu de gris ; menu : pastilles de couleur au lieu des mini-barres, pas de titre à l'ordinateur ; feuille du bas : pastilles, pas de séparateurs, croix au lieu de « Fermer » | `4-menu`, `maq-1440-etape`, `7-etape-c`, `maq-390-etape` |
| Note | PROCHE | PROCHE | en direct, texte d'invite coupé « Ctrl + Entrée p » (entier depuis la liste) ; « ? » en plus ; « Dernière note » porte une épingle alors que rien n'est épinglé | `f-pro-1440-c`, `7-ret-bureau-fiche` |
| Champs (Énergie, reste de la fiche) | PROCHE fermé, ÉLOIGNÉ ouvert | PROCHE fermé | fermé : « Chauffe-eau électrique » passe sur 2 lignes ; à 1366 « Facture d'hiver18 500 » collés ; ouvert : ancien formulaire (détail dans les défauts) | `f-pro-1366-c`, `g-pro-d1-c`, `7-defil-c6` |
| Historique | PROCHE | PROCHE | fil 800×570 → 588×375 en direct ; à 1366 une seule ligne visible ; « Ajouter un point de contact » orphelin sous le fil | `f-pro-1440-c`, `f-pro-1366-c`, `7-defil-c2` |
| Onglets du fil | PROCHE | PROCHE | téléphone : « Tout le détail » tombe seul sur une 2e ligne | `7-defil-c2`, `7-ret-tel-fiche` |
| Barre du pouce | sans objet | ÉLOIGNÉ | ordre Note / WhatsApp / Appeler doré → Appeler / WhatsApp / Note ; aucun bouton doré ; émojis en guise d'icônes ; en direct, ~78 px vides dessous | `maq-390`, `6-pouce-apres`, `7-ret-tel-fiche` |

Aucune zone n'est déclarée FIDÈLE.

## 2 à 11. Fonctionnement

| Point | Lead · taille · thème | Verdict | Mesure | Capture |
|---|---|---|---|---|
| 2 Sombre, écran principal | 2679-2681 · 3 tailles | OK | rien d'illisible vu sur l'écran fermé ; trait blanc vif sous l'étoile | `f-pro-1440-s`, `f-moyen-390-s`, `g-pro-d4-s` |
| 2 Sombre, groupes ouverts | 2680, 2681 · 1440 | À VÉRIFIER | carte « Relance » mesurée en blanc avec texte quasi blanc (1,18:1) ; aucune capture ne la montre | mesures seulement |
| 2 Pastille du nombre de devis | — | NON JOUÉ | aucun lead avec devis ouvert | — |
| 3 Texte, nombre, liste | 2680 · 1440 · clair | OK | « Modifié » à 5 ms ; envoi en quittant le champ 25-53 ms ; enregistré à 433 / 479 ms ; liste : envoi 1,55 s, enregistré 2,02 s ; valeurs gardées au rechargement | `3-enr.json` |
| 3 Nom vide | 2680 · 1440 · clair | OK | « Nom requis » sous le champ ; un autre champ s'enregistre (200) ; l'état reste « Non enregistré » | `3-nom-vide-autre` |
| 3 Deux onglets | 2680 · 1440 · clair | OK avec défaut | 409, les deux valeurs montrées, « Garder la mienne / Prendre la sienne », rien de perdu ; un second message dit le contraire | `3-conflit-meme` |
| 4 Étape + Annuler | 2680 · 1440 · clair | OK | 200, retour à Nouveau confirmé côté serveur ; un clic sur une barre ouvre le menu, ne déplace pas | `4-menu`, `4-contacte` |
| 4 Froid sans raison | 2680 · 1440 · clair | PARTIEL (une passe) | bouton grisé, rien d'envoyé, mais aucun message sous le champ | `4-froidSans` |
| 4 Signé | 2680 (sans devis) · 1440 · clair | PARTIEL | refusé : « n'a aucun devis… L'étape ne sera pas modifiée » ; la confirmation avec devis n'est pas jouée | `4-signe` |
| 4 Feuille du bas | 2680, 2681 · 390 · clair et sombre | OK | 390×470, lisible dans les deux thèmes | `7-etape-c`, `7-etape-s` |
| 5 Note, épingle, filtres, journal d'appel | 2680 · 1440 · clair | OK | note arabe de droite à gauche dans le fil (mais le champ de saisie reste à gauche) ; 12 événements automatiques en une ligne ; « Non joint » → « Appel sans réponse » | `5-saisie`, `7-note`, `5-appel`, `5-journal2` |
| 6 WhatsApp, ordinateur | 2680 · 1440 · clair | PARTIEL | 1 onglet, 1 seule ligne (16 → 17), mais « WhatsApp ouvert — touche « Message d'identité »… » au lieu de « Discussion ouverte » | `6-wa`, `6-wa.json` |
| 6 WhatsApp, barre du pouce | 2680 puis 2681 · 390 · clair | **ÉCHEC (2 passes)** | wa.me ouvert, aucun envoi au serveur ; historique 4 → 4 sur 2681 | `6-pouce-apres`, `7-ret.json`, `8-p2.json` |
| 7 Cibles < 44 px | 390 · clair | PARTIEL | 7 fiche fermée (étoile, note, dictée, « ? », pièce jointe, Journal d'appel, Noter) ; 39 tout ouvert | `7-tel.json` |
| 7 Clavier ouvert | 2680 puis 2681 · 390 · clair | **ÉCHEC (2 passes)** | 24 px de fiche visibles (316 → 340) pour un champ de 40 px ; clavier simulé en réduisant la hauteur (480 puis 500), pas un vrai téléphone ; fiche ouverte en adresse directe | `7-clavier-lf-adresse`, `7-clavier-passe2` |
| 7 Retour à la liste | 390 et 1440 · clair | OK | même ligne à la même hauteur (432 → 432, 509 → 509), filtres gardés | `7-ret.json` |
| 8 Création | 2682 · 1440 · clair | À CONFIRMER (une passe) | par « + Nouveau lead » : nom vide refusé ; **nom seul accepté (201)** sans moyen de contact ; la fiche ne s'ouvre pas, retour à la liste | `8-vide`, `8-cree`, `8-p2.json` |
| 9 Vitesse | 1440 · clair | RELEVÉ | 5,7 / 6,4 / 6,8 s jusqu'au contenu ; **2** `GET leads/<id>/` par ouverture ; ~47 appels | `vue.json` |
| 10 Liste | 1440 et 390 · clair | PARTIEL | ouverture 28,9 s / 43,8 s ; fiches masquées chiffrées (642 / 945) ; déplacement en masse et 12 lignes à 1366 non joués | `10-liste-bureau`, `10-liste-tel` |
| 11 Console, réseau | toutes les ouvertures | OK | aucun 4xx/5xx hors le 409 voulu ; un seul avertissement de console (`HydrateFallback`) | `reseau-console.jsonl`, `3-enr.json` |

## Défauts, du plus gênant au moins gênant
1. Téléphone, barre du pouce : « WhatsApp » ouvre la discussion sans rien écrire dans l'historique ; l'échange est perdu pour l'équipe. `6-pouce-apres`
2. Téléphone, clavier ouvert (simulé, adresse directe) : le champ qu'on remplit est caché entre la carte d'identité fixe et la barre du pouce, 24 px visibles. `7-clavier-passe2`
3. Chiffre périmé : facture passée de 1 150 à 1 975, fiche rechargée, elle affiche encore 5,72 kWc / 8 panneaux, puis plus tard 9,29 kWc / 13 panneaux, sans dire qu'un calcul est en cours. `3-nom-vide-autre`, `3-conflit-meme`
4. Création : un lead sans aucun moyen de contact est accepté, et sa fiche ne s'ouvre pas (une passe). `8-cree`
5. Conflit entre deux onglets : le bon message (« Garder la mienne / Prendre la sienne ») est doublé d'un autre qui demande de recharger, et d'un « Réessayer ». `3-conflit-meme`
6. Téléphone, adresse directe : en-tête ERP + bande vide de l'étoile + carte d'identité fixe ne laissent que 335 px sur 844 à faire défiler ; la prochaine action est sous le pli. `6-pouce-apres`
7. Barre du pouce : ordre inversé, pas de bouton Appeler doré, émojis. `6-pouce-apres`, `maq-390`
8. Groupes ouverts : ancien formulaire, libellés collés au champ du dessus ou posés sur le cadre, champs d'une même rangée décalés, valeurs brutes « 212600997103 », « 2.00 », « 18500.00 ». `g-pro-d1-c`, `g-pro-d3-s`, `g-moyen-d2-s`
9. Prochaine action en double : les mêmes boutons Appeler / WhatsApp / Reporter / Sauter / Fait, et un second historique, reviennent dans « Origine et suivi ». `g-pro-d4-s`
10. Lead pro : « Énergie 5 sur 5 » à côté de « Il manque pour finir le devis : Jours et heures d'ouverture… ». `f-pro-1440-c`
11. Lenteur : 5,5 à 6,8 s avant le premier contenu utile, la fiche du lead demandée deux fois. `vue.json`
12. Adresse directe : bande vide de ~89 px avec une étoile seule, pas de « N sur M », bas de page coupé net ; à 1366 une seule ligne du fil visible. `f-pro-1366-c`
13. « Puissance, avec batterie » alors que le souhait de batterie est vide. `f-moyen-1366-s`
14. WhatsApp ordinateur : texte d'historique différent de « Discussion ouverte ». `6-wa.json`
15. Froid sans raison : bouton grisé sans dire pourquoi. `4-froidSans`
16. Nom vide puis un autre champ enregistré : l'état reste « Non enregistré » ; le bandeau d'erreur décale la page de ~80 px. `3-nom-vide-autre`
17. Menu d'étape : pastilles de couleur au lieu des mini-barres, étape actuelle grisée au lieu de grasse. `4-menu`, `7-etape-c`
18. « 8 postes sans prix — à régler par l'administrateur » affiché à l'administrateur lui-même. `g-pro-d3-s`
19. Sept cibles sous 44 px au téléphone, dont « ? » à 24 px et Dicter à 32 px. `7-tel.json`
20. Téléphone : « Devis » et « Tout le détail » tombent seuls sur une 2e ligne. `6-pouce-apres`, `7-defil-c2`
21. Formulaire de création complet (7 onglets) : libellés collés, boutons au ras du bord. `8-vide`

## À vérifier (mesuré ou aperçu, non prouvé par une capture)
- Sombre, « Origine et suivi » ouvert : carte « Relance » blanche, texte à 1,18:1 ; « 1 activité(s) ouverte(s) » 2,43:1 ; « champs manquants » 3,14:1 ; textes d'aide 3,86:1.
- Clair, groupes ouverts : « cliquez pour choisir » 1,79:1 ; « Forme normalisée » 2,56:1 ; échéance 2,56:1.
- Lead creux : « WhatsApp au même numéro » affiché alors que rien n'a été saisi.

## Non joué et pourquoi
Arrêt demandé, l'ERP d'essai sert un autre code depuis 19:08 UTC :
- « Saisie express » (menu « … » de la liste) : nom + un contact exigés, ouverture de la fiche, numéro connu → « Ouvrir ».
- Seconde passe de la création et de Froid sans raison.
- Liste : déplacement en masse + « Annuler », 12 lignes à 1366.
- Pastille du nombre de devis en sombre ; « Signé » sur un lead qui a un devis.
- Fiche ouverte depuis la liste : 1366, sombre, et clavier ouvert.
- Vrai clavier de téléphone : non simulable ici.

À ne pas casser : enregistrement à la sortie du champ, conflit sans perte, Annuler de l'étape, retour à la liste au même endroit, panneau « Prochaine action ».
