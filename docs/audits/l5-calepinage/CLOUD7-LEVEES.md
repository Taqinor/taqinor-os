# CLOUD7 — marches à suivre pour lever les tâches bloquées par l'extérieur

Préparé le 24/12/2026 (dépôt seul : rien n'a été joué sur la production, aucun appel PVGIS, aucune donnée de client). Sources : `CLOUD7-TRI.md` (tableau et « Phrases à mettre au plan »), texte des tâches, code de la branche. Les commandes et options sont lues dans le code ; les parcours à l'écran n'ont pas été rejoués.

| Tâche | Ce qui manque | Quand |
|---|---|---|
| ACAL384 + ACAL1426 | 8 images de référence (un seul geste pour les deux) | en dernier, sur la tête assemblée |
| ACAL1606 | une vraie valeur PVcalc | à partir du 4 janvier 2027 |
| ACAL2149 | la liste jouée sur une copie des données de production | dès qu'une session a l'accès en lecture |
| ACAL2147 | la liste ACAL2149 relue, puis la preuve en direct | après ACAL2149 |
| ACAL2148 | la liste « batterie » relue, puis la preuve en direct | après ACAL2149 |

## ACAL384 et ACAL1426 — images de référence

À faire **après** la dernière tâche qui change la liste, l'atelier, la production ou les documents (sinon les images sont périmées).

1. La branche assemblée doit être poussée. Le workflow est à déclenchement manuel (`workflow_dispatch`).

        gh workflow run calepinage-visuel-images.yml --ref <branche assemblée>
        gh run list --workflow=calepinage-visuel-images.yml --limit 1
        gh run watch <id>
        gh run download <id> -n calepinage-visuel-images -D <dossier vide>

   Le workflow monte la pile, sème la démonstration, génère les images (`--update-snapshots`), vérifie qu'il y en a exactement 8, puis repasse sans mise à jour pour la stabilité. Si l'image `ci-e2e` manque, lancer d'abord `ci-image.yml`. L'artefact est gardé 14 jours (rapport : 7 jours).
2. **À lire** : 8 fichiers `calepinage-<écran>-<thème>.png` (liste, atelier-rail-toit, production, documents, en clair et sombre). Un relecteur neuf regarde chacun : écran complet, pas de chargement ni d'erreur à l'écran, aucune donnée de client, thème conforme au nom.
3. **Arrêt** : moins ou plus de 8 images, second passage instable, écran tronqué ou en erreur, donnée qui n'est pas de démonstration. Ne rien ranger. L'artefact du 20/12 (lot 66) précède les lots suivants : ne pas le ranger.
4. **Où verser** : `frontend/e2e/calepinage-visuel.spec.js-snapshots/` (le dossier n'existe pas encore), commit, puis CI verte. Le texte d'ACAL384 réserve ce commit à Reda. La spec `@visual` tourne dans `release-verify.yml` (`--grep @visual`).

## ACAL1606 — écart avec PVGIS (à partir du 4 janvier 2027)

Le code est livré (`services/validation.py`, `services/simulation.py`, `TuilesResultat.jsx`). Aucune commande ne joue la preuve : elle se fait à l'écran, sur la pile de revue, avec le service PVGIS rouvert et le worker de simulation démarré.

1. Ouvrir le calepinage de revue 1898 (2,84 kWc, Casablanca, 30° sud). S'il n'existe pas, le recréer avec des données inventées.
2. Vérifier les postes de pertes saisis : salissure 2, thermique 6, LID 1,5, ohmique DC 1,5, AC 0,5, onduleur 3, indisponibilité 1 %.
3. Lancer une simulation depuis l'écran (avec la comparaison PVGIS).
4. **À lire** dans Résultats, tuile « Écart avec PVGIS », et dans le résultat servi (`validation`) :
   - `pertes_totales.pvgis_pct` (perte envoyée à PVcalc) n'inclut pas les étapes que PVGIS calcule lui-même ; `etapes_exclues` les nomme (réflexion, spectre, niveau d'éclairement, température) ;
   - `pertes_totales.egales` vrai : la tuile dit « à pertes système égales » ;
   - `omises_vs_pvgis` non vide (par exemple échauffement, fiche sans NOCT ni Uc) : la tuile **ne** dit **pas** « à pertes système égales » et nomme l'étape omise. C'est la phrase d'ACAL1933 qui fait foi : le « fini quand » d'ACAL1606 cite une phrase plus ancienne ;
   - la note de validation du rapport d'étude dit la même chose que la tuile ;
   - l'ancien « + 17,3 % » fabriqué par double compte ne revient pas.
5. **Arrêt** : écart proche de 17 % ou hors tolérance sans étape omise nommée, « pertes égales » alors qu'une étape manque, ou `ecart_pct` absent sans motif écrit (série déposée, plusieurs orientations, délai atteint : changer de calepinage).
6. **Où verser** : capture 1440 × 900 de la tuile et de la note, avec `chaine_pct`, `pvgis_pct` et `ecart_pct`, au compte rendu de la preuve en direct d'ACAL1449 (lot A/C du tour 3). L'orchestrateur met la ligne du plan à jour.

## ACAL2149 — liste des devis dont la production change

### Avant tout lancement

- **Jamais sur la production.** Le 21/12/2026 cette famille de commandes y a mis des recalculs en file. La travailler sur une **copie** : base restaurée à part **et** Redis (courtier Celery et cache, `REDIS_HOST` / `REDIS_CACHE_HOST`) propre à la copie. Vérifier les trois avant de lancer : une copie de base branchée sur le Redis de production n'est pas une copie. Le dépôt n'a pas de script de copie ; celui qui a l'accès en lecture la prépare. Ne pas utiliser `scripts/restore-prod-db.ps1` (c'est un dépannage de la production).
- Code à utiliser : une branche qui contient le commit « ACAL2149 — la commande de liste « batterie unique » ne met plus de relance en file » (`ead33397ab` sur `cloud7/L2` ; le SHA change s'il est repris). Avant ce correctif, `lister_devis_batterie_unique` mettait une relance en file.
- La garde SQL de `lister_devis_deux_productions` refuse les écritures en base ; elle ne voit ni Celery ni le cache.
- Les deux commandes **tentent de joindre PVGIS** quand la météo du site n'est pas en cache (constaté en local le 24/12, hôte coupé) et notent la panne dans le cache. Sur une copie au cache vide, avant le 4 janvier, ces appels échoueront. L'effet sur les chiffres listés n'a pas été mesuré : lancer de préférence après le 4 janvier, sinon lire chaque motif.

### Lancer

        cd backend/django_core
        python manage.py lister_devis_deux_productions --company-id <id société> > devis_touches.csv 2> resume.txt

`--company-id` est obligatoire ; recommencer par société.

### À lire

- CSV : `devis, reference, statut, date_envoi, cas, option, valeur_actuelle_kwh, valeur_future_kwh, ecart_kwh, ecart_pct, effet_economies, motif, kwc_actuel, kwc_juste, ecart_prix_ttc, change_au_rendu`. Cas A, B, C (câbles dimensionnés sur le kWc du toit seul) ou `erreur`. `effet_economies` et `ecart_prix_ttc` sont vides par construction.
- `change_au_rendu` : `oui`, `non : devis signé, rendu figé`, ou `non : devis <statut>, production rangée gardée (rendu figé)`.
- `resume.txt` : `total : N ligne(s) (…)`, `devis dont la production change au prochain rendu : N (…)`, `plus grand écart : X % (devis …, a -> b kWh)`, et le cas échéant `N devis non lus (…) : la liste est incomplète`.

### Critère d'arrêt

- « la liste est incomplète » ou une ligne `erreur` : corriger ou expliquer avant de juger.
- Un motif qui dit qu'une écriture a été refusée : arrêt, c'est un défaut à corriger.
- Un devis **signé** avec `change_au_rendu` = `oui` : arrêt. Les signés sont listés mais exclus du jugement des écarts.
- **Gros écart ou écart inattendu = arrêt et question à Reda** (règle du 21/12/2026, double contrôle : l'orchestrateur relit la liste). Aucun seuil chiffré n'est écrit : ne pas en inventer un ; regarder d'abord le plus grand écart et tout devis envoyé qui change.

### Où verser

Le dépôt est **public** : ni le CSV ni le résumé n'y entrent (références de devis réelles). Les remettre à Reda hors dépôt. Au dépôt, seulement : date, SHA du code joué, nombre de lignes par cas, plus grand écart en %, verdict de la relecture.

## ACAL2147 — une seule production vue par le client

Déjà construite (`75a725afe`) : ne rien reconstruire.

1. Jouer et faire relire la liste d'ACAL2149 (ci-dessus), lignes de cas A et B.
2. **Point à dire à Reda** : D-ACAL-310 demandait que la liste lui soit montrée **avant** de construire ; aucune trace que cela ait eu lieu. La règle permanente du 21/12/2026 autorise de changer des devis envoyés sans liste préalable, avec le double contrôle. Lui montrer la liste règle les deux.
3. Preuve en direct, pile de revue : un calepinage **déjà simulé** avec un devis brouillon. **À lire** : même production annuelle sur le devis, son PDF, la page du client et Résultats. Un devis envoyé avant ne change d'aucun chiffre.
4. **Arrêt** : deux productions différentes, ou un chiffre d'un devis envoyé ou signé qui bouge sans avoir été annoncé par la liste.
5. **Où verser** : captures et chiffres au compte rendu de preuve. Puis faire corriger la `source` de D-ACAL-310 dans `docs/audits/decisions.yml`, qui dit encore « rien construit ».

## ACAL2148 — un seul calcul « avec batterie »

Déjà construite (`8b8a4a01a` et suite) : ne rien reconstruire.

1. Sur la copie (mêmes précautions qu'ACAL2149) :

        cd backend/django_core
        python manage.py lister_devis_batterie_unique --company <id société> > batterie.txt

   Sans `--company`, toutes les sociétés. Seuls les **brouillons** avec étude horaire sont lus : envoyés et signés n'apparaissent pas.
2. **À lire** : une ligne par brouillon avec batterie (société, référence, autoconsommation avec batterie avant → après, sans batterie inchangée, couverture, économies, écart en points et en MAD/an, cartes Éco / Max, motif) ; les lignes « sans batterie » (D-ACAL-324) ; les deux totaux ; `Plus grand écart : …`. Un motif « le calepinage ne sert aucun bilan de batterie » est le repli prévu : l'étude garde le calcul du devis.
3. **Arrêt** : gros écart ou écart inattendu (même double contrôle que ci-dessus), autoconsommation sans batterie qui change sur une ligne « avec batterie ».
4. Preuve en direct : calepinage déjà simulé avec résultat batterie et devis brouillon. **À lire** : mêmes chiffres « avec batterie » dans le devis, la page du client et l'onglet Batterie ; le devis envoyé ne bouge pas.
5. **Où verser** : comme ACAL2149 (sortie hors dépôt ; elle contient le nom de la société et des références). Puis faire corriger la `source` de D-ACAL-311.
