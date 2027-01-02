# Un e-mail transféré devient une tâche (TT-82) : proposition, rien n'est construit

## Recommandation
1. Oui, avec une boîte partagée Microsoft 365 neuve, réservée aux tâches, que seul l'ERP lit.
2. Chacun transfère à son adresse personnelle secrète ; l'expéditeur doit aussi être l'adresse de son compte, authentifiée. Sinon, rien.
3. Première version : titre et texte dans « À trier ». Pas de pièces jointes, pas de réponse automatique, aucune date devinée.
4. Le lecteur de courrier déjà présent dans l'ERP ne suffit pas tel quel : il faut une connexion par l'API de Microsoft (Graph).
5. Avant tout code : vérifier que cette connexion peut être limitée à cette seule boîte, et son coût (pages Microsoft non consultées).
6. En attendant, le partage depuis un téléphone Android et le raccourci iPhone existent déjà.

## Ce qui existe déjà (les chemins `apps/`, `core/`, `erp_agentique/`, `authentication/` sont sous `backend/django_core/`)
**Courrier entrant**
- Un lecteur de boîte IMAP commun (`core/email_intake.py:160`, `:197`), avec identifiant et mot de passe ; mot de passe lu dans une variable d'environnement (`core/integrations.py:112-120`).
- Il passe toutes les 10 minutes (`erp_agentique/celery.py:566-568`, `apps/ventes/scheduled.py:790`) et ne fait rien sans configuration.
- Trois modules s'y abonnent : Ventes (`apps/ventes/apps.py:77`), SAV (`apps/sav/apps.py:33`, `:39`), Documents (`apps/ged/apps.py:28`).
- **Deux pièges.** Chaque message est donné à tous les abonnés (`core/email_intake.py:82-99`) et une seule boîte par société est lue (`:102-107`).
  La boîte des tâches doit donc avoir sa propre configuration et sa propre lecture, hors de ce circuit.
- Il ne garde que le texte brut (`:118-132`) : un e-mail écrit seulement en HTML arriverait vide. L'objet n'est pas décodé (`:139`), les accents sortiraient abîmés.
- Des réglages de réception par le service d'envoi (Brevo) sont déclarés (`erp_agentique/settings/base.py:1586-1587`), mais ne servent qu'à dire « configuré » (`apps/ventes/inbound_email.py:31-39`) : je n'ai trouvé aucune porte de réception.
- Aucun écran trouvé pour configurer la boîte, et aucun contrôle SPF, DKIM ou DMARC du courrier reçu.
- La messagerie est sur Microsoft 365 et les boîtes partagées y sont notées gratuites (`docs/claude-memory/messagerie-m365.md:5`, `:9`) ; DKIM non activé, DMARC en simple observation (`:17`).
- État réel de la production (boîte déjà réglée ou non) : non vérifié.

**Créer une tâche sans écran**
- Android, « Partager → TAQINOR » : la saisie s'ouvre remplie, rien n'est créé sans « Ajouter » (`frontend/vite.config.js:233-238`, `frontend/src/features/taches/lib/textes.js:247-256`).
- iPhone / Siri : porte `capture/` (`apps/taches/views/saisie.py:230`) avec un jeton personnel (`apps/taches/auth_jeton.py:91`, `apps/taches/models/presence.py:15`), stocké brouillé, un seul actif par usage, révocable (`auth_jeton.py:104`).
  Il est coupé au changement de mot de passe (`:186-190`) et refusé si le compte ou le module n'est plus actif (`:135-141`).
- Anti-doublon : un identifiant d'envoi (`client_id`) empêche de créer deux fois, même après suppression (`apps/taches/services/creation.py:185-196`, `:418-421`).
- Débits par jeton : 60 par heure et 200 par jour (`apps/taches/throttles.py:27-34`). Ils protègent la porte web ; le courrier aurait besoin de son propre compteur.

