**RC8-1 (liste « Remis au client » de 0 px à 1180×820) : CORRIGÉ par `c3ce58129c`, déjà dans `origin/dev-l5-chantiers-lot3`.** Preuve mesurée : dans un navigateur sans tête, sur une page statique (le balisage rendu par mes tests plus les feuilles `styles/chantiers/*.css`, sans serveur), remesuré sur la tête fusionnée : cas normal, vue de 240 px pour 5 lignes (5 sur 5 visibles) ; cas serré (bandeau de 160 px dans la signature et carte de 70 px en plus), vue de 96 px (2 lignes entières, la liste défile), contre 0 px avant la correction dans ce même cas. **Aucun test du dépôt ne mesure une hauteur** (jsdom ne met pas en page) : le test « rejeu (1) et G1 » de `ReceptionChantier.test.jsx` vérifie seulement que la feuille ne porte plus la règle fautive (`cqh`, `container-type`) et qu'elle porte la nouvelle. Pas rejoué sur la pile avec les données des chantiers 75, 73, 77, 81, 82 : c'est ce qui reste à voir.

Ce qui reste ouvert chez moi au gel du lot 3 (une ligne par point) :

- RC7-3 : pas de « Modifier » sur une réserve ; il faut une route serveur de chantier (texte, `date_echeance`, `responsable`, trace au fil, refus si l'acte est signé) et un droit servi.
- RC7-4 : la fiche s'ouvre sur « Aperçu » ; `frontend/src/pages/installations/InstallationsPage.jsx` ligne 874 doit passer `onglet={searchParams.get('onglet') || undefined}` à `InstallationDetail` (mon lien porte déjà `onglet=jalons`).
- RC7-5 : page qui remonte au téléphone après « Lever » ou « Retirer » ; corrigé par `b17205a1b7` puis `fb427649f4`, jamais vu à l'écran.
- RC8-2 : signature et bouton doré 12 px trop bas sur 75 ; corrigé par `39e6d60d75`, mesuré à y 553 et 661 sur ma page statique, pas sur les données du 75.
- RC7-8 : le fil dit « (Recette) » ; libellé du serveur, et changer l'origine envoyée casserait « Conforme avec réserves ».
- RC7-9 : « M. » absent ; la civilité n'est pas servie.
- Cases « Remis au client » : rendues comme un état lu ; de vraies cases demandent une route qui enregistre la remise.
- E7 : notice et numéros de série absents de la liste ; le serveur ne les sert pas.
- Les libellés des essais en mots du client (`pointsRecette.js`) : une dizaine sont de moi, à relire.
- Chez Reda, non touchés : « Dicter », « Le client est prévenu… », promesse après signature, « Créer maintenant ».
- Méthode : la mesure sur page statique dans un navigateur sans tête est à valider ou à interdire (voir « Tour 8 »).

---

# Lot `reception` — rapport (ACHT1405, branche `lane/l5ch3-reception`, 24/12/2026)

Contrôles, lancés à la fin sur l'état poussé : `npx vitest run src/features/installations/reception src/features/installations/coque` → 5 fichiers, 64 tests passés (26 dans `ReceptionChantier.test.jsx`, 19 au départ) ; `npx eslint` sur `reception/`, `installationsApi.js`, `SignatureClientPanel.jsx`, `SignaturePad.jsx` → sortie vide, code 0 ; `python scripts/check_ownership.py` → OK. `check_forme_code.py` NON lancé (refuse un clone superficiel) ; mes fichiers font 541 et 322 lignes. Aucun navigateur lancé : toute la géométrie reste **à juger à l'écran**.

| Écart | Sort | Commit | Test (dans `ReceptionChantier.test.jsx`) |
|---|---|---|---|
| 3 — page de 880 px | fermé : la page est posée en `fixed` sur la fenêtre, hors de la hauteur du document | cd094ac84b | « écart 3 », prouvé rouge sans la feuille (1 échec sur 20), vert après |
| 1 — colonne de gauche qui défile | fermé : la colonne ne défile plus ; seule la liste des réserves défile si elle déborde, le champ et « Aucune autre réserve » restent visibles | acc1f57839 | « écart 1 » (structure + règles de la feuille) |
| 2 — colonne de droite, note coupée | fermé : la signature et son paragraphe sont hors de la zone qui défile | 862de2a45e | « écart 2 » |
| 4 — en-tête | fermé : « Réception — client, ville », « Tout est enregistré sur la tablette », « N à envoyer » (file hors ligne du terminal, omise à zéro) ; date et équipe au temps B | 4fa0d43be7, e504f302c7 | « écart 4 », « temps B » |
| 5 — réserves | fermé : pastille « en cours », phrase, carte bordée, picto d'état ; levées derrière « N levées » | 9a68d2d7eb | « écart 5 » |
| 6 — « Remis au client » | fermé en forme : trois garanties avec durée, carte « Identifiants de l'application », plus de « Manquant » rouge ; le reste et « Générer le pack de remise » sous « Autres pièces du dossier » | c6b69b32e9 | « écart 6 » |
| 7 — étape 1 sur trois lignes | fermé : états en mots courts, sans retour à la ligne, barre du temps 3 en or | 56f6988424 | « écart 7 » |
| 8 — Photo, Dicter, recette vide | photo et note dictée LUES, bouton « Photo » construit (second passage) ; « Dicter » sans route ; recette vide = donnée semée | e504f302c7 | « temps B » |

Temps B fait sur le contrat `chantier_reception.json` : commit de contrat du lot srv-fiche (6026f6723e) fusionné TEL QUEL dans ma branche (7bdd80febf) pour que le test lise l'exemple ; aucun de ses fichiers modifié. Lu aussi : `client_site.nom` (civilité) dans la zone de signature.

**Second passage (24/12, après le pli des contrats ; `git merge --no-ff origin/dev-l5-chantiers-lot3`, sans conflit)** — contrôles relancés : vitest `reception` 28 passés ; eslint code 0 ; `python scripts/check_api_contract.py` → OK, 2425 appels résolus ; `check_ownership.py` OK.
- ACHT1528, retirer une réserve saisie par erreur : bouton « Retirer » offert SEULEMENT si `peut_retirer_reserve` est vrai (le serveur décide : bureau avant signature, Directeur après, jamais le Technicien) ; une confirmation avec motif court obligatoire (refus dit avec le champ, 200 signes) ; appel de `reserves/<rid>/retirer/` ; la réserve retirée ne compte plus et reste lisible derrière « N retirées » (qui, quand, motif). L'écran n'efface rien. Test « ACHT1528 ».
- ACHT1509, bouton « Photo » : à la place de la photo (80 px) sur une réserve sans photo, et dans la ligne d'ajout (maquette) pour la réserve qu'on saisit ; envoi de la pièce au chantier puis rattachement par `reserves/<rid>/photo/` ; offert à qui a `peut_remplir`. Test « ACHT1509 ».
- La liste des réserves est maintenant celle de la route de la réception quand elle répond (identifiants uniques, clé `intervention`) ; le rattachement « identifiant et texte » du premier passage est retiré, mon signalement à srv-fiche est clos.
- Sous-agents : aucun lancé. Tout ce qui restait touche les trois mêmes fichiers (écran, test, feuille) : un seul morceau, pas de découpe à fichiers disjoints possible.

**Ce qui n'est pas fait, et pourquoi**
- Le retrait répondra 409 « pas encore disponible » tant que le lot srv-terrain n'a pas ajouté les trois champs au modèle (dit par le contrat) : l'écran affiche ce refus tel quel. À voir sur la pile.
- Passe-outre du Directeur après signature : laissé à l'intercepteur commun (aucun code dans l'écran) ; non essayé ici.
- « Dicter » : le contrat dit qu'une note dictée ne se joint pas à une réserve posée sur le chantier (limite du modèle) ; celles des interventions sont lues.
- « Modifier » d'une réserve (maquette) : reste « Lever », aucune route ne modifie une réserve.
- « Créer maintenant » (identifiants) : aucune route n'écrit l'accès à l'application depuis l'écran.
- Durée de garantie des panneaux et de l'onduleur : servie par aucune route → « à renseigner ». Seule la durée de pose est réelle (`garantie_installation_mois` du chantier). Clé à servir par un lot serveur.
- « Numéros de série · 15 sur 15 » et « Notice simple d'utilisation » : aucune source au niveau du chantier, lignes omises.
- « Le client est prévenu quand elle est levée » : omis, aucun envoi n'existe à la levée. La phrase n'est pas dite non plus si une réserve bloquante est ouverte.
- Cause des 60 px du lot 2 non identifiée à la lecture du code ; le `fixed` retire la page du document quelle qu'en soit la cause.

