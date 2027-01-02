# État de la campagne L5 du module SAV

## Reprendre ici (mis à jour le 02/01/2027, session cloud)

**Régime : EXISTANT · L5.** Plan `PLAN_AUDIT_SAV.md` : 252 cochées, 0 ouverte. Aucune case cochée par cette session.
Branche : `l5-sav/campagne`, `main` du 02/01/2027 (Reporting compris) fusionné dedans. **PR 1823 fermée le 02/01 par le poste**, le temps que
Reporting passe (fusionné depuis) ; les correctifs sont poussés, le poste la rouvre à son tour. **Rien n'est fusionné dans `main` ni déployé.** La fusion attend le rejeu, par le poste, des points ci-dessous.

### Quatrième rejeu du poste (commit `27397d0b3`) : rien de bloquant ; trois points traités
- R4-1 : vider « Date de tournée » la retire, l'écran l'annonce, et le message « rendez-vous annulé » est proposé (la nuit, il ne se reprend pas).
- R4-2 : aucun changement. « Planifié » sur un ticket clôturé est une réouverture, règle écrite (`machine_etats.py`, XSAV11), comptée et tracée ; essai ajouté.
- Réserve levée : cause et remède offerts au bouton « Résoudre » de l'intervention, dans `LOT11` (écran des Chantiers). À appliquer par le poste.

### Troisième rejeu du poste (commit `d5aed21d1`) : corrigé, rejoué
- **R1, résolu tout seul.** Deux chemins automatiques, pas un de plus : intervention terminée (`sav/receivers.py`), réserve levée
  (`installations/services.py`). Tous deux reprennent ce que le technicien a écrit : lignes « Cause : … », « Remède : … », « Cause non trouvée : … »,
  « Sans remède : … » du compte rendu, champs de même nom de la fiche d'intervention, texte de levée de la réserve. Le compte rendu n'a **pas** de champ
  cause ni remède : une phrase libre n'est jamais interprétée ; un nom absent de nos listes est cité à l'historique et reste à choisir. Ce qui manque :
  « Cause et remède à renseigner avant clôture » en liste, Kanban et fiche, bouton « Renseigner » qui mène aux deux champs.
  La liste ouvre sur les tickets ouverts : la mention se voit avec « Résolu » ou en Kanban.
