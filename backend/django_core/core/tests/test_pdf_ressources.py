"""Le moteur de PDF n'ouvre, pour un modèle écrit par un utilisateur, ni fichier
du serveur ni adresse du réseau : seules les images incluses se chargent."""
import base64
import os
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from io import BytesIO

from django.test import SimpleTestCase
from PIL import Image

from core.pdf import compter_pages_html, composer_html, render_pdf

MARQUE = b'NE-DOIT-PAS-SORTIR'


class RessourcesExternesTests(SimpleTestCase):
    def setUp(self):
        self.demandes = demandes = []

        class Interne(BaseHTTPRequestHandler):
            def do_GET(self):
                demandes.append(self.path)
                self.send_response(200)
                self.end_headers()
                self.wfile.write(MARQUE)

            def log_message(self, *args):
                pass

        serveur = HTTPServer(('127.0.0.1', 0), Interne)
        threading.Thread(target=serveur.serve_forever, daemon=True).start()
        self.addCleanup(serveur.server_close)
        self.addCleanup(serveur.shutdown)
        fichier = tempfile.NamedTemporaryFile(suffix='.txt', delete=False)
        fichier.write(MARQUE)
        fichier.close()
        self.addCleanup(os.unlink, fichier.name)
        self.adresses = (f'file://{fichier.name}', f'http://127.0.0.1:{serveur.server_port}/interne')

    def html(self):
        return '<p>corps</p>' + ''.join(
            f'<link rel="attachment" href="{a}"><link rel="stylesheet" href="{a}"><img src="{a}">'
            f'<div style="background:url({a})">x</div>' for a in self.adresses)

    def test_ni_fichier_du_serveur_ni_adresse_interne(self):
        import fitz
        document = fitz.open(stream=render_pdf(html=self.html()), filetype='pdf')
        self.assertEqual((document.embfile_count(), self.demandes), (0, []))
        self.assertIn('corps', document[0].get_text())
        compter_pages_html(self.html())
        composer_html(self.html())
        self.assertEqual(self.demandes, [])

    def test_une_image_incluse_s_imprime_toujours(self):
        import fitz
        octets = BytesIO()
        Image.new('RGB', (20, 20), 'red').save(octets, 'PNG')
        uri = 'data:image/png;base64,' + base64.b64encode(octets.getvalue()).decode()
        document = fitz.open(stream=render_pdf(html=f'<img src="{uri}">'), filetype='pdf')
        self.assertEqual(len(document[0].get_images()), 1)
