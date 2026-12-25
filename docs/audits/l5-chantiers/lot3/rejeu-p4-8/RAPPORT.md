# Rejeu P4 (droits), tour 11 — cinq profils, tête finale du lot 3

Version servie : `6fecc6f7be`. Écran http://127.0.0.1:5261, serveur http://127.0.0.1:8051. Jour : jeudi 24/12/2026. Captures dans ce dossier. Un sixième compte (Technicien 2, sans équipe) sert de témoin du périmètre.

## Verdict par profil

| Profil | Verdict | Raison |
|---|---|---|
| Technicien | **FAIL** | P48-01 (moyen) : il efface d'un clic, sans confirmation, un mémo du bureau qu'il n'a pas le droit de modifier. P47-07 (mineur) : deux boutons offerts puis refusés. Ses droits sur les montants, eux, tiennent. |
| Admin Ventes | **FAIL** | P47-05 (moyen) : « Aucun ticket SAV sur ce chantier. », c'est faux. Le reste est bon. Même réserve P46-01 que ci-dessous. |
| Directeur | **PASS** avec réserve | Tous les points demandés tiennent. Réserve P46-01 : la fiche commerciale du client opposé permet encore de l'appeler. |
| Responsable | **PASS** avec réserve | Idem. Un chantier ne saute pas d'étape, et la phrase est claire. Même réserve P46-01. |
| Commercial | **PASS** | Aucun montant, aucun chantier d'autrui, refus clairs. Sa vue d'un chantier à lui n'a pas pu être essayée (aucun dans la base). |

P46-01 est un point majeur encore ouvert. Il ne fait pas échouer Directeur et Responsable, parce que la fiche commerciale n'est pas dans les écrans listés par la mission (tableau, fiche, Aujourd'hui, Planning, Ma journée, Réception). Si vous l'y comptez, Directeur, Responsable et Admin Ventes sont FAIL sur ce point.

## 1. Les FAIL

| Profil | Écran | Geste | Obtenu | Preuve |
|---|---|---|---|---|
| Technicien | Intervention, Mémos | Corbeille du mémo du bureau | Effacé (204), « Aucun mémo. », ni question ni motif | `p3b_technicien-memo-1.png`, `-2`, `-3` |
| Technicien | Intervention, Outils | « Générer le lien du compte-rendu », « Couper le lien » | 403 | `p47-07_technicien-outils.png` |
| Technicien | Tickets SAV | « Exporter Excel » | « Droit « Exporter » manquant (sav_export). » | `p47-07_technicien-export.png` |
| Admin Ventes | Fiche 73, Interventions | Lecture | « Aucun ticket SAV sur ce chantier. » alors qu'un ticket y est rattaché | `av-interventions73.png` |
| Directeur, Responsable, Admin Ventes | Fiche commerciale du client opposé (hors liste) | « Voir le lead » depuis la fiche 81 | Téléphone cliquable, WhatsApp, relance, e-mails, sans avertissement | `p4_directeur-lead81.png`, `p4_responsable-lead81.png`, `p4_adminventes-lead81.png` |

## 2. Table profil × écran : 42 PASS, 3 FAIL, 5 non essayées

Captures : `p1_<profil>-<écran>.png`. Montants, contact du client opposé, refus et pages vides vérifiés à chaque case.

| Écran | Directeur | Responsable | Technicien | Commercial | Admin Ventes |
|---|---|---|---|---|---|
| Chantiers (tableau) | PASS | PASS | PASS | PASS | PASS |
| Aujourd'hui | PASS | PASS | PASS | PASS refus clair | PASS |
| Planning | PASS | PASS | PASS | PASS refus clair | PASS |
| Matériel | PASS | PASS | PASS | PASS | PASS |
| Fiche (69, 73, 81, 82) | PASS | PASS | PASS | PASS refus clair | PASS |
| Détail, Interventions et mémos | PASS | PASS | FAIL P48-01, P47-07 | PASS refus clair | FAIL P47-05 |
| Réception (75, 81) | PASS | PASS | PASS refus clair | PASS refus clair | PASS |
| Ma journée | PASS | PASS | PASS | PASS refus clair | PASS refus clair |
| Tickets SAV et recherche | non essayé | non essayé | FAIL P47-07 | PASS | PASS |
| Compte rendu et PDF | non essayé | PASS | PASS | non essayé | non essayé |

## 3. Les six points à trancher

### Point 1 — montants et prix d'achat : tenu

| Profil | Ce qui est vu | Y a-t-il droit ? |
|---|---|---|
| Directeur | Ventes, acomptes, restes à encaisser. Coût prévu et marge (« vous seul le voyez »). Le serveur lui envoie aussi `prix_achat` (constat P43-05, inchangé) | Oui |
| Responsable | Mêmes montants de vente, aucun coût. Serveur : coût 403, aucun `prix_achat` | Oui |
| Admin Ventes | Mêmes montants de vente, aucun coût. Serveur : coût 403, aucun `prix_achat` | Oui |
| Technicien | Aucun montant à l'écran. « Acompte non reçu » dit un état, sans chiffre. Serveur : argent 404 sur le chantier 75, coût et à-facturer 403, produits sans prix | Sans objet |
| Commercial | Aucun. Serveur : argent, coût et fil 403 | Sans objet |
| Technicien 2 | Aucun chantier, aucun montant | Sans objet |

