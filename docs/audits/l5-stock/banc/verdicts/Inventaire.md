# Inventaire (bureau) : PROCHE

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
