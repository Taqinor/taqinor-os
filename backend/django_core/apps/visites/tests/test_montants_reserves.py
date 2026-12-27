"""Montants écrits dans les textes d'une visite (``core.texte_libre``) : un
compte sans le droit lit la consigne entière sauf l'expression du montant, et
l'écran qui renvoie ce texte masqué n'écrase jamais l'original. Rôles semés
(``CANONICAL_SYSTEM_ROLES``), routes réelles.

Fichier neuf : ``test_visite_terrain.py`` dépasse 2 000 lignes.
"""
import copy
from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.test import SimpleTestCase, TestCase

from apps.crm.models import Lead
from apps.notifications.models import Notification
from apps.records.models import Attachment
from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
from apps.visites import compte_rendu, textes_reserves
from apps.visites.models import VisiteMedia, VisiteTerrain
from apps.visites.serializers import VisiteTerrainSerializer
from apps.visites.tests.test_visite_terrain import auth
from authentication.models import Company
from core.texte_libre import MENTION, ignores as champs_dits

User = get_user_model()

TEXTE = ('Passer par le portail bleu à 8h30, code 4521, forfait 12 000 DH TTC, '
         'tél 06 61 22 33 44, pente 15°')
MASQUE = TEXTE.replace('12 000 DH TTC', MENTION)
QUALIFICATION = {
    'temperature': 'chaud', 'devis': 'a_modifier', 'devis_details': TEXTE,
    'decideur': 'seul', 'frein': 'aucun', 'declencheur': 'economies',
    'rappel': 'demain_matin', 'conseil_closing': TEXTE}
FORME = {'type': 'texte', 'couleur': 'rouge', 'points': [[0.1, 0.1]],
         'texte': 'Kit 900 DH ici'}
FORME_LUE = dict(FORME, texte=f'Kit {MENTION} ici')
FLECHE = {'type': 'fleche', 'couleur': 'rouge', 'points': [[0.1, 0.1], [0.5, 0.5]]}

SANS_DROIT = ('Technicien', 'Technicien responsable', 'Commercial terrain')
AVEC_DROIT = ('Commercial', 'Directeur')
#: Ceux des comptes sans le droit qui saisissent (``visites_modifier``).
SAISIE_SANS_DROIT = ('Technicien', 'Commercial terrain')


