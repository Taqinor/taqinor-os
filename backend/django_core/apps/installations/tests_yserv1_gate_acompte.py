"""
YSERV1 — Gate « acompte encaissé » avant planification (override responsable
journalisé).

Couvre :
  * toggle OFF (défaut) : passage à PLANIFIE inchangé, byte-identique ;
  * toggle ON, sans facture d'acompte payée : passage à PLANIFIE refusé (400,
    message clair) ;
  * toggle ON, avec facture d'acompte payée : passage à PLANIFIE autorisé ;
  * override responsable avec motif obligatoire : la planification passe et
    une note apparaît dans le chatter `InstallationActivity` ;
  * sans devis lié : jamais bloqué (rien à vérifier) ;
  * multi-tenant : le toggle et les factures restent scopés société.

Run :
    python manage.py test apps.installations.tests_yserv1_gate_acompte -v2
"""
import datetime
import itertools
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead
from apps.ventes.models import Devis, Facture, Paiement
from apps.installations.models import Installation, InstallationActivity
from apps.installations.services import create_installation_from_devis
from apps.parametres.models import CompanyProfile

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations'


def make_company(slug=None, nom=None):
    from authentication.models import Company
    n = next(_seq)
    company, _ = Company.objects.get_or_create(
        slug=slug or f'yserv1-co-{n}', defaults={'nom': nom or f'Co {n}'})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_user(company, role='responsable', username=None):
    return User.objects.create_user(
        username=username or f'yserv1-{next(_seq)}', password='x',
        role_legacy=role, company=company)


