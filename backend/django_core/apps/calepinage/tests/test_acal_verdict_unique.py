# -*- coding: utf-8 -*-
"""ACAL169 — « peut-on publier ? » : UNE réponse, celle de verdict_publiable.

Avant : ``evaluation_electrique['publiable']`` et
``verdict_publiable['publiable']`` étaient deux définitions ; l'affectation
imposée, le polystring et les micro-onduleurs n'entraient que dans la
première — l'écran affichait « Publiable » sur une chaîne trop longue.
Base RÉELLE (Produit / FicheTechnique / réglages), aucun patch.
"""
from __future__ import annotations

import json
import pathlib
from decimal import Decimal

from django.test import SimpleTestCase

from apps.calepinage.models import Calepinage, ParametresCalepinage
from apps.calepinage.services.electrique import (
    CLE_ENTREE, CODE_AFFECTATION, CODE_FICHE_INCOMPLETE,
    CODE_MICRO_ONDULEURS, CODE_POLYSTRING, evaluation_electrique,
    verdict_publiable,
)
from apps.stock.models import FicheTechnique, Produit

from .test_api_liste import BaseApiCalepinage, url_detail
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

LAYOUT = {
    'pin': {'lat': 33.5731, 'lng': -7.5898},
    'zones': [{'id': 'a', 'label': 'PAN-A', 'result': {'count': 24},
               'facingAzimuthDeg': 180.0, 'pitchDeg': 15.0}],
}
REFUSANTS = ('bloquant', 'sans_source')


