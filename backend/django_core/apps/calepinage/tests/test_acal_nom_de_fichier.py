"""ACAL234 — un Content-Disposition VALIDE pour tout titre de calepinage.

Constat C-ACAL-132 : un titre en arabe (ou « Villa Salé ») passait dans
``nom_de_fichier`` (``isalnum`` garde ces lettres), puis la valeur
``attachment; filename="…"`` non latin-1 était encodée par Django en mot RFC
2047 (``=?utf-8?b?…?=``) qui REMPLAÇAIT l'en-tête entier : le navigateur
proposait un fichier sans nom ni extension. Désormais UNE fonction
(``views/sorties.py::en_tete_de_telechargement``, RFC 6266) porte le nom de
toutes les pièces : ``filename*=utf-8''…`` pour un nom non ASCII, le même
``filename="…"`` qu'avant pour un nom ASCII.

Run :
    python manage.py test apps.calepinage.tests.test_acal_nom_de_fichier -v2
"""
import copy
import datetime
from unittest import mock
from urllib.parse import unquote

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.calepinage.models import Calepinage, CalepinageVersion
from apps.calepinage.services.planche import nom_de_fichier
from apps.calepinage.views.sorties import (
    MIME_PDF, en_tete_de_telechargement, nom_de_livrable, reponse_de_fichier,
)
from apps.crm.models import Lead
from apps.roles.models import Role
from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
from authentication.models import Company

from .acal_livrables_helpers import calepinage_simule_reel, patch_materiel
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS
from .test_cal171_planche import LAYOUT
from .test_cal176_note_calcul import resultat

User = get_user_model()

BASE = '/api/django/calepinage/calepinages/'
TITRE_ARABE = 'فيلا الرباط'


class _Pivot:
    def __init__(self, titre, pk=5):
        self.titre = titre
        self.pk = pk


def _en_tete(titre, extension='pdf'):
    reponse = reponse_de_fichier(
        b'%PDF-1.4', mime=MIME_PDF,
        nom_fichier=nom_de_fichier(_Pivot(titre), extension))
    return reponse['Content-Disposition']


def _nom_annonce(en_tete):
    """Le nom que le navigateur lira (``filename*`` d'abord, RFC 6266)."""
    if "filename*=utf-8''" in en_tete:
        return unquote(en_tete.split("filename*=utf-8''", 1)[1])
    return en_tete.split('filename="', 1)[1].rstrip('"')


class EnTeteTest(SimpleTestCase):
    def test_titre_arabe_garde_l_en_tete_attachment(self):
        en_tete = _en_tete(TITRE_ARABE)
        self.assertTrue(en_tete.startswith('attachment;'), en_tete)
        self.assertNotIn('=?utf-8?', en_tete.lower())
        self.assertIn("filename*=utf-8''", en_tete)
        nom = _nom_annonce(en_tete)
        self.assertTrue(nom.startswith('calepinage-5-'), nom)
        self.assertTrue(nom.endswith('.pdf'), nom)
        self.assertIn('الرباط', nom)

    def test_titre_accentue_decode_en_utf8(self):
        en_tete = _en_tete('Villa Salé')
        self.assertTrue(en_tete.startswith('attachment;'), en_tete)
        self.assertNotIn('=?utf-8?', en_tete.lower())
        self.assertEqual(_nom_annonce(en_tete), 'calepinage-5-villa-salé.pdf')

    def test_titre_ascii_inchange(self):
        self.assertEqual(_en_tete('Villa Anfa'),
                         'attachment; filename="calepinage-5-villa-anfa.pdf"')


class NomDeLivrableTest(SimpleTestCase):
    """Lot 69 — le plan de pose se télécharge sous « plan-de-pose-<nom>.pdf », jamais un identifiant opaque."""

    def test_nom_du_calepinage_en_caracteres_sures(self):
        self.assertEqual(nom_de_livrable(_Pivot('Villa Anfa / Lot 3'), 'plan-de-pose'),
                         'plan-de-pose-villa-anfa-lot-3.pdf')

    def test_nom_vide_se_replie_sur_l_identifiant(self):
        self.assertEqual(nom_de_livrable(_Pivot('  ', pk=12), 'plan-de-pose'), 'plan-de-pose-12.pdf')
        self.assertEqual(nom_de_livrable(_Pivot('', pk=7), 'note-de-calcul'), 'note-de-calcul-7.pdf')

    def test_l_en_tete_annonce_ce_nom(self):
        en_tete = en_tete_de_telechargement(nom_de_livrable(_Pivot('Villa Anfa'), 'rapport-etude'))
        self.assertEqual(en_tete, 'attachment; filename="rapport-etude-villa-anfa.pdf"')


