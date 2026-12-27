# Z12 — les métiers voisins (round 6, balayage de contrôle)

Écrit et lu le 27/12/2026. Angle : comment d'autres métiers relancent des particuliers pour un achat réfléchi et cher
(immobilier, concessions automobiles, rénovation et artisans, menuiserie, courtage). Question posée : reste-t-il du neuf
par rapport aux 70 exigences de `SYNTHESE.md` ? **Réponse courte : un peu en fonctionnalités, presque rien en facilité,
rien en beauté.**

## 1. Ce qui a été lu

| Adresse | Nature | A servi à |
|---|---|---|
| https://www.vinsolutions.com/media/Vin-Documents/Manager-Opportunities-Quick-Reference-Guide.pdf | guide officiel, logiciel de concession, 2018, page lue (texte et captures) | Z12-1, Z12-3, Z12-4 |
| https://www.vinsolutions.com/media/Vin-Documents/RG_Admin_Inspect-v2017.pdf | fiche officielle, 2017, page lue (captures) | Z12-6 |
| https://www.coxautoinc.com/retail/wp-content/uploads/sites/20/2025/11/Daily-Checklist-for-Desk-Managers-Nov-2025.pdf | liste du matin du chef des ventes, 11/2025, page lue (texte extrait) | Z12-6 |
| https://dealerpeak.freshdesk.com/support/solutions/articles/70000631759-dealerpeak-manager-checklist | aide officielle, modifiée le 08/01/2026, page lue | Z12-1, Z12-6 |
| https://drivecentric.canny.io/feature-requests/p/new-pipeline-feature-dash-manager-to-turnover | demande d'utilisateur, non datée, page lue | Z12-1 (anecdote) |
| https://drivecentric.canny.io/feature-requests/p/task-priority | demande d'utilisateur, non datée, page lue | Z12-6 |
| https://help.housecallpro.com/en/articles/6185127-getting-started-with-pipeline | aide, logiciel d'artisans, page lue | Z12-6 |
| https://help.housecallpro.com/en/articles/6185346-pipeline-faqs | aide, page lue | Z12-2 |
| https://help.getjobber.com/hc/en-us/articles/39133000691095-Quote-List-Page-and-Key-Metrics | aide, logiciel d'artisans, page lue | Z12-2 |
| https://www.getjobber.com/features/quotes/ | page de vente, page lue | rien de neuf |
| https://help.servicetitan.com/docs/manage-tasks-for-opportunities-in-crm.md | aide, page lue | rien de neuf |
| https://www.followupboss.com/features/smart-list | page de vente, immobilier, page lue | Z12-6 |
| https://www.followupboss.com/blog/follow-up-boss-tip-using-call-lists-for-lightning-fast-follow-up | blog d'éditeur, 2019, page lue | Z12-6 |
| https://www.followupboss.com/blog/follow-up-boss-tip-5-ways-to-prioritize-your-follow-up-and-get-more-clients-without-the-guesswork | blog d'éditeur, page lue | Z12-6 |
| https://www.followupboss.com/reporting , /how-it-works/agent , /integrations/smart-list-zero | pages de vente, pages lues | Z12-6 |
| https://help.agencyrevolution.com/en/how-to-use-my-day-pipeline-agent-dashboard | aide, logiciel d'assurance, page lue | Z12-6 |
| https://anvil.servicetitan.com/docs/web/foundations/colors | guide de design d'un éditeur pour artisans, page lue | Z12-6 |
| https://cedreo.com/fr/logiciel-gestion/relation-client/ | page de vente (constructeurs de maisons), page lue | rien de neuf |
| https://wardsauto.com/financials/what-a-follow-up-phone-call-can-do | article de presse, non daté, page lue | section 5 |

Lu dans notre code (pas essayé) : `apps/crm/serializers_cadence.py`, `apps/crm/cadence_selectors.py`, et des recherches de
mots dans `frontend/src/pages/crm/`.

**Refusés à la lecture automatique (403), non contournés** : help.followupboss.com ; help.lofty.com ; atlantis.getjobber.com.
**Introuvables (404)** : dossier `docs` du dépôt GitHub d'Atlantis ; une plaquette Extrabat.
**Texte adressé à un agent IA, signalé et non suivi** : la page d'aide ServiceTitan citée (en-tête demandant d'aller lire un
index de documentation) et la page couleurs d'Anvil (bloc « agent » indiquant une adresse de recherche à utiliser).

**Budgets** : 25 recherches sur 25 ; 28 lectures de page sur 50, échecs et relectures comptés.

## 2. Constats — fonctionnalités

- **Z12-1. Le vendeur passe la main au responsable, et le responsable a sa propre file.** En concession, les dossiers que
  le vendeur veut abandonner attendent dans une case à part ; le chef valide ou renvoie au vendeur, deux fois par jour
  (DealerPeak, page lue). VinSolutions dit aussi que des vendeurs demandent au chef de classer un client, et que sans sa
  réponse les relances continuent de partir (guide 2018, page lue). Un utilisateur de DriveCentric demande en plus une
  case « passer au chef » comptée, avec le temps de réponse (**1 auteur, 2 votes : anecdote**, demande close).
  *Pour nous* : une remise au-delà de 5 % demande l'accord du fondateur, et rien dans les 70 exigences ne porte une
  demande du vendeur vers le responsable. *À garder* : la demande a un motif, reste visible chez les deux, et la relance
  du client attend ou continue, au choix écrit. *À éviter* : une file de plus que le responsable n'ouvre pas.
