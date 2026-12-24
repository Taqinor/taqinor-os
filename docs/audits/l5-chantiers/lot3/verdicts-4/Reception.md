# Tour 4 : « Réception » (réception du chantier avec le client ; 390 x 844 puis 1440 x 900, maquette 1180 x 820)

Pile chl5 (tête annoncée ae2cef46ef), le 24/12/2026. Profils : rev_responsable, rev_directeur, rev_technicien. Chantiers 75, 77, et 73 (le seul du technicien).
Captures : `lot3/preuve-4/Reception-*.png`. Rien n'a été signé ni émis.

## Verdict : PROCHE

La forme est celle de la maquette : à 1180, en-tête, frise des temps, carte Réserves, volet de droite et boutons tombent à 1 ou 2 px près, sauf le bloc signature (48 px plus haut).
Ce qui empêche FIDÈLE : le procès-verbal que le client signe se contredit sur ce qu'il doit et promet un délai qu'il n'écrit pas ; la réserve notée ici n'a ni délai ni responsable ; le « Tout est enregistré » reste affiché quand l'enregistrement vient d'échouer.

## Ce qui sépare de FIDÈLE

### Majeurs
- **RC4-1. Le PV du chantier 75 annonce deux sommes dues différentes.** Fermable par le code.
  Geste : `/chantiers/reception?id=75`, « Aperçu du procès-verbal (PDF) », page 2. La frise dit : Acompte 24 300 (30 %) réglé le 4 décembre, Livraison 48 600 (60 %) « À régler », Solde 8 100 (10 %) « À venir », soit 56 700 DH non payés. Juste dessous, l'encadré et l'article 2 disent 24 300 DH dus. L'écran dit 24 300 DH, et le serveur (`argent/`) dit vendu 81 000, encaissé 56 700, solde de 30 %.
  Attendu : une seule histoire de paiements. Sur le 77, tout concorde (133 000 = 114 000 + 19 000). Je n'ai pas établi si l'écart vient de l'échéancier semé du contrat ; dans les deux cas le document ne doit pas sortir contradictoire.
  Preuve : `Reception-pv75-avant-p2.png`, `Reception-pv77-p2.png`.
- **RC4-2. Le PV s'engage à lever les réserves « dans le délai indiqué », et aucun délai n'y est indiqué.** Fermable par le code.
  Page 1 : « Goulotte du garage à refixer (signalée le 24/12/2026) », rien d'autre. L'article 1 répète « dans le délai indiqué ». L'écran, lui, connaît la date et le responsable (« Équipe Karim, à lever avant le 28 déc. »). Preuve : `Reception-pv75-avant-p1.png`.
- **RC4-3. Une réserve notée sur cet écran n'a ni délai ni responsable, et ne peut pas être complétée.** Fermable par le code.
  Geste : réserve d'essai ajoutée sur le 75. Le formulaire ne demande que le texte et la photo ; le serveur enregistre une échéance nulle et un responsable vide ; la carte ne dit que « Ouverte ». « Modifier » de la maquette n'existe pas (à la place : « Lever » et « Retirer »). C'est l'usage principal de l'écran, devant le client.
  Preuve : `Reception-ajoutee-1180.png`, `Reception-pv75-avec-essai-p1.png`.
- **RC4-4. Sans réseau, l'en-tête dit toujours « Tout est enregistré sur la tablette » alors que la réserve vient d'être refusée.** Fermable par le code.
  Geste : 390, réseau coupé, texte tapé, « Ajouter ». « Connexion perdue » puis « Action impossible pour le moment. Réessayez. » ; la coche verte reste. Le texte reste dans le champ (bien), mais aucune file ne le garde visiblement. La maquette montre « 2 à envoyer ».
  Preuve : `Reception-hors-ligne-390.png`, `Reception-hors-ligne-bas-390.png`.