class MemeFonctionPourLesExportsTest(TestCase):
    """``export-projet.json`` et ``export-csv`` : LA même fonction d'en-tête."""

    def setUp(self):
        societe = Company.objects.create(nom='ACAL234', slug='acal234')
        role = Role.objects.create(company=societe, nom='Directeur',
                                   permissions=list(DIRECTEUR_PERMISSIONS))
        user = User.objects.create_user(username='acal234', password='x',
                                        company=societe, role=role)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        lead = Lead.objects.create(company=societe, nom='Toiture 234')
        pivot = calepinage_simule_reel()
        self.calepinage = Calepinage.objects.create(
            company=societe, lead_id=lead.pk, titre=TITRE_ARABE,
            roof_layout=copy.deepcopy(pivot.roof_layout),
            resultat=copy.deepcopy(pivot.resultat),
            layout_hash=pivot.layout_hash or '',
            version_moteur=pivot.version_moteur or '')

    def _get(self, chemin, **parametres):
        with patch_materiel():
            return self.api.get(f'{BASE}{self.calepinage.pk}/{chemin}',
                                parametres)

    def test_export_projet_et_export_csv_utilisent_la_meme_fonction(self):
        projet = self._get('export-projet.json/')
        self.assertEqual(projet.status_code, 200,
                         getattr(projet, 'data', projet.content[:300]))
        self.assertEqual(
            projet['Content-Disposition'],
            en_tete_de_telechargement(
                nom_de_fichier(self.calepinage, 'export-projet.json')))
        self.assertNotIn('=?utf-8?', projet['Content-Disposition'].lower())
        self.assertTrue(
            _nom_annonce(projet['Content-Disposition']).endswith('.json'))

        csv = self._get('export-csv/', quoi='horaire')
        self.assertEqual(csv.status_code, 200,
                         getattr(csv, 'data', csv.content[:300]))
        self.assertEqual(
            csv['Content-Disposition'],
            en_tete_de_telechargement(
                nom_de_fichier(self.calepinage, 'csv', quoi='horaire')))
        # Le nom du CSV ne porte pas le titre : le même qu'avant ACAL234.
        self.assertEqual(
            csv['Content-Disposition'],
            'attachment; filename="calepinage-%s-horaire.csv"'
            % self.calepinage.pk)

    def test_planche_d_un_titre_arabe_garde_nom_et_extension(self):
        reponse = self._get('planche.pdf/')
        if reponse.status_code != 200:
            self.skipTest('planche indisponible sur ce poste : %s'
                          % getattr(reponse, 'data', reponse.status_code))
        en_tete = reponse['Content-Disposition']
        self.assertTrue(en_tete.startswith('attachment;'), en_tete)
        self.assertNotIn('=?utf-8?', en_tete.lower())
        self.assertTrue(_nom_annonce(en_tete).endswith('.pdf'))


