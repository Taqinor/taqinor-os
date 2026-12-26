# Inventaire (bureau) : FIDÈLE (relecture 3, un défaut de comportement reste)

Relu au banc, port 5310, commit 9e895ee625. Mesures prises des deux côtés, 1440 × 900. Le reste est à 2 px près.
Serveur simulé d'après `services_comptage.py` (branche `claude/l5-stock-lot1`), pas le vrai serveur.

## Écarts visibles
| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Codes B1 à B5 de la colonne Emplacement | 14 px | 13 px | `.st-inv__case` : `font-size: 14px` (`87-inventaire-l5.css`) |
| Légende sous le bouton doré | « Coffret DC −1, variateur +1. » | « Coffret DC 2 entrées −1, Variateur VEICHI 5,5 kW +1. » | nom plus court, ou accepter |
| Vignettes disjoncteurs, parafoudre, sectionneur, compteurs d'énergie | dessins propres | coffret, ou boîte générique | socle commun : `dessin/genreArticle.js` ne connaît pas ces genres |

## Écarts dus au serveur (à part)
- « il y a 42 jours, à compter » : réel « il y a 42 jours ». « Omar, 08:39, 2e compte » : réel « Omar, 08:39 ».
- « Rangé ailleurs » n'a pas de code serveur ; l'écran montre « Mal compté avant ». Pas d'annulation groupée après application.
- « Omar, depuis 08:05 » : le banc sert `comptage_en_cours.par` et `.depuis`, le serveur ne sert que `id, reference, comptes, total`. La capture est donc plus riche que le vrai écran.

