"""« Aucun montant visible sans le droit » — la règle partagée, sans base.

Règle définitive (fondateur, 24/12/2026) : seuls les PRIX sont masqués. Le
Technicien lit tous les textes ; seule l'expression du montant devient la
mention ; l'auteur lit le sien en clair. Écriture : le champ dont la valeur
en base porte un montant est ignoré, jamais refusé. Document du client
(gelé n° 40) : jamais la mention interne, seul le groupe du montant part."""
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase

from core import montants_ecrits as M
from core import texte_libre as T


def _compte(*codes, **champs):
    return SimpleNamespace(is_authenticated=True, is_superuser=False, role_id=1,
                           role=SimpleNamespace(permissions=list(codes)), **champs)


TECH = _compte('installation_voir', 'intervention_gerer', pk=7)
BUREAU = _compte('ventes_voir', 'prix_vente_voir', pk=2)


class _Meta:
    label_lower = 'essai.reserve'


def _objet(**champs):
    return SimpleNamespace(_meta=_Meta, **champs)


def _auteur(qui):
    """Déclare ``qui`` (id de compte ou None) dernier auteur des champs de l'objet d'essai."""
    return mock.patch.dict(T._AUTEURS, {'essai.reserve': lambda objet, champ: qui})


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

    #: Lus MOT POUR MOT par le Technicien : aucun prix dedans.
    SANS_PRIX = ('Code portail 4582, sonner à 9 h', 'Ouvert de 8 h 30 à 12 h, fermé le vendredi',
                 'Appeler Karim au 06 61 23 45 67 avant de monter', 'Compteur total : 45872',
                 'Goulotte à refixer', 'Prix du câble à revoir, rangée 3 panneau 12')

    def test_lecture_seule_l_expression_du_montant_part(self):
        self.assertEqual(T.sans_montant(self.RESERVES[0], TECH),
                         f'Carrelage fendu, retenue de {T.MENTION}')
        self.assertEqual(T.sans_montant(self.RESERVES[0], BUREAU), self.RESERVES[0])
        for texte in self.SANS_PRIX:
            self.assertEqual(T.sans_montant(texte, TECH), texte)
        for vide in ('', None):
            self.assertEqual(T.sans_montant(vide, TECH), vide)

    def test_d_chl5_92_nombre_nu_masque_au_technicien_lu_par_le_bureau(self):
        for texte, lu in (('Karim 12K', f'Karim {T.MENTION}'), ('onduleur à 18 500', f'onduleur à {T.MENTION}'),
                          ('marge de 20 %', f'marge de {T.MENTION}'), ('DH 63', T.MENTION),
                          ('Huawei 10K, pente 15 %', 'Huawei 10K, pente 15 %'),
                          ('batterie 5K, pente 15 %', f'batterie {T.MENTION}, pente 15 %')):
            with self.subTest(texte=texte):
                self.assertEqual(T.sans_montant(texte, TECH), lu)
                self.assertEqual(T.sans_montant(texte, BUREAU), texte)

    def test_d_chl5_92_ce_qu_il_lit_masque_il_ne_l_efface_pas(self):
        objet, ancien = _objet(description='Karim 12K'), 'Karim 12K\nGoulotte à refixer'
        with _auteur(None):
            self.assertTrue(T.reserve(objet, 'description', TECH))
            self.assertFalse(T.reserve(objet, 'description', BUREAU))
        self.assertEqual(T.completer(ancien, f'Karim {T.MENTION}\nGoulotte refixée'),
                         ('Karim 12K\nGoulotte refixée', False))
        self.assertEqual(T.completer(ancien, ''), (ancien, True))

    def test_d_chl5_92_la_recherche_ne_dit_pas_le_nombre_masque(self):
        self.assertTrue(T.lu_seulement_dans_un_montant(['Karim 12K'], '12K'))
        self.assertFalse(T.lu_seulement_dans_un_montant(['Karim 12K'], 'Karim'))
        self.assertFalse(T.lu_seulement_dans_un_montant(['Huawei 10K'], '10K'))

    def test_d_chl5_92_un_document_garde_le_nombre_nu(self):
        for texte in ('Karim 12K', '30 % à la commande', 'remise de 15 %', 'onduleur à 18 500'):
            for user in (TECH, BUREAU):
                with self.subTest(texte=texte):
                    self.assertEqual(T.pour_document(texte, user), texte)
                    self.assertEqual(T.reserve_pour_document(texte, 1, user), texte)
                    self.assertEqual(T.designation_pour_document(texte), texte)

    #: Rejeu en direct, F1 : (texte du bureau, ce qui s'imprime pour le Technicien).
    IMPRIME = (('Karim 12K', 'Karim'), ('onduleur à 18 500', 'Onduleur à'), ('marge de 20 %', ''),
               ('remise 5% accordée', 'Accordée'), ('Bennani 4500', 'Bennani'),
               ('Il manque 1 800', 'Il manque'), ('Fuite au toit', 'Fuite au toit'),
               ('Karim 12K\nPanneaux de 550 W posés', 'Karim\nPanneaux de 550 W posés'),
               ('Disjoncteur DH 63 à changer. Karim 12K.', 'Disjoncteur DH 63 à changer.'))

    def test_f1_le_document_qu_il_ouvre_suit_ce_que_l_ecran_lui_masque(self):
        for texte, attendu in self.IMPRIME:
            with self.subTest(texte=texte), T.document_pour(TECH):
                self.assertEqual(T.pour_document(texte), attendu)
                self.assertEqual(T.designation_pour_document(texte), attendu)
                self.assertEqual(T.reserve_pour_document(texte, 2),
                                 attendu or M.reserve_sans_montant('900 DH', 2))
        with T.document_pour(TECH):
            # Le nom du catalogue sort mot pour mot, comme sur la stricte.
            self.assertEqual(T.designation_pour_document('Vis 1 200', 'Vis 1 200'), 'Vis 1 200')
            # Au-delà des vingt montants d'un passage, rien ne reste.
            self.assertNotRegex(T.pour_document(' '.join(['Karim 12K, vis.'] * 60)), r'\d')

    def test_f1_bureau_et_client_gardent_la_stricte(self):
        portail = _compte(pk=9, portee='client')
        for texte, _ in self.IMPRIME:
            strict = T.pour_document(texte), T.reserve_pour_document(texte, 2)
            for demandeur in (BUREAU, None, portail):
                with self.subTest(texte=texte), T.document_pour(demandeur):
                    self.assertEqual((T.pour_document(texte), T.reserve_pour_document(texte, 2)), strict)

    def test_f1_le_mode_ne_deborde_pas_du_rendu(self):
        with self.assertRaises(ValueError), T.document_pour(TECH):
            raise ValueError
        self.assertEqual(T.pour_document('Karim 12K'), 'Karim 12K')
        with T.document_pour(TECH):
            with T.document_pour(BUREAU):
                self.assertEqual(T.pour_document('Karim 12K'), 'Karim 12K')
            self.assertEqual(T.pour_document('Karim 12K'), 'Karim')

    def test_l_auteur_lit_son_texte_auteur_inconnu_non(self):
        objet = _objet(description=self.RESERVES[0])
        with _auteur(TECH.pk):
            self.assertEqual(T.sans_montant(objet.description, TECH, objet, 'description'), self.RESERVES[0])
            self.assertFalse(T.reserve(objet, 'description', TECH))
        for qui in (None, 99):
            with _auteur(qui):
                self.assertEqual(T.sans_montant(objet.description, TECH, objet, 'description'),
                                 f'Carrelage fendu, retenue de {T.MENTION}')
                self.assertTrue(T.reserve(objet, 'description', TECH))
                self.assertFalse(T.reserve(objet, 'description', BUREAU))
        # Sans déclaration pour ce modèle : auteur inconnu. Sans montant : jamais réservé.
        self.assertTrue(T.reserve(objet, 'description', TECH))
        self.assertFalse(T.reserve(_objet(description='Goulotte à refixer'), 'description', TECH))

    def test_document_du_client_jamais_la_mention_interne(self):
        """N° 40 — un document remis au client ne porte ni la mention interne
        ni un montant écrit, QUEL QUE SOIT le profil qui l'imprime (Directeur
        compris, page publique comprise) ; le défaut reste.
        CHOIX : ce test affirmait l'inverse pour le bureau (texte entier)."""
        for qui in (TECH, BUREAU, None):
            imprime = [T.pour_document(r, qui) for r in self.RESERVES]
            self.assertNotIn(T.MENTION, ' '.join(imprime))
            self.assertEqual(M.portees(' '.join(imprime)), [])
            self.assertEqual(imprime[1:], list(self.RESERVES[1:]))
        acces = T.pour_document('Accès par le portail, 200 DH au gardien', BUREAU)
        self.assertIn('Accès par le portail', acces)
        self.assertNotIn('200', acces)
        # ACHT1959 — une phrase entière, sans deux-points ni conjonction orphelins.
        self.assertEqual(T.pour_document('900 DH retenus : goulotte à refermer', TECH), 'Goulotte à refermer')
        self.assertEqual(T.pour_document('Retenue de 900 DH tant que la goulotte est ouverte', TECH),
                         'La goulotte est ouverte')
        self.assertEqual(T.pour_document(f'Onduleur à refixer, retenue de {T.MENTION}', TECH), 'Onduleur à refixer')
        self.assertEqual(T.pour_document('Code portail 4582, sonner à 9 h', TECH), 'Code portail 4582, sonner à 9 h')

    def test_designation_saisie_seul_le_montant_part(self):
        """D-CHL5-56 — quantité, référence, puissance et date restent ; un
        article du catalogue sort mot pour mot ; vide : l'appelant met le nom."""
        for texte in ('Câble 6 mm² x 25 m', '12 panneaux 550 Wc',
                      'Onduleur 5 kW réf. JKM-550 posé le 12/03/2026'):
            self.assertEqual(T.designation_pour_document(texte, 'Goulotte'), texte)
        self.assertEqual(T.designation_pour_document('Location nacelle 900 DH', 'Goulotte'),
                         'Location nacelle')
        self.assertEqual(T.designation_pour_document('Retenue de 900 DH', 'Goulotte'), '')
        self.assertEqual(T.designation_pour_document('Coffret DH 63', 'Coffret DH 63'), 'Coffret DH 63')

    def test_client_du_portail_et_lecture_publique_lisent_tout(self):
        self.assertFalse(T.masque(_compte(portee='client')))
        self.assertFalse(T.masque(SimpleNamespace(is_authenticated=False)))


