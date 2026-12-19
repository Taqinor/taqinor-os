# Brief des maquettes Chantiers (L5, tour 0, 19/12/2026)

> ATTENTION : les dates et quelques faits de ce brief ont été corrigés après la relecture n° 1. La version qui fait
> foi est `CORRECTIONS-1.md` (jour affiché : vendredi 18 décembre 2026 ; chaque date de ce brief recule d'un jour).

Deux maquettes de référence sont déjà écrites par l'orchestrateur et font foi pour la finition :
`/tmp/claude-0/s/758755601022/scratchpad/canvas/project/Main.dc.html` (« Aujourd'hui », écran du matin du gérant) et
`/tmp/claude-0/s/758755601022/scratchpad/canvas/project/Fiche.dc.html` (fiche d'un chantier). **Lisez-les en entier
avant d'écrire** et recopiez-en telles quelles les pièces communes (bandeau, rail, cartes, boutons, typographie).
Le langage visuel est celui de l'atelier Calepinage v2 : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md` (à lire).

## Format du fichier (strict, sinon l'écran ne s'affiche pas)

- Un fichier `.dc.html` par écran, même squelette que `Main.dc.html` : `<!doctype html>`, `<html lang="fr">`, `<head>`
  avec `<meta charset>`, un `<title>` propre à l'écran et EXACTEMENT `<script src="./support.js"></script>`, puis
  `<body><x-dc><helmet>…</helmet> … </x-dc>` et le bloc final
  `<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":W,"height":H}}'>` avec
  `class Component extends DCLogic { renderVals() { return {}; } }`.
- `<helmet>` : la ligne Google Fonts (Archivo 500/600/700 + Hanken Grotesk 400/500/600/700), `body{margin:0}`, les
  couleurs de lien. Rien d'autre. **Tout le style est en ligne** (`style="…"`), aucune classe, aucun script qui
  construit du HTML, pas d'iframe, pas d'emoji, icônes en SVG de trait en ligne (`aria-hidden="true"`).
- Racine à taille FIXE : bureau 1440 × 900, tablette 1180 × 820, téléphone 390 × 844, `overflow: hidden`,
  `font-variant-numeric: tabular-nums`. Rien ne doit dépasser ni être coupé : additionnez les hauteurs avant d'écrire.
- Toute balise fermée, tout attribut entre guillemets. Vrais `<button>`, `<a href>`, `<input>` + `aria-label`.
- Aucun texte sous 12 px. Cibles tactiles ≥ 44 px (téléphone : 52 px pour l'action principale, en bas, zone du pouce).
- Contraste du texte ≥ 4,5:1 (gris de légende : `#656b8c` sur blanc au minimum ; jamais plus clair).
- Liens entre écrans : `href="Main.dc.html"`, `Chantiers.dc.html`, `Fiche.dc.html`, `Planning.dc.html`,
  `Materiel.dc.html`, `Reception.dc.html`, `TelJournee.dc.html`, `TelIntervention.dc.html`, `TelPhotos.dc.html`,
  `TelClient.dc.html`.
- Visez 14 000 à 24 000 caractères. Texte en français simple, sans jargon (jamais « gate », « BOM », « handover »,
  « workflow », « statut 409 »), sans tiret long dans les phrases.

## Règles de conception (tirées de la recherche, dossier `docs/audits/l5-chantiers/recherche/`)

1. **Un seul bouton doré par écran** : l'action qui fait avancer. Bleu nuit `#0c1335` = ce qui est actif. Les autres
   boutons sont gris papier `#f5f4f0`. Vert `#1e7a57` = fait, ambre `#8a6a12`/`#c99a2b` = à surveiller, rouge brique
   `#c2410c` = à régler. La couleur ne porte jamais seule un état : toujours un mot ou une forme avec.
2. **D'un coup d'œil** : où en est-on, qu'est-ce qui bloque, quelle est LA prochaine action et qui la fait.
3. **Deux niveaux au plus** : l'essentiel visible, le reste derrière UN lien nommé (« Tout le détail », « Plus »).
4. **Les sept étapes réelles du chantier, dans cet ordre, mêmes mots partout** : Signé · Matériel commandé · Planifié ·
   En cours · Installé · Réceptionné · Clôturé. « Annulé » n'est pas une étape. Ne pas en inventer d'autres.
5. **Chiffres dessinés** : Archivo 600/700, unité plus petite et grise sur la même ligne de base.
6. **Rien d'inventé comme fonction** : n'utilisez que ce que le module sait faire ou ce que le brief d'écran demande.
   Les chiffres sont des exemples ; gardez les mêmes d'un écran à l'autre (liste ci-dessous).
7. **États dits en clair** : un écran vide explique et propose un bouton ; un refus dit quoi faire, jamais un numéro.
8. **Terrain** : hors ligne visible (« 3 à envoyer », « tout est envoyé »), une main, trois touches au plus pour finir
   une étape, gros boutons, thème clair (plein soleil), aucun texte gris pâle.
9. **Le client** : étape, prochaine date, qui vient, photos choisies, documents ; un message prêt à partir par WhatsApp
   à chaque changement ; aucun prix d'achat, aucune marge, aucun jargon.

## Données d'exemple (les mêmes partout)

Société : TAQINOR. Jour affiché : vendredi 19 décembre 2026. Équipes : Équipe Hamza (3 poseurs), Équipe Youssef
(2 poseurs), Équipe Karim (véhicule au garage jusqu'à lundi 22). Commerciale : Salma. Gérant : Reda.

| Chantier | Type | Taille | Étape | Détail |
|---|---|---|---|---|
| Villa Bennani — Casablanca (CHT-202612-0101) | Résidentiel | 12 panneaux, 6,96 kWc, onduleur 6 kW | Planifié | pose mer. 24 et jeu. 25 déc., Équipe Hamza ; matériel 14/14 ; acompte 18 600 DH sur 62 000 DH ; client M. Youssef Bennani pas encore confirmé |
| Ferme Aït Lahcen — Berrechid | Pompage agricole | pompe 7,5 CV, 16 panneaux | Matériel commandé | livraison attendue le 23 déc. ; client sans nouvelle depuis 9 jours |
| Usine Atlas Plast — Mohammedia | Industrie | 216 panneaux, 120 kWc | En cours | pose jour 2 sur 4, Équipe Hamza, check-list 6/11, 14 photos, séries 96/216 |
| Riad Fassi — Fès | Résidentiel | 10 panneaux, 5,8 kWc | Planifié | pose lun. 22, électricité mar. 23 ; 2 articles manquent (coffret AC, 20 m de câble 6 mm²) ; pluie annoncée mardi |
| Hôtel Al Kasbah — Marrakech | Commerce | 64 panneaux, 37 kWc | En cours | pose en retard de 2 jours, client pas prévenu |
| Villa Chraibi — Rabat | Résidentiel | 14 panneaux, 8,1 kWc | Installé | installé depuis 8 jours, réception à faire |
| Coopérative Agdal — Meknès | Pompage agricole | pompe 10 CV, 24 panneaux | Installé | mise en service du pompage aujourd'hui, Équipe Youssef, essai de débit à faire |
| Villa El Amrani — Témara | Résidentiel | 8 panneaux, 4,6 kWc | Signé | acompte attendu |
| Boulangerie Nour — Salé | Commerce | 28 panneaux, 16 kWc | Signé | visite technique faite, prêt à commander |
| Villa Tazi — Casablanca | Résidentiel | 12 panneaux, 6,96 kWc | Réceptionné | solde de 24 800 DH à encaisser |
| École Al Manar — Kénitra | Commerce | 40 panneaux, 23 kWc | Réceptionné | 1 réserve ouverte (goulotte à refixer) |
| Villa Idrissi — Mohammedia | Résidentiel | 10 panneaux, 5,8 kWc | Planifié | prêt à poser, date à fixer |

Total : 12 chantiers en cours — Signé 2, Matériel commandé 1, Planifié 3 (Villa Bennani, Riad Fassi, Villa Idrissi),
En cours 2 (Usine Atlas Plast, Hôtel Al Kasbah), Installé 2, Réceptionné 2. (Corrigé le 19/12 après la première
écriture : le brief d'origine donnait Planifié 2 et En cours 3, ce qui rangeait le Riad Fassi dans la mauvaise étape.)

## Livraison

Écrivez UNIQUEMENT votre fichier, à l'emplacement donné dans votre mission. Aucune commande git. Relisez votre fichier
une fois : balises fermées, hauteurs additionnées (rien ne dépasse de la racine), un seul bouton doré, sept étapes
exactes, textes sans faute. Message final : 8 lignes au plus (ce que montre l'écran, les choix faits, ce dont vous
n'êtes pas sûr).

Règle d'ancrage : « Before reporting progress, audit each claim against a tool result from this session. Only report
work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with
the output. »
