# Z11 — La file au téléphone, le réveil des dossiers froids, le relais entre personnes

Round 5. Lane ouverte le 27/12/2026 (date du poste). Écrit au fil de la lecture.

Trois sujets : (T) faire sa file au téléphone, d'une main ; (R) les dossiers froids et leur réveil ; (P) le relais quand
une personne est absente ou part.

**Marques.** « page lue » = page ouverte dans cette lane (le lecteur passe par un petit modèle qui restitue la page : les
courtes citations sont à revérifier avant d'être recopiées). « extrait seulement » = vu dans un résultat de recherche,
ne fonde rien. Les textes anglais sont paraphrasés ; seuls des libellés de boutons sont repris. « code lu » = notre dépôt lu dans cette lane, non essayé à l'écran.

## Ce que notre code fait déjà (lu dans cette lane, avant le web)

À connaître avant de proposer : la synthèse ne décrit pas ces deux écrans.

- **Confier des dossiers** (`backend/django_core/apps/crm/delegation.py`,
  `frontend/src/features/crm/relances/DelegationDialog.jsx`) : tout ou rien (tous les dossiers vivants d'une personne),
  un aperçu chiffré avant le geste, une étape « prévenir le client » au choix (décochée par défaut), le repreneur est
  notifié. Pas de dates, pas de retour : l'écran dit qu'il faut déléguer à nouveau pour les reprendre.
- **Absence** (`models_cadence.py::PeriodeAbsence`) : dates, motif, remplaçant nommé. Effet : aucun retard compté. Aucune
  étape déplacée ni confiée.
- **Liste froide** (`liste_froide.py`, `frontend/src/pages/crm/ListeFroideCard.jsx`) : la commerciale tire elle-même ses
  appels (10 proposés, 30 au plus, plafond de 30 ouverts, deux essais par dossier, jamais le même jour), ordre fixe
  par groupe puis du plus récent au plus ancien.
- Une étape n'a pas de responsable propre : elle suit le responsable de la fiche. Couvrir quelqu'un impose donc
  aujourd'hui de changer le propriétaire de la fiche.

## Constats — sujet T : la file au téléphone

Toutes les pages ci-dessous : lues le 27/12/2026.

### FONCTIONNALITÉS

- **Z11-1. La question posée après l'appel ne vient souvent que si l'appel a décroché.** Pipedrive sur iPhone : la fiche
  de compte rendu ne s'affiche que si l'appel sortant a été décroché, et seulement pour les appels lancés depuis
  l'application. Sur Android elle couvre aussi les appels faits hors de l'application, à condition de donner à Pipedrive
  le rôle d'identification des appels. https://support.pipedrive.com/en/article/calling-and-logging-calls-in-the-mobile-app.md
  (page lue). *Pour nous* : 675 appels sur 1 143 ne décrochent pas. La question de retour doit venir aussi, et d'abord,
  pour un appel sans réponse. Un site web ne sait pas si l'appel a décroché (R6-33) : il demande, il ne devine pas.
- **Z11-2. Une application ordinaire ne peut pas lire le journal d'appels du téléphone.** La règle de Google Play
  réserve cette permission à l'application téléphone ou assistant par défaut, avec une exception à vérifier pour les CRM
  d'entreprise. https://support.google.com/googleplay/android-developer/answer/9047303 (**extrait seulement** : ne fonde
  rien). Pour notre site web la question ne se pose pas. Le report automatique des appels n'est pas une piste.
- **Z11-3. La dictée du clavier suffit à la « note vocale ».** noCRM ne fait rien de plus : la reconnaissance vocale du
  téléphone écrit directement dans le champ de commentaire.
  https://help.nocrm.io/en/articles/38-use-the-nocrm-mobile-app (page lue). Pipedrive va plus loin : mémo vocal
  enregistré, avec ou sans transcription ; une note transcrite liée à une activité est limitée à une minute sur iOS et
  deux sur Android. Les langues de transcription ne sont pas dites.
  https://support.pipedrive.com/en/article/audio-notes-in-the-mobile-apps.md (page lue). La dictée en darija ou en arabe
  marocain n'est pas vérifiée (liste de langues de Gboard vue en extrait seulement).
  *Pour nous* : une note prévue pour la dictée (grand champ, micro du clavier non gêné), pas un enregistreur à construire.
- **Z11-4. Une file sur téléphone avec « Sans réponse » en un filtre.** respond.io : un bouton « Unreplied » en bas à
  droite de la liste. https://respond.io/help/mobile-app/messaging-from-your-mobile (page lue). Confirme EX-01/EX-28.

### FACILITÉ D'USAGE

- **Z11-5. Quand l'issue ne se saisit pas au téléphone, les utilisateurs disent qu'elle se perd.** Un fil du forum
  HubSpot, 2017 à 2020 : **15 auteurs distincts** hors équipe HubSpot (compte fait par le lecteur de page, à revérifier),
  en anglais, demandent l'issue d'appel sur l'application ; certains écrivent que les commerciaux doivent repasser à
  l'ordinateur et perdent l'information, d'autres que c'est rédhibitoire.
  https://community.hubspot.com/t/call-logging-recording-mobile-app/2020 (page lue). FONDÉ. Ancien : HubSpot a changé
  depuis. *Pour nous* : sur le téléphone, chaque issue et chaque champ de l'ordinateur doivent exister ; pas de version
  « réduite » de la saisie.
- **Z11-6. La question de retour qui disparaît après une mise à jour se remarque tout de suite.** Trois fils du forum
  Zoho, un auteur chacun : la fenêtre ne s'affiche plus, ou l'appel est noté sans le champ de description, ou le journal
  n'arrive « qu'une fois sur deux » (paraphrase). Trois auteurs distincts, anglais, dates non affichées.
  https://help.zoho.com/portal/en/community/topic/mobile-apps-not-automatically-logging-calls ·
  https://help.zoho.com/portal/en/community/topic/logging-out-going-calls-in-mobile-app ·
  https://help.zoho.com/portal/en/community/topic/call-logs-only-works-part-of-the-time (pages lues). *Pour nous* : la
  question de retour doit survivre à la fermeture du navigateur ; un appel lancé et pas encore noté se voit sur la ligne.
- **Z11-7. Le balayage est peu uniforme, et un balayage complet peut agir seul.** respond.io : glisser à gauche montre
  « Close », à droite « Snooze » ; il faut ensuite toucher le bouton. Zoho CRM Android : un balayage complet lance
  tout seul la dernière action proposée ; actions fixes, ni confirmation ni annulation décrites.
  https://help.zoho.com/portal/en/kb/crm-nextgen/crm-mobile/android/customization/articles/nextgen-swipe-actions-in-zoho-crm-android-app
  (page lue). Les articles mobiles lus de Close et de HubSpot ne parlent pas de balayage (HubSpot : une coche à gauche du
  nom). Confirme R6-31 : bouton visible d'abord ; si balayage, il montre et n'exécute pas.
- **Z11-8. Un seul écran de saisie, bouton d'enregistrement en bas, suite comprise.** SPOTIO (vente sur le terrain) :
  résultat, note, pièce jointe, puis un interrupteur « suite » (type, date, heure, rappel, responsable), et un bouton
  jaune en bas qui enregistre et pose la suite. https://support.spotio.com/hc/en-us/articles/20615679011223-Mobile-Log-Activity-Screen
  (page lue). *Pour nous* : la feuille de retour d'appel tient en un écran, le bouton reste collé en bas.
- **Z11-9. Barre du bas courte.** noCRM : quatre icônes (liste, accueil avec les fiches à travailler, recherche, ajouter).
  Close : boîte de réception, fiches, contacts, affaires, rapports ; ouvrir une fiche depuis une liste n'offre ni
  « suivant » ni « précédent » sur téléphone. https://help.close.com/docs/close-mobile-app (page lue). Le second point est
  le défaut à éviter.
- **Z11-10. La prise en main change sans cesse.** 1 333 observations de rue (2013) : une main 49 %, téléphone calé 36 %,
  deux mains 15 %, avec des changements très fréquents. L'auteur déconseille de parier sur une main.
  https://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php (page lue : c'est l'étude que
  R6-32 n'avait pas lue). *Pour nous* : gestes fréquents en bas et au centre, rien de vital en haut à gauche, pas
  d'interface « main droite ».

### BEAUTÉ

Rien de neuf. Aucune des pages lues ne donne une hauteur de ligne, une mesure ou une capture lisible d'une liste du jour
sur téléphone. La page Apple sur les listes n'a rendu que son titre (voir « non lu »). Le manque reste entier : il faut
des captures.

**Contre-argument (sujet T).** Au téléphone, la commerciale ne fait que 362 gestes sur 2 433 (15 %). Refaire la ligne,
la barre du bas et le retour d'appel pour le téléphone peut coûter plus que ce qu'il rend, si ces gestes sont ceux des
trajets et des soirs. Personne ne lui a demandé quand et pourquoi elle utilise le téléphone. À demander avant de
dessiner. Deuxième limite : toutes les applications lues sont installées ; la nôtre est un site, et plusieurs de leurs
mécanismes (détection de l'appel, micro intégré) ne se transposent pas.

## Constats — sujet R : dossiers froids et réveil

### FONCTIONNALITÉS

- **Z11-11. La liste des devis non vendus sépare « jamais tenté », « injoignable » et « contacté ».** ServiceTitan
  (logiciel pour artisans) : un onglet des devis non vendus ; les affaires ouvertes ont trois états, jamais tentée,
  injoignable ou contactée ; filtres par métier, technicien, dates ; tri par colonne ; date de prochaine relance sur chaque affaire.
  https://help.servicetitan.com/docs/use-the-follow-up-screen (page lue). *Pour nous* : la « Liste froide » donne trois
  comptes par origine et ne montre aucun dossier avant la prise. Pouvoir les voir, avec ce qui a déjà été tenté.
- **Z11-12. Sortir un dossier de la liste est un geste à part, réversible.** Même produit : « Dismiss » puis
  confirmation, « Reopen » plus tard ; aucun motif demandé ; la sortie automatique ne vient que d'une vente.
  https://help.servicetitan.com/docs/follow-up-on-opportunities-1 (page lue). *À éviter* : la sortie sans motif.
  *À garder* : le dossier écarté reste retrouvable. Chez nous, rien n'écarte un dossier de la liste froide depuis la
  carte avant de l'avoir appelé.
- **Z11-13. Deux plafonds pour un lot : en cours et par jour.** Outreach limite les prospects actifs par personne et les
  ajouts sur 24 heures ; le surplus reste en attente puis entre quand une place se libère ; l'ordre n'est pas dit.
  https://support.outreach.io/support/solutions/articles/159000426245 (page lue ; réglage d'éditeur pour de la
  prospection). *Pour nous* : la liste froide a déjà un plafond d'ouverts (30) et une prise choisie (10 proposés) ; il
  manque seulement un repère par jour quand la file est déjà chargée.
- **Z11-14. Une durée légale donne une limite d'âge au réveil (France, repère seulement).** CNIL, référentiel de gestion
  commerciale : les données d'un prospect non client se gardent trois ans à compter de leur collecte ou « du dernier
  contact émanant du prospect » ; nos appels sans réponse ne remettent donc pas le compteur à zéro. Au terme, on peut
  redemander, et sans réponse positive on supprime ou on archive.
  https://www.cnil.fr/sites/cnil/files/atoms/files/referentiel_traitements-donnees-caractere-personnel_gestion-activites-commerciales.pdf
  (PDF lu, texte extrait). La règle marocaine équivalente n'est pas vérifiée (R5 n'a pas lu le texte de la loi 09-08).
  *Pour nous* : afficher la date du dernier signe venu du client sur chaque dossier à réveiller, et trier avec.

