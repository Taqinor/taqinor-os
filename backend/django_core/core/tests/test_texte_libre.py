"""« Aucun montant visible sans le droit » — la règle partagée, sans base.

G3 (détecteur unique, deux modes), N° 40 (document du client : jamais la
mention interne, un mot d'argent sans nombre ne retire rien), N° 11 / G1
(un texte masqué ne se réécrit sur aucun chemin : sérialiseur, vue, synchro)."""
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase

from core import montants_ecrits as M
from core import texte_libre as T


def _compte(*codes, **champs):
    return SimpleNamespace(is_authenticated=True, is_superuser=False, role_id=1,
                           role=SimpleNamespace(permissions=list(codes)), **champs)


TECH = _compte('installation_voir', 'intervention_gerer')
BUREAU = _compte('ventes_voir', 'prix_vente_voir')


class DetecteurTests(SimpleTestCase):
    FUITES = ('solde : 4 500', 'chèque de 12 000', '12 mille DH', '12 k DH',
              'acompte de 12k', 'virement de 3000', 'règlement en espèces de 500',
              'prix convenu 4500', 'remise de 500', 'retenue de 900', 'prix 4500',
              'facture F-2026-0042 de 4 500', 'payé 900 hier', '900DHTTC',
              'reste 4 500 à encaisser', 'reste à payer 4500', '900 à régler samedi')
    LISIBLES = ('Prix du câble à revoir, rangée 3 panneau 12', 'Prix convenu 0661234567',
                'Prix convenu, tél 06 61 23 45 67', 'prix convenu +212661234567',
                'remise en état de 4 chevrons', '96 panneaux', '15 % du solde',
                'remise de 15 %', 'payé en 3 jours', 'facture F-2026-0042',
                'reste 4 panneaux à poser', '3 câbles à remplacer')

    def test_fuites_du_verificateur_fermees(self):
        for texte in self.FUITES:
            lu = M.sans_montant(texte, '[x]', expression=True)
            self.assertIn('[x]', lu, texte)
            self.assertNotRegex(lu.replace('F-2026-0042', ''), r'\d', texte)

    def test_rien_n_est_masque_a_tort(self):
        for texte in self.LISIBLES:
            self.assertEqual(M.portees(texte), [], texte)

    def test_multiplicateur_compte_pour_mille(self):
        self.assertEqual([int(m) for m in M.montants_en_dirhams('12 mille DH, 5 KDH, 900 DH')],
                         [12000, 5000, 900])

    def test_proposition_du_montant_retiree_le_reste_demeure(self):
        for texte, attendu in (
                ("Onduleur à refixer, retenue de 900 DH jusqu'à la reprise (avant le 15/01)",
                 'Onduleur à refixer (avant le 15/01)'),
                ('Retenue de 900 DH, goulotte à refixer', 'Goulotte à refixer'),
                ('Goulotte à refixer. Geste de 500 DH promis. Joint à refaire',
                 'Goulotte à refixer. Joint à refaire'),
                ('Câble abîmé - facturé 300 DH - à remplacer', 'Câble abîmé - à remplacer'),
                ('Tuile cassée ; reste 4 500 à encaisser ; photo à refaire',
                 'Tuile cassée ; photo à refaire'),
                ('Retenue de 500 dirhams', ''),
                ('Prix du câble à revoir, rangée 3 panneau 12',
                 'Prix du câble à revoir, rangée 3 panneau 12')):
            self.assertEqual(M.sans_proposition(texte), attendu, texte)

    def test_deux_modes_une_detection(self):
        texte = 'Goulotte à refixer, retenue de 900 DH\nJoint à refaire'
        self.assertEqual(M.sans_montant(texte, '[x]', expression=True),
                         'Goulotte à refixer, retenue de [x]\nJoint à refaire')
        self.assertEqual(M.sans_montant(texte, '[x]'), '[x]\nJoint à refaire')


