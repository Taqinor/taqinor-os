"""QJ2 — Tests des notifications vendeur speed-to-lead.

Trois événements couverts :
  (a) arrivée d'un nouveau lead via le webhook site web → notify owner ;
  (b) première ouverture du lien public de proposition → notify owner ;
  (c) acceptation e-signature → notification in-app + wa.me au créateur du devis.

Chaque test vérifie :
  - La notification in-app est créée (via notifications.services.notify).
  - Le corps contient un lien wa.me quand le numéro est présent.
  - La société est correctement scopée (multi-tenant).
  - Un owner absent est un no-op (pas d'exception).
"""
import datetime
from decimal import Decimal
from unittest import mock

from django.test import TestCase

from authentication.models import Company
from django.contrib.auth import get_user_model

from apps.crm.models import Lead
from apps.crm.leads_notifications import notify_new_lead, notify_devis_opened
from apps.notifications.models import Notification
from apps.notifications.types_evenements import EventType

User = get_user_model()


def _make_company(slug='co'):
    return Company.objects.create(nom=slug, slug=slug)


def _make_user(company, username='vendeur', role='responsable'):
    return User.objects.create_user(
        username=username, password='x',
        company=company, role_legacy=role)


def _make_lead(company, owner=None, telephone='0612345678', nom='Client Test'):
    return Lead.objects.create(
        company=company,
        nom=nom,
        telephone=telephone,
        owner=owner,
    )


# ── (a) notify_new_lead ───────────────────────────────────────────────────────

class NotifyNewLeadTests(TestCase):
    def setUp(self):
        self.company = _make_company('co-a')
        self.owner = _make_user(self.company, 'owner_a')

    def test_notification_created_for_owner(self):
        """Un nouveau lead déclenche une notification in-app pour le owner."""
        lead = _make_lead(self.company, owner=self.owner)
        notify_new_lead(lead)
        notifs = Notification.objects.filter(
            recipient=self.owner, event_type='lead_new')
        self.assertEqual(notifs.count(), 1)
        n = notifs.first()
        self.assertEqual(n.event_type, EventType.LEAD_NEW)
        self.assertIn('Client Test', n.title)

    def test_body_contains_wa_url_when_phone_present(self):
        """Le corps de la notification contient un lien wa.me quand le numéro
        est présent (speed-to-lead : répondre en un tap)."""
        lead = _make_lead(self.company, owner=self.owner, telephone='0612345678')
        notify_new_lead(lead)
        n = Notification.objects.filter(recipient=self.owner).first()
        self.assertIsNotNone(n)
        self.assertIn('wa.me', n.body)

    def test_sous_seuil_mentionne_dans_le_titre_et_le_corps(self):
        """18/08/2026 — le site transmet les leads sous le seuil de facture :
        ils sont notifiés comme les autres (jamais silencieux) mais le
        commercial le VOIT avant de décrocher."""
        lead = _make_lead(self.company, owner=self.owner)
        notify_new_lead(lead, sous_seuil=True)
        n = Notification.objects.filter(
            recipient=self.owner, event_type='lead_new').get()
        self.assertIn('(sous le seuil)', n.title)
        self.assertIn('sous le seuil', n.body)

    def test_defaut_sans_mention_de_seuil(self):
        """Le défaut (tous les autres appelants : création manuelle, imports)
        reste strictement inchangé."""
        lead = _make_lead(self.company, owner=self.owner)
        notify_new_lead(lead)
        n = Notification.objects.filter(
            recipient=self.owner, event_type='lead_new').get()
        self.assertNotIn('seuil', n.title)
        self.assertNotIn('seuil', n.body)

    def test_no_notification_without_owner(self):
        """Un lead sans owner ne lève pas d'exception et ne crée rien."""
        lead = _make_lead(self.company, owner=None)
        notify_new_lead(lead)  # must not raise
        self.assertEqual(Notification.objects.count(), 0)

    def test_company_scoped(self):
        """La notification est scopée à la société du lead (multi-tenant)."""
        lead = _make_lead(self.company, owner=self.owner)
        notify_new_lead(lead)
        n = Notification.objects.filter(recipient=self.owner).first()
        self.assertIsNotNone(n)
        self.assertEqual(n.company, self.company)

    def test_no_phone_no_wa_url(self):
        """Sans numéro de téléphone, il n'y a pas de lien wa.me dans le corps."""
        lead = _make_lead(self.company, owner=self.owner, telephone='')
        notify_new_lead(lead)
        n = Notification.objects.filter(recipient=self.owner).first()
        self.assertIsNotNone(n)
        self.assertNotIn('wa.me', n.body)

    def test_notify_failure_never_propagates(self):
        """Une erreur dans notify() ne doit jamais remonter à l'appelant."""
        lead = _make_lead(self.company, owner=self.owner)
        with mock.patch('apps.notifications.services.notify',
                        side_effect=RuntimeError('boom')):
            try:
                notify_new_lead(lead)
            except Exception as exc:
                self.fail(f'notify_new_lead a levé une exception : {exc}')


