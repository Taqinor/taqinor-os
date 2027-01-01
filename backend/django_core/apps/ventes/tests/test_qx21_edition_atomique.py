"""QJR544 (Groupe QJR5, contrat QJR504) — enregistrer une édition = UNE
transaction serveur via ``replace-lines`` : en-tête (``entete``) + lignes +
choix d'écran (``etude_params``), neutre pour le statut ; trace et instantané
dans la même transaction (UNE ligne de chatter par clic sur un envoyé).

Le corps envoyé reprend la FORME de l'exemple committé
``contract_samples/devis_replace_lines_entete.json`` (PACT10).
"""
import json
from datetime import timedelta
from decimal import Decimal
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead
from apps.stock.models import Produit
from apps.ventes.models import Devis, DevisActivity, LigneDevis
from authentication.models import Company

User = get_user_model()
MONTH = timezone.now().strftime('%Y%m')
CONTRAT = (Path(__file__).resolve().parent.parent / 'contract_samples'
           / 'devis_replace_lines_entete.json')


class _EditionBase(TestCase):
    """Le jeu commun : une société, un client, un panneau, un onduleur."""

    @classmethod
    def setUpTestData(cls):
        cls.contrat = json.loads(CONTRAT.read_text(encoding='utf-8'))
        cls.company = Company.objects.create(
            nom='QJR544 Co', slug='qjr544-co')
        cls.user = User.objects.create_user(
            username='qjr544_resp', password='x', role_legacy='responsable',
            company=cls.company)
        cls.client_obj = Client.objects.create(
            company=cls.company, nom='Client', prenom='QJR544',
            email='qjr544@example.com', telephone='+212600005440')
        cls.panneau = Produit.objects.create(
            company=cls.company, nom='Panneau Canadien Solar 710W',
            sku='QJR544-PV', prix_vente=Decimal('1450'), quantite_stock=100)
        cls.onduleur = Produit.objects.create(
            company=cls.company, nom='Onduleur réseau Huawei 5kW Monophasé',
            sku='QJR544-OND', prix_vente=Decimal('9000'), quantite_stock=10)

    def setUp(self):
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def _devis(self, num, statut, company=None, client=None):
        devis = Devis.objects.create(
            company=company or self.company,
            reference=f'DEV-{MONTH}-{5440 + num * 10}',
            client=client or self.client_obj, statut=statut,
            taux_tva=Decimal('20'), remise_globale=Decimal('0'), note='avant')
        LigneDevis.objects.create(
            devis=devis, produit=self.panneau, designation=self.panneau.nom,
            quantite=Decimal('8'), prix_unitaire=Decimal('1450'),
            remise=Decimal('0'))
        return devis

    def _lignes(self):
        return [
            {'produit': self.panneau.id, 'designation': self.panneau.nom,
             'quantite': '10', 'prix_unitaire': '1450.00', 'remise': '0',
             'taux_tva': '20.00', 'type_ligne': 'produit', 'ordre': 0},
            {'produit': self.onduleur.id, 'designation': self.onduleur.nom,
             'quantite': '1', 'prix_unitaire': '9000.00', 'remise': '0',
             'taux_tva': '20.00', 'type_ligne': 'produit', 'ordre': 1},
        ]

    def _post(self, devis, corps):
        return self.api.post(
            f'/api/django/ventes/devis/{devis.id}/replace-lines/', corps,
            format='json')


