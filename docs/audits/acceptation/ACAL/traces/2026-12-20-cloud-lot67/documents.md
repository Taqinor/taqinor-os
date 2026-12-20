# Lot 67 — fidélité aux maquettes v2 (cloud, 2026-12-20)

Code jugé : origin/lot66/assemblage 919114cea6, Chromium (WebKit non installable). Captures à la taille de la maquette, juge neuf. Rien n est coché par cette trace.

## Fiche de capture

### Planches maquette v2 | réel, lot 67 (non jugées)
SHA servi : 919114cea6dc5b0874668754d84eadd4de509bb0 (origin/lot66/assemblage), build `VITE_E2E=1`, preview :4179 avec proxy /api vers :8000. Navigateur : Chromium headless shell (WebKit non installable ici). Carte : fournisseur de tuiles refusé volontairement (403 sur les tuiles, clé factice), comme la lane précédente.
Chaque planche = maquette (.dc.html rendue en file://) à gauche, réel à droite, chacun à la taille de la maquette. Scripts : /tmp/claude-0/s/247262319513/scratchpad/l67/scripts/capt.mjs, capt2.mjs, compo.mjs. Captures brutes : .../l67/captures/. Traces JSON : .../l67/run/.

| Planche | Taille | Écran | Banc | Non montré |
|---|---|---|---|---|
| ACAL1836 | 390 x 844 | Relevé de visite (/calepinage/32/releve), profil iPhone 13 de Chromium, hors ligne, 2 photos, 2 mesures (12,6 / 8,4), champ Largeur au focus | calepinage 32, créé pour l'occasion (4 panneaux, pente 30) | Safari/WebKit réel ; fond satellite (tuiles refusées) ; 3e mesure et 4 photos de la maquette |
| ACAL1837 | 390 x 844 | Montrer au client (/calepinage/33/client), iPhone 13 Chromium | calepinage 33 (4 panneaux, aucun devis lié) | production « calcul en cours », pas de kWh/an ni % de facture ; pas de devis, bouton Envoyer le lien grisé (jamais cliqué) |
| ACAL1838 | 1440 x 900 | Présentation (/calepinage/33/client), bureau | calepinage 33 | idem : pas de chiffre 11 480 kWh, 82 %, ni de devis lié |
| ACAL1307 (c9) | 1440 x 900 | Étape Documents, Guidé, légende « Aperçu de la première page » (état attendu, vraiePage=true) | calepinage 33 | cartes Schéma/Note/Rapport/DXF « Pas encore prête » ou « Il manque » (banc sans simulation) ; cartes 4 et 5 sous la ligne de flottaison |
| ACAL1726 | 1440 x 900 | idem 1307 (même capture) | idem | idem |
| ACAL1834 | 1440 x 900 | idem 1307 (même capture) | idem | idem |

Notes : la première tentative sur le calepinage 20 de cette base (sans conception, « Aucune conception ») ne montrait ni toit ni aperçu réel ; écartée, remplacée par le banc 33. Erreurs console : uniquement les 403 des tuiles refusées. Aucune écriture non-GET durant les captures (ecr vide) hors la création des bancs 32 et 33 (leads/calepinages de test, laissés en base). Aucun réglage société modifié ; aucun clic sur Accepter ni sur un envoi.

## Jugement

### Jugement neuf des planches « maquette v2 | réel », lot 67 (L5 calepinage)

Juge : relecteur neuf, lecture seule. Planches : `l67/planches/ACAL*-maquette-v2-vs-reel.png`, prises sur
`origin/lot66/assemblage` (919114cea6). Captures brutes lues à 1:1 : `l67/captures/{maquette,reel}-*.png`.
Recadrages côte à côte faits pour ce jugement : `l67/juge/*.png`. Code lu avec `git show 919114cea6:<fichier>`.
Tâches lues dans `git show origin/lot66/assemblage:docs/plans/PLAN_AUDIT_CALEPINAGE.md` (l. 1466, 1774, 1824, 1826-1828).

Contrôle préalable : les planches ACAL1307, 1726 et 1834 sont la même image. PIL `ImageChops.difference` ne trouve d'écart
que dans la boîte (59, 10, 678, 24), c'est-à-dire la ligne de titre. Elles sont jugées une fois (section D), puis rapportées
à chaque tâche.

Les mesures en px viennent d'un balayage de pixels sur les captures 1:1 (transitions blanc/fond, lignes de la piste dorée).
Il n'y a eu aucune mesure DOM.

Gravité : majeure (la promesse de la tâche n'est pas tenue à l'écran) / moyenne (écart visible de contenu ou de disposition) /
mineure (libellé ou détail).

---

## A. ACAL1836 : Téléphone, relevé de visite (390 × 844). Verdict **PROCHE**, 6 écarts

Tenus : la feuille papier recouvre la carte du toit (haut de feuille vers y = 280 des deux côtés). La barre de photos a
N segments. L'en-tête est une pièce flottante avec « Hors ligne ». Pente et orientation sont dans une carte, avec
« ✓ mesurée » en vert et le bouton « Boussole » à pictogramme. En bas, « Voir en 3D » et « Terminer le relevé » doré.

Écarts :
1. Tuiles des photos prises. Maquette : la vignette de la photo, avec son libellé en surimpression. Réel : un pictogramme
   d'envoi et « Drone / en attente d'envoi », sans image. Le code ne pose `<img>` que pour une photo servie par le serveur
   (`releve/TuilesPhotos.jsx` l. 50). Une photo gardée hors ligne n'a donc jamais de vignette, alors que la maquette montre
   justement des photos « gardées sur ce téléphone ». **Moyenne**.
2. Cote de largeur. Maquette : la pastille « 8,6 m » touche le bord droit du toit. Réel : « 8,4 m » flotte à environ 45 px à
   droite du contour (bord du toit vers x = 268, pastille de 313 à 368). **Mineure**.
3. Contour du toit. Maquette : des poignées rondes aux quatre angles. Réel : aucune. **Mineure**.
4. Champ « Notes de terrain ». Il n'est pas dans la maquette. Le réel l'ajoute sous la carte pente/orientation, et la note
   bleue le coupe. **Mineure**.
5. Note bleue. Maquette : une phrase, « 4 photos et 3 mesures gardées… partiront dès le retour du réseau ». Réel : deux
   messages, un pour les photos et un pour les mesures (« s'enregistrent avec « Terminer le relevé » »). **Mineure**.
6. Espacement. Maquette : environ 12 px entre la rangée Longueur/Largeur et la carte pente/orientation. Réel : la carte
   touche presque les champs (environ 4 px). **Mineure**.

Non jugeable sur cette planche : l'écart (6) de la tâche, « Longueur et Largeur préremplies… dites « reprises du toit » ».
Le banc a tapé lui-même 12,6 et 8,4 (`l67/scripts/capt.mjs` l. 32, `fill('12,6')`, `fill('8,4')`). L'état prérempli n'est
donc pas montré. Le code a bien la phrase (`ReleveVisite.jsx` l. 518, « Reprises du toit dessiné… », repliée derrière un « ? »).

Effet du banc : pas de photo aérienne (tuiles refusées, dit par la tâche) ; nom du projet tronqué ; 12,6 × 8,4 au lieu de
12,4 × 8,6 ; 30° ; orientation « à relever » ; trois genres de photos au lieu de six (GATED D-ACAL-68, hors périmètre) ;
2 photos et 2 mesures au lieu de 4 et 3 ; Chromium et non WebKit, alors que la tâche demande WebKit iPhone 13. Le champ
Largeur a le focus et montre deux anneaux (un cadre carré sur le champ et un anneau arrondi autour) : la maquette ne montre
pas de focus.
Banc qu'il faudrait : un toit créé et les champs laissés vides (pour voir le préremplissage), en WebKit.

Depuis le lot 64 : aucun fichier de `releve/` n'a changé. Dans `58-telephone.css`, seule la police passe à
`--cal-police-texte` (ACAL1941). Les écarts 1 à 5 du lot 64 sont identiques ; l'écart 6 est relevé pour la première fois.

## B. ACAL1837 : Téléphone, Montrer au client (390 × 844). Verdict **PROCHE**, 1 écart, et la tâche n'est pas jugeable en entier

Tenus : la puce titre (maison sur carré bleu nuit), le conseil « Glissez un doigt… » sous la puce et le lecteur du soleil
« 21 juin · 12 h » avec Hiver / Été. La carte bleu nuit fait 358 px de large et sa forme est conforme. « Retour » est un
bouton à filet avec chevron. « Envoyer le lien » fait environ 183 × 52, avec sa raison visible en entier sous les boutons.

Écart :
1. Mention « Les montants figurent dans le devis ». La maquette l'a sous la carte ; le réel n'a rien. Dans
   `partiesClient.jsx::Mentions` (l. 126-148), elle n'est écrite qu'à côté d'un kWh. C'est une phrase sans chiffre, mais elle
   disparaît dès qu'aucune production n'est servie. **Mineure**. Elle est comptée parce qu'elle est visible ; avec un banc
   simulé, elle reviendrait.

Non jugeable sur cette planche :
- (1) l'état d'attente de la 3D : la capture est prise après le chargement de la 3D ;
- (2) le cœur de la carte : « N kWh par an » en 46 px, la pilule « Estimation » et le « % ». Le banc ne sert aucune
  production : la carte montre « 4 panneaux » et « calcul en cours / production estimée », sur 82 px de haut au lieu de 176.

Le code lu annonce, une fois un chiffre servi, « de votre consommation » (`vueClient.helpers.js` l. 187) et la pilule
« Estimation de la pose » (l. 137, D-ACAL-88), là où la maquette dit « de votre facture » et « Estimation ». Ces libellés ne
sont pas visibles aujourd'hui et ne sont pas comptés.

Effet du banc : aucune production ni % ; « Envoyer le lien » grisé, avec « Aucun devis n'est lié… » (pas de devis) ;
« Retour à l'atelier » au lieu de « Retour au relevé » (adresse ouverte directement) ; puce de 280 px au lieu de 184
(nom long) ; Chromium et non WebKit.

Hors périmètre (ACAL1839) mais c'est l'écart le plus visible : la scène est une boîte grise à toit orange sur un fond gris,
sans ciel, soleil, arbre ni fenêtres. Un trait violet traîne au pied de la maison, sur le téléphone comme au bureau.

Depuis le lot 64 : la scène est inchangée. Au lot 64, la carte portait 4 465 kWh avec « Estimation de la pose » et
« de votre consommation ». Aujourd'hui elle dit « calcul en cours » : c'est le banc qui a changé, pas l'écran. Côté code, seule
la branche R28-1 (« calcul en cours » pendant une re-simulation) est ajoutée à `tuilesClient` (commit 6157508084).

## C. ACAL1838 : Présentation, grand écran (1440 × 900). Verdict **PROCHE**, 2 écarts

Tenus :
- la puce projet en haut à gauche et le conseil centré dans une pilule bleu nuit ;
- « Retour à l'atelier » et « Envoyer le lien » en haut à droite ;
- la carte héros à droite, d'environ 371 px de large, avec son haut à la même hauteur que la maquette ;
- la barre du soleil pleine largeur, de 796 à 871 dans les deux captures (75 px de haut), avec ▶, « Soleil · 21 juin ·
  12 h », Hiver / Été et une échelle de 5 h à 19 h (D-ACAL-280 : ce n'est pas un écart) ;
- ni prix, ni bandeau, ni rail.

Écarts :
1. Piste du curseur du soleil. Maquette : la piste dorée est aux lignes 827-832, centrée dans la barre. Réel : lignes
   804-809, soit 23 px plus haut et collée au haut de la barre. **Mineure**.
2. Mention « Les montants figurent dans le devis ». Elle est absente de la carte héros, pour la même cause que B1
   (`Mentions`). La tâche (4) la demande sans condition. **Mineure**.

Non jugeable sur cette planche : le cœur de la carte héros. Il manque « Votre toit produirait », le chiffre en 72 px,
« kWh par an », la pilule et le %. La tâche pose « le calepinage 2004 simulé », et le banc 33 ne l'est pas. La carte fait
154 px de haut au lieu de 382, avec « 4 panneaux · 2,84 kWc de puissance » et « Production : calculée à la mise à jour de
la conception ».

Effet du banc : carte « Aucun devis n'est lié… » sous les boutons et « Envoyer le lien » grisé ; puce élargie par le nom ;
carte héros courte. Le téléphone (« calcul en cours ») et le bureau (« calculée à la mise à jour ») disent deux choses pour
le même calepinage 33. C'est cohérent avec `tuilesClient` si le calcul de la conception s'est fini entre les deux captures
(l. 240, puis l. 205-208). Ce n'est pas un écart de rendu.

Depuis le lot 64 : l'écart de la piste (C1 au lot 64) est inchangé. Les libellés C2 du lot 64 ne sont plus visibles, parce
que le banc n'a pas de kWh.

## D. Étape Documents (1440 × 900) : une planche pour ACAL1307 c9, ACAL1726 et ACAL1834

Tenus :
- trois colonnes ; « Documents du projet » à la même taille ; « Faits à partir de la version enregistrée à HH:MM » ;
- carte ouverte à filet bleu nuit ; pastilles d'état par carte (« Prêt · PDF », « Il manque : … », « Pas encore prête ») ;
  pictogramme ⤓ ;
- **aperçu = vraie première page** (`run/capt2.json` : `legende: "Aperçu de la première page"`, `vraiePage: true`), avec
  « Aperçu » et « Télécharger » bleu nuit dans le pied de l'aperçu ; colonne d'aperçu de 320 px des deux côtés ;
- carte bleu clair « Le devis remis au client ne se fait pas ici… » sous l'aperçu, au-dessus de la ligne de flottaison ;
- « Prêt à envoyer ? » avec l'anneau et la pastille ; « Générer le devis → » doré avec sa flèche ; légende
  Bon / À régler / Bloque le devis ; aucune ligne d'empreinte en mode guidé ;
- la liste des contrôles ne défile plus.

Écarts :
1. **Largeur des colonnes**. Mesurée à y = 600 sur les captures 1:1 :

   | | Maquette | Réel |
   |---|---|---|
   | Contrôles | x 108 → 663, soit 555 px (la tâche dit 580) | x 108 → 808, soit **700 px** |
   | Cartes | x 1040 → 1422, soit 382 px (la tâche dit 386) | x 1160 → 1422, soit **262 px** |

   Cause : `56-coque-responsive.css` l. 192, dans `@media (min-width: 1301px) and (max-height: 960px)` :
   `.cdoc-ecran { …; grid-template-columns: minmax(0, 700px) minmax(0, 1fr); }`. La règle a été remise par le commit
   e0c8764da7, « Lot 63 : retrait de la colonne à 580 px de Documents, sa dernière ligne passait sous le pied (à reprendre) »,
   du 2026-12-20. **Majeure pour ACAL1834** (écarts 1 et 2 de la tâche).
2. **Cartes de documents** (conséquence de 1). Les titres passent sur deux lignes (« Plan de pose / pour l'équipe »,
   « Schéma / électrique », « Rapport / d'étude »), les descriptions sur 4 à 5 lignes. La carte Plan de pose fait environ
   262 × 180 au lieu de 386 × 146. Ce qui est vu à 900 px de haut : Plan de pose, Schéma et Note de calcul en entier ;
   **Rapport d'étude coupé au bas** ; **Plan au format DXF sous la ligne de flottaison**. La maquette montre les cinq.
   **Majeure pour ACAL1834**.
3. Contenu de l'aperçu. La première page est vraie, mais en paysage, à environ 304 × 215, au milieu d'un puits gris d'environ
   320 × 500 (de grands vides gris au-dessus et au-dessous). La maquette montre une page portrait qui remplit le puits.
   **Mineure** : ACAL1726 met « les contenus des PDF » hors périmètre.
4. Bloc « Le devis portera : module … · Onduleur … ; L'onduleur de la conception du lead… » dans le pied de la carte des
   contrôles. Il n'est pas dans la maquette, prend environ 110 px et fait descendre « Générer le devis → » sous lui, au lieu de
   le laisser à droite de la phrase et de la légende. Il vient de `commun/ApercuMaterielDevis.jsx`. **Moyenne**.
5. Contrôles bons repliés : « Autres contrôles — 7 bons », « Toit — 5 bons · 1 pour information », « Panneaux — 1 bon ·
   2 pour information ». La maquette liste chacun avec ✓. **Mineure** (ACAL1725 autorise ce repli).
6. Rail. Maquette : pastille orange « ! » sur l'icône de l'étape à régler. Réel : « 3 à régler » et « 1 à régler » en texte,
   sans pastille sur l'icône. **Mineure**.
7. Bandeau du haut : le réel ajoute « Calepinages » (retour) et « Montrer au client » (ACAL1809). **Mineure**.
8. Lignes ajoutées sur les cartes : un lien « Plan de câblage » sous Schéma, et « Conception enreg… » coupé par une ellipse
   sous Schéma et sous Note de calcul. Ces lignes ne sont pas dans la maquette ; l'ellipse vient de la carte de 262 px.
   **Mineure**.
9. Pictogramme d'« Aperçu » : des flèches d'agrandissement, là où la maquette a un cadre à coins. **Mineure**.

Effet du banc : nom du projet ; 4 panneaux · 2,84 kWc ; 4 points à régler et 14 contrôles sur 18 au lieu de 1 et 9 sur 10 ;
cartes Schéma et Note de calcul « Il manque » / « Pas encore prête » (pas de simulation). La pastille « Il manque » sur
5 lignes vient du banc et de l'écart 1. Rail « 1 à régler » sous Toit non montré (ce sont les données), groupes problème en
tête (règle H3, `GroupesPretAEnvoyer.jsx` l. 526-529, sans contradiction avec la maquette), heures 20:59 / 14:41.
Les cartes 4 et 5 ne sont pas montrées : on ne voit pas leur pastille.

### Rapporté à chaque tâche
- **ACAL1307, clause c9** (« un relecteur neuf juge la capture FIDÈLE à `Documents.dc.html` ») : **PROCHE**, 9 écarts
  (2 majeurs, 1 moyen, 6 mineurs). **c9 n'est pas tenue.** Remarque : le texte de preuve de la tâche cite
  `maquettes/Documents.dc.html` (v1), l'amendement D-ACAL-233 cite la v2 ; la planche est en v2.
- **ACAL1726** : **PROCHE**, 9 écarts, les mêmes. Ses quatre points sont tous tenus à l'écran pour la première fois :
  première page dans l'aperçu, pastille par carte (vue sur les cartes 1 à 3), flèche « → », bandeau bleu au-dessus de la
  ligne de flottaison. Elle n'est pas FIDÈLE à cause des écarts 1 et 2, qui relèvent d'ACAL1834, et de l'écart 4.
- **ACAL1834** : **PROCHE**, 9 écarts, dont 2 **majeurs** qui sont ses propres écarts (1) et (2) : colonne des contrôles à
  700 px au lieu de 580, cartes à 262 px au lieu de 386, DXF sous la ligne. Ses écarts (3) (titre 24 px), (4) (anneau) et
  (6) (carte bleu clair) sont tenus. C'est une **régression** par rapport au lot 64.

### Depuis le lot 64
- **Levé :** D1 du lot 64. L'aperçu montre la vraie première page avec la légende « Aperçu de la première page », et non
  plus le modèle.
- **Levé :** D2 du lot 64. La liste « Prêt à envoyer ? » ne défile plus et la colonne n'est plus coupée.
- **Régression :** la colonne des contrôles repasse de 580 à 700 px (commit e0c8764da7, marqué « à reprendre »). Les cartes
  perdent 124 px ; le lot 64 notait des cartes d'environ 386 px, et DXF n'est plus visible.
- **Inchangés :** D4 (repli), D5 (rail), D6 (bandeau), D8 (pictogramme). D3 (« Le devis portera ») est toujours là, mais
  occupe maintenant la partie droite du pied sur toute sa hauteur.

---

## Non couvert
- Aucune mesure DOM : rayons, tailles de police et couleurs sont lus à l'œil ; les boîtes sont mesurées par balayage de pixels.
- WebKit non rejoué (captures en Chromium).
- Pas de banc simulé : la carte kWh (1837, 1838), l'état d'attente de la 3D (1837), le préremplissage des cotes (1836) et
  les cartes 4 et 5 de Documents ne sont pas jugés.
- Aucun rejeu ; aucun test lancé.

## ACAL1272 clause 4 — rejeu indépendant (relecteur neuf, front 55d1c3334d)

### G-1272 — relecteur neuf L67 (clause 4 d'ACAL1272), front http://localhost:4180 (build 55d1c3334d, VITE_E2E=1)
Chromium headless (/opt/pw-browsers/chromium_headless_shell), tactile, compte demo_admin. WebKit non installable ici : NON TESTE. Tuiles de carte refusées (clé factice) : fond gris, sans effet sur les boîtes mesurées.
Script : /tmp/claude-0/s/247262319513/scratchpad/l67/r1272/r.mjs ; mesures : resultats.json ; chaque passe = un nouveau calepinage vide + nouveau contexte.
Mesure « couverture » : aire d'intersection entre #rp9-etat-vide et tout bouton/lien visible (dont #rp9-finish, #rp9-undo-point) hors marqueurs de carte.

| clause | cadre | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| consigne visible à vide (boîte dans l'écran) | expert 390×844 | OUI (98,488 195×76) | OUI (identique) | expert-390x844-p1-0vide.png |
| idem | expert 390×664 | OUI (98,307 195×76) | OUI | resultats.json |
| idem | expert 820×1180 | OUI (276,401 352×56) | OUI | resultats.json |
| aucun bouton de la barre ne couvre la consigne après 1/2/3 touches (aire boutons = 0) | expert 390×844 | OUI : barre 470–514, consigne 522–618 ; aire boutons 0 (1,2,3) | OUI | expert-390x844-p1-{1,2,3}touche.png, p2-2touche.png |
| idem | expert 390×664 | OUI : barre 289–333, consigne 341–437 ; aire 0 | OUI | expert-390x664-p1-3touche.png |
| idem | expert 820×1180 | OUI : aire 0 | OUI | expert-820x1180-p1-3touche.png |
| 3 touches = 3 points | expert 390×844 / 390×664 / 820×1180 | OUI : statuts « Coin 1 », « Coin 2 », puis Terminer actif (3 points) ; 3 anneaux visibles | OUI | captures *-3touche.png |
| 2e touche n'efface pas le 1er point | les 3 cadres expert | OUI : statut « Coin 2 » et 1er anneau toujours présent | OUI | expert-390x844-p2-2touche.png |
| guidé ne régresse pas | guidé 390×844 | OUI : tracé 1→2→3 coins, Terminer actif à la 3e, barre 684–728 dans l'écran, pas de consigne (statut en haut), aire 0 | OUI | guide-390x844-p1-3touche.png |
Erreurs de page JS : 0 dans les 8 cadres.

### Constats
- L67R-1272-01 (S3, mineur, téléphone Expert) : après la 1re touche la consigne (texte « 2 · Touchez la carte pour poser chaque coin… ») descend sous la barre (y 522–618 à 390×844 ; 341–437 à 390×664) et se pose sur la zone de tracé : le 2e anneau (~135,605) est à moitié sous la boîte sombre et le repère jaune du centre disparait derrière (expert-390x844-p1-3touche.png, expert-390x664-p1-3touche.png ; p2-2touche.png). Le point est bien posé (statut « Coin 2 »), mais l'utilisateur ne le voit pas bien. Ce n'est PAS un bouton de la barre (clause respectée) ; à arbitrer par le propriétaire.
- Remarque instrument : dans ma mesure, seul un marqueur de carte (maplibregl-marker, 27×44) recoupe la consigne, aire 1134, ce n'est pas un bouton.

### À vérifier / non essayé
- WebKit/Safari iOS : non installable, non testé.
- « 3 points » prouvé par le statut, l'activation de Terminer (≥ 3 points) et les 3 anneaux vus sur capture ; je n'ai pas lu le nombre de sommets dans le modèle.
- Je n'ai cliqué ni Terminer, ni Accepter, ni aucun envoi.

Mutant ACAL890 c5 (joué dans un worktree, non committé) : un ralentissement au relâcher du glissé rend la spec rouge ; un ralentissement dans le pointermove reste vert (Event Timing ne rapporte pas les pointermove) : trou de la spec, non corrigé.
