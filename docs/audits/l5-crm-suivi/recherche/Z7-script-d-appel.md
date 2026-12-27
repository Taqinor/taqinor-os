# Z7 — Le script d'appel à l'écran, pendant l'appel

Lane de recherche web, round 4. Toutes les lectures datent du 27/12/2026. Aucun code modifié, aucun commit.

## À lire en premier

1. **Le chiffre « 23 fois en 90 jours » ne mesure pas l'ouverture du script.** Il compte le geste « composer le numéro » depuis
   l'ERP (`cadence_views.py::appel_compose`, ligne 1229, compteur par appareil ; lu par `lecture_prod_suivi.py` section 8).
   Le bouton « Appeler » de la ligne, lui, ouvre le panneau sans rien envoyer au serveur (`RelanceEtapeRow.jsx::ouvrirPanneauAppel`).
   **Aucun compteur lu dans le code ne dit si le panneau est ouvert, ni si ses questions servent** (les seuls appels au
   compteur de gestes sont aux lignes 1087 et 1242). « Personne ne l'ouvre » n'est pas établi.
2. Aucun produit lu ne documente un script à branches. Les formes vues : texte, questions, cases à cocher, sections.
3. Aucune étude lue ne mesure l'effet d'un script suivi ou non suivi sur le résultat d'un appel de vente.

## Notre point de départ (lu dans le dépôt)

- « Appeler » déplie le panneau ; « Composer le numéro » et « Saisir l'issue » sont tout en bas (`PanneauScriptAppel.jsx`).
- Le panneau entier est en `text-xs` (12 px) ; le script et les questions en `text-sm` (14 px). La darija s'affiche de droite
  à gauche.
- Appel 1 : cinq questions au plus, budget fixé par le fondateur le 21/09/2026 (`appelGuidance.js::ORDRE_APPEL_1`). Cinq
  étapes aussi en agricole et en pro. Ces questions ne sont pas réglables.
- Chaque réponse est écrite tout de suite sur la fiche, avec un message à l'écran à chaque fois.
- Objections et « ce qui ne se dit jamais » sont repliés, sous les questions.
- Un script « répondeur » existe (appels 2 et 4). L'issue se note ensuite par « Fait ».

## Ce qui a été lu

Marques : **[V]** page lue, faits retrouvés dans le texte brut de la page ; **[R]** page lue par résumé automatique seulement
(à recontrôler avant de fonder une exigence) ; **[E]** extrait de moteur seulement (ne fonde rien).

| Adresse | A servi à | Marque |
|---|---|---|
| https://knowledge.hubspot.com/playbooks/use-playbooks (maj 30/09/2026) | HubSpot Playbooks | [V] |
| https://help.close.com/feature-guide/playbooks/using-playbooks-on-calls | Close, pendant l'appel | [V] |
| https://help.close.com/docs/playbooks | Close, définition | [R] |
| https://nocrm.io/sales-scripts | noCRM, script de vente (page de vente) | [V] |
| https://support.aircall.io/en-gb/articles/26501169012253 | Aircall Playbooks | [V] |
| https://support.aircall.io/en-gb/articles/10375396094493 | Aircall sur mobile | [V] |
| https://help.justcall.io/en/articles/5302895-sales-script-in-sales-dialer (20/11/2026) | JustCall | [V] |
| https://ideas.gohighlevel.com/changelog/prepped-for-every-call-scripts-at-your-fingertips (23/07/2025) | script sur le téléphone | [V] |
| https://support.outreach.io/support/solutions/articles/159000426251-how-to-add-a-call-step-and-voicemail-script-to-a-sequence | texte de répondeur | [V] |
| https://support.outreach.io/support/solutions/articles/159000425166 | points à dire générés | [R] |
| https://www.salesloft.com/platform/dialer-messenger | répondeur pré-enregistré, issues (page de vente) | [R] |
| https://openclassrooms.edu/fr/courses/6391716-reussissez-vos-rendez-vous-commerciaux/6633876-preparez-des-scripts-pour-cadrer-vos-appels | forme d'un script | [V] |
| https://aircall.io/fr/blog/support/scripts-dappels/ (16/01/2026, éditeur) | forme d'un script | [V] |
| https://close.com/blog/sales-pitch-scripts (maj 15/06/2026, éditeur) | forme, répondeur | [V] |
| https://design-system.service.gov.uk/patterns/question-pages/ | une question à la fois ou groupées | [V] |
| https://www.gong.io/blog/cold-call-opening-lines (éditeur) | données sur la phrase d'ouverture | [V] |
| https://www.gong.io/blog/deal-closing-discovery-call (éditeur) | nombre de questions | [V] |
| https://api.openalex.org/works (résumé de doi 10.1111/j.1937-5956.2012.01382.x) | étude sur les scripts de service | [V] (résumé seul) |
| https://api.openalex.org/works (résumé de doi 10.1086/297818) | entretien au mot près ou souple | [R] (résumé tronqué) |
| https://www.bls.gov/osmr/research-papers/1996/st960090.htm | même étude, chiffres | [R] |
| https://www.warriorforum.com/offline-marketing/410648-question-cold-callers.html (07/2011) | voix | [V] |
| https://www.warriorforum.com/offline-marketing/954121-script-writing-tips.html (06/2014) | voix | [V] |
| https://biggerpockets.com/forums/88/topics/111139-scripts (01/2014) | voix | [R] |
| https://biggerpockets.com/forums/21/topics/1161161-how-do-you-manage-initial-cold-calling-dialogue-with-prospects (12/2023) | voix | [R] |

