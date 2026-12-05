# Preuves en direct — tour 3 du L5 visites (05/12/2026)

Pile locale privée, code `dev-visites-l5-t1@1c71deff1`, comptes `rv_t1acc` / `rv_b1acc` remis à neuf, données de retard semées (leads 2471-2473, visites 121-123). Captures : `logs/nightly-qa/playwright/t3-*.png` (hors dépôt).

- **AVIS300** — PASS. `GET visites/visites/delais/?jours=30` (bureau) 200, clés du contrat ; médiane réalisée→validée 7,0 (n=1, données semées 16→9 j), validée→devis n=0 → null ; 3 retards avec `url` (`/visites/122` non validée 7 j, `/visites/123` validée sans devis 6 j, `/crm/leads/2471` sans visite 9 j) ; `jours=0` / `400` → 400 « Valeur hors plage », `abc` → 400 « Entier attendu » ; technicien → 403 ; aucun MAD/DH/TTC/HT/prix/montant dans la réponse. Non rejoué : autre société, devis envoyé réel.
- **AVIS45** — PASS. `/visites/delais` : boutons 7/30/90 jours hauts de 48 px, chaque clic relit l'API ; retards en toutes lettres ; la ligne cliquée (50 px) mène à `/visites/122` et `/crm/leads/2471`. Non rejoué : sombre, états vide / erreur.
- **AVIS46** — PASS. `docs/CODEMAP.md` nomme l'endpoint et la route `/visites/delais` (l. 226 et 505) ; `codemap_fingerprint.py --check` vert.
- **AVIS51** — PASS. visite 115, PATCH des mesures répondu 502 : « Mesures : Enregistré sur l'appareil », 1 op en IndexedDB ; page fermée puis rouverte (toujours 502) : champ longueur = 12,5 et même mention, serveur `longueur_m = null` ; en ligne : « Mesures : Envoyé », serveur 12,5. Non rejoué : « Échec — Réessayer ».
- **AVIS58** — PASS. visite 116, page Vérifier : `<img alt="Signature de Client Essai T3">` 335 px (clé de signature factice : image vide) ; retour terrain sous 504 : « Retour terrain : Enregistré sur l'appareil » sur sa ligne. Non rejoué : « Échec — Réessayer ».

Non cochées :
- **AVIS49** — vu : chargement à froid en ligne de `/visites/115` avec une op en file → un seul POST `offlinesync/operations/batch/`, file vide, serveur 12,5. Le vidage à l'ouverture a ensuite été remplacé par celui de #1610 à la fusion : à rejouer.
- **AVIS53** — FAIL sur les libellés : formulaire et Vérifier disent « Pente (°) » et « Emplacements disjoncteurs libres », la déclaration servie et « Il manque encore » disent « Pente du toit (°) » et « Emplacements libres au tableau ». Avertissement de valeur peu plausible non rejouable : aucune borne servie (4040 A enregistré sans alerte ni blocage).
- **AVIS301** — partiel : 502 / 503 / 504 → un seul état « Enregistré sur l'appareil », aucun toast ; délai dépassé, qualification, jalon, Terminer non rejoués.
- **AVIS320** — partiel : clés servies vues (`lead_nom`, `ville`, `heure_debut`, `duree_minutes`, `technicien`, `completude_pourcent`, `points_faits`, `points_total`) ; ordre des clés existantes et égalité des points non vérifiés.
- Autres équipes : AVIS70 partiel (les chiffres sont des boutons, ce qu'ils ouvrent n'est pas établi ; boutons de période 32 px), AVIS50 partiel, AVIS61 et AVIS41 minimal, AVIS44 / AVIS60 / AVPH1 / AVIS4 non prouvées.

Défauts vus : « Enregistrer la qualification » haut de 32 px sur téléphone ; boutons de période du tableau de bord 32 px ; la modale d'accueil « Commencer / Plus tard » revient à chaque navigation complète.
