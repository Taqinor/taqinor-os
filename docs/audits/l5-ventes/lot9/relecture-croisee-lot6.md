# Relecture croisée du lot 6 (« À faire » et menu Ventes), par la session du lot 9

Branche relue : `l5-ventes/lot6-a-faire`, tête `0bb7fb0269` (un commit au-dessus de `origin/main` `28f51e02bf`). Rien n'y a été modifié ni poussé.
Jouée le 02/01/2027 sur une copie de démonstration locale : vrai serveur, vraie base, interface construite, Chromium. Données d'essai fabriquées, aucun client réel.
Deux comptes : rôle « Directeur » et rôle « Commercial » (portée « ses propres fiches »).

## Verdict

- **Aucun défaut bloquant, et aucun compte ni montant faux** sur la page, pour les deux rôles.
- **Six défauts moyens.** Trois viennent du lot ou de sa promesse (M1 à M3). Trois existaient déjà sur `origin/main` et se voient mieux depuis cette page (M4 à M6).
- **Les deux notes laissées par le propriétaire du lot existent sur `origin/main`**, rejouées sur les deux codes.

## Défauts

### Moyens

**M1. Facture d'une personne opposée : « Relancer » est proposé, et le serveur accepte.**
Geste : client dont le lead est « Ne plus contacter », facture en retard de 8 jours, « Relancer ». Vu : WhatsApp s'ouvre avec le message prêt, réponse 200, la ligne ne dit rien. Pour un DEVIS de la même situation : pas de bouton, « Pas de relance WhatsApp : ne plus contacter ».
La page et le serveur sont d'accord entre eux, donc pas de refus surprise. Mais la règle n'est tenue que pour les devis : `FAIT.md` (L5V-612) annonce « personne opposée » sans cette limite. Pour une facture, seul le numéro est vérifié. À trancher : rappeler une facture due à une personne opposée, oui ou non.

**M2. Une vente en cours de révision sort de la page alors qu'il reste à facturer** (2e note du propriétaire, confirmée).
Geste : chantier réceptionné, acompte de 7 200 émis, reste 16 800 ; « Réviser » le devis.

| Moment | « À faire » | « Aujourd'hui » des Chantiers |
|---|---|---|
| Avant la révision | ligne à 16 800,00 | chantier listé à facturer |
| Nouvelle version en brouillon | **aucune ligne, dans aucun groupe** | **chantier toujours listé** |
| Nouvelle version envoyée | « Devis sans suite prévue » seulement (24 000,00) | non rejoué |
| Nouvelle version acceptée | ligne à 16 800,00, sur la nouvelle version | non rejoué |

Correction à la note du propriétaire : une version ENVOYÉE a bien une ligne, mais pas « à facturer ». Une version BROUILLON n'en a aucune. Les deux écrans se contredisent pendant la révision.

**M3. La vente quitte la liste de la commerciale quand le directeur révise son devis, si le devis n'a pas de lead.**
Geste : devis sans lead créé par la commerciale ; le directeur le révise, puis l'accepte. Vu : ligne à 16 800,00 chez le directeur, **absente** chez la commerciale. Témoin : révisé par elle-même, la ligne reste chez les deux. La nouvelle version porte le nom de celui qui révise. Le cas avec lead n'a pas été joué ; d'après le code, le responsable du lead garde la ligne.

**M4. Téléphone (390 px) : la boîte « Facturer » est coupée à droite.** Existe déjà : même mesure depuis la liste des devis, fichier non touché par le lot.
Vu : contenu de 408 px dans 390. « MAD » coupé sur les cinq montants ; interrupteurs « Émettre tout de suite » et « Déjà payé » hors écran (372 à 408) ; « Créer la facture » coupé (280 à 408). Atteignable en faisant glisser de côté. C'est le geste principal de deux groupes de la page.

