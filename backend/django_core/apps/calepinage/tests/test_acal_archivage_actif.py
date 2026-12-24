"""ACAL118 (C-ACAL-099) — l'archivage porté par le MODÈLE (survit à la purge
de la corbeille), un seul sélecteur « actifs », refus d'archiver un
calepinage qui porte un devis non brouillon.

Services et HTTP réels ; la purge est celle d'``apps.trash`` ; rien n'est
mocké.

Run :
    python manage.py test apps.calepinage.tests.test_acal_archivage_actif -v2
"""
import datetime

from django.utils import timezone

from apps.calepinage import selectors
from apps.calepinage.models import Calepinage
from apps.calepinage.services.archivage import (
    MESSAGE_ARCHIVE, archiver, est_archive,
)
from apps.calepinage.services.comparaison_projets import (
    MOTIF_ARCHIVE, comparer_calepinages,
)
from apps.calepinage.services.creation import (
    demarrer_depuis_modele, obtenir_ou_creer_pour_devis,
)
from apps.calepinage.services.layout import enregistrer_layout
from apps.calepinage.services.modeles import (
    ModeleInvalide, calepinages_modeles, creer_depuis_modele, marquer_modele,
)
from apps.calepinage.services.verrou import VerrouilleRefuse
from apps.trash.services import purger_expires
from apps.ventes.models import Devis

from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS
from .test_api_liste import URL, BaseApiCalepinage, url_detail

DOCUMENT = {'version': 2, 'pin': {'lat': 33.57, 'lng': -7.59},
            'zones': [{'id': 'z1', 'label': 'Pan Sud',
                       'geometry': {'count': 8}}]}