class LectureEtDocumentTests(SimpleTestCase):
    RESERVES = ('Carrelage fendu, retenue de 900 DH',
                'Prix du câble à revoir, rangée 3 panneau 12',
                'Goulotte à refixer')

    def test_lecture_seule_l_expression_part(self):
        self.assertEqual(T.sans_montant(self.RESERVES[0], TECH),
                         f'Carrelage fendu, retenue de {T.MENTION}')
        self.assertEqual(T.sans_montant(self.RESERVES[0], BUREAU), self.RESERVES[0])

    def test_document_du_client_jamais_la_mention_interne(self):
        """N° 40 — trois réserves, document demandé par un Technicien."""
        imprime = [T.pour_document(r, TECH) for r in self.RESERVES]
        self.assertNotIn(T.MENTION, ' '.join(imprime))
        self.assertEqual(imprime[0], M.MENTION_ACTE['fr'])
        self.assertEqual(imprime[1:], list(self.RESERVES[1:]))
        self.assertEqual([T.pour_document(r, BUREAU) for r in self.RESERVES],
                         list(self.RESERVES))

    def test_client_du_portail_et_lecture_publique_lisent_tout(self):
        self.assertFalse(T.masque(_compte(portee='client')))
        self.assertFalse(T.masque(SimpleNamespace(is_authenticated=False)))


class PointDePassageTests(SimpleTestCase):
    def test_toute_chaine_imbriquee_est_servie_sans_montant(self):
        """Le détail du chantier fuyait par un champ imbriqué : plus de liste
        de champs, toute chaîne de la réponse passe par la règle."""
        donnees = {'id': 90, 'reference': 'CH-2026-0042', 'date': '2027-01-15',
                   'telephone': '0661234567', 'montant_ttc': '81000.00',
                   'champ_de_demain': 'Retenue de 900 DH',
                   'interventions': [{'resume': {'texte': 'reste 4 500 à encaisser'}}],
                   'n': 3, 'vide': None}
        import copy
        lu = T._lecture(copy.deepcopy(donnees), TECH)
        self.assertEqual(lu['champ_de_demain'], f'Retenue de {T.MENTION}')
        self.assertEqual(lu['interventions'][0]['resume']['texte'], f'reste {T.MENTION} à encaisser')
        for cle in ('id', 'reference', 'date', 'telephone', 'montant_ttc', 'n', 'vide'):
            self.assertEqual(lu[cle], donnees[cle], cle)