**M5. Boîte « Facturer », onglet « Totalité » : le montant annoncé n'est pas le montant créé.** Fichier non touché par le lot.
Geste : vente de 8 400,00 avec un acompte de 2 520,00 en brouillon ; « Totalité », « Créer la facture », « Remplacer les brouillons et facturer ». Annoncé : « Facture du reste à facturer : **5 880,00 MAD** ». Créée : **8 400,00**. La facture est juste, la phrase est fausse.

**M6. « Facturer » en totalité répond 500 quand une ligne du devis n'a pas de produit** (1re note du propriétaire, confirmée).

| Geste | Lot 6 | `origin/main` |
|---|---|---|
| `devis/<id>/facturer/` « totalité », ligne sans produit | 500 | 500 |
| `factures/consolider/` avec ce devis | 500 | 500 |
| « Acompte » sur le même devis | 201 | 201 |
| « Totalité », devis avec une ligne de section (`origin/main` seul) | non rejoué | 201 |

Cause lue dans le journal : `IntegrityError`, `produit_id` vide interdit sur `ventes_lignefacture`. Portée réduite : `replace-lines` refuse une ligne sans produit (400), et le contrôle de saisie d'une ligne aussi (lu dans le code). Il faut donc une ligne ancienne ou importée ; leur nombre en production n'a pas été mesuré.

### Mineurs

