# Relecture G10, delta 0bc80f97b7..251271f444 (lecture seule)

Aucun test du dépôt joué : `frontend/node_modules` absent ; présence de Django non contrôlée. « Test lu » = lu, non exécuté.
Deux exécutions isolées, sans écriture : (1) le vrai `placerALecran.js` chargé dans une page Chromium reconstituée ;
(2) le registre des permissions chargé seul en Python.

## 1. Bloquants de correction

### B-1. Au téléphone, ouvrir « Script d'appel » fait sortir de la zone la phrase à dire
- Où : `frontend/src/features/crm/relances/placerALecran.js::usePlacerFormulaires`, branché par `LigneSuivi.jsx::LigneSuivi` (06cb81eb38).
- Pourquoi : les questions arrivent du serveur après le toucher. Si c'est dans les 1,5 s et si l'une a un champ (« facture
  en hiver »), l'observateur les prend pour un formulaire ouvert. `saufSi` est faux : aucune issue n'est encore choisie.
  Le premier cadre qui défile est `.cs-appel__zone` (`46-suivi.css:951`, `max-height: 30dvh`) : il défile jusqu'aux questions.
- Mesure (phrase de 156 px, zone de 253 px) :
  - 390 x 844 avec l'observateur : `zoneScrollTop 139`, 17 px de phrase visibles sur 156 ; sans : `0`, 156 sur 156.
  - 1440 x 900 : aucun effet dans cet essai (contenu de 278 px, sous la limite de 360). Un contenu plus haut aurait le même défaut.
- Limite : page reconstituée (texte et hauteurs approchés), pas l'application. À confirmer dans l'e2e.
- Contredit L5S-153 (« la phrase à dire, puis trois questions ») et D-SUIVI-6.
- Non vu par les essais : L5S-155 et F7 regardent les boutons et la zone, jamais la phrase (`.cs-appel__dire` : aucun e2e).
- Attendu : ne pas placer ce qui s'ajoute dans `.cs-appel__zone`, et un e2e qui exige la phrase visible 400 ms après les questions.

### B-2. « Note du report : » écrit sur des étapes jamais reportées
- Où : `frontend/src/features/crm/relances/LigneDepliee.jsx::noteDuReport` (6ae2c105c8) : étiquette posée dès que `etape.note`
  existe, sans lire `nb_reports`.
- Le serveur distingue : `file_suivi.py:626` `'Note du report' if etape.nb_reports else 'Note'`, et `_note_de_la_personne`
  écarte les notes du moteur (`_NOTES_MOTEUR` : « Posée », « Rappel convenu — »...).
- Or des étapes ouvertes naissent avec une note du moteur : `cadence_filet.py` (« Posée automatiquement : aucune autre
  relance ouverte. », l. 321 ; `NOTE_RELEVE_POINT_EAU`, l. 158), `cadence_reponses.py` (« Rappel convenu — ... »).
  La ligne dira : « Note du report : « Posée automatiquement : aucune autre relance ouverte. » ».
- Avant ce commit : la phrase du serveur, ou la note brute sans étiquette. La fausse étiquette est donc nouvelle.
- Le test la fige : `gestesLigne.test.jsx` « L5S-152 » monte `{ note: 'Voir le toit' }` sans `nb_reports` et attend « Note du report ».
- Attendu : « Note du report » si `nb_reports >= 1`, « Note » sinon, notes du moteur écartées ou sans cette étiquette.

## Questions (a) à (f)
- (a) Rien à bloquer. Filtré par société (`ventes/selectors.py::montants_devis`), lu en lot, seul `ttc` sort (ni `prix_achat`
  ni marge). Devis = celui attaché à l'étape, jamais « le dernier de la fiche ». Champ retiré sans droit
  (`RelanceEtapeSerializer.get_fields`) ; tous les appels hors test passent `request`.
  Écart : la tâche dit `ventes_voir`, le code accepte tout code du module ventes (dont `encaisser`). Aucun rôle par défaut
  n'est dans ce cas (registre exécuté) ; un rôle fait à la main pourrait l'être.
  `montants_devis` rend 0 si le calcul échoue (antérieur) : la ligne afficherait alors « 0,00 MAD TTC ».
- (b) 0d547ff79a : aucune contradiction trouvée ; conforme à L5S-202 et L5S-262.
- (c) Observateur débranché et minuteries vidées au démontage ; pas de boucle (`childList` seul) ; focus jamais déplacé ;
  rien sans geste depuis 1,5 s. Défaut : B-1.
- (d) 500 signes avec espaces : passe à la ligne (`.cs-depliee__raisons` en `flex-wrap`, aucune coupe). Longue chaîne sans
  espace : non vérifiée. CSS lu, rendu non joué.
- (e) Aucun fichier interdit dans `git diff --name-only origin/main...HEAD`.
- (f) Ni nom réel ni secret ; aucun `waitForTimeout` dans `e2e/suivi*`. Retrait de 096 complet. Mélange mineur : 6ae2c105c8
  change aussi la date de l'essai O3, et le dit.

## 2. Tâches
| Tâche | Verdict | Raison |
|---|---|---|
| 072 | PROUVÉ (test lu) | `MontantDuDevisTests` : égal à `total_ttc`, absent sans droit, ni `prix_achat` ni marge. Écart `ventes_voir` : voir (a) |
| 140 | PROUVÉ (jugement G8, non refait) | Montant absent s'il n'est pas servi : test lu. Montant réel jamais vu sur l'ERP |
| 152 | EN PARTIE | Note entière relue, mais fausse étiquette (B-2) ; ERP non rejoué depuis |
| 223 | EN PARTIE | Plus de liste paginée (code et test lus) ; médiane sous 2 s non mesurée, 5,5 s vues pour les leads |
| 225 | EN PARTIE | 0,2 s et 7 ko rapportés par les notes ; « le total reste 948 » : aucune preuve trouvée |
| 226 | PROUVÉ (test lu) | Chaque bloc nomme sa règle, test qui compare |
| 250 | NON PROUVÉ | Journal du noyau jamais lu après chargement |
| 256 | NON PROUVÉ | Trois mesures à froid et à chaud absentes ; 5,4 à 5,5 s vues : si c'est à chaud, tâche de correction à écrire |
| 293 | PROUVÉ (test lu) | `LigneSuivi.test.jsx:360` (étape) et `:368` (montant) exigent les deux textes quand ils sont servis |
| 144 | EN PARTIE | Code et e2e B1 écrits ; ni joués ici, ni rejoués sur l'ERP |

## OPTIONNEL
- Les écouteurs globaux de `placerALecran.js` ne sont jamais retirés (un seul jeu par page, sans effet).