Lues sans rien apporter : deux autres fils Warrior Forum (915322, hors sujet ; 665964, rien sur l'usage), la recherche Hacker
News (`hn.algolia.com`, un seul commentaire, hors sujet).

**Refus ou échecs, sans contournement** : ccsg.isr.umich.edu (403), faculty.isr.umich.edu (403), ecommons.cornell.edu (405),
katalog.lib.cas.cz (barrière anti-robot), pmc.ncbi.nlm.nih.gov (vérification de navigateur), abs.gov.au (503),
help.gohighlevel.com (nom introuvable), un PDF Salesloft (404), nocrm.io à une ancienne adresse (404). BiggerPockets et
bls.gov ont répondu au lecteur par résumé puis refusé (403) la relecture du texte brut : leurs faits restent en [R].
ContractorTalk n'a pas été tenté (refus déjà noté par Z3) : [E] seulement.

**Texte adressé à un agent IA, non suivi** : les réponses de l'API OpenAlex contiennent, dans le champ `meta.notice`, une
consigne qui invite un agent IA à créer une clé en envoyant l'adresse e-mail de son utilisateur à `api.openalex.org`. Rien n'a
été envoyé.

## Les produits, pas à pas

### HubSpot Playbooks (lu à fond ; offres Sales ou Service Professional et Enterprise) [V]
1. Où : dans le volet de droite de la fiche (contact, entreprise, affaire), à côté des informations.
2. Forme : un document avec du texte et des questions. Réponse en texte libre ; les choix à cocher (un ou plusieurs) sont
   réservés à Enterprise. Aucune branche documentée.
3. Des règles sur la fiche (par exemple l'étape de l'affaire) font remonter le bon script en tête.
4. Les réponses peuvent mettre à jour la fiche (Enterprise selon la section « question » ; la page se contredit ailleurs). La
   mise à jour a lieu quand on enregistre l'appel, pas avant ; d'ici là, brouillon gardé tout seul. Si deux questions visent le
   même champ vide, seule la dernière valeur est gardée.
5. L'issue et le type d'appel se choisissent dans la même fenêtre ; une case crée la tâche de suite.
6. Personne ne décroche : rien de spécifique dans la page. Mobile : non dit.
- **À garder** : issue, réponses et tâche suivante en un seul enregistrement ; brouillon. Problème résolu : ressaisir après l'appel.
- **À éviter** : un long document à faire défiler ; des fonctions coupées selon l'abonnement ; aucune voie pour l'appel manqué.

### Close (lu à fond) [V][R]
1. Où : un champ « Playbook » sur la fiche de l'appel ; applicable avant, pendant ou après.
2. Forme : **pas de script**. Un « playbook » est une liste d'issues possibles, des champs à remplir, un modèle de note et une
   consigne pour le résumé automatique.
3. Les champs remplis vont sur la fiche du prospect.
4. L'issue peut être proposée d'après la transcription ; la personne corrige.
5. Personne ne décroche et mobile : non dits sur ces pages.
- **À garder** : « quoi recueillir et quelles issues », sans texte à lire. Pour une personne qui connaît son métier, c'est le
  plus petit script possible.
- **À éviter** : la part qui suppose l'enregistrement et la transcription (nos appels partent d'un téléphone personnel).

