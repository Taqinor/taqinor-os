# Rôles et connexion, lots 5 et 6

Branche `l5-pp/roles-lot2`, après la fusion de `l5-pp/pr3-lots`. Aucune pull request. Critique finale à faire avant la fusion (surface de sécurité).

## Fusion avec Paramètres
- `SecuriteCompteSection` : mise en page de Paramètres, comportement du mot de passe gardé. La liste des appareils n'y est plus : un lien mène à « Mes appareils ».
- `lireAppareil.js` (TP-05) n'avait plus d'usage : retiré avec son test, le serveur nomme déjà l'appareil.
- Le rappel « définir son responsable direct » mène à la fiche de la personne, non à Paramètres → Équipe.

## Lot 5 (TR-41 à 47) : un rôle se lit
- 151 droits nommés en français, 36 domaines. Un rôle dit ce qu'il voit, fait, ne fait jamais ; puis le détail replié, avec recherche.
- Un rôle livré se lit et se copie ; il ne se modifie plus à l'écran. Le serveur n'a pas changé là-dessus.
- Les rôles sans personne tiennent sur une ligne. Une copie demande un nom et cite le rôle voisin.
- Serveur : un rôle sans aucun droit est refusé (TR-47).
- Le tableau des rôles est remplacé par une liste : son export et sa recherche de rôles disparaissent.

## Lot 6 (TR-48 à 52, 55) : changer un rôle sans surprise
- TR-48 : deux rôles côte à côte, les différences seules ; l'adresse se partage.
- TR-49 : la fiche dit ce que la personne gagne et perd ; le bouton nomme le geste ; la personne est prévenue.
- TR-50 : enregistrer un rôle porté nomme d'abord les personnes et le changement.
- TR-51 : supprimer un rôle porté donne les noms et demande le remplaçant ; le refus du serveur les nomme aussi.
- TR-52 : un droit qui en demande un autre le dit, sans rien refuser. La règle est vraie pour tous les rôles livrés (test).
- TR-55 : deux passages d'`init_roles` ne changent rien à un rôle de la société (test seul).
- Un commit pour TR-48 à 52 : ils partagent les mêmes écrans.

## Vérifié
- Rejeu réel au bureau (1440 px) et au téléphone (390 px) : lire, copier, comparer, donner un rôle, modifier un rôle porté, supprimer avec remplacement. Les deux messages à la personne sont bien écrits.
- Serveur, `authentication` et `apps.roles` après la fusion : 859 tests, deux rouges connus avec les réglages rapides d'ici (`test_html_variant_lists_six_screens`, `test_makemigrations_roles_sans_changement`).
- Non joué : suite e2e, envoi réel d'un courriel.

## Laissé
- TR-53 et 54 (classe A), 56 (F), 57 (H). TR-27 attend la décision 8.

## Questions pour Reda
1. Décision 2 : longueur minimale du mot de passe.
2. Décision 7 : un Directeur peut-il utiliser « Mot de passe oublié » ?
3. Décision 8 : un administrateur fixe-t-il encore le mot de passe d'une autre personne ?