class _Base(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Visites montants', slug='visites-montants')
        permissions = dict(CANONICAL_SYSTEM_ROLES)
        self.comptes = {}
        for rang, nom in enumerate(SANS_DROIT + AVEC_DROIT):
            role = Role.objects.create(
                company=self.company, nom=nom, permissions=list(permissions[nom]))
            self.comptes[nom] = User.objects.create_user(
                username=f'visites-montants-{rang}', password='x',
                company=self.company, role_legacy='normal', role=role)
        self.lead = Lead.objects.create(company=self.company, nom='Bennani')

    def _visite(self, nom, **champs):
        """Une visite assignée au compte ``nom``, chargée de textes à montant."""
        valeurs = {
            'notes': TEXTE, 'retour_terrain': TEXTE,
            'qualification': dict(QUALIFICATION),
            'mesures': {'toiture': {'obstacles_notes': TEXTE, 'longueur_m': 10.5}},
            'statut': VisiteTerrain.Statut.EN_COURS, **champs}
        return VisiteTerrain.objects.create(
            company=self.company, lead=self.lead,
            commercial=self.comptes[nom], **valeurs)

    def _photo(self, visite, auteur='Directeur'):
        piece = Attachment.objects.create(
            company=self.company, uploaded_by=self.comptes[auteur],
            content_type=ContentType.objects.get_for_model(Lead),
            object_id=self.lead.pk, file_key=f'visites/montants-{visite.pk}.png',
            filename='toit.png', size=1, mime='image/png')
        return VisiteMedia.objects.create(
            company=self.company, visite=visite, attachment=piece,
            slot_code='toiture_vue_generale', commentaire=TEXTE,
            motif_refaire=TEXTE,
            annotation={'version': 1, 'formes': [copy.deepcopy(FORME), copy.deepcopy(FLECHE)]})

    def _appel(self, nom, methode, visite, suite='', corps=None, attendu=200):
        resp = getattr(auth(self.comptes[nom]), methode)(
            f'/api/django/visites/visites/{visite.pk}/{suite}', corps, format='json')
        self.assertEqual(resp.status_code, attendu, resp.content)
        return resp.json()

    @staticmethod
    def _ignores(donnees):
        return sorted(i['champ'] for i in donnees.get('champs_ignores', []))


class LectureTests(_Base):
    def _verifier(self, nom, attendu, forme):
        visite = self._visite(nom)
        self._photo(visite)
        detail = self._appel(nom, 'get', visite)
        photo = next(p for p in _photos(detail) if p.get('commentaire'))
        for champ, lu in (
                ('notes', detail['notes']),
                ('retour_terrain', detail['retour_terrain']),
                ('mesure', detail['mesures']['toiture']['obstacles_notes']),
                ('devis_details', detail['qualification']['devis_details']),
                ('conseil', detail['qualification']['conseil_closing']),
                ('commentaire', photo['commentaire']),
                ('motif_refaire', photo['motif_refaire'])):
            with self.subTest(role=nom, champ=champ):
                self.assertEqual(lu, attendu)
        self.assertEqual(photo['annotation']['formes'][0]['texte'], forme)
        self.assertEqual(detail['mesures']['toiture']['longueur_m'], 10.5)
        return visite

    def test_sans_le_droit_seul_le_montant_est_masque(self):
        for nom in SANS_DROIT:
            visite = self._verifier(nom, MASQUE, FORME_LUE['texte'])
            for suite in ('', 'resume/'):
                with self.subTest(role=nom, suite=suite):
                    self.assertNotIn('12 000', str(self._appel(nom, 'get', visite, suite)))
            liste = auth(self.comptes[nom]).get('/api/django/visites/visites/')
            self.assertEqual(liste.status_code, 200)
            self.assertNotIn('12 000', liste.content.decode())

    def test_avec_le_droit_tout_est_lu(self):
        for nom in AVEC_DROIT:
            self._verifier(nom, TEXTE, FORME['texte'])

    def test_l_auteur_du_commentaire_de_photo_le_relit(self):
        visite = self._visite('Technicien')
        self._photo(visite, auteur='Technicien')
        photo = next(p for p in _photos(self._appel('Technicien', 'get', visite))
                     if p.get('commentaire'))
        self.assertEqual(photo['commentaire'], TEXTE)
        self.assertEqual(photo['motif_refaire'], MASQUE)

    def test_fiche_compacte_masque_avant_de_couper(self):
        """Coupé, « 12 000 D… » ne serait plus reconnu comme un montant."""
        for mots in range(0, 160, 5):
            with self.subTest(mots=mots):
                visite = self._visite('Technicien', retour_terrain='mot ' * mots + TEXTE)
                self.assertNotIn('12 0', str(self._appel(
                    'Technicien', 'get', visite, 'resume/')['retour_terrain']))


def _photos(noeud):
    """Toutes les photos de l'agrégat, où qu'il les range."""
    if isinstance(noeud, dict):
        if 'annotation' in noeud and 'commentaire' in noeud:
            yield noeud
        for valeur in noeud.values():
            yield from _photos(valeur)
    elif isinstance(noeud, list):
        for valeur in noeud:
            yield from _photos(valeur)


class EcritureTests(_Base):
    def test_notes_renvoyees_masquees_ou_videes(self):
        """Le texte du bureau reste. Vidé : dit ignoré ; renvoyé tel que lu :
        rien n'a été perdu, rien n'est dit (P-1)."""
        for nom in SAISIE_SANS_DROIT:
            for statut in (VisiteTerrain.Statut.EN_COURS, VisiteTerrain.Statut.TERMINEE):
                for envoi, ignores in ((MASQUE, []), ('', ['notes', 'retour_terrain'])):
                    with self.subTest(role=nom, statut=statut, envoi=envoi):
                        visite = self._visite(nom, statut=statut)
                        rendu = self._appel(nom, 'patch', visite, '',
                                            {'notes': envoi, 'retour_terrain': envoi})
                        visite.refresh_from_db()
                        self.assertEqual((visite.notes, visite.retour_terrain), (TEXTE, TEXTE))
                        self.assertEqual(self._ignores(rendu), ignores)

    def test_p1_le_technicien_ajoute_son_retour_sans_perdre_celui_du_bureau(self):
        for nom in SAISIE_SANS_DROIT:
            for envoi in (f'{MASQUE}\nToit propre', 'Toit propre'):
                with self.subTest(role=nom, envoi=envoi):
                    visite = self._visite(nom)
                    corps = {'notes': envoi, 'retour_terrain': envoi}
                    rendu = self._appel(nom, 'patch', visite, '', corps)
                    attendu = f'{TEXTE}\nToit propre'
                    visite.refresh_from_db()
                    self.assertEqual((visite.notes, visite.retour_terrain), (attendu, attendu))
                    self.assertEqual(self._ignores(rendu), [])
                    self.assertEqual(rendu['retour_terrain'], f'{MASQUE}\nToit propre')
                    # Le bureau reçoit les deux.
                    self.assertEqual(self._appel('Directeur', 'get', visite)['retour_terrain'],
                                     attendu)
                    # Le même envoi rejoué n'ajoute pas deux fois.
                    self._appel(nom, 'patch', visite, '', corps)
                    visite.refresh_from_db()
                    self.assertEqual(visite.retour_terrain, attendu)

    def test_p1_visite_terminee_un_ajout_est_refuse_pas_avale(self):
        visite = self._visite('Technicien', statut=VisiteTerrain.Statut.TERMINEE)
        self._appel('Technicien', 'patch', visite, '',
                    {'retour_terrain': f'{MASQUE}\nToit propre'}, attendu=400)
        visite.refresh_from_db()
        self.assertEqual(visite.retour_terrain, TEXTE)

    def test_p1_mesures_et_qualification_s_ajoutent_aussi(self):
        visite = self._visite('Technicien')
        envoi, attendu = f'{MASQUE}\nCheminée', f'{TEXTE}\nCheminée'
        rendu = self._appel('Technicien', 'patch', visite, 'mesures/', {
            'categorie': 'toiture', 'valeurs': {'obstacles_notes': envoi}})
        self.assertEqual(self._ignores(rendu), [])
        rendu = self._appel('Technicien', 'post', visite, 'qualification/', dict(
            QUALIFICATION, devis_details=envoi, conseil_closing='Cheminée'))
        self.assertEqual(self._ignores(rendu), [])
        visite.refresh_from_db()
        self.assertEqual(visite.mesures['toiture']['obstacles_notes'], attendu)
        self.assertEqual(visite.qualification,
                         dict(QUALIFICATION, devis_details=attendu, conseil_closing=attendu))

    def test_le_reste_de_la_saisie_est_enregistre(self):
        visite = self._visite('Technicien', notes='Sonner deux fois')
        rendu = self._appel('Technicien', 'patch', visite, '',
                            {'notes': 'Sonner trois fois', 'retour_terrain': MASQUE})
        visite.refresh_from_db()
        self.assertEqual((visite.notes, visite.retour_terrain), ('Sonner trois fois', TEXTE))
        self.assertEqual(self._ignores(rendu), [])

    def test_avec_le_droit_l_ecriture_est_libre(self):
        for nom in AVEC_DROIT:
            visite = self._visite(nom)
            rendu = self._appel(nom, 'patch', visite, '', {'notes': 'Forfait 13 000 DH'})
            visite.refresh_from_db()
            self.assertEqual(visite.notes, 'Forfait 13 000 DH')
            self.assertNotIn('champs_ignores', rendu)

    def test_mesures(self):
        for envoi, ignores in ((MASQUE, []), ('', ['mesures.toiture.obstacles_notes']),
                               (None, ['mesures.toiture.obstacles_notes'])):
            with self.subTest(envoi=envoi):
                visite = self._visite('Technicien')
                rendu = self._appel('Technicien', 'patch', visite, 'mesures/', {
                    'categorie': 'toiture',
                    'valeurs': {'obstacles_notes': envoi, 'longueur_m': 12}})
                visite.refresh_from_db()
                self.assertEqual(visite.mesures['toiture'],
                                 {'obstacles_notes': TEXTE, 'longueur_m': 12})
                self.assertEqual(self._ignores(rendu), ignores)

    def test_qualification(self):
        for envoi, ignores in ((MASQUE, []), ('', [
                'qualification.conseil_closing', 'qualification.devis_details'])):
            with self.subTest(envoi=envoi):
                visite = self._visite('Technicien')
                rendu = self._appel(
                    'Technicien', 'post', visite, 'qualification/',
                    dict(QUALIFICATION, temperature='froid', devis_details=envoi,
                         conseil_closing=envoi))
                visite.refresh_from_db()
                self.assertEqual(visite.qualification, dict(QUALIFICATION, temperature='froid'))
                self.assertEqual(self._ignores(rendu), ignores)

    def test_annotation_d_une_photo(self):
        deplacee = dict(FORME_LUE, points=[[0.4, 0.4]])
        for envoi, attendu in (
                ([deplacee, FLECHE], [dict(FORME, points=[[0.4, 0.4]]), FLECHE]),
                ([FLECHE], [FLECHE, FORME]),
                ([], [FORME])):
            with self.subTest(envoi=envoi):
                visite = self._visite('Technicien')
                photo = self._photo(visite)
                rendu = self._appel('Technicien', 'patch', visite,
                                    f'photos/{photo.pk}/annotation/', {'formes': envoi})
                photo.refresh_from_db()
                self.assertEqual(photo.annotation['formes'], attendu)
                self.assertEqual(self._ignores(rendu), ['annotation'])

    def test_renvoi_par_le_technicien_responsable(self):
        visite = self._visite('Technicien', statut=VisiteTerrain.Statut.TERMINEE)
        photo = self._photo(visite)
        rendu = self._appel('Technicien responsable', 'post', visite, 'renvoyer/', {
            'photos': [photo.pk], 'motif': 'Reprendre la photo, 500 DH de casse',
            'mesures': [{'categorie': 'toiture', 'code': 'obstacles_notes'},
                        {'categorie': 'toiture', 'code': 'longueur_m'}]})
        visite.refresh_from_db()
        photo.refresh_from_db()
        self.assertEqual(visite.statut, VisiteTerrain.Statut.A_REFAIRE)
        self.assertTrue(photo.a_refaire)
        self.assertEqual(photo.motif_refaire, TEXTE)
        self.assertEqual(visite.mesures['toiture'],
                         {'obstacles_notes': TEXTE, 'longueur_m': None})
        self.assertEqual(self._ignores(rendu),
                         ['mesures.toiture.obstacles_notes', 'motif_refaire'])
        avis = Notification.objects.filter(recipient=self.comptes['Technicien']).latest('pk')
        self.assertIn('Reprendre la photo', avis.body)
        self.assertIn(MENTION, avis.body)
        self.assertNotIn('500 DH', avis.body)


class HorsLigneTests(_Base):
    """La file hors ligne refait la même garde : l'opération est appliquée."""

    def _jouer(self, op_type, visite, **charge):
        resp = auth(self.comptes['Technicien']).post(
            '/api/django/offlinesync/operations/batch/',
            {'ops': [{'client_op_id': f'{op_type}-{visite.pk}', 'op_type': op_type,
                      'payload': {'visite': visite.pk, **charge}}]}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(resp.json()['applied'], 1, resp.content)
        self.assertNotIn('12 000', resp.content.decode())
        visite.refresh_from_db()

    def test_les_trois_saisies_n_ecrasent_rien(self):
        visite = self._visite('Technicien')
        self._jouer('visite.mesures', visite, categorie='toiture',
                    valeurs={'obstacles_notes': MASQUE, 'longueur_m': 9})
        self.assertEqual(visite.mesures['toiture'],
                         {'obstacles_notes': TEXTE, 'longueur_m': 9})
        self._jouer('visite.qualification', visite, qualification=dict(
            QUALIFICATION, temperature='tiede', devis_details=MASQUE, conseil_closing=''))
        self.assertEqual(visite.qualification, dict(QUALIFICATION, temperature='tiede'))
        self._jouer('visite.retour_terrain', visite, retour_terrain=MASQUE)
        self.assertEqual(visite.retour_terrain, TEXTE)

    def test_p1_le_retour_hors_ligne_s_ajoute(self):
        visite = self._visite('Technicien')
        self._jouer('visite.retour_terrain', visite,
                    retour_terrain=f'{MASQUE}\nToit propre')
        self.assertEqual(visite.retour_terrain, f'{TEXTE}\nToit propre')


class CompteRenduTests(_Base):
    def test_pdf_client_sans_montant_ni_mention_quel_que_soit_le_profil(self):
        for nom in ('Technicien', 'Technicien responsable', 'Commercial', 'Directeur'):
            with self.subTest(role=nom), patch(
                    'core.pdf.render_pdf', return_value=b'%PDF-1.4') as rendu:
                visite = self._visite(nom)
                resp = auth(self.comptes[nom]).get(
                    f'/api/django/visites/visites/{visite.pk}/compte-rendu.pdf/')
                self.assertEqual(resp.status_code, 200)
                html = rendu.call_args.kwargs['html']
                self.assertNotIn('12 000', html)
                self.assertNotIn(MENTION, html)
                self.assertIn('portail bleu', html)
                self.assertIn('code 4521', html)


class AjoutSansBaseTests(SimpleTestCase):
    """P-1 — la même règle sur tous les chemins d'écriture, sans base."""

    AJOUT, ATTENDU = f'{MASQUE}\nToit propre', f'{TEXTE}\nToit propre'

    def setUp(self):
        self.technicien = SimpleNamespace(
            pk=7, id=7, is_authenticated=True, is_superuser=False, company_id=1, role_id=1,
            role=SimpleNamespace(nom='Technicien', permissions=list(
                dict(CANONICAL_SYSTEM_ROLES)['Technicien'])), role_legacy='normal')
        self.visite = VisiteTerrain(
            pk=3, notes=TEXTE, retour_terrain=TEXTE, qualification=dict(QUALIFICATION),
            mesures={'toiture': {'obstacles_notes': TEXTE}})

    def _entete(self, texte):
        requete = SimpleNamespace(user=self.technicien, _user=self.technicien)
        entete = VisiteTerrainSerializer(self.visite, partial=True, context={'request': requete})
        return (entete.to_internal_value({'notes': texte, 'retour_terrain': texte}),
                champs_dits(requete))

    def test_en_ligne(self):
        for envoi in (self.AJOUT, 'Toit propre'):
            with self.subTest(envoi=envoi):
                self.assertEqual(self._entete(envoi), (
                    {'notes': self.ATTENDU, 'retour_terrain': self.ATTENDU}, []))
        self.assertEqual(self._entete(MASQUE), ({}, []))
        valeurs, dits = self._entete('')
        self.assertEqual((valeurs, sorted(i['champ'] for i in dits)),
                         ({}, ['notes', 'retour_terrain']))

    def test_gel_de_la_visite_terminee(self):
        for envoi, ignore in ((self.AJOUT, False), (MASQUE, True), ('', True)):
            with self.subTest(envoi=envoi):
                self.assertIs(textes_reserves.sera_ignore(
                    self.visite, 'retour_terrain', envoi, self.technicien), ignore)

    def test_hors_ligne_mesures_et_qualification(self):
        self.assertEqual(textes_reserves.retour_a_ecrire(
            self.visite, self.AJOUT, self.technicien), self.ATTENDU)
        self.assertIsNone(textes_reserves.retour_a_ecrire(self.visite, '', self.technicien))
        dits = []
        self.assertEqual(textes_reserves.proteger_mesures(
            self.visite, 'toiture', {'obstacles_notes': self.AJOUT}, self.technicien, dits),
            {'obstacles_notes': self.ATTENDU})
        self.assertEqual(textes_reserves.proteger_qualification(
            self.visite, dict(QUALIFICATION, devis_details=self.AJOUT, conseil_closing=MASQUE),
            self.technicien, dits), dict(QUALIFICATION, devis_details=self.ATTENDU))
        self.assertEqual(dits, [])

    # ── Aller-retour : ce que l'écran a lu est ce que la garde protège ─────
    ORIGINAUX = ('Karim 12K', 'Karim 900 DH', 'Voir Karim, 4500')

    def _lu(self, valeur):
        return textes_reserves.lu_hors_ligne(valeur, self.technicien)

    def _mesure(self, original, saisie):
        """La mesure en base après l'envoi de ``saisie(texte lu)``."""
        self.visite.mesures = {'toiture': {'obstacles_notes': original}}
        lu = self._lu(self.visite.mesures)['toiture']['obstacles_notes']
        self.assertIn(MENTION, lu)
        ecrites = textes_reserves.proteger_mesures(
            self.visite, 'toiture', {'obstacles_notes': saisie(str(lu))}, self.technicien, [])
        return {**self.visite.mesures['toiture'], **ecrites}['obstacles_notes']

    def _qualification(self, original, saisie):
        self.visite.qualification = dict(QUALIFICATION, devis_details=original, conseil_closing='')
        lue = self._lu(self.visite.qualification)
        self.assertIn(MENTION, lue['devis_details'])
        return textes_reserves.proteger_qualification(
            self.visite, dict(lue, devis_details=saisie(str(lue['devis_details']))),
            self.technicien, [])['devis_details']

    def _annotation(self, original, saisie):
        """Les textes de la couche en base après l'envoi, dans l'ordre."""
        media = VisiteMedia(pk=4, annotation={
            'version': 1, 'formes': [dict(FORME, texte=original), dict(FLECHE)]})
        lues = self._lu(media.annotation)['formes']
        self.assertIn(MENTION, lues[0]['texte'])
        lues[0]['texte'] = saisie(str(lues[0]['texte']))
        return [f['texte'] for f in textes_reserves.proteger_annotation(
            media, lues, self.technicien) if 'texte' in f]

    def test_renvoi_tel_que_lu_garde_l_original(self):
        for original in self.ORIGINAUX:
            with self.subTest(original=original):
                self.assertEqual(self._mesure(original, lambda t: t), original)
                self.assertEqual(self._qualification(original, lambda t: t), original)
                self.assertEqual(self._annotation(original, lambda t: t), [original])

    def test_reste_du_texte_modifie_garde_le_montant(self):
        for original in self.ORIGINAUX:
            with self.subTest(original=original):
                for ecrit in (self._mesure, self._qualification):
                    self.assertEqual(ecrit(original, lambda t: f'{t}\nToit propre'),
                                     f'{original}\nToit propre')
                    self.assertEqual(ecrit(original, lambda t: 'Toit propre'),
                                     f'{original}\nToit propre')
                    self.assertEqual(ecrit(original, lambda t: ''), original)
                self.assertEqual(self._annotation(original, lambda t: 'Toit propre'),
                                 ['Toit propre', original])

    def test_liste_de_mesures_renvoyee_ou_reduite(self):
        ancienne = [{'id': 'z1', 'libelle': 'Karim 12K', 'surface': 40}, {'id': 'z2', 'libelle': 'Est'}]
        lue = self._lu(ancienne)
        lue[0]['surface'] = 42
        self.assertEqual(textes_reserves.fusionner(ancienne, lue, self.technicien)[0],
                         [dict(ancienne[0], surface=42), ancienne[1]])
        self.assertEqual(textes_reserves.fusionner(ancienne, lue[1:], self.technicien),
                         (ancienne, True))


class AnnotationClientTests(SimpleTestCase):
    def test_texte_pose_sur_la_photo_sans_montant(self):
        couche = {'version': 1, 'formes': [dict(FORME), dict(FLECHE)]}
        formes = compte_rendu._annotation_client(couche)['formes']
        self.assertEqual(formes, [dict(FORME, texte='Kit ici'), FLECHE])
        self.assertEqual(couche['formes'][0]['texte'], FORME['texte'])
