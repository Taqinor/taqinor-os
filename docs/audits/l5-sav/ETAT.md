# État de la campagne L5 du module SAV

## Reprendre ici (mis à jour le 01/01/2027, session cloud)

**Régime : EXISTANT · L5 · `origin/main@6376250dd`.** Plan `PLAN_AUDIT_SAV.md` : 252 cochées, 0 ouverte.
Branche : `l5-sav/campagne`. Pull request unique de la campagne : **Taqinor/taqinor-os n° 1823** (lot 1).
Rien de ce qui est fusionné n'est en ligne tant que Reda n'a pas lancé `scripts/deploy-prod.ps1`.

### Ce que cette session n'a PAS pu faire (limites du cloud, à reprendre au poste)
1. **Prendre les réservations (claims).** Le serveur refuse l'écriture de `refs/plan-claims/*` (erreur 403). À lancer
   au poste : `python scripts/plan_claims.py claim file:docs/plans/PLAN_AUDIT_SAV.md app:sav --owner <poste>/l5-sav/campagne`
2. **Ouvrir les pages web pendant la recherche.** Le réseau refusait l'outil de lecture : les 339 recherches des deux
   tours et les 90 de la contre-vérification reposent sur des résumés de moteur. En fin de session un agent de lecture
   est devenu disponible : les 94 adresses de `recherche/A-RECOUPER.md` ont été ouvertes une fois
   (`recherche/LECTURE-PAGES.md`) : 36 vraies, 18 nuancées, 7 fausses ou non étayées, 29 refusées par le site.
   Restent au poste : les 29 pages refusées (forums surtout), le comptage des auteurs, les captures des références.
3. **Lancer les tests Django** (pas de base de données) : la CI est le seul juge des tests serveur.
4. **Voir le produit en marche** : aucun écran réel regardé, aucun geste chronométré, production non lue.
5. **Voix de clients en arabe ou au Maghreb** : zéro trouvée en deux tours de recherche.

### Ce qui est fait

| Étape du brief | Fichier | État |
|---|---|---|
| 1. Inventaire | `inventaire.md` + `inventaire/I0` à `I3`, `V1`, `V2` | Fait. 3 gestes comptés : ouvrir un ticket 4 + 6 clics, trier 9 à 10, clôturer 18 |
| 2. Tri A à J | `tri.md` | Fait. A 1 · B 3 · C 0 · D 3 · E 5 · F 4 · G 0 · H 4 · I 0 · J 0 (20 lignes) |
| 3. Recherche | `recherche/R1` à `R16`, `SYNTHESE.md` | 2 tours faits. **Règle d'arrêt NON atteinte** (thèmes nouveaux au tour 2 : fonctions 19 %, facilité 24 %, beauté 19 %, seuil 5 %). 39 exigences : 21 fonctions, 11 facilité, 7 beauté |
| 3. Contre-vérification | `recherche/CONTRE-VERIF-1.md`, `-2.md`, `recherche/LECTURE-PAGES.md`, `SYNTHESE.md` sections 9 et 10 | 94 affirmations. Deuxième recherche : 46 confirmées, 27 nuancées, 1 contredite, 20 non retrouvées. Puis page ouverte : 36 vraies, 18 nuancées, 7 fausses, 29 refusées |
| 4. Contrat de sortie | `contrat-de-sortie.md` | Brouillon, 16 critères. À valider par le poste (lui seul mesure) |
| 4. Maquettes | `maquettes/*.html`, captures dans `maquettes/captures/` | Voir « Maquettes » plus bas |
| 5. Décisions | `decisions-a-poser.md` | 16 questions, recommandation en premier. Non posées : le poste les regroupe |
| 6. Corrections | PR 1823 | Voir « Lot 1 » plus bas |

### Lot 1 (PR 1823) : seulement ce que la CI peut prouver
Sept corrections serveur, chacune avec son test dans un fichier de test existant du module :
1. Six notifications menaient à une adresse qui n'existe pas ; elles ouvrent maintenant le ticket.
2. Un appareil prêté et pas rendu à la date prévue est signalé une fois (tâche quotidienne).
3. Une réclamation de garantie rouverte perd sa date de fin.
4. Le refus de fusion de deux tickets cite la référence de la facture, plus son numéro interne.
5. Un ticket ouvert par le QR de l'appareil est noté « portail », plus « manuel ».
6. Le coût récupéré d'une garantie n'est plus servi à un compte sans le droit de voir les prix d'achat.
7. Deux commentaires de code faux corrigés.
Pour respecter le plafond de taille de `views.py` et `services.py`, deux règles sont sorties dans un petit fichier
neuf, `apps/sav/regles_vues.py`.
Contrôles passés ici : `check_forme_code`, `check_test_placement`, `check_acceptation`, `codemap_fingerprint --check`,
flake8, compilation. **État de la CI et du merge : voir la dernière ligne de cette section.**

