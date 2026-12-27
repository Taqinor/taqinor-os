PRÊT À JUGER 07b70fe383

# Lot 92, cloud A (serveur) : rapport

Branche `lot92/cloud-a-serveur`, avec `origin/dev-lot92` (fe49e6fd9c) fusionnée.

## À lire d'abord

- **QUANTITÉ ET PRIX QUI CHANGENT, nouvelles variantes seulement** : devis à deux options de tailles différentes, avec des kits ou des structures communs aux deux. Exemple rejoué : 12 et 14 panneaux,
  14 kits, × 0,8 donne 10 et 11 panneaux ; **12 kits avant, 11 après**. Aucun devis existant ne bouge.
- Q1 vert, Q2 fermé, une correction pour Q3, deux textes proposés pour Q4.
- Plus aucune question ouverte pour le fondateur : la pente de la fiche sans pan dessiné est répondue (D-ACAL-394).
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
