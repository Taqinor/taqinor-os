"""APOD80 — un devis ACCEPTÉ modifié par passe-outre du Directeur annonce
``devis_modifie_apres_acceptation``, une fois par geste, et seulement si le
contenu a changé. Aucun statut, aucune trace « après envoi » n'est écrit.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.ventes.tests.test_apod80_devis_accepte_modifie"
"""
from contextlib import ExitStack
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase, TestCase

from apps.ventes.domain import modifiabilite as M
from apps.ventes.models import Devis, LigneDevis
from apps.ventes.tests import test_ydocf2_devis_freeze as Y
from core.events import devis_modifie_apres_acceptation

AVANT = {'lignes': [('produit', '1', 'Panneau', '10', '1400')],
         'entete': ('1', '20', '0'), 'note': '', 'option': '',
         'conception': '', 'etude': {}, 'tranches': [], 'regles': 1}
APRES = dict(AVANT, lignes=[('produit', '1', 'Panneau', '10', '1300')])


class Ecoute:
    """Les annonces reçues : ``(devis_id, user)``."""

    def __enter__(self):
        self.recus = []
        devis_modifie_apres_acceptation.connect(self._recevoir)
        return self.recus

    def __exit__(self, *_):
        devis_modifie_apres_acceptation.disconnect(self._recevoir)

    def _recevoir(self, sender, devis, user, **_kwargs):
        self.recus.append((devis.pk, user))


class AnnoncePureTests(SimpleTestCase):

    def _geste(self, statut, avant, apres):
        """``(annonces, corrections consignées, instantanés)`` d'un geste."""
        devis, user = SimpleNamespace(pk=7), SimpleNamespace(pk=5)
        relu = mock.Mock()
        relu.values_list.return_value.first.return_value = statut
        with ExitStack() as pile:
            pile.enter_context(mock.patch.object(
                Devis.objects, 'filter', return_value=relu))
            pile.enter_context(mock.patch.object(
                Devis.objects, 'get', return_value=devis))
            pile.enter_context(mock.patch.object(
                M, 'empreinte_visible', side_effect=[avant, apres]))
            consigner = pile.enter_context(mock.patch.object(
                M, 'consigner_correction_apres_envoi'))
            capturer = pile.enter_context(mock.patch(
                'apps.ventes.domain.historique_config.'
                'capturer_configuration_devis'))
            recus = pile.enter_context(Ecoute())
            lu = M.debut_de_geste_devis(devis, user)
            M.fin_de_geste_devis(devis, user, avant=lu, objet='lignes')
        return recus, consigner.call_count, capturer.call_count

    def test_accepte_modifie_annonce_une_fois_sans_trace_d_envoi(self):
        recus, traces, instantanes = self._geste('accepte', AVANT, APRES)
        self.assertEqual([pk for pk, _u in recus], [7])
        self.assertEqual(recus[0][1].pk, 5)
        self.assertEqual((traces, instantanes), (0, 0))

    def test_accepte_sans_changement_n_annonce_rien(self):
        self.assertEqual(self._geste('accepte', AVANT, dict(AVANT)),
                         ([], 0, 0))

    def test_envoye_garde_sa_trace_et_n_annonce_rien(self):
        self.assertEqual(self._geste('envoye', AVANT, APRES), ([], 1, 1))

    def test_autres_statuts_rien(self):
        for statut in ('brouillon', 'refuse', 'expire', None):
            with self.subTest(statut):
                self.assertEqual(self._geste(statut, AVANT, APRES),
                                 ([], 0, 0))

    def test_un_abonne_en_panne_ne_casse_pas_le_geste(self):
        def panne(sender, **_kwargs):
            raise RuntimeError('panne')
        devis_modifie_apres_acceptation.connect(panne)
        self.addCleanup(devis_modifie_apres_acceptation.disconnect, panne)
        self.assertEqual(len(self._geste('accepte', AVANT, APRES)[0]), 1)


class ReprendreLeLeadPurTests(SimpleTestCase):
    """« Reprendre les valeurs du lead » sur un accepté passe par l'annonce,
    après la confirmation du total, et ne se dit pas « corrigé après envoi »."""

    def _reappliquer(self, statut):
        from apps.ventes.domain import pipeline
        devis = SimpleNamespace(
            pk=7, statut=statut, company=None, mode_installation='commercial',
            etude_params={}, refresh_from_db=lambda: None)
        base = 'apps.ventes.domain.modifiabilite.'
        with ExitStack() as pile:
            for cible, valeur in (
                    ('apps.crm.selectors.lead_du_devis', None),
                    ('apps.ventes.domain.cable_dc.refus_sur_place', None),
                    ('apps.ventes.domain.cable_dc.exiger_total_confirme', None),
                    (base + 'debut_de_geste_devis', AVANT),
                    (base + 'empreinte_visible', APRES),
                    (base + 'ttc_du_devis', Decimal('0')),
                    (base + 'rebaser_echeancier_ou_409', None),
                    ('apps.ventes.domain.pipeline.restamper_provenance', None),
                    ('apps.ventes.domain.pipeline.appliquer', None)):
                pile.enter_context(mock.patch(cible, return_value=valeur))
            pile.enter_context(mock.patch.object(pipeline, 'transaction'))
            consigner = pile.enter_context(mock.patch(
                base + 'consigner_correction_apres_envoi'))
            fin = pile.enter_context(mock.patch(base + 'fin_de_geste_devis'))
            reponse = pipeline.reappliquer_lead(devis)
        return reponse['corrige_apres_envoi'], consigner.call_count, fin

    def test_accepte_annonce(self):
        corrige, traces, fin = self._reappliquer('accepte')
        self.assertEqual((corrige, traces), (False, 0))
        fin.assert_called_once()
        self.assertEqual(fin.call_args.kwargs['avant'], AVANT)

    def test_envoye_inchange(self):
        corrige, traces, fin = self._reappliquer('envoye')
        self.assertEqual((corrige, traces), (True, 1))
        fin.assert_not_called()


