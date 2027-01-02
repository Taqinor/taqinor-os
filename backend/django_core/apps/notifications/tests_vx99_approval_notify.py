"""VX99 — étend YEVNT8 aux 2 sources restantes de l'agrégateur cross-app
``reporting/approbations.py`` qui passent par un ``save()`` ordinaire :
  - ``installations.DemandeAchat`` (soumission → managers ; décision →
    ``created_by``) ;
  - ``ged.DemandeApprobation`` (création → approbateur désigné ou managers ;
    décision → ``demandeur``).

``contrats.EtapeApprobation`` (3e source) reste [BLOCKED] : elle est créée via
``bulk_create()`` (``lancer_workflow_approbation``), qui n'émet jamais de
signal ``post_save`` — voir la docstring de tête de ``signals.py``.
"""
from django.contrib.auth import get_user_model
from django.test import TestCase

from authentication.models import Company

from .models import Notification
from .types_evenements import EventType

User = get_user_model()


def _make_company(name='Vx99Co'):
    return Company.objects.create(nom=name)


def _make_user(company, username, role_legacy='normal'):
    return User.objects.create_user(
        username=username, password='pw', company=company,
        role_legacy=role_legacy)


class DemandeAchatNotifyTests(TestCase):

    def setUp(self):
        self.company = _make_company('Vx99InstallCo')
        self.approver = _make_user(self.company, 'vx99-approver', role_legacy='admin')
        self.requester = _make_user(self.company, 'vx99-requester')

    def _make_da(self, reference='DA-VX99-1'):
        from apps.installations.models import DemandeAchat
        return DemandeAchat.objects.create(
            company=self.company, reference=reference, objet='Onduleurs',
            created_by=self.requester)

    def test_submission_notifies_managers(self):
        from apps.installations.models import DemandeAchat
        da = self._make_da()
        Notification.objects.all().delete()

        da.statut = DemandeAchat.Statut.SOUMISE
        da.save()

        notifs = Notification.objects.filter(
            recipient=self.approver, event_type=EventType.APPROVAL_REQUESTED)
        self.assertEqual(notifs.count(), 1)

    def test_montant_reserve_aux_destinataires_a_prix_achat(self):
        """ALEC13 — « Montant estimé » seulement au destinataire qui voit les
        prix d'achat : un rôle qui décide sans les voir reçoit la référence et
        l'objet sans le montant, le Directeur LIVRÉ avec."""
        from decimal import Decimal
        from unittest import mock
        from apps.installations.models import DemandeAchat
        from apps.roles.models import Role
        from apps.roles import permissions_registre as reg

        def compte(nom, perms):
            role = Role.objects.create(company=self.company, nom=nom, permissions=list(perms))
            return User.objects.create_user(
                username=f'alec13-{role.pk}', password='pw', company=self.company, role=role)
        cr = compte('Décide sans les prix', [
            *reg.COMMERCIAL_RESP_PERMISSIONS, 'approuver_demande_achat'])
        directeur = compte('Directeur', reg.DIRECTEUR_PERMISSIONS)
        da = self._make_da('DA-ALEC13')
        Notification.objects.all().delete()
        with mock.patch.object(DemandeAchat, 'montant_estime', new_callable=mock.PropertyMock,
                               return_value=Decimal('1640.00')):
            da.statut = DemandeAchat.Statut.SOUMISE
            da.save()
        corps = {n.recipient_id: n.body for n in Notification.objects.filter(
            event_type=EventType.APPROVAL_REQUESTED)}
        self.assertIn('DA-ALEC13', corps[cr.pk])
        self.assertIn('Onduleurs', corps[cr.pk])
        self.assertNotIn('Montant estimé', corps[cr.pk])
        # SEM-04 — écrit comme un montant, jamais « 1640.0000 DH ».
        self.assertIn('Montant estimé : 1 640 DH.',
                      ' '.join(corps[directeur.pk].split()))

    def test_approval_decision_notifies_requester(self):
        from apps.installations.models import DemandeAchat
        da = self._make_da('DA-VX99-2')
        da.statut = DemandeAchat.Statut.SOUMISE
        da.save()
        Notification.objects.all().delete()

        da.statut = DemandeAchat.Statut.APPROUVEE
        da.approuvee_par = self.approver
        da.save()

        notifs = Notification.objects.filter(
            recipient=self.requester, event_type=EventType.DA_DECIDEE)
        self.assertEqual(notifs.count(), 1)
        self.assertIn('approuvée', notifs.first().body)

    def test_la_decision_prise_sur_son_ecran_est_dite_une_fois(self):
        """SEM-03 — l'écran des demandes et la table disaient chacun la
        décision : une ligne, qui ouvre la demande."""
        from apps.installations.models import DemandeAchat
        from rest_framework.test import APIClient
        da = self._make_da('DA-SEM-3')
        da.statut = DemandeAchat.Statut.SOUMISE
        da.save()
        api = APIClient()
        api.force_authenticate(self.approver)
        rep = api.post(
            f'/api/django/installations/demandes-achat/{da.pk}/approuver/')
        self.assertEqual(rep.status_code, 200, rep.content)
        ligne = Notification.objects.get(recipient=self.requester)
        self.assertEqual(ligne.link, f'/chantiers/demandes-achat?da={da.pk}')
        self.assertIn('« Onduleurs » approuvée', ligne.phrase)

    def test_refusal_notifies_requester_with_motif(self):
        from apps.installations.models import DemandeAchat
        da = self._make_da('DA-VX99-3')
        da.statut = DemandeAchat.Statut.SOUMISE
        da.save()
        Notification.objects.all().delete()

        da.statut = DemandeAchat.Statut.REFUSEE
        da.motif_refus = 'Budget dépassé.'
        da.save()

        notifs = Notification.objects.filter(
            recipient=self.requester, event_type=EventType.DA_DECIDEE)
        self.assertEqual(notifs.count(), 1)
        self.assertIn('refusée', notifs.first().body)
        self.assertIn('Budget dépassé', notifs.first().body)

    def test_resave_same_statut_does_not_reemit(self):
        from apps.installations.models import DemandeAchat
        da = self._make_da('DA-VX99-4')
        da.statut = DemandeAchat.Statut.SOUMISE
        da.save()
        Notification.objects.all().delete()

        da.save()  # re-save, toujours SOUMISE
        self.assertEqual(
            Notification.objects.filter(
                event_type=EventType.APPROVAL_REQUESTED).count(), 0)