### noCRM, script de vente (lu à fond ; petites équipes) [V, page de vente : promesses]
1. Où : dans le compte, pendant l'appel.
2. Forme : questions et points à dire ; on coche les réponses du prospect au lieu d'écrire.
3. Réponses enregistrées automatiquement, puis envoyées sur la fiche en un clic (la page dit les deux ; l'écran n'a pas été vu).
4. Issue d'appel, répondeur, branches, script sur mobile : non dits.
- **À garder** : cocher au lieu de taper quand on tient un téléphone. Problème résolu : notes retapées ou perdues.
- **À éviter** : un script séparé de l'issue de l'appel.

### Aircall Playbooks (lu à fond ; option payante AI Assist Pro, avec transcription) [V]
1. Où : un volet d'aide en direct dans le logiciel d'ordinateur, à côté de l'appel.
2. Forme : des sections, chacune avec un but et des exemples de questions.
3. Pendant l'appel, chaque section passe seule à « en cours » puis « faite » ; l'administrateur peut permettre d'en changer.
4. Après l'appel, un résumé rédigé par section, modifiable.
5. Mobile : l'article mobile ne parle que des commandes d'appel, des étiquettes et des notes, pas de script.
- **À garder** : voir d'un coup d'œil ce qui reste à demander. Nous pouvons le faire sans IA (question répondue = cochée).
- **À éviter** : dépendre d'une transcription.

### Survol
- **JustCall** [V] : le script est dans un onglet du volet d'appel ; le nom du client s'insère tout seul ; liste déroulante s'il
  y en a plusieurs. Répondeur et mobile non dits.
- **GoHighLevel** [V] : seul produit lu qui dit mettre le script **sur le téléphone pendant l'appel**, par une icône sur l'écran
  d'appel de son application ; textes préparés par un administrateur. Vaut pour les appels passés dans son application.
- **Outreach** [V][R] : le texte à laisser sur répondeur est écrit dans la tâche d'appel elle-même, ou déposé automatiquement ;
  des points à dire personnalisés peuvent aussi y figurer.
- **Salesloft** [R] : message vocal pré-enregistré quand personne ne répond, issues « pas de réponse » ou « message laissé ».
- **Gong, Chorus** [E] : des aides en direct sont annoncées ; les sources se contredisent sur qui les voit. Rien d'établi.
- **Zoho** [E] : une demande de script à l'écran sur leur forum, sans réponse officielle vue. **Pipedrive** : non étudié.
- **Outils solaires** (SalesRabbit, SPOTIO, Enerflo) [E] : aucun guide d'appel téléphonique trouvé.

## Constats — FONCTIONNALITÉS

- **Z7-1. L'usage de notre script n'est pas mesuré.** Voir « À lire en premier ». Preuve : code du dépôt. Pour TAQINOR : compter
  avant de refaire ou de supprimer.
