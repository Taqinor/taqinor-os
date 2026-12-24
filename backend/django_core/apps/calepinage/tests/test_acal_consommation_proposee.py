"""ACAL310 — la consommation PROPOSÉE par le serveur (D-ACAL-20).

Constats C-ACAL-145 / C-ACAL-125 / C-ACAL-004 : le seul écrivain de
``roof_layout.consumption`` était l'atelier TS, sur un barème REGIE figé ; les
fonctions serveur (profil depuis le lead, kWh par le barème SOCIÉTÉ,
appareils + charges, Ramadan, aperçu CSV) n'avaient aucune porte ; la
simulation ignorait ``consumption.saisons`` ; ``profil_depuis_import`` ne
nourrissait aucun profil type.

``POST calepinages/<pk>/consommation/proposer/`` les branche (lecture PURE),
``courbe_charge`` lit les saisons, ``PUT parametres/profils-types/`` accepte
``depuis_import``.

Base de test réelle, barème société RÉEL (``TariffSettings``), lead réel,
client HTTP réel ; la simulation réelle (client rejoué) pour les saisons.
Aucun mock de la source.

Run :
    python manage.py test apps.calepinage.tests.test_acal_consommation_proposee -v2
"""
from __future__ import annotations

import copy
from decimal import Decimal

from django.test import SimpleTestCase

from apps.calepinage.models import Calepinage
from apps.calepinage.services.consommation import (
    MOIS_ETE, apercu_courbe_csv, _interpoler_factures,
)
from apps.calepinage.services.courbe_charge import construire_courbe_charge
from apps.parametres.models_tariff import TariffSettings
from apps.parametres.tariff import kwh_depuis_facture

from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS
from .test_api_liste import BaseApiCalepinage
from .test_calx5_simulation import LAYOUT

BASE = '/api/django/calepinage/calepinages/'
URL_PROFILS = '/api/django/calepinage/parametres/profils-types/'

APPAREILS = [
    {'kind': 'frigo', 'label': 'Réfrigérateur', 'dailyKwh': 1.2,
     'startHour': 0, 'endHour': 24, 'billing': 'foyer',
     'provenance': 'saisi'},
    {'kind': 'four', 'label': 'Four', 'dailyKwh': 2.0, 'startHour': 18,
     'endHour': 21, 'billing': 'foyer', 'provenance': 'saisi'},
]


class _Base(BaseApiCalepinage):

    def setUp(self):
        super().setUp()
        self.lead.facture_hiver = Decimal('650')
        self.lead.facture_ete = Decimal('900')
        self.lead.ete_differente = True
        self.lead.type_installation = 'residentiel'
        self.lead.save()
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk,
            titre='Conso 310', roof_layout=copy.deepcopy(LAYOUT))
        self.url = f'{BASE}{self.calepinage.pk}/consommation/proposer/'

    def _proposer(self, corps):
        return self.api.post(self.url, corps, format='json')


