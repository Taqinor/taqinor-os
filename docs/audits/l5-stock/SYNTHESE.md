# Logiciels de stock : ce que les utilisateurs aiment et détestent (26/12/2026)

## À lire avant tout

- **Tous les points viennent de résumés de moteur de recherche. Aucune page n'a été ouverte** (l'outil de lecture des
  pages était bloqué). Un point veut donc dire « ce que le résumé d'un résultat dit ». Ce n'est pas une citation
  vérifiée. Les auteurs, les dates et les rôles sont souvent inconnus.
- **Aucun témoignage marocain, aucun témoignage d'installateur solaire.** Sur le solaire, il n'y a que des pages
  d'éditeurs (les vendeurs de logiciels) et des articles.
- **Aucun témoignage clair, de première main, du type « nous sommes partis puis revenus ».** Un seul point s'en
  approche, et son résumé est ambigu (R17-48).

## Combien de points

Comptés par commande, ligne par ligne, dans les tableaux des 17 fichiers du dossier `recherche/`. La dernière
colonne compte les points que je repère comme ne venant pas d'un utilisateur (éditeur, mode d'emploi, article,
guide). Le marquage n'est pas le même d'un fichier à l'autre : un zéro ne prouve pas qu'il n'y en a aucun.

| Fichier | Sujet | Points | Dont repérés « pas un utilisateur » |
|---|---|---|---|
| R1 | outils de stock simples | 124 | 0 |
| R2 | gros logiciels de gestion | 118 | 0 |
| R3 | terrain et outillage | 99 | 0 |
| R4 | forums de métier, camionnettes | 87 | 8 |
| R5 | forums officiels de logiciels | 67 | 2 |
| R6 | Zoho et QuickBooks | 80 | 2 |
| R7 | Shopify et Hacker News | 79 | 3 |
| R8 | francophones et Maroc | 60 | 8 |
| R9 | beauté | 103 | 1 |
| R10 | scanner, compter, entrer, sortir | 85 | 6 |
| R11 | achats et réapprovisionnement | 104 | 1 |
| R12 | solaire et bâtiment | 87 | 24 |
| R13 | beauté, second tour | 108 | 29 |
| R14 | téléphone, second tour | 106 | 47 |
| R15 | accueil et mots de quantité | 90 | 50 |
| R16 | le métier, en plusieurs langues | 92 | 33 |
| R17 | pourquoi on part ou on reste | 102 | 12 |
| **Total** | | **1 591** | **226** |

## Comment lire les nombres

- « R11-80 » veut dire : point numéro 80 du fichier R11.
- « Appui : 61 » veut dire : 61 points, hors ceux repérés « pas un utilisateur », vont dans ce sens.
- J'ai regroupé ces points à la main, après recherche par mots-clés. C'est un jugement, pas une mesure exacte.
- 966 des 1 591 points entrent dans au moins un constat. Les autres (assistance, connexions avec d'autres logiciels,
  prix, remarques isolées) ne sont pas classés.
- Un point peut compter pour plusieurs constats. Un même reproche peut aussi figurer dans deux fichiers.
- Un point peut résumer plusieurs avis, ou un seul. Ce n'est pas un vote, ni un pourcentage d'utilisateurs.
- Le classement dépend aussi de ce qui a été cherché : par exemple, un fichier entier portait sur les achats.
- « Chez nous » s'appuie seulement sur l'inventaire `inventaire/I3-parcours-et-decisions.md`, lu sur le code, sans
  rien essayer à l'écran. « Non vérifié » ne veut pas dire « absent ».

---

## 1. Ce qui ressort

### Fonctions (ce que le logiciel sait faire)

**F1. Savoir quoi recommander, avec un seuil auquel on croit, sinon les alertes sont ignorées.**
Appui : 61 (R11 24, R6 10, R1 8, R4 8, R2 3, R12 3, R8 2, R7 1, R14 1, R17 1).
Exemples : suggestions automatiques aimées (R11-1) ; seuil oubliant les quantités promises aux clients (R11-101) ;
seuil auquel personne ne croit, alertes ignorées (R11-80).
Chez nous : la page « Matériel » calcule le manque par chantier et prépare des commandes fournisseur en brouillon.
Seuils d'alerte par article : non vérifié.

