"""VX212 — transparence « pourquoi je reçois ça » + contexte décisionnel.

(a) une notification porte une raison COURTE fermée (`Notification.reason`),
    posée à un sous-ensemble représentatif des sites d'émission ; (b) l'email/
    corps de la demande d'approbation (DemandeAchat, VX99) embarque désormais
    le montant estimé + l'objet (contexte décisionnel), jamais un bouton
    « Approuver » par lien (aucune mutation non-authentifiée n'est introduite
    ici — on ne touche qu'au CORPS du message).
"""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from .models import Notification, NotificationReason
from .types_evenements import EventType

User = get_user_model()


def _make_company(name='VX212 Co'):
    return Company.objects.create(nom=name)


def _make_user(company, username, role_legacy='normal'):
    return User.objects.create_user(
        username=username, password='pw', company=company,
        role_legacy=role_legacy)


class NotifyReasonTests(TestCase):
    """`notify(reason=...)` — persistée si valide, ignorée sinon (jamais une
    exception, jamais un 500)."""

    def setUp(self):
        self.company = _make_company()
        self.user = _make_user(self.company, 'vx212_user')

    def test_valid_reason_is_persisted(self):
        from .services import notify
        n = notify(
            self.user, EventType.LEAD_ASSIGNED, 'Titre', body='corps',
            reason=NotificationReason.MANAGER)
        self.assertEqual(n.reason, NotificationReason.MANAGER)

    def test_unknown_reason_is_silently_ignored(self):
        from .services import notify
        n = notify(
            self.user, EventType.LEAD_ASSIGNED, 'Titre', body='corps',
            reason='invented_reason')
        self.assertEqual(n.reason, '')

    def test_default_reason_is_empty(self):
        from .services import notify
        n = notify(self.user, EventType.LEAD_ASSIGNED, 'Titre', body='corps')
        self.assertEqual(n.reason, '')

    def test_serializer_exposes_reason_label(self):
        from .services import notify
        notify(
            self.user, EventType.LEAD_ASSIGNED, 'Titre', body='corps',
            reason=NotificationReason.ASSIGNE)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        resp = api.get('/api/django/notifications/notifications/')
        self.assertEqual(resp.status_code, 200, resp.content)
        results = resp.data.get('results', resp.data)
        item = results[0]
        self.assertEqual(item['reason'], 'assigne_a_vous')
        self.assertEqual(item['reason_label'], 'Confié à vous')


class LeadAssignedReasonTests(TestCase):
    """Producteur `LEAD_ASSIGNED` (signals.py) → reason='assigne_a_vous'."""

    def test_lead_assignment_carries_reason(self):
        from apps.crm.models import Lead
        company = _make_company('VX212 Lead Co')
        owner = _make_user(company, 'vx212_owner')
        Lead.objects.create(company=company, nom='Lead VX212', owner=owner)
        notif = Notification.objects.filter(
            recipient=owner, event_type=EventType.LEAD_ASSIGNED,
            company=company).first()
        self.assertIsNotNone(notif)
        self.assertEqual(notif.reason, NotificationReason.ASSIGNE)


class ManagerApprovalReasonTests(TestCase):
    """Les boucles `_managers(company)` (automation/installations) posent
    reason='manager' — installations en plus embarque montant+objet dans le
    corps (VX212(b))."""

    def setUp(self):
        self.company = _make_company('VX212 DA Co')
        self.approver = _make_user(self.company, 'vx212_approver', role_legacy='admin')
        self.requester = _make_user(self.company, 'vx212_requester')

    def test_demande_achat_submission_carries_reason_and_context(self):
        from apps.installations.models import DemandeAchat
        from apps.installations.models_demande_achat import DemandeAchatLigne

        da = DemandeAchat.objects.create(
            company=self.company, reference='DA-VX212-1', objet='Onduleurs solaires',
            created_by=self.requester)
        DemandeAchatLigne.objects.create(
            demande=da, designation='Onduleur 5kW', quantite=2, prix_estime=3000)
        Notification.objects.all().delete()

        da.statut = DemandeAchat.Statut.SOUMISE
        da.save()

        notif = Notification.objects.filter(
            recipient=self.approver, event_type=EventType.APPROVAL_REQUESTED
        ).first()
        self.assertIsNotNone(notif)
        self.assertEqual(notif.reason, NotificationReason.MANAGER)
        # VX212(b) — le corps (email ET in-app, même pipeline `notify()`)
        # embarque le montant estimé + l'objet — contexte décisionnel,
        # jamais un bouton « Approuver » par lien email.
        self.assertIn('6 000 DH', ' '.join(notif.body.split()))
        self.assertIn('Onduleurs solaires', notif.body)