class ProposerTest(_Base):

    def test_lead_factures_bareme_societe(self):
        # Le barème de la SOCIÉTÉ, modifié : un prix unique de 2,00 MAD/kWh
        # (jamais le barème REGIE figé de l'atelier).
        reglages = TariffSettings.get(company=self.company)
        reglages.residential_tiers = [{'max_kwh': None,
                                       'prix_kwh_ttc': '2.00'}]
        # Un barème RÉGLÉ déclare aussi ses charges fixes d'abonnement :
        # sans elles, ``kwh_depuis_facture`` refuse de convertir (kwh None,
        # motif nommé — CALX257) plutôt que de compter le compteur en kWh.
        reglages.redevance_compteur_mad_mois = Decimal('39.94')
        reglages.save()

        reponse = self._proposer({'source': 'lead'})

        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        reglages = TariffSettings.get(company=self.company)
        attendu = 0.0
        for montant in _interpoler_factures(650.0, 900.0):
            kwh = kwh_depuis_facture(reglages, montant,
                                     classe='residentiel')['kwh']
            attendu += float(kwh)
        self.assertAlmostEqual(reponse.data['kwh_annuel'], attendu,
                               delta=0.2)
        consumption = reponse.data['consumption']
        self.assertEqual(consumption['source']['bareme'], 'societe')
        self.assertEqual(consumption['source']['origine'], 'lead')
        self.assertEqual(len(reponse.data['courbe24']), 24)
        self.assertIn('ete', reponse.data['saisons'])
        self.assertGreater(reponse.data['saisons']['ete'],
                           reponse.data['saisons']['hiver'])
        # Lecture PURE : rien n'est écrit.
        self.calepinage.refresh_from_db()
        self.assertNotIn('consumption', self.calepinage.roof_layout)

    def _poser_bareme(self):
        """Le barème RÉEL de la société (prix unique + redevance) : sans lui
        les factures ne se convertissent pas en kWh (CALX257)."""
        reglages = TariffSettings.get(company=self.company)
        reglages.residential_tiers = [{'max_kwh': None,
                                       'prix_kwh_ttc': '2.00'}]
        reglages.redevance_compteur_mad_mois = Decimal('39.94')
        reglages.save()

    def test_lead_residentiel_prend_la_forme_du_devis_presence_supposee(self):
        """ACAL1967 — la forme horaire est celle que le devis prend (présence en
        journée par défaut), dite avec la valeur du champ ``occupation_jour``."""
        from apps.calepinage.services.consommation import AVIS_FORME_UNIFORME
        from apps.ventes.courbes_journalieres import (
            OCCUPATION_PRESENCE, silhouette_occupation)

        self._poser_bareme()
        reponse = self._proposer({'source': 'lead'})

        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        courbe = reponse.data['courbe24']
        silhouette = silhouette_occupation(OCCUPATION_PRESENCE)
        jour_moyen = reponse.data['kwh_annuel'] / 365.0
        for heure in range(24):
            self.assertAlmostEqual(courbe[heure],
                                   jour_moyen * silhouette[heure], places=2)
        self.assertGreater(len(set(courbe)), 1, 'forme uniforme')
        self.assertAlmostEqual(sum(courbe), jour_moyen, delta=0.05)
        avis = ' '.join(reponse.data['avertissements'])
        self.assertIn('présence en journée', avis)
        self.assertIn('présence en journée indiquée sur le lead', avis)
        self.assertIn('présence supposée', avis)
        self.assertNotIn(AVIS_FORME_UNIFORME, reponse.data['avertissements'])
        self.assertEqual(reponse.data['consumption']['courbe24'], courbe)

    def test_lead_absent_en_journee_prend_la_forme_d_absence(self):
        from apps.ventes.courbes_journalieres import (
            OCCUPATION_ABSENCE, OCCUPATION_PRESENCE, silhouette_occupation)

        self.lead.occupation_jour = 'absent'
        self.lead.save()
        self._poser_bareme()

        reponse = self._proposer({'source': 'lead'})

        courbe = reponse.data['courbe24']
        jour_moyen = reponse.data['kwh_annuel'] / 365.0
        absence = silhouette_occupation(OCCUPATION_ABSENCE)
        presence = silhouette_occupation(OCCUPATION_PRESENCE)
        self.assertAlmostEqual(courbe[12], jour_moyen * absence[12], places=2)
        self.assertNotAlmostEqual(courbe[12], jour_moyen * presence[12],
                                  places=2)
        avis = ' '.join(reponse.data['avertissements'])
        self.assertIn('absence en journée', avis)
        self.assertIn('absent', avis)
        self.assertNotIn('supposée', avis)

    def test_lead_commercial_garde_sa_classe_saisie_et_la_forme_uniforme(self):
        from apps.calepinage.services.consommation import AVIS_FORME_UNIFORME

        self._poser_bareme()
        reponse = self._proposer({'source': 'lead', 'classe': 'force_motrice'})

        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        self.assertEqual(len(set(reponse.data['courbe24'])), 1)
        self.assertIn(AVIS_FORME_UNIFORME, reponse.data['avertissements'])

    # ── ACAL2020 (D-ACAL-97) — le chemin lead lit la CONCEPTION, plus les factures ──

    KWH_CONCEPTION = [700.0, 650.0, 600.0, 560.0, 620.0, 800.0, 950.0, 980.0, 760.0, 600.0, 640.0, 720.0]

    def _ranger(self, marche, blocs):
        from apps.ventes.models import ConceptionLead

        return ConceptionLead.ranger(
            lead=self.lead, etat='complet', refus=None, marche=marche, option_retenue='sans',
            valeurs={'sans': {}}, blocs=blocs, entrees_utilisees={}, suppositions=[], empreinte='c' * 64,
            empreinte_pose='', niveau_regles=14, version_moteur='moteur-unique-1',
            declencheur={'raison': 'remplissage', 'champs': [], 'origine': 'remplissage'})

    def test_acal2020_lead_residentiel_kwh_et_forme_de_la_conception(self):
        """Lead résidentiel (présence en journée supposée) : les douze kWh de la conception
        (``blocs.etude_horaire.mois[].consommation_kwh``), jamais le barème appliqué aux
        factures ; la forme = la silhouette d'occupation du moteur, jamais uniforme."""
        from apps.calepinage.services.consommation import AVIS_FORME_UNIFORME
        from apps.ventes.courbes_journalieres import OCCUPATION_PRESENCE, silhouette_occupation

        self._poser_bareme()  # un barème RÉGLÉ : l'ancien chemin aurait converti les factures
        version = self._ranger('residentiel', {'etude_horaire': {
            'occupation': OCCUPATION_PRESENCE,
            'mois': [{'mois': rang + 1, 'consommation_kwh': kwh} for rang, kwh in enumerate(self.KWH_CONCEPTION)]}})

        reponse = self._proposer({'source': 'lead'})

        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        self.assertEqual(reponse.data['kwh_annuel'], round(sum(self.KWH_CONCEPTION), 1))
        jour_moyen = sum(self.KWH_CONCEPTION) / 365.0
        silhouette = silhouette_occupation(OCCUPATION_PRESENCE)
        for heure in range(24):
            self.assertAlmostEqual(reponse.data['courbe24'][heure], jour_moyen * silhouette[heure], places=2)
        self.assertGreater(reponse.data['saisons']['ete'], reponse.data['saisons']['hiver'])
        avis = reponse.data['avertissements']
        self.assertNotIn(AVIS_FORME_UNIFORME, avis)
        self.assertIn('Consommation lue sur la conception du lead (version %s)' % version.version, ' '.join(avis))
        self.lead.refresh_from_db()
        self.assertEqual((self.lead.facture_hiver, self.lead.facture_ete), (Decimal('650'), Decimal('900')))
        self.assertNotIn('selon votre relevé', ' '.join(avis))  # conception sans relevé : jamais dit

    def test_acal2020_conception_du_releve_dit_selon_votre_releve(self):
        """Reste d'ACAL2020 — la conception relue a pris ses kWh du relevé collé au calepinage
        (sa supposition ``consommation_du_releve`` et l'entrée ``conso_mensuelle_kwh`` de source
        ``calepinage``, ``consommation_imposee.dire``) : la phrase servie le dit « selon votre
        relevé ». Une supposition seule, sans l'entrée de source ``calepinage``, ne suffit pas
        (mutant : ne plus lire la conception ⇒ phrase sans la mention, échec)."""
        from apps.calepinage.services.consommation import CODE_SUPPOSITION_RELEVE

        mensuel = round(sum(self.KWH_CONCEPTION) / 12, 1)
        version = self._ranger('residentiel', {'etude_horaire': {
            'occupation': 'presence_jour',
            'mois': [{'mois': rang + 1, 'consommation_kwh': kwh} for rang, kwh in enumerate(self.KWH_CONCEPTION)]}})
        supposition = {'code': CODE_SUPPOSITION_RELEVE, 'champ': 'conso_mensuelle_kwh', 'valeur': mensuel,
                       'source': 'calepinage', 'message': 'Consommation prise du relevé collé au calepinage.'}
        type(version).objects.filter(pk=version.pk).update(
            suppositions=[supposition],
            entrees_utilisees={'conso_mensuelle_kwh': {'valeur': mensuel, 'source': 'calepinage'}})

        reponse = self._proposer({'source': 'lead'})

        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        self.assertEqual(reponse.data['kwh_annuel'], round(sum(self.KWH_CONCEPTION), 1))
        avis = ' '.join(reponse.data['avertissements'])
        self.assertIn('Consommation lue sur la conception du lead (version %s), selon votre relevé'
                      % version.version, avis)

        type(version).objects.filter(pk=version.pk).update(
            entrees_utilisees={'conso_mensuelle_kwh': {'valeur': mensuel, 'source': 'lead'}})
        reponse = self._proposer({'source': 'lead'})
        self.assertNotIn('selon votre relevé', ' '.join(reponse.data['avertissements']))

    def test_acal2020_lead_residentiel_forme_horaire_24_servie_par_le_moteur(self):
        """Reste d'ACAL2020 — la conception SERT la forme 24 h que le moteur résidentiel a
        vraiment utilisée (occupation + équipements, ``valeurs.<option>.forme_horaire_24``) :
        le calepinage la lit telle quelle, ni silhouette recomposée ici ni forme uniforme."""
        from apps.calepinage.services.consommation import AVIS_FORME_UNIFORME

        parts = [0.02] * 8 + [0.06] * 12 + [0.03] * 4  # une journée chargée le jour (somme = 1)
        version = self._ranger('residentiel', {'etude_horaire': {
            'occupation': 'presence_jour',
            'mois': [{'mois': rang + 1, 'consommation_kwh': kwh} for rang, kwh in enumerate(self.KWH_CONCEPTION)]}})
        type(version).objects.filter(pk=version.pk).update(
            niveau_regles=15,  # relecture m2 : la forme du moteur n'est lue qu'au niveau 15
            valeurs={'sans': {'forme_horaire_24': {'valeur': parts, 'unite': 'part', 'source': 'moteur'}}})

        reponse = self._proposer({'source': 'lead'})

        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        jour_moyen = sum(self.KWH_CONCEPTION) / 365.0
        for heure in range(24):  # mutant « silhouette d'occupation » ou « uniforme » : rouge
            self.assertAlmostEqual(reponse.data['courbe24'][heure], jour_moyen * parts[heure], places=3)
        self.assertNotIn(AVIS_FORME_UNIFORME, reponse.data['avertissements'])

    def test_m2_au_niveau_14_la_silhouette_d_occupation_reste(self):
        """Relecture du lot 4, m2 — une conception rangée au niveau 14 (courant) qui porte la
        forme 24 h du moteur : le calepinage garde la silhouette d'occupation qu'il prenait
        avant (aucun chiffre du calepinage ne bouge au niveau 14)."""
        from apps.ventes.courbes_journalieres import OCCUPATION_PRESENCE, silhouette_occupation

        parts = [0.02] * 8 + [0.06] * 12 + [0.03] * 4
        version = self._ranger('residentiel', {'etude_horaire': {
            'occupation': OCCUPATION_PRESENCE,
            'mois': [{'mois': rang + 1, 'consommation_kwh': kwh} for rang, kwh in enumerate(self.KWH_CONCEPTION)]}})
        type(version).objects.filter(pk=version.pk).update(
            valeurs={'sans': {'forme_horaire_24': {'valeur': parts, 'unite': 'part', 'source': 'moteur'}}})

        reponse = self._proposer({'source': 'lead'})

        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        jour_moyen = sum(self.KWH_CONCEPTION) / 365.0
        silhouette = silhouette_occupation(OCCUPATION_PRESENCE)
        for heure in range(24):  # mutant « forme du moteur lue à tout niveau » : rouge
            self.assertAlmostEqual(reponse.data['courbe24'][heure], jour_moyen * silhouette[heure], places=2)

    def test_acal2020_lead_commercial_forme_horaire_de_la_conception(self):
        """Lead commercial : la journée moyenne des jours types de la conception
        (``blocs.etude_ci.profil_charge.jours_types``, pondérée par ``nb_jours``) —
        plus de forme uniforme."""
        from apps.calepinage.services.consommation import AVIS_FORME_UNIFORME

        ouvre = [0.0] * 7 + [10.0] * 11 + [0.0] * 6
        repos = [1.0] * 24
        jours = []
        for mois in range(1, 13):
            jours += [{'mois': mois, 'type_jour': 'ouvre', 'nb_jours': 22, 'charge_kwh': ouvre},
                      {'mois': mois, 'type_jour': 'repos', 'nb_jours': 8, 'charge_kwh': repos}]
        self._ranger('commercial', {'etude_ci': {
            'profil_charge': {'archetype': 'bureau', 'jours_types': jours},
            'bilan': {'par_mois': [{'mois': rang + 1, 'consommation_kwh': kwh}
                                   for rang, kwh in enumerate(self.KWH_CONCEPTION)]}}})

        reponse = self._proposer({'source': 'lead', 'classe': 'force_motrice'})

        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        self.assertEqual(reponse.data['kwh_annuel'], round(sum(self.KWH_CONCEPTION), 1))
        moyenne = [(22 * o + 8 * r) / 30.0 for o, r in zip(ouvre, repos)]
        jour_moyen = sum(self.KWH_CONCEPTION) / 365.0
        for heure in range(24):
            self.assertAlmostEqual(reponse.data['courbe24'][heure],
                                   jour_moyen * moyenne[heure] / sum(moyenne), places=3)
        self.assertNotIn(AVIS_FORME_UNIFORME, reponse.data['avertissements'])

    def test_acal2020_releve_colle_reste_au_calepinage_jamais_sur_le_lead(self):
        """Un relevé collé reste la saisie du calepinage : la conception du lead ne le
        remplace pas, et rien n'est écrit sur le lead."""
        self._ranger('residentiel', {'etude_horaire': {
            'mois': [{'mois': rang + 1, 'consommation_kwh': kwh} for rang, kwh in enumerate(self.KWH_CONCEPTION)]}})
        contenu = 'kwh\n' + '\n'.join(['0.5'] * 8760)

        reponse = self._proposer({'source': 'csv', 'csv': {'contenu': contenu}})

        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        self.assertEqual(reponse.data['courbe24'], [0.5] * 24)
        self.assertEqual(reponse.data['consumption']['source']['origine'], 'csv')
        self.lead.refresh_from_db()
        self.assertEqual((self.lead.facture_hiver, self.lead.facture_ete), (Decimal('650'), Decimal('900')))

    def test_appareils_et_climatisation(self):
        reponse = self._proposer({
            'source': 'appareils', 'appareils': APPAREILS,
            'charges': {'climatisation': {
                'btu': 12000, 'eer': 3.2,
                'heures_fonctionnement': [13, 14, 15, 16]}}})

        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        courbe = reponse.data['courbe24']
        # 3,2 kWh/j d'appareils + 12000/3.2/1000 × 4 h = 15 kWh de clim.
        self.assertAlmostEqual(sum(courbe), 3.2 + 15.0, delta=0.05)
        self.assertGreater(courbe[14], courbe[3])
        self.assertEqual(reponse.data['consumption']['methode'], 'appareils')

    def test_ramadan_decale_la_courbe(self):
        sans = self._proposer({'source': 'appareils', 'appareils': APPAREILS})
        avec = self._proposer({'source': 'appareils', 'appareils': APPAREILS,
                               'ramadan': {'actif': True,
                                           'jour': '2026-03-01'}})

        self.assertEqual(avec.status_code, 200, avec.content[:300])
        self.assertNotEqual(avec.data['courbe24'], sans.data['courbe24'])
        self.assertAlmostEqual(sum(avec.data['courbe24']),
                               sum(sans.data['courbe24']), delta=0.01)
        self.assertEqual(avec.data['consumption']['methode'], 'courbe')

    def test_csv_illisible_409_nomme(self):
        # ERR-ENF11-FUZZ-CALEPINAGE (w4) : le CONTENU du CSV est un fait que le
        # schéma publié ne peut pas dire -> 409 (la FORME du corps reste 400).
        reponse = self._proposer({'source': 'csv', 'csv': {
            'contenu': 'horodatage;kwh\n2026-01-01T00:00:00+01:00;0.12\n',
            'colonne': 'kwh_x'}})

        self.assertEqual(reponse.status_code, 409, reponse.content[:300])
        self.assertTrue(any(cle.startswith('csv.') for cle in reponse.data),
                        reponse.data)

    def test_forme_du_corps_400_avant_le_contenu(self):
        """La source, la classe, le TYPE des sous-documents et la présence de
        celui de la source choisie : un 400 qui nomme le champ."""
        for corps, champ in (
                ({}, 'source'), ({'source': 'xml'}, 'source'),
                ({'source': 'lead', 'classe': 'luxe'}, 'classe'),
                ({'source': 'factures'}, 'factures'),
                ({'source': 'factures', 'factures': 5}, 'factures'),
                ({'source': 'appareils'}, 'appareils'),
                ({'source': 'appareils', 'appareils': 0}, 'appareils'),
                ({'source': 'appareils', 'appareils': [1]}, 'appareils'),
                ({'source': 'appareils', 'appareils': [], 'charges': []},
                 'charges'),
                ({'source': 'csv'}, 'csv'),
                ({'source': 'lead', 'ramadan': 'oui'}, 'ramadan')):
            reponse = self._proposer(corps)
            self.assertEqual(reponse.status_code, 400, (corps, reponse.data))
            self.assertIn(champ, reponse.data)

    def test_contenu_refuse_409_nomme_et_jamais_500(self):
        for corps, champ in (
                ({'source': 'appareils', 'appareils': APPAREILS,
                  'charges': {'frigo': {}}}, 'charges.frigo'),
                ({'source': 'appareils', 'appareils': APPAREILS,
                  'charges': {'climatisation': 5}}, 'charges.climatisation'),
                ({'source': 'appareils', 'appareils': APPAREILS,
                  'charges': {'climatisation': {'zzz': 1}}},
                 'charges.climatisation.zzz'),
                ({'source': 'appareils', 'appareils': [{}]}, 'appareils'),
                ({'source': 'csv', 'csv': {}}, 'csv')):
            reponse = self._proposer(corps)
            self.assertEqual(reponse.status_code, 409, (corps, reponse.data))
            self.assertTrue(any(cle.startswith(champ) for cle in reponse.data),
                            (corps, reponse.data))

    def test_facture_non_finie_409_et_lead_absent_404(self):
        refus = self._proposer({'source': 'factures',
                                'factures': {'classe': 'residentiel'}})
        self.assertEqual(refus.status_code, 409)
        self.assertIn('factures.hiver_mad', refus.data)

        sans_lead = Calepinage.objects.create(
            company=self.company, client_id=self.client_a.pk,
            titre='Sans lead')
        reponse = self.api.post(
            f'{BASE}{sans_lead.pk}/consommation/proposer/',
            {'source': 'lead'}, format='json')
        self.assertEqual(reponse.status_code, 409)

    def test_profil_depuis_import_cree_un_profil_societe(self):
        lignes = ['horodatage;kwh'] + [
            f'2025-01-01T00:00:00+00:00;{0.5 + (heure % 24) / 48:.3f}'
            for heure in range(8760)]
        apercu = apercu_courbe_csv('\n'.join(lignes), colonne='kwh')

        reponse = self.api.put(URL_PROFILS, {'depuis_import': {
            'apercu': apercu, 'cle': 'releve_maison', 'libelle': 'Relevé',
            'famille': 'residentiel', 'origine': 'Relevé SRM 2025'}},
            format='json')

        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        lecture = self.api.get(URL_PROFILS)
        cles = [profil.get('cle') for profil in lecture.data['profils']]
        self.assertIn('releve_maison', cles)