class ArchivageActifTest(BaseApiCalepinage):
    def setUp(self):
        super().setUp()
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='QA-ACAL',
            roof_layout=dict(DOCUMENT), layout_hash='a' * 64)

    def _devis(self, statut, reference):
        return Devis.objects.create(
            company=self.company, client=self.client_a, reference=reference,
            statut=statut)

    def _archiver_http(self, calepinage):
        return self.api.post(f'{URL}{calepinage.pk}/archiver/')

    def _ids_liste(self):
        reponse = self.api.get(URL)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        lignes = reponse.data
        if isinstance(lignes, dict):
            lignes = lignes.get('results', [])
        return {ligne['id'] for ligne in lignes}

    def test_restaurer_refuse_un_second_ouvert_du_lead(self):
        """Lot 2 critique #12 — restaurer un archivé dont le lead a déjà un
        AUTRE calepinage ouvert : 409 nommé (D-ACAL-12), rien restauré ; un
        MODÈLE du lead ne compte pas comme ouvert."""
        archiver(self.calepinage, user=self.user)
        autre = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Le nouveau')
        reponse = self.api.post(
            f'{URL}{self.calepinage.pk}/restaurer-corbeille/')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        # (APIException : DRF sert chaque valeur en texte.)
        self.assertEqual(str(reponse.data['calepinage_existant']),
                         str(autre.pk))
        self.assertIn('lead', reponse.data)
        self.calepinage.refresh_from_db()
        self.assertTrue(est_archive(self.calepinage))
        # Le second devient un MODÈLE : il n'est plus « l'ouvert » du lead,
        # la restauration passe.
        marquer_modele(autre, user=self.user)
        self.assertEqual(selectors.calepinages_ouverts_du_lead(
            self.company, self.lead.pk), [])
        reponse = self.api.post(
            f'{URL}{self.calepinage.pk}/restaurer-corbeille/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(selectors.calepinages_ouverts_du_lead(
            self.company, self.lead.pk), [self.calepinage])

    def test_restaurer_un_non_archive_409_nomme(self):
        """ERR-ENF11-FUZZ-CALEPINAGE — « rien à restaurer » est un conflit
        d'ÉTAT (409), plus un 400 sur une requête bien formée."""
        reponse = self.api.post(
            f'{URL}{self.calepinage.pk}/restaurer-corbeille/')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('calepinage', reponse.data)
        self.assertFalse(est_archive(self.calepinage))

    def test_archive_survit_a_la_purge(self):
        marquer_modele(self.calepinage, user=self.user)
        reponse = self._archiver_http(self.calepinage)
        self.assertEqual(reponse.status_code, 200, reponse.data)

        purger_expires(now=timezone.now() + datetime.timedelta(days=31))

        self.calepinage.refresh_from_db()
        self.assertTrue(est_archive(self.calepinage))
        self.assertNotIn(self.calepinage.pk, self._ids_liste())
        # ACAL119 (D-ACAL-25) — le détail d'un archivé de SA société reste
        # LISIBLE (jamais 404) ; seule la liste l'écarte.
        self.assertEqual(
            self.api.get(f'{URL}{self.calepinage.pk}/').status_code, 200)
        self.assertIsNone(
            selectors.calepinage_ouvert_du_lead(self.company, self.lead.pk))
        self.assertNotIn(self.calepinage.pk, list(
            calepinages_modeles(self.company).values_list('pk', flat=True)))
        self.assertNotIn(self.calepinage.pk, list(
            selectors.calepinages_actifs(self.company)
            .values_list('pk', flat=True)))
        comparatif = comparer_calepinages(self.user, [self.calepinage.pk])
        self.assertEqual(comparatif['lignes'], [])
        self.assertEqual(comparatif['refus'],
                         [{'id': self.calepinage.pk, 'motif': MOTIF_ARCHIVE}])
        # depuis-lead ne ressuscite pas l'archivé : il en crée un neuf.
        reponse = self.api.post(f'{URL}depuis-lead/', {'lead': self.lead.pk},
                                format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertNotEqual(reponse.data['calepinage'], self.calepinage.pk)

    def test_archiver_lie_a_un_envoye_refuse(self):
        for statut, reference in ((Devis.Statut.ENVOYE, 'DEV-ACAL118-E'),
                                  (Devis.Statut.ACCEPTE, 'DEV-ACAL118-A')):
            with self.subTest(statut=statut):
                devis = self._devis(statut, reference)
                calepinage = Calepinage.objects.create(
                    company=self.company, client=self.client_a, devis=devis,
                    titre=f'Lié {statut}')
                reponse = self._archiver_http(calepinage)
                # ACON12 — conflit d'état (409), sans geste inexistant.
                self.assertEqual(reponse.status_code, 409, reponse.data)
                self.assertEqual(
                    reponse.data,
                    {'devis': (f'Ce calepinage porte le devis {reference} '
                               f'({devis.get_statut_display()}) : il reste '
                               'sa conception tant que ce devis est actif.')})
                calepinage.refresh_from_db()
                self.assertFalse(est_archive(calepinage))
                self.assertEqual(calepinage.devis_id, devis.pk)
                self.assertEqual(
                    selectors.calepinage_du_devis(devis.pk, self.company),
                    calepinage)
                devis.refresh_from_db()
                self.assertEqual(devis.statut, statut)

    def test_restauration_journalisee_au_nom_de_qui_restaure(self):
        """Lot 2 critique #13 — le re-rattachement du devis au désarchivage
        est écrit au nom de QUI RESTAURE, jamais de qui avait supprimé."""
        from unittest import mock

        from django.contrib.auth import get_user_model

        from apps.calepinage.services import liens
        from apps.calepinage.services.archivage import restaurer

        restaurateur = get_user_model().objects.create_user(
            username='cal_restaure', password='x', company=self.company,
            role=self.role)
        devis = self._devis(Devis.Statut.BROUILLON, 'DEV-ACAL118-R')
        calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=devis,
            titre='Restauré par un autre')
        archiver(calepinage, user=self.user)
        calepinage.refresh_from_db()
        auteurs = []
        lier = liens.lier_devis

        def espion(*args, **kwargs):
            auteurs.append(kwargs.get('user'))
            return lier(*args, **kwargs)

        with mock.patch.object(liens, 'lier_devis', espion):
            restaurer(calepinage, user=restaurateur)
        calepinage.refresh_from_db()
        self.assertEqual(calepinage.devis_id, devis.pk)
        self.assertEqual(auteurs, [restaurateur])

    def test_archiver_refuse_si_le_brouillon_lit_l_ombrage(self):
        """ACON31 (C-ACON-061) — un brouillon qui LIT l'ombrage servi (8,0 %)
        garde sa conception : refus nommé (409, même code que le refus
        voisin), rien écrit, ``peut_supprimer`` faux ; ombrage périmé ou nul :
        archivé et détaché (inchangé). Seule la lecture du sélecteur ACAL143
        est doublée (la simulation réelle est couverte par
        ``test_acal_ombrage_servi``)."""
        from unittest import mock
        devis = self._devis(Devis.Statut.BROUILLON, 'DEV-ACON31-B')
        calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=devis,
            titre='Brouillon ombré')
        servi = {'perime': False, 'motif': '', 'par_pan': {}, 'global': 8.0}
        with mock.patch('apps.calepinage.selectors.ombrage_servi',
                        return_value=servi):
            detail = self.api.get(f'{URL}{calepinage.pk}/').data
            reponse = self._archiver_http(calepinage)
        self.assertFalse(detail['permissions']['peut_supprimer'])
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertEqual(reponse.data, {'devis': (
            "Le devis brouillon DEV-ACON31-B lit l'ombrage de ce calepinage "
            "(8,0 %) : supprimez ce brouillon d'abord, sinon sa production "
            'changerait sans que le devis le dise.')})
        calepinage.refresh_from_db()
        self.assertFalse(est_archive(calepinage))
        self.assertEqual(calepinage.devis_id, devis.pk)
        for inoffensif in ({'perime': True, 'motif': 'x', 'par_pan': {},
                            'global': None},
                           {'perime': False, 'motif': '', 'par_pan': {},
                            'global': 0.0}):
            with self.subTest(servi=inoffensif), mock.patch(
                    'apps.calepinage.selectors.ombrage_servi',
                    return_value=inoffensif):
                from apps.calepinage.services.archivage import (
                    raison_refus_archivage)
                self.assertEqual(raison_refus_archivage(calepinage), '')

    def test_archiver_brouillon_detache(self):
        devis = self._devis(Devis.Statut.BROUILLON, 'DEV-ACAL118-B')
        calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=devis,
            titre='Lié brouillon')

        reponse = self._archiver_http(calepinage)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        calepinage.refresh_from_db()
        self.assertTrue(est_archive(calepinage))
        self.assertIsNone(calepinage.devis_id)
        self.assertIsNone(
            selectors.calepinage_du_devis(devis.pk, self.company))

        # Restaurer : le devis, toujours libre, est rattaché.
        reponse = self.api.post(f'{URL}{calepinage.pk}/restaurer-corbeille/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        calepinage.refresh_from_db()
        self.assertFalse(est_archive(calepinage))
        self.assertEqual(calepinage.devis_id, devis.pk)
        self.assertEqual(self.api.get(f'{URL}{calepinage.pk}/').status_code,
                         200)

        # Ré-archiver, puis le devis reçoit un calepinage VIVANT : la
        # restauration le laisse alors détaché (le devis n'est plus libre).
        archiver(calepinage, user=self.user)
        vivant, cree = obtenir_ou_creer_pour_devis(devis.pk, self.company,
                                                   user=self.user)
        self.assertTrue(cree)
        self.assertNotEqual(vivant.pk, calepinage.pk)
        self.assertFalse(est_archive(vivant))
        self.api.post(f'{URL}{calepinage.pk}/restaurer-corbeille/')
        calepinage.refresh_from_db()
        self.assertFalse(est_archive(calepinage))
        self.assertIsNone(calepinage.devis_id)
        self.assertEqual(
            selectors.calepinage_du_devis(devis.pk, self.company), vivant)

    def test_ecrire_sur_archive_refuse(self):
        archiver(self.calepinage, user=self.user)
        self.calepinage.refresh_from_db()
        autre = dict(DOCUMENT, zones=[{'id': 'z9', 'label': 'Nord',
                                       'geometry': {'count': 2}}])
        with self.assertRaises(VerrouilleRefuse) as refus:
            enregistrer_layout(self.calepinage, autre, user=self.user)
        self.assertEqual(refus.exception.status_code, 409)
        self.assertEqual(refus.exception.detail,
                         {'calepinage': [MESSAGE_ARCHIVE]})
        self.assertIn('Calepinage archivé : restaurez-le', MESSAGE_ARCHIVE)
        relu = Calepinage.objects.get(pk=self.calepinage.pk)
        self.assertEqual(relu.roof_layout, DOCUMENT)

    def test_archive_s_ouvre_en_lecture_seule(self):
        """Cycle 108 — l'écran apprend l'archivage À L'OUVERTURE (le motif
        de la porte d'écriture, mot pour mot), pas au premier enregistrement."""
        avant = self.api.get(f'{url_detail(self.calepinage.pk)}design-context/').json()
        self.assertTrue(avant['modifiable'])
        archiver(self.calepinage, user=self.user)
        servi = self.api.get(f'{url_detail(self.calepinage.pk)}design-context/').json()
        self.assertFalse(servi['modifiable'])
        self.assertEqual(servi['raison_lecture_seule'], MESSAGE_ARCHIVE)

    def test_modele_archive_refuse(self):
        marquer_modele(self.calepinage, user=self.user)
        archiver(self.calepinage, user=self.user)
        self.calepinage.refresh_from_db()
        avant = Calepinage.objects.count()
        with self.assertRaises(ModeleInvalide) as refus:
            creer_depuis_modele(self.calepinage, user=self.user,
                                client_id=self.client_a.pk)
        self.assertEqual(refus.exception.champ, 'modele')
        with self.assertRaises(ModeleInvalide) as refus:
            demarrer_depuis_modele(self.calepinage, self.company,
                                   user=self.user,
                                   client_id=self.client_a.pk)
        self.assertEqual(refus.exception.champ, 'modele')
        self.assertEqual(Calepinage.objects.count(), avant)


class ExemplesDeBibliothequeTest(BaseApiCalepinage):
    """ACAL895 (D-ACAL-42) — trois modèles « Exemple », semés une fois,
    jamais comptés."""

    def _semer(self, *options):
        from io import StringIO

        from django.core.management import call_command

        sortie = StringIO()
        call_command('semer_exemples_calepinage', '--societe',
                     str(self.company.pk), *options, stdout=sortie)
        return sortie.getvalue()

    def test_dry_run_ne_cree_rien(self):
        sortie = self._semer()
        self.assertEqual(Calepinage.objects.filter(exemple=True).count(), 0)
        # ACAL1349 — le dry-run DIT que --apply remplit aussi les réglages vides.
        self.assertIn('réglages de simulation encore VIDES', sortie)
        self.assertIn("aucune saisie n'est écrasée", sortie)

    def test_acal1751_production_sans_confirmation_refuse_puis_ecrit_avec(self):
        from unittest import mock

        from django.core.management.base import CommandError

        with mock.patch('core.checks.environnement_de_production', return_value=True):
            with self.assertRaises(CommandError) as refus:
                self._semer('--apply')
            self.assertIn('--confirmer-production', str(refus.exception))
            self.assertEqual(Calepinage.objects.filter(exemple=True).count(), 0)
            self._semer('--apply', '--confirmer-production')
        self.assertEqual(Calepinage.objects.filter(exemple=True).count(), 3)

    def test_semis_deux_fois_trois_modeles_sans_rattachement(self):
        self._semer('--apply')
        self._semer('--apply')
        exemples = Calepinage.objects.filter(company=self.company,
                                             exemple=True)
        self.assertEqual(exemples.count(), 3)
        for calepinage in exemples:
            self.assertIsNone(calepinage.lead_id)
            self.assertIsNone(calepinage.client_id)
            self.assertIsNone(calepinage.devis_id)
            self.assertIsNone(calepinage.cree_par_id)
            self.assertTrue(calepinage.titre.startswith('Exemple — '))
            self.assertTrue(calepinage.roof_layout)
        self.assertEqual(calepinages_modeles(self.company).count(), 3)

    def test_aucune_liste_ni_kpi_ne_les_compte(self):
        self._semer('--apply')
        self.assertEqual(
            selectors.liste_calepinages(self.company).count(), 0)
        self.assertEqual(self._ids_liste_http(), set())

    def _ids_liste_http(self):
        reponse = self.api.get(URL)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        lignes = reponse.data
        if isinstance(lignes, dict):
            lignes = lignes.get('results', [])
        return {ligne['id'] for ligne in lignes}

    def test_la_bibliotheque_sert_le_drapeau_exemple_en_lecture_seule(self):
        self._semer('--apply')
        reponse = self.api.get(f'{URL}modeles/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual([m['exemple'] for m in reponse.data],
                         [True, True, True])

    def test_acal1349_le_resultat_d_un_exemple_seme_se_lit_par_son_identifiant(self):
        self._semer('--apply')
        exemple = Calepinage.objects.filter(exemple=True).first()
        reponse = self.api.get(url_detail(exemple.pk) + 'resultat/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        # Lecture seule : l'écriture sur un exemple reste introuvable, et la liste ne le compte toujours pas.
        reponse = self.api.patch(url_detail(exemple.pk), {'titre': 'X'}, format='json')
        self.assertEqual(reponse.status_code, 404)
        self.assertEqual(self._ids_liste_http(), set())

    def test_acal895_exemple_jamais_accepte_d_un_corps_de_requete(self):
        reponse = self.api.post(
            URL, {'client': self.client_a.pk, 'titre': 'Essai',
                  'exemple': True}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        cree = Calepinage.objects.get(pk=reponse.data['id'])
        self.assertFalse(cree.exemple)
        self.assertIn(cree.pk, {c.pk for c in
                                selectors.liste_calepinages(self.company)})
        reponse = self.api.patch(url_detail(cree.pk), {'exemple': True},
                                 format='json')
        # Le PATCH est refusé en NOMMANT le champ en lecture seule.
        self.assertEqual(reponse.status_code, 400, reponse.data)
        self.assertIn('exemple', reponse.data)
        cree.refresh_from_db()
        self.assertFalse(cree.exemple)
        self.assertIn(cree.pk, {c.pk for c in
                                selectors.liste_calepinages(self.company)})

    def test_creer_depuis_un_exemple_donne_une_copie_non_exemple(self):
        self._semer('--apply')
        modele = Calepinage.objects.filter(exemple=True).first()
        copie = creer_depuis_modele(modele, user=self.user,
                                    client_id=self.client_a.pk)
        self.assertFalse(copie.exemple)
        self.assertEqual(copie.client_id, self.client_a.pk)
        self.assertIn(copie.pk, {c.pk for c in
                                 selectors.liste_calepinages(self.company)})

    def _semer_complet(self, **reglages_societe):
        """ACAL1349 — le semis ``--apply`` avec météo REJOUÉE et matériel
        injecté (les deux choix de la société posés comme un administrateur)."""
        from unittest import mock

        from apps.calepinage.management.commands import (
            semer_exemples_calepinage)
        from apps.calepinage.services.parametres import enregistrer_parametres

        from .test_calx5_simulation import MATERIEL, _ClientRejoue

        enregistrer_parametres(self.company, {'simulation': {
            cle: {'valeur': valeur, 'source': 'societe', 'reference': 'essai'}
            for cle, valeur in reglages_societe.items()}})
        materiel = dict(MATERIEL, module=dict(
            MATERIEL['module'], tolerance_pmax_min_pct=0.0,
            tolerance_pmax_max_pct=3.0))
        commande = semer_exemples_calepinage.Command
        with mock.patch.object(commande, 'client_pvgis', _ClientRejoue()):
            with mock.patch.object(commande, 'materiel', materiel):
                return self._semer('--apply')

    def test_semis_complet_applique_le_profil_et_publie_un_resultat_complet(self):
        sortie = self._semer_complet(mode_meteo='pluriannuel',
                                     fenetre_annees=[2020, 2021])
        exemple = Calepinage.objects.get(
            company=self.company, titre='Exemple — villa à toit incliné')
        total = exemple.resultat['production']['total']
        self.assertEqual(total['socle_manquant'], [])
        self.assertTrue(total['complete'])
        self.assertIn('simulation publiée', sortie)
        # idempotent : un second semis ne duplique rien et ne re-simule pas
        deuxieme = self._semer('--apply')
        self.assertNotIn('simulation', deuxieme)
        self.assertEqual(Calepinage.objects.filter(
            company=self.company, exemple=True).count(), 3)

    def test_sans_choix_meteo_la_simulation_est_refusee_et_dite(self):
        sortie = self._semer_complet()
        self.assertIn('simulation non faite', sortie)
        self.assertEqual(Calepinage.objects.filter(
            company=self.company, exemple=True).count(), 3)

    def test_acal895_ni_les_kpi_ni_l_api_publique_ne_comptent_un_exemple(self):
        """ACAL895 (C7) — les compteurs de pilotage et l'API publique lisent
        la même liste : un exemple semé n'y entre jamais, un vrai projet oui."""
        from rest_framework.test import APIClient

        from apps.publicapi.models import ApiKey
        from apps.publicapi.portees import SCOPE_READ_CALEPINAGES
        from apps.reporting.calepinage_kpis import indicateurs_calepinage

        reponse = self.api.post(URL, {'client': self.client_a.pk,
                                      'titre': 'Projet réel'}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        reel = reponse.data['id']
        self._semer('--apply')
        self.assertEqual(Calepinage.objects.filter(
            company=self.company, exemple=True).count(), 3)

        self.assertEqual(indicateurs_calepinage(self.company)['total'], 1)

        _, brute = ApiKey.issue(company=self.company, label='E',
                                scopes=[SCOPE_READ_CALEPINAGES])
        public = APIClient()
        public.credentials(HTTP_AUTHORIZATION=f'Api-Key {brute}')
        reponse = public.get('/api/public/v1/calepinages/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        lignes = reponse.data
        if isinstance(lignes, dict):
            lignes = lignes.get('results', [])
        self.assertEqual({ligne['id'] for ligne in lignes}, {reel})