class EcritureTests(SimpleTestCase):
    def test_synchro_hors_ligne_le_champ_masque_est_ignore(self):
        """N° 11 — pas de refus qui bloquerait la file : le champ part, le
        reste de l'élément est gardé."""
        corps = {'ligne': 4, 'quantite_utilisee': '3',
                 'justification': f'Casse, facturé {T.MENTION}'}
        garde, ignores = T.sans_reecriture(corps, TECH)
        self.assertEqual(ignores, ['justification'])
        self.assertEqual(garde, {'ligne': 4, 'quantite_utilisee': '3'})
        self.assertEqual(T.sans_reecriture(corps, BUREAU), (corps, []))

    def test_tout_serialiseur_masque_refuse_la_reecriture(self):
        """G1 — propriété du point de passage : chaque sérialiseur qui masque
        en lecture passe d'abord par la garde d'écriture du mixin."""
        from core.conflit_etat import ConflitEtat

        def tous(cls):
            for fils in cls.__subclasses__():
                yield fils
                yield from tous(fils)
        from importlib import import_module
        for module in ('apps.installations.serializers',
                       'apps.installations.serializers_commissioning'):
            import_module(module)
        masques = list(tous(T.SansMontantMixin))
        self.assertGreaterEqual(len(masques), 12)
        for cls in masques:
            self.assertIs(cls.to_internal_value, T.SansMontantMixin.to_internal_value, cls)
            faux = SimpleNamespace(context={'request': SimpleNamespace(user=TECH)})
            with self.assertRaises(ConflitEtat, msg=cls):
                cls.to_internal_value(faux, {'description': f'Fendu {T.MENTION}'})

    def test_toute_vue_du_chantier_porte_le_point_de_passage(self):
        """Lecture ET écriture : chaque vue interne de l'app des chantiers
        (sérialiseur ou réponse bâtie à la main) passe par ``core.texte_libre``.
        Les vues publiques (sans compte) n'ont rien à masquer."""
        from django.urls import get_resolver
        sans, avec, hors_ligne = [], 0, []

        def vues(motifs):
            for motif in motifs:
                if hasattr(motif, 'url_patterns'):
                    yield from vues(motif.url_patterns)
                else:
                    yield getattr(motif.callback, 'cls', None)
        for vue in {v for v in vues(get_resolver().url_patterns) if v is not None}:
            module = vue.__module__
            if not module.startswith('apps.installations.') or 'public' in module:
                continue
            if issubclass(vue, T.EcritureSansMentionMixin):
                avec += 1
            elif issubclass(vue, T.LectureSansMontantMixin):
                hors_ligne.append(vue.__name__)
            else:
                sans.append(f'{module}.{vue.__name__}')
        # Seule exception : la météo du terrain (vue fonction, aucun texte libre).
        self.assertEqual(sorted(sans), ['apps.installations.views_meteo.meteo_terrain'])
        # Lecture seule, sans refus 409 : la synchro (file hors ligne) et la tournée.
        self.assertEqual(sorted(hors_ligne), ['FieldSyncView', 'TourneeLivraisonView'])
        self.assertGreater(avec, 50)

    def test_reponse_batie_a_la_main_masquee_par_la_vue(self):
        """La ligne « Horaires » de la fiche d'arrivée : servie hors sérialiseur."""
        from rest_framework.response import Response
        from rest_framework.views import APIView

        class Vue(T.LectureSansMontantMixin, APIView):
            pass
        for user, attendu in ((TECH, f'9 h - 12 h, pourboire {T.MENTION}'), (BUREAU, None)):
            texte = '9 h - 12 h, pourboire 900 DH'
            reponse = Response({'acces': {'horaires': texte}, 'url': 'https://x/900 DH'})
            requete = SimpleNamespace(_user=user, accepted_renderer=None)
            with mock.patch.object(APIView, 'finalize_response', lambda self, rq, rp, *a, **k: rp):
                donnees = Vue().finalize_response(requete, reponse).data
            self.assertEqual(donnees['acces']['horaires'], attendu or texte)
            self.assertEqual(donnees['url'], 'https://x/900 DH')  # liste blanche

    def test_toute_vue_d_un_serialiseur_masque_porte_la_garde(self):
        """G1 — les vues à actions propres (qui n'écrivent pas par le
        sérialiseur) refusent aussi : garde de vue sur chacune."""
        from django.urls import get_resolver
        sans_garde, gardees = [], []

        def vues(motifs):
            for motif in motifs:
                if hasattr(motif, 'url_patterns'):
                    yield from vues(motif.url_patterns)
                else:
                    yield getattr(motif.callback, 'cls', None)
        for vue in set(vues(get_resolver().url_patterns)):
            serialiseur = getattr(vue, 'serializer_class', None)
            if isinstance(serialiseur, type) and issubclass(serialiseur, T.SansMontantMixin):
                (gardees if issubclass(vue, T.EcritureSansMentionMixin) else sans_garde).append(vue.__name__)
        self.assertGreaterEqual(len(gardees), 4)
        self.assertEqual(sorted(sans_garde), [])


