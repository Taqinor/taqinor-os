# Critique serveur, tour 4 : public, rôles sans montant, actes

**Tête jugée : `ac7dce6cdd`.** La branche a avancé pendant ma lecture (`2b58a8b9dd`, puis `ae2cef46ef`, puis `ac7dce6cdd`). Le commit `f706329c23` touchait deux de mes points : je les ai relus et réexécutés sur la dernière tête.
Chemins relatifs à `backend/django_core/apps/` sauf mention.
« Exécuté » = `python` sur les fonctions réelles, objets factices, sans base (`weasyprint` absent du poste, remplacé par un bouchon). Le reste est « lu ». Aucun test de la suite lancé, aucun serveur, aucun rejeu avec un compte.

**Bilan : 0 bloquant, 2 sérieux, 5 mineurs.** Aucun prix d'achat, coût ou marge trouvé chez le public ou un rôle sans droit. Aucun lien devinable trouvé.

## Constats ouverts

### T4-1. SÉRIEUX : le téléphone d'un client opposé sort encore dans la fiche du chantier (reste de S1)
`installations/serializers.py:576` `InstallationSerializer` : `exclude = ['search_vector']` (`:674`), et `to_representation` (`:777`) ne corrige que `date_pose_prevue`. Le champ `contact_site_telephone` du chantier part donc brut.
Exécuté, client opposé, compte sans droit de modifier la fiche :
- règle `telephone_servi_au_terrain` : `None` ;
- `InterventionSerializer` : `contact_site_telephone: None` (corrigé) ;
- `InstallationSerializer` : `contact_site_telephone: '+212611111111'`.

L'écran retombe sur ce champ quand `client_site.telephone` est vide : `frontend/src/features/installations/fiche/ClientChantier.jsx:48` (Appeler, WhatsApp) et `FicheChantier.jsx:42` (Écrire sur WhatsApp).
Scénario : client opposé, téléphone de contact du site rempli ; le Technicien affecté ouvre la fiche, le bouton Appeler est là avec le numéro.
Attendu (ACHT1516) : aucun numéro exposé au technicien. Appliquer `telephone_servi_au_terrain` dans `InstallationSerializer.to_representation`, comme pour l'intervention. L'enchaînement serveur puis écran est lu, non rejoué.

### T4-2. SÉRIEUX : avec un avoir, la frise et l'encadré ne disent pas le même dû (`f706329c23` incomplet)
`documents/contrats/contenu.py:447-450` : la frise calcule ce qui reste d'une tranche avec `couvert` (payé + soldé par avoir, retenue ou abandon). `:460` : l'encadré calcule l'exigible avec `effectif` (payé seulement).
Exécuté sur `situation` et `_echeancier`, prix 81 000 (30/60/10), payé 24 300, avoir 8 100, acte de livraison :
- frise : livraison « À régler », reste **40 500** ; solde « À venir », reste 8 100 ;
- encadré : à régler maintenant **48 600**, restera ensuite **0**.

Effet : au jour de la livraison, l'acte réclame 48 600 dans l'encadré et 40 500 dans la frise, et annonce un solde à venir de 8 100 que l'encadré dit déjà compris. Avant ce commit la tranche de livraison affichait 48 600, comme l'encadré ; c'était alors le total de la frise qui dépassait le reste.
Attendu : le commentaire du code lui-même, « la frise et l'encadré lisent le MÊME dû ». Calculer `exigible` depuis `couvert`, ou répartir l'avoir sur les dernières tranches. Choisir l'un ou l'autre change la somme demandée au client : à trancher.
Sans avoir ni retenue, les deux concordent (voir le tableau).

### T4-3. MINEUR : une réserve dont le texte a changé survit à sa levée (reste de S2)
`documents/contrats/contenu.py:1489` `_reserves_du_chantier` écarte les lignes recopiées par comparaison exacte du texte avec `connues` (`installations/selectors_recette.py:133-152`). Le libellé d'une réserve se modifie (`installations/views/intervention.py:1873`).
Exécuté :
- texte corrigé, réserve encore ouverte : ancienne ET nouvelle versions imprimées ;
- texte corrigé puis réserve levée : l'ancienne ligne reste imprimée ;
- réserve traduite en arabe sur l'acte : la ligne française et la traduction s'impriment ; après levée, la traduction reste.

