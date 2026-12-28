"""Montants réservés au bureau, côté chantiers (né du rejeu des droits du lot 3).

Règle définitive (fondateur, 24/12/2026) : seuls les PRIX sont masqués — le
Technicien lit tous les textes, seule l'expression du montant devient la
mention ; un champ qui porte un montant est ignoré à l'écriture (200,
``champs_ignores``), route directe et synchro hors ligne, jamais refusé.
P45-01 — « aucun montant visible sans le droit » : le texte libre d'une
réserve et sa trace (fil, historiques) ne montrent aucun montant écrit à qui
ne voit pas les montants de vente (Technicien) ; le Responsable et le
Directeur lisent le texte entier. Un test par lecteur.
P45-02 — la liste des équipes se lit par qui ouvre le Planning."""
import json
import re
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from authentication.models import Company

from apps.installations import activity, intervention_activity
from core import texte_libre
from apps.installations.models import Equipe, Installation, Intervention, Reserve
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    ADMIN_VENTES_PERMISSIONS, COMMERCIAL_PERMISSIONS, PERIMETRE_VENTES,
    TECHNICIEN_PERMISSIONS, VIEWER_PERMISSIONS,
)

User = get_user_model()
BASE = '/api/django/installations'
CHIFFRE = '98765'
TEXTE = f'Carrelage fendu à l\'entrée.\nRetenue de {CHIFFRE} DH sur le solde.'


def _compte(codes):
    return SimpleNamespace(is_authenticated=True, is_superuser=False, role_id=1,
                           role=SimpleNamespace(permissions=list(codes)))


#: Rejeu en direct, F1 : les nombres nus que l'écran masque au Technicien.
NOMBRES_NUS = {'Karim 12K': '12K', 'onduleur à 18 500': '18 500', 'marge de 20 %': '20 %',
               'remise 5% accordée': '5%', 'Bennani 4500': '4500', 'Fixation, Karim 7 300': '7 300'}


class RegleSansBaseTests(SimpleTestCase):
    def test_f1_le_compte_rendu_se_rend_pour_celui_qui_l_ouvre(self):
        from apps.installations import intervention_pdf
        with mock.patch.object(intervention_pdf, '_rendre_compte_rendu',
                               side_effect=lambda iv, prenoms: texte_libre.pour_document('Karim 12K')):
            for demandeur, attendu in ((_compte(TECHNICIEN_PERMISSIONS), 'Karim'),
                                       (_compte(['ventes_voir', 'prix_vente_voir']), 'Karim 12K')):
                self.assertEqual(intervention_pdf.compte_rendu_pdf(None, demandeur=demandeur), attendu)
            # La page publique du client ne nomme personne : inchangée.
            self.assertEqual(intervention_pdf.compte_rendu_pdf(None, prenoms=True), 'Karim 12K')

    def test_l_expression_part_le_reste_de_la_phrase_demeure(self):
        lu = texte_libre.sans_montant(TEXTE, _compte(TECHNICIEN_PERMISSIONS))
        self.assertEqual(
            lu, "Carrelage fendu à l'entrée.\n"
                f"Retenue de {texte_libre.MENTION} sur le solde.")
        self.assertNotIn(CHIFFRE, lu)

    def test_qui_voit_les_montants_lit_tout(self):
        for user in (_compte(['ventes_voir', 'prix_vente_voir']),
                     SimpleNamespace(is_authenticated=True, is_superuser=False,
                                     role_id=None)):
            self.assertEqual(texte_libre.sans_montant(TEXTE, user), TEXTE)

    def test_le_client_du_portail_lit_sa_reserve_en_entiere(self):
        client = SimpleNamespace(is_authenticated=True, is_superuser=False,
                                 portee='client', role_id=1,
                                 role=SimpleNamespace(permissions=[]))
        self.assertFalse(texte_libre.masque(client))
        self.assertEqual(texte_libre.sans_montant(TEXTE, client), TEXTE)

    def test_un_champ_reserve_est_ignore_jamais_refuse_sans_base(self):
        tech = _compte(TECHNICIEN_PERMISSIONS)
        reserve = SimpleNamespace(description=TEXTE, _meta=SimpleNamespace(label_lower='essai.reserve'))
        requete = SimpleNamespace()
        with mock.patch('core.audit_registry.record'):
            self.assertFalse(texte_libre.ecrire(reserve, 'description', 'Fendu.', tech, requete))
        self.assertEqual(texte_libre.ignores(requete),
                         [{'champ': 'description', 'motif': 'montant_reserve_au_bureau'}])
        self.assertTrue(texte_libre.ecrire(
            reserve, 'description', 'Fendu.', _compte(['ventes_voir', 'prix_vente_voir'])))
        # Les anciens refus (409) n'existent plus.
        self.assertIsNone(texte_libre.refuser_reecriture({'description': texte_libre.MENTION}, tech))

    def test_auteur_porte_par_le_modele_sans_retouche(self):
        """G3 — sans retouche tracée, l'auteur est celui que le modèle porte
        déjà ; un champ que rien ne porte reste d'auteur inconnu."""
        from apps.installations import auteurs_textes

        def objet(modele, **champs):
            return SimpleNamespace(pk=None, _meta=SimpleNamespace(model_name=modele), **champs)
        with mock.patch.object(auteurs_textes, '_journal_de', return_value=None):
            reserve = objet('reserve', created_by_id=7, levee_par_id=8, retiree_par_id=9)
            reserve.pk = 1
            self.assertEqual(auteurs_textes._par_retouche(reserve, 'description'), 7)
            self.assertEqual(auteurs_textes._par_retouche(reserve, 'resolution'), 8)
            self.assertEqual(auteurs_textes._par_retouche(reserve, 'motif_retrait'), 9)
            memo = objet('voicememo', created_by_id=7)
            memo.pk = 2
            self.assertEqual(auteurs_textes._par_retouche(memo, 'transcript'), 7)
            serie = objet('componentserial', created_by_id=7)
            serie.pk = 4
            self.assertEqual(auteurs_textes._par_retouche(serie, 'designation'), 7)
            ligne = objet('consommationligne')
            ligne.pk = 3
            self.assertIsNone(auteurs_textes._par_retouche(ligne, 'justification'))
        # Le journal où tracer : celui de l'intervention, sinon du chantier.
        self.assertEqual(auteurs_textes._journal_de(SimpleNamespace(intervention_id=4)),
                         ('InterventionActivity', 'intervention_id', 4))
        self.assertEqual(auteurs_textes._journal_de(
            SimpleNamespace(consommation=SimpleNamespace(intervention_id=5))),
            ('InterventionActivity', 'intervention_id', 5))
        self.assertEqual(auteurs_textes._journal_de(SimpleNamespace(intervention_id=None, installation_id=6)),
                         ('InstallationActivity', 'installation_id', 6))
        self.assertIsNone(auteurs_textes._journal_de(SimpleNamespace()))

    def test_hors_requete_et_sans_compte_rien_n_est_touche(self):
        self.assertEqual(texte_libre.sans_montant(TEXTE), TEXTE)
        anonyme = SimpleNamespace(is_authenticated=False)
        self.assertEqual(texte_libre.sans_montant(TEXTE, anonyme), TEXTE)

    def test_un_texte_sans_montant_est_inchange(self):
        tech = _compte(TECHNICIEN_PERMISSIONS)
        for texte in ('Joint à refaire', '', None, 'Rangée 3, panneau 12'):
            self.assertEqual(texte_libre.sans_montant(texte, tech), texte)


def _api(user):
    api = APIClient()
    api.force_authenticate(user)
    return api


class _Socle:
    def setUp(self):
        self.company = Company.objects.create(nom='P45', slug='co-p45')
        self.resp = User.objects.create_user(
            username='resp-p45', password='x', company=self.company,
            role_legacy='responsable')
        self.directeur = User.objects.create_user(
            username='dir-p45', password='x', company=self.company,
            role_legacy='admin')
        self.tech = User.objects.create_user(
            username='tech-p45', password='x', company=self.company,
            role=Role.objects.create(
                company=self.company, nom='Technicien',
                permissions=list(TECHNICIEN_PERMISSIONS)))
        self.inst = Installation.objects.create(
            company=self.company, reference='CH-P45',
            technicien_responsable=self.tech, created_by=self.resp)
        self.iv = Intervention.objects.create(
            company=self.company, installation=self.inst, technicien=self.tech,
            type_intervention='controle', created_by=self.resp)
        Reserve.objects.create(
            company=self.company, installation=self.inst, origine='reception',
            description=TEXTE)
        Reserve.objects.create(
            company=self.company, intervention=self.iv, description=TEXTE,
            resolution=f'Soldé contre {CHIFFRE} DH.', statut='resolue')
        Reserve.objects.create(
            company=self.company, installation=self.inst, origine='reception',
            description='Saisie par erreur', retiree_le=timezone.now(),
            retiree_par=self.resp, motif_retrait=f'Doublon ({CHIFFRE} DH)')
        activity.log_note(self.inst, self.resp, f'Réserve levée : {TEXTE}')
        intervention_activity.log_note(
            self.iv, self.resp, f'Réserve créée : {TEXTE}')

    def _lu(self, user, url):
        r = _api(user).get(url)
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        return json.dumps(r.json(), ensure_ascii=False)

    def _un_lecteur(self, url, mention=True):
        lu = self._lu(self.tech, url)
        self.assertNotIn(CHIFFRE, lu, url)
        if mention:
            self.assertIn(texte_libre.MENTION, lu, url)
            self.assertIn('Carrelage fendu', lu, url)  # le reste demeure
        for user in (self.resp, self.directeur):
            self.assertIn(f'{CHIFFRE} DH', self._lu(user, url), url)