**F2. Compter le stock sans tout arrêter : par emplacement, recomptage ciblé, reprise d'un comptage interrompu.**
Appui : 44 (R10 12, R6 10, R7 7, R1 4, R8 3, R15 3, R17 2, R2 1, R4 1, R12 1).
Exemples : pas de saisie en masse (R10-45) ; recompter les seules lignes refusées (R6-1) ; voir les articles
oubliés après un comptage (R7-32).
Chez nous : comptage tournant et comptage d'entrepôt existent ; l'écart se calcule au moment de la saisie ; clore un
comptage d'entrepôt demande un droit d'administrateur. La facilité du geste n'a jamais été mesurée.

**F3. Un chiffre faux ou inexpliqué détruit la confiance : il faut pouvoir voir d'où il vient.**
Appui : 42 (R17 10, R16 8, R2 7, R5 6, R10 3, R14 3, R6 2, R11 2, R8 1).
Exemples : opérations en double, stock négatif (R2-24) ; saisie antidatée non reprise (R5-52) ; rapport de stock qui
contredit la fiche article (R16-81).
Chez nous : solide sur le principe (le journal des mouvements ne se contourne pas, une erreur se corrige par un
mouvement, la quantité ne se réécrit pas sur la fiche). Écran « pourquoi ce chiffre ? » : non vérifié.

**F4. Le stock vit aussi dans les camionnettes et les dépôts, avec des transferts simples.**
Appui : 38 (R3 11, R8 7, R4 6, R10 4, R1 3, R7 2, R12 2, R14 2, R6 1).
Exemples : recharger la camionnette depuis le dépôt sans commande fournisseur (R3-9) ; le technicien demande, le
dépôt sort (R3-13) ; transfert impossible à imprimer (R8-12).
Chez nous : le module Stock gère des emplacements. Camionnettes et transferts : non vérifié.

**F5. Sortir pour un chantier et rendre le reste doit être un geste court, rattaché au chantier.**
Appui : 32 (R4 8, R12 7, R3 6, R8 5, R15 3, R10 1, R14 1, R17 1).
Exemples : noter chaque article utilisé pour recharger le soir (R4-5) ; noter ce qui sort de la camionnette
(R4-7) ; sortir plusieurs outils d'un coup en scannant (R3-47).
Chez nous : saisie du matériel à l'intervention, retours, mise à l'écart (quarantaine), pièces du service
après-vente passant par le stock. Nombre de gestes : jamais mesuré.

**F6. Les unités réelles du métier : câble en rouleau et au mètre, chutes, petite visserie qu'on ne compte pas.**
Appui : 32 (R16 11, R4 10, R12 8, R1 1, R2 1, R17 1).
Exemples : rouleau de 500 m vendu au mètre (R16-1) ; compter vis et colliers prendrait trop de temps (R4-1) ; la
saisie peut coûter plus que le matériel (R4-41).
Chez nous : non vérifié.

**F7. Suivre les numéros de série et la garantie, de la réception jusqu'au client.**
Appui : 29 (R6 10, R5 7, R12 6, R16 4, R1 1, R11 1).
Exemples : retrouver au service après-vente les numéros vendus (R6-14) ; article désactivé, historique des numéros
caché (R12-59) ; distributeur refusant une garantie de panneaux (R16-43).
Chez nous : une recherche d'équipement par numéro de série existe. Deux manques notés : saisie des garanties à 10 et
25 ans sur la fiche, et « posé » tiré des numéros de série (tâches ouvertes).

**F8. La livraison partielle est la norme : distinguer commandé, reçu et ce qui reste à livrer.**
Appui : 28 (R7 13, R11 7, R6 5, R15 3).
Exemples : « commandé » traité comme « reçu » (R7-1) ; commande à moitié reçue disparue de la liste (R6-70) ;
livraisons partielles maladroites (R11-42).
Chez nous : « Matériel commandé » exige une commande réellement envoyée, et la réception peut réserver pour un
chantier. Réception partielle à l'écran : non vérifié.

