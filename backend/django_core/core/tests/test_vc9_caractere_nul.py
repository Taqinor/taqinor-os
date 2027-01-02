"""VC-9 — un lien public qui contient ``%00`` rend le 404 d'une adresse
inconnue, jamais une 500 ; en lecture comme en écriture."""
from django.test import Client, TestCase


class CaractereNulTests(TestCase):
    def test_404_sur_les_pages_publiques(self):
        api = Client(raise_request_exception=False)
        for url in ('public/portail/dossier/a%00b/', 'public/installations/intervention/a%00b/',
                    'public/sav/ticket/a%00b/', 'public/ventes/payer/a%00b/', 'nimporte%00quoi/'):
            r = api.get(f'/api/django/{url}')
            self.assertEqual((r.status_code, r.json()['error']['code']), (404, 'not_found'), url)
            self.assertTrue(r['X-Request-Id'])
        self.assertEqual(api.post('/api/django/public/sav/ticket/a%00b/repondre/').status_code, 404)
