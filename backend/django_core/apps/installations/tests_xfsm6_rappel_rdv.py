"""
XFSM6 — Rappel client J-1 automatique avec lien de confirmation.

Couvre :
  * le sweep cible EXACTEMENT les interventions J+1 non confirmées ;
  * idempotent (aucun champ muté sur l'intervention par le sweep) ;
  * template éditable (clé `rappel_rdv`, FR + darija via
    `parametres.MessageTemplate`) ;
  * no-op propre sans email client (pas de crash), compte correct ;
  * AMSG72 — fenêtre des messages + jours ouvrés (vendredi → samedi, dimanche,
    lundi ; rien le week-end) ; ailleurs la fenêtre est figée ouverte
    (``ouvrir_la_fenetre``) pour que le module tienne à toute heure de la CI.

Run :
    python manage.py test apps.installations.tests_xfsm6_rappel_rdv -v2
"""
import itertools
from datetime import date, datetime, timedelta
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.core import mail

from apps.crm.models import Client, Lead
from apps.ventes.models import Devis
from apps.installations.models import Intervention
from apps.installations.services import create_installation_from_devis
from apps.installations.tasks import rappel_rdv_j1, casablanca_today
from apps.parametres.models import MessageTemplate

User = get_user_model()
_seq = itertools.count(1)
# AMSG56 — une clé factice + ``locmem`` = l'envoi est opérationnel.
AVEC_CLE = override_settings(
    ANYMAIL={'SENDGRID_API_KEY': 'sg-test-key'},
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')


def ouvrir_la_fenetre(test):
    """AMSG72 — jour ouvré et fenêtre des messages figés ouverts : le balayage
    cible demain seul, quelle que soit l'heure réelle du run."""
    from apps.notifications.selectors import FenetreNotifications
    for patch in (mock.patch('apps.installations.tasks._jours_cibles',
                             lambda company, jour: [jour + timedelta(days=1)]),
                  mock.patch('apps.notifications.selectors.fenetre_notifications',
                             lambda company, maintenant=None: FenetreNotifications(True, maintenant))):
        patch.start()
        test.addCleanup(patch.stop)


def make_company(slug=None, nom=None):
    from authentication.models import Company
    n = next(_seq)
    company, _ = Company.objects.get_or_create(
        slug=slug or f'xfsm6-co-{n}', defaults={'nom': nom or f'XFSM6 Co {n}'})
    return company


def make_user(company, role='responsable', username=None, phone=None):
    return User.objects.create_user(
        username=username or f'xfsm6-{next(_seq)}', password='x',
        role_legacy=role, company=company,
        phone_number=phone or '0612345678')


def make_chantier(company, user, client_email='client@example.invalid'):
    n = next(_seq)
    client = Client.objects.create(
        company=company, nom='Site', prenom='Client', email=client_email,
        telephone='0612345678')  # APAR62 — le brouillon WhatsApp vise le client
    lead = Lead.objects.create(
        company=company, nom='Site', prenom='Client', stage='SIGNED',
        type_installation='residentiel')
    devis = Devis.objects.create(
        company=company, reference=f'DEV-XFSM6-{company.id}-{n}', client=client,
        lead=lead, statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'),
        mode_installation='residentiel')
    inst, _ = create_installation_from_devis(devis, user, company)
    inst.technicien_responsable = user
    inst.save(update_fields=['technicien_responsable'])
    return inst


class TestRappelRdvJ1(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.inst = make_chantier(self.company, self.user)
        self.demain = casablanca_today() + timedelta(days=1)
        if self._testMethodName not in (  # AMSG72 / AMSG106 — la vraie fenêtre y est jouée
                'test_fenetre_et_jours_ouvres', 'test_ouverture_tardive_rappel_jamais_perdu'):
            ouvrir_la_fenetre(self)

    def test_cible_exactement_j1_non_confirmees(self):
        cible = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.user,
            date_prevue=self.demain, rdv_confirme=False)
        # confirmée : hors cible.
        Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='controle', created_by=self.user,
            date_prevue=self.demain, rdv_confirme=True)
        # aujourd'hui : hors cible.
        Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='depannage', created_by=self.user,
            date_prevue=casablanca_today(), rdv_confirme=False)
        # J+2 : hors cible.
        Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='depannage', created_by=self.user,
            date_prevue=self.demain + timedelta(days=1), rdv_confirme=False)

        result = rappel_rdv_j1()
        self.assertEqual(result['cibles'], 1)
        self.assertEqual(result['jour_cible'], str(self.demain))
        cible.refresh_from_db()
        self.assertFalse(cible.rdv_confirme)  # sweep ne mute rien.

    def test_ne_mute_aucun_champ_intervention(self):
        interv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.user,
            date_prevue=self.demain, rdv_confirme=False)
        avant = (interv.statut, interv.date_prevue, interv.rdv_confirme,
                 interv.rdv_reschedule_count)
        rappel_rdv_j1()
        interv.refresh_from_db()
        apres = (interv.statut, interv.date_prevue, interv.rdv_confirme,
                 interv.rdv_reschedule_count)
        self.assertEqual(avant, apres)

    @AVEC_CLE
    def test_email_client_envoye_backend_test(self):
        Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.user,
            date_prevue=self.demain, rdv_confirme=False)
        result = rappel_rdv_j1()
        self.assertEqual(result['emails_envoyes'], 1)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('demain', mail.outbox[0].subject.lower())
        from apps.records.models import Activity
        self.assertFalse(Activity.objects.filter(  # AMSG56 — e-mail parti
            summary='Envoyer ce WhatsApp').exists())

    @AVEC_CLE
    def test_rappel_coupe_par_la_societe_ni_email_ni_brouillon(self):
        """TP-50 — coupé : rien au client, rien à l'équipe, pas de marqueur ;
        une société voisine garde son rappel."""
        from apps.records.models import Activity
        interv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.user,
            date_prevue=self.demain, rdv_confirme=False)
        from apps.parametres.models import CompanyProfile
        profil = CompanyProfile.get(company=self.company)
        profil.envois_client_coupes = ['rappel_rendez_vous']
        profil.save()
        self.assertEqual(rappel_rdv_j1()['emails_envoyes'], 0)
        self.assertEqual(mail.outbox, [])
        self.assertFalse(Activity.objects.filter(
            summary='Envoyer ce WhatsApp').exists())
        interv.refresh_from_db()
        self.assertIsNone(interv.rappel_j1_traite_le)
        profil.envois_client_coupes = ['livraison']
        profil.save()
        self.assertEqual(rappel_rdv_j1()['emails_envoyes'], 1)

    @AVEC_CLE
    def test_sujet_suit_la_langue_du_client(self):
        """AMSG66 — sujet du rappel lu du modèle d'e-mail ``rappel_rdv`` de
        la société, dans la langue du client ; sans langue : sujet d'avant."""
        from apps.parametres.models_email import EmailTemplate
        EmailTemplate.objects.create(
            company=self.company, cle='rappel_rdv',
            sujet_ar='تذكير بموعد الغد {reference}')
        arabe = make_chantier(self.company, self.user,
                              client_email='ar@example.invalid')
        arabe.client.langue_document = 'ar'
        arabe.client.save(update_fields=['langue_document'])
        for inst in (self.inst, arabe):
            Intervention.objects.create(
                company=self.company, installation=inst,
                type_intervention='pose', created_by=self.user,
                date_prevue=self.demain, rdv_confirme=False)
        rappel_rdv_j1()
        sujets = {m.to[0]: m.subject for m in mail.outbox}
        self.assertEqual(sujets['ar@example.invalid'],
                         f'تذكير بموعد الغد {arabe.reference}')
        self.assertEqual(sujets['client@example.invalid'],
                         'Rappel de rendez-vous — demain')

    @AVEC_CLE
    def test_balayage_rejoue_n_envoie_pas_deux_fois(self):
        """AMSG76 — un balayage rejoué le même jour (worker tué) ne renvoie
        pas le rappel : le marqueur est posé une fois après l'envoi ; un
        marqueur d'un jour passé (RDV replanifié) ne bloque pas."""
        from django.utils import timezone
        premiere = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.user,
            date_prevue=self.demain, rdv_confirme=False)
        rappel_rdv_j1()
        premiere.refresh_from_db()
        marque = premiere.rappel_j1_traite_le
        self.assertIsNotNone(marque)
        autre = make_chantier(self.company, self.user,
                              client_email='autre@example.invalid')
        Intervention.objects.create(
            company=self.company, installation=autre,
            type_intervention='pose', created_by=self.user,
            date_prevue=self.demain, rdv_confirme=False,
            rappel_j1_traite_le=timezone.now() - timedelta(days=3))
        rappel_rdv_j1()
        destinataires = sorted(m.to[0] for m in mail.outbox)
        self.assertEqual(destinataires, ['autre@example.invalid',
                                         'client@example.invalid'])
        premiere.refresh_from_db()
        self.assertEqual(premiere.rappel_j1_traite_le, marque)

    def test_sans_email_configure_rien_n_est_compte_et_brouillon_remis(self):
        """AMSG56 — état de la prod (``locmem`` sans clé) : aucun e-mail
        compté, le brouillon WhatsApp devient une tâche sur l'intervention."""
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Activity
        interv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.user,
            date_prevue=self.demain, rdv_confirme=False)
        result = rappel_rdv_j1()
        self.assertEqual(result['emails_envoyes'], 0)
        self.assertEqual(len(mail.outbox), 0)
        taches = Activity.objects.filter(
            content_type=ContentType.objects.get_for_model(Intervention),
            object_id=interv.pk, summary='Envoyer ce WhatsApp')
        self.assertEqual(taches.count(), 1)
        self.assertIn('wa.me/', taches.get().note)
        self.assertIn(self.inst.reference, taches.get().note)

    def test_brouillon_remis_assigne_au_responsable(self):
        """AMSG96 — la tâche « Envoyer ce WhatsApp » du rappel J-1 (créée sans
        auteur) va au technicien responsable du chantier : visible dans
        « Mes activités »."""
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Activity
        interv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.user,
            date_prevue=self.demain, rdv_confirme=False)
        rappel_rdv_j1()
        tache = Activity.objects.get(
            content_type=ContentType.objects.get_for_model(Intervention),
            object_id=interv.pk, summary='Envoyer ce WhatsApp')
        self.assertEqual(tache.assigned_to_id, self.user.id)
        self.assertIsNone(tache.created_by_id)

    def test_no_op_propre_sans_email_client(self):
        inst_sans_email = make_chantier(
            self.company, self.user, client_email='')
        Intervention.objects.create(
            company=self.company, installation=inst_sans_email,
            type_intervention='pose', created_by=self.user,
            date_prevue=self.demain, rdv_confirme=False)
        result = rappel_rdv_j1()  # ne doit jamais lever.
        self.assertEqual(result['cibles'], 1)
        self.assertEqual(result['emails_envoyes'], 0)

    @AVEC_CLE
    def test_template_editable_rappel_rdv(self):
        MessageTemplate.objects.create(
            company=self.company, cle='rappel_rdv',
            corps_fr='Salut {nom}, RDV demain pour {reference} !')
        Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.user,
            date_prevue=self.demain, rdv_confirme=False)
        rappel_rdv_j1()
        self.assertIn('Salut', mail.outbox[-1].body)

    def test_wa_draft_genere_pour_le_client(self):
        Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.user,
            date_prevue=self.demain, rdv_confirme=False)
        result = rappel_rdv_j1()
        self.assertEqual(result['wa_generes'], 1)

    def test_aucune_intervention_j1_compte_zero(self):
        result = rappel_rdv_j1()
        self.assertEqual(result['cibles'], 0)
        self.assertEqual(result['wa_generes'], 0)
        self.assertEqual(result['emails_envoyes'], 0)

    def _poses_opposee_et_temoin(self):
        """Deux poses demain : un client opposé au contact, un témoin."""
        temoin = make_chantier(self.company, self.user, client_email='temoin@example.invalid')
        Lead.objects.filter(pk=self.inst.lead_id).update(ne_plus_contacter=True)
        return [Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            created_by=self.user, date_prevue=self.demain, rdv_confirme=False)
            for inst in (self.inst, temoin)]

    def _traces(self, inst):
        return inst.activites.filter(
            body__contains='non envoyé : client opposé au contact').count()

    @AVEC_CLE
    def test_client_oppose_aucun_email_une_seule_trace(self):
        """Client opposé au contact : pas d'e-mail de rappel, une ligne au fil,
        pas une seconde quand la tâche est rejouée ni pour une seconde
        intervention du même jour ; le témoin est prévenu comme avant."""
        opposee, temoin = self._poses_opposee_et_temoin()
        Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='controle',
            created_by=self.user, date_prevue=self.demain, rdv_confirme=False)
        res = rappel_rdv_j1()
        self.assertEqual((res['cibles'], res['wa_generes'], res['emails_envoyes']), (3, 1, 1))
        rappel_rdv_j1()
        self.assertEqual([m.to for m in mail.outbox], [['temoin@example.invalid']])
        self.assertEqual(self._traces(opposee.installation), 1)
        self.assertEqual(self._traces(temoin.installation), 0)

    def test_client_oppose_aucun_brouillon_whatsapp(self):
        """Sans e-mail configuré, le brouillon « Envoyer ce WhatsApp » n'est
        remis que pour le témoin."""
        from apps.records.models import Activity
        opposee, temoin = self._poses_opposee_et_temoin()
        rappel_rdv_j1()
        self.assertEqual(
            list(Activity.objects.filter(summary='Envoyer ce WhatsApp')
                 .values_list('object_id', flat=True)), [temoin.pk])
        self.assertEqual(self._traces(opposee.installation), 1)

    @AVEC_CLE
    def test_garde_de_contact_illisible_rien_ne_part(self):
        """Garde illisible : rien ne part, et rien n'accuse le client d'être
        opposé ; l'intervention reste à rappeler."""
        from apps.records.models import Activity
        pose = Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='pose',
            created_by=self.user, date_prevue=self.demain, rdv_confirme=False)
        with mock.patch('apps.crm.selectors.peut_contacter', side_effect=RuntimeError('illisible')):
            res = rappel_rdv_j1()
        self.assertEqual((res['cibles'], res['wa_generes'], res['emails_envoyes']), (1, 0, 0))
        self.assertEqual(len(mail.outbox), 0)
        self.assertFalse(Activity.objects.filter(summary='Envoyer ce WhatsApp').exists())
        self.assertEqual(self._traces(self.inst), 0)
        pose.refresh_from_db()
        self.assertIsNone(pose.rappel_j1_traite_le)

    def test_ouverture_tardive_rappel_jamais_perdu(self):
        """AMSG106 — ouverture à 10:00 le jour même (> 90 min après 07:45) :
        reprise relais à `min(ouverture, now + visibility_timeout − 600 s)` qui
        relit la fenêtre et se reprogramme ; à 10:00 le rappel part."""
        from zoneinfo import ZoneInfo

        from django.conf import settings
        from freezegun import freeze_time

        from apps.notifications.selectors import FenetreNotifications
        casa = ZoneInfo('Africa/Casablanca')  # jamais un UTC codé en dur
        delai = timedelta(
            seconds=settings.CELERY_BROKER_TRANSPORT_OPTIONS['visibility_timeout'] - 600)
        pose = Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='pose',
            created_by=self.user, date_prevue=date(2027, 2, 19), rdv_confirme=False)
        matin = datetime(2027, 2, 18, 7, 45, tzinfo=casa)  # jeudi
        ouverture = datetime(2027, 2, 18, 10, 0, tzinfo=casa)
        kwargs = {'company_id': self.company.pk, 'jours_cibles': ['2027-02-19']}
        with AVEC_CLE, mock.patch.object(rappel_rdv_j1, 'apply_async') as differee:
            with mock.patch('apps.notifications.selectors.fenetre_notifications',
                            lambda company, maintenant=None: FenetreNotifications(False, ouverture)):
                with freeze_time(matin):
                    self.assertEqual(rappel_rdv_j1()['cibles'], 0)
                differee.assert_called_once_with(kwargs=kwargs, eta=matin + delai)
                differee.reset_mock()
                with freeze_time(matin + delai):  # la reprise relit la fenêtre : fermée
                    self.assertEqual(rappel_rdv_j1(**kwargs)['cibles'], 0)
                differee.assert_called_once_with(kwargs=kwargs, eta=ouverture)
            self.assertEqual(len(mail.outbox), 0)
            with mock.patch('apps.notifications.selectors.fenetre_notifications',
                            lambda company, maintenant=None: FenetreNotifications(True, ouverture)), \
                    freeze_time(ouverture):
                self.assertEqual(rappel_rdv_j1(**kwargs)['cibles'], 1)
        pose.refresh_from_db()
        self.assertIsNotNone(pose.rappel_j1_traite_le)

    def test_fenetre_et_jours_ouvres(self):
        """AMSG72 (D-AMSG-1) — société L–V : vendredi 07:45 rien ne part, reprise
        à 08:30 pour les poses de samedi, dimanche et lundi (pas mardi) ;
        samedi et dimanche : 0 envoi, 0 brouillon, 0 reprise. Sans le
        ``ouvrir_la_fenetre`` du module (vraie fenêtre, horloge figée)."""
        from zoneinfo import ZoneInfo

        from freezegun import freeze_time

        from apps.records.models import Activity
        # Heures LOCALES de Casablanca, jamais un UTC codé en dur : l'écart à UTC
        # change (tzdata 2026f : +00:00 dès octobre 2026, +01:00 avant).
        casa = ZoneInfo('Africa/Casablanca')
        vendredi = date(2026, 10, 16)
        poses = {n: Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='pose',
            created_by=self.user, date_prevue=vendredi + timedelta(days=n),
            rdv_confirme=False) for n in (1, 2, 3, 4)}
        with AVEC_CLE, mock.patch.object(rappel_rdv_j1, 'apply_async') as differee:
            with freeze_time(datetime(2026, 10, 16, 7, 45, tzinfo=casa)):  # vendredi 07:45
                self.assertEqual(rappel_rdv_j1()['cibles'], 0)
            differee.assert_called_once_with(
                kwargs={'company_id': self.company.pk,
                        'jours_cibles': ['2026-10-17', '2026-10-18', '2026-10-19']},
                eta=datetime(2026, 10, 16, 8, 30, tzinfo=casa))  # ouverture des messages
            differee.reset_mock()
            for week_end in (17, 18):
                with freeze_time(datetime(2026, 10, week_end, 7, 45, tzinfo=casa)):
                    self.assertEqual(rappel_rdv_j1()['cibles'], 0)
            differee.assert_not_called()
            self.assertEqual(len(mail.outbox), 0)
            self.assertFalse(Activity.objects.filter(summary='Envoyer ce WhatsApp').exists())
            with freeze_time(datetime(2026, 10, 16, 8, 30, tzinfo=casa)):  # la reprise, à l'ouverture
                res = rappel_rdv_j1(company_id=self.company.pk,
                                    jours_cibles=['2026-10-17', '2026-10-18', '2026-10-19'])
        self.assertEqual((res['cibles'], res['emails_envoyes']), (3, 3))
        poses[4].refresh_from_db()
        self.assertIsNone(poses[4].rappel_j1_traite_le)  # mardi : rappelé lundi
