"""NTUX7 — Tests de la corbeille transverse 30 jours (`apps.trash`).

Couvre : journalisation par l'ÉVÉNEMENT `record_soft_deleted` (l'émetteur ne
connaît pas la corbeille), société posée côté serveur + isolation multi-société,
garde Directeur/Admin de l'écran `/parametres/corbeille`, restauration via le
restaurateur enregistré par l'app cible PUIS via le repli générique, journal en
lecture seule, et purge de rétention.

Le lead CRM sert de cible RÉELLE (critère d'acceptation NTUX7 : « archiver un
lead puis le restaurer depuis la corbeille redonne l'état exact ») — arête
test→domaine assumée, le code de PRODUCTION de `apps.trash` n'importe aucune
app métier (la cible est résolue par `contenttypes`).
"""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Lead
from apps.roles.models import Role
from authentication.models import Company
from core.events import record_soft_deleted

from . import registry
from .models import RETENTION_JOURS, ElementSupprime
from .services import RestaurationImpossible, purger_expires, restaurer

User = get_user_model()


def make_company(slug, nom):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def make_user(company, username, role_legacy='normal'):
    return User.objects.create_user(
        username=username, password='x', company=company, role_legacy=role_legacy)


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def rows(resp):
    data = resp.data
    return data['results'] if isinstance(data, dict) and 'results' in data else data


def archiver(lead, user=None, **extra):
    """Simule ce que fera une app émettrice : soft-delete + émission (ASUP10 —
    la corbeille ne connaît que la suppression, jamais l'archivage)."""
    lead.is_deleted = True
    lead.save(update_fields=['is_deleted'])
    record_soft_deleted.send(
        sender=type(lead), instance=lead, company=lead.company, user=user, **extra)
    return lead


class CorbeilleBase(TestCase):
    BASE = '/api/django/trash/corbeille/'

    def setUp(self):
        self._registre = dict(registry._RESTAURATEURS)
        self.co_a = make_company('trash-a', 'Trash A')
        self.co_b = make_company('trash-b', 'Trash B')
        self.directeur = make_user(self.co_a, 'trash-directeur', role_legacy='responsable')
        self.commercial = make_user(self.co_a, 'trash-com', role_legacy='normal')
        self.directeur_b = make_user(self.co_b, 'trash-b-directeur', role_legacy='responsable')
        self.lead = Lead.objects.create(company=self.co_a, nom='Alaoui')

    def tearDown(self):
        # Le registre est un état de PROCESSUS : un test qui enregistre un
        # restaurateur ne doit pas contaminer les suivants — ni effacer ceux
        # que les apps posent dans leur ``ready()`` (crm.lead, calepinage).
        registry._RESTAURATEURS.clear()
        registry._RESTAURATEURS.update(self._registre)