### FACILITÉ D'USAGE

- **Z11-15. Un dossier en attente qui revient monte dans le travail du jour.** noCRM : mis en « Standby » avec un
  rappel, il reparaît le jour dit dans « Today's Reminders » de l'accueil.
  https://help.nocrm.io/en/articles/129-what-are-today-s-reminders (page lue). Confirme EX-18 et le réveil daté.
- **Z11-16. Pas d'écartement en lot chez ServiceTitan** : la foire aux questions le dit (**extrait seulement**). Ne fonde
  rien.

### BEAUTÉ

Rien de neuf : les pages lues n'ont pas d'image lisible de ces listes.

### Ce que disent les données sur la relance d'anciens prospects

**Aucune étude indépendante trouvée** (deux recherches, dont une large). Les taux qui circulent (de quelques pour cent à
60 % selon la page) viennent d'agences et d'éditeurs qui vendent la relance, sans définition ni méthode comparables
(**extraits seulement**, non retenus). L'étude universitaire la plus proche (Thomas, Blattberg et Fox, 2004, *Journal of
Marketing Research*) porte sur d'anciens **clients**, pas sur des devis jamais signés (**extrait seulement**). Aucun
chiffre ne doit entrer dans une exigence : il faut mesurer le nôtre (réponses, visites, devis par dossier pris).

