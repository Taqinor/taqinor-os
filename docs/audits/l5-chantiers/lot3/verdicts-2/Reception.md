# Réception — verdict du tour 2

Tête `1c6d99e04c`, base neuve, jour du semis jeudi 24/12/2026. Chantier jugé : 75 (Chraibi). Comparés : 73 Usine Atlas, 76 Villa Tazi, 77 École Al Manar.
Maquette `maquettes/captures/Reception.png` : 1180×820 (et non 1440×900). Mesures prises à 1180×820, écran revu à 1440×900.
Partie 1 écrite AVANT d'ouvrir le verdict du tour 1.

## 1. Verdict : PROCHE

La structure, les colonnes, l'en-tête, les 4 étapes et la zone de signature sont ceux de la maquette. Il reste des textes, un bouton et un état différents, et trois défauts qui touchent la signature du client.

Identiques (réel = maquette, px) : en-tête 1148×56 à 16/16 ; étapes 752×92 à 16/88 ; colonne droite 380×716 à 784/88 ; carte de réserve h 108, vignette 80×80 ; champs h 48 ; zone de signature 340×96 ; bouton principal 340×56, fond #e2b54a.

### Écarts à la maquette
Types : (a) forme ou texte, (b) donnée semée, (c) clé non servie, (d) décision de Reda.

| n° | type | réel | maquette | où |
|---|---|---|---|---|
| E1 | b | bloc « Ce que nous avons vérifié ensemble » vide, h 113,6 | 6 lignes vertes, h 240, « 6 sur 6 · fini à 11:52 » | haut gauche ; décale « Réserves » à y 325,6 au lieu de 452 |
| E2 | b | étape active = 1 ; étape 2 grise « 2 ouvertes » ; pas de pastille « en cours » | étape active = 2 « En cours · 1 notée » | étapes, titre Réserves |
| E3 | a | « Une réserve n'empêche pas de signer. » | la même, puis « Le client est prévenu quand elle est levée. » | sous « Réserves » |
| E4 | a | deux boutons « Lever » 71×48 et « Retirer » 79×48 (souligné) ; aucun « Modifier » | un bouton « Modifier » 88×48 | cartes de réserve |
| E5 | a | « Ajouter » 83×48 | « Dicter » | ligne d'ajout |
| E6 | a | lignes h 44 | h 48 (−4) | « Remis au client » |
| E7 | a/c | 8 pièces ; en plus : fiches techniques, certificat IEC 62446-1, dossier loi 82-21 ; absents : « Notice simple d'utilisation », « Numéros de série · 15 sur 15 relevés » | 7 pièces | « Remis au client » |
| E8 | a | « manque · facu… » coupé, libellé sur 2 lignes (h 51) | aucun texte coupé | « Fiches techniques des équipements » |
| E9 | a | cases dessinées, non cliquables (`aria-hidden`, clic sans effet) | vraies cases à cocher | « Remis au client » |
| E10 | a | carte « Identifiants » h 62, sans bouton | h 90, bouton « Créer maintenant » | sous la liste |
| E11 | a | liste dans une zone défilante de 376,5 px : la carte « Identifiants » est coupée après ~24 px et « Générer le pack de remise » (y 524,6) est invisible, sans indice de défilement. À 1440×900 ce bouton est encore coupé (~35 px sur 48) | tout est visible | colonne droite |
| E12 | a | signature à y 509,5, fond #f5f4f0 | y 554 (−44,5), fond #fbfaf7 | colonne droite |
| E13 | a | bouton principal à y 617,5 | y 661 (−43,5) | colonne droite |
| E14 | a | 13 px, « Deux temps : le procès-verbal… Reste à régler sur la vente : 24 300 DH · à facturer : Solde. » + lien « Aperçu du procès-verbal (PDF) » | 14 px, « Après la signature : le client reçoit son dossier par WhatsApp, ses garanties démarrent, le solde de 24 300 DH est à facturer. » | bas droite |
| E15 | b | « Omar Chraibi » ; vignettes photo vides ; garanties « à renseigner » | « Villa Chraibi », « M. Omar Chraibi », photos, années de garantie | plusieurs |
| E16 | a | « pose le mercredi 16 déc. » et « 1 onduleur » | « mercredi 23 déc. » (jour de la réception) | sous-titre |
| E17 | b | pastille « 2 à envoyer » absente (rien en attente) | présente | en-tête |

Atteindre l'état de la maquette pour E1 et E2 demande de saisir la fiche de recette (fiche > Jalons > « Ouvrir la fiche de recette »). Cette écriture n'est pas dans ma liste permise : le bloc à 6 lignes n'est donc PAS jugé.
Je n'ai trouvé aucune décision nommée pour E3, E4, E5, E9, E10, E14 dans ce que j'ai lu ; s'il en existe une, l'écart passe en (d).

