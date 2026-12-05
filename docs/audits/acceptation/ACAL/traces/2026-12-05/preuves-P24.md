# Preuves P24 (relecteur, pile 2a28c75b2, anon_admin)

## Montage réel (écarts avec l'ordre de mission)
- Le « calepinage / lead 1742 » et le devis 564 (envoyé à 35, conception 48) N'EXISTENT PAS sur cette pile : lead 1742 = 404, calepinage 1742 = 404 ; devis 564 = brouillon d'un autre lead, sans calepinage. Aucun calepinage de la pile n'est lié à un devis ENVOYÉ.
- Montage de remplacement : devis 672 (envoyé, 2 options « Sans + Avec », option envoyée « avec », 8 panneaux 5,72 kWc, lead 1316). J'ai créé le calepinage 312 « Preuve-P24 devis envoye » sur ce lead (POST, titre Preuve-P24). `calepinage.devis` reste null (champ en lecture seule, PATCH refusé 400 « Champ en lecture seule »), mais `resultat/` et la conception voient le devis envoyé par le lead.
- Conséquence : conception courante = 8 = devis envoyé (option avec) : le cas « écart 48 / 35 » et le cas « sans à 35 » ne sont pas montables sans modifier un devis ou un lead d'autrui -> NON-JOUEES.

## Relevés (tâche par tâche, textes lus)
### Panneaux (312, devis envoyé 672)
- design-context `cible` : panneaux 8, kwc 5.72, option "avec", source "factures", version 1, refus null (lecture API, a3.json).
- Écran Panneaux (j1_panneaux.png) : « Couvrir la facture — Recommandé — 8 panneaux 5,72 kWc — Factures du lead ≈ 65 % de la consommation ».
- Toit créé 14x9 + « Le plus de panneaux » (j2_1_rempli.png) : « 30 panneaux 21,45 kWc » ; bandeau : « Production et économie calculées pour la conception du lead : 5,72 kWc — votre pose en compte 21,45 kWc. » Aucune mention « posés / au devis ».
### Résultats avant simulation (312, j1_resultats.png)
- Lu : « Production de la conception : 8 992 kWh par an. Le devis envoyé DEV-202612-0015 porte le même chiffre. » puis carte « Production pas encore calculée … [Lancer la simulation] ». API `resultat/` : `production_devis` = {reference DEV-202612-0015, statut envoye, 8992.11, origine etude_horaire}.
- Absent : la phrase « Production retenue par le devis : N kWh par an », le lien « Voir le devis », le libellé « Simuler la pose » (bouton = « Lancer la simulation »).
### Électrique (312, sans saisie)
- API `entree-electrique/` : module 715 W provenance "moteur", onduleur « Deye 5kW Monophasé » provenance "moteur", `devis_retenu` null.
- Après « Couvrir la facture » + enregistrement : 8 panneaux, `resultat/` : longueur de chaîne 8 (origine « fiche »), `ecarts_longueur` [], ratio 1,144, avertissements sans « contre » ni « 1,50 » (j4.json). Onduleur Deye 5kW hybride, provenance « moteur » (= onduleur de l'option avec du devis 672). Écran Électrique (j4_elec8.png) : aucune phrase « contre 16 », aucune alerte 1,50 ; la provenance (« moteur ») n'est pas écrite à l'écran (texte lu : seulement la liste des onduleurs).
- (Pose forcée à 30 panneaux, pour mémoire) alerte « ratio DC/AC de 4,29 au-dessus du seuil d'alerte 1,50 » : légitime (4,29), pas de « contre 16 ».
### Résultats après simulation (j6_res.png, j6.json)
- La simulation est partie TOUTE SEULE à l'enregistrement (calcule_le 03:08, durée 112 s) ; le bouton « Lancer la simulation » n'existait plus.
- Lu : « Production de la conception : 8 992 kWh par an. Le devis envoyé DEV-202612-0015 porte le même chiffre. » et grande carte « Production simulée de la pose 10 107 kWh ». Lien présent : référence du devis -> /ventes/devis?devis=672.
- Le chiffre du devis est nommé « conception », pas « devis » ; l'écart 8 992 / 10 107 n'est dit nulle part, alors que « porte le même chiffre » est lu juste au-dessus de 10 107.