class ChampServiMasqueTests(SimpleTestCase):
    """Critique tour 7, G3 — un champ servi masqué ne s'écrit pas du tout :
    on juge l'ORIGINAL en base, jamais le contenu envoyé."""
    ORIGINAL = 'Onduleur à refixer, retenue de 900 DH'
    RETOUCHES = ('Onduleur à refixer, retenue de [montant réservé au bureau]',   # intacte
                 'Onduleur à refixer, retenue de',                                # mention effacée
                 'Onduleur à refixer, retenue de montant réservé au bureau',      # crochets retirés
                 'Onduleur à refixer, retenue de [Montant réservé au bureau]',    # majuscule
                 'Onduleur à refixer,  retenue de [montant réservé  au bureau]',  # double espace
                 '', 'Tout autre texte')

    def test_aucune_retouche_n_ecrase_l_original(self):
        from core.conflit_etat import ConflitEtat
        for envoi in self.RETOUCHES:
            with self.subTest(envoi=envoi):
                with self.assertRaises(ConflitEtat) as refus:
                    T.refuser_ecriture(self.ORIGINAL, envoi, TECH)
                self.assertEqual(refus.exception.detail['code'], 'montant_reserve_au_bureau')
        self.assertTrue(T.servi_masque(self.ORIGINAL, TECH))

    def test_qui_voit_les_montants_ou_un_original_sans_montant_ecrit(self):
        T.refuser_ecriture(self.ORIGINAL, 'Autre texte', BUREAU)
        T.refuser_ecriture('Goulotte à refixer', 'Goulotte refixée', TECH)
        T.refuser_ecriture(None, 'Premier texte', TECH)
        T.refuser_ecriture(self.ORIGINAL, self.ORIGINAL, TECH)
        self.assertFalse(T.servi_masque(self.ORIGINAL, BUREAU))
        self.assertFalse(T.servi_masque('Prix du câble à revoir, rangée 3', TECH))

    def test_le_serialiseur_refuse_sur_la_valeur_en_base(self):
        from rest_framework import serializers
        from core.conflit_etat import ConflitEtat

        class _Reserve(T.SansMontantMixin, serializers.Serializer):
            description = serializers.CharField(allow_blank=True)
            statut = serializers.CharField(required=False)

        objet = SimpleNamespace(_meta=object(), description=self.ORIGINAL, statut='ouverte')
        for user, refuse in ((TECH, True), (BUREAU, False)):
            for envoi in self.RETOUCHES[1:]:
                with self.subTest(envoi=envoi, refuse=refuse):
                    s = _Reserve(objet, data={'description': envoi}, partial=True,
                                 context={'request': SimpleNamespace(user=user)})
                    if refuse:
                        with self.assertRaises(ConflitEtat):
                            s.is_valid()
                    else:
                        self.assertTrue(s.is_valid(), s.errors)
        # Un AUTRE champ du même objet reste modifiable par le profil masqué.
        s = _Reserve(objet, data={'statut': 'levee'}, partial=True,
                     context={'request': SimpleNamespace(user=TECH)})
        self.assertTrue(s.is_valid(), s.errors)


class ReserveSurDocumentTests(SimpleTestCase):
    """Critique tour 7, G4 — PDF et PV tirés sans le droit : la réserve reste
    imprimée, seule la proposition du montant part (la règle des actes)."""

    def test_le_defaut_reste_imprime(self):
        cas = (("Onduleur à refixer, retenue de 900 DH jusqu'à la reprise (avant le 15/01)",
                'Onduleur à refixer (avant le 15/01)'),
               ('Retenue de 900 DH', 'Réserve n° 2 — détail au dossier du chantier'),
               ('Prix du câble à revoir, rangée 3 panneau 12', 'Prix du câble à revoir, rangée 3 panneau 12'))
        for rang, (texte, attendu) in enumerate(cas, start=1):
            with self.subTest(texte=texte):
                self.assertEqual(T.reserve_pour_document(texte, 2 if rang == 2 else rang, TECH), attendu)
                self.assertEqual(T.reserve_pour_document(texte, rang, BUREAU), texte)
                self.assertNotIn(T.MENTION, T.reserve_pour_document(texte, rang, TECH))
        self.assertEqual(T.reserve_pour_document('', 1, TECH), '')


