# Rejuge16 — rapport du relecteur neuf (préfixe ZG)

Pile chl5, écran http://127.0.0.1:5261, commit 4fb897ec52. Comptes : rev_technicien (390), rev_responsable (1440).
Captures : `C:/Users/kasri/AppData/Local/Temp/claude/s/014404240839/scratchpad/fin3/rejuge16/cap/`.

## Verdicts
- Point 1, ACHT1922 : **PARTIEL**. Tous les montants avec marque de monnaie sont masqués et tout est lisible au bureau ; mais le calibre « DH 63 » / « DH 40 » est encore pris pour de l'argent dans 13 phrases de matériel (ZG-1).
- Point 2, dossier as-built : **PARTIEL**. Premier dépôt, refus au Technicien et cas industriel bons ; le second dépôt est impossible à l'écran une fois que la pièce compte (ZG-2), il n'a réussi que par l'API.
- Point 3, loi 82-21 : **PASS**, avec quatre réserves (ZG-5 à ZG-8).

## Point 1 — ACHT1922
Gestes : 188 phrases en notes sur l'intervention 29, 38 sur la 30, une note mixte au fil du chantier 119. Lues en rev_technicien 390 (consignes, notes, compte rendu à l'écran, fiche, sur le toit, documents, fil), puis au bureau 1440.
- À masquer : les 5 phrases de la tâche, les 10 du brief et mes 40 formes d'argent sont toutes masquées.
- À lire : les 9 du brief sont intactes. 13 de mes phrases de matériel sont masquées à tort (ZG-1).
- Bureau 1440 : 188/188 et 38/38 en clair, aucun masque (`c1-iv29-dh40.png`, `c1-fil.png`).
- Aucune erreur HTTP ni de console.
- Nombres nus, hors verdict : « Karim 12K », « onduleur à 18 500 », « marge de 20 % » se lisent tels quels.

**ZG-1 (moyen)** — un calibre de disjoncteur « DH nn » devient « [montant réservé au bureau] » quand aucun mot comme « coffret » ou « disjoncteur » n'est à côté. Rejoué deux fois. Attendu : le Technicien lit quel différentiel poser.
Masquées à tort : « DH 63 sur le départ PAC », « Mettre DH 40 côté batterie », « DH 63 à remplacer », « DH 40 en amont, DH 63 en aval », « Il manque un DH 63 », « Manque DH 40 et parafoudre », « Prévoir DH 63 tétrapolaire », « DH 63 déjà posé », « DH 40 pour la clim, DH 63 pour le four », « Rail DIN et DH 40 dans le camion », « DH 25 livré, DH 40 en attente », « Poser DH 40 sur le départ onduleur puis DH 63 en tête », « Vis 8x80 : 1 200 pièces, DH 32 pour la clim ».
Restent lisibles : « Coffrets DH 40, DH 63 », « Disjoncteurs DH 63 et DH 125 », « Poser DH 63 puis DH 40 », « 2 DH 63 et 1 DH 125 A », « Remplacer le DH 40 par un DH 63 ».
Captures `b3t-dh.png`, `b3t-alt29.png`, `b2-toit-plein.png`.

Mineur, sans identifiant : « 500 à 600 dhs » se lit « 500 à [montant réservé au bureau] », la borne basse reste visible ; « 95 000 Dhs TTC » perd aussi « TTC ».

## Point 2 — dossier as-built
- 120 (résidentiel), rev_responsable 1440 : dépôt d'un PDF, « Document déposé. », la pièce compte et « 5 manquent » devient « 4 manquent » sans recharger ; tenu après rechargement (`d1-avant.png`, `d1-depot1.png`, `d1-recharge.png`).
- Second dépôt par l'API : 201, indice B ; A et B tous deux listés dans Documents & historique, deux lignes de journal (`d2-docs120.png`).
- rev_technicien 390 : aucun bouton sur 119, 120, 121 ; API 403 « Seul le bureau modifie la fiche du chantier. » (`d2t-r119.png`).
- 121 (industriel), sans date de pose : « Document déposé. Site professionnel : le document ne compte au dossier qu'une fois la date de pose réelle renseignée sur la fiche du chantier. » (`d2-ind1.png`). Pose le jour même : « seul un document déposé après le jour de la pose réelle (27/12/2026) compte au dossier » (`d2-ind27.png`). Pose ramenée au 26/12 : la pièce compte (`d2-ind26.png`).

**ZG-2 (moyen)** — dès que la pièce compte, le bouton et la liste de type disparaissent de la Réception, et la fiche n'en offre pas non plus. Le bureau ne peut ni corriger un mauvais PDF ni ajouter le « Plan des chaînes ». Attendu par le brief : un second dépôt ajoute une version (`d1-recharge.png`, `d2-docs120.png`).

