"""D-CHL5-65 — commission et prix cible : le journal des réglages ne les rend
qu'à un Directeur, dans TOUTES ses sorties. La ligne fermée est absente."""
import io
import re

from django.test import SimpleTestCase, TestCase
from openpyxl import load_workbook
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.parametres.journal_montants import champs_fermes, lignes_lisibles
from apps.parametres.models import SettingsAuditLog
from apps.parametres.montants_reglages import CHAMPS_ADMINISTRATEUR
from apps.parametres.views_profile import _PROFILE_AUDIT_FIELDS
from apps.parametres.views_tariff import _TARIFF_AUDIT_FIELDS
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    DIRECTEUR_PERMISSIONS, RESPONSABLE_PERMISSIONS,
)
from authentication.models import Company, CustomUser

#: Voit le journal, administre même les rôles, mais n'est pas Directeur.
LECTEUR = [*RESPONSABLE_PERMISSIONS, 'journal_activite_voir', 'roles_gerer']
URL = '/api/django/parametres/audit/'
INSIGHTS = '/api/django/reporting/insights/audit-log/'

#: Une longueur de câble (mètres), pas un montant.
MARGE_QUI_N_EST_PAS_DE_L_ARGENT = {'agricole_marge_cable_descente_m'}


def compte(permissions, **champs):
    return CustomUser(role=Role(pk=1, nom='R', permissions=list(permissions)), **champs)


class RegleSansBaseTests(SimpleTestCase):
    def test_le_directeur_seul_lit_ces_champs(self):
        self.assertEqual(champs_fermes(compte(DIRECTEUR_PERMISSIONS)), frozenset())
        self.assertEqual(champs_fermes(compte(LECTEUR)), CHAMPS_ADMINISTRATEUR)
        self.assertLessEqual(
            {'commission_mode', 'commission_valeur', 'prix_cible_kwc_defaut'},
            CHAMPS_ADMINISTRATEUR)

    def test_la_requete_ecarte_les_lignes(self):
        lignes = SettingsAuditLog.objects.all()
        self.assertIs(lignes_lisibles(lignes, compte(DIRECTEUR_PERMISSIONS)), lignes)
        sql = str(lignes_lisibles(lignes, compte(LECTEUR)).query)
        self.assertIn('NOT', sql)
        for champ in CHAMPS_ADMINISTRATEUR:
            self.assertIn(champ, sql)

    def test_un_reglage_de_cout_ne_peut_pas_arriver_sans_etre_ferme(self):
        audites = set(_PROFILE_AUDIT_FIELDS) | set(_TARIFF_AUDIT_FIELDS)
        self.assertLessEqual(CHAMPS_ADMINISTRATEUR, audites)
        suspects = {c for c in audites if re.search(
            r'cout|achat|marge|commission|prix_cible|reward', c)}
        self.assertEqual(
            suspects - CHAMPS_ADMINISTRATEUR - MARGE_QUI_N_EST_PAS_DE_L_ARGENT,
            set())


class JournalReglagesTests(TestCase):
    """Parcours réel (base requise : joué par la CI)."""

    def setUp(self):
        self.co = Company.objects.create(slug='jrn-montants', nom='Jrn')
        self.directeur = self._api('jrn_dir', DIRECTEUR_PERMISSIONS)
        self.lecteur = self._api('jrn_lec', LECTEUR)
        for section, champ, valeur in (
                ('profil', 'nom', 'Atlas'),
                ('profil', 'commission_valeur', '7.25'),
                ('import', 'prix_cible_kwc_defaut', '8123')):
            SettingsAuditLog.objects.create(
                company=self.co, section=section, field=champ,
                field_label=champ, old_value='', new_value=valeur)

    def _api(self, nom, permissions):
        role = Role.objects.create(
            company=self.co, nom=nom, permissions=list(permissions))
        user = CustomUser.objects.create_user(
            username=nom, password='x', company=self.co, role=role)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def test_liste_compte_filtre_et_sections(self):
        for api, total, sur_filtre in ((self.directeur, 3, 1), (self.lecteur, 1, 0)):
            rep = api.get(URL)
            self.assertEqual(rep.status_code, 200)
            self.assertEqual((rep.data['count'], len(rep.data['results'])), (total, total))
            rep = api.get(URL, {'field': 'commission_valeur'})
            self.assertEqual((rep.data['count'], len(rep.data['results'])),
                             (sur_filtre, sur_filtre))
            sections = {s['value'] for s in api.get(URL + 'sections/').data['sections']}
            self.assertEqual('import' in sections, bool(sur_filtre))

    def test_rapports_json_et_xlsx(self):
        for api, attendu in ((self.directeur, True), (self.lecteur, False)):
            rep = api.get(INSIGHTS, {'type': 'parametres'})
            self.assertEqual(rep.status_code, 200)
            self.assertEqual(rep.data['count'], 3 if attendu else 1)
            self.assertEqual('7.25' in str(rep.data), attendu)
            rep = api.get(INSIGHTS, {'type': 'parametres', 'export': 'xlsx'})
            feuille = load_workbook(io.BytesIO(rep.content)).active
            texte = str(list(feuille.values))
            self.assertIn('Atlas', texte)
            self.assertEqual('7.25' in texte, attendu)
            self.assertEqual('8123' in texte, attendu)
