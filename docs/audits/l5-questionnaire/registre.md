# Registre des constats — L5 questionnaire client

Gravité : S1 perte de donnée ou chiffre faux · S2 geste courant cassé · S3 gêne · S4 cosmétique.
Statut : ouvert / corrigé (sha) / contre-vérifié ok.

| id | Source | Gravité | Constat (preuve) | Statut |
|---|---|---|---|---|
| R0-1 | recette vrai serveur 08/12 | S1 | Compteur et type de toit du particulier jamais enregistrés : la page envoie `mono/tri` et `villa/hangar/toit_plat`, le serveur n'accepte que `monophase/triphase/inconnu` et `terrasse_beton/tuiles/tole_metal/…` ; réponse 200 `enregistrees: []`, le client croit avoir répondu. DÉJÀ VRAI sur `main` (mêmes listes dans `lib/questionnaire.ts` de `origin/main@5a28fb404`). | corrigé (cd21c411f4) |
| R0-2 | idem | S1 (classe) | Une réponse que le serveur ignore est affichée « enregistrée » : la page ne compare pas ce qu'elle a envoyé à `enregistrees`. | corrigé (3a56ec0203) |
| R0-3 | idem | S2 | Photo non stockée (stockage coupé sur la pile d'essai) : 30 s d'attente, aucun message, puis le récapitulatif dit « Photo ajoutée ». | corrigé (41ed094764) |
| R0-4 | idem | S3 | Lien expiré = même écran que lien inconnu, avec un bouton « Réessayer » inutile. | corrigé (385f69598a) |
| R0-5 | idem | S3 | Facture « 2 mois » : le montant est divisé par deux, pas les kWh tapés à côté. | corrigé (fc46cd7452) |
| R0-6 | idem | S3 | « Pareille » (été) n'est pas retenu à la reprise : l'écran revient. | corrigé (b17bf6c114) |
| R0-7 | captures T1 | S4 | L'accueil annonce un nombre de questions, la barre en compte jusqu'à 15. | corrigé (8fa0827bff) |
| R0-8 | captures T1 | S3 | Titre arabe mal rendu (un mot remonté) : police de titre sans glyphes arabes. | partiel (0ce877ddaa) : cause réelle = glitch WebKit-Windows de la marque `mark` (GPOS) du tanwin avec Noto Sans Arabic, pas la pile ; pile Noto d'abord posée, Chromium OK, WebKit Playwright toujours décalé, Safari réel non vérifié |
| R0-9 | recette vrai serveur | S4 | Journal du lead : une note « section répondue » par écran (7 pour les équipements). Moitié serveur. | corrigé (une note par section et par lien ; test `test_une_seule_note_de_section_quand_la_page_envoie_ecran_par_ecran`, à confirmer par la CI) |

## Recette agricole sur vrai serveur (08/12, pile l5quest, Chromium FR) — preuves : scratchpad `recette-agri/`

| Id | Source | Sév. | Constat | État |
|---|---|---|---|---|
| RA-1 | recette agri | S2 | Écran « plaque de la pompe » : le texte promet « une photo de la plaque » mais la carte photo est absente au premier passage — le serveur ne sert `photo_pompe` que si `mode_pompe` vaut déjà « existante » (`sections_a_servir`), or la page est dessinée avant la réponse. Carte visible seulement après rechargement. | corrigé 4391a6717e, à contre-vérifier |
| RA-2 | recette agri | S2 | Écran plaque sauté par intermittence (2 parcours sur 4) après « je garde ma pompe » : compteur « 8 sur 18 » → « 10 sur 19 », kW / tension / phases jamais demandés. Cause non établie (corrélé à un « Continuer » manuel quand l'avance automatique ne part pas). | corrigé f3ea809e02 (cause = T1B-1), à contre-vérifier |
| RA-3 | recette agri | S4 | Reprise : décimales pré-remplies avec un point (« 10.5 ») alors que la saisie est en virgule. | corrigé 3b52ebd5f3, à contre-vérifier |
| RA-4 | recette agri | S4 | Écran Culture : la surface n'a pas de « Je ne sais pas » (on peut continuer en la laissant vide). | corrigé 5e88be0778, à contre-vérifier |
| RA-5 | recette agri | S4 | Questionnaire déjà terminé rouvert : pas d'écran « déjà reçu », la page rouvre sur le premier écran vide. | ouvert |

Vert : 2 parcours complets (pompe gardée diesel, aucune pompe + « je ne sais pas » partout), chaque réponse écrite
telle quelle sur la fiche, jamais de 0 pour « je ne sais pas » ; reprise au bon écran, réponses pré-sélectionnées,
0 envoi en avançant sans changer ; 0 réponse HTTP non 2xx, 0 erreur console, 0 défilement de côté.
Non vu : pièces jointes photo (stockage absent de la pile), plaque écrite sur la fiche, WebKit, arabe, R0-9 (la pile
n'a pas le correctif).

## Tour 1 — relecteur A (particulier, téléphone, Chromium FR + AR, WebKit FR) — preuves : scratchpad `tour1/A/rapport.md`

Instrument : le faux serveur répondait `enregistrees: [section]` au lieu des colonnes (contrat) → depuis R0-2 chaque
réponse passait pour « non enregistrée ». Corrigé dans la copie qui tourne (08/12) ; copie du dépôt à aligner au
pliage du pro.

| Id | Sév. | Constat | État |
|---|---|---|---|
| T1A-1 | S2 | Modifier depuis le récapitulatif ne revient pas au récapitulatif : le client refait tous les écrans suivants (9 pour « En journée »). | corrigé 2200d48a40, à contre-vérifier |
| T1A-2 | S2 | « Aucun de ceux-là » (équipements) : envoyé au serveur, mais le récapitulatif dit « Pas encore répondu ». | corrigé 698b7ceaea, à contre-vérifier |
| T1A-3 | S2 | Piscine (kW) et voiture électrique (km) : zone de 580 px pour 390 px d'écran, champ de 526 px, unité hors écran ; décalage de 20 px après « Je ne sais pas » ; question coupée en arabe. | corrigé 786b42de6f, à contre-vérifier |
| T1A-4 | S3 | Adresse tapée : disparaît de l'écran et du récapitulatif dès qu'on partage la position ; la ligne « Position » répète le texte du bouton. | corrigé 3900ea1967, à contre-vérifier |
| T1A-5 | S3 | E-mail invalide abandonné sans message : « Merci » s'affiche, rien n'est envoyé. | corrigé 309de3cc07, à contre-vérifier |
| T1A-6 | S3 | Compteur figé sur « 2 sur 10 » pendant 6 écrans quand les 4 équipements sont cochés (suite de R0-7). | corrigé 4bf46beca7, à contre-vérifier |
| T1A-7 | S3 | « Continuer » sans répondre avance partout sans un mot, y compris sur le montant de la facture. | corrigé 9bc9a2411b, à contre-vérifier |
| T1A-8 | S3 | Arabe : flèche retour non retournée ; coordonnées « 7.58980- » (signe derrière) ; S4 : coche en miroir, « Aller au contenu » en français. | corrigé 2fa35f6cdc, à contre-vérifier |
| T1A-9 | S3 | WebKit (Playwright sous Windows) : titres de cartes, bouton, sur-titres, valeurs du récapitulatif sans graisse. Vrai iPhone non vu. | non corrigé — propre au WebKit de Playwright sous Windows (polices variables rendues à la graisse par défaut ; une instance statique tient). Vrai iPhone à voir par Reda avant de toucher aux polices du site |
| T1A-10 | S3 | Paysage 844×390 : ~100 px de contenu ; sur Facture le montant est sous le bouton. | corrigé 08eb34fbf5, à contre-vérifier |
| T1A-11 | S4 | Clavier ouvert : « 1 mois / 2 mois » sous le bouton ; double cadre d'or au focus (été, kWh) ; « Photo ajoutée » pour 2 photos ; coordonnées GPS brutes ; « : on vous aidera » en début de ligne (Statut) ; lien mort : ligne arabe collée au bouton WhatsApp. | corrigé f5c01dc809 + ca33dea2a4, à contre-vérifier |

Verdicts maquette (Chromium FR) : FIDÈLE × 11 (accueil, présence, équipements, chauffe-eau, VE statut, facture,
compteur, toit, statut, batterie, récapitulatif) ; PROCHE × 5 (clim, été, position, photos, fin) ; ÉLOIGNÉ × 2
(piscine, VE km). Parcours minimal : 14 touchers, 1 saisie (K6 tenu). Sans défaut : cibles ≥ 44 px, pas de
défilement de page, 4 tailles de texte, retour arrière garde la réponse, double toucher, photo, GPS refusé, reprise,
aperçu interne, lien mort. Non vu : anglais, WebKit en arabe, vrai iPhone.

## Tour 1 — relecteur B (agricole, téléphone, Chromium FR + AR, WebKit FR) — preuves : scratchpad `tour1/B/rapport.md`

| Id | Sév. | Constat | État |
|---|---|---|---|
| T1B-1 | S2 | Carte à choix unique : « Continuer » apparaît pendant les ~0,7 s avant l'avance automatique ; le toucher fait avancer DEUX fois (plaque sautée 8 fois sur 10 ; 50 sur 50 correct sans ce toucher). Cause de RA-2. Vaut pour les trois parcours. | corrigé f3ea809e02, à contre-vérifier |
| T1B-2 | à vérifier | Diesel changé en « aucune » depuis le récapitulatif : la page n'envoie que l'alimentation. Le serveur efface déjà les valeurs de la pompe (`_remise_a_zero_sans_pompe`, CQST9) — à prouver en recette vrai serveur. | à vérifier |
| T1B-3 | S2 | Source puits / bassin / rivière : compteur « sur le forage », trois écrans « Votre forage », photo du forage quand même posés. | corrigé 8af0224620, à contre-vérifier |
| T1B-4 | S2 | Plaque d'une pompe diesel : tension et phases demandées (sans objet), kW seulement, pas de « Je ne sais pas ». | corrigé d03138bba8, à contre-vérifier |
| T1B-5 | S3 | Total d'étapes qui change (19 → 14 ; 20 pour butane + pompe gardée alors que l'accueil annonce 19). | corrigé f219e9601e, à contre-vérifier |
| T1B-6 | S3 | Coût du carburant : libellé « bouteille ou litre » en diesel ; deux écrans en butane ; récapitulatif sans « / jour » ni unité du prix. | corrigé 94e93926af, à contre-vérifier |
| T1B-7 | S3 | Exemples gris pris pour des réponses ; « 60 » encore affiché à côté de « Je ne sais pas » coché. | corrigé 5dbd6b07ec, à contre-vérifier |
| T1B-8 | S3 | = T1A-1 (corriger depuis le récapitulatif fait retraverser les écrans). | corrigé 2200d48a40, à contre-vérifier |
| T1B-9 | S3 | = T1A-7 (« Continuer » sans répondre). | corrigé 9bc9a2411b, à contre-vérifier |
| T1B-10 | S3 | = T1A-8 (flèche retour en arabe). | corrigé 2fa35f6cdc, à contre-vérifier |
| T1B-11 | S3 | Questions sans objet : HMT qui parle de « la pompe » sans pompe ; photo de plaque et compteur électrique demandés sans pompe / en diesel / en butane. | corrigé 60e1f506a5, à contre-vérifier |
| T1B-12 | S4 | Récapitulatif : « Photos — Pas encore répondu » pour un écran facultatif ; compteur d'eau « Oui » sans suite ; ordre des sur-titres ; « Je ne sais pas » absent (plaque, carburant, surface). | corrigé ca33dea2a4 + 5e88be0778, à contre-vérifier |

Verdicts : FIDÈLE × 5 (alimentation, projet, source, compteur, position), PROCHE pour le reste, aucun ÉLOIGNÉ.
Sans défaut : cibles ≥ 44 px, aucun défilement de côté (page et zones internes), arabe sans français résiduel.
Branche la plus courte : 16 touchers, 0 saisie. Non vu : vrai serveur, anglais, ordinateur, WebKit en arabe.


## Restes du tour 1 (à traiter au tour suivant, avec le pro)
- Récapitulatif agricole, écran Culture : « Culture : Je ne sais pas · Blé » (le « je ne sais pas » de la surface se colle à la culture).
- Carte « Je ne sais pas » de la surface : avance tout de suite, peut sauter la culture non encore tapée.
- Coordonnées GPS : remplacées à l'écran par un observateur dans `ChampGps.astro` ; le vrai correctif est `messagePositionEnregistree` (`src/lib/questionnaire.ts`) + son test.
- En-tête « 2 sur 10 · précision 1 sur 4 » : la barre d'étapes tombe à ~140 px.
- Pompe diesel ou butane gardée : tension et phases plus demandées (choix de lane, à confirmer par Reda).

## Recette vrai serveur n° 2 (08/12 soir, pile l5quest sur le code à jour, Chromium FR) — preuves : scratchpad `recette-pro/`

Vert, fiche lue champ par champ : PRO hôtel basse tension (lead 2479) et PRO usine moyenne tension avec relevé de
3 mois et registres (lead 2480) ; agricole : plaque 10 CV → 7,36 kW, rivière sans questions de forage, butane ;
particulier : 4 équipements, facture de 2 mois écrite à la moitié (été aussi), batterie « les deux », « Aucun de
ceux-là » = 4 faux, e-mail invalide refusé à l'écran et non écrit. R0-9 prouvé : UNE note par section (5 pour 15
écrans). Aucun écran sauté (T1B-1 confirmé en vrai), aucun défilement de côté, aucune erreur.

| Id | Sév. | Constat | État |
|---|---|---|---|
| RP-1 | S2 | Limite du serveur : 20 envois par minute et par lien ; avec une question par écran, un client rapide voit « Trop de tentatives ». | corrigé (60/minute), à confirmer par la CI |
| RP-2 | S2 | Alimentation changée en « aucune » : heures, kW, débit effacés, mais prix et dépense de carburant restaient sur la fiche. | corrigé (`_CARBURANT_POMPE` effacé aussi ; test étendu), à confirmer par la CI |
| RP-3 | à trancher | Source « rivière » : le niveau de l'eau reste demandé (colonne essentielle au devis, D-AGR-4). Gardé. | noté |

Non vu : photos (pas de stockage), cos φ, PV existant en industriel, pompe électrique (tension, phases, dépense).

## Critique adverse du diff serveur (K11, 08/12 soir)

| Id | Sév. | Constat | État |
|---|---|---|---|
| KS-1 | bloquant | Une notification au responsable et à la direction à CHAQUE envoi (7 pour les équipements) : la garde « première réponse » ne couvrait que la note. | corrigé — une cloche par section ; test étendu (135 tests verts en local) |
| KS-2 | S3 | `batterie_souhaitee` apparaissait au panneau d'appel sans texte de question. | corrigé — `CHAMPS_JAMAIS_DEMANDES` |
| KS-3 | S3 | Prix du carburant effacé, sa date restait ; `carburant_litres_mois` survivait à « aucune pompe ». | corrigé, test étendu |

Sans défaut : choix fermés, segments, `prefill_vu`, sociétés, contrat (`check_api_shapes` vert), lecteurs de la note.
Optionnel non traité : limite de débit par IP + jeton (antérieure à la PR), pas de test de la limite à 60.

## Tour 1 — relecteur C (pro) et lane pro (08/12 nuit) — preuves : scratchpad `tour1/C/rapport.md`, `pro/captures/`
Constat central : 33 écrans pour un hôtel, 30 pour une usine ; le calcul n'en demande qu'une quinzaine. Lane pro
pliée à fcc41c8917 : hôtel 13 écrans, usine 13, commerce 12 (vitest + Playwright hôtel et usine), accueil à la
première visite, questions d'usine réservées à l'industrie, contrat qui porte la tension, position par ville, écran
final facultatif (ICE, RC, IF, siège, autre contact, groupe, panneaux existants, cos φ, registres). C-1 à C-22
« corrigé, à contre-vérifier » (relecteur E en cours).

## Contre-vérification — relecteur D (particulier + agricole, Chromium + WebKit, FR + AR) — `tour1/D/`
OK : T1B-1 (120 passages sur 120 sans saut), RA-1, RA-2, T1A-1 à T1A-8, T1A-10, T1A-11, T1B-4 à T1B-7, T1B-11,
T1B-12. PARTIEL : T1B-3 (sur-titre « Votre forage » sur la hauteur — corrigé 592a6165f1), RA-4 (corrigé par la lane
pro, 8965507449). NON VU : RA-3. Aucune régression. K3 tenu (≥ 85 % OK, 0 régression).
Restes S4 notés, non traités : total d'étapes qui se resserre en route (agricole), ligne Position du récapitulatif
en arabe (deux séparateurs), libellés de lecteur d'écran (« forage » pour un puits), flèche retour depuis un écran
ouvert du récapitulatif, interligne arabe / anglais du lien mort.
Relais du site : 30 envois par minute et par adresse → porté à 60 (592a6165f1), comme le serveur.

## Recette vrai serveur n° 3 — pro raccourci (08/12 nuit, code 592a6165f1) — `recette-pro2/`
Vert, fiche lue champ par champ : hôtel basse tension (lead 2504 ; facture de 2 mois écrite à la moitié, pas d'écran
pente sur terrasse béton, écran facultatif : ICE, groupe, panneaux existants écrits), usine moyenne tension (2507 ;
relevé 3 mois, `tension_raccordement` = mt déduit du contrat, registres et cos φ écrits), commerce au plus court
(2508 : 3 champs écrits, rien d'inventé), reprise du particulier avec décimales (« 1200,5 », renvoi identique —
RA-3 prouvé). 0 réponse non 2xx, 0 erreur, compteur jamais au-dessus de son total, une note par section.
Triage des écarts : fonction / RC / IF / siège / autre contact non servis à un lead pro = décision D-CIQ-11 (à
l'acceptation), la page ne dessine que ce qui est servi — pas un défaut ; cos φ servi aux seuls industriels — voulu.
Notés S4 : le montant en DH est encore proposé à une usine tant que sa tension n'est pas connue (elle peut passer) ;
après un passage de basse à moyenne tension, l'ancien montant et la phase restent sur la fiche (le calcul ne lit pas
le montant en moyenne tension). Non vu : notifications (table vide sur la pile), photos.

## Tour 2 — relecteur E, parcours pro raccourci (08/12 nuit) — `tour2/E/rapport.md`
Verdict : un gérant finit (hôtel, usine, boutique : 13 écrans ; FR, AR, ordinateur, WebKit). C-1 à C-23 : 17 OK,
4 partiels (C-7 dépend du serveur, C-14 exemples à 9,6 px, C-15 « usine » introuvable sur un lien commerce, C-23
colonne étroite à l'ordinateur), 1 KO (C-11).
Corrigés et rejoués (`tour2/E2/`) :
- E-1 (S2) écrans regroupés : la seconde question, sous le pli, se sautait d'un « Continuer ». Une carte touchée
  amène la question suivante à l'écran ; « Continuer » montre d'abord une question jamais vue (une fois par écran),
  le second toucher avance. Rejoué sur l'écran kVA + phases.
- C-11 (KO) grille de toiture : deux colonnes égales de 171 px, plus de débordement (`minmax(0, 1fr)`).
- E-4 (S3) règles « section manquante » du serveur alignées sur la page : régime d'équipes exigé d'une usine
  seulement (le moteur lit les heures d'un commerce) ; l'ICE, proposé dans l'écran facultatif, ne rend plus la
  section société manquante. Contrat et test mis à jour. CHOIX À CONFIRMER par Reda (règle du 26/10 modifiée).
- E-6 faute « chambres froids » ; E-9 accord « 1 mois détaillé ».
Laissés (S3/S4, non bloquants) : restaurant, heures demandées deux fois (écran d'activité puis jours) ; contrat
BT → MT depuis le récapitulatif, l'ancien montant reste affiché ; réponses de l'ancienne activité gardées après
changement ; nombres non groupés (« 22000 DH ») ; aides de styles différents dans le facultatif ouvert ; lignes du
facultatif sans chevron ; « usine » ne trouve que « Autre activité » sur un lien commerce.
Non couvert par E : anglais, usine et boutique hors Chromium téléphone FR, 20 activités sur 23, clavier virtuel.

## Recoupe du 08/12 au soir (demande de Reda après essai du lien particulier) — branche `claude/questionnaire-raccourci`
Trois lanes (particulier, agricole, entreprises), pliées ; 541 tests vitest, `npm run check`, build verts. Parcourus
de bout en bout sur téléphone contre le faux serveur, 0 erreur (`tour2/court/`) : particulier FR et AR (6 écrans),
agricole pompe diesel sur forage (10), hôtel (10 + facultatif), usine (8 + facultatif).
Serveur : toiture du particulier manquante seulement sans type de toit. Non rejoué contre un vrai serveur local
(pile démontée) ; WebKit non rejoué ; anglais non vu. Manque préexistant noté : phase du site jamais demandée à un
lead agricole alors que le devis automatique l'exige.
