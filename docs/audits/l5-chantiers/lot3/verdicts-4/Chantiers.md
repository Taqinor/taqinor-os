# Tous les chantiers (`/chantiers`) — verdict du tour 4

Relecteur neuf, 24/12/2026, pile locale (tête 5f8ff3793f), 1440×900. Profils : demo_admin, rev_responsable, rev_directeur,
rev_commercial. Captures : `lot3/preuve-4/Chantiers-*.png`. Jugement écrit AVANT la lecture du verdict 3.

## Verdict : PROCHE

La forme est celle de la maquette : rejouée dans la même page, aucun écart de boîte au-dessus de 2 px hors données
(en-tête, rail, titre, pastilles, vues, 7 colonnes, cartes, pied). Trois défauts d'usage majeurs empêchent FIDÈLE.

## Ce qui sépare de FIDÈLE

### Majeurs

| Id | Constat | Preuve | Fermable |
|---|---|---|---|
| C4-1 | **Un chantier en retard est montré vert.** Hôtel Al Kasbah : fin de pose prévue le 22/12, on est le 24/12, étape « En cours ». Carte verte « Pose en cours, suite dim. 27 déc. », pastille « En retard 0 », filtre « En retard » vide, fiche verte, Aujourd'hui « 0 en retard ». Attendu (D-CHL5-6 confirmée par Reda, maquette, semis « retard 2 jours ») : « En retard de 2 jours, reprise dim. 27 » en rouge, pastille à 1. Le retard disparaît parce que des journées suivantes sont posées | `-reel.png`, `-filtre-Enretard.png`, `-fiche-72.png`, `-aujourdhui.png` ; API : `date_pose_fin_prevue` 2026-12-22, `en_retard: false` | par le code (serveur) |
| C4-2 | **Le saut d'étapes du Directeur est une impasse.** Glisser Villa El Amrani de « Signé » à « En cours » : le dialogue s'ouvre SANS champ de motif, « Passer outre » est cliqué, puis « Saut d'étapes refusé : écrivez le motif de ce passe-outre ». Aucun endroit où l'écrire. Le droit donné par D-CHL5-21 ne s'exerce donc pas ici | `-passeoutre-saut.png`, `-passeoutre-saut-suite.png` ; premier essai 409, puis après « Passer outre » 409 `motif_requis: motif_passe_outre` | par le code (dialogue commun) |
| C4-3 | **Le Commercial arrive sur une page nue, sans sortie.** Ni rail, ni en-tête, ni menu de l'ERP : 0 lien, 0 bouton. Titre « Chantiers 0 » collé au bord (0 px en haut et à gauche), contenu calé à gauche sur 1 200 px. Rejoué, même résultat après attente | `-commercial-chantiers.png` | par le code (en-tête et retour). Si un rail doit revenir, ses entrées demandent une décision de Reda : que voit le Commercial ? |

### Moyens

