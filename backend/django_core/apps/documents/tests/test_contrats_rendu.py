"""Dossier contractuel — rendu des cinq contenus du contrat d'API et
références de loi des textes par défaut (sans base de données).

- ``html_de`` rend chaque contenu d'exemple (contract_samples/acte_contractuel
  .json), sans accolade restée ni prix d'achat ;
- les corrections d'impression de la revue 1 (docs/contrats/revue-1.md,
  lane R) que le HTML garantit : aucun double échappement (R9), réserves et
  part retenue (R1), CIN sous le nom (R5), insécables (R3), renvoi vers la
  signature (R11) ;
- palier « pdf » : pagination de référence en français ET en arabe (contrat
  ≤ 7 pages, procès-verbaux 2, clôture 3), référence en tête des pages 2 et
  suivantes (R7), dates longues seulement (R6), part retenue imprimée (R1),
  nom à apostrophe (R9), et PDF signé portant le nom du signataire ;
- toute référence de loi que PRODUISENT les fabriques de ``textes.py``
  (« article », « loi n° »), toutes options, figure dans
  docs/contrats/juridique.md § 2 (critère K9).

Run :
    powershell -File scripts/test-backend.ps1 \
        -Modules "apps.documents.tests.test_contrats_rendu"
"""
import copy
import itertools
import json
import re
import unittest
from html import unescape
from pathlib import Path

import fitz
from django.test import TestCase, tag

from apps.documents.contrats import faits_chantier as F
from apps.documents.contrats.rendu import html_de, pdf_de

ECHANTILLON = (Path(__file__).resolve().parents[1] / 'contract_samples'
               / 'acte_contractuel.json')


def juridique():
    """docs/contrats/juridique.md, cherché en remontant depuis ce fichier
    (.../backend/django_core/apps/documents/tests/ → racine du dépôt)."""
    for dossier in Path(__file__).resolve().parents:
        chemin = dossier / 'docs' / 'contrats' / 'juridique.md'
        if chemin.exists():
            return chemin
    raise AssertionError('docs/contrats/juridique.md introuvable')


# Pagination tenue sur les exemples, en français ET en arabe (revue 1) :
# (au moins, au plus) pages.
PAGES = {'contrat_installation': (1, 7), 'pv_livraison': (2, 2),
         'pv_reception': (2, 2), 'cloture_garanties': (3, 3)}
DATE_COURTE = re.compile(r'\b\d{1,2}/\d{1,2}/\d{4}\b')
SIG = ('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAf'
       'FcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==')


def exemples():
    donnees = json.loads(ECHANTILLON.read_text(encoding='utf-8'))
    return [(cle, v['contenu']) for cle, v in donnees.items()
            if (cle == 'exemple' or cle.startswith('exemple_'))
            and isinstance(v, dict) and isinstance(v.get('contenu'), dict)]


def texte_pdf(octets):
    doc = fitz.open(stream=octets, filetype='pdf')
    try:
        return doc.page_count, '\n'.join(p.get_text() for p in doc)
    finally:
        doc.close()


# L'en-tête courant s'imprime dans la marge haute (17 mm = 48 pt).
HAUT_DE_PAGE_PT = 48


def pages_pdf(octets):
    """(texte de la page, texte de son en-tête courant) pour chaque page."""
    doc = fitz.open(stream=octets, filetype='pdf')
    try:
        return [(p.get_text(), ' '.join(
            b[4] for b in p.get_text('blocks') if b[3] <= HAUT_DE_PAGE_PT))
            for p in doc]
    finally:
        doc.close()


def exemples_deux_langues():
    """(clé, langue, contenu) : chaque exemple en français puis en arabe (le
    contenu arabe que construit le test de la traduction)."""
    from apps.documents.tests.test_contrats_arabe import _arabiser
    for cle, contenu in exemples():
        yield cle, 'fr', contenu
        yield cle, 'ar', _arabiser(contenu)


def exemple(type_acte, variante=''):
    for _cle, contenu in exemples():
        if contenu['type'] == type_acte and (
                not variante or contenu.get('variante') == variante):
            return copy.deepcopy(contenu)
    raise AssertionError(f'exemple {type_acte} introuvable')


class RenduHtmlTests(unittest.TestCase):

    def test_cinq_exemples(self):
        liste = exemples()
        self.assertEqual(len(liste), 5)
        for cle, contenu in liste:
            with self.subTest(exemple=cle):
                html = html_de(contenu)
                self.assertIn(contenu['reference'], html)
                self.assertNotIn('{', re.sub(r'<style>.*?</style>', '', html,
                                             flags=re.S))
                self.assertNotIn('prix_achat', html)

    def test_type_inconnu(self):
        with self.assertRaises(ValueError):
            html_de({'type': 'inconnu'})

    def test_logo_des_devis_dans_l_en_tete_sinon_le_nom(self):
        """Décision de Reda (24/11/2026) : le logo des actes est CELUI DES
        DEVIS, partout — la balise que le moteur de devis imprime dans une
        bande d'en-tête bleu nuit (variante sombre, rôle « onepage »), octet
        pour octet ; le fichier téléversé n'est jamais imprimé tel quel, et la
        pastille claire n'existe plus. Sans logo exploitable : le nom."""
        import base64

        from apps.ventes.quote_engine import logo as moteur
        brut = ('data:image/png;base64,'
                + base64.b64encode(moteur.CHEMIN_LOGO.read_bytes()).decode())
        for cle, contenu in exemples():
            with self.subTest(exemple=cle):
                contenu['societe']['logo_uri'] = brut
                html = html_de(contenu)
                attendu = moteur.img_html(
                    moteur.pour_role(moteur.societe_b64(brut, 'sombre'),
                                     'onepage'),
                    'onepage', alt=contenu['societe']['nom'])
                self.assertTrue(attendu)
                self.assertIn(f'<div class="marque">{attendu}</div>', html)
                # Le logo officiel téléversé = l'asset du devis, au même bloc.
                self.assertIn(moteur.taqinor_b64('sombre', 'lockup'), html)
                self.assertNotIn(brut, html)
                self.assertNotIn('class="puce"', html)
                self.assertNotIn('.puce', html)
                self.assertIn("font-family:'DM Sans'", html)
                for inexploitable in ('', 'data:image/svg+xml;base64,PHN2Zz4=',
                                      'data:image/png;base64,iVBORw0KGgo='):
                    contenu['societe']['logo_uri'] = inexploitable
                    html = html_de(contenu)
                    self.assertIn(
                        f'<div class="marque">{contenu["societe"]["nom"]}'
                        '</div>', html)
                    self.assertNotIn('<img', html.split('class="ref"')[0])
        # Même logo dans la traduction arabe (une seule brique d'en-tête).
        for cle, langue, contenu in exemples_deux_langues():
            with self.subTest(exemple=cle, langue=langue):
                contenu['societe']['logo_uri'] = brut
                html = html_de(contenu)
                self.assertIn(moteur.taqinor_b64('sombre', 'lockup'), html)
                self.assertNotIn(brut, html)

    def test_aucun_double_echappement(self):
        """R9 — un nom à apostrophe ne s'imprime jamais « &amp;#x27; »."""
        for cle, langue, contenu in exemples_deux_langues():
            contenu = copy.deepcopy(contenu)
            contenu['societe']['nom'] = contenu['societe']['nom_court'] = (
                "L'Atelier & Fils")
            with self.subTest(exemple=cle, langue=langue):
                html = html_de(contenu)
                self.assertNotIn('&amp;#', html)
                self.assertNotIn('&amp;amp;', html)

    def test_reception_reserves_et_part_retenue(self):
        """R1 — quatre lignes de réserves et la ligne de la part retenue."""
        html = html_de(exemple('pv_reception'))
        self.assertIn('<div class="lignes">' + '<i></i>' * 4 + '</div>', html)
        self.assertIn('class="part-retenue"', html)
        self.assertIn('class="a-remplir"', html)

    def test_cin_sous_le_nom_du_client(self):
        """R5 — la CIN du client particulier, ou la ligne à remplir."""
        contenu = exemple('pv_reception')
        contenu['client']['cin'] = 'BK123456'
        self.assertIn('<div class="ident">CIN\u00a0BK123456</div>',
                      html_de(contenu))
        contenu['client']['cin'] = ''
        self.assertIn('<div class="ident">CIN : ', html_de(contenu))

    @staticmethod
    def _societe(type_acte, **champs):
        contenu = exemple(type_acte)
        contenu['client'].update({
            'type': 'entreprise', 'nom_complet': 'K and L building',
            'cin': '', 'ice': '003456789000021',
            'representant': 'Khalid Lachraf, Gérant', **champs})
        return contenu

    def test_client_societe_ice_partout_personne_a_la_signature(self):
        """Fondateur, 24/11/2026 — pour un client société, « le Client » est
        la raison sociale, son ICE figure sur les actes, et la personne
        (gérant, responsable) n'est nommée qu'au cadre de signature."""
        ice = 'ICE 003456789000021'
        boite = ('<div class="qui">K and L building</div>'
                 f'<div class="ident">{ice}</div>'
                 '<div class="ident">Représentée par Khalid Lachraf, '
                 'Gérant</div>')
        for type_acte, nb_ice in (('contrat_installation', 2),
                                  ('pv_livraison', 1), ('pv_reception', 1)):
            with self.subTest(type_acte):
                html = html_de(self._societe(type_acte))
                self.assertIn(boite, html)
                # Parties du contrat + signature ; signature seule ailleurs.
                self.assertEqual(html.count(ice), nb_ice)
                self.assertEqual(html.count('Khalid Lachraf'), 1)
                self.assertNotIn('CIN : ', html)
        # Les parties du contrat : la société, jamais « représentée par ».
        parties = html_de(self._societe('contrat_installation')).split(
            'class="parties"')[1].split('<h2>')[0]
        self.assertIn('<div class="nom">K and L building</div>', parties)
        self.assertNotIn('Khalid', parties)

    def test_client_societe_sans_ice_ni_signataire_lignes_a_remplir(self):
        html = html_de(self._societe('pv_livraison', ice='', representant=''))
        self.assertIn('<div class="ident">ICE : ……', html)
        self.assertIn('<div class="ident">Représentée par : ……', html)

    def test_client_societe_au_contenu(self):
        """Le contenu d'un client société : sa raison sociale seule (jamais
        « prénom + raison sociale »), le signataire « nom, qualité », et le
        quitus du dernier acte qui le nomme avec son ICE."""
        from types import SimpleNamespace

        from apps.documents.contrats.contenu import (
            _bloc_client, _client_nomme)
        fiche = SimpleNamespace(
            type_client='entreprise', nom='K and L building', prenom='Khalid',
            contact_nom='Khalid Lachraf', contact_fonction='Gérant',
            ice='003456789000021', rc='', if_fiscal='', cin='', email='',
            telephone='', adresse='', adresse_siege='12, bd Exemple')
        bloc = _bloc_client(SimpleNamespace(client=fiche))
        self.assertEqual(bloc['nom_complet'], 'K and L building')
        self.assertEqual(bloc['representant'], 'Khalid Lachraf, Gérant')
        self.assertEqual(bloc['adresse'], '12, bd Exemple')
        self.assertEqual(_client_nomme(bloc),
                         'K and L building (ICE 003456789000021)')
        self.assertEqual(_client_nomme(dict(bloc, ice='')), 'K and L building')
        fiche.type_client, fiche.nom = 'particulier', 'Lachraf'
        particulier = _bloc_client(SimpleNamespace(client=fiche))
        self.assertEqual(particulier['nom_complet'], 'Khalid Lachraf')
        self.assertEqual(particulier['representant'], '')
        self.assertEqual(_client_nomme(particulier), 'Khalid Lachraf')

    def test_insecables_sans_nowrap_dans_les_phrases(self):
        """R3 — « n° 31-08 » et le RIB ne se coupent pas ; le RIB passe à la
        ligne ; aucun span nowrap dans une phrase (WeasyPrint recule alors la
        coupure au premier mot)."""
        from apps.documents.contrats.rendu import composants as c
        sortie = c.texte_libre(
            "Virement à l'ordre de X. RIB : 000 000 0000 00 — Banque.")
        self.assertIn('<br>RIB\u00a0:\u00a0000\u00a0000\u00a00000\u00a000',
                      sortie)
        self.assertIn('loi n°\u00a031-08', c.texte_libre('la loi n° 31-08'))
        self.assertIn('رقم\u00a031.08', c.texte_libre('القانون رقم 31.08'))
        self.assertNotIn('class="nb"', html_de(exemple('contrat_installation')))

    def test_signature_en_fin_sous_la_frise(self):
        """R11 — le renvoi vers la signature suit la frise du contrat."""
        html = html_de(exemple('contrat_installation'))
        self.assertLess(html.index('class="frise"'), html.index('class="renvoi"'))
        self.assertLess(html.index('class="renvoi"'),
                        html.index('class="parties"'))

    def test_cadre_societe_rempli_seul_sur_un_acte_emis(self):
        """Fondateur, 04/12/2026 — « un document qui n'a besoin de rien » :
        sur un acte émis ou signé, le cadre de la société nomme le
        signataire, date l'émission et dit que le document l'engage sans
        signature manuscrite ni cachet. Tout vient du contenu figé (ici sans
        la clé ``brouillon``, comme un acte émis avant ce changement) : rien
        à ré-émettre. Plus de « Signature et cachet », de mention manuscrite
        ni de case de paraphe, en français comme en arabe."""
        from apps.documents.contrats.rendu import composants
        from apps.documents.contrats.rendu.libelles import libelle
        for cle, langue, contenu in exemples_deux_langues():
            with self.subTest(exemple=cle, langue=langue):
                contenu = copy.deepcopy(contenu)
                contenu.pop('brouillon', None)
                contenu['societe']['representant'] = 'Amine EXEMPLE, Gérant'
                html = html_de(contenu)
                cadre = texte_html(html.split('class="signatures"')[1])
                nom = (contenu['societe'].get('nom_court')
                       or contenu['societe']['nom'])
                quand = composants.date_longue(contenu['date_document'],
                                               langue)
                for attendu in ('Amine EXEMPLE, Gérant',
                                libelle('emis_le', langue, date=quand),
                                libelle('emis_sans_cachet', langue, nom=nom)):
                    self.assertIn(texte_html(attendu), cadre)
                corps = html.split('</style>', 1)[1]
                for interdit in ('Signature et cachet', 'mention manuscrite',
                                 'التوقيع والخاتم', 'بعبارة بخط اليد',
                                 'deux exemplaires orig',
                                 libelle('filigrane_projet', langue)):
                    self.assertNotIn(interdit, corps)
                self.assertNotIn('paraphe', html)

    def test_cadre_societe_imprime_la_vraie_date_d_emission(self):
        """ACTR65 — « Émis électroniquement le … » porte le jour de l'émission
        (``emis_le``, figé), « Fait à … le » la date du document ; un contenu
        sans la clé (émis avant) garde la date du document aux deux."""
        from apps.documents.contrats.rendu import composants
        from apps.documents.contrats.rendu.libelles import libelle
        for cle, langue, contenu in exemples_deux_langues():
            contenu = {**contenu, 'brouillon': False,
                       'date_document': '2030-01-01'}
            document, emission = (composants.date_longue(jour, langue)
                                  for jour in ('2030-01-01', '2026-12-05'))
            for pose, attendue, autre in (
                    ({'emis_le': '2026-12-05'}, emission, document),
                    ({}, document, emission)):
                with self.subTest(exemple=cle, langue=langue, pose=pose):
                    bas = html_de({**contenu, **pose}).split(
                        'class="signatures"')[1]
                    fait_a, cadres = bas.split('</p>', 1)
                    self.assertIn(texte_html(document), texte_html(fait_a))
                    cadres = texte_html(cadres)
                    self.assertIn(texte_html(libelle(
                        'emis_le', langue, date=attendue)), cadres)
                    self.assertNotIn(texte_html(libelle(
                        'emis_le', langue, date=autre)), cadres)

    def test_cadre_societe_d_un_brouillon_ne_valide_rien(self):
        """Un brouillon n'est pas émis : son cadre le dit (« PROJET —
        document non émis ») et ne porte ni date d'émission ni engagement."""
        from apps.documents.contrats.rendu.libelles import libelle
        for cle, langue, contenu in exemples_deux_langues():
            with self.subTest(exemple=cle, langue=langue):
                contenu = copy.deepcopy(contenu)
                contenu['brouillon'] = True
                cadre = html_de(contenu).split('class="signatures"')[1]
                self.assertIn('<div class="mention">'
                              + libelle('filigrane_projet', langue), cadre)
                self.assertNotIn('class="sceau"', cadre)
                self.assertNotIn(libelle('emis', langue), cadre)

    def test_cadre_client_formule_imprimee_puis_signature(self):
        """Avant la signature, le cadre du client imprime la formule que sa
        signature vaut et la façon de signer (en ligne ou sur place) : rien à
        écrire à la main. Une fois signé, il porte la date et la preuve, plus
        la formule. Le quitus n'a pas de cadre client."""
        from apps.documents.contrats.rendu.libelles import libelle
        formules = {'contrat_installation': 'mention_contrat',
                    'pv_livraison': 'mention_livraison',
                    'pv_reception': 'mention_reception'}
        for (type_acte, cle), langue in itertools.product(
                formules.items(), ('fr', 'ar')):
            with self.subTest(type_acte, langue=langue):
                contenu = exemple(type_acte)
                contenu['brouillon'] = False
                if langue == 'ar':
                    from apps.documents.tests.test_contrats_arabe import (
                        _arabiser)
                    contenu = _arabiser(contenu)
                mention = (f'<div class="mention">{libelle(cle, langue)} '
                           f'{libelle("comment_signer", langue)}</div>')
                self.assertIn(mention, html_de(contenu))
                contenu['signatures']['client'] = {
                    'image': SIG, 'nom': 'Youssef EL EXEMPLE',
                    'signe_le': '2026-12-04', 'preuve': ' · signé à distance'}
                signe = html_de(contenu)
                self.assertNotIn(mention, signe)
                self.assertEqual(signe.count('class="sceau"'), 2)
        quitus = html_de(exemple('cloture_garanties'))
        self.assertIn('class="sig seule"', quitus)
        self.assertNotIn(libelle('le_client'),
                         quitus.split('class="signatures"')[1])

    def test_livre_le_signe_a_distance_porte_la_date_de_signature(self):
        """ACHT1448 — sans date de livraison saisie, « Livré le » reprend le
        jour de la signature du client ; non signé, il reste à porter."""
        from apps.documents.contrats.rendu.composants import date_longue
        from apps.documents.contrats.rendu.libelles import libelle
        contenu = exemple('pv_livraison')
        contenu['livraison']['date'] = None
        contenu['signatures']['client'] = None
        self.assertIn(libelle('date_a_porter'), html_de(contenu))
        contenu['signatures']['client'] = {
            'image': SIG, 'nom': 'Youssef EL EXEMPLE',
            'signe_le': '2026-12-04', 'preuve': ' · signé à distance'}
        html = html_de(contenu)
        carte = html.split(libelle('livre_le'), 1)[1].split(
            libelle('etape_suivante'), 1)[0]
        self.assertIn(date_longue('2026-12-04'), carte)
        self.assertNotIn(libelle('date_a_porter'), carte)

    def test_acte_signe_en_ligne_sans_ligne_a_remplir(self):
        """ACTR66 — signé à l'écran (image présente), un acte n'imprime plus
        de ligne à remplir au stylo : ni CIN, ni « Représentée par », ni
        « Date à porter ». Non signé, ou signé sur papier (image nulle), les
        lignes restent ; l'ICE à remplir reste dans tous les cas."""
        from apps.documents.contrats.rendu.libelles import libelle
        dates = {'pv_livraison': ('livraison', 'date'),
                 'pv_reception': ('reception', 'date_mise_en_service')}
        # Sans ``signe_le`` : sinon « Livré le » porte le jour de la signature
        # (ACHT1448, test ci-dessus) et la mention ne sort jamais.
        papier = {'image': None, 'nom': 'Youssef EL EXEMPLE', 'preuve': ''}
        for type_acte, langue, entreprise in itertools.product(
                ('contrat_installation', *dates), ('fr', 'ar'),
                (False, True)):
            contenu = (self._societe(type_acte, ice='', representant='')
                       if entreprise else exemple(type_acte))
            contenu['client']['cin'] = ''
            contenu['langue'] = langue
            if type_acte in dates:
                bloc, champ = dates[type_acte]
                contenu[bloc][champ] = None
            manque = libelle('representee_par_a_remplir' if entreprise
                             else 'cin_a_remplir', langue)
            for cas, signature in (('non signé', None), ('papier', papier),
                                   ('en ligne', dict(papier, image=SIG))):
                with self.subTest(type_acte, langue=langue, cas=cas,
                                  entreprise=entreprise):
                    contenu['signatures']['client'] = signature
                    texte = texte_html(html_de(contenu))
                    en_ligne = cas == 'en ligne'
                    self.assertEqual(manque in texte, not en_ligne)
                    self.assertEqual(
                        libelle('ice_a_remplir', langue) in texte, entreprise)
                    if en_ligne and not entreprise:
                        self.assertNotIn('……', texte)
                    if type_acte in dates:
                        self.assertEqual(
                            libelle('date_a_porter', langue) in texte,
                            not en_ligne)
                        self.assertEqual(
                            libelle('non_renseignee', langue) in texte,
                            en_ligne)