### Moyens
- **RC4-5. Les cases « Remis au client aujourd'hui » ne se cochent pas et ne disent pas pourquoi.** Demande une décision de Reda (cocher à la main, ou case qui suit le dossier) ; dans le second cas, enlever le dessin de case ou dire où régler la pièce est fermable par le code.
  Clic sur « Garantie des panneaux » puis « Schéma » : rien, aucun envoi, aucun mot. Dans la maquette ce sont de vraies cases. Preuve : `Reception-g-cocher.png`, `Reception-g-cocher-schema.png`.
- **RC4-6. « 0 sur 3 · 3 manquent » au-dessus de cinq lignes non faites.** Fermable par le code. La liste montre trois « à renseigner » et deux « manque » : les trois garanties comptent pour une pièce sans que rien ne le dise. Preuve : `Reception-responsable-75-1440.png`.
- **RC4-7. La liste des documents est coupée au milieu d'une ligne.** Fermable par le code. 1180 : 4 lignes sur 7, « Fiches techniques » tranchée ; 1440 : 6 sur 7 (75), 5 sur 15 (77), et le technicien voit « Certificat de recette » tranché. Rien n'annonce la suite, à part une ombre. Dans la maquette, les 6 lignes tiennent. Cause mesurée : le bouton « Générer le pack de remise » et le texte plus long remontent la signature de 48 px (505 au lieu de 553 ; bouton doré 613 au lieu de 661).
- **RC4-8. « Identifiants de l'application · à créer avec le client » : pas de bouton « Créer maintenant ».** Demande une décision de Reda (aucune décision nommée trouvée). L'écran nomme une tâche sans donner le geste.
- **RC4-9. Aucun essai : l'écran envoie à « l'onglet Jalons », le bouton ouvre la fiche sur un autre onglet.** Fermable par le code. Preuve : `Reception-fiche-ouverte.png` (`/chantiers?id=75`).
- **RC4-10. À 390, « à droite » désigne ce qui est dessous.** Fermable par le code. « Passez aux documents remis, à droite », puis « la suite est à droite, les documents remis puis la signature ». Preuve : `Reception-retiree-clic-390.png`, `Reception-aucune-390.png`.
- **RC4-11. À 390, des mots sont coupés, dont le statut.** Fermable par le code. « faculta… », « non concer… », « Garantie non renseignée : Panneau mono 550W, Onduleur… », « Ajouter une réserve : ce », et « En cours · 0 sur 3 · 3 … » (aussi coupé à 1180). Preuve : `Reception-aucune-390.png`, `Reception-signer-390.png`, `Reception-g-aucune-autre.png`.
- **RC4-12. À 390, chaque réserve prend environ 300 px.** Fermable par le code. Photo, texte, « Lever » et « Retirer » empilés, moitié droite vide ; « Ajouter » seul sur sa ligne. Page de 2 357 px (75) et 2 584 px (77).
- **RC4-13. Le PV fait dire au client ce que l'écran dément.** Demande une décision de Reda (texte du PV). « Les notices et les fiches techniques sont remises au Client ce jour » (article 1), alors que l'écran dit 0 pièce remise sur 3 ; « votre installation fonctionne » à côté de « Mise en service : Date à porter ». Preuve : `Reception-pv75-avant-p1.png`, `-p2.png`.

### Forme et textes (fermables par le code)
- « Dicter » de la maquette remplacé par « Ajouter » : aucune décision nommée trouvée (demande une décision de Reda : dictée abandonnée ou non).
- La phrase de la maquette « Le client est prévenu quand elle est levée » a disparu.
- « Réserve notée… Elle s'affiche dans la liste ci-dessus » est apparu pendant que la liste et le compte disaient encore 2 (`Reception-ajoutee-390.png`) ; juste après rechargement tout est bon.
- Technicien : « Version sans montant · » finit par un point orphelin à 390.
- En-tête à 390 : la coche verte est collée au bord (x = 22, titre à x = 97).
- Rayon des boutons 11 px au lieu de 12.

