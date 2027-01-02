# Rôles et connexion : suites du rejeu de la PR 1836 (02/01/2027)

Branche `l5-pp/roles-lot2`, sans PR. Le fichier `revues/pr4/rejeu/constats.md` n'est pas sur `origin/l5-pp/notes` : travail fait d'après le message du bureau seul.

**(a) Compte fermé qui se reconnecte : discrétion voulue, aucun code changé**
- TR-13 et TR-14 : même réponse pour tous tant que l'on n'est pas entré. Mauvais mot de passe : `test_un_mauvais_mot_de_passe_ne_dit_rien_du_compte` (compte fermé compris).
- Il manquait le BON mot de passe sur un compte fermé ou à l'accès terminé : ajouté, `test_bon_mdp_compte_ferme_meme_401_que_faux`, vert sans correction.

**(b) F3 : un compte portail n'est plus un employé**
- Écran « Utilisateurs » : « Équipe » d'un côté, « Clients et partenaires » de l'autre (visible s'il y en a). Le bandeau du seul administrateur et le total ne comptent que l'équipe.
- Fiche : « Accès client — Omar Alami », sans rôle, fonction ni responsable, et ces champs ne partent plus au serveur. Désactiver et changer le mot de passe restent possibles.
- Serveur : un rôle de l'équipe et l'accès d'urgence étaient déjà refusés. Fermés en plus : « aucun rôle » et rôle vide, fonction, responsable d'une personne, chef ou membre d'une équipe de l'organisation, responsable d'un département, retrait de rôle par l'annuaire ou par la revue des accès, et `init_roles`, qui donnait un rôle de l'équipe à un compte portail sans rôle.
- Tests : `test_aucun_detour_n_en_fait_un_collegue`, `test_il_n_entre_ni_dans_une_equipe_ni_a_sa_tete`, et un test de l'écran.
- « Équipe » de Paramètres propose encore ces comptes : `demande-parametres-equipe-sans-portail.md`. Équipes commerciales et de terrain : refus du serveur non vérifié (CRM, Chantiers).

**(c) « Mot de passe oublié », joué sur la base locale (390 px, courriels écrits en fichiers)**
- Identifiant connu et inconnu : même réponse, même écran ; un seul courriel part, pour le connu.
- Lien expiré (échéance reculée en base) : « Ce lien a expiré », et « Renvoyer un lien » en envoie un qui marche.
- Lien suivi : jeton retiré de l'adresse, mot de passe trop court refusé, puis changé ; l'ancien est refusé, le nouveau accepté, l'autre appareil déconnecté.
- Lien ouvert deux fois : « Ce lien a déjà servi ». Lien inventé : refusé.
- **Réserve** : au premier passage, l'écran « a déjà servi » ne s'est pas affiché en 30 s. Les 6 passages suivants l'ont affiché. Cause non établie.
- **Constat, non corrigé** : le champ n'accepte que l'identifiant. Qui tape son adresse e-mail, même connue, lit « un lien vient de partir » et ne reçoit rien. À trancher : accepter l'adresse quand elle désigne un seul compte, ou le dire sous le champ.
- Non joué : envoi par un vrai serveur de courriel.

**Contrôles**
- `authentication`, `roles`, `identity`, `accessreview` : 1 082 tests, 2 échecs locaux déjà connus (`test_makemigrations_roles_sans_changement`, `test_html_variant_lists_six_screens`).
- Écran (`pages/admin`, `features/auth`) : 162 tests verts ; eslint, flake8 et 23 contrats d'import verts.
- Forme du code : 2 constats d'autres sessions (`apps/sav/services.py`, `read_modify_write_allow.txt`). `views.py` n'a pas changé.
- Gardes rapides : 5 rouges, aucun dans mes fichiers : `useBrouillon.js` (catch vide), `etat_minimal` jamais appelé (garde et son test), `pwsh` absent ici, et `test_feuille_neuve_jugee_par_les_tests_de_logique_pure` (cause non établie, déjà rouge avant).
- Aucune migration. Captures : `captures-suites-1836/`.