class BordereauPurTests(SimpleTestCase):
    """« Ajouter le bordereau électrique » écrit des lignes chiffrées : la vue
    encadre le geste, l'état d'avant lu AVANT l'écriture."""

    def test_la_vue_encadre_l_ecriture(self):
        from apps.ventes.views import devis_calepinage as V
        vue = next(c for c in vars(V).values() if isinstance(c, type)
                   and 'ajouter_boq_electrique' in vars(c))()
        devis = SimpleNamespace(pk=7, electrical_design={'bom': [{}]})
        vue.get_object = lambda: devis
        request, ordre = SimpleNamespace(user=SimpleNamespace(pk=5)), []

        def note(nom, rendu=None):
            return lambda *_a, **k: ordre.append((nom, k.get('avant'))) or rendu
        with mock.patch.object(V, '_refus_modifiabilite', return_value=False), \
                mock.patch('apps.ventes.services.ajouter_lignes_boq_electrique',
                           note('écriture', {})), \
                mock.patch.object(M, 'debut_de_geste_devis',
                                  note('début', AVANT)), \
                mock.patch.object(M, 'fin_de_geste_devis', note('fin')):
            vue.ajouter_boq_electrique(request)
        self.assertEqual(ordre, [('début', None), ('écriture', None),
                                 ('fin', AVANT)])


class DevisAccepteModifieTests(TestCase):
    """Le chemin réel, par l'API (base requise) : chaque geste du Directeur
    annonce une fois."""

    setUp = Y.PasseOutreDirecteurDevisTests.setUp
    _devis = Y.PasseOutreDirecteurDevisTests._devis
    _ligne = Y.PasseOutreDirecteurDevisTests._ligne

    def _accepte(self):
        devis = self._devis(80, Devis.Statut.ACCEPTE)
        return devis, self._ligne(devis)

    def _joue(self, devis, methode, url, corps=None, attendu=200):
        with Ecoute() as recus:
            r = getattr(Y.auth(self.directeur), methode)(
                f'/api/django/ventes/{url}', corps, format='json',
                **Y.ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, attendu, getattr(r, 'data', r))
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        return [(pk, u.pk) for pk, u in recus]

    def test_accepte_modifie_emet_devis_modifie_apres_acceptation(self):
        devis, ligne = self._accepte()
        une = [(devis.pk, self.directeur.pk)]
        self.assertEqual(self._joue(
            devis, 'patch', f'devis/{devis.pk}/', {'remise_globale': '5'}), une)
        self.assertEqual(self._joue(
            devis, 'patch', f'devis-lignes/{ligne.pk}/',
            {'prix_unitaire': '900'}), une)
        self.assertEqual(self._joue(
            devis, 'post', 'devis-lignes/',
            {'devis': devis.pk, 'produit': self.produit.pk,
             'designation': 'Panneau bis', 'quantite': '1',
             'prix_unitaire': '500', 'remise': '0'}, 201), une)
        self.assertEqual(self._joue(
            devis, 'delete', f'devis-lignes/{ligne.pk}/', None, 204), une)
        self.assertEqual(self._joue(
            devis, 'post', f'devis/{devis.pk}/replace-lines/',
            {'lignes': [{'produit': self.produit.pk, 'designation': 'Panneau',
                         'quantite': '2', 'prix_unitaire': '800',
                         'remise': '0'}]}), une)

    def test_enregistrement_identique_n_emet_rien(self):
        devis, _ligne = self._accepte()
        self.assertEqual(self._joue(
            devis, 'patch', f'devis/{devis.pk}/', {'remise_globale': '0'}), [])

    def test_bordereau_electrique_emet(self):
        """Le bordereau écrit des lignes chiffrées : même annonce."""
        devis, _ligne = self._accepte()
        Y.Produit.objects.create(
            company=self.company, nom='Parafoudre DC type 2 1000 V',
            sku='APOD80-PDC', prix_vente=Decimal('450'),
            prix_achat=Decimal('300'), quantite_stock=5)
        Devis.objects.filter(pk=devis.pk).update(electrical_design={'bom': [
            {'designation': 'Parafoudre DC type 2 1000 V', 'quantite': 1,
             'spec': '1000 V'}]})
        url = f'devis/{devis.pk}/ajouter-boq-electrique/'
        self.assertEqual(self._joue(devis, 'post', url),
                         [(devis.pk, self.directeur.pk)])
        self.assertEqual(LigneDevis.objects.filter(devis=devis).count(), 2)
        self.assertEqual(self._joue(devis, 'post', url), [])
