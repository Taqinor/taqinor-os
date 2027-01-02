# Documents : accessibilité et vitesse

Mesuré le 02/01/2027 sur l'instance de revue (données inventées), en 1440 × 900 et 390 × 844.

## Vitesse avec 5 000 documents

Un dossier de 2 000 documents, 300 dossiers, 300 documents dans la corbeille, 150 liens de partage.

| Écran | Avant | Après |
|---|---|---|
| Ouvrir le dossier de 2 000 documents, première ligne (1440) | 3 421 ms | 375 ms |
| Idem à 390 | 3 414 ms | 482 ms |
| Corbeille, Directeur | 252 lectures de la base, 365 ms | 3 lectures, 83 ms |
| Recherche par liste de documents, Directeur | 252 lectures, 412 ms | 4 lectures, 91 ms |
| Recherche « contrat essai », Commercial | 139 lectures, 879 ms | 47 lectures, 433 ms |
| Liste d'un dossier, Commercial | 31 lectures, 334 ms | 13 lectures, 250 ms |

- Les 200 premières lignes s'affichent pendant que la suite se lit ; l'écran dit « Lecture de la suite… », puis le total.
- `ged/tests/test_listes_rapides.py` tient huit listes : autant de lectures pour 3 documents que pour 15, sous un plafond.

## Accessibilité

Outil : axe (règles WCAG A, AA et bonnes pratiques), plus un relevé des cibles sous 44 px à 390, et un parcours sans souris.

| Constat | Correction | Test |
|---|---|---|
| ACC-1 : l'arbre des dossiers se disait « arbre » sans répondre aux flèches ; un arrêt de Tab par dossier | un seul arrêt ; ↑ ↓ Début Fin, → ouvre, ← ferme ou remonte | `GedNavigator.test.jsx` « ACC-1 » |
| ACC-2 : une fenêtre fermée renvoyait le curseur en haut de la page | retour au bouton, ou au menu, qui l'a ouverte (16 fichiers) | `ContenuFenetre.test.jsx` |
| ACC-3 : champ de fichier sans nom, lien « cliquez pour choisir » trop pâle (1,79) | nom donné dans Documents et sur les fiches ; texte foncé et souligné | axe |
| ACC-4 : nom lu différent du texte affiché (date d'un lien, « Une autre fiche », « Ouvrir la fiche ») | le nom commence par le texte affiché | tests existants mis à jour |
| ACC-5 : cibles de 18 à 41 px au doigt (cases, noms, recherche, icônes) | 44 px à 390 | relevé |

Les neuf pages publiques du client étaient sans constat axe aux deux largeurs. Le curseur se voit sur les huit arrêts de Tab
relevés dans la bibliothèque.

Restent signalés par axe et laissés : le nom lu d'une pièce trouvée (« nom, d'où elle vient ») diffère du texte affiché,
parce que le texte coupe les noms longs en deux morceaux. Les deux cases
de « Partager » font 18 px, mais leur libellé entier se touche, sur 44.

## Pour le bureau : composants communs, hors de ce module

Non corrigés ici, ils touchent tout l'ERP.

1. Barre des listes à 390 : un bouton sans nom (liens ouverts, corbeille, à classer, approbations, signatures).
2. En-tête vide de la colonne des actions dans les listes (`empty-table-header`).
3. À 390 : recherche globale haute de 40 px, boutons de page larges de 40, « Fermer » des fenêtres large de 24.
4. Fiche lead : ordre des titres, deux zones de même nom ; cibles de 20 à 41 px à 390.
5. Liste des clients à 390 : cases de 18 px, actions larges de 32. Chantiers : vues hautes de 38.
6. Le retour du curseur (ACC-2) manque sans doute aux autres modules dont la fenêtre s'ouvre sans `DialogTrigger` ; le
   composant est `features/ged/ContenuFenetre.jsx`, à remonter dans `ui/` si le bureau le veut.

`ui/FileUpload.jsx`, commun, a changé d'un mot de style : le lien « cliquez pour choisir » est foncé au lieu de doré.

## Tâches décidées

Rien de décidé ne reste à construire dans Documents. Restent DT-34, DT-58 et DT-59 (vrais téléphones), DT-60 (décision du
fondateur) et ADOC170 (acceptation, menée par le bureau).

## Non prouvé

Aucun lecteur d'écran réel n'a été écouté : les noms sont contrôlés par axe et par les tests.