**F9. La réservation doit être juste et se libérer, sinon le dépôt paraît vide ou tout se bloque.**
Appui : 22 (R5 11, R15 7, R6 2, R8 1, R14 1).
Exemples : livraison impossible à valider (R5-12) ; message qui bloque l'annulation d'une réservation (R5-14) ;
quantité réservée absente d'un rapport (R15-29).
Chez nous : accepter un devis réserve le stock ; les réservations se consomment ou se libèrent ; une nouvelle
version du devis les réaligne tant que le chantier n'est pas « Installé ».

**F10. Le stock négatif : les uns veulent l'interdire, les autres refusent d'être bloqués.**
Appui : 21 (R5 6, R6 5, R15 3, R17 3, R2 1, R8 1, R12 1, R16 1).
Exemples : demande de bloquer les ventes à découvert (R6-27) ; blocage à la sortie mal vécu (R6-34) ; écriture de
correction qui apparaît seule (R5-11).
Chez nous : une facture n'est jamais bloquée par le stock ; la sortie est posée et le devis le note. Pour les autres
sorties : non vérifié.

**F11. Importer au départ et pouvoir repartir avec tout son historique.**
Appui : 21 (R17 6, R7 5, R8 3, R1 2, R6 2, R10 2, R2 1).
Exemples : garder dates et coûts de chaque livraison (R7-19) ; rapports et commandes regrettés à l'arrêt d'un logiciel (R17-99) ;
import de photos en masse (R6-57).
Chez nous : exports du stock réservés à un droit précis ; mouvements gardés 10 ans. Import des quantités de départ :
non vérifié. Les quantités actuelles sont des valeurs de départ, pas un inventaire.

**F12. Tout au même endroit : le stock bouge tout seul avec les achats et les ventes.**
Appui : 19 (R2 10, R5 7, R7 1, R8 1).
Exemples : stock mis à jour par les commandes (R2-101) ; par la facturation (R8-49) ; pas d'écran unique montrant le
présent et le réservé par dépôt (R5-51).
Chez nous : c'est fait dans les grandes lignes (devis, réservation, facture, annulation, achats sont reliés).

**F13. Marcher avec un réseau faible ou sans réseau.**
Appui : 16 (R14 6, R10 5, R1 3, R3 1, R12 1).
Exemples : utile quand le réseau du dépôt est instable (R1-9) ; garder les données pour les zones à mauvais signal
(R10-9).
Chez nous : jamais essayé au téléphone ; non vérifié.

**F14. Prix d'achat à jour et facture fournisseur rapprochée de la commande.**
Appui : 16 (R11 14, R12 2).
Exemples : rapprochement à améliorer (R11-41) ; coût corrigé à la réception qui ne remonte pas sur la fiche
(R11-88).
Chez nous : les frais ajoutés après réception recalculent le coût moyen ; les prix d'achat ne sont visibles qu'avec
un droit précis. Rapprochement facture et commande : non vérifié.

**F15. Contrôler à la livraison : casse, réserves écrites avant de signer, photos.**
Appui : 15 (R16 15). Discussions allemandes et brésiliennes sur les panneaux ; des conseils de fournisseurs vont
dans le même sens (hors compte).
Exemples : dommage vu après déballage souvent refusé (R16-30) ; noter et photographier avant de décharger (R16-31) ;
après signature, le transporteur refuse toute réserve (R16-34).
Chez nous : retours fournisseur et mise à l'écart existent. Photos et réserves à la réception : non vérifié.

Moins appuyés : annuler proprement une erreur (15 points, exemple R8-26) ; droits et vol (12, exemple R3-17). Chez
nous, les droits sont séparés : commander, réceptionner, payer, changer un prix.

### Facilité (ce que ça coûte de s'en servir)

