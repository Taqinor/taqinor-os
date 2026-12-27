"""Reçu et compte rendu d'intervention : nom du client dans l'ordre, montant
« 294 000,00 DH », bande légale complète du profil société. Sans base."""
import re
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.template.loader import get_template
from django.test import SimpleTestCase

from apps.ventes.utils import pdf

SOCIETE = {
    'entreprise_nom': 'Solaire Exemple', 'entreprise_forme_juridique': 'SARL',
    'entreprise_capital_social': '100 000 DH', 'entreprise_ice': '000111222333444',
    'entreprise_if': '55667788', 'entreprise_rc': '9911', 'entreprise_patente': '33445566'}
MENTIONS = ('Solaire Exemple SARL au capital de 100 000 DH',
            'ICE : 000111222333444 | IF : 55667788 | RC : 9911 | Patente : 33445566')


def _texte(html):
    return re.sub(r'\s+', ' ', html)


class RecuTests(SimpleTestCase):
    def _recu(self, societe=SOCIETE, reste=None):
        facture = SimpleNamespace(
            reference='FAC-1', devis_id=None, montant_du=Decimal('1234.5'),
            client=SimpleNamespace(nom='Atlas Plast', prenom='Usine'))
        paiement = SimpleNamespace(
            company=None, facture_id=1, facture=facture, montant=Decimal('294000.00'),
            numero_recu='REC-0001', date_paiement=None, mode='virement', reference='',
            get_mode_display=lambda: 'Virement')

        def francais(context, *_a, **_k):
            context['L'] = lambda cle: cle
        with mock.patch.object(pdf, '_company_context', return_value=dict(societe)), \
                mock.patch.object(pdf, 'reste_vente_recu', return_value=reste), \
                mock.patch.object(pdf, '_contexte_langue', side_effect=francais), \
                mock.patch.object(pdf, '_html_to_pdf', side_effect=lambda html: html):
            return _texte(pdf.generate_recu_pdf(paiement))

    def test_nom_montants_et_mentions(self):
        html = self._recu(reste={'devis_reference': 'DEV-1', 'reste_a_payer_ttc': '9550.00'})
        self.assertIn('Usine Atlas Plast', html)
        self.assertNotIn('Atlas Plast Usine', html)
        self.assertEqual(html.count('294 000,00 DH'), 2)
        for attendu in ('1 234,50 DH', '9 550,00 DH', *MENTIONS):
            self.assertIn(attendu, html)
        self.assertNotIn('MAD', html)

    def test_mention_absente_du_profil_jamais_un_separateur_orphelin(self):
        html = self._recu({**SOCIETE, 'entreprise_ice': '', 'entreprise_forme_juridique': '',
                           'entreprise_capital_social': ''})
        self.assertIn('<div class="footer-legal"> IF : 55667788 | RC', html)
        self.assertNotIn('ICE :', html)


class CompteRenduTests(SimpleTestCase):
    def test_mentions(self):
        from apps.ventes.utils.mentions_societe import poser_mention_capital
        html = _texte(get_template('compte_rendu_intervention.html').render(
            poser_mention_capital({**SOCIETE, 'photos': {}})))
        for attendu in MENTIONS:
            self.assertIn(attendu, html)

    def test_le_generateur_pose_la_mention(self):
        from apps.installations import intervention_pdf as ip
        intervention = mock.MagicMock()
        intervention.installation.client = SimpleNamespace(prenom='Usine', nom='Atlas Plast')
        # Statut et heures réels : le générateur les compare et les date.
        intervention.statut = intervention.Statut.TERMINEE
        intervention.arrivee_site_le = intervention.depart_depot_le = None
        intervention.retour_depot_le = intervention.date_realisee = None
        with mock.patch.object(ip, '_company_context', return_value=dict(SOCIETE)), \
                mock.patch.object(ip, '_acces_au_site', return_value={}), \
                mock.patch.object(ip, '_photos_payload_embarquees', return_value=({}, 0)), \
                mock.patch.multiple(ip, _photos_payload=mock.DEFAULT, _serials_payload=mock.DEFAULT,
                                    _consommation_payload=mock.DEFAULT, _reserves_payload=mock.DEFAULT,
                                    _equipe_payload=mock.DEFAULT, _signature_payload=mock.DEFAULT,
                                    _heure_locale=mock.DEFAULT, _telephone_imprime=mock.DEFAULT), \
                mock.patch.object(ip, '_html_to_pdf'), \
                mock.patch.object(ip, '_render_html') as rendu:
            ip.compte_rendu_pdf(intervention)
        self.assertEqual(rendu.call_args.args[1]['entreprise_mention_capital'], MENTIONS[0])


class DocumentDuDevisTests(SimpleTestCase):
    def test_le_pdf_au_cadre_vide_ne_s_appelle_pas_signe(self):
        from apps.installations import documents_vente
        vente = {'devis_id': 5, 'date_acceptation': None, 'acompte_le': None}
        chantier = SimpleNamespace(pk=1, annule=False, devis_id=5, company=None)
        with mock.patch('apps.ventes.selectors_portail.documents_du_chantier', return_value=vente), \
                mock.patch.object(documents_vente, '_etapes', return_value=(1, [{'date': '2026-12-01'}])):
            documents = documents_vente.documents_de_la_vente(chantier)
        self.assertEqual([d['libelle'] for d in documents], ['Devis accepté'])
