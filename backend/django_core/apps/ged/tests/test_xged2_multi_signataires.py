"""XGED2 — Circuit multi-signataires (séquentiel/parallèle) + relances +
expiration + annulation.

Couvre :
  * création multi-destinataires : le 1er devient le signataire « principal »
    rétrocompatible, TOUS deviennent des `SignataireDemande` ordonnés ;
  * routage séquentiel : le rang N+1 n'est notifié qu'après traitement du
    rang N ; routage parallèle : tous notifiés dès l'envoi ;
  * relances automatiques à la cadence configurée (idempotentes par appel) ;
  * expiration bascule la demande `en_attente` échue en `annule` ;
  * annulation par l'émetteur est tracée (`annule_le`/`annule_par`) et
    refusée sur une demande déjà signée/refusée ;
  * scoping société sur `SignataireDemande` et l'API.
"""
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.ged import selectors, services
from apps.ged.models import (
    Cabinet, Document, Folder, ROLE_COPIE, ROLE_SIGNATAIRE,
    ROUTAGE_PARALLELE, ROUTAGE_SEQUENTIEL, SIGNATAIRE_EN_ATTENTE,
    SIGNATAIRE_NOTIFIE, SIGNATAIRE_REFUSE, SIGNATURE_ANNULE,
    SIGNATURE_REFUSE, SIGNATURE_SIGNE,
)

User = get_user_model()


def make_company(slug, nom):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def make_user(company, username, role='admin'):
    return User.objects.create_user(
        username=username, password='x', company=company, role_legacy=role)


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class XGed2Base(TestCase):
    def setUp(self):
        self.co_a = make_company('xged2-a', 'Xged2 A')
        self.co_b = make_company('xged2-b', 'Xged2 B')
        self.admin_a = make_user(self.co_a, 'xged2-admin-a', 'admin')
        self.admin_b = make_user(self.co_b, 'xged2-admin-b', 'admin')
        self.cab_a = Cabinet.objects.create(company=self.co_a, nom='Admin')
        self.folder_a = Folder.objects.create(
            company=self.co_a, cabinet=self.cab_a, nom='Dossier A')
        self.doc_a = Document.objects.create(
            company=self.co_a, folder=self.folder_a, nom='Contrat 3 parties')

    def _destinataires(self):
        return [
            {'nom': 'Alice', 'email': 'alice@x.com', 'role': ROLE_SIGNATAIRE},
            {'nom': 'Bob', 'email': 'bob@x.com', 'role': ROLE_SIGNATAIRE},
            {'nom': 'Carla', 'email': 'carla@x.com', 'role': ROLE_COPIE},
        ]


class CreationMultiTests(XGed2Base):
    def test_creates_signataires_ordered(self):
        demande = services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(),
            company=self.co_a, created_by=self.admin_a)
        self.assertEqual(demande.signataires.count(), 3)
        self.assertEqual(demande.signataire_nom, 'Alice')
        ordres = list(demande.signataires.order_by('ordre').values_list(
            'ordre', flat=True))
        self.assertEqual(ordres, [1, 2, 3])

    def test_sequential_notifies_only_first_rank(self):
        """Séquentiel (défaut) : seul le rang 1 signataire est notifié — le
        rang 2 reste en_attente tant que le rang 1 n'a pas signé."""
        demande = services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(),
            company=self.co_a, routage=ROUTAGE_SEQUENTIEL)
        alice = demande.signataires.get(nom='Alice')
        bob = demande.signataires.get(nom='Bob')
        self.assertEqual(alice.statut, SIGNATAIRE_NOTIFIE)
        self.assertEqual(bob.statut, SIGNATAIRE_EN_ATTENTE)

    def test_parallel_notifies_all_signataires(self):
        demande = services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(),
            company=self.co_a, routage=ROUTAGE_PARALLELE)
        alice = demande.signataires.get(nom='Alice')
        bob = demande.signataires.get(nom='Bob')
        self.assertEqual(alice.statut, SIGNATAIRE_NOTIFIE)
        self.assertEqual(bob.statut, SIGNATAIRE_NOTIFIE)

    def test_copie_role_always_notified_in_parallel_of_flow(self):
        demande = services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(),
            company=self.co_a, routage=ROUTAGE_SEQUENTIEL)
        carla = demande.signataires.get(nom='Carla')
        self.assertEqual(carla.statut, SIGNATAIRE_NOTIFIE)

    def test_cross_company_document_rejected(self):
        doc_b = Document.objects.create(
            company=self.co_b,
            folder=Folder.objects.create(
                company=self.co_b,
                cabinet=Cabinet.objects.create(company=self.co_b, nom='C'),
                nom='D'),
            nom='Doc B')
        with self.assertRaises(PermissionError):
            services.creer_demande_multi_signataires(
                doc_b, destinataires=self._destinataires(), company=self.co_a)

    def test_requires_at_least_one_destinataire(self):
        with self.assertRaises(ValueError):
            services.creer_demande_multi_signataires(
                self.doc_a, destinataires=[], company=self.co_a)


