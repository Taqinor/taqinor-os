# TelClient, tour 2 : page publique de suivi du client

Verdict : **PROCHE**, avec un défaut GRAVE hors du cadre de la maquette (bandeau écrasé sur écran court).

Pile `chl5` (127.0.0.1:5261), sans connexion, 390×844, horloge du navigateur au 24/12/2026 10:30.
Captures : `../preuve-2/TelClient-*.png`. Jetons masqués partout.
Types : (a) forme ; (b) donnée semée ; (c) clé non servie ; (d) gardé par décision. (b) et (d) ne comptent pas.

## 1. Jugement propre (écrit avant toute lecture du tour 1)

Deux états jugés :
- le lien fourni (Agdal, « Votre équipe est en route ») : `TelClient-reel.png` ;
- l'état de la maquette (pose à confirmer), obtenu en créant par l'écran le lien de la villa Bennani : `TelClient-etat-maquette-reel.png`.

### Mesures, état de la maquette (px)

| Élément | Réel | Maquette | Écart |
|---|---|---|---|
| En-tête | y0 h44 | y0 h44 | 0 |
| Bandeau | x16 y44, 358×217,2 | x16 y44, 358×217 | 0 |
| Titre | 26/29, 2 lignes, date entière, dorée | idem | 0 |
| Confirmer cette date | x34 y193, 229,6×52 | x34, environ 230×52 | 0 |
| Proposer une autre date | x277,6, 2 lignes | idem | 0 |
| Carte des étapes | y271,2 h189,5 | y271 h188 | 1,5 |
| Première étape | y308,7 | environ y307 | 1,7 |
| Carte nouvelles et documents | y470,7 h155 | y469 h264 | hauteur -109 |
| Vide avant le pied | 150 | 43 | +107 |
| Pied | y776 h68 | y776 h68 | 0 |
| WhatsApp / Appeler | 117,2×48 / 101,3×48 | mêmes places | 0 |

### Écarts restants

| N | Réel | Maquette | Type |
|---|---|---|---|
| E1 | Pas de ligne « Garanties et notices » | « Garanties et notices : remises le jour de la réception » | (a), aucune décision ne la retire |
| E2 | « Matériel commandé · 24 déc. » | « Matériel commandé · reçu le 15 déc. » | (c) date de réception non servie |
| E3 | « Votre matériel est commandé. » / « Votre devis est signé. » | « Tout votre matériel est arrivé chez nous. » / « Visite technique faite, toit en bon état. » | (b) et (c) |
| E4 | Vide de 150 px (217 px sur le lien Agdal) | 43 px | conséquence de E1, des photos et des documents absents |
| E5 | Aucune photo | 3 photos | (b) aucune photo revue dans la semence ; affichage avec photos non vérifié |
| E6 | « Aucun document à consulter pour le moment. » | « Devis signé », « Reçu de l'acompte, 18 600 DH » | (d) la mission interdit le devis signé et tout prix |
| E7 | « Bonjour Youssef » | « Bonjour M. Bennani » | (b) civilité vide |
| E8 | « TAQINOR Démo, votre installateur » | « Salma, votre conseillère » | (b) le prénom semé du conseiller est « Responsable » |
| E9 | Phrase « Nous vous écrivons à chaque étape » absente | présente | (d) D-CHL5-24 |

### Défauts

**T2-1, GRAVE : sur un écran court, le bandeau est écrasé et la page ne défile pas.**
Geste : ouvrir le lien Bennani à d'autres hauteurs d'écran, sans rien toucher. Attendu : la page défile.
La hauteur du document reste toujours égale à celle de l'écran ; le bandeau et l'en-tête rétrécissent et le surplus est coupé.

| Écran | Bandeau visible / nécessaire | Ce que le client perd | Capture |
|---|---|---|---|
| 390×664 (iPhone 14 dans Playwright) | 189 / 244 | « Proposer une autre date » invisible et hors du doigt | `hauteur-69-390x664` |
| 360×640 | 146 / 244 | la confirmation et le lien | `hauteur-69-360x640` |
| 375×553 | 83 / 244 | la date est coupée en deux, l'équipe et les heures disparaissent | `hauteur-69-375x553` |
| 375×553, Agdal | 57 / 140 | l'heure d'arrivée disparaît, le titre est coupé | `hauteur-74-375x553` |
| 320×568, AVANT confirmation | 40 / 217 | date, heures et bouton « Confirmer cette date » disparaissent | `largeur-320` |

À 390×664, la molette ne fait rien bouger (défilement 0) et le point du lien appartient à la carte du dessous.
Seuil mesuré après confirmation : rien de coupé à 390×750, coupé à 390×700.
Sauf à 320×568, mesures faites APRÈS confirmation (244 px nécessaires au lieu de 217 avant). Que « Confirmer cette date » soit rogné à 390×664 est déduit, pas vu.
Le bandeau est la raison d'être de la page : c'est à corriger avant tout envoi à un client.

**T2-2, moyen : le titre dans le HTML brut est « TAQINOR — ERP Agentique »**, avec la description « L'ERP solaire de Taqinor : devis, CRM, stock et facturation. ».
L'onglet devient ensuite « Suivi de votre intervention » puis « Suivi de votre installation · TAQINOR Démo ». L'onglet final est bon. Aucune balise d'aperçu : ce que WhatsApp montrerait est à vérifier.

**T2-3, mineur : « Bonjour Coopérative »** pour la Coopérative Agdal, saluée par la moitié de son nom (`reel`). La semence a coupé le nom en prénom et nom ; un client qui n'est pas une personne serait salué pareil si sa fiche est remplie ainsi.

