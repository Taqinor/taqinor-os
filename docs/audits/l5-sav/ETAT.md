# État de la campagne L5 du module SAV

## Reprendre ici (mis à jour le 01/01/2027 au soir, session cloud)

**Régime : EXISTANT · L5.** Plan `PLAN_AUDIT_SAV.md` : 252 cochées, 0 ouverte. Aucune case cochée par cette session.
Branche : `l5-sav/campagne`, à jour sur origin. **Aucune PR ouverte** (règle : une seule à la fois pour toute la
campagne ; la 1823 a été fermée par le poste, qui la rouvre à son tour). **Rien n'est fusionné ni déployé.**

### Les trois lots de la branche

| Lot | Jusqu'au commit | Contenu | Peut partir ? |
|---|---|---|---|
| 1 | `4130c8f3f8` | Corrections prouvées par les tests, sans nouvel écran | Oui, quand vient le tour du SAV, si la CI est verte |
| 2 | `5afefd5722` | Nouveaux écrans et routes | **Non : le poste le prouve d'abord à l'écran** |
| 3 | la suite | Ce que les 22 réponses débloquent ; migration `0078` (champs facultatifs, rien de modifié ni supprimé) | **Non : même preuve à l'écran, le lot 2 d'abord** |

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

### Lot 3 : ce que chaque réponse a construit

| Réponse | À l'écran | Éteint ou vide tant que |
|---|---|---|
| D1, D18 | Brouillon WhatsApp proposé, ouvert d'un clic ; repris depuis « Suivi client » s'il était retenu la nuit. « Demande reçue » : texte choisi par Reda, par défaut | les quatre autres textes ne sont pas écrits : Paramètres SAV, « Messages au client » |
| D2 | Page publique : étapes datées, raison d'une attente, prochaine date, téléphone ; lien éteint 90 jours après la clôture ; QR : type d'appareil seul | |
| D3, D17 | « Qui paie ? » en trois lignes, décidé par un responsable avec un motif ; deux dates de garantie | |
| D4 | Retour au fabricant : étapes, pièces attendues, échéances, relance | les papiers du distributeur ne sont pas saisis |
| D5 | « On attend » et « Revoir le » ; le délai court toujours, sauf quand on attend le client | |
| D6 | Fiche d'entretien courte, par type | les points ne sont pas écrits avec le technicien |
| D7, D8 | Le technicien saisit relevés et arrêts ; il lit contrats et retours sans prix ni bouton d'écriture | |
| D9 | Alarme « résolue » à la main, case proposée à la clôture (décochée) | |
| D10 | Ligne « main-d'œuvre, à chiffrer » avec le temps relevé | |
| D11 | Brouillon de clôture gardé sur le téléphone | |
| D12 | Paliers d'escalade parqués derrière un interrupteur éteint | |
| D13, D14 | Notés seulement, rien à construire | |
| D15, D16 | Une panne après la pose n'est plus une récidive ; affectation automatique des seules demandes de clients | |
| D19 | Appareil emporté puis rendu : deux reçus PDF, jours comptés ; aucun mot sur la loi | |
| D21, D22 | « Réglé à distance » dès « Nouveau » ; le technicien voit les appareils des chantiers de ses tickets | |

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

Base de test : tables créées depuis les modèles, sans jouer les migrations. La migration `0078` du lot 3 n'est donc pas jouée par ces tests.

### Essais complets dans un navigateur (serveur réel, correctifs appliqués)
Joués sur `main` et sur le lot 2 : `ux-bulk-edit-undo`, `asav`, `asav2`, `asav5`, `apub2`, `adrg3`, `aerr5` ; et, pour les
tickets, `acsv`, `aerr`, `aerr7`, `aerr8`, `adrg9`. Sur le lot 2 : `aerr4`, `aerr15`, `amon`. Ils ont trouvé trois vrais défauts, corrigés : comptes par statut
absents à 1280 px, deux boutons « Plus » confondus, libellés de la décision non reliés à leur champ.
- Rouges sur `main` aussi, donc pas de ce lot : AERR25, P114.10, P121.1, P122.1, ADRG34, ADRG35, ADRG36, ADRG39,
  AERR58, AERR59, AERR65, AERR128 ; ACSV114 et ACSV115 se bloquent au rechargement des deux côtés.
- À rejouer par le poste : `apdf`, qui demande Docker et des devis de sa base (rouge ici faute de ces données).

### Relectures par un critique séparé
Lot 2 : 1 défaut sérieux, 2 moyens, 2 mineurs, tous corrigés. Lot 3 : 17 constats, dont 4 sérieux (clôture et facture qui
ignoraient « qui paie ? », montants lus par un technicien, dernier message au client faux) ; 16 corrigés avec un essai
chacun, 1 laissé à trancher (portée des contrats, plus bas). Les correctifs n'ont pas eu de deuxième critique.

### Non vérifié
- Sélecteur de date natif d'un vrai téléphone ; vrai volume de données (la démonstration a 10 tickets).
- Production non lue : tickets par mois et par canal, part sans chantier, part en retard.
- Règle d'arrêt de la recherche : voir `recherche/SYNTHESE-RECHERCHE.md` (contre-vérifiée par une autre session).

### Limites connues du lot 2
- La date de tournée ne laisse pas de ligne dans l'historique ; le serveur ne vérifie pas que l'appareil est du chantier.
- Chaque ticket en pause coûte 2 requêtes de plus ; chaque fiche lit tous les chantiers ; « en retard » : 0,69 s à 2 500 tickets.