- **Z7-2. Le script s'affiche à côté de la fiche ou dans le volet de l'appel, jamais à sa place.** HubSpot (volet droit), Aircall
  et JustCall (volet d'appel) [V]. Chez nous, il est déplié dans la ligne ou dans un dialogue étroit.
- **Z7-3. Sur le téléphone, c'est rare.** Un seul produit lu le documente (GoHighLevel), et pour ses propres appels [V]. Aucun
  produit lu ne montre un script lié à un appel passé avec le téléphone personnel. Pour TAQINOR : la vue téléphone est à
  concevoir nous-mêmes.
- **Z7-4. Trois formes : texte à lire (JustCall), questions à réponses ou cases (HubSpot, noCRM), sections avec un but (Aircall).**
  Aucune branche documentée. Pour TAQINOR : des questions qui se sautent quand la fiche sait déjà (nous le faisons) suffisent.
- **Z7-5. Close fonctionne sans texte : champs et issues** [V]. Le « script » peut se réduire à ce qu'il faut recueillir.
- **Z7-6. Les réponses remplissent la fiche, à deux moments différents** : à l'enregistrement de l'appel (HubSpot, avec brouillon)
  ou au fil de l'eau (noCRM, promis). Nous écrivons au fil de l'eau : rien ne se perd, mais il n'y a pas de retour en arrière
  visible dans le panneau.
- **Z7-7. L'issue se note au même endroit que le script** chez HubSpot et Close [V]. Chez nous, il faut descendre puis passer au
  panneau « Fait ».
- **Z7-8. Pour l'appel manqué, les outils mettent le texte du message vocal dans la tâche** (Outreach [V]) ou le déposent seuls
  (Outreach, Salesloft). Aucune page lue ne documente, depuis le script, l'envoi d'un message écrit après un appel manqué.
  Notre WhatsApp après appel manqué serait un plus, pas un rattrapage.
- **Z7-9. Choisir le script selon la situation est automatisé** (règles HubSpot ; nos scripts par touche font déjà cela).

**Contre-argument.** Chaque outil demande quelqu'un pour écrire et tenir les scripts. À une ou trois personnes, un script par
segment, touche et langue vieillit vite ; remplir la fiche depuis l'appel peut aussi écraser une bonne valeur par une réponse
approximative. Le plus petit dispositif (Close : champs et issues) peut suffire.

## Constats — FACILITÉ D'USAGE

- **Z7-10. Les conseils de forme convergent : une trame, pas un texte à réciter** (openclassrooms, Aircall, Close [V] ; deux des
  trois sont des éditeurs). openclassrooms ajoute : sous les yeux, facile à parcourir pendant qu'on parle, connu d'avance.
- **Z7-11. Aucune longueur mesurée n'a été trouvée.** Close dit que les bons mots à chaque étape comptent plus que la longueur,
  avec une ouverture d'une phrase [V]. Aircall ne donne aucun chiffre [V].
- **Z7-12. Questions : ouvertes pour découvrir** (openclassrooms [V]) ; **11 à 14 dans un entretien de découverte** selon Gong,
  sur 519 000 appels enregistrés (corrélation, éditeur, rendez-vous entre entreprises) [V]. Cela ne dit rien d'un premier appel
  de deux minutes : notre plafond de cinq n'est ni confirmé ni contredit.
- **Z7-13. Une question à la fois aide le débutant, grouper aide qui va vite.** Le service public britannique conseille de
  commencer par une question par page, et prévoit de grouper pour des agents qui passent vite d'une tâche à l'autre [V]. Pour
  une commerciale qui fait des dizaines d'appels : tout visible, court, la question en cours mise en avant.
- **Z7-14. Dire la question avec souplesse améliore la justesse de la réponse quand la notion est floue** (enquêtes
  téléphoniques, expérience en laboratoire, 1997 : de 27 % à 87 % de réponses justes ; presque parfait des deux façons quand
  la notion est claire) [R]. Des extraits disent que l'appel dure alors plus longtemps [E]. Pour TAQINOR : écrire sous la
  question ce qu'on cherche à savoir (« été différent ? » = la facture monte-t-elle avec la clim), pas seulement la phrase.
- **Z7-15. Voix de commerciaux** (forums anglophones de prospection à froid, immobilier et marketing, 2011-2023 ; rien en
  français, en arabe, sur le solaire ni sur la relance d'une demande reçue) :

  | Thème | Auteurs distincts | Poids |
  |---|---|---|
  | Lu, cela s'entend : mécanique, repérable, impersonnel | 6 (2 en [V], 4 en [R]) | thème établi |
  | Utile comme trame ou liste de choses à recueillir | 5 (1 en [V], 4 en [R]) | thème établi |
  | Le dire au mot près donne des résultats réguliers | 3 en [V] | à peine établi |
  | Indispensable au débutant, ou pour que tous disent pareil | 2 en [V] (+1 en [E]) | anecdote à thème |
  | Il s'use à force d'être répété | 2 en [R] | anecdote |
  | Manipuler des feuilles pendant l'appel gêne | 2 en [V] | anecdote |

- **Z7-16. Pourquoi ils n'ouvrent PAS un script dans leur logiciel : aucune voix lue n'en parle.** Des articles d'éditeurs
  avancent la longueur et le temps pour le retrouver [E] : non retenu.
- **Z7-17. Poser les yeux, lire en écoutant : non établi.** Des extraits parlent d'une gêne entre lecture et parole entendue,
  mais aucune étude sur un commercial à l'écran n'a été trouvée et la page visée a refusé la lecture.

**Contre-argument.** Des praticiens défendent le mot à mot parce que les phrases éprouvées donnent des résultats prévisibles
(Z7-15, troisième ligne). Et des « repères » supposent que la personne connaît déjà ses phrases : une nouvelle recrue, en
darija, aurait besoin du texte entier.

## Constats — BEAUTÉ

Peu de matière : aucune page lue ne montre ni ne mesure un « beau » script, et aucun écran de produit n'a été vu (lecture de
texte seulement).

- **Z7-18. Deux objets différents se mélangent : ce qu'on DIT et ce qu'on doit SAVOIR.** Des normes d'enquête téléphonique
  demandent de les distinguer par la taille et la couleur [E, les deux pages officielles ont refusé]. Chez nous, la phrase à
  dire, les explications, « non compté » et les consignes voisinent en 12 et 14 px (lu dans le code).
- **Z7-19. Le texte lu en parlant mérite la plus grande taille du panneau.** Déduction, non une source : chez nous il a la même
  que les libellés des questions.
- **Z7-20. Hiérarchie utile, tirée des produits lus** : le but de la section, puis les questions, puis un témoin « fait »
  (Aircall [V]) ; des cases plutôt que des champs de saisie (noCRM [V]).
- **Z7-21. Ton** : court, des mots de conversation ; dire la raison de l'appel est associé à 2,1 fois plus de rendez-vous sur
  90 380 appels à froid (Gong, éditeur, corrélation) [V]. Chez nous la raison est évidente (le formulaire) et notre ouverture
  la dit déjà.

**Contre-argument.** Grossir la phrase à dire et aérer pousse les questions et l'issue hors de l'écran, surtout au téléphone :
la beauté se paie en défilement, qui est déjà notre défaut.

## Études et données sur l'effet d'un script

| Source | Ce qu'elle dit | Limite |
|---|---|---|
| Étude sur les scripts de service, *Production and Operations Management*, 2013 (expérience en vidéo) [V, résumé] | Plus de script ne change pas la qualité perçue d'un service standard ; pour un service sur mesure, l'échange très scripté est le moins bien noté. Seule citation : « predominantly scripted encounter » désigne ce cas. | qualité perçue, pas une vente ; effectif non lu |
| Entretien au mot près ou souple, *Public Opinion Quarterly*, 1997 [R] | voir Z7-14 | enquête, pas une vente ; scénarios fictifs |
| Gong, phrases d'ouverture (éditeur) [V] | voir Z7-21 | corrélation, appels à froid entre entreprises |
| Gong, découverte (éditeur) [V] | voir Z7-12 | corrélation, rendez-vous longs |

**Script suivi contre non suivi, sur le résultat d'un appel : rien trouvé** (requêtes : « scripted versus unscripted telephone
sales… », « script usage service encounters… »). Les chiffres de blogs d'éditeurs vus en extrait (par exemple 5,4 % contre
2,1 %) sont sans méthode : écartés.