class FactureDuLeadDansLaSimulationTest(_Base):
    """ACAL1608 (décision du 15/12/2026, « Partout ») — sans consommation saisie dans l'atelier,
    la SIMULATION (``construire_contexte``, l'appelant de production) prend la courbe que la carte
    propose pour la facture du lead : même conversion, barème société, jamais un second barème.
    Une saisie l'emporte ; un lead sans facture garde l'omission d'avant ; la supposition est dite
    dans ``suppose[]`` avec le champ de la fiche du lead."""

    def setUp(self):
        super().setUp()
        reglages = TariffSettings.get(company=self.company)
        reglages.residential_tiers = [{'max_kwh': None, 'prix_kwh_ttc': '2.00'}]
        reglages.redevance_compteur_mad_mois = Decimal('39.94')
        reglages.save()

    def _declaration(self):
        from apps.calepinage.services.simulation import construire_contexte

        from .test_calx5_simulation import MATERIEL, REGLAGES

        self.calepinage.refresh_from_db()
        contexte, _meta = construire_contexte(self.calepinage, materiel=MATERIEL, reglages=REGLAGES)
        return contexte['consommation']

    def test_rien_saisi_la_simulation_prend_la_courbe_de_la_carte(self):
        from .test_calx189_courbe_charge import serie_de_test

        carte = self._proposer({'source': 'lead'})
        self.assertEqual(carte.status_code, 200, carte.content[:300])
        declaration = self._declaration()

        self.assertIn('facture_lead', declaration)  # rouge sur la tête : jamais posée
        self.assertEqual(declaration['facture_lead']['courbe24'], carte.data['courbe24'])
        self.assertEqual(declaration['facture_lead']['saisons'], carte.data['saisons'])
        bloc = construire_courbe_charge(serie_de_test(), consommation=declaration)['consommation']
        self.assertIsNotNone(bloc)
        self.assertEqual(bloc['courbe_origine'], 'facture_lead')
        self.assertTrue(any('facture du lead' in texte for texte in bloc['avertissements']))

    def test_la_supposition_nomme_le_champ_de_la_fiche(self):
        from apps.calepinage.services.suppositions import supposition_conso_du_lead

        suppose = supposition_conso_du_lead(
            {'courbe_origine': 'facture_lead', 'total_base_kwh': 4380.0}, self.calepinage)
        self.assertEqual([s['code'] for s in suppose], ['consommation_facture_lead'])
        self.assertEqual(suppose[0]['champ'], "fiche du lead : facture d'hiver et facture d'été")
        self.assertEqual(suppose[0]['valeur'], 4380.0)
        # Critique O (A3) — la facture se renseigne sur la fiche du lead : la cible servie y mène.
        self.assertEqual(suppose[0]['cible'], {'lead': self.calepinage.lead_id, 'champ': 'facture'})
        self.assertEqual(supposition_conso_du_lead({'courbe_origine': 'layout'}, self.calepinage), [])
        self.assertEqual(supposition_conso_du_lead(None, self.calepinage), [])

    def test_une_saisie_de_l_atelier_l_emporte(self):
        from .test_calx189_courbe_charge import layout_de_test, serie_de_test

        layout = copy.deepcopy(LAYOUT)
        layout['consumption'] = dict(layout_de_test(1.0)['consumption'], methode='courbe',
                                     source={'origine': 'saisie'})
        self.calepinage.roof_layout = layout
        self.calepinage.save()
        bloc = construire_courbe_charge(serie_de_test(), consommation=self._declaration())['consommation']
        self.assertEqual(bloc['courbe_origine'], 'layout')

    def test_acal1608_conception_sans_saisie_dit_la_facture_du_lead(self):
        """ACAL1608 (rejeu R101) — lead à facture d'hiver = facture d'été, rien saisi dans l'atelier,
        conception rangée : la simulation lit la consommation de la conception
        (``document_avec_conso_de_la_conception``). La provenance publiée est la facture du lead
        (par la conception), jamais « courbe saisie dans l'atelier » ; les chiffres ne bougent pas.
        Une vraie saisie garde « layout » et sa phrase « saisies dans l'atelier »."""
        from apps.calepinage.services.rapport.consommation import _origine
        from apps.calepinage.services.suppositions import supposition_conso_du_lead

        from .test_calx189_courbe_charge import layout_de_test, serie_de_test

        self.lead.facture_hiver = self.lead.facture_ete = Decimal('650')
        self.lead.ete_differente = False
        self.lead.save()
        ProposerTest._ranger(self, 'residentiel', {'etude_horaire': {'mois': [
            {'mois': rang + 1, 'consommation_kwh': kwh} for rang, kwh in enumerate(ProposerTest.KWH_CONCEPTION)]}})
        declaration = self._declaration()
        self.assertEqual(declaration['source']['origine'], 'conception')  # le chemin du rejeu
        bloc = construire_courbe_charge(serie_de_test(), consommation=declaration)['consommation']

        self.assertEqual(bloc['courbe_origine'], 'facture_lead')  # rouge sur la tête : « layout »
        avis = ' '.join(bloc['avertissements'])
        self.assertIn('conception du lead', avis)
        self.assertNotIn("saisies dans l'atelier", avis)
        self.assertEqual(_origine(bloc, 'fr'), 'profil de la facture')
        self.assertEqual([s['code'] for s in supposition_conso_du_lead(bloc, self.calepinage)],
                         ['consommation_facture_lead'])
        # Les chiffres ne bougent pas : la même courbe, lue comme avant sans la provenance.
        sans_provenance = {cle: valeur for cle, valeur in declaration.items() if cle != 'source'}
        sans_provenance['layout'] = dict(declaration['layout'], consumption={
            cle: valeur for cle, valeur in declaration['layout']['consumption'].items() if cle != 'source'})
        avant = construire_courbe_charge(serie_de_test(), consommation=sans_provenance)['consommation']
        self.assertEqual(avant['courbe_origine'], 'layout')
        for cle in ('total_kwh', 'total_base_kwh', 'profil_mensuel'):
            self.assertEqual(bloc[cle], avant[cle], cle)

        # Une vraie saisie (courbe retouchée) : la conception n'est pas lue, le libellé reste.
        layout = copy.deepcopy(LAYOUT)
        layout['consumption'] = dict(layout_de_test(1.0)['consumption'], methode='courbe',
                                     source={'origine': 'saisie'})
        self.calepinage.roof_layout = layout
        self.calepinage.save()
        saisie = construire_courbe_charge(serie_de_test(), consommation=self._declaration())['consommation']
        self.assertEqual(saisie['courbe_origine'], 'layout')
        self.assertIn("saisies dans l'atelier", ' '.join(saisie['avertissements']))
        self.assertEqual(supposition_conso_du_lead(saisie, self.calepinage), [])

    def test_les_kwh_declares_passent_avant_la_facture(self):
        """Critique M, B3 — CAD166 : les kWh mensuels DÉCLARÉS sur la fiche
        (``conso_mensuelle_kwh``) passent AVANT la facture, comme dans le devis (même règle :
        ``profil_depuis_factures``, priorité « 1 bis ») ; la supposition nomme ce champ."""
        from apps.calepinage.services.consommation import CHAMP_KWH_DECLARE
        from apps.calepinage.services.suppositions import supposition_conso_du_lead

        self.lead.conso_mensuelle_kwh = Decimal('500')
        self.lead.save()
        carte = self._proposer({'source': 'lead'})
        self.assertEqual(carte.status_code, 200, carte.content[:300])
        self.assertEqual(carte.data['kwh_annuel'], 6000.0)  # rouge : la facture 650/900 convertie
        self.assertEqual(carte.data['saisons'], {})  # douze mois égaux : aucune saison mesurée
        declaration = self._declaration()
        self.assertEqual(declaration['facture_lead']['courbe24'], carte.data['courbe24'])
        self.assertAlmostEqual(sum(declaration['facture_lead']['courbe24']) * 365, 6000.0, delta=1.0)
        suppose = supposition_conso_du_lead(
            {'courbe_origine': 'facture_lead', 'total_base_kwh': 6000.0}, self.calepinage)
        self.assertEqual(suppose[0]['champ'], CHAMP_KWH_DECLARE)

    def test_les_kwh_declares_sont_dits_par_la_simulation_et_la_supposition(self):
        """Relecture « reprises-o », B3 — les kWh DÉCLARÉS servent : la simulation (constructeur du
        contexte puis cascade) et la supposition disent « consommation déclarée sur la fiche du
        lead », jamais « facture du lead »."""
        from apps.calepinage.services.suppositions import supposition_conso_du_lead

        from .test_calx189_courbe_charge import serie_de_test

        self.lead.conso_mensuelle_kwh = Decimal('500')
        self.lead.save()
        declaration = self._declaration()
        self.assertIs(declaration['facture_lead']['kwh_declares'], True)
        bloc = construire_courbe_charge(serie_de_test(), consommation=declaration)['consommation']
        self.assertEqual(bloc['courbe_origine'], 'facture_lead')
        self.assertTrue(any('consommation déclarée sur la fiche du lead' in t for t in bloc['avertissements']))
        self.assertFalse(any('facture du lead' in t for t in bloc['avertissements']))
        suppose = supposition_conso_du_lead(
            {'courbe_origine': 'facture_lead', 'total_base_kwh': 6000.0}, self.calepinage)
        self.assertIn('consommation déclarée sur la fiche du lead', suppose[0]['libelle'])
        self.assertNotIn('facture', suppose[0]['libelle'])

        # Relecture lot 25 B1 — le PDF (« Origine de la courbe ») dit la phrase de l'écran, en
        # toute langue (``ar`` servi en français) ; la facture proposée garde son libellé.
        from apps.calepinage.services.rapport.consommation import _origine, _totaux

        for langue, attendu in (('fr', 'consommation déclarée sur la fiche du lead'),
                                ('en', 'consumption declared on the lead record'),
                                ('ar', 'consommation déclarée sur la fiche du lead')):
            with self.subTest(langue=langue):
                self.assertEqual(_origine(bloc, langue), attendu)
        tableau = _totaux(bloc, 'fr')
        self.assertIn('consommation déclarée sur la fiche du lead', tableau)
        self.assertNotIn('profil de la facture', tableau)
        facture = dict(bloc, avertissements=[t for t in bloc['avertissements']
                                             if 'consommation déclarée sur la fiche du lead' not in t])
        self.assertEqual(_origine(facture, 'fr'), 'profil de la facture')

    def _empreinte(self):
        from apps.calepinage.services.simulation import construire_contexte

        from .test_calx5_simulation import MATERIEL, REGLAGES

        self.calepinage.refresh_from_db()
        contexte, _meta = construire_contexte(self.calepinage, materiel=MATERIEL, reglages=REGLAGES)
        return contexte['hash_entree']

    def test_la_fiche_du_lead_perime_la_simulation_qui_la_lit(self):
        """Critique M, B2 — la simulation lit la facture du lead (rien n'est saisi) : changer la
        facture, ou les kWh déclarés, sur la fiche périme son empreinte."""
        avant = self._empreinte()
        self.lead.facture_hiver = Decimal('800')
        self.lead.save()
        apres_facture = self._empreinte()
        self.assertNotEqual(apres_facture, avant)  # rouge : la fiche n'entrait pas dans l'empreinte
        self.lead.conso_mensuelle_kwh = Decimal('500')
        self.lead.save()
        self.assertNotEqual(self._empreinte(), apres_facture)

    def test_une_conso_saisie_n_est_pas_perimee_par_la_fiche(self):
        """Critique M, B2 — une consommation SAISIE dans l'atelier ne lit pas la fiche : changer la
        facture du lead ne périme pas sa simulation."""
        from .test_calx189_courbe_charge import layout_de_test

        layout = copy.deepcopy(LAYOUT)
        layout['consumption'] = dict(layout_de_test(1.0)['consumption'], methode='courbe',
                                     source={'origine': 'saisie'})
        self.calepinage.roof_layout = layout
        self.calepinage.save()
        avant = self._empreinte()
        self.lead.facture_hiver = Decimal('800')
        self.lead.conso_mensuelle_kwh = Decimal('500')
        self.lead.save()
        self.assertEqual(self._empreinte(), avant)

    def test_une_saisie_sans_courbe_suit_la_fiche_que_la_cascade_lit(self):
        """Relecture « reprises-o », B2 — une consommation IMPOSÉE (méthode « appareils ») sans
        aucune courbe : la cascade descend à la facture du lead, l'empreinte la suit donc ;
        changer la facture périme la simulation. Une saisie AVEC courbe ne bouge pas (test d'à
        côté)."""
        from .test_calx189_courbe_charge import serie_de_test

        layout = copy.deepcopy(LAYOUT)
        layout['consumption'] = {'methode': 'appareils', 'source': {'origine': 'atelier'}}
        self.calepinage.roof_layout = layout
        self.calepinage.save()
        bloc = construire_courbe_charge(serie_de_test(), consommation=self._declaration())['consommation']
        self.assertEqual(bloc['courbe_origine'], 'facture_lead')
        avant = self._empreinte()
        self.lead.facture_hiver = Decimal('800')
        self.lead.save()
        self.assertNotEqual(self._empreinte(), avant)  # rouge : la facture ne périmait rien

    def test_lead_sans_facture_comportement_d_avant(self):
        self.lead.facture_hiver = None
        self.lead.facture_ete = None
        self.lead.save()
        self.assertNotIn('facture_lead', self._declaration())

    def _simuler_et_relire(self):
        """La simulation de production (``simuler_calepinage`` : matériel et réglages résolus
        par la société, ici rendus par le cas d'essai ; météo rejouée ; résultat ÉCRIT), puis le
        résultat SERVI relu deux fois (``GET resultat/``, « rouvrir »)."""
        from unittest import mock

        from apps.calepinage.services.simulation import simuler_calepinage

        from .test_calx5_simulation import MATERIEL, REGLAGES, _ClientRejoue

        # Le fuseau SAISI du site (réglages d'imagerie) : sans lui, aucun croisement horaire.
        reglages = dict(REGLAGES, imagerie={'fuseau': 'Africa/Casablanca'})
        url = f'{BASE}{self.calepinage.pk}/resultat/'
        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel',
                        return_value=MATERIEL), \
                mock.patch('apps.calepinage.services.electrique.parametres_societe',
                           return_value=reglages):
            simuler_calepinage(self.calepinage, client=_ClientRejoue(), forcer=True)
            lectures = [self.api.get(url) for _ in range(2)]
        for lecture in lectures:
            self.assertEqual(lecture.status_code, 200, lecture.content[:300])
        self.assertEqual(lectures[0].data, lectures[1].data)
        return lectures[0].data

    def test_acal1608_lead_a_900_rien_saisi_simulation_servie_publie_l_autoconsommation(self):
        """ACAL1608 (D-ACAL-259) — lead résidentiel à 900 MAD/mois (été identique), rien saisi :
        la simulation de PRODUCTION écrit puis SERT une consommation d'origine « facture_lead »
        bâtie sur la courbe de la carte, une autoconsommation publiée, la supposition dite ; le
        document n'est pas réécrit. Un lead agricole garde l'omission, motivée."""
        self.lead.facture_hiver = Decimal('900')
        self.lead.facture_ete = None
        self.lead.ete_differente = False
        self.lead.save()
        carte = self._proposer({'source': 'lead'})
        self.assertEqual(carte.status_code, 200, carte.content[:300])
        document = copy.deepcopy(self.calepinage.roof_layout)
        self.assertNotIn('consumption', document)

        servi = self._simuler_et_relire()
        self.assertFalse(servi['simulation_perimee'], servi['motif'])
        conso = servi['consommation']
        self.assertIsNotNone(conso, servi['avertissements'])
        self.assertEqual(conso['courbe_origine'], 'facture_lead')
        self.assertTrue(any('facture du lead' in avis for avis in conso['avertissements']))
        # La série du site rejouée porte deux jours de janvier : deux fois la journée de la carte,
        # à son facteur d'hiver (même conversion, jamais un second barème).
        attendu = 2 * sum(carte.data['courbe24']) * (carte.data['saisons'] or {}).get('hiver', 1.0)
        self.assertAlmostEqual(conso['total_base_kwh'], attendu, delta=0.02)
        auto = servi['autoconsommation']
        self.assertEqual(auto['motif_absence'], '')
        self.assertIsNotNone(auto['taux_autoconsommation'])
        self.assertAlmostEqual(auto['energie']['consommation_kwh'], conso['total_kwh'], delta=0.05)
        self.assertIn('consommation_facture_lead', [s['code'] for s in servi['suppose']])
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.roof_layout, document)  # le document n'est pas réécrit

        self.lead.type_installation = 'agricole'
        self.lead.save()
        refus = self._simuler_et_relire()
        self.assertIsNone(refus['consommation'])
        self.assertIsNone(refus['autoconsommation']['taux_autoconsommation'])
        self.assertTrue(refus['autoconsommation']['motif_absence'])
        self.assertTrue(any('pas résidentiel' in avis for avis in refus['avertissements']))

    def test_acal1608_marche_non_renseigne_suit_l_etape_panneaux(self):
        """ACAL1608 (R100) — un lead dont le marché n'est PAS renseigné (``type_installation``
        vide : le cas d'un lead créé sans ce champ) à 900 MAD/mois, rien saisi. L'étape Panneaux
        le lit « Factures du lead » (``ventes.conception.entrees.marche_du_lead`` : vide ⇒
        résidentiel, comme le devis) ; la simulation lit la MÊME règle et publie
        l'autoconsommation sur la facture du lead — elle omettait en silence (classe introuvable)."""
        self.lead.type_installation = None
        self.lead.facture_hiver = Decimal('900')
        self.lead.facture_ete = None
        self.lead.ete_differente = False
        self.lead.save()
        carte = self._proposer({'source': 'lead', 'classe': 'residentiel'})
        self.assertEqual(carte.status_code, 200, carte.content[:300])
        self.assertEqual(self._declaration()['facture_lead']['classe'], 'residentiel')

        servi = self._simuler_et_relire()
        self.assertFalse(servi['simulation_perimee'], servi['motif'])
        conso = servi['consommation']
        self.assertIsNotNone(conso, servi['avertissements'])  # rouge : « Aucune courbe horaire »
        self.assertEqual(conso['courbe_origine'], 'facture_lead')
        attendu = 2 * sum(carte.data['courbe24']) * (carte.data['saisons'] or {}).get('hiver', 1.0)
        self.assertAlmostEqual(conso['total_base_kwh'], attendu, delta=0.02)
        self.assertIsNotNone(servi['autoconsommation']['taux_autoconsommation'])