class VerdictUnique(BaseApiCalepinage):

    def setUp(self):
        super().setUp()
        ParametresCalepinage.objects.create(
            company=self.company,
            norme_electrique={'norme': 'nf_c_15_100'})
        self.module = self._produit(
            nom='Module 710', type_fiche='module', vmp_v=41.4, voc_v=49.3,
            isc_a=18.59, imp_a=17.59, pmax_wc=710.0)
        self.onduleur = self._produit(
            nom='Onduleur 10 kW', type_fiche='onduleur', ond_n_mppt=2,
            ond_mppt_v_min=120.0, ond_mppt_v_max=500.0, ond_v_max_abs=600.0,
            ond_i_max_mppt_a=26.0, ond_ac_kw=10.0, ond_phases=3)
        self.base = {
            'module_produit': self.module.pk,
            'onduleur_produit': self.onduleur.pk,
            'temperature_min_c': -5.0, 'temperature_max_c': 70.0,
            'phases': 3, 'regime': 'TT',
            # La justification de terre RÉELLE (CAL134).
            'terre': {'justification_continuite': True},
        }

    def _produit(self, *, nom, type_fiche, **champs_fiche):
        produit = Produit.objects.create(
            company=self.company, nom=nom, sku=f'ACAL169-{nom}',
            prix_achat=Decimal('999'), prix_vente=Decimal('1500'),
            quantite_stock=1)
        FicheTechnique.objects.create(
            company=self.company, produit=produit, type_fiche=type_fiche,
            **champs_fiche)
        return produit

    def _calepinage(self, **entree):
        donnees = dict(self.base)
        donnees.update(entree)
        donnees = {cle: valeur for cle, valeur in donnees.items()
                   if valeur is not None}
        return Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Villa',
            roof_layout=LAYOUT, resultat={CLE_ENTREE: donnees})

    def _motifs(self, verdict, code):
        return [motif for motif in verdict['motifs']
                if motif['code'] == code]

    def test_affectation_bloquante_visible_des_deux_cotes(self):
        # ACAL265 — la clé de module est '<zone.id>#<n>' (zone 'a'), le
        # libellé « PAN-A » n'est plus une clé (il reste le nom AFFICHÉ).
        imposee = [{'module': 'a#%d' % rang, 'chaine': 2, 'mppt': 1,
                    'onduleur': 1} for rang in range(1, 21)]
        calepinage = self._calepinage(affectation_manuelle=imposee)
        verdict = verdict_publiable(calepinage)
        motifs = self._motifs(verdict, CODE_AFFECTATION)
        self.assertTrue(motifs, verdict['motifs'])
        # D-ACAL-315 — la seule chaîne de la table (identifiant 2) s'affiche
        # « Chaîne 1 » : le motif cite le numéro que l'écran montre.
        self.assertTrue(motifs[0]['libelle'].startswith(
            'Chaîne 1 (pan PAN-A) : 20 modules, maximum'), motifs[0])
        self.assertIn(motifs[0]['statut'], REFUSANTS)
        self.assertFalse(verdict['publiable'])
        self.assertFalse(evaluation_electrique(calepinage)['publiable'])

    def test_polystring_bloquant(self):
        calepinage = self._calepinage(
            polystring=[{'mppt': 99, 'pans': ['PAN-A']}])
        verdict = verdict_publiable(calepinage)
        self.assertTrue(self._motifs(verdict, CODE_POLYSTRING),
                        verdict['motifs'])
        self.assertFalse(verdict['publiable'])
        self.assertFalse(evaluation_electrique(calepinage)['publiable'])

    def test_micro_bloquant(self):
        micro = self._produit(nom='Micro sans borne', type_fiche='optimiseur',
                              opt_ac_kw=0.8, opt_ac_tension_v=230.0)
        calepinage = self._calepinage(onduleur_produit=None,
                                      optimiseur_produit=micro.pk)
        verdict = verdict_publiable(calepinage)
        motifs = self._motifs(verdict, CODE_MICRO_ONDULEURS)
        self.assertTrue([motif for motif in motifs
                         if motif['statut'] in REFUSANTS], verdict['motifs'])
        self.assertFalse(verdict['publiable'])
        self.assertFalse(evaluation_electrique(calepinage)['publiable'])

    def test_indetermine_distinct_du_bloquant(self):
        calepinage = self._calepinage(module_produit=None,
                                      onduleur_produit=None)
        verdict = verdict_publiable(calepinage)
        manques = self._motifs(verdict, CODE_FICHE_INCOMPLETE)
        self.assertTrue(manques, verdict['motifs'])
        for motif in manques:
            self.assertNotIn(motif['statut'], REFUSANTS)
        self.assertEqual(evaluation_electrique(calepinage)['verdict'],
                         'indetermine')

    def test_publiable_derive_de_verdict_publiable(self):
        for entree in ({}, {'affectation_manuelle': [
                {'module': 'PAN-A#%d' % rang, 'chaine': 2, 'mppt': 1,
                 'onduleur': 1} for rang in range(1, 21)]}):
            with self.subTest(entree=bool(entree)):
                calepinage = self._calepinage(**entree)
                self.assertEqual(
                    evaluation_electrique(calepinage)['publiable'],
                    verdict_publiable(calepinage)['publiable'])

    def test_d_hyb_1_hybride_reconnu_par_son_role_sur_le_vrai_chemin(self):
        """D-HYB-1 (fondateur 24/11/2026 : « un produit se reconnaît à son rôle et à sa fiche
        avant son nom ») — vrai chemin ``resoudre_materiel`` → ``conception_du_calepinage`` :
        un onduleur au rôle DÉCLARÉ ``onduleur_hybride``, nommé sans « hybride », publiant sa
        puissance PV maximale, est jugé à elle (24 × 710 Wc = 17,04 kWc sur 10 kW : 1,70)."""
        from apps.calepinage.services.electrique import (
            SOURCE_BORNE_CAPACITE, SOURCE_BORNE_DEVIS, _bloc_ratio_dc_ac, conception_du_calepinage,
        )

        champs = dict(ond_n_mppt=2, ond_mppt_v_min=120.0, ond_mppt_v_max=500.0, ond_v_max_abs=600.0,
                      ond_i_max_mppt_a=26.0, ond_ac_kw=10.0, ond_phases=3, ond_dc_max_kwc=Decimal('20'))
        for role, source, conforme in (('onduleur_hybride', SOURCE_BORNE_CAPACITE, True),
                                       ('', SOURCE_BORNE_DEVIS, False)):
            with self.subTest(role=role):
                # Nom SANS « hybride » (ni le rôle écrit dedans : le nom est le dernier rang).
                onduleur = self._produit(nom='Deye SUN-10K-SG04 %s' % ('A' if role else 'B'),
                                         type_fiche='onduleur', **champs)
                Produit.objects.filter(pk=onduleur.pk).update(role_devis=role)
                # ``conception_du_calepinage`` rend ``(conception, materiel, donnees, document)``.
                conception, materiel, _donnees, _document = conception_du_calepinage(
                    self._calepinage(onduleur_produit=onduleur.pk))
                self.assertEqual(materiel['familles']['onduleur'], (role, ''))  # lu par resoudre_materiel
                self.assertEqual(conception.entree.onduleur.role, role)
                bloc, _avertissements = _bloc_ratio_dc_ac(conception)
                self.assertEqual((bloc['borne_source'], bloc['dans_bornes']), (source, conforme))
                self.assertGreater(bloc['valeur'], 1.35)  # la borne de ratio l'aurait refusé

    # ACAL616 — retenu + voisins de puissance, évalués à chaud, sans écrire.
    def _onduleur(self, nom, ac_kw, phases=3):
        champs = dict(ond_n_mppt=2, ond_mppt_v_min=120.0, ond_mppt_v_max=500.0,
                      ond_v_max_abs=600.0, ond_i_max_mppt_a=26.0,
                      ond_phases=phases)
        if ac_kw is not None:
            champs['ond_ac_kw'] = ac_kw
        return self._produit(nom=nom, type_fiche='onduleur', **champs)

    def _servi(self, calepinage):
        reponse = self.api.get(
            '/api/django/calepinage/calepinages/%s/configurations-onduleur/'
            % calepinage.pk)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return reponse.json()

    def test_voisins_dessus_dessous_et_fiche_incomplete(self):
        import json
        import pathlib

        six = self._onduleur('Onduleur 6 kW', 6.0)
        huit = self._onduleur('Onduleur 8 kW', 8.0)
        cinq = self._onduleur('Onduleur 5 kW', 5.0)
        sans = self._onduleur('Onduleur sans AC', None)
        calepinage = self._calepinage(onduleur_produit=six.pk)
        avant = Calepinage.objects.get(pk=calepinage.pk).resultat
        servi = self._servi(calepinage)
        echantillon = json.loads((pathlib.Path(__file__).resolve().parent.parent
                                  / 'contract_samples'
                                  / 'calepinage_configurations_onduleur.json')
                                 .read_text(encoding='utf-8'))['exemple']
        self.assertEqual(sorted(servi), sorted(echantillon))
        lignes = servi['configurations']
        self.assertEqual([(ligne['role'], ligne['produit_id'])
                          for ligne in lignes],
                         [('retenue', six.pk), ('plus_puissant', huit.pk),
                          ('moins_puissant', cinq.pk)])
        for ligne in lignes:
            self.assertEqual(sorted(ligne),
                             sorted(echantillon['configurations'][0]))
            attendu = evaluation_electrique(
                calepinage, entree={'onduleur_produit': ligne['produit_id']})
            # ACAL1538 — la carte ajoute le refus du ratio (``ratio_devis.juger_ratio``), que
            # ``evaluation_electrique`` ne juge pas : ses alertes PRÉCÈDENT, jamais réécrites.
            self.assertEqual(ligne['alertes'][:len(attendu['alertes'])], attendu['alertes'])
            self.assertIn(ligne['verdict'], {attendu['verdict'], 'alerte'})
        self.assertEqual(servi['retenue']['produit_id'], six.pk)
        # Lot 69 (onduleur-sol) — l'onduleur désigné dans l'entrée est servi « explicite » (forme de l'exemple).
        self.assertEqual(sorted(servi['retenue']), sorted(echantillon['retenue']))
        self.assertEqual(servi['retenue']['provenance'], 'explicite')
        self.assertIn(sans.pk, [f['produit_id']
                                for f in servi['fiches_incompletes']])
        self.assertIsNone(servi['motif_vide'])
        self.assertNotIn('prix', json.dumps(servi))
        self.assertEqual(Calepinage.objects.get(pk=calepinage.pk).resultat,
                         avant)

    def test_sans_voisin_au_dessus(self):
        cinq = self._onduleur('Onduleur 5 kW', 5.0)
        # Le catalogue porte aussi « Onduleur 10 kW » (setUp) : retenu = 10.
        calepinage = self._calepinage()
        servi = self._servi(calepinage)
        self.assertEqual([ligne['role'] for ligne in servi['configurations']],
                         ['retenue', 'moins_puissant'])
        self.assertEqual(servi['configurations'][1]['produit_id'], cinq.pk)
        self.assertIn('plus puissant', servi['motif_vide'])

    def test_l_tri_jamais_un_voisin_monophase_chez_un_client_triphase(self):
        # L-TRI (24/08) / D-ACAL-93 : la règle de la composition (``composition._vivier_onduleurs_par_phase``),
        # sur la phase de la composition (fiche, saisie, triphasé supposé d'un C&I). Retenu : 10 kW tri.
        from apps.crm.models import Lead
        mono = self._onduleur('Onduleur 5 kW', 5.0, phases=1)
        # Phase de la fiche, saisie « phases » du calepinage, triphasé supposé d'un C&I sans phase.
        for raccordement, segment, phases in (('triphase', 'residentiel', None), (None, 'residentiel', 3),
                                              (None, 'commercial', None)):
            with self.subTest(raccordement=raccordement, segment=segment, phases=phases):
                Lead.objects.filter(pk=self.lead.pk).update(raccordement=raccordement, type_installation=segment)
                Calepinage.objects.filter(lead_id=self.lead.pk).delete()
                servi = self._servi(self._calepinage(phases=phases))
                self.assertEqual([ligne['role'] for ligne in servi['configurations']], ['retenue'])
                self.assertIn('Aucun onduleur triphasé moins puissant', servi['motif_vide'])
                self.assertIn('client triphasé', servi['motif_vide'])
        # Jumeau hors règle : résidentiel sans phase (ni fiche, ni saisie), le monophasé reste comparable.
        Lead.objects.filter(pk=self.lead.pk).update(raccordement=None, type_installation='residentiel')
        Calepinage.objects.filter(lead_id=self.lead.pk).delete()
        self.assertEqual(self._servi(self._calepinage(phases=None))['configurations'][1]['produit_id'], mono.pk)
        # Client triphasé, un triphasé plus petit au catalogue : c'est lui le « moins puissant ».
        Lead.objects.filter(pk=self.lead.pk).update(raccordement='triphase')
        six = self._onduleur('Onduleur 6 kW', 6.0)
        self.assertEqual([(ligne['role'], ligne['produit_id']) for ligne in self._servi(
            self._calepinage())['configurations']], [('retenue', self.onduleur.pk), ('moins_puissant', six.pk)])

    def test_aucun_onduleur_designe(self):
        servi = self._servi(self._calepinage(onduleur_produit=None))
        self.assertIsNone(servi['retenue'])
        self.assertEqual(servi['configurations'], [])
        self.assertIn('Matériel électrique', servi['motif_vide'])

    # ACAL934 — l'état à trois valeurs, le MÊME dans les quatre lectures.
    def _quatre_lectures(self, calepinage):
        from apps.calepinage.services.assistant import _bloc_electrique
        from apps.calepinage.services.electrique import verdict_de_conception

        lectures = (verdict_publiable(calepinage),
                    verdict_de_conception(calepinage),
                    evaluation_electrique(calepinage),
                    _bloc_electrique(calepinage)[0])
        return {(lecture['etat'], lecture['points']) for lecture in lectures}

    def test_sans_module_ni_onduleur_quatre_fois_a_completer(self):
        calepinage = self._calepinage(module_produit=None,
                                      onduleur_produit=None)
        publication = verdict_publiable(calepinage)
        abstentions = sum(motif['statut'] in ('non_verifiable', 'omis',
                                              'sans_source')
                          for motif in publication['motifs'])
        self.assertGreater(abstentions, 0, publication['motifs'])
        self.assertEqual(self._quatre_lectures(calepinage),
                         {('a_completer', abstentions)})
        self.assertTrue(publication['publiable'])
        self.assertEqual(evaluation_electrique(calepinage)['verdict'],
                         'indetermine')
        import json
        import pathlib

        from apps.calepinage.services.electrique import verdict_de_conception

        contrat = json.loads((pathlib.Path(__file__).resolve().parent.parent
                              / 'contract_samples'
                              / 'calepinage_publication_electrique.json')
                             .read_text(encoding='utf-8'))['exemple_evaluation']
        self.assertEqual(sorted(publication), sorted(contrat['publication']))
        self.assertEqual(sorted(verdict_de_conception(calepinage)),
                         sorted(contrat['electrique']))

    def test_acal934_par_http_un_seul_nombre_de_points(self):
        """C1 (lot 15) — « à compléter » : la racine et le bloc ``publication`` de
        ``evaluer-electrique`` et le bloc électrique du résumé de l'assistant disent
        le nombre du rail (ACAL1937), jamais le compte brut des motifs à côté.
        Mutant : retirer l'alignement de la racine ou du résumé ⇒ motifs ≠ 2."""
        from unittest import mock

        calepinage = self._calepinage(module_produit=None, onduleur_produit=None)
        motifs = verdict_publiable(calepinage)['points']
        self.assertNotEqual(motifs, 2)  # sinon le cas ne distingue rien
        rail = {'calepinage': calepinage.pk, 'etape': 'electrique', 'pret': False,
                'nombre_bloquants': 0, 'nombre_a_regler': 2, 'controles': []}
        url = '/api/django/calepinage/calepinages/%s/' % calepinage.pk
        with mock.patch('apps.calepinage.services.pret_a_envoyer.agreger',
                        return_value=rail):
            evaluation = self.api.post(url + 'evaluer-electrique/', {}, format='json')
            resume = self.api.get(url + 'resume/')
        self.assertEqual(evaluation.status_code, 200, evaluation.content)
        self.assertEqual(resume.status_code, 200, resume.content)
        evaluation, electrique = evaluation.json(), resume.json()['electrique']
        lus = {(evaluation['etat'], evaluation['points']),
               (evaluation['publication']['etat'], evaluation['publication']['points']),
               (electrique['etat'], electrique['points'])}
        self.assertEqual(lus, {('a_completer', 2)})
        self.assertEqual(evaluation['publication']['titre'], 'À compléter : 2 points')

    def test_lot22_racine_sans_compte_quand_ce_n_est_pas_celui_du_dossier(self):
        """Lot 22 (compte-pose-vivante) — la racine de ``evaluer-electrique`` ne
        sert JAMAIS le compte à chaud (``len(manquantes)``) comme s'il était celui
        du dossier : appel à chaud (pas de publication) ou dossier publié dans un
        autre état ⇒ ``points`` vaut ``None`` (l'écran écrit « À compléter » sans
        nombre, jamais « 0 point »). Mutant : rétablir l'ancienne condition (la
        racine gardait le compte à chaud) ⇒ les deux cas échouent."""
        from unittest import mock

        calepinage = self._calepinage(module_produit=None, onduleur_produit=None)
        self.assertEqual(evaluation_electrique(calepinage)['etat'], 'a_completer')
        self.assertGreater(evaluation_electrique(calepinage)['points'], 0)
        url = '/api/django/calepinage/calepinages/%s/' % calepinage.pk + 'evaluer-electrique/'
        # 1. Appel à chaud (un dessin dans le corps) : aucune publication, aucun compte à la racine.
        a_chaud = self.api.post(url, {'layout': LAYOUT}, format='json')
        self.assertEqual(a_chaud.status_code, 200, a_chaud.content)
        a_chaud = a_chaud.json()
        self.assertIsNone(a_chaud['publication'])
        self.assertIsNone(a_chaud['points'])
        # 2. Dossier publié « prêt », état à chaud « à compléter » : la racine ne dit pas un autre compte.
        pret = {'publiable': True, 'motifs': [], 'etat': 'pret', 'points': 0}
        with mock.patch('apps.calepinage.views.electrique.verdict_publiable',
                        return_value=pret):
            servi = self.api.post(url, {}, format='json')
        self.assertEqual(servi.status_code, 200, servi.content)
        servi = servi.json()
        self.assertEqual(servi['etat'], 'a_completer')
        self.assertIsNone(servi['points'])
        self.assertEqual(servi['publication']['etat'], 'pret')
        self.assertEqual(servi['publication']['points'], 0)

    def test_bloquant_puis_lectures_identiques(self):
        imposee = [{'module': 'a#%d' % rang, 'chaine': 2, 'mppt': 1,
                    'onduleur': 1} for rang in range(1, 21)]
        calepinage = self._calepinage(affectation_manuelle=imposee)
        motifs = verdict_publiable(calepinage)['motifs']
        bloquants = sum(motif['statut'] == 'bloquant' for motif in motifs)
        self.assertGreater(bloquants, 0, motifs)
        self.assertEqual(self._quatre_lectures(calepinage),
                         {('bloquant', bloquants)})
        self.assertEqual(len(self._quatre_lectures(self._calepinage())), 1)


