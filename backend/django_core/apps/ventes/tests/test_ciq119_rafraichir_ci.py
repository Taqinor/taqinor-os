# -*- coding: utf-8 -*-
"""CIQ119 — rafraîchisseur d'étude C&I : l'étude suit les LIGNES facturées.

``rafraichir_etude_ci_devis`` (appelé par ``rafraichir_etudes_du_devis``)
relit les panneaux et onduleurs réellement au devis, appelle ``etudier_ci``
en « taille donnée » et n'écrit que ``etude_ci`` / ``production_figee``.
PVGIS est simulé (table vendorisée de Casablanca) : aucun accès réseau.

Chemins de copie (grep ``etude_params_pour_copie``) — ils purgent déjà
``etude_ci``/``production_figee`` (CIQ117) puis appellent
``rafraichir_etudes_du_devis(force=True)``, qui recalcule donc l'étude C&I :
``domain/creation.py`` (dupliquer), ``domain/cycle_vie.py`` (renouveler),
``domain/gammes.py`` (gamme sœur), ``views/devis.dupliquer_variante``.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \\
        -Modules "apps.ventes.tests.test_ciq119_rafraichir_ci"
"""
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.stock.models import FicheTechnique, Produit
from apps.ventes.domain import etude_ci
from apps.ventes.domain.etudes import rafraichir_etudes_du_devis
from apps.ventes.models import Devis, LigneDevis
from apps.ventes.tests.test_ciq118_etude_ci_preview import _production_casablanca
from authentication.models import Company

User = get_user_model()

ENTREES = {
    'mode': 'industriel', 'tension': 'bt', 'phases': 'tri',
    'site': {'ville': 'Casablanca', 'lat': None, 'lon': None},
    'consommation': {'kwh_mensuels': [20000] * 12},
    'rythme': {'jours_ouverts': [True] * 6 + [False],
               'plages': {'ouvre': [[7, 19]], 'samedi': [[7, 13]]},
               'talon': {'kw': 5}},
    'tarif_declare': {'contrat': 'bt_patente'},
}