**Contre-argument (sujet R).** Chaque dossier froid pris prend un créneau à une demande neuve, qui vaut sans doute plus.
Avec une personne qui porte 90 % du travail et 58 demandes jamais appelées, la meilleure liste froide est peut-être une
liste fermée tant que les demandes neuves et les retards ne sont pas à zéro. Aucune source lue ne compare les deux.

## Constats — sujet P : le relais entre personnes

### FONCTIONNALITÉS

- **Z11-17. Couvrir sans changer le propriétaire : choisir des tâches, pas des clients.** Montage proposé sur le forum
  Zoho (un « kiosque » à construire soi-même, pas une fonction standard) : on choisit de qui on reprend les tâches et
  une date limite d'échéance, un remplaçant par type de tâche, un niveau d'accès ; l'écran final montre ce qui a changé.
  Les clients ne bougent pas. Le retour se fait à la main, en repassant l'écran, et l'accès partagé reste tant que
  personne ne le retire. https://help.zoho.com/portal/en/community/topic/kiosk-studio-session-13 (page lue,
  non datée). *Pour nous* : impossible aujourd'hui, une étape n'a pas de responsable propre
  (`RelanceEtape` n'a que `traite_par`, code lu). L'exigence EX-11 (« une étape change de main en 2 gestes ») oblige donc
  soit à ajouter ce champ, soit à déplacer toute la fiche.
- **Z11-18. Personne d'absent : la réponse d'un client libère le dossier.** Help Scout (nouveauté du 21/06/2026) : si le
  client relance alors que la personne est absente, la conversation perd son responsable pour que quelqu'un d'autre
  la prenne. https://updates.helpscout.com/tags/inbox/ (page lue). Intercom : option « reassign replies », au cas par cas, à la
  réponse du client, pas en masse ; l'article ne dit pas ce que voit la personne au retour.
  https://www.intercom.com/help/en/articles/6522874-manage-teammate-status-in-the-next-gen-inbox (page lue).
  *Pour nous* : la réponse arrive sur le téléphone personnel de l'absente ; l'ERP ne la verra pas. Le mécanisme ne se
  transpose pas (voir Z11-22).
- **Z11-19. Désactiver un compte ne déplace rien tout seul.** Pipedrive : les affaires restent au nom du compte
  désactivé, à réattribuer avant ou après la désactivation, en lot depuis la liste.
  https://support.pipedrive.com/en/article/what-happens-when-a-user-gets-deactivated.md (page lue). L'article ne dit pas
  ce que deviennent les activités d'un compte désactivé. *À éviter* : des dossiers vivants sur un compte que personne
  n'ouvre. *Pour nous* : 44 des 49 retards sont sur les comptes B, C, D (PROD, synthèse) ; la délégation existe déjà et
  accepte de partir d'un autre compte, mais rien ne la propose au bon moment.
- **Z11-20. Au départ d'un vendeur, le choix du repreneur compte.** Une grande entreprise (Fortune 500), un an après
  les changements de vendeur : ventes aux clients en baisse de 13,2 à 17,6 % ; un repreneur interne au profil proche
  limite mieux la perte qu'une nouvelle recrue ou qu'une « vedette ». Shi, Sridhar, Grewal, Lilien, *Journal of
  Marketing*, 2017. https://opus.lib.uts.edu.au/handle/10453/124446 (résumé lu) ·
  https://ama.org/2019/08/08/avoiding-revenue-losses-when-sales-reps-leave (page lue). Entre entreprises, comptes déjà
  clients : **ne pas transposer le chiffre** à des devis de particuliers. À une à trois personnes il n'y a pas de choix
  de profil ; reste l'idée : un départ coûte, il se prépare.
- **Z11-21. Un remplacement n'est pas que perte.** Étude citée par l'association américaine du marketing : une rupture
  de la relation baisse la revente (28,1 %) et monte la vente nouvelle (50,6 %) ; 2 040 clients d'un logisticien européen,
  quatre ans. https://www.ama.org/2019/10/30/how-to-protect-b2b-customer-relationships-after-sales-staff-departures/
  (page lue). Logistique entre entreprises : sert seulement de contre-argument.

### FACILITÉ D'USAGE

- **Z11-22. Ce que voit le client : un numéro qui change.** Déduction, sans source : chaque personne appelle depuis son
  propre téléphone, donc un relais fait arriver le client d'un numéro inconnu, et ses messages continuent d'arriver chez
  l'absente. Chez nous une étape « passation » (WhatsApp à envoyer par le repreneur) existe pour un transfert définitif
  (code lu) ; rien pour une absence, où c'est la personne **qui part** qui devrait prévenir avant de partir.
- **Z11-23. La couverture à durée limitée est demandée, peu fournie.** Forum HubSpot : un auteur demande un accès
  temporaire pour un remplaçant, qui se ferme seul (**1 auteur : anecdote**).
  https://community.hubspot.com/t/ability-to-assign-a-covering-owner-for-sick-and-holiday-leave/52569 (page lue). Autre fil :
  une demande de reprise automatique au retour, deux de réattribution pendant le congé.
  https://community.hubspot.com/t/out-of-office-leave/63410 (page lue, déjà connu par R3-5). Aucun CRM lu ne documente un
  retour automatique.

### BEAUTÉ

Rien de neuf. Aucune page ne montre l'écran du repreneur.

**Trou (pas un constat).** Aucune page lue ne décrit ce que voit celui qui reçoit : ni résumé par dossier, ni
« promesses en cours ». C'est à dessiner sans référence (PARI).

**Contre-argument (sujet P).** Avec une personne principale et zéro absence déclarée en 90 jours, un relais temporaire
avec retour est du travail pour un cas rare. « Reporter en lot à la date du retour, sauf les rappels promis que le
responsable prend à la main » coûte bien moins et ne change aucun numéro pour le client.

## À garder / à éviter

| Sujet | À garder | Problème que cela règle | À éviter |
|---|---|---|---|
| T | feuille de retour en un écran, bouton collé en bas, suite comprise (SPOTIO) | noter au pouce sans défiler | une question de retour réservée aux appels décrochés (Pipedrive iOS) |
| T | dictée du clavier dans la note (noCRM) | noter sans taper | construire un enregistreur vocal et le stocker |
| T | toutes les issues aussi sur téléphone | information perdue quand il faut revenir au bureau | balayage complet qui enregistre seul (Zoho) |
| R | voir les dossiers et leur état de tentative avant de prendre (ServiceTitan) | prendre à l'aveugle | sortie sans motif |
| R | deux plafonds, ce qui attend entre quand une place se libère (Outreach) | noyer la journée | un lot daté poussé sur la file |
| P | reprendre des échéances sans déplacer le client (montage Zoho) | couvrir une semaine sans tout transférer | un accès partagé que personne ne retire |
| P | proposer le transfert quand un compte se ferme | dossiers orphelins | attendre qu'on découvre les retards |

## Idées pour TAQINOR (exigence observable et « fini quand »)

| N° | Ce qu'on doit voir | Fini quand | Preuve |
|---|---|---|---|
| Z11-I1 | au retour d'un appel, la question vient que l'appel ait décroché ou non ; « Pas de réponse » est le premier bouton, sous le pouce | sur un vrai téléphone : appel sans réponse, retour, issue notée en 2 touchers au plus ; la question est encore là après fermeture et réouverture du navigateur | Z11-1, Z11-6 |
| Z11-I2 | le champ de note se dicte | en 390 pixels, le champ fait au moins 3 lignes et le micro du clavier écrit dedans, clavier ouvert, bouton « Enregistrer » toujours visible | Z11-3, Z11-8 |
| Z11-I3 | « Voir la liste » avant de prendre : nom, groupe, « jamais appelé » ou « appelé sans réponse le… », date du dernier signe du client | on peut lire les dossiers sans en prendre un ; les comptes de la liste égalent ceux de la carte | Z11-11, Z11-14 |
| Z11-I4 | un dossier sans signe du client depuis N mois (N à décider par le fondateur, avec l'avis d'un juriste) n'est plus proposé | un dossier d'essai trop ancien n'apparaît pas et l'écran dit combien sont écartés pour cette raison | Z11-14 |
| Z11-I5 | en déclarant une absence : « N rappels promis et N étapes tombent pendant l'absence », avec « Confier ces étapes », « Reporter au retour » ; au retour, ce qui n'est pas fait revient à son responsable | une absence d'essai d'une semaine : la file du remplaçant montre ces étapes avec « pour le compte de », le propriétaire de la fiche ne change pas, rien ne reste chez le remplaçant après la date | Z11-17, Z11-23 ; dépend d'un champ qui n'existe pas |
| Z11-I6 | avant une absence, pour chaque rappel promis : un message prêt, envoyé par la personne qui part, qui nomme le remplaçant et son numéro | le message est proposé, jamais envoyé seul ; l'étape du remplaçant affiche « client prévenu » ou « non prévenu » | Z11-22 (déduction, PARI) |
| Z11-I7 | un compte désactivé ou sans activité qui porte des dossiers vivants est signalé au responsable, avec « Déléguer » | désactiver un compte d'essai avec des dossiers montre leur nombre et ouvre la boîte existante avant de confirmer | Z11-19 |

## Non lu, non vérifié

- **Sites ou pages refusés, non contournés** : forum HubSpot, un fil sur les appels mobiles (403) ; aide PhoneBurner
  (403) ; dépôt de l'université du Kansas, article de Bendapudi et Leone 2002 (403) ; fiche App Store de Pipedrive (404).
- **Pages non rendues ou injoignables** : page Apple « Lists and tables » (titre seul) ; aide et site de Follow Up Boss
  (nom introuvable au moment de la lecture), donc les « ponds » et « smart lists » ne sont pas établis.
- **Non fait** : aucune application essayée, aucune capture d'écran regardée ; aucune hauteur de ligne mobile ; guide
  Material sur le balayage non lu (R6 couvre déjà la règle) ; aide Zoho Bigin sur les appels non trouvée ; SalesRabbit non
  lu (déjà refusé en R2) ; voix d'utilisateurs en français ou en arabe : aucune ; règle marocaine de conservation des
  données de prospects ; dictée en darija.
- Les comptes d'auteurs et les citations viennent d'un lecteur de page automatique : à revérifier avant de les recopier.
- Aucun essai de notre écran sur téléphone dans cette lane ; « code lu » n'est pas « vu à l'écran ».

## Budget

25 recherches sur 25. 41 appels de lecture de page sur 60, échecs et redirections comptés. Aucun texte adressé à un agent n'a été vu
dans les pages lues.

## Zones encore minces

1. (Fonctionnalités) Quel produit documente une couverture temporaire **avec retour automatique** ?
2. (Fonctionnalités) Que voit à l'écran celui qui reçoit des dossiers, chez Close, Follow Up Boss ou HubSpot ?
3. (Fonctionnalités) Que dit le texte marocain sur la durée de conservation d'un prospect non client ?
4. (Fonctionnalités) Combien de nos dossiers pris dans la liste froide ont donné une réponse, une visite, un devis ?
5. (Facilité) Quand et où la commerciale utilise-t-elle le téléphone ? Une question à lui poser.
6. (Facilité) Sur son téléphone, la question de retour d'appel survit-elle au passage par l'application d'appel ?
7. (Facilité) La dictée de son clavier écrit-elle correctement un mélange de français et de darija ?
8. (Beauté) À quoi ressemble la liste du jour sur téléphone chez Close, noCRM et Pipedrive (captures) ?

## Thèmes nouveaux par rapport à SYNTHESE.md

Compte sévère : une précision d'une exigence existante n'est pas un thème.

**5 thèmes nouveaux.**
1. (T) **Noter à la voix** : la synthèse ne parle ni de dictée ni de note vocale (Z11-3). Preuve faible à moyenne.
2. (R) **Comment se présente la liste à réveiller** : voir avant de prendre, avec l'état des tentatives. La synthèse ne
   mentionne pas notre « Liste froide », qui existe (Z11-11).
3. (R) **Limite d'âge d'un dossier réveillé**, comptée depuis le dernier signe venu du client (Z11-14). Repère français.
4. (P) **Ce que voit le client** quand quelqu'un d'autre le suit, et à quel numéro (Z11-22). Déduction ; une étape de
   passation existe déjà pour le transfert définitif.
5. (P) **Fermeture d'un compte** : le transfert se propose au moment où le compte se ferme (Z11-19).

**Précisions importantes, non comptées comme thèmes** (à reporter dans les exigences) :
- EX-47 : la question de retour doit couvrir l'appel sans réponse (Z11-1).
- EX-10 : retour des étapes à la fin de l'absence, sans changer le propriétaire (Z11-17).
- EX-11 : une étape n'a pas de responsable propre ; « changer une étape de main » demande un champ ou le transfert de la
  fiche (Z11-17).
- EX-10, EX-11, EX-05 : « Confier mes dossiers » (`delegation.py`) et la « Liste froide » existent déjà ; ne pas les
  redessiner à côté.

**Simples confirmations : 9.**
- Un filtre « sans réponse » sur la liste mobile (Z11-4) : EX-01, EX-28.
- Les issues disponibles au téléphone (Z11-5) : EX-28, EX-46.
- Une saisie interrompue ne se perd pas, l'appel non noté se voit (Z11-6) : EX-47, EX-49.
- Balayage jamais seul ni destructeur (Z11-7) : R6-31, EX-57.
- Un seul écran de saisie avec la suite (Z11-8) : EX-48.
- Gestes fréquents en bas, prise variable (Z11-9, Z11-10) : R6-32, EX-45.
- Plafond et prise choisie pour un lot (Z11-13) : déjà dans notre code.
- Écarter un dossier, réversible (Z11-12) : EX-05 « Classer ».
- Un dossier en attente revient dans le travail du jour (Z11-15) : EX-18.
