# ETAT — L5 accueil + boîte d'approbations

## Reprendre ici (01/01/2027 au soir, session cloud)

Branche `l5-accueil/campagne` (partie de `origin/main@6376250dd`, sans conflit avec `main` au 01/01 au soir). Régime :
EXISTANT, niveau L5. PR unique : https://github.com/Taqinor/taqinor-os/pull/1822, **FERMÉE par le poste sans fusion** (une
seule PR à la fois pour toute la campagne L5). Le poste la rouvre à son tour : 1827 (ventes lot 1), ventes lot 2, SAV,
Reporting, puis l'accueil. La session cloud ne la rouvre pas et n'en ouvre pas d'autre.
**Rien n'est fusionné, rien n'est en ligne.**

**AVANT DE FUSIONNER, le poste doit prouver à l'écran** : le lot 3 change un écran (commit « L3-4 ») — après une décision, la
file se relit sur place, sans effacer la recherche ni revenir en haut. Les lots 1 et 2 ne sont que des corrections.
**CI** : verte sur `201f416954` (lots 1 et 2, tests serveur compris) ; le lot 3 n'a PAS passé la CI (PR fermée), elle
tournera à la réouverture. Preuve locale du lot 3 : 247 tests d'écran verts, gardes vertes.

### 1. Fait
| Étape | Fichier | État |
|---|---|---|
| Tour 0 | `inventaire.md`, `inventaire/I1-accueil.md`, `I2-approbations.md` | fait, par lecture du code (aucun écran vu) |
| Tri des tâches ouvertes | `tri.md`, `registre-verdicts.json` | 128 lignes candidates, 126 hors périmètre, **C 1** (ADEV116, plan devis), **D 1** (ATCH11, plan tâches), A B E F G H I J : 0 |
| Recherche | `recherche/SYNTHESE-RECHERCHE.md` (fait foi), R1 à R18, `CONTRE-VERIFICATION.md` | faite par une autre session et fusionnée ici : 596 points rouverts, 553 confirmés ; 38 exigences (28 retenues, 2 différenciateurs, 2 à poser, 6 rejetées). Critère d'arrêt NON atteint (plafond de deux tours) |
| Contrat de sortie | `contrat-de-sortie.md` | BROUILLON (K1-K17) ; ferme après H1-H11 et la ligne de base à l'écran |
| Maquettes | `maquettes/` | vingt vues, voir § 6 |
| Décisions à poser | `decisions-a-poser.md` | H1 à H11 + référence visuelle + mots d'ambiance, recommandation en premier |
| Lots 1, 2 et 3 | code, § 2 | sur la branche |

