# Brief par écran — BROUILLON 0 (26/12/2026)

> Ce brief a servi au brouillon 0 (`brouillon-0/`). La maquette suit les plans version 2 :
> `../amelioration/A2-DECISIONS.md` et `../amelioration/A2-ecrans-*.md`.

À lire après `BRIEF-MAQUETTES.md`. Chaque lane ne dessine QUE les écrans de sa mission.

## Méthode commune
1. Lire en entier `BRIEF-MAQUETTES.md`, `sources/Main.html` (référence de finition, à égaler), l'en-tête de `construire.py`,
   regarder `captures/Main.png`, lire `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md` (jetons). Pour un écran de
   téléphone, lire aussi `docs/audits/l5-chantiers/maquettes/TelJournee.dc.html` (référence de finition téléphone).
2. Écrire `sources/<Nom>.html`, puis depuis ce dossier `python3 construire.py <Nom> && node capturer.cjs <Nom>`.
3. REGARDER `captures/<Nom>.png` avec l'outil Read et corriger. Trois passes de regard au moins par écran. But :
   `dehors: []`, `petits: []`, `dores: 1`, `cibles: []` au téléphone si possible, aucun texte coupé ni chevauché, rien de
   vide ni de tassé. (`coupe` peut lister de grands chiffres en `line-height: 1` qui dépassent de 2 px : sans importance ;
   tout autre cas se corrige.) Additionner les hauteurs : tout tient dans le cadre.
4. Tous les calculs affichés sont justes et cohérents avec les données du brief. Beauté d'abord : c'est ce que le
   fondateur jugera.

Bureau : 1440 x 900, `[[bandeau:…]]` + `[[rail:…]]`. Téléphone : 390 x 844, première ligne `<!-- titre | 390 | 844 -->`, ni
bandeau ni rail, `[[onglets:…]]` en bas, texte 13 px au moins, cibles 48 px au moins, action principale 56 px au-dessus
des onglets, thème clair, AUCUN prix.