class LecteursDesReservesTests(_Socle, TestCase):
    def test_reserves_du_chantier(self):
        self._un_lecteur(f'{BASE}/chantiers/{self.inst.id}/reserves/')

    def test_reserves_de_l_intervention(self):
        self._un_lecteur(f'{BASE}/interventions/{self.iv.id}/reserves/')

    def test_fil_du_chantier(self):
        self._un_lecteur(f'{BASE}/chantiers/{self.inst.id}/fil/')

    def test_historique_du_chantier(self):
        self._un_lecteur(f'{BASE}/chantiers/{self.inst.id}/historique/')

    def test_historique_de_l_intervention(self):
        self._un_lecteur(f'{BASE}/interventions/{self.iv.id}/historique/')

    def test_reception_du_chantier(self):
        lu = self._lu(self.tech, f'{BASE}/chantiers/{self.inst.id}/reception/')
        self.assertNotIn(CHIFFRE, lu)

    def test_le_texte_enregistre_n_est_jamais_modifie(self):
        self._lu(self.tech, f'{BASE}/chantiers/{self.inst.id}/reserves/')
        self._lu(self.tech, f'{BASE}/interventions/{self.iv.id}/reserves/')
        self.assertEqual(
            set(Reserve.objects.filter(statut='ouverte', retiree_le__isnull=True)
                .values_list('description', flat=True)), {TEXTE})


