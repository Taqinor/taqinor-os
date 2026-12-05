# Contrat de sortie — module Visites (go-deep L5, écrit au tour 0, AVANT tout relecteur)

En-tête
- Demande, mot pour mot : « i want you to my visite module much better and well connected to all other modules like
  CRM chantier and fiche client. i want you to search extremely well on what are the best practices and search
  everywhere and a lot of sources gathering also user experience on the best apps to make mine the best, so i want you
  to work on adding all the needed features and easiness to use and on beauty, all this 3 points should be brought to
  perfection. go L5 on this »
- Régime : MIXTE (module existant, 93 fichiers, 46 tests ; capacités neuves sur cet hôte), lu sur
  `origin/main@1a7cf659e` ; niveau L5.
- Écrans dans le périmètre (liste fermée) : `/visites` (Ma journée), `/visites/:id` (visite guidée), `/visites/revue`
  (bureau d'études), `/visites/toutes` (liste d'équipe → planning), `/visites/planifier`, `/visites/:id/calage` ;
  ET les points de couture : onglet/section Visite de la fiche lead (`VisiteTab`, `SectionVisite`,
  `PlanifierVisiteModal`), fiche client (`ClientDetailPanel`), fiche chantier (`InstallationDetail`), calendrier
  (`/calendrier`), carte (`/carte`). Écrans CENTRAUX : `/visites/:id` (téléphone) et `/visites/revue` (bureau).
- Hors périmètre (signalé, jamais touché) : moteur de devis / PDF (règle #4), écrans du calepinage (consigne de Reda
  du 04/12 : aucun audit du calepinage), visites de maintenance SAV (concept distinct), `VisiteExterne`.
