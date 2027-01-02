# Relecture du delta groupe 10 : d1f7c4beb9 -> 3f44928084 (puis 0bc80f97b7)

Lecture seule, 2 janvier 2027. Périmètre : les 25 commits propres à la branche (`--not origin/main`) et les 5 fusions.
Pendant la relecture, la tête est passée à `0bc80f97b7` (1 fichier, `frontend/e2e/suivi-telephone.spec.js`) : lu aussi.

**Rien n'a été exécuté** : `frontend/node_modules` absent de ce worktree, Django non installé, ni Docker ni ERP d'essai.
« Testé » veut dire ici : le test est écrit et je l'ai lu, je ne l'ai pas vu passer.

## 1. BLOQUANTS de correction

### B1 (régression, 7ff75aaef0, R2) : la note d'un report est coupée vers 68 signes, le reste n'est plus lisible sur la ligne
- `frontend/src/features/crm/relances/LigneDepliee.jsx::noteLisible` écrit `etape.phrase.texte` quand `phrase.code === 'note'`, à la place de `etape.note`.
- Cette phrase est coupée par le serveur : `backend/django_core/apps/crm/file_suivi.py::_citer`, `PHRASE_MAX = 90`. Avec « Note du report : «  » », il reste 69 places.
- La saisie en accepte 500 : `suiviApi.js::LONGUEUR_NOTE = 500` (`ReporterRapide.jsx`, `PanneauReporter.jsx`).
- Le même commit retire l'autre copie entière : `EnteteEtape.jsx` ne l'écrit plus quand `dansLigne`. À d1f7c4beb9, `LigneDepliee` écrivait `etape.note` en entier.
- Exemple calculé avec la règle du serveur : « Le client rentre de voyage jeudi, il veut voir le toit avec son frere avant de signer, appeler apres 18 h » devient « Note du report : « Le client rentre de voyage jeudi, il veut voir le toit avec son frer… » ». L'heure à respecter disparaît.
- Pour qui : le commercial, le jour du rappel. Le champ promet « revient sur la ligne ce jour-là ». Touche L5S-152. Concerne aussi une note sans report (« Note : « … » »).
- Rien n'est perdu en base : `etape.note` est toujours servi entier.
- Le test R2 (`LigneSuivi.test.jsx`) et l'e2e L5S-152 prennent des notes de 21 et 22 signes : ils ne peuvent pas le voir.
- Piste : garder l'étiquette (« Note du report »), mais citer `etape.note` ; test avec une note de plus de 70 signes.

### Questions posées, réponses
| Question | Réponse | Preuve |
|---|---|---|
| Sans `limite`, réponse de `relance-etapes` inchangée ? | Oui pour les clés et les lignes. Un seul texte change, et pas à cause des pages : `annulation.motif` d'une étape encore à faire (26872ccc8b). | `file_suivi.py::lire_la_file` (ajouts sous `if limite is not None`) ; `tests_cockpit_file.py::PagesDeLaFileTests` |
| `placerALecran` : formulaire hors écran ? | Non trouvé. Bas puis haut ; un formulaire trop haut montre son début. `html, body` sont en `overflow-x: clip` (`01-base.css:47`), donc jamais pris pour le cadre. | `placerALecran.js`, `LigneSuivi.jsx` |
| ... déplace la page pendant la saisie ? | Non après 300 ms : deux passes (0 et 300 ms), puis plus rien. | idem |
| ... casse le clavier ? | Rien dans le code ne touche au focus ni aux touches. Non essayé sur un appareil. | idem |
| « Annuler » disparaît à tort si `annulation` est absent ? | Le cas n'existe pas avec ce serveur : la clé est toujours servie, y compris à la relecture après une coupure (`?lead=` rend tous les statuts). Avec un serveur plus ancien, « Annuler » disparaîtrait du bandeau sans raison affichée. | `serializers_cadence.py::get_annulation`, `cadence_views.py::list`, `useGestesSuivi.js::reussir` |
| Promesse de « À rappeler le… » : bonne étape, bonne société ? | Oui : écrite sur l'étape même qui reçoit la date (D-SUIVI-35). Tout passe par `lead.relance_etapes`. Nuance : si la fiche a une autre étape ouverte plus ancienne, c'est elle qui est datée, et maintenant promise ; ce choix de cible existait avant. | `geste_touche.py::_cas_general`, `cadence_plan.py::_prochaine_touche_a_faire` |
| « Reporter » en veille sans promesse (ancien bloquant) ? | Levé dans le code, tests écrits. | `geste_touche.py::appliquer_report` (`convenu=False`), `tests_cad26_mise_en_veille.py::test_reporter_en_veille_ne_promet_rien_au_client` |

