# Relecture 2 : les 18 planches Stock (26/12/2026)

Relecteur neuf. Les 18 captures ont été regardées une par une, le texte des 18 sources lu et comparé aux parties A1 à A8 de
`../amelioration/A2-HARMONISATION.md`. État relu : sources et captures de 01:15 à 01:18 ; un nouveau rendu des `.dc.html` redonne les mêmes
images (17 à l'octet près, `TelRendre` à une nuance invisible près).

**Bilan : 1 S1, 6 S2, 16 S3.** Aucun chiffre faux trouvé. Les calculs affichés, les soldes, les restes au dépôt, les jours de semaine et
les durées (4, 14, 20, 21, 28, 33, 42 jours) tombent juste. Un seul bouton doré par planche (aucun sur Plus, voulu), avec le texte de A8.
Aucun prix au téléphone. Aucun texte chevauché, ni par mesure ni à l'œil.

Gravité : S1 = faux ou contradictoire ; S2 = gênant ; S3 = détail.

## Constats

| N° | Planche(s) | Gravité | Constat (texte exact vu) | Correction proposée |
|---|---|---|---|---|
| 1 | TelNumero | **S1** | « Reçu d'Atlas Solaire » : la planche est celle de Youssef, technicien (« Prendre celui-ci pour Villa Idrissi »). La table A4 dit que les techniciens ne voient « aucun fournisseur ». Le référentiel se contredit : sa partie B2 juge cette planche sans correction à faire. | Écrire « Reçu au dépôt », puis « jeudi 12 novembre · par Omar ». |
| 2 | Mouvements | S2 | « 3 prêts sur 5. Ici, on finit la liste. » mais aucune des 5 lignes ne dit si elle est prête, et le doré « Charger 5 articles » les prend toutes. Le gérant peut enregistrer l'onduleur et le câble sans savoir qu'ils ne sont pas prêts. La règle 4 dit que ce qui n'est pas prêt reste « à charger ». | Sous chaque nom, ajouter l'état de TelCharger : « Prêt » (coche verte) pour panneaux, rails, crochets ; « Pas encore » (cercle vide) pour onduleur et câble. Phrase : « 3 prêts sur 5. Charger 5 articles marque aussi l'onduleur et le câble comme chargés. » |
| 3 | TelAccueil | S2 | Pompe : « le bureau relance » se lit « c'est en cours ». Achats dit au même moment « pas encore relancée » et Main montre encore « Relancer ». | « En retard de 4 jours · au bureau de relancer ». |
| 4 | Achats | S2 | Les quantités 10, 5 et 6 ne sont expliquées nulle part. Les onduleurs et les batteries disent seulement « sous le seuil » ; la règle « deux fois le seuil » n'est écrite que sur Main et Produits. C'est pourtant ici que le gérant décide (règle 11). | Sous-titre : « 4 articles, 2 fournisseurs · on remonte à deux fois le seuil ». Lignes : « on vise 6, il en reste 1 » (Huawei), « on vise 8, il en reste 2 » (batterie), « on vise 8, il en manque 2 » (coffret). |
| 5 | Numero | S2 | Le doré « Préparer la demande au fabricant » est juste sous « Réclamation : aucune ». On ne comprend ni quelle demande, ni pourquoi c'est le geste principal d'un appareil sans problème. | « Signaler une panne au fabricant », et dessous (13) « Remplit la demande de garantie. Rien ne part tout seul. » Changer aussi A8. |
| 6 | TelCharger | S2 | Sous l'onduleur, « Autrement » ne dit pas ce qu'il fait, et « Scanner la série » est raccourci au point de ne plus parler d'un numéro. | « Scanner le numéro » et « Sans scanner ». |
| 7 | TelAccueilTech, TelProduit, TelNumero | S2 | Liens : pour Youssef, l'onglet « Accueil » (les 3 planches) et la flèche de retour (TelProduit, TelNumero) ouvrent `TelAccueil`, donc « Bonjour Omar ». Si la maquette est cliquable, le technicien devient magasinier. | Dans ces planches, faire pointer « Accueil » et la flèche vers `TelAccueilTech.dc.html` (option à ajouter au raccourci des onglets). |
| 8 | TelAccueil, TelAccueilTech, Fiche, Numero, Produits | S3 | Liens vers un autre exemple : « Pompe OSP » , « Riad Fassi » et « Votre demande : 1 coffret AC » ouvrent la planche de l'onduleur Huawei ; les numéros 0412 à 0416 de la Fiche ouvrent 0410 ; « Voir la réception » (12 novembre) et « Recevoir » (onduleur Huawei) ouvrent la livraison CF-0031 du 28 décembre, sans Huawei. | Retirer ces liens, ou prévenir le fondateur : « chaque écran montre un seul exemple ». |
| 9 | Demarrage | S3 | « lundi 2 novembre, 15:12 » alors que les autres planches sont au 28 décembre : voulu, mais rien ne l'explique. | Bandeau : « Étape 1 sur 4 · exemple du premier jour, lundi 2 novembre, 15:12 ». |
| 10 | Mouvements | S3 | Filtre « 7 derniers jours », mais la liste s'arrête à samedi 17:20 sans dire qu'elle continue. On peut croire que le chargement de l'Usine Atlas Plast manque. | En pied : « La liste continue en descendant » (Produits le fait déjà). |
| 11 | Mouvements | S3 | Ligne de 07:33 : le trait qui barre « −1 » se confond avec le signe moins, on voit un long tiret suivi de 1. | Ne pas barrer : « −1 » en gris, « Annulée à 07:35 » suffit. |
| 12 | Mouvements | S3 | « Dit par Hamza · Validé par Omar » et « Voir le bon » : « dit » est maladroit, et l'on ne sait pas quel bon. | « Déclaré par Hamza · validé par Omar » ; « Voir le bon de pose ». |
| 13 | Mouvements, Reception | S3 | « Commencé par Omar au téléphone », « commencée par Omar au téléphone à 08:52 » : se lit « pendant un appel ». | « commencé par Omar sur son téléphone » (« commencée » sur Reception). |
| 14 | Achats | S3 | Les montants de ligne (« 10 × 620 = 6 200 DH » et les 3 autres) n'ont pas « visible par vous seulement » ; la mention est seulement sur la ligne « Total » (règle 13). | Mettre une fois « prix visibles par vous seulement » dans l'en-tête de chaque carte. |
| 15 | Achats | S3 | Icônes sans mot : les quatre points reliés de « En route » et le bouton « … » de chaque ligne, qui cache « Pas cette fois » (règles 11 et 12). | Retirer les points, l'état est déjà écrit à côté. Remplacer « … » par « Autres choix » ou « Pas cette fois ». |
| 16 | Plus | S3 | « Accès pour un dépôt extérieur » : « Un lien, son solde seulement » est obscur, et « Réservé » ne dit pas à qui. | « Il voit seulement ses quantités, par un lien » ; badge « Gérant seulement ». |
| 17 | Reception | S3 | « JK-EXEMPLE-01 » dans le champ du numéro : on dirait un texte provisoire oublié. | Un numéro de même allure que les autres, par exemple « JK710-2612-0031 », à changer aussi dans A6. |
| 18 | Fiche, Demarrage, TelAccueil | S3 | « Ctrl K » (Fiche seulement) et « stock-depot.xlsx » : jargon. « commande ou non » (tuile Recevoir) : obscur. | Retirer « Ctrl K » ; « stock-depot, tableur » ; « avec ou sans commande » sur deux lignes, ou « livraison ». |
| 19 | TelNumero | S3 | « Rien ne bloque la pose de mardi 29. » : promesse trop large, le changement de numéro ne garantit que l'onduleur ; 2 articles sur 5 ne sont pas encore prêts. | « La pose de mardi 29 ne change pas. » |
| 20 | Produits | S3 | Colonne « Où » : tantôt l'allée seule (« allée B »), tantôt le lieu sans l'allée (« 600 m au dépôt »). Pour le câble, les panneaux, les rails et les connecteurs, on ne voit pas où aller. | « 600 m, allée C » puis « 40 m en camionnette » ; de même A1, A2 et C pour les trois autres. |
| 21 | TelReception, TelComptage | S3 | État d'envoi dessiné autrement : coche au lieu du nuage sur TelReception ; « Tout est envoyé · 08:39 » sans « chiffres de » sur TelComptage. | Même nuage et même phrase que les six autres : « Tout est envoyé · chiffres de … ». |
| 22 | Les 10 planches de bureau | S3 | Règle 12, mesurée : 5 tailles de texte sur Mouvements, Inventaire et Plus, mais 6 sur Main, Produits, Fiche et Numero, 7 sur Achats, Reception et Demarrage. Le texte d'aide de la recherche est à 4,2 pour 1 (4,5 demandé), les flèches « → » de Reception à 2,8. | Titre du bandeau à une taille déjà utilisée ; aide de la recherche en `#656b8c` ; flèches en `#656b8c`. |
| 23 | Fiche, Produits, Inventaire, TelProduit, TelReception | S3 | Cibles sous la règle 12 (44 au bureau, 48 au téléphone) : recherche, « Autres actions » et lignes de numéros de la Fiche à 40, « Régler » à 36 ; titres de colonnes à 40 (Produits) et 36 (Inventaire) ; « Demander au bureau » à 44 (TelProduit) ; champs « 70 » et « 2 » à 40 × 36 (TelReception). | Monter à 44 et 48 ; donner à la Fiche le même bandeau que les autres. |

## Verdict par planche
« À CORRIGER » = au moins un S1 ou un S2. « PRÊTE » = aucun, ou des S3 seulement.

| Planche | Verdict | Constats |
|---|---|---|
| Main | PRÊTE | 22 |
| Produits | PRÊTE | 8, 20, 22, 23 |
| Fiche | PRÊTE | 8, 18, 22, 23 |
| Achats | **À CORRIGER** | 4 ; 14, 15, 22 |
| Reception | PRÊTE | 13, 17, 22 |
| Mouvements | **À CORRIGER** | 2 ; 10, 11, 12, 13, 22 |
| Inventaire | PRÊTE | 22, 23 |
| Numero | **À CORRIGER** | 5 ; 8, 22 |
| Demarrage | PRÊTE | 9, 18, 22 |
| Plus | PRÊTE | 16, 22 |
| TelAccueil | **À CORRIGER** | 3 ; 8, 18 |
| TelAccueilTech | **À CORRIGER** | 7 (lien seulement) ; 8 |
| TelProduit | **À CORRIGER** | 7 (liens seulement) ; 23 |
| TelCharger | **À CORRIGER** | 6 |
| TelRendre | PRÊTE | aucun |
| TelReception | PRÊTE | 21, 23 |
| TelComptage | PRÊTE | 21 |
| TelNumero | **À CORRIGER** | 1, 7 ; 19 |

## À trancher
- A4 dit aussi « aucune livraison » pour les techniciens, or TelProduit (Youssef) montre « En route 0 » et « Prochain arrivage : rien de prévu ».
  C'est utile et sans fournisseur : préciser A4 plutôt que changer la planche.

## Non vérifié
- Le comportement après un clic, les états « à dessiner plus tard » et les vrais écrans de l'ERP. « Rien n'a été supprimé » (Plus) n'a été
  comparé qu'au tableau du plan, pas au logiciel.

## Facultatif
- La réponse « laisser passer, à vérifier » n'est montrée sur aucune planche : seule Main dit « Aucun chargement ni sortie à vérifier. »
- Karim pose à Marrakech mardi et à Fès mercredi : le fondateur peut trouver le trajet peu réaliste.
- Numero répète le même numéro quatre fois et montre deux champs de recherche.
- Main dit deux fois la même chose sur deux lignes : « Déjà chargé » et « Chargé », « il manque 1 coffret AC » et « Il en manque 1 ».
