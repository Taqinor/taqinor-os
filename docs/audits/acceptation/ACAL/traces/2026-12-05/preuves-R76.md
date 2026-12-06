# Preuves en direct — R76 : Électrique et « Prêt à envoyer ? » (SIMULE)

- Code servi : `702c2e3f5` (main, lot 21 compris). Pile de revue : front http://127.0.0.1:5251, API :8041, compte `anon_admin`.
- Date : 06/12/2026. Relecteur neuf. Les corrections du lot 22 (`dev-lot22`) ne sont PAS servies.
- Scripts, réponses API et captures : `C:/dev/taqinor-pile-revue/tmp/preuves/R76/` (chemins ci-dessous relatifs à ce dossier).
- Aucun réglage société écrit, aucun catalogue écrit, aucun devis envoyé. Simulations lancées une à une (journal `sim_<id>.log.json`).

## Objets créés (à nettoyer plus tard)

| objet | id | origine |
|---|---|---|
| lead « Preuve-R76 a » | 1804 | — |
| lead « Preuve-R76 b » | 1805 | même ville / repère que le lead du calepinage 241 |
| lead « Preuve-R76 c » | 1806 | idem |
| lead « Preuve-R76 d » | 1807 | — |
| calepinage 532 | copie de 294 sur lead 1804 | ACAL1300, 1512, 1550, 1729 |
| calepinage 533 | copie de 241 sur lead 1805 | ACAL1253 (copie) |
| calepinage 535 | copie de 533 sur lead 1806 | ACAL1253 (copie de copie) |
| calepinage 534 | copie de 1 sur lead 1807 | ACAL1666 |

Écritures faites sur ces copies (toutes sur MES objets) :
- 532 : `POST entree-electrique {phases:1}` (ACAL1512) ; aller-retour `arret_rapide` oui → non → oui (ACAL1550), état final « oui ».
- 534 : batterie désignée `{produit:1161, packs:1}` à la carte Électrique, puis déclaration Secours (2 appareils, 4 h), puis Effacement de pointe (seuil 1,2 kW) — état final Effacement de pointe.
- Simulations : 533 (jobs 654 échec, 656 fini), 535 (jobs 652-653 échec, puis résultat présent), 534 (essai 1, jobs 657 et 658 : tous en échec ; voir ACAL1666).

Les numéros du plan (1, 9, 1899, 1992, 1997) : 1992, 1997, 1899 n'existent plus sur la pile (404) ; 9 n'a plus d'onduleur lu
sur un devis (désigné à la main). Équivalents pris : dits à chaque tâche.

## Verdicts

### ACAL1300 — ordre v2 de l'étape Électrique, Batterie sous le Schéma, thème sombre — PROUVEE

- Geste : ouvrir 532 à l'étape Électrique, 1440 × 900, clair puis sombre (`e2.mjs`, `e2.out`) ; ouvrir « Comparer » ; cliquer « Voir » du schéma ; ouvrir 534 (onduleur hybride) pour la carte Batterie (`e5.mjs`).
- Vu (ordre DOM et écran) : `cal-pret-a-envoyer` « Prêt à envoyer ? 6 points à régler » → `cal-elec-onduleur` → « Comparer avec 2 autres onduleurs » → « Contrôles · 4 bons sur 10 » → `cal-elec-schema-voir` → `cel-avances` (Réglages avancés). En-tête « Étape 3 sur 5 », « Le raccordement », bouton « Voir les résultats → ».
  Captures : `1300_light_01_haut.png`, `1300_light_02_defile.png`, `1300_light_06_comparer_ouvert.png`.
- Sombre : `data-theme="dark"`, fond `oklch(0.157 0.028 270)`, texte lisible, même ordre. Captures : `1300_dark_01_haut.png`, `1300_dark_03_defile.png`.
- Batterie (534, hybride) : ordre `cal-pret-a-envoyer` → `cal-elec-onduleur` → `cal-elec-schema-voir` → `cal-elec-batterie` (« Batterie / Aucune ») → `cel-avances`. Capture `1300_light_08_batterie_534.png`.
- Maquette `maquettes-v2/Electrique.dc.html` rendue (`1300_maquette_light.png`, `1300_maquette_dark.png`) : même ordre. Écarts sans gravité : le produit dit « Contrôles · 4 bons sur 10 » (maquette « Contrôles · 4 bons ») ; la carte « Prêt à envoyer ? » est longue (6 points).
- « Voir » ouvre au CENTRE « Schéma électrique — Des panneaux jusqu'au réseau », colonne droite « Le schéma électrique » avec Légende et Cartouche (`1300_light_07_schema_voir.png`).
- Réseau à l'ouverture : aucune requête d'écriture (seulement vitals et `evaluer-electrique`, en lecture).