class AutresLecteursTests(_Socle, TestCase):
    """Vérificateur adverse : les textes libres hors réserve."""

    def test_note_dictee(self):
        from apps.installations.models import VoiceMemo
        memo = VoiceMemo.objects.create(
            company=self.company, intervention=self.iv, transcript=TEXTE,
            created_by=self.resp)
        Reserve.objects.filter(installation=self.inst, retiree_le__isnull=True
                               ).update(memo=memo)
        self._un_lecteur(f'{BASE}/interventions/{self.iv.id}/memos/')
        lu = self._lu(self.tech, f'{BASE}/chantiers/{self.inst.id}/reserves/')
        self.assertNotIn(CHIFFRE, lu)

    def _memo(self, texte, auteur):
        from apps.installations.models import VoiceMemo
        return VoiceMemo.objects.create(
            company=self.company, intervention=self.iv, transcript=texte, created_by=auteur)

    def _supprimer_memo(self, user, memo):
        return _api(user).post(f'{BASE}/interventions/{self.iv.id}/supprimer-memo/',
                               {'memo': memo.id}, format='json')

    def _peut_supprimer(self, user, memo):
        r = _api(user).get(f'{BASE}/interventions/{self.iv.id}/memos/')
        self.assertEqual(r.status_code, 200, r.data)
        return {m['id']: m['peut_supprimer'] for m in r.data}[memo.id]

    def test_p48_01_memo_du_bureau_ni_modifie_ni_supprime_par_le_technicien(self):
        memo = self._memo(TEXTE, self.resp)
        self.assertIs(self._peut_supprimer(self.tech, memo), False)
        r = self._supprimer_memo(self.tech, memo)
        self.assertEqual(r.status_code, 403, getattr(r, 'data', r))
        self.assertEqual(r.data['code'], 'droit_manquant')
        self.assertIn('réservé au bureau', r.data['detail'])
        memo.refresh_from_db()   # intact
        self.assertEqual(memo.transcript, TEXTE)

    def test_p48_01_auteur_ou_bureau_supprime_le_memo_et_la_trace_reste(self):
        from apps.installations.models import VoiceMemo
        for user, auteur in ((self.tech, self.tech), (self.resp, self.resp), (self.directeur, self.resp)):
            memo = self._memo(TEXTE, auteur)
            self.assertIs(self._peut_supprimer(user, memo), True, user.username)
            r = self._supprimer_memo(user, memo)
            self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
            self.assertFalse(VoiceMemo.objects.filter(pk=memo.pk).exists())
        fil = self._lu(self.directeur, f'{BASE}/interventions/{self.iv.id}/historique/')
        self.assertEqual(fil.count('Mémo vocal mis à la corbeille'), 3)

    def test_memo_du_technicien_retouche_par_le_bureau_refus_explique(self):
        """Il l'entend encore, ne peut plus le supprimer : le 403 dit pourquoi
        et qui le peut, par ``supprimer-memo`` comme par ``supprimer-photo``."""
        from apps.installations.auteurs_textes import noter_retouche
        from apps.installations.models import VoiceMemo
        memo = self._memo_sonore(TEXTE, self.tech)
        son = memo.audio_id
        self.assertIs(self._peut_supprimer(self.tech, memo), True)
        noter_retouche(memo, 'transcript', self.resp)
        self.assertEqual([r.status_code for r in self._ecoutes(self.tech, memo)], [200, 200])
        self.assertIs(self._peut_supprimer(self.tech, memo), False)
        par_la_photo = _api(self.tech).post(
            f'{BASE}/interventions/{self.iv.id}/supprimer-photo/', {'photo': son}, format='json')
        for r in (self._supprimer_memo(self.tech, memo), par_la_photo):
            self.assertEqual(r.status_code, 403, getattr(r, 'data', r))
            self.assertEqual(r.data['code'], 'droit_manquant')
            self.assertEqual(r.data['detail'], (
                'Le bureau a écrit dans votre mémo un montant réservé au bureau : vous ne pouvez '
                'plus le supprimer. Demandez au Responsable ou au Directeur de le supprimer.'))
        memo.refresh_from_db()   # intact
        self.assertEqual((memo.transcript, memo.audio_id), (TEXTE, son))
        # Ceux que le message désigne le suppriment bien.
        autre = self._memo(TEXTE, self.tech)
        noter_retouche(autre, 'transcript', self.resp)
        for user, sien in ((self.resp, memo), (self.directeur, autre)):
            with mock.patch('apps.records.storage.delete_attachment'):
                r = self._supprimer_memo(user, sien)
            self.assertEqual(r.status_code, 204, user.username)
            self.assertFalse(VoiceMemo.objects.filter(pk=sien.pk).exists())

    def test_acht1965_chacun_supprime_ses_memos_le_bureau_tous(self):
        """D-CHL5-60 (b). ROUGE sans la correction : le Technicien supprimait
        le mémo sans montant du bureau (204)."""
        from apps.installations.models import VoiceMemo
        texte = 'Rail coupé au bon repère.'
        for auteur in (self.resp, None):   # du bureau, puis sans auteur connu
            memo = self._memo_sonore(texte, auteur)
            self.assertIs(self._peut_supprimer(self.tech, memo), False)
            par_la_photo = _api(self.tech).post(
                f'{BASE}/interventions/{self.iv.id}/supprimer-photo/', {'photo': memo.audio_id}, format='json')
            for r in (self._supprimer_memo(self.tech, memo), par_la_photo):
                self.assertEqual(r.status_code, 403, getattr(r, 'data', r))
                self.assertEqual(r.data['code'], 'droit_manquant')
                self.assertIn("pas enregistré ce mémo", r.data['detail'])
            self.assertTrue(VoiceMemo.objects.filter(pk=memo.pk, audio_id=memo.audio_id).exists())
        for user, auteur in ((self.tech, self.tech), (self.resp, self.tech), (self.directeur, None)):
            memo = self._memo(texte, auteur)
            self.assertIs(self._peut_supprimer(user, memo), True, user.username)
            self.assertEqual(self._supprimer_memo(user, memo).status_code, 204, user.username)

    def _lignes(self, user):
        r = _api(user).get(f'{BASE}/interventions/{self.iv.id}/historique/')
        self.assertEqual(r.status_code, 200, r.data)
        return r.json()

    def test_la_suppression_d_un_memo_garde_qui_quand_et_le_texte(self):
        for user, texte in ((self.tech, 'Rail coupé au bon repère.'), (self.resp, TEXTE)):
            memo = self._memo(texte, user)
            marque = f'voicememo:{memo.pk}:transcript:corbeille'
            self.assertEqual(self._supprimer_memo(user, memo).status_code, 204)
            ligne, = [x for x in self._lignes(self.directeur) if x['field'] == marque]
            self.assertIn('Mémo vocal mis à la corbeille', ligne['body'])
            self.assertIn(texte, ligne['body'])   # le Directeur lit tout
            self.assertTrue(ligne['user_nom'])
            self.assertTrue(ligne['created_at'])
            vue, = [x for x in self._lignes(self.tech) if x['field'] == marque]
            self.assertEqual(vue['user_nom'], ligne['user_nom'])   # QUI reste lisible
            self.assertNotIn(CHIFFRE, vue['body'])
        self.assertIn(texte_libre.MENTION, vue['body'])
        self.assertIn('Carrelage fendu', vue['body'])

    def test_un_memo_sans_texte_le_dit_dans_l_historique(self):
        memo = self._memo('', self.tech)
        self.assertEqual(self._supprimer_memo(self.tech, memo).status_code, 204)
        self.assertIn('sans texte', self._lignes(self.directeur)[0]['body'])

    def test_la_modification_d_un_memo_garde_l_ancien_et_le_nouveau(self):
        memo = self._memo('Rail coupé.', self.resp)
        url = f'{BASE}/interventions/{self.iv.id}/modifier-memo/'
        for user, texte in ((self.tech, 'Rail coupé au bon repère.'), (self.resp, TEXTE)):
            r = _api(user).post(url, {'memo': memo.id, 'transcript': texte}, format='json')
            self.assertEqual(r.status_code, 200, r.data)
        marque = f'voicememo:{memo.pk}:transcript'
        lues = {(x['kind'], x['field_label'], x['old_value'], x['new_value'])
                for x in self._lignes(self.directeur) if x['field'] == marque}
        self.assertEqual(lues, {
            ('modification', 'Mémo vocal', 'Rail coupé.', 'Rail coupé au bon repère.'),
            ('modification', 'Mémo vocal', 'Rail coupé au bon repère.', TEXTE)})
        vues = [x for x in self._lignes(self.tech) if x['field'] == marque]
        self.assertEqual(len(vues), 2)
        self.assertNotIn(CHIFFRE, json.dumps(vues, ensure_ascii=False))

    def _piece(self, nom='son.webm', mime='audio/webm'):
        from django.contrib.contenttypes.models import ContentType

        from apps.records.models import Attachment
        return Attachment.objects.create(
            company=self.company, content_type=ContentType.objects.get_for_model(Intervention),
            object_id=self.iv.id, file_key=f'test/{nom}', filename=nom, size=3, mime=mime)

    def _memo_sonore(self, texte, auteur):
        memo = self._memo(texte, auteur)
        memo.audio = self._piece()
        memo.save(update_fields=['audio'])
        return memo

    def _ecoutes(self, user, memo):
        """Le même son par ses deux adresses : la sienne et celle des photos."""
        base = f'{BASE}/interventions/{self.iv.id}'
        with mock.patch('apps.records.storage.fetch_attachment', return_value=(b'son', None)):
            return [_api(user).get(f'{base}/{chemin}/fichier/')
                    for chemin in (f'memos/{memo.id}', f'photos/{memo.audio_id}')]

    def _son_servi(self, user, memo):
        """``(adresse, réservé)`` du mémo, dans ``memos/`` puis à la réception."""
        lu = _api(user).get(f'{BASE}/interventions/{self.iv.id}/memos/')
        self.assertEqual(lu.status_code, 200, lu.data)
        ligne = {m['id']: m for m in lu.data}[memo.id]
        Reserve.objects.filter(installation=self.inst, retiree_le__isnull=True).update(memo=memo)
        lu = _api(user).get(f'{BASE}/chantiers/{self.inst.id}/reception/')
        self.assertEqual(lu.status_code, 200, lu.data)
        recu = [r['memo'] for r in lu.data['reserves'] if r['memo']][0]
        return ((ligne['audio_url'], ligne['audio_reserve']), (recu['url'], recu['audio_reserve']))

    def _pieces_de_la_galerie(self, user):
        r = _api(user).get(f'{BASE}/interventions/{self.iv.id}/photos/')
        self.assertEqual(r.status_code, 200, r.data)
        return [p['id'] for p in r.data['sans_creneau']]

    def test_son_d_un_memo_a_montant_reserve_sur_tous_ses_chemins(self):
        """Un son ne se masque pas en partie : texte réservé, son réservé."""
        memo = self._memo_sonore(TEXTE, self.resp)
        self.assertEqual(self._son_servi(self.tech, memo), ((None, True), (None, True)))
        self.assertNotIn(memo.audio_id, self._pieces_de_la_galerie(self.tech))
        for r in self._ecoutes(self.tech, memo):
            self.assertEqual(r.status_code, 403, getattr(r, 'data', r))
            self.assertEqual(r.data['code'], 'droit_manquant')
            self.assertIn('Enregistrement réservé au bureau', r.data['detail'])
        with mock.patch('apps.records.views.fetch_attachment', return_value=(b'son', None)):
            r = _api(self.tech).get(f'/api/django/records/attachments/{memo.audio_id}/download/')
        self.assertEqual(r.status_code, 404)
        # Le bureau l'entend, par les deux adresses.
        for user in (self.resp, self.directeur):
            for url, reserve in self._son_servi(user, memo):
                self.assertTrue(url.endswith(f'/memos/{memo.id}/fichier/'), url)
                self.assertIs(reserve, False)
            # P410-03 — un son n'est pas une photo : il se lit par ``memos/``.
            self.assertNotIn(memo.audio_id, self._pieces_de_la_galerie(user))
            for r in self._ecoutes(user, memo):
                self.assertEqual((r.status_code, r.content), (200, b'son'), user.username)

    def test_telechargement_generique_du_son_reserve_404_sans_le_droit_des_prix(self):
        """Un compte qui gère les rôles (il passe la portée de ``records``) mais
        ne voit pas les prix n'obtient pas le son réservé."""
        gerant = User.objects.create_user(
            username='gerant-p45', password='x', company=self.company,
            role=Role.objects.create(
                company=self.company, nom='Gérant des rôles',
                permissions=[*TECHNICIEN_PERMISSIONS, 'roles_gerer']))
        self.assertNotIn('prix_vente_voir', gerant.role.permissions)
        reserve = self._memo_sonore(TEXTE, self.resp).audio_id
        libre = self._memo_sonore('Goulotte à refixer.', self.resp).audio_id
        le_sien = self._memo_sonore(TEXTE, gerant).audio_id

        def telecharger(user, piece):
            return _api(user).get(f'/api/django/records/attachments/{piece}/download/')
        with mock.patch('apps.records.views.fetch_attachment', return_value=(b'son', None)) as lu:
            refus = telecharger(gerant, reserve)
            self.assertEqual(refus.status_code, 404)
            lu.assert_not_called()
            # Rien ne distingue ce refus d'une pièce inexistante.
            self.assertEqual(refus.data['detail'], telecharger(gerant, 999999999).data['detail'])
            for user, piece in ((gerant, libre), (gerant, le_sien),
                                (self.directeur, reserve), (self.directeur, libre)):
                r = telecharger(user, piece)
                self.assertEqual((r.status_code, r.content), (200, b'son'), user.username)

    def test_l_auteur_entend_toujours_son_memo(self):
        from apps.installations.auteurs_textes import noter_retouche
        memo = self._memo_sonore(TEXTE, self.tech)
        for retouche in (False, True):   # puis le bureau retouche le texte
            if retouche:
                noter_retouche(memo, 'transcript', self.resp)
            for url, reserve in self._son_servi(self.tech, memo):
                self.assertTrue(url)
                self.assertIs(reserve, False)
            self.assertEqual([r.status_code for r in self._ecoutes(self.tech, memo)], [200, 200])

    def test_memo_sans_montant_ou_sans_transcription_reste_audible(self):
        for texte in ('Goulotte à refixer.', ''):
            memo = self._memo_sonore(texte, self.resp)
            for url, reserve in self._son_servi(self.tech, memo):
                self.assertTrue(url)
                self.assertIs(reserve, False)
            self.assertNotIn(memo.audio_id, self._pieces_de_la_galerie(self.tech))
            self.assertEqual([r.status_code for r in self._ecoutes(self.tech, memo)], [200, 200])

    def test_p49_01_qui_lit_le_memo_l_entend(self):
        memo = self._memo_sonore('Goulotte à refixer.', self.resp)
        etranger = User.objects.create_user(
            username='tech2-p49', password='x', company=self.company, role=self.tech.role)
        autre = Intervention.objects.create(
            company=self.company, installation=self.inst, technicien=self.tech,
            type_intervention='controle', created_by=self.resp)
        with mock.patch('apps.records.storage.fetch_attachment', return_value=(b'son', None)):
            for user in (self.tech, self.resp, self.directeur):
                lu = _api(user).get(f'{BASE}/interventions/{self.iv.id}/memos/')
                url = {m['id']: m['audio_url'] for m in lu.data}[memo.id]
                r = _api(user).get(url)
                self.assertEqual((r.status_code, r.content), (200, b'son'), user.username)
                self.assertEqual(r['Content-Type'], 'audio/webm')
            self.assertEqual(_api(etranger).get(url).status_code, 404)
            self.assertEqual(_api(self.tech).get(
                f'{BASE}/interventions/{autre.id}/memos/{memo.id}/fichier/').status_code, 404)

    def _hors_de_portee(self):
        """Un Technicien d'un autre chantier et le Directeur d'une autre société."""
        ailleurs = Company.objects.create(nom='P45B', slug='co-p45b')
        return (
            User.objects.create_user(
                username='tech-ailleurs', password='x', company=self.company, role=self.tech.role),
            User.objects.create_user(
                username='dir-ailleurs', password='x', company=ailleurs, role_legacy='admin'))

    def _fichier(self, user, url):
        with mock.patch('apps.records.storage.fetch_attachment', return_value=(b'son', None)):
            return _api(user).get(url)

    def test_qui_lit_la_reception_ouvre_la_photo_et_le_son(self):
        """L'intervention passe à un autre technicien : celui du chantier lit
        toujours la réception, donc ses fichiers."""
        voisin, etranger = self._hors_de_portee()
        Intervention.objects.filter(pk=self.iv.pk).update(technicien=self.resp)
        memo = self._memo_sonore('Goulotte à refixer.', self.resp)
        reserve = Reserve.objects.create(
            company=self.company, intervention=self.iv, description='Goulotte',
            photo=self._piece('goulotte.jpg', 'image/jpeg'), memo=memo)
        self.assertEqual(self._fichier(
            self.tech, f'{BASE}/interventions/{self.iv.id}/memos/{memo.id}/fichier/').status_code, 404)
        for user in (self.tech, self.resp, self.directeur):
            lu = _api(user).get(f'{BASE}/chantiers/{self.inst.id}/reception/')
            self.assertEqual(lu.status_code, 200, lu.data)
            ligne = {r['id']: r for r in lu.data['reserves']}[reserve.id]
            for piece, mime in (('photo', 'image/jpeg'), ('memo', 'audio/webm')):
                r = self._fichier(user, ligne[piece]['url'])
                self.assertEqual((r.status_code, r.content), (200, b'son'), user.username)
                self.assertEqual(r['Content-Type'], mime)
        for user in (voisin, etranger):
            self.assertEqual(_api(user).get(
                f'{BASE}/chantiers/{self.inst.id}/reception/').status_code, 404)
            for piece in ('photo', 'memo'):
                self.assertEqual(self._fichier(user, ligne[piece]['url']).status_code, 404, user.username)

    def test_son_reserve_refuse_aussi_par_la_reception(self):
        memo = self._memo_sonore(TEXTE, self.resp)
        reserve = Reserve.objects.create(
            company=self.company, installation=self.inst, description='Goulotte', memo=memo)
        base = f'{BASE}/chantiers/{self.inst.id}/reserves/{reserve.id}'
        r = self._fichier(self.tech, f'{base}/memos/{memo.id}/fichier/')
        self.assertEqual(r.status_code, 403, getattr(r, 'data', r))
        self.assertEqual(r.data['code'], 'droit_manquant')
        self.assertEqual(self._fichier(
            self.resp, f'{base}/memos/{memo.id}/fichier/').status_code, 200)
        # Désigné comme « photo » de la réserve, il ne sort pas davantage.
        Reserve.objects.filter(pk=reserve.pk).update(photo=memo.audio_id)
        self.assertEqual(self._fichier(self.tech, f'{base}/photo/fichier/').status_code, 404)

    def test_qui_lit_l_intervention_ouvre_la_plaque_et_la_photo_de_reserve(self):
        from apps.installations.models import ComponentSerial
        serie = ComponentSerial.objects.create(
            company=self.company, intervention=self.iv, designation='Onduleur', numero_serie='SN-1',
            created_by=self.resp, plaque_attachment=self._piece('plaque.jpg', 'image/jpeg'))
        reserve = Reserve.objects.create(
            company=self.company, intervention=self.iv, description='Goulotte',
            photo=self._piece('goulotte.jpg', 'image/jpeg'))
        base = f'{BASE}/interventions/{self.iv.id}'
        for user in (self.tech, self.resp, self.directeur):
            urls = [
                {x['id']: x for x in _api(user).get(f'{base}/serials/').data}[serie.id]['plaque_url'],
                {x['id']: x for x in _api(user).get(f'{base}/reserves/').data}[reserve.id]['photo_url']]
            for url in urls:
                r = self._fichier(user, url)
                self.assertEqual((r.status_code, r.content), (200, b'son'), user.username)
                self.assertEqual(r['Content-Type'], 'image/jpeg')
        for user in self._hors_de_portee():
            for url in urls:
                self.assertEqual(self._fichier(user, url).status_code, 404, user.username)
        # Une pièce d'un autre chantier, désignée par la réserve, ne sort pas.
        autre = Installation.objects.create(
            company=self.company, reference='CH-P45-B', created_by=self.resp)
        ailleurs = Intervention.objects.create(
            company=self.company, installation=autre, type_intervention='controle', created_by=self.resp)
        piece = self._piece('autre.jpg', 'image/jpeg')
        type(piece).objects.filter(pk=piece.pk).update(object_id=ailleurs.pk)
        Reserve.objects.filter(pk=reserve.pk).update(photo=piece)
        self.assertEqual(self._fichier(self.tech, urls[1]).status_code, 404)

    def _supprimer(self, user, geste, **corps):
        """``supprimer-photo`` / ``supprimer-serial`` ; ``[le corps du 403]``."""
        with mock.patch('apps.records.storage.delete_attachment') as efface:
            r = _api(user).post(f'{BASE}/interventions/{self.iv.id}/{geste}/', corps, format='json')
        if r.status_code == 403:
            self.assertEqual(r.data['code'], 'droit_manquant')
            self.assertIn('réservé au bureau', r.data['detail'])
            efface.assert_not_called()
        return r.status_code

    def test_supprimer_photo_n_efface_pas_le_son_d_un_memo_reserve(self):
        memo = self._memo_sonore(TEXTE, self.resp)
        son = memo.audio_id
        self.assertEqual(self._supprimer(self.tech, 'supprimer-photo', photo=son), 403)
        memo.refresh_from_db()   # intact
        self.assertEqual(memo.audio_id, son)
        self.assertEqual(self._supprimer(self.directeur, 'supprimer-photo', photo=son), 204)
        for texte in (TEXTE, 'Goulotte à refixer.'):
            memo = self._memo_sonore(texte, self.tech)
            self.assertEqual(self._supprimer(self.tech, 'supprimer-photo', photo=memo.audio_id), 204)

    def test_supprimer_photo_a_legende_reservee(self):
        from apps.installations.models import PhotoAnnotation
        from apps.records.models import Attachment

        def photo(legende, auteur):
            piece = self._piece('toit.jpg', 'image/jpeg')
            PhotoAnnotation.objects.create(
                company=self.company, attachment=piece, caption=legende, created_by=auteur)
            return piece.pk
        piece = photo(TEXTE, self.resp)
        self.assertEqual(self._supprimer(self.tech, 'supprimer-photo', photo=piece), 403)
        self.assertTrue(Attachment.objects.filter(pk=piece).exists())
        self.assertEqual(self._supprimer(self.resp, 'supprimer-photo', photo=piece), 204)
        for legende, auteur in ((TEXTE, self.tech), ('Tuile fendue.', self.resp)):
            self.assertEqual(self._supprimer(
                self.tech, 'supprimer-photo', photo=photo(legende, auteur)), 204)
        sans_legende = self._piece('sol.jpg', 'image/jpeg').pk
        self.assertEqual(self._supprimer(self.tech, 'supprimer-photo', photo=sans_legende), 204)

    def test_p411_01_la_corbeille_servie_est_celle_que_la_route_accepte(self):
        """``peut_supprimer`` faux ⇔ ``supprimer-photo`` répond 403 ; vrai ⇔ 204."""
        from apps.installations.models import PhotoAnnotation
        lecteur = User.objects.create_user(   # ventes, lit les chantiers, n'y écrit rien
            username='ventes-p411', password='x', company=self.company,
            role=Role.objects.create(
                company=self.company, nom='Admin Ventes', perimetre=PERIMETRE_VENTES,
                permissions=[*ADMIN_VENTES_PERMISSIONS, 'installation_voir']))
        Intervention.objects.filter(pk=self.iv.pk).update(created_by=lecteur)   # à sa portée
        url = f'{BASE}/interventions/{self.iv.id}'
        cas = (('du bureau, à montant', TEXTE, self.resp), ('la sienne', TEXTE, self.tech),
               ('sans montant', 'Tuile fendue.', self.resp), ('sans légende', None, None))
        for nom, user, attendu in (
                ('Directeur', self.directeur, [True] * 4), ('Responsable', self.resp, [True] * 4),
                ('Technicien', self.tech, [False, True, True, True]),
                ('Ventes', lecteur, [False] * 4)):
            pieces = []
            for _, legende, auteur in cas:
                pieces.append(self._piece('toit.jpg', 'image/jpeg'))
                if legende:
                    PhotoAnnotation.objects.create(company=self.company, attachment=pieces[-1],
                                                   caption=legende, created_by=auteur)
            r = _api(user).get(f'{url}/photos/')
            self.assertEqual(r.status_code, 200, r.data)
            servis = {p['id']: p['peut_supprimer'] for p in r.data['sans_creneau']}
            self.assertEqual([servis[p.pk] for p in pieces], attendu, nom)
            for (libelle, _, _), piece in zip(cas, pieces):
                with self.subTest(compte=nom, photo=libelle), mock.patch(
                        'apps.records.storage.delete_attachment'):
                    code = _api(user).post(f'{url}/supprimer-photo/', {'photo': piece.pk},
                                           format='json').status_code
                    self.assertEqual(code, 204 if servis[piece.pk] else 403)

    def test_supprimer_un_releve_de_serie_a_designation_reservee(self):
        from apps.installations.models import ComponentSerial

        def releve(designation, auteur, **champs):
            return ComponentSerial.objects.create(
                company=self.company, intervention=self.iv, designation=designation,
                numero_serie='SN-1', created_by=auteur, **champs).pk
        serie = releve(f'Onduleur ({CHIFFRE} DH)', self.resp)
        self.assertEqual(self._supprimer(self.tech, 'supprimer-serial', serial=serie), 403)
        self.assertTrue(ComponentSerial.objects.filter(pk=serie).exists())
        self.assertEqual(self._supprimer(self.resp, 'supprimer-serial', serial=serie), 204)
        for designation, auteur in ((f'Onduleur ({CHIFFRE} DH)', self.tech), ('Onduleur 5 kW', self.resp)):
            self.assertEqual(self._supprimer(
                self.tech, 'supprimer-serial', serial=releve(designation, auteur)), 204)
        # Déjà au parc : le refus d'état, le même pour tous.
        au_parc = releve(f'Onduleur ({CHIFFRE} DH)', self.resp, pousse_parc=True)
        for user in (self.tech, self.resp):
            self.assertEqual(self._supprimer(user, 'supprimer-serial', serial=au_parc), 409)

    def _lecture_seule(self):
        """Un compte Viewer, technicien de l'intervention : il la lit, sans
        aucun droit d'écriture."""
        viewer = User.objects.create_user(
            username='viewer-p45', password='x', company=self.company,
            role=Role.objects.create(company=self.company, nom='Viewer',
                                     permissions=list(VIEWER_PERMISSIONS)))
        Intervention.objects.filter(pk=self.iv.pk).update(technicien=viewer)
        return viewer

    def _verdicts(self, user, geste, cle, attendus):
        """``peut_supprimer`` servi à l'écran = ce que répond la route : vrai →
        204, faux → le statut de refus attendu (``attendus`` : id → statut)."""
        chemin = 'photos' if cle == 'photo' else 'serials'
        r = _api(user).get(f'{BASE}/interventions/{self.iv.id}/{chemin}/')
        self.assertEqual(r.status_code, 200, r.data)
        lignes = r.data['sans_creneau'] if cle == 'photo' else r.data
        servis = {ligne['id']: ligne['peut_supprimer'] for ligne in lignes}
        self.assertEqual(servis, {pk: statut == 204 for pk, statut in attendus.items()}, user.username)
        for pk, statut in attendus.items():
            with mock.patch('apps.records.storage.delete_attachment'):
                r = _api(user).post(f'{BASE}/interventions/{self.iv.id}/{geste}/', {cle: pk}, format='json')
            self.assertEqual(r.status_code, statut, getattr(r, 'data', r))

    def test_peut_supprimer_d_une_photo_dit_ce_que_fera_la_route(self):
        from apps.installations.models import PhotoAnnotation

        def photo(legende, auteur):
            piece = self._piece('toit.jpg', 'image/jpeg')
            PhotoAnnotation.objects.create(
                company=self.company, attachment=piece, caption=legende, created_by=auteur)
            return piece.pk
        reservee, sienne = photo(TEXTE, self.resp), photo(TEXTE, self.tech)
        libre = self._piece('sol.jpg', 'image/jpeg').pk
        # Un son n'est jamais dans la galerie (P410-03) : aucun verdict à servir.
        self._memo_sonore('Goulotte à refixer.', self.resp)
        self._verdicts(self.tech, 'supprimer-photo', 'photo',
                       {reservee: 403, sienne: 204, libre: 204})
        # Le bureau : la photo réservée se supprime aussi.
        self._verdicts(self.resp, 'supprimer-photo', 'photo', {reservee: 204})
        # Lecture seule : la photo se voit, la corbeille non.
        libre = self._piece('mur.jpg', 'image/jpeg').pk
        self._verdicts(self._lecture_seule(), 'supprimer-photo', 'photo', {libre: 403})

    def test_peut_supprimer_d_un_releve_dit_ce_que_fera_la_route(self):
        from apps.installations.models import ComponentSerial

        def releve(designation, auteur, **champs):
            return ComponentSerial.objects.create(
                company=self.company, intervention=self.iv, designation=designation,
                numero_serie='SN-1', created_by=auteur, **champs).pk
        cher = f'Onduleur ({CHIFFRE} DH)'
        reserve, sien, libre = releve(cher, self.resp), releve(cher, self.tech), releve('Onduleur', self.resp)
        au_parc = releve('Batterie', self.resp, pousse_parc=True)
        self._verdicts(self.tech, 'supprimer-serial', 'serial',
                       {reserve: 403, sien: 204, libre: 204, au_parc: 409})
        self._verdicts(self.resp, 'supprimer-serial', 'serial', {reserve: 204, au_parc: 409})
        self._verdicts(self._lecture_seule(), 'supprimer-serial', 'serial', {au_parc: 403})

    def test_supprimer_un_releve_dont_seules_les_caracteristiques_sont_reservees(self):
        from apps.installations.models import ComponentSerial

        def releve(caracteristiques):
            return ComponentSerial.objects.create(
                company=self.company, intervention=self.iv, designation='Onduleur',
                numero_serie='SN-1', created_by=self.resp,
                caracteristiques=caracteristiques).pk
        reserve = releve({'Remarque': f'payé {CHIFFRE} DH'})
        libre = releve({'Puissance': '5 kW'})
        r = _api(self.tech).post(f'{BASE}/interventions/{self.iv.id}/supprimer-serial/',
                                 {'serial': reserve}, format='json')
        self.assertEqual(r.status_code, 403, getattr(r, 'data', r))
        self.assertIn('caractéristiques', str(r.data['detail']))
        self.assertNotIn(CHIFFRE, str(r.data))
        self.assertTrue(ComponentSerial.objects.filter(pk=reserve).exists())
        self._verdicts(self.tech, 'supprimer-serial', 'serial', {reserve: 403, libre: 204})
        self._verdicts(self.resp, 'supprimer-serial', 'serial', {reserve: 204})

    def test_supprimer_une_photo_dont_seul_le_dessin_est_reserve(self):
        from apps.installations.models import PhotoAnnotation
        from apps.records.models import Attachment

        def photo(texte):
            piece = self._piece('toit.jpg', 'image/jpeg')
            PhotoAnnotation.objects.create(
                company=self.company, attachment=piece, caption='', created_by=self.resp,
                drawing=[{'type': 'texte', 'x': 1, 'y': 2, 'texte': texte}])
            return piece.pk
        reservee, libre = photo(f'payé {CHIFFRE} DH'), photo('fissure ici')
        r = _api(self.tech).post(f'{BASE}/interventions/{self.iv.id}/supprimer-photo/',
                                 {'photo': reservee}, format='json')
        self.assertEqual(r.status_code, 403, getattr(r, 'data', r))
        self.assertIn('dessin', str(r.data['detail']))
        self.assertNotIn(CHIFFRE, str(r.data))
        self.assertTrue(Attachment.objects.filter(pk=reservee).exists())
        self._verdicts(self.tech, 'supprimer-photo', 'photo', {reservee: 403, libre: 204})
        self._verdicts(self.resp, 'supprimer-photo', 'photo', {reservee: 204})

    def test_photo_d_une_reserve_du_chantier_et_non_reservee(self):
        """Par l'intervention et par la fiche : une pièce d'ailleurs ou qui
        n'est pas une image, 409 ; une légende réservée, 403 ; rien n'est écrit."""
        from django.contrib.contenttypes.models import ContentType
        from apps.installations.models import PhotoAnnotation
        from apps.records.models import Attachment
        autre = Installation.objects.create(company=self.company, reference='CH-P45-B', created_by=self.resp)

        def sur(chantier, nom):
            piece = self._piece(nom, 'image/jpeg')
            Attachment.objects.filter(pk=piece.pk).update(
                content_type=ContentType.objects.get_for_model(Installation), object_id=chantier.pk)
            return piece
        ailleurs, ici = sur(autre, 'voisin.jpg'), sur(self.inst, 'toit.jpg')
        notice, sienne = self._piece('notice.pdf', 'application/pdf'), self._piece('pose.jpg', 'image/jpeg')
        reservee = sur(self.inst, 'cher.jpg')
        PhotoAnnotation.objects.create(
            company=self.company, attachment=reservee, caption=TEXTE, created_by=self.resp)
        reserve = Reserve.objects.create(company=self.company, installation=self.inst, description='Rayure')
        avant = Reserve.objects.count()

        def creer(user, piece):
            return _api(user).post(f'{BASE}/interventions/{self.iv.id}/ajouter-reserve/',
                                   {'description': 'Rayure', 'photo': piece.pk}, format='json')

        def joindre(user, piece):
            return _api(user).post(f'{BASE}/chantiers/{self.inst.id}/reserves/{reserve.pk}/photo/',
                                   {'photo': piece.pk}, format='json')
        for geste in (creer, joindre):
            for piece, statut in ((ailleurs, 409), (notice, 409), (reservee, 403)):
                with self.subTest(geste=geste.__name__, piece=piece.filename):
                    r = geste(self.tech, piece)
                    self.assertEqual(r.status_code, statut, r.data)
                    self.assertNotIn(CHIFFRE, str(r.data))
        self.assertEqual(Reserve.objects.count(), avant)
        reserve.refresh_from_db()
        self.assertIsNone(reserve.photo_id)
        for user, piece in ((self.tech, ici), (self.tech, sienne), (self.resp, reservee)):
            r = creer(user, piece)
            self.assertEqual((r.status_code, r.data['photo']), (201, piece.pk), r.data)
        self.assertEqual(joindre(self.resp, reservee).status_code, 200)

    def test_peut_supprimer_d_un_memo_suit_le_droit_d_ecrire(self):
        memo = self._memo('Rail coupé au bon repère.', self.resp)
        lecteur = self._lecture_seule()
        self.assertIs(self._peut_supprimer(lecteur, memo), False)
        self.assertEqual(self._supprimer_memo(lecteur, memo).status_code, 403)
        self.assertIs(self._peut_supprimer(self.resp, memo), True)

    def test_photo_et_releve_neufs_portent_peut_supprimer(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        meta = {'file_key': 'test/neuve.png', 'filename': 'neuve.png', 'size': 3, 'mime': 'image/png'}
        base = f'{BASE}/interventions/{self.iv.id}'
        with mock.patch('apps.records.storage.store_attachment', return_value=(meta, None)):
            r = _api(self.tech).post(f'{base}/ajouter-photo/', {
                'file': SimpleUploadedFile('neuve.png', b'png', content_type='image/png')}, format='multipart')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertIs(r.data['peut_supprimer'], True)
        self.assertIn('horodatage_serveur', r.data)
        r = _api(self.tech).post(f'{base}/ajouter-serial/', {'designation': 'Onduleur 5 kW'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertIs(r.data['peut_supprimer'], True)

    def _ligne(self, **champs):
        from apps.installations import field_capture
        from apps.installations.models import ConsommationLigne
        return ConsommationLigne.objects.create(**{
            'company': self.company, 'consommation': field_capture.ensure_consommation(self.iv),
            'designation': 'Câble 6 mm²', 'quantite_prevue': 0, 'quantite_utilisee': 10,
            'hors_nomenclature': True, **champs})

    def _supprimer_ligne(self, user, ligne_id):
        return _api(user).post(f'{BASE}/interventions/{self.iv.id}/supprimer-ligne-consommation/',
                               {'ligne': ligne_id}, format='json')

    def test_p49_02_ligne_du_bureau_avec_montant_non_supprimee_par_le_technicien(self):
        from apps.installations.models import ConsommationLigne
        for champ in ('justification', 'designation'):
            ligne = self._ligne(**{champ: TEXTE})
            r = self._supprimer_ligne(self.tech, ligne.id)
            self.assertEqual(r.status_code, 403, getattr(r, 'data', r))
            self.assertEqual(r.data['code'], 'droit_manquant')
            self.assertIn('réservé au bureau', r.data['detail'])
            ligne.refresh_from_db()   # intacte
            self.assertEqual(getattr(ligne, champ), TEXTE)
            bureau = self.resp if champ == 'justification' else self.directeur
            self.assertEqual(self._supprimer_ligne(bureau, ligne.id).status_code, 204)
            self.assertFalse(ConsommationLigne.objects.filter(pk=ligne.pk).exists())

    def test_acht1966_le_technicien_ne_supprime_que_sa_ligne(self):
        """Une ligne du bureau, même sans montant, reste : 403 en clair ; le
        bureau la supprime. ROUGE sans la correction : 204."""
        from apps.installations.models import ConsommationLigne
        r = _api(self.resp).post(
            f'{BASE}/interventions/{self.iv.id}/ajouter-ligne-consommation/',
            {'designation': 'Rail', 'quantite_utilisee': 2}, format='json')
        self.assertEqual(r.status_code, 201, getattr(r, 'data', r))
        sans_auteur = self._ligne(justification='Rail coupé au bon repère.')
        for pk in (r.data['id'], sans_auteur.id):
            refus = self._supprimer_ligne(self.tech, pk)
            self.assertEqual(refus.status_code, 403, getattr(refus, 'data', refus))
            self.assertEqual(refus.data['code'], 'droit_manquant')
            self.assertIn("pas saisi cette ligne", refus.data['detail'])
            self.assertTrue(ConsommationLigne.objects.filter(pk=pk).exists())
            self.assertEqual(self._supprimer_ligne(self.resp, pk).status_code, 204)

    def test_p49_02_auteur_ou_ligne_sans_montant_se_supprime(self):
        r = _api(self.tech).post(
            f'{BASE}/interventions/{self.iv.id}/ajouter-ligne-consommation/',
            {'designation': 'Câble 6 mm²', 'quantite_utilisee': 2, 'justification': TEXTE},
            format='json')
        self.assertEqual(r.status_code, 201, getattr(r, 'data', r))
        self.assertIn(CHIFFRE, r.data['justification'])   # il relit son texte
        self.assertEqual(self._supprimer_ligne(self.tech, r.data['id']).status_code, 204)
        r = _api(self.tech).post(
            f'{BASE}/interventions/{self.iv.id}/ajouter-ligne-consommation/',
            {'designation': 'Rail', 'quantite_utilisee': 1}, format='json')
        self.assertEqual(self._supprimer_ligne(self.tech, r.data['id']).status_code, 204)

    def test_champs_libres_du_chantier(self):
        Installation.objects.filter(pk=self.inst.pk).update(
            notes=TEXTE, acces_instructions=TEXTE)
        self._un_lecteur(f'{BASE}/chantiers/{self.inst.id}/')

    def test_p47_01_compte_rendu_pdf_de_l_intervention_lu_par_le_technicien(self):
        """P47-01 — le PDF « Compte-rendu » téléchargé par le technicien : la
        section « Accès au site » passe par le même point de masque que l'écran
        (ni montant ni mention interne), pour tout profil — document du client."""
        from unittest import mock

        from apps.installations import intervention_pdf
        Installation.objects.filter(pk=self.inst.pk).update(
            acces_instructions='Gardien 900 DH, reste 4 500 à encaisser au portail vert.')
        rendus = []

        def capter(html):
            rendus.append(html)
            return b'%PDF-test'
        url = f'{BASE}/interventions/{self.iv.id}/compte-rendu/'
        with mock.patch.object(intervention_pdf, '_html_to_pdf', side_effect=capter):
            self.assertEqual(_api(self.tech).get(url).status_code, 200)
            self.assertEqual(_api(self.directeur).get(url).status_code, 200)
        technicien, directeur = rendus
        self.assertNotIn('900 DH', technicien)
        self.assertNotIn('4 500', technicien)
        self.assertNotIn(CHIFFRE, technicien)
        self.assertIn('Gardien', technicien)
        self.assertNotIn(texte_libre.MENTION, technicien)
        # CHOIX (24/12) : document remis au client — aucun montant écrit,
        # quel que soit le profil qui l'imprime (Directeur compris).
        self.assertEqual(directeur.count('900 DH') + directeur.count('4 500'), 0)

    def test_f1_compte_rendu_ouvert_par_le_technicien_sans_nombre_nu(self):
        """F1 — ce que l'écran lui masque ne s'imprime pas ; le Directeur et la
        porte publique du client gardent la détection stricte."""
        from apps.installations import intervention_pdf
        Installation.objects.filter(pk=self.inst.pk).update(acces_instructions='\n'.join(NOMBRES_NUS))
        for texte in NOMBRES_NUS:
            Reserve.objects.create(company=self.company, installation=self.inst,
                                   intervention=self.iv, description=texte)
        rendus = []

        def capter(html):  # sans les images embarquées (« 12K » par hasard)
            rendus.append(re.sub(r'base64,[A-Za-z0-9+/=]+', '', html))
            return b'%PDF-test'
        url = f'{BASE}/interventions/{self.iv.id}/compte-rendu/'
        with mock.patch.object(intervention_pdf, '_html_to_pdf', side_effect=capter):
            for user in (self.tech, self.directeur, self.tech):
                self.assertEqual(_api(user).get(url).status_code, 200)
            intervention_pdf.compte_rendu_pdf(self.iv, prenoms=True)
        technicien, directeur, encore, public = rendus
        for texte, nombre in NOMBRES_NUS.items():
            for html in (technicien, encore):
                self.assertNotIn(texte, html)
                if '%' not in nombre:  # « 20 % » s'écrit aussi dans la mise en page
                    self.assertNotIn(nombre, html)
            for html in (directeur, public):
                self.assertIn(texte, html)
        self.assertIn('Bennani', technicien)
        self.assertNotIn('1 DH', technicien)

    def test_b1_compte_rendu_du_bureau_sans_montant_dans_les_designations(self):
        """Garde de fusion B1 — la désignation saisie à la main s'imprime sans
        montant, quel que soit le profil ; celle du catalogue, mot pour mot."""
        from apps.installations import intervention_pdf
        from apps.installations.models import ComponentSerial
        from apps.stock.models import Produit
        coffret = Produit.objects.create(
            company=self.company, nom='Coffret DH 63', sku='B1-COF', prix_vente=1, quantite_stock=1)
        self._ligne(designation='Location nacelle 900 DH')
        self._ligne(designation='Coffret DH 63', produit=coffret)
        cons = self._ligne(designation='Pose de nuit 900 DH', produit=coffret).consommation
        # ACHT1910 — le client ne lit que des quantités validées.
        type(cons).objects.filter(pk=cons.pk).update(valide=True)
        self.iv.refresh_from_db()
        ComponentSerial.objects.create(
            company=self.company, intervention=self.iv, designation='Batterie prêtée 900 DH',
            numero_serie='DH900123', caracteristiques={'modele': 'B51, payé 900 DH', 'puissance_wc': 710,
                                                       'fabricant': 'Dyness, payé 900 DH'})
        ComponentSerial.objects.create(company=self.company, intervention=self.iv, produit=coffret)
        self.assertCountEqual(
            [li['designation'] for li in intervention_pdf._consommation_payload(self.iv)
             if li['hors_nomenclature']],
            ['Location nacelle', 'Coffret DH 63', 'Pose de nuit'])
        series = {s['designation']: (s['numero_serie'], s['details'])
                  for s in intervention_pdf._serials_payload(self.iv)}
        self.assertEqual(set(series), {'Batterie prêtée', 'Coffret DH 63'})
        self.assertEqual(series['Batterie prêtée'][0], 'DH900123')
        self.assertIn('Modèle B51 · 710 Wc · Dyness', series['Batterie prêtée'][1])
        self.assertNotIn('900', series['Batterie prêtée'][1])
        rendus = []

        def capter(html):
            rendus.append(html)
            return b'%PDF-test'
        with mock.patch.object(intervention_pdf, '_html_to_pdf', side_effect=capter):
            for user in (self.tech, self.directeur):
                r = _api(user).get(f'{BASE}/interventions/{self.iv.id}/compte-rendu/')
                self.assertEqual(r.status_code, 200, user.username)
        self.assertEqual(len(rendus), 2)
        for html in rendus:
            self.assertNotIn('900', html.replace('DH900123', ''))
            for garde in ('Location nacelle', 'Coffret DH 63', 'DH900123'):
                self.assertIn(garde, html)

    def test_champs_libres_de_l_intervention(self):
        Intervention.objects.filter(pk=self.iv.pk).update(compte_rendu=TEXTE)
        self._un_lecteur(f'{BASE}/interventions/{self.iv.id}/')

    def test_consignes_et_horaires_lus_mot_pour_mot(self):
        """Règle définitive : seuls les prix sont masqués. Un code, une heure,
        un téléphone, une mesure restent lus tels quels par le Technicien."""
        consigne = 'Code portail 4582, sonner à 9 h, gardien au 06 12 34 56 78'
        horaires = 'Ouvert de 8 h 30 à 12 h, fermé le vendredi'
        Installation.objects.filter(pk=self.inst.pk).update(
            acces_instructions=consigne, horaires_acces=horaires,
            notes='Compteur total : 45872')
        for user in (self.tech, self.resp):
            lu = self._lu(user, f'{BASE}/chantiers/{self.inst.id}/')
            for texte in (consigne, horaires, 'Compteur total : 45872'):
                self.assertIn(texte, lu, user.username)

    def test_l_auteur_lit_et_ecrit_son_texte(self):
        """Dernier auteur connu par le journal du champ : il lit le montant
        qu'il a écrit lui-même et peut le corriger."""
        Installation.objects.filter(pk=self.inst.pk).update(notes=TEXTE)
        from apps.installations.models import InstallationActivity
        InstallationActivity.objects.create(
            company=self.company, installation=self.inst, user=self.tech,
            kind='modification', field='notes', field_label='Notes')
        r = _api(self.tech).get(f'{BASE}/chantiers/{self.inst.id}/')
        self.assertEqual(r.data['notes'], TEXTE)
        self.inst.refresh_from_db()   # ``notes`` posé par ``update`` : relu de la base
        self.assertTrue(texte_libre.ecrire(self.inst, 'notes', 'Corrigé', self.tech))
        # Un autre technicien, non auteur : le montant seul est masqué.
        autre = User.objects.create_user(
            username='tech2-p45', password='x', company=self.company, role=self.tech.role)
        self.assertFalse(texte_libre.est_auteur(self.inst, 'notes', autre))
        self.assertTrue(texte_libre.reserve(self.inst, 'notes', autre))

    def test_le_technicien_relit_la_justification_qu_il_a_ecrite(self):
        """G3 + B1 par la route : il écrit un montant dans SA justification,
        la relit en clair ; un autre Technicien la lit masquée et ne peut ni
        l'écraser ni la vider (texte masqué renvoyé compris)."""
        from apps.installations import field_capture
        from apps.installations.models import ConsommationLigne
        cons = field_capture.ensure_consommation(self.iv)
        ligne = ConsommationLigne.objects.create(
            company=self.company, consommation=cons, designation='Câble 6 mm²',
            quantite_prevue=10, quantite_utilisee=10, hors_nomenclature=True)
        url = f'{BASE}/interventions/{self.iv.id}/modifier-ligne-consommation/'
        sienne = f'Câble abîmé, refacturé {CHIFFRE} DH'
        r = _api(self.tech).post(url, {'ligne': ligne.id, 'justification': sienne}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        ligne.refresh_from_db()
        self.assertEqual(ligne.justification, sienne)
        self.assertTrue(texte_libre.est_auteur(ligne, 'justification', self.tech))
        autre = User.objects.create_user(
            username='tech3-p45', password='x', company=self.company, role=self.tech.role)
        Intervention.objects.filter(pk=self.iv.pk).update(technicien=autre)
        for envoi in (f'Câble abîmé, refacturé {texte_libre.MENTION}', '', 'Chute de 2 m'):
            r = _api(autre).post(url, {'ligne': ligne.id, 'justification': envoi}, format='json')
            self.assertEqual(r.status_code, 200, r.data)
            ligne.refresh_from_db()
            self.assertEqual(ligne.justification, sienne, envoi)

    def test_un_champ_reserve_est_ignore_le_reste_est_enregistre(self):
        reserve = Reserve.objects.get(intervention=self.iv)
        # Levée, elle ne se modifie plus du tout : la règle se lit sur une ouverte.
        Reserve.objects.filter(pk=reserve.pk).update(statut='ouverte')
        url = f'{BASE}/interventions/{self.iv.id}/modifier-reserve/'
        # Texte masqué renvoyé tel quel, mention effacée, tout autre texte,
        # vide : jamais un refus, l'original reste, la réponse le dit.
        envois = (f"Carrelage fendu à l'entrée.\nRetenue de {texte_libre.MENTION} sur le solde.",
                  'Carrelage fendu.', 'Joint à refaire', '')
        for envoi in envois:
            r = _api(self.tech).post(
                url, {'reserve': reserve.id, 'description': envoi, 'assignee': self.tech.id},
                format='json')
            self.assertEqual(r.status_code, 200, r.data)
            self.assertEqual(r.data['champs_ignores'],
                             [{'champ': 'description', 'motif': 'montant_reserve_au_bureau'}])
            reserve.refresh_from_db()
            self.assertEqual(reserve.description, TEXTE)
            self.assertEqual(reserve.assignee_id, self.tech.id)   # le reste est écrit
        # Le Responsable écrit le même champ.
        r = _api(self.resp).post(
            url, {'reserve': reserve.id, 'description': TEXTE + ' Vu.'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertNotIn('champs_ignores', r.data)
        # Une réserve SANS montant reste modifiable par le Technicien.
        Reserve.objects.filter(pk=reserve.pk).update(description='Compteur total : 45872')
        r = _api(self.tech).post(
            url, {'reserve': reserve.id, 'description': 'Joint à refaire'},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertNotIn('champs_ignores', r.data)
        reserve.refresh_from_db()
        self.assertEqual(reserve.description, 'Joint à refaire')

    def _geste(self, user, geste, **corps):
        r = _api(user).post(f'{BASE}/interventions/{self.iv.id}/{geste}/', corps, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        return r.json()

    def test_nom_d_une_photo_a_creneau_lu_comme_un_nom_de_fichier(self):
        """Sans son préfixe de créneau, le nom reste jugé comme un nom de
        fichier : une puissance se lit, un montant écrit est masqué."""
        noms = {'schema 12K.jpg': 'schema 12K.jpg',
                f'devis {CHIFFRE} DH.jpg': f'devis {texte_libre.MENTION}.jpg'}
        pieces = {self._piece(f'slot:pose|{nom}', 'image/jpeg').pk: nom for nom in noms}
        for user in (self.tech, self.resp):
            r = _api(user).get(f'{BASE}/interventions/{self.iv.id}/photos/')
            self.assertEqual(r.status_code, 200, r.data)
            corps = json.loads(r.content)
            photos = [p for creneau in corps['autres'] for p in creneau['photos']]
            lus = {pieces[p['id']]: p['filename'] for p in photos if p['id'] in pieces}
            self.assertEqual(lus, noms if user == self.tech else {n: n for n in noms}, user.username)

    def test_caracteristiques_d_un_releve_lues_masquees_puis_renvoyees(self):
        """Lues par le Technicien, renvoyées telles quelles : l'original reste."""
        from apps.installations.models import ComponentSerial
        original = {'puissance': '5 kW', 'phases': 3, 'note': f'Repris contre {CHIFFRE} DH au client'}
        serie = ComponentSerial.objects.create(
            company=self.company, intervention=self.iv, designation='Onduleur', numero_serie='SN-J1',
            caracteristiques=original, created_by=self.resp)
        url = f'{BASE}/interventions/{self.iv.id}/serials/'

        def lues(user):
            return next(x for x in _api(user).get(url).json() if x['id'] == serie.pk)['caracteristiques']

        def envoyer(user, valeur):
            rendu = self._geste(user, 'modifier-serial', serial=serie.pk, caracteristiques=valeur)
            serie.refresh_from_db()
            return rendu
        lu = lues(self.tech)
        self.assertEqual(lu['note'], f'Repris contre {texte_libre.MENTION} au client')
        for envoi in (lu, json.dumps(lu)):   # objet, ou chaîne d'un corps multipart
            self.assertNotIn('champs_ignores', envoyer(self.tech, envoi))
            self.assertEqual(serie.caracteristiques, original)
        self.assertEqual(lues(self.resp), original)   # le bureau lit son texte entier
        # Le reste s'écrit ; le texte réservé vidé, retiré ou remplacé reste, et la réponse le dit.
        for note in ({'note': ''}, {}, {'note': 12}):
            rendu = envoyer(self.tech, {'puissance': '6 kW', 'tension': 400, **note})
            self.assertEqual(serie.caracteristiques,
                             {'puissance': '6 kW', 'tension': 400, 'note': original['note']})
            self.assertEqual(rendu['champs_ignores'],
                             [{'champ': 'caracteristiques', 'motif': 'montant_reserve_au_bureau'}])
            self.assertNotIn(CHIFFRE, json.dumps(rendu))
        envoyer(self.tech, None)
        self.assertEqual(serie.caracteristiques, {'note': original['note']})
        # Une ligne ajoutée suit le texte du bureau ; trop longue, le texte du bureau reste entier.
        envoyer(self.tech, {'note': lu['note'] + '\nVis changées'})
        self.assertEqual(serie.caracteristiques, {'note': original['note'] + '\nVis changées'})
        envoyer(self.tech, {'note': 'x' * 250 + '\n' + lu['note']})
        self.assertIn(original['note'], serie.caracteristiques['note'])
        # Le bureau écrit tout, sauf la mention d'un écran recopiée.
        envoyer(self.resp, {'note': f'Devis {texte_libre.MENTION}', 'autre': texte_libre.MENTION})
        self.assertNotIn(texte_libre.MENTION, json.dumps(serie.caracteristiques, ensure_ascii=False))
        self.assertNotIn('champs_ignores', envoyer(self.resp, {'phases': 1}))
        self.assertEqual(serie.caracteristiques, {'phases': 1})
        envoyer(self.tech, {'puissance': '3 kW'})   # rien de réservé : il écrit librement
        self.assertEqual(serie.caracteristiques, {'puissance': '3 kW'})

    def test_dessin_d_une_photo_lu_masque_puis_renvoye(self):
        """Lu par le Technicien, renvoyé tel quel : l'original reste."""
        from apps.installations.models import PhotoAnnotation
        trait = {'type': 'trait', 'points': [[0.1, 0.2], [0.3, 0.4]]}
        texte = {'type': 'texte', 'x': 0.5, 'texte': f'Retenue de {CHIFFRE} DH'}
        piece = self._piece('toit.jpg', 'image/jpeg')
        dessin = PhotoAnnotation.objects.create(
            company=self.company, attachment=piece, drawing=[trait, texte], created_by=self.resp)

        def lu_par(user):
            # Seule la réponse de ce geste rend le dessin : une annotation sans dessin le relit.
            return self._geste(user, 'annoter-photo', photo=piece.pk)['drawing']

        def envoyer(user, valeur):
            rendu = self._geste(user, 'annoter-photo', photo=piece.pk, drawing=valeur)
            dessin.refresh_from_db()
            return rendu
        lu = lu_par(self.tech)
        self.assertEqual(lu, [trait, {**texte, 'texte': f'Retenue de {texte_libre.MENTION}'}])
        self.assertNotIn('champs_ignores', envoyer(self.tech, lu))
        self.assertEqual(dessin.drawing, [trait, texte])
        self.assertEqual(lu_par(self.resp), [trait, texte])
        # Texte déplacé, trait ajouté, ordre changé : la saisie s'écrit, le montant reste.
        cercle = {'type': 'cercle', 'x': 1}
        envoyer(self.tech, [cercle, {**lu[1], 'x': 0.9}, trait])
        self.assertEqual(dessin.drawing, [cercle, {**texte, 'x': 0.9}, trait])
        # Retiré ou réécrit : il est remis, et la réponse le dit.
        for envoi in ([cercle], [cercle, {**lu[1], 'texte': f'Vu {texte_libre.MENTION}'}]):
            rendu = envoyer(self.tech, envoi)
            self.assertEqual(dessin.drawing, [cercle, {**texte, 'x': 0.9}])
            self.assertEqual(rendu['champs_ignores'],
                             [{'champ': 'drawing', 'motif': 'montant_reserve_au_bureau'}])
            self.assertNotIn(CHIFFRE, json.dumps(rendu))
        # Légende seule : le dessin ne bouge pas. Le bureau efface tout.
        self._geste(self.tech, 'annoter-photo', photo=piece.pk, caption='Tuile fendue')
        dessin.refresh_from_db()
        self.assertEqual(dessin.drawing, [cercle, {**texte, 'x': 0.9}])
        self.assertNotIn('champs_ignores', envoyer(self.resp, []))
        self.assertEqual(dessin.drawing, [])


class GelMenaceTests(_Socle, TestCase):
    """N° 40 (vérité d'un document du client) et N° 11 (synchro terrain)."""

    def test_n40_l_acte_part_du_texte_d_origine(self):
        """PV demandé par un Technicien, trois réserves : jamais la mention
        interne ; « prix » sans nombre et la réserve sans rien restent
        entières. La version sans montant est faite par l'acte (mode ACTE)."""
        from unittest import mock

        from apps.documents.contrats import faits_chantier
        from apps.installations.selectors_recette import reserves_pour_acte
        from core import audit_registry
        Reserve.objects.filter(installation=self.inst).delete()
        textes = (f'Carrelage fendu, retenue de {CHIFFRE} DH',
                  'Prix du câble à revoir, rangée 3 panneau 12',
                  'Goulotte à refixer')
        for texte in textes:
            Reserve.objects.create(company=self.company, installation=self.inst,
                                   origine='reception', description=texte)
        with mock.patch.object(audit_registry, 'current_request',
                               return_value=SimpleNamespace(user=self.tech)):
            lignes, _ = reserves_pour_acte(self.inst)
        self.assertEqual(len(lignes), 3)
        for texte, ligne in zip(textes, lignes):
            self.assertTrue(ligne.startswith(texte), ligne)
            self.assertNotIn(texte_libre.MENTION, ligne)
        sans = [faits_chantier.reserve_sans_montant(ligne, n) for n, ligne in enumerate(lignes, 1)]
        # Le défaut, la date restent ; seule la proposition du montant part.
        self.assertTrue(sans[0].startswith('Carrelage fendu (signalée le '), sans[0])
        self.assertNotIn(CHIFFRE, sans[0])
        self.assertEqual(sans[1:], lignes[1:])

    def test_n40_compte_rendu_pdf_sans_mention_interne(self):
        from unittest import mock

        from apps.installations import intervention_pdf
        from core import audit_registry
        with mock.patch.object(audit_registry, 'current_request',
                               return_value=SimpleNamespace(user=self.tech)):
            charge = json.dumps(intervention_pdf._reserves_payload(self.iv),
                                ensure_ascii=False)
        self.assertNotIn(texte_libre.MENTION, charge)
        self.assertNotIn(CHIFFRE, charge)
        self.assertIn('Carrelage fendu', charge)

    def test_n11_synchro_hors_ligne_n_ecrase_pas_la_justification(self):
        from apps.installations import field_capture, field_sync
        from apps.installations.models import ConsommationLigne, FieldOp
        cons = field_capture.ensure_consommation(self.iv)
        origine = f'Câble abîmé, refacturé {CHIFFRE} DH'
        ligne = ConsommationLigne.objects.create(
            company=self.company, consommation=cons, designation='Câble 6 mm²',
            quantite_prevue=10, quantite_utilisee=10, justification=origine,
            # hors nomenclature : ``ensure_consommation`` (rappelé par la synchro)
            # retire toute ligne de nomenclature absente du devis du chantier.
            hors_nomenclature=True)
        op = {'client_op_id': 'p45-n11', 'op_type': 'intervention.consommation_ligne',
              'payload': {'intervention': self.iv.id, 'ligne': ligne.id,
                          'quantite_utilisee': '12',
                          'justification': f'Câble abîmé, refacturé {texte_libre.MENTION}'}}
        retour = field_sync._apply_one(self.company, self.tech, op)
        self.assertEqual(retour['status'], 'applied', retour)
        ligne.refresh_from_db()
        self.assertEqual(ligne.justification, origine)   # jamais écrasée
        self.assertEqual(ligne.quantite_utilisee, 12)     # le reste est accepté
        trace = FieldOp.objects.get(client_op_id='p45-n11').result
        self.assertEqual(trace['champs_ignores'],
                         [{'champ': 'justification', 'motif': 'montant_reserve_au_bureau'}])
        # Mention effacée : l'élément est ACCEPTÉ, le seul champ réservé
        # est ignoré avec trace, l'original intact, le reste écrit.
        op = {'client_op_id': 'p45-n11b', 'op_type': 'intervention.consommation_ligne',
              'payload': {'intervention': self.iv.id, 'ligne': ligne.id,
                          'quantite_utilisee': '11', 'justification': 'Chute de 2 m'}}
        retour = field_sync._apply_one(self.company, self.tech, op)
        self.assertEqual(retour['status'], 'applied', retour)
        ligne.refresh_from_db()
        self.assertEqual(ligne.justification, origine)
        self.assertEqual(ligne.quantite_utilisee, 11)
        trace = FieldOp.objects.get(client_op_id='p45-n11b').result
        self.assertEqual(trace['champs_ignores'],
                         [{'champ': 'justification', 'motif': 'montant_reserve_au_bureau'}])
        # Une justification SANS montant s'écrit comme avant.
        ConsommationLigne.objects.filter(pk=ligne.pk).update(justification='Câble court')
        op = {'client_op_id': 'p45-n11c', 'op_type': 'intervention.consommation_ligne',
              'payload': {'intervention': self.iv.id, 'ligne': ligne.id,
                          'justification': 'Chute de 2 m'}}
        self.assertEqual(field_sync._apply_one(self.company, self.tech, op)['status'], 'applied')
        ligne.refresh_from_db()
        self.assertEqual(ligne.justification, 'Chute de 2 m')


class ListeDesEquipesTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='P45-2', slug='co-p45-2')
        Equipe.objects.create(company=self.company, nom='Équipe Karim')

    def _role(self, nom, codes, **champs):
        return User.objects.create_user(
            username=f'{nom}-p45', password='x', company=self.company,
            role=Role.objects.create(company=self.company, nom=nom,
                                     permissions=list(codes), **champs))

    def test_admin_ventes_lit_la_liste_et_rien_d_autre(self):
        admin = _api(self._role('Admin Ventes', ADMIN_VENTES_PERMISSIONS,
                                perimetre=PERIMETRE_VENTES))
        r = admin.get(f'{BASE}/equipes/?actif=true')
        self.assertEqual(r.status_code, 200, r.data)
        noms = [e['nom'] for e in (r.data.get('results', r.data)
                                   if isinstance(r.data, dict) else r.data)]
        self.assertEqual(noms, ['Équipe Karim'])
        equipe = Equipe.objects.get()
        self.assertEqual(admin.post(
            f'{BASE}/equipes/', {'nom': 'X'}, format='json').status_code, 403)
        self.assertEqual(admin.patch(
            f'{BASE}/equipes/{equipe.id}/', {'nom': 'X'},
            format='json').status_code, 403)
        equipe.refresh_from_db()
        self.assertEqual(equipe.nom, 'Équipe Karim')

    def test_commercial_reduit_a_l_etat_ne_lit_pas_les_equipes(self):
        commercial = _api(self._role('Commercial', COMMERCIAL_PERMISSIONS))
        self.assertEqual(
            commercial.get(f'{BASE}/equipes/').status_code, 403)

    def test_technicien_lit_toujours_la_liste(self):
        tech = _api(self._role('Technicien', TECHNICIEN_PERMISSIONS))
        self.assertEqual(tech.get(f'{BASE}/equipes/').status_code, 200)