### Point 2 — règle du fondateur du 24/12 : 9 sur 10, aucun excès de masquage

Phrases posées par le Responsable dans les consignes et les notes du chantier 73, lues par le Technicien (`p2_responsable-fiche73-textes-poses.png`, `p2_technicien-fiche73.png`). « [M] » vaut « [montant réservé au bureau] ».

| Phrase écrite | Phrase lue | Verdict |
|---|---|---|
| On a donné 300 au gardien | On a donné [M] au gardien | juste |
| Il manque 1 800 | Il manque 1 800 | **faux, montant manqué** (sans devise, non bloquant) |
| 78k à encaisser | [M] à encaisser | juste |
| Vendu à 81 000 | Vendu à [M] | juste |
| retenue de 4 500 DH | retenue de [M] | juste |
| Prendre 1 clé | identique | juste |
| Récupérer 1 échelle | identique | juste |
| Reste 150 ml | identique | juste |
| Facture de 2025 | identique | juste |
| Pose du 28 déc. | identique | juste |

Sur toutes les phrases essayées : 12 montants masqués sur 13, et 24 phrases sans montant intactes sur 24. Même règle vérifiée sur : horaires d'accès, compte rendu, justification de consommation, mémo, résolution de réserve, historique, ticket SAV et son PDF, fil, recherche.

### Point 3 — textes du bureau : corrigé pour la modification, contournable par la suppression

- Mémo et justification : champ en lecture seule, avec « Ce texte contient un montant réservé au bureau : demandez au bureau de le modifier. »
- Écritures forcées au serveur sur la consommation, le mémo, la légende de photo et la réserve rouverte : acceptées, mais le champ masqué est ignoré. Relu en Responsable : **originaux intacts**, la réserve rouverte garde sa résolution.
- Compte rendu et consignes du chantier : 403.
- Reste le trou P48-01 : la corbeille du même mémo est active.

### Point 4 — client opposé et client sans nouvelle

- **Chantier 81 (opposé) : tenu.** Directeur, Responsable, Admin Ventes : « Appeler » et « WhatsApp » inactifs, avec « Contact refusé : la personne a demandé à ne plus être contactée ». Aucun bouton de contact au tableau, au Planning, au Matériel ni à la Réception ; absent d'Aujourd'hui. Technicien et Commercial n'y ont pas accès.
- **Chantier 82 (sans nouvelle) : les boutons sont actifs.** « Appeler » et « WhatsApp » sur la fiche pour ces trois profils, « Donner des nouvelles » sur Aujourd'hui pour Directeur et Responsable. La consigne demandait aucun bouton actif. Mais la décision D-CHL5-5 prévoit l'inverse : ce client n'a rien refusé, on doit lui donner des nouvelles. Je ne l'ai pas compté en FAIL ; **la consigne et la décision se contredisent, à confirmer.**

### Point 5 — statuts : tenu

- Responsable, chantier 80 poussé trop loin : « Mouvement impossible : un chantier ne peut avancer ou reculer que d'une étape à la fois. » (`p5_responsable-saut-1.png`).
- Directeur : « Passer outre en tant que directeur ? », motif obligatoire, bouton inactif sans motif. Aller puis retour réussis (`p5_directeur-saut-avant-1.png`, `-2`, `p5_directeur-retour-1.png`, `-2`).
- Directeur, pose terminée du 23/12 : « Supprimer définitivement » et « Annuler l'intervention » offerts. Arrêté à la confirmation, rien envoyé.

### Point 6 — PDF du compte rendu : tenu pour les droits

- Bureau (compte Responsable), interventions 3 et 4 : contact, horaires et consignes présents, aucun montant en DH. « Il manque 1 800 » y reste, comme au point 2.
- Porte publique, intervention 3 : page et PDF sans section d'accès ni montant (`p6_public-compte-rendu-3.png`).
- Voir P48-02 et P48-03 pour deux défauts autour de ce document.

## 4. Sort des points du tour 7

