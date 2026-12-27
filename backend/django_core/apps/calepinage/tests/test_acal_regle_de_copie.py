"""ACAL117 (D-ACAL-15, C-ACAL-011/090) — UNE règle de copie (Dupliquer,
modèle) : pertes copiées, aucun résultat ni saisie de site, variantes NON
retenues et sans résultat, implantation translatée sur le repère du lead
cible, version d'origine déposée.

Services réels ; rien n'est mocké.

Run :
    python manage.py test apps.calepinage.tests.test_acal_regle_de_copie -v2
"""
import copy
from decimal import Decimal
from unittest import mock

from django.test import SimpleTestCase

from apps.calepinage.models import (
    Calepinage, CalepinageVariante, CalepinageVersion,
)
from apps.calepinage.services.modeles import (
    ModeleInvalide, creer_depuis_modele, marquer_modele,
)
from apps.calepinage.services.variantes import (
    creer_variante, dupliquer, retenir_variante,
)
from apps.crm.models import Lead

from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS
from .test_api_liste import BaseApiCalepinage

CASA = {'lat': 33.5731, 'lng': -7.5898}
MARRAKECH = {'lat': 31.6295, 'lng': -7.9811}

POSTES = [{'poste': 'iam', 'libelle': 'IAM', 'pct': 3.0, 'source': None,
           'reference': '', 'mensuel': None},
          {'poste': 'cablage', 'libelle': 'Câblage', 'pct': 1.5,
           'source': None, 'reference': '', 'mensuel': None},
          {'poste': 'mismatch', 'libelle': 'Mismatch', 'pct': 2.0,
           'source': None, 'reference': '', 'mensuel': None}]


def _document():
    return {
        'version': 2,
        'pin': dict(CASA),
        'outline': [[CASA['lat'], CASA['lng']],
                    [CASA['lat'] + 0.0001, CASA['lng']],
                    [CASA['lat'] + 0.0001, CASA['lng'] + 0.0001]],
        'zones': [{'id': 'z1', 'label': 'Pan Sud',
                   'vertices': [[CASA['lng'], CASA['lat']],
                                [CASA['lng'] + 0.0001, CASA['lat']],
                                [CASA['lng'] + 0.0001,
                                 CASA['lat'] + 0.0001]],
                   'geometry': {'count': 12, 'azimuthDeg': 180,
                                'tiltDeg': 15}}],
        'consumption': {'annualKwh': 9000},
    }


class RegleDeCopieTest(BaseApiCalepinage):
    def setUp(self):
        super().setUp()
        self.source = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='QA-ACAL-MODELE',
            roof_layout=_document(), layout_hash='c' * 64,
            version_moteur='2.1.0',
            pertes=copy.deepcopy(POSTES),
            resultat={'simulation': {'hash_entree': 'site-origine'},
                      'raccordement_saisie': {'type': 'mono'}},
            roof_image='roofs/1/calepinage-rendu.png')
        self.variante = creer_variante(self.source, nom='V',
                                       roof_layout=_document(),
                                       resultat={'production': {'p50': 1}})
        retenir_variante(self.variante, appliquer=False)
        # ACON11 — la cible d'une copie a un repère toit (sinon 409).
        Lead.objects.filter(pk=self.lead_2.pk).update(roof_point=dict(CASA))

    def test_dupliquer_copie_pertes_sans_resultat(self):
        copie = dupliquer(self.source, user=self.user, lead_id=self.lead_2.pk)
        copie = Calepinage.objects.get(pk=copie.pk)
        attendu = {cle: valeur for cle, valeur in _document().items()
                   if cle != 'consumption'}
        self.assertEqual(copie.roof_layout, attendu)
        self.assertEqual(copie.pertes, POSTES)
        self.assertIsNone(copie.resultat)
        self.assertEqual(copie.roof_image, '')
        # Lot 2 critique #14 — pas de version de moteur sans résultat.
        self.assertEqual(copie.version_moteur, '')

    def test_acal1253_relire_la_copie_en_base_donne_le_meme_onduleur(self):
        """ACAL1253 — dupliquer (onduleur de la conception) puis relire la copie en base ⇒ même onduleur."""
        from unittest import mock

        conception = OnduleurDeLOriginalTest.CONCEPTION
        source = self.source
        with mock.patch('apps.calepinage.services.devis_retenu.conception_du_calepinage',
                        side_effect=lambda c: conception if c.pk == source.pk else None), \
                mock.patch('apps.calepinage.services.equipements._produit_actif',
                           side_effect=lambda company, identifiant, type_fiche: identifiant), \
                mock.patch('apps.calepinage.services.equipements._panneaux_poses', return_value=24):
            copie = dupliquer(source, user=self.user, lead_id=self.lead_2.pk)
        relue = Calepinage.objects.get(pk=copie.pk)
        self.assertEqual(relue.resultat['entree_electrique']['onduleur_produit'], 42)
        self.assertEqual(relue.resultat['onduleur_repris'],
                         {'calepinage': source.pk, 'onduleur_produit': 42})

    def test_dupliquer_ne_copie_pas_la_retenue(self):
        copie = dupliquer(self.source, user=self.user, lead_id=self.lead_2.pk)
        variantes = CalepinageVariante.objects.filter(calepinage=copie)
        self.assertEqual(variantes.count(), 1)
        for variante in variantes:
            self.assertFalse(variante.retenue)
            self.assertIsNone(variante.resultat)

    def test_copie_porte_sa_version_d_origine(self):
        copie = dupliquer(self.source, user=self.user, lead_id=self.lead_2.pk)
        versions = CalepinageVersion.objects.filter(calepinage=copie)
        self.assertEqual(versions.count(), 1)
        version = versions.get()
        self.assertEqual(version.libelle,
                         f"Conception d'origine (copie de #{self.source.pk})")
        self.assertIsNone(version.resultat)
        self.assertEqual(version.roof_layout, copie.roof_layout)

    def test_modele_translate_sur_le_lead_cible(self):
        marquer_modele(self.source, user=self.user)
        cible = Lead.objects.create(company=self.company, nom='Marrakech',
                                    roof_point=dict(MARRAKECH))
        copie = creer_depuis_modele(self.source, user=self.user,
                                    lead_id=cible.pk)
        copie = Calepinage.objects.get(pk=copie.pk)
        document = copie.roof_layout
        self.assertAlmostEqual(document['pin']['lat'], MARRAKECH['lat'], 6)
        self.assertAlmostEqual(document['pin']['lng'], MARRAKECH['lng'], 6)
        premier = document['zones'][0]['vertices'][0]
        self.assertAlmostEqual(premier[0], MARRAKECH['lng'], 4)
        self.assertAlmostEqual(premier[1], MARRAKECH['lat'], 4)
        self.assertAlmostEqual(document['outline'][0][0], MARRAKECH['lat'], 4)
        self.assertNotIn('consumption', document)
        self.assertIsNone(copie.resultat)
        self.assertEqual(copie.roof_image, '')
        self.assertEqual(copie.pertes, POSTES)

    def test_modele_porte_le_materiel_jamais_les_temperatures(self):
        """ACAL959 — module et onduleur suivent ; températures jamais."""
        self.source.resultat = {'entree_electrique': {
            'module_produit': 11, 'onduleur_produit': 22,
            'temperature_min_c': -10, 'temperature_max_c': 70,
            'cle_future': 'x'}}
        self.source.save(update_fields=['resultat'])
        marquer_modele(self.source, user=self.user)
        cible = Lead.objects.create(company=self.company, nom='Agadir',
                                    roof_point=dict(MARRAKECH))
        copie = Calepinage.objects.get(pk=creer_depuis_modele(
            self.source, user=self.user, lead_id=cible.pk).pk)
        # Lot 22 (Q-a) — l'onduleur désigné sur le modèle est « repris » (provenance : le modèle).
        self.assertEqual(copie.resultat, {'entree_electrique': {
            'module_produit': 11, 'onduleur_produit': 22},
            'onduleur_repris': {'calepinage': self.source.pk, 'onduleur_produit': 22}})
        version = CalepinageVersion.objects.get(calepinage=copie)
        self.assertIsNone(version.resultat)

    def test_modele_variantes_translatees_sans_consommation(self):
        """Lot 2 critique #6 — chaque VARIANTE du modèle suit la règle de la
        conception (D-ACAL-15) : translatée sur le lead cible, sans la
        consommation d'un autre client, empreinte recalculée."""
        marquer_modele(self.source, user=self.user)
        cible = Lead.objects.create(company=self.company, nom='Marrakech',
                                    roof_point=dict(MARRAKECH))
        copie = creer_depuis_modele(self.source, user=self.user,
                                    lead_id=cible.pk)
        variantes = list(CalepinageVariante.objects.filter(calepinage=copie))
        self.assertEqual(len(variantes), 1)
        document = variantes[0].roof_layout
        self.assertAlmostEqual(document['pin']['lat'], MARRAKECH['lat'], 6)
        premier = document['zones'][0]['vertices'][0]
        self.assertAlmostEqual(premier[0], MARRAKECH['lng'], 4)
        self.assertAlmostEqual(premier[1], MARRAKECH['lat'], 4)
        self.assertNotIn('consumption', document)
        # La variante SOURCE n'est pas touchée.
        self.variante.refresh_from_db()
        self.assertEqual(self.variante.roof_layout, _document())

    def test_dupliquer_vers_un_autre_lead_retire_et_translate(self):
        """ACON11 (D-ACAL-15) — Dupliquer vers le lead B (Marrakech) : la
        copie perd consommation, factures, production et fond de plan de A,
        son pin est le repère de B ; vers un lead sans repère : 409."""
        from apps.calepinage.services.variantes import (
            CLES_D_UN_AUTRE_SITE, DuplicationEnConflit,
        )
        from apps.records.models import Activity

        document = dict(_document(), billKwh=540, result={'kwc': 5.5},
                        underlay={'attachmentId': 7},
                        imageCapture={'date': '2025-03-21',
                                      'source': 'page du fournisseur'})
        Calepinage.objects.filter(pk=self.source.pk).update(
            roof_layout=document)
        self.source.refresh_from_db()
        b = Lead.objects.create(company=self.company, nom='Marrakech',
                                roof_point=dict(MARRAKECH))
        copie = Calepinage.objects.get(pk=dupliquer(
            self.source, user=self.user, lead_id=b.pk).pk)
        for cle in CLES_D_UN_AUTRE_SITE:
            self.assertNotIn(cle, copie.roof_layout)
        self.assertAlmostEqual(copie.roof_layout['pin']['lat'],
                               MARRAKECH['lat'], 6)
        premier = copie.roof_layout['zones'][0]['vertices'][0]
        self.assertAlmostEqual(premier[1], MARRAKECH['lat'], 4)
        variante = CalepinageVariante.objects.get(calepinage=copie)
        self.assertNotIn('consumption', variante.roof_layout)
        self.assertTrue(Activity.objects.filter(
            object_id=copie.pk, body__contains='non recopiés').exists())

        sans = Lead.objects.create(company=self.company, nom='Sans repère')
        avant = Calepinage.objects.count()
        with self.assertRaises(DuplicationEnConflit) as refus:
            dupliquer(self.source, user=self.user, lead_id=sans.pk)
        self.assertIn("n'a pas de repère toit", refus.exception.corps['lead'])
        self.assertEqual(Calepinage.objects.count(), avant)

    def test_modele_sans_repere_refuse(self):
        marquer_modele(self.source, user=self.user)
        sans = Lead.objects.create(company=self.company, nom='Sans repère')
        avant = Calepinage.objects.count()
        with self.assertRaises(ModeleInvalide) as refus:
            creer_depuis_modele(self.source, user=self.user, lead_id=sans.pk)
        self.assertEqual(refus.exception.champ, 'lead')
        self.assertIn("n'a pas de repère toit", str(refus.exception))
        self.assertEqual(Calepinage.objects.count(), avant)


class ImageCaptureTest(SimpleTestCase):
    """ACAL1041 — la date de l'image est propre au site, jamais recopiée."""

    def test_image_capture_absent_de_la_copie_vers_un_autre_lead(self):
        from apps.calepinage.services.variantes import preparer_pour_cible
        source = dict(_document(), imageCapture={
            'date': '2025-03-21', 'source': 'page du fournisseur'})
        for pin in (None, dict(MARRAKECH)):
            with self.subTest(pin=pin):
                self.assertNotIn('imageCapture',
                                 preparer_pour_cible(source, pin))
        self.assertIn('imageCapture', source)

    def test_echantillon_valide_et_refus_nommes(self):
        import json
        import pathlib

        from jsonschema import Draft202012Validator
        schema = json.loads((pathlib.Path(__file__).resolve().parents[1]
                             / 'contract_samples/roof_layout_v2.schema.json')
                            .read_text(encoding='utf-8'))
        valideur = Draft202012Validator(schema['properties']['imageCapture'])
        echantillon = schema['exemple_image_capture']
        self.assertTrue(valideur.is_valid(echantillon))
        for faux in (dict(echantillon, date='21/03/2025'),
                     dict(echantillon, source=''), {'date': '2025-03-21'}):
            with self.subTest(faux=faux):
                self.assertFalse(valideur.is_valid(faux))
        self.assertNotIn('imageCapture', schema['exemple'])


class MaterielDuModeleTest(SimpleTestCase):
    """ACAL959 — la liste blanche, sans base."""

    def test_seules_les_cles_blanches_sont_copiees(self):
        from apps.calepinage.services.variantes import (
            CHAMPS_ENTREE_DU_MODELE, _resultat_du_modele,
        )
        entree = {cle: i for i, cle in enumerate(CHAMPS_ENTREE_DU_MODELE)}
        entree.update(temperature_min_c=-10, temperature_max_c=70,
                      longueurs={'dc': 30}, cle_future='x')
        self.assertEqual(_resultat_du_modele({'entree_electrique': entree,
                                              'production': {'p50': 1}}),
                         {'entree_electrique': {
                             cle: i for i, cle in
                             enumerate(CHAMPS_ENTREE_DU_MODELE)}})

    def test_sans_cle_blanche_aucun_resultat(self):
        from apps.calepinage.services.variantes import _resultat_du_modele
        for resultat in (None, {}, {'simulation': {'hash_entree': 'x'}},
                         {'entree_electrique': {'temperature_min_c': -5}}):
            with self.subTest(resultat=resultat):
                self.assertIsNone(_resultat_du_modele(resultat))


