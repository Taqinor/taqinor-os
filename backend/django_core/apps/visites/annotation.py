"""AVIS44 — annotation des photos de visite (flèches, cercles, traits, texte).

L'annotation est une COUCHE vectorielle rangée sur ``VisiteMedia.annotation`` :
la photo d'origine (la pièce jointe) n'est jamais retouchée. Les coordonnées
sont des FRACTIONS de l'image (0 = bord gauche / haut, 1 = bord droit / bas) :
la même couche se pose sur une vignette, l'agrandissement de la revue bureau
et la vignette du compte rendu PDF, quelle que soit leur taille.

Forme stockée ::

    {"version": 1, "formes": [
        {"type": "fleche", "couleur": "rouge", "points": [[x, y], [x, y]]},
        {"type": "cercle", "couleur": "jaune", "points": [[x, y], [x, y]]},
        {"type": "trait",  "couleur": "blanc", "points": [[x, y], ...]},
        {"type": "texte",  "couleur": "rouge", "points": [[x, y]],
         "texte": "Fissure"}]}

``fleche`` va du premier point (queue) au second (pointe) ; ``cercle`` est
l'ellipse inscrite dans le rectangle de ses deux coins ; ``trait`` est un
tracé à main levée ; ``texte`` est posé à partir de son point (coin haut
gauche). Épaisseur et taille du texte sont des fractions de la LARGEUR de
l'image (``EPAISSEUR``, ``TAILLE_TEXTE``), identiques à l'écran.

Nouveau fichier car : la même validation sert l'action PATCH et la même
géométrie le dessin du compte rendu PDF — ni ``services.py`` (1 800 lignes)
ni ``compte_rendu.py`` (un gabarit de document) n'en sont le bon foyer.
"""
import math

VERSION = 1
TYPES = ('fleche', 'cercle', 'trait', 'texte')
#: Palette FERMÉE (nom → couleur) : un nom lisible plutôt qu'une couleur
#: libre — l'écran nomme chaque couleur, jamais un carré muet.
COULEURS = {
    'rouge': '#E11D48',
    'jaune': '#FACC15',
    'blanc': '#FFFFFF',
    'noir': '#111111',
    'bleu': '#2563EB',
}
COULEUR_PAR_DEFAUT = 'rouge'
MAX_FORMES = 100
MAX_POINTS_TRAIT = 400
MAX_TEXTE = 120
#: Fractions de la largeur de l'image (mêmes valeurs à l'écran).
EPAISSEUR = 0.008
TAILLE_TEXTE = 0.045
POINTE_FLECHE = 0.04


def _nombre(valeur):
    if isinstance(valeur, bool) or not isinstance(valeur, (int, float)):
        return None
    if not math.isfinite(valeur) or valeur < 0 or valeur > 1:
        return None
    return round(float(valeur), 4)


def _forme(brute, rang):
    """``(forme, None)`` propre, ``(None, message)`` qui nomme la forme
    fautive, ou ``(None, None)`` pour une forme conforme mais vide (ignorée).

    ``fleche`` / ``cercle`` gardent leur premier et dernier point, ``texte``
    son premier : tout corps conforme au schéma publié est accepté."""
    nom = f'Forme {rang}'
    if not isinstance(brute, dict):
        return None, f'{nom} : un objet est attendu.'
    genre = brute.get('type')
    if genre not in TYPES:
        return None, (f'{nom} : type inconnu « {genre} ». Types permis : '
                      + ', '.join(TYPES) + '.')
    couleur = brute.get('couleur') or COULEUR_PAR_DEFAUT
    if couleur not in COULEURS:
        return None, (f'{nom} : couleur inconnue « {couleur} ». Couleurs '
                      'permises : ' + ', '.join(COULEURS) + '.')
    points = brute.get('points')
    if not isinstance(points, list) or len(points) > MAX_POINTS_TRAIT:
        return None, (f'{nom} : une liste de 1 à {MAX_POINTS_TRAIT} points '
                      'est attendue.')
    propres = []
    for point in points:
        if not isinstance(point, (list, tuple)) or len(point) != 2:
            return None, f'{nom} : chaque point est une paire [x, y].'
        x, y = _nombre(point[0]), _nombre(point[1])
        if x is None or y is None:
            return None, (f'{nom} : coordonnées hors de la photo (entre 0 et '
                          '1 attendues).')
        propres.append([x, y])
    texte = brute.get('texte')
    if texte is not None and not isinstance(texte, str):
        return None, f'{nom} : le texte doit être une chaîne.'
    texte = (texte or '').strip()
    if '\x00' in texte:
        return None, f'{nom} : le caractère nul est interdit.'
    if len(texte) > MAX_TEXTE:
        return None, (f'{nom} : texte trop long ({len(texte)} caractères, '
                      f'{MAX_TEXTE} au plus).')
    # Forme conforme mais VIDE (un toucher sans glisser, un texte blanc) :
    # ignorée, jamais refusée — l'écran n'en envoie pas, rien à dessiner.
    if genre in ('fleche', 'cercle'):
        if len(propres) < 2 or propres[0] == propres[-1]:
            return None, None
        propres = [propres[0], propres[-1]]
    elif genre == 'trait':
        if len(propres) < 2:
            return None, None
    else:  # texte
        if not texte:
            return None, None
        propres = propres[:1]
    forme = {'type': genre, 'couleur': couleur, 'points': propres}
    if genre == 'texte':
        forme['texte'] = texte
    return forme, None


