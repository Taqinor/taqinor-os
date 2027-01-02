# Papiers des sous-traitants : proposition, rien de construit

**En bref.** L'essentiel existe déjà. Dans l'ERP, un sous-traitant **est un fournisseur** de type « service », et la fiche d'un
fournisseur a un onglet de papiers avec dates de fin et alerte 30 jours avant. Il manque quatre choses : un
écran pour créer un sous-traitant, le fichier à côté de la date, la liste des seuls sous-traitants, et l'avertissement au moment de
leur confier un chantier. Je propose de compléter **Stock**, pas de
créer un module.

## Ce qui existe (lu dans le code le 02/01/2027)

| Besoin | État |
|---|---|
| Annuaire des sous-traitants (métier, actif) | À moitié : le serveur sait créer et lister un fournisseur de type « service », **aucun écran ne le fait**. La case « Sous-traitant » de Tiers ne crée pas de fournisseur |
| CNSS, attestation fiscale, registre du commerce, assurance, avec date de fin | Fait : Stock, fiche du fournisseur, onglet Documents |
| « Pièces requises manquantes » | Fait dans l'onglet. La page Conformité des fournisseurs lit **l'autre liste**, celle du dossier d'entrée : les deux peuvent se contredire |
| Alerte 30 jours avant la fin | Faite : les responsables et le Directeur sont prévenus |
| Blocage d'un paiement si un papier est expiré | Existe, **éteint par défaut** ; à laisser éteint (D-PP-3) |
| Le **fichier** du papier | Partiel : il s'envoie au dossier d'entrée du fournisseur, qui est une **seconde liste** avec ses propres dates |
| Assurance **décennale** et assurance travaux, distinctes | Non : un seul type « Assurance » |
| Avertir quand on confie un chantier | Non : le calcul est écrit dans Chantiers, personne ne l'appelle |
| Table « attestations des sous-traitants » de Chantiers | Vide de sens : ni écran, ni alerte ; une **troisième** liste |

## Qui doit le tenir

| Module | Pour | Contre |
|---|---|---|
| **Stock (recommandé)** | A déjà la fiche, les dates, l'alerte et la page de contrôle | Le mot « fournisseur » surprend pour un sous-traitant |
| Chantiers | Emploie les sous-traitants | Il faudrait refaire l'écran et l'alerte, et tenir deux listes |
| Documents | Garde les fichiers | Ne sait pas ce qui est requis |

Stock garde les papiers ; Chantiers les **lit** au moment d'affecter ; Documents garde les fichiers.

## Ce que je ferais

| Étape | Ce que l'équipe verrait | Propriétaire | Taille |
|---|---|---|---|
| 1. Une seule liste, avec le fichier | « Ajouter le fichier » sur chaque papier ; l'onglet et la page Conformité disent la même chose | Stock, Documents | Moyenne : réunir les deux listes sans rien effacer |
| 2. La vue « Sous-traitants » | Créer un sous-traitant, et la liste : nom, métier, papiers à jour, bientôt finis, manquants | Stock | Moyenne : le serveur existe, l'écran est à faire |
| 3. Décennale et travaux séparées | Deux lignes au lieu d'une « Assurance », pour les seuls sous-traitants | Stock | Petite : une valeur de plus, aucune donnée déplacée |
| 4. L'avertissement au bon moment | « L'attestation CNSS de Untel a expiré le 12/01 » en lui confiant un travail ; on peut continuer | Chantiers, lit Stock | Moyenne |
| 5. Demander le papier par lien | Le sous-traitant dépose son attestation depuis son téléphone, sans compte | Documents | Petite : le lien de dépôt existe, il faut l'ouvrir aux fournisseurs |

**Ordre** : 1, 2 et 3 en un premier lot, 2 pouvant partir seule ; 4 et 5 dans un second, s'ils servent. La table vide de Chantiers reste en place, signalée comme non
utilisée ; je ne propose pas de la supprimer.

**Coût.** Deux lots, aucun abonnement. Pour l'équipe, la première saisie : quatre ou cinq papiers par sous-traitant, soit 25 à
50 papiers pour cinq à dix sous-traitants. Ensuite, une mise à jour à chaque alerte.

**Je ne ferais pas** : lire les dates automatiquement dans les PDF, ni bloquer un chantier.

## À vérifier avant de construire

- Quels papiers l'entreprise exige vraiment. Je n'ai pas vérifié ce que la loi impose à l'entreprise à propos de ses sous-traitants
  (validité des attestations, décennale selon le type d'ouvrage) : à confirmer avec le comptable ou l'assureur.
- Les sous-traitants actuels sont-ils déjà saisis comme tels ? Je n'ai lu aucune donnée de production.

## Question pour le fondateur

Stock propriétaire, étapes 1 à 3 d'abord : d'accord ?