class _Base(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.co = Company.objects.get_or_create(
            slug='ciq119-co', defaults={'nom': 'CIQ119 Co'})[0]
        cls.client_obj = Client.objects.create(company=cls.co, nom='Usine CIQ119')
        cls.panneau = Produit.objects.create(
            company=cls.co, nom='Panneau 710W', prix_vente=Decimal('1272.73'),
            prix_achat=Decimal('800'))
        FicheTechnique.objects.create(
            company=cls.co, produit=cls.panneau, type_fiche='module',
            pmax_wc=Decimal('710'), vmp_v=Decimal('40'), voc_v=Decimal('48'),
            isc_a=Decimal('18'), imp_a=Decimal('17'))
        cls.ond50 = cls._onduleur('Onduleur réseau Huawei 50kW Triphasé', 50)
        cls.ond30 = cls._onduleur('Onduleur réseau Huawei 30kW Triphasé', 30)

    @classmethod
    def _onduleur(cls, nom, kw):
        produit = Produit.objects.create(
            company=cls.co, nom=nom, prix_vente=Decimal('40000'),
            prix_achat=Decimal('30000'), role_devis='onduleur_reseau', garantie='10 ans constructeur')
        FicheTechnique.objects.create(
            company=cls.co, produit=produit, type_fiche='onduleur',
            ond_ac_kw=Decimal(kw), ond_phases=3, ond_n_mppt=4,
            ond_mppt_v_min=Decimal('200'), ond_mppt_v_max=Decimal('1000'),
            ond_v_max_abs=Decimal('1100'), ond_i_max_mppt_a=Decimal('30'),
            ond_rendement_euro_pct=Decimal('98.4'))
        return produit

    def setUp(self):
        patcher = mock.patch.object(etude_ci, 'lire_production',
                                    side_effect=_production_casablanca)
        self.production = patcher.start()
        self.addCleanup(patcher.stop)
        self.user = User.objects.create_user(
            username='ciq119_user', password='x', role_legacy='responsable',
            company=self.co)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def _devis(self, mode='industriel', ref='DEV-CIQ119-01'):
        devis = Devis.objects.create(
            company=self.co, reference=ref, client=self.client_obj,
            statut='brouillon', taux_tva=Decimal('20'), mode_installation=mode,
            etude_params=dict(ENTREES, mode=mode) if mode in ('commercial', 'industriel')
            else {})
        LigneDevis.objects.create(
            devis=devis, produit=self.panneau, designation='Panneau 710W',
            quantite=Decimal('70'), prix_unitaire=Decimal('1272.73'), remise=Decimal('0'))
        LigneDevis.objects.create(
            devis=devis, produit=self.ond50, designation='Onduleur 50 kW',
            quantite=Decimal('1'), prix_unitaire=Decimal('40000'), remise=Decimal('0'))
        return devis


class RafraichisseurTests(_Base):
    def test_ligne_onduleur_remplacee_recalcule_etude(self):
        devis = self._devis()
        rafraichir_etudes_du_devis(devis)
        devis.refresh_from_db()
        avant = devis.etude_params['etude_ci']
        self.assertIsNotNone(avant['bilan'])
        self.assertIn('production_figee', devis.etude_params)
        self.assertEqual(avant['taille']['retenue_kwc'], 49.7)

        ligne = devis.lignes.get(produit=self.ond50)
        rep = self.api.patch(f'/api/django/ventes/devis-lignes/{ligne.id}/',
                             {'produit': self.ond30.id}, format='json')
        self.assertEqual(rep.status_code, 200, rep.content)
        devis.refresh_from_db()
        apres = devis.etude_params['etude_ci']
        self.assertNotEqual(avant['empreinte'], apres['empreinte'])
        self.assertIsNotNone(apres['bilan'])
        ids = [o['produit'] for o in apres['composition']['onduleurs']['combinaison']]
        self.assertEqual(ids, [self.ond30.id])

    def test_panneaux_modifies_bilan_recalcule(self):
        devis = self._devis()
        rafraichir_etudes_du_devis(devis)
        devis.refresh_from_db()
        avant = devis.etude_params['etude_ci']['bilan']['production_kwh']
        ligne = devis.lignes.get(produit=self.panneau)
        rep = self.api.patch(f'/api/django/ventes/devis-lignes/{ligne.id}/',
                             {'quantite': '100'}, format='json')
        self.assertEqual(rep.status_code, 200, rep.content)
        devis.refresh_from_db()
        self.assertGreater(devis.etude_params['etude_ci']['bilan']['production_kwh'], avant)

    def test_taille_relue_sur_les_lignes_jamais_dite_saisie(self):
        """DEV-202611-0037 (13/11/2026) — la taille que le rafraîchisseur
        relit sur les LIGNES est de provenance « devis » (lignes du devis),
        jamais « saisie » : aucun commercial ne l'a tapée."""
        devis = self._devis()
        rafraichir_etudes_du_devis(devis)
        devis.refresh_from_db()
        entrees = devis.etude_params['etude_ci']['entrees_resolues']
        prov = entrees['taille_explicite_kwc']['provenance']
        self.assertEqual(prov['origine'], 'devis')
        self.assertEqual(prov['detail'], etude_ci.DETAIL_LIGNES_DU_DEVIS)
        self.assertAlmostEqual(entrees['taille_explicite_kwc']['valeur'], 49.7, places=2)
        self.assertNotEqual(entrees['mode']['provenance']['origine'], 'saisie')

    def test_second_appel_sans_changement_zero_ecriture(self):
        devis = self._devis()
        rafraichir_etudes_du_devis(devis)
        devis.refresh_from_db()
        with CaptureQueriesContext(connection) as requetes:
            etude_ci.rafraichir_etude_ci_devis(devis)
        ecritures = [q['sql'] for q in requetes.captured_queries
                     if q['sql'].lstrip().upper().startswith(('INSERT', 'UPDATE', 'DELETE'))]
        self.assertEqual(ecritures, [])

    def test_derivee_posee_apres_l_etude_ne_deplace_pas_l_empreinte(self):
        # ERR-AGNR-CI-ETUDE-AJOUTEE-AU-REENREGISTREMENT — une DÉRIVÉE écrite
        # après l'étude (``puissance_kwc`` de ``finaliser_caches``) n'est pas
        # une entrée : l'empreinte ne bouge pas ; une ENTRÉE la bouge.
        from apps.ventes.domain.etude_schema import CALEPINAGE, ECRAN, ecrire
        devis = self._devis()
        rafraichir_etudes_du_devis(devis)
        devis.refresh_from_db()
        empreinte = devis.etude_params['etude_ci']['empreinte']
        self.assertIn('puissance_kwc', etude_ci.cles_hors_empreinte())
        self.assertIn('production_figee_rasante', etude_ci.cles_hors_empreinte())
        self.assertNotIn(etude_ci.CLE_TAILLE_CREATION, etude_ci.cles_hors_empreinte())
        ecrire(devis, proprietaire=CALEPINAGE, puissance_kwc=49.7)
        devis.refresh_from_db()
        self.assertEqual(etude_ci.rafraichir_etude_ci_devis(devis, force=True)['empreinte'],
                         empreinte)
        ecrire(devis, proprietaire=ECRAN, consommation={'kwh_mensuels': [25000] * 12})
        devis.refresh_from_db()
        self.assertNotEqual(etude_ci.rafraichir_etude_ci_devis(devis)['empreinte'], empreinte)

    def test_cad177_production_figee_garde_ses_hypotheses_et_alertes(self):
        # CAD177 (CIQ334/CIQ346, nocturne 37803204581) — un recalcul qui
        # REPREND `production_figee` (empreinte changée, ex. provenance
        # ré-horodatée) rendait l'étude SANS les hypothèses PVGIS ni les
        # alertes du toit : ré-enregistrer un devis inchangé changeait son
        # etude_ci. Toit déclaré hors orientation PVGIS + pose à confirmer.
        devis = self._devis()
        devis.etude_params = dict(
            devis.etude_params, toit={'type_pose': 'bac_acier', 'pente_deg': 10,
                                      'azimut_deg': 20})
        devis.save(update_fields=['etude_params'])
        rafraichir_etudes_du_devis(devis)
        devis.refresh_from_db()
        avant = devis.etude_params['etude_ci']
        self.assertIn('source_production', {h['cle'] for h in avant['hypotheses']})
        self.assertIn('orientation_non_prise_en_compte', {a['code'] for a in avant['alertes']})
        appels_pvgis = self.production.call_count
        etude_ci.rafraichir_etude_ci_devis(devis, force=True)
        devis.refresh_from_db()
        apres = devis.etude_params['etude_ci']
        self.assertEqual(self.production.call_count, appels_pvgis,
                         'la production figée est reprise, PVGIS non rappelé')
        self.assertEqual(apres['hypotheses'], avant['hypotheses'])
        self.assertEqual(apres['alertes'], avant['alertes'])

    def test_r1_p5_devis_aux_regles_anterieures_jamais_de_bascule_rasante(self):
        # R1 (P5, coordinatrice 28/10/2026) — un devis à ``regles_calcul`` ≤ 2
        # garde la borne 30° seule et son alerte « taille au-delà du toit » ;
        # sans devis (aperçu) ou au niveau courant, la règle rasante s'applique.
        FicheTechnique.objects.filter(pmax_wc=Decimal('710')).update(
            longueur_mm=2384, largeur_mm=1303)
        entrees = dict(ENTREES, toit={'type_pose': 'toit_plat_leste', 'surface_utile_m2': 200},
                       taille_explicite_kwc=30)
        courant = etude_ci.etudier_ci(self.co, entrees)
        self.assertEqual(courant['taille']['bornes']['toit']['kwc_10'], 35.5)
        self.assertEqual(courant['taille']['inclinaison_retenue_deg'], 10)
        self.assertNotIn('taille_au_dela_du_toit', {a['code'] for a in courant['alertes']})
        devis = self._devis()
        devis.regles_calcul = 2
        ancien = etude_ci.etudier_ci(self.co, entrees, devis=devis)
        toit = ancien['taille']['bornes']['toit']
        self.assertNotIn('kwc_10', toit)
        self.assertAlmostEqual(toit['kwc'], 21.3, places=2)
        self.assertEqual((ancien['taille']['inclinaison_retenue_deg'],
                          ancien['taille']['taille_limitee_toit']), (None, None))
        self.assertIn('taille_au_dela_du_toit', {a['code'] for a in ancien['alertes']})
        devis.regles_calcul = 3          # création = toujours le niveau courant
        self.assertEqual(etude_ci.etudier_ci(self.co, entrees, devis=devis)
                         ['taille']['bornes']['toit']['kwc_10'], 35.5)

    def test_acal2147_une_taille_rangee_a_deux_decimales_ne_compte_pas_un_panneau_de_trop(self):
        """ACAL2147 — les lignes rangent le kWc à deux décimales : 71 × 715 Wc (50,765) se relit 50,77 et comptait
        72 panneaux. Sur 300 tailles en 715 Wc, plus aucune ne gagne un panneau ; un devis parti garde son compte."""
        from types import SimpleNamespace

        entiers = etude_ci._taille_en_panneaux_entiers
        module = {'pmax_wc': 715}
        self.assertEqual(entiers(50.77, module, []), 50.765)
        for watt in (585, 710, 715):
            faux = [n for n in range(1, 301)
                    if entiers(round(n * watt / 1000.0, 2), {'pmax_wc': watt}, []) != round(n * watt / 1000.0, 6)]
            self.assertEqual(faux, [], watt)
        # Une taille tapée se pose toujours en panneaux entiers, au-dessus (CAD177), et le dit.
        dites = []
        self.assertEqual(entiers(49, {'pmax_wc': 710}, dites), 49.7)
        self.assertEqual([h['cle'] for h in dites], ['taille_panneaux_entiers'])
        # Devis envoyé ou signé : le compte d'avant, ses chiffres ne changent pas.
        for statut in ('envoye', 'accepte'):
            self.assertEqual(entiers(50.77, module, [], SimpleNamespace(statut=statut)), 51.48, statut)
        self.assertEqual(entiers(50.77, module, [], SimpleNamespace(statut='brouillon')), 50.765)

    def test_cad177_apercu_taille_saisie_meme_bilan_que_l_etude_du_devis(self):
        # CAD177 (CIQ334, nocturne 37871928670) — 49 kWc saisis se posent en
        # 70 panneaux de 710 Wc (49,7 kWc) : l'aperçu calculait son bilan à
        # 49 kWc, l'étude du devis (PDF) à 49,7 kWc — deux taux imprimés.
        apercu = etude_ci.etudier_ci(self.co, dict(ENTREES, taille_explicite_kwc=49))
        self.assertEqual(apercu['taille']['retenue_kwc'], 49.7)
        panneaux = [lg for lg in apercu['composition']['lignes'] if lg['role'] == 'panneau']
        self.assertEqual(panneaux[0]['quantite'], 70)
        self.assertIn('taille_panneaux_entiers', {h['cle'] for h in apercu['hypotheses']})
        devis = self._devis()
        rafraichir_etudes_du_devis(devis)
        devis.refresh_from_db()
        etude = devis.etude_params['etude_ci']
        for cle in ('production_kwh', 'autoconso_kwh', 'taux_autoconso', 'taux_couverture'):
            self.assertAlmostEqual(apercu['bilan'][cle], etude['bilan'][cle], places=6, msg=cle)

    def test_plus_aucun_panneau_derivees_retirees(self):
        devis = self._devis()
        rafraichir_etudes_du_devis(devis)
        devis.lignes.filter(produit=self.panneau).delete()
        devis.refresh_from_db()
        etude_ci.rafraichir_etude_ci_devis(devis)
        devis.refresh_from_db()
        self.assertNotIn('etude_ci', devis.etude_params)
        self.assertNotIn('production_figee', devis.etude_params)

    def test_residentiel_et_agricole_inchanges(self):
        for mode, ref in (('residentiel', 'DEV-CIQ119-R'), ('agricole', 'DEV-CIQ119-A')):
            devis = self._devis(mode=mode, ref=ref)
            avant = dict(devis.etude_params or {})
            self.assertIsNone(etude_ci.rafraichir_etude_ci_devis(devis))
            devis.refresh_from_db()
            self.assertEqual(dict(devis.etude_params or {}), avant)
            self.production.assert_not_called()

    def test_statut_jamais_touche(self):
        devis = self._devis()
        rafraichir_etudes_du_devis(devis)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, 'brouillon')