class EtatDePublicationPur(SimpleTestCase):
    """ACAL934 — la règle de rangement, sans base (mutant : un
    ``non_verifiable`` rangé en « pret » échoue ici)."""

    def test_rangement(self):
        from apps.calepinage.services.etat_dossier_electrique import (
            etat_a_chaud, etat_de_publication,
        )

        def motifs(*statuts):
            return [{'statut': statut} for statut in statuts]

        cas = (((), ('pret', 0)), (('ok', 'alerte'), ('pret', 0)),
               (('non_verifiable',), ('a_completer', 1)),
               (('omis', 'sans_source', 'ok'), ('a_completer', 2)),
               (('bloquant', 'omis', 'bloquant'), ('bloquant', 2)))
        for statuts, attendu in cas:
            with self.subTest(statuts=statuts):
                etat = etat_de_publication(motifs(*statuts))
                self.assertEqual((etat['etat'], etat['points']), attendu)
        self.assertEqual(etat_a_chaud(['x'], ['y']),
                         {'etat': 'bloquant', 'points': 1})
        self.assertEqual(etat_a_chaud([], ['y', 'z']),
                         {'etat': 'a_completer', 'points': 2})
        self.assertEqual(etat_a_chaud([], []), {'etat': 'pret', 'points': 0})