class LecteursOubliesTests(SimpleTestCase):
    """Critique tour 7 — la garde GÉNÉRIQUE étendue aux PDF, au SAV et aux
    commentaires : un nouveau lecteur qui oublierait la règle rougit ici."""

    #: Modules qui fabriquent un PDF SANS appeler la règle, et pourquoi.
    PDF_SANS_TEXTE_LIBRE = {
        'apps/installations/livraison_pdf.py': 'bon de livraison : désignations et quantités, aucun texte saisi',
        'apps/installations/energy_report.py': "rapport d'énergie : mesures et chiffres calculés, aucun texte saisi",
    }

    def test_tout_module_qui_fabrique_un_pdf_appelle_la_regle(self):
        import pathlib
        import re
        racine = pathlib.Path(__file__).resolve().parents[2]
        fabrique = re.compile(r'weasyprint|render_pdf|html_to_pdf|write_pdf')
        oublies, vus = [], 0
        for app in ('installations', 'sav'):
            for fichier in sorted((racine / 'apps' / app).rglob('*.py')):
                relatif = fichier.relative_to(racine).as_posix()
                if 'tests' in relatif or '/migrations/' in relatif:
                    continue
                source = fichier.read_text(encoding='utf-8')
                if not fabrique.search(source):
                    continue
                vus += 1
                if 'texte_libre' not in source and relatif not in self.PDF_SANS_TEXTE_LIBRE:
                    oublies.append(relatif)
        self.assertEqual(oublies, [])
        self.assertGreaterEqual(vus, 5)

    def test_sav_et_commentaires_servent_par_le_point_de_passage(self):
        """Chaque sérialiseur du SAV et des commentaires qui sert un texte
        libre saisi (un ``TextField`` du modèle) porte ``SansMontantMixin``."""
        import importlib
        import pkgutil
        from django.db import models
        from rest_framework import serializers

        def modules(app):
            paquet = importlib.import_module(f'apps.{app}')
            for info in pkgutil.iter_modules(paquet.__path__):
                if info.name.startswith('serializers'):
                    yield importlib.import_module(f'apps.{app}.{info.name}')

        oublies, masques = [], 0
        for app in ('sav', 'records'):
            for module in modules(app):
                for nom, cls in vars(module).items():
                    if not (isinstance(cls, type) and issubclass(cls, serializers.ModelSerializer)
                            and cls.__module__ == module.__name__ and getattr(cls, 'Meta', None)):
                        continue
                    modele = getattr(cls.Meta, 'model', None)
                    servis = getattr(cls.Meta, 'fields', ()) or ()
                    textes = [f.name for f in (modele._meta.get_fields() if modele else ())
                              if isinstance(f, models.TextField)
                              and (servis == '__all__' or f.name in servis)]
                    if not textes:
                        continue
                    if issubclass(cls, T.SansMontantMixin):
                        masques += 1
                    elif f'{app}.{nom}' not in self.SANS_TEXTE_SAISI:
                        oublies.append(f'{app}.{nom} ({", ".join(textes)})')
        self.assertEqual(sorted(oublies), [])
        self.assertGreaterEqual(masques, 4)

    #: Sérialiseurs à ``TextField`` qui ne servent AUCUN texte saisi par une
    #: personne (texte de système), et pourquoi.
    SANS_TEXTE_SAISI = {}


