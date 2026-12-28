"""ACAL36 (C-ACAL-115/114) — le contexte de conception du calepinage sert
``revision_possible`` et le devis lié (référence, statut, client) selon le
contrat ``calepinage_design_context.json``.

``revision_possible`` est LU sur ventes (``devis_modifiabilite`` →
``domain.modifiabilite.verdict``, réel) ; ``calepinage.devis_lie`` reprend le
bloc ``devis`` du contexte ventes. Aucun mock : APIClient réel, base réelle.
"""
from __future__ import annotations

import json
import unittest
from pathlib import Path
from types import SimpleNamespace

from apps.calepinage.models import Calepinage
from apps.crm.models import Client, Lead
from apps.ventes.models import Devis

from .test_api_liste import BaseApiCalepinage, url_detail

CONTRAT = json.loads(
    (Path(__file__).resolve().parent.parent / 'contract_samples'
     / 'calepinage_design_context.json').read_text(encoding='utf-8'))

LAYOUT = {'schema_version': 2, 'result': {'panels': 12, 'kwc': 8.64}}


def url_contexte(pk):
    return f'{url_detail(pk)}design-context/'


class ContexteDevisLieTest(BaseApiCalepinage):

    def setUp(self):
        super().setUp()
        self.client_lie = Client.objects.create(company=self.company,
                                                nom='Client ACAL36')
        self.lead_lie = Lead.objects.create(company=self.company,
                                            nom='Lead ACAL36')

    def _calepinage_lie(self, statut):
        devis = Devis.objects.create(
            company=self.company, client=self.client_lie, lead=self.lead_lie,
            reference=f'DEV-ACAL36-{statut}', statut=statut)
        calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead_lie.pk, devis=devis,
            titre=f'QA-ACAL36-{statut}', roof_layout=LAYOUT)
        return calepinage, devis

    def _contexte(self, calepinage):
        reponse = self.api.get(url_contexte(calepinage.pk))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def test_accepte_revision_possible_et_devis_lie(self):
        attendu = CONTRAT['exemple_accepte']
        calepinage, devis = self._calepinage_lie(Devis.Statut.ACCEPTE)
        contexte = self._contexte(calepinage)
        self.assertIs(contexte['revision_possible'], True)
        self.assertEqual(attendu['revision_possible'], True)
        devis_lie = contexte['calepinage']['devis_lie']
        self.assertEqual(sorted(devis_lie),
                         sorted(attendu['calepinage']['devis_lie']))
        self.assertEqual(devis_lie['id'], devis.pk)
        self.assertEqual(devis_lie['reference'], devis.reference)
        self.assertEqual(devis_lie['statut'], 'accepte')
        self.assertTrue(devis_lie['client_nom'])

    def test_brouillon_revision_impossible(self):
        calepinage, _devis = self._calepinage_lie(Devis.Statut.BROUILLON)
        contexte = self._contexte(calepinage)
        self.assertIs(contexte['revision_possible'],
                      CONTRAT['exemple']['revision_possible'])
        self.assertEqual(contexte['calepinage']['devis_lie']['statut'],
                         'brouillon')

    def test_r41_8_devis_lie_dit_s_il_est_a_jour(self):
        """R41-8 — ``devis_lie.a_jour`` = LE prédicat des deux empreintes (celui de
        ``resultat.conception.devis_lie.a_jour``) : vrai quand le devis porte la pose enregistrée,
        faux quand elle a divergé, ``None`` sans empreinte. Rien n'est écrit sur le devis."""
        calepinage, devis = self._calepinage_lie(Devis.Statut.BROUILLON)
        Devis.objects.filter(pk=devis.pk).update(layout_hash='')
        Calepinage.objects.filter(pk=calepinage.pk).update(layout_hash='')
        self.assertIsNone(self._contexte(calepinage)['calepinage']['devis_lie']['a_jour'])
        Devis.objects.filter(pk=devis.pk).update(layout_hash='a' * 64)
        avant = Devis.objects.filter(pk=devis.pk).values().get()
        Calepinage.objects.filter(pk=calepinage.pk).update(layout_hash='a' * 64)
        self.assertIs(self._contexte(calepinage)['calepinage']['devis_lie']['a_jour'], True)
        Calepinage.objects.filter(pk=calepinage.pk).update(layout_hash='b' * 64)
        self.assertIs(self._contexte(calepinage)['calepinage']['devis_lie']['a_jour'], False)
        self.assertEqual(Devis.objects.filter(pk=devis.pk).values().get(), avant)

    def _decable(self, statut, source='calepinage_enregistre', retires=1):
        """Rejeu 16 — devis chiffré sur la POSE (base rangée de la simulation, 12 modules posés,
        tous raccordés), puis ``retires`` modules décâblés : la simulation rangée les met « hors
        chaîne » et sa production baisse ; l'empreinte imprimée (sans câblage) ne bouge pas."""
        from apps.ventes.services import layout_hash

        calepinage, devis = self._calepinage_lie(statut)
        empreinte = layout_hash(LAYOUT)  # la VRAIE empreinte imprimée de la pose, des deux côtés
        base = {'kwh_kwc_annuel': 1660.0, 'kwh_kwc_mensuel': [138.3] * 12,
                'pertes_incluses': True, 'source': source}
        Devis.objects.filter(pk=devis.pk).update(layout_hash=empreinte, roof_layout=LAYOUT, etude_params={
            'etude_horaire': {'base_production': base, 'annuel': {'production_kwh': 14342.0}}})
        Calepinage.objects.filter(pk=calepinage.pk).update(layout_hash=empreinte, resultat={'production': {
            'total': {'kwc': 7.92, 'p50_kwh': 13147.0}, 'hors_chaine': {'modules': retires, 'p50_kwh': None}}})
        calepinage.refresh_from_db()
        devis.refresh_from_db()
        return calepinage, devis

    def _trois_lecteurs(self, calepinage, devis):
        """Les trois ``a_jour`` servis : contexte de conception, résultat, badge de la fiche."""
        from apps.calepinage.services.equipements import devis_lie_et_pose
        from apps.ventes.selectors_calepinage import calepinage_du_devis

        return (self._contexte(calepinage)['calepinage']['devis_lie']['a_jour'],
                devis_lie_et_pose(calepinage)['a_jour'], calepinage_du_devis(devis)['a_jour'])

    def test_rejeu16_un_module_decable_apres_le_devis_n_est_plus_a_jour(self):
        """Rejeu 16 — devis chiffré sur la pose (17 533 kWh), un module décâblé ensuite (16 364 kWh) :
        l'en-tête disait « Devis à jour » (empreintes égales, câblage ignoré). Les trois lecteurs
        disent ``False`` par LA règle ``devis_a_jour`` ; tous raccordés : ``True``. Rien n'est écrit.
        Mutant « câblage retiré de la comparaison » (``devis_a_jour`` = ``_conception_a_jour``) : rouge."""
        calepinage, devis = self._decable(Devis.Statut.BROUILLON)
        avant = Devis.objects.filter(pk=devis.pk).values().get()
        self.assertEqual(self._trois_lecteurs(calepinage, devis), (False, False, False))
        Calepinage.objects.filter(pk=calepinage.pk).update(resultat={'production': {
            'total': {'kwc': 8.64, 'p50_kwh': 14342.0}, 'hors_chaine': {'modules': 0, 'p50_kwh': None}}})
        calepinage.refresh_from_db()
        self.assertEqual(self._trois_lecteurs(calepinage, devis), (True, True, True))
        self.assertEqual(Devis.objects.filter(pk=devis.pk).values().get(), avant)

    def test_d_acal_275_brouillon_range_tous_raccordes_a_resynchroniser_puis_a_jour_apres(self):
        """D-ACAL-275 — 15 panneaux posés (pans du document : 9 kWc), 14 raccordés (P50 16 363,8). Le
        brouillon rangé sur la pose TOUS raccordés (17 532,7 kWh, 1 948,1 kWh/kWc) : « à rejouer » pour
        les trois lecteurs. Resynchronisé sur la pose servie depuis ACAL2023 (P50 sur le kWc POSÉ,
        1 818,2 kWh/kWc, source pose) : à jour — jamais « à rejouer » à vie. Mutant « règle du compte
        seule » (1/15 > 2 %) : le brouillon resynchronisé reste faux, rouge."""
        from apps.ventes.services import layout_hash

        layout = {'version': 2, 'panelWatt': 600, 'zones': [{'id': 'zA', 'label': 'zA', 'geometry': {
            'count': 15, 'kwc': 9.0, 'azimuthDeg': 180.0, 'tiltDeg': 25.0}}]}
        calepinage, devis = self._calepinage_lie(Devis.Statut.BROUILLON)
        empreinte = layout_hash(layout)
        Calepinage.objects.filter(pk=calepinage.pk).update(layout_hash=empreinte, roof_layout=layout, resultat={
            'pose': {'total_modules': 15, 'kwc': 9.0}, 'production': {
                'total': {'kwc': 8.4, 'p50_kwh': 16363.8}, 'hors_chaine': {'modules': 1, 'p50_kwh': 1168.9}}})
        calepinage.refresh_from_db()
        for kwh_kwc, attendu in ((round(17532.7 / 9.0, 1), False), (round(16363.8 / 9.0, 1), True)):
            with self.subTest(kwh_kwc=kwh_kwc):
                base = {'kwh_kwc_annuel': kwh_kwc, 'kwh_kwc_mensuel': [kwh_kwc / 12] * 12,
                        'pertes_incluses': True, 'source': 'calepinage_enregistre'}
                Devis.objects.filter(pk=devis.pk).update(layout_hash=empreinte, roof_layout=layout, etude_params={
                    'etude_horaire': {'base_production': base,
                                      'annuel': {'production_kwh': round(kwh_kwc * 9.0, 1)}}})
                devis.refresh_from_db()
                self.assertEqual(self._trois_lecteurs(calepinage, devis), (attendu,) * 3)

    def test_rejeu16_ordre_inverse_non_prouve_le_verdict_de_la_pose_reste(self):
        """Rejeu 16 — décâblé AVANT le devis : sa base rangée n'est pas celle de la pose (la pose
        partiellement raccordée ne peut pas la ranger) ; l'ordre n'étant pas prouvé, le câblage ne dit
        rien et ``a_jour`` reste le verdict des empreintes tant que les productions concordent.
        P94-01 : le brouillon annonce 14 342 kWh, la simulation 13 147 : ``False``, quelle que soit la
        source de sa base. Empreintes différentes : ``False`` comme avant."""
        calepinage, devis = self._decable(Devis.Statut.BROUILLON, source='ville')
        self.assertEqual(self._trois_lecteurs(calepinage, devis), (False, False, False))
        Devis.objects.filter(pk=devis.pk).update(etude_params={
            'etude_horaire': {**devis.etude_params['etude_horaire'], 'annuel': {'production_kwh': 13147.0}}})
        devis.refresh_from_db()
        self.assertEqual(self._trois_lecteurs(calepinage, devis), (True, True, True))
        Calepinage.objects.filter(pk=calepinage.pk).update(layout_hash='b' * 64)
        calepinage.refresh_from_db()
        self.assertEqual(self._trois_lecteurs(calepinage, devis), (False, False, False))

    def test_rejeu16_envoye_ou_accepte_dit_l_ecart_et_la_resynchro_ne_change_rien(self):
        """Rejeu 16 — un devis ENVOYÉ ou ACCEPTÉ dont un module a été décâblé : ``a_jour`` faux (il le
        dit), et « Resynchroniser » (le chemin existant) ne change aucun de ses chiffres : accepté refusé
        (409), envoyé « inchangé » (même empreinte imprimée : aucune écriture, études non refaites)."""
        for statut in (Devis.Statut.ENVOYE, Devis.Statut.ACCEPTE):
            with self.subTest(statut=statut):
                calepinage, devis = self._decable(statut)
                avant = Devis.objects.filter(pk=devis.pk).values().get()
                lignes = list(devis.lignes.values())
                self.assertEqual(self._trois_lecteurs(calepinage, devis), (False, False, False))
                reponse = self.api.post(f'{url_detail(calepinage.pk)}sync-devis/', {}, format='json')
                self.assertIn(reponse.status_code, (200, 409), reponse.data)  # envoyé : 200 « inchangé »
                self.assertIs(reponse.data.get('inchange', True), True, reponse.data)
                self.assertEqual(Devis.objects.filter(pk=devis.pk).values().get(), avant)
                self.assertEqual(list(devis.lignes.values()), lignes)

    def test_sans_devis_cles_presentes_a_null(self):
        attendu = CONTRAT['exemple_sans_devis']
        nu = Calepinage.objects.create(company=self.company,
                                       client=self.client_lie,
                                       titre='QA-ACAL36-nu')
        contexte = self._contexte(nu)
        self.assertIn('revision_possible', contexte)
        self.assertIs(contexte['revision_possible'],
                      attendu['revision_possible'])
        self.assertIn('devis_lie', contexte['calepinage'])
        self.assertIsNone(contexte['calepinage']['devis_lie'])
        # Les sept clés historiques restent toutes présentes.
        for cle in ('calepinage', 'geometrie', 'cible', 'carte', 'modifiable',
                    'raison_lecture_seule', 'avertissements'):
            self.assertIn(cle, contexte)


