# Brief commun — lanes de recherche et d'inventaire (L5 Chantiers, tour 0, 19/12/2026)

But de la campagne : rendre le module **Chantiers** de TAQINOR OS (ERP d'un installateur solaire marocain :
résidentiel, commerce/industrie, pompage agricole) le meilleur possible **selon ce que disent les vrais
utilisateurs de logiciels comparables** : toutes les fonctions importantes, très simple à utiliser, et très beau.
Le tour 0 produit : une grande base de preuves (cette recherche), l'inventaire de l'existant, puis une maquette.

Utilisateurs du module : le gérant / responsable des travaux (bureau, grand écran), le chef d'équipe et les
techniciens (téléphone, sur le toit, réseau faible, gants, soleil), la commerciale (suit son client), le client
(lien public / portail, WhatsApp). Petite entreprise : 1 à 3 équipes de pose, quelques chantiers par semaine.

## Règle d'ancrage (à respecter mot pour mot)
« Before reporting progress, audit each claim against a tool result from this session. Only report work you can
point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

## Lanes de RECHERCHE (web)
- Vous cherchez ce que les UTILISATEURS aiment, détestent et réclament — pas ce que les éditeurs promettent.
  Sources par ordre de valeur : avis d'utilisateurs (Capterra, G2, GetApp, Software Advice, TrustRadius, Trustpilot,
  App Store, Google Play), forums (Reddit, forums de métier, groupes), études et enquêtes chiffrées, puis en dernier
  les pages produit (uniquement pour savoir QUELLES fonctions existent).
- Volume visé : au moins 40 sources distinctes ouvertes et au moins 120 points de donnée par lane. Cherchez
  large (beaucoup de requêtes, plusieurs en parallèle dans le même message), puis ouvrez les pages.
- Chaque point de donnée = une ligne : `produit | aime / déteste / réclame | ce qui est dit (paraphrase courte, ou
  citation de 20 mots au plus entre guillemets) | rôle de l'auteur si connu | URL | date si connue`.
  Jamais de point sans URL réellement ouverte ou renvoyée par la recherche pendant cette session. Un chiffre
  (note, part, nombre d'avis) porte sa source et sa date. Ce qui n'a pas pu être ouvert est dit « non ouvert ».
  N'inventez aucun avis, aucune citation, aucun chiffre.
- Ne recopiez pas de longs passages : paraphrasez ; citations courtes seulement.
- Écrivez UN fichier, celui nommé dans votre mission, en français simple, avec ces sections :
  1. `## Sources ouvertes` (tableau : n°, site, URL, type, date)
  2. `## Points de donnée` (tableau, ≥ 120 lignes, regroupées par thème)
  3. `## Ce qui revient le plus` : comptage par thème (combien de points, combien de sources), trié
  4. `## Fonctions que les utilisateurs jugent indispensables` (liste, avec le nombre de sources)
  5. `## Ce qui rend un outil simple, selon eux` et `## Ce qui le rend pénible, selon eux`
  6. `## Ce qui le rend beau / agréable, selon eux` (si la lane en trouve)
  7. `## 15 conséquences pour notre module Chantiers` (chacune avec les n° de points qui la portent)
  8. `## Non couvert` (ce que vous n'avez pas pu vérifier ou ouvrir)
- N'écrivez QUE votre fichier. Aucune commande git. Aucun autre fichier modifié.
- Message final : 15 lignes au plus (nombre de sources, nombre de points, les 8 enseignements les plus forts).

## Lanes d'INVENTAIRE (dépôt, lecture seule)
- Lisez `docs/CODEMAP.md` §3/§4 d'abord, puis des lectures ciblées. Pas de grep sur tout le dépôt.
- Chaque affirmation porte son ancre `fichier::symbole`. Rien d'affirmé sans lecture.
- N'écrivez QUE votre fichier. Aucune commande git. Aucun code modifié. Ne lancez ni Docker ni base.
- Message final : 15 lignes au plus.
