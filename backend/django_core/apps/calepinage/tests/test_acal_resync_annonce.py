"""ACAL38 (D-ACAL-1, C-ACAL-109) — « Resynchroniser le devis » depuis le module
annonce ENFIN ``layout_finalise``, UNE fois, sans rien réécrire du calepinage.

Catalogue tarifé réel, HTTP réel ; l'abonné crm (note au chatter du lead) est
le VRAI récepteur ; seul un compteur d'émissions est branché sur le signal.

Run :
    python manage.py test apps.calepinage.tests.test_acal_resync_annonce -v2
"""
import copy
from decimal import Decimal
from unittest import mock

from django.test import SimpleTestCase

from core import events

from apps.calepinage.models import Calepinage, CalepinageVersion
from apps.calepinage.services.layout import enregistrer_layout

from .test_api_liste import BaseApiCalepinage, url_detail

TOIT = {
    'areas': [{'vertices': [[0, 0], [10, 0], [10, 6], [0, 6]],
               'obstacles': [], 'roofType': 'flat', 'pitch': 10,
               'azimuth': 180}],
    'scenario': 'reseau',
    'result': {'panels': 12, 'kwc': 6.6, 'annualKwh': 10800, 'savings': 9200},
}


def _materiel(apercu):
    """Les écarts de MATÉRIEL de l'aperçu (round 4 : le toit plat de ``TOIT`` sans tables y ajoute
    aussi la phrase des 20° supposés, champ ``geometry.tiltDeg``, la même qu'à la génération)."""
    return [e for e in apercu['ecarts'] if e['champ'] != 'geometry.tiltDeg']


