# Relecture croisée — liste des devis (lots 7 et 8 de Ventes)

- **Relu** : `origin/l5-ventes/lot7-liste-devis`, tête `d64ec5f839`, par la session Reporting, qui ne l'a pas construit. Lecture seule : rien de modifié sur cette branche.
- **Date** : 02/01/2027.
- **Comment** : application construite et jouée dans un vrai navigateur (Chromium), base de démonstration locale, 75 devis semés (brouillons de 0 à 94 jours, envoyés, expirés par la date ou par le statut, refusés, acceptés, versions remplacées, 21 devis à deux options résidentiels, commerciaux et industriels, devis corrigé après envoi).
- **Comptes** : directeur (75 devis dans sa portée) et commerciale (23 devis, les siens). Un troisième compte, sans le droit de lire les fiches clients, sert au seul point 6.
- Les devis cités sont des devis d'essai ; aucun client réel.

## Verdict

**Aucun montant ni compte faux** quand la page se charge normalement. **Quatre défauts** : deux moyens, deux mineurs. Aucun ne montre un faux montant ni une donnée personnelle.

## Défauts, par gravité

### Moyen 1 — L'export Excel ne dit pas le même statut que l'écran

L'écran compte comme « Expiré » un devis dont la validité est passée ; le fichier écrit le statut rangé en base.

| Directeur, 64 devis de la vue « Tous » | Écran | Fichier Excel |
|---|---|---|
| Expiré | 13 | 4 |
| Envoyé | 18 | 23 |
| Brouillon | 18 | 22 |
| Accepté | 11 | 11 |
| Refusé | 4 | 4 |

Chez la commerciale : 4 expirés à l'écran, 1 dans le fichier.

- **Gestes** : Ventes › Devis › Exporter, puis lire la colonne « Statut ». Le devis REV-026 est « Expiré » à l'écran et « Brouillon » dans le fichier, avec une validité au 30/12/2026.
- **Preuve** : fichier téléchargé depuis le bouton (25 lignes, première page) pour REV-023 à REV-026 ; tableau ci-dessus obtenu par l'API d'export avec les 64 devis.
- **Cause lue** : `apps/dataimport/exports_view.py`, `_devis_rows`, colonne `d.get_statut_display()`. Ce fichier n'est pas modifié par le lot : le défaut existait avant, la liste neuve le rend visible.

### Moyen 2 — La dernière vue enregistrée choisie revient seule à chaque visite

- **Gestes** : Filtres › Vues › choisir une vue (ici « Ouverts sans réponse », recherche « Essai », tri par total). Retirer ensuite l'onglet et la recherche : la liste revient à 64 devis. Aller sur Stock, puis revenir sur Ventes › Devis par l'adresse simple.
- **Attendu** : la liste de tous les jours, 64 devis, 5 209 400 MAD.
- **Vu** : 8 devis, 633 100 MAD ; l'onglet et la recherche sont revenus. Rejoué deux fois, même résultat.
- **Conséquence** : la personne croit voir tous ses devis. L'onglet et la recherche restent visibles, mais rien ne dit qu'une vue a été remise.
- **Cause lue** : `ViewsManagerPopover.jsx` applique au chargement la dernière vue choisie. Comportement d'avant le lot (CAD177), fichier non modifié par lui. Je n'ai pas vu sur l'écran de geste « ne plus l'appliquer ».

### Mineur 3 — Quand le compte ne répond pas, l'en-tête donne un nombre qui n'est pas celui de la liste

- **Gestes** : couper `GET devis/onglets/` et ouvrir la liste.
- **Vu** : en-tête « 73 devis · 2 versions remplacées · 9 à relancer » (directeur) et « 22 devis » (commerciale). La liste, elle, en contient 64 et 20 : les 9 et 2 vieux brouillons cachés sont comptés, et la ligne « 9 vieux brouillons cachés » a disparu avec le compte.
- **Attendu** : le nombre de la liste, ou aucun nombre. Aucun « 0 MAD » n'apparaît.
- **Cause lue** : `DevisListChrome.jsx`, repli `compteSansVue`.

### Mineur 4 — Au téléphone, le nom qui ouvre le devis fait 32 px de haut

