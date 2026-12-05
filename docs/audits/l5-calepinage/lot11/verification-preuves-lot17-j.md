# Vérification lot17-j : relecture des verdicts R8 (ACAL725, ACAL628) et questions de fond

Vérificateur indépendant, lecture seule, 2026-12-05. Sources : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R8.md`,
`C:/dev/taqinor-pile-revue/tmp/preuves/R8/` (ACAL686_01 ignorée, invalide), `docs/plans/PLAN_AUDIT_CALEPINAGE.md`
(ACAL725 l.1222, ACAL628 l.1162, ACAL723 l.1220, ACAL724 l.1221, ACAL686 l.962, ACAL874 l.1322, ACAL974 l.1366).
Aucun montant, aucun nom de client. Rien commité.

## 0. Réserve de pile (vaut pour tout le document)
- La pile de revue (http://127.0.0.1:5251) sert `c5ea98c4e` (`C:/dev/taqinor-pile-revue/code-courant`), 277 commits derrière
  `521433b84` ; ACAL699 (`25d5257a4`) n'y est PAS.
- `git diff c5ea98c4e..HEAD` sur les fichiers en jeu : `AffectationChaines.jsx` (prop `onEnregistre` seulement, ACAL1516),
  `ControleChaine.jsx` et `atelier/onglets.js` inchangés, `brouillonServeur.js` (exclusion `computedAt` + arrondi 1e-6 dans
  `empreinteSansVue` seulement), `tasks.py` (`cle_job` + calepinage_id, ACAL1247), `sld.py` (ordre des chaînes). Les preuves
  725 et 628 se transposent donc à HEAD.

## 1. ACAL725 — NON COCHABLE (geste exact manquant)
| Clause du plan | Preuve | Verdict |
|---|---|---|
| 4e contrôle « Optimiseur » inchangé / oui / non sur la sélection | ACAL725_b.out « 3 module(s) sélectionné(s) » ; capture ACAL725_02 « Optimiseur : Oui » | vu |
| Cible du basculement ≥ 44 px | `AffectationChaines.jsx` l.760-763 `<select id="cal234-optimiseur" className="min-h-11 …">` ; capture 02 ≈ 94 × 44 | vu |
| Cible 28 × 48 px (réserve R8) | La vignette n'est PAS la cible du basculement ; le plan ACAL725 « Hors périmètre » exclut explicitement « la taille des vignettes de module (28 × 48 px aujourd'hui : refonte d'écran hors lot) ». Aucune entrée `decisions.yml`, mais le texte de tâche couvre. | pas d'écart |
| Liseré plein + `aria-label`/`title` « optimiseur » | l.686-695 `border-2 border-solid border-primary`, aria `${n} — optimiseur` ; ACAL725_b.out apresReload « 2px solid » ; capture ACAL725_06 | vu (aria/title seul = conforme au Then) |
| Enregistrer, recharger, drapeaux relus | corps enregistré : `optimiseur:true` sur #13, #14, #5 (+ #4 du passage précédent), aucune clé ailleurs ; apresReload `data-optimiseur=true` | vu |
| « Non » ⇒ `false` | test `AffectationChaines.test.jsx` (describe ACAL725 l.591-728, cas l.621) ; pas rejoué à l'écran | test seul |
| « Relancer l'affectation automatique » efface aussi les drapeaux | par construction l.20-22 (`affectation_manuelle: []`) ; test l.376 générique, sans drapeau ; R8 : « pas rejoué jusqu'au bout » | NON PROUVÉ |
| Simuler : l'étape `optimiseur` les compte | res417 : étape omise « Un optimiseur est déclaré… » (capture ACAL723_03) : le serveur LIT le drapeau mais `entree` est nulle (fiche sans rendement) ; le décompte n'est pas visible | NON PROUVÉ (dépend de l'écriture 723) |

Gestes manquants : (a) sur une copie avec drapeaux, « Relancer l'affectation automatique » → « Confirmer : effacer
l'affectation manuelle » → recharger → `data-optimiseur` absent/non sur tous les modules ; (b) après l'écriture catalogue de
723, simulation réussie dont l'étape `optimiseur` affiche le nombre de modules marqués.

## 2. ACAL628 — NON COCHABLE (gestes manquants) + écart de libellé sans décision
| Clause | Preuve | Verdict |
|---|---|---|
| Section repliée « Contrôle rapide d'une chaîne », étape Électrique, niveau expert | ACAL874_rac.out liste `cal-electrique-section-controle-chaine` ; captures en mode Expert ; l'état REPLIÉ n'est montré sur aucune capture | partiel |
| Montage `onglets.js`, ETAPES, SECTIONS_ELECTRIQUES, hors ESSENTIELS | `atelier/onglets.js:100`, `parcoursGuide.js` l.23 et l.151, absent de ESSENTIELS l.32-35, `EtapeElectrique.jsx:44`, `glossaireOnglets.js:42` | code ; absence en mode Guidé NON rejouée |
| Un seul bloc rouge, icône + texte « Trop haut : … pour … autorisés » | ACAL628 : « ✖ Trop haut : 1 142 V — tension maximale absolue de l'onduleur (1 100 V) » ; `ControleChaine.jsx` l.129 `{icone} Trop haut : {volts(refus.valeur)} — {refus.borne}` | ÉCART de libellé : « — tension maximale absolue de l'onduleur (X V) » au lieu de « pour X V autorisés ». Aucune entrée `decisions.yml` (recherche ACAL628 : 0 résultat) |
| Autres lignes vertes ou ambre, « de N à M modules par chaîne » | vu (« de 4 à 21 modules par chaîne ») ; chiffres recalculés : Voc froid/module 51,9 V × 22 = 1 142 V, cohérent | vu (chiffres du catalogue de la pile, pas ceux du plan : normal) |
| Erreur d'un champ vide sous le champ | ACAL628_a.out, capture 01 (12 px, sous chaque champ) | vu |
| Cibles ≥ 44 px, texte ≥ 12 px | ACAL628_a.out : hauteurs 44, tailles 16/14/12 | vu |
| Dernier essai gardé en sessionStorage | `ControleChaine.jsx` l.31-35 ; aucun aller-retour rejoué | NON PROUVÉ |

Gestes manquants : (a) saisir un essai, quitter l'onglet, y revenir dans la même session : champs re-remplis ; (b) mode Guidé :
l'onglet « Contrôle rapide » absent ; (c) capture de la section repliée à l'ouverture. Écart de libellé : à corriger ou à
couvrir par une décision (aucune aujourd'hui).

## 3. Écritures nécessaires pour une passe « écritures autorisées »
| Tâche | Écriture catalogue | Réglage société | Saisie sur la copie | Remarque |
|---|---|---|---|---|
| ACAL723 (PARTIEL confirmé) | un produit optimiseur dont la FicheTechnique publie `opt_rendement_pct` (`stock/models_fiche_technique.py` l.709 ; `selectors_fiche_technique.py:274` mappe `rendement_pct`) | optionnel : réduire `parametres.simulation.fenetre_annees` pour tenir sous 170 s | désigner ce produit en `optimiseur_produit` (Matériel électrique, `electrique.py:392`) ; garder 2 modules marqués ; simulation réussie | clause « sans optimiseur : omise sans bruit » non vue non plus. La pile sert un guidage faux (« sur le calepinage lui-même ») corrigé par ACAL699, non déployé |
| ACAL686 (PARTIEL confirmé) | aucune | « Norme électrique » (`norme_electrique.norme`, lu par `services/norme.py::norme_applicable` l.122-160) vidé, puis restauré | aucune | alternative non vérifiée : compte d'une autre société sans norme. `sld.py::gabarit_de_schema` (l.176) passe neutre et `BANDEAU_NEUTRE` (l.126-132) porte « Côté alternatif non dessiné » |
| ACAL974 (clause 1 non jouable, clause 2 vue) | `FicheTechnique.noct_c` (l.244) sur le produit module utilisé | aucune | épingle du site ; PVGIS TMY joignable (`pvgis_serie.py::TIMEOUT_TMY_S` 5 s, coupe-circuit 5 min) | GET 418 : « la fiche module ne publie pas « noct_c » » |
| ACAL874 (diagnostic R8 FAUX) | soit `s_max_kva` sur la fiche onduleur, soit rien si cos φ sourcé | soit le cos φ société (`raccordement.py::_cos_phi_societe`) | tension nominale, phases, puissance souscrite ; `limite_elevation_pct` + sa source ; longueurs et sections AC (liaison AC, onduleur → TGBT) ; ou `cos_phi_impose` sourcé | `services/raccordement.py` : élévation, marge et puissance injectée n'exigent AUCUNE simulation ; « faute de simulation réussie » est faux. Cheminement et Verdict non examinés |
| ACAL724 (non jouable) | aucune | optionnel : réduire `fenetre_annees` | obstacle d'ombrage, calcul d'ombre du toit (solarAccess), carte ACAL712 visible, module ombré marqué, simulation réussie | — |

## 4. Constat produit relevé en passant (correction)
- `frontend/src/features/calepinage/commun/useExplications.js::remplirPhrase` (l.36-44) : la regex d'unité
  `( ?(?:kWh|kWc|kW|m³\/h|ans|%))?` n'a pas `kVA`. Phrase `explications.json` l.706 « …injection sur le réseau : {puissance}
  kVA. » ⇒ l'écran affiche « valeur non publiée kVA. » (ACAL874_rac2.out). Jumeau non mis à jour d'ACAL1741 ; fichier
  inchangé depuis `c5ea98c4e`.

## 5. Question 1 — l'échec « fenetre_annees » à 170 s
Verdict : déclencheur côté pile/réseau, fragilité côté produit ; pas un défaut d'affichage.
- Limite : `backend/django_core/apps/calepinage/tasks.py::LIMITE_DOUCE_SIMULATION_S` = 170, `LIMITE_DURE_SIMULATION_S` = 180
  (l.203-205), champ `CHAMP_TEMPS_DEPASSE = 'parametres.simulation.fenetre_annees'` (l.213), publication par `_publier_echec`
  (l.344-358) ; commentaire l.203 « mesuré : 111-114 s pour une simulation simple » ; l.218 « 3 dépassements sur 4 tombent
  PENDANT une demande à un service météo ». `duree-simulation.md` : tout est sériel (référence, optimalangles, TMY, 0°, ERA5,
  NASA, PVcalc, écriture).
- Ce que voit l'utilisateur : `MOTIF_TEMPS_DEPASSE` ou `MOTIF_TEMPS_DEPASSE_SERVICE_METEO` (l.214-225, choisi par
  `_pendant_un_service_meteo` l.265-292), en français, nommant les 170 s et le levier « Fenêtre d'années météo » ;
  `production/suiviSimulation.js::CHAMPS_RELANCABLES` inclut ce champ ⇒ bouton « Réessayer ».
- Repli : AUCUN repli automatique (ni fenêtre réduite, ni TMY de secours, ni reprise). Seule aide : `pvgis_serie.py::_Cache`
  (6 h, mémoire de processus ; worker `--max-tasks-per-child=1` selon `duree-simulation.md`, donc perdu entre deux tâches).
  `TIMEOUT_S` 30 s par appel, `RETENTATIVES_529` 3. Fenêtre servie : 10 ans (`chaine_pertes.py::_fenetre_pluriannuelle`).
- Déclencheur : PVGIS en 502 le même jour ; 1 lancement sur 4 réussi, même site, mêmes réglages. Marge nominale ≈ 55 s.
- Non vérifié : le motif exact reçu par les jobs de R8 (aucun id de job noté ; GET `resultat` 418/419 : simule false, sans motif).

## 6. Question 2 — bandeau « Brouillon d'un autre poste » sans modification
Verdict : DÉFAUT produit, pas un artefact.
- Mesure (script lecture seule `scratchpad/r8v/diffbr.mjs`) : brouillon serveur de 417 (horodatage 2026-12-05T10:11:49Z,
  session de R8) contre le layout servi : 22 différences, toutes dérivées : `result`, `consumption`, `billKwh` absents du
  servi ; `zones[0].neededAuto` true/false, `neededPanels` 0/16 ; `zones[0].result.annualKwh` ; `cx` des panneaux à ~1e-11.
  Aucune n'est une saisie.
- Mécanisme : `brouillon.js::creerGestionnaireBrouillon.ecrireSiChange` (l.238-250) amorce sur la 1re sérialisation puis
  écrit au moindre changement d'empreinte ; `brouillonServeur.js::empreinteSansVue` (l.64-72) n'exclut pas ces clés
  dérivées ; `brouillonServeur.js::memeDocument` (l.106) n'exclut que `scene` et `computedAt`, sans arrondi ; proposé par
  `atelier/useAtelierBoot.js` (l.643-663).
- Pourquoi pas un artefact : chaque heure de bandeau = la session précédente de R8 sur ses propres copies (a628b à 11:04
  locale = passage a628 à 10:04 UTC) ; observé aussi par P11, P15, P17, P18, P21. Un contexte Playwright neuf EST un autre
  poste pour l'application ; un vrai second poste verrait le même bandeau.
- Portée : prouvé sur `c5ea98c4e` ; à HEAD les clés dérivées restent non exclues (lecture du code), non re-mesuré.

## 7. Non couvert
Re-mesure du bandeau à HEAD ; sections Cheminement et Verdict d'ACAL874 ; motif réel des jobs en échec ; compte d'une autre
société pour 686.

## OPTIONNEL
- 403 en console à chaque passage (point d'accès non identifié).
- 628 : « Tension MPP à froid … vs haut MPPT … » en ambre : admis par le plan.
