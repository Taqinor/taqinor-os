# L5 Ventes — lot 9 (`l5-ventes/lot9-factures`) : état au 02/01/2027

Tâches du lot, construites et restantes, aucune cochée : `taches-ecrites.md`.

## Tâche pour le poste, après le merge du lot 7 : l'adresse e-mail du client sur les factures

Règle (décision du fondateur du 02/01/2027, transmise par le poste) : l'adresse est cachée aux rôles qui ne peuvent pas lire la
fiche du client et ses coordonnées ; l'entrée reste servie ; rien n'est réécrit en base ; rien ne change pour les autres rôles.

Cette branche n'a pas de règle équivalente : `apps.crm.serializers_communs.pii_masquee_pour` ne regarde que le droit sur les
coordonnées, pas celui sur la fiche. Les fonctions à appeler sont dans le lot 7
(`apps.ventes.serializers_apercu` : `adresse_client_lisible`, `note_sans_adresse`). Le correctif n'est donc PAS posé ici.

Quatre endroits rendent l'adresse, tous dans `apps/facturation/views/` :

| Endroit | Requête | Ce qui sort |
|---|---|---|
| `facture_recouvrement.py::emails` | `GET factures/<id>/emails/` | `to_email`, `from_email` d'une réponse, et le texte libre (`sujet`, `corps`, `erreur`) |
| `facture_documents.py::envoyer_email` | `POST factures/<id>/envoyer-email/` | `to_email` de la réponse |
| `facture_lot.py` (envoi groupé) | `POST factures/bulk/`, `envoyer-email` | la phrase « Email envoyé à … » |
| `paiement.py::envoyer_recu` | `POST paiements/<id>/envoyer-recu/` | `to_email` et `erreur` de la réponse |

Le schéma publié de ces réponses accepte déjà `null` pour `to_email`.

Résultats du test ci-dessous :
- **Aujourd'hui, sur cette branche** : 4 tests, 7 échecs (`AssertionError: True != False`). Fil des e-mails : « Ventes sans
  fiches clients », « Ventes, fiches sans coordonnées », « Ventes seules ». Envoi, envoi groupé et reçu : « Ventes seules ».
- **Fusion d'essai avec le lot 7 + correctif** : avec `test_lot7_email_client_par_role`, 9 tests, OK.

### Correctif (`git apply` après la fusion du lot 7)

