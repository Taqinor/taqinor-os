"""MRY12 — Les textes des touches, et la garantie qu'ils ne dérivent PAS.

La vraie garde de ce fichier n'est pas « chaque clé a un défaut non vide »
(trivial) : c'est que chaque défaut est encore EXACTEMENT le texte validé par
le fondateur dans `docs/crm/messages_meryem.md`. Le test RE-DÉRIVE ce fichier
et compare. Une reformulation, une espace en trop, un « TAQINOR » devenu
« Taqinor » : rouge immédiat, et le message part vers de vrais clients.

Il verrouille aussi la règle absolue du lot : aucun chiffre n'est un
placeholder, et aucun `{…}` hors de la liste autorisée ne peut se glisser dans
un texte (une clé inconnue s'afficherait telle quelle chez le client).
"""
import json
import pathlib
import re

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.parametres.models_messages import (
    CLES_FR_SEULEMENT, CLES_REACTIVATION, CLES_RELANCE,
    MESSAGE_TEMPLATE_DEFAULTS, MESSAGE_TEMPLATE_DEFAULTS_DARIJA,
    MESSAGE_TEMPLATE_FORMES_EMAIL, MESSAGE_TEMPLATE_VARIANTES_SEGMENT,
    MESSAGE_TEMPLATE_VARIANTES_SEGMENT_DARIJA, PLACEHOLDERS_RELANCE,
    MessageTemplate,
)

User = get_user_model()

MESSAGES_URL = '/api/django/parametres/messages/'

#: L'ancre des trois tests « repli Darija » : une clé de `MessageTemplate`
#: qui a un défaut FR et AUCUN défaut Darija validé.
#:
#: C'était `j1_pdf` jusqu'à CAD62 (21/09/2026). Depuis, la doctrine est
#: « darija COMPLÈTE » — toute clé de `CLES_RELANCE` porte un défaut darija
#: non vide, y compris les 7 nées après CAD62 (CAD125/CAD127/CAD128) — donc
#: `j1_pdf` ne prouvait plus le repli : il prouvait son contraire.
#: `rappel_rdv` (XFSM6, rappel de RDV J-1) est HORS cadence de relance : son
#: texte n'a jamais eu de version Darija validée, et `test_lancre_…`
#: ci-dessous casse le jour où ce ne serait plus vrai.
CLE_SANS_DARIJA_VALIDEE = 'rappel_rdv'

#: Conversion crochet → placeholder, dictée par l'en-tête du fichier source.
#: Tout AUTRE crochet reste un crochet : montant, raison réelle, jour et heure
#: de rappel se saisissent à la main — jamais un défaut inventé.
_CROCHETS = [
    (r'\[Prénom\]', '{prenom}'),
    (r'\[prénom\]', '{prenom}'),
    (r'\[الاسم\]', '{prenom}'),
    # VISITE-CADENCE (15/09/2026) — la date du RENDEZ-VOUS de visite, posée
    # sur la fiche (`Lead.visite_prevue_le`). AVANT `[date]` : la conversion
    # est une SUITE de `re.sub`, et confondre les deux enverrait la date de
    # VALIDITÉ du devis à la place du jour où le technicien passe.
    (r'\[date de la visite\]', '{date_visite}'),
    (r'\[تاريخ الزيارة\]', '{date_visite}'),
    (r'\[date\]', '{date_validite}'),
    (r'\[référence\]', '{reference}'),
    (r'\[المرجع\]', '{reference}'),
    # 08/09/2026 — la PREUVE de `j4_preuve` (catalogue « Réalisations »).
    # `[lien preuve]` passe AVANT toute autre règle de lien : la conversion
    # est une SUITE de `re.sub`, donc une règle « lien » plus large appliquée
    # d'abord l'avalerait et rendrait `{lien}` (le lien du devis) à la place
    # du lien de la réalisation — deux liens différents dans le même message.
    (r'\[lien preuve\]', '{lien_preuve}'),
    (r'\[puissance preuve\]', '{puissance_preuve}'),
    # CAD95 (21/09/2026) — vidéo courte du chantier, EN PLUS du lien preuve.
    (r'\[lien vidéo\]', '{lien_video_preuve}'),
    # CAD71 (21/09/2026) — AVANT `\[lien …\]` (règle générale) : le lien de
    # la fiche Google n'est PAS le lien du devis, `{lien_google}` est un
    # placeholder dédié alimenté par `CompanyProfile.lien_avis_google`.
    (r'\[lien de la fiche TAQINOR\]', '{lien_google}'),
    (r'\[lien de votre proposition\]', '{lien}'),
    # CAD127 (21/09/2026) — l'ORIGINE réelle du lead. `[mois du dossier]`
    # passe AVANT `[mois]` (le mois de la PREUVE) : ce sont deux mois
    # différents, et la conversion est une suite de `re.sub`.
    (r'\[mois du dossier\]', '{mois_dossier}'),
    (r'\[prescripteur\]', '{prescripteur}'),
    # CIQ500/CIQ501 (05/10/2026) — la raison sociale du lead (`Lead.societe`),
    # dans une phrase AUTONOME des textes B2B : vide, la phrase est omise.
    (r'\[société\]', '{societe}'),
    (r'\[mois\]', '{mois_preuve}'),
    (r'\[ville\]', '{ville_preuve}'),
    (r'\[Conseiller\]', '{conseiller}'),
    (r'\[المستشار\]', '{conseiller}'),
    # CAD96 (21/09/2026) — le nom de marque, résolu côté serveur (jamais une
    # graphie codée en dur). AVANT n'importe quelle règle plus générale.
    (r'\[Marque\]', '{marque}'),
]

_TOKEN_RE = re.compile(r'\{[^{}]*\}')