class ProgressionSequentielleTests(XGed2Base):
    def setUp(self):
        super().setUp()
        self.demande = services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(),
            company=self.co_a, routage=ROUTAGE_SEQUENTIEL)

    def test_signing_rank1_notifies_rank2(self):
        alice = self.demande.signataires.get(nom='Alice')
        services.signer_signataire(
            alice, consentement=True, signature_texte='Alice A.')
        bob = self.demande.signataires.get(nom='Bob')
        self.assertEqual(bob.statut, SIGNATAIRE_NOTIFIE)

    def test_demande_globale_signe_only_when_all_signataires_signed(self):
        alice = self.demande.signataires.get(nom='Alice')
        services.signer_signataire(
            alice, consentement=True, signature_texte='Alice A.')
        self.demande.refresh_from_db()
        self.assertNotEqual(self.demande.statut, SIGNATURE_SIGNE)

        bob = self.demande.signataires.get(nom='Bob')
        services.signer_signataire(
            bob, consentement=True, signature_texte='Bob B.')
        self.demande.refresh_from_db()
        self.assertEqual(self.demande.statut, SIGNATURE_SIGNE)

    def test_signer_requires_consentement(self):
        alice = self.demande.signataires.get(nom='Alice')
        with self.assertRaises(ValueError):
            services.signer_signataire(
                alice, consentement=False, signature_texte='Alice A.')

    def test_refus_by_any_signataire_refuses_global_demande(self):
        alice = self.demande.signataires.get(nom='Alice')
        services.refuser_signataire(alice, motif='Pas d\'accord')
        self.demande.refresh_from_db()
        self.assertEqual(self.demande.statut, SIGNATURE_REFUSE)
        alice.refresh_from_db()
        self.assertEqual(alice.statut, SIGNATAIRE_REFUSE)

    def test_refuser_requires_motif(self):
        alice = self.demande.signataires.get(nom='Alice')
        with self.assertRaises(ValueError):
            services.refuser_signataire(alice, motif='')