```diff
diff --git a/backend/django_core/apps/facturation/views/facture_documents.py b/backend/django_core/apps/facturation/views/facture_documents.py
index 2cc896ad45..939a5756cc 100644
--- a/backend/django_core/apps/facturation/views/facture_documents.py
+++ b/backend/django_core/apps/facturation/views/facture_documents.py
@@ -229,6 +229,7 @@ class FactureDocumentsActionsMixin:
         est consigné sur le fil (EmailLog). Le corps/sujet/destinataire peuvent
         être surchargés dans le body de la requête."""
         from apps.ventes.email_service import send_document_email
+        from apps.ventes.serializers_apercu import adresse_client_lisible
         facture = self.get_object()
         from apps.facturation.recouvrement import facture_envoyable
         envoyable, motif_refus = facture_envoyable(facture)  # AMSG31
@@ -256,6 +257,6 @@ class FactureDocumentsActionsMixin:
                 status=status.HTTP_409_CONFLICT if refus_etat else status.HTTP_400_BAD_REQUEST)
         return Response(
             {'detail': 'Email envoyé.', 'email_log_id': log.id,
-             'to_email': log.to_email},
+             'to_email': log.to_email if adresse_client_lisible(request.user) else None},
             status=status.HTTP_202_ACCEPTED,
         )
diff --git a/backend/django_core/apps/facturation/views/facture_lot.py b/backend/django_core/apps/facturation/views/facture_lot.py
index da0c35cfda..4a74f477fd 100644
--- a/backend/django_core/apps/facturation/views/facture_lot.py
+++ b/backend/django_core/apps/facturation/views/facture_lot.py
@@ -237,6 +237,7 @@ class FactureLotActionsMixin:
                 elif action_name == 'envoyer-email':
                     from apps.ventes.email_service import send_document_email
                     from apps.ventes.models import EmailLog
+                    from apps.ventes.serializers_apercu import adresse_client_lisible
                     from apps.facturation.recouvrement import facture_envoyable
                     envoyable, motif_refus = facture_envoyable(facture)  # AMSG31
                     if not envoyable:
@@ -251,7 +252,8 @@ class FactureLotActionsMixin:
                     else:
                         results[fid_int] = {
                             'ok': True,
-                            'detail': f'Email envoyé à {log.to_email}.',
+                            'detail': (f'Email envoyé à {log.to_email}.' if adresse_client_lisible(request.user)
+                                       else 'Email envoyé au client.'),
                             'reference': facture.reference}
 
                 elif action_name == 'generer-pdf':
diff --git a/backend/django_core/apps/facturation/views/facture_recouvrement.py b/backend/django_core/apps/facturation/views/facture_recouvrement.py
index 15232f2478..95d287161b 100644
--- a/backend/django_core/apps/facturation/views/facture_recouvrement.py
+++ b/backend/django_core/apps/facturation/views/facture_recouvrement.py
@@ -183,9 +183,16 @@ class FactureRecouvrementActionsMixin:
     def emails(self, request, pk=None):
         """Fil des emails (envoyés/reçus) consignés sur cette facture (N87/N88)."""
         from apps.ventes.serializers import EmailLogSerializer
+        from apps.ventes.serializers_apercu import adresse_client_lisible, note_sans_adresse
         facture = self.get_object()
-        return Response(
-            EmailLogSerializer(facture.email_logs.all(), many=True).data)
+        fil = EmailLogSerializer(facture.email_logs.all(), many=True).data
+        if not adresse_client_lisible(request.user):
+            for entree in fil:
+                # L'adresse du client : destinataire d'un envoi, expéditeur d'une réponse.
+                entree['to_email' if entree['direction'] == 'sortant' else 'from_email'] = ''
+                for champ in ('sujet', 'corps', 'erreur'):
+                    entree[champ] = note_sans_adresse(entree[champ], facture.client)
+        return Response(fil)
 
     @extend_schema(responses=FactureActivitySerializer(many=True))
     @action(pagination_class=None, detail=True, methods=['get'], url_path='historique',
diff --git a/backend/django_core/apps/facturation/views/paiement.py b/backend/django_core/apps/facturation/views/paiement.py
index 1c1bafe341..44ce8d681d 100644
--- a/backend/django_core/apps/facturation/views/paiement.py
+++ b/backend/django_core/apps/facturation/views/paiement.py
@@ -586,6 +586,7 @@ class PaiementViewSet(OrdreTotalMixin, viewsets.ReadOnlyModelViewSet):
         d'un règlement rejeté enverrait au client la preuve écrite d'un
         paiement qu'il n'a pas fait. 409, et RIEN ne part."""
         from apps.ventes.email_service import send_recu_email
+        from apps.ventes.serializers_apercu import adresse_client_lisible, note_sans_adresse
         paiement = self.get_object()
         conflit = _refus_si_rejete(paiement)
         if conflit is not None:
@@ -596,7 +597,8 @@ class PaiementViewSet(OrdreTotalMixin, viewsets.ReadOnlyModelViewSet):
         log = send_recu_email(
             paiement, user=request.user,
             to_email=entree.validated_data.get('to_email'))
+        lisible = adresse_client_lisible(request.user)
         return Response({
-            'statut': log.statut, 'to_email': log.to_email,
-            'erreur': log.erreur,
+            'statut': log.statut, 'to_email': log.to_email if lisible else None,
+            'erreur': log.erreur if lisible else note_sans_adresse(log.erreur, paiement.facture.client),
         }, status=status.HTTP_201_CREATED)
```

### Test prêt : `backend/django_core/apps/facturation/tests/test_lot9_adresse_par_role.py`

La garde de placement des tests demande une ligne « Nouveau fichier car : » dans la tâche qui l'ajoute.

