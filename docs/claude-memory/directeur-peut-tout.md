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
  suivante). Acte signé : le Directeur peut le rouvrir ; il redevient un brouillon à faire signer de nouveau,
  la version signée et sa preuve restent conservées. Une durée de garantie tapée sur le certificat est portée
  au contrat quel que soit son statut (contrat émis : réémis ; contrat signé : le rouvrir d'abord). La durée
  de pose retenue s'écrit aussi sur le chantier, pour que le SAV compte la même.
- **Factures.** Le Directeur supprime une facture à tout statut, avec ce qui en dépend (paiements, avoirs,
  notes de débit), après le dialogue qui les liste. Il peut aussi la remettre en brouillon à tout statut pour
  la corriger. Avertissement donné à Reda : une facture émise s'annule normalement par un avoir ; la supprimer
  laisse un trou dans la numérotation ou rend son numéro à la facture suivante.
- **Devis.** Accepté, refusé ou expiré : le Directeur le modifie sur place, sans V2. Il le supprime à tout
  statut tant que rien n'en dépend ; sinon le refus liste ce qui le retient.
- **Bons de commande, chantiers.** Les gels par statut (BC confirmé, chantier au-delà de « Planifié »,
  champs d'un chantier clôturé) se passent outre de la même façon.
