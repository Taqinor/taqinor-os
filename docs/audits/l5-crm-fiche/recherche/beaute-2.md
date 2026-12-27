# Lane « beauté », second passage : ce qui rend un écran de travail beau (27/12/2026)

**Question** : au-delà d'être propre, qu'est-ce qui fait qu'une fiche ou une liste est jugée belle, et qu'est-ce qui la
rend pénible à l'usage ?

**Sur quelle maquette** : celle du commit `479e097dbf` (langage maison, papier chaud, panneau bleu nuit). Ma recherche a
commencé sur la version d'avant ; les gestes ci-dessous sont réécrits pour la version actuelle.

**Preuve des recettes** : chaque geste marqué **[rendu]** a été appliqué sur une copie de la maquette, affiché à
1440 × 900 (ou 390 × 844) et regardé. **[non rendu]** = proposé, pas encore vu à l'écran.
Copie d'essai et captures, dans un dossier temporaire qui peut disparaître :
- `C:\Users\kasri\AppData\Local\Temp\claude\s\890549829445\scratchpad\src\docs\audits\l5-crm-fiche\maquette\essai.html`
- `C:\Users\kasri\AppData\Local\Temp\claude\s\890549829445\scratchpad\b2\` : `n-*.png` = maquette actuelle, `e-*.png` = essai, `essai.css` et `essai.js` = les recettes

**Étiquettes** : « page lue », « image vue », « CSS mesuré », « extrait seulement », « mon jugement ». Attention : sur les pages
d'accueil d'Attio, Folk, Close et Linear, l'écran montré est une reconstitution faite par l'éditeur. Mercury est une vraie
démonstration du produit.

## 0. L'essentiel

1. **Le grand saut est déjà fait** : la maquette actuelle suit le langage que Reda a approuvé pour les chantiers le 19/12.
   Changer de style maintenant serait reculer. Ce qui manque est du **soin**, pas un nouveau style.
2. L'étude la plus précise le dit aussi : entre une version soignée et une version abîmée d'un même site, l'écart le plus fort
   porte sur le **soin d'exécution** (1,60 écart type), puis la couleur (1,12), la simplicité (0,94), et en dernier la variété
   (0,49). Moshagen et Thielsch 2010, étude 7, 375 personnes (page lue :
   https://www.uni-muenster.de/OWMS/uploads/drafts_thielsch/pdf/moshagen_2010.pdf).
3. Ce qui empêche encore la maquette d'être belle, vu à l'écran :
   - Fiche : environ 70 px de vide sous les étapes ; la personne n'a pas de visage (nom en 16 px) ; toutes les entrées du fil
     se ressemblent ; l'or veut dire six choses (action, note épinglée, manque, « Ajouter », compteurs, « WhatsApp »).
   - Liste : un mur orange de 16 lignes « En retard de N jours » ; « MAD » écrit à chaque ligne ; deux colonnes de ronds qui se battent.
   - **Défaut net** : le bloc « Liste / Par étape / Autres vues » dépasse de 32 px et se fait couper à droite (mesuré), et l'en-tête
     « Dernier contact » sort de sa colonne.
   - Par étape : « Devis à faire » répété sur presque toutes les cartes.
   - Texte à retirer : « La même puissance que sur le devis : une seule valeur. » C'est une note pour nous, pas pour la commerciale.
4. **Résultat de l'essai**, à surface égale :

| Écran | Maquette actuelle | Essai |
|---|---|---|
| Liste, ordinateur | 16 lignes entières | 16 lignes, plus un titre de groupe |
| Par étape | carte de 131 px | carte de 103 px sans devis (environ 120 px avec, sur deux lignes) |
| Liste, téléphone | 6 leads entiers | 8 leads (la maquette n'en contient que 8), de la place pour un 9e |
| Fiche, fil | 5 échanges visibles | **4** : on perd un échange, c'est le prix des titres de jour |

### Ce qui est neuf par rapport à beaute.md
- Les ombres exactes de sept produits et systèmes, et une règle commune : liseré très léger + ombre proche + ombre lointaine.
- Un essai rendu de nos propres écrans, au lieu de seules descriptions.
- Une gamme de 12 gris teintés calculée sur `#0c1335`, avec tous les contrastes.
- L'étude qui chiffre ce qui pèse dans le jugement de beauté.
- L'usage réel du jaune sur bleu ou noir chez Ryanair, Booking, Binance et OpenSolar.
- Mercury, meilleure liste vue, absente du premier passage.

