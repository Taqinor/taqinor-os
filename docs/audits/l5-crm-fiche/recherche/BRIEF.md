# Brief commun — lanes de recherche (L5 CRM partie 1 : fiche du lead + liste des leads)

Contexte : TAQINOR installe du solaire au Maroc. Son ERP maison a un CRM ; deux commerciales y travaillent chaque jour,
surtout au téléphone et sur WhatsApp, souvent sur ordinateur, parfois sur téléphone. On refait la FICHE du lead et la
LISTE des leads. Ce que la production montre : `docs/audits/l5-crm-fiche/comprendre/prod-usage.md` (à lire d'abord).
Hors sujet : le suivi (relances, cadence, script d'appel), les visites, le devis.

## Règles de recherche (non négociables)
- **Budget écrit** : au plus 25 recherches web par lane (le plafond est partagé entre toutes les lanes) ; ensuite, lire
  les pages directement (WebFetch) — documentation officielle, centres d'aide, notes de version, pages d'avis, fils de
  forum, articles d'étude. Viser 30 à 50 pages réellement lues.
- **Lire la page, pas un résumé** : une affirmation ne vaut que si la page a été ouverte dans cette session.
- **Jamais de contournement** : un site qui refuse les lecteurs automatiques (403, mur de connexion, anti-robot) est
  noté « bloqué » et laissé ; pas de cache tiers, pas de miroir, pas de faux agent.
- **Chaque affirmation porte sa source** : URL + date de lecture + citation courte (< 15 mots) ou chiffre exact. Une
  affirmation sans page lue est marquée « non vérifié » ou retirée. Aucun chiffre de mémoire.
- Dire l'âge et la solidité d'une source (étude d'éditeur = intéressée ; taille d'échantillon ; année).
- Aucun nom de client de TAQINOR, aucune donnée interne envoyée à l'extérieur.

## Les trois points (demande de Reda, 27/12) — chacun avec ses sources et son résultat propre, aucun oublié
1. **FONCTIONNALITÉS** : ce que les meilleurs savent faire sur la fiche et la liste.
2. **FACILITÉ D'USAGE** : nombre de gestes, vitesse, clavier, erreurs, téléphone, ce qui agace ou soulage les utilisateurs.
3. **BEAUTÉ** : hiérarchie visuelle, densité, typographie, couleur, états, mouvement — avec des écrans NOMMÉS comme
   références (produit, écran, URL de la capture ou de la page lue), pas des adjectifs.
Chaque constat est étiqueté F, U ou B. Le fichier de la lane finit par un compte de constats par point.

## Plusieurs rounds, jusqu'à ce qu'un round n'apporte presque plus rien
- Round 1 = passage large. Les rounds suivants sont des ZOOMS lancés par l'orchestrateur sur les zones minces ou
  contradictoires (agent neuf, qui lit d'abord le fichier de la lane et y AJOUTE une section datée, sans rien effacer).
- Chaque round écrit en tête de sa section : ce qui a été cherché, combien de pages lues, ce qui est sorti de NEUF
  (constats numérotés) et ce qui n'a fait que confirmer. Le budget de 25 recherches vaut PAR ROUND.
- Arrêt : quand un round sort moins de 3 constats neufs sur chacun des trois points.

## Compléments de méthode (27/12, valent dès le round 2 et pour la synthèse)
- Chaque source est marquée « page lue » ou « extrait seulement » ; un extrait ne fonde rien.
- Une demande d'utilisateur est une solution proposée : la réécrire en PROBLÈME. Compter auteurs et fils DISTINCTS par
  thème ; sous 3 auteurs distincts = « anecdote », qui ne fonde aucune exigence. Sites d'avis à classement payant et avis
  incités : marqués, pondérés à la baisse. Une étude chiffrée vaut plus qu'une opinion.
- Chercher aussi les contournements, les raisons de départ, les silencieux.
- Chaque lane rend au moins un CONTRE-ARGUMENT par proposition forte, ou « aucun trouvé » avec les requêtes essayées.
- Fonctionnalités : 2 à 4 produits étudiés à fond, les autres survolés ; pour chacun « à garder » et « à éviter ». Aucune
  fonction reprise sans le problème qu'elle résout et pourquoi elle convient à une petite équipe qui vit dans l'outil.
- Facilité : analyse de tâches, 10 heuristiques de Nielsen, états vide / chargement / erreur / rempli, clavier, densité,
  téléphone, WCAG AA. Pour un outil de travail, vitesse et peu de gestes passent avant le joli.
- Beauté : écrans NOMMÉS, 4-5 mots d'ambiance, hiérarchie (3 tailles de texte au plus), espacement, contraste ; jugée à
  part de la facilité, par paires contre la référence.
- Arrêt des rounds : deux rounds de suite avec au plus 5 % de thèmes nouveaux sur les TROIS points.
- Synthèse (orchestrateur) : notre usage aujourd'hui ; par point, les meilleurs / nous / l'écart / la proposition ; un
  tableau, une ligne par exigence : identifiant, point, preuve, référence nommée, exigence observable, « fini quand »,
  décision (retenue / différenciateur / rejetée et pourquoi). Un agent NEUF recontrôle toute affirmation qui change l'écran
  et 20 % des autres. Après la maquette, un autre agent donne à chaque exigence un verdict (tenue / en partie / non).

## Livrable de chaque lane
Un fichier `docs/audits/l5-crm-fiche/recherche/<lane>.md` (seul fichier écrit) :
1. Constats numérotés (`<LANE>-1`…), chacun : ce que font les meilleurs / ce que disent les sources, source(s), solidité.
2. Pour la fiche puis pour la liste : ce qui est montré, dans quel ordre, les gestes en un clic, recherche, filtres,
   vues enregistrées, édition en ligne, téléphone — selon ce que la lane couvre.
3. « Ce que TAQINOR devrait en retenir » : 5 à 12 propositions concrètes, chacune reliée à ses constats.
4. Ce qui n'a PAS pu être lu (sites bloqués, sujets sans source), et le compte : recherches faites / pages lues.
Rapport final à l'orchestrateur : 15-20 lignes.

Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.