class ModuleDuDevisTests(_Base):
    """D-ACAL-169 (revue 2) — l'étude C&I d'un devis BROUILLON lit SON module (sa ligne panneau), jamais « la plus
    haute Pmax » d'un autre panneau du catalogue ; un devis envoyé garde le module d'aujourd'hui."""

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.panneau_720 = Produit.objects.create(
            company=cls.co, nom='Panneau 720W', prix_vente=Decimal('1300'), prix_achat=Decimal('800'))
        FicheTechnique.objects.create(
            company=cls.co, produit=cls.panneau_720, type_fiche='module',
            pmax_wc=Decimal('720'), vmp_v=Decimal('41'), voc_v=Decimal('49'),
            isc_a=Decimal('18'), imp_a=Decimal('17.5'))

    def test_le_rafraichissement_etudie_le_module_des_lignes(self):
        from apps.ventes.domain.panneau_defaut import panneau_pour_etude
        self.assertEqual(etude_ci.lire_catalogue_ci(self.co)['module']['produit'], self.panneau_720.pk)  # hier
        devis = self._devis()
        with mock.patch.object(etude_ci, 'lire_catalogue_ci', wraps=etude_ci.lire_catalogue_ci) as espion:
            rafraichir_etudes_du_devis(devis)
        self.assertTrue(espion.called)
        self.assertEqual(espion.call_args.kwargs['panneau_defaut'].produit_id, self.panneau.pk)
        self.assertEqual(etude_ci.lire_catalogue_ci(self.co, panneau_defaut=panneau_pour_etude(self.co, devis))
                         ['module']['produit'], self.panneau.pk)
        devis.refresh_from_db()
        self.assertNotIn('720 Wc', str((devis.etude_params or {}).get('etude_ci')))

    def test_un_devis_envoye_garde_le_module_d_aujourd_hui(self):
        from apps.ventes.domain.panneau_defaut import panneau_pour_etude
        devis = self._devis()
        Devis.objects.filter(pk=devis.pk).update(statut='envoye')
        devis.refresh_from_db()
        self.assertFalse(panneau_pour_etude(self.co, devis).designe)
        self.assertEqual(etude_ci.lire_catalogue_ci(self.co, panneau_defaut=panneau_pour_etude(self.co, devis))
                         ['module']['produit'], self.panneau_720.pk)

    def test_module_du_devis_sans_prix_regle_d_aujourd_hui_dite(self):
        from apps.ventes.domain.panneau_defaut import panneau_pour_etude
        devis = self._devis()
        auto = panneau_pour_etude(self.co, devis)
        # « Sans prix » pour le moteur C&I : ``prix_vente`` nul ou négatif
        # (``etude_ci_module.module_ci_retenu`` / ``lire_catalogue_ci``) ; le
        # champ est NOT NULL, ``0`` est donc l'état « sans prix » réel.
        Produit.objects.filter(pk=self.panneau.pk).update(prix_vente=Decimal('0'))
        alertes = []
        catalogue = etude_ci.lire_catalogue_ci(self.co, panneau_defaut=auto, alertes=alertes)
        self.assertEqual(catalogue['module']['produit'], self.panneau_720.pk)
        self.assertEqual([a['code'] for a in alertes], ['panneau_par_defaut'])
        self.assertIn('Le panneau du devis « Panneau 710W »', alertes[0]['message'])


