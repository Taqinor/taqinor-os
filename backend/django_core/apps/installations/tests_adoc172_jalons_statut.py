"""ADOC172 — le passage du chantier à ``materiel_commande`` puis ``installe``
publie les jalons « Matériel » / « Installation » du suivi client (phases
portail ``appro`` / ``pose``) via ``synchroniser_jalon_portail``."""
import datetime
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.installations import jalon_reception
from apps.installations.jalon_reception import tranche_exigible
from apps.installations.models import Installation, JalonProjet
from apps.installations.services import (
    changer_statut_chantier, create_installation_from_devis,
)
from apps.ventes.models import Devis, ShareLink
from authentication.models import Company

User = get_user_model()
MONTH = timezone.now().strftime('%Y%m')


class JalonsStatutTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='ADOC172 Co')
        self.user = User.objects.create_user(
            username='adoc172', password='x', company=self.company)
        client = Client.objects.create(
            company=self.company, nom='Client', prenom='ADOC172',
            telephone='+212600000172')
        self.devis = Devis.objects.create(
            company=self.company, reference=f'DEV-{MONTH}-ADOC17201',
            client=client, statut=Devis.Statut.ACCEPTE,
            date_acceptation=datetime.date(2026, 8, 26),
            taux_tva=Decimal('20'))
        self.link = ShareLink.for_devis(self.devis)
        self.chantier, _ = create_installation_from_devis(
            self.devis, self.user, self.company)
        self.api = APIClient()

    def _passer(self, statut):
        inst = Installation.objects.get(pk=self.chantier.pk)
        changer_statut_chantier(inst, statut, self.user, verifier_gates=False)

    def _suivi(self):
        resp = self.api.get(f'/api/django/ventes/suivi/{self.link.token}/')
        self.assertEqual(resp.status_code, 200, resp.content)
        return resp.data, {m['key']: m for m in resp.data['milestones']}

    def test_materiel_commande_coche_materiel(self):
        self._passer(Installation.Statut.MATERIEL_COMMANDE)
        _, ms = self._suivi()
        self.assertTrue(ms['materiel']['done'])
        # ACHT1924 : le jour d'un clic n'est pas une date dite au client.
        self.assertIsNone(ms['materiel']['date'])
        self.assertFalse(ms['installation']['done'])

    def test_installe_coche_installation(self):
        self._passer(Installation.Statut.MATERIEL_COMMANDE)
        self._passer(Installation.Statut.INSTALLE)
        data, ms = self._suivi()
        self.assertTrue(ms['installation']['done'])
        self.assertIsNone(ms['installation']['date'])
        self.assertEqual(data['mis_a_jour_le'], ms['accepte']['date'])

    def _dates(self, phase):
        """(date du jalon interne, date du jalon du portail) de ``phase``."""
        from apps.portail.models import JalonChantierPortail
        return (JalonProjet.objects.get(installation=self.chantier, phase=phase).date_reelle,
                JalonChantierPortail.objects.get(
                    company=self.company, chantier_id=self.chantier.pk,
                    cle_phase=phase).date_jalon)

    def test_clic_sans_date_n_ecrit_aucune_date(self):
        """Le jour du clic n'est la date ni du matériel ni de l'installation, y
        compris après un recul puis un nouveau clic. ROUGE AVANT : aujourd'hui."""
        Phase, Statut = JalonProjet.Phase, Installation.Statut
        for statut in (Statut.MATERIEL_COMMANDE, Statut.INSTALLE,
                       Statut.SIGNE, Statut.MATERIEL_COMMANDE, Statut.INSTALLE):
            self._passer(statut)
        self.assertEqual(self._dates(Phase.APPRO), (None, None))
        self.assertEqual(self._dates(Phase.POSE), (None, None))

    def test_date_saisie_avant_le_clic_est_celle_du_jalon(self):
        Phase, Statut = JalonProjet.Phase, Installation.Statut
        commande = timezone.localdate() - datetime.timedelta(days=12)
        pose = timezone.localdate() - datetime.timedelta(days=5)
        Installation.objects.filter(pk=self.chantier.pk).update(
            date_materiel_commande=commande, date_pose_reelle=pose)
        self._passer(Statut.MATERIEL_COMMANDE)
        self._passer(Statut.INSTALLE)
        self.assertEqual(self._dates(Phase.APPRO), (commande, commande))
        self.assertEqual(self._dates(Phase.POSE), (pose, pose))

    def test_annulation_decoche(self):
        self._passer(Installation.Statut.MATERIEL_COMMANDE)
        self._passer(Installation.Statut.INSTALLE)
        Installation.objects.filter(pk=self.chantier.pk).update(annule=True)
        _, ms = self._suivi()
        self.assertFalse(ms['materiel']['done'])
        self.assertFalse(ms['installation']['done'])

    def test_idempotent(self):
        self._passer(Installation.Statut.MATERIEL_COMMANDE)
        self._passer(Installation.Statut.INSTALLE)
        self._passer(Installation.Statut.MATERIEL_COMMANDE)
        self._passer(Installation.Statut.INSTALLE)
        for phase in (JalonProjet.Phase.APPRO, JalonProjet.Phase.POSE):
            self.assertEqual(JalonProjet.objects.filter(
                installation=self.chantier, phase=phase).count(), 1)

    def test_retour_a_installe_defait_la_reception(self):
        """AARG46 — RÉCEPTIONNÉ → INSTALLÉ : jalon RÉCEPTION non atteint, plus
        de solde « à facturer », jalon portail non atteint ; nouvelle
        réception : atteint de nouveau, un seul jalon."""
        from apps.installations.services import chantiers_a_facturer
        from apps.portail.models import JalonChantierPortail

        def etat():
            jalons = JalonProjet.objects.filter(
                installation=self.chantier, phase=JalonProjet.Phase.RECEPTION)
            portail = JalonChantierPortail.objects.get(
                company=self.company, chantier_id=self.chantier.pk,
                cle_phase=JalonProjet.Phase.RECEPTION)
            a_facturer = any(
                c['installation_id'] == self.chantier.pk
                and c['jalon_id'] == jalons.get().pk for c in chantiers_a_facturer(self.company))
            return jalons.count(), jalons.get().atteint, portail.atteint, a_facturer

        self._passer(Installation.Statut.INSTALLE)
        self._passer(Installation.Statut.RECEPTIONNE)
        self.assertEqual(etat(), (1, True, True, True))
        self._passer(Installation.Statut.INSTALLE)
        self.assertEqual(etat(), (1, False, False, False))
        self._passer(Installation.Statut.RECEPTIONNE)
        self.assertEqual(etat(), (1, True, True, True))
        self._passer(Installation.Statut.CLOTURE)  # en avant : rien défait
        self.assertEqual(etat(), (1, True, True, True))

    def test_recul_defait_pose_et_appro(self):
        """ACSV3 (C-ACSV-004) — « Installé » ramené à « Planifié » : `pose`
        non atteint (interne + portail), `appro` atteint ; ramené à
        « Signé » : `appro` non atteint ; ré-avancer réatteint (un jalon par
        phase). ROUGE AVANT : `pose` atteint après le recul."""
        from apps.portail.models import JalonChantierPortail

        def etat(phase):
            jalon = JalonProjet.objects.get(
                installation=self.chantier, phase=phase)
            portail = JalonChantierPortail.objects.get(
                company=self.company, chantier_id=self.chantier.pk,
                cle_phase=phase)
            return jalon.atteint, portail.atteint

        Phase = JalonProjet.Phase
        self._passer(Installation.Statut.MATERIEL_COMMANDE)
        self._passer(Installation.Statut.INSTALLE)
        self.assertEqual(etat(Phase.POSE), (True, True))
        self._passer(Installation.Statut.PLANIFIE)
        self.assertEqual(etat(Phase.POSE), (False, False))
        self.assertEqual(etat(Phase.APPRO), (True, True))
        _, ms = self._suivi()
        self.assertFalse(ms['installation']['done'])
        self.assertTrue(ms['materiel']['done'])
        self._passer(Installation.Statut.SIGNE)
        self.assertEqual(etat(Phase.APPRO), (False, False))
        _, ms = self._suivi()
        self.assertFalse(ms['materiel']['done'])
        self._passer(Installation.Statut.MATERIEL_COMMANDE)
        self._passer(Installation.Statut.INSTALLE)
        self.assertEqual(etat(Phase.POSE), (True, True))
        self.assertEqual(etat(Phase.APPRO), (True, True))
        for phase in (Phase.APPRO, Phase.POSE):
            self.assertEqual(JalonProjet.objects.filter(
                installation=self.chantier, phase=phase).count(), 1)

    def test_recul_efface_la_reception_et_re_reception_recale_le_parc(self):
        """ACSV31 (C-ACSV-041) — recul depuis « Réceptionné » : dates de
        réception remises à nul (note), définitive refusée (409) ; une
        re-réception du jour recale pose et fin de garantie du parc.
        ROUGE AVANT : date du 08/08 gardée, définitive 200."""
        from apps.installations.models import InstallationActivity
        from apps.sav.models import Equipement
        from apps.stock.models import Produit
        admin = User.objects.create_user(
            username='adoc172-admin', password='x', company=self.company,
            role_legacy='admin')
        self.api.force_authenticate(admin)
        ancienne = datetime.date(2026, 8, 8)
        self._passer(Installation.Statut.INSTALLE)
        self._passer(Installation.Statut.RECEPTIONNE)
        Installation.objects.filter(pk=self.chantier.pk).update(date_reception=ancienne)
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur ACSV31', sku='OND-ACSV31',
            prix_achat=0, prix_vente=10, garantie_mois=120)
        eq = Equipement.objects.create(
            company=self.company, produit=produit, installation=self.chantier,
            numero_serie='SN-ACSV31', date_pose=ancienne)
        eq.recompute_garanties()
        eq.save()
        self._passer(Installation.Statut.INSTALLE)
        inst = Installation.objects.get(pk=self.chantier.pk)
        self.assertIsNone(inst.date_reception)
        self.assertIsNone(inst.date_reception_definitive)
        self.assertTrue(InstallationActivity.objects.filter(
            installation=inst, body='Réception du 08/08/2026 défaite.').exists())
        r = self.api.post(
            f'/api/django/installations/chantiers/{inst.pk}/reception-definitive/')
        self.assertEqual(r.status_code, 409, getattr(r, 'data', r))
        self._passer(Installation.Statut.RECEPTIONNE)
        inst.refresh_from_db()
        aujourdhui = timezone.localdate()
        self.assertEqual(inst.date_reception, aujourdhui)
        eq.refresh_from_db()
        self.assertEqual(eq.date_pose, aujourdhui)
        self.assertEqual(eq.date_fin_garantie.year, aujourdhui.year + 10)
        self.assertNotIn('date_reception_defaite', inst.custom_data or {})

    def test_cle_reception_defaite_non_ecrivable(self):
        """ACSV113 (C-ACSV-OPT1-031) — un PATCH ne l'écrit ni ne l'efface.
        ROUGE AVANT : clé effacée par `{}`, forgée par « 2020-01-01 »."""
        admin = User.objects.create_user(
            username='acsv113-admin', password='x', company=self.company,
            role_legacy='admin')
        self.api.force_authenticate(admin)
        url = f'/api/django/installations/chantiers/{self.chantier.pk}/'
        Installation.objects.filter(pk=self.chantier.pk).update(
            custom_data={'date_reception_defaite': '2026-08-08'})
        r = self.api.patch(url, {'custom_data': {}}, format='json')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        self.chantier.refresh_from_db()
        self.assertEqual(self.chantier.custom_data,
                         {'date_reception_defaite': '2026-08-08'})
        r = self.api.patch(url, {'custom_data': {
            'date_reception_defaite': 'pas-une-date', 'x': 1}}, format='json')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        self.chantier.refresh_from_db()
        self.assertEqual(self.chantier.custom_data,
                         {'date_reception_defaite': '2026-08-08', 'x': 1})
        Installation.objects.filter(pk=self.chantier.pk).update(custom_data={})
        r = self.api.patch(url, {'custom_data': {
            'date_reception_defaite': '2020-01-01'}}, format='json')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        self.chantier.refresh_from_db()
        self.assertNotIn('date_reception_defaite', self.chantier.custom_data)
        # CI api-fuzz (PR #1355) — un tableau n'est pas un custom_data : 400
        # nommant le champ, jamais un 500 dans la reprise de la clé.
        r = self.api.patch(url, {'custom_data': [None, None]}, format='json')
        self.assertEqual(r.status_code, 400, getattr(r, 'data', r))
        self.assertIn('custom_data', r.data)

    def test_retour_arriere_ne_coche_rien(self):
        self._passer(Installation.Statut.INSTALLE)
        self._passer(Installation.Statut.SIGNE)
        self.assertFalse(JalonProjet.objects.filter(
            installation=self.chantier, phase=JalonProjet.Phase.APPRO,
            atteint=True).exists())

    # ── ACHT1514 (D-CHL5-23) — l'étape rend exigible la tranche qu'elle porte ──

    def _ligne_de_vente(self):
        from apps.stock.models import Produit
        from apps.ventes.models import LigneDevis
        produit = Produit.objects.create(
            company=self.company, nom='Panneau ACHT1514', sku='PAN-ACHT1514',
            prix_achat=0, prix_vente=1000)
        LigneDevis.objects.create(
            devis=self.devis, produit=produit, designation='Panneau',
            quantite=Decimal('10'), prix_unitaire=Decimal('1000'))

    def _dus(self):
        from apps.installations.services import chantiers_a_facturer
        return [(c['tranche'], c['jalon_id'])
                for c in chantiers_a_facturer(self.company)
                if c['installation_id'] == self.chantier.pk]

    def test_acht1514_materiel_commande_rend_la_tranche_materiel_exigible(self):
        """« Matériel commandé » : le jalon ``appro`` est atteint ET porte la
        tranche matériel de l'échéancier (une seule ligne « à facturer »).
        ROUGE AVANT : jalon atteint sans tranche, rien à facturer."""
        from apps.ventes.selectors import etat_vente
        self._ligne_de_vente()
        cles = [e['cle'] for e in etat_vente(self.devis)['prochaines_echeances']]
        self.assertIn('materiel', cles)  # échéancier standard : tranche matériel
        self.assertEqual(self._dus(), [])
        self._passer(Installation.Statut.MATERIEL_COMMANDE)
        jalon = JalonProjet.objects.get(
            installation=self.chantier, phase=JalonProjet.Phase.APPRO)
        self.assertTrue(jalon.atteint)
        self.assertEqual(jalon.tranche_echeancier, 'intermediaire')
        self.assertEqual(self._dus(), [('intermediaire', jalon.pk)])

    def test_acht1514_installe_sans_tranche_pose_ne_rend_rien_exigible(self):
        """« Installé » : le jalon ``pose`` est atteint ; l'échéancier standard
        n'a AUCUNE tranche de pose, donc aucune tranche n'est inventée."""
        self._ligne_de_vente()
        self._passer(Installation.Statut.MATERIEL_COMMANDE)
        self._passer(Installation.Statut.INSTALLE)
        pose = JalonProjet.objects.get(
            installation=self.chantier, phase=JalonProjet.Phase.POSE)
        self.assertTrue(pose.atteint)
        self.assertFalse(pose.tranche_echeancier)
        self.assertEqual([t for t, _ in self._dus()], ['intermediaire'])

    def test_acht1514_recul_puis_retour_une_seule_tranche_due(self):
        """Recul à « Signé » : la tranche n'est plus exigible ; ré-avancer la
        rend de nouveau exigible, sur le MÊME jalon (jamais deux lignes)."""
        self._ligne_de_vente()
        self._passer(Installation.Statut.MATERIEL_COMMANDE)
        self._passer(Installation.Statut.SIGNE)
        self.assertEqual(self._dus(), [])
        self._passer(Installation.Statut.MATERIEL_COMMANDE)
        self.assertEqual(len(self._dus()), 1)
        self.assertEqual(JalonProjet.objects.filter(
            installation=self.chantier, phase=JalonProjet.Phase.APPRO).count(), 1)

    def test_acht1514_installe_rend_la_tranche_de_pose_exigible_vrai_echeancier(self):
        """Cochage à l'aveugle (tour 5) — la tranche « pose » (clé réelle des
        réglages : ``mise_en_service``) avec un VRAI échéancier, sans état de
        vente simulé : le devis industriel a les tranches commande, livraison
        du matériel, mise en service, réception définitive. « Installé » rend
        la tranche de mise en service exigible sur le jalon de pose ; le recul
        la retire ; ré-avancer la rend de nouveau, sur le MÊME jalon."""
        from apps.ventes.models import Devis
        from apps.ventes.selectors import etat_vente
        self._ligne_de_vente()
        Devis.objects.filter(pk=self.devis.pk).update(mode_installation='industriel', echeancier=None)
        self.devis.refresh_from_db()
        self.chantier.refresh_from_db()
        cles = [e['cle'] for e in etat_vente(self.devis)['prochaines_echeances']]
        self.assertIn('livraison_materiel', cles)
        self.assertIn('mise_en_service', cles)  # la clé RÉELLE de la tranche de pose
        self._passer(Installation.Statut.MATERIEL_COMMANDE)
        self.assertFalse(JalonProjet.objects.filter(
            installation=self.chantier, phase=JalonProjet.Phase.POSE, atteint=True).exists())
        self._passer(Installation.Statut.INSTALLE)
        pose = JalonProjet.objects.get(
            installation=self.chantier, phase=JalonProjet.Phase.POSE)
        self.assertTrue(pose.atteint)
        self.assertEqual(pose.cle_echeance, 'mise_en_service')
        self.assertEqual(pose.tranche_echeancier, 'intermediaire')
        self.assertIn(('intermediaire', pose.pk), self._dus())
        # Recul : la tranche de pose n'est plus exigible.
        self._passer(Installation.Statut.MATERIEL_COMMANDE)
        self.assertNotIn(pose.pk, [jalon for _t, jalon in self._dus()])
        # Ré-avancer : exigible de nouveau, une seule fois, sur le même jalon.
        self._passer(Installation.Statut.INSTALLE)
        self.assertEqual([jalon for _t, jalon in self._dus()].count(pose.pk), 1)
        self.assertEqual(JalonProjet.objects.filter(
            installation=self.chantier, phase=JalonProjet.Phase.POSE).count(), 1)

    def test_acht1533_bareme_commercial_40_50_10_due_a_installe_une_seule_fois(self):
        """Commercial 40 / 50 / 10 : la DERNIÈRE tranche est la mise en service,
        typée « solde » par la vente. Elle est due à « Installé », rappelée une
        fois, et la réception ne la réclame pas une seconde fois. ROUGE sans la
        correction : rien n'était dû à « Installé »."""
        from apps.ventes.models import Devis
        from apps.ventes.selectors import etat_vente
        self._ligne_de_vente()
        Devis.objects.filter(pk=self.devis.pk).update(mode_installation='commercial', echeancier=None)
        self.devis.refresh_from_db()
        self.chantier.refresh_from_db()
        echeances = etat_vente(self.devis)['prochaines_echeances']
        self.assertEqual([e['cle'] for e in echeances], ['commande', 'livraison_materiel', 'mise_en_service'])
        self.assertEqual(echeances[-1]['type'], 'solde')
        self._passer(Installation.Statut.MATERIEL_COMMANDE)
        self._passer(Installation.Statut.INSTALLE)
        pose = JalonProjet.objects.get(installation=self.chantier, phase=JalonProjet.Phase.POSE)
        self.assertEqual((pose.cle_echeance, pose.tranche_echeancier), ('mise_en_service', 'solde'))
        self.assertTrue(pose.rappel_facturation_envoye)
        self.assertIn(('solde', pose.pk), self._dus())
        self._passer(Installation.Statut.RECEPTIONNE)
        self.assertEqual([d for d in self._dus() if d[0] == 'solde'], [('solde', pose.pk)])
        reception = JalonProjet.objects.get(installation=self.chantier, phase=JalonProjet.Phase.RECEPTION)
        self.assertFalse(reception.rappel_facturation_envoye)

    def test_acht1533_materiel_facture_puis_installe_rappel_mise_en_service(self):
        """ACHT1533 — échéancier à tranche « mise en service » : matériel
        FACTURÉ, puis « Installé » → la mise en service devient due (rappel),
        et elle seule ; les deux jalons portent la clé de leur échéance."""
        from apps.ventes.selectors import etat_vente
        self._ligne_de_vente()
        a_venir = [{'cle': 'livraison_materiel', 'type': 'intermediaire'},
                   {'cle': 'mise_en_service', 'type': 'intermediaire'},
                   {'cle': 'solde', 'type': 'solde'}]

        def etats(rows, user=None, soldes=None):
            return {d.pk: {'prochaines_echeances': list(a_venir)} for d in rows}

        with mock.patch('apps.ventes.selectors.etat_vente',
                        side_effect=lambda d, user=None: etats([d])[d.pk]), \
                mock.patch('apps.ventes.vente_facturation.etat_vente_map',
                           side_effect=etats), \
                mock.patch('apps.ventes.selectors.tranches_facturees',
                           return_value={self.devis.pk: {'intermediaire'}}):
            self.assertTrue(etat_vente(self.devis))
            self._passer(Installation.Statut.MATERIEL_COMMANDE)
            appro = JalonProjet.objects.get(
                installation=self.chantier, phase=JalonProjet.Phase.APPRO)
            self.assertEqual(appro.cle_echeance, 'livraison_materiel')
            a_venir.pop(0)  # la tranche matériel est facturée
            self.assertEqual(self._dus(), [])
            self._passer(Installation.Statut.INSTALLE)
            pose = JalonProjet.objects.get(
                installation=self.chantier, phase=JalonProjet.Phase.POSE)
            self.assertEqual(pose.cle_echeance, 'mise_en_service')
            self.assertEqual(pose.tranche_echeancier, 'intermediaire')
            self.assertTrue(pose.rappel_facturation_envoye)
            self.assertEqual(self._dus(), [('intermediaire', pose.pk)])