### Contrôles de règle
- Fuite entre sociétés : aucune trouvée (`controle_suivi.py::_etapes_ouvertes_lues` filtre `company` et la portée).
- Fichiers interdits : aucun (`git diff --name-only origin/main...HEAD | grep -E <liste>`, code 1). `frontend/src/features/crm/workspace/` non touché.
- Nom réel, secret, prénom en dur : aucun vu.
- Attente fixe en e2e : `waitForTimeout(500)` à la ligne 309 dans `3f44928084` (ajoutée avant le delta, 4ac405f0c1). **Retirée par `0bc80f97b7`**, remplacée par une condition. Aucune nouvelle attente fixe dans le delta.
- Rangement et comportement mêlés (léger) : `16ed72ae83` (extrait `DisciplineSuivi` et ajoute la règle), `9e8146898b` (introduit `sansCle` et réécrit `setPeriodes` avec le correctif). Rangements purs, séparés : `38ef230a43`, `5f7f2fa820`.
- Fusions : seule `5deb1b35f1` a un conflit résolu dans ce périmètre (e2e F7/F8/N2) ; les deux côtés sont gardés.

## 2. Tâches, contre le « Fini quand » exact
| Tâche | Verdict | Pourquoi |
|---|---|---|
| 144 | EN PARTIE | Suites entières et date exigée : code et tests écrits (N1, N4). Preuve demandée sur l'ERP d'essai : non rejouée depuis ces correctifs. |
| 152 | EN PARTIE | Refus sous le champ et saisie gardée : testés. La note ne se relit pas entière au-delà de 68 signes (B1). |
| 154 | PROUVÉ (par tests lus, non joués) | `PanneauScriptAppel.test.jsx:1148, 1165, 1177` : réponses, note, choix après réouverture, fiche toujours entière. N3 corrigé. La preuve demandée est un test écran seulement. |
| 173 | EN PARTIE | F6 corrigé au cockpit, avec test ; trois textes et trois gestes testés ; « pas à jour » existe dans `BandeauSuivi.jsx`. ERP d'essai non rejoué ; « pas à jour » n'y avait pas été vu. |
| 177 | EN PARTIE | Mesure automatique écrite (44 px, 8 px), étendue à la ligne ouverte et à l'appel. Ni elle ni l'ERP n'ont été rejoués après N6. |
| 183 | EN PARTIE | « Le dossier est signé » corrigé. « touche du dimanche » reste montré : texte de `crm/models.py:1682`, exempté par `TEXTES_DE_SOURCE` dans `lexique.ecrans.test.jsx`. De plus `cadence_touche.py::_motif_des_effets` sert encore « le dossier est parti au froid », que la ligne affiche, et « dossier » est refusé par `lexique.js`. |
| 226 | PROUVÉ (par tests lus) | Le contrôle dit sa règle et l'écart avec la carte SLA (`delai_calendaire_seul`) ; tests `tests_cockpit_controle.py:1288`, `tests_cockpit_gardes.py:1409`, `CrmCockpit.test.jsx:546`. Retards : chaque bloc dit sa règle. La carte SLA dit la sienne : « non contactés depuis plus de 24 h » (`CrmInsightsPanel.jsx`). |
| 227 (serveur) | EN PARTIE | Page de 50 sous 150 ko testée sur 400 étapes, requêtes constantes. Aucune durée mesurée après ces commits (avant : contrôle 1,6 s, file 2,2 s). L'écran n'envoie pas `limite` : le poids réel reste celui d'avant. |
| 260 | PROUVÉ (par test lu) | `PlanifierVisiteModal.test.jsx:226` : liste gardée, panne dite, « Réessayer » relit. |
| 262 | PROUVÉ (par tests lus) | Fichier de tests inchangé par le delta (`tests_alea_retard_unique.py`). |
| 266 | PROUVÉ (par tests lus) | `tests_rlc1_annuler_touche.py:990` à `1029` ; le delta n'y change que 2 lignes. |

## 3. OPTIONNEL (pas des défauts de correction)
- `suite.js::suiteDuSaut` ne reçoit pas `joursOuvres` : si une suite de « Sauter » dit « demain » un samedi, le mot reste. N5 est donc couvert pour les réponses, pas pour « Sauter ».
- `LigneSuivi.jsx` : ligne fermée dans les 300 ms, `placerRef` reste vrai jusqu'à l'ouverture suivante.
- L'e2e O3 écrit la date `2027-01-08` en dur, sans horloge figée : après le 8 janvier 2027, c'est une date passée et le test risque d'échouer.
- `suivi-telephone.spec.js` n'est pas lancé par `ci.yml` ; seul `release-verify.yml` lance tout. Le projet `suivi-webkit` n'a pas encore tourné, selon son propre commit.

## 4. Non couvert
Aucun test joué ; aucun essai sur WebKit, téléphone ou ERP d'essai ; aucune durée mesurée. N1 (WebKit) est donc corrigé dans le code, pas constaté à l'écran.
