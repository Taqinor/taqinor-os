"""Réponses HTTP qui servent un fichier de la GED (aperçu, partage, signature)."""
from django.http import HttpResponse


def reponse_fichier(data, mime, disposition, nom, *, cadre=False, sandbox=True):
    """Octets d'un fichier, sous son nom. ``cadre`` : l'écran les affiche dans un
    cadre de NOTRE site (DT-15) ; sans lui, le « jamais en cadre » du réglage
    général laissait l'aperçu d'un PDF vide. ``sandbox`` : ADOC8."""
    resp = HttpResponse(data, content_type=mime)
    resp['Content-Disposition'] = f'{disposition}; filename="{nom}"'
    resp['X-Content-Type-Options'] = 'nosniff'
    if sandbox:
        resp['Content-Security-Policy'] = 'sandbox'
    if cadre and disposition == 'inline':
        resp['X-Frame-Options'] = 'SAMEORIGIN'
    return resp
