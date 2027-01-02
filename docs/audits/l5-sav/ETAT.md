# État de la campagne L5 du module SAV

## Reprendre ici (mis à jour le 02/01/2027, session cloud)

**Régime : EXISTANT · L5.** Plan `PLAN_AUDIT_SAV.md` : 252 cochées, 0 ouverte. Aucune case cochée par cette session.
Branche : `l5-sav/campagne`, à jour sur origin, `main` du 02/01/2027 fusionné dedans. **Aucune PR ouverte** (règle : une seule à la fois pour toute la
campagne ; la 1823 a été fermée par le poste, qui la rouvre à son tour). **Rien n'est fusionné ni déployé.**

### Les trois lots de la branche

| Lot | Jusqu'au commit | Contenu | Peut partir ? |
|---|---|---|---|
| 1 | `4130c8f3f8` | Corrections prouvées par les tests, sans nouvel écran | Oui, quand vient le tour du SAV, si la CI est verte |
| 2 | `5afefd5722` | Nouveaux écrans et routes | **Non : le poste le prouve d'abord à l'écran** |
| 3 | la suite | Ce que les 22 réponses débloquent ; migration `0078` (champs facultatifs, rien de modifié ni supprimé) | **Non : même preuve à l'écran, le lot 2 d'abord** |

Pour livrer le lot 1 seul : partir de `4130c8f3f8`. Avant la PR du lot 2, appliquer les correctifs ci-dessous.

### Correctifs à appliquer par le poste (fichiers hors du périmètre SAV)
Dossier `a-appliquer/`, un jeu par lot. Appliqués dans cet ordre, ils passent tous (02/01/2027).
1. `LOT1-asav115-adresse-notification.patch` : **avec le lot 1**. L'essai cherchait l'ancienne adresse morte des notifications.
2. `LOT2-ez15-chemin-de-la-fiche.patch` : la fiche a changé de dossier ; sans lui, `frontend-static` est rouge.
3. `LOT2-essais-navigateur.patch` (après celui du lot 1) : dix fichiers d'essais suivent les nouveaux écrans (sections repliées à ouvrir, « Affecter et
   dater » au lieu d'un bouton par technicien, colonne « Garantie » à afficher, lien public mort, couverture décidée avant de facturer). Aucun contrôle retiré.

### Lot 1 : dix corrections (détail dans `tri.md`)
Adresses de notifications, réclamation rouverte, fusion refusée avec la bonne référence, coût récupéré
caché sans le droit, champs enregistrés avant la clôture, chiffres du cockpit, « Ma file ».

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
| D7, D8 | Le technicien saisit relevés et arrêts sur l'appareil de son ticket ; il ne lit que les contrats et retours des chantiers de son équipe, sans prix ni bouton d'écriture (Reda via le poste, 02/01/2027 : « Readings yes, contracts of his team only ») | |
| D9 | Alarme « résolue » à la main, case proposée à la clôture (décochée) | |
| D10 | Ligne « main-d'œuvre, à chiffrer » avec le temps relevé | |
| D11 | Brouillon de clôture gardé sur le téléphone | |
| D12 | Paliers d'escalade parqués derrière un interrupteur éteint | |
| D15, D16 | Une panne après la pose n'est plus une récidive ; affectation automatique des seules demandes de clients | |
| D19 | Appareil emporté puis rendu : deux reçus PDF, jours comptés ; aucun mot sur la loi | |
| D21, D22 | « Réglé à distance » dès « Nouveau » ; le technicien voit les appareils des chantiers de ses tickets | |

### Mesuré sur un vrai ERP (Django + écrans, base de démonstration, dans le conteneur)

| Geste | Avant | Maintenant | Cible |
|---|---|---|---|
| Ouvrir un ticket complet | 10 clics | **8** | 8 |
| Trier (ouvrir, technicien, demain, enregistrer) | 9 à 10 | **5** | 5 |
| Clôturer avec photo, pièce, cause, remède | 18 | **8** | 10 |

Relu dans la base. Téléphone, technicien, réseau coupé pendant la photo : l'écran la nomme, « Réessayer » n'envoie qu'elle.