class TestEditionAtomique(_EditionBase):
    def test_contrat_porte_entete_et_etude(self):
        corps = self.contrat['corps']
        self.assertIn('entete', corps)
        self.assertIn('etude_params', corps)
        self.assertNotIn('statut', corps['entete'])

    def test_ligne_invalide_rien_ne_change(self):
        devis = self._devis(1, Devis.Statut.BROUILLON)
        lignes = self._lignes()
        lignes[1]['produit'] = 999999  # produit inconnu → échec des lignes
        r = self._post(devis, {
            'lignes': lignes,
            'entete': {'remise_globale': '7', 'taux_tva': '10'}})
        self.assertEqual(r.status_code, 404, r.content)  # api-fuzz 24/10 : produit inconnu ⇒ 404
        devis.refresh_from_db()
        self.assertEqual(devis.remise_globale, Decimal('0'))
        self.assertEqual(devis.taux_tva, Decimal('20'))
        self.assertEqual(devis.lignes.count(), 1)

    def test_entete_et_lignes_appliques_ensemble(self):
        devis = self._devis(2, Devis.Statut.BROUILLON)
        # T4-X4-013 — une validité déjà passée est refusée : la clé vient du contrat
        # (sa FORME), la date est toujours à venir (jamais l'exemple figé du contrat).
        self.assertIn('date_validite', self.contrat['corps']['entete'])
        r = self._post(devis, {
            'lignes': self._lignes(),
            'entete': {'remise_globale': '5', 'note': 'après',
                       'date_validite': (timezone.localdate()
                                         + timedelta(days=30)).isoformat()},
            'etude_params': {'scenario': 'Sans batterie'}})
        self.assertEqual(r.status_code, 200, r.content)
        devis.refresh_from_db()
        self.assertEqual(devis.remise_globale, Decimal('5'))
        self.assertEqual(devis.note, 'après')
        self.assertEqual(devis.lignes.count(), 2)
        self.assertEqual(devis.etude_params.get('scenario'), 'Sans batterie')

    def test_statut_brouillon_sur_envoye_ignore(self):
        devis = self._devis(3, Devis.Statut.ENVOYE)
        r = self._post(devis, {
            'lignes': self._lignes(),
            'entete': {'statut': 'brouillon', 'note': 'corrigée'}})
        self.assertEqual(r.status_code, 200, r.content)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ENVOYE)
        self.assertEqual(devis.note, 'corrigée')

    def test_accepte_409(self):
        devis = self._devis(4, Devis.Statut.ACCEPTE)
        r = self._post(devis, {'lignes': self._lignes(),
                               'entete': {'note': 'x'}})
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('revision_possible', r.json())
        devis.refresh_from_db()
        self.assertEqual(devis.note, 'avant')

    def test_autre_societe_404(self):
        autre = Company.objects.create(nom='QJR544 Autre', slug='qjr544-autre')
        client_autre = Client.objects.create(
            company=autre, nom='Autre', email='autre544@example.com')
        devis = self._devis(5, Devis.Statut.BROUILLON, company=autre,
                            client=client_autre)
        r = self._post(devis, {'lignes': self._lignes(),
                               'entete': {'note': 'x'}})
        self.assertEqual(r.status_code, 404, r.content)

    def test_envoye_corrige_une_seule_activite(self):
        devis = self._devis(6, Devis.Statut.ENVOYE)
        avant = DevisActivity.objects.filter(
            devis=devis, field='correction_apres_envoi').count()
        r = self._post(devis, {
            'lignes': self._lignes(),
            'entete': {'note': 'corrigée', 'remise_globale': '2'},
            'etude_params': {'scenario': 'Sans batterie'}})
        self.assertEqual(r.status_code, 200, r.content)
        apres = DevisActivity.objects.filter(
            devis=devis, field='correction_apres_envoi').count()
        self.assertEqual(apres - avant, 1)

    def test_t4_x6_008_reponse_dit_les_quantites_ajustees(self):
        # T4-X6-008 (classe) — une taille de devis (``taille.nb_panneaux`` = 12)
        # différente de la ligne tapée (10) : l'écrivain réécrit 10 → 12 et la
        # réponse le DIT dans ``alertes`` (forme du contrat) ; sans surcharge : [].
        from apps.ventes.domain import overrides as registre
        devis = self._devis(9, Devis.Statut.BROUILLON)
        r = self._post(devis, {'lignes': self._lignes()})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data['alertes'], [])
        registre.ecrire_colonne(devis, registre.fusionner(
            devis, {'taille.nb_panneaux': {'valeur': 12}}, utilisateur=self.user))
        r = self._post(devis, {'lignes': self._lignes()})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIn({'code': 'enregistrement', 'message': (
            '« Panneau Canadien Solar 710W » : 10 → 12 (taille déclarée au niveau du devis : 12 panneaux).')},
            r.data['alertes'])
        self.assertEqual(set(self.contrat['exemple']['alertes'][0]), {'code', 'message'})


