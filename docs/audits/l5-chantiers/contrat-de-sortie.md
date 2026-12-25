# Contrat de sortie — module Chantiers (go-deep L5, écrit au tour 0, AVANT tout relecteur)

En-tête
- Demande, mot pour mot : « i want to enhance my chantier module going L5, but i want you to change slightly the L5
  and spend more time looking for the best ways to enhance it according to users of similar sooftwares and ERPs, and
  make sure my chantier module get the best functionalities and have all the important ones yet very easy and simple
  to use  according to users. and finally and most imoprtantly all this should look really pretty. as said you should
  spend a loot of time searching on what users like and have not only look but make sure you assemble a really big
  amount of data, and now where you are going, and also you should start from a perfect maquete, exaclty as you just
  did for the calpinage module, so first look at how the calpinage module was enhanced and do the same while also not
  forgeting our journeys that touche the chantier module. » + « and use a lot of parallel lanes as much as possible
  to finish asap ».
- Régime : EXISTANT (module servi : 582 fichiers serveur, 13 routes d'écran, groupe ACHT vérifié le 10/11), lu sur
  `origin/main@29b75c2ca` ; niveau L5, modifié à la demande de Reda : recherche d'utilisateurs étendue et maquette
  d'abord.
- Écrans dans le périmètre (liste fermée) : `/chantiers` (liste, par étape, carte), la fiche chantier
  (`/chantiers?id=`), `/planification`, `/interventions` et la fiche d'intervention, `/ma-journee`, la page publique
  de suivi et de compte rendu, la réception ; les deux écrans NEUFS de la maquette (« Aujourd'hui », « Matériel »).
  Écrans CENTRAUX : la fiche chantier (bureau) et « Sur le toit » (téléphone).
- Points de couture dans le périmètre, lecture seule sauf mention : création depuis le devis accepté, calepinage
  retenu et plan de pose, visites, matériel et bons de commande, actes du chantier, factures liées aux étapes,
  réception → parc → SAV, portail client, assistant, tâches et agenda, pilotage (`inventaire/I3`, §1).
- Hors périmètre (signalé, jamais touché) : moteur de devis et PDF du devis (règle #4), atelier Calepinage, textes des
  actes contractuels (relecture d'un juriste en attente), import et douane, atelier et kits, outillage, production :
  ces écrans restent servis, rangés sous « Plus », sans refonte dans cette campagne.
- Référence de forme : la maquette `maquettes/` (dix écrans) ; langage visuel du calepinage v2
  (`../l5-calepinage/maquettes-v2/LANGAGE.md`). Références nommées pour les paires : Linear (fiche et liste), Jobber
  (journée du technicien), CompanyCam (photos), le suivi de commande grand public (page du client).
- Appareils : téléphone 390 × 844 tactile (WebKit si présent au tour 0 de la session suivante) ; tablette 1180 × 820 ;
  bureau 1440 × 900 ; thème clair partout, sombre au bureau seulement.

## 1. Critères

| id | Axe | Critère | Seuil de sortie | Mesure |
|---|---|---|---|---|
| K1 | tous | constats S1-S2 ouverts | 0 | registre |
| K2 | tous | constats S3 ouverts par écran | ≤ 2 par écran | registre |
| K3 | tous | corrections contre-vérifiées par un relecteur neuf | ≥ 85 % `ok` à la finale, 0 `régression` | registre |
| K4 | maquette | fidélité de chaque écran à sa maquette, capture à la même taille posée à côté | 10 / 10 FIDÈLE ou PROCHE, dont les 2 écrans centraux FIDÈLE ; 0 ÉLOIGNÉ, 0 ABSENT | relecteur neuf, verdict par écran (`maquettes-comparer-avant-de-dire-construit`) |
| K5 | fonction | parcours bout en bout : devis signé → chantier → matériel complet → pose planifiée → client confirme → jour de pose sur téléphone → fin de journée → réception signée → parc et SAV ; plus : report d'une pose avec message au client ; matériel manquant → commande | 100 % verts, 3 essais tous verts | specs `frontend/e2e/acceptation/chantiers*.spec.js`, écrites après les constats |
| K6 | simplicité | gestes comptés (aujourd'hui → cible) | voir où en est un chantier : 1 → 0 depuis la liste, 1 pour tout l'état sur un écran ; finir la journée sur téléphone hors photos : ≈ 12 → ≤ 4 ; envoyer le compte rendu au client : 5 + collage → ≤ 2 ; voir tous les manques de matériel : impossible → 1 ; planifier une pose : 8 à 9 → ≤ 3 ; changer l'étape : une seule voie, une seule garde | relecteur, gestes comptés sur l'instrument ; base : `inventaire/I2` §5 |
| K7 | simplicité | densité | fiche chantier : 1 action dorée, ≤ 7 commandes visibles sans dérouler, 0 champ en lecture seule rendu comme un champ ; ≤ 2 niveaux de profondeur ; menu du module : 5 entrées + « Plus » | script de mesure DOM |
| K8 | beauté / terrain | mesures DOM | cibles ≥ 44 px au bureau, ≥ 48 px sur téléphone, action principale ≥ 56 px ; contraste ≥ 4,5:1 partout, ≥ 7:1 pour le texte des écrans de terrain ; aucun texte sous 12 px (13 px sur téléphone) ; aucun état par la couleur seule ; 0 clé brute ni identifiant de connexion à l'écran | script de mesure DOM |
| K9 | beauté | paires contre la référence nommée et avant / après | ≥ 5 paires sur 6 préférées, 2 relecteurs aveugles, accord rapporté | relecteurs L5 |
| K10 | données | gel : chiffres et gestes servis aujourd'hui (étapes et gardes, refus et leurs raisons, effets de chaque étape sur le stock, le parc, les factures, les messages ; contrats `chantier_approvisionnement.json`, `calepinage_retenu.json`, `chantier_planifier_pose.json`, `etapes_chantier.json`, `acte_public.json`) | inchangés sauf correction nommée au journal | goldens enregistrés sur `29b75c2ca` AVANT tout code (lane de figeage) |
| K11 | décisions | la liste « NE PAS CHANGER » (48 lignes, `inventaire/I3` §2) | 48 / 48 tenues, dont : le Directeur n'est jamais bloqué (dialogue commun « Passer outre »), aucun prix d'achat ni marge hors droit, aucun prix de vente pour le technicien, GPS jamais à l'insu | relecteur + tests existants |
| K12 | serveur | critique adverse du diff de chaque vague | 0 bloquant (cloisonnement société, droits, perte de données) | critique par vague + finale |
| K13 | hors ligne | perte de données sur téléphone | 0 après fermeture de l'appli, mode avion, journée entière sans réseau (arrivée, photos, check-list, numéros de série, note, signature, fin de journée) ; état d'envoi visible par élément | parcours WebKit + test de la file |
| K14 | vitesse | écran utile | liste et fiche ≤ 2 s sur la pile de revue ; réponse à un geste ≤ 100 ms (écriture optimiste) | mesure sur l'instrument |
| K15 | client | la page de suivi | 0 prix d'achat, 0 marge, 0 mot technique ; étape, prochaine date et personne à joindre visibles sans défiler ; lien sans compte | relecteur + test de liste blanche |
| K16 | accessibilité | violations axe | 0 (version de la CI) | spec a11y |
| K17 | L5 | reste estimé (Chapman) | rapporté seulement | 2 relecteurs, écrans centraux |

## 2. Plafonds
- Tours : k = min(3, floor((90 − u − 10) / 21)), u = quota hebdomadaire utilisé ; **illisible dans cette session
  cloud** : cette session ne joue que le tour 0. La session suivante lit le quota avant tout relecteur.
- Finale : réserve de 10 points, toujours jouée avant la dernière fusion. Disjoncteur : 3 tentatives par constat.
- Coût : L5 mesuré une fois (calepinage, ≈ 4 600 $ au tarif API pour deux sessions). Ce tour 0 : 36 agents (mesure à
  écrire dans l'état).

## 3. Décisions de produit (lot posé à Reda à la fin du tour 0, recommandation d'abord)

| # | Question | Recommandation | Réponse |
|---|---|---|---|
| D1 | La maquette fait-elle foi pour le module Chantiers, comme la v2 pour le calepinage ? | oui, après ses retouches | Reda 19/12 : « Maquette approved » — oui, sans retouche demandée |
| D2 | Menu du module : cinq vues (Aujourd'hui, Chantiers, Planning, Matériel, Parc posé) et le reste sous « Plus » | oui ; rien n'est supprimé | montré par la maquette approuvée (découle de D1, pas une réponse à part) |
| D3 | Messages au client à chaque changement (date fixée, rappel, « l'équipe arrive », fin de journée, date déplacée avec la raison) | prêts en un toucher par WhatsApp ; envoi automatique seulement quand la clé WhatsApp existe (D-ADEP-3) | montré par la maquette approuvée (découle de D1) |
| D4 | Alerte « client sans nouvelle depuis N jours » | oui, N = 7 jours (valeur de départ, aucune source ne donne un chiffre) | l'alerte est montrée par la maquette ; N = 7 pris par défaut, À CONFIRMER |
| D5 | Photos montrées au client | le chef d'équipe en choisit 3, le bureau relit avant l'envoi | montré par la maquette approuvée (découle de D1) |
| D6 | L'argent sur la fiche | vendu, encaissé, reste pour qui voit la vente ; coût prévu et dépensé pour le Directeur seul ; rien pour le technicien (D-ACAL-165) | montré par la maquette approuvée (découle de D1) |
| D7 | Position du technicien | une seule prise, à l'arrivée ; le suivi continu reste éteint par défaut (revue du 26/10) | la maquette montre la prise unique à l'arrivée ; « suivi continu éteint par défaut » pris par défaut, À CONFIRMER |
| D8 | « Nouveau chantier » sans devis depuis le module | oui pour le Directeur seulement, avec la mention « sans devis : matériel à saisir » | le bouton est montré par la maquette ; « Directeur seulement » pris par défaut, À CONFIRMER |

## 4. Journal du contrat
- 19/12/2026 — contrat écrit au tour 0 (session cloud). K10 non encore enregistré : première tâche de la session
  suivante, avant tout code.
- 19/12/2026 — D1 répondue par Reda (« Maquette approved ») : la maquette de `maquettes/` fait foi pour le module
  Chantiers. D2, D3, D5 et D6 en découlent (ce sont des écrans de la maquette). D4, D7 et D8 gardent une part prise par
  défaut, à confirmer, réversible.
- 19/12/2026 — K10 enregistré vert sur `a2162de68b` (job `backend-tests` du run CI 50430736303) :
  `backend/django_core/apps/installations/test_gel_l5_chantiers.py`, détail `lot1/GEL-K10.md`.
- 19/12/2026 — trois attentes du gel recalées sur le comportement réel du code intact (commit 95625d1924, fusionné par
  a2162de68b ; `lot1/GEL-K10.md` points 5 à 7) :
  (5) `GET /etapes-chantier/` sert 19 clés, `exige_hse` en plus
  (`serializers_stage.py::StageModeleSerializer.Meta.fields`, CIQ623) ; le fichier de contrat est inchangé.
  (6) le test devient `test_sans_besoin_ni_bcf_avance_a_materiel_commande` : un chantier sans nomenclature a un besoin
  vide et passe de Signé à Matériel commandé sans bon de commande fournisseur.
  (7) le refus 400 de `planifier-pose` pour `motif_override_acompte` (`views/assistant.py::_corps_planifier`) a pour
  corps `{detail, field: 'motif_override_acompte', code: 'champ_refuse', error}` ; la clé n'est pas à la racine.
- 19/12/2026 — écart connu, NON corrigé au lot 1 : « Matériel commandé sans bon de commande fournisseur envoyé ».
  `_avancer_materiel_commande` (imbriquée dans `views/installation.py`) appelle avec `exiger_couverture=False` et
  avance dès que le bon est un brouillon. Mis en GATED le 19/12 : ACHT1908 / D-CHL5-17 ; RÉPONDU par Reda le 24/12/2026 (ACHT1531, `lot3/DECISIONS-2312.md`) : le passage à « Matériel commandé » exige un bon ENVOYÉ, sauf pour le Directeur.
- 24/12/2026 (lot 3) — quatre attentes du gel recalées par l'ORCHESTRATEUR seul, pour la décision ACHT1531 / D-CHL5-17 ci-dessus (commit c0b22e877c) :
  `RefusHttpTests.test_un_pas_en_avant_puis_recul_permis`, et par `EffetsDesPasTests.setUp` :
  `test_dates_estampillees_au_fil_des_pas`, `test_installe_rejoue_ne_ressort_rien`, `test_reservation_a_la_creation_sortie_a_installe`.
  Le recalage pose seulement l'aide `_bon_envoye()` (le bon envoyé que la règle exige désormais) ; AUCUNE valeur attendue n'est changée
  (`git diff origin/main --stat` : 14 insertions, 1 suppression ; vérifié par deux vérificateurs neufs, tours 2 et 3). `test_regime.py` : aucun changement.
  Les 48 comportements gelés : 0 cassé au contrôle du 24/12 (`lot3/critique/figes-48-tour4.md`). Une session avait retiré l'estampille
  `date_pose_prevue` de « Planifié » (commit e53247c8b5) : la COLONNE est de nouveau écrite au clic (d9a29567d8, ce que le gel lit en base),
  mais elle est marquée comme « jour du clic » et la fiche ne la SERT plus comme date de pose (la date de pose dite vient de l'intervention
  de pose). Ce changement de ce qui est DIT n'a pas de décision nommée de Reda : à lui confirmer (rapport final).
- 24/12/2026 (lot 3) — comportement gelé n° 8 (« un pas à la fois ») changé par décision : D-CHL5-21 (le Directeur saute des étapes par
  « Passer outre ») ; ajoutés en cours de lot, par choix de l'orchestrateur à confirmer par Reda : le RECUL de plusieurs étapes du Directeur
  par la même voie, et le MOTIF écrit obligatoire, journalisé (`regles_etape.py`). Tout autre profil garde le refus.
- 25/12/2026 (lot 4) — gel K10, seule attente recalée par l'orchestrateur sur la branche du lot 4 (commit `7ae8de194a`) : les deux essais
  de réouverture d'un chantier clôturé envoient l'en-tête `X-Taqinor-Passe-Outre: directeur`, par la décision D-CHL5-30 (APOD16, dialogue
  commun du passe-outre). Le message de ce commit cite par erreur D-CHL5-22 : la décision est D-CHL5-30. `test_regime.py` inchangé.
- 25/12/2026 (lot 4) — le motif du passe-outre du Directeur est FACULTATIF et tracé (D-CHL5-72, réponse de Reda du 24/12) : la ligne du
  24/12 ci-dessus (« MOTIF écrit obligatoire ») est remplacée par cette décision.