class JournalisationTests(CorbeilleBase):
    def test_evenement_cree_une_entree_de_corbeille(self):
        archiver(self.lead, user=self.directeur,
                 type_libelle='Lead', libelle='Alaoui', donnees={'ville': 'Rabat'})
        element = ElementSupprime.objects.get()
        self.assertEqual(element.company, self.co_a)
        self.assertEqual(element.object_id, self.lead.pk)
        self.assertEqual(element.cle_modele, 'crm.lead')
        self.assertEqual(element.type_libelle, 'Lead')
        self.assertEqual(element.libelle_snapshot, 'Alaoui')
        self.assertEqual(element.donnees_snapshot, {'ville': 'Rabat'})
        self.assertEqual(element.supprime_par, self.directeur)
        self.assertIsNone(element.restaure_le)

    def test_expiration_a_trente_jours(self):
        archiver(self.lead)
        element = ElementSupprime.objects.get()
        ecart = element.expire_le - element.supprime_le
        self.assertEqual(ecart, timedelta(days=RETENTION_JOURS))

    def test_libelles_par_defaut_depuis_la_cible(self):
        archiver(self.lead)
        element = ElementSupprime.objects.get()
        self.assertEqual(element.libelle_snapshot, str(self.lead))
        self.assertTrue(element.type_libelle)

    def test_reemission_ne_duplique_pas_lentree(self):
        archiver(self.lead)
        archiver(self.lead)
        self.assertEqual(ElementSupprime.objects.count(), 1)

    def test_lead_anonymise_libelle_caviarde(self):
        """ASUP67 — l'anonymisation (« Anonymiser (RGPD) ») caviarde l'entrée de corbeille du lead : ni nom ni
        téléphone dans le libellé, le snapshot ni ``GET trash/`` ; l'entrée reste restaurable."""
        from apps.crm.dsr_provider import anonymiser_lead
        lead = Lead.objects.create(company=self.co_a, nom='Karim', prenom='B.', telephone='0612345678')
        lead.soft_delete(user=self.directeur, donnees={'telephone': '0612345678', 'nom': 'Karim'})
        archiver(self.lead)
        autre = ElementSupprime.objects.get(object_id=self.lead.pk)
        self.assertIn('Karim', ElementSupprime.objects.get(object_id=lead.pk).libelle_snapshot)
        with self.captureOnCommitCallbacks(execute=True):
            anonymiser_lead(self.co_a, Lead.all_objects.get(pk=lead.pk), motif='essai ASUP67')
        element = ElementSupprime.objects.get(object_id=lead.pk)  # persistance : relu en base
        self.assertEqual(element.libelle_snapshot, 'Lead anonymisé')
        self.assertEqual(element.donnees_snapshot, {})
        self.assertIsNone(element.restaure_le)
        autre.refresh_from_db()
        self.assertEqual(autre.libelle_snapshot, str(self.lead))  # le lead voisin n'est pas touché
        corps = auth(self.directeur).get(self.BASE).content.decode()
        self.assertNotIn('Karim', corps)
        self.assertNotIn('0612345678', corps)
        restaurer(element, user=self.directeur)
        self.assertFalse(Lead.all_objects.get(pk=lead.pk).is_deleted)

    def test_lead_anonymise_caviarde_restaurees_et_deletion_record(self):
        """ASUP68 — supprimé, restauré, re-supprimé puis anonymisé : ni les entrées de corbeille (restaurées
        comprises) ni les ``DeletionRecord`` du lead ne gardent son nom. Mutant : remettre le filtre
        ``restaure_le__isnull=True`` ⇒ échec."""
        from apps.crm.dsr_provider import anonymiser_lead
        from core.models import DeletionRecord
        lead = Lead.objects.create(company=self.co_a, nom='Karim', prenom='B.', telephone='0612345678')
        lead.soft_delete(user=self.directeur, donnees={'nom': 'Karim'})
        Lead.all_objects.get(pk=lead.pk).restore()
        Lead.objects.get(pk=lead.pk).soft_delete(user=self.directeur, donnees={'nom': 'Karim'})
        self.assertTrue(ElementSupprime.objects.filter(object_id=lead.pk, restaure_le__isnull=False).exists())
        with self.captureOnCommitCallbacks(execute=True):
            anonymiser_lead(self.co_a, Lead.all_objects.get(pk=lead.pk), motif='essai ASUP68')
        elements = ElementSupprime.objects.filter(object_id=lead.pk)  # persistance : relu en base
        self.assertGreaterEqual(elements.count(), 2)
        self.assertEqual({e.libelle_snapshot for e in elements}, {'Lead anonymisé'})
        records = DeletionRecord.objects.filter(company=self.co_a, object_id=lead.pk, content_type__model='lead')
        self.assertTrue(records.exists())
        self.assertEqual({r.label for r in records}, {'Lead anonymisé'})
        self.assertFalse(elements.filter(restaure_le__isnull=True).exclude(libelle_snapshot='Lead anonymisé'))

    def test_anonymisation_efface_le_nom_des_pieces_en_corbeille(self):
        """DT-08 (critique C3) — la pièce retirée d'un lead ou d'un client ne
        garde pas son nom en corbeille après l'anonymisation ; le voisin, si."""
        from apps.crm.dsr_provider import anonymiser_client, anonymiser_lead
        from apps.crm.models import Client
        from apps.records.corbeille_pieces import retirer
        from apps.records.models import Attachment
        from core.models import DeletionRecord

        def retiree(fiche):
            piece = Attachment.objects.create(
                company=self.co_a, content_type=ContentType.objects.get_for_model(type(fiche)),
                object_id=fiche.pk, file_key='attachments/x.pdf', filename='CIN Karim.pdf')
            retirer(piece, self.directeur)
            return piece.pk
        lead = Lead.objects.create(company=self.co_a, nom='Karim')
        client = Client.objects.create(company=self.co_a, nom='Karim')
        siennes, voisine = [retiree(lead), retiree(client)], retiree(self.lead)
        with self.captureOnCommitCallbacks(execute=True):
            anonymiser_lead(self.co_a, lead, motif='essai C3')
            anonymiser_client(self.co_a, client, motif='essai C3')
        pieces = dict(company=self.co_a, content_type__model='attachment')
        for pk in siennes:
            self.assertNotIn('Karim', ElementSupprime.objects.get(object_id=pk, **pieces).libelle_snapshot)
            self.assertNotIn('Karim', DeletionRecord.objects.get(object_id=pk, **pieces).label)
        self.assertIn('Alaoui', ElementSupprime.objects.get(object_id=voisine, **pieces).libelle_snapshot)

    def test_emission_sans_company_est_ignoree(self):
        record_soft_deleted.send(sender=Lead, instance=None, company=None)
        self.assertEqual(ElementSupprime.objects.count(), 0)

    def test_enf17_supprime_par_lecture_seule_jamais_ecrit(self):
        """ENF17 — un compte d'une autre société posté en ``supprime_par`` n'est
        jamais écrit (borné société s'il redevient inscriptible)."""
        from types import SimpleNamespace

        from .serializers import ElementSupprimeSerializer
        ctx = {'request': SimpleNamespace(user=self.directeur)}
        ser = ElementSupprimeSerializer(
            data={'supprime_par': self.directeur_b.pk}, partial=True,
            context=ctx)
        self.assertTrue(ser.is_valid(), ser.errors)
        self.assertNotIn('supprime_par', ser.validated_data)
        self.assertIn('supprime_par',
                      ElementSupprimeSerializer.same_company_fields)


