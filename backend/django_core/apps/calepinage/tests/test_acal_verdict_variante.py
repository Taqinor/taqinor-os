# -*- coding: utf-8 -*-
"""ACAL172 (D-ACAL-9, D-ACAL-2, C-ACAL-064) — l'approbation et « retenir une
variante » LISENT le verdict électrique ; une variante s'évalue par
``GET resultat/?variante=`` et porte ``verdict_electrique`` dans comparer/.

HTTP réel, base réelle, matériel RÉEL (fiches techniques en base) : module
Isc 18,4 A sur un onduleur à UNE entrée MPPT qui admet 26 A. 12 modules ⇒
une chaîne (conforme) ; 24 modules ⇒ deux chaînes en parallèle, 36,8 A
(bloquant). Aucun patch de la lecture des bloquants.
"""
from __future__ import annotations

import copy
import datetime
from decimal import Decimal

from unittest import mock

from apps.calepinage.models import Calepinage, CalepinageVariante
from apps.calepinage.services.assistant import _bloc_electrique
from apps.calepinage.services.comparaison import verdict_electrique_de_la_variante
from apps.calepinage.services.electrique import (
    CLE_ENTREE, conception_du_calepinage, parametres_societe,
)
from apps.calepinage.services.feu_vert import _verifier_verdict_de_la_variante
from apps.calepinage.services.parametres import enregistrer_parametres
from apps.calepinage.services.simulation import empreinte_simulation
from apps.stock.models import FicheTechnique, Produit
from apps.ventes.domain.regles_calcul import COUPURE_LONGUEURS_SAISIES
from core.conflit_etat import ConflitEtat

from .test_api_liste import BaseApiCalepinage, url_detail

CODE_ISC = 'CH_ISC_CUMULE_HORS_SPECIFICATION'


def _dessin(modules):
    return {'zones': [{'id': 'z1', 'label': 'PAN-A',
                       'vertices': [[0, 0], [12, 0], [12, 6]],
                       'geometry': {'count': modules, 'azimuthDeg': 180.0,
                                    'tiltDeg': 15.0}}]}