@tag('pdf')
class ReservesDuPvDeReceptionHtmlTests(unittest.TestCase):
    """Tour 3 — réserves ouvertes portées à l'acte : imprimées, et la case
    « avec réserves » cochée d'office ; sans réserve, aucune case cochée tant
    que la réception n'est pas prononcée, puis « sans réserve »."""

    def _cases(self, contenu):
        html = html_de(contenu)
        debut = html.index('Je prononce la réception sans réserve')
        fin = html.index('Je prononce la réception avec les réserves')
        sans = html[:debut].rsplit('<div class="case', 1)[1]
        avec = html[debut:fin].rsplit('<div class="case', 1)[1]
        return html, sans.startswith(' oui'), avec.startswith(' oui')

    def test_reserves_ouvertes_imprimees_et_case_avec_reserves_cochee(self):
        contenu = exemple('pv_reception')
        contenu['reception']['prononcee'] = False
        contenu['reception']['avec_reserves'] = True
        contenu['reserves'] = ['Goulotte à refixer (signalée le 23/12/2026)',
                               'Étiquette manquante (signalée le 24/12/2026)']
        html, sans, avec = self._cases(contenu)
        self.assertIn('Goulotte à refixer (signalée le 23/12/2026)', html)
        self.assertIn('Étiquette manquante (signalée le 24/12/2026)', html)
        self.assertEqual((sans, avec), (False, True))

    def test_delai_de_levee_imprime_ou_a_convenir_jamais_vide(self):
        """Contre-vérification du tour 3 (4) — des réserves sont portées : le
        délai connu est imprimé, sinon « un délai à convenir »."""
        contenu = exemple('pv_reception')
        contenu['reserves'] = ['Goulotte à refixer (signalée le 23/12/2026)']
        contenu['reception']['delai_levee_reserves'] = ''
        self.assertIn('délai de levée à convenir', html_de(contenu))
        contenu['reception']['reserves_datees'] = True  # échéance sur chaque ligne
        self.assertNotIn('à convenir', html_de(contenu))
        contenu['reception']['reserves_datees'] = False
        contenu['reception']['delai_levee_reserves'] = '15 jours'
        html = html_de(contenu)
        self.assertIn('à lever sous 15 jours', html)
        self.assertNotIn('à convenir', html)
        contenu['reserves'] = []
        contenu['reception']['delai_levee_reserves'] = ''
        self.assertNotIn('à convenir', html_de(contenu))

    def test_frise_et_encadre_lisent_le_meme_du(self):
        """Contre-vérification du tour 3 (1), chantier 75 — une part du prix
        soldée SANS paiement (avoir, retenue) : la frise laissait 48 600 +
        8 100 à payer à côté d'un solde de 24 300. La somme des restes des
        tranches = le reste à régler, pour la réception ET la livraison."""
        from decimal import Decimal as D

        from apps.documents.contrats import types as T
        from apps.documents.contrats.contenu import situation
        from apps.documents.contrats.rendu import composants as c
        tranches = [
            {'cle': 'a', 'key': 'acompte', 'libelle': 'Acompte', 'montant': D('24300'),
             'cible': D('24300'), 'pourcentage': D('30')},
            {'cle': 'b', 'key': 'materiel', 'libelle': 'Matériel', 'montant': D('48600'),
             'cible': D('72900'), 'pourcentage': D('60')},
            {'cle': 'c', 'key': 'solde', 'libelle': 'Solde', 'montant': D('8100'),
             'cible': D('81000'), 'pourcentage': D('10')}]
        vente = {'prix_ttc': D('81000'), 'paye': D('24300'), 'reste': D('24300'),
                 'tranches': tranches, 'paiements': []}

        def lire(type_acte, variante=''):
            etats, paiement = situation(type_acte, variante, vente)
            a_regler = sum(e['reste'] for e in etats if e['statut'] == 'exigible')
            # L'encadré = la somme des tranches « à régler » de la frise.
            self.assertEqual(a_regler, D(paiement['exigible_maintenant']))
            self.assertEqual(sum(e['reste'] for e in etats), D(paiement['reste_a_regler']))
            return [e['statut'] for e in etats], [e['reste'] for e in etats], a_regler
        # 32 400 soldés sans paiement : retirés des DERNIÈRES tranches.
        for type_acte, variante in ((T.RECEPTION, ''), (T.LIVRAISON, T.RESTE_A_REGLER)):
            self.assertEqual(lire(type_acte, variante), (
                ['regle', 'exigible', 'regle'], [D('0'), D('24300'), D('0')], D('24300')))
        # Critique tour 4 — avoir de 8 100 : prix 81 000, payé 24 300, reste
        # 48 600. Frise ET encadré : 48 600, à la livraison comme à la réception
        # (l'avoir efface le solde, dernière tranche).
        vente['reste'] = D('48600')
        for type_acte, variante in ((T.RECEPTION, ''), (T.LIVRAISON, T.RESTE_A_REGLER)):
            self.assertEqual(lire(type_acte, variante)[1:], (
                [D('0'), D('48600'), D('0')], D('48600')))
        # Sans part soldée hors paiement : rien ne change (tranche entière due).
        vente['reste'] = D('56700')
        self.assertEqual([e['reste'] for e in situation(T.RECEPTION, '', vente)[0]],
                         [D('0'), D('48600'), D('8100')])
        frise = c.frise([{'libelle': 'Matériel', 'montant_ttc': '48600.00', 'reste_ttc': '16200.00',
                          'statut': 'exigible', 'pourcentage': '60.0', 'exigibilite': 'x'},
                         {'libelle': 'Solde', 'montant_ttc': '8100.00', 'reste_ttc': '8100.00',
                          'statut': 'a_venir', 'pourcentage': '10.0', 'exigibilite': 'y'}],
                        avec_etats=True)
        self.assertEqual(frise.count('· reste'), 1)
        self.assertIn('16', frise.split('· reste')[1][:12])

    def test_reserve_ecrite_a_la_main_jamais_retiree_du_pv(self):
        """Critique tour 5 (B1) — une réserve écrite à la main n'est JAMAIS
        retirée par une relecture de son texte : date entre parenthèses, date
        seule, parenthèses ; deux réserves distinctes au même texte s'impriment
        toutes les deux ; seule la ligne mot pour mot d'une réserve ouverte
        n'est pas répétée. L'enregistrement ne garde que l'écrit."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.documents.contrats import contenu as K
        from apps.documents.contrats import types as T
        from apps.installations import selectors_recette as SR
        ligne = 'Goulotte à refixer (signalée le 23/12/2026)'
        ecrites = ['Tableau AC à étiqueter (à faire avant le 15/01/2027)',
                   '15/01/2027', 'Coffret (côté nord)',
                   'Ancienne réserve levée (signalée le 20/12/2026)']
        acte = {'type': T.RECEPTION, 'reception': {}, 'reserves': [ligne] + ecrites}
        with mock.patch.object(SR, 'reserves_pour_acte', return_value=([ligne], False)):
            F.reserves_du_chantier(acte, K.Lecture(object()))
        self.assertEqual(acte['reserves_ecrites'], ecrites)
        self.assertEqual(acte['reserves'], [ligne] + ecrites)
        html = html_de({**exemple('pv_reception'), **acte})
        for texte in ecrites:
            self.assertIn(texte, html)
        # Deux réserves distinctes, même texte : deux lignes ; l'écrit au même
        # texte reste en plus (une ligne retirée au plus par réserve ouverte).
        acte = {'type': T.RECEPTION, 'reception': {}, 'reserves': [ligne, ligne, ligne]}
        with mock.patch.object(SR, 'reserves_pour_acte', return_value=([ligne, ligne], False)):
            F.reserves_du_chantier(acte, K.Lecture(object()))
        self.assertEqual(acte['reserves_chantier'], [ligne, ligne])
        self.assertEqual(acte['reserves'], [ligne, ligne, ligne])
        # Sans réserve ouverte, tout l'écrit s'imprime et la case suit.
        acte = {'type': T.RECEPTION, 'reception': {}, 'reserves': ecrites[:1]}
        with mock.patch.object(SR, 'reserves_pour_acte', return_value=([], False)):
            F.reserves_du_chantier(acte, K.Lecture(object()))
        self.assertEqual(acte['reserves'], ecrites[:1])
        self.assertIn(ecrites[0], html_de({**exemple('pv_reception'), **acte}))
        # Enregistrement : la ligne servie d'une réserve ouverte n'est pas stockée.
        stocke = SimpleNamespace(type=T.RECEPTION, chantier=object(), surcharges={}, surcharges_ar={})
        with mock.patch.object(SR, 'reserves_pour_acte', return_value=([ligne], False)):
            garde = K.personnaliser(stocke, {'reserves': [ligne] + ecrites}, lecture=K.Lecture(object()))
        self.assertEqual(garde['reserves'], ecrites)

    def test_ligne_a_montant_d_une_reserve_ouverte_jamais_prise_pour_ecrite(self):
        """Critique finale lot 3 (B1) — un acte enregistré avec la ligne BRUTE
        d'une réserve ouverte, ou avec sa ligne sans montant, ne la garde pas
        comme « écrite à la main », même à côté d'une réserve au même défaut."""
        brute = 'Goulotte fendue, retenue de 4 500 DH (signalée le 22/12/2026)'
        nue = 'Goulotte fendue (signalée le 22/12/2026)'
        ecrite = 'Coffret (côté nord)'
        self.assertEqual(F.reserve_sans_montant(brute, 1), nue)
        for lignes, chantier, attendu in (
                ([brute, ecrite], [brute], [ecrite]),
                ([nue, ecrite], [brute], [ecrite]),
                ([nue, brute], [brute, nue], []),
                ([nue, nue, nue], [brute, nue], [nue]),
                # Réserve levée depuis : la ligne sans montant reste écrite.
                ([nue], [], [nue])):
            with self.subTest(lignes=lignes, chantier=chantier):
                self.assertEqual(F.lignes_ecrites(lignes, chantier), attendu)

    def test_date_de_pose_relue_sur_la_seule_phrase_du_systeme(self):
        """Critique tour 4 — l'acte de livraison relit une phrase de pose
        datée, pas une phrase libre."""
        from unittest import mock

        from apps.documents.contrats import contenu as K
        from apps.documents.contrats import types as T
        neuve = {'suite': 'Pose le 30 décembre 2026', 'suite_detail': ''}
        with mock.patch.object(K, '_livraison_defaut', return_value=neuve):
            for avant, apres in (('Pose le 24 décembre 2026', neuve['suite']),
                                 ('Date de pose à convenir', neuve['suite']),
                                 ('Pose commencée le 1er décembre 2026', neuve['suite']),
                                 ('التركيب يوم 23 دجنبر 2026', neuve['suite']),
                                 # Critique tour 5 (M2) : une phrase tapée qui
                                 # commence pareil n'est jamais réécrite.
                                 ('Pose le 24 décembre 2026, après accord du syndic',
                                  'Pose le 24 décembre 2026, après accord du syndic'),
                                 ('Pose le matin, accès par le portail nord',
                                  'Pose le matin, accès par le portail nord'),
                                 ('Pose après accord du syndic', 'Pose après accord du syndic')):
                livraison = {'type': T.LIVRAISON, 'livraison': {'suite': avant}}
                F.date_de_pose_relue(livraison, K.Lecture(object()), 'fr')
                self.assertEqual(livraison['livraison']['suite'], apres)

    def test_pv_de_reception_n_affirme_que_ce_qui_est_date_ou_coche(self):
        """Réception RC6-1 — le PV affirmait « votre installation fonctionne »
        et « notices remises ce jour » avec une mise en service « Date à
        porter » et aucune case cochée. Chaque affirmation suit SA donnée,
        l'une sans l'autre, en français et en arabe, sur le PV RENDU."""
        import datetime

        from apps.documents.contrats import contenu as K
        from apps.documents.contrats import textes, types as T
        from apps.documents.tests.test_contrats_dossier import (
            LecturePure, acte_pur, chantier_pur, vente_pure)
        phrases = {  # donnée → (langue → les phrases qu'elle seule autorise)
            'service': {'fr': ('votre installation fonctionne', 'conforme et fonctionne,'),
                        'ar': ('ومنظومتكم تشتغل', 'لذلك وتشتغل،')},
            'notices': {'fr': ('sont remises au Client ce jour',),
                        'ar': ('وتُسلَّم إلى الزبون في هذا اليوم دلائل الاستعمال',)}}
        for service in (False, True):
            for notices in (False, True):
                chantier = chantier_pur(
                    date_mise_en_service=datetime.date(2026, 12, 21) if service else None)
                for langue in ('fr', 'ar'):
                    constats = textes.constats_par_defaut(T.RECEPTION)
                    constats[3]['cochee'] = notices   # « j'ai reçu les notices »
                    constats[1]['cochee'] = True      # une AUTRE case ne prouve rien
                    acte = acte_pur(T.RECEPTION, chantier=chantier,
                                    surcharges={'constats': constats})
                    lecture = LecturePure(chantier, vente_pure(prix='81000'))
                    contenu = K.construire_contenu(acte, langue, lecture)
                    cas = f'{langue} service={service} notices={notices}'
                    self.assertIs(contenu['options']['mise_en_service_datee'], service, cas)
                    self.assertIs(contenu['options']['notices_remises'], notices, cas)
                    texte = ' '.join(texte_html(html_de(contenu)).split())
                    for phrase in phrases['service'][langue]:
                        self.assertEqual(phrase in texte, service, f'{cas} : {phrase}')
                    for phrase in phrases['notices'][langue]:
                        self.assertEqual(phrase in texte, notices, f'{cas} : {phrase}')
                    if not service and langue == 'fr':
                        self.assertIn('Date à porter', texte, cas)
                        self.assertIn('le travail prévu au contrat a été réalisé', texte, cas)

    def test_constats_de_la_recette_repris_au_pv_de_reception(self):
        """D-CHL5-83 — étanchéité et production visible : une case de plus
        chacune, cochée si conforme ; pas constatées, aucune ligne."""
        from apps.documents.contrats import contenu as K
        from apps.documents.contrats import textes, textes_ar, types as T
        from apps.documents.tests.test_contrats_dossier import (
            LecturePure, acte_pur, chantier_pur, vente_pure)
        chantier = chantier_pur()
        for langue, module in (('fr', textes), ('ar', textes_ar)):
            phrases = [t.replace('**', '') for t in module.CONSTATS_DE_RECETTE]
            for servis, attendues in (((None, None), []), ((True, False), [True, False]),
                                      ((None, True), [True])):
                lecture = LecturePure(chantier, vente_pure(prix='81000'))
                lecture._memo['constats_de_recette'] = servis
                contenu = K.construire_contenu(
                    acte_pur(T.RECEPTION, chantier=chantier), langue, lecture)
                cas = f'{langue} {servis}'
                self.assertEqual([k['cochee'] for k in contenu.get('constats_recette', [])], attendues, cas)
                texte = unescape(texte_html(html_de(contenu)))
                self.assertEqual([p in texte for p in phrases], [v is not None for v in servis], cas)

    def test_acte_de_livraison_aucune_phrase_ne_contredit_l_etat_du_chantier(self):
        """Rejeu des droits P45-04 (chantier 73) — l'acte disait « Pose
        commencée le 23 décembre 2026 » PUIS « La pose est programmée dès
        l'encaissement ». Un cas par état du chantier : signé, planifié →
        la pose reste à programmer ; en cours, installé, réceptionné,
        clôturé → ni « programmée » ni « à convenir », dans les deux langues."""
        import datetime
        from types import SimpleNamespace
        from unittest import mock

        from apps.documents.contrats import contenu as K
        from apps.documents.contrats import types as T
        from apps.documents.tests.test_contrats_dossier import LecturePure, acte_pur, vente_pure
        from apps.installations import carte_chantier, selectors_recette as SR
        from apps.installations.models import Installation
        S = Installation.Statut
        debut = datetime.date(2026, 12, 23)
        etats = ((S.SIGNE, None, False), (S.MATERIEL_COMMANDE, None, False), (S.PLANIFIE, None, False),
                 (S.PLANIFIE, debut, True),  # premier jour réel avant le changement de statut
                 (S.EN_COURS, debut, True), (S.INSTALLE, None, True),
                 (S.RECEPTIONNE, None, True), (S.CLOTURE, None, True))
        for statut, premier_jour, lancee in etats:
            with mock.patch.object(carte_chantier, 'pose_commencee',
                                   return_value={'debut_pose': premier_jour}):
                self.assertIs(SR.pose_lancee_pour_acte(SimpleNamespace(statut=statut)), lancee, statut)
            for avec_date in (True, False):
                acte = acte_pur(T.LIVRAISON, T.RESTE_A_REGLER)
                lecture = LecturePure(acte.chantier, vente_pure(
                    prix='81000', paiements=[('2026-12-02', '24300')]))
                lecture._memo.update(pose_lancee=lancee, date_de_pose=(
                    (debut if avec_date else None), bool(premier_jour) and avec_date))
                cas = f'{statut} date={avec_date}'
                fr = texte_html(html_de(K.construire_contenu(acte, 'fr', lecture)))
                ar = texte_html(html_de(K.construire_contenu(acte, 'ar', lecture)))
                self.assertEqual('La pose est programmée' in fr, not lancee, cas)
                self.assertEqual('يُبرمَج التركيب' in ar, not lancee, cas)
                if lancee:
                    self.assertNotIn('à convenir', fr, cas)
                    self.assertNotIn('يُحدَّد باتفاق لاحق', ar, cas)
                    self.assertIn('Pose', fr, cas)
                elif not avec_date:
                    self.assertIn('Date de pose à convenir', fr, cas)
                self.assertEqual('Pose commencée' in fr, bool(lancee and (premier_jour or not avec_date)), cas)

    def test_acte_de_livraison_dit_le_debut_reel_d_une_pose_commencee(self):
        """Rejeu des droits P43-04 (chantier 73) — pose de plusieurs jours
        commencée le 23/12 : l'acte dit « Pose commencée le 23 décembre 2026 »,
        la valeur de la fiche et de la page du client, pas le jour suivant."""
        import datetime
        from types import SimpleNamespace
        from unittest import mock

        from apps.documents.contrats import contenu as K
        from apps.installations import carte_chantier, date_de_pose, selectors_recette as SR
        chantier = SimpleNamespace(pk=73, duree_pose_jours=3, statut='planifie')
        debut, lendemain = datetime.date(2026, 12, 23), datetime.date(2026, 12, 24)
        with mock.patch.object(date_de_pose, 'date_de_pose', return_value=lendemain):
            with mock.patch.object(carte_chantier, 'pose_commencee',
                                   return_value={'debut_pose': debut}):
                self.assertEqual(SR.date_de_pose_pour_acte(chantier), (debut, True))
                self.assertEqual(K._livraison_defaut(K.Lecture(chantier), 'fr')['suite'],
                                 'Pose commencée le 23 décembre 2026')
                arabe = K._livraison_defaut(K.Lecture(chantier), 'ar')['suite']
                self.assertTrue(arabe.startswith('بدأ التركيب يوم 23'), arabe)
                self.assertTrue(F.POSE_DATEE.fullmatch(arabe), arabe)
            with mock.patch.object(carte_chantier, 'pose_commencee', return_value={}):
                self.assertEqual(K._livraison_defaut(K.Lecture(chantier), 'fr')['suite'],
                                 'Pose le 24 décembre 2026')
        with mock.patch.object(date_de_pose, 'date_de_pose', return_value=None), \
                mock.patch.object(carte_chantier, 'pose_commencee', return_value={}):
            self.assertEqual(K._livraison_defaut(K.Lecture(chantier), 'fr')['suite'], 'Date de pose à convenir')

    def test_ligne_d_une_reserve_porte_echeance_et_responsable(self):
        """Verdict Réception RC4-2 — par réserve, l'échéance et le responsable
        quand ils existent (ce que l'écran affiche) ; rien d'inventé sinon."""
        import datetime
        from types import SimpleNamespace
        from unittest import mock

        from django.utils import timezone

        from apps.installations import selectors_recette as SR, services
        quand = timezone.make_aware(datetime.datetime(2026, 12, 23, 10, 0))

        def reserve(pk, texte, echeance=None, responsable=''):
            return SimpleNamespace(pk=pk, description=texte, date_creation=quand,
                                   date_echeance=echeance, responsable=responsable)
        with mock.patch.object(services, 'reserves_ouvertes', return_value=[
                reserve(1, 'Goulotte à refixer', datetime.date(2027, 1, 5), 'Karim (équipe 2)'),
                reserve(2, 'Étiquette manquante')]):
            lignes, datees = SR.reserves_pour_acte(object())
        self.assertEqual(lignes, [
            'Goulotte à refixer (signalée le 23/12/2026 ; à lever avant le 05/01/2027 ; '
            'responsable : Karim équipe 2)',
            'Étiquette manquante (signalée le 23/12/2026 ; délai de levée à convenir)'])
        self.assertIs(datees, True)
        # Critique tour 5 (M4) — une seule échéance dite : le titre ne dit pas
        # « sous 15 jours » quand une ligne dit « avant le 05/01/2027 ».
        contenu = exemple('pv_reception')
        contenu['reserves'] = lignes
        contenu['reception'].update(delai_levee_reserves='15 jours', reserves_datees=True)
        html = html_de(contenu)
        self.assertNotIn('à lever sous', html)
        self.assertIn('à lever avant le 05/01/2027', html)
        with mock.patch.object(services, 'reserves_ouvertes', return_value=[
                reserve(2, 'Étiquette manquante')]):
            self.assertEqual(SR.reserves_pour_acte(object()), (
                ['Étiquette manquante (signalée le 23/12/2026)'], False))

    def test_avertissement_et_encadre_disent_la_meme_somme_avec_un_avoir(self):
        """Critique tour 5 (M1) — prix 81 000, payé 24 300, avoir 8 100 :
        l'avertissement de l'éditeur, l'encadré de l'acte et sa frise,
        EXÉCUTÉS sur la même vente, disent la même somme."""
        from apps.documents.contrats import contenu as K
        from apps.documents.contrats import types as T
        from apps.documents.contrats.rendu import composants as C
        from apps.documents.tests.test_contrats_dossier import LecturePure, acte_pur, vente_pure
        vente = vente_pure(prix='81000', paiements=[('2026-12-02', '24300')], avoirs='8100')
        acte = acte_pur(T.LIVRAISON, T.RESTE_A_REGLER)
        lecture = LecturePure(acte.chantier, vente)
        contenu = K.construire_contenu(acte, 'fr', lecture)
        encadre = contenu['paiement']['exigible_maintenant']
        frise = sum(float(t['reste_ttc']) for t in contenu['echeancier'] if t['statut'] == 'exigible')
        self.assertEqual(float(encadre), frise)
        self.assertEqual(float(contenu['paiement']['reste_a_regler']),
                         sum(float(t['reste_ttc']) for t in contenu['echeancier']))
        annonces = [a for a in K.avertissements(acte, contenu, lecture) if 'restent à encaisser' in a]
        self.assertEqual(len(annonces), 1, annonces)
        self.assertIn(C.montant(encadre), annonces[0])

        def simple(texte):
            return ' '.join(texte.replace('\u202f', ' ').replace('\xa0', ' ').split())
        self.assertIn(simple(C.montant(encadre)), simple(texte_html(html_de(contenu))))

    def test_frise_du_chantier_75_aux_montants_du_semis(self):
        """Verdict Réception RC4-1 — prix 81 000, encaissé 56 700, reste
        24 300 : la frise laissait 48 600 + 8 100 = 56 700 à payer. Quel que
        soit le payé que l'acte rattache à ses tranches, la frise suit le
        reste de la fiche : 16 200 + 8 100 = 24 300."""
        from decimal import Decimal as D

        from apps.documents.contrats import types as T
        from apps.documents.contrats.contenu import situation
        tranches = [
            {'cle': c, 'key': k, 'libelle': k, 'montant': D(m), 'cible': D(cible), 'pourcentage': D(p)}
            for c, k, m, cible, p in (('a', 'acompte', '24300', '24300', '30'),
                                      ('b', 'materiel', '48600', '72900', '60'),
                                      ('c', 'solde', '8100', '81000', '10'))]
        vente = {'prix_ttc': D('81000'), 'paye': D('56700'), 'reste': D('24300'),
                 'tranches': tranches, 'paiements': []}
        self.assertEqual([e['reste'] for e in situation(T.RECEPTION, '', vente)[0]],
                         [D('0'), D('16200'), D('8100')])
        for paye in ('56700', '24300'):
            vente = {'prix_ttc': D('81000'), 'paye': D(paye), 'reste': D('24300'),
                     'tranches': tranches, 'paiements': []}
            etats, paiement = situation(T.RECEPTION, '', vente)
            self.assertEqual(sum(e['reste'] for e in etats), D('24300'), paye)
            self.assertEqual(paiement['reste_a_regler'], '24300.00')
            self.assertEqual(paiement['exigible_maintenant'], '24300.00')

    def test_sans_reserve_encadre_vide_et_case_sans_reserve(self):
        contenu = exemple('pv_reception')
        contenu['reserves'] = []
        contenu['reception'].pop('avec_reserves', None)
        contenu['reception']['prononcee'] = False
        self.assertEqual(self._cases(contenu)[1:], (False, False))
        contenu['reception']['prononcee'] = True
        self.assertEqual(self._cases(contenu)[1:], (True, False))


