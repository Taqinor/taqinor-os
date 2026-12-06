# Niveau 15 — les deux contrôles avant bascule (06/12/2026)

Essai à blanc sur une base JETABLE, avant la bascule au niveau de règles 15 des devis aux niveaux 1 à 13 (décision du fondateur du 06/12/2026). Lecture seule : rien n'a été écrit dans `l5t` ni ailleurs, rien n'a été modifié dans le dépôt en dehors de ce rapport.

Confidentialité : aucun montant, aucun nom, aucune référence. Les devis sont désignés par leur identifiant numérique et leur statut, les écarts en sens et en %.

## 1. Ce qui a été joué, et sur quel SHA

- Code : `origin/main` = `540c7c4e7541a41d005e5e5e86a6cdccca4687f0`, après `git fetch origin main`, exporté par `git archive`.
- Image jetable `essai15b-django:t0`, construite en 16 min.
- Base `essai_niveau15b` : un clone de `l5t` fait dans `l5t-db` par `pg_dump -Fc | pg_restore` (rc=0, 628 devis). `l5t` a seulement été lue.
- Redis jetable `essai15b-redis` (redis:7.4-alpine, sur `l5t-net`).
- MinIO pointé sur `minio-inexistant.invalid:9000`.
- Variables d'environnement : `l5t.env`, plus des surcharges pour `DB_NAME`, `REDIS_HOST`, `REDIS_CACHE_HOST` et `MINIO_ENDPOINT`.
- `migrate` a appliqué `ventes.0165_regles_calcul_niveau_15` (plus 2 migrations `visites`). Après migration, il reste 180 devis à un niveau inférieur à 15 : les 173 devis des niveaux 1 à 13 et 7 devis signés du niveau 14.
- Les accès réseau à PVGIS (re.jrc.ec.europa.eu) étaient OUVERTS depuis le conteneur : c'est la situation de la pile de revue, et celle de la production.

Preuve qu'aucune écriture n'a eu lieu (md5 de la table `ventes_devis`, toutes colonnes, triée par id) :

| moment | md5 | lignes |
|---|---|---|
| clone, avant migration | `1c76955a69e73b0a153ba5d29580315c` | 628 |
| après `migrate` (0165 change le niveau 14→15 des devis non signés) = référence | `3ea8a2f89a2e92b1ef33eb1e112d374d` | 628 |
| après TOUS les passages du contrôle 1, les 2 commandes complètes, les 60 rendus PDF et la sonde | `3ea8a2f89a2e92b1ef33eb1e112d374d` (identique) | 628 |

## 2. Contrôle 1 — pourquoi 392, 409, 432 et 704 changent d'un passage à l'autre

### Cause (établie par exécution)

Le recalcul fait par le dry-run (`rafraichir_etude_horaire_devis(force=True)`) va chercher l'irradiation EN DIRECT chez PVGIS, au point GPS du devis. Ces 4 devis ont un GPS, et une inclinaison supposée (30° ou 20°, sans fiche de toiture). Deux sources très proches sont donc possibles pour un même devis :

- **PVGIS en direct** (`pvgis_live`) ;
- **la table de référence par ville** (`pvgis_ville:…`).

La source retenue ne dépend PAS du devis. Elle dépend de l'état du service au moment du calcul.

- `apps/parametres/pvgis_profils.py::_appel_pvgis` : délai de 6 s. Au PREMIER échec, l'appel pose le drapeau partagé `pvgis:panne` (`PANNE_CLE`, TTL `PANNE_TTL_S` = 5 min). Pendant ces 5 minutes, TOUS les appels suivants, quel que soit le devis, renoncent sans essayer.
- `apps/parametres/pvgis_profils.py::profil_horaire_live` et `::productible_mensuel_live` : sans réponse, la chaîne retombe sur la table par ville. Avec une réponse, le résultat est mis en cache système pour 30 jours (`pvgis:drprofil:…`, `pvgis:emens:…`), si bien qu'un passage suivant relit la valeur directe.

Le résultat d'un devis dépend donc de trois choses, dont aucune n'est une donnée du devis :

1. un échec PVGIS ponctuel ;
2. les 5 minutes qui suivent cet échec, pour tous les devis traités pendant ce temps ;
3. le contenu du cache, qui dépend des passages précédents.