class GedDemandeApprobationNotifyTests(TestCase):

    def setUp(self):
        self.company = _make_company('Vx99GedCo')
        self.approver = _make_user(self.company, 'vx99-ged-approver', role_legacy='admin')
        self.requester = _make_user(self.company, 'vx99-ged-requester')

    def _make_doc(self):
        from apps.ged.models import Cabinet, Document, Folder
        cabinet = Cabinet.objects.create(company=self.company, nom='Admin')
        folder = Folder.objects.create(
            company=self.company, cabinet=cabinet, nom='Dossier VX99')
        return Document.objects.create(
            company=self.company, folder=folder, nom='Contrat VX99')

    def test_creation_without_approbateur_notifies_managers(self):
        from apps.ged import services
        doc = self._make_doc()
        Notification.objects.all().delete()

        services.request_review(doc, user=self.requester)

        notifs = Notification.objects.filter(
            recipient=self.approver, event_type=EventType.APPROVAL_REQUESTED)
        self.assertEqual(notifs.count(), 1)

    def test_creation_with_approbateur_notifies_only_that_approbateur(self):
        from apps.ged import services
        doc = self._make_doc()
        Notification.objects.all().delete()

        services.request_review(
            doc, user=self.requester, approbateur=self.approver)

        notifs = Notification.objects.filter(
            event_type=EventType.APPROVAL_REQUESTED)
        self.assertEqual(notifs.count(), 1)
        self.assertEqual(notifs.first().recipient_id, self.approver.pk)

    def test_decision_notifies_demandeur(self):
        from apps.ged import services
        doc = self._make_doc()
        demande = services.request_review(
            doc, user=self.requester, approbateur=self.approver)
        Notification.objects.all().delete()

        services.approve_demande(demande, user=self.approver)

        notifs = Notification.objects.filter(
            recipient=self.requester, event_type=EventType.APPROVAL_DECIDED)
        self.assertEqual(notifs.count(), 1)
        self.assertIn('approuvée', notifs.first().body)

    def test_rejection_notifies_demandeur(self):
        from apps.ged import services
        doc = self._make_doc()
        demande = services.request_review(
            doc, user=self.requester, approbateur=self.approver)
        Notification.objects.all().delete()

        services.reject_demande(
            demande, user=self.approver, commentaire='Manque signature.')

        notifs = Notification.objects.filter(
            recipient=self.requester, event_type=EventType.APPROVAL_DECIDED)
        self.assertEqual(notifs.count(), 1)
        self.assertIn('refusée', notifs.first().body)
        self.assertIn('Manque signature', notifs.first().body)