```python
"""Facture — l'adresse e-mail du client ne sort que pour un rôle qui peut lire sa fiche et ses
coordonnées : fil des e-mails, réponse de « Envoyer par email », envoi groupé. Rien n'est réécrit en base."""
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    COMMERCIAL_PERMISSIONS, DIRECTEUR_PERMISSIONS, VIEWER_PERMISSIONS)
from apps.ventes.models import EmailLog, Facture, Paiement
from authentication.models import Company

ADRESSE = 'client.secret@exemple.ma'
URL = '/api/django/ventes/factures/'
VENTES = ['ventes_voir', 'ventes_modifier']
#: (nom du rôle, droits, l'adresse est-elle lisible ?)
ROLES = (
    ('Directeur', DIRECTEUR_PERMISSIONS, True),
    ('Commercial', COMMERCIAL_PERMISSIONS, True),
    ('Lecture seule', VIEWER_PERMISSIONS, True),
    ('Ventes et fiches clients', VENTES + ['crm_voir', 'client_pii_voir'], True),
    ('SAV et fiches clients', VENTES + ['sav_voir', 'client_pii_voir'], True),
    ('Ventes sans fiches clients', VENTES + ['client_pii_voir'], False),
    ('Ventes, fiches sans coordonnées', VENTES + ['crm_voir'], False),
    ('Ventes seules', VENTES, False),
)


class AdresseClientParRoleTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Adresse facture SARL')
        self.client_facture = Client.objects.create(
            company=self.company, nom='Avec', prenom='Adresse', email=ADRESSE)
        self.facture = Facture.objects.create(
            company=self.company, client=self.client_facture, reference='FAC-MAIL-1',
            statut='emise', montant_ht=1000, montant_tva=200, montant_ttc=1200)

    def _api(self, nom, droits):
        role = Role.objects.create(company=self.company, nom=nom, permissions=list(droits))
        user = get_user_model().objects.create_user(
            username=f'mail_{role.pk}', password='x', company=self.company, role=role,
            role_legacy='responsable')
        Facture.objects.filter(pk=self.facture.pk).update(created_by=user)
        api = APIClient()
        api.force_authenticate(user)
        return api

    def _journal(self, sens, **champs):
        return EmailLog.objects.create(
            company=self.company, client=self.client_facture, facture=self.facture,
            direction=sens, sujet='Votre facture FAC-MAIL-1', corps='Bonjour', **champs)

    def test_fil_des_emails_par_role(self):
        envoye = self._journal(EmailLog.Direction.SORTANT, to_email=ADRESSE)
        refuse = self._journal(EmailLog.Direction.SORTANT, to_email=ADRESSE, statut=EmailLog.Statut.ECHEC,
                               erreur=f'550 {ADRESSE} : boîte inconnue')
        recu = self._journal(EmailLog.Direction.ENTRANT, from_email=ADRESSE)
        for nom, droits, lisible in ROLES:
            with self.subTest(role=nom):
                reponse = self._api(nom, droits).get(f'{URL}{self.facture.pk}/emails/')
                self.assertEqual(reponse.status_code, 200, reponse.content)
                # L'entrée reste servie à tous : date, sujet, statut.
                self.assertEqual({e['id'] for e in reponse.json()}, {envoye.pk, refuse.pk, recu.pk})
                self.assertEqual(ADRESSE in reponse.content.decode(), lisible)
        for ligne, champ in ((envoye, 'to_email'), (refuse, 'to_email'), (recu, 'from_email')):
            ligne.refresh_from_db()
            self.assertEqual(getattr(ligne, champ), ADRESSE)

    def test_compte_sans_role_fin_garde_l_adresse(self):
        self._journal(EmailLog.Direction.SORTANT, to_email=ADRESSE)
        api = APIClient()
        api.force_authenticate(get_user_model().objects.create_user(
            username='mail_ancien', password='x', company=self.company, role_legacy='responsable'))
        self.assertIn(ADRESSE, api.get(f'{URL}{self.facture.pk}/emails/').content.decode())

    def test_envoyer_et_envoi_groupe_ne_disent_pas_l_adresse(self):
        lot = {'ids': [self.facture.pk], 'action': 'envoyer-email'}
        for nom, droits, lisible in (ROLES[3], ROLES[-1]):
            api = self._api(nom, droits)
            for chemin, corps in ((f'{self.facture.pk}/envoyer-email/', {}), ('bulk/', lot)):
                with self.subTest(role=nom, chemin=chemin), patch(
                        'apps.ventes.email_service._document_pdf', return_value=(b'%PDF', 'f.pdf')), patch(
                        'apps.ventes.email_service._send', return_value=(True, '')) as envoi:
                    reponse = api.post(f'{URL}{chemin}', corps, format='json')
                    self.assertIn(reponse.status_code, (200, 202), reponse.content)
                    self.assertEqual(envoi.call_args.args[0], ADRESSE)
                    self.assertEqual(ADRESSE in reponse.content.decode(), lisible)

    def test_recu_envoye_par_email_ne_dit_pas_l_adresse(self):
        paiement = Paiement.objects.create(
            company=self.company, facture=self.facture, montant=100, date_paiement='2027-01-02', mode='virement')
        for nom, droits, lisible in (ROLES[3], ROLES[-1]):
            api = self._api(nom, droits)
            for envoye, erreur in ((True, ''), (False, f'550 {ADRESSE} : boîte inconnue')):
                with self.subTest(role=nom, envoye=envoye), patch(
                        'apps.ventes.email_service._send', return_value=(envoye, erreur)) as envoi:
                    reponse = api.post(f'/api/django/ventes/paiements/{paiement.pk}/envoyer-recu/', {}, format='json')
                    self.assertEqual(reponse.status_code, 201, reponse.content)
                    self.assertEqual(envoi.call_args.args[0], ADRESSE)
                    self.assertEqual(ADRESSE in reponse.content.decode(), lisible)
```

