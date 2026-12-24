"""CAL10 — toutes les lectures du module, bornées société.

Les autres apps liront ``apps.calepinage`` UNIQUEMENT par ``selectors.py``.
Ce qui est prouvé ici :

* un calepinage d'une AUTRE société est invisible de CHAQUE fonction —
  introuvable (``None`` / queryset vide), jamais « interdit » ;
* une société ``None`` ne se mue jamais en « pas de filtre » : le résultat
  est vide, pas l'annuaire entier ;
* chaque filtre (lead, client, statut, date, recherche) restreint réellement ;
* les variantes sortent la RETENUE en tête, les versions du plus récent au
  plus ancien ;
* AUCUNE fonction n'écrit : le nombre de lignes en base est identique avant
  et après un balayage complet des sélecteurs.

Run :
    python manage.py test apps.calepinage.tests.test_selectors -v2
"""
from datetime import timedelta
from types import SimpleNamespace

from django.test import SimpleTestCase, TestCase
from django.utils import timezone

from apps.calepinage import selectors
from apps.calepinage.models import (
    Calepinage,
    CalepinageVariante,
    CalepinageVersion,
)
from apps.calepinage.services.variantes import bascule_autorisee
from apps.crm.models import Client
from authentication.models import Company
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS


class BaseLecture(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Lecture Co',
                                              slug='lecture-co')
        self.autre = Company.objects.create(nom='Autre Co',
                                            slug='autre-co-10')
        self.client_a = Client.objects.create(company=self.company,
                                              nom='Bâtiment Atlas')
        self.client_b = Client.objects.create(company=self.autre,
                                              nom='Bâtiment Rif')
        self.mien = Calepinage.objects.create(
            company=self.company, client=self.client_a,
            titre='Toiture Atlas', statut=Calepinage.Statut.BROUILLON)
        self.sur_lead = Calepinage.objects.create(
            company=self.company, lead_id=4242, titre='Toiture Lead',
            statut=Calepinage.Statut.VALIDE, appel_offre_id=7)
        # ACAL114 — « validé » est DÉRIVÉ de l'approbation (approuvée sur
        # l'empreinte courante), jamais lu dans la colonne ``statut``.
        Calepinage.objects.filter(pk=self.sur_lead.pk).update(
            layout_hash='a' * 64,
            approbation={'etat': 'approuve', 'empreinte_approuvee': 'a' * 64})
        self.etranger = Calepinage.objects.create(
            company=self.autre, client=self.client_b, titre='Toiture Rif')


class IsolationTest(BaseLecture):
    def test_liste_ne_voit_pas_l_autre_societe(self):
        ids = set(selectors.liste_calepinages(self.company)
                  .values_list('pk', flat=True))
        self.assertNotIn(self.etranger.pk, ids)
        self.assertEqual(ids, {self.mien.pk, self.sur_lead.pk})

    def test_detail_d_une_autre_societe_est_introuvable(self):
        self.assertIsNone(
            selectors.calepinage_detail(self.etranger.pk, self.company))

    def test_societe_none_ne_rend_rien(self):
        self.assertEqual(selectors.liste_calepinages(None).count(), 0)
        self.assertIsNone(selectors.calepinage_detail(self.mien.pk, None))
        self.assertIsNone(selectors.calepinage_du_devis(1, None))