class PointDePassageTests(SimpleTestCase):
    def test_toute_chaine_imbriquee_est_servie_sans_montant(self):
        """Pas de liste de champs : toute chaîne de la réponse passe par la
        règle ; consignes, horaires et champs structurés ressortent identiques."""
        donnees = {'id': 90, 'reference': 'CH-2026-0042', 'date': '2027-01-15',
                   'telephone': '0661234567', 'montant_ttc': '81000.00', 'statut': 'planifie',
                   'acces_instructions': 'Code portail 4582, sonner à 9 h',
                   'horaires_acces': '8 h 30 - 12 h', 'champ_de_demain': 'Retenue de 900 DH',
                   'interventions': [{'resume': {'texte': 'reste 4 500 à encaisser'}}],
                   'deja_juge': T.TexteLu('Ma note : retenue de 900 DH'), 'n': 3, 'vide': None}
        import copy
        lu = T.lecture(copy.deepcopy(donnees), TECH)
        self.assertEqual(lu['champ_de_demain'], f'Retenue de {T.MENTION}')
        self.assertEqual(lu['interventions'][0]['resume']['texte'], f'reste {T.MENTION} à encaisser')
        for cle in ('id', 'reference', 'date', 'telephone', 'montant_ttc', 'statut',
                    'acces_instructions', 'horaires_acces', 'deja_juge', 'n', 'vide'):
            self.assertEqual(lu[cle], donnees[cle], cle)
        self.assertEqual(T.lecture(copy.deepcopy(donnees), BUREAU), donnees)