## A. Les 22 gestes, classés par effet attendu

L'ordre est mon jugement, après avoir vu l'avant et l'après.

### Très visibles

**1. Le retard devient une petite pastille, l'action redevient du texte noir.** [rendu]
- Quoi : `7 j` dans une pastille, puis « Relancer le devis » en encre. Deux forces : pâle de 1 à 4 jours, soutenue dès 5 jours.
- Valeurs : hauteur 22 px, largeur mini 42, rayon 7, 12 px/600. Pâle `#fdf1ec` et `#9a330a` (6,65:1). Soutenue `#fbdccf` et `#8a2d08` (6,60:1).
- Où : liste, par étape, téléphone.
- Vu : Attio écrit l'âge « 12d » en pied de carte ; Pipedrive montre « 3d » sur une carte rouge pâle (images vues).
- Risque : « 7 j » seul ne dit pas « retard ». Il faut le titre de groupe « En retard · 41 » (geste 2) et un texte lu par les lecteurs d'écran, « En retard de 7 jours ». Le seuil de 5 jours est à valider par Reda. Au téléphone, l'essai n'a pas encore ce titre : à ajouter.

**2. La liste respire par groupes d'urgence.** [rendu]
- Quoi : une ligne de titre « ▲ En retard · 41 », puis « ● Aujourd'hui · 12 », puis « ○ Rien de prévu · 27 ».
- Valeurs : hauteur 34 px, 12 px/600, texte `#4a5072`, compteur en 500 `#656b8c`.
- Où : liste, ordinateur et téléphone, quand le tri est « la plus urgente d'abord ».
- Vu : mon jugement (motif courant des boîtes de tâches, pas mesuré ici).
- Risque : à retirer dès qu'on trie autrement, sinon les groupes mentent.