### Défauts, par gravité

**Majeurs**
- **G1. Le procès-verbal n'imprime pas les réserves.** 75 a 2 réserves ouvertes ; « Aperçu du procès-verbal (PDF) » rend un encadré RÉSERVES vide (4 lignes pointillées), et le texte dit : « Si aucune case n'est cochée, la signature vaut réception sans réserve. » Attendu : les deux réserves et leur délai. C'est l'aperçu du PROJET ; ce que donne « Continuer » n'est pas vérifié (interdit). `Reception-pv-projet-p1.png`
- **G2. Montants contradictoires sur le PV montré au client.** Même page : « Livraison du matériel 48 600 DH · À régler », « Solde 8 100 DH · 10 % · À venir », et « Solde à régler à la réception 24 300 DH ». Le serveur dit 56 700 réglés sur 81 000, solde 30 % = 24 300 : le reste (24 300) est juste, l'échéancier imprimé (30/60/10, 56 700 non réglés) ne l'est pas. Part du semis dans la cause : à vérifier. `Reception-pv-projet-p2.png`
- **G3. Un chantier déjà réceptionné se présente comme à réceptionner** (76 et 77, Directeur et Responsable). Statut « Réceptionné », mais « 1 Vérifier ensemble : En cours », « 4 Signature : À faire avec le client », bouton doré actif, et le dialogue « 1 sur 2 » s'ouvre sans rien signaler. Aucune mention « déjà réceptionné ». Le semis n'a pas de PV signé (`signature` nul) : l'écran devrait dire « réceptionné, sans PV signé ». `Reception-rev_directeur-76.png`, `-77.png`, `Reception-76-deja-receptionne-signer.png`

**Moyens**
- **G4.** Une réserve ajoutée ici n'a ni responsable ni date, et rien ne permet de les ajouter ensuite (pas de « Modifier ») : la carte dit seulement « Ouverte ». `Reception-ajout-fait.png`
- **G5.** Le dialogue de signature ne rappelle ni les 2 réserves ouvertes, ni les 7 documents manquants, ni l'absence d'essai. `Reception-geste-faire-signer.png`
- **G6.** « Générer le pack de remise » est caché ou coupé (E11).
- **G7.** Le compteur trompe : « Non concerné » compte pour 1 remis ; sur 73 et 77 « 1 sur 16 · 15 manquent », surtout des pièces « facultatif » ; l'onglet Jalons du même chantier 75 dit « 1/6 pièce(s) ». `Reception-jalons.png`

**Mineurs**
- **G8.** « Aucune autre réserve » : la colonne droite s'allume mais l'étape 1 reste allumée aussi, et l'étape 2 ne passe pas à « Fait ». `Reception-geste-aucune-autre.png`
- **G9.** « Ouvrir la fiche du chantier » n'ouvre pas l'onglet Jalons que le texte indique ; il faut un clic de plus. `Reception-geste-fiche.png`
- **G10.** Réserves « Fait · aucune » en vert sur un chantier « En cours » (73) où rien n'a été revu ; même chose sur 76.
- **G11.** Le journal range la réserve ajoutée ici sous « (Recette) », les autres sous « (Réception) ».
- **G12.** « Tout est enregistré sur la tablette » s'affiche aussi sur un ordinateur.