class LaCascadeAtteintLaFactureTest(SimpleTestCase):
    """Relecture « reprises-o », B2 — la présence des sources qui précèdent la facture du lead
    suit la cascade elle-même : même ordre, et chaque saisie lisible l'arrête."""

    def test_les_presences_suivent_l_ordre_de_la_cascade(self):
        from apps.calepinage.services import courbe_charge

        self.assertEqual([o for o, _ in courbe_charge._PRESENCES_AVANT_LA_FACTURE],
                         [o for o, _ in courbe_charge._SOURCES_DE_BASE][:-1])
        self.assertEqual(courbe_charge._SOURCES_DE_BASE[-1][0], 'facture_lead')

    def test_chaque_saisie_arrete_la_cascade_avant_la_facture(self):
        from apps.calepinage.services.courbe_charge import la_cascade_atteint_la_facture_du_lead as atteint

        vide = {'layout': {'consumption': {'methode': 'appareils'}}}
        self.assertTrue(atteint(vide))
        self.assertTrue(atteint({'layout': {'consumption': {'courbe24': [0.0] * 24}}}))
        for saisie in ({'layout': {'consumption': {'courbe24': [1.0] * 24}}},
                       {'import_intervalle': {'valeurs': [1.0]}},
                       {'profil_mensuel': [{'mois': 1, 'kwh': 300}]},
                       {'annuel_kwh': 4000},
                       {'layout': {'consumption': {'courbe24': [1.0] * 3}}}):
            self.assertFalse(atteint(dict(vide, **saisie)), saisie)


class FactureDuLeadSansChiffreTest(SimpleTestCase):
    """CALX390 (budget de ``resultat/``) — ACAL1608 fait lire la facture d'un lead au marché non
    renseigné : sans kWh déclaré ni facture sur sa fiche, la proposition est nulle quel que soit
    le barème, qui n'est alors pas relu (l'empreinte l'a déjà lu pour la grille horaire)."""

    def _proposer(self, **fiche):
        import types
        from unittest import mock

        from apps.calepinage.services import consommation as service

        lead = types.SimpleNamespace(**dict({'type_installation': None, 'conso_mensuelle_kwh': None,
                                             'facture_hiver': None, 'facture_ete': None,
                                             'ete_differente': False}, **fiche))
        calepinage = types.SimpleNamespace(lead_id=1, company=object())
        with mock.patch.object(service, '_lire_lead', return_value=lead), \
                mock.patch.object(service, '_consommation_de_la_conception', return_value=None), \
                mock.patch.object(service, '_lire_reglages_tarif', return_value=None) as bareme, \
                mock.patch('apps.ventes.selectors_calepinage.conso_kwh_du_lead',
                           return_value=(None, 'aucune', {})) as declares:
            proposition = service.proposition_facture_du_lead(calepinage)
        return proposition, bareme.call_count + declares.call_count

    def test_sans_chiffre_le_bareme_n_est_pas_lu(self):
        self.assertEqual(self._proposer(), (None, 0))
        self.assertEqual(self._proposer(facture_hiver='', conso_mensuelle_kwh=''), (None, 0))

    def test_une_facture_garde_la_lecture_du_bareme(self):
        proposition, lectures = self._proposer(facture_hiver=Decimal('900'))
        self.assertIsNone(proposition)  # barème absent (None) : aucun kWh converti
        self.assertEqual(lectures, 2)  # kWh déclarés (ventes) puis conversion des factures