class OnduleurDeLOriginalTest(SimpleTestCase):
    """ACAL1253 (D-ACAL-65) — la copie résout le MÊME onduleur, le même nombre et la même longueur
    que son original. Les vraies fonctions tournent (``materiel_de_la_conception``,
    ``options_de_la_conception``) ; seules les lectures en base sont remplacées : la conception du
    lead (``devis_retenu.conception_du_calepinage``, servie à l'ORIGINAL seul), le produit actif du
    catalogue et le nombre de panneaux posés."""

    CONCEPTION = {'etat': 'complet', 'option_retenue': 'A', 'valeurs': {'A': {
        'onduleur_produit': {'valeur': 42}, 'nombre_onduleurs': {'valeur': 2},
        'nb_panneaux': {'valeur': 24}, 'chaines': {'valeur': {'longueur': 12}}}}}

    def _original(self, resultat=None, lead_id=3):
        return Calepinage(pk=11, lead_id=lead_id, resultat=copy.deepcopy(resultat))

    def _copier(self, original, lead_cible, poses=24):
        from unittest import mock

        from apps.calepinage.services.variantes import _resultat_de_la_copie

        avant = copy.deepcopy(original.resultat)
        with mock.patch('apps.calepinage.services.devis_retenu.conception_du_calepinage',
                        side_effect=lambda c: self.CONCEPTION if c is original else None), \
                mock.patch('apps.calepinage.services.equipements._produit_actif',
                           side_effect=lambda company, identifiant, type_fiche: identifiant), \
                mock.patch('apps.calepinage.services.equipements._panneaux_poses', return_value=poses):
            produit = _resultat_de_la_copie(original, lead_cible)
        self.assertEqual(original.resultat, avant)  # l'original n'est jamais modifié
        return produit

    def test_meme_lead_rien_n_est_ecrit(self):
        # La copie relit la même conception : aucune désignation figée.
        self.assertIsNone(self._copier(self._original(), lead_cible=3))

    def test_sans_lead_la_copie_reprend_ce_que_options_de_la_conception_donne_a_l_original(self):
        from apps.calepinage.services.variantes import CLE_ONDULEUR_REPRIS
        resultat = self._copier(self._original(lead_id=None), lead_cible=None)
        self.assertEqual(resultat['entree_electrique'],
                         {'onduleur_produit': 42, 'nombre_onduleurs': 2, 'longueur_chaine_forcee': 12})
        self.assertEqual(resultat[CLE_ONDULEUR_REPRIS], {'calepinage': 11, 'onduleur_produit': 42})

    def test_la_copie_resout_les_memes_options_que_l_original(self):
        from unittest import mock

        from apps.calepinage.services.electrique import _options_entree
        from apps.calepinage.services.equipements import options_de_la_conception
        original = self._original(lead_id=None)
        entree = self._copier(original, lead_cible=None)['entree_electrique']
        copie = Calepinage(pk=12, lead_id=None, resultat={'entree_electrique': entree})
        with mock.patch('apps.calepinage.services.devis_retenu.conception_du_calepinage',
                        side_effect=lambda c: self.CONCEPTION if c is original else None), \
                mock.patch('apps.calepinage.services.equipements._produit_actif',
                           side_effect=lambda company, identifiant, type_fiche: identifiant), \
                mock.patch('apps.calepinage.services.equipements._panneaux_poses', return_value=24):
            attendu = options_de_la_conception({}, original, {})
            lu = options_de_la_conception(_options_entree(entree), copie, entree)
        self.assertEqual(attendu, {'nombre_onduleurs': 2, 'longueur_forcee': 12})
        self.assertEqual(lu, attendu)

    def test_autre_lead_reprend_aussi_et_pose_d_une_autre_taille_ne_force_ni_nombre_ni_longueur(self):
        self.assertEqual(self._copier(self._original(), lead_cible=9)['entree_electrique'],
                         {'onduleur_produit': 42, 'nombre_onduleurs': 2, 'longueur_chaine_forcee': 12})
        # 20 panneaux posés ≠ 24 de la conception : l'original n'imposait rien, la copie non plus.
        self.assertEqual(self._copier(self._original(), lead_cible=9, poses=20)['entree_electrique'],
                         {'onduleur_produit': 42})

    def test_conception_d_une_autre_taille_que_la_pose_la_copie_ne_reprend_aucun_onduleur(self):
        # 408 posés pour une conception de 3 calculée pour CETTE pose : l'onduleur de la conception est hors
        # d'échelle, la copie n'inscrit ni onduleur repris ni entrée ; à compte égal, rien ne change.
        from apps.calepinage.services.variantes import CLE_ONDULEUR_REPRIS
        conception = {**self.CONCEPTION, 'empreinte_pose': 'f' * 64}
        conception['valeurs'] = {'A': {**self.CONCEPTION['valeurs']['A'], 'nb_panneaux': {'valeur': 3}}}
        original = self._original(lead_id=None)
        original.layout_hash = 'f' * 64
        with mock.patch.object(type(self), 'CONCEPTION', conception):
            copie = self._copier(original, lead_cible=None, poses=408)
        self.assertNotIn(CLE_ONDULEUR_REPRIS, copie or {})
        self.assertFalse(((copie or {}).get('entree_electrique') or {}).get('onduleur_produit'))
        egaux = {**conception, 'valeurs': {'A': {**conception['valeurs']['A'], 'nb_panneaux': {'valeur': 408}}}}
        with mock.patch.object(type(self), 'CONCEPTION', egaux):
            copie = self._copier(original, lead_cible=None, poses=408)
        self.assertEqual(copie[CLE_ONDULEUR_REPRIS], {'calepinage': 11, 'onduleur_produit': 42})

    def test_onduleur_designe_a_la_main_sur_l_original_est_repris_et_juge_s_il_convient(self):
        """Lot 22 (fondateur, 06/12/2026, réponse à Q-a : « oui, même contrôle ») — réécrit : un onduleur
        DÉSIGNÉ À LA MAIN sur l'original n'est plus recopié sans marqueur (il était alors imposé au devis de
        la copie sans contrôle). Il est « repris » (provenance : l'original), quel que soit le lead, donc
        jugé par ``devis.raison_onduleur_repris_inadapte`` : gardé s'il convient, sinon le devis choisit le
        sien. Un onduleur que le vendeur désigne ensuite SUR LA COPIE (autre onduleur) reste imposé."""
        from unittest import mock

        from apps.calepinage.services import devis
        from apps.calepinage.services.variantes import (
            CLE_ONDULEUR_REPRIS, onduleur_designe_a_la_main, onduleur_repris_valide)

        resultat = {'entree_electrique': {'onduleur_produit': 5, 'nombre_onduleurs': 1}}
        for lead_cible in (9, 3, None):
            with self.subTest(lead_cible=lead_cible):
                copie = self._copier(self._original(resultat), lead_cible=lead_cible)
                self.assertEqual(copie['entree_electrique'], resultat['entree_electrique'])  # matériel inchangé
                self.assertEqual(copie[CLE_ONDULEUR_REPRIS], {'calepinage': 11, 'onduleur_produit': 5})
                self.assertIsNotNone(onduleur_repris_valide(copie))
                self.assertFalse(onduleur_designe_a_la_main(Calepinage(pk=12, resultat=copie)))
        copie = Calepinage(pk=12, resultat=self._copier(self._original(resultat), lead_cible=9))
        with mock.patch.object(devis, 'raison_onduleur_repris_inadapte',
                               return_value='il ne convient pas à cette pose : Tension de circuit ouvert > 1000 V'):
            self.assertIsNone(devis._onduleur_designe(copie))  # ne convient pas : le devis choisit le sien
        with mock.patch.object(devis, 'raison_onduleur_repris_inadapte', return_value=None):
            self.assertEqual(devis._onduleur_designe(copie),
                             {'produit_id': 5, 'nombre': 1, 'nombre_illisible': False, 'repris': True})
        # Désigné à la main SUR LA COPIE ensuite (autre onduleur) : choix du vendeur, imposé sans jugement.
        choisi = Calepinage(pk=12, resultat=dict(copie.resultat, entree_electrique={'onduleur_produit': 6,
                                                                                    'nombre_onduleurs': 1}))
        self.assertTrue(onduleur_designe_a_la_main(choisi))
        with mock.patch.object(devis, 'raison_onduleur_repris_inadapte', side_effect=AssertionError('jugé')):
            self.assertEqual(devis._onduleur_designe(choisi),
                             {'produit_id': 6, 'nombre': 1, 'nombre_illisible': False})

    def test_copie_d_une_copie_l_onduleur_repris_reste_repris(self):
        """Critique lot 21-e (C2, D-ACAL-205) — la copie B d'une copie A dont l'onduleur était lui-même
        repris le porte MARQUÉ « repris » (provenance : A), quel que soit le lead : il est jugé « s'il
        convient », jamais imposé comme une désignation. Lot 22 (Q-a) — réécrit : un onduleur désigné à la
        main sur A est lui aussi venu de l'original de B, il y est « repris » (provenance : A)."""
        from apps.calepinage.services.variantes import (
            CLE_ONDULEUR_REPRIS, onduleur_designe_a_la_main, onduleur_repris_valide)

        copie_a = self._copier(self._original(lead_id=None), lead_cible=None)
        self.assertEqual(copie_a[CLE_ONDULEUR_REPRIS], {'calepinage': 11, 'onduleur_produit': 42})
        source = Calepinage(pk=12, lead_id=3, resultat=copie_a)
        for lead_cible in (9, 3, None):
            with self.subTest(lead_cible=lead_cible):
                copie_b = self._copier(source, lead_cible=lead_cible)
                self.assertEqual(copie_b['entree_electrique']['onduleur_produit'], 42)
                self.assertEqual(copie_b[CLE_ONDULEUR_REPRIS], {'calepinage': 12, 'onduleur_produit': 42})
                self.assertIsNotNone(onduleur_repris_valide(copie_b))
                self.assertFalse(onduleur_designe_a_la_main(Calepinage(pk=13, resultat=copie_b)))
        # A puis un choix à la main sur A (autre onduleur) : le marqueur de A est caduc (A porte une
        # désignation du vendeur) ; copié vers B, cet onduleur vient de l'original de B : « repris » (Q-a).
        a_la_main = dict(copie_a, entree_electrique=dict(copie_a['entree_electrique'], onduleur_produit=5))
        self.assertTrue(onduleur_designe_a_la_main(Calepinage(pk=12, resultat=a_la_main)))
        copie_b = self._copier(Calepinage(pk=12, lead_id=3, resultat=a_la_main), lead_cible=9)
        self.assertEqual(copie_b[CLE_ONDULEUR_REPRIS], {'calepinage': 12, 'onduleur_produit': 5})
        self.assertEqual(copie_b['entree_electrique']['onduleur_produit'], 5)
        self.assertFalse(onduleur_designe_a_la_main(Calepinage(pk=13, resultat=copie_b)))

    def test_copie_d_une_copie_garde_le_nombre_d_onduleurs_et_la_longueur_de_chaine(self):
        """R76 — dupliquer une copie perdait ``nombre_onduleurs`` (et ``longueur_chaine_forcee``) : la branche
        « onduleur repris / désigné » ne recopiait que les clés blanches de l'entrée. La copie d'une copie garde
        tout ce que la copie d'un original garde, quel que soit le lead cible."""
        from apps.calepinage.services.variantes import CLE_ONDULEUR_REPRIS

        copie_a = self._copier(self._original(lead_id=None), lead_cible=None)
        self.assertEqual(copie_a['entree_electrique'],
                         {'onduleur_produit': 42, 'nombre_onduleurs': 2, 'longueur_chaine_forcee': 12})
        source = Calepinage(pk=12, lead_id=3, resultat=copie_a)
        for lead_cible in (9, 3, None):
            with self.subTest(lead_cible=lead_cible):
                copie_b = self._copier(source, lead_cible=lead_cible)
                self.assertEqual(copie_b['entree_electrique'],
                                 {'onduleur_produit': 42, 'nombre_onduleurs': 2, 'longueur_chaine_forcee': 12})
                self.assertEqual(copie_b[CLE_ONDULEUR_REPRIS], {'calepinage': 12, 'onduleur_produit': 42})

    def test_onduleur_non_resolu_rien_n_est_invente(self):
        from unittest import mock

        from apps.calepinage.services.variantes import _resultat_de_la_copie
        original = self._original()
        with mock.patch('apps.calepinage.services.devis_retenu.conception_du_calepinage', return_value=None):
            self.assertIsNone(_resultat_de_la_copie(original, None))