Ajout au lot 1 après la contre-vérification V2 (`inventaire/V2-constats-i3.md` : 7 constats de parcours, 4 confirmés,
3 partiels, 0 faux) :
8. Dans la fiche, passer à « Résolu » n'enregistrait pas les autres champs modifiés (priorité…) et affichait quand même
   « Ticket mis à jour » ; ils sont maintenant enregistrés avant l'ouverture de l'assistant de clôture.
9. Au cockpit, les quatre chiffres menaient un technicien vers une page qui lui est refusée ; le chiffre reste, sans lien.
10. « Ma file » : chaque ligne ouvre LE ticket, « en retard » suit le vrai retard, les tickets annulés n'y sont plus.
Tests de page joués ici : 164 sur 164 et 119 sur 119 verts. Le test serveur du point 10 n'a pas pu être lancé ici.
Restent hors périmètre, non touchés : le même lien `/sav` sans numéro dans `apps/records/views.py` et
`apps/records/services.py` ; le raccourci « Rapport SLA » du cockpit mène lui aussi à une page réservée.

### Construit mais NON fusionné : à prouver à l'écran par le poste
Branche `l5-sav/a-prouver` (poussée, sans pull request) :
- **Affectation automatique à toutes les portes d'entrée** (constat V1 n° 9). Le correctif affecte un technicien à
  TOUT ticket créé sans technicien, y compris ceux nés d'une alarme ou d'une visite de contrat : plus large que le
  constat. Attend la décision D16.
- **Clôture : la case d'enquête dit vrai** (« Préparer le lien d'enquête à envoyer au client », lien copiable).
  Change ce que l'utilisateur voit. Tests de page : 11 sur 11 verts ici. À regarder sur l'ERP d'essai puis fusionner.

### Maquettes (HTML autonomes, jetons de `docs/ui-redesign/tokens.md`)
Mesurées par `maquettes/capturer.cjs` : 3 tailles de texte, 0 texte trop petit, 0 cible trop petite, 0 débordement,
1 bouton doré par écran.

| Écran | Fichiers | Exigences montrées | Manque |
|---|---|---|---|
| Clôture sur téléphone | `ClotureTel.html`, `-suite`, `-suite-envoyee`, `-horsreseau` | XS-S5, S7, S9, F6, F9 | Ouverture de la clôture depuis la fiche non dessinée |
| Suivi client | `SuiviClient.html`, `-erreur`, `-lien-invalide`, `SignalerPanne.html` | XS-F2, F18, B5, B6, S9 | La couverture n'est plus promise au client : une phrase seulement |
| Équipement, garantie, retour au fabricant | `Equipement.html`, `-decider` | XS-F9, F10, F11, F15 | « Échéance dépassée » non montrée (aucun délai réglé, D4) |
| `/sav`, file et fiche | `Tickets.html`, `Tickets-nouveau.html` | XS-S1 à S4, S8, F3, F4, F5, F9, F16, B1 à B4 | Non dessiné à 375 px |