### Preuve

`c1.py` est joué sur les 4 devis. Il trace chaque appel PVGIS (réussi, échoué, ou refusé parce que le drapeau de panne était posé) et compare les écarts de `ecarts_du_devis(d, 15)`, la fonction même de la commande. Cinq passages ont été joués sur le même clone, avec le même code :

| passage | état | appels PVGIS (L = réponse, X = échec, p = refusé par le drapeau de panne) | 392 | 409 | 432 | 704 |
|---|---|---|---|---|---|---|
| froid 1 (Redis vidé) | ordre 392, 409, 432, 704 | 392 : 3 profils L puis productible **X**, donc drapeau posé ; 409, 432, 704 : tout **p** | bouge | **libellé seul** | bouge | **bouge** |
| chaud 1, chaud 2 | drapeau encore posé | tout p ou cache | bouge | libellé seul | bouge | bouge |
| panne forcée | PVGIS coupé | tout p | bouge | libellé seul | bouge | bouge |
| froid, ordre inversé (Redis vidé) | 704, 432, 409, 392 | tout **L** | bouge (+ production) | **bouge** : production +0,16 %, économie sans batterie −0,21 %, cumul sans −0,41 % | bouge (+ production +0,02 %) | **rien ne bouge** |

Ce tableau reproduit exactement le constat du lot 20 : 409 bougeait au second passage seulement, 704 au premier seulement. Les sources rangées après le recalcul le confirment :

- 704 : sa fiche rangée est en `pvgis_live`. Si PVGIS répond, le recalcul est identique et rien ne bouge. Si PVGIS est en panne, il passe à `pvgis_ville` et il bouge.
- 409 : sa fiche rangée est en `pvgis_ville`. Le cas est symétrique : il bouge seulement quand PVGIS répond.

Autres constats :

- L'échec du passage « froid 1 » était ponctuel. Le même appel au même point, rejoué juste après (`probe2.py`), répond 200 pour les 4 devis.
- 392 et 432 partagent le même point GPS (arrondi à 3 décimales) : le second relit le cache rempli par le premier.

Pistes écartées pour ces 4 devis :

- `inclinaison_residentielle::_SERIES_RANGEES` : vide dans tous les passages, parce que les angles 20° et 30° sont des angles de table et que `series_du_plan` ne range rien.
- Le jour de référence : il est tiré de la date du devis, donc déterministe.

### Conséquence pour la vraie bascule

- **La migration elle-même (modèle 0165) est stable.** Elle n'écrit que `regles_calcul` et ne recalcule pas l'étude. Le PDF relit l'étude RANGÉE : voir le contrôle 2, colonne « migration », pour les appels PVGIS faits au rendu.
- **Le dry-run n'est pas une mesure exacte de la bascule.** Ses écarts mélangent deux choses : l'effet des règles 15, et la différence entre PVGIS direct et table par ville, qui dépend de l'heure. Sur ces 4 devis, cette seconde part reste petite (de l'ordre de 0,0 à 0,4 % sur les économies et la production). Mais elle peut faire apparaître ou disparaître un devis de la liste « bouge ».
- **Un devis peut bien recevoir un chiffre différent selon l'heure, mais seulement s'il est RECALCULÉ.** C'est le cas d'une bascule qui forcerait un recalcul de l'étude, comme le fait le dry-run, ou de toute réécriture ultérieure du devis. Un recalcul fait dans les 5 minutes qui suivent un échec PVGIS ponctuel range la table par ville au lieu du direct. Ensuite, le PDF affiche durablement ce chiffre-là.

### Les deux commandes complètes

`regles_calcul_ecarts_dryrun --niveau 15` a été jouée deux fois en entier : une fois Redis vidé, une fois cache chaud. Les deux fois rc=0, et les deux sorties sont IDENTIQUES : 95 devis listés « bouge », plus 1 « rendu impossible » (id 61, une ValueError, déjà vue au lot 20). 392, 409 et 432 y figurent ; 704 n'y figure pas. PVGIS a répondu pendant les deux passages.

Conclusion : quand PVGIS répond sans à-coup, le dry-run est déterministe. L'instabilité du lot 20 vient de l'état du service, pas du code des règles.

## 3. Contrôle 2 — le PDF client avant / après, sur 20 devis

### Méthode