class JourReelDuJalonTests(SimpleTestCase):
    """La date d'un jalon : saisie ou constatée, jamais le clic (sans base)."""

    def _pose(self, jours, estampille=None):
        with mock.patch('apps.installations.jours_reels.jours_reels_de_pose',
                        return_value=jours):
            return jalon_reception._jour_reel_du_jalon(
                SimpleNamespace(pk=1, company=None), 'pose', estampille)

    def test_pose(self):
        jour, veille = datetime.date(2026, 12, 20), datetime.date(2026, 12, 19)
        self.assertIsNone(self._pose({}))
        self.assertEqual(self._pose({1: (jour, None)}), jour)
        self.assertIsNone(self._pose({1: (jour, None)}, 'date_pose_reelle'))
        # Pointée sur site : elle vaut même si le clic a rempli le champ.
        self.assertEqual(self._pose({1: (veille, jour)}, 'date_pose_reelle'), jour)

    def test_materiel(self):
        chantier = SimpleNamespace(pk=1, company=None)
        jour = datetime.date(2026, 12, 4)
        statut = Installation.Statut.MATERIEL_COMMANDE
        with mock.patch('apps.installations.jours_reels.dates_dites_au_client',
                        return_value={statut: (jour, None)}):
            self.assertEqual(jalon_reception._jour_reel_du_jalon(chantier, 'appro', None), jour)
        for commande in (None, jour):
            with mock.patch('apps.achats.selectors.date_de_commande_du_chantier',
                            return_value=commande):
                self.assertEqual(jalon_reception._jour_reel_du_jalon(
                    chantier, 'appro', 'date_materiel_commande'), commande)


