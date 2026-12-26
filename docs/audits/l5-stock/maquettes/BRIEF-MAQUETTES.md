# Brief des maquettes Stock (L5, tour 0, 26/12/2026)

`brouillon-0/sources/Main.html` (« Aujourd'hui ») fait foi pour la finition : la lire en entier avant d'écrire. Langage visuel :
`docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`. Chaque maquette s'écrit dans `sources/<Nom>.html`, puis
`python3 construire.py <Nom>` et `node capturer.cjs <Nom>` (depuis `docs/audits/l5-stock/maquettes/`), puis on REGARDE
`captures/<Nom>.png` et on corrige. Sortie attendue : `dehors: []`, `coupe: []`, `petits: []`, `dores: 1`.

## Format
- Première ligne `<!-- titre | largeur | hauteur -->` ; ensuite seulement le CONTENU (le cadre, les polices et le fond
  sont posés par `construire.py`). Bureau 1440 x 900, téléphone 390 x 844. Raccourcis `[[v:…]]` (dessin d'article),
  `[[i:…]]` (icône), `[[bandeau:…]]`, `[[rail:…]]`, `[[onglets:…]]` : liste en tête de `construire.py`.
- Bureau : `[[bandeau]]` puis `[[rail]]`, puis `<main style="position: absolute; left: 120px; right: 16px; top: 88px; bottom: 16px; …">`.
- Tout le style en ligne, aucune classe, aucun script, pas d'émoji. Vrais `<button>`, `<a href>`, `<input aria-label>`.
- Aucun texte sous 12 px (13 px au téléphone). Cibles : 40 px et plus au bureau, 48 px au téléphone, action principale 52 à 56 px.
- Texte de légende `#656b8c` au plus clair. Français simple, sans jargon (jamais FEFO, picking, ATP, BCF, SKU, WMS, réappro)
  et sans tiret long dans une phrase.

## Règles (tirées de la recherche, dossier `../recherche/`)
1. **Un seul bouton doré par écran**, l'action qui fait avancer. Bleu nuit = actif. Autres boutons gris papier `#f5f4f0`.
2. **Quatre mots de quantité, les mêmes partout** : « En stock » (ce qui est physiquement là, tous lieux), « Promis »
   (réservé à un chantier), « Disponible » (en stock moins promis, moins bloqué), « En route » (commandé, envoyé au
   fournisseur, pas encore reçu). On ne mélange jamais présent et futur dans un seul chiffre ; « En route » porte une date.
3. **Tout chiffre s'explique** : un toucher montre d'où il vient.
4. **La photo de l'article** (ici un dessin) devant chaque ligne ; la couleur ne sert qu'à signaler, toujours avec un mot.
5. **Bureau dense et aligné, téléphone avec peu d'éléments et de grosses cibles.** Le scan est un raccourci, jamais obligatoire.
6. **Une seule validation pour plusieurs articles** ; un motif une fois, pas par ligne. Une erreur s'annule par un mouvement inverse visible.
7. **Réception en plusieurs fois** : commandé = reçu + abîmé + reste à recevoir, lisible sur la ligne.
8. **Comptage** : ce qui n'est pas compté reste tel quel et se voit ; jamais remis à zéro en silence.
9. Le prix d'achat et la valeur ne se montrent qu'à qui en a le droit : ces écrans sont ceux du Directeur au bureau ; AUCUN prix au téléphone.
10. Hors ligne visible au téléphone (« Tout est envoyé » ou « 2 à envoyer »).

## Données d'exemple (les mêmes partout, inventées pour la maquette)
Jour : **lundi 28 décembre 2026**, 08:40. Dépôt de Casablanca. Camionnettes : Hamza, Youssef, Karim. Gérant : Reda. Magasinier : Omar.
Catalogue : 64 articles suivis, dont 57 sans souci, 3 bas mais déjà en route, 4 à commander.

| Article | Référence | Dessin | En stock | Promis | Disponible | En route | Seuil | État |
|---|---|---|---|---|---|---|---|---|
| Panneau Jinko Tiger Neo 710 Wc | PAN-JK-710 | panneau | 148 | 96 | 52 | 72, aujourd'hui | 40 | Bon |
| Onduleur réseau Huawei 6 kW | OND-HW-6K | onduleur | 5 | 4 | 1 | 0 | 3 | À commander (5) |
| Onduleur hybride Deye 12 kW | OND-DY-12K | onduleur | 3 | 1 | 2 | 2, aujourd'hui | 2 | En route |
| Batterie Dyness 5,12 kWh | BAT-DN-5K | batterie | 8 | 6 | 2 | 0 | 4 | À commander (6) |
| Câble solaire 6 mm² noir | CAB-6N | cable | 640 m | 480 m | 160 m | 0 | 300 m | À commander (500 m) |
| Coffret AC 63 A | COF-AC-63 | coffret | 0 | 2 | 0, il en manque 2 | 0 | 4 | À commander (10) |
| Rail aluminium 4,20 m | STR-R42 | rail | 210 | 84 | 126 | 0 | 60 | Bon |
| Connecteur MC4, la paire | CON-MC4 | connecteur | 320 | 120 | 200 | 0 | 100 | Bon |
| Pompe immergée OSP 7,5 CV | PMP-OSP-75 | pompe | 1 | 1 | 0 | 1, en retard de 4 jours | 1 | En route |
| Variateur VEICHI 5,5 kW | VAR-VE-55 | variateur | 3 | 1 | 2 | 0 | 1 | Bon |
| Coffret DC 2 entrées | COF-DC-2 | coffret | 9 | 3 | 6 | 0 | 4 | Bon |
| Crochet de toit pour tuile | FIX-TUI | crochet | 260 | 140 | 120 | 200, mercredi 30 | 150 | En route |

Où : panneaux 136 au dépôt (allée A1) et 12 dans la camionnette de Hamza ; onduleurs et coffrets allée B ; câble et connecteurs
allée C ; rails et crochets allée A2.
Pour qui sont promis les 4 onduleurs Huawei : Villa Idrissi 1 (mardi 29), Riad Fassi 1 (mercredi 30), Villa Bennani 1 (lundi 4 janvier),
Villa El Amrani 1 (pas de date). Les 2 coffrets AC : Riad Fassi 1, Boulangerie Nour 1.

Fournisseurs : Atlas Solaire (onduleurs, batteries, panneaux ; répond en 5 jours), Électro Casa (câble, coffrets ; 2 jours), Métal Toiture, Pompes du Sud.
Commandes en cours : **CF-0031 Atlas Solaire**, 72 panneaux et 2 onduleurs Deye, attendue aujourd'hui ; **CF-0028 Pompes du Sud**, 1 pompe,
prévue jeudi 24, en retard de 4 jours ; **CF-0033 Métal Toiture**, 200 crochets, mercredi 30.
À commander : Atlas Solaire (5 onduleurs Huawei, 6 batteries) ; Électro Casa (500 m de câble, 10 coffrets AC).
À préparer : **Villa Idrissi, Mohammedia**, Équipe Youssef, mardi 29 : 10 panneaux, 1 onduleur Huawei, 8 rails, 24 crochets, 60 m de câble
(5 articles, tout est là) ; **Hôtel Al Kasbah, Marrakech**, Équipe Karim, mardi 29 : 24 panneaux et 40 connecteurs, déjà chargé ;
**Riad Fassi, Fès**, Équipe Karim, mercredi 30 : 6 articles, il manque 1 coffret AC.
Retour à ranger : Équipe Hamza, Usine Atlas Plast : 6 rails et 40 m de câble.
Valeur du stock au coût moyen : 684 500 DH.
Comptage en cours : « Allée B, onduleurs et coffrets », 12 articles, 9 comptés, 3 pas encore, 2 écarts (Coffret DC : 9 attendus, 8 comptés ;
Variateur VEICHI : 3 attendus, 4 comptés).

## Livraison
Écrire UNIQUEMENT ses fichiers. Aucune commande git. Message final : 8 lignes au plus, avec la sortie de `capturer.cjs`.
« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if
something is not yet verified, say so explicitly. If tests fail, say so with the output. »