**S1. Lenteur, plantages et saisies perdues.**
Appui : 52 (R14 10, R3 10, R2 8, R10 5, R13 5, R9 4, R1 2, R12 2, R16 2, R17 2, R6 1, R7 1).
Exemples : application de terrain qui se déconnecte (R3-5) ; plantages avec reconnexion (R14-57) ; application qui
se fige et se ferme (R10-12).
Chez nous : vitesse au téléphone jamais mesurée.

**S2. La mise en route et l'apprentissage sont lourds, surtout avec les gros logiciels.**
Appui : 48 (R2 17, R3 11, R12 5, R1 4, R17 3, R4 2, R14 2, R6 1, R8 1, R10 1, R11 1).
Exemples : mise en place difficile (R2-7) ; l'essentiel de l'effort est dans le réglage (R2-115) ; forte courbe
d'apprentissage (R17-17).
Chez nous : le menu porte environ 27 entrées liées au stock, jamais jugées une à une.

**S3. La simplicité est la qualité la plus louée.**
Appui : 41 (R1 11, R2 7, R13 5, R3 4, R14 4, R8 3, R10 3, R17 3, R7 1).
Exemples : interface simple et intuitive (R1-1) ; application mobile rapide et facile (R3-20) ; sortir du matériel à
une personne très facile (R14-1).
Chez nous : non vérifié (aucun essai de facilité).

**S4. Le scan déçoit quand il est la seule voie, ou quand le code se lit mal.**
Appui : 38 (R10 14, R5 7, R1 6, R3 4, R14 4, R2 1, R4 1, R16 1).
Exemples : codes qui ne se lisent pas (R1-50) ; pénible dans le noir (R10-52) ; garder une liste où chercher quand
l'étiquette est abîmée (R14-15, page d'éditeur ou guide, hors compte).
Chez nous : un poste scanner et le scan par caméra existent, jamais essayés au téléphone.

**S5. Trop de clics pour des gestes simples.**
Appui : 28 (R9 7, R12 5, R13 4, R6 3, R1 2, R10 2, R2 1, R5 1, R8 1, R11 1, R14 1).
Exemples : des clics en plus pour ajuster une quantité (R9-93) ; détail par dépôt plus dur à atteindre (R6-74) ; un
clic devenu trois (R13-61).
Chez nous : nombre de gestes jamais mesuré.

**S6. Si ce n'est pas noté au moment du geste, ça ne le sera pas ; le papier survit parce qu'il est immédiat.**
Appui : 27 (R7 12, R4 11, R17 2, R1 1, R10 1).
Exemples : photographier le casier rempli (R4-11) ; mini, maxi et référence écrits sur le casier (R4-21) ; les
habitudes de l'équipe comptent plus que l'outil (R7-50).
Chez nous : saisie à l'intervention ; usage réel au téléphone non vérifié.

**S7. Les mots de quantité ne sont pas compris : en main, réservé, disponible, prévu.**
Appui : 25 (R15 9, R5 8, R10 3, R2 2, R6 2, R1 1).
Exemples : différence entre « en main » et « prévu » non comprise (R5-1) ; aide qui n'emploie pas les mots de
l'écran (R2-14) ; article « en attente » alors qu'il y en a en main, sans explication (R15-37).
Chez nous : l'assistant répond avec le « disponible », jamais le stock brut. Mots des écrans : non vérifié.

**S8. Le scan est aimé quand il marche, avec le téléphone, sans matériel en plus.**
Appui : 24 (R3 8, R1 5, R10 4, R14 3, R7 2, R8 1, R17 1).
Exemples : entrées et sorties au code-barres, responsabilité claire (R3-40) ; aide beaucoup au dépôt (R1-110) ; le
téléphone évite d'acheter des lecteurs (R10-58).
Chez nous : même état qu'au S4.

**S9. Une mise à jour qui déplace les repères fâche les habitués.**
Appui : 21 (R13 9, R9 5, R6 3, R1 1, R10 1, R12 1, R16 1).
Exemples : éléments familiers déplacés (R9-54) ; mise à jour du stock devenue plus lente (R13-25) ; expédition
devenue bien plus longue (R6-75).
Chez nous : une refonte déplacera des choses ; il faudra l'annoncer et le montrer.

