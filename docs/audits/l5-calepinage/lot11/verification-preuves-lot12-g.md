# Vérification des preuves du rejeu L9 (lot 12, vérificateur g)

Portée : lecture seule. Je n'ai rien rejoué en direct (pas de pile de revue) et je n'ai lancé aucun test.
Sources :
- trace `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-L9.md` ;
- captures et JSON de `C:/dev/taqinor-pile-revue/tmp/preuves/L9/` ;
- lignes ENTIÈRES de `docs/plans/PLAN_AUDIT_CALEPINAGE.md` ;
- code de la branche `calepinage-l5-lot-11-22be67`.

Ce document ne contient ni montant ni nom de client. Les seuls chiffres cités sont des productions (kWh), des longueurs (m) et des numéros de module.

---

## A. Les trois tâches déclarées PROUVEE

### ACAL1253 (plan l.1422) — NON COCHABLE

| Clause | Vue ? | Preuve |
|---|---|---|
| T1 : la copie reprend le matériel de l'original comme désignation explicite de l'entrée | OUI | `a1253_pre.json` : copie cal 144 `entree.onduleur_produit` = 1065, `nombre_onduleurs` = 1, `materiel.onduleur.provenance` = « explicite » ; original cal 80 `entree.onduleur_produit` = None. Code : `services/variantes.py::_resultat_de_la_copie` (l.419-444). |
| T2 : « que l'original lisait sur son devis » (le Given) | NON, et cette clause est caduque | `a1253_pre.json` : l'onduleur de l'original vient du **moteur** (`materiel.onduleur.provenance` = « moteur », 1065). Le devis retenu de l'original porte un AUTRE onduleur (1055). Depuis ACAL2013, la simulation ne lit plus le devis : le cas « matériel lu sur le devis » n'existe plus. Le rejeu a donc prouvé « la copie reprend l'onduleur de la conception de l'original », pas le libellé. Le porteur du produit doit réécrire la ligne. |
| T3 : provenance « copie de l'original » | NON | `a1253_pre.json` : `grep -c repris` = 0. `h1253.json` : `orig_copie` et `copie_copie` = null. L'API sert « explicite », parce que `services/electrique.py::resoudre_materiel` (l.1063-1115) ne connaît que explicite / moteur / pose et ne lit pas le marqueur `CLE_ONDULEUR_REPRIS` (`variantes.py` l.389). Ce marqueur n'est servi que par l'export (`export_projet.py` l.407-419, `saisies.onduleur_repris`). Le mot « repris de l'original » n'apparaît que dans des phrases de refus ou d'écart (`devis.py` l.1169, `devis_retenu.py` l.239). **Geste manquant** : GET de l'export du projet de la copie, montrant `saisies.onduleur_repris = {calepinage: <original>, onduleur_produit: 1065}`. Sinon, le porteur doit acter que « explicite » plus le marqueur d'export suffisent, et corriger le libellé. |
| T4 : la simulation de la copie égale celle de l'original à conception égale | OUI | `sim_80_144.json` et `poll_144.json` : P50 identique, rendement identique (1767). P90 à 0,1 kWh d'écart (arrondi). Capture `h1253_copie_resultats.png`. |
| Persistance : relire la copie ⇒ même onduleur | OUI (écran) | `h1253_copie_electrique.png` : « Onduleur hybride Deye 5kW Monophasé ». |
| Fini quand : la copie du calepinage **9** simule avec son onduleur | NON (autre sujet) | Le rejeu a utilisé le cal 80, pas le cal 9. La preuve en direct « dupliquer le 9 » n'a pas été jouée. **Geste manquant** : dupliquer le 9 vers un autre lead, simuler, comparer P50. |

Verdict : T1, T4 et la persistance sont vus. T3 (le libellé de provenance) et le Fini-quand sur le cal 9 ne le sont pas, et T2 est caduc. → **NON COCHABLE**.

### ACAL1317 (plan l.1481) — cochable, avec une réserve

