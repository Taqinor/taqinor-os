# Vérification indépendante des preuves P10 (relevé de visite mobile)

Vérifieur en lecture seule. Branche dev-lot13, HEAD e202c893b. La pile servait 2a28c75b2.
Entrées : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P10.md` et les captures `C:/dev/taqinor-pile-revue/tmp/preuves/P10/*.png` (je les ai ouvertes).
Décisions appliquées : D-ACAL-179 (`decisions.yml:6692`, la maquette l'emporte sur une taille ou un en-tête ; elle couvre ACAL1727/ACAL1958 et ne change aucune des tâches ci-dessous) et D-ACAL-68 (`decisions.yml:5357`, `categories_existantes`).
Aucun montant ni nom de client dans ce rapport.

## A. Tâches dites PROUVÉES

### ACAL1817 (`PLAN_AUDIT_CALEPINAGE.md:1807`) : COCHABLE
| Clause | Preuve |
|---|---|
| À 1180×820, deux colonnes (carte et photos / mesures) | s8_tablette.png : oui |
| Barre basse pleine largeur | s8_tablette.png : oui |
| Rien ne change à 390 | captures s3/s4/s7/s9 à 390 en une colonne : oui |

Écart sans portée : le rejeu porte sur le calepinage 234 et non 2004. La tâche ne dépend pas du toit.

### ACAL1812 (`PLAN_AUDIT_CALEPINAGE.md:1619`) : PAS COCHABLE en l'état
| Clause | Preuve |
|---|---|
| Sur un refus, défiler jusqu'au champ fautif et lui donner le focus | s7_releve-longueur.png : Longueur focalisé et visible. Le refus a été provoqué par une longueur de -5 et non par le cas « sans précision de boussole ». La trace dit que ce cas ne refuse plus. Code : effet de focus dans `ReleveVisite.jsx` (vers la ligne 177 : `scrollIntoView` puis `focus` sur le champ fautif, sinon `reponse.current.focus`). |
| Sur un succès, bandeau `releve-message` au-dessus de la barre, entièrement visible | s3_2 et s4_1 : oui |
| La pente tapée reste lue « 22° · saisie à la main » | s4_0 le montre avant « Terminer ». s4_1 ne le montre pas après : la carte est cachée sous le bandeau. La trace ne s'appuie que sur une lecture du DOM. NON PROUVÉ sur capture. |
| Persistance : la pente enregistrée se relit sur le pan après rechargement | NON PROUVÉ, et faux sur ce rejeu. Le calepinage 234 a un toit plat, et `releveTelephone.js::penteDuPan` (ligne 129) rend « Toit plat » quand `zone.roofType === 'flat'`, sans lire `pitchDeg`. s7 relit bien « Toit plat » après que s4 a enregistré 22°. |
| Titre « focus est posé » sur succès | Aucune capture ni mesure rapportée |

Geste à rejouer : un calepinage à toit incliné (`roofType` différent de `flat`). Taper 22°, puis « Terminer ». Capturer la carte de pente après le succès, recharger, et relire « 22° · saisie à la main ». Rejouer le refus « sans précision » s'il existe encore ; sinon, faire acter que la clause tombe.

### ACAL1319 (`PLAN_AUDIT_CALEPINAGE.md:1483`) : COCHABLE AVEC RÉSERVE (le retour à la fiche reste à voir)
| Clause | Preuve |
|---|---|
| Les tuiles photo de la maquette correspondent aux catégories photo du calepinage | s9_photos.png : 3 tuiles (drone, oblique, sol). C'est conforme à D-ACAL-68 (`categories_existantes`). « Six vignettes » n'est donc pas un écart. |
| « Terminer » enregistre et revient à la fiche | NON VU. s9 reste sur /releve, et c'est voulu : dans `ReleveVisite.jsx::terminer` (lignes 341-420), `navigate(retour)` n'est appelé que si `!sansPanPourAzimut && !nonEnvoyees && !phrasePhoto`. Ici `nonEnvoyees` n'était pas vide, parce que Longueur et Largeur étaient « reprises du toit ». |
| Vérifié à l'écran et à l'API | Écran : partiel. API : catégories lues, mais aucun GET `releve/` après « Terminer » n'est rapporté. |

Geste à rejouer : taper Longueur et Largeur sur place, pan dessiné, en ligne, aucune photo en file ni refusée, aucune orientation tapée sans pan. Puis « Terminer ». Attendu : l'URL revient à la fiche, et un GET `calepinages/<id>/releve/` relit les deux mesures.

### ACAL1949 (`PLAN_AUDIT_CALEPINAGE.md:1632`) : PAS COCHABLE
| Clause | Preuve |
|---|---|
| B n'envoie jamais rien de A | File IndexedDB : prouvé (s13_*). Mais deux trous dans le code, voir ci-dessous. |
| Le relevé de A part à la reconnexion de A, avec la même clé, une seule fois | s13_2 et s15_1 : oui. L'en-tête Idempotency-Key est vu. |
| Un rejeu coupé après la réponse du serveur ne crée pas de second relevé | s15 : un seul relevé en base : oui |
| La déconnexion vide la file | Pour IndexedDB : oui, via `TYPES_BINAIRES_VIDES_A_LA_DECONNEXION = ['calepinage.photo','calepinage.releve']` dans `providers/session-bridge.js::viderStockagesPersonnels`. Pour le localStorage : NON. |

Trou à la HEAD (vu dans le code, pas rejoué) :
- `releve/useBrouillonReleve.js::cle` construit les clés `taqinor.releve.${quoi}.${id}`, sans utilisateur.
- `PREFIXES_VIDES_A_LA_DECONNEXION = ['taches:', 'taqinor:draft:taches:']` ne contient pas `taqinor.releve.`.
- L'effet de `ReleveVisite.jsx` aux lignes 309-332 rejoue automatiquement `panAttente` par `ecrirePan` dès que le réseau et le document sont là. Celui qui est connecté écrit donc la pente ou l'orientation de A sur le pan.
- Les captures confirment l'autre volet : B voit le brouillon de A (s13_1 : 11 m), et A le retrouve après déconnexion (s16_1 : 15 m).

Geste à rejouer : A, hors ligne, sur un toit incliné, tape une pente et appuie sur « Terminer ». A se déconnecte, B se connecte, le réseau revient. Observer le POST `layout/section/` fait sous la session de B.

Correctif attendu :
- mettre l'utilisateur dans la clé de `useBrouillonReleve::cle` ;
- ajouter `'taqinor.releve.'` à `PREFIXES_VIDES_A_LA_DECONNEXION` ;
- ajouter un test « B ne rejoue pas le pan de A ».

## B. Défauts

### ACAL1974 : CONFIRMÉ, et toujours présent à la HEAD
- Capture s10_2_400.png : toast « Fichier refuse », même texte en ligne, tuile « Drone en attente d'envoi », compteur 1 sur 3.
- La partie 502/401 est bonne : s10_1 montre l'entrée gardée, et s12_2 montre la photo partie au retour d'une réponse normale.
- Cause : `releve/usePhotosReleve.js::envoyerLaFile` (lignes 35-47). `genresEnFile` et `enFileRef` ne sont recalculés que dans `if (r?.envoyees)`. Après un 400, `envoyees` vaut 0 et `refusees` vaut 1 ; `fileEnvoiPhotos.js::rejouerFile` a bien retiré l'entrée, mais l'état React garde le genre. `TuilesPhotos.jsx` affiche alors « en attente d'envoi » et compte la tuile.
- Correctif : dès que `refusees.length` (ou `envoyees`) est non nul, relire `genresEnAttente(calepinageId)` et réaffecter `enFileRef.current` et `setGenresEnFile`. Ajouter à `ReleveVisite.test.jsx` le cas « 400 au rejeu : tuile vide, compteur 0 ».

### Toast « Chaines[0] : … » : CONFIRMÉ, et toujours présent à la HEAD
- Capture s7 : le toast du haut dit « Chaines[0] : « cote Longueur » doit être > 0 (reçu : -5). », et le bandeau de l'écran répète le même message en bas. Il est donc affiché deux fois.
- Origine :
  - le serveur lève `ReleveRefuse(..., f'chaines[{rang}]')` dans `backend/django_core/apps/calepinage/services/releve.py` (lignes 100 et 175) ;
  - la vue répond `Response({refus.champ or 'detail': str(refus)})` dans `views/releve.py:91` ;
  - l'intercepteur global de `frontend/src/api/axios.js` (lignes 198-228) lance `toastError` faute de `suppressErrorToast` ;
  - `lib/apiError.js::getApiError` (ligne 82) préfixe avec `libelleChamp`, qui met une majuscule à la clé brute `chaines[0]` (ligne 95).
- Même doublon pour les photos (« Fichier refuse ») : `api/calepinageApi.js:108` (`ajouterPhoto`) ne passe pas non plus `suppressErrorToast`.
- Correctif : passer `{ suppressErrorToast: true }` dans `enregistrerReleve` et `corrigerReleve` (`api/calepinage/sorties.js`, lignes 75-79) et dans `ajouterPhoto`, puisque l'écran dit déjà l'erreur. Côté serveur, donner un nom lisible au champ, ou répondre sous `detail`.

### Bandeau d'installation PWA sur l'écran de relevé : CONFIRMÉ, et toujours présent à la HEAD
- 450b5df14 (ACAL1824) est dans la HEAD mais pas dans 2a28c75b2. Même à la HEAD, `features/pwa/PwaPrompts.jsx::atelierOuvert` (ligne 59) ne teste que `.cal-coque`. La racine de `ReleveVisite` est `cal-tel cal-tel-releve`, sans `.cal-coque`. Le bandeau, `position: fixed` en bas avec `zIndex 4000`, couvre donc toujours la barre du relevé sur iPhone.
- Correctif : élargir le sélecteur à `.cal-coque, .cal-tel`, ou faire poser un marqueur par `ReleveVisite`. Ajouter un test : bandeau absent quand `.cal-tel` est monté.
- Réfuté : « ✕ ne la ferme pas ». Le bouton a `aria-label="Fermer"` (ligne 129) et `dismiss` pose bien la clé. Le script de rejeu cherchait le rôle bouton nommé « ✕ » dans un `.catch(()=>{})` silencieux, ce qui ne peut pas correspondre. C'est une faute du script, pas du produit.

## C. Tâches NON-JOUÉES

### ACAL1816 (`PLAN_AUDIT_CALEPINAGE.md:1806`)
- Le champ est l'onglet `horizon` « Horizon lointain » (`atelier/onglets.js:51`, groupe Site, panneau `HorizonPanel.jsx`). `atelier/parcoursGuide.js::ETAPES` le range dans l'étape `toit`, et il n'est pas dans `ESSENTIELS`. `ongletsVisibles(cleEtape, cleVue, expert)` ne le liste donc qu'en Expert ET quand l'étape active est Toit.
- La liste d'onglets est rendue par `atelier/Rail.jsx` (Tabs `data-testid="cal-rail-onglets"`, ligne 194). Rail est monté par `AtelierPanneaux.jsx:319`, y compris dans la coque.
- Le rejeu était sur l'étape électrique (s17_1, éclair), et la feuille « Avancé » (`commun/RailGuide.jsx`, `cal-rail-avance`) ne porte que les calques et les vues (s17_2). Les deux expliquent l'échec.
- Chemin attendu : passer en Expert, choisir l'étape Toit sur le rail des étapes, puis l'onglet « Horizon lointain » dans `cal-rail-onglets` ; saisir 10 visées, puis « Enregistrer le profil ».
- Non vérifié à l'écran : l'endroit où `cal-rail-onglets` apparaît sur téléphone (peut-être sous la scène, à faire défiler).
- `?onglet=horizon` avec Expert actif devrait aussi l'ouvrir. En Guidé, s18 n'a rien montré.

### ACAL1836 (`PLAN_AUDIT_CALEPINAGE.md:1826`) : jouable, pas impossible
- Données : calepinage 2004 avec un toit de 12,4 × 8,6. Sinon, un toit de ces dimensions construit par l'interface sur la pile.
- Geste :
  1. lancer `frontend/e2e/calepinage-maquettes.spec.js` contre la pile, à la taille native de `docs/audits/l5-calepinage/maquettes-v2/Telephone.dc.html` ;
  2. produire la planche en trois colonnes v1 / v2 / réel ;
  3. la faire juger FIDÈLE ou non par un relecteur neuf.
- Limite : sans clé d'imagerie satellite sur la pile, le fond aérien manquera. C'est à dire au relecteur, pas une raison de ne pas jouer.

## Comptes
- A : 1 COCHABLE (ACAL1817), 1 COCHABLE AVEC RÉSERVE (ACAL1319), 2 PAS COCHABLE (ACAL1812, ACAL1949).
- B : 3 défauts confirmés, tous encore présents à la HEAD. 1 assertion de la trace réfutée (« ✕ ne ferme pas »).
- C : 2 tâches avec chemin ou données donnés.

## Non couvert
- Rien n'a été rejoué à l'écran par moi : pas de Docker, pas de pile.
- La purge IndexedDB est lue dans le code, pas observée.
- L'emplacement de `cal-rail-onglets` sur téléphone n'est pas vérifié.

## OPTIONNEL (hors correction)
- Une longueur de 9999 est acceptée (s4_2, « Relevé corrigé »). Il n'y a pas de borne haute.
- « Fichier refuse » n'a pas d'accent : le texte vient du serveur ou du bouchon de test.
- Sur un 502 passager, un toast global « Erreur serveur » apparaît (s10_1) alors que la photo est gardée : cela contredit l'écran.
- « non envoyées comme mesures » : formulation obscure.
- Une pente peut être tapée sur un toit plat. Elle est écrite dans un `pitchDeg` que la lecture ignore, et un test de `ReleveVisite.test.jsx` (vers la ligne 690) fige ce comportement.