def _contrat_retenue():
    return json.loads((Path(__file__).resolve().parent.parent / 'contract_samples'
                       / 'calepinage_conception_retenue.json').read_text(encoding='utf-8'))


class _DevisDeuxOptions(BaseApiCalepinage):
    """ACAL1950 — un devis « Les deux » à deux comptes de panneaux : onduleur
    réseau dans l'option sans, hybride + batterie dans l'option avec (même
    fabrique que ``apps/ventes/tests/test_ctx3d_cible_avec.py``)."""

    PRODUITS = (('PAN', 'Panneau Jinko 715W'),
                ('ONDR', 'Onduleur réseau Huawei 20kW Triphasé'),
                ('ONDH', 'Onduleur hybride Deye 20kW Triphasé'),
                ('BAT', 'Batterie Dyness 10 kWh'))

    def setUp(self):
        from decimal import Decimal

        from apps.stock.models import Produit

        super().setUp()
        self.client_lie = Client.objects.create(company=self.company, nom='Client ACAL1950')
        self.lead_lie = Lead.objects.create(company=self.company, nom='Lead ACAL1950')
        self.produits = {cle: Produit.objects.create(
            company=self.company, nom=nom, sku=f'ACAL1950-{cle}',
            prix_vente=Decimal('1100'), quantite_stock=50)
            for cle, nom in self.PRODUITS}
        self.compteur = 0

    def _devis(self, lignes, statut='envoye', mode='residentiel', **extra):
        from decimal import Decimal

        self.compteur += 1
        devis = Devis.objects.create(
            company=self.company, client=self.client_lie, lead=self.lead_lie,
            reference=f'DEV-ACAL1950-{self.compteur * 10}', statut=statut,
            mode_installation=mode, **extra)
        for cle, quantite, variante in lignes:
            produit = self.produits[cle]
            devis.lignes.create(produit=produit, designation=produit.nom,
                                quantite=Decimal(str(quantite)),
                                prix_unitaire=Decimal('1100'), variante=variante)
        return devis

    def _les_deux(self, recommandee=None, etude=None, **extra):
        params = {'scenario': 'Les deux (Sans + Avec)', **(etude or {})}
        if recommandee:
            params['recommended_option'] = recommandee
        return self._devis(
            [('PAN', 35, 'sans'), ('PAN', 48, 'avec'), ('ONDR', 1, 'sans'),
             ('ONDH', 1, 'avec'), ('BAT', 1, 'avec')],
            etude_params=params, **extra)


