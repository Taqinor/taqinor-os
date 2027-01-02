# État de la campagne L5 du module SAV

## Reprendre ici (mis à jour le 02/01/2027, session cloud)

**Régime : EXISTANT · L5.** Plan `PLAN_AUDIT_SAV.md` : 252 cochées, 0 ouverte. Aucune case cochée par cette session.
Branche : `l5-sav/campagne`, `main` du 02/01/2027 (après Ventes lot 2) fusionné dedans. **PR 1823 fermée le 02/01 par le poste**, le temps que
Reporting passe ; les correctifs sont poussés, le poste la rouvre à son tour. **Rien n'est fusionné dans `main` ni déployé.** La fusion attend le rejeu, par le poste, des points ci-dessous.

### Revue d'écran du poste (commit `f12c4cb25`) : corrigée, à rejouer
Chaque point a un essai qui échouait avant. « Vu ici » = rejoué dans un vrai navigateur, dans le conteneur, le 02/01.

| Point | Maintenant | Vu ici |
|---|---|---|
| D1 | « Clôture rapide » retirée : cause et remède exigés, ou un motif écrit | oui |
| D2 | Équipement : champs en lecture seule, et dit, pour qui ne peut pas écrire | oui |
| D3 | Retours fournisseur, liste vide : plus d'invitation à créer sans le droit | oui |
| D4 | « Décidé par », « Emporté par » : l'identifiant quand le compte n'a pas de nom | oui |
| D5 | Rendre : l'état au retour est exigé et seul imprimé sur le reçu de retour | oui (serveur et PDF) |
| D6 | Page publique : le titre est l'étape en cours | oui |
| a | Date de tournée vide après rechargement : l'enregistrement fait deux envois (fiche, puis date). Rechargé entre les deux : 10 dates perdues sur 12, technicien gardé, aucune erreur ; une fois « Ticket mis à jour » affiché : 12 gardées sur 12. Le navigateur avertit une personne avant ce rechargement ; un robot passe outre. Pas de changement | oui |
| b | « Demain » un jour non travaillé (calendrier de la société) : l'écran le dit et propose le jour suivant | oui |
| c | Message retenu (nuit, jour non travaillé) : « Suivi client » le garde, « en attente » ; avant, il n'y montrait rien | oui |

Changé aussi pour la CI : refus dépendant des données en 409 ; attente sous verrou ; résoudre une alarme exige
`sav_gerer` (avant, tout responsable le pouvait) ; les autres droits par action sont ceux d'avant, et testés un par un.

### À appliquer par le poste (dossier `a-appliquer/`, hors du périmètre SAV)
- `LOT3-tests-facture-ticket-decide.patch` : **sans lui, deux lots de la CI (4 et 7) restent rouges.** Trois essais (Facturation :
  `test_intervention_rattachee_ticket_refusee`, `test_ticket_sav_brouillon_sans_numero_legal` ; Ventes :
  `test_suppression_brouillon_libere_le_ticket_sav`) facturent un ticket sans équipement ni décision. Les trois lignes y sont
  « à confirmer » : le refus est la règle choisie par Reda. L'essai décide donc d'abord, par l'API. Joué ici : 42 verts.
- `LOT3-essai-navigateur-cloture.patch` : ACSV111 cliquait sur « Clôture rapide ». Joué ici : vert.

Les trois lots partent ensemble dans la PR 1823. Migration `0078` : champs facultatifs, rien de modifié ni supprimé.

### Autres correctifs hors périmètre (`LOT1-*`, `LOT2-*`, `MEMOIRE-*`) : APPLIQUÉS (commit `d5caf7c50b`), ne pas les rejouer
Adresse de notification (ASAV115), chemin de la fiche (EZ15), dix fichiers d'essais navigateur et leur aide, mémoire du SAV.