class ExpirationAnnulationTests(XGed2Base):
    def test_expirer_demandes_echues(self):
        demande = services.demander_signature(
            self.doc_a, signataire_nom='X', signataire_email='x@x.com',
            company=self.co_a)
        demande.expires_at = timezone.now() - timezone.timedelta(days=1)
        demande.save(update_fields=['expires_at'])
        count = services.expirer_demandes_echues(self.co_a)
        self.assertEqual(count, 1)
        demande.refresh_from_db()
        self.assertEqual(demande.statut, SIGNATURE_ANNULE)

    def test_expirer_ignores_non_expired(self):
        demande = services.demander_signature(
            self.doc_a, signataire_nom='X', signataire_email='x@x.com',
            company=self.co_a)
        demande.expires_at = timezone.now() + timezone.timedelta(days=1)
        demande.save(update_fields=['expires_at'])
        count = services.expirer_demandes_echues(self.co_a)
        self.assertEqual(count, 0)

    def test_signee_pendant_l_expiration_reste_signee(self):
        """ACEL63 (C-ACEL-016) — la signature finale committée entre la
        sélection et l'écriture n'est plus écrasée en « annulée »."""
        from apps.ged.models import DemandeSignatureDocument
        echue = timezone.now() - timezone.timedelta(days=1)
        signee = services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(), company=self.co_a)
        oubliee = services.demander_signature(
            self.doc_a, signataire_nom='X', signataire_email='x@x.com',
            company=self.co_a)
        DemandeSignatureDocument.objects.filter(
            pk__in=[signee.pk, oubliee.pk]).update(expires_at=echue)
        gestionnaire = DemandeSignatureDocument.objects
        reel = gestionnaire.filter

        def course(*args, **kwargs):
            qs = reel(*args, **kwargs)
            if 'expires_at__lte' not in kwargs:
                return qs
            lues = [d for d in qs if d.pk == signee.pk]
            reel(pk=signee.pk).update(statut=SIGNATURE_SIGNE)  # signature committée
            return lues

        with mock.patch.object(gestionnaire, 'filter', side_effect=course):
            self.assertEqual(services.expirer_demandes_echues(self.co_a), 0)
        signee.refresh_from_db()
        self.assertEqual(signee.statut, SIGNATURE_SIGNE)
        self.assertIsNone(signee.annule_le)
        self.assertEqual(services.expirer_demandes_echues(self.co_a), 1)
        oubliee.refresh_from_db()
        self.assertEqual(oubliee.statut, SIGNATURE_ANNULE)
        signee.refresh_from_db()
        self.assertEqual(signee.statut, SIGNATURE_SIGNE)

    def test_annuler_demande(self):
        demande = services.demander_signature(
            self.doc_a, signataire_nom='X', signataire_email='x@x.com',
            company=self.co_a)
        demande = services.annuler_demande(demande, user=self.admin_a)
        self.assertEqual(demande.statut, SIGNATURE_ANNULE)
        self.assertIsNotNone(demande.annule_le)
        self.assertEqual(demande.annule_par_id, self.admin_a.id)

    def test_annuler_signed_raises(self):
        demande = services.demander_signature(
            self.doc_a, signataire_nom='X', signataire_email='x@x.com',
            company=self.co_a)
        services.marquer_signe(demande)
        with self.assertRaises(ValueError):
            services.annuler_demande(demande, user=self.admin_a)

    def test_annuler_idempotent(self):
        demande = services.demander_signature(
            self.doc_a, signataire_nom='X', signataire_email='x@x.com',
            company=self.co_a)
        services.annuler_demande(demande, user=self.admin_a)
        demande2 = services.annuler_demande(demande, user=self.admin_a)
        self.assertEqual(demande2.statut, SIGNATURE_ANNULE)