class Gouvernance(BaseApiCalepinage):

    def setUp(self):
        super().setUp()
        self.module = self._produit(
            nom='Module 18A', type_fiche='module', vmp_v=41.5, voc_v=49.6,
            isc_a=18.4, imp_a=17.1, pmax_wc=710.0)
        self.onduleur = self._produit(
            nom='Onduleur 26A', type_fiche='onduleur', ond_n_mppt=1,
            ond_mppt_v_min=150.0, ond_mppt_v_max=800.0,
            ond_v_max_abs=1000.0, ond_i_max_mppt_a=26.0,
            ond_isc_max_mppt_a=26.0, ond_ac_kw=20.0, ond_phases=3)

    def _produit(self, *, nom, type_fiche, **champs_fiche):
        produit = Produit.objects.create(
            company=self.company, nom=nom, sku=f'ACAL172-{nom}',
            prix_achat=Decimal('999'), prix_vente=Decimal('1500'),
            quantite_stock=1)
        FicheTechnique.objects.create(
            company=self.company, produit=produit, type_fiche=type_fiche,
            **champs_fiche)
        return produit

    def _calepinage(self, modules, *, onduleur=True):
        entree = {'module_produit': self.module.pk,
                  'temperature_min_c': -5.0, 'temperature_max_c': 70.0,
                  'phases': 3}
        if onduleur:
            entree['onduleur_produit'] = self.onduleur.pk
        return Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='ACAL172',
            roof_layout=_dessin(modules), resultat={CLE_ENTREE: entree})

    def _variante(self, calepinage, modules, nom='V'):
        return CalepinageVariante.objects.create(
            company=self.company, calepinage=calepinage, nom=nom,
            roof_layout=copy.deepcopy(_dessin(modules)))

    def _url(self, calepinage, suffixe=''):
        return f'{url_detail(calepinage.pk)}{suffixe}'

    def test_approbation_refusee_sur_bloquant(self):
        enregistrer_parametres(self.company,
                               {'presets': {'approbation_exigee': True}})
        calepinage = self._calepinage(24)
        reponse = self.api.post(self._url(calepinage, 'approbation/'),
                                {'decision': 'approuve'}, format='json')
        # ERR-ENF11-FUZZ-CALEPINAGE : corps bien formé, conception bloquée
        # par son ÉTAT -> 409 (même corps qui nomme le champ).
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('electrique', reponse.data)
        self.assertIn('Isc', reponse.data['electrique'])
        calepinage.refresh_from_db()
        self.assertFalse(calepinage.approbation)

    def test_retenue_refusee_verdict_de_la_variante(self):
        # La conception COURANTE est conforme (12 modules) : c'est le
        # verdict de LA variante (24 modules) qui refuse.
        calepinage = self._calepinage(12)
        variante = self._variante(calepinage, 24, nom='Dense')
        reponse = self.api.post(
            self._url(calepinage, f'variantes/{variante.pk}/retenir/'), {},
            format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('Isc', str(reponse.data))
        variante.refresh_from_db()
        self.assertFalse(variante.retenue)
        calepinage.refresh_from_db()
        self.assertEqual(calepinage.roof_layout, _dessin(12))

    def test_indetermine_n_empeche_pas(self):
        # Onduleur non désigné : verdict INDÉTERMINÉ — accord permis, avec
        # l'avertissement consigné au chatter ; retenue permise.
        calepinage = self._calepinage(24, onduleur=False)
        reponse = self.api.post(self._url(calepinage, 'approbation/'),
                                {'decision': 'approuve',  # ACON23
                                 'empreinte': Calepinage.objects.get(
                                     pk=calepinage.pk).layout_hash or ''},
                                format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['etat'], 'approuve')
        chatter = self.api.get(self._url(calepinage, 'chatter/historique/'))
        self.assertEqual(chatter.status_code, 200, chatter.data)
        self.assertTrue(any('indéterminé' in (entree.get('body') or '')
                            for entree in chatter.data), chatter.data)
        variante = self._variante(calepinage, 12)
        retenue = self.api.post(
            self._url(calepinage, f'variantes/{variante.pk}/retenir/'), {},
            format='json')
        self.assertEqual(retenue.status_code, 200, retenue.data)

    def test_resultat_par_variante(self):
        calepinage = self._calepinage(12)
        variante = self._variante(calepinage, 24, nom='Dense')
        courant = self.api.get(self._url(calepinage, 'resultat/'))
        self.assertEqual(courant.status_code, 200, courant.data)
        self.assertIsNone(courant.data['variante'])

        def bloquants_en_echec(data):
            return [v.get('code') for v in data['electrique']['verdicts']
                    if v.get('bloquant') and not v.get('conforme')]

        self.assertEqual(bloquants_en_echec(courant.data), [])
        reponse = self.api.get(self._url(calepinage, 'resultat/'),
                               {'variante': variante.pk})
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['variante'],
                         {'id': variante.pk, 'nom': 'Dense'})
        self.assertIn('courant_par_entree_mppt',
                      bloquants_en_echec(reponse.data))
        # Lecture pure : rien n'a été écrit sur le calepinage.
        calepinage.refresh_from_db()
        self.assertEqual(calepinage.roof_layout, _dessin(12))
        etrangere = self.api.get(self._url(calepinage, 'resultat/'),
                                 {'variante': 999999})
        self.assertEqual(etrangere.status_code, 404)

    def test_temperatures_incoherentes_refus_nomme_jamais_500(self):
        """Lot 2 critique #19 — une saisie de températures incohérente
        (maximale absente) : approuver répond 409 (refus d'ÉTAT de la
        conception, ERR-ENF11-FUZZ-CALEPINAGE) et retenir aussi, chacun en
        nommant le champ, jamais 500."""
        calepinage = self._calepinage(12)
        resultat = dict(calepinage.resultat)
        entree = dict(resultat[CLE_ENTREE])
        entree.pop('temperature_max_c')
        resultat[CLE_ENTREE] = entree
        Calepinage.objects.filter(pk=calepinage.pk).update(resultat=resultat)
        reponse = self.api.post(self._url(calepinage, 'approbation/'),
                                {'decision': 'approuve'}, format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('temperature_max_c', reponse.data)
        variante = self._variante(calepinage, 12)
        reponse = self.api.post(
            self._url(calepinage, f'variantes/{variante.pk}/retenir/'), {},
            format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('temperature_max_c', reponse.data)

    def test_troncons_de_la_variante_jamais_ceux_du_calepinage(self):
        """Lot 2 critique #16 — le rapport de publication d'une variante lit
        SES tronçons : chaque conception construite pour lui (verdict ET
        tronçons) part du document de la variante."""
        from unittest import mock

        from apps.calepinage.services import electrique

        calepinage = self._calepinage(12)
        variante = self._variante(calepinage, 24, nom='Dense')
        vraie = electrique.conception_du_calepinage
        layouts = []

        def espion(cal, **kwargs):
            layouts.append(kwargs.get('layout'))
            return vraie(cal, **kwargs)

        with mock.patch.object(electrique, 'conception_du_calepinage',
                               espion):
            electrique._rapport_publication(
                calepinage, layout=variante.roof_layout)
        self.assertGreaterEqual(len(layouts), 2, layouts)
        self.assertTrue(all(lay == _dessin(24) for lay in layouts), layouts)

    def test_comparer_porte_verdict_electrique(self):
        calepinage = self._calepinage(12)
        sage = self._variante(calepinage, 12, nom='Sage')
        dense = self._variante(calepinage, 24, nom='Dense')
        reponse = self.api.get(self._url(calepinage, 'comparer/'))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        par_id = {ligne['id']: ligne['verdict_electrique']
                  for ligne in reponse.data['lignes']}
        self.assertEqual(par_id[dense.pk]['verdict'], 'bloquant')
        self.assertIn(CODE_ISC, par_id[dense.pk]['bloquants'])
        self.assertNotEqual(par_id[sage.pk]['verdict'], 'bloquant')
        self.assertEqual(par_id[sage.pk]['bloquants'], [])

    def _range(self, porteur, calepinage, jour, **autres):
        """Range sur ``porteur`` une simulation FRAÎCHE calculée le ``jour``."""
        _, materiel, donnees, document = conception_du_calepinage(
            calepinage, layout=porteur.roof_layout)
        empreinte = empreinte_simulation(
            calepinage, document=document, donnees=donnees, materiel=materiel,
            reglages=parametres_societe(calepinage))
        porteur.resultat = dict(porteur.resultat or {}, **autres, simulation={
            'hash_entree': empreinte, 'calcule_le': f'{jour.isoformat()}T12:00:00+00:00'})
        porteur.save(update_fields=['resultat'])

    def test_les_saisies_suivent_la_date_du_resultat_de_la_variante(self):
        """Lot 73 (D4) — ``dc_m`` saisie, rien de tracé : la variante se juge
        à la date de SON résultat rangé, jamais à celle du calepinage."""
        enregistrer_parametres(self.company, {'imagerie': {'pays': 'fr'}})
        coupure = datetime.date(*COUPURE_LONGUEURS_SAISIES)
        veille = coupure - datetime.timedelta(days=1)
        for jour_calepinage, jour_variante in ((veille, coupure), (coupure, veille)):
            for modules in (12, 11):  # même dessin que le calepinage, puis un autre
                with self.subTest(variante=str(jour_variante), modules=modules):
                    self._juger(jour_calepinage, jour_variante, modules)

    def _juger(self, jour_calepinage, jour_variante, modules):
        comptees = jour_variante >= datetime.date(*COUPURE_LONGUEURS_SAISIES)
        calepinage = self._calepinage(12)
        calepinage.resultat = {CLE_ENTREE: dict(calepinage.resultat[CLE_ENTREE], dc_m=5000.0)}
        self._range(calepinage, calepinage, jour_calepinage)
        variante = self._variante(calepinage, modules, nom=f'{jour_variante}-{modules}')
        self._range(variante, calepinage, jour_variante)
        # Aujourd'hui = le jour du calepinage : seule la date de la variante peut donner l'attendu.
        with mock.patch('django.utils.timezone.localdate', return_value=jour_calepinage):
            compare = verdict_electrique_de_la_variante(variante)
            assistant = _bloc_electrique(calepinage, variante)[0]
            try:
                _verifier_verdict_de_la_variante(calepinage, variante)
                refus = ''
            except ConflitEtat as erreur:
                refus = str(erreur.detail)
        self.assertEqual('chute_cumulee_dc' in compare['bloquants'], comptees, compare)
        self.assertEqual('chute cumulée' in ' '.join(assistant['bloquants']), comptees, assistant)
        self.assertEqual('chute cumulée' in refus, comptees, refus)