DOCUMENT_982 = pathlib.Path(__file__).resolve().parent / 'fixtures' / 'userJourneyPro11.document.json'


def _pan_982(count, azimut, inclinaison, famille, watt):
    return {'count': count, 'azimuthDeg': azimut, 'tiltDeg': inclinaison, 'family': famille,
            'kwc': round(count * watt / 1000, 3), 'moduleId': 'module-%d' % watt}


#: ACAL921 : ``rowAzimuthDeg`` est l'azimut de FACE au niveau 15 (180 = sud, la série PVGIS enregistrée).
CHAMP_982 = {'id': 'champ-1', 'kind': 'sol', 'label': 'CHAMP-SOL', 'moduleWc': 710, 'tiltDeg': 20.0,
             'rowAzimuthDeg': 180.0, 'engine': {'modules': 24}}
#: ACAL982 — un cas = une ligne (nom, pan, fiche W, surface de pose). L'est-ouest est joué à 15° (la tâche et
#: le web) : séries PVGIS-SARAH3 2020 est/ouest 15° enregistrées dans ``fixtures_pvgis/``.
CAS_982 = (
    ('pan Sud', _pan_982(12, 180.0, 15.0, 'surimposition', 720), 720, None),
    ('pan est-ouest', _pan_982(20, 90.0, 15.0, 'eastwest', 720), 720, None),
    ('module catalogue 710 W', _pan_982(12, 180.0, 15.0, 'surimposition', 710), 710, None),
    ('toit + champ', _pan_982(12, 180.0, 15.0, 'surimposition', 710), 710, CHAMP_982),
)
#: L'écart DÉCIDÉ, publié (jamais une exemption de code) : atelier et PDF du devis peuvent différer, nommé à l'écran.
ECARTS_DECIDES_982 = ({'grandeur': 'production annuelle', 'surfaces': ('atelier', 'PDF'), 'statut': 'écart décidé',
                       'decision': 'ACAL1001', 'nomme_par': 'BandeauProvenanceProduction.jsx::EcartDevis'},)