class RelancesTests(XGed2Base):
    def test_relance_due_after_cadence(self):
        demande = services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(),
            company=self.co_a, relance_cadence_jours=3)
        alice = demande.signataires.get(nom='Alice')
        alice.notifie_le = timezone.now() - timezone.timedelta(days=4)
        alice.save(update_fields=['notifie_le'])
        with mock.patch('apps.ged.services._send_signataire_email',
                        return_value=True) as mocked:
            relances = services.relancer_signataires_dus(self.co_a)
        self.assertEqual(len(relances), 1)
        self.assertEqual(relances[0].id, alice.id)
        mocked.assert_called_once()
        alice.refresh_from_db()
        self.assertEqual(alice.nb_relances, 1)

    def test_rappels_coupes_par_la_societe(self):
        """TP-48 — coupés : aucun rappel ; remis, ils repartent."""
        from apps.ged import tasks
        demande = services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(),
            company=self.co_a, relance_cadence_jours=3)
        alice = demande.signataires.get(nom='Alice')
        alice.notifie_le = timezone.now() - timezone.timedelta(days=4)
        alice.save(update_fields=['notifie_le'])
        from apps.parametres.models import CompanyProfile
        profil = CompanyProfile.get(company=self.co_a)
        profil.envois_client_coupes = ['document_a_signer']
        profil.save()
        with mock.patch('apps.ged.services._send_signataire_email',
                        return_value=True) as envoi:
            self.assertEqual(tasks._relancer(self.co_a), 0)
            envoi.assert_not_called()
            profil.envois_client_coupes = []
            profil.save()
            self.assertEqual(tasks._relancer(self.co_a), 1)

    def test_relance_not_due_yet(self):
        demande = services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(),
            company=self.co_a, relance_cadence_jours=7)
        alice = demande.signataires.get(nom='Alice')
        alice.notifie_le = timezone.now() - timezone.timedelta(days=1)
        alice.save(update_fields=['notifie_le'])
        relances = services.relancer_signataires_dus(self.co_a)
        self.assertEqual(len(relances), 0)

    def test_relance_no_cadence_configured_noop(self):
        services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(),
            company=self.co_a)  # pas de cadence
        relances = services.relancer_signataires_dus(self.co_a)
        self.assertEqual(len(relances), 0)

    def test_relance_idempotent_within_same_pass(self):
        demande = services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(),
            company=self.co_a, relance_cadence_jours=1)
        alice = demande.signataires.get(nom='Alice')
        alice.notifie_le = timezone.now() - timezone.timedelta(days=2)
        alice.save(update_fields=['notifie_le'])
        services.relancer_signataires_dus(self.co_a)
        # Un second passage IMMÉDIAT ne relance pas de nouveau (la dernière
        # relance vient d'être posée).
        relances2 = services.relancer_signataires_dus(self.co_a)
        self.assertEqual(len(relances2), 0)

    def test_demande_close_n_est_plus_relancee(self):
        """AMSG74 — seuls les signataires d'une demande EN ATTENTE sont
        relancés : annulée, refusée ou signée ⇒ aucune relance, compteur 0."""
        from apps.ged.models import DemandeSignatureDocument, SignataireDemande
        alices = {}
        for statut in ('en_attente', SIGNATURE_ANNULE, SIGNATURE_REFUSE,
                       SIGNATURE_SIGNE):
            doc = Document.objects.create(
                company=self.co_a, folder=self.folder_a, nom=f'Doc {statut}')
            demande = services.creer_demande_multi_signataires(
                doc, destinataires=self._destinataires(),
                company=self.co_a, relance_cadence_jours=3)
            alice = demande.signataires.get(nom='Alice')
            SignataireDemande.objects.filter(pk=alice.pk).update(
                statut=SIGNATAIRE_NOTIFIE,
                notifie_le=timezone.now() - timezone.timedelta(days=10))
            # Les gestes de clôture ne touchent que la demande (constat).
            DemandeSignatureDocument.objects.filter(pk=demande.pk).update(
                statut=statut)
            alices[statut] = alice
        with mock.patch('apps.ged.services._send_signataire_email',
                        return_value=True) as mocked:
            relances = services.relancer_signataires_dus(self.co_a)
        self.assertEqual([r.id for r in relances], [alices['en_attente'].id])
        self.assertEqual(mocked.call_count, 1)
        for statut, alice in alices.items():
            alice.refresh_from_db()
            self.assertEqual(alice.nb_relances, 1 if statut == 'en_attente' else 0)
            if statut != 'en_attente':
                self.assertIsNone(alice.derniere_relance_le)

    def test_relance_attend_la_fenetre(self):
        """AMSG73 (D-AMSG-1) — balayage de 07:45 (fenêtre des messages
        fermée, idem un dimanche) : 0 relance, l'expiration reste immédiate,
        la relance est reprise à `prochaine_ouverture` ; à l'ouverture : 1."""
        from datetime import datetime
        from zoneinfo import ZoneInfo

        from freezegun import freeze_time

        from apps.ged import tasks
        from apps.ged.models import DemandeSignatureDocument
        from apps.notifications.selectors import FenetreNotifications
        # AMSG106 — horloge figée à 07:45 : l'ouverture (+45 min) tombe le jour même
        # quelle que soit l'heure du run (rouge de 23:15 à minuit sur l'horloge réelle).
        gel = freeze_time(datetime(2027, 2, 17, 7, 45, tzinfo=ZoneInfo('Africa/Casablanca')))
        gel.start()
        self.addCleanup(gel.stop)
        demande = services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(),
            company=self.co_a, relance_cadence_jours=3)
        alice = demande.signataires.get(nom='Alice')
        alice.notifie_le = timezone.now() - timezone.timedelta(days=4)
        alice.save(update_fields=['notifie_le'])
        echue = services.creer_demande_multi_signataires(
            Document.objects.create(
                company=self.co_a, folder=self.folder_a, nom='Échue'),
            destinataires=self._destinataires(), company=self.co_a)
        DemandeSignatureDocument.objects.filter(pk=echue.pk).update(
            expires_at=timezone.now() - timezone.timedelta(days=1))
        ouverture = timezone.now() + timezone.timedelta(minutes=45)
        with mock.patch('apps.notifications.selectors.fenetre_notifications',
                        return_value=FenetreNotifications(False, ouverture)), \
                mock.patch.object(tasks.relancer_signataires_societe,
                                  'apply_async') as differee, \
                mock.patch('apps.ged.services._send_signataire_email',
                           return_value=True) as envoi:
            result = tasks.signature_relances_expiration()
        self.assertEqual(result['relances'], 0)
        envoi.assert_not_called()
        differee.assert_any_call(args=[self.co_a.pk], eta=ouverture)
        alice.refresh_from_db()
        self.assertEqual((alice.nb_relances, alice.derniere_relance_le), (0, None))
        echue.refresh_from_db()
        self.assertEqual(echue.statut, SIGNATURE_ANNULE)
        with mock.patch('apps.notifications.selectors.fenetre_notifications',
                        return_value=FenetreNotifications(True, ouverture)), \
                mock.patch('apps.ged.services._send_signataire_email',
                           return_value=True):  # AMSG106 — la reprise relit la fenêtre
            self.assertEqual(tasks.relancer_signataires_societe(self.co_a.pk), 1)
        alice.refresh_from_db()
        self.assertEqual(alice.nb_relances, 1)

    def test_ouverture_tardive_le_jour_meme_reprise_relais(self):
        """AMSG106 — ouverture à 10:00 le jour même (> 90 min après 07:45) :
        reprise relais à `min(ouverture, now + visibility_timeout − 600 s)` qui
        relit la fenêtre et se reprogramme ; à 10:00 la relance part."""
        from datetime import datetime, timedelta
        from zoneinfo import ZoneInfo

        from django.conf import settings
        from freezegun import freeze_time

        from apps.ged import tasks
        from apps.notifications.selectors import FenetreNotifications
        casa = ZoneInfo('Africa/Casablanca')  # jamais un UTC codé en dur
        delai = timedelta(
            seconds=settings.CELERY_BROKER_TRANSPORT_OPTIONS['visibility_timeout'] - 600)
        demande = services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(),
            company=self.co_a, relance_cadence_jours=3)
        alice = demande.signataires.get(nom='Alice')
        alice.notifie_le = timezone.now() - timezone.timedelta(days=4)
        alice.save(update_fields=['notifie_le'])
        matin = datetime(2027, 2, 18, 7, 45, tzinfo=casa)
        ouverture = datetime(2027, 2, 18, 10, 0, tzinfo=casa)
        with mock.patch('apps.notifications.selectors.fenetre_notifications',
                        return_value=FenetreNotifications(False, ouverture)), \
                mock.patch.object(tasks.relancer_signataires_societe,
                                  'apply_async') as differee, \
                mock.patch('apps.ged.services._send_signataire_email',
                           return_value=True) as envoi:
            with freeze_time(matin):
                self.assertEqual(tasks.signature_relances_expiration()['relances'], 0)
            differee.assert_any_call(args=[self.co_a.pk], eta=matin + delai)
            differee.reset_mock()
            with freeze_time(matin + delai):  # la reprise relit la fenêtre : encore fermée
                self.assertEqual(tasks.relancer_signataires_societe(self.co_a.pk), 0)
            differee.assert_called_once_with(args=[self.co_a.pk], eta=ouverture)
            envoi.assert_not_called()
        with mock.patch('apps.notifications.selectors.fenetre_notifications',
                        return_value=FenetreNotifications(True, ouverture)), \
                mock.patch('apps.ged.services._send_signataire_email',
                           return_value=True), freeze_time(ouverture):
            self.assertGreaterEqual(  # horloge en 2027 : les autres sont dus aussi
                tasks.relancer_signataires_societe(self.co_a.pk), 1)
        alice.refresh_from_db()
        self.assertEqual(alice.nb_relances, 1)

    def test_ouverture_lointaine_aucune_reprise_differee(self):
        """AMSG98 — fenêtre rouverte dans 2 jours (samedi → lundi) : aucun
        `apply_async` (au-delà du délai de re-livraison du broker), 0 relance,
        les demandes échues expirent quand même."""
        from apps.ged import tasks
        from apps.ged.models import DemandeSignatureDocument
        from apps.notifications.selectors import FenetreNotifications
        demande = services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(),
            company=self.co_a, relance_cadence_jours=3)
        alice = demande.signataires.get(nom='Alice')
        alice.notifie_le = timezone.now() - timezone.timedelta(days=4)
        alice.save(update_fields=['notifie_le'])
        echue = services.creer_demande_multi_signataires(
            Document.objects.create(
                company=self.co_a, folder=self.folder_a, nom='Échue'),
            destinataires=self._destinataires(), company=self.co_a)
        DemandeSignatureDocument.objects.filter(pk=echue.pk).update(
            expires_at=timezone.now() - timezone.timedelta(days=1))
        ouverture = timezone.now() + timezone.timedelta(days=2)
        with mock.patch('apps.notifications.selectors.fenetre_notifications',
                        return_value=FenetreNotifications(False, ouverture)), \
                mock.patch.object(tasks.relancer_signataires_societe,
                                  'apply_async') as differee, \
                mock.patch('apps.ged.services._send_signataire_email',
                           return_value=True) as envoi:
            result = tasks.signature_relances_expiration()
        self.assertEqual(result['relances'], 0)
        envoi.assert_not_called()
        differee.assert_not_called()
        alice.refresh_from_db()
        self.assertEqual((alice.nb_relances, alice.derniere_relance_le), (0, None))
        echue.refresh_from_db()
        self.assertEqual(echue.statut, SIGNATURE_ANNULE)