### Tests joués ici le 02/01/2027, dans le conteneur (pas la CI GitHub)
- Serveur, module SAV entier, code final : 1 457 essais, tous verts. Écrans : 588 et 43 verts. Gardes, schéma et lint verts.
- Migration `0078` sur une base vide : appliquée, défaite, refaite ; rien d'oublié. Le reste des modules : en cours au
  moment d'écrire, aucune erreur sur les 828 premières.
- Navigateur, passe entière (141 essais, code du 01/01) : 112 verts, 29 rouges, chacun expliqué. 6 : stockage du conteneur
  arrêté, verts depuis. 2 : essais réécrits, verts. 1 (AERR29) : ordre des essais, rouge aussi sur `main`. 20 rouges sur `main` aussi.
- Navigateur, essais SAV et voisins rejoués sur le code final : 53, dont 48 verts (P114.3 lisait la mauvaise réponse, essai corrigé,
  vert 4 fois sur 4). Restent 5 rouges, rouges aussi sur `main` : ACSV114, ACSV115, P114.10, P121.1, et P122.1, qui n'échoue
  que les premiers jours de janvier (ses deux tickets tombent sur deux années ; avec deux dates de la même année, il passe).
- Les 88 autres essais n'ont pas été rejoués sur le code final. CI GitHub : pas lancée, aucune PR ouverte.

### Relectures par un critique séparé
Lot 2 : 5 défauts, corrigés. Lot 3 : 17 constats, corrigés (la portée des contrats après la réponse de Reda). Deuxième critique : 3
défauts, corrigés. Critique du poste : facture possible avec une ligne « à confirmer », corrigé. Troisième critique : 6
défauts, corrigés (visite prévue ou annulée montrée comme faite, facture vide ou contraire au calcul, lieu corrigé parti
trop tard) ; un 7e est aux Chantiers (ligne plus bas). Ces 6 derniers ont chacun un essai, mais pas de nouveau critique.

### Non vérifié
- Sélecteur de date d'un vrai téléphone ; vrai volume (la démonstration a 10 tickets). Production non lue : tickets par mois et par canal, parts sans chantier et en retard.

### Limites connues
- La date de tournée ne laisse pas de ligne dans l'historique ; le serveur ne vérifie pas que l'appareil est du chantier.
- Chaque ticket en pause coûte 2 requêtes de plus ; chaque fiche lit tous les chantiers ; « en retard » : 0,69 s à 2 500 tickets.
- Brouillon de clôture : photos et pièces ne survivent pas à un rechargement, le reste si.
- Un ticket créé par l'API publique n'est pas affecté automatiquement.
- Contrat sans quota : « à confirmer », exprès, alors que le modèle dit « illimité ». La trace d'une alarme résolue à la clôture n'est que dans l'historique du ticket.
- **Tant qu'une des trois lignes est « à confirmer », ni facture automatique ni devis de réparation, pour personne**
  (Reda via le poste, 02/01/2027 : « Yes, refuse until decided »). En pratique un responsable décide la main-d'œuvre de CHAQUE dépannage
  facturé, même sous contrat, et le déplacement hors contrat (sauf réglé à distance). Clôturer un ticket couvert reste possible.
- Ni la facture ni le devis automatiques ne portent le déplacement (la facture le dit, le devis non), et une facture faite à la main ne se relie pas au ticket : un
  responsable clôt alors « sans facture » en écrivant son numéro.
- Un technicien dont le ticket n'a pas de chantier ne lit pas les contrats attachés à un chantier de ce client.
- Le lien public d'un ticket résolu, annulé ou fusionné reste ouvert ; il ne s'éteint que 90 jours après une clôture.
- Un ticket résolu sans dire comment n'est plus compté « à distance » : le taux « réglé à distance » peut baisser.

### Gestes à jouer à l'écran par le poste (1440, puis 375 pour T)
Comptes : responsable (R), technicien sans prix (T). Chaque geste : relire après rechargement.
1. R, nouveau ticket, en journée : le message « demande reçue » s'ouvre avec le texte, le numéro et un lien qui marche.
   Ouvrir WhatsApp : la trace est dans l'historique, et le message n'est plus proposé. La nuit : il se reprend dans « Suivi client ».
