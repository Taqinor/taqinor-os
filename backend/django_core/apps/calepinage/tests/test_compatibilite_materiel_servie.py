"""ACAL901 — la compatibilité du matériel désigné, servie au calepinage par le
sélecteur de ventes ``compatibilite_du_materiel`` (verdicts RELAYÉS tels
quels de ``ventes.compatibilites``, jamais recalculés).

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \\
        -Modules "apps.calepinage.tests.test_compatibilite_materiel_servie"
"""
from decimal import Decimal
from unittest import mock

from django.test import TestCase

from apps.stock.models import Produit
from apps.ventes.selectors_calepinage import compatibilite_du_materiel
from authentication.models import Company

VERDICTS = 'apps.ventes.compatibilites.'
PORTE = 'apps.ventes.conception.porte_calepinage.'


class CompatibiliteDuMaterielTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.co = Company.objects.create(nom='ACAL901 Co', slug='acal901-co')
        cls.autre = Company.objects.create(nom='ACAL901 Autre', slug='acal901-autre')

        def produit(company, nom):
            return Produit.objects.create(company=company, nom=nom,
                                          prix_vente=Decimal('1000'),
                                          prix_achat=Decimal('600'))

        cls.panneau = produit(cls.co, 'Panneau 710W sans fiche')
        cls.onduleur = produit(cls.co, 'Onduleur 5 kW sans fiche')
        cls.batterie = produit(cls.co, 'Batterie 5 kWh sans fiche')
        cls.onduleur_autre = produit(cls.autre, 'Onduleur d\'une autre société')

    def test_incompatible_rend_ses_raisons(self):
        raisons = ['Voc à froid 1 120 V au-dessus des 1 000 V admissibles']
        with mock.patch(VERDICTS + 'verdict_panneau_onduleur', return_value={
                'statut': 'incompatible', 'raisons': raisons, 'detail': ''}):
            r = compatibilite_du_materiel(self.panneau.pk, self.onduleur.pk, self.co)
        self.assertEqual(r['panneau_onduleur'],
                         {'statut': 'incompatible', 'raisons': raisons})
        self.assertIsNone(r['batterie_onduleur'])

    def test_reserve_relaye_tel_quel(self):
        with mock.patch(VERDICTS + 'verdict_panneau_onduleur', return_value={
                'statut': 'reserve', 'raisons': ['écrêtage'], 'nb_chaines': 2}):
            r = compatibilite_du_materiel(self.panneau.pk, self.onduleur.pk, self.co)
        self.assertEqual(r['panneau_onduleur'], {'statut': 'reserve',
                                                 'raisons': ['écrêtage']})

    def test_fiche_vide_inconnu_avec_champs_manquants(self):
        r = compatibilite_du_materiel(self.panneau.pk, self.onduleur.pk, self.co)
        self.assertEqual(r['panneau_onduleur']['statut'], 'inconnu')
        self.assertIn('complétez la fiche', r['panneau_onduleur']['raisons'][0])

    def test_acal901_fiche_vide_nomme_chaque_champ_manquant(self):
        """ACAL901 — fiche manquante => inconnu AVEC la liste des champs manquants."""
        r = compatibilite_du_materiel(self.panneau.pk, self.onduleur.pk, self.co)
        verdict = r['panneau_onduleur']
        self.assertEqual(verdict['statut'], 'inconnu')
        self.assertEqual(len(verdict['raisons']), 1)
        raison = verdict['raisons'][0]
        for champ in ('puissance crête (Wc)', 'Vmp (V)', 'Voc (V)', 'Isc (A)',
                      'Imp (A)', 'coefficient de température Voc'):
            self.assertIn(champ, raison)

    def test_autre_societe_ou_id_inconnu_inconnu(self):
        r = compatibilite_du_materiel(self.panneau.pk, self.onduleur_autre.pk, self.co)
        self.assertEqual(r['panneau_onduleur']['statut'], 'inconnu')
        self.assertEqual(r['panneau_onduleur']['raisons'],
                         ['onduleur introuvable dans le catalogue de la société'])
        r = compatibilite_du_materiel(None, self.onduleur.pk, self.co)
        self.assertEqual(r['panneau_onduleur']['statut'], 'inconnu')

    def test_batterie_donnee_verdict_batterie_onduleur(self):
        with mock.patch(VERDICTS + 'verdict_batterie_onduleur', return_value={
                'statut': 'compatible', 'raisons': []}) as verdict:
            r = compatibilite_du_materiel(self.panneau.pk, self.onduleur.pk,
                                          self.co, batterie_id=self.batterie.pk)
        verdict.assert_called_once()
        self.assertEqual(r['batterie_onduleur'], {'statut': 'compatible',
                                                  'raisons': []})

    def test_devis_lie_rend_le_refus_que_le_devis_opposera(self):
        """Critique lot22 (F2) — ``devis_id`` : la raison du refus de la
        génération du devis (même verdict, au froid du lead), sinon ``None`` ;
        sans ``devis_id`` la sortie n'a pas cette clé."""
        devis = mock.Mock(lead=None)
        lecture = mock.Mock()
        lecture.objects.filter.return_value.first.return_value = devis
        refus = {'statut': 'incompatible', 'raisons': ['courant d’entrée dépassé']}
        with mock.patch('apps.ventes.models.Devis', lecture), \
                mock.patch(PORTE + 'calepinage_lie_au_devis', return_value=None), \
                mock.patch(VERDICTS + 'froid_du_lead', return_value=4.2) as froid, \
                mock.patch(VERDICTS + 'verdict_panneau_onduleur',
                           return_value=refus) as verdict:
            r = compatibilite_du_materiel(self.panneau.pk, self.onduleur.pk,
                                          self.co, devis_id=41)
        lecture.objects.filter.assert_called_once_with(company=self.co, pk=41)
        froid.assert_called_once_with(None, devis)
        self.assertEqual(verdict.call_args.kwargs, {'froid': 4.2})
        self.assertEqual(r['refus_au_devis'], 'courant d’entrée dépassé')
        with mock.patch('apps.ventes.models.Devis', lecture), \
                mock.patch(PORTE + 'calepinage_lie_au_devis', return_value=None), \
                mock.patch(VERDICTS + 'froid_du_lead', return_value=None), \
                mock.patch(VERDICTS + 'verdict_panneau_onduleur', return_value={
                    'statut': 'reserve', 'raisons': ['écrêtage']}):
            r = compatibilite_du_materiel(self.panneau.pk, self.onduleur.pk,
                                          self.co, devis_id=41)
        self.assertIsNone(r['refus_au_devis'])
        r = compatibilite_du_materiel(self.panneau.pk, self.onduleur.pk, self.co)
        self.assertNotIn('refus_au_devis', r)

    def test_lot69_refus_au_devis_juge_la_pose_comme_la_garde(self):
        """Lot 69 (couple-suite) — ``refus_au_devis`` lit LA fonction de la garde
        (``composition._refus_sur_la_pose_du_devis``) : une pose refusée que la configuration
        supposée accepte ⇒ le refus de la pose est annoncé ; une pose qui passe alors que la
        configuration supposée refuse ⇒ aucun refus annoncé. Mutant « configuration supposée
        d'abord » ⇒ rouge dans les deux sens."""
        devis = mock.Mock(lead=None, company=self.co, pk=41)
        lecture = mock.Mock()
        lecture.objects.filter.return_value.first.return_value = devis
        refus_pose = ['pose relue — tension à vide par grand froid 51,3 V au-dessus de 40,0 V']
        cas = ((refus_pose, 'compatible', refus_pose[0]),
               ([], 'incompatible', None))
        for refus, statut_suppose, attendu in cas:
            with self.subTest(statut_suppose=statut_suppose), \
                    mock.patch('apps.ventes.models.Devis', lecture), \
                    mock.patch(PORTE + 'calepinage_lie_au_devis', return_value=mock.Mock(pk=7)), \
                    mock.patch(PORTE + 'pose_du_calepinage',
                               return_value={'complete': True, 'nb_panneaux': 12}), \
                    mock.patch(PORTE + 'refus_du_couple_sur_la_pose', return_value=refus) as juge, \
                    mock.patch(VERDICTS + 'froid_du_lead', return_value=None), \
                    mock.patch(VERDICTS + 'verdict_panneau_onduleur', return_value={
                        'statut': statut_suppose, 'raisons': ['configuration supposée']}):
                r = compatibilite_du_materiel(self.panneau.pk, self.onduleur.pk,
                                              self.co, devis_id=41)
            self.assertEqual(r['refus_au_devis'], attendu)
            juge.assert_called_once_with(self.co, 7, self.panneau.pk, self.onduleur.pk)
