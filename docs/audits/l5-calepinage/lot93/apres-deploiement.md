# Lot 93 : à faire après la mise en ligne

Une seule commande, à jouer une fois par société. Tant qu'elle n'est pas jouée, la liste des calepinages garde ses anciens verdicts jusqu'à la passe de nuit de 3 h 40.

## 1. À blanc

```bash
python manage.py juger_simulations_rangees --company-id <id>
```

Elle affiche `societe,calepinage,verdict_range,verdict_du_jour`, une ligne par dossier dont le verdict changerait, puis « total : N simulation(s) lue(s), M verdict(s) à ranger (rien écrit) ». Des numéros internes seulement, jamais un nom.

Relire la liste, et noter la durée. « jamais jugée » dans la troisième colonne est normal la première fois.

## 2. Pour de vrai

```bash
python manage.py juger_simulations_rangees --company-id <id> --appliquer
```

La dernière ligne finit par « M verdict(s) rangé(s) ». La rejouer donne 0 : elle ne trouve plus rien à changer.

## Ce qu'elle écrit, ce qu'elle met en file

| | À blanc | `--appliquer` |
|---|---|---|
| Base | rien | la colonne `Calepinage.jugement_simulation`, elle seule |
| Tâches en file | aucune | aucune |
| Devis, simulations, date de modification, journal | inchangés | inchangés |

- **Pourquoi rien ne part en file** : elle lit les dossiers en mode « liste », qui ne demande aucun calcul de conception. L'écriture passe par `update()`, donc aucun signal ne part.
- **Preuve** : `apps.calepinage.tests.test_calx390_budgets_requetes.LignesLuesUneFoisTest.test_lot93_la_reprise_ne_met_rien_en_file_et_n_ecrit_que_le_verdict`. Le mode « liste » retiré, ce test rougit : trois demandes de calcul partent.
- **Aucun appel à la source météo** : les températures sont lues sans réseau.

## Durée attendue

| Mesure | Par dossier | Pour 1 100 dossiers simulés |
|---|---|---|
| Essai du 28/12, 20 petits dossiers (résultat de 0,1 Mo), machine chargée | 0,09 s | environ 1 min 40 |
| Relevé du lot 92, 50 dossiers en 6,6 s | 0,13 s | environ 2 min 30 |

C'est une extrapolation, pas une mesure en production : les vrais résultats pèsent plusieurs Mo et le catalogue est plus grand. Seuls les dossiers simulés comptent. Un dossier qui dépasse 30 s est abandonné, écrit au journal, et le suivant est jugé.

**Si l'essai à blanc dépasse 20 minutes, le dire avant de s'y fier la nuit.** La tâche de nuit s'arrête à 25 minutes et repart chaque fois du premier dossier : les derniers ne seraient jamais rejugés par elle. La commande, elle, n'a pas cette limite.

## Vérifier après

1. Rejouer la commande à blanc : « 0 verdict(s) à ranger ».
2. Chercher « ACAL2173 » dans le journal : un dossier « non jugée » y est nommé par son numéro.
3. Ouvrir deux dossiers que la commande a listés « simulation_perimee » : le dossier et la liste disent tous deux que la simulation est à refaire, et la liste ne montre plus leur production.
4. Ouvrir un dossier absent de la sortie : la liste garde sa production.
