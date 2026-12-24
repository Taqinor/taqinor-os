"""ACAL49 — la complétude de la simulation : « borne haute » et quantiles
masqués tant que le socle physique n'est pas saisi (D-ACAL-7).

Constat C-ACAL-076 : une société sans réglages de pertes publiait un PR de
100 % et un P90 calculés sur une chaîne où salissure, LID, mismatch, ohmique,
qualité module et indisponibilité étaient OMIS — un chiffre optimiste
présenté comme une production bancable.

Désormais (source UNIQUE : ``chaine_pertes.completude_de_la_chaine``, lue
par ``_bloc_production``) : ``cascade.etapes_omises`` (toutes les chaînes,
pans compris), ``production.total.complete`` / ``socle_manquant`` /
``mention`` (« borne haute — N pertes non renseignées »), PR, P75, P90 et
P95 à ``null`` avec leur motif (au total, par pan, et dans le bloc
``incertitude``), et l'avertissement EN TÊTE. Le P50 reste publié.

Chaîne RÉELLE (``simuler_calepinage``, client rejoué CALX5), aucun mock de
la chaîne.

Run :
    python manage.py test apps.calepinage.tests.test_acal_completude_simulation -v2
"""
from __future__ import annotations

import copy

from django.test import SimpleTestCase

from apps.calepinage.services.chaine_pertes import (
    CLE_CASCADES_PAR_PAN, SOCLE_PHYSIQUE, _motif_quantile, appliquer_chaine,
    cascade_de_la_somme, completude_de_la_chaine,
)
from apps.calepinage.services.p50p90 import bankable
from apps.calepinage.services.simulation import simuler_calepinage

from .test_acal_multi_pans import _ClientParOrientation, _layout, _zone
from .test_calx5_simulation import (
    LAYOUT, MATERIEL, REGLAGES, _Calepinage, _ClientRejoue,
)
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

REFERENCE = 'Cas de TEST ACAL49 — aucune valeur produit'


def _poste(nom, pct):
    return {'poste': nom, 'pct': pct, 'source': 'societe',
            'reference': REFERENCE}


#: Le SOCLE entièrement saisi et sourcé (noms du catalogue des postes).
SOCLE_SAISI = [
    _poste('salissure', 2.0), _poste('mismatch', 1.5), _poste('lid', 1.0),
    _poste('ohmique_dc', 1.0), _poste('ohmique_ac', 0.5),
    _poste('qualite_module', 0.5), _poste('indisponibilite', 1.0),
]

REGLAGES_SIGMAS = copy.deepcopy(REGLAGES)
REGLAGES_SIGMAS['simulation'].update({
    'sigma_modele_pct': {'valeur': 3.0, 'source': 'societe',
                         'reference': REFERENCE},
    'sigma_biais_meteo_pct': {'valeur': 1.0, 'source': 'societe',
                              'reference': REFERENCE},
})


def _compte(mention):
    """Le N de « borne haute — N pertes non renseignées » (0 sans mention)."""
    if not mention:
        return 0
    return int(mention.split('—')[1].split()[0])


#: D-ACAL-316 — la fiche porte sa NOCT : sans Uc ni NOCT, la chaleur entre au socle.
MATERIEL_CHAUD = dict(MATERIEL, module=dict(MATERIEL['module'], noct_c=45.0))

_SERIE_PAN = {'pas_minutes': 60, 'colonne_energie': 'p_w',
              'points': [{'annee': 2020, 'mois': 6, 'jour': 21,
                          'heure': heure, 'p_w': 1000.0 * heure,
                          'gi_w_m2': 100.0 * heure, 't2m_c': 25.0}
                         for heure in range(8, 16)]}


def _chaine_de_pan(postes):
    """La cascade RÉELLE d'un pan dont seuls ``postes`` sont saisis."""
    # Lot 67 — la fiche porte ses données de chaleur : sans elles, la chaleur entre au socle.
    contexte = {'meteo': {'heure': {'base': None}},
                'fiche_module': {'temp_coeff_pmax_pct_c': -0.35, 'noct_c': 45.0},
                'postes_saisis': postes, 'hash_entree': 'acal49'}
    return appliquer_chaine(_SERIE_PAN, contexte, phase='pan')[1]