class ResolveRecipientsReasonTests(TestCase):
    """`resolve_recipients_reason` : 'regle_de_routage' si une règle active
    existe, sinon 'manager' (repli historique)."""

    def setUp(self):
        self.company = _make_company('VX212 Routing Co')

    def test_sans_regle_seul_le_directeur_est_vise(self):
        """NT-06 — « tous les responsables » n'est plus un défaut."""
        from apps.roles.models import Role

        from .services import resolve_recipients
        role = Role.objects.create(
            company=self.company, nom='Directeur',
            permissions=['passe_outre_directeur', 'roles_gerer'])
        directeur = User.objects.create_user(
            username='vx212_directeur', password='x', company=self.company,
            role=role)
        responsable = _make_user(
            self.company, 'vx212_resp', role_legacy='responsable')
        self.assertEqual(
            list(resolve_recipients(self.company, EventType.STOCK_LOW)),
            [directeur])
        # File commune : l'équipe de décision, puisque personne n'est désigné.
        self.assertIn(responsable, resolve_recipients(
            self.company, EventType.BON_COMMANDE_CREE))

    def test_file_commune_sans_regle_dit_manager(self):
        from .services import resolve_recipients_reason
        reason = resolve_recipients_reason(self.company, EventType.BON_COMMANDE_CREE)
        self.assertEqual(reason, NotificationReason.MANAGER)

    def test_active_rule_gives_routing_reason(self):
        from .models import NotificationRoutingRule
        from .services import resolve_recipients_reason
        NotificationRoutingRule.objects.create(
            company=self.company, event_type=EventType.BON_COMMANDE_CREE,
            target_role='admin', enabled=True)
        reason = resolve_recipients_reason(self.company, EventType.BON_COMMANDE_CREE)
        self.assertEqual(reason, NotificationReason.ROUTING_RULE)


class FollowerReasonTests(TestCase):
    """`notify_followers` (records/services.py) → reason='vous_suivez'."""

    def test_follower_notified_with_reason(self):
        from django.contrib.contenttypes.models import ContentType
        from apps.crm.models import Lead
        from apps.records.services import follow, notify_followers

        company = _make_company('VX212 Follow Co')
        follower = _make_user(company, 'vx212_follower')
        lead = Lead.objects.create(company=company, nom='Lead suivi')
        ct = ContentType.objects.get_for_model(Lead)
        follow(company=company, content_type=ct, object_id=lead.id, user=follower)

        notify_followers(
            content_type=ct, object_id=lead.id, title='Nouvelle note',
            body='Un commentaire', link=f'/crm/leads?lead={lead.id}')

        notif = Notification.objects.filter(recipient=follower).first()
        self.assertIsNotNone(notif)
        self.assertEqual(notif.reason, NotificationReason.FOLLOWING)