class CreationAtomiqueCompleteTests(_Base):
    """ERR-AGNR-CI-ETUDE-AJOUTEE-AU-REENREGISTREMENT — le geste de l'écran
    générateur : ``POST /devis/atomic/`` (choix + entrées C&I dans le corps,
    ``etudeDeCreation``) puis le PATCH de fusion des mêmes entrées. Le devis
    créé porte DÉJÀ ``etude_ci`` / ``production_figee`` (le PDF les lit
    stockées) ; un « Enregistrer » sans rien toucher (``replace-lines`` aux
    choix seuls, puis le même PATCH) laisse ``etude_params`` identique."""

    CHOIX = {'scenario': 'Sans batterie', 'recommended_option': 'Sans batterie',
             'nombre_proprietes': None}

    def _lignes(self):
        return [
            {'produit': self.panneau.id, 'designation': 'Panneau 710W', 'quantite': '70',
             'prix_unitaire': '1272.73', 'remise': '0', 'taux_tva': '20.00',
             'type_ligne': 'produit', 'ordre': 0},
            {'produit': self.ond50.id, 'designation': 'Onduleur 50 kW', 'quantite': '1',
             'prix_unitaire': '40000', 'remise': '0', 'taux_tva': '20.00',
             'type_ligne': 'produit', 'ordre': 1},
        ]

    def _patch_etude(self, devis):
        rep = self.api.patch(f'/api/django/ventes/devis/{devis.id}/etude-params/',
                             dict(self.CHOIX, **ENTREES), format='json')
        self.assertEqual(rep.status_code, 200, rep.content)

    def test_creation_porte_l_etude_et_reenregistrement_a_vide_identique(self):
        rep = self.api.post('/api/django/ventes/devis/atomic/', {
            'client': self.client_obj.id, 'statut': 'brouillon', 'taux_tva': '20.00',
            'mode_installation': 'industriel', 'lignes': self._lignes(),
            'etude_params': dict(self.CHOIX, **ENTREES)}, format='json')
        self.assertEqual(rep.status_code, 201, rep.content)
        devis = Devis.objects.get(pk=rep.data['id'])
        self.assertIsNotNone(devis.etude_params.get('etude_ci', {}).get('bilan'))
        self.assertIn('production_figee', devis.etude_params)
        # Le cache ``puissance_kwc`` est posé par ``finaliser_caches`` APRÈS
        # l'étude : hachée au ré-enregistrement seulement, elle déplaçait
        # l'empreinte (rejeu AGNR42 P5.1, devis 2006 : 70cc… → 0ea4…).
        self.assertIn('puissance_kwc', devis.etude_params)
        empreinte = devis.etude_params['etude_ci']['empreinte']
        self._patch_etude(devis)
        devis.refresh_from_db()
        apres_creation = devis.etude_params
        self.assertIn('etude_ci', apres_creation)
        self.assertIn('production_figee', apres_creation)
        self.assertEqual(apres_creation['etude_ci']['empreinte'], empreinte)

        rep = self.api.post(f'/api/django/ventes/devis/{devis.id}/replace-lines/', {
            'lignes': self._lignes(), 'etude_params': self.CHOIX}, format='json')
        self.assertEqual(rep.status_code, 200, rep.content)
        devis.refresh_from_db()
        self.assertEqual(devis.etude_params['etude_ci']['empreinte'], empreinte)
        self._patch_etude(devis)
        devis.refresh_from_db()
        self.assertEqual(devis.etude_params, apres_creation)


