# Critique lot 22 : plis `rapport-textes` (A) et `compte-pose-vivante` (B)

Critique en lecture seule (git show, grep, sed). Les tests serveur sont lus, non exécutés : Django et DRF sont absents de ce poste (`ModuleNotFoundError: No module named 'rest_framework'` à l'import de `apps.calepinage.services.pvgis_serie`). Aucun vitest n'a été lancé.

## Verdicts

| sha | tâche | verdict |
|---|---|---|
| 5efb67253 | ACAL376 : motifs et notes « fichier » contre « PVGIS » | **À REPRENDRE** |
| 524dc8b10 | ACAL377 : symbole de formule en prose | TIENT |
| 09dd9ca49 | ACAL378 : mois nommés (autoconsommation, validation) | TIENT |
| f0d96f2c6 | ACAL379 : hypothèses jointes | TIENT |
| 61307a388 | ACAL380 : libellés traduits (sources, coefficients, photos) | TIENT |
| 04ed8d043 | racine `points = None` hors dossier publié | TIENT |
| c29a438e8 | magasin `lecturePretAEnvoyer` (« à relire » / « en cours ») | **À REPRENDRE** |
| 2c85067d6 | garde d'hydratation de la pose vivante | TIENT |
| d5bf904db | bouton « Enregistrer la pose et recalculer » | TIENT |
| 885fcf2b2 | le résumé de l'affectation suit le compte périmé | TIENT (hérite du défaut de c29a438e8) |

Aucun rouge CI probable n'a été trouvé.

## Pli A : `lot22/rapport-textes`

### 5efb67253 (ACAL376) : À REPRENDRE

En simulation réelle, la correction ne touche pas les motifs des étapes ni le repère bifacial. Seule la note de résolution est corrigée.

- **Ce que fait le commit**
  - Les étapes lisent `pvgis_serie.motif_composantes_de(serie)`, c'est-à-dire `serie.get('motif_composantes')`, avec un repli sur le motif PVGIS.
  - bifacial lit `_est_un_fichier(serie)`, c'est-à-dire `serie.get('service') == 'fichier'`.
- **Pourquoi ça ne marche pas en simulation réelle**
  - La série qui entre dans la chaîne est construite par `backend/django_core/apps/calepinage/services/simulation.py::_serie_de_chaine` (l.972-995).
  - Elle ne rend que `{'points', 'pas_minutes', 'colonne_energie'}` : ni `service` ni `motif_composantes`.
  - Le fournisseur (l.1017-1039) rend toujours `_serie_de_chaine(memoire[cle], plan)`. Il alimente `appliquer_chaine` (simulation.py l.1887, et `chaine_pertes.py` l.2207 via `serie_du_pan`).
- **Scénario**
  1. Un fichier météo est déposé sans composantes gb/gd.
  2. Les étapes horizon, iam, ombrage_proche, ombrage_diffus, acces_module et inter_rangees sont omises avec le motif « pour cette réponse PVGIS ».
  3. Le repère bifacial dit « telle que PVGIS la rend ».
  4. Ces motifs remontent dans l'annexe du rapport client, au tableau « Non calculé » : le texte ne dit pas vrai sur la provenance.
- **Ce qui est corrigé** : la note de résolution, parce que `simulation.py` l.1511 pose `contexte['meteo'] = dict(provenance['provenance'])`, qui porte `service='fichier'`.
- **Pourquoi les tests ne le voient pas** : les tests du commit injectent une série synthétique directement dans `etape.appliquer`. Ils ne passent pas par `_serie_de_chaine`, ils passent donc, alors que le chemin de production échoue.
- **Correction attendue**
  - `_serie_de_chaine` recopie `service` et `motif_composantes` de la réponse.
  - Ajouter un test qui passe par `simuler` (ou par le fournisseur) avec une réponse `fichier`.
- **Réponses aux questions**
  - Q1, PVGIS ordinaire : les textes sont identiques. Le repli donne le motif PVGIS, la note est inchangée pour `service` valant seriescalc, tmy ou None, et les phrases bifaciales PVGIS sont inchangées.
  - Q2, anciens résultats : aucun lecteur ne relit `meteo['service']` sur un résultat rangé. La note est une chaîne stockée. Avec `service=None`, c'est la phrase PVGIS qui sort, sans exception.
  - Q3, nombres : seuls des textes changent. Les étapes copient la série par `dict(serie)`, et `_repere_reflechi` n'est pas changé.
  - Q4, littéraux : `contract_samples/calepinage_meteo.json:70`, `calepinage_simulation.json:559` et `tests/golden_simulation/cascade_pluriannuelle_casablanca.json` portent le texte PVGIS, qui ne change pas. test_calx152, test_calx156 et test_calx160 restent vrais. test_calx62 a été mis à jour.
  - Q5, front : aucun lecteur (grep sur frontend/src, apps/web/src et frontend/e2e).

### 524dc8b10 (ACAL377) : TIENT

- `champs_lisibles.py::_SYMBOLE_DE_FORMULE` (`[A-Z]_[A-Z]{1,3}`, en fullmatch) n'agit que sur les chemins de cette forme, avant le repli « une donnée ».
- Aucun nombre n'est touché.

### 09dd9ca49 (ACAL378) : TIENT

- autoconsommation passe par `production._mois_libelle` :
  - un mois hors 1..12 donne `nombre_tel_que_servi` ;
  - None donne « — ».
- `validation._table_mensuelle` lit `libelle('mois_court_%d')` : les clés existent (`libelles_document.py` l.303-304).
- `test_calx317_rapport_ombrage.py:276-277` (`<td>1</td>`) porte sur la section ombrage, qui n'est pas touchée.

### f0d96f2c6 (ACAL379) : TIENT

- `_joindre_hypotheses` garde la même itération.
- Seule la jonction du texte change.

### 61307a388 (ACAL380) : TIENT

- Le français est identique octet pour octet :
  - `gen_valeur`, `gen_source` (l.317-318) ;
  - `SOURCE_NON_RENSEIGNEE` ;
  - `MOTIF_SANS_NORME`, c'est-à-dire `hyp_sans_norme` ;
  - `_source_traduite` en fr.
- L'anglais concorde avec `note_calcul::LIBELLE_SOURCE` (l.70-78), `champs_lisibles::SOURCES_LISIBLES` (l.383-388) et `LIBELLES_COEFFICIENTS`.
- `photos_site` lit `contexte.get('langue')`, comme l'annexe (l.363).
- Le message du commit annonce 41 codes, il y en a 36 : écart sans effet.

## Pli B : `lot22/compte-pose-vivante`

### 04ed8d043 : TIENT

- **Lecteurs de `points=None`**
  - `views/electrique.py` l.339-345 : `points` ne vaut quelque chose que si `meme_dossier`, sinon None.
  - `etatVerdict.js::nombrePoints` rend null pour null, undefined, '', une valeur non finie ou ≤ 0.
  - `libelleDe` écrit alors « À compléter » ou « Bloquant » sans nombre.
- **Qui lit la racine `points`**
  - Seul `etatAffiche` la lit (dernière branche `verdict?.points`, AffectationChaines).
  - Les autres lecteurs lisent `publication.points`, qui n'a pas changé : `VerdictElectrique.jsx:339`, `BoutonDevis.jsx:94`, `PretAEnvoyer.jsx:56`, `AffectationChaines.helpers:110`.
  - Aucun « null » ni « NaN » ne peut s'afficher.
- **Service** : `evaluation_electrique` n'est pas changé.
- **Tests serveur** (lu, non exécuté)
  - `test_acal934` reste vert : il attend `('a_completer', 2)` avec un état égal à celui de la publication.
  - `_quatre_lectures` lit le service, pas la vue.

### c29a438e8 : À REPRENDRE (Q3 : « à relire » reste collé)

- **Où est le défaut** : `frontend/src/features/calepinage/commun/lecturePretAEnvoyer.js::attendreRelecture`.
  - l.137 : si une relecture est rejetée, `attentes.set(cle, {rang, echec:true})`.
  - l.147 : `etatDeLecture` rend alors 'a_relire'.
- **Qui efface cet état**, et seulement eux :
  - le `attentes.delete` du même `allSettled` (l.138) ;
  - un nouvel `attendreRelecture`, qui ne naît que d'un nouvel enregistrement (`parcoursGuide.js::useParcours`, `apresEnregistrement`).
- **Pourquoi une relecture réussie ne suffit pas**
  - Les `refetch` de `useResource` ne rejettent jamais.
  - Seule la `demande` du parcours peut rejeter.
  - Une relecture réussie plus tard (la branche `.then` de useParcours, `apresCalcul` après une simulation, la relecture de la carte) n'appelle que `perimerLecturePret` : elle n'efface pas l'échec.
  - Les Maps vivent au niveau du module : l'état survit au démontage et à la navigation SPA.
- **Scénario**
  1. Enregistrement.
  2. Le `GET parcours` échoue une fois (réseau).
  3. Le rail, la carte « Prêt à envoyer ? » et le résumé d'AffectationChaines (via 885fcf2b2) affichent « à relire » à la place du compte servi.
  4. Ils l'affichent jusqu'au prochain enregistrement, même après des relectures réussies et un dossier à jour.
- **Ce qui n'est pas atteint**
  - Aucun bouton n'est gardé par ce compte dans le diff : le défaut porte sur un texte, il ne bloque pas une action.
  - Aucun faux nombre ne s'affiche.
- **Correction attendue** : une relecture réussie du parcours, ou de la carte, après l'échec doit effacer `attentes[cle]`. On peut aussi offrir « Réessayer » à cet endroit.
- **Ce qui tient**
  - `posesDifferentes` est bien nettoyé au démontage d'EtapeElectrique (`signalerPoseDifferente(id, false)`).
  - EtapeElectrique relit le résultat quand `enregistreLe` change : la clé du useResource contient `{id, relecture, enregistreLe, lectureSaisie}`.

### 2c85067d6 : TIENT (Q2)

- La règle : `poseVivante = poseLue && (poseLue.panneaux > 0 || aDesRetouches?.() === true) ? poseLue : null`.
- `aDesRetouches` est câblé par `ToitureDesign.jsx` (l.1522 et 1570) : `() => sceneHydratee && sceneEstModifiee()`.
- Seule une pose à 0 non retouchée est masquée. La vue `resultat` calcule l'électrique sur le layout enregistré, en direct (`views/electrique.py`). Une pose à 0 enregistrée est donc servie à 0 : pas de divergence cachée.

### d5bf904db : TIENT (Q4)

- `recalculer` appelle `enregistrerAvant({silencieux:true, sansDevis:true})`, puis `relire()` : relecture du `resultat` électrique.
- Le bouton fait ce qu'il dit pour le câblage. Il ne lance pas de simulation de production, et son libellé ne le promet pas.
- Aucun e2e ni test ne cherche l'ancien nom. Les autres « Recalculer » (DiagrammePertes, PanneauProduction, suiviSimulation) sont d'autres boutons.

### 885fcf2b2 : TIENT

- `etatPerime` ne rend jamais de nombre.
- `AffectationChaines.jsx` l.580 n'utilise `etatPerime` que si `useEtatLecturePret(id)` est posé.
- Le résumé hérite de l'état collé de c29a438e8 : il sera corrigé avec lui.

## Non vérifié

- Tests serveur : lu, non exécuté (Django et DRF absents).
- vitest : non lancé (AffectationChaines, PretAEnvoyer, VerdictElectrique).
- Le constat 5efb67253 est établi par lecture du chemin `_serie_de_chaine` → `appliquer_chaine`, sans exécution.

## OPTIONNEL

- 04ed8d043 : un « Bloquant » à chaud sans publication perd son nombre (« Bloquant » seul). C'est une perte d'information, pas un faux nombre.

A REPRENDRE: 5efb67253 c29a438e8
