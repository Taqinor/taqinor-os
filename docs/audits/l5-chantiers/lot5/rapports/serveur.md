# Lot 5, lane serveur : rapport (26/12/2026)

Branche `lane/l5ch5-serveur`, partie de `origin/dev-l5-chantiers-lot5` (6054d5d5d2). Aucune PR, aucune fusion, aucun déploiement, aucune case cochée, ni docker ni base de test.

La session des tâches transverses avait déjà livré sur cette base D-CHL5-73, APOD80, D3, D4, D5 et le journal des réglages (D-CHL5-65). Cette session avait construit les mêmes : **sa version a été écartée, celle de la base est gardée** (commit de reprise afbf200463, dont l'arbre est celui de la base). Ne reste ici que ce qui manquait.

## Par tâche

| Tâche | Commits | Fait | Reste |
|---|---|---|---|
| ASEC97, D-CHL5-77 | d8aab0b515 | L'accès d'urgence pose le rôle « Administrateur », jamais « aucun rôle » (qui valait Directeur). Un Directeur dépanné garde le sien. À l'échéance le rôle d'avant revient ; s'il a été supprimé, « Utilisateur » ; s'il a été changé entre-temps, rien n'est écrasé | Preuve en direct |
| ASEC97, D-CHL5-78 | d8aab0b515 | Le rôle « Directeur » ne se retire que par un Directeur, jamais au dernier : fiche du compte, revue d'accès, rôle par défaut d'une fonction, annuaire externe. L'écran grise le rôle et dit pourquoi | Preuve en direct |
| ACHT1984 | 10a958ddd3, a9c769f51d, db7a30d254, puis D-CHL5-86 | La quantité posée des panneaux et des onduleurs est le compte des numéros de série du chantier (96 relevés sur 216 : 96). Elle ne se tape plus ; sans aucun numéro, saisie à la main comme avant. Une réconciliation validée n'est jamais recalculée ; un passage suivant ne compte que les numéros nouveaux. Migration 0149, additive : colonne `quantite_source`, lignes existantes en « saisie » | Migration jouée sur une vraie base, sortie de stock réelle, écran vu en direct |

Corrigé en passant : enregistrer la fiche d'un propriétaire sans rôle lui retirait sans bruit son palier d'administrateur.

## Tests

- ASEC97, sans base : 7 tests, rouges sur la base (3 échecs, 4 erreurs car la règle n'existait pas), verts maintenant ; 18 verts avec les modules voisins. Écran : 64 verts sur `pages/admin`. eslint et flake8 sans erreur sur les fichiers touchés, `lint-imports` 22 sur 22, `check_decisions`, `check_ancres_taches`, `check_ownership`, `check_forme_code` verts, description d'API à jour.
- **Jamais joués ici : les tests qui demandent une base** (6 pour ASEC97). La CI les jouera pour la première fois.
  S'y ajoutent 6 tests d'ACHT1984 avec base, qui prouvent la sortie de stock.
- ACHT1984, sans base : rouge d'abord (10 échecs, 5 erreurs, dit par la lane), puis vert. 67 tests sans base verts après la reprise de la base, puis 58 après D-CHL5-86 (modules chantiers). Écran, `features/installations` et `pages/admin` : 1353 verts, puis 1290 sur `features/installations` seul après D-CHL5-86. `makemigrations --check` : rien à ajouter. `backend-lint-fast` : 59 gardes vertes avant la dernière reprise de la base ; depuis, une rouge qui ne vient pas de cette lane (voir la fin).

## Limites connues d'ACHT1984

- Un appareil sans numéro lisible s'ajoute à la main sur sa propre ligne, justification obligatoire (400 au champ sinon) : D-CHL5-86. Il sort du stock avec les autres ; le client lit un seul nombre, le bureau lit les deux lignes. Si son numéro est relevé APRÈS la validation, il compte une seconde fois au passage suivant. L'ajout demande le réseau (pas de file hors ligne).
- Après un passage validé à la main, un dépassement du prévu n'est pas compté, pour ne jamais sortir deux fois le même matériel.
- Un numéro retiré après validation fait compter une unité de moins au passage suivant.
- Taille : 204 lignes nettes hors tests, au-dessus de la cible de 160.

## Décisions du fondateur du 26/12/2026

Enregistrées sous les numéros 84 et 85 : 77 à 83 ont été pris entre-temps sur la base (le message du commit d8aab0b515 dit encore 77 et 78).

- D-CHL5-77 : l'accès d'urgence donne les droits d'Administrateur.
- D-CHL5-78 : un Directeur seulement retire le rôle Directeur, jamais au dernier.
- Migration d'ACHT1984 acceptée.
- D-CHL5-86 : un appareil sans numéro lisible s'ajoute à la main, avec justification.
- Poussée sur `lane/l5ch5-serveur` acceptée.

## Non corrigé, à traiter

1. **Prioritaire.** Un prix d'achat est lisible dans le journal général avec le seul droit « Voir le journal » : `CHAMPS_SOUS_DROIT` (`apps/audit/serializers.py`) ne ferme ni le prix d'achat d'un produit ni celui d'un fournisseur, et le journal les enregistre (`tests_astk_modeles_suivis_catalogue.py`). Lu, pas exécuté.
2. Un Administrateur peut toujours désactiver un Directeur, ou le supprimer s'il n'a laissé aucune trace (hors de D-CHL5-78, qui parle du rôle).
3. `support_bundle_view` (`apps/adminops/views.py`) trie sur `created_at`, champ absent du modèle. Lu, pas exécuté.
4. **Garde rouge venue de la base** : `scripts/check_naive_datetime.py` refuse `BonCommandeFournisseur.envoye_le` (`apps/achats/models.py`, ACHT1960, lane écrans), un `DateField` au nom d'horodatage. La CI sera rouge tant que la lane écrans ne l'a pas réglé. Les 58 autres gardes de `backend-lint-fast` sont vertes après la reprise de la base.
