"""Rejeu des chantiers L5, lot 4 : les défauts de l'intervention tenus au
serveur (P48-02, P48-04, P410-01, P410-03)."""
from datetime import date, timedelta
from types import SimpleNamespace
from unittest import mock
from urllib.parse import unquote

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from authentication.models import Company
from apps.crm.models import Client
from apps.installations import (
    entete_chantier, field_capture, field_services, gps_tracking_service, intervention_pdf,
    partage_rapport, public_views, tests_synthese_chantiers, whatsapp_client,
)
from apps.installations.droits_intervention import (
    GESTES_AU_BUREAU, MESSAGE_COMPTE_RENDU_AU_BUREAU, MESSAGE_RESERVE_AU_BUREAU,
    message_du_refus,
)
from apps.installations.models import Installation, Intervention, Reserve, VoiceMemo
from apps.records.models import Attachment
from apps.roles.models import Role
from core.conflit_etat import ConflitEtat

User = get_user_model()
BASE = '/api/django/installations'
PROFILS = ('Directeur', 'Responsable', 'Technicien', 'Admin Ventes')
Statut = Intervention.Statut


def _interv(**champs):
    """Une intervention en mémoire, terminée aujourd'hui sauf mention."""
    return SimpleNamespace(**{**dict(
        annulee=False, installation=SimpleNamespace(annule=False),
        statut=Statut.TERMINEE, cloturee_notifiee_le=None,
        date_realisee=timezone.localdate(), date_creation=timezone.now(),
        ensure_lien_rapport_token=mock.Mock(return_value='jeton')), **champs})


class RapportPartageableTests(SimpleTestCase):
    """P48-02 — un lien donné est un lien qui s'ouvre."""

    REFUS = (
        ({'statut': Statut.EN_ROUTE}, partage_rapport.MOTIF_NON_TERMINEE),
        ({'annulee': True}, partage_rapport.MOTIF_ANNULEE),
        ({'installation': SimpleNamespace(annule=True)}, partage_rapport.MOTIF_ANNULEE),
        ({'date_realisee': timezone.localdate() - timedelta(days=91)},
         partage_rapport.MOTIF_EXPIRE),
    )

    def test_une_seule_regle_pour_le_lien_et_la_page(self):
        self.assertIs(public_views._rapport_publiable, partage_rapport.rapport_partageable)
        for statut in (Statut.TERMINEE, Statut.VALIDEE):
            self.assertTrue(partage_rapport.rapport_partageable(_interv(statut=statut)))
        for champs, motif in self.REFUS:
            self.assertEqual(
                partage_rapport.motif_non_partageable(_interv(**champs)), motif)

    def test_lien_refuse_sans_creer_de_jeton(self):
        """Mutant : créer le jeton avant de juger ⇒ échec."""
        for champs, motif in self.REFUS:
            interv = _interv(**champs)
            with self.assertRaises(ConflitEtat) as refus:
                whatsapp_client.corps_lien_rapport(interv, mock.Mock())
            self.assertEqual(str(refus.exception.detail), motif)
            interv.ensure_lien_rapport_token.assert_not_called()


class PhraseDuRefusTests(SimpleTestCase):
    """P48-04 — le refus parle de ce qui a été envoyé."""

    def test_phrase_selon_les_champs(self):
        for champs in ({'compte_rendu'}, {'compte_rendu', 'statut'}):
            self.assertEqual(message_du_refus(champs), MESSAGE_COMPTE_RENDU_AU_BUREAU)
        for champs in ((), {'statut'}):
            self.assertEqual(message_du_refus(champs), MESSAGE_RESERVE_AU_BUREAU)
        # ACHT1979 — la date changée est nommée, seule ou avec le compte rendu.
        self.assertEqual(message_du_refus({'date_prevue', 'statut'}), GESTES_AU_BUREAU['redater'])
        mixte = message_du_refus({'compte_rendu', 'date_prevue'})
        self.assertIn(MESSAGE_COMPTE_RENDU_AU_BUREAU, mixte)
        self.assertIn(GESTES_AU_BUREAU['redater'], mixte)


class UnSonNEstPasUnePhotoTests(SimpleTestCase):
    """P410-03 — la carte des photos ignore l'enregistrement d'un mémo."""

    def setUp(self):
        def piece(pk, nom, mime):
            return SimpleNamespace(pk=pk, filename=nom, mime=mime)
        self.iv = SimpleNamespace(**{field_services.PHOTOS_PRECHARGEES_ATTR: [
            piece(1, 'slot:toit|toit.jpg', 'image/jpeg'),
            piece(2, 'memo.webm', 'audio/webm'),
            piece(3, 'slot:onduleur|son.ogg', 'audio/ogg'),
            piece(4, 'releve.pdf', 'application/pdf')]})

    def test_galerie_sans_le_son(self):
        self.assertEqual(
            {cle: [p.pk for p in pieces]
             for cle, pieces in field_services.photos_by_slot(self.iv).items()},
            {'toit': [1], '': [4]})

    def test_un_son_ne_couvre_pas_une_photo_obligatoire(self):
        creneaux = [SimpleNamespace(cle=cle, obligatoire=True) for cle in ('toit', 'onduleur')]
        self.assertEqual(
            field_services.missing_required_shots(self.iv, slots=creneaux), creneaux[1:])


class AdresseDuSiteTests(SimpleTestCase):
    def test_la_ville_une_seule_fois_et_jamais_perdue(self):
        """La fiche suit la règle des documents : code postal ignoré, une rue
        au nom d'une ville ne fait pas disparaître la vraie."""
        for rue, ville, attendu in (
                ('12 rue Atlas, Rabat', 'Rabat', '12 rue Atlas, Rabat'),
                ('12 rue Atlas, 10000 Rabat', 'Rabat', '12 rue Atlas, 10000 Rabat'),
                ('Casablanca, route de Rabat', 'Casablanca',
                 'Casablanca, route de Rabat, Casablanca'),
                ('', 'Rabat', 'Rabat'), (None, None, None)):
            inst = SimpleNamespace(site_adresse=rue, site_ville=ville)
            self.assertEqual(entete_chantier._adresse(inst), attendu)