class ConceptionRetenueTest(_DevisDeuxOptions):
    """ACAL1950 — le devis dit sa conception retenue (sélecteur ventes réel)."""

    @staticmethod
    def _lire(devis):
        from apps.ventes.selectors_calepinage import conception_retenue_du_devis

        return conception_retenue_du_devis(devis)

    def test_recommandee_sans_rend_l_option_sans_et_ses_quantites(self):
        devis = self._les_deux('Sans batterie', etude={
            'etude_horaire': {'annuel': {'production_kwh': 60000}},
            'etude_horaire_sans': {'annuel': {'production_kwh': 41250}}})
        lu = self._lire(devis)
        self.assertEqual(sorted(lu), sorted(_contrat_retenue()['exemple']))
        self.assertEqual((lu['option'], lu['deux_options'], lu['recu']), ('sans', True, True))
        self.assertEqual(lu['module']['quantite'], 35)
        self.assertEqual(lu['module']['produit'], self.produits['PAN'].pk)
        self.assertEqual(lu['module']['watt'], 715.0)
        self.assertEqual([(o['produit'], o['quantite']) for o in lu['onduleurs']],
                         [(self.produits['ONDR'].pk, 1)])
        # La conception électrique rangée décrit l'option « avec » : jamais servie pour « sans ».
        self.assertIsNone(lu['chaines'])
        self.assertEqual((lu['production_annuelle_kwh'], lu['production_origine']),
                         (41250.0, 'etude_horaire_sans'))

    def test_recommandee_avec_rend_l_option_avec(self):
        devis = self._les_deux('Avec batterie', electrical_design={'chaines': [
            {'nb_modules': 12}, {'nb_modules': 12}, {'nb_modules': 12}, {'nb_modules': 12}]})
        lu = self._lire(devis)
        self.assertEqual((lu['option'], lu['module']['quantite']), ('avec', 48))
        self.assertEqual([o['produit'] for o in lu['onduleurs']], [self.produits['ONDH'].pk])
        self.assertEqual(lu['chaines'], {'nombre': 4, 'longueurs': [12, 12, 12, 12], 'longueur': 12})

    def test_option_unique_et_cle_absente_rend_null(self):
        devis = self._devis([('PAN', 10, ''), ('ONDR', 1, '')], statut='brouillon')
        lu = self._lire(devis)
        self.assertEqual((lu['option'], lu['deux_options'], lu['recu']), ('sans', False, False))
        self.assertEqual(lu['module']['quantite'], 10)
        self.assertIsNone(lu['chaines'])
        self.assertIsNone(lu['production_annuelle_kwh'])
        self.assertIsNone(lu['production_origine'])
        self.assertIsNone(self._lire(None))
        self.assertIsNone(_contrat_retenue()['exemple_vide'])

    def test_c_i_lit_le_bilan_du_moteur(self):
        devis = self._devis([('PAN', 35, ''), ('ONDR', 1, '')], mode='commercial',
                            etude_params={'etude_ci': {'bilan': {'production_kwh': 95425}}})
        lu = self._lire(devis)
        self.assertEqual((lu['production_annuelle_kwh'], lu['production_origine']),
                         (95425.0, 'etude_ci'))

    def test_acal1613_couverture_lue_du_devis_fige(self):
        # NON JOUÉ ICI (base PostgreSQL) — 10 panneaux 715 W = 7,15 kWc, le bloc horaire de cette puissance.
        devis = self._devis([('PAN', 10, ''), ('ONDR', 1, '')], etude_params={
            'etude_horaire': _bloc_horaire(kwc=7.15, sans=0.4234)})
        self.assertEqual(self._lire(devis)['couverture_pct'], 42)
        ci = self._devis([('PAN', 35, ''), ('ONDR', 1, '')], mode='commercial', etude_params={
            'etude_ci': {'bilan': {'taux_couverture': 0.7281, 'taux_autoconso': 0.9}}})
        self.assertEqual(self._lire(ci)['couverture_pct'], _contrat_retenue()['exemple']['couverture_pct'])