- Références nommées : CompanyCam (photos), SafetyCulture (checklist), Jobber (journée + « en route »), ServiceTitan
  Field (fiche du jour, barre d'actions par statut), Scanifly (checklist solaire), GOV.UK « Vérifier vos réponses ».
- Appareils : iPhone 390×844 tactile (WebKit si présent au tour 0) × clair ; bureau 1440×900 × clair et sombre.

## 1. Critères
| id | Axe | Critère | Seuil de sortie | Mesure |
|---|---|---|---|---|
| K1 | tous | constats S1-S2 ouverts | 0 | registre |
| K2 | tous | constats S3 ouverts par écran | ≤ 2 par écran | registre |
| K3 | tous | corrections contre-vérifiées par un neuf | ≥ 85 % `ok` à la finale, 0 `regression` | registre |
| K4 | tous | rendement du tour par relecteur | ≤ 1/3 du tour 1 | registre |
| K5 | fonction | parcours critiques bout en bout (planifier depuis le lead → en route → visite → terminer → valider → retour lead / devis / chantier / fiche client) | 100 % verts, k = 3 essais tous verts | specs `frontend/e2e/acceptation/visites*.spec.js` en CI |
| K6 | simplicité | gestes | démarrer la visite du jour depuis l'ouverture ≤ 2 ; reprendre ≤ 1 ; une photo obligatoire ≤ 2 ; planifier depuis le lead ≤ 4 ; valider une visite complète au bureau ≤ 2 | relecteur, gestes comptés |
| K7 | beauté / terrain | mesures DOM | cibles ≥ 48 px (actions principales ≥ 56 px) ; texte des écrans terrain contraste ≥ 7:1, partout ≥ 4,5:1 ; ≤ 4 tailles de texte par écran ; aucun statut par la couleur seule | script de mesure sur l'instrument |
| K8 | beauté | paires contre la référence nommée | ≥ 4 paires sur 6 préférées ou à égalité, 2 relecteurs aveugles, accord rapporté | relecteurs L5 |
| K9 | accessibilité | violations axe | 0 (version de la CI) | spec a11y |
| K10 | données | goldens des chiffres et gestes servis (gabarits, manquants, relevés repris par calepinage / devis C&I / lead) | inchangés sauf correction nommée ici | goldens enregistrés sur `1a7cf659e` |
| K11 | serveur | critique adverse du diff | 0 bloquant (isolation société, droits du technicien, perte de données) | critique par vague + finale |
| K12 | hors ligne | perte de données | 0 après fermeture de l'appli, mode avion, journée hors ligne (texte, mesures, photos, terminer) ; état de synchro visible par élément | parcours WebKit + test unitaire de la file |
| K13 | liens | une visite se voit et s'ouvre depuis : lead, fiche client, chantier, calendrier, carte, devis | 6 / 6 | parcours de couture |
| K14 | L5 | reste estimé (Chapman) | rapporté seulement | 2 relecteurs, écrans centraux |

## 2. Plafonds
- Tours : k = min(3, floor((90 − u − 10) / 21)) ; au tour 0 u = 73 % → k = 0 → **tour 0 seulement dans cette
  fenêtre** ; la fenêtre hebdomadaire se rouvre le 05/12 à 11:00 UTC, k recalculé à la reprise.
- Finale : réserve de 10 points, toujours jouée avant le dernier merge. Disjoncteur : 3 tentatives par constat.

## 3. Décisions de produit (lot posé à Reda à la fin du tour 0)
| # | Question | Recommandation | Réponse |
|---|---|---|---|
| D1 | Heure + durée de visite (créneau) | oui, durée par défaut selon le gabarit | Reda 05/12 : Heure + durée — oui |
| D2 | Une seule source de vérité du rendez-vous | `VisiteTerrain` ; `Appointment` et champs du lead dérivés | Reda 05/12 : Visite = seule source — oui |
| D3 | Messages client (confirmation, rappel la veille, « en route », compte rendu) | prêts en un toucher (wa.me) ; envoi automatique seulement quand la clé WhatsApp existe (D-ADEP-3) | Reda 05/12 : Un toucher WhatsApp — oui |
| D4 | Signature du client + compte rendu PDF de visite | oui, signature facultative, compte rendu sans prix | Reda 05/12 : Signature facultative + compte rendu sans prix — oui |

## 4. Journal du contrat
- 05/12/2026 — contrat écrit au tour 0.
- 05/12/2026 — D1-D4 répondues par Reda (toutes l'option recommandée).
- 05/12/2026 — K10, correction nommée : l'agrégat `contexte_visite_terrain` gagne `heure_debut`, `duree_minutes`,
  `fin_prevue`, `liens` (AVIS2) et `completude` gagne `pourcent`, `faits`, `total` ; `complet` et `manquants` restent
  figés. Seuls `CLES_CONTEXTE` et l'assertion `completude` de `test_l5_gel.py` changent.
- 05/12/2026 — K10, correction nommée : l'agrégat `contexte_visite_terrain` gagne `signature`
  (`{nom, signee_le, url}` | null, AVIS29, D-VIS-4), ajoutée en fin ; seule `CLES_CONTEXTE` de `test_l5_gel.py` change.
- 05/12/2026 — K10, correction nommée : `PERMISSIONS_ECRITURE` gagne `annoter_photo` → `visites_modifier`
  (annotation des photos, AVIS44, PR #1614), ajoutée en fin ; seul le golden `services_tables.json` change.
- 05/12/2026 — K10, correction nommée : `ma_journee` (`GET visites/ma-journee/`, `ligne_ma_journee`) gagne `heure_debut`, `duree_minutes`, `fin_prevue` en fin de ligne (AVIS47) ; seule l'assertion `GelSelecteursTests.test_ma_journee_forme_et_ordre` de `test_l5_gel.py` change.
- 05/12/2026 — K10, correction nommée : `checklist[].photos[].url` change de valeur (route de la visite `photos/<id>/fichier/?taille=vignette`, plus `records/attachments/<id>/download/`) et gagne `url_originale` en fin (AVIS302) ; aucun test gelé de `test_l5_gel.py` ne lit ces clés.
- 05/12/2026 (tour 2) — K10 nommés : `checklist[].slots[].photos[].prise_le` (AVIS322, ISO, création du média) ;
  `points_faits` / `points_total` sur la ligne de `GET /visites/visites/` (AVIS331, posés avant `heure_debut` : le gel
  fige les 4 dernières clés) ; `photo_precedente.url` passe par la route de la visite courante (AVIS302) ; l'échantillon
  `tableau_de_bord_liste.json` (AVIS70, autre session) suit la clé `ville` de `ligne_resume_visite` (AVIS320) ;
  goldens DOM de ventes régénérés pour la seule classe `text-warning` → `text-warning-text` du Badge (AVIS338).
- 05/12/2026 (tour 3) — K10 nommé : `checklist[].champs` = `[{code, libelle}]` (AVIS53, libellés des mesures comme déclarés ;
  `min_plausible` / `max_plausible` seulement si la déclaration en porte, aucune aujourd'hui) sur l'agrégat de la visite et sur
  `visite_planifier` ; `test_l5_gel.py` inchangé ; `STATUT_VISITE_LABEL.brouillon` se lit « Prévue » (écran seulement).
- 05/12/2026 (tour 8) — clauses de tâches réécrites pour décrire le code, sans changer aucune forme servie : AVIS22
  (libellé « Visite complète à N % »), AVIS12 (`messages-client/` sert `{messages: [{type, libelle, corps_fr,
  corps_darija, wa_url_fr, wa_url_darija}]}`), AVIS31 (« Compte rendu PDF » dans l'en-tête d'une visite terminée,
  AVIS324), AVIS3 (forme courte à `visites/visites/resume/`, `?forme=` ignoré sur la liste), AVIS5 (date passée =
  409 `state_conflict` nommant `visite_prevue_le`). K10 nommé : `phraseFileVisites` ne rend plus « Hors ligne — … »
  (le bandeau général le dit seul) ; `waHref` refuse un numéro étranger sans « + » ni « 00 » ; `book_appointment`
  pose l'heure de la visite à la minute.