### Lot 1 et lot 2 : ce qui est construit (détail : `tri.md`, `SYNTHESE.md`)
Lot 1 : dix corrections sans nouvel écran. Lot 2 : vues du matin et filtres dans l'adresse (`/sav`), création en une fenêtre avec les tickets
déjà ouverts, décision en tête de fiche, clôture sur un écran, historique d'équipement, pages publiques, garantie jugée à l'ouverture.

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
- Code avec `main` du 02/01 (après Ventes lot 2) : serveur, module SAV entier, 1 501 essais verts ; écrans, 4 595 essais node et 20 810 essais de composants verts, lint
  sans erreur. Gardes de la CI : toutes vertes sauf deux auto-tests d'outillage (pas de PowerShell ici ; `test_ci_guards`), que la CI n'a pas signalés.
- Migration `0078` sur une base vide : appliquée, défaite, refaite ; rien d'oublié. Toutes les
  migrations des autres modules sont passées aussi, aucune en attente.
- Navigateur, passe entière (141 essais, code du 01/01) : 112 verts, 29 rouges : 8 dus au stockage arrêté ou essais réécrits, verts depuis ; 21 rouges sur `main` aussi.
- Navigateur, essais SAV et voisins rejoués sur le code final (`f12c4cb251`) : 53, dont 48 verts. Restent 5 rouges, rouges aussi sur `main` : ACSV114, ACSV115, P114.10, P121.1, et P122.1, qui n'échoue
  que les premiers jours de janvier (ses deux tickets tombent sur deux années ; avec deux dates de la même année, il passe).
- Les 88 autres essais, et ces 53 depuis la revue d'écran (sauf ACSV111), n'ont pas été rejoués.

### Relectures par un critique séparé
Six passes (lots 2 et 3, poste comprise) ; tous les défauts du périmètre corrigés, deux rendus à Chantiers et Reporting (plus bas).
Les trois derniers correctifs de la quatrième critique, et ceux de la revue d'écran, n'ont pas eu de nouveau critique.

### Non vérifié
- Sélecteur de date d'un vrai téléphone ; vrai volume (la démonstration a 10 tickets). Production non lue : tickets par mois et par canal, parts sans chantier et en retard.

### Limites connues
- La date de tournée ne laisse pas de ligne dans l'historique.
- Chaque ticket en pause coûte 2 requêtes de plus ; chaque fiche lit tous les chantiers ; « en retard » : 0,69 s à 2 500 tickets.
- Brouillon de clôture : photos et pièces ne survivent pas à un rechargement, le reste si.
- Un ticket créé par l'API publique n'est pas affecté automatiquement.
- Contrat sans quota : « à confirmer », exprès, alors que le modèle dit « illimité ». La trace d'une alarme résolue à la clôture n'est que dans l'historique du ticket.
- **Tant qu'une des trois lignes est « à confirmer », ni facture automatique ni devis de réparation, pour personne**
  (Reda via le poste, 02/01/2027 : « Yes, refuse until decided »). En pratique un responsable décide la main-d'œuvre de CHAQUE dépannage
  facturé, même sous contrat, et le déplacement hors contrat (sauf réglé à distance). Clôturer un ticket couvert reste possible.
- Ni la facture ni le devis automatiques ne portent le déplacement (la facture le dit, le devis non), et une facture faite à la main ne se relie pas au ticket : un
  responsable clôt alors « sans facture » en écrivant son numéro.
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
1. Appliquer les deux correctifs ci-dessus, rejouer les points de la revue d'écran.
2. Lot 2 : rejouer les trois gestes du tableau à 1440 et 375 sur l'ERP d'essai, regarder chaque écran à côté de sa
   maquette (`maquettes/`), puis PR.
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
   - **Reporting, à faire en premier** : `insights.py::recurring_revenue` (`reporting/insights/recurring-revenue/`) montre à un
     technicien TOUS les contrats de la société AVEC LES PRIX (prouvé, 200). Contraire à D8 ; défaut ancien, aussi sur `main`.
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
