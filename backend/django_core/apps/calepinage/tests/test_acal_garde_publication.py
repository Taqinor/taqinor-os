# -*- coding: utf-8 -*-
"""ACAL170 (D-ACAL-9, C-ACAL-064) — « Générer / Resynchroniser le devis »
refusés sur un verdict électrique BLOQUANT, levés par une dérogation écrite.

Route HTTP RÉELLE, base réelle, matériel RÉEL (fiches techniques en base :
module Isc 18,2 A sur un onduleur dont l'entrée MPPT n'admet que 10 A). La
garde n'est JAMAIS patchée : seuls le pré-vol et le constructeur du serveur
VENTES sont doublés quand le devis doit réellement être produit — ce fichier
prouve le cliquet électrique, pas la composition (testée côté ventes).
"""
from __future__ import annotations

from decimal import Decimal
from unittest import mock

from apps.calepinage.models import Calepinage, ParametresCalepinage
from apps.calepinage.services.electrique import (
    CLE_ENTREE, CLE_FIL_DEROGATIONS, CODE_DEROGATION_PUBLICATION,
)
from apps.roles.models import Role
from apps.roles.permissions_registre import RESPONSABLE_PERMISSIONS
from apps.stock.models import FicheTechnique, Produit
from apps.ventes.models import Devis

from .test_api_liste import BaseApiCalepinage, url_detail

LAYOUT = {
    'pin': {'lat': 33.5731, 'lng': -7.5898},
    'zones': [{'id': 'z1', 'label': 'Sud', 'result': {'count': 12},
               'facingAzimuthDeg': 180.0, 'pitchDeg': 15.0}],
}
CODE_ISC = 'CH_ISC_CUMULE_HORS_SPECIFICATION'
MOTIF = 'client informé'


def _url(pk, suffixe):
    return f'{url_detail(pk)}{suffixe}/'