### 2. Le code sur la branche
**Lots 1 et 2.** Serveur : le demandeur affiché d'une réquisition est son auteur ; celui d'une étape de circuit est
l'initiateur ; le suppléant ne change plus la délégation reçue ; un fournisseur de chiffres en panne ne vide plus les
pastilles ; le chiffre du calepinage a sa propre clé. Écran : les liens des relances ouvrent la boîte (avant : « page
introuvable ») ; priorité « Urgente » ; erreurs avec « Réessayer » et le vrai message du serveur ; le lot dit la raison de
chaque échec ; les pastilles d'un compte ne passent plus au compte suivant ; « Révoquer » suit la règle du serveur ;
l'onglet Délégations s'ouvre pour un compte sans accès à la liste des comptes.
**Lot 3.** L'écran d'arrivée choisi ne mène plus à une page interdite (E8) ; la file se relit sur place (A9, **à prouver à
l'écran**) ; après un changement de filtre, « Approuver » ne ramène plus la liste de l'ancien filtre ; tests qui protègent
la grille (E9 : mêmes tuiles, même ordre, trois profils ; E12 : chaque source en panne à son tour).
Critique adverse du serveur : `critique-serveur-lot1.md` (aucun bloquant). Le lot 3 est front seul, sans critique à part.

### 3. Attend le poste
1. Rouvrir la PR 1822 à son tour, lire la CI du lot 3, prouver la file à l'écran (ordinateur, téléphone, WebKit).
2. Ligne de base de K6 (clics, écrans) et K7 (tailles, cibles) sur l'ERP d'essai, avec chaque rôle.
3. Production, lecture seule : approbations par semaine et par source, délai de décision, part au téléphone et en lot,
   demandes bloquées par une absence, avis envoyés par personne et par jour, premier écran ouvert après connexion.
4. Goldens K10 sur `6376250dd` avant toute refonte.
5. Montrer les maquettes et poser H1 à H11 en un lot (§ 4) ; captures des écrans de référence, puis jugement par paires (K8).
6. Fixer k et le budget du contrat (§ 2 du contrat) : le quota n'est pas lisible d'ici. Pas d'outil « Auto-fix » ici.
Réglé : les claims (`HomeMenu.jsx`, dossier des approbations) sont tenues par le poste.

### 4. Attend le fondateur
- H1 à H11 (`decisions-a-poser.md`). La plus lourde : **H1** — une bande « À traiter » en tête de l'accueil revient sur
  D-ASUP-7 (17/11/2026 : retirer les compteurs plutôt qu'une tuile « à faire »). Rien de ce qui en dépend n'est construit.
- Le déploiement, après fusion.

### 5. Choix pris seul (réversibles ; jamais des décisions de Reda)
- Délégation : le suppléant ne fait plus que la lire. La modifient ou la révoquent : le délégant, l'administrateur, et
  un responsable qui n'en est pas lui-même le suppléant (corrigé après la critique adverse : la première version
  bloquait le responsable qui gère les délégations de l'équipe). L'écran montre « Révoquer » selon la même règle.
- Étape de circuit lancée par le système : `demandeur` vide plutôt que la personne assignée.
- Route `/approbations/<source>/<id>` : ouvre la boîte filtrée sur la source, sans ouvrir la ligne (la fiche sur place
  dépend de H10).
- Chiffre calepinage : déplacé sous la clé `calepinage` ; le chiffre « uxviews » n'a pas été retiré (pas de liste
  serveur fiable des tuiles).
- « en retard » sur la pastille des visites : jugé sur la date servie, pas sur l'horloge du navigateur.

### 6. Maquettes
Vingt vues dans `maquettes/` (HTML, captures, mesures par `capturer.cjs` : 20 sur 20 conformes). Données fictives. Jugées
deux fois par des agents qui ne les ont pas dessinées (`VERDICT-EXIGENCES.md`, puis `VERDICT-TOUR-2.md`) : 17 exigences tenues,
8 en partie, 0 non tenue. Les défauts C1 à C9 et le contraste du second verdict sont corrigés DEPUIS, relus seulement par
l'orchestrateur. À dire en les montrant :
- H7 n'a aucune maquette (question écrite) ; H5, H9 et H11 ne sont montrées qu'en partie ;
- la confirmation « Approuver et envoyer » est une proposition : aujourd'hui, approuver une remise débloque l'envoi sans
  envoyer, et la remise n'est pas encore une source de la boîte ;
- la fiche de remise n'a ni motif, ni pièce, ni alerte ; l'état d'attente de l'accueil n'est pas dessiné.

### 7. Reste à construire
Sans décision : préférences d'accueil (favoris, récents, ordre) partagées entre comptes d'un même navigateur (demande
`components/layout/PinnedApps.jsx` et `AppLauncher.jsx`, clés codées en dur) ; écran d'arrivée après un CHANGEMENT DE
SOCIÉTÉ, encore non filtré (`landing.js::landingApresBasculeSociete` : les apps de la nouvelle société ne sont pas encore
connues) ; libellé périmé « contrats » (`components/ApprobationsAttentionCard.jsx`) ; E4 (ordre et mot « en retard »), E6
(vide contre non chargé sur l'accueil), A10, B2, B3, B6 : visibles, à prouver à l'écran ; A19 (un envoi en échec ne
bloque pas la décision) : test serveur à écrire.
Après décision : E1, E5 (H1) ; E2 (H2) ; E7 (H3) ; A2, A11 (H4) ; A6 (H5) ; A1, A17 (H6) ; A4, A12, A18 (H8) ; A3 (H10) ;
A5 pour les automatisations (H11, une migration). A13 (un seul rappel par jour) : tâche du propriétaire des notifications.