**Lecteurs trouvés** : l'écran n'est lu que par `router/index.jsx`, `routes.meta.js` et le lien de `ChantierGateTimeline.jsx` (aucun texte lu) ; aucune spec `e2e/` ne lit ses textes. Libellés changés : « Retour aux chantiers » → « Retour à la fiche du chantier », « Manquant » / « Prêt » retirés, « À émettre » → « À faire avec le client ». `BandeauChantier` et `Carte` ne sont plus utilisés par cet écran (fichiers non touchés).

**À juger à l'écran (1180×820)** : tout tient sans défilement avec les données de la pile (2 réserves ouvertes, recette vide, 6 pièces) ; plus de bande sous 820 ; anneau marine entier ; quatre temps sur une ligne ; hauteur de la carte de droite ; teinte or de la carte des identifiants et de la pastille ; les fenêtres (émettre, lever, signer) passent bien au-dessus de la page posée en `fixed`.

**Fichiers partagés touchés** : `frontend/src/api/installationsApi.js`, ajout seul en fin de bloc (`getChantierReception`, `retirerReserveChantier`, `joindrePhotoReserveChantier`). `SignatureClientPanel.jsx`, `SignaturePad.jsx`, `pointsRecette.js` : non modifiés.

## Critique adverse (24/12) : ce qui a été repris

- **Bloquant, comportement figé n° 37 (ACHT1428)** : avant l'étape « Installé », le bouton « Faire signer la réception » (et la zone « Signer ici ») reste ACTIF pour le Directeur. La demande d'émission du PV part ; le refus marqué du serveur ouvre le dialogue commun « Passer outre » (rien écrit dans l'écran). La phrase lui dit l'étape en cours et qu'il devra confirmer. Pour tout autre profil : bouton éteint, relié (`aria-describedby`) à la phrase qui nomme l'étape en cours et l'étape « Installé ». Le commentaire devenu faux (« le serveur n'a aucune garde ») est remplacé. Le Directeur est reconnu par la règle commune (`useEstDirecteurSansStore`, même règle que `core/passe_outre.py`), sans nouveau code de droit.
  - Tests : l'ancien « même pour le Directeur » est réécrit (« ACHT1428 — réception trop tôt, Directeur : bouton actif, la demande d'émission part au serveur ») ; ajouté « ACHT1428 — réception trop tôt, Responsable : bouton éteint, la phrase dit l'étape qui manque ».
  - Non vérifié ici : l'ouverture réelle du dialogue « Passer outre » sur le refus du serveur (intercepteur commun, pas de serveur dans cette session) : à rejouer à l'écran.
- **C2** (méthodes et boutons « Retirer » / « Photo », `peut_retirer_reserve` lu) : déjà fait au commit 6578b19b77, revérifié dans le code.
- **C3** (réserve retirée affichée « Ouverte ») : quand la route `reception/` répond, la réserve retirée sort des ouvertes et du compte, se lit sous l'historique (« N retirée(s) ») avec qui, quand et le motif, sans aucun geste (test « ACHT1528 »).
  - **Reste ouvert, côté serveur** : si la route `reception/` ne répond pas, l'écran retombe sur `GET chantiers/<id>/reserves/`, dont le `ReserveSerializer` (`apps/installations/serializers.py:1100-1108`) ne sert NI `retrait` NI `retiree_le`. L'écran ne peut donc pas y reconnaître une réserve retirée : elle s'y afficherait encore « Ouverte ». Aucune clé inventée côté écran ; il faut que le lot serveur ajoute `retrait` à cette liste (ou qu'elle exclue les retirées).

Contrôles de ce tour : `npx vitest run src/features/installations/reception` → 29 tests passés ; `npx eslint src/features/installations/reception src/api/installationsApi.js` → code 0, aucune sortie ; `python scripts/check_api_contract.py` → voir le message de commit.

## Verdict 1 du relecteur neuf (Réception = PROCHE) : ce qui a été repris

Le fichier `lot3/verdicts-1/Reception.md` et les captures n'étaient pas encore sur `origin/dev-l5-chantiers-lot3` au moment de ce tour (vérifié deux fois par `git show`) : le travail suit le résumé reçu. **G6 et G7 ne sont donc pas traités** (contenu inconnu).

Fait, avec test :

