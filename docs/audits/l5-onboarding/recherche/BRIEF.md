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