class ResyncAnnonceTest(BaseApiCalepinage):
    def setUp(self):
        super().setUp()
        from apps.ventes.tests.test_from_layout_endpoint import seed_catalogue
        seed_catalogue(self.company)
        # ACAL922 — lead DIMENSIONNÉ : « Générer » ne pose pas la question.
        self.lead.taille_souhaitee_kwc = Decimal('5')
        self.lead.save(update_fields=['taille_souhaitee_kwc'])
        from .test_acal_cible_lead import ranger_conception

        # ACAL2091 (D-ACAL-277) — taille décidée : la conception du lead est terminée et rangée.
        ranger_conception(lead=self.lead, nb=9)
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='ACAL38')
        enregistrer_layout(self.calepinage, copy.deepcopy(TOIT),
                           user=self.user)
        self.base = url_detail(self.calepinage.pk)
        reponse = self.api.post(f'{self.base}generer-devis/', {},
                                format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.emissions = []

        def compter(sender, devis=None, **kwargs):
            self.emissions.append(getattr(devis, 'pk', None))
        self._compteur = compter
        events.layout_finalise.connect(compter, weak=False,
                                       dispatch_uid='acal38_compteur')

    def tearDown(self):
        events.layout_finalise.disconnect(dispatch_uid='acal38_compteur')
        super().tearDown()

    def test_resync_module_emet_layout_finalise_une_fois_sans_version(self):
        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = 14
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        self.calepinage.refresh_from_db()
        document_avant = copy.deepcopy(self.calepinage.roof_layout)
        versions_avant = CalepinageVersion.objects.filter(
            calepinage=self.calepinage).count()

        reponse = self.api.post(f'{self.base}sync-devis/', {}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)

        self.assertEqual(len(self.emissions), 1)
        self.assertEqual(self.emissions[0], self.calepinage.devis_id)
        self.calepinage.refresh_from_db()
        # Aucune version déposée par la resynchro, aucun document réécrit.
        self.assertEqual(CalepinageVersion.objects.filter(
            calepinage=self.calepinage).count(), versions_avant)
        self.assertEqual(self.calepinage.roof_layout, document_avant)
        self.assertNotIn('_pans_geometry', self.calepinage.roof_layout)

    # ── ACAL1320 (D-ACAL-73 = corriger_dire) — l'aperçu de « Resynchroniser le devis » ──
    def _etat_ecrit(self):
        """Tout ce qu'une resynchronisation écrirait : le devis (toutes ses colonnes : statut,
        empreinte, échéancier, cache PDF, clauses, ``updated_at``), ses lignes, son journal, ses
        instantanés, ses liens de partage, le chatter du lead et le calepinage."""
        from apps.crm.models import LeadActivity
        from apps.ventes.models import ConfigurationDevisSnapshot, Devis, DevisActivity, LigneDevis, ShareLink

        pk = Calepinage.objects.get(pk=self.calepinage.pk).devis_id
        return {
            'devis': list(Devis.objects.filter(pk=pk).values()),
            'lignes': list(LigneDevis.objects.filter(devis_id=pk).order_by('pk').values()),
            'journal': list(DevisActivity.objects.filter(devis_id=pk).order_by('pk').values_list('pk', flat=True)),
            'instantanes': ConfigurationDevisSnapshot.objects.filter(devis_id=pk).count(),
            'liens': list(ShareLink.objects.filter(devis_id=pk).order_by('pk').values()),
            'chatter': LeadActivity.objects.filter(lead_id=self.lead.pk).count(),
            'calepinage': list(Calepinage.objects.filter(pk=self.calepinage.pk).values()),
        }

    def _apercu_resync(self, client=None, **params):
        reponse = (client or self.api).get(f'{self.base}apercu-resync/', params)
        return reponse

    def test_acal1320_apercu_dit_ce_qui_change_et_n_ecrit_rien(self):
        """Devis ENVOYÉ, pose 12 → 14 panneaux : l'aperçu dit la ligne de panneaux qui change, les
        totaux avant → après et que le devis reçu par le client sera corrigé ; RIEN n'est écrit
        (devis, lignes, journal, note, instantané, liens, chatter, calepinage, annonce, rappels
        ``on_commit``). Puis la resynchronisation réelle écrit EXACTEMENT ce que l'aperçu annonçait."""
        import json
        import pathlib

        from apps.ventes.models import Devis

        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = 14
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        self.calepinage.refresh_from_db()
        Devis.objects.filter(pk=self.calepinage.devis_id).update(statut='envoye')
        from apps.calepinage.services.devis_resync_apercu import apercu_resynchronisation

        avant = self._etat_ecrit()
        reponse = self._apercu_resync()
        self.assertEqual(reponse.status_code, 200, reponse.data)
        with self.captureOnCommitCallbacks(execute=False) as rappels:  # le service seul, hors requête HTTP
            direct = apercu_resynchronisation(Calepinage.objects.get(pk=self.calepinage.pk), user=self.user)
        self.assertEqual(rappels, [])  # ceux du geste joué sont abandonnés avec son point de sauvegarde
        self.assertEqual(direct, reponse.data)
        self.assertEqual(self.emissions, [])
        self.assertEqual(self._etat_ecrit(), avant)
        contrat = json.loads((pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
                              / 'calepinage_apercu_resync.json').read_text(encoding='utf-8'))
        self.assertEqual(set(reponse.data), set(contrat['exemple']))
        apercu = reponse.data
        self.assertEqual((apercu['inchange'], apercu['statut']), (False, 'envoye'))
        self.assertNotIn('corrige_apres_envoi', apercu)  # lot 69 : plus de « corrigé sur place »
        annonce = apercu['version_creee']  # lot 69 : le devis envoyé ne change pas, la version 2 est annoncée
        self.assertEqual((annonce['version'], annonce['remplace']),
                         (2, {'id': self.calepinage.devis_id, 'reference': apercu['reference']}))
        self.assertIn('la mise à jour créera la version 2', annonce['message'])
        panneaux = [c for c in apercu['changements'] if c['designation_apres'].startswith('Panneau')]
        self.assertEqual([c['quantite_apres'] for c in panneaux], ['14.00'], apercu)  # la pose : 14 panneaux
        self.assertNotEqual(panneaux[0]['quantite_avant'], '14.00')
        self.assertEqual(set(panneaux[0]), set(contrat['exemple']['changements'][0]))
        self.assertNotEqual(apercu['totaux']['avant']['ttc'], apercu['totaux']['apres']['ttc'])

        reel = self.api.post(f'{self.base}sync-devis/', {'apercu_confirme': True, 'jeton_apercu': apercu['jeton']},
                             format='json')  # la carte confirmée renvoie le jeton de son aperçu
        self.assertEqual(reel.status_code, 200, reel.data)
        v1 = Devis.objects.get(pk=annonce['remplace']['id'])
        v2 = Devis.objects.get(pk=reel.data['version_creee']['id'])
        self.assertEqual(reel.data['version_creee']['version'], annonce['version'])  # annoncée = créée
        self.assertEqual(str(v2.total_ttc.quantize(Decimal('0.01'))), apercu['totaux']['apres']['ttc'])
        self.assertEqual(str(v1.total_ttc.quantize(Decimal('0.01'))), apercu['totaux']['avant']['ttc'])
        self.assertEqual(reel.data['avertissements'], apercu['avertissements'])
        self.assertEqual(v1.statut, 'envoye')  # le devis envoyé ne change pas, statut lu jamais écrit (règle #4)
        self.assertFalse(v1.activites.filter(field='correction_apres_envoi').exists())
        from apps.ventes.domain.apercu_etude import chiffres_du_devis
        self.assertEqual(apercu['etude']['apres'], chiffres_du_devis(v2))  # P98-04 : annoncé = écrit

    def test_p98_04_l_apercu_montre_production_economies_et_retour_avant_apres(self):
        """Brouillon, pose 12 → 14 panneaux : l'aperçu sert la production, les économies et le retour avant →
        après, la mise à jour écrit exactement ceux-là ; sans simulation à jour, il dit « à confirmer ». Rejoué
        ensuite, rien ne change : les deux côtés sont égaux et rien n'est à confirmer."""
        import json
        import pathlib

        from apps.ventes.domain.apercu_etude import MESSAGE_A_CONFIRMER, chiffres_du_devis
        from apps.ventes.models import Devis

        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = 14
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        self.calepinage.refresh_from_db()
        depart, avant = chiffres_du_devis(Devis.objects.get(pk=self.calepinage.devis_id)), self._etat_ecrit()
        apercu = self._apercu_resync().data
        self.assertEqual(self._etat_ecrit(), avant)
        etude = apercu['etude']
        contrat = json.loads((pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
                              / 'calepinage_apercu_resync.json').read_text(encoding='utf-8'))['exemple']['etude']
        self.assertEqual(set(etude), set(contrat))
        self.assertEqual((etude['a_confirmer'], etude['message']), (True, MESSAGE_A_CONFIRMER))
        self.assertEqual(contrat['message'], MESSAGE_A_CONFIRMER)
        self.assertEqual(etude['avant'], depart)
        option = next(cle for cle in ('sans', 'avec') if etude['avant'][cle])
        self.assertEqual(set(etude['apres'][option]), set(contrat['avant']['sans']))
        self.assertGreater(etude['apres'][option]['production_kwh'], etude['avant'][option]['production_kwh'])
        self.assertGreater(etude['apres'][option]['economies_annuelles'], 0)

        reel = self.api.post(f'{self.base}sync-devis/', {'apercu_confirme': True, 'jeton_apercu': apercu['jeton']},
                             format='json')
        self.assertEqual(reel.status_code, 200, reel.data)
        ecrit = chiffres_du_devis(Devis.objects.get(pk=self.calepinage.devis_id))
        self.assertEqual(ecrit, etude['apres'])
        rejoue = self._apercu_resync().data
        self.assertTrue(rejoue['inchange'], rejoue)
        self.assertEqual(rejoue['etude'], {'avant': ecrit, 'apres': ecrit, 'a_confirmer': False, 'message': None})

    def _commercial_sur_devis_envoye(self, panneaux=14):
        """Un compte au rôle Commercial (permissions du registre) qui voit le lead, et le devis lié
        ENVOYÉ avec un toit changé : l'aperçu annonce la version 2. Rend (client API, pk de la V1, aperçu)."""
        from django.contrib.auth import get_user_model

        from apps.roles.models import Role
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS
        from apps.ventes.models import Devis
        from apps.visites.models import VisiteTerrain

        role = Role.objects.create(company=self.company, nom='A8 Commercial', permissions=list(COMMERCIAL_PERMISSIONS))
        compte = get_user_model().objects.create_user(username='a8-commercial', password='x',
                                                      company=self.company, role=role)
        VisiteTerrain.objects.create(company=self.company, lead=self.lead, commercial=compte)  # portée du lead
        api = self._client(compte)
        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = panneaux
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        self.calepinage.refresh_from_db()
        v1 = self.calepinage.devis_id
        Devis.objects.filter(pk=v1).update(statut='envoye')
        lu = self._apercu_resync(api)
        self.assertEqual(lu.status_code, 200, lu.data)
        self.assertEqual(lu.data['version_creee']['version'], 2, lu.data)
        return api, v1, lu.data

    def test_a8_commercial_cree_la_version_2_calepinage_occupe_refuse_en_clair(self):
        """Lot 69, A8 — compte Commercial, devis envoyé : « Créer la version 2 » rendait un 500 (interblocage
        entre la révision, qui verrouillait la V1 puis ré-écrivait le calepinage, et une écriture de
        conception en arrière-plan qui tenait le calepinage). Le calepinage est pris AVANT la V1 : occupé ⇒
        409 ``calepinage_occupe`` qui dit quoi faire, rien n'est écrit ; libre ⇒ la V2 est créée pour le
        Commercial comme pour l'administrateur. Mutant « sans le verrou d'abord » ⇒ le 409 disparaît ⇒ rouge."""
        from apps.ventes.models import Devis

        api, v1, apercu = self._commercial_sur_devis_envoye()
        corps = {'apercu_confirme': True, 'jeton_apercu': apercu['jeton']}
        nombre = Devis.objects.filter(company=self.company).count()
        with mock.patch('apps.calepinage.services.liens.verrouiller_calepinage_du_devis', return_value=False):
            occupe = api.post(f'{self.base}sync-devis/', corps, format='json')
        self.assertEqual(occupe.status_code, 409, occupe.data)
        self.assertEqual(occupe.data['code'], 'calepinage_occupe')
        self.assertIn('Réessayez dans un instant', occupe.data['detail'])
        self.assertEqual(Devis.objects.filter(company=self.company).count(), nombre)  # aucune version créée
        lu_v1 = Devis.objects.get(pk=v1)
        self.assertEqual((lu_v1.statut, lu_v1.is_active, lu_v1.superseded_by_id), ('envoye', True, None))
        self.assertEqual(Calepinage.objects.get(pk=self.calepinage.pk).devis_id, v1)

        cree = api.post(f'{self.base}sync-devis/', corps, format='json')
        self.assertEqual(cree.status_code, 200, cree.data)
        self.assertEqual(cree.data['version_creee']['version'], 2, cree.data)
        v2 = cree.data['version_creee']['id']
        self.assertEqual(Devis.objects.get(pk=v1).superseded_by_id, v2)
        self.assertEqual(Devis.objects.get(pk=v1).statut, 'envoye')  # le devis envoyé ne change pas
        self.assertEqual(Calepinage.objects.get(pk=self.calepinage.pk).devis_id, v2)

    def test_a3_second_envoi_du_meme_jeton_ne_cree_jamais_une_version_3(self):
        """Lot 69, A3 — la réponse de « Créer la version 2 » n'est pas revenue (délai dépassé) et l'écran renvoie la
        MÊME confirmation (même jeton d'aperçu) : la V2 existe déjà, le second envoi ne crée JAMAIS une version 3
        (refus « aperçu périmé » ou rien à changer) ; la V2 reste la version courante. Mutant « le jeton n'est pas
        lié à l'état du devis » ⇒ la V2 serait révisée en V3 ⇒ rouge."""
        from apps.ventes.models import Devis

        api, v1, apercu = self._commercial_sur_devis_envoye()
        corps = {'apercu_confirme': True, 'jeton_apercu': apercu['jeton']}
        nombre = Devis.objects.filter(company=self.company).count()
        premier = api.post(f'{self.base}sync-devis/', corps, format='json')
        self.assertEqual(premier.status_code, 200, premier.data)
        v2 = premier.data['version_creee']['id']

        second = api.post(f'{self.base}sync-devis/', corps, format='json')
        self.assertIn(second.status_code, (200, 409), second.data)
        self.assertIsNone((second.data or {}).get('version_creee'), second.data)
        self.assertEqual(Devis.objects.filter(company=self.company).count(), nombre + 1)  # V1 + V2, jamais V3
        self.assertIsNone(Devis.objects.get(pk=v2).superseded_by_id)
        self.assertEqual(Devis.objects.get(pk=v1).superseded_by_id, v2)
        self.assertEqual(Calepinage.objects.get(pk=self.calepinage.pk).devis_id, v2)

    def test_version2_fin_apercu_relu_apres_creation_sert_l_id_de_la_version_2(self):
        """Lot 69 (version2-fin) — « Mettre à jour le devis » est resté sans réponse mais la version 2 a été
        créée : l'écran relit l'aperçu, qui sert l'identifiant du devis qu'il lit (``devis_id``). Avant : celui
        de la V1 envoyée ; après : celui de la V2 (brouillon, autre référence), pour que l'écran en montre la
        référence et le lien. Mutant « devis_id absent ou toujours celui de la V1 » ⇒ rouge."""
        from apps.ventes.models import Devis

        api, v1, apercu = self._commercial_sur_devis_envoye()
        self.assertEqual(self._apercu_resync().data['devis_id'], v1)  # lu par un lecteur des devis
        cree = api.post(f'{self.base}sync-devis/', {'apercu_confirme': True, 'jeton_apercu': apercu['jeton']},
                        format='json')
        self.assertEqual(cree.status_code, 200, cree.data)
        v2 = cree.data['version_creee']['id']
        relu = self._apercu_resync()
        self.assertEqual(relu.status_code, 200, relu.data)
        self.assertEqual(relu.data['devis_id'], v2)
        self.assertEqual(relu.data['statut'], 'brouillon')
        self.assertEqual(relu.data['reference'], Devis.objects.get(pk=v2).reference)
        self.assertNotEqual(relu.data['reference'], apercu['reference'])

    def test_version2_duree_etudes_de_la_v2_calculees_une_fois_forcees(self):
        """Lot 69 (version2-duree) — « Créer la version 2 » prenait deux minutes : la même requête calculait les
        études de la V2 deux fois (dans la resynchro, puis de nouveau, forcées, au commit de la révision), chacune
        avec l'étude horaire et le plan PVGIS. Désormais UN calcul, forcé, dans la transaction de la création.
        Mêmes chiffres : un calcul forcé rejoué sur la V2 écrite (l'ancien calcul du commit) ne change rien.
        Mutant « le commit recalcule encore » ou « calcul non forcé » ⇒ rouge."""
        from apps.ventes.domain import etudes
        from apps.ventes.models import Devis

        api, v1, apercu = self._commercial_sur_devis_envoye()
        vrai = etudes._quatre_etudes
        appels = []

        def espion(devis, force, *args, **kwargs):
            appels.append((devis.pk, force))
            return vrai(devis, force, *args, **kwargs)

        with mock.patch.object(etudes, '_quatre_etudes', side_effect=espion), \
                self.captureOnCommitCallbacks(execute=True):
            cree = api.post(f'{self.base}sync-devis/', {'apercu_confirme': True, 'jeton_apercu': apercu['jeton']},
                            format='json')
        self.assertEqual(cree.status_code, 200, cree.data)
        v2 = cree.data['version_creee']['id']
        self.assertEqual([appel for appel in appels if appel[0] == v2], [(v2, True)])
        ecrit = Devis.objects.get(pk=v2)
        avant = copy.deepcopy(ecrit.etude_params)
        etudes.rafraichir_etudes_du_devis(ecrit, force=True)
        self.assertEqual(Devis.objects.get(pk=v2).etude_params, avant)

    def test_acal1320_rien_a_changer_ne_dit_rien_et_n_ecrit_rien(self):
        avant = self._etat_ecrit()
        reponse = self._apercu_resync()
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertTrue(reponse.data['inchange'], reponse.data)
        self.assertEqual((reponse.data['ajouts'], reponse.data['retraits'], reponse.data['changements']), ([], [], []))
        self.assertIsNone(reponse.data['version_creee'])
        self.assertNotIn('corrige_apres_envoi', reponse.data)
        self.assertEqual(self._etat_ecrit(), avant)

    def test_lot69_apercu_annonce_le_verdict_electrique_bloquant_avant_le_clic(self):
        """La confirmation serait refusée (verdict bloquant) : l'aperçu le dit, sans rien écrire ; sinon ``None``."""
        import json
        import pathlib

        from apps.calepinage.services.electrique import PublicationBloquee

        self.assertIsNone(self._apercu_resync().data['refus_confirmation'])
        avant = self._etat_ecrit()
        refus = PublicationBloquee('bloquant', bloquants=[{
            'code': 'TERRE_JUSTIFICATION_MANQUANTE', 'libelle': "La continuité de la terre n'est pas justifiée.",
            'detail': 'Cochez la justification de la continuité de la terre.',
            'cible': {'etape': 'electrique', 'onglet': 'decisions-electriques',
                      'champ': 'acal154-champ-justification_continuite'}}])
        with mock.patch('apps.calepinage.services.electrique.garde_publication', side_effect=refus):
            reponse = self._apercu_resync()
        self.assertEqual(reponse.status_code, 200, reponse.data)
        annonce = reponse.data['refus_confirmation']
        self.assertEqual(annonce['code'], 'verdict_electrique_bloquant')
        self.assertIn('bloquant', annonce['detail'])
        self.assertEqual(len(annonce['bloquants']), 1)
        self.assertTrue(annonce['derogation_possible'])
        self.assertEqual(self._etat_ecrit(), avant)
        contrat = json.loads((pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
                              / 'calepinage_apercu_resync.json').read_text(encoding='utf-8'))
        exemple = contrat['exemple_verdict_bloquant']['refus_confirmation']
        self.assertEqual(set(annonce), set(exemple))
        # La forme des bloquants servis (objets, jamais des chaînes) : comparée en profondeur à l'exemple.
        self.assertEqual(annonce['bloquants'], exemple['bloquants'])

    def test_lot69_calcul_du_verdict_en_echec_l_apercu_reste_servi_cle_a_null_et_journalisee(self):
        """Le calcul du verdict lève : l'aperçu reste servi (200), ``refus_confirmation`` vaut ``None`` (le POST garde
        sa porte) et l'échec est journalisé, jamais avalé. Mutant « l'exception remonte » ou « except muet » ⇒ rouge."""
        garde = 'apps.calepinage.services.devis._garde_electrique'
        with mock.patch(garde, side_effect=RuntimeError('verdict illisible')), \
                self.assertLogs('apps.calepinage.services.devis_resync_apercu', level='ERROR') as journal:
            reponse = self._apercu_resync()
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertIn('refus_confirmation', reponse.data)
        self.assertIsNone(reponse.data['refus_confirmation'])
        self.assertIn('verdict illisible', '\n'.join(journal.output))

    def test_acal1320_devis_accepte_refuse_comme_la_resynchro_sans_rien_ouvrir(self):
        """Un devis ACCEPTÉ : l'aperçu rend le MÊME 409 que la resynchronisation (``revision_possible``)
        — la règle de modifiabilité n'est pas élargie ; rien n'est écrit. 404 hors société."""
        from apps.ventes.models import Devis

        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = 14
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        self.calepinage.refresh_from_db()
        Devis.objects.filter(pk=self.calepinage.devis_id).update(statut='accepte')
        avant = self._etat_ecrit()
        apercu = self._apercu_resync()
        reel = self.api.post(f'{self.base}sync-devis/', {}, format='json')
        self.assertEqual((apercu.status_code, reel.status_code), (409, 409), apercu.data)
        self.assertEqual(apercu.data, reel.data)
        self.assertTrue(apercu.data['revision_possible'])
        self.assertEqual(self._etat_ecrit()['lignes'], avant['lignes'])
        etranger = Calepinage.objects.create(company=self.autre, lead_id=self.lead.pk, titre='Autre')
        self.assertEqual(self.api.get(f'{url_detail(etranger.pk)}apercu-resync/').status_code, 404)

    def test_passe_outre_apercu_joue_sans_trace_puis_confirmation_tracee(self):
        """Passe-outre du directeur (vague 2) et aperçu d'un devis ACCEPTÉ. Sans en-tête : le 409 de l'équipe,
        marqué pour le seul Directeur (le MÊME corps que ``sync-devis``). En-tête + autre rôle : inchangé.
        En-tête + Directeur : l'aperçu se joue, RIEN n'est écrit et AUCUNE ligne au journal (une lecture ne se
        trace pas). La confirmation (``sync-devis``, jeton de l'aperçu) garde le trio : sans en-tête 409 marqué,
        avec l'en-tête elle écrit ce que l'aperçu annonçait, le devis reste accepté, UNE ligne au journal."""
        from apps.ventes.models import Devis
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            ENTETE_PASSE_OUTRE, lignes_passe_outre, make_administrateur)

        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = 14
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        self.calepinage.refresh_from_db()
        pk = self.calepinage.devis_id
        Devis.objects.filter(pk=pk).update(statut='accepte')
        avant = self._etat_ecrit()
        admin = self._client(make_administrateur(self.company, 'apercu_po_admin'))

        sans = self._apercu_resync()
        self.assertEqual(sans.status_code, 409, sans.data)
        self.assertEqual(sans.data['passe_outre'], 'directeur')
        self.assertIn('reste accepté', sans.data['passe_outre_effet'])
        for entetes in ({}, ENTETE_PASSE_OUTRE):
            with self.subTest(administrateur=True, entetes=entetes):
                refus = admin.get(f'{self.base}apercu-resync/', **entetes)
                self.assertEqual(refus.status_code, 409, refus.data)
                self.assertNotIn('passe_outre', refus.data)
                self.assertEqual(refus.data['detail'], sans.data['detail'])

        apercu = self.api.get(f'{self.base}apercu-resync/', **ENTETE_PASSE_OUTRE)
        self.assertEqual(apercu.status_code, 200, apercu.data)
        self.assertEqual((apercu.data['inchange'], apercu.data['statut']), (False, 'accepte'))
        panneaux = [c for c in apercu.data['changements'] if c['designation_apres'].startswith('Panneau')]
        self.assertEqual([c['quantite_apres'] for c in panneaux], ['14.00'], apercu.data)
        self.assertEqual(self._etat_ecrit(), avant)  # rien d'écrit : ni devis, ni lignes, ni fil du devis
        self.assertFalse(lignes_passe_outre(pk).exists())  # … ni ligne au journal
        self.assertEqual(self.emissions, [])

        corps = {'apercu_confirme': True, 'jeton_apercu': apercu.data['jeton']}
        refus = self.api.post(f'{self.base}sync-devis/', corps, format='json')
        self.assertEqual(refus.status_code, 409, refus.data)
        self.assertEqual(refus.data['passe_outre'], 'directeur')
        self.assertEqual(self._etat_ecrit()['lignes'], avant['lignes'])
        self.assertFalse(lignes_passe_outre(pk).exists())
        reel = self.api.post(f'{self.base}sync-devis/', corps, format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(reel.status_code, 200, reel.data)
        devis = Devis.objects.get(pk=pk)
        self.assertEqual(devis.statut, 'accepte')
        self.assertEqual(str(devis.total_ttc.quantize(Decimal('0.01'))), apercu.data['totaux']['apres']['ttc'])
        self.assertEqual(lignes_passe_outre(pk).count(), 1)

    def test_acal1320_sans_lecture_des_devis_ni_reference_ni_montant(self):
        """D-ACAL-106 — un compte qui gère le calepinage sans lire les devis : mêmes clés, aucune
        référence, aucun montant, aucun total ; la désignation et la quantité restent."""
        import json

        from django.contrib.auth import get_user_model

        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        from apps.ventes.models import Devis

        role = Role.objects.create(company=self.company, nom='A1320 sans devis',
                                   permissions=list(TECHNICIEN_PERMISSIONS) + ['calepinage_gerer'])
        compte = get_user_model().objects.create_user(username='a1320', password='x', company=self.company, role=role)
        from apps.visites.models import VisiteTerrain

        VisiteTerrain.objects.create(company=self.company, lead=self.lead, commercial=compte)  # portée du lead
        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = 14
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        self.calepinage.refresh_from_db()
        reference = Devis.objects.get(pk=self.calepinage.devis_id).reference
        lecteur = self._apercu_resync()
        cache = self._apercu_resync(self._client(compte))
        self.assertEqual((lecteur.status_code, cache.status_code), (200, 200), cache.data)
        self.assertEqual(set(cache.data), set(lecteur.data))
        self.assertIsNone(cache.data['totaux'])
        self.assertNotIn(reference, json.dumps(cache.data, default=str))
        for ligne in cache.data['changements']:
            self.assertIsNone(ligne['total_ht_apres'])
            self.assertIsNone(ligne['prix_unitaire_avant'])
        self.assertEqual([c['quantite_apres'] for c in cache.data['changements']],
                         [c['quantite_apres'] for c in lecteur.data['changements']])

    def test_revue_sans_lecture_des_devis_aucun_montant_dans_les_avertissements(self):
        """Revue du 26/11 (D-ACAL-106/165) — la phrase du forfait au prix saisi (« barème du stock : …
        MAD HT », ``lignes.avertissement_forfait_verrouille``) n'arrive JAMAIS avec son montant à un compte
        qui gère le calepinage sans lire les devis : ni par l'aperçu, ni par la réponse de ``sync-devis`` ;
        le lecteur des devis la reçoit entière. La phrase vient de la VRAIE fonction de ventes."""
        from unittest import mock

        from django.contrib.auth import get_user_model

        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        from apps.ventes.domain.lignes import avertissement_forfait_verrouille
        from apps.visites.models import VisiteTerrain

        role = Role.objects.create(company=self.company, nom='Revue sans devis',
                                   permissions=list(TECHNICIEN_PERMISSIONS) + ['calepinage_gerer'])
        compte = get_user_model().objects.create_user(username='revue-165', password='x', company=self.company,
                                                      role=role)
        VisiteTerrain.objects.create(company=self.company, lead=self.lead, commercial=compte)
        phrase = avertissement_forfait_verrouille('Pose', 14, '4 200,00')
        reel = {'inchange': False, 'panneaux': 14, 'kwc': 7.7, 'scenario': 'reseau', 'batterie': False,
                'lignes_modifiees': 1, 'lignes_ajoutees': 0, 'avertissements': [phrase]}
        apercu = {'inchange': False, 'statut': 'brouillon', 'reference': 'DEV-X', 'corrige_apres_envoi': False,
                  'ajouts': [], 'retraits': [], 'changements': [], 'totaux': None, 'avertissements': [phrase],
                  'panneaux': 14, 'kwc': 7.7, 'scenario': 'reseau', 'batterie': False}
        technicien = self._client(compte)
        with mock.patch('apps.calepinage.views.calepinages.resynchroniser_devis', return_value=dict(reel)), \
                mock.patch('apps.ventes.services.apercu_de_resynchronisation', return_value=dict(apercu)):
            for client, attendu in ((technicien, False), (self.api, True)):
                for reponse in (client.post(f'{self.base}sync-devis/', {}, format='json'),
                                client.get(f'{self.base}apercu-resync/')):
                    self.assertEqual(reponse.status_code, 200, reponse.data)
                    texte = ' '.join(reponse.data['avertissements'])
                    self.assertEqual(('4 200,00 MAD HT' in texte), attendu, texte)
                    self.assertIn('« Pose » : prix saisi à la main', texte)

    # ── Lane E6e, item 3 (T4-X5-010) — le devis né de l'atelier et l'onduleur désigné ──
    def _designer(self, nom, **saisie):
        from apps.calepinage.services.electrique import CLE_ENTREE
        from apps.stock.models import Produit

        produit = Produit.objects.get(company=self.company, nom=nom)
        self.calepinage.refresh_from_db()
        resultat = dict(self.calepinage.resultat or {},
                        **{CLE_ENTREE: {'onduleur_produit': produit.pk, **saisie}})
        Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat=resultat)
        self.calepinage.refresh_from_db()
        return produit

    def test_e6e_devis_genere_porte_l_onduleur_du_scenario_pas_le_designe(self):
        """ÉTABLIT ce que fait « Générer le devis » d'un onduleur HYBRIDE désigné sur une pose
        « réseau » : le devis chiffre l'onduleur RÉSEAU du catalogue. Le fondateur n'a pas
        tranché la règle : ce test fige le constat, il ne l'invente pas."""
        from apps.ventes.models import Devis

        Devis.objects.filter(pk=self.calepinage.devis_id).update(is_active=False)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=None)
        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = 10  # une autre pose : aucun brouillon à la même empreinte
        self.calepinage.refresh_from_db()
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        self._designer('Onduleur hybride Deye 5kW Monophasé')
        reponse = self.api.post(f'{self.base}generer-devis/', {'creer_autre_devis': True}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        devis = Devis.objects.get(pk=Calepinage.objects.get(pk=self.calepinage.pk).devis_id)
        onduleurs = [li.designation for li in devis.lignes.all() if 'nduleur' in li.designation]
        self.assertEqual(onduleurs, ['Onduleur réseau Huawei 5kW Monophasé'], onduleurs)

    def test_e9_apercu_avant_generer_dit_le_materiel_porte_et_l_ecart(self):
        """Lane E9 (T4-X5-010) — AVANT « Générer le devis », ``apercu-devis/`` dit le module et
        l'onduleur que le devis portera (dry-run de LA composition : RIEN d'écrit) et, l'onduleur
        hybride désigné à l'étape Électrique n'étant pas celui-là, UNE phrase qui le dit et pourquoi.
        Ce que l'aperçu annonce est exactement ce que la génération écrit ensuite. 404 hors société."""
        import json
        import pathlib

        from apps.ventes.models import Devis

        Devis.objects.filter(pk=self.calepinage.devis_id).update(is_active=False)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=None)
        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = 10
        self.calepinage.refresh_from_db()
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        self._designer('Onduleur hybride Deye 5kW Monophasé')
        devis_avant, resultat_avant = Devis.objects.count(), copy.deepcopy(self.calepinage.resultat)
        reponse = self.api.get(f'{self.base}apercu-devis/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        contrat = json.loads((pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
                              / 'calepinage_apercu_devis.json').read_text(encoding='utf-8'))
        self.assertEqual(set(reponse.data), set(contrat['exemple']))
        self.assertEqual(set(reponse.data['options'][0]), set(contrat['exemple']['options'][0]))
        self.assertEqual([o['onduleur'] for o in reponse.data['options']], ['Onduleur réseau Huawei 5kW Monophasé'])
        self.assertEqual([e['champ'] for e in _materiel(reponse.data)], ['onduleur_produit'])
        self.assertIn('« Onduleur hybride Deye 5kW Monophasé »', reponse.data['ecarts'][0]['message'])
        # D-ACAL-148 (relecture, point 4) — la phrase est celle de la décision (ici : aucun nombre
        # d'onduleurs accepté ni établi par un schéma sans fiche) ; l'onduleur porté est lu dans ``options``.
        self.assertIn('le devis garde l’onduleur de la conception du lead', reponse.data['ecarts'][0]['message'])
        self.assertIsNone(reponse.data['refus'])
        self.assertNotIn('prix', json.dumps(reponse.data))
        self.calepinage.refresh_from_db()
        self.assertEqual((Devis.objects.count(), self.calepinage.resultat), (devis_avant, resultat_avant))
        genere = self.api.post(f'{self.base}generer-devis/', {'creer_autre_devis': True}, format='json')
        self.assertEqual(genere.status_code, 201, genere.data)
        devis = Devis.objects.get(pk=Calepinage.objects.get(pk=self.calepinage.pk).devis_id)
        lignes = [li.designation for li in devis.lignes.all()]
        self.assertIn(reponse.data['options'][0]['onduleur'], lignes)
        self.assertIn(reponse.data['options'][0]['module'], lignes)
        etranger = Calepinage.objects.create(company=self.autre, lead_id=self.lead.pk, titre='Autre')
        self.assertEqual(self.api.get(f'{url_detail(etranger.pk)}apercu-devis/').status_code, 404)

    def test_r100_onduleur_apercu_dit_l_onduleur_de_la_conception_que_le_devis_ne_porte_pas(self):
        """R100-ONDULEUR — aucun onduleur saisi à l'étape Électrique, conception du lead complète (6 panneaux,
        un onduleur 3 kW), pose de 10 panneaux : l'étape Électrique et le schéma disent l'onduleur de la
        conception, le devis choisit le sien d'après la pose. ``apercu-devis/`` le DIT : les deux onduleurs,
        les deux comptes, le geste. Rien sans conception, rien quand les deux coïncident ; ce que le devis
        retient ne change pas (la génération porte l'onduleur annoncé par l'aperçu)."""
        from apps.stock.models import FicheTechnique, Produit
        from apps.ventes.models import Devis

        from .test_acal_cible_lead import ranger_conception

        def onduleur_avec_fiche(nom, kw):
            produit = Produit.objects.filter(company=self.company, nom=nom).first() or Produit.objects.create(
                company=self.company, nom=nom, sku=f'R100-{kw}-{self.company.pk}', prix_vente=Decimal('9000'),
                prix_achat=Decimal('1'), quantite_stock=5)
            FicheTechnique.objects.create(company=self.company, produit=produit, type_fiche='onduleur',
                                          ond_ac_kw=float(kw), ond_phases=1)
            return produit

        def apercu():
            reponse = self.api.get(f'{self.base}apercu-devis/')
            self.assertEqual(reponse.status_code, 200, reponse.data)
            return reponse.data

        self._nouvelle_pose(panneaux=10)
        petit = onduleur_avec_fiche('Onduleur réseau Essai 3kW Monophasé', 3)
        self.assertEqual(_materiel(apercu()), [])  # sans conception du lead : rien à dire
        ranger_conception(lead=self.lead, nb=6, onduleur={'produit': petit.pk, 'designation': petit.nom,
                                                          'quantite': 1})
        donnees = apercu()
        self.assertEqual([o['onduleur'] for o in donnees['options']], ['Onduleur réseau Huawei 5kW Monophasé'])
        ecarts = _materiel(donnees)
        self.assertEqual([e['champ'] for e in ecarts], ['onduleur_produit'], donnees)
        message = ecarts[0]['message']
        for attendu in ('« Onduleur réseau Essai 3kW Monophasé »', '« Onduleur réseau Huawei 5kW Monophasé »',
                        'la pose compte 10 panneaux, la conception en prévoyait 6',
                        'le devis choisit son onduleur d’après la pose.'):
            self.assertIn(attendu, message)
        # Lot 69 (onduleur-sol) : la conception d'un autre nombre de panneaux n'est jamais à imposer.
        self.assertNotIn('imposer celui de la conception', message)
        genere = self.api.post(f'{self.base}generer-devis/', {'creer_autre_devis': True, 'confirmer_taille': True},
                               format='json')
        self.assertEqual(genere.status_code, 201, genere.data)
        lignes = [li.designation for li in Devis.objects.get(pk=genere.data['devis']).lignes.all()]
        self.assertIn('Onduleur réseau Huawei 5kW Monophasé', lignes)
        self.assertNotIn(petit.nom, lignes)
        # Les deux coïncident : la conception range l'onduleur que le devis porte ⇒ aucune phrase.
        Devis.objects.filter(pk=genere.data['devis']).update(is_active=False)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=None)
        self._nouvelle_pose(panneaux=9)
        meme = onduleur_avec_fiche('Onduleur réseau Huawei 5kW Monophasé', 5)
        ranger_conception(lead=self.lead, nb=9, onduleur={'produit': meme.pk, 'designation': meme.nom,
                                                          'quantite': 1})
        donnees = apercu()
        self.assertEqual([o['onduleur'] for o in donnees['options']], [meme.nom])
        self.assertEqual(_materiel(donnees), [])

    def _nouvelle_pose(self, panneaux=10):
        """Le devis du setUp mis de côté et une AUTRE pose : « Générer » composerait un devis neuf."""
        from apps.ventes.models import Devis

        Devis.objects.filter(pk=self.calepinage.devis_id).update(is_active=False)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=None)
        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = panneaux
        self.calepinage.refresh_from_db()
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        self.calepinage.refresh_from_db()

    def test_e9b_apercu_a_blanc_ne_cree_aucun_reglage(self):
        """Lane E9b — l'aperçu est un calcul À BLANC : une société SANS ``CompanyProfile`` ni
        ``TariffSettings`` n'en gagne aucun (``reglages_lus_sans_creer``), aucune écriture parmi
        les requêtes de l'appel. Mutant « aperçu hors du contexte » ⇒ INSERT ⇒ rouge."""
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        from apps.calepinage.services.devis_apercu import apercu_materiel_du_devis
        from apps.parametres.models import CompanyProfile
        from apps.parametres.models_tariff import TariffSettings

        self._nouvelle_pose()
        CompanyProfile.objects.filter(company=self.company).delete()
        TariffSettings.objects.filter(company=self.company).delete()
        with CaptureQueriesContext(connection) as requetes:
            rendu = apercu_materiel_du_devis(self.calepinage)
        self.assertTrue(rendu['options'], rendu)
        ecritures = [q['sql'] for q in requetes.captured_queries
                     if q['sql'].lstrip().upper().startswith(('INSERT', 'UPDATE', 'DELETE'))]
        self.assertEqual(ecritures, [])
        self.assertFalse(CompanyProfile.objects.filter(company=self.company).exists())
        self.assertFalse(TariffSettings.objects.filter(company=self.company).exists())

    def test_p93_07_apercu_dit_la_batterie_demandee_et_non_proposee(self):
        """P93-07 — site commercial, fiche « Les deux options » : l'aperçu montre les deux options ; sans batterie
        au catalogue il dit pourquoi elle n'est pas proposée, AVANT « Générer ». Raccordement vide (aucun hybride
        choisi au hasard) ou triphasé sans hybride triphasé : ni batterie ni silence. Mutant « écart omis » :
        rouge."""
        from apps.stock.models import Produit

        self.lead.type_installation, self.lead.batterie_souhaitee = 'commercial', 'les_deux'
        self.lead.save(update_fields=['type_installation', 'batterie_souhaitee'])
        self._nouvelle_pose()

        def apercu():
            reponse = self.api.get(f'{self.base}apercu-devis/')
            self.assertEqual(reponse.status_code, 200, reponse.data)
            return reponse.data

        def dites(donnees):
            return [e['message'] for e in donnees['ecarts'] if e['champ'] == 'batterie_souhaitee']

        for raccordement, raison in (('', 'raccordement non renseigné sur la fiche'),
                                     ('triphase', 'aucun onduleur hybride triphasé au catalogue')):
            with self.subTest(raccordement=raccordement):  # catalogue monophasé seul
                self.lead.raccordement = raccordement
                self.lead.save(update_fields=['raccordement'])
                donnees = apercu()
                self.assertNotIn('avec', [o['option'] for o in donnees['options']], donnees)
                self.assertEqual(dites(donnees), ['Batterie demandée sur la fiche, non proposée : %s.' % raison])
        self.lead.raccordement = 'monophase'
        self.lead.save(update_fields=['raccordement'])
        donnees = apercu()
        self.assertEqual((len(donnees['options']), dites(donnees)), (2, []), donnees)
        Produit.objects.filter(company=self.company, nom__startswith='Batterie').delete()
        donnees = apercu()
        self.assertEqual(len(donnees['options']), 1, donnees)
        self.assertEqual(len(dites(donnees)), 1, donnees)
        self.assertIn('Batterie demandée sur la fiche, non proposée : aucune batterie', dites(donnees)[0])

    def test_e9b_apercu_suit_le_brouillon_que_le_bouton_ouvrirait(self):
        """Lane E9b — « Générer » RENDRAIT le brouillon de même empreinte (lié, ou réutilisable :
        ``devis._brouillon_rendu``) au lieu d'en composer un : l'aperçu lit SES lignes et le dit
        (``source: brouillon_existant`` + sa référence). Mutant « recomposer » ⇒ la ligne
        retouchée du brouillon n'est pas lue ⇒ rouge."""
        from apps.ventes.models import Devis

        self.calepinage.refresh_from_db()  # le lien posé par « Générer » du setUp
        devis = Devis.objects.get(pk=self.calepinage.devis_id)
        ligne = next(li for li in devis.lignes.all() if 'nduleur' in li.designation)
        type(ligne).objects.filter(pk=ligne.pk).update(designation='Onduleur du brouillon retouché')
        for lie in (True, False):  # lié au calepinage, puis réutilisable (même empreinte, délié)
            with self.subTest(lie=lie):
                if not lie:
                    Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=None)
                reponse = self.api.get(f'{self.base}apercu-devis/')
                self.assertEqual(reponse.status_code, 200, reponse.data)
                self.assertEqual((reponse.data['source'], reponse.data['reference']),
                                 ('brouillon_existant', devis.reference))
                self.assertEqual([o['onduleur'] for o in reponse.data['options']], ['Onduleur du brouillon retouché'])
        # Une autre pose : la composition neuve, sans référence.
        self._nouvelle_pose(panneaux=9)
        neuve = self.api.get(f'{self.base}apercu-devis/')
        self.assertEqual((neuve.data['source'], neuve.data['reference']), ('composition', None))

    def test_lot8_apercu_et_generation_meme_onduleur_autour_des_paliers(self):
        """Lot 8 (aperçu ≠ devis, 26/11) — autour des paliers 20 / 25 / 30 kW, triphasé et monophasé,
        dont le cas signalé (34 × 715 W triphasé) : l'onduleur que l'aperçu nomme est la ligne onduleur
        du devis que « Générer » écrit ensuite (mêmes entrées : layout, société, lead ; la génération
        n'ajoute que TVA / remise, que l'écran n'envoie pas)."""
        from apps.stock.models import Produit
        from apps.ventes.models import Devis

        for nom, prix in (('Panneau Jinko 715W', 1400), ('Onduleur réseau Huawei 20kW Triphasé', 30000),
                          ('Onduleur réseau Huawei 25kW Triphasé', 35000),
                          ('Onduleur réseau Huawei 30kW Triphasé', 40000)):
            Produit.objects.create(company=self.company, nom=nom, sku=f'L8-{nom[-14:]}-{self.company.pk}',
                                   prix_vente=Decimal(prix), prix_achat=Decimal('1'), quantite_stock=100)
        for phase, panneaux in (('triphase', 28), ('triphase', 34), ('triphase', 35), ('triphase', 42),
                                ('monophase', 7)):
            with self.subTest(phase=phase, panneaux=panneaux):
                self.lead.raccordement = phase
                self.lead.save(update_fields=['raccordement'])
                calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk,
                                                       titre=f'L8 {phase} {panneaux}')
                toit = copy.deepcopy(TOIT)
                toit['result'] = {'panels': panneaux, 'kwc': round(panneaux * 0.715, 3),
                                  'annualKwh': 1600 * panneaux, 'savings': 1200 * panneaux}
                enregistrer_layout(calepinage, toit, user=self.user)
                base = url_detail(calepinage.pk)
                apercu = self.api.get(f'{base}apercu-devis/')
                self.assertEqual(apercu.status_code, 200, apercu.data)
                self.assertIsNone(apercu.data['refus'], apercu.data)
                genere = self.api.post(f'{base}generer-devis/', {'creer_autre_devis': True, 'confirmer_taille': True},
                                       format='json')
                self.assertEqual(genere.status_code, 201, genere.data)
                lignes = Devis.objects.get(pk=genere.data['devis']).lignes.all()
                onduleurs = sorted(li.designation for li in lignes if str(li.role_devis or '').startswith('onduleur_'))
                self.assertEqual(sorted(o['onduleur'] for o in apercu.data['options']), onduleurs, apercu.data)

    def test_lot8_apercu_dit_le_brouillon_libre_que_generer_rattacherait(self):
        """Lot 8 — le lead a un brouillon LIBRE né avant ce calepinage : « Générer » ne compose pas, il
        demande (409 ``devis_existant``) ; rattaché, ce brouillon GARDE son onduleur (PV18). L'aperçu le
        dit (``ecarts`` champ ``rattacher_devis``, référence et onduleur du brouillon) au lieu de
        présenter la composition comme LE devis. Mutant « aperçu sans cette branche » ⇒ rouge."""
        from datetime import timedelta

        from apps.ventes.models import Devis

        self.calepinage.refresh_from_db()
        libre = Devis.objects.get(pk=self.calepinage.devis_id)
        ligne = next(li for li in libre.lignes.all() if str(li.role_devis or '').startswith('onduleur_'))
        type(ligne).objects.filter(pk=ligne.pk).update(designation='Onduleur du brouillon libre')
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=None)
        self.calepinage.refresh_from_db()
        Devis.objects.filter(pk=libre.pk).update(date_creation=self.calepinage.created_at - timedelta(days=1))
        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = 10  # une autre pose : le brouillon n'est pas « rendu »
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        reponse = self.api.get(f'{self.base}apercu-devis/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['source'], 'composition')
        phrase = next((e['message'] for e in reponse.data['ecarts'] if e['champ'] == 'rattacher_devis'), None)
        self.assertIsNotNone(phrase, reponse.data)
        self.assertIn(libre.reference, phrase)
        self.assertIn('« Onduleur du brouillon libre »', phrase)
        question = self.api.post(f'{self.base}generer-devis/', {'confirmer_taille': True}, format='json')
        self.assertEqual((question.status_code, question.data.get('code')), (409, 'devis_existant'), question.data)
        rattache = self.api.post(f'{self.base}generer-devis/', {'rattacher_devis': libre.pk, 'confirmer_taille': True},
                                 format='json')
        self.assertEqual(rattache.status_code, 200, rattache.data)
        onduleurs = [li.designation for li in Devis.objects.get(pk=libre.pk).lignes.all()
                     if str(li.role_devis or '').startswith('onduleur_')]
        self.assertEqual(onduleurs, ['Onduleur du brouillon libre'])
        # Sans brouillon libre (créer un autre devis tranché ailleurs) : aucune phrase de rattachement.
        Devis.objects.filter(pk=libre.pk).update(is_active=False)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=None)
        sans = self.api.get(f'{self.base}apercu-devis/')
        self.assertNotIn('rattacher_devis', [e['champ'] for e in sans.data['ecarts']])

    def test_lot8_b1_lie_non_reutilisable_jamais_la_phrase_du_brouillon_libre(self):
        """Lot 8 (B1) — le lead a un brouillon manuel D1 né avant ce calepinage, la première
        génération a lié D2 (setUp), le toit change : « Générer » répond « déjà rattaché à D2 »
        (409), jamais la question sur D1. L'aperçu dit CE refus, sans phrase sur D1."""
        from datetime import timedelta

        from apps.ventes.models import Devis

        self.calepinage.refresh_from_db()
        d2 = Devis.objects.get(pk=self.calepinage.devis_id)
        d1 = Devis.objects.create(company=self.company, client=d2.client, lead=self.lead, reference='DEV-L8B1-0001')
        Devis.objects.filter(pk=d1.pk).update(date_creation=self.calepinage.created_at - timedelta(days=1))
        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = 10
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        apercu = self.api.get(f'{self.base}apercu-devis/')
        self.assertEqual(apercu.status_code, 200, apercu.data)
        self.assertNotIn('DEV-L8B1-0001', str(apercu.data))
        self.assertEqual((apercu.data['options'], apercu.data['ecarts']), ([], []))
        genere = self.api.post(f'{self.base}generer-devis/', {'confirmer_taille': True}, format='json')
        self.assertEqual(genere.status_code, 409, genere.data)
        self.assertEqual(apercu.data['refus'], str(genere.data['detail']))
        self.assertIn(d2.reference, apercu.data['refus'])

    def test_lot8_b2_onduleur_du_brouillon_libre_sans_role_fige(self):
        """Lot 8 (B2) — brouillon libre dont la ligne onduleur n'a pas de rôle figé : le rôle est
        résolu (produit, puis mots-clés) et l'onduleur nommé ; sans onduleur établi, la phrase ne
        dit rien de l'onduleur (jamais « aucun »)."""
        from datetime import timedelta

        from apps.ventes.models import Devis

        self.calepinage.refresh_from_db()
        libre = Devis.objects.get(pk=self.calepinage.devis_id)
        ligne = next(li for li in libre.lignes.all() if str(li.role_devis or '').startswith('onduleur_'))
        type(ligne).objects.filter(pk=ligne.pk).update(role_devis=None, produit=None,
                                                       designation='Onduleur réseau Huawei 20 kW')
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=None)
        self.calepinage.refresh_from_db()
        Devis.objects.filter(pk=libre.pk).update(date_creation=self.calepinage.created_at - timedelta(days=1))
        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = 10
        enregistrer_layout(self.calepinage, modifie, user=self.user)

        def phrase():
            reponse = self.api.get(f'{self.base}apercu-devis/')
            self.assertEqual(reponse.status_code, 200, reponse.data)
            return next(e['message'] for e in reponse.data['ecarts'] if e['champ'] == 'rattacher_devis')
        self.assertIn('(onduleur « Onduleur réseau Huawei 20 kW »)', phrase())
        type(ligne).objects.filter(pk=ligne.pk).delete()
        sans = phrase()
        self.assertIn(libre.reference, sans)
        self.assertNotIn('onduleur', sans)
        self.assertNotIn('aucun', sans)

    def test_lot8_d_acal_106_technicien_ne_lit_aucun_devis_dans_l_apercu(self):
        """Lot 8 (D-ACAL-106 « toujours aucun devis ni aucun prix ») — un Technicien (sa visite, sans
        aucun code ``ventes_*``) lit l'aperçu sans qu'aucun devis y soit NOMMÉ, dans les trois cas :
        brouillon rendu, devis lié non réutilisable, brouillon libre antérieur. Le Directeur reçoit la
        réponse complète, identique à l'appel direct du service. Mutant « vue sans lit_les_devis » ⇒ rouge."""
        from datetime import timedelta

        from django.contrib.auth import get_user_model

        from apps.calepinage.services.devis_apercu import (
            MESSAGE_BROUILLON_LIBRE_CAVIARDE, MESSAGE_DEJA_RATTACHE_CAVIARDE, MESSAGE_DEVIS_EXISTANT_CAVIARDE,
            apercu_materiel_du_devis,
        )
        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        from apps.ventes.models import Devis
        from apps.visites.models import VisiteTerrain

        role = Role.objects.create(company=self.company, nom='L8 Technicien', permissions=list(TECHNICIEN_PERMISSIONS))
        tech = get_user_model().objects.create_user(username='l8-tech', password='x', company=self.company, role=role)
        VisiteTerrain.objects.create(company=self.company, lead=self.lead, commercial=tech)
        api_tech = self._client(tech)
        self.calepinage.refresh_from_db()
        devis = Devis.objects.get(pk=self.calepinage.devis_id)

        def lire():
            directeur = self.api.get(f'{self.base}apercu-devis/')
            technicien = api_tech.get(f'{self.base}apercu-devis/')
            self.assertEqual((directeur.status_code, technicien.status_code), (200, 200), technicien.data)
            self.calepinage.refresh_from_db()
            self.assertEqual(directeur.data, apercu_materiel_du_devis(self.calepinage))  # lecteur : inchangé
            self.assertEqual(set(technicien.data), set(directeur.data))
            self.assertIsNone(technicien.data['reference'])
            self.assertNotIn(devis.reference, str(technicien.data))
            return directeur.data, technicien.data

        # 1. Brouillon rendu (lié, même empreinte).
        directeur, technicien = lire()
        self.assertEqual(directeur['reference'], devis.reference)
        self.assertEqual((technicien['options'], technicien['refus']), ([], MESSAGE_DEVIS_EXISTANT_CAVIARDE))
        # 2. Lié, non réutilisable (le toit a changé).
        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = 10
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        directeur, technicien = lire()
        self.assertIn(devis.reference, directeur['refus'])
        self.assertEqual(technicien['refus'], MESSAGE_DEJA_RATTACHE_CAVIARDE)
        # 3. Brouillon libre antérieur (délié, antidaté).
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=None)
        self.calepinage.refresh_from_db()
        Devis.objects.filter(pk=devis.pk).update(date_creation=self.calepinage.created_at - timedelta(days=1))
        directeur, technicien = lire()
        self.assertEqual(technicien['options'], directeur['options'])  # la composition du calepinage reste
        phrase = next(e['message'] for e in technicien['ecarts'] if e['champ'] == 'rattacher_devis')
        self.assertEqual(phrase, MESSAGE_BROUILLON_LIBRE_CAVIARDE)

    def test_e9b_apercu_compose_les_surfaces_cochees_comme_la_generation(self):
        """Lane E9b — ``?surfaces=`` (les cases cochées que « Générer » enverra) passe par LA même
        fonction (``devis._layout_des_surfaces``) : clé inconnue ⇒ le refus nommé de la génération ;
        seul le champ coché ⇒ l'onduleur que la génération écrit pour ce champ."""
        doc = {
            'scenario': 'reseau',
            'zones': [{'id': 'z1', 'label': 'Zone 1', 'roofType': 'flat',
                       'vertices': [[0, 0], [30, 0], [30, 20], [0, 20]],
                       'geometry': {'count': 42, 'kwc': 23.1, 'azimuthDeg': 180.0, 'tiltDeg': 10.0},
                       'result': {'count': 42, 'kwc': 23.1}}],
            'poseSurfaces': [{'id': 's1', 'kind': 'sol', 'label': 'Champ au sol 1', 'moduleWc': 550,
                              'contourM': [[0, 0], [40, 0], [40, 25], [0, 25]], 'areaM2': 1000,
                              'rowAzimuthDeg': 90, 'tiltDeg': 25,
                              'engine': {'modules': 176, 'tables': [], 'rowPitchM': 4.2}}]}
        from apps.ventes.models import Devis

        calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='E9b surfaces')
        enregistrer_layout(calepinage, doc, user=self.user)
        base = url_detail(calepinage.pk)
        inconnue = self.api.get(f'{base}apercu-devis/', {'surfaces': 'inconnue'})
        self.assertEqual(inconnue.status_code, 200, inconnue.data)
        self.assertTrue(str(inconnue.data['refus']).startswith('Cochez au moins une surface'), inconnue.data)
        champ = self.api.get(f'{base}apercu-devis/', {'surfaces': 's1'})
        # ACAL2090 — la simulation avant le devis n'est pas le sujet ici : pose tenue pour simulée.
        with mock.patch('apps.calepinage.services.simulation_auto.lancer_simulation_automatique',
                        return_value={'etat': 'a_jour', 'job_id': None, 'manquants': []}):
            genere = self.api.post(f'{base}generer-devis/',
                                   {'surfaces_chiffrees': ['s1'], 'creer_autre_devis': True}, format='json')
        self.assertEqual(genere.status_code, 201, genere.data)
        lignes = [li.designation for li in Devis.objects.get(pk=genere.data['devis']).lignes.all()]
        self.assertIn(champ.data['options'][0]['onduleur'], lignes)

    def test_e6e_resynchro_refusee_pour_un_onduleur_non_designe_dit_l_issue(self):
        """Le refus de « Resynchroniser » qui juge l'onduleur du DEVIS alors qu'un autre est
        désigné à l'étape Électrique le dit, nomme les deux et propose le geste qui existe :
        désigner à l'étape Électrique l'onduleur du devis. Rien n'est écrit."""
        from unittest import mock

        from apps.ventes.services import SyncLayoutError

        self._designer('Onduleur hybride Deye 5kW Monophasé')
        refus = SyncLayoutError("7 panneaux « P » sont incompatibles avec « Onduleur réseau Huawei 5kW "
                                "Monophasé » : Isc. — le devis n'a pas été modifié.", revision_possible=False,
                                code='couple_incompatible')
        with mock.patch('apps.ventes.services.resynchroniser_conception', side_effect=refus):
            reponse = self.api.post(f'{self.base}sync-devis/', {}, format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        # T4-X7-007 — plus de « désignez l'onduleur du devis » (geste qui ne lève pas ce refus) :
        # les gestes qui le lèvent sont nommés.
        self.assertTrue(str(reponse.data['detail']).endswith(
            " L'étape Électrique juge l'onduleur désigné « Onduleur hybride Deye 5kW Monophasé » ; ce devis "
            "porte « Onduleur réseau Huawei 5kW Monophasé », c'est lui que ce refus juge : désigner un "
            "onduleur à l'étape Électrique ne le change pas. Pour lever ce refus, choisissez un autre module "
            "à l'étape Électrique (Matériel électrique), ou remplacez « Onduleur réseau Huawei 5kW "
            "Monophasé » dans le devis, puis resynchronisez."), reponse.data)
        self.assertNotIn('désignez « Onduleur réseau Huawei', reponse.data['detail'])
        self.assertEqual(self.emissions, [])

    def test_t4_x7_007_refus_d_etat_ne_propose_pas_de_changer_de_module(self):
        """T4-X7-007 — un refus qui n'est pas celui du couple (ici un refus d'état) garde
        l'onduleur jugé nommé, sans « choisissez un autre module »."""
        from unittest import mock

        from apps.ventes.services import SyncLayoutError

        self._designer('Onduleur hybride Deye 5kW Monophasé')
        with mock.patch('apps.ventes.services.resynchroniser_conception',
                        side_effect=SyncLayoutError('Devis accepté.', revision_possible=True)):
            reponse = self.api.post(f'{self.base}sync-devis/', {}, format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('c\'est lui que ce refus juge', reponse.data['detail'])
        self.assertNotIn('autre module', reponse.data['detail'])

    def test_e6e_resynchro_refusee_onduleur_designe_inchangee(self):
        """Le devis porte l'onduleur désigné : le refus reste celui du serveur, mot pour mot."""
        from unittest import mock

        from apps.ventes.services import SyncLayoutError

        self._designer('Onduleur réseau Huawei 5kW Monophasé')
        with mock.patch('apps.ventes.services.resynchroniser_conception',
                        side_effect=SyncLayoutError('Refus du serveur.', revision_possible=False)):
            reponse = self.api.post(f'{self.base}sync-devis/', {}, format='json')
        self.assertEqual((reponse.status_code, str(reponse.data['detail'])), (409, 'Refus du serveur.'))

    # ── D-ACAL-148 (fondateur, 26/11/2026) — le devis chiffre l'onduleur désigné ──
    def _apercu_puis_generation(self):
        from apps.ventes.models import Devis

        apercu = self.api.get(f'{self.base}apercu-devis/')
        self.assertEqual(apercu.status_code, 200, apercu.data)
        genere = self.api.post(f'{self.base}generer-devis/', {'creer_autre_devis': True}, format='json')
        self.assertEqual(genere.status_code, 201, genere.data)
        lignes = Devis.objects.get(pk=genere.data['devis']).lignes.all()
        onduleurs = {(li.variante or None): (li.designation, li.role_devis) for li in lignes
                     if str(li.role_devis or '').startswith('onduleur_')}
        return apercu.data, genere.data, onduleurs

    def test_d_acal_148_onduleur_reseau_designe_et_tarife_est_au_devis(self):
        from apps.stock.models import Produit

        for kw, prix in ((6, 15000), (8, 16000)):  # sans désignation, le catalogue prendrait le 6 kW
            Produit.objects.create(company=self.company, nom=f'Onduleur réseau Growatt {kw}kW Monophasé',
                                   sku=f'A148-G{kw}-{self.company.pk}', prix_vente=Decimal(prix),
                                   prix_achat=Decimal('1'), quantite_stock=5)
        self._nouvelle_pose()
        self._designer('Onduleur réseau Growatt 8kW Monophasé', nombre_onduleurs=1)
        apercu, _genere, onduleurs = self._apercu_puis_generation()
        self.assertEqual([o['onduleur'] for o in apercu['options']], ['Onduleur réseau Growatt 8kW Monophasé'])
        self.assertEqual(_materiel(apercu), [])
        self.assertEqual(onduleurs, {None: ('Onduleur réseau Growatt 8kW Monophasé', 'onduleur_reseau')})

    def test_d_acal_148_sans_prix_le_repli_est_dit_a_l_apercu_et_a_la_generation(self):
        from apps.stock.models import Produit

        Produit.objects.create(company=self.company, nom='Onduleur réseau Growatt 3kW Monophasé',
                               sku=f'A148-G3-{self.company.pk}', prix_vente=Decimal('0'),
                               prix_achat=Decimal('1'), quantite_stock=5)
        self._nouvelle_pose()
        self._designer('Onduleur réseau Growatt 3kW Monophasé', nombre_onduleurs=1)
        apercu, genere, onduleurs = self._apercu_puis_generation()
        self.assertEqual([o['onduleur'] for o in apercu['options']], ['Onduleur réseau Huawei 5kW Monophasé'])
        self.assertEqual([e['champ'] for e in _materiel(apercu)], ['onduleur_produit'])
        self.assertIn('pas de prix de vente', apercu['ecarts'][0]['message'])
        self.assertTrue(any('pas de prix de vente' in m for m in genere['avertissements']), genere)
        self.assertEqual(onduleurs, {None: ('Onduleur réseau Huawei 5kW Monophasé', 'onduleur_reseau')})

    def test_d_acal_148_sans_nombre_ni_schema_le_repli_est_dit(self):
        """Relecture, point 1 — aucun nombre accepté et un schéma sans fiche (aucun nombre établi) :
        le devis garde le choix du catalogue et le dit, jamais ⌈kWc ÷ kW⌉."""
        from apps.stock.models import Produit

        Produit.objects.create(company=self.company, nom='Onduleur réseau Growatt 8kW Monophasé',
                               sku=f'A148-N8-{self.company.pk}', prix_vente=Decimal('16000'),
                               prix_achat=Decimal('1'), quantite_stock=5)
        self._nouvelle_pose()  # sans désignation, le catalogue prend le 8 kW (≥ 80 % de 6,6 kWc)
        self._designer('Onduleur réseau Huawei 5kW Monophasé')
        apercu, genere, onduleurs = self._apercu_puis_generation()
        self.assertIn('ni établi par le schéma', apercu['ecarts'][0]['message'])
        self.assertTrue(any('ni établi par le schéma' in m for m in genere['avertissements']), genere)
        self.assertEqual(onduleurs, {None: ('Onduleur réseau Growatt 8kW Monophasé', 'onduleur_reseau')})

    def test_d_acal_159_hybride_sur_pose_sans_batterie_le_devis_passe_avec_batterie(self):
        """D-ACAL-159 (fondateur, 26/11/2026) — l'hybride désigné ET une batterie (celle que la
        composition pose) ; la phrase est dite à la génération."""
        from apps.ventes.models import Devis

        self._nouvelle_pose()
        self._designer('Onduleur hybride Deye 5kW Monophasé', nombre_onduleurs=1)
        apercu, genere, onduleurs = self._apercu_puis_generation()
        phrase = ('Le devis passe en « avec batterie » : l’onduleur désigné « Onduleur hybride Deye 5kW '
                  'Monophasé » est un hybride.')
        self.assertIn(phrase, genere['avertissements'], genere)
        self.assertEqual(_materiel(apercu), [{'champ': 'onduleur_produit', 'message': phrase}])  # même phrase
        # ``TOIT`` est un toit plat sans tables : la phrase des 20° supposés (D-ACAL-168) y est VRAIE, seule à côté.
        self.assertEqual([e['champ'] for e in apercu['ecarts']], ['onduleur_produit', 'geometry.tiltDeg'])
        self.assertEqual([o['onduleur'] for o in apercu['options']], ['Onduleur hybride Deye 5kW Monophasé'])
        self.assertEqual(onduleurs, {None: ('Onduleur hybride Deye 5kW Monophasé', 'onduleur_hybride')})
        self.assertTrue(Devis.objects.get(pk=genere['devis']).lignes.filter(role_devis='batterie').exists())

    def test_d_acal_148_deux_options_l_hybride_designe_va_a_l_option_avec(self):
        from apps.ventes.models import Devis

        Devis.objects.filter(pk=self.calepinage.devis_id).update(is_active=False)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=None)
        self.calepinage.refresh_from_db()
        enregistrer_layout(self.calepinage, dict(copy.deepcopy(TOIT), scenario='les_deux'), user=self.user)
        self.calepinage.refresh_from_db()
        self._designer('Onduleur hybride Deye 5kW Monophasé', nombre_onduleurs=1)
        apercu, _genere, onduleurs = self._apercu_puis_generation()
        self.assertEqual({o['option']: o['onduleur'] for o in apercu['options']},
                         {'sans': 'Onduleur réseau Huawei 5kW Monophasé',
                          'avec': 'Onduleur hybride Deye 5kW Monophasé'})
        self.assertEqual(_materiel(apercu), [])
        self.assertEqual(onduleurs['avec'], ('Onduleur hybride Deye 5kW Monophasé', 'onduleur_hybride'))
        self.assertEqual(onduleurs['sans'], ('Onduleur réseau Huawei 5kW Monophasé', 'onduleur_reseau'))

    # ── D-ACAL-148 / 159 (relecture, A) — « Resynchroniser » ne défait pas une désignation ──
    def _resynchroniser(self, corps=None):
        from apps.ventes.models import Devis

        reponse = self.api.post(f'{self.base}sync-devis/', corps or {}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.calepinage.refresh_from_db()
        lignes = Devis.objects.get(pk=self.calepinage.devis_id).lignes.all()
        onduleurs = sorted((li.designation, int(li.quantite)) for li in lignes
                           if str(li.role_devis or '').startswith('onduleur_') or 'nduleur' in li.designation)
        return reponse.data, onduleurs, [li for li in lignes if li.role_devis == 'batterie']

    def _growatt_8(self):
        from apps.stock.models import Produit

        Produit.objects.create(company=self.company, nom='Onduleur réseau Growatt 8kW Monophasé',
                               sku=f'A148R-G8-{self.company.pk}', prix_vente=Decimal('16000'),
                               prix_achat=Decimal('1'), quantite_stock=5)

    def test_a_la_resynchro_garde_l_onduleur_designe(self):
        self._growatt_8()  # le catalogue prendrait le 8 kW
        self._nouvelle_pose()
        self._designer('Onduleur réseau Huawei 5kW Monophasé', nombre_onduleurs=1)
        self._apercu_puis_generation()
        _data, onduleurs, _batteries = self._resynchroniser()
        self.assertEqual(onduleurs, [('Onduleur réseau Huawei 5kW Monophasé', 1)])

    def test_a_la_resynchro_suit_une_designation_changee_et_le_dit(self):
        self._growatt_8()
        self._nouvelle_pose()
        self._designer('Onduleur réseau Huawei 5kW Monophasé', nombre_onduleurs=1)
        self._apercu_puis_generation()
        self._designer('Onduleur réseau Growatt 8kW Monophasé', nombre_onduleurs=1)
        data, onduleurs, _b = self._resynchroniser()
        self.assertEqual(onduleurs, [('Onduleur réseau Growatt 8kW Monophasé', 1)])
        self.assertIn('La désignation de l’onduleur a changé à l’étape Électrique : « Onduleur réseau Growatt '
                      '8kW Monophasé » remplace « Onduleur réseau Huawei 5kW Monophasé ».', data['avertissements'])

    def test_a_designation_retiree_la_resynchro_reprend_le_catalogue_et_le_dit(self):
        from apps.calepinage.services.electrique import CLE_ENTREE

        self._growatt_8()
        self._nouvelle_pose()
        self._designer('Onduleur réseau Huawei 5kW Monophasé', nombre_onduleurs=1)
        self._apercu_puis_generation()
        self.calepinage.refresh_from_db()
        Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat={
            **(self.calepinage.resultat or {}), CLE_ENTREE: {}})
        data, onduleurs, _b = self._resynchroniser()
        self.assertEqual(onduleurs, [('Onduleur réseau Growatt 8kW Monophasé', 1)])
        self.assertTrue(any('n’est plus désigné à l’étape Électrique' in m for m in data['avertissements']), data)

    def test_a_d_acal_159_la_resynchro_garde_l_hybride_et_la_batterie(self):
        self._nouvelle_pose()
        self._designer('Onduleur hybride Deye 5kW Monophasé', nombre_onduleurs=1)
        self._apercu_puis_generation()
        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = 11  # le toit bouge : la resynchro écrit vraiment
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        _data, onduleurs, batteries = self._resynchroniser()
        self.assertEqual(onduleurs, [('Onduleur hybride Deye 5kW Monophasé', 1)])
        self.assertTrue(batteries)

    def test_a_brouillon_ne_sans_designation_suit_une_designation_ajoutee(self):
        """Né sous la règle (marqueur ``{}`` posé même sans désignation) : une désignation AJOUTÉE
        ensuite est appliquée à la resynchro et dite."""
        from apps.ventes.models import Devis

        self._growatt_8()
        self._nouvelle_pose()
        self._apercu_puis_generation()  # aucun onduleur désigné : le catalogue (8 kW)
        self.calepinage.refresh_from_db()
        self.assertEqual(Devis.objects.get(pk=self.calepinage.devis_id).roof_layout['_designations'], {})
        self._designer('Onduleur réseau Huawei 5kW Monophasé', nombre_onduleurs=1)
        data, onduleurs, _b = self._resynchroniser()
        self.assertEqual(onduleurs, [('Onduleur réseau Huawei 5kW Monophasé', 1)])
        self.assertIn('L’onduleur suit la désignation de l’étape Électrique : « Onduleur réseau Huawei 5kW '
                      'Monophasé » remplace « Onduleur réseau Growatt 8kW Monophasé ».', data['avertissements'])

    def _sans_marqueur_ou_envoye(self, *, envoye, marqueur=None, apercu=None, corps=None):
        """``marqueur`` (défaut : vrai pour un envoyé, faux pour un brouillon) — le devis est-il né
        sous la règle ? ``apercu`` : une liste où ranger l'aperçu lu AVANT la resynchronisation ;
        ``corps`` : le corps de ``sync-devis`` (``{'apercu_confirme': True}`` = la carte confirmée)."""
        from apps.ventes.models import Devis

        self._growatt_8()
        self._nouvelle_pose()
        self._apercu_puis_generation()
        self.calepinage.refresh_from_db()
        devis = Devis.objects.get(pk=self.calepinage.devis_id)
        if envoye:
            Devis.objects.filter(pk=devis.pk).update(statut='envoye')
        if not (envoye if marqueur is None else marqueur):  # un devis créé AVANT la règle : aucun marqueur
            Devis.objects.filter(pk=devis.pk).update(roof_layout={
                k: v for k, v in devis.roof_layout.items() if k != '_designations'})
        self._designer('Onduleur réseau Huawei 5kW Monophasé', nombre_onduleurs=1)
        if apercu is not None:
            lu = self._apercu_resync()
            self.assertEqual(lu.status_code, 200, lu.data)
            apercu.append(lu.data)
            if corps and corps.get('apercu_confirme'):  # la carte renvoie le jeton de SON aperçu
                corps = dict(corps, jeton_apercu=lu.data['jeton'])
        return self._resynchroniser(corps)

    def test_a_brouillon_cree_avant_la_regle_ne_suit_pas_la_designation_et_le_dit(self):
        data, onduleurs, _b = self._sans_marqueur_ou_envoye(envoye=False)
        self.assertEqual(onduleurs, [('Onduleur réseau Growatt 8kW Monophasé', 1)])
        self.assertTrue(data['inchange'], data)  # aucune écriture de plus : le court-circuit d'hier
        self.assertIn('Le calepinage désigne un onduleur à l’étape Électrique : ce devis, créé avant que le '
                      'devis suive la désignation, ne la suit pas ; un nouveau devis généré depuis le calepinage '
                      'la suivra.', data['avertissements'])

    def test_acal1320_devis_envoye_ne_sous_la_regle_suit_la_designation_annoncee_avant(self):
        """D-ACAL-73 (corriger_dire) — un ENVOYÉ né sous la règle (marqueur) reçoit l'onduleur désigné
        à la resynchronisation confirmée, comme un brouillon ; l'aperçu l'a dit AVANT, montants
        compris ; le devis reçu par le client ne change pas, la version 2 le porte. Remplace le
        refus « révisez-le (V2) » posé faute d'aperçu."""
        from apps.ventes.models import Devis

        lus = []
        data, onduleurs, _b = self._sans_marqueur_ou_envoye(envoye=True, apercu=lus,
                                                            corps={'apercu_confirme': True})
        self.assertEqual(onduleurs, [('Onduleur réseau Huawei 5kW Monophasé', 1)])
        self.assertFalse(any('révisez-le (V2)' in m for m in data['avertissements']), data)
        apercu = lus[0]
        self.assertEqual((apercu['statut'], apercu['version_creee']['version']), ('envoye', 2))
        onduleur = next(c for c in apercu['changements'] if c['designation_avant'] != c['designation_apres'])
        self.assertEqual((onduleur['designation_avant'], onduleur['designation_apres']),
                         ('Onduleur réseau Growatt 8kW Monophasé', 'Onduleur réseau Huawei 5kW Monophasé'))
        self.assertIsNotNone(onduleur['prix_unitaire_apres'])
        self.assertNotEqual(onduleur['total_ht_avant'], onduleur['total_ht_apres'])
        self.assertEqual(apercu['avertissements'], data['avertissements'])  # mêmes phrases, avant et pendant
        self.assertEqual(data['version_creee']['version'], 2)
        v1 = Devis.objects.get(pk=apercu['version_creee']['remplace']['id'])
        self.assertEqual(v1.statut, 'envoye')  # le devis envoyé ne change pas
        self.assertFalse(v1.activites.filter(field='correction_apres_envoi').exists())

    def test_revue_envoye_sans_la_carte_ne_recoit_pas_la_designation_et_le_dit(self):
        """Revue du 26/11 (D-ACAL-73 « le dire AVANT ») — un envoyé né sous la règle, resynchronisé SANS
        la confirmation de l'aperçu (``sync-devis`` sans ``apercu_confirme``, ou ``sync-layout`` /
        POST layout du devis : ``ecrire_conception_du_devis``) : la désignation n'est pas appliquée,
        une phrase dit d'utiliser « Resynchroniser le devis ». Mutant « drapeau ignoré » ⇒ rouge."""
        from apps.ventes.domain.creation_calepinage import MSG_RESYNC_ENVOYE_SANS_APERCU
        from apps.ventes.domain.resynchronisation import ecrire_conception_du_devis
        from apps.ventes.models import Devis

        phrase = MSG_RESYNC_ENVOYE_SANS_APERCU % 'un onduleur'
        data, onduleurs, _b = self._sans_marqueur_ou_envoye(envoye=True)
        self.assertEqual(onduleurs, [('Onduleur réseau Growatt 8kW Monophasé', 1)])
        self.assertIn(phrase, data['avertissements'])
        # Le jumeau de la route devis (sync-layout / POST layout) ne passe jamais le drapeau.
        self.calepinage.refresh_from_db()
        devis = Devis.objects.get(pk=self.calepinage.devis_id)
        rendu = ecrire_conception_du_devis(devis, copy.deepcopy(self.calepinage.roof_layout), self.user)
        devis.refresh_from_db()
        self.assertEqual(sorted(li.designation for li in devis.lignes.all() if 'nduleur' in li.designation),
                         ['Onduleur réseau Growatt 8kW Monophasé'])
        self.assertIn(phrase, rendu['avertissements'])
        # Avec la carte confirmée (son jeton) : appliquée sur la version 2 (lot 69, réponse du fondateur
        # du 21/12/2026) ; le devis envoyé ne change pas et ne reçoit aucune trace de correction.
        jeton = self._apercu_resync().data['jeton']
        data, onduleurs, _b = self._resynchroniser({'apercu_confirme': True, 'jeton_apercu': jeton})
        self.assertEqual(onduleurs, [('Onduleur réseau Huawei 5kW Monophasé', 1)])
        self.assertEqual(data['version_creee']['version'], 2)
        v1 = Devis.objects.get(pk=devis.pk)
        self.assertEqual(v1.statut, 'envoye')
        self.assertEqual(sorted(li.designation for li in v1.lignes.all() if 'nduleur' in li.designation),
                         ['Onduleur réseau Growatt 8kW Monophasé'])
        self.assertFalse(v1.activites.filter(field='correction_apres_envoi').exists())

    def test_revue_confirmation_liee_a_l_apercu_409_si_les_entrees_ont_change(self):
        """Revue du 26/11 — la confirmation renvoie le jeton de l'aperçu : sans jeton ⇒ 400 nommant
        ``jeton_apercu`` ; la conception change entre l'aperçu et la confirmation (autre onglet,
        re-simulation, retouche) ⇒ 409 ``apercu_perime`` et RIEN n'est écrit ; un nouvel aperçu rend un
        nouveau jeton, qui passe. Mutant « jeton non vérifié » ⇒ rouge."""
        from apps.calepinage.services.devis import CODE_APERCU_PERIME
        from apps.ventes.models import Devis

        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = 14
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        Devis.objects.filter(pk=self.calepinage.devis_id).update(statut='envoye')
        premier = self._apercu_resync().data
        sans_jeton = self.api.post(f'{self.base}sync-devis/', {'apercu_confirme': True}, format='json')
        self.assertEqual(sans_jeton.status_code, 400, sans_jeton.data)
        self.assertIn('jeton_apercu', sans_jeton.data)
        autre = copy.deepcopy(modifie)
        autre['result']['panels'] = 13  # la conception bouge APRÈS l'aperçu
        self.calepinage.refresh_from_db()
        enregistrer_layout(self.calepinage, autre, user=self.user)
        avant = self._etat_ecrit()
        perime = self.api.post(f'{self.base}sync-devis/', {'apercu_confirme': True, 'jeton_apercu': premier['jeton']},
                               format='json')
        self.assertEqual(perime.status_code, 409, perime.data)
        self.assertEqual(perime.data['code'], CODE_APERCU_PERIME)
        self.assertEqual(self._etat_ecrit()['lignes'], avant['lignes'])
        self.assertEqual(self._etat_ecrit()['journal'], avant['journal'])
        second = self._apercu_resync().data
        self.assertNotEqual(second['jeton'], premier['jeton'])
        ok = self.api.post(f'{self.base}sync-devis/', {'apercu_confirme': True, 'jeton_apercu': second['jeton']},
                           format='json')
        self.assertEqual(ok.status_code, 200, ok.data)

    def test_acal1320_devis_envoye_cree_avant_la_regle_ne_suit_pas_et_le_dit(self):
        data, onduleurs, _b = self._sans_marqueur_ou_envoye(envoye=True, marqueur=False)
        self.assertEqual(onduleurs, [('Onduleur réseau Growatt 8kW Monophasé', 1)])
        self.assertIn('Le calepinage désigne un onduleur à l’étape Électrique : ce devis, créé avant que le '
                      'devis suive la désignation, ne la suit pas ; un nouveau devis généré depuis le calepinage '
                      'la suivra.', data['avertissements'])

    def _changer_l_onduleur_du_devis(self):
        """Devis généré avec le Huawei 5 kW désigné, puis passé au Growatt 8 kW dans l'éditeur."""
        from apps.stock.models import Produit
        from apps.ventes.models import Devis

        self._growatt_8()
        self._nouvelle_pose()
        self._designer('Onduleur réseau Huawei 5kW Monophasé', nombre_onduleurs=1)
        self._apercu_puis_generation()
        self.calepinage.refresh_from_db()
        devis = Devis.objects.get(pk=self.calepinage.devis_id)
        growatt = Produit.objects.get(company=self.company, nom='Onduleur réseau Growatt 8kW Monophasé')
        ligne = next(li for li in devis.lignes.all() if str(li.role_devis or '').startswith('onduleur_'))
        type(ligne).objects.filter(pk=ligne.pk).update(produit=growatt, designation=growatt.nom)
        return devis, growatt

    def _choisir(self, garde):
        vus = self.api.get(f'{self.base}ecarts-devis/').data
        choix = self.api.post(f'{self.base}arbitrer-devis/', {'garde': garde, 'jeton': vus['jeton']}, format='json')
        self.assertEqual(choix.status_code, 200, choix.data)

    def test_a_onduleur_change_a_la_main_la_mise_a_jour_demande_lequel_garder(self):
        """P98-03 — le devis ne garde plus son onduleur en silence : 409, les deux articles, rien d'écrit."""
        import json
        import pathlib

        from apps.ventes.selectors_calepinage import calepinage_du_devis

        devis, growatt = self._changer_l_onduleur_du_devis()
        avant = self._etat_ecrit()
        contrat = json.loads((pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
                              / 'calepinage_apercu_resync.json').read_text(encoding='utf-8'))
        for _tour in (1, 2):  # demandé à chaque clic, jamais une seule fois
            refus = self.api.post(f'{self.base}sync-devis/', {}, format='json')
            self.assertEqual(refus.status_code, 409, refus.data)
            self.assertEqual(set(refus.data), set(contrat['reponse_409_choix_article']))
            self.assertEqual(refus.data['code'], 'choix_article')
            ecart, = refus.data['ecarts']
            self.assertEqual(
                (ecart['element'], ecart['devis']['designation'], ecart['devis']['puissance_kw'],
                 ecart['calepinage']['designation'], ecart['calepinage']['puissance_kw']),
                ('onduleur', growatt.nom, 8.0, 'Onduleur réseau Huawei 5kW Monophasé', 5.0))
            self.assertEqual(refus.data['detail'],
                             "Le devis porte l'onduleur « Onduleur réseau Growatt 8kW Monophasé » ; le calepinage "
                             'porte « Onduleur réseau Huawei 5kW Monophasé ». Choisissez ce que vous gardez, le devis '
                             'ou le calepinage, puis relancez la mise à jour.')
        self.assertEqual(self._etat_ecrit(), avant)
        annonce = self._apercu_resync().data
        self.assertEqual(annonce['refus_confirmation'],
                         {'code': 'choix_article', 'detail': refus.data['detail'], 'bloquants': [],
                          'derogation_possible': False, 'ecarts': refus.data['ecarts']})
        self.assertEqual(set(annonce), set(contrat['exemple_choix_article']))
        devis.refresh_from_db()
        lie = calepinage_du_devis(devis)
        self.assertEqual((lie['a_jour'], lie['articles']), (False, refus.data['ecarts']))

    def test_a_choix_garder_le_calepinage_pose_son_onduleur(self):
        self._changer_l_onduleur_du_devis()
        self._choisir('calepinage')
        _data, onduleurs, _b = self._resynchroniser()
        self.assertEqual(onduleurs, [('Onduleur réseau Huawei 5kW Monophasé', 1)])

    def test_a_choix_garder_le_devis_garde_son_onduleur_sans_plus_d_ecart(self):
        from apps.ventes.selectors_calepinage import calepinage_du_devis

        devis, growatt = self._changer_l_onduleur_du_devis()
        self._choisir('devis')
        data, onduleurs, _b = self._resynchroniser()
        self.assertEqual(onduleurs, [(growatt.nom, 1)])
        self.assertNotIn('articles_a_trancher', data)
        devis.refresh_from_db()
        self.assertEqual(calepinage_du_devis(devis)['articles'], [])

    def test_round_4_la_phrase_des_20_degres_est_la_meme_a_l_apercu_et_a_la_generation(self):
        from apps.ventes.domain.geometrie import SUPPOSITION_INCLINAISON_TOIT_PLAT

        self._nouvelle_pose()
        apercu, genere, _o = self._apercu_puis_generation()
        phrase = SUPPOSITION_INCLINAISON_TOIT_PLAT['message']
        self.assertIn({'champ': 'geometry.tiltDeg', 'message': phrase}, apercu['ecarts'])
        self.assertIn(phrase, genere['avertissements'])

    # ── Relecture round 4, point 6 — chaque phrase vraie dans son état ──
    def test_6_d_onduleur_plus_chiffrable_la_phrase_dit_la_raison_et_la_reprise(self):
        from apps.stock.models import Produit

        self._growatt_8()
        self._nouvelle_pose()
        self._designer('Onduleur réseau Huawei 5kW Monophasé', nombre_onduleurs=1)
        self._apercu_puis_generation()
        Produit.objects.filter(company=self.company, nom='Onduleur réseau Huawei 5kW Monophasé').update(prix_vente=0)
        data, onduleurs, _b = self._resynchroniser()
        self.assertEqual(onduleurs, [('Onduleur réseau Growatt 8kW Monophasé', 1)])
        self.assertTrue(any('n’est plus chiffrable : il n’a pas de prix de vente au catalogue ; la resynchronisation '
                            'reprend le choix du catalogue' in m for m in data['avertissements']), data)
        self.assertFalse(any('conception du lead' in m or 'n’est plus désigné' in m for m in data['avertissements']))

    def test_6_e_la_bascule_n_est_dite_qu_au_moment_ou_elle_a_lieu(self):
        self._nouvelle_pose()
        self._designer('Onduleur hybride Deye 5kW Monophasé', nombre_onduleurs=1)
        _apercu, genere, _o = self._apercu_puis_generation()
        self.assertTrue(any('Le devis passe en « avec batterie »' in m for m in genere['avertissements']))
        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = 11
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        data, _o, batteries = self._resynchroniser()
        self.assertTrue(batteries)
        self.assertFalse(any('Le devis passe en « avec batterie »' in m for m in data['avertissements']), data)

    # ── Lot 8, relecture finale — un devis né « avec batterie » par l'hybride désigné ne la perd pas ──
    HYBRIDE = 'Onduleur hybride Deye 5kW Monophasé'

    def _ne_d_acal_159(self):
        """« Générer » sur une pose « sans » avec l'hybride désigné : le devis né « avec batterie »,
        et son état (onduleurs, batteries, panneaux) relu de la base."""
        from apps.ventes.models import Devis

        self._nouvelle_pose()
        self._designer(self.HYBRIDE, nombre_onduleurs=1)
        _apercu, genere, _o = self._apercu_puis_generation()
        devis = Devis.objects.get(pk=genere['devis'])
        etat = self._etat(devis)
        self.assertEqual((etat['onduleurs'], etat['panneaux']), ([self.HYBRIDE], 10))
        self.assertTrue(etat['batteries'])
        return devis, etat

    def _etat(self, devis):
        from apps.ventes.services import _is_panel

        lignes = list(type(devis).objects.get(pk=devis.pk).lignes.all())
        return {'onduleurs': sorted(li.designation for li in lignes if 'nduleur' in li.designation),
                'batteries': sorted((li.designation, int(li.quantite)) for li in lignes if li.role_devis == 'batterie'),
                'panneaux': sum(int(li.quantite) for li in lignes if _is_panel(li.designation or ''))}

    def _resynchroniser_confirme(self):
        """Critique lot 69, point 2 — un devis ENVOYÉ se met à jour par l'aperçu confirmé : la V2."""
        lu = self._apercu_resync()
        self.assertEqual(lu.status_code, 200, lu.data)
        return self._resynchroniser({'apercu_confirme': True, 'jeton_apercu': lu.data['jeton']})

    def _version_2_de(self, devis):
        from apps.ventes.models import Devis

        self.calepinage.refresh_from_db()
        v2 = Devis.objects.get(pk=self.calepinage.devis_id)
        self.assertEqual((v2.superseded_by_id, Devis.objects.get(pk=devis.pk).superseded_by_id), (None, v2.pk))
        return v2

    def _toit_de(self, panneaux):
        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = panneaux
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        self.calepinage.refresh_from_db()

    def test_relecture_finale_devis_envoye_ne_d_acal_159_garde_hybride_et_batterie(self):
        """Pose « sans », hybride désigné → devis « avec batterie » → ENVOYÉ → le toit gagne un panneau →
        « Resynchroniser le devis » : sans la carte, rien n'est écrit et la version 2 est annoncée (lot 69,
        règle b) ; carte confirmée, la V2 porte le panneau du toit, l'hybride et la batterie (même quantité),
        la V1 envoyée ne bouge pas. Mutant « sans option_batterie_gardee » ⇒ la batterie est retirée et
        l'hybride permuté en réseau ⇒ rouge."""
        from apps.ventes.models import Devis

        devis, avant = self._ne_d_acal_159()
        Devis.objects.filter(pk=devis.pk).update(statut='envoye')
        self._toit_de(11)
        sans_carte = self.api.post(f'{self.base}sync-devis/', {}, format='json')
        self.assertEqual(sans_carte.status_code, 409, sans_carte.data)
        self.assertEqual(sans_carte.data['code'], 'version_a_confirmer')
        self.assertEqual(self._etat(devis), avant)
        data, _o, _b = self._resynchroniser_confirme()
        self.assertEqual(self._etat(self._version_2_de(devis)), dict(avant, panneaux=11))
        self.assertEqual(self._etat(devis), avant)
        self.assertEqual((data['scenario'], data['batterie']), ('avec_batterie', True), data)

    def test_revue_envoye_ne_d_acal_159_carte_confirmee_garde_l_option_et_l_apercu_le_montre(self):
        """Cas 4 de la règle combinée — le même devis envoyé né « avec batterie » par l'hybride désigné ;
        le vendeur a seulement bougé un panneau (désignation INCHANGÉE) et confirme la carte : l'aperçu
        ne montre AUCUN changement d'onduleur ni de batterie (seule la ligne de panneaux), et la
        resynchronisation confirmée (désignations appliquées, D-ACAL-159 : l'hybride garde « avec ») écrit
        exactement cela. Mutant « l'envoyé confirmé bascule en sans » ⇒ batterie retirée ⇒ rouge."""
        from apps.ventes.models import Devis

        devis, avant = self._ne_d_acal_159()
        Devis.objects.filter(pk=devis.pk).update(statut='envoye')
        self._toit_de(11)
        lu = self._apercu_resync()
        self.assertEqual(lu.status_code, 200, lu.data)
        apercu = lu.data
        self.assertEqual(apercu['retraits'], [], apercu)
        self.assertFalse([c for c in apercu['changements'] if c['designation_avant'] != c['designation_apres']], apercu)
        self.assertFalse([c for c in apercu['changements'] if 'nduleur' in c['designation_apres']
                          or 'atterie' in c['designation_apres']], apercu)
        data, _o, _b = self._resynchroniser({'apercu_confirme': True, 'jeton_apercu': apercu['jeton']})
        self.assertEqual(self._etat(self._version_2_de(devis)), dict(avant, panneaux=11))
        self.assertEqual(self._etat(devis), avant)  # lot 69, règle b : la V1 envoyée ne bouge pas
        self.assertEqual((data['scenario'], data['batterie']), ('avec_batterie', True), data)
        self.assertEqual(data['avertissements'], apercu['avertissements'])  # la carte a dit ce qui est écrit

    def test_relecture_finale_brouillon_libre_rattache_garde_hybride_et_batterie(self):
        """Le brouillon né « avec batterie » par l'hybride désigné, devenu LIBRE (plus lié, né avant le
        calepinage), rattaché à « Générer » (``_rattacher_au_brouillon``, sans désignations) : il garde
        l'hybride et la batterie, ses panneaux suivent le toit."""
        from datetime import timedelta

        from apps.ventes.domain.creation_calepinage import MSG_RESYNC_OPTION_GARDEE
        from apps.ventes.models import Devis

        devis, avant = self._ne_d_acal_159()
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=None)
        self.calepinage.refresh_from_db()
        Devis.objects.filter(pk=devis.pk).update(date_creation=self.calepinage.created_at - timedelta(days=1))
        self._toit_de(11)
        rattache = self.api.post(f'{self.base}generer-devis/', {'rattacher_devis': devis.pk, 'confirmer_taille': True},
                                 format='json')
        self.assertEqual(rattache.status_code, 200, rattache.data)
        self.assertEqual(self._etat(devis), dict(avant, panneaux=11))
        self.assertIn(MSG_RESYNC_OPTION_GARDEE % self.HYBRIDE, rattache.data['avertissements'])

    def test_relecture_finale_devis_envoye_sans_marqueur_inchange(self):
        """Le même devis SANS le marqueur (créé avant la règle) : la resynchro d'hier, à l'identique —
        la pose « sans » retire la batterie au prix catalogue, aucune phrase d'option gardée."""
        from apps.ventes.domain.creation_calepinage import CLE_DESIGNATIONS, MSG_RESYNC_OPTION_GARDEE
        from apps.ventes.models import Devis

        devis, _avant = self._ne_d_acal_159()
        Devis.objects.filter(pk=devis.pk).update(statut='envoye', roof_layout={
            k: v for k, v in devis.roof_layout.items() if k != CLE_DESIGNATIONS})
        self._toit_de(11)
        data, _o, batteries = self._resynchroniser_confirme()  # lot 69 : la V2, par l'aperçu confirmé
        self.assertEqual(batteries, [])
        self.assertFalse(any(m == MSG_RESYNC_OPTION_GARDEE % self.HYBRIDE for m in data['avertissements']), data)

    def test_relecture_finale_miroir_reseau_designe_sur_pose_avec_rien_ne_bascule(self):
        """Miroir — un onduleur RÉSEAU désigné sur une pose « avec batterie » n'est pas chiffré (repli) :
        le devis naît hybride + batterie ; envoyé puis resynchronisé, il ne perd rien et n'ajoute aucun
        onduleur réseau ni seconde batterie."""
        from apps.ventes.models import Devis

        Devis.objects.filter(pk=self.calepinage.devis_id).update(is_active=False)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=None)
        self.calepinage.refresh_from_db()

        def pose_avec(panneaux):
            avec = dict(copy.deepcopy(TOIT), scenario='avec_batterie')
            avec['result']['panels'] = panneaux
            self.calepinage.refresh_from_db()
            enregistrer_layout(self.calepinage, avec, user=self.user)
            self.calepinage.refresh_from_db()

        pose_avec(10)
        self._designer('Onduleur réseau Huawei 5kW Monophasé', nombre_onduleurs=1)
        _apercu, genere, _o = self._apercu_puis_generation()
        devis = Devis.objects.get(pk=genere['devis'])
        avant = self._etat(devis)
        self.assertTrue(avant['batteries'])
        self.assertEqual(len(avant['onduleurs']), 1, avant)
        self.assertIn('hybride', avant['onduleurs'][0].lower())
        Devis.objects.filter(pk=devis.pk).update(statut='envoye')
        pose_avec(11)
        self._resynchroniser_confirme()  # lot 69 : la V2, par l'aperçu confirmé ; la V1 envoyée ne bouge pas
        self.assertEqual(self._etat(self._version_2_de(devis)), dict(avant, panneaux=11))
        self.assertEqual(self._etat(devis), avant)

    def test_6_b_batterie_sur_devis_redevenu_sans_une_seule_phrase_vraie(self):
        from apps.stock.models import Produit

        batterie = Produit.objects.get(company=self.company, nom='Batterie Dyness 5 kWh')
        self._nouvelle_pose()
        self._designer('Onduleur hybride Deye 5kW Monophasé', nombre_onduleurs=1,
                       batterie={'produit': batterie.pk, 'packs': 1})
        self._apercu_puis_generation()
        self._designer('Onduleur réseau Huawei 5kW Monophasé', nombre_onduleurs=1,
                       batterie={'produit': batterie.pk, 'packs': 1})  # plus d'hybride : la pose « sans » reste
        data, _o, _b = self._resynchroniser()
        self.assertTrue(any('n’est pas mise au devis' in m for m in data['avertissements']), data)
        self.assertFalse(any('reprend le choix automatique' in m for m in data['avertissements']), data)

    # ── D-ACAL-164 (B) — la batterie désignée à l'étape Électrique ──
    def test_b_batterie_designee_generation_apercu_et_resynchro(self):
        from apps.stock.models import Produit

        Produit.objects.create(company=self.company, nom='Batterie Lithium 7 kWh', sku=f'A164C-{self.company.pk}',
                               prix_vente=Decimal('21000'), prix_achat=Decimal('1'), quantite_stock=5)
        batterie = Produit.objects.get(company=self.company, nom='Batterie Lithium 7 kWh')
        self._nouvelle_pose()
        self._designer('Onduleur hybride Deye 5kW Monophasé', nombre_onduleurs=1,
                       batterie={'produit': batterie.pk, 'packs': 2})
        apercu, genere, onduleurs = self._apercu_puis_generation()
        self.assertEqual(onduleurs, {None: ('Onduleur hybride Deye 5kW Monophasé', 'onduleur_hybride')})
        # Chiffrée ; point 4 — seule phrase : les 2 packs désignés face à la règle automatique (1), la même
        # à l'aperçu et à la génération.
        phrase = next(e['message'] for e in apercu['ecarts'] if e['champ'] == 'batterie.produit')
        self.assertIn('est vendue à 2 pack(s)', phrase)
        self.assertIn(phrase, genere['avertissements'])
        _data, _ond, batteries = self._resynchroniser()
        self.assertEqual([(b.designation, int(b.quantite)) for b in batteries], [('Batterie Lithium 7 kWh', 2)])
        self._designer('Onduleur hybride Deye 5kW Monophasé', nombre_onduleurs=1,
                       batterie={'produit': batterie.pk, 'packs': 3})
        data, _ond, batteries = self._resynchroniser()
        self.assertEqual([(b.designation, int(b.quantite)) for b in batteries], [('Batterie Lithium 7 kWh', 3)])
        self.assertTrue(any('La batterie suit la désignation' in m for m in data['avertissements']), data)

    def test_b_batterie_designee_sans_hybride_sur_pose_sans_dite_a_l_apercu_et_a_la_generation(self):
        from apps.stock.models import Produit

        batterie = Produit.objects.get(company=self.company, nom='Batterie Dyness 5 kWh')
        self._nouvelle_pose()
        self._designer('Onduleur réseau Huawei 5kW Monophasé', nombre_onduleurs=1,
                       batterie={'produit': batterie.pk, 'packs': 1})
        apercu, genere, _onduleurs = self._apercu_puis_generation()
        phrase = next(e['message'] for e in apercu['ecarts'] if e['champ'] == 'batterie.produit')
        self.assertIn('n’est pas mise au devis', phrase)
        self.assertIn(phrase, genere['avertissements'])  # la même phrase

    # ── Lot 49 (replay 15, ACAL2136) — la resynchro relit la pose du calepinage lié ──
    def _avertissements_du_couple(self, chemin):
        """Les phrases « Couple … » de l'aperçu (``apercu``) ou de la resynchronisation appliquée
        (``sync``) pour une pose ENREGISTRÉE de 15 panneaux 710 Wc sous le réseau 10 kW : le couple
        se juge sur les fiches de ``test_pvcompat_verdicts`` (le catalogue semé n'en a pas), le
        reste de la composition est le vrai."""
        from dataclasses import replace
        from types import SimpleNamespace

        from apps.ventes.domain import composition as C, etape_composer as ec
        from apps.ventes.tests.test_pvcompat_verdicts import (
            COURANT_DE_LA_POSE, _onduleur_reseau_13a5, _panneau_710, _pose_cablee)

        modifie = copy.deepcopy(TOIT)
        modifie['result']['panels'] = 15
        enregistrer_layout(self.calepinage, modifie, user=self.user)
        reel = ec.composer
        fiches = SimpleNamespace(catalogue=[_panneau_710(), _onduleur_reseau_13a5()], marques=None,
                                 ordre_lignes=None)

        def composer(intention):
            reel(replace(intention, company=None, reglages=fiches, panel_watt=710, phase='triphase',
                         scenario=ec.COMPOSITION_SANS, gamme_nom_devis=None, structure_produit_id=None,
                         modeles=[{'produit_id': 3, 'watt': 710, 'count': intention.nb_panneaux}],
                         onduleur_impose=None))  # lot 50 — l'onduleur du devis n'est pas dans ces fiches
            return reel(replace(intention, avertissements=[]))

        with mock.patch.object(C, 'composer', side_effect=composer), \
                mock.patch('apps.ventes.conception.porte_calepinage.cablage_de_la_pose',
                           return_value=_pose_cablee(15, 3, 21, reserves=[COURANT_DE_LA_POSE])):
            reponse = (self._apercu_resync() if chemin == 'apercu'
                       else self.api.post(f'{self.base}sync-devis/', {}, format='json'))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        couples = [a for a in reponse.data['avertissements'] if a.startswith('Couple ')]
        self.assertTrue(couples, reponse.data['avertissements'])
        return couples

    def test_apercu_resync_relit_la_pose_du_calepinage(self):
        couples = self._avertissements_du_couple('apercu')
        for phrase in couples:
            self.assertNotIn('configuration supposée', phrase)
            self.assertNotIn('16 panneaux', phrase)
            self.assertIn('pose relue (15 panneaux en 1 chaîne de 15 panneaux)', phrase)

    def test_resync_appliquee_relit_la_pose_du_calepinage(self):
        couples = self._avertissements_du_couple('sync')
        self.assertFalse([p for p in couples if 'configuration supposée' in p or '16 panneaux' in p], couples)

    # D-ACAL-275 (lot 53) — un brouillon dont SEULE la production diffère de la conception (même pose,
    # un panneau hors chaîne) est réécrit par la resynchronisation ; un devis envoyé ne l'est jamais.
    P50_15, P50_14 = 15418.3, 14390.4
    MENSUEL_275 = [0.06, 0.065, 0.08, 0.09, 0.1, 0.1, 0.105, 0.1, 0.09, 0.08, 0.06, 0.07]

    def _ranger_275(self, *, hors):
        p50 = self.P50_14 if hors else self.P50_15
        Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat={
            'pose': {'total_modules': 15, 'kwc': 8.25},
            'production': {'total': {'kwc': round(8.25 * (15 - hors) / 15, 3), 'p50_kwh': p50, 'complete': True},
                           'hors_chaine': {'modules': hors, 'p50_kwh': 1027.9 if hors else 0},
                           'mensuel': [{'p50_kwh': round(p50 * m, 1)} for m in self.MENSUEL_275]}})
        self.calepinage.refresh_from_db()

    def _brouillon_pose_puis_hors_chaine(self):
        """Brouillon généré sur 15 panneaux tous en chaîne, puis UN panneau débranché : la pose (et donc
        l'empreinte du calepinage) ne change pas, seule la production comptée baisse."""
        from apps.crm.models import Lead
        from apps.ventes.models import Devis
        from apps.ventes.tests.test_devis_auto import VILLE_ANCRE

        def servi(calepinage, variante=None):
            resultat = Calepinage.objects.get(pk=calepinage.pk).resultat
            return dict(resultat, simule=True, simulation_perimee=False,
                        calcule_le='2026-12-01T10:00:00+01:00', cascade={})
        for patch in (mock.patch('apps.calepinage.selectors_devis.resultat_servi', side_effect=servi),
                      mock.patch('urllib.request.urlopen', side_effect=OSError('hors réseau'))):
            patch.start()
            self.addCleanup(patch.stop)
        Lead.objects.filter(pk=self.lead.pk).update(facture_hiver=Decimal('2500'), ville=VILLE_ANCRE)
        enregistrer_layout(self.calepinage, {
            'version': 2, 'panelWatt': 550, 'scenario': 'reseau', 'zones': [{
                'id': 'zA', 'label': 'zA',
                'geometry': {'count': 15, 'kwc': 8.25, 'azimuthDeg': 180.0, 'tiltDeg': 25.0}}]}, user=self.user)
        self._ranger_275(hors=0)
        self.assertEqual(self.api.post(f'{self.base}sync-devis/', {}, format='json').status_code, 200)
        self.calepinage.refresh_from_db()
        devis = Devis.objects.get(pk=self.calepinage.devis_id)
        annuel = devis.etude_params['etude_horaire']['annuel']
        self.assertAlmostEqual(float(annuel['production_kwh']), self.P50_15, delta=1)
        self._ranger_275(hors=1)
        return devis

    def test_d_acal_275_brouillon_seule_la_production_differe_resync_ecrit_et_a_jour(self):
        from apps.ventes.domain.resynchronisation import (
            MESSAGE_PRODUCTION_A_REPRENDRE, MESSAGE_PRODUCTION_REPRISE)
        from apps.ventes.models import Devis
        from apps.ventes.selectors_calepinage import devis_a_jour
        devis = self._brouillon_pose_puis_hors_chaine()
        self.assertFalse(devis_a_jour(devis, self.calepinage))
        apercu = self._apercu_resync().data
        self.assertFalse(apercu['inchange'], apercu)
        self.assertIn(MESSAGE_PRODUCTION_A_REPRENDRE, apercu['avertissements'])
        reponse = self.api.post(f'{self.base}sync-devis/', {}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertFalse(reponse.data['inchange'], reponse.data)
        self.assertIn(MESSAGE_PRODUCTION_REPRISE, reponse.data['avertissements'])
        devis = Devis.objects.get(pk=devis.pk)
        self.assertTrue(devis_a_jour(devis, self.calepinage))
        etude = devis.etude_params['etude_horaire']
        # La valeur servie au générateur (page 2) : la production de la conception, 14 panneaux en chaîne.
        self.assertAlmostEqual(float(etude['annuel']['production_kwh']), self.P50_14, delta=1)
        self.assertAlmostEqual(float(etude['base_production']['kwh_kwc_annuel']),
                               self.P50_14 / 8.25, delta=0.5)
        self.assertTrue(self._apercu_resync().data['inchange'])  # plus rien à reprendre

    def test_d_acal_275_devis_envoye_jamais_reecrit_par_la_production(self):
        from django.utils import timezone

        from apps.ventes.domain.resynchronisation import MESSAGE_PRODUCTION_REPRISE
        from apps.ventes.models import Devis
        devis = self._brouillon_pose_puis_hors_chaine()
        for statut in (Devis.Statut.ENVOYE, Devis.Statut.ACCEPTE):
            Devis.objects.filter(pk=devis.pk).update(statut=statut, date_envoi=timezone.now())
            avant = Devis.objects.get(pk=devis.pk).etude_params
            reponse = self.api.post(f'{self.base}sync-devis/', {}, format='json')
            self.assertNotIn(MESSAGE_PRODUCTION_REPRISE, (reponse.data or {}).get('avertissements') or [])
            self.assertEqual(Devis.objects.get(pk=devis.pk).etude_params, avant, statut)


class KitDeControleSurLeMaterielDuDevisTest(BaseApiCalepinage):
    """Lot 50 (rejeu 15) — « Resynchroniser le devis » d'un devis 6 × 710 W (pose qui DÉSIGNE le 710 W, onduleur
    désigné le Grand) ramené à 5 modules : le kit de contrôle de ``composition._completer_kit_residentiel``
    compose sur les panneaux et l'onduleur DU DEVIS. Avant : il prenait le Petit (le moins cher), que le 710 W
    ne supporte pas, et l'aperçu comme la resynchro disaient « … « Panneau mono 550W » a été composé à la
    place » d'un panneau que le devis ne vend pas. Fixtures : ``AvertissementsDuDevisFinalTest``."""

    from . import test_api_generer_devis as _gen
    _produit, _onduleur = _gen.AvertissementsDuDevisFinalTest._produit, _gen.AvertissementsDuDevisFinalTest._onduleur
    _generer, _lignes = _gen.AvertissementsDuDevisFinalTest._generer, _gen.AvertissementsDuDevisFinalTest._lignes
    del _gen

    def setUp(self):
        super().setUp()
        from django.core.cache import cache

        from apps.crm.models import Lead

        from .test_acal_cible_lead import ranger_conception

        cache.clear()
        self.addCleanup(cache.clear)
        module = dict(type_fiche='module', noct_c=Decimal('45.0'), temp_coeff_voc_pct_c=Decimal('-0.270'),
                      temp_coeff_pmax_pct_c=Decimal('-0.350'), pmax_wc=Decimal('710.00'))
        self.p710 = self._produit('Panneau Canadien Solar 710W', 'P710', '1500', **dict(
            module, voc_v=Decimal('48.30'), vmp_v=Decimal('40.40'), isc_a=Decimal('18.59'), imp_a=Decimal('17.59')))
        self.p550 = self._produit('Panneau mono 550W', 'P550', '1100', **dict(
            module, pmax_wc=Decimal('550.00'), voc_v=Decimal('49.90'), vmp_v=Decimal('41.80'),
            isc_a=Decimal('14.02'), imp_a=Decimal('13.16')))
        # Le Petit, le moins cher : 17 A d'Isc au MPPT, sous les 18,59 A du 710 W (couple incompatible).
        self.petit = self._onduleur('Onduleur réseau Petit 4kW Monophasé', 'O4', ond_n_mppt=1, ond_ac_kw=Decimal(
            '4.00'), ond_i_max_mppt_a=Decimal('16.0'), ond_isc_max_mppt_a=Decimal('17.0'))
        self.petit.prix_vente = Decimal('9000')
        self.petit.save(update_fields=['prix_vente'])
        self.grand = self._onduleur('Onduleur réseau Grand 6kW Monophasé', 'O6')
        Lead.objects.filter(pk=self.lead.pk).update(taille_souhaitee_kwc=Decimal('4'), type_installation='residentiel')
        ranger_conception(lead=self.lead, nb=6)
        self.calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='Pose L50')

    def _poser(self, nb):
        from apps.calepinage.services.electrique import CLE_ENTREE

        enregistrer_layout(self.calepinage, {
            'scenario': 'reseau', 'panelWatt': 710,
            'modules': [{'id': 'm710', 'libelle': self.p710.nom, 'source': 'fiche', 'produitId': self.p710.pk,
                         'pmaxWc': 710}],
            'zones': [{'id': 'A', 'label': 'A', 'geometry': {
                'moduleId': 'm710', 'azimuthDeg': 180, 'tiltDeg': 20,
                'panels': [{'cx': i, 'cy': 0} for i in range(nb)]}}]}, user=self.user)
        self.calepinage.refresh_from_db()
        entree = {CLE_ENTREE: {'onduleur_produit': self.grand.pk, 'nombre_onduleurs': 1}}
        Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat=dict(self.calepinage.resultat or {}, **entree))

    def _apercu_puis_resynchro(self):
        """Les avertissements de l'aperçu puis de la resynchro appliquée (6 → 5 modules), et le devis."""
        self._poser(6)
        _, devis = self._generer()
        self._poser(5)
        apercu = self.api.get(f'{url_detail(self.calepinage.pk)}apercu-resync/')
        self.assertEqual(apercu.status_code, 200, apercu.data)
        reponse = self.api.post(f'{url_detail(self.calepinage.pk)}sync-devis/', {}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(self._lignes(devis, self.p710, self.p550), {self.p710.pk: 5}, reponse.data)
        self.assertEqual(self._lignes(devis, self.petit, self.grand), {self.grand.pk: 1}, reponse.data)
        return list(apercu.data['avertissements']), list(reponse.data['avertissements']), devis

    def _aucun_materiel_hors_devis(self, avertissements, devis):
        """Aucune phrase ne nomme un produit de ce catalogue absent des lignes du devis (guillemets ou non)."""
        from apps.stock.models import Produit

        vendus = {li.produit_id for li in devis.lignes.all() if int(li.quantite or 0)}
        nommes = sorted({p.nom for p in Produit.objects.filter(company=self.company).exclude(pk__in=vendus)
                         for a in avertissements if p.nom in a})
        self.assertEqual(nommes, [], avertissements)
        self.assertFalse([a for a in avertissements if 'à la place' in a], avertissements)

    def test_l50_resync_le_kit_de_controle_prend_l_onduleur_du_devis(self):
        """Mutant : ne plus passer ``onduleur_impose`` au kit de contrôle ⇒ « Couple … Petit … », rouge."""
        apercu, resynchro, devis = self._apercu_puis_resynchro()
        for avertissements in (apercu, resynchro):
            self._aucun_materiel_hors_devis(avertissements, devis)

    def test_l50_resync_le_kit_de_controle_prend_les_panneaux_du_devis(self):
        """Un 710 W Canadian (le choix au wattage) que la pose ne désigne pas, refusé par le Grand (tension) : le kit de
        contrôle compose sur le 710 W du devis, la règle de ``_juger_panneau_au_wattage`` tait le panneau au
        wattage. Mutant : ne plus passer ``modeles`` ⇒ « … a été composé à la place », rouge."""
        from apps.stock.models import Produit

        Produit.objects.filter(pk=self.p710.pk).update(nom='Panneau Jinko 710W')  # le Canadian passe devant
        self.p710.refresh_from_db()
        self._produit('Panneau Canadien Solar HT 710W', 'P710HT', '1000', type_fiche='module', noct_c=Decimal('45.0'),
                      temp_coeff_voc_pct_c=Decimal('-0.270'), temp_coeff_pmax_pct_c=Decimal('-0.350'),
                      pmax_wc=Decimal('710.00'), voc_v=Decimal('120.00'), vmp_v=Decimal('100.00'),
                      isc_a=Decimal('7.50'), imp_a=Decimal('7.10'))
        apercu, resynchro, devis = self._apercu_puis_resynchro()
        for avertissements in (apercu, resynchro):
            self._aucun_materiel_hors_devis(avertissements, devis)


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
