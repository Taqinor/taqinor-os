# Lot 3 de la liste des leads — rapport de la session « écran »

## Tâches sans preneur (à distribuer)

Tri du 01/01 sur `TACHES.md` (174 ouvertes, 49 tenues par aucun rapport). Le tri serveur est une lecture du code : les tests serveur n'ont pas été lancés ici.

| Session naturelle | Tâches | État constaté |
|---|---|---|
| Serveur | L5F-047 | à faire : `fiche_ecritures.py:656` et `:761` appellent encore `cadence_plan.reporter_prochaine_touche` ; `report_touche.py:18` n'a pas d'appelant hors tests |
| Serveur | L5F-064 | à faire : mesurer 1 500 leads sur l'ERP d'essai |
| Serveur | L5F-034 | en partie : `serializers.py` porte encore `nom_affichable_lead` et `responsable` |
| Serveur | L5F-035 | preuve à écrire dans la PR |
| Serveur | L5F-044 | en partie : le locataire reste dans `views.py`, raison écrite dans `geo_views.py` |
| Serveur | L5F-054 | `lint-imports` à lancer |
| Serveur | L5F-288 | temps de la route à relever sur l'ERP d'essai |
| Serveur | L5F-266 | bloquée par la session « suivi » (SS33) |
| Serveur, à cocher | L5F-002, 022, 023, 024, 030, 031, 032, 050, 051, 053, 055, 056, 073, 264, 277, 292 | faites dans le code |
| Serveur, à fermer | L5F-036, 072 | périmées |
| Fiche | L5F-191 | en partie |
| Fiche | L5F-238 | contrôle visuel |
| Fiche | L5F-234 | bloquée par une réponse du « suivi » |
| Fiche | L5F-246 | bloquée par L5F-243 à 245 |
| Écran, à cocher | L5F-086, 087, 088, 089, 090, 094, 129, 130 | déjà faites |
| Écran, prises ici | L5F-085, 095, 121, 125, 126, 127, 128, 247 | faites, preuves plus bas |
| Écran, à décider | L5F-111 | la précision de `TACHES.md:1055` permet une relecture au-delà de 25 leads : je la tiens pour faite |
| Écran, reste | L5F-115 | à vérifier sur un devis à deux options ; pas joué |
| Écran, reste | L5F-143 | trois leads à mesurer sur la pile de revue, que je n'ai pas |

### Demandes aux autres sessions

- **Fiche ou moteur**, rouges après la réunion avec `l5-crm-fiche/fiche` (adc7f81d09), aucun dans mes fichiers :
  - `check_api_shapes` : `LeadWorkspace.opposition.test.jsx:27` ;
  - `check_liste_page1` : `useOppositionContact.js:37` ;
  - `check_frontend_query_params` : `LeadWorkspace.jsx:133` envoie `page` et `page_size` à `assignable-users/`, qui ne les déclare pas (à déclarer par le serveur) ;
  - `check_routes_appelees` : `crm/leads/<id>/devis-auto` n'a plus d'appelant ;
  - `ChiffresDossier.test.jsx`, « puissance de la conception… » : attend « 5,7 kWc », l'écran rend « 4,56 ou 5,7 kWc » depuis `fcb39ccc34`.
- **Fiche** : `e2e/activities.spec.js:6` cherche un onglet « Activités » que la nouvelle fiche n'a plus. À 1280 × 720, la fiche de création complète est décalée d'environ 20 px vers la gauche, son titre est rogné.
- **Coque** : 17 des 26 requêtes d'avant la première ligne viennent d'elle.

### Demande de la fiche, faite

`raisonCatalogueCi` reçoit son 2e argument dans `LigneLead.jsx` et `LeadCardSouris.jsx` : un administrateur lit « à régler dans Paramètres ou Produits ». Test : `KanbanView.test.jsx`, un cas par rôle.

## Fenêtre « Signé » : puissance fausse, corrigée

Cause confirmée dans `signeOptions.js` : les panneaux des deux options étaient additionnés, à 0,71 kWc chacun. La même valeur partait dans la carte « Affaire signée ».

