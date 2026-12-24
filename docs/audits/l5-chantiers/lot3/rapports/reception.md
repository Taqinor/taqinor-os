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
| 8 — Photo, Dicter, recette vide | photo et note dictée LUES (temps B) ; boutons « attendent une route » ; recette vide = donnée semée | e504f302c7 | « temps B » |

Temps B fait sur le contrat `chantier_reception.json` : commit de contrat du lot srv-fiche (6026f6723e) fusionné TEL QUEL dans ma branche (7bdd80febf) pour que le test lise l'exemple ; aucun de ses fichiers modifié. Lu aussi : `client_site.nom` (civilité) dans la zone de signature.

**Ce qui n'est pas fait, et pourquoi**
- ACHT1528 (retirer une réserve) : **attend le contrat**. Vérifié sur `origin/lane/l5ch3-srv-fiche` (tête 9dac1bd54f) : aucune route ni exemple de retrait. Rien d'inventé ; aucun geste de suppression à l'écran (testé).
- Boutons « Photo » et « Dicter » : le contrat dit qu'aucune route ne joint une photo ou un mémo à une réserve du chantier.
- « Modifier » d'une réserve (maquette) : reste « Lever », aucune route ne modifie une réserve.
- « Créer maintenant » (identifiants) : aucune route n'écrit l'accès à l'application depuis l'écran.
- Durée de garantie des panneaux et de l'onduleur : servie par aucune route → « à renseigner ». Seule la durée de pose est réelle (`garantie_installation_mois` du chantier). Clé à servir par un lot serveur.
- « Numéros de série · 15 sur 15 » et « Notice simple d'utilisation » : aucune source au niveau du chantier, lignes omises.
- « Le client est prévenu quand elle est levée » : omis, aucun envoi n'existe à la levée. La phrase n'est pas dite non plus si une réserve bloquante est ouverte.
- Cause des 60 px du lot 2 non identifiée à la lecture du code ; le `fixed` retire la page du document quelle qu'en soit la cause.

**À signaler au lot srv-fiche** : `reception.reserves` mêle réserves du chantier et réserves d'intervention sans clé qui les distingue (identifiants de deux modèles). L'écran garde la liste des réserves du chantier pour les gestes et rattache photo et mémo par identifiant ET texte.

**Lecteurs trouvés** : l'écran n'est lu que par `router/index.jsx`, `routes.meta.js` et le lien de `ChantierGateTimeline.jsx` (aucun texte lu) ; aucune spec `e2e/` ne lit ses textes. Libellés changés : « Retour aux chantiers » → « Retour à la fiche du chantier », « Manquant » / « Prêt » retirés, « À émettre » → « À faire avec le client ». `BandeauChantier` et `Carte` ne sont plus utilisés par cet écran (fichiers non touchés).

**À juger à l'écran (1180×820)** : tout tient sans défilement avec les données de la pile (2 réserves ouvertes, recette vide, 6 pièces) ; plus de bande sous 820 ; anneau marine entier ; quatre temps sur une ligne ; hauteur de la carte de droite ; teinte or de la carte des identifiants et de la pastille ; les fenêtres (émettre, lever, signer) passent bien au-dessus de la page posée en `fixed`.

**Fichiers partagés touchés** : `frontend/src/api/installationsApi.js`, ajout seul en fin de bloc (`getChantierReception`). `SignatureClientPanel.jsx`, `SignaturePad.jsx`, `pointsRecette.js` : non modifiés.
