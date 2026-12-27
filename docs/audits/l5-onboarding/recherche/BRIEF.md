# L5 onboarding — brief commun des lanes de recherche

## Le produit
TAQINOR OS est l'ERP interne d'un installateur solaire au Maroc (interface en français, ~10 personnes,
téléphone ET ordinateur). On conçoit un **parcours d'accueil dans l'application pour un nouvel employé**
(« onboarding ») : le Directeur l'accorde ou non à chaque nouvel employé ; il suit le RÔLE de la personne.
Deux rôles d'abord :
- **Commercial** : reçoit des leads, appelle, relance (WhatsApp), planifie des visites, fait des devis, suit
  jusqu'à la signature. Bureau + téléphone.
- **Technicien** : chantiers d'installation et SAV sur le terrain, check-lists, photos, souvent sur
  téléphone, parfois sans réseau, aisance numérique variable.
Les fonctions de chaque rôle changeront : l'accueil doit rester juste sans réécriture (idéalement chaque
fonction déclare son petit morceau d'accueil).

Trois axes jugés, chacun à prouver : **F** fonctions (ce que l'accueil doit faire), **S** simplicité
(facile à utiliser), **B** beauté (ce que les gens trouvent beau / agréable).

## Ce qu'on te demande
Ramasser des **preuves solides** de ce que les VRAIS utilisateurs aiment et détestent, sur ta surface.
Une preuve = UNE de ces deux choses, lue par toi dans cette session sur une page réellement ouverte :
1. une **citation mot pour mot** d'un utilisateur / praticien (forum, avis, commentaire, étude de cas) ;
2. un **chiffre mesuré** avec qui l'a mesuré, sur combien, quand.
Jamais de mémoire, jamais une citation reconstituée, jamais un chiffre sans sa source ouverte. Un article
marketing d'éditeur qui affirme sans mesure compte comme « affirmation d'éditeur », à étiqueter ainsi.
Vise le volume ET la diversité (langues : anglais, français, et d'autres si utile ; plusieurs produits,
plusieurs années). Les fils de forum et pages d'avis longs rendent beaucoup de preuves par page ouverte.

## Outils et limites
- `WebSearch` est plafonné et PARTAGÉ entre toutes les lanes : ton plafond dur est écrit dans ton message.
  Garde-le pour trouver des URL ; ensuite **préfère `WebFetch` sur des URL directes** (non plafonné) et,
  sur une page longue, relis avec `offset`.
- `curl` (Bash) ne passe que vers quelques hôtes : itunes.apple.com (avis d'apps :
  `https://itunes.apple.com/us/rss/customerreviews/page=1/id=<APPID>/sortby=mostrecent/json`, pages 1-10,
  pays `us`, `fr`, `gb`, `ma`…), news.ycombinator.com, www.capterra.com, fr.trustpilot.com,
  community.zoho.com, help.zoho.com, www.odoo.com, www.dolibarr.org, discuss.frappe.io, linuxfr.org,
  www.appvizer.fr, community.shopify.com, quickbooks.intuit.com, community.servicetitan.com,
  community.getjobber.com, forums.mikeholt.com, www.electrical-contractor.net, www.pmmag.com, github.com
  (issues via `gh api` refusé hors dépôt : utilise WebFetch). Un refus du proxy = change d'hôte, n'insiste pas.
- Illisibles par nos outils (ne bâtis rien dessus) : Reddit, Quora, Facebook, Instagram, TikTok, LinkedIn,
  commentaires YouTube. Pas d'automatisation de navigateur.
- N'écris QUE ton fichier de sortie (chemin dans ton message). Aucun git, aucun autre fichier du dépôt.

## Fichier de sortie (Markdown)
```
# <lane> — <surface>
## Résumé (≤ 15 lignes) : ce que les gens veulent, par axe F / S / B ; ce qu'ils détestent
## Preuves
| id | axe | type (citation|chiffre|affirmation d'éditeur) | texte exact (langue d'origine, ≤ 60 mots) | qui (rôle, produit, année) | URL | ce que ça implique pour nous (≤ 20 mots) |
## Motifs (10 à 25) : chaque motif cite les id qui le portent, et dit s'il vaut pour Commercial, Technicien, Directeur
## Contre-preuves et désaccords (ce qui contredit un motif)
## Non couvert / pages refusées (URL + raison)
## Compteurs : pages ouvertes, recherches utilisées, preuves par type
```
Écris le fichier au fur et à mesure (ajoute par lots), pas tout à la fin.

## Règle de vérité (verbatim)
Before reporting progress, audit each claim against a tool result from this session. Only report work you
can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with
the output.

## Ton message final : ≤ 15 lignes — compteurs réels, 5 motifs les plus forts (avec id), ce qui manque.

## Ajouts du tour 2 (mesurés au tour 1 — ils priment sur ce qui précède)
- **`curl` d'abord.** `WebFetch` ne résout PAS les hôtes ajoutés récemment ; `curl -sL -m 30 -A "Mozilla/5.0" <url>`
  les lit. Hôtes ouverts en plus de la liste ci-dessus : api.openalex.org, api.semanticscholar.org, api.crossref.org,
  www.nngroup.com, hn.algolia.com (`/api/v1/search?query=…&tags=comment`), en.wikipedia.org, www.useronboard.com,
  growth.design, goodux.appcues.com, www.appcues.com, userpilot.com, www.chameleon.io, www.g2.com, arxiv.org,
  dl.acm.org, www.ncbi.nlm.nih.gov, eric.ed.gov, lobste.rs. Refusés au tour 1 (n'insiste pas) : forums.mikeholt.com,
  community.getjobber.com, community.servicetitan.com, fr.trustpilot.com en curl (403 du site), www.odoo.com en partie.
- **Vérifie tes citations par script** : télécharge la page, puis contrôle en python que chaque citation est une
  sous-chaîne exacte du texte téléchargé ; une citation rendue seulement par WebFetch est marquée « WebFetch, à revérifier ».
- **Scratch privé** : tes fichiers temporaires vont dans `/tmp/claude-0/s/070322659643/scratchpad/<ta-lane>/`
  (crée le dossier) — au tour 1 des lanes se sont écrasé des scripts dans le dossier commun.
- Ne refais pas le tour 1 : ses fichiers sont dans `recherche/R1/` (tu peux lire le « Résumé » de celui qui touche
  ta surface pour éviter les doublons, pas plus).

## Ajouts du tour 3 (26/12/2026)

- Les décisions de Reda sont prises (`../contrat-de-sortie.md` § 3) : fiche d'exemple pour s'exercer, le référent
  valide « Prêt », texte et image d'abord. Le tour 3 cherche ce qui aide à BIEN construire ces choix et ce qui les
  fait échouer chez les autres — pas à les rediscuter.
- Sortie dans `R3/<lettre>-<sujet>.md`, même format que R1/R2 (Résumé, Preuves en tableau avec id, Motifs,
  Contre-preuves, Non couvert, Compteurs).
- Pas de WebSearch dans ces lanes : `curl -sL -m 30 -A "Mozilla/5.0"` sur les hôtes ouverts (itunes.apple.com flux
  d'avis RSS de tout pays, www.capterra.com, www.appvizer.fr, hn.algolia.com, api.openalex.org,
  api.semanticscholar.org, api.crossref.org, eric.ed.gov, www.ncbi.nlm.nih.gov, arxiv.org, www.nngroup.com,
  en.wikipedia.org, discuss.frappe.io, www.dolibarr.org, community.zoho.com, community.shopify.com, lobste.rs,
  github.com / api.github.com). Un hôte refusé par le proxy : le noter une fois, ne pas insister, ne pas contourner.
- Chaque citation est vérifiée par script comme sous-chaîne exacte de la page téléchargée avant d'entrer au tableau.
- Ne pas refaire R1/R2 : lire d'abord les Résumés des registres voisins nommés dans la consigne de la lane.