class CorbeilleApiTests(CorbeilleBase):
    def test_liste_reservee_directeur_admin(self):
        archiver(self.lead)
        self.assertEqual(auth(self.commercial).get(self.BASE).status_code, 403)
        self.assertEqual(auth(self.directeur).get(self.BASE).status_code, 200)

    def test_isolation_multi_societe(self):
        archiver(self.lead)
        resp = auth(self.directeur_b).get(self.BASE)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(len(rows(resp)), 0)

    def test_filtre_par_type_et_par_date(self):
        archiver(self.lead, type_libelle='Lead')
        autre = Lead.objects.create(company=self.co_a, nom='Bennani')
        archiver(autre, type_libelle='Devis')
        api = auth(self.directeur)
        self.assertEqual(len(rows(api.get(self.BASE, {'type': 'Lead'}))), 1)
        demain = (timezone.now() + timedelta(days=1)).isoformat()
        self.assertEqual(len(rows(api.get(self.BASE, {'depuis': demain}))), 0)

    def test_parametres_de_requete_hors_schema_400(self):
        """ENF11 nocturne : le décalage +20:24 (Postgres n'accepte que
        ±15:59) et les années extrêmes faisaient un 500 ; ordering et
        restaures hors énumération = 400 nommant le paramètre."""
        archiver(self.lead)
        api = auth(self.directeur)
        for requete in (
                {'depuis': 'pas-une-date'},
                {'ordering': 'zzz'},
                {'ordering': 'donnees_snapshot'},
                {'restaures': 'peut-etre'}):
            resp = api.get(self.BASE, requete)
            self.assertEqual(resp.status_code, 400, (requete, resp.content))
            self.assertIn(next(iter(requete)), resp.json())
        # Dates valides hors 1970-2100 : ramenées à la borne, jamais refusées.
        resp = api.get(self.BASE, {'depuis': '4901-01-04T02:19:12Z'})
        self.assertEqual((resp.status_code, len(rows(resp))), (200, 0))
        resp = api.get(self.BASE, {'jusqua': '3422-10-02T19:20:22.0+20:24'})
        self.assertEqual((resp.status_code, len(rows(resp))), (200, 1))
        resp = api.get(self.BASE, {'jusqua': '1900-01-01'})
        self.assertEqual((resp.status_code, len(rows(resp))), (200, 0))
        for requete in ({'ordering': '-supprime_le'}, {'restaures': 'false'},
                        {'depuis': '2020-01-01'},
                        {'jusqua': '2099-01-01T00:00:00+02:00'},
                        {'page': '8130654409940161338'}):
            resp = api.get(self.BASE, requete)
            self.assertIn(resp.status_code, (200, 404), (requete, resp.content))
        self.assertEqual(
            api.get(self.BASE, {'page_size': '-7987'}).status_code, 200)

    def test_journal_en_lecture_seule(self):
        archiver(self.lead)
        element = ElementSupprime.objects.get()
        api = auth(self.directeur)
        self.assertEqual(api.post(self.BASE, {}, format='json').status_code, 405)
        self.assertEqual(api.delete(f'{self.BASE}{element.pk}/').status_code, 405)
        self.assertEqual(
            api.patch(f'{self.BASE}{element.pk}/', {'type_libelle': 'X'},
                      format='json').status_code, 405)

    def test_allow_de_la_liste_sans_post(self):
        # CI #1003 (fuzz « Invalid Allow header ») — la liste n'annonce pas
        # POST (`create` répond 405, exclu du schéma) ; `restaurer/` le sert.
        archiver(self.lead)
        element = ElementSupprime.objects.get()
        api = auth(self.directeur)
        resp = api.options(self.BASE)
        self.assertEqual(resp.status_code, 200)
        allow = {m.strip() for m in resp['Allow'].split(',')}
        self.assertEqual(allow, {'GET', 'HEAD', 'OPTIONS'})
        self.assertNotIn('POST', api.post(self.BASE, {}, format='json')['Allow'])
        allow_restaurer = api.options(f'{self.BASE}{element.pk}/restaurer/')['Allow']
        self.assertIn('POST', allow_restaurer)

    def test_restaurer_remet_la_cible_active(self):
        archiver(self.lead, user=self.directeur)
        element = ElementSupprime.objects.get()
        resp = auth(self.directeur).post(f'{self.BASE}{element.pk}/restaurer/')
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.data['restaure'])
        self.lead.refresh_from_db()
        self.assertFalse(self.lead.is_deleted)
        element.refresh_from_db()
        self.assertIsNotNone(element.restaure_le)
        # L'entrée quitte la corbeille active mais reste au journal.
        self.assertEqual(len(rows(auth(self.directeur).get(self.BASE))), 0)
        self.assertEqual(
            len(rows(auth(self.directeur).get(self.BASE, {'restaures': '1'}))), 1)

    def test_piece_jointe_rendue_a_sa_fiche_par_la_corbeille(self):
        """DT-08 (critique C1) — « Restaurer » depuis la corbeille remet la pièce
        d'un lead et d'un client sur sa fiche, pas seulement l'entrée fermée."""
        from apps.crm.models import Client
        from apps.records.corbeille_pieces import retirer
        from apps.records.models import Attachment
        for fiche in (self.lead, Client.objects.create(company=self.co_a, nom='Fassi')):
            piece = Attachment.objects.create(
                company=self.co_a, content_type=ContentType.objects.get_for_model(type(fiche)),
                object_id=fiche.pk, file_key='attachments/cin.pdf', filename='cin.pdf')
            self.assertTrue(retirer(piece, self.directeur))
            element = ElementSupprime.objects.get(object_id=piece.pk, content_type__model='attachment')
            resp = auth(self.directeur).post(f'{self.BASE}{element.pk}/restaurer/')
            self.assertEqual(resp.status_code, 200, resp.data)
            self.assertTrue(Attachment.objects.filter(pk=piece.pk).exists())
            element.refresh_from_db()
            self.assertIsNotNone(element.restaure_le)

    def test_restaurer_refuse_a_un_commercial(self):
        archiver(self.lead)
        element = ElementSupprime.objects.get()
        resp = auth(self.commercial).post(f'{self.BASE}{element.pk}/restaurer/')
        self.assertEqual(resp.status_code, 403)

    def test_restaurer_refuse_une_seconde_fois(self):
        archiver(self.lead)
        element = ElementSupprime.objects.get()
        api = auth(self.directeur)
        self.assertEqual(api.post(f'{self.BASE}{element.pk}/restaurer/').status_code, 200)
        # ENF11 : refus d'ÉTAT = 409 (même corps {"detail": …}), pas 400.
        resp = api.post(f'{self.BASE}{element.pk}/restaurer/')
        self.assertEqual(resp.status_code, 409)
        self.assertIn('déjà été restauré', resp.json()['detail'])

    def test_restaurer_refuse_une_entree_dune_autre_societe(self):
        archiver(self.lead)
        element = ElementSupprime.objects.get()
        resp = auth(self.directeur_b).post(f'{self.BASE}{element.pk}/restaurer/')
        self.assertEqual(resp.status_code, 404)

    def test_restaurer_creates_an_audit_entry(self):
        """NTUX38 — traçabilité audit (modèle `audit.AuditLog` existant)."""
        from apps.audit.models import AuditLog

        archiver(self.lead, type_libelle='Lead')
        element = ElementSupprime.objects.get()
        dernier = AuditLog.objects.order_by('-id').values_list(
            'id', flat=True).first() or 0
        resp = auth(self.directeur).post(f'{self.BASE}{element.pk}/restaurer/')
        self.assertEqual(resp.status_code, 200, resp.data)
        # Une restauration écrit DEUX traces distinctes et toutes deux
        # voulues : la trace CRUD automatique du Lead ré-enregistré
        # (``apps.audit.signals`` suit ``crm.Lead``) et, EN PLUS, la trace
        # NTUX38 de l'action corbeille. On verrouille donc celle qui appartient
        # à NTUX38 — jamais le total, qui interdirait toute autre trace légitime.
        nouvelles = list(AuditLog.objects.filter(id__gt=dernier))
        corbeille = [e for e in nouvelles
                     if 'corbeille' in (e.detail or '').lower()]
        self.assertEqual(len(corbeille), 1, [e.detail for e in nouvelles])
        entry = corbeille[0]
        self.assertEqual(entry.user, self.directeur)
        self.assertEqual(entry.company, self.co_a)