# ── (b) notify_devis_opened ───────────────────────────────────────────────────

class NotifyDevisOpenedTests(TestCase):
    def setUp(self):
        self.company = _make_company('co-b')
        self.owner = _make_user(self.company, 'owner_b')

    def test_notification_created_on_first_open(self):
        """La première ouverture du devis déclenche une notification in-app."""
        lead = _make_lead(self.company, owner=self.owner)
        notify_devis_opened('DEV-001', lead)
        notifs = Notification.objects.filter(
            recipient=self.owner, event_type='devis_opened')
        self.assertEqual(notifs.count(), 1)
        n = notifs.first()
        self.assertEqual(n.event_type, EventType.DEVIS_OPENED)
        self.assertIn('DEV-001', n.title)

    def test_body_contains_wa_url(self):
        """Le corps contient un lien wa.me vers le prospect."""
        lead = _make_lead(self.company, owner=self.owner, telephone='0655555555')
        notify_devis_opened('DEV-002', lead)
        n = Notification.objects.filter(recipient=self.owner).first()
        self.assertIsNotNone(n)
        self.assertIn('wa.me', n.body)

    def test_no_owner_is_noop(self):
        """Sans owner le call est silent."""
        lead = _make_lead(self.company, owner=None)
        notify_devis_opened('DEV-003', lead)
        self.assertEqual(Notification.objects.count(), 0)

    def test_company_scoped(self):
        """La notification est scopée à la société du lead."""
        lead = _make_lead(self.company, owner=self.owner)
        notify_devis_opened('DEV-004', lead)
        n = Notification.objects.filter(recipient=self.owner).first()
        self.assertEqual(n.company, self.company)

    def test_lead_oppose_aucun_lien_wa(self):
        """AMSG8 — nouveau lead, devis ouvert, demande de contact WhatsApp d'un
        lead « ne plus contacter » : notifications créées, AUCUN wa.me ; témoin
        inchangé ; APUB39 (11/11) : un rappel demandé ne lève plus l'opposition — toujours aucun wa.me."""
        from apps.crm.cadence_signaux import notify_client_contact_request
        oppose = _make_lead(self.company, owner=self.owner, nom='Oppose')
        Lead.objects.filter(pk=oppose.pk).update(ne_plus_contacter=True)
        oppose.refresh_from_db()
        notify_new_lead(oppose)
        notify_devis_opened('DEV-AMSG8-1', oppose)
        notify_client_contact_request('DEV-AMSG8-1', oppose, canal='whatsapp')
        corps = list(Notification.objects.filter(recipient=self.owner).values_list('body', flat=True))
        self.assertGreaterEqual(len(corps), 3)
        self.assertFalse([c for c in corps if 'wa.me' in (c or '')], corps)

        temoin = _make_lead(self.company, owner=self.owner, nom='Temoin', telephone='0655555556')
        Notification.objects.all().delete()
        notify_devis_opened('DEV-AMSG8-2', temoin)
        self.assertIn('wa.me', Notification.objects.get(recipient=self.owner).body)

        Notification.objects.all().delete()
        notify_client_contact_request('DEV-AMSG8-1', oppose, canal='rappel')
        demande = Notification.objects.get(recipient=self.owner, event_type='client_contact_request')
        self.assertNotIn('wa.me', demande.body)

    def test_parrainage_lead_oppose_sans_lien_wa(self):
        """AMSG8 — la notification de parrainage d'un devis accepté d'un lead
        opposé garde le lien « mon installation » mais perd « Envoyer en WhatsApp »."""
        from django.utils import timezone

        from apps.crm.models import Client
        from apps.parametres.models import CompanyProfile
        from apps.ventes.models import Devis
        from core.events import devis_accepted
        CompanyProfile.objects.update_or_create(company=self.company, defaults={'referral_enabled': True})
        lead = _make_lead(self.company, owner=self.owner, nom='Oppose')
        Lead.objects.filter(pk=lead.pk).update(ne_plus_contacter=True)
        client = Client.objects.create(company=self.company, nom='Oppose', email='amsg8@example.invalid')
        devis = Devis.objects.create(
            company=self.company, reference=f"DEV-{timezone.now():%Y%m}-AMSG801", client=client,
            lead=Lead.objects.get(pk=lead.pk), statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'))
        Notification.objects.all().delete()
        with self.captureOnCommitCallbacks(execute=True):
            devis_accepted.send(sender=None, devis=devis, user=None, ancien_statut='envoye')
        parrainage = [n for n in Notification.objects.all() if 'Lien de parrainage prêt' in n.title]
        self.assertEqual(len(parrainage), 1)
        self.assertNotIn('wa.me', parrainage[0].body)
        self.assertNotIn('Envoyer en WhatsApp', parrainage[0].body)


# ── (c) acceptance — _notify_seller_accepted + wa.me ─────────────────────────

class ChaineAcceptationTests(TestCase):
    """CADV112 — la passe quotidienne ``traiter_chaine_acceptation``."""

    INSTANT = datetime.datetime(2026, 11, 23, 8, 45, tzinfo=datetime.timezone.utc)

    def setUp(self):
        from apps.crm.models import Client
        from apps.ventes.models import Devis

        self.company = _make_company('co-j14')
        self.owner = _make_user(self.company, 'meryem_j14')
        self.direction = get_user_model().objects.create_user(
            username='reda_j14', password='x', company=self.company,
            role_legacy='admin')
        self.lead = Lead.objects.create(
            company=self.company, nom='Karim Tazi', owner=self.owner,
            stage='SIGNED', telephone='+212661778800')
        client = Client.objects.create(company=self.company, nom='Karim Tazi')
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-J14-0001', client=client,
            lead=self.lead, statut=Devis.Statut.ACCEPTE,
            taux_tva=Decimal('20'), date_acceptation=datetime.date(2026, 11, 9))

    def _passage(self, paye=False, emise=True):
        """``emise`` simule ``tranche_facturee`` (CADV125 : isole l'escalade
        J+14) ; ``None`` laisse la vraie lecture des factures."""
        from apps.crm.cadence_filet import traiter_chaine_acceptation
        from apps.ventes import selectors as ventes_selectors
        reel = ventes_selectors.tranche_facturee
        with mock.patch('apps.ventes.selectors.acompte_paye_pour_devis',
                        return_value=paye), mock.patch(
                'apps.ventes.selectors.tranche_facturee',
                side_effect=reel if emise is None else (lambda *_a: emise)), mock.patch(
                'apps.notifications.services.notify_many') as envoi:
            bilan = traiter_chaine_acceptation(self.INSTANT)
        return bilan, envoi

    def test_devis_accepte_sans_acompte_escalade_a_j14_une_seule_fois(self):
        """Mutant : retirer le marqueur ⇒ le second passage renvoie une 2ᵉ
        notification et échoue."""
        from apps.notifications.types_evenements import EventType

        bilan, envoi = self._passage()
        self.assertEqual(bilan['escalades'], 1)
        envoi.assert_called_once()
        destinataires, evenement = envoi.call_args.args
        self.assertIn(self.direction, destinataires)
        self.assertEqual(evenement, EventType.DEVIS_ACCEPTED)
        self.assertEqual(envoi.call_args.kwargs['title'],
                         'Acompte non reçu à J+14 — Karim Tazi')
        self.assertEqual(self.lead.activites.filter(
            body__startswith='Acompte non reçu à J+14').count(), 1)

        bilan, envoi = self._passage()
        self.assertEqual(bilan['escalades'], 0)
        envoi.assert_not_called()

    def test_acompte_paye_aucune_escalade_et_chaine_annulee(self):
        from apps.crm.cadence_filet import poser_chaine_apres_acceptation
        from apps.crm.models import RelanceEtape

        with mock.patch('apps.ventes.selectors.acompte_paye_pour_devis',
                        return_value=False):
            poser_chaine_apres_acceptation(self.devis, self.owner)
        self.assertEqual(self.lead.relance_etapes.filter(
            statut=RelanceEtape.Statut.A_FAIRE).count(), 2)

        bilan, envoi = self._passage(paye=True)
        self.assertEqual(bilan, {'escalades': 0, 'annulees': 2})
        envoi.assert_not_called()
        self.assertEqual(set(self.lead.relance_etapes.values_list('statut', 'note')),
                         {(RelanceEtape.Statut.ANNULEE, 'acompte reçu')})

    def test_avant_j14_et_vieille_vente_ne_partent_pas(self):
        from apps.ventes.models import Devis

        for jour in (datetime.date(2026, 11, 10), datetime.date(2026, 6, 1)):
            with self.subTest(acceptation=jour):
                Devis.objects.filter(pk=self.devis.pk).update(date_acceptation=jour)
                bilan, _envoi = self._passage()
                self.assertEqual(bilan['escalades'], 0)

    def test_une_autre_societe_n_est_pas_prevenue(self):
        bilan, envoi = self._passage()
        self.assertEqual(bilan['escalades'], 1)
        destinataires = envoi.call_args.args[0]
        self.assertTrue(all(u.company_id == self.company.pk for u in destinataires))

    def _alertes(self, evenement):
        """Un passage quotidien ; les appels de ``notify_many`` du type demandé."""
        _bilan, envoi = self._passage()
        return [c for c in envoi.call_args_list if c.args[1] == evenement]

    def _lead_joint_avec_brouillon(self, heures):
        from apps.crm import stages
        from apps.crm.models import Client, LeadActivity
        from apps.ventes.models import Devis

        lead = Lead.objects.create(
            company=self.company, nom='Karim Tazi', owner=self.owner,
            stage=stages.FOLLOW_UP, telephone='+212661778801')
        LeadActivity.objects.bulk_create([LeadActivity(
            company=self.company, lead=lead, user=self.owner,
            kind=LeadActivity.Kind.APPEL, outcome='joint', body='appel')])
        client = Client.objects.create(company=self.company, nom='Karim Tazi 2')
        devis = Devis.objects.create(
            company=self.company, reference='DEV-J14-0002', client=client,
            lead=lead, statut=Devis.Statut.BROUILLON, taux_tva=Decimal('20'))
        Devis.objects.filter(pk=devis.pk).update(
            date_creation=self.INSTANT - datetime.timedelta(hours=heures))
        return lead, devis

    def test_brouillon_de_plus_de_48h_sur_lead_joint_alerte_une_seule_fois(self):
        """CADV120 — mutants : retirer le marqueur ⇒ le second passage renvoie
        une 2ᵉ notification ; seuil à 24 h ⇒ le brouillon de 47 h alerte."""
        from apps.ventes.models import Devis

        lead, devis = self._lead_joint_avec_brouillon(heures=49)
        appels = self._alertes(EventType.DEVIS_NUDGE_DUE)
        self.assertEqual(len(appels), 1)
        destinataires = appels[0].args[0]
        self.assertIn(self.owner, destinataires)
        self.assertIn(self.direction, destinataires)
        self.assertEqual(appels[0].kwargs['title'], 'Devis à envoyer — Karim Tazi')
        self.assertIn('DEV-J14-0002', appels[0].kwargs['body'])
        self.assertIn('49 h', appels[0].kwargs['body'])
        self.assertEqual(lead.activites.filter(
            body='Devis brouillon à envoyer — DEV-J14-0002.').count(), 1)
        self.assertEqual(self._alertes(EventType.DEVIS_NUDGE_DUE), [])
        self.assertEqual(lead.activites.filter(
            body__startswith='Devis brouillon à envoyer').count(), 1)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.BROUILLON)

    def test_brouillon_de_47h_envoye_ou_lead_jamais_joint_sans_alerte(self):
        from apps.crm.models import LeadActivity
        from apps.ventes.models import Devis

        lead, devis = self._lead_joint_avec_brouillon(heures=47)
        self.assertEqual(self._alertes(EventType.DEVIS_NUDGE_DUE), [])
        Devis.objects.filter(pk=devis.pk).update(
            date_creation=self.INSTANT - datetime.timedelta(hours=60))
        LeadActivity.objects.filter(lead=lead).update(outcome='')
        self.assertEqual(self._alertes(EventType.DEVIS_NUDGE_DUE), [])
        LeadActivity.objects.filter(lead=lead).update(outcome='joint')
        Devis.objects.filter(pk=devis.pk).update(statut=Devis.Statut.ENVOYE)
        self.assertEqual(self._alertes(EventType.DEVIS_NUDGE_DUE), [])

    def _lead_visite_sans_retour(self, prevue=datetime.date(2026, 11, 20), statut=None):
        from apps.crm import stages
        from apps.visites.models import VisiteTerrain

        lead = Lead.objects.create(
            company=self.company, nom='Aziz Benali', owner=self.owner,
            stage=stages.FOLLOW_UP, visite_prevue_le=prevue)
        VisiteTerrain.objects.create(
            company=self.company, lead=lead, date_prevue=prevue,
            statut=statut or VisiteTerrain.Statut.BROUILLON)
        return lead

    def test_visite_sans_retour_a_3_jours_alerte_une_seule_fois(self):
        """CADV121 — mutants : retirer le marqueur ⇒ le second passage renvoie
        une 2ᵉ notification ; alerter dès 2 jours ⇒ le cas « J+2 » échoue."""
        from apps.visites.models import VisiteTerrain

        lead = self._lead_visite_sans_retour()
        appels = self._alertes(EventType.RELANCE_DUE)
        self.assertEqual(len(appels), 1)
        self.assertIn(self.owner, appels[0].args[0])
        self.assertIn(self.direction, appels[0].args[0])
        self.assertEqual(appels[0].kwargs['title'], 'Visite sans retour — Aziz Benali')
        self.assertIn('20/11/2026', appels[0].kwargs['body'])
        self.assertEqual(lead.activites.filter(
            body__startswith='Visite sans retour').count(), 1)
        self.assertEqual(self._alertes(EventType.RELANCE_DUE), [])
        lead.refresh_from_db()
        self.assertFalse(lead.visite_effectuee)
        self.assertEqual(VisiteTerrain.objects.get(lead=lead).statut,
                         VisiteTerrain.Statut.BROUILLON)

        # Re-planifiée à une autre date : une nouvelle alerte est permise.
        Lead.objects.filter(pk=lead.pk).update(
            visite_prevue_le=datetime.date(2026, 11, 19))
        self.assertEqual(len(self._alertes(EventType.RELANCE_DUE)), 1)

    def test_visite_sans_retour_silencieuse_hors_cas(self):
        from apps.visites.models import VisiteTerrain

        S = VisiteTerrain.Statut
        # J+2 : pas encore.
        self._lead_visite_sans_retour(prevue=datetime.date(2026, 11, 21))
        # Fiche close ou annulée (dont « Visite faite » en un geste : terminee).
        for statut in (S.TERMINEE, S.VALIDEE, S.ANNULEE):
            self._lead_visite_sans_retour(statut=statut)
        # Retour déjà remonté, lead perdu, archivé ou « ne plus contacter ».
        for champ in ({'visite_effectuee': True}, {'perdu': True},
                      {'is_archived': True}, {'ne_plus_contacter': True}):
            Lead.objects.filter(pk=self._lead_visite_sans_retour().pk).update(**champ)
        self.assertEqual(self._alertes(EventType.RELANCE_DUE), [])

    def _facture_acompte(self, statut):
        from apps.ventes.models import Facture

        return Facture.objects.create(
            company=self.company, reference=f'FAC-J14-{Facture.objects.count() + 1:04d}',
            devis=self.devis, client=self.devis.client, statut=statut,
            type_facture='acompte', montant_ht=Decimal('4500'),
            montant_tva=Decimal('900'), montant_ttc=Decimal('5400'))

    def _alertes_acompte(self):
        _bilan, envoi = self._passage(paye=True, emise=None)
        return [c for c in envoi.call_args_list if c.args[1] == EventType.DEVIS_ACCEPTED]

    def test_acompte_non_emis_a_7_jours_alerte_la_direction_une_seule_fois(self):
        """CADV125 — mutants : compter un brouillon comme émis ⇒ le cas « brouillon »
        échoue ; retirer la borne de 60 jours ⇒ le cas « 90 jours » échoue."""
        from apps.ventes.models import Devis, Facture

        brouillon = self._facture_acompte(Facture.Statut.BROUILLON)
        appels = self._alertes_acompte()
        self.assertEqual(len(appels), 1)
        self.assertIn(self.direction, appels[0].args[0])
        self.assertEqual(appels[0].kwargs['title'],
                         "Facture d'acompte à émettre — Karim Tazi")
        self.assertIn('DEV-J14-0001', appels[0].kwargs['body'])
        self.assertIn('09/11/2026', appels[0].kwargs['body'])
        self.assertNotIn('encaiss', appels[0].kwargs['body'].lower())
        self.assertEqual(self.lead.activites.filter(
            body__startswith="Facture d'acompte à émettre").count(), 1)
        self.assertEqual(self._alertes_acompte(), [])
        brouillon.refresh_from_db()
        self.assertEqual(brouillon.statut, Facture.Statut.BROUILLON)

        # Émise ou payée : rien (un nouveau devis neutralise le marqueur).
        for statut in (Facture.Statut.EMISE, Facture.Statut.PAYEE):
            with self.subTest(statut=statut):
                Facture.objects.filter(pk=brouillon.pk).update(statut=statut)
                self.lead.activites.all().delete()
                self.assertEqual(self._alertes_acompte(), [])
        # Facture de nouveau en brouillon ; J+6, acceptation de 90 jours, devis
        # sans lead : rien (seule la date ou le lead fait taire l'alerte).
        Facture.objects.filter(pk=brouillon.pk).update(statut=Facture.Statut.BROUILLON)
        self.lead.activites.all().delete()
        for jour in (datetime.date(2026, 11, 17), datetime.date(2026, 8, 25)):
            with self.subTest(acceptation=jour):
                Devis.objects.filter(pk=self.devis.pk).update(date_acceptation=jour)
                self.assertEqual(self._alertes_acompte(), [])
        Devis.objects.filter(pk=self.devis.pk).update(
            date_acceptation=datetime.date(2026, 11, 9), lead=None)
        self.assertEqual(self._alertes_acompte(), [])