class RenduPdfTests(unittest.TestCase):
    """Rendu WeasyPrint réel (palier « pdf », hors gate rapide)."""

    def test_pagination_de_reference(self):
        """Contrat ≤ 7 pages, procès-verbaux 2, clôture 3 — français et arabe ;
        la référence en tête de chaque page à partir de la 2e (R7) ; aucune
        date courte jj/mm/aaaa (R6)."""
        for cle, langue, contenu in exemples_deux_langues():
            with self.subTest(exemple=cle, langue=langue):
                pages = pages_pdf(pdf_de(contenu))
                mini, maxi = PAGES[contenu['type']]
                self.assertGreaterEqual(len(pages), mini)
                self.assertLessEqual(len(pages), maxi)
                self.assertIn(contenu['reference'], pages[0][0])
                for numero, (_texte, tete) in enumerate(pages[1:], start=2):
                    self.assertIn(contenu['reference'], tete,
                                  f'référence absente en tête de la page '
                                  f'{numero}')
                self.assertIsNone(DATE_COURTE.search(
                    '\n'.join(texte for texte, _tete in pages)))

    def test_reception_part_retenue_imprimee(self):
        """R1 — la ligne de la part retenue est dans le PDF de la réception."""
        from apps.documents.contrats.rendu.libelles import libelle
        _pages, texte = texte_pdf(pdf_de(exemple('pv_reception')))
        debut = libelle('part_retenue').split('…')[0].strip()
        self.assertIn(debut, re.sub(r'\s+', ' ', texte))

    def test_livraison_nom_a_apostrophe(self):
        """R9 — un nom de société à apostrophe s'imprime tel quel dans la
        livraison ; le titre des articles est « Ce que nous convenons
        ensemble », sans entité HTML."""
        from apps.documents.contrats.rendu.libelles import libelle
        contenu = exemple('pv_livraison')
        contenu['societe']['nom'] = contenu['societe']['nom_court'] = (
            "L'Atelier Solaire")
        _pages, texte = texte_pdf(pdf_de(contenu))
        self.assertIn(libelle('ce_que_vous_convenez'), texte)
        self.assertIn("L'Atelier Solaire", texte.replace('’', "'"))
        self.assertNotIn('&#x27;', texte)
        self.assertNotIn('&amp;', texte)

    def test_brouillon_marque_chaque_page_meme_pagination(self):
        """C2 : chaque page d'un brouillon porte « PROJET — document non
        émis », sans page de plus ; un acte émis n'en porte aucune."""
        for cle, contenu in exemples():
            with self.subTest(exemple=cle):
                contenu = copy.deepcopy(contenu)
                contenu['brouillon'] = True
                pages = pages_pdf(pdf_de(contenu))
                mini, maxi = PAGES[contenu['type']]
                self.assertTrue(mini <= len(pages) <= maxi, len(pages))
                for numero, (texte, _tete) in enumerate(pages, start=1):
                    self.assertIn('PROJET', texte, f'page {numero}')
                contenu['brouillon'] = False
                _n, texte = texte_pdf(pdf_de(contenu))
                self.assertNotIn('PROJET', texte)

    def test_cloture_non_soldee_trois_pages(self):
        for langue in ('fr', 'ar'):
            with self.subTest(langue=langue):
                pages = pages_pdf(pdf_de(cloture_non_soldee(langue)))
                self.assertEqual(len(pages), 3)
                if langue == 'fr':
                    # S1 : le PDF lu ne dit aucun paiement (l'extraction
                    # du texte arabe d'un PDF n'est pas fiable : l'arabe est
                    # vérifié sur le HTML).
                    texte = re.sub(r'\s+', ' ', ' '.join(
                        t for t, _tete in pages))
                    for phrase in PAIEMENT_AFFIRME['fr']:
                        self.assertNotIn(phrase, texte)

    def test_pdf_signe_porte_le_nom(self):
        contenu = copy.deepcopy(exemples()[0][1])
        contenu['signatures']['client'] = {
            'image': SIG, 'nom': 'Youssef EL EXEMPLE',
            'signe_le': '2026-11-24', 'preuve': ' · empreinte 0123456789abcdef'}
        _pages, texte = texte_pdf(pdf_de(contenu))
        self.assertIn('Youssef EL EXEMPLE', texte)
        self.assertIn('24 novembre 2026', texte)

    def test_pdf_emis_sans_rien_a_signer_pour_la_societe(self):
        """Rendu réel des quatre actes émis : le PDF dit que la société l'a
        émis et s'y engage sans signature manuscrite ni cachet ; il ne
        demande plus ni « Signature et cachet » ni mention manuscrite."""
        from apps.documents.contrats.rendu.libelles import libelle
        for cle, contenu in exemples():
            with self.subTest(exemple=cle):
                contenu = copy.deepcopy(contenu)
                contenu['brouillon'] = False
                _pages, texte = texte_pdf(pdf_de(contenu))
                texte = re.sub(r'\s+', ' ', texte)
                self.assertIn(libelle('emis'), texte)
                self.assertIn(libelle(
                    'emis_sans_cachet',
                    nom=(contenu['societe'].get('nom_court')
                         or contenu['societe']['nom'])), texte)
                for interdit in ('Signature et cachet', 'mention manuscrite',
                                 'PROJET'):
                    self.assertNotIn(interdit, texte)


