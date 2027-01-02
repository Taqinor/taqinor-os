# Portail client : synthèse de la recherche (01/01/2027)

Comment lire les preuves. « T2-fonctions n°12 » veut dire : tour 2, fichier `portail-T2-C-fonctions.md`, point 12.
« facilité » renvoie aux fichiers `portail-T*-C-facilite-beaute.md`, « voix » aux fichiers `portail-T*-C-voix.md`.
Les trois fichiers `portail-recontrole-*.md` font foi. Un point qu'ils n'ont pas pu vérifier, ou qu'ils ont écarté, ne fonde rien ici.
Les nombres de personnes sont ceux du recomptage. « Code lu » veut dire : lu dans le dépôt aujourd'hui, pas essayé à l'écran.

## 1. En bref

- Personne ne se sert du portail actuel : 2 comptes ouverts, aucun devis accepté, aucune demande, aucun document déposé (`usage-prod.md`).
- Dans les pages lues, aucun client ne réclame un portail. Ils demandent qu'on les tienne au courant, surtout après la signature et le paiement.
- Direction proposée : des messages qui donnent des nouvelles, et chaque message ouvre une seule page utile (signer, payer, suivre, retrouver un papier, signaler une panne).
- Une partie existe déjà hors du portail : la proposition et le suivi s'ouvrent par lien, sans mot de passe. Le portail fait donc en partie double emploi.
- L'espace avec compte deviendrait l'endroit où l'on retrouve tout, pas la porte d'entrée obligatoire.
- À ne pas faire : refaire les 11 onglets en plus joli sans avoir décidé qui envoie les nouvelles.
- À ne pas faire : afficher une avancée que personne ne tient à jour. Une information fausse fâche plus qu'elle n'aide.
- À ne pas faire : ouvrir une messagerie sans dire qui répond, et sous quel délai.

## 2. Axe par axe

### Fonctions

**Ce que font les meilleurs.**
- Entrée par un lien reçu, sans mot de passe : Jobber (T1-fonctions n°2), Assembly (T2-fonctions n°12), HoneyBook (T2-fonctions n°15), Stripe (T1-fonctions n°27).
- Devis sur lequel on agit : accepter ou demander une modification (T1-fonctions n°6), refuser en disant pourquoi (T3-fonctions n°5 et 21).
- Facture en ligne avec détail, PDF et reçu (T2-fonctions n°14).
- Étapes du chantier avec ce que le client doit faire (T2-fonctions n°7) ; suivi du raccordement au réseau (T2-fonctions n°9).
- Copie signée remise à la fin (T3-fonctions n°1) ; demande sous garantie avec photos (T2-fonctions n°6).

**Ce que nous avons.** (`inventaire-portail.md`)
- Portail : identifiant et mot de passe provisoire par e-mail, sans l'adresse de connexion. Pas de « mot de passe oublié ».
- Devis : accepter, mais ni refuser ni demander une modification. Factures : pas de PDF, pas de « j'ai payé ». Le paiement en ligne n'est pas branché.
- Panne : le client ouvre une demande et lit le fil, mais ne peut pas répondre.

**Ce qui existe déjà à côté du portail** (code lu) :
- La page de proposition (`apps/web/src/pages/proposition/[...token].astro`) a la signature au doigt, « Demander une modification », « Et après ? », le RIB de l'acompte et le bouton « J'ai effectué le virement ».
- La page de suivi (`apps/web/src/pages/suivi/[token].astro`) montre 5 étapes, en français et en arabe, avec la vraie date de la dernière évolution. Elle vit jusqu'à 90 jours après la réception du chantier.
- Ces liens peuvent être coupés, et un code à usage unique peut être demandé pour la lecture (`ShareLink.revoque_le`, `ShareLink.otp_lecture`).
- Je n'ai trouvé aucun message qui envoie le lien de suivi. Par recherche dans le code, seule la page de proposition y mène.

**Écart probable.** Ce qui manque n'est pas surtout un écran. C'est la nouvelle envoyée au bon moment, avec le bon lien.

**Proposition.** Partir des pages par lien, les compléter, et faire lire au portail les mêmes données. Jamais deux versions du même écran.
Attention à la frontière : la proposition appartient au module Ventes, traité par une autre session. Ce lot ne doit pas la modifier sans accord.

