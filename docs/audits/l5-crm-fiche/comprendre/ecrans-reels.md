# Écrans réels — liste des leads et fiche du lead (état des lieux)

Relevé sur l'ERP d'essai (copie anonymisée), navigateur Chromium, 1440 × 900 puis 390 × 844.
Description de l'existant : aucun jugement de solution ici.
Captures citées : `C:/dev/taqinor-pile-revue/preuves-crm-fiche/` (hors dépôt).
**Lire les durées avec prudence** : elles passent par un tunnel (0,17 à 0,39 s par requête) et par un serveur partagé avec une autre session.

## 1. La liste, `/crm/leads`

### 1.1 Chargement (vue par défaut : kanban)

| Compte | « Pipeline 0 » affiché | Première carte | Requêtes (dont API) dans la fenêtre mesurée |
|---|---|---|---|
| Directeur (3 passages) | 6,6 à 8,5 s | 10,1 / 12,6 / 16,3 s | 221 à 240 (33 à 59) |
| Commercial | idem | 19,0 s | idem |
| Commercial responsable | 8,5 s | 23,8 s | 240 (59) |

- Avant cela : « Chargement de la page… » de ~0,8 à 6,5 s.
- La liste est chargée **en entier**, par pages de 50 : 7 pages pour le Commercial (312 leads), jusqu'à 1 530 leads pour le Responsable. Premier passage Directeur : réseau calme à 35,2 s, page 16 atteinte.
- Appels les plus lents : `notifications/attention-summary/` 16,8 s (appelé 2 fois), `users/` 16,5 s, `leads/doublons/` 12,4 à 15,3 s, `leads/?page=1` 3,8 à 11,3 s, `auth/me/` 8,6 s, `sla-breach/` ~6 s.
- Console : avertissements seulement (HydrateFallback, 2 polices préchargées non utilisées), plus les 502 ci-dessous. Aucune erreur de page.

**Les chiffres sont faux tant que tout n'est pas chargé, et rien ne le dit.** Le compteur passe par « Pipeline 50 → 200 → 350 → 500 → 1083 → 1530 » (Responsable). Pendant ce temps les colonnes annoncent « Contacté 0 », « Relance 0 » avec « Déposer un lead ici », la somme de « Nouveau » passe de 3 068 900 à 7 465 000 puis 12 028 300 MAD, « En retard » de 163 à 325. Chez le Directeur, « Contacté » a pourtant 4 leads (1 337 200 MAD) une fois chargé. (`resp-kanban-premier`, `resp-kanban-fini`, `adm-kanban-fini`)

**Quand une page échoue (502, vu dans 2 passages Directeur sur 3)**, le bandeau montre le HTML brut du serveur : « Liste pas à jour — `<html> <head><title>502 Bad Gateway</title></head> … <!-- a padding to disable MSIE and Chrome friendly error page -->` … », 106 px de haut, avec « Réessayer » et le toast « Erreur serveur. Réessayez ou contactez le support si le problème persiste. ». La liste reste à 50 leads ; recherche, graphiques (« Ces graphiques suivent les filtres actifs (50 leads) ») et carte (« 29 / 50 avec GPS ») portent alors sur ces 50 seulement. (`adm2-kanban-fini`, `adm2-vue-graphique`, `adm2-vue-carte`)

### 1.2 Vues

Six vues, par six boutons sans texte de 34 × 22 px : kanban, liste, calendrier, graphique, carte, prévision. Bascule kanban → liste : 0,33 à 0,75 s.
- **Calendrier** : le mois, avec les leads à leur prochaine date.
- **Graphique** : leads par étape, par canal, par responsable.
- **Carte** : la légende est collée, sans espace ni couleur : « NouveauContactéDevis envoyéRelanceSignéFroid**29** / 50 avec GPS ».
- **Prévision** : six mois à venir, tous à 0 (avec 50 leads chargés).
- Menu « Pipeline ▾ » : une seule entrée, « Enregistrer la vue actuelle… ».

### 1.3 Barre d'outils (deux rangées, y = 68 à 156)