- **(1) Hauteur de page** : dans la mise en page tablette, la page fixe est maintenant étirée (`align-self: stretch`), cause prouvée par le relecteur. Test « rejeu (1) et G1 » (lit la règle ; la géométrie reste à juger à l'écran : 0 à 820 attendu).
- **G1 (haute)** : le tiroir « Autres pièces du dossier » est supprimé. Toutes les pièces servies sont dans UNE liste, qui défile seule ; la signature et le bouton doré ne bougent plus. « Générer le pack de remise » reste, sous la liste.
- **(2) « Remis au client »** : une seule liste comme la maquette, et le compte suit les lignes visibles (exemple du test : « 4 sur 6 », quatre cases cochées sous les yeux). Le temps 3 de la barre suit le même compte.
- **G2 (haute)** : quand les DEUX lectures des réserves sont refusées, l'écran n'affirme plus rien : temps 2 « non disponibles » (ni « Fait » ni « en cours »), carte réduite à « Les réserves de ce chantier ne sont pas disponibles pour votre compte », plus de champ d'ajout. Test « rejeu G2 ».
- **G3** : le refus de l'acte (dont celui qui suit « Annuler » du passe-outre) s'affiche en haut de la zone de signature, plus sous le dernier lien.
- **G4** : le lien s'appelle « Ouvrir la fiche du chantier » ; la phrase dit que les essais se saisissent dans l'onglet Jalons. La fiche n'a aucun paramètre d'adresse pour ouvrir un onglet (cherché dans `pages/installations` et `features/installations`) et ses fichiers ne sont pas à ce lot : ouvrir Jalons directement reste à faire côté fiche.
- **G5** : « Aucune autre réserve » marque la colonne de droite (anneau) et la phrase devient « Aucune autre réserve : la suite est à droite… ». Test « rejeu G5 ».
- **(3) date de l'en-tête** : étiquetée « pose le … » (c'est la date de pose servie ; la date prévue de réception n'est pas servie).

Gardé, avec la raison :

- **« Lever » et « Retirer » au lieu de « Modifier »** : « Retirer » = ACHT1528 (décision de Reda, nuit du 23 au 24/12) ; « Lever » est le geste existant ; aucune route ne modifie une réserve.
- **« Ajouter » au lieu de « Dicter »** : aucune route pour la note dictée depuis cet écran (la note dictée servie se LIT).
- **« Créer maintenant »** : pas de bouton, aucune route ne crée l'accès à l'application (pas de bouton mort).
- **Note sous le bouton doré** : la maquette dit « le client reçoit son dossier par WhatsApp, ses garanties démarrent, le solde est à facturer ». L'écran dit seulement ce qu'il sait vrai (le PV est figé et rangé, puis le reste à régler servi) : l'envoi WhatsApp automatique et le démarrage des garanties à la signature ne sont pas vérifiés ici. À trancher par Reda si la phrase de la maquette doit être reprise.

Côté serveur, dit sans corriger : durées de garantie panneaux et onduleur (« à renseigner »), date prévue de réception, notice, numéros de série non servis ; aucune route pour l'accès à l'application, la modification d'une réserve, la note dictée ; `GET chantiers/<id>/reserves/` ne dit pas qu'une réserve est retirée.

Sous-agents : aucun lancé, tout ce tour tient dans les trois mêmes fichiers (écran, feuille, test), que deux agents ne peuvent pas se partager.

Contrôles de ce tour : `npx vitest run src/features/installations/reception` → 32 tests passés ; `npx eslint src/features/installations/reception` → code 0 ; `node --test src/styles/chantiers/jetons-v2.test.mjs` → 5 passés, 0 échec. Aucun navigateur : hauteur, défilement et place du refus sont à rejouer à l'écran.

## Quatre jumeaux de l'onglet Contrats (vérificateur)

Corrigés dans `ReceptionChantier.jsx` et son test seulement (plus une ligne de mise en forme dans `71-reception.css` pour la liste d'avertissements), un commit par point :

1. **Client opposé (D-ACTR-12, jumeau d'ACTR47)**, commit 91928ff182 : le dialogue WhatsApp du PV affiche « Ce client a demandé à ne plus être contacté : n'envoyez que ce document contractuel. » quand le serveur sert `client_oppose`. L'envoi reste possible, jamais automatique. Test « D-ACTR-12 — envoi WhatsApp du PV… ».
2. **Numéro et durée servis (jumeau d'ACTR46)**, commit ffc085049b : plus de « 30 jours » écrit dans l'écran. Le numéro (`phone`) et la durée (`duree_jours`) viennent de la réponse ; une clé absente est tue. Test « ACTR46 — dialogue WhatsApp du PV… ».
3. **`avertissements_geste` à l'émission**, commit d6a0aa8721 : les phrases du serveur s'affichent dans la zone de signature et y restent. Test « émission du PV avec `avertissements_geste`… ». (L'écran n'avait pas de toast vert : il jetait simplement la réponse.)
4. **« Annuler » du passe-outre** : un refus encore marqué franchissable n'est plus affiché (règle commune `estRefusFranchissable`, comme l'onglet Contrats), sur l'émission et sur tous les gestes de l'écran ; un refus non marqué reste affiché. Test « ACHT1428 — Directeur qui annule le passe-outre… ».

**À savoir, côté serveur** : sur `dev-l5-chantiers-lot3` (cherché dans `apps/documents/views_contrats.py` et `services*.py`), la route WhatsApp de l'acte ne sert NI `client_oppose`, NI `phone`, NI `duree_jours`, et l'émission ne sert pas `avertissements_geste` ; ces clés n'existent que sur `origin/dev-l5-chantiers-lot4`. Tant que le lot 4 n'est pas plié : aucun avertissement d'opposition, aucun numéro et AUCUNE durée ne s'affichent (rien d'inventé). Les points 1 à 3 ne prennent effet qu'avec ce serveur.

**Garde rouge qui n'est pas de ce lot** : `node --test src/styles/chantiers/jetons-v2.test.mjs` → 4 passés, 1 échec (« tout jeton --ch-* est déclaré sous .chantiers-v2 ») : `60-jetons-v2.css` pose `--ch-fond` sous `body:has(.chantiers-v2.ch-coque)` (commit caca9d1019, arrivé par la fusion de la branche d'intégration). Fichier hors de mon lot : non touché.

Contrôles : `npx vitest run src/features/installations/reception` → 36 tests passés ; `npx eslint src/features/installations/reception` → code 0. Rien vu à l'écran.

## Correction : les points WhatsApp (1) et (2) passent au lot 4

La garde `python scripts/check_api_shapes.py` était rouge sur le pli du lot 3 : la route WhatsApp de l'acte n'y sert ni `client_oppose` ni `duree_jours`. Deux branches, sans rebase ni push forcé :

- **`lane/l5ch3-reception`, tête 73a326fb80** : les commits des points (1) client opposé (91928ff182) et (2) numéro et durée servis (ffc085049b) sont annulés par `git revert`. Les points (3) avertissement d'émission affiché et (4) « Annuler » du passe-outre sont gardés. Conséquence : sur le lot 3, le dialogue WhatsApp du PV redit « pendant 30 jours » en dur et n'avertit pas pour un client opposé, comme avant ce tour. Contrôles : `check_api_shapes.py` → OK, aucun mock ne contredit le serveur ; vitest réception → 34 passés ; eslint → code 0.
- **`lane/l5ch4-reception-whatsapp`, tête e20f7c6c80** : créée depuis `origin/dev-l5-chantiers-lot4`, fusion (`--no-ff`, sans conflit) de `lane/l5ch3-reception` d'avant le revert (69381cf0c9), donc avec les quatre points. Les deux tests WhatsApp lisent l'exemple du contrat (`acte_contractuel.json`, `exemple_whatsapp`) au lieu d'une réponse écrite à la main. Contrôles sur cette branche : `check_api_shapes.py` → OK ; vitest réception → 36 passés ; eslint → code 0.

À savoir : la fusion apporte au lot 4 tout le travail du lot 3 présent sur ma branche, pas seulement les deux commits (les rejouer seuls aurait buté sur un écran Réception différent). Le point (3) lit `avertissements_geste`, servi seulement au lot 4 : sur le lot 3 il ne montre rien, sans rien inventer.

## Verdict 2 du relecteur neuf (Réception = PROCHE) : ce qui a été repris

Lu en entier : `lot3/verdicts-2/Reception.md`. Tout tient dans les trois mêmes fichiers (écran, feuille, test) : aucun sous-agent lancé, deux agents ne peuvent pas se les partager.

Fait, avec un test qui rend l'écran :

- **G3 (majeur)** : chantier à « Réceptionné » ou au-delà sans PV signé → mention « Chantier marqué réceptionné sans procès-verbal signé (étape « … »). » suivie de ce que fera le bouton (préparer le PV puis le faire signer, ou ouvrir la signature du PV déjà préparé) ; le temps 4 dit « Réceptionné sans PV ». Test « tour 2 G3 ».
- **G5** : le dialogue « Faire signer la réception · 1 sur 2 » annonce, avant « Continuer », l'absence d'essai saisi, les réserves ouvertes et les pièces manquantes. Quand le PV est déjà émis, un dialogue « Avant de faire signer » dit la même chose avant d'ouvrir la signature ; sans rien à rappeler, la signature s'ouvre directement. Test « tour 2 G5 ».
- **G7** : UNE lecture, celle des pièces servies par le pack (les garanties sont une pièce, lue en trois lignes), comme l'onglet Jalons. En plus, une pièce que le serveur dit « Non concerné » n'est plus comptée comme remise : elle se lit sans coche (« non concerné ») et sort du compte. Test « tour 2 G7 ». **L'autre lecture** est celle de l'onglet Jalons de la fiche (`pages/installations/ChantierGateTimeline.jsx:1031`, lot fiche) : elle compte encore « Non concerné » comme remis (sur le 75 : 1/6 là-bas, 0 sur 5 ici). À aligner là-bas, ou mieux côté serveur (`services.assemble_handover_pieces` sert `present: true` pour un dossier 82-21 non concerné).
- **E11, G6** : seule la zone des lignes défile, avec une ombre en bas tant qu'il reste des lignes, et elle est atteignable au clavier ; « Générer le pack de remise » est sorti du défilement et reste visible sous la liste. Test « rejeu (1) et G1 » mis à jour.
- **E6** : lignes de 48 px. **E8** : « manque · facultatif » devient « facultatif » (plus de texte coupé). **E14 (taille)** : note sous le bouton en 14 px.
- **G8, G10** : sans réserve notée, le temps 2 dit « aucune notée » et n'est plus « Fait » d'office ; « Aucune autre réserve » le passe à « Fait · aucune » et le temps en cours devient la suite (documents ou signature), plus le temps 1. Test « tour 2 G10/G8 ».
- **G6 du tour 1** : pour le Directeur, la phrase d'avant « Installé » n'est plus un pavé rouge (c'est une note, le bouton est actif).
- **G7 du tour 1** : « Brouillon — le PDF porte la mention PROJET » devient « Le procès-verbal n'est pas encore prêt à signer : le bureau le prépare. »

Dit sans corriger (pas à ce lot, ou pas de route) :

- **G1 et G2 (majeurs)** : l'aperçu du PV est le PDF rendu par le SERVEUR (`documentsApi.pdfActe`), l'écran ne fait que le télécharger. L'encadré RÉSERVES vide, la phrase « signature sans case cochée = réception sans réserve » et l'échéancier contradictoire sont donc à corriger dans le moteur des actes (`apps/documents`).
- **G4, E4, E5** : pas de « Modifier » ni de « Dicter » : aucune route ne modifie une réserve de chantier (seules `retirer/` et `photo/` existent dans `apps/installations/urls.py`) ni n'enregistre une note dictée ici. « Lever » et « Retirer » gardés.
- **E10** : pas de « Créer maintenant », aucune route ne crée l'accès à l'application. **E9** : cases non cliquables, aucune route ne garde une coche « remis ». **E7** : notice et numéros de série non servis par le pack.
- **G9** : arriver sur l'onglet Jalons demande un paramètre d'adresse dans la fiche (lot fiche).
- **E16** : « 1 onduleur » vient du résumé du matériel servi par la fiche, repris tel quel ; la date de réception prévue n'est pas servie.
- **G11** : le journal range la réserve ajoutée sous « (Recette) » : libellé du serveur.
- **E3, E14 (texte)** : gardés, la maquette y affirme un envoi au client et un démarrage des garanties non vérifiés ; à trancher par Reda.
- **G12** (« sur la tablette » affiché aussi sur ordinateur), **E12, E13** (positions) : non traités ; les positions bougent avec les lignes de 48 px, à remesurer.

Contrôles : `npx vitest run src/features/installations/reception` → 38 tests passés ; `npx eslint src/features/installations/reception` → code 0 ; `node --test src/styles/chantiers/jetons-v2.test.mjs` → 5 passés, 0 échec ; `python scripts/check_api_shapes.py` → OK. Rien vu à l'écran : ombre de défilement, hauteurs et place du bouton du pack sont à rejouer.

## Branche du lot 4 repliable : les deux têtes

- **`lane/l5ch4-reception-whatsapp`, tête 18bb5ffc9d** : fusion (`--no-ff`, sans rebase ni push forcé) de `origin/dev-l5-chantiers-lot4`. Le conflit de `ReceptionChantier.test.jsx` est résolu en gardant les deux séries de tests. Piège rencontré : la fusion rejouait dans l'écran les annulations faites au lot 3, donc l'avertissement « client opposé » et le numéro et la durée servis avaient disparu du code sans conflit ; ils sont reposés à la main dans ce commit de fusion. Contrôles sur cette branche : vitest réception → 36 passés ; eslint → code 0 ; `check_api_shapes.py` → OK. Les reprises du verdict 2 (eb88d32550) n'y sont pas encore : elles n'étaient pas dans `dev-l5-chantiers-lot4` au moment de la fusion.
- **`lane/l5ch3-reception`** : code à eb88d32550 (reprises du verdict 2, 38 tests passés) ; la tête de la branche est le commit de ce paragraphe de rapport.

À surveiller au prochain pli du lot 3 dans le lot 4 : si la fusion repasse par les annulations, revérifier que `client_oppose` et `duree_jours` sont toujours lus dans `ReceptionChantier.jsx` (les deux tests WhatsApp le disent : ils échouent sinon).

## Jugement à l'aveugle : ACHT1507 et ACHT1509 complétées

Texte des deux tâches relu dans `docs/plans/PLAN_AUDIT_CHANTIERS.md` (lignes 737 et 739), clause par clause.

- **ACHT1507, clause « absentes, à renseigner »** : quand la route de la réception répond sans date de pose ou sans équipe, l'en-tête dit « pose : à renseigner » et « équipe : à renseigner » au lieu de les retirer en silence. Le test qui figeait l'omission est changé (« pose le mercredi 23 déc. · équipe : à renseigner »), un cas sans date ni équipe est ajouté. Seule exception, dite par un test à part : quand la route est REFUSÉE (profil qui ne la lit pas), l'en-tête n'affirme rien, ni valeur ni « à renseigner », puisque l'écran ne sait pas.
- **ACHT1509, le mémo se consulte** : une réserve qui a une note dictée montre sa transcription quand elle existe ET un lecteur audio sur `memo.url` (écoute possible même sans texte). Une réserve sans photo ni mémo n'affiche aucun emplacement vide. Le bouton d'ajout dit « Ajouter une photo » (il n'apparaît que pour qui peut remplir).
- Non vérifié ici : la lecture réelle du son (jsdom ne joue pas l'audio ; l'adresse servie doit accepter la session du navigateur) et la tenue du lecteur dans la carte de 108 px : à rejouer à l'écran.

Contrôles : `npx vitest run src/features/installations/reception` → 39 tests passés ; `npx eslint src/features/installations/reception` → code 0 ; garde des jetons → 5 passés ; `check_api_shapes.py` → OK.

## Verdict 3 du relecteur neuf (Réception = PROCHE) : ce qui a été repris

**Le fichier `lot3/verdicts-3/Reception.md` n'est pas encore sur `origin/dev-l5-chantiers-lot3`** (vérifié après deux `git fetch`). La reprise UN PAR UN des 25 points du tour 2 (5 réglés, 4 partiels, 16 non faits) n'est donc PAS faite dans ce tour : elle attend ce fichier. Ce tour traite les points nommés dans le message.

À noter pour lire ce verdict : la tête jugée (efd8759f37) contient les reprises du verdict 2 (eb88d32550), mais pas le commit 77d4fcb17b (« à renseigner », note dictée écoutable), poussé après.

- **M2 (majeur), fait** : sous 480 px, la carte de réserve passe en colonne : photo, texte sur toute la largeur, boutons « Lever » et « Retirer » dessous. Test « tour 3 M2/Y4 » (lit la règle).
- **Y2, fait au commit 77d4fcb17b** (après la tête jugée) : date ou équipe absente → « pose : à renseigner », « équipe : à renseigner ».
- **Y3, fait** : seules les pièces OBLIGATOIRES comptent (en-tête de la liste, temps 3, rappel du dialogue de signature : « N pièce(s) obligatoire(s) du dossier manque(nt) encore »). Les facultatives sont dites à part, sous la liste : « En plus, hors compte : X pièce(s) facultative(s) remise(s) sur Y. » Conséquence assumée : l'onglet Jalons de la fiche (lot fiche) compte encore toutes les pièces ; les deux chiffres diffèrent tant qu'il n'est pas aligné.
- **Y4, fait** : sous 767 px l'en-tête se replie au lieu de couper la date et l'équipe.
- **Y5, fait** : la carte « Identifiants de l'application » est sortie de la zone qui défile, elle reste visible sous la liste (comme « Générer le pack de remise »).
- **Forme, signature et bouton doré 48 px trop haut : non fait.** La colonne de droite porte plus de lignes que la maquette sous la signature (aperçu du PV, envoi WhatsApp, reste à régler servi) : les retirer casserait des gestes jugés bons. À trancher : garder ces liens ou suivre la position de la maquette.
- **M1 et frise des paiements** : au serveur (moteur des actes), rien à faire dans l'écran.

Limite de preuve : aucun rendu réel à 390 px (ni navigateur ni pile dans cette session ; jsdom ne mesure pas). Les tests lisent les règles de la feuille ; la largeur du texte et la place des boutons sont à rejouer à 390 px.

Contrôles : `npx vitest run src/features/installations/reception` → 40 tests passés ; `npx eslint src/features/installations/reception` → code 0 ; garde des jetons → 0 échec.

## Tour 4 : reprises, et table des 25 points du tour 2

**Le fichier `lot3/verdicts-4/Reception.md` n'est pas encore sur `origin/dev-l5-chantiers-lot3`** (vérifié après `git fetch`) : ce tour suit le message reçu et `verdicts-3/Reception.md`, lu en entier. RC4-7 (« liste coupée ») n'est donc traité que par ce que j'en devine (voir E11). Le commit de ce tour est celui qui porte ce paragraphe, noté « T4 » ci-dessous.

Aucun sous-agent : tout tient dans les trois mêmes fichiers (écran, feuille, test).

### Points du tour 4

| point | sort | détail |
|---|---|---|
| RC4-3 réserve sans délai ni responsable | PARTIEL, T4 | À l'ajout : dès qu'une réserve est tapée, deux champs « Responsable » et « À lever avant le » partent au serveur (`date_echeance`, `responsable`, acceptés par `POST chantiers/<id>/reserves/`). À l'édition : NON, aucune route ne modifie une réserve de chantier (`apps/installations/urls.py` n'a que `retirer/` et `photo/`) : il faut une route serveur. |
| RC4-4 « Tout est enregistré » après un échec | FAIT, T4 | Geste sans réponse du serveur : l'en-tête dit « Le dernier geste n'est pas enregistré » avec « Réessayer » (rejoue le même geste) ; hors ligne : « Hors ligne : rien ne part pour l'instant ». Test « tour 4 RC4-4 ». |
| RC4-6 « 0 sur 3 » pour 5 lignes | FAIT, T4 | Le compte suit les LIGNES obligatoires visibles (les garanties font trois lignes) ; facultatives et « non concerné » restent hors compte, dits à part. |
| RC4-7 liste coupée | À REVOIR | Sans le fichier, traité par : texte « Garantie non renseignée » sur deux lignes, carte Identifiants et liens du PV hors du défilement. À rejouer. |
| RC4-9 la fiche n'ouvre pas Jalons | OUVERT | La fiche n'a aucun paramètre d'adresse pour ouvrir un onglet (recherché de nouveau dans `pages/installations` et `features/installations`) ; fichiers du lot fiche. |
| RC4-10 « à droite » faux à 390 | FAIT, T4 | « Passez aux documents remis. » et « la suite, ce sont les documents remis, puis la signature. » |
| RC4-11 mots coupés | FAIT, T4 | « facultatif », « non concerné » en entier sous 480 px ; « Garantie non renseignée : … » en entier à toutes les tailles ; champ « Ajouter une réserve » (texte d'aide raccourci). |
| RC4-12 cartes d'environ 300 px à 390 | FAIT, T4 | Vignette de 56 px à gauche, texte à côté sur le reste de la ligne, boutons côte à côte dessous. Hauteur réelle à mesurer. |
| Bloc signature 48 px trop haut | FAIT, T4 | « Aperçu du procès-verbal » et l'envoi WhatsApp sont rangés avec les documents (sous la liste) : le bloc de signature ne porte plus que la zone, le bouton doré et la note, comme la maquette. Position à mesurer. |
| RC4-1, RC4-2 | serveur | Frise du PV, délai de levée imprimé. |
| RC4-5, RC4-8, RC4-13, « Dicter », « Le client est prévenu… » | laissés | Décision de Reda. |

### Les 25 points du tour 2

| point | sort | commit ou raison |
|---|---|---|
| E3 texte sous « Réserves » | LAISSÉ | Décision de Reda (« Le client est prévenu… » : aucun envoi au client à la levée). |
| E4 « Lever / Retirer » au lieu de « Modifier » | OUVERT | « Retirer » = ACHT1528 (6578b19b77). « Modifier » demande une route serveur qui n'existe pas. |
| E5 « Ajouter » au lieu de « Dicter » | LAISSÉ | Décision de Reda ; aucune route de dictée ici. |
| E6 lignes de 44 px | FAIT | eb88d32550 (48 px). |
| E7 notice, numéros de série | OUVERT | Le pack ne les sert pas (`services.assemble_handover_pieces`) : serveur. |
| E8 statut coupé | FAIT | eb88d32550 (1180, 1440) puis T4 (390). |
| E9 cases dessinées | LAISSÉ | Décision de Reda (RC4-5) ; aucune route ne garde une coche. |
| E10 « Créer maintenant » | LAISSÉ | Décision de Reda (RC4-8) ; aucune route. |
| E11 liste défilante sans indice | FAIT | eb88d32550 (ombre, bouton du pack visible), 8b0f04c5a5 (carte Identifiants hors défilement). |
| E12 zone de signature trop haute | FAIT | T4 (liens du PV rangés avec les documents). |
| E13 bouton doré trop haut | FAIT | T4, même cause. |
| E14 note sous le bouton | PARTIEL | Taille 14 px : eb88d32550. Texte : laissé, décision de Reda (RC4-13). |
| E16 « 1 onduleur », « pose le » | OUVERT | « 1 onduleur » vient du résumé du matériel servi par la fiche, repris tel quel (le couper ici serait deviner sa forme). « pose le » est gardé exprès : c'est la date de POSE, la date de réception n'est pas servie. |
| G1 le PV n'imprime pas les réserves | serveur | Dit RÉGLÉ au tour 4 (M1). |
| G2 montants contradictoires sur le PV | serveur | RC4-1. |
| G3 76 et 77 à réceptionner | FAIT | eb88d32550. |
| G4 réserve sans responsable ni date | PARTIEL | T4 à l'ajout ; édition : route serveur manquante. |
| G5 fenêtre de signature muette | FAIT | eb88d32550. |
| G6 « Générer le pack » caché | FAIT | eb88d32550. |
| G7 compteur des documents | FAIT | eb88d32550 (« non concerné »), 8b0f04c5a5 (facultatifs hors compte), T4 (lignes visibles). |
| G8 deux blocs allumés | PARTIEL | eb88d32550 (un seul bloc). L'étape 2 reste « N ouvertes » tant que des réserves sont ouvertes : c'est vrai, gardé. Barre de l'étape 3 : non reprise. |
| G9 la fiche n'ouvre pas Jalons | OUVERT | Lot fiche (RC4-9). |
| G10 « Fait · aucune » en vert | FAIT | eb88d32550. |
| G11 « (Recette) » dans le fil | OUVERT | Libellé du journal, serveur. À noter : l'écran envoie `origine: 'recette'` à l'ajout ; je n'ai pas changé cette valeur sans savoir lesquelles le serveur accepte. |
| G12 « sur la tablette » sur un ordinateur | FAIT | T4 : les mots « sur la tablette » ne s'affichent que sur un écran tactile. |

Compte : 13 FAIT, 3 PARTIEL, 5 OUVERT (4 hors de mes fichiers ou sans route, 1 non repris), 4 LAISSÉ sur décision de Reda ; G1 et G2 au serveur.

Aussi changé à ce tour (Y2 du tour 3) : quand la lecture de la réception est refusée au profil, l'en-tête dit « pose et équipe : non disponibles » au lieu de ne rien dire.

Contrôles : `npx vitest run src/features/installations/reception` → 43 tests passés ; `npx eslint src/features/installations/reception` → code 0 ; garde des jetons → 5 passés ; `check_api_shapes.py` → OK ; `check_api_contract.py` → OK (2427 appels). Rien vu à l'écran : positions, hauteurs à 390 px et place de la liste sont à rejouer.

## Tour 5 : reprises

**`lot3/verdicts-5/Reception.md` n'est pas sur `origin/dev-l5-chantiers-lot3`** (vérifié après `git fetch` et fusion ; `verdicts-4/` y est, lu en entier). Ce tour suit donc le message reçu : RC5-9 à RC5-17 sont traités d'après leur résumé d'une ligne, sans leurs mesures. À relire contre le fichier quand il sera poussé.

Deux commits et non un par point : RC5-1 seul (83814b2b9b), puis tout le reste ensemble (le commit qui porte ce paragraphe), parce que les points se croisent dans les mêmes lignes de la feuille et de l'écran. Aucun sous-agent, même raison (trois fichiers).

| point | sort | détail |
|---|---|---|
| RC5-1 « Lever » et « Retirer » muets | FAIT, 83814b2b9b | La réserve change d'état AVANT la réponse du serveur, avec « Réserve levée. » ou « Réserve retirée. » ; refus : elle revient et la phrase du serveur se lit. Deux tests (serveur qui ne répond pas encore, puis qui refuse). |
| RC5-2 champs sans cadre, sous « Ajouter » | FAIT | Cause du cadre absent : une règle plus bas dans la feuille (`.ch-reception__ajout input`, sans bordure) gagnait. Les deux champs sont maintenant AVANT les boutons : texte sur toute la ligne, précisions dessous, boutons à droite. |
| RC5-3 pas de « Modifier » | BLOQUÉ, serveur | Aucune route ne modifie une réserve de chantier. Il faut par exemple `PATCH chantiers/<pk>/reserves/<rid>/` acceptant `description`, `date_echeance`, `responsable` (mêmes clés que l'ajout, `views/installation.py` ligne 1789), avec son contrat. Dès qu'elle existe, « Modifier » se pose en un commit. |
| RC5-4 liste coupée en pleine ligne | FAIT, à voir à l'écran | La vue qui défile s'arrête sur un multiple de 48 px (hauteur d'une ligne) : `max-height: round(down, 100cqh, 48px)`. Sans navigateur ici, c'est la reprise la moins sûre du tour. |
| RC5-5 la fiche s'ouvre sur « Aperçu » | BLOQUÉ, lot fiche | La fiche ne lit aucun paramètre d'adresse pour choisir son onglet (recherché dans `pages/installations` et `features/installations`). Il faut qu'elle en lise un ; le lien de cet écran le portera aussitôt. |
| RC5-8, RC5-6 le PV affirme ce qui n'est pas enregistré | serveur, à router | Trois endroits, tous dans `backend/django_core/apps/documents/contrats/` : `textes.py` ligne 324 (« …notices et les fiches techniques sont remises au Client ce jour »), `textes.py` ligne 441 (« J'ai **reçu les notices et les fiches techniques** de mon… »), `rendu/libelles.py` ligne 164 (« Les travaux sont terminés et votre installation fonctionne. »), à côté de `rendu/libelles.py` ligne 91 (`'date_a_porter': 'Date à porter'`). |
| Cases « Remis au client » inertes | BLOQUÉ, serveur | Aucune route ne garde une coche de remise : les pièces viennent de `services.assemble_handover_pieces` (clé `present`, calculée). Pour de vraies cases il faut une route qui enregistre « remis au client » par pièce et la serve ; je n'invente pas la clé. |
| Étape 3 coupée, barre grise | FAIT | Libellé court de la maquette (« 0 sur 4 · 4 manquent », sans « En cours · ») ; quand le temps 3 est courant, la part non remise de la barre est bleu nuit. |
| « Ajouter une photo » déborde à 390 | FAIT | Sous 480 px la place de la photo ne montre que son pictogramme (le nom reste lu par le lecteur d'écran). |
| « Ajouter » seul sur sa ligne | FAIT | Sous 480 px « Photo » devient un pictogramme de 48 px : champ, photo et « Ajouter » tiennent sur une ligne. |
| Coche au bord | FAIT | Sous 480 px l'état d'enregistrement passe sur sa ligne, aligné sous le titre. |
| Point orphelin côté technicien | FAIT | « Version sans montant » et les liens sont séparés par un espace, plus par un point. |
| « (Recette) » au journal | GARDÉ, raison dans le code | Le serveur accepte `origine: 'reception'`, mais `services.recette_a_reserve_ouverte` exige une réserve d'origine `recette` pour « Conforme avec réserves » : changer la valeur ici casserait cette règle. À changer côté serveur (libellé ou règle). |
| « Signer ici » 7 à 8 px trop bas | FAIT, à mesurer | Remonté de 8 px. |
| Rayon 11 au lieu de 12 | FAIT | Boutons de cet écran à 12 px (le jeton commun reste à 11, pas mon fichier). |
| « M. » et amorce du champ | PARTIEL | Amorce : je remets « Ajouter une réserve : ce qui reste à faire » ? Non fait : elle était coupée à 390 (RC4-11), les deux demandes se contredisent sans le fichier. « M. » : la civilité n'est pas servie (`client_site.nom` seul) ; l'inventer serait deviner. |
| E4, E16 | GARDÉS | Raison écrite dans le code, près de chaque choix. |
| RC4-3 | PARTIEL | Ajout fait et encadré ; édition = RC5-3. |
| RC4-7, RC4-11, RC4-12 | FAIT, à voir | RC5-4 ; photo et bouton en pictogramme à 390. |
| RC5-7, 18, 19, 20, 21 | non touchés | Attendent Reda. |

Des 10 non faits du tour 2 : E12, E13, G12 étaient déjà repris au tour 4 (commit f94535cbff, dans la tête jugée : si le relecteur les voit encore non faits, dites-moi la mesure) ; E4, E16 gardés ; E3, E5, E10 attendent Reda ; E7 (notice, numéros de série), E9 (cases), G2, G9, G11 demandent le serveur ou la fiche, détail ci-dessus.

Contrôles : vitest → 46 passés ; eslint → 0 ; jetons → 5 passés ; `check_api_shapes.py`, `check_frontend_errors.py`, `check_garde_contact.py`, `check_liste_page1.py`, `check_api_contract.py` → OK. **`check_tests_source_regex.py` → ROUGE, pas de mon fait** : il rougit aussi sans mes changements, sur `apps/documents/tests/test_contrats_rendu.py::ReservesDuPvDeReceptionHtmlTests.test_avertissement_et_encadre_disent_la_meme_somme_avec_un_avoir` (arrivé par la fusion de `dev-l5-chantiers-lot3`).

### Garde PACT159 (après le tour 5)

`scripts.tests.test_check_choices_declares` rougissait sur mon commentaire en prose. Tranché par la source déclarée : l'origine envoyée à l'ajout d'une réserve vient d'une liste marquée `// source-choix: installations.Reserve.origine`, vérifiée par la garde ; le commentaire ne promet plus rien. Pas de test « Conforme avec réserves » : c'est une règle du serveur, que je ne peux pas exécuter d'ici. Contrôles après fusion de `origin/dev-l5-chantiers-lot3` : cette garde → OK (35 tests) ; vitest → 46 passés ; eslint → 0 ; `check_api_shapes`, `check_frontend_errors`, `check_garde_contact`, `check_liste_page1`, `check_tests_source_regex` → tous à 0. `verdicts-5/Reception.md` est arrivé avec cette fusion : pas encore relu contre mes reprises du tour 5.

## Tour 6 : une ligne par point

`lot3/verdicts-6/Reception.md` n'est pas encore sur `origin/dev-l5-chantiers-lot3` (vérifié après fusion) : ce tour suit le message reçu. Un seul commit pour le tour (« T6 », celui qui porte ce paragraphe) : les points touchent les mêmes lignes des trois mêmes fichiers. Aucun sous-agent, même raison.

| point | sort | preuve ou raison |
|---|---|---|
| RC6-2 « Modifier » une réserve | PAS FAIT | La route `modifier-reserve` existe mais ne sert pas ce cas. Elle est sur une INTERVENTION (`views/intervention.py` ligne 1863) et cherche la réserve dans `interv.reserves` (`views/intervention_liens.py` ligne 215) : une réserve ajoutée depuis la Réception est rattachée au CHANTIER, sans intervention, donc elle répondrait « Réserve inconnue ». Elle n'accepte que `description` et `assignee` : ni `date_echeance` ni `responsable`, qui sont justement ce qu'on veut corriger. Il faut une route de chantier (`chantiers/<pk>/reserves/<rid>/`, clés de l'ajout). Je n'ai pas posé un « Modifier » qui ne marcherait que sur certaines réserves et ne corrigerait pas la date. |
| RC6-3 fiche ouverte sur « Aperçu » | PARTIEL, T6 | Mon lien porte maintenant `?id=…&onglet=jalons` (test « sans essai saisi »). `InstallationDetail` accepte déjà une propriété `onglet` (ligne 228), mais `pages/installations/InstallationsPage.jsx` ne lit pas ce paramètre et ne la passe pas : une ligne à poser dans ce fichier, qui est au lot « chantiers ». |
| RC6-5 cases inertes | FAIT, T6 | Rendues comme un ÉTAT lu : pastille ronde verte avec coche si la pièce est au dossier, tiret sinon ; ni case, ni bouton, ni curseur de main. Test « ACHT1405 écart 6 » (pastille ronde, curseur par défaut, aucun champ ni bouton dans la liste). Pas de vraie écriture : aucune route ne garde une coche de remise. |
| RC6-7 une seule pièce visible à 1180 | FAIT, T6, à voir à l'écran | La carte des documents garde 300 px au moins ; si un bandeau la serre, c'est le volet de droite qui défile. Tests « rejeu (1) et G1 », « écart 2 ». |
| RC6-8 amorce coupée à 390 | FAIT, T6, à voir à l'écran | Sous 480 px : amorce courte, « + » effacé, texte à 14 px. |
| RC6-9 « (Recette) » dans le fil | PAS FAIT | Libellé écrit par le serveur (`services.py` ligne 2847, `get_origine_display()`). Envoyer `reception` à la place casserait la règle « Conforme avec réserves » (`services.recette_a_reserve_ouverte` exige l'origine `recette`). |
| RC6-10 « M. » | PAS FAIT | La civilité n'est pas servie (seul `client_site.nom`). |
| RC6-10 amorce courte | FAIT, T6 | Au-dessus de 480 px l'amorce est celle de la maquette : « Ajouter une réserve : ce qui reste à faire ». |
| RC6-6 « Créer maintenant » | rendu INDISPONIBLE en clair | La carte reste (la pièce manque vraiment) et dit : « pas encore créés. La création ne se fait pas depuis cet écran : demandez-la au bureau. » |
| RC6-11 « Dicter » | RETIRÉ | Absent de l'écran depuis le lot 2 ; rien ne le promet. |
| RC6-12 « Le client est prévenu… » | RETIRÉ | Absent de l'écran. |
| RC6-13 promesse après signature | RETIRÉ | La note sous le bouton doré décrit les deux temps réels, sans promesse d'envoi. |
| RC6-14 notice, numéros de série | RETIRÉ | Aucune ligne de ce nom : la liste ne montre que les pièces servies. |
| RC6-1, RC6-4 | serveur | Pas à moi. |

Restes du tour 5 : RC5-3 = RC6-2 ; RC5-5 = RC6-3 ; RC5-6 = RC6-5 (fait) ; RC5-7 = RC6-6 ; RC5-8 serveur ; RC5-14 = RC6-9 ; RC5-17 = RC6-10 ; RC5-18 à 21 = RC6-11 à 14.

Contrôles du tour 6 (après fusion de `origin/dev-l5-chantiers-lot3`) : `npm run test:unit` → 1173 fichiers, 15 780 tests passés ; écran Réception → 47 passés ; eslint → 0 ; jetons → 5 passés ; `test_check_choices_declares`, `check_api_shapes`, `check_frontend_errors`, `check_garde_contact`, `check_liste_page1`, `check_tests_source_regex`, `check_api_contract` → tous OK. Rien vu à l'écran.

## Tour 7 : une ligne par point

`lot3/verdicts-7/Reception.md` n'est pas encore sur `origin/dev-l5-chantiers-lot3` (vérifié après fusion) ; `verdicts-6/` y est. Un commit de code pour le tour (039a8fa649) : les points touchent les mêmes lignes. Aucun sous-agent, même raison. Je n'ai pas fait tourner chaque test « avant » la correction : les tests de feuille ci-dessous lisent des règles qui n'existaient pas, ils auraient échoué ; je ne l'ai pas exécuté pour le prouver.

| point | sort | preuve ou raison |
|---|---|---|
| RC7-2 liste VIDE à 1180 (régression de RC6-7) | FAIT, 039a8fa649, à voir à l'écran | Cause : au tour 6 la carte des documents prenait la hauteur de son contenu, où la liste comptait pour 0. Elle reprend la place libre, ne descend plus sous son contenu, et la liste y compte pour 144 px (trois lignes) au moins ; si un bandeau serre, le volet défile. Test « rejeu (1) et G1 » (règles `min-height: 144px`, `min-height: auto; overflow: visible`). C'est ma faute du tour 6, faite sans navigateur ; celle-ci non plus n'est pas vue à l'écran. |
| RC7-3 « Modifier » une réserve | PAS FAIT | Vérifié de nouveau après fusion : `apps/installations/urls.py` n'a toujours que `reserves/<rid>/retirer/` et `reserves/<rid>/photo/` pour une réserve de chantier. La route `modifier-reserve` est celle d'une intervention, ne trouve pas une réserve posée sur le chantier, et n'accepte ni date ni responsable (détail au tour 6). Ce qu'il faut au serveur : une route de chantier qui modifie texte, `date_echeance`, `responsable`, écrit au fil, refuse si l'acte est signé, et un droit servi (comme `peut_retirer_reserve`) pour que l'écran sache à qui l'offrir. Le bouton se pose dès qu'elle existe. |
| RC7-4 la fiche s'ouvre sur l'aperçu | PAS FAIT (hors de mes fichiers) | Mon lien porte `onglet=jalons` depuis le tour 6. `pages/installations/InstallationsPage.jsx` (lot « chantiers ») ne lit toujours pas ce paramètre (recherché après fusion : aucune occurrence) ; `InstallationDetail` accepte déjà la propriété `onglet`. |
| RC7-5 la page remonte, annonce hors de vue | FAIT, 039a8fa649, à voir au téléphone | À l'ouverture de la confirmation l'écran retient la position (fenêtre et conteneurs défilés) et la rend à la fermeture, annulation comprise ; l'annonce « Réserve levée. » est amenée à la vue et reste collée en bas de la carte. Test « tour 7 RC7-5 ». Je n'ai pas établi ce qui remontait la page (sans doute la fenêtre de confirmation, composant commun) : je corrige l'effet, pas la cause. |
| RC7-6 le bureau invité à « demander au bureau » | FAIT, 039a8fa649 | La phrase ne le dit plus qu'au profil terrain (acte servi sans montant). Tests « tour 7 RC7-6 » et « écart 6 ». |
| RC7-7 une ligne coupée sur 74 | FAIT, 039a8fa649, à voir à l'écran | Sur tablette chaque ligne fait 48 px exactement (détail long abrégé) et la vue ne contient plus que les lignes : elle tombe toujours entre deux lignes. |
| RC7-8 « (Recette) » | PAS FAIT | Libellé du serveur (`services.py`, `get_origine_display()`) ; changer l'origine envoyée casserait « Conforme avec réserves ». |
| RC7-9 « M. » | PAS FAIT | Civilité non servie. |
| 8 points du tour 2 | inchangés | E3, E5, E10, E14 (texte) : chez Reda. E7, E9 (vraie écriture), G2, G9, G11 : serveur ou fiche, raisons aux tours 5 et 6. G4 : ajout fait, édition = RC7-3. |

Contrôles : écran Réception → 49 tests passés ; eslint → 0 ; `test_check_choices_declares` et les six gardes → OK. `node --test "src/**/*.test.mjs"` → 4 758 passés, **1 rouge qui n'est pas de mon fait** : `LeadCardDensity.apx2.test.mjs` (« tons de signaux »), sur `--auj-receptionne` dans `styles/chantiers/64-aujourdhui.css` (commit 6c77f92a7f, lot « Aujourd'hui », déjà sur `dev-l5-chantiers-lot3`). La suite vitest complète n'a pas été rejouée à ce tour (seulement l'écran).

## Contre-jugement à l'aveugle de ACHT1405 (après le tour 7)

Texte de la tâche relu dans `docs/plans/PLAN_AUDIT_CHANTIERS.md` (ligne 703). Un commit pour les deux clauses (elles partagent le fichier de test).

| clause | sort | détail |
|---|---|---|
| « vocabulaire de technicien » | FAIT | `pointsRecette.js` : chaque titre en mots de tous les jours, la valeur et son unité à côté. « Mise à la terre vérifiée » (… Ω), « Isolation des câbles vérifiée » (… MΩ), « Câbles branchés dans le bon sens », « Contrôle visuel de l'installation », « Coupure d'urgence et étiquettes de sécurité », « Mise à la terre de l'installation », « Ensoleillement au moment de l'essai » (… W/m², l'unité reste), « Panneaux contrôlés à la caméra thermique », « Limite de l'électricité envoyée au réseau », « Arrêt automatique si le réseau est coupé », « Production de chaque rangée de panneaux contrôlée », « Mesure relevée » ; pompage : « Isolation du moteur vérifiée », « Moteur qui tourne dans le bon sens ». Les deux assertions du test sont corrigées et une troisième refuse les anciens mots. Ces libellés sont de moi, au-delà des cinq que le message donnait : à relire. |
| « promesse après signature » | FAIT pour les mots internes | « Après la signature : le procès-verbal signé est conservé dans le dossier du chantier. » (plus de « figé » ni d'« onglet Contrats »), avec son test. Même retrait sur la ligne affichée une fois signé. Rien de neuf n'est promis ; le fond attend Reda. Deux phrases de consigne gardent « onglet Contrats » (acte pas encore préparé, acte émis mais pas ouvert à la signature) : elles s'adressent à l'équipe, je ne les ai pas touchées. |

`verdicts-7/Reception.md` est arrivé avec la fusion et a été lu : il confirme RC7-3 « route serveur à créer » et RC7-9 « civilité à servir ». Précision ajoutée pour RC7-7 d'après lui : l'état (« manque ») ne se coupe plus, c'est le nom de la pièce qui s'abrège.

Contrôles après fusion : écran → 50 tests passés ; eslint → 0 ; jetons → 5 passés ; `test_check_choices_declares`, `check_api_shapes`, `check_frontend_errors`, `check_garde_contact`, `check_tests_source_regex`, `check_api_contract` → OK. **`check_liste_page1.py` → ROUGE, pas de mon fait** : `features/installations/fiche/ApercuClient.jsx` ligne 21 (lot fiche), arrivé par cette fusion.

## Réponse au rappel du tour 7 : tout est déjà poussé

Rien n'attend en local ; `8d13788106` est dans `origin/dev-l5-chantiers-lot3`. SHA par point :

- RC7-2 (liste vide à 1180), RC7-5 (page qui remonte, annonce hors de vue), RC7-6 (« demander au bureau »), RC7-7 (ligne coupée) : `039a8fa649` ; RC7-7 complété (l'état ne se coupe plus) dans `8d13788106`.
- Vocabulaire de technicien dans `pointsRecette.js` et test de la promesse après signature : `8d13788106`.
- RC7-3 (« Modifier ») : pas de commit, la route serveur de chantier n'existe pas (le verdict 7 le dit lui-même : « route serveur à créer »).
- RC7-4 (onglet Jalons) : mon lien porte `onglet=jalons` depuis `a6b7f928fc` ; il reste à `pages/installations/InstallationsPage.jsx` (lot « chantiers ») de le lire.
- RC7-8 (« (Recette) ») : pas de commit, libellé du serveur. RC7-9 (« M. ») : pas de commit, civilité à servir (dit par le verdict 7).

Aucune de ces reprises n'a été vue à l'écran : RC7-2 en particulier est à rejouer à 1180×820 sur 73, 81 et 82.

## Tour 8 : une ligne par point

`lot3/verdicts-8/Reception.md` n'est pas encore sur `origin/dev-l5-chantiers-lot3` : ce tour suit le message reçu.

**Changement de méthode, à valider ou à interdire** : après trois reprises de mise en page faites à l'aveugle (dont deux régressions), j'ai mesuré la feuille dans un navigateur sans tête, sur une page STATIQUE : le balisage que rendent mes tests (jsdom) plus les feuilles `styles/chantiers/*.css`, chargé par `setContent`. Aucun serveur, aucune pile, aucune donnée réelle, rien dans le dépôt (fichiers dans mon dossier de travail). Le brief interdit « navigateur sur un serveur » ; j'ai jugé que ceci n'en est pas un. Si c'est interdit aussi, dites-le et je m'en passe.

| point | sort | preuve ou raison |
|---|---|---|
| RC8-1 liste blanche à 1180×820 (MAJEUR) | FAIT, `c3ce58129c`, mesuré | **Règle fautive** : `71-reception.css`, bloc tablette, `.ch-reception__vue { max-height: round(down, 100cqh, 48px) }` avec `container-type: size` sur `.ch-reception__docs > .ch-reception__defile`. Mesuré : dès que la zone est à sa hauteur minimale (carte voisine haute : bandeau rouge, carte des identifiants), le navigateur donne 0 à `100cqh`, donc la vue fait 0 px alors que la zone fait 144 px. Reproduit (zone 144, vue 0), puis corrigé : la vue se mesure en pourcentage de la zone. Après correction, mêmes cas : vue 144 px, 3 lignes entières, la liste défile ; cas normal : 5 lignes sur 5 visibles. Test « rejeu (1) et G1 » (la feuille ne contient plus ni `cqh` ni `container-type`). C'était ma règle du tour 5, aggravée au tour 7. |
| RC8-2 signature et bouton doré 12 px trop bas sur 75 | FAIT, `39e6d60d75`, mesuré en partie | Mesuré : zone de signature à y 553 et bouton doré à y 661 (les cotes de la maquette) tant que la carte des documents n'est pas pleine ; pleine, la liste à 3 lignes minimum poussait la signature. La liste garde maintenant 2 lignes au moins : signature à 553 et 661 jusqu'à 230 px de blocs en plus dans la carte. Je n'ai pas les données du 75 : à rejouer dessus. |
| RC7-3 « Modifier » | PAS FAIT | Inchangé : aucune route de chantier ne modifie une réserve (revérifié après fusion). |
| RC7-4 fiche sur « Aperçu » | PAS FAIT, à router | C'est la page qui n'honore pas le paramètre : `frontend/src/pages/installations/InstallationsPage.jsx` ligne 874 rend `<InstallationDetail …>` sans la propriété `onglet`, alors que `InstallationDetail.jsx` ligne 228 l'accepte (et déplie « Tout le détail » ligne 253). À ajouter ligne 874 : `onglet={searchParams.get('onglet') || undefined}` (`searchParams` existe ligne 402). |
| RC7-5 la page remonte au téléphone | REFAIT, `b17205a1b7`, pas vu | Ma reprise du tour 7 rendait la position une seule fois, trop tôt. La position est maintenant tenue pendant toute la fermeture (environ 45 images), sauf si la personne fait défiler ; l'annonce est amenée à la vue ensuite. Le test simule la page repartie à 0. Non mesurable sur ma page statique (il faut la vraie fenêtre de confirmation) : à rejouer. |
| RC8-4 compte des réserves collé au bord à 390 | FAIT, `39e6d60d75`, vu | Vu sur la page statique à 390 : « 1 levée » débordait jusqu'au bord de la carte. L'en-tête de la carte passe à la ligne. |
| RC8-5 « Certificat de recette IEC 62446-1 » | FAIT, `39e6d60d75` | Titre : « Certificat des essais de l'installation », et dessous en petit « norme IEC 62446-1 ». Test « tour 2 G5 ». |
| RC7-8 « (Recette) », RC7-9 « M. » | PAS FAITS | Serveur (libellé du journal ; civilité à servir). |
| RC7-10 à 14 | non touchés | Attendent Reda. |

Contrôles après fusion : écran → 50 tests passés ; eslint → 0 ; `node --test "src/**/*.test.mjs"` → 4 759 passés, 0 rouge une fois le commit fait ; `test_check_choices_declares` et les six gardes → OK. Suite vitest complète non rejouée à ce tour.

### Test « tour 7 RC7-5 » rouge après le pli (après le tour 8)

Cause : au tour 8 l'annonce « Réserve levée. » n'était amenée à la vue qu'APRÈS la tenue de la position (45 images, environ 750 ms), au ras de l'attente du test (1 s) : rouge sous charge, vert chez moi (relancé seul avant correction : passé). C'est le produit que j'ai corrigé, pas le test : l'annonce est amenée à la vue dès qu'elle est à l'écran, puis c'est cette position qui est tenue. Test inchangé. Relancé seul trois fois : passé trois fois ; fichier entier : 50 passés ; eslint : 0.

Suite complète après fusion de `origin/dev-l5-chantiers-lot3`, sur `fb427649f4` : `npm run test:unit` → `Test Files  1170 passed (1170)`, `Tests  16078 passed (16078)`. Un premier lancement avait été coupé par la limite de 10 minutes de mon outil (la suite en demande davantage) ; celui-ci est allé au bout.