## Contrôles demandés
| Contrôle | Résultat | Preuve |
|---|---|---|
| L'aperçu du PV montre les réserves ouvertes et la case « avec réserves » | OUI, 75 (2) et 77 (1), case cochée | `pv75-avant-p1`, `pv77-p1` |
| Une réserve retirée n'y figure plus | OUI : 3 lignes avec l'essai, 2 après retrait | `pv75-avec-essai-p1`, `pv75-apres-retrait-p1` |
| Une réserve levée n'y figure plus | NON ESSAYÉ (je n'ai levé aucune réserve) | |
| Frise et encadré du PV = écran | 77 OUI ; 75 NON pour la frise (RC4-1), encadré OUI | `pv75-avant-p2` |
| Cartes à 390 sans débordement | OUI : largeur de page 390, 0 élément hors écran (73, 75, 77, et avec 3 réserves) | mesures 02 et 04 |
| Retirer laisse une trace, rien n'est effacé | OUI : « 1 retirée » ouvre la réserve barrée, date, auteur, motif ; deux lignes au journal | `retiree-clic-390` |
| Le Technicien ne voit aucun montant | OUI sur 73 : écran, JSON (montants nuls), `argent/` refusé (403), PDF sans « DH ». 75 et 77 refusés (404), écran et adresses directes | `technicien-73-1440` |
| Le délai de levée est dit | PARTIEL : à l'écran oui, dans le PV non (RC4-2), et jamais pour une réserve ajoutée ici (RC4-3) | |

## À ne pas casser
Les places de la maquette à 1180 ; les cartes qui ne débordent plus ; le retrait avec motif et sa trace ; le PV qui coche seul « avec réserves » ; le dialogue « 1 sur 2 » avant signature, qui liste ce qui manque ; le bandeau rouge du 77 (« réceptionné sans procès-verbal signé ») et celui du 73 (réception impossible avant « Installé ») ; la version sans montant du technicien ; le texte gardé dans le champ après un échec ; les quatre temps cliquables.

## Pas essayé
Signer, « Continuer » dans le dialogue de signature, émettre le PV ; lever une réserve ; envoyer une photo ; « Générer le pack de remise » (envoi bloqué) ; retirer sans motif ou après signature. L'écran avec des essais saisis n'a pas été vu : aucun chantier regardé n'en a, donc les 6 contrôles de la maquette sont à vérifier. « Aucune file ne le garde » : j'ai regardé l'écran et les clés du stockage local, pas la base du navigateur.

## Données changées
Chantier 75 : réserve « Essai relecteur tour 4 : trappe à refermer, à retirer » ajoutée puis retirée par rev_responsable. Il en reste la réserve barrée (« 1 retirée ») et deux lignes au journal, par conception.

# Partie 2 : sort des points précédents
Écrite après la partie 1, dont aucun classement n'a changé.

## Écarts du tour 3
| Tour 3 | Sort | Preuve au tour 4 |
|---|---|---|
| M1 le PV n'imprime pas les réserves | RÉGLÉ | 2 réserves imprimées et case cochée sur 75, 1 sur 77. Ce qui reste (responsable et date absents) est RC4-2 |
| M2 cartes illisibles à 390 | RÉGLÉ | texte sur toute la largeur, aucun recouvrement. Reste la hauteur, environ 300 px (RC4-12) |
| Y1 frise du PV contre solde | NON FAIT | mêmes chiffres sur 75 : 48 600 « À régler », 8 100 « À venir », encadré 24 300 (RC4-1). Je le classe majeur : le client le lit et le signe |
| Y2 équipe absente non dite ; réserve sans responsable ni date | PARTIEL | en-tête du 77 : « équipe : à renseigner » ; réserve ajoutée toujours « Ouverte » seul (RC4-3). Cas du technicien sur 69 non rejoué |
| Y3 compte des pièces | RÉGLÉ | « 0 sur 3 », les facultatives dites « hors compte ». Reste : 5 lignes non faites pour 3 comptées (RC4-6) |
| Y4 en-tête à 390 | RÉGLÉ | date, équipe et état d'enregistrement lisibles ; coche collée au bord |
| Y5 carte « Identifiants » cachée | PARTIEL | visible à 1180 et 1440 ; la liste au-dessus reste coupée, pas de « Créer maintenant » |
| Forme : signature 48 px trop haut | NON FAIT | 505 et 613 pour 553 et 661 |
| Forme : textes et boutons différents | NON FAIT | identiques au tour 3 |
| Forme : à 390, mots coupés et « à droite » | NON FAIT | RC4-10, RC4-11 |
| Forme : barre du temps 3 grise quand il est courant | NON FAIT | `Reception-g-aucune-autre.png` |
| Forme : « (Recette) » au journal | NON FAIT | lu au fil du 75 à 07:13 |
| Non vus au tour 3 | NOUVEAU | RC4-2, RC4-4 (hors réseau), RC4-13 |