class FiltresTest(BaseLecture):
    def test_filtre_lead(self):
        lignes = selectors.liste_calepinages(self.company, lead_id=4242)
        self.assertEqual([c.pk for c in lignes], [self.sur_lead.pk])

    def test_filtre_client(self):
        lignes = selectors.liste_calepinages(self.company,
                                             client_id=self.client_a.pk)
        self.assertEqual([c.pk for c in lignes], [self.mien.pk])

    def test_filtre_statut(self):
        lignes = selectors.liste_calepinages(
            self.company, statut=Calepinage.Statut.VALIDE)
        self.assertEqual([c.pk for c in lignes], [self.sur_lead.pk])

    def test_filtre_depuis(self):
        demain = timezone.now() + timedelta(days=1)
        self.assertEqual(
            selectors.liste_calepinages(self.company, depuis=demain).count(),
            0)
        hier = timezone.now() - timedelta(days=1)
        self.assertEqual(
            selectors.liste_calepinages(self.company, depuis=hier).count(), 2)

    def test_recherche_sur_le_titre(self):
        lignes = selectors.liste_calepinages(self.company, q='atlas')
        self.assertEqual([c.pk for c in lignes], [self.mien.pk])

    def test_recherche_vide_ne_filtre_pas(self):
        self.assertEqual(
            selectors.liste_calepinages(self.company, q='   ').count(), 2)

    def test_plus_recent_en_tete(self):
        lignes = list(selectors.liste_calepinages(self.company))
        self.assertEqual(lignes[0].pk, self.sur_lead.pk)


class SousRessourcesTest(BaseLecture):
    def test_versions_du_plus_recent_au_plus_ancien(self):
        for graine in ('a', 'b', 'c'):
            CalepinageVersion.objects.create(
                company=self.company, calepinage=self.mien,
                layout_hash=(graine * 64)[:64])
        lignes = list(selectors.versions(self.mien))
        self.assertEqual(len(lignes), 3)
        self.assertEqual(lignes[0].layout_hash, ('c' * 64))

    def test_variantes_retenue_en_tete(self):
        CalepinageVariante.objects.create(company=self.company,
                                          calepinage=self.mien, nom='A')
        with bascule_autorisee():
            retenue = CalepinageVariante.objects.create(
                company=self.company, calepinage=self.mien,
                nom='B', retenue=True)
        lignes = list(selectors.variantes(self.mien))
        self.assertEqual(lignes[0].pk, retenue.pk)

    def test_sous_ressources_d_un_objet_non_enregistre(self):
        vierge = Calepinage(company=self.company, lead_id=1)
        self.assertEqual(selectors.versions(vierge).count(), 0)
        self.assertEqual(selectors.variantes(vierge).count(), 0)
        self.assertEqual(selectors.versions(None).count(), 0)


class AucuneEcritureTest(BaseLecture):
    def test_les_selecteurs_n_ecrivent_jamais(self):
        avant = (Calepinage.objects.count(),
                 CalepinageVersion.objects.count(),
                 CalepinageVariante.objects.count())
        list(selectors.liste_calepinages(self.company))
        selectors.calepinage_detail(self.mien.pk, self.company)
        list(selectors.versions(self.mien))
        list(selectors.variantes(self.mien))
        selectors.calepinage_du_devis(1, self.company)
        selectors.parametres_de_societe(self.company)
        apres = (Calepinage.objects.count(),
                 CalepinageVersion.objects.count(),
                 CalepinageVariante.objects.count())
        self.assertEqual(avant, apres)


class OmbragePerimeDuDevisTest(SimpleTestCase):
    """Lot 69 (ombrage-envoi) — ``pans_a_ombrage_perime_du_devis`` : les pans
    de LA conception du devis dont la table d'ombre est d'une autre pose ;
    ``[]`` sans conception. Sans base : la conception est un double."""

    TOIT = {'zones': [
        {'id': 'z1', 'label': 'Pan sud', 'geometry': {
            'panels': [{'u': i, 'v': 0} for i in range(12)],
            'solarAccess': {'values': [0.9, 0.8]}}},
        {'id': 'z2', 'label': 'Pan est', 'geometry': {
            'panels': [{'u': 0, 'v': 0}], 'solarAccess': {'values': [0.7]}}}]}

    def test_pans_de_la_conception_du_devis_et_rien_sans_conception(self):
        from unittest import mock

        devis = SimpleNamespace(pk=5, company=SimpleNamespace(pk=1))
        with mock.patch.object(selectors, 'conception_du_devis',
                               return_value={'roof_layout': self.TOIT}) as lue:
            self.assertEqual(selectors.pans_a_ombrage_perime_du_devis(devis),
                             [('Pan sud', 2, 12)])
        lue.assert_called_once_with(5, devis.company)
        with mock.patch.object(selectors, 'conception_du_devis', return_value=None):
            self.assertEqual(selectors.pans_a_ombrage_perime_du_devis(devis), [])
        phrase = selectors.cause_ombrage_perime(['Pan sud'])
        self.assertIn('« Pan sud »', phrase)
        self.assertIn("relancez le calcul d'ombrage", phrase)