### ACAL1512 — Raccordement, « Régime de l'onduleur face au branchement » — PROUVEE

- Geste : sur 532, `POST entree-electrique {phases:1}` (onduleur triphasé), puis Réglages avancés → Raccordement.
- Vu (mot pour mot, `1512_02_regime.png`) : « Régime de l'onduleur face au branchement / Bloquant / onduleur triphasé sur un branchement saisi à 1 phase : ce raccordement est impossible en l'état. Corrigez « phases » si l'abonnement est en réalité triphasé, ou retenez un onduleur monophasé. / saisie — phases (Saisies électriques) ».
- Identique à `evaluer-electrique` (`1512_evaluer_electrique_532.json`) et à la réponse Raccordement (`1512_raccordement_532.json`) : bloquant, source « saisie — phases ».

### ACAL1550 — arrêt rapide « Oui » à l'écran et à l'API — PROUVEE

- Geste : 532, Réglages avancés → Décisions.
- Vu : le sélecteur lit « Oui », options « Non renseigné / Oui / Non » (`1550_01_decisions_oui.png`) ; API `entree.protections.exigences.arret_rapide = "oui"` (`1550_entree_532_apres.json`).
- Aller-retour d'enregistrement (`e4`) : choisir « Non », « Enregistrer les décisions » → corps posté `{"protections":{"ajouts":[],"ecartes":[],"exigences":{"arret_rapide":"non"}}}` ; rechargé, le sélecteur lit « non » (`1550_03_relu_non.png`) ; remis à « oui », l'API relit « oui ».
- Observation : le libellé affiche d'abord « Arrêt rapide » puis devient « Coupure d'urgence DC / arrêt rapide exigé ? » quand `evaluer-electrique` répond (`1550_01` contre `1550_03`) : le libellé change sous les yeux de l'utilisateur.

### ACAL1709 — ligne orange avec « Resynchroniser le devis » — DEFAUT (corrigé au lot 22 `e490388d6`, non servi)