def _bloc_horaire(kwc=8.0, sans=0.4234, avec=0.6151):
    """ACAL1613 — un bloc ``etude_horaire`` LISIBLE par le moteur du devis (12 mois, économies > 0)."""
    mois = [{'economie_sans_mad': 100, 'economie_avec_mad': 150} for _ in range(12)]
    return {'kwc': kwc, 'mois': mois, 'annuel': {
        'production_kwh': 12000, 'consommation_kwh': 9000, 'economie_sans_mad': 1200,
        'economie_avec_mad': 1800, 'couverture_sans': sans, 'couverture_avec': avec}}


class CouvertureAnnonceeDuDevisTest(unittest.TestCase):
    """ACAL1613 — la part couverte que le devis IMPRIME, lue dans son étude rangée (sélecteur ventes, sans base)."""

    @staticmethod
    def _lire(mode, etude, option='sans', divergent=False, kwc=8.0):
        from apps.ventes.selectors_calepinage import couverture_annoncee_du_devis

        return couverture_annoncee_du_devis(SimpleNamespace(mode_installation=mode), etude, option, divergent, kwc)

    def test_residentiel_la_part_de_l_option_telle_qu_imprimee(self):
        etude = {'etude_horaire': _bloc_horaire()}
        self.assertEqual((self._lire('residentiel', etude, 'sans'), self._lire('residentiel', etude, 'avec')),
                         (42, 62))
        # avec ≥ sans (invariant du moteur du devis) ; plancher 1 %, entier comme sur le PDF.
        self.assertEqual(self._lire('residentiel', {'etude_horaire': _bloc_horaire(sans=0.5, avec=0.3)}, 'avec'), 50)
        self.assertEqual(self._lire('residentiel', {'etude_horaire': _bloc_horaire(sans=0.004)}), 1)
        self.assertEqual(self._lire('residentiel', {'etude_horaire': _bloc_horaire()}, kwc=8.1), 42)  # à 2 % près

    def test_residentiel_aucune_part_lisible_sans_recalcul_vaut_none(self):
        bloc = _bloc_horaire()
        for etude, option, divergent, kwc in (
                ({}, 'sans', False, 8.0),
                ({'etude_horaire': bloc}, 'sans', False, 10.0),  # bloc d'une autre puissance
                ({'etude_horaire': bloc}, 'sans', False, None),  # puissance de l'option inconnue
                ({'etude_horaire': _bloc_horaire(sans=None)}, 'sans', False, 8.0),
                ({'etude_horaire': _bloc_horaire(sans=1.4)}, 'sans', False, 8.0),
                ({'etude_horaire': dict(bloc, mois=bloc['mois'][:11])}, 'sans', False, 8.0),
                ({'etude_horaire': bloc}, 'sans', True, 8.0)):  # deux options à comptes différents
            with self.subTest(etude=sorted(etude), option=option, divergent=divergent, kwc=kwc):
                self.assertIsNone(self._lire('residentiel', etude, option, divergent, kwc))

    def test_c_i_le_bilan_au_dixieme_et_agricole_rien(self):
        etude = {'etude_ci': {'taille': {'retenue_kwc': 25.0},
                              'bilan': {'taux_couverture': 0.7281, 'taux_autoconso': 0.9},
                              'option_avec': {'kwc': 34.3, 'bilan': {'taux_couverture': 0.85,
                                                                     'taux_autoconso': 0.95}}}}
        self.assertEqual(self._lire('commercial', etude, 'sans', kwc=25.025),
                         _contrat_retenue()['exemple']['couverture_pct'])
        self.assertEqual(self._lire('industriel', etude, 'avec', kwc=34.32), 85.0)
        self.assertIsNone(self._lire('commercial', etude, 'sans', kwc=40.0))  # étude d'une autre puissance
        self.assertIsNone(self._lire('commercial', {'etude_ci': {'bilan': {'taux_couverture': 0.7}}}))
        self.assertIsNone(self._lire('commercial', {}))
        self.assertIsNone(self._lire('agricole', etude))


class CibleOptionRetenueTest(_DevisDeuxOptions):
    """ACAL1951 généralisé par ACAL2012 — la cible de l'atelier suit l'option que la
    CONCEPTION retient (plus le devis lié), et l'enregistrement du dessin range l'option
    que le devis lié visait."""

    def _calepinage(self, devis):
        return Calepinage.objects.create(
            company=self.company, lead_id=self.lead_lie.pk, devis=devis,
            titre='QA-ACAL1951')

    def _cible(self, calepinage):
        reponse = self.api.get(url_contexte(calepinage.pk))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data['cible']

    # ACAL2012 (D-ACAL-97) — réalignés : l'option et la taille sont celles de la CONCEPTION
    # courante du lead, plus celles que le devis lié recommande.
    def test_devis_recommande_avec_la_cible_suit_la_conception(self):
        from .test_acal_cible_lead import ranger_conception

        ranger_conception(lead=self.lead_lie, nb=35, avec=48, option='sans')
        cible = self._cible(self._calepinage(self._les_deux('Avec batterie')))
        self.assertEqual((cible['panneaux'], cible['option'], cible['source']), (35, 'sans', 'factures'))
        self.assertFalse(cible['batterie'])

    def test_devis_recommande_sans_la_cible_suit_la_conception(self):
        from .test_acal_cible_lead import ranger_conception

        ranger_conception(lead=self.lead_lie, nb=35, avec=48, option='avec')
        cible = self._cible(self._calepinage(self._les_deux('Sans batterie')))
        self.assertEqual((cible['panneaux'], cible['option']), (48, 'avec'))
        self.assertTrue(cible['batterie'])
        self.assertIn('option', CONTRAT['exemple']['cible'])

    def test_sans_devis_aucune_option(self):
        cible = self._cible(Calepinage.objects.create(
            company=self.company, lead_id=self.lead_lie.pk, titre='QA-ACAL1951-lead'))
        self.assertIsNotNone(cible)
        self.assertNotEqual(cible['source'], 'devis')
        self.assertIsNone(cible['option'])

    def test_l_enregistrement_range_l_option_visee(self):
        """ACAL2025 — l'option rangée est celle de la CONCEPTION (« avec »), plus celle que
        les lignes du devis recommandent (« sans »)."""
        from apps.calepinage.services.devis_retenu import CLE_OPTION_DESSINEE

        from .test_acal_cible_lead import ranger_conception

        ranger_conception(lead=self.lead_lie, nb=35, avec=48, option='avec')
        calepinage = self._calepinage(self._les_deux('Sans batterie', statut='brouillon'))
        url = f'{url_detail(calepinage.pk)}layout/'
        reponse = self.api.post(url, {'schema_version': 2, 'zones': []}, format='json',
                                HTTP_IF_MATCH='""')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        calepinage.refresh_from_db()
        self.assertEqual(calepinage.resultat[CLE_OPTION_DESSINEE],
                         {'devis': calepinage.devis_id, 'option': 'avec'})