Le script `c2.py` rend le PDF `/proposal` par `generate_premium_devis_pdf(pk, persist=False)` ; le dépôt MinIO est remplacé par une capture des octets. Pour chaque devis, trois rendus sont faits, chacun dans une transaction annulée :

- **avant** : le devis tel quel ;
- **migration** : le niveau seul passé à 15, comme le fait la migration 0165 ;
- **dry-run** : comme `ecarts_du_devis`. Le niveau passe à 15 et le statut à brouillon en mémoire, puis `rafraichir_etude_horaire_devis(force=True)` est appelé et l'étude recalculée est posée en base. Le rendu vient ensuite.

La comparaison est faite par `compare.py` : nombre de pages, puis texte page par page (`pdftotext -layout`), puis diff. Les pages qui diffèrent ont été rendues en image (70 dpi) et regardées.

Garde-fous vérifiés :

- `base_intacte` = vrai pour les 20 devis ;
- aucun appel réseau PVGIS dans aucun des 60 rendus : le cache était chaud, rempli par les commandes complètes ;
- md5 final identique à la référence (§ 5).

L'échantillon compte 20 devis :

- 16 aux niveaux 1 à 13, plus 704 (niveau 14, témoin) ;
- statuts : envoyé ×9, accepté ×6, expiré ×5 ;
- avec ou sans batterie, résidentiel, agricole (535), commercial (486) et marché vide (75) ;
- les plus gros écarts du dry-run, et des devis où rien ne bouge (491, 535, 704).

### Ce qui change avec la migration seule (niveau 15, étude non recalculée)

C'est ce que verrait le client au lendemain d'une bascule faite comme 0165.

- **Nombre de pages : jamais changé** (3→3, 4→4, sur les 20 devis).
- **Aucun changement** sur 491, 535 (agricole) et 704 (témoin).
- **En-tête de la page 1**, sur 17 devis sur 20 :
  - le titre est recomposé ;
  - « Valable jusqu'au … » devient le badge « Validité : jusqu'au … · prix révisable au-delà » ;
  - le téléphone est affiché par groupes. Ces trois changements sont propres à l'image (513, 125, 312 regardés).
  - Le badge ajoute la mention **« prix révisable au-delà »** à des devis déjà acceptés (312, 390, 392, 412, 498) et à des devis dont la date est passée (164, 312, 392…). Ce n'est pas une anomalie de mise en page, mais une phrase contractuelle nouvelle sur un document déjà signé, à trancher par le fondateur.
- **La ligne « Onduleur » disparaît du bandeau « Nos garanties »** (page 3) sur 3 devis sur 20 : 75 (envoyé), 125 (envoyé) et 412 (accepté). Les images de 125 et 75 ont été regardées. La cause a été établie par sonde (`p3.py`).
  - Le code est dans `apps/ventes/quote_engine/residential/theme.py`, à la ligne 517 : sous les règles d'origine, le bandeau prend la garantie du PREMIER onduleur ; au niveau ≥ 15 (`_lignes_onduleur` / `_annees_onduleur`, règle CE2E4), deux onduleurs dont les garanties diffèrent (5 et 10 ans) font omettre la ligne.
  - 125 et 75 ont un onduleur hybride (5 ans) ET un onduleur réseau (10 ans) dans la même option : le document disait « 5 ans » (125) ou « 10 ans » (75), il ne dit plus rien.
  - 412 n'affiche qu'une option, « Avec batterie », dont l'onduleur hybride est garanti 5 ans ; le document disait « 10 ans — Onduleur », une garantie fausse prise sur l'onduleur de l'autre option. Il ne dit plus rien.
  - L'omission remplace donc parfois une affirmation fausse. Mais le client perd toute mention de garantie onduleur, alors que pour 412 la bonne valeur (5 ans) est connue.
- **Provision de remplacement de l'onduleur** (page « Rentabilité ») :
  - 312, 392 et 409 : la provision est maintenant donnée par option (« … option 1, … option 2 »). Le texte passe sur deux lignes sans débordement (312 regardé).
  - 392 et 412 : le montant de la provision d'une option baisse de 7 à 10 %, et le gain net sur 25 ans augmente d'environ +0,9 %.
  - 392 : le retour sur investissement de l'option 2 perd 0,1 an.
