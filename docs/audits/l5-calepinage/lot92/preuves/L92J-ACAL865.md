# L92J — ACAL865 — rejeu à l'écran (27/12/2026)

Code servi : `5b1c63720`. Compte `anon_admin2`, 1440 × 900.

## Dossier 984 (lecture seule), deux passes

- Clause 3 (« Régler » ouvre le champ) : **TENUE**. « Régler » sur « Dossier électrique » ouvre
  `?onglet=raccordement&champ=calx244-champ-puissance_souscrite_kva`, curseur dans « Puissance souscrite (kVA) »
  (champ numérique visible, y = 527 px). Passe 1 : curseur posé en moins de 1,5 s ; passe 2 : entre 3 et 4,5 s.
  `GET pret-a-envoyer/` 200 sert cette même cible.
- Le dossier 984 porte aujourd'hui DEUX points électriques (« 2 points à régler ») : la clause « UN seul point »
  ne se lit donc pas sur lui ; voir le dossier « CAL92-J » plus bas.
- Captures : `L92J-ACAL865-984-p1-avant.png`, `-p1-apres.png`, `-p2-avant.png`, `-p2-apres.png`.


## Dossier « CAL92-J grand-autre » (1117, créé par moi), deux passes

Compte `anon_admin`, 1440 × 900. J'y ai enregistré les longueurs de câble (15 m continu, 10 m alternatif, 200) pour
qu'il ne reste qu'un point orange ; seconde passe après rechargement.

- « UN seul "1 point à régler" » : **TENUE**. Étape Électrique : « Prêt à envoyer ? · 1 point à régler (électrique) »,
  une seule ligne « Dossier électrique · À compléter » et un seul bouton « Régler ».
- « Régler » ouvre le champ : **TENUE**. L'adresse devient
  `?onglet=raccordement&champ=calx244-champ-puissance_souscrite_kva`, le curseur est dans « Puissance souscrite (kVA) »,
  visible à l'écran (y = 471 px), entre 4,5 et 6 s après le clic, aux deux passes.
- Captures : `L92J-ACAL865-1117-p1-avant.png`, `-p1-apres.png`, `-p2-avant.png`, `-p2-apres.png`.

## Verdict

| Clause du « fini quand » | Verdict |
|---|---|
| Un point orange montre UN seul « 1 point à régler » | TENUE (1117, deux passes) |
| « Régler » ouvre le champ | TENUE (984 et 1117, deux passes chacun) |

Cochable : **OUI**. À corriger dans le texte de la tâche, pas à l'écran : elle demande de replier les contrôles verts
sous « Voir les n contrôles réussis », alors que l'écran les montre ouverts sous « Contrôles » ; ce point est hors du
« fini quand ». Constat sans suite : le rail compte « 1 à régler » sur Toit, sur Électrique et sur Résultats ; le
« 1 point » vaut donc pour l'étape Électrique, pas pour le dossier entier.
