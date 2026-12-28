# Liste des leads : verdict par écran face à la maquette

Maquette : `docs/audits/l5-crm-fiche/maquette/maquette.html` (branche `claude/loving-mclaren-fe7288`).
Méthode : l'écran construit est monté sur des données inventées (API simulée) et capturé à la taille de la
maquette, à côté d'elle. Échelle : FIDÈLE, PROCHE, ÉLOIGNÉ, ABSENT. Aucun écran n'a été vu sur un vrai
serveur ni sur un vrai téléphone.

| Écran | Taille | Verdict | Ce qui diffère encore |
|---|---|---|---|
| Liste en tableau | 1440 × 900 | PROCHE | Le menu latéral et l'en-tête de l'ERP entourent l'écran (absents de la maquette). « Ctrl K » et « Tout est à jour · 08:41 » ne sont pas posés. Le pied garde « Grouper » et « Colonnes ». Le nombre de fiches masquées et le nombre de jours de retard attendent le serveur. |
| Rangée de vues | 1440 × 900 | PROCHE | Les nombres ne s'affichent que si la liste est lue en entier. Une seule ligne, rien de coupé à 1440 et 1366, menu ouvert ou réduit (mesuré sur 8 états de filtres). Ce qui manque de place passe dans « Autres listes » : « Plus tard », « Mes leads » et « Archivés » menu ouvert, « Archivés » menu réduit ; la liste active reste dans la rangée. La maquette n'a pas de bouton « Archivés » dans la rangée. |
| Par étape (kanban) | 1440 × 900 | PROCHE | 4 cartes entières par colonne au lieu de 5 (3 à 1366) : la hauteur est prise par l'en-tête de l'ERP. « Voir les N suivantes » reste visible au bas de chaque colonne. Quand on fait défiler le tableau, les titres de colonne se superposent aux cartes (non traité ici). Le retard est un triangle sans nombre de jours. |
| Liste au téléphone | 390 × 844 | PROCHE | 5 leads entiers au lieu de 8 : en-tête de l'ERP, barre d'onglets et bouton flottant « Nouveau lead » (la maquette met « + Nouveau » en haut). |
| Barre de sélection | 1440 × 900 | PROCHE | Elle remplace les filtres. À 390 elle tient sur deux lignes (104 px au lieu de 141) : compte et « Annuler », puis Responsable, Étape, Archiver et « ⋯ », qui contient Exporter Excel et les autres gestes. La maquette ne montre pas de sélection au téléphone. |

## Ce qui change pour la commerciale

- La liste s'ouvre sur « À traiter » : ni Froid, ni Signé, ni perdus, ni archivés. Les demander les montre ; la recherche les retrouve tous.
- Les leads sont rangés par urgence : En retard, Aujourd'hui, Rien de prévu, Plus tard. Le retard est celui que dit le serveur.
- Aucun nombre n'est écrit tant que la liste n'est pas lue en entier.
- Le nom d'un lead est un lien (nouvel onglet possible). Cocher des lignes remplace les filtres par les actions de masse.
- Un lead « Ne plus contacter » est marqué sur la ligne et la carte ; WhatsApp n'y est plus proposé, Appeler reste.
- Kanban : les montants par étape se lisent dans Prévision et Graphiques, plus en tête de colonne.
- Téléphone : un lead en trois lignes, WhatsApp et Appeler sous le pouce, recherche toujours visible.

## À trancher par le fondateur

- Garder l'en-tête et le menu de l'ERP autour de la liste, ou la coque de la maquette.
- Colonne « Actions » masquée par défaut : Marquer perdu, Devis auto, Archiver et le menu de ligne ne sont plus sur la ligne (au téléphone non plus) tant qu'on ne l'affiche pas.
- La marque « Devis expiré » n'est plus sur la carte (la maquette ne la montre pas).
- « Effacer les filtres » ne ramène pas à « À traiter ».

## Relectures

Trois relectures indépendantes ; la dernière (tête c6e7ed310a) ne laissait qu'un défaut bloquant (total faux dans l'en-tête de la fiche sur liste incomplète), corrigé depuis avec son test. Non couvert : vrai serveur, vrai téléphone, tablette, glisser-déposer, parcours Playwright.
