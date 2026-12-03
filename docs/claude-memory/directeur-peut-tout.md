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

- Le gel reste le comportement par défaut, **Directeur compris** : sans son oui, rien n'est modifié.
- Quand un gel refuse un geste à un Directeur, le serveur marque son 409 `passe_outre: "directeur"`.
- Trois réponses diffèrent pour lui avant même son oui, voulues : une durée de garantie enregistrée sur le
  certificat alors que le contrat est émis ou signé lui est posée en question (l'équipe l'enregistre sans la
  porter au contrat) ; un champ gelé d'un chantier clôturé lui revient en 409 marqué (400 pour l'équipe) ; à la
  remise en brouillon d'une facture, un refus qu'il ne peut pas passer lui est dit en premier.
- L'écran lui montre alors un seul dialogue, partout le même : la phrase du refus, puis « Passer outre ».
- Sur son oui, la même requête repart avec l'en-tête `X-Taqinor-Passe-Outre: directeur` et le geste passe.
- Chaque passe-outre laisse une ligne au journal d'activité : « Passe-outre du directeur : … ».
- Qui est Directeur : rôle portant `journal_activite_voir` (réservé au Directeur), superuser, ou compte hérité
  sans rôle fin au palier administrateur. L'Administrateur n'est pas Directeur. L'écran, lui, ne connaît pas le
  superuser (`useEstDirecteur()` lit le rôle) : un superuser rangé sur un autre rôle passe outre côté serveur,
  mais ne voit pas les gestes offerts au Directeur.
- Deux refus marqués en même temps se posent l'un après l'autre (une seule question à l'écran).

Code : `backend/django_core/core/passe_outre.py` (seule source : `est_directeur`, `accorde`, `franchir`,
`refus`, `marquer`, `tracer`) ; `frontend/src/lib/passeOutre.js` + l'intercepteur de `frontend/src/api/axios.js`
+ `ConfirmProvider` ; `useEstDirecteur()` dans `frontend/src/hooks/useHasPermission.js`.

## Écrire une garde de gel

```python
from core import passe_outre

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
- Le module vit dans `core` (couche de fondation) parce que `apps.ventes` n'a pas le droit d'importer
  `apps.audit` (contrat `ventes-does-not-import-audit`) : il écrit au journal par `core.audit_registry`. Un test
  de `ventes` lit le journal par son libellé (`django_apps.get_model('audit', 'AuditLog')`).
- Un refus NON franchissable garde la phrase de l'équipe en tête et ajoute ce qui retient le geste : sans
  l'en-tête, la réponse d'hier ne change pour personne.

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
  lots, en-tête, étude, lignes électriques, reprise des valeurs du lead), sans V2 ; elle garde son statut, sa
  référence et son lien client. Sur un accepté : le chantier, les factures et les actes déjà émis ne changent
  pas ; le bon de commande et les tranches non facturées suivent le nouveau total ; la signature du client
  reste celle du contenu signé (le contrôle de signature dira « contenu changé », et l'exemplaire signé ne se
  produit plus s'il ne l'avait pas déjà été : le dialogue le dit). Suppression à tout statut tant que rien n'en dépend ; sinon le refus garde la phrase de
  l'équipe et ajoute, pour le seul Directeur, ce qui retient le devis (bon de commande, facture, chantier,
  autre version… : chacun se retire d'abord par son propre geste). Refusé à tous : un devis que le client a
  signé électroniquement (la signature est une preuve, aucun geste ne la supprime). Une version remplacée ou
  archivée reste de l'histoire, pour tous.
- **Bons de commande.** Un BC confirmé change de devis ou de client, et un BC se supprime (route ouverte au
  seul Directeur), tant que rien n'en dépend : livraison, facture, chantier, mouvement de stock. Sinon la
  phrase de l'équipe reste, suivie de ce qui le retient.
- **Chantiers.** Suppression au-delà de « Planifié », avec ce qui lui appartient (interventions, jalons,
  documents, livraisons…) ; le dialogue l'énumère et dit ce qui reste, détaché. Refusé à tous : du matériel
  sorti du stock pour le chantier et pas revenu (enregistrer le retour de matériel), des équipements du parc
  rattachés, des actes du dossier contractuel émis ou signés (les rouvrir d'abord). Chantier clôturé : la
  puissance installée et le client se modifient en passe-outre.

## Pas encore ouverts (candidats à une seconde vague, même règle)

Sur un devis accepté, refusé ou expiré : resynchroniser depuis le calepinage, appliquer une taille d'offre,
et l'échéancier d'un refusé ou d'un expiré (celui d'un accepté se modifie déjà). Suppression d'un ticket SAV ;
archivage d'un lead signé ; sortie de « Signé » d'un lead dont la vente a une suite réelle ; suppression d'un
client qui a des devis ; fiche produit qui a des mouvements ; suppression d'un paiement ou d'un avoir seul (ils
partent avec leur facture) ; annulation d'un BC livré ; fiche de recette verrouillée par un PV signé ;
suppression d'un devis signé électroniquement par le client.

## À savoir

- Une facture payée remise en brouillon puis réémise redevient « payée » : la notification « facture réglée »
  et l'appel sortant des intégrations partent une seconde fois.
- La ligne de journal d'un passe-outre s'écrit dans la transaction du geste (factures, chantiers, bons de
  commande, suppression d'un devis) ; pour l'édition d'un devis elle s'écrit à la réponse, seulement si le
  geste a abouti.