def document_982(pan, watt, champ):
    doc = json.loads(DOCUMENT_982.read_text(encoding='utf-8'))
    doc['zones'][0].update(id='z1', geometry=dict(pan), pitchDeg=pan['tiltDeg'], facingAzimuthDeg=pan['azimuthDeg'],
                           roofType='flat' if pan['family'] == 'eastwest' else 'pitched')
    doc['modules'] = [{'id': pan['moduleId'], 'pmaxWc': watt}]
    if champ:
        doc['poseSurfaces'] = [dict(champ)]
    return doc


def surfaces_982(doc, watt, company=None):
    """{grandeur: {surface: valeur}} — chaque lecture du serveur."""
    from apps.calepinage.services.mesures import mesures_du_document
    from apps.calepinage.tests.test_golden_trois_projets import simuler_projet
    from apps.ventes.domain.creation_calepinage import _arbitrage_du_calepinage, _calepinage_range
    from apps.ventes.domain.etude_schema import cles_etude_du_layout
    from apps.ventes.domain.geometrie import lire_layout
    from apps.ventes.domain.lignes import LAYOUT_WATT_REPLI

    simule, mesures = simuler_projet(None, layout=doc, watt=watt), mesures_du_document(doc)
    p50 = simule['total']['p50_kwh']
    # La composition du devis : le kWc que ``build_devis_from_layout`` pose (arbitrage, étude rangée, repli).
    lecture = lire_layout(doc, toit_plat_corrige=True)
    compte, kwc = _arbitrage_du_calepinage(doc, lecture.compte, lecture.kwc, company=company)
    composition = _calepinage_range(doc, lecture.toiture, kwc)[1].get('puissance_kwc') or (
        compte * float(lecture.watt or LAYOUT_WATT_REPLI) / 1000.0)
    stockee = cles_etude_du_layout('residentiel', {'annualKwh': p50}, doc).get('production_annuelle')
    production = {'simulation Total': round(p50),
                  'somme des pans simulés': round(sum(pan['p50_kwh'] for pan in simule['par_pan']))}
    if stockee is not None:
        production['devis production_annuelle'] = stockee
    surfaces = {
        'kWc du pan toit': {
            'document geometry.kwc': doc['zones'][0]['geometry']['kwc'],
            'liste (mesures du pan)': mesures['pans'][0]['kwc'],
            'simulation (pan)': simule['par_pan'][0]['kwc']},
        'kWc total': {
            'liste (kwc_pose)': mesures['kwc'],
            'étude (puissance_kwc)': lire_layout(doc, toit_plat_corrige=True).kwc,
            'simulation Total': simule['total']['kwc'],
            'somme des pans simulés': sum(pan['kwc'] for pan in simule['par_pan']),
            'composition du devis (puissance_kwc)': composition},
        'production annuelle': production,
    }
    return surfaces, p50