## Défauts
1. **Nouvelle feuille vide, sans issue.** `useCreation.js::creer` ne fait qu'un `POST sessions-comptage/`. Au serveur, `perform_create` ne crée aucune ligne et la feuille reste `planifie` ; `generer-lignes` n'existe que dans des commentaires. Banc : « Aucun article sur cette feuille. », aucun bouton pour ajouter ou démarrer. `ajouter-ligne` et `demarrer` existent au serveur mais l'écran ne les appelle pas. Compter un nouveau lieu est impossible.
2. **« 12,5 » devient 125.** `Feuille.jsx` retire tout sauf les chiffres. Banc : frappe « 12,5 », la case montre 125 ; « -3 » montre 3. Un nombre faux peut être gardé. Le téléphone, lui, refuse (« Un nombre entier seulement »). Correction : refuser comme `Compteur`.
3. **Hors ligne, un écart est dit « aucun ».** Réseau coupé, 3 saisis pour 4 attendus : la ligne montre « 3, aucun, Compté » (`useComptage.js::ecrireLigne` pose le compte sans l'attendu, `ecartDe` rend `null`). Correction : « écart connu au retour du réseau ».
4. **Appliquer hors ligne efface à l'écran ce qui est gardé.** `useComptage.js::appliquer` vide `posees` même quand l'envoi est seulement gardé. Banc : la ligne comptée redevient « Pas encore compté » et le bouton « Il manque 2 raisons ». L'utilisateur croit tout perdu.
5. **1180 × 820 : colonnes coupées.** Le tableau mesure 900 px dans 640 px. La fin de « Écart » et toute la colonne « État » sont hors de vue, il faut défiler de côté.
6. **60 lignes : l'avance disparaît.** L'en-tête atteint 2092 px dans 900 px : « 45 sur 60 comptés » et le bouton « Compter les restants » sortent de la vue. Correction : segments qui rétrécissent, comme au téléphone.
7. **Pas d'unité sur un article au mètre.** « attendu 200, compté 180, il en manque 20 », sans « m ».
8. **Au-delà de 200 articles, code et unité manquent** (lecture seule du code). `useComptage.js` demande `page_size: 500`, le serveur plafonne à 200 (`core/pagination.py`) et la suite n'est pas lue.
9. Une ligne comptée ne peut pas être recomptée au bureau (lecture seule : la case n'existe que si `!l.compte`).

## Ce qui tient (joué)
- Attendu absent du DOM avant la saisie, pour l'administrateur et le magasinier (serveur simulé qui l'envoie `null`).
- Aucune raison cochée d'avance ; Appliquer éteint à 2 puis 1 raison manquante ; double clic : un seul envoi.
- Seules les lignes comptées avec écart partent ; les 3 non comptées ne changent pas. Zéro part comme 0 ; une case vide n'envoie rien.
- Magasinier : pas de bouton Appliquer, « Un administrateur applique les écarts. ».
- Conflit : le 409 simulé porte bien `quantite_en_base` et `quantite_saisie` ; « Prendre 3 » renvoie le `compte_le` montré.
- Pannes de la feuille, des lieux, des produits et des mouvements : aucune erreur de page.

## Relecture 2 : PROCHE

Tête b6102570ff, port 5310, vrai Chromium, planche recapturée et mesurée des deux côtés à 1440 × 900. Serveur toujours simulé.

**Visuel.** Codes B1 à B5 : 14 px, corrigé. Plus aucun écart mesuré au-dessus de 2 px. Reste côté écran : vignettes des disjoncteurs, du parafoudre, du sectionneur et des compteurs d'énergie (coffret ou boîte générique, `dessin/genreArticle.js`, socle commun). Légende du bouton doré : noms courts servis, plus longs que la planche. Écarts dus au serveur : inchangés.

| Défaut 1re relecture | Verdict | Preuve |
|---|---|---|
| 1. Nouvelle feuille vide | corrigé | 1 POST avec `avec_les_articles`, feuille de 12 lignes. Double clic : 1 POST. Réponse perdue puis second appui : 2 POST, même clé. 409 : « Reprendre ce comptage » ouvre `?comptage=9`, l'id relu dans `lieux/`. Feuille sans ligne : « le comptage n'est pas ouvert » |
| 2. « 12,5 » devient 125 | corrigé | « 12,5 », « -3 », « 1e3 », « abc » restent affichés, « Un nombre entier seulement », 0 envoi |
| 3. Écart dit « aucun » hors ligne | corrigé | « 3, à calculer, au retour du réseau, Gardé, à envoyer », identique après rechargement ; au retour, 1 PATCH, 1 clé |
| 4. Appliquer hors ligne | corrigé | « Connexion perdue… », 2 raisons gardées. Second et troisième appuis : 3 POST de la page, 1 seule clé, 2 reçus. Double clic : 1 POST |
| 5. 1180 × 820 | corrigé | tableau 708 px dans 708 px, colonnes Écart et État visibles |
| 6. 60 lignes | corrigé | « 45 sur 60 comptés » et le bouton restent visibles à 1180 et 1440 |
| 7. Unité au mètre | corrigé | « attendu 9 m, compté 8 m, il en manque 1 m » |
| 8. Plus de 200 articles | corrigé | pages 1 et 2 lues par 200, l'article de la page 2 a sa case |
| 9. Recompter au bureau | corrigé, mais défaut A | bouton « Recompter » sur le nombre compté |

### Défauts restants
- **A. BLOQUANT, nouveau. « Garder 9 » puis un clic écrase le compte de l'autre.** Omar recompte le variateur et tape 5, Karim a compté 9 : 409, question posée, « Garder 9 ». La case reste ouverte avec 5. Un clic dedans puis dehors envoie 5 avec le nouveau `compte_le_lu` : 200, base = 5, Omar, sans question. Deux PATCH, clé 1810b1b4. Cause : `Feuille.jsx`, « Garder » appelle `garderLAutre` sans `fermer(ligne.id)`, et `onBlur` renvoie la frappe. Correction : fermer la case de la ligne au moment de « Garder ».
- **B. BLOQUANT. Un compte refusé après coup reste dit « Gardé, à envoyer ».** 3 saisi hors ligne, Karim compte 4, le réseau revient : 409. L'écran du bureau ne montre ni refus ni question (attendu 8 s). Elle vient seulement après un rechargement ou un autre compte enregistré. Rien n'est écrasé, mais l'écran affirme un faux état. Cause : `file.js::suiviDe` ne contient que les clés ; un geste qui passe de `gardes` à `refuses` garde la même, donc `useComptage` ne relit pas. Correction : mettre l'état (gardé ou refusé) dans la chaîne.

Remarque : un nom de personne très long est coupé sans points dans la colonne État.

## Relecture 3 : FIDÈLE à la planche, un défaut de comportement reste

Tête 5a4a07fa3f, port 5310, vrai Chromium, planche recapturée et mesurée des deux côtés. Serveur toujours simulé.

- **Visuel.** Aucun écart au-dessus de 2 px. Les vignettes (disjoncteurs DC et AC, parafoudre, sectionneur, deux compteurs) sont celles de la planche. Restent des données servies ou non servies : « à compter », « 2e compte », « Rangé ailleurs », et la légende faite des noms courts servis.
- **A corrigé.** « Garder 9 » ferme la case ; clics ensuite : 1 seul PATCH, base 9, Karim. « Prendre 5 » : second PATCH avec le compte montré, base 5.
- **B corrigé.** Au retour du réseau, sans recharger : la question vient, la ligne montre 4, Karim, et plus « Gardé, à envoyer ». « Garder 4 » et « Prendre 3 » marchent.
- **La question à 1440 × 900**, feuille en haut : bandeau x 120 à 1020, y 236 à 296, sur une ligne, boutons de 44 px. À 1180 × 820, un nom de 87 caractères tient dans le bandeau.

### C. À corriger. La question reste hors de vue quand la feuille a défilé
Le bandeau est posé en haut de la feuille, qui défile, et rien ne le ramène à l'écran.
- 1180 × 820, 12 articles, saisie du sectionneur : bandeau à y 100 à 160, alors que la feuille commence à 180. Il est invisible.
- 1440 × 900, 60 articles, refus en direct sur le dernier : bandeau à y −2206. Invisible aussi.

La personne tape 3, la ligne affiche le nombre de Karim, et rien à l'écran ne dit que son 3 n'est pas gardé. Rien n'est écrasé. Correction : `Feuille.jsx`, garder le bandeau collé en haut de la feuille (`position: sticky`) ou le ramener à la vue. Ce défaut existait déjà ; je ne l'avais pas vu en relecture 2.

### Autres planches
Produits, Fiche, Main, TelProduit, TelAccueil et Demarrage, recapturées ici et comparées point par point à celles de l'assemblage : aucune différence. Les nouvelles règles de `genreArticle.js` n'y changent rien.
