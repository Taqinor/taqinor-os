"""Le PDF d'un modèle écrit par un utilisateur n'ouvre ni fichier du serveur ni
adresse du réseau ; la mise en forme, les liens et les images incluses restent."""
import base64
import multiprocessing
import os
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from io import BytesIO

import fitz
from django.test import SimpleTestCase
from PIL import Image

from apps.ged.html_sans_ressource import css_sans_ressource, html_sans_ressource
from apps.ged.models import ModeleDocument
from apps.ged.services import rendre_modele


def image_incluse():
    octets = BytesIO()
    Image.new('RGB', (20, 20), 'red').save(octets, 'PNG')
    return 'data:image/png;base64,' + base64.b64encode(octets.getvalue()).decode()


class RessourcesDUnModeleTests(SimpleTestCase):
    def setUp(self):
        self.demandes = demandes = []

        class Interne(BaseHTTPRequestHandler):
            def do_GET(self):
                demandes.append(self.path)
                self.send_response(200)
                self.end_headers()
                self.wfile.write(b'contenu interne')

            def log_message(self, *args):
                pass

        serveur = HTTPServer(('127.0.0.1', 0), Interne)
        threading.Thread(target=serveur.serve_forever, daemon=True).start()
        self.addCleanup(serveur.server_close)
        self.addCleanup(serveur.shutdown)
        self.http = f'http://127.0.0.1:{serveur.server_port}'
        fichier = tempfile.NamedTemporaryFile(suffix='.txt', delete=False)
        fichier.write(b'contenu du serveur')
        fichier.close()
        self.addCleanup(os.unlink, fichier.name)
        self.fichier = f'file://{fichier.name}'

    def rendu(self, corps, contexte=None, **champs):
        return fitz.open(stream=rendre_modele(
            ModeleDocument(nom='M', corps_html=corps, **champs), contexte or {}), filetype='pdf')

    def test_aucune_ecriture_ne_fait_ouvrir_une_adresse(self):
        u = self.http
        svg = base64.b64encode(
            f'<svg xmlns="http://www.w3.org/2000/svg"><image href="{u}/imbrique"/></svg>'.encode()).decode()
        ecritures = [
            f'<img src="{u}/1">', f'<IMG SRC=\'{u}/2\'>', f'<img src={u}/3 />',
            f'<link rel=stylesheet href="{u}/4">', f'<link rel=attachment href="{u}/5">',
            f'<a rel=attachment href="{u}/6">x</a>', f'<style>@import "{u}/7";</style>',
            f'<style>@\\69mport "{u}/8";</style>', f'<p style="background:url({u}/9)">x</p>',
            f'<p style="background:\\75\\72\\6c({u}/10)">x</p>', f'<p style="background:\\75 rl(\'{u}/11\')">x</p>',
            f'<p style="background:u\\rl({u}/12)">x</p>', f'<p style="background:&#117;rl({u}/13)">x</p>',
            f'<svg width=9 height=9><style>p{{background:&#117;rl({u}/14)}}</style></svg><p>x</p>',
            f'<svg width=9 height=9><image width=9 height=9 href="{u}/15"/></svg>',
            f'<svg width=9 height=9><image width=9 height=9 xlink:href="{u}/16"/></svg>',
            f'<svg width=9 height=9><use href="{u}/17#a"/></svg>',
            f'<object data="{u}/18"></object><embed src="{u}/19">',
            f'<style>@font-face{{font-family:f;src:url({u}/20)}}p{{font-family:f}}</style><p>x</p>',
            f'<style>p::before{{content:attr(data-x url)}}</style><p data-x="{u}/21">x</p>',
            f'<textarea><img src="</textarea><img src={u}/22>"></textarea>',
            f'<style/>p{{background:url({u}/23)}}</style><p>x</p>',
            f'<!-- > --><!--><img src="{u}/24">-->', f'<base href="{u}/"><img src="25">',
            f'<title><style></title><img src="{u}/26"></style>', f'<img src="data:image/svg+xml;base64,{svg}">',
            f'<p style="background:u/**/rl({u}/27);background:url(/**/{u}/28)">x</p>',
            f'<style>p{{background:url("#"),url({u}/29)}}</style><p>x</p>',
            f'<style>p{{list-style:image-set("{u}/30" 1x)}}</style><p>x</p>',
        ]
        for corps in ecritures:
            with self.subTest(corps=corps.replace(u, '')):
                self.assertEqual((self.rendu(corps).embfile_count(), self.demandes), (0, []))
                self.demandes.clear()
        self.rendu('<p>x</p>', sections=[{'titre': f'<img src="{u}/31">', 'corps_html': f'<img src="{u}/32">'}])
        self.rendu('<img src="{{ ou }}">', {'ou': f'{u}/33'})
        self.assertEqual(self.demandes, [])

    def test_un_fichier_du_serveur_n_entre_pas_dans_le_pdf(self):
        pdf = self.rendu(f'<link rel="attachment" href="{self.fichier}"><a rel="attachment" '
                         f'href="{self.fichier}">x</a><img src="{self.fichier}"><p>corps</p>')
        self.assertEqual(pdf.embfile_count(), 0)
        self.assertIn('corps', pdf[0].get_text())

    def test_la_mise_en_forme_les_liens_et_les_images_restent(self):
        pdf = self.rendu(
            '<style>td > b::before{content:"\\2022"}</style>'
            f'<p style="text-align:right">Bonjour {{{{ nom }}}} &amp; Cie, 5 &lt; 7 &eacute;t&#233;&nbsp;!</p>'
            '<table border="1"><tr><td colspan="2"><b>Total</b></td></tr></table>'
            f'<img src="{image_incluse()}"><div style="background:url({image_incluse()})">fond</div>'
            '<a href="https://example.com/page">le site</a>', {'nom': 'Élodie'})
        texte = pdf[0].get_text()
        for attendu in ('Bonjour Élodie & Cie, 5 < 7 été', '•Total', 'le site'):
            self.assertIn(attendu, texte)
        self.assertGreaterEqual(len(pdf[0].get_images()), 1)
        self.assertEqual([lien.get('uri') for lien in pdf[0].get_links()], ['https://example.com/page'])

    def test_une_image_incluse_se_reconnait_a_ses_octets(self):
        for genre, format_pil in (('png', 'PNG'), ('jpg', 'JPEG'), ('gif', 'GIF'), ('webp', 'WEBP')):
            octets = BytesIO()
            Image.new('RGB', (4, 4), 'red').save(octets, format_pil)
            code = base64.b64encode(octets.getvalue()).decode()
            for html in (f'<img src="data:image/{genre};base64,{code}">',
                         f'<p style="background:url(\'data:image/{genre};base64,{code}\')">x</p>'):
                with self.subTest(genre=genre, html=html[:6]):
                    self.assertIn(code, html_sans_ressource(html))
        for contenu in (b'', b'du texte', b'<p>une page</p>', b'%PDF-1.7', b'\x89PNG'):
            code = 'data:image/png;base64,' + base64.b64encode(contenu).decode()
            with self.subTest(contenu=contenu):
                self.assertEqual(html_sans_ressource(f'<img src="{code}">'), '<img>')
                self.assertEqual(css_sans_ressource(f'p{{background:url({code})}}'), 'p{background:none()}')

    def test_le_texte_du_client_s_imprime_tel_quel(self):
        pdf = self.rendu(
            '<style>p.a::before{content:"R&D "}</style><p class="a">un</p>'
            '<p>Dupont&Fils ?a=1&b=2 &#A &#B; &nbsp;fin</p>'
            '<p><![bad[x]]>section</p>')
        texte = pdf[0].get_text()
        for attendu in ('R&D un', 'Dupont&Fils ?a=1&b=2 &#A &#B;', 'section'):
            self.assertIn(attendu, texte)
        alt = '<img alt="C:\\temp (plan) /* a */ fin">'
        self.assertEqual(html_sans_ressource(alt), alt)
        self.assertEqual(html_sans_ressource('<a href="https://e.com/?a=1&b=2">x</a>'),
                         '<a href="https://e.com/?a=1&amp;b=2">x</a>')

    def test_une_police_du_serveur_ne_s_ouvre_pas(self):
        self.assertNotIn('local', css_sans_ressource('@font-face{font-family:f;src:local("DejaVu Sans")}'))

    def test_le_temps_de_lecture_suit_la_longueur(self):
        """Une longue suite de blancs ou d'ouvertures jamais fermées se lit d'un trait."""
        blancs = ' ' * 60_000
        for css in (f'url({blancs}data:{blancs}x', f'url({blancs}x', 'url(' * 30_000, 'url("' * 30_000,
                    f'src{blancs}x', 'attr(' + blancs, '\\75 ' * 30_000, '/*' * 30_000):
            with self.subTest(css=css[:12]):
                lecture = multiprocessing.get_context('fork').Process(target=css_sans_ressource, args=(css,))
                lecture.start()
                lecture.join(20)
                fini = lecture.exitcode == 0
                lecture.kill()
                self.assertTrue(fini)

    def test_un_modele_ordinaire_ne_change_pas(self):
        html = ('<!DOCTYPE html><html lang="fr"><body><h1>Titre</h1>'
                '<p class="a" style="color:#333;width:calc(1px + 2px)">Texte &nbsp;<br>suite</p></body></html>')
        self.assertEqual(html_sans_ressource(html), html)
        self.assertEqual(css_sans_ressource('a{transform:rotate(3deg)}'), 'a{transform:rotate(3deg)}')