def valider(formes):
    """``(annotation | None, message | None)`` pour la liste ``formes``.

    Une liste vide (ou sans forme dessinable) EFFACE l'annotation (``None``
    stocké) ; tout défaut rend un
    message français qui nomme la forme fautive (400 nommant ``formes``).
    """
    if not isinstance(formes, list):
        return None, 'Une liste de formes est attendue.'
    if len(formes) > MAX_FORMES:
        return None, (f'Trop de formes ({len(formes)}, {MAX_FORMES} au plus '
                      'par photo).')
    propres = []
    for rang, brute in enumerate(formes, start=1):
        forme, message = _forme(brute, rang)
        if message:
            return None, message
        if forme is not None:
            propres.append(forme)
    if not propres:
        return None, None
    return {'version': VERSION, 'formes': propres}, None


def enregistrer(media, annotation):
    """Écrit la couche sur le média — seule écriture de ``annotation``."""
    media.annotation = annotation
    media.save(update_fields=['annotation'])


def _pointe(depart, arrivee, longueur):
    """Les deux branches de la pointe d'une flèche (en pixels)."""
    angle = math.atan2(arrivee[1] - depart[1], arrivee[0] - depart[0])
    return [(arrivee[0] - longueur * math.cos(angle + sens * math.pi / 6),
             arrivee[1] - longueur * math.sin(angle + sens * math.pi / 6))
            for sens in (-1, 1)]


def _police(taille):
    from PIL import ImageFont

    try:
        return ImageFont.load_default(size=taille)
    except TypeError:  # Pillow < 10.1 : police bitmap fixe
        return ImageFont.load_default()


def dessiner(image, annotation):
    """Pose la couche sur une image Pillow (RGB) — pour la vignette du compte
    rendu PDF, jamais pour l'original. Une annotation illisible est ignorée."""
    from PIL import ImageDraw

    formes = (annotation or {}).get('formes') if isinstance(annotation, dict) else None
    if not formes:
        return image
    largeur, hauteur = image.size
    trait = max(2, round(EPAISSEUR * largeur))
    crayon = ImageDraw.Draw(image)
    for forme in formes:
        try:
            couleur = COULEURS.get(forme.get('couleur'), COULEURS[COULEUR_PAR_DEFAUT])
            points = [(x * largeur, y * hauteur) for x, y in forme['points']]
            genre = forme.get('type')
            if genre == 'fleche':
                crayon.line(points, fill=couleur, width=trait)
                for branche in _pointe(points[0], points[1],
                                       POINTE_FLECHE * largeur):
                    crayon.line([points[1], branche], fill=couleur, width=trait)
            elif genre == 'cercle':
                (x0, y0), (x1, y1) = points
                crayon.ellipse([min(x0, x1), min(y0, y1), max(x0, x1),
                                max(y0, y1)], outline=couleur, width=trait)
            elif genre == 'trait':
                crayon.line(points, fill=couleur, width=trait, joint='curve')
            elif genre == 'texte':
                contour = '#FFFFFF' if couleur == COULEURS['noir'] else '#111111'
                crayon.text(points[0], str(forme.get('texte', '')), fill=couleur,
                            font=_police(max(10, round(TAILLE_TEXTE * largeur))),
                            stroke_width=max(1, trait // 2), stroke_fill=contour)
        except (KeyError, TypeError, ValueError):
            continue
    return image