**S10. Retrouver vite : recherche qui marche, un article par casier, dépôt rangé.**
Appui : 16 (R4 3, R1 2, R9 2, R10 2, R12 2, R13 2, R14 2, R3 1).
Exemples : un article par emplacement (R4-23) ; recherche facile (R1-11) ; recherche capricieuse (R10-3).
Chez nous : la mention « En stock » apparaît côté conception de toiture. Qualité de la recherche : non vérifié.

**S11. Il faut une personne responsable du dépôt.**
Appui : 6 (R4 4, R7 2). Peu appuyé, mais net.
Exemples : une personne garde les camionnettes remplies (R4-8) ; une personne pour commandes, réceptions et
corrections (R4-53) ; le problème vient surtout des utilisateurs (R7-65).
Chez nous : les droits se donnent par rôle. Qui tient le dépôt : question pour vous.

### Beauté (ce que ça donne à voir)

**B1. Propre, simple, clair : c'est ce qui est trouvé beau.**
Appui : 31 (R9 13, R13 6, R1 5, R2 5, R3 1, R8 1).
Exemples : propre et vite pris en main (R9-1) ; interface visuelle propre (R9-3) ; assez propre et agréable (R13-8).
Chez nous : le lot Chantiers a fixé un style (bleu nuit, un seul bouton doré par écran, papier chaud). Écrans de
stock : non vérifié.

**B2. L'air vieillot est reproché.**
Appui : 21 (R9 14, R2 3, R13 2, R1 1, R8 1).
Exemples : l'air de 2005 (R9-49) ; datée et peu conviviale (R2-81, R13-13).
Chez nous : seul le catalogue a des images de référence. Fournisseurs, commandes, réceptions, mouvements,
inventaire, entrepôt : jamais jugés.

**B3. L'écran chargé fatigue et cache l'essentiel.**
Appui : 20 (R2 10, R9 8, R13 2).
Exemples : encombré, difficile à parcourir (R2-11) ; tableau de bord surchargé, qui démotive (R9-44) ; trop d'icônes
(R13-54).
Chez nous : non vérifié.

**B4. Une refonte « plus belle » est rejetée si elle gêne le travail.**
Appui : 19 (R13 8, R9 7, R6 4).
Exemples : boutons « Valider » rapetissés (R9-97) ; interface jugée abîmée après un changement de version (R13-2) ;
retouche seulement esthétique, sans gain (R6-76).
Chez nous : aucune refonte du stock n'a encore été jugée.

**B5. Trop de vide est aussi un défaut : on veut voir beaucoup sans défiler.**
Appui : 17 (R9 9, R13 7, R6 1).
Exemples : tableaux aérés affichant bien moins (R9-78) ; trop de vide sur portable (R13-71) ; obligé de réduire
l'affichage, puis illisible (R13-72).
Chez nous : non vérifié.

**B6. Lisible avant tout : contraste, pas de gris sur gris.**
Appui : 16 (R9 8, R13 6, R7 1, R14 1).
Exemples : gris sur gris (R9-83) ; uniformément gris (R9-87) ; lignes écrites plus gros que les titres de colonnes
(R13-73).
Chez nous : lisibilité et accessibilité jamais vérifiées sur le stock.

**B7. La photo fait reconnaître l'article tout de suite.**
Appui : 13 (R9 6, R1 3, R13 3, R6 1).
Exemples : reconnaître par la photo (R1-5, R9-4) ; une seule photo par article jugée trop peu (R13-39).
Chez nous : non vérifié.

**B8. La couleur sert à voir un problème, si elle reste la même partout et bien distincte.**
Appui : 11 (R13 7, R9 3, R8 1).
Exemples : états « brouillon » et « confirmé » difficiles à distinguer (R9-99) ; même état, couleur différente selon
l'écran (R13-57) ; alerte de stock bas sans couleur propre (R13-30).
Chez nous : non vérifié.

