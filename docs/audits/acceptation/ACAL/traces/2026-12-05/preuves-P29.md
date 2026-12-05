# Preuves P29 (relecteur neuf, pile de revue, commit 2a28c75b2)

Objets : lead d'essai « Preuve-P29 » (#1606), calepinage #337 (copie de #304, 16 panneaux, sans résultat au départ). Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/preuves/P29/`.

## Notes en cours (écrites au fil de l'eau)
- ACAL1987/2033 : lecture côté serveur par `GET calepinage/calepinages/337/resultat/` -> clé `simulation_automatique {en_cours, job_id, manquants}`.
- 1987 cl.1 : ré-enregistrement identique (POST layout, If-Match) -> 200 `inchange:true`, `en_cours:false, job_id:null`. Enregistrement d'une pose changée (16 -> 15 panneaux) -> 200 `inchange:false`, puis `en_cours:true, job_id:238`.
- 1987 cl.2 : Résultats (Guidé), pose changée, texte lu « Simulation en cours… — La pose enregistrée est complète : la simulation est partie d'elle-même. Le résultat s'affichera ici. » (capture `d_res1.png`), sans clic ; après ~90 s : « Simulation à jour · 04:43 », « Production simulée de la pose » (kWh, % consommation, pertes) (capture `d_res2.png`). Bouton « Simuler » : pas listé parmi les boutons visibles en Guidé (à chercher en Expert).
- Console pendant le parcours : 1 `Failed to load resource ... 403` (URL non relevée) : à noter en observation.