class Garde(BaseApiCalepinage):

    def setUp(self):
        super().setUp()
        # ACAL2090 — la simulation avant le devis n'est pas le sujet ici : pose tenue pour simulée
        # (sans mode météo choisi, la garde refuserait « pose incomplète » avant ces portes).
        garde = mock.patch('apps.calepinage.services.simulation_auto.lancer_simulation_automatique',
                           return_value={'etat': 'a_jour', 'job_id': None, 'manquants': []})
        garde.start()
        self.addCleanup(garde.stop)
        from .test_acal_cible_lead import ranger_conception

        # ACAL922 — leads DIMENSIONNÉS : « Générer » ne pose pas la question.
        for lead in (self.lead, self.lead_2):
            lead.taille_souhaitee_kwc = Decimal('5')
            lead.save(update_fields=['taille_souhaitee_kwc'])
            # ACAL2091 (D-ACAL-277) — taille décidée : la conception du lead est terminée et rangée.
            ranger_conception(lead=lead, nb=9)
        self.module = self._produit(
            nom='Module 18A', type_fiche='module', vmp_v=41.4, voc_v=49.3,
            isc_a=18.2, imp_a=17.2, pmax_wc=710.0)
        self.onduleur = self._produit(
            nom='Onduleur 10A', type_fiche='onduleur', ond_n_mppt=1,
            ond_mppt_v_min=160.0, ond_mppt_v_max=950.0,
            ond_v_max_abs=1100.0, ond_i_max_mppt_a=10.0,
            ond_isc_max_mppt_a=10.0, ond_ac_kw=10.0, ond_phases=3)
        self.calepinage = self._calepinage(self.onduleur)

    def _produit(self, *, nom, type_fiche, **champs_fiche):
        produit = Produit.objects.create(
            company=self.company, nom=nom, sku=f'ACAL170-{nom}',
            prix_achat=Decimal('999'), prix_vente=Decimal('1500'),
            quantite_stock=1)
        FicheTechnique.objects.create(
            company=self.company, produit=produit, type_fiche=type_fiche,
            **champs_fiche)
        return produit

    def _calepinage(self, onduleur=None, lead=None):
        entree = {'module_produit': self.module.pk,
                  'temperature_min_c': -5.0, 'temperature_max_c': 70.0,
                  'phases': 3}
        if onduleur is not None:
            entree['onduleur_produit'] = onduleur.pk
        return Calepinage.objects.create(
            company=self.company, lead_id=(lead or self.lead).pk,
            titre='Villa', roof_layout=LAYOUT,
            resultat={CLE_ENTREE: entree})

    def _devis(self, lead=None):
        return Devis.objects.create(
            company=self.company, client=self.client_a,
            lead=lead or self.lead,
            reference=f'DEV-202610-{Devis.objects.count() + 170:04d}')

    def _generer(self, api, calepinage, corps=None, devis=None):
        from apps.crm.models import Lead

        devis = devis or self._devis(
            Lead.objects.get(pk=calepinage.lead_id))
        with mock.patch(
                'apps.ventes.services.validate_composition_for_layout',
                return_value=[]), \
                mock.patch('apps.ventes.services.build_devis_from_layout',
                           return_value=devis) as construire:
            # Lot 69 (21/12) — le module 18,2 A et l'onduleur 10 A forment un couple incompatible, refusé
            # AVANT ce cliquet : le Directeur passe outre (en-tête) pour que la garde électrique reste jugée.
            reponse = api.post(_url(calepinage.pk, 'generer-devis'),
                               corps or {}, format='json',
                               HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        return reponse, construire

    def _fil(self, calepinage):
        calepinage.refresh_from_db()
        return (calepinage.resultat or {}).get(CLE_FIL_DEROGATIONS) or []

    def _generer_sans_couple(self):
        """Le cliquet électrique SEUL. ACAL2145 (ba355eeffc, D-ACAL-312) : le passe-outre du Directeur sur le
        couple incompatible couvre les bloquants de chaîne du couple (dont le courant cumulé) par une dérogation
        consignée — prouvé par ``test_api_generer_devis.py::test_acal2145_*``. Ici la porte du couple (sujet
        d'un autre fichier) est neutralisée : aucun passe-outre n'est en jeu et le bloquant doit refuser."""
        with mock.patch('apps.calepinage.services.devis._couple_incompatible', return_value=None):
            return self._generer(self.api, self.calepinage)

    def test_p05_des_panneaux_hors_chaine_ne_refusent_pas_le_devis(self):
        """P05-1 (revue du vérificateur) — conception automatique d'un toit ordinaire dont des panneaux restent hors
        chaîne : le devis se génère (201) et « Prêt à envoyer ? » le signale en point à régler."""
        from apps.stock.management.commands.seed_catalogue import FICHES_TECHNIQUES

        self.module = self._produit(nom='CS 710', **FICHES_TECHNIQUES['PAN-CS-710'])
        for sku, pans in (('OND-H-DEY-20T', (8, 19)), ('OND-H-DEY-10M', (19,)), ('OND-R-HUA-20T', (6, 23))):
            with self.subTest(sku=sku):
                calepinage = self._calepinage(self._produit(nom=sku, **FICHES_TECHNIQUES[sku]))
                calepinage.roof_layout = dict(LAYOUT, zones=[
                    {'id': 'z%d' % rang, 'label': 'Pan %d' % rang, 'result': {'count': nombre},
                     'facingAzimuthDeg': 90.0 + 180 * rang, 'pitchDeg': 15.0} for rang, nombre in enumerate(pans)])
                calepinage.save(update_fields=['roof_layout'])
                with mock.patch('apps.calepinage.services.devis._couple_incompatible', return_value=None):
                    reponse, _ = self._generer(self.api, calepinage)
                self.assertEqual(reponse.status_code, 201, reponse.data)
                controles = self.api.get(_url(calepinage.pk, 'pret-a-envoyer')).data['controles']
                point = next(c for c in controles if c['code'] == 'panneaux_raccordes')
                self.assertEqual(point['etat'], 'a_regler', point)
                self.assertIn('sur %d' % sum(pans), point['valeur_texte'])

    def test_generer_refuse_409_nomme_les_bloquants(self):
        reponse, construire = self._generer_sans_couple()
        self.assertEqual(reponse.status_code, 409, reponse.data)
        electrique = reponse.data['electrique']
        self.assertEqual(electrique['verdict'], 'bloquant')
        self.assertTrue(electrique['derogation_possible'])
        self.assertIn(CODE_ISC, [b['code'] for b in electrique['bloquants']])
        for bloquant in electrique['bloquants']:
            self.assertEqual(sorted(bloquant), ['code', 'detail', 'libelle'])
        self.assertTrue(reponse.data['detail'])
        construire.assert_not_called()
        self.calepinage.refresh_from_db()
        self.assertIsNone(self.calepinage.devis_id)

    def test_lot42_le_refus_dit_le_bloquant_en_mots_de_metier(self):
        """Lot 42 — le refus de « Générer le devis » redit le dépassement de courant sans sigle (ni
        « Isc », ni « MPPT », ni capitales) : l'entrée, le courant des panneaux, ce qu'accepte l'entrée,
        et quoi faire. Le code du bloquant ne change pas."""
        reponse, _construire = self._generer_sans_couple()
        self.assertEqual(reponse.status_code, 409, reponse.data)
        libelle = next(b['libelle'] for b in reponse.data['electrique']['bloquants'] if b['code'] == CODE_ISC)
        self.assertEqual(libelle, (
            "Le courant de court-circuit des panneaux (18,2 A) dépasse ce qu'accepte l'entrée n° 1 de cet "
            "onduleur (10,0 A). Réduisez le nombre de chaînes sur cette entrée ou choisissez un onduleur "
            "aux entrées plus larges."))
        for sigle in ('Isc', 'MPPT', 'hors spécification'):
            self.assertNotIn(sigle, libelle)

    def test_sync_refuse(self):
        devis = self._devis()
        self.calepinage.devis = devis
        self.calepinage.save(update_fields=['devis'])
        with mock.patch('apps.ventes.services.resynchroniser_conception'
                        ) as resync:
            reponse = self.api.post(_url(self.calepinage.pk, 'sync-devis'),
                                    {}, format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertEqual(reponse.data['electrique']['verdict'], 'bloquant')
        resync.assert_not_called()
        self.assertEqual(self._fil(self.calepinage), [])

    def test_derogation_tracee_leve_le_refus(self):
        reponse, construire = self._generer(
            self.api, self.calepinage,
            {'derogation_electrique': {'motif': MOTIF,
                                       'auteur': 'Usurpateur',
                                       'horodatage': '2000-01-01'}})
        self.assertEqual(reponse.status_code, 201, reponse.data)
        construire.assert_called_once()
        electrique = reponse.data['electrique']
        self.assertEqual(electrique['verdict'], 'bloquant')
        self.assertEqual(electrique['derogation']['motif'], MOTIF)
        # Auteur et instant posés par le SERVEUR, jamais lus du corps.
        self.assertEqual(electrique['derogation']['auteur']['id'],
                         self.user.pk)
        self.assertNotIn('2000', electrique['derogation']['horodatage'])
        fil = self._fil(self.calepinage)
        self.assertEqual(len(fil), 1)
        trace = fil[0]
        self.assertEqual(trace['code'], CODE_DEROGATION_PUBLICATION)
        self.assertEqual(trace['motif'], MOTIF)
        self.assertNotEqual(trace['auteur'], 'Usurpateur')
        self.assertIn('Isc', trace['texte'])
        # Rouvrir : le MÊME fil, servi par GET resultat/.
        relu = self.api.get(_url(self.calepinage.pk, 'resultat'))
        self.assertEqual(relu.status_code, 200, relu.data)
        self.assertEqual(relu.data['derogations'][0]['code'],
                         CODE_DEROGATION_PUBLICATION)
        chatter = self.api.get(_url(self.calepinage.pk,
                                    'chatter/historique'))
        self.assertEqual(chatter.status_code, 200, chatter.data)
        self.assertTrue(any(entree.get('body') == trace['texte']
                            for entree in chatter.data), chatter.data)

    def test_sync_avec_derogation_passe_et_trace(self):
        devis = self._devis()
        self.calepinage.devis = devis
        self.calepinage.save(update_fields=['devis'])
        with mock.patch('apps.ventes.services.resynchroniser_conception',
                        return_value={'inchange': True}) as resync:
            reponse = self.api.post(
                _url(self.calepinage.pk, 'sync-devis'),
                {'derogation_electrique': {'motif': MOTIF}}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        resync.assert_called_once()
        self.assertTrue(reponse.data['inchange'])
        self.assertEqual(reponse.data['electrique']['derogation']['motif'],
                         MOTIF)
        self.assertEqual(len(self._fil(self.calepinage)), 1)

    def test_indetermine_ne_bloque_pas(self):
        # Aucun onduleur désigné, aucun devis lié : fiche INCOMPLÈTE.
        calepinage = self._calepinage(onduleur=None, lead=self.lead_2)
        reponse, construire = self._generer(self.api, calepinage)
        self.assertEqual(reponse.status_code, 201, reponse.data)
        construire.assert_called_once()
        electrique = reponse.data['electrique']
        self.assertEqual(electrique['verdict'], 'indetermine')
        self.assertTrue(electrique['manquantes'])
        self.assertIsNone(electrique['derogation'])

    def test_derogation_sans_motif_refusee(self):
        reponse, construire = self._generer(
            self.api, self.calepinage,
            {'derogation_electrique': {'motif': '   '}})
        self.assertEqual(reponse.status_code, 400, reponse.data)
        self.assertIn('derogation_electrique', reponse.data)
        construire.assert_not_called()
        self.assertEqual(self._fil(self.calepinage), [])

    def test_derogation_sans_calepinage_approuver_403(self):
        role = Role.objects.create(
            company=self.company, nom='Responsable',
            permissions=list(RESPONSABLE_PERMISSIONS))
        self.user_sans.role = role
        self.user_sans.save(update_fields=['role'])
        reponse, construire = self._generer(
            self._client(self.user_sans), self.calepinage,
            {'derogation_electrique': {'motif': MOTIF}})
        self.assertEqual(reponse.status_code, 403, reponse.data)
        # Lot 22 (refus en clair) — le droit se dit en mots, jamais par le nom
        # de la permission ; le début de phrase est celui que l'écran affiche,
        # la fin dit le geste à faire (phrase ENTIÈRE vérifiée).
        texte = reponse.data['derogation_electrique']
        self.assertEqual(
            texte,
            "Dérogation réservée aux approbateurs : demandez à quelqu'un qui "
            "a le droit d'approuver un calepinage de la poser.")
        self.assertNotIn('calepinage_approuver', texte)
        self.assertNotRegex(texte, r'[a-z]+_[a-z_]+')
        construire.assert_not_called()
        self.assertEqual(self._fil(self.calepinage), [])

    def test_terre_non_justifiee_bloque(self):
        ParametresCalepinage.objects.create(
            company=self.company,
            norme_electrique={'norme': 'nf_c_15_100'})
        conforme = self._produit(
            nom='Onduleur 45A', type_fiche='onduleur', ond_n_mppt=1,
            ond_mppt_v_min=160.0, ond_mppt_v_max=950.0,
            ond_v_max_abs=1100.0, ond_i_max_mppt_a=45.0,
            ond_isc_max_mppt_a=45.0, ond_ac_kw=10.0, ond_phases=3)
        calepinage = self._calepinage(conforme, lead=self.lead_2)
        reponse, construire = self._generer(self.api, calepinage)
        self.assertEqual(reponse.status_code, 409, reponse.data)
        codes = [b['code'] for b in reponse.data['electrique']['bloquants']]
        self.assertIn('TERRE_JUSTIFICATION_MANQUANTE', codes)
        self.assertNotIn(CODE_ISC, codes)
        construire.assert_not_called()

    def test_aucun_devis_cree_en_cas_de_refus(self):
        avant = Devis.objects.filter(company=self.company).count()
        reponse = self.api.post(_url(self.calepinage.pk, 'generer-devis'),
                                {}, format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertEqual(Devis.objects.filter(company=self.company).count(),
                         avant)
        self.calepinage.refresh_from_db()
        self.assertIsNone(self.calepinage.devis_id)
        self.assertEqual(self._fil(self.calepinage), [])
