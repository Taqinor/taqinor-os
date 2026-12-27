# Lane « crm-solaire » — fiche et liste dans les CRM et outils des installateurs solaires

## Round 1 — 27/12/2026

**Cherché** : OpenSolar, Aurora Solar, Enerflo, Solo, JobNimbus, plus Sunbase, SPOTIO, SalesRabbit, Solargraf, Reonic,
Solteo. **Compte** : 21 recherches web (sur 25), 43 pages lues en direct, 11 captures regardées à l'écran. Toutes les
lectures datent du 27/12/2026. Round 1 : tout est neuf, rien à « confirmer ».

**Solidité.** Sources = presque toutes des pages d'éditeur (intéressées). Les pages texte ont été lues par WebFetch, qui
les convertit et les résume : les citations entre guillemets viennent de cette conversion. Les captures ont été vues
directement. Aucune étude indépendante ni avis détaillé n'a pu être lu (G2 et Capterra refusent).

Étiquettes : **F** fonctionnalités, **U** facilité d'usage, **B** beauté.

### Constats — la fiche

**CS-1 [F] La fiche solaire se découpe en « dossier » + onglets, l'identité restant en tête.**
Enerflo : liens rapides, équipement (taille du système, suppléments), boîte équipe, puis onglets Deal Feed / Details /
Files / Notes et boîte Tâches ([Install Tracker](https://intercom.help/enerflo/en/articles/12714457-using-the-install-tracker-page)).
Solo : quatre sections en menu latéral (client, projets, documents, « Insights »)
([walkthrough](https://help.gosolo.io/customer-page-walkthrough)). JobNimbus : en-tête (nom, cartes contacts, champs
épinglés), panneau droit repliable (photo, adresse, détails, tags), menu gauche d'onglets
([navigate jobs](https://support.jobnimbus.com/how-do-i-navigate-jobs)). Solidité : bonne (centres d'aide).

**CS-2 [U] Chaque utilisateur choisit ce qui est en tête, sans toucher au compte.**
JobNimbus : champs épinglés propres à chaque utilisateur, widgets déplaçables, mise en page « save to your user
profile », panneau droit replié par la touche `]`, réglage « hide empty fields » et mode édition permanente
([source](https://support.jobnimbus.com/how-do-i-navigate-jobs)). Masquer les champs vides répond directement au
problème des 228 champs de TAQINOR.

**CS-3 [F] La fiche « solaire » ajoute au CRM généraliste un bloc énergie visible : fournisseur, facture, kWh.**
Illustration Sunbase « Solar-Ready Customer Record » : nom + statut, téléphone, e-mail, adresse, photo de la maison ;
étape et responsable ; puis une ligne fournisseur d'électricité / facture moyenne par mois / kWh mensuels avec mini
histogramme ; puis source, dernier contact, prochaine étape ; rendez-vous ; montant et taille du devis
([image](https://irp.cdn-website.com/5cb12704/dms3rep/multi/opt/Solar+CRM+Solar-Ready+Customer+Record-1920w.webp),
[page](https://www.sunbasedata.com/solar/solar-crm-software)). **Illustration marketing, pas une capture du produit** :
vaut comme hiérarchie proposée, pas comme preuve de fonctionnement.

**CS-4 [F] La note et l'action assignée sont deux objets distincts.**
Enerflo : une tâche a un responsable, une échéance et des notifications ; une note est « for information that doesn't
need notifications » et porte une case « visible client »
([source](https://help.enerflo.io/en/articles/12718315-tasks-vs-notes-differences-and-when-to-use-each)). Les deux
s'ajoutent depuis la page de synthèse du lead.

**CS-5 [F] Historique horodaté des étapes et des devis, consultable par le commercial.**
Enerflo : onglet History (création du devis, finalisation, changements d'étape), à 3 clics (menu ⋯ > Deal Details >
History) ([source](https://help.enerflo.io/en/articles/15810196-how-to-view-a-deal-s-history-proposal-creation-date-more)).
JobNimbus : frise des dates d'atteinte de chaque étape, désactivée par défaut ; fil d'activité filtrable par type, dont
« Note » seul ([source](https://support.jobnimbus.com/how-do-i-navigate-jobs) et capture « Filter menu » de la même page).

**CS-6 [F] Le propre du solaire : l'épingle sur le toit, distincte de l'adresse écrite.**
Enerflo : « Confirm Location » sous l'image du site, épingle déplaçable, coordonnées saisissables, option pour garder les
coordonnées manuelles ; raison donnée : la conception a besoin de la bonne image, et certains outils n'autorisent plus le
déplacement après demande de design
([source](https://help.enerflo.io/en/articles/12789316-how-to-adjust-customer-location)). Solo : épingle modifiable sur
carte ou par lat/long, et changer l'adresse ne déplace pas l'épingle
([source](https://help.gosolo.io/customer-page-walkthrough)). OpenSolar 3.8 : démarrer un projet par coordonnées dans la
barre de recherche ([3.8](https://www.opensolar.com/product-updates/release-3-8/)) ; 3.13 : depuis un lien Google Maps
([3.13](https://www.opensolar.com/product-updates/release-3-13/)).

**CS-7 [F] Un contact peut porter plusieurs projets ; les produits le gèrent mal quand c'est implicite.**
Enerflo demande de créer deux leads pour deux projets à la même adresse, car « only one deal per lead can be fully
completed » ([source](https://help.enerflo.io/en/articles/12785929-creating-two-separate-projects-at-the-same-address)).

### Constats — la donnée d'énergie et la double saisie

**CS-8 [F] La consommation vit dans un « profil de consommation » du projet, que devis et conception relisent.**
Enerflo : le graphe du devis lit le profil ; pour changer, on modifie le profil puis on met à jour le prix ; mois réels en
vert, estimés en gris
([source](https://help.enerflo.io/en/articles/12773870-monthly-consumption-graph-in-proposal)).
Aurora (API) : « Consumption Profiles » par projet, entrées annuelles et en facture, dépôt de facture avec OCR
([llms.txt](https://docs.aurorasolar.com/llms.txt)).

**CS-9 [F][U] La saisie accepte plusieurs formes : kWh, facture, fichier compteur, photo de facture.**
Solargraf : factures mensuelles ou annuelles, ou fichier Green Button, puis graphe immédiat ; appareils futurs ajoutés un
à un avec « inclus dans la facture actuelle ? »
([source](https://www.solargraf.com/help-center/article/consumption-profile)). OpenSolar : import de données compteur au
pas de 5 minutes ([3.14](https://www.opensolar.com/product-updates/release-3-14/)) ; dépôt de la facture depuis le
téléphone ([3.12](https://www.opensolar.com/product-updates/release-3-12/)).

**CS-10 [U] L'argument central contre la double saisie : « une adresse et une facture ».**
Aurora Sales Mode : démarrer avec « an address and one bill », modèle 3D en « under 10 seconds » (affirmation éditeur,
non vérifiée) ([page](https://aurorasolar.com/sales-mode)). Enerflo + Arcadia : les commerciaux saisissaient les kWh à la
main ; les tarifs et usages sont désormais « automated through Arcadia's API »
([récit client, intéressé](https://www.arcadia.com/customer-stories/enerflo)). Aucun équivalent au Maroc n'est apparu.

**CS-11 [U] Passage CRM → devis : les champs suivent, les mises à jour reviennent.**
SalesRabbit : l'intégration SOLO pré-remplit le devis avec les données du lead et renvoie les mises à jour sur le lead ;
les notes et photos du prospecteur « travel with the appointment »
([page](https://salesrabbit.com/best-sales-app-for-solar-companies)).

### Constats — la liste et le pipeline

**CS-12 [F] Vues nommées en onglets, avec compteur, sur la même liste.**
OpenSolar : All Projects · Kanban · Unsold · Sold · Installed · Others · « + Add View », chacun avec son nombre ; bascule
table / kanban ; vues personnalisées enregistrables
([page](https://www.opensolar.com/project-management-crm/),
[capture](https://i0.wp.com/www.opensolar.com/wp-content/uploads/2026/08/Projects-and-customer-management.png)).
SPOTIO : « My Filters » enregistrés, filtres empilables
([source](https://support.spotio.com/hc/en-us/articles/360018823493-Web-App-How-to-Use-the-Pipeline-List-Views-on-Web)).

**CS-13 [F] La carte de kanban solaire montre d'abord le toit.**
OpenSolar (capture produit) : vue aérienne du toit avec les panneaux, adresse, nom du client, priorité (menu direct sur la
carte), étiquettes (Residential, Sold), type, numéro, avatar. La variante du visuel d'accueil est plus légère : image,
adresse, nom, pastille « High », « Updated 1h ago », avatar
([image](https://i0.wp.com/www.opensolar.com/wp-content/uploads/2025/12/Great-designs-and-proposals-work-better-connected-to-a-CRM.jpg)).

**CS-14 [F][U] La carte de kanban dit depuis combien de temps le dossier n'a pas bougé.**
JobNimbus : rangée du bas = jours dans le statut courant, tâches faites / totales, pièces jointes, échéance, avatars ; le
reste du contenu est choisi par l'utilisateur
([source](https://support.jobnimbus.com/what-are-cards-and-lists)). SPOTIO : nom, adresse, dernière mise à jour,
propriétaire, valeur, nombre de visites ; bouton + par colonne
([source](https://support.spotio.com/hc/en-us/articles/360018823493-Web-App-How-to-Use-the-Pipeline-List-Views-on-Web)).

**CS-15 [F] Les colonnes du kanban portent compte et totaux.**
JobNimbus iOS : « Estimating 3 » avec total devis et total facturé sous le titre (capture, article ci-dessus). SPOTIO :
valeur totale par étape ([source](https://support.spotio.com/hc/en-us/articles/360009995493-reading-the-pipeline)).

**CS-16 [F] La table se configure : colonnes choisies, tris par date métier, recherche large.**
OpenSolar 3.8 : colonne « Localité », tri par date de vente, recherche par ville et code postal (bug corrigé : le code
postal ne remontait rien) ([3.8](https://www.opensolar.com/product-updates/release-3-8/)). SPOTIO : choix et ordre des
colonnes, dates automatiques (changement d'étape, activité récente), actions groupées, export. Solargraf, contre-exemple :
4 colonnes au plus en plus de Actions et Adresse, tri par date de création seulement, 10/20/50 par page
([source](https://www.solargraf.com/help-center/article/projects-page), datée 2023 d'après la recherche).

**CS-17 [F] Filtres utiles : ancienneté sans activité, nombre de visites (zéro compris), raison de perte.**
SPOTIO ([liste](https://support.spotio.com/hc/en-us/articles/360018823493-Web-App-How-to-Use-the-Pipeline-List-Views-on-Web)) ;
carte colorée par étape, dernier résultat, raison de perte, territoire, utilisateur, source, avec légende chiffrée, un
seul critère à la fois, vide = blanc
([colorisation](https://support.spotio.com/hc/en-us/articles/360016333094-colorization-enhance-your-map)).

**CS-18 [U] « Ma fiche a disparu » est un piège documenté des filtres cachés.**
JobNimbus publie deux articles : statut archivé = fiches masquées sans message dans la liste contacts (retirer le filtre
dans Customize) ; filtres de tableau « statiques » (tout le monde) distincts des « dynamiques » (moi) ; le filtre
Commercial lit un champ différent de « Assigné », donc une fiche assignée peut rester invisible
([archivage](https://support.jobnimbus.com/why-did-a-contact-disappear-from-my-view-after-i-changed-its-status),
[filtres](https://support.jobnimbus.com/how-do-i-use-board-filters)).

**CS-19 [F] Sortir un dossier du pipeline = statut « en attente » avec motif, jamais suppression.**
Enerflo : menu « Active » à côté du nom > On Hold, motif éventuellement obligatoire, retrouvable par filtre
([source](https://help.enerflo.io/en/articles/12718261-how-to-place-a-deal-on-hold-to-remove-from-the-pipeline)).

**CS-20 [F] Fil « tous mes projets » : activité + actions en retard, avec points non lus.**
OpenSolar : onglets Feed / Actions, « See all overdue actions », chaque ligne = action, personne, adresse, ancienneté en
pastille rouge (« 2 days ago ») ou ambre (« Yesterday »)
([action-management](https://i0.wp.com/www.opensolar.com/wp-content/uploads/2026/08/Action-management.png)). Actions
auto-assignées par rôle selon le workflow ([page](https://www.opensolar.com/project-management-crm/)).

**CS-21 [F] Score et « prochaine action » expliqués (Reonic, affirmation éditeur).**
Un score unique avec sa décomposition, tri et filtre par seuil ; « One recommended next action » par projet
([page](https://reonic.com/en-gb/ai-sales/)). Précision et pondération non publiées.

**CS-22 [F] Rôles : la visibilité « mes fiches / équipe / société » explique beaucoup de « je ne vois rien ».**
Enerflo ([source](https://help.enerflo.io/en/articles/13172553-why-can-t-i-view-leads-and-projects-in-enerflo-and-how-do-i-fix-it)).

### Constats — téléphone et terrain

**CS-23 [U] Sur téléphone : modifier le client et l'étape, déposer la facture, partager le devis par WhatsApp.**
OpenSolar 3.12 (15/10/2026) ([source](https://www.opensolar.com/product-updates/release-3-12/)) ; 3.10 (Inde) : message
WhatsApp modèle préparé avec le lien, que l'utilisateur relit puis envoie
([3.10](https://www.opensolar.com/product-updates/release-3-10/)).

**CS-24 [U] Le mobile reconnaît l'appelant et répare sans cesse vitesse et gestes.**
JobNimbus Mobile : identification de l'appelant avec le nom du client ; notes de version 2026 : recherche carte
améliorée, historique des contacts très actifs corrigé, contact principal ouvert en un toucher sur iPad
([App Store](https://apps.apple.com/us/app/jobnimbus-mobile/id1571207100)). Le kanban iOS montre une colonne à la fois,
points de pagination en bas (capture de l'article « cards and lists »).

**CS-25 [U] Hors ligne et plantages sont le point faible des applis terrain.**
SalesRabbit, notes de version 2025 : indicateur du nombre de leads restant à synchroniser ; plantages corrigés en
filtrant par champ personnalisé, en modifiant un lead, en faisant défiler la carte ; long chargement de la carte
([App Store](https://apps.apple.com/us/app/salesrabbit/id879884387)).

**CS-26 [F] Terrain porte-à-porte : créer un lead par appui long sur la maison et choisir son statut.**
Vu seulement dans un résumé de recherche (centre d'aide SalesRabbit ensuite refusé) : **non vérifié**, ne pas en tenir
compte dans le compte des constats. SPOTIO confirme en lecture directe la saisie de statut « by tap or voice »
([page](https://spotio.com/features/sales-pipeline/)).

### Écrans nommés (point B)

**CS-27 [B] OpenSolar — « Projects », vue Kanban.**
[Capture](https://i0.wp.com/www.opensolar.com/wp-content/uploads/2026/08/Projects-and-customer-management.png).
Fond blanc cassé ; titre + sous-titre ; rangée d'onglets à compteurs gris, onglet actif souligné bleu ; recherche,
sélecteur de workflow, « View Settings », « Apply Filters (1) » et « Clear All Filters » sur une ligne. Chaque colonne a un
filet coloré en haut (bleu, rouge, violet, vert) et une pastille de compte de la même teinte. Cartes aérées, l'image du
toit occupe près de la moitié ; adresse noire, nom en lien bleu, priorité ambre, étiquettes grises. La couleur est rare et
signifiante. Faiblesse : deux cartes par colonne à l'écran.

**CS-28 [B] OpenSolar — « All Projects » : fil d'activité.**
[Capture](https://i0.wp.com/www.opensolar.com/wp-content/uploads/2026/08/Documents-and-project-activity.jpg). Liste à une
colonne sous « TODAY » : pastille ronde (initiales, alerte ou photo), phrase « qui a fait quoi » en gras partiel, adresse
en lien, date en gris, point bleu pour le non lu. Très lisible, densité faible. La même image montre l'envoi de documents
avec pièces jointes cochables.

**CS-29 [B] OpenSolar — « Actions / Schedule / Activity ».**
[Capture](https://i0.wp.com/www.opensolar.com/wp-content/uploads/2026/08/Action-management.png). Trois segments ; table
Action / Assignee / Due Date / Shortcut ; échéance en pastille rouge (dépassée) ou verte, « Set Due Date » quand vide ; un
bouton raccourci par ligne (Schedule, Generate, Send) qui fait l'action au lieu de seulement la cocher.

**CS-30 [B] Aurora — Sales Mode, vue toit.**
[Capture](https://aurorasolar.com/wp-content/uploads/2026/11/greentech_rooftop_under_512kb.jpg). L'image aérienne est
l'écran entier ; barre fine en haut (marque de l'installateur, nom du design, icônes d'étapes, jauge 96 %), rail d'icônes à
gauche, un seul bouton « Done », boussole 3D. Arêtes orange et violettes, panneaux noirs. C'est une vue de conception, pas
une fiche : elle montre ce que vaut le toit quand on le met en grand.

**CS-31 [B] JobNimbus — fiche (« Dashboard » d'un job).**
[Capture](https://support.jobnimbus.com/hs-fs/hubfs/undefined-Nov-25-2026-08-30-22-5799-PM.jpeg). Trois zones : rail
gauche marine avec une quinzaine d'onglets ; centre en widgets (titre + rangée d'icônes d'action, tâches, activité, valeur
et encaissé) ; panneau droit photo, adresse (icônes carte / copier / modifier), sections repliables DETAILS / TAGS /
CONTACTS en lignes icône-libellé-valeur modifiables en place. Dense et gris ; les widgets vides (0,00, « No tasks ») prennent
beaucoup de place : à ne pas imiter.

**CS-32 [B] JobNimbus — tableau vide (web) et tableau iOS.**
[Web](https://support.jobnimbus.com/hs-fs/hubfs/undefined-Nov-18-2026-09-01-39-8938-PM.jpeg) : colonnes pâles à filet
sarcelle, compteur, « Empty column » centré ; propre mais plat.
[iOS](https://support.jobnimbus.com/hs-fs/hubfs/image-png-May-04-2026-04-37-25-5563-PM.png) : fond sarcelle, cartes blanches
à gros titre, sous-titre « tableau -> étape », avatar, puis icônes horloge (jours), coche (tâches), trombone (pièces).
Excellente lecture au pouce.

**CS-33 [B] Sunbase — « Pipeline » et fiche (illustrations).**
[Image](https://irp.cdn-website.com/5cb12704/dms3rep/multi/opt/Sunbase+Solar+CRM+Pipeline+-+Sales+Visibility-1920w.webp) :
étapes en frise horizontale avec compte, étape courante en orange ; activité en frise verticale (appel, visite, e-mail,
devis ouvert, relance) ; relance en retard en rouge. Illustration marketing (texte abîmé visible), valeur d'idée seulement.

### Fiche puis liste : synthèse

- **Fiche** : en tête nom, statut, téléphone, adresse, image ou épingle du toit, étape (menu direct), responsable ; puis
  énergie (facture, kWh, fournisseur) ; puis prochaine étape ; puis devis (montant, kWc) ; activité et notes à côté ; le
  reste en onglets ou sections repliables. Gestes en un clic vus : changer l'étape / le statut, changer la priorité,
  ajouter tâche ou note, ouvrir la carte, copier l'adresse.
- **Liste** : onglets de vues avec compteurs, recherche, un bouton filtre avec nombre de filtres actifs et « tout
  effacer », table ou kanban, carte colorée en option. Édition en ligne lue : priorité sur la carte OpenSolar ; tâches
  (assigné, échéance) dans la table d'actions. Aucune source lue n'a montré une édition de cellule dans la table des leads.
- **Clavier** : seul indice lu : `]` pour replier le panneau JobNimbus, et un champ de recherche globale marqué « ⌘K »
  sur la capture JobNimbus.

## Ce que TAQINOR devrait en retenir

1. En-tête stable : nom, ville, téléphone / WhatsApp, étape modifiable d'un clic, responsable, prochaine action (CS-1,
   CS-3, CS-13).
2. Juste dessous, un bloc énergie court (facture hiver / été, kWh, raccordement, batterie, équipements), source unique que
   le devis relit ; distinguer visuellement « déclaré » et « estimé » comme le vert / gris d'Enerflo (CS-8, CS-9).
3. Accepter la facture sous toutes ses formes (MAD, kWh, photo déposée depuis le téléphone) sans exiger de tout remplir
   (CS-9, CS-23).
4. Épingle toit séparée de l'adresse, posée en collant un lien Google Maps ou des coordonnées (souvent reçus par WhatsApp)
   (CS-6).
5. Masquer les champs vides par défaut et replier les blocs pompage / pro selon le type (CS-2, CS-31 contre-exemple).
6. Vues en onglets avec compteurs : « À travailler » par défaut, « Mes leads », « Froids », « Signés », « Archivés » ;
   filtres enregistrables (CS-12).
7. Ne jamais faire disparaître une fiche en silence : dire « 3 filtres actifs, N fiches masquées », bouton « tout
   effacer », et un seul champ « responsable » (CS-18).
8. Ligne / carte : nom, ville, facture, étape, responsable, « sans activité depuis N jours » ; vignette du toit seulement
   si l'épingle existe (GPS rempli sur 3 % aujourd'hui : ne pas bâtir la liste dessus) (CS-13, CS-14).
9. Filtre « sans activité depuis » et motif obligatoire pour sortir une fiche du travail courant (CS-17, CS-19).
10. Style : couleur réservée à l'étape et au retard, filet coloré par colonne, pastilles rouge / ambre / vert pour les
    échéances, le reste neutre (CS-27, CS-29).
11. Raccourcis : recherche globale au clavier ; aucun raccourci qui archive ou masque (CS-2 et règle maison).

## Non lu, et limites

- **Refusés (403), laissés** : support.opensolar.com (donc aucune page d'aide OpenSolar sur la page Manage, la liste ou le
  kanban), help.aurorasolar.com (saisie de l'énergie en Sales Mode non vérifiée), help.salesrabbit.com, capterra.com,
  g2.com, lafabriquedunet.fr (iColl), jobnimbus.com/blog.
- **Injoignables ou absents** (DNS, 404, 410) : www.jobnimbus.com/release-notes, jobnimbus.uservoice.com (410),
  sunbasedata.com sans « www », sollit.com (2Solar), solarpowerworldonline.com, help.srplus.salesrabbit.com, aide
  Solargraf hors trois articles lus par intermittence, pages Apple Sunbase et une première adresse OpenSolar.
- **Zones minces** : la liste des projets Aurora (rien de lu) ; Scoop Solar (résumés de recherche seulement, écarté) ; la
  fiche mobile elle-même (aucune capture) ; francophones (une seule page : Solteo, article tiers, sans capture de fiche :
  tableaux à colonnes, alerte de retard, mini-site client —
  [article](https://www.les-energies-renouvelables.eu/solteo-logiciel-installateurs-photovoltaique-pompe-a-chaleur/)) ;
  aucun avis d'utilisateur détaillé sur la facilité d'usage, aucune mesure de nombre de gestes ou de vitesse.

## Compte des constats

32 constats comptés (CS-26, non vérifié, est exclu) :
- **F** : 18 (CS-1, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 17, 19, 20, 21, 22).
- **U** : 9 (CS-2, 9, 10, 11, 14, 18, 23, 24, 25). CS-9 et CS-14 comptent aussi en F.
- **B** : 7 (CS-27 à 33).
