# Tri des tâches ouvertes L5 suivi (02/01, lecture seule)

Sources : ETAT, relectures G8/G10, jugements G10, `git grep` sur suivi/groupe10-pr 5f5f2070ba. Aucun test lancé, aucune mesure ERP refaite. FIN-1 à FIN-6 = les six lignes du contrôle de sortie.
A = preuve obtenue (jugements sur d1f7c4beb9 ou antérieurs, pas sur la tête actuelle).

| id | classe | ce qui manque |
|---|---|---|
| L5S-072 | C | Serveur : servir `devis_montant.ttc` sous le droit `ventes_voir` dans `file_suivi.py`/`serializers_cadence.py` (+ contrat, test) ; le sélecteur `ventes.selectors.montants_devis` existe déjà, l'écran (`LigneDepliee.jsx`) est prêt, `options: null` est permis. |
| L5S-077 | A | Relecture G8 PROUVÉ (tests serveur lus, à voir verts en CI). |
| L5S-078 | A | Relecture G8 PROUVÉ (parité promesse/effet, à voir verte en CI). |
| L5S-204 | E | `parametres` : demande D17 non livrée (`CRENEAU_APPEL` vaut encore 18 h sur origin/main). |
| L5S-089 | C | Serveur : `cadence_touche.py` refuse encore l'annulation d'une mise au Froid alors que `fiche_ecritures.defaire_parcage_du_froid` (D9, partie Froid) est sur main ; à brancher avec ses trois tests (périmètre exact à confirmer au code). |
| L5S-090 | D | Aucune marque « étape placée à la main » trouvée dans `fiche_funnel.py` (demande D9 ; D16 ventes aussi). |
| L5S-091 | D | Table neuve des remarques/décisions (D11, fiche) et ligne de `crm/urls.py`. |
| L5S-092 | D | Même table (D11) ; D-SUIVI-33 ne couvre que les questions de prix. |
| L5S-093 | D | Champ « numéro à corriger » sur la fiche (D10). |
| L5S-094 | D | Table du compteur d'ouvertures (D11). |
| L5S-095 | E | `parametres` : liste de questions réglable (D17) absente d'origin/main. |
| L5S-096 | D | `leads_views.deleguer` ne passe pas `lead_ids` (ni sur main ni sur les branches fiche lues) ; le service `delegation.py` et son test sont prêts. |
| L5S-098 | G | Les tests existent, mais « ou aucun sans rien à faire » contredit la décision N3 du 25/09 (`test_sans_touche_due_le_digest_part_quand_meme`) ; le contenu « rappels promis » reste la demande D12 : texte à réécrire. |
| L5S-100 | D | `selectors.py` de main cite encore le nom ; la branche `l5-crm-fiche/fiche` l'a retiré, à fusionner puis retirer la fonction (`cadence_selectors.py`, serveur). |
| L5S-105 | A | Relecture G8 PROUVÉ. |
| L5S-205 | A | Relecture G8 PROUVÉ. |
| L5S-208 | A | Relectures G8 PROUVÉ. |
| L5S-209 | B | Lancer l'essai e2e `L5S-208 L5S-209` (hauteur en attente, saut de 42 px vu en G8) : non joué depuis le correctif, pas dans la CI de PR. |
| L5S-210 | B | La note est dans `FRONTIERE.md` ; manquent la relecture contre le code fusionné et la trace d'envoi à la session fiche. |
| L5S-109 | A | Relecture G8 PROUVÉ (`prenoms.test.mjs`). |
| L5S-110 | A | Relecture G10 PROUVÉ. |
| L5S-124 | A | Relecture G8 PROUVÉ. |
| L5S-125 | A | Relecture G8 PROUVÉ. |
| L5S-130 | A | Relecture G8 PROUVÉ. |
| L5S-211 | A | Vu sur l'ERP (jugement G10 ordinateur PROUVÉ). |
| L5S-134 | A | Prouvé à l'écran au jugement G8 (ETAT 02/01 08:45). |
| L5S-135 | A | Relecture G8 PROUVÉ et vu sur l'ERP. |
| L5S-136 | B | Temps première ligne : 7 à 11 s mesurées contre 1,5 s ; à remesurer après la file paginée (voir 227). |
| L5S-138 | B | Mesures ERP à 1280/1366/1920, nom de 40 lettres ; le jugement voit 5 couleurs à 1279 (3 au plus), à trancher (correctif CSS possible). |
| L5S-139 | A | Vu sur l'ERP (G8 et G10 téléphone PROUVÉ). |
| L5S-140 | A | Prouvé à l'écran au jugement G8. |
| L5S-142 | A | Vu sur l'ERP (G8 et G10 PROUVÉ). |
| L5S-144 | C | Écran : N1 (WebKit, formulaire de date ouvert hors écran, bloquant) et N4 (suites coupées dans le panneau) — `LigneSuivi.jsx`, `PanneauScriptAppel.jsx`/`GrilleIssues.jsx`, `46-suivi.css` ; aucun commit après le jugement. |
| L5S-145 | A | Prouvé à l'écran au jugement G8 ; clavier et « moins d'animations » testés. |
| L5S-152 | C | Écran : la note du report s'affiche brute et en double, sans « Note du report : » (`LigneSuivi.jsx`/`LigneDepliee.jsx`). |
| L5S-154 | A | Relecture G8 PROUVÉ (à part : défaut N3, réponse refusée réaffichée « choisie » après rechargement, à corriger côté écran). |
| L5S-155 | A | Vu sur l'ERP (G8 et G10 PROUVÉ). |
| L5S-160 | G | D-SUIVI-33 : deux nombres et un « dont », pas trois nombres qui font la somme ; réécrire le « Fini quand » (vu pour 0 seulement). |
| L5S-161 | A | Jugement G10 ordinateur PROUVÉ, test e2e écrit. |
| L5S-163 | A | Prouvé à l'écran au jugement G8. |
| L5S-164 | A | Jugement G10 ordinateur PROUVÉ. |
| L5S-165 | A | Prouvé à l'écran au jugement G8. |
| L5S-166 | A | Relecture G8 PROUVÉ et vu sur l'ERP. |
| L5S-167 | G | « Le nombre de lignes égale celui de la carte » est faux au-delà de 30 fiches (plafond servi, dit à l'écran) : réécrire ; lecture prouvée, prise réelle non jouée. |
| L5S-168 | B | Essai d'un ancien lien sur l'ERP et liste « chaque geste et nombre » à recopier dans la PR. |
| L5S-173 | C | Écran : pendant chargement et panne des nombres restent au cockpit (F6 « 92 suivis en retard », « 462 points ») — `CrmCockpit.jsx`/`RelancesDuJourWidget.jsx`/`ColonneSuivi.jsx`. |
| L5S-174 | A | 0 px au téléphone sur l'ERP (la colonne de droite saute encore à l'ordinateur, hors « Fini quand » sur la première ligne). |
| L5S-176 | A | Jugement G10 téléphone PROUVÉ (réserve : nom très long à 424 px au cockpit). |
| L5S-177 | C | Écran : écarts de 4 px restants (F9 cockpit, N6 ligne ouverte) — `46-suivi.css`. |
| L5S-178 | A | Jugement G10 téléphone PROUVÉ. |
| L5S-181 | B | Capture en noir et blanc. |
| L5S-182 | A | Relecture G8 PROUVÉ et jugement G10. |
| L5S-213 | B | Captures sombres à côté de la maquette et d'« Aujourd'hui » Chantiers, jugées (cartes presque noires signalées). |
| L5S-183 | C | Écran : « Le dossier est signé » (`suite_phrases.json`) ; « touche du dimanche » attend en plus le texte de `models.py` (fiche). |
| L5S-184 | A | Relectures G8 PROUVÉ. |
| L5S-185 | A | Relecture G8 PROUVÉ. |
| L5S-186 | G | `RelancesDuJourWidget.jsx` a été reconverti en nouvelle file (il importe `LigneSuivi`, `useFileSuivi`) : « retirer le composant et ses cinq suites » est sans objet tel qu'écrit ; à reformuler avec la table ancien cas / nouveau cas. |
| L5S-187 | A | Vu sur l'ERP (G8 et G10 PROUVÉ). |
| L5S-188 | D | Remarques et décisions : table D11 (avec 091). |
| L5S-189 | D | « Numéro corrigé : Appeler revient » dépend du champ D10 (093) ; « jamais Perdu » est prouvé (N2, trop de gestes, corrigeable à l'écran). |
| L5S-190 | D | Questions réglées (D17, parametres) et surtout un envoi par ouverture (compteur 094, table D11). |
| L5S-191 | F | Vrai téléphone. |
| L5S-196 | F | Lecture de production sur une semaine, après D17 et déploiement. |
| L5S-197 | F | Mesure sur quatre semaines (compteur 094 d'abord). |
| L5S-198 | F | Revue par rôle, sessions ouvertes par le fondateur. |
| L5S-199 | F | Lecteur d'écran sur poste réel. |
| L5S-200 | F | Message du matin vu en production (après D12 et déploiement). |
| L5S-214 | F | Transfert réel des fiches, geste du fondateur. |
| L5S-215 | F | Réglage de permanence en production, fondateur. |
| L5S-223 | D | Aucune route ne compte les clients (la tuile dit « donnée absente ») ; leads actifs en 5,5 s contre 2 s. |
| L5S-225 | A | `?resume=1` lu par l'écran ; 0,2 s et 7 ko mesurés sur l'ERP. |
| L5S-226 | A | Chaque bloc nomme sa règle (G10 PROUVÉ, complété par 7e4022dd19). |
| L5S-227 | C | Écran : le serveur sait servir la file par pages, l'écran ne l'envoie pas (`suiviApi.js`, `useFileSuivi.js`, `RelancesSuiviPage.jsx`), puis temps à mesurer. |
| L5S-228 | A | Relecture G8 PROUVÉ. |
| L5S-231 | A | Relecture G10 PROUVÉ. |
| L5S-232 | D | Reste l'exception `TEXTES_DE_SOURCE` (question « décideur » de `models.py`, fiche ; corrigée sur sa branche, non fusionnée) ; ensuite la vider (test écran). |
| L5S-237 | B | Code sur main (71b5ed5590) ; essai de la fiche d'exemple sur l'ERP à faire. |
| L5S-239 | D | Seul « touche du dimanche » (`models.py`, fiche) reste dans le panneau ; vue ERP après fusion. |
| L5S-250 | B | Charger le cockpit sur l'ERP et lire le journal du noyau. |
| L5S-251 | A | Jugement G10 téléphone PROUVÉ. |
| L5S-252 | A | `visibleSi` dans `module.config.jsx`, vu à l'écran au jugement G8. |
| L5S-253 | A | Relectures G8 et G10 PROUVÉ. |
| L5S-254 | A | Relecture G8 PROUVÉ. |
| L5S-255 | A | Relecture G10 PROUVÉ, vu au jugement G8. |
| L5S-256 | B | Trois mesures à froid et à chaud ; 5,4 à 5,5 s vues (au-delà de 5 s : écrire la tâche de correction). |
| L5S-259 | D | Même exception « décideur » de `models.py` que 232. |
| L5S-260 | C | Écran : `relances/PlanifierVisiteModal.jsx:144` vide toujours la liste en silence ; le fichier est au suivi (tout `relances/`). |
| L5S-262 | A | Relecture G10 PROUVÉ (budget « quatre au plus » décidé). |
| L5S-263 | E | Ventes : `recouvrement.py:1127` appelle encore `parquer_lead` sans `ligne_controle=True` (les autres chemins lus le passent ; import de données non vérifié au-delà). |
| L5S-265 | A | Champ Note envoyé, tests (l'affichage en double relève de 152). |
| L5S-266 | A | Relecture G10 PROUVÉ. |
| L5S-271 | A | Relecture G10 PROUVÉ. |
| L5S-272 | D | « Plus de liste d'exceptions » attend le texte de `models.py` (fiche). |
| L5S-273 | A | Relecture G10 PROUVÉ. |
| L5S-286 | C | Écran (et serveur `file_suivi.py` pour la raison par client et les arrivées) : six écarts avec la maquette listés au jugement G10, puis nouveau juge. |
| L5S-287 | B | La commande est en CI ; reste à la citer dans la liste des contrôles de la session écran et dans le corps de la PR. |
| L5S-288 | A | Vu sur l'ERP (contraste 4,71 mini, deux thèmes), test JET. |
| L5S-292 | A | Relecture G8 PROUVÉ. |
| L5S-293 | A | Relecture G8 PROUVÉ (le montant réel attend 072). |
| FIN-1 | B | Après fusion : écrire la liste des lots fusionnés et de ceux qui attendent, et quoi. |
| FIN-2 | B | Constater verts sur `main` les quatre contrôles (non lancés ici). |
| FIN-3 | B | Rejeu des trois files, deux tailles, deux thèmes, à côté de la maquette et des Chantiers. |
| FIN-4 | B | Mesures à coller ; 1,5 s et relecture après geste non tenus ou non prouvés aujourd'hui. |
| FIN-5 | B | Attestation à la clôture (les jugements disent aucun message envoyé). |
| FIN-6 | F | Relecture par le fondateur des choix non confirmés. |

- **A (48)** : 077, 078, 105, 205, 208, 109, 110, 124, 125, 130, 211, 134, 135, 139, 140, 142, 145, 154, 155, 161, 163, 164, 165, 166, 174, 176, 178, 182, 184, 185, 187, 225, 226, 228, 231, 251, 252, 253, 254, 255, 262, 265, 266, 271, 273, 288, 292, 293
- **B (16)** : 209, 210, 136, 138, 168, 181, 213, 237, 250, 256, 287, FIN-1, FIN-2, FIN-3, FIN-4, FIN-5
- **C (10)** : 072, 089, 144, 152, 173, 177, 183, 227, 260, 286
- **D (15)** : 090, 091, 092, 093, 094, 096, 100, 188, 189, 190, 223, 232, 239, 259, 272
- **E (3)** : 204, 095, 263
- **F (9)** : 191, 196, 197, 198, 199, 200, 214, 215, FIN-6
- **G (4)** : 098, 160, 167, 186

Total 105 = 105 cases ouvertes (99 L5S + 6 lignes de fin).
