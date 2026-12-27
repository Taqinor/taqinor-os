PRÊT À JUGER 4a98349b12 (ACAL2173 et S1 ; U1 à U4 en cours)

# Lot 92, cloud A (serveur) : rapport

Branche `lot92/cloud-a-serveur`, avec `origin/dev-lot92` (fe49e6fd9c) fusionnée.

## Critique du lot 92, C1, C2 et captures du générateur : 2b080a06bd

- **C1** : « Auto-remplir » d'un pompage prend les panneaux et les kWc du kit posé (`kit.inclus`), jamais le `champ` du devis enregistré. Test `DevisGeneratorGoldenGestes.test.jsx`, « lot 92 — Auto-remplir agricole sur un devis de 8 panneaux » : message « 9.94 kWc (14 panneaux) », champ à 14, aucun avis « la cible en vise » après deux clics. Rouge sans le correctif. `test_lot91_n2_…` ne fige pas le défaut : il décrit la réponse du serveur, où `champ` dit bien les lignes enregistrées ; il est inchangé.
- **Reste, vu dans le code** : la carte d'étude agricole (`PanneauAgricole.jsx:191`) continue de décrire les lignes enregistrées jusqu'à l'enregistrement. C'est la règle de N2.
- **C2** : « Rails de montage », « Support de montage », « Fixation et pose sur toiture » partent avec l'ancienne structure. Test par la route `test_lot92_critique_une_fixation_de_montage_part_avec_l_ancienne_structure` ; l'option jamais retirée reste verte (47 tests du fichier OK).
- **Captures du générateur (11 rouges en CI)** : la cause est S1, demandé dans la liste. Dans les onze gestes, les seules lignes changées sont les deux mêmes, `crmApi.getClients` et `crmApi.getLeads` : `page_size` 200 devient 50. Voulu, aucun autre écart. Les gestes : auto-remplir agricole, auto-remplir résidentiel, brouillon, lead et client, lignes, pied de création, recalcul, surcharge, refus de validation, version restaurée, villas. « Auto-remplir agricole » lisait déjà 14 panneaux dans le `champ` et dans le `kit` : C1 n'y change rien, d'où le nouveau test.
- Contrôle : tous les tests du générateur, 76 fichiers, 587 tests verts ; lint vert ; gardes vertes ; `check_tests_source_regex` OK.
- **Hors de mon périmètre, même CI** : `e2e-shard (1)` a trois échecs d'écran, `calepinage-mesures-hauteurs.spec.js:286` et `:387`, `calepinage-parcours.spec.js:982`. Je ne les ai pas étudiés.

## CI du lot 92, D1 et D2 : bbc5d6f994 et 3359f9fe8c

- **D1** : `calepinage-juger-simulations` est placée avant `taches-balayer`, qui reste la dernière entrée.
- **D2** : 454 requêtes, puis **449** ; la limite de 450 n'est pas relevée. Sans le jugement rangé, ce chemin en fait 447. Les sept requêtes ajoutées sont la même question, « ce devis (6 fois) ou ce lead (1 fois) a-t-il un calepinage ? » : `SELECT 1 FROM calepinage_calepinage WHERE company_id = … AND devis_id = …`. Un devis automatique est enregistré six fois ; la question est maintenant posée une fois par transaction. **La marge n'est que d'une requête** : tout ajout sur ce chemin refera rougir ce test.
- Contrôle : `apps.taches.tests.test_balayage` et `apps.ventes.tests.test_devis_auto` entiers, 84 tests OK ; `test_calx390_budgets_requetes` et `test_api_liste`, 177 tests OK.

## ACAL2173, jugement de chaque ligne : FAIT, d394ae1503 et 4a98349b12 (D-ACAL-395)

Le verdict de l'ouverture du dossier est rangé sur la ligne quand quelque chose change, et la liste le lit avec la ligne.

| Fini quand | Preuve (`test_calx390_budgets_requetes.py`, sauf mention) |
|---|---|
| Même verdict que l'ouverture | Onduleur archivé, sans prix, fiche changée, batterie épuisée, lead triphasé ou à la corbeille : six tests `…_la_ligne_se_dit_perimee`. Inchangé : `test_onduleur_inchange_…`. Sans simulation : `test_sans_simulation_…` |
| 12 requêtes, 5 s | `test_une_page_de_50_lignes_tient_le_plafond_…`. Mesuré ici : 50 lignes, **10 requêtes, 0,08 s** |
| La lecture ne calcule rien et ne met rien en file | Même test, et `_carte`, utilisé par tous les cas |
| Reprise à blanc, puis idempotente | `test_la_reprise_est_a_blanc_par_defaut_puis_idempotente` |
| Migration réversible | 0047 jouée dans les deux sens sur ma base d'essai (colonne posée, retirée, posée) |
| Multi-société | `test_sans_simulation_ni_pour_une_autre_societe_…` |
| Mutant | Verdict rangé ignoré : la ligne redevient « non vérifiée », contrôlé dans les six cas |