### Facilité

**Ce que font les meilleurs.**
- Ils n'obligent pas à retenir un mot de passe ni à recopier un code à la main (T1-facilité n°1).
- Ils gardent les destinations principales visibles : un menu caché est moins utilisé, 57 % contre 86 % (T1-facilité n°12).
- Ils rendent toute la ligne cliquable (T1-facilité n°16) et montrent un récapitulatif juste avant l'engagement (T1-facilité n°20).
- Après l'acte, ils disent ce qui se passe ensuite et qui contacter (T2-facilité n°12).

**Écart probable** (`inventaire-portail.md`). 2 écrans et 5 champs avant l'accueil. 11 onglets qui défilent de côté. 4 cartes de chiffres non cliquables. Erreurs sans bouton « réessayer », sauf au SAV. Adaptation au téléphone écrite dans 2 écrans seulement.

**Proposition.** Une page par acte, une action principale par page, et un accueil qui commence par ce que le client doit faire maintenant. Ce premier écran est notre choix : aucune source ne dit quel écran montrer après le lien.

### Beauté

**Ce qui est prouvé, et c'est peu.**
- Un bel écran fait pardonner de petits défauts, pas les gros. Les études lues sont anciennes ou menées sur ordinateur avec peu de monde (T2-facilité n°1 et 2).
- La confiance vient d'une présentation soignée, d'informations complètes et à jour, et de coordonnées claires (T2-facilité n°3 et 4).
- Les vraies photos sont regardées. Leur effet sur la confiance n'a pas été mesuré (T3-facilité n°27).

**Écart probable.** Photos de chantier qu'on ne peut pas agrandir, consommation en tableau sans graphique, RIB affiché en haut de page loin de la facture (`inventaire-portail.md`).

**Proposition.** Un écran sobre, rapide, avec les vraies photos du chantier. Aucune promesse du type « plus beau, donc plus de signatures ».

**Là où la preuve est mince, pour les trois axes.**
- Aucun témoignage marocain sur un portail d'installateur, en trois tours. Aucun avis de client en arabe.
- Aucun écran concurrent n'a été vu en image : nous n'avons que des pages d'aide, des avis et des études.
- Le portail « utile » est cité par environ 22 personnes, dont 14 pour un cuisiniste anglais. Pour le solaire : environ 4, le plus souvent sollicitées (T3-voix n°19 à 23, recomptés).

## 3. Tableau des exigences

« Retenue » : à faire. « Différenciante » : à faire, et rare chez les autres. « Contrainte » : règle prouvée par un texte officiel, retenue avec ses limites. « Rejetée » : tentante, mais non soutenue.