Condition : le bureau a enregistré la section des réserves sur l'acte avant la correction ou la levée. Attendu (ACHT1528) : réserves ouvertes seulement.

### T4-4. MINEUR : le délai de levée promis n'est toujours pas dit, alors qu'il est connu
`f706329c23` ajoute « un délai à convenir » (`documents/contrats/rendu/documents.py:293-295`). Exécuté, l'acte rendu dit maintenant à la suite : « s'engage à lever dans le délai indiqué. Réserves — à lever sous un délai à convenir », et l'article (`documents/contrats/textes.py:320`) répète « dans le délai indiqué ». Aucun délai n'est indiqué.
`Reserve.date_echeance` existe (`installations/models_field.py:466`), et la contre-vérification a vu ces dates à l'écran (28 et 30 décembre) ; `reserves_pour_acte` ne les lit pas.

### T4-5. MINEUR : PV arabe, mot doublé (nouveau, `f706329c23`)
`documents/contrats/rendu/libelles.py:247` et `:378` : le gabarit finit par « أجل » et la valeur commence par « أجل ». Exécuté, texte rendu : « تُرفع داخل أجل أجل يُتفق عليه ». Sort sur tout PV arabe avec réserves et sans délai saisi.

### T4-6. MINEUR : la date de pose se fige quand le bureau touche à la livraison (nouveau)
L'éditeur envoie toute la section `livraison`, y compris `suite` (`frontend/src/pages/installations/contrats/sections.js:100-106`) ; `_appliquer_communes` (`contenu.py:922`) la réapplique telle quelle.
Exécuté : section enregistrée avec une pose au 28 décembre, pose replanifiée au 5 janvier. Valeur fraîche « Pose le 5 janvier 2027 », valeur imprimée « Pose le 28 décembre 2026 ».
Scénario : le bureau change seulement la date de livraison, puis la pose est déplacée ; l'acte encore en brouillon annonce au client l'ancienne date. L'envoi par l'écran est lu, non rejoué.

### T4-7. MINEUR : identifiant affiché comme prénom du conseiller (reste de M2)
`installations/suivi_client.py:225-236` `_conseiller` n'appelle que `est_un_prenom` (refuse « @ », point, chiffre), sans la comparaison à l'identifiant que fait `nom_public` (`:81-94`).
Exécuté : `first_name='hkarim'`, `username='hkarim'` donne `{'prenom': 'hkarim', …}` ; `nom_public` rend `None`. `h.karim` est bien refusé partout. Attendu : sa docstring, « Jamais un identifiant ».

## Sort de chaque point du tour 3

| Point | Sort | Preuve |
|---|---|---|
| S1 `client_site` | FERMÉ | `installations/entete_chantier.py:370`, lu ; règle exécutée |
| S1 interventions embarquées et réponses brutes (annuler, départ, arrivée, retour, signature) | FERMÉ | `serializers_blocs.py` `SansJetonsPublicsMixin.to_representation`, exécuté ; le mixin est dans `InterventionSerializer` |
| S1 PDF du compte rendu | FERMÉ | `intervention_pdf.py:250` et `:272`, lu |
| S1 champ propre du chantier | **OUVERT** | T4-1 |
| S2 réserve levée ou retirée, texte inchangé | FERMÉ | exécuté : seul « Nettoyage du toit » reste ; retirée : liste vide |
| S2 texte corrigé ou traduit | **PARTIEL** | T4-3 |
| M1 compte rendu public après annulation | FERMÉ | `public_views.py:273`, exécuté : chantier annulé `False`, sinon `True` |
| M2 identifiant comme prénom | **PARTIEL** | T4-7 |
| M3 PV arabe, réserves en français sans avertissement | FERMÉ | `contenu.py:1855` `_reserves_du_chantier_a_imprimer`, lu ; suites : T4-3, T4-5 |

## Sort de chaque point de la contre-vérification