- **Quand le verdict est rendu** : après l'enregistrement d'un produit, d'une fiche technique, des gammes, d'un lead, d'un devis ou d'une conception, par la tâche `calepinage.juger_simulations`, qui part 10 s après.
  Un mouvement de stock ordinaire ne rejuge rien. Coût : 50 dossiers en 6,6 s, dans Celery.
- **Limite** : une écriture en masse (`update()`) n'émet aucun signal. La ligne reste alors « simulation du JJ/MM » jusqu'à la passe de nuit (3 h 40). L'essai n'a pas de tâches planifiées : cette passe n'y tourne pas.
- **À jouer après le déploiement**, par société : `python manage.py juger_simulations_rangees --company-id <id>` (à blanc), puis avec `--appliquer`.
- Un lecteur, un dossier archivé ou figé n'écrivent toujours rien en ouvrant le dossier.

**Contrôles** : les gardes de forme sont vertes. Toute la suite calepinage a tourné (9 760 tests) : deux échecs venaient de mon code, corrigés et rejoués. Les autres existent aussi sans mon code
(stockage MinIO absent ici, fuseaux et tri de cette machine), comparés à la version d'avant ; pour 24 échecs du deuxième groupe, j'ai seulement lu l'erreur de connexion à MinIO.
La suite `vitest` entière n'est pas encore finie : les 158 tests ciblés et `npm run lint` sont verts.

## S1, générateur de devis : pages de 50, trois lectures à la fois : 8ee86c2d75

Mesuré en HTTP réel sur 420 leads et 310 clients ; tous restent trouvables.

| | Avant | Après |
|---|---|---|
| Demandes | 5 | 16 |
| Lectures à la fois | 8 au plus | 3 au plus |
| Octets en tout | 2,9 Mo | 2,9 Mo |
| Réponse la plus lourde | 866 Ko | 288 Ko |

## À lire d'abord

- **QUANTITÉ ET PRIX QUI CHANGENT, nouvelles variantes seulement** : devis à deux options de tailles différentes, avec des kits ou des structures communs aux deux. Exemple rejoué : 12 et 14 panneaux,
  14 kits, × 0,8 donne 10 et 11 panneaux ; **12 kits avant, 11 après**. Aucun devis existant ne bouge.
- Q1 vert, Q2 fermé, une correction pour Q3, deux textes proposés pour Q4.
- La question de R5 est répondue (« Juger chaque ligne ») et construite : voir ACAL2173. La pente de la fiche sans pan dessiné est répondue (D-ACAL-394).
- S2 : la version de cloud B (7c5bc5a5b8) est gardée, la mienne est retirée.
- Le chiffre « 78 sur 89 » n'est **pas vérifié** : voir Q4.

## Q1, `check_forme_code` : vert, 726eff246c

- L'enveloppe des requêtes identiques (`ActionIdempotenteMixin`) sort de `calepinages.py` vers `calepinage/views/idempotence.py`. Même code, `calepinages.py` rétrécit.
- **Mon erreur** : au N3, j'avais lancé la garde avant de commiter, et elle ne juge que les commits. Je la lance maintenant après chaque commit, avant la poussée.
- Variantes, photos et relevé : 144 tests, OK ; double envoi de « Générer le devis » : OK.

## Q2, les deux défauts du critique : fermés par N1 et N2

**a) Eau du pompage.** Son tableau, rejoué sur cette branche avec le même pan à 45° sud, sans nombre de panneaux envoyé par l'écran :

| Panneaux au devis | m³/jour rangé | Écran avant (critique) | Écran maintenant |
|---|---|---|---|
| 6 | 0,0 | 136,8 | 0,0 |
| 10 | 57,1 | 136,8 | 57,1 |
| 12 | 110,3 | 136,8 | 110,3 |
| 20 | 237,7 | 136,8 | 237,7 |