def make_chantier_avec_devis(company, user):
    n = next(_seq)
    client = Client.objects.create(
        company=company, nom='Site', prenom='Client',
        email=f'yserv1-{company.id}-{n}@example.invalid')
    lead = Lead.objects.create(
        company=company, nom='Site', prenom='Client', stage='SIGNED')
    devis = Devis.objects.create(
        company=company, reference=f'DEV-{company.id}-{n}', client=client,
        lead=lead, statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'))
    inst, _ = create_installation_from_devis(devis, user, company)
    # ACHT2 — « Planifié » suit « Matériel commandé » (un pas à la fois).
    Installation.objects.filter(pk=inst.pk).update(
        statut=Installation.Statut.MATERIEL_COMMANDE)
    inst.refresh_from_db()
    return inst, devis, client


def make_facture_acompte(company, devis, client, payee=True):
    facture = Facture.objects.create(
        company=company, devis=devis, client=client,
        type_facture=Facture.TypeFacture.ACOMPTE,
        statut=Facture.Statut.PAYEE if payee else Facture.Statut.EMISE,
        reference=f'FAC-{next(_seq)}', montant_ttc=Decimal('1000'))
    if payee:  # AARG3 — « payée » = réellement encaissée (un Paiement réel)
        Paiement.objects.create(
            company=company, facture=facture, montant=Decimal('1000'),
            date_paiement=facture.date_emission, mode='virement')
    return facture


class ToggleOffTests(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = auth(self.user)
        self.inst, self.devis, self.client_ = make_chantier_avec_devis(
            self.company, self.user)

    def test_planification_inchangee_toggle_off(self):
        r = self.api.patch(
            f'{BASE}/chantiers/{self.inst.id}/',
            {'statut': Installation.Statut.PLANIFIE}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.PLANIFIE)


class ToggleOnSansAcompteTests(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = auth(self.user)
        self.inst, self.devis, self.client_ = make_chantier_avec_devis(
            self.company, self.user)
        profil = CompanyProfile.get(self.company)
        profil.exiger_acompte_avant_planification = True
        profil.save(update_fields=['exiger_acompte_avant_planification'])

    def test_planification_refusee_sans_acompte(self):
        r = self.api.patch(
            f'{BASE}/chantiers/{self.inst.id}/',
            {'statut': Installation.Statut.PLANIFIE}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.inst.refresh_from_db()
        self.assertNotEqual(self.inst.statut, Installation.Statut.PLANIFIE)

    def test_planification_refusee_facture_non_payee(self):
        make_facture_acompte(
            self.company, self.devis, self.client_, payee=False)
        r = self.api.patch(
            f'{BASE}/chantiers/{self.inst.id}/',
            {'statut': Installation.Statut.PLANIFIE}, format='json')
        self.assertEqual(r.status_code, 409, r.data)

    def test_planification_autorisee_avec_acompte_paye(self):
        make_facture_acompte(self.company, self.devis, self.client_)
        r = self.api.patch(
            f'{BASE}/chantiers/{self.inst.id}/',
            {'statut': Installation.Statut.PLANIFIE}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.PLANIFIE)

    def test_override_responsable_avec_motif(self):
        r = self.api.patch(
            f'{BASE}/chantiers/{self.inst.id}/',
            {'statut': Installation.Statut.PLANIFIE,
             'motif_override_acompte': 'Client VIP, accord verbal'},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.PLANIFIE)
        notes = InstallationActivity.objects.filter(
            installation=self.inst,
            body__icontains='Planifié sans acompte')
        self.assertEqual(notes.count(), 1)
        self.assertIn('Client VIP', notes.first().body)

    def test_override_sans_motif_refuse(self):
        r = self.api.patch(
            f'{BASE}/chantiers/{self.inst.id}/',
            {'statut': Installation.Statut.PLANIFIE,
             'motif_override_acompte': '   '}, format='json')
        self.assertEqual(r.status_code, 409, r.data)

    def test_liste_assistant_bloque_par_le_seul_acompte(self):
        """Copilote vague 2 (CHTA3) — date, technicien et pose datée posés :
        aucun blocage SQL, mais l'acompte exigé n'est pas encaissé → la vue
        « bloques » le liste avec ``acompte_non_encaisse`` (et la fiche le
        dit : exigé, non encaissé)."""
        import datetime

        from apps.installations.models import Intervention
        jour = datetime.date.today() + datetime.timedelta(days=5)
        Installation.objects.filter(pk=self.inst.pk).update(date_pose_prevue=jour)
        Intervention.objects.create(
            company=self.company, installation=self.inst, created_by=self.user,
            type_intervention=Intervention.Type.POSE, date_prevue=jour,
            technicien=self.user)
        r = self.api.get(f'{BASE}/chantiers/assistant/', {'vue': 'bloques'})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['total'], 1)
        ligne = r.data['lignes'][0]
        self.assertEqual(ligne['id'], self.inst.id)
        self.assertEqual(ligne['blocages'], ['acompte_non_encaisse'])
        self.assertEqual(ligne['a_faire'], 'encaisser_acompte')
        make_facture_acompte(self.company, self.devis, self.client_)
        r = self.api.get(f'{BASE}/chantiers/assistant/', {'vue': 'bloques'})
        self.assertEqual(r.data['total'], 0)

    def test_planifier_pose_assistant_sans_passe_outre(self):
        """Copilote vague 2 (CHTA5) — la garde d'acompte de l'écran s'applique
        à ``planifier-pose`` (409 `date_prevue` nommé, rien d'écrit) et aucun
        motif de passe-outre n'y entre ; acompte encaissé : la pose est créée
        et le statut du chantier ne bouge pas."""
        import datetime

        from apps.installations.models import Intervention
        url = f'{BASE}/chantiers/{self.inst.id}/planifier-pose/'
        jour = (datetime.date.today() + datetime.timedelta(days=7)).isoformat()
        r = self.api.post(url, {'date_pose_prevue': jour}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual((r.data['field'], r.data['code']),
                         ('date_prevue', 'acompte_non_encaisse'))
        self.inst.refresh_from_db()
        self.assertIsNone(self.inst.date_pose_prevue)
        self.assertFalse(Intervention.objects.filter(installation=self.inst).exists())
        r = self.api.post(url, {'date_pose_prevue': jour,
                                'motif_override_acompte': 'Client VIP'}, format='json')
        self.assertEqual(r.status_code, 400, r.data)
        make_facture_acompte(self.company, self.devis, self.client_)
        r = self.api.post(url, {'date_pose_prevue': jour}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(Intervention.objects.filter(
            installation=self.inst, type_intervention=Intervention.Type.POSE).exists())
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.MATERIEL_COMMANDE)
        self.assertEqual(r.data['acompte'], {'exige': True, 'encaisse': True})

    def test_patch_dater_pose_refusee_sans_acompte(self):
        """ACSV12 (C-ACSV-133) — dater par PATCH une pose sans acompte
        encaissé : 409 `date_prevue`, date nulle ; avec motif : 200 + note ;
        faire d'une intervention datée une pose : même 409.
        ROUGE AVANT : 200."""
        import datetime

        from apps.installations.models import Intervention
        pose = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE, created_by=self.user)
        jour = (datetime.date.today() + datetime.timedelta(days=7)).isoformat()
        url = f'{BASE}/interventions/{pose.id}/'
        r = self.api.patch(url, {'date_prevue': jour}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('date_prevue', r.data)
        pose.refresh_from_db()
        self.assertIsNone(pose.date_prevue)
        r = self.api.patch(url, {'date_prevue': jour, 'motif_override_acompte': 'Client VIP'},
                           format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(InstallationActivity.objects.filter(
            installation=self.inst, body__contains='pose planifiée sans acompte').exists())
        controle = Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='controle',
            created_by=self.user, date_prevue=datetime.date.today())
        r = self.api.patch(f'{BASE}/interventions/{controle.id}/',
                           {'type_intervention': Intervention.Type.POSE}, format='json')
        self.assertEqual(r.status_code, 409, r.data)


class SansDevisLieTests(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = auth(self.user)
        profil = CompanyProfile.get(self.company)
        profil.exiger_acompte_avant_planification = True
        profil.save(update_fields=['exiger_acompte_avant_planification'])
        self.inst = Installation.objects.create(
            company=self.company, reference=f'INST-{next(_seq)}',
            # ACHT2 — « Planifié » suit « Matériel commandé ».
            statut=Installation.Statut.MATERIEL_COMMANDE)

    def test_sans_devis_jamais_bloque(self):
        r = self.api.patch(
            f'{BASE}/chantiers/{self.inst.id}/',
            {'statut': Installation.Statut.PLANIFIE}, format='json')
        self.assertEqual(r.status_code, 200, r.data)


class IsolationSocieteTests(TestCase):
    def test_toggle_scope_societe(self):
        co1 = make_company()
        co2 = make_company()
        profil1 = CompanyProfile.get(co1)
        profil1.exiger_acompte_avant_planification = True
        profil1.save(update_fields=['exiger_acompte_avant_planification'])
        profil2 = CompanyProfile.get(co2)
        self.assertFalse(profil2.exiger_acompte_avant_planification)


class ToutesLesVoiesDeDatationTests(TestCase):
    """La première date d'une pose passe la même garde par toutes les voies."""

    def setUp(self):
        from apps.roles.models import Role
        self.company = make_company()
        self.user = make_user(self.company)
        role = Role.objects.create(
            company=self.company, nom='Directeur', est_systeme=True,
            permissions=['passe_outre_directeur', 'installation_voir',
                         'installation_gerer', 'intervention_gerer',
                         'technicien_assign'])
        self.directeur = make_user(self.company)
        self.directeur.role = role
        self.directeur.save(update_fields=['role'])
        self.inst, self.devis, self.client_ = make_chantier_avec_devis(
            self.company, self.user)
        profil = CompanyProfile.get(self.company)
        profil.exiger_acompte_avant_planification = True
        profil.save(update_fields=['exiger_acompte_avant_planification'])
        self.url = f'{BASE}/chantiers/{self.inst.id}/'
        self.jour = (datetime.date.today() + datetime.timedelta(days=7)).isoformat()

    def _refuse(self, r):
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('acompte', str(r.data))
        self.inst.refresh_from_db()
        self.assertIsNone(self.inst.date_pose_prevue)

    def test_date_seule_par_planifier_pose_refusee(self):
        self._refuse(auth(self.user).post(
            f'{self.url}planifier-pose/',
            {'date_pose_prevue': self.jour, 'creer_intervention': False},
            format='json'))

    def test_premiere_date_sur_la_fiche_refusee_puis_motif_note(self):
        self._refuse(auth(self.user).patch(
            self.url, {'date_pose_prevue': self.jour}, format='json'))
        r = auth(self.user).patch(
            self.url, {'date_pose_prevue': self.jour,
                       'motif_override_acompte': 'Accord verbal'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(InstallationActivity.objects.filter(
            installation=self.inst, body__icontains='Accord verbal').count(), 1)

    def test_le_directeur_passe_outre_une_seule_trace(self):
        from apps.audit.models import AuditLog
        url = f'{self.url}planifier-pose/'
        r = auth(self.directeur).post(url, {'date_pose_prevue': self.jour},
                                      format='json')
        self._refuse(r)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        avant = AuditLog.objects.filter(company=self.company,
                                        detail__icontains='acompte').count()
        r = auth(self.directeur).post(url, {'date_pose_prevue': self.jour},
                                      format='json',
                                      HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(AuditLog.objects.filter(
            company=self.company, detail__icontains='acompte').count(), avant + 1)
