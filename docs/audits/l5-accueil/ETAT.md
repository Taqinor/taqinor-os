# ETAT — L5 accueil + boîte d'approbations

## Reprendre ici (01/01/2027, session cloud)

Branche `l5-accueil/campagne` (partie de `origin/main@6376250dd`). PR unique de la campagne :
https://github.com/Taqinor/taqinor-os/pull/1822 (brouillon). Régime : EXISTANT, niveau L5.
**Rien n'est en ligne : une fusion n'est pas en ligne tant que Reda n'a pas déployé.**

### 1. Fait
| Étape | Fichier | État |
|---|---|---|
| Tour 0 : carte, analyse des 3 métiers | `inventaire.md`, `inventaire/I1-accueil.md`, `inventaire/I2-approbations.md` | fait, par lecture du code (aucun écran vu) |
| Tri des tâches ouvertes | `tri.md`, `registre-verdicts.json` | fait : 128 lignes candidates, 126 hors périmètre, **C 1** (ADEV116, plan devis), **D 1** (ATCH11, plan tâches), A B E F G H I J : 0. Aucune tâche ouverte ne vise ces deux écrans |
| Recherche, tour 1 | `recherche/R1` à `R8` | pistes seulement (« extrait seul »), sauf R5 (24 points lus) |
| Recherche, tour 2 | `recherche/R9` à `R13` | 253 points « page lue », sur github.com et www.microsoft.com seulement |
| Contre-vérification | `recherche/V1-…`, `recherche/V2-…` | faite par deux agents neufs : 0 constat tombé en V1 ; en V2, 1 point contredit et 3 appuis affaiblis, corrections portées dans la synthèse |
| Synthèse et exigences | `SYNTHESE.md` | faite (E1-E7, A1-A10, B1), **limites écrites en tête** |
| Contrat de sortie | `contrat-de-sortie.md` | BROUILLON (K1-K14) ; ferme seulement après H1-H10 et la ligne de base à l'écran |
| Maquettes | `maquettes/` (+ `BRIEF-MAQUETTES.md`, `captures/`) | voir § 6 |
| Décisions à poser | `decisions-a-poser.md` | H1 à H10, recommandation en premier |
| Lot 1 (corrections) | code, voir § 2 | sur la branche, CI en cours |

### 2. Lot 1 — ce que contient la PR (corrections de défauts, prouvées par des tests)
Serveur : le demandeur affiché d'une réquisition est son auteur (il était toujours vide) ; celui d'une étape de circuit
est l'initiateur (c'était la personne assignée) ; seul le délégant ou un administrateur modifie ou supprime une
délégation ; un fournisseur de chiffres en panne ne vide plus toutes les pastilles de l'accueil ; le chiffre du
calepinage sort sous sa propre clé.
Écran : les liens des relances (`/approbations/<source>/<id>`) ouvraient « page introuvable », ils ouvrent la boîte ;
priorité « Urgente » ; état d'erreur avec « Réessayer » ; le vrai message du serveur au lieu d'une supposition ; le lot
dit la raison de chaque échec ; les pastilles d'un compte ne restent plus à l'écran du compte suivant après
déconnexion ; « en retard » n'est écrit sur la pastille des visites que s'il y en a.
Preuves locales : 216 tests d'écran verts (vitest) + 9 (node) ; gardes de la minute avant poussée vertes.
**Les tests serveur n'ont jamais tourné ici (ni Django ni base) : c'est la CI qui les juge.**
Première CI : la garde des écrans atteignables et la carte de l'assistant ont échoué sur la nouvelle route ; corrigé
(marqueur « contextuelle », carte régénérée). Critique adverse du diff serveur : `critique-serveur-lot1.md`.
Rien dans ce lot ne change un écran au-delà d'une correction de défaut.

### 3. Attend le poste
1. **Claims** : un conteneur cloud ne pousse que des branches (403 sur `refs/plan-claims/*`). À prendre au poste :
   `python scripts/plan_claims.py claim --owner cloud-accueil/l5-accueil/campagne` sur
   `file:frontend/src/pages/home/HomeMenu.jsx`, `file:frontend/src/pages/approbations/ApprobationsPage.jsx`,
   `file:docs/audits/l5-accueil`. Recouvrement à surveiller : `app:parametres` est tenue par `DESKTOP-APTAHF6/l5-pp`
   et `ApprobationsPage.jsx` appartient à parametres (lu le 01/01 : sa branche ne touche pas ces fichiers).