Le test `test_lot91_n2_l_ecran_d_un_devis_ouvert_decrit_ses_lignes` joue maintenant aussi ce cas (écran qui n'envoie rien), à 12 panneaux.

**b) Double de la pose.** La désignation décide quand l'article n'a pas de rapport. « Main d'oeuvre et pose » sous le suivi nomme « Installation », avec ou sans rôle `suivi`
(`test_lot91_n1_…`, par la route). « Coffret de protection AC/DC » sous le même article est lu comme une protection : vérifié sur la fonction seule, pas par la route.

## Q3, les trois remarques

- **Ligne verrouillée, quantité qui suit : voulu, rien à faire.** Le verrou protège le prix tapé. La quantité tapée ne se recopie pas dans une variante de taille (règle QJR84, écrite dans
  `creer_variante_de_taille`), et D-ACAL-392 dit « chaque ligne suit ».
- **Kit commun à deux options : défaut, corrigé, 845e68bbe8.** La ligne commune prenait toujours le rapport de l'option sans batterie. Elle suit maintenant l'option dont elle sert les panneaux (son compte
  en est un multiple), la plus grande d'abord. Test rouge avant (12 et 23 au lieu de 11 et 22) : `test_qj15_variants.py::…::test_lot92_une_ligne_commune_suit_l_option_dont_elle_sert_les_panneaux`.
  Module entier : 27 tests, OK.
- **Pente de la fiche sans pan dessiné : répondue par le fondateur, D-ACAL-394 (« Garder plein sud »).** Un pompage sans dessin reste calculé plein sud à 20°, même si la fiche porte une autre pente. Aucun
  code changé, aucun chiffre ne bouge. Texte de D-ACAL-390 corrigé.
  Tenu par `test_agr123_rafraichir_pompage.py::…::test_d_acal_394_sans_pan_dessine_la_fiche_ne_change_pas_l_eau` (fiche sans pente, à 20° et à 45° : même eau).

## Q4, les deux textes

