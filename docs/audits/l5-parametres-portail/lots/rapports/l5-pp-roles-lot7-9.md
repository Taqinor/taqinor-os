# Rôles et connexion, lots 7 à 9 et vie d'un compte

Branche `l5-pp/roles-lot2`, `l5-pp/pr3-lots` fusionnée. Aucune pull request. Critique finale à faire avant la fusion (surface de sécurité).

## Lots 7 à 9, et restes du tri
- Lot 7 (58, 59, 61, 62) : une page refusée nomme le droit qui manque ; une application où rien ne s'ouvre quitte le menu. TR-61 touche `inventaire_annuel.py` (Stock) : une vraie fuite y est fermée.
- Lot 8 (65 à 68, 71, 79) : « Mes appareils », « Déconnecter tous les autres appareils », activation du code en deux temps. « Ne plus demander pendant 30 jours » reste éteint par défaut.
- Lot 9 (73 à 77) : dernier jour d'accès (migration `0039`, additive), constats de revue, accès d'urgence, mots simples.
- Fusion : `MesAppareilsView` réservée aux comptes internes, comme `FermerLesAutresView` ; les deux concordent.
- `ci.yml` : les tests d'écran partent aussi quand `permissions_registre.py` change.
- Tuiles retirées : Magasinier (SAV, CRM, Documents), Utilisateur (Documents), Admin RH (Stock, SAV, CRM, Ventes, Chantiers), Admin Ventes (SAV), rôles de portail.

## Vie d'un compte, jouée sur un vrai navigateur
Quatre personnes (Commercial, Technicien, Commercial responsable, Magasinier), à 390 px et à 1440 px : invitée, première connexion, mot de passe oublié puis changé, appareils et déconnexion à distance, rôle changé, compte désactivé, société suspendue puis rouverte. Huit passages complets, aucune erreur 500, aucun débordement. Captures : `captures-roles-l5/`.

| N° | Constat | Corrigé |
|---|---|---|
| PV-1 | Société suspendue : la page restait ouverte sous seize avis identiques | l'écran s'arrête une fois, garde la saisie, repart sur place |
| PV-2 | Rôle réduit : ancien menu et refus en série jusqu'au rechargement | le profil est relu au premier refus, la personne est prévenue |
| PV-3 | Compte désactivé : « reconnectez-vous », puis « mot de passe incorrect » | « Votre compte est fermé », pour le seul porteur d'un jeton signé |
| PV-4 | Rôle élargi : invisible jusqu'au rechargement | le profil est relu au retour sur l'onglet |
| PV-5 | « Mes appareils » au bureau : texte collé au bord | marge rendue |
| PV-6 | Changer un rôle : droits perdus cachés sous une petite liste | la fiche entière défile |
| PV-7 | Fiche au téléphone coupée avant le bas de l'écran | hauteur des fenêtres communes |

Aucun droit élargi, aucun code HTTP changé ; seuls des codes de raison s'ajoutent aux refus.

## Vérifié
- Serveur, `authentication`, `accessreview`, `identity`, `roles` : deux rouges, connus avec les réglages rapides d'ici (`test_html_variant_lists_six_screens`, `test_makemigrations_roles_sans_changement`).
- Écran : les 20 417 tests vitest et les 4 581 tests node ; trois essais suivaient l'ancienne fenêtre, corrigés puis rejoués verts. Construction de production passée.
- Gardes `scripts/check_*.py` : quatre rouges trouvés et corrigés (taille de page, horloge, source relue, placement : trois fichiers justifiés dans `tests-neufs.md`).
- e2e : la fiche au téléphone passe ; `employees.spec` s'arrête à l'envoi de la photo (pas de stockage de fichiers ici).
- Non joué : reste de la suite e2e, envoi réel d'un courriel (écrit dans un fichier), `nginx -t`.

## Laissé
- TR-06 : exige d'écrire dans Ventes et SAV, tenus par d'autres sessions. TR-63 : chaque écriture doit être refusée par le serveur, à concevoir à part.
- TR-08 est déjà construit (ATCH64, `apps/taches/auth_jeton.py`). Par classe : 14, 53, 54 (A), 64 (E), 56 (F), 18, 27, 57, 60, 69, 70, 72, 80 (H), 78 (I).

## Questions pour Reda
Décision 2 (longueur du mot de passe), 7 (Directeur et « Mot de passe oublié »), 8 (fixer le mot de passe d'un autre ; TR-27 attend).
