"""Vitesse des réglages : le nombre de requêtes SQL d'une lecture ne dépend pas
du nombre de lignes, et reste sous un plafond.

Chaque lecture faite par les écrans Paramètres, Automatisations et Notifications
est jouée avec 3 puis 12 lignes de chaque sorte. Le compte doit être le même ;
le plafond arrête une dérive lente."""
import datetime

from django.apps import apps
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from apps.roles.models import Role
from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
from authentication.models import Company

PARAM = '/api/django/parametres/'
AUTO = '/api/django/automation/'
NOTIF = '/api/django/notifications/'

#: Plafond commun, puis les lectures qui en demandent plus (mesuré).
PLAFOND = 8
LECTURES = [PARAM + r for r in (
    '', 'reste-a-regler/', 'messages/', 'audit/', 'audit/sections/',
    'audit/dernieres/', 'envois-clients/', 'document-templates/',
    'tarification/', 'statuts/', 'email-templates/', 'traductions/',
    'traductions/effective/', 'taux-tva/', 'conditions-paiement/',
    'unites-mesure/', 'cadence-relance/?cadence=contact', 'realisations/',
    'gabarits-document/', 'fetes-mobiles/?annee=2027')]
LECTURES += [AUTO + r for r in (
    'rules/', 'rule-versions/', 'runs/', 'approvals/',
    'approval-request-types/', 'approval-requests/', 'approval-delegations/',
    'incoming-webhooks/', 'modeles-catalogue/')]
LECTURES += [NOTIF + r for r in (
    'preferences/', 'routing-rules/', 'working-hours/', 'holidays/',
    'whatsapp-templates/', 'annonces/', 'messages-accueil/', 'chiffres/',
    'defauts-role/')]


def _creer(app, modele, **champs):
    return apps.get_model(app, modele).objects.create(**champs)


def _personne(societe, i):
    return get_user_model().objects.create_user(
        username=f'vit-{i}', password='x', company=societe,
        role=Role.objects.create(
            company=societe, nom=f'Rôle {i}', permissions=['crm_voir']))


def _lignes_parametres(societe, qui, i):
    _creer('parametres', 'TauxTVA', company=societe, code=f't{i}', libelle=f'T {i}', taux=i)
    _creer('parametres', 'ConditionPaiement', company=societe, libelle=f'C {i}', delai_jours=100 + i)
    _creer('parametres', 'UniteMesure', company=societe, code=f'u{i}', libelle=f'U {i}')
    _creer('parametres', 'Realisation', company=societe, titre=f'R {i}', ville='Fès',
           url_page=f'https://exemple.ma/{i}')
    _creer('parametres', 'SettingsAuditLog', company=societe, user=qui,
           section='profil', field='nom', old_value='a', new_value=f'b{i}')
    _creer('parametres', 'TranslationOverride', company=societe, locale='en', key=f'k{i}', value='v')
    _creer('parametres', 'GabaritDocumentCustom', company=societe, code=f'g{i}', nom=f'G {i}', cible='email')


def _lignes_automation(societe, qui, i):
    regle = _creer('automation', 'AutomationRule', company=societe, nom=f'A {i}',
                   trigger_type='lead_stage_changed', action_type='create_activity')
    _creer('automation', 'AutomationStep', rule=regle, action_type='create_activity')
    _creer('automation', 'AutomationRun', company=societe, rule=regle)
    _creer('automation', 'AutomationApproval', company=societe, rule=regle, requested_by=qui, decided_by=qui)
    _creer('automation', 'AutomationRuleVersion', rule=regle, version=50 + i, auteur=qui)
    _creer('automation', 'IncomingWebhookTrigger', company=societe, rule=regle)
    sorte = _creer('automation', 'ApprovalRequestType', company=societe, nom=f'D {i}')
    demande = _creer('automation', 'ApprovalRequest', company=societe, request_type=sorte, demandeur=qui,
                     decided_by=qui)
    _creer('automation', 'ApprovalDecision', request=demande, decided_by=qui, decision='approve')
    jour = timezone.make_aware(datetime.datetime(2026, 1, 5))
    _creer('automation', 'ApprovalDelegation', company=societe, delegant=qui, suppleant=qui,
           date_debut=jour, date_fin=jour)


def _lignes_notifications(societe, qui, i):
    _creer('notifications', 'NotificationRoutingRule', company=societe,
           event_type='devis_accepted', target_user=qui)
    _creer('notifications', 'Holiday', company=societe,
           date=datetime.date(2026, 1, 1) + datetime.timedelta(days=i), nom=f'F {i}')
    _creer('notifications', 'WhatsAppTemplate', company=societe, name=f'w{i}')
    annonce = _creer('notifications', 'Annonce', company=societe, titre=f'N {i}', auteur=qui)
    _creer('notifications', 'AnnonceLecture', company=societe, annonce=annonce, utilisateur=qui)
    _creer('notifications', 'MessageAccueil', company=societe, destinataire=qui, auteur=qui,
           visible_a_partir_de=timezone.make_aware(datetime.datetime(2026, 1, 5)), corps='x')


class VitesseDesReglagesTests(TestCase):
    def setUp(self):
        self.societe = Company.objects.create(nom='Vitesse', slug='vitesse')
        role = Role.objects.create(
            company=self.societe, nom='Directeur', est_systeme=True,
            permissions=list(DIRECTEUR_PERMISSIONS))
        self.api = APIClient()
        self.api.force_authenticate(get_user_model().objects.create_user(
            username='vitesse', password='x', role=role, company=self.societe))

    def _ajouter(self, rangs):
        for i in rangs:
            qui = _personne(self.societe, i)
            for lignes in (_lignes_parametres, _lignes_automation, _lignes_notifications):
                lignes(self.societe, qui, i)

    def _comptes(self):
        comptes = {}
        for route in LECTURES:
            self.assertEqual(self.api.get(route).status_code, 200, route)
            cache.clear()
            with CaptureQueriesContext(connection) as requetes:
                self.api.get(route)
            comptes[route] = len(requetes)
        return comptes

    def test_le_compte_ne_depend_pas_du_nombre_de_lignes(self):
        self._ajouter(range(3))
        avant = self._comptes()
        self._ajouter(range(3, 12))
        apres = self._comptes()
        self.assertEqual({r: (avant[r], n) for r, n in apres.items() if n > avant[r]}, {})
        self.assertEqual({r: n for r, n in apres.items() if n > PLAFOND}, {})