class EtudesAuReenregistrementTests(_EditionBase):
    """``replace-lines`` ne force les études que si une de leurs ENTRÉES a
    changé : l'écran joint ``entete`` + ``etude_params`` à chaque clic."""

    BLOCS = ('dimensionnement', 'etude_horaire', 'profils_comparatifs')

    def setUp(self):
        super().setUp()
        # Aucun accès réseau (PVGIS) : les replis du moteur, toujours les mêmes.
        coupure = mock.patch('urllib.request.urlopen', side_effect=OSError('hors réseau'))
        coupure.start()
        self.addCleanup(coupure.stop)

    def _devis_etudie(self, num):
        """Un brouillon résidentiel enregistré UNE fois par l'écran : ses
        études sont rangées, et ce premier geste les a bien calculées."""
        lead = Lead.objects.create(
            company=self.company, nom='Lead', prenom=f'replace-{num}',
            telephone='+212600005441', ville='Casablanca',
            facture_hiver=1800, ete_differente=False)
        devis = self._devis(num, Devis.Statut.BROUILLON)
        devis.lead, devis.mode_installation, devis.etude_params = lead, 'residentiel', {}
        devis.save()
        self.assertGreater(self._enregistrer(devis, self._lignes()), 0)
        devis = Devis.objects.get(pk=devis.pk)
        for bloc in self.BLOCS:
            self.assertTrue(devis.etude_params.get(bloc), bloc)
        return devis

    def _enregistrer(self, devis, lignes, *, entete=None, etude=None):
        """Le corps COMPLET de l'écran ; rend le nombre de balayages."""
        from apps.ventes import dimensionnement
        corps = {
            'lignes': lignes,
            'entete': {'mode_installation': 'residentiel', 'taux_tva': '20.00',
                       'remise_globale': '0', 'note': 'avant', **(entete or {})},
            'etude_params': {'recommended_option': None, 'nombre_proprietes': None,
                             **(etude or {})}}
        with mock.patch.object(dimensionnement, 'recommander_taille',
                               wraps=dimensionnement.recommander_taille) as balayage:
            r = self._post(devis, corps)
        self.assertEqual(r.status_code, 200, r.content)
        return balayage.call_count

    def test_prix_seul_aucune_etude_recalculee_et_totaux_justes(self):
        devis = self._devis_etudie(20)
        avant = json.dumps({b: devis.etude_params[b] for b in self.BLOCS}, sort_keys=True)
        lignes = self._lignes()
        lignes[0]['prix_unitaire'] = '1290.00'
        lignes[1]['remise'] = '10'
        self.assertEqual(self._enregistrer(devis, lignes), 0)
        devis = Devis.objects.get(pk=devis.pk)
        apres = json.dumps({b: devis.etude_params[b] for b in self.BLOCS}, sort_keys=True)
        self.assertEqual(apres, avant)
        # 10 × 1 290 + (9 000 − 10 %) = 21 000 HT ; TVA 20 % = 25 200 TTC.
        self.assertEqual(devis.total_ht, Decimal('21000'))
        self.assertEqual(devis.total_ttc, Decimal('25200'))

    def test_libelle_ou_ligne_hors_etude_aucune_etude_recalculee(self):
        devis = self._devis_etudie(21)
        transport = Produit.objects.create(
            company=self.company, nom='Transport', sku='QJR544-TR',
            prix_vente=Decimal('500'), quantite_stock=10)
        lignes = self._lignes()
        lignes[0]['designation'] = 'Panneau solaire Canadien Solar 710W'
        lignes.append({
            'produit': transport.id, 'designation': 'Transport', 'quantite': '1',
            'prix_unitaire': '500.00', 'remise': '0', 'taux_tva': '20.00',
            'type_ligne': 'produit', 'ordre': 2})
        self.assertEqual(self._enregistrer(devis, lignes), 0)
        self.assertEqual(devis.lignes.count(), 3)

    def test_quantite_de_panneaux_recalcule(self):
        devis = self._devis_etudie(22)
        kwc = devis.etude_params['etude_horaire']['kwc']
        lignes = self._lignes()
        lignes[0]['quantite'] = '12'
        self.assertGreater(self._enregistrer(devis, lignes), 0)
        devis = Devis.objects.get(pk=devis.pk)
        self.assertNotEqual(devis.etude_params['etude_horaire']['kwc'], kwc)

    def test_article_change_a_kwc_egal_recalcule(self):
        # Même puissance, même quantité : aucune empreinte ne bouge, seul le forçage voit le changement.
        devis = self._devis_etudie(23)
        autre = Produit.objects.create(
            company=self.company, nom='Panneau Jinko 710W', sku='QJR544-PV2',
            prix_vente=Decimal('1450'), quantite_stock=100)
        lignes = self._lignes()
        lignes[0].update(produit=autre.id, designation=autre.nom)
        self.assertGreater(self._enregistrer(devis, lignes), 0)

    def test_choix_d_etude_ou_remise_globale_recalcule(self):
        devis = self._devis_etudie(24)
        self.assertGreater(self._enregistrer(
            devis, self._lignes(), etude={'scenario': 'Sans batterie'}), 0)
        # Renvoyé à l'identique : plus rien à recalculer.
        self.assertEqual(self._enregistrer(
            devis, self._lignes(), etude={'scenario': 'Sans batterie'}), 0)
        self.assertGreater(self._enregistrer(
            devis, self._lignes(), entete={'remise_globale': '5'},
            etude={'scenario': 'Sans batterie'}), 0)

    def _forces_au_prix_seul(self, num, mode, moteur):
        """Deux enregistrements d'un devis ``mode``, le second ne changeant
        qu'un prix : les ``force`` reçus par l'étude ``moteur`` au second."""
        devis = self._devis(num, Devis.Statut.BROUILLON)
        devis.lead = Lead.objects.create(
            company=self.company, nom='Lead', prenom=f'replace-{num}',
            telephone='+212600005442', ville='Casablanca')
        devis.mode_installation, devis.etude_params = mode, {}
        devis.save()
        self._enregistrer(devis, self._lignes(), entete={'mode_installation': mode})
        lignes = self._lignes()
        lignes[0]['prix_unitaire'] = '1290.00'
        with mock.patch(f'apps.ventes.domain.{moteur}', return_value=None) as etude:
            self._enregistrer(devis, lignes, entete={'mode_installation': mode})
        return [appel.kwargs['force'] for appel in etude.call_args_list]

    def test_prix_seul_hors_residentiel_force_l_etude_ci(self):
        # L'empreinte C&I ignore le lead (relevés) : seul le forçage la rafraîchit.
        modes = Devis.ModeInstallation
        for num, mode in ((25, modes.COMMERCIAL), (26, modes.INDUSTRIEL)):
            with self.subTest(mode=mode.value):
                self.assertEqual(self._forces_au_prix_seul(
                    num, mode.value, 'etude_ci.rafraichir_etude_ci_devis'), [True])

    def test_prix_seul_agricole_force_l_etude_pompage(self):
        # L'empreinte pompage ne porte que l'id du lead, pas les mesures de visite.
        self.assertEqual(self._forces_au_prix_seul(
            27, Devis.ModeInstallation.AGRICOLE.value,
            'pompage.rafraichir_etude_pompage_devis'), [True])


