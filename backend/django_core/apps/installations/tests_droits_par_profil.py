"""Droits par profil sur les routes des chantiers, un test par route.

Routes sœurs : le Technicien ne crée d'interventions par aucune route sœur, une pose
n'échoit jamais à une personne absente (installateur par défaut, membre ajouté
à la main, ticket SAV, récurrence), ``mise-en-service`` marque son refus de
rang pour le Directeur, et chaque refus de rôle porte ``droit_manquant``."""
import datetime
from unittest import mock

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from authentication.models import Company
from core.dates import aujourd_hui_local

from apps.installations import services
from apps.installations.models import (
    Equipe, IndisponibiliteRessource, Installation, Intervention,
    RecurrenceIntervention,
)
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    CANONICAL_SYSTEM_ROLES, TECHNICIEN_PERMISSIONS,
)

User = get_user_model()
BASE = '/api/django/installations'
ENTETE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}


def _api(user):
    api = APIClient()
    api.force_authenticate(user)
    return api


class RefusNommeLeGesteTests(SimpleTestCase):
    """ACHT1979 — le refus au Technicien nomme le geste essayé, lui seul."""

    CAS = (
        ('annuler', {'motif': 'Pluie'}, 'Annuler une intervention est réservé'),
        ('destroy', {}, 'Supprimer une intervention est réservé'),
        ('confirmer_rdv', {'date_prevue': '2027-01-05'},
         "Changer la date d'une intervention est réservé"),
        ('replanifier_en_masse', {'jour': '2027-01-05'},
         "Changer la date d'une intervention est réservé"),
        ('partial_update', {'date_prevue': '2027-01-05', 'statut': 'en_route'},
         "Changer la date d'une intervention est réservé"),
        ('partial_update', {'statut': 'validee'}, 'Valider une intervention est réservé'),
        ('partial_update', {'technicien': 4}, 'Modifier une intervention est réservé'),
        ('create', {'type_intervention': 'pose'},
         'Créer ou planifier une intervention est réservé'),
    )

    def _phrase(self, action, corps):
        from apps.installations.views.intervention_liens import (
            InterventionReserveeAuBureauMixin,
        )
        vue = InterventionReserveeAuBureauMixin()
        vue.action, vue.permission_denied = action, mock.Mock()
        vue._refuser_au_terrain(mock.Mock(data=corps))
        return vue.permission_denied.call_args.kwargs['message']['detail']

    def test_chaque_refus_nomme_son_geste(self):
        for action, corps, debut in self.CAS:
            with self.subTest(action=action, corps=corps):
                self.assertTrue(self._phrase(action, corps).startswith(debut),
                                self._phrase(action, corps))

    def test_deux_gestes_dans_le_meme_envoi_sont_dits_tous_les_deux(self):
        phrase = self._phrase('partial_update', {
            'compte_rendu': 'Fini.', 'statut': 'validee', 'date_prevue': '2027-01-05'})
        for mot in ('Le compte rendu', 'Valider une', 'Changer la date'):
            self.assertIn(mot, phrase)

    def test_l_historique_dit_le_nom_du_creneau_pas_sa_cle(self):
        from apps.installations.field_services import libelle_creneau
        from apps.installations.serializers import InterventionActivitySerializer
        self.assertEqual([libelle_creneau(c) for c in ('chantier_nettoye', 'zone_onduleur_avant', 'coffret_ac')],
                         ['Chantier nettoyé', 'Emplacement onduleur (avant)', 'coffret ac'])
        champ = InterventionActivitySerializer().fields['body']
        for ecrit, lu in (
                ('Photo ajoutée — chantier_nettoye.', 'Photo ajoutée — Chantier nettoyé.'),
                ('Photo supprimée — zone_onduleur_avant — par Hamza Chef',
                 'Photo supprimée — Emplacement onduleur (avant) — par Hamza Chef'),
                ('Photo mise à la corbeille — zone_onduleur_avant — par Hamza Chef',
                 'Photo mise à la corbeille — Emplacement onduleur (avant) — par Hamza Chef'),
                ('Photo ajoutée.', 'Photo ajoutée.'), ('Une note de chantier_nettoye', 'Une note de chantier_nettoye')):
            self.assertEqual(champ.to_representation(ecrit), lu)
        self.assertIsNone(InterventionActivitySerializer().fields['user_nom'].to_representation(None))

    def test_une_ligne_sans_texte_est_declaree_au_schema(self):
        """Une modification de champ n'a pas de texte libre : ``body`` sort nul,
        le schéma doit le dire (constat d'api-fuzz sur ``historique/``)."""
        from drf_spectacular.drainage import get_override
        from apps.installations.models import InterventionActivity
        from apps.installations.serializers import InterventionActivitySerializer
        ligne = InterventionActivity(kind='modification', field='equipe', old_value='A', new_value='B')
        serialiseur = InterventionActivitySerializer(ligne)
        self.assertIsNone(serialiseur.data['body'])
        self.assertTrue(get_override(serialiseur.fields['body'], 'field').allow_null)

    def test_la_synchro_hors_ligne_nomme_le_geste_refuse(self):
        from apps.installations import droits_intervention, field_sync
        with mock.patch.object(field_sync, '_intervention'), mock.patch.object(
                droits_intervention, 'gere_les_interventions', return_value=False):
            with self.assertRaises(field_sync.FieldOpError) as refus:
                field_sync._h_terminer(None, mock.Mock(), {'statut': 'validee'})
        phrase = str(refus.exception)
        self.assertTrue(phrase.startswith('Valider une intervention est réservé'), phrase)
        self.assertNotIn('nnuler', phrase)

    def test_pv_signe_la_reserve_ne_se_modifie_plus_depuis_l_intervention(self):
        """RC7-3 — la règle de la fiche chantier, par la porte de l'équipe."""
        import contextlib
        from types import SimpleNamespace as N
        from apps.installations.views.intervention import InterventionViewSet
        from core.conflit_etat import ConflitEtat
        reserve = mock.MagicMock(description='Rayure', pk=7)
        type(reserve).objects = mock.Mock()
        type(reserve).objects.select_for_update().get.return_value = reserve
        reserve.retiree_le, reserve.statut = None, 'ouverte'
        reserves = mock.MagicMock()
        reserves.filter.return_value.first.return_value = reserve
        vue = InterventionViewSet()
        vue.get_object = lambda: N(
            pk=3, company=None, reserves=reserves, installation=N(pk=1, reference='CH-1', annule=False))
        requete = N(data={'reserve': 7, 'description': 'Autre texte'}, META={}, headers={},
                    user=N(is_authenticated=True, is_superuser=False, role_id=None, pk=2, role_legacy='responsable'))
        with mock.patch('django.db.transaction.atomic', contextlib.nullcontext), mock.patch(
                'apps.installations.selectors_recette.pv_reception_signe', return_value=True), mock.patch(
                'core.passe_outre.accorde', return_value=False), mock.patch(
                'apps.installations.views.intervention.ReserveSerializer'), mock.patch(
                'apps.installations.views.intervention_liens.description_ecrite', return_value='Autre texte'):
            with self.assertRaises(ConflitEtat) as refus:
                vue.modifier_reserve(requete, pk=3)
        self.assertIn('Le PV de réception est signé', str(refus.exception.detail))
        reserve.save.assert_not_called()


