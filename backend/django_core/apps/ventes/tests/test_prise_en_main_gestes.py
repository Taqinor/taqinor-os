"""PEM10 — les gestes « devis » se cochent pour leur seul auteur."""
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase

from apps.onboarding.preuves_prise_en_main import PALIERS_ESSENTIELS
from apps.onboarding.registre_gestes import collecter_gestes
from apps.ventes.tasks import _signaler_pdf_genere
from apps.ventes.tests._quote_engine_common import (
    make_client,
    make_company,
    make_devis,
    make_user,
)
from core.events import document_pdf_generated

CONTRAT = (
    Path(__file__).resolve().parents[2] / 'onboarding' / 'contract_samples'
    / 'prise_en_main_registre.json')
CLES = ('creer_devis', 'voir_pdf_devis', 'envoyer_devis', 'noter_decision')


class GestesVentesTests(TestCase):
    def setUp(self):
        self.company = make_company(slug='pem10-co', nom='PEM10')
        self.user = make_user(self.company)
        self.autre = get_user_model().objects.create_user(
            username='pem10_autre', password='x', company=self.company)
        self.devis = make_devis(
            self.company, self.user, make_client(self.company),
            [('Panneau mono 450W', '12', '1500')], reference='DEV-PEM10-1')
        self.gestes = collecter_gestes()

    def test_declarations_egales_au_contrat(self):
        attendus = {g['cle']: g for g in json.loads(
            CONTRAT.read_text(encoding='utf-8'))['exemple']['gestes']}
        for cle in CLES:
            geste = self.gestes[cle]
            for champ, valeur in attendus[cle].items():
                if champ == 'essentiel':  # calculé du palier (D-15)
                    self.assertEqual(geste.palier in PALIERS_ESSENTIELS,
                                     valeur, f'{cle}.{champ}')
                elif champ not in ('en_service', 'masque'):
                    self.assertEqual(getattr(geste, champ), valeur,
                                     f'{cle}.{champ}')

    def test_devis_cree(self):
        lire = self.gestes['creer_devis'].lire
        auteur, le, texte = lire(self.user, None)
        self.assertEqual(
            (auteur, le), (self.user, self.devis.date_creation))
        self.assertEqual(texte, 'Devis DEV-PEM10-1 — Alaoui Karim')
        self.assertIsNone(lire(self.autre, None))
        self.assertIsNone(lire(self.user, self.devis.date_creation.replace(
            year=self.devis.date_creation.year + 1)))

    def test_pdf_vu(self):
        lire = self.gestes['voir_pdf_devis'].lire
        auteur, _, texte = lire(
            instance=self.devis, kind='devis', user=self.user)
        self.assertEqual(auteur, self.user)
        self.assertNotIn('1500', texte)
        self.assertIsNone(lire(
            instance=self.devis, kind='facture', user=self.user))
        # Rendu sans demandeur (tâche de fond, page publique) : rien.
        recus = []

        def abonne(sender, **kwargs):
            recus.append(lire(**kwargs))
        document_pdf_generated.connect(abonne, dispatch_uid='pem10_test')
        self.addCleanup(
            document_pdf_generated.disconnect, dispatch_uid='pem10_test')
        _signaler_pdf_genere(self.devis.pk)
        self.assertEqual(recus, [None])
        # « Générer PDF » : la tâche porte le demandeur (PEM11).
        _signaler_pdf_genere(self.devis.pk, user_id=self.user.pk)
        self.assertEqual(recus[-1][0], self.user)

    def test_devis_envoye(self):
        lire = self.gestes['envoyer_devis'].lire
        self.assertEqual(
            lire(devis=self.devis, user=self.user,
                 ancien_statut='brouillon')[0], self.user)
        self.assertIsNone(lire(
            devis=self.devis, user=None, ancien_statut='brouillon'))

    def test_decision(self):
        geste = self.gestes['noter_decision']
        self.assertEqual(
            geste.evenements, ('devis_accepted', 'devis_refused'))
        self.assertEqual(
            geste.lire(devis=self.devis, user=self.user,
                       motif_refus='prix')[0], self.user)
        # Signature en ligne par le client : ``user=None``.
        self.assertIsNone(geste.lire(devis=self.devis, user=None))
