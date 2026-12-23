"""CAL25 — « Resynchroniser le devis » depuis un calepinage.

Ce qui est prouvé ici :

* un devis `brouillon` se resynchronise par le service VENTES (aucun second
  chemin de resynchronisation) ;
* un devis `envoye` rend 409 avec ``revision_possible: true`` INCHANGÉ, un
  devis accepté 409 avec ``false`` : le comportement du serveur ventes se
  propage tel quel, ni traduit ni adouci ;
* sans devis lié, le refus NOMME le geste à faire (« Générer le devis ») ;
* un calepinage d'une autre société est introuvable (404).

Run :
    python manage.py test apps.calepinage.tests.test_api_sync_devis -v2
"""
from decimal import Decimal
from unittest import mock

from django.test import SimpleTestCase

from apps.calepinage.models import Calepinage
from apps.calepinage.services.electrique import CLE_ENTREE
from apps.calepinage.services.layout import enregistrer_layout
from apps.crm.models import Client, Lead
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis

from .test_api_liste import BaseApiCalepinage, url_detail

LAYOUT = {'schema_version': 2, 'result': {'panels': 14, 'kwc': 10.08}}


def url_sync(pk):
    return f'{url_detail(pk)}sync-devis/'


class SyncDevisTest(BaseApiCalepinage):
    def setUp(self):
        super().setUp()
        self.client_lie = Client.objects.create(company=self.company,
                                                nom='Bâtiment Atlas 25')
        self.lead_lie = Lead.objects.create(company=self.company,
                                            nom='Toiture Anfa 25')
        self.devis = Devis.objects.create(
            company=self.company, client=self.client_lie, lead=self.lead_lie,
            reference='DEV-202609-2525')
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead_lie.pk, devis=self.devis,
            titre='Villa Anfa', roof_layout=LAYOUT, layout_hash='d' * 64)

    def test_brouillon_resynchronise(self):
        attendu = {'inchange': False, 'lignes_ajoutees': 2,
                   'avertissements': []}
        with mock.patch('apps.ventes.domain.resynchronisation.sync_devis_from_layout',
                        return_value=attendu) as sync:
            reponse = self.api.post(url_sync(self.calepinage.pk), {},
                                    format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        # ACAL170 — la réponse ventes passe TELLE QUELLE, la clé
        # ``electrique`` (contrat calepinage_publication_electrique.json,
        # ``sync_devis.exemple``) s'y ajoute.
        servi = dict(reponse.data)
        self.assertIn('verdict', servi.pop('electrique'))
        self.assertEqual(servi, attendu)
        self.assertEqual(sync.call_args.args[0].pk, self.devis.pk)
        self.assertEqual(sync.call_args.args[1], LAYOUT)
        self.assertEqual(sync.call_args.args[2], self.user)

    def _refus_409(self, revision_possible):
        from apps.ventes.services import SyncLayoutError

        return SyncLayoutError('Devis envoyé : révisez-le.',
                               revision_possible=revision_possible)

    def test_devis_envoye_rend_409_revision_possible_vrai(self):
        with mock.patch('apps.ventes.domain.resynchronisation.sync_devis_from_layout',
                        side_effect=self._refus_409(True)):
            reponse = self.api.post(url_sync(self.calepinage.pk), {},
                                    format='json')
        self.assertEqual(reponse.status_code, 409)
        self.assertTrue(reponse.data['revision_possible'])
        self.assertEqual(reponse.data['detail'], 'Devis envoyé : révisez-le.')

    def test_devis_accepte_rend_409_revision_possible_faux(self):
        with mock.patch('apps.ventes.domain.resynchronisation.sync_devis_from_layout',
                        side_effect=self._refus_409(False)):
            reponse = self.api.post(url_sync(self.calepinage.pk), {},
                                    format='json')
        self.assertEqual(reponse.status_code, 409)
        self.assertFalse(reponse.data['revision_possible'])

    def test_sans_devis_lie_le_refus_nomme_le_geste(self):
        nu = Calepinage.objects.create(
            company=self.company, lead_id=self.lead_lie.pk, titre='Nu',
            roof_layout=LAYOUT, layout_hash='e' * 64)
        reponse = self.api.post(url_sync(nu.pk), {}, format='json')
        self.assertEqual(reponse.status_code, 409)
        self.assertIn('devis', reponse.data)
        self.assertIn('Générer le devis', str(reponse.data['devis']))

    def test_autre_societe_introuvable(self):
        etranger = Calepinage.objects.create(
            company=self.autre, lead_id=4, titre='Chez la voisine')
        reponse = self.api.post(url_sync(etranger.pk), {}, format='json')
        self.assertEqual(reponse.status_code, 404)

    def test_sans_permission_d_ecriture_403(self):
        reponse = self.api_sans.post(url_sync(self.calepinage.pk), {},
                                     format='json')
        self.assertEqual(reponse.status_code, 403)


class SyncDevisEnvoyeCreeUneVersionTest(SyncDevisTest):
    """Lot 69 (D-ACAL-73, fondateur 21/12/2026) — « Mettre à jour le devis » sur un devis ENVOYÉ crée
    la version suivante par la révision de ventes ; le devis envoyé ne bouge pas. La resynchronisation
    de ventes est simulée : elle porte le panneau de 10 à 14 sur le devis QU'ELLE REÇOIT."""

    def setUp(self):
        super().setUp()
        LigneDevis.objects.create(devis=self.devis, designation='Panneau 500 W',
                                  quantite=Decimal('10'), prix_unitaire=Decimal('1500'))
        Devis.objects.filter(pk=self.devis.pk).update(statut=Devis.Statut.ENVOYE, taux_tva=Decimal('20'))
        self.devis.refresh_from_db()
        # Critique lot 69, point 2 — la V2 ne naît que de l'aperçu CONFIRMÉ : le jeton est tenu pour à jour.
        jeton = mock.patch('apps.calepinage.services.devis._exiger_apercu_a_jour')
        jeton.start()
        self.addCleanup(jeton.stop)

    CONFIRME = {'apercu_confirme': True, 'jeton_apercu': 'jeton-de-l-apercu'}

    @staticmethod
    def _porter_a_14(devis, layout, user, designations=None):
        LigneDevis.objects.filter(devis_id=devis.pk, designation='Panneau 500 W').update(quantite=Decimal('14'))
        return {'inchange': False, 'lignes_modifiees': 1, 'avertissements': []}

    @staticmethod
    def _instantane(pk):
        devis = Devis.objects.get(pk=pk)
        return {'statut': devis.statut, 'reference': devis.reference, 'note': devis.note,
                'taux_tva': devis.taux_tva, 'total_ht': devis.total_ht, 'total_ttc': devis.total_ttc,
                'lignes': list(devis.lignes.order_by('pk').values_list(
                    'designation', 'quantite', 'prix_unitaire'))}

    def _mettre_a_jour(self, **patch):
        with mock.patch('apps.ventes.domain.resynchronisation.sync_devis_from_layout',
                        **(patch or {'side_effect': self._porter_a_14})) as sync:
            reponse = self.api.post(url_sync(self.calepinage.pk), self.CONFIRME, format='json')
        return reponse, sync

    def test_envoye_sans_apercu_confirme_annonce_la_version_et_n_ecrit_rien(self):
        """Critique lot 69, point 2 (D-ACAL-73) — sans l'aperçu confirmé, aucune V2 : un 409 l'annonce,
        la V1 envoyée et le lien ne bougent pas. Mutant « V2 créée sans confirmation » ⇒ rouge."""
        avant = self._instantane(self.devis.pk)
        with mock.patch('apps.ventes.domain.resynchronisation.sync_devis_from_layout', side_effect=self._porter_a_14):
            reponse = self.api.post(url_sync(self.calepinage.pk), {}, format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertEqual(reponse.data['code'], 'version_a_confirmer')
        self.assertIn('créera la version 2', reponse.data['detail'])
        self.assertEqual(self._instantane(self.devis.pk), avant)
        self.assertEqual(Devis.objects.filter(company=self.company, lead=self.lead_lie).count(), 1)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.devis_id, self.devis.pk)

    def test_envoye_v1_inchangee_v2_brouillon_porte_la_mise_a_jour_et_le_calepinage_la_suit(self):
        from apps.ventes.utils import company_settings

        avant = self._instantane(self.devis.pk)
        with mock.patch('apps.ventes.utils.company_settings.create_numbered',
                        wraps=company_settings.create_numbered) as numerotation:
            reponse, sync = self._mettre_a_jour()
        self.assertEqual(reponse.status_code, 200, reponse.data)
        v1 = Devis.objects.get(pk=self.devis.pk)
        v2 = v1.superseded_by
        self.assertIsNotNone(v2)
        # La V1 envoyée : lignes, totaux, statut, référence intacts, champ par champ.
        self.assertEqual(self._instantane(v1.pk), avant)
        self.assertEqual(avant['statut'], Devis.Statut.ENVOYE)
        self.assertEqual(avant['lignes'], [('Panneau 500 W', Decimal('10'), Decimal('1500'))])
        # La V2 : brouillon, même société, numérotée par l'utilitaire, porte la mise à jour.
        self.assertEqual(v2.statut, Devis.Statut.BROUILLON)
        self.assertEqual(v2.company_id, self.company.pk)
        self.assertEqual(v2.version, v1.version + 1)
        self.assertTrue(numerotation.called)
        self.assertNotEqual(v2.reference, v1.reference)
        self.assertEqual(list(v2.lignes.values_list('designation', 'quantite')),
                         [('Panneau 500 W', Decimal('14'))])
        self.assertEqual(sync.call_count, 1)
        self.assertEqual(sync.call_args.args[0].pk, v2.pk)
        # Le calepinage est relié à la V2 ; la réponse le dit, avec la référence.
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.devis_id, v2.pk)
        creee = reponse.data['version_creee']
        self.assertEqual((creee['id'], creee['reference'], creee['version']),
                         (v2.pk, v2.reference, v2.version))
        self.assertEqual(creee['remplace'], {'id': v1.pk, 'reference': v1.reference})
        self.assertIn(v2.reference, creee['message'])
        self.assertIn('le devis envoyé DEV-202609-2525 ne change pas', creee['message'])
        # Lot 69 — la forme servie est celle du contrat ``sync_devis.exemple_version_creee``.
        import json
        from pathlib import Path
        contrat = json.loads((Path(__file__).resolve().parents[1] / 'contract_samples'
                              / 'calepinage_publication.json').read_text(encoding='utf-8'))
        self.assertEqual(sorted(creee), sorted(contrat['sync_devis']['exemple_version_creee']['version_creee']))

    def test_seconde_mise_a_jour_ecrit_sur_la_v2_brouillon_sans_v3(self):
        premiere, _sync = self._mettre_a_jour()
        self.assertEqual(premiere.status_code, 200, premiere.data)
        v2_id = premiere.data['version_creee']['id']
        seconde, sync = self._mettre_a_jour(return_value={'inchange': False, 'avertissements': []})
        self.assertEqual(seconde.status_code, 200, seconde.data)
        self.assertNotIn('version_creee', seconde.data)
        self.assertEqual(sync.call_args.args[0].pk, v2_id)
        self.assertEqual(Devis.objects.filter(company=self.company, lead=self.lead_lie).count(), 2)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.devis_id, v2_id)

    def test_envoye_rien_a_changer_aucune_version_creee(self):
        avant = self._instantane(self.devis.pk)
        with mock.patch('apps.ventes.domain.resynchronisation._relever_regles_du_brouillon',
                        return_value=False), \
                mock.patch('apps.ventes.domain.resynchronisation.brouillon_production_a_reprendre',
                           return_value=False):
            reponse, _sync = self._mettre_a_jour(return_value={'inchange': True, 'avertissements': []})
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertNotIn('version_creee', reponse.data)
        v1 = Devis.objects.get(pk=self.devis.pk)
        self.assertTrue(v1.is_active)
        self.assertIsNone(v1.superseded_by_id)
        self.assertEqual(self._instantane(v1.pk), avant)
        self.assertEqual(Devis.objects.filter(company=self.company, lead=self.lead_lie).count(), 1)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.devis_id, self.devis.pk)

    def test_envoye_refus_de_ventes_defait_la_v2_et_le_lien(self):
        from apps.ventes.services import SyncLayoutError

        reponse, _sync = self._mettre_a_jour(side_effect=SyncLayoutError('Catalogue incomplet.'))
        self.assertEqual(reponse.status_code, 409, reponse.data)
        v1 = Devis.objects.get(pk=self.devis.pk)
        self.assertTrue(v1.is_active)
        self.assertEqual(Devis.objects.filter(company=self.company, lead=self.lead_lie).count(), 1)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.devis_id, self.devis.pk)

    def test_envoye_signe_refuse_rien_n_est_ecrit(self):
        avant = self._instantane(self.devis.pk)
        with mock.patch('apps.ventes.selectors_calepinage.devis_est_signe', return_value=True):
            reponse, sync = self._mettre_a_jour()
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertFalse(sync.called)
        v1 = Devis.objects.get(pk=self.devis.pk)
        self.assertTrue(v1.is_active)
        self.assertIsNone(v1.superseded_by_id)
        self.assertEqual(self._instantane(v1.pk), avant)
        self.assertEqual(Devis.objects.filter(company=self.company, lead=self.lead_lie).count(), 1)

    def test_route_ventes_devis_signe_garde_le_comportement_d_avant_le_lot(self):
        """Critique lot 69, point 6 — l'écriture de la conception DEPUIS Ventes (``version_si_envoye=False``)
        n'a jamais reçu le refus « signé » du pont : la resynchronisation de ventes est jouée sur ce devis,
        comme avant le lot (``origin/main``). Mutant : refus « signé » appliqué aux deux routes ⇒ rouge."""
        from apps.calepinage.services.devis import resynchroniser_devis

        with mock.patch('apps.ventes.selectors_calepinage.devis_est_signe', return_value=True), \
                mock.patch('apps.calepinage.services.devis._resynchroniser_sur',
                           return_value={'inchange': True, 'avertissements': []}) as sur:
            resynchroniser_devis(self.calepinage, user=self.user, devis_id=self.devis.pk, version_si_envoye=False)
        self.assertEqual(sur.call_count, 1)
        self.assertEqual(sur.call_args.args[2].pk, self.devis.pk)
        self.assertIsNone(Devis.objects.get(pk=self.devis.pk).superseded_by_id)

    def test_refus_dans_la_version_laisse_le_lien_en_memoire_sur_la_v1(self):
        """Critique lot 69, point 8 — un refus dans la transaction de la V2 la défait en base ; l'objet
        calepinage EN MÉMOIRE revient aussi à la V1 (un appelant qui le sauve ensuite ne re-lie pas une V2
        disparue). Mutant « sans retour du lien sur refus » ⇒ ``devis_id`` pointe la V2 défaite ⇒ rouge."""
        from apps.calepinage.services.devis import DevisRefuse, resynchroniser_devis

        with mock.patch('apps.calepinage.services.devis._resynchroniser_sur',
                        side_effect=DevisRefuse('Refus du test.', champ='devis', statut=409)):
            with self.assertRaises(DevisRefuse):
                resynchroniser_devis(self.calepinage, user=self.user, version_annoncee=True)
        self.assertEqual(self.calepinage.devis_id, self.devis.pk)
        self.assertEqual(Devis.objects.filter(company=self.company, lead=self.lead_lie).count(), 1)
        self.assertIsNone(Devis.objects.get(pk=self.devis.pk).superseded_by_id)

    def _envoye_porte_par_une_variante(self):
        """Un second devis ENVOYÉ du lead, porté par une variante de ce calepinage (ACON6)."""
        from apps.calepinage.models import CalepinageVariante

        second = Devis.objects.create(company=self.company, client=self.client_lie, lead=self.lead_lie,
                                      reference='DEV-202609-2526')
        LigneDevis.objects.create(devis=second, designation='Panneau 500 W',
                                  quantite=Decimal('10'), prix_unitaire=Decimal('1500'))
        Devis.objects.filter(pk=second.pk).update(statut=Devis.Statut.ENVOYE, taux_tva=Decimal('20'))
        variante = CalepinageVariante.objects.create(company=self.company, calepinage=self.calepinage,
                                                     nom='Variante B', roof_layout=LAYOUT, devis=second)
        return second, variante

    def test_envoye_porte_par_une_variante_cree_la_version_2_et_la_variante_la_suit(self):
        second, variante = self._envoye_porte_par_une_variante()
        avant = self._instantane(second.pk)
        devis_du_calepinage = self._instantane(self.devis.pk)
        with mock.patch('apps.ventes.domain.resynchronisation.sync_devis_from_layout',
                        side_effect=self._porter_a_14) as sync:
            reponse = self.api.post(url_sync(self.calepinage.pk), dict(self.CONFIRME, devis=second.pk),
                                    format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        v1 = Devis.objects.get(pk=second.pk)
        v2 = v1.superseded_by
        self.assertIsNotNone(v2)
        # La V1 envoyée ne change pas ; la V2 brouillon porte la mise à jour.
        self.assertEqual(self._instantane(v1.pk), avant)
        self.assertEqual(v2.statut, Devis.Statut.BROUILLON)
        self.assertEqual(list(v2.lignes.values_list('designation', 'quantite')),
                         [('Panneau 500 W', Decimal('14'))])
        self.assertEqual(sync.call_count, 1)
        self.assertEqual(sync.call_args.args[0].pk, v2.pk)
        # La variante suit la V2 ; le calepinage garde son propre devis, intact.
        variante.refresh_from_db()
        self.assertEqual(variante.devis_id, v2.pk)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.devis_id, self.devis.pk)
        self.assertEqual(self._instantane(self.devis.pk), devis_du_calepinage)
        creee = reponse.data['version_creee']
        self.assertEqual((creee['id'], creee['reference']), (v2.pk, v2.reference))
        self.assertEqual(creee['remplace'], {'id': v1.pk, 'reference': 'DEV-202609-2526'})

    def test_envoye_porte_par_une_variante_refus_de_ventes_defait_tout(self):
        from apps.ventes.services import SyncLayoutError

        second, variante = self._envoye_porte_par_une_variante()
        with mock.patch('apps.ventes.domain.resynchronisation.sync_devis_from_layout',
                        side_effect=SyncLayoutError('Catalogue incomplet.')):
            reponse = self.api.post(url_sync(self.calepinage.pk), dict(self.CONFIRME, devis=second.pk),
                                    format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        v1 = Devis.objects.get(pk=second.pk)
        self.assertTrue(v1.is_active)
        self.assertIsNone(v1.superseded_by_id)
        variante.refresh_from_db()
        self.assertEqual(variante.devis_id, second.pk)
        self.assertEqual(Devis.objects.filter(company=self.company, lead=self.lead_lie).count(), 2)

    # Les tests hérités de ``SyncDevisTest`` qui supposent un brouillon ne rejouent pas ici ; la société
    # (404) et le droit d'écriture (403) rejouent tels quels sur le devis envoyé.
    test_brouillon_resynchronise = None
    test_devis_envoye_rend_409_revision_possible_vrai = None
    test_devis_accepte_rend_409_revision_possible_faux = None
    test_sans_devis_lie_le_refus_nomme_le_geste = None


class ApercuResyncSansBaseTest(SimpleTestCase):
    """ACAL1320 — sans base : le caviardage D-ACAL-106 de l'aperçu de resynchronisation."""

    def test_caviardage_retire_reference_montants_et_totaux_garde_la_pose(self):
        import json
        import pathlib

        from apps.calepinage.services.devis_resync_apercu import _caviarder

        contrat = json.loads((pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
                              / 'calepinage_apercu_resync.json').read_text(encoding='utf-8'))
        complet = contrat['exemple']
        cache = _caviarder(complet)
        self.assertEqual(set(cache), set(complet))
        self.assertEqual((cache['reference'], cache['totaux']), (None, None))
        self.assertEqual(cache['statut'], complet['statut'])  # le vendeur doit savoir qu'il corrige un envoyé
        for ligne, origine in zip(cache['changements'], complet['changements']):
            self.assertEqual(set(ligne), set(origine))
            self.assertEqual((ligne['designation_apres'], ligne['quantite_apres']),
                             (origine['designation_apres'], origine['quantite_apres']))
            self.assertEqual({ligne[c] for c in ligne if c.startswith(('prix_', 'total_'))}, {None})
        # La forme caviardée est celle que le contrat publie pour ce cas.
        attendu = contrat['exemple_sans_lecture_devis']
        self.assertEqual(set(cache), set(attendu))
        self.assertEqual(set(cache['changements'][0]), set(attendu['changements'][0]))
        self.assertEqual(cache['etude'], attendu['etude'])  # P98-04 : la production reste, ni économies ni retour
        self.assertIsNot(cache, complet)
        # Lot 69 — l'annonce de la version 2 : même règle de droit que le serveur, sans référence ni identifiant.
        from types import SimpleNamespace

        from apps.calepinage.services.devis import annonce_de_version
        devis = SimpleNamespace(pk=1, reference='DEV-202611-0001')
        self.assertEqual(annonce_de_version(devis, 2, False, 'la mise à jour'), attendu['version_creee'])
        self.assertEqual(annonce_de_version(devis, 2, True, 'la mise à jour'), complet['version_creee'])
        self.assertEqual(complet['reference'], 'DEV-202611-0001')  # l'entrée n'est pas modifiée
        # Revue du 26/11 (D-ACAL-165) — l'avertissement au montant de vente (vraie fonction de ventes).
        from apps.ventes.domain.lignes import avertissement_forfait_verrouille
        chiffre = dict(complet, avertissements=[avertissement_forfait_verrouille('Pose', 14, '4 200,00')])
        self.assertNotIn('MAD', ' '.join(_caviarder(chiffre)['avertissements']))


class ResynchroniserUnDevisFigeTest(SimpleTestCase):
    """P95-09 — un devis accepté ne se resynchronise pas : la liste le dit et renvoie à « Réviser », sans bouton."""

    def _lignes(self, **etat):
        from types import SimpleNamespace

        from apps.calepinage.services import pret_a_envoyer as liste
        devis = SimpleNamespace(pk=41, **etat)
        lu = {'regles_a_jour': True, 'servie': False, 'signe': False, 'cree_apres_le_niveau': False,
              'motif': 'puissances différentes'}
        ventes = 'apps.ventes.selectors_calepinage.'
        calepinage = SimpleNamespace(devis=devis, company=object(), lead_id=3)
        with mock.patch('apps.calepinage.serializers.peremption_du_calepinage', return_value={'layout_stale': True}), \
                mock.patch(ventes + 'refus_kwh_declare_du_devis', return_value=None), \
                mock.patch.object(liste, '_pompage', return_value=False), \
                mock.patch(ventes + 'production_annoncee_du_devis', return_value=lu):
            return liste._devis_lie(calepinage)[0], liste.controle_un_seul_chiffre(calepinage)

    def test_devis_accepte_informe_et_renvoie_a_reviser(self):
        for ligne in self._lignes(statut='accepte', is_active=True, get_statut_display=lambda: 'Accepté'):
            self.assertEqual(ligne['etat'], 'info', ligne)
            self.assertIn('Devis accepté : ', ligne['valeur_texte'])
            self.assertIn('révisez-le (nouvelle version)', ligne['valeur_texte'])
            self.assertEqual(ligne['geste'], 'Réviser le devis (nouvelle version)')

    def test_brouillon_garde_resynchroniser(self):
        for ligne in self._lignes(statut='brouillon', is_active=True):
            self.assertEqual((ligne['etat'], ligne['geste']), ('a_regler', 'Resynchroniser le devis'))


class ApercuBrouillonLibreSansBaseTest(SimpleTestCase):
    """Lot 8 (B2) — sans base : le rôle d'une ligne de brouillon et la phrase R2-22."""

    def test_d_acal_148_point_4_chaque_issue_dit_sa_raison(self):
        """Relecture, point 4 — jamais « la désignation n'y entre pas » pour l'onduleur : la phrase de
        la décision (la même que la génération, produite par la VRAIE fonction de ventes), rien
        quand il est posé, et une raison vraie quand l'imposé n'est pas posé."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services import devis_apercu as service
        from apps.ventes.domain.creation_calepinage import decision_onduleur_designe, repli_onduleur_designe

        nom = 'Onduleur hybride Deye 5kW'
        bascule = decision_onduleur_designe(produit_id=9, nom=nom, etat='tarife', famille='onduleur_hybride',
                                            famille_au_nom='onduleur_hybride', scenario='sans',
                                            hors_reseau=False, nombre=1)
        repli = repli_onduleur_designe(nom, 'sans_prix')
        impose = dict(bascule, message=None)
        porte = [{'option': None, 'onduleur': nom, 'onduleur_produit': 9, 'module': None, 'module_produit': None}]
        autre = [dict(porte[0], onduleur='Onduleur réseau Huawei 5kW', onduleur_produit=3)]
        calepinage = SimpleNamespace(company=None)
        with (mock.patch('apps.calepinage.services.electrique.entree_stockee', return_value={'onduleur_produit': 9}),
              mock.patch('apps.calepinage.services.devis_retenu.conception_du_calepinage', return_value={}),
              mock.patch('apps.stock.selectors.get_produit_scoped', return_value=SimpleNamespace(nom=nom))):
            self.assertEqual(service._ecarts(calepinage, porte, bascule),
                             [{'champ': 'onduleur_produit', 'message': bascule['message']}])
            self.assertEqual(service._ecarts(calepinage, autre, repli),
                             [{'champ': 'onduleur_produit', 'message': repli['message']}])
            self.assertEqual(service._ecarts(calepinage, porte, impose), [])
            non_pose = service._ecarts(calepinage, autre, impose)
        self.assertIn(service.RAISON_IMPOSE_NON_POSE, non_pose[0]['message'])
        # Round 4, point 6 a — le brouillon rendu : la raison vraie selon qu'il est né sous la règle.
        with (mock.patch('apps.calepinage.services.electrique.entree_stockee', return_value={'onduleur_produit': 9}),
              mock.patch('apps.calepinage.services.devis_retenu.conception_du_calepinage', return_value={}),
              mock.patch('apps.stock.selectors.get_produit_scoped', return_value=SimpleNamespace(nom=nom))):
            for sous, attendue in ((True, service.RAISON_BROUILLON_SOUS_LA_REGLE),
                                   (False, service.RAISON_BROUILLON_AVANT_LA_REGLE)):
                message = service._ecarts(calepinage, autre, None, brouillon=True, sous_la_regle=sous)[0]['message']
                self.assertIn(attendue, message)
                self.assertNotIn('ne vaut que pour un devis neuf', message)
        self.assertNotIn(service.RAISON_PAR_DEFAUT, non_pose[0]['message'])

    def test_role_fige_puis_mots_cles_et_aucun_onduleur(self):
        from types import SimpleNamespace

        from apps.calepinage.services.devis_apercu import _role_de_ligne

        def ligne(role, designation, produit=None):
            return SimpleNamespace(role_devis=role, designation=designation, produit=produit)
        self.assertEqual(_role_de_ligne(ligne('onduleur_hybride', 'Désignation libre')), 'onduleur_hybride')
        produit = SimpleNamespace(role_devis='onduleur_reseau')
        self.assertEqual(_role_de_ligne(ligne(None, 'Désignation libre', produit)), 'onduleur_reseau')
        self.assertEqual(_role_de_ligne(ligne(None, 'Onduleur réseau Huawei 20 kW')), 'onduleur_reseau')
        self.assertEqual(_role_de_ligne(ligne('', 'Onduleur hybride Deye 5kW Monophasé')), 'onduleur_hybride')
        self.assertFalse(str(_role_de_ligne(ligne(None, 'Pompe immergée 4 pouces')) or '').startswith('onduleur_'))

    def test_phrase_ne_dit_jamais_aucun_onduleur(self):
        from apps.calepinage.services.devis_apercu import _phrase_brouillon_libre

        avec = _phrase_brouillon_libre('DEV-1', ['Onduleur réseau Huawei 20 kW', None])
        self.assertIn('(onduleur « Onduleur réseau Huawei 20 kW »)', avec)
        sans = _phrase_brouillon_libre('DEV-1', [None])
        self.assertIn('DEV-1', sans)
        self.assertNotIn('onduleur', sans)
        self.assertNotIn('aucun', sans)

    def test_d_acal_106_caviardage_trois_cas_avec_et_sans_droit(self):
        """Lot 8 (D-ACAL-106) — brouillon rendu, devis lié du refus, brouillon libre : avec le droit de
        lire les devis la réponse est l'OBJET même du calcul complet ; sans, aucune référence, aucun
        statut, aucun onduleur lu sur un devis — la composition et les désignations du calepinage restent."""
        from unittest import mock

        from apps.calepinage.services import devis_apercu as service
        from apps.calepinage.services.devis import ISSUE_BROUILLON_LIBRE, ISSUE_DEJA_RATTACHE, ISSUE_RENDU

        option = {'option': None, 'libelle': 'Devis', 'module': 'Module 715 Wc', 'onduleur': 'Onduleur A'}
        designe = {'champ': 'onduleur_produit', 'message': 'L’onduleur désigné (« Onduleur A ») : raison.'}
        libre = {'champ': 'rattacher_devis', 'message': service._phrase_brouillon_libre('DEV-1', ['Onduleur du devis'])}
        cas = {
            ISSUE_RENDU: {'options': [dict(option, onduleur='Onduleur du devis')], 'ecarts': [designe],
                          'refus': None, 'source': 'brouillon_existant', 'reference': 'DEV-1'},
            ISSUE_DEJA_RATTACHE: {'options': [], 'ecarts': [], 'source': None, 'reference': None,
                                  'refus': 'Ce calepinage est déjà rattaché au devis DEV-1 (Envoyé) : utilisez …'},
            ISSUE_BROUILLON_LIBRE: {'options': [option], 'ecarts': [designe, libre], 'refus': None,
                                    'source': 'composition', 'reference': None},
        }
        for issue, complet in cas.items():
            with self.subTest(issue=issue), \
                    mock.patch.object(service, '_apercu_complet', return_value=(complet, issue)):
                self.assertIs(service.apercu_materiel_du_devis(object()), complet)
                cache = service.apercu_materiel_du_devis(object(), lit_les_devis=False)
                self.assertEqual(set(cache), set(complet))
                self.assertIsNone(cache['reference'])
                for nomme in ('DEV-1', 'Onduleur du devis', 'Envoyé'):
                    self.assertNotIn(nomme, str(cache))
        cache = service._caviarder(cas[ISSUE_BROUILLON_LIBRE], ISSUE_BROUILLON_LIBRE)
        self.assertEqual(cache['options'], [option])
        self.assertIn(designe, cache['ecarts'])

    def test_d_acal_106_lit_les_devis_suit_la_garde_des_devis(self):
        """``ventes.selectors_assistant.lit_les_devis`` = ``LectureVentes`` de ``DevisViewSet`` : le
        Technicien (aucun code ``ventes_*``) ne lit pas, le Commercial et le Directeur lisent."""
        from types import SimpleNamespace

        from apps.roles.permissions_registre import (
            COMMERCIAL_PERMISSIONS, DIRECTEUR_PERMISSIONS, TECHNICIEN_PERMISSIONS,
        )
        from apps.ventes.selectors_assistant import lit_les_devis

        def compte(permissions):
            return SimpleNamespace(is_authenticated=True, is_superuser=False, is_admin_role=False,
                                   portee='interne', role_id=1, role=SimpleNamespace(permissions=list(permissions)))
        self.assertFalse(lit_les_devis(compte(TECHNICIEN_PERMISSIONS)))
        self.assertTrue(lit_les_devis(compte(COMMERCIAL_PERMISSIONS)))
        self.assertTrue(lit_les_devis(compte(DIRECTEUR_PERMISSIONS)))
        self.assertFalse(lit_les_devis(None))


class ChoixDuCalepinageTest(BaseApiCalepinage):
    """Lot 69 — « garder le calepinage » va jusqu'au bout : l'article choisi est posé par la mise à jour, et
    l'écart montré est celui que la mise à jour demande de trancher. Catalogue tarifé, HTTP réel."""

    RESEAU_5 = 'Onduleur réseau Huawei 5kW Monophasé'
    HYBRIDE_5 = 'Onduleur hybride Deye 5kW Monophasé'

    def setUp(self):
        super().setUp()
        from apps.ventes.tests.test_from_layout_endpoint import seed_catalogue

        from .test_acal_cible_lead import ranger_conception

        seed_catalogue(self.company)
        self.lead.taille_souhaitee_kwc = Decimal('5')
        self.lead.save(update_fields=['taille_souhaitee_kwc'])
        ranger_conception(lead=self.lead, nb=9)

    def _produit(self, nom, prix=None):
        if prix is None:
            return Produit.objects.get(company=self.company, nom=nom)
        return Produit.objects.create(company=self.company, nom=nom, sku=f'CHOIX-{nom}'[:50],
                                      prix_vente=Decimal(prix), prix_achat=Decimal('1'), quantite_stock=5)

    def _generer(self, designe, scenario='reseau', **saisie):
        """Un devis en brouillon né du calepinage, avec l'onduleur ``designe`` à l'étape Électrique."""
        toit = {'areas': [{'vertices': [[0, 0], [10, 0], [10, 6], [0, 6]], 'obstacles': [], 'roofType': 'flat',
                           'pitch': 10, 'azimuth': 180}],
                'scenario': scenario, 'scenarioSource': 'choix',
                'result': {'panels': 10, 'kwc': 5.5, 'annualKwh': 9000, 'savings': 7600}}
        self.calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='Choix')
        enregistrer_layout(self.calepinage, toit, user=self.user)
        entree = {'onduleur_produit': self._produit(designe).pk, 'nombre_onduleurs': 1, **saisie}
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            resultat=dict(self.calepinage.resultat or {}, **{CLE_ENTREE: entree}))
        self.base = url_detail(self.calepinage.pk)
        genere = self.api.post(f'{self.base}generer-devis/', {}, format='json')
        self.assertEqual(genere.status_code, 201, genere.data)
        return Devis.objects.get(pk=genere.data['devis'])

    def _changer(self, devis, debut_du_nom, **valeurs):
        """La ligne du devis changée à la main, comme le fait l'éditeur du devis."""
        ligne = next(li for li in devis.lignes.all() if li.designation.startswith(debut_du_nom))
        if 'produit' in valeurs:
            valeurs = {'designation': valeurs['produit'].nom, 'prix_unitaire': valeurs['produit'].prix_vente, **valeurs}
        LigneDevis.objects.filter(pk=ligne.pk).update(**valeurs)
        return ligne.pk

    def _vus(self):
        return self.api.get(f'{self.base}ecarts-devis/').data

    def _garder(self, cote):
        choix = self.api.post(f'{self.base}arbitrer-devis/', {'garde': cote, 'jeton': self._vus()['jeton']},
                              format='json')
        self.assertEqual(choix.status_code, 200, choix.data)

    def _mettre_a_jour(self, attendu=200):
        reponse = self.api.post(f'{self.base}sync-devis/', {}, format='json')
        self.assertEqual(reponse.status_code, attendu, reponse.data)
        return reponse.data

    def _plus_rien_a_choisir(self):
        self.assertEqual(self._vus()['ecarts'], [])
        self._mettre_a_jour()

    def test_prix_negocie_le_calepinage_choisi_est_pose_au_prix_du_catalogue_et_c_est_dit(self):
        """Le prix négocié d'un article ne vaut pas pour un autre ; avant, 200 sans effet puis 409, sans fin."""
        batterie = self._produit('Batterie Dyness 5 kWh')
        devis = self._generer(self.HYBRIDE_5, 'avec', batterie={'produit': batterie.pk, 'packs': 1})
        poses = []
        for nom, autre, prix in ((self.HYBRIDE_5, 'Onduleur hybride Deye 8kW Monophasé', '26000'),
                                 (batterie.nom, 'Batterie Lithium 7 kWh', '21000')):
            pk = self._changer(devis, nom, produit=self._produit(autre, prix), prix_unitaire=Decimal('15000'),
                               prix_manuel=True, remise=Decimal('5'))
            poses.append((pk, self._produit(nom), autre))
        self._mettre_a_jour(attendu=409)
        self._garder('calepinage')
        annonce = self.api.get(f'{self.base}apercu-resync/').data
        dits = self._mettre_a_jour()['avertissements']
        for pk, voulu, ancien in poses:
            ligne = LigneDevis.objects.get(pk=pk)
            self.assertEqual((ligne.produit_id, ligne.designation, ligne.prix_unitaire, ligne.remise,
                              ligne.prix_manuel),
                             (voulu.pk, voulu.nom, voulu.prix_vente, Decimal('0'), False))
            phrase = (f'Le prix de « {ancien} » au devis n’est pas repris pour « {voulu.nom} », que vous avez '
                      'choisi : le prix du catalogue est posé, sans remise sur la ligne.')
            self.assertIn(phrase, dits)
            self.assertIn(phrase, annonce['avertissements'])
        self._plus_rien_a_choisir()

    def test_deux_onduleurs_au_devis_la_carte_et_la_mise_a_jour_lisent_la_meme_ligne(self):
        """La 2e ligne porte l'onduleur désigné : la carte montre l'autre modèle vendu à côté (lot 74), la mise à jour
        le garde et le dit. Aucune ne le porte : la mise à jour demande, et la carte montre le même article."""
        devis = self._generer(self.RESEAU_5)
        self._changer(devis, self.RESEAU_5, produit=self._produit('Onduleur réseau Growatt 8kW Monophasé', '16000'))
        voulu = self._produit(self.RESEAU_5)
        seconde = LigneDevis.objects.create(devis=devis, produit=voulu, designation=voulu.nom, quantite=Decimal('1'),
                                            prix_unitaire=voulu.prix_vente, ordre=99)
        a_cote, = self._vus()['ecarts']
        self.assertEqual(a_cote['devis']['designation'],
                         f'1 × {self.RESEAU_5} + 1 × Onduleur réseau Growatt 8kW Monophasé')
        dits = self._mettre_a_jour()['avertissements']
        self.assertTrue(any('Le devis vend aussi « Onduleur réseau Growatt 8kW Monophasé »' in dit for dit in dits),
                        dits)
        self.assertEqual(devis.lignes.filter(designation__startswith='Onduleur').count(), 2)
        troisieme = self._produit('Onduleur réseau Growatt 6kW Monophasé', '15000')
        LigneDevis.objects.filter(pk=seconde.pk).update(produit=troisieme, designation=troisieme.nom)
        demande, = self._mettre_a_jour(attendu=409)['ecarts']
        montre, = self._vus()['ecarts']
        self.assertEqual(montre['devis']['designation'], demande['devis']['designation'])

    def test_devis_a_deux_options_la_carte_montre_l_hybride_que_la_mise_a_jour_nomme(self):
        devis = self._generer(self.HYBRIDE_5, 'les_deux')
        huit = self._produit('Onduleur hybride Deye 8kW Monophasé', '26000')
        self._changer(devis, self.HYBRIDE_5, produit=huit)
        demande, = self._mettre_a_jour(attendu=409)['ecarts']
        montre, = self._vus()['ecarts']
        self.assertEqual((montre['devis']['designation'], demande['devis']['designation']), (huit.nom, huit.nom))
        self._garder('devis')
        self._plus_rien_a_choisir()

    def test_quantite_saisie_le_calepinage_choisi_pose_la_sienne(self):
        devis = self._generer(self.RESEAU_5)
        pk = self._changer(devis, self.RESEAU_5, quantite=Decimal('2'), quantite_manuelle=True)
        ecart, = self._vus()['ecarts']
        self.assertEqual((ecart['devis']['quantite'], ecart['calepinage']['quantite']), (2, 1))
        self._garder('calepinage')
        self._mettre_a_jour()
        self.assertEqual(LigneDevis.objects.get(pk=pk).quantite, 1)
        self._plus_rien_a_choisir()

    def test_devis_sans_onduleur_le_calepinage_choisi_l_ajoute_et_le_dit(self):
        """L'onduleur a été retiré du devis : le choix le remet, au prix du catalogue ; avant, 200 sans effet."""
        for nom, scenario in ((self.RESEAU_5, 'reseau'), (self.RESEAU_5, 'les_deux'), (self.HYBRIDE_5, 'les_deux')):
            with self.subTest(nom=nom, scenario=scenario):
                devis = self._generer(nom, scenario)
                voulu = self._produit(nom)
                avant = devis.lignes.get(produit=voulu)
                devis.lignes.filter(produit=voulu).delete()
                self.assertEqual(len(self._vus()['ecarts']), 1)
                self._garder('calepinage')
                dits = self._mettre_a_jour()['avertissements']
                ligne = devis.lignes.get(produit=voulu)
                self.assertEqual((ligne.quantite, ligne.prix_unitaire, ligne.remise, ligne.variante),
                                 (1, voulu.prix_vente, Decimal('0'), avant.variante))
                self.assertIn(f'Le devis n’avait plus d’onduleur : « {voulu.nom} », que vous avez choisi, y est '
                              'ajouté au prix du catalogue.', dits)
                self._plus_rien_a_choisir()
