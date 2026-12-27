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

## Round 2 — 27/12/2026 (zoom)

**Cherché** : facilité d'usage vécue (avis, forums, HN, Product Hunt), fiche sur téléphone, outils francophones et
maghrébins, profil d'énergie et complétude, écrans vus, contre-arguments. **Compte** : 25 recherches (budget entier),
environ 40 pages distinctes lues en direct, 4 pages regardées à l'écran (fiches App Store de Reonic, Solteo et JobNimbus, une page d'aide Reonic). Lectures du
27/12/2026. Les « citations » de pages texte passent par la conversion WebFetch (résumé), pas par le HTML brut.

**Neuf contre confirmations** (par thème) : 14 thèmes traités, **8 nouveaux (57 %)** : liste de qualification à items
obligatoires, provenance et « prêt pour chiffrer », notes vocales, gestes rapides sur téléphone, saisie par assistant
WhatsApp, champs obligatoires contre-productifs, risque du masquage, voix d'utilisateurs. 6 confirmations : formes de
saisie de la facture, carte de liste (statut + ancienneté), hors-ligne, épingle et adresse de chantier distinctes,
passage à un tiers, filtres visibles. Le critère d'arrêt (≤ 5 %) n'est **pas** atteint.

### Constats — profil d'énergie et complétude

