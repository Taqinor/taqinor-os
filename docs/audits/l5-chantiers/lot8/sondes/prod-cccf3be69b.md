# Lecture seule de l'ERP réel après le deploy du 28/12/2026 (main cccf3be69b)

Décision D-CHL5-103. Jouée par l'orchestrateur, après le deploy demandé par Reda (« deploy yourself »). Serveur relu : `git log -1` = cccf3be69b, migrations `installations` appliquées jusqu'à 0153, `migrate --check` 0, racine 200, API 401. Aucun vrai jeton utilisé : les adresses publiques sont jouées avec un jeton factice (404 attendu).

| Tâche | Geste | Lu | Verdict |
|---|---|---|---|
| ACHT1921 | GET sur `public/installations/intervention/`, `photo-client/`, `intervention-rapport/` et sur la page `/intervention/`, puis lecture du journal du serveur web | Les quatre lignes du journal de nginx portent `<jeton>` à la place du jeton ; le jeton factice n'apparaît dans aucun journal de Caddy (0 ligne) | PASS |
| ACHT1932 | GET de la page publique `/intervention/<jeton factice>`, lecture de l'en-tête servi | `<title>Suivi de votre installation</title>`, `og:title` identique, description « Les étapes, les dates et les documents de votre installation. » ; le mot « ERP » n'est nulle part dans la page servie. Le nom de la société n'est pas dans l'en-tête statique (il est posé à l'ouverture par `titreOnglet.js`, non rejoué ici faute de vrai lien) | PASS |
| ACHT1940 | Lecture par l'ORM des travaux à venir | 0 intervention à venir, 0 chantier à date de pose future : aucun jour à lire | NON JOUABLE (pas de donnée) |
| ACHT2025 | Lecture par l'ORM des six tableaux du portail, sérialisés | « Comptes » : 2 lignes, `client_nom` servi sur les deux ; les cinq autres tableaux sont vides | NON JOUABLE en entier (1 tableau sur 6) |
