# Une semaine de notifications, rejouée pour quatre personnes

Semaine du lundi 4 au mardi 12 janvier 2027, base d'essai : Directeur (Yassine), commercial (Salma), technicien (Youssef), magasinier (Hamza). Vrais écrans et vraies routes, vraies tâches planifiées à leurs heures, horloge avancée de 5 en 5 minutes. Lu à 390 px et à 1280 px le mardi 12 à 8 h, chaque lien ouvert. Captures : `captures-semaine/` (`avant-…`, `apres-…`).

Format : numéro | gravité | rôle | taille | geste | vu | capture | suite.

## Corrigés dans le module, un commit chacun
| N° | Gravité | Rôle | Taille | Geste | Vu | Capture | Commit, test |
|---|---|---|---|---|---|---|---|
| SEM-01 | moyenne | tous | les deux | laisser une lecture obligatoire sans la confirmer | une ligne de plus chaque jour ouvré ; l'auteur de l'annonce est relancé lui aussi ; confirmer ne ferme pas les lignes | `avant-dir-bureau.png` | 282b0653f8d `test_un_rappel_par_jour…` |
| SEM-02 | moyenne | commercial | les deux | lire la cloche en fin de semaine | six lignes « relance(s) à faire », une par jour, dont « Aucune relance due » de lundi | `avant-com-tel.png` | a542f853d43 `RappelDuJourTests` |
| SEM-03 | moyenne | technicien | les deux | recevoir la décision sur sa demande d'achat | deux lignes pour la même décision ; l'une ouvre une boîte d'approbations vide | `avant-tec-tel-approbations.png` | e91fdd4b685 `test_la_decision_prise_sur_son_ecran…` |
| SEM-04 | faible | Directeur | les deux | lire une demande d'achat à approuver | « Montant estimé : 11000.0000 DH » | journal | 67b805ddd38 `test_montant_reserve…` |
| SEM-05 | grave | commercial | les deux | ouvrir la ligne d'un prospect qui lui a été retiré | « Ce lead est introuvable : il a peut-être été supprimé » ; ses lignes restent ouvertes | `avant-com-tel-prospect-retire.png` | 131d774ef3c `test_un_prospect_retire…` |
| SEM-06 | moyenne | commercial | les deux | recevoir un prospect qui a déjà des relances | deux lignes et deux envois pour une passation | journal | 537214815de `test_un_prospect_et_ses_relances…` |
| SEM-07 | moyenne | tous | les deux | lire un message automatique (facture, chantier, garantie, maintenance, ticket, demande d'achat, lot) | « 2027-01-06 », « 1 jour(s) », et le client absent du titre | `avant-tec-tel.png` | a90c5595940 `tests`, `tests_yevnt3…` |
| SEM-08 | moyenne | technicien | les deux | recevoir un ticket ouvert à son nom | « a été ouvert » : ni client en titre, ni « vous est confié » | `avant-tec-tel.png` | 2e306b95fdb `test_sav_ticket_creation_notifies…` |
| SEM-09 | moyenne | commercial, technicien | téléphone | recevoir plusieurs alertes ensemble (jeudi 10 h, lundi 8 h 30) | jusqu'à six alertes au texte identique, chacune sonne | journal | 4562d8e3cfc `serviceWorker.test.js` ; rejoué dans Chromium avec de vrais push |
| SEM-10 | faible | commercial | les deux | lire « Activités en retard » | dates en AAAA-MM-JJ | `avant-com-tel.png` | ca129f109c7 `NotificationBellTabs.test.jsx` |
| SEM-11 | moyenne | commercial, Directeur | les deux | laisser un prospect sans contact | jusqu'à trois lignes ouvertes par prospect (5 min, 30 min, puis chaque jour) | `avant-com-tel.png` | 9f22bd4b3a1 `test_un_prospect_sans_contact…` |
| SEM-12 | moyenne | tous | les deux | recevoir le rappel d'une lecture obligatoire | l'annonce reste ouverte à côté de son rappel : deux lignes pour un geste | `apres-mag-bureau.png` | c2ff02da9ac `test_un_rappel_par_jour…` |
| SEM-13 | faible | commercial | les deux | comparer « À faire · 18 » et la liste | 17 lignes : deux notifications de la même fiche font une ligne mais comptaient pour deux | `geste-com-bureau-reporter.png` | 1b5ee1fbe2a `test_les_deux_vues_et_leurs_nombres` |
| SEM-14 | moyenne | tous | bureau | presser E, H ou U dès que la liste s'affiche | erreur de l'écran, rien ne se passe : la touche visait la liste d'avant | vu par un test | c8d133be533 `NotificationBell.test.jsx` (rouge sur l'ancien code) |
| SEM-15 | moyenne | Directeur | les deux | ouvrir les réglages par rôle quand le serveur répond sans rôle | toute la page Paramètres tombe (erreur laissée par les tests de Paramètres) | vu par un test | « NT-45 : une réponse sans rôle… », rouge sur l'ancien code |
| SEM-16 | grave | technicien | les deux | lire la ligne d'un chantier après la demande d'un nouveau lien de suivi | « Le client demande un nouveau lien ×3 » cache « Date de pose dépassée » ; « Terminé » fermait les trois sans les avoir nommées | `apres-tec-tel-lien-demande.png` | 8cd2ed0af59 « deux alertes qui ouvrent la même LISTE… » |
| SEM-17 | moyenne | Directeur | les deux | lire « À faire » une semaine plus tard | « 1 relance(s) à faire aujourd'hui » du 5 janvier encore là le 12 : relance faite, aucun rappel neuf ne la remplace | journal, mardi 12 à 9 h | 036adf82339 `test_le_rappel_du_jour_ne_survit_pas…` |

