# Chantiers L5 — état de la campagne (à lire EN PREMIER pour reprendre, sur ce poste ou un autre)

Dernière écriture : 28/12/2026, corbeille de la photo et du mémo (section ci-dessous), après le lot 7
(branche `dev-l5-chantiers-lot7`, PR #1787, une seule fusion par la file ;
NON déployé : le déploiement est le geste de Reda — le lot 6 non plus). Les lots 1 à 6 sont sur `main`. La page publique
du devis (`apps/web`), elle, part en ligne à la fusion.

**Prochaine action unique** : aucune. La campagne est finie : 320 tâches, 320 cochées à preuve. ACHT1940 et ACHT2025
ont été rejouées en direct le 01/01/2027 sur la pile de revue, données semées (`lot9/verdicts/rejeu-I-meteo-portail.md`),
l'ERP réel n'ayant toujours aucune donnée pour les jouer. Notes gardées, sans changement de code : un jour du Planning
où un chantier n'a ni position ni ville reconnue tait le ciel des autres (règle écrite) ; deux villes le même jour :
une seule se lit dans la case, l'autre au survol.

## Après le lot 7 : corbeille de la photo et du mémo (28/12/2026, branche `dev-l5-chantiers-corbeille`)
- Le lot 7 est fusionné (PR #1787, 27/12/2026), NON déployé, comme le lot 6.
- Réponses de Reda du 27/12 au soir : D-CHL5-100 (retrait d'une photo de chantier : Directeur et Administrateur
  seulement, inchangé), D-CHL5-101 (photo d'intervention et mémo vocal : à la corbeille, rien n'est détruit),
  D-CHL5-102 (Admin Ventes reste en lecture seule sur la fiche), D-CHL5-103 (les quatre tâches ouvertes se vérifient
  en lecture seule sur l'ERP réel, après le deploy de Reda).
- Construit (D-CHL5-101) : la photo d'intervention passe toujours par `pieces_retirees.retirer` ; le mémo vocal est
  retiré sans rien détruire (migration `installations/0154`, quatre champs) et revient entier par la corbeille
  commune. Les mots disent « mise à la corbeille ». Aucun droit ne change.
- Preuve : rejeu en direct par un relecteur neuf sur la pile (tête eea6e72835), deux points PASS, aucun FAIL
  (`lot8/verdicts/rejeu-H-corbeille.md`) ; critique adverse du diff serveur (`lot8/verdicts/critique-serveur-corbeille.md`) :
  2 constats de justesse, 2 à vérifier, 4 optionnels. C1 corrigé (une photo dont l'intervention a été supprimée
  n'est plus dite restaurée).
- Limites dites : si l'intervention ou le chantier entier est supprimé pendant qu'une pièce est à la corbeille, le
  Directeur et l'Administrateur la revoient dans l'écran général des pièces jointes (C2) ; la purge à 30 jours ne
  retire que l'entrée de corbeille, la pièce reste stockée sans retour possible par l'écran ; une photo à la
  corbeille valide encore le geste « Prendre les photos » de la prise en main ; le champ du motif dit encore
  « Confirmer la suppression » (il sert aussi aux numéros de série) ; deux mémos d'une même pose portent le même
  nom à la corbeille ; la corbeille a affiché une heure de plus que le journal dans le navigateur du relecteur.
- Une seule PR finale (demande de Reda du 28/12 : la PR #1795 a été fermée, sa branche gardée).
- D-CHL5-103 jouée le 28/12 après le deploy : ACHT1921 et ACHT1932 cochées (`lot8/sondes/prod-cccf3be69b.md`,
  `docs/audits/acceptation/ACHT/2026-12-28-cccf3be69.md`) ; ACHT1940 et ACHT2025 restent ouvertes, faute de donnée.

## Lot 7 : état final (27/12/2026, PR #1787, branche `dev-l5-chantiers-lot7`, tête de code 3d429e6ef2)
- Décisions du fondateur du 27/12 construites : D-CHL5-92 à 99 (`docs/audits/decisions.yml`).
- Construit : détection LARGE des montants pour le lecteur sans droit sur les prix (nombres nus, « 12K », pourcentages
  masqués sauf unité ou matériel COLLÉ au nombre ; marques listées gardent leur modèle lisible ; « DH 63 » seul reste
  masqué), y compris dans les PDF que le Technicien ouvre lui-même ; détection STRICTE des documents inchangée (0
  différence sur 71 852 textes) ; ajouts du Technicien à un ticket SAV gardés ; « Corriger le client » à tout statut
  avec un aperçu qui nomme chaque document (ce qui passe au nouveau nom, ce qui reste à l'ancien, quoi faire) ;
  super-utilisateur = Directeur partout (148 droits, mêmes boutons) ; un Directeur n'est géré que par un Directeur
  (écran, action groupée éteinte avec sa raison, SCIM) ; photo sous réception signée : grisée avec sa raison, passe-outre
  et corbeille pour le Directeur ; dossier 82-21 compté dès « Déposé » ; échéancier identique renvoyé sans ligne de
  passe-outre ; page client « modifié après acceptation » (jour du Maroc calculé sans `Intl`) ; 23 sondes APOD réparées.
- Cochées : APOD5 (cinq gardes × trois comptes, 0 FAIL ; 23 sondes `repro` True à 59c916c6be, False à 3d429e6ef2) et
  ACHT1922 (deux relecteurs neufs ; les cinq phrases de la tâche masquées, « Coffret DH 63 » intact).
- Rejeux en direct : quatre relecteurs neufs (A, B1, B2 sur 8df7bcda8a ; F sur 1f6de4fed3 ; G sur 3d429e6ef2) et une
  critique du diff serveur (`lot7/verdicts/`). Défauts trouvés et corrigés dans le lot : PDF du Technicien, texte après
  un montant, ajouts SAV perdus, fiche en lecture seule pour le super-utilisateur, dialogue du client contradictoire,
  montant lisible quand un mot de matériel est ailleurs dans la phrase, petits montants suivis de mots, « Désactiver »
  groupé offert puis refusé, réception signée sur le chantier absente de l'aperçu.
- Gel K10 (`test_gel_l5_chantiers.py`) et `test_regime.py` : non modifiés par le lot 7.
- Limites connues, gardées et dites :
  - plusieurs phrases RECOLLÉES sur une ligne sans ponctuation sur-masquent une mesure technique qui suit une phrase
    d'argent (« rendement 21 % », « Huawei 10K ») ; un calibre sans unité après un verbe est masqué (« la PAC prend
    125 ») ; un champ qui ne contient qu'un nombre, « production 4500 », « Karim 2026 » restent lisibles ;
  - l'aperçu de « Corriger le client » liste deux fois « Livraison du matériel LIV-… » quand deux brouillons de
    livraison portent le même numéro (il ne les distingue pas) ; il n'annonce pas les contrats de maintenance, tickets
    SAV, avoirs, paiements suivants ni les PDF figés de réception et de livraison, qui restent à l'ancien nom ;
  - le compte rendu PDF ouvert par le bureau garde les textes entiers (détection stricte) : « marge de 20 % » et un
    petit montant sans monnaie y restent ; non vérifié : la version remise au client par le lien public ;
  - SCIM peut renommer un Directeur ; « Désactiver » d'un compte ordinaire agit en un clic ; un Directeur qui n'est pas
    super-utilisateur ne gère pas un super-utilisateur ; `supprimer-photo` et `supprimer-memo` suppriment vraiment.
- Coût (tarif API, `cout_session.py`) : session entière (lots 3 à 7) 1 329 $, dont orchestrateur 435 $ et 290 agents
  894 $ ; environ 120 $ pour le lot 7 ; 0 % du coût des agents au-dessus de 200k de contexte.

## Lot 7 : ce qui attend Reda
1. RÉPONDU le 27/12 (D-CHL5-99, construit dans le lot 7) : « Prêt à poser ? » coche le dossier 82-21 dès « Déposé » ;
   la valeur du point dit encore « déposé, pas encore approuvé » et l'avertissement de la carte reste. Preuve : test
   serveur seul, pas de rejeu en direct.
2. Le Responsable peut-il retirer une photo de chantier (vers la corbeille) ? Aujourd'hui Directeur et Administrateur.
3. `supprimer-photo` (photo libre d'intervention) et `supprimer-memo` : vers la corbeille comme le reste ?
4. L'Admin Ventes doit-il gérer la fiche chantier (lecture seule aujourd'hui) ?
5. Déployer : `scripts/deploy-prod.ps1` (lots 6 et 7).

## Lot 6 : état final (27/12/2026, PR #1764, branche `dev-l5-chantiers-lot6`)
- Décisions du fondateur du 26/12 appliquées : D-CHL5-84 à 91 (`docs/audits/decisions.yml`). D-CHL5-87 (tous les
  documents suivent vers le nouveau client) remplace D-CHL5-66 ; Reda en a été averti, sans réponse contraire.
- Construit : tableau de bord par profil (aucun faux zéro, valeur du stock réservée à qui lit stock + prix de vente +
  toute la société, y compris rapport et alertes KPI) ; aperçu avant de facturer et phrase unique « Solde à facturer » ;
  liens du planning vers la bonne semaine ; corbeille des pièces d'un chantier (migration `0153_piece_chantier_retiree`,
  rien n'est détruit, y compris par `supprimer-releve` ; l'import GED saute les pièces retirées) ; détecteur de montants
  étendu (`core/montants_ecrits.py`) ; changement de client d'un chantier (partages, actes non signés et attestation
  « à réémettre », trace au fil) ; accès de dépannage restreint (ASEC97 : le dernier Directeur n'est jamais rétrogradé) ;
  échéancier gardé en pourcentages ; « Réalisée le » au PDF du compte rendu ; réception jamais dite sans PV signé (page
  de suivi, portail, prochain jalon) ; dépôt du dossier as-built d'un chantier existant
  (`POST installations/chantiers/{id}/dossier-as-built/`) et statut + référence du dossier 82-21 lié : la Réception
  n'est plus une impasse.
- Preuves : relecteurs neufs sur la pile de revue, rapports `lot5/verdicts/rejuge11.md` à `rejuge16.md` (piles
  ad76ebd8e9, 02a683f4e2, a65782ad16, 4fb897ec52) ; signatures et géolocalisation jouées par l'orchestrateur (script
  c28, pile 02a683f4e2 : ACHT1944, ACHT1954, ACHT1984, ACHT2000, ACHT2030) ; scripts c03, c06, c16 à c20, k09 PASS sur
  la tête 4fb897ec52 ; critique adverse du diff serveur `lot5/verdicts/critique-serveur-lot6.md` (aucun bloquant, deux
  défauts corrigés dans le lot). Enregistrements : `docs/audits/acceptation/{ACHT,ACTR,APOD}/2026-12-2[67]-*.md`.
- Gel K10 (`test_gel_l5_chantiers.py`) et `test_regime.py` : non modifiés par le lot 6.
- Les 6 tâches ouvertes :
  - décision du fondateur en attente : ACHT1922 (détecteur de montants ; toutes les formes d'argent essayées par trois
    relecteurs sont masquées et le bureau lit tout, mais deux règles restent à trancher : le nombre nu sans marque de
    monnaie, et « DH nn » calibre de disjoncteur écrit sans mot d'appareillage à côté, aujourd'hui masqué).
  - non jouable sur la pile de revue : ACHT1921 (ni Caddy ni nginx sur la pile ; il faut une ligne de journal citée),
    ACHT1932 (titres d'onglet justes ; l'aperçu du lien partagé vit dans nginx), ACHT1940 (la pile sert `meteo: null`),
    ACHT2025 (aucun « #numéro » lu ; les parties portail demandent une session de client, dont l'accès ne part que
    par e-mail).
  - rejouée sur `main` le 27/12 (a424eeca72), NON close : APOD5. Gestes joués sans aucun FAIL (Directeur gardes 1 à 4
    PASS, Administrateur refus simples, Commercial gardes 1 à 3 ; `lot5/verdicts/apod5-rejeu-main.md`). Ce qui manque :
    (a) deux défauts restent en partie — C-APOD-004 (la page client ne dit pas « modifié après acceptation », APOD76
    ouverte au plan web) et C-APOD-008 (un échéancier identique renvoyé sur un devis refusé ou expiré écrit encore une
    ligne de passe-outre) ; (b) seize sondes plantent sur le code neuf au lieu de rendre `repro` False (défaut disparu à
    la lecture, `lot5/verdicts/apod5-sondes-classement.md`) : à réécrire ; (c) préalables absents de la pile : un
    Administrateur portant « Voir le journal », un compte support pour ouvrir une demande de session (garde 5), un
    acte signé visible du Commercial ; (d) à vérifier : un Administrateur remet une facture émise en brouillon, puis
    peut-être la supprime par l'API sans trace de passe-outre (appel non joué).
- Limites dites : un chantier dont le client a changé avant ce lot n'a pas de trace ; en industriel, un dépôt as-built
  le jour de la pose ou sans date de pose ne compte pas (l'écran le dit) ; retirer le fichier déposé laisse la pièce
  « présente » ; après 30 jours une photo retirée ne se restaure plus depuis un écran (le fichier reste) ; le bandeau
  du Directeur ne compte que les devis envoyés du mois ; c09 non rejoué (il lui faut un hôte interne, absent de la pile).
- Non corrigé, mineur : boutons « Vérification… » éteints jusqu'à 16 s dans « À encaisser » ; corbeille en avance
  d'une heure sur un navigateur aux fuseaux anciens ; « Motif (facultatif) » encore offert après le motif de
  réouverture (décision du 25/12) ; les lignes de fil « Relevé relevé ajouté » déjà écrites.
- Hors module, vu en passant : `frontend` de `main` ne se construit pas sous Windows (`Journal.jsx` et `journal.js`
  dans `features/stock/ecrans/mouvements/`, l'import sans extension prend le mauvais) — fichiers de la session stock.

## Lot 6 : réponses de Reda du 27/12 (D-CHL5-92 à 98), RIEN n'est construit
- D-CHL5-92 : nombre nu sans monnaie masqué au Technicien, « 12K », grands nombres et pourcentages compris, sauf mot
  de matériel voisin. D-CHL5-93 : « DH 63 » seul reste masqué. Avec ces deux réponses ACHT1922 peut se fermer.
- D-CHL5-94 : le client d'un chantier se corrige à tout statut. D-CHL5-95 : le super-administrateur compte toujours
  pour un Directeur (pouvoirs et protection ; un Administrateur ne le désactive ni ne le rétrograde).
- D-CHL5-96 : photo portée par un PV signé, retrait réservé au Directeur par passe-outre. D-CHL5-97 : le dossier 82-21
  ne compte qu'à partir de « Déposé ». D-CHL5-98 : le client lit « Installé » tant que le PV n'est pas signé.
- Reste à Reda : déployer le lot 6 (`scripts/deploy-prod.ps1`).

## Lot 5 : état final (26/12/2026, PR #1743, branche `dev-l5-chantiers-lot5`)
- Campagne entière : 320 tâches, 293 cochées à preuve, 27 ouvertes avec leur raison. Le lot 5 en coche 105
  (`docs/plans/`, journaux du 26/12), chacune sur un rejeu en direct (script `c..`/`k..` joué par l'orchestrateur, ou
  relecteur neuf sur la pile de revue) ou, quand sa preuve est « n/a », sur ses tests.
- Enregistrements d'acceptation : `docs/audits/acceptation/ACHT/2026-12-26-*.md` et `APOD/2026-12-26-*.md`, un par
  commit de pile jugé ; traces `lot5/acceptation-live/traces/`, rapports des relecteurs `lot5/verdicts/`.
  `scripts/check_acceptation.py` : vert.
- Contrat de sortie, parcours : P1 à P7 et les cinq profils PASS en UN rejeu d'un relecteur neuf sur `51fbb9b14c`
  (`lot5/verdicts/sortie7.md` ; P4 et P6 hors signature, interdite aux relecteurs). Ses trois défauts mineurs : deux
  corrigés ensuite (montant du tableau de bord lu par le Technicien ; conflit d'équipe absent du Planning du
  technicien), un conforme (« pose : à renseigner » après passe-outre, ACHT1507 et ACHT1962). Ce qui a changé entre ce
  rejeu et la tête fusionnée a été rejugé à part sur `7f532cdaf9` (`lot5/verdicts/delta9.md`, `client9.md`).
- Contrat de sortie, fidélité (relecteur neuf à l'aveugle, `lot5/verdicts/fid8.md`, sur `529caca2dd`) : 6 FIDÈLE
  (Chantiers, Matériel, Ma journée, Sur le toit, Fin de journée, Page du client), 4 PROCHE (Aujourd'hui, Planning,
  Fiche, Réception). Ce qui sépare les quatre, et qui ne se ferme pas sans Reda :
  - Aujourd'hui : « pas encore payées » (produit) contre « facturées » (maquette).
  - Planning : « Autres vues », bouton du calendrier, « Retirer », « Valider », « Glissez ici une pose… », légende
    « Conflit », phrase « Le client sera prévenu. » absente.
  - Fiche : téléphone du client près de « suivi par » (carte sous 900 px).
  - Réception : « cochée le… par… », « Fiches techniques », « Encore 2 pièces plus bas », « Générer le pack de
    remise », « Voir les essais », « Voir le procès-verbal ».
  Les écarts sans décision (libellés, quelques pixels) sont listés dans le même rapport ; ACHT1401, 1404, 1405 restent
  ouvertes pour cela.
- Scripts : rejeu complet `acc4/jeu11` sur `51fbb9b14c`, 37 étapes PASS sur 41 ; les quatre autres rejouées PASS sur
  `7f532cdaf9` (c03 après correction des boutons du client opposé ; k09 après réparation du script ; c06 et c09 dans
  leurs conditions de jeu, `jouer-c06.sh` et `jouer-c09.sh`). Étapes neuves : c26 (ACHT1920, FAIL voulu, voir plus
  bas), c27 (ACHT1927 : 1,09 s à froid contre 20,5 s au constat).
- Critique adverse du diff serveur par un vérificateur neuf, deux passes (`2e119acc5d`, puis le reste jusqu'à
  `a1adde2236`) : rien de bloquant ni de majeur. Corrigé : annulation d'un bon de commande, date de départ d'une
  commande fournisseur, une requête par chantier. LAISSÉ : chantier réceptionné avec solde en brouillon, la fiche dit
  « Solde, à facturer » et la prochaine action « Solde à encaisser » (`prochaine_action.py`, `carte_chantier.py`,
  jumeaux de `367f9931c1`) ; supprimer une ligne emporte les lignes de livraison d'un bon annulé ; une commande
  fournisseur envoyée par la réception n'avance pas le chantier à « Matériel commandé ».
- Gel K10 : `test_regime.py` identique à `main`. `test_gel_l5_chantiers.py` : UNE attente recalée par
  l'orchestrateur, l'empreinte de `chantier_planifier_pose.json` (D-CHL5-55, seul le texte « pourquoi » de l'exemple
  change). Les 48 comportements figés tiennent (CI verte).
- Montants : aucun montant pour le Technicien, y compris `/dashboard` depuis `c5a0f0b54a` ; coût, prix d'achat et
  marge lisibles à l'écran par le seul Directeur (D-CHL5-65), jamais dans un document.
- Les 27 tâches ouvertes :
  - fidélité : ACHT1401, ACHT1404, ACHT1405.
  - règle à trancher par Reda : ACHT1920 (le Commercial reçoit encore remise maximale, seuil d'accord, bande de prix
    et taux horaire SAV ; le titre de la tâche l'interdit, sa clause le laisse à qui voit les prix de vente),
    ACHT1922 (une phrase contestée), APOD21 (D-CHL5-66).
  - non jouable sur la pile de revue : ACHT1921 (construit en `030cdf06e9` ; la pile n'a ni Caddy ni nginx, aucune
    ligne de journal à citer), APOD10, APOD20, APOD1, APOD2, APOD79 (aucun compte Administrateur d'essai), ACHT2025 et
    ACHT1924 (il faut un client connecté au portail), ACHT1932 (aperçu de partage posé par nginx), ACHT1940 (aucune
    prévision météo en mémoire), ACHT2018 (aucune facture en retard au semis).
  - geste interdit aux relecteurs (signature, géolocalisation) et non rejoué par l'orchestrateur : ACHT1944, ACHT1954,
    ACHT1984, ACHT2000, ACHT2030.
  - non rejugées faute de preuve en direct : ACHT2004, ACHT2019 (réponse perdue du stockage), ACTR4, ACTR71 (k23 passe,
    l'avertissement affiché reste à lire), APOD5.
- Mesures : coût au tarif API de la session entière (lots 3 à 5) 1 095 $ (orchestrateur 361 $, 253 agents 735 $, dont
  opus 723 $), soit environ 231 $ pour le lot 5 ; 0 % du coût des agents au-dessus de 200k de contexte ; sessions
  cloud non comptées. CI de la branche : 5 passages en échec, 29 annulés, 5 verts au 26/12. Rejugement à l'aveugle :
  46 tâches rejugées par un relecteur neuf, 24 PASS, 2 FAIL, 17 partielles ; les 5 défauts réels corrigés puis
  rejugés PASS. « A » faux : une correction (ACHT1923, numéro non servi) a fait disparaître deux boutons, attrapé par
  le rejeu scripté c03 et corrigé avant fusion.
- Incident du poste : `git worktree remove --force` sur un worktree d'agent dont `frontend/node_modules` est une
  jonction a vidé le dossier CIBLE (`C:/dev/taqinor-pile-chl5/nm/node_modules`) ; réparé par `npm ci`. Avant de
  retirer un tel worktree : défaire la jonction (`cmd /c rmdir`).

## Lot 5 : défauts trouvés par les deux derniers relecteurs, déjà sur `main`, NON corrigés (périmètre gelé)
- « Aujourd'hui » lu par un Technicien : une équipe qui a une pose sur un chantier qui n'est pas le sien est dite
  « Pas de chantier aujourd'hui » ; son Planning dit « non visible avec votre compte » (`lot5/verdicts/delta9.md`, D1).
- Photo de chantier retirée depuis la fiche (onglet Photos, `ChantierPhotos.jsx`) : « Cette action est
  irréversible », aucune trace au fil ni à l'historique, rien à `/parametres/corbeille` (D2). Contraire à « rien
  n'est supprimé » : à construire en premier à la reprise.
- Mineurs : 403 sur `/sav/tickets/` à l'ouverture de `/dashboard` par l'Admin des ventes ; « Ouvrir le planning »
  ouvre la semaine courante, pas celle du conflit ; calendrier Jour (noms coupés, pose d'une équipe sous « Non
  assigné ») ; tuiles à 0 au Technicien pour ce qu'il ne lit pas ; la valeur de stock de la société servie (non
  affichée) au Commercial ; « Fermer » demande « Quitter sans enregistrer ? » après une mise à jour réussie ;
  « Facturer » propose la tranche de livraison quand l'acompte est en brouillon, puis 409 ; compte rendu d'une visite
  non terminée : « À préparer » à côté des heures d'arrivée et de retour (`lot5/verdicts/client9.md`).
- Corrigé avant fusion, lui : la page de suivi publique ne sert plus « Devis accepté » ni « Reçu de l'acompte »
  (D-CHL5-47, ACHT1947) ; un Technicien lisait des montants par ce lien.

- Suite du retrait des deux documents du lien public : le client n'obtient plus le reçu de l'acompte que par le
  bureau (le portail avec compte sert le devis accepté, pas ce reçu) ; l'ouverture du devis au portail n'est pas
  prouvée en direct (aucun client connecté sur la pile). À vérifier : « Tout exporter (.xlsx) » de l'archive
  documentaire est offert au Technicien, fichier non ouvert (`lot5/verdicts/lien10.md`).

## Lot 5 : ce qui attend Reda
- Déployer : `scripts/deploy-prod.ps1` (lots 4 et 5 ne sont pas en ligne). Fermer les sessions cloud arrêtées.
- Les écarts de fidélité listés ci-dessus (quatre écrans PROCHE).
- ACHT1920, ACHT1922, APOD21. (ACHT1947 fermée : `lot5/verdicts/lien10.md`.)
- Non repris de `lane/l5ch5-serveur` (ne jamais fusionner cette branche entière) : restriction de l'accès d'urgence
  (ASEC97, `d8aab0b515`, `ce75b65577`) ; appareil sans numéro lisible ajouté à la main.
- Le Commercial ne lit plus le chiffre d'affaires de toute la société sur `/dashboard` (il garde ses chiffres).
- Le bureau reçoit encore le téléphone de site d'un client opposé (champ qu'il saisit, `serializers.py:784`) ; la
  fiche d'intervention retire le contact d'un opposé sans dire la raison.
- Refus d'une macro SAV : 409 au lieu du 400 écrit dans ASAV13 (exigé par le contrôle de l'API).
- La règle ACHT1392 « un technicien seul sorti compte pour une équipe » est retirée (compte des équipes d'Aujourd'hui).
- Une date de mise en service saisie seule fait lire au client « La réception est faite avec vous », sans
  procès-verbal ; « Jalons de chantier » écrit le jour du clic comme date d'installation quand aucune n'est donnée ;
  le compte rendu client imprime une quantité validée à 0.
- Montants encore écrits « MAD » hors du module (émission de facture, tableau de bord, éditeur de devis) ; un rôle
  personnalisé avec un droit de ventes mais sans le droit de voir les prix lirait des montants sur
  `/reporting/dashboard/`.
- Jetons des autres pages publiques encore dans les journaux nginx (/acte/, /pre-visite/, /rdv/, /payer/, /suivi/,
  /portail/) ; six exemples de contrat encore en +01:00 après le 20/09/2026 ; environ 10 s d'attente après une
  signature à distance ; dictée du navigateur sur le terrain ; garde serveur de la photo « Chantier nettoyé » avant la
  signature de sécurité.

## Lot 4 : état final (25/12/2026, PR #1735, branche `dev-l5-chantiers-lot4-final`)
- Périmètre GELÉ par Reda le 25/12 (« Gèle le périmètre ») : plus aucune correction sauf défaut bloquant ou rouge de CI.
- 81 tâches cochées par la PR, 33 laissées OUVERTES avec leur raison (table : `docs/plans/`, journaux du 25/12) :
  - fidélité : ACHT1401, ACHT1402, ACHT1404, ACHT1405, ACHT1406, ACHT1408.
  - étape en direct en échec : ACHT1908, ACHT1911, ACHT1924, ACHT1961, ACHT1971, ACHT1978, ACHT1981, APOD14, APOD15, APOD21, APOD22.
  - aucune étape jouée (données ou comptes absents de la pile) : ACHT1533, ACHT1920, ACHT1927, ACHT1932, ACHT1966, APOD1, APOD10, APOD2, APOD20, APOD79.
  - autre : ACHT1968, ACHT1983, ACHT1984, ACTR4, ACTR71, APOD77.
  - Détail des étapes en échec : c09 (aucun PDF d'essai ne porte de lien public), c18 et c23 (préparation du script
    refusée par une règle du produit), c21 (le bandeau de la fiche ne nomme pas l'étape cherchée ; le serveur passe bien
    à « Matériel commandé »), c24 (le dialogue d'annulation ne dit pas l'effet sur l'abonnement ; abonnement actif du
    chantier d'essai non établi), c06 (parc SAV fermé prouvé sur la fiche, pas sur « Sur le toit »), k19 (ACTR4) et
    k23 (ACTR71). ACHT1927 (vitesse) : aucune mesure de comparaison sur `main`.
- Acceptation en direct jouée par l'orchestrateur : `docs/audits/acceptation/ACHT/2026-12-25-faf2e59ff.md` et
  `-ac6e6096b.md`, `ACTR/2026-12-25-faf2e59ff.md`, `APOD/2026-12-25-faf2e59ff.md`. Trois étapes arbitrées sur pièce
  (k07, k12, c17 : le script attendait un autre libellé ; l'arbitrage est écrit sur chaque étape).
- Contrat de sortie : P1 à P7 et les cinq profils PASS en UN rejeu d'un relecteur neuf (`lot4/rejeu-final-2/`), joué sur
  `f5133b0378`, donc AVANT les dernières corrections ; celles-ci ont été revues à part par un relecteur neuf sur
  `ac6e6096bd` (`lot4/verif-ciblee/RAPPORT.md`) : 7 corrigées, aucune régression, 1 non jouable (justification d'un
  écart au PDF du bureau : aucune consommation validée au semis ; tenue par un test). Garde d'avant fusion
  (`lot4/garde-fusion-2/`) : bon pour fusion. Écrans : 4 FIDÈLE, 6 PROCHE ; contrat NON tenu sur les dix écrans FIDÈLE.
- Constats de la vérification ciblée, NON corrigés (gel), pour le lot 5 : D1 quantité de « Consommé » tapée sans quitter
  le champ puis Échap, F5 ou retour : perdue sans avertissement ; D2 « Aperçu » de l'archive documentaire dans une
  bande de 24 px, illisible ; D3 Technicien : « Archive indisponible » (404) sur 70 et 68 ; D4 Technicien : « Aperçu »
  offert puis refusé (403) sur 73 ; D5 pack de remise de 74, « 6 pièces manquent » contre « 3 manquent ».
- Restes du second rejeu pour Reda : R2-13 (replanifier une visite écrase l'existante), R2-16 (photo avant la signature
  de sécurité : deux règles contraires), R2-17 (« Terminer la journée » muet sur une sécurité non signée), R2-12 (auteur
  d'une pièce cochée : fait à la Réception, vu en direct le 25/12).
- Décidé par Reda, PAS construit dans ce lot : fermer les deux détours du rôle « Directeur » (D-CHL5-73 à écrire) ;
  brouillon non relu, non testé sur la branche `lane/l5ch5-detours-directeur` (commit `d2046fbf31`).
- Autres ouverts : APOD80 (devis accepté modifié par passe-outre, contrat encore signable à l'ancien prix), ACHT1984
  (numéros de série), D-CHL5-61, D-CHL5-40 à 62, champs de la Réception qui demandent une migration ; le journal des
  réglages montre commission et prix cible à qui reçoit « Voir le journal » (Directeur seul par défaut) ; la migration
  du droit de passe-outre sert tout rôle NOMMÉ « Directeur ».
- Coût au tarif API (`cout_session.py`, 25/12, lots 3 et 4 de cette session) : 864 $ (orchestrateur 285 $, 212 agents
  579 $, dont opus 569 $) ; 702 $ à la fin du lot 3 ; 0 % au-dessus de 200k ; sessions cloud non comptées.
- CI de la branche : 13 passages en échec, 32 annulés avant la tête finale.
- Scripts d'économie de tokens (PR #1738) servis en fin de lot : `scripts/controle_branche.py` annonce sur ce poste
  5 rouges d'heure de Casablanca que la CI n'a pas (écart de fuseau probable, non vérifié).
- Seize sessions cloud arrêtées restent à fermer par Reda ; les deux gardées (« serveur fiche », « transverse ») aussi.

## Lot 3 : état final (25/12/2026)
- Acceptation en direct jouée par l'orchestrateur sur la pile re-semée (code `5ed2daa95e`) : 42 tâches couvertes,
  `docs/audits/acceptation/ACHT/2026-12-25-5ed2daa95.md`. 48 tâches cochées par la PR.
- Laissées OUVERTES faute de preuve à l'écran (construites et testées) : ACHT1508 (signature remontrée à la Réception),
  ACHT1533 (tranche « mise en service »), ACHT1908 (bon en brouillon puis envoyé ; au plan transverse).
- Contrat de sortie NON tenu en entier. Rejeu final d'un relecteur neuf (`lot3/rejeu-final-3/RAPPORT.md`) : P1, P3, P5,
  P6, P7 PASS ; P2 FAIL pour l'Admin Ventes seul (« Générer le pack de remise » offert puis refusé 403, Réception de 73 et
  75) ; P4 FAIL au sens strict (journée terminée : ouvrir « Ma journée » envoie encore une position, refusée 409, erreur
  de console). Aucun montant vu par le Technicien ni le Commercial. Les deux écarts partent au lot 4, non corrigés ici
  (périmètre gelé le 24/12).
- Autres constats du rejeu final, lot 4 : fiche 73, onglet Matériel, « 0/216 » numéros de série quand les autres écrans
  disent 97 sur 222 ; la corbeille d'une photo supprime sans confirmation (le relecteur a ainsi supprimé par erreur la
  photo 155 de la pile de revue) ; journée finie encore dite « Sur site ».
- Garde d'avant fusion (`lot3/garde-fusion-3/RAPPORT.md`) : parcours client PASS, sauf **B1, déjà sur `main` avant le
  lot** : le compte rendu d'intervention remis au client (page publique et PDF) imprime comme posé le matériel
  pré-rempli à l'ouverture de l'onglet « Consommé », sans validation (`field_capture.py::ensure_consommation`,
  `intervention_pdf.py::_consommation_payload`). Envoyé à la session « serveur fiche » en tête du lot 4, avec quatre
  mineurs (PDF « Aucune photo enregistrée », lien délivré avant la fin puis 404, boutons de lien offerts sur un client
  opposé, pose de 80 au 30/12 d'un côté et 29/12 de l'autre).
- Écrans : sept FIDÈLE, trois PROCHE (tableau plus bas, inchangé). ACHT1401, 1402 et 1408 restent ouvertes au plan bien
  que les derniers verdicts les donnent FIDÈLE : à cocher au lot 4 avec un enregistrement.
- Coût local au tarif API (`cout_session.py`, 25/12) : 702 $ (orchestrateur 223 $, 190 agents 480 $, dont opus 470 $) ;
  0 % du coût des agents au-dessus de 200k de contexte ; les sessions cloud ne sont pas comptées.
- CI de la branche : 24 passages en échec et 60 annulés avant la tête finale ; la fusion passe par la file.
- Pile de revue `chl5` : sert `5ed2daa95e`, données marquées par l'acceptation et deux rejeux ; à re-semer avant le lot 4
  (cela change aussi les mots de passe et jetons d'essai que des relecteurs ont laissé paraître).

## Lot 3 (23-24/12/2026, PR #1725) : ce qui est livré
- Les dix écrans repris jusqu'à la maquette ; les réponses de Reda des 23 et 24/12 construites (`lot3/DECISIONS-2312.md`).
- Droits : bureau seul pour valider, annuler et redater une intervention ; « Matériel commandé » exige un bon envoyé
  (le Directeur passe outre) ; le bon de livraison se signe seul, le PV n'existe qu'à partir de « Installé » ; montants
  écrits dans un texte libre masqués à qui n'a pas le droit (ACHT1909) (`lot3/DECISIONS-2312.md`, plan Chantiers).
- Ampleur (commandes git du 24/12, contre `origin/main` 235d6c3b2a) : 997 commits hors fusions ; 5 772 fichiers,
  +77 166 / −5 176, dont hors `docs/` 491 fichiers, +56 393 / −5 078.

## Lot 3 : verdict par écran (dernier relecteur neuf)
| Écran | Verdict | Ce qui sépare de la maquette | Source |
|---|---|---|---|
| Sur le toit | FIDÈLE | rien vu (tour 9 : non-régression seule) | `lot3/verdicts-9/TelToit.md` |
| Ma journée | FIDÈLE | mineur T8-J1, dit réglé ensuite | `lot3/verdicts-8/TelJournee.md`, `verdicts-10/Materiel.md` |
| Matériel | FIDÈLE | 2 mineurs (dont T6-3, recherche « installation ») | `lot3/verdicts-10/Materiel.md` |
| Tous les chantiers | FIDÈLE | mineurs C10-1 à C10-3, C5-4 ; points de forme pour Reda (C5-9, C5-10, D8) | `lot3/verdicts-10/Chantiers.md` |
| Fiche | FIDÈLE | mineurs seulement (T6-3, T10-2, T10-3 à rejouer, F-10, F12-1…) | `lot3/verdicts-12/Fiche.md` |
| Aujourd'hui | FIDÈLE | 8 mineurs corrigeables sans Reda ; météo (décision) | `lot3/verdicts-12/Aujourdhui.md` |
| Fin de journée | FIDÈLE sur ce qui est visible | réserve : « Terminer la journée », choix de photo et note non rejouables ; T9-FIN-2, T12-FIN-1 | `lot3/verdicts-12/TelFin.md` |
| Réception | PROCHE | RC7-3 (moyen) : pas de « Modifier » sur une réserve (ACHT1972, sans Reda) ; mineurs ACHT1973, 1974, 1959, RC12-1 ; RC7-10 à 14 attendent Reda (D-CHL5-42 à 46) | `lot3/verdicts-12/Reception.md` |
| Page du client | PROCHE | PC12-01 (moyen) : pastille « Vous êtes ici » coupée à 390 et 360 px ; PC5-05 (ACHT1932), PC3-04 (ACHT1981) ; Reda : D-CHL5-47 et 48 | `lot3/verdicts-12/PageClient.md` |
| Planning | PROCHE | aucun majeur ; T12-PLA-1 (hauteurs, plus de 4 px d'écart, sans Reda) et météo sans ciel ni température (D-CHL5-40) ; aussi D-CHL5-41 | `lot3/verdicts-12/Planning.md` |

Attention : `verdicts-12` donnent FIDÈLE à Fiche, Aujourd'hui et Fin de journée, mais le patch de coches (fait sur les
tours 9 et 10) laisse ACHT1401, 1402 et 1408 OUVERTES comme PROCHE. voir « Lot 3 : état final » : cocher ou dire pourquoi.

## Lot 3 : parcours rejoués
- Tête `85267443ff` (`lot3/rejeu-final-2/RAPPORT.md`) : P1, P2, P3, P5, P6, P7 et Terrain technicien PASS ; P4 joué à part.
  Neufs : RF2-1 (pastille), RF2-2 (PDF du bon de livraison à +1 heure, cause non prouvée), RF2-3 (mémos comptés comme
  photos). Toujours là : RF-1 photo cassée dans l'aperçu bureau (ACHT1903, D-CHL5-59), RF-3, RF-7 à RF-9. Non joués :
  signatures, PV, contrat, envoi WhatsApp réel, boutons du client, hors ligne, météo et carte. À vérifier en production
  avant le premier envoi : le lien client commençait par `http://127.0.0.1:8051` (sans doute un réglage de la pile).
- P4 droits, même tête (`lot3/rejeu-p4-9/RAPPORT.md`) : Directeur et Commercial PASS ; Responsable, Technicien et Admin
  Ventes FAIL (P49-01 mémos vocaux, P49-03 écran SAV, P49-05 planning du technicien). 46 PASS, 4 FAIL, aucune fuite de
  montant. Corrections faites ensuite (6223973077, 036eb5caad, 2ac9da8a38, e13e201880), PAS ENCORE vues à l'écran :
  `lot3/rejeu-p4-10/` n'a que des captures, pas de rapport. Résultat : voir « Lot 3 : état final ».

## Lot 3 : tâches cochées et ouvertes
Patch de coches (`cochage-v2/resume.md` du scratchpad), appliqué dans l'arbre mais PAS committé :
- 51 cochées (45 prévues, 6 livrées sans tâche : ACHT1529 à 1533 et 1909).
- 8 anciennes ouvertes : ACHT1401, 1402, 1404, 1405, 1406, 1408 (écrans), 1999 et 1429.
- 62 nouvelles ouvertes : 23 GATED (D-CHL5-40 à 62), 39 à construire.
- Il manque l'enregistrement d'acceptation : 45 coches à preuve en direct portent un marqueur d'enregistrement, rempli le 25/12
  (`docs/audits/acceptation/ACHT/`). Sans preuve en direct suffisante : ACHT1903 (FAIL en aperçu), 1508, 1511, 1532,
  1901 (non jouables), 1902, 1528 (non joués).
- Rejugement à l'aveugle (`aveugle-J.md`, `aveugle-K.md`) : 49 tâches, 39 TENUE, 6 PARTIELLE (1515, 1517, 1999, 1506,
  1509, 1516), 0 NON TENUE, 4 NON JUGEABLE (1403, 1405, 1525, 1909). ACHT1506, 1509, 1515, 1516, 1517 et 1525 sont
  cochées au plan : suite donnée à ces verdicts : voir « Lot 3 : état final ».

## Lot 3 : gel K10, figés et CI
- Gel : quatre attentes recalées par l'orchestrateur seul (commit c0b22e877c), aucune valeur attendue changée
  (`contrat-de-sortie.md`). 48 comportements figés au code `6fecc6f7be` : 43 tenus, 2 changés par décision (n° 8 et 9),
  3 non jugés, 0 cassé ; 22 des 26 tests du gel non exécutés à ce contrôle (`figes-48-lot3.md` du scratchpad).
- CI de la tête `4f299fd2f4` (run 51681900308) : ROUGE, `stage-names` seul (plus `ci-gate`) : `test_contrats_api.py` à
  2 001 lignes (C20) et 30 fichiers de test mal placés (AMET84 ; le résumé des coches dit que la garde passe une fois le
  patch committé, non vérifié en CI). Aucun passage vert sur la branche : 22 échecs, 54 annulés.
- Critique adverse (`critique-finale-lot3.md`, code `6fecc6f7be`) : B1 (montant d'une réserve sur le PV) corrigé et revu au
  rejeu P4 (PV 75) ; G1 (portail) : voir « Lot 3 : état final ». Ouverts, d'avant le lot : G2 (texte de réserve copié dans la note d'un devis),
  M1 (les réglages de la société, commission comprise, lisibles par tout compte interne : `reglages-tout-role.md`), M2, M3.

## Lot 3 : ce qui attend Reda
- D-CHL5-40 à 62, toutes `reponse: ouverte` (`docs/audits/decisions.yml`).
- Les choix de l'orchestrateur à confirmer (liste dans `docs/claude-memory/chantiers-decisions-l5.md`).
- La fusion puis le déploiement (`scripts/deploy-prod.ps1`), son geste (corps de la PR #1725).

## Reprise au lot 4 (`etat-lot4.md` du scratchpad, état du 24/12 à 19 h 14)
- Base `dev-l5-chantiers-lot4` (2c4f857ed5 sur le distant) ; décision D-CHL5-30 (`lot4/DECISIONS-2412.md`) : la
  réouverture d'un chantier clôturé passe par le dialogue commun ; deux attentes du gel à recaler par l'orchestrateur.
- Ordre proposé : `test_contrats_api.py` à 2 000 lignes ou moins ; base ← lot 3 ; puis `contrats-onglet`,
  `ecran-directeur`, `srv-directeur` avec le recalage du gel ; empreinte de `docs/CODEMAP.md` ; correction M2 (acte retiré
  encore au portail, non faite).
- 24 tâches sur 24 en code, 22 complètes, APOD10 et APOD17 partielles, aucune cochée ; 101 APOD et ACTR ouvertes ;
  7 migrations (0142 à 0148).

## Coût du lot 3
voir « Lot 3 : état final » (aucun chiffre de coût ni de quota dans les sources lues).

## Ce que le lot 1 a livré (tout est sur `dev-l5-chantiers-lot1`, PAS encore sur `main`)
Tâches cochées au registre (`docs/plans/PLAN_AUDIT_CHANTIERS.md`, groupe ACHT du 19/12, DONE LOG en fin de fichier) :

| Bloc | Tâches | Ce qui existe |
|---|---|---|
| Serveur d'abord | ACHT1000-1003 | une règle de retard (`installations/retard_chantier.py`), `pret_a_poser` et `prochaine_action` au détail, `…/argent/`, `…/fil/` |
| Coque | ACHT1100-1105 | jetons v2, rail à cinq vues et « Plus », bandeau, frise des sept étapes, prochaine action, carte ; plein cadre au bureau |
| Fiche | ACHT1200-1208 | fiche v2 dans le dialogue `/chantiers?id=`, fil, prêt à poser, argent, client, « Tout le détail », clés servies, aperçu client, lien WhatsApp derrière `peut_contacter` |
| Vues du bureau | ACHT1300-1331 | Tous les chantiers (par étape), Aujourd'hui, Matériel, Planning de la semaine, et leurs lectures serveur |
| Téléphone | ACHT1340, 1350, 1360, 1361 | ma tournée enrichie, « Sur le toit », bilan du jour, « Fin de journée » |
| Client et réception | ACHT1370, 1371, 1380 | suivi public par jeton, « Ce que voit le client », Réception sur tablette |
| Critique adverse | ACHT1390, 1391 | 2 bloquants (B1, B2) et 7 importants (I1-I7) levés |
| Preuve | ACHT1190 | `frontend/e2e/installations-maquettes.spec.js` : captures aux tailles des maquettes |

Restée ouverte : **ACHT1341** (« Ma journée » sur téléphone) : construite, mais verdict tour 2 ÉLOIGNÉ ; elle se coche
avec ACHT1342.

## Verdicts de fidélité (relecteur neuf, capture posée à côté de la maquette)
Fichiers : `lot1/verdicts/<écran>.md` (tour 1) et `<écran>-T2.md` (tour 2) ; captures dans `lot1/preuve/`.

| Écran | Tour 1 | Tour 2 |
|---|---|---|
| Chantiers | ÉLOIGNÉ | PROCHE |
| Fiche | PROCHE | PROCHE |
| Main (Aujourd'hui) | PROCHE | PROCHE |
| Matériel | PROCHE | PROCHE |
| Planning | ÉLOIGNÉ | PROCHE |
| Réception | ÉLOIGNÉ | PROCHE |
| TelClient | PROCHE | PROCHE |
| TelIntervention | PROCHE | PROCHE |
| TelJournee | ÉLOIGNÉ | ÉLOIGNÉ |
| TelPhotos | PROCHE | PROCHE |

Aucun écran n'est FIDÈLE : chaque PROCHE garde des écarts nommés, repris en tâches ACHT1342 et ACHT1400-1408.

## Gel K10
Le gel (`backend/django_core/apps/installations/test_gel_l5_chantiers.py`, détail `lot1/GEL-K10.md`) est vert sur
`a2162de68b` : job `backend-tests` en succès sur le run CI 50430736303. Trois attentes ont été recalées sur le
comportement réel du code intact (commit 95625d1924, fusionné par a2162de68b) ; journal : `contrat-de-sortie.md` §4.

## CI de la tête du lot (`9b1afa99d2`, run 50450055130) : ROUGE, à régler en premier au lot 2
- `stage-names` : paramètre `?message=` de `GET …/chantiers/{id}/lien-whatsapp/` non déclaré au schéma OpenAPI
  (`frontend/src/api/installationsApi.js`) ; duplicata littéral ≥ 6 lignes ; forme du code et placement des tests
  (ces deux derniers : traités par le registre du lot 1, à revérifier sur la CI suivante).
- `frontend-vitest-shard (4)` : `src/features/parametres/useStatutConfig.test.jsx`, cas « chantiers : la synthèse par
  statut suit un réglage arrivé APRÈS la liste ».
- `e2e-shard (1)` : `e2e/fumee-ecrans.partition.js`, fumée des écrans installations (22 routes).
- `frontend-lint` est l'agrégat des lanes frontend (rouge par la lane vitest).
- Tests instables vus par l'orchestrateur, hors module : ACAL2133 (calepinage) et ATCH71 (tâches), ouverts.

## Ce qui n'est PAS fait (dans l'ordre où le faire)
1. CI verte sur la tête du lot, puis fusion dans `main` (une seule fusion, PR depuis `dev-l5-chantiers-lot1`).
2. Les rejeux d'acceptation P1 à P7 sur la pile de revue (aucun enregistrement n'a été fabriqué) :
   P1 fiche v2 en Directeur ; P2 droits ; P3 Aujourd'hui / Matériel / Planning ; P4 téléphone du technicien ;
   P5 page publique de suivi ; P6 Réception ; P7 refus d'un changement d'étape dit en clair.
   La table « tâche → étape » est dans le DONE LOG du plan.
3. Fidélité : ACHT1342 (Ma journée, de ÉLOIGNÉ à PROCHE) et ACHT1400-1408 (de PROCHE à FIDÈLE ou PROCHE sans écart).
4. Données : ACHT1410 (`suivi_par`), 1413 (vignettes du fil), 1414 (totaux des séries en lot), 1416 (check-list du
   jour), 1421 (prix des demandes d'achat), 1423 (une équipe de pose), 1424 (badge Matériel).
5. Transverse (`docs/plans/PLAN_AUDIT_TRANSVERSE.md`) : ACHT1990 (axe et parcours en PR, complété), ACHT1991
   (acompte et type de tranche en lot), ACHT1992 (cockpit sur la règle unique du retard), ACHT1993 (garde des formes
   et fonctions imbriquées).
6. Écart connu non corrigé : « Matériel commandé » avance dès qu'un bon de commande fournisseur est en brouillon
   (`_avancer_materiel_commande` avec `exiger_couverture=False`) : GATED ACHT1908 / D-CHL5-17.
7. Tours de relecteurs sur le produit réel en WebKit, semaine simulée, puis l'étape de vraie vie avec Reda.

## Rejeux en direct sur la pile réelle (19/12/2026, un dossier par rejeu dans `lot1/`)
Chaque rejeu : un agent neuf sur la pile locale (base `erp_revue`), étapes P1 à P7, captures et constats chiffrés.
- Rejeu 1 (`rejeu-direct/`, tête 9b1afa99d2) : P3 et P4 FAIL (C7 check-list en 404 du technicien, C8 faux succès, C9) ; corrigé par ACHT1392.
- Rejeu 2 (`rejeu-direct-2/`, ae6ccde775) : P1, P3, P4, P6, P7 PASS ; P2 FAIL (le technicien lit 110 400 DH dans Contrats) ; P5 FAIL (page client « 4/7 » contre fiche « 1/7 »).
- Rejeu 3 (`rejeu-direct-3/`, 4d4969a9ba) : NE PAS FUSIONNER ; P1, P4, P5, P6, P7 PASS ; P2 FAIL (prix de vente servi au technicien par l'API, le PDF et l'aperçu ; Émettre et Modifier offerts) ; P3 FAIL (équipe et « prêt à poser » différents, fausse date transitoire).
- Rejeu 4 (`rejeu-direct-4/`, c62a5d1) : aucun défaut bloquant prouvé ; P1, P4, P5, P6, P7 PASS ; P2 FAIL (console 403/404 du technicien) ; P3 FAIL (Aujourd'hui « Pas de chantier » pour un technicien qui a une pose, flash de date fausse). GED du PDF figé et `/acte/<jeton>` non essayés (aucun acte émis).
- Rejeu 5 (`2b7cdb218d`) : P1, P3, P4, P5, P6, P7 PASS ; P2 FAIL (un seul appel refusé en console : l'écran Réception du technicien demandait `argent/`). Aucun prix visible sans le droit, aucun défaut bloquant. Enregistrement : `docs/audits/acceptation/ACHT/2026-12-19-2b7cdb218.md`.
- Rejeu 6 (`d86a56fb1b`, ciblé P2 après correction de la Réception) : P2 PASS (aucun appel refusé, aucun montant ; à 390 px le bouton « Ajouter » d'une réserve sort de l'écran sur la Réception, ouvert pour le lot 2) ; détail dans `docs/audits/acceptation/ACHT/` (second enregistrement du 19/12) et `lot1/rejeu-direct-6/`.
- Reste vu au rejeu 5, non corrigé (lot 2) : Aujourd'hui dit encore « Pas de chantier aujourd'hui » pour un technicien dont l'intervention du jour est arrivée puis rentrée au dépôt sans changer de statut ; recherche de l'en-tête coupée à 390 px ; Échap ne ferme pas « Ce que voit le client » ; nom du client écrit « Omar Tazi » ou « Tazi Omar » selon l'écran.
Corrections faites après chaque rejeu : la fuite de prix des actes fermée par tous les chemins, GED comprise (D-CHL5-18) ; les refus dits à l'écran en mots clairs ; Aujourd'hui dit « pas encore parti » ; le chargement de la fiche sans fausse valeur ; les appels refusés du technicien supprimés.
Constats restés ouverts après le rejeu 4, en tâches : ACHT1425 (verdict « prêt à poser » unique), ACHT1430 (nom de personne, Planning « Sans équipe »), ACHT1431 (date de pose stockée deux fois), ACHT1432 (pied offert au technicien, GATED avec ACHT1426), ACHT1433 (documents GED nés de devis ou factures, à vérifier, plan Documents), ACHT1434 (facture de démo hors échéancier, plan Sécurité).

## Décisions du lot 1 — historique (D-CHL5-1 à 17 répondues depuis, `decisions.yml`)
Toutes dans `docs/audits/decisions.yml`, `reponse: ouverte`. Ce ne sont PAS des décisions de Reda.
- Questions sans défaut (GATED, rien construit) : D-CHL5-1 à 5 (indisponibilités, météo, confirmation de date,
  trois photos, client sans nouvelle), D-CHL5-15 (droits du technicien sur noter / lien-rapport), D-CHL5-16 (marque
  sur un lien expiré), D-CHL5-17 (BCF brouillon).
- Défaut de plus : D-CHL5-18 aucun acte du dossier contractuel ne se lit ni ne s'émet sans le droit de voir les prix de vente ; le technicien ne fait plus signer un bon de livraison ou un PV, le bureau envoie le lien (alternative : une version sans montant).
- Défauts appliqués, réversibles, avec leur coût si faux : D-CHL5-6 règle unique du retard ; 7 fiche = dialogue
  `/chantiers?id=` plein cadre, détail replié ; 8 module plein cadre au bureau ; 9 « Par étape » par défaut ;
  10 technicien et commercial sans droit d'achat ne voient que « à charger » ; 11 « à encaisser » = acompte et
  solde ; 12 « Nouveau chantier » non affiché ; 13 ni choix de photos ni confirmation de date ; 14 initiale d'équipe =
  première lettre du nom sans « Équipe ».

## Leçons du lot 1
- (a) Une branche `claude/*` ne reçoit qu'une CI légère : intégrer sur une branche `dev-*`.
- (b) Les claims de plan sont refusés depuis le cloud (403 sur `refs/plan-claims/*`).
- (c) Une pile locale sans Docker est possible dans le cloud : Postgres 16 + pgvector ; migrations à froid 2 h 40 ;
  2 421 fichiers. La lancer au début de la session, en tâche de fond.
- (d) L'outil de capture qui sert l'exemple complet cache les clés non servies : toujours une variante « serveur réel ».
- (e) Des lanes écrites sans base donnent une première CI rouge prévisible (fabriques, droits, N+1).
- (f) La critique adverse a trouvé 2 bloquants qu'aucun test ni relecteur n'avait vus : la garder.
- (h) Un rejeu sur maquette d'API masque les clés non servies : le rejeu sur la pile réelle a trouvé 3 séries de défauts que la CI verte et les captures n'avaient pas vues.
- (i) L'agent de rejeu ne peut pas émettre un acte (garde-fou de session) : les chemins qui exigent un acte émis se prouvent par des tests serveur.
- (g) Une machine de 4 cœurs sature à 8 agents avec un navigateur.

## Coût du lot 1
Session cloud ; quota hebdomadaire illisible. 38 fusions « Pli de la lane » ; 10 relecteurs au tour 1, 10 au tour 2,
1 critique adverse ; 6 rejeux en direct sur la pile et leurs lanes de correction ; environ 75 agents en tout. 154 commits hors fusions ; 234 fichiers, +19 014 / −363 contre
`7887b47cb`.

## Où est quoi
- Découpe et briefs du lot : `lot1/DECOUPE.md`, `lot1/BRIEF-*.md` ; moitiés serveur : `lot1/MOITIES-SERVEUR.md`.
- Critique adverse : `lot1/CRITIQUE-SERVEUR.md` ; gel : `lot1/GEL-K10.md`.
- Contrat de sortie et journal : `contrat-de-sortie.md` ; maquette : `maquettes/` (fait foi, Reda, 19/12).

## Après le lot 1 : trois décisions de Reda construites le 19-20/12 (sur `main`, non déployé)
- PR #1693 : le Technicien remplit les cases, ne modifie ni n'annule un chantier (D-CHL5-19) ; Commercial et
  Commercial responsable lisent l'état seulement, « à facturer » gardé (D-CHL5-20) ; Admin Ventes garde tout.
  Rejeu en direct des cinq profils : `lot1/rejeu-roles/`.
- PR #1694 : bon de livraison et PV de réception en version sans montant pour le technicien (D-CHL5-18 répondue).
  Rejeu en direct (émission, lien, signature à distance, arabe, GED) : `lot1/rejeu-actes/`.
- Restes pour le lot 2, vus à ces rejeux : vue « Par étape » illisible à 390 px et qui dit encore au technicien de
  glisser ; trois appels SAV refusés à Admin Ventes sur une fiche (existait avant) ; « Livré le » vide après une
  signature à distance ; deux cartes « Livraison du matériel » de même référence ; l'ancien lien du technicien
  survit à une régénération par le bureau (sert la version sans montant) ; quelle version le bureau voit comme
  signée après régénération puis signature sur place : à vérifier ; test instable
  `frontend/src/features/calepinage/atelier/PoseReelle.test.jsx` (« 1,5 » lu « 1.5 », tombé une fois en file).
- Pile locale du conteneur : le stockage de fichiers se remplace par `moto_server` (S3 en mémoire, port 9000).

## Lot 2 : fait le 21-22/12/2026 (poste DESKTOP-APTAHF6, branche `dev-l5-chantiers-lot2`, PR #1719 — une fusion par la file, non déployé)
- Livré : les dix tâches de données (ACHT1410, 1413, 1414, 1416, 1421, 1423, 1424, 1425, 1430, 1431), les restes du lot 1
  écrits puis construits (ACHT1440 à 1448), ACHT1990 à 1992, ACHT1433. 25 tâches cochées, chacune avec un test vert en CI
  et, quand sa preuve est à l'écran, une étape PASS d'un enregistrement (`docs/audits/acceptation/ACHT/2026-12-22-*.md`).
- Une seule date de pose (`apps/installations/date_de_pose.py`) et une seule règle du retard (`retard_chantier.py`,
  `selectors_lot.py::chantiers_en_retard_qs`) pour la liste, la fiche, Par étape, Aujourd'hui, Matériel, Planning, le
  pilotage. Un seul compte de check-list. Une prestation n'est jamais proposée dans « Il me manque ».
- Fidélité : deux passes sur la pile RÉELLE. Les dix écrans sont PROCHE, aucun FIDÈLE. ACHT1341, 1342, 1400 à 1408 restent
  ouvertes ; les écarts restants, mesurés, sont dans `lot2/verdicts-2/<Écran>.md` (une trentaine, le plus gros par écran
  en tête de chaque fichier).
- Rejeux en direct (relecteurs neufs, `lot2/rejeu-direct` à `rejeu-direct-5`) : P1, P2, P5, P6, P7 PASS au n° 3, P3 PASS
  au n° 4 ; P4 (technicien) FAIL aux n° 3, 4 et 5 sur des défauts chaque fois corrigés ensuite ; le dernier (compte de
  check-list de la fin de journée) a été vu corrigé sur `e83a4ced0` (`lot2/verdicts-2/_verifs.md`). P4 n'a donc JAMAIS
  été vu PASS en entier d'un seul rejeu : à rejouer en premier au lot 3.
- Critique adverse du diff serveur : `lot2/CRITIQUE-SERVEUR.md` (0 bloquant, C1 à C6 corrigés). Gel K10 intact.
- CI : verte sur `e83a4ced03` (36 jobs). Neuf passages au total (détail des rouges : `lot2/CI-RUN1.md` et l'historique de la PR).

## Ce qui reste après le lot 2 (dans l'ordre) — historique, repris au lot 3
1. Rejouer P4 en entier ; fermer R5-3 (après « Terminer la journée », « Ma journée » propose encore « Continuer le
   chantier » et « Sur le toit » dit « Fin de journée — à venir », `MaJourneePage.jsx` vers la ligne 250).
2. Fidélité : fermer les écarts de `lot2/verdicts-2/`, écran par écran, « Ma journée » d'abord (contenu de 946 px pour
   844 visibles), puis rejuger. Les onze tâches de fidélité ne se cochent qu'à FIDÈLE.
3. ACHT1434 : revoir sur une base semée à neuf (la pile `chl5` date d'avant le correctif du semis).
4. ACHT1993 : bloquée, le correctif attend sur `lane/l5ch2-divers-acht1993-bloque` (20 écarts chez d'autres propriétaires).
5. Non traités : test instable `PoseReelle.test.jsx` ; double navigation des pages « Plus » (Demandes d'achat,
   Approvisionnement, Interventions…) — question de design, un essai en plein cadre a cassé la fumée des écrans et a été
   annulé ; le calendrier (`InstallationsPage.jsx:112`) lit encore `date_pose_prevue` ; la page publique
   (`suivi_client.py:113`) lit encore la fin prévue brute ; le choix du technicien dit « homonyme 1 sur 2 » tant que
   `crm/views.py::assignable_users` ne sert pas le nom ; une dizaine de champs `*_nom` servent encore l'identifiant.
6. Clés non servies, laissées vides à l'écran : heure de départ du dépôt de demain, position du chantier pour la carte,
   date de pose et équipe de la Réception, image de signature, photo ou mémo d'une réserve, civilité du client,
   téléphone du conseiller ; aucune route pour supprimer une réserve.
7. GATED, inchangé : ACHT1428, ACHT1900 à 1908.

## Décisions qui attendaient après le lot 2 — historique : toutes répondues le 23/12 (`lot3/DECISIONS-2312.md`)
- D-CHL5-6 à 14 : défauts du lot 1, toujours à confirmer.
- D-CHL5-21 : le Directeur peut-il sauter une étape du chantier ? (aujourd'hui non, « un pas à la fois »).
- D-CHL5-22 : le Technicien peut-il émettre un acte ? (aujourd'hui oui, version sans montant).
- D-CHL5-23 : quand une échéance entre-t-elle dans « à encaisser » ? (aujourd'hui à la réception seulement).
- D-CHL5-24 : promettre « Nous vous écrivons à chaque étape » ? (défaut : non, aucun message automatique n'existe).
- D-CHL5-25 : nom d'un compte sans prénom ni nom (défaut : courriel, puis « un membre de l'équipe »).
- Défaut pris au lot 2, à confirmer : le bordereau de remise est caché au technicien.

## Leçons du lot 2
- Une correction « faite » par une lane n'atteint pas toujours l'écran : trois défauts ont survécu à deux lanes parce
  qu'un AUTRE lecteur (liste, dialogue, nomenclature gelée) lisait encore l'ancienne source. Chercher tous les lecteurs
  d'une valeur avant de corriger, et rejouer à l'écran après chaque pli.
- Un brief de rejeu faux fabrique un faux échec (P7 décrit par le mauvais geste) : relire le brief contre le gel.
- Ne jamais passer une page en plein cadre sans l'ajouter à `frontend/e2e/helpers.js::ECRANS_PLEIN_ECRAN`.
- La pile de revue doit être semée à neuf après un correctif du semis, sinon la preuve reste rouge pour une donnée.

## Coût du lot 2
134 $ au tarif API (orchestrateur 36 $, 40 agents 99 $ dont opus 90 $) ; 0 % du coût des agents au-dessus de 200 000
tokens de contexte ; orchestrateur à 264 000 de contexte moyen : un lot 3 = une session neuve.

## Pile de revue du lot 2
`C:/dev/taqinor-pile-chl5/` (`batir.sh <ref>`, `DONNEES.md`, `comptes.txt` hors dépôt) ; écran 127.0.0.1:5261, serveur
127.0.0.1:8051 ; la prestation de démonstration y a été rangée à la main dans une catégorie de type service.