- **Mesure à 390 px** : nom du client 195 × 32 px. La zone réellement touchable, sondée point par point, fait aussi 32 px de haut. Toucher 12 px sous le nom n'ouvre rien.
- **Aussi sous 44 px** : « Devis précédent » et « Devis suivant » 40 × 44 ; « Plus d'actions » du panneau 40 × 48 ; cases à cocher des vieux brouillons, 42 × 42 touchables environ (limite de ma sonde, à un ou deux pixels près).
- Les boutons « Envoyer », « Relancer », « Voir le PDF » et les onglets tiennent les 44 px.

## Remarques (pas des défauts prouvés)

- **« Acceptés à facturer » : 1, alors que 11 devis acceptés portent tous le bouton « Facturer ».** La règle (accepté depuis 7 jours au moins, sans facture) n'est écrite nulle part à l'écran : ni texte, ni bulle. Un mot suffirait.
- **Un brouillon dont la validité est passée** s'affiche « Expiré · Pas encore envoyé » avec le bouton « Envoyer », mais n'est pas dans « À envoyer » (4 devis ici). C'est la règle écrite du lot ; à confirmer si c'est bien voulu.
- **L'export ne sort que la page affichée** (25 lignes sur 64). Seule la bulle du bouton le dit. Déjà ainsi avant le lot.
- **En changeant d'onglet**, l'ancien total (64 devis) reste un très court instant sous le nouvel onglet, avant « Chargement des devis… » : vu sur un seul relevé, au pas de 100 ms.
- **Dans le panneau du téléphone**, le titre de la barre du haut est coupé (« V… D ») quand l'icône de synchronisation apparaît.

## Point par point

### 1. Comptes et montants — vu juste

Par l'API, pour chaque compte : 324 combinaisons (9 filtres de base × 3 vues de brouillons × avec ou sans versions remplacées × 6 onglets). Chaque fois, nombre de l'onglet = nombre de la vue = lignes relues page à page, et total = somme des lignes. **Zéro écart** sur 648, d'abord sans aucun total rangé, puis tous rangés, puis avec 9 devis modifiés après rangement.

À l'écran, lignes additionnées une à une sur toutes les pages (premier relevé, avant la modification de 9 devis) :

| Onglet | Directeur : en-tête | Directeur : somme des lignes | Commerciale : en-tête | Commerciale : somme des lignes |
|---|---|---|---|---|
| Tous | 64 · 5 212 500 | 64 · 5 212 500 | 20 · 1 734 800 | 20 · 1 734 800 |
| À envoyer | 18 · 1 424 500 | 18 · 1 424 500 | 6 · 503 700 | 6 · 503 700 |
| Jamais ouverts | 10 · 825 600 | 10 · 825 600 | 5 · 452 000 | 5 · 452 000 |
| Ouverts sans réponse | 8 · 634 000 | 8 · 634 000 | 2 · 171 100 | 2 · 171 100 |
| Expirent bientôt | 9 · 705 500 | 9 · 705 500 | 3 · 282 700 | 3 · 282 700 |
| Acceptés à facturer | 1 · 116 500 | 1 · 116 500 | 0 · 0 | 0 · 0 |

Cartes par statut, même relevé, carte = liste filtrée :

| Carte | Directeur | Commerciale |
|---|---|---|
| Brouillon | 18 · 1 424 500 | 6 · 503 700 |
| Envoyé | 18 · 1 459 600 | 7 · 623 100 |
| Accepté | 11 · 932 500 | 2 · 152 000 |
| Refusé | 4 · 323 300 | 1 · 129 300 |
| Expiré | 13 · 1 072 600 | 4 · 326 700 |

Compte ralenti de 2,5 s : l'en-tête dit « Chargement des devis… » et les onglets « … », jamais « 0 MAD ». Compte coupé : voir Mineur 3.

Limite : les totaux des devis sont arrondis à la centaine par la règle de la maison, donc aucun total à centimes n'a pu être joué.

### 2. Un seul montant par devis — vu juste

75 devis : montant de la liste = montant du détail, zéro écart. Les 21 devis à deux options suivent la règle écrite ; liste, panneau (REV-027) et PDF disent la même chose :