## 1. Ce que verrait l'utilisateur
1. Une seule fois : dans Tâches, « Mon adresse de transfert » → l'adresse secrète s'affiche, il l'enregistre dans ses contacts.
2. Il reçoit un e-mail, le transfère à ce contact, éventuellement avec une phrase au-dessus.
3. En quelques minutes, une tâche apparaît dans « À trier » (ni projet, ni jour, jamais triée : `apps/taches/services/journee.py:381-384`).
4. Titre : l'objet sans « TR: », « Fwd: », « FW: », « Re: », 280 caractères au plus (`apps/taches/models/taches.py:87`). Objet vide : la première ligne du texte.
5. Note : « Transféré le {date} », puis le texte, coupé à 2 000 caractères comme pour le partage. L'e-mail transféré contient déjà son auteur d'origine.
6. Pièces jointes : **non** en première version (la note dit « 2 pièces jointes non reprises »). Les tâches n'acceptent aucune pièce aujourd'hui (`apps/taches/platform.py:24`).
   Plus tard : formats et taille déjà admis ailleurs, PDF et images, 10 Mo (`apps/records/storage.py:18-26`).
7. Lien vers l'e-mail : **non**. Un lien ne s'ouvrirait que pour qui a accès à la boîte, et l'original reste dans la messagerie de l'utilisateur.
   Les liens de tâche actuels ne visent que piste, client, devis, chantier (`apps/taches/choix.py:87-91`).

## 2. Trois façons de recevoir
| | A. Boîte partagée Microsoft 365 | B. Brevo en réception | C. Sans boîte (existant) |
|---|---|---|---|
| À créer | boîte, application déclarée chez Microsoft, clé secrète, tâche planifiée | sous-domaine, DNS (MX), porte web publique, secret | rien |
| Dépendance | Microsoft, déjà en place | fournit aujourd'hui l'envoi seulement | aucune |
| Table neuve | journal des messages traités et refusés | le même journal | aucune |
| Coût | boîte notée gratuite ; usage de Graph : à vérifier | à vérifier | nul |
| Délai | selon la fréquence de lecture choisie (2 à 10 min) | quasi immédiat (à vérifier) | immédiat |
| Risque | clé donnant accès à trop de boîtes si mal limitée ; clé qui expire | porte ouverte à tout Internet ; le contenu passe par un tiers de plus | pas un vrai transfert d'e-mail ; partage absent sur iPhone |

- **A recommandée** : pas de DNS à changer, pas de porte publique de plus dans l'ERP, le filtrage anti-pourriel de Microsoft passe avant.
- A avec le lecteur IMAP actuel (`core/email_intake.py:161`, connexion par mot de passe) : d'après mes connaissances, Microsoft 365 la refuse désormais. À vérifier, d'où Graph.
- À vérifier aussi : adresses du type « boîte+code » acceptées par la boîte partagée ; limite d'accès de l'application à une seule boîte.
- Prix et limites : **aucun vérifié**. Le réseau de cette session a refusé les sites de Microsoft, Brevo et Cloudflare (essai du 02/01/2027). Pages à lire avant de décider :
  `https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac`, `https://developers.brevo.com/docs/inbound-parse-webhooks`, `https://www.brevo.com/pricing/`.

## 3. Sécurité d'une adresse qui reçoit de n'importe qui
- **Qui a le droit : les deux conditions.** (a) code secret dans l'adresse ; (b) expéditeur = adresse du compte, avec DMARC réussi lu dans le résultat posé par Microsoft.
  Le code seul fuit vite (contacts, copie) ; l'expéditeur seul se falsifie. Pour le courrier interne, la forme de ce résultat est à vérifier sur un vrai message.