## Produits (bureau, rail « Produits »)
`[[bandeau:Produits|64 articles suivis|Nouvel article]]`. Une rangée de filtres en pastilles : Tous 64 (actif, bleu nuit),
À commander 4, Bas mais en route 3, Promis à un chantier, Sans mouvement depuis 6 mois ; à droite un menu « Famille »,
une bascule de densité « Confortable / Compacte », un bouton « Exporter ». Puis UN tableau dense et aligné, 12 lignes
(les 12 articles du brief, ceux à commander d'abord) : dessin 44 px, nom + référence, Où (allée ou camionnette),
En stock, Promis, Disponible (le chiffre fort, en Archivo), En route (avec la date), une petite barre « disponible par
rapport au seuil », l'état en un mot coloré avec une forme. Chiffres alignés à droite, unités en gris. Une ligne est
sélectionnée (Onduleur Huawei 6 kW) et un panneau latéral droit de 380 px montre son résumé : grand dessin,
1 disponible, le calcul « 5 en stock − 4 promis = 1 disponible », pour qui (les 4 chantiers du brief avec dates),
boutons gris « Entrée », « Sortie », « Transférer », lien « Ouvrir la fiche ». Seul bouton doré : « Commander 5 » dans ce
panneau. Pied du tableau : « 12 sur 64 affichés ».

## Fiche (bureau, rail « Produits »)
Fiche de l'Onduleur réseau Huawei 6 kW. `[[bandeau:Onduleur réseau Huawei 6 kW|OND-HW-6K · Onduleurs · garantie 10 ans|Nouveau mouvement]]`.
À gauche (≈ 420 px) : grande carte avec le dessin en 160 px, les quatre chiffres (En stock 5, Promis 4, Disponible 1 en
très grand, En route 0), la phrase du calcul, seuil 3 avec petite barre, « Où : Allée B, dépôt : 5 », fournisseur
habituel Atlas Solaire (livre en 5 jours), prix d'achat moyen 7 850 DH avec la mention « visible par vous seulement ».
Bouton doré « Commander 5 chez Atlas Solaire ». Au centre : « Promis à » (4 chantiers avec date, équipe, et un lien
discret « Libérer » par ligne), puis « Numéros de série en stock » (5 lignes : HW6K-2611-0412 à -0416, reçus le
12 novembre, garantie jusqu'en 2036 ; un est marqué « réservé Villa Idrissi »). À droite (≈ 400 px) : « Historique »,
une frise de 7 mouvements du plus récent au plus ancien : sens (entrée, sortie, retour, transfert, correction),
quantité signée, chantier ou fournisseur, par qui, stock après ; « Annuler » sur le plus récent seulement ; en bas
« Tout l'historique ». Les soldes de la frise sont arithmétiquement justes et finissent à 5.

## Achats (bureau, rail « Achats »)
`[[bandeau:Achats|2 commandes à préparer · 3 en route|Nouvelle commande]]`. Trois colonnes.
Gauche (≈ 560 px) « À commander » : deux cartes, une par fournisseur (Électro Casa, Atlas Solaire), chacune avec ses
lignes (dessin, article, et POURQUOI en clair : « 1 disponible, seuil 3, 4 promis, 0 en route »), la quantité proposée
dans un champ avec − et + (10, 500 m ; 5, 6), le total de la commande en DH. La carte Électro Casa porte le SEUL bouton
doré : « Créer et envoyer la commande », à côté d'un bouton gris « Garder en brouillon ». La carte Atlas Solaire a un
bouton bleu nuit « Préparer la commande ». Sous chaque carte une ligne grise : « Envoi par courriel et WhatsApp au
fournisseur ».
Centre « En route » : les 3 commandes du brief, en cartes, avec une frise à 4 points (Brouillon · Envoyée · Confirmée par
le fournisseur · Reçue), le point courant en bleu nuit, la date attendue, le retard en brique pour CF-0028 avec un
bouton gris « Relancer », et « Recevoir » pour CF-0031.
Droite (≈ 320 px) « Fournisseurs » : 4 lignes (nom, ce qu'il livre, délai constaté, livraisons à l'heure en mots et
petite barre : Atlas Solaire 9 sur 10, Électro Casa 10 sur 10, Métal Toiture 7 sur 10, Pompes du Sud 4 sur 10) puis
« Factures à payer cette semaine : 2, 48 300 DH » avec un lien.

## Reception (bureau, rail « Achats »)
`[[bandeau:Recevoir la livraison|Commande CF-0031 · Atlas Solaire · attendue aujourd'hui|]]` (sans bouton).
Colonne principale : un bouton gris « Tout est arrivé comme commandé » (raccourci), puis un tableau de 2 lignes hautes
(72 px au moins). Panneaux : dessin 56 px, « Commandé 72 », champ « Reçu en bon état » avec − et + (70), champ « Abîmé ou
refusé » (2, en brique, bouton « Photo », « 2 photos jointes »), « Reste à recevoir 0 ». Onduleurs Deye : commandé 2,
reçu 1, abîmé 0, reste 1, et une zone « Numéros de série » : 1 scanné sur 1 (DY12K-2612-0087), bouton gris « Scanner »,
lien « Saisir à la main ». Sous le tableau, le contrôle visible : « 72 commandés = 70 reçus + 2 abîmés + 0 à recevoir » et
« 2 commandés = 1 reçu + 1 à recevoir ».
Colonne droite (≈ 400 px) « Ce que cela change » : Panneaux 148 → 218 en stock, 52 → 122 disponibles ; Onduleurs Deye
3 → 4 en stock ; où ranger (Allée A1, Allée B) ; « La commande reste ouverte : 1 onduleur encore attendu » ; « Les
2 panneaux abîmés partent en réclamation chez Atlas Solaire » ; « Étiquettes : 71 à imprimer » (bouton gris) ; « Prix du
bon : inchangé ». En bas à droite le SEUL bouton doré : « Valider la réception ».

## Mouvements (bureau, rail « Mouvements »)
`[[bandeau:Mouvements|Lundi 28 décembre · 9 mouvements aujourd'hui|Nouveau mouvement]]`.
Gauche (≈ 800 px), le journal : pastilles (Tout actif, Entrées, Sorties, Retours, Transferts, Corrections), puis les
mouvements groupés par jour (« Aujourd'hui », « Samedi 26 ») ; par ligne : heure, icône de sens + mot, dessin 40 px +
article, quantité signée en Archivo (vert pour +, bleu nuit pour −, jamais la couleur seule), d'où vers où (« Dépôt →
Camionnette Hamza », « Atlas Solaire → Dépôt », « Dépôt → Villa Idrissi »), par qui, « reste 136 ». Les sorties d'un même
bon sont regroupées sous un en-tête « Sortie pour Hôtel Al Kasbah · 2 articles · Omar » avec les liens « Bon de sortie »
et « Annuler ». 9 à 10 lignes.
Droite (≈ 480 px), un panneau « Nouvelle sortie » ouvert et rempli : segments Entrée · Sortie · Transfert (« Sortie »
actif) ; « Pour » : Villa Idrissi, Mohammedia (Équipe Youssef, mardi 29) ; la liste proposée depuis le besoin du
chantier, 5 lignes avec − / quantité / + (10 panneaux, 1 onduleur, 8 rails, 24 crochets, 60 m de câble), chacune avec
« il en restera … » en gris ; « Ajouter un article » (champ + bouton Scanner) ; UN SEUL motif pour tout le bon (« Pose du
chantier ») ; le SEUL bouton doré « Valider la sortie · 5 articles » ; dessous : « Un bon de sortie sera créé. Une erreur
s'annule en un geste. »

## Inventaire (bureau, rail « Inventaire »)
`[[bandeau:Inventaire|Comptage en cours : Allée B, onduleurs et coffrets|Nouveau comptage]]`.
En haut une bande de progression : « 9 comptés sur 12 », barre, « 3 pas encore comptés », « 2 écarts », compté par Omar,
commencé à 08:05. Zone principale (≈ 900 px) : tableau de 12 lignes compactes : dessin 40 px, article, emplacement
(B1, B2…), « Attendu » (un interrupteur « Cacher les quantités attendues pendant le comptage » au-dessus, ici éteint),
« Compté » (champ), écart (0 en gris, −1 en brique « il en manque 1 », +1 en ambre « 1 de plus »), état : Compté (coche
verte) ou Pas encore (pastille grise creuse, champ vide). Les 2 écarts du brief et 3 lignes « pas encore ». Articles de
l'allée B du brief, complétés par des voisins plausibles (disjoncteur, parafoudre, sectionneur, compteur d'énergie)
pour arriver à 12. Sous le tableau, discret : « Comptages précédents : Allée A1, 14 décembre, 1 écart · Camionnette
Hamza, 7 décembre, aucun écart ».
Colonne droite (≈ 400 px) « Avant de valider » : les 2 écarts avec, pour chacun, un motif à choisir (Casse, Perte ou vol,
Erreur de saisie, Trouvé) et « Recompter » ; l'encadré important « Les 3 articles pas encore comptés ne changent pas.
Rien n'est remis à zéro. » ; « Valeur des écarts : −1 240 DH » ; « Les sorties faites pendant le comptage sont prises en
compte ». SEUL bouton doré : « Appliquer les 2 écarts » ; bouton gris « Continuer plus tard ».

## TelAccueil (téléphone, le magasinier Omar le matin)
En-tête « Bonjour Omar », « Lundi 28 décembre · Dépôt de Casablanca », pastille « Tout est envoyé » (verte, coche). Un grand
champ « Chercher un article » avec bouton Scanner. QUATRE grandes tuiles 2 x 2 (≈ 171 x 104), icône + mot + compteur :
« Sortir » (1 à préparer), « Recevoir » (1 livraison aujourd'hui), « Rendre » (1 retour), « Compter » (9 sur 12). Puis « À
faire maintenant » : une carte bleu nuit pour la sortie de la Villa Idrissi (Équipe Youssef, mardi 29, 5 articles,
« Tout est là », rangée de 5 dessins), puis deux lignes blanches : « Livraison Atlas Solaire · 72 panneaux, 2 onduleurs ·
aujourd'hui » et « Retour de l'Équipe Hamza · 6 rails, 40 m de câble ». SEUL bouton doré : « Préparer la sortie ».
`[[onglets:Accueil]]`.

## TelProduit (téléphone, « est-ce qu'on l'a ? », pour la commerciale ou le technicien)
Barre haute : retour et champ de recherche rempli « onduleur huawei ». Une grande carte : dessin 120 px, nom, référence,
puis LA réponse en très grand : « 1 disponible » (Archivo 56 px) ; dessous trois petits chiffres étiquetés (En stock 5 ·
Promis 4 · En route 0) ; « Les 4 autres sont promis à des chantiers ». Puis « Où » : Allée B, dépôt de Casablanca : 5 ;
Camionnette Hamza : 0. Puis « Promis à » : 4 lignes courtes (chantier + date). Puis « Prochain arrivage : aucune
commande en cours », en ambre, avec le mot « À commander ». Deux boutons gris côte à côte « Sortir » et « Transférer »,
et le SEUL bouton doré en bas : « Réserver pour un chantier ». `[[onglets:Chercher]]`.

## TelSortie (téléphone, sortir pour un chantier, une seule validation)
Barre haute : retour, « Sortie pour », « Villa Idrissi, Mohammedia », « Équipe Youssef · mardi 29 ». Une ligne d'aide :
« La liste vient du chantier. Touchez pour corriger. » Puis 5 lignes hautes (≈ 76 px) : dessin 48 px, article, « il en
restera 126 » en gris, à droite − quantité + (cibles 44 px) ; 3 lignes cochées « prêt » (coche verte), 2 pas encore ;
l'onduleur porte « Série : scanner ou choisir » (lien). Sous la liste : un bouton gris « Ajouter un article » (icône
Scanner) et « Chercher par nom ». Pied fixe au-dessus des onglets : « 5 articles · 3 prêts » et le SEUL bouton doré
« Valider la sortie » (56 px) ; dessous : « Sans réseau, la sortie part dès qu'il revient. » `[[onglets:Mes sorties]]`.

## TelReception (téléphone, le magasinier reçoit le camion d'Atlas Solaire)
Barre haute : retour, « Livraison Atlas Solaire », « Commande CF-0031 · attendue aujourd'hui ». En tête un bouton gris
pleine largeur « Tout est arrivé comme commandé ». Deux cartes blanches. Carte 1 : dessin panneau 56 px, « Panneau Jinko
Tiger Neo 710 Wc », « Commandé 72 », deux sélecteurs étiquetés côte à côte « En bon état » − 70 + et « Abîmé » − 2 +
(le second en brique), « 2 photos jointes » avec bouton « Photo », et la phrase de contrôle « 70 + 2 = 72, rien ne reste
à recevoir » en vert avec coche. Carte 2 : Onduleur hybride Deye 12 kW, « Commandé 2 », « En bon état » 1, « Abîmé » 0,
« 1 reste à recevoir, la commande reste ouverte » en ambre ; « Numéro de série : DY12K-2612-0087 » avec coche et le lien
« Scanner un autre ». Sous les cartes : « À ranger : panneaux Allée A1 · onduleur Allée B ». Pied fixe : SEUL bouton
doré « Valider la réception » (56 px), dessous « Sans réseau, la réception part dès qu'il revient. » `[[onglets:Accueil]]`.

## TelComptage (téléphone, compter une allée d'une main)
Barre haute : retour, « Comptage », « Allée B, onduleurs et coffrets », barre de progression « 9 sur 12 ». L'article en
cours dans une grande carte : dessin 96 px, « Coffret DC 2 entrées », « Emplacement B3 », puis un GRAND sélecteur : bouton
− (64 px), le chiffre compté en Archivo 64 px (« 8 »), bouton + (64 px), lien « Saisir au clavier ». Dessous un bandeau
ambre : « Le système en attendait 9. Recomptez, ou gardez 8. » avec deux boutons gris « Recompter » et « Garder 8 ». Puis
« Ensuite » : 3 lignes compactes des articles pas encore comptés (pastille creuse, dessin 40 px, nom, emplacement) et
une ligne repliée « 9 déjà comptés, 2 écarts » avec chevron. Un bouton gris « Scanner une étiquette » et un lien « Article
introuvable sur l'étagère ». Pied fixe : petit bouton gris « Finir plus tard » à gauche, SEUL bouton doré « Article
suivant » (56 px) ; dessous « Ce qui n'est pas compté ne change pas. » `[[onglets:Accueil]]`.
