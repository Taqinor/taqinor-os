"""QJ27 — « Être contacté » côté client : endpoint public tokenisé qui notifie
le RESPONSABLE du lead ET son SUPÉRIEUR (repli managers société).

Couvre :
  * les DEUX destinataires (owner + owner.supervisor) reçoivent la notification ;
  * repli quand le supérieur manque → managers « Commercial responsable » /
    « Directeur » de la société ;
  * repli quand le owner manque ;
  * isolation multi-société (un manager d'une AUTRE société n'est jamais notifié) ;
  * note chatter SYSTÈME sur le lead (user=None — ne fait pas avancer QJ7) ;
  * idempotence (double POST → une seule vague de notifications) ;
  * jeton invalide/expiré → 404 sans fuite ;
  * QJ2 étendu : notify_new_lead / notify_devis_opened touchent aussi le supérieur.
"""
from django.core.cache import cache
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from authentication.models import Company
from apps.crm.models import Client, Lead, LeadActivity
from apps.crm.services import (
    lead_notification_recipients,
    notify_devis_opened,
    notify_new_lead,
)
from apps.notifications.models import Notification
from apps.notifications.types_evenements import EventType
from apps.roles.models import Role
from apps.ventes.models import Devis, ShareLink

User = get_user_model()


def _company(slug):
    return Company.objects.create(nom=slug, slug=slug)


def _user(company, username, supervisor=None, role=None):
    return User.objects.create_user(
        username=username, password='x', company=company,
        supervisor=supervisor, role=role, role_legacy='responsable')


class ContactRequestBase(TestCase):
    def setUp(self):
        cache.clear()
        self.company = _company('qj27-co')
        self.boss = _user(self.company, 'qj27-boss')
        self.owner = _user(self.company, 'qj27-owner', supervisor=self.boss)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Alaoui', telephone='0612345678')
        self.lead = Lead.objects.create(
            company=self.company, nom='Alaoui', telephone='0612345678',
            owner=self.owner)
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-QJ27-0001',
            client=self.client_obj, lead=self.lead,
            statut=Devis.Statut.ENVOYE, created_by=self.owner)
        self.link = ShareLink.for_devis(self.devis)
        self.api = APIClient()

    def _post(self, token=None, body=None):
        token = token or self.link.token
        return self.api.post(
            f'/api/django/public/proposal/{token}/contact/',
            body or {}, format='json')


class ContactRequestRecipientsTests(ContactRequestBase):
    def test_notifies_owner_and_supervisor(self):
        resp = self._post(body={'canal': 'rappel', 'message': 'Le matin svp'})
        self.assertEqual(resp.status_code, 200)
        notifs = Notification.objects.filter(
            event_type=EventType.CLIENT_CONTACT_REQUEST)
        self.assertEqual(
            set(notifs.values_list('recipient_id', flat=True)),
            {self.owner.pk, self.boss.pk})
        n = notifs.filter(recipient=self.owner).first()
        self.assertIn('DEV-QJ27-0001', n.title)
        self.assertIn('Le matin svp', n.body)

    def test_fallback_to_company_managers_without_supervisor(self):
        self.owner.supervisor = None
        self.owner.save(update_fields=['supervisor'])
        role = Role.objects.create(
            company=self.company, nom='Commercial responsable',
            permissions=['crm_voir', 'ventes_voir'])
        manager = _user(self.company, 'qj27-manager', role=role)
        self._post()
        recipients = set(Notification.objects.filter(
            event_type=EventType.CLIENT_CONTACT_REQUEST,
        ).values_list('recipient_id', flat=True))
        self.assertEqual(recipients, {self.owner.pk, manager.pk})

    def test_fallback_to_company_managers_without_owner(self):
        self.lead.owner = None
        self.lead.save(update_fields=['owner'])
        role = Role.objects.create(
            company=self.company, nom='Directeur', permissions=['crm_voir', 'ventes_voir'])
        directeur = _user(self.company, 'qj27-directeur', role=role)
        self._post()
        recipients = set(Notification.objects.filter(
            event_type=EventType.CLIENT_CONTACT_REQUEST,
        ).values_list('recipient_id', flat=True))
        self.assertEqual(recipients, {directeur.pk})

    def test_company_scoped_never_notifies_other_company(self):
        other = _company('qj27-autre')
        role = Role.objects.create(
            company=other, nom='Directeur', permissions=['crm_voir', 'ventes_voir'])
        etranger = _user(other, 'qj27-etranger', role=role)
        self.owner.supervisor = None
        self.owner.save(update_fields=['supervisor'])
        self._post()
        self.assertFalse(Notification.objects.filter(
            recipient=etranger).exists())
        n = Notification.objects.filter(recipient=self.owner).first()
        self.assertIsNotNone(n)
        self.assertEqual(n.company, self.company)


