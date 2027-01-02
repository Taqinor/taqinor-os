# Paramètres : recontrôle des voix (lanes P-voix, tours 1 à 3)

Date : 01/01/2027. Agent neuf, sans part dans la recherche. Fichiers recontrôlés : `parametres-T1-P-voix.md`,
`parametres-T2-P-voix.md`, `parametres-T3-P-voix.md`.

## Comment lire

- 96 pages demandées avec WebFetch, 92 lues, 4 non atteintes (erreur DNS, non relancées). 0 recherche WebSearch.
- **Écart à « une demande par page »** : une quinzaine de pages ont été réinterrogées pour obtenir les mots exacts. WebFetch
  garde 15 minutes en cache, mais certaines secondes demandes sont probablement parties au site.
- WebFetch passe la page par un petit modèle : « mot pour mot » veut dire que le lecteur a rendu la même suite de mots, pas
  que le HTML a été comparé.
- **Écart au format demandé** : les passages ne sont pas recopiés (limite de citation des textes d'autrui). La colonne
  « citation » dit si la citation déjà écrite par la lane a été retrouvée : **MPM** (mot pour mot), **fond** (idée retrouvée,
  mots différents ou non rendus), **sans** (la lane ne citait pas). Les écarts sont décrits en français.
- Lectures partielles : fil Dolibarr 8775 (page 1), journal LinuxFr (100 000 premiers caractères), fils Frappe (première page).
- « Auteurs retrouvés » = personnes distinctes qui expriment elles-mêmes le problème ; ni l'éditeur, ni le vendeur, ni un
  simple « +1 », ni celui qui ne fait que répondre. Ce tri est un jugement : à une ou deux unités près.

## Verdict par thème

### Tour 1

| thème | annoncé | retrouvé | fils rouverts | dates | qui | verdict |
|---|---|---|---|---|---|---|
| Donner juste les droits nécessaires | 9 auteurs, 6 fils | 11 à 13, 6 fils | 109103, 75135, 259522, 304888, 238251, Zoho « non-administration » | 2021-2026 ; Odoo sans date | surtout rôles non dits (praticiens Frappe) ; 2 petites équipes dites | CONFIRMÉ |
| Tout changement demande code, mode caché ou consultant | 8 au moins | 6 nets, 2 faibles | 238251, 238308, Trustpilot Odoo p.8 et p.4, SourceForge | 2023-2026 ; forums sans date | clients d'Odoo, taille non dite | NUANCÉ : une bonne moitié vise le partenaire ou le prix, pas l'écran |
| Réglage introuvable ou portée floue | 6, 6 fils | 4 nets, 2 faibles | 165094, 238308, 170589, 3 fils Zoho | 10/2026 pour 165094 ; le reste sans date | 1 praticien, des utilisateurs | NUANCÉ : 4 nets ; la « portée floue » vient d'un seul auteur |
| Option grisée, absente ou refusée sans raison | 7, 5 fils | 6, 4 fils | 170589, 143071, 22358, 23481 (le fil Zoho sort) | 2022-2024 ; Odoo sans date | utilisateurs techniques (Docker, base) | NUANCÉ : Zoho = introuvable, pas grisé ; 143071 affichait bien un message |
| Allure des devis et factures sans code | 5 au moins, 2 fils | 9 ou plus, 2 fils | Dolibarr 8775, 19461 | 2012-2022 | développeurs et utilisateurs mêlés | CONFIRMÉ, mais ancien |
| Par où commencer | 4, 3 fils | 3 au plus (2 bloqués) | 161474, 163302, 225401 | 2026 ; 225401 sans date | 1 restaurant, 1 apprenant, 1 conseilleur | NUANCÉ, fragile : 161474 porte sur le déploiement serveur |
| Enregistré mais sans effet | 4, 3 fils | 4 (5 avec le fil 155129 du tour 2) | 246147, 202538, 30743 | 10/2025 ; Odoo sans date | utilisateurs techniques | CONFIRMÉ |
| Enfermé dehors après un changement de droits | 3, 2 fils | 4, 2 fils | 263588, 150385 | sans date | administrateurs, taille non dite | CONFIRMÉ |
| Partis ou abandon (avis Odoo) | 5 | 5 | Trustpilot Odoo p.4, UK | 08 à 12/2026 | 1 société d'un utilisateur, 1 avant lancement, 1 petit e-commerce | CONFIRMÉ (causes mêlées, comme la lane le dit) |
| Adapter champs sans code, apprécié | 6 au moins | 6 ou plus | SourceForge, Trustpilot EspoCRM | 2014-2026 | dont cabinets de conseil et informatique | CONFIRMÉ |

### Tour 2

| thème | annoncé | retrouvé | fils rouverts | dates | qui | verdict |
|---|---|---|---|---|---|---|
| Droit ou réglage changé : qui, quand, ancienne valeur | environ 29 (24 chez Xero), 6 fils | 17 avec incident ou besoin précis, dont **7 incidents vécus** (tous Xero) | Xero 45318067 (2 pages), 87169, 274896, 183844 ; 2 fils Jira non atteints | 2022-2026 ; 87169 = Odoo 8 | Xero : surtout cabinets, conseillers, auditeurs ; 1 à 3 propriétaires ou inconnus | NUANCÉ |
| 1 bis : même chose sur fiches et pièces | 7, 7 fils | 6, 6 fils | 259601, 274717, 225933, 205781, 245060, 31003 (313988 sort) | 2026 pour Dolibarr ; Sage 1 à 3 ans ; Odoo sans date | utilisateurs, pas forcément administrateurs | CONFIRMÉ (à 6) |
| Contenu et allure des devis, factures, bons | 10 | 8 | 269337, Axonaut, Obat, Tolteck, Sellsy, Tradify, Henrri | 03/2020 à 11/2026 | clients, 1 plombier ; taille non dite | CONFIRMÉ (à 8) ; « sans formation » ne vient que du fil 269337 |
| Numérotation qui saute ou se répète | 3 | 3 | 252105, Jobber, Tolteck | 2024-2026 | 1 utilisateur, 1 client, 1 expert-comptable | NUANCÉ, fragile : un seul veut la régler ; Jobber = synchro ; Tolteck conteste |
| Droits : juste ce qu'il faut, ou changés seuls | 4 | 4 | Xero, Jobber, 155129 | 2023-2026 | dont 1 cabinet comptable | CONFIRMÉ |
| Il faut une formation pour paramétrer | 3, 3 fils | **0 plaignant** ; 3 conseils | 269337, 67843, LinuxFr | 2020 et plus d'un an | un répondant, un intégrateur, un développeur | À RETIRER comme voix d'administrateurs |

### Tour 3

| thème | annoncé | retrouvé | fils rouverts | dates | qui | verdict |
|---|---|---|---|---|---|---|
| E-mails et rappels partis aux clients sans le vouloir | environ 23 (18 + 5), 15 fils | **environ 21** (15 envois non voulus + 6 mauvais destinataires), 12 fils | 9 fils Odoo et Frappe, 3 idées Xero ; 277140, 144809, Zoho sortent | Odoo v8 à v18, sans date ; Frappe 2023 et 2025 ; Xero 2022-2026 | rôles rarement dits ; 1 développeur probable, des entreprises, 1 bailleur | CONFIRMÉ, chiffre abaissé ; une part vise de vieilles versions |
| Mise en place promise non faite, traînée ou refaite | 8, 5 pages | 6, 3 pages | Housecall Pro, simPRO, JobNimbus | 06/2025 à 12/2026 | métier non dit | CONFIRMÉ (à 6) ; porte sur le service de l'éditeur, pas sur l'écran |
| Ne voir que ce que nous utilisons | 7, 4 fils | 5 nets, 2 implicites ; 3 fils rouverts (1 non atteint) | 107591, 163201, 78084 ; 136283 non atteint | 2021-2026 | 1 petite agence immobilière ; le reste surtout intégrateurs et développeurs | CONFIRMÉ |
| Modèles de devis et contrats trop limités | 3 (+2) | 3 | JobNimbus, ServiceM8 | 2025-2026 | 1 couvreur, 2 non dits | CONFIRMÉ, fragile ; les 2 fils Batigest disent autre chose |
| Un changement ailleurs casse le paramétrage | 3 | 3, mais trois problèmes différents | Housecall Pro, ServiceM8, Fergus | 2025-2026 | non dit | NUANCÉ : à traiter en anecdotes |

Départs liés à la configuration (tour 3) : 2 auteurs disent chercher un autre outil (ServiceM8, Fergus) ; le couvreur
JobNimbus recommande un concurrent sans dire qu'il part. Donc anecdote.

## Points recontrôlés

Tous les points des trois fichiers ont été rouverts, sauf les 4 non atteints (au-delà de l'échantillon de 20 % demandé).
Pour les points CONFIRMÉS sans remarque, la ligne est groupée.

### Points confirmés

| fichier | n° | source (fils) | citation |
|---|---|---|---|
| T1 | 1, 2, 3 | 165094 | MPM (1, 2) ; 3 sans |
| T1 | 4, 5, 6, 7, 8, 9 | 164370, 35889, 161474, 163302 | MPM (4 à 8) ; 9 sans. 7 porte sur l'installation ; 8 est un conseil |
| T1 | 10, 11, 12, 13 | 109103, 75135 | MPM (10, 12, 13). La page lue ne déclare pas le rôle « intégrateur » du point 10 |
| T1 | 14, 15, 16, 17, 18, 19 | 259522, 304888, 238251, 238308, 220355 | MPM (15, 17). 15 et 16 sont des répondants, pas des plaignants |
| T1 | 20, 21, 22, 23, 24, 25 | 170589, 263588, 150385, 246147, 202538, 143071 | MPM (20) ; 20 s'est réglé en installant un module |
| T1 | 26, 27, 28, 29, 30, 31, 32 | 225401, 286024, 22358, 23481, 30743, 8775, 19461 | MPM (26, 28). 27 : la réponse vient d'un intégrateur |
| T1 | 34, 35 | Zoho | MPM (34). 35 = question nue, sans réponse |
| T1 | 37, 38, 39, 40, 41 | Trustpilot Odoo p.8, p.4 | MPM (37, 38). 39 : frais de paramétrage en plus, retrouvé |
| T1 | 43, 44, 46 | Trustpilot UK, p.4 | MPM. 44 : la page affiche le 16/12/2026, non le 17 |
| T1 | 47, 48, 49, 50, 51 | Trustpilot EspoCRM, SourceForge | MPM (47, 48, 50, 51) ; 49 sans |
| T2 | 1 à 8 | Xero 45318067 | MPM (2, 3, 4, 6, 7). 62 votes retrouvés |
| T2 | 9, 10, 11 | Xero, 87169, 274896 | MPM (9, 10). 11 : un seul répondant déclare éditer un module |
| T2 | 13, 14, 15, 16, 17, 18, 19 | 259601, 274717, 183844, 225933, 205781, 245060, 31003 | MPM (14) ; fond (13, 16, 18, 19) |
| T2 | 23, 24, 26, 27, 28 | 269337, Axonaut, Obat, Tolteck | MPM. 27 est une double saisie, pas une demande de mise en page |
| T2 | 29, 30, 31, 32, 33, 34 | Sellsy, Tradify, Henrri | MPM (31, 32). 32 et 33 viennent d'**un seul** avis (17/02/2025) |
| T2 | 35, 36, 37, 38, 39 | Jobber, 155129, 252105, Tolteck | MPM (35, 38, 39) |
| T2 | 40, 41, 42, 43, 44, 46 | 269785, 225316, 205307, 272574, 67843, LinuxFr | MPM (41, 43, 44, 46) ; 40 fond |
| T3 | 1 à 8 | 223533, 87664, 84941, 74771, 244295 | MPM (1, 2, 3, 4, 6, 7, 8) |
| T3 | 10, 12, 13, 16, 17, 18 | 287837, 100878, 147600, 3 idées Xero | MPM (12, 16) ; 17 fond. Votes 1, 3, 12 retrouvés |
| T3 | 19, 20, 21, 22 | Housecall Pro | MPM (19, 20, 22) ; trois avis distincts |
| T3 | 23 à 31 | simPRO, JobNimbus, ServiceM8, Fergus | MPM (23, 24, 25, 27, 28, 29, 31). 30 ne relève pas du thème « mise en place non faite » |
| T3 | 33, 34, 35, 36 | Powered Now, 273798, 269386, 269380 | MPM (33, 35). 33 : aucun marqueur « sollicité » rendu |
| T3 | 37, 38, 40, 41 | 107591, 163201, 78084 | MPM (38) ; 37 fond |

### Points nuancés ou invérifiables

| fichier | n° | affirmation de la lane | source | verdict | raison |
|---|---|---|---|---|---|
| T1 | 33 | panneau administrateur introuvable | Zoho « add account » | NUANCÉ | la personne cherche à ajouter une seconde adresse e-mail ; rien ne dit qu'elle administre |
| T1 | 36 | contournement subi : employée passée administratrice | Zoho « non-administration » | NUANCÉ | **inversé** : l'auteur dit ne pas vouloir le faire ; aucune réponse |
| T1 | 42 | consultant, surcoût de 5 000 $, lenteur, retour au manuel | Trustpilot p.4, 25/08/2026 | NUANCÉ | les 5 000 $ sont exigés sous 6 jours sous peine de suppression ; la lenteur vise le support |
| T1 | 45 | flux bancaires et doublons, départ | Trustpilot UK, 23/12/2026 | NUANCÉ | départ retrouvé ; motif bancaire non relu |
| T2 | 12 | un « utilisateur » demande qui a fait l'action | 313988 | NUANCÉ, à retirer | l'auteur de la question promeut son propre module d'audit ; ce n'est pas une voix |
| T2 | 20 | réglage e-mail changé sans trace | Jira 83522 | INVÉRIFIABLE | nom de domaine non résolu |
| T2 | 21 | réglage changé, notifications coupées | Jira 3157 | INVÉRIFIABLE | idem |
| T2 | 22 | 110 votes pour un journal d'audit | Jira 79986 | INVÉRIFIABLE | idem |
| T2 | 25 | colonnes impossibles à masquer (rangé dans les documents) | Axonaut, 04/11/2026 | NUANCÉ | colonnes de l'interface, pas des devis ni des factures |
| T2 | 45 | « entrepreneur » conseille un accompagnement | LinuxFr, 07/08/2020 | NUANCÉ | l'auteur se dit développeur (« En tant que développeur, j'ai un biais ») |
| T2 | 47 | aucun droit pour créer une écriture sans la modifier | aide Qoyod | NUANCÉ | l'aide dit qu'un droit « création seule » le permet, sans lecture des écritures antérieures |
| T3 | 9 | ne parvient pas à couper des e-mails ; aucun modèle au menu technique | 242083 | NUANCÉ | la remarque sur le menu technique vient du répondant, pas du demandeur |
| T3 | 11 | veut couper les messages des devis du site | 277140 | NUANCÉ, hors thème | ce sont les avis reçus par l'auteur lui-même, pas les e-mails aux clients |
| T3 | 14 | veut empêcher des e-mails automatiques | Frappe 144809 | NUANCÉ, hors thème | envois au personnel (attribution de tâche), pas aux clients |
| T3 | 15 | case décochée, envois maintenus | Zoho « auto email » | NUANCÉ, hors thème | Zoho Projects : boîtes de l'équipe envahies, pas les clients |
| T3 | 32 | la mise en place prend du temps (rangé dans les plaintes) | Fergus, 13/08/2026 | NUANCÉ, hors thème | avis 5 étoiles, nettement favorable, qui loue l'accompagnement |
| T3 | 39 | interface réduite à un usage précis | Frappe 136283 | INVÉRIFIABLE | DNS en échec à l'unique essai |

## Décompte par verdict

| fichier | points | CONFIRMÉ | NUANCÉ | NON RETROUVÉ | INVÉRIFIABLE |
|---|---|---|---|---|---|
| T1 | 51 | 47 | 4 | 0 | 0 |
| T2 | 47 | 40 | 4 | 0 | 3 |
| T3 | 41 | 35 | 5 | 0 | 1 |
| **Total** | **139** | **122** | **13** | **0** | **4** |

Les points sont globalement fidèles (aucune citation inventée repérée). Les erreurs sont dans le **rangement en thèmes** et
les **comptes**.

## À retirer ou à reformuler

1. **« Il faut une formation pour paramétrer » (T2)** : aucun administrateur ne s'en plaint dans les sources citées. Ne rien
   fonder dessus.
2. **Historique des changements (T2)** : ne plus écrire « environ 29 ». Écrire : 7 incidents vécus, 17 avec besoin précis,
   presque tous sur une seule idée Xero et une seule fonction (droits des utilisateurs d'un logiciel comptable), surtout des
   cabinets et auditeurs. Aucune voix nette d'une équipe de moins de dix personnes ; 2 fils Jira non vérifiables.
3. **E-mails non voulus (T3)** : écrire environ 21 auteurs et 12 fils ; retirer 277140, 144809 et le fil Zoho. Beaucoup de
   fils Odoo sont sans date et visent des versions anciennes. La solution proposée par la lane (liste unique des envois) reste
   une inférence, pas une voix.
4. **Code ou consultant (T1)** : 6 voix nettes, et le problème est souvent le partenaire ou la facturation.
5. **Réglage introuvable (T1)** : 4 voix nettes ; « on ne sait pas ce que ce Réglages modifie » est **une anecdote** (1 auteur).
6. **Par où commencer (T1)** : au plus 3, dont un conseilleur ; à traiter comme signal faible.
7. **Changement ailleurs qui casse le paramétrage (T3)** et **départs liés à la configuration (T3)** : anecdotes.
8. **Numérotation (T2)** : signal faible, trois problèmes différents.
9. Corriger les points T1-36 (contresens), T2-12 (vendeur présenté comme utilisateur), T2-45 (développeur, non
   entrepreneur), T2-47 (droit « création seule » existant chez Qoyod).

## Limites du recontrôle

- Aucune voix en arabe, marocaine ou d'installateur solaire parmi les sources rouvertes : le recontrôle ne comble pas ce trou.
- « Administrateur d'une petite entreprise » est rarement établi : la plupart des auteurs ne disent ni rôle ni taille.