class NotifySellerAcceptedTests(TestCase):
    """Tests pour la notification vendeur à l'acceptation (QJ2 event c).

    La fonction interne ``_notify_seller_accepted`` est testée indirectement
    via ``apps.ventes.services`` pour rester dans les limites du cross-app
    boundary (pas d'import direct des modèles Ventes ici — on crée les objets
    via la DB pour éviter d'importer ventes.models dans les tests CRM).
    On utilise des mocks pour isoler la notification."""

    def setUp(self):
        self.company = _make_company('co-c')
        self.vendeur = _make_user(self.company, 'vendeur_c')

    def test_wa_url_built_from_lead_phone(self):
        """_build_acceptance_wa_url retourne un lien wa.me si le lead a un tel."""
        from apps.ventes.domain.cycle_vie import _build_acceptance_wa_url

        # Build minimal stub objects without hitting the DB.
        lead_stub = mock.Mock()
        lead_stub.whatsapp = None
        lead_stub.telephone = '0612345678'
        lead_stub.nom = 'Ali Benali'

        devis_stub = mock.Mock()
        devis_stub.lead = lead_stub
        devis_stub.client_id = None
        devis_stub.reference = 'DEV-TEST-01'

        url = _build_acceptance_wa_url(devis=devis_stub)
        self.assertIsNotNone(url)
        self.assertIn('wa.me', url)
        self.assertIn('212', url)  # normalized Moroccan number

    def test_wa_url_none_when_no_phone(self):
        """Sans numéro, _build_acceptance_wa_url renvoie None."""
        from apps.ventes.domain.cycle_vie import _build_acceptance_wa_url

        lead_stub = mock.Mock()
        lead_stub.whatsapp = ''
        lead_stub.telephone = ''
        lead_stub.nom = ''

        devis_stub = mock.Mock()
        devis_stub.lead = lead_stub
        devis_stub.client_id = None
        devis_stub.reference = 'DEV-X'

        url = _build_acceptance_wa_url(devis=devis_stub)
        self.assertIsNone(url)

    def test_notify_seller_accepted_creates_notification(self):
        """_notify_seller_accepted crée une notification in-app pour le vendeur."""
        from apps.ventes.domain.cycle_vie import _notify_seller_accepted

        devis_stub = mock.Mock()
        devis_stub.reference = 'DEV-99'
        devis_stub.pk = 1
        devis_stub.created_by = self.vendeur
        devis_stub.company = self.company
        devis_stub.client = None
        devis_stub.client_id = None
        devis_stub.lead = None

        _notify_seller_accepted(devis=devis_stub, user=None)

        notifs = Notification.objects.filter(recipient=self.vendeur)
        self.assertEqual(notifs.count(), 1)
        n = notifs.first()
        self.assertEqual(n.event_type, EventType.DEVIS_ACCEPTED)
        self.assertIn('DEV-99', n.title)

    def test_notify_seller_accepted_uses_correct_event_type(self):
        """La notification utilise le type 'devis_accepted' (EventType valide)."""
        from apps.ventes.domain.cycle_vie import _notify_seller_accepted

        devis_stub = mock.Mock()
        devis_stub.reference = 'DEV-EV'
        devis_stub.pk = 2
        devis_stub.created_by = self.vendeur
        devis_stub.company = self.company
        devis_stub.client = None
        devis_stub.client_id = None
        devis_stub.lead = None

        _notify_seller_accepted(devis=devis_stub, user=None)

        n = Notification.objects.filter(recipient=self.vendeur).first()
        self.assertIsNotNone(n)
        self.assertIn(n.event_type, EventType.values)

    def test_self_notify_skipped(self):
        """Le créateur du devis n'est pas notifié quand il est l'acteur."""
        from apps.ventes.domain.cycle_vie import _notify_seller_accepted

        devis_stub = mock.Mock()
        devis_stub.reference = 'DEV-SELF'
        devis_stub.pk = 3
        devis_stub.created_by = self.vendeur
        devis_stub.company = self.company
        devis_stub.client = None
        devis_stub.client_id = None
        devis_stub.lead = None

        _notify_seller_accepted(devis=devis_stub, user=self.vendeur)

        self.assertEqual(Notification.objects.count(), 0)

    def test_no_created_by_is_noop(self):
        """Pas de créateur = aucune notification, aucune exception."""
        from apps.ventes.domain.cycle_vie import _notify_seller_accepted

        devis_stub = mock.Mock()
        devis_stub.reference = 'DEV-NONE'
        devis_stub.pk = 4
        devis_stub.created_by = None
        devis_stub.company = self.company
        devis_stub.lead = None

        _notify_seller_accepted(devis=devis_stub, user=None)
        self.assertEqual(Notification.objects.count(), 0)