class JalonsNonFacturesTests(SimpleTestCase):
    """ACHT1533 — le verdict « tranche facturée » se rend par CLÉ d'échéance
    quand le jalon la porte, sinon par type de facture (sans base)."""

    def _jalon(self, cle, tranche='intermediaire', devis_pk=5):
        devis = SimpleNamespace(pk=devis_pk) if devis_pk else None
        return SimpleNamespace(tranche_echeancier=tranche, cle_echeance=cle,
                               installation=SimpleNamespace(devis=devis))

    def _dus(self, jalons, a_venir, facturees):
        with mock.patch('apps.ventes.selectors.echeances_a_venir',
                        return_value=a_venir) as lot, \
                mock.patch('apps.ventes.selectors.tranches_facturees',
                           return_value=facturees):
            dus = jalon_reception.jalons_non_factures(jalons)
        return dus, lot

    def test_deux_tranches_intermediaires_se_distinguent_par_cle(self):
        materiel = self._jalon('livraison_materiel')
        mes = self._jalon('mise_en_service')
        # Matériel facturé (type « intermediaire » émis) : la mise en service
        # reste due, le matériel ne l'est plus.
        dus, _ = self._dus([materiel, mes], {5: {'mise_en_service', 'solde'}},
                           {5: {'acompte', 'intermediaire'}})
        self.assertEqual(dus, [mes])

    def test_sans_cle_verdict_par_type_comme_avant(self):
        solde, inter = self._jalon('', 'solde'), self._jalon('')
        dus, lot = self._dus([solde, inter], {}, {5: {'intermediaire'}})
        self.assertEqual(dus, [solde])
        self.assertEqual(lot.call_args.args[0], [])  # aucun état de vente lu

    def test_sans_devis_jamais_du(self):
        dus, _ = self._dus([self._jalon('mise_en_service', devis_pk=None)],
                           {}, {})
        self.assertEqual(dus, [])

    def test_installe_rend_exigible_la_mise_en_service(self):
        chantier = SimpleNamespace(pk=1, devis_id=7, devis=object())
        echeances = [{'cle': 'livraison_materiel', 'type': 'intermediaire'},
                     {'cle': 'mise_en_service', 'type': 'intermediaire'},
                     {'cle': 'solde', 'type': 'solde'}]
        with mock.patch('apps.ventes.selectors.etat_vente',
                        return_value={'prochaines_echeances': echeances}):
            self.assertEqual(jalon_reception.echeance_exigible(
                chantier, 'pose')['cle'], 'mise_en_service')
            self.assertEqual(jalon_reception.echeance_exigible(
                chantier, 'appro')['cle'], 'livraison_materiel')
        # Échéancier standard (acompte / matériel / solde) : rien à « Installé ».
        with mock.patch('apps.ventes.selectors.etat_vente', return_value={
                'prochaines_echeances': [{'cle': 'solde', 'type': 'solde'}]}):
            self.assertIsNone(jalon_reception.echeance_exigible(chantier, 'pose'))

    def test_solde_porte_par_sa_cle_jamais_reclame_deux_fois(self):
        """Barème 40/50/10 : le jalon de pose porte la mise en service par sa
        clé ; le jalon de réception du même chantier ne la réclame pas."""
        pose, reception = self._jalon('mise_en_service', 'solde'), self._jalon('', 'solde')
        autre = self._jalon('', 'solde')
        pose.installation_id = reception.installation_id = 1
        autre.installation_id = 2
        dus, _ = self._dus([pose, reception, autre], {5: {'mise_en_service'}}, {})
        self.assertEqual(dus, [pose, autre])