2. R, ticket « Nouveau » : technicien, « Demain », « Mettre à jour ».
3. R, « On attend : Fabricant » avec une date, puis « Réponse du fabricant reçue » ; la liste annonce la relance.
4. R, « Décider la couverture » : main-d'œuvre « payant » sous garantie ; clôturer sans facture est refusé, avec quoi faire.
   Une ligne encore « à confirmer » : « Facturer » et « Devis de réparation » refusés, la ligne nommée. Tout « couvert » : la clôture passe. T ne peut pas décider et ne lit aucun montant.
5. R, « Appareil du client » : emporter, reçu de prise, rendre, reçu de retour (ouvrir les deux PDF).
6. R, « Réglé à distance » depuis « Nouveau » ; la page publique n'annonce aucune intervention.
7. T, clôture au téléphone : recharger au milieu, le brouillon revient ; couper le réseau, l'état de chaque envoi est dit.
8. R, clôture d'un ticket né d'une alarme : la case est décochée ; cochée, l'alarme devient « résolue ».
9. R, « Garanties fournisseur », « Dossier » : facture cochée, accord, pièce reçue, ancienne pièce renvoyée, relance.
10. T, contrats, retours et équipement du chantier de son ticket : lisibles, sans prix ; il ajoute un relevé et un arrêt.
11. Page publique d'un ticket ouvert, en attente, résolu après visite (l'étape « Intervention » y est) ; page du QR : type d'appareil seul.
Joués ici sur la base de démonstration (captures `captures/lot3-*`) : R à 1440 : 3, 4 (couvert seulement), 5, 6, 8, 9 ; T à
375 : lecture de 10 ; 11 : ticket en attente seulement. Jamais joués ici : 1 en journée, 7 sur ce lot, saisies de 10.

### Ce qui attend le poste, dans l'ordre
1. Lot 1 : rouvrir la PR à son tour, laisser la CI juger.
2. Lot 2 : rejouer les trois gestes du tableau à 1440 et 375 sur l'ERP d'essai, regarder chaque écran à côté de sa
   maquette (`maquettes/`), appliquer les correctifs, puis PR.
3. Lot 3 : jouer les gestes ci-dessus, la migration `0078` sur une vraie base, puis PR.
4. Déposer ces lignes dans le plan de leur propriétaire (les claims sont refusées à une session cloud, erreur 403) :
   - CRM : la recherche de client ne cherche que par nom et ICE ; ajouter le téléphone (06…, +212…, avec espaces).
   - Records (`views.py`, `services.py`) : des lignes de « Ma file » mènent à `/sav` sans le numéro du ticket.
   - Chantiers : pas de filtre `?client=` sur la liste des chantiers ; signature sur place dans `pages/interventions`.
   - Système de design : bordures des jetons à 1,3 à 1,6 pour 1 sur blanc, sous le 3 pour 1 demandé (XS-B2).
   - Ventes : `create_devis_pour_ticket` laisse tomber une ligne sans produit (main-d'œuvre) ; facturer ligne par ligne,
     pour suivre les trois lignes de couverture quand elles diffèrent.
   - Chantiers (`installations/selectors.py`, interventions ouvertes d'un ticket) : une intervention annulée compte comme
     ouverte et empêche de clôturer le ticket, même avec un motif.
   - Chantiers : un filtre `types=` au sélecteur des interventions (pose et dépannage le même jour).
   - Reporting : `resolution_a_distance` n'est affiché nulle part ; la recherche globale (`search.py`, `_SANS_PORTEE`) et le
     calendrier montrent encore à un technicien le client de chaque contrat de la société : reprendre `regles_vues.contrats_lisibles`.
   - Public : la page `/e/:token` n'a pas la balise qui interdit l'indexation (l'en-tête du serveur l'a).
5. Branche `l5-sav/a-prouver` : reprise dans les lots 2 et 3, le poste peut l'effacer.

### Ce qui attend le fondateur
- Les quatre autres textes « Messages au client » : rouverte, rendez-vous posé, déplacé, annulé.
- Les papiers de garantie et la procédure de retour de son distributeur marocain (D4).
- Les points de la fiche d'entretien, avec son technicien (D6).

### Où lire le reste
`inventaire.md` · `tri.md` (A 1 · B 3 · C 0 · D 3 · E 5 · F 4 · G 0 · H 4 · I 0 · J 0) ·
`recherche/SYNTHESE-RECHERCHE.md` · `contrat-de-sortie.md` · `maquettes/VERDICTS.md` · `captures/`
