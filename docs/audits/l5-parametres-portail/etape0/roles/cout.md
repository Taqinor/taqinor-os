# Étape 0 — Rôles et connexion : coût des tâches courantes (ligne de base)

Lecture du 01/01/2027, `http://127.0.0.1:5261`, données de démonstration, bureau 1440×900. Les clics sont comptés sur le
chemin observé depuis la grille des applications ; les temps sont ceux des scripts (jusqu'au calme réseau, attentes fixes
comprises quand c'est dit) sur une pile locale : ils ne valent que pour comparer avant et après.

## Tâches

| Tâche | Rôle | Clics | Saisies | Écrans | Attente mesurée | Où l'on hésite |
|---|---|---|---|---|---|---|
| 1. Se connecter | tous | 2 (dont 1 pour entrer dans le champ) | 2 | 1 → grille | 2,7 s (directeur) ; page chargée en 0,7 s ; refus en 0,9 s | Message de refus (RC-13) ; rien si oubli |
| 2. Se déconnecter | tous | 2 | 0 | 1 | 0,14 s | Non |
| 3. Changer son mot de passe | directeur, responsable | 4 + deux défilements | 3 | 3 | envoi non joué | Trouver l'onglet (RC-06), puis le bas de page (RC-08) |
| 3 bis. Idem | commercial, technicien | 1 (valider) + taper l'adresse | 3 | 1 | envoi non joué | Aucun chemin à l'écran (RC-07) |
| 4. Voir ses sessions, activer la 2FA | directeur, responsable | 3 + un défilement | 0 avant activation | 2 | non chronométrable isolément | Recherche muette |
| 4 bis. Idem | commercial, technicien | impossible | — | — | — | PP-01 |
| 5. Savoir ce qu'un rôle permet | directeur, responsable | 5 (menu, Paramètres, Rôles, ⋮, Modifier) puis 6 écrans de lecture | 0 | 3 | éditeur ouvert en 1,1 s | 92 codes bruts (RC-03) |
| 6. Comparer deux rôles | directeur, responsable | pas de fonction : 2 × (⋮, Modifier), Annuler en bas entre les deux | 0 | 1, environ 11 000 px à lire | 1,1 s par ouverture | Tout est de mémoire |
| 7. Créer un rôle à partir d'un autre | directeur, responsable | impossible par copie ; à la main : « Nouveau rôle », une case par droit (41 pour refaire Commercial), « Créer le rôle » en bas | 1 | 1 | enregistrement 0,3 s | Relire le modèle dans un autre éditeur (RC-04) |
| 8. Créer un utilisateur avec un rôle | directeur, responsable | 5 environ (menu, Utilisateurs, Nouvel utilisateur, liste Rôle, choix) + Créer | 2 obligatoires, jusqu'à 6 champs texte | 1 | 2,0 s | Mot de passe (RC-12) |
| 9. Changer le rôle d'un utilisateur | directeur, responsable | 6 (menu, Utilisateurs, crayon, liste, choix, valider) | 0 | 1 | 1,2 s | Effet chez la personne : non mesuré |
| 10. Désactiver un compte | directeur, responsable | 3 avec l'icône de survol (menu, Utilisateurs, icône) ; 0 confirmation | 0 | 1 | immédiat à l'œil, non chronométré | Aucun message : a-t-il pris ? (RC-01) |
| 11. Supprimer un compte déjà connecté | directeur, responsable | 5 puis 1 (« Désactiver le compte ») | 0 | 1 | refus visible entre 0,5 et 2,5 s | Message technique (RC-09) |
| 12. Supprimer un rôle sans porteur | directeur, responsable | 5 (menu, Paramètres, Rôles, ⋮, Supprimer) + confirmation | 0 | 2 | non chronométré | Non |

Essai complet du compte neuf : connexion et arrivée 4,7 s, dont 2,5 s d'attente fixe du script.

## Compter les droits
- 16 rôles livrés, tous « Système » ; de 1 à 148 permissions (Administrateur 145, Directeur 148, Responsable 92,
  Commercial 41, Technicien 34, Admin Ventes 30).
- L'inventaire compte 151 codes. À l'écran : 167 à 170 cases (droits et applications), 59 droits libellés en 15 groupes,
  92 codes bruts sous « AUTRES ».
- Technicien responsable 57, Commercial responsable 62 : la différence avec le rôle de base ne se lit nulle part.

## L'écran de connexion
- Libellés « Nom d'utilisateur », « Mot de passe », œil « Afficher », « Se connecter », « Retour à l'accueil ».
- Aucun « Mot de passe oublié » ni phrase d'aide.
- Champs hauts de 47 px, bouton 49 px ; œil 18 px au bureau, 44 px au téléphone. Texte saisi en 14 px au téléphone
  (zoom automatique sur iPhone : à vérifier).
- Pas de curseur placé d'office ; les champs gardent leur valeur après un refus.

## Fin de session
Déconnexion → `/login` ; « Précédent » reste sur `/login` ; `/chantiers` renvoie à `/login?next=%2Fchantiers`.
Retour à la page demandée après reconnexion : non essayé. Expiration automatique d'une session : non essayée.
