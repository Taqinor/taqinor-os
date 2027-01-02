# Ventes L5, lot 6 : « À faire » et le menu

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
- [ ] L5V-612 (M1) « Relancer » n'est plus proposé quand le serveur refuserait le message : numéro invalide, personne opposée, lead perdu ou archivé, remise à approuver. La ligne dit pourquoi (`relance_bloquee`, qui remplace `relancable`). Un refus ne s'affiche plus qu'une fois, pour tous les gestes WhatsApp de la page et pour « Il a dit non ».
- [ ] L5V-613 (M2) Au téléphone : la référence du document sur chaque ligne, le montant du groupe sous son titre. « Devis sans suite prévue » dit aussi son montant, à toutes les largeurs.
- (G2) « Masquer après 30 jours » ne concerne pas cette page. D-VENTES-3 : « Un brouillon de devis non touché depuis 30 jours quitte la liste par défaut. » Il s'agit des BROUILLONS de la liste des devis (lot 7). « Devis sans suite prévue » ne montre que des devis ENVOYÉS, sans limite d'âge. Rien de changé.
- Une vente dont la révision est encore en brouillon ou envoyée n'a donc pas de ligne « à facturer » : aucune de ses versions ne se facture avant l'accord sur la nouvelle.
- Onglet WhatsApp resté blanc : rejoué. Si `wa.me` répond, l'onglet y arrive. S'il ne répond jamais (réseau filtré), l'onglet reste blanc alors que nos appels ont répondu 200. Ce n'est pas un défaut de la page.

## Vu en passant, hors de ce lot

- L'onglet « Acceptés à facturer » du lot 7 et le rappel `devis_a_facturer` lisent `_ventes_sans_facture_active` : un acompte en brouillon y cache la vente, une consolidée émise l'y laisse.
- `docs/audits/sondes/AMSG/C-AMSG-002.py` plante (`Lead` factice sans `exemple`), donc l'étape AMSG2 s'arrête avant l'écran.
- `factures/consolider/` répond 500 si une ligne de devis n'a pas de produit ; `devis/<id>/facturer/` en « totalité » aussi.