class ContactRequestBehaviourTests(ContactRequestBase):
    def test_chatter_note_is_system_and_logged(self):
        self._post(body={'canal': 'whatsapp'})
        act = LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.NOTE,
            body__contains='demande à être contacté').first()
        self.assertIsNotNone(act)
        self.assertIsNone(act.user)  # note SYSTÈME — QJ7 ne bouge pas
        self.assertEqual(act.company, self.company)

    def test_idempotent_double_post_notifies_once(self):
        r1 = self._post()
        r2 = self._post()
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r2.status_code, 200)
        self.assertFalse(r1.data['already_sent'])
        self.assertTrue(r2.data['already_sent'])
        self.assertEqual(
            Notification.objects.filter(
                event_type=EventType.CLIENT_CONTACT_REQUEST,
                recipient=self.owner).count(),
            1)

    def _contact_notif_count(self):
        # Le endpoint 404 sur jeton invalide/expiré AVANT toute notification :
        # on vérifie qu'aucune notification de demande-de-contact n'est créée
        # (le setUp peut produire d'autres notifications CRM de fond).
        return Notification.objects.filter(
            event_type=EventType.CLIENT_CONTACT_REQUEST).count()

    def test_invalid_token_404(self):
        resp = self._post(token='pas-un-jeton-valide')
        self.assertEqual(resp.status_code, 404)
        self.assertEqual(self._contact_notif_count(), 0)

    def test_expired_token_404(self):
        self.link.expires_at = timezone.now()
        self.link.save(update_fields=['expires_at'])
        resp = self._post()
        self.assertEqual(resp.status_code, 404)
        self.assertEqual(self._contact_notif_count(), 0)


class QJ2SupervisorExtensionTests(TestCase):
    """QJ27 — les notifications QJ2 (nouveau lead / première ouverture)
    atteignent AUSSI le supérieur du responsable."""

    def setUp(self):
        cache.clear()
        self.company = _company('qj27-qj2')
        self.boss = _user(self.company, 'qj2-boss')
        self.owner = _user(self.company, 'qj2-owner', supervisor=self.boss)
        self.lead = Lead.objects.create(
            company=self.company, nom='Bennani', telephone='0612345678',
            owner=self.owner)

    def test_recipients_helper_owner_plus_supervisor(self):
        recipients = lead_notification_recipients(self.lead)
        self.assertEqual([u.pk for u in recipients],
                         [self.owner.pk, self.boss.pk])

    def test_new_lead_notifies_supervisor_too(self):
        notify_new_lead(self.lead)
        recipients = set(Notification.objects.filter(
            event_type=EventType.LEAD_NEW,
        ).values_list('recipient_id', flat=True))
        self.assertEqual(recipients, {self.owner.pk, self.boss.pk})

    def test_devis_opened_notifies_supervisor_too(self):
        notify_devis_opened('DEV-QJ2-0001', self.lead)
        recipients = set(Notification.objects.filter(
            event_type=EventType.DEVIS_OPENED,
        ).values_list('recipient_id', flat=True))
        self.assertEqual(recipients, {self.owner.pk, self.boss.pk})

    def test_owner_without_supervisor_reste_seul_prevenu(self):
        # NT-06 — seules les personnes liées au lead : plus de repli.
        self.owner.supervisor = None
        self.owner.save(update_fields=['supervisor'])
        role = Role.objects.create(
            company=self.company, nom='Commercial responsable',
            permissions=['crm_voir'])
        _user(self.company, 'qj2-manager', role=role)
        notify_new_lead(self.lead)
        recipients = set(Notification.objects.filter(
            event_type=EventType.LEAD_NEW,
        ).values_list('recipient_id', flat=True))
        self.assertEqual(recipients, {self.owner.pk})