## Ce qui se contredit

- Au mot près (certains praticiens) contre trame (openclassrooms, Aircall, Close et la majorité des voix).
- HubSpot écrit à deux endroits de sa page des niveaux d'abonnement différents pour la mise à jour de la fiche.
- noCRM dit à la fois « enregistré tout seul » et « envoyé sur la fiche en un clic ».

## La question posée : meilleur script, le fondre dans la ligne, ou l'abandonner ?

**Proposition : le fondre dans la ligne, garder le panneau, et mesurer.** Sous le numéro : la raison de l'appel en une phrase et
les trois premières questions encore sans réponse, cochables. Le panneau complet reste à un clic. Après quatre semaines, ce
qui n'a pas servi est retiré.

**Contre-argument pour l'abandon.** La personne principale fait environ 100 % du planifié et compose depuis son téléphone ; si
elle connaît ses cinq questions, chaque élément de plus sur la ligne ralentit ses 31 étapes par jour. **Contre-argument pour le
statu quo amélioré.** Le script sert surtout à la prochaine recrue et aux cas pro ou agricole, moins fréquents : le fondre pour
le résidentiel risque d'oublier ces cas. Aucune source lue ne tranche.

## À garder / à éviter

| À garder | Problème résolu |
|---|---|
| Ce qu'il reste à demander, visible et coché au fil de l'appel | oublier une question |
| Réponse = un clic ou une case | taper en parlant |
| Issue au même endroit que les questions | appels clos sans issue |
| Script choisi tout seul selon la touche | chercher le bon texte |
| Texte du répondeur affiché quand il sert | improviser après la sonnerie |

| À éviter | Pourquoi |
|---|---|
| Paragraphe à réciter en premier plan | cela s'entend (Z7-15) |
| Issue et numéro tout en bas | ce sont les deux gestes certains de tout appel |
| Un message à l'écran par réponse | bruit pendant qu'on écoute |
| Fonction qui exige enregistrement et transcription | nos appels sortent d'un téléphone personnel |
| Document long à faire défiler | introuvable en parlant |

## Dix idées pour TAQINOR

