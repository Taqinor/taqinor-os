# Lot 5, lane serveur : rapport (26/12/2026)

Branche `lane/l5ch5-serveur`, partie de `origin/dev-l5-chantiers-lot5` (6054d5d5d2). Aucune PR, aucune fusion, aucun déploiement, aucune case cochée, ni docker ni base de test.

La session des tâches transverses avait déjà livré sur cette base D-CHL5-73, APOD80, D3, D4, D5 et le journal des réglages (D-CHL5-65). Cette session avait construit les mêmes : **sa version a été écartée, celle de la base est gardée** (commit de reprise afbf200463, dont l'arbre est celui de la base). Ne reste ici que ce qui manquait.

## Par tâche

| Tâche | Commits | Fait | Reste |
|---|---|---|---|
| ASEC97, D-CHL5-77 | d8aab0b515 | L'accès d'urgence pose le rôle « Administrateur », jamais « aucun rôle » (qui valait Directeur). Un Directeur dépanné garde le sien. À l'échéance le rôle d'avant revient ; s'il a été supprimé, « Utilisateur » ; s'il a été changé entre-temps, rien n'est écrasé | Preuve en direct |
| ASEC97, D-CHL5-78 | d8aab0b515 | Le rôle « Directeur » ne se retire que par un Directeur, jamais au dernier : fiche du compte, revue d'accès, rôle par défaut d'une fonction, annuaire externe. L'écran grise le rôle et dit pourquoi | Preuve en direct |
@@ACHT1984@@

Corrigé en passant : enregistrer la fiche d'un propriétaire sans rôle lui retirait sans bruit son palier d'administrateur.

## Tests

- ASEC97, sans base : 7 tests, rouges sur la base (3 échecs, 4 erreurs car la règle n'existait pas), verts maintenant ; 18 verts avec les modules voisins. Écran : 64 verts sur `pages/admin`. eslint et flake8 sans erreur sur les fichiers touchés, `lint-imports` 22 sur 22, `check_decisions`, `check_ancres_taches`, `check_ownership`, `check_forme_code` verts, description d'API à jour.
- **Jamais joués ici : les tests qui demandent une base** (6 pour ASEC97). La CI les jouera pour la première fois.
@@TESTS@@

## Décisions du fondateur du 26/12/2026

- D-CHL5-77 : l'accès d'urgence donne les droits d'Administrateur.
- D-CHL5-78 : un Directeur seulement retire le rôle Directeur, jamais au dernier.
- Migration d'ACHT1984 acceptée.
- Poussée sur `lane/l5ch5-serveur` acceptée.

## Non corrigé, à traiter

1. **Prioritaire.** Un prix d'achat est lisible dans le journal général avec le seul droit « Voir le journal » : `CHAMPS_SOUS_DROIT` (`apps/audit/serializers.py`) ne ferme ni le prix d'achat d'un produit ni celui d'un fournisseur, et le journal les enregistre (`tests_astk_modeles_suivis_catalogue.py`). Lu, pas exécuté.
2. Un Administrateur peut toujours désactiver un Directeur, ou le supprimer s'il n'a laissé aucune trace (hors de D-CHL5-78, qui parle du rôle).
3. `support_bundle_view` (`apps/adminops/views.py`) trie sur `created_at`, champ absent du modèle. Lu, pas exécuté.
