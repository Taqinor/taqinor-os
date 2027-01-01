# État de la campagne L5 du module SAV

## Reprendre ici (mis à jour le 01/01/2027 au soir, session cloud)

**Régime : EXISTANT · L5.** Plan `PLAN_AUDIT_SAV.md` : 252 cochées, 0 ouverte. Aucune case cochée par cette session.
Branche : `l5-sav/campagne`, à jour sur origin. **Aucune PR ouverte** (règle : une seule à la fois pour toute la
campagne ; la 1823 a été fermée par le poste, qui la rouvre à son tour). **Rien n'est fusionné ni déployé.**

### Les deux lots de la branche

| Lot | Jusqu'au commit | Contenu | Peut partir ? |
|---|---|---|---|
| 1 | `4130c8f3f8` | Corrections prouvées par les tests, sans nouvel écran | Oui, quand vient le tour du SAV, si la CI est verte |
| 2 | la suite | Nouveaux écrans et routes | **Non : le poste le prouve d'abord à l'écran** |

Pour livrer le lot 1 seul : partir de `4130c8f3f8`. Avant la PR du lot 2, appliquer les correctifs ci-dessous.

### Correctifs à appliquer par le poste (fichiers hors du périmètre SAV)
Dossier `a-appliquer/`, un jeu par lot. `git apply --check` passe sur les trois (01/01/2027).
1. `LOT1-asav115-adresse-notification.patch` : **avec le lot 1**. L'essai cherchait l'ancienne adresse morte des notifications.
2. `LOT2-ez15-chemin-de-la-fiche.patch` : la fiche a changé de dossier ; sans lui, `frontend-static` est rouge.
3. `LOT2-essais-navigateur.patch` : dix essais suivent les nouveaux écrans (sections repliées à ouvrir, « Affecter et
   dater » au lieu d'un bouton par technicien, colonne « Garantie » à afficher, lien public mort). Aucun contrôle retiré.

### Lot 1 : dix corrections
Adresses de six notifications ; appareil prêté non rendu signalé une fois ; réclamation rouverte sans date de fin ;
refus de fusion qui cite la référence de la facture ; ticket du QR noté « portail » ; coût récupéré caché sans le droit
de voir les prix d'achat ; priorité et autres champs enregistrés avant la clôture ; chiffres du cockpit sans lien
interdit ; « Ma file » ouvre le bon ticket ; commentaires faux corrigés.

### Lot 2 : ce qui est construit

| Écran | Ce qui change | Exigences |
|---|---|---|
| Liste `/sav` | Vues du matin avec leur nombre (en retard, à risque, aujourd'hui, en attente), filtres gardés dans l'adresse, technicien et date en lot | XS-S3, S8, S11, B1, B3, S9 |
| Nouveau ticket | Une fenêtre complète ; tickets déjà ouverts du client montrés avant d'enregistrer | XS-S1, F16 |
| Fiche | Décision en tête (statut, priorité, technicien, date), chantier et appareil au choix, « Réglé à distance », sections repliées | XS-S4, F4, F5, F24, B4, S6 |
| Clôture | Un seul écran ; ce qui est parti ne repart pas, ce qui manque est nommé | XS-S5, S12, F6 |
| Équipement | Historique de l'appareil et état de supervision | XS-F15, F26 |
| Pages publiques | Lien mort, appareil retiré et panne réseau distingués ; nom de la société lu du serveur | XS-F18, B5, B6, S9 |
| Serveur | Garantie du rapport jugée à l'ouverture ; devis de réparation avec les pièces ; compte de portail refusé comme technicien | XS-F13, F12 |

### Mesuré sur un vrai ERP (Django + écrans, base de démonstration, dans le conteneur)

| Geste | Avant | Maintenant | Cible |
|---|---|---|---|
| Ouvrir un ticket complet | 10 clics | **8** | 8 |
| Trier (ouvrir, technicien, demain, enregistrer) | 9 à 10 | **5** | 5 |
| Clôturer avec photo, pièce, cause, remède | 18 | **8** | 10 |

- Chaque enregistrement relu dans la base après coup : technicien, date, statut, cause, remède, lieu.
- Nombres des vues du matin recomptés à la main sur les tickets semés : 2, 3, 3, 1, justes.
- Téléphone, compte technicien : clôture jouée avec le réseau coupé pendant la photo ; l'écran nomme la photo non
  partie, « Réessayer » n'envoie qu'elle. Ticket résolu une seule fois.

### Tests joués ici

| Contrôle | Résultat |
|---|---|
| `manage.py test apps.sav` et le contrôle des pages publiques (serveur du lot 2, complet) | 1 330 sur 1 330 |
| Même suite sur `origin/main`, pour comparer | 1 295 sur 1 295 |
| `vitest run src/pages/sav src/components/sav src/features/sav` | 404 sur 404 |
| `eslint` sur ces dossiers | propre |
| Gardes `scripts/check_*.py` | verts, sauf `cve_severite`, `lighthouse` et `mutation_score`, déjà rouges sur `main` dans ce conteneur, et `stages`, gêné par d'anciens dossiers de travail |
| `lint-imports` | 23 règles tenues, 0 rompue |
| Construction du site (`vite build`) avec les correctifs | passe |
| Essais complets dans un navigateur | main et lot 2 joués côte à côte ; **aucun écart restant sur les tickets** (détail ci-dessous) |
| Branche fusionnée à blanc avec `main` du soir (53 commits de plus) | sans conflit ; serveur 1 330 sur 1 330, écrans 404 sur 404, `lint-imports` 23 tenues |
| CI GitHub | **jamais rendue en entier** : pas de PR ouverte |

Base de test : tables créées depuis les modèles, sans jouer les migrations. Le SAV n'ajoute aucune migration.

### Essais complets dans un navigateur (serveur réel, correctifs appliqués)
Joués sur `main` et sur le lot 2 : `ux-bulk-edit-undo`, `asav`, `asav2`, `asav5`, `apub2`, `adrg3`, `aerr5` ; et, pour les
tickets, `acsv`, `aerr`, `aerr7`, `aerr8`, `adrg9`. Sur le lot 2 : `aerr4`, `aerr15`, `amon`. Ils ont trouvé trois vrais défauts, corrigés : comptes par statut
absents à 1280 px, deux boutons « Plus » confondus, libellés de la décision non reliés à leur champ.
- Rouges sur `main` aussi, donc pas de ce lot : AERR25, P114.10, P121.1, P122.1 (ses dates tombent en 2026 alors que le
  quota se compte en 2027), ADRG34, ADRG35, ADRG36, ADRG39 ; ACSV114 et ACSV115 se bloquent au rechargement des deux côtés ;
  AERR58, AERR59, AERR65 et AERR128 (autres modules), rejoués sur `main` : mêmes échecs.
- À rejouer par le poste : `apdf`, qui demande Docker et des devis de sa base (rouge ici faute de ces données).

### Relecture finale du lot 2 par un critique séparé
Un défaut sérieux, deux moyens, deux mineurs : tous corrigés et testés. Le sérieux : une clôture pouvait passer avant que
ses pièces soient enregistrées ; elles partent maintenant d'abord, et un échec bloque la clôture.

### Non vérifié
- Sélecteur de date natif d'un vrai téléphone ; vrai volume de données (la démonstration a 10 tickets).
- Production non lue : tickets par mois et par canal, part sans chantier, part en retard.
- Règle d'arrêt de la recherche : voir `recherche/SYNTHESE-RECHERCHE.md` (contre-vérifiée par une autre session).

### Lenteurs mesurées, non corrigées
- Chaque ticket en pause coûte 2 requêtes de plus sur la liste (`models.py`, calcul du délai) ; plus ancien que la branche.
- Chaque fiche ouverte lit tous les chantiers, faute de filtre par client côté Chantiers.
- La vue « en retard » prend 0,69 s avec 2 500 tickets.

### Limites connues du lot 2
- La date de tournée posée en lot ne laisse pas de ligne dans l'historique (l'action d'un seul ticket non plus).
- Les comptes s'affichent par leur identifiant, comme partout dans l'ERP.
- « Qui détient l'accès » à la supervision : aucune donnée en base, donc non affiché.
- « Réglé à distance » n'apparaît pas sur un ticket « Nouveau » : D21.
- Un technicien sans le chantier ne voit que l'appareil déjà lié : D22.
- Le serveur ne vérifie pas que l'appareil choisi appartient au chantier choisi (l'écran, si).

### Ce qui attend le poste, dans l'ordre
1. Lot 1 : rouvrir la PR à son tour, laisser la CI juger.
2. Lot 2 : rejouer les trois gestes du tableau à 1440 et 375 sur l'ERP d'essai, regarder chaque écran à côté de sa
   maquette (`maquettes/`), appliquer les correctifs, puis PR.
3. Poser les 22 décisions en une fois : `decisions-a-poser.md`, images dans `maquettes/Choix.html`.
4. Déposer ces lignes dans le plan de leur propriétaire (les claims sont refusées à une session cloud, erreur 403) :
   - CRM : la recherche de client ne cherche que par nom et ICE ; ajouter le téléphone (06…, +212…, avec espaces).
   - Records (`views.py`, `services.py`) : des lignes de « Ma file » mènent à `/sav` sans le numéro du ticket.
   - Chantiers : pas de filtre `?client=` sur la liste des chantiers ; signature sur place dans `pages/interventions`.
   - Système de design : bordures des jetons à 1,3 à 1,6 pour 1 sur blanc, sous le 3 pour 1 demandé (XS-B2).
   - Public : la page `/e/:token` n'a pas la balise qui interdit l'indexation (l'en-tête du serveur l'a).
5. Branche `l5-sav/a-prouver` : n'en garder que l'affectation automatique, après D16. Le reste est dans le lot 2.

### Ce qui attend le fondateur
- Les 22 décisions, recommandation en premier. Les écrans qui en dépendent sont dessinés, pas construits.
- Les papiers de garantie et la procédure de retour de son distributeur marocain (D4).

### Relancer l'ERP dans un conteneur (marche le 01/01/2027)
Postgres avec `vector`, Redis (`config set save ""`, sinon il écrit `dump.rdb` dans le dépôt), un stockage S3 de
remplacement (`moto_server -p 9000`), réglages Django qui désactivent les migrations, `migrate --run-syncdb`,
`seed_demo`, puis `runserver` et Vite avec un relais `/api`. Semer des causes et des remèdes, sinon la clôture n'en
propose pas.

### Où lire le reste
`inventaire.md` · `tri.md` (A 1 · B 3 · C 0 · D 3 · E 5 · F 4 · G 0 · H 4 · I 0 · J 0) ·
`recherche/SYNTHESE-RECHERCHE.md` · `contrat-de-sortie.md` · `maquettes/VERDICTS.md` · `captures/`
