# Ventes L5, lot 6 : « À faire » et le menu

Les tâches suivies sont dans les plans des propriétaires ; la liste est dans `taches-ecrites.md`. Les numéros L5V ci-dessous restent privés.

- [ ] L5V-601 Serveur, `GET ventes/a-faire/` : trois groupes en un appel (quatre depuis L5V-610). Nouveau fichier car : `backend/django_core/apps/ventes/tests/test_a_faire.py` ; le sélecteur et la vue sont des modules neufs. Exclusion : un devis dont le lead a une touche À FAIRE dans la file du CRM.
- [ ] L5V-602 Page « À faire », quatre états, gestes existants. Nouveau fichier car : `frontend/src/pages/ventes/AFairePage.test.jsx` ; l'écran est neuf, les tests des écrans remplacés partent avec eux.
- [ ] L5V-603 « Il a dit non » depuis la page : motif facultatif, les cinq plus utilisés d'abord, « Je ne sais pas » (D-VENTES-5). Testé dans le fichier de L5V-602.
- [ ] L5V-604 Menu Ventes avec « Plus », pastille, barre du téléphone. Nouveau fichier car : `frontend/src/components/layout/menuVentes.test.jsx` ; le comportement porte à la fois sur `Sidebar` et `BottomTabBar`.

## À savoir pour la fusion

- Retirés, remplacés par « À faire » (D-VENTES-1) : `VentesCockpit.jsx`, `DevisActionBoardPage.jsx` et leurs tests. Leurs adresses y mènent. `getChantiersAFacturer` n'a plus d'appelant.
- Gardé : l'endpoint `devis/action-requise/`.
- Un devis relancé quitte la page trois jours, puis y revient sans réponse. Une facture en retard y reste jusqu'au paiement. Une facture contestée ou exclue des relances n'y figure pas.
- « Voir la liste » ouvre `/ventes/a-faire?groupe=<groupe>` : la même page, ce groupe seul, toutes ses lignes (`GET ventes/a-faire/?groupe=`). Même lecture, donc même compte ; aucun filtre n'est demandé aux listes des lots 7 et 9.

## Corrections après la critique

- [ ] L5V-605 « À facturer » : un devis accepté dont RIEN n'est encore facturé. Facturé = factures ÉMISES de la vente (directes, du bon de commande, part d'une consolidée), nettes des avoirs de correction. Un brouillon, dont l'acompte créé à l'acceptation, n'est pas facturé ; la ligne le nomme. Montant = `plan_facturation(devis)` : `prix_convenu_ttc` moins `emis_net`. Dès qu'une facture est émise, la vente quitte la page : les tranches suivantes n'y figurent pas, comme avant.
- [ ] L5V-606 Relancer depuis la liste des devis : « préparée » à l'ouverture de WhatsApp, « envoyée » seulement après « Oui, envoyé ».
- [ ] L5V-607 Parties lues par le client : trois au plus, les plus lues d'abord, rien sans mesure.
- [ ] L5V-608 Retenue de garantie nommée sur la ligne : le montant est ce qui est à régler maintenant.
- [ ] L5V-609 `amsg.spec.js` : témoin positif rétabli (son devis est sur la page avec « Relancer »).

## Chantiers à facturer (décision du fondateur, 01/01/2027)

- [ ] L5V-610 Groupe « Chantiers à facturer ». Nouveau fichier car : `backend/django_core/apps/installations/selectors_a_facturer.py` ; la lecture appartient aux Chantiers et `selectors.py` dépasse 2000 lignes. Un chantier réceptionné ou clôturé, non annulé, d'un devis accepté en vigueur, dont une échéance due n'a pas sa facture ÉMISE (brouillon compris). Les mêmes chantiers que « À facturer » d'« Aujourd'hui » (testé). Montant = prix convenu moins les factures émises, comme « Devis acceptés à facturer ».
- Une vente n'a qu'une ligne : chantier terminé, elle quitte « Devis acceptés à facturer ».
- « Refusés sans motif » n'est pas repris : le motif est facultatif (D-VENTES-5).

## Corrections après la relecture à l'écran (02/01/2027)