- Refus de transition : noms des statuts, plus les codes. Réponse type refusée : plus le code interne. Page publique « Nouveau » : titre « Demande reçue », « Prise en charge » à venir.
- Téléphone, 390 px, quatre messages joués : le lien de « demande rouverte » élargissait parfois la fenêtre de 66 px ; corrigé. « Demande reçue » non jouée à cette largeur.
- **Joués ici dans un navigateur.** Kanban : **il n'y a pas de glisser** (carte tirée : rien ne bouge ; un clic ouvre la fiche). Réponses types : créées dans les
  réglages, insérées, variables remplies ; celle qui résout est refusée sans cause ni remède. Clôture automatique (7 jours, tickets vieux de 30) : avec cause
  et remède, clôturé et noté ; sans, reste « Résolu » avec la mention. Intervention : signal de fin émis à la main (l'écran exige six photos), la route est essayée côté serveur.
- P121.1 et P114.10 : données d'essai corrigées (`LOT9`, `LOT10`). ACSV114, ACSV115 : rouges aussi sur `main`, même erreur, cause non cherchée (`preuves.md`).

### Deuxième rejeu (commit `fa8886bb4`) : corrigé
D1 (règle « cause et remède, ou un motif écrit » sur le serveur, `cause_remede.py`), « Demain » (jour ouvré de la société), N2 (codes), N3 (choix du client), N4 (« Remplacé »), N5 (Kanban et compteurs).

Portes vers « Résolu », chacune essayée sans cause ni remède (refusée) puis avec (acceptée) : « Résoudre » ; « Réglé à distance » ;
« Plus > Statut », qui est l'action en lot ; réponse type ; assistant. Un PATCH du statut est ignoré (essai déjà présent). Le Kanban n'a pas
de glisser, et la « clôture rapide » n'existe plus.
Exemptées exprès, car personne n'y choisit : les deux chemins automatiques de R1.

**Clôturer l'exige aussi (Reda via le poste, 02/01/2027 : « Yes, require them »)**, quoi que ce soit qui ait résolu le ticket. Portes
essayées sans (refusées, le code d'avant acceptait) puis avec (acceptées) : « Clôturer », « Clôturer sans facture », lot « Statut → Clôturé »,
réponse type, assistant, **et le balayage qui clôt seul les tickets dormants** (éteint par défaut) : sans cause, le ticket reste « Résolu ».
Le refus nomme ce qui manque et où le saisir. Un motif écrit en résolvant vaut encore à la clôture, sauf si le ticket a été rouvert depuis.
Les tickets déjà clôturés ne changent pas. Vaut aussi pour l'entretien préventif : un motif écrit suffit. Vu dans un vrai navigateur : API, lot, fenêtre.

**`main` fusionné le 02/01 (portail : panne signalée par le client, PR 1836).** La page `/suivi` réunit les deux travaux : étapes, attente, prochaine
date, puis le fil du client, sa réponse avec photo et l'adresse. Vu dans un vrai navigateur à 375 px, et la réponse arrive dans la fiche. Ajouté :
répondre s'éteint 90 jours après la clôture, comme la page ; une panne signalée par le lien suit l'affectation automatique.


### À appliquer par le poste (dossier `a-appliquer/`, hors du périmètre SAV)
- `LOT11-cause-remede-reserve-levee.patch` : **nouveau**, essais compris. L'écran de réception des Chantiers a sa propre levée de réserve : non touché.
Rouge en CI, non expliqué : `TicketsPage.asav54` « Clôturer sans facture », vert ici. Migration `0078` : champs facultatifs, rien de modifié ni supprimé.
### Autres correctifs (`LOT1-*` à `LOT10-*`, `MEMOIRE-*`) : APPLIQUÉS (le dernier : `823cc0403b`), ne pas les rejouer
Adresse de notification (ASAV115), chemin de la fiche (EZ15), dix fichiers d'essais navigateur et leur aide, mémoire du SAV.

### Lot 3 : ce que chaque réponse a construit

| Réponse | À l'écran | Éteint ou vide tant que |
|---|---|---|
| D1, D18 | Brouillon WhatsApp proposé, ouvert d'un clic ; repris depuis « Suivi client » s'il était retenu la nuit. Les cinq textes sont approuvés par Reda et servent par défaut | on vide le texte : Paramètres SAV, « Messages au client » |
| D2 | Page publique : étapes datées, raison d'une attente, prochaine date, téléphone ; lien éteint 90 jours après la clôture ; QR : type d'appareil seul | |
| D3, D17 | « Qui paie ? » en trois lignes, décidé par un responsable avec un motif ; deux dates de garantie | |
| D4 | Retour au fabricant : étapes, pièces attendues, échéances, relance | les papiers du distributeur ne sont pas saisis |
| D5 | « On attend » et « Revoir le » ; le délai court toujours, sauf quand on attend le client | |
| D6 | Fiches de 8 points, réseau et pompage (`textes-a-valider.md`) ; les fiches déjà posées gardent leurs 10 points | |
| D7, D8 | Le technicien saisit relevés et arrêts sur l'appareil de son ticket ; il ne lit que les contrats et retours des chantiers de son équipe, sans prix ni bouton d'écriture (Reda via le poste, 02/01/2027 : « Readings yes, contracts of his team only ») | |
| D9 | Alarme « résolue » à la main, case proposée à la clôture (décochée) | |
| D10 | Ligne « main-d'œuvre, à chiffrer » avec le temps relevé | |
| D11, D12 | Brouillon de clôture gardé sur le téléphone ; paliers d'escalade parqués derrière un interrupteur éteint | |
| D15, D16 | Une panne après la pose n'est plus une récidive ; affectation automatique des seules demandes de clients | |
| D19 | Appareil emporté puis rendu : deux reçus PDF, jours comptés ; aucun mot sur la loi | |
| D21, D22 | « Réglé à distance » dès « Nouveau » ; le technicien voit les appareils des chantiers de ses tickets | |

### Mesuré sur un vrai ERP (Django + écrans, base de démonstration, dans le conteneur)

| Geste | Avant | Maintenant | Cible |
|---|---|---|---|
| Ouvrir un ticket complet | 10 clics | **8** | 8 |
| Trier (ouvrir, technicien, demain, enregistrer) | 9 à 10 | **5** | 5 |
| Clôturer avec photo, pièce, cause, remède | 18 | **8** | 10 |

Téléphone, technicien, réseau coupé pendant la photo : l'écran la nomme, « Réessayer » n'envoie qu'elle.

### Tests joués ici le 02/01/2027, dans le conteneur (pas la CI GitHub)
- Code final, `main` fusionné : troisième rejeu compris : serveur, 1 491 essais SAV et 684 des modules voisins qui touchent un ticket, verts ; 605 essais d’écrans SAV,
  tous verts ; contrôle de robustesse de la CI rejoué sur les 221 opérations du SAV, rien de neuf.
- Navigateur, passe entière (141 essais, code du 01/01) : 112 verts, 29 rouges : 8 dus au stockage arrêté ou essais réécrits, verts depuis ; 21 rouges sur `main` aussi.
- Navigateur, `asav` à `asav5` et `acsv` avec les messages allumés, `LOT5` et `LOT6` : 34 verts, 4 rouges : ACSV114, ACSV115, P114.10, P121.1 : rouges aussi sur `main`, causes plus haut.

### Relectures par un critique séparé
Six passes (lots 2 et 3, poste comprise) ; tous les défauts du périmètre corrigés, deux rendus à Chantiers et Reporting (plus bas).

### Non vérifié
- Sélecteur de date d'un vrai téléphone ; vrai volume (la démonstration a 10 tickets). Production non lue : tickets par mois et par canal, parts sans chantier et en retard.

### Limites connues
- La date de tournée ne laisse pas de ligne dans l'historique. Le taux « réglé à distance » peut baisser : résolu sans dire comment ne compte plus.
- Chaque ticket en pause coûte 2 requêtes de plus ; chaque fiche lit tous les chantiers ; « en retard » : 0,69 s à 2 500 tickets.
- Un ticket créé par l'API publique n'est pas affecté automatiquement. Brouillon de clôture : photos et pièces ne survivent pas à un rechargement.
- Contrat sans quota : « à confirmer », exprès, alors que le modèle dit « illimité ». La trace d'une alarme résolue à la clôture n'est que dans l'historique du ticket.
- **Tant qu'une des trois lignes est « à confirmer », ni facture automatique ni devis de réparation, pour personne**
  (Reda via le poste, 02/01/2027 : « Yes, refuse until decided »). En pratique un responsable décide la main-d'œuvre de CHAQUE dépannage
  facturé, même sous contrat, et le déplacement hors contrat (sauf réglé à distance). Clôturer un ticket couvert reste possible.
- Ni la facture ni le devis automatiques ne portent le déplacement (la facture le dit, le devis non), et une facture faite à la main ne se relie pas au ticket : un
  responsable clôt alors « sans facture » en écrivant son numéro.
- Le lien public d'un ticket résolu, annulé ou fusionné reste ouvert ; il ne s'éteint que 90 jours après une clôture.

### Gestes à jouer à l'écran par le poste (1440, puis 375 pour T)
Comptes : responsable (R), technicien sans prix (T). Chaque geste : relire après rechargement.
1. R, nouveau ticket, en journée : le message « demande reçue » s'ouvre avec le texte, le numéro et un lien qui marche.
   Ouvrir WhatsApp : la trace est dans l'historique, et le message n'est plus proposé. La nuit : il se reprend dans « Suivi client ». De même : date posée, déplacée, retirée, ticket rouvert.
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
375 : lecture de 10 ; 11 : ticket en attente seulement. 1 : les quatre nouveaux messages joués ici, heure ouvrée simulée. Jamais joués ici : 7 sur ce lot, saisies de 10.

### Ce qui attend le poste, dans l'ordre
1. Appliquer `LOT11` ; jamais joué : envoi WhatsApp.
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

### Ce qui attend le fondateur
- La lecture des deux fiches d'entretien par son technicien (D6) ; Reda a dit « yes to all six » le 02/01, elles sont allumées.
- Les papiers de garantie et la procédure de retour de son distributeur marocain (D4).

### Où lire le reste
`inventaire.md` · `tri.md` (A 1 · B 3 · C 0 · D 3 · E 5 · F 4 · G 0 · H 4 · I 0 · J 0) ·
`recherche/SYNTHESE-RECHERCHE.md` · `contrat-de-sortie.md` · `maquettes/VERDICTS.md` · `captures/`
