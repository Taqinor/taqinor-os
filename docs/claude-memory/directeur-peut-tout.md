# Le directeur peut tout : passe-outre des gels par statut (03/12/2026)

## La règle (Reda, 03/12/2026)

« i have had enough of you fixing things that cannot change, for commercials that is good, but not for
director !!!!!!!! i want to be able to do everytting ! and even supress a biill. everything ! »

Déclencheur : Mme Souad, cliente signée, à qui Reda accorde 3 ans de garantie de pose. Le certificat portait
36 mois depuis le 25/11, mais le contrat était déjà émis : l'ERP n'y reportait plus rien et affichait 24 mois
en lecture seule. Corrigé en production le 03/12 (chantier CHT-202610-0001 : 36 mois, contrat réémis en
version 2).

**Un gel par statut est une règle pour l'équipe, jamais une impasse pour le Directeur.** Devis accepté, facture
émise, acte signé, chantier clôturé : l'équipe reste protégée comme avant ; le Directeur peut passer outre.

## Comment ça marche

- Le gel reste le comportement par défaut, **Directeur compris**. Rien ne change tant qu'il ne le demande pas.
- Quand un gel refuse un geste à un Directeur, le serveur marque son 409 `passe_outre: "directeur"`.
- L'écran lui montre alors un seul dialogue, partout le même : la phrase du refus, puis « Passer outre ».
- Sur son oui, la même requête repart avec l'en-tête `X-Taqinor-Passe-Outre: directeur` et le geste passe.
- Chaque passe-outre laisse une ligne au journal d'activité : « Passe-outre du directeur : … ».
- Qui est Directeur : rôle portant `journal_activite_voir` (réservé au Directeur), superuser, ou compte hérité
  sans rôle fin au palier administrateur. L'Administrateur n'est pas Directeur.

Code : `backend/django_core/apps/audit/passe_outre.py` (seule source : `est_directeur`, `accorde`, `franchir`,
`refus`, `marquer`, `tracer`) ; `frontend/src/lib/passeOutre.js` + l'intercepteur de `frontend/src/api/axios.js`
+ `ConfirmProvider` ; `useEstDirecteur()` dans `frontend/src/hooks/useHasPermission.js`.

## Écrire une garde de gel

```python
from apps.audit import passe_outre

if facture.statut != Facture.Statut.BROUILLON:
    passe_outre.franchir(
        {'detail': 'Seule une facture brouillon peut être supprimée.'},
        request=self.request, objet=facture, geste="Suppression d'une facture émise")
```

- `effet="…"` annonce au Directeur la conséquence du passe-outre (« le contrat sera réémis en version 3 »,
  « ses 2 paiements seront supprimés avec elle ») : clé `passe_outre_effet`, relue dans le dialogue après la
  phrase du refus. La phrase du refus reste celle de l'équipe.
- Une couche service sans requête reçoit de sa vue le booléen `passe_outre.accorde(request)` et appelle
  `passe_outre.tracer(objet, geste, user=user)` elle-même.
- Côté écran, pour le Directeur (`useEstDirecteur()`), ne plus masquer ni désactiver le geste gelé : la requête
  part, le dialogue commun fait le reste. Ne jamais réécrire ce dialogue dans un écran.
- Test attendu pour chaque garde ouverte : sans en-tête → toujours 409 (marqué pour le Directeur, pas pour les
  autres) ; en-tête + Directeur → passe, ligne au journal ; en-tête + non-Directeur → toujours 409.

## Ce qui ne se passe jamais outre

Ce ne sont pas des gels par statut : le cloisonnement par société, les droits de lecture, la vérité d'un
document (aucun montant ne se tape dans un acte ; un acte ne dit pas « payé » sans paiement enregistré ; pas de
quitus tant que la vente n'est pas soldée — enregistrer le paiement lève le refus), l'unicité d'un numéro
légal, le journal de stock (une erreur se corrige par un mouvement).

## Décisions par document (03/12/2026, prises en construisant, à confirmer par Reda)

- **Dossier contractuel.** Acte émis : le Directeur le modifie et il est réémis dans le même geste (version
  suivante). Acte signé : il le rouvre, le régénère ou le modifie ; l'acte redevient un brouillon à faire signer
  de nouveau, chaque version signée et sa preuve restent rangées dans l'acte (`preuve['versions_signees']`) et
  protègent toujours le chantier contre la suppression. Une durée de garantie tapée sur le certificat est portée
  au contrat quel que soit son statut (émis : réémis ; signé : rouvert, à refaire signer). La durée de pose
  retenue s'écrit aussi sur le chantier, pour que le SAV compte la même.
- **Factures.** Suppression à tout statut, avec ce qui ne vit que par elle (paiements, avoirs, notes de débit,
  avances de trop-perçu nées de ses avoirs) ; les avances du client ventilées sur elle redeviennent
  disponibles, le stock sorti pour la vente est rendu. Le dialogue annonce ce qui part et ce que devient le
  numéro : le plus haut numéro du mois est repris par la prochaine facture, tout autre laisse un trou.
  Refusé à tous, Directeur compris : un paiement porté par une remise d'encaissement (le retirer d'abord de la
  remise), un paiement du portail client, une avance de trop-perçu déjà utilisée sur une autre facture.
  Remise en brouillon : aussi une facture en retard ou payée, argent compris, et une facture déjà envoyée au
  client ; elle garde son numéro et ses paiements, son statut est recalculé à la réémission. Restent fermés :
  facture annulée (elle se rétablit en annulant son avoir), immutabilité choisie par la société, facture
  transmise à la DGI.
- **Devis.** Version en vigueur acceptée, refusée ou expirée : le Directeur la corrige sur place (lignes,
  en-tête, étude, options, échéancier, valeurs du lead), sans V2 ; elle garde son statut, sa référence et son
  lien client. Sur un accepté : le chantier, les factures et les actes déjà émis ne changent pas ; le bon de
  commande et les tranches non facturées suivent le nouveau total ; la signature du client reste celle du
  contenu signé. Suppression à tout statut tant que rien n'en dépend ; sinon le refus liste ce qui le retient
  (bon de commande, facture, chantier, signature du client, autre version…), chacun se retirant d'abord par son
  propre geste. Une version remplacée ou archivée reste de l'histoire, pour tous.
- **Bons de commande.** Un BC confirmé change de devis ou de client, et un BC se supprime (route ouverte au
  seul Directeur), tant que rien n'en dépend : livraison, facture, chantier, mouvement de stock.
- **Chantiers.** Suppression au-delà de « Planifié », avec ce qui lui appartient (interventions, jalons,
  documents, livraisons…) ; le dialogue l'énumère et dit ce qui reste, détaché. Refusé à tous : du matériel
  sorti du stock pour le chantier et pas revenu (enregistrer le retour de matériel), des équipements du parc
  rattachés, des actes du dossier contractuel émis ou signés (les rouvrir d'abord). Chantier clôturé : la
  puissance installée et le client se modifient en passe-outre.

## Pas encore ouverts (candidats à une seconde vague, même règle)

Suppression d'un ticket SAV ; archivage d'un lead signé ; sortie de « Signé » d'un lead dont la vente a une
suite réelle ; suppression d'un client qui a des devis ; fiche produit qui a des mouvements ; suppression d'un
paiement ou d'un avoir seul (ils partent avec leur facture) ; annulation d'un BC livré ; fiche de recette
verrouillée par un PV signé.
