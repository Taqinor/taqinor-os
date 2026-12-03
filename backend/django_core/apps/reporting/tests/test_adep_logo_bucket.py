"""ADEP40 — le logo des rapports PDF est lu là où Paramètres l'écrit.

`parametres/views_uploads.py` téléverse le logo dans
``settings.MINIO_BUCKET_UPLOADS`` ; `report_pdf._logo_data_uri` le cherchait
dans un bucket ``erp-media`` que rien ne crée (NoSuchBucket → logo absent).
Client MinIO simulé à la frontière S3 : le logo n'existe QUE dans le bucket
d'upload ; le vrai `_logo_data_uri` est exercé.

Test-du-test : remettre ``'erp-media'`` dans `_logo_data_uri` ⇒ rouge.
"""
import base64
import io
from unittest import mock

from django.test import SimpleTestCase, override_settings

from apps.reporting import report_pdf

LOGO_KEY = 'logos/1/logo.png'
LOGO_BYTES = b'\x89PNG\r\n\x1a\nfaux-logo'


class _NoSuchBucket(Exception):
    pass


class _FakeS3:
    """Seul le bucket d'upload contient le logo, comme en prod."""

    def __init__(self, buckets):
        self.buckets = buckets
        self.calls = []

    def get_object(self, Bucket, Key):
        self.calls.append(Bucket)
        if Bucket not in self.buckets:
            raise _NoSuchBucket(f'NoSuchBucket: {Bucket}')
        return {'Body': io.BytesIO(self.buckets[Bucket][Key])}


@override_settings(MINIO_BUCKET_UPLOADS='erp-uploads')
class LogoBucketTests(SimpleTestCase):
    def _client(self):
        return _FakeS3({'erp-uploads': {LOGO_KEY: LOGO_BYTES}})

    def test_logo_lu_dans_le_bucket_d_upload(self):
        fake = self._client()
        with mock.patch('apps.ventes.utils.minio_client.get_minio_client',
                        return_value=fake):
            uri = report_pdf._logo_data_uri(LOGO_KEY)
        self.assertEqual(fake.calls, ['erp-uploads'])
        self.assertEqual(
            uri, 'data:image/png;base64,' + base64.b64encode(LOGO_BYTES).decode())

    def test_reexport_garde_le_logo(self):
        # CLAUSE PERSISTANCE : ré-exporter le même rapport → logo présent.
        fake = self._client()
        with mock.patch('apps.ventes.utils.minio_client.get_minio_client',
                        return_value=fake):
            premier = report_pdf._logo_data_uri(LOGO_KEY)
            second = report_pdf._logo_data_uri(LOGO_KEY)
        self.assertIsNotNone(premier)
        self.assertEqual(premier, second)


class ProfilLuSansCreationTests(SimpleTestCase):
    """Profil société — commissions et export PDF lisent le profil sans le créer."""

    def test_commissions_et_export_pdf(self):
        from types import SimpleNamespace
        from apps.parametres.models import CompanyProfile
        from apps.reporting import insights, reports
        company = SimpleNamespace(pk=5, id=5, nom='Sans Profil')
        defaut = CompanyProfile(company_id=None, nom=company.nom)
        user = SimpleNamespace(company=company, company_id=5,
                               is_superuser=False)
        requete = SimpleNamespace(
            user=user, query_params={'export': 'pdf'})
        with mock.patch.object(CompanyProfile, 'get',
                               side_effect=AssertionError('get')) as get, \
                mock.patch.object(CompanyProfile, 'lire',
                                  return_value=defaut) as lu:
            # Export PDF : le profil lu est celui transmis au rendu.
            with mock.patch('apps.reporting.report_pdf.render_report_pdf',
                            return_value=b'%PDF') as rendu, \
                    mock.patch('apps.reporting.report_pdf.pdf_response',
                               return_value='pdf') as reponse_pdf:
                servi = reports._maybe_pdf(requete, 'T', [], 'f.pdf')
            self.assertEqual(servi, 'pdf')
            self.assertIs(rendu.call_args.kwargs['company_profile'], defaut)
            reponse_pdf.assert_called_once()
            # Commissions : mode société « off » par défaut, aucun plan.
            with mock.patch('apps.ventes.models.PlanCommission.objects') as pc:
                pc.filter.return_value.exists.return_value = False
                reponse = insights.commissions.cls().get(
                    SimpleNamespace(user=user, query_params={}))
        get.assert_not_called()
        self.assertEqual(lu.call_count, 2)
        self.assertEqual(reponse.data['enabled'], False)
        self.assertEqual(reponse.data['mode'], defaut.commission_mode)
        self.assertEqual(reponse.data['rows'], [])