| Id | Constat | Preuve | Fermable |
|---|---|---|---|
| C4-4 | **« À l'heure » en vert pendant que la fiche charge**, pour tout chantier, même rouge sur sa carte. Durée depuis le clic sur la carte : Omar Tazi 1,7 s, Ferme Aït Lahcen 0,9 s, Riad Fassi 7,2 s (pile partagée, donc plus lente). Ensuite l'état est juste. Attendu : rien, ou l'état de la carte | `-transitoire-RiadFassi.png`, `-transitoire-OmarTazi.png` | par le code (bandeau de la fiche) |
| C4-5 | **Dialogue « Passer outre » pénible à lire** : un seul bloc de 9 lignes, la trace dite deux fois (« historique du chantier », puis « journal d'activité »), et le conseil destiné à l'équipe (« Créez le bon… ») mêlé à la question. Titre collé au bord : 0 px en haut contre 20 px sur les autres côtés. La hauteur va (290 px, rien ne défile, boutons visibles) | `-refus-rev_directeur.png` | par le code (dialogue commun, textes serveur) |
| C4-6 | **La réserve ouverte de l'École Al Manar n'est pas dite** : la carte dit « Livraison du matériel à encaisser », la maquette « 1 réserve ouverte ». La réserve existe (fil de la fiche : « Joint d'étanchéité… ») et ni la carte ni l'en-tête de la fiche ne la montrent | `-reel.png`, `-fiche-77.png` | par le code (serveur), après une décision de Reda : la réserve passe-t-elle avant l'argent ? |

### Forme

| Id | Constat | Fermable |
|---|---|---|
| C4-7 | Texte de la recherche : « Client, ville ou référence » ici, « Client, ville, référence ou numéro de série » dans la maquette ET sur Aujourd'hui. Deux promesses pour le même champ | par le code (servir la recherche par numéro de série), sinon décision de Reda |
| C4-8 | Lien « Tableau complet » au pied, absent de la maquette. Seul accès à l'ancien tableau, à l'export Excel et au calendrier | demande une décision de Reda : le garder à cet endroit ? |
| C4-9 | « Professionnel » au lieu de « Commerce » ou « Industrie » ; pompage en kWc au lieu de CV | décision de Reda : ajouter ces deux données au chantier ? À part, la fiche emploie d'autres mots que la carte (« Industriel / Commercial », « Agricole (pompage) » contre « Professionnel », « Pompage agricole ») : par le code |
| C4-10 | Après un glisser accepté, relevé à 1,5 s : la carte n'a plus d'état et dit « Matériel à renseigner », les totaux des colonnes sont encore les anciens. Juste au relevé de 10 s (`-passeoutre-accepte.png`) | par le code |

## Points rejoués exprès

| Point | Résultat |
|---|---|
| Fait de carte tronqué | bon : 0 carte coupée sur 13 ; Riad Fassi tient en 3 lignes entières |
| Largeur du contenu dans sa colonne | bon : cartes de 177 px dans des colonnes de 193 px, comme la maquette |
| Refus au Responsable (78 vers « Matériel commandé ») | bon : un seul bandeau, « Fermer » visible et cliquable, il ferme. Étape inchangée. Saut vers « En cours » : une phrase, aucune requête |
| « Passer outre » du Directeur, un pas | marche : 78 passe, « Annuler » proposé, retour à « Signé » accepté. Pas de champ de motif, non exigé pour un pas. Voir C4-5 ; pour un saut, C4-2 |
| Recherche sans accents | bon : fes, temara, ecole, KENITRA, ait lahcen trouvent le bon chantier |
| Le Commercial voit rail et en-tête | **non** : C4-3 |
| Omar Tazi, carte et fiche | bon une fois la fiche chargée : même phrase, même rouge. Les 13 fiches relues disent l'état de leur carte. Voir C4-4 pendant le chargement |
| « Matériel manquant » | bon : pastille 1, liste 1 (Riad Fassi), pastille du rail 1 |
| Retard et client sans nouvelle | **non constatable** : aucun retard n'est déclaré (C4-1) et aucun client n'atteint 7 jours, le semis datant du jour même |

## À ne pas casser

La forme des colonnes et des cartes ; les phrases courtes des cartes ; le refus dit une seule fois ; Ctrl K ; la recherche sans
accents ; « N affichés sur 13 » et « dus sur l'étape » sous filtre ; la phrase quand rien ne correspond ; les vues Liste et Carte ;
« Clôturé » qui se déplie ; « Annuler » après un déplacement. Aucune erreur console en dehors des refus attendus.

## Pas essayé

- Un vrai saut d'étapes abouti (impossible, C4-2) et ses effets.
- Déposer une carte au clavier dans une autre colonne (saisie et Échap essayés : bons), mode sombre, téléphone, autres largeurs.
- Recherche par un vrai numéro de série (seul « sn- » essayé : rien).
- Le tableau du Commercial avec des chantiers : la liste de ce compte est vide.
- La règle derrière « Mes chantiers » (8 affichés sur 13 pour demo_admin) : filtre vu, contenu non vérifié.

## Données changées

Villa El Amrani (78) : deux allers-retours « Signé » / « Matériel commandé » par rev_directeur ; remise à « Signé », même carte et
mêmes totaux qu'avant (82 320 et 117 000 DH). Restent les lignes d'historique et de journal de ces passages. L'écran a aussi
envoyé seul 3 signalements automatiques de problème (`reporting/problemes-client`). Rien d'autre.

## Sort des points du tour 3 (lu après avoir écrit ce qui précède)

| Tour 3 | Sort | Preuve au tour 4 |
|---|---|---|
| A1 Riad Fassi, phrase coupée | RÉGLÉ | « 2 articles manquent, acompte non reçu, pose sam. 26 déc. » entier ; `-reel.png` |
| A2 défilement parasite de 12 px | RÉGLÉ | à 900, 800 et 768 px de haut, aucune zone ne déborde ; le titre reste à y = 97 après la molette |
| A3 refus en double au Responsable | RÉGLÉ | un seul bandeau, « Fermer » dégagé ; `-refus-rev_responsable.png` |
| A4 « Passer outre » se répète | NON FAIT | toujours un bloc de 9 lignes, trace dite deux fois, titre collé (C4-5) |
| A5 la recherche exige l'accent | RÉGLÉ | fes, temara, ecole, KENITRA ; `-recherche-fes.png` |
| A6 Réceptionné sans pastille d'équipe | RÉGLÉ | cercle pointillé sur École Al Manar et Villa Tazi |
| A7 « Tableau complet » | NON FAIT | toujours là ; décision de Reda (C4-8) |
| A8 libellés | PARTIEL | « Pompage agricole » et « Matériel complet » corrigés ; « Professionnel » reste (C4-9) |
| A9 lecteur d'écran | RÉGLÉ | « Carte Villa El Amrani au-dessus de la colonne Signé. », Échap : « … annulé. » ; plus de description « draggable » sur les cartes |
| B1 Kasbah pas en retard | NON FAIT | le tour 3 le classait en donnée du jeu. Je le reclasse en défaut du produit : la fin prévue servie est bien le 22/12 (C4-1) |
| B2 comptes et noms | données du jeu | inchangé, ne compte pas |
| B3 Omar Tazi sans type ni puissance | données du jeu | inchangé, ne compte pas |
| B4 montants là où la maquette a une phrase | conforme | échéances dues (D-CHL5-23) |
| B5 Villa Idrissi, pose du jour sans équipe | RÉGLÉ | « Matériel complet, date de pose à fixer » |
| C1 numéro de série dans la recherche | NON FAIT | C4-7 |
| C2 pompage en CV | NON FAIT | C4-9 |
| C3 « Crochets 3 demandés » | non revérifié | aucune carte ne porte de demande de terrain ; je n'ai pas cherché si une demande réelle existe |
| C4 réserve de l'École Al Manar | NON FAIT | C4-6 |
| D1 « Nouveau chantier » | décision tenue | D-CHL5-12 |
| D2 carte rouge, fiche « À l'heure » verte | PARTIEL | la fiche reprend la phrase et la couleur de la carte, mais montre encore « À l'heure » vert pendant son chargement (C4-4) |
| D3 pose du jour sans équipe en ambre | sans objet | le cas n'existe plus dans le jeu |
| H1 Commercial sans rail ni en-tête | NON FAIT | C4-3 |
| H2 fiche d'École Al Manar réceptionnée, « Prêt à poser ? 3 sur 4 », « équipe à choisir » | NON FAIT | même texte relu dans la fiche 77 ; à traiter avec l'écran Fiche |

Total : 7 réglés, 2 partiels, 8 non faits, 6 hors compte (données, décisions, conforme, non revérifié). Aucune régression prouvée.
C4-2 (saut d'étapes) et C4-10 ne figuraient pas au tour 3 : passe-outre annulé alors, jamais confirmé.