## Rejeu en direct de la pull request 1832, les cinq points du bureau
| N° | Point | Ce qui change | Commit, test, capture |
|---|---|---|---|
| REJ-01 | un refus (409) montrait « Réessayez » devant la phrase du serveur | une seule bulle, la phrase du serveur, pour tous les gestes de la cloche, de la liste et des réglages ; « Enregistré » s'efface. Une ligne ×N refusée ne laisse rien à moitié fait | 228167edeec « un refus que le serveur explique… », « refusées par le serveur… » (rouges sur l'ancien code) ; `rejeu-refus-report-tel.png`, `rejeu-refus-heures-tel.png` |
| REJ-02 | une ligne reportée n'était plus nulle part | vue « Reportées » dans la liste complète (la maquette ne prévoit pas de place) : « Reportée : retour lun. 8 h 30 », « Annuler le report » ; `programmee_pour` est publié et le détail répond | 619866a159e `test_une_ligne_reportee_se_retrouve…` ; `rejeu-reportees-tel.png`, `rejeu-reportees-bureau.png` |
| REJ-03 | la ligne du résumé de 7 h 30 n'était pas jouable | `python manage.py rejouer_resume_directeur <compte>` : base d'essai seulement (`DEBUG`), refusée en production. Joué à 390 et 1280 px : la ligne se reporte, se retrouve, revient | b31a49de7f1 `test_le_resume_se_rejoue…` ; `rejeu-resume-a-faire-tel.png` |
| REJ-04 | « Mozilla/5.0 … » en clair | déjà corrigé ici, absent de `pr3-lots` : « Chrome sur Windows », anciennes lignes comprises | `test_ancienne_alerte_d_appareil_devient_lisible` |
| REJ-05 | demande de lien un samedi | confirmé, aucun code changé : tâche créée aussitôt, cloche livrée le lundi à 8 h 30 | 10ae0eab951 `test_tache_tout_de_suite…` |
Le choix périmé et les heures impossibles ont été forcés dans le navigateur ; les deux 409 viennent du vrai serveur.

## La même semaine, avant et après
| | Lignes reçues | Envois au téléphone | Encore « À faire » le mardi, avant les corrections → après |
|---|---|---|---|
| Directeur | 38 → 34 | 12 → 10 | 24 → 17 |
| Commercial | 39 → 36 | 33 → 29 | 37 → 19 |
| Technicien | 12 → 10 | 11 → 10 | 12 → 10 |
| Magasinier | 6 → 5 | 5 → 4 | 6 → 4 |

