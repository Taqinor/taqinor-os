"""QJR128 — la fiche de remise / garantie ne liste que l'équipement RÉELLEMENT
installé.

Avant ce correctif, ``_chantier_composants`` itérait
``devis.lignes.select_related("produit").all()`` SANS filtre d'option : un
devis à deux options CONSERVE les deux jeux de lignes en base
(``Devis.option_acceptee`` disant seulement laquelle a été retenue), donc le
document remis au client à la mise en service listait l'onduleur réseau de
l'option « sans » À CÔTÉ de l'onduleur hybride et de la batterie de l'option
« avec » — et les lignes ``optionnelle`` non activées de la même façon.

Le correctif fait passer ``_chantier_composants`` par la voie canonique
``utils.options.option_lines`` (déjà utilisée par la facturation du bon de
commande, ``views/bon_commande.py``) : filtre par l'option RÉELLEMENT
acceptée (``option_effective``) et exclut toute ligne dont
``compte_dans_totaux`` est False (optionnelle non activée, ou section/note).

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.ventes.tests.test_qjr128_fiche_remise_option"
"""
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase, tag

from authentication.models import Company
from apps.crm.models import Client
from apps.installations.models import Installation
from apps.stock.models import Produit
from apps.ventes.models import Devis, Facture, LigneDevis, LigneFacture
from apps.ventes.quote_engine.extra_docs import (
    _chantier_composants,
    _facture_resume,
    build_fiche_remise_html,
    build_lettre_relance_html,
    render_fiche_remise_pdf,
    render_lettre_relance_pdf,
)
from apps.ventes.quote_engine.lignes_classement import _item_du_devis

User = get_user_model()


def _is_pdf(blob):
    return isinstance(blob, (bytes, bytearray)) and blob[:5] == b'%PDF-'


@tag('pdf')
class _Base(TestCase):
    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='qjr128-co', defaults={'nom': 'QJR128 Co'})
        self.user = User.objects.create_user(
            username='qjr128_resp', password='x', role_legacy='responsable',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Alaoui', prenom='Yassine',
            email='qjr128@example.invalid', telephone='+212600000128')
        self.compteur = 0

    def _produit(self, nom, sku_suffix, marque='TestMarque',
                 garantie='Garantie test 5 ans'):
        self.compteur += 1
        return Produit.objects.create(
            company=self.company, nom=nom,
            sku=f'QJR128-{sku_suffix}-{self.compteur}',
            marque=marque, garantie=garantie,
            prix_vente=Decimal('10000'), prix_achat=Decimal('1'),
            quantite_stock=10, tva=Decimal('20.00'))

    def _devis_deux_options_accepte_sans(self):
        """Devis « Les deux (Sans + Avec) » — DÉCLARÉ (``etude_params``) ET
        les lignes portent réellement les deux familles, comme
        ``test_qjr_solde_deux_options._devis_deux_options`` — accepté
        « sans batterie »."""
        devis = Devis.objects.create(
            company=self.company, reference='DEV-QJR128-0001',
            client=self.client_obj, statut=Devis.Statut.ACCEPTE,
            taux_tva=Decimal('20.00'), created_by=self.user,
            option_acceptee=Devis.OptionAcceptee.SANS_BATTERIE,
            etude_params={'scenario': 'Les deux (Sans + Avec)'})
        # Ligne COMMUNE aux deux options.
        LigneDevis.objects.create(
            devis=devis, produit=self._produit('Panneau mono 550W', 'PAN'),
            designation='Panneau mono 550W', quantite=Decimal('14'),
            prix_unitaire=Decimal('1100'), remise=Decimal('0'))
        # Option « sans batterie » — onduleur réseau (DOIT rester).
        LigneDevis.objects.create(
            devis=devis, produit=self._produit('Onduleur réseau', 'RES'),
            designation='Onduleur réseau', quantite=Decimal('1'),
            prix_unitaire=Decimal('11700'), remise=Decimal('0'))
        # Option « avec batterie » — NE DOIT PAS apparaître sur la fiche d'un
        # chantier issu d'un devis accepté « sans batterie ».
        LigneDevis.objects.create(
            devis=devis, produit=self._produit('Onduleur hybride', 'HYB'),
            designation='Onduleur hybride', quantite=Decimal('1'),
            prix_unitaire=Decimal('24000'), remise=Decimal('0'))
        LigneDevis.objects.create(
            devis=devis, produit=self._produit('Batterie 5 kWh', 'BAT'),
            designation='Batterie 5 kWh', quantite=Decimal('1'),
            prix_unitaire=Decimal('14000'), remise=Decimal('0'))
        # Ligne optionnelle add-on jamais activée par le client — doit AUSSI
        # rester absente de la fiche remise (QJR128, second volet).
        LigneDevis.objects.create(
            devis=devis, produit=self._produit('Monitoring premium', 'MON'),
            designation='Monitoring premium', quantite=Decimal('1'),
            prix_unitaire=Decimal('1500'), remise=Decimal('0'),
            optionnelle=True)
        return devis

    def _chantier(self, devis):
        return Installation.objects.create(
            company=self.company, reference='CH-QJR128-0001',
            client=self.client_obj, devis=devis,
            statut=Installation.Statut.RECEPTIONNE,
            puissance_installee_kwc=Decimal('7.70'),
            type_installation=Installation.TypeInstallation.RESIDENTIEL,
            raccordement=Installation.Raccordement.MONOPHASE,
            site_adresse='Site QJR128', site_ville='Rabat',
            date_mise_en_service=date.today() - timedelta(days=3),
            date_reception=date.today(), technicien_responsable=self.user)


