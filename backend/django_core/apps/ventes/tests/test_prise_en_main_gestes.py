"""PEM10 — les gestes « devis » se cochent pour leur seul auteur."""
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.onboarding.preuves_prise_en_main import PALIERS_ESSENTIELS
from apps.onboarding.registre_gestes import collecter_gestes
from apps.roles.models import Role
from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS
from apps.ventes.tasks import _signaler_pdf_genere
from apps.ventes.tests._quote_engine_common import (
    make_client,
    make_company,
    make_devis,
    make_user,
)
from core.events import devis_accepted, devis_sent, document_pdf_generated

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

    def test_la_commerciale_produit_elle_meme_chaque_preuve(self):
        """Avec son seul rôle, les vraies routes : envoi, décision,
        facture, paiement. Aucune coche n'attend le geste d'un autre métier."""
        role = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=list(COMMERCIAL_PERMISSIONS))
        elle = get_user_model().objects.create_user(
            username='pem10_elle', password='x', company=self.company,
            role=role)
        devis = make_devis(
            self.company, elle, self.devis.client,
            [('Panneau mono 450W', '12', '1500')], reference='DEV-PEM10-2')
        for cle in CLES + ('encaisser_paiement',):
            self.assertIn(self.gestes[cle].droit, COMMERCIAL_PERMISSIONS, cle)
        vus = {}

        def abonne(signal, **kwargs):
            cle = 'envoyer_devis' if signal is devis_sent else 'noter_decision'
            vus[cle] = self.gestes[cle].lire(**kwargs)
        for signal in (devis_sent, devis_accepted):
            signal.connect(abonne, dispatch_uid='pem10_elle')
            self.addCleanup(signal.disconnect, dispatch_uid='pem10_elle')
        api = APIClient()
        api.force_authenticate(elle)

        def poster(route, corps):
            reponse = api.post(
                f'/api/django/ventes/{route}/', corps, format='json')
            self.assertLess(
                reponse.status_code, 300, (route, reponse.content[:300]))
            return reponse.json()
        poster(f'devis/{devis.pk}/whatsapp', {})
        poster(f'devis/{devis.pk}/accepter', {'nom': 'Karim Alaoui'})
        facture = poster(f'devis/{devis.pk}/generer-facture', {})
        poster(f'factures/{facture["id"]}/enregistrer-paiement', {
            'montant': '100.00', 'mode': 'virement',
            'date_paiement': '2026-12-26'})
        self.assertEqual(
            {cle: preuve[0] for cle, preuve in vus.items()},
            {'envoyer_devis': elle, 'noter_decision': elle})
        self.assertEqual(
            self.gestes['encaisser_paiement'].lire(elle, None)[0], elle)