**CS-34 [F][U] Liste de qualification remplie pendant l'appel, avec items obligatoires.** Reonic : texte libre (kWh
annuels, occupants, échéance), choix unique, choix multiple, texte d'aide ; la liste ne peut pas être marquée complète
tant qu'un item obligatoire est vide ; les valeurs en texte dédié sont filtrables ; elles suivent jusqu'à l'offre
([source](https://docs.reonic.com/docs/en/settings-checklists-lead-qualification), page lue, éditeur).

**CS-35 [F] Chaque valeur a une origine, et « inconnu » dit ce qu'il bloque.** Méthode proposée par SurgePV : fourni par
le client / observé sur une source / vu par le commercial / supposé / en attente / rejeté ; états « prêt », « conditionnel »,
« preuve demandée » ; un champ énergie manquant bloque l'analyse de consommation, pas la relance
([source](https://www.surgepv.com/blog/6-tasks-sales-reps-can-complete-before-a-solar-designer-touches-the-project),
page lue ; article d'éditeur, prescriptif, aucun produit montré).

**CS-36 [F] Trois niveaux de consommation, sans étiquette par champ.** Reonic : kWh annuels (courbe synthétique), profil
dessiné à la main (12 mois), courbe mesurée (Linky en France, fichier pour le professionnel). La page ne décrit aucun
marquage « estimé / mesuré » à l'écran
([source](https://docs.reonic.com/docs/en/offers-plan-energy-consumption-custom-load-profile), page lue).

**CS-37 [U] La facture lue par IA est un brouillon à vérifier.** Reonic : taper par-dessus remplace la valeur lue ; on
vérifie d'abord la consommation totale (une moyenne mensuelle est une erreur courante) ; le prix au kWh **reste vide**
quand la facture a des tarifs à tranches
([source](https://docs.reonic.com/docs/en/offers-plan-energy-consumption-read-consumption-from-a-bill), page lue).
Rapprochement avec les tranches marocaines : inférence, non testée.

**CS-38 [F] La qualification ne retarde jamais la prise en main.** L'assistant WhatsApp de Reonic pose ses questions,
mais après un refus ou deux esquives il passe la main avec la liste de ce qui manque et « à confirmer » ; plusieurs
contacts au même numéro : il ne répond pas et laisse l'équipe trancher
([source](https://docs.reonic.com/docs/en/leads-whatsapp-lead-autopilot), page lue).

### Constats — liste

**CS-39 [F][U] Liste de leads : édition en cellule et filtres dits.** Reonic : s'ouvre en liste ; vues enregistrées qui
gardent leurs filtres ; archivés masqués par défaut ; responsable modifiable **dans la cellule** ; aucun résultat =
bouton « Clear all filters » ; ligne = nom, source, badges (dont tâches en retard), statut, score, reçu le, responsable
([source](https://docs.reonic.com/docs/en/leads-overview-lead-characteristics), page lue et vue). Corrige CS « aucune
édition de cellule lue » du round 1.

**CS-40 [F] « Perdu » n'est pas une colonne.** Reonic sépare l'issue (ouvert / gagné / perdu) de la place au kanban ;
rouvrir efface le motif de perte (même page). À ne pas recopier : effacer le motif fait perdre de l'historique.

**CS-41 [U] Carnet de contacts : survol et recherche large.** Recherche par nom, e-mail, téléphone, fragment d'adresse ;
filtres de dates qui persistent ; aperçu au survol avec téléphones et adresse
([source](https://docs.reonic.com/docs/en/crm-contacts), page lue).

### Constats — téléphone

**CS-42 [U] La fiche mobile offre l'action, pas le formulaire.** Reonic App : itinéraire, e-mail / SMS / WhatsApp, photos,
listes, notes, tâches, statut ([source](https://docs.reonic.com/docs/en/app-overview-navigation), page lue) ; appel par
balayage d'après la fiche App Store, appui long d'après la page des leads (les deux lues).

**CS-43 [U] Créer depuis le terrain en peu de champs.** Reonic : prénom, nom, e-mail, adresse obligatoires, téléphone
facultatif, épingle à confirmer ([source](https://docs.reonic.com/docs/en/app-create-a-project), page lue). Contre-modèle
pour TAQINOR, où le téléphone compte et l'e-mail est rempli à 3 %.

**CS-44 [U] Note vocale : un bouton micro, hors ligne, transcription à relire.** Stop puis Envoyer ; 10 min au plus ;
audio conservé ; quatre états affichés ; « vérifier noms et chiffres »
([source](https://docs.reonic.com/docs/en/app-voice-notes), page lue). SPOTIO : dictée, relecture, un toucher pour
confirmer ([page](https://spotio.com/field-sales-crm/), lue). La note est 45 % des gestes chez TAQINOR ; la langue
(darija) n'est traitée par aucune source.

**CS-45 [U] Le hors-ligne est devenu un argument affiché.** Reonic : tâches, notes, photos, création de projet, recherche
sans réseau ([App Store](https://apps.apple.com/ee/app/reonic/id6723856245), lu et vu) ; SPOTIO « Download My Day »
(page ci-dessus). Solteo : raccourci itinéraire et appel direct (1.1.2), galerie photo depuis l'accueil (1.0.9)
([App Store](https://apps.apple.com/lb/app/solteo/id6476686625), lu). Confirme CS-25.

### Voix d'utilisateurs (facilité d'usage)

**CS-46 [U] Ce qui est dit, en auteurs distincts.** Aucun fil de forum métier, Hacker News ou Product Hunt exploitable
n'a été trouvé : ne rien en conclure sur les silencieux.

| Problème ou thème | Auteurs distincts | Poids |
|---|---|---|
| Interface jugée simple / rapide à prendre en main | Solteo 5 ([Trustpilot](https://fr.trustpilot.com/review/solteo.fr), 21 avis tous à 5 étoiles, à déprécier) ; SalesRabbit 4 ([App Store](https://apps.apple.com/us/app/salesrabbit/id879884387)) ; OpenSolar 1 ([App Store](https://apps.apple.com/us/app/opensolar/id1410085935)) | faible à moyen |
| Bugs et manque de fiabilité (JobNimbus, couvreurs, pas solaire) | 4 à 5 ([App Store](https://apps.apple.com/us/app/jobnimbus-mobile/id1571207100), [Trustpilot](https://www.trustpilot.com/review/jobnimbus.com)) | moyen |
| Installation et paramétrage laissés au client, support absent | 5 à 6 (mêmes sources) | moyen, hors fiche |
| Créer devis / facture est laborieux | 2 | anecdote |
| Une action possible au bureau mais pas sur le téléphone | 2 | anecdote |
| Photos lentes ou perdues | 1 | anecdote |
| Impossible de trier par « dernier touché » | 1 | anecdote (rejoint CS-14) |
| Menu déroulant mobile sans retour possible | 1 | anecdote |
| Double saisie | 0 voix d'utilisateur ; seulement des éditeurs | non établi |

Aurora : un seul avis Trustpilot, sans rien sur la saisie ni la liste.

### Constats — beauté : écrans vus

Captures de boutique composées par les éditeurs (mises en scène, texte fin peu lisible).

**CS-47 [B] Reonic App, accueil** ([page](https://apps.apple.com/ee/app/reonic/id6723856245)) : salutation + avatar, trois
blocs Agenda / Tâches / Temps avec « All » à droite, cartes à filet bleu, pastille « NOW » sur la seule urgence, bouton +
flottant, cinq onglets. Calme, clair, aéré ; une couleur d'accent.

**CS-48 [B] Reonic App, « Documentation » d'un projet** (même page) : fichiers en vignettes + « Add photo », tâches à
cocher, liste à boutons radio, notes en bulles avec avatar. Blocs séparés par le blanc et un titre ; menu « ... » par bloc.

**CS-49 [B] Solteo, « Vos projets »** ([page](https://apps.apple.com/lt/app/solteo/id6476686625)) : bandeau sombre, champ de
recherche à cheval sur le bandeau, cartes nom en gras / contact / adresse grise, pastille de statut (bleu « En cours »,
orange « À faire ») + « Modifié il y a 1 jour », chevron, bouton noir fixé en bas. Trois niveaux de texte, très lisible ;
référence la plus proche pour notre liste sur téléphone. Manque : aucun bouton d'appel sur la carte.

**CS-50 [B] Solteo, « Ajouter un client »** (même page) : adresse d'abord, grande vue satellite dessous, puis civilité en
pastilles segmentées, prénom, nom, « Continuer » grisé en bas. Le lieu avant l'identité.

**CS-51 [B] JobNimbus iOS, tableau** ([page](https://apps.apple.com/us/app/jobnimbus-mobile/id1571207100)) : une colonne
avec compte, lignes adresse + pastille « N days » + tâches + pièces + avatars. Dense et utile ; l'aplat rouge de l'écran
entier écrase les signaux, à éviter.

**CS-52 [B] JobNimbus, photo annotée** (même page) : photo du toit plein cadre, flèche et libellé rouges sur la zone,
compte rendu dessous. La photo est l'information principale.

### Contre-arguments aux propositions du round 1

| Proposition | Contre-argument | Solidité |
|---|---|---|
| 1 En-tête stable riche | NN : trop d'options diluent l'attention ([article](https://www.nngroup.com/articles/progressive-disclosure/)) | bonne, générale |
| 2 Bloc énergie, déclaré / estimé | Reonic ne marque pas l'origine par champ et la saisie remplace (CS-36, 37) ; six classes (CS-35) seraient lourdes pour deux personnes (jugement) | moyenne |
| 3 Facture sous toutes ses formes | La photo ne remplit pas tout : relecture obligatoire, prix à tranches vide (CS-37) | moyenne |
| 4 Épingle toit | Reonic mobile impose l'épingle pour enregistrer : à ne pas reprendre avec 3 % de GPS (CS-43) | moyenne |
| 5 Masquer les champs vides | NN : ce qui est caché paraît moins important ; plus de deux niveaux nuit ; les champs ajustés ensemble restent ensemble. Un champ énergie vide masqué ne sera jamais demandé : garder les dix champs visibles, replier seulement par type | bonne |
| 6 Vues à compteurs | Aucun trouvé (pas de requête dédiée) | non testé |
| 7 Filtres annoncés | Aucun trouvé ; Reonic confirme (CS-39) | - |
| 8 « Sans activité depuis » | Reonic montre « reçu le » et « tâches en retard », pas l'inactivité ; une voix (CS-46) va dans notre sens | faible |
| 9 Motif obligatoire | Les champs obligatoires se remplissent de fictions ([Supered](https://www.supered.io/blog/salesforce-data-quality/), éditeur, affirmé sans mesure) : liste courte de motifs, demandés seulement à la sortie | faible à moyenne |
| 10 Couleur rare | Aucun trouvé ; CS-51 l'illustre par l'excès | - |
| 11 Pas de raccourci destructif | Aucun trouvé | - |

### À ajouter aux propositions (jugement, relié aux constats)

12. Un indicateur « prêt pour le devis » qui nomme les champs manquants, sans rien bloquer (CS-34, 35, 38).
13. Sur téléphone : appel, WhatsApp, itinéraire, photo, note vocale en tête de fiche ; édition longue au second plan
    (CS-42, 44, 45, 49).
14. Carte de liste téléphone sur le modèle CS-49, avec un bouton d'appel en plus.

### Non lu, et limites

- Refus ou échecs : 403 sur lafabriquedunet.fr (trois pages ; déjà noté bloqué au round 1, je n'aurais pas dû le
  retenter) ; 404 ou hôte introuvable sur extrabat.com, solteo.fr, coperniq.io/energy, support.jobnimbus.com (article
  mobile), apps Enerflo / Scoop / SPOTIO ; 429 sur nuwattenergy.com. Les sites interdits du round 2 n'ont pas été retentés.
- Aucun outil marocain ou tunisien pour installateurs trouvé (une requête). Francophones : Solteo (application, avis),
  Extrabat (agrégateur [Appvizer](https://www.appvizer.fr/construction/btp/extrabat), 19 avis, certains de 2019 : fiche =
  devis, commandes, interventions, historique). Sunbird et Bodhi : rien d'exploitable.
- Aucune mesure de nombre de gestes ni de vitesse ; aucune capture de fiche solaire **de bureau** nouvelle (la page CRM de
  Reonic n'a pas pu être capturée).

### Compte du round 2

19 constats neufs (CS-34 à 52) : **F** 6 (CS-34, 35, 36, 38, 39, 40 ; CS-34 et CS-39 comptent aussi en U), **U** 9 (CS-34, 37, 39,
41 à 46), **B** 6 (CS-47 à 52).

## Round 3 — 27/12/2026 (zoom)

**Cherché** : fiche de bureau réellement vue ; métiers voisins (Jobber, Housecall Pro, ServiceTitan, AccuLynx, Effy) ;
CRM WhatsApp et Inde (Kommo, Wati, LeadSquared, Privyr, Kylas) ; complétude. **Compte** : voir crm-generaux (32
recherches pour les deux parties, budget de 30 dépassé de 2 ; environ 50 pages lues avec contenu ; 6 écrans regardés).
Lectures du 27/12/2026. Sites déjà refusés non retentés.
**Neuf** : CS-53 à CS-64. **Part de thèmes nouveaux** (même méthode que crm-generaux) : 8 sur 14, soit environ **57 %**.
Règle d'arrêt non atteinte. Confirment : CS-2 (masquer les vides : LeadSquared a « Hide Empty Fields »), CS-14 et
CG-49 (temps dans l'étape), CS-18, CS-19, CS-42.

### Écrans de bureau vus (captures d'aide officielle, données de démonstration ; aucun n'est solaire sauf CS-56)
- **CS-53 (B,F)** **Housecall Pro, fiche client**
  (https://help.housecallpro.com/en/articles/9764383-customer-profile-overview). Grand nom, rangée de boutons de
  création à contour (+ Job, + Estimate, + Lead…), **bandeau rose d'alerte** (factures impayées) sous le nom, onglets ;
  à gauche « Summary » (dernier service, création, valeur cumulée, solde dû) puis contact avec crayon et icône d'appel ;
  à droite grande carte, adresse, notes privées filtrables par objet. Ambiance : clair, bleu, commercial, aéré.
  À éviter : six créations de même poids ; la carte prend la meilleure place.
- **CS-54 (B,F,U)** **ServiceTitan, panneau d'un lead** (https://help.servicetitan.com/v1/docs/manage-leads-in-crm,
  capture ouverte). Panneau latéral large sur la liste grisée : nom ; priorité, source, étiquette ; barre d'étapes en
  chevrons New / Nurture / Convert-Dismiss avec **« 0 days » sous l'étape** ; onglets Overview / Tasks / Activity ;
  libellés en petites capitales grises au-dessus des valeurs, vide = « – ». Édition au survol ; « Dismiss » demande un
  motif dans une liste. Ambiance : sobre, lisible, guidé, blanc. La hiérarchie la plus nette vue pour notre en-tête.
- **CS-55 (B,F,U)** **LeadSquared, fiche lead de bureau** (éditeur indien, https://help.leadsquared.com/lead-details/,
  image « lead details page overview »). Trois colonnes : carte d'identité (nom, pastille d'étape, grille d'actions
  Activité / Note / Tâche / E-mail / Plus, téléphone et ville en liens, tuiles score, propriétaire / source / âge) ;
  centre à **huit onglets** puis journal par jour, filtres type et date, « Stage changed from A to B with comment » ;
  **colonne de droite réservée aux notes**, bouton « + Add ». Plusieurs fiches ouvertes en onglets en haut. Ambiance :
  dense, bleu, administratif, rangé. À garder : notes humaines séparées du journal. À éviter : huit onglets, tuiles de
  score vides.
- **CS-56 (F,U)** **Solargraf, liste de projets** (solaire,
  https://www.solargraf.com/help-center/article/projects-page, images « Projects Page_8 » et « _11 ») : un **bandeau
  jaune dit que des projets sont masqués par un filtre, avec « Remove filter »** ; bouton Filters avec pastille du
  nombre ; bouton « Columns ». Premier exemple vu de la proposition 7. À éviter : corbeille sur chaque ligne à côté des
  actions courantes.

**La fiche solaire de bureau reste le trou** : Enerflo (article sans image), Reonic (documentation sans capture),
OpenSolar (notes de version sans écran de la page Manage ; son aide refuse), vidéo YouTube (ni description ni chapitres
lisibles), Sunbase / Scoop (marketing). Aucune vue.

### Métiers voisins
- **CS-57 (F,U)** Jobber : sections de la fiche réordonnables ; téléphone avec case « reçoit les SMS » ; étiquette
  « lead » retirée seule quand un travail est créé ou un devis approuvé
  (https://help.getjobber.com/hc/en-us/articles/115009450867-Client-Basics) ; mobile : appel et SMS en haut, onglets
  Client / Work / Notes, étoile du numéro principal
  (https://help.getjobber.com/hc/en-us/articles/8196953752855-Client-Information-in-the-Jobber-App). Pages lues.
- AccuLynx (page marketing) : dossier unique et classement des leads par probabilité ; Effy Pro : source de leads et
  suivi des primes, pas un CRM. Rien à reprendre.

### WhatsApp, Inde
- **CS-58 (F,U,B)** Kommo : la carte du pipeline est réglable et peut montrer **le dernier message reçu** ; un champ peut
  être obligatoire à certaines étapes. https://support.kommo.com/docs/customize-your-lead-card-layout.md ;
  https://support.kommo.com/docs/customize-fields-in-lead-profiles.md. Contre-argument : sans compte WhatsApp connecté
  (CG-64), la dernière NOTE est le seul équivalent.
- **CS-59 (F,U)** LeadSquared mobile (Lead 360) : au plus 4 actions rapides choisies (dont WhatsApp, WhatsApp Business,
  Directions, Change Stage) et 6 champs sur la carte ; la même carte sert dans la liste.
  https://help.leadsquared.com/?p=28783. Capture : carte nom + 4 boutons ronds, tuiles, barre basse « Add ».
- **CS-60 (F,U)** Privyr : un lead se crée depuis une conversation WhatsApp ; un avis (12/2025) dit que cela ne marche
  pas comme décrit (anecdote). https://apps.apple.com/in/app/privyr/id1459337300
- Wati : panneau contact à attributs et fil avec ligne « chat expiré après 24 h » (capture de l'aide,
  https://support.wati.io/en/articles/11462955-introduction-to-wati-s-team-inbox) ; confirme CG-64. Kylas : extraits
  seulement.

### « Prêt pour le devis » / complétude
- **CS-61 (F,U,B)** Creatio : indicateur en pourcentage en haut de la fiche, rouge / jaune / vert ; au clic, la liste
  des champs manquants **triés par poids**.
  https://academy.creatio.com/docs/user/crm_tools/accounts_and_contacts/profile_completion/calculate_profile_completion
- **CS-62 (U)** Aucune critique sourcée du pourcentage de complétude (une recherche : mises en garde générales sur la
  ludification seulement, en extrait). Contre-argument de jugement : un pourcentage pousse à remplir n'importe quoi ;
  une liste nommée « il manque : facture, raccordement » (CS-34) suffit.

### Alerte sur la fiche et plusieurs fiches ouvertes
- **CS-63 (F,B)** Un état qui change la conduite à tenir se voit en haut : bandeau d'alerte (CS-53), étiquette rouge
  « Do Not Service » (même page Housecall Pro). Pour nous : « ne plus contacter », doublon possible. Contre-argument :
  un bandeau permanent finit ignoré ; le réserver à ces cas.
- **CS-64 (U)** LeadSquared garde plusieurs fiches ouvertes en onglets internes (page lue). Contre-argument (jugement) :
  les onglets du navigateur le font déjà.

### Ce que ce round ajoute aux propositions (jugement)
15. En-tête façon CS-54 : identité, puis barre d'étapes (noms de `STAGES.py`) avec jours dans l'étape, puis détails.
16. Notes humaines dans une zone à part du journal automatique (CS-55, CG-14).
17. Bandeau « des fiches sont masquées — retirer le filtre » (CS-56).

### Non lu au round 3
404 / 500 / DNS : pages leads Housecall Pro, sunbasedata.com/solar-crm, reonic.com/en-gb/crm, coperniq.io/solar-crm,
page « project overview » Solargraf, enerflo.com, hemea.com. Aucun outil maghrébin ou du Moyen-Orient pour la vente
solaire ; Interakt, Zoko, Sell.Do : extraits seulement.

### Compte du round 3
F : CS-53 à 61, 63 = **10**. U : CS-54 à 60, 61, 62, 64 = **10**. B : CS-53, 54, 55, 58, 61, 63 = **6**.

## Round 4 — 27/12/2026 (zoom)

**Cherché** : fiche solaire de bureau (documentations Enerflo, OpenSolar, Reonic, Solo, Sunbase, Coperniq) ; listes et
tableau de pipeline des métiers voisins (Jobber, ServiceTitan, JobNimbus, AccuLynx, Housecall Pro) ; geste WhatsApp sans
compte Business connecté (Inde, Brésil, Indonésie). **Compte** : voir crm-generaux (30 recherches et 49 pages avec
contenu pour les deux parties, 23 pages pour celle-ci ; aucun écran regardé). Lectures du 27/12/2026 par WebFetch
(reformulation).
**Neuf** : CS-65 à CS-71. Confirment : CS-1, 3, 6, 14, 18, 23, 35, 54, 57, 59 ; CG-36, 37.
**Part de thèmes nouveaux** (même règle stricte) : 1 sur 8, soit environ **12 %** (indicateurs en tête de liste, CS-67).
Sur les deux parties réunies : 2 sur 17, environ 12 %. Seuil de 5 % non atteint.

### Fiche solaire de bureau : toujours aucune vue
Lu sans résultat d'écran : index de l'API Enerflo (notes et tâches rattachées au client et au chantier, aucune
description d'interface ; https://docs.enerflo.io/), référence « client » Enerflo (aucun champ listé), API OpenSolar
(étapes qui portent des actions ; https://developers.opensolar.com/api/workflows/), annonce OpenSolar de 2026
(https://www.opensolar.com/?p=19938), page Sunbase (reprend CS-3). La page Solo relue confirme CS-1 et CS-6 (quatre
sections, épingle indépendante de l'adresse, facture jointe ; https://help.gosolo.io/customer-page-walkthrough).
- **CS-65 (F)** Reonic : la demande envoyée par le client (message, offre souhaitée, données de compteur) est dans une vue
  **non modifiable**, à part des rubriques qu'on édite (contact, lieu, bâtiment, solaire existant)
  (https://docs.reonic.com/docs/en/leads-overview-lead-characteristics, page lue). La page ne décrit pas l'écran de bureau
  lui-même.

### Métiers voisins : liste et tableau du commercial
- **CS-66 (F,U)** ServiceTitan, table des leads : colonnes Next Task, Last Activity, Age (mis à jour chaque minute), motif
  d'abandon ; vue par défaut « Open Leads », vues enregistrables et défaut réglable
  (https://help.servicetitan.com/docs/leads-overview-in-crm.md). Son panneau d'opportunité (accès anticipé, pas un
  lead) : en-tête modifiable (nom, client, responsables dont un principal, étape), onglets Overview / Contacts / Tasks /
  Attachments / Activity (https://help.servicetitan.com/docs/crm-opportunities-drawer-overview.md). Pages lues.
- **CS-67 (F)** Jobber met des **chiffres en tête de liste** : nouveaux leads et clients sur 30 jours avec tendance ; sur
  les demandes, répartition par statut et taux de conversion, cliquables vers le rapport
  (https://help.getjobber.com/en/articles/clients-list-page-and-key-metrics/ ;
  https://help.getjobber.com/hc/en-us/articles/39132874167959-Requests-List-Page-and-Key-Metrics). Contre-argument
  (jugement) : ces chiffres prennent la hauteur des premières lignes et ne disent pas qui appeler.
- **CS-68 (U)** Jobber dit la portée de la recherche dans le champ lui-même (« chercher dans les clients filtrés » ou
  « tous ») et titre la liste « filtrée » quand un filtre est actif (mêmes pages). Statuts de demande calculés des dates :
  à planifier, aujourd'hui, à venir, en retard.
- **CS-69 (F,U)** Jobber, tableau de pipeline : carte avec nom, date de création, montant ; pastille de fraîcheur verte
  sous 1 h, rouge au-delà de 24 h ; **une seule tâche** (la plus proche) puis « +2 » ; filtre commercial dont « non
  attribué » ; tri par temps dans l'étape
  (https://help.getjobber.com/hc/en-us/articles/34647017424023-Sales-Pipeline-Beta, page lue).

### WhatsApp sans compte connecté
- **CS-70 (F,U)** Privyr (éditeur indien) : depuis la fiche, choisir un modèle, personnalisé seul, relire (relecture
  désactivable), l'envoyer par l'application WhatsApp de l'appareil, sur téléphone **et sur ordinateur** ; l'envoi
  s'inscrit dans l'historique et le rappel de suivi s'affiche aussitôt
  (https://help.privyr.com/knowledge-base/quick-responses/, page lue). Son envoi automatique, lui, demande l'API et un
  numéro Business (https://help.privyr.com/?p=140). Remarque (jugement) : un lien ouvre la discussion, il ne prouve pas
  que le message est parti ; l'entrée doit le dire.
- **CS-71 (F,U)** Lien officiel : `wa.me/<numéro international sans zéros ni signes>?text=<texte encodé>` ; le texte
  arrive dans le champ, modifiable avant envoi (https://faq.whatsapp.com/5913398998672934/?locale=en_US, page lue ;
  https://support.wati.io/en/articles/11462980-how-to-create-whatsapp-click-to-chat-links). C'est l'appareil qui choisit
  l'application : avec WhatsApp et WhatsApp Business installés, le mauvais numéro peut s'ouvrir (Privyr ci-dessus ;
  réglage décrit par https://telecrm.tawk.help/article/how-to-change-default-whatsapp-number-settings).
- Avec l'API (Frappe CRM) : onglet de discussion, accusés, bandeau de fenêtre de 24 h
  (https://docs.frappe.io/crm/whatsapp.md) ; confirme CG-64.

### Propositions touchées (jugement)
- Un bouton WhatsApp qui propose 2 à 4 textes, consigne « discussion ouverte » et offre de dater la suite (CS-70, 71).
- Le champ de recherche dit sa portée ; la ligne montre la prochaine tâche seule, avec « +N » (CS-68, 69).
- Ce que le client a déclaré (formulaire du site, publicité) reste lisible tel quel à côté des champs corrigés (CS-65).

### État des sujets
- Fiche de prospect de bureau solaire : **reste à chercher : une vue réelle**. La lecture de pages publiques est épuisée ;
  il faudrait un compte d'essai (accord de Reda) ou une vidéo de démonstration regardée.
- Listes et tableau des métiers voisins : **reste à chercher : la carte géographique et les listes AccuLynx, JobNimbus,
  Housecall Pro** (adresses essayées en 404) ; colonnes, vues et pipeline sont couverts.
- Outils des marchés WhatsApp : **sujet épuisé pour le geste par lien direct** ; aucune page lue d'un outil africain ou
  latino-américain (peu de chances de changer l'écran, jugement).

### Non lu au round 4, limites
403 : community.getjobber.com (filtres non conservés : titre vu, contenu non lu), support.salesmate.io. 410 :
jobnimbus.uservoice.com (**déjà noté au round 1, retenté par erreur**). 404 / 500 / DNS : support.coperniq.io/projects,
docs.coperniq.io, AccuLynx, liste client Housecall Pro, contacts JobNimbus, LeadSquared (liste), Kommo (liste, WhatsApp),
rdstation.com, telecrm.in, OpenSolar 3.15, Reonic (création manuelle).

### Compte du round 4
F : CS-65, 66, 67, 69, 70, 71 = **6**. U : CS-66, 68, 69, 70, 71 = **5**. B : **0**.