class TextesLusParUnePersonneTests(TestCase):
    """Ce qu'une personne lit : l'écriture de la maison, aucun nom de code,
    aucun numéro interne, un texte par famille de types."""

    def setUp(self):
        from apps.crm.models import Client
        self.company = _make_company('Textes Co')
        self.user = _make_user(self.company, 'textes', role_legacy='admin')
        self.client_ = Client.objects.create(
            company=self.company, nom='Bennani', prenom='Karim')

    def ligne(self, event_type):
        return Notification.objects.get(
            recipient=self.user, event_type=event_type)

    def devis(self, reference):
        from apps.ventes.models import Devis
        return Devis.objects.create(
            company=self.company, client=self.client_, reference=reference,
            created_by=self.user, statut=Devis.Statut.ENVOYE)

    def test_ecriture_de_la_maison_quel_que_soit_l_emetteur(self):
        from .serializers import NotificationSerializer
        from .services import notify
        n = notify(
            self.user, EventType.RELANCE_DUE, '1 relance(s) à faire',
            body='2 chantier(s) livré(s) le 2026-07-10, 0 unité(s). Coût : 12 390 MAD. '
                 'Nouvelle date : None. Note : « le 2026-07-10, 3 devis(s) ».',
            phrase='Prévue le 2026-07-10, FAC-2026-07-10.')
        # Le module émetteur retrouve son propre texte en base…
        self.assertEqual(n.title, '1 relance(s) à faire')
        # … et la personne lit un pluriel juste.
        lue = NotificationSerializer(n).data
        self.assertEqual(lue['title'], '1 relance à faire')
        self.assertEqual(
            lue['body'],
            '2 chantiers livrés le 10/07/2026, 0 unité. Coût : 12 390 DH. '
            'Nouvelle date : à préciser. Note : « le 2026-07-10, 3 devis(s) ».')
        self.assertEqual(lue['phrase'], 'Prévue le 10/07/2026, FAC-2026-07-10.')

    def test_l_email_et_le_telephone_lisent_aussi_un_pluriel_juste(self):
        from unittest import mock

        from .services import envoyer_par
        with mock.patch('apps.notifications.services._dispatch_email',
                        return_value=True) as email:
            envoyer_par('email', self.user, EventType.DIGEST,
                        '3 relance(s) à faire', '1 devis(s)', None)
        self.assertEqual(email.call_args.args[1:3],
                         ('3 relances à faire', '1 devis'))

    def test_montant_et_pourcentage_bruts(self):
        from .services import notify
        n = notify(self.user, EventType.RELANCE_DUE, '26.96 % de la production',
                   body='Montant estimé : 50000.0000 DH.')
        self.assertEqual(n.title, '26,96 % de la production')
        self.assertEqual(
            n.body.replace('\u202f', ' ').replace('\xa0', ' '),
            'Montant estimé : 50 000 DH.')

    def test_les_mots_d_une_personne_ne_changent_pas(self):
        from .services import notify
        n = notify(self.user, EventType.CHAT_MENTION, 'Nadia vous cite',
                   body='Voir : None, 2 chose(s) du 2026-07-10')
        self.assertEqual(n.body, 'Voir : None, 2 chose(s) du 2026-07-10')

    def test_devis_expire(self):
        from .signals import devis_expired_receiver
        devis = self.devis('DEV-TXT-1')
        devis_expired_receiver(None, devis, 'envoye')
        n = self.ligne(EventType.DEVIS_EXPIRED)
        self.assertEqual(
            (n.objet, n.phrase, n.body),
            ('Karim Bennani', 'Devis DEV-TXT-1 expiré : client à relancer.',
             'Le devis DEV-TXT-1 a expiré : sa date de validité est passée. '
             'Pensez à relancer le client.'))

    def test_facture_reglee_et_bon_de_commande(self):
        from types import SimpleNamespace

        from .signals import bon_commande_cree_receiver, facture_payee_receiver
        piece = SimpleNamespace(
            pk=7, reference='FAC-TXT-1', created_by=self.user,
            client=self.client_)
        facture_payee_receiver(None, piece, self.company)
        n = self.ligne(EventType.FACTURE_PAYEE)
        self.assertEqual((n.objet, n.phrase), (
            'Karim Bennani', 'Facture FAC-TXT-1 réglée en entier.'))
        piece.reference = 'BC-TXT-1'
        bon_commande_cree_receiver(None, piece, self.company)
        n = self.ligne(EventType.BON_COMMANDE_CREE)
        self.assertEqual((n.objet, n.phrase), (
            'Karim Bennani', 'Bon de commande BC-TXT-1 : matériel à préparer.'))

    def test_ticket_resolu_et_equipement_sans_numero(self):
        from types import SimpleNamespace

        from .signals import equipement_remplace_receiver, ticket_resolu_receiver
        ticket = SimpleNamespace(
            pk=9, reference='SAV-TXT-1', client=self.client_,
            technicien_responsable=self.user)
        ticket_resolu_receiver(None, ticket, self.company, None, 'en_cours')
        n = self.ligne(EventType.SAV_TICKET_RESOLU)
        self.assertEqual(
            (n.objet, n.phrase), ('Karim Bennani', 'Ticket SAV-TXT-1 résolu.'))
        equipement_remplace_receiver(
            None, SimpleNamespace(pk=41, numero_serie=''), ticket,
            self.company, None)
        self.assertEqual(
            self.ligne(EventType.SAV_EQUIPEMENT_REMPLACE).body,
            'Équipement sans numéro de série remplacé (ticket SAV-TXT-1).')

    def test_approbation_demandee_puis_refusee(self):
        from apps.automation.models import AutomationApproval
        demande = AutomationApproval.objects.create(
            company=self.company, description='Remise de 12 %',
            requested_by=self.user)
        demande.status = AutomationApproval.Status.REJECTED
        demande.save()
        n = self.ligne(EventType.APPROVAL_DECIDED)
        self.assertEqual((n.title, n.body), (
            'Demande refusée',
            'Votre demande « Remise de 12 % » a été refusée.'))

    def test_les_libelles_ne_portent_aucun_jargon(self):
        jargon = ('webhook', 'pull', 'MAPE', 'S&OP', 'DTC', 'RIB paie ↔ RH',
                  'Run ', 'Feedback', 'Trust Center', 'géofencing', 'O&M',
                  'feu vert', 'Post social', 'BCF', '⏰')
        fautifs = [str(t.label) for t in EventType
                   if any(mot.lower() in str(t.label).lower() for mot in jargon)]
        self.assertEqual(fautifs, [])