class EcritureTests(SimpleTestCase):
    def test_ecrire_le_champ_reserve_est_ignore_jamais_refuse(self):
        """Route directe ET synchro hors ligne : même décision, prise sur la
        valeur EN BASE et l'auteur, jamais sur le contenu reçu."""
        objet = _objet(justification='Casse au déchargement, facturé 300 DH', statut='ouverte')
        requete = SimpleNamespace()
        for envoi in ('Autre texte', '', f'Casse au déchargement, facturé {T.MENTION}',
                      'Casse au déchargement, facturé'):
            with self.subTest(envoi=envoi), mock.patch('core.audit_registry.record') as trace:
                self.assertFalse(T.ecrire(objet, 'justification', envoi, TECH, requete))
                trace.assert_called_once()
        self.assertEqual(T.ignores(requete), [{'champ': 'justification', 'motif': 'montant_reserve_au_bureau'}])
        # Inchangé : rien à ignorer. Le bureau écrit. L'auteur écrit.
        self.assertTrue(T.ecrire(objet, 'justification', objet.justification, TECH))
        self.assertTrue(T.ecrire(objet, 'justification', 'Autre texte', BUREAU))
        with _auteur(TECH.pk):
            self.assertTrue(T.ecrire(objet, 'justification', 'Je corrige : 350 DH', TECH))
        # Un champ SANS montant s'écrit normalement, même par un non-auteur (R4).
        for stocke in ('', 'Compteur total : 45872', 'Pression réglée : 3', 'Code portail 4582'):
            self.assertTrue(T.ecrire(_objet(justification=stocke), 'justification', 'Nouveau texte', TECH), stocke)
        # Les anciens refus n'existent plus : aucun 409 pour ce cas.
        self.assertIsNone(T.refuser_ecriture('a 900 DH', 'b', TECH))
        self.assertIsNone(T.refuser_reecriture({'note': T.MENTION}, TECH))
        self.assertEqual(T.sans_reecriture({'note': 'x'}, TECH), ({'note': 'x'}, []))

    def test_tout_serialiseur_a_textes_passe_par_le_mixin(self):
        """Propriété du point de passage : aucun sérialiseur qui porte le
        mixin ne redéfinit sa lecture ni son écriture en le contournant."""
        def tous(cls):
            for fils in cls.__subclasses__():
                yield fils
                yield from tous(fils)
        from importlib import import_module
        for module in ('apps.installations.serializers', 'apps.installations.serializers_commissioning',
                       'apps.sav.serializers', 'apps.sav.serializers_maintenance', 'apps.records.serializers'):
            import_module(module)
        masques = [c for c in tous(T.SansMontantMixin) if c.__module__.startswith('apps.')]
        self.assertGreaterEqual(len(masques), 12)

        class Atteint(Exception):
            pass

        def atteint(*a, **k):
            raise Atteint
        redefinis = 0
        for cls in masques:
            for methode in ('to_internal_value', 'to_representation'):
                porteur = next(c for c in cls.__mro__ if methode in c.__dict__)
                if porteur is T.SansMontantMixin:
                    continue
                # Une redéfinition : on l'EXÉCUTE, elle doit atteindre le mixin.
                redefinis += 1
                with mock.patch.object(T.SansMontantMixin, methode, atteint):
                    with self.assertRaises(Atteint, msg=f'{cls.__name__}.{methode}'):
                        getattr(cls(context={}), methode)(mock.MagicMock())
        self.assertGreaterEqual(redefinis, 1)

    #: Écritures de TRANSITION, pas des retouches d'un texte servi : le champ
    #: est posé (ou vidé) par le changement d'état lui-même, qui se refuse
    #: quand l'état est déjà atteint. Une action ajoutée ici se justifie.
    TRANSITIONS = {
        ('InstallationViewSet', 'annuler'), ('InstallationViewSet', 'reactiver'),
        ('InstallationViewSet', 'signer_client'), ('RetirerReserveView', 'post'),
        ('EquipementViewSet', 'mettre_au_rebut'), ('EquipementViewSet', 'reactiver_rebut'),
        ('TicketViewSet', '_annuler_ticket'), ('TicketViewSet', 'reactiver'), ('TicketViewSet', 'fusionner'),
    }
    PASSAGES = {'texte_garde', 'garder', 'ecrire', 'description_ecrite', 'ecrire_note', 'ecrire_valeurs',
                'get_serializer', 'is_valid'}

    def test_toute_action_qui_reecrit_un_texte_passe_par_la_regle(self):
        """GARDE, par introspection du code compilé (aucun source lu) : une
        action de vue des chantiers ou du SAV qui pose un champ de texte libre
        d'un modèle appelle LA règle d'écriture (``garder`` / ``ecrire``) ou
        un sérialiseur. Sinon un texte masqué renvoyé écraserait l'original."""
        import dis
        from django.apps import apps
        from django.db import models
        from django.urls import get_resolver

        def vues(motifs):
            for motif in motifs:
                if hasattr(motif, 'url_patterns'):
                    yield from vues(motif.url_patterns)
                elif getattr(motif.callback, 'cls', None) is not None:
                    yield motif.callback.cls
        toutes = set(vues(get_resolver().url_patterns))
        hors_regle, vues_lues = [], 0
        for app in ('installations', 'sav'):
            textes = {f.name for m in apps.get_app_config(app).get_models() for f in m._meta.concrete_fields
                      if isinstance(f, models.TextField)
                      or (isinstance(f, models.CharField) and not f.choices and (f.max_length or 0) >= 200)}
            for vue in (v for v in toutes if v.__module__.startswith(f'apps.{app}.')):
                vues_lues += 1
                for nom, fonction in vars(vue).items():
                    code = getattr(fonction, '__code__', None)
                    if code is None or (vue.__name__, nom) in self.TRANSITIONS:
                        continue
                    poses = {i.argval for i in dis.get_instructions(code)
                             if i.opname == 'STORE_ATTR' and i.argval in textes}
                    if poses and not set(code.co_names) & self.PASSAGES:
                        hors_regle.append(f'{vue.__name__}.{nom} : {sorted(poses)}')
        self.assertGreaterEqual(vues_lues, 20)
        self.assertEqual(hors_regle, [])

    def test_une_action_par_la_regle_garde_l_original(self):
        """Ce que la garde protège, exécuté : la mention renvoyée, un texte
        vidé ou réécrit ne remplacent jamais la valeur en base ; le bureau
        lui-même n'enregistre jamais la mention."""
        ligne = _objet(justification='Câble abîmé, refacturé 900 DH')
        for envoi in (f'Câble abîmé, refacturé {T.MENTION}', '', 'Autre'):
            with self.subTest(envoi=envoi), mock.patch('core.audit_registry.record'):
                self.assertEqual(T.garder(ligne, 'justification', envoi, TECH), ligne.justification)
        with mock.patch('core.audit_registry.record'):
            self.assertEqual(T.garder(ligne, 'justification', f'x {T.MENTION}', BUREAU), ligne.justification)
        self.assertEqual(T.garder(ligne, 'justification', 'Refacturé 950 DH', BUREAU), 'Refacturé 950 DH')
        sans = _objet(justification='Chute de 2 m')
        self.assertEqual(T.garder(sans, 'justification', 'Chute de 3 m', TECH), 'Chute de 3 m')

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


