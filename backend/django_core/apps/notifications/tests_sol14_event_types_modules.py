"""SOL14 — la grille « événement × canaux » suit les modules de la société.

Régler des canaux pour une notification qui ne partira jamais (module éteint,
hors plan, vertical parqué) n'a aucun sens et allongeait l'écran. Ce qui NE
DOIT PAS arriver : masquer un événement dont le module est incertain, ou
perdre un réglage déjà enregistré.
"""
import re
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase

from apps.notifications.models import NotificationPreference
from apps.notifications.types_evenements import (
    POUR_LE_PORTAIL, SANS_EMETTEUR, EventType)
from apps.notifications.module_map import (
    EVENT_TYPE_MODULE, event_types_masques,
)
from apps.notifications.reglages import ADMINISTRATION, FAMILLES
from apps.notifications.services import merged_preferences
from authentication.models import Company
from core import modules as modules_infra
from core.models import ModuleToggle

User = get_user_model()


class TableEventTypeModuleTests(TestCase):
    def test_chaque_event_type_cite_existe(self):
        connus = set(EventType.values)
        morts = sorted(e for e in EVENT_TYPE_MODULE if e not in connus)
        self.assertEqual(morts, [], f'event types inexistants : {morts}')

    def test_chaque_module_cite_existe(self):
        manifests = modules_infra.collect_manifests()
        inconnus = sorted({
            m for m in EVENT_TYPE_MODULE.values() if m not in manifests})
        self.assertEqual(inconnus, [], f'modules inconnus : {inconnus}')

    def test_types_emis_hors_catalogue_catalogues(self):
        """ASOC28 — `fournisseur_candidature` et `trust_center_audit_expire`
        étaient émis hors catalogue : `notify` rendait None."""
        from apps.notifications.models import Notification
        from apps.notifications.module_gating import EVENT_MODULE
        from apps.notifications.services import notify, notify_many

        company = Company.objects.create(nom='ASOC28', slug='asoc28-n')
        admins = [User.objects.create_user(
            username=f'asoc28_admin_{i}', password='x', role_legacy='admin',
            company=company) for i in (1, 2)]
        racine = User.objects.create_superuser(
            username='asoc28_root', password='x', email='asoc28@example.invalid')
        notify_many(admins, 'fournisseur_candidature', 'Candidature',
                    company=company)
        notify(racine, 'trust_center_audit_expire', 'Audit expiré')
        self.assertEqual(Notification.objects.filter(
            event_type='fournisseur_candidature').count(), 2)
        self.assertEqual(Notification.objects.filter(
            recipient=racine, event_type='trust_center_audit_expire').count(), 1)
        self.assertEqual(EVENT_MODULE[EventType.FOURNISSEUR_CANDIDATURE], 'stock')

    def test_les_evenements_transverses_ne_sont_pas_mappes(self):
        """Jamais masquables : ils ne dépendent d'aucun module installable."""
        for event_type in ('digest', 'security_alert', 'approval_requested',
                           'annonce_published', 'snooze_reveil'):
            self.assertNotIn(event_type, EVENT_TYPE_MODULE, event_type)


class GrilleDesPreferencesTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='NOTIF SOL14', slug='sol14-n')
        cls.user = User.objects.create_user(
            username='sol14_notif', password='x', role_legacy='normal',
            company=cls.company)

    def test_sans_module_eteint_la_grille_est_complete(self):
        vus = {ligne['event_type'] for ligne in merged_preferences(self.user)}
        self.assertEqual(
            vus, set(EventType.values) - SANS_EMETTEUR - POUR_LE_PORTAIL
            - set(FAMILLES[ADMINISTRATION]))
        self.assertEqual(event_types_masques(self.company), frozenset())

    def test_aucun_type_sans_emetteur_n_est_propose(self):
        """Relit les sources : chaque type proposé est envoyé quelque part,
        et aucun type déclaré sans émetteur ne l'est."""
        racine = Path(settings.BASE_DIR)
        declarent = {
            'types_evenements.py', 'severity.py', 'module_gating.py',
            'module_map.py', 'liens.py', 'droits.py', 'destinataires.py',
            'traitees.py', 'regroupement.py', 'resume_directeur.py'}
        textes = []
        for dossier in ('apps', 'core', 'authentication'):
            for fichier in (racine / dossier).rglob('*.py'):
                relatif = fichier.relative_to(racine).as_posix()
                if 'test' in relatif or '/migrations/' in relatif or (
                        'apps/notifications/' in relatif
                        and fichier.name in declarent):
                    continue
                textes.append(fichier.read_text(encoding='utf-8'))
        mots = set(re.findall(
            r"(?:EventType|ET|E)\.([A-Z_]+)\b|['\"]([a-z_]+)['\"]",
            '\n'.join(t for t in textes if 'notif' in t)))
        cites = {m for paire in mots for m in paire if m}
        envoyes = {t.value for t in EventType
                   if t.name in cites or t.value in cites}
        vus = {ligne['event_type'] for ligne in merged_preferences(self.user)}
        self.assertEqual(vus - envoyes, set())
        # Seuls restent cités : le défaut d'un service que personne n'appelle,
        # des canaux par défaut, et deux évènements du bus de même nom.
        self.assertEqual(SANS_EMETTEUR & envoyes, {
            EventType.API_TAUX_ERREUR_ELEVE, EventType.CONTRAT_SIGNE,
            EventType.PROJET_STATUT_CHANGE,
            EventType.PORTAIL_DEVIS_PRET, EventType.PORTAIL_FACTURE_ECHUE})

    def test_un_module_eteint_retire_ses_evenements(self):
        ModuleToggle.objects.create(
            company=self.company, module='taches', actif=False)
        vus = {ligne['event_type'] for ligne in merged_preferences(self.user)}
        self.assertNotIn('taches_rappel', vus)
        self.assertNotIn('taches_plan_du_jour', vus)
        # Les événements des autres modules restent proposés.
        self.assertIn('devis_accepted', vus)
        self.assertIn('digest', vus)

    def test_un_evenement_non_mappe_n_est_jamais_masque(self):
        for cle in ('ventes', 'crm', 'stock', 'sav'):
            ModuleToggle.objects.create(
                company=self.company, module=cle, actif=False)
        vus = {ligne['event_type'] for ligne in merged_preferences(self.user)}
        # `devis_accepted` appartient de fait à `ventes`, mais il n'est PAS
        # dans la table : on ne devine pas par préfixe, donc on ne masque pas.
        self.assertIn('devis_accepted', vus)

    def test_un_reglage_deja_enregistre_reste_en_base(self):
        NotificationPreference.objects.create(
            user=self.user, company=self.company,
            event_type='scm_previsions_generees', in_app=False, email=True)
        ModuleToggle.objects.create(
            company=self.company, module='scm', actif=False)
        merged_preferences(self.user)
        pref = NotificationPreference.objects.get(
            user=self.user, event_type='scm_previsions_generees')
        self.assertTrue(pref.email)
        self.assertFalse(pref.in_app)

    def test_sans_societe_rien_n_est_masque(self):
        self.assertEqual(event_types_masques(None), frozenset())


class CleesPropresDesAlertesTests(TestCase):
    """ASOC20 — ces deux alertes ont leur propre clé : couper
    « Récapitulatif » (``digest``) ne les tait plus."""

    def test_coherence_et_contrat_portail_ont_leur_cle(self):
        from apps.notifications.models import Notification
        from apps.notifications.module_gating import EVENT_MODULE
        from apps.notifications.services import notify
        from apps.notifications.severity import is_action, severity_of

        company = Company.objects.create(nom='ASOC20', slug='asoc20-n')
        admin = User.objects.create_user(
            username='asoc20_admin', password='x', role_legacy='admin',
            company=company)
        NotificationPreference.objects.create(
            user=admin, company=company, event_type='digest', in_app=False,
            email=False, whatsapp=False, push=False)
        for cle in ('coherence_violation', 'sav_demande_contrat_portail'):
            notify(admin, cle, f'Alerte {cle}', company=company)
        self.assertEqual(Notification.objects.filter(recipient=admin).count(), 2)
        self.assertTrue(is_action('sav_demande_contrat_portail'))
        self.assertEqual(severity_of('coherence_violation'), 'normal')
        self.assertEqual(
            EVENT_MODULE[EventType.SAV_DEMANDE_CONTRAT_PORTAIL], 'sav')