def _fichier_source():
    """`docs/crm/messages_meryem.md`, remonté depuis ce fichier de test."""
    ici = pathlib.Path(__file__).resolve()
    for parent in ici.parents:
        candidat = parent / 'docs' / 'crm' / 'messages_meryem.md'
        if candidat.exists():
            return candidat
    raise AssertionError(
        'docs/crm/messages_meryem.md introuvable — c\'est la SOURCE DE VÉRITÉ '
        'des textes de relance, elle ne peut pas disparaître.')


def _textes_valides():
    """`{cle: {fr, darija}}` re-dérivé du fichier validé (jamais retapé)."""
    lignes = _fichier_source().read_text(
        encoding='utf-8').replace('\r\n', '\n').split('\n')
    textes, cle = {}, None
    for ligne in lignes:
        if ligne.startswith('### '):
            cle = ligne[4:].split(' ')[0].strip()
            textes[cle] = {'fr': '', 'darija': ''}
        elif cle and ligne.startswith('FR : '):
            textes[cle]['fr'] = _convertir(ligne[5:].strip())
        elif cle and ligne.startswith('DARIJA : '):
            textes[cle]['darija'] = _convertir(ligne[9:].strip())
    return textes


def _convertir(texte):
    for motif, remplacement in _CROCHETS:
        texte = re.sub(motif, remplacement, texte)
    return texte


class TextesFidelesALaSourceTests(TestCase):
    """LA garde du lot : le code ne s'écarte jamais du texte validé."""

    def setUp(self):
        self.source = _textes_valides()

    def test_la_source_porte_bien_les_cles_attendues(self):
        """Anti-faux-vert : si le parseur ne trouvait rien, tous les tests de
        comparaison passeraient à vide."""
        self.assertEqual(sorted(self.source), sorted(CLES_RELANCE))

    def test_chaque_defaut_fr_est_le_texte_valide(self):
        for cle in CLES_RELANCE:
            with self.subTest(cle=cle):
                self.assertEqual(MESSAGE_TEMPLATE_DEFAULTS[cle],
                                 self.source[cle]['fr'])

    def test_chaque_defaut_darija_est_le_texte_valide(self):
        attendus = {c: v['darija'] for c, v in self.source.items()
                    if v['darija']}
        self.assertEqual(set(MESSAGE_TEMPLATE_DEFAULTS_DARIJA), set(attendus))
        for cle, texte in attendus.items():
            with self.subTest(cle=cle):
                self.assertEqual(MESSAGE_TEMPLATE_DEFAULTS_DARIJA[cle], texte)

    def test_les_cles_sans_darija_ne_sont_pas_inventees(self):
        """Une traduction automatique partirait à de vrais clients : une clé
        sans darija validée retombe sur le FR, elle n'est jamais fabriquée.

        CAD62 (21/09/2026) a comblé les 11 clés qui manquaient, et son
        complément du même jour les 7 clés nées après lui
        (CAD125/CAD127/CAD128) : `sans_darija` est désormais VIDE, la
        couverture est entière. La garde reste utile pour toute clé FUTURE
        qui n'aurait pas encore reçu sa traduction."""
        sans_darija = [c for c, v in self.source.items() if not v['darija']]
        for cle in sans_darija:
            self.assertNotIn(cle, MESSAGE_TEMPLATE_DEFAULTS_DARIJA)

    def test_les_textes_de_reactivation_sont_fideles_et_portent_stop(self):
        """CADV107 — K3, K6 palier 1, K6 palier 2 : copiés du guide, l'origine
        citée, une question, aucun chiffre, la ligne STOP ; darija non écrite
        (CADM1) ⇒ repli sur le FR, jamais une traduction inventée."""
        company = Company.objects.create(nom='CADV107', slug='cadv107')
        stop = "Répondez STOP et je n'insiste plus."
        self.assertEqual(sorted(CLES_REACTIVATION), sorted(
            c for c in CLES_RELANCE if c.startswith('reactivation_')))
        for cle in CLES_REACTIVATION:
            with self.subTest(cle=cle):
                corps = MessageTemplate.get_corps(company, cle, 'fr')
                self.assertEqual(corps, self.source[cle]['fr'])
                self.assertTrue(corps.endswith(stop),
                                f'{cle} ne finit pas par la ligne STOP')
                self.assertFalse(re.search(r'\d', corps), cle)
                for morceau in ('{conseiller}', '{marque}',
                                'votre demande de {mois_dossier} sur '
                                '[plateforme]', ' ? '):
                    self.assertIn(morceau, corps)
                self.assertEqual(
                    MessageTemplate.get_corps(company, cle, 'darija'), corps)
                self.assertNotIn(cle, MESSAGE_TEMPLATE_DEFAULTS_DARIJA)
        self.assertIn(
            "toujours à la recherche d'une solution solaire pour votre "
            "maison à {ville} ?",
            MessageTemplate.get_corps(company, 'reactivation_k6_p2', 'fr'))


class RelancePiecesComposeeDeValeurJ1Tests(SimpleTestCase):
    """16/11/2026 — `relance_pieces` n'invente aucun mot : c'est la variante
    B2B de `valeur_j1`, moins exactement deux phrases (FR et darija), plus la
    ligne STOP posée par le mécanisme commun."""

    def test_fr_est_valeur_j1_b2b_moins_deux_phrases(self):
        b2b = MESSAGE_TEMPLATE_VARIANTES_SEGMENT['industriel']['valeur_j1']
        reste = b2b.replace("{prenom}, je n'ai pas réussi à vous joindre. ",
                            '{prenom}, {conseiller} de {marque}. ')
        self.assertNotEqual(reste, b2b)
        reste = reste.replace(
            ' Quel moment vous arrange pour un appel de cinq minutes ?', '')
        self.assertEqual(MESSAGE_TEMPLATE_DEFAULTS['relance_pieces'], reste)
        self.assertNotIn('joindre', reste)
        self.assertNotIn('appel', reste)

    def test_darija_est_valeur_j1_b2b_moins_deux_phrases(self):
        b2b = MESSAGE_TEMPLATE_VARIANTES_SEGMENT_DARIJA[
            'industriel']['valeur_j1']
        reste = b2b.replace('حاولت نعيط ليكم ولكن ما لقيتكمش. ',
                            '{conseiller} من {marque}. ')
        self.assertNotEqual(reste, b2b)
        reste = reste.replace(
            ' شمن وقت يناسبكم باش نعيط ليكم خمس دقايق؟', '')
        self.assertEqual(
            MESSAGE_TEMPLATE_DEFAULTS_DARIJA['relance_pieces'], reste)