class ReservesEtMemosTests(SimpleTestCase):
    """Ce que l'écran annonce est ce que la route fera ; une réserve suit la
    même règle par la fiche du chantier et par l'intervention. Sans base."""

    @staticmethod
    def _requete(**data):
        from types import SimpleNamespace as N
        user = N(is_authenticated=True, is_superuser=False, role_id=None, pk=2, role_legacy='responsable')
        return N(data=data, META={}, headers={}, user=user)

    def test_la_corbeille_d_un_memo_suit_la_route(self):
        """Sans le droit d'écrire l'intervention : pas de corbeille, même sur
        un texte libre de tout montant ; la route n'est jugée qu'une fois."""
        from types import SimpleNamespace as N
        from apps.installations.models import VoiceMemo
        from apps.installations.serializers import VoiceMemoSerializer
        requete = self._requete()
        requete.parser_context = {'view': N(request=requete)}
        for ouverte, reserve, attendu in ((False, False, False), (True, False, True), (True, True, False)):
            memo = VoiceMemo(pk=1, transcript='Rail coupé au bon repère.')
            with self.subTest(ouverte=ouverte, reserve=reserve), mock.patch(
                    'apps.installations.views.intervention_liens.la_route_accepte',
                    return_value=ouverte) as route, mock.patch(
                    'core.texte_libre.reserve', return_value=reserve):
                champ = VoiceMemoSerializer(context={'request': requete}).fields['peut_supprimer']
                self.assertIs(champ.to_representation(memo), attendu)
                self.assertIs(champ.to_representation(memo), attendu)
                route.assert_called_once_with(requete.parser_context['view'], 'supprimer_memo', requete.user)

    def test_acht1965_chacun_ses_memos_le_bureau_tous(self):
        """D-CHL5-60 (b), sans montant en jeu. Mutant : ne regarder que les
        montants, ou laisser un mémo sans auteur à tous ⇒ échec."""
        from types import SimpleNamespace as N
        from apps.installations.models import VoiceMemo
        from apps.installations.views.intervention_liens import MESSAGE_MEMO_D_UN_AUTRE, refus_memo

        def compte(nom):
            return N(is_authenticated=True, is_superuser=False, pk=2, role_id=9, role=N(nom=nom))
        for nom, auteur, permis in (('Technicien', 2, True), ('Technicien', 7, False), ('Technicien', None, False),
                                    ('Responsable', 7, True), ('Directeur', None, True)):
            with self.subTest(nom=nom, auteur=auteur), mock.patch(
                    'core.texte_libre.reserve', return_value=False):
                refus = refus_memo(VoiceMemo(pk=1, created_by_id=auteur, transcript='Rail coupé.'), compte(nom))
                self.assertIs(refus is None, permis)
                if refus is not None:
                    self.assertEqual(str(refus.detail['detail']), MESSAGE_MEMO_D_UN_AUTRE)

    def _joindre_en_creant(self, piece, reservee=False):
        """``ajouter-reserve`` avec une photo ; ``piece`` : ce que rend la
        recherche parmi les images du chantier (``None`` : pas une des siennes)."""
        import contextlib
        from types import SimpleNamespace as N
        from apps.installations.views import intervention as vues
        vue = vues.InterventionViewSet()
        vue.get_object = lambda: N(
            pk=3, id=3, company=None, installation=N(pk=1), voice_memos=mock.Mock(), reserves=mock.Mock())
        images = mock.MagicMock()
        images.filter.return_value.first.return_value = piece
        with mock.patch('apps.installations.field_services.images_du_chantier', create=True,
                        return_value=images), mock.patch(
                'apps.records.models.Attachment.objects'), mock.patch(
                'authentication.models.CustomUser.objects'), mock.patch(
                'django.db.transaction.atomic', contextlib.nullcontext), mock.patch.object(
                vues, 'field_sync', mock.Mock(
                    FieldOpError=RuntimeError, rejeu_op_en_ligne=mock.Mock(return_value=None))), mock.patch(
                'core.texte_libre.reserve', return_value=reservee), mock.patch.object(
                vues, 'ReserveSerializer', return_value=N(data={})), mock.patch.object(
                vues.Reserve.objects, 'create') as cree:
            try:
                reponse = vue.ajouter_reserve(self._requete(description='Rayure', photo=51), pk=3)
            except Exception as refus:   # le refus est ce que le test regarde
                return refus, cree
        return reponse, cree

    def test_une_photo_d_un_autre_dossier_ne_se_joint_pas(self):
        refus, cree = self._joindre_en_creant(None)
        self.assertEqual(refus.status_code, 409, refus)
        self.assertEqual(str(refus.detail['detail']), 'Photo introuvable sur ce chantier.')
        cree.assert_not_called()

    def test_une_photo_reservee_au_bureau_ne_se_joint_pas(self):
        from types import SimpleNamespace as N
        piece = N(pk=51, annotation=N(caption='Refacturé 900 DH'))
        refus, cree = self._joindre_en_creant(piece, reservee=True)
        self.assertEqual(refus.status_code, 403, refus)
        self.assertEqual(refus.detail['code'], 'droit_manquant')
        self.assertIn('joindre à une réserve', str(refus.detail['detail']))
        cree.assert_not_called()
        reponse, cree = self._joindre_en_creant(piece)
        self.assertEqual(reponse.status_code, 201)
        self.assertIs(cree.call_args.kwargs['photo'], piece)

    def test_une_reserve_close_ou_d_un_chantier_annule_ne_se_modifie_plus(self):
        """Fiche du chantier et passage de l'équipe : le même 409 ; le Directeur
        passe outre, tracé une fois."""
        import contextlib
        import datetime
        from types import SimpleNamespace as N
        from apps.installations.views import commissioning, intervention
        from core.conflit_etat import ConflitEtat
        jour = datetime.datetime(2026, 11, 6, 12, tzinfo=datetime.timezone.utc)

        def par_la_fiche(chantier, reserve):
            vue = commissioning.ModifierReserveView()
            vue._chantier = lambda *_a: chantier
            vue._reserve_verrouillee = lambda *_a: reserve
            return vue.post(self._requete(description='Autre'), 1, 7)

        def par_l_equipe(chantier, reserve):
            vue = intervention.InterventionViewSet()
            reserves = mock.MagicMock()
            reserves.filter.return_value.first.return_value = reserve
            type(reserve).objects = mock.Mock()
            type(reserve).objects.select_for_update().get.return_value = reserve
            vue.get_object = lambda: N(pk=3, company=None, reserves=reserves, installation=chantier)
            return vue.modifier_reserve(self._requete(reserve=7, description='Autre'), pk=3)

        def reserve(**etat):
            return mock.MagicMock(**{
                'description': 'Rayure', 'pk': 7, 'retiree_le': None, 'resolue_le': None, 'statut': 'ouverte',
                'bloquante': False, 'date_echeance': None, 'responsable': '', **etat})
        close = 'elle ne se modifie plus.'
        cas = (('annulé', True, {}, 'Chantier annulé : une réserve ne se modifie plus.'),
               ('levée', False, {'statut': 'resolue', 'resolue_le': jour}, f'Réserve levée le 06/11/2026 : {close}'),
               ('retirée', False, {'retiree_le': jour}, f'Réserve retirée le 06/11/2026 : {close}'),
               ('ouverte', False, {}, None))
        for porte in (par_la_fiche, par_l_equipe):
            for nom, annule, etat, phrase in cas:
                for directeur in (False, True):
                    chantier = N(pk=1, reference='CH-1', annule=annule, date_reception_definitive=None)
                    ligne = reserve(**etat)
                    with self.subTest(porte=porte.__name__, cas=nom, directeur=directeur), mock.patch(
                            'django.db.transaction.atomic', contextlib.nullcontext), mock.patch(
                            'apps.installations.selectors_recette.pv_reception_signe', return_value=False), mock.patch(
                            'core.passe_outre.accorde', return_value=directeur), mock.patch(
                            'core.passe_outre.tracer') as trace, mock.patch(
                            'core.texte_libre.garder', side_effect=lambda _o, _c, texte, *_a: texte), mock.patch(
                            'apps.installations.auteurs_textes.noter_retouche'), mock.patch(
                            'apps.installations.auteurs_textes.citer_la_retouche', return_value=''), mock.patch(
                            'apps.installations.activity.log_note'), mock.patch(
                            'apps.installations.selectors_recette.ligne_reserve', return_value={}), mock.patch.object(
                            intervention, 'ReserveSerializer', return_value=N(data={})):
                        if phrase and not directeur:
                            with self.assertRaises(ConflitEtat) as refus:
                                porte(chantier, ligne)
                            self.assertEqual(str(refus.exception.detail['detail']), phrase)
                            ligne.save.assert_not_called()
                            continue
                        self.assertEqual(porte(chantier, ligne).status_code, 200)
                        self.assertEqual((ligne.description, trace.call_count), ('Autre', 1 if phrase else 0))
        # Une intervention sans chantier : sa réserve levée est close aussi.
        with mock.patch('django.db.transaction.atomic', contextlib.nullcontext), mock.patch(
                'core.passe_outre.accorde', return_value=False), self.assertRaises(ConflitEtat):
            par_l_equipe(None, reserve(statut='resolue', resolue_le=jour))

    def test_rouvrir_une_reserve_laisse_une_ligne_au_fil_du_chantier(self):
        import contextlib
        from types import SimpleNamespace as N
        from apps.installations.views import intervention
        chantier = N(pk=1, reference='CH-1')
        for avant, installation, lignes in (
                ('resolue', chantier, 1), ('ouverte', chantier, 0), ('resolue', None, 0)):
            reserve = mock.MagicMock(description='Rayure', pk=7, statut=avant, installation=None)
            vue = intervention.InterventionViewSet()
            vue.get_object = lambda chantier=installation: N(pk=3, company=None, installation=chantier)
            requete = self._requete(reserve=7, statut='ouverte')
            with self.subTest(avant=avant, chantier=installation is not None), mock.patch(
                    'apps.installations.views.intervention_liens.reserve_en_vigueur', return_value=reserve), mock.patch(
                    'django.db.transaction.atomic', contextlib.nullcontext), mock.patch(
                    'apps.installations.views.intervention_liens.texte_garde', return_value=''), mock.patch(
                    'apps.installations.activity.log_note') as note, mock.patch.object(
                    intervention, 'ReserveSerializer', return_value=N(data={})):
                self.assertEqual(vue.resoudre_reserve(requete, pk=3).status_code, 200)
            self.assertEqual((reserve.statut, reserve.resolue_le), ('ouverte', None))
            reserve.save.assert_called_once_with(update_fields=['statut', 'resolution', 'resolue_le'])
            self.assertEqual(note.call_count, lignes)
            if lignes:
                note.assert_called_once_with(chantier, requete.user, 'Réserve rouverte : Rayure', cite='reserve')


