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
  référence et son lien client. Sur un accepté : le chantier, les factures et les actes signés ne changent
  pas ; un acte émis non signé que la vente ne confirme plus redevient un brouillon (APOD80) ; le bon de commande et les tranches non facturées suivent le nouveau total ; la signature du client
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

- **Devis figé, suite (vague 2).** Sur la version en vigueur acceptée, refusée ou expirée, le Directeur peut
  aussi : réécrire la conception (enregistrer le calepinage lié, puis resynchroniser le devis depuis lui),
  appliquer une taille d'offre, et modifier l'échéancier d'un refusé ou d'un expiré. Même question, même oui
  que l'édition sur place de la vague 1 ; le dialogue ajoute que le calepinage lié est réécrit et que les lignes
  suivent la nouvelle pose. L'ouverture couvre toutes les écritures du calepinage que le verrou du devis
  refusait (pas seulement le bouton « resynchroniser »). L'atelier de conception s'ouvre au Directeur sur ce que
  le serveur lui dit (`devis_lie.conception_franchissable`), jamais sur une règle recopiée à l'écran. Si le
  calepinage est réécrit puis que la resynchronisation du devis est refusée (composition électriquement
  impossible, par exemple), le devis ne bouge pas mais la conception a changé : la ligne de journal est écrite
  quand même. Restent refusés à tous, ce ne sont pas des gels par
  statut : un devis agricole et un devis à plusieurs villas (leur conception ne se réécrit pas depuis le
  calepinage), une version remplacée ou archivée (de l'histoire), et toutes les règles d'argent de l'échéancier
  (somme des tranches, tranche déjà facturée).
  Aperçu avant « Resynchroniser le devis » (arrivé sur `main` le 04/12, pendant la vague 2) : l'aperçu d'un devis
  figé répond le même 409 que la resynchronisation, marqué pour le seul Directeur ; après son oui il se joue sans
  rien écrire et sans ligne au journal (une lecture ne se trace pas), la ligne s'écrit à la confirmation. La
  question n'est posée qu'une fois par geste : le oui donné à l'enregistrement du calepinage ou à l'aperçu est
  porté jusqu'à la confirmation, et la carte dit que le devis sera modifié sur place et restera dans son état.
  Comme pour un devis envoyé, un devis figé n'est jamais corrigé par « Enregistrer » ou « Vérifier » : après le
  oui du Directeur la conception est rangée, et l'écran renvoie à « Resynchroniser le devis », qui montre ce qui
  change avant d'écrire. Un enregistrement ou une resynchronisation qui ne change rien (réponse `inchange`) ne
  laisse aucune ligne au journal : il note ce qui a été modifié, pas la question posée. Après un aperçu périmé
  (le devis a bougé entre l'aperçu et la confirmation), le geste recommence, question comprise.
  Sur un devis accepté, refusé ou expiré, l'onduleur et la batterie désignés à l'étape Électrique ne sont pas
  appliqués (règle de l'aperçu : brouillon et envoyé seulement). Choix pris en fusionnant, à confirmer par Reda.
- **Paiements et avoirs seuls (vague 2).** Ni l'un ni l'autre ne se supprimait pour personne (405). L'équipe
  garde ce 405 ; le Directeur les supprime, s'il porte lui-même le droit d'encaisser (sinon un 403 qui nomme ce
  droit). Paiement : le dialogue dit ce que devient la facture (reste à payer, statut recalculé) ; la retenue à
  la source saisie avec lui reste sur la facture. Quittance déjà émise : elle ne correspondra plus à aucun
  paiement, et le dialogue dit ce que devient son numéro (plus haut numéro émis : une prochaine quittance le
  reprendra, deux quittances le porteront ; sinon il n'est pas réattribué). Choix pris en construisant, à
  confirmer par Reda : l'autre voie
  serait de refuser à tous la suppression d'un paiement dont la quittance a été émise. Refusé à tous : un
  paiement porté par une remise d'encaissement, encaissé au portail client, réglé par un lien de paiement ou par
  le débit d'un mandat, une avance ventilée sur une facture (annuler sa saisie), la ligne de trop-perçu née d'un
  avoir (elle part avec lui). Avoir : ses effets sont défaits par le même code que son annulation (facture
  contre-passée rétablie, trop-perçu rendu à la facture), puis il est supprimé avec ses lignes ; le dialogue dit
  ce que devient son numéro, et la note « avoir miroir » laissée sur la facture dit qu'il a été supprimé. Refusé
  à tous : un avoir dont le retour a été remis en stock (le journal de stock porte des mouvements sous son
  numéro, et ce numéro peut être repris par un autre avoir : il s'annule et reste comme pièce), une avance de
  trop-perçu déjà utilisée ou posée sur une remise, une facture contre-passée qui ne peut pas être rétablie.
  Limite connue : ce dernier refus n'est découvert qu'après le oui du Directeur (rien n'est écrit, la phrase dit
  pourquoi). La note de débit seule n'est pas ouverte (elle part avec sa facture).
- **Bon de commande livré (vague 2).** Le Directeur l'annule (livré en entier ou en partie) : le matériel sorti
  pour sa livraison est rendu au stock par un mouvement d'entrée, que le dialogue énumère ; ce qu'un retour de
  matériel du chantier a déjà rendu n'est pas rendu une seconde fois, et annuler de nouveau un bon déjà annulé
  ne rend rien et n'écrit rien. Refusé à tous : une facture vivante (l'annuler d'abord) et un chantier non annulé
  (sa réservation a été soldée par la livraison).
- **Tickets SAV (vague 2).** Un ticket ne se supprimait pour personne (405 : il se clôture ou s'annule). L'équipe
  garde ce 405 mot pour mot ; le Directeur le supprime. Le dialogue énumère ce qui part avec lui (fil d'activité,
  checklist, pièces prévues, interventions non réalisées…) et ce qui reste, détaché. Refusé à tous : une facture
  générée depuis le ticket, des pièces sorties du stock (les retirer du ticket enregistre leur retour), un prêt
  d'équipement encore chez le client, une intervention réalisée, une réclamation garantie fournisseur ou un
  retour client en entrepôt.
- **Leads (vague 2).** Archivage d'un lead signé dont la vente a une suite réelle : le Directeur l'archive, à
  l'unité comme en lot (les leads sautés du lot lui sont reposés en une question) ; rien d'autre ne change, la
  vente garde ses documents. Sortie de « Signé » d'un tel lead : reste refusée à tous. Ce n'est pas un gel par
  statut : le devis resterait accepté avec sa facture, son bon de commande ou son chantier, et revenir à
  « Signé » retomberait sur « Ce devis est déjà accepté » (le défaut retiré le 08/10). Le Directeur retire
  d'abord ce qui retient la vente (facture, bon de commande, chantier : ouverts depuis la vague 1), puis le lead
  sort de « Signé » comme pour tout le monde.
- **Clients (vague 2).** Un client qui a des devis : le Directeur le supprime avec ses devis dont rien ne dépend
  (une seule transaction, le dialogue les nomme). Refusé à tous, phrase de l'équipe en tête puis ce qui retient :
  une facture, un bon de commande, un chantier, un ticket, un contrat, un devis dont quelque chose dépend, un
  devis signé électroniquement, une version remplacée ou archivée, et un coffre-fort du client qui porte encore
  des documents (le coffre partirait avec lui et ses documents, détachés, deviendraient lisibles par tous les
  rôles : un droit de lecture ne se passe jamais outre ; les déplacer ou les supprimer d'abord).
- **Fiches de recette (vague 2).** Fiche verrouillée par un PV signé : le Directeur la corrige, y ajoute un relevé
  I-V ou la supprime (fiche pompage comprise). Le PV signé ne change pas : avant d'écrire ou de supprimer, le
  passe-outre range la version signée dans les documents si elle ne l'était pas encore, puis vérifie qu'elle y
  est bien figée et lisible (`documents.builders.pv_signe_est_fige`) ; sinon (stockage indisponible) le geste
  est refusé à tous, pour que le PV signé ne soit jamais recalculé avec les valeurs corrigées.
  Une fiche « passée » dont le PV n'est pas signé se supprime aussi en passe-outre (pour l'équipe : « une recette
  passée ne se supprime pas »).
- **Fiches produit (vague 2).** Une fiche qui a des mouvements de stock reste non supprimable pour tous : c'est
  le journal de stock. Elle s'archive.

## Ce qui reste fermé après la vague 2, et pourquoi

Rien de la liste « pas encore ouverts » de la vague 1 ne reste en attente : chaque garde a été lue, puis ouverte
ou gardée pour tous.

- Suppression d'un devis que le client a signé électroniquement : la signature est une preuve.
- Sortie de « Signé » d'un lead dont la vente a une suite réelle : le devis resterait accepté (voir « Leads »).
- Fiche produit qui a des mouvements : c'est le journal de stock ; elle s'archive.
- Note de débit seule : elle part avec sa facture.
- Devis agricole ou à plusieurs villas : conception et taille d'offre ne se réécrivent pas depuis le calepinage.
- Tout ce que la section « Ce qui ne se passe jamais outre » énumère.

## À savoir

- Une facture payée remise en brouillon puis réémise redevient « payée » : la notification « facture réglée »
  et l'appel sortant des intégrations partent une seconde fois.
- La ligne de journal d'un passe-outre s'écrit dans la transaction du geste (factures, paiements, avoirs,
  chantiers, bons de commande, tickets, leads, clients, fiches de recette, suppression d'un devis) ; pour
  l'édition d'un devis et pour sa conception (calepinage) elle s'écrit à la réponse, seulement si le geste a
  abouti, ou si le calepinage a été réécrit avant un refus de la resynchronisation — et jamais quand la réponse
  du calepinage dit `inchange` (`selectors_calepinage.tracer_passe_outre_conception`).
- Les numéros de document sont « le plus haut utilisé + 1 », sans compteur gardé : supprimer le dernier numéro
  émis le libère pour le prochain document. Tout ce qui est rangé PAR numéro (mouvements de stock d'un retour,
  quittance) devient alors ambigu : c'est pourquoi un avoir à mouvements de stock ne se supprime pour personne.
- Vague 2 : la suppression d'un ticket SAV, d'un paiement seul ou d'un avoir seul n'existe que pour le Directeur
  (405 pour l'équipe, comme hier). Le compte du fuzz est un Directeur : ces routes lui répondent un 409 publié.
  Sur les tickets, l'en-tête `Allow` de ce 405 annonce DELETE (la route est au schéma), son texte ne change pas.
- Ne jamais lire `request.user` pour composer `Allow` (`_allowed_methods`, `dispatch`) : DRF compose cet en-tête
  avant d'authentifier, hors de son `try`. Le faire changeait tout jeton refusé en 500 au lieu de 401, sur toutes
  les routes de la vue (trouvé le 04/12 par le fuzz d'API de la file de fusion, jamais par les tests de la PR).
- Un passe-outre s'accorde dans le geste qui écrit, jamais dans un code que son aperçu partage : à la fusion du
  04/12, l'accord vivait dans l'entrée commune de la resynchronisation et de son aperçu, et un aperçu aurait
  écrit une ligne au journal sans rien modifier (aucun conflit git ne le signalait). Un aperçu lève le gel sans
  trace (`apercu_conception_franchi`).
- Supprimer un paiement ne retire pas l'avoir d'écart ou d'escompte créé automatiquement avec lui (comme
  l'annulation de saisie d'hier) : cet avoir se supprime à part.
- L'annulation d'une facture qui rend du stock (ASTK262) ne tient pas compte d'un retour de matériel déjà
  enregistré par le chantier ; l'annulation d'un bon de commande livré, elle, en tient compte. À aligner.
- Supprimer un client SANS devis emporte déjà son coffre-fort et laisse ses documents hors coffre, pour toute
  l'équipe (comportement d'avant la vague 2, non modifié ici). À traiter à part.