| Devis | Cas | Montant en grand | Autre option | PDF |
|---|---|---|---|---|
| REV-027 | résidentiel, envoyé | 77 000 (avec) | ou 68 500 sans batterie | 68 500 et 77 000 |
| REV-060 | industriel, envoyé | 92 800 (sans) | 103 500 avec | 92 800 et 103 500 |
| REV-063 | commercial, envoyé | 103 000 (sans) | 115 700 avec | 103 000 et 115 700 |
| REV-059 | signé avec batterie | 116 500 | non montrée | 104 500 et 116 500 |
| REV-057 | signé sans batterie | 42 700 | non montrée | 42 700 et 47 600 |
| REV-065 | commercial, signé avec | 104 200 | non montrée | 104 200 |
| REV-028 | une option | 108 000 | — | 108 000 |

Montants de l'export Excel = montants de la liste pour les deux comptes, zéro écart.

### 3. Tri, filtres, vues enregistrées — vu juste, sauf Moyen 2

- Tri par total, croissant et décroissant, sur toutes les pages : ordre exact pour les deux comptes, liste courante et vieux brouillons. À l'écran : 133 700, 129 300, 129 000, 120 000 puis 20 000, 28 900, 42 600, 42 700.
- Vue « Expiré » enregistrée puis rouverte : 13 devis et 1 072 000 MAD avant et après (directeur), 4 et 326 700 (commerciale).
- Vue composée (onglet, recherche, tri) : 8 devis et 633 100 MAD avant et après.

### 4. « Expiré » = sa liste — vu juste

Directeur : carte 13, liste 13, 1 072 000 MAD des deux côtés. Commerciale : 4 et 4, 326 700 MAD. (Le 1 072 600 du tableau plus haut date d'avant la modification d'un devis expiré.)

### 5. Vieux brouillons — vu juste

- Un brouillon de 30 jours et quelques minutes sort de la liste ; un de 29 jours y reste.
- « 9 vieux brouillons cachés › Les voir » montre 9 devis, 792 100 MAD (commerciale : 2 devis, 193 500 MAD).
- La recherche « REV-01 » les retrouve sans changer de vue.
- Ranger un brouillon : 8 vieux restants (706 300) et 1 rangé (85 800) ; somme 792 100. « Annuler » et « Remettre avec les vieux brouillons » : retour à 9.

### 6. E-mail du client — vu juste

| Compte | Devis lus | Adresses visibles | « A une adresse » |
|---|---|---|---|
| Directeur | 75 | 59 | 59 |
| Commerciale (lit les fiches clients) | 23 | 17 | 17 |
| Sans droit sur les fiches clients | 75 | **0** | 59 |

Pour ce dernier compte, aucune adresse non plus dans le détail, l'historique, la synthèse, les comptes d'onglets ni l'export Excel ; chercher une adresse entière rend 0 devis. Chez la commerciale, le devis d'un collègue répond 404.

### 7. Aperçu du PDF — vu juste

Ouvert depuis le menu « Liens et PDF » : format complet demandé pour les devis avec onduleur (résidentiel 3 pages, commercial 3, industriel 4), une page pour un devis sans onduleur (DEV-DEMO-0005). L'aperçu s'ouvre sur le bon devis.

### 8. Ordinateur et téléphone — vu juste, sauf Mineur 4

Liste, filtres, vieux brouillons et panneau ouvert, clair et sombre, 1440 et 390 px, deux comptes : aucun débordement horizontal, aucun élément coupé à droite sur 32 écrans mesurés. Captures regardées pour une partie d'entre eux seulement.

### 9. Erreurs — vu juste

Aucune erreur de console, aucune réponse 4xx ou 5xx non provoquée sur les parcours finaux des deux comptes. Six réponses 500 de l'aperçu PDF sont apparues au premier passage : mon poste n'avait pas de dépôt de fichiers. Avec un dépôt local de remplacement, elles ont disparu.

## Pas joué, et pourquoi

- **Devis agricole** : aucun semé, ma base de démonstration n'a pas de pompe.
- **Envoi réel** (e-mail, WhatsApp) et historique contenant une adresse : l'historique lu pour le compte sans droit ne contenait pas de note d'envoi ; le masquage des notes n'est donc pas prouvé ici.
- **Affichage « Board »**, impression, lot de PDF, bouton « Le client a dit oui » et ses suites.
- **Devis de plusieurs villas identiques**, devis d'exemple, filtre par équipe, deux sociétés dans la même base.
- **Volume de production** : 75 devis seulement ; aucune mesure de vitesse.
- **Lecteur d'écran et clavier seul**.