Un relecteur neuf a jugé les maquettes (`maquettes/VERDICTS.md`) : 25 exigences, 9 tenues, 15 en partie, 0 non tenue,
1 non jugeable sur image. Ses 7 corrections ont été faites le même jour (même fichier, dernière section) ; elles n'ont
PAS été rejugées par un autre agent. Gestes comptés SUR MAQUETTE : ouvrir un ticket 7 (budget 8), trier 5 (budget 5,
6 si la date n'est pas un des raccourcis), clôturer 9 (budget 10 ; 11 avec l'ouverture et l'envoi du message).

Limites communes : thème sombre non dessiné ; polices maison absentes de cette machine (captures en police de
repli) ; les bordures des jetons maison font 1,3 à 1,6 pour 1 sur blanc, sous le 3 pour 1 demandé par XS-B2 :
question pour le système de design, pas pour le SAV. Les maquettes supposent l'option 1 de D1, D2, D3, D4, D5, D11.
Aucune n'a été comparée à une référence capturée (aucune page ouverte) ni vue par le fondateur.

### Ce qui attend le poste, dans l'ordre
1. Prendre les claims (commande plus haut).
2. Ouvrir à la main les 29 pages refusées (`recherche/LECTURE-PAGES.md`), en premier celles de XS-F1 et XS-F9, et reporter dans le tableau de `SYNTHESE.md` section 5 les corrections des sections 9 et 10 (non reportées ligne à ligne).
3. Jouer un tour 3 de recherche si la lecture ouvre des thèmes nouveaux (la règle d'arrêt n'est pas atteinte).
4. Rejouer G1, G2, G3 sur l'ERP d'essai, à 1440 et 375 px : clics et durées (contrat, K6).
5. Lire la production : tickets par mois et par canal, part sans chantier, part en retard, réglage des messages au client.
6. Prouver à l'écran puis fusionner la branche `l5-sav/a-prouver` (la case d'enquête ; l'affectation après D16).
7. Revue des maquettes avec le fondateur, avec le lot de décisions D1 à D16.
8. Exigences confirmées par V2 qui changent l'écran, à construire après la revue des maquettes : vues de retard
   (XS-S3), tickets ouverts du même client à la création (XS-F16), date et tout technicien en lot (XS-S11), clôture
   en un écran (XS-S5). Attention : `TicketsPage.jsx` (2 131 lignes) et `sav/selectors.py` (2 119) sont au plafond de
   taille, le code neuf va dans des fichiers voisins.
9. Lignes à déposer dans le plan d'autres propriétaires (non écrites ici : claims impossibles) :
   - CRM : la recherche de client (`apps/crm/clients_views.py`, action `search`) ne cherche que par nom et ICE ;
     XS-S2 demande aussi le téléphone (06…, +212…, avec espaces), portée du rôle respectée.
   - Records (`apps/records/views.py`, `services.py`) : des lignes de « Ma file » mènent à `/sav` sans le numéro du ticket.
   - Chantiers : la signature du client sur place dépend de `pages/interventions` ; rien dans la fiche du ticket.
   - Système de design : contraste des bordures des jetons (voir « Maquettes »).

### Ce qui attend le fondateur
- Les 16 décisions de `decisions-a-poser.md`.
- Les papiers de garantie et la procédure de retour de son distributeur marocain (D4).

### Messages du poste reçus le 01/01/2027 à 16:30 UTC
- Les claims `app:sav` et le plan SAV sont tenus par le poste : le point 1 des limites plus haut est réglé de son côté.
- Ordre des PR de la campagne : 1827 (ventes lot 1), ventes lot 2, puis SAV, Reporting, page d'accueil.
- Une AUTRE session lit les pages de la recherche sur la branche `l5-sav/recherche` (elle écrit
  `SYNTHESE-RECHERCHE.md`, avec des tours 2 bis : voix en français, droit et garantie au Maroc). Vue à 16:35 UTC :
  encore en cours (dernier ajout : R21). À fusionner dans `l5-sav/campagne` quand elle est complète ; pas fait ici.
  Attention au moment de fusionner : elle est partie d'un état plus ancien du dossier (34 fichiers d'écart) et
  cette session a écrit de son côté `recherche/LECTURE-PAGES.md` et les sections 9 et 10 de `SYNTHESE.md`. Les deux
  lectures se recoupent ; en cas de désaccord, la lecture la plus complète de la page fait foi.

### Dernier état (01/01/2027, 16:30 UTC)
- **La PR 1823 a été FERMÉE sans merge à 16:26 UTC par le compte du fondateur**, avec ce commentaire : « Fermée pour
  l'instant, sans rien perdre : règle du fondateur, une seule PR à la fois pour toute la campagne L5 (poste et
  sessions cloud). La branche reste ; la PR sera rouverte à son tour, après le merge de la PR 1827. »
  La session cloud ne la rouvre pas et n'en ouvre pas d'autre.
- **Rien du lot 1 n'est donc fusionné.** Les dix corrections sont sur la branche `l5-sav/campagne` (tête poussée).
- La CI n'a JAMAIS rendu de verdict complet sur ce lot : chaque run a été remplacé par le suivant, ou arrêté par la
  fermeture, avant que les tests serveur ne finissent (file d'attente des machines chargée ce jour-là). Seul rouge
  réel vu : une garde de test (`TicketSla.apx30.test.mjs`) sur un mot dans un commentaire, corrigée et rejouée ici
  (14 sur 14). Les tests Django du lot (7 fichiers touchés) restent à juger par la CI à la réouverture.
- À la réouverture : laisser la CI juger, corriger à la racine, puis `gh pr merge --auto --merge`.