Recherche (212 px, texte coupé « Rechercher nom, téléph… »), Filtres, Archivés, puis raccourcis : Mes leads, Rappels, Dû aujourd'hui, En retard, Chauds, Touche due, ≥ 7 tentatives. Les deux derniers sont hors du cadre (la rangée défile : 675 px de contenu pour 560). Seconde rangée : « … » (Express, Doublons, Importer, Exporter Excel), « + Nouveau lead », les six vues.
- Le bouton « … » porte un nombre sans explication (71 Directeur, 10 Commercial : c'est le compte des doublons).
- Le bouton « Plein écran » (28 × 28) recouvre le compteur « Colonnes 9/9 » en vue liste et « Aujourd'hui » en vue calendrier.
- Filtres : 8 listes déroulantes sans libellé (ordre, étape, marché, canal, préférence de contact, responsable, priorité, tags) et 3 rangées de choix (relances ; perdus ; archivés). Pas de filtre par ville. (`adm-filtres`)

### 1.4 Kanban

Six colonnes : Nouveau, Contacté, Devis envoyé, Relance, Signé, Froid. Le tableau fait 1 300 px pour 1 128 visibles : **« Froid » est coupée au bord droit**. Environ 7 cartes entières par colonne.
- Une carte (184 × 79 px) montre : nom coupé (« essai-r-h-1195 co… »), montant coupé (« 97 200 … »), score, prochaine date, âge « 0 j », initiale du responsable.
- Téléphone, WhatsApp, type, ville, prochaine action n'apparaissent **qu'au survol** ; la carte grandit et pousse les suivantes.
- Cibles : case 16 × 16, menu 24 × 24, appel 17 × 30, devis auto 26 × 26.
- Menu d'une carte : Ouvrir, Planifier une relance, Marquer perdu.

### 1.5 Tableau

14 colonnes, dans l'ordre : case, Lead, Stade, Score, Téléphone, Ville, Facture, Canal, Responsable, Priorité, Relance, Prochaine activité, Tags, Actions.
- Contenu 1 906 px (x = 276 à 2 182) pour 1 128 visibles : **Responsable est coupée ; Priorité, Relance, Prochaine activité, Tags et Actions sont hors écran.**
- Lignes de 53 px ; première à y = 251 ; 11 lignes entières visibles, la 12ᵉ coupée (9 quand le bandeau d'erreur est là). 200 lignes, puis « Charger plus (112 restants) ».
- En un clic sur la ligne visible : case 18 × 18, nom, appel 14 × 14, WhatsApp 14 × 14 (seulement si renseigné), étape, téléphone, facture. Hors écran : priorité, relance, tags, perdu, Éditer, Parcours, Devis auto, Archiver.
- Tri sur Lead, Stade, Score, Téléphone, Ville, Canal, Responsable, Priorité, Relance. **Pas sur Facture ni Prochaine activité.** Premier clic sur Score : croissant (18, 18, 24), donc les moins bons d'abord.
- Affichage « Plat » ou « Par étape ».

### 1.6 Recherche

« ess » : 0,4 s avec 50 leads chargés, 1,7 s avec 312 (69 résultats), 15,5 s avec 1 530 (254 résultats, une mesure). Aucune requête réseau : la recherche ne porte que sur ce qui est déjà chargé. Sans résultat : « Aucun lead actif ne correspond à « zzqqxx ». Chercher aussi dans les leads archivés » ; ce texte s'affiche aussi quand 50 leads seulement sont chargés, et il est centré sur la largeur totale du tableau, donc décalé à droite. (`adm-recherche-vide`)

### 1.7 Sélection et actions de masse

Barre en bas (y ≈ 811 à 863), qui recouvre les dernières lignes : Étape, Archiver, Exporter Excel, Plus (Canal, Priorité, Tag, Relance, Planifier activité, Perdu, WhatsApp en masse, Restaurer), Désélectionner. Le Directeur a en plus « Responsable » et « Supprimer ». (`com-selection`, `adm-selection`, `adm2-masse-plus`)

### 1.8 Quand la liste ne répond pas

Vu une fois en vue liste (Commercial) : toute la page est remplacée par « Erreur : Le serveur met plus de temps que prévu à répondre. Réessayez dans un instant. » et un bouton « Réessayer » de 81 × 26 px. Plus de recherche, ni « + Nouveau lead », ni sélecteur de vue. (`dlg-liste-vue-liste`)

## 2. La fiche, 1440 × 900 (Commercial)

Lead A : résidentiel rempli, avec un devis. Lead B : presque vide. Lead C : industriel. Captures `com-fiche-res`, `com-fiche-vide`, `com-fiche-pro`.

### 2.1 Mesures

| | A | B | C |
|---|---|---|---|
| Étape affichée (adresse directe) | 12,8 s | 16,9 s | 8,7 s |
| Réseau calme | 27,8 s | 29,0 s | 17,3 s |
| Requêtes (dont API) | 212 (39) | 239 (66) | 218 (45) |
| Champs à l'écran, sections ouvertes par défaut | 37 | 46 | 75 |
| **Champs visibles sans défiler** | **5** | **5** | **5** |
| Champs remplis | 4 | 3 | 7 |
| Colonne centrale : hauteur / visible (px) | 3 193 / 732 | 3 515 / 732 | 6 734 / 732 |
| Boutons et liens | 79 | 56 | 83 |

Appels les plus lents : la fiche elle-même 11,0 s (**demandée deux fois**), `historique/` 8,6 s, `favoris` 8,9 s, `assignable-users/` 7,9 s ; sur B `motifs-perte` 11,7 s, `appointments` 11,0 s, `stock/produits` 10,6 s.

### 2.2 Zones

Barre de titre « Lead — nom » à y = 141 (au-dessus, ~90 px presque vides, une seule étoile), puis trois colonnes de 732 px à partir de y = 193 :

| Colonne | Largeur | Contenu |
|---|---|---|
| Gauche, identité | 288 px | bandeaux (client lié, doublons), nom, ville, étape, score, téléphone, e-mail, carte, responsable / prochaine action / relance, pastilles, calepinage, canal, dernier échange, WhatsApp, Devis auto, calepinage, « … » |
| Centre, champs | 464 px | 7 sections et leurs onglets |
| Droite, contexte | 384 px | 6 onglets sur deux rangées (Historique, Devis, Playbook, Activités, Pièces, Visite), « Ajouter un point de contact », 6 filtres, note, journal |

- Les colonnes finissent à y = 925 pour un écran de 900 : la page défile de 25 px **en plus** des trois colonnes et du journal, soit jusqu'à **5 défilements imbriqués**. Le journal montre 260 px pour 1 397 px de contenu : 2 à 3 entrées.
- **WhatsApp n'est pas à côté du téléphone** : il est plus bas dans la colonne de gauche, hors écran sur A (y = 1 051) et B (y = 941), visible sur C (y ≈ 777).
- Le téléphone est un lien de 255 × 21 px (y = 516 à 531) écrit « 212647899332 », sans « + » ni espaces.
- « Relance le » existe deux fois (gauche et centre) ; le responsable trois fois. La prochaine action affiche une date brute : « Relance commerciale — 2026-12-21 ».

### 2.3 Sections du centre, dans l'ordre

| Section | État par défaut | Hauteur | Champs |
|---|---|---|---|
| Contact | repliée si complète (✓) | | |
| Suivi commercial | ouverte | 1 226 à 1 783 px | 17 |
| Professionnel (C seulement) | ouverte | 3 832 px | 48 |
| Profil énergétique (factures) | repliée si ✓ (A, C), ouverte sur B | 653 px | 9 |
| Questionnaire d'appel | repliée si ✓ | | |
| Toiture & site | ouverte | 387 à 455 px | 10 |
| Visite technique | ouverte | 327 à 487 px | 3 |
| Compléments | ouverte | 395 px | 5 |

- Onglets de sections : **3 sur 7 visibles** ; « Visite technique » et « Compléments » sont à x = 1 314 à 1 594 alors que la colonne finit à 1 024.
- L'onglet surligné est décalé d'un cran : clic sur « Compléments » → « Visite technique » surligné ; saisie dans Contact → « Suivi commercial » surligné. (`g-3-email-loin`, `e-7`, `g-2-email`)
- « Suivi commercial » commence par les relances automatiques (6 boutons chacune), l'historique en bref et « Ce qui s'est passé », avant les champs. L'historique est donc montré trois fois.
- Le journal est dominé par des lignes automatiques « Conception recalculée », présentées comme des notes.

### 2.4 Textes et chiffres qui se contredisent

- Lead A : « Montant estimé 53 000 MAD » à gauche (pris du devis), champ « Montant estimé (MAD) » vide au centre. (`adm-fiche-res-d2`)
- Lead A : la dernière note écrite par une personne dit « 5,68 kWc », la pastille « 7,10 kWc devisés ». L'explication (« Panneaux posés 8 → 10 », à la même minute) est dans une ligne automatique.
- Lead B : « à corriger : le champ « Facture hiver » de la fiche du lead », alors que le champ s'appelle « Facture mensuelle (MAD/mois) ».
- Lead A : toast « Le serveur met plus de temps que prévu à répondre. Réessayez dans un instant. » posé sur le journal, sans dire ce qui a échoué.

### 2.5 Nombre de clics, fiche ouverte

| Geste | Clics | Détail |
|---|---|---|
| Écrire une note | 2 | le champ (351 × 79 px), puis « Noter » ; **sur A il faut d'abord défiler la colonne de droite**, voir 2.6 |
| Changer l'étape | 2 | l'étape (255 × 44), puis le choix |
| Appeler | 1 | le numéro |
| Facture d'hiver | 2 | onglet « Profil énergétique » (il ouvre la section si elle est repliée, vérifié sur A), puis le champ ; sans l'onglet, sur B, le champ est ~750 px sous le bas de l'écran |
| Écrire sur WhatsApp | 1 | après défilement de la colonne de gauche sur A et B |

### 2.6 La carte « Conception » arrive tard et chasse la note

Lead A, colonne de droite : à l'ouverture, le champ de note est à y = 432. Quand le calcul arrive (entre 10 et 14 s chez le Directeur, entre 19 et 23 s chez le Commercial), une carte « Conception » s'insère **au-dessus** et pousse la note à **y = 1 515, soit 1 083 px plus bas, hors écran**, avec les onglets et le journal. Celui qui allait cliquer dans la note clique dans la carte. Même position chez les trois comptes. (`com-conception-A`, `resp-fiche-res`)
La carte montre deux colonnes très étroites, au texte de 11 à 12 lignes aligné à droite, avec deux jeux de chiffres : ceux de la conception (5 689 MAD/an, 4,3 ans) et « Le devis […] porte encore 5 694 MAD par an et un retour de 4,2 ans ».

### 2.7 Un échec de chargement s'affiche comme « rien »

Lead D ouvert depuis la liste pendant des 502 : bandeau « La fiche n'a pas pu être relue : certaines informations peuvent manquer ou ne plus être à jour. », mais aussi, au centre, « Aucun échange enregistré pour l'instant. » et, à droite, « Aucune activité pour le moment. ». Le même lead, chargé sans échec, montre « Dernier échange 21/12/2026 ». (`dlg2-dialogue`, `mob-dialogue`)

### 2.8 Ouvrir depuis la liste

- La fiche s'ouvre dans une fenêtre de 1 382 × 846 px par-dessus la liste : l'étape est dans la page en 1,7 à 4,2 s, contre 8 à 19 s par adresse directe (9 ouvertures). Le contenu devient lisible plus tard, voir 2.9. Centre de 708 px au lieu de 464 ; colonne centrale de 1 864 px sur D (vide) : environ deux champs par rangée.
- Elle ajoute « ◀ 1 / 3 ▶ » pour passer au lead suivant. La fermer par la croix rend la liste avec sa recherche et sa vue. (`dlg2-retour`).
- Un clic sur un onglet de section, en adresse directe, fait aussi glisser la page de 142 px : la barre de titre disparaît et une bande vide de ~117 px reste en bas. (`dlg2-facture-1clic`)

### 2.9 Squelette par-dessus la fiche prête

L'étape est dans la page avant d'être lisible : 4 s après son apparition, la fiche est encore à demi transparente sous un squelette gris (`adm-fiche-res`).

## 3. Créer, enregistrer, se tromper (lead créé pour l'essai, Commercial)

### 3.1 Création

- « + Nouveau lead » ouvre une fenêtre de 1 382 × 846 px : **57 champs sur une page**, 2 382 px de contenu pour 727 visibles ; un seul obligatoire (Nom). (`c-1-nouveau`)
- **Canal est prérempli « Visite/Walk-in »** et enregistré sans que personne l'ait choisi (`canal: walk_in` dans la requête), puis montré comme un fait dans la liste et la fiche.
- Les libellés WhatsApp, Ville, Email (y = 260) touchent le champ du dessus (bas à 253) ; la page bouge quand un message apparaît.
- Sans nom : « Nom requis » sous le champ, aucune requête. E-mail faux : « Email invalide » sous le champ, aucune requête. Téléphone : « Forme normalisée : +212600112299 », mais affiché ensuite « 212600112299 ».
- Création : 201 en 1,25 s. La fenêtre se ferme, le lead est premier de la liste, **sa fiche ne s'ouvre pas**. Huit relances automatiques sont programmées aussitôt.

### 3.2 Enregistrement automatique

- Après la dernière frappe, **rien n'indique pendant ~1,6 à 2,0 s que la valeur n'est pas enregistrée** ; puis « Enregistrement… » en haut à droite, requête PATCH de 1,2 à 1,9 s (le seul champ modifié), et « ✓ Enregistré » à ~3,5 s au total.
- Étape : 200 en 0,95 s, toast « Lead « … » → Contacté — Annuler », score 34 → 44.
- Note : 201 en 0,9 s, dans le journal 2,0 s après le clic, champ vidé.
- Sur un 502 : « ⚠ Non enregistré — Réessayer », toast « Échec d'enregistrement — réessayez. », nouvelle tentative seule après ~1,5 s.

### 3.3 Erreur de saisie sur une fiche existante (e-mail « pas-un-email »)

- Aucun contrôle à l'écran : le refus vient du serveur (400), ~4,2 s après le début de la frappe.
- Il s'affiche à trois endroits : sous le champ « Saisissez une adresse e-mail valide. » ; en haut à droite, coupé : « ⚠ Section « Contact » — Non enregistré — « Email … » ; en toast « Non enregistré — « Email » : Saisissez une adresse e-mail valide. (+ 1 autre) ». (`g-2-email`)
- **« (+ 1 autre) » est faux** : un seul champ est en cause (vu 3 fois, aussi avec un nom vidé).
- **Un champ faux bloque tous les autres** : la facture (1234), la note générale puis la taille souhaitée, saisies ensuite, partent avec l'e-mail et sont refusées ensemble. Le message ne nomme que l'e-mail. Tout passe une fois l'e-mail corrigé.
- L'e-mail faux s'affiche en lien dans la colonne de gauche, comme s'il était enregistré. Deux sections plus bas, le champ fautif est à 2 407 px au-dessus : seul le message coupé reste. (`g-3-email-loin`)
- Nom vidé : « Ce champ ne peut être nul. » (à la création : « Nom requis ») ; le titre devient « Lead — ». (`h-1-nom-vide`)
- Quitter avec une erreur : « Abandonner les modifications ? L'enregistrement a échoué. […] » Rester / Abandonner. (`g-5-fermer`)

## 4. Différences entre les trois comptes

| | Directeur | Commercial responsable | Commercial |
|---|---|---|---|
| Leads à l'ouverture | tous | tous (1 530) | « Mes leads » déjà actif, 312, tous à lui |
| Supprimer (ligne et masse) | oui | non vu | non |
| Responsable en masse | oui | non regardé | non |
| Archiver, Exporter Excel, Importer, WhatsApp en masse | oui | non regardé | **oui** |
| Menu « Leads site web » | oui | oui | non |
| Menus « Attribution des leads » et « Cockpit d'équipe » | oui | oui | **oui** |
| Champ de recherche générale en haut | icône | champ large | icône |
| Nombre sur « … » (doublons) | 71 | | 10 |

- **La fiche est la même pour les trois** : 37 champs, 79 boutons et liens sur A, mêmes sections, mêmes onglets. Menu « … » identique chez Directeur et Commercial : Appeler, Demander à l'assistant, Envoyer un questionnaire, Relancer la cadence, Arrêter la cadence, Archiver. (`adm-menu-fiche`, `com-menu-fiche`)
- Seule différence vue : le responsable est grisé chez le Commercial, en noir chez les deux autres.

## 5. Téléphone, 390 × 844 (Commercial)

### 5.1 Liste

- Aucun débordement horizontal de la page (390 / 390).
- **Vue liste : une carte par lead de 358 px de haut, pour 472 px visibles : 1,3 lead à l'écran**, 18 394 px pour 50 leads. La carte ne dit que : nom, étape, relance, actions. Ni ville, ni facture, ni numéro, ni score. Le reste est du vide. (`mob-liste-vue-liste`)
- L'icône d'appel y fait **14 × 14 px**, sous le nom ; WhatsApp absent. En kanban, elle fait 44 × 44.
- Kanban : 1 288 px pour 353 visibles, une colonne et demie ; case 16 × 16, menu 24 × 24.
- **Quand une page échoue, le code HTML de l'erreur occupe 410 px sur 844** ; il reste ~110 px de kanban. (`mob-liste-defaut`)
- Recherche : la loupe ouvre un champ qui **dépasse du bord droit**, et le curseur n'y va pas : trois lettres tapées aussitôt n'est écrit nulle part. Il faut toucher une seconde fois. (`mob2-recherche`)
- Filtres : panneau de 320 px, les 7 raccourcis puis les listes ; utilisable, cibles de 44 px. (`mob2-filtres`)
- **La touche Retour du téléphone ne ferme pas la fiche : elle quitte la liste** (arrivée sur « Mes applications », `/apps`). Ouvrir un lead n'ajoute rien à l'historique (4 entrées avant, 4 après). Lors d'un autre passage, Retour a ramené à la page d'avant, avec rechargement complet. (`mob2-retour`, `mob-retour`)

### 5.2 Fiche

| | A | B | C |
|---|---|---|---|
| Hauteur (px) pour 518 visibles | 5 940, puis 7 162 avec la carte Conception | 6 186 | 9 934 |
| Soit, en écrans | 11,5 puis 13,8 | 11,9 | 19,2 |
| Champs visibles à l'arrivée | 0 | 0 | 0 |
| Cibles de moins de 44 px | 42 sur 116 | 36 sur 102 | 66 sur 158 |

- Aucun débordement horizontal ; tout est empilé : identité, sections, puis contexte (onglets à y = 5 424 sur A).
- **Barre du pouce Appeler / WhatsApp / Note, toujours visible (60 px)** : la note est à un toucher, curseur dedans (`mob4-note`). C'est le meilleur geste de l'écran, à garder.
- Étape : 2 touchers, choix de 44 px. (`mob4-etape`)
- Le contenu ne dispose que de 518 px sur 844 : barre haute, bande vide avec l'étoile, titre, barre du pouce et barre d'applications prennent le reste. Après un toucher sur un onglet, ~160 px vides s'ajoutent sous la barre du pouce. (`mob4-facture`)
- « Suivi commercial » fait 2 331 px sur A : chaque relance prend trois rangées de boutons. (`mob4-A-1400`)
- Cibles petites : numéro 21 px de haut, « Effacer la date » 20 px de large, « Fermer » 30, cases 13, champs 40.
- Squelette gris encore affiché ~8 s après l'ouverture depuis la liste, alors que « Note » répond déjà dessous, sans que rien ne se voie. (`mob2-note`, une fois sur deux)

## 6. À vérifier (non prouvé)

- Origine des 502 : le serveur d'essai, partagé, ou le produit. Vus à chaque série de passages (liste, fiche, enregistrement). Seul **leur affichage** est un constat.
- Les durées en production, sans tunnel.
- `POST /reporting/problemes-client/` envoyé 14 fois en ouvrant B : contenu non examiné.
- Boutons de masse et modification du responsable chez le Commercial responsable : non essayés. Responsable grisé chez le Commercial : non cliqué.
- Kanban sur téléphone sans bandeau d'erreur ; clavier virtuel ouvert ; vrai téléphone.
- `/crm` est la page « Clients », pas les leads : 33 clients en 8,1 s ; lors d'un passage précédent, squelette vide au bout de 25 s.
- Non essayé, par consigne : archiver, supprimer, envoyer un WhatsApp, raccourcis clavier d'étape.

## 7. Les 15 irritants les plus coûteux pour une journée sur ces deux écrans

1. **Attendre.** Première carte de la liste à 10 à 24 s, fiche par adresse directe à 8 à 19 s, réseau calme à 8 à 29 s, 190 à 240 requêtes (tunnel compris). La liste est chargée en entier, 50 par 50.
2. **La note se dérobe.** Le geste le plus fréquent (45 %) : la carte Conception arrive 10 à 23 s après l'ouverture et pousse le champ de y = 432 à 1 515, hors écran.
3. **Un champ faux bloque tous les autres.** E-mail invalide : facture, note générale et taille refusées ensemble (400), un seul champ nommé, et « (+ 1 autre) » qui n'existe pas.
4. **Chiffres faux pendant le chargement.** Pipeline 50 → 1 530, « Contacté 0 », montants divisés par 4, sans avertissement.
5. **Recherche partielle.** Elle ne porte que sur les leads déjà chargés et répond « Aucun lead actif ne correspond » avec 50 leads sur 1 530 ; 15,5 s une fois tout chargé (une mesure).
6. **5 champs visibles sur 37 à 75**, dans une colonne de 3 193 à 6 734 px ; 3 onglets sur 7 visibles, surlignage décalé d'un cran.
7. **Tableau trop large.** 1 906 px pour 1 128 : Relance, Prochaine activité, Priorité et Actions hors écran.
8. **Un échec qui ressemble à du vide.** « Aucune activité pour le moment. » sur un lead qui a des échanges ; page de liste entièrement remplacée par une erreur ; code HTML brut affiché (410 px sur téléphone).
9. **Kanban muet.** Nom et montant coupés sur 184 px ; téléphone, ville, prochaine action seulement au survol, qui déplace les cartes ; « Froid » coupée.
10. **Téléphone : 1,3 lead par écran** (358 px par carte), sans ville, facture ni numéro ; fiche de 11 à 19 écrans.
11. **Téléphone : Retour quitte la liste** au lieu de fermer la fiche.
12. **WhatsApp loin du numéro**, hors écran sur 2 fiches sur 3 (y = 941 et 1 051) ; numéro sans « + » ni espaces, 21 px de haut.
13. **Création : 57 champs, 3,3 écrans**, canal « Visite/Walk-in » enregistré sans choix, et la fiche du lead créé ne s'ouvre pas.
14. **Journal noyé** : 2 à 3 entrées visibles (260 px sur 1 397), dominées par « Conception recalculée » ; l'historique est montré à trois endroits.
15. **Petites cibles** : 102 sur 114 sous 44 px sur la fiche ; appel et WhatsApp de 14 × 14 px dans la liste ; vues de 34 × 22 sans texte ; cinq défilements imbriqués.

### À ne pas casser

Étape en 2 clics avec « Annuler » ; enregistrement automatique avec « ✓ Enregistré » et nouvelle tentative seule ; question avant de quitter avec une erreur ; barre du pouce sur téléphone ; ◀ ▶ entre leads et recherche conservée au retour ; ouverture depuis la liste, plus rapide que par adresse directe ; bandeau des doublons ; bascule de vue en 0,3 à 0,75 s ; recherche des archivés proposée quand rien n'est trouvé.

### État laissé sur l'ERP d'essai

Un seul lead créé et modifié (n° 2312, préfixe `CRM-`). Aucun autre lead modifié, rien d'archivé ni supprimé.