| id | axe | preuve | référence nommée | exigence observable à l'écran | fait quand | décision et pourquoi |
|---|---|---|---|---|---|---|
| POR-R01 | Fonctions | T1-fonctions n°2 ; T2-fonctions n°12, 15 ; T1-facilité n°1 | Jobber | Le lien reçu ouvre directement la page concernée, sans identifiant ni mot de passe. | Depuis un téléphone jamais connecté, un appui sur le lien affiche le bon devis ou la bonne facture. | Retenue. Existe pour la proposition et le suivi ; le portail, lui, exige un compte. |
| POR-R02 | Facilité | T2-fonctions n°12, 14 | Assembly | Un lien expiré affiche une page claire avec un bouton pour en demander un nouveau. | On ouvre un lien expiré : la page dit pourquoi, et un appui envoie la demande au bureau. | Retenue. Aujourd'hui `/payer` écrit seulement « Lien expiré » ; le suivi renvoie au conseiller sans bouton. |
| POR-R03 | Fonctions | T1-fonctions n°3, 4 ; T2-fonctions n°13 | Upflow ; Jobber en contre-exemple | Le bureau voit les liens actifs d'un client et peut couper l'accès. | Le bureau coupe l'accès ; le même lien, rouvert, ne montre plus rien. | Retenue. Qui a le lien voit tout. La coupure existe dans le code ; le bouton côté bureau n'a pas été vérifié. |
| POR-R04 | Facilité | T1-facilité n°1, 5, 6 | GOV.UK | Si un code est demandé : un seul champ, clavier de chiffres, collage accepté, espaces tolérés. | On colle « 123 456 » : le code passe. | Retenue. Obliger à recopier un code à la main n'est pas conforme à la règle d'accessibilité lue. |
| POR-R05 | Facilité | T3-voix n°15, 16 ; T1-voix n°14 ; T2-fonctions n°8 ; T3-fonctions n°30 | Baker | Pour ceux qui ont un compte : le message contient l'adresse de connexion, et la page propose « Je n'arrive pas à entrer ». | Un client qui a tout oublié rentre seul, sans appeler. | Retenue. Aujourd'hui, ni l'adresse dans l'e-mail ni le mot de passe oublié. |
| POR-R06 | Fonctions | T1-voix n°1 à 4, 9 à 13, 16, 18 (silence), 6, 23 (tenus au courant) ; T2-voix n°17, 18, 28 à 30 ; T1-fonctions n°17 | Bodhi | À chaque étape franchie, le client reçoit un message court qui ouvre directement l'étape. | On marque une étape atteinte : le message part, et son lien ouvre la bonne page. | Retenue, en tête de lot. Le silence après signature ou paiement est le reproche le plus fréquent (environ 48 personnes au tour 1, 35 au tour 2). |
| POR-R07 | Fonctions | T3-voix n°9 à 13 ; T1-fonctions n°12 | Avis lus (contre-exemples) | Chaque état porte la date de sa dernière vraie évolution, et dit la même chose que les messages. | On compare le dernier message et la page : même étape, même date. | Retenue. 5 personnes se plaignent d'un état faux ou périmé. La date existe déjà sur `/suivi`. |
| POR-R08 | Fonctions | T3-facilité n°9, 12 ; T2-fonctions n°7 | Rework | L'étape en cours dit qui doit agir, quand au plus tôt et au plus tard, et quand viendra la prochaine nouvelle. | Une personne extérieure lit la page et répond à : « qui doit bouger, et avant quand ? » | Différenciante. « Prochaine nouvelle le… » est notre ajout, sans source directe. |
| POR-R09 | Fonctions | T2-facilité n°7, 9, 10 ; T3-facilité n°10 | Baymard | Une date dépassée est remplacée par une nouvelle fourchette et une raison simple. | On laisse passer une date : le bureau est alerté et la page ne montre plus l'ancienne date comme à venir. | Retenue. Une date affichée est prise pour une promesse ; un arrêt tardif pèse plus lourd. |
| POR-R10 | Fonctions | T2-voix n°19, 21, 23 ; T2-fonctions n°9 | Enpal | Le dossier administratif après la pose a sa propre ligne : déposé le, en attente de qui, accepté le. | Sur un chantier posé dont le dossier est en cours, le client voit la date de dépôt et l'organisme attendu. | Différenciante. Environ 40 personnes en parlent, toutes sur des forums espagnols. Rien ne prouve la même attente au Maroc. |
| POR-R11 | Facilité | T2-facilité n°12 ; T3-facilité n°11 ; T3-fonctions n°1 | GOV.UK ; PandaDoc | Après signature : « c'est enregistré », la référence, la suite, le contact, et la copie signée. | On signe : la page de fin montre ces cinq éléments et le PDF signé s'ouvre. | Retenue. « Et après ? » existe sur la proposition ; la remise de la copie signée n'a pas été vérifiée. |
| POR-R12 | Fonctions | T1-fonctions n°6 ; T3-fonctions n°5, 10, 21 | Jobber ; Quotient | À côté d'« Accepter » : « Demander une modification » et « Refuser », avec un mot d'explication. | Le client demande une modification : le bureau voit le texte sur le devis. | Retenue. Absent du portail ; la modification existe sur la proposition. |
| POR-R13 | Facilité | T1-facilité n°18, 22 | GOV.UK ; Stripe | Devis et factures se lisent d'abord dans la page. Le PDF est un second choix, avec sa taille indiquée. | Sur téléphone, on lit le total et l'échéance sans ouvrir de PDF. | Retenue. |
| POR-R14 | Facilité | T1-facilité n°20 | GOV.UK | Juste au-dessus du bouton de signature : ce qu'on accepte, le total, l'acompte. Le bouton nomme l'acte. | Sans remonter dans la page, on peut dire combien on s'engage à payer. | Retenue. Les chiffres affichés sont exactement ceux du devis envoyé. |
| POR-R15 | Facilité | T1-facilité n°19 ; T2-facilité n°15 ; T3-facilité n°5, 6 | Dropbox Sign | On peut dessiner sa signature ou taper son nom, y compris au clavier seul. | On signe sans toucher l'écran, avec le clavier seulement. | Retenue. Aucune étude ne dit laquelle fait le plus abandonner. |
| POR-R16 | Facilité | T3-facilité n°1, 3 | Outil signature_pad | Tourner le téléphone ne fait pas disparaître le dessin. Un dessin vide n'est jamais envoyé comme une signature. | On dessine, on tourne l'écran : le dessin est là, ou la page demande de recommencer. | Retenue. Défaut probable sur la proposition (code lu, voir section 5) : à transmettre au module Ventes. |
| POR-R17 | Fonctions | T1-facilité n°22 ; T2-fonctions n°14 | Stripe | La page facture montre le détail, le reste à payer, le PDF, et un reçu après paiement. | On ouvre une facture payée en partie : le reste est juste et le PDF se télécharge. | Retenue. Aucun PDF de facture dans le portail aujourd'hui. |
| POR-R18 | Facilité | T3-facilité n°17, 21 ; T1-facilité n°30 | Contrôle du nom du bénéficiaire (Royaume-Uni) | Le RIB est collé à sa facture, avec le nom exact du titulaire, le montant et la référence, chacun avec « Copier ». | On copie le RIB dans une application de banque : aucun caractère en trop. | Retenue. Le virement domine ici. Le bouton « Copier » est notre choix. |
| POR-R19 | Fonctions | T3-fonctions n°14, 15 | QNE ; Exabytes | « J'ai fait le virement » : date, montant, photo du reçu. La facture passe à « en vérification », jamais à « payée ». | Le client envoie un reçu : le bureau le voit, et la facture reste due tant que personne n'a confirmé. | Différenciante. Deux exemples lus, aucun marocain. La déclaration sans reçu existe déjà pour l'acompte. |
| POR-R20 | Fonctions | T2-fonctions n°11 ; T3-voix n°28 à 34 ; T1-voix n°3, 17 | Enpal | Chaque page montre un nom, un moyen de joindre la personne et un délai de réponse. Un changement de contact est annoncé. | Sur toute page, on trouve qui appeler en moins de dix secondes. | Retenue. Environ 15 personnes se plaignent d'un rappel ou d'une date non tenus ; ce sont des clients de téléphonie et de meubles, pas d'installateurs. Ne rien promettre qu'on ne tient pas. |
| POR-R21 | Fonctions | T2-fonctions n°1, 2, 6 ; T1-fonctions n°28 | ConstructionOnline | Signaler une panne avec photo, suivre l'état, et répondre dans le fil. | Le client ajoute une photo et répond à une question sans ouvrir une seconde demande. | Retenue. Répondre est impossible aujourd'hui. « Répondre » est notre ajout, tiré de ce manque. |
| POR-R22 | Fonctions | T1-voix n°5, 8 ; T1-fonctions n°19 ; T2-fonctions n°21, 24 | GoodLeap | Devis signé, factures, garanties et attestations sont rangés ensemble, avec des noms clairs. | Deux ans après, un client retrouve sa garantie en deux appuis. | Retenue. Un lien qui meurt 90 jours après réception ne suffit pas : c'est la vraie raison d'être d'un espace durable. |
| POR-R23 | Beauté | T1-fonctions n°17 ; T2-fonctions n°1 ; T3-facilité n°27 | Otovo ; Bodhi | Les vraies photos du chantier, datées, s'agrandissent en plein écran. | On appuie sur une photo : elle s'ouvre en grand et se ferme d'un geste. | Retenue. Les vignettes ne s'agrandissent pas aujourd'hui. |
| POR-R24 | Facilité | T1-fonctions n°8 ; T1-facilité n°16 | ServiceTitan | L'accueil commence par « À faire de votre côté ». Chaque ligne est cliquable en entier. Rien à faire : la page le dit. | Avec un devis à signer et une facture due, les deux lignes sont en tête et s'ouvrent d'un appui. | Retenue. Remplace 4 cartes de chiffres non cliquables. |
| POR-R25 | Facilité | T1-facilité n°12 ; T2-facilité n°20, 21 ; T3-facilité n°15 | Nielsen Norman Group | De 3 à 5 destinations, toutes visibles sur téléphone. Le reste est rangé dedans. | À 360 px de large, aucune destination n'est cachée ni à faire défiler de côté. | Retenue. Contre 11 onglets aujourd'hui. |
| POR-R26 | Beauté | T1-facilité n°26, 27, 33 ; T2-facilité n°24, 25 | Apple | En arabe, tout est en arabe : contenu, boutons, erreurs et messages. La page se lit de droite à gauche, étapes comprises. | Un lecteur arabophone fait un parcours complet sans rencontrer de français, hors noms propres. | Différenciante. Aucun avis en arabe trouvé : c'est un pari, pas une demande prouvée. |
| POR-R27 | Facilité | T1-facilité n°28, 29, 30 | Codes d'écriture Unicode | Dans la page arabe, montants, téléphones, références et RIB gardent les chiffres 0-9 dans le bon ordre. | On compare le RIB en français et en arabe : même suite de chiffres. | Retenue. |
| POR-R28 | Facilité | T2-facilité n°23, 28, 30 ; T1-facilité n°11, 25 | Material ; web.dev | Chaque page tient dans 360 px de large, boutons d'environ 1 cm, et reste légère. | Sur un petit téléphone en réseau lent, l'action principale est utilisable sans zoom. | Retenue. 360 x 800 est la taille la plus courante relevée au Maroc (12,96 %). |
| POR-R29 | Facilité | T1-facilité n°17 ; T1-fonctions n°11 ; T2-voix n°20, 25 | Nielsen Norman Group | Toute attente se voit. Toute erreur dit quoi faire et propose « Réessayer », sans perdre la saisie. | On coupe le réseau pendant un envoi : le texte est gardé et l'on peut réessayer. | Retenue. |
| POR-R30 | Beauté | T2-facilité n°2, 3, 4 | Stanford (règles de crédibilité) | Une page sobre : nom de l'entreprise, adresse, téléphone, et aucune information vide ou périmée. | On montre la page à cinq clients : ils disent qui l'envoie et comment le joindre. | Retenue. Les études sont anciennes : on soigne, on ne promet pas de gain. |
| POR-R31 | Fonctions | T3-fonctions n°17 ; T3-facilité n°16 | Bank Al-Maghrib | Au-dessus de 20 000 DH, la page propose le virement ordinaire, pas seulement le virement instantané. | Une facture de 20 001 DH affiche ce conseil ; une facture de 20 000 DH ne l'affiche pas. | Contrainte. Plafond par virement instantané. Il est dit transitoire : le garder réglable. Les plafonds propres à chaque banque n'ont pas été vérifiés. |
| POR-R32 | Fonctions | T2-facilité n°17, 18 ; recontrôle facilité (art. 2 et 76) | Loi marocaine 43-20 | Avant de signer : qui signe, quoi, et un accord explicite. Le moyen d'identifier la personne est enregistré. | Pour un devis signé, le bureau montre qui, quand, quel document exact, et comment la personne a été identifiée. | Contrainte. La signature simple demande un « procédé fiable d'identification ». Un nom tapé derrière un lien transférable ne le garantit pas à l'évidence. Décrets non lus : avocat nécessaire. |
| POR-R33 | Fonctions | T2-fonctions n°16, 17, 18, 19 | NIST ; OWASP ; Meta | Si un second contrôle est voulu, le code part par SMS ou WhatsApp, pas par e-mail. La page dit où il a été envoyé. | On demande un code : il arrive sur le téléphone connu du dossier, jamais sur un numéro saisi dans la page. | Contrainte de prudence, pas obligation locale. Le NIST interdit l'e-mail pour ce contrôle et restreint le SMS. La règle OWASP du lien à usage unique vise le mot de passe oublié, pas un devis. Aucun texte lu n'impose un code pour un devis privé. |
| POR-R34 | Fonctions | T1-fonctions n°20, 29 ; T3-voix n°15, 16 | Lydec (contre-exemple) | Un compte et un mot de passe comme seule porte d'entrée. | Sans objet. | Rejetée. C'est le modèle actuel, sans usage. Des clients restent bloqués dehors. |
| POR-R35 | Fonctions | T1-fonctions n°10, 11 ; T2-fonctions n°23 ; T2-voix n°20, 25, 27 | Freedom Forever (contre-exemple) | Une application à installer. | Sans objet. | Rejetée. Environ 13 à 16 personnes se plaignent d'une application en panne ou incomplète. D'autres applications sont bien notées : c'est l'obligation d'installer qui n'est pas soutenue. |
| POR-R36 | Fonctions | T3-fonctions n°24, 25, 26 | WhatsApp Flows | Tout faire dans WhatsApp : signer, payer, déposer. | Sans objet. | Rejetée. Les formulaires WhatsApp ne marchent pas sur les appareils liés. Un bouton qui ouvre notre page suffit. |
| POR-R37 | Facilité | T2-facilité n°11 ; T3-voix n°9 à 13 | TurboTax (contre-exemple) | Une barre ou un pourcentage d'avancement qui bouge tout seul. | Sans objet. | Rejetée. C'est faux, donc risqué. |
| POR-R38 | Fonctions | T1-fonctions n°13 ; T3-fonctions n°29 ; T3-voix n°6 | Urban Company (contre-exemple) | Une messagerie libre ou un robot qui répond. | Sans objet. | Rejetée. Les réponses automatiques et les messages sans réponse fâchent. Montrer un contact réel (POR-R20). |
| POR-R39 | Fonctions | T1-fonctions n°14, 17 ; recontrôle voix (3 avis, une seule application) | Sunrun | La production solaire comme raison principale de revenir. | Sans objet. | Rejetée comme priorité. Trop peu de clients en parlent. Un lien vers le suivi du fabricant peut suffire. |
| POR-R40 | Fonctions | T2-fonctions n°21, 22, 26 | EDF ; Palmetto | Le parrainage mis en avant dès l'accueil. | Sans objet. | Rejetée pour l'instant. Seuls des vendeurs en vantent l'effet. |
| POR-R41 | Fonctions | T3-fonctions n°9, 11 ; `usage-prod.md` | Better Proposals | Une alerte au bureau à chaque ouverture par le client. | Sans objet. | Rejetée. À notre avis, une alerte à la première ouverture suffit. Le bureau a déjà 3 067 alertes « devis ouvert », et 12 078 alertes sur 12 105 ne sont pas lues. |
| POR-R42 | Fonctions | T1-fonctions n°23, 26 | ServiceTitan | La carte en direct du technicien. | Sans objet. | Rejetée. Aucun client lu ne la demande ; à notre avis, une heure annoncée et tenue suffit. |
| POR-R43 | Fonctions | T3-fonctions n°4 | Zoho Sign | « Ce n'est pas moi qui signe » : faire passer la signature à une autre personne. | Sans objet. | Rejetée pour l'instant. Un seul produit lu. À revoir avec l'avocat (POR-R32). |