- **m1. Deux « reste à facturer » différents.** La page compte le brouillon comme non facturé, la boîte le déduit : 12 000 sur la ligne, 8 400,00 dans la boîte. La ligne dit « Facture de 3 600 MAD en brouillon », ce qui explique l'écart à qui le cherche.
- **m2. Devis expiré par sa date : « Relancer » est proposé et accepté** (« Expiré le 30/12 »). Le code de la page client affiche « Offre échue » dans ce cas (lu, pas vu à l'écran).
- **m3. Téléphone : « déjà payé 200 » disparaît** de la ligne (visible à 1440, caché à 390).
- **m4. Clavier : après Échap, le focus est perdu** (revient au document) pour « Il a dit non », « Déjà payée » et « Facturer ». Même constat sur la liste des Factures, hors du lot.
- **m5. Après un refus du serveur, la ligne garde « Relancer »** et ne dit la raison qu'au rechargement.
- **m6. Facture émise par le directeur sur la vente de la commerciale** : absente de ses factures en retard. Cohérent avec sa liste Factures, qui ne la montre pas non plus, sur les deux codes.

## Point par point

### 1. Comptes et montants : VU JUSTE

Au départ. Total du groupe (API) = somme des lignes de `?groupe=`, au centime. Troisième valeur : somme relue fiche par fiche.

| Groupe | Directeur : compte, total, fiches | Commerciale : compte, total, fiches |
|---|---|---|
| Factures en retard | 7, 15 295,20, 15 295,20 | 5, 3 495,71, 3 495,71 |
| Devis acceptés à facturer | 7, 152 400,00, 139 800,00 (m1) | 5, 33 600,00, 23 520,00 (m1) |
| Chantiers à facturer | 3, 39 000,00, 31 080,00 (m1) | 2, 26 400,00, 18 480,00 (m1) |
| Devis sans suite prévue | 34, 108 900,00, 108 900,00 | 10, 15 500,00, 15 500,00 |
| En-tête et pastille du menu | 51 = 7 + 7 + 3 + 34 | 22 = 5 + 5 + 2 + 10 |

- Les écarts de la troisième valeur portent seulement sur les ventes qui ont un brouillon (m1).
- Refait après tous les gestes : mêmes égalités, 40 chez le directeur, 12 chez la commerciale.
- Écran arrondi au dirham (15 295 pour 15 295,20).
- 34 devis : 20 montrés, « 14 autres dans la liste », et la liste en montre 34.
- Retenue de garantie (1 200 sur 12 000) : 10 800, dite sur la ligne. Facture contestée : absente. Devis suivi par le CRM : absent. Devis d'une autre commerciale : absent chez elle.

### 2. Version courante et « Facturer » : VU JUSTE, avec M2, M3, M5, M6

- Trois devis acceptés révisés par le vrai geste : 7 lignes (152 400) deviennent 4 (136 800), l'ancienne version sort. Une nouvelle version acceptée : 5 lignes (144 000), sous sa nouvelle référence.
- « Facturer » à l'étape proposée, chaque ligne listée, en brouillon puis émise : 34 essais sur 34 en 201 (20 directeur, 14 commerciale), annulés après coup.
- À l'écran, 4 ventes facturées : la ligne part, ou baisse de 12 600 à 1 800 et de 24 000 à 16 800.

### 3. « Relancer » : VU JUSTE pour les devis, FAUX pour les factures (M1)

Toutes les lignes, deux rôles : « Relancer » présent quand `whatsapp-preview` répond 200, absent avec sa raison sinon. Pour les factures, vérifié en cliquant les lignes F1 et F4 et par le code ; le balayage systématique n'a couvert que les devis.

| Cas (devis) | Dit par la ligne |
|---|---|
| Numéro invalide, sur le client ou sur le lead | numéro de téléphone invalide |
| Personne opposée | ne plus contacter |
| Lead perdu, lead archivé | lead perdu ou archivé |
| Remise de 25 % pour un seuil de 10 %, commerciale | remise à faire approuver avant l'envoi |
| Même remise, directeur | « Relancer » proposé, et le serveur l'accepte : juste |

- Une facture sans numéro ou au numéro invalide : pas de bouton, raison dite.
- État changé après l'ouverture de la page : 409, **un seul** message, fenêtre WhatsApp vide refermée.
- « Oui, envoyé » : relance notée. Le devis quitte la page ; la facture reste, « Dernière relance le 02/01 ».

### 4. Refus rapide : VU JUSTE

Sans motif : noté, ligne partie, compte de 21 à 20. Avec « Concurrent » : motif enregistré. Échap : rien n'est noté. Devis déjà refusé ailleurs : un message, la boîte reste ouverte.

### 5. Ouvrir la fiche nommée : VU JUSTE

Six lignes, deux rôles. Facture et devis : ligne nommée encadrée dans sa liste. Chantier : sa fiche. « Ouvrir le devis » depuis un chantier mène à `?devis=12`, le bon devis par son numéro ; son encadrement n'a pas été relevé.

### 6. Menu, « Plus », anciennes adresses : VU JUSTE

- Les 13 entrées de l'ancien menu : 11 sont au nouveau menu, 2 (cockpit, action requise) redirigent vers « À faire ». Les 12 entrées du nouveau menu s'ouvrent pour les deux rôles.
- `?groupe=inconnu` : la page entière, sans erreur.

### 7. Téléphone et thèmes : VU JUSTE pour la page, FAUX pour la boîte « Facturer » (M4)

- 390 px, deux rôles : référence sur chaque ligne, total de chaque groupe, aucun débordement, aucun bouton de la page sous 44 px. Boîtes « Il a dit non » et « Déjà payée » : rien ne dépasse.
- 1440 clair et sombre : aucun débordement, lisible.

### 8. Console et réponses 4xx / 5xx : VU JUSTE

Aucune erreur non provoquée, deux rôles. Les seules : refus que j'ai provoqués, et le 409 normal qui demande de confirmer le remplacement d'un brouillon.

## Non joué

- Envoi réel de la nouvelle version : son statut « envoyé » a été posé en base.
- Rôles autres que Directeur et Commercial ; sombre à 390 px ; tablette ; anglais et arabe ; Safari ; WhatsApp réel (adresse relue, page interceptée).
- Page client d'un devis expiré. Plus de 20 lignes : seulement dans « Devis sans suite prévue ».
- Suites de tests du lot : non relancées. Cette relecture porte sur le produit en marche.