class TestFicheRemiseFiltreParOption(_Base):
    def test_composants_excluent_lautre_option_et_loptionnelle_non_activee(self):
        devis = self._devis_deux_options_accepte_sans()
        chantier = self._chantier(devis)
        composants = _chantier_composants(chantier)
        designations = {c['designation'] for c in composants}

        # Ligne commune + ligne de l'option acceptée (« sans ») présentes.
        self.assertIn('Panneau mono 550W', designations)
        self.assertIn('Onduleur réseau', designations)

        # L'AUTRE option (« avec batterie ») est absente en totalité.
        self.assertNotIn('Onduleur hybride', designations)
        self.assertNotIn('Batterie 5 kWh', designations)

        # La ligne optionnelle add-on non activée est absente elle aussi.
        self.assertNotIn('Monitoring premium', designations)

    def test_devis_option_unique_garde_toutes_ses_lignes(self):
        """Comportement historique inchangé : un devis à option UNIQUE (pas
        de deuxième famille réellement présente) n'est jamais filtré."""
        devis = Devis.objects.create(
            company=self.company, reference='DEV-QJR128-0002',
            client=self.client_obj, statut=Devis.Statut.ACCEPTE,
            taux_tva=Decimal('20.00'), created_by=self.user)
        LigneDevis.objects.create(
            devis=devis, produit=self._produit('Onduleur réseau', 'RES2'),
            designation='Onduleur réseau', quantite=Decimal('1'),
            prix_unitaire=Decimal('11700'), remise=Decimal('0'))
        LigneDevis.objects.create(
            devis=devis, produit=self._produit('Panneau mono 550W', 'PAN2'),
            designation='Panneau mono 550W', quantite=Decimal('10'),
            prix_unitaire=Decimal('1100'), remise=Decimal('0'))
        chantier = self._chantier(devis)
        designations = {c['designation'] for c in _chantier_composants(chantier)}
        self.assertEqual(
            designations, {'Onduleur réseau', 'Panneau mono 550W'})

    def test_la_garantie_imprimee_est_celle_du_devis(self):
        """D-ACAL-356 : la fiche de remise dit la garantie du devis auquel elle
        appartient. Accepté depuis la mise en service, le champ chiffré gagne sur le
        texte libre ; accepté avant, le texte signé reste, celui FIGÉ à l'envoi
        même si la fiche a changé. Champ vide ou devis agricole, rien ne change."""
        def remise(reference, cas, accepte_le, **champs):
            devis = Devis.objects.create(
                company=self.company, reference=reference, client=self.client_obj, date_acceptation=accepte_le,
                statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20.00'), created_by=self.user, **champs)
            for nom, texte, mois, production, *_ in cas:
                produit = self._produit(nom, 'GAR', garantie=texte)
                Produit.objects.filter(pk=produit.pk).update(
                    garantie_mois=mois, garantie_production_mois=production)
                produit.refresh_from_db()
                LigneDevis.objects.create(
                    devis=devis, produit=produit, designation=nom, quantite=Decimal('1'),
                    prix_unitaire=Decimal('1000'), remise=Decimal('0'))
            chantier = Installation.objects.create(
                company=self.company, reference=f'CH-{reference}', client=self.client_obj, devis=devis)
            with mock.patch('apps.ventes.selectors_deploiement._instant_en_service',
                            return_value=datetime(2026, 12, 20, 9, tzinfo=timezone.utc)):
                fiche = [c['garantie'] for c in _chantier_composants(chantier)]
                imprimees = [_item_du_devis(ligne, devis.taux_tva, devis)['garantie']
                             for ligne in devis.lignes.order_by('pk')]
            return fiche, [g for g, c in zip(imprimees, cas) if c[1]]

        sans = 'Garantie selon conditions constructeur.'
        cas = (
            ('Panneau mono 550W', '12 ans produit, 30 ans performance', 144, 300,
             '12 ans produit · 25 ans performance'),
            ('Onduleur réseau', 'Garantie dix ans', 60, None, '5 ans'),
            ('Structure aluminium', '', 240, None, '20 ans produit'),
            ('Câble solaire', 'Garantie test 7 ans', None, None, 'Garantie test 7 ans'),
            ('Coffret AC', '', None, None, sans))
        avant, apres = date(2026, 12, 19), date(2026, 12, 21)
        fiche, devis = remise('DEV-QJR128-0010', cas, apres)
        self.assertEqual(fiche, [c[4] for c in cas])
        self.assertEqual(devis, [c[4] for c in cas if c[1]])
        fiche, devis = remise('DEV-QJR128-0012', cas, avant)
        self.assertEqual(fiche, [c[1] or c[4] for c in cas])
        self.assertEqual(devis, [c[1] for c in cas if c[1]])
        for reference, accepte_le in (('DEV-QJR128-0011', apres), ('DEV-QJR128-0013', avant)):
            self.assertEqual(remise(reference, cas, accepte_le, mode_installation='agricole')[0],
                             [c[1] or sans for c in cas])

    def test_html_ne_mentionne_pas_lautre_option(self):
        devis = self._devis_deux_options_accepte_sans()
        chantier = self._chantier(devis)
        composants = _chantier_composants(chantier)
        ctx = {'entreprise_nom': 'QJR128 Co'}
        client = {'nom': 'Alaoui', 'prenom': 'Yassine'}
        info = {'reference': chantier.reference,
                'puissance_kwc': chantier.puissance_installee_kwc}
        html = build_fiche_remise_html(ctx, client, info, composants)
        self.assertIn('Onduleur réseau', html)
        self.assertIn('Panneau mono 550W', html)
        self.assertNotIn('Onduleur hybride', html)
        self.assertNotIn('Batterie 5 kWh', html)
        self.assertNotIn('Monitoring premium', html)

    def test_pdf_se_rend_toujours_correctement(self):
        """Le rendu PDF de bout en bout reste valide (octets non vides) une
        fois le filtre d'option appliqué."""
        devis = self._devis_deux_options_accepte_sans()
        chantier = self._chantier(devis)
        pdf = render_fiche_remise_pdf(chantier)
        self.assertTrue(_is_pdf(pdf))
        self.assertGreater(len(pdf), 1000)


class TestLettreRelanceInchangee(_Base):
    """QJR128 Done= : « lettre de relance inchangée » — le correctif ne
    touche que ``_chantier_composants`` (fiche de remise) ; la famille des
    lettres de relance (facture, pas chantier) doit se rendre exactement
    comme avant."""

    def test_lettre_relance_toujours_valide(self):
        facture = Facture.objects.create(
            company=self.company, reference='FAC-QJR128-0001',
            client=self.client_obj, statut=Facture.Statut.EMISE,
            taux_tva=Decimal('20.00'),
            date_echeance=date.today() - timedelta(days=10))
        LigneFacture.objects.create(
            facture=facture, produit=self._produit('Onduleur hybride', 'HYB3'),
            designation='Onduleur hybride', quantite=Decimal('1'),
            prix_unitaire=Decimal('24000'), taux_tva=Decimal('20.00'))
        for niveau in (1, 2, 3):
            pdf = render_lettre_relance_pdf(facture, niveau)
            self.assertTrue(_is_pdf(pdf), f'niveau {niveau} not a PDF')
            self.assertGreater(len(pdf), 1000)

    def test_lettre_relance_html_inchangee_pour_devis_deux_options(self):
        """Même quand le CLIENT associé porte par ailleurs un devis à deux
        options, la lettre de relance (qui ne lit jamais ``devis.lignes``)
        n'est affectée par rien de ce que QJR128 a changé."""
        self._devis_deux_options_accepte_sans()
        facture = Facture.objects.create(
            company=self.company, reference='FAC-QJR128-0002',
            client=self.client_obj, statut=Facture.Statut.EMISE,
            taux_tva=Decimal('20.00'),
            date_echeance=date.today() - timedelta(days=10))
        resume = _facture_resume(facture)
        ctx = {'entreprise_nom': 'QJR128 Co'}
        client = {'nom': 'Alaoui', 'prenom': 'Yassine'}
        html = build_lettre_relance_html(ctx, client, resume, 1)
        self.assertIn('class="sign"', html)