**B9. Le mode sombre est demandé, mais raté il est pire que rien.**
Appui : 10 (R9 5, R13 4, R14 1).
Exemples : absence reprochée (R9-40) ; fond resté blanc (R9-96) ; trop sombre (R13-100).
Chez nous : le catalogue a des images de référence en clair et en sombre.

**B10. Joli ne suffit pas, et laid mais rapide est parfois accepté.**
Appui : 7 (R9 4, R13 2, R1 1).
Exemples : « jolie interface » mais fonctions décevantes (R13-11) ; pas la meilleure mais très utile (R9-16).

**B11. Les icônes seules, fines et abstraites, se comprennent mal.**
Appui : 5 (R9 2, R13 2, R2 1).
Exemples : difficiles à interpréter (R9-85) ; nouvelles icônes en simple contour mal reçues (R13-59).

**B12. L'accueil doit montrer l'essentiel d'un coup d'œil.**
Appui : 5 (R9 3, R13 2).
Exemples : accueil sans encombrement (R9-46) ; une seule colonne qui fait perdre la vue d'ensemble (R13-103).
Chez nous : non vérifié.

**B13. Les tableaux alignés, triables, aux colonnes réglables sont appréciés.**
Appui : 4 (R9 2, R13 2). Très peu appuyé.
Exemples : colonnes qu'on peut élargir (R13-78) ; chiffres alignés, sans espace perdu (R9-81).

**B14. Au soleil et avec des gants : gros boutons et fort contraste.**
Appui : **aucun utilisateur repéré** ; 8 points d'éditeurs ou de guides seulement.
Exemples : grandes cibles espacées (R13-86) ; petites cibles inutilisables avec des gants (R14-93).
Chez nous : jamais essayé.

---

## 2. Ce qui se contredit

| Les uns veulent | Les autres veulent | Ce qui les départage |
|---|---|---|
| Beaucoup d'informations par écran (R9-78, R13-71) | De l'air, moins de choses (R2-11, R9-44) | Bureau et habitué contre téléphone et usage rare |
| Scan obligatoire, pour que la sortie soit notée (R14-17, guide) | Pas d'obligation : elle est contournée (R10-55) | L'objet : panneau à numéro de série ou visserie ; la lumière ; les gants |
| Bloquer le stock négatif (R6-27) | Ne pas être bloqué au moment de sortir (R6-34) | Rôle : le gestionnaire veut des chiffres justes, le poseur veut partir |
| Réserver tôt le matériel du chantier (R14-103, guide) | Ne pas laisser des restes réservés (R15-89, avis de guide) | La date du chantier et la libération des restes |
| Noter chaque article, jusqu'aux vis (R4-5) | Ne pas compter la petite visserie (R4-1) | La valeur de l'article comparée au temps de saisie |
| Des couleurs pour voir les problèmes (R9-31) | Du contraste plutôt que de jolies couleurs (R7-60) | La couleur pour un état, le contraste pour lire |
| Un mode sombre (R9-40) | Pas si sombre (R13-100) | La préférence de chacun : laisser le choix |
| Seulement noter entrées et sorties (R8-1) | Un vrai module de comptage (R1-25) | La taille du stock et le rôle |
| Un tableur suffit (R17-5) | Il lâche quand plusieurs équipes échangent chaque jour (R14-99, guide) | Une personne seule contre plusieurs équipes |
| Une interface modernisée, plus conviviale (R13-1) | L'ancienne, qu'on connaissait (R13-2) | L'ancienneté dans le logiciel et la préparation du changement |

Le plus utile pour nous : **le rôle et l'appareil** départagent la plupart des cas. Le gérant et l'acheteur, au
bureau, veulent des tableaux riches. Le magasinier, le chef d'équipe et le poseur, au téléphone, veulent peu
d'éléments, gros et rapides. C'est une déduction de ma part : aucun point ne compare les deux chez une même équipe.

## 3. Ce que la recherche ne dit pas

- **Maroc** : aucun utilisateur marocain d'un logiciel de stock. Ce qui parle du Maroc vient d'études ou de guides
  (R8) et de la presse sur le vol de panneaux (R16).