**Le chiffre 78 sur 89 n'est pas vérifiable ici** : ma base de tests n'a aucun calepinage et aucune commande de semis n'en crée pour un lead ; je n'ai pas trouvé la fiche du lot 88 dans le dépôt. Pour le
relire sur votre base, en lecture seule (un `SELECT` sur une colonne, rien d'appelé ensuite) :

```bash
docker compose exec -T django_core python manage.py shell -c "from collections import Counter; from apps.calepinage.models import Calepinage as C; print(Counter(((r or {}).get('autoconsommation') or {}).get('taux_source') or 'aucun taux' for r in C.objects.filter(lead_id__isnull=False).values_list('resultat', flat=True)))"
```

`autre_installation` compte les conceptions qui décrivent une autre installation, à la date de leur dernière simulation. Requête essayée sur ma base de tests avec un calepinage.

**ACAL2024, « fini quand » proposé.** Le code compare la conception à la **pose simulée**, pas au devis (`etapes/autoconsommation.py::_ecart_conception_pose`).

> fini quand, pour un calepinage de lead, `taux_source` dit d'où viennent les deux taux servis : `conception` quand la conception rangée décrit la pose simulée (même puissance, batterie des deux côtés ou
> d'aucun) ; `autre_installation` quand elle en décrit une autre, les taux étant alors ceux de la pose et la définition le disant ; `pose` pour un résidentiel sans batterie dont la simulation horaire est à
> jour (D-ACAL-324) ; que le verdict de batterie n'appelle pas `bilan_autoconsommation` ; et que la recherche du plus petit nombre de panneaux lit la série de la simulation rangée, sans en relancer une.
> Preuve en direct : les taux de Résultats égalent ceux de la conception du lead quand `taux_source` vaut `conception` ; sinon la définition affichée dit pourquoi ils diffèrent.

Preuves, 82 tests, OK :
- conception : `test_conso_couv_auto.py`, `test_avec_batterie_les_taux_restent_ceux_de_la_conception_et_le_disent` ;
- autre installation : même fichier, `test_t4_x7_002_conception_d_une_autre_puissance_les_taux_de_la_pose` et `test_t4_x7_002_conception_avec_batterie_pose_sans_les_taux_de_la_pose` ;
- sans batterie : `test_sans_batterie_le_bloc_publie_les_taux_de_la_simulation_et_le_dit` ;
- verdict : `test_calx188_batterie.py::…::test_acal793_faits_de_deux_jours_connus` ;
- série rangée : `test_acal1917_la_couverture_lit_la_simulation_stockee` (la part à une taille) ; la recherche reçoit cette série de `balayage.py` l. 651, lu dans le code.

**ACAL2025, « fini quand » proposé.**

> fini quand `_produits_du_devis` et `cible_de_l_option_retenue` sont supprimés, et que la conception retenue du devis n'est lue, dans le calepinage, que pour décrire ou comparer le devis lui-même : la
> comparaison (`_ecart_devis_et_motif`, `_devis_du_dossier`), le devis reçu par le client (`bloc_devis_retenu`, `_devis_recu_du_calepinage`, `_devis_recu_de_la_chaine`, `_devis_recu_du_lead`,
> `controles_electriques`), sa production imprimée (`_production_du_devis_lie`), son propre module (`_module_du_devis`) et la commande de liste (`_lignes_du_devis`) ; seule exception de source :
> `onduleur_du_calepinage_lie` quand la conception n'en désigne aucun (D-ACAL-362).

- Les trois lecteurs que vous citez jugent ou décrivent le devis, aucun ne nourrit la conception.
- Preuve : `test_acal_design_context_devis.py::LignesDuDevisPlusSourceTest`, trois tests, OK ; `test_lot90_les_lecteurs_du_devis_retenu_sont_ceux_de_la_tache` tient cette liste fermée : un lecteur de plus
  le fait rougir.

## Q5

- N4 et N5 sont finis (`lot91-A-RAPPORT.md`). ACAL2150 et ACAL2178 ne sont plus ouvertes sur `dev-lot92`.
- **ACAL464** reste ouverte alors que ses tests existent et passent (huit `test_acal464_…`) : prête à juger.
- **ACAL1917, D-ACAL-393 : c'est bien le fondateur qui l'a prise, pas moi.** Je lui ai posé la question dans cette session le 27/12 (« Accepter « en attente de la simulation » juste après un
  enregistrement ? »), avec ma recommandation d'accepter. Il a répondu lui-même « Accepter cette attente ». Je ne la marque donc pas « à confirmer ». Elle est inscrite (de194cf334) sur mes branches `lot91`
  et `lot92` seulement, ce qui explique que vous ne l'ayez pas vue. Vous pouvez la lui faire redire avant de cocher.
- Les autres tâches ouvertes demandent un écran, PVGIS, ou un geste de l'orchestrateur : aucun test à écrire au serveur.

## R1, les trois phrases

| Défaut | Vient de | État |
|---|---|---|
| L92J-1, « La conception affiche l'onduleur repris… » à tort | serveur | corrigé, 354f7d71ef |
| L92J-2, « fiche à compléter » écrite deux fois | serveur | corrigé, 354f7d71ef |
| L92J-3, « qu'en resynchronisant cette nouvelle version » | écran | pour cloud B |

- **L92J-1 et 2**, `calepinage/services/devis_apercu.py`. La raison est dite une seule fois, à côté de l'onduleur annoncé. La phrase sur la conception ne reste que si la conception montre encore l'onduleur
  de l'original ; elle ne redit plus la raison.
- Test : le chemin réel par les routes, copie d'un onduleur à fiche incomplète. La carte Électrique montre l'onduleur du devis, l'aperçu n'a plus d'écart.
- Quatre textes attendus par les anciens tests ont été réécrits en conséquence. À rejouer à l'écran sur 1118 et 1122.
- **L92J-3** : `frontend/src/features/calepinage/atelier/coque/etapes/EtapeResultats.jsx`, l. 185 à 188 (`phraseReviserSurLaConception`), et son test l. 1503. Au serveur, la nouvelle version est composée sur la
  conception du lead, reliée au calepinage, puis marquée à jour si aucune ligne ne doit changer (`ventes/conception/brouillons.py`, `reviser_sur_la_conception`). Texte proposé pour la fin de la phrase :
  « Si votre pose demande d'autres lignes, « Resynchroniser le devis » (étape Documents) les montre avant de les changer. »

## R2, les vignettes de la liste : b4ccce6efa

- **Où vont les 6 s** : pas dans la liste, d'après la mesure L92J-ACAL2173. La réponse arrive en 0,8 s, les vignettes suivent d'une dizaine de millisecondes, et 24 ou 50 lignes prennent le même temps. Le reste est le
  démarrage de l'ERP dans le navigateur, page rechargée. **Je n'ai pas mesuré ce démarrage** : il demande l'ERP d'essai.
- **Ce qui était quand même à corriger au serveur** : chaque carte recevait l'image d'origine en taille entière, gardée 5 minutes seulement par le navigateur.
- **Maintenant** : la liste sert une image réduite à 640 px, gardée 7 jours. Son adresse porte sa version (`?vignette=<version>`), donc une image redéposée est revue aussitôt. L'original n'est relu qu'une fois.
  La même adresse sans `?vignette=` sert toujours l'original, pour la fiche.
- **Ordre de grandeur**, sur quatre captures du dépôt et non sur de vrais rendus : 1,7 à 2,2 Mo deviennent 9 à 24 Ko, pour 70 à 150 ms de calcul par image, la première fois seulement.
- La première ouverture après la mise en service paiera donc ce calcul pour chaque image de la page. Rien à changer à l'écran.

## R3, catalogue indisponible et 502

- **Le catalogue n'est pas la cause.** `GET calepinage/calepinages/<id>/modules-disponibles/` : 20 requêtes, avec ou sans 40 modules ajoutés ; 0,08 s, et 0,25 s avec 40 modules et une grosse simulation rangée.
  L'écran l'attend 20 s, deux fois si rien ne répond : le message veut dire que le serveur était occupé, ou qu'il a répondu une erreur.
- **La lecture lourde est à l'ouverture du générateur** : `GET crm/leads/?page_size=200`. `DevisGenerator.jsx` l. 816 à 820 lit tous les clients et tous les leads par pages de 200, jusqu'à 8 à la fois.
  Mesuré ici, sans autre charge : 200 leads à deux devis = 1,1 s et 1,4 Mo ; 50 leads = 0,25 s. Le code du CRM note 17 s pour la même page sur un serveur chargé (`crmSlice.js` l. 100).
- L'ERP d'essai n'a que 6 places (2 processus de 3) et 1,5 processeur : une seule ouverture du générateur peut toutes les prendre. Le nombre de requêtes de cette page est fixe (14) ; je n'y ai rien changé.
- **Pour cloud B** : faire comme la page des leads, qui a déjà réglé ce problème : pages de 50 (`LEADS_PAGE_SIZE`), 3 à la fois au plus (`concurrency: 3`).
- **La cause des 502 n'est pas prouvée.** Une lenteur seule ne donne pas un 502. Des 502 groupés, sur des adresses sans rapport, qui disparaissent au rejeu, ressemblent à un processus tué, par exemple faute de
  mémoire (1 100 Mo pour l'essai). Deux lectures le diront, sur le serveur :

```bash
docker inspect essai-django --format 'tué faute de mémoire : {{.State.OOMKilled}}, redémarrages : {{.RestartCount}}'
```

```bash
docker logs --since 72h essai-django 2>&1 | grep -E "SIGKILL|WORKER TIMEOUT|Booting worker" | tail -20
```

## R4, ACAL2060

Déjà écrite au rapport du lot 91, section N4, avec la ligne à lire. La commande, en lecture seule :

```bash
docker compose exec -T django_core python manage.py acal_dryrun_coupures_signature
```

## R5, D-ACAL-365 et le « Then » d'ACAL2173 : la question au fondateur

> Je recommande de garder la liste rapide : quand l'onduleur choisi aurait changé depuis la simulation, elle affiche « simulation du JJ/MM » sans la dire périmée, et c'est l'ouverture du dossier qui le dit ; d'accord ?

- **L'écart** : le « Then » demande que chaque ligne juge elle-même sa péremption d'après l'onduleur, et que les anciennes simulations soient recalculées une fois. D-ACAL-365 laisse ce jugement à l'ouverture.
- **L'autre choix** coûtait environ 5 s et 3 050 requêtes pour 50 lignes, pour un plafond de 12.
- Si la réponse est oui, le « Then » d'ACAL2173 est à réécrire ainsi. Si c'est non, il reste à construire.

## Contrôles de R1 et R2

- Modules de test qui touchent l'aperçu du devis, plus vignettes, contrats, budget de requêtes et rattachements : verts, sauf un.
- **Le seul rouge** : `test_tri_titre_suit_le_nom_affiche_sans_casse_ni_accents`, rouge aussi avant R2. Ma base locale trie en `C.UTF-8`, donc « É » après « z » ; la CI le jugera.
- Trois fichiers de test d'écran qui lisent ces deux contrats : 218 tests, verts. Gardes vertes sur b4ccce6efa.