| # | Idée | Exigence observable | Fini quand |
|---|---|---|---|
| 1 | Mesurer l'usage du script (Z7-1) | ouverture du panneau et réponse donnée depuis lui sont comptées par appel | un chiffre « appels notés avec panneau ouvert » se lit après une semaine |
| 2 | Raison de l'appel et trois repères sous le numéro | sur une étape d'appel, numéro, phrase et jusqu'à trois questions sans réponse visibles sans clic | vu à 1440 × 900 et à 390 px ; un clic sur un repère enregistre la réponse |
| 3 | Les deux gestes certains en haut | numéro, « Pas de réponse » et « Joint » au-dessus du script | aucun défilement pour les atteindre aux deux tailles |
| 4 | Appel manqué en un geste | « Pas de réponse » note l'issue et propose le WhatsApp prêt ; le texte répondeur s'affiche aux appels 2 et 4 | deux clics au plus jusqu'au message ouvert |
| 5 | « Dire » et « savoir » séparés | phrase à dire en 16 px au moins, consignes à part et plus discrètes | taille mesurée à l'écran ; aucune consigne dans le bloc à dire |
| 6 | Ce qu'on cherche sous chaque question | une ligne « on veut savoir… » sous les questions ambiguës (été, occupation, type de bien, objectif) | la commerciale peut la dire avec ses mots ; la ligne tient sur une ligne au téléphone |
| 7 | Cocher sans bruit | réponse marquée faite sur place, sans message ; annulation possible | cinq réponses = zéro message empilé, cinq coches, une annulation testée |
| 8 | Vue téléphone qui survit à l'appel | à 390 px, après avoir composé puis être revenu, même panneau, même question, issue collée en bas | essai sur un vrai téléphone, appel réel |
| 9 | Objections en pastilles | trois ou quatre pastilles visibles, réponse en trois lignes au plus | un seul toucher pour lire la réponse |
| 10 | Panneau complet réservé à qui le veut | replié par défaut après le premier appel réussi ; choix gardé par personne et par segment | une nouvelle recrue le voit ouvert, l'habituée non, sans réglage à chercher |

## Non vérifié

- Aucun écran de produit vu : tout vient de textes. La beauté des produits n'est pas jugée.
- Script sur mobile chez HubSpot, Close, noCRM, JustCall.
- Aides en direct de Gong et Chorus ; guide d'appel de Pipedrive, Zoho et des outils solaires.
- Lire un écran en écoutant au téléphone ; longueur idéale d'un script ; normes de mise en forme des enquêtes (pages refusées).
- Aucune voix en français, en arabe ou en darija sur l'usage d'un script.
- Nos propres écrans : constats tirés du code, non rejoués au navigateur.

## Zones encore minces

1. Combien d'appels ouvrent le panneau, et combien de réponses en sortent ? (mesure à poser)
2. La commerciale, avec ses mots : qu'est-ce qu'elle regarde pendant l'appel ?
3. À quoi ressemblent HubSpot, noCRM et GoHighLevel à l'écran (captures réelles) ?
4. Ordinateur ou téléphone sous les yeux pendant l'appel, chez nous ?
5. Les phrases darija du panneau sont-elles dites telles quelles ?
6. Un script reçu après une demande (et non à froid) change-t-il les réponses des commerciaux ?

## Budgets

Recherches web : 23 sur 25. Lectures de pages : 57 sur 60 (37 lectures par résumé, 20 relectures du texte brut).

## Thèmes nouveaux

Vérifié par recherche de mots dans les autres fichiers de `recherche/` : « script d'appel » n'apparaît que dans `ROUNDS.md` ;
« playbook » seulement dans R1 et Z2 (issues et séquences, pas le guide à l'écran) ; « branch » dans R1 et Z6 (autre sujet) ;
« messagerie vocale, répondeur, voicemail » dans R1, Z2, Z3 (issues et annonce, non comptés ici comme neufs). Z8, écrit en
parallèle, n'a été vu que par cette recherche de mots.

**10 thèmes nouveaux** :
1. où s'affiche le script (volet de la fiche, volet d'appel, téléphone) ;
2. sa forme (texte, questions, cases, sections ; pas de branches documentées) ;
3. réponses qui remplissent la fiche : à quel moment, avec quel risque ;
4. l'usage de notre script n'est pas mesuré (le « 23 » compte autre chose) ;
5. mot à mot contre trame : études sur les scripts ;
6. voix de commerciaux sur les scripts ;
7. nombre de questions et une à la fois ou groupées ;
8. dire la raison de l'appel à l'ouverture ;
9. séparer à l'œil ce qu'on dit de ce qu'on doit savoir ;
10. fondre, garder ou abandonner le script.