def _simuler(*, pertes=None, layout=None, reglages=None, client=None):
    calepinage = _Calepinage(layout=copy.deepcopy(layout or LAYOUT),
                             pertes=pertes)
    return simuler_calepinage(
        calepinage, client=client or _ClientRejoue(), materiel=MATERIEL_CHAUD,
        reglages=reglages or REGLAGES_SIGMAS, enregistrer=False)['blocs']


class CompletudeTest(SimpleTestCase):

    def test_societe_sans_reglages_borne_haute(self):
        blocs = _simuler()
        total = blocs['production']['total']

        self.assertFalse(total['complete'])
        self.assertEqual(total['socle_manquant'], list(SOCLE_PHYSIQUE))
        self.assertTrue(total['mention'].startswith('borne haute — '))
        self.assertIn('pertes non renseignées', total['mention'])
        self.assertIsNotNone(total['p50_kwh'])
        for cle in ('performance_ratio', 'p75_kwh', 'p90_kwh', 'p95_kwh'):
            self.assertIsNone(total[cle], cle)
            self.assertTrue(total[f'{cle}_motif'], cle)
            self.assertIn('salissure', total[f'{cle}_motif'])
        for etape in SOCLE_PHYSIQUE:
            self.assertIn(etape, blocs['cascade']['etapes_omises'])
        self.assertTrue(blocs['avertissements'][0].startswith(
            'Production publiée en « borne haute'))
        quantiles = blocs['incertitude']['quantiles']
        for cle in ('p75_kwh', 'p90_kwh', 'p95_kwh'):
            self.assertIsNone(quantiles[cle], cle)
        self.assertEqual(blocs['incertitude']['motif_refus'],
                         total['performance_ratio_motif'])

    def test_socle_saisi_complet(self):
        blocs = _simuler(pertes=SOCLE_SAISI)
        total = blocs['production']['total']

        self.assertTrue(total['complete'], total['socle_manquant'])
        self.assertEqual(total['socle_manquant'], [])
        self.assertIsNotNone(total['performance_ratio'])
        self.assertIsNotNone(total['p90_kwh'])
        self.assertIsNotNone(total['p95_kwh'])
        self.assertEqual(total['performance_ratio_motif'], '')
        self.assertIsNotNone(blocs['incertitude']['quantiles']['p90_kwh'])
        # ACAL2037 — socle complet : plus aucune « borne haute » ; les autres
        # omissions (IAM, horizon… sans entrée) restent LISTÉES, jamais
        # présentées comme une borne.
        self.assertEqual(total['mention'], '')

    def test_omission_d_un_pan_comptee_dans_le_marqueur(self):
        # Deux chaînes de pan RÉELLES : l'IAM s'applique sur la première (un
        # poste « iam » saisi et sourcé), s'omet sur la seconde. La cascade de
        # la SOMME la dit appliquée — mais le marqueur la compte omise.
        chaine = _chaine_de_pan

        avec_iam = chaine(SOCLE_SAISI + [_poste('iam', 3.0)])
        sans_iam = chaine(SOCLE_SAISI)
        self.assertNotIn('iam', avec_iam['etapes_omises'])
        self.assertIn('iam', sans_iam['etapes_omises'])

        somme = cascade_de_la_somme([avec_iam, sans_iam], None, None)
        iam = next(e for e in somme['etapes'] if e['etape'] == 'iam')
        self.assertFalse(iam['motif_omission'])
        self.assertIn('iam', somme['etapes_omises'])
        completude = completude_de_la_chaine(
            somme, {CLE_CASCADES_PAR_PAN: {'A': avec_iam, 'B': sans_iam}})
        seule_a = completude_de_la_chaine(avec_iam)
        # Le marqueur de la somme compte UNE omission de plus que la chaîne
        # qui a l'IAM : celle du pan qui ne l'a pas (ACAL2037 : la mention
        # ne compte plus que le socle, les facultatives sont dans la liste).
        self.assertGreater(len(completude['non_renseignees']),
                           len(seule_a['non_renseignees']))
        self.assertIn('iam', completude['non_renseignees'])
        self.assertNotIn('iam', seule_a['non_renseignees'])

    def test_une_etape_appliquee_sur_une_partie_dit_sa_couverture(self):
        # R69 — la perte n'est comptée que sur les modules du pan qui
        # l'applique : la ligne de la somme le DIT (modules, pan, motif).
        avec_iam = _chaine_de_pan(SOCLE_SAISI + [_poste('iam', 3.0)])
        sans_iam = _chaine_de_pan(SOCLE_SAISI)
        plans = [{'pan': 'Toit', 'modules': 5, 'kwc': 3.5},
                 {'pan': 'Ombrière', 'modules': 16, 'kwc': 11.2}]
        somme = cascade_de_la_somme([avec_iam, sans_iam], None, None,
                                    {'plans': plans})
        iam = next(e for e in somme['etapes'] if e['etape'] == 'iam')
        couverture = iam['entree']['couverture']
        self.assertEqual(couverture['modules_comptes'], 5)
        self.assertEqual(couverture['modules_total'], 21)
        self.assertEqual([pan['pan'] for pan in couverture['pans_omis']],
                         ['Ombrière'])
        self.assertTrue(couverture['texte'].startswith(
            'Comptée sur 5 modules sur 21 seulement ; non comptée sur '
            '« Ombrière » (16 modules)'))
        # La ligne du pan qui l'applique n'est pas modifiée en place.
        iam_a = next(e for e in avec_iam['etapes'] if e['etape'] == 'iam')
        self.assertNotIn('couverture', iam_a['entree'])

    def test_une_etape_appliquee_partout_ne_change_pas(self):
        # R69 — un toit seul (toutes ses lignes appliquées) : aucune mention,
        # l'entrée publiée reste celle du pan.
        avec_iam = _chaine_de_pan(SOCLE_SAISI + [_poste('iam', 3.0)])
        somme = cascade_de_la_somme(
            [avec_iam], None, None,
            {'plans': [{'pan': 'Toit', 'modules': 5, 'kwc': 3.5}]})
        for etape in somme['etapes']:
            if etape['motif_omission'] or not etape.get('entree'):
                continue
            self.assertNotIn('couverture', etape['entree'], etape['etape'])
        iam = next(e for e in somme['etapes'] if e['etape'] == 'iam')
        iam_a = next(e for e in avec_iam['etapes'] if e['etape'] == 'iam')
        self.assertEqual(iam['entree'], iam_a['entree'])

    def test_phrase_de_completude_juste(self):
        # ACAL2037 — socle saisi, facultatives omises : complet, mention vide
        # (les omises restent listées) ; une perte du socle manque : le N de
        # la mention est la longueur de ``socle_manquant`` servi avec elle.
        complet = completude_de_la_chaine(_chaine_de_pan(SOCLE_SAISI))
        self.assertTrue(complet['complete'])
        self.assertEqual(complet['mention'], '')
        self.assertTrue(complet['non_renseignees'])
        incomplet = completude_de_la_chaine(_chaine_de_pan(
            [p for p in SOCLE_SAISI if p['poste'] != 'lid']))
        self.assertFalse(incomplet['complete'])
        self.assertEqual(incomplet['socle_manquant'], ['lid'])
        self.assertEqual(incomplet['mention'],
                         'borne haute — 1 perte non renseignée')
        # Lot 66 — le total des pertes dit qu'il est partiel, du même compte (vide sur un résultat complet).
        self.assertEqual(incomplet['mention_pertes'], 'partiel — 1 perte non renseignée, non comptée dans ce total')
        self.assertEqual(complet['mention_pertes'], '')
        sans_rien = completude_de_la_chaine(_chaine_de_pan([]))
        self.assertEqual(_compte(sans_rien['mention']),
                         len(sans_rien['socle_manquant']))

    def test_p75_p95_masques_comme_p90(self):
        total = _simuler()['production']['total']
        motifs = {total[f'{cle}_motif'] for cle in
                  ('p75_kwh', 'p90_kwh', 'p95_kwh', 'performance_ratio')}
        self.assertEqual(len(motifs), 1)
        self.assertTrue(motifs.pop())

    def test_un_quantile_absent_porte_toujours_sa_raison(self):
        # R58 obs. 6 — « Cette valeur n'est pas publiée » ne sert jamais un
        # motif vide : un quantile None, complet ou non, dit pourquoi.
        for pertes, reglages in ((None, None), (SOCLE_SAISI, REGLAGES),
                                 (SOCLE_SAISI, None)):
            total = _simuler(pertes=pertes, reglages=reglages)[
                'production']['total']
            for cle in ('p75_kwh', 'p90_kwh', 'p95_kwh'):
                if total[cle] is None:
                    self.assertTrue(total[f'{cle}_motif'], (pertes, cle))
                else:
                    self.assertEqual(total[f'{cle}_motif'], '', cle)

    def test_motif_du_quantile_refuse_par_bankable_hors_completude(self):
        # Socle complet (aucun masque) mais σ refusé : la raison de
        # ``bankable`` part avec la valeur, jamais ``''``.
        refus = bankable(1000.0)  # aucune année, aucun σ saisi ⇒ refus
        self.assertIsNone(refus['p90_kwh'])
        self.assertTrue(refus['commentaire'])
        for cle in ('p75_kwh', 'p90_kwh', 'p95_kwh'):
            self.assertEqual(_motif_quantile('', refus, cle),
                             refus['commentaire'])
        nul = bankable(0.0)  # production nulle : P50 ≤ 0
        self.assertEqual(_motif_quantile('', nul, 'p90_kwh'),
                         nul['commentaire'])
        # Le motif de complétude prime ; un quantile publié reste sans motif.
        self.assertEqual(_motif_quantile('socle manquant', refus, 'p90_kwh'),
                         'socle manquant')
        publie = bankable(1000.0, totaux_par_annee={2020: 950.0, 2021: 1050.0})
        self.assertIsNotNone(publie['p90_kwh'])
        self.assertEqual(_motif_quantile('', publie, 'p90_kwh'), '')

    def test_sigma_societe_par_pan(self):
        # Socle saisi : le P90 de chaque pan est publié, avec les σ saisis
        # (modèle + biais) même sans σ météo mesurable par pan.
        blocs = _simuler(pertes=SOCLE_SAISI,
                         layout=_layout(_zone(1, 8, 90.0),
                                        _zone(2, 8, 270.0)),
                         client=_ClientParOrientation())
        for ligne in blocs['production']['par_pan']:
            self.assertIsNotNone(ligne['p90_kwh'], ligne['pan'])
        # Socle manquant : masqué aussi par pan.
        masque = _simuler(layout=_layout(_zone(1, 8, 90.0),
                                         _zone(2, 8, 270.0)),
                          client=_ClientParOrientation())
        for ligne in masque['production']['par_pan']:
            self.assertIsNone(ligne['p90_kwh'])
            self.assertIsNone(ligne['performance_ratio'])
            self.assertIsNotNone(ligne['p50_kwh'])

    def test_relecture_identique(self):
        premier = _simuler()
        second = _simuler()
        self.assertEqual(premier['production']['total'],
                         second['production']['total'])

    def test_acal2037_phrase_relue_au_resultat_servi_apres_nouvelle_simulation(self):
        # ACAL2037 (persistance) — la phrase du résultat SIMULÉ puis relu (aller-retour JSON, comme
        # le résultat rangé et servi) : socle complet ⇒ vide ; une perte du socle manque ⇒ « 1 perte »
        # = la longueur de ``socle_manquant`` SERVI avec elle ; une nouvelle simulation complète ⇒ vide.
        import json

        def servi(pertes):
            return json.loads(json.dumps(_simuler(pertes=pertes)['production']['total']))

        incomplet = servi([p for p in SOCLE_SAISI if p['poste'] != 'lid'])
        self.assertFalse(incomplet['complete'])
        self.assertEqual(incomplet['socle_manquant'], ['lid'])
        self.assertEqual(incomplet['mention'], 'borne haute — 1 perte non renseignée')
        self.assertEqual(_compte(incomplet['mention']), len(incomplet['socle_manquant']))
        complet = servi(SOCLE_SAISI)
        self.assertTrue(complet['complete'])
        self.assertEqual(complet['mention'], '')
        self.assertNotIn('borne haute', json.dumps(complet))
        self.assertEqual(servi(SOCLE_SAISI), complet)  # relire ⇒ identique


