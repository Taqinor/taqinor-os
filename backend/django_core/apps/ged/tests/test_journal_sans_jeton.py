"""Le jeton d'un lien client ne s'écrit dans aucun journal de Django."""
from django.test import SimpleTestCase
from django.urls import reverse

from apps.ged.models import _default_partage_token
from core.chemins_sensibles import masquer


class JournalSansJetonTests(SimpleTestCase):
    def test_chaque_adresse_publique_est_masquee(self):
        jeton = _default_partage_token()
        adresses = [reverse(nom, args=[jeton]) for nom in (
            'ged-public-partage', 'ged-public-partage-infos', 'ged-public-depot', 'ged-public-signature',
            'ged-public-signature-document', 'ged-public-signataire', 'ged-public-signataire-document')]
        adresses += [f'/ged/{page}/{jeton}' for page in ('signature', 'signataire', 'depot', 'partage')]
        adresses.append(f'/login?next=%2Fged%2Fpartage%2F{jeton}')
        for adresse in adresses:
            with self.subTest(adresse=adresse.replace(jeton, '…')):
                self.assertEqual(masquer(f'GET {adresse}?x=1'), f'GET {adresse.replace(jeton, "<masqué>")}?x=1')

    def test_les_adresses_de_l_equipe_restent_lisibles(self):
        for adresse in ('/api/django/ged/documents/42/', '/ged/signatures', '/api/django/ged/depots/7/'):
            self.assertEqual(masquer(adresse), adresse)