**ZG-3 (mineur)** — le bouton n'est pas à côté de la pièce. À l'ouverture en 1440, la ligne « Schéma de l'installation, manque » est cachée derrière « Encore 4 (ou 13) pièces plus bas » ; le bouton est sous « Identifiants de l'application » et parle de « dossier as-built », nom que la ligne ne porte pas (`d1-avant.png`, `d2-ind1.png`). Après dépôt, le nom est coupé : « Schéma de l'install… » (`d2-ind26.png`).

**ZG-4 (mineur)** — l'entête de la Réception ignore la pose réelle. Chantier 121 : « pose : à renseigner » alors que l'écran cite « pose réelle (27/12/2026) » (`d2-ind27.png`). Chantier 89 : « pose le vendredi 8 janv. » avec la pose réelle du 27/12/2026 plus bas (`e5-en_constitution-rec.png`).

## Point 3 — loi 82-21
- Sans dossier lié (119) : le lien « Renseigner le dossier loi 82-21 sur la fiche du chantier » ouvre la fiche, onglet Aperçu ; statut Déposé et référence ZG-8221-119 relus après rechargement (`e2-a3.png`) ; Réception : 6 puis 5 manquent (`e2-a4.png`).
- Avec dossier lié (89, dossier 2) : le lien « Ouvrir le dossier réglementaire loi 82-21 » ouvre la page avec le bon dossier déplié (`e4-b3-arrivee.png`) ; statut et référence relus après rechargement (`e4-b5-relu-depose.png`) ; la pièce n'est plus manquante (`e4-b6-depose.png`). Rejoué avec Approuvé. Refusé : la pièce redevient manquante, avec le lien (texte lu, `e5-o.json`).
- Aucun 4xx, aucune erreur de console.

**ZG-5 (mineur)** — « Enregistrer le dossier » ne dit rien : ni confirmation ni changement près du bouton. Avis relevés toutes les 200 ms pendant 1,6 s : aucun (`e4-b4-depose.png`). Attendu : une confirmation.

**ZG-6 (mineur)** — depuis la fiche du chantier, « Ouvrir le dossier réglementaire » mène à la page générale, sans ouvrir le dossier. Le tableau y montre deux lignes « — | approuve » identiques, sans client ni chantier, statut brut sans accent (`e4-b7-ouvrir.png`).

**ZG-7 (mineur)** — le lien vers la fiche arrive en haut de l'Aperçu ; la section « Dossier réglementaire (loi 82-21) » est environ 1 640 px plus bas, hors de l'écran (`e2-a2-arrivee.png`).

**ZG-8 (à trancher)** — un dossier encore « En constitution » mais portant une référence compte comme pièce prête à remettre au client (`e5-en_constitution-enr.png`, `e5-en_constitution-rec.png`). Attendu : seulement à partir de « Déposé », sauf décision contraire.

## Bon, à ne pas casser
Montants tous masqués au Technicien et tout en clair au bureau ; compteur de pièces mis à jour sans recharger ; phrases du site professionnel ; versions A et B conservées ; 403 clair sans bouton offert ; reflet dossier, chantier, Réception, y compris Refusé.

## Laissé sur la pile (rien supprimé, rien signé, rien envoyé)
- Clients 2686, 2687, 2688 ; chantiers 119, 120, 121, 122 ; interventions 28, 29, 30 et leurs notes ; une note au fil du 119 ; devis brouillon 2330 ; dossiers réglementaires 1 et 2.
- Dépôts as-built : deux sur 120, trois sur 121. Pose réelle du 121 : 26/12/2026.
- **Donnée d'autrui modifiée** : chantier de test 89 « ZK Industriel — test ». Je lui ai lié le dossier 2 par son devis 2300 : son statut 82-21 est passé de « non concerné », sans référence, à « Déposé », réf. ZG-DR-002.

## Non joué
- Dossier lié sur un chantier à moi : il faut un devis accepté, donc une signature. Joué sur le 89.
- Ouverture des PDF A et B déposés : vus dans la liste, non ouverts.
- Compte rendu en PDF (hors périmètre) ; dépôt sur un chantier annulé.
- À vérifier : je n'ai vu aucun bouton pour créer un dossier réglementaire sur la page ; les deux miens ont été créés par l'API.
- Contrôle final de mes propres fichiers JSON de `cap/` (absence de jeton de session) : la commande a été refusée par le mode automatique, donc non fait. À contrôler avant de copier ce dossier dans le dépôt.