class ProfilsTypesPutEnBaseTest(BaseApiCalepinage):
    """ERR-ENF11-FUZZ-CALEPINAGE (w4) — ``PUT parametres/profils-types/`` :
    FORME fautive 400 (chemin ``profils[<rang>].<champ>``), état 409 (clé en
    double, journée entièrement nulle), écriture 200 (la CI est la gate)."""

    JOURNEE = [1.0] * 12 + [2.0] * 12

    def _ligne(self, **surcharges):
        ligne = {'cle': 'maison-1', 'courbe': {'annuel': self.JOURNEE},
                 'provenance': 'Relevé de 12 factures, 2025.'}
        ligne.update(surcharges)
        return ligne

    def test_forme_fautive_400_nomme_la_ligne(self):
        reponse = self.api.put(
            URL_PROFILS, {'profils': [self._ligne(), self._ligne(
                cle='autre', provenance='  ')]}, format='json')
        self.assertEqual(reponse.status_code, 400, reponse.data)
        self.assertIn('profils[1].provenance', reponse.data)
        reponse = self.api.put(URL_PROFILS, {'profils': 'x'}, format='json')
        self.assertEqual(reponse.status_code, 400, reponse.data)
        self.assertIn('profils', reponse.data)

    def test_etat_409_cle_en_double_et_journee_nulle(self):
        doublon = self.api.put(
            URL_PROFILS, {'profils': [self._ligne(),
                                      self._ligne(cle='MAISON-1')]},
            format='json')
        self.assertEqual(doublon.status_code, 409, doublon.data)
        self.assertIn('maison-1', doublon.data)
        nulle = self.api.put(
            URL_PROFILS, {'profils': [self._ligne(
                courbe={'annuel': [0] * 24})]}, format='json')
        self.assertEqual(nulle.status_code, 409, nulle.data)
        self.assertIn('maison-1.courbe', nulle.data)

    def test_ecriture_200_remplace_les_profils_de_la_societe(self):
        reponse = self.api.put(
            URL_PROFILS, {'profils': [self._ligne(famille='commercial')]},
            format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        cles = [p['cle'] for p in reponse.data['profils']
                if p['source'] == 'societe']
        self.assertEqual(cles, ['maison-1'])


class CorpsProposerPublieTest(SimpleTestCase):
    """ERR-ENF11-FUZZ-CALEPINAGE (w4) — le corps de ``consommation/proposer`` :
    UN prédicat, publié ET appliqué, sans base."""

    @staticmethod
    def _valider(corps):
        from apps.calepinage.serializers_conso import (
            ConsommationProposerCorpsSerializer,
        )

        champs = ConsommationProposerCorpsSerializer(data=corps)
        return champs.is_valid(), dict(champs.errors)

    def test_formes_valides(self):
        for corps in ({'source': 'lead'}, {'source': 'lead', 'classe':
                                           'domestique', 'ramadan': {}},
                      {'source': 'factures', 'factures': {},
                       'classe': 'agricole'},
                      {'source': 'appareils', 'appareils': []},
                      {'source': 'appareils', 'appareils': APPAREILS,
                       'charges': {'pac': {}}},
                      {'source': 'csv', 'csv': {'contenu': ''}}):
            self.assertTrue(self._valider(corps)[0], corps)

    def test_formes_fautives_nomment_le_champ(self):
        for corps, champ in (
                (None, 'non_field_errors'), ([], 'non_field_errors'),
                ({}, 'source'), ({'source': 5}, 'source'),
                ({'source': 'lead', 'classe': ''}, 'classe'),
                ({'source': 'lead', 'factures': []}, 'factures'),
                ({'source': 'lead', 'appareils': {}}, 'appareils'),
                ({'source': 'lead', 'appareils': ['x']}, 'appareils'),
                ({'source': 'lead', 'csv': None}, 'csv'),
                ({'source': 'factures'}, 'factures'),
                ({'source': 'appareils'}, 'appareils'),
                ({'source': 'csv'}, 'csv')):
            valide, erreurs = self._valider(corps)
            self.assertFalse(valide, corps)
            self.assertIn(champ, erreurs)

    def test_le_corps_ne_se_donne_qu_en_json(self):
        # CI #1001 : en multipart / urlencoded un sous-document (objet, liste)
        # ne se transporte pas (liste vide = aucune part) — le schéma publié
        # ne déclare donc QUE ``application/json``.
        from rest_framework.parsers import JSONParser

        from apps.calepinage.views.consommation import proposer_consommation

        self.assertEqual(proposer_consommation.kwargs['parser_classes'],
                         [JSONParser])

    def test_classes_saisissables_et_schema_oneof(self):
        from apps.calepinage.serializers_conso import classes_tarifaires
        from apps.parametres.tariff import CLASSES_INVERSION

        self.assertEqual(set(classes_tarifaires()),
                         {*CLASSES_INVERSION, 'domestique'})
        from apps.calepinage.services.consommation import SOURCES_PROPOSITION
        from apps.calepinage.serializers_conso import SOURCES_CONSOMMATION

        self.assertEqual(SOURCES_CONSOMMATION, SOURCES_PROPOSITION)


class FormeDuMoteurAuNiveau14Test(SimpleTestCase):
    """Relecture du lot 4, m2 — la forme 24 h du moteur résidentiel (``conception/moteur.py::
    forme_horaire_24`` : douze jours types de ``etude_horaire.jours_types_annee`` pondérés par
    leurs jours) n'est PAS la silhouette d'occupation (``courbes_journalieres.
    silhouette_occupation``) que le calepinage prenait avant : la lire déplace la courbe, donc
    l'autoconsommation et la couverture du calepinage. Elle n'est lue qu'au niveau 15."""

    def test_la_forme_du_moteur_differe_de_la_silhouette_pour_un_lead_present_sans_equipement(self):
        from apps.ventes import courbes_journalieres as cj
        from apps.ventes.etude_horaire import jours_types_annee

        jours, _avis, _sources = jours_types_annee(kwc=4.0, conso_kwh_mensuelles=[597.0] * 12,
                                                   ville='Casablanca', occupation=cj.OCCUPATION_PRESENCE)
        self.assertEqual(len(jours or []), 12)
        total = [sum(jour['conso_24h'][heure] * jour['jours'] for jour in jours) for heure in range(24)]
        forme = [valeur / sum(total) for valeur in total]
        silhouette = cj.silhouette_occupation(cj.OCCUPATION_PRESENCE)
        self.assertGreater(max(abs(a - b) for a, b in zip(forme, silhouette)), 1e-3)


class ConsoDeLaConceptionDansLaSimulationTest(SimpleTestCase):
    """T4-X5-002 — lead à deux factures (hiver 1 200 / été 700 MAD, « été différent ») : la
    simulation de son calepinage lisait la courbe PLATE que l'atelier estime depuis la facture
    moyenne (597 kWh en janvier comme en juillet). Elle lit maintenant la consommation de la
    conception : ses kWh et leur répartition sur les douze mois, une saisie imposée gardée."""

    KWH = [760.0, 700.0, 700.0, 600.0, 520.0, 450.0, 430.0, 430.0, 450.0, 560.0, 680.0, 748.0]
    ESTIMEE = {'courbe24': [0.8] * 24, 'methode': 'facture', 'source': {'origine': 'atelier', 'saisi_le': 'x'}}

    def _document(self, conso, lu=None):
        import types
        from unittest import mock

        from apps.calepinage.services import consommation as service

        lu = lu if lu is not None else (self.KWH, [1 / 24.0] * 24, 'residentiel', 4)
        calepinage = types.SimpleNamespace(lead_id=3, company=object())
        with mock.patch.object(service, '_consommation_de_la_conception', return_value=lu), \
                mock.patch.object(service, '_lire_lead', return_value=types.SimpleNamespace()):
            return service.document_avec_conso_de_la_conception(calepinage, {'consumption': conso, 'zones': []})

    def test_la_simulation_suit_les_douze_mois_de_la_conception(self):
        from apps.calepinage.services.consommation import JOURS_DU_MOIS
        from apps.calepinage.services.courbe_charge import _repeter_courbe24

        document = self._document(dict(self.ESTIMEE))
        conso = document['consumption']
        self.assertEqual(conso['source'], {'origine': 'conception', 'version': 4,  # R27-5 : + ce qui est lu
                                           'empreinte': conso['source'].get('empreinte') or 'absente'})
        self.assertEqual(len(conso['source']['empreinte']), 64)
        points = [{'mois': mois, 'heure': heure} for mois in (1, 7) for heure in range(24)]
        courbe = _repeter_courbe24(points, conso['courbe24'], conso['saisons'], 'test', 'test', [])
        janvier, juillet = sum(courbe[:24]) * JOURS_DU_MOIS[0], sum(courbe[24:]) * JOURS_DU_MOIS[6]
        self.assertAlmostEqual(janvier, self.KWH[0], delta=1.0)  # mutant « courbe plate » : 597 / 597
        self.assertAlmostEqual(juillet, self.KWH[6], delta=1.0)

    def test_une_saisie_imposee_ou_sans_conception_reste(self):
        for conso in (dict(self.ESTIMEE, methode='courbe'), dict(self.ESTIMEE, appareils=[{'kind': 'tv'}]),
                      dict(self.ESTIMEE, source={'origine': 'csv'})):
            self.assertIs(self._document(conso)['consumption'], conso)
        import types
        from unittest import mock

        from apps.calepinage.services import consommation as service
        with mock.patch.object(service, '_consommation_de_la_conception', return_value=None):
            document = {'consumption': dict(self.ESTIMEE)}
            self.assertIs(service.document_avec_conso_de_la_conception(
                types.SimpleNamespace(lead_id=3, company=object()), document), document)

    def test_calepinage_de_lead_sans_toit_dessine_rend_le_document_nul(self):
        """Bascule 15 — la pose réelle simule un calepinage de lead créé sans toit
        (``roof_layout`` nul) : le document nul reste nul, jamais ``TypeError`` (mutant
        « dict(document, …) sans garde » : 'NoneType' object is not iterable)."""
        import types
        from unittest import mock

        from apps.calepinage.services import consommation as service
        lu = (list(self.KWH), None, 'residentiel', 4)
        with mock.patch.object(service, '_consommation_de_la_conception', return_value=lu), \
                mock.patch.object(service, '_lire_lead', return_value=types.SimpleNamespace()):
            self.assertIsNone(service.document_avec_conso_de_la_conception(
                types.SimpleNamespace(lead_id=3, company=object()), None))


class SaisonsLuesParLaSimulationTest(SimpleTestCase):
    """``consumption.saisons`` module la courbe de charge de la simulation."""

    def _serie(self):
        points = [{'annee': 2021, 'mois': mois, 'jour': 15, 'heure': heure,
                   'p_ac_kw': 1.0}
                  for mois in (1, 7) for heure in range(24)]
        return {'points': points, 'pas_minutes': 60,
                'colonne_energie': 'p_ac_kw'}

    def _charge(self, saisons=None):
        consumption = {'courbe24': [0.5] * 24, 'methode': 'courbe',
                       'source': {'origine': 'essai'}}
        if saisons:
            consumption['saisons'] = saisons
        return construire_courbe_charge(
            self._serie(), consommation={'layout': {
                'consumption': consumption}})

    def test_saisons_lues_par_la_simulation(self):
        sans = self._charge()
        avec = self._charge({'ete': 1.5, 'hiver': 0.8})

        self.assertEqual(sans['courbe'][:24], sans['courbe'][24:])
        janvier, juillet = avec['courbe'][:24], avec['courbe'][24:]
        self.assertIn(7, MOIS_ETE)
        self.assertAlmostEqual(janvier[0], 0.5 * 0.8)
        self.assertAlmostEqual(juillet[0], 0.5 * 1.5)
        self.assertTrue(any('saisonnalité saisie' in texte
                            for texte in avec['avertissements']))
        # Lot 69 D3 : les facteurs s'écrivent à la française, avec espace après « × ».
        texte = next(t for t in avec['avertissements'] if 'saisonnalité saisie' in t)
        self.assertIn('été × 1,5', texte)
        self.assertIn('hiver × 0,8', texte)
        self.assertNotIn('.', texte.split('hiver')[1].rstrip('.'))


class FacturesMoisTest(SimpleTestCase):
    """ACAL836 — de 1 à 12 factures (MAD ou kWh), les mois vides estimés."""

    @staticmethod
    def proposer(mois, **corps):
        from types import SimpleNamespace

        from apps.calepinage.services.consommation import (
            proposer_consommation,
        )

        return proposer_consommation(
            SimpleNamespace(lead_id=None, roof_layout={}),
            dict({'source': 'factures', 'factures': {'mois': mois}}, **corps),
            company=None)

    def test_trois_factures_kwh_douze_mois_dont_neuf_estimes(self):
        rendu = self.proposer([{'mois': 1, 'kwh': 300},
                               {'mois': 7, 'kwh': 500},
                               {'mois': 10, 'kwh': 400}])
        mois = rendu['mois']
        self.assertEqual(len(mois), 12)
        self.assertEqual([m['source'] for m in mois].count('estime'), 9)
        self.assertEqual({m['mois'] for m in mois if m['source'] == 'facture'},
                         {1, 7, 10})
        attendu = {2: 333.3, 3: 366.7, 4: 400.0, 5: 433.3, 6: 466.7,
                   8: 466.7, 9: 433.3, 11: 366.7, 12: 333.3}
        for rang, kwh in attendu.items():
            self.assertEqual(mois[rang - 1]['kwh'], kwh, rang)
        self.assertIn('9 mois estimés', ' '.join(rendu['avertissements']))
        # des kWh seuls ne demandent pas de classe tarifaire.
        self.assertIsNotNone(rendu['consumption'])

    def test_un_seul_mois_est_recopie(self):
        rendu = self.proposer([{'mois': 4, 'kwh': 250}])
        self.assertEqual({m['kwh'] for m in rendu['mois']}, {250.0})
        self.assertEqual(rendu['kwh_annuel'], 3000.0)

    def test_un_mois_en_mad_non_convertible_laisse_consumption_nul(self):
        rendu = self.proposer([{'mois': 1, 'mad': 800}], classe='residentiel')
        self.assertIsNone(rendu['consumption'])
        self.assertTrue(rendu['avertissements'])

    def test_des_mad_sans_classe_sont_refuses_en_nommant_classe(self):
        from apps.calepinage.services.consommation import ProfilInvalide

        with self.assertRaises(ProfilInvalide) as capture:
            self.proposer([{'mois': 1, 'mad': 800}])
        self.assertEqual(capture.exception.champ, 'classe')

    def test_refus_nommes(self):
        from apps.calepinage.services.consommation import ProfilInvalide

        cas = (
            ([{'mois': 1, 'kwh': 300}, {'mois': 2, 'kwh': -5}],
             'factures.mois[1].kwh'),
            ([{'mois': 13, 'kwh': 300}], 'factures.mois[0].mois'),
            ([{'mois': 3, 'kwh': 1}, {'mois': 3, 'kwh': 2}],
             'factures.mois[1].mois'),
            ([{'mois': 3}], 'factures.mois[0].mad'),
            ([{'mois': 3, 'mad': 5, 'kwh': 5}], 'factures.mois[0].kwh'),
        )
        for mois, champ in cas:
            with self.subTest(champ=champ):
                with self.assertRaises(ProfilInvalide) as capture:
                    self.proposer(mois, classe='residentiel')
                self.assertEqual(capture.exception.champ, champ)

    def test_hiver_mad_reste_exige_sans_mois(self):
        from apps.calepinage.services.consommation import (
            ProfilInvalide, proposer_consommation,
        )
        from types import SimpleNamespace

        with self.assertRaises(ProfilInvalide) as capture:
            proposer_consommation(
                SimpleNamespace(lead_id=None, roof_layout={}),
                {'source': 'factures', 'factures': {}}, company=None)
        self.assertEqual(capture.exception.champ, 'factures.hiver_mad')

    def test_l_exemple_du_contrat_est_ce_que_le_service_rend(self):
        import json
        import pathlib

        contrat = json.loads(
            (pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
             / 'calepinage_consommation_proposee.json')
            .read_text(encoding='utf-8'))
        rendu = self.proposer(contrat['corps_factures_mois']['factures']
                              ['mois'])
        attendu = contrat['exemple_factures_mois']
        self.assertEqual(rendu['mois'], attendu['mois'])
        self.assertEqual(rendu['kwh_annuel'], attendu['kwh_annuel'])


class LireFactureTest(BaseApiCalepinage):
    """ACAL839 — ``consommation/lire-facture/`` : la lecture d'une photo de
    facture, en proposition ; l'OCR (serveur IA) est simulé, jamais appelé."""

    def setUp(self):
        super().setUp()
        import json
        import pathlib

        self.contrat = json.loads(
            (pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
             / 'calepinage_consommation_photo_facture.json')
            .read_text(encoding='utf-8'))
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Facture 839',
            roof_layout=copy.deepcopy(LAYOUT))
        self.url = f'{BASE}{self.calepinage.pk}/consommation/lire-facture/'

    def _photo(self, octets=b'photo', nom='facture.jpg'):
        from django.core.files.uploadedfile import SimpleUploadedFile

        return {'fichier': SimpleUploadedFile(nom, octets,
                                              content_type='image/jpeg')}

    def _poster(self, corps, api=None):
        return (api or self.api).post(self.url, corps, format='multipart')

    def test_ocr_coupe_get_faux_et_post_200_lignes_vides_sans_reseau(self):
        from unittest import mock

        with mock.patch('requests.post', side_effect=AssertionError('réseau')):
            lu = self.api.get(self.url)
            reponse = self._poster(self._photo())
        self.assertEqual(lu.status_code, 200)
        self.assertEqual(dict(lu.data), self.contrat['exemple_indisponible'])
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(dict(reponse.data),
                         self.contrat['exemple_indisponible'])

    def test_ocr_actif_simule_rend_une_ligne_sans_mois_et_n_ecrit_rien(self):
        from unittest import mock

        from django.test import override_settings

        reponse_ocr = mock.Mock(status_code=200)
        reponse_ocr.json.return_value = {
            'donnees_structurees': {'conso_kwh': 412}}
        with override_settings(CRM_CAPTURE_OCR_ENABLED=True), \
                mock.patch('apps.crm.intake_photo._service_token_for',
                           return_value='jeton'), \
                mock.patch('requests.post', return_value=reponse_ocr):
            lu = self.api.get(self.url)
            reponse = self._poster(self._photo())
        self.assertEqual(dict(lu.data), self.contrat['exemple_disponibilite'])
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(dict(reponse.data), self.contrat['exemple'])
        self.assertIsNone(reponse.data['lignes'][0]['mois'])
        self.calepinage.refresh_from_db()
        self.assertNotIn('consumption', self.calepinage.roof_layout)

    def test_fichier_absent_ou_trop_gros_400_nomme(self):
        absent = self._poster({})
        self.assertEqual(absent.status_code, 400)
        self.assertEqual(dict(absent.data), self.contrat['refus_400_fichier'])
        gros = self._poster(self._photo(b'x' * (11 * 1024 * 1024)))
        self.assertEqual(gros.status_code, 400)
        self.assertIn('fichier', gros.data)

    def test_sans_droit_403_et_autre_societe_404(self):
        self.assertEqual(
            self._poster(self._photo(), api=self.api_sans).status_code, 403)
        self.assertEqual(
            self._poster(self._photo(), api=self.api_autre).status_code, 404)
        self.assertEqual(self.api_autre.get(self.url).status_code, 404)

    def test_le_contrat_porte_les_motifs_du_service(self):
        from apps.crm.intake_photo import MOTIF_OCR_DESACTIVE
        from apps.calepinage.views.consommation import REFUS_FICHIER

        self.assertEqual(self.contrat['exemple_indisponible']['motif'],
                         MOTIF_OCR_DESACTIVE)
        self.assertEqual(self.contrat['refus_400_fichier']['fichier'],
                         REFUS_FICHIER)


