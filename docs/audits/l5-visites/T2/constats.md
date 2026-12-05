# Tour 2 — constats (05/12/2026, code plié `dev-visites-l5-t1`)

Sources : deux contre-vérifications neuves par lecture (39 tâches), critique adverse du diff serveur (Fable, cas a),
couture à l'écran sur l'instrument (ac2ad6113b). Aucune fuite de données trouvée (S1 = 0).

## Contre-vérification (lecture du code actuel, aucun test lancé)
- TIENT : AVIS45, 47, 48, 49, 52, 54, 55, 56, 57, 58, 59, 62, 300, 301, 302, 303, 320, 321, 323, 324, 325, 327, 330,
  332, 334, 335, 336.
- PARTIEL : AVIS51 (transition « Envoyé » non testée), AVIS53 (aucune borne servie, libellé servi non lu),
  AVIS322 (`prise_le` lu mais jamais servi), AVIS326 (terminée encore modifiable à l'écran : `modifiable` reste vrai),
  AVIS328 (champ masqué envoyé `null`), AVIS329 (3 par ligne et 1 page non testables en HTML), AVIS331 (« 8/20 points »
  non servi), AVIS333 (deux styles de contrôle), AVIS337 (onglet inactif 4,76:1), AVIS338 (pastille ambre 4,34 / 4,11 /
  3,89:1), AVIS339 (note seulement si un RDV actif et une heure).
- FAUX : AVIS46 (ligne CODEMAP perdue aux fusions de main) — corrigé le jour même (commit `AVIS46 — CODEMAP…`).

## Critique adverse du diff serveur
- S2 : vignette sans `exif_transpose` (portrait servi couché) ; médianes des délais sans les leads signés ;
  `validee_sans_devis` liste pour toujours les leads perdus/archivés/signés ; plafond de 200 qui masque les retards
  de visite derrière les leads sans visite.
- S3 : `'²'.isdigit()` → 500 sur la route de photo ; jours ouvrés codés en dur (le helper maison existe) ; lead dont la
  seule visite est annulée absent des retards ; `selectors.py` à 2 101 lignes ; pas d'échantillon de contrat pour la
  ligne de liste ; délais mesurés depuis `date_creation` (CAD119 dit `date_origine` pour les leads importés) ;
  note AVIS339 écrite comme une action humaine (lue par `cadence_placement`).
- Décision ouverte : un devis envoyé AVANT la visite lève-t-il le retard « validée sans devis » ? (laissé : non)

## Couture à l'écran
- Rien de cassé par le pliage ; aucune erreur console ni 4xx/5xx inattendu.
- Écarts : « Supprimer la photo » recouvre le centre de « Annoter la photo » sur la vignette (téléphone) ;
  recherche du planificateur limitée au nom de famille (prénom et ville ne trouvent rien) ; libellé « Profondeur de
  dégagement » différent entre l'onglet et la liste des manquants.
- Vu, antérieur à la série : `VisiteClientDevisPanel.jsx` affiche des montants TTC quand le droit au panneau est donné.

## Corrections lancées (brief : `brief-lane-t2-corrections.md` du dossier de notes partagé)
- `lane/avis-t2-serveur` : S1-S12. `lane/avis-t2-ecran` : E1-E9.
- Laissés : AVIS53 (bornes à servir), AVIS331 (points servis), `date_origine`, auteur de la note AVIS339.