class OnduleurReprisLuParSesLecteursTest(SimpleTestCase):
    """Lot 8 (tâche 2) — un onduleur « repris de l'original » n'est PAS une désignation du vendeur : il n'est
    pas imposé au moteur du lead (``ventes.conception.porte_calepinage.designations_du_calepinage``) ;
    D-ACAL-205 (fondateur, 05/12/2026, « Celui de la copie s'il convient ») — le DEVIS le chiffre comme une
    désignation quand il convient à la pose de la copie (``services.devis.raison_onduleur_repris_inadapte`` :
    produit actif + aucun bloquant du contrôle électrique), sinon la composition choisit et l'aperçu dit
    pourquoi (écart nommé avec sa raison, jamais tu) ; le marqueur ne vaut que tant que l'entrée porte cet
    onduleur, et il voyage dans l'export de projet."""

    @staticmethod
    def _calepinage(entree, repris=None):
        from types import SimpleNamespace

        from apps.calepinage.services.variantes import CLE_ONDULEUR_REPRIS
        resultat = {'entree_electrique': dict(entree)}
        if repris is not None:
            resultat[CLE_ONDULEUR_REPRIS] = repris
        return SimpleNamespace(pk=7, company=None, resultat=resultat)

    def test_valide_seulement_tant_que_l_entree_porte_l_onduleur_marque(self):
        from apps.calepinage.services.variantes import onduleur_designe_a_la_main, onduleur_repris_valide

        marque = {'calepinage': 11, 'onduleur_produit': 42}
        repris = self._calepinage({'onduleur_produit': 42, 'nombre_onduleurs': 1}, marque)
        change = self._calepinage({'onduleur_produit': 43, 'nombre_onduleurs': 1}, marque)  # choisi à la main ensuite
        main = self._calepinage({'onduleur_produit': 42, 'nombre_onduleurs': 1})
        self.assertEqual(onduleur_repris_valide(repris.resultat), marque)
        self.assertIsNone(onduleur_repris_valide(change.resultat))
        self.assertEqual([onduleur_designe_a_la_main(c) for c in (repris, change, main)], [False, True, True])
        self.assertFalse(onduleur_designe_a_la_main(self._calepinage({}, marque)))  # aucun onduleur
        self.assertIsNone(onduleur_repris_valide({'onduleur_repris': ['x'],
                                                  'entree_electrique': {'onduleur_produit': 1}}))

    def test_le_devis_chiffre_l_onduleur_repris_comme_designe_s_il_convient(self):
        """D-ACAL-205 (fondateur, 05/12/2026, « Celui de la copie s'il convient ») — réécrit : le gel
        « un onduleur repris n'est jamais une désignation » ne vaut plus pour le devis. Repris qui convient ⇒
        proposé comme une désignation ; repris qui ne convient pas ⇒ rien (la composition choisit) ; un
        onduleur choisi à la main ensuite ne passe jamais par ce jugement."""
        from unittest import mock

        from apps.calepinage.services import devis

        marque = {'calepinage': 11, 'onduleur_produit': 42}
        repris = self._calepinage({'onduleur_produit': 42, 'nombre_onduleurs': 1}, marque)
        with mock.patch.object(devis, 'raison_onduleur_repris_inadapte', return_value=None):
            self.assertEqual(devis._onduleur_designe(repris),
                             {'produit_id': 42, 'nombre': 1, 'nombre_illisible': False, 'repris': True})
        with mock.patch.object(devis, 'raison_onduleur_repris_inadapte',
                               return_value=devis.RAISON_REPRIS_HORS_CATALOGUE):
            self.assertIsNone(devis._onduleur_designe(repris))
        with mock.patch.object(devis, 'raison_onduleur_repris_inadapte', side_effect=AssertionError('jugé')):
            self.assertEqual(devis._onduleur_designe(self._calepinage({'onduleur_produit': 43, 'nombre_onduleurs': 1},
                                                                      marque)),
                             {'produit_id': 43, 'nombre': 1, 'nombre_illisible': False})

    def test_convient_est_le_jugement_du_controle_electrique_sur_un_produit_actif(self):
        """D-ACAL-205 — « convient » : produit actif de la société (``equipements._produit_actif`` : ni
        archivé, ni supprimé, ni d'une autre société) puis aucun bloquant de ``chaines.evaluer_onduleurs``
        (le ``conforme`` / ``motif`` du bloc électrique), motif dit tel quel ; non évalué ⇒ ne convient pas."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services import devis

        marque = {'calepinage': 11, 'onduleur_produit': 42}
        repris = self._calepinage({'onduleur_produit': 42, 'nombre_onduleurs': 1}, marque)
        conforme = SimpleNamespace(nombre=1, bloquants=[])
        hors = SimpleNamespace(nombre=1, bloquants=['Tension de circuit ouvert > 1000 V'])
        cas = (
            (None, conforme, devis.RAISON_REPRIS_HORS_CATALOGUE),
            (42, conforme, None),
            (42, hors, 'il ne convient pas à cette pose : Tension de circuit ouvert > 1000 V'),
            (42, None, devis.RAISON_REPRIS_NON_EVALUE),
            (42, ValueError('températures'), devis.RAISON_REPRIS_NON_EVALUE),
            (42, KeyError('pans'), devis.RAISON_REPRIS_NON_EVALUE),  # lot 21-e : l'aperçu ne tombe pas
        )
        for actif, evaluation, attendu in cas:
            with self.subTest(actif=actif, evaluation=evaluation), \
                    mock.patch('apps.calepinage.services.equipements._produit_actif', return_value=actif) as lu, \
                    mock.patch('apps.calepinage.services.electrique.conception_du_calepinage',
                               return_value=(object(), None, None, None)), \
                    mock.patch('apps.calepinage.services.electrique._verdicts_electriques', return_value=[]), \
                    mock.patch('apps.calepinage.services.chaines.evaluer_onduleurs',
                               **({'side_effect': evaluation} if isinstance(evaluation, Exception)
                                  else {'return_value': evaluation})):
                self.assertEqual(devis.raison_onduleur_repris_inadapte(repris), attendu)
                lu.assert_called_once_with(None, 42, 'onduleur')
        with mock.patch('apps.calepinage.services.equipements._produit_actif', side_effect=AssertionError('lu')):
            self.assertIsNone(devis.raison_onduleur_repris_inadapte(
                self._calepinage({'onduleur_produit': 43}, marque)))  # choisi à la main : rien à juger

    def test_l_apercu_nomme_l_ecart_d_un_onduleur_repris_et_se_tait_s_il_est_identique(self):
        """D-ACAL-205 — réécrit : l'onduleur repris qui ne convient pas n'est pas proposé, la phrase dit
        POURQUOI (la raison de ``devis.raison_onduleur_repris_inadapte``)."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services import devis
        from apps.calepinage.services import devis_apercu as service

        marque = {'calepinage': 11, 'onduleur_produit': 42}
        calepinage = self._calepinage({'onduleur_produit': 42, 'nombre_onduleurs': 1}, marque)
        calepinage.company = None
        autre = [{'option': None, 'onduleur': 'Onduleur 10kW', 'onduleur_produit': 7,
                  'module': None, 'module_produit': None}]
        meme = [dict(autre[0], onduleur='Onduleur 5kW', onduleur_produit=42)]
        with (mock.patch('apps.calepinage.services.devis_retenu.conception_du_calepinage', return_value={}),
              mock.patch('apps.stock.selectors.get_produit_scoped',
                         return_value=SimpleNamespace(nom='Onduleur 5kW')),
              mock.patch.object(devis, 'raison_onduleur_repris_inadapte',
                                return_value=devis.RAISON_REPRIS_HORS_CATALOGUE)):
            ecarts = service._ecarts(calepinage, autre)
            self.assertEqual(service._ecarts(calepinage, meme), [])
        self.assertEqual(ecarts, [{'champ': 'onduleur_produit', 'message': (
            'L’onduleur repris de l’original « Onduleur 5kW » n’est pas celui que le devis portera '
            '(« Onduleur 10kW ») : il n’est plus au catalogue de la société (supprimé, archivé ou d’une autre '
            'société). La conception affiche l’onduleur repris de l’original, le devis portera un autre onduleur.')}])

    def test_deux_options_l_ecart_d_un_onduleur_repris_nomme_l_option_et_dit_vrai_sans_onduleur(self):
        """Critique lot 21 (C2) — avec deux options, la phrase nomme l'option qui ne porte pas l'onduleur
        repris, et se tait pour celle qui le porte ; une option sans onduleur n'« portera » pas un autre onduleur.
        D-ACAL-205 — réécrit : chaque phrase dit la raison pour laquelle le repris ne convient pas."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services import devis
        from apps.calepinage.services import devis_apercu as service

        marque = {'calepinage': 11, 'onduleur_produit': 42}
        calepinage = self._calepinage({'onduleur_produit': 42, 'nombre_onduleurs': 1}, marque)
        sans = {'option': 'sans', 'libelle': 'Sans batterie', 'onduleur': 'Onduleur 5kW', 'onduleur_produit': 42,
                'module': None, 'module_produit': None}
        avec = dict(sans, option='avec', libelle='Avec batterie', onduleur='Hybride 6kW', onduleur_produit=9)
        vide = dict(avec, onduleur=None, onduleur_produit=None)
        raison = 'il ne convient pas à cette pose : Tension de circuit ouvert > 1000 V'
        with (mock.patch('apps.calepinage.services.devis_retenu.conception_du_calepinage', return_value={}),
              mock.patch('apps.stock.selectors.get_produit_scoped',
                         return_value=SimpleNamespace(nom='Onduleur 5kW')),
              mock.patch.object(devis, 'raison_onduleur_repris_inadapte', return_value=raison)):
            bascule = service._ecarts(calepinage, [sans, avec])
            option_vide = service._ecarts(calepinage, [sans, vide])
            devis_vide = service._ecarts(calepinage, [dict(vide, option=None, libelle='Devis')])
        self.assertEqual(bascule, [{'champ': 'onduleur_produit', 'message': (
            'L’onduleur repris de l’original « Onduleur 5kW » n’est pas celui que l’option « Avec batterie » '
            'portera (« Hybride 6kW ») : il ne convient pas à cette pose : Tension de circuit ouvert > 1000 V. '
            'La conception affiche l’onduleur repris de l’original, cette option portera un autre onduleur.')}])
        self.assertEqual(option_vide, [{'champ': 'onduleur_produit', 'message': (
            'L’onduleur repris de l’original « Onduleur 5kW » n’est porté par aucune ligne de l’option '
            '« Avec batterie » : il ne convient pas à cette pose : Tension de circuit ouvert > 1000 V. '
            'La conception affiche l’onduleur repris de l’original, cette option ne porte aucun onduleur.')}])
        self.assertEqual(devis_vide, [{'champ': 'onduleur_produit', 'message': (
            'L’onduleur repris de l’original « Onduleur 5kW » n’est porté par aucune ligne du devis : '
            'il ne convient pas à cette pose : Tension de circuit ouvert > 1000 V. '
            'La conception affiche l’onduleur repris de l’original, le devis ne porte aucun onduleur.')}])

    def test_l_apercu_d_un_onduleur_repris_qui_convient_suit_la_decision_de_la_composition(self):
        """D-ACAL-205 — le repris qui convient est proposé comme une désignation ; l'aperçu lit la décision de
        la composition (``journal['onduleur_designe']``) comme pour elle : chiffré et porté ⇒ aucun écart
        (« Le devis portera » = lui) ; seule l'option qui le porte est jugée ; repli de ``ventes`` ⇒ sa raison ;
        passage « avec batterie » (D-ACAL-159) ⇒ annoncé AVANT la génération (lot 22, Q-b)."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services import devis
        from apps.calepinage.services import devis_apercu as service

        marque = {'calepinage': 11, 'onduleur_produit': 42}
        calepinage = self._calepinage({'onduleur_produit': 42, 'nombre_onduleurs': 1}, marque)
        porte = {'option': None, 'libelle': 'Devis', 'onduleur': 'Onduleur 5kW', 'onduleur_produit': 42,
                 'module': None, 'module_produit': None}
        sans = dict(porte, option='sans', libelle='Sans batterie')
        avec = dict(sans, option='avec', libelle='Avec batterie', onduleur='Hybride 6kW', onduleur_produit=9)
        autre = dict(porte, onduleur='Onduleur 10kW', onduleur_produit=7)
        impose = {'impose': {'produit_id': 42}, 'option': None, 'message': None}
        repli = {'impose': None, 'raison': 'il n’a pas de prix de vente', 'motif': 'sans_prix',
                 'message': 'phrase de repli de ventes'}
        passage = {'impose': {'produit_id': 9}, 'option': 'avec', 'message': 'phrase du passage avec batterie'}
        with (mock.patch('apps.calepinage.services.devis_retenu.conception_du_calepinage', return_value={}),
              mock.patch('apps.stock.selectors.get_produit_scoped',
                         return_value=SimpleNamespace(nom='Onduleur 5kW')),
              mock.patch.object(devis, 'raison_onduleur_repris_inadapte', side_effect=AssertionError('rejugé'))):
            self.assertEqual(service._ecarts(calepinage, [porte], impose), [])
            self.assertEqual(service._ecarts(calepinage, [sans, avec], dict(impose, option='sans')), [])
            ecart_repli = service._ecarts(calepinage, [autre], repli)
            ecart_passage = service._ecarts(calepinage, [sans, avec], passage)
        self.assertEqual(ecart_repli, [{'champ': 'onduleur_produit', 'message': (
            'L’onduleur repris de l’original « Onduleur 5kW » n’est pas celui que le devis portera '
            '(« Onduleur 10kW ») : il n’a pas de prix de vente. La conception affiche l’onduleur repris de '
            'l’original, le devis portera un autre onduleur.')}])
        # Lot 22 (Q-b) — le passage est ANNONCÉ avant la génération, pas la phrase de la génération.
        self.assertEqual(ecart_passage, [{'champ': 'onduleur_produit',
                                          'message': service.MESSAGE_ANNONCE_REPRIS_HYBRIDE % 'Onduleur 5kW'}])

    def test_les_phrases_de_ventes_disent_repris_de_l_original_jamais_designe(self):
        """Critique lot 21-e (C3) — un onduleur repris n'est pas « désigné » : le passage « avec batterie »
        (D-ACAL-159) et le repli « n'est pas chiffré » (y compris celui de la batterie non composée) disent
        « repris de l'original », le mot des jumeaux du 26/11 (``devis_apercu.MOT_ONDULEUR_REPRIS``) ; l'aperçu
        rend cette phrase telle quelle. Un onduleur désigné à la main garde ses phrases."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services import devis
        from apps.calepinage.services import devis_apercu as service
        from apps.ventes.domain import creation_calepinage as cc

        nom = 'Hybride 6kW'
        commun = dict(produit_id=9, nom=nom, etat='tarife', famille='onduleur_hybride',
                      famille_au_nom='onduleur_hybride', scenario=cc.COMPOSITION_SANS, hors_reseau=False, nombre=1)
        bascule = cc.decision_onduleur_designe(**commun, repris=True)
        repli = cc.repli_onduleur_designe(nom, 'sans_prix', repris=True)
        with mock.patch.object(cc, '_batterie_composee', return_value=False):
            sans_batterie = cc.juger_la_batterie(bascule, intention=None)
        for decision in (bascule, repli, sans_batterie):
            with self.subTest(message=decision['message']):
                self.assertIn(service.MOT_ONDULEUR_REPRIS, decision['message'])
                self.assertNotIn('désigné', decision['message'])
                self.assertTrue(decision['repris'])
        self.assertEqual(bascule['message'], 'Le devis passe en « avec batterie » : l’onduleur repris de '
                                             'l’original « Hybride 6kW » est un hybride.')
        self.assertIsNone(sans_batterie['impose'])  # aucune batterie composée : repli, toujours « repris »
        main = cc.decision_onduleur_designe(**commun)
        self.assertEqual(main['message'], cc.MESSAGE_BASCULE_AVEC_BATTERIE % nom)
        self.assertNotIn('repris', main)
        self.assertNotIn('repris', cc.repli_onduleur_designe(nom, 'sans_prix'))

        marque = {'calepinage': 11, 'onduleur_produit': 9}
        calepinage = self._calepinage({'onduleur_produit': 9, 'nombre_onduleurs': 1}, marque)
        sans = {'option': 'sans', 'libelle': 'Sans batterie', 'onduleur': 'Onduleur 5kW', 'onduleur_produit': 7,
                'module': None, 'module_produit': None}
        avec = dict(sans, option='avec', libelle='Avec batterie', onduleur=nom, onduleur_produit=9)
        with (mock.patch('apps.calepinage.services.devis_retenu.conception_du_calepinage', return_value={}),
              mock.patch('apps.stock.selectors.get_produit_scoped', return_value=SimpleNamespace(nom=nom)),
              mock.patch.object(devis, 'raison_onduleur_repris_inadapte', side_effect=AssertionError('rejugé'))):
            annonce = service._ecarts(calepinage, [sans, avec], bascule)
        # Lot 22 (fondateur, réponse à Q-b : « basculer, mais l'annoncer AVANT ») — l'aperçu, lu avant
        # « Générer », dit que le repris est un hybride, que le devis sera « avec batterie » (une batterie et
        # son prix ajoutés) et que le vendeur peut changer l'onduleur à l'étape Électrique ; par ``ecarts``.
        self.assertEqual(annonce, [{'champ': 'onduleur_produit',
                                    'message': service.MESSAGE_ANNONCE_REPRIS_HYBRIDE % nom}])
        phrase = annonce[0]['message']
        for attendu in (service.MOT_ONDULEUR_REPRIS, '« %s » est un hybride' % nom, '« avec batterie »',
                        'une batterie et son prix', 'étape Électrique'):
            self.assertIn(attendu, phrase)
        self.assertNotIn('désigné', phrase)
        self.assertNotEqual(phrase, bascule['message'])  # la génération garde sa phrase au passé

    def test_la_resynchro_dit_pourquoi_le_repris_porte_par_le_devis_n_est_plus_retenu(self):
        """Critique lot 21-e (C1) — D-ACAL-205 : le repris que le devis porte ne convient plus (pose changée,
        produit archivé) ⇒ la resynchro transmet sa raison (``_designations_de`` → ``onduleur_ecarte``,
        ``ventes.cible_des_designations``) et ``ventes`` la dit ; jamais « n'est plus désigné à l'étape
        Électrique » (il y est toujours)."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services import devis
        from apps.ventes.domain import creation_calepinage as cc

        marque = {'calepinage': 11, 'onduleur_produit': 42}
        repris = self._calepinage({'onduleur_produit': 42, 'nombre_onduleurs': 1}, marque)
        raison = 'il ne convient pas à cette pose : Tension de circuit ouvert > 1000 V'
        with mock.patch.object(devis, 'raison_onduleur_repris_inadapte', return_value=raison):
            designations = devis._designations_de(repris)
        self.assertIsNone(designations['onduleur'])
        self.assertEqual(designations['onduleur_ecarte'], {'produit_id': 42, 'raison': raison})
        with mock.patch.object(devis, 'raison_onduleur_repris_inadapte', return_value=None):
            self.assertIsNone(devis._designations_de(repris)['onduleur_ecarte'])
        a_la_main = self._calepinage({'onduleur_produit': 43, 'nombre_onduleurs': 1}, marque)
        self.assertIsNone(devis._designations_de(a_la_main)['onduleur_ecarte'])

        cible = cc.cible_des_designations(None, onduleur_ecarte=designations['onduleur_ecarte'])
        self.assertEqual(cc._raison_du_repris_ecarte(cible, 42), raison)
        self.assertIsNone(cc._raison_du_repris_ecarte(cible, 7))  # le devis portait un autre onduleur
        self.assertIsNone(cc._raison_du_repris_ecarte(cc.cible_des_designations(None), 42))

        ligne = SimpleNamespace(produit_id=42, designation='Onduleur 5kW')
        remplacant = SimpleNamespace(pk=8, nom='Onduleur 10kW')
        for choisi, attendu in (
                (remplacant, cc.MSG_RESYNC_REPRIS_ECARTE % ('Onduleur 5kW', raison, 'Onduleur 10kW')),
                (None, cc.MSG_RESYNC_REPRIS_ECARTE_REGLE % ('Onduleur 5kW', raison))):
            avertissements = []
            with self.subTest(choisi=choisi), \
                    mock.patch('apps.ventes.domain.catalogue.choisir_onduleur_permutation', return_value=choisi), \
                    mock.patch('apps.ventes.domain.gammes.gamme_nom', return_value=None), \
                    mock.patch.object(cc, '_famille_de_ligne', return_value='onduleur_reseau'), \
                    mock.patch.object(cc, 'scenario_du_layout', return_value=cc.COMPOSITION_SANS), \
                    mock.patch.object(cc, '_kwc_du_layout', return_value=(None, 5.0)), \
                    mock.patch.object(cc, '_poser_produit', return_value=True):
                cc._reprendre_le_catalogue(SimpleNamespace(company=None), [ligne], 42, False, {}, None, False,
                                           avertissements, repris_ecarte=raison)
            self.assertEqual(avertissements, [attendu])
            self.assertIn(raison, avertissements[0])
            self.assertNotIn('n’est plus désigné', avertissements[0])

    def test_les_phrases_de_la_resynchro_disent_repris_de_l_original_jamais_designe(self):
        """Lot 22 (critique lot 21-e, reste de C3) — chaque phrase de la resynchronisation qui nomme l'onduleur
        dit « repris de l'original » quand il l'est (``repris`` de la décision ou de ``cible.onduleur_impose``) :
        suit, changé, changé à la main, plus chiffrable, non appliqué, devis d'avant la règle, envoyé sans
        aperçu. Un onduleur désigné à la main garde ses phrases « désigné »."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services import devis_apercu as service
        from apps.ventes.domain import creation_calepinage as cc

        mot = service.MOT_ONDULEUR_REPRIS
        # « Le calepinage porte %s » : dans ces DEUX jumelles seulement, le mot entre par l'objet que
        # ``_quoi_est_designe`` rend pour une cible reprise (l'onduleur, et la batterie désignée s'il y en a
        # une). La phrase servie est donc lue telle qu'elle est rendue, avec et sans batterie.
        porte_l_objet = {cc.MSG_RESYNC_AVANT_LA_REGLE_REPRIS, cc.MSG_RESYNC_ENVOYE_SANS_APERCU_REPRIS}
        cible_reprise = {'produit_id': 42, 'nombre': 1, 'nombre_illisible': False, 'repris': True}
        objets_repris = (cc._quoi_est_designe(cc.cible_des_designations(cible_reprise)),
                         cc._quoi_est_designe(cc.cible_des_designations(cible_reprise, {'produit_id': 3})))
        for gabarit, jumelle in cc.PHRASES_ONDULEUR_REPRIS.items():
            with self.subTest(gabarit=gabarit):
                servies = [jumelle % objet for objet in objets_repris] if jumelle in porte_l_objet else [jumelle]
                for servie in servies:
                    self.assertIn(mot, servie)
                    self.assertNotIn('onduleur désigné', servie)
                self.assertNotIn('onduleur désigné', jumelle)
                self.assertEqual(jumelle.count('%'), gabarit.count('%'))
                self.assertIs(cc._phrase_onduleur(gabarit, False), gabarit)
                self.assertIs(cc._phrase_onduleur(gabarit, True), jumelle)

        # Poser l'onduleur imposé : suit / changé / changé à la main.
        produit = SimpleNamespace(pk=42, nom='Onduleur 5kW')
        impose = {'produit_id': 42, 'categorie': 'onduleur_reseau', 'nombre': 1}
        for precedent, produit_ligne, attendu in (
                (None, 7, cc.MSG_RESYNC_SUIT_REPRIS % ('Onduleur 5kW', 'Onduleur 3kW')),
                (7, 7, cc.MSG_RESYNC_CHANGE_REPRIS % ('Onduleur 5kW', 'Onduleur 3kW')),
                (42, 7, cc.MSG_RESYNC_CHANGE_A_LA_MAIN_REPRIS % ('Onduleur 3kW', 'Onduleur 5kW'))):
            avertissements = []
            ligne = SimpleNamespace(produit_id=produit_ligne, designation='Onduleur 3kW')
            with self.subTest(precedent=precedent), \
                    mock.patch('apps.ventes.domain.etape_composer._fiche_tarifee', return_value=produit), \
                    mock.patch.object(cc, '_poser_produit', return_value=True):
                cc._poser_le_designe(SimpleNamespace(company=None), impose, [ligne], cc.COMPOSITION_SANS,
                                     precedent, {}, avertissements, repris=True)
            self.assertEqual(avertissements, [attendu])

        # Plus chiffrable : la ligne déjà changée à la main est gardée ; le repli le dit « repris ».
        repli = cc.repli_onduleur_designe('Onduleur 5kW', 'sans_prix', repris=True)
        avertissements = []
        cc._reprendre_le_catalogue(SimpleNamespace(company=None), [], 42, False, {}, None, False, avertissements,
                                   decision=repli)
        self.assertEqual(avertissements, [cc.MSG_RESYNC_NON_APPLIQUE_REPRIS % ('Onduleur 5kW', repli['raison'], '')])

        # Devis d'avant la règle / envoyé sans aperçu : « Le calepinage porte un onduleur repris de l'original ».
        repris = {'produit_id': 42, 'nombre': 1, 'nombre_illisible': False, 'repris': True}
        for statut, stocke, gabarit in (('brouillon', None, cc.MSG_RESYNC_AVANT_LA_REGLE_REPRIS),
                                        ('envoye', {}, cc.MSG_RESYNC_ENVOYE_SANS_APERCU_REPRIS)):
            avertissements = []
            intention = SimpleNamespace(cible=cc.cible_des_designations(repris))
            with self.subTest(statut=statut), \
                    mock.patch.object(cc, 'designations_appliquees', return_value=False), \
                    mock.patch.object(cc, 'marqueur_stocke', return_value=stocke), \
                    mock.patch.object(cc, '_resynchro_inchangee', return_value=None):
                cc.appliquer_designations_a_la_resynchro(SimpleNamespace(statut=statut), intention, {}, False,
                                                         avertissements)
            self.assertEqual(avertissements, [gabarit % 'un onduleur repris de l’original'])
            self.assertNotIn('désign', avertissements[0])

        # Désigné à la main : les phrases d'avant, inchangées.
        designe = dict(repris)
        del designe['repris']
        self.assertEqual(cc._quoi_est_designe(cc.cible_des_designations(designe)), 'un onduleur')
        self.assertEqual(cc._quoi_est_designe(cc.cible_des_designations(repris, {'produit_id': 3})),
                         'un onduleur repris de l’original et une batterie désignée')
        self.assertFalse(cc._onduleur_repris(cc.cible_des_designations(designe)))

    def test_la_conception_du_lead_n_impose_pas_un_onduleur_repris(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.conception.porte_calepinage import designations_du_calepinage
        from apps.ventes.domain import resolution_catalogue as rc

        marque = {'calepinage': 11, 'onduleur_produit': 42}
        repris = self._calepinage({'onduleur_produit': 42}, marque)
        self.assertEqual(designations_du_calepinage(None, 7, repris), {})  # rien d'imposé, aucun vivier lu
        unique = SimpleNamespace(statut=rc.STATUT_UNIQUE)
        with mock.patch.object(rc, 'vivier', return_value=[]), \
                mock.patch.object(rc, 'resoudre_par_id', return_value=unique):
            self.assertEqual(designations_du_calepinage(None, 7, self._calepinage({'onduleur_produit': 43}, marque)),
                             {'onduleur_produit_id': 43})

    def test_l_export_de_projet_porte_le_marqueur_valide_et_l_import_le_relit(self):
        from apps.calepinage.services import export_projet as ep

        marque = {'calepinage': 11, 'onduleur_produit': 42}
        bloc = ep._bloc_saisies(self._calepinage({'onduleur_produit': 42}, marque))
        self.assertEqual(bloc['onduleur_repris'], marque)
        self.assertIsNone(ep._bloc_saisies(self._calepinage({'onduleur_produit': 43}, marque))['onduleur_repris'])
        self.assertIsNone(ep._bloc_saisies(self._calepinage({'onduleur_produit': 42}))['onduleur_repris'])
        self.assertEqual(ep._valider_saisies({'onduleur_repris': marque})['onduleur_repris'], marque)
        self.assertIsNone(ep._valider_saisies(None)['onduleur_repris'])
        for brut, chemin in (({'onduleur_produit': 'x'}, 'saisies.onduleur_repris.onduleur_produit'),
                             ({'onduleur_produit': 4, 'autre': 1}, 'saisies.onduleur_repris.autre'),
                             ([1], 'saisies.onduleur_repris')):
            with self.subTest(chemin=chemin), self.assertRaises(ep.ImportProjetRefuse) as capture:
                ep._valider_saisies({'onduleur_repris': brut})
            self.assertEqual(capture.exception.champ, chemin)

    def test_l_import_ne_repose_le_marqueur_que_sur_le_meme_onduleur(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services import export_projet as ep

        marque = {'calepinage': 11, 'onduleur_produit': 42}
        for produits, attendu in (({'onduleur_produit': 42}, marque), ({}, None)):
            cible = SimpleNamespace(pk=None, resultat={})
            saisies = {'entree_electrique': {'dc_m': 3.0}, 'produits': produits, 'raccordement_saisie': None,
                       'sld_edition': None, 'onduleur_repris': marque}
            with self.subTest(produits=produits), \
                    mock.patch('apps.calepinage.services.electrique.enregistrer_entree'):
                ep._ecrire_saisies(cible, saisies)
            self.assertEqual(cible.resultat.get('onduleur_repris'), attendu)

    def test_acal2052_p1_un_150kw_sur_5_68_kwc_ne_convient_pas_sous_le_seuil_bas_de_la_societe(self):
        """ACAL2052 — rejeu 24 : le 150 kW était repris (le ratio 0,04 n'était qu'une ALERTE du noyau). Rejeu 26
        (D-ACAL-217) : « convient » suit LA règle du contrôle « Prêt à envoyer » (``_alerte_du_ratio``) — sous le
        seuil bas réglé par la société, il ne convient pas et la raison le dit ; sans seuil bas réglé, rien ne le
        juge trop faible (la règle du devis n'a pas de borne basse). Mutant « ratio ignoré » : rouge."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services import devis
        from core.electrique.onduleurs import dimensionner_onduleurs
        from core.electrique.types import EntreeElectrique, GroupePan, SpecModule, SpecOnduleur

        entree = EntreeElectrique(
            module=SpecModule(vmp_v=41.0, voc_v=49.0, isc_a=18.59, imp_a=17.3, pmax_wc=710.0),
            onduleur=SpecOnduleur(n_mppt=7, mppt_v_min=200.0, mppt_v_max=1000.0, v_max_abs=1100.0,
                                  i_max_mppt_a=48.0, ac_kw=150.0, phases=3, v_demarrage_v=200.0),
            groupes=(GroupePan('Sud', 8, 180.0, 15.0),), dc_m=15.0, ac_m=10.0, phases=3)
        evaluation = dimensionner_onduleurs(entree, 5.68)
        self.assertEqual(list(evaluation.bloquants), [])
        self.assertTrue(any('surdimensionné' in a for a in evaluation.alertes), evaluation.alertes)
        marque = {'calepinage': 11, 'onduleur_produit': 42}
        repris = self._calepinage({'onduleur_produit': 42, 'nombre_onduleurs': 1}, marque)
        with mock.patch('apps.calepinage.services.equipements._produit_actif', return_value=SimpleNamespace()), \
                mock.patch('apps.calepinage.services.electrique.conception_du_calepinage',
                           return_value=(object(), None, None, None)), \
                mock.patch('apps.calepinage.services.electrique._verdicts_electriques', return_value=[]), \
                mock.patch('apps.calepinage.services.chaines.evaluer_onduleurs', return_value=evaluation), \
                mock.patch('apps.calepinage.services.electrique._parametres_electriques', return_value={}):
            self.assertIsNone(devis.raison_onduleur_repris_inadapte(repris))
            self.assertEqual(devis._onduleur_designe(repris)['produit_id'], 42)
            seuil = {'electrique_societe': {'seuil_bas_dc_ac': {'valeur': 1.0, 'source': 'réglages de la société'}}}
            with mock.patch('apps.calepinage.services.electrique.parametres_societe', return_value=seuil):
                self.assertEqual(devis.raison_onduleur_repris_inadapte(repris), (
                    'il ne convient pas à cette pose : Rapport de puissance (kWc des panneaux ÷ kW de l’onduleur) : '
                    "0,04, sous le seuil bas de 1,00 réglé par la société (la règle du devis n'a pas de borne "
                    'basse, 1,35 au plus)'))
                self.assertIsNone(devis._onduleur_designe(repris))

    def _notes(self, options, raison, verdicts, decision=None):
        """``devis_apercu._noter_onduleurs`` sur ``options`` (copiées), le juge de compatibilité simulé par
        ``verdicts`` {onduleur_produit: (statut, raisons)}."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services import devis
        from apps.calepinage.services import devis_apercu as service

        calepinage = self._calepinage({'onduleur_produit': 42, 'nombre_onduleurs': 1},
                                      {'calepinage': 11, 'onduleur_produit': 42})
        options = [dict(o) for o in options]

        def juge(module, onduleur, company, batterie_id=None):
            statut, raisons = verdicts.get(onduleur, ('compatible', []))
            return {'panneau_onduleur': {'statut': statut, 'raisons': raisons}, 'batterie_onduleur': None}

        with mock.patch('apps.stock.selectors.get_produit_scoped',
                        return_value=SimpleNamespace(nom='Onduleur hybride Deye 80kW Triphasé')), \
                mock.patch('apps.calepinage.services.equipements.compatibilite_du_materiel', side_effect=juge), \
                mock.patch.object(devis, 'raison_onduleur_repris_inadapte', return_value=raison):
            service._noter_onduleurs(calepinage, options, decision)
        return [(o['onduleur_note'], o['onduleur_refuse']) for o in options]

    def test_acal2052_l_apercu_dit_a_cote_de_l_onduleur_pourquoi_le_repris_n_est_pas_repris(self):
        """ACAL2052 (P1) — à côté de l'onduleur annoncé : « L'onduleur X de l'original n'est pas repris : <raison
        de ``raison_onduleur_repris_inadapte``>. Le devis prend Y. » ; rien quand l'option porte le repris
        (mutant « aucune note » : rouge)."""
        raison = 'il ne convient pas à cette pose : 5,68 kWc crête raccordés > 3 kWc'
        autre = {'option': None, 'libelle': 'Devis', 'onduleur': 'Onduleur réseau Huawei 10kW Triphasé',
                 'onduleur_produit': 7, 'module': 'Panneau 710W', 'module_produit': 3}
        self.assertEqual(self._notes([autre, dict(autre, onduleur_produit=42)], raison, {}), [
            ('L’onduleur « Onduleur hybride Deye 80kW Triphasé » de l’original n’est pas repris : il ne convient '
             'pas à cette pose : 5,68 kWc crête raccordés > 3 kWc. Le devis prend « Onduleur réseau Huawei 10kW '
             'Triphasé ».', False),
            (None, False)])
        repli = {'impose': None, 'raison': 'il est triphasé et le client est monophasé', 'message': 'x'}
        self.assertEqual(self._notes([autre], None, {}, repli)[0][0].split(' : ', 1)[1],
                         'il est triphasé et le client est monophasé. Le devis prend « Onduleur réseau Huawei 10kW '
                         'Triphasé ».')

    def test_la_note_du_raccordement_refuse_est_une_phrase_par_refus_sans_detail_d_installateur(self):
        """R-A1 — ``_raccordement_refuse`` lit la phrase courte servie (``raison``), comme ``pose_pour_moteur`` :
        la note entière pour un refus, puis pour deux (séparés par « ; »), sans « Non conforme » ni « À faire »."""
        from apps.calepinage.services import devis
        from apps.calepinage.services.electrique import _verdict

        froid = _verdict('voc_cold_under_vmax', 'x', 612.0, 600.0, 'sous', bloquant=True, unite='V')
        courant = _verdict('courant_par_entree_mppt', 'x', 18.6, 18.0, 'sous', bloquant=True, unite='A',
                           grandeur='isc')
        materiel = {'designations': {'module': 'Panneau 710W'}}

        def note(verdicts):
            with mock.patch('apps.calepinage.services.electrique._verdicts_electriques', return_value=verdicts):
                return devis._raccordement_refuse(None, materiel, None)
        un = ('il ne se raccorde pas au panneau « Panneau 710W » : par grand froid, la tension des panneaux '
              '(612,0 V) dépasse ce que cet onduleur supporte (600,0 V)')
        self.assertEqual(note([froid]), un)
        self.assertEqual(note([froid, courant]), un + ' ; le courant de court-circuit des panneaux (18,6 A) '
                         'dépasse ce qu’une entrée de cet onduleur accepte (18,0 A)')
        for texte in (note([froid]), note([froid, courant])):
            self.assertNotIn('Non conforme', texte)
            self.assertNotIn('À faire', texte)

    def test_acal2052_p2_l_onduleur_que_prend_le_devis_refuse_n_est_jamais_annonce_comme_bon(self):
        """ACAL2052 (P2) — Y lui-même refusé par l'UNIQUE juge (``equipements.compatibilite_du_materiel``, celui
        du contrôle bloquant) : la note le DIT avec sa raison, en clair, et ``onduleur_refuse`` est vrai ; sans
        onduleur repris aussi (mutant « Y non jugé » : rouge)."""
        y = {'option': None, 'libelle': 'Devis', 'onduleur': 'Onduleur réseau Huawei 5kW Monophasé',
             'onduleur_produit': 5, 'module': 'Panneau 710W', 'module_produit': 3}
        refus = {5: ('incompatible', ['Isc cumulé 18,6 A > 18,0 A maxi admissible sur l’entrée MPPT 1'])}
        self.assertEqual(self._notes([y], 'il n’est plus au catalogue de la société', refus), [(
            'L’onduleur « Onduleur hybride Deye 80kW Triphasé » de l’original n’est pas repris : il n’est plus au '
            'catalogue de la société. Le devis prend « Onduleur réseau Huawei 5kW Monophasé », mais il ne se '
            'raccorde pas au panneau « Panneau 710W » : Isc cumulé 18,6 A > 18,0 A maxi admissible sur l’entrée '
            'MPPT 1.', True)])
        self.assertEqual(self._notes([dict(y, onduleur_produit=42)], None, {42: refus[5]}), [(
            'Le devis prend « Onduleur réseau Huawei 5kW Monophasé », mais il ne se raccorde pas au panneau '
            '« Panneau 710W » : Isc cumulé 18,6 A > 18,0 A maxi admissible sur l’entrée MPPT 1.', True)])
        self.assertEqual(self._notes([y], None, {5: ('reserve', ['écrêtage'])}, {'impose': {'produit_id': 42}}),
                         [(None, False)])

    def test_acal2052_l_etape_electrique_sert_la_note_relue_a_chaque_get(self):
        """ACAL2052 — l'étape Électrique SERT la même note (clé ``onduleur_non_repris`` de ``GET
        entree-electrique/``, relue à chaque lecture, jamais un état de l'écran) : celle de l'aperçu, option par
        option ; aucun onduleur repris ⇒ ``[]`` sans composer (mutant « clé absente » : rouge)."""
        from unittest import mock

        from apps.calepinage.services import devis_apercu as service
        from apps.calepinage.services.electrique import entree_electrique_servie

        options = [{'option': None, 'libelle': 'Devis', 'onduleur': 'Y', 'module': 'M',
                    'onduleur_note': 'L’onduleur « X » de l’original n’est pas repris : r. Le devis prend « Y ».',
                    'onduleur_refuse': False},
                   {'option': 'avec', 'libelle': 'Avec batterie', 'onduleur': 'X', 'module': 'M',
                    'onduleur_note': None, 'onduleur_refuse': False}]
        stockee = {'onduleur_produit': 42, 'nombre_onduleurs': 1}
        calepinage = self._calepinage(stockee, {'calepinage': 11, 'onduleur_produit': 42})
        with mock.patch.object(service, '_apercu_complet', return_value=({'options': options}, None)) as compose:
            self.assertEqual(service._onduleur_non_repris_servi(calepinage, stockee), [
                {'option': None, 'libelle': 'Devis', 'note': options[0]['onduleur_note'], 'refuse': False}])
            self.assertEqual(service._onduleur_non_repris_servi(self._calepinage({}), {}), [])
            self.assertEqual(compose.call_count, 1)
        with mock.patch.object(service, '_onduleur_non_repris_servi', return_value=['servie']):
            self.assertEqual(entree_electrique_servie(self._calepinage({}), {})['onduleur_non_repris'], ['servie'])

    def test_r31_1_provenance_catalogue_une_seule_composition_et_jamais_deux_onduleurs_differents(self):
        """Rejeu 31 (1) — repris écarté, rien de désigné : la carte sert l'onduleur unique que l'aperçu prend et sa
        raison de calibre (celle de l'aperçu) ; deux options aux onduleurs différents ⇒ aucune provenance (rien
        d'inventé) ; une seule composition à blanc par lecture. Mutant : ``len(pris) != 1`` retiré ⇒ rouge."""
        from apps.calepinage.services import devis_apercu as service
        from apps.calepinage.services.variantes import CLE_ONDULEUR_NON_REPRIS

        calepinage = self._calepinage({})
        calepinage.resultat[CLE_ONDULEUR_NON_REPRIS] = {'calepinage': 11, 'onduleur_produit': 42, 'raison': 'r'}
        une = [{'option': None, 'libelle': 'Devis', 'onduleur': 'Y', 'onduleur_note': 'n', 'onduleur_raison': 'R'}]
        deux = une + [dict(une[0], option='avec', onduleur='Z')]
        for options, attendu in ((une, ({'produit_id': None, 'designation': 'Y', 'mot': service.MOT_ONDULEUR_CATALOGUE},
                                        'R')), (deux, (None, None))):
            with mock.patch.object(service, '_apercu_complet', return_value=({'options': options}, None)) as compose, \
                    mock.patch('apps.calepinage.services.equipements.raison_calibre_onduleur', return_value=None):
                servi = service.notes_onduleur_servies(calepinage, {}, {'onduleur': None})
            self.assertEqual((servi['onduleur_provenance'], servi['onduleur_raison']), attendu)
            self.assertEqual(compose.call_count, 1)


class OnduleurReprisCheminReelTest(BaseApiCalepinage):
    """ACAL2052 (rejeu 26, D-ACAL-217) — chemin RÉEL, rien de simulé sauf la simulation de production et le
    seuil bas réglé par la société (1,00, profil de départ) : vrais produits à fiche, pose de 6 × 710 W
    ENREGISTRÉE, onduleur désigné à la main sur l'original, ``POST dupliquer`` vers un autre lead, ``GET
    apercu-devis`` puis ``POST generer-devis`` sur la copie. L'aperçu et le devis disent LA MÊME chose : un
    onduleur qui ne convient pas à la pose de la copie (ratio sous le seuil bas, Isc refusé) n'est pas repris
    et la note dit pourquoi ; celui qui convient est porté ; celui que le vendeur choisit sur la copie reste le
    sien. Mutants : jugement sans le ratio, ou sans le juge de raccordement ⇒ rouge."""

    def setUp(self):
        super().setUp()
        from django.core.cache import cache

        from . import test_api_generer_devis as l49
        from .test_acal_cible_lead import ranger_conception

        cache.clear()  # marqueurs de relance du moteur : partent vides (comme le lot 49)
        self.addCleanup(cache.clear)
        modele = l49.AvertissementsDuDevisFinalTest
        for nom in ('_produit', '_onduleur', '_poser', '_generer'):  # la fabrique du chemin réel du lot 49
            setattr(self, nom, getattr(modele, nom).__get__(self))
        self.p710 = self._produit('Panneau Canadien Solar 710W', 'P710', '1500', type_fiche='module', **{
            cle: Decimal(v) for cle, v in (('noct_c', '45.0'), ('temp_coeff_voc_pct_c', '-0.270'),
                                           ('temp_coeff_pmax_pct_c', '-0.350'), ('pmax_wc', '710.00'),
                                           ('voc_v', '48.30'), ('vmp_v', '40.40'), ('isc_a', '18.59'),
                                           ('imp_a', '17.59'))})
        # Isc de 17 A au MPPT, sous les 18,59 A du 710 W : le panneau ne s'y raccorde pas (cas P2).
        self.petit = self._onduleur('Onduleur réseau Petit 4kW Monophasé', 'O4', ond_ac_kw=Decimal('4.00'),
                                    ond_n_mppt=1, ond_i_max_mppt_a=Decimal('16.0'), ond_isc_max_mppt_a=Decimal('17.0'))
        self.p150 = self._onduleur('Onduleur réseau Gros 150kW Triphasé', 'O150', ond_ac_kw=Decimal('150.00'))
        self.p4 = self._onduleur('Onduleur réseau Juste 4kW Monophasé', 'J4', ond_ac_kw=Decimal('4.00'))
        for lead in (self.lead, self.lead_2):
            Lead.objects.filter(pk=lead.pk).update(
                roof_point=dict(CASA), taille_souhaitee_kwc=Decimal('4'), type_installation='residentiel')
            ranger_conception(lead=lead, nb=6)  # taille décidée : aucune question (ACAL2091)
        self.calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='Original')
        reglages = {'electrique_societe': {'seuil_bas_dc_ac': {'valeur': 1.0, 'source': 'réglages de la société'}}}
        patch = mock.patch('apps.calepinage.services.electrique.parametres_societe', return_value=reglages)
        patch.start()
        self.addCleanup(patch.stop)

    def _copie(self, onduleur):
        self._poser({'onduleur_produit': onduleur.pk, 'nombre_onduleurs': 1})
        reponse = self.api.post('/api/django/calepinage/calepinages/%s/dupliquer/' % self.calepinage.pk,
                                {'lead': self.lead_2.pk}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.calepinage = Calepinage.objects.get(pk=reponse.data['calepinage'])
        apercu = self.api.get('/api/django/calepinage/calepinages/%s/apercu-devis/' % self.calepinage.pk)
        self.assertEqual(apercu.status_code, 200, apercu.data)
        return [(o['onduleur'], o.get('onduleur_note')) for o in apercu.data['options']]

    def _onduleurs_du_devis(self):
        _reponse, devis = self._generer()
        return sorted({li.designation for li in devis.lignes.all()
                       if str(li.role_devis or '').startswith('onduleur_') and int(li.quantite or 0)})

    def test_p1_le_150kw_sous_le_seuil_bas_n_est_pas_repris_et_l_apercu_dit_pourquoi(self):
        (porte, note), = self._copie(self.p150)
        self.assertNotEqual(porte, self.p150.nom)
        self.assertTrue(note.startswith('L’onduleur « %s » de l’original n’est pas repris : il ne convient pas à '
                                        'cette pose : ' % self.p150.nom), note)
        self.assertIn('sous le seuil bas de 1,00', note)
        self.assertEqual(self._onduleurs_du_devis(), [porte])

    def test_p2_l_onduleur_que_le_panneau_ne_raccorde_pas_n_est_pas_repris(self):
        (porte, note), = self._copie(self.petit)
        self.assertNotEqual(porte, self.petit.nom)
        self.assertIn('n’est pas repris : il ne se raccorde pas au panneau « %s »' % self.p710.nom, note)
        self.assertEqual(self._onduleurs_du_devis(), [porte])

    def test_lot90_un_onduleur_actif_a_fiche_incomplete_dit_le_champ_a_remplir_jamais_plus_au_catalogue(self):
        from apps.calepinage.services.devis import RAISON_REPRIS_HORS_CATALOGUE, raison_onduleur_repris_inadapte
        from apps.stock.models import FicheTechnique, Produit

        FicheTechnique.objects.filter(produit=self.p4).update(ond_ac_kw=None)
        (porte, note), = self._copie(self.p4)
        self.assertNotEqual(porte, self.p4.nom)
        self.assertIn('n’est pas repris : sa fiche technique est à compléter : « puissance AC » non renseigné (dans '
                      'le catalogue, sur la fiche du produit)', note)

        def raison():
            return raison_onduleur_repris_inadapte(Calepinage.objects.get(pk=self.calepinage.pk))
        FicheTechnique.objects.filter(produit=self.p4).update(type_fiche='')
        self.assertIn('son « Type de fiche » n’est pas « Onduleur »', raison())
        FicheTechnique.objects.filter(produit=self.p4).delete()
        self.assertIn('elle n’existe pas encore', raison())
        for champs in ({'is_archived': True}, {'is_archived': False, 'company': self.autre}):
            with self.subTest(champs=champs):
                Produit.objects.filter(pk=self.p4.pk).update(**champs)
                self.assertEqual(raison(), RAISON_REPRIS_HORS_CATALOGUE)
        Produit.objects.filter(pk=self.p4.pk).delete()
        self.assertEqual(raison(), RAISON_REPRIS_HORS_CATALOGUE)

    def test_l_onduleur_qui_convient_est_porte_sans_note_par_l_apercu_et_par_le_devis(self):
        self.assertEqual(self._copie(self.p4), [(self.p4.nom, None)])
        self.assertEqual(self._onduleurs_du_devis(), [self.p4.nom])

    def test_lot90_acal2052_le_geste_complet_vers_le_meme_lead_puis_un_autre(self):
        """Lot 90, A47 (ACAL2052, PA2.3) — le geste entier par les routes de l'écran : l'onduleur est DÉSIGNÉ à la
        main sur l'original, l'original copié vers le même lead (original archivé : un seul ouvert par lead) puis
        vers un autre, l'aperçu ouvert, FERMÉ et ROUVERT. Puis une fiche incomplète, complétée ensuite."""
        from django.utils import timezone

        from apps.calepinage.services.variantes import CLE_ONDULEUR_NON_REPRIS, CLE_ONDULEUR_REPRIS
        from apps.stock.models import FicheTechnique

        racine = '/api/django/calepinage/calepinages/%s/'

        def ouvrir(pk):
            apercu = self.api.get(racine % pk + 'apercu-devis/')
            self.assertEqual(apercu.status_code, 200, apercu.data)
            return [(o['onduleur'], o.get('onduleur_note')) for o in apercu.data['options']]
        original = self.calepinage
        for onduleur in (self.p4, self.p150):
            for corps in ({}, {'lead': self.lead_2.pk}):
                with self.subTest(onduleur=onduleur.nom, corps=corps):
                    Calepinage.objects.exclude(pk=original.pk).delete()
                    Calepinage.objects.filter(pk=original.pk).update(archive_le=None)
                    self.calepinage = Calepinage.objects.get(pk=original.pk)
                    self._poser()
                    choix = self.api.post(racine % original.pk + 'entree-electrique/',
                                          {'onduleur_produit': onduleur.pk, 'nombre_onduleurs': 1}, format='json')
                    self.assertEqual(choix.status_code, 200, choix.data)
                    Calepinage.objects.filter(pk=original.pk).update(archive_le=None if corps else timezone.now())
                    copie = self.api.post(racine % original.pk + 'dupliquer/', corps, format='json')
                    self.assertEqual(copie.status_code, 201, copie.data)
                    pk = copie.data['calepinage']
                    ouvert = ouvrir(pk)
                    self.assertEqual(ouvrir(pk), ouvert)  # rouvert : identique
                    relu = Calepinage.objects.get(pk=pk)
                    self.assertEqual(relu.lead_id, corps.get('lead', self.lead.pk))
                    marque = relu.resultat[CLE_ONDULEUR_REPRIS if onduleur == self.p4 else CLE_ONDULEUR_NON_REPRIS]
                    self.assertEqual((marque['calepinage'], marque['onduleur_produit']), (original.pk, onduleur.pk))
                    (porte, note), = ouvert
                    if onduleur == self.p4:
                        self.assertEqual((porte, note), (self.p4.nom, None))
                        continue
                    self.assertNotEqual(porte, self.p150.nom)
                    self.assertIn('n’est pas repris : il ne convient pas à cette pose', note)
        # Fiche incomplète : dite à l'aperçu ; complétée, la copie rouverte porte l'onduleur de l'original.
        Calepinage.objects.exclude(pk=original.pk).delete()
        self.calepinage = Calepinage.objects.get(pk=original.pk)
        FicheTechnique.objects.filter(produit=self.p4).update(ond_ac_kw=None)
        (_porte, note), = self._copie(self.p4)
        self.assertIn('sa fiche technique est à compléter', note)
        FicheTechnique.objects.filter(produit=self.p4).update(ond_ac_kw=Decimal('4.00'))
        self.assertEqual(ouvrir(self.calepinage.pk), [(self.p4.nom, None)])

    def test_l_onduleur_choisi_par_le_vendeur_sur_la_copie_reste_le_sien(self):
        """« On avertit, on ne remplace pas » : un choix fait à la main SUR LA COPIE n'est jamais écarté."""
        self._copie(self.p150)
        reponse = self.api.post('/api/django/calepinage/calepinages/%s/entree-electrique/' % self.calepinage.pk,
                                {'onduleur_produit': self.p150.pk, 'nombre_onduleurs': 1}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        apercu = self.api.get('/api/django/calepinage/calepinages/%s/apercu-devis/' % self.calepinage.pk)
        (porte, note), = [(o['onduleur'], o.get('onduleur_note') or '') for o in apercu.data['options']]
        self.assertEqual(porte, self.p150.nom)
        self.assertNotIn('n’est pas repris', note)  # averti peut-être, jamais remplacé
        self.assertEqual(self._onduleurs_du_devis(), [self.p150.nom])

    def test_lot90_un_onduleur_designe_hors_du_catalogue_de_vente_n_est_pas_dit_designe(self):
        """Lot 90, A20 — le bandeau de la conception disait l'onduleur hors du catalogue de vente, le contrôle
        « Matériel électrique désigné » restait vert. Un seul jugement : la phrase du bandeau est celle du contrôle."""
        from apps.stock.models import Produit
        from apps.ventes.conception.porte_calepinage import designations_ecartees

        self._poser({'onduleur_produit': self.p4.pk, 'nombre_onduleurs': 1})
        url = '/api/django/calepinage/calepinages/%s/' % self.calepinage.pk

        def materiel():
            (ligne,) = [c for c in self.api.get(url + 'pret-a-envoyer/').data['controles']
                        if c['code'] == 'materiel_designe']
            return ligne
        self.assertNotEqual(materiel()['etat'], 'a_regler')
        prix = Produit.objects.get(pk=self.p4.pk).prix_vente
        for champs, dit in (({'prix_vente': 0}, "n'a pas de prix de vente"),
                            ({'prix_vente': prix, 'is_archived': True}, "n'est plus au catalogue de vente")):
            with self.subTest(champs=champs):
                Produit.objects.filter(pk=self.p4.pk).update(**champs)
                ligne = materiel()
                self.assertEqual((ligne['etat'], ligne['valeur_texte']),
                                 ('a_regler', 'Désigné, absent du catalogue de vente'))
                self.assertIn(dit, ligne['cause'])
                (bandeau,) = designations_ecartees(self.company, self.calepinage.pk)
                self.assertEqual(ligne['cause'], bandeau['message'])

    def _entree_lue_sans_ecrire(self):
        """``GET entree-electrique/`` de la copie ; la ligne du calepinage relue avant et après est la même."""
        avant = Calepinage.objects.filter(pk=self.calepinage.pk).values().get()
        reponse = self.api.get('/api/django/calepinage/calepinages/%s/entree-electrique/' % self.calepinage.pk)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(Calepinage.objects.filter(pk=self.calepinage.pk).values().get(), avant)
        return reponse.data

    def test_r31_3_l_onduleur_repris_qui_convient_est_dit_repris_de_l_original_comme_au_devis(self):
        """Rejeu 31 (3) — copie dont l'onduleur repris convient : la carte disait « choisi à la main », le devis
        « repris de l'original ». Une seule source : le mot servi (``devis_apercu.MOT_ONDULEUR_REPRIS``).
        Mutant : provenance jamais servie ⇒ rouge."""
        from apps.calepinage.services.devis_apercu import MOT_ONDULEUR_REPRIS

        self._copie(self.p4)
        servi = self._entree_lue_sans_ecrire()
        self.assertEqual(servi['onduleur_provenance'], {
            'produit_id': self.p4.pk, 'designation': self.p4.nom, 'mot': MOT_ONDULEUR_REPRIS})

    def test_r31_1_onduleur_ecarte_la_carte_sert_celui_que_le_devis_prend_sans_rien_ecrire(self):
        """Rejeu 31 (1) — copie dont l'onduleur de l'original ne convient pas : la carte disait « Onduleur à
        désigner » quand le devis annonce le sien. Elle sert l'onduleur que le devis prend, avec sa provenance
        en clair ; rien n'est écrit (la ligne du calepinage relue avant et après la lecture est la même, aucun
        onduleur désigné). Mutant : provenance jamais servie ⇒ rouge."""
        from apps.calepinage.services.devis_apercu import MOT_ONDULEUR_CATALOGUE

        (porte, _note), = self._copie(self.p150)
        servi = self._entree_lue_sans_ecrire()
        self.assertEqual(servi['onduleur_provenance'], {'produit_id': None, 'designation': porte,
                                                        'mot': MOT_ONDULEUR_CATALOGUE})
        self.assertEqual(MOT_ONDULEUR_CATALOGUE, 'choisi au catalogue pour le devis, à confirmer')
        self.assertIsNone(servi['entree'].get('onduleur_produit'))
        self.assertEqual(self._onduleurs_du_devis(), [porte])

    def test_r29_sans_onduleur_repris_l_etape_electrique_lit_l_option_que_le_devis_porte(self):
        """Rejeu 29 — copie SANS onduleur repris, pose « réseau » : la conception du lead retient l'option
        « avec batterie » (hybride). La carte Électrique servait l'hybride de cette option quand le devis
        porte le réseau : elle lit désormais l'option que la pose fait porter au devis (``scenario_du_layout``,
        la lecture de « Générer le devis »). Mutant : relire ``option_retenue`` seule ⇒ rouge."""
        from .test_acal_cible_lead import ranger_conception

        hybride = self._onduleur('Onduleur hybride Essai 5kW Monophasé', 'H5', ond_ac_kw=Decimal('5.00'),
                                 ond_bat_aucune=False)
        self._poser()
        reponse = self.api.post('/api/django/calepinage/calepinages/%s/dupliquer/' % self.calepinage.pk,
                                {'lead': self.lead_2.pk}, format='json')
        self.calepinage = Calepinage.objects.get(pk=reponse.data['calepinage'])
        url = '/api/django/calepinage/calepinages/%s/' % self.calepinage.pk
        (porte, _note), = [(o['onduleur'], o['option']) for o in self.api.get(url + 'apercu-devis/').data['options']]
        reseau = next(p for p in (self.petit, self.p4, self.p150) if p.nom == porte)
        ranger_conception(lead=self.lead_2, nb=6, option='avec', avec=6, onduleur={
            'produit': reseau.pk, 'designation': reseau.nom, 'quantite': 1}, par_avec={'onduleur': {
                'produit': hybride.pk, 'designation': hybride.nom, 'quantite': 1}})
        servi = self.api.get(url + 'entree-electrique/').data['materiel']['onduleur']
        apercu = self.api.get(url + 'apercu-devis/').data
        self.assertEqual([o['onduleur'] for o in apercu['options']], [servi['designation']])
        self.assertEqual(servi['designation'], reseau.nom)
        self.assertFalse([e for e in apercu.get('ecarts') or () if e['champ'] == 'onduleur_produit'])

    def test_r29_d_le_triphase_plus_gros_que_la_pose_dit_sa_raison_a_l_electrique_et_au_devis(self):
        """Rejeu 29 (d) — client triphasé (saisie électrique), pose de 6 × 710 W = 4,26 kWc : le devis porte le
        10 kW triphasé (L-TRI : jamais un monophasé), le plus petit triphasé du catalogue. La carte Électrique et
        l'aperçu du devis disent LA MÊME raison (une source : ``selectors_calepinage.raison_calibre_onduleur``) ;
        un triphasé plus petit au catalogue ⇒ aucune raison. Mutant : raison jamais servie ⇒ rouge."""
        from .test_acal_cible_lead import ranger_conception

        patch = mock.patch('apps.calepinage.services.electrique.parametres_societe', return_value={})
        patch.start()  # le seuil bas de la société par défaut (celui du setUp refuserait tout ratio sous 1,00)
        self.addCleanup(patch.stop)
        tri10 = self._onduleur('Onduleur réseau Essai 10kW Triphasé', 'T10', ond_ac_kw=Decimal('10.00'), ond_phases=3)
        self._poser()
        url = '/api/django/calepinage/calepinages/%s/' % self.calepinage.pk
        reponse = self.api.post(url + 'entree-electrique/', {'phases': 3}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        ranger_conception(lead=self.lead, nb=6, onduleur={'produit': tri10.pk, 'designation': tri10.nom,
                                                          'quantite': 1})
        attendu = ('Client triphasé : aucun onduleur triphasé de moins de 10 kW n’est au catalogue avec un prix, '
                   'd’où 10 kW pour 4,26 kWc de panneaux (un onduleur monophasé ne se raccorde pas à un compteur '
                   'triphasé).')
        apercu = self.api.get(url + 'apercu-devis/').data
        entree = self.api.get(url + 'entree-electrique/').data
        self.assertEqual([(o['onduleur'], o['onduleur_raison']) for o in apercu['options']], [(tri10.nom, attendu)])
        self.assertEqual((entree['materiel']['onduleur']['designation'], entree['onduleur_raison']),
                         (tri10.nom, attendu))
        six = self._onduleur('Onduleur réseau Essai 6kW Triphasé', 'T6', ond_ac_kw=Decimal('6.00'), ond_phases=3)
        # Rejeu 33 — le devis prend alors le 6 kW : la carte le nomme aussi, avec la MÊME raison que l'aperçu.
        apercu = self.api.get(url + 'apercu-devis/').data
        entree = self.api.get(url + 'entree-electrique/').data
        self.assertEqual([(o['onduleur'], o['onduleur_raison']) for o in apercu['options']],
                         [(entree['materiel']['onduleur']['designation'], entree['onduleur_raison'])])
        self.assertEqual(entree['materiel']['onduleur']['designation'], six.nom)
        self.assertNotEqual(entree['onduleur_raison'], attendu)

    def _figer_puis_relire(self, statut, *, signe=False):
        """Rejeu 29 (e) — copie SANS onduleur repris, devis généré puis passé à ``statut`` (``signe`` : accepté
        ET signé). Empreinte : statut, total TTC, lignes (désignation, quantité, prix, rôle) et études (les
        chiffres de l'économie annuelle). Ensuite seulement : phase triphasée saisie (refusée 409 « calepinage
        figé » quand le devis est accepté), triphasé 10 kW au catalogue, facture corrigée, conception du lead
        rangée sur ce triphasé (option « avec batterie » retenue) et suivie par les brouillons
        (``brouillons.suivre_la_conception``, R27-6 / R28-1), lectures de l'Électrique et de l'aperçu, puis
        « Mettre à jour le devis ». Rend l'empreinte du devis avant et après."""
        from django.utils import timezone

        from apps.ventes.conception.brouillons import suivre_la_conception
        from apps.ventes.models import Devis, DevisSignature

        from .test_acal_cible_lead import ranger_conception

        def empreinte(devis):
            devis.refresh_from_db()
            return (devis.statut, str(devis.total_ttc), sorted(
                (li.designation, str(li.quantite), str(li.prix_unitaire), str(li.role_devis or ''))
                for li in devis.lignes.all()), devis.etude_params)

        self._poser()
        reponse = self.api.post('/api/django/calepinage/calepinages/%s/dupliquer/' % self.calepinage.pk,
                                {'lead': self.lead_2.pk}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.calepinage = Calepinage.objects.get(pk=reponse.data['calepinage'])
        _reponse, devis = self._generer()
        Devis.objects.filter(pk=devis.pk).update(statut=statut)
        if signe:
            DevisSignature.objects.create(company=self.company, devis=devis, signataire_nom='Signataire test',
                                          consentement_explicite=True, ip_address='10.0.0.1',
                                          signed_at=timezone.now())
        avant = empreinte(devis)
        self.assertTrue([li for li in avant[2] if li[3].startswith('onduleur_')], avant)
        url = '/api/django/calepinage/calepinages/%s/' % self.calepinage.pk
        phase = self.api.post(url + 'entree-electrique/', {'phases': 3}, format='json')
        self.assertIn(phase.status_code, (200, 409) if statut == 'accepte' else (200,), phase.data)
        tri10 = self._onduleur('Onduleur réseau Essai 10kW Triphasé', 'T10', ond_ac_kw=Decimal('10.00'), ond_phases=3)
        hybride = self._onduleur('Onduleur hybride Essai 5kW Triphasé', 'H5T', ond_ac_kw=Decimal('5.00'),
                                 ond_phases=3, ond_bat_aucune=False)
        Lead.objects.filter(pk=self.lead_2.pk).update(facture_hiver=Decimal('1500'))  # la facture corrigée
        version = ranger_conception(lead=self.lead_2, nb=6, option='avec', avec=6, onduleur={
            'produit': tri10.pk, 'designation': tri10.nom, 'quantite': 1}, par_avec={'onduleur': {
                'produit': hybride.pk, 'designation': hybride.nom, 'quantite': 1}})
        suivre_la_conception(version)
        self.assertEqual(self.api.get(url + 'entree-electrique/').status_code, 200)
        self.assertEqual(self.api.get(url + 'apercu-devis/').status_code, 200)
        self.api.post(url + 'sync-devis/', {}, format='json')
        return avant, empreinte(devis)

    def test_r29_e_un_devis_envoye_ne_change_ni_d_onduleur_ni_de_chiffres(self):
        avant, apres = self._figer_puis_relire('envoye')
        self.assertEqual(apres, avant)

    def test_r29_e_un_devis_accepte_ne_change_ni_d_onduleur_ni_de_chiffres(self):
        avant, apres = self._figer_puis_relire('accepte')
        self.assertEqual(apres, avant)

    def test_r29_e_un_devis_signe_ne_change_ni_d_onduleur_ni_de_chiffres(self):
        avant, apres = self._figer_puis_relire('accepte', signe=True)
        self.assertEqual(apres, avant)

    def test_r29_e_temoin_le_brouillon_suit_la_facture_corrigee(self):
        """Témoin du (e) : le MÊME parcours sur un brouillon intact réécrit ses études (R27-6 : l'économie suit
        la facture corrigée) et garde ses lignes — sans quoi les trois tests figés ne prouveraient rien."""
        avant, apres = self._figer_puis_relire('brouillon')
        self.assertEqual(apres[:3], avant[:3])
        self.assertNotEqual(apres[3], avant[3])

    def test_r29_f_brouillon_compose_avant_la_phase_l_ecart_d_onduleur_est_dit(self):
        """Rejeu 29 (f) — brouillon généré AVANT la phase saisie (monophasé 4 kW), puis client triphasé : la
        conception du lead (l'étape Électrique) sert le 10 kW triphasé, le brouillon garde le sien (D-ACAL-148 :
        jamais re-choisi, ni par le suivi R27-6 ni par « Mettre à jour »). L'aperçu ne se tait plus : l'écart est
        dit avec sa raison et le geste qui le lève ; ce geste (désigner puis « Resynchroniser ») porte bien le
        triphasé au brouillon. Mutant : écart tu sur un brouillon (``not brouillon``) ⇒ rouge."""
        from apps.ventes.conception.brouillons import suivre_la_conception

        from .test_acal_cible_lead import ranger_conception

        self._poser()
        reponse = self.api.post('/api/django/calepinage/calepinages/%s/dupliquer/' % self.calepinage.pk,
                                {'lead': self.lead_2.pk}, format='json')
        self.calepinage = Calepinage.objects.get(pk=reponse.data['calepinage'])
        _reponse, devis = self._generer()
        url = '/api/django/calepinage/calepinages/%s/' % self.calepinage.pk
        self.assertEqual(self.api.post(url + 'entree-electrique/', {'phases': 3}, format='json').status_code, 200)
        tri10 = self._onduleur('Onduleur réseau Essai 10kW Triphasé', 'T10', ond_ac_kw=Decimal('10.00'), ond_phases=3)
        suivre_la_conception(ranger_conception(lead=self.lead_2, nb=6, onduleur={
            'produit': tri10.pk, 'designation': tri10.nom, 'quantite': 1}))
        servi = self.api.get(url + 'entree-electrique/').data['materiel']['onduleur']['designation']
        apercu = self.api.get(url + 'apercu-devis/').data
        (porte,) = [o['onduleur'] for o in apercu['options']]
        self.assertEqual((servi, porte), (tri10.nom, self.p4.nom))
        ecarts = [e['message'] for e in apercu.get('ecarts') or () if e['champ'] == 'onduleur_produit']
        self.assertEqual(len(ecarts), 1, apercu.get('ecarts'))
        self.assertIn('« %s »' % tri10.nom, ecarts[0])
        self.assertIn('« %s »' % self.p4.nom, ecarts[0])
        self.assertIn('ce devis brouillon, composé avant, garde son onduleur', ecarts[0])
        self.assertIn('Resynchroniser le devis', ecarts[0])
        designe = {'onduleur_produit': tri10.pk, 'nombre_onduleurs': 1}
        self.assertEqual(self.api.post(url + 'entree-electrique/', designe, format='json').status_code, 200)
        self.api.post(url + 'sync-devis/', {}, format='json')
        self.assertEqual(sorted({li.designation for li in devis.lignes.all()
                                 if str(li.role_devis or '').startswith('onduleur_') and int(li.quantite or 0)}),
                         [tri10.nom])

    def _un_onduleur_partout(self):
        """Rejeu 33 — ce que servent, lus SANS rien écrire (la ligne du calepinage relue avant et après est la
        même) : la carte Électrique (``entree-electrique``, nom de l'onduleur), les en-têtes Guidé et Expert
        (``resultat`` : tailles des onduleurs jugés par les verdicts) et « Le devis portera » (``apercu-devis``)."""
        url = '/api/django/calepinage/calepinages/%s/' % self.calepinage.pk
        avant = Calepinage.objects.filter(pk=self.calepinage.pk).values().get()
        carte = (self.api.get(url + 'entree-electrique/').data['materiel']['onduleur'] or {}).get('designation')
        electrique = self.api.get(url + 'resultat/').data.get('electrique') or {}
        portera = [o['onduleur'] for o in self.api.get(url + 'apercu-devis/').data['options']]
        self.assertEqual(Calepinage.objects.filter(pk=self.calepinage.pk).values().get(), avant)
        return carte, sorted({float(o['taille_kw']) for o in electrique.get('onduleurs') or ()}), portera

    def _client_triphase(self):
        """Le seuil bas par défaut (celui du setUp refuserait tout ratio sous 1,00), le 10 kW triphasé au
        catalogue, la phase triphasée saisie à l'Électrique."""
        patch = mock.patch('apps.calepinage.services.electrique.parametres_societe', return_value={})
        patch.start()
        self.addCleanup(patch.stop)
        tri10 = self._onduleur('Onduleur réseau Essai 10kW Triphasé', 'T10', ond_ac_kw=Decimal('10.00'), ond_phases=3)
        url = '/api/django/calepinage/calepinages/%s/' % self.calepinage.pk
        self.assertEqual(self.api.post(url + 'entree-electrique/', {'phases': 3}, format='json').status_code, 200)
        return tri10

    def test_r33_calepinage_neuf_la_carte_les_en_tetes_et_l_apercu_nomment_l_onduleur_du_devis(self):
        """Rejeu 33 (calepinage NEUF) — conception du lead rangée sur le 4 kW monophasé (avant la phase), client
        triphasé : la carte nommait le 4 kW (et le jugeait), l'aperçu « Le devis portera » le 10 kW triphasé. Une
        source : l'onduleur que « Générer le devis » prend (``devis_apercu.onduleur_du_devis``), lu sans écrire.
        Désigné à la main ensuite : c'est lui partout, et le devis le prend. Mutant : la carte relit la
        conception (``equipements.materiel_retenu`` rendu sans l'onduleur du devis) ⇒ rouge."""
        from .test_acal_cible_lead import ranger_conception

        self._poser()
        tri10 = self._client_triphase()
        ranger_conception(lead=self.lead, nb=6, onduleur={'produit': self.p4.pk, 'designation': self.p4.nom,
                                                          'quantite': 1})
        self.assertEqual(self._un_onduleur_partout(), (tri10.nom, [10.0], [tri10.nom]))
        tri15 = self._onduleur('Onduleur réseau Essai 15kW Triphasé', 'T15', ond_ac_kw=Decimal('15.00'), ond_phases=3)
        url = '/api/django/calepinage/calepinages/%s/' % self.calepinage.pk
        designe = {'onduleur_produit': tri15.pk, 'nombre_onduleurs': 1, 'phases': 3}
        self.assertEqual(self.api.post(url + 'entree-electrique/', designe, format='json').status_code, 200)
        self.assertEqual(self._un_onduleur_partout(), (tri15.nom, [15.0], [tri15.nom]))
        self.assertEqual(self._onduleurs_du_devis(), [tri15.nom])

    def test_r92_12_generer_le_devis_garde_l_onduleur_et_les_chaines(self):
        """R92-12 — la conception du lead ne donne pas d'onduleur : la carte propose celui que le devis prendra et
        câble ses chaînes. « Générer le devis » ne vide rien : le même onduleur, les mêmes chaînes, celui des lignes
        du devis. Mutant : ``equipements.materiel_retenu`` sans le devis lié ⇒ « non désigné », chaînes nulles."""
        self._poser()
        tri10 = self._client_triphase()

        def electrique():
            url = '/api/django/calepinage/calepinages/%s/' % self.calepinage.pk
            carte = self.api.get(url + 'entree-electrique/').data['materiel']['onduleur'] or {}
            bloc = self.api.get(url + 'resultat/').data.get('electrique') or {}
            return carte.get('designation'), [o['reference'] for o in bloc.get('onduleurs') or ()], bloc.get('chainage')

        avant = electrique()
        self.assertEqual(avant[:2], (tri10.nom, [tri10.nom]))
        self.assertTrue(avant[2])
        self.assertEqual(self._onduleurs_du_devis(), [tri10.nom])
        self.assertIsNotNone(Calepinage.objects.get(pk=self.calepinage.pk).devis_id)
        self.assertEqual(electrique(), avant)

    def test_r33_copie_dont_le_repris_ne_convient_pas_au_client_triphase(self):
        """Rejeu 33 (copie inadaptée) — l'onduleur repris de l'original (4 kW monophasé, il convient à la pose)
        sur une copie dont le client est triphasé : le devis prend le 10 kW triphasé (L-TRI), la carte nommait
        encore le repris. Elle nomme celui du devis ; l'entrée garde le repris (rien n'est écrit)."""
        self._copie(self.p4)
        tri10 = self._client_triphase()
        url = '/api/django/calepinage/calepinages/%s/' % self.calepinage.pk
        self.assertEqual(self.api.get(url + 'entree-electrique/').data['entree']['onduleur_produit'], self.p4.pk)
        self.assertEqual(self._un_onduleur_partout(), (tri10.nom, [10.0], [tri10.nom]))
        self.assertEqual(self._onduleurs_du_devis(), [tri10.nom])

    def test_r33_copie_dont_le_repris_convient_le_meme_partout(self):
        """Rejeu 33 (copie adaptée) — le repris convient : la carte, les en-têtes, l'aperçu et le devis le
        nomment, lui."""
        self._copie(self.p4)
        self.assertEqual(self._un_onduleur_partout(), (self.p4.nom, [4.0], [self.p4.nom]))
        self.assertEqual(self._onduleurs_du_devis(), [self.p4.nom])

    def _saisir_le_nombre(self, nombre):
        """Le SEUL nombre d'onduleurs saisi à l'étape Électrique (le champ et « Prendre n onduleurs » envoient le
        même corps) : l'onduleur reste celui que le calcul propose."""
        url = '/api/django/calepinage/calepinages/%s/' % self.calepinage.pk
        reponse = self.api.post(url + 'entree-electrique/', {'nombre_onduleurs': nombre}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertIsNone(self.api.get(url + 'entree-electrique/').data['entree'].get('onduleur_produit'))
        return url

    def _lignes_onduleur(self, devis):
        return [(li.designation, int(li.quantite)) for li in devis.lignes.all()
                if str(li.role_devis or '').startswith('onduleur_') and li.quantite]

    def _pose_au_seuil_par_defaut(self):
        """Le seuil bas par défaut (celui du setUp refuserait 4,26 kWc sur trois onduleurs de 4 kW)."""
        patch = mock.patch('apps.calepinage.services.electrique.parametres_societe', return_value={})
        patch.start()
        self.addCleanup(patch.stop)
        self._poser()

    def test_74_le_nombre_saisi_seul_est_au_schema_a_l_apercu_et_au_devis(self):
        """Lot 74 — 3 onduleurs saisis, l'onduleur seulement proposé par le calcul : le schéma en dessinait 3,
        l'aperçu se taisait et le devis en vendait 1. Une vérité : 3 partout. Mutant : ``_onduleur_designe``
        rend ``None`` sans produit désigné ⇒ rouge."""
        self._pose_au_seuil_par_defaut()
        url = '/api/django/calepinage/calepinages/%s/' % self.calepinage.pk
        propose = self.api.get(url + 'entree-electrique/').data['materiel']['onduleur']['designation']
        self._saisir_le_nombre(3)
        apercu = self.api.get(url + 'apercu-devis/').data
        self.assertEqual([(o['onduleur'], o['onduleur_nombre']) for o in apercu['options']], [(propose, 3)])
        self.assertEqual(apercu['ecarts'], [])
        electrique = self.api.get(url + 'resultat/').data['electrique']
        self.assertEqual(sum(o['nombre'] for o in electrique['onduleurs']), 3)
        _reponse, devis = self._generer()
        self.assertEqual(self._lignes_onduleur(devis), [(propose, 3)])

    def test_74_le_brouillon_deja_genere_dit_l_ecart_puis_prend_le_nombre(self):
        """Lot 74 — le nombre saisi APRÈS la génération : l'aperçu du brouillon dit l'écart et le geste ;
        « Resynchroniser le devis » pose le nombre sur le MÊME onduleur."""
        self._pose_au_seuil_par_defaut()
        _reponse, devis = self._generer()
        (nom, _un), = self._lignes_onduleur(devis)
        url = self._saisir_le_nombre(3)
        apercu = self.api.get(url + 'apercu-devis/').data
        self.assertEqual([(o['onduleur'], o['onduleur_nombre']) for o in apercu['options']], [(nom, 1)])
        (ecart,) = [e['message'] for e in apercu['ecarts'] if e['champ'] == 'nombre_onduleurs']
        self.assertIn('(3)', ecart)
        self.assertIn('Resynchroniser le devis', ecart)
        # « Quel matériel garder ? » : le même onduleur, un puis trois ; « Prêt à envoyer » dit le nombre.
        (garder,) = [e for e in self.api.get(url + 'ecarts-devis/').data['ecarts'] if e['element'] == 'onduleur']
        self.assertEqual([(garder[cote]['designation'], garder[cote]['quantite']) for cote in ('devis', 'calepinage')],
                         [(nom, 1), (nom, 3)])
        (materiel,) = [c for c in self.api.get(url + 'pret-a-envoyer/').data['controles']
                       if c['code'] == 'materiel_designe']
        self.assertIn('Nombre d’onduleurs saisi à l’étape Électrique : 3.', materiel['cause'])
        reponse = self.api.post(url + 'sync-devis/', {}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(self._lignes_onduleur(devis), [(nom, 3)])
        apercu = self.api.get(url + 'apercu-devis/').data
        self.assertEqual([e for e in apercu['ecarts'] if e['champ'] == 'nombre_onduleurs'], [])

    def test_lot90_la_copie_reprend_l_onduleur_du_devis_quand_la_conception_n_en_donne_aucun(self):
        """Lot 90, A22 — l'étape Électrique de l'original affiche l'onduleur de son devis lié (R92-12) ; la copie ne
        lisait que celui de la conception, n'écrivait rien et relisait le sien au catalogue. Elle reprend celui que
        l'original affiche, marqué « repris de l'original »."""
        self._pose_au_seuil_par_defaut()
        _reponse, devis = self._generer()
        (nom, _un), = self._lignes_onduleur(devis)
        original = self.calepinage.pk
        carte = self.api.get('/api/django/calepinage/calepinages/%s/entree-electrique/' % original).data['materiel']
        self.assertEqual(carte['onduleur']['designation'], nom)
        reponse = self.api.post('/api/django/calepinage/calepinages/%s/dupliquer/' % original,
                                {'lead': self.lead_2.pk}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        resultat = Calepinage.objects.get(pk=reponse.data['calepinage']).resultat or {}
        produit = devis.lignes.get(designation=nom).produit_id
        self.assertEqual((resultat.get('entree_electrique') or {}).get('onduleur_produit'), produit)
        self.assertEqual(resultat['onduleur_repris'], {'calepinage': original, 'onduleur_produit': produit})
        # Lot 90, A48 (ACAL1253) — « même P50 que l'original » : les deux simulés, même météo rejouée.
        from apps.calepinage.services.simulation import simuler_calepinage

        from .test_calx5_simulation import REGLAGES, _ClientRejoue
        p50 = []
        with mock.patch('apps.calepinage.services.electrique.parametres_societe', return_value=REGLAGES):
            for pk in (original, reponse.data['calepinage']):
                rendu = simuler_calepinage(Calepinage.objects.get(pk=pk), forcer=True, client=_ClientRejoue())
                p50.append(rendu['blocs']['production']['total']['p50_kwh'])
        self.assertGreater(p50[0], 0)
        self.assertEqual(p50[0], p50[1])

    def test_lot90_un_champ_au_sol_sans_puissance_de_module_dit_celle_qui_est_supposee(self):
        """Lot 90, A21 — 16 modules au sol sans « Module — puissance (Wc) » : l'en-tête disait un kWc, compté au module
        désigné à l'étape Électrique sans le dire, alors que le devis était refusé. Le résultat dit la supposition et la
        case à remplir ; la case remplie, plus rien n'est supposé."""
        champ = {'id': 'champ-1', 'kind': 'sol', 'label': 'Champ sud', 'tiltDeg': 20, 'rowAzimuthDeg': 180,
                 'engine': {'modules': 16}}
        self._poser({'module_produit': self.p710.pk})

        def servi(**saisi):
            Calepinage.objects.filter(pk=self.calepinage.pk).update(
                roof_layout={'version': 2, 'zones': [], 'poseSurfaces': [dict(champ, **saisi)]})
            data = self.api.get('/api/django/calepinage/calepinages/%s/resultat/' % self.calepinage.pk).data
            return data['pose']['kwc'], [s for s in data['suppose'] if s['code'] == 'puissance_module_surface']

        self.assertEqual(servi(), (11.36, [{
            'code': 'puissance_module_surface', 'valeur': 710.0,
            'libelle': 'Champ au sol « Champ sud » : puissance du module non renseignée, 710 Wc supposés (le module '
                       'désigné) pour ses 16 modules',
            'champ': 'Module — puissance (Wc), dans l’étape Toit, onglet Terrain (mode Expert)',
            'cible': {'onglet': 'terrain', 'champ': 'cal-terrain-puissanceWc'}}]))
        self.assertEqual(servi(moduleWc=700), (11.2, []))

    def test_74_un_devis_envoye_accepte_ou_signe_ne_prend_pas_le_nombre_saisi(self):
        """Lot 74 — figé : ni les lignes, ni le total, ni le statut ne bougent après un nombre saisi (refusé 409
        quand le devis est accepté) puis « Resynchroniser le devis »."""
        from django.utils import timezone

        from apps.ventes.models import Devis, DevisSignature

        def empreinte():
            devis.refresh_from_db()
            return devis.statut, str(devis.total_ttc), devis.etude_params, sorted(
                (li.designation, str(li.quantite), str(li.prix_unitaire)) for li in devis.lignes.all())

        self._pose_au_seuil_par_defaut()
        _reponse, devis = self._generer()
        url = '/api/django/calepinage/calepinages/%s/' % self.calepinage.pk
        for statut, signe in (('envoye', False), ('accepte', False), ('accepte', True)):
            with self.subTest(statut=statut, signe=signe):
                Devis.objects.filter(pk=devis.pk).update(statut=statut)
                if signe:
                    DevisSignature.objects.create(
                        company=self.company, devis=devis, signataire_nom='Signataire test',
                        consentement_explicite=True, ip_address='10.0.0.1', signed_at=timezone.now())
                avant = empreinte()
                reponse = self.api.post(url + 'entree-electrique/', {'nombre_onduleurs': 3}, format='json')
                self.assertIn(reponse.status_code, (200, 409), reponse.data)
                self.assertEqual(self.api.get(url + 'apercu-devis/').status_code, 200)
                self.api.post(url + 'sync-devis/', {}, format='json')
                self.assertEqual(empreinte(), avant)


class CopieVersUnLeadSansRepereTest(BaseApiCalepinage):
    """ACAL1253 (lot 69) — chemin RÉEL et SANS DOUBLURE du jugement : vrais produits à fiche, seuil bas de 1,00
    RANGÉ dans les réglages de la société (aucun patch de ``parametres_societe``), pose 6 × 710 W enregistrée,
    onduleur de 4,14 kW désigné sur l'original (ratio DC/AC 4,26 / 4,14 = 1,03), ``POST dupliquer`` vers un lead
    SANS repère toit. Seuls le lancement de la simulation de production et la file Celery de ``_generer`` (la
    fabrique du lot 49) restent coupés : ni la conception, ni le juge de l'onduleur, ni le matériel ne le sont.

    Deux issues, jamais une troisième : la copie GARDE l'onduleur (aperçu, entrée et devis le nomment, aucun 409
    « pose incomplète »), ou la copie est REFUSÉE avec la phrase claire du lead sans repère. Mutant : la copie
    perd l'onduleur (ratio 0,71 / 0,23 sous le seuil, puis 409) ⇒ rouge."""

    def setUp(self):
        super().setUp()
        from django.core.cache import cache

        from apps.calepinage.models import ParametresCalepinage

        from . import test_api_generer_devis as l49
        from .test_acal_cible_lead import ranger_conception

        cache.clear()
        self.addCleanup(cache.clear)
        modele = l49.AvertissementsDuDevisFinalTest
        for nom in ('_produit', '_onduleur', '_poser', '_generer'):
            setattr(self, nom, getattr(modele, nom).__get__(self))
        ParametresCalepinage.objects.create(company=self.company, electrique_societe={
            'seuil_bas_dc_ac': {'valeur': 1.0, 'source': 'réglages de la société'}})
        self.p710 = self._produit('Panneau Canadien Solar 710W', 'P710', '1500', type_fiche='module', **{
            cle: Decimal(v) for cle, v in (('noct_c', '45.0'), ('temp_coeff_voc_pct_c', '-0.270'),
                                           ('temp_coeff_pmax_pct_c', '-0.350'), ('pmax_wc', '710.00'),
                                           ('voc_v', '48.30'), ('vmp_v', '40.40'), ('isc_a', '18.59'),
                                           ('imp_a', '17.59'))})
        self.o103 = self._onduleur('Onduleur réseau Ratio 4,14kW Monophasé', 'R414', ond_ac_kw=Decimal('4.14'))
        Lead.objects.filter(pk=self.lead.pk).update(roof_point=dict(CASA))
        for lead in (self.lead, self.lead_2):  # le lead cible n'a NI point de toit NI GPS
            Lead.objects.filter(pk=lead.pk).update(taille_souhaitee_kwc=Decimal('4'),
                                                   type_installation='residentiel')
            ranger_conception(lead=lead, nb=6)
        self.calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='Original')
        self._poser({'onduleur_produit': self.o103.pk, 'nombre_onduleurs': 1})
        self.original = Calepinage.objects.get(pk=self.calepinage.pk)

    def _dupliquer(self):
        return self.api.post('/api/django/calepinage/calepinages/%s/dupliquer/' % self.original.pk,
                             {'lead': self.lead_2.pk}, format='json')

    def test_copie_sans_repere_garde_l_onduleur_de_l_original_jusqu_au_devis(self):
        from apps.calepinage.services.variantes import CLE_ONDULEUR_NON_REPRIS, CLE_ONDULEUR_REPRIS

        reponse = self._dupliquer()
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.calepinage = Calepinage.objects.get(pk=reponse.data['calepinage'])
        self.assertEqual(self.calepinage.lead_id, self.lead_2.pk)
        self.assertEqual(self.calepinage.resultat[CLE_ONDULEUR_REPRIS],
                         {'calepinage': self.original.pk, 'onduleur_produit': self.o103.pk})
        self.assertNotIn(CLE_ONDULEUR_NON_REPRIS, self.calepinage.resultat)
        self.assertEqual(self.calepinage.resultat['entree_electrique']['onduleur_produit'], self.o103.pk)
        apercu = self.api.get('/api/django/calepinage/calepinages/%s/apercu-devis/' % self.calepinage.pk)
        self.assertEqual(apercu.status_code, 200, apercu.data)
        self.assertEqual([(o['onduleur'], o.get('onduleur_note')) for o in apercu.data['options']],
                         [(self.o103.nom, None)])
        _reponse, devis = self._generer()  # 201 exigé : jamais le 409 « pose incomplète »
        self.assertEqual(sorted({li.designation for li in devis.lignes.all()
                                 if str(li.role_devis or '').startswith('onduleur_') and int(li.quantite or 0)}),
                         [self.o103.nom])

    def test_original_epingle_vers_un_lead_sans_repere_est_refuse_en_clair(self):
        from apps.calepinage.services.variantes import MESSAGE_CIBLE_SANS_REPERE

        Calepinage.objects.filter(pk=self.original.pk).update(
            roof_layout=dict(self.original.roof_layout, pin=dict(CASA)))
        avant = Calepinage.objects.filter(lead_id=self.lead_2.pk).count()
        reponse = self._dupliquer()
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn(MESSAGE_CIBLE_SANS_REPERE, str(reponse.data))
        self.assertEqual(MESSAGE_CIBLE_SANS_REPERE,
                         "Le lead n'a pas de repère toit (GPS ou point de toit) : placez-le d'abord")
        self.assertEqual(Calepinage.objects.filter(lead_id=self.lead_2.pk).count(), avant)