class PuissanceEtModulesTest(BaseLecture):
    """ACAL275 — kWc et modules lus dans le résultat SERVI, sur un calepinage
    simulé par les VRAIS écrivains (``calepinage_simule_reel``), deux sociétés."""

    def _simule(self, societe, modules=None, titre='Simulé'):
        import copy

        from .acal_livrables_helpers import calepinage_simule_reel

        pivot = calepinage_simule_reel()
        layout = copy.deepcopy(pivot.roof_layout)
        if modules is not None:
            layout['zones'][0]['geometry']['count'] = modules
        return Calepinage.objects.create(
            company=societe, lead_id=1, titre=titre, roof_layout=layout,
            resultat=copy.deepcopy(pivot.resultat),
            layout_hash=pivot.layout_hash or '')

    def test_lit_le_resultat_servi_et_rien_d_une_autre_societe(self):
        from .acal_livrables_helpers import patch_materiel

        mien = self._simule(self.company)
        etranger = self._simule(self.autre, modules=6, titre='Autre société')
        with patch_materiel():
            servi = selectors.resultat_servi(mien)
            attendu = selectors.puissance_et_modules(mien)
            autre = selectors.puissance_et_modules(etranger)
        self.assertEqual(attendu, {'kwc': servi['pose']['kwc'],
                                   'modules': servi['pose']['total_modules']})
        self.assertEqual(attendu, {'kwc': 8.52, 'modules': 12})
        self.assertEqual(autre['modules'], 6)  # le sien, pas celui de la société A
        self.assertNotEqual(autre['kwc'], attendu['kwc'])

    def test_sans_resultat_rend_none_jamais_zero(self):
        from .acal_livrables_helpers import patch_materiel

        with patch_materiel():
            vide = selectors.puissance_et_modules(self.mien)
        self.assertEqual(vide, {'kwc': None, 'modules': None})

    def test_repli_sur_la_production_totale_et_variante(self):
        from .acal_livrables_helpers import patch_materiel

        servi = {'pose': {'kwc': None, 'total_modules': 0},
                 'production': {'total': {'kwc': 8.52}}}
        from apps.calepinage.selectors_devis import puissance_et_modules_du_servi
        self.assertEqual(puissance_et_modules_du_servi(servi),
                         {'kwc': 8.52, 'modules': None})
        self.assertEqual(puissance_et_modules_du_servi(None),
                         {'kwc': None, 'modules': None})
        cal = self._simule(self.company)
        variante = CalepinageVariante.objects.create(
            company=self.company, calepinage=cal, nom='V', roof_layout=cal.roof_layout)
        sans = CalepinageVariante.objects.create(
            company=self.company, calepinage=cal, nom='Vide', roof_layout={})
        with patch_materiel():
            self.assertEqual(
                selectors.puissance_et_modules(cal, variante=variante)['modules'], 12)
            self.assertEqual(
                selectors.puissance_et_modules(cal, variante=sans),
                {'kwc': None, 'modules': None})


class AffaireTest(BaseLecture):
    # ACAL326 — les tests de ``calepinage_de_l_affaire`` (pont AO retiré)
    # sont partis avec lui ; reste la lecture du devis.
    def test_devis_sans_calepinage(self):
        self.assertIsNone(selectors.calepinage_du_devis(999, self.company))


class SansAccesDuResponsableTest(SimpleTestCase):
    """T4-X3-016 (lot 8) — ``responsable_sans_acces`` sans base : rien à
    signaler sans responsable."""

    def test_sans_responsable_rien_a_signaler(self):
        self.assertFalse(selectors.responsable_sans_acces(
            SimpleNamespace(responsable=None, lead_id=3)))