class DeclinPropositionTests(ContactRequestBase):
    """ADEV98 — « Décliner / demander un délai » : motif fermé consigné au
    chatter du devis ET du lead, responsable notifié, aucun statut écrit."""

    def _decliner(self, body, token=None):
        return self.api.post(
            f'/api/django/public/proposal/{token or self.link.token}/decliner/',
            body, format='json')

    def test_motif_consigne_notifie_sans_statut(self):
        from apps.ventes.models import DevisActivity
        resp = self._decliner({'motif': 'prix', 'texte': 'Trop cher pour nous'})
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertFalse(resp.data['already_sent'])
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.statut, Devis.Statut.ENVOYE)
        for qs in (LeadActivity.objects.filter(lead=self.lead),
                   DevisActivity.objects.filter(devis=self.devis)):
            self.assertTrue(any('décline' in (a.body or '')
                                and 'le prix' in a.body
                                and 'Trop cher' in a.body for a in qs))
        destinataires = set(Notification.objects.filter(
            event_type=EventType.CLIENT_CONTACT_REQUEST,
        ).values_list('recipient_id', flat=True))
        self.assertEqual(destinataires, {self.owner.pk, self.boss.pk})
        # Une réponse par lien et par heure : aucune seconde notification.
        resp = self._decliner({'motif': 'delai'})
        self.assertTrue(resp.data['already_sent'])
        self.assertEqual(Notification.objects.filter(
            event_type=EventType.CLIENT_CONTACT_REQUEST).count(), 2)

    def test_motif_invalide_ou_autre_sans_texte_400(self):
        from apps.ventes.models import DevisActivity
        # La notification LEAD_NEW posée par la création du lead (setUp) n'est
        # pas un effet du déclin : on mesure ce que le 400 aurait écrit.
        avant = (Notification.objects.count(),
                 LeadActivity.objects.filter(lead=self.lead).count(),
                 DevisActivity.objects.filter(devis=self.devis).count())
        for corps in ({'motif': 'inconnu'}, {'motif': 'autre'}, {}):
            with self.subTest(corps=corps):
                resp = self._decliner(corps)
                self.assertEqual(resp.status_code, 400, resp.data)
                self.assertEqual(resp.data['champ'], 'motif')
        self.assertFalse(Notification.objects.filter(
            event_type=EventType.CLIENT_CONTACT_REQUEST).exists())
        self.assertEqual(
            (Notification.objects.count(),
             LeadActivity.objects.filter(lead=self.lead).count(),
             DevisActivity.objects.filter(devis=self.devis).count()), avant)

    def test_lien_sous_code_de_lecture_403_sans_rien_ecrire(self):
        """F (revue du 24/10/2026) — même garde que l'acceptation : lien qui
        exige le code de lecture, code non saisi ⇒ 403 ``otp_required``, ni
        note ni notification ; code vérifié ⇒ 200."""
        from apps.ventes.services import emettre_preuve_lecture
        from apps.ventes.models import DevisActivity
        self.link.otp_lecture = True
        self.link.save(update_fields=['otp_lecture'])
        notes = DevisActivity.objects.filter(devis=self.devis).count()
        resp = self._decliner({'motif': 'prix'})
        self.assertEqual(resp.status_code, 403, resp.data)
        self.assertEqual(resp.data['detail'], 'otp_required')
        self.assertFalse(Notification.objects.filter(
            event_type=EventType.CLIENT_CONTACT_REQUEST).exists())
        self.assertEqual(
            DevisActivity.objects.filter(devis=self.devis).count(), notes)
        # ASEC23 — la preuve DU navigateur vérifié, relayée en en-tête.
        self.api.credentials(
            HTTP_X_PROPOSITION_PREUVE=emettre_preuve_lecture(self.link))
        self.assertEqual(self._decliner({'motif': 'prix'}).status_code, 200)

    def test_cache_indisponible_jamais_500(self):
        """F — l'idempotence par ``cache.add`` est enrobée comme celle de
        ``contact`` : un cache en panne n'empêche pas la réponse (200)."""
        from unittest import mock
        with mock.patch.object(cache, 'add',
                               side_effect=RuntimeError('cache en panne')):
            resp = self._decliner({'motif': 'delai'})
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertFalse(resp.data['already_sent'])
        self.assertTrue(Notification.objects.filter(
            event_type=EventType.CLIENT_CONTACT_REQUEST).exists())

    def test_accepte_409_jeton_inconnu_404_apercu_interne_refuse(self):
        self.assertEqual(self._decliner(
            {'motif': 'prix'}, token='inconnu').status_code, 404)
        interne = self.link.jeton_interne_effectif()
        self.assertEqual(self._decliner(
            {'motif': 'prix'}, token=interne).status_code, 403)
        Devis.objects.filter(pk=self.devis.pk).update(
            statut=Devis.Statut.ACCEPTE)
        resp = self._decliner({'motif': 'concurrent'})
        self.assertEqual(resp.status_code, 409)
        self.assertEqual(resp.data['code'], 'statut')


