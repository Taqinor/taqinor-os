"""NTSRV28 — Fiche de synthèse ticket imprimable (PDF INTERNE).

Critère d'acceptation : le PDF ne contient JAMAIS ``Produit.prix_achat`` ni
aucun champ de marge. Il est rendu par WeasyPrint (pile facture legacy) et
surtout PAS par le moteur ``quote_engine``, réservé aux devis client
(règle #4).

Run :
    docker compose exec django_core python manage.py test apps.sav.tests_ntsrv28 -v 2
"""
import re
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.installations.models import Installation, Intervention
from apps.sav.models import (
    CauseDefaillance, Equipement, PieceConsommee, RemedeDefaillance, Ticket,
    TicketActivity,
)
from apps.stock.models import Produit

User = get_user_model()

#: Prix d'achat volontairement IMPROBABLE : s'il apparaît dans le rendu, ce
#: n'est pas une coïncidence (garde anti-fuite sur le RENDU, pas sur un
#: chiffre nu banal).
PRIX_ACHAT_TEMOIN = '987654.32'

#: Blocs `<style>` : la feuille de style porte des dizaines de
#: ``margin: 0`` — « marge » y est une PROPRIÉTÉ CSS, jamais une donnée
#: affichée. Les scanner reviendrait à rendre la garde toujours rouge.
_STYLE = re.compile(r'<style\b[^>]*>.*?</style>', re.S | re.I)
#: Pied de page : « Ne contient aucun prix d'achat ni aucune marge » est la
#: PROMESSE imprimée sur la fiche, pas une fuite. Elle est vérifiée à part
#: (``test_aucun_prix_achat_ni_marge`` exige qu'elle soit bien présente).
_PIED = re.compile(r'<div class="footer">.*?</div>', re.S | re.I)
#: « marge » / « marges » comme MOT — pas la sous-chaîne de « margin ».
_MOT_MARGE = re.compile(r'\bmarges?\b', re.I)


def _corps_visible(html):
    """Rendu de la fiche sans sa feuille de style ni son pied de page."""
    return _PIED.sub('', _STYLE.sub('', html))