## Specs de parcours

Les specs qui cherchaient les anciens boutons passent par le menu « Plus d'actions », la fiche de la facture, l'onglet
« Annulées » et le total de l'en-tête. Chaque étape adaptée a été jouée et passe (navigateur Chromium, base de démonstration).
`asec2` P63.2 passe seulement si le numéro de rôle 72, écrit en dur dans la spec, est remplacé par un rôle qui existe.

Deux attentes plus anciennes que le produit ont été mises à jour au passage :
- `acnc` PF9.5 et PF9.6 : « Émettre » demande une confirmation sur la fiche du lead (`LigneFactureVente.jsx`, sur `main`).
- `aarg` P4.5 : le refus d'une ligne d'avoir hors des bornes répond 409, plus 400 (`facture_rectificatifs.py`, AARG38).

Étapes des mêmes fichiers qui échouent, écran des factures non en cause, NON corrigées :
- `afac` P2.3 attend 409 au second import d'un relevé ; le serveur répond 200 et saute les lignes déjà importées
  (`paiement_import.py`, AARG33). L'étape s'arrête là : son contrôle « un seul paiement » n'est pas joué.
- `aarg` P4.2 et P4.3 : l'annulation de l'avoir répond 409 « Stock insuffisant pour ressortir … » (`annulation_facture.py`).
  À décider : poser du stock dans l'essai, ou règle à revoir.
- `asup7` ASUP13 s'arrête avant l'écran (« chaîne valide avant ») : cause non lue.
- Propres à la machine de la session : Docker absent (`vnt` P2.2, `rejeux35` ADVS43 et ADVS45, `asec2` P63.8), site public non
  servi (`vnt` P2.9, P2.11, P2.12), chat public éteint (`rejeux35` ACVI13), envoi d'e-mail non opérationnel (`aarg` P8.5),
  compte `demo_commercial` absent (`aarg` P8.4), aperçu en cadre refusé par le serveur d'essai (`aerr9` AERR174).

Toutes les étapes n'ont pas été jouées : dans ces fichiers, certaines de celles que le lot n'a pas adaptées ne l'ont pas été.

## À savoir
- Un lien `?id=` ouvre la fiche latérale. Le grand formulaire d'une facture émise (conditions, commande du client, note,
  pièces jointes) s'ouvre depuis cette fiche ou le menu « … » ; « Libérer la retenue de garantie » y mène directement.
- `visual.spec` garde deux images de l'ancienne liste (`facture-list-light`, `facture-list-dark`) : à régénérer
  (jouées par `release-verify`, pas par la CI d'une PR).

## Relecture croisée du lot 7 : D1 à D10 traités
Rapport : `docs/audits/l5-ventes/lot7/relecture-croisee-lot9.md`. D3 à D6 existent aussi sur `main` tant que le lot n'y est pas.
- **D3** : `ui/datatable` ouvre sa fenêtre le temps d'imprimer (toutes les listes de plus de 100 lignes en profitent).
- **D4** : une facture sortie de l'écran (onglet, filtre, recherche) est décochée et la barre le dit ; un geste groupé ne vise
  que des lignes à l'écran.
- **D5** : l'Excel porte les lignes de l'onglet et des filtres, dans l'ordre de l'écran, avec HT, TVA, TTC, payé et reste.
- **D6** : une vue enregistrée rend sa recherche et son tri. Une vue d'avant ne les connaît pas et laisse ceux de l'écran ; la vue
  par défaut, appliquée au chargement, n'efface plus un réglage déjà à l'écran.
- **D10** : chaque écran garde son chiffre et détaille l'écart (`GET /ventes/balance-agee/ecart/`, `features/ventes/ecartBalance.js`).

### À appliquer par la session Reporting : la phrase sur la balance âgée
`BalanceAgeePage.jsx` est dans le dossier de Reporting : il n'est PAS modifié ici. Le correctif et son test sont prêts dans
`docs/audits/l5-ventes/lot9/balance-agee-ecran.patch` (`git apply` après la fusion du lot 9, dont il utilise la route et la phrase).
Essayé sur cette branche : 9 tests de la page passent, phrase vue à l'écran. Sans lui, seul l'écran des factures explique l'écart.
