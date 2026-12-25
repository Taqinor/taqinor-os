# Rejeu 1 du lot 4 : P1 à P7, cinq profils, six points

Date du semis : 25/12/2026. Pile `chl5`, écran 5261, serveur 8051. Commit servi : 42a4922390, repris de `COMMUN.md` (non revérifié).
Horloge du navigateur figée à 10:30 ; celle du serveur est réelle (environ 05:00). Les heures écrites par le serveur pendant le rejeu (« 05:01 ») viennent de l'instrument, pas du produit.

## Parcours

| Parcours | Verdict | Preuve |
|---|---|---|
| P1 Directeur, liste et fiche | PASS | Filtres, recherche (nom, référence, numéro de série), trois vues, sept onglets, note gardée après rechargement, aperçu client sans prix. Aucun 4xx ni erreur de console. `P1.json`, `P1b.json`, `P1c.json` |
| P2 Droits des cinq profils | PASS, une réserve mineure | Voir le tableau suivant. Le bouton du pack de remise ne donne plus de 403. |
| P3 Mêmes chiffres partout | PASS | Prêts à poser 1, matériel manquant 1, conflits Hamza, Atlas « jour 2 sur 4 » et 96/222, Omar Chraibi 8 jours : identiques sur Aujourd'hui, Liste, Planning et fiches. `P3-textes.json` |
| P4 Journée du technicien | FAIL, une seule raison | Tous les gestes passent, « Terminer la journée » compris, sans 4xx ni erreur de console. Mais Interventions dit encore « Sur site » (défaut 1). `P4.json`, `P4b.json`, `P4c.json` |
| P5 Pages publiques | PASS | Chantiers 69, 70, 73, 74, 75, 80 sans connexion : aucun prix, aucun identifiant, heure d'arrivée donnée quand elle est connue. Lien faux : message clair, un seul 404 attendu. `P5.json` |
| P6 Réception et réserves | PASS | Réserve ajoutée, levée, retrouvée après rechargement, retirée avec motif ; « Remis au client aujourd'hui » dit ce qui manque. Rien signé. `P6b.json`, `P6c.json` |
| P7 Passage d'étape | PASS | Responsable : saut refusé en clair, statut inchangé. Directeur : passe-outre avec motif accepté et tracé, puis retour à Signé. `P7-responsable.json`, `P7-directeur.json` |

P4 passerait PASS si la direction juge voulu que le statut reste « Sur site » jusqu'à « Terminée » : l'écran Fin de journée écrit « L'intervention reste ouverte ».

## Cinq profils (P2)

| Profil | Verdict | Vu |
|---|---|---|
| Responsable | PASS | Toutes les actions, montants visibles, aucun 4xx. |
| Technicien | PASS, réserve mineure | Quatre chantiers (68, 69, 70, 73), aucun montant. Contrat et quitus fermés avec la raison. BL et PV de 73 et 70 téléchargés, sans montant. Réserve : défaut 4. |
| Commercial | PASS | « 0 chantier », « Vous voyez l'état du chantier. Le détail est suivi par le bureau. » Fiches 69 et 73 : « Chantier introuvable ». Aujourd'hui, Planning, Réception : accès refusé, dit en clair. |
| Admin Ventes | PASS | 15 chantiers, montants visibles, aucun 4xx. « Les numéros de série ne sont pas ouverts à votre compte. » |
| Directeur | PASS | Toutes les actions, aucun 4xx. Seul profil qui voit le coût prévu (544 560 DH sur Atlas, « vous seul le voyez »). |

## Les six points

| Point | Verdict | Vu |
|---|---|---|
| 1. Pack de remise, Admin Ventes | OK | Bouton absent en Réception 73, Réception 75 et sur la fiche 73. Le serveur refuse ce profil (403) ; le bouton reste offert au Technicien et au Responsable, que le serveur accepte. `PT1-*.json` |
| 2. Après « Terminer la journée » | PARTIEL | Positions : corrigé. Ma journée ouverte puis rechargée : aucune position envoyée, aucun 409, aucune erreur de console (avant la fin, les envois partaient, en 201). « Sur site » a disparu de Ma journée, Sur le toit, Aujourd'hui (« Rentrée ») et de la page client. Il reste dans Interventions, liste et détail (défaut 1). |
| 3. Compte des numéros de série | OK sur trois écrans | 96 sur 222 sur la fiche 73, Ma journée et Fin de journée ; de même sur Aujourd'hui, Matériel et Réception 73. Sur le toit n'affiche aucun compte, ni avant ni après la fin : l'étape « Pose et photos » ne s'ouvre qu'après signature des consignes, que je n'ai pas signées. |
| 4. Corbeille des photos | OK | « Supprimer cette photo ? » dans l'application, aucune boîte native. « Garder » garde la photo, « Supprimer » l'efface et dit « Photo supprimée. » Seules mes photos 154 et 155 ont été effacées. `P4c-03`, `P4c-corbeille-resultat.png`, `FIN-tech.json` |
| 5. Compte rendu vu du client | OK | Interventions 3 et 12 : page, données et PDF sans matériel posé, avant et après l'ouverture de « Consommé ». Après validation de l'intervention 3, « Matériel posé » apparaît avec les quantités validées. Aucun prix. `PT5.json`, `PT5v.json` |
| 6. Montants | OK | Aucun pour le Technicien. Aucun pour le Commercial, mais il n'avait aucun chantier à lui dans ce semis. Aucun prix d'achat ni marge à l'écran, pour aucun profil. `montants.json` |