Trois améliorations relevées à l'inventaire n'ont pas de preuve extérieure, et ne sont donc pas dans le tableau : demander confirmation avant « Révoquer » dans l'équipe, avant une résiliation de contrat, et choisir le ticket SAV dans une liste au lieu de taper son numéro. Ce sont des défauts à corriger, pas des résultats de recherche.

## 4. Ce qui est à trancher par le fondateur

1. **Portail, ou messages qui mènent à une page par acte ?**
   - A. Refaire le portail. Rien dans les voix de clients ne le demande.
   - B. Messages et pages par lien, et un petit espace durable pour les papiers. C'est ce que les preuves soutiennent le mieux (POR-R01, R06, R22). **Conseillé.**
   - C. Seulement les liens, sans espace. Plus simple, mais les papiers se perdent quand le lien expire.
2. **Le lien seul, ou le lien et un code ?**
   - A. Lien seul partout. Le plus facile ; mais qui a le lien voit tout (T1-fonctions n°3).
   - B. Lien seul pour lire, code pour signer. Aide à répondre à la loi 43-20, sans garantie (POR-R32). **Conseillé, sous réserve de l'avocat.**
   - C. Code partout. Aucune source lue ne l'impose, et cela ajoute un geste à chaque visite.
   - Le mécanisme de code existe déjà dans Ventes. Je n'ai pas vérifié s'il est activé en production, ni par quel canal il part.