class LignesDuDevisPlusSourceTest(_DevisDeuxOptions):
    """ACAL2025 (C4-E8) — la cible et le matériel du calepinage viennent de la conception : la
    conception retenue du DEVIS (ses lignes) n'est plus lue pour l'une ni pour l'autre, et les
    deux lecteurs morts (``_produits_du_devis``, ``produits_retenus``) n'existent plus."""

    def test_cible_et_materiel_sans_lire_les_lignes_du_devis(self):
        from unittest import mock

        from apps.calepinage.services import devis_retenu, electrique
        from apps.calepinage.services.devis import _cible_du_calepinage
        from apps.calepinage.services.modules_stock import modules_disponibles_du_calepinage

        from .test_acal_cible_lead import ranger_conception

        ranger_conception(lead=self.lead_lie, nb=35, option='sans')
        calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead_lie.pk,
                                               devis=self._les_deux('Avec batterie'), titre='QA-ACAL2025')
        with mock.patch('apps.ventes.selectors_calepinage.conception_retenue_du_devis',
                        side_effect=AssertionError('lignes du devis lues')) as lu, \
                mock.patch('apps.ventes.selectors_calepinage.conception_retenue_du_devis_id',
                           side_effect=AssertionError('lignes du devis lues')) as lu_id:
            self.assertEqual(_cible_du_calepinage(calepinage)['panneaux'], 35)
            electrique.resoudre_materiel(self.company, {}, calepinage=calepinage)
            modules_disponibles_du_calepinage(calepinage, [])  # ACAL2025 — l'ordre des modules
        self.assertEqual((lu.call_count, lu_id.call_count), (0, 0))
        self.assertFalse(hasattr(devis_retenu, 'module_retenu_du_devis'))
        self.assertFalse(hasattr(electrique, '_produits_du_devis'))  # mutant « rétabli » : rouge
        self.assertFalse(hasattr(devis_retenu, 'produits_retenus'))
        self.assertFalse(hasattr(devis_retenu, 'cible_de_l_option_retenue'))

    def test_lot94_changer_la_quantite_du_devis_ne_bouge_ni_la_cible_ni_le_materiel(self):
        """R1 (ACAL2025) — la preuve en direct, jouée par l'API : la quantité du devis lié change, la cible et le
        matériel servis à l'atelier restent les mêmes ; seul l'écart entre la conception et le devis bouge."""
        from apps.calepinage.services import electrique
        from apps.calepinage.services.devis_retenu import bloc_conception

        from .test_acal_cible_lead import ranger_conception

        ranger_conception(lead=self.lead_lie, nb=35, option='sans')
        devis = self._les_deux('Sans batterie')
        calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead_lie.pk, devis=devis,
                                               titre='QA-LOT94-R1')

        def lire():
            servi = Calepinage.objects.get(pk=calepinage.pk)
            contexte = self.api.get(url_contexte(calepinage.pk))
            self.assertEqual(contexte.status_code, 200, contexte.data)
            ecarts = (bloc_conception(servi)['devis_envoye'] or {}).get('ecart_devis') or []
            return ((contexte.data['cible'], electrique.resoudre_materiel(self.company, {}, calepinage=servi)),
                    {e['valeur']: e for e in ecarts}.get('nb_panneaux'))

        source, ecart = lire()
        self.assertEqual(source[0]['panneaux'], 35)
        lignes = [ligne for ligne in devis.lignes.all() if 'anneau' in ligne.designation]
        self.assertTrue(lignes)
        for ligne in lignes:
            type(ligne).objects.filter(pk=ligne.pk).update(quantite=21)
        source_apres, ecart_apres = lire()
        self.assertEqual(source_apres, source)
        self.assertNotEqual(ecart_apres, ecart)
        self.assertEqual((ecart_apres['devis'], ecart_apres['conception']), (21, 35))

    def test_lot90_l_onduleur_de_la_conception_ne_lit_pas_le_devis_lie(self):
        """Lot 90, A7 (ACAL2025, D-ACAL-362) — le chemin de l'ONDULEUR, pose enregistrée comprise : la
        conception en donne un ⇒ le devis lié n'est pas lu. Sans onduleur dans la conception, et là seulement,
        le lecteur commun est appelé : l'exception R92-12 inscrite."""
        from unittest import mock

        from apps.calepinage.services import electrique
        from apps.stock.models import FicheTechnique, Produit

        from .test_acal_cible_lead import ranger_conception

        produit = Produit.objects.create(company=self.company, nom='Onduleur 20 kW', sku='LOT90-A7', prix_vente=0)
        FicheTechnique.objects.create(company=self.company, produit=produit,
                                      type_fiche='onduleur')
        pose = {'schema_version': 2, 'zones': [{'id': 'a', 'geometry': {'count': 35}}]}
        porte = {'produit': produit.pk, 'designation': produit.nom, 'quantite': 1}
        for onduleur, lectures in ((porte, 0), (None, 1)):
            with self.subTest(onduleur=bool(onduleur)):
                ranger_conception(lead=self.lead_lie, nb=35, option='sans', onduleur=onduleur)
                calepinage = Calepinage.objects.create(
                    company=self.company, lead_id=self.lead_lie.pk, devis=self._les_deux('Sans batterie'),
                    titre='QA-LOT90-A7-%d' % lectures, roof_layout=pose)
                with mock.patch('apps.ventes.selectors_calepinage.conception_retenue_du_devis_id',
                                return_value={'module': {'quantite': 35}, 'onduleurs': [porte]}) as lu:
                    servi = electrique.resoudre_materiel(self.company, {}, calepinage=calepinage)
                self.assertEqual(servi['produits']['onduleur'], produit.pk)
                self.assertEqual(lu.call_count, lectures)

    def test_lot90_les_lecteurs_du_devis_retenu_sont_ceux_de_la_tache(self):
        """Lot 90, A7, puis lot 93, G4 (ACAL2025) — la liste EXACTE de qui, dans tout le backend Django, lit la
        conception retenue du DEVIS (D-ACAL-235, D-ACAL-362, D-ACAL-396). Un lecteur de plus, même par un
        import renommé, fait rougir ce test : le devis se lit comme document, jamais comme source."""
        import ast

        racine = Path(__file__).resolve().parents[3]
        # Les PORTES : elles relaient la lecture ou choisissent quel devis lire, leurs appelants sont les lecteurs.
        portes = {'conception_retenue_du_devis', 'conception_retenue_du_devis_id', 'conception_retenue',
                  'conception_retenue_du_devis_precharge', 'conception_retenue_par_id',
                  'conception_retenue_prechargee', 'conception_du_devis_lie',
                  '_devis_recu_du_calepinage', '_devis_recu_de_la_chaine', '_devis_recu_du_lead'}

        def nomme_une_porte(noeud):
            if isinstance(noeud, ast.alias):
                return noeud.name in portes
            return isinstance(noeud, (ast.Name, ast.Attribute)) and getattr(
                noeud, 'id', getattr(noeud, 'attr', '')) in portes

        lecteurs = set()
        for fichier in racine.rglob('*.py'):
            if {'tests', 'migrations'} & set(fichier.relative_to(racine).parts):
                continue
            texte = fichier.read_text(encoding='utf-8')
            if not any(porte in texte for porte in portes):
                continue
            for bloc in ast.parse(texte).body:
                fonctions = [n for n in ast.walk(bloc) if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]
                for lecteur in fonctions or [bloc]:
                    nom = getattr(lecteur, 'name', '<module>')
                    if nom not in portes and any(map(nomme_une_porte, ast.walk(lecteur))):
                        lecteurs.add('%s::%s' % (fichier.stem, nom))
        self.assertEqual(lecteurs, {
            # la comparaison du devis à la pose ou à la conception du lead
            'ecart_devis::_ecart_devis_et_motif', 'ecart_devis::_devis_du_dossier',
            'selectors_conception::ecart_devis', 'selectors_conception::_suivi_des_devis',
            # le devis REÇU par le client
            'devis_retenu::bloc_devis_retenu', 'devis_retenu::bloc_production_devis',
            'devis_retenu::bloc_couverture_devis', 'devis_retenu::_devis_envoye_lie',
            'pret_a_envoyer::controles_electriques',
            # le devis NOMMÉ ou JUGÉ pour lui-même : sa production imprimée, son propre module, la commande de liste
            'presentation_compacte::_production_du_devis_lie', 'selectors::_module_du_devis',
            'lister_devis_deux_productions::_lignes_du_devis',
            # la seule exception de source, inscrite (D-ACAL-362)
            'devis_apercu::onduleur_du_calepinage_lie'})