class SerialiseurTests(SimpleTestCase):
    """Le sérialiseur : seule l'expression du montant est masquée en lecture
    (auteur excepté) ; le champ réservé est IGNORÉ à l'écriture — le reste de
    la requête est enregistré."""
    ORIGINAL = 'Onduleur à refixer, retenue de 900 DH'
    MASQUE = 'Onduleur à refixer, retenue de [montant réservé au bureau]'

    def _serialiseur(self):
        from rest_framework import serializers

        class _Reserve(T.SansMontantMixin, serializers.Serializer):
            description = serializers.CharField(allow_blank=True, required=False)
            statut = serializers.CharField(required=False)
        return _Reserve

    def test_lecture_par_profil(self):
        objet = _objet(description=self.ORIGINAL, statut='ouverte')
        cls = self._serialiseur()

        def lu(user, cible=objet):
            return cls(cible, context={'request': SimpleNamespace(user=user)}).data
        self.assertEqual(lu(TECH), {'description': self.MASQUE, 'statut': 'ouverte'})
        self.assertEqual(lu(BUREAU)['description'], self.ORIGINAL)
        with _auteur(TECH.pk):
            self.assertEqual(lu(TECH)['description'], self.ORIGINAL)
        consigne = _objet(description='Code portail 4582, sonner à 9 h', statut='ouverte')
        self.assertEqual(lu(TECH, consigne)['description'], consigne.description)

    def test_champ_obligatoire_reserve_renvoye_vide_ne_fait_pas_echouer(self):
        """PUT comme PATCH : l'écran renvoie tout le formulaire, le champ
        obligatoire réservé vide ou masqué. Validé sur sa valeur en base,
        ignoré, le reste enregistré — jamais un 400."""
        from rest_framework import serializers

        class _Ticket(T.SansMontantMixin, serializers.Serializer):
            description = serializers.CharField()          # obligatoire, non vide
            priorite = serializers.CharField()
        objet = _objet(description=self.ORIGINAL, priorite='normale')
        for partiel in (True, False):
            for envoi in ('', self.MASQUE, 'Nouveau texte', None):
                with self.subTest(partiel=partiel, envoi=envoi), mock.patch('core.audit_registry.record'):
                    requete = SimpleNamespace(user=TECH)
                    s = _Ticket(objet, data={'description': envoi, 'priorite': 'haute'},
                                partial=partiel, context={'request': requete})
                    self.assertTrue(s.is_valid(), s.errors)
                    self.assertEqual(dict(s.validated_data), {'priorite': 'haute'})
                    self.assertEqual(T.ignores(requete),
                                     [{'champ': 'description', 'motif': 'montant_reserve_au_bureau'}])
        # Un champ en LECTURE SEULE renvoyé n'est pas « ignoré » : il n'était pas écrit.

        class _Lu(T.SansMontantMixin, serializers.Serializer):
            description = serializers.CharField(read_only=True)
            priorite = serializers.CharField()
        requete = SimpleNamespace(user=TECH)
        s = _Lu(objet, data={'description': self.MASQUE, 'priorite': 'haute'}, context={'request': requete})
        self.assertTrue(s.is_valid(), s.errors)
        self.assertEqual(T.ignores(requete), [])
        # Sans montant en base, la validation habituelle joue : vide refusé.
        libre = _objet(description='Onduleur à refixer', priorite='normale')
        s = _Ticket(libre, data={'description': ''}, partial=True, context={'request': SimpleNamespace(user=TECH)})
        self.assertFalse(s.is_valid())

    def test_ecriture_le_champ_reserve_part_le_reste_est_garde(self):
        objet = _objet(description=self.ORIGINAL, statut='ouverte')
        cls = self._serialiseur()
        # L'écran renvoie le texte masqué inchangé, ou retouché, ou vidé : même issue.
        for envoi in (self.MASQUE, '', 'Tout autre texte', 'Onduleur à refixer, retenue de'):
            with self.subTest(envoi=envoi), mock.patch('core.audit_registry.record'):
                requete = SimpleNamespace(user=TECH)
                s = cls(objet, data={'description': envoi, 'statut': 'levee'}, partial=True,
                        context={'request': requete})
                self.assertTrue(s.is_valid(), s.errors)
                self.assertEqual(dict(s.validated_data), {'statut': 'levee'})
                self.assertEqual(T.ignores(requete),
                                 [{'champ': 'description', 'motif': 'montant_reserve_au_bureau'}])
        # Le bureau écrit ; l'auteur écrit ; un champ sans montant s'écrit ; une création aussi.
        cas = ((BUREAU, objet, None), (TECH, objet, TECH.pk),
               (TECH, _objet(description='Compteur total : 45872', statut='ouverte'), None),
               (TECH, None, None))
        for user, cible, qui in cas:
            with _auteur(qui):
                s = cls(cible, data={'description': 'Nouveau'}, partial=True,
                        context={'request': SimpleNamespace(user=user)})
                self.assertTrue(s.is_valid(), s.errors)
                self.assertEqual(s.validated_data['description'], 'Nouveau')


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
                # CHOIX : le bureau imprime la même version que tout le monde.
                self.assertEqual(T.reserve_pour_document(texte, 2 if rang == 2 else rang, BUREAU), attendu)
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

    def test_la_reponse_d_une_ecriture_dit_les_champs_ignores(self):
        from rest_framework.response import Response
        from rest_framework.views import APIView

        class Vue(T.EcritureSansMentionMixin, APIView):
            pass
        brute = SimpleNamespace()
        T.noter_ignore('instructions', request=brute)
        requete = SimpleNamespace(_user=TECH, _request=brute, accepted_renderer=None)
        with mock.patch.object(APIView, 'finalize_response', lambda self, rq, rp, *a, **k: rp):
            donnees = Vue().finalize_response(requete, Response({'id': 4})).data
        self.assertEqual(donnees['champs_ignores'],
                         [{'champ': 'instructions', 'motif': 'montant_reserve_au_bureau'}])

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