3. **Combien de temps vit un lien ?**
   - Durées lues : 3 jours ou un seul usage (Assembly), 25 jours par défaut (Upflow), 30 jours après l'échéance (Stripe). Aucune étude ne dit laquelle est la bonne.
   - Chez nous : 30 jours par défaut pour un devis, puis, une fois signé, jusqu'à 90 jours après la réception du chantier. Garder cela, ou donner un accès durable aux papiers ?
4. **Que peut payer le client en ligne ?**
   - A. Virement seulement, avec RIB copiable et reçu envoyé. S'appuie sur ce qui existe ; le bureau vérifie chaque virement à la main.
   - B. Ajouter Fatourati : paiement possible avec ou sans compte en banque (T2-fonctions n°29). Prix inconnu.
   - C. Ajouter la carte. Dans le portail, la carte n'est pas branchée, et nous n'avons aucune preuve sur la carte pour une facture de travaux.
5. **Qui tient les étapes à jour, et quel délai de réponse promet-on ?** Sans une personne nommée, il vaut mieux ne pas montrer d'étapes du tout. C'est le choix qui décide de la réussite du reste.
6. **Par où partent les nouvelles ?**
   - A. WhatsApp envoyé à la main par le bureau, avec un texte prêt. Fonctionne tout de suite ; dépend des personnes.
   - B. WhatsApp automatique. Demande un compte vérifié et des modèles acceptés ; tarifs et règles d'accord du client non lus.
   - C. E-mail automatique, avec WhatsApp en plus. 83 % des Marocains interrogés en 2026 utilisent WhatsApp (T1-voix n°27). Mais dans une autre enquête, menée auprès d'utilisateurs de réseaux sociaux, 24 % seulement le disent préféré (T1-voix n°28).