**3. Remplir le vide sous les étapes avec les trois chiffres du dossier.** [rendu]
- Quoi : « Facture d'hiver 1 150 MAD / mois », « Puissance 5,7 kWc, 10 panneaux », « Devis 1 en brouillon », et à droite « Devis auto » et « Calepinage ». La carte « Devis et conception » disparaît.
- Valeurs : filet haut `rgba(12,19,53,.07)`, libellé 12 px `#4a5072`, chiffre Archivo 20 px/600, -0,02em, unité 12 px/500 `#656b8c`, séparateurs verticaux 1 px, 22 px de chaque côté.
- Où : fiche, ordinateur.
- Vu : Mercury place ses chiffres clés en 19 px au-dessus du tableau (CSS mesuré, https://demo.mercury.com/transactions).
- Risque : la facture est aussi dans « Énergie ». Même source obligatoire, ou la retirer du bloc Énergie.

**4. La personne a un visage.** [rendu]
- Quoi : rond à initiales, puis le nom plus grand.
- Valeurs : fiche 40 px, lettres 15 px/700 ; nom Archivo 20 px/600 (19 dans l'essai) ; liste 26 px ; carte 24 px. Liseré intérieur `inset 0 0 0 1px rgba(12,19,53,.06)`. Six paires pâles, section B.
- Où : partout. Pas dans l'en-tête de la fiche au téléphone, où la place manque.
- Vu : Folk 64 px, Mercury 28 px environ, Attio 13 à 16 px (CSS mesuré).
- Risque : la couleur ne doit rien vouloir dire. Toujours la même pour une même personne, jamais vert ou orange vif.

**5. Le fil prend du relief : un rond par canal, une ligne de temps, un titre par jour.** [rendu]
- Valeurs : rond 28 px, icône 14 px trait 2. Appel répondu : fond `#0c1335`, icône blanche. Appel sans réponse : fond blanc, bord intérieur 1,5 px `rgba(12,19,53,.18)`. WhatsApp : `#e4f4ea` et `#13713a`. Note : `#ebe9e2` et `#0c1335`. Trait vertical 2 px `rgba(12,19,53,.08)`. Titre de jour 12 px/600.
- Où : fiche, ordinateur et téléphone.
- Vu : Close, ligne de temps à ronds de 28 px (https://www.close.com/, image vue et CSS mesuré).
- Risque : coûte un échange visible sur cinq. Si c'est trop, supprimer le titre de jour et garder « Ven. 25 » à gauche.

**6. L'or ne veut plus dire que deux choses : « à faire maintenant » et « note épinglée ».** [rendu]
- Quoi : compteurs des puces en `#656b8c` ; « Il manque » perd son cadre jaune et garde un point or de 7 px `#c99a2b` ; « + Ajouter » en `#4a5072`, seul le plus reste or ; « WhatsApp » dans le fil en gris.
- Vu : consigne d'Apple, ne pas donner plusieurs sens à une même couleur et colorer le fond de l'action principale, pas de plusieurs commandes (page lue, https://developer.apple.com/design/human-interface-guidelines/color). C'est aussi notre principe maison.
- Risque : « Il manque » se voit moins. C'est voulu : la phrase reste en haut du bloc.

**7. Corriger ce qui dépasse.** [rendu]
- Quoi : puces de vue à 13 px de marge au lieu de 16, écart 6 au lieu de 8, segment à 11 au lieu de 14. Tout tient dans 1440.
- Colonnes de la liste : 36, 226, 112, 140, 240, 176, 140, 96, reste. En-têtes « Hiver, MAD » et « Contact ».
- Risque : « Hiver, MAD » est court ; mettre le nom complet au survol. À revérifier à 1366 px, non testé.

### Visibles

**8. L'étape se lit d'un coup d'oeil dans la liste.** [rendu]
- Quoi : cinq petits traits, remplis jusqu'à l'étape, puis le mot.
- Valeurs : trait 4 × 12 px, rayon 2, écart 2 ; plein `#0c1335`, vide `rgba(12,19,53,.14)` ; 9 px avant le mot.
- Où : liste. Même dessin que les barres de la fiche, donc l'oeil fait le lien.
- Vu : mon jugement, dérivé de la bande d'étapes approuvée des chantiers.
- Risque : « Froid » n'a pas de rang. Afficher cinq traits vides en pointillé, ou rien.

**9. Le panneau bleu nuit reçoit une lumière.** [rendu]
- Valeurs : `background: radial-gradient(130% 150% at 100% 0, rgba(226,181,74,.10), rgba(226,181,74,0) 55%), linear-gradient(165deg, #172152, #0c1335 58%)`.
- Sur ordinateur seulement, trois cercles fins en haut à droite (rayons 46, 76 et 108, traits or à 30, 18 et 10 %) : un soleil discret, seul dessin de marque de l'écran.
- Contraste vérifié au point le plus clair (`#2b3051`) : blanc 12,8:1, texte pâle 8,0:1, « En retard » 7,5:1.
- Risque : à 20 % d'or, le coin devient brun au téléphone (vu). Rester à 10 %. Les cercles passent sous l'heure : si cela gêne, les retirer.

**10. Le bouton or a une matière.** [rendu]
- Valeurs : `linear-gradient(180deg, #efc968, #e2b54a)`, texte `#0c1335` (9,4 à 11,4:1), ombre `0 0 0 1px rgba(143,106,14,.28), inset 0 1px 0 rgba(255,255,255,.55), 0 6px 16px -4px rgba(201,154,43,.5)`.
- Vu : Ryanair, bouton jaune plein à texte bleu ; Binance, bouton jaune à texte presque noir ; OpenSolar, bouton jaune à texte foncé (images vues). **Aucun ne met du blanc sur jaune** : blanc sur notre or ne fait que 1,9:1.
- Risque : un dégradé plus fort ferait vieux. Moins de 8 % d'écart de clarté.

**11. Des bords nets par la lumière, pas par le trait.** [rendu]
- Valeurs : voir les trois ombres de la section B. Le liseré de 1 px à 3,5 % rend le bord net sur papier chaud.
- Vu : Geist `0 0 0 1px rgba(0,0,0,.08), 0 2px 2px rgba(0,0,0,.04)` (CSS mesuré, https://vercel.com/geist/materials) ; Attio et Mercury, même construction ; conseil écrit de Vercel : au moins deux couches (page lue, https://vercel.com/design/guidelines).
- Risque : jamais plus d'une ombre lointaine par niveau, sinon l'écran devient flou.

**12. Le responsable passe au second plan.** [rendu]
- Valeurs : rond 22 px fond `#eceef5`, lettres `#3f4a6e` (7,5:1), nom en `#4a5072`. Aujourd'hui le rond bleu nuit à lettres or attire plus que le nom du client.
- Où : liste, par étape.
- Risque : s'écarte du kanban des chantiers, qui utilise le rond bleu nuit. Option : garder le bleu nuit pour « moi » seulement.

**13. Une carte de kanban en trois lignes.** [rendu]
- Quoi : visage et nom ; ville, type, puissance ; pastille et action, avec le responsable au bout. Le pied « Devis à faire » disparaît, « devis en brouillon » s'ajoute à la ligne 2.
- Valeurs : rayon 12 dans une colonne de rayon 20 à marge 8, ombre « carte ».
- Vu : Attio, carte à lignes de 32 px, rayon 12, écart 8 (CSS mesuré).
- Risque : avec « devis en brouillon » la ligne 2 passe à deux lignes. Mettre un petit pictogramme de document à la place.

**14. Le reste de la fiche devient une table des matières.** [rendu]
- Quoi : à la place des puces, des lignes avec icône, nom, petite jauge, compte.
- Valeurs : ligne 44 px, icône 16 px trait 1,7 `#656b8c`, jauge 28 × 4 px `rgba(12,19,53,.10)` remplie `#0c1335`, compte 12 px chiffres alignés.
- Où : fiche, bloc de droite.
- Risque : une jauge à 2 sur 14 peut décourager. Ne pas la colorer en rouge.

**15. Le vrai signe WhatsApp.** [rendu]
- Quoi : le téléphone dans la bulle, au lieu d'une bulle vide. Tracé déjà au dépôt dans `apps/web/src/components/Footer.astro`.
- Valeurs : `#13713a` sur clair (6,1:1 sur blanc), `#7fe0a5` sur le panneau bleu nuit (au moins 7,1:1).
- Risque : la marque WhatsApp a ses propres règles d'usage, non vérifiées ici.

### Finition

**16. Rayons emboîtés.** [rendu en partie]
- Règle : rayon extérieur = rayon intérieur + marge (page lue, https://jakub.kr/writing/details-that-make-interfaces-feel-better).
- Chez nous : colonne 20, marge 8, carte 12. Segment 13, marge 3, bouton 10 (déjà juste). Zone de note 14, marge 6 : bouton 8 au lieu de 11 [non rendu].

**17. Filets plus légers, qui ne touchent pas le bord.** [rendu]
- Valeurs : `rgba(12,19,53,.07)` au lieu de `.10` ; pas de filet sous la case à cocher.
- Vu : Linear a adouci et réduit ses séparateurs dans sa refonte de mars 2026 (page lue, https://linear.app/now/behind-the-latest-design-refresh.md).

**18. L'unité une seule fois.** [rendu]
- « MAD » dans l'en-tête, pas à chaque ligne. L'unité reste sur la fiche, où le chiffre est isolé.

**19. Corriger l'espace entre les mots des titres.** [rendu]
- `word-spacing: .14em` creuse « 163  leads  à  traiter ». À `.02em`, « RappelerYasmine » se colle (vu). Garder `.08em`.

**20. La liste du téléphone devient une seule carte.** [rendu]
- Quoi : une carte blanche de rayon 18, lignes séparées par un filet, au lieu d'une carte par lead. Lignes d'environ 66 px au lieu de 94.
- WhatsApp sans fond, Appeler avec fond `#f5f4f0`. Zones de 44 px gardées.
- Risque : les deux boutons sont voisins ; garder 8 px d'écart.

**21. La ligne survolée répond, sans bouger.** [survol rendu, mouvement non rendu]
- Valeurs : fond `#faf9f6`, 120 ms, rien ne se déplace. Bouton pressé : `transform: scale(.98)`, 80 ms. Barre d'étape : 220 ms. Menu : 180 ms à l'entrée, 120 à la sortie.
- Vu : NN/g, environ 100 ms pour un retour simple, 200 à 300 pour un grand changement, et plus court quand c'est fréquent (page lue, https://www.nngroup.com/articles/animation-duration/).
- Risque : couper tout si `prefers-reduced-motion`.

**22. L'attente a la forme de la page.** [non rendu]
- Quoi : en-têtes réels tout de suite, barres pleines de rayon 4 à la place des valeurs, fond `#ebe9e2`, sans reflet qui défile.
- Vu : Mercury (image vue).
- Risque : à ne montrer qu'après 1 s (règle déjà prise).

## B. Palette prête à coller

Contrastes calculés par script avec la formule WCAG. Texte : 4,5:1 au moins. Signe ou contour utile : 3:1 au moins.

### 12 pas de gris, teinte de `#0c1335`

| Pas | Valeur | Rôle | Sur blanc | Sur papier `#f5f4f0` |
|---|---|---|---|---|
| 1 | `#fbfcfe` | fond le plus clair | 1,03 | 1,07 |
| 2 | `#f6f8fc` | fond de zone | 1,06 | 1,04 |
| 3 | `#eef1f7` | élément au repos | 1,13 | 1,03 |
| 4 | `#e6e9f2` | élément survolé | 1,21 | 1,10 |
| 5 | `#dde1ec` | élément choisi | 1,31 | 1,19 |
| 6 | `#d1d6e5` | filet | 1,45 | 1,32 |
| 7 | `#bdc4d7` | filet fort | 1,74 | 1,58 |
| 8 | `#8891ad` | contour de champ | **3,13** | 2,85, insuffisant |
| 9 | `#626d90` | texte discret | **5,11** | **4,64** |
| 10 | `#515c80` | texte secondaire | **6,58** | **5,98** |
| 11 | `#3f4a6e` | texte secondaire fort | **8,69** | **7,90** |
| 12 | `#0c1335` | encre | **18,10** | **16,45** |

Rôles repris de Radix (page lue, https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale).
**Conseil** : garder les trois textes maison (`#0c1335`, `#4a5072`, `#656b8c`) et le papier chaud. Cette gamme sert aux fonds froids
(rond du responsable, états), pas à remplacer le papier. Mélanger un fond froid et le papier sur une même grande surface fait sale.

### Couleurs de sens

| Sens | Fond pâle | Bord | Texte | Contraste texte sur fond pâle | Signe plein |
|---|---|---|---|---|---|
| Or, à faire | `#fbf6e6` | `#efdfae` | `#5b4a12` | 7,98 | `#e2b54a` + encre 9,43 |
| Or, texte seul | aucun | aucun | `#7a5c0c` | 6,24 sur blanc, 5,67 sur papier | trait `#c99a2b`, décor seulement (2,58) |
| Retard léger | `#fdf1ec` | `#f3cdbd` | `#9a330a` | 6,65 | `#c2410c` (5,18 sur blanc) |
| Retard fort | `#fbdccf` | `#eeb39c` | `#8a2d08` | 6,60 | `#c2410c` |
| Aujourd'hui, lien | `#eaf0fd` | `#bccdf6` | `#1f4fd8` | 5,80 | `#1f4fd8` |
| Fait, gagné | `#e6f3ec` | `#b5dac7` | `#186a4a` | 5,75 | `#1e7a57` |
| WhatsApp | `#e4f4ea` | aucun | `#13713a` | 5,34 | aucun |

### Paires de la maison à surveiller (calculées)
- `#656b8c` sur `#ebe9e2` : 4,28, **interdit** (déjà noté dans les jetons).
- `#8a6a12` (or texte actuel) : 5,06 sur blanc, 4,60 sur papier, mais **4,16 sur `#ebe9e2`** et 4,34 sur `#faedc8`. Le remplacer par `#7a5c0c`, bon partout (5,14 au plus bas).
- `#c2410c` sur `#ebe9e2` : 4,26, **insuffisant** pour du texte dans une tête de colonne. Y mettre `#9a330a`.
- `#1e7a57` sur `#ebe9e2` : 4,35, insuffisant. Y mettre `#186a4a` (5,40).
- `#8a8fa8` (contour de champ) : 3,19 sur blanc, 2,90 sur papier. Un champ posé sur papier doit avoir un fond blanc.
- Anneau or « Rien de prévu » `#c99a2b` : 2,58 sur blanc. Accepté seulement parce que le mot est à côté.
- Deux ors vivent dans le produit : `#e8b54a` (ERP) et `#e2b54a` (chantiers, calepinage, cette maquette). À unifier un jour, décision de Reda.

### Visages (fond, lettres, contraste)
`#e7ecfb` `#22347a` 9,67 ; `#fbeede` `#7a4a12` 6,53 ; `#e3f3ea` `#17563d` 7,51 ; `#f6e6ef` `#7a2452` 7,94 ; `#e6f1f6` `#1d5266` 7,46 ;
`#efeaf9` `#48307e` 8,91 ; responsable `#eceef5` `#3f4a6e` 7,50.

### À coller
```css
:root{
  /* gris nuit */
  --g1:#fbfcfe;--g2:#f6f8fc;--g3:#eef1f7;--g4:#e6e9f2;--g5:#dde1ec;--g6:#d1d6e5;
  --g7:#bdc4d7;--g8:#8891ad;--g9:#626d90;--g10:#515c80;--g11:#3f4a6e;--g12:#0c1335;
  /* sens */
  --or-texte:#7a5c0c;
  --retard-fond:#fdf1ec;--retard-texte:#9a330a;--retard-fort-fond:#fbdccf;--retard-fort-texte:#8a2d08;
  --jour-fond:#eaf0fd;--ok-fond:#e6f3ec;--ok-texte:#186a4a;--wa:#13713a;--wa-fond:#e4f4ea;--wa-nuit:#7fe0a5;
  /* filets et relief */
  --filet:rgba(12,19,53,.07);
  --ombre-carte:0 0 0 1px rgba(12,19,53,.05),0 1px 2px rgba(12,19,53,.06),0 3px 8px -2px rgba(12,19,53,.06);
  --ombre-posee:0 0 0 1px rgba(12,19,53,.035),0 1px 2px rgba(12,19,53,.05),0 10px 28px -6px rgba(12,19,53,.09);
  --ombre-menu:0 0 0 1px rgba(12,19,53,.06),0 2px 6px rgba(12,19,53,.06),0 18px 48px -8px rgba(12,19,53,.22);
  --ombre-actif:inset 0 1px 0 rgba(255,255,255,.12),0 4px 10px -2px rgba(12,19,53,.32);
  --ombre-or:0 0 0 1px rgba(143,106,14,.28),inset 0 1px 0 rgba(255,255,255,.55),0 6px 16px -4px rgba(201,154,43,.5);
}
```

## C. Typographie prête à coller

Archivo (titres, chiffres) et Hanken Grotesk (le reste) sont déjà au dépôt, dans `frontend/public/fonts`, et incluses dans la
maquette : aucun réseau. Texte arabe : Noto Sans Arabic, déjà au dépôt.

| Usage | Taille / ligne | Graisse | Interlettrage |
|---|---|---|---|
| Étape de la fiche | 24 / 28 Archivo | 600 | -0,02em |
| Nom, titre de page, chiffre clé | 20 / 24 Archivo | 600 | -0,02em |
| Titre de carte | 18 / 22 Archivo | 600 | -0,015em |
| Bouton principal, saisie | 16 / 24 Hanken | 600 / 400 | 0 |
| Texte, valeur | 14 / 20 Hanken | 400 ou 600 | 0 |
| Libellé, puce | 13 / 18 Hanken | 400 ou 600 | 0 |
| Légende, unité, en-tête de colonne | 12 / 16 Hanken | 400 ou 600 | +0,0025em |

```css
:root{--police-titre:'Archivo','Hanken Grotesk',ui-sans-serif,system-ui,sans-serif;
      --police:'Hanken Grotesk','Noto Sans Arabic',ui-sans-serif,system-ui,sans-serif}
body{font:400 14px/20px var(--police);color:#0c1335;-webkit-font-smoothing:antialiased}
.t{font-family:var(--police-titre);font-weight:600;letter-spacing:-.02em;word-spacing:.08em;text-wrap:balance}
.n{font-family:var(--police-titre);font-weight:600;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.n small{font:500 12px/16px var(--police);letter-spacing:0;color:#656b8c;margin-left:3px}
td,.heure,.compte,.tel{font-variant-numeric:tabular-nums}
```

- Interlettrage qui se resserre quand la taille monte : même logique chez Radix, de +0,0025em à 12 px à -0,025em à 60 px (fichier officiel lu).
- Supprimer 15, 19 et 22 px, et la graisse 700 hors visages. **Mon essai en contient encore** (jusqu'à neuf tailles et quatre graisses
  sur la fiche, mesuré) : c'est un essai, pas un modèle à recopier tel quel. La règle des deux graisses reste la bonne.

## D. Composants

| Composant | Meilleur exemple vu | Pourquoi |
|---|---|---|
| Bande d'étapes | notre fiche chantier approuvée (`docs/audits/l5-chantiers/maquettes/`) | étape, nom et date ensemble |
| Pastille d'état | Folk (CSS mesuré) | fond pâle de la même teinte que le texte |
| Ligne de tableau | Mercury (démo du produit) | presque une seule graisse, chiffres alignés, filets à 10 % |
| Carte de kanban | Attio (CSS mesuré) | petite, nom d'abord, âge en pied |
| Entrée de journal | Close (CSS mesuré) | rond par canal, ligne de temps |
| Champ de fiche | Folk pour l'icône, notre maquette pour l'alignement | valeur forte, libellé discret |
| Bouton | Mercury | un seul plein, les autres sans contour |
| Barre du pouce | notre écran chantier approuvé au téléphone | un grand bouton or, les autres neutres |

```css
/* Bande d'étapes */
.pas>div::before{content:'';display:block;height:7px;border-radius:4px;background:#e3e0d6;margin-bottom:8px}
.pas>.fait::before{background:#1e7a57}
.pas>.ici::before{background:#0c1335;box-shadow:0 0 0 3px rgba(12,19,53,.14)}

/* Étape dans la liste */
.et{display:inline-flex;align-items:center;gap:9px}
.et i{display:inline-flex;gap:2px}
.et u{width:4px;height:12px;border-radius:2px;background:rgba(12,19,53,.14)}
.et u.p{background:#0c1335}

/* Pastille de retard : texte lu « En retard de 7 jours » */
.jr{display:inline-flex;align-items:center;justify-content:center;min-width:42px;height:22px;border-radius:7px;
    font-size:12px;font-weight:600;font-variant-numeric:tabular-nums;background:var(--retard-fond);color:var(--retard-texte)}
.jr.fort{background:var(--retard-fort-fond);color:var(--retard-fort-texte)}

/* Ligne de tableau */
td{height:38px;padding:0 10px;border-bottom:1px solid var(--filet)}
td:first-child{border-color:transparent}
tbody tr{transition:background-color 120ms}
tbody tr:hover{background:#faf9f6}

/* Carte de kanban */
.col{background:#ebe9e2;border-radius:20px;padding:14px 8px 8px}
.fiche{background:#fff;border-radius:12px;padding:12px;margin-bottom:8px;box-shadow:var(--ombre-carte)}

/* Entrée de journal */
.ev{display:grid;grid-template-columns:44px 28px 1fr;gap:12px;padding-bottom:12px;position:relative}
.ev::before{content:'';position:absolute;left:69px;top:30px;bottom:2px;width:2px;border-radius:1px;background:rgba(12,19,53,.08)}
.ev .rd{width:28px;height:28px;border-radius:50%;display:grid;place-items:center}
.ev .rd.appel{background:#0c1335;color:#fff}
.ev .rd.manque{background:#fff;color:#656b8c;box-shadow:inset 0 0 0 1.5px rgba(12,19,53,.18)}
.ev .rd.wa{background:var(--wa-fond);color:var(--wa)}
.ev .rd.note{background:#ebe9e2;color:#0c1335}
.ev .dit{width:fit-content;background:#f5f4f0;border-radius:4px 14px 14px 14px;padding:9px 13px} /* texte d'une note */

/* Champ de fiche */
.ch{display:flex;align-items:center;justify-content:space-between;min-height:34px;border-bottom:1px solid var(--filet)}
.ch label{font-size:13px;color:#4a5072}
.ch .v{font-weight:600;text-align:right}
.ch .v.vide{font-weight:400;color:#4a5072}

/* Boutons */
.b{min-height:40px;padding:0 14px;border:0;border-radius:11px;background:#f5f4f0;font-weight:600}
.b.nuit{background:#0c1335;color:#fff;box-shadow:var(--ombre-actif)}
.b.or{background:linear-gradient(180deg,#efc968,#e2b54a);color:#0c1335;box-shadow:var(--ombre-or)}
.b:active{transform:scale(.98)}
:focus-visible{outline:2px solid #1f4fd8;outline-offset:2px}
.action :focus-visible{outline-color:#fff} /* sur bleu nuit */

/* Barre du pouce */
.pouce{display:flex;gap:8px;padding:10px 12px max(16px,env(safe-area-inset-bottom));background:#fff;
       border-radius:22px 22px 0 0;box-shadow:0 -6px 20px rgba(12,19,53,.08)}
.pouce button{flex:1;min-height:52px;border-radius:12px}
.pouce .wa{flex:1.15;padding:0 8px} /* « WhatsApp » touche le bord aujourd'hui */
.pouce .or{flex:1.4}

@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
```
Non rendus : `.b:active`, les deux contours de `:focus-visible`, `.pouce .wa`, le champ vide en graisse 400.

## E. Trois directions

**1. La maison TAQINOR, finie au soin (recommandée).**
Le langage actuel : papier chaud, pièces blanches, bleu nuit, une action or.
On y ajoute les 22 gestes : visages, fil à ronds de canal, pastilles de retard, chiffres du dossier, ombres à liseré.
Même famille que Chantiers et Calepinage, déjà approuvés par Reda.
Effort faible : polices, icônes et jetons existent. L'essai montre que cela tient sans perdre de ligne dans la liste.
Danger : trop d'arrondis et de petites pièces. Contrôler le nombre d'éléments par écran.

**2. Banque calme, à la Mercury.**
Fond blanc, gris teintés bleu nuit de la section B, presque une seule graisse, aucun panneau foncé.
Visages pâles, filets à 10 %, chiffres très soignés, un seul bouton plein.
La plus reposante sur huit heures et la plus dense.
Moins de personnalité, et « Prochaine action » perd son poids.
Casse la famille avec les écrans approuvés : à garder comme source d'idées pour la liste seule.

**3. Carnet humain, à la Folk et Close.**
La personne au centre : visage de 64 px, grande ligne de temps, l'énergie en marge.
Fond gris chaud, cartes blanches, couleurs de canal plus présentes.
Très agréable pour préparer un appel.
Moins bonne pour enchaîner : les étapes et l'action descendent.
On en reprend déjà le meilleur avec les gestes 4 et 5.

**Je recommande la 1.** Raison : le goût du fondateur est connu sur cette famille, et l'étude citée plus haut montre que c'est le soin
d'exécution qui fait la plus grande différence.

**Ordre conseillé** : 7 (défaut), 1, 6, 3, 4, 5, 11, 13, 20, puis le reste.

## F. Contre-arguments, limites, comptes

### Le joli peut nuire
- Le jugement rapide n'est pas l'usage. Reinecke 2013 : couleur et complexité expliquent environ la moitié du goût après 500 ms, mais les auteurs ne prédisent pas l'avis à long terme (page lue, https://kgajos.seas.harvard.edu/papers/reinecke13aesthetics.pdf).
- Trop chargé déplaît vite : Google 2012, simple et familier gagne dès 17 à 50 ms (page lue, https://research.google/blog/users-love-simple-and-familiar-designs-why-websites-need-to-make-a-great-first-impression/). Mes gestes 4, 5, 8 et 14 **ajoutent** des signes ; le geste 6 et le geste 18 en retirent. Il faut faire les deux.
- Après de vraies tâches, le lien entre beauté et facilité perçue baisse nettement ; il ne reste que par la simplicité et le soin, pas par la couleur ni la variété (Moshagen et Thielsch 2010, étude 6, 78 personnes, page lue).
- Beau pardonne les petits défauts, pas les gros (NN/g, page lue, https://www.nngroup.com/articles/aesthetic-usability-effect/).
- Le gris pâle élégant est illisible, surtout dehors au téléphone (NN/g, page lue, https://www.nngroup.com/articles/low-contrast/). D'où 4,5:1 partout, même pour une date.
- Dessiner pour la capture plutôt que pour le travail : critique d'Intercom (page lue, https://www.intercom.com/blog/the-dribbblisation-of-design/).
- Un centre d'appels aurait rejeté une refonte trop aérée : **extrait seulement**, la page a refusé le lecteur automatique.

### Bandes alternées
Le dossier est partagé. Aucune aide nette dans la première étude ; dans la seconde (2 276 sessions), plus juste sur 3 questions sur 8 ;
en préférence, 31 % aiment le plus les bandes simples contre 20 % les filets (page lue,
https://alistapart.com/article/zebrastripingmoredataforthecase/). Je garde les filets, choix déjà pris, mais ce n'est pas une évidence.

### Ce que je n'ai pas prouvé
- Aucun essai avec les deux commerciales. L'ordre des gestes est mon jugement.
- Rien testé à 1366 px, ni en thème sombre, ni avec de vrais noms longs ou des fiches très vides.
- Les écrans d'Attio, Folk, Close et Linear vus sont ceux de leur page d'accueil.
- Symétrie : une étude de 60 personnes la relie à la beauté (Tuch 2010, extrait seulement).

### Comptes
- Recherches web : **13 sur 30**.
- Refus ou échecs, jamais contournés : height.app, monday.com, epub.uni-regensburg.de, carbondesignsystem.com (adresse introuvable), uxdesign.cc (403), lufthansa.com (contrôle de sécurité). Visa et Ryanair ont montré une fenêtre de choix ou de cookies : rien accepté, regardé derrière.
- Non examinés : Arc, Cron, shadcn, Dribbble, Land-book, Godly ; Mobbin, Refero, Ramp, Raycast et Clay seulement ouverts.
- Consigne trouvée dans une page : l'article de Linear de mars 2026 contient un passage « For agents » invitant à se connecter à son service. **Non suivi.**