class FactureCorrigeeApresLaSimulationTest(_Base):
    """R27-5 (rejeu 27) — la facture du lead corrigée APRÈS la simulation : la relance de la conception
    simule la pose AVANT de ranger la nouvelle version (consommation encore l'ancienne) et estampille
    l'empreinte du jour ; ``hash_entree`` ne compte pas la consommation de la conception. Jamais
    l'ancienne consommation ni l'ancienne part sous « à jour » (``GET resultat/`` : l'étape Résultats
    et la page client) ; la tâche de la relance re-simule la pose sur la consommation du jour."""

    _ranger = ProposerTest._ranger
    _simuler_et_relire = FactureDuLeadDansLaSimulationTest._simuler_et_relire

    def _blocs(self, facteur):
        from apps.ventes.courbes_journalieres import OCCUPATION_PRESENCE

        return {'etude_horaire': {'occupation': OCCUPATION_PRESENCE, 'mois': [
            {'mois': rang + 1, 'consommation_kwh': kwh * facteur}
            for rang, kwh in enumerate(ProposerTest.KWH_CONCEPTION)]}}

    def _relire(self):
        lecture = self.api.get(f'{BASE}{self.calepinage.pk}/resultat/')
        self.assertEqual(lecture.status_code, 200, lecture.content[:300])
        return lecture.data

    def _hash_entree(self):
        from apps.calepinage.services.simulation import CLE_SIMULATION

        self.calepinage.refresh_from_db()
        return (self.calepinage.resultat or {})[CLE_SIMULATION]['hash_entree']

    def test_r27_5_facture_corrigee_jamais_l_ancienne_conso_a_jour_puis_re_simulee(self):
        from unittest import mock

        from apps.ventes.conception.porte_calepinage import contexte_de_pose, resimuler_si_la_conso_a_change

        from . import test_calx5_simulation as calx5

        reglages = dict(calx5.REGLAGES, imagerie={'fuseau': 'Africa/Casablanca'})
        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel', return_value=calx5.MATERIEL), \
                mock.patch('apps.calepinage.services.electrique.parametres_societe', return_value=reglages), \
                mock.patch.object(calx5.service, 'ClientPvgis', calx5._ClientRejoue):
            self._ranger('residentiel', self._blocs(1.0))
            avant = self._simuler_et_relire()
            self.assertFalse(avant['simulation_perimee'], avant['motif'])
            self.assertIsNotNone(avant['consommation'], avant['avertissements'])
            # La facture d'hiver corrigée : la relance simule la pose (conception encore v1)…
            self.lead.facture_hiver = Decimal('520')
            self.lead.save()
            self._simuler_et_relire()
            hash_v1 = self._hash_entree()
            # … puis range la nouvelle conception (consommation × 0,8).
            self._ranger('residentiel', self._blocs(0.8))
            servi = self._relire()
            self.assertTrue(servi['simulation_perimee'])  # rouge : l'ancienne conso servie « à jour »
            self.assertIn('consommation de la conception', servi['motif'])
            self.assertIsNone(servi['consommation'])
            with contexte_de_pose(simuler=True):
                self.assertTrue(resimuler_si_la_conso_a_change(self.company, self.calepinage.pk))
                self.assertFalse(resimuler_si_la_conso_a_change(self.company, self.calepinage.pk))  # sans boucle
            apres = self._relire()
        # La preuve : l'empreinte d'entrée ne compte pas la consommation de la conception.
        self.assertEqual(self._hash_entree(), hash_v1)
        self.assertFalse(apres['simulation_perimee'], apres['motif'])
        self.assertAlmostEqual(apres['consommation']['total_kwh'], 0.8 * avant['consommation']['total_kwh'], delta=0.05)
        self.assertAlmostEqual(apres['autoconsommation']['energie']['consommation_kwh'],
                               apres['consommation']['total_kwh'], delta=0.05)
        self.assertEqual(apres['production'], avant['production'])  # la production ne dépend pas de la facture

    def test_r28_1_version_deja_rangee_ailleurs_la_tache_re_simule_quand_meme(self):
        """R28-1 (rejeu 28) — la facture corrigée par la fiche, la nouvelle conception déjà RANGÉE par un autre
        chemin (une requête : « Générer le devis », ou une relance sœur) : la tâche de la fiche n'écrit plus
        rien (même empreinte) et sortait SANS re-simuler la pose (R27-5 n'était appelé qu'après sa propre
        écriture) — l'ancienne consommation restait servie « Calcul à refaire » jusqu'au bouton."""
        from unittest import mock

        from apps.ventes.conception import moteur
        from apps.ventes.conception.receivers import executer_relance

        from . import test_calx5_simulation as calx5

        def calcul(*_a, **_k):  # le calcul du jour : celui que l'autre chemin a déjà rangé
            return moteur.ResultatConception(marche='residentiel', entrees_utilisees={}, empreinte='c' * 64,
                                             niveau_regles=14, option_retenue='sans', valeurs={'sans': {}},
                                             blocs=self._blocs(0.8))
        reglages = dict(calx5.REGLAGES, imagerie={'fuseau': 'Africa/Casablanca'})
        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel', return_value=calx5.MATERIEL), \
                mock.patch('apps.calepinage.services.electrique.parametres_societe', return_value=reglages), \
                mock.patch.object(calx5.service, 'ClientPvgis', calx5._ClientRejoue), \
                mock.patch.object(moteur, 'calculer_conception', side_effect=calcul):
            self._ranger('residentiel', self._blocs(1.0))
            avant = self._simuler_et_relire()
            self.lead.facture_hiver = Decimal('520')
            self.lead.save()
            self._ranger('residentiel', self._blocs(0.8))  # rangée hors de la tâche : aucune simulation
            rendu = executer_relance(self.company.pk, lead_id=self.lead.pk, origine='lead_entrees_modifiees',
                                     champs=[{'champ': 'facture_hiver', 'avant': '650', 'apres': '520'}])
            apres = self._relire()
        self.assertEqual(rendu and rendu['ecrite'], False, rendu)  # la tâche n'a rien rangé…
        self.assertFalse(apres['simulation_perimee'], apres['motif'])  # … et la pose est re-simulée quand même
        self.assertAlmostEqual(apres['consommation']['total_kwh'], 0.8 * avant['consommation']['total_kwh'],
                               delta=0.05)

    def _figer(self):
        from apps.crm.models import Client
        from apps.ventes.models import Devis, LigneDevis

        devis = Devis.objects.create(
            company=self.company, client=Client.objects.create(company=self.company, nom='Client gel'),
            lead=self.lead, reference='DEV-LOT69-CONSO', statut='accepte',
            etude_params={'kwc': 8.52, 'nb_panneaux': 12, 'production_annuelle': 14000})
        LigneDevis.objects.create(devis=devis, designation='Panneau 710 W', quantite=12, prix_unitaire=1500)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=devis)

    def _archiver(self):
        from django.utils import timezone

        Calepinage.objects.filter(pk=self.calepinage.pk).update(archive_le=timezone.now())

    def _facture_corrigee_puis(self, agir, poser):
        """La pose simulée, ``poser()`` (geler, archiver), la facture corrigée et sa conception rangée,
        puis ``agir()`` — matériel, réglages et météo doublés. Rend ``(ligne avant, ligne après)``."""
        from unittest import mock

        from django.core.cache import cache

        from apps.ventes.conception import moteur

        from . import test_calx5_simulation as calx5

        def calcul(*_a, **_k):
            return moteur.ResultatConception(marche='residentiel', entrees_utilisees={}, empreinte='c' * 64,
                                             niveau_regles=14, option_retenue='sans', valeurs={'sans': {}},
                                             blocs=self._blocs(0.8))

        def ligne():
            return Calepinage.objects.filter(pk=self.calepinage.pk).values().get()
        self.addCleanup(cache.clear)
        reglages = dict(calx5.REGLAGES, imagerie={'fuseau': 'Africa/Casablanca'})
        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel', return_value=calx5.MATERIEL), \
                mock.patch('apps.calepinage.services.electrique.parametres_societe', return_value=reglages), \
                mock.patch.object(calx5.service, 'ClientPvgis', calx5._ClientRejoue), \
                mock.patch.object(moteur, 'calculer_conception', side_effect=calcul):
            self._ranger('residentiel', self._blocs(1.0))
            self._simuler_et_relire()
            poser()
            self.lead.facture_hiver = Decimal('520')
            self.lead.save()
            self._ranger('residentiel', self._blocs(0.8))
            cache.clear()
            avant = ligne()
            agir()
            return avant, ligne()

    def _tache_directe(self):
        from apps.ventes.conception.receivers import executer_relance

        executer_relance(self.company.pk, lead_id=self.lead.pk, origine='filet', champs=[])

    def test_lot69_tache_lancee_sur_un_dossier_fige_resultat_inchange(self):
        """Lot 69 — la tâche, d'où qu'elle vienne, n'écrit rien sous un devis ACCEPTÉ."""
        avant, apres = self._facture_corrigee_puis(self._tache_directe, self._figer)
        self.assertEqual(apres, avant)

    def test_lot69_tache_lancee_sur_un_dossier_archive_resultat_inchange(self):
        avant, apres = self._facture_corrigee_puis(self._tache_directe, self._archiver)
        self.assertEqual(apres, avant)

    def test_lot69_tache_lancee_sur_un_dossier_libre_re_simule(self):
        avant, apres = self._facture_corrigee_puis(self._tache_directe, lambda: None)
        self.assertNotEqual(apres['resultat'], avant['resultat'])

    def test_lot69_pose_a_refaire_sur_un_dossier_fige_servie_telle_quelle(self):
        """L'autre voie d'écriture de la tâche : la production de la pose demandée par le moteur."""
        from apps.ventes.conception.porte_calepinage import CLE_GARDE_LE_GEL, contexte_de_pose, productible_de_la_pose

        def demander():
            with contexte_de_pose(simuler=True) as etat:
                etat['forcer_pose'] = etat[CLE_GARDE_LE_GEL] = True
                self.assertIsNotNone(productible_de_la_pose(self.company, self.calepinage.pk, None))
        avant, apres = self._facture_corrigee_puis(demander, self._figer)
        self.assertEqual(apres, avant)

    def _suivre_les_taches(self, geste):
        """``geste()`` puis les tâches de relance qu'il a mises en file, jouées comme le fait le worker (hors
        de la requête). Rend ``(réponse, nombre de tâches)``."""
        from unittest import mock

        from apps.ventes import tasks as taches_ventes

        with mock.patch.object(taches_ventes.task_relancer_conception, 'apply_async') as relance, \
                self.captureOnCommitCallbacks(execute=True):
            reponse = geste()
        for appel in relance.call_args_list:
            taches_ventes.task_relancer_conception(**appel.kwargs['kwargs'])
        return reponse, relance.call_count

    def _enregistrer_la_pose(self, **entetes):
        from apps.calepinage.services.layout import empreinte_document

        self.calepinage.refresh_from_db()
        document = copy.deepcopy(self.calepinage.roof_layout)
        document['zones'][0]['geometry']['count'] -= 1
        return self.api.post(f'{BASE}{self.calepinage.pk}/layout/', document, format='json',
                             HTTP_IF_MATCH='"%s"' % empreinte_document(self.calepinage.roof_layout), **entetes)

    def _simulation(self):
        self.calepinage.refresh_from_db()
        return self.calepinage.resultat['simulation']

    def test_lot69_passe_outre_du_directeur_la_pose_modifiee_est_re_simulee(self):
        """Lot 69 — le passe-outre est un GESTE d'écriture : la pose qu'il modifie sous un devis ACCEPTÉ est
        re-simulée d'elle-même. Sans l'en-tête : refus, aucune tâche, rien d'écrit."""
        from apps.ventes.tests.test_ydocf2_devis_freeze import ENTETE_PASSE_OUTRE

        def geste():
            avant = self._simulation()
            refus, taches = self._suivre_les_taches(self._enregistrer_la_pose)
            self.assertEqual((refus.status_code, taches), (409, 0), refus.data)
            self.assertEqual(self._simulation(), avant)
            reponse, taches = self._suivre_les_taches(lambda: self._enregistrer_la_pose(**ENTETE_PASSE_OUTRE))
            self.assertEqual((reponse.status_code, taches), (200, 1), reponse.data)
            self.assertNotEqual(self._simulation(), avant)
        self._facture_corrigee_puis(geste, self._figer)

    def test_lot69_passe_outre_ne_couvre_ni_une_lecture_ni_un_dossier_archive(self):
        """La lecture du directeur (même en-tête) ne lance rien ; la tâche née d'une lecture n'écrit rien APRÈS
        un passe-outre ; un dossier archivé entre le geste et sa tâche garde son résultat."""
        from apps.ventes.tests.test_ydocf2_devis_freeze import ENTETE_PASSE_OUTRE

        def geste():
            avant = self._simulation()
            lu, taches = self._suivre_les_taches(
                lambda: self.api.get(f'{BASE}{self.calepinage.pk}/resultat/', **ENTETE_PASSE_OUTRE))
            self.assertEqual((lu.status_code, taches), (200, 0))
            self.assertEqual(self._simulation(), avant)

            def modifier_puis_archiver():
                reponse = self._enregistrer_la_pose(**ENTETE_PASSE_OUTRE)
                self._archiver()
                return reponse
            reponse, taches = self._suivre_les_taches(modifier_puis_archiver)
            self.assertEqual((reponse.status_code, taches), (200, 1), reponse.data)
            self.assertEqual(self._simulation(), avant)
            Calepinage.objects.filter(pk=self.calepinage.pk).update(archive_le=None)
            self._tache_directe()
            self.assertEqual(self._simulation(), avant)
        self._facture_corrigee_puis(geste, self._figer)

    def test_lot69_lecture_seule_la_conso_changee_ne_remet_rien_en_file(self):
        """Lecteur, archivé, figé : « Calcul à refaire » est dit, sans attente promise ni relance ; et cette
        lecture ne prive pas l'éditeur du dossier libre de la sienne."""
        from unittest import mock

        from django.contrib.auth import get_user_model
        from django.core.cache import cache

        from apps.calepinage.permissions import CAL_VOIR
        from apps.roles.models import Role
        from apps.ventes import tasks as taches_ventes

        lecteur = self._client(get_user_model().objects.create_user(
            username='conso_lecteur', password='x', company=self.company, role=Role.objects.create(
                company=self.company, nom='conso_lecteur', permissions=[CAL_VOIR])))
        editeur = self.api

        def liberer():
            Calepinage.objects.filter(pk=self.calepinage.pk).update(archive_le=None, devis=None)

        def lire():
            with mock.patch.object(taches_ventes.task_relancer_conception, 'apply_async') as relance, \
                    mock.patch('apps.ventes.selectors_conception._perimee', return_value=False):
                for nom, api, poser in (('lecteur', lecteur, liberer), ('archivé', editeur, self._archiver),
                                        ('figé', editeur, lambda: (liberer(), self._figer()))):
                    with self.subTest(dossier=nom):
                        poser()
                        cache.clear()
                        self.api = api
                        servi = self._relire()
                        self.assertTrue(servi['simulation_perimee'])
                        self.assertFalse(servi['simulation_automatique']['en_cours'])
                        self.assertEqual(relance.call_count, 0)
                        relance.reset_mock()
                liberer()
                cache.clear()
                self.api = lecteur
                self._relire()
                self.api = editeur
                self.assertTrue(self._relire()['simulation_automatique']['en_cours'])
                self.assertEqual(relance.call_count, 1)
        self._facture_corrigee_puis(lire, lambda: None)

    def test_r28_1_la_lecture_dit_l_attente_et_remet_la_relance_en_file_une_fois(self):
        """R28-1 — la simulation servie périmée parce que la consommation de la conception a changé :
        ``GET resultat/`` dit l'attente (``simulation_automatique.en_cours``, sa raison) et, sans relance
        vivante, en remet UNE en file (sa tâche re-simule la pose) ; une seule fois par motif."""
        from unittest import mock

        from django.core.cache import cache

        from apps.calepinage.services.simulation_auto import RAISON_CONSO_DU_LEAD
        from apps.ventes import tasks as taches_ventes
        from apps.ventes.conception.receivers import oublier_relance

        from . import test_calx5_simulation as calx5

        cache.clear()
        self.addCleanup(cache.clear)
        reglages = dict(calx5.REGLAGES, imagerie={'fuseau': 'Africa/Casablanca'})
        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel', return_value=calx5.MATERIEL), \
                mock.patch('apps.calepinage.services.electrique.parametres_societe', return_value=reglages), \
                mock.patch.object(calx5.service, 'ClientPvgis', calx5._ClientRejoue):
            self._ranger('residentiel', self._blocs(1.0))
            avant = self._simuler_et_relire()
            self.assertFalse(avant['simulation_automatique']['en_cours'])
            self._ranger('residentiel', self._blocs(0.8))
            cache.clear()  # aucune relance vivante (tâche finie, re-simulation ratée)
            # La version du jour suit les entrées du lead (aucun filet ADEV140) : seule la pose est en retard.
            with mock.patch.object(taches_ventes.task_relancer_conception, 'apply_async') as relance, \
                    mock.patch('apps.ventes.selectors_conception._perimee', return_value=False):
                servi = self._relire()
                encore = self._relire()  # la relance vit (marqueur en file) : rien de plus
                oublier_relance(self.company.pk, lead_id=self.lead.pk)  # sa tâche finie, la pose non re-simulée
                apres_echec = self._relire()
            self.assertEqual(relance.call_count, 1)  # jamais une boucle de relances
        self.assertTrue(servi['simulation_perimee'])
        self.assertEqual(servi['simulation_automatique']['en_cours'], True)
        self.assertEqual(servi['simulation_automatique']['raison'], RAISON_CONSO_DU_LEAD)
        self.assertTrue(encore['simulation_automatique']['en_cours'])
        self.assertFalse(apres_echec['simulation_automatique']['en_cours'])  # « Calcul à refaire » et le bouton

    def test_lot69_pose_simulee_sans_conception_re_simulee_vraiment_sur_sa_conso(self):
        """Lot 69 — lead neuf : la pose simulée AVANT que la conception soit rangée n'a lu aucune de ses
        consommations. La tâche qui la range la re-simule VRAIMENT (forcée : l'empreinte d'entrée ne compte
        pas la conception, « déjà calculé » sinon), une fois. Seuls le matériel, les réglages et la météo
        sont doublés, comme R27-5 : la simulation de production tourne et ÉCRIT."""
        from unittest import mock

        from django.core.cache import cache

        from apps.calepinage.services.etapes.autoconsommation import CLE_CONSO_SIMULEE
        from apps.ventes.conception.porte_calepinage import contexte_de_pose, resimuler_si_la_conso_a_change

        from . import test_calx5_simulation as calx5

        def bloc():
            self.calepinage.refresh_from_db()
            lu = (self.calepinage.resultat or {}).get('autoconsommation')
            return lu if isinstance(lu, dict) else {}
        cache.clear()
        self.addCleanup(cache.clear)
        reglages = dict(calx5.REGLAGES, imagerie={'fuseau': 'Africa/Casablanca'})
        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel', return_value=calx5.MATERIEL), \
                mock.patch('apps.calepinage.services.electrique.parametres_societe', return_value=reglages), \
                mock.patch.object(calx5.service, 'ClientPvgis', calx5._ClientRejoue):
            self._simuler_et_relire()  # aucune conception rangée : lead neuf
            self.assertNotIn(CLE_CONSO_SIMULEE, bloc())
            hash_sans = self._hash_entree()
            self._ranger('residentiel', self._blocs(1.0))  # le calcul de repli range la conception
            with contexte_de_pose(simuler=True):
                self.assertTrue(resimuler_si_la_conso_a_change(self.company, self.calepinage.pk))
                self.assertFalse(resimuler_si_la_conso_a_change(self.company, self.calepinage.pk))  # une fois
            apres = self._relire()
        simulee = bloc().get(CLE_CONSO_SIMULEE)
        self.assertIsInstance(simulee, dict)  # rouge : « déjà calculé », rien de re-simulé
        self.assertTrue(simulee.get('empreinte'))
        self.assertEqual(self._hash_entree(), hash_sans)  # la preuve : c'est le forçage, pas l'empreinte
        self.assertFalse(apres['simulation_perimee'], apres['motif'])
        self.assertIsNotNone(apres['consommation'], apres['avertissements'])