#: Un montant imprimé : des chiffres suivis de DH, MAD ou درهم.
MONTANT_IMPRIME = re.compile(r'\d[\d\s.,\u00a0\u202f]*(?:DH|MAD|درهم)')
#: Les libellés qui n'existent que pour un montant (livraison, réception).
LIBELLES_MONETAIRES = ('paiement_cette_etape', 'a_regler_livraison',
                       'regle_a_ce_jour', 'solde_installation',
                       'solde_a_regler', 'paye_integralement', 'part_retenue',
                       'restera_reception', 'chapeau_livraison')


def montants_lus(texte, langue, contenu=None):
    """Ce qu'un texte imprimé dit d'un montant : chiffres + devise, libellés
    monétaires, montants en lettres. Vide : le texte n'en dit rien. Le
    capital social de l'en-tête de ``contenu`` (mention légale de la
    société, imprimée partout) n'est pas un prix de vente : ignoré."""
    from apps.documents.contrats.rendu.libelles import libelle
    texte = re.sub(r'\s+', ' ', texte)
    capital = re.findall(r'\d+', ((contenu or {}).get('societe') or {}).get(
        'capital_social') or '')
    if capital:
        texte = re.sub(r'\s?'.join(capital) + r'\s?(?:DH|درهم)', '', texte)
    trouves = MONTANT_IMPRIME.findall(texte)
    for cle in LIBELLES_MONETAIRES:
        fixe = re.split(r'\{|<b>|…', libelle(cle, langue))[0].strip()
        if fixe and fixe in texte:
            trouves.append(fixe)
    trouves += re.findall(r'dirhams?|Solde du prix|Retard de paiement'
                          r'|Paiement de cette étape|réglés?\b', texte)
    return trouves