**T2-4, mineur : « 10 h. » seul sur sa ligne**, la plage « entre 9 h et 10 h » étant coupée (`reel`).

**T2-5, mineur : à 360 px, « Confirmer cette date » passe sur deux lignes** et « votre installateur » aussi (`largeur-360`).

**T2-6, mineur, écran Fiche : « Le client a confirmé la pose du 28 déc.. »**, deux points à la fin (`bureau-apres-confirmation`).

### Points demandés par la mission

- Pied : y776 h68, à sa place. Date non coupée à 390×844. Bouton 229,6 px. Titre final de l'onglet neutre (voir T2-2).
- Technicien : « Hamza » seul, à l'écran et dans la réponse ; le nom de famille n'est servi nulle part.
- Documents : listes vides dans les deux réponses ; ni devis signé, ni reçu, ni prix. Comportement avec de vrais documents : non vérifié, la semence n'en a pas.
- Réponses JSON des deux liens lues en entier : aucun montant, aucun prix d'achat, aucune donnée d'un autre client. À noter : le prénom du conseiller (« Responsable ») est servi mais pas affiché.
- Jeton inventé, et vrai jeton à une lettre près : page « Ce lien n'est plus valide », réponse 404 neutre, ni marque ni donnée (`jeton-faux`, `jeton-une-lettre`).
- « Proposer une autre date » : formulaire, envoi vide refusé, même date refusée, Annuler revient ; rien n'est parti au serveur. Un vrai envoi n'a pas été joué.
- « Confirmer cette date », joué UNE fois : « Vous avez confirmé cette date. Merci. », conservé après rechargement ; la fiche du bureau passe de 4 à 5 sur 5, « par son lien · 24 déc. ».

### Sort des écarts du lot 2 (liste du brief client)

1. Grand vide : PARTIEL (environ 250 px ; 150 px à l'état de la maquette, 217 px sur Agdal ; nouvelles présentes, garanties absentes).
2. Bloc « Votre intervention » avec un nom de compte : RÉGLÉ.
3. « Bonjour » seul : RÉGLÉ (voir T2-3).
4. Pied sans le prénom du conseiller : NON VÉRIFIABLE, le prénom semé est un rôle.
5. Dates incohérentes : RÉGLÉ à l'état de la maquette ; sur Agdal, à 10 h 30, la plage 9 h à 10 h reste annoncée comme « prévue ».
6. Phrase omise : gardée par décision (D-CHL5-24).

### Données changées sur la pile

1. Lien public de suivi créé pour l'intervention 10 (villa Bennani, chantier 69).
2. Pose du 28/12 de Bennani confirmée par le lien du client, le 24/12. Non annulée.

### Non vérifié

- Aperçu du lien dans WhatsApp ; téléphone réel ; page avec photos, documents ou garanties ; envoi d'une autre date.
- Le lien créé par le bureau pointe vers `127.0.0.1:8051`, qui répond 404 à cette page (elle vit sur 5261) : sans doute un réglage de la pile.
- Le début d'un jeton de test local (14 caractères sur 43) est apparu une fois dans la sortie d'une commande du relecteur ; il n'est dans aucun fichier rendu.

## 2. Sort des écarts du tour 1 (section écrite après lecture de `verdicts-1/TelClient.md`)

| Tour 1 | Sort | Preuve |
|---|---|---|
| 1 pied qui suit le contenu | RÉGLÉ | y776 à 844, `etat-maquette-reel` |
| 2 date coupée | RÉGLÉ | « lundi 28 décembre » entier sur la 2e ligne |
| 3 bouton 210 px | RÉGLÉ | 229,6 px |
| 4 « pendant deux jours » absent | RÉGLÉ | même capture |
| 5 « Devis signé » sans date | RÉGLÉ | « Devis signé · 24 déc. » |
| 6 « Bonjour Youssef » | NON FAIT | civilité toujours vide (E7, donnée) |
| 7 pied sans la conseillère | NON FAIT | le prénom semé reste un rôle (E8, donnée) |
| 8 documents vides | NON FAIT, voulu | la mission interdit le devis signé et les prix (E6) |
| 9 ligne des garanties absente | NON FAIT | E1 |
| 10 une seule nouvelle | PARTIEL | deux nouvelles, « La pose a commencé. » sur Agdal ; visite technique toujours absente |
| 11 « reçu le » absent | NON FAIT | aucune réception datée semée (E2) |
| 12 données de démonstration | NON FAIT | « Bonjour Coopérative », fenêtre 9 h à 10 h passée |
| 13 phrase omise | gardée par décision | D-CHL5-24 |
| C1 nom de famille du technicien servi | RÉGLÉ | « Hamza » seul dans les deux réponses |
| C2 onglet de marque sur la page neutre | RÉGLÉ | titre mesuré : « Suivi de votre intervention » ; le HTML brut garde la marque (T2-2) |
| G1 fil du chantier sans trace de la réponse | RÉGLÉ pour la confirmation | `bureau-apres-confirmation` ; pour une autre date : non rejoué |

Aucune régression constatée sur les écarts du tour 1.
T2-1 n'avait pas été relevé au tour 1, qui ne mentionne aucun écran court : je ne sais pas s'il est nouveau.
Observation : `html` et `body` sont bloqués exactement à la hauteur de l'écran, débordement coupé (`overflow: clip`), et la page se resserre dedans.
Non rejoué, vu au tour 1 seulement : photos relues, date passée refusée, envoi d'une autre date.