## Les 25 points du tour 2
| Tour 2 | Sort | Preuve au tour 4 |
|---|---|---|
| E3 phrase « Le client est prévenu… » | NON FAIT | absente. À ne remettre que si l'avis part vraiment |
| E4 « Modifier » | NON FAIT | « Lever » et « Retirer » |
| E5 « Dicter » | NON FAIT | « Ajouter » |
| E6 lignes de 44 px | RÉGLÉ | 48 px mesurés |
| E7 pièces de la liste | NON FAIT | « Notice simple » et « Numéros de série » absents |
| E8 statut coupé | PARTIEL | entier à 1180 et 1440, coupé à 390 |
| E9 cases dessinées | NON FAIT | clic sans effet (RC4-5) |
| E10 « Créer maintenant » | NON FAIT | carte sans bouton (RC4-8) |
| E11 liste défilante | PARTIEL | ombre, « Identifiants » et « Générer le pack » visibles ; ligne tranchée (RC4-7) |
| E12 signature trop haute | NON FAIT | 505 pour 553 |
| E13 bouton doré trop haut | NON FAIT | 613 pour 661 |
| E14 note sous le bouton | NON FAIT | « Deux temps : … » |
| E16 « 1 onduleur », « pose le » | NON FAIT | même sous-titre (plus précis que la maquette : je le garderais) |
| G1 réserves au PV | RÉGLÉ | voir M1 |
| G2 montants contradictoires au PV | NON FAIT | voir Y1 |
| G3 77 présenté comme à réceptionner | RÉGLÉ | « Réceptionné sans PV » et bandeau (76 non rejoué) |
| G4 réserve sans responsable ni date | NON FAIT | RC4-3 |
| G5 rappel avant signature | RÉGLÉ | essais, 2 réserves, 3 pièces (`Reception-g-signer-dore.png`) |
| G6 pack caché | RÉGLÉ | bouton visible à 1180 (y 428) et 1440 |
| G7 compte trompeur | PARTIEL | facultatives sorties du compte ; garanties comptées pour une (RC4-6) |
| G8 après « Aucune autre réserve » | PARTIEL | un seul bloc entouré ; barre du temps 3 grise, étape 2 toujours « 2 ouvertes » |
| G9 la fiche n'ouvre pas Jalons | NON FAIT | RC4-9 |
| G10 « Fait · aucune » sur 73 | RÉGLÉ | « aucune notée », gris |
| G11 « (Recette) » | NON FAIT | fil du 75 |
| G12 « sur la tablette » sur ordinateur | NON FAIT | même texte à 1440 |

Compte : 6 RÉGLÉ, 4 PARTIEL, 15 NON FAIT, 0 RÉGRESSION. Des 16 non faits du tour 3, un seul est réglé (G1).

## Le plus court chemin vers FIDÈLE
Par le code : RC4-1, 2, 3, 4, 6, 7, 9, 10, 11, 12 et la barre du temps 3. À trancher par Reda : les cases (RC4-5), « Créer maintenant » (RC4-8), le texte du PV (RC4-13), « Dicter », la phrase « Le client est prévenu… ».
Je propose de garder « Lever » et « Retirer » (la décision ACHT1528 demande le retrait) et d'y ajouter la date et le responsable.
