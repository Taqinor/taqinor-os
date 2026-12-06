# Lot 22 — refus du calepinage, SUITE (06/12/2026)

Lecture seule, rien rejoué (ni pile, ni test). Complète `refus-messages.md` (mêmes classes NUMÉRO / TECHNIQUE / GÉNÉRIQUE / CLAIR).
Chaque ligne cite le code lu. Les textes « serveur » rendus mot pour mot sont classés « à tracer » quand la source serveur n'a pas été lue.

## 0. Cause racine nouvelle (vérifiée)
`backend/django_core/core/exceptions.py::taqinor_exception_handler` (l. 465-473) ajoute à TOUT corps d'erreur dict la clé
`error: {code, message, fields, request_id}` (`response.data.setdefault('error', envelope)`). Le décodeur commun
`commun/refusServeur.js::refusServeur` l'écarte (`CLES_HORS_CHAMP`), mais les écrans ci-dessous lisent `err.response.data` BRUT
et n'écartent jamais `error` (grep `'error'|\.error\b` dans ces 7 fichiers : aucun résultat). Un 400 réel y affiche donc la clé `error` ou son contenu.

## 1. Écran : tableau
Format : écran / geste | texte lu | classe | `fichier:ligne` | correctif

### TECHNIQUE (10)
| Écran / geste | Texte lu | Classe | Où | Correctif |
|---|---|---|---|---|
| Calage du plan importé, tout refus d'import/calage | « Le champ « fichier » doit être corrigé : <motif> » (`fichier`, `calque`, ou la clé serveur brute, ex. `rotation_deg`) | TECHNIQUE | `PlanImporteCalage.jsx:406-410` (champ de `refusDuPlan`, l.112-115) | table clé → libellé (« le fichier du plan », « le calque »), repli sans nom de clé |
| Reprise de visite refusée | « Reprise refusée — champ en cause : detail, error » (clés brutes, `error` inclus, avec l'enveloppe) | TECHNIQUE | `atelier/RepriseVisite.jsx:208-217,234` | libellés français, écarter `error`, afficher le motif |
| Réglages du site (imagerie), enregistrement refusé | « Réglages du site refusés — à corriger : fuseau, error. » (clés brutes) | TECHNIQUE | `reglages/ReglagesSite.jsx:92-102,139,163` | passer par `refusServeur`, libeller via `CHAMPS` (déjà là : `libelle`) |
| Réglages de simulation, ligne saisie sans valeur / sans source (avant envoi) | « « <libellé> » doit porter sa provenance « source » : … Provenances admises : societe, mesure, saisie, texte. » ; « …entamée sans valeur ne règle rien » | TECHNIQUE (noms de clés/valeurs internes) | `reglages/ReglagesSimulation.jsx:171-179` | « choisissez d'où vient la valeur : société, mesure, saisie ou texte » |
| Réglages de simulation, 400 serveur | l'enveloppe `error` est aplatie en lignes `code`, `message`, `fields`, `request_id` ; bandeau « Réglages incomplets — à corriger : code — ERR_… / request_id — <uuid> » (libelleDe retombe sur la clé) | TECHNIQUE | `reglages/ReglagesSimulation.jsx:633-643` (aplatissement), `:779-785` (rendu), `:74-80` (repli = clé) | `refusServeur` ou écarter `error` avant l'aplatissement |
| Décisions électriques, 400 sur clé non connue | « error : [object Object] » ou « <clé> : <texte> » | TECHNIQUE | `electrique/DecisionsElectriques.jsx:135` (+ `electrique/entreeElectrique.js:12-19` `refusParChamp` ne saute pas `error`) | sauter `error`, afficher le texte sans la clé |
| Saisies électriques, 400 sur clé non connue | idem « <clé> : <texte> » dans le bandeau | TECHNIQUE | `electrique/SaisiesElectriques.jsx:143,166` | idem |
| Photo du site, file d'attente rejouée et refusée | « Photo refusée par le serveur (<clé> : <texte>). » | TECHNIQUE | `PhotoSiteCalage.jsx:164-166` (déjà vu côté relevé : `releve/usePhotosReleve.js:91`) | libellé du champ, ou le texte seul |
| Affectation des chaînes, refus sous une clé non rendue | « [object Object] » (clé `error`) ou texte joint par virgules d'un tableau | TECHNIQUE | `plan/AffectationChaines.jsx:852-862` (`String(message)`) ; corps brut posé en l.391, 502-505, 527-530 | écarter `error`, joindre les listes par espace |
| Système de fixation, refus sous une clé non rendue | « [object Object] » (clé `error`) | TECHNIQUE | `reglages/ReglagesFixation.jsx:74,170-171,175,257-258` (`texte = String(v)`) | `refusServeur`, ou écarter `error` |

### GÉNÉRIQUE (le champ n'est pas dit) — 11 sites
- `atelier/PanneauReleve.jsx:259,618-619,643-644` : « Le relevé a été refusé par le serveur. » / « La suppression a été refusée… » seulement quand aucune clé n'est nommée ; sinon CLAIR (libellés l.267-275). Repli de `libelleChamp` (l.274) = la clé brute pour une clé hors table.
- `atelier/PoseReelle.jsx:111-114,136,159,179` : « La saisie a été refusée par le serveur. » ; ET une clé serveur autre que `pan`, `modules_poses`, `releve_le`, `detail`, `creer_version` n'est rendue NULLE PART (l.264-358, 378, 391) : refus SILENCIEUX.
- `DossiersReglementaires.jsx:75-78,128,259,384` : « Pièce refusée par le serveur. » / « Enregistrement refusé… » / « Génération refusée… » ; texte serveur sinon (CLAIR sous le champ, `messageErreur` l.66-68).
- `VariantesCompare.jsx:49,389,414,445-448` : « Impossible de retenir/supprimer/créer/renommer cette variante. » ; motif serveur sinon.
- `reglages/ReglagesSimulation.jsx:358-360,646,660-663` : « Le serveur n'a rendu aucun motif : rien n'a été enregistré. » / « Le recalcul n'a pas pu être lancé… ».
- `plan/AffectationChaines.jsx:10,505,530` : « Rétablissement refusé par le serveur. » / « Enregistrement refusé par le serveur. ».
- `reglages/ReglagesFixation.jsx:171` : « Enregistrement refusé par le serveur. ».
- `atelier/RepriseVisite.jsx:212` : « La reprise a été refusée par le serveur. ».

### Texte serveur rendu mot pour mot, classe À TRACER (dépend de la phrase serveur non lue)
`atelier/PanneauDetectionToit.jsx:64` (`data.detail`), `pompage/PompagePanel.jsx:524` (`detail`), `atelier/conceptionAuto.js:34` (`detail` puis `message`), `atelier/PanneauSeries.jsx:310`, `Bibliotheque.jsx:421`, `equipements/FichesIncompletes.jsx:263`, `RemplissageProuve.jsx:64`, `reglages/DemarrageRapide.jsx:289`, `PhotoSiteCalage.jsx:348`, `economie/PanneauEconomie.jsx:317`. Aucun numéro d'erreur dans ces sites (le grep `status` ne trouve que `contexteAtelier.js:383-384` et `Bibliotheque.jsx:423`, déjà au premier rapport).

### CLAIR
`PanneauReleve` (bandeau : « Relevé incomplet — à corriger : Azimut boussole, Chaîne 2 » pour les clés de la table), `PlanImporteCalage` messages de calage/fond (l.234,273), `PoseReelle` sous `pan` / `modules_poses` / `releve_le`, `DossiersReglementaires` (texte sous la pièce / le champ), `ReglagesSimulation` carte Historique (l.369) et libellés de lignes (`libelleDe`).

## 2. Page publique
- `#rp9-status` (`apps/web/src/scripts/roofPro11/captureBoot.ts:153-162` `setStatus`) : tous les appels lus (captureBoot, mapDraw, barreSelection, obstaclesUi, annulerAtelier) posent des phrases FRANÇAISES FIXES ou des gabarits `t.*` ; recherche d'interpolation de `status|code|message|detail` : aucun résultat. Aucun numéro ni nom de clé lu : CLAIR.
- Seule fuite possible : `scripts/roofPro11/formesToit.ts:108-109` rend `e.message` d'une exception interne (`generateRoofShapePans`/`buildAreasFromShape`) comme motif ; ce que ces fonctions lèvent n'a pas été lu : À TRACER.
- Page client `apps/web/src/pages/proposition/[...token].astro:432-461,2319` : 429 / 404 / lecture lente = phrases fixes ; le 403 OTP est déjà traduit ; tout AUTRE `detail` du serveur est montré tel quel au client (`lib/pageToken.ts:16-23` `detailRefus`, l.451). Si le serveur y met une clé ou « None », le client la lit : À TRACER côté vue publique (non lue).
- `scripts/roofPro11/consumption.ts:652-667` : le motif et les champs de `proposerConsommation` (fournie par la page HÔTE, `types.ts:144-148`) sont posés tels quels ; la fonction n'est définie nulle part dans `apps/web/src` (grep) : source non trouvée, À TRACER.
- `lib/roofApiCommon.ts`, `lib/visionneuseSoleil.ts`, `lib/roofLayoutPublic.ts` : aucun message d'erreur affiché trouvé (grep `erreur|catch|status`).

## 3. Serveur → écran (clés `snake_case` ou « None » dans le texte)
Balayage AST de `serializers*.py` et `views/*.py` (ValidationError, Response 4xx, `refus*`) : phrases contenant `snake_case` ou `None`.
| Texte | Où | Écran qui l'affiche | Classe |
|---|---|---|---|
| « Dérogation réservée aux approbateurs (calepinage_approuver) » ; « …exige le droit « calepinage_approuver » … » | `views/calepinages.py:1243-1246` ; `views/electrique.py:186` | `electrique/VerdictElectrique.jsx:241` (premier rapport) | TECHNIQUE (déjà listé) |
| « avec_variantes doit être un booléen. » ; « Le corps attendu est un objet JSON (avec_variantes, titre, lead, client). » | `views/cycle.py:125-135` | écran de duplication (non lu) ; un client d'API l'atteint seul si le front envoie des types valides | TECHNIQUE, écran non tracé |
| « Le filtre « <champ> » attend un identifiant (reçu : '<valeur>'). » ; « Statut inconnu : « x ». Statuts admis : a, b, c. » ; « Date illisible… » | `views/calepinages.py:1962-2001` | liste des calepinages (`CalepinageList.jsx`, filtres fixes : non atteint en usage normal, non rejoué) | TECHNIQUE (clés de filtre / valeurs internes) |
| « Étape inconnue : choisissez parmi <clés> » | `views/pret_a_envoyer.py:83` | non tracé | TECHNIQUE |
| « Jeton manquant : envoyez base_empreinte, l'empreinte du document ouvert. » | `views/fond_plan.py:91`, `views/suggestion_pente.py:166`, `views/suggestion_pente_relief.py:94` | `PlanImporteCalage.jsx` poste le fond avec le jeton ; si absent, le bandeau l.409 affiche « Le champ « base_empreinte » doit être corrigé : Jeton manquant : envoyez base_empreinte… » (déduit du code, non rejoué) | TECHNIQUE |
| « Zone manquante : zone_id est obligatoire. » | `views/suggestion_pente.py:125` | non tracé | TECHNIQUE |
| « <champ> : un nombre entre … », « Paramètre refusé : <cle> (inconnu ou répété). », « <cle> : obligatoire avec origine=dicte. », « pente_deg : donnez la pente, ou toit_plat=true. » | `views/assistant.py:377,387,403,411` | l'assistant (dialogue ; écran non lu) | TECHNIQUE |
Les serializers (`serializers.py`, `serializers_conso.py`, `serializers_pertes.py`) : AUCUN texte avec `snake_case` ou « None » trouvé par le balayage (ValidationError `serializers.py:185,776`, `serializers_conso.py:146`, `views/bibliotheque.py:195`, `views/projet_json.py:98` incluses). Les messages construits dans `services/` ne sont pas balayés ici (autre lane).

## 4. Comptes (sites lus dans cette suite)
- NUMÉRO : 0 nouveau.
- TECHNIQUE : 10 écrans + 7 familles serveur (clé `error`/`[object Object]` pour 5 des 10, clé brute pour 4, noms de valeurs internes pour 1).
- GÉNÉRIQUE : 8 familles (dont 1 refus silencieux : `PoseReelle.jsx`).
- À TRACER (texte serveur brut) : 10 sites écran + 3 sites publics.
- CLAIR : 5 écrans.

## 5. Les 5 pires
1. Clé `error` de l'enveloppe rendue en « [object Object] » / « error : … » : `AffectationChaines.jsx:860`, `ReglagesFixation.jsx:258`, `DecisionsElectriques.jsx:135`, `SaisiesElectriques.jsx:166`, `RepriseVisite.jsx:234`, `ReglagesSite.jsx:163`.
2. `ReglagesSimulation.jsx:633-643,784` : lignes `code`, `request_id` (uuid) dans le bandeau « à corriger ».
3. `PlanImporteCalage.jsx:409` : « Le champ « fichier » / « base_empreinte » doit être corrigé ».
4. `PoseReelle.jsx:264-391` : refus sous une autre clé : rien à l'écran.
5. `ReglagesSimulation.jsx:177-179` : « provenance « source » … societe, mesure, saisie, texte ».

## 6. Découpage en lanes (fichiers disjoints, 5 travaux au plus)
- Lane A (décodeur unique, 5) : `electrique/entreeElectrique.js` (sauter `error`), `DecisionsElectriques.jsx`, `SaisiesElectriques.jsx`, `atelier/RepriseVisite.jsx`, `reglages/ReglagesSite.jsx` (libellés de champs depuis `CHAMPS`).
- Lane B (5) : `plan/AffectationChaines.jsx`, `reglages/ReglagesFixation.jsx`, `reglages/ReglagesSimulation.jsx` (aplatissement + phrase « provenance »), `atelier/PoseReelle.jsx` (clés non rendues), `PlanImporteCalage.jsx` (libellés fichier/calque).
- Lane C (3) : `PhotoSiteCalage.jsx`, `releve/usePhotosReleve.js`, `documents/deposerImage.js` (premier rapport) : libellé de champ photo.
- Lane D (serveur, 5) : `views/cycle.py`, `views/calepinages.py` (filtres, dérogation), `views/pret_a_envoyer.py`, `views/fond_plan.py` + `views/suggestion_pente.py` + `views/suggestion_pente_relief.py` (une phrase sans nom de clé), `views/electrique.py`.
- Lane E (garde) : test front « aucun écran n'affiche la clé `error` ni `[object Object]` » + test serveur de recherche de `snake_case` dans les messages de `views/` (le balayage de §3 est réutilisable).
Aucune intersection de fichiers entre A, B, C, D ; les tests associés suivent leurs fichiers.

## 7. Non lu
- Environ 70 des ~100 fichiers du grep initial n'ont reçu qu'un grep ciblé (clé/numéro/`String(`), pas une lecture : `CalepinageList`, `CalepinageNouveau`, `ComparaisonProjets`, `ComparerModules`, `Etiquettes`, `FicheCalepinage`, `HorizonPanel`, `PanneauAllees`, `SchemaUnifilairePanel`, `atelier/*` autres que ceux cités, `coque/*`, `economie/*`, `production/*`, `reglages/Reglages{Allees,Gabarits,Lestage,Norme,RetraitsAretes}`, `releve/*`, `client/*`.
- La phrase réelle du serveur derrière chaque `detail` rendu tel quel (`PanneauDetectionToit`, `PompagePanel`, `conceptionAuto`…), la vue publique de la proposition, la définition de `proposerConsommation`, `formesToit` (ce qu'il lève), l'écran qui montre les refus du `cycle.py` et de l'assistant.
- `services/` (autre lane), `mapDraw.ts`/`layoutEditor.ts`/`electrique3d.ts` ligne à ligne (seulement le grep des interpolations de `status/code/message/detail`).
- Rien exécuté : le « [object Object] » est déduit du code (`String(v)` sur l'objet `error` ajouté par le handler, lu en `core/exceptions.py:471-472`), pas observé à l'écran.