class ARenseignerTest(SimpleTestCase):
    """ACAL699 — chaque perte non renseignée : le champ, et où LIRE la valeur."""

    def test_aller_retour_du_motif_d_etape_omise(self):
        from apps.calepinage.services import a_renseigner as ar
        from apps.calepinage.services.etapes import etape_omise

        for champ in ('simulation.salissure_mensuelle_pct',
                      'simulation.lid_par_techno (ligne « mono »)'):
            motif = etape_omise('X', 'Absent.', champ=champ)['motif_omission']
            self.assertEqual(ar._champ_du_motif(motif), champ)

    def test_societe_sans_reglages_nomme_salissure_lid_mismatch(self):
        blocs = _simuler()
        bloc = blocs['cascade']['a_renseigner']
        cascade = blocs['cascade']
        # Référence INDÉPENDANTE : les étapes comptées se relisent sur la
        # cascade, le nombre à compter sur la mention publiée.
        comptees = sum(1 for e in cascade['etapes']
                       if not e['motif_omission'])
        self.assertEqual(bloc['etapes_comptees'], comptees)
        self.assertEqual(bloc['etapes_a_compter'], comptees + len(
            completude_de_la_chaine(cascade)['non_renseignees']))
        par_etape = {ligne['etape']: ligne for ligne in bloc['lignes']}
        for etape in ('salissure', 'lid', 'mismatch_fabricant'):
            ligne = par_etape[etape]
            self.assertEqual(ligne['nature'], 'reglage_societe')
            self.assertEqual(ligne['cible'],
                             {'onglet': 'reglages', 'champ': ligne['cle']})
            self.assertIn("Aucune valeur n'est proposée ici.",
                          ligne['ou_trouver'])
            self.assertFalse(any(c.isdigit() for c in ligne['ou_trouver']),
                             ligne['ou_trouver'])

    def test_reglage_rempli_mais_table_sans_ligne_sert_le_motif(self):
        # ACAL1934 — la société a REMPLI la table des coefficients par type de
        # pose (profil de départ : « pose_libre », « dos_isole »), mais le
        # calepinage est « south » : la ligne « Chaleur des panneaux » doit
        # citer la vraie cause, pas « aucune valeur ». Chemin réel : l'étape
        # thermique s'omet, ``construire`` lit son motif.
        from apps.calepinage.services import a_renseigner as ar
        from apps.calepinage.services.etapes import thermique

        serie = {'pas_minutes': 60, 'points': [
            {'annee': 2020, 'mois': 7, 'jour': 15, 'heure': 12, 'p_w': 4000.0,
             'gi_w_m2': 950.0, 't2m_c': 35.0, 'ws10m': 1.5}]}
        table = {'pose_libre': {'uc_w_m2k': 29.0, 'uv_w_m3sk': 0.0,
                                'source': 'profil', 'reference': 'x'},
                 'dos_isole': {'uc_w_m2k': 15.0, 'uv_w_m3sk': 0.0,
                               'source': 'profil', 'reference': 'x'}}
        contexte = {
            'fiche_module': {'temp_coeff_pmax_pct_c': -0.35},
            'plans': [{'cle': 'A', 'kind': 'south'}],
            'reglages_simulation': {'thermique_par_pose': {
                'valeur': table, 'source': 'societe', 'reference': 'T'}}}
        _, etape = thermique.appliquer(serie, contexte)
        etape['etape'] = 'thermique'
        bloc = ar.construire({'etapes': [etape]}, ['thermique'])
        ligne = bloc['lignes'][0]
        self.assertEqual((ligne['nature'], ligne['cle']),
                         ('reglage_societe', 'thermique_par_pose'))
        self.assertEqual(ligne['motif'], 'aucune ligne « Plein sud » dans la '
                         'table société des coefficients par type de pose.')
        # Le cas commun : table vide ⇒ aucune clé « motif » (vraiment vide).
        contexte.pop('reglages_simulation')
        _, vide = thermique.appliquer(serie, contexte)
        vide['etape'] = 'thermique'
        ligne = ar.construire({'etapes': [vide]}, ['thermique'])['lignes'][0]
        self.assertNotIn('motif', ligne)

    def test_acal2144_la_ligne_de_fiche_nomme_le_produit_du_module_pose(self):
        """ACAL2144 — « Renseigner » : la ligne porte l'identifiant du panneau dont la fiche n'a pas le champ."""
        sans = {k: v for k, v in MATERIEL_CHAUD['module'].items() if k != 'temp_coeff_pmax_pct_c'}
        materiel = dict(MATERIEL_CHAUD, module=sans, produits={'module': 42})
        blocs = simuler_calepinage(
            _Calepinage(layout=copy.deepcopy(LAYOUT)), client=_ClientRejoue(),
            materiel=materiel, reglages=REGLAGES_SIGMAS, enregistrer=False)['blocs']
        fiches = [li for li in blocs['cascade']['a_renseigner']['lignes'] if li['nature'] == 'fiche_panneau']
        self.assertIn('thermique', [li['etape'] for li in fiches])
        for ligne in fiches:
            self.assertEqual(ligne['cible']['produit_id'], 42, ligne['etape'])

    def test_acal2144_le_produit_est_celui_du_module_qui_manque_du_champ(self):
        """Module posé d'abord ; un module dont la fiche porte le champ n'est jamais désigné ; inconnu : pas de clé."""
        from apps.calepinage.services import a_renseigner as ar
        from apps.calepinage.services.etapes import etape_omise

        etape = dict(etape_omise('lid', 'Absent.', champ='fiche_module.techno_cellule'), etape='lid')
        complet, vide = {'techno_cellule': 'mono'}, {'pmax_wc': 400}
        contexte = {'fiche_module': complet, 'fiche_module_pose': vide, 'materiel': {
            'produits': {'module': 7}, 'fiches_modules': {9: {'specs': vide}}}}
        cible = ar.construire({'etapes': [etape]}, ['lid'], contexte)['lignes'][0]['cible']
        self.assertEqual(cible['produit_id'], 9)
        contexte['materiel'] = {}
        cible = ar.construire({'etapes': [etape]}, ['lid'], contexte)['lignes'][0]['cible']
        self.assertNotIn('produit_id', cible)

    def test_un_champ_de_site_n_est_jamais_un_reglage(self):
        # Mutant « serie.points traité comme un réglage » : échec ici.
        from apps.calepinage.services import a_renseigner as ar
        from apps.calepinage.services.etapes import etape_omise

        etapes = []
        for nom, champ in (('horizon', 'serie.points'),
                           ('lid', 'fiche_module.techno_cellule'),
                           ('salissure', 'simulation.salissure_mensuelle_pct')):
            etape = etape_omise(nom, 'Absent.', champ=champ)
            etape['etape'] = nom
            etapes.append(etape)
        bloc = ar.construire({'etapes': etapes},
                             ['horizon', 'lid', 'salissure'])
        natures = {ligne['etape']: ligne['nature'] for ligne in bloc['lignes']}
        self.assertEqual(natures, {'lid': 'fiche_panneau',
                                   'salissure': 'reglage_societe'})
        self.assertEqual([n['etape'] for n in bloc['non_localisables']],
                         ['horizon'])
        self.assertEqual(bloc['etapes_comptees'], 0)
        self.assertEqual(bloc['etapes_a_compter'], 3)

    def test_acal699_la_ligne_porte_libelle_unite_et_ou_lire_du_registre(self):
        """ACAL699 — chaque ligne porte libellé, unité, référence du registre et cible de fiche."""
        from apps.calepinage.services import a_renseigner as ar
        from apps.calepinage.services.etapes import etape_omise
        from apps.calepinage.services.parametres_cles import registre

        etapes = []
        for nom, champ in (('lid', 'fiche_module.techno_cellule'),
                           ('salissure', 'simulation.salissure_mensuelle_pct')):
            etape = etape_omise(nom, 'Absent.', champ=champ)
            etape['etape'] = nom
            etapes.append(etape)
        bloc = ar.construire({'etapes': etapes}, ['lid', 'salissure'])
        lignes = {ligne['etape']: ligne for ligne in bloc['lignes']}
        libelle, unite, reference = registre('simulation')['salissure_mensuelle_pct']
        sal = lignes['salissure']
        self.assertEqual((sal['libelle_champ'], sal['unite']), (libelle, unite))
        self.assertTrue(sal['ou_trouver'].startswith('Où lire la valeur : ' + reference))
        lid = lignes['lid']
        self.assertEqual(lid['ou_trouver'], 'Fiche technique du panneau : champ « techno_cellule »,'
                         ' à lire sur la fiche du fabricant')
        self.assertEqual(lid['cible'], {'onglet': 'fiches', 'champ': 'techno_cellule'})

    def test_resultat_complet_aucune_ligne(self):
        from apps.calepinage.services import a_renseigner as ar

        bloc = ar.construire({'etapes': [{'etape': 'thermique',
                                          'motif_omission': ''}]}, [])
        self.assertEqual(bloc['lignes'], [])
        self.assertEqual(bloc['etapes_a_compter'], bloc['etapes_comptees'])

    def test_un_champ_de_fiche_declare_par_une_etape_ne_part_pas_sur_le_calepinage(self):
        # ACAL699 — niveau_irradiance et qualite_module nommaient
        # « FicheTechnique.* » (fiche du PANNEAU) : hors registre, donc « il se
        # corrige sur le calepinage lui-même » (faux). Chaque champ de fiche
        # déclaré par une étape se localise comme ses jumelles ; un champ de
        # fiche d'équipement (onduleur, optimiseur) le dit.
        from apps.calepinage.services import a_renseigner as ar
        from apps.calepinage.services.etapes import (
            etape_omise, niveau_irradiance, onduleur, optimiseur,
            qualite_module)

        panneau = (niveau_irradiance.CHAMP_AFFICHE,
                   qualite_module.CHAMP_MIN_AFFICHE,
                   qualite_module.CHAMP_MAX_AFFICHE)
        equipement = (onduleur.CHAMP_FICHE_RENDEMENT,
                      optimiseur.CHAMP_RENDEMENT)
        for champ in panneau + equipement:
            etape = etape_omise('X', 'Absent.', champ=champ)
            etape.update({'etape': 'x', 'libelle': 'X'})
            bloc = ar.construire({'etapes': [etape]}, ['x'])
            for ailleurs in bloc['non_localisables']:
                self.assertNotIn('sur le calepinage lui-même',
                                 ailleurs['motif'], champ)
            if champ in panneau:
                self.assertEqual(bloc['non_localisables'], [], champ)
                self.assertEqual(bloc['lignes'][0]['nature'], 'fiche_panneau')
                self.assertEqual(bloc['lignes'][0]['cible']['onglet'], 'fiches')
            else:
                self.assertEqual(bloc['lignes'], [], champ)
                self.assertIn('fiche technique de',
                              bloc['non_localisables'][0]['motif'])
