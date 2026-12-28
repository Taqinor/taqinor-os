# Liste des leads : verdict par écran face à la maquette

Maquette : `docs/audits/l5-crm-fiche/maquette/maquette.html` (branche `claude/loving-mclaren-fe7288`).
Méthode : l'écran construit est monté sur des données inventées (API simulée) et capturé à la taille de la
maquette, à côté d'elle. Échelle : FIDÈLE, PROCHE, ÉLOIGNÉ, ABSENT. Aucun écran n'a été vu sur un vrai
serveur ni sur un vrai téléphone.

| Écran | Taille | Verdict | Ce qui diffère encore |
|---|---|---|---|
| Liste en tableau | 1440 × 900 | PROCHE | Coque de l'ERP et colonne « Actions » (voulus). Pour loger « Actions » : noms longs et villes coupés, « Suivi par » réduit aux initiales. « Ctrl K » et « Tout est à jour · 08:41 » ne sont pas posés. Le pied garde « Grouper » et « Colonnes ». Le nombre de fiches masquées et le nombre de jours de retard attendent le serveur. |
| Rangée de vues | 1440 × 900 | PROCHE | Les nombres ne s'affichent que si la liste est lue en entier. Une seule ligne, rien de coupé à 1440 et 1366, menu ouvert ou réduit (mesuré sur 8 états de filtres). Ce qui manque de place passe dans « Autres listes » : « Plus tard », « Mes leads » et « Archivés » menu ouvert, « Archivés » menu réduit ; la liste active reste dans la rangée. La maquette n'a pas de bouton « Archivés » dans la rangée. |
| Par étape (kanban) | 1440 × 900 | PROCHE | Voir les mesures ci-dessous. Colonnes plus étroites (menu de l'ERP). Quand on fait défiler le tableau, les titres de colonne se superposent aux cartes (non traité ici). Le retard est un triangle sans nombre de jours. « Aujourd'hui » s'écrit sans point bleu et peut passer à la ligne. |
| Liste au téléphone | 390 × 844 | PROCHE | 4 leads entiers au lieu de 8 : en-tête de l'ERP, barre d'onglets, bouton flottant « Nouveau lead » et lignes de 93 px. |
| Barre de sélection | 1440 × 900 | PROCHE | Elle remplace les filtres. À 390 elle tient sur deux lignes (104 px au lieu de 141) : compte et « Annuler », puis Responsable, Étape, Archiver et « ⋯ », qui contient Exporter Excel et les autres gestes. La maquette ne montre pas de sélection. |

Captures côte à côte : `captures-liste/` (voir son `LISEZ-MOI.md`).

## Mesures dans la coque actuelle de l'ERP

Le menu et le bandeau de l'ERP sont gardés : les limites de hauteur du cahier se lisent dans cette coque.
Mesuré par script, données inventées, deux cartes portant « Devis expiré ».

| Mesure | 1440 × 900 | 1366 × 768 | 390 × 844 |
|---|---|---|---|
| Haut de la première carte « Par étape » (px) | 283 | 275 | 378 |
| Cartes entières par colonne (quatre colonnes) | 4, 4, 4, 5 | 4, 4, 3, 4 | 3 |
| Lignes entières du tableau | 14 (38 px) | 11 (38 px) | sans objet |
| Leads entiers au téléphone | sans objet | sans objet | 4 (93 px ; 5 à 75 px sans « Actions ») |
| Défilement latéral | 0 | 0 | 0 |

Au tableau, les neuf colonnes et « Actions » tiennent sans défilement latéral. Sous 1440 px, l'icône d'appel à
côté du numéro est retirée tant que « Actions » est affichée ; le numéro reste le lien d'appel.

## Ce qui change pour la commerciale

- La liste s'ouvre sur « À traiter » : ni Froid, ni Signé, ni perdus, ni archivés. Les demander les montre ; la recherche les retrouve tous.
- Les leads sont rangés par urgence : En retard, Aujourd'hui, Rien de prévu, Plus tard. Le retard est celui que dit le serveur.
- Aucun nombre n'est écrit tant que la liste n'est pas lue en entier.
- Le nom d'un lead est un lien (nouvel onglet possible). Cocher des lignes remplace les filtres par les actions de masse.
- Un lead « Ne plus contacter » est marqué sur la ligne et la carte ; WhatsApp n'y est plus proposé, Appeler reste.
- La colonne « Actions » est affichée d'emblée : « × » (Marquer perdu) et le menu « ⋯ » sont sur la ligne, au téléphone aussi ; « Colonnes » permet de la masquer.
- La carte « Par étape » redit « Devis expiré ».
- Kanban : les montants par étape se lisent dans Prévision et Graphiques, plus en tête de colonne.
- Téléphone : un lead en trois lignes, WhatsApp et Appeler sous le pouce, recherche toujours visible.

## À trancher par le fondateur

- « Effacer les filtres » : après un filtre qui fait quitter « À traiter » (Signé, Froid, perdus, archivés), on arrive sur tous les leads actifs et non sur « À traiter » (image `captures-liste/08-effacer-les-filtres.png`).

## Relectures

Trois relectures indépendantes ; la dernière (tête c6e7ed310a) ne laissait qu'un défaut bloquant (total faux dans l'en-tête de la fiche sur liste incomplète), corrigé depuis avec son test. Non couvert : vrai serveur, vrai téléphone, tablette, glisser-déposer, parcours Playwright.