### Ce qui marche et ne doit pas casser
- Bouton « Faire signer la réception » entier à l'écran : y 617,5–673,5 à 1180×820 ; ~697–753 à 1440×900 ; aussi sur 73 et 77.
- Réserve ajoutée : confirmation, compteur 2 → 3, tient au rechargement. Retrait : motif obligatoire (refus clair s'il est vide), compteur revenu à 2, « 1 retirée » s'ouvre et montre date, auteur, motif ; rien n'est effacé. `Reception-retrait-fait.png`, `Reception-geste-retirees.png`
- « Signer ici » et « Faire signer » ouvrent le même dialogue en 2 temps ; annulé, rien n'est parti.
- Aucun 4xx/5xx ni erreur console sur ces gestes (Responsable).
- Technicien (73) : bande qui explique pourquoi la réception est impossible, signature et bouton grisés.

### Montants et droits
- Technicien : aucun montant ni prix d'achat, à l'écran, dans son PDF d'aperçu ou dans les réponses du serveur captées (`prix_ttc`, `regle_ttc`, `reste_ttc` = null). Lecture des réserves : 200 et liste vide sur 73, donc « aucune » repose sur une vraie lecture ; lecture refusée sur 68, 69, 70 et l'écran le dit (partie 2, ligne G2). 75 et 76 : 404 « introuvable ou vous n'y avez pas accès » (pas son équipe).
- Commercial, 75 : 404, même page.
- Le coût (`cout`) n'est servi qu'au Directeur, et n'est pas affiché.

### Données changées
75 : UNE réserve « ESSAI RELECTEUR T2 à retirer » (id 4) ajoutée puis retirée, motif « essai du relecteur ». Restent 2 lignes au fil et « 1 retirée ». Rien d'autre.

### Non vérifié
Bloc à 6 vérifications ; étape 2 active ; « 2 à envoyer » et hors ligne ; « Continuer », la signature et l'après-signature ; « Générer le pack de remise » (écrit) ; envoi d'une photo ; « Lever » confirmé ; Directeur avant « Installé » : « Continuer » puis le refus (G3 du tour 1, le geste demande l'émission du PV) ; Technicien avec une réserve non vide ; affichage du PDF dans un vrai navigateur (ici il se télécharge).

## 2. Sort des écarts du tour 1
Partie écrite APRÈS lecture de `verdicts-1/Reception.md`. Chantiers 68, 69, 70 et 73 rejoués à 1180×820 pour cette partie, écritures bloquées. Seule retouche de la partie 1 : la lecture refusée au Technicien, que j'avais crue non reproductible, l'est sur 68, 69 et 70.

| tour 1 | sort | preuve |
|---|---|---|
| 1 bande bleutée de 40 px | RÉGLÉ | page de 820, colonne droite finie à y 804 ; pas de bande à 1440×900. `Reception-reel.png`, `Reception-reel-1440.png` |
| 2 bas de page inatteignable (69, Directeur) | RÉGLÉ | « Aucune autre réserve » y 736–784, lien PDF y 744–788, page 820. `Reception-1180-rev_directeur-69.png` |
| 3 « Remis au client » : lignes | PARTIEL | tiroir supprimé, toutes les pièces listées ; manquent « Notice simple » et « Numéros de série » (c) ; h 44 contre 48 ; un statut coupé (E6 à E8) |
| 4 « 1 sur 6 » sans case cochée | RÉGLÉ | la pièce comptée est visible et cochée sur 75 ; à 1180×820 elle passe sous le défilement quand un bandeau s'affiche (68, 69) |
| 5 « Créer maintenant » absent | NON FAIT | carte de 62 px, même texte (E10) ; la carte est en plus coupée à 1180×820 |
| 6 date de pose sans étiquette | RÉGLÉ | « pose le mercredi 16 déc. » ; la date de réception reste absente (c) |
| 7 « Lever / Retirer », « Ajouter », carte de 97 px | PARTIEL | carte à 108 px, comme la maquette ; boutons inchangés (E4, E5) |
| 8 note sous le bouton | NON FAIT | 13 px, même message (E14) |
| mineur « · 1 onduleur » | NON FAIT | toujours là (E16) |
| G1 bouton de signature poussé hors écran | RÉGLÉ | visible sur 68, 69, 70, 73, 75 à 1180×820 et sur 75, 76, 77 à 1440×900. Contrepartie : la liste défile sans indice et cache « Générer le pack de remise » (E11) |
| G2 Technicien : « Fait · aucune » malgré un refus | RÉGLÉ | 68, 69, 70 : `reserves/` et `reception/` 404, l'écran dit « non disponibles » et « Les réserves de ce chantier ne sont pas disponibles pour votre compte : rien n'est affirmé ici. Demandez-les au bureau. » `Reception-1180-rev_technicien-68.png`, `-69`, `-70`. Mineur : cette phrase est collée au titre |
| G3 refus après « Annuler » hors fenêtre (Directeur, 69) | NON VÉRIFIÉ | le geste demande l'émission du PV, non joué ; la cause (page plus haute que la fenêtre) a disparu |
| G4 la fiche ne s'ouvre pas sur Jalons | NON FAIT | bouton renommé, même arrivée, un clic de plus (G9) |
| G5 « Aucune autre réserve » sans effet visible | PARTIEL | texte changé et colonne droite entourée ; étape 2 toujours « 2 ouvertes », deux blocs allumés (G8) |
| G6 autorisation du Directeur dans un pavé rouge | NON FAIT | même pavé (fond rgb 194,65,12) au-dessus d'un bouton actif. `Reception-1180-rev_directeur-69.png` |
| G7 « Brouillon — le PDF porte la mention PROJET » (Technicien) | NON FAIT | encore sur 68, 69, 70 |

Compte : 6 RÉGLÉ, 3 PARTIEL, 6 NON FAIT, 0 RÉGRESSION, 1 NON VÉRIFIÉ.
76 et 77 « Réceptionné » : le tour 1 les classait en donnée semée. Je les compte en défaut (G3 de la partie 1) : même sans PV signé, l'écran ne dit pas que le chantier est réceptionné.