#: La salutation standard (FR / darija) : « Bonjour {civilite} {prenom}, … ».
SALUTATION_FR = 'Bonjour {civilite} {prenom}, {conseiller} de {marque}.'
SALUTATION_DARIJA = 'السلام عليكم {civilite} {prenom}، {conseiller} من {marque}.'
STOP_FR = " Répondez STOP et je n'insiste plus."
STOP_DARIJA = ' جاوبو STOP وما نلحوش عليكم.'


class TextesCorrigesDu1711Tests(SimpleTestCase):
    """17/11/2026 (fondateur) — corrections de textes de la cadence de suivi :
    des SUPPRESSIONS et des RECOMBINAISONS de phrases déjà validées, jamais un
    mot nouveau. Chaque texte est comparé à ses sources, phrase pour phrase."""

    def test_suppressions_seules_sur_les_trois_textes_existants(self):
        fr, da = MESSAGE_TEMPLATE_DEFAULTS, MESSAGE_TEMPLATE_DEFAULTS_DARIJA
        self.assertEqual(
            fr['je_classe_j7'],
            SALUTATION_FR + ' Sans nouvelle de votre part, je mets votre '
            'demande de côté. Un simple « plus tard » me suffit pour la '
            'garder ouverte.' + STOP_FR)
        self.assertNotIn('dans une semaine', fr['je_classe_j7'])
        self.assertNotIn('من هنا لأسبوع', da['je_classe_j7'])
        self.assertIn('على جنب. كلمة «من بعد»', da['je_classe_j7'])
        self.assertEqual(
            fr['appel_relance'],
            SALUTATION_FR + ' Je reviens vers vous pour votre demande '
            'solaire — vous avez deux minutes maintenant ?')
        self.assertNotIn("d'hier", fr['appel_relance'])
        self.assertNotIn('ديال البارح', da['appel_relance'])
        self.assertIn('الطلب ديالكم — عندكم', da['appel_relance'])

    def test_repondeur_passe_au_passe_compose_et_sa_darija_est_retiree(self):
        self.assertIn('Je vous ai envoyé un message WhatsApp, répondez-y '
                      'quand vous voulez.',
                      MESSAGE_TEMPLATE_DEFAULTS['repondeur'])
        self.assertNotIn('Je vous envoie un message',
                         MESSAGE_TEMPLATE_DEFAULTS['repondeur'])
        # La darija disait « je vais vous envoyer » : retirée, le français sert.
        self.assertNotIn('repondeur', MESSAGE_TEMPLATE_DEFAULTS_DARIJA)
        self.assertIn('repondeur', CLES_FR_SEULEMENT)

    def test_garanties_et_dernier_message_gagnent_la_salutation_standard(self):
        fr, da = MESSAGE_TEMPLATE_DEFAULTS, MESSAGE_TEMPLATE_DEFAULTS_DARIJA
        email = MESSAGE_TEMPLATE_FORMES_EMAIL['j6_garanties']['corps']
        phrase_email = email.split(', ', 1)[1].split(' Le détail')[0]
        self.assertEqual(
            fr['j6_garanties'],
            SALUTATION_FR + ' ' + phrase_email[0].upper() + phrase_email[1:]
            + ' Le détail par équipement est dans votre proposition : '
            '{lien}.' + STOP_FR)
        self.assertEqual(
            fr['j13_dernier'],
            SALUTATION_FR + " Je ne veux pas insister : dites-moi si le "
            "projet est toujours d'actualité, et si non, je vous laisse "
            'tranquille.' + STOP_FR)
        for cle in ('j6_garanties', 'j13_dernier'):
            with self.subTest(cle=cle):
                self.assertTrue(da[cle].startswith(SALUTATION_DARIJA + ' '))
        # Le texte darija d'origine suit la salutation, mot pour mot.
        self.assertIn(
            'هاد الضمانات كتعطيهم الشركات المصنعة: كيبقاو صالحين ف كل '
            'الأحوال. التفاصيل ديال كل معدة كاينة ف العرض ديالكم: {lien}.',
            da['j6_garanties'])
        self.assertIn(
            'ما بغيتش نلح عليكم: قولوا ليا واش المشروع مازال كيهمكم، وإلا '
            'لا، نخليكم ف حالكم.', da['j13_dernier'])

    def test_les_deux_appels_apres_devis_sont_des_recombinaisons(self):
        fr, da = MESSAGE_TEMPLATE_DEFAULTS, MESSAGE_TEMPLATE_DEFAULTS_DARIJA
        validite = fr['j9_validite'].replace(STOP_FR, '')
        j13 = fr['j13_dernier'].replace(SALUTATION_FR + ' ', '').replace(
            STOP_FR, '')
        self.assertEqual(
            fr['appel_validite'],
            SALUTATION_FR + ' ' + validite + ' Où en est votre réflexion ?')
        self.assertIn('où en est votre réflexion ?', fr['appel_suivi_j11'])
        self.assertEqual(
            fr['appel_dernier_suivi'],
            SALUTATION_FR + ' ' + j13 + " Si le projet reprend, je vous "
            "envoie l'estimation à jour.")
        self.assertIn("je vous envoie l'estimation à jour",
                      fr['reveil_a2'])
        # darija : mêmes recombinaisons des clés sources.
        validite_da = da['j9_validite'].replace(STOP_DARIJA, '')
        self.assertEqual(
            da['appel_validite'],
            SALUTATION_DARIJA + ' ' + validite_da + ' فين وصلتو ف التفكير؟')
        self.assertIn('فين وصلتو ف التفكير؟', da['appel_suivi_j11'])
        j13_da = da['j13_dernier'].replace(
            SALUTATION_DARIJA + ' ', '').replace(STOP_DARIJA, '')
        self.assertEqual(
            da['appel_dernier_suivi'],
            SALUTATION_DARIJA + ' ' + j13_da
            + ' إلا رجع المشروع كيهمكم، غادي نصيفط ليكم التقدير الجديد.')
        self.assertIn('إلا رجع المشروع كيهمكم', da['reveil_a2'])
        self.assertIn('غادي نصيفط ليكم التقدير الجديد', da['reveil_a2'])

    def test_les_deux_appels_de_reveil_sont_faits_des_phrases_des_reveils(self):
        fr = MESSAGE_TEMPLATE_DEFAULTS
        devis = fr['appel_reveil_devis']
        a1 = fr['reveil_a1']
        for morceau in (
                'vous aviez reçu un devis solaire chez nous.',
                "on peut maintenant vous montrer vos panneaux posés sur "
                "votre toit, en 3d, avec l'estimation à jour de vos économies",
                "c'est gratuit, sans engagement"):
            with self.subTest(morceau=morceau):
                self.assertIn(morceau, devis.lower())
                self.assertIn(morceau, a1.lower())
        self.assertTrue(devis.endswith(
            "Votre projet est-il toujours d'actualité ?"))
        self.assertIn("Votre projet est-il toujours d'actualité ?",
                      fr['reveil_b'])
        # 17/11/2026 — le lead du formulaire a demandé à être appelé : plus de
        # « c'est un appel commercial » sur le script de base.
        self.assertNotIn("appel commercial", fr['appel_ouverture'])
        sans = fr['appel_reveil_sans_devis']
        self.assertEqual(
            sans,
            'Bonjour {civilite} {prenom}, {conseiller} de {marque} '
            "— c'est un appel commercial. Il y a un mois, vous vous "
            "renseigniez sur le solaire. Votre projet est-il toujours "
            "d'actualité ?")
        self.assertIn('Il y a un mois, vous vous renseigniez sur le solaire.',
                      fr['reveil_a2'])
        for cle in ('appel_reveil_devis', 'appel_reveil_sans_devis'):
            for texte in (fr[cle], MESSAGE_TEMPLATE_DEFAULTS_DARIJA[cle]):
                with self.subTest(cle=cle):
                    self.assertNotIn('STOP', texte)
                    self.assertNotIn(' ici', texte)

    def test_les_variantes_de_segment_n_utilisent_que_les_phrases_du_segment(self):
        agri = MESSAGE_TEMPLATE_VARIANTES_SEGMENT['agricole']
        b2b = MESSAGE_TEMPLATE_VARIANTES_SEGMENT['industriel']
        question = "Votre projet est-il toujours d'actualité ?"
        mention = "— c'est un appel commercial."
        for table in (agri, b2b):
            self.assertTrue(table['appel_reveil_devis'].endswith(question))
            self.assertIn(mention, table['appel_reveil_devis'])
        # Chaque phrase de la variante vient de la variante `reveil_a1` du segment.
        for table in (agri, b2b):
            a1 = table['reveil_a1']
            for phrase in table['appel_reveil_devis'].split('. ')[1:-1]:
                with self.subTest(phrase=phrase):
                    self.assertIn(phrase.rstrip('.'), a1)
        self.assertIn('il y a un mois, vous vous renseigniez sur le pompage '
                      'solaire.',
                      agri['appel_reveil_sans_devis'].lower())
        self.assertIn('Il y a un mois, vous vous renseigniez sur le pompage '
                      'solaire.', agri['reveil_a2'])
        self.assertNotIn('appel_reveil_sans_devis', b2b)
        # `appel_dernier_suivi` : seul le mot de la fin change, comme dans `reveil_a2`.
        base = MESSAGE_TEMPLATE_DEFAULTS['appel_dernier_suivi']
        self.assertEqual(
            agri['appel_dernier_suivi'],
            base.replace("l'estimation à jour", 'le chiffrage à jour'))
        self.assertEqual(
            b2b['appel_dernier_suivi'],
            base.replace("l'estimation à jour", "l'étude à jour"))
        self.assertIn('le chiffrage à jour', agri['reveil_a2'])
        self.assertIn("l'étude à jour", b2b['reveil_a1'])
        # Darija : le texte de base disait « السطح » et « 3D » — chaque segment a le sien.
        da_agri = MESSAGE_TEMPLATE_VARIANTES_SEGMENT_DARIJA['agricole']
        da_b2b = MESSAGE_TEMPLATE_VARIANTES_SEGMENT_DARIJA['industriel']
        for cle in ('appel_reveil_devis', 'appel_reveil_sans_devis'):
            self.assertIn(cle, da_agri)
        self.assertIn('appel_reveil_devis', da_b2b)
        self.assertNotIn('السطح', da_agri['appel_reveil_devis'])
        self.assertNotIn('السطح', da_b2b['appel_reveil_devis'])

    def test_etapes_sans_texte_message_creneau_et_deux_appels(self):
        fr, da = MESSAGE_TEMPLATE_DEFAULTS, MESSAGE_TEMPLATE_DEFAULTS_DARIJA
        self.assertEqual(
            fr['message_creneau'],
            SALUTATION_FR + " Je n'ai pas réussi à vous joindre. Quel moment "
            "vous arrange pour un appel de cinq minutes ?" + STOP_FR)
        valeur = fr['valeur_j1']
        self.assertIn("Je n'ai pas réussi à vous joindre.".lower(),
                      valeur.lower())
        self.assertIn('Quel moment vous arrange pour un appel de cinq '
                      'minutes ?', valeur)
        self.assertTrue(da['message_creneau'].endswith(
            'شمن وقت يناسبكم باش نعيط ليكم خمس دقايق؟' + STOP_DARIJA))
        self.assertEqual(
            fr['appel_rappel_convenu'],
            SALUTATION_FR + ' Je vous rappelle comme convenu — vous avez '
            'deux minutes maintenant ?')
        self.assertEqual(
            fr['appel_planifier_visite'],
            SALUTATION_FR + ' Je vous appelle pour fixer la date de la visite '
            'technique.')
        for cle in CLES_FR_SEULEMENT:
            with self.subTest(cle=cle):
                self.assertNotIn(cle, da)
                self.assertNotIn('STOP', fr[cle])

    def test_les_douze_cles_sont_au_catalogue_et_au_choix_du_modele(self):
        nouvelles = (
            'appel_ouverture_reference', 'appel_ouverture_telephone',
            'appel_ouverture_whatsapp_entrant', 'appel_ouverture_ancien_dossier',
            'appel_ouverture_deuxieme_affaire', 'appel_validite',
            'appel_dernier_suivi', 'appel_reveil_devis',
            'appel_reveil_sans_devis', 'message_creneau',
            'appel_rappel_convenu', 'appel_planifier_visite')
        choix = {c for c, _ in MessageTemplate.Cle.choices}
        for cle in nouvelles:
            with self.subTest(cle=cle):
                self.assertIn(cle, CLES_RELANCE)
                self.assertIn(cle, choix)
                self.assertLessEqual(len(cle), 40)  # max_length du champ