class NTUX24ExportXlsxTests(CorbeilleBase):
    """NTUX24 — export .xlsx du journal de corbeille (audit de rétention)."""

    def test_enf11_borne_vide_refusee_400(self):
        """ENF11 — `?jusqua=` / `?depuis=` vides ne sont plus ignorés (400)."""
        api = auth(self.directeur)
        for param in ('jusqua', 'depuis'):
            self.assertEqual(
                api.get(f'{self.BASE}export-xlsx/', {param: ''}).status_code, 400)
            self.assertEqual(api.get(self.BASE, {param: ''}).status_code, 400)

    def test_export_xlsx_forbidden_for_commercial(self):
        resp = auth(self.commercial).get(f'{self.BASE}export-xlsx/')
        self.assertEqual(resp.status_code, 403)

    def test_export_xlsx_reflects_the_same_filters_as_list(self):
        archiver(self.lead, type_libelle='Lead')
        autre = Lead.objects.create(company=self.co_a, nom='Bennani')
        archiver(autre, type_libelle='Devis')
        resp = auth(self.directeur).get(f'{self.BASE}export-xlsx/', {'type': 'Lead'})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(
            resp['Content-Type'],
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        from openpyxl import load_workbook
        import io
        wb = load_workbook(io.BytesIO(resp.content))
        ws = wb.active
        self.assertEqual(ws.max_row, 2)  # en-tête + 1 seule ligne (filtre type=Lead)
        header = [c.value for c in ws[1]]
        self.assertEqual(
            header, ['Type', 'Libellé', 'Supprimé par', 'Supprimé le', 'Expire le', 'Statut'])
        self.assertEqual(ws.cell(row=2, column=1).value, 'Lead')
        self.assertEqual(ws.cell(row=2, column=6).value, 'Actif')

    def test_export_xlsx_marks_a_restored_row(self):
        archiver(self.lead, user=self.directeur, type_libelle='Lead')
        element = ElementSupprime.objects.get()
        auth(self.directeur).post(f'{self.BASE}{element.pk}/restaurer/')
        resp = auth(self.directeur).get(f'{self.BASE}export-xlsx/', {'restaures': '1'})
        from openpyxl import load_workbook
        import io
        wb = load_workbook(io.BytesIO(resp.content))
        ws = wb.active
        self.assertEqual(ws.cell(row=2, column=6).value, 'Restauré')

    def test_export_xlsx_excludes_restored_rows_by_default(self):
        archiver(self.lead, type_libelle='Lead')
        element = ElementSupprime.objects.get()
        auth(self.directeur).post(f'{self.BASE}{element.pk}/restaurer/')
        resp = auth(self.directeur).get(f'{self.BASE}export-xlsx/')
        from openpyxl import load_workbook
        import io
        wb = load_workbook(io.BytesIO(resp.content))
        ws = wb.active
        self.assertEqual(ws.max_row, 1)  # en-tête seul, la ligne restaurée est exclue


class NTUX26AvertissementRestaurationTests(CorbeilleBase):
    """NTUX26 — avertissement best-effort de l'assistant de restauration en
    masse (jamais bloquant, `None` sans signal exploitable)."""

    def test_no_signal_in_snapshot_means_no_warning(self):
        archiver(self.lead, donnees={'ville': 'Rabat'})
        resp = auth(self.directeur).get(self.BASE)
        self.assertIsNone(rows(resp)[0]['avertissement_restauration'])

    def test_responsable_disparu_declenche_un_avertissement(self):
        archiver(self.lead, donnees={'responsable_id': 999999})
        resp = auth(self.directeur).get(self.BASE)
        self.assertIn("n'existe plus", rows(resp)[0]['avertissement_restauration'])

    def test_responsable_desactive_declenche_un_avertissement(self):
        inactif = make_user(self.co_a, 'trash-inactif')
        inactif.is_active = False
        inactif.save(update_fields=['is_active'])
        archiver(self.lead, donnees={'responsable_id': inactif.id})
        resp = auth(self.directeur).get(self.BASE)
        self.assertIn('désactivé', rows(resp)[0]['avertissement_restauration'])

    def test_responsable_actif_ne_declenche_aucun_avertissement(self):
        archiver(self.lead, donnees={'responsable_id': self.directeur.id})
        resp = auth(self.directeur).get(self.BASE)
        self.assertIsNone(rows(resp)[0]['avertissement_restauration'])

    def test_element_deja_restaure_naffiche_jamais_davertissement(self):
        archiver(self.lead, donnees={'responsable_id': 999999})
        element = ElementSupprime.objects.get()
        auth(self.directeur).post(f'{self.BASE}{element.pk}/restaurer/')
        resp = auth(self.directeur).get(self.BASE, {'restaures': '1'})
        self.assertIsNone(rows(resp)[0]['avertissement_restauration'])


class NTUX31PermissionsFinesTests(CorbeilleBase):
    """NTUX31 — `ux.corbeille.consulter`/`ux.corbeille.restaurer` s'ajoutent EN
    PLUS du palier hérité `IsAdminOrResponsableTier`, sans jamais retirer
    l'accès d'un compte SANS rôle fin (repli légacy, voir `CorbeilleBase`)."""

    def setUp(self):
        super().setUp()
        # Rôle fin « responsable » (porte `users_voir` -> menu_tier=responsable,
        # donc passerait déjà IsAdminOrResponsableTier côté legacy) SANS les
        # deux codes NTUX31 : la garde fine doit désormais refuser.
        self.role_sans_code = Role.objects.create(
            company=self.co_a, nom='Responsable maison', est_systeme=False,
            permissions=['users_voir', 'crm_voir'],
        )
        self.role_avec_code = Role.objects.create(
            company=self.co_a, nom='Responsable outillé', est_systeme=False,
            permissions=[
                'users_voir', 'crm_voir',
                'ux_corbeille_consulter', 'ux_corbeille_restaurer',
            ],
        )
        self.user_sans_code = User.objects.create_user(
            username='trash31-sans', password='x', company=self.co_a,
            role=self.role_sans_code)
        self.user_avec_code = User.objects.create_user(
            username='trash31-avec', password='x', company=self.co_a,
            role=self.role_avec_code)

    def test_liste_refusee_sans_le_code_fin(self):
        archiver(self.lead)
        resp = auth(self.user_sans_code).get(self.BASE)
        self.assertEqual(resp.status_code, 403, resp.data)

    def test_liste_autorisee_avec_le_code_fin(self):
        archiver(self.lead)
        resp = auth(self.user_avec_code).get(self.BASE)
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_restaurer_refuse_sans_le_code_fin(self):
        archiver(self.lead)
        element = ElementSupprime.objects.get()
        resp = auth(self.user_sans_code).post(f'{self.BASE}{element.pk}/restaurer/')
        self.assertEqual(resp.status_code, 403, resp.data)

    def test_restaurer_autorise_avec_le_code_fin(self):
        archiver(self.lead)
        element = ElementSupprime.objects.get()
        resp = auth(self.user_avec_code).post(f'{self.BASE}{element.pk}/restaurer/')
        self.assertEqual(resp.status_code, 200, resp.data)


class RestaurationTests(CorbeilleBase):
    def test_le_restaurateur_de_lapp_cible_a_la_priorite(self):
        appels = []

        def restaurateur_crm(element):
            appels.append(element.pk)
            return Lead.all_objects.get(pk=element.object_id).restore()

        registry.enregistrer_restaurateur('crm.lead', restaurateur_crm)
        archiver(self.lead)
        element = ElementSupprime.objects.get()
        obj = restaurer(element)
        self.assertEqual(appels, [element.pk])
        self.assertEqual(obj.pk, self.lead.pk)
        self.lead.refresh_from_db()
        self.assertFalse(self.lead.is_deleted)

    def test_repli_generique_ne_desarchive_pas(self):
        """ASUP10 (C-ASUP-007) — un lead archivé PUIS supprimé, restauré par le
        repli générique, revient non supprimé mais toujours archivé. Mutant :
        remettre `is_archived` dans `DRAPEAUX_SOFT_DELETE` ⇒ désarchivé."""
        registry._RESTAURATEURS.pop('crm.lead', None)
        quand = timezone.now() - timedelta(days=2)
        Lead.objects.filter(pk=self.lead.pk).update(
            is_archived=True, archived_at=quand, archived_by=self.directeur)
        Lead.objects.get(pk=self.lead.pk).soft_delete(user=self.directeur)
        element = ElementSupprime.objects.get()
        restaurer(element)
        lead = Lead.all_objects.get(pk=self.lead.pk)
        self.assertFalse(lead.is_deleted)
        self.assertTrue(lead.is_archived)
        self.assertEqual((lead.archived_at, lead.archived_by_id), (quand, self.directeur.pk))
        element.refresh_from_db()
        self.assertIsNotNone(element.restaure_le)

    def test_cible_disparue_ferme_lentree_sans_erreur(self):
        archiver(self.lead)
        element = ElementSupprime.objects.get()
        self.lead.delete()
        self.assertIsNone(restaurer(element))
        element.refresh_from_db()
        self.assertIsNotNone(element.restaure_le)

    def test_cible_sans_soft_delete_leve_une_erreur_explicite(self):
        element = ElementSupprime.objects.create(
            company=self.co_a,
            content_type=ContentType.objects.get_for_model(Company),
            object_id=self.co_a.pk, type_libelle='Société')
        with self.assertRaises(RestaurationImpossible):
            restaurer(element)


class PurgeTests(CorbeilleBase):
    def _perimer(self, element, jours=1):
        element.expire_le = timezone.now() - timedelta(days=jours)
        element.save(update_fields=['expire_le'])
        return element

    def test_purge_supprime_les_entrees_expirees_seulement(self):
        archiver(self.lead)
        perimee = self._perimer(ElementSupprime.objects.get())
        recente = Lead.objects.create(company=self.co_a, nom='Bennani')
        archiver(recente)
        purger_expires()
        restantes = list(ElementSupprime.objects.values_list('pk', flat=True))
        self.assertNotIn(perimee.pk, restantes)
        self.assertEqual(len(restantes), 1)

    def test_purge_ne_touche_jamais_la_cible(self):
        archiver(self.lead)
        self._perimer(ElementSupprime.objects.get())
        purger_expires()
        self.assertTrue(Lead.all_objects.filter(pk=self.lead.pk).exists())

    def test_purge_supprime_le_binaire_d_une_piece_retiree(self):
        """ASUP16 (C-ASUP-012) — la purge d'une pièce météo retirée efface son
        binaire (la ligne reste) ; une pièce restaurée garde le sien. Mutant :
        ne plus supprimer le fichier ⇒ aucun delete_object."""
        from unittest import mock

        from apps.records.models import Attachment
        from .services import journaliser_suppression
        ct = ContentType.objects.get_for_model(Lead)
        retiree, gardee = (Attachment.objects.create(
            company=self.co_a, content_type=ct, object_id=self.lead.pk,
            file_key=f'meteo/{nom}.csv', filename=f'{nom}.csv') for nom in ('retiree', 'gardee'))
        self._perimer(journaliser_suppression(instance=retiree, company=self.co_a))
        restaure = journaliser_suppression(instance=gardee, company=self.co_a)
        restaure.restaure_le = timezone.now()
        restaure.save(update_fields=['restaure_le'])
        self._perimer(restaure)
        with mock.patch('apps.records.storage.get_minio_client') as client:
            purger_expires()
        cles = [c.kwargs['Key'] for c in client.return_value.delete_object.call_args_list]
        self.assertEqual(cles, ['meteo/retiree.csv'])
        self.assertTrue(Attachment.objects.filter(pk=retiree.pk).exists())

    def test_restauration_en_conflit_d_unicite_rend_409_nomme(self):
        """ASUP16 — restaurer un lead importé dont l'identifiant externe est
        repris par un lead vivant : 409 nommant ce lead (pas une IntegrityError
        500), lead toujours en corbeille, entrée ouverte."""
        from core.conflit_etat import ConflitEtat
        Lead.objects.filter(pk=self.lead.pk).update(external_system='odoo', external_id='42')
        archiver(Lead.objects.get(pk=self.lead.pk))
        vivant = Lead.objects.create(company=self.co_a, nom='Reimport',
                                     external_system='odoo', external_id='42')
        element = ElementSupprime.objects.get()
        with self.assertRaises(ConflitEtat) as refus:
            restaurer(element)
        self.assertIn(f'#{vivant.pk}', str(refus.exception.detail))
        self.assertTrue(Lead.all_objects.get(pk=self.lead.pk).is_deleted)
        element.refresh_from_db()
        self.assertIsNone(element.restaure_le)

    def test_commande_purger_corbeille(self):
        # `purger_corbeille_transverse` : `purger_corbeille` tout court est déjà
        # pris par GED25 et Django résoudrait le doublon vers `apps.ged`.
        archiver(self.lead)
        self._perimer(ElementSupprime.objects.get())
        call_command('purger_corbeille_transverse', '--dry-run')
        self.assertEqual(ElementSupprime.objects.count(), 1)
        call_command('purger_corbeille_transverse')
        self.assertEqual(ElementSupprime.objects.count(), 0)

    def test_tache_beat_purge_les_entrees_expirees(self):
        # NTUX29 — la tâche Celery planifiée (`trash.purger_corbeille_transverse`,
        # `erp_agentique/celery.py`) délègue au même service que la commande.
        from .tasks import purger_corbeille_transverse

        archiver(self.lead)
        self._perimer(ElementSupprime.objects.get())
        resultat = purger_corbeille_transverse()
        self.assertEqual(resultat, {self.co_a.id: 1})
        self.assertEqual(ElementSupprime.objects.count(), 0)

    def test_tache_beat_est_planifiee(self):
        # NTUX29 — garde-fou minimal : la tâche est bien enregistrée dans le
        # beat_schedule (le bug dominant du repo est une tâche bâtie/testée
        # mais jamais planifiée, cf. QX11).
        from erp_agentique.celery import app as celery_app

        taches = {v['task'] for v in celery_app.conf.beat_schedule.values()}
        self.assertIn('trash.purger_corbeille_transverse', taches)