# ── (d) historique du lead : ce que le CLIENT fait sur la page de son devis ───

class ActionsClientPageDevisDansHistoriqueTests(TestCase):
    """26/11/2026 — chaque geste du client sur la page publique du devis laisse
    au chatter du lead une note SYSTÈME (kind « note », user ``None``) dont le
    corps commence par le début que le filtre « Devis » du fil Historique
    reconnaît (``frontend/.../timelineFiltres.js``, ``DEBUTS_ACTIONS_CLIENT_DEVIS``).
    Ces tests lisent ce que les vraies fonctions ÉCRIVENT ; ils tombent si un
    libellé change sans que le filtre suive."""

    def setUp(self):
        self.company = _make_company('co-hist')
        self.owner = _make_user(self.company, 'owner_hist')
        self.lead = _make_lead(self.company, owner=self.owner)

    def _corps(self):
        from apps.crm.models import LeadActivity
        lignes = LeadActivity.objects.filter(lead=self.lead).order_by('pk')
        self.assertTrue(all(a.kind == LeadActivity.Kind.NOTE and a.user_id is None for a in lignes))
        return [a.body for a in lignes]

    def test_ouverture_et_reouverture(self):
        from apps.crm.devis_chatter import noter_devis_ouvert, noter_devis_reouvert
        noter_devis_ouvert('DEV-TEST-1', self.lead)
        noter_devis_reouvert('DEV-TEST-1', self.lead, vues=3)
        corps = self._corps()
        self.assertTrue(corps[0].startswith('Le client a ouvert le devis'), corps)
        self.assertTrue(corps[1].startswith('Le client a rouvert le devis'), corps)

    def test_demande_de_contact_rappel_question_revision(self):
        from apps.crm.cadence_signaux import notify_client_contact_request
        for canal in ('rappel', 'question', 'revision', 'whatsapp'):
            notify_client_contact_request('DEV-TEST-1', self.lead, canal=canal)
        corps = [c for c in self._corps() if c.startswith('Le client demande à être contacté')]
        self.assertEqual(len(corps), 4)

    def test_rappel_sur_lead_oppose_ecrit_la_note_d_opposition(self):
        from apps.crm.cadence_signaux import notify_client_contact_request
        Lead.objects.filter(pk=self.lead.pk).update(ne_plus_contacter=True)
        self.lead.refresh_from_db()
        notify_client_contact_request('DEV-TEST-1', self.lead, canal='rappel')
        self.assertTrue(any(c.startswith('Rappel demandé — opposition') for c in self._corps()))

    def test_signaux_de_lecture_et_ancienne_version(self):
        from apps.crm.cadence_signaux import notifier_signal_lecture
        notifier_signal_lecture('DEV-TEST-1', self.lead, resume='Prix (40s)')
        notifier_signal_lecture('DEV-TEST-1', self.lead, friction_section='Prix')
        notifier_signal_lecture('DEV-TEST-1', self.lead, remplacee_par='DEV-TEST-2')
        corps = self._corps()
        self.assertTrue(corps[0].startswith('Le client a commencé à lire la proposition'), corps)
        self.assertTrue(corps[1].startswith('Le client relit la section'), corps)
        self.assertTrue(corps[2].startswith('Ancienne version '), corps)

    def test_declin(self):
        from types import SimpleNamespace
        from apps.ventes.domain.declin_client import enregistrer_declin
        devis = SimpleNamespace(reference='DEV-TEST-1', company=self.company, lead=self.lead, pk=1,
                                created_by=None)
        enregistrer_declin(devis, motif='prix')
        self.assertTrue(any(c.startswith('Le client décline la proposition') for c in self._corps()))