- **Z12-2. L'argent en jeu est écrit sur la ligne, et additionné en tête de groupe.** Housecall Pro (artisans) met le
  total du devis sur chaque carte, une fourchette quand il y a plusieurs options, et la somme de la colonne dans son
  titre (FAQ, page lue). La liste des devis de Jobber a une colonne montant et des chiffres comparés à la période d'avant
  (page lue). *Pour nous* : avant ce fichier, le mot « montant » n'apparaissait dans aucun `.md` de
  `docs/audits/l5-crm-suivi/` (recherche de mots), et la ligne de la file sert la référence du devis mais aucun montant (`serializers_cadence.py`, code lu).
  *À garder* : montant TTC sur la ligne après devis, « 2 options » dit en clair. *À éviter* : tri automatique par montant.

## 3. Constats — facilité d'usage

- **Z12-3. La liste des tâches se met à jour seule.** L'écran des tâches de VinSolutions l'annonce en haut de la liste :
  « This screen will auto-refresh every 5 minutes and will not log you out » (capture du guide officiel de 2018, lue).
  *Pour nous* : aucune recherche de mots ne trouve de rafraîchissement périodique ni au retour sur l'onglet dans les
  écrans `Relances*.jsx` (code lu, non essayé), et aucune exigence ne le demande. *À garder* : au retour sur l'onglet,
  annoncer « 2 nouvelles demandes » sans déplacer la ligne en cours. *À éviter* : une liste qui bouge sous le doigt.
  **Constat faible** : une seule source, ancienne.

## 4. Constats — beauté

- **Z12-4. Rien de neuf.** La liste des retards de VinSolutions est un tableau avec une icône par type de geste et une
  colonne d'âge en jours, triée ; des onglets filtrent par type (capture lue). Ce sont des variantes d'EX-60,
  EX-62 et EX-09. Elle ne vaut pas comme modèle de beauté.
- **Z12-5. Le guide de design de ServiceTitan** réserve le rouge au rare et urgent et donne un sens fixe à chaque couleur
  d'état (page lue). Confirme EX-58, EX-60 et EX-61.

## 5. Ce que disent les mesures sur la relance après un devis

**Aucune étude indépendante trouvée** sur la relance de particuliers après un devis (habitat, automobile, immobilier) :
quatre recherches (une en français, trois en anglais). Le seul article lu avec des chiffres (Wards Auto, non daté) mêle
une enquête d'association de concessionnaires et les dires d'un consultant, sans méthode : il conseille que ce soit le
**chef**, et non le vendeur, qui rappelle sous 24 heures le client parti sans acheter. Aucun de ses chiffres ne doit entrer
dans une exigence. Les autres chiffres vus (enquête d'un éditeur automobile, enquêtes de réseaux d'artisans) sont des
**extraits seulement** et ne fondent rien.

## 6. Ce qui ne fait que confirmer (Z12-6)

1. « Clients qui attendent une réponse » en tête chaque matin (DealerPeak, VinSolutions) : EX-01.
2. Liste « sans suite prévue » revue chaque jour (DealerPeak, VinSolutions) : EX-05, EX-06.
3. Tâches à zéro le soir, faite le jour même = pas en retard (VinSolutions 2017) : EX-23, EX-24.
4. Confirmer les rendez-vous, noter venu / reporté / pas venu : notre étape « Confirmer la visite (veille) » et R2.
5. Clore chaque visite le jour même avec son résultat : issue de visite, déjà au round 1.
6. Listes « pas parlé depuis N jours » (Follow Up Boss, listes « hors couverture » de Cox) : R1-19, Z8-5, Z8-6, qui
   conseillent de compter « sans prochaine action » plutôt que « sans activité ».
7. « Commencer en haut, flèche pour passer au suivant » (Follow Up Boss) : EX-36.
8. Comptes par personne et par liste pour le chef (Smart List Zero, rapports Follow Up Boss) : EX-11, EX-52.
9. Couleurs d'état à sens fixe (Anvil) : EX-58, EX-61.
10. Ordonner par valeur ou proximité de la vente (demande DriveCentric) : EX-04 ; déjà demandé en R3.
11. Assurance : « à traiter aujourd'hui », « sans date » à part, compteur du travail du jour (Agency Revolution) : EX-05,
    EX-69 ; le compteur est déjà évoqué en R4.

**Déjà dans nos rounds mais absent des 70 exigences (non compté comme neuf, à reprendre ou à écarter)** :
- l'alerte **avant** la péremption d'un devis (R2, idée 6) ; EX-15 ne couvre que le devis périmé rouvert ;
- le compteur « 7 faites sur 12 » (R4) ; EX-69 ne montre que la fin.