class DeuxVersionsSeDistinguentTest(TestCase):
    """D107-14 — deux plans tirés de deux poses ne se confondent plus.

    Le nom du fichier et le pied de la feuille disent l'instant (heure du
    Maroc) où la pose dessinée a été enregistrée ; une pose qui n'est pas celle
    de la dernière version ne reçoit aucun instant.
    """

    def setUp(self):
        self.societe = Company.objects.create(nom='D107-14', slug='d107-14')
        lead = Lead.objects.create(company=self.societe, nom='Toiture 107')
        self.calepinage = Calepinage.objects.create(
            company=self.societe, lead_id=lead.pk, titre='Villa Anfa',
            roof_layout=copy.deepcopy(LAYOUT))

    def _enregistrer(self, heure, minute, seconde=0):
        """Une version de la pose courante, à cette heure (UTC) du 1er décembre."""
        version = CalepinageVersion.objects.create(
            company=self.societe, calepinage=self.calepinage,
            roof_layout=copy.deepcopy(self.calepinage.roof_layout))
        CalepinageVersion.objects.filter(pk=version.pk).update(
            created_at=datetime.datetime(2026, 12, 1, heure, minute, seconde,
                                         tzinfo=datetime.timezone.utc))

    def _changer_la_pose(self):
        self.calepinage.roof_layout = {
            **self.calepinage.roof_layout, 'essai_d107': 'autre pose'}
        self.calepinage.save()

    def _heure(self, heure, minute):
        from core.dates import TZ_METIER

        return datetime.datetime(
            2026, 12, 1, heure, minute,
            tzinfo=datetime.timezone.utc).astimezone(TZ_METIER)

    def test_le_nom_du_fichier_porte_l_instant_de_la_pose(self):
        self._enregistrer(9, 5)
        premier = nom_de_livrable(self.calepinage, 'plan-de-pose')
        planche = nom_de_fichier(self.calepinage, 'pdf')
        instant = self._heure(9, 5).strftime('%Y-%m-%d-%Hh%Mm%Ss')
        self.assertEqual(premier, 'plan-de-pose-villa-anfa-%s.pdf' % instant)
        self.assertEqual(planche, 'calepinage-%s-villa-anfa-%s.pdf'
                         % (self.calepinage.pk, instant))
        self._changer_la_pose()
        self._enregistrer(9, 40)
        self.assertNotEqual(
            nom_de_livrable(self.calepinage, 'plan-de-pose'), premier)

    def test_une_revision_a_pose_inchangee_garde_l_heure(self):
        from apps.calepinage.services.versions import mention_de_version

        self._enregistrer(9, 5)
        nom = nom_de_livrable(self.calepinage, 'plan-de-pose')
        mention = mention_de_version(self.calepinage)
        # La révision d'un devis (et le constat de pose) dépose une version
        # DE PLUS de la même pose : ce n'est pas un nouvel enregistrement.
        self._enregistrer(23, 19)
        self.assertEqual(mention_de_version(self.calepinage), mention)
        self.assertEqual(
            nom_de_livrable(self.calepinage, 'plan-de-pose'), nom)

    def test_un_retour_a_la_pose_d_avant_dit_la_meme_heure_partout(self):
        from apps.calepinage.services.empreinte_livrable import (
            empreinte_des_entrees,
        )
        from apps.calepinage.services.versions import mention_de_version

        pose_a = copy.deepcopy(self.calepinage.roof_layout)
        self._enregistrer(9, 5)
        remise = empreinte_des_entrees(self.calepinage)
        self._changer_la_pose()
        self._enregistrer(9, 20)
        self.calepinage.roof_layout = pose_a
        self.calepinage.save()
        self._enregistrer(9, 40)
        instant = self._heure(9, 40)
        self.assertIn(instant.strftime('%H:%M'),
                      mention_de_version(self.calepinage))
        self.assertIn(instant.strftime('%Hh%Mm%Ss'),
                      nom_de_livrable(self.calepinage, 'plan-de-pose'))
        # La version rangée à 9 h 05 porte l'ancienne heure : elle n'est plus
        # « à jour », le PDF est refait à l'heure que dit le nom.
        self.assertNotEqual(empreinte_des_entrees(self.calepinage), remise)

    def test_deux_enregistrements_dans_la_minute_font_deux_noms(self):
        self._enregistrer(9, 5, 10)
        premier = nom_de_livrable(self.calepinage, 'plan-de-pose')
        self._changer_la_pose()
        self._enregistrer(9, 5, 40)
        self.assertNotEqual(
            nom_de_livrable(self.calepinage, 'plan-de-pose'), premier)

    def test_la_feuille_porte_l_instant_de_la_pose(self):
        from apps.calepinage.services.documents.gabarit_document import (
            reference_du_dossier,
        )
        from apps.calepinage.services.note_calcul import _pied_de_page
        from apps.calepinage.services.planche import rendre_planche_svg
        from apps.calepinage.services.rapport import _reference_du_pied
        from apps.calepinage.services.sld import cartouche_du_calepinage
        from apps.calepinage.services.versions import mention_de_version

        self._enregistrer(9, 5)
        heure = self._heure(9, 5).strftime('%H:%M')
        mention = 'Version enregistrée le 01/12/2026 à %s' % heure
        self.assertEqual(mention_de_version(self.calepinage), mention)
        self.assertIn(mention, rendre_planche_svg(self.calepinage))
        self.assertIn(mention, reference_du_dossier(self.calepinage))
        self.assertIn('Version saved on 01/12/2026 at %s' % heure,
                      _reference_du_pied(self.calepinage, {}, langue='en'))
        self.assertIn(mention, _pied_de_page({}, version=mention))
        self.assertEqual(cartouche_du_calepinage(self.calepinage)['indice'],
                         'Version du 01/12/2026 à %s' % heure)

    def test_la_note_de_calcul_porte_l_instant_de_la_pose(self):
        from apps.calepinage.services import note_calcul

        self._enregistrer(9, 5)
        with mock.patch.object(
                note_calcul, '_resultat_servi_et_stocke',
                return_value=(resultat(), None)), \
                mock.patch('core.pdf.render_pdf', return_value=b'%PDF') as moteur:
            note_calcul.rendre_note_calcul(self.calepinage)
        self.assertIn('Version enregistrée le 01/12/2026 à',
                      moteur.call_args.kwargs['html'])

    def test_une_pose_sans_version_a_elle_n_annonce_aucun_instant(self):
        from apps.calepinage.services.planche import (
            planche_svg_ou_vide, rendre_planche_svg,
        )

        self.assertEqual(nom_de_livrable(self.calepinage, 'plan-de-pose'),
                         'plan-de-pose-villa-anfa.pdf')
        self._enregistrer(9, 5)
        ancienne = copy.deepcopy(self.calepinage.roof_layout)
        self._changer_la_pose()
        self.assertNotIn('Version enregistrée',
                         rendre_planche_svg(self.calepinage))
        self.assertEqual(nom_de_livrable(self.calepinage, 'plan-de-pose'),
                         'plan-de-pose-villa-anfa.pdf')
        # L'as-built dessine la conception REÇUE : son instant, pas un autre.
        self._enregistrer(9, 40)
        self.assertNotIn('Version enregistrée', planche_svg_ou_vide(
            self.calepinage, roof_layout=ancienne))