class EntreesDEtudeTests(SimpleTestCase):
    """Les règles pures du forçage (``views/devis_edition``)."""

    def test_conseil_du_serveur_efface_par_auto_n_est_pas_un_choix(self):
        from apps.ventes.views.devis_edition import _choix_etude_changes
        conseil = {'scenario': 'Les deux', 'recommended_option': 'Sans batterie',
                   'recommended_option_auto': True}
        self.assertFalse(_choix_etude_changes(conseil, {'scenario': 'Les deux'}))
        self.assertTrue(_choix_etude_changes(conseil, {'scenario': 'Sans batterie'}))
        self.assertTrue(_choix_etude_changes(conseil, dict(
            scenario='Les deux', recommended_option='Avec batterie')))
        # Un choix du VENDEUR (sans marqueur) repassé sur « Auto » en est un.
        self.assertTrue(_choix_etude_changes(
            {'recommended_option': 'Sans batterie'}, {}))

    def test_hors_residentiel_suit_le_mode_du_devis(self):
        from apps.ventes.views.devis_edition import _hors_residentiel
        for mode in (None, '', 'residentiel'):
            self.assertFalse(_hors_residentiel(Devis(mode_installation=mode)), mode)
        for mode in ('commercial', 'industriel', 'agricole'):
            self.assertTrue(_hors_residentiel(Devis(mode_installation=mode)), mode)

    def test_roles_hors_etude_connus_et_sans_materiel_etudie(self):
        from apps.ventes.views.devis_edition import _ROLES_HORS_ETUDE
        from core.product_roles import ROLES_DEVIS, ROLES_ONDULEUR_DEVIS
        self.assertLessEqual(_ROLES_HORS_ETUDE, set(ROLES_DEVIS))
        self.assertFalse(_ROLES_HORS_ETUDE & {
            *ROLES_ONDULEUR_DEVIS, 'panneau', 'batterie', 'cable_dc'})


class AlertesDEcritureT4X6008(SimpleTestCase):
    """T4-X6-008 — les avertissements de l'écrivain à la forme ``alertes``."""

    def test_forme_des_alertes(self):
        from apps.ventes.views.devis_edition import _alertes_d_ecriture
        self.assertEqual(_alertes_d_ecriture({'avertissements': ['« A » : 1 → 2 (x).', '']}),
                         [{'code': 'enregistrement', 'message': '« A » : 1 → 2 (x).'}])
        self.assertEqual(_alertes_d_ecriture(None), [])