class VersionSansMontantRenduTests(unittest.TestCase):
    """D-CHL5-18 — la livraison (deux variantes) et la réception en version
    sans montant, en français et en arabe : même matériel, mêmes réserves et
    signatures ; aucun montant ni phrase de paiement dans le HTML ni dans le
    PDF (rendu en mémoire, texte extrait). La version à montants est
    inchangée."""

    def _cas(self):
        from apps.documents.contrats.contenu import sans_montant
        for cle, langue, contenu in exemples_deux_langues():
            if contenu['type'] in ('pv_livraison', 'pv_reception'):
                yield cle, langue, contenu, sans_montant(contenu)

    def test_une_seule_regle_de_detection_d_un_montant_ecrit(self):
        """Contrat de sortie « aucun montant visible sans le droit » — LA
        détection (``montants_ecrits.portees``), cas par cas : les fuites du
        vérificateur adverse, les nombres nus qui restent lisibles, les
        masquages à tort. Chaque cas est joué par les DEUX modes."""
        fuites = ('DH 900', 'MAD 900', '5 KDH', '5kdh', '900 D.H.', '900-DH', '900DHTTC',
                  '900\nDH', '900 DH HT', '12,900 DH', '1 234,50 dhs', '900 €', 'EUR 900',
                  '900 euros', 'cinq mille dirhams', '1500 درهم', 'Reste 8 100 DH à régler',
                  'retenue de 900', 'facture F-2026-0042 de 4 500', 'prix 4500', 'acompte : 2 000',
                  'solde de 12 000 à la réception', 'payé 900 hier', 'devis de 81 000')
        lisibles = ('96 panneaux', '3 jours', '10 mm²', 'le 15/01/2027', '06 12 34 56 78',
                    '15 % du solde', 'norme européenne', 'Eurotherm', 'Eurocable 6 mm²',
                    '5 centimetres', 'Tableau AC à étiqueter (avant le 15/01/2027)',
                    'facture F-2026-0042', 'payé en 3 jours', 'remise de 15 %', 'onduleur 5 kW', '')
        for texte in fuites:
            self.assertIs(F.porte_un_montant(texte), True, texte)
            lu = F.texte_sans_montant(texte, mention='[x]', expression=True)
            self.assertIn('[x]', lu, texte)
            # Aucun chiffre du montant ne reste (le numéro de facture, lui, reste).
            self.assertNotRegex(lu.replace('F-2026-0042', ''), r'\d{3}|[45] ?k|cinq mille', texte)
            for ligne in F.texte_sans_montant(texte).split('\n'):  # mode acte : la ligne entière
                self.assertEqual(ligne, F.MENTION_SANS_MONTANT['fr'], texte)
        for texte in lisibles:
            self.assertIs(F.porte_un_montant(texte), False, texte)
            self.assertEqual(F.texte_sans_montant(texte, expression=True), texte)
            self.assertEqual(F.texte_sans_montant(texte), texte)
        self.assertIs(F.porte_un_montant(None), False)

    def test_mode_lecture_garde_la_phrase_mode_acte_retire_la_ligne(self):
        """Deux modes, une détection — LECTURE (profil interne sans le droit) :
        seule l'expression du montant part, le défaut à réparer et l'échéance
        restent ; ACTE remis au client : la ligne entière part. Le numéro de
        facture reste lisible dans les deux."""
        texte = 'Goulotte à refixer avant le 15/01/2027, retenue de 900 DH\nfacture F-2026-0042 de 4 500'
        self.assertEqual(
            F.texte_sans_montant(texte, mention='[montant réservé au bureau]', expression=True),
            'Goulotte à refixer avant le 15/01/2027, retenue de [montant réservé au bureau]\n'
            'facture F-2026-0042 de [montant réservé au bureau]')
        self.assertEqual(F.texte_sans_montant(texte), '\n'.join([F.MENTION_SANS_MONTANT['fr']] * 2))
        self.assertEqual(F.texte_sans_montant('Goulotte à refixer\nGeste de 500 DH promis'),
                         'Goulotte à refixer\n' + F.MENTION_SANS_MONTANT['fr'])
        # Le service public que les autres apps appellent : même fonction.
        from apps.documents.contrats import contenu as K, services as S
        self.assertEqual(S.texte_sans_montant('reste 5 KDH', mention='[x]', expression=True), 'reste [x]')
        # Le refus d'émission lit la même détection (« 5 KDH » = 5 000).
        self.assertEqual([str(m) for m in K.montants_du_texte('DH 900, 5 KDH et 900 €')],
                         ['900.00', '5000.00'])

    def test_phrase_libre_a_montant_retiree_en_entier_sur_tous_les_champs(self):
        """Critique tour 5 (S3) — « Retenue de 500 dirhams » ne devient pas
        « Retenue de 500 » : la phrase entière est remplacée par une mention
        neutre, sur réserves, conditions, suite de livraison, constats, délai."""
        from apps.documents.contrats.contenu import sans_montant
        from apps.documents.contrats.faits_chantier import MENTION_SANS_MONTANT
        mention = MENTION_SANS_MONTANT['fr']
        pv = exemple('pv_reception')
        pv['reserves'] = ['Retenue de 500 dirhams', 'Goulotte à refixer']
        pv['conditions_particulieres'] = 'Accès par le portail nord.\nRemise de 1 200,00 DH accordée.'
        pv['constats'] = [{'texte': 'Avoir de 300 dirhams convenu', 'cochee': True},
                          {'texte': 'Installation conforme', 'cochee': True}]
        pv['reception']['delai_levee_reserves'] = '15 jours, sinon 200 DH par jour'
        sans = sans_montant(pv)
        # Gelé n° 40, règle précisée : une réserve reste imprimée, seule la
        # proposition qui porte le montant part ; sans aucun mot du défaut,
        # elle dit son numéro. Autant de lignes que de réserves.
        self.assertEqual(sans['reserves'], ['Réserve n° 1 — détail au dossier du chantier',
                                            'Goulotte à refixer'])
        self.assertEqual(sans['conditions_particulieres'], f'Accès par le portail nord.\n{mention}')
        self.assertEqual([c['texte'] for c in sans['constats']], [mention, 'Installation conforme'])
        self.assertEqual(sans['reception']['delai_levee_reserves'], mention)
        livraison = exemple('pv_livraison')
        livraison['livraison']['suite'] = 'Pose après paiement de 59 100,00 DH'
        livraison['livraison']['suite_detail'] = 'Durée prévue : 2 jours ouvrés.'
        sans = sans_montant(livraison)
        self.assertEqual(sans['livraison']['suite'], mention)
        self.assertEqual(sans['livraison']['suite_detail'], 'Durée prévue : 2 jours ouvrés.')
        self.assertNotIn('59 100', json.dumps(sans, ensure_ascii=False))
        html = html_de(sans_montant(pv))
        for interdit in ('Retenue de', '1 200,00', 'Avoir de 300', 'sinon 200', 'dirham'):
            self.assertNotIn(interdit, html)
        self.assertIn(mention, html)
        self.assertEqual(sans_montant(sans), sans)  # idempotent

    def test_reserve_sans_montant_reste_imprimee(self):
        """Gelé n° 40 (règle précisée) — les trois formes et le compte."""
        lignes = ["Onduleur à refixer, retenue de 900 DH jusqu'à la reprise (avant le 15/01)",
                  'Retenue de 900 DH (signalée le 01/12/2026 ; à lever avant le 15/01/2027 ; responsable : Karim)',
                  'Prix du câble à revoir, rangée 3 panneau 12 (signalée le 01/12/2026)',
                  'Goulotte à refixer (signalée le 01/12/2026)']
        pv = exemple('pv_reception')
        pv['reserves'] = list(lignes)
        from apps.documents.contrats.contenu import sans_montant
        sans = sans_montant(pv)['reserves']
        self.assertEqual(len(sans), len(lignes))
        self.assertEqual(sans[0], 'Onduleur à refixer (avant le 15/01)')
        self.assertEqual(sans[1], 'Réserve n° 2 — détail au dossier du chantier '
                                  '(signalée le 01/12/2026 ; à lever avant le 15/01/2027 ; responsable : Karim)')
        self.assertEqual(sans[2:], lignes[2:])
        self.assertNotIn(F.MENTION_SANS_MONTANT['fr'], ' '.join(sans))
        self.assertNotIn('900', ' '.join(sans))

    def test_aucun_montant_ni_html_ni_pdf(self):
        vus = set()
        for cle, langue, complet, sm in self._cas():
            vus.add((complet['type'], complet.get('variante'), langue))
            with self.subTest(exemple=cle, langue=langue):
                self.assertTrue(montants_lus(texte_html(html_de(complet)),
                                             langue, complet))
                self.assertEqual(montants_lus(texte_html(html_de(sm)),
                                              langue, sm), [])
                _n, texte = texte_pdf(pdf_de(sm))
                self.assertEqual(montants_lus(texte, langue, sm), [])
                for cle_sec in ('prix', 'echeancier', 'paiement'):
                    self.assertNotIn(cle_sec, sm)
                self.assertTrue(sm['sans_montant'])
        self.assertEqual({(t, lg) for t, _v, lg in vus}, {
            (t, lg) for t in ('pv_livraison', 'pv_reception')
            for lg in ('fr', 'ar')})

    def test_meme_materiel_reserves_signatures(self):
        for cle, langue, complet, sm in self._cas():
            with self.subTest(exemple=cle, langue=langue):
                for section in ('systeme', 'signatures', 'constats',
                                'client', 'chantier', 'reference'):
                    self.assertEqual(sm.get(section), complet.get(section))
                if complet['type'] == 'pv_livraison':
                    html = texte_html(html_de(sm))
                    for ligne in complet['systeme']['lignes']:
                        self.assertIn(ligne['designation'], html)
                gardes = [a['cle'] for a in complet['articles']
                          if a['cle'] not in ('paiement', 'solde', 'retard')]
                self.assertEqual([a['cle'] for a in sm['articles']], gardes)

    def test_version_a_montants_inchangee_et_idempotence(self):
        from apps.documents.contrats.contenu import sans_montant
        for cle, langue, complet, sm in self._cas():
            with self.subTest(exemple=cle, langue=langue):
                avant = copy.deepcopy(complet)
                self.assertEqual(sans_montant(sm), sm)
                self.assertEqual(complet, avant)
                self.assertNotIn('sans_montant', complet)

    def test_montant_ecrit_a_la_main_retire(self):
        """Un texte personnalisé, une condition ou une réserve qui citerait un
        montant : le paragraphe est ôté, la phrase libre remplacée en entier."""
        from apps.documents.contrats.contenu import sans_montant
        contenu = exemple('pv_reception')
        contenu['articles'][0]['paragraphes'].append(
            'Remise commerciale de 1 500,00 DH accordée.')
        contenu['conditions_particulieres'] = 'Acompte de 2 000 MAD.'
        contenu['reserves'] = ['Onduleur rayé, retenue de 900 DH.']
        sm = sans_montant(contenu)
        self.assertEqual(montants_lus(texte_html(html_de(sm)), 'fr', sm), [])
        # Critique tour 5 (S3) : la phrase entière part, une mention la remplace
        # (la réserve reste une ligne : la case « avec réserves » en dépend).
        from apps.documents.contrats.faits_chantier import MENTION_SANS_MONTANT
        self.assertEqual(sm['conditions_particulieres'], MENTION_SANS_MONTANT['fr'])
        # Gelé n° 40, règle précisée : la réserve reste imprimée sans sa proposition d'argent.
        self.assertEqual(sm['reserves'], ['Onduleur rayé.'])


def cloture_non_soldee(langue='fr'):
    """La clôture d'une vente dont 110 400 DH restent dus (recette C2)."""
    from apps.documents.tests.test_contrats_arabe import _arabiser
    contenu = exemple('cloture_garanties')
    contenu['paiement'].update(total_regle='0.00', pourcentage_regle='0',
                               exigible_maintenant='110400.00',
                               reste_a_regler='110400.00')
    return _arabiser(contenu) if langue == 'ar' else contenu