## Défauts, du plus grave au moins grave

1. **Moyen. Une journée terminée reste « Sur site » dans Interventions.**
   - Écran et profils : Interventions du chantier 73, Technicien (390×844) et Responsable.
   - Geste : Fin de journée, « Terminer la journée », confirmer, puis ouvrir Interventions.
   - Attendu : l'intervention n'est plus dite « Sur site ».
   - Vu : le détail affiche « Statut : Sur site », et la colonne « Sur site » compte 1. Au même moment, Aujourd'hui dit « Rentrée ».
   - Captures : `P4b-13-Après-la-fin-intervention-4.png`, `P4b-bureau-04-Bureau-Interventions-73.png`, `P4b-bureau-01-Bureau-Aujourd-hui.png`.
2. **Moyen. Une heure d'écart entre deux écrans pour le même instant.**
   - Technicien : la fin de journée est à 05:01 dans Sur le toit et à 06:01 dans l'historique de l'intervention. Captures `P4b-11`, `P4b-13`.
   - Responsable : « Tout est à jour » donne 09:30 sur Aujourd'hui, mais 10:30 sur Matériel, Chantiers et la fiche 73, rejoué deux fois. Captures `FIN-bureau-01`, `03`, `04`, `05`.
   - Attendu : la même heure partout.
   - Cause probable, lue dans le code sans l'éprouver : le produit applique l'heure GMT du Maroc depuis le 20/09/2026 (`heureMaroc`), mais `MaterielChantiers.jsx:509` et `InstallationsPage.jsx:50` prennent l'heure du poste. L'écart se voit donc sur un appareil dont la base de fuseaux est ancienne, comme le navigateur du banc. Non vérifié sur un appareil à jour.
3. **Mineur. Une prestation est présentée au client comme du matériel posé.**
   - Écran : compte rendu public de l'intervention 3, après validation par le Responsable.
   - Vu : « Matériel posé … Installation et mise en service 1 ». La confirmation du bureau annonce aussi cette ligne parmi les sorties du stock.
   - Attendu : seulement du matériel.
   - Capture : `PT5v-client-3-valide.png`.
4. **Mineur. Technicien, chantier 70 : réserves et réception refusées sur un chantier de sa liste.**
   - Geste : ouvrir la fiche 70 et ses documents, ou l'adresse de Réception 70.
   - Attendu : lecture comme pour le 73, ou pas d'appel.
   - Vu : 404 et erreur de console. L'écran dit que les réserves ne sont pas disponibles pour ce compte, mais Réception 70 affiche aussi « Tout est enregistré ». Déjà signalé au rejeu précédent.
   - Traces : `P2-technicien.json`, `P2-tech-actes.json`.
5. **Mineur. « Il me manque du matériel » : la demande disparaît après rechargement.**
   - Écran et profil : Ma journée, Technicien.
   - Vu : « Demande de matériel envoyée : 10 × … » s'affiche bien, puis plus rien après rechargement. Le bureau, lui, la voit dans Matériel.
   - Attendu : une trace, pour ne pas la renvoyer.
   - Captures : `P4-13`, `P4-14`. Déjà signalé au rejeu précédent.

Corrigé depuis le rejeu précédent : 409 des positions, 403 du pack de remise, pastille coupée de la page publique 74.

## Bon, à ne pas casser

- Après validation de la consommation du 24, l'intervention du 25 propose 0 partout : pas de double sortie de stock (`OBS-consomme4`).
- Fin de journée : la confirmation dit ce qui va se passer, puis l'écran dit « Tout est envoyé ».
- Page client après la fin : « Votre équipe revient samedi 26 décembre. »

## Non joué, et pourquoi

- Signatures (consignes de sécurité, client, réception, actes) : interdites. Donc ni la pose de Sur le toit au-delà de l'étape Sécurité, ni son compte de numéros de série.
- Envoi de messages au client, et émission réelle des actes : interdits.
- Vue « état seulement » d'un vrai chantier par le Commercial : aucun chantier issu de ses devis dans ce semis.
- Fond de carte : réseau extérieur absent, tuiles grises.
- Passage de l'intervention 4 à « Terminée » : six photos obligatoires manquent.
- Sans réseau : non demandé, non essayé.

## Écritures laissées

- Chantier 73 : une note du Directeur, demande d'achat 30 (« Rejeu lot 4 : serre-câbles » × 10), « Un mot pour demain » dans le fil.
- Intervention 4 : journée terminée (retour au dépôt noté), photo 153 « Chantier nettoyé », positions envoyées avant la fin.
- Intervention 3 : consommation validée, définitive (216 panneaux, 6 onduleurs, etc.).
- Interventions 3, 4 et 12 : onglet « Consommé » ouvert, lignes préremplies possiblement créées.
- Chantier 75 : réserve 4 ajoutée, levée puis retirée avec motif.
- Chantier 79 : passé à Planifié puis revenu à Signé ; lignes au fil et date de commande du matériel au 25/12/2026.
- Défait : point de check-list décoché puis recoché, numéro REJEU-LOT4-0001 ajouté puis retiré, photos 154 et 155 ajoutées puis supprimées.