def ecarts_982(cas, surfaces):
    ecarts = []
    for grandeur, lues in surfaces.items():
        (premiere, attendu), *autres = lues.items()
        for surface, valeur in autres:
            if attendu is None or valeur is None or round(float(valeur), 3) != round(float(attendu), 3):
                ecarts.append('%s — %s : %s = %s, %s = %s' % (cas, grandeur, premiere, attendu, surface, valeur))
    return ecarts


class GrandeurUnique(BaseApiCalepinage):
    """ACAL982 — une grandeur, une valeur, sur le document golden (jumeau web : userJourneyPro11.test.ts). Les
    quatre lectures « à compléter » sans matériel : ``VerdictUnique.test_sans_module_ni_onduleur_quatre_fois_a_
    completer`` (base réelle, jouée en CI)."""

    def test_chaque_cas_une_valeur(self):
        for cas, pan, watt, champ in CAS_982:
            with self.subTest(cas=cas):
                surfaces, _p50 = surfaces_982(document_982(pan, watt, champ), watt, self.company)
                self.assertEqual(ecarts_982(cas, surfaces), [])
                self.assertIn('composition du devis (puissance_kwc)', surfaces['kWc total'], cas)

    def test_l_ecart_devis_est_calcule_sur_chaque_cas(self):
        """EcartDevis lit ``ecart_devis`` servi : sur chaque cas, la valeur CALCULÉE par le serveur (devis réel en
        base, calepinage lié) est (P50 − devis) / devis au dixième, et publie les deux chiffres tels quels."""
        from apps.calepinage.services.ecart_devis import _ecart_devis_et_motif
        from apps.ventes.models import Devis

        for cas, pan, watt, champ in CAS_982:
            with self.subTest(cas=cas):
                doc = document_982(pan, watt, champ)
                surfaces, _p50 = surfaces_982(doc, watt, self.company)
                p50_servi = surfaces['production annuelle']['simulation Total']
                kwc = surfaces['kWc total']['composition du devis (puissance_kwc)']
                imprimee = int(round(kwc * 1500))  # figure du moteur du devis (ville × kWc), indépendante du P50
                devis = Devis.objects.create(
                    company=self.company, client=self.client_a, reference='ACAL982-%d' % imprimee, statut='brouillon',
                    etude_params={'production_annuelle': imprimee, 'production_source': 'saisie'})
                calepinage = Calepinage.objects.create(
                    company=self.company, client=self.client_a, devis=devis, titre=cas, roof_layout=doc)
                ecart, motif = _ecart_devis_et_motif(calepinage, p50_servi)
                self.assertEqual(motif, '', cas)
                self.assertEqual(ecart['production_devis_kwh'], float(imprimee), cas)
                self.assertEqual(ecart['p50_calepinage_kwh'], float(p50_servi), cas)
                attendu = round((ecart['p50_calepinage_kwh'] - imprimee) / imprimee * 100.0, 1)
                self.assertEqual(ecart['ecart_pct'], attendu, cas)
                self.assertNotEqual(ecart['ecart_pct'], 0.0, '%s : écart nul, rien à nommer' % cas)

    def test_la_garde_nomme_un_document_faux(self):
        cas, pan, watt, champ = CAS_982[2]
        # Lot 69 — le kWc enregistré avec la pose est suivi par toutes les lectures du serveur : la garde
        # se prouve sur une surface qui s'en écarte.
        surfaces = surfaces_982(document_982(pan, watt, champ), watt, self.company)[0]
        surfaces['kWc du pan toit']['document geometry.kwc'] = 8.64
        self.assertIn('module catalogue 710 W — kWc du pan toit : document geometry.kwc = 8.64, '
                      'liste (mesures du pan) = 8.52', ecarts_982(cas, surfaces))

    def test_le_seul_ecart_admis_est_publie(self):
        """L'écart admis (production annuelle, atelier / PDF du devis) est LU dans ce que le serveur publie
        (``GET resultat/`` : ``ecart_devis``, via ``cles_ecart_devis``) : sur un devis réel, il porte les deux
        chiffres des deux surfaces (celui de la simulation, celui du devis imprimé), leur écart et la mention qui le
        nomme au client ; et aucun autre écart n'est admis."""
        from apps.calepinage.services.ecart_devis import MENTION_ECART_DEVIS_BROUILLON, cles_ecart_devis
        from apps.ventes.models import Devis

        self.assertEqual(len(ECARTS_DECIDES_982), 1)
        decide = ECARTS_DECIDES_982[0]
        cas, pan, watt, champ = CAS_982[0]
        doc = document_982(pan, watt, champ)
        surfaces, _p50 = surfaces_982(doc, watt, self.company)
        self.assertIn(decide['grandeur'], surfaces)  # la grandeur admise existe bien dans la matrice lue
        p50_servi = surfaces[decide['grandeur']]['simulation Total']
        imprimee = int(round(surfaces['kWc total']['composition du devis (puissance_kwc)'] * 1500))
        devis = Devis.objects.create(
            company=self.company, client=self.client_a, reference='ACAL982-ADM-%d' % imprimee, statut='brouillon',
            etude_params={'production_annuelle': imprimee, 'production_source': 'saisie'})
        calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=devis, titre=cas, roof_layout=doc)
        publie = cles_ecart_devis(calepinage, p50_servi)
        self.assertEqual(publie['ecart_devis_motif'], '')
        ecart = publie['ecart_devis']
        self.assertIsNotNone(ecart, "l'écart admis n'est pas publié")
        self.assertEqual(ecart['p50_calepinage_kwh'], float(p50_servi))  # surface « atelier »
        self.assertEqual(ecart['production_devis_kwh'], float(imprimee))  # surface « PDF » du devis
        self.assertNotEqual(ecart['p50_calepinage_kwh'], ecart['production_devis_kwh'])
        self.assertEqual(ecart['mention'], MENTION_ECART_DEVIS_BROUILLON)  # ACAL2092 : devis brouillon
        self.assertIs(ecart['recu'], False)
        self.assertEqual(ecart['devis'], devis.pk)