class PreseanceVisiteSurDevisTests(TestCase):
    """CORC4 (27/10/2026, constat CSV) — une mesure de visite VALIDÉE passe
    devant la valeur STOCKÉE d'un devis brouillon (copie d'une déclaration
    faite avant la visite) ; un devis envoyé garde ce que le client a reçu ;
    une saisie du corps reste souveraine."""

    RELEVE = {'visite_id': 7, 'validee_le': '2026-10-27',
              'trajets': [{'longueur_dc_m': 50, 'longueur_ac_m': 12},
                          {'longueur_dc_m': 35, 'longueur_ac_m': 40}]}

    def _resoudre(self, statut, origine='devis'):
        from types import SimpleNamespace
        res = etude_ci._Resolution()
        res.poser('longueur_dc_m', 20, etude_ci._provenance(origine))
        with mock.patch('apps.visites.selectors.releve_ci_pour_lead',
                        return_value=self.RELEVE):
            etude_ci._couche_visite(res, object(), [],
                                    devis=SimpleNamespace(statut=statut))
        return res

    def test_brouillon_suit_la_visite_trajet_le_plus_long(self):
        res = self._resoudre('brouillon')
        self.assertEqual(res.valeur('longueur_dc_m'), 50)
        self.assertEqual(res.valeur('longueur_ac_m'), 40)
        self.assertEqual(res.provenance('longueur_dc_m')['origine'], 'mesure_visite')

    def test_devis_envoye_garde_sa_valeur(self):
        self.assertEqual(self._resoudre('envoye').valeur('longueur_dc_m'), 20)

    def test_saisie_du_corps_reste_souveraine(self):
        self.assertEqual(self._resoudre('brouillon', origine='saisie').valeur('longueur_dc_m'), 20)