7. **Jusqu'où va l'arabe ?**
   - A. Tout, messages compris (POR-R26).
   - B. D'abord les pages par lien : suivi, paiement, panne. Le suivi est déjà en arabe. **Conseillé** : on apprend avant d'étendre.
   - C. Français seul. Aucune preuve ne permet de dire combien de clients on perdrait.

## 5. À essayer sur appareil avant d'écrire une tâche

- **Signature et rotation.** Dans le code de la proposition, un changement de taille de la fenêtre vide le dessin, mais la page continue de croire qu'il y a une signature (`setupSignaturePad`, variable `hasInk`). Essayer : dessiner, tourner, envoyer, puis regarder ce qui est enregistré. C'est lu, pas essayé.
- **Lien ouvert dans WhatsApp** : la page s'affiche-t-elle bien, et le PDF se télécharge-t-il ?
- **Code reçu par WhatsApp ou SMS** : se colle-t-il, et se remplit-il tout seul, sur Android et sur iPhone ?
- **Petit écran de 360 px**, en réseau lent, avec la proposition, le suivi et le paiement.
- **Arabe** : montants, téléphone, RIB et ordre des étapes. Noms des mois sur un vrai téléphone : un essai sur ordinateur donne « ماي » avec le réglage du Maroc et « مايو » avec l'arabe général.
- **RIB copié** puis collé dans deux applications de banque marocaines.
- **Lecteur d'écran** : peut-on lire et signer sans voir la page ?
- **En plein soleil**, sur un chantier : le texte reste-t-il lisible ?
- **Cinq vrais clients**, dont une ferme et un arabophone. Leur montrer le premier écran et leur demander ce qu'ils feraient. C'est ce qui manque le plus à cette recherche.

