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
| RA-1 | recette agri | S2 | Écran « plaque de la pompe » : le texte promet « une photo de la plaque » mais la carte photo est absente au premier passage — le serveur ne sert `photo_pompe` que si `mode_pompe` vaut déjà « existante » (`sections_a_servir`), or la page est dessinée avant la réponse. Carte visible seulement après rechargement. | ouvert |
| RA-2 | recette agri | S2 | Écran plaque sauté par intermittence (2 parcours sur 4) après « je garde ma pompe » : compteur « 8 sur 18 » → « 10 sur 19 », kW / tension / phases jamais demandés. Cause non établie (corrélé à un « Continuer » manuel quand l'avance automatique ne part pas). | ouvert |
| RA-3 | recette agri | S4 | Reprise : décimales pré-remplies avec un point (« 10.5 ») alors que la saisie est en virgule. | ouvert |
| RA-4 | recette agri | S4 | Écran Culture : la surface n'a pas de « Je ne sais pas » (on peut continuer en la laissant vide). | ouvert |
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
| T1A-1 | S2 | Modifier depuis le récapitulatif ne revient pas au récapitulatif : le client refait tous les écrans suivants (9 pour « En journée »). | ouvert |
| T1A-2 | S2 | « Aucun de ceux-là » (équipements) : envoyé au serveur, mais le récapitulatif dit « Pas encore répondu ». | ouvert |
| T1A-3 | S2 | Piscine (kW) et voiture électrique (km) : zone de 580 px pour 390 px d'écran, champ de 526 px, unité hors écran ; décalage de 20 px après « Je ne sais pas » ; question coupée en arabe. | ouvert |
| T1A-4 | S3 | Adresse tapée : disparaît de l'écran et du récapitulatif dès qu'on partage la position ; la ligne « Position » répète le texte du bouton. | ouvert |
| T1A-5 | S3 | E-mail invalide abandonné sans message : « Merci » s'affiche, rien n'est envoyé. | ouvert |
| T1A-6 | S3 | Compteur figé sur « 2 sur 10 » pendant 6 écrans quand les 4 équipements sont cochés (suite de R0-7). | ouvert |
| T1A-7 | S3 | « Continuer » sans répondre avance partout sans un mot, y compris sur le montant de la facture. | ouvert |
| T1A-8 | S3 | Arabe : flèche retour non retournée ; coordonnées « 7.58980- » (signe derrière) ; S4 : coche en miroir, « Aller au contenu » en français. | ouvert |
| T1A-9 | S3 | WebKit (Playwright sous Windows) : titres de cartes, bouton, sur-titres, valeurs du récapitulatif sans graisse. Vrai iPhone non vu. | ouvert |
| T1A-10 | S3 | Paysage 844×390 : ~100 px de contenu ; sur Facture le montant est sous le bouton. | ouvert |
| T1A-11 | S4 | Clavier ouvert : « 1 mois / 2 mois » sous le bouton ; double cadre d'or au focus (été, kWh) ; « Photo ajoutée » pour 2 photos ; coordonnées GPS brutes ; « : on vous aidera » en début de ligne (Statut) ; lien mort : ligne arabe collée au bouton WhatsApp. | ouvert |

Verdicts maquette (Chromium FR) : FIDÈLE × 11 (accueil, présence, équipements, chauffe-eau, VE statut, facture,
compteur, toit, statut, batterie, récapitulatif) ; PROCHE × 5 (clim, été, position, photos, fin) ; ÉLOIGNÉ × 2
(piscine, VE km). Parcours minimal : 14 touchers, 1 saisie (K6 tenu). Sans défaut : cibles ≥ 44 px, pas de
défilement de page, 4 tailles de texte, retour arrière garde la réponse, double toucher, photo, GPS refusé, reprise,
aperçu interne, lien mort. Non vu : anglais, WebKit en arabe, vrai iPhone.