class ProductionDuCalepinagePartoutTests(_Base):
    """ACAL2147 (D-ACAL-310) — devis commercial et industriel : la production du calepinage (le P50 du rapport
    d'étude) est LUE à chaque endroit qui la montre, simulation complète ou non."""

    P50 = 74563.0

    def _simule(self, devis, complete, watt):
        import copy

        from apps.calepinage.models import Calepinage
        from apps.calepinage.services.electrique import resultat_calepinage
        from apps.calepinage.tests.test_acal_ecart_devis import LAYOUT, _simulation

        layout = copy.deepcopy(LAYOUT)
        for zone, modules in zip(layout['zones'], (40, 31)):  # 71 panneaux : les lignes du devis
            zone['geometry']['count'] = modules
            zone['result'] = {'count': modules, 'kwc': modules * watt / 1000}
        calepinage = Calepinage.objects.create(company=self.co, client=self.client_obj, devis=devis,
                                               titre='ACAL2147', roof_layout=layout)
        depose = _simulation(resultat_calepinage(calepinage)['hash_entree'])
        depose['production']['total'].update(kwc=71 * watt / 1000, p50_kwh=self.P50, complete=complete)
        depose['production']['mensuel'] = [{'mois': m, 'p50_kwh': self.P50 * m / 78} for m in range(1, 13)]
        Calepinage.objects.filter(pk=calepinage.pk).update(resultat=depose)
        return resultat_calepinage(Calepinage.objects.get(pk=calepinage.pk))

    def _lus(self, mode, complete, watt):
        import importlib
        import re

        from apps.calepinage.tests.test_acal_ecart_devis import MATERIEL
        from apps.ventes.models import ShareLink
        from apps.ventes.quote_engine.builder import build_quote_data

        devis = self._devis(mode=mode, ref='DEV-%s-%d%d' % (mode[:3].upper(), watt, complete))
        nom = 'Panneau %dW' % watt  # la puissance se lit sur la fiche, puis sur la désignation
        type(self.panneau).objects.filter(pk=self.panneau.pk).update(nom=nom)
        FicheTechnique.objects.filter(produit=self.panneau).update(pmax_wc=Decimal(watt))
        devis.lignes.filter(designation__startswith='Panneau').update(quantite=71, designation=nom)
        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel', return_value=MATERIEL):
            resultat = self._simule(devis, complete, watt)
            rafraichir_etudes_du_devis(Devis.objects.get(pk=devis.pk), force=True)
            donnees = build_quote_data(Devis.objects.get(pk=devis.pk), {})
            moteur = 'apps.ventes.quote_engine.%s.' % mode
            contexte = importlib.import_module(moteur + 'renderer')._augment(donnees)
            html = importlib.import_module(moteur + 'render').build_html(contexte)
            pdf = re.sub('(?s)<style.*?</style>|<[^>]+>', ' ', html)
            fiche = self.api.get('/api/django/ventes/devis/%s/' % devis.pk).json()['etude_params']['etude_ci']
            economie = self.api.get('/api/django/ventes/devis/%s/economie/' % devis.pk).json()
            Devis.objects.filter(pk=devis.pk).update(statut='envoye')
            lien = ShareLink.objects.create(company=self.co, devis=devis)
            page = APIClient().get('/api/django/public/proposal/%s/data/' % lien.token).json()
        self.assertIn('74\u202f563', pdf)
        self.assertAlmostEqual(sum(page['monthly_production']), self.P50, delta=6)
        entrees = {h['cle']: h['valeur'] for h in economie['hypotheses']}
        # L'économie du flux est celle que le document imprime, toutes taxes comprises comme l'investissement.
        argent = page['synthese_ci']['argent']['economie_annee1']
        self.assertEqual(entrees['economie_annee1_mad'], argent['total_mad_ttc'])
        return {'résultats': resultat['production']['total']['p50_kwh'],
                'fiche du devis': fiche['bilan']['production_kwh'],
                'onglet Économie': entrees['production_annee1_kwh'],
                'page publique': page['quote']['prod_kwh'],
                'page publique, synthèse': page['synthese_ci']['systeme']['production_kwh_an']}

    def test_acal2147_commercial_et_industriel_le_meme_nombre_partout(self):
        for mode in ('commercial', 'industriel'):
            for complete, watt in ((True, 710), (False, 710), (True, 715)):  # 715 : 50,765 kWc, lus à 2 décimales
                with self.subTest(mode=mode, complete=complete, watt=watt):
                    lus = self._lus(mode, complete, watt)
                    self.assertEqual(lus, dict.fromkeys(lus, self.P50))

    def test_u5_un_devis_parti_relit_son_etude_rangee_sans_repasser_par_le_calcul(self):
        """U5 — l'étude d'un devis envoyé ou accepté porte un panneau de trop (l'ancien compte) : le document
        réimprimé, la fiche et la page client redisent ces valeurs rangées, sans appeler le moteur."""
        import copy

        from apps.ventes.models import ShareLink
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine.commercial.render import build_html
        from apps.ventes.quote_engine.commercial.renderer import _augment

        self._lus('commercial', True, 715)
        devis = Devis.objects.get(reference='DEV-COM-7151')
        params = copy.deepcopy(devis.etude_params)
        params['etude_ci']['bilan']['production_kwh'] = 75613
        jeton = ShareLink.objects.get(devis=devis).token
        for statut in ('envoye', 'accepte'):
            Devis.objects.filter(pk=devis.pk).update(statut=statut, etude_params=params)
            with self.subTest(statut=statut), mock.patch.object(
                    etude_ci, 'etudier_ci', side_effect=AssertionError('recalcul')) as moteur:
                pdf = build_html(_augment(build_quote_data(Devis.objects.get(pk=devis.pk), {})))
                page = APIClient().get('/api/django/public/proposal/%s/data/' % jeton).json()
                fiche = self.api.get('/api/django/ventes/devis/%s/' % devis.pk).json()
                self.assertIn('75\u202f613', pdf)
                self.assertNotIn('74\u202f563', pdf)
                self.assertEqual(page['quote']['prod_kwh'], 75613)
                self.assertEqual(fiche['etude_params']['etude_ci']['bilan']['production_kwh'], 75613)
                moteur.assert_not_called()
                self.assertEqual(Devis.objects.get(pk=devis.pk).etude_params['etude_ci'], params['etude_ci'])