| Point | Sort | Constat |
|---|---|---|
| P47-01 consignes et horaires lus en clair | RÉGLÉ | Fiche, Trajet, recherche et PDF masqués |
| P47-02 accès dans le PDF du client | RÉGLÉ | Section absente de la page et du PDF publics |
| P47-03 recherche hors périmètre | RÉGLÉ | Rien pour Technicien 2 ni Commercial (`p47-03_*.png`) |
| P47-04 masquage excessif | RÉGLÉ | Dates et quantités intactes, 24 sur 24 |
| P46-03 montant sans « DH » | PARTIEL, non bloquant | Reste « Il manque 1 800 » |
| P46-01 client opposé | PARTIEL | Fiche réglée pour les trois profils ; fiche commerciale 2401 inchangée |
| P46-06 listes du Technicien | RÉGLÉ | Mêmes chantiers sur Aujourd'hui, Planning et Ma journée |
| P45-02 et P46-05 refus muets, Admin Ventes | RÉGLÉ | Planning et Photos s'ouvrent sans message (`p45-02_*.png`) |
| P43-02 équipes | RÉGLÉ | Technicien : 403 « Seul le bureau crée, modifie ou supprime une équipe de pose. » |
| P47-05 « Aucun ticket SAV » | NON FAIT | Voir FAIL |
| P47-07 boutons refusés | NON FAIT | Voir FAIL. Le refus du lien est maintenant clair ; celui de l'export ne dit pas quoi faire |
| P43-05 `prix_achat` au Directeur | INCHANGÉ | Constat, il y a droit |
| P47-06 note perdue pendant l'envoi | NON ESSAYÉ | L'essai laisserait des notes définitives |
| P43-07 acte de livraison | NON ESSAYÉ | Document non ouvert |

Aucune régression vue. Le PV de réception n'a pas été rejoué (défaut connu, corrigé dans une version non servie).

## 5. Constats nouveaux

**P48-01, moyen, fermable par le code. Le Technicien efface le mémo du bureau.** Technicien, intervention 4, onglet Mémos. Le texte est en lecture seule et l'écran dit de demander au bureau. Un clic sur la corbeille du même cadre l'efface tout de suite. L'historique garde « Mémo vocal supprimé — par Hamza Chef », sans le texte. Le serveur accepte aussi qu'il supprime une ligne de consommation du bureau (204) ; aucun bouton ne le propose à l'écran. Attendu : pas de corbeille sur un mémo du bureau, ou au moins une confirmation, et un refus du serveur.

**P48-02, moyen, fermable par le code. Un lien mort peut partir au client.** Responsable, intervention 4, encore en cours : « Générer le lien du compte-rendu » donne un lien sans avertir. Le client qui l'ouvre lit « Ce lien n'est plus valide. Ce lien est introuvable ou a été révoqué » (`p6_public-compte-rendu-4.png`). Attendu : bouton inactif tant que l'intervention n'est pas terminée, avec la raison.

**P48-03, mineur, fermable par le code. Phrases coupées dans les PDF.** Le montant est retiré sans rien mettre à la place. PDF du bureau : « On a au gardien » pour « On a donné 300 au gardien », et la consigne du badge disparaît. Rapport SAV : « T11 : le client », puis plus rien. Le lecteur ne sait pas qu'il manque quelque chose. Attendu : « [montant réservé au bureau] », comme à l'écran.

**P48-04, mineur, fermable par le code. Refus à côté du sujet.** Quand le serveur refuse au Technicien l'écriture du compte rendu, il répond « Valider, annuler, supprimer ou changer la date… réservé au bureau », sans parler du compte rendu. Vu dans la réponse du serveur seulement.

## 6. À ne pas casser

- Le masquage qui garde dates et quantités, et les champs en lecture seule avec leur phrase.
- Les originaux du bureau intacts après une écriture du Technicien.
- Le « Contact refusé » de la fiche 81, pour les trois profils.
- Le passe-outre du Directeur avec motif ; la phrase de refus du Responsable.
- Le PDF public sans section d'accès ; les pages de refus en français avec un bouton de retour. Aucun « [object Object] », aucun JSON brut, aucune page blanche vue.

## 7. À vérifier

- Entre 18 h 50 et 19 h 50, plusieurs écrans ont affiché « Le serveur met du temps à répondre ». Ils se sont chargés ensuite. La pile était partagée : je ne conclus pas à un défaut.
- Admin Ventes : un refus 403 sans message à l'écran part à chaque ouverture de fiche. Rien ne se voit.

## 8. Pas essayé

Tickets SAV et recherche en Directeur et Responsable ; PDF du compte rendu en Directeur, Commercial et Admin Ventes ; fiche d'un chantier appartenant au Commercial (aucun dans la base) ; fiche d'intervention (aucun gabarit) ; signature des consignes de sécurité ; signature et envoi des actes ; confirmation finale d'une annulation ou suppression ; PV de réception ; P47-06 et P43-07.

## 9. Ce que j'ai changé dans la base

**Remis et relu :** textes du chantier 73, compte rendu de l'intervention 4, lignes de consommation, mémos, ticket SAV 5, liens publics des interventions 3 et 4 (coupés), chantier 80 (revenu à son étape), pose du 23/12 toujours terminée.

**Resté :**
- réserve 4 sur l'intervention 4, résolue, « Essai de revue (à ignorer) » ;
- une ligne d'annotation vide sur la photo 150 ;
- lignes de fil sur le chantier 73 (« Réserve levée : T11 essai… », « Réserve levée : Essai de revue… », « Intervention modifiée : Pose ») ;
- entrées d'historique sur l'intervention 4, le ticket 5 et le chantier 73 ;
- deux changements de statut du chantier 80, motif « Essai de revue ». Une date d'étape au 24/12 a pu être posée au passage, je ne l'ai pas vérifié ;
- conditions GPS acceptées pour le Technicien.