| Clause | Vue ? | Preuve |
|---|---|---|
| Poser l'onduleur sur la carte (Électrique) | OUI | `b1317_2_pose.png` : étiquette « Onduleur 1 », boutons Déplacer et Retirer, message « Onduleur placé : le tracé du câble a suivi… ». |
| Déplacer | OUI | `c1317.json` : l'équipement eq1 (type onduleur, source « saisie ») change de lat/lng au second déplacement. |
| Enregistrer, puis rouvrir ⇒ identique | OUI | `c1317.json::api_recharge` : mêmes lat/lng après rechargement. |
| Longueur de câble tirée de la position, affichée sur la pastille | OUI, après rechargement | `b1317_5_rechargement.png` : 8 m ; `d1317_recharge_15s.png` et `d1317.json` : 11 m à 3, 8 et 15 s. Mon calcul sur les 4 points du tracé dc donne ≈7,97 m avant et ≈10,97 m après le déplacement, cohérent. |
| « vérifié à l'écran et à l'API » | OUI | Voir les captures et `c1317.json`. |

**Réserve** : 9 s après Enregistrer, SANS rechargement, la pastille dit encore « à mesurer à l'enregistrement » (`c1317.json::lon_enregistre`). Le code devrait l'avoir rafraîchie :
- `EtapeElectrique.jsx` l.178-181 et l.236-242 : `cableEnAttente = onduleur.aGeste && (onduleur.aEnregistrer || !resultatAJour)`, et le résultat est relu sur la clé `enregistreLe` ;
- `onduleurSurCarte.js` l.103 ;
- le test `VerdictElectrique.test.jsx` l.1461-1476 attend la longueur sans rechargement.

Cause non établie : soit la relecture est plus lente que 9 s, soit `enregistreLe` n'est pas repris. **Geste manquant** : attendre le libellé « Enregistré à », puis lire la pastille sans recharger. Si elle reste « à mesurer », c'est un défaut.

Observations : le message du bas est tronqué, et les phrases du HUD sont collées sans espace.

### ACAL1813 (plan l.1803) — NON COCHABLE