class LAncreDuRepliDarijaTests(SimpleTestCase):
    """`CLE_SANS_DARIJA_VALIDEE` doit RESTER une clé sans darija validée.

    Sans cette garde, le jour où cette clé recevrait sa traduction, les trois
    tests de repli passeraient au vert en ne prouvant plus rien — exactement
    ce qui est arrivé à `j1_pdf` quand CAD62 a comblé le catalogue."""

    def test_lancre_na_pas_de_defaut_darija(self):
        self.assertNotIn(
            CLE_SANS_DARIJA_VALIDEE, MESSAGE_TEMPLATE_DEFAULTS_DARIJA)

    def test_lancre_a_bien_un_defaut_fr(self):
        self.assertTrue(
            (MESSAGE_TEMPLATE_DEFAULTS.get(CLE_SANS_DARIJA_VALIDEE) or ''
             ).strip())

    def test_lancre_est_hors_cadence_de_relance(self):
        """Une clé de `CLES_RELANCE` ne peut PAS servir d'ancre : la doctrine
        CAD62 garantit qu'elles ont TOUTES leur darija."""
        self.assertNotIn(CLE_SANS_DARIJA_VALIDEE, CLES_RELANCE)
        # CADV107 — exception : la darija de réactivation (CADM1) ; 17/11/2026 —
        # les deux appels FR seulement (`CLES_FR_SEULEMENT`).
        for cle in (set(CLES_RELANCE) - set(CLES_REACTIVATION)
                    - set(CLES_FR_SEULEMENT)):
            with self.subTest(cle=cle):
                self.assertIn(cle, MESSAGE_TEMPLATE_DEFAULTS_DARIJA)

    def test_lancre_est_un_choix_du_modele(self):
        """L'écran Paramètres → Messages la liste : sans cela, le test d'API
        chercherait une ligne absente de la réponse."""
        self.assertIn(CLE_SANS_DARIJA_VALIDEE,
                      {c for c, _ in MessageTemplate.Cle.choices})


