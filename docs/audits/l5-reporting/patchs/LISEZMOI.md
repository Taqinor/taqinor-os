# Correctifs prêts, à appliquer par le propriétaire des fichiers

La session Reporting n'édite pas les fichiers de Ventes et du CRM. Chaque correctif est écrit, testé, puis déposé ici en un seul
morceau. Depuis la racine du dépôt : `git apply docs/audits/l5-reporting/patchs/<nom>.patch`.

## devis-envoyes.patch (L5F962)

S'applique sur `main` 1fcefd31199 (contrôlé avec `git apply --check`).
Sur la branche de Ventes `l5-ventes/lot7-liste-devis`, seuls manquent les fichiers de Reporting, qu'elle n'a pas encore : fusionner `main` d'abord.

- **Règle** : `ventes.selectors.devis_envoyes_periode`, source unique. Un dossier = une chaîne de révision (`superseded_by`), comptée une fois,
  à son premier envoi, avec le montant de la version partie ce jour-là. Un dossier archivé ne compte pas.
- **Lecteurs** : regard du matin, « Mes chiffres », cohortes, Quote-to-Cash, accueil, `/rapports`, résumé du mois, objectifs et défis du CRM,
  panneau et bilan hebdomadaire des relances, contrôle du suivi, mesure par segment.
- **Taux** : un dossier est signé si UNE de ses versions est la vente en vigueur (V1 envoyée, V2 signée : signé).
- **Libellés** : chaque carte dit ce qui est compté (`frontend/src/lib/devisEnvoyes.js`).
- **Ce qui change de sens** : un objectif « nombre de devis » compte aussi un devis sans lead, au compte de son auteur, comme « Mes chiffres ».
- **Aucun fichier de `frontend/src/pages/ventes/devisList/` ni de `AFairePage`** : leurs compteurs disent un état (« Envoyé »), pas une période.

Essais du 02/01/2027, en local : 10 tests neufs (8 rouges sur `main`), toute l'app Reporting, le tableau de bord et les révisions de Ventes, le
contrôle du suivi, les objectifs et la mesure du CRM : verts. Écrans Reporting, relances et accueil : verts. 23 contrats de couches tenus.
NON vérifié : CI GitHub, données réelles (le nombre de novembre attendu n'est pas connu d'ici), écran dans un navigateur.

## lien-rapport-autres-proprietaires.patch (L5F963)

À appliquer APRÈS la partie Reporting (déjà dans la branche) : `reporting/rapports-partages/<jeton>/` n'existe plus.
- `core/rbac_inventory.py` (sécurité) : retire ce préfixe de la liste des routes publiques admises. Sans ce retrait rien ne casse, mais une route
  publique y repasserait sans être signalée.
- `e2e/acceptation/apub.spec.js` et `adrg15.spec.js` (deploy) : étapes APUB41 et ADRG156 sur le nouveau lien. Sans elles, ces deux étapes échouent
  (elles importent une fonction retirée). ADRG156 échouait déjà sur `main` : son destinataire n'est pas un compte interne.
  Leur visiteur « sans connexion » héritait en fait de la session administrateur : il part maintenant d'une session vide.

Joué le 02/01/2027 sur la pile locale avec le correctif : les deux étapes passent.

## objectifs-hors-taxe.patch (L5F958)

À appliquer APRÈS `devis-envoyes.patch` (il touche les mêmes fichiers). Contient une migration, `crm` 0169.

**Avant le merge**, compte à blanc en production, en lecture seule, totaux par société seulement :

```bash
docker compose exec -T django_core python manage.py shell < docs/audits/l5-reporting/patchs/compter_cibles_ca.py
```

- **Saisie** : boîte « Cible (MAD HT) », métrique « CA signé (MAD HT) », carte « CA signé HT (mois) ».
- **Conversion** : objectifs ET défis de CA signé, au taux de TVA réglé de chaque société ; sans profil, le défaut de ce même réglage.
  La colonne `base_saisie` marque chaque cible : un second passage ne trouve plus rien. Le montant d'avant reste dans `cible_ttc_origine`.
- **Retour arrière** : `migrate crm 0168` rend chaque montant au centime ; une cible saisie depuis en HT est portée en TTC.
- **Réalisé** : HT net de l'option signée, comme « Mes chiffres ». L'écart du forecast se calcule en HT (le forecast, TTC, est ramené au taux standard).

Joué le 02/01/2027 sur une vraie base locale : 120 000,00 devient 100 000,00 ; 99 999,97 devient 83 333,31 ; aller, retour et aller rendent
les mêmes montants, le retour au centime. Empreintes de code de la scission du CRM : 0 écart avec Python 3.11, la version de la CI.
Tests, avec les deux correctifs appliqués : CRM, Reporting, sémantique, paramètres, agent et commissions, 9 451 tests, 8 échecs. Les 8 mêmes
échouent sur `main` nu sur cette machine (ni stockage de fichiers ni moteur PDF, et Python 3.13 pour deux empreintes de code). Écrans CRM,
Reporting et accueil : 4 348 tests verts, puis 35 sur le cockpit avec le libellé HT. 23 contrats de couches tenus.
NON vérifié : CI GitHub, nombre réel de cibles en production, écran dans un navigateur.