class PassageSansAuthentifierTests(SimpleTestCase):
    """CI rouge (api-fuzz, 500 au lieu de 401) — le passage des réponses
    n'authentifie JAMAIS : il ne lit que le compte déjà résolu par DRF. Joué
    par la vraie ``dispatch`` d'une vue qui porte chaque mixin de vue."""

    def _vue(self, mixin, compte=None, refuse=False):
        from rest_framework import authentication, exceptions, permissions
        from rest_framework.response import Response
        from rest_framework.views import APIView

        class _Jeton(authentication.BaseAuthentication):
            def authenticate_header(self, request):
                return 'Bearer'

            def authenticate(self, request):
                if refuse:
                    raise exceptions.AuthenticationFailed('En-tête Authorization mal formé')
                return (compte, None) if compte is not None else None

        class _Vue(mixin, APIView):
            authentication_classes = [_Jeton]
            permission_classes = [permissions.IsAuthenticated]

            def get(self, request, *args, **kwargs):
                return Response({'horaires': '9 h - 12 h, pourboire 900 DH'})

            def post(self, request, *args, **kwargs):
                return Response({'horaires': '9 h - 12 h, pourboire 900 DH'})
        return _Vue.as_view()

    def _requetes(self):
        from rest_framework.test import APIRequestFactory
        usine = APIRequestFactory()
        return (usine.get('/x/', HTTP_AUTHORIZATION='Bearer'),
                usine.post('/x/', {'note': 'texte'}, format='json', HTTP_AUTHORIZATION='Bearer'))

    def test_en_tete_mal_forme_jamais_500(self):
        for mixin in (T.LectureSansMontantMixin, T.EcritureSansMentionMixin):
            for requete in self._requetes():
                with self.subTest(mixin=mixin.__name__, verbe=requete.method):
                    # Chemin à suffixe de format : le 404 précède l'authentification.
                    self.assertEqual(self._vue(mixin, refuse=True)(requete, format='5').status_code, 404)
            for requete in self._requetes():
                with self.subTest(mixin=mixin.__name__, verbe=requete.method, chemin='sans suffixe'):
                    self.assertEqual(self._vue(mixin, refuse=True)(requete).status_code, 401)

    def test_anonyme_401_et_suffixe_404(self):
        for mixin in (T.LectureSansMontantMixin, T.EcritureSansMentionMixin):
            for requete in self._requetes():
                with self.subTest(mixin=mixin.__name__, verbe=requete.method):
                    self.assertEqual(self._vue(mixin)(requete).status_code, 401)
            for requete in self._requetes():
                self.assertEqual(self._vue(mixin, compte=TECH)(requete, format='5').status_code, 404)

    def test_compte_resolu_masque_comme_avant(self):
        for mixin in (T.LectureSansMontantMixin, T.EcritureSansMentionMixin):
            for compte, attendu in ((TECH, f'9 h - 12 h, pourboire {T.MENTION}'),
                                    (BUREAU, '9 h - 12 h, pourboire 900 DH')):
                for requete in self._requetes():
                    reponse = self._vue(mixin, compte=compte)(requete)
                    self.assertEqual(reponse.status_code, 200)
                    self.assertEqual(reponse.data['horaires'], attendu)

    def test_masque_en_panne_ni_500_ni_texte_en_clair(self):
        requete = self._requetes()[0]
        with mock.patch.object(T, 'sans_montant', side_effect=RuntimeError('panne')), \
                self.assertLogs('core.texte_libre', level='ERROR'):
            reponse = self._vue(T.LectureSansMontantMixin, compte=TECH)(requete)
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data['horaires'], '')

    def test_aucun_mixin_de_vue_ne_lit_request_user_hors_de_initial(self):
        import ast
        import inspect
        arbre = ast.parse(inspect.getsource(T))
        fautifs = []
        for classe in (n for n in arbre.body if isinstance(n, ast.ClassDef)):
            for methode in (n for n in classe.body if isinstance(n, ast.FunctionDef)):
                if methode.name == 'initial':
                    continue
                for noeud in ast.walk(methode):
                    if (isinstance(noeud, ast.Attribute) and noeud.attr == 'user'
                            and isinstance(noeud.value, ast.Name) and noeud.value.id == 'request'):
                        fautifs.append(f'{classe.name}.{methode.name}')
        self.assertEqual(fautifs, [])