class ClesEtDefautsTests(TestCase):
    def test_chaque_cle_de_relance_est_un_choix_du_modele(self):
        choix = {c for c, _ in MessageTemplate.Cle.choices}
        for cle in CLES_RELANCE:
            self.assertIn(cle, choix)

    def test_chaque_cle_a_un_defaut_non_vide(self):
        for cle in CLES_RELANCE:
            with self.subTest(cle=cle):
                self.assertTrue(
                    (MESSAGE_TEMPLATE_DEFAULTS.get(cle) or '').strip())

    def test_les_cles_sans_texte_valide_ne_sont_PAS_ajoutees(self):
        """`visite_veille`/`visite_matin`/`apres_visite` : aucun texte validé
        n'existe dans le Guide — on n'invente pas un message client."""
        choix = {c for c, _ in MessageTemplate.Cle.choices}
        for cle in ('visite_veille', 'visite_matin', 'apres_visite'):
            self.assertNotIn(cle, choix)

    def test_les_cles_historiques_sont_intactes(self):
        """Additif : aucun message existant n'est retiré ni réécrit."""
        for cle in ('devis_unique', 'facture', 'relance', 'rappel_rdv'):
            self.assertIn(cle, MESSAGE_TEMPLATE_DEFAULTS)
        self.assertIn('{reference}', MESSAGE_TEMPLATE_DEFAULTS['facture'])