- **Solaire** : aucun installateur ne raconte son dépôt. Rien de première main sur les pompes solaires ni sur la
  manipulation et le stockage des batteries au lithium.
- **Arabe et darija** : rien d'exploitable venant d'utilisateurs. Aucune idée des mots que votre équipe emploie.
- **Rôles** : on ne sait presque jamais qui parle (magasinier, poseur, gérant), ni la taille de l'entreprise.
- **Mesures** : aucun nombre de gestes ou de secondes mesuré pour réceptionner, sortir ou compter.
- **Terrain** : scan avec des gants, en plein soleil, sur un toit : pas de témoignage.
- **Rapports et alertes** : on ne sait pas lesquels sont réellement lus chaque semaine.
- **Ancienneté** : une partie des forums est ancienne (d'anciennes versions des logiciels).
- **Langues** : peu de matière en allemand et en espagnol hors quelques sujets.
- **Prix des logiciels** : des hausses sont reprochées (fichiers R1, R17) ; non vérifiées et non classées ici, car
  elles ne disent rien sur la forme de notre module.
- **Chez nous** : personne n'a encore observé votre magasinier ou un chef d'équipe. C'est le trou le plus simple à
  combler : une demi-journée au dépôt, à regarder une réception, une sortie, un retour et un petit comptage.

## 4. Vingt règles pour la maquette

1. Commencer par « est-ce qu'on l'a ? » : une recherche unique, réponse en disponible, avec le lieu. (S10, S7)
2. Partout les mêmes mots, expliqués à l'écran : en main, réservé, disponible, commandé, reçu, reste à livrer.
   (S7, F8, F9)
3. Sur chaque quantité, un toucher montre pourquoi : mouvements, réservations et commandes. (F3, F9)
4. Jamais de chiffre réécrit à la main : une erreur se corrige par une correction visible et datée. (F3)
5. « À recommander » liste des propositions avec leur raison ; la personne ajuste et valide. (F1)
6. Le seuil tient compte du réservé et du déjà commandé, et il se règle article par article. (F1, F9)
7. La réception se fait ligne par ligne, en partie si besoin ; le reste à livrer reste visible. (F8)
8. À la réception : photo et réserve possibles avant de valider, avec rappel de les écrire sur le bon. (F15, B7)
9. Sortir et rendre partent du chantier, avec la liste prévue déjà remplie. (F5, S5, S6)
10. Dépôt et camionnettes sont des lieux ; transférer se fait en un geste et peut s'imprimer. (F4)
11. Scanner est un raccourci, jamais la seule voie : la liste et la recherche sont toujours là. (S4, S8)
12. Numéros de série demandés seulement pour le matériel garanti, à la réception et à la sortie. (F7, S4)
13. Le câble se suit en rouleaux et en mètres ; la visserie peut rester « non comptée ». (F6)
14. Un comptage se fait par emplacement, se reprend après interruption, et ne recompte que les écarts. (F2)
15. Au téléphone : une saisie commencée n'est jamais perdue, et l'écran dit si elle est envoyée ou en attente.
    (S1, F13)
16. Deux mises en page : riche et triable au bureau, peu d'éléments et gros au téléphone. (B5, B3, B14)
17. Texte foncé sur fond clair, gros pour le terrain ; mode sombre soigné ou absent. (B6, B9, B14)
18. Une couleur par état, la même partout, toujours accompagnée du mot ; les icônes ont un libellé. (B8, B11)
19. Peu d'entrées de menu, rangées par geste (voir, recevoir, sortir, compter, commander), sans retirer de fonction
    sans votre accord. (S2, S3)
20. Essayer chaque geste avec le magasinier avant de construire, puis annoncer ce qui change de place. (S9, B4, S6)

Les règles 16 et 17 s'appuient en partie sur des pages d'éditeurs et de guides (gants, soleil). Les vingt règles
viennent surtout d'utilisateurs d'autres métiers que le solaire : elles sont à confirmer au dépôt.
