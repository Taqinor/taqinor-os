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