class DemandeVisiteClientTests(TestCase):
    """CADV130 — le client demande une visite depuis son devis : une note, UNE
    étape « Planifier la visite », une notification ; jamais de visite."""

    CRENEAUX = [{'jour': '2026-09-16', 'moment': 'matin'},
                {'jour': '2026-09-18', 'moment': 'apres_midi'}]

    def setUp(self):
        self.company = _make_company('co-visite')
        self.owner = _make_user(self.company, 'owner_visite')
        self.lead = _make_lead(self.company, owner=self.owner)

    def _noter(self, lead=None, **extra):
        from apps.crm.cadence_signaux import noter_demande_visite_client
        noter_demande_visite_client(
            lead or self.lead, devis_id=None, creneaux=self.CRENEAUX,
            devis_reference='DEV-CADV130-1', **extra)

    def _etapes(self, lead=None):
        from apps.crm.cadence_config import CLE_PLANIFIER
        from apps.crm.models import RelanceEtape
        return RelanceEtape.objects.filter(
            lead=lead or self.lead, statut=RelanceEtape.Statut.A_FAIRE,
            cle=CLE_PLANIFIER)

    def test_note_etape_et_notification_sans_visite(self):
        from apps.crm.models import LeadActivity
        from apps.visites.models import VisiteTerrain
        self._noter(texte='Plutot le matin')
        note = LeadActivity.objects.get(
            lead=self.lead, body__startswith='Demande de visite depuis')
        self.assertIsNone(note.user_id)
        self.assertIn('DEV-CADV130-1', note.body)
        self.assertIn('mercredi 16 matin, vendredi 18 après-midi', note.body)
        self.assertIn('Plutot le matin', note.body)
        etape = self._etapes().get()
        self.assertIn('mercredi 16 matin', etape.note)
        n = Notification.objects.get(
            recipient=self.owner, event_type='client_contact_request')
        self.assertIn('vendredi 18 après-midi', n.body)
        self.assertEqual(VisiteTerrain.objects.count(), 0)
        # Aucune issue (outcome) humaine n'est écrite.
        self.assertFalse(LeadActivity.objects.filter(
            lead=self.lead).exclude(outcome='').exists())

    def test_un_second_appel_ne_cree_pas_une_seconde_etape(self):
        self._noter()
        self._noter()
        self.assertEqual(self._etapes().count(), 1)

    def test_lead_oppose_perdu_ou_signe_note_et_notification_sans_etape(self):
        # S1 (revue r3, décision du 12/12) : la page promet un appel, la
        # notification part toujours ; seule l'étape suit la cadence.
        from apps.crm import stages
        from apps.crm.models import LeadActivity
        cas = {'oppose': {'ne_plus_contacter': True}, 'perdu': {'perdu': True},
               'signe': {'stage': stages.SIGNED}}
        for nom, champs in cas.items():
            lead = _make_lead(self.company, owner=self.owner, nom=nom)
            Lead.objects.filter(pk=lead.pk).update(**champs)
            lead.refresh_from_db()
            Notification.objects.all().delete()
            self._noter(lead)
            self.assertTrue(LeadActivity.objects.filter(
                lead=lead, body__startswith='Demande de visite').exists(), nom)
            self.assertFalse(self._etapes(lead).exists(), nom)
            self.assertTrue(Notification.objects.filter(
                event_type='client_contact_request',
                recipient=self.owner).exists(), nom)

    def test_seconde_demande_autres_creneaux_les_derniers_gagnent(self):
        # A2/A3 — une étape, sa note reprend les derniers créneaux ; une note
        # et une notification par demande DIFFÉRENTE, rien pour un doublon.
        from apps.crm.models import LeadActivity
        self._noter()
        self.CRENEAUX = [{'jour': '2026-09-21', 'moment': 'apres_midi'}]
        self._noter()
        self._noter()
        etape = self._etapes().get()
        self.assertIn('lundi 21 après-midi', etape.note)
        self.assertNotIn('mercredi 16', etape.note)
        self.assertEqual(LeadActivity.objects.filter(
            lead=self.lead, body__startswith='Demande de visite depuis').count(), 2)
        self.assertEqual(Notification.objects.filter(
            recipient=self.owner, event_type='client_contact_request').count(), 2)

    def test_etape_nee_d_une_demande_client_le_dit_sans_toucher_les_autres(self):
        # R2-04 — « Le client a demandé une visite », jamais « convenue » ;
        # l'étape posée par l'équipe (« visite acceptée ») garde son libellé.
        from apps.crm import cadence_filet
        from apps.crm.cadence_config import CLE_PLANIFIER
        from apps.crm.cadence_signaux import LIBELLE_DEMANDE_VISITE_CLIENT
        self._noter()
        etape = self._etapes().get()
        self.assertEqual(etape.libelle, LIBELLE_DEMANDE_VISITE_CLIENT)
        self.assertEqual(etape.cle, CLE_PLANIFIER)
        self.assertIsNotNone(cadence_filet._etape_visite_ouverte(self.lead, CLE_PLANIFIER))
        autre = _make_lead(self.company, owner=self.owner, nom='equipe')
        equipe = cadence_filet.poser_filet_visite_a_planifier(autre, self.owner)
        self.assertNotEqual(equipe.libelle, LIBELLE_DEMANDE_VISITE_CLIENT)