class DemandeVisiteTests(ContactRequestBase):
    """CADV131 — « Demander ma visite gratuite » : créneaux souhaités, mêmes
    refus et même ordre que le déclin, idempotent une heure, aucune visite
    créée, rien envoyé au client."""

    def _jours(self, n=2):
        import datetime
        from apps.notifications.calendar_utils import jours_ouvres_entre
        from core.dates import aujourd_hui_local
        aujourdhui = aujourd_hui_local()
        ouvres = sorted(jours_ouvres_entre(
            self.company, aujourdhui + datetime.timedelta(days=1),
            aujourdhui + datetime.timedelta(days=14)))
        return [j.isoformat() for j in ouvres[:n]]

    def _corps(self, n=2):
        moments = ('matin', 'apres_midi', 'matin')
        return {'creneaux': [{'jour': j, 'moment': moments[i]}
                             for i, j in enumerate(self._jours(n))],
                'texte': 'Plutôt le matin'}

    def _visite(self, body, token=None):
        return self.api.post(
            f'/api/django/ventes/proposal/{token or self.link.token}/visite/',
            body, format='json')

    def test_deux_creneaux_200_une_fois_puis_already_sent(self):
        from unittest import mock
        corps = self._corps()
        with mock.patch('apps.crm.cadence_signaux.noter_demande_visite_client') as noter:
            resp = self._visite(corps)
            self.assertEqual(resp.status_code, 200, resp.data)
            self.assertEqual(resp.data, {
                'detail': 'Demande reçue — votre conseiller vous appelle pour fixer la date.',
                'already_sent': False})
            again = self._visite(corps)
        self.assertTrue(again.data['already_sent'])
        noter.assert_called_once_with(
            self.lead, devis_id=self.devis.pk, creneaux=corps['creneaux'],
            texte='Plutôt le matin', devis_reference='DEV-QJ27-0001')
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.statut, Devis.Statut.ENVOYE)

    def test_effet_reel_note_sur_le_lead_sans_visite_creee(self):
        from apps.visites.selectors import visites_pour_lead
        resp = self._visite(self._corps(1))
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertTrue(LeadActivity.objects.filter(
            lead=self.lead, body__icontains='Demande de visite').exists())
        self.assertEqual(list(visites_pour_lead(self.lead)), [])

    def test_corps_invalide_400_avec_champ_sans_effet(self):
        import datetime
        from apps.ventes.models import DevisActivity
        j1, j2 = self._jours(2)
        passe = (datetime.date.fromisoformat(j1) - datetime.timedelta(days=30)).isoformat()
        loin = (datetime.date.fromisoformat(j1) + datetime.timedelta(days=60)).isoformat()
        quatre = [{'jour': j1, 'moment': 'matin'}, {'jour': j1, 'moment': 'apres_midi'},
                  {'jour': j2, 'moment': 'matin'}, {'jour': j2, 'moment': 'apres_midi'}]
        avant = (LeadActivity.objects.filter(lead=self.lead).count(),
                 DevisActivity.objects.filter(devis=self.devis).count())
        cas = (
            ({'creneaux': []}, 'creneaux'),
            ({}, 'creneaux'),
            ({'creneaux': quatre}, 'creneaux'),
            ({'creneaux': [{'jour': passe, 'moment': 'matin'}]}, 'creneaux'),
            ({'creneaux': [{'jour': loin, 'moment': 'matin'}]}, 'creneaux'),
            ({'creneaux': [{'jour': j1, 'moment': 'soir'}]}, 'creneaux'),
            ({'creneaux': [{'jour': 'demain', 'moment': 'matin'}]}, 'creneaux'),
            ({'creneaux': [{'jour': j1, 'moment': 'matin'},
                           {'jour': j1, 'moment': 'matin'}]}, 'creneaux'),
            ({'creneaux': [{'jour': j1, 'moment': 'matin'}], 'texte': 'x' * 501}, 'texte'),
        )
        for corps, champ in cas:
            with self.subTest(corps=corps):
                resp = self._visite(corps)
                self.assertEqual(resp.status_code, 400, resp.data)
                self.assertEqual(resp.data['champ'], champ)
                self.assertTrue(resp.data['detail'])
        self.assertFalse(Notification.objects.filter(
            event_type=EventType.CLIENT_CONTACT_REQUEST).exists())
        self.assertEqual((LeadActivity.objects.filter(lead=self.lead).count(),
                          DevisActivity.objects.filter(devis=self.devis).count()), avant)

    def test_gardes_dans_l_ordre_du_declin(self):
        from apps.ventes.services import emettre_preuve_lecture
        corps = self._corps()
        self.assertEqual(self._visite(corps, token='inconnu').status_code, 404)
        self.assertEqual(self._visite(
            corps, token=self.link.jeton_interne_effectif()).status_code, 403)
        self.link.otp_lecture = True
        self.link.save(update_fields=['otp_lecture'])
        resp = self._visite(corps)
        self.assertEqual(resp.status_code, 403, resp.data)
        self.assertEqual(resp.data['detail'], 'otp_required')
        self.api.credentials(
            HTTP_X_PROPOSITION_PREUVE=emettre_preuve_lecture(self.link))
        Devis.objects.filter(pk=self.devis.pk).update(statut=Devis.Statut.ACCEPTE)
        resp = self._visite(corps)
        self.assertEqual(resp.status_code, 409)
        self.assertEqual(resp.data, {'detail': 'Ce devis est déjà accepté.', 'code': 'statut'})
        Devis.objects.filter(pk=self.devis.pk).update(statut=Devis.Statut.BROUILLON)
        self.assertEqual(self._visite(corps).status_code, 409)
        self.assertFalse(Notification.objects.filter(
            event_type=EventType.CLIENT_CONTACT_REQUEST).exists())

    def test_devis_sans_lead_note_devis_et_createur_notifie(self):
        from apps.ventes.models import DevisActivity
        Devis.objects.filter(pk=self.devis.pk).update(lead=None)
        resp = self._visite(self._corps())
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertTrue(DevisActivity.objects.filter(
            devis=self.devis, body__icontains='visite technique').exists())
        self.assertEqual(set(Notification.objects.filter(
            event_type=EventType.CLIENT_CONTACT_REQUEST,
        ).values_list('recipient_id', flat=True)), {self.owner.pk, self.boss.pk})

    def test_cache_indisponible_jamais_500(self):
        from unittest import mock
        with mock.patch.object(cache, 'add', side_effect=RuntimeError('cache en panne')):
            resp = self._visite(self._corps())
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertFalse(resp.data['already_sent'])

    def test_trente_et_unieme_post_de_la_minute_429(self):
        from unittest import mock
        corps = self._corps(1)
        with mock.patch('apps.crm.cadence_signaux.noter_demande_visite_client'):
            codes = [self._visite(corps).status_code for _ in range(31)]
        self.assertEqual(codes[:30], [200] * 30)
        self.assertEqual(codes[30], 429)

    def test_lead_hors_cadence_notifie_quand_meme_et_page_dit_demandee(self):
        """S1 — perdu, archivé, opposé ou signé : pas d'étape, mais la
        commerciale est prévenue (la page promet un appel) et la page relue
        sert « demandee », jamais le formulaire vide."""
        from apps.crm.cadence_config import CLE_PLANIFIER
        from apps.crm.models import RelanceEtape
        from apps.ventes.public.payload_visite import visite_client
        Lead.objects.filter(pk=self.lead.pk).update(perdu=True)
        resp = self._visite(self._corps(1))
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(set(Notification.objects.filter(
            event_type=EventType.CLIENT_CONTACT_REQUEST,
        ).values_list('recipient_id', flat=True)), {self.owner.pk, self.boss.pk})
        self.assertFalse(RelanceEtape.objects.filter(
            lead=self.lead, statut=RelanceEtape.Statut.A_FAIRE,
            cle=CLE_PLANIFIER).exists())
        self.devis.refresh_from_db()
        self.assertEqual(visite_client(self.devis)['etat'], 'demandee')

    def test_opposition_notifiee_avec_la_phrase_de_levee(self):
        Lead.objects.filter(pk=self.lead.pk).update(ne_plus_contacter=True)
        self.assertEqual(self._visite(self._corps(1)).status_code, 200)
        n = Notification.objects.get(
            event_type=EventType.CLIENT_CONTACT_REQUEST, recipient=self.owner)
        self.assertIn("la lever sur la fiche après l'appel", n.body)

    def test_seconde_demande_dans_l_heure_autres_creneaux_pas_jetee(self):
        # A3 — d'autres créneaux dans l'heure sont enregistrés ; la même
        # demande renvoyée reste ``already_sent``.
        j1, j2 = self._jours(2)
        premier = {'creneaux': [{'jour': j1, 'moment': 'matin'}]}
        second = {'creneaux': [{'jour': j2, 'moment': 'apres_midi'}]}
        self.assertFalse(self._visite(premier).data['already_sent'])
        self.assertFalse(self._visite(second).data['already_sent'])
        self.assertTrue(self._visite(second).data['already_sent'])
        self.assertEqual(LeadActivity.objects.filter(
            lead=self.lead, body__startswith='Demande de visite depuis').count(), 2)

    def test_jour_ferie_ni_propose_ni_accepte_refus_nomme_le_jour(self):
        # S2 — une seule règle : le jour férié de la société n'est pas servi
        # dans ``jours_proposes`` et le refus 400 nomme le jour refusé.
        import datetime
        from apps.notifications.models import Holiday
        from apps.ventes.domain.demande_visite import jours_proposes
        ferie = self._jours(1)[0]
        Holiday.objects.create(company=self.company, nom='Férié société',
                               date=datetime.date.fromisoformat(ferie))
        self.assertNotIn(ferie, jours_proposes(self.company))
        self.assertTrue(jours_proposes(self.company))
        resp = self._visite({'creneaux': [{'jour': ferie, 'moment': 'matin'}]})
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertEqual(resp.data['champ'], 'creneaux')
        self.assertIn(datetime.date.fromisoformat(ferie).strftime('%d/%m/%Y'),
                      resp.data['detail'])
        # T2-08 — le jour refusé en ISO, pour que la page le nomme en EN/AR.
        self.assertEqual(resp.data['jour_refuse'], ferie)

    def _notes_visite(self):
        return LeadActivity.objects.filter(
            lead=self.lead, body__startswith='Demande de visite depuis').count()

    def _notifs_visite(self):
        return Notification.objects.filter(
            event_type=EventType.CLIENT_CONTACT_REQUEST, recipient=self.owner).count()

    def test_quatrieme_demande_distincte_de_l_heure_n_ecrit_rien(self):
        # F1 (revue r4) — au plus 3 demandes écrites par lien et par heure :
        # la 4e répond le même succès amical (``already_sent``) sans rien écrire.
        from apps.crm.models import RelanceEtape
        jours = self._jours(4)
        corps = [{'creneaux': [{'jour': j, 'moment': 'matin'}]} for j in jours]
        for c in corps[:3]:
            self.assertFalse(self._visite(c).data['already_sent'])
        avant = (self._notes_visite(), self._notifs_visite(),
                 list(RelanceEtape.objects.filter(lead=self.lead).values_list('pk', 'note')))
        resp = self._visite(corps[3])
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data, {
            'detail': 'Demande reçue — votre conseiller vous appelle pour fixer la date.',
            'already_sent': True})
        self.assertEqual((self._notes_visite(), self._notifs_visite(),
                          list(RelanceEtape.objects.filter(lead=self.lead)
                               .values_list('pk', 'note'))), avant)

    def test_message_seul_change_note_sans_renotifier(self):
        # F1 (revue r4) — le message libre ne rend pas la demande « nouvelle ».
        j1 = self._jours(1)[0]
        creneaux = [{'jour': j1, 'moment': 'matin'}]
        self.assertFalse(self._visite({'creneaux': creneaux, 'texte': 'A'}).data['already_sent'])
        self.assertEqual(self._notifs_visite(), 1)
        self.assertFalse(self._visite({'creneaux': creneaux, 'texte': 'B'}).data['already_sent'])
        self.assertEqual(self._notes_visite(), 2)
        self.assertEqual(self._notifs_visite(), 1)

    def _etapes_planifier(self):
        from apps.crm.cadence_config import CLE_PLANIFIER, q_etape
        from apps.crm.models import RelanceEtape
        return RelanceEtape.objects.filter(
            q_etape(CLE_PLANIFIER), lead=self.lead, statut=RelanceEtape.Statut.A_FAIRE)

    def test_f7_visite_deja_planifiee_note_et_notifie_sans_etape(self):
        import datetime
        from apps.visites.models import VisiteTerrain
        from core.dates import aujourd_hui_local
        jour = aujourd_hui_local() + datetime.timedelta(days=4)
        VisiteTerrain.objects.create(company=self.company, lead=self.lead,
                                     statut=VisiteTerrain.Statut.BROUILLON, date_prevue=jour)
        resp = self._visite(self._corps(1))
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._notes_visite(), 1)
        self.assertFalse(self._etapes_planifier().exists())
        n = Notification.objects.get(
            event_type=EventType.CLIENT_CONTACT_REQUEST, recipient=self.owner)
        self.assertIn("Le client redemande une visite alors qu'une visite est déjà "
                      f"planifiée le {jour:%d/%m/%Y}", n.body)

    def test_f7_visite_deja_faite_note_et_notifie_sans_etape(self):
        import datetime
        from apps.visites.models import VisiteTerrain
        from core.dates import aujourd_hui_local
        jour = aujourd_hui_local() - datetime.timedelta(days=3)
        VisiteTerrain.objects.create(company=self.company, lead=self.lead,
                                     statut=VisiteTerrain.Statut.TERMINEE, date_prevue=jour)
        resp = self._visite(self._corps(1))
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._notes_visite(), 1)
        self.assertFalse(self._etapes_planifier().exists())
        n = Notification.objects.get(
            event_type=EventType.CLIENT_CONTACT_REQUEST, recipient=self.owner)
        self.assertIn("Le client redemande une visite alors qu'une visite est déjà "
                      f"faite le {jour:%d/%m/%Y}", n.body)

    def test_f5_deux_demandes_aux_creneaux_differents_une_seule_etape(self):
        # F5 (revue r4) — en séquence (la concurrence réelle n'est pas
        # testable ici) : la seconde demande reprend l'étape de la première.
        from apps.crm.cadence_signaux import noter_demande_visite_client
        j1, j2 = self._jours(2)
        for jour in (j1, j2):
            noter_demande_visite_client(
                self.lead, devis_id=self.devis.pk, devis_reference='DEV-QJ27-0001',
                creneaux=[{'jour': jour, 'moment': 'matin'}])
        self.assertEqual(self._etapes_planifier().count(), 1)
        self.assertEqual(self._notes_visite(), 2)

    def test_autre_400_sans_jour_refuse(self):
        resp = self._visite({'creneaux': []})
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertNotIn('jour_refuse', resp.data)