## 6. Tour par tour

| Tour | Ce qu'on a cherché | Ce qui est sorti de nouveau |
|---|---|---|
| 1 | Large : portails d'installateurs, de logiciels et de services ; règles d'écran ; plaintes de clients | L'entrée par lien, le devis et la facture sur lesquels on agit, le silence après paiement, l'écriture de droite à gauche |
| 2 | Ce que le tour 1 laissait ouvert : durée des liens, second contrôle, garantie, raccordement, confiance, loi 43-20 | Le dossier administratif après la pose, la date plutôt que la durée, les limites des règles de sécurité, les téléphones utilisés au Maroc, Fatourati |
| 3 | Ce qui entoure l'acte : copie signée, reçu de virement, pannes de signature, portails muets | Le plafond de 20 000 DH, le reçu « en vérification », les dessins effacés, les états faux, les portails qui ne répondent pas |

Le recontrôle a relu 310 points : 230 confirmés, 47 nuancés, 33 non soutenus (invérifiables, non retrouvés ou écartés).

**Pourquoi s'être arrêté.** La recherche n'était pas épuisée : le tour 3 apportait encore des thèmes nouveaux, bien au-dessus du seuil d'arrêt de 5 %. Le minimum prévu de trois tours était atteint, et la synthèse était l'étape suivante. Je n'ai pas trouvé de raison écrite plus précise. Mon avis : ce qui manque le plus (voix marocaines, écrans vus, essais avec des clients) ne se trouve pas par une recherche de plus sur le web. Un quatrième tour reste possible, par exemple sur les avis italiens et espagnols.