class RoutesSoeursParProfilTests(TestCase):
    JOUR = datetime.date.today() + datetime.timedelta(days=12)
    LIBRE = datetime.date.today() + datetime.timedelta(days=25)

    def setUp(self):
        self.company = Company.objects.create(nom='Tour 3', slug='co-tour3')
        self.resp = User.objects.create_user(
            username='resp-t3', password='x', company=self.company,
            role_legacy='responsable')
        self.directeur = User.objects.create_user(
            username='dir-t3', password='x', company=self.company,
            role_legacy='admin')
        self.tech = User.objects.create_user(
            username='tech-t3', password='x', company=self.company,
            first_name='Hamza', last_name='Ouazzani',
            role=Role.objects.create(
                company=self.company, nom='Technicien',
                permissions=list(TECHNICIEN_PERMISSIONS)))
        self.inst = Installation.objects.create(
            company=self.company, reference='CH-T3',
            technicien_responsable=self.tech, created_by=self.resp)

    def _absent(self, personne):
        IndisponibiliteRessource.objects.create(
            company=self.company, technicien=personne, type_indispo='conge',
            date_debut=self.JOUR, date_fin=self.JOUR, created_by=self.resp)

    def _refus_de_role(self, r):
        self.assertEqual(r.status_code, 403, getattr(r, 'data', r))
        self.assertEqual(r.data.get('code'), 'droit_manquant', r.data)

    def _ticket(self):
        Client = django_apps.get_model('crm', 'Client')
        Ticket = django_apps.get_model('sav', 'Ticket')
        client = Client.objects.create(company=self.company, nom='Tazi')
        return Ticket.objects.create(
            company=self.company, reference='SAV-T3', client=client,
            installation=self.inst, technicien_responsable=self.tech,
            date_tournee=self.JOUR)

    # ── 1. Trois routes sœurs fermées au Technicien ─────────────────────────

    def test_1_recurrence_refusee_au_technicien(self):
        corps = {'installation': self.inst.id, 'type_intervention': 'pose',
                 'regle': 'mensuelle', 'intervalle': 1,
                 'prochaine_echeance': self.LIBRE.isoformat()}
        url = f'{BASE}/recurrences-intervention/'
        self._refus_de_role(_api(self.tech).post(url, corps, format='json'))
        self.assertFalse(RecurrenceIntervention.objects.exists())
        r = _api(self.resp).post(url, corps, format='json')
        self.assertEqual(r.status_code, 201, r.data)

    def test_1_chaine_standard_refusee_au_technicien(self):
        url = f'{BASE}/chantiers/{self.inst.id}/creer-interventions-standard/'
        self._refus_de_role(_api(self.tech).post(url, {}, format='json'))
        self.assertFalse(Intervention.objects.exists())
        self.assertNotEqual(
            _api(self.resp).post(url, {}, format='json').status_code, 403)

    def test_1_pose_par_un_ticket_sav_refusee_au_technicien(self):
        ticket = self._ticket()
        url = f'/api/django/sav/tickets/{ticket.id}/planifier-intervention/'
        self._refus_de_role(_api(self.tech).post(
            url, {'type_intervention': 'pose'}, format='json'))
        self.assertFalse(Intervention.objects.exists())
        # Un dépannage reste le geste du technicien.
        r = _api(self.tech).post(url, {}, format='json')
        self.assertEqual(r.status_code, 201, r.data)

    # ── 2. L'installateur donné par défaut est jugé ─────────────────────────

    def test_2_pose_sans_personne_installateur_absent_refusee(self):
        self._absent(self.tech)
        corps = {'installation': self.inst.id, 'type_intervention': 'pose',
                 'date_prevue': self.JOUR.isoformat()}
        r = _api(self.resp).post(f'{BASE}/interventions/', corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('Hamza Ouazzani en congé', str(r.data['date_prevue'][0]))
        self.assertFalse(Intervention.objects.exists())  # création atomique
        self.assertEqual(r.data.get('passe_outre'), None)
        r = _api(self.directeur).post(
            f'{BASE}/interventions/', corps, format='json', **ENTETE)
        self.assertEqual(r.status_code, 201, r.data)
        corps['date_prevue'] = self.LIBRE.isoformat()
        r = _api(self.resp).post(f'{BASE}/interventions/', corps, format='json')
        self.assertEqual(r.status_code, 201, r.data)

    # ── 4. Poses nées d'un ticket ou d'une récurrence ───────────────────────

    def test_4_pose_d_un_ticket_sur_un_technicien_absent_refusee(self):
        self._absent(self.tech)
        ticket = self._ticket()
        r = _api(self.resp).post(
            f'/api/django/sav/tickets/{ticket.id}/planifier-intervention/',
            {'type_intervention': 'pose'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertFalse(Intervention.objects.exists())

    def _chantier_sans_acompte(self):
        """Un chantier dont le devis attend son acompte, réglage allumé."""
        from apps.installations.tests_yserv1_gate_acompte import (
            make_chantier_avec_devis)
        from apps.parametres.models import CompanyProfile
        profil = CompanyProfile.get(self.company)
        profil.exiger_acompte_avant_planification = True
        profil.save(update_fields=['exiger_acompte_avant_planification'])
        inst, _devis, _client = make_chantier_avec_devis(self.company, self.resp)
        self.assertTrue(services.verifier_gate_acompte_planification(inst))
        return inst

    def test_4_pose_d_un_ticket_avant_l_acompte_refusee(self):
        """Échoue sans la garde : le chantier a un devis sans acompte payé.
        Le Directeur reçoit le refus marqué et passe avec l'en-tête."""
        self.inst = self._chantier_sans_acompte()
        ticket = self._ticket()
        url = f'/api/django/sav/tickets/{ticket.id}/planifier-intervention/'
        corps = {'type_intervention': 'pose'}
        r = _api(self.resp).post(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('acompte', str(r.data['date_prevue'][0]))
        self.assertNotIn('passe_outre', r.data)
        r = _api(self.directeur).post(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertFalse(Intervention.objects.filter(
            installation=self.inst).exists())
        r = _api(self.directeur).post(url, corps, format='json', **ENTETE)
        self.assertEqual(r.status_code, 201, r.data)

    def test_t4_premiere_date_par_confirmer_rdv_et_agenda_gardee(self):
        inst = self._chantier_sans_acompte()
        pose = Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention='pose', created_by=self.resp)
        api = _api(self.resp)
        r = api.post(f'{BASE}/interventions/{pose.id}/confirmer-rdv/',
                     {'date_prevue': self.LIBRE.isoformat()}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('acompte', str(r.data['date_prevue'][0]))
        with self.assertRaises(Exception) as ctx:
            services.replanifier(pose, self.LIBRE.isoformat(), 'Agenda',
                                 self.resp)
        self.assertIn('acompte', str(ctx.exception.detail))
        pose.refresh_from_db()
        self.assertIsNone(pose.date_prevue)

    def test_t4_recurrence_avant_l_acompte_pose_creee_sans_date(self):
        inst = self._chantier_sans_acompte()
        RecurrenceIntervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            regle='mensuelle', intervalle=1, prochaine_echeance=self.JOUR)
        crees = services.generer_interventions_recurrentes(
            self.company, aujourd_hui=self.JOUR)
        self.assertEqual(len(crees), 1)
        self.assertIsNone(crees[0].date_prevue)
        self.assertTrue(crees[0].activites.filter(
            body__contains='sans date').exists())

    # ── Tour 4 : équipes au bureau, suppression d'une intervention signée ───

    def test_t4_equipes_ecrites_par_le_bureau_seul(self):
        equipe = Equipe.objects.create(company=self.company, nom='Équipe A')
        tech, url = _api(self.tech), f'{BASE}/equipes/'
        self._refus_de_role(tech.post(
            url, {'nom': 'À moi', 'chef': self.tech.id}, format='json'))
        self._refus_de_role(tech.patch(
            f'{url}{equipe.id}/', {'chef': self.tech.id}, format='json'))
        self._refus_de_role(tech.delete(f'{url}{equipe.id}/'))
        equipe.refresh_from_db()
        self.assertIsNone(equipe.chef_id)
        self.assertEqual(Equipe.objects.count(), 1)
        self.assertEqual(tech.get(url).status_code, 200)
        r = _api(self.resp).post(url, {'nom': 'Équipe B'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)

    def test_suppression_d_une_intervention_reservee_au_directeur(self):
        """Hors liste (règle du 03/12) — par la route, profil par profil."""
        from apps.installations.models import InstallationActivity
        for user in (self.tech, self.resp):
            iv = Intervention.objects.create(
                company=self.company, installation=self.inst, technicien=self.tech,
                type_intervention='controle', created_by=self.resp)
            r = _api(user).delete(f'{BASE}/interventions/{iv.id}/')
            self._refus_de_role(r)
            self.assertIn('Directeur', str(r.data['detail']))
            self.assertTrue(Intervention.objects.filter(pk=iv.pk).exists())
        r = _api(self.directeur).delete(f'{BASE}/interventions/{iv.id}/')
        self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
        self.assertFalse(Intervention.objects.filter(pk=iv.pk).exists())
        self.assertTrue(InstallationActivity.objects.filter(
            installation=self.inst, body__startswith='Intervention supprimée').exists())

    def test_t4_intervention_signee_supprimee_par_le_directeur_motif_facultatif(self):
        """Décision du 25/12/2026 : le motif du passe-outre est tracé s'il est
        écrit, jamais exigé."""
        iv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='controle', created_by=self.resp,
            signature_client='data:image/png;base64,AAAA')
        url = f'{BASE}/interventions/{iv.id}/'
        # Supprimer est le geste du Directeur : tout autre profil lit 403.
        self._refus_de_role(_api(self.resp).delete(url, **ENTETE))
        self.assertTrue(Intervention.objects.filter(pk=iv.pk).exists())
        dir_api = _api(self.directeur)
        r = dir_api.delete(url)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertTrue(Intervention.objects.filter(pk=iv.pk).exists())
        seconde = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='controle', created_by=self.resp,
            signature_client='data:image/png;base64,AAAA')
        AuditLog = django_apps.get_model('audit', 'AuditLog')
        for cible, corps, fin in (
                (iv, None, f'n° {iv.pk})'),
                (seconde, {'motif_passe_outre': 'Doublon de saisie'},
                 f'n° {seconde.pk}) — motif : Doublon de saisie')):
            with self.subTest(motif=bool(corps)):
                pk = cible.pk
                r = dir_api.delete(f'{BASE}/interventions/{pk}/', corps,
                                   format='json', **ENTETE)
                self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
                self.assertFalse(Intervention.objects.filter(pk=pk).exists())
                ligne = AuditLog.objects.get(
                    object_id=str(self.inst.pk),
                    detail__startswith='Passe-outre du directeur',
                    detail__contains=f'n° {pk})')
                self.assertTrue(ligne.detail.endswith(fin), ligne.detail)

    def test_4_recurrence_technicien_absent_pose_creee_sans_lui(self):
        self._absent(self.tech)
        RecurrenceIntervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', technicien_defaut=self.tech,
            regle='mensuelle', intervalle=1, prochaine_echeance=self.JOUR)
        crees = services.generer_interventions_recurrentes(
            self.company, aujourd_hui=self.JOUR)
        self.assertEqual(len(crees), 1)
        self.assertIsNone(crees[0].technicien_id)
        self.assertTrue(crees[0].activites.filter(
            body__contains='sans technicien').exists())

    # ── 5. Membre ajouté à la main, équipe nommée, pose déplacée ────────────

    def test_5_membre_a_la_main_absent_juge_au_deplacement(self):
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Karim')
        pose = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.resp,
            equipe_ref=equipe, date_prevue=self.LIBRE)
        pose.equipe.add(self.tech)
        self._absent(self.tech)
        r = _api(self.resp).patch(
            f'{BASE}/interventions/{pose.id}/',
            {'date_prevue': self.JOUR.isoformat()}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('Hamza Ouazzani', str(r.data['date_prevue'][0]))
        pose.refresh_from_db()
        self.assertEqual(pose.date_prevue, self.LIBRE)

    # ── 6. « mise-en-service » : refus de rang marqué pour le Directeur ─────

    def test_6_mise_en_service_refus_de_rang_marque_pour_le_directeur(self):
        Installation.objects.filter(pk=self.inst.pk).update(statut='planifie')
        url = f'{BASE}/chantiers/{self.inst.id}/mise-en-service/'
        r = _api(self.resp).post(url, {}, format='json', **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.assertIn('un pas à la fois', str(r.data['raisons'][0]))
        r = _api(self.directeur).post(url, {}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('un pas à la fois', str(r.data['statut'][0]))
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, 'planifie')
        r = _api(self.directeur).post(url, {}, format='json', **ENTETE)
        # Motif facultatif (25/12/2026) : l'en-tête seul fait passer.
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, 'receptionne')
        ligne = django_apps.get_model('audit', 'AuditLog').objects.get(
            object_id=str(self.inst.pk),
            detail__startswith='Passe-outre du directeur')
        self.assertIn('de « Planifié » à « Réceptionné »', ligne.detail)
        self.assertNotIn('motif :', ligne.detail)

    # ── 7. Chaque refus de rôle porte le code ───────────────────────────────

    def test_7_refus_de_role_avec_le_code(self):
        pose = Intervention.objects.create(
            company=self.company, installation=self.inst, technicien=self.tech,
            type_intervention='controle', created_by=self.resp)
        tech = _api(self.tech)
        self._refus_de_role(tech.get(
            f'{BASE}/interventions/{pose.id}/lien-rapport/'))
        self._refus_de_role(tech.post(
            f'{BASE}/interventions/{pose.id}/couper-lien-rapport/'))
        self._refus_de_role(tech.delete(f'{BASE}/chantiers/{self.inst.id}/'))
        self._refus_de_role(tech.post(
            f'{BASE}/chantiers/{self.inst.id}/commander-besoin/', {},
            format='json'))
        self.assertTrue(Installation.objects.filter(pk=self.inst.pk).exists())

    # ── Contre-vérification à l'écran (verdicts-4) ──────────────────────────

    def test_cv_recurrence_ni_modifiee_ni_supprimee_par_cette_route(self):
        """La route n'a ni PATCH ni PUT ni DELETE, pour personne (405)."""
        rec = RecurrenceIntervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='controle', regle='mensuelle', intervalle=1,
            prochaine_echeance=self.LIBRE)
        url = f'{BASE}/recurrences-intervention/{rec.id}/'
        for client in (_api(self.tech), _api(self.resp)):
            for methode in ('patch', 'put', 'delete'):
                with self.subTest(methode=methode):
                    r = getattr(client, methode)(url, {'intervalle': 2},
                                                 format='json')
                    self.assertEqual(r.status_code, 405, r.data)
        self._refus_de_role(_api(self.tech).post(url + 'desactiver/'))
        rec.refresh_from_db()
        self.assertEqual((rec.intervalle, rec.actif), (1, True))

    def test_cv_le_technicien_commence_et_termine_son_intervention(self):
        """C4-3 — le serveur ne sert AUCUNE liste de transitions (l'écran la
        construit seul) et accepte du Technicien, sur son intervention, chaque
        statut du terrain ; seule « Validée » lui est refusée."""
        iv = Intervention.objects.create(
            company=self.company, installation=self.inst, technicien=self.tech,
            type_intervention='controle', created_by=self.resp,
            date_prevue=datetime.date.today())
        api, url = _api(self.tech), f'{BASE}/interventions/{iv.id}/'
        self.assertNotIn('transitions', api.get(url).data)
        for statut in ('prete', 'en_route', 'sur_site', 'terminee'):
            with self.subTest(statut=statut):
                r = api.patch(url, {'statut': statut}, format='json')
                # Jamais un refus de rôle ; une condition de travail (409) peut
                # encore arrêter « Terminée ».
                self.assertNotEqual(r.status_code, 403, r.data)
        r = api.patch(url, {'statut': 'sur_site'}, format='json')
        self.assertIn(r.status_code, (200, 409), r.data)
        self._refus_de_role(api.patch(url, {'statut': 'validee'}, format='json'))

    # ── Tour 5 ──────────────────────────────────────────────────────────────

    def _journal(self):
        from apps.audit.models import AuditLog
        return ' | '.join(AuditLog.objects.filter(
            company=self.company).values_list('detail', flat=True))

    def _pose_sans_date(self, inst, **champs):
        return Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            created_by=self.resp, **champs)

    def test_t5_1_le_responsable_lit_quoi_faire(self):
        """Ticket SAV, ``confirmer-rdv`` : le refus d'acompte dit la sortie."""
        inst = self._chantier_sans_acompte()
        pose = self._pose_sans_date(inst)
        self.inst = inst
        ticket = self._ticket()
        api = _api(self.resp)
        for r in (
                api.post(f'{BASE}/interventions/{pose.id}/confirmer-rdv/',
                         {'date_prevue': self.LIBRE.isoformat()}, format='json'),
                api.post(f'/api/django/sav/tickets/{ticket.id}/planifier-intervention/',
                         {'type_intervention': 'pose'}, format='json')):
            self.assertEqual(r.status_code, 409, r.data)
            self.assertEqual(r.data['code'], 'droit_manquant')
            self.assertIn("Encaissez l'acompte, ou demandez au Directeur",
                          str(r.data['date_prevue'][0]))
        # Au Directeur la phrase reste celle de l'équipe, marquée.
        r = _api(self.directeur).post(
            f'{BASE}/interventions/{pose.id}/confirmer-rdv/',
            {'date_prevue': self.LIBRE.isoformat()}, format='json')
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertNotIn('demandez au Directeur', str(r.data['date_prevue'][0]))

    def test_t5_2_motif_du_directeur_au_journal(self):
        inst = self._chantier_sans_acompte()
        pose = self._pose_sans_date(inst)
        r = _api(self.directeur).post(
            f'{BASE}/interventions/{pose.id}/confirmer-rdv/',
            {'date_prevue': self.LIBRE.isoformat(),
             'motif_passe_outre': 'Client connu, virement annoncé'},
            format='json', **ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIn("avant l'encaissement de l'acompte — motif : "
                      "Client connu, virement annoncé", self._journal())

    def test_t5_3_acompte_et_absence_dits_ensemble_puis_nommes(self):
        inst = self._chantier_sans_acompte()
        pose = self._pose_sans_date(inst, technicien=self.tech)
        self._absent(self.tech)
        url = f'{BASE}/interventions/{pose.id}/confirmer-rdv/'
        corps = {'date_prevue': self.JOUR.isoformat(),
                 'motif_passe_outre': 'Seul jour possible'}
        r = _api(self.directeur).post(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(len(r.data['date_prevue']), 2, r.data)
        self.assertIn('acompte', str(r.data['date_prevue'][0]))
        self.assertIn('Hamza Ouazzani', str(r.data['date_prevue'][1]))
        self.assertIn('acompte', r.data['passe_outre_effet'])
        self.assertIn('absence', r.data['passe_outre_effet'])
        r = _api(self.directeur).post(url, corps, format='json', **ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        journal = self._journal()
        self.assertIn("avant l'encaissement de l'acompte", journal)
        self.assertIn('malgré une absence déclarée', journal)
        self.assertEqual(journal.count('motif : Seul jour possible'), 2)

    def test_t5_6_agenda_par_sa_route(self):
        inst = self._chantier_sans_acompte()
        pose = self._pose_sans_date(inst)
        url = '/api/django/reporting/calendar/reschedule/'
        corps = {'type': 'intervention', 'id': pose.id,
                 'date': self.LIBRE.isoformat()}
        r = _api(self.resp).post(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn("Encaissez l'acompte", str(r.data['date_prevue'][0]))
        pose.refresh_from_db()
        self.assertIsNone(pose.date_prevue)
        r = _api(self.directeur).post(
            url, dict(corps, motif_passe_outre='Accord du client'),
            format='json', **ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        pose.refresh_from_db()
        self.assertEqual(pose.date_prevue, self.LIBRE)
        self.assertIn('motif : Accord du client', self._journal())

    def _commercial(self):
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS
        from apps.installations.permissions import lit_seulement_l_etat
        user = User.objects.create_user(
            username='com-t5', password='x', company=self.company,
            role=Role.objects.create(
                company=self.company, nom='Commercial',
                permissions=list(COMMERCIAL_PERMISSIONS)))
        self.assertTrue(lit_seulement_l_etat(user))
        return user

    def test_t5_4_refus_de_role_avec_le_code(self):
        iv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='controle', created_by=self.resp)
        tech, com = _api(self.tech), _api(self._commercial())
        # commander les manques : le Technicien n'a pas « achats_commander ».
        self._refus_de_role(tech.post(
            f'{BASE}/interventions/{iv.id}/commander-manques/', {}, format='json'))
        # note — (a) intervention HORS de sa portée : 404, on ne révèle pas
        # qu'elle existe ; (b) DANS sa portée (celle d'un collègue qu'il
        # encadre) mais dont il n'est ni technicien ni membre : 403 codé.
        r = tech.post(f'{BASE}/interventions/{iv.id}/noter/', {'body': 'x'},
                      format='json')
        self.assertEqual(r.status_code, 404, r.data)
        encadre = User.objects.create_user(
            username='encadre-t5', password='x', company=self.company,
            supervisor=self.tech, role=self.tech.role)
        vue = Intervention.objects.create(
            company=self.company, installation=self.inst, technicien=encadre,
            type_intervention='controle', created_by=self.resp)
        r = tech.post(f'{BASE}/interventions/{vue.id}/noter/', {'body': 'x'},
                      format='json')
        self._refus_de_role(r)
        self.assertIn('seule son équipe y écrit une note', str(r.data['detail']))
        self.assertFalse(vue.activites.exists())
        # configuration des étapes : réservée au Directeur.
        self._refus_de_role(tech.post(
            f'{BASE}/etapes-chantier/', {'nom': 'X'}, format='json'))
        # lecteur de l'état : la fiche détaillée et les photos du client.
        self._refus_de_role(com.get(f'{BASE}/chantiers/{self.inst.id}/historique/'))
        self._refus_de_role(com.get(f'{BASE}/chantiers/{self.inst.id}/photos-client/'))
        self._refus_de_role(com.get(f'{BASE}/interventions/{iv.id}/photos-client/'))

    def test_t5_5_annuler_une_intervention_terminee(self):
        iv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='controle', created_by=self.resp,
            statut='terminee')
        url = f'{BASE}/interventions/{iv.id}/annuler/'
        corps = {'motif': 'Saisie sur le mauvais chantier'}
        r = _api(self.resp).post(url, corps, format='json', **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.assertIn('Demandez au Directeur', str(r.data['detail']))
        r = _api(self.directeur).post(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        iv.refresh_from_db()
        self.assertFalse(iv.annulee)
        r = _api(self.directeur).post(url, corps, format='json', **ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        iv.refresh_from_db()
        self.assertTrue(iv.annulee)
        self.assertIn("Annulation d'une intervention terminée", self._journal())
        self.assertIn('motif : Saisie sur le mauvais chantier', self._journal())


def _juge(vue, action, url, api, facon):
    """La vraie route, ses vraies gardes et sa vraie portée ; seul le corps de
    l'action est remplacé par la lecture de l'objet (aucun effet, aucun 404
    d'un sous-objet absent du corps)."""
    from rest_framework.parsers import JSONParser
    from rest_framework.response import Response

    def lire(self, request, *args, **kwargs):
        self.get_object()
        return Response({})
    # Une route d'envoi de fichier ne lit pas de JSON (415 avant tout refus).
    formats = getattr(getattr(vue, action), 'kwargs', {}).get('parser_classes') or [JSONParser]
    corps = {'format': 'json' if JSONParser in formats else 'multipart'}
    with mock.patch.object(vue, action, lire):
        methode = getattr(api, facon.get('methode', 'POST').lower())
        return methode(url, facon.get('corps') or {}, **corps).status_code


class EcrituresOuvertesTests(TestCase):
    """``ecritures`` servi à l'écran : faux ⇔ la route répond 403 ou 404."""

    def setUp(self):
        self.company = Company.objects.create(nom='Ecritures', slug='co-ecritures')
        self.chef = self._compte('Responsable', 'chef')
        self.inst = Installation.objects.create(
            company=self.company, reference='CH-ECR',
            technicien_responsable=self.chef, created_by=self.chef)
        designe = self._compte('Technicien', 'designe')
        membre = self._compte('Technicien', 'membre')
        tr_membre = self._compte('Technicien responsable', 'tr-membre')
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Écritures')
        lecteur = self._compte('Viewer', 'lecteur')
        equipe.membres.add(membre, tr_membre, lecteur)
        self.iv = Intervention.objects.create(
            company=self.company, installation=self.inst, created_by=self.chef,
            type_intervention=Intervention.Type.POSE, technicien=designe,
            equipe_ref=equipe, date_prevue=datetime.date.today())
        # Lisent tous la fiche ; aucun n'y écrit comme les autres.
        self.comptes = (self.chef, self._compte('Directeur', 'directeur'), designe,
                        membre, tr_membre, lecteur)

    def _compte(self, role, nom):
        role, _ = Role.objects.get_or_create(
            company=self.company, nom=role,
            defaults={'permissions': list(dict(CANONICAL_SYSTEM_ROLES)[role])})
        return User.objects.create_user(
            username=f'ecr-{nom}', password='x', company=self.company, role=role)

    def _comparer(self, table, vue, base, servies, api, nom):
        chemins = {'partial_update': '', 'lever_reserve': 'reserves/1/lever/'}
        ecarts = []
        for cle, (action, facon) in table.items():
            chemin = chemins.get(action)
            if chemin is None:
                chemin = getattr(vue, action).url_path + '/'
            code = _juge(vue, action, base + chemin, api, facon)
            if servies[cle] is not (code not in (403, 404)):
                ecarts.append((nom, cle, servies[cle], code))
        return ecarts

    def test_chantier_drapeau_faux_ssi_la_route_refuse(self):
        from apps.installations.ecritures_ouvertes import DU_CHANTIER
        from apps.installations.views.installation import InstallationViewSet
        base, ecarts, lus = f'{BASE}/chantiers/{self.inst.pk}/', [], {}
        for user in self.comptes:
            api = _api(user)
            r = api.get(base)
            if r.status_code != 200:   # hors de sa lecture : aucun bouton
                continue
            lus[user.username] = r.data['ecritures']
            ecarts += self._comparer(
                DU_CHANTIER, InstallationViewSet, base, r.data['ecritures'], api, user.username)
        self.assertEqual(ecarts, [])
        self.assertTrue(all(lus['ecr-directeur'].values()), lus['ecr-directeur'])
        # Le membre de l'équipe lit la fiche ; toute écriture lui rendrait 404.
        self.assertIs(lus['ecr-membre']['noter'], False)
        self.assertIs(lus['ecr-membre']['cocher_checklist'], False)
        self.assertIs(lus['ecr-designe']['cocher_checklist'], True)
        self.assertIs(lus['ecr-designe']['noter'], False)

    def test_joindre_un_fichier_drapeau_faux_ssi_la_route_refuse(self):
        for user in self.comptes:
            api = _api(user)
            r = api.get(f'{BASE}/chantiers/{self.inst.pk}/')
            if r.status_code != 200:
                continue
            # Sans fichier : 400 quand la cible est admise, 403 ou 404 sinon.
            code = api.post('/api/django/records/attachments/', {
                'model': 'installations.installation', 'id': self.inst.pk},
                format='multipart').status_code
            self.assertIs(r.data['ecritures']['joindre'], code == 400, (user.username, code))

    def test_intervention_drapeau_faux_ssi_la_route_refuse(self):
        from apps.installations.ecritures_ouvertes import DE_L_INTERVENTION
        from apps.installations.views.intervention import InterventionViewSet
        base, ecarts, lus = f'{BASE}/interventions/{self.iv.pk}/', [], {}
        for user in self.comptes:
            api = _api(user)
            r = api.get(base)
            self.assertEqual(r.status_code, 200, (user.username, r.data))
            servies = lus[user.username] = r.data['ecritures']
            ecarts += self._comparer(
                DE_L_INTERVENTION, InterventionViewSet, base, servies, api, user.username)
            liste = api.get(f'{BASE}/interventions/').data
            lignes = liste['results'] if isinstance(liste, dict) else liste
            ligne = next(x for x in lignes if x['id'] == self.iv.pk)
            self.assertEqual(ligne['ecritures'], servies, user.username)
        self.assertEqual(ecarts, [])
        self.assertFalse(any(v for c, v in lus['ecr-lecteur'].items() if c != 'position'))
        self.assertIs(lus['ecr-membre']['statut'], True)
        self.assertIs(lus['ecr-membre']['ajouter_memo'], False)
        self.assertIs(lus['ecr-tr-membre']['valider'], False)
        self.assertIs(lus['ecr-designe']['chantier_noter'], False)
        self.assertIs(lus['ecr-designe']['chantier_cocher_checklist'], True)

    def _chantier_en_retard(self, reference='CH-RETARD'):
        """En retard ET sans nouvelle depuis vingt jours, posé par l'équipe :
        ses membres le lisent, seul le bureau y écrit."""
        jour = aujourd_hui_local()
        inst = Installation.objects.create(
            company=self.company, reference=reference, statut='planifie',
            technicien_responsable=self.chef, created_by=self.chef,
            date_pose_prevue=jour - datetime.timedelta(days=4))
        Installation.objects.filter(pk=inst.pk).update(
            date_creation=timezone.now() - datetime.timedelta(days=20))
        Intervention.objects.create(
            company=self.company, installation=inst, created_by=self.chef,
            type_intervention=Intervention.Type.POSE, equipe_ref=self.iv.equipe_ref,
            date_prevue=jour - datetime.timedelta(days=4))
        return inst

    def _lignes_a_regler(self, user, inst):
        r = _api(user).get(f'{BASE}/chantiers/aujourdhui/')
        self.assertEqual(r.status_code, 200, (user.username, r.data))
        return {x['genre']: x for x in r.data['a_regler']
                if x['installation_id'] == inst.pk}

    def test_aujourdhui_geste_servi_ssi_la_route_l_accepte(self):
        """Échoue sans la correction : « Replanifier et prévenir » et « Donner
        des nouvelles » servis à l'équipier, dont l'appui rendait 404."""
        inst = self._chantier_en_retard()
        base = f'{BASE}/chantiers/{inst.pk}/'
        # Lues avant tout appel : la nouvelle donnée retire sa ligne.
        lus = {u.username: self._lignes_a_regler(u, inst) for u in self.comptes}
        self.assertTrue({'ecr-chef', 'ecr-directeur', 'ecr-membre', 'ecr-tr-membre',
                         'ecr-lecteur'} <= {nom for nom, x in lus.items() if x}, lus)
        servis = {}
        for user in self.comptes:
            lignes, api = lus[user.username], _api(user)
            if not lignes:   # hors de sa lecture : aucune ligne
                continue
            # Le fait reste dit à qui le lit, geste ou non.
            self.assertTrue({'retard', 'client_sans_nouvelle'} <= set(lignes), user.username)
            # Corps vide : 400 une fois les gardes et la portée passées.
            planifier = api.post(f'{base}planifier-pose/', {}, format='json').status_code
            ecrire = [api.get(f'{base}lien-whatsapp/').status_code,
                      api.post(f'{base}nouvelle-donnee/').status_code]
            for genre, geste, codes in (
                    ('retard', 'replanifier_prevenir', [planifier]),
                    ('client_sans_nouvelle', 'donner_nouvelles', ecrire)):
                ligne = lignes[genre]
                accepte = not {403, 404} & set(codes)
                self.assertEqual(ligne['geste'], geste if accepte else None,
                                 (user.username, genre, codes))
                self.assertEqual(bool(ligne['bouton']), accepte, (user.username, genre))
                servis[user.username, genre] = accepte
        for genre in ('retard', 'client_sans_nouvelle'):
            self.assertIs(servis['ecr-chef', genre], True)
            self.assertIs(servis['ecr-directeur', genre], True)
            self.assertIs(servis['ecr-tr-membre', genre], False)
            self.assertIs(servis['ecr-lecteur', genre], False)

    def test_aujourdhui_requetes_independantes_du_nombre_de_lignes(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        from apps.installations.synthese_chantiers import _retirer_les_gestes_refuses
        pks = [self._chantier_en_retard().pk]

        def compter():
            lignes = [{'genre': 'retard', 'installation_id': pk, 'bouton': 'x',
                       'geste': 'replanifier_prevenir'} for pk in pks]
            with CaptureQueriesContext(connection) as ctx:
                _retirer_les_gestes_refuses(lignes, pks, self.comptes[4])
            return len(ctx)
        compter()
        une = compter()
        pks += [self._chantier_en_retard(f'CH-RETARD-{n}').pk for n in range(5)]
        self.assertEqual(compter(), une)

    def test_position_suit_la_notice_gps(self):
        api = _api(self.iv.technicien)
        url = f'{BASE}/interventions/{self.iv.pk}/'
        self.assertIs(api.get(url).data['ecritures']['position'], False)
        self.assertEqual(api.post(f'{url}depart-depot/', {}, format='json').status_code, 403)
        directeur = _api(self.comptes[1])
        self.assertIs(directeur.get(url).data['ecritures']['position'], True)
        self.assertNotIn(
            directeur.post(f'{url}depart-depot/', {}, format='json').status_code, (403, 404))

    def test_requetes_independantes_du_nombre_d_interventions(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        from apps.installations.ecritures_ouvertes import ecritures_des_interventions
        tr_membre = self.comptes[4]

        def compter():
            page = list(Intervention.objects.filter(company=self.company))
            with CaptureQueriesContext(connection) as ctx:
                ecritures_des_interventions(page, tr_membre)
            return len(ctx)
        compter()
        une = compter()
        for _ in range(5):
            Intervention.objects.create(
                company=self.company, installation=self.inst, created_by=self.chef,
                technicien=self.iv.technicien, equipe_ref=self.iv.equipe_ref)
        self.assertEqual(compter(), une)


class PassageDeLApercuTests(SimpleTestCase):
    """ACHT1963 / D-CHL5-59 (b) — le passage signé d'une photo de l'aperçu du
    bureau. Sans base."""

    def test_dix_minutes_une_photo_une_societe(self):
        import time
        from django.core import signing
        from apps.installations.photos_client import lire_apercu, signer_apercu
        passage, maintenant = signer_apercu(4, 9), time.time()
        for secondes, attendu in ((0, (4, 9)), (590, (4, 9)), (610, None)):
            with self.subTest(secondes=secondes), mock.patch(
                    'django.core.signing.time.time', return_value=maintenant + secondes):
                self.assertEqual(lire_apercu(passage), attendu)
        autre = signer_apercu(4, 10).split(':')[0]
        for faux in (signing.dumps([4, 9]), 'a:b:c', ':'.join([autre, *passage.split(':')[1:]])):
            self.assertIsNone(lire_apercu(faux), faux)   # signé ailleurs, inventé, photo changée

    def test_les_journaux_masquent_le_passage(self):
        import re
        from apps.installations.photos_client import URL_PUBLIQUE, signer_apercu
        from apps.installations.public_urls import CHEMINS_SENSIBLES
        (_, motif, remplacement), = CHEMINS_SENSIBLES
        self.assertEqual(re.sub(motif, remplacement, URL_PUBLIQUE.format(token=signer_apercu(4, 9))),
                         URL_PUBLIQUE.format(token='<masqué>'))

    def test_un_passage_perime_ne_lit_aucune_photo(self):
        from apps.installations import photos_client
        with mock.patch.object(photos_client, 'PhotoClient') as table:
            self.assertIsNone(photos_client.photo_publique('a:b:c'))
        table.objects.filter.assert_not_called()


class SuperUtilisateurCommeLeDirecteurTests(TestCase):
    """D-CHL5-95 — l'écran offre au super-utilisateur les gestes du Directeur
    (``/auth/me/`` lui en sert les droits) : aucune route ne les lui refuse."""

    def setUp(self):
        self.company = Company.objects.create(nom='F4 SU', slug='f4-su')
        roles = {nom: Role.objects.create(
            company=self.company, nom=nom, permissions=codes, est_systeme=True)
            for nom, codes in CANONICAL_SYSTEM_ROLES if nom in ('Directeur', 'Technicien')}
        self.directeur, self.su, self.su_technicien = (
            User.objects.create_user(username=f'f4-{i}', password='x', company=self.company, **champs)
            for i, champs in enumerate((
                {'role': roles['Directeur']}, {'is_superuser': True},
                {'is_superuser': True, 'role': roles['Technicien']})))

    @staticmethod
    def _routes():
        from importlib import import_module
        a_lire = [route for module in ('apps.installations.urls', 'apps.documents.urls')
                  for route in import_module(module).urlpatterns]
        while a_lire:
            route = a_lire.pop()
            a_lire.extend(getattr(route, 'url_patterns', ()))
            vue = getattr(route.callback, 'cls', None)
            if vue is None:
                continue
            actions = getattr(route.callback, 'actions', None) or {
                m: None for m in vue.http_method_names if hasattr(vue, m)}
            for methode, action in actions.items():
                if methode not in ('head', 'options'):
                    yield vue, action, methode.upper()

    def test_aucune_route_du_directeur_n_est_fermee_au_super_utilisateur(self):
        from rest_framework.views import APIView

        from apps.documents.views_contrats import _ActePortee
        from apps.installations.permissions import la_route_accepte
        # Les routes d'un acte lisent d'abord leur acte : seul le droit est jugé ici.
        sans_acte = mock.patch.object(_ActePortee, 'check_permissions', APIView.check_permissions)
        sans_acte.start()
        self.addCleanup(sans_acte.stop)
        jugees, refus = 0, set()
        for vue, action, methode in self._routes():
            if not la_route_accepte(vue, action, self.directeur, methode=methode):
                continue
            jugees += 1
            for compte in (self.su, self.su_technicien):
                if not la_route_accepte(vue, action, compte, methode=methode):
                    refus.add((vue.__name__, action, methode, compte.username))
        self.assertEqual(refus, set())
        self.assertGreater(jugees, 200)

    def test_les_gestes_de_la_fiche_repondent_comme_au_directeur(self):
        from apps.crm.models import Client
        anciens = [Client.objects.create(
            company=self.company, nom=nom, email=f'{nom.lower()}@example.invalid')
            for nom in ('Bennani', 'Alaoui')]

        def gestes(compte):
            chantier = Installation.objects.create(
                company=self.company, reference=f'CH-F4-{compte.pk}', client=anciens[0],
                created_by=self.directeur)
            api, url = _api(compte), f'{BASE}/chantiers/{chantier.pk}/'
            lue = api.get(url)
            reponses = [
                api.patch(url, {'notes': 'Portail vert'}, format='json'),
                api.patch(url, {'client': anciens[1].pk}, format='json'),
                api.post(f'{url}noter/', {'body': 'Appelé ce matin'}, format='json'),
                api.post(f'{url}annuler/', {'motif': 'Client parti'}, format='json'),
                api.post(f'{url}reactiver/', {}, format='json')]
            chantier.refresh_from_db()
            return ([r.status_code for r in reponses], chantier.client_id, chantier.notes,
                    lue.data['peut_modifier'], lue.data['peut_remplir'])

        attendu = gestes(self.directeur)
        self.assertEqual(attendu, ([200, 200, 201, 200, 200], anciens[1].pk, 'Portail vert', True, True))
        for compte in (self.su, self.su_technicien):
            with self.subTest(compte=compte.username):
                self.assertEqual(gestes(compte), attendu)