class ScopingApiTests(XGed2Base):
    def test_signataire_scoped_by_company(self):
        demande = services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(),
            company=self.co_a)
        self.assertEqual(
            selectors.signataires_for_demande(demande).count(), 3)
        resp = auth(self.admin_b).get('/api/django/ged/signataires-demande/')
        self.assertEqual(resp.status_code, 200)
        data = resp.data['results'] if isinstance(resp.data, dict) else resp.data
        self.assertEqual(len(data), 0)

    def test_creer_multi_api(self):
        resp = auth(self.admin_a).post(
            '/api/django/ged/demandes-signature/creer-multi/',
            {'document': self.doc_a.id, 'destinataires': self._destinataires()},
            format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(len(resp.data['signataires']), 3)

    def test_email_signataire_vide_publie_en_reponse_refuse_en_ecriture(self):
        # api-fuzz 24/10 : le circuit multi sert ``signataire_email: ""`` --
        # la réponse le publie (adresse OU vide) ; l'écriture reste stricte.
        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator

        from apps.ged import urls as ged_urls
        from rest_framework.exceptions import ValidationError

        from apps.ged.corps_requete import EmailSignataire
        schema = SchemaGenerator(patterns=[
            path('api/django/ged/', include(ged_urls)),
        ]).get_schema(request=None, public=True)
        champ = schema['components']['schemas'][
            'DemandeSignatureDocument']['properties']['signataire_email']
        self.assertIn({'maxLength': 0}, champ['anyOf'])
        with self.assertRaises(ValidationError):
            EmailSignataire(max_length=254).run_validation('')

    def test_annuler_api(self):
        demande = services.demander_signature(
            self.doc_a, signataire_nom='X', signataire_email='x@x.com',
            company=self.co_a)
        resp = auth(self.admin_a).post(
            f'/api/django/ged/demandes-signature/{demande.id}/annuler/',
            {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['statut'], SIGNATURE_ANNULE)

    def test_annuler_demande_deja_signee_409(self):
        """ENF11 (fuzz 01/11) : annuler une demande signée = refus d'état."""
        demande = services.demander_signature(
            self.doc_a, signataire_nom='X', signataire_email='x@x.com',
            company=self.co_a)
        type(demande).objects.filter(pk=demande.pk).update(
            statut=SIGNATURE_SIGNE)
        resp = auth(self.admin_a).post(
            f'/api/django/ged/demandes-signature/{demande.id}/annuler/')
        self.assertEqual(resp.status_code, 409, resp.data)

    def test_public_signataire_endpoint_get(self):
        demande = services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(),
            company=self.co_a)
        alice = demande.signataires.get(nom='Alice')
        resp = self.client.get(
            f'/api/django/ged/signataire/{alice.token}/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['nom'], 'Alice')

    def test_public_signataire_not_yet_turn_403(self):
        demande = services.creer_demande_multi_signataires(
            self.doc_a, destinataires=self._destinataires(),
            company=self.co_a, routage=ROUTAGE_SEQUENTIEL)
        bob = demande.signataires.get(nom='Bob')  # rang 2, pas encore notifié
        resp = self.client.post(
            f'/api/django/ged/signataire/{bob.token}/',
            {'action': 'signer', 'consentement': True,
             'signature_texte': 'Bob'}, content_type='application/json')
        self.assertEqual(resp.status_code, 403)

    def test_public_signataire_unknown_token_404(self):
        resp = self.client.get('/api/django/ged/signataire/bogus/')
        self.assertEqual(resp.status_code, 404)