class ReglePasDePrenomCodeEnDurTests(TestCase):
    """Règle fondateur du 08/09/2026 : aucun prénom de personne (Meryem, Reda)
    n'est codé en dur dans un texte qui atteint le client — l'expéditeur est
    désormais `{conseiller}`, résolu côté serveur depuis le RESPONSABLE du
    lead. On teste les TEXTES (les valeurs), jamais les clés : les clés
    `annonce_appel_reda`/`offre_reda` contiennent la sous-chaîne « reda » par
    construction (identifiants internes, jamais renommés)."""

    INTERDITS = ('Meryem', 'مريم', 'Reda', 'رضا')

    def test_aucun_defaut_fr_ne_code_un_prenom_en_dur(self):
        for cle, texte in MESSAGE_TEMPLATE_DEFAULTS.items():
            with self.subTest(cle=cle):
                for mot in self.INTERDITS:
                    self.assertNotIn(
                        mot, texte,
                        f'{cle} (FR) contient « {mot} » en dur — utiliser '
                        '{conseiller} ou « le fondateur ».')

    def test_aucun_defaut_darija_ne_code_un_prenom_en_dur(self):
        for cle, texte in MESSAGE_TEMPLATE_DEFAULTS_DARIJA.items():
            with self.subTest(cle=cle):
                for mot in self.INTERDITS:
                    self.assertNotIn(
                        mot, texte,
                        f'{cle} (darija) contient « {mot} » en dur — '
                        'utiliser {conseiller} ou « le fondateur ».')


class PlaceholdersTests(TestCase):
    def test_aucun_token_hors_de_la_liste_autorisee(self):
        autorises = set(PLACEHOLDERS_RELANCE)
        for source in (MESSAGE_TEMPLATE_DEFAULTS_DARIJA,
                       {c: MESSAGE_TEMPLATE_DEFAULTS[c] for c in CLES_RELANCE}):
            for cle, texte in source.items():
                inconnus = [t for t in _TOKEN_RE.findall(texte)
                            if t not in autorises]
                self.assertEqual(
                    inconnus, [],
                    f'{cle} : placeholder(s) non autorisé(s) {inconnus} — '
                    'ils s\'afficheraient tels quels chez le client.')

    def test_aucun_chiffre_nest_un_placeholder(self):
        """Prix, kWc, économies restent dans le devis et la proposition."""
        interdits = {'{prix}', '{montant}', '{kwc}', '{economie}',
                     '{economies}', '{total}', '{total_ttc}', '{puissance}'}
        self.assertEqual(interdits & set(PLACEHOLDERS_RELANCE), set())


class GetCorpsTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='MRY12', slug='mry12')

    def test_sans_ligne_le_defaut_fr_sort(self):
        self.assertEqual(
            MessageTemplate.get_corps(self.company, 'identite'),
            MESSAGE_TEMPLATE_DEFAULTS['identite'])

    def test_darija_vide_retombe_sur_le_fr(self):
        """Ancre : `rappel_rdv` (XFSM6), une clé HORS cadence de relance.

        Elle était `j1_pdf` jusqu'à CAD62 ; depuis, la doctrine est « darija
        COMPLÈTE » — toute clé de `CLES_RELANCE` porte un défaut darija
        validé, qui prime légitimement sur le FR maison quand la société n'a
        pas écrit SA darija. Le repli « darija vide → FR » ne s'observe donc
        plus que sur une clé sans darija validée, et `rappel_rdv` en est
        une (cf. `CLE_SANS_DARIJA_VALIDEE`, dérivée plus haut).
        """
        MessageTemplate.objects.create(
            company=self.company, cle=CLE_SANS_DARIJA_VALIDEE,
            corps_fr='Texte maison', corps_darija='')
        self.assertEqual(
            MessageTemplate.get_corps(
                self.company, CLE_SANS_DARIJA_VALIDEE, 'darija'),
            'Texte maison')

    def test_darija_renseignee_prime(self):
        MessageTemplate.objects.create(
            company=self.company, cle='identite',
            corps_fr='FR maison', corps_darija='DARIJA maison')
        self.assertEqual(
            MessageTemplate.get_corps(self.company, 'identite', 'darija'),
            'DARIJA maison')

    def test_isolation_entre_societes(self):
        autre = Company.objects.create(nom='MRY12b', slug='mry12b')
        MessageTemplate.objects.create(
            company=autre, cle='identite', corps_fr='Chez le voisin')
        self.assertEqual(
            MessageTemplate.get_corps(self.company, 'identite'),
            MESSAGE_TEMPLATE_DEFAULTS['identite'])

    def test_darija_defaut_valide_sort_sans_aucune_ligne(self):
        """Défaut MAJEUR (données mortes) : sans ligne enregistrée, le défaut
        Darija validé doit sortir — pas le défaut FR."""
        self.assertEqual(
            MessageTemplate.get_corps(self.company, 'identite', 'darija'),
            MESSAGE_TEMPLATE_DEFAULTS_DARIJA['identite'])

    def test_darija_sans_defaut_valide_et_sans_ligne_retombe_sur_le_fr(self):
        """`rappel_rdv` n'a pas de défaut Darija validé : sans ligne, le
        repli est le défaut FR — jamais une traduction inventée."""
        self.assertNotIn(
            CLE_SANS_DARIJA_VALIDEE, MESSAGE_TEMPLATE_DEFAULTS_DARIJA)
        self.assertEqual(
            MessageTemplate.get_corps(
                self.company, CLE_SANS_DARIJA_VALIDEE, 'darija'),
            MESSAGE_TEMPLATE_DEFAULTS[CLE_SANS_DARIJA_VALIDEE])


class MessagesApiTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='MRY12api', slug='mry12api')
        self.admin = User.objects.create_user(
            username='mry12-admin', password='pw', role_legacy='admin',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.admin)}')

    def test_toutes_les_nouvelles_cles_sortent_avec_leur_defaut(self):
        resp = self.api.get(MESSAGES_URL)
        self.assertEqual(resp.status_code, 200)
        lignes = {r['cle']: r for r in resp.data}
        for cle in CLES_RELANCE:
            with self.subTest(cle=cle):
                self.assertIn(cle, lignes)
                self.assertEqual(lignes[cle]['default_fr'],
                                 MESSAGE_TEMPLATE_DEFAULTS[cle])

    def test_default_darija_expose_pour_identite(self):
        """Défaut MAJEUR (données mortes) : l'écran Paramètres → Messages
        doit recevoir le défaut Darija validé, comme il reçoit `default_fr`."""
        resp = self.api.get(MESSAGES_URL)
        self.assertEqual(resp.status_code, 200)
        lignes = {r['cle']: r for r in resp.data}
        self.assertEqual(lignes['identite']['default_darija'],
                         MESSAGE_TEMPLATE_DEFAULTS_DARIJA['identite'])
        # Une clé sans défaut Darija validé n'en invente pas un. Depuis
        # CAD62 (darija COMPLÈTE), plus aucune clé de `CLES_RELANCE` n'est
        # dans ce cas : l'ancre est `rappel_rdv` (XFSM6), hors cadence.
        self.assertEqual(
            lignes[CLE_SANS_DARIJA_VALIDEE]['default_darija'], '')

    def test_une_cle_de_relance_est_enregistrable_avec_ses_placeholders(self):
        """Sans entrée dans `_MESSAGE_PLACEHOLDERS`, la sauvegarde aurait été
        refusée : une clé absente y prend un ensemble autorisé VIDE."""
        resp = self.api.put(MESSAGES_URL, {
            'cle': 'j9_validite',
            'corps_fr': 'Votre proposition {reference} est valable jusqu\'au '
                        '{date_validite} — {lien}',
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(
            MessageTemplate.objects.filter(
                company=self.company, cle='j9_validite').count(), 1)

    def test_un_placeholder_inconnu_reste_refuse(self):
        resp = self.api.put(MESSAGES_URL, {
            'cle': 'j9_validite', 'corps_fr': 'Prix : {prix_total}',
        }, format='json')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('prix_total', json.dumps(resp.data, ensure_ascii=False))


class LignesStockeesAuTexteDAvantTests(TestCase):
    """17/11/2026 — 0147 : une ligne qui porte EXACTEMENT l'ancien défaut reçoit
    le nouveau ; un texte retouché par la société n'est jamais touché."""

    class _Registre:
        @staticmethod
        def get_model(app_label, model_name):
            assert (app_label, model_name) == ('parametres', 'MessageTemplate')
            return MessageTemplate

    ANCIENNE_CONFIRMATION = (
        "Bonjour, on confirme la visite technique prévue {date_visite} chez "
        "vous. Le technicien vérifie le toit, la charpente et le tableau "
        "électrique — prévoyez l'accès au compteur. Votre présence est "
        "importante : c'est l'occasion de répondre à toutes vos questions sur "
        "place. En cas d'empêchement, répondez-moi ici et on recale le "
        "passage. — {conseiller} Répondez STOP et je n'insiste plus.")

    def _module(self):
        from importlib import import_module
        return import_module('apps.parametres.migrations.0147_textes_lignes_1711')

    def test_les_anciens_defauts_sont_remplaces_les_textes_maison_non(self):
        brut = Company.objects.create(nom='L1711a', slug='l1711-brut')
        maison = Company.objects.create(nom='L1711b', slug='l1711-maison')
        ancien_j4 = MESSAGE_TEMPLATE_DEFAULTS['j4_preuve'].replace(
            'kWc. Petite', 'kWc. Le suivi de production est en temps réel, '
            'je peux vous montrer. Petite')
        ancien_ouverture = MESSAGE_TEMPLATE_DEFAULTS['appel_ouverture'].replace(
            '{marque}. Vous venez',
            "{marque} — c'est un appel commercial. Vous venez")
        MessageTemplate.objects.create(
            company=brut, cle='visite_confirmation',
            corps_fr=self.ANCIENNE_CONFIRMATION)
        MessageTemplate.objects.create(
            company=brut, cle='j4_preuve', corps_fr=ancien_j4)
        MessageTemplate.objects.create(
            company=brut, cle='appel_ouverture', corps_fr=ancien_ouverture)
        MessageTemplate.objects.create(
            company=brut, cle='repondeur', corps_fr='',
            corps_darija="السلام عليكم {civilite} {prenom}، {conseiller} من "
            "{marque}. كنعيط ليكم بخصوص الطلب ديالكم على الطاقة الشمسية. غادي "
            "نصيفط ليكم رسالة على الواتساب، جاوبو فوقاش ما بغيتو. نهاركم "
            "مبروك.")
        MessageTemplate.objects.create(
            company=maison, cle='visite_confirmation',
            corps_fr=self.ANCIENNE_CONFIRMATION + ' Merci !')
        MessageTemplate.objects.create(
            company=maison, cle='appel_ouverture', corps_fr=ancien_ouverture
            + ' À bientôt.')
        module = self._module()
        module.corriger(self._Registre, None)
        lu = {(m.company_id, m.cle): m for m in MessageTemplate.objects.all()}
        self.assertEqual(
            lu[(brut.pk, 'visite_confirmation')].corps_fr,
            MESSAGE_TEMPLATE_DEFAULTS['visite_confirmation'])
        self.assertEqual(lu[(brut.pk, 'j4_preuve')].corps_fr,
                         MESSAGE_TEMPLATE_DEFAULTS['j4_preuve'])
        self.assertEqual(lu[(brut.pk, 'appel_ouverture')].corps_fr,
                         MESSAGE_TEMPLATE_DEFAULTS['appel_ouverture'])
        self.assertEqual(lu[(brut.pk, 'repondeur')].corps_darija, '')
        self.assertEqual(
            lu[(maison.pk, 'visite_confirmation')].corps_fr,
            self.ANCIENNE_CONFIRMATION + ' Merci !')
        self.assertTrue(lu[(maison.pk, 'appel_ouverture')].corps_fr.endswith(
            ' À bientôt.'))
        # Idempotence : la 2e application ne change plus rien.
        module.corriger(self._Registre, None)
        self.assertEqual(
            lu[(brut.pk, 'j4_preuve')].corps_fr,
            MessageTemplate.objects.get(
                company=brut, cle='j4_preuve').corps_fr)


#: CADV139 — les quatre textes de l'après-devis qui proposent la visite.
CLES_VISITE = ('j1_pdf', 'appel_suivi_j2', 'appel_suivi_j7', 'appel_suivi_j11')


class TextesProposentLaVisiteTests(SimpleTestCase):
    """CADV139 — J1, J2, J7 et J14 proposent la visite technique gratuite."""

    def test_fr_et_darija_proposent_la_visite_gratuite(self):
        for cle in CLES_VISITE:
            with self.subTest(cle=cle):
                fr = MESSAGE_TEMPLATE_DEFAULTS[cle]
                da = MESSAGE_TEMPLATE_DEFAULTS_DARIJA[cle]
                self.assertIn('visite technique gratuite, sans engagement', fr)
                self.assertIn('زيارة تقنية بلا فلوس', da)
                self.assertIn('{conseiller}' if cle != 'j1_pdf' else '{prenom}',
                              fr)

    def test_j1_pdf_porte_le_lien_et_garde_la_phrase_stop(self):
        fr = MESSAGE_TEMPLATE_DEFAULTS['j1_pdf']
        da = MESSAGE_TEMPLATE_DEFAULTS_DARIJA['j1_pdf']
        self.assertIn('depuis votre devis : {lien}.', fr)
        self.assertIn('من العرض ديالكم: {lien}.', da)
        self.assertTrue(fr.endswith(STOP_FR))
        self.assertTrue(da.endswith(STOP_DARIJA))

    def test_les_appels_ne_promettent_ni_prix_ni_delai_ni_lien(self):
        for cle in CLES_VISITE[1:]:
            with self.subTest(cle=cle):
                self.assertNotIn('{lien}', MESSAGE_TEMPLATE_DEFAULTS[cle])
                self.assertNotIn('STOP', MESSAGE_TEMPLATE_DEFAULTS[cle])
        # J14 garde « plus de temps » À CÔTÉ de la visite, jamais seul.
        self.assertIn("S'il vous faut plus de temps",
                      MESSAGE_TEMPLATE_DEFAULTS['appel_suivi_j11'])


class TextesApresDevisVisiteMigrationTests(TestCase):
    """CADV140 — 0150 : une ligne au texte d'avant reçoit le nouveau, un texte
    retouché non ; réversible ; idempotente."""

    class _Registre:
        @staticmethod
        def get_model(app_label, model_name):
            assert (app_label, model_name) == ('parametres', 'MessageTemplate')
            return MessageTemplate

    def _module(self):
        from importlib import import_module
        return import_module(
            'apps.parametres.migrations.0150_textes_apres_devis_visite')

    def test_le_nouveau_texte_de_la_migration_est_le_defaut_du_code(self):
        for cle, champ, ancien, nouveau in self._module()._paires():
            with self.subTest(cle=cle, champ=champ):
                table = (MESSAGE_TEMPLATE_DEFAULTS if champ == 'corps_fr'
                         else MESSAGE_TEMPLATE_DEFAULTS_DARIJA)
                # La phrase STOP de j1_pdf est DÉJÀ dans le défaut servi
                # (`_poser_porte_de_sortie`, cf. test_j1_pdf_porte_le_lien…).
                self.assertEqual(nouveau, table[cle])
                self.assertNotEqual(ancien, nouveau)

    def test_a_reecrite_b_intacte_retour_arriere_et_idempotence(self):
        module = self._module()
        anciens = {(c, ch): a for c, ch, a, _ in module._paires()}
        nouveaux = {(c, ch): n for c, ch, _, n in module._paires()}
        a = Company.objects.create(nom='CADV140a', slug='cadv140-a')
        b = Company.objects.create(nom='CADV140b', slug='cadv140-b')
        for cle in CLES_VISITE:
            MessageTemplate.objects.create(
                company=a, cle=cle, corps_fr=anciens[(cle, 'corps_fr')],
                corps_darija=anciens[(cle, 'corps_darija')])
            MessageTemplate.objects.create(
                company=b, cle=cle,
                corps_fr=anciens[(cle, 'corps_fr')] + ' Merci !',
                corps_darija='')

        def lu(societe, cle):
            return MessageTemplate.objects.get(company=societe, cle=cle)

        module.vers_visite(self._Registre, None)
        module.vers_visite(self._Registre, None)  # idempotente
        for cle in CLES_VISITE:
            with self.subTest(cle=cle):
                self.assertEqual(lu(a, cle).corps_fr,
                                 nouveaux[(cle, 'corps_fr')])
                self.assertEqual(lu(a, cle).corps_darija,
                                 nouveaux[(cle, 'corps_darija')])
                self.assertEqual(lu(b, cle).corps_fr,
                                 anciens[(cle, 'corps_fr')] + ' Merci !')
                self.assertEqual(lu(b, cle).corps_darija, '')
        module.vers_ancien(self._Registre, None)
        for cle in CLES_VISITE:
            with self.subTest(cle=cle):
                self.assertEqual(lu(a, cle).corps_fr,
                                 anciens[(cle, 'corps_fr')])
                self.assertEqual(lu(a, cle).corps_darija,
                                 anciens[(cle, 'corps_darija')])
                self.assertEqual(lu(b, cle).corps_fr,
                                 anciens[(cle, 'corps_fr')] + ' Merci !')