**Fait de notre code absent de tout le dossier L5 (à vérifier à l'écran)** : la page « Mes activités » a sa propre liste
« Ma file » (`records/activities/ma-file/`, appelée par `MesActivitesPage.jsx`), à laquelle le CRM donne les relances en
retard, les clients chauds jamais contactés, les devis qui expirent bientôt **avec leur montant** et les rappels demandés
(`cadence_selectors.py::ma_file_commercial_items`). C'est une deuxième liste « à faire », avec une autre règle que la file
du suivi. À traiter avec EX-28.

**Précisions, pas des thèmes** : écrire la publicité ou la source de la demande dans « la raison de l'appel » (EX-03,
EX-50) ; icône de canal à place fixe (EX-61).

## 7. Contre-arguments

- **Fonctionnalités, Z12-1.** Avec deux personnes, un message WhatsApp au fondateur fait le même travail sans écran à
  construire. Une file que le fondateur n'ouvre pas est pire : la vendeuse croit la demande partie. Les sources viennent
  de concessions à plusieurs niveaux de chefs.
- **Fonctionnalités, Z12-2.** Montrer le montant pousse à traiter les gros d'abord et à laisser les petits ; il n'existe
  qu'après le devis, donc la plupart des lignes d'appel resteraient sans ; il ajoute un élément à une ligne qu'on veut
  alléger (EX-56, EX-61) ; il faut respecter les droits (les prix sont masqués à certains rôles). Aucune source lue ne
  mesure un effet.
- **Facilité, Z12-3.** Une liste qui se met à jour seule contredit « un geste ne déplace aucune autre ligne » (EX-04) et
  la ligne marquée (EX-36). « à jour à 10 h 42 » avec un bouton (EX-41, étendu) suffit peut-être à une équipe où les
  demandes neuves arrivent à environ trois par jour (273 en 90 jours).
- **Beauté.** Le « rien de neuf » repose sur des descriptions textuelles et quelques captures anciennes : ce n'est pas la
  preuve que ces métiers n'ont rien de beau, seulement que les pages lisibles n'en montrent pas.

## 8. Non vérifié

- Aucun outil essayé. Les files quotidiennes de Follow Up Boss et de Lofty (aides refusées) restent inconnues en détail :
  leurs « smart lists » ne sont établies que par des pages de vente et un blog.
- Apimo et Hektor (immobilier français), Batappli, les logiciels de cuisinistes et de vérandas : aucune page d'aide lue.
  Courtiers en crédit : extraits seulement.
- Dates des guides VinSolutions (2017, 2018) : le produit a pu changer.
- Sur notre code : « pas de rafraîchissement » et « pas de montant » viennent d'une lecture et de recherches de mots, pas
  d'un essai à l'écran. L'écran « Ma file » n'a pas été ouvert.

## 9. Zones encore minces

1. (Fonctionnalités) Combien de fois par mois la commerciale a-t-elle besoin d'une décision du fondateur ? À lui demander.
2. (Fonctionnalités) « Ma file » et la file du suivi montrent-elles les mêmes retards le même jour ? À vérifier à l'écran.
3. (Fonctionnalités) Veut-elle voir le montant du devis sur la ligne ? À lui demander.
4. (Facilité) Combien de temps l'onglet de la file reste-t-il ouvert sans être rechargé ?
5. (Beauté) Comparaison à l'œil avec la maquette : toujours à faire ; aucun round de lecture de plus ne la remplacera.

## 10. Verdict de sécheresse

| Point | Thèmes vraiment nouveaux | Exigence la plus proche | Pourquoi ce n'est pas la même |
|---|---|---|---|
| Fonctionnalités | **La main au responsable** : demande de décision ou d'appel, du vendeur vers le chef, avec sa file (Z12-1) | EX-26 ; aussi EX-21 | EX-26 va dans l'autre sens (le chef écrit au vendeur) ; EX-21 relit après coup, sans demande ni attente de décision |
| Fonctionnalités | **L'argent en jeu** : montant du devis sur la ligne, somme en tête de groupe (Z12-2) | EX-62 ; EX-03 | EX-62 interdit les nombres sans nom, EX-03 dit pourquoi la ligne est là ; aucune ne montre ce que vaut le dossier |
| Facilité | **La liste se met à jour seule** (ou au retour sur l'onglet) (Z12-3), faible | EX-41 ; EX-04 | EX-41 traite la mise à jour qui échoue, pas celle qui n'a jamais lieu |
| Beauté | aucun | — | — |

- **Nouveaux : 3** (fonctionnalités 2, facilité 1 faible, beauté 0).
- **Simples confirmations : 11** (section 6), plus 2 idées déjà dans les rounds mais non reprises.
- **Conclusion par point.** Fonctionnalités : **il reste un peu de neuf** (2 thèmes, tous deux à trancher par une question,
  pas par un round de plus). Facilité : **presque sèche**. Beauté : **la recherche est sèche** par la lecture ; seule la
  comparaison visuelle avec la maquette peut encore apprendre quelque chose.