class PoseSimuleeAvantLaConceptionTest(SimpleTestCase):
    """Lot 69 — lead neuf : la pose simulée AVANT que le calcul de repli (en file) range la conception
    n'a lu aucune consommation (« autoconsommation non calculée ») et la relance n'y revenait jamais
    (R27-5 ne compare que deux empreintes). La tâche qui range la conception re-simule la pose UNE fois."""

    SOURCE = {'origine': 'conception', 'version': 1, 'empreinte': 'e' * 64}

    def _relancer(self, *, simulee=None, verrous=(False, False), fois=1, rendu=None):
        import types
        from unittest import mock

        from django.core.cache import cache

        from apps.ventes.conception import porte_calepinage as porte

        cache.clear()
        self.addCleanup(cache.clear)
        bloc = {'consommation_de_la_conception': simulee} if simulee else None
        calepinage = types.SimpleNamespace(pk=7, company_id=5, lead_id=3, roof_layout={'consumption': None},
                                           resultat={'simulation': {'hash_entree': 'h'}, 'autoconsommation': bloc})
        lu = {'consumption': {'source': dict(self.SOURCE)}}
        with mock.patch('apps.ventes.selectors_calepinage.calepinage_de_societe', return_value=calepinage), \
                mock.patch('apps.calepinage.services.consommation.document_avec_conso_de_la_conception',
                           return_value=lu), \
                mock.patch('apps.calepinage.services.verrou.est_verrouille', return_value=verrous[0]), \
                mock.patch('apps.calepinage.services.verrou.apres_envoi', return_value=verrous[1]), \
                mock.patch.object(porte, 'simuler_la_pose', side_effect=rendu or (lambda *_a, **_k: {
                    'complete': True})) as simuler, porte.contexte_de_pose(simuler=True):
            rendus = [porte.resimuler_si_la_conso_a_change(object(), 7) for _ in range(fois)]
        # Forcée pour la pose simulée sans conception seule ; R27-5 (simulée sur une autre conception) : non.
        self.assertTrue(all(appel.kwargs == {'forcer': simulee is None} for appel in simuler.call_args_list))
        return simuler.call_count, rendus

    def test_pose_simulee_sans_conso_re_simulee_une_fois(self):
        self.assertEqual(self._relancer(), (1, [True]))  # rouge : 0 — « relancez la simulation » sans fin

    def test_relance_ratee_ou_incomplete_ne_bloque_pas_la_suivante(self):
        # La clé n'est posée qu'APRÈS une simulation refaite : un arrêt (limite de temps) ou une pose
        # incomplète laisse le rangement suivant relancer.
        self.assertEqual(self._relancer(fois=2, rendu=RuntimeError('limite')), (2, [False, False]))
        self.assertEqual(self._relancer(fois=2, rendu=lambda *_a, **_k: {'complete': False}), (2, [False, False]))

    def test_pose_deja_simulee_avec_cette_conso_rien(self):
        self.assertEqual(self._relancer(simulee=dict(self.SOURCE))[0], 0)

    def test_devis_envoye_ou_accepte_rien(self):
        self.assertEqual(self._relancer(verrous=(False, True))[0], 0)  # devis envoyé
        self.assertEqual(self._relancer(verrous=(True, False))[0], 0)  # devis accepté (e-signé compris) : figé
        # Lot 69 — figé : jamais re-simulé non plus quand la conception lue a changé (R27-5).
        autre = dict(self.SOURCE, version=0, empreinte='a' * 64)
        self.assertEqual(self._relancer(simulee=autre, verrous=(True, False)), (0, [False]))

    def test_r27_5_inchange_devis_envoye_re_simule_comme_avant(self):
        # La garde « devis envoyé / accepté » ne vaut que pour le cas neuf : R27-5 (autre conception lue)
        # re-simule comme avant le Lot 69, à chaque rangement, et R28-1 dit vrai (« la simulation se refait »).
        autre = dict(self.SOURCE, version=0, empreinte='a' * 64)
        self.assertEqual(self._relancer(simulee=autre, verrous=(False, True), fois=2), (2, [True, True]))

    def test_deux_rangements_identiques_une_seule_relance(self):
        # Refaite mais le résultat doublé inchangé : le second rangement ne relance pas — jamais une boucle.
        self.assertEqual(self._relancer(fois=2), (1, [True, False]))