class BrouillonEtClotureHtmlTests(unittest.TestCase):
    """C2 (recette sur écran réel) : le brouillon se voit, la clôture d'une
    vente non soldée n'atteste rien."""

    def test_filigrane_sur_tout_brouillon_jamais_sur_un_acte_emis(self):
        """Défaut attrapé : le brouillon du quitus se téléchargeait sans
        aucune marque de projet."""
        from apps.documents.contrats.rendu.libelles import libelle
        for cle, langue, contenu in exemples_deux_langues():
            with self.subTest(exemple=cle, langue=langue):
                contenu = copy.deepcopy(contenu)
                contenu['brouillon'] = True
                html = html_de(contenu)
                self.assertIn('class="filigrane-projet"', html)
                self.assertIn(libelle('filigrane_projet', langue), html)
                for valeur in (False, None):
                    contenu['brouillon'] = valeur
                    self.assertNotIn('class="filigrane-projet"',
                                     html_de(contenu))

    def test_cloture_non_soldee_n_atteste_rien(self):
        """Défaut attrapé : avec 110 400 DH dus, le brouillon imprimait
        « Payé intégralement 0,00 DH », le quitus et « propriété
        définitivement acquise »."""
        from apps.documents.contrats.rendu.libelles import libelle
        for langue in ('fr', 'ar'):
            with self.subTest(langue=langue):
                html = html_de(cloture_non_soldee(langue))
                self.assertIn(libelle('reste_a_regler_carte', langue), html)
                self.assertIn(libelle('quitus_en_attente', langue,
                                      montant='')[:20], html)
                self.assertNotIn(libelle('paye_integralement', langue), html)
                self.assertNotIn('définitivement acquise', html)
                self.assertNotIn('class="encadre ok quitus"', html)

    def test_cloture_non_soldee_aucune_phrase_de_paiement(self):
        """Défaut attrapé (recette finale, S1) : avec un reste dû, le
        chapeau du brouillon disait encore « Votre installation est payée…
        il prouve votre paiement », le titre « Attestation de paiement
        intégral » et la société signait sous le quitus en attente. Payée,
        la clôture est inchangée."""
        from apps.documents.contrats.rendu import composants as c
        from apps.documents.contrats.rendu.libelles import libelle
        for langue in ('fr', 'ar'):
            with self.subTest(langue=langue):
                texte = texte_html(html_de(cloture_non_soldee(langue)))
                for phrase in PAIEMENT_AFFIRME[langue]:
                    self.assertNotIn(phrase, texte)
                reste = c.montant('110400.00', langue=langue)
                self.assertIn(texte_html(libelle(
                    'chapeau_cloture_du', langue, reste=reste)), texte)
                self.assertIn(libelle('attestation_du', langue), texte)
                self.assertNotIn('class="signatures"', html_de(
                    cloture_non_soldee(langue)))
        # Sans vente (ni prix ni paiement connus) : pas davantage affirmé.
        for langue in ('fr', 'ar'):
            contenu = cloture_non_soldee(langue)
            contenu.update(paiement={}, prix={'total_ttc': None}, paiements=[])
            with self.subTest('sans vente', langue=langue):
                html = html_de(contenu)
                for phrase in PAIEMENT_AFFIRME[langue]:
                    self.assertNotIn(phrase, texte_html(html))
                self.assertIn(libelle('quitus_sans_vente', langue), html)
                self.assertNotIn('class="signatures"', html)
        payee = exemple('cloture_garanties')
        html = html_de(payee)
        self.assertIn(libelle('chapeau_cloture'), html)
        self.assertIn(libelle('attestation'), html)
        self.assertIn('class="signatures"', html)
        self.assertIn('class="encadre ok quitus"', html)


#: Ce qu'une clôture non soldée ne dit jamais (S1), français et arabe.
PAIEMENT_AFFIRME = {
    'fr': ('payée', 'Payé intégralement', 'prouve votre paiement',
           'plus rien à régler', 'acquise', 'paiement intégral'),
    'ar': ('مؤدّاة ومضمونة', 'تثبت أداءكم', 'لا شيء يُؤدّى بعد الآن',
           'بصفة نهائية', 'شهادة الأداء الكامل', 'مؤدّى بالكامل'),
}


def texte_html(html):
    """Le texte lu d'une page : sans feuille de style ni balises, espaces
    (insécables comprises) ramenées à une seule."""
    html = re.sub(r'<style>.*?</style>|<title>.*?</title>', '', html,
                  flags=re.S)
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', html)).replace(
        ' ', ' ')


class ReferencesDeLoiTests(unittest.TestCase):
    """K9 — chaque référence de loi des textes français est dans
    juridique.md § 2 (lue au niveau P)."""

    def _section_2(self):
        texte = juridique().read_text(encoding="utf-8")
        debut = texte.index('## 2.')
        fin = texte.index('## 3.', debut)
        return texte[debut:fin]

    @staticmethod
    def _textes_produits():
        """Tout le texte que les fabriques de ``textes.py`` PRODUISENT, toutes
        options allumées et éteintes (le code est exécuté, jamais lu)."""
        from apps.documents.contrats import textes
        morceaux = []
        for booleens in itertools.product((True, False), repeat=2):
            options = dict(zip(('consommateur', 'reserve_propriete'),
                               booleens),
                           penalite_retard_pct=5)
            for type_acte, variante in (
                    ('contrat_installation', ''),
                    ('pv_livraison', 'reste_a_regler'),
                    ('pv_livraison', 'tranche_reglee'),
                    ('pv_reception', ''), ('cloture_garanties', '')):
                for art in textes.articles_par_defaut(type_acte, variante, {},
                                                      options):
                    morceaux += [art['titre']] + art['paragraphes']
        morceaux += textes.quitus_par_defaut({})
        morceaux += textes.entretien_par_defaut()
        return '\n'.join(morceaux)

    def test_references_de_textes_dans_juridique(self):
        source = self._textes_produits()
        section = self._section_2()
        lois = set(re.findall(r'loi\s+n°\s*(\d{2}-\d{2})', source))
        self.assertTrue(lois)
        for loi in lois:
            with self.subTest(loi=loi):
                self.assertIn(loi, section)
        articles = re.findall(
            r'articles?\s+(\d+(?:-\d+)?)(?:\s+(?:à|et)\s+(\d+(?:-\d+)?))?',
            source)
        self.assertTrue(articles)
        for premier, second in articles:
            for numero in filter(None, (premier, second)):
                with self.subTest(article=numero):
                    self.assertRegex(section, rf'(?<![\d.]){re.escape(numero)}'
                                              rf'(?!\d)')