- Chaque option compte maintenant ses propres panneaux, au watt lu sur la ligne, avec `kwcPanneauxOption` : la fonction du générateur, alignée sur le PDF. Format de la fiche : « 5,68 kWc ».
- Vu dans la vraie fenêtre, devis d'essai de 8 et 15 panneaux : « Sans batterie 5,68 kWc · 18 700 MAD », « Avec batterie 10,65 kWc · 64 900 MAD ». La carte « Affaire signée » n'est vérifiée que par test.
- Test « deux tailles » de `SigneDialogEntreprise.test.jsx` : rouge avant (16,33 kWc sur les deux options), vert après.
- Un panneau dont le watt est illisible ne donne plus de chiffre, au lieu d'une estimation.
- Le serveur ne sert pas la puissance par option (`get_comparaison_options` n'a que les totaux) : elle est donc lue sur les lignes du devis. La fiche montre celle de la conception : les deux peuvent différer si le devis et la conception diffèrent.
- **Non traité, à vérifier** : sur un devis « N villas identiques », la puissance est celle d'une villa alors que le total est celui du projet. C'était déjà le cas avant.

## Contrôle E (01/01/2027, ERP d'essai local, 62 leads inventés dont 32 en retard)

| Tâche | Vu à l'écran | Verdict |
|---|---|---|
| L5F-163 | À traiter 62 = 32 + 10 + 4 + 16 ; Mes leads 25 ; « Autres listes » : Sans responsable 19, Tous, Signés 1, Froid 1, Archivés, Mes vues | tenu |
| L5F-165 | « 3 fiches masquées : Froid, Archivées, Signé », « Tout montrer » puis « Revenir à ma vue » ; au téléphone à côté de « En retard · 32 » | tenu |
| L5F-169 | 0 défilement latéral : 1 054 px sur 1 054 à 1366, 1 128 sur 1 128 à 1440, menu ouvert ou réduit ; « Jamais » sur 7 leads | tenu |
| L5F-170 | pastille et mots, tri en un clic, gardé au retour de la fiche | tenu, mais « · Rappeler » est coupé (65 px pour 26) et les noms longs aussi (100 px à 1366, 134 à 1440) |
| L5F-175 | 4 colonnes et 2 bandes de 64 px à 1440 et 1366 ; une bande ouverte finit à 1 404 px sur 1 408 | tenu ; dépôt d'une carte sur une bande non rejoué |
| L5F-176 | carte en trois lignes, aucun texte coupé à 1440, rien ne bouge au survol | tenu |
| L5F-180 | recherche visible au téléphone, 16 px, page de 390 px | tenu |
| L5F-249 | 1 à 4 j sans fond, dès 5 j fond rosé ; du 31/12 au 11/12 : 0, 1, 3, 4, 4, 5, 10, 12 jours ouvrés | tenu |
| L5F-251 | « moi » en bleu nuit et or ; « Sans responsable » en entier | tenu |
| L5F-252 | cinq traits ; Froid en pointillé, 28 px | tenu |
| L5F-254 | pictogrammes sur « brouillon » et « envoyé » seulement | tenu |
| L5F-255 | « En retard · 32 », « Aujourd'hui · 10 », « Rien de prévu · 4 », « Plus tard · 16 » | tenu |
| L5F-256 | téléphone : 4 cartes entières, les 62 atteintes en faisant défiler | tenu |
| L5F-300 | « Dernière activité il y a 6 jours » | vu |

## Les « en partie » et « Depuis »

| Sujet | Mesure | Verdict |
|---|---|---|
| L5F-186 | 0 texte sous 4,5 pour 1, clair et sombre ; ligne survolée 5,51 et 9,34 ; focus 5,46 au moins en clair, 6,4 en sombre ; contour de la recherche 3,19 et 3,52. Remesuré sur le code poussé | fait |
| L5F-187 | couleurs vives : 0,3 à 0,53 % de l'écran (5 % permis), aucun bouton doré | fait |
| L5F-188 | décalage 0 en liste (1440 et 1366), 0,0001 en « Par étape » ; animations coupées si le poste le demande | fait, sauf le cas ci-dessous |
| « Depuis » | entier à 1366 (1 060 px sur 1 060), 1440 et 1920 | fait ; à 1280 il manque 80 px |

**Reste de L5F-188** : en « Par étape », au-delà de 50 leads, les pages suivantes insèrent des cartes au-dessus de la première, qui descend (267 puis 517 px). `leads-density.spec.js:206` le montre quand la base dépasse une page ; il est rouge de la même façon sur la version d'avant (`7ea7db9a99`).

## Groupe « pendant la lecture » et tests

| Tâche | Ce qui change | Preuve |
|---|---|---|
| L5F-126 | tant que la liste arrive, « À traiter » et les têtes de colonne disent le nombre du serveur ; sans compteurs, aucun nombre | 5 leads lus : « À traiter 189 », soit 133 + 28 + 1 + 27, ordinateur et téléphone ; `LeadsPage.vueATraiter` |
| L5F-127 | « Lecture en cours… » dans une colonne ou un mois sans carte, jamais « Déposer un lead ici » | `ForecastView.test.jsx`, écran |
| L5F-128 | un seul état vide pour toutes les vues : « Aucun lead encore » s'il n'y en a vraiment aucun, sinon la phrase et « Effacer les filtres » | `EtatVideVueLeads.test.jsx` |
| L5F-247 | pendant la lecture, la recherche demande aussi au serveur, après 300 ms sans frappe, toutes les pages de réponses ; « Recherche… » en attendant | lead pas encore lu, trouvé à 1440 et à 390 ; `LeadsPage.vueATraiter` |
| L5F-085 | un cas par filtre, et un test qui échoue si un filtre nouveau n'a pas le sien | 10 filtres neutralisés un par un : chacun fait échouer son test |
| L5F-095 | `VX95ForgivenessKanbanArchive.test.mjs` retiré, et sa ligne dans `check_tests_source_regex.py` ; les gestes étaient couverts à l'écran, sauf l'archivage d'un produit du stock, ajouté | `StockList.test.jsx`, `LeadsPage.gestes`, `LeadsPage.parcours` |
| L5F-121 | rien de changé | rejoué au doigt : « Déplacer vers… », Contacté, « Annuler » rend Nouveau ; retour d'étape confirmé par `KanbanView.test.jsx` |
| L5F-125 | rien de changé | 40e lead ouvert par son adresse, retour : ligne à l'écran, repère 2 s, même recherche, vue et tri |

## Choix faits en réunissant les branches

- « + Nouveau lead » ouvre la fiche courte (L5F-182) ; la branche de la fiche avait gardé la longue.
- Ouvrir la création ferme le message « Lead créé », qui couvrait le bouton.
- Case de sélection de 44 px au doigt ; la bande rouge de stagnation lui prenait 12 px.
- `CODEMAP.md` : version de `l5-crm-fiche/fiche`, empreinte recalculée.

---

**À la session « moteur » : DÉJÀ FAITES ici, ne pas les réécrire — L5F-144, 145, 146, 148, 149, 152, 153 (déjà sur `main`) ; 154, 155, 156, 158, 159, 160, 161, 184, 186, 187, 188, 189.** Reste à toi, de ta plage : L5F-157 (`src/api/crmApi.js`) et L5F-185.

Branche `claude/focused-ramanujan-syzdet`, repartie de `main` après la fusion de la PR 1819. Aucune PR ouverte.
Mesures : ERP d'essai local, Chromium, 01/01/2027. Les sections du haut sont les plus récentes ; le tableau plus bas est celui du premier passage, mis à jour.

## Tableau

| Tâche | État | Preuve | Reste |
|---|---|---|---|
| L5F-144, 145, 146, 148, 149, 152, 153, 164, 168 | déjà fait sur `main` | tri tâche par tâche du 01/01 ; 152 : `views/LeadCard.rendu.test.jsx:161` | rien |
| L5F-147 | fait | `LeadsPage.jsx` 595 lignes (659 avant) ; `ModalesLeads.jsx`, `useLecturesAnnexes.js` | mêlé au commit « Liste des leads », pas à part |
| L5F-150 | fait | `ListView.jsx` 419 lignes (534 avant) ; `useDefilementTableau.js`, `usePalierTableau.js` ; aucun test changé | rien |
| L5F-154, 155, 156 | fait dans mon périmètre | `nomLeadModale.js` (`nomLead`) | voir « Chez les autres sessions » |
| L5F-157 | pas fait | `src/api/crmApi.js`, fichier de la session « moteur et défauts » | à elle |
| L5F-158 | fait, compte administrateur seulement | tableau plus bas, trois passages | autres rôles non mesurés |
| L5F-159 | fait, écart écrit | première ligne en 1,4 à 1,9 s (3 s permises) ; 26 requêtes au plus avant elle (20 permises) | la coque, hors CRM |
| L5F-160 | fait | `LeadsPage.parcours.test.jsx`, « la première page d'abord » | rien |
| L5F-161 | fait | `useApprobationsCount.test.jsx`, « L5F-161 » ; relevé : 0 requête doublée, identité lue une fois | la liste de fichiers de la tâche est périmée : la cause était `src/hooks/useApprobationsCount.js` |
| L5F-163 | fait | `groupesUrgence.test.mjs` et `LeadsPage.vueATraiter.test.jsx`, « L5F-163 » | rien, voir « Contrôle E » |
| L5F-165, 169, 175, 176, 180, 251, 252, 254, 255, 256 | fait | tests cités au tri | rien, voir « Contrôle E » |
| L5F-167, 171, 178, 179 | mesuré, seuil non tenu | voir « Densité » | texte à faire accepter par Reda |
| L5F-170, 249 | fait | l'écran lit déjà `jours_ouvres_retard` (`carteLead.js`, `prochaineActionListe.js`) | textes coupés de L5F-170, voir « Contrôle E » |
| L5F-177, 253 | fait pour la liste et le kanban | `LeadsPage.gestes.test.jsx` | la fiche (`useLeadDraft.js`) |
| L5F-184 | fait | `LeadsPage.parcours.test.jsx`, « après une création » : 3 cas ; `e2e/helpers.js` | rien |
| L5F-186 | fait | 0 texte sous 4,5 pour 1 sur liste et kanban (1440, 1366, 390) ; contour de la recherche 3,19 | contour à montrer à Reda |
| L5F-187 | fait | légende de la carte stylée ; « Nouveau lead » bleu nuit au téléphone aussi (il était doré) ; tests dans `LeadsBoardFeuilleStyle.test.mjs` | rien |
| L5F-188 | fait en partie | squelette aux colonnes réelles, rien avant 1 s : `LeadsPage.etats.test.jsx` | « Par étape » au-delà de 50 leads, voir plus haut |
| L5F-189 | fait pour la liste, la carte et la file WhatsApp | `ListView.rendu.test.jsx`, `CallNudgeDesktop.ez2.test.jsx` ; numéro entier à 1280, 1366, 1440, 1600 et 1920 | rien dans mon périmètre |
| L5F-205 | fait | un commit par composant ; 1 213 tests passent | les renvois d'une ligne dans `pages/crm/leads` partent quand la fiche importe le nouveau chemin |
| L5F-248 | fait par la session serveur, `2fba1ce86e` sur `l5-crm-fiche/lot-3-serveur` | lu dans son historique, pas rejoué ici | à réunir avec ce lot |
| « 3 devis » en sombre | fait | `LeadsBoardFeuilleStyle.test.mjs`, « pastille « N devis » » ; relevé à l'écran : texte clair sur fond nuit | le clair ne change pas |
| « Depuis » coupé dans Clients | fait à 1366, 1440 et 1920 | `ClientList.test.jsx`, « ne passent pas sous la colonne figée » ; mesuré : 1 134 px de tableau pour 1 134 visibles | à 1280 il manque 80 px. Des noms ou ICE longs élargissent le tableau |
| Bouton « Nouveau lead » du téléphone (78 px) | pas changé | la réserve de 78 px vient de `.layout-content` ; laisser passer les cartes dessous ne montrerait pas une carte entière de plus, le bouton (143 × 52) la couvrirait | le déplacer dans la barre du haut : au choix de Reda |
| Trois cartes à 1366 | pas changé | voir « Densité » | retirer une information de la carte : au choix de Reda |
| L5F-270 | périmé | note de suivi, `TACHES.md:1508` | rien |
| L5F-291, 299 | livrés au lot 2 | `RAPPORT-LOT-2-ECRAN.md` | rien |

## Requêtes à l'ouverture (L5F-158, L5F-159)

| Page | 1re ligne, trois passages | Requêtes de données avant elle | Doublées |
|---|---|---|---|
| Liste | 1,89 · 1,84 · 1,88 s | 26 · 26 · 26 | 0 |
| Par étape | 1,45 · 1,88 · 1,86 s | 26 · 26 · 26 | 0 |

- 17 viennent de la coque de l'ERP (cloche, thème, entités, maintenance…) : hors de mon périmètre, à donner à leur propriétaire.
- 5 viennent de la liste : première page, compteurs, canaux, vues enregistrées, probabilités.
- 4 ne partent qu'une fois la première page reçue (L5F-160) ; elles tombent pendant son dessin, d'où 26 et non 22.
- Un seul compte, administrateur. La tâche demande trois passages par rôle.

## Densité (L5F-167, 171, 178, 179)

| Format | Lignes ou cartes entières | Demandé |
|---|---|---|
| Liste 1440 × 900 | 15 | 16 |
| Liste 1366 × 768 | 12 | 13 |
| Par étape 1440 × 900 | 4 | 5 |
| Par étape 1366 × 768 | 3 | non fixé |
| Téléphone 390 × 844 | 5 | 8 |

Texte proposé : « la maquette, moins les 53 px de l'en-tête de l'ERP : 15 et 12 lignes, 4 cartes à 1440, 3 à 1366 ». Pour le téléphone, l'en-tête n'explique pas tout l'écart (5 pour 8) : les barres du haut et du bas comptent aussi.
« Par étape » à 1366 : je garde la carte entière (3 par colonne). En montrer plus demanderait de retirer une information.

## Décisions prises, visibles à l'écran

1. Après une création, la fiche du lead s'ouvre, saisie express comprise. « Créer un autre » n'ouvre rien.
2. Un lead s'écrit partout « nom prénom ». Les fenêtres d'archivage et de suppression et le cockpit écrivaient « prénom nom ».
3. Une vue garde son dernier nombre exact quand « Archivés » est ouvert. Il s'efface dès qu'on écrit sur un lead ou qu'on change un autre filtre. Un changement fait par un collègue n'est vu qu'à la relecture.
4. Pendant la première seconde, seul « Lecture des leads… » s'affiche (L5F-312), puis le squelette.
5. À 1366, la colonne Téléphone perd sa marge droite pour montrer le numéro entier.

## Tests dont l'attente a changé, et pourquoi

- `LeadsPage.etats` « créer un lead relit la liste » devient « ne relit que lui » : demandé par L5F-184.
- `LeadsPage.gestes`, `LeadsPage.serveurLent` (saisie express) : la fiche est maintenant ouverte devant la liste.
- `e2e/helpers.js`, `e2e/parcours-budget.spec.js` : vérifient que la fiche s'ouvre, puis la ferment.
- `VX95ForgivenessKanbanArchive`, `ListView.rendu`, `CallNudgeDesktop.ez2`, `ListView.confirmMaison` : nouveau message d'annulation, format du numéro, ordre du nom.

## Défaut trouvé en route, corrigé

L'envoi WhatsApp en masse ne proposait que la première page des modèles de message. Le défaut existait avant ce lot ; la garde `check_liste_page1` l'a vu quand la lecture a changé de fichier. Toutes les pages sont lues maintenant : `LeadsPage.gestes.test.jsx`, modèles servis page par page.

## Chez les autres sessions

- Nom du lead (L5F-155) ou commentaires morts : `stages.js:144,211,469`, `CadenceFrise.jsx:66`, `relances/datesSuivi.js:8`, `IdentityRail.jsx`, `SectionContact.jsx:119`, `DevisTab.jsx:229`, `LeadWorkspace.jsx:724,799`, `useLeadDraft.js:427`.
- `LeadWorkspace.jsx` : la liste compte sur `onSaved()` sans argument, puis `onClose()`, à la création. Garder cet ordre.

## Vérifications

- Code final, réuni avec la fiche : 5 030 tests d'écran passent, 1 échoue (`ChiffresDossier`, ci-dessus) ; eslint sans erreur ; build réussi. `node --test` : 4 660 passent, 0 échec, avant la dernière réunion seulement.
- Playwright, Chromium, code final : 29 passent, 1 ignoré, 3 échouent, tous liés à ma base d'essai de plus de 50 leads :
  - `leads-density:206`, « Par étape », ordinateur et téléphone : rouges aussi sur la version d'avant ;
  - `leads-density:749`, barre de sélection : 8 passages sur 9. Cause probable : le test défile jusqu'en bas avant que les pages suivantes arrivent.
- Gardes de la CI lancées en entier : mes fichiers n'en font échouer aucune. Restent les rouges ci-dessus, `lint-imports` (outil absent ici) et 2 cas de `test_ci_guards`, déjà rouges en local avant ce lot.
- Safari mobile : non joué, ce navigateur manque ici.