2. **Preuves à l'écran** (ERP d'essai) : les corrections du lot 1 ; la ligne de base de K6 (clics, écrans) et K7
   (tailles, cibles) que le contrat chiffre d'après le code ; WebKit (ici : Chromium seul).
3. **Lecture de la production** (étape 0, lecture seule) : combien de lignes réelles par source dans la file, combien
   de délégations et de demandes libres, quels rôles ouvrent `/approbations`.
4. **Recherche non finie** : le réseau de ce conteneur ne lit que github.com et www.microsoft.com (tout autre site :
   refusé par la politique réseau, nommé dans `recherche/`, jamais contourné). Restent à LIRE au poste : les pistes du
   tour 1 (NN/g, forums français et arabes, avis Capterra/G2, Odoo et SAP hors dépôt), et surtout **voir** des écrans de
   référence pour l'axe beauté (Linear Inbox, Things 3 « Aujourd'hui » : pistes non lues) et nommer la référence de K8.
   Le critère d'arrêt de L5.md § 3 bis n'est pas atteint ; aucune voix arabe ; rien sur une PME marocaine.
5. **Revue des maquettes** avec le fondateur, en même temps que H1-H10 ; puis verdict exigence par exigence par un
   agent autre que l'auteur sur les maquettes RETENUES (ici : mesures automatiques seulement, § 6).
6. **Goldens K10** : à enregistrer sur `6376250dd` avant toute refonte (figeage), pas faisable ici.
7. Pas d'outil « Auto-fix » dans cette session : la PR est suivie par abonnement à ses événements à la place.
   Le quota n'est pas lisible d'ici (k du contrat § 2 à fixer au poste).

### 4. Attend le fondateur
- H1 à H10 (`decisions-a-poser.md`). La plus lourde : **H1** — une bande « À traiter » en tête de l'accueil revient sur
  D-ASUP-7 (17/11/2026 : retirer les compteurs plutôt qu'une tuile « à faire »). Rien de ce qui en dépend n'est construit.
- Le déploiement, après fusion.

### 5. Choix pris seul (réversibles ; jamais des décisions de Reda)
- Délégation : modification et suppression réservées au délégant et à l'administrateur. Effet de bord : un
  « responsable » non administrateur qui crée une délégation pour un tiers ne peut plus la modifier ensuite.
- Étape de circuit lancée par le système : `demandeur` vide plutôt que la personne assignée.
- Route `/approbations/<source>/<id>` : ouvre la boîte filtrée sur la source, sans ouvrir la ligne (la fiche sur place
  dépend de H10).
- Chiffre calepinage : déplacé sous la clé `calepinage` ; le chiffre « uxviews » n'a pas été retiré (pas de liste
  serveur fiable des tuiles).
- « en retard » sur la pastille des visites : jugé sur la date servie, pas sur l'horloge du navigateur.

### 6. Maquettes
`maquettes/*.html` (autonomes, jetons de la maison) + `maquettes/captures/*.png` + `capturer.cjs` (mesures : tailles
de texte, espacements hors grille de 4, cibles trop petites, débordement). Ce sont des PROPOSITIONS : chaque vue porte
les numéros H dont elle dépend. État et mesures : voir la fin de ce fichier, § 8.

### 7. Reste à construire (lot 2, même branche, même PR tant qu'elle est ouverte ; sinon nouvelle PR de campagne)
Prouvable par la CI, sans décision : le motif d'un refus d'automatisation est jeté côté serveur ; l'onglet Délégations
offre encore « supprimer » au suppléant (désormais 403) ; l'onglet Délégations casse pour un compte qui ne peut pas
lire `/users/` ; préférences d'accueil (favoris, récents, ordre) partagées entre comptes d'un même navigateur
(demande `components/layout/PinnedApps.jsx` et `AppLauncher.jsx`, clés codées en dur) ; libellé périmé « contrats »
dans `components/ApprobationsAttentionCard.jsx`.
Visible à l'écran, donc à construire puis à NE PAS fusionner avant preuve au poste : A9 (la ligne disparaît sur place,
plus de rechargement après chaque décision), A10 (cibles), E6 (états de l'accueil).
Chez d'autres propriétaires (une ligne de tâche dans leur plan, pas écrite : les deux seules trouvées par le tri y
sont déjà, ADEV116 et ATCH11) : une requête de plus par ligne pour `demandeur` (sélecteur d'installations, circuit de
`core`) — à regrouper si la file grossit.
