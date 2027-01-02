# Rôles et connexion : contrôle après assemblage et comparaison aux maquettes

Branche `l5-pp/roles-lot2`, `l5-pp/pr4-lots` fusionnée. Captures (maquette à gauche, écran réel à droite) : `captures-maquettes-roles/`. Aucun débordement ni erreur de page à 1440 et 390 px.

## 1. Suites sur la base assemblée
| Suite | Résultat |
|---|---|
| authentication, identity, accessreview, roles | 1079 essais, 2 rouges locaux : `test_html_variant_lists_six_screens`, `test_makemigrations_roles_sans_changement` |
| portail, publicapi | 1269 essais, 2 rouges locaux : `test_avec_plan_assigne`, `test_pas_de_migration_induite` |
| écran : features/auth, pages/admin, pages/parametres | 918 essais, 2 rouges, **à corriger par Paramètres** |

Les quatre rouges du serveur existaient avant la fusion et tiennent à ce poste (migrations coupées, fichiers absents) ; à confirmer par la CI. Les deux rouges de l'écran : `ParametresChantier.acht77.test.jsx` monte `EquipeSection` sans routeur alors qu'elle appelle maintenant `useNavigate`. Il suffit de l'entourer d'un `MemoryRouter`. B1 de la critique (`revoke_user_sessions`) est corrigé ici comme dans `l5-pp/pr4-lots`.

Gardes rouges à cause d'autres modules, fichiers identiques dans `l5-pp/pr4-lots` : `features/lien/useBrouillon.js` (erreur avalée en silence) ; `taches/services/planification.py::etat_minimal` (jamais appelé) ; `apps/sav/services.py` (+5 lignes, fichier plafonné) ; `read_modify_write_allow.txt` (+1 entrée). Un essai de `test_ci_guards` (nouvelle feuille de style) est rouge ici, « non jugé : node:test interrompu » : cause non établie, aucun fichier de `scripts/` n'a changé depuis le commit de départ.

## 2. Différences corrigées
- Équipe : colonne e-mail coupée à 1440 ; e-mail et fonction sont masqués au départ, se remettent par « Colonnes », et l'export suit les colonnes affichées. « Vous », « Hier, 17:20 », « Active / Absente », pied « 7 personnes, dont 1 invitée ».
- Désactiver : « Désactiver Karim », « Garder son compte », et la phrase sur la réactivation.
- Rôle : « 1 personne : Salma », « Comparer à un autre rôle ». Comparer : noms, « plus large », « + 2 ».
- Éditeur de rôle : la liste passait sous la barre « Créer le rôle » ; au téléphone la barre tient sur une ligne.
- Mes appareils : « samedi 2 janvier à 18:10 ». Mon compte : prénom, libellés de 11 px passés à 14. Textes de mes écrans à 13 px au moins, sauf composants partagés.
- Connexion : triangle d'erreur. Mot de passe oublié : espace au-dessus de l'enveloppe.

## 3. Différences gardées
- Menu, recherche, onglets « Personnes | Rôles » : coquille de Paramètres.
- « Nadia peut tout régler, sans double vérification » : dans Gouvernance, page des constats (TR-74) ; facultative (D-PP-6).
- Dossiers à confier en désactivant : TR-06, écrit dans Ventes et SAV. « Demander l'accès » : TR-60, décision attendue.
- « Elle peut vous donner un nouveau mot de passe », « + Nouvel utilisateur » : vrais aujourd'hui, décision 8.
- « Donner ce rôle » à côté de la comparaison : le même écart se lit et se valide dans la fiche de la personne. Comptes désactivés : dans la liste, état « Inactif ».
- « En partie » au lieu de « Ses dossiers » : la portée est dite une fois en haut ; le mot du domaine compte les droits ouverts. Phrase de présentation du rôle : tout est calculé (TR-42).
- Refus : lien « Ce que je peux faire » au lieu des tuiles ; titre commun à toutes les pages. Bouton rouge pour désactiver, contour bleu du champ actif, adresse de l'appareil : usage de la maison.
- Composants partagés, à voir par leur propriétaire : champs de 40 px au téléphone (maquette 48), cases de 18 px et étiquettes de 12 px de la liste commune.
- Sans maquette : invitation, fiche, éditeur, accès d'urgence, « Mes droits », « Mes appareils » en page.

## 4. Tâches restantes
- **TR-63, voir comme un rôle : pas construite, une question au fondateur.** Un rôle limité à « ses dossiers » n'a pas de dossiers à lui : montre-t-on des listes vides, ceux du Directeur, ou ceux d'une personne choisie ? Conception prête : marque dans le jeton de séance, rôle de la même société et jamais plus large que le sien, toute écriture refusée, lectures annulées en base à la fin de la requête, bandeau et sortie permanents. Le service d'IA lit le même jeton et doit refuser aussi : il appartient à une autre session.
- TR-06 : Ventes et SAV. Les autres lignes ouvertes attendent une décision.