class ResultatsDeLaConceptionTest(_DevisDeuxOptions):
    """ACAL2015 (C4-E5, D-ACAL-96) — ``conception`` de ``GET resultat/`` : UN chiffre de
    production (celui de la conception courante) ; un devis lié REÇU par le client
    (envoyé) est nommé avec l'écart que ventes sert (``ecart_devis``), jamais modifié ;
    un brouillon ou l'absence de devis ne nomment rien d'autre."""

    def setUp(self):
        super().setUp()
        from .test_acal_cible_lead import ranger_conception

        self.version = ranger_conception(lead=self.lead_lie, nb=48, watt=715, option='sans')
        self.attendu = self.version.valeurs['sans']['production_annuelle']['valeur']

    def _bloc(self, devis=None):
        from apps.calepinage.services.devis_retenu import bloc_conception

        return bloc_conception(Calepinage.objects.create(
            company=self.company, lead_id=self.lead_lie.pk, devis=devis, titre='QA-ACAL2015'))

    def test_t4_x5_004_le_devis_envoye_du_lead_non_lie_est_nomme(self):
        """T4-X5-004 — le devis automatique du lead a été ENVOYÉ sans lien au calepinage : le
        calepinage du lead le nomme quand même, avec l'écart que ventes sert (« Réviser le
        devis » possible) ; la production comparée est celle du devis ; le devis n'est pas touché."""
        from django.utils import timezone

        from apps.calepinage.services.devis_retenu import bloc_conception, bloc_production_devis

        devis = self._les_deux('Sans batterie', etude={'etude_horaire_sans': {
            'annuel': {'production_kwh': 6047.0}}}, date_envoi=timezone.now())
        avant = Devis.objects.filter(pk=devis.pk).values().get()
        calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead_lie.pk,
                                               titre='QA-T4-X5-004')  # aucun devis lié
        envoye = bloc_conception(calepinage)['devis_envoye']
        self.assertEqual((envoye['devis'], envoye['reference']), (devis.pk, devis.reference))
        ecarts = {e['valeur']: e for e in envoye['ecart_devis']}
        self.assertEqual((ecarts['nb_panneaux']['devis'], ecarts['nb_panneaux']['conception']), (35, 48))
        self.assertTrue(ecarts['nb_panneaux']['reviser_possible'])
        self.assertEqual(bloc_production_devis(calepinage)['devis'], devis.pk)
        self.assertEqual(Devis.objects.filter(pk=devis.pk).values().get(), avant)

    def test_r27_2_brouillon_lie_le_devis_envoye_du_meme_calepinage_reste_nomme(self):
        """R27-2 — le calepinage était lié au devis ENVOYÉ (6 157 kWh), puis « Réviser le
        devis » l'a re-lié à la V2 brouillon : l'étape Résultats taisait l'envoyé. Voulu :
        l'envoyé du MÊME calepinage (chaîne de révision du devis lié, jamais le seul lead) est
        nommé avec sa production, et la version plus récente est dite (aucune 2e révision).
        Un second calepinage ouvert du lead ne change rien. Le devis envoyé n'est pas touché."""
        from django.utils import timezone

        from apps.calepinage.services.devis_retenu import bloc_conception
        from apps.ventes.domain.revision import reviser_devis

        v1 = self._les_deux('Sans batterie', etude={'etude_horaire_sans': {
            'annuel': {'production_kwh': 6157.0}}}, date_envoi=timezone.now())
        calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead_lie.pk,
                                               devis=v1, titre='QA-R27-2')
        Calepinage.objects.create(company=self.company, lead_id=self.lead_lie.pk, titre='QA-R27-2-autre')
        with self.captureOnCommitCallbacks(execute=True):  # la re-liaison part après le commit
            v2 = reviser_devis(v1, user=self.user)
        calepinage.refresh_from_db()
        self.assertEqual((calepinage.devis_id, v2.statut), (v2.pk, 'brouillon'))
        avant = Devis.objects.filter(pk=v1.pk).values().get()
        envoye = bloc_conception(calepinage)['devis_envoye']
        self.assertIsNotNone(envoye)
        self.assertEqual((envoye['devis'], envoye['reference'], envoye['production_annuelle_kwh']),
                         (v1.pk, v1.reference, 6157.0))
        self.assertEqual(envoye['version_plus_recente'],
                         {'devis': v2.pk, 'reference': v2.reference, 'statut': 'brouillon'})
        self.assertEqual(Devis.objects.filter(pk=v1.pk).values().get(), avant)
        # Sans révision : l'envoyé lié n'a aucune version plus récente.
        Calepinage.objects.filter(pk=calepinage.pk).update(devis=None)
        seul = self._les_deux('Sans batterie', date_envoi=timezone.now())
        self.assertIsNone(self._bloc(seul)['devis_envoye']['version_plus_recente'])

    def test_r28_3_la_raison_de_l_ecart_est_servie_meme_avec_une_version_plus_recente(self):
        """R28-3 (ACAL1956) — Résultats nomme le devis envoyé et sa production, mais ne disait pas
        POURQUOI la pose en donne une autre quand une version plus récente existe. Voulu : la raison
        SERVIE (une seule source, l'écran et le rapport), en mots simples : le compte de panneaux du
        devis envoyé face à celui de la pose (à défaut, de la conception du lead) ; même compte :
        aucune raison inventée. Le devis envoyé n'est pas touché."""
        from django.utils import timezone

        from apps.calepinage.services.devis_retenu import bloc_conception
        from apps.calepinage.services.rapport.production import html_de_section
        from apps.ventes.domain.revision import reviser_devis

        v1 = self._les_deux('Sans batterie', etude={'etude_horaire_sans': {
            'annuel': {'production_kwh': 6157.0}}}, date_envoi=timezone.now())
        calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead_lie.pk, devis=v1,
                                               titre='QA-R28-3', roof_layout={'version': 2, 'result': {'panels': 40}})
        with self.captureOnCommitCallbacks(execute=True):
            reviser_devis(v1, user=self.user)
        calepinage.refresh_from_db()
        avant = Devis.objects.filter(pk=v1.pk).values().get()
        envoye = bloc_conception(calepinage)['devis_envoye']
        self.assertIsNotNone(envoye['version_plus_recente'])
        self.assertEqual(envoye['raison_ecart'], {
            'panneaux_devis': 35, 'panneaux': 40, 'de': 'pose',
            'phrase': 'Pourquoi les chiffres diffèrent : le devis envoyé compte 35 panneaux, '
                      'votre pose en compte 40.'})
        resultat = {'conception': bloc_conception(calepinage), 'production': {'total': {'p50_kwh': 7000.0}}}
        self.assertIn('votre pose en compte 40', html_de_section({'resultat': resultat}))
        self.assertIn('your layout has 40', html_de_section({'resultat': resultat, 'langue': 'en'}))
        # Sans pose enregistrée : le compte de la conception du lead (48) ; même compte : aucune raison.
        Calepinage.objects.filter(pk=calepinage.pk).update(roof_layout={})
        calepinage.refresh_from_db()
        self.assertEqual(bloc_conception(calepinage)['devis_envoye']['raison_ecart']['phrase'],
                         'Pourquoi les chiffres diffèrent : le devis envoyé compte 35 panneaux, '
                         'la conception du lead en compte 48.')
        Calepinage.objects.filter(pk=calepinage.pk).update(roof_layout={'version': 2, 'result': {'panels': 35}})
        calepinage.refresh_from_db()
        self.assertIsNone(bloc_conception(calepinage)['devis_envoye']['raison_ecart'])
        self.assertEqual(Devis.objects.filter(pk=v1.pk).values().get(), avant)

    def test_d_acal_109_les_phrases_du_materiel_designe_servies_telles_quelles(self):
        """D-ACAL-109 / D-ACAL-110 — ``designations`` : les phrases servies par ventes dont le
        champ est le matériel désigné (onduleur, module), dans leur ordre ; ``[]`` sinon."""
        self.assertEqual(self._bloc()['designations'], [])
        phrases = [{'code': 'option_materiel_du_moteur', 'champ': 'onduleur_produit', 'message': 'A'},
                   {'code': 'froid_suppose', 'champ': 'gps_lat', 'message': 'B'},
                   {'code': 'panneaux_au_module_designe', 'champ': 'module_produit', 'message': 'C'}]
        type(self.version).objects.filter(pk=self.version.pk).update(suppositions=phrases)
        self.assertEqual(self._bloc()['designations'], ['A', 'C'])

    def test_sans_devis_un_seul_chiffre(self):
        bloc = self._bloc()
        self.assertEqual((bloc['production_annuelle_kwh'], bloc['option'], bloc['devis_envoye']),
                         (self.attendu, 'sans', None))
        self.assertEqual(bloc['version'], self.version.version)

    def test_t4_x7_013_la_production_porte_sa_taille(self):
        """T4-X7-013 — la production servie va avec la taille de la MÊME option (48 × 715 W) :
        jamais une production lue ici et une taille lue sur une autre lecture."""
        bloc = self._bloc()
        table = self.version.valeurs['sans']
        self.assertEqual((bloc['puissance_kwc'], bloc['nb_panneaux']),
                         (table['puissance_kwc']['valeur'], 48))
        self.assertEqual(bloc['puissance_kwc'], round(48 * 715 / 1000, 2))

    def test_brouillon_un_seul_chiffre(self):
        bloc = self._bloc(self._les_deux('Sans batterie', statut='brouillon'))
        self.assertEqual((bloc['production_annuelle_kwh'], bloc['devis_envoye']), (self.attendu, None))

    def test_t4_x7_006_le_devis_lie_dit_s_il_porte_la_pose(self):
        """T4-X7-006 — après « Réviser le devis », la V2 (brouillon) liée ne porte pas la pose : le
        bloc la nomme (``devis_lie``) avec ``a_jour`` faux (empreintes différentes), vrai quand elles
        sont égales, ``None`` sans empreinte ; ``None`` sans devis lié. Rien n'est écrit."""
        self.assertIsNone(self._bloc()['devis_lie'])
        devis = self._les_deux('Sans batterie', statut='brouillon')
        Devis.objects.filter(pk=devis.pk).update(layout_hash='a' * 64)
        devis.refresh_from_db()
        avant = Devis.objects.filter(pk=devis.pk).values().get()
        from apps.calepinage.services.devis_retenu import bloc_conception

        # UN calepinage par devis (contrainte ``calepinage_un_par_devis``) : le même, dont l'empreinte change.
        calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead_lie.pk, devis=devis,
                                               titre='QA-T4-X7-006')
        lie = bloc_conception(calepinage)['devis_lie']
        self.assertEqual((lie['devis'], lie['reference'], lie['statut']), (devis.pk, devis.reference, 'brouillon'))
        self.assertIsNone(lie['a_jour'])  # le calepinage neuf n'a pas d'empreinte : inconnu, jamais « périmé »
        Calepinage.objects.filter(pk=calepinage.pk).update(layout_hash='b' * 64)
        calepinage.refresh_from_db()
        self.assertIs(bloc_conception(calepinage)['devis_lie']['a_jour'], False)
        Calepinage.objects.filter(pk=calepinage.pk).update(layout_hash='a' * 64)
        calepinage.refresh_from_db()
        self.assertIs(bloc_conception(calepinage)['devis_lie']['a_jour'], True)
        self.assertEqual(Devis.objects.filter(pk=devis.pk).values().get(), avant)

    def test_envoye_nomme_le_devis_et_l_ecart_sans_le_toucher(self):
        from django.utils import timezone

        devis = self._les_deux('Sans batterie', etude={'etude_horaire_sans': {
            'annuel': {'production_kwh': 6047.0}}}, date_envoi=timezone.now())
        avant = Devis.objects.filter(pk=devis.pk).values().get()
        bloc = self._bloc(devis)
        envoye = bloc['devis_envoye']
        self.assertEqual((envoye['devis'], envoye['reference'], envoye['statut']),
                         (devis.pk, devis.reference, 'envoye'))
        self.assertEqual(envoye['envoye_le'], devis.date_envoi.isoformat())
        ecarts = {e['valeur']: e for e in envoye['ecart_devis']}
        self.assertEqual((ecarts['nb_panneaux']['devis'], ecarts['nb_panneaux']['conception']), (35, 48))
        self.assertTrue(ecarts['nb_panneaux']['reviser_possible'])
        self.assertEqual(ecarts['production_annuelle']['devis'], 6047)
        self.assertEqual(bloc['production_annuelle_kwh'], self.attendu)
        self.assertEqual(Devis.objects.filter(pk=devis.pk).values().get(), avant)

    def test_m2_le_devis_envoye_sert_sa_propre_production_et_son_option(self):
        """Relecture E5 M2 — ``devis_envoye`` porte la production et l'option que le
        DEVIS a rangées (jamais celles de la conception) : devis « avec » (60 000 kWh),
        conception « sans » ; un devis sans production rangée sert ``None``. Rien
        n'est écrit sur le devis. Mutant « option de la conception » : 'sans'."""
        from django.utils import timezone

        devis = self._les_deux('Avec batterie', etude={'etude_horaire': {'annuel': {'production_kwh': 60000}}},
                               date_envoi=timezone.now())
        avant = Devis.objects.filter(pk=devis.pk).values().get()
        envoye = self._bloc(devis)['devis_envoye']
        contrat = json.loads((Path(__file__).resolve().parent.parent / 'contract_samples'
                              / 'calepinage_resultat.json').read_text(encoding='utf-8'))
        self.assertEqual(sorted(envoye), sorted(contrat['acal2015_conception']['devis_envoye']))
        self.assertEqual((envoye['option'], envoye['production_annuelle_kwh']), ('avec', 60000.0))
        self.assertEqual(Devis.objects.filter(pk=devis.pk).values().get(), avant)
        sans_production = self._bloc(self._les_deux('Sans batterie', date_envoi=timezone.now()))['devis_envoye']
        self.assertEqual((sans_production['option'], sans_production['production_annuelle_kwh']), ('sans', None))

    def test_servi_par_get_resultat_et_contrat(self):
        calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead_lie.pk,
                                               titre='QA-ACAL2015-get')
        reponse = self.api.get(f'{url_detail(calepinage.pk)}resultat/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        contrat = json.loads((Path(__file__).resolve().parent.parent / 'contract_samples'
                              / 'calepinage_resultat.json').read_text(encoding='utf-8'))
        self.assertEqual(sorted(reponse.data['conception']), sorted(contrat['acal2015_conception']))
        self.assertIn('conception', contrat['exemple'])