class DocumentDuClientSansBaseTests(SimpleTestCase):
    """ACHT1910 / ACHT1911 — le compte rendu remis au client."""

    def _payload(self, valide):
        ligne = SimpleNamespace(
            produit_id=None, designation='Panneau 550 W', hors_nomenclature=False,
            quantite_prevue=216, quantite_utilisee=216, variance=0, justification='')
        lignes = SimpleNamespace(select_related=lambda *a: [ligne])
        return intervention_pdf._consommation_payload(
            SimpleNamespace(consommation=SimpleNamespace(valide=valide, lignes=lignes)))

    def test_quantites_pre_remplies_jamais_dites_posees(self):
        self.assertEqual(self._payload(False), [])
        self.assertEqual([li['quantite_utilisee'] for li in self._payload(True)], [216])
        self.assertEqual(intervention_pdf._consommation_payload(SimpleNamespace()), [])

    def test_une_prestation_n_est_pas_du_materiel_pose(self):
        """Rejeu du lot 4 : le client lisait « Installation et mise en service 1 »."""
        def ligne(nom, pk=None, role=''):
            produit = pk and SimpleNamespace(nom=nom, role_devis=role, categorie=None)
            return SimpleNamespace(
                produit_id=pk, produit=produit, designation=nom, hors_nomenclature=False,
                quantite_prevue=1, quantite_utilisee=1, variance=0, justification='')
        lignes = [ligne('Panneau 550 W', 1, 'panneau'),
                  ligne('Installation et mise en service', 2),
                  ligne('Forfait équipe', 3), ligne('Serre-câbles')]
        with mock.patch('apps.installations.selectors_lot.poses_au_plus', return_value={}):
            servi = intervention_pdf._consommation_payload(SimpleNamespace(
                installation=SimpleNamespace(bom=[{'produit_id': 3, 'nature': 'service'}]),
                consommation=SimpleNamespace(
                    valide=True, lignes=SimpleNamespace(select_related=lambda *a: lignes))))
        self.assertEqual([li['designation'] for li in servi], ['Panneau 550 W', 'Serre-câbles'])

    def test_le_pose_dit_au_client_ne_depasse_pas_les_series(self):
        """Décision du fondateur (25/12/2026) : 216 panneaux validés, 120
        séries relevées ⇒ le client lit 120. Sans série : la saisie."""
        from apps.installations.selectors_lot import poses_au_plus
        roles = {1: ('Panneau 550 W', 'panneau'), 2: ('Onduleur 100 kW', 'onduleur_reseau'),
                 3: ('Câble solaire 6 mm²', ''), 4: ('Panneau 450 W', 'panneau')}
        produits = {pk: SimpleNamespace(pk=pk, nom=nom, role_devis=role, categorie=None)
                    for pk, (nom, role) in roles.items()}

        def ligne(pk, qte):
            return SimpleNamespace(
                produit_id=pk, produit=produits[pk], designation=produits[pk].nom,
                hors_nomenclature=False, quantite_prevue=qte, quantite_utilisee=qte,
                variance=0, justification='')
        for cas, series, attendu in (
                ('aucune série', {}, [100, 116, 2, 50, 3]),
                ('panneaux relevés, onduleurs non', {1: 120}, [100, 20, 2, 50, 0]),
                ('tout relevé', {1: 216, 2: 2, 4: 3}, [100, 116, 2, 50, 3])):
            lignes = [ligne(1, 100), ligne(1, 116), ligne(2, 2), ligne(3, 50), ligne(4, 3)]
            iv = SimpleNamespace(
                installation=SimpleNamespace(bom=[], company=None, pk=7),
                consommation=SimpleNamespace(
                    valide=True, lignes=SimpleNamespace(select_related=lambda *a, x=lignes: x)))
            numeros = {pk: ['SN'] * n for pk, n in series.items()}
            with self.subTest(cas), mock.patch(
                    'apps.installations.selectors_lot._numeros_du_chantier', return_value=numeros), \
                    mock.patch('apps.installations.models.ComponentSerial.objects'), \
                    mock.patch('apps.sav.selectors.equipements_series_du_chantier', return_value=[]):
                servi = intervention_pdf._consommation_payload(iv)
                self.assertEqual([li['quantite_utilisee'] for li in servi], attendu)
                self.assertEqual([li['variance'] for li in servi],
                                 [a - li['quantite_prevue'] for a, li in zip(attendu, servi)])
                self.assertNotIn(3, poses_au_plus(iv.installation, produits.values()))

    def test_rentree_au_depot_suit_la_regle_de_ma_journee(self):
        """Rejeu du lot 4 : journée finie, intervention encore « Sur site »."""
        from datetime import timedelta
        from django.utils import timezone
        from apps.installations.serializers_gps import InterventionGpsChampsMixin
        maintenant = timezone.now()
        jour = timezone.localdate(maintenant)
        for statut, retour, prevue, attendu in (
                ('sur_site', maintenant, jour, True), ('en_route', maintenant, jour, True),
                ('sur_site', None, jour, False), ('terminee', maintenant, jour, False),
                ('sur_site', maintenant, jour + timedelta(days=1), False)):
            iv = SimpleNamespace(statut=statut, retour_depot_le=retour, date_prevue=prevue)
            self.assertIs(InterventionGpsChampsMixin().get_rentree_au_depot(iv), attendu)

    def _html(self, **contexte):
        return intervention_pdf._render_html('compte_rendu_intervention.html', {
            'photos': {}, 'serials': [], 'consommation': [], 'reserves': [],
            'signature': None, 'equipe': '', 'photos_non_reproduites': 0, **contexte})

    def test_le_pdf_ne_dit_que_ce_qui_est_vrai(self):
        self.assertNotIn('Matériel réellement consommé', self._html())
        self.assertIn('Matériel réellement consommé', self._html(
            consommation=self._payload(True), consommation_du_bureau=True))
        self.assertIn('Aucune photo enregistrée', self._html())
        avec = self._html(photos_non_reproduites=7)
        self.assertIn('7 photos non reproduites', avec)
        self.assertNotIn('Aucune photo enregistrée', avec)

    def test_le_client_ne_lit_ni_le_prevu_ni_la_justification(self):
        ligne = SimpleNamespace(
            produit_id=None, designation='Câble 6 mm²', hors_nomenclature=True,
            quantite_prevue=50, quantite_utilisee=60, variance=10,
            justification='Erreur de métré du bureau')
        iv = SimpleNamespace(consommation=SimpleNamespace(
            valide=True, lignes=SimpleNamespace(select_related=lambda *a: [ligne])))
        servies = intervention_pdf._consommation_payload(iv, public=True)
        self.assertEqual(servies, [{'designation': 'Câble 6 mm²', 'quantite_utilisee': 60}])
        client = self._html(consommation=servies)
        self.assertIn('Matériel posé', client)
        bureau = self._html(consommation=intervention_pdf._consommation_payload(iv),
                            consommation_du_bureau=True)
        for mot in ('Prévu</th>', 'Justification', 'Erreur de métré', 'hors devis'):
            self.assertNotIn(mot, client)
            self.assertIn(mot, bureau)

    def test_photo_hors_creneau_comptee_jamais_publiee(self):
        def piece(pk, mime):
            return SimpleNamespace(pk=pk, id=pk, mime=mime)
        pieces = {'': [piece(1, 'image/jpeg'), piece(2, 'application/pdf')],
                  'chantier_nettoye': [piece(3, 'image/png')]}
        with mock.patch.object(field_services, 'photos_by_slot', return_value=pieces), \
                mock.patch.object(field_services, 'active_shotlist', return_value=[]):
            groupes, non_reproduites = intervention_pdf._photos_payload_embarquees(
                SimpleNamespace(company=None))
        self.assertEqual((sum(map(len, groupes.values())), non_reproduites), (0, 2))