class TrancheExigibleTests(SimpleTestCase):
    """ACHT1514 — ``tranche_exigible`` lit les échéances À VENIR de la vente
    (sans base : ``etat_vente`` est remplacé par ses échéances)."""

    def _tranche(self, phase, echeances, devis_id=7):
        chantier = SimpleNamespace(pk=1, devis_id=devis_id, devis=object())
        with mock.patch('apps.ventes.selectors.etat_vente',
                        return_value={'prochaines_echeances': echeances}):
            return tranche_exigible(chantier, phase)

    def test_tranche_materiel_a_venir(self):
        echeances = [{'cle': 'materiel', 'type': 'intermediaire'},
                     {'cle': 'solde', 'type': 'solde'}]
        self.assertEqual(self._tranche('appro', echeances), 'intermediaire')
        self.assertIsNone(self._tranche('pose', echeances))

    def test_cle_repetee_et_cle_ci(self):
        self.assertEqual(self._tranche('appro', [
            {'cle': 'livraison_materiel#2', 'type': 'intermediaire'}]), 'intermediaire')
        self.assertEqual(self._tranche('pose', [
            {'cle': 'mise_en_service#2', 'type': 'intermediaire'}]), 'intermediaire')

    def test_installe_les_deux_baremes_pro(self):
        """Industriel 30/40/20/10 : la mise en service est intermédiaire ;
        commercial 40/50/10 : elle ferme le barème, typée « solde »."""
        debut = [{'cle': 'commande', 'type': 'acompte'}, {'cle': 'livraison_materiel', 'type': 'intermediaire'}]
        for fin, attendu in (
                ([{'cle': 'mise_en_service', 'type': 'intermediaire'},
                  {'cle': 'reception_definitive', 'type': 'solde'}], 'intermediaire'),
                ([{'cle': 'mise_en_service', 'type': 'solde'}], 'solde')):
            self.assertEqual(self._tranche('pose', debut + fin), attendu)
            self.assertEqual(self._tranche('appro', debut + fin), 'intermediaire')

    def test_installe_ne_rend_due_que_la_tranche_mise_en_service(self):
        """ACHT1533 (Reda 24/12/2026) — « la tranche mise en service quand
        l'échéancier en a une ; sinon rien, le solde reste dû à la réception »."""
        for cle in ('pose', 'installation', 'pose#2'):
            with self.subTest(cle=cle):
                self.assertIsNone(self._tranche('pose', [
                    {'cle': cle, 'type': 'intermediaire'},
                    {'cle': 'solde', 'type': 'solde'}]))

    def test_rien_si_deja_facturee_ou_acompte_ou_solde(self):
        self.assertIsNone(self._tranche('appro', []))
        self.assertIsNone(self._tranche('appro', [
            {'cle': 'acompte', 'type': 'acompte'}, {'cle': 'solde', 'type': 'solde'}]))
        self.assertIsNone(self._tranche('appro', [
            {'cle': 'materiel', 'type': 'solde'}]))

    def test_sans_devis_ou_lecture_en_echec(self):
        self.assertIsNone(self._tranche('appro', [
            {'cle': 'materiel', 'type': 'intermediaire'}], devis_id=None))
        chantier = SimpleNamespace(pk=1, devis_id=7, devis=object())
        with mock.patch('apps.ventes.selectors.etat_vente', side_effect=ValueError):
            self.assertIsNone(tranche_exigible(chantier, 'appro'))
