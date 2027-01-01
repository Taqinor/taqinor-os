# Rapport : `l5-pp/taches-lot1` (Tâches, lot 1 « Confiance »)

Base `0bf8ae9939` (main). Vingt tâches faites sur les 37 lignes du lot. Aucune migration, aucune PR, plan non coché. ÉTAT INTERMÉDIAIRE.

| Tâche | SHA | Ce que le test (vu rouge d'abord) prouve |
|---|---|---|
| ATCH64 (sécurité) | `a1fd283d1c` | un jeton d'avant le changement de mot de passe est refusé |
| ATCH2 | `c40ef80b6f` | report rejoué avec la même clé : 200, plus de 409 |
| ATCH9 | `cefd8ae0fd` | un conflit survit au rechargement |
| ATCH3, 1, 5 | `934cb67e87` `2adc67dd8e` `e997b015be` + corrections `5a7f88af85` | rejeu une op à la fois ; refus dit avec motif ; « Tout effacer » vide l'appareil |
| ATCH4 | `888b2128fd` | deux reports hors ligne d'une tâche n'en font qu'un |
| ATCH6, 7 | `2f059abe34` `b822e8fe78` | gestes et caches jamais mêlés entre deux sociétés |
| ATCH8 | `34a339f58b` | op d'un autre compte retirée : dite au montage |
| ATCH16 | `46b84da5e0` | « Tout effacer » vide le cache des agendas externes |
| ATCH12 | `2195b206de` | « aujourd'hui » est le jour de Casablanca |
| ATCH17 | `da9e4609dc` | tâche ou projet restauré : rappels à venir reposés, passés non |
| ATCH10 | `bb6611ff54` | phrase hors ligne déjà créée : sort de la file sans refus |
| ATCH11 | `d009ce5fe8` | déconnexion : pastille, propriétaire et file oubliés |
| ATCH18 | `2ed17a6720` | rappel à un moment passé : 400 « Ce moment est passé. » |
| ATCH61 | `b2c060abdc` | occurrence supprimée : son rappel est annulé et ne part pas |
| ATCH14 | `349824f083` | une relecture ancienne n'écrase plus un geste |
| ATCH63 | `6dc6c35714` | Ramadan : plan à 09:00, relance à 14:45 |
| TT-59 | `4165b3a81b` | même bandeau « Réessayer » sur À trier, Projets, Recherche |

Sorties : `apps.taches` `Ran 1914 … OK` (base d'essai sans migrations) ; écran `45 fichiers, 1308 passed` (rapport de la ligne) ; `check_forme_code` OK.
Suite en cours : TT-59 (toast commun en double), TT-44, 57, 58 ; ATCH65 à 70 ; TT-73, TT-54, TT-120.
Non vérifié à ce stade : navigateur réel, CI.