class _Socle(TestCase):
    def setUp(self):
        self.company = Company.objects.create(slug='rejeu-l4b', nom='Rejeu L4B')
        call_command('init_roles', verbosity=0)
        self.comptes = {nom: User.objects.create_user(
            username=f'l4b-{nom}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom=nom)) for nom in PROFILS}
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-L4B',
            client=Client.objects.create(company=self.company, nom='Berrada'),
            created_by=self.comptes['Directeur'],
            technicien_responsable=self.comptes['Technicien'])
        self.iv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE, date_prevue=date.today(),
            technicien=self.comptes['Technicien'],
            created_by=self.comptes['Directeur'])
        self.url = f'{BASE}/interventions/{self.iv.pk}/'

    def _api(self, nom):
        api = APIClient()
        api.force_authenticate(self.comptes[nom])
        return api


class LienDuRapportTests(_Socle):
    def _servi(self):
        api = self._api('Directeur')
        fiche, liste = api.get(self.url), api.get(f'{BASE}/interventions/')
        self.assertEqual((fiche.status_code, liste.status_code), (200, 200))
        lignes = liste.data['results'] if isinstance(liste.data, dict) else liste.data
        ligne = next(x for x in lignes if x['id'] == self.iv.pk)
        self.assertIs(ligne['peut_partager_rapport'], True)
        self.assertIs(ligne['rapport_partageable'], fiche.data['rapport_partageable'])
        return fiche.data['rapport_partageable']

    def test_lien_refuse_avant_la_fin_puis_donne(self):
        api = self._api('Directeur')
        self.assertIs(self._servi(), False)
        r = api.get(f'{self.url}lien-rapport/')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('Terminez d', str(r.data['detail']))
        self.iv.refresh_from_db()
        self.assertFalse(self.iv.lien_rapport_token)
        Intervention.objects.filter(pk=self.iv.pk).update(statut=Statut.TERMINEE)
        self.assertIs(self._servi(), True)
        r = api.get(f'{self.url}lien-rapport/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data['token'])

    def test_couper_un_lien_reste_possible_apres_annulation(self):
        self.iv.ensure_lien_rapport_token()
        Intervention.objects.filter(pk=self.iv.pk).update(annulee=True)
        r = self._api('Directeur').post(f'{self.url}couper-lien-rapport/')
        self.assertEqual(r.status_code, 200, r.data)
        self.iv.refresh_from_db()
        self.assertFalse(self.iv.lien_rapport_token)


class ConsommationDuClientTests(_Socle):
    """ACHT1910 — ouvrir l'onglet « Consommé » ne fait rien lire au client."""

    def _pages(self):
        rendus = []

        def capter(html):
            rendus.append(html)
            return b'%PDF-test'
        jeton = Intervention.objects.get(pk=self.iv.pk).ensure_lien_rapport_token()
        public = f'/api/django/public/installations/intervention-rapport/{jeton}/'
        page = APIClient().get(public)
        self.assertEqual(page.status_code, 200, page.content)
        with mock.patch.object(intervention_pdf, '_html_to_pdf', side_effect=capter):
            self.assertEqual(APIClient().get(f'{public}pdf/').status_code, 200)
            self.assertEqual(
                self._api('Directeur').get(f'{self.url}compte-rendu/').status_code, 200)
        self.assertEqual(len(rendus), 2)
        return page.data['consommation'], rendus

    def test_rien_avant_la_validation_puis_les_quantites_validees(self):
        Installation.objects.filter(pk=self.inst.pk).update(
            bom=[{'produit_id': None, 'designation': 'Rails du toit', 'quantite': 216}])
        Intervention.objects.filter(pk=self.iv.pk).update(statut=Statut.TERMINEE)
        r = self._api('Directeur').get(f'{self.url}consommation/')
        self.assertEqual(r.status_code, 200, r.data)
        # Le bureau garde sa lecture : le prévu pré-rempli, à corriger.
        self.assertEqual([li['designation'] for li in r.data['lignes']], ['Rails du toit'])
        servies, rendus = self._pages()
        self.assertEqual(servies, [])
        for html in rendus:
            self.assertNotIn('Rails du toit', html)
        cons = field_capture.ensure_consommation(Intervention.objects.get(pk=self.iv.pk))
        type(cons).objects.filter(pk=cons.pk).update(valide=True)
        # Un écart (200 posés pour 216 prévus) : sans écart, le PDF du bureau
        # n'imprime pas la justification.
        cons.lignes.update(justification='Erreur de métré du bureau',
                           quantite_utilisee=200)
        servies, rendus = self._pages()
        self.assertEqual([(li['designation'], set(li)) for li in servies],
                         [('Rails du toit', {'designation', 'quantite_utilisee'})])
        for html in rendus:
            self.assertIn('Rails du toit', html)
        self.assertEqual(['Erreur de métré' in html for html in rendus], [False, True])


class DevisAccepteOuSigneTests(_Socle):
    def test_signe_ne_se_dit_que_si_le_client_a_signe(self):
        from apps.installations.suivi_client import _etapes, nouvelles
        from apps.ventes.models import Devis, DevisSignature
        devis = Devis.objects.create(
            company=self.company, reference='DEV-L4B', client=self.inst.client,
            statut=Devis.Statut.ACCEPTE, created_by=self.comptes['Directeur'])
        Installation.objects.filter(pk=self.inst.pk).update(
            devis=devis, date_signature=date(2026, 12, 1))

        def dit():
            etapes = _etapes(Installation.objects.get(pk=self.inst.pk))[1]
            return etapes[0]['libelle'], [n['texte'] for n in nouvelles(etapes)]
        accepte = ('Devis accepté', ['Votre devis est accepté.'])
        self.assertEqual(dit(), accepte)
        # « Accepter » au bureau range une preuve sans consentement du client.
        preuve = DevisSignature.objects.create(
            company=self.company, devis=devis, signataire_nom='Berrada',
            signed_at=timezone.now())
        self.assertEqual(dit(), accepte)
        DevisSignature.objects.filter(pk=preuve.pk).update(consentement_explicite=True)
        self.assertEqual(dit(), ('Devis signé', ['Votre devis est signé.']))


class CompteRenduAuBureauTests(_Socle):
    def test_le_technicien_lit_la_phrase_du_compte_rendu(self):
        """P48-04 — mutant : la phrase générale ⇒ échec. Droits inchangés."""
        r = self._api('Technicien').patch(
            self.url, {'compte_rendu': 'Pose finie.'}, format='json')
        self.assertEqual(r.status_code, 403, r.data)
        self.assertEqual((r.data['detail'], r.data['code']),
                         (MESSAGE_COMPTE_RENDU_AU_BUREAU, 'droit_manquant'))
        r = self._api('Technicien').patch(
            self.url, {'date_prevue': '2027-01-05'}, format='json')
        self.assertEqual((r.status_code, r.data['detail']), (403, GESTES_AU_BUREAU['redater']))
        r = self._api('Technicien').post(
            f'{self.url}noter/', {'body': 'Pose finie.'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        r = self._api('Responsable').patch(
            self.url, {'compte_rendu': 'Pose finie.'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)


class SonDeLaReceptionTests(_Socle):
    def test_qui_lit_la_reception_entend_le_son(self):
        """P410-01 — l'adresse servie s'ouvre pour CHAQUE compte qui la reçoit,
        Admin Ventes et technicien d'une autre intervention compris. Mutant :
        servir l'adresse de l'intervention ⇒ échec (403, 404)."""
        son = Attachment.objects.create(
            company=self.company, content_type=ContentType.objects.get_for_model(Intervention),
            object_id=self.iv.pk, file_key='test/son.webm', filename='son.webm', size=3,
            mime='audio/webm')
        memo = VoiceMemo.objects.create(
            company=self.company, intervention=self.iv, audio=son,
            transcript='Goulotte à refixer.', created_by=self.comptes['Directeur'])
        Reserve.objects.create(company=self.company, intervention=self.iv, memo=memo,
                               description='Goulotte')

        def entend(nom):
            api = self._api(nom)
            r = api.get(f'{BASE}/chantiers/{self.inst.pk}/reception/')
            self.assertEqual(r.status_code, 200, (nom, r.data))
            servi = r.data['reserves'][0]['memo']
            self.assertIs(servi['audio_reserve'], False, nom)
            with mock.patch('apps.records.storage.fetch_attachment', return_value=(b'son', None)):
                self.assertEqual(api.get(servi['url']).status_code, 200, nom)
        for nom in PROFILS:
            entend(nom)
        # Technicien du chantier, mais pas de cette intervention.
        Intervention.objects.filter(pk=self.iv.pk).update(technicien=None)
        entend('Technicien')


class JourneeDuMembreTests(_Socle):
    def test_le_retour_au_depot_termine_aussi_la_journee_du_membre(self):
        """Mutant : ne regarder que le technicien désigné ⇒ échec (``None``)."""
        membre = User.objects.create_user(
            username='l4b-membre', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom='Technicien'))
        retour = timezone.now()
        Intervention.objects.filter(pk=self.iv.pk).update(retour_depot_le=retour)
        jour = timezone.localdate(retour)
        lire = gps_tracking_service.journee_terminee_le
        self.assertIsNone(lire(self.company, membre, jour=jour))
        self.iv.equipe.add(membre)
        self.assertEqual(lire(self.company, membre, jour=jour), retour)
        self.assertEqual(lire(self.company, self.comptes['Technicien'], jour=jour), retour)


class SaisieDuJourDuClicTests(SimpleTestCase):
    """Une date réelle saisie le jour même du clic est retenue ; la date que le
    clic remplit seul ne l'est pas (journal : l'estampille suit le statut)."""

    CHAMPS = {'Installé': 'date_pose_reelle', 'Réceptionné': 'date_reception'}

    def _clics(self, *lignes):
        from apps.installations.jours_reels import _jours_estampilles
        quand = timezone.now()
        return _jours_estampilles(
            [(1, champ, valeur, quand) for champ, valeur in lignes], self.CHAMPS)

    def test_date_remplie_par_le_clic_n_est_pas_une_saisie(self):
        jour = timezone.localdate()
        clics = self._clics(('statut', 'Installé'), ('date_pose_reelle', jour.isoformat()))
        self.assertEqual(clics, {(1, 'date_pose_reelle', jour)})

    def test_date_saisie_avant_le_clic_du_meme_jour_est_retenue(self):
        jour = timezone.localdate()
        clics = self._clics(('date_pose_reelle', jour.isoformat()), ('statut', 'Installé'))
        self.assertEqual(clics, set())

    def test_saisie_d_un_autre_champ_ne_prouve_rien(self):
        jour = timezone.localdate()
        clics = self._clics(('date_reception', jour.isoformat()), ('statut', 'Installé'))
        self.assertEqual(clics, {(1, 'date_pose_reelle', jour)})

    def _compte_rendu(self, lignes, **champs):
        from unittest.mock import patch

        from apps.installations.jours_reels import jour_du_compte_rendu
        interv = SimpleNamespace(pk=7, company_id=1, **{
            'arrivee_site_le': None, 'date_realisee': None, **champs})
        cible = 'apps.installations.jours_reels.InterventionActivity.objects'
        with patch(cible) as objets:
            objets.filter.return_value.order_by.return_value.values_list.return_value = [
                (7, champ, valeur, timezone.now()) for champ, valeur in lignes]
            return jour_du_compte_rendu(interv)

    def test_compte_rendu_clic_arrivee_saisie(self):
        jour = timezone.localdate()
        valide = str(Intervention.Statut.VALIDEE.label)
        saisie = ('date_realisee', jour.isoformat())
        self.assertIsNone(self._compte_rendu(
            [('statut', valide), saisie], date_realisee=jour))
        self.assertEqual(self._compte_rendu(
            [saisie, ('statut', valide)], date_realisee=jour), jour.isoformat())
        arrivee = timezone.now() - timedelta(days=8)
        self.assertEqual(
            self._compte_rendu([], date_realisee=jour, arrivee_site_le=arrivee),
            timezone.localtime(arrivee).date().isoformat())
        self.assertIsNone(self._compte_rendu([]))


class ChantiersPosesEntreTests(TestCase):
    """``selectors_lot.chantiers_poses_entre`` : le filtre par plage porte sur
    la date de pose qui fait foi, pas sur la colonne ``date_pose_prevue``."""

    setUp = tests_synthese_chantiers.SyntheseChantiersTests.setUp
    _chantier = tests_synthese_chantiers.SyntheseChantiersTests._chantier

    def test_plage_sur_la_date_de_pose_qui_fait_foi(self):
        """Échouerait avec un filtre sur la colonne : elle retiendrait le
        chantier replanifié hors plage et l'estampillé, et manquerait celui
        dont seule l'intervention tombe dans la plage."""
        from apps.installations.selectors_lot import chantiers_poses_entre
        dedans = self.jour + timedelta(days=2)
        dehors = self.jour + timedelta(days=30)
        replanifie = self._chantier(date_pose_prevue=dedans)
        avancee = self._chantier(date_pose_prevue=dehors)
        for chantier, jour in ((replanifie, dehors), (avancee, dedans)):
            Intervention.objects.create(
                company=self.company, installation=chantier,
                type_intervention='pose', date_prevue=jour)
        saisi = self._chantier(date_pose_prevue=dedans)
        self._chantier(date_pose_prevue=dedans, custom_data={'date_pose_estampillee': str(dedans)})
        chantiers = Installation.objects.filter(company=self.company).order_by('pk')
        with self.assertNumQueries(2):
            lus = chantiers_poses_entre(
                chantiers, self.jour, self.jour + timedelta(days=7), self.jour)
        self.assertEqual([(i.pk, d) for i, d in lus],
                         [(avancee.pk, dedans), (saisi.pk, dedans)])


class DureeEtDocumentsTests(SimpleTestCase):
    """Rejeu 2 du lot 4 — sans base : la durée des jours planifiés, et les
    mêmes documents dans l'aperçu que chez le client."""

    def test_la_duree_est_celle_des_jours_au_planning(self):
        from datetime import date
        from types import SimpleNamespace as N
        from unittest import mock

        from apps.installations.suivi_client import _duree_jours
        inst = N(pk=80, company=None, duree_pose_jours=None)
        mardi, mercredi = date(2026, 12, 29), date(2026, 12, 30)
        with mock.patch('apps.installations.selectors_lot.jours_de_pose_par_chantier',
                        return_value={80: ([mardi], None)}) as lus:
            self.assertEqual(_duree_jours(inst, mardi, mercredi), 1)
            self.assertEqual(_duree_jours(inst, mardi, mercredi, faite=True), 2)
            lus.return_value = {}
            self.assertEqual(_duree_jours(inst, mardi, mercredi), 2)

    def test_l_apercu_annonce_les_documents_du_client_avant_son_lien(self):
        from datetime import date
        from types import SimpleNamespace as N
        from unittest import mock

        from apps.installations import suivi_client
        inst = N(pk=68, company=None, devis_id=4, annule=False)
        vente = {'devis_id': 4, 'date_acceptation': None, 'acompte_le': date(2026, 12, 2)}
        with mock.patch('apps.ventes.selectors_portail.documents_du_chantier', return_value=vente), \
                mock.patch('apps.installations.prochaine_action.voit_montants_vente', return_value=True), \
                mock.patch.object(suivi_client, '_jeton_servi', return_value=None):
            bureau = suivi_client._documents_de_la_vente(inst, None, None, '2026-12-01')
            client = suivi_client._documents_de_la_vente(inst, None, 'abc', '2026-12-01')
            inst.annule = True
            self.assertEqual(suivi_client._documents_de_la_vente(inst, None, None, None), [])
        self.assertEqual([(d['libelle'], d['date']) for d in bureau],
                         [(d['libelle'], d['date']) for d in client])
        self.assertEqual(len(bureau), 2)
        self.assertEqual({d['url'] for d in bureau}, {None})
        self.assertNotIn(None, {d['url'] for d in client})


class MessagesDeReceptionTests(SimpleTestCase):
    """D-CHL5-43 — sans base : les messages que la Réception tient prêts."""

    NUMERO = '0661234567'
    RESERVES = [
        {'id': 1, 'statut': 'ouverte', 'retrait': None, 'description': 'Goulotte à refixer'},
        {'id': 2, 'statut': 'resolue', 'retrait': None,
         'description': 'Coffret rayé, remise de 500 DH accordée'},
        {'id': 3, 'statut': 'resolue', 'retrait': {'motif': 'doublon'}, 'description': 'Doublon'},
    ]

    def _lire(self, numero=NUMERO, joignable=True, ecrit=True, appel='Mme Alaoui', annule=False,
              signe=False, pieces=(), lien=None):
        with mock.patch('apps.crm.selectors.peut_contacter',
                        return_value=joignable) as garde, \
                mock.patch.object(whatsapp_client, 'numero_du_chantier', return_value=numero), \
                mock.patch('apps.installations.permissions.peut_ecrire_au_client',
                           return_value=ecrit), \
                mock.patch('apps.installations.suivi_client._salutation',
                           return_value={'appel': appel}), \
                mock.patch('apps.installations.selectors_recette.pv_reception_signe',
                           return_value=signe), \
                mock.patch('apps.installations.services.assemble_handover_pieces',
                           return_value={'pieces': pieces}), \
                mock.patch.object(whatsapp_client, '_lien_du_dossier', return_value=lien):
            lu = whatsapp_client.messages_de_reception(
                SimpleNamespace(annule=annule), self.RESERVES, None)
        self.assertLessEqual(garde.call_count, 1)
        return lu

    def test_seule_la_reserve_levee_a_un_message_sans_montant(self):
        lu = self._lire()
        self.assertIsNone(lu['motif'])
        self.assertEqual([m['reserve'] for m in lu['reserves_levees']], [2])
        adresse, texte = unquote(lu['reserves_levees'][0]['wa_url']).split('?text=')
        self.assertEqual(adresse, 'https://wa.me/212661234567')
        self.assertTrue(texte.startswith('Bonjour Mme Alaoui, le point noté'), texte)
        self.assertIn('Coffret rayé', texte)
        self.assertNotIn('500', texte)
        sans_nom = unquote(self._lire(appel=None)['reserves_levees'][0]['wa_url'])
        self.assertIn('?text=Bonjour, le point', sans_nom)

    def test_sans_contact_possible_un_motif_et_aucun_lien(self):
        from apps.crm.selectors import MOTIF_CONTACT_REFUSE
        for numero, joignable, motif in (
                (self.NUMERO, False, MOTIF_CONTACT_REFUSE),
                (None, True, whatsapp_client.MOTIF_SANS_NUMERO),
                ('12', True, whatsapp_client.MOTIF_NUMERO_INUTILISABLE)):
            self.assertEqual(self._lire(numero, joignable), {
                'motif': motif, 'reserves_levees': [], 'dossier': None})

    def test_rien_sans_le_droit_d_ecrire_ni_sur_un_chantier_annule(self):
        self.assertIsNone(self._lire(ecrit=False))
        self.assertIsNone(self._lire(annule=True))

    def test_dossier_pret_apres_la_signature_et_complet_seulement(self):
        """D-CHL5-44."""
        self.assertIsNone(self._lire()['dossier'])
        absente = {'libelle': 'Garanties', 'obligatoire': True, 'present': False}
        manque = self._lire(signe=True, pieces=[
            absente, {**absente, 'libelle': 'Accès', 'obligatoire': False}])['dossier']
        self.assertEqual(manque, {'wa_url': None, 'motif': 'il manque au dossier : Garanties'})
        for lien, fin in ((None, 'souhaitez le recevoir.'),
                          ('https://erp.example/portail/client', 'example/portail/client')):
            pret = self._lire(signe=True, pieces=[{**absente, 'present': True}], lien=lien)
            texte = unquote(pret['dossier']['wa_url'])
            self.assertIn('votre dossier est prêt', texte)
            self.assertTrue(texte.endswith(fin), texte)

    def test_le_lien_du_dossier_est_un_lien_que_le_client_ouvre_deja(self):
        """D-CHL5-47 — jamais un document à montants sur un lien sans compte."""
        inst = SimpleNamespace(company_id=1, client_id=2)
        a_montants, muet = [{'url': '/devis-signe/'}], [{'url': None}]
        for acces, jeton, docs, attendu in (
                (True, 'abc', a_montants, '/portail/client'),
                (None, 'abc', a_montants, None),
                (False, 'abc', muet, '/intervention/abc'),
                (None, 'abc', [], '/intervention/abc'),
                (None, None, [], None)):
            with mock.patch('apps.portail.selectors.acces_portail_client', return_value=acces), \
                    mock.patch('apps.installations.suivi_client._jeton_servi',
                               return_value=jeton), \
                    mock.patch('apps.installations.suivi_client._documents_de_la_vente',
                               return_value=docs), \
                    mock.patch('apps.installations.field_services.url_page_client',
                               side_effect=lambda chemin, _: chemin):
                self.assertEqual(whatsapp_client._lien_du_dossier(inst, None), attendu)


class AccesClientDepuisLaReceptionTests(SimpleTestCase):
    """D-CHL5-46 — sans base : l'état dit au bureau, et le geste."""

    def _bloc(self, acces, admin=True, bureau=True, client_id=2):
        from apps.installations.remise_client import acces_du_client
        with mock.patch('apps.portail.selectors.acces_portail_client', return_value=acces), \
                mock.patch('apps.installations.permissions.peut_ecrire_au_client',
                           return_value=bureau):
            return acces_du_client(SimpleNamespace(company_id=1, client_id=client_id),
                                   SimpleNamespace(is_admin_role=admin))

    def test_le_bouton_seulement_pour_l_administrateur_et_sans_acces(self):
        self.assertEqual(self._bloc(None), {'etat': 'absent', 'peut_creer': True})
        self.assertEqual(self._bloc(None, admin=False), {'etat': 'absent', 'peut_creer': False})
        self.assertEqual(self._bloc(True), {'etat': 'actif', 'peut_creer': False})
        self.assertEqual(self._bloc(False), {'etat': 'retire', 'peut_creer': False})
        self.assertIsNone(self._bloc(None, admin=False, bureau=False))
        self.assertIsNone(self._bloc(None, client_id=None))

    def _creer(self, etat, admin=True, **service):
        from rest_framework.test import APIRequestFactory, force_authenticate

        from apps.installations.views.commissioning import CreerAccesClientView
        requete = APIRequestFactory().post('/', {}, format='json')
        force_authenticate(requete, SimpleNamespace(is_authenticated=True, is_admin_role=admin))
        chantier = SimpleNamespace(company='societe', client_id=2)
        with mock.patch.object(CreerAccesClientView, '_chantier', return_value=chantier), \
                mock.patch('apps.installations.remise_client.acces_du_client',
                           return_value={'etat': etat}), \
                mock.patch('apps.portail.services.provisionner_compte_portail_client',
                           **service) as cree:
            return CreerAccesClientView.as_view()(requete, pk=1), cree

    def test_la_creation_passe_par_le_service_du_portail(self):
        r, cree = self._creer('absent', return_value=(object(), True, False))
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIn('identifiants non envoyés', r.data['detail'])
        cree.assert_called_once_with('societe', 2, avec_envoi=True)

    def test_refus_droit_sans_email_et_acces_retire(self):
        from apps.portail.services import ProvisionnementSansEmail
        r, cree = self._creer('absent', admin=False)
        self.assertEqual((r.status_code, cree.call_count), (403, 0))
        r, cree = self._creer('retire')
        self.assertEqual((r.status_code, cree.call_count), (409, 0))
        r, _ = self._creer('absent', side_effect=ProvisionnementSansEmail('Sans e-mail'))
        self.assertEqual((r.status_code, str(r.data['detail'])), (409, 'Sans e-mail'))


class DevisSigneSansOnduleurTests(SimpleTestCase):
    """Garde du lot 4, m1 : la page du client propose « Devis signé », et un
    devis de pompage (aucun onduleur) répondait 404."""

    def _lire(self, *effets):
        from apps.ventes import selectors_portail
        devis = SimpleNamespace(pk=80, reference='DEV-80', statut='accepte', signature=None,
                                pdf_render_meta=None)
        with mock.patch.object(selectors_portail, '_devis_signe_du_chantier', return_value=devis), \
                mock.patch('apps.ventes.quote_engine.generate_premium_devis_pdf',
                           side_effect=effets) as moteur, \
                mock.patch('apps.ventes.utils.pdf.download_pdf', return_value=b'%PDF') as lu:
            return selectors_portail.pdf_devis_signe(80, None), moteur, lu

    def test_le_format_une_page_repond(self):
        refus = ValueError("Devis DEV-80 : aucune option ne contient d'onduleur — "
                           'génération du PDF à options refusée (règle de sécurité).')
        rendu, moteur, lu = self._lire(refus, 'une-page.pdf')
        self.assertEqual(rendu, (b'%PDF', 'Devis_DEV-80.pdf'))
        lu.assert_called_once_with('une-page.pdf')
        premier, second = (a.args[1] for a in moteur.call_args_list)
        self.assertEqual(second, {**premier, 'pdf_mode': 'onepage'})

    def test_un_autre_refus_n_est_pas_contourne(self):
        with self.assertRaisesRegex(ValueError, 'aucun repli'):
            self._lire(ValueError('aucun repli legacy pour un devis commercial'))


class ProchainPassageTests(SimpleTestCase):
    """Rejeu final, P1 — la visite annoncée est choisie une fois, sur le
    chantier : jamais celle du lien, jamais un jour que la pose dit déjà."""

    JOUR = date(2026, 12, 25)

    def _dit(self, visites, **periode):
        from apps.installations.suivi_client import passage_a_annoncer
        periode = {'debut': None, 'fin': None, 'faite': False, 'en_cours': {}, **periode}
        choisie = passage_a_annoncer(visites, periode, self.JOUR)
        return choisie and choisie.pk

    def _visite(self, pk, jour, genre='pose', statut=Statut.A_PREPARER, **champs):
        return SimpleNamespace(**{**dict(
            pk=pk, date_prevue=jour, type_intervention=genre, statut=statut, date_realisee=None,
            arrivee_site_le=None, fenetre_debut=None, fenetre_fin=None), **champs})

    def test_la_visite_annoncee_dit_son_objet(self):
        from apps.installations import suivi_client
        periode = {'debut': None, 'fin': None, 'faite': False, 'en_cours': {}}
        for genre, annonce in (('raccordement', 'Raccordement prévu'), ('pose', 'Pose prévue'),
                               ('mise_en_service', 'Mise en service prévue'), ('controle', 'Contrôle prévu')):
            visite = Intervention(pk=1, date_prevue=self.JOUR, type_intervention=genre)
            with mock.patch.object(Intervention.objects, 'filter', return_value=[visite]), \
                    mock.patch.object(suivi_client, 'aujourd_hui_local', return_value=self.JOUR):
                dit = suivi_client._prochain_passage(SimpleNamespace(company_id=1), periode)
            self.assertEqual((dit['libelle'], dit['annonce']), (str(Intervention.Type(genre).label), annonce))

    def test_pose_planifiee_en_cours_faite(self):
        dimanche, lundi = date(2026, 12, 27), date(2026, 12, 28)
        pose = self._visite(1, dimanche)
        controle = self._visite(2, lundi, 'controle')
        # Fiche 70 : la pose du 27 est déjà dite, la visite du 28 est annoncée.
        self.assertEqual(self._dit([pose, controle], debut=dimanche, fin=dimanche), 2)
        self.assertIsNone(self._dit([pose], debut=dimanche, fin=dimanche))
        # Pose commencée : ses jours restants sont dits par la pose.
        commencee = {'debut': date(2026, 12, 23), 'fin': lundi, 'en_cours': {'debut_pose': date(2026, 12, 23)}}
        self.assertIsNone(self._dit([pose], **commencee))
        self.assertEqual(self._dit([pose, controle], **commencee), 2)
        pose.fenetre_debut = 8  # une heure promise se dit
        self.assertEqual(self._dit([pose, controle], **commencee), 1)
        # Chantier réceptionné : toute visite à venir se dit, sinon rien.
        faite = {'debut': date(2026, 12, 10), 'fin': date(2026, 12, 11), 'faite': True}
        self.assertEqual(self._dit([controle], **faite), 2)
        self.assertIsNone(self._dit([], **faite))

    def test_ni_passee_ni_commencee_ni_faite(self):
        lundi = date(2026, 12, 28)
        self.assertIsNone(self._dit([
            self._visite(1, date(2026, 12, 24), 'controle'),
            self._visite(2, lundi, 'controle', Statut.TERMINEE),
            self._visite(3, lundi, 'controle', Statut.SUR_SITE),
            self._visite(4, lundi, 'controle', date_realisee=self.JOUR)]))
        en_route = self._visite(5, self.JOUR, statut=Statut.EN_ROUTE)
        self.assertEqual(self._dit([en_route], debut=self.JOUR, fin=self.JOUR), 5)


class ResteAChargerTests(SimpleTestCase):
    """Rejeu final, P3/P4 — « À charger » : prévu moins déjà parti, jamais la
    quantité du devis recopiée par la préparation de chaque jour."""

    def _lire(self, prevu, parti, *preparations):
        from apps.installations.materiel_chantiers import _restes_prepares
        ivs = [SimpleNamespace(pk=n, installation_id=73) for n in range(len(preparations))]
        lignes = {n: [SimpleNamespace(
            designation=f'Article {pid}', quantite_requise=q, produit_id=pid, charge=charge,
            produit=SimpleNamespace(unite_stock='')) for pid, q, charge in lot]
            for n, lot in enumerate(preparations)}
        lu = _restes_prepares(lignes, ivs, {73: prevu}, {73: parti})
        return [([ligne[1] for ligne in liste], source) for liste, source in lu.values()]

    def test_le_reste_et_jamais_le_total_du_devis(self):
        self.assertEqual(self._lire({1: 216}, {1: 96}, [(1, 216, False)]), [([120], 'preparation')])
        # Deux équipes préparées le même jour ne chargent pas deux fois le reste.
        self.assertEqual(self._lire({1: 216}, {1: 96}, [(1, 100, False)], [(1, 216, False)]),
                         [([100], 'preparation'), ([20], 'preparation')])

    def test_une_liste_vide_dit_sa_raison(self):
        self.assertEqual(self._lire({1: 216}, {1: 222}, [(1, 216, False)]), [([], 'deja_sorti')])
        self.assertEqual(self._lire({1: 216}, {}, [(1, 216, True)]), [([], 'charge')])
        self.assertEqual(self._lire({}, {}, []), [([], 'a_renseigner')])


class ClotureNonSoldeeTests(SimpleTestCase):
    """Rejeu final, P3 — chantier 82 : clôturer n'efface pas l'argent dû."""

    def _chantier(self, statut='receptionne', devis='accepte', annule=False):
        return SimpleNamespace(
            pk=82, annule=annule, company_id=1, devis_id=4, statut=statut, Statut=Installation.Statut,
            canonical_statut=Installation.canonical_statut,
            devis=SimpleNamespace(company_id=1, statut=devis, factures=SimpleNamespace(all=list)))

    def test_le_chantier_cloture_garde_tout_son_reste(self):
        from decimal import Decimal
        from apps.installations.synthese_chantiers import _reste_sans_tranche
        etat = {'reste_a_payer_ttc': '45000.00', 'factures': []}
        acompte = Decimal('13500')
        for statut, devis, attendu in (('cloture', 'accepte', '31500'), ('receptionne', 'accepte', '31500'),
                                       ('cloture', 'refuse', '0'), ('installe', 'accepte', '0')):
            c = self._chantier(statut, devis)
            tranches = [{'montant': Decimal('45000')}]
            self.assertEqual(_reste_sans_tranche(c, c.devis, etat, tranches, acompte), Decimal(attendu),
                             (statut, devis))


class MessagesDuRejeuFinalTests(SimpleTestCase):
    def test_le_stock_n_a_bouge_que_si_un_mouvement_le_dit(self):
        iv = SimpleNamespace(installation=SimpleNamespace(reference='CH-1'))
        cons = SimpleNamespace(valide=False, company=None, intervention=iv, intervention_id=9)
        self.assertIsNone(field_capture.references_sorties(cons))
        cons.valide = True
        with mock.patch('apps.stock.selectors_wms.mouvements_par_references') as lus, \
                mock.patch('apps.stock.services.mouvement_type_sortie', return_value='sortie'):
            sortis = lus.return_value.filter
            sortis.return_value.values_list.return_value = [3, 3, 5]
            self.assertEqual(field_capture.references_sorties(cons), 2)
            self.assertEqual(sortis.call_args.kwargs, {
                'type_mouvement': 'sortie', 'quantite__gt': 0,
                'note': 'Consommation réelle intervention 9 (CH-1)'})
            sortis.return_value.values_list.return_value = []
            self.assertEqual(field_capture.references_sorties(cons), 0)

    def test_la_fiche_compte_les_documents_de_la_page_du_client(self):
        from apps.installations import suivi_client
        with mock.patch.object(suivi_client, '_documents_de_la_vente', return_value=[{}, {}]), \
                mock.patch.object(suivi_client, '_comptes_rendus', return_value=[{}]):
            self.assertEqual(suivi_client.nombre_de_documents_du_client(None), 3)


class SocieteDuLienTests(SimpleTestCase):
    """ACHT1932 — l'aperçu du lien partagé dit le nom de la société (profil),
    lu par ``frontend/nginx.conf`` ; lien non servi : le 404 neutre."""

    def _lire(self, chemin, interv, nom='Atlas "Solaire" & Fils'):
        from django.test import Client
        with mock.patch.object(public_views, '_intervention_du_lien_client', return_value=interv), \
                mock.patch.object(public_views, '_intervention_du_rapport', return_value=interv), \
                mock.patch.object(public_views.PublicApercuThrottle, 'allow_request', return_value=True), \
                mock.patch('apps.installations.suivi_client._societe', return_value={'nom': nom}):
            return Client().get(f'/api/django/public/installations/{chemin}/{"j" * 32}/societe/', HTTP_HOST='localhost')

    def test_nom_echappe_pour_les_deux_liens(self):
        for chemin in ('intervention', 'intervention-rapport'):
            r = self._lire(chemin, SimpleNamespace(company=None))
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.content.decode(), 'Atlas &quot;Solaire&quot; &amp; Fils — ')
            self.assertEqual(r['Cache-Control'], 'private, no-store')
            self.assertEqual(self._lire(chemin, SimpleNamespace(company=None), None).content, b'')
            self.assertEqual(self._lire(chemin, None).status_code, 404)
