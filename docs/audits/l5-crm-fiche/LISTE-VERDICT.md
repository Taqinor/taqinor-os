# Liste des leads : verdict par écran face à la maquette

Maquette : `docs/audits/l5-crm-fiche/maquette/maquette.html` (branche `claude/loving-mclaren-fe7288`).
Méthode : l'écran construit est monté sur des données inventées (API simulée) et capturé à la taille de la
maquette, à côté d'elle. Échelle : FIDÈLE, PROCHE, ÉLOIGNÉ, ABSENT. Aucun écran n'a été vu sur un vrai
serveur ni sur un vrai téléphone. Images côte à côte : `captures-liste/` (détail dans son `LISEZ-MOI.md`).

| Écran | Taille | Verdict | Ce qui diffère encore |
|---|---|---|---|
| Liste en tableau | 1440 × 900 | PROCHE | Coque de l'ERP et colonne « Actions » (voulus). « Dernier contact » n'est plus affichée d'emblée (voulu). « Suivi par » réduit aux initiales ; à 1366 le nom le plus long est coupé (infobulle). À l'ordinateur, au repos, seul « × » se voit : « Devis auto », « Archiver » et « ⋯ » apparaissent au survol de la ligne ou au clavier (règle commune `.calm-list`, `styles/deploy/03-ui-base.css`, inchangée). « Ctrl K » et « Tout est à jour · 08:41 » ne sont pas posés. Le pied garde « Grouper » et « Colonnes ». Le nombre de fiches masquées et le nombre de jours de retard attendent le serveur. Un rappel dépassé montre l'action en entier puis la date, sur deux rangs au tableau. |
| Rangée de vues | 1440 × 900 | PROCHE | Les nombres ne s'affichent que si la liste est lue en entier. Une seule ligne, rien de coupé à 1440 et 1366, menu ouvert ou réduit (mesuré sur 8 états de filtres). Ce qui manque de place passe dans « Autres listes » : « Plus tard », « Mes leads » et « Archivés » menu ouvert, « Archivés » menu réduit ; la liste active reste dans la rangée. La maquette n'a pas de bouton « Archivés » dans la rangée. |
| Par étape (kanban) | 1440 × 900 | PROCHE | Voir les mesures ci-dessous. Colonnes plus étroites (menu de l'ERP) : la pastille de retard et l'action tiennent sur une ligne ; la ligne ville · type · kWc est parfois abrégée. Le nombre de jours de retard s'affiche quand le serveur le sert ; un rappel dépassé garde sa date. |
| Liste au téléphone | 390 × 844 | PROCHE | 5 leads entiers au lieu de 8 (lignes de 75 à 77 px) : en-tête de l'ERP, barre d'onglets et réserve du bouton flottant « Nouveau lead ». |
| Barre de sélection | 1440 × 900 | PROCHE | Elle remplace les filtres. À 390 elle tient sur deux lignes (104 px au lieu de 141) : compte et « Annuler », puis Responsable, Étape, Archiver et « ⋯ », qui contient Exporter Excel et les autres gestes. La maquette ne montre pas de sélection. |
| Panneau de filtres | 1440 × 900 | PROCHE | La maquette liste des rubriques à sous-menus ; le construit montre cinq champs et « Plus de filtres ». |
| Création courte | 1440 × 900 | ÉLOIGNÉ | La maquette n'a que l'entrée « Saisie express » de son menu « ⋯ », pas de formulaire : rien à comparer. |

## Mesures dans la coque actuelle de l'ERP

Le menu et le bandeau de l'ERP sont gardés : les limites de hauteur du cahier se lisent dans cette coque.
Mesuré par script, données inventées, deux cartes portant « Devis expiré », aucune « Rappel demandé » (une telle fiche ajoute une ligne à sa carte et à sa ligne). Un rappel dépassé porte sa ligne du tableau à 46 px.

| Mesure | 1440 × 900 | 1366 × 768 | 390 × 844 |
|---|---|---|---|
| Haut de la première carte « Par étape » (px) | 283 | 275 | 378 (non remesuré) |
| Cartes entières par colonne (quatre colonnes) | 4, 4, 3, 4 | 3, 3, 3, 3 | 3 (non remesuré) |
| Lignes entières du tableau | 14 (38 et 46 px) | 10 (38 et 46 px) | sans objet |
| Leads entiers au téléphone | sans objet | sans objet | 5 (75 à 77 px) |
| Défilement latéral | 0 | 0 | 0 |

Au tableau, les colonnes par défaut et « Actions » tiennent sans défilement latéral. Sous 1440 px, l'icône d'appel à
côté du numéro est retirée tant que « Actions » est affichée ; le numéro reste le lien d'appel.

## Où se retrouve ce qui a quitté la carte

**DÉCISION du fondateur (28/12)** : la carte « Par étape » reste comme la maquette, sans score, étiquettes, montant ni ancienneté. Ce n'est plus une perte à trancher ; « Devis expiré » reste (décision antérieure). Le code n'en affichait déjà plus aucun : rien n'a été retiré. Le tableau ci-dessous dit où les retrouver. « Colonne masquée » = à ajouter par « Colonnes » ; au téléphone les
colonnes ne s'affichent pas (`views/LigneLead.jsx:513`). Chemins sous `frontend/src/` ; `views/` =
`pages/crm/leads/views/`, `workspace/` = `features/crm/workspace/`.

| Retiré de la carte | À l'ordinateur | Au téléphone |
|---|---|---|
| Score | colonne masquée « Score » (`views/colonnesLeads.js:65`) ; filtre « Score chaud / froid » (`pages/crm/leads/FilterBar.jsx:347`) ; fiche, avec ses raisons (`workspace/IdentityRail.jsx:631`) | fiche, filtre |
| Étiquettes | colonne masquée « Tags » (`views/colonnesLeads.js:87`) ; filtre (`pages/crm/leads/FilterBar.jsx:340`) ; fiche (`workspace/sections/SectionPipeline.jsx:613`) | fiche, filtre |
| Ancienneté dans l'étape | fiche, « depuis N j » (`workspace/StageControl.jsx:66`) ; sur la carte, seulement le liseré rouge et son infobulle ; aucune colonne ; le niveau « commence à traîner » : nulle part sur la carte ni la liste | fiche |
| Icône « toit épinglé / contour tracé » | fiche seulement (`workspace/IdentityRail.jsx:755`) | fiche seulement |
| Icône « facture saisie » | colonne « Hiver, MAD » (`views/colonnesLeads.js:55`) ; fiche (`workspace/IdentityRail.jsx:764`) | fiche seulement |
| Icône « prêt à deviser » | bouton « Devis auto » au survol de la carte (`views/LeadCardSouris.jsx`) ou de la ligne (`views/LigneLead.jsx:417`), grisé s'il manque quelque chose ; fiche (`workspace/IdentityRail.jsx:772`) | « Devis auto » du menu « ⋯ » ; fiche |
| Montant (devis ou estimé) | fiche (`workspace/IdentityRail.jsx:835`) | fiche |
| Canal | colonne masquée « Canal » (`views/colonnesLeads.js:70`) ; fiche (`workspace/sections/SectionPipeline.jsx:561`) | fiche |

## Ce qui change pour la commerciale

- La liste s'ouvre sur « À traiter » : ni Froid, ni Signé, ni perdus, ni archivés. Les demander les montre ; la recherche les retrouve tous.
- Les leads sont rangés par urgence : En retard, Aujourd'hui, Rien de prévu, Plus tard. Le retard est celui que dit le serveur.
- Aucun nombre n'est écrit tant que la liste n'est pas lue en entier.
- Le nom d'un lead est un lien (nouvel onglet possible). Cocher des lignes remplace les filtres par les actions de masse.
- Un lead « Ne plus contacter » est marqué sur la ligne et la carte ; WhatsApp n'y est plus proposé, Appeler reste.
- La colonne « Actions » est affichée d'emblée : à l'ordinateur « × » (Marquer perdu) est sur la ligne et le menu « ⋯ » apparaît au survol ; au téléphone, WhatsApp, Appeler et « ⋯ » sont sur un seul rang et « Marquer perdu » est dans « ⋯ » ; « Colonnes » permet de masquer la colonne.
- « Dernier contact » n'est plus affichée d'emblée ; « Colonnes » permet de l'ajouter.
- Un rappel dépassé montre d'abord l'action, en entier, puis la date courte (« 22 déc. »).
- La carte « Par étape » redit « Devis expiré ».
- Le liseré rouge d'une carte dit, au survol et au lecteur d'écran, depuis combien de jours la fiche stagne.
- Kanban : en faisant défiler, les titres de colonne restent lisibles, les cartes passent dessous.
- « Rappel demandé » reste écrit quand une action est prévue, sur la carte et sur la ligne.
- Le bouton « ⋯ » du haut montre le nombre de groupes de doublons sans l'ouvrir.
- Kanban : les montants par étape se lisent dans Prévision et Graphiques, plus en tête de colonne.
- Téléphone : un lead en trois lignes, WhatsApp et Appeler sous le pouce, recherche toujours visible.

## À trancher par le fondateur

- « Effacer les filtres » : après un filtre qui fait quitter « À traiter » (Signé, Froid, perdus, archivés), on arrive sur tous les leads actifs et non sur « À traiter ».

## Relectures

Trois relectures indépendantes ; la dernière (tête c6e7ed310a) ne laissait qu'un défaut bloquant (total faux dans l'en-tête de la fiche sur liste incomplète), corrigé depuis avec son test. Non couvert : vrai serveur, vrai téléphone, tablette, glisser-déposer, parcours Playwright.