| Clause | Vue ? | Preuve |
|---|---|---|
| Aucun voile à 3 s sans geste (téléphone) | OUI, avec réserve de mesure | `m1813.json` (WebKit, iPhone 13, 390×664) : opacité 0 à t3, t9 et t15. Réserve : l'horloge part à l'apparition du canevas (`tcanvas` = 14 189 ms après la navigation), donc « 3 s » ≈ 17 s après l'ouverture. Les captures à 3, 9 et 15 s ont le même md5. |
| Le voile n'apparaît qu'après un glisser à un doigt | OUI (glisser synthétique) | `m1813.json` : opacité 1 pendant le glisser `TouchEvent`, 0 deux secondes après. |
| Borné à la carte, sous le tiroir et le bandeau | OUI | `m1813_pendant_glisser.png` ; le rectangle mesuré est égal à celui de la carte ([0,245,390,355]). Correctif : `frontend/src/styles/roofbuilder.css` l.153 (`isolation: isolate`, commit f7295b76b). |
| Jumeau `HabillageClient` « vérifié dans la même tâche » | **NON** | Aucune capture ni mesure de la vue client. **Geste manquant** : « Montrer au client » sur WebKit iPhone 13, opacité à 3, 9 et 15 s, puis un glisser. |
| Constat : « la bulle de consigne est coupée par la barre d'outils » | **NON réglé** | `m1813_pendant_glisser.png` : « Utilisez deux doigts pour déplacer la carte » est coupé par la barre d'outils (« Modifier une chaîne / Placer l'onduleur ») et par les boutons de zoom. Cela relève de la classe K-COUCHE-FIXE (ACAL1824). |

Autres remarques :
- le commit f7295b76b écrit lui-même « NON ÉTABLI : l'affichage au chargement sans geste n'a pas été reproduit » ;
- le toast « Installer Taqinor OS » recouvre le tiroir pendant la mesure.

Verdict : **NON COCHABLE**. Le jumeau n'a pas été vu, et la bulle reste coupée.

---

## B. ACAL1720, clause 2 — défaut CONFIRMÉ ; la tâche n'est PAS livrée

### Ce que montrent les preuves
- `a1720_plan_pose.pdf`, page 2 : numéros 1…9.
- `b1720_plan_pose.pdf`, page 2, après « Retirer un panneau » (9 → 8) puis Enregistrer : numéros **10…17**.
- `c1720_layout.json` (cal 155) : n = 10..17 à cx −4,849..4,412, cy 0,395.
- Le cal 147 (autre copie du 9) a n = 1..9 à cx −5,349..5,235, cy 0,895.
- **Les 8 positions ont toutes bougé (≈0,5 m)** : le pan a été repavé, il n'a pas perdu un seul module. La capture `b1720_1_retire.png` le confirme : 8 panneaux recentrés.

### La cause, dans le code
1. `frontend/src/features/calepinage/atelier/coque/etapes/panneaux/constructeur.js::retirerUnPanneau` (l.248) :
   ```
   retirerUnPanneau: (pose) => (Number.isInteger(pose) && pose >= 2 ? gestes.besoin(pose - 1) : false)
   ```
   Elle passe par `gestes.besoin` (l.237-242), qui écrit dans `rp9-need-input`. Le bouton guidé (`EtapePanneaux.jsx::RetirerUnPanneau`, l.385-396) ramène donc le **besoin** à N−1, et le script **repave tout le pan** : aucun emplacement (`cleEmplacement(cx, cy)`) n'est conservé.
2. `apps/web/src/scripts/roofPro11/numerotation.ts::creerRegistre().appliquer` (l.509-519) passe toujours l'historique engagé :
   ```
   attribuerNumeros(poses, historiques.get(panId) ?? HISTORIQUE_VIDE, …)
   ```
   Dans `attribuerNumeros` (l.257-347), chaque clé nouvelle reçoit `max(plafond, depart−1, …pris) + 1`. Avec un plafond de 9, les 8 nouvelles clés reçoivent 10…17.
3. La remise à zéro sur un repavage complet a été écrite (309dbbb58), puis **annulée** (8b98700c4 « Revert … ACAL1720 »). Les commits « suite ACAL1720 » qui ont suivi (13b161242, 5dcce944e, c7a8e4ce0, 15f6161fb, 452785ef3, 2ad905b9c) ajoutent les numéros provisoires, le plafond stocké et la ligne manuelle orpheline. **Aucun ne remet la remise à zéro.** La ligne du plan dit toujours BLOCKED « retirée du lot 7 ».

### Requalification
- Ce qui a été joué est un repavage complet. La règle tranchée sur la ligne du plan dit : « un repavage COMPLET remet l'historique à zéro ». Le résultat attendu était donc 1…8, et c'est en fait le défaut de la **clause 1** (le repavage) qui est observé, avec le geste guidé.
- La clause 2 (« retirer un module en gardant les autres laisse son numéro vacant ») n'a **pas** été jouée avec le bon geste. **Geste manquant** : en mode Expert, retirer un seul module sans toucher aux autres, enregistrer, vérifier que les autres numéros sont gardés et qu'un numéro est vacant.
- La preuve « 1…9 » de la clause 1 ne discrimine pas : les 9 emplacements de « Le plus de panneaux » sur la copie coïncident avec les 9 emplacements engagés. Le montage ne pouvait pas échouer.

### Plus petite correction
1. Remettre dans `numerotation.ts::creerRegistre().appliquer` les lignes de 309dbbb58 (environ 8 lignes) :
   ```
   const deja = historiques.get(panId) ?? HISTORIQUE_VIDE;
   const remplacee = deja.plafond >= 1 && poses.length > 0 && typeof convention.depart === 'number'
     && !poses.some((m) => deja.numeros.has(cleEmplacement(m.cx, m.cy)));
   … attribuerNumeros(poses, remplacee ? HISTORIQUE_VIDE : deja, …)
   ```
   Il faut l'adapter au paramètre `provisoires.get(panId)` ajouté depuis.
2. Dans le **même** changement, et c'est la condition écrite sur la ligne BLOCKED, signaler ou purger l'affectation manuelle des chaînes du pan repavé :
   - côté serveur, `backend/django_core/apps/calepinage/services/chaines.py::_affectation_obsolete` (l.1647) ou `_reancrer_par_position` (l.1585) ;
   - 452785ef3 marque déjà « orpheline » une ligne dont le centre n'a plus de module à moins d'un demi-pas ;
   - avec un décalage d'≈0,5 m, il n'est **pas** établi que ce seuil attrape le repavage. Ce point est à tester.
3. Ajouter un test dans `numerotation.test.ts` (repavage complet ⇒ 1…N ; retrait d'un module ⇒ numéro vacant).
4. Décision du porteur : le bouton guidé « Retirer un panneau » doit-il rester un repavage (et donc donner 1…8 après la correction) ou devenir un vrai retrait d'un module, qui garde les autres et laisse un numéro vacant ? La correction 1 seule rend 1…8, pas le « numéro vacant » que le relecteur attendait.

---

## C. Observations

### C(1) — `cible_factures` nul avec un `refus` vide (cal 12)

**Preuve** : AUCUNE réponse `cible-factures` du cal 12 n'est conservée. `l2012.json` liste seulement le cal 12 comme sans lead, avec `layout_nb_panneaux` = null. L'observation n'est donc pas adossée à une réponse d'API gardée.

Le service `views/toiture_lead.py::cible_factures_servie` (l.167-175) appelle `cible_factures_et_refus` (l.95-114), qui se termine par `return None, str((cible or {}).get('refus') or '')`. Les chemins qui rendent les deux champs vides :

| # | Chemin | Statut |
|---|---|---|
| a | `services/devis_retenu.py::cible_de_la_conception` l.164-166 : **ni conception ni lead** ⇒ `return None` (commenté « comme avant ») ⇒ refus '' | Le plus probable pour le cal 12 (pas de pose), **non vérifié**. Il **contredit le titre** d'ACAL2012 (« une conception absente rend un refus nommé du moteur »). |
| b | même fonction : `appel_offre_id` présent, ou pas de société ⇒ None | Possible, non vérifié. |
| c | même fonction : conception incomplète dont le refus n'a pas de `message` ⇒ `_refus('')` | Possible si le moteur rend un refus sans message. |
| d | Sans lead, conception complète ⇒ source « conception » (`_source_de_la_taille`, l.121) ⇒ cible servie, refus '' | Voulu : `tests/test_acal_cible_lead.py::test_sans_lead_la_conception_du_calepinage` (l.231-247) asserte `cible_factures: None, refus: ''` sur ce cas. |

La phrase nommée existe déjà : `services/devis.py::taille_non_dimensionnee` (l.447-472), « Calepinage sans lead : aucune facture ne dimensionne le système. ». Elle n'est pas servie par `cible-factures`.

**Plus petite correction** : dans `toiture_lead.py::cible_factures_et_refus`, quand `cible is None` et qu'il n'y a pas de lead, rendre cette phrase. Autre option : faire rendre `_refus(...)` au retour de `devis_retenu.py` l.165-166. Attention, le test du cas d (l.231-247) fige aujourd'hui `refus: ''`, aussi pour une conception présente ; il faut le relire avant de changer quoi que ce soit.

**Geste pour trancher** : GET de `calepinages/12/cible-factures/` et de la conception du cal 12.

### C(2) — « Resynchroniser » enregistre le calepinage avant la confirmation

**C'est voulu.**
- `frontend/src/features/calepinage/BoutonDevis.jsx` l.101-106 (règle ACAL94) : l'écran est ENREGISTRÉ avant Générer/Resynchroniser, pour que le serveur compose sur la conception affichée.
- `BoutonDevis.jsx::lireApercu` (l.512-530) : « 1er temps : enregistrer l'écran (sans toucher au devis), lire l'aperçu ». Il passe par `enregistrerDabord({sansDevis: true})` (l.432-457).
- `ToitureDesign.jsx` l.793-946 : `sansDevis` mène à `finSansDevis`, et le devis lié n'est pas touché.
- ACAL1320 (plan l.1484, D-ACAL-73) n'exige que ceci : « le devis envoyé est corrigé sur place et l'écran le dit AVANT d'agir », et « le devis imprimé n'est pas réécrit sans trace ». Rien n'interdit d'enregistrer le calepinage. `b1320.json` : seuls `POST …/layout/` et `DELETE …/brouillon/` partent avant la confirmation, aucune écriture du devis.

Note pour le produit : « Annuler » n'annule pas l'enregistrement du calepinage. Le relecteur a donc écrit sur le cal 22, qui n'est pas à lui. Ce n'est pas un défaut au sens d'ACAL1320, mais c'est à dire dans la trace.

---

## Décompte
- PROUVEE confirmée cochable : 1 (1317, avec réserve).
- NON COCHABLE : 2 (1253, 1813).
- Défaut confirmé, tâche non livrée : 1 (1720 ; c'est la clause 1 qui est observée, la clause 2 n'a pas été jouée).
- C(1) : 4 chemins identifiés, aucun vérifié faute de réponse conservée.
- C(2) : voulu.

## Non couvert
- Aucun rejeu en direct et aucun test lancé.
- La cause du non-rafraîchissement de la pastille (1317) n'est pas établie.
- Il n'est pas établi que 452785ef3 attrape le repavage de 1720.
- La réponse `cible-factures` du cal 12 n'a pas été lue.