- [ ] L5V-611 (G1) Les groupes « Devis acceptés à facturer » et « Chantiers à facturer » ne montrent que la version courante d'un devis, la seule que « Facturer » accepte. Une version acceptée puis remplacée restait servie tant que la suivante n'était pas acceptée. Les deux autres groupes : « Devis sans suite » n'avait déjà que la version courante ; une facture en retard reste due, même si son devis a été révisé.
- [ ] L5V-612 (M1) « Relancer » n'est plus proposé quand le serveur refuserait le message : numéro invalide (facture ou devis) ; pour un devis seulement : personne à ne plus contacter, lead perdu ou archivé, remise à approuver. Une facture en retard garde « Relancer » pour une personne à ne plus contacter, avec un avis (L5V-619). La ligne dit pourquoi (`relance_bloquee`, qui remplace `relancable`). Un refus ne s'affiche plus qu'une fois, pour tous les gestes WhatsApp de la page et pour « Il a dit non ».
- [ ] L5V-613 (M2) Au téléphone : la référence du document sur chaque ligne, le montant du groupe sous son titre. « Devis sans suite prévue » dit aussi son montant, à toutes les largeurs.
- (G2) « Masquer après 30 jours » ne concerne pas cette page. D-VENTES-3 : « Un brouillon de devis non touché depuis 30 jours quitte la liste par défaut. » Il s'agit des BROUILLONS de la liste des devis (lot 7). « Devis sans suite prévue » ne montre que des devis ENVOYÉS, sans limite d'âge. Rien de changé.
- Une vente en cours de révision dont RIEN n'est facturé et dont le chantier n'est pas terminé n'a pas de ligne « à facturer » : aucune de ses versions ne se facture avant l'accord sur la nouvelle. Chantier terminé : voir L5V-614.
- Onglet WhatsApp resté blanc : rejoué. Si `wa.me` répond, l'onglet y arrive. S'il ne répond jamais (réseau filtré), l'onglet reste blanc alors que nos appels ont répondu 200. Ce n'est pas un défaut de la page.

## Corrections après la relecture croisée (02/01/2027)

- [ ] L5V-614 (M2) Chantier terminé, devis en révision : la vente RESTE dans « Chantiers à facturer », au même montant, jusqu'à l'accord sur la nouvelle version, et les mêmes chantiers figurent sur « Aujourd'hui » (testé, brouillon puis envoyée puis acceptée). La ligne nomme la révision (`revision`) et propose « Ouvrir la révision » à la place de « Facturer », que le serveur refuse. Précise L5V-611.
- [ ] L5V-615 (M3) Une révision garde l'auteur de la vente (`created_by`), quel que soit celui qui révise ; l'historique dit toujours qui a révisé. Duplicata et variantes : inchangés. Les devis DÉJÀ révisés par un autre avant cette correction gardent le nom du réviseur : aucune donnée n'est réparée ici.
- [ ] L5V-616 (M5) « Facturer », onglet « Totalité » : la phrase et le montant « déjà payé » proposé sont ceux de la facture créée (le prix convenu) ; le brouillon remplacé est nommé. Avant : le reste hors brouillon.
- [ ] L5V-617 (M6) Une ligne de devis sans produit : refus 409 en clair (`ligne_sans_produit`) au lieu d'une erreur 500, aux quatre portes (`devis/facturer` en totalité, `facturer-complet`, `factures/consolider`, `bons-commande/creer-facture`), sans rien modifier. La phrase nomme la ligne et dit de facturer par montant ; ce chemin facture le total de la vente (testé). Pas de facture ligne par ligne : elle demanderait une migration ou un faux produit au catalogue.
- [ ] L5V-618 (M4) Boîte « Facturer » à 390 px : les onglets passent à la ligne, rien n'est coupé à droite.
- [ ] L5V-619 (M1) Facture en retard d'une personne à ne plus contacter : « Relancer » reste, la ligne dit « A demandé à ne plus être contacté » (`ne_plus_contacter` : fiche client opposée ou lead du devis). Le devis de la même personne reste refusé.

### Décision du fondateur sur M1 (02/01/2027, transmise par le bureau Ventes L5)

Question : « An overdue invoice of a person marked 'Ne plus contacter' can be reminded by WhatsApp from 'À faire', while a quote to the same person cannot. Should a payment reminder for an unpaid invoice be allowed to such a person? »
Réponse de Reda : « Yes, with a notice ». Un paiement dû n'est pas de la prospection : le rappel reste possible et la ligne dit que la personne a demandé à ne plus être contactée.

### Deux décisions du fondateur (02/01/2027, transmises par le bureau Ventes L5)

- ADEV622. Question : « Should it appear? » (vente en cours de révision, rien de facturé, chantier non terminé). Réponse de Reda : « No, keep it hidden (Recommended) ». Rien ne peut être facturé avant l'accord sur la nouvelle version ; la vente revient d'elle-même quand le client accepte. Rien à construire.
- ADEV624. Question : « Should the old ones be corrected too? » (anciennes révisions au nom du réviseur). Réponse de Reda : « Count them first (Recommended) ». Le bureau lance `compter_revisions_auteur.py` (lecture seule) et montre le compte ; aucune correction n'est construite avant.

### Fichiers hors du dossier de ce lot

`domain/creation_clone.py`, `domain/facturation_vente.py`, `domain/encaissements.py`, `views/bon_commande.py`, `vente/FacturerVenteDialog.jsx` : corrigés ici, car aucune autre branche `l5-ventes/*` ne les modifie (vérifié le 02/01/2027).

## Vu en passant, hors de ce lot

- L'onglet « Acceptés à facturer » du lot 7 et le rappel `devis_a_facturer` lisent `_ventes_sans_facture_active` : un acompte en brouillon y cache la vente, une consolidée émise l'y laisse.
- `docs/audits/sondes/AMSG/C-AMSG-002.py` plante (`Lead` factice sans `exemple`), donc l'étape AMSG2 s'arrête avant l'écran.
