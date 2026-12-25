# Lot 5, lane serveur : rapport (25/12/2026)

Branche poussée : `claude/focused-ritchie-d22ac9`, partie de `origin/dev-l5-chantiers-lot5` (c9a36af2f3). Le nom demandé, `lane/l5ch5-serveur`, n'est pas poussé : cette session n'a le droit de pousser que sur sa propre branche tant que le fondateur n'a pas dit oui. Aucune PR, aucune fusion, aucun déploiement, aucune case cochée, ni docker ni base de test.

## Par tâche

| Tâche | Commits | Fait | Reste |
|---|---|---|---|
| D-CHL5-73 (ASEC97) | 660f39af7a, 347e7d1016 | Seul un Directeur réinitialise le mot de passe d'un Directeur, même quand son rôle est suspendu par un accès d'urgence ; personne ne s'accorde l'accès d'urgence, Directeur compris ; les deux écrans grisent le geste et disent pourquoi. Décision au registre, tâche ASEC97 au plan Sécurité | Preuve en direct ; troisième détour (question 1) |
| ACHT1984 | aucun | Rien n'est construit : la tâche est une colonne nouvelle, donc une migration | Attend la réponse à la question 2 |
| APOD80 | 4ea29c141a | Un devis accepté modifié par le Directeur émet `devis_modifie_apres_acceptation` une fois par geste ; un acte émis non signé qui ne dit plus la même vente (prix, échéancier, matériel) redevient un brouillon et son lien ne vaut plus ; un acte signé ne bouge pas | Trois limites ci-dessous ; preuve en direct |
| D3 archive du technicien | 8947c29287 | L'archive suit la portée de la fiche : qui ouvre la fiche ouvre son archive | Preuve en direct |
| D4 aperçu refusé | 556c514f1e | Le serveur dit pièce par pièce si sa propre route s'ouvre à ce compte (`pdf_permis`) ; sinon « Non ouvert à votre profil » ; l'export suit son droit (`export_permis`) | Preuve en direct |
| D5 pack de remise | 3e866d49df | Un seul compte, celui de la liste affichée ; les pièces facultatives sont dites non comptées | Preuve en direct |
| D-CHL5-65 journal | 709e2cafba, 58d5b2bf1c, 83782b8d27 | Commission, récompense de parrainage et prix cible : absents du journal des réglages, du journal des Rapports (écran et xlsx) et du journal général pour tout autre qu'un Directeur | Preuve en direct |

## Limites d'APOD80

- Le matériel d'un acte vient de la nomenclature gelée du chantier. Une ligne échangée à prix égal ne rouvre l'acte qu'une fois cette nomenclature regelée.
- Sur une modification ligne à ligne, l'acte est repris après l'enregistrement et le recalcul de l'étude (jusqu'à 30 s environ, lu dans le code, non mesuré). Pendant ce temps l'acte à l'ancien prix reste signable : la garde de signature ne compare pas à la vente du moment.
- APOD31 (copie de la version acceptée) n'est pas construite ; APOD80 est livrée sans elle. L'abonné du CRM (APOD25) non plus.
- Effet de bord voulu : ajouter les lignes électriques à un devis envoyé est désormais tracé comme une correction.

## Tests

- Sans base : 39 verts sur les modules touchés, puis 5 verts pour ASEC97. Rouges sur l'ancien code : 2 pour le mot de passe, 1 pour l'accès d'urgence.
- Écrans : 217 verts sur `pages/admin`, `pages/reporting` et `installations/reception`. eslint sans erreur.
- `backend-lint-fast` : 59 gardes, vertes. `lint-imports` 22 sur 22. Aucune migration manquante. Description d'API à jour, sans avertissement. `check_decisions`, `check_ownership`, `check_ancres_taches`, `check_forme_code` verts.
- **Jamais joués ici : tous les tests qui demandent une base** (les classes `TestCase` des nouveaux fichiers). La CI les jouera pour la première fois.
- Conflit résolu : `DocumentsArchive.jsx`, touché aussi par la lane écrans (aperçu partagé gardé, règle D4 posée dessus).

## Relecture de sécurité

Relecture adverse de D-CHL5-73 : verdict **partiel**. Les deux gestes directs sont fermés, aucun appel légitime cassé. Tout est lu dans le code, aucun enchaînement n'a été exécuté. Restent ouverts :

- **F1, bloquant.** Accès d'urgence accordé à un second compte : ce compte a les pouvoirs du Directeur et peut donner le rôle pour de bon (`identity/breakglass.py`, question 1).
- **F2.** Un Administrateur retire d'abord le rôle à un Directeur (fiche du compte, revue d'accès ou rôle par défaut d'une fonction), puis réinitialise son mot de passe : la règle ne le protège plus. Rien ne protège non plus le dernier Directeur (`est_dernier_proprietaire` compte aussi les Administrateurs). Question 4.
- **F3, à prouver par un test.** Si le rôle d'avant est supprimé pendant l'accès d'urgence, la révocation échouerait en silence et l'accès ne finirait pas.
- **F4.** La révocation rend le rôle d'avant, même si un Directeur l'a changé entre-temps.

Donner le rôle système Administrateur pendant l'accès d'urgence, au lieu de vider le rôle, fermerait F1 et F3 (avis du relecteur).

## Trouvé hors périmètre, non corrigé

1. **Prioritaire.** Le journal général semble laisser lire un prix d'achat à qui a « Voir le journal » : `CHAMPS_SOUS_DROIT` (`apps/audit/serializers.py`) ne ferme ni `stock.produit.prix_achat` ni les prix fournisseurs, alors que le journal enregistre bien l'ancien et le nouveau prix d'achat (`tests_astk_modeles_suivis_catalogue.py`, tarif fournisseur). Lu, pas exécuté.
2. `support_bundle_view` (`apps/adminops/views.py`) trie sur `created_at`, champ absent du modèle.
3. Un Commercial qui n'a que `ventes_voir` ouvre la page du chantier mais son archive répond 403.
4. Le Technicien voit encore, dans l'archive, le type, la référence et la date des devis et factures, sans montant ni lien.
5. Le journal de l'admin Django n'applique pas D-CHL5-65.

## Questions au fondateur, avec l'hypothèse tenue en attendant

1. **Accès d'urgence accordé à un second compte.** Un Administrateur peut encore devenir Directeur en l'accordant à un autre compte qu'il contrôle. Options : l'accès d'urgence donne les droits d'Administrateur, et un Directeur dépanné garde son rôle (recommandé) ; seul un Directeur l'accorde ; laisser. *Hypothèse : rien n'est changé.*
2. **Colonne d'ACHT1984.** Une colonne sur les lignes « Consommé » dit si la quantité vient des numéros de série ou d'une saisie ; les consommations déjà validées ne bougent pas. Options : ajouter la colonne (recommandé) ; pas maintenant. *Hypothèse : pas construit.*
3. **Branche.** Pousser aussi sur `lane/l5ch5-serveur`. *Hypothèse : non, tout est sur `claude/focused-ritchie-d22ac9`.*
4. **Retirer le rôle Directeur.** Options : seul un Directeur retire ce rôle, et jamais au dernier (recommandé) ; laisser. *Hypothèse : rien n'est changé.*