- Geste : calepinage 473 (devis 705, devis en règles d'avant le 21/11), étape Documents, lecture seule, aucun POST.
- Vu (`1709_01_documents_473.png`, `1709_02_un_seul_chiffre_473.png`) : la ligne « Un seul chiffre de production — Ce devis garde la production standard de la ville (règles d'avant le 21/11) » a une icône (i) GRISE, aucun bouton, et elle est rangée dans le pli fermé « Autres contrôles — 3 bons · 2 pour information ». « Resynchroniser le devis » n'existe qu'en bouton de page (en-tête et bas), pas sur la ligne.
- Attendu : ligne orange portant « Resynchroniser le devis », jamais grise sans geste.
- Servi : `backend/django_core/apps/calepinage/services/pret_a_envoyer.py::controle_un_seul_chiffre` (l. 1046) rend la ligne en information.

### ACAL1729 — clavier du « ? » (`.cdoc-aide`) — PROUVEE (sur le groupe Électrique)

- Geste : 532, étape Documents ; Tab jusqu'au premier `.cdoc-aide` (« Pourquoi : Dossier électrique » — le groupe Toit est plié « Toit — 6 bons », même composant `GroupesPretAEnvoyer.jsx::Pourquoi`), puis touches (`e4.mjs`, `e4.out`).
- Vu (aria-expanded après chaque touche) : départ false ; Entrée → true, bulle ouverte, focus dans la bulle ; Échap → false, bulle fermée, focus revenu sur le « ? » ; Espace → true ; Espace à nouveau (focus dans la bulle) → reste true ; Entrée → true ; Échap → false. Captures `1729_02` à `1729_05`.
- Lecture de « le rebascule » : Espace ouvre comme Entrée. Si le plan voulait dire « Espace referme », ce n'est pas le comportement servi (le focus part dans la bulle) — à trancher par l'orchestrateur, pas un défaut vu par l'utilisateur.

### ACAL1253 — la copie reprend le matériel — PROUVEE (avec observations)

- Geste : dupliquer 241 → 533 (lead 1805), puis 533 → 535 (lead 1806) ; GET export de chaque copie ; simuler 533 (job 656) ; comparer les P50.
- Export (`1253_export_533.json`, `1253_export_535.json`) : 533 porte `saisies.onduleur_repris = {calepinage:241, onduleur_produit:1065}` ; 535 porte `{calepinage:533, onduleur_produit:1065}`. Entrée : `onduleur_produit 1065`, `materiel.onduleur.provenance = "explicite"` (`1253_entree_533.json`, `1253_entree_535.json`).
- P50 (`q533.json`, `res_241.json`, `res_533.json`, `res_535.json`) : 241 = 7 580,4 kWh ; 533 = 7 580,4 kWh ; 535 = 7 580,4 kWh. Identiques : plus de « + 1,9 % ».
- Écran (`1253_ecran_533.png`, regardé) : carte « Onduleur hybride Deye 5kW Monophasé / 5 kW · 2 entrées », « Comparer avec 1 autre onduleur ». AUCUN mot « repris », « copie » ou « original » à l'écran (`e8.out`, `repris: []`) — la note de livraison du 26/11 dit « marqués « repris » » ; l'utilisateur ne voit pas d'où vient l'onduleur. Voir « Autres observations ».
- Texte du plan à amender : l'onduleur de la copie est bien celui de l'original (1065), désigné explicitement ; la copie peut le changer. Amendement à porter par l'orchestrateur (« celui de la copie s'il convient »), je ne touche pas au plan.

### ACAL1666 — Effacement de pointe sans mention de réserve de secours — côté saisie PROUVEE ; côté résultat NON-JOUEE (simulation en échec 3 fois)

- Geste (`e7.mjs`, `e7.out`) : 534 (copie de 1, onduleur hybride), carte Batterie : choisir « Batterie Deye BOS-B Pro haute tension — 16 kWh » → POST `{"batterie":{"produit":1161,"packs":1}}` (`1666_01_batterie_designee.png`). Onglet Batterie : Stratégie Secours, 2 appareils, durée 4 h, Enregistrer → « Déclaration enregistrée. », « Réserve déduite : non calculée. Enregistrez puis relancez la simulation. » (`1666_03`, `1666_04`). Puis Stratégie « Effacement de pointe », seuil 1.2, Enregistrer (`1666_05_pointe_enregistre.png` : champs secours masqués, « Déclaration enregistrée. »).
- Corps posté au passage à Effacement de pointe : `{"batterie":{"packs":1,"produit":1161,"appareils":null,"strategie":"peak_shaving","duree_secours_h":null,"reserve_backup_kwh":null,"seuil_effacement_kw":1.2}}` — les appareils ne sont plus postés. Rangé : `appareils: null` (`1666_entree_534.json`).
- Retour à « Secours » sans enregistrer (`e9.mjs`, `e9.out`) : stratégie relue « Effacement de pointe » ; passer à Secours, saisir un appareil « Essai R76 » 0.3 kW et une durée 3, passer à Effacement de pointe (champ appareil absent), revenir à Secours → l'appareil et la durée sont toujours là (`1666_08_retour_secours_non_enregistre.png`, regardé). Aucune requête d'écriture pendant ces gestes (`posts: []`), entrée relue inchangée (`appareils: null`, `peak_shaving`). PROUVEE.
- Côté résultat : NON-JOUEE. Trois simulations de 534 lancées une à une, toutes en échec à 5 % : essai 1 (`sim_534_essai1.log.json`), job 657 (`sim_534_essai2.log.json`), job 658 (`sim_534.log.json`), message du job : « La simulation a échoué sur une erreur inattendue du serveur : relancez-la ; si cela se reproduit, signalez-le à l'administrateur. » Le résultat de 534 reste `simule:false`, `calcule_le:null` (`res_534.json`), donc aucun bloc batterie à lire. L'écran de l'onglet Batterie ne montre que « Réserve déduite : non calculée. Enregistrez puis relancez la simulation. » quand on repasse en Secours (`e9.out`, `mentionReserve`) et, en Effacement de pointe, aucune mention « Réserve de secours déduite » (`1666_06_onglet_apres_sim.png`, regardé) — mais sans résultat calculé ce n'est pas la preuve demandée.
- Observation vue (`1666_06_onglet_apres_sim.png`) : bandeau « simulation périmée : le document ou un réglage de la société a changé depuis le calcul du 06/12/2026 » alors qu'aucun calcul n'a abouti sur 534 (`simule:false`, `calcule_le:null`). Le motif vient de `backend/django_core/apps/calepinage/services/electrique.py` (l. 1594-1612, `hash_entree` d'une simulation rangée différent de l'empreinte) ; d'où vient ce `hash_entree` (copie de 1, ou job en échec) : à vérifier.
- Observation vue (`1666_08`) : en Secours, « Seuil d'effacement (kW) 1.2 » reste affiché à côté des appareils (champ d'une autre stratégie) ; sans effet sur le corps posté prouvé ci-dessus.

