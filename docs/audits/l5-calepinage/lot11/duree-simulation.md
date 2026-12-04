# Lot 11, lane `duree` : où passent les ~110 s d'une simulation simple (1 pan, 16 modules, 2014-2023)

Sources : `docker logs l5t-celery` (lecture seule, heures locales UTC+1), `tmp/lot11/S1/` (A1-A4, res_102.json, stats) ; rien relancé sur la pile.
## Mesuré
| Tâche | Issue | Repères (depuis la réception) |
|---|---|---|
| A1 2c90a14f (#97) | échec 120,47 s | NASA omise « plus de 30 s pour 10 années » à +108 s ; limite douce à +120 s dans `_reponse_pvcalculation` (lecture SSL) |
| A2 7fca3bbb | succès 111,44 s | — |
| e3abfa92 (#99) | échec 121,78 s | limite douce dans `_reponse_pvcalculation` (`json.loads` de la réponse PVcalc) |
| 01230150 (#99) | échec 120,89 s | NASA `URLError` à +95 s ; limite douce à l'étape PVcalc |
| A3 074b1dc3 (#100) | échec 120,10 s | limite douce dans `modifier_resultat` (écriture finale) ; aucune ligne NASA |
| A4 d8f2e457 (#102) | succès 114,02 s | 1re série obtenue +24 s ; NASA `URLError` +80 s ; `calcule_le` +113 s ; `duree_s` 112,793 ; `appels_pvgis` 3 |

Appels mesurés isolément (S1) : PVGIS 1 an 1,6-2,4 s ; 2005-2020 11-14 s ; 2005-2023 29 s ; NASA 1 an 3,8-7 s ; un échec DNS.
Écran A4 : progression figée à « 3 % » de 2,6 s à 109 s. L'échec apparaît ~60 s après la fin de la tâche (sondage du front).
## Lecture
- Tout est SÉRIEL, un seul fil : série de référence SARAH3, `optimalangles`, (horizon, TMY 5 s), gain d'inclinaison
  (série 0°, 10 ans), base ERA5 (10 ans), NASA (UNE demande par année : 10 demandes), PVcalc (10 ans), écriture.
  `appels_pvgis` = 3 ne compte que référence + 0° + ERA5 : PVcalc, `optimalangles`, TMY, horizon et NASA n'y sont pas.
- NASA : 10 demandes de 3,8-7 s chacune ne tiennent jamais dans son délai total de 30 s ; elle consomme donc ~30 s (A1 :
  omise à +108 s) puis est omise. Le délai total n'était vérifié qu'AVANT chaque demande : pire cas 30 + 10 s.
- Les échecs tombent dans les comparaisons optionnelles (PVcalc, 3 fois sur 4) ou l'écriture, jamais dans le calcul.
- Partage calcul / réseau entre +24 s et +80 s puis +80 s et +113 s : NON MESURÉ (aucun horodatage d'étape au journal).
- Cache : `_CACHE_PARTAGE` est en mémoire de processus ; le worker tourne `--concurrency=1 --max-tasks-per-child=1`, donc
  il ne survit à aucune simulation. Aucun cache persistant des séries PVGIS. Dans UNE simulation, la série principale
  relue par la comparaison ERA5 est bien servie par le cache.
- Limites : `CELERY_TASK_SOFT_TIME_LIMIT=120` / `CELERY_TASK_TIME_LIMIT=180` sont GLOBALES (settings/base.py), pas
  propres à cette tâche ; `stop_grace_period: 200s` impose une limite dure < 200 s.
## Corrigé dans ce lot (aucun chiffre calculé changé, `VERSION_SIMULATION` inchangée)
- NASA : délai par demande borné au reste du délai total, délai total ramené à 20 s ; omise sitôt l'échéance passée.
- Comparaisons optionnelles (ERA5, NASA, PVcalc) : une échéance à 90 s après le départ ; au-delà, omises sans appel ;
  avant, UNE tentative au délai restant (jamais de reprise sur 529).
- Progression honnête par étape (au lieu de 3 % figé) ; message d'échec qui dit quoi faire quand un service météo traîne.
## Tâches proposées (ni sûres ni petites)
1. Limite propre à `calepinage.simuler` : `soft_time_limit=170`, `time_limit=180` (sous `stop_grace_period` 200 s).
2. Lancer ERA5, NASA et PVcalc dans une tâche séparée APRÈS publication du résultat.
3. Cache persistant (Redis) des séries PVGIS, clé = paramètres ; et demander les appels indépendants en parallèle.
4. NASA en une seule demande (API journalière multi-années) : change le chiffre comparé, à valider.
5. Profiler la chaîne (horodatage par étape au journal) pour mesurer la part calcul ; poids de l'écriture finale (A3).
6. Front : le sondage du suivi de tâche affiche l'échec ~60 s en retard.