Les envois sont comptés au départ du serveur : sur le téléphone, SEM-09 en réunit encore. Seconde semaine rejouée avec SEM-01 à SEM-11 et les jours fériés de la société (le lundi 11 janvier est férié ; la première semaine l'ignorait, ce qui explique une partie de l'écart). SEM-12 à SEM-14 sont venus après, prouvés par leurs tests. Troisième semaine rejouée après la fusion avec `l5-pp/pr3-lots` : le client appuie deux fois sur « Demander un nouveau lien » d'un lien mort, le technicien reçoit une seule ligne et un seul envoi.

## Ce que chacun peut faire depuis une ligne (rejoué)
- Terminé puis Annuler, Reporter : Directeur, commercial, technicien et magasinier à 390 et 1280 px. Les heures proposées sautent le férié (« La semaine prochaine, mar. 12 janv. »).
- Répondre à une citation sur un prospect : commercial à 390 px, Directeur aux deux tailles ; la note s'écrit sur la fiche et la ligne se termine (`geste-com-tel-repondre.png`).
- Approuver une demande d'achat : Directeur à 390 px, un toucher, la ligne part et le demandeur est prévenu (`geste-dir-tel-approuver.png`, `…-apres.png`).
- Chaque lien ouvre un écran qui répond, sauf ceux listés ci-dessous. Aucun défilement horizontal.

## Pour les autres modules (rien n'y a été touché)
| N° | Gravité | À qui | Vu |
|---|---|---|---|
| A-01 | grave | Ventes | « Ouverte mais non signée depuis 48 h » affiche au commercial « Déclencheur d'engagement : opened_not_signed_48h » et l'adresse publique de la proposition en clair (`avant-com-tel.png`) |
| A-02 | moyenne | CRM | « attend depuis 6180 min ouvrées », « dépasse le SLA », « 6 relance(s) », « 5 minute(s) ouvrée(s) » : ni un langage de commercial, ni une durée lisible |
| A-03 | moyenne | CRM | « Aucune relance due aujourd'hui » part comme une alerte, et attend dans « À faire » |
| A-04 | moyenne | CRM | le Directeur reçoit la ligne groupée « 4 prospects attendent » et une ligne par prospect |
| A-05 | moyenne | CRM | un prospect retiré affiche « introuvable : il a peut-être été supprimé » (`avant-com-tel-prospect-retire.png`) |
| A-06 | moyenne | Chantiers | pose déplacée du mercredi au jeudi : le technicien n'en est pas averti |
| A-07 | faible | Chantiers | « Intervention assignée — #2 … Prévue le 2027-01-06 » : numéro interne et date brute |
| A-08 | moyenne | Chantiers | le chantier né d'un devis accepté prend le commercial comme technicien responsable |
| A-09 | faible | Chantiers | la décision d'achat est annoncée par la vue et non par `decider_demande_achat` : une autre porte d'entrée l'oublierait |
| A-10 | moyenne | Commentaires (`records`) | « vue_dir vous a mentionné » : le nom de connexion au lieu du nom ; sur un chantier le lien ouvre la liste (`autre-tec-tel-mention-chantier.png`) ; sur un document GED, seul écran qui s'en sert aujourd'hui, `_deep_link` ne rend aucun lien |
| A-11 | moyenne | Reporting | « Activités en retard » : cinq fois « Relance commerciale », sans le client |
| A-12 | faible | Stock | « BCF en retard » ouvre la liste et non la commande ; « 3 articles sous leur seuil » ouvre le stock sans filtre |
| A-13 | faible | Cohérence | la ligne d'audit montre un code interne (`SEC_COMPTE_DEMO_ACTIF`) et n'a pas de lien |
| A-14 | à vérifier | Chantiers | le Magasinier reçoit un refus (403) en créant une demande d'achat : voulu ? |

## Question au fondateur
Le lundi à 7 h 30, le Directeur reçoit le récapitulatif du jour et celui de la semaine, avec les mêmes chiffres. N'en garder qu'un le lundi ? (recommandé : celui de la semaine)

## Limites
Base d'essai et horloge simulée ; envois au téléphone interceptés au départ du serveur, leur regroupement rejoué dans Chromium et non sur un vrai téléphone. Les citations de la semaine sont passées par l'API des commentaires, qu'aucun écran de prospect ou de chantier n'utilise aujourd'hui. Après ouverture de leur devis, les lignes « Devis ouvert » restent dans « Pour information » : voulu (NT-24).