class ProfilLecturePureTests(unittest.TestCase):
    """Profil société — le bloc société d'un acte lit le profil par
    ``CompanyProfile.lire`` (jamais ``get``, qui crée la ligne : le dossier
    de contrats préparé à la création du chantier, donc à l'acceptation,
    écrivait un profil au fuseau par défaut qui périmait les simulations de
    calepinage). Sans base."""

    def test_lit_par_lire_jamais_par_get(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.documents.contrats.contenu import Lecture
        from apps.parametres.models import CompanyProfile
        company = SimpleNamespace(pk=7, id=7, nom='Sans Profil')
        defaut = CompanyProfile(nom='Sans Profil')
        lecture = Lecture(SimpleNamespace(company=company))
        with mock.patch.object(CompanyProfile, 'get',
                               side_effect=AssertionError('get')) as get, \
                mock.patch.object(CompanyProfile, 'lire',
                                  return_value=defaut) as lu:
            self.assertIs(lecture.profil(), defaut)
        get.assert_not_called()
        lu.assert_called_once_with(company=company)

    def test_logo_du_bloc_societe_lit_par_lire(self):
        """Revue — ``_bloc_societe`` lit aussi ``logo_uri()`` →
        ``utils/pdf._company_context`` : même règle, jamais ``get``."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.documents.contrats.contenu import Lecture
        from apps.parametres.models import CompanyProfile
        company = SimpleNamespace(pk=7, id=7, nom='Sans Profil')
        defaut = CompanyProfile(nom='Sans Profil')
        lecture = Lecture(SimpleNamespace(company=company))
        with mock.patch.object(CompanyProfile, 'get',
                               side_effect=AssertionError('get')) as get, \
                mock.patch.object(CompanyProfile, 'lire',
                                  return_value=defaut) as lu:
            self.assertEqual(lecture.logo_uri(), '')
        get.assert_not_called()
        lu.assert_called_once_with(company=company)


if __name__ == '__main__':  # pragma: no cover
    unittest.main()


# Rejeu N1 — portée de l'onglet Contrats par rôle (technicien / Directeur).
class PorteeContratsParRoleTests(TestCase):
    def test_technicien_affecte_ni_montant_ni_geste_le_directeur_tout(self):
        # Imports locaux : test_contrats_api est un fichier mur (aucune
        # croissance permise) ; ce test de portée par rôle vit donc ici.
        from django.contrib.auth import get_user_model

        from apps.documents.contrats import types as T
        from apps.documents.tests.test_contrats_api import ACTE, DOSSIER, api
        from apps.documents.tests.test_contrats_dossier import Vente
        from apps.roles.models import Role
        User = get_user_model()
        self.v = Vente(self)
        """Rejeu N1 — le technicien affecté (vrai rôle du registre) lit
        l'onglet Contrats de son chantier : aucun montant de vente servi
        (prix, réglé, reste, avertissements chiffrés) et aucun geste
        d'écriture — il n'écrit pas ce chantier (hors portée d'écriture de
        la fiche) ; la route d'émission le refuse. Le Directeur voit tout."""
        from apps.installations.models import Intervention
        from apps.roles.permissions_registre import (
            DIRECTEUR_PERMISSIONS, TECHNICIEN_PERMISSIONS)
        self.v.payer('10000')

        def compte(nom, permissions):
            role = Role.objects.create(company=self.v.company, nom=nom,
                                       permissions=list(permissions))
            return User.objects.create_user(
                username=f'ctr-{nom}-{self.v.company.pk}', password='x',
                company=self.v.company, role=role)
        technicien = compte('Technicien', TECHNICIEN_PERMISSIONS)
        directeur = compte('Directeur', DIRECTEUR_PERMISSIONS)
        Intervention.objects.create(
            company=self.v.company, installation=self.v.chantier,
            type_intervention='pose', created_by=self.v.user,
            technicien=technicien)
        montants = ('prix_ttc', 'regle_ttc', 'reste_ttc')
        gestes = ('peut_modifier', 'peut_emettre', 'peut_signer',
                  'peut_rouvrir', 'peut_envoyer')
        r = api(technicien).get(DOSSIER.format(self.v.chantier.pk))
        self.assertEqual(r.status_code, 200)
        for cle in montants:
            self.assertIsNone(r.data[cle], cle)
        self.assertFalse(any(a[g] for a in r.data['actes'] for g in gestes))
        # ACTR63 : le seul avertissement servi est l'étape, sans montant.
        dits = [(a['type'], d) for a in r.data['actes']
                for d in a['avertissements']]
        self.assertEqual([t for t, _d in dits], ['pv_reception'])
        self.assertIn('pas encore « Installé »', dits[0][1])
        self.assertNotIn('DH', json.dumps(r.data, ensure_ascii=False))
        brouillon = next(a for a in r.data['actes']
                         if a['statut'] == T.BROUILLON)
        self.assertEqual(api(technicien).post(
            ACTE.format(brouillon['id']) + 'emettre/').status_code, 403)
        r = api(directeur).get(DOSSIER.format(self.v.chantier.pk))
        self.assertEqual(r.status_code, 200)
        self.assertTrue(all(r.data[cle] for cle in montants))
        self.assertTrue(any(a['peut_modifier'] for a in r.data['actes']))


# Rejeu 3, R1/R2 — D-ACAL-165 sur le RENDU des actes : rôle × sortie.
def _pose_fixee(chantier):
    from apps.installations.selectors_recette import date_de_pose_pour_acte
    return date_de_pose_pour_acte(chantier)[0] is not None


class MontantsDesActesParRoleTests(TestCase):
    """Aucun rendu d'acte à montants (contenu JSON, éditeur, PDF, lien remis
    au client, échéances) à qui ne voit pas les prix de vente : 403 en
    clair ; le Directeur et le responsable gardent tout ; les droits
    d'écriture du registre ne bougent pas ; la page publique du client est
    inchangée ; une autre société reste à 404."""

    FAUX_PDF = b'%PDF-1.4 acte temoin'
    MESSAGE = ("Ce document porte des montants : il n'est pas visible avec "
               "votre profil.")

    def setUp(self):
        # Imports locaux : test_contrats_api est un fichier mur.
        from django.contrib.auth import get_user_model

        from apps.documents.tests.test_contrats_dossier import Vente
        from apps.installations.models import Installation, Intervention
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            DIRECTEUR_PERMISSIONS, RESPONSABLE_PERMISSIONS,
            TECHNICIEN_PERMISSIONS)
        self.v = Vente(self)
        self.v.payer('10000')

        def compte(nom, permissions):
            role = Role.objects.create(company=self.v.company, nom=nom,
                                       permissions=list(permissions))
            return get_user_model().objects.create_user(
                username=f'mnt-{nom}-{self.v.company.pk}', password='x',
                company=self.v.company, role=role)
        self.directeur = compte('Directeur', DIRECTEUR_PERMISSIONS)
        self.responsable = compte('Responsable', RESPONSABLE_PERMISSIONS)
        self.affecte = compte('Technicien', TECHNICIEN_PERMISSIONS)
        self.tech_resp = compte('Technicien2', TECHNICIEN_PERMISSIONS)
        Intervention.objects.create(
            company=self.v.company, installation=self.v.chantier,
            type_intervention='pose', created_by=self.v.user,
            technicien=self.affecte)
        Installation.objects.filter(pk=self.v.chantier.pk).update(
            technicien_responsable=self.tech_resp, created_by=self.responsable)

    def test_pv_de_reception_imprime_les_reserves_ouvertes_du_chantier(self):
        """Tour 3 — 2 réserves ouvertes + 1 levée + 1 retirée : le contenu
        VIVANT du PV porte 2 lignes et ``avec_reserves`` ; sans réserve
        ouverte, liste vide et aucune marque. Un acte figé ne recalcule rien."""
        from django.utils import timezone

        from apps.documents.contrats import types as T
        from apps.documents.contrats.contenu import construire_contenu, contenu_de
        from apps.installations.models import Reserve
        acte = self.v.acte(T.RECEPTION)
        vide = construire_contenu(acte)
        self.assertEqual(vide['reserves'], [])
        self.assertEqual(vide['reserves_chantier'], [])
        self.assertNotIn('avec_reserves', vide['reception'])
        # Critique tour 3 (S8) — acte de livraison sans pose fixée.
        livraison = construire_contenu(self.v.acte(T.LIVRAISON, T.RESTE_A_REGLER))['livraison']
        if not _pose_fixee(self.v.chantier):
            self.assertEqual(livraison['suite'], 'Date de pose à convenir')

        def reserve(texte, **kw):
            return Reserve.objects.create(
                company=self.v.company, installation=self.v.chantier,
                description=texte, **kw)
        goulotte = reserve('Goulotte à refixer côté nord')
        reserve('Étiquette du coffret manquante')
        reserve('Tuile remplacée', statut=Reserve.Statut.RESOLUE)
        reserve('Saisie par erreur', retiree_le=timezone.now())
        contenu = construire_contenu(acte)
        self.assertEqual(len(contenu['reserves']), 2, contenu['reserves'])
        self.assertTrue(contenu['reserves'][0].startswith('Goulotte à refixer côté nord'))
        self.assertTrue(contenu['reserves'][1].startswith('Étiquette du coffret manquante'))
        self.assertIs(contenu['reception']['avec_reserves'], True)
        # Le PV IMPRIME la réserve (zone du bloquant B1) : HTML du document.
        imprime = html_de(contenu)
        self.assertIn('Goulotte à refixer côté nord', imprime)
        self.assertIn('Étiquette du coffret manquante', imprime)
        self.assertNotIn('Tuile remplacée', imprime)
        # Une réserve écrite à la main qui finit par une date entre parenthèses.
        ECRITE = 'Tableau AC à étiqueter (à faire avant le 15/01/2027)'
        # Critique tour 3 (S2) — l'éditeur a ENREGISTRÉ la liste servie comme
        # texte manuel, plus une ligne écrite à la main ; la goulotte est
        # levée ensuite : elle sort du PV, la ligne écrite reste, à part.
        from apps.documents.models import ActeContractuel
        from apps.documents.contrats.contenu import personnaliser
        garde = personnaliser(acte, {'reserves': [
            *contenu['reserves'], ECRITE]})
        self.assertEqual(garde['reserves'], [ECRITE])
        ActeContractuel.objects.filter(pk=acte.pk).update(surcharges=garde)
        Reserve.objects.filter(pk=goulotte.pk).update(statut=Reserve.Statut.RESOLUE)
        acte.refresh_from_db()
        relu = construire_contenu(acte)
        self.assertEqual(len(relu['reserves_chantier']), 1, relu)
        self.assertIs(relu['reception']['reserves_datees'], False)
        self.assertTrue(relu['reserves_chantier'][0].startswith('Étiquette du coffret'))
        self.assertEqual(relu['reserves_ecrites'], [ECRITE])
        self.assertEqual(relu['reserves'], relu['reserves_chantier'] + relu['reserves_ecrites'])
        imprime = html_de(relu)
        self.assertIn(ECRITE, imprime)
        self.assertIn('Étiquette du coffret manquante', imprime)
        self.assertNotIn('Goulotte à refixer', imprime)  # levée : sortie du PV
        # M3 — PV arabe : les réserves s'impriment en français, c'est dit.
        from apps.documents.contrats.contenu import _avertissements_arabe
        self.assertTrue(any('réserves' in a for a in _avertissements_arabe(acte, None)))
        ActeContractuel.objects.filter(pk=acte.pk).update(
            statut=T.EMIS, contenu={**vide, 'reserves': []})
        acte.refresh_from_db()
        self.assertEqual(contenu_de(acte)['reserves'], [])  # figé : inchangé

    def _api(self, user):
        from apps.documents.tests.test_contrats_api import api
        return api(user)

    def _actes(self):
        from apps.documents.models import ActeContractuel
        return list(ActeContractuel.objects.filter(chantier=self.v.chantier))

    def _sorties(self, user, acte):
        from unittest import mock

        from apps.documents.contrats import services as S
        from apps.documents.tests.test_contrats_api import ACTE
        a = self._api(user)
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=self.FAUX_PDF), \
                mock.patch.object(S, '_deposer_langue'):
            return {'acte': a.get(ACTE.format(acte.pk)),
                    'acte_ar': a.get(ACTE.format(acte.pk), {'langue': 'ar'}),
                    'pdf': a.get(ACTE.format(acte.pk) + 'pdf/'),
                    'pdf_ar': a.get(ACTE.format(acte.pk) + 'pdf/',
                                    {'langue': 'ar'})}

    def test_avec_le_droit_des_prix_tout_est_servi(self):
        from apps.documents.tests.test_contrats_api import DOSSIER
        for user in (self.directeur, self.responsable):
            r = self._api(user).get(DOSSIER.format(self.v.chantier.pk))
            self.assertEqual(r.status_code, 200)
            self.assertTrue(r.data['prix_ttc'])
            self.assertTrue(all(a['lisible'] for a in r.data['actes']))
            for acte in self._actes():
                with self.subTest(user=user.username, acte=acte.type):
                    s = self._sorties(user, acte)
                    self.assertEqual(s['acte'].status_code, 200)
                    contenu = s['acte'].data['contenu']
                    self.assertTrue(contenu['prix']['total_ttc'])
                    self.assertTrue(contenu['echeancier'][0]['montant_ttc'])
                    self.assertEqual(s['acte_ar'].status_code, 200)
                    self.assertEqual(s['pdf'].status_code, 200)
                    self.assertEqual(s['pdf'].content, self.FAUX_PDF)
                    self.assertEqual(s['pdf_ar'].status_code, 200)

    def test_sans_le_droit_aucun_rendu_d_acte_a_montants(self):
        from apps.documents.contrats import types as T
        from apps.documents.tests.test_contrats_api import DOSSIER
        self.assertEqual(T.TYPES_A_MONTANTS, frozenset(T.TYPES))
        # D-CHL5-18 : livraison et réception se lisent sans montant (voir
        # les tests D-CHL5-18 ci-dessous) ; contrat et quitus restent fermés.
        fermes = (T.CONTRAT, T.CLOTURE)
        for user in (self.affecte, self.tech_resp):
            r = self._api(user).get(DOSSIER.format(self.v.chantier.pk))
            self.assertEqual(r.status_code, 200)
            self.assertIsNone(r.data['prix_ttc'])
            for a in r.data['actes']:
                self.assertEqual(a['lisible'], a['type'] not in fermes)
                self.assertEqual(a['sans_montant'], a['type'] not in fermes)
            self.assertFalse(any(a['document_ged_id']
                                 for a in r.data['actes']))
            self.assertNotIn('DH', json.dumps(r.data, ensure_ascii=False))
            for acte in [a for a in self._actes() if a.type in fermes]:
                for sortie, rep in self._sorties(user, acte).items():
                    with self.subTest(user=user.username, acte=acte.type,
                                      sortie=sortie):
                        self.assertEqual(rep.status_code, 403)
                        self.assertEqual(rep.data['detail'], self.MESSAGE)
                        self.assertNotIn(b'%PDF', rep.content)

    def test_aucun_geste_sur_un_acte_illisible_403_meme_phrase(self):
        """Rejeu direct 4 R2 — le technicien responsable garde son droit
        d'écriture du registre (ACHT1426, non touché), mais aucun geste
        n'est annoncé (tous les ``peut_*`` à false) ni accepté (403, phrase
        de la lecture) sur un acte à montants qu'il ne lit pas : PATCH,
        émettre, régénérer, rouvrir, signer, marquer signé, remettre au
        client ; rien n'est écrit. Le Directeur garde tout."""
        from apps.documents.contrats import types as T
        from apps.documents.tests.test_contrats_api import (
            ACTE, DOSSIER, figer)
        gestes = ('peut_modifier', 'peut_emettre', 'peut_signer',
                  'peut_rouvrir', 'peut_envoyer')
        r = self._api(self.tech_resp).get(DOSSIER.format(self.v.chantier.pk))
        self.assertEqual(r.status_code, 200)
        # D-CHL5-18 : les gestes de la livraison et de la réception lui
        # reviennent (version sans montant), jamais l'éditeur.
        self.assertFalse(any(a[g] for a in r.data['actes'] for g in gestes
                             if a['type'] in (T.CONTRAT, T.CLOTURE)))
        self.assertFalse(any(a['peut_modifier'] for a in r.data['actes']))
        r = self._api(self.directeur).get(DOSSIER.format(self.v.chantier.pk))
        self.assertTrue(any(a['peut_modifier'] for a in r.data['actes']))
        contrat = next(a for a in self._actes() if a.type == T.CONTRAT)
        livraison = figer(next(a for a in self._actes()
                               if a.type == T.CLOTURE), T.EMIS)
        version = livraison.version
        a = self._api(self.tech_resp)
        reponses = {
            'patch': a.patch(ACTE.format(contrat.pk), {'surcharges': {
                'conditions_particulieres': 'Accès nord.'}}, format='json'),
            'emettre': a.post(ACTE.format(contrat.pk) + 'emettre/'),
            'regenerer': a.post(ACTE.format(livraison.pk) + 'regenerer/'),
            'rouvrir': a.post(ACTE.format(livraison.pk) + 'rouvrir/'),
            'signer': a.post(ACTE.format(livraison.pk) + 'signer/', {},
                             format='json'),
            'patch_livraison': a.patch(
                ACTE.format(next(x for x in self._actes()
                                 if x.type == T.LIVRAISON).pk),
                {'surcharges': {'conditions_particulieres': 'Accès nord.'}},
                format='json'),
            'marquer_signe': a.post(ACTE.format(livraison.pk)
                                    + 'marquer-signe/', {'signataire_nom':
                                                         'Omar Tazi'},
                                    format='json'),
            'whatsapp': a.post(ACTE.format(livraison.pk) + 'whatsapp/'),
        }
        for geste, rep in reponses.items():
            with self.subTest(geste=geste):
                self.assertEqual(rep.status_code, 403, rep.data)
                self.assertEqual(rep.data['detail'], self.MESSAGE)
        contrat.refresh_from_db()
        livraison.refresh_from_db()
        self.assertEqual(contrat.statut, T.BROUILLON)
        self.assertFalse(contrat.surcharges)
        self.assertEqual((livraison.statut, livraison.version),
                         (T.EMIS, version))
        self.assertFalse(livraison.signataire_nom)
        r = self._api(self.directeur).patch(
            ACTE.format(contrat.pk),
            {'surcharges': {'conditions_particulieres': 'Accès nord.'}},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        r = self._api(self.directeur).post(ACTE.format(livraison.pk)
                                           + 'whatsapp/')
        self.assertEqual(r.status_code, 200, r.data)

    def test_pdf_fige_en_ged_jamais_servi_sans_le_droit_des_prix(self):
        """Rejeu direct 4, chemin non essayé (a) — le PDF figé d'un acte émis,
        rangé en GED, n'est servi par la GED (liste, détail, version,
        aperçu) qu'à qui voit les prix de vente ; le technicien ne l'obtient
        pas, même quand l'auteur du dépôt est dans sa portée (pair de même
        superviseur, portée « équipe » du rôle Technicien)."""
        from apps.documents.builders import GED_CABINET_CHANTIERS
        from apps.documents.contrats import services as S
        from apps.documents.contrats import types as T
        from apps.ged import services as ged_services
        from apps.ged.models import DocumentVersion
        from apps.documents.tests.test_contrats_api import figer
        contrat = figer(self.v.acte(T.CONTRAT), T.EMIS)
        type(self.affecte).objects.filter(
            pk__in=(self.affecte.pk, self.responsable.pk)).update(
                supervisor=self.directeur)
        self.affecte.refresh_from_db()
        document, _ = ged_services.deposit_document(
            company=self.v.company, nom=f'Contrat {contrat.reference}',
            source_type=S.source_ged(contrat), source_id=contrat.pk,
            file_key='attachments/acte-temoin.pdf', mime='application/pdf',
            filename='acte.pdf', cabinet_nom=GED_CABINET_CHANTIERS,
            folder_nom=self.v.chantier.reference, created_by=self.responsable,
            versionner_si_modifie=True)
        version = DocumentVersion.objects.filter(document=document).first()
        # Témoin : un document SANS montant du même auteur reste visible.
        temoin = type(document).objects.create(
            company=self.v.company, folder=document.folder, nom='Plan toiture',
            created_by=self.responsable)
        base = '/api/django/ged/'
        tech, directeur = self._api(self.affecte), self._api(self.directeur)

        def ids(rep):
            data = rep.data.get('results', rep.data) if isinstance(
                rep.data, dict) else rep.data
            return {d['id'] for d in data}
        r = directeur.get(f'{base}documents/')
        self.assertEqual(r.status_code, 200)
        self.assertIn(document.pk, ids(r))
        r = tech.get(f'{base}documents/')
        self.assertEqual(r.status_code, 200)
        self.assertNotIn(document.pk, ids(r))
        self.assertIn(temoin.pk, ids(r))
        for url in (f'{base}documents/{document.pk}/',
                    f'{base}versions/{version.pk}/',
                    f'{base}versions/{version.pk}/apercu/'):
            with self.subTest(url=url):
                self.assertEqual(tech.get(url).status_code, 404)
        r = tech.get(f'{base}versions/', {'document': document.pk})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(ids(r), set())

    def test_page_publique_et_autre_societe_inchangees(self):
        from unittest import mock

        from rest_framework.test import APIClient

        from apps.documents.contrats import liens as L
        from apps.documents.contrats import services as S
        from apps.documents.contrats import types as T
        from apps.documents.tests.test_contrats_api import (
            ACTE, DOSSIER, figer, jeton_de)
        from apps.documents.tests.test_contrats_dossier import Vente
        contrat = figer(self.v.acte(T.CONTRAT), T.EMIS)
        # Le lien public ne naît QUE chez un profil qui lit les montants.
        for user in (self.affecte, self.tech_resp):
            with self.subTest(lien_refuse=user.username):
                refus = self._api(user).post(ACTE.format(contrat.pk)
                                             + 'whatsapp/')
                self.assertEqual(refus.status_code, 403)
                self.assertNotIn('url', refus.data)
        r = self._api(self.directeur).post(ACTE.format(contrat.pk)
                                           + 'whatsapp/')
        self.assertEqual(r.status_code, 200, r.data)
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=self.FAUX_PDF), \
                mock.patch.object(S, '_deposer_langue'):
            p = APIClient().get(L.CHEMIN_PUBLIC.format(
                jeton=jeton_de(r.data['url'])))
        self.assertEqual(p.status_code, 200)
        self.assertEqual(p.content, self.FAUX_PDF)
        autre = Vente(self)
        a = self._api(self.directeur)
        acte = autre.acte(T.CONTRAT)
        for url in (DOSSIER.format(autre.chantier.pk), ACTE.format(acte.pk),
                    ACTE.format(acte.pk) + 'pdf/'):
            with self.subTest(url=url):
                self.assertEqual(a.get(url).status_code, 404)

    # ── D-CHL5-18 : livraison et réception, version sans montant ────────────
    def _sans_montant_lu(self, texte, langue, contenu=None):
        self.assertEqual(montants_lus(texte, langue, contenu), [])

    def test_d_chl5_18_json_et_pdf_sans_montant_directeur_inchange(self):
        """Le technicien lit livraison (deux variantes) et réception, fr et
        ar, JSON et PDF : aucun montant ; le Directeur lit la version à
        montants, inchangée ; l'éditeur reste fermé au technicien."""
        from apps.documents.contrats import types as T
        from apps.documents.tests.test_contrats_api import ACTE
        tech, directeur = self._api(self.tech_resp), self._api(self.directeur)
        actes = [a for a in self._actes() if a.type in T.TYPES_SANS_MONTANT]
        self.assertEqual(len(actes), 3)
        for acte, langue in itertools.product(actes, T.LANGUES):
            with self.subTest(acte=acte.type, variante=acte.variante,
                              langue=langue):
                r = tech.get(ACTE.format(acte.pk), {'langue': langue})
                self.assertEqual(r.status_code, 200)
                self.assertTrue(r.data['lisible'] and r.data['sans_montant'])
                self.assertFalse(r.data['peut_modifier'])
                contenu = r.data['contenu']
                for cle in T.SECTIONS_MONETAIRES:
                    self.assertNotIn(cle, contenu)
                self._sans_montant_lu(json.dumps(r.data, ensure_ascii=False),
                                      langue, contenu)
                pdf = tech.get(ACTE.format(acte.pk) + 'pdf/',
                               {'langue': langue})
                self.assertEqual(pdf.status_code, 200)
                self._sans_montant_lu(texte_pdf(pdf.content)[1], langue,
                                      contenu)
                d = directeur.get(ACTE.format(acte.pk), {'langue': langue})
                self.assertFalse(d.data['sans_montant'])
                self.assertTrue(d.data['contenu']['prix']['total_ttc'])

    def _lien(self, client, acte, langue):
        from apps.documents.contrats import liens as L
        from apps.documents.tests.test_contrats_api import ACTE, jeton_de
        r = client.post(ACTE.format(acte.pk) + 'whatsapp/',
                        {'langue': langue}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        return L.CHEMIN_PUBLIC.format(jeton=jeton_de(r.data['url']))

    def test_d_chl5_18_emis_remis_et_signe_par_le_lien_sans_montant(self):
        """Émise par le technicien, la réception est figée sans montant ; son
        lien (page, PDF fr et ar) n'en montre aucun ; le client la signe
        depuis ce lien : le PDF signé n'en porte aucun."""
        from unittest import mock

        from rest_framework.test import APIClient

        from apps.documents.contrats import services as S
        from apps.documents.contrats import types as T
        from apps.documents.tests.test_contrats_api import ACTE
        from apps.documents.tests.test_contrats_dossier import SIG
        tech, public = self._api(self.tech_resp), APIClient()
        reception = self.v.acte(T.RECEPTION)
        with mock.patch.object(S, '_deposer_langue', return_value=[]):
            # ACHT1428 — avant l'étape « Installé », l'émission du PV de
            # réception est refusée en mots clairs (jamais marquée passable
            # outre pour un technicien) et l'acte reste un brouillon.
            r = tech.post(ACTE.format(reception.pk) + 'emettre/')
            self.assertEqual(r.status_code, 409, r.data)
            self.assertEqual(r.data['code'], T.CODE_ETAT)
            self.assertIn("le chantier est à l'étape « Signé »",
                          r.data['detail'])
            self.assertIn('« Installé »', r.data['detail'])
            self.assertNotIn('passe_outre', r.data)
            reception.refresh_from_db()
            self.assertEqual(reception.statut, T.BROUILLON)
            type(self.v.chantier).objects.filter(
                pk=self.v.chantier.pk).update(statut='installe')
            r = tech.post(ACTE.format(reception.pk) + 'emettre/')
            self.assertEqual(r.status_code, 200, r.data)
            self.assertTrue(r.data['sans_montant'] and r.data['peut_envoyer'])
            reception.refresh_from_db()
            self.assertTrue(reception.sans_montant)
            self.assertTrue(S.source_ged(reception).endswith('_sans_montant'))
            for contenu in (reception.contenu, reception.contenu_ar):
                self.assertTrue(contenu['sans_montant'])
                self.assertNotIn('prix', contenu)
            for langue in T.LANGUES:
                with self.subTest(langue=langue):
                    lien = self._lien(tech, reception, langue)
                    etat = public.get(lien + 'etat/')
                    self.assertEqual(etat.status_code, 200)
                    self._sans_montant_lu(
                        json.dumps(etat.data, ensure_ascii=False), langue)
                    pdf = public.get(lien)
                    self.assertEqual(pdf.status_code, 200)
                    self._sans_montant_lu(texte_pdf(pdf.content)[1], langue,
                                          reception.contenu)
            lien = self._lien(tech, reception, 'fr')
            r = public.post(lien + 'signer/', {
                'signataire_nom': 'Youssef EXEMPLE', 'signature_client': SIG,
                'consentement': True,
                'empreinte': public.get(lien + 'etat/').data['empreinte']},
                format='json')
            self.assertEqual(r.status_code, 200, r.data)
        reception.refresh_from_db()
        self.assertEqual(reception.statut, T.SIGNE)
        self.assertEqual(reception.preuve['empreinte_sha256'],
                         r.data['empreinte'])
        for langue in T.LANGUES:
            _n, texte = texte_pdf(S.pdf_de_l_acte(reception, langue,
                                                  deposer=False))
            self._sans_montant_lu(texte, langue, reception.contenu)

    def test_d_chl5_18_acte_du_bureau_remis_signe_puis_regenere(self):
        """Une livraison émise par le bureau (à montants) : le lien du
        technicien l'ouvre sans montant, celui du Directeur avec ; signée par
        le technicien, elle est signée sans montant ; régénérée par le
        bureau, la version à montants revient en vigueur."""
        from unittest import mock

        from rest_framework.test import APIClient

        from apps.documents.contrats import services as S
        from apps.documents.contrats import types as T
        from apps.documents.tests.test_contrats_api import ACTE, figer
        tech, directeur = self._api(self.tech_resp), self._api(self.directeur)
        livraison = figer(next(a for a in self._actes()
                               if a.variante == T.RESTE_A_REGLER), T.EMIS)
        with mock.patch.object(S, '_deposer_langue', return_value=[]):
            for langue in T.LANGUES:
                with self.subTest(langue=langue):
                    sm = APIClient().get(self._lien(tech, livraison, langue))
                    self._sans_montant_lu(texte_pdf(sm.content)[1], langue,
                                          livraison.contenu)
                    avec = APIClient().get(self._lien(directeur, livraison,
                                                      langue))
                    self.assertTrue(montants_lus(texte_pdf(avec.content)[1],
                                                 langue, livraison.contenu))
            r = directeur.post(ACTE.format(livraison.pk) + 'regenerer/')
            self.assertEqual(r.status_code, 200, r.data)
            livraison.refresh_from_db()
            self.assertFalse(livraison.sans_montant)
            self.assertTrue(livraison.contenu['prix']['total_ttc'])
            r = tech.post(ACTE.format(livraison.pk) + 'marquer-signe/',
                          {'signataire_nom': 'Omar Tazi',
                           'version': livraison.version}, format='json')
            self.assertEqual(r.status_code, 200, r.data)
        livraison.refresh_from_db()
        self.assertEqual(livraison.statut, T.SIGNE)
        self.assertTrue(livraison.sans_montant)
        self.assertNotIn('prix', livraison.contenu)
        self._sans_montant_lu(texte_pdf(S.pdf_de_l_acte(
            livraison, 'ar', deposer=False))[1], 'ar', livraison.contenu)

    def test_d_chl5_18_ged_refus_chiffres_et_autre_societe(self):
        """GED : le PDF d'un acte émis sans montant est visible du
        technicien, celui à montants reste caché ; un refus d'émission qui
        chiffre la vente lui est servi sans chiffre ; une autre société
        reste à 404."""
        from types import SimpleNamespace

        from apps.documents.builders import GED_CABINET_CHANTIERS
        from apps.documents.contrats import services as S
        from apps.documents.contrats import types as T
        from apps.documents.tests.test_contrats_api import ACTE, figer
        from apps.documents.tests.test_contrats_dossier import Vente
        from apps.documents.views_contrats import _erreur
        from apps.ged import services as ged_services
        avec = figer(self.v.acte(T.RECEPTION), T.EMIS)
        sans = figer(next(a for a in self._actes()
                          if a.variante == T.RESTE_A_REGLER), T.EMIS,
                     sans_montant=True)
        documents = {}
        for acte in (avec, sans):
            documents[acte.pk], _ = ged_services.deposit_document(
                company=self.v.company, nom=acte.reference,
                source_type=S.source_ged(acte), source_id=acte.pk,
                file_key=f'attachments/acte-{acte.pk}.pdf',
                mime='application/pdf', filename='acte.pdf',
                cabinet_nom=GED_CABINET_CHANTIERS,
                folder_nom=self.v.chantier.reference,
                created_by=self.responsable, versionner_si_modifie=True)
        type(self.affecte).objects.filter(
            pk__in=(self.affecte.pk, self.responsable.pk)).update(
                supervisor=self.directeur)
        tech = self._api(self.affecte)
        r = tech.get('/api/django/ged/documents/')
        self.assertEqual(r.status_code, 200)
        vus = {d['id'] for d in r.data.get('results', r.data)}
        self.assertIn(documents[sans.pk].pk, vus)
        self.assertNotIn(documents[avec.pk].pk, vus)
        r = tech.get(f'/api/django/ged/documents/{documents[avec.pk].pk}/')
        self.assertEqual(r.status_code, 404)
        exc = S.ErreurActe(T.CODE_SOLDE_NON_REGLE,
                           'Le prix : 5 000,00 DH restent dus.')
        for user, chiffre in ((self.tech_resp, False), (self.directeur, True)):
            corps = _erreur(exc, SimpleNamespace(user=user)).data
            self.assertEqual(bool(MONTANT_IMPRIME.search(corps['detail'])),
                             chiffre)
        autre = Vente(self)
        for acte in autre.actes().filter(type__in=T.TYPES_SANS_MONTANT):
            for url in (ACTE.format(acte.pk), ACTE.format(acte.pk) + 'pdf/'):
                with self.subTest(url=url):
                    self.assertEqual(
                        self._api(self.tech_resp).get(url).status_code, 404)
