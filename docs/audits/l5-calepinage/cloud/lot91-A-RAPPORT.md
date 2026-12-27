PAS PRÊT

# Lot 91, cloud A (serveur) : rapport

Branche `lot91/cloud-a-serveur`, tirée de `dev-lot90` (5b1c637200). Le retrait des doubles est à part, sur `lot91/retrait-doubles`.

## À lire d'abord

- **Retrait des doubles (D-ACAL-387) : corrigé, branche `lot91/retrait-doubles`, 7dbb797913.** Le défaut du critique était réel, rejoué sur le code d'avant : trois échecs.
- **Une question au fondateur sur la pente d'un pompage (D-ACAL-386)**, plus bas.
- D1, D3, D4, C21, C22 et A70 à A73 étaient déjà finis et sont partis avec le lot 90 (`lot90-A-RAPPORT.md`). Il reste A74.

## Le retrait des doubles (D-ACAL-387)

- **Une ligne ne part que si son nom ne dit que son genre.** Les mots permis sont listés par genre (`MOTS_DU_GENRE`) ; la marque de l'article et les calibres (« 63A ») ne comptent pas. Un mot inconnu garde
  la ligne. Le nom de l'article est lu aussi.
- **Restent, avec l'avis « à vérifier : peut faire double »** : « Pose d'un garde-corps », « Pose d'une borne de recharge », « Montage échafaudage », « Grille de protection anti-oiseaux »,
  « Installation, entretien compris ».
- **Restent, sans cet avis** : « Contrat annuel de nettoyage de l'installation », « Maintenance du tableau de protection ». **Écart voulu avec la commande**, qui demandait l'avis pour l'entretien aussi : il
  dirait encore à tort qu'un nettoyage double la pose (règle de C18). La réponse dit « ligne hors conception, gardée ».
- **Partent** : « Coffret de protection AC/DC », la même en « 63A », « Main d'oeuvre et pose ».
- **Le même trou existait par un second chemin**, `_contredite` : un travail vendu sous un article classé « installation », ou à fiche « protection », partait sans même regarder son nom. Fermé, et testé.
  Cette fonction sert aussi à « Mettre à jour » sur un brouillon, qui garde donc plus de lignes qu'avant.
- **Une ligne en option n'est jamais retirée**, même quand la version ne vend plus l'option qui la portait. Seule exception : une ligne posée par le moteur, qu'il repose lui-même.
- **Contrepartie** : un vieux coffret au nom inhabituel reste à côté du neuf, avec l'avis. Le vendeur le retire à la main.
- **Tests**, par la route : `test_err_qjr570_ligne_composee.py::ReviserSansPerdreUneLigneTests::test_lot91_seul_un_nom_qui_ne_dit_que_son_genre_est_retire` (sans rôle, puis articles classés ; total compris) et
  `…::test_lot91_une_ligne_en_option_n_est_jamais_retiree`. Quatre mutants rouges : règle des mots, chemin de l'article, entretien en tête seulement, option. Module entier : 45 tests, OK. Révision dans
  `test_conception_lead` : 6 tests, OK. Les cinq gardes et `lint-imports` : verts.

## La pente d'un pompage : ce que le code fait (D-ACAL-386)

Deux pans dessinés à 10° et 45°. Si la fiche du lead porte une pente de 20°, les deux deviennent 20° ; l'orientation de chaque pan reste. Sans pente sur la fiche, 10° et 45° servent.
Test : `test_agr123_rafraichir_pompage.py::PoseReellePompageTests::test_d_acal_386_la_pente_de_la_fiche_passe_devant_celle_des_pans`.

- **C'est un écart avec les mots de la réponse** : « Pans dessinés (inclinaison et orientation des pans du calepinage, sans simulation) ». Elle ne parle pas de la fiche.
- **C'est conforme à la règle qu'elle étend** : D-ACAL-325 donne la priorité à la pente de la fiche, pour le résidentiel, le commercial et l'industriel. Mais ce libellé a été reconstitué du code, et son entrée
  dit « à confirmer par le fondateur ».
- **Rien n'est changé.** Question : « Quand la fiche du lead donne une pente et que les pans dessinés en donnent d'autres, laquelle sert à calculer l'eau d'un pompage ? » Je recommande celle des pans : elle
  est par pan, et c'est ce que dit la réponse. Un champ au sol n'est pas concerné, il garde déjà la sienne.

## A74, la grande passe

En cours. Voir la prochaine poussée.