### Limites connues du lot 3
- Brouillon de clôture : photos et pièces ne survivent pas à un rechargement, le reste si.
- Un ticket créé par l'API publique n'est pas affecté automatiquement.
- Contrat sans quota : la couverture reste « à confirmer », exprès, alors que le modèle dit « illimité ».
- La trace d'une alarme résolue à la clôture n'est que dans l'historique du ticket.
- La facture automatique ne porte jamais le déplacement, et une facture faite à la main ne se relie pas au ticket : un
  responsable clôt alors « sans facture » en écrivant son numéro.
- **À trancher** : un technicien limité à son équipe lit tous les contrats et retours de la société (sans prix), alors
  que la fiche de l'appareil du même chantier lui est fermée. D8 ne dit pas la portée ; laissé ouvert.

### Gestes à jouer à l'écran par le poste (1440, puis 375 pour T)
Comptes : responsable (R), technicien sans prix (T). Chaque geste : relire après rechargement.
1. R, nouveau ticket, en journée : le message « demande reçue » s'ouvre avec le texte, le numéro et un lien qui marche.
   Ouvrir WhatsApp : la trace est dans l'historique, et le message n'est plus proposé. La nuit : il se reprend dans « Suivi client ».
2. R, ticket « Nouveau » : technicien, « Demain », « Mettre à jour ».
3. R, « On attend : Fabricant » avec une date, puis « Réponse du fabricant reçue » ; la liste annonce la relance.
4. R, « Décider la couverture » : main-d'œuvre « payant » sous garantie ; clôturer sans facture est refusé, avec quoi faire.
   Tout « couvert » : la clôture passe. T ne peut pas décider et ne lit aucun montant.
5. R, « Appareil du client » : emporter, reçu de prise, rendre, reçu de retour (ouvrir les deux PDF).
6. R, « Réglé à distance » depuis « Nouveau » ; la page publique n'annonce aucune intervention.
7. T, clôture au téléphone : recharger au milieu, le brouillon revient ; couper le réseau, l'état de chaque envoi est dit.
8. R, clôture d'un ticket né d'une alarme : la case est décochée ; cochée, l'alarme devient « résolue ».
9. R, « Garanties fournisseur », « Dossier » : facture cochée, accord, pièce reçue, ancienne pièce renvoyée, relance.
10. T, contrats, retours et équipement du chantier de son ticket : lisibles, sans prix ; il ajoute un relevé et un arrêt.
11. Page publique d'un ticket ouvert, en attente, résolu ; page du QR : type d'appareil seul.
Joués ici sur la base de démonstration, compte administrateur à 1440 : 3, 4 (couvert seulement), 5, 6 (sans la page publique), 8, 9.

### Ce qui attend le poste, dans l'ordre
1. Lot 1 : rouvrir la PR à son tour, laisser la CI juger.
2. Lot 2 : rejouer les trois gestes du tableau à 1440 et 375 sur l'ERP d'essai, regarder chaque écran à côté de sa
   maquette (`maquettes/`), appliquer les correctifs, puis PR.
3. Lot 3 : jouer les gestes ci-dessous, la migration `0078` sur une vraie base, puis PR.
4. Déposer ces lignes dans le plan de leur propriétaire (les claims sont refusées à une session cloud, erreur 403) :
   - CRM : la recherche de client ne cherche que par nom et ICE ; ajouter le téléphone (06…, +212…, avec espaces).
   - Records (`views.py`, `services.py`) : des lignes de « Ma file » mènent à `/sav` sans le numéro du ticket.
   - Chantiers : pas de filtre `?client=` sur la liste des chantiers ; signature sur place dans `pages/interventions`.
   - Système de design : bordures des jetons à 1,3 à 1,6 pour 1 sur blanc, sous le 3 pour 1 demandé (XS-B2).
   - Ventes : `create_devis_pour_ticket` laisse tomber une ligne sans produit (main-d'œuvre) ; facturer ligne par ligne,
     pour suivre les trois lignes de couverture quand elles diffèrent.
   - Chantiers : un filtre `types=` au sélecteur des interventions (pose et dépannage le même jour).
   - Reporting : `resolution_a_distance` est calculé par le SAV et affiché nulle part.
   - Public : la page `/e/:token` n'a pas la balise qui interdit l'indexation (l'en-tête du serveur l'a).
5. Branche `l5-sav/a-prouver` : tout est repris dans les lots 2 et 3, elle peut être effacée par le poste.

### Ce qui attend le fondateur
- Les quatre autres textes « Messages au client » : rouverte, rendez-vous posé, déplacé, annulé.
- Les papiers de garantie et la procédure de retour de son distributeur marocain (D4).
- Les points de la fiche d'entretien, avec son technicien (D6).

### Relancer l'ERP dans un conteneur (marche le 01/01/2027)
Postgres avec `vector`, Redis (`config set save ""`, sinon il écrit `dump.rdb` dans le dépôt), un stockage S3 de
remplacement (`moto_server -p 9000`), réglages Django qui désactivent les migrations, `migrate --run-syncdb`,
`seed_demo`, puis `runserver` et Vite avec un relais `/api`. Semer des causes et des remèdes, sinon la clôture n'en
propose pas.

### Où lire le reste
`inventaire.md` · `tri.md` (A 1 · B 3 · C 0 · D 3 · E 5 · F 4 · G 0 · H 4 · I 0 · J 0) ·
`recherche/SYNTHESE-RECHERCHE.md` · `contrat-de-sortie.md` · `maquettes/VERDICTS.md` · `captures/`