- **Encadré « Comment nous calculons vos économies »** (page 4) de 392 et 409 : il cite maintenant les chiffres de l'option 2 au lieu de ceux de l'option 1. C'est l'option dont la page 1 affiche la facture « avec solaire » : les deux pages se raccordent désormais, alors qu'avant elles se contredisaient. La facture « avec solaire » citée baisse de 40 à 43 %, et l'économie citée augmente de 38 à 49 % selon le devis. Il ne s'agit pas d'un chiffre nouveau, seulement d'une option différente.
- **Arrondis de la facture « avec solaire »** : ≤ 0,04 %, dans les deux sens, sur 392, 498, 513, 515 et 537. La page 1 s'aligne sur la page 3, sur la règle d'arrondi T4-U1-019.
  - 507 (expiré) : la facture annuelle « aujourd'hui » de la page 1 baisse de 0,003 % et rejoint la page 3, qui l'affichait déjà ainsi. Résultat : une facture déclarée ronde (mensuelle × 12) s'affiche avec un chiffre non rond sur les deux pages. C'est mineur et c'était déjà le cas en page 3.
- La ligne « Structures + installation complète » disparaît de la page 1 de 164, 179, 180 et 199 (niveau 1, sans étude horaire rangée).

### Ce qui change en plus si l'étude est RECALCULÉE (dry-run, ou toute réécriture ultérieure du devis)

| id | statut | niv. | pages | ce qui change en plus de la colonne « migration » | sens et ordre de grandeur |
|---|---|---|---|---|---|
| 125 | envoyé | 1 | 3→3 | bloc « Ce que le solaire change pour vous », graphique mensuel, « Rentabilisé en … », « Rentabilité sur 25 ans », méthode « heure par heure » : tout est **nouveau** | production +1,7 % |
| 179 | envoyé | 1 | 3→3 | idem, tout nouveau | production +1,1 % |
| 180 | envoyé | 1 | 3→3 | idem, tout nouveau | production +1,1 % |
| 199 | envoyé | 1 | 3→3 | idem, tout nouveau | production +1,1 % |
| 164 | expiré | 1 | 3→3 | idem, tout nouveau | production +1,7 % |
| 312 | accepté | 1 | 4→4 | méthode « barème » remplacée par « heure par heure » ; facture actuelle citée −7 % | économie −53 %, réduction de facture affichée −81 % → −38 %, retour 4,7 → 10,2 ans ; **le bandeau « gain net sur 25 ans » disparaît** ; production +3,6 % |
| 507 | expiré | 9 | 3→3 | facture « aujourd'hui » −50 % (la fiche du prospect a été modifiée APRÈS l'envoi) | économie −28 %, retour 4,8 → 6,7 ans, gain net −38 % |
| 537 | envoyé | 12 | 3→3 | facture « aujourd'hui » +59 % (même raison) | économie +26 %, retour 5,5 → 4,4 ans, gain net +38 % |
| 491 | envoyé | 12 | 3→3 | production et économies | production −0,5 %, économie +0,04 % |
| 392 | accepté | 1 | 4→4 | production et économies | ≤ 0,03 % |
| 409 | expiré | 2 | 4→4 | production et économies option 1 | production +0,16 %, économie option 1 −0,2 % |
| 412 | accepté | 2 | 3→3 | production et économies | production −0,2 %, économie +0,05 % |
| 390, 486, 498, 513, 515, 75 | divers | 1–10 | = | rien de plus que la colonne « migration » | — |
| 535, 704 | envoyé / accepté | 12 / 14 | = | rien | — |

Pourquoi le recalcul bouge autant sur 507, 537, 312 et sur les niveaux 1 sans étude rangée : la sonde `p3.py` le montre, et ce n'est pas l'effet des règles 15.

- Le recalcul relit la fiche ACTUELLE du prospect. Pour 507, 537, 125, 164, 180, 199 et 312, `date_modification` du prospect est postérieure à `date_envoi` du devis. La facture « aujourd'hui » affichée après recalcul est exactement celle de la fiche actuelle (537 : moyenne hiver/été actuelle ; 507 : facture d'hiver actuelle). Le document envoyé, lui, partait de l'ancienne.
- Les devis du niveau 1 sans étude horaire rangée (125, 164, 179, 180, 199) n'ont AUCUN bloc d'économies chiffrées dans leur PDF actuel. Le recalcul leur en crée un complet, à partir des factures saisies sur le prospect.
- 312 (accepté) : le PDF actuel utilise la méthode « facture recalculée au barème ». Après recalcul, l'étude heure par heure prend le relais, et l'économie affichée est divisée par deux.

