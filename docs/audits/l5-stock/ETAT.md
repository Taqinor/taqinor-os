# Stock L5 — état de la campagne (à lire EN PREMIER pour reprendre, sur ce poste ou un autre)

Dernière écriture : 01/01/2027, session de clôture de la PR des cinq points (#1794).

## Reprendre ici
- **Tout est construit** : le serveur (lots 1 à 3 : PR #1753, #1755 portée par #1763, #1762), la coque et les 18 écrans (PR #1750, #1754, #1760, #1763),
  les états particuliers (ASTK330 à 334) et la recette finale ASTK340 (PASS, `docs/audits/acceptation/ASTK/2026-12-26-9937f0ed0.md`).
- **Rien n'est déployé** : c'est le geste de Reda (des migrations de la base partent avec).
- **Reste, et ne peut se faire ici** : un vrai téléphone (iPhone surtout : hors ligne, clavier, caméra), une vraie caméra sur un code-barres et une étiquette
  de numéro de série, un vrai courriel à un fournisseur, et une relecture au poste par Reda ou Omar sur leurs vraies données.
- Ouverte au plan du Stock, hors de la campagne : ASTK265.
- Pour rejouer la recette : `frontend/e2e/acceptation/astk6`, `astk7` et `astk8.spec.js`, sur une base de démonstration jetable.
- `ROUTES-SERVEUR.md` et `apps/stock/contract_samples/` font foi pour ce que les écrans lisent.

## Restes nommés du serveur : traités (27/12/2026, ASTK341 à 346, contrat D25 à D30)
Brouillon de réception au surplus numéroté, imports de l'ancien écran, trace d'un échange de numéro, bon de pose, anciennes feuilles
d'inventaire : corrigés. Photo d'étiquette du Magasinier : marchait déjà, un test le tient. Gardés exprès :
- `generer-bcf-reappro` avec un fournisseur choisi met tous les besoins chez lui (D21).
- Les imports d'articles faits avant cette version ne s'annulent pas : leur journal ne dit pas quels articles ils ont créés (D26).
- RIB des partenaires du CRM (hors du périmètre demandé).

## Les cinq points vus au passage : traités (27 et 28/12/2026, ASTK347 à 354, contrat D31 à D38)
Confirmations simultanées d'une réception (plus d'interblocage), chantier d'un autre masqué dans les numéros de série, téléphone importé
en nombre au registre de consentement, Mouvements au téléphone avec le bon de pose, test instable de la prise en main. Le 28/12 : la même
fuite fermée sur toutes les lectures du Stock (« Promis à », traçabilité, scan, mouvements, transferts, rappels, commandes), une seule règle. Preuve :
`docs/audits/acceptation/ASTK/2026-12-28-ac47ef8fa.md`, `docs/audits/acceptation/ASTK/2026-12-28-4157aeb02.md`, `docs/audits/acceptation/ASTK/2026-12-27-523ce8e7f.md`. Restent, hors du périmètre demandé :
- **Production non lue** (28/12, session cloud sans accès au serveur) : des provisions de réception ont pu se perdre en silence avant ASTK347. Après le
  déploiement, sur le serveur, dans `/opt/taqinor-os` : `docker compose exec -T django_core python manage.py lister_receptions_sans_provision`
  (lecture seule, tenue par la base). Rien n'est réparé : la réparation se décide sur cette liste (D37).
- Chantiers : même fuite fermée le 28/12 sur toutes les routes du module (ASTK354, D38). Restent, sans nommer un chantier : le client d'un programme et l'identifiant d'une
  intervention dans une alerte de zone.
- Un nom de client écrit à la main dans une note, sans la référence du chantier, reste lisible.
- Vus par le relecteur du 28/12, identiques avant ces corrections et laissés tels quels : l'étiquette et les photos d'une réception commandée
  pour le chantier d'un autre s'ouvrent encore (l'étiquette ne porte que produit et lot ; une photo de bordereau peut nommer le chantier) ; un
  technicien peut modifier la livraison, le colis ou l'ordre d'assemblage d'un collègue ; `inventaires-annuels/<id>/export-xlsx/` a répondu 500
  sur des données d'essai.
- Une note masquée puis RÉÉCRITE par ce lecteur garde « un autre chantier » à la place de la référence (renvoyée telle quelle, elle est intacte).
- Le masque des montants des Chantiers prend pour un prix un numéro d'équipe d'au moins quatre chiffres dans `conflit_id` (Planning) : vu seulement
  sur une base d'essai resservie (équipe 1391), sans effet tant qu'une base compte moins de 1 000 équipes.
- Mouvements au téléphone : pas d'annulation d'une ligne ; la sortie libre ouvre l'ancien écran ; une pose saisie article par article donne une
  carte, donc un bouton, par article (le même PDF).

## Depuis le 28/12/2026 (écrit le 01/01/2027, avant la mise en file de la PR #1794)
- `main` repris dans la branche le 01/01/2027 : seuls `docs/CODEMAP.md` et le DONE LOG de `PLAN_AUDIT_TRANSVERSE.md` se croisaient ; aucun conflit de code.
- Aucune migration dans cette branche : rien à renuméroter (la 0154 des Chantiers vient de `main`).
- Chantiers, depuis le 28/12 : `main` a changé la corbeille des photos et des mémos (`pieces_retirees`), pas les routes `interventions/overage-review`
  et `planning-camionnettes`, ni `permissions.py`, ni `urls.py` : ASTK354 reste tel qu'écrit.
- Relecteur neuf du 01/01/2027 (lecture du code seule, aucune requête jouée) : aucune fuite sur les deux routes des Chantiers ; aucun prix sur le bon de
  pose, le bon de transfert, le bon de livraison, le bon d'assemblage ni les étiquettes (l'étiquette de rayon porte le prix de vente, derrière son droit).
- Vu par ce relecteur, antérieur à la branche, laissé tel quel (D39) : un technicien retiré d'un chantier relit encore ce chantier dans SES PROPRES
  gestes passés (`journal/`, `gestes/`, `a-verifier/`, et ses demandes d'achat dans `aujourdhui/`) : la ligne entre par `created_by`, le bloc du chantier
  n'est pas retu. Les tests de `ChantierDUnAutreTests` créent tout par le Magasinier : ce cas n'y est pas joué.
- Notes du même relecteur, sans suite ici : `_borner` compare aussi `remis_a` (texte libre) au compte ; la note de `abimes-reception/` n'est pas relue pour
  une référence écrite à la main ; le masque ne vide pas `nom`/`ville` d'un bloc imbriqué repéré par son seul `id`.
- Le prix d'achat figure dans des PDF internes tenus par un droit (commande fournisseur, facture fournisseur, analyse des achats), antérieurs à la branche :
  aucun n'est servi à un technicien ni à un client.
- Non prouvé : le relecteur n'a pas lu `reslotting-suggestions`, `catalogue-b2b`, `assistant/niveaux`, `seuils`, `demarrage`, `panneau-par-defaut`,
  `mouvements/<id>/annuler` (Stock), `changement-client`, `dossier-as-built`, `nouvelle-donnee`, `sync/` (Chantiers) ; rien n'a été rejoué à l'écran depuis le 28/12.
- Premier passage en file refusé le 01/01/2027 par le fuzz de l'API : la règle lisait le compte à la sortie de la vue ; sur une demande déjà refusée
  avant l'authentification (suffixe de format inconnu, `…/0.5/`), un jeton refusé rendait une erreur 500 sur toutes les routes du routeur. Corrigé dans
  `chantiers_tus.py` (la réponse déjà décidée est rendue telle quelle) ; tenu par `JetonRefuseAvantLaRegleTests`, rouge avant, vert après.
- Deuxième passage refusé le 01/01/2027, même contrôle, deux constats : `OPTIONS` sur l'annuaire des sous-traitants rendait 500, la règle prêtant
  `get_serializer` à une vue qui n'en a pas. Corrigé : `get_object` et `get_serializer` ne sont posés que sur une vue qui les a déjà ; tenu par
  `VueSansSerialiseurTests` (non joué rouge avant la correction : la preuve du rouge est le constat de la file).
- Sur ce poste, les copies parallèles de la base de test (`test_erp_db_1` à `_4`) étaient périmées : supprimées puis reconstruites par le harnais.

## Décisions prises sans question à Reda (D11 à D39)
La liste complète, chacune réversible, est dans `contrat-de-sortie.md` §3 : D11 réception conforme en 3 gestes ; D12 retour du technicien « à vérifier » ;
D13 il compte sa camionnette ; D14 « Promis » ; D15 et D20 qui lit et écrit coordonnées et RIB ; D16 le gérant termine un comptage ; D17 prendre ce qui est
chargé pour un autre chantier ; D18 et D21 quoi proposer à commander ; D19 qui voit une demande d'achat ; D22 à D24 choix de la recette finale.

## Écrans (session front, 26/12/2026)
« FIDÈLE » = capture à la taille de la planche, posée à côté d'elle, jugée par un relecteur NEUF (`banc/verdicts/`), sur les données simulées du banc.
Les écrans ont ensuite été joués contre un vrai serveur jetable (données de démo, bureau et téléphone émulé) : les gestes et le stock y sont exacts,
les défauts d'écran trouvés sont corrigés.

| # | Planche | Dernier verdict d'un relecteur neuf |
|---|---|---|
| 1 | Coque et Plus | fusionnées (PR #1750, #1754) |
| 2 | Main (« Aujourd'hui ») | FIDÈLE |
| 3 | Produits | FIDÈLE |
| 4 | Fiche | FIDÈLE |
| 5 | Achats | FIDÈLE au départ ; PROCHE depuis la carte « Réclamations » (« Relancée lundi 21 par WhatsApp » et la date de livraison ne sont pas servies) |
| 6 | Reception | FIDÈLE |
| 7 | Mouvements | FIDÈLE |
| 8 | Inventaire | FIDÈLE |
| 9 | Numero | FIDÈLE |
| 10 | Demarrage | FIDÈLE |
| 11 | TelAccueil | FIDÈLE |
| 12 | TelAccueilTech | FIDÈLE |
| 13 | TelProduit | FIDÈLE |
| 14 | TelCharger | FIDÈLE |
| 15 | TelRendre | FIDÈLE |
| 16 | TelReception | FIDÈLE |
| 17 | TelComptage | FIDÈLE |
| 18 | TelNumero | FIDÈLE |

Retouches de la recette finale, relues par un relecteur neuf (`banc/verdicts/Finale.md`) : Produits, Inventaire, Numero, TelRendre FIDÈLE ; Main et Achats
PROCHE, puis corrigés (encart trop serré, « 48 300DH » collé) et recapturés, sans nouvelle relecture neuve.

Un écran ne se livre jamais avant le lot serveur cité : un champ ignoré en silence montrerait du faux.

**États particuliers** (ASTK330 à 334 : vide, en panne, sans réseau, sans le droit, déjà fait par un collègue, au-delà du disponible) : construits et relus,
`banc/verdicts/Etats.md`. Ce que le serveur ne sert pas ne s'affiche pas ; les principaux manques : qui a chargé ou reçu et quand, la raison d'une demande
refusée, « qui a commencé la réception et combien », l'annulation groupée d'un comptage appliqué, le bon à imprimer, l'accord sur une commande.

### Choix pris par la session front, sans question à Reda (réversibles)
- L'ancien catalogue complet reste ouvert à `/stock/catalogue` ; « Plus » y renvoie pour les outils non redessinés.
- Un geste gardé sans réseau ne repart plus tout seul après 23 h (le serveur oublie les clés à 24 h) : l'écran le dit.
- La déconnexion voulue vide les gestes gardés et les brouillons de l'appareil (règle déjà en place) ; une session expirée, non.
- Aucun prix d'achat n'est gardé sur l'appareil (Démarrage, Achats).
- Le magasinier entre par « Achats » sur les livraisons à recevoir.
- « Plus » ne montre que ce que le rôle peut ouvrir ; « Toutes les applications » s'ajoute à la planche, c'est la sortie du module.
- Une quantité choisie dans un brouillon d'achat ne grossit jamais seule : ce qui manque encore se propose par un geste (« Ajouter 3 »).
- Un brouillon de réception sans réseau reste sur l'appareil, un seul par commande ; il n'entre pas dans la file.
- Un courriel dont la réponse s'est perdue ne se renvoie qu'avec un accord explicite.
- Sur l'accueil, les poses du jour passent avant les livraisons.
- Relancer une réclamation ouvre WhatsApp avec un message prêt : l'écran ne dit jamais qu'il est parti. « Réglée » la ferme, après confirmation.
- Annuler un mouvement depuis la fiche montre d'abord le mouvement inverse.
- Au bureau, un envoi en attente ou refusé se dit dans le bandeau, à côté de la recherche, et seulement dans ce cas.
- Ouvrir un comptage ouvre aussi la saisie ; au téléphone, la touche « Suivant » du clavier garde le nombre et passe à l'article suivant.
- « Entrée sans commande » est visible d'emblée dans le panneau « Recevoir ».
- « BCF » ne s'écrit plus comme un mot (« commande ») ; il reste dans le numéro imprimé du bon.
- Un ancien lien vers une rubrique de « Plus » sans le droit dit « Réservé au gérant. »

**Correction de Reda (26/12, en cours de session), mot pour mot** : « when you said i want it an l5 you were wrong i
wanted an l5 with multiple extra rounds of reasearch and enhancement before making the maquete ». Donc : plusieurs tours
de recherche ET d'amélioration AVANT la maquette. Les douze écrans de `maquettes/` sont un BROUILLON de travail (matière
à critiquer), pas la maquette ; rien n'est présenté à Reda comme « la maquette » avant la fin de ces tours.

**Ordre des tours** : recherche 1 et 2 (faits) → brouillon 0 des écrans (fait) → recherche 3 (huit sujets neufs,
`recherche/BRIEF-TOUR3.md`, R18 à R25) → amélioration 1 (le brouillon confronté à la recherche, écran par écran,
`amelioration/`) → recherche 4 (les questions que l'amélioration 1 laisse ouvertes) → amélioration 2 → maquette 1,
relecteur neuf, puis décisions D1 à D6 posées à Reda. Ensuite seulement, session NEUVE : quota, gel (K10), coque, écrans.

## Où on en est (26/12/2026, fin de la session 1)
Tours faits, dans l'ordre voulu par Reda (« plusieurs tours de recherche et d'amélioration AVANT la maquette ») :
recherche 1 et 2 (R1-R17, `SYNTHESE.md`) → brouillon 0 (12 écrans, `maquettes/brouillon-0/`, relecture `RELECTURE-1.md`)
→ recherche 3 (R18-R25, 786 points) → amélioration 1 (`amelioration/A1-*.md`) → recherche 4 (R26-R31, 349 points, un
verdict par question ouverte) → vérification du serveur par essais (`amelioration/V1-constats-serveur.md`) → 4 réponses de
Reda → amélioration 2 (`A2-DECISIONS.md`, cinq plans `A2-ecrans-*.md`, table de vérité `A2-HARMONISATION.md` qui PRIME)
→ maquette 1 : 18 planches (`maquettes/sources/`, `*.dc.html`, `captures/`), relecture neuve `maquettes/RELECTURE-2.md`.
Tous les points de recherche sont des RÉSUMÉS de moteur de recherche : aucune page n'a été ouverte.

Canevas privé de Reda (les 18 planches, version `1798248659-5a3f`) : https://claude.ai/artifact/8gMb9MRLAxquYY6wq4k9sj
(slug `3e2eaa77-292a-4cc9-8a7d-2feed86ed986` ; mise à jour : `python3 construire.py … && python3 canvas.py`, puis `publish_files` en mode patch,
fichiers sous `project/`). Relecture 2 : 23 constats, tous corrigés sauf la règle « cinq tailles de texte » (6 sur quatre planches).

## Décisions de Reda (26/12/2026) — voir `contrat-de-sortie.md` D4, D5, D8, D9, D10
Chargé dans la camionnette la veille (la camionnette est un lieu, seule la pose retire du stock) ; rôle Magasinier +
technicien limité à son chantier, sans prix ; quatre écrans en plus (Rendre, Charger, Numéro de série, Démarrage) ;
article à zéro : laisser passer, « à vérifier ».

## Ce qui n'est PAS fait
- Reda a APPROUVÉ la maquette 1 le 26/12/2026 (« Maquette approuvée ») : elle fait foi (D1).
- Les quatre questions restantes sont tranchées par l'orchestrateur (contrat D11 à D14, réversibles) : Reda a dit de ne plus lui demander.
- États « à dessiner plus tard » listés dans chaque plan `A2-ecrans-*.md` (vide, erreur, sans réseau…) ; l'onglet « Plus »
  du téléphone n'a pas d'écran.
- `SYNTHESE.md` ne couvre que R1-R17 ; les tours 3 et 4 sont exploités dans A1 et A2, pas resynthétisés.
- Ensuite, dans une session NEUVE : quota, gel (K10), tâches au plan du propriétaire (le serveur d'abord : attendu par
  lieu, chargement = déplacement, « Disponible » unique, brouillons hors « En route »), coque, écrans, relecteurs.

## Pièges rencontrés
- Les agents de type lecture seule ne peuvent pas écrire de fichier : trois rapports ont dû être recopiés à la main.
- Deux lanes qui partagent un dossier de brouillon s'écrasent : un sous-dossier par lane.
- Les jours de la semaine des données d'exemple ont été vérifiés par une commande (28/12/2026 = lundi).
- Surfaces à ne pas doubler : `/chantiers/materiel` appartient au module Chantiers (PR #1743 ouverte le touche).
- Tâches ouvertes voisines : ASTK265, ACHT1960, ACHT1984, ADNV38, ACAL464 (en attente), APOD61, APOD64, APOD72.