| Point | Sort | Preuve |
|---|---|---|
| 1a, 1b réserves et case | tient toujours | exécuté : réserve ouverte imprimée, `avec_reserves` vrai |
| 1c frise et solde, PV 75 | FERMÉ par `f706329c23` hors avoir | voir ci-dessous ; avec avoir : T4-2 |
| 1d PV 77 | non re-vérifié | |
| 2 estampille lue comme date de pose | FERMÉ | `contenu.py:1423`, exécuté : estampille seule donne « Date de pose à convenir », français et arabe |
| C4-1 28 contre 29 décembre | FERMÉ | exécuté : intervention au 28, saisie au 29, l'acte dit 28 ; suite possible : T4-6 |
| C4-4 délai non imprimé | **PARTIEL** | T4-4 |
| 3b récurrence par le Technicien | FERMÉ dans le code, lu | `views/recurrence_intervention.py` `get_permissions` : responsable, droit `intervention_gerer`, `PlanifierAuBureau`, création et désactivation |
| 7 client opposé | **PARTIEL** | T4-1 |
| 8 prix d'achat | rien trouvé | lecture et recherche dans le diff ; `argent_chantier.py` ne sert `cout` qu'au Directeur ayant le droit |
| 3a, 3c, 4a à 4c, 5, 6a à 6c, C4-2, C4-3 | hors de ma surface | non re-vérifiés |

**Cause de 1c.** Une même vente, deux lectures : la frise affichait le montant entier convenu de la tranche (48 600), même payée aux deux tiers ; l'encadré affichait le reste réel. 48 600 + 8 100 = 56 700 affichés comme dus, contre 24 300. Le hasard fait que 56 700 est aussi la somme encaissée.
Exécuté à la tête : « Livraison 48 600,00 DH · 60 % · À régler · reste 16 200,00 DH », « Solde 8 100,00 DH · À venir ». 16 200 + 8 100 = 24 300, égal à l'encadré.
« Solde 30 % = 24 300 » sur la carte Argent vient d'une autre notion : ce qui reste à FACTURER (`ventes/vente_facturation.py:357` `plan_facturation`). Écart de vocabulaire, à confirmer avec les factures du chantier 75, non lues.

**Cause de C4-1.** Pas un défaut UTC : deux champs différents, `Installation.date_pose_prevue` (29) pour l'acte et `Intervention.date_prevue` (28) pour la fiche. Aucune date UTC lue comme locale trouvée dans les actes ni dans les pages publiques ; `TIME_ZONE='Africa/Casablanca'`.

## Contenu des actes : types simples

Exécuté : `construire_contenu` pour les cinq actes en français et en arabe, puis `json.dumps` et un parcours récursif. Dix contenus sur dix : dictionnaires à clés texte, listes, textes, entiers, booléens, `None` ; aucune référence circulaire. Clés de premier niveau du PV de réception identiques à l'échantillon.
**Aucun objet en cause trouvé dans le contenu.** L'échantillon n'avait pas les clés `reserves_chantier` et `reserves_ecrites` (ajoutées par `b2556af489`), ce qui faisait échouer le sous-test. Que la récursion vienne du lanceur parallèle qui transmet cet échec est l'explication du constructeur : je ne l'ai pas reproduite. Le test lui-même n'a pas été lancé (il demande une base).

## Recherche de neuf : montants et liens

- Pages publiques : suivi de visite et compte rendu (`installations/selectors.py:2517` et `:2567`) sans prix ; matériel consommé en désignation et quantités seulement (`intervention_pdf.py:192`).
- Jetons : `secrets.token_urlsafe(32)` ou liens signés ; 404 neutre. Lu.
- Synthèses : montants vides sans le droit de voir les ventes. Lu dans le diff.

## Pas regardé

Aucun rejeu avec un compte ni PDF ouvert ; mise en page de la frise avec la nouvelle mention ; sérialiseurs d'achat et d'assemblage ; page publique d'un acte côté écran ; historique des actes déjà émis ; exactitude juridique des textes ; qualité de l'arabe hors T4-5.

## OPTIONNEL

- Pose sur plusieurs jours déjà commencée : l'acte annonce le prochain jour (exécuté : poses des 23 et 26, le 24 il dit « Pose le 26 »), alors que la fiche montre le début de la pose.
- L'estampille brute reste lue par `dataimport/exports_view.py:85` et `installations/selectors_assistant.py` (lecteurs internes, vus par recherche seulement).
- La page publique du compte rendu sert la justification et l'écart de consommation du matériel : textes internes sans montant, préexistants.