@patch('apps.ventes.utils.pdf._download', return_value=None)
class NTSRV28FicheTicketPdfTest(TestCase):
    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='sav-ntsrv28', defaults={'nom': 'Sav Co NTSRV28'})
        self.user = User.objects.create_user(
            username='ntsrv28_resp', password='x', role_legacy='responsable',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Bennani', prenom='Karim')
        self.installation = Installation.objects.create(
            company=self.company, reference='CHT-NTSRV28',
            client=self.client_obj)
        self.produit = Produit.objects.create(
            company=self.company, nom='Onduleur NTSRV28', sku='NTSRV28-OND',
            prix_achat=PRIX_ACHAT_TEMOIN, prix_vente=1500)
        self.equipement = Equipement.objects.create(
            company=self.company, produit=self.produit,
            installation=self.installation, numero_serie='NTSRV28-SN-1')
        self.cause = CauseDefaillance.objects.create(
            company=self.company, nom='Défaut composant')
        self.remede = RemedeDefaillance.objects.create(
            company=self.company, nom='Remplacement pièce')
        self.ticket = Ticket.objects.create(
            company=self.company, reference='SAV-NTSRV28-1',
            client=self.client_obj, installation=self.installation,
            equipement=self.equipement, cause=self.cause, remede=self.remede,
            description='Onduleur en défaut depuis lundi.',
            statut=Ticket.Statut.RESOLU, cout=4321,
            technicien_responsable=self.user)
        TicketActivity.objects.create(
            company=self.company, ticket=self.ticket,
            kind=TicketActivity.Kind.NOTE, user=self.user,
            body='Diagnostic réalisé sur site.')
        TicketActivity.objects.create(
            company=self.company, ticket=self.ticket,
            kind=TicketActivity.Kind.MODIFICATION, user=self.user,
            field='statut', field_label='Statut',
            old_value='Nouveau', new_value='Résolu')
        PieceConsommee.objects.create(
            company=self.company, ticket=self.ticket, produit=self.produit,
            quantite=2)
        self.intervention = Intervention.objects.create(
            company=self.company, installation=self.installation,
            ticket=self.ticket, type_intervention=list(Intervention.Type)[0],
            technicien=self.user, compte_rendu='Remplacement onduleur.')

        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def _url(self, pk=None):
        return f'/api/django/sav/tickets/{pk or self.ticket.pk}/fiche-pdf/'

    def _html_par_la_route(self, chemin, user):
        """HTML du PDF servi à ``user`` par la route ``chemin`` du ticket."""
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        with patch('apps.sav.pdf._html_to_pdf') as mock_pdf:
            mock_pdf.return_value = b'%PDF-fake'
            rep = api.get(f'/api/django/sav/tickets/{self.ticket.pk}/{chemin}/')
            self.assertEqual(rep.status_code, 200, chemin)
            return mock_pdf.call_args[0][0]

    def test_p47_01_pdf_du_ticket_sans_montant_pour_le_technicien(self, _dl):
        """P47-01 — « Rapport d'intervention » et ``fiche-pdf`` téléchargés par
        un profil sans le droit des montants : description, compte rendu et
        journal passent par le point de masque de l'écran (l'expression part,
        la phrase reste) ; le responsable lit tout."""
        from apps.roles.models import Role
        from core import texte_libre
        texte = 'Onduleur à refixer.\n900 DH facturés, reste 4 500 à encaisser.'
        tech = User.objects.create_user(
            username='ntsrv28_tech', password='x', company=self.company,
            role=Role.objects.create(company=self.company, nom='Technicien',
                                     permissions=['sav_voir']))
        Ticket.objects.filter(pk=self.ticket.pk).update(
            description=texte, technicien_responsable=tech)
        type(self.intervention).objects.filter(pk=self.intervention.pk).update(
            compte_rendu=texte)
        TicketActivity.objects.create(
            company=self.company, ticket=self.ticket,
            kind=TicketActivity.Kind.NOTE, user=self.user, body=texte)
        for chemin in ('rapport-pdf', 'fiche-pdf'):
            lu = self._html_par_la_route(chemin, tech)
            self.assertNotIn('900 DH', lu, chemin)
            self.assertNotIn('4 500', lu, chemin)
            self.assertIn('Onduleur à refixer', lu, chemin)
            # Rapport remis au client : jamais la mention interne ; fiche
            # interne : la mention, comme à l'écran.
            self.assertEqual(texte_libre.MENTION in lu, chemin == 'fiche-pdf', chemin)
            # CHOIX (24/12) : le rapport remis au CLIENT ne porte aucun montant
            # écrit, quel que soit le profil qui l'imprime ; la fiche interne
            # reste entière pour qui a le droit.
            entier = self._html_par_la_route(chemin, self.user)
            self.assertEqual('900 DH' in entier, chemin == 'fiche-pdf', chemin)
            self.assertEqual('4 500' in entier, chemin == 'fiche-pdf', chemin)

    def test_libelles_et_pieces_sans_montant_pour_le_technicien(self, _dl):
        from apps.roles.models import Role
        from apps.sav.models import TicketWorksheet, WorksheetMaintenanceModele
        tech = User.objects.create_user(
            username='ntsrv28_tech2', password='x', company=self.company,
            role=Role.objects.create(company=self.company, nom='Technicien',
                                     permissions=['sav_voir']))
        Ticket.objects.filter(pk=self.ticket.pk).update(technicien_responsable=tech)
        CauseDefaillance.objects.filter(pk=self.cause.pk).update(nom='Panne (750 DH)')
        RemedeDefaillance.objects.filter(pk=self.remede.pk).update(nom='Pièce à 760 DH')
        Produit.objects.filter(pk=self.produit.pk).update(nom='Fusible, retenue 770 DH')
        modele = WorksheetMaintenanceModele.objects.create(
            company=self.company, nom='Visite (780 DH)',
            champs=[{'cle': 'a', 'libelle': 'Serrage (790 DH)', 'type': 'texte'}])
        TicketWorksheet.objects.create(
            company=self.company, ticket=self.ticket, modele=modele, valeurs={'a': 'ok'})
        fiche = self._html_par_la_route('fiche-pdf', tech)
        for montant in ('750 DH', '760 DH', '770 DH', '780 DH', '790 DH'):
            self.assertNotIn(montant, fiche)
        rapport = self._html_par_la_route('rapport-pdf', tech)
        for montant in ('780 DH', '790 DH'):
            self.assertNotIn(montant, rapport)

    def _html(self):
        """Rend la fiche en interceptant la conversion PDF → HTML brut."""
        with patch('apps.sav.pdf._html_to_pdf') as mock_pdf:
            mock_pdf.return_value = b'%PDF-fake'
            from apps.sav.pdf import fiche_synthese_ticket_pdf
            fiche_synthese_ticket_pdf(self.ticket)
            return mock_pdf.call_args[0][0]

    # ── Critère d'acceptation : zéro prix d'achat, zéro marge ────────────
    def test_aucun_prix_achat_ni_marge(self, _dl):
        html = self._html()
        self.assertNotIn('prix_achat', html)
        self.assertNotIn(PRIX_ACHAT_TEMOIN, html)
        self.assertNotIn('987 654', html)
        # Le MOT « marge » ne doit apparaître nulle part dans le corps rendu
        # (libellé de colonne, cellule, section…). On exclut la feuille de
        # style (``margin:``) et le pied de page, dont la mention est la
        # promesse elle-même — exigée juste après.
        fuite = _MOT_MARGE.search(_corps_visible(html))
        self.assertIsNone(
            fuite,
            f'Le mot « marge » apparaît dans le corps de la fiche : '
            f'{fuite.group(0) if fuite else ""}')
        self.assertIn(
            "Ne contient aucun prix d'achat ni aucune marge", html)

    def test_aucun_cout_interne_du_ticket(self, _dl):
        self.assertNotIn('4321', self._html())

    def test_piece_affichee_sans_prix(self, _dl):
        html = self._html()
        self.assertIn('Onduleur NTSRV28', html)
        self.assertIn('Pièces utilisées', html)

    # ── Contenu ──────────────────────────────────────────────────────────
    def test_historique_complet_present(self, _dl):
        html = self._html()
        self.assertIn('Historique complet', html)
        self.assertIn('Diagnostic réalisé sur site.', html)
        # Une ligne de modification est rendue « ancien → nouveau ».
        self.assertIn('Nouveau', html)
        self.assertIn('Résolu', html)

    def test_cause_et_remede_presents(self, _dl):
        html = self._html()
        self.assertIn('Défaut composant', html)
        self.assertIn('Remplacement pièce', html)

    def test_signature_omise_quand_absente(self, _dl):
        self.assertNotIn('Signature client', self._html())

    def test_signature_rendue_quand_presente(self, _dl):
        self.intervention.signature_client = (
            'data:image/png;base64,NTSRV28FAKESIGNATURE')
        self.intervention.signataire_nom = 'Karim Bennani'
        self.intervention.save(
            update_fields=['signature_client', 'signataire_nom'])
        html = self._html()
        self.assertIn('Signature client', html)
        self.assertIn('Karim Bennani', html)

    def test_document_marque_interne(self, _dl):
        self.assertIn('Document interne', self._html())

    # ── Moteur : WeasyPrint, JAMAIS le quote_engine (règle #4) ───────────
    def test_n_utilise_pas_le_moteur_de_devis(self, _dl):
        import apps.sav.pdf as sav_pdf

        with open(sav_pdf.__file__, encoding='utf-8') as fichier:
            source = fichier.read()
        self.assertNotIn('quote_engine', source)

    # ── Endpoint ─────────────────────────────────────────────────────────
    def test_endpoint_renvoie_un_pdf(self, _dl):
        resp = self.api.get(self._url())
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp['Content-Type'], 'application/pdf')
        self.assertEqual(resp.content[:4], b'%PDF')
        self.assertIn('fiche-ticket-SAV-NTSRV28-1.pdf',
                      resp['Content-Disposition'])

    def test_endpoint_autre_societe_404(self, _dl):
        autre, _ = Company.objects.get_or_create(
            slug='sav-ntsrv28-b', defaults={'nom': 'Autre NTSRV28'})
        client_etranger = Client.objects.create(
            company=autre, nom='Étranger', prenom='X')
        etranger = Ticket.objects.create(
            company=autre, reference='SAV-NTSRV28-ETR',
            client=client_etranger)
        resp = self.api.get(self._url(etranger.pk))
        self.assertEqual(resp.status_code, 404)