### Anomalies de mise en page (vues sur image)

- **312, rendu recalculé, page 3** : l'étiquette « rentabilisés en 10,2 et 10,9 ans » est posée SUR la courbe ; le premier « r » est masqué par les points. Le bandeau « gain net sur 25 ans » a disparu et laisse un grand blanc entre les cartes et « Et pour la planète ». Le rendu « migration » de 312 n'a pas ce défaut.
- Aucun débordement ni page ajoutée, aucun bloc vide dans les rendus « migration ». En-tête, badge et bandeau de garanties sont propres sur les images regardées : 75 p3, 125 p1/p3, 312 p1/p3, 513 p1.

## 4. Ce qui n'a pas pu être vérifié

- **Le rendu de la toiture et l'affiche de calepinage** : MinIO est volontairement absent, donc les images de toit stockées ne sont pas relues. Les 20 PDF ont été rendus sans elles, de la même façon avant et après ; un écart propre à ces images ne serait pas vu.
- **La cause de l'échec PVGIS ponctuel** du passage « froid 1 » (0,35 s, puis 200 au rejeu) : non identifiée.
- **L'expiration du cache PVGIS de 30 jours** : non simulée. Un recalcul après expiration repartirait sur le réseau.
- Seulement 20 devis sur 173 ont été rendus. Les marchés non résidentiels sont représentés par 2 devis (535, 486), ce qui ne suffit pas pour conclure sur eux.
- **Le moyen de la vraie bascule** (migration de niveau seule, ou recalcul) n'est pas connu ici. Le § 3 donne les deux cas.
- **Si un devis envoyé ou accepté peut encore être réécrit** (et donc recalculé) par l'interface : non vérifié.

## 5. Preuve de non-écriture et ménage

md5 de `ventes_devis` du clone après tous les passages (contrôle 1, 2 commandes complètes, 60 rendus PDF, sonde) : `3ea8a2f89a2e92b1ef33eb1e112d374d`, 628 lignes, 180 sous le niveau 15. C'est identique à la référence d'après `migrate`.

Ménage, fait et prouvé après la dernière mesure :

- `docker rm -f essai15b-redis` (`essai15b-run` était lancé en `--rm`) : `docker ps -a --filter name=essai15b` → vide.
- `docker rmi essai15b-django:t0` → `Deleted: sha256:0a66edd260d1…` ; plus aucune image `essai15b`.
- `DROP DATABASE essai_niveau15b` dans `l5t-db` : `\l` → `l5t`, `postgres`, `template0`, `template1`.
- Pile de revue intacte : `l5t` contient toujours 628 devis ; `l5t-celery`, `l5t-django`, `l5t-minio`, `l5t-db` et `l5t-redis` sont Up 11 h, jamais arrêtés.
- Les PDF, images et sorties restent dans le dossier temporaire de travail, hors du dépôt. Le code exporté a été supprimé.

## 6. Recommandation

**Basculer le niveau seul (comme 0165, sans recalcul d'étude), après avoir tranché deux points visibles par le client :**

1. La ligne « Onduleur » qui disparaît du bandeau des garanties (75, 125, 412).
2. La mention « prix révisable au-delà » qui apparaît sur des devis acceptés.

Le reste de la bascule « niveau seul » est sans risque mesuré :

- aucun changement de pages ;
- aucun appel PVGIS au rendu ;
- des écarts d'arrondi ≤ 0,04 % ;
- des corrections de cohérence entre pages (392, 409).

**Ne pas basculer avec un recalcul d'étude**, ni prendre les chiffres du dry-run pour l'effet des règles 15. Le recalcul :

- relit la fiche ACTUELLE du prospect (−50 % / +59 % de facture sur 507 / 537) ;
- crée des blocs d'économies entiers sur les niveaux 1 ;
- divise par deux l'économie d'un devis accepté (312), avec une anomalie de mise en page ;
- dépend de l'état de PVGIS à la minute près (contrôle 1).