## 7. Non couvert

**Ce qu'aucun tour n'a trouvé**
- Un portail d'installateur marocain ou maghrébin, ou un avis sur un tel portail.
- Un avis de client en arabe ; un écran concurrent en arabe ; la langue préférée de nos clients.
- Un écran concurrent vu en image, et donc une comparaison de beauté digne de ce nom.
- Le taux d'usage réel d'un portail d'installateur.
- Une étude sur l'abandon entre signature dessinée et nom tapé, ou sur le premier écran après un lien.
- Les habitudes marocaines pour payer de grosses sommes de travaux ; le prix de Fatourati.
- Les tarifs de WhatsApp et ses règles d'accord du client ; les décrets de la loi 43-20.
- L'usage en plein soleil ou en réseau très lent.

**Désaccord entre deux recontrôles.** Le lien de 7 jours de Housecall Pro est confirmé par l'un (page d'aide) et non retrouvé par l'autre (page du produit). Il n'est donc pas utilisé ici.

**Limites de nos propres données**
- « Aucun compte ne s'est connecté » repose sur une date qui, selon un commentaire du code, n'a longtemps été enregistrée par aucun programme. Les autres compteurs à zéro vont dans le même sens, mais ne prouvent pas qu'aucun client n'a ouvert la page.
- L'usage réel des pages de proposition et de suivi n'a pas été mesuré pour cette synthèse. À faire avant de trancher le choix 1.
- Les autres pages par lien (`/payer`, `/acte`, `/rdv`, suivi d'un ticket, rapport d'intervention) n'ont été que repérées, sauf `/payer`, lue en partie.

**Sites qui ont refusé l'accès**
- Forums et avis : forum.quechoisir.org, bricozone.be, houzz, community.getjobber.com, solarquotes.com.au, teslamotorsclub, consumeraffairs, boards.ie, forum-photovoltaique.fr, expat.com, moneysavingexpert, bbb, sikayetvar, hausbau-forum, apps.apple.com (pour les voix seulement).
- Comparateurs et aides de logiciels : g2.com, capterra, accountingweb.co.uk, lafabriquedunet.fr, helpx.adobe.com, support.proposify.com, help.flywire.com, support.workflowmax.com, help.aurorasolar.com, modernize.com, solarreviews.com.
- Presse et études : medias24.com, telquel.ma, moroccoworldnews.com, snrtnews, ledesk.ma, ccomaroc, nacleanenergy.com, businesswire, jdpower, aarp, emp.lbl.gov, hbs.edu, dash.harvard.edu, core.ac.uk, doria.fi, scienceopen, pubmed.
- Divers : monkitsolaire.fr, mostaql.com.

**Sites dont l'adresse ne répondait pas depuis ce poste** (ce ne sont pas des refus)
- Solaire et bâtiment : buildertrend.com, simprogroup, opensolar, sunrun.com, sunvoy, enerflo, help.ressiosoftware.com, surgepv.com, onecrew, masolaire.ma, solarunitedneighbors.
- Logiciels : help.housecallpro.com (pour les fonctions seulement), help.honeybook.com, www.odoo.com, support.servicem8.com, yousign, docusign, universign, hubspot, le forum d'auth0.
- Divers : test-achats, forum.hacf.fr, smashingmagazine, designsystem.digital.gov, gds.blog.gov.uk, dewa.gov.ae, thehustle, la page de Baymard sur le suivi de colis.