## Défauts nouveaux (hors clauses, vus à l'écran)

### D1 — Schéma : « (arrêt rapide) » illisible, recouvert par « entrée 1 »
- Geste : 532, étape Électrique, « Voir » du schéma, zoom (`1300_light_09_schema_zoom.png`).
- Vu : le libellé « Coupure d'urgence DC (arrêt rapide) » (x 491–706) déborde de sa boîte « Coffret côté panneaux » ; l'étiquette « entrée 1 » (x 647–689, y 383) est imprimée par-dessus : « (arrêt rapide) » ne se lit pas.
- Attendu : libellé contenu dans sa boîte, aucune étiquette superposée.
- Servi : `frontend/src/features/calepinage/SchemaUnifilairePanel.jsx` (texte venant de `backend/django_core/apps/calepinage/services/protections.py`). Aucun commit du lot 22 sur ce fichier.

### D2 — Rail : « Panneaux » dit « fait » à l'étape Électrique et « 1 à régler » à l'étape Documents, au même moment
- Geste : 532, étape Électrique puis étape Documents, sans rien modifier.
- Vu : Électrique (`1300_light_01_haut.png`) : Panneaux coché (fait). Documents (`1729_03_entree.png`, `1729_06_documents_sombre.png`) : « Panneaux • 1 à régler » (ligne « Ombrage proche chiffré — Omis »).
- Attendu : le rail compte la même chose quelle que soit l'étape ouverte.
- Servi : `frontend/src/features/calepinage/RailGuide.jsx` (l. 23-36) compte depuis la liste « Prêt à envoyer ? » LUE, filtrée sur l'électrique à l'étape Électrique, complète à Documents. Aucun commit du lot 22 sur ce fichier.

## Autres observations

- Simulations : jobs 652, 653, 654, 655, puis 657, 658 (et l'essai 1 de 534) en échec à 5 % avec « La simulation a échoué sur une erreur inattendue du serveur : relancez-la ; si cela se reproduit, signalez-le à l'administrateur. » ; la relance a abouti (job 656). À noter : le résultat de 533 portait déjà `calcule_le 02:14:29Z` AVANT le lancement du job 656, et le job 656 rend ce même `calcule_le` avec `deja_calcule:false, duree_s:106` — à vérifier (un calcul a abouti sans job « done » visible, ou l'horodatage n'est pas celui du job).
- Copie de copie : 535 perd `nombre_onduleurs` (533 : 1, 535 : null) ; la copie ne reprend pas `phases`. Sans effet sur le P50 ici.
- 357 et 22 : une ligne `info` sans geste dans « Prêt à envoyer ? ».
- Console : deux « Failed to load resource: … 403 » à chaque chargement de page (ressource non identifiée).
- Étape Documents : la liste met plus de 5 s à s'afficher (squelette) ; les cartes de la colonne droite s'étirent inégalement, grands vides (`1729_06`, `1709_02`) — à vérifier sur d'autres calepinages.
- Libellé de l'arrêt rapide qui change à l'arrivée d'`evaluer-electrique` (voir ACAL1550).
- ACAL1253 : aucune mention à l'écran que l'onduleur est « repris » de l'original (la note de livraison l'annonce).
- À la remise de la trace : aucune simulation en cours (job 658 « failed », `simulation_automatique.en_cours:false` sur 534 ; jobs 656 « done »).
- Captures `1666_04` et `1666_08` : la capture d'élément a recollé l'en-tête collant au milieu de l'image (artefact de l'outil de capture, pas de l'écran).