#: ACAL1010 — grandeur du bloc ``chiffrage`` → (clé de l'étude du devis, précision IMPRIMÉE). L'étude technique
#: (simulation) n'est PAS comparée : son écart est servi (ACAL995). Précision ``None`` : égalité exacte (le kWc
#: rangé). Précision ``0`` : le document imprime l'ENTIER, arrondi par ``round()`` Python (au pair le plus proche,
#: ``quote_engine/pricing.py`` : ``prod_kwh`` / ``eco_sans`` / ``eco_avec``) ; l'écran affiche lui aussi l'entier
#: (``fmtMad`` / ``decimals: 0``). La valeur brute servie est comparée à CET entier, sans tolérance : un écart
#: de 1 kWh ou de 1 MAD au chiffre imprimé est nommé (lot 23, ``docs/audits/l5-calepinage/lot23/chiffrage-devis.md``).
CHIFFRAGE_DEVIS_1010 = (('kwc', 'puissance_kwc', None), ('production_annuelle_kwh', 'production_annuelle', 0),
                        ('economie_annee1_mad', 'economies_annuelles', 0))


def _differe(servie, rangee, precision):
    if precision is None:
        return float(servie) != float(rangee)
    return round(float(servie), precision) != round(float(rangee), precision)


def ecarts_chiffrage_devis(contexte, porte, etude, regles_devis):
    """ACAL1010 — ``design-context`` (bloc ``chiffrage``) = ``chiffrer_conception`` = l'étude du devis, au même
    niveau de règles. Un écart nomme la grandeur et les deux valeurs. L'économie peut être omise des deux côtés ;
    kWc et production, jamais."""
    ecarts = ['%s : design-context = %r, chiffrer_conception = %r' % (cle, contexte.get(cle), porte.get(cle))
              for cle in ('regles_calcul', 'omissions') + tuple(c for c, _e, _p in CHIFFRAGE_DEVIS_1010)
              if contexte.get(cle) != porte.get(cle)]
    if porte.get('regles_calcul') != regles_devis:
        ecarts.append('niveau de règles : chiffrage = %r, devis = %r' % (porte.get('regles_calcul'), regles_devis))
    for grandeur, cle_etude, precision in CHIFFRAGE_DEVIS_1010:
        servie, rangee = (porte.get(grandeur) or {}).get('valeur'), etude.get(cle_etude)
        if grandeur == 'economie_annee1_mad' and servie is None and rangee is None:
            continue
        if servie is None or rangee is None or _differe(servie, rangee, precision):
            ecarts.append('%s : chiffrage = %r, devis %s = %r' % (grandeur, servie, cle_etude, rangee))
    return ecarts


def production_imprimee_de_l_option(devis, option):
    """ACAL1010 (lot 23) — la production que le document ``/proposal`` IMPRIME pour ``option``. Le sélecteur
    ``production_imprimee_du_devis`` sert la production UNIQUE. Sur un devis « les deux » aux champs divergents,
    le devis automatique par défaut, il rend ``None`` par contrat (``figures.production_imprimee``) : le document y
    imprime une production PAR option. On lit alors celle de l'option par la lecture de parité du moteur
    (``figures_depuis_proposition``, identité ``production_annuelle_kwh@<option>``), sur le même rendu. Aucune
    règle ici, et jamais l'étude relue par le test."""
    from apps.ventes.quote_engine.builder import build_quote_data
    from apps.ventes.quote_engine.figures import figures_depuis_proposition, identite
    from apps.ventes.selectors_calepinage import production_imprimee_du_devis

    unique = production_imprimee_du_devis(devis)
    if unique is not None:
        return unique
    mesures = figures_depuis_proposition({'quote': build_quote_data(devis, {'pdf_mode': 'full'})}).get(
        identite('production_annuelle_kwh', option))
    return mesures[0].valeur if mesures else None