class ApresGenererDevisTest(BaseApiCalepinage):
    """ACAL1957 (moitié serveur) — après « Générer le devis » (POST réel, catalogue
    semé, aucun mock), le design-context relu ne dit plus « Aucune ligne de
    panneau » ; la cible reste celle de la CONCEPTION (ACAL2012, D-ACAL-97)."""

    def setUp(self):
        import copy
        from decimal import Decimal

        from apps.calepinage.services.layout import enregistrer_layout
        from apps.ventes.tests.test_from_layout_endpoint import seed_catalogue

        super().setUp()
        seed_catalogue(self.company)
        Lead.objects.filter(pk=self.lead.pk).update(taille_souhaitee_kwc=Decimal('5'))
        from .test_acal_cible_lead import ranger_conception

        # ACAL2091 (D-ACAL-277) — taille décidée : la conception du lead est terminée et rangée.
        ranger_conception(lead=self.lead, nb=9)
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='QA-ACAL1957')
        enregistrer_layout(self.calepinage, copy.deepcopy({
            'areas': [{'vertices': [[0, 0], [10, 0], [10, 6], [0, 6]], 'obstacles': [],
                       'roofType': 'flat', 'pitch': 10, 'azimuth': 180}],
            'scenario': 'reseau',
            'result': {'panels': 12, 'kwc': 6.6, 'annualKwh': 10800, 'savings': 9200}}),
            user=self.user)

    def _contexte(self):
        reponse = self.api.get(url_contexte(self.calepinage.pk))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def test_acal1957_apres_generer_devis_aucun_avertissement_sans_panneau(self):
        creation = self.api.post(f'{url_detail(self.calepinage.pk)}generer-devis/', {}, format='json')
        self.assertEqual(creation.status_code, 201, creation.data)
        devis = Devis.objects.get(pk=creation.data['devis'])
        self.assertTrue(any(ligne.quantite > 0 and 'anneau' in (ligne.designation or '')
                            for ligne in devis.lignes.all()), 'le devis généré porte des panneaux')
        contexte = self._contexte()
        self.assertEqual(contexte['calepinage']['devis_lie']['id'], devis.pk)
        self.assertFalse(any('Aucune ligne de panneau' in message
                             for message in contexte['avertissements']), contexte['avertissements'])
        # La cible reste celle de la conception, relue à l'identique (relire = rouvrir).
        self.assertEqual(self._contexte()['cible'], contexte['cible'])