- Aucun champ « adresse vérifiée » ni unicité d'adresse trouvés sur les comptes (`authentication/models.py:172`). Avec le code, on sait quel compte comparer ; une confirmation de l'adresse reste à ajouter si on veut plus.
- Le code : brouillé comme les jetons, en minuscules et chiffres (les messageries changent la casse, le format actuel des jetons ne convient pas).
- **Multi-société** : société et propriétaire viennent du code seul, jamais du contenu. Compte désactivé ou société suspendue : rien (même règle que `auth_jeton.py:135-141`).
- **Refus silencieux** : jamais de réponse par e-mail, donc aucune boucle. Ignorer en plus les réponses automatiques et les envois de masse. Le refus est noté dans le journal, sans le contenu.
- **Pourriel et abus** : compteur par personne (60 par heure, 200 par jour, comme la porte existante), nombre maximal de messages lus par passage, taille maximale.
- **Doublons** : l'identifiant du message, résumé, sert de `client_id`.
- **Pièces jointes** : jamais ouvertes en version 1. Plus tard : contrôle du contenu réel comme ailleurs (`apps/records/storage.py:62-100`) ; un contrôle antivirus n'y figure pas.
- **Contenu** : texte simple seulement, jamais de HTML ni d'image distante, aucun lien suivi par l'ERP.
- **Assistant** : un e-mail est un texte non fiable et peut contenir des ordres cachés. L'assistant sait chercher les tâches (`apps/taches/agent_actions.py:84`) ; la protection vue est une consigne écrite (`:134`).
  Conseil : marquer ces tâches « venue d'un e-mail » et ne pas donner leur note à l'assistant en version 1.
- **Données personnelles** : l'e-mail peut parler d'un client. La tâche reste personnelle ; l'effacement sur demande doit la couvrir (`apps/taches/dsr.py:13`, à tester). L'original dans la boîte est supprimé après un délai à décider.
- **Révocation** : « Changer mon adresse » coupe l'ancienne ; le mot de passe changé aussi (l'adresse est alors à réenregistrer). Un interrupteur par société coupe tout.

## 4. À qui appartient chaque morceau
- **Tâches** : adresse personnelle, règles d'acceptation, nettoyage de l'objet, création (`creer_taches`, `creation.py:531`), origine « E-mail » (liste `choix.py:50-58`, petite migration).
- **Notifications** : avertissement dans l'application si un de SES messages est refusé (facultatif).
- **Paramètres** : interrupteur de la société et état de la connexion (dernier passage, dernière erreur).
- **Déploiement** : boîte, déclaration de l'application chez Microsoft, clé dans l'environnement du serveur, tâche planifiée, rappel avant expiration de la clé.

## 5. Décisions que seul le fondateur peut prendre
1. Le faire ? (a) non, le partage suffit ; (b) oui, boîte Microsoft ; (c) oui, Brevo. Conseil : b, après l'étape 0.
2. Autoriser une application à lire cette boîte (accord d'administrateur Microsoft) ? (a) oui, limitée à la boîte ; (b) non. Conseil : a ; sans limite possible, ne pas le faire.
3. Qui transfère ? (a) code ET adresse du compte ; (b) code seul ; (c) adresse seule. Conseil : a.
4. Garde de l'original dans la boîte : (a) supprimé aussitôt ; (b) 30 jours ; (c) illimité. Conseil : b, pour comprendre les erreurs.
5. Pièces jointes : (a) jamais ; (b) plus tard ; (c) dès la version 1. Conseil : b.
6. Dates dans l'objet (« mardi ») : (a) ignorées ; (b) interprétées comme à la saisie. Conseil : a.
7. Texte de l'e-mail dans la note : (a) 2 000 caractères ; (b) seulement la phrase écrite au-dessus ; (c) titre seul. Conseil : a.

## 6. Étapes
| Étape | Réussi quand | Sans vraie boîte ? |
|---|---|---|
| 0. Vérifier Microsoft (accès limité, adresse « +code », coût) | les trois réponses écrites, page et date | non (lecture et essai) |
| 1. Lire un message : objet nettoyé et décodé, texte même en HTML seul | des messages d'exemple donnent le titre et la note attendus | oui |
| 2. Accepter ou refuser : code, expéditeur, DMARC, réponse automatique, débit | chaque refus ne crée rien ; chaque règle a son test | oui |
| 3. Créer la tâche : « À trier », un seul exemplaire, bonne société | rejouer le même message ne crée rien ; une autre société ne voit rien | oui |
| 4. Écran « Mon adresse », interrupteur, note cachée à l'assistant | adresse créée, changée, coupée | oui |
| 5. Connexion Graph et passage planifié | avec un faux Microsoft : panne ou clé refusée = message clair, rien de perdu | oui |
| 6. Boîte réelle, un seul compte pendant une semaine | transferts depuis ordinateur et téléphone arrivés ; envoi d'une adresse étrangère refusé | non |