class ChiffrageEgalDevisPur(SimpleTestCase):
    """ACAL1010 — la garde nomme l'écart (mutant : un design-context qui recalcule la production)."""

    @staticmethod
    def _bloc(kwc=6.39, production=10224.0):
        return {'regles_calcul': 15, 'omissions': [], 'kwc': {'valeur': kwc},
                'production_annuelle_kwh': {'valeur': production}, 'economie_annee1_mad': {'valeur': None}}

    def test_egal_partout_aucun_ecart(self):
        etude = {'puissance_kwc': 6.39, 'production_annuelle': 10224.4}
        self.assertEqual(ecarts_chiffrage_devis(self._bloc(), self._bloc(), etude, 15), [])

    def test_production_recalculee_par_le_design_context_est_nommee(self):
        etude = {'puissance_kwc': 6.39, 'production_annuelle': 10224}
        ecarts = ecarts_chiffrage_devis(self._bloc(production=9800.0), self._bloc(), etude, 15)
        self.assertIn("production_annuelle_kwh : design-context = {'valeur': 9800.0}, "
                      "chiffrer_conception = {'valeur': 10224.0}", ecarts)

    def test_devis_a_un_autre_kwc_ou_un_autre_niveau_est_nomme(self):
        etude = {'puissance_kwc': 7.1, 'production_annuelle': 10224}
        self.assertEqual(ecarts_chiffrage_devis(self._bloc(), self._bloc(), etude, 14),
                         ['niveau de règles : chiffrage = 15, devis = 14',
                          'kwc : chiffrage = 6.39, devis puissance_kwc = 7.1'])

    def test_un_kwh_ou_une_unite_d_economie_d_ecart_a_l_entier_imprime_est_nomme(self):
        # Valeurs synthétiques. La brute servie s'arrondit à l'entier imprimé (``round()`` au pair) : un document
        # qui imprime 1 de plus ou de moins sur la production ou sur l'économie est un écart nommé.
        bloc = dict(self._bloc(), economie_annee1_mad={'valeur': 10224.4})
        self.assertEqual(ecarts_chiffrage_devis(bloc, bloc, {'puissance_kwc': 6.39, 'production_annuelle': 10224,
                                                             'economies_annuelles': 10224}, 15), [])
        self.assertEqual(ecarts_chiffrage_devis(bloc, bloc, {'puissance_kwc': 6.39, 'production_annuelle': 10225,
                                                             'economies_annuelles': 10223}, 15),
                         ['production_annuelle_kwh : chiffrage = 10224.0, devis production_annuelle = 10225',
                          'economie_annee1_mad : chiffrage = 10224.4, devis economies_annuelles = 10223'])


class ChiffrageEgalDevis(BaseApiCalepinage):
    """ACAL1010 — chemin réel : conception rangée par le moteur (``relancer``), devis automatique généré
    (``build_devis_auto``), calepinage lié au devis ; trois lectures, une valeur par grandeur."""

    def setUp(self):
        super().setUp()
        # Le devis automatique compose panneau + onduleur depuis le catalogue de la société : sans lui,
        # ``decider_taille_residentielle`` refuse (« complétez-le (panneau, onduleur) »). Catalogue minimal,
        # mêmes désignations que ``test_acal_cible_lead.CibleDuLeadTest`` (même chemin relancer -> devis auto).
        for nom, sku, prix in (
                ('Panneau Jinko 550W', 'A1010-PAN', 1100),
                ('Onduleur réseau Huawei 5kW Monophasé', 'A1010-ONDR', 14000),
                ('Onduleur hybride Deye 5kW Monophasé', 'A1010-ONDH', 17000),
                ('Batterie Dyness 5 kWh', 'A1010-BAT', 17000)):
            Produit.objects.create(company=self.company, nom=nom, sku=sku, prix_vente=Decimal(prix),
                                   prix_achat=Decimal('1'), quantite_stock=100)

    def test_chiffrage_egal_devis(self):
        from apps.crm.models import Lead
        from apps.ventes.selectors_calepinage import economie_imprimee_du_devis
        from apps.ventes.services import build_devis_auto, chiffrer_conception, conception_ou_calcul, relancer

        lead = Lead.objects.create(company=self.company, nom='Chiffrage', prenom='1010', ville='Casablanca',
                                   email='chiffrage1010@example.com', facture_hiver=Decimal('1800'))
        relancer(lead, company=self.company, declencheur={'origine': 'manuel', 'champs': []})
        devis = build_devis_auto(lead=lead, user=self.user, company=self.company)
        calepinage = Calepinage.objects.create(company=self.company, lead_id=lead.pk, devis=devis,
                                               titre='Chiffrage 1010')
        reponse = self.api.get(f'{url_detail(calepinage.pk)}design-context/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        porte = chiffrer_conception(calepinage=calepinage, company=self.company)
        devis.refresh_from_db()
        # L'option que le chiffrage sert (``chiffrage_conception._depuis_conception`` : ``option_retenue``,
        # « sans » à défaut) ; le devis est lu sur CETTE option, tel que son document l'IMPRIME : le produit
        # (sélecteurs du rendu ``/proposal``), jamais une relecture de son étude rangée par le test.
        conception, _en_cours = conception_ou_calcul(self.company, lead.pk)
        option = (conception or {}).get('option_retenue') or 'sans'
        imprime = {'puissance_kwc': (devis.etude_params or {}).get('puissance_kwc'),
                   'production_annuelle': production_imprimee_de_l_option(devis, option),
                   'economies_annuelles': economie_imprimee_du_devis(devis, option)}
        self.assertEqual(ecarts_chiffrage_devis(reponse.data['chiffrage'], porte, imprime,
                                                devis.regles_calcul), [])