class CompleterTests(SimpleTestCase):
    """P-1 — la saisie d'un compte qui lit le texte masqué s'ajoute."""

    ANCIEN = 'Code 4521\nForfait 12 000 DH TTC, sonner\nChien'
    LU = f'Code 4521\nForfait {T.MENTION}, sonner\nChien'

    def test_ajouts_et_retouches(self):
        for saisi, attendu in (
                (self.LU, (self.ANCIEN, False)),
                (self.ANCIEN, (self.ANCIEN, False)),
                (f'{self.LU}\nToit propre', (f'{self.ANCIEN}\nToit propre', False)),
                (f'Avant\n{self.LU}', (f'Avant\n{self.ANCIEN}', False)),
                (self.LU.replace('Chien', 'Chien attaché'),
                 (self.ANCIEN.replace('Chien', 'Chien attaché'), False)),
                (f'{self.LU} et puis', (f'{self.ANCIEN} et puis', False)),
                ('Toit propre', (f'{self.ANCIEN}\nToit propre', False)),
                ('', (self.ANCIEN, True)),
                ('Code 4521\nChien', (self.ANCIEN, True)),
                (f'Prix {T.MENTION} vu', (f'{self.ANCIEN}\nPrix … vu', False))):
            with self.subTest(saisi=saisi):
                rendu = T.completer(self.ANCIEN, saisi)
                self.assertEqual(rendu, attendu)
                self.assertNotIn(T.MENTION, rendu[0])
                self.assertIn('12 000 DH TTC', rendu[0])

    def test_rejouer_un_ajout_ne_le_double_pas(self):
        une_fois, _ = T.completer(self.ANCIEN, f'{self.LU}\nToit propre')
        self.assertEqual(T.completer(une_fois, f'{self.LU}\nToit propre')[0], une_fois)
        self.assertEqual(T.completer(une_fois, 'Toit propre')[0], une_fois)

    def test_deux_lignes_a_montant(self):
        ancien = 'Acompte 500 DH et 700 DH\nVu\nSolde 900 DH'
        lu = f'Acompte {T.MENTION} et {T.MENTION}\nVu\nSolde {T.MENTION}'
        self.assertEqual(T.completer(ancien, f'{lu}\nOK'), (f'{ancien}\nOK', False))
        # Une des deux lignes effacée : tout l'ancien reste, l'ajout suit.
        self.assertEqual(T.completer(ancien, f'Solde {T.MENTION}\nOK'),
                         (f'{ancien}\nOK', False))
