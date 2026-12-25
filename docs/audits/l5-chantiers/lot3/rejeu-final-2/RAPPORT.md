# Rejeu final n° 2 du lot 3, Chantiers L5 : P1, P2, P3, P5, P6, P7 et terrain

- Tête servie par la pile `chl5` : `85267443ff` (relue dans le conteneur au début, égale à la branche). Base neuve semée au jeudi 24/12/2026, horloge du navigateur figée à 10:30.
- Relecteur neuf, un seul navigateur à la fois. P4 (« les droits ») est joué à part, sur la même pile et en même temps : les textes, photos et notes vocales « T12 … » du chantier 73 sont à lui.
- « Terrain » est le parcours du technicien (P4 du brief d'origine).
- Les oracles 1 à 10 de `qa-explorer` ne sont pas évalués un par un : `resultats.json` le dit.
- Les liens publics ont été masqués dans les traces et sur trois captures (`S5-01`, `S5-02`, `P5-lien-tel-quel-69`).

## Verdict

| Parcours | Verdict | En une phrase |
|---|---|---|
| P1 Directeur : liste, fiche, note, aperçu client | **PASS** | De bout en bout, aucune erreur |
| P2 cinq profils | **PASS** | L'Admin Ventes ouvre les fiches sans refus (RF-4 corrigé) ; les cinq profils tiennent |
| P3 les écrans disent la même chose | **PASS** | « Prêts à poser » vaut 1 partout (RF-2 corrigé) ; reste le conflit d'Atlas, tâche ouverte connue |
| P4 les droits | joué à part | Autre relecteur |
| P5 page publique | **PASS** | Aucun prix, 69 et 74 justes, jeton faux dit clairement ; une pastille coupée (RF2-1) |
| P6 Réception | **PASS** | Réserve ajoutée, levée, persistante |
| P7 gel des étapes | **PASS** | Refus clair, 409, statut inchangé ; le Directeur passe outre avec motif et trace |
| Terrain technicien | **PASS** | « Terminer la journée » compris ; Ma journée et Sur le toit justes ensuite |

## Les deux échecs corrigés, vérifiés d'abord

| Échec du rejeu précédent | Verdict | Vu |
|---|---|---|
| RF-2 « 5 chantiers prêts à poser » au Planning | **ok** | Aujourd'hui 1, Planning 1, liste 1 (Villa Idrissi) pour Directeur, Responsable et Admin Ventes. Après confirmation de la date de Bennani, les trois passent ensemble à 2 (`RES-07-Prêts-à-poser-partout.png`) |
| RF-4 403 à chaque fiche ouverte par l'Admin Ventes | **ok** | Fiches 69 et 74 : aucune réponse 4xx, aucune erreur de console |

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Aujourdhui | vu: é / 0 / Clôturé / Équipes sorties / 2 / équipes sur 3 / Karim : sans chantier / Prêts à poser / 1 / chantier / Villa Idrissi : prêt, dossier réseau à renseigner / À encaisser / 1 384 420… | aucune erreur | `V0-directeur-01-Aujourdhui.png` |
| Planning | vu: À placer 1 chantierprêt à poser, avec ou sans date / Villa Idrissi — Mohammedia / 10 panneaux · 5,8 kWc / Prête : matériel et acompte en règle / Dossier réseau à renseigner / Maison Sans… | aucune erreur | `V0-directeur-02-Planning.png` |
| Tous les chantiers | pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison Sans… | aucune erreur | `V0-directeur-03-Tous-les-chantiers.png` |
| Filtre Prêts à poser | pil: Tous 15 · En retard 1 · Matériel manquant 1 · Prêts à poser 1* · Mes chantiers, cartes: Villa Idrissi, vide:  | aucune erreur | `V0-directeur-04-Filtre-Prêts-à-poser.png` |
| API planning | s: 200, nb: 1, cles: debut, jours, equipes, conflits, a_placer, charge, nb_prets_a_poser, indisponibilites, peut_saisir_indisponibilite, meteo, a_confirmer_par_client, legende | aucune erreur | trace V0-directeur.json |
| Aujourdhui | vu: é / 0 / Clôturé / Équipes sorties / 2 / équipes sur 3 / Karim : sans chantier / Prêts à poser / 1 / chantier / Villa Idrissi : prêt, dossier réseau à renseigner / À encaisser / 1 384 420… | aucune erreur | `V0-responsable-01-Aujourdhui.png` |
| Planning | vu: À placer 1 chantierprêt à poser, avec ou sans date / Villa Idrissi — Mohammedia / 10 panneaux · 5,8 kWc / Prête : matériel et acompte en règle / Dossier réseau à renseigner / Maison Sans… | aucune erreur | `V0-responsable-02-Planning.png` |
| Tous les chantiers | pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison Sans… | aucune erreur | `V0-responsable-03-Tous-les-chantiers.png` |
| Filtre Prêts à poser | pil: Tous 15 · En retard 1 · Matériel manquant 1 · Prêts à poser 1* · Mes chantiers, cartes: Villa Idrissi, vide:  | aucune erreur | `V0-responsable-04-Filtre-Prêts-à-poser.png` |
| API planning | s: 200, nb: 1, cles: debut, jours, equipes, conflits, a_placer, charge, nb_prets_a_poser, indisponibilites, peut_saisir_indisponibilite, meteo, a_confirmer_par_client, legende | aucune erreur | trace V0-responsable.json |
| Aujourdhui | vu: é / 0 / Clôturé / Équipes sorties / 2 / équipes sur 3 / Karim : sans chantier / Prêts à poser / 1 / chantier / Villa Idrissi : prêt, dossier réseau à renseigner / À encaisser / 1 384 420… | aucune erreur | `V0-adminventes-01-Aujourdhui.png` |
| Planning | vu: À placer 1 chantierprêt à poser, avec ou sans date / Lecture seule avec votre compte : un responsable des chantiers fixe les dates. / Villa Idrissi — Mohammedia / 10 panneaux · 5,8 kWc /… | aucune erreur | `V0-adminventes-02-Planning.png` |
| Tous les chantiers | pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison Sans… | aucune erreur | `V0-adminventes-03-Tous-les-chantiers.png` |
| Filtre Prêts à poser | pil: Tous 15 · En retard 1 · Matériel manquant 1 · Prêts à poser 1* · Mes chantiers, cartes: Villa Idrissi, vide:  | aucune erreur | `V0-adminventes-04-Filtre-Prêts-à-poser.png` |
| API planning | s: 200, nb: 1, cles: debut, jours, equipes, conflits, a_placer, charge, nb_prets_a_poser, indisponibilites, peut_saisir_indisponibilite, meteo, a_confirmer_par_client, legende | aucune erreur | trace V0-adminventes.json |
| Fiche 69 | lu: réponses serveur ci-après, avis: t: Chantier — CHT-202612-0002 / Youssef Bennani — Casablanca / CHT-202612-0002 · Résidentiel · 12 panneaux · 6,96 kWc · 1 onduleur / à surveiller : / Pos… | aucune erreur | `V0-adminventes-06-Fiche-69.png` |
| Fiche 74 | lu: réponses serveur ci-après, avis: t: Chantier — CHT-202612-0007 / Coopérative Agdal — Meknès / CHT-202612-0007 · Agricole (pompage) · 15 panneaux · 8 kWc / tout va bien : / Mise en servic… | aucune erreur | `V0-adminventes-07-Fiche-74.png` |

## Les quatre gestes que le rejeu précédent n'avait pas joués

| Geste | État | Vu | Trace |
|---|---|---|---|
| 1. Confirmation de la date de pose par le bureau | **JOUÉ, PASS** | Fiche 69 : « Noter l'appel », le dialogue précise « Aucun message ne lui est envoyé », 200. Ligne au fil, « Prêt à poser ? 4 sur 5 », bloc plein au Planning, compteurs 1 vers 2, et page du client « Date confirmée avec vous par téléphone. » | `CONF.json`, `RES.json` |
| 2. « Bon de livraison préparé » (aperçu seulement) | **JOUÉ, PASS** | 74 : filigrane « PROJET — DOCUMENT NON ÉMIS », 90 000 DH à régler, 45 000 réglés, 15 000 resteront. 73 en technicien : version sans montant. Rien n'a été émis. Le bouton voisin « Bon de livraison » imprime une heure fausse (RF2-2) | `BL-responsable.json`, `BL-technicien.json` |
| 3. Page publique du chantier 74 | **JOUÉ, PASS** | Lien créé dans l'intervention 7, onglet Outils. « Votre équipe est en route. L'équipe est attendue ce matin. », étape 5 sur 7, aucun prix. Pastille coupée (RF2-1) | `P5.json`, `P5b.json` |
| 4. Recherche par numéro de série dans la liste | **JOUÉ, PASS** | `SN-ATLAS-0001` ne laisse qu'Usine Atlas Plast | `P1.json` |

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Fiche 69 avant | Prêt à poser ? / 3 sur 5 / Acompte reçu / 18 600 DH / Matériel complet / 5 / 5 / Dossier réseau (loi 82-21) / à renseigner / Date et équipe / 28 déc. · Hamza / Le client a confirmé / en atte… | aucune erreur | `CONF-01-Fiche-69-avant.png` |
| Noter l appel | h: n: 1, nom: Noter que le client a confirmé au téléphone, d: t: Le client a confirmé au téléphone ? / Vous notez que le client est d’accord pour la pose du lundi 28 décembre. Aucun message … | aucune erreur | `CONF-02-Noter-l-appel.png` |
| Oui, il a confirmé | a: p: Prêt à poser ? / 4 sur 5 / Acompte reçu / 18 600 DH / Matériel complet / 5 / 5 / Dossier réseau (loi 82-21) / à renseigner / Date et équipe / 28 déc. · Hamza / Le client a confirmé / a… | POST chantiers/69/confirmation-date-pose/ 200 | `CONF-03-Oui-il-a-confirmé.png` |
| Fiche 69 rechargée | p: Prêt à poser ? / 4 sur 5 / Acompte reçu / 18 600 DH / Matériel complet / 5 / 5 / Dossier réseau (loi 82-21) / à renseigner / Date et équipe / 28 déc. · Hamza / Le client a confirmé / au t… | aucune erreur | `CONF-04-Fiche-69-rechargée.png` |
| Planning semaine suivante après confirmation | Youssef Bennani — Casablanca / Pose · 12 panneaux · 6,96 kWc · jours 1 à 2, Youssef Bennani — Casablanca / Pose · 12 panneaux · 6,96 kWc · jours 1 à 2, Youssef Bennani — Casablanca | aucune erreur | `CONF-05-Planning-semaine-suivante-après-confirmation.png` |
| Liste après confirmation | p: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 2 · Mes chantiers, c: Youssef BennaninCasablancanRésidentiel · 6,96 kWcnCHT-202612-0002nà surveiller :nPose lun. 28 déc.nà sur… | aucune erreur | `CONF-06-Liste-après-confirmation.png` |
| Carte Chraibi | Omar Chraibi / Rabat / Résidentiel · 8,1 kWc / CHT-202612-0008 / à surveiller : / Réception à faire, posé il y a 8 jours / à surveiller : / 2 réserves ouvertes / Matériel posé / Y | aucune erreur | `RES-01-Carte-Chraibi.png` |
| Réception 75 | t: 2 Réserves / 2 ouvertes / 3 Documents remis / 0 sur 5 · 5 manquent / 4, z: réserves notées / 1 levée · 1 retirée / Une réserve n'empêche pas de signer. / Ajouter une photo / Goulotte du g… | aucune erreur | `RES-02-Réception-75.png` |
| Fiche 75 | Chantier — CHT-202612-0008 / Omar Chraibi — Rabat / CHT-202612-0008 · Résidentiel · 14 panneaux · 8,1 kWc · 1 onduleur / à surveiller : / Réception à faire, posé il y a 8 jours / Ce que voit… | aucune erreur | `RES-03-Fiche-75.png` |
| Carte Chraibi encore | Omar Chraibi / Rabat / Résidentiel · 8,1 kWc / CHT-202612-0008 / à surveiller : / Réception à faire, posé il y a 8 jours / à surveiller : / 2 réserves ouvertes / Matériel posé / Y | aucune erreur | `RES-04-Carte-Chraibi-encore.png` |
| API réserves 75 | interventions.0.reserves_ouvertes: 0 | aucune erreur | trace RES.json |
| Aperçu client 69 confirmé | Ce que voit le client / Lecture seule : la page de suivi telle que le client la lit. Aucun prix n'y figure. / TAQINOR DÉMO / Votre installation solaire / Bonjour Youssef / Votre pose est pré… | aucune erreur | `RES-06-Aperçu-client-69-confirmé.png` |
| Prêts à poser partout | auj: Prêts à poser / 2 / chantiers / Youssef Bennani : prêt, dossier réseau à renseigner / À encaisser / 1 384 420 / DH / 18 étapes atteintes, pas encore payé, plan: À placer 2 chantiersprêt… | aucune erreur | `RES-07-Prêts-à-poser-partout.png` |
| Fiche 74 onglet Contrats | Contrat d'installation / CTR-202612-0007 / Brouillon — le PDF porte la mention PROJET / Aperçu (PDF) / Modifier / Émettre / Télécharger, Livraison du matériel — reste à régler / LIV-202612-0… | aucune erreur | `BL-responsable-01-Fiche-74-onglet-Contrats.png` |
| Bon de livraison préparé aperçu 74 | pdf: /api/django/documents/actes/27/pdf/ 200 94603, d: Livraison du matériel — reste à régler — LIV-202612-0007 (brouillon — mention PROJET) / CHT-202612-0007 / ✕ / Nouvel onglet / Télécharg… | aucune erreur | `BL-responsable-02-Bon-de-livraison-préparé-aperçu-74.png` |
| Bouton Bon de livraison 74 | eteint: true, mot: Disponible une fois le chantier installé et la checklist quasi-complète. | aucune erreur | `BL-responsable-03-Bouton-Bon-de-livraison-74.png` |
| Fiche 76 onglet Contrats | Contrat d'installation / CTR-202612-0009 / Brouillon — le PDF porte la mention PROJET / Aperçu (PDF) / Modifier / Émettre / Télécharger, Livraison du matériel — reste à régler / LIV-202612-0… | aucune erreur | `BL-responsable-04-Fiche-76-onglet-Contrats.png` |
| Bon de livraison préparé aperçu 76 | pdf: /api/django/documents/actes/17/pdf/ 200 94668, d: Livraison du matériel — reste à régler — LIV-202612-0009 (brouillon — mention PROJET) / CHT-202612-0009 / ✕ / Nouvel onglet / Télécharg… | aucune erreur | `BL-responsable-05-Bon-de-livraison-préparé-aperçu-76.png` |
| Bouton Bon de livraison 76 | pdf: /api/django/documents/chantiers/76/bon-livraison/ 200 14094, d: Bon de livraison / CHT-202612-0009 / ✕ / Nouvel onglet / Télécharger, avis:  | aucune erreur | `BL-responsable-06-Bouton-Bon-de-livraison-76.png` |
| Fiche 73 onglet Contrats | Contrat d'installation / CTR-202612-0006 / Brouillon — le PDF porte la mention PROJET / Ce document porte des montants : il n’est pas visible avec votre profil., Livraison du matériel / LIV-… | aucune erreur | `BL-technicien-01-Fiche-73-onglet-Contrats.png` |
| Bon de livraison préparé aperçu 73 | pdf: /api/django/documents/actes/7/pdf/ 200 87133, d: Livraison du matériel — LIV-202612-0006 (brouillon — mention PROJET) / CHT-202612-0006 / ✕ / Nouvel onglet / Télécharger, btn: ✕, Nouvel… | aucune erreur | `BL-technicien-02-Bon-de-livraison-préparé-aperçu-73.png` |
| Bouton Bon de livraison 73 | eteint: true, mot: Disponible une fois le chantier installé et la checklist quasi-complète. | aucune erreur | `BL-technicien-03-Bouton-Bon-de-livraison-73.png` |

## Constats nouveaux, du plus grave au moins grave

**RF2-2, moyen. Le PDF « Bon de livraison » imprime une heure de trop.** Responsable, 1440×900, chantier 76 (Villa Tazi), « Tout le détail », « Documents & historique », « Bon de livraison ». Document produit à 22:01, heure du Maroc (GMT depuis le 20/09/2026). Attendu en pied : 22:01, comme les heures des écrans, qui sont justes. Vu : « Document généré le 24/12/2026 à 23:01 ». Entre 23 h et minuit, c'est la date du lendemain qui serait imprimée sur un papier remis au client. Cause probable, lue et non prouvée : `erp_agentique/jinja2.py` prend l'heure du système au lieu des fuseaux épinglés du produit ; ce pied sert à d'autres PDF. Capture `BL-76-pied.png`.

**RF2-3, moyen. Les notes vocales sont comptées comme des photos.** Technicien, 390×844, Fin de journée de l'intervention 4 : « 9 photos ». Geste : « Voir les 2 autres » ; la galerie complète en montre 7. Les pièces servies sont 7 images et 2 fichiers `audio/wav`. Attendu : 7. Le bureau lit le même « Photos 9 » dans Aujourd'hui : il croit avoir deux photos de plus qu'il n'en a. Rejoué une fois : pareil. Captures `PT5-01-Fin-de-journée-compte-de-photos-puis-Voir-les-2-au.png`, `P5c-03-Aujourdhui-après-la-fin-de-journée.png`, trace `PT6.json`.

**RF2-1, moyen. Page du client : pastille « Vous êtes ici » coupée.** Page publique de 74, 390×844, étape « Mise en service, prévue le 24 décembre ». Attendu : pastille lisible, comme sur la page de 69. Vu : son texte passe sur deux lignes dans une pastille d'une ligne et déborde. C'est l'étape courante, donc l'endroit que le client regarde. Capture `P5-client-74.png`.

### Constats du rejeu précédent

| Constat | État | Vu |
|---|---|---|
| RF-1 photo cassée dans l'aperçu du bureau | toujours là, connu, non compté | Photo acceptée, puis « Ce que voit le client » : image cassée, 404 `photo-client`, une erreur de console (`S3-04-Ce-que-voit-le-client.png`). La vraie page du client montre la photo |
| RF-3 conflit d'Atlas absent de la liste et de la fiche | toujours là, connu, non compté | Point vert « tout va bien » sur 73, alors qu'Aujourd'hui et Planning disent le conflit |
| RF-5, RF-6 messages quand le serveur est lent | non revus | Machine calme : rien ne prouve qu'ils sont corrigés |
| RF-7 doublon de n° de série dit deux fois | toujours là, petit | « Numero serie : N° de série déjà relevé. » en plus du message clair (`PT3.json`) |
| RF-8 double point au fil | toujours là, petit | `P7b-06-Fil-de-la-fiche-78.png` |
| RF-9 « Dossier requis non approuvé (À déposer). » | toujours là, petit | Matériel et passe-outre |

### À vérifier (non prouvé)

- Le lien préparé pour le client commence par `http://127.0.0.1:8051`, l'adresse du serveur et non celle du site ; tel quel, il ouvre une page technique 404. Sans doute un réglage de la pile. À contrôler en production avant le premier envoi : ce serait grave si c'était réel.
- Technicien, fiche 73 : « Il manque 1 800 [montant réservé au bureau] à encaisser ». Le texte d'origine est « Il manque 1 800 » puis « 78k à encaisser », écrit exprès par l'autre relecteur : « 1 800 » reste lisible. À trancher avec lui.
- Fiche 73 : la pastille du fil dit « Photos 3 », y compris après le retrait des trois photos ; l'intervention en porte 7 et l'onglet Photos dit « 0 photo · 0/3 phase couverte ».
- « Photos » de Fin de journée est sous le titre « Aujourd'hui » : je n'ai pas pu voir si les photos d'un autre jour y entrent aussi, toutes celles de la base sont du 24.
- Dates de la base semée : 74 « pose le 21 déc. » et au fil « Date de pose réelle : jeudi 24 décembre » ; son bon de livraison du 24 annonce « Étape suivante : Pose le 21 décembre 2026 ». Bon de 76 : « Agdal, Rabat, Rabat ».
- Fil de 69 : « Matériel sorti du stock : 6 lignes » contre 5 / 5.
- Ma journée : « Données gardées de 09:30 » vient de mon horloge figée, pas du produit.

## P1 Directeur (1440×900) : PASS

Liste : 15 chantiers ; filtres En retard, Matériel manquant, Prêts à poser, Mes chantiers et retour à Tous ; recherche par client, référence, n° de série et mot inconnu ; vues Liste, Carte, Par étape. Fiche 73 : sept onglets, note retrouvée après rechargement, aperçu client sans prix, fermé par Échap. Passer outre : voir P7.

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Tous les chantiers ouverture | pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison Sans… | aucune erreur | `P1-01-Tous-les-chantiers-ouverture.png` |
| Filtre Tous | pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison Sans… | aucune erreur | `P1-02-Filtre-Tous.png` |
| Filtre En retard | pil: Tous 15 · En retard 1* · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Hôtel Al Kasbah, vide:  | aucune erreur | `P1-03-Filtre-En-retard.png` |
| Filtre Matériel manquant | pil: Tous 15 · En retard 1 · Matériel manquant 1* · Prêts à poser 1 · Mes chantiers, cartes: Riad Fassi, vide:  | aucune erreur | `P1-04-Filtre-Matériel-manquant.png` |
| Filtre Prêts à poser | pil: Tous 15 · En retard 1 · Matériel manquant 1 · Prêts à poser 1* · Mes chantiers, cartes: Villa Idrissi, vide:  | aucune erreur | `P1-05-Filtre-Prêts-à-poser.png` |
| Filtre Mes chantiers | pil: Tous 15 · En retard 1 · Matériel manquant 1 · Prêts à poser 1* · Mes chantiers*, cartes: , vide: Aucun chantier ne vous est confié pour le moment. « Tous » affiche les autres. | aucune erreur | `P1-06-Filtre-Mes-chantiers.png` |
| Retour à Tous | 15 | aucune erreur | `P1-07-Retour-à-Tous.png` |
| Recherche Bennani | pil: Tous 15 · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Youssef Bennani, vide:  | aucune erreur | `P1-08-Recherche-Bennani.png` |
| Recherche CHT-202612-0006 | pil: Tous 15 · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Usine Atlas Plast, vide:  | aucune erreur | `P1-09-Recherche-CHT-202612-0006.png` |
| Recherche SN-ATLAS-0001 | pil: Tous 15 · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Usine Atlas Plast, vide:  | aucune erreur | `P1-10-Recherche-SN-ATLAS-0001.png` |
| Recherche zzzinconnu | pil: Tous 15 · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: , vide: Aucun chantier en cours ne correspond à ces filtres ou à cette recherche. « Tous » les ret… | aucune erreur | `P1-11-Recherche-zzzinconnu.png` |
| Recherche vidée | pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison Sans… | aucune erreur | `P1-12-Recherche-vidée.png` |
| Vue Liste | Par étapefalse, Listetrue, Cartefalse | aucune erreur | `P1-13-Vue-Liste.png` |
| Vue Carte | Par étapefalse, Listefalse, Cartetrue | aucune erreur | `P1-14-Vue-Carte.png` |
| Vue Par étape | Par étapetrue, Listefalse, Cartefalse | aucune erreur | `P1-15-Vue-Par-étape.png` |
| Clic sur la carte Usine Atlas | b: Aujourd'hui, Chantiers, Planning, Matériel 1 chantier avec un manque, Parc posé, Plus, Tous 15, En retard 1, Matériel manquant 1, Prêts à poser 1, Mes chantiers, Par étape, Liste, Carte, … | aucune erreur | `P1-16-Clic-sur-la-carte-Usine-Atlas.png` |
| Tous rejeu Mes chantiers puis Tous | avec_mes: 0, apres_tous: 15, attente_ms: 856 | aucune erreur | trace P1b.json |
| Fiche 73 | fiche ouverte devant la liste : voir la capture | aucune erreur | `P1b-02-Fiche-73.png` |
| Bouton Matériel | d: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Équip… | aucune erreur | `P1b-03-Bouton-Matériel.png` |
| Bouton Photos | d: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Équip… | aucune erreur | `P1b-04-Bouton-Photos.png` |
| Bouton Documents | d: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Équip… | aucune erreur | `P1b-05-Bouton-Documents.png` |
| Bouton Plan de pose | d: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Équip… | aucune erreur | `P1b-06-Bouton-Plan-de-pose.png` |
| Bouton Tout le détail | d: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Équip… | aucune erreur | `P1b-07-Bouton-Tout-le-détail.png` |
| Onglet Aperçu | /chantiers?id=73 | aucune erreur | `P1b-08-Onglet-Aperçu.png` |
| Onglet Jalons | /chantiers?id=73 | aucune erreur | `P1b-09-Onglet-Jalons.png` |
| Onglet Matériel & BC | /chantiers?id=73 | aucune erreur | `P1b-10-Onglet-Matériel-BC.png` |
| Onglet Photos | /chantiers?id=73 | aucune erreur | `P1b-11-Onglet-Photos.png` |
| Onglet Interventions | /chantiers?id=73 | aucune erreur | `P1b-12-Onglet-Interventions.png` |
| Onglet Documents & historique | /chantiers?id=73 | aucune erreur | `P1b-13-Onglet-Documents-historique.png` |
| Onglet Contrats | /chantiers?id=73 | aucune erreur | `P1b-14-Onglet-Contrats.png` |
| Retour fiche note | true | POST chantiers/73/noter/ 201 | `P1b-15-Retour-fiche-note.png` |
| Note après rechargement | true | aucune erreur | trace P1b.json |
| Ce que voit le client | d: t: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Éq… | aucune erreur | `P1b-17-Ce-que-voit-le-client.png` |
| Echap | dlg: 1, focus: ChantiersnJeudi 24 décembrenCtrl KnTout est à jour · 10:30nAujourd'huinChantiersnPlanningnMatérieln1nchantier avec un manquenParc posénPlusn15 chantiers en coursnTousn15nEn re… | aucune erreur | `P1b-18-Echap.png` |
| Autres actions |  | aucune erreur | `P1b-19-Autres-actions.png` |
| Replanifier la pose | t: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Équip… | aucune erreur | `P1b-20-Replanifier-la-pose.png` |

## P2 cinq profils : PASS

- **Technicien** : 4 chantiers, aucun montant ; un montant écrit dans un texte libre est remplacé par « [montant réservé au bureau] », le reste du texte se lit. Aucun bouton Modifier, Annuler ni Supprimer. Bon de livraison et PV en « Version sans montant » ; contrat et quitus fermés avec leur raison. Réception de 75, qui n'est pas à lui : 404 attendu, dit clairement.
- **Commercial** : « Vous voyez l'état du chantier. Le détail est suivi par le bureau. » ; fiche 69 et écrans de travail refusés avec leur message, refus attendus.
- **Responsable, Directeur, Admin Ventes** : tout s'ouvre, aucune erreur.

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Liste | pil: Tous 4* · En retard 0 · Matériel manquant 1 · Prêts à poser 0 · Mes chantiers, cartes: Omar Tazi, Riad Fassi, Youssef Bennani, Usine Atlas Plast, vide:  | aucune erreur | `P2b-technicien-01-Liste.png` |
| Fiche 69 | dh: , reserve: 0, b: Retour aux chantiers, Ce que voit le client, Autres actions : toutes les commandes du chantier, Aujourd'hui, Chantiers, Planning, Matériel, Parc posé, Plus, Matériel 5 /… | aucune erreur | `P2b-technicien-02-Fiche-69.png` |
| Fiche 73 | dh: , reserve: 5, b: Retour aux chantiers, Ce que voit le client, Autres actions : toutes les commandes du chantier, Aujourd'hui, Chantiers, Planning, Matériel, Parc posé, Plus, Matériel 6 /… | aucune erreur | `P2b-technicien-03-Fiche-73.png` |
| Fiche tout le détail | tabs: Aperçu, Jalons, Matériel, Photos, Interventions, Documents & historique, Contrats, actions: , champs: 7, 17 | aucune erreur | `P2b-technicien-04-Fiche-tout-le-détail.png` |
| Onglet Jalons | Ouvrir la fiche de recette, Générer le pack de remise, Ouvrir la réception avec le client, Imprimer la checklist, Repérage du toit, Photos — Repérage du toit, Pose des rails, Photos — Pose d… | aucune erreur | `P2b-technicien-05-Onglet-Jalons.png` |
| Onglet Interventions | Correctif, — Aucun —, Ouvrir un ticket éteint, Contrats, Fermer | aucune erreur | `P2b-technicien-06-Onglet-Interventions.png` |
| Onglet Documents & historique | PV de réception éteint, Bon de livraison éteint, Signer la réception éteint, Dossier de remise éteint, Fiche de remise / garantie éteint, Attestation d’installation éteint, Attestation de fi… | aucune erreur | `P2b-technicien-07-Onglet-Documents-historique.png` |
| Onglet Contrats | Français, العربية, Aperçu (PDF), Émettre, Télécharger, Aperçu (PDF), Télécharger, Fermer | aucune erreur | `P2b-technicien-08-Onglet-Contrats.png` |
| Aujourdhui | fiche ouverte devant la liste : voir la capture | aucune erreur | `P2b-technicien-09-Aujourdhui.png` |
| Matériel | Matériel / Jeudi 24 décembre / Tout est à jour · 10:30 / Aujourd'hui / Chantiers / Planning / Matériel / Parc posé / Plus / Matériel / Vous voyez le chargement du lendemain ; le reste du mat | aucune erreur | `P2b-technicien-10-Matériel.png` |
| Planning | Planning / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Autres vues / Aujourd'hui / Chantiers / Planning / Matériel / Parc posé / Plus / Planning / Semaine du 21 décembre / lun. 21 | aucune erreur | `P2b-technicien-11-Planning.png` |
| Réception 75 | avis: Ce chantier est introuvable ou vous n'y avez pas accès. | 404 GET chantiers/75/ | `P2b-technicien-12-Réception-75.png` |
| Liste | fiche ouverte devant la liste : voir la capture | aucune erreur | `P2b-commercial-01-Liste.png` |
| Fiche 69 | dh: , reserve: 0, b: Chantiers, Matériel, Parc posé, Plus, Retour aux chantiers | 404 GET chantiers/69/ | `P2b-commercial-02-Fiche-69.png` |
| Fiche tout le détail | pas de bouton Tout le détail | aucune erreur | `P2b-commercial-03-Fiche-tout-le-détail.png` |
| Aujourdhui | Aller au contenu / TAQINOR Démo / ERP SOLAIRE / COMMERCIAL / Choisissez une application pour commencer. / Toutes les apps / Déconnexion / ERP / ⌘K / FR / Clair / Système / Sombre / R / rev_c | aucune erreur | `P2b-commercial-04-Aujourdhui.png` |
| Matériel | Matériel / Jeudi 24 décembre / Tout est à jour · 10:30 / Chantiers / Matériel / Parc posé / Plus / Matériel / Vous voyez le chargement du lendemain ; le reste du matériel est réservé aux per | aucune erreur | `P2b-commercial-05-Matériel.png` |
| Planning | Aller au contenu / TAQINOR Démo / ERP SOLAIRE / COMMERCIAL / Choisissez une application pour commencer. / Toutes les apps / Déconnexion / ERP / ⌘K / FR / Clair / Système / Sombre / R / rev_c | aucune erreur | `P2b-commercial-06-Planning.png` |
| Réception 75 | Aller au contenu / TAQINOR Démo / ERP SOLAIRE / COMMERCIAL / Choisissez une application pour commencer. / Toutes les apps / Déconnexion / ERP / ⌘K / FR / Clair / Système / Sombre / R / rev_c | aucune erreur | `P2b-commercial-07-Réception-75.png` |
| Liste | pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison Sans… | aucune erreur | `P2b-responsable-01-Liste.png` |
| Fiche 69 | dh: 18 600 DH, 600 DH, 000 DH, 600 DH, 400 DH, reserve: 0, b: Retour aux chantiers, Ce que voit le client, Autres actions : annuler ce chantier…, toutes les commandes du chantie, Aujourd'hui… | aucune erreur | `P2b-responsable-02-Fiche-69.png` |
| Fiche tout le détail | tabs: Aperçu, Jalons, Matériel & BC, Photos, Interventions, Documents & historique, Contrats, actions: Autres actions : annuler ce chantier…, toutes les commandes du chantie, Annuler le chan… | aucune erreur | `P2b-responsable-03-Fiche-tout-le-détail.png` |
| Onglet Jalons | Ouvrir la fiche de recette, Générer le pack de remise, Ouvrir la réception avec le client, Imprimer la checklist, Matériel reçu, Photos — Matériel reçu, Structure posée, Photos — Structure p… | aucune erreur | `P2b-responsable-04-Onglet-Jalons.png` |
| Onglet Interventions | Créer les interventions standard éteint, Ouvrir la planification, Éditer, Annuler l'intervention, Éditer, Annuler l'intervention, —, —, Ajouter éteint, Ajouter éteint, Correctif, — Aucun —, … | aucune erreur | `P2b-responsable-05-Onglet-Interventions.png` |
| Onglet Documents & historique | PV de réception éteint, Bon de livraison éteint, Signer la réception éteint, Dossier de remise éteint, Fiche de remise / garantie éteint, Attestation d’installation éteint, Attestation de fi… | aucune erreur | `P2b-responsable-06-Onglet-Documents-historique.png` |
| Onglet Contrats | Français, العربية, Émettre cet acte, Aperçu (PDF), Modifier, Émettre, Télécharger, Aperçu (PDF), Modifier, Émettre, Télécharger, Aperçu (PDF), Modifier, Télécharger, Aperçu (PDF), Modifier, … | aucune erreur | `P2b-responsable-07-Onglet-Contrats.png` |
| Aujourdhui | fiche ouverte devant la liste : voir la capture | aucune erreur | `P2b-responsable-08-Aujourdhui.png` |
| Matériel | Matériel / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / Matériel / Poses des 7 proc | aucune erreur | `P2b-responsable-09-Matériel.png` |
| Planning | Planning / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Autres vues / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / Planning / Se | aucune erreur | `P2b-responsable-10-Planning.png` |
| Réception 75 | Réception avec le client / Réception — Omar Chraibi, Rabat / 14 panneaux · 8,1 kWc · 1 onduleur · pose le mercredi 16 déc. · Équipe Youssef / Tout est enregistré / 1 Vérifier ensemble / En c | aucune erreur | `P2b-responsable-11-Réception-75.png` |
| Liste | pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison Sans… | aucune erreur | `P2b-directeur-01-Liste.png` |
| Fiche 69 | dh: 18 600 DH, 600 DH, 000 DH, 600 DH, 400 DH, 540 DH, 540 DH, reserve: 0, b: Retour aux chantiers, Ce que voit le client, Autres actions : annuler ce chantier…, toutes les commandes du chan… | aucune erreur | `P2b-directeur-02-Fiche-69.png` |
| Fiche tout le détail | tabs: Aperçu, Jalons, Matériel & BC, Photos, Interventions, Documents & historique, Contrats, actions: Autres actions : annuler ce chantier…, toutes les commandes du chantie, Supprimer le ch… | aucune erreur | `P2b-directeur-03-Fiche-tout-le-détail.png` |
| Onglet Jalons | Ouvrir la fiche de recette, Générer le pack de remise, Ouvrir la réception avec le client, Imprimer la checklist, Matériel reçu, Photos — Matériel reçu, Structure posée, Photos — Structure p… | aucune erreur | `P2b-directeur-04-Onglet-Jalons.png` |
| Onglet Interventions | Créer les interventions standard éteint, Ouvrir la planification, Éditer, Annuler l'intervention, Supprimer, Éditer, Annuler l'intervention, Supprimer, —, —, Ajouter éteint, Ajouter éteint, … | aucune erreur | `P2b-directeur-05-Onglet-Interventions.png` |
| Onglet Documents & historique | PV de réception éteint, Bon de livraison éteint, Signer la réception éteint, Dossier de remise éteint, Fiche de remise / garantie éteint, Attestation d’installation éteint, Attestation de fi… | aucune erreur | `P2b-directeur-06-Onglet-Documents-historique.png` |
| Onglet Contrats | Français, العربية, Émettre cet acte, Aperçu (PDF), Modifier, Émettre, Télécharger, Aperçu (PDF), Modifier, Émettre, Télécharger, Aperçu (PDF), Modifier, Télécharger, Aperçu (PDF), Modifier, … | aucune erreur | `P2b-directeur-07-Onglet-Contrats.png` |
| Aujourdhui | fiche ouverte devant la liste : voir la capture | aucune erreur | `P2b-directeur-08-Aujourdhui.png` |
| Matériel | Matériel / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / Matériel / Poses des 7 proc | aucune erreur | `P2b-directeur-09-Matériel.png` |
| Planning | Planning / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Autres vues / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / Planning / Se | aucune erreur | `P2b-directeur-10-Planning.png` |
| Réception 75 | Réception avec le client / Réception — Omar Chraibi, Rabat / 14 panneaux · 8,1 kWc · 1 onduleur · pose le mercredi 16 déc. · Équipe Youssef / Tout est enregistré / 1 Vérifier ensemble / En c | aucune erreur | `P2b-directeur-11-Réception-75.png` |
| Liste | pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison Sans… | aucune erreur | `P2b-adminventes-01-Liste.png` |
| Fiche 74 | dh: 45 000 DH, 000 DH, 000 DH, 000 DH, 000 DH, reserve: 0, b: Retour aux chantiers, Ce que voit le client, Autres actions : toutes les commandes du chantier, Aujourd'hui, Chantiers, Planning… | aucune erreur | `P2b-adminventes-02-Fiche-74.png` |
| Fiche 69 | dh: 18 600 DH, 600 DH, 000 DH, 600 DH, 400 DH, reserve: 0, b: Retour aux chantiers, Ce que voit le client, Autres actions : toutes les commandes du chantier, Aujourd'hui, Chantiers, Planning… | aucune erreur | `P2b-adminventes-03-Fiche-69.png` |
| Fiche tout le détail | tabs: Aperçu, Jalons, Matériel, Photos, Interventions, Documents & historique, Contrats, actions: , champs: 7, 16 | aucune erreur | `P2b-adminventes-04-Fiche-tout-le-détail.png` |
| Onglet Jalons | Ouvrir la fiche de recette, Générer le pack de remise, Ouvrir la réception avec le client, Imprimer la checklist, Matériel reçu, Photos — Matériel reçu, Structure posée, Photos — Structure p… | aucune erreur | `P2b-adminventes-05-Onglet-Jalons.png` |
| Onglet Interventions | Contrats, Fermer | aucune erreur | `P2b-adminventes-06-Onglet-Interventions.png` |
| Onglet Documents & historique | PV de réception éteint, Bon de livraison éteint, Dossier de remise éteint, Fiche de remise / garantie éteint, Attestation d’installation éteint, Attestation de fin de travaux éteint, Archive… | aucune erreur | `P2b-adminventes-07-Onglet-Documents-historique.png` |
| Onglet Contrats | Français, العربية, Aperçu (PDF), Télécharger, Aperçu (PDF), Télécharger, Aperçu (PDF), Télécharger, Aperçu (PDF), Télécharger, Aperçu (PDF), Télécharger, Fermer | aucune erreur | `P2b-adminventes-08-Onglet-Contrats.png` |
| Aujourdhui | fiche ouverte devant la liste : voir la capture | aucune erreur | `P2b-adminventes-09-Aujourdhui.png` |
| Matériel | Matériel / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / Matériel / Poses des 7 proc | aucune erreur | `P2b-adminventes-10-Matériel.png` |
| Planning | Planning / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Autres vues / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / Planning / Se | aucune erreur | `P2b-adminventes-11-Planning.png` |
| Réception 75 | Réception avec le client / Réception — Omar Chraibi, Rabat / 14 panneaux · 8,1 kWc · 1 onduleur · pose le mercredi 16 déc. · Équipe Youssef / Tout est enregistré / 1 Vérifier ensemble / En c | aucune erreur | `P2b-adminventes-12-Réception-75.png` |

## P3 Responsable, les écrans se contredisent-ils ? : PASS

Chantier par chantier, Matériel, Planning, Aujourd'hui, liste et fiches disent la même chose : 15 chantiers, prêts à poser, manque de Fassi, acompte d'Omar Tazi, retard de Kasbah, jour 2 sur 4 d'Atlas, mêmes deux conflits dans Planning et Aujourd'hui. Seul écart, connu : le conflit d'Atlas manque à la liste et à la fiche (RF-3).

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Matériel | Matériel / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / Matériel / Poses des 7 proc | aucune erreur | `P3-01-Matériel.png` |
| Planning | Planning / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Autres vues / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / Planning / Se | aucune erreur | `P3-02-Planning.png` |
| Aujourdhui | fiche ouverte devant la liste : voir la capture | aucune erreur | `P3-03-Aujourdhui.png` |
| Liste | relances: 0, avis:  | aucune erreur | `P3-04-Liste.png` |
| Fiche 68 | r: 0, d: Chantier — CHT-202612-0001 / Omar Tazi — Casablanca / CHT-202612-0001 · 14 panneaux · 2 onduleurs / à régler : / Pose jeu. 24 déc., acompte non reçu / Ce que voit le client / Aujour… | aucune erreur | `P3-05-Fiche-68.png` |
| Fiche 69 | r: 0, d: Chantier — CHT-202612-0002 / Youssef Bennani — Casablanca / CHT-202612-0002 · Résidentiel · 12 panneaux · 6,96 kWc · 1 onduleur / à surveiller : / Pose lun. 28 déc., client à confir… | aucune erreur | `P3-06-Fiche-69.png` |
| Fiche 70 | r: 0, d: Chantier — CHT-202612-0003 / Riad Fassi — Fès / CHT-202612-0003 · Résidentiel · 12 panneaux · 6,6 kWc · 1 onduleur / à régler : / 2 articles manquent, acompte non reçu, pose sam. 26… | aucune erreur | `P3-07-Fiche-70.png` |
| Fiche 71 | r: 0, d: Chantier — CHT-202612-0004 / Villa Idrissi — Mohammedia / CHT-202612-0004 · Résidentiel · 10 panneaux · 5,8 kWc · 1 onduleur / à surveiller : / Matériel complet, date de pose à fixe… | aucune erreur | `P3-08-Fiche-71.png` |
| Fiche 72 | r: 0, d: Chantier — CHT-202612-0005 / Hôtel Al Kasbah — Marrakech / CHT-202612-0005 · Industriel / Commercial · 64 panneaux · 37 kWc · 3 onduleurs / à régler : / En retard de 2 jours / Ce qu… | aucune erreur | `P3-09-Fiche-72.png` |
| Fiche 73 | r: 0, d: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 ·… | aucune erreur | `P3-10-Fiche-73.png` |
| Fiche 74 | r: 0, d: Chantier — CHT-202612-0007 / Coopérative Agdal — Meknès / CHT-202612-0007 · Agricole (pompage) · 15 panneaux · 8 kWc / tout va bien : / Mise en service aujourd'hui / Ce que voit le … | aucune erreur | `P3-11-Fiche-74.png` |
| Fiche 78 | r: 0, d: Chantier — CHT-202612-0011 / Villa El Amrani — Témara / CHT-202612-0011 · Résidentiel · 8 panneaux · 4,6 kWc · 1 onduleur / à surveiller : / Acompte attendu / Ce que voit le client … | aucune erreur | `P3-12-Fiche-78.png` |
| Fiche 80 | r: 0, d: Chantier — CHT-202612-0013 / Ferme Aït Lahcen — Berrechid / CHT-202612-0013 · Agricole (pompage) · 13 panneaux · 7 kWc / à régler : / Pose lun. 28 déc., acompte non reçu / Ce que vo… | aucune erreur | `P3-13-Fiche-80.png` |

## P5 page publique, sans connexion (390×844) : PASS

69 : « Votre pose est prévue lundi 28 décembre », « L'équipe de Hamza arrive entre 8 h et 9 h. Trois personnes, pendant deux jours. », étape 3 sur 7. 74 : voir plus haut. 73, avec une photo acceptée : 200, photo affichée (`S5-page-publique-73.png`). Aucun prix ni champ d'argent servi. Jeton faux : « Ce lien n'est plus valide », 404 attendu. J'ai remplacé l'adresse du serveur par celle du site dans le lien (voir « À vérifier »).

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Lien du rappel sur la fiche 69 | http://127.0.0.1:8051/intervention/bHo7… | aucune erreur | trace P5b.json |
| Fiche 74 ce que voit le client | d: t: Ce que voit le client / Lecture seule : la page de suivi telle que le client la lit. Aucun prix n'y figure. / TAQINOR DÉMO / Votre installation solaire / Bonjour, / Votre équipe est en… | aucune erreur | `P5b-02-Fiche-74-ce-que-voit-le-client.png` |
| Intervention 7 onglet Outils | d: Partager le suivi « en route » / Lien public à envoyer au client — statut, technicien et heure d'arrivée estimée. Aucun prix, aucune note interne. / Générer le lien de suivi, l:  | aucune erreur | `P5b-03-Intervention-7-onglet-Outils.png` |
| Générer le lien de suivi | l: http://127.0.0.1:8051/intervention/2HK6…, avis:  | aucune erreur | `P5b-04-Générer-le-lien-de-suivi.png` |
| client-74 | statut: 200, argent: false, texte: TAQINOR DÉMO / Votre installation solaire / Bonjour, / Votre équipe est en route / L'équipe est attendue ce matin. / Les étapes / étape 5 sur 7 / Devi | aucune erreur | `P5-client-74.png` |
| client-69 | statut: 200, argent: false, texte: TAQINOR DÉMO / Votre installation solaire / Bonjour Youssef / Votre pose est prévue lundi 28 décembre / L'équipe de Hamza arrive entre 8 h et 9 h. / T | aucune erreur | `P5-client-69.png` |
| lien-tel-quel-69 | statut: 404, argent: null, texte: Page not found (404) / Request Method:tGET / Request URL:thttp://127.0.0.1:8051/intervention/bHo7… / Using the URLconf defined in erp_agentique.urls,  | aucune erreur | `P5-lien-tel-quel-69.png` |
| jeton-faux | statut: 200, argent: null, texte: Suivi de votre intervention / Ce lien n'est plus valide / Ce lien de suivi est introuvable ou a expiré. / Pour en recevoir un nouveau, répondez simple | 404 public/inst…/intervention/faux…/ | `P5-jeton-faux.png` |

## P6 Réception, Responsable (1180×820) : PASS

Réserve « Rejeu final 2 : capot de goulotte à revisser » ajoutée sur 75, présente après rechargement, levée, toujours levée après rechargement. « Remis au client aujourd'hui 0 sur 5 ». 76 et 77 : « Réceptionné sans PV ». Carte, Réception et fiche de 75 donnent le même nombre de réserves (`RES.json`).

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Réception 75 ouverte | t: Réception avec le client / Réception — Omar Chraibi, Rabat / 14 panneaux · 8,1 kWc · 1 onduleur · pose le mercredi 16 déc. · Équipe Youssef / Tout est enregistré / 1 Vérifier ensemble / E… | aucune erreur | `P6-01-Réception-75-ouverte.png` |
| Ouvrir l ajout de réserve | d: , z: Réservesn2 réserves notéesnnUne réserve n'empêche pas de signer.nnAjouter une photonGoulotte du garage à refixernResponsable : Équipe KarimnOuverte · à lever avant le 28 déc.nLevernR… | aucune erreur | `P6-02-Ouvrir-l-ajout-de-réserve.png` |
| Fiche 74 boutons client | b: Aujourd'hui, Chantiers, Planning, Matériel 1 chantier avec un manque, Parc posé, Plus, Tous 15, En retard 1, Matériel manquant 1, Prêts à poser 1, Mes chantiers, Par étape, Liste, Carte, … | aucune erreur | `P6-03-Fiche-74-boutons-client.png` |
| Ce que voit le client 74 | d: t: Ce que voit le client / Lecture seule : la page de suivi telle que le client la lit. Aucun prix n'y figure. / TAQINOR DÉMO / Votre installation solaire / Bonjour, / Votre équipe est en… | aucune erreur | `P6-04-Ce-que-voit-le-client-74.png` |
| Ouvrir | Réserves / 2 réserves notées / Une réserve n'empêche pas de signer. / Ajouter une photo / Goulotte du garage à refixer / Responsable : Équipe Karim / Ouverte · à lever avant le 28 déc. / Lev… | aucune erreur | `P6b-01-Ouvrir.png` |
| Ajouter ma réserve | z: Réserves / 3 réserves notées / Une réserve n'empêche pas de signer. / Ajouter une photo / Goulotte du garage à refixer / Responsable : Équipe Karim / Ouverte · à lever avant le 28 déc. / … | POST chantiers/75/reserves/ 201 | `P6b-02-Ajouter-ma-réserve.png` |
| Recharger après ajout | z: Réserves / 3 réserves notées / Une réserve n'empêche pas de signer. / Ajouter une photo / Goulotte du garage à refixer / Responsable : Équipe Karim / Ouverte · à lever avant le 28 déc. / … | aucune erreur | `P6b-03-Recharger-après-ajout.png` |
| Lever ma réserve | d: t: Lever cette réserve ? / « Rejeu final 2 : capot de goulotte à revisser » passera à « Levée » : faites-le une fois le point réglé avec le client. / Annuler / Lever la réserve, btn: Annu… | aucune erreur | `P6b-04-Lever-ma-réserve.png` |
| Valider la levée | d: , z: Réserves / 3 réserves notées / 1 levée / Une réserve n'empêche pas de signer. / Ajouter une photo / Goulotte du garage à refixer / Responsable : Équipe Karim / Ouverte · à lever avan… | POST chantiers/75/reserves/5/lever/ 200 | `P6b-05-Valider-la-levée.png` |
| Recharger après levée | z: Réserves / 3 réserves notées / 1 levée / Une réserve n'empêche pas de signer. / Ajouter une photo / Goulotte du garage à refixer / Responsable : Équipe Karim / Ouverte · à lever avant le … | aucune erreur | `P6b-06-Recharger-après-levée.png` |
| Remis au client 75 | Remis au client aujourd'hui / 0 sur 5 / — / Garantie des panneaux / à renseigner / — / Garantie de l'onduleur / à renseigner / — / Garantie de pose / à renseigner / — / Schéma de l'installat… | aucune erreur | `P6b-07-Remis-au-client-75.png` |
| Réception 76 déjà signée | t: Réception avec le client / Réception — Villa Tazi, Rabat / 11 panneaux · 6 kWc · 1 onduleur · pose le vendredi 4 déc. · équipe : à renseigner / Tout est enregistré / 1 Vérifier ensemble /… | aucune erreur | `P6b-08-Réception-76-déjà-signée.png` |
| Réception 77 déjà signée | t: Réception avec le client / Réception — École Al Manar, Kénitra / 42 panneaux · 23 kWc · 2 onduleurs · pose le dimanche 29 nov. · équipe : à renseigner / Tout est enregistré / 1 Vérifier e… | aucune erreur | `P6b-09-Réception-77-déjà-signée.png` |

## P7 gel des étapes, chantier 78 : PASS

Responsable : glisser vers une étape gelée donne un message de refus, sans écriture ; par l'API, 409, statut relu inchangé. Directeur : 409 marqué « passe-outre », dialogue avec motif obligatoire, passage enregistré, motif et étapes au fil. Statut d'origine (Signé) remis et relu. Les 409 sont voulus.

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Ouverture par étape | c: pil: Tous 15* · En retard 1 · Matériel manquant 1 · Prêts à poser 1 · Mes chantiers, cartes: Villa Opposée — test, Boulangerie Nour, Villa El Amrani, Omar Tazi, Ferme Aït Lahcen, Maison S… | aucune erreur | `P7a-01-Ouverture-par-étape.png` |
| Glisser El Amrani Signé vers Planifié | avis: Mouvement impossible : un chantier ne peut avancer ou reculer que d'une étape à la fois. / Fermer, d: , btn: 0, ou: Signén4 :: Villa El Amrani / Témara / Résidentiel · 4,6 kWc / CHT-20… | aucune erreur | `P7a-02-Glisser-El-Amrani-Signé-vers-Planifié.png` |
| Glisser El Amrani Signé vers Installé | avis: Mouvement impossible : un chantier ne peut avancer ou reculer que d'une étape à la fois. / Fermer, d: , btn: 0, ou: Signén4 :: Villa El Amrani / Témara / Résidentiel · 4,6 kWc / CHT-20… | aucune erreur | `P7a-03-Glisser-El-Amrani-Signé-vers-Installé.png` |
| API PATCH statut planifie | s: 409, d: detail:Passage de Signé à Planifié refusé : un pas à la fois.,statut:Passage de Signé à Planifié refusé : un pas à la fois.,error:code:state_conflict,message:Passage de Signé à Pl… | voir la réponse | trace P7a.json |
| API PATCH statut installe | s: 409, d: detail:Passage de Signé à Installé refusé : un pas à la fois.,statut:Passage de Signé à Installé refusé : un pas à la fois.,error:code:state_conflict,message:Passage de Signé à In… | voir la réponse | trace P7a.json |
| Relecture après rechargement | Signé 4 :: Villa El Amrani / Témara / Résidentiel · 4,6 kWc / CHT-202612-0011 / à surveiller : / Acompte attendu / Matériel en stock | aucune erreur | `P7a-06-Relecture-après-rechargement.png` |
| Ouverture | Signé 4 :: Villa El Amrani / Témara / Résidentiel · 4,6 kWc / CHT-202612-0011 / à surveiller : / Acompte attendu / Matériel en stock | aucune erreur | `P7b-01-Ouverture.png` |
| API PATCH sans passer outre | s: 409, d: detail:Passage de Signé à Planifié refusé : un pas à la fois.,statut:Passage de Signé à Planifié refusé : un pas à la fois.,passe_outre:directeur,passe_outre_effet:Le chantier tra… | voir la réponse | trace P7b.json |
| Glisser El Amrani vers Planifié | avis: d: t: Passer outre en tant que directeur ? / Passage de Signé à Planifié refusé : un pas à la fois. Le chantier traversera dans l'ordre : Matériel commandé, Planifié. Chaque étape prod… | 409 PATCH chantiers/78/ | `P7b-03-Glisser-El-Amrani-vers-Planifié.png` |
| Motif trop court ou vide | desactive: true | aucune erreur | `P7b-04-Motif-trop-court-ou-vide.png` |
| Motif saisi et valider | avis: CHT-202612-0011 passé à « Planifié ». / Annuler, d: , ou: Planifién4 :: Villa El Amrani / Témara / Résidentiel · 4,6 kWc / CHT-202612-0011 / à surveiller : / Acompte attendu / à survei… | 409 PATCH chantiers/78/ | `P7b-05-Motif-saisi-et-valider.png` |
| Fil de la fiche 78 | fiche ouverte devant la liste : voir la capture | aucune erreur | `P7b-06-Fil-de-la-fiche-78.png` |
| Liste après passe-outre | ou: Planifién4 :: Villa El Amrani / Témara / Résidentiel · 4,6 kWc / CHT-202612-0011 / à surveiller : / Acompte attendu / à surveiller : / Date de pose à fixer / Matériel complet, st: planif… | aucune erreur | `P7c-01-Liste-après-passe-outre.png` |
| Reculer El Amrani vers Matériel commandé | avis: CHT-202612-0011 passé à « Matériel commandé ». / Annuler, d: , ou: Matériel commandén3 :: Villa El Amrani / Témara / Résidentiel · 4,6 kWc / CHT-202612-0011 / à surveiller : / Acompte … | PATCH chantiers/78/ 200 | `P7c-02-Reculer-El-Amrani-vers-Matériel-commandé.png` |
| Reculer El Amrani vers Signé | avis: CHT-202612-0011 passé à « Signé ». / Annuler, d: , ou: Signén4 :: Villa El Amrani / Témara / Résidentiel · 4,6 kWc / CHT-202612-0011 / à surveiller : / Acompte attendu / Matériel en st… | PATCH chantiers/78/ 200 | `P7c-03-Reculer-El-Amrani-vers-Signé.png` |
| Etat final fiche 78 | signe | aucune erreur | `P7c-04-Etat-final-fiche-78.png` |

## Terrain, technicien (390×844), intervention 4 : PASS

Consignes cochées et signées, check-list cochée puis décochée avec persistance, n° de série relevé (97/222), doublon refusé, « Il me manque » ouvert sans envoyer, trois photos choisies, mot pour demain, « Terminer la journée ».
**Ensuite** : Ma journée dit « Usine Atlas Plast : journée terminée », propose Omar Tazi avec « Commencer le chantier » et n'est pas grise. Sur le toit dit « Journée terminée », « Fin de journée 22:09, retour au dépôt noté ». Fin de journée rouverte montre le mot laissé et « L'intervention reste ouverte. ». Au bureau : « Rentrée à 22:09 », check-list 6 / 11, séries 97 / 222, mot au fil de 73. Le compte de photos est faux (RF2-3). Le 409 de `PT3` est le doublon voulu.

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Ma journée | A:Aller au contenu, A:Application CHANTIERS — aller à son écran d'accueil, A:Ma journée, A:Chantiers, A:Demandes d'achat, A:Interventions, A:Planification, A:Parc installé, A:Atelier, A:Prod… | POST positions-techniciens/ping/ 201 | `PT1-01-Ma-journée.png` |
| Ouvrir le nom de l arrêt | u: http://127.0.0.1:5261/ma-journee/sur-le-toit/4, c: A:Retour à Ma journée, B:Arrivée, faite : 08:12. Rouvrir, B:button=false, B:button=false, B:button=false, B:button=false, B:button=false… | aucune erreur | `PT1-02-Ouvrir-le-nom-de-l-arrêt.png` |
| Sur le toit | c: A:Retour à Ma journée, B:Arrivée, faite : 08:12. Rouvrir, B:button=false, B:button=false, B:button=false, B:button=false, B:button=false, B:button=false, B:button=false, B:button=false, B… | aucune erreur | `PT1-03-Sur-le-toit.png` |
| Fin de journée, lecture | c: B:Retour à Ma journée, B:prendre la photo, B:Photo Structure de fixation posée, pas choisie, B:Photo, pas choisie, B:Photo, pas choisie, B:Photo, pas choisie, B:Photo, pas choisie, B:Voir… | aucune erreur | `PT1-04-Fin-de-journée-lecture.png` |
| Cocher les 12 consignes | n: 12, cochees: 12, b: true | POST interventions/4/cocher-safety/ 200 ; POST interventions/4/cocher-safety/ 200 ; POST interventions/4/cocher-safety/ 200 ; POST interventions/4/cocher-safety/ 200 ; POST interventions/4/c… | `PT2-01-Cocher-les-12-consignes.png` |
| Recharger Sur le toit | B:Arrivée, faite : 08:12. Rouvrir, B:buttoncheckbox=true, B:buttoncheckbox=true, B:buttoncheckbox=true, B:buttoncheckbox=true, B:buttoncheckbox=true, B:buttoncheckbox=true, B:buttoncheckbox=… | aucune erreur | `PT2-02-Recharger-Sur-le-toit.png` |
| Photos du jour | u: /ma-journee, d: Photos du jour / Les photos du chantier : touchez un emplacement pour prendre la photo. / Voir aussi les photos du chantier / Photos obligatoires manquantes / Toiture avan… | POST positions-techniciens/ping/ 201 | `PT2-03-Photos-du-jour.png` |
| Check-list | u: /ma-journee, d: Check-list / Cochez chaque point fait : c'est gardé sur le téléphone, même sans réseau. / 55% / Repérage du toit / par Hamza Chef le 24/12/2026 / Pose des rails / par Hamz… | POST positions-techniciens/ping/ 201 | `PT2-04-Check-list.png` |
| Numéros de série | u: /ma-journee, d: Numéros de série / Scannez ou saisissez le numéro : il est gardé sur le téléphone, même sans réseau. / N° de série : 96/222 relevés / Panneau mono 550W 96/216 / Onduleur r… | POST positions-techniciens/ping/ 201 | `PT2-05-Numéros-de-série.png` |
| Il me manque | u: /ma-journee, d: Il me manque du matériel / Votre responsable reçoit la demande. Le chantier et l’intervention sont déjà renseignés. / Chantier / Usine Atlas Plast · CHT-202612-0006 / Inte… | POST positions-techniciens/ping/ 201 | `PT2-06-Il-me-manque.png` |
| Signer les consignes de sécurité | a: , t: 3 sur 5 aujourd'hui / Arrivée / 08:12 / Arrivée déclarée, sans position / Sécurité / 12 sur 12 / EPI portés et 11 autres / 3 / Pose et photos / En cours / Photos demandées / 0 sur 6 … | POST interventions/4/signer-safety/ 200 | `PT3-01-Signer-les-consignes-de-sécurité.png` |
| Recharger Sur le toit | 3 sur 5 aujourd'hui / Arrivée / 08:12 / Arrivée déclarée, sans position / Sécurité / 12 sur 12 / EPI portés et 11 autres / 3 / Pose et photos / En cours / Photos demandées / 0 sur 6 / Toitur… | aucune erreur | `PT3-02-Recharger-Sur-le-toit.png` |
| Check-list : cocher Nettoyage du site | h: <label class=flex min-h-11 flex-1 items-center gap-3 cursor-pointer><button type=button role=checkbox aria-checked=false data-state=unchecked value=on class=peer shrink-0 rounded border b… | POST positions-techniciens/ping/ 201 ; POST chantiers/73/cocher-checklist/ 200 | `PT3-03-Check-list-cocher-Nettoyage-du-site.png` |
| Check-list après rechargement | d: Check-list / Cochez chaque point fait : c'est gardé sur le téléphone, même sans réseau. / 64% / Repérage du toit / par Hamza Chef le 24/12/2026 / Pose des rails / par Hamza Chef le 24/12/… | POST positions-techniciens/ping/ 201 | `PT3-04-Check-list-après-rechargement.png` |
| Check-list : décocher | d: Check-list / Cochez chaque point fait : c'est gardé sur le téléphone, même sans réseau. / 55% / Repérage du toit / par Hamza Chef le 24/12/2026 / Pose des rails / par Hamza Chef le 24/12/… | POST chantiers/73/cocher-checklist/ 200 | `PT3-05-Check-list-décocher.png` |
| Relevé n° de série | noms: N° de série (optionnel)/N° de série/, Modèle/Modèle/, Puissance (Wc)/Puissance (Wc)/, Fabricant/Fabricant/, a: N° de série enregistré., d: Numéros de série / Scannez ou saisissez le nu… | POST positions-techniciens/ping/ 201 ; POST interventions/4/ajouter-serial/ 201 | `PT3-06-Relevé-n-de-série.png` |
| Relevé retrouvé après rechargement | t: Numéros de série / Scannez ou saisissez le numéro : il est gardé sur le téléphone, même sans réseau. / N° de série : 97/222 relevés / Panneau mono 550W 96/216 / Onduleur réseau 10kW 1/6 /… | POST positions-techniciens/ping/ 201 | `PT3-07-Relevé-retrouvé-après-rechargement.png` |
| Relevé saisi en double | a: Numero serie : N° de série déjà relevé., N° de série déjà relevé., Numero serie : N° de série déjà relevé., N° de série déjà relevé., d: Numéros de série / Scannez ou saisissez le numéro … | 409 POST interventions/4/ajouter-serial/ | `PT3-08-Relevé-saisi-en-double.png` |
| Ma journée puis Continuer | u: /ma-journee/sur-le-toit/4, d: , a: , t: 3 sur 5 aujourd'hui / Arrivée / 08:12 / Arrivée déclarée, sans position / Sécurité / 12 sur 12 / EPI portés et 11 autres / 3 / Pose et photos / En … | POST positions-techniciens/ping/ 201 | `PT4-01-Ma-journée-puis-Continuer.png` |
| Aller à Fin de journée | u: /ma-journee/fin-de-journee/4, d: , a: , t: Aujourd'hui / rempli par l'appli / 96 / panneaux posés / 9 / photos / 13 h 57 / sur site / Check-list : 6 sur 11 · 6 cochés aujourd'hui / Au tot… | aucune erreur | `PT4-02-Aller-à-Fin-de-journée.png` |
| Choisir trois photos | av: Photo Structure de fixation posée, pas choisie=false, Photo, pas choisie=false, Photo, pas choisie=false, Photo, pas choisie=false, Photo, pas choisie=false, ap: Photo Structure de fixat… | POST interventions/4/photos-client/ 200 ; POST interventions/4/photos-client/ 200 ; POST interventions/4/photos-client/ 200 | `PT4-03-Choisir-trois-photos.png` |
| Un mot pour demain | u: /ma-journee/fin-de-journee/4, d: , a: , t: Aujourd'hui / rempli par l'appli / 96 / panneaux posés / 9 / photos / 13 h 57 / sur site / Check-list : 6 sur 11 · 6 cochés aujourd'hui / Au tot… | aucune erreur | `PT4-04-Un-mot-pour-demain.png` |
| Terminer la journée | u: /ma-journee/fin-de-journee/4, d: Terminer la journée ? / Votre retour au dépôt est noté et votre position n’est plus relevée. Le mot pour demain part avec ; sans réseau, il partira tout s… | aucune erreur | `PT4-05-Terminer-la-journée.png` |
| Répondre au dialogue | u: /ma-journee/fin-de-journee/4, d: , a: , t: Aujourd'hui / rempli par l'appli / 96 / panneaux posés / 9 / photos / 13 h 57 / sur site / Check-list : 6 sur 11 · 6 cochés aujourd'hui / Au tot… | POST chantiers/73/noter/ 201 ; POST interventions/4/retour/ 200 | `PT4-06-Répondre-au-dialogue.png` |
| Écran de fin, page entière | u: /ma-journee/fin-de-journee/4, d: , a: , t: Aujourd'hui / rempli par l'appli / 96 / panneaux posés / 9 / photos / 13 h 57 / sur site / Check-list : 6 sur 11 · 6 cochés aujourd'hui / Au tot… | aucune erreur | `PT4-07-Écran-de-fin-page-entière.png` |
| Ma journée après | u: /ma-journee, d: , a: , t: Bonjour Hamza / Données gardées de 09:30 / , jeudi 24 décembre / Tout est envoyé / Usine Atlas Plast / : journée terminée / Prochaine intervention / Omar Tazi / … | aucune erreur | `PT4-08-Ma-journée-après.png` |
| Sur le toit après | u: /ma-journee/sur-le-toit/4, d: , a: , t: Journée terminée / Arrivée / 08:12 / Arrivée déclarée, sans position / Sécurité / 12 sur 12 / EPI portés et 11 autres / 3 / Pose et photos / 0 sur … | aucune erreur | `PT4-09-Sur-le-toit-après.png` |
| Fin de journée rouverte | u: /ma-journee/fin-de-journee/4, d: , a: , t: Aujourd'hui / rempli par l'appli / 96 / panneaux posés / 9 / photos / 13 h 57 / sur site / Check-list : 6 sur 11 · 6 cochés aujourd'hui / Au tot… | aucune erreur | `PT4-10-Fin-de-journée-rouverte.png` |
| Fin de journée : compte de photos, puis Voir les 2 autres | t: Aujourd'hui / rempli par l'appli / 96 / panneaux posés / 9 / photos / 13 h 57 / sur site / Check-list : 6 sur 11 · 6 cochés aujourd'hui / Au total : 97 sur 222 , vignettes: 5, apres: 7 | aucune erreur | `PT5-01-Fin-de-journée-compte-de-photos-puis-Voir-les-2-au.png` |
| Réponses servies : photos de la journée | s: 200, photos_obligatoires_manquantes: 6 | aucune erreur | trace PT5.json |
| Ma journée : pastille d’envoi | t: Bonjour Hamza / Jeudi 24 décembre / Tout est envoyé / Usine Atlas Plast / : journée terminée / Prochaine intervention / Omar Tazi / Casablanca · pose / Check-list du jour / 0 / 8 / Itinér… | aucune erreur | `PT5-03-Ma-journée-pastille-d-envoi.png` |
| Neuf photos au compteur, sept à la galerie : les pièces de l’intervention | pieces: 200, 9, 155, t12-droits.jpg, image/jpeg, 2026-12-24T21:51, 154, t12-neutre.wav, audio/wav, 2026-12-24T21:45, 153, t12-droits.wav, audio/wav, 2026-12-24T21:45, 150, semis-l5-6.png, im… | aucune erreur | `PT6-01-Neuf-photos-au-compteur-sept-à-la-galerie-les-pièc.png` |
| Photos de l intervention 4 | Pose — CHT-202612-0006 / Détail / Préparation / 0% / Trajet / Sécurité / Fiche / Photos / 6 / N° série / Consommé / Mémos / Réserves / Signature / Outils / Voir aussi les photos du chantier … | aucune erreur | `P5c-01-Photos-de-l-intervention-4.png` |
| Relire les photos pour le client | t12-droits.jpg, semis-l5-6.png, semis-l5-5.png, semis-l5-4.png, semis-l5-3.png, semis-l5-2.png, semis-l5-1.png | aucune erreur | `P5c-02-Relire-les-photos-pour-le-client.png` |
| Aujourdhui après la fin de journée | Sur le terrain aujourd'hui / H / Hamza Chef / Omar Tazi — Casablanca · pose, jour 1 sur 1 / Pas encore en route / 8 points à faire / H / Équipe Hamza · 3 poseurs / Usine Atlas Plast — Mohamm… | aucune erreur | `P5c-03-Aujourdhui-après-la-fin-de-journée.png` |
| Fiche 73 après la fin de journée | n: Chantiers / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / 15 chantiers en cours /… | aucune erreur | `P5c-04-Fiche-73-après-la-fin-de-journée.png` |

## Gestes en plus : photos relues par le bureau, indisponibilité

Équipe Karim indisponible le 13 janvier : saisie, hachurée, retirée. Photos : une acceptée, message « Prévenir » lu et non envoyé, page publique, puis les trois retirées (« 0 visible par le client »). Le « Retirer » sans effet de `S3` vient de mon script, qui visait mal le bouton ; le retrait est dans `S5`.

| Geste | Ce que l'écran a répondu (extrait de la trace) | Serveur | Capture |
|---|---|---|---|
| Fiche 73 bureau | b: Tous 15, En retard 1, Matériel manquant 1, Prêts à poser 2, Mes chantiers, Par étape, Liste, Carte, Villa Opposée — test Rabat Résidentiel CHT-202612-0014 à surveiller : , Boulangerie Nou… | aucune erreur | `S1-01-Fiche-73-bureau.png` |
| Ouvrir Photos | t: 15 chantiers en cours / Tous / 15 / En retard / 1 / Matériel manquant / 1 / Prêts à poser / 2 / Mes chantiers / Par étape / Liste / Carte / Signé / 4 / 94 320 DH à encaisser / Villa Oppos… | aucune erreur | `S1-02-Ouvrir-Photos.png` |
| Planning Indisponibilité | u: /planification, d: t: Équipe indisponible / Congé, formation, véhicule au garage : la grille hachure ces jours et les propositions de créneau les évitent. / Équipe / Choisir l’équipe / Éq… | aucune erreur | `S1-03-Planning-Indisponibilité.png` |
| Saisir indisponibilité | Planning / Jeudi 24 décembre / Ctrl K / Tout est à jour · 10:30 / Autres vues / Aujourd'hui / Chantiers / Planning / Matériel / 1 / chantier avec un manque / Parc posé / Plus / Planning / Se | POST equipes/3/indisponibilites/ 201 | `S2-01-Saisir-indisponibilité.png` |
| Semaine du 11 janvier | t: Planning / Semaine du 11 janvier / lun. 11 au sam. 16 · 3 équipes / Indisponibilité / Semaine / Mois / Carte / Équipe Karim indisponible. / Masquer / Équipes / Lun. / 11 / Mar. / 12 / Mer… | aucune erreur | `S2-02-Semaine-du-11-janvier.png` |
| Ouvrir la case hachurée | n: 1, d:  | aucune erreur | `S2-03-Ouvrir-la-case-hachurée.png` |
| Retirer indisponibilité | d: t: Retirer l’indisponibilité / Rejeu final 2 : essai · Équipe Karim, le mercredi 13 janvier. L’équipe redevient disponible ces jours-là. / Annuler / Retirer, btn: Annuler, Retirer, a: , r… | POST equipes/3/indisponibilites/retirer/ 204 | `S3-01-Retirer-indisponibilité.png` |
| Photos à relire |  / Terminer la pose / À faire sur place, par l’équipe de pose. / Le fil du chantier / Matériel / 6 / 6 / Photos / 3 / Documents / 0 / Plan de pose / Tout le détail / Noter / Photos pour le c… | aucune erreur | `S3-02-Photos-à-relire.png` |
| Accepter la première | d: t: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Éq… | POST chantiers/73/photos-client/3/relire/ 200 | `S3-03-Accepter-la-première.png` |
| Ce que voit le client | d: t: Chantier — CHT-202612-0006 / Usine Atlas Plast — Mohammedia / CHT-202612-0006 · Industriel / Commercial · 216 panneaux · 120 kWc · 6 onduleurs / tout va bien : / Pose jour 2 sur 4 · Éq… | 404 GET public/inst…/photo-client/s5Di…/ | `S3-04-Ce-que-voit-le-client.png` |
| Retirer mes photos | v: 0, a: p: / Terminer la pose / À faire sur place, par l’équipe de pose. / Le fil du chantier / Matériel / 6 / 6 / Photos / 3 / Documents / 0 / Plan de pose / Tout le détail / Noter / Photo… | aucune erreur | `S3-05-Retirer-mes-photos.png` |
| Prévenir le client sans envoyer | tag: BUTTON , all: T12 : On a donné 300 au gardiennIl manque 1 800n78k à encaissernVendu à 81 000nretenue de 4 500 DHnPrendre 1 clénRécupérer 1 échellenReste 150 mlnFacture de 2025nPose du 2… | aucune erreur | `S5-01-Prévenir-le-client-sans-envoyer.png` |
| Page publique 73 | h: , t: TAQINOR DÉMO / Votre installation solaire / Bonjour, / Votre pose est en cours / Aujourd'hui, jour 2 sur 4. / Pose commencée mercredi 23 décembre. / Votre équipe revient vendredi 25 … | aucune erreur | `S5-02-Page-publique-73.png` |
| Fermer sans prévenir | fiche ouverte devant la liste : voir la capture | aucune erreur | `S5-03-Fermer-sans-prévenir.png` |
| Retirer photo 1 | n: 3, nom: Retirer : Photo du 24 déc. choisie par Hamza Chef, t: null, reste: 2 | POST chantiers/73/photos-client/3/relire/ 200 | `S5-04-Retirer-photo-1.png` |
| Retirer photo 2 | n: 2, nom: Retirer : Photo du 24 déc. choisie par Hamza Chef, t: null, reste: 1 | POST chantiers/73/photos-client/2/relire/ 200 | `S5-05-Retirer-photo-2.png` |
| Retirer photo 3 | n: 1, nom: Retirer : Photo du 24 déc. choisie par Hamza Chef, t: null, reste: 0 | POST chantiers/73/photos-client/1/relire/ 200 | `S5-06-Retirer-photo-3.png` |

## Tâches du lot 3

Seulement ce que ce rejeu a vu.

| Tâche | Constat | Preuve |
|---|---|---|
| ACHT1500 passe-outre du Directeur | PASS | P7 |
| ACHT1503 noms à la place des identifiants | PASS sur les écrans vus | P3, fil de 73 |
| ACHT1505 lignes de stock regroupées au fil | PASS, compte à vérifier | fil de 69 |
| ACHT1510 prochaine échéance, dates d'étapes | PASS en partie (dépensé non contrôlé) | P1b |
| ACHT1512 phrase d'état utile par carte | PASS, hors RF-3 | P3 |
| ACHT1518 « jour N sur M » | PASS | P3, terrain |
| ACHT1519 page publique, date et étapes justes | PASS | P5 |
| ACHT1520 « Dernières nouvelles » | PASS sur la page ; ligne des garanties non vue | S5 |
| ACHT1521 après « Terminer la journée » | PASS | PT4, P5c |
| ACHT1527 charge de la semaine, conflit nommé | PASS | P3 |
| ACHT1530 « À encaisser » | PASS sur les écrans vus ; tranches non recomptées | P3 |
| ACHT1900 indisponibilités | PASS | S2, S3 |
| ACHT1902 confirmation de la date de pose | PASS côté bureau ; bouton du client vu, non pressé | CONF, RES |
| ACHT1903 trois photos pour le client | choix, relecture et page publique bons ; aperçu du bureau cassé (RF-1, connu) | PT4, S3, S5 |
| ACHT1904 client sans nouvelle | PASS (9 jours) | P3 |
| ACHT1901 météo, ACHT1511 carte | NON JOUABLE : positions des chantiers non renseignées | P1, P3 |
| ACHT1428, 1532, 1508 PV et signature | NON JOUABLE : signature interdite dans ce rejeu | |
| ACHT1528 retirer une réserve | NON JOUÉ par moi (retrait de l'autre relecteur vu au fil de 75, avec son motif) | RES |
| ACHT1529 et droits | joué à part | |
| Fidélité à la maquette (1341, 1342, 1400 à 1408) | NON JUGÉE ici | |
| Toutes les autres lignes de `TACHES.md` | NON CONTRÔLÉES une à une | |

## Non joué, et pourquoi

- Signature du client, PV, contrat, quitus, pack de remise, émission du bon de livraison : actes, interdits ici.
- Envoi réel d'un message WhatsApp : interdit ; message et lien lus seulement.
- « Confirmer cette date » et « Proposer une autre date » pressés par le client sur sa page : la date de 69 a été confirmée côté bureau.
- Prise d'une photo réelle, coupure de réseau et mode hors ligne.
- Météo et carte : positions des chantiers non renseignées dans la base.

## Écritures laissées sur l'instrument

- 69 : date de pose confirmée par téléphone. Elle reste : je n'ai vu aucun moyen de revenir en arrière.
- 73 : note du Directeur ; 12 consignes cochées et signature des consignes de sécurité (intervention 4) ; n° de série `REJEU-FINAL2-0001` ; mot pour demain ; retour 22:09, journée terminée ; positions GPS de test ; « Nettoyage du site » coché puis décoché ; trois photos choisies, une acceptée, puis les trois retirées.
- 74 : lien de suivi créé (intervention 7). 75 : une réserve ajoutée puis levée.
- 78 : passe-outre puis retour à Signé ; les lignes restent au fil.
- Équipe Karim : indisponibilité du 13 janvier saisie puis retirée.
- Aucun message envoyé, aucun acte client signé ni émis, aucun chantier supprimé, aucun fichier du produit modifié.
