"""CALX364 — reprendre les mesures et les photos d'une visite technique.

LE CONSTAT
----------
``ReleveTerrain`` et ``services/releve.py::enregistrer_releve`` n'acceptaient
qu'une saisie manuelle de chaînes de cotes, ``services/photos.py::
ajouter_photo_site`` exigeait un fichier téléversé : rien ne savait reprendre
ce qu'une visite technique avait DÉJÀ capturé sur le toit, et aucun champ ne
disait d'où venait une mesure. Le concepteur ressaisissait.

LA PORTE, ET SES QUATRE RÈGLES (contrat ``calepinage_releve_visite.json``)
---------------------------------------------------------------------------
* **La lecture passe par la porte de ``visites``.** Le lead vient de
  ``apps.crm.selectors.get_company_lead`` (borné à la société du calepinage),
  le relevé de ``apps.visites.selectors.releve_pour_calepinage`` (CALX363) —
  JAMAIS ``apps.visites.models`` : ce module ne connaît ni ``VisiteTerrain``
  ni ``VisiteMedia``.
* **Rien n'est converti ni complété (D7).** Les mesures sont rangées TELLES
  QUE SAISIES dans ``ReleveTerrain.mesures`` : une longueur n'est pas une
  chaîne de cotes, une orientation « sud » n'est pas un azimut. Les photos
  sont rattachées à la pièce jointe EXISTANTE de la visite
  (``records.Attachment``) — aucun octet n'est recopié, aucune seconde pièce
  jointe n'est créée.
* **Une reprise par visite.** Un second « Reprendre » ne crée rien : il rend
  ``deja_repris: true`` et le relevé DÉJÀ créé. La garantie tient en base
  (contrainte partielle ``uniq_releve_reprise_par_visite``) ET sous verrou de
  ligne du calepinage, pour deux clics simultanés.
* **La provenance est écrite.** Le relevé et chaque photo reprise portent
  ``provenance='visite'`` ; tout le reste garde ``'saisie'`` (D12).

LES DEUX DATES, DITES TELLES QU'ELLES SONT
------------------------------------------
* ``releve_le`` du relevé repris est le jour de la REPRISE (le bandeau de
  l'onglet affiche « repris le … par … ») : la porte de ``visites`` ne publie
  pas la date de réalisation de la visite, et aucune autre date n'est
  présentée à sa place. La visite d'origine reste tracée par ``visite_id``.
* ``prise_le`` d'une photo reprise est la date d'enregistrement de SA pièce
  jointe (``records.Attachment.created_at``, en heure locale) : la photo d'une
  visite est versée depuis le terrain, dans la checklist, au moment où elle
  est prise — c'est la seule date réellement stockée pour elle.

La société et l'auteur viennent TOUJOURS du serveur. Aucun statut ne bouge.
"""
from __future__ import annotations

from .valeurs import nombre as _nombre, pente_du_pan

#: Le motif publié quand le calepinage n'a AUCUN lead : il n'y a pas de
#: visite technique à chercher. Recopié tel quel par l'onglet (CALX365).
MOTIF_SANS_LEAD = (
    "Ce calepinage n'est rattaché à aucun lead : il n'y a pas de visite "
    "technique à reprendre.")

__all__ = ['MOTIF_SANS_LEAD', 'RepriseRefusee', 'etat_reprise',
           'reprendre_visite']


class RepriseRefusee(ValueError):
    """Refus métier, en français, avec le CHAMP fautif nommé."""

    def __init__(self, message, champ='visite_id'):
        super().__init__(message)
        self.champ = champ

    def corps(self):
        return {self.champ or 'detail': str(self)}


def _lecture_visite(calepinage):
    """Ce que la porte de ``visites`` sert pour le lead du calepinage.

    Les cinq clés ``{visite_id, validee_le, mesures, photos, motif_absence}``
    — mêmes clés à ``None`` et motif NOMMÉ quand rien n'est à reprendre.
    """
    from apps.crm.selectors import get_company_lead
    from apps.visites.selectors import releve_pour_calepinage

    lead_id = getattr(calepinage, 'lead_id', None)
    if not lead_id:
        return {'visite_id': None, 'validee_le': None, 'mesures': None,
                'photos': None, 'motif_absence': MOTIF_SANS_LEAD}
    lead = get_company_lead(getattr(calepinage, 'company', None), lead_id,
                            avec_corbeille=True)
    return releve_pour_calepinage(lead)


def _composer_reponse(lecture, bloc_releve, ecart=None, ecart_dessin=None):
    """La réponse de ``releve-visite/`` — UNE forme, GET comme POST.

    Fonction PURE : ``lecture`` est le dictionnaire de la porte ``visites``,
    ``bloc_releve`` le relevé déjà repris (``_releve_en_ligne``) ou ``None``,
    ``ecart`` les mesures qui divergent (``_ecart``). ``a_jour`` : le relevé
    repris correspond à la visite validée (un relevé, une visite validée,
    aucun écart) — jamais vrai sans relevé ni sans visite à comparer.
    ``ecart_dessin`` (ACAL526) : la visite confrontée au toit DESSINÉ.
    """
    ecart = list(ecart or [])
    return {
        'visite_id': lecture.get('visite_id'),
        'validee_le': lecture.get('validee_le'),
        'mesures': lecture.get('mesures'),
        'photos': lecture.get('photos'),
        'motif_absence': lecture.get('motif_absence'),
        'deja_repris': bloc_releve is not None,
        'releve': bloc_releve,
        'a_jour': (bloc_releve is not None
                   and lecture.get('visite_id') is not None and not ecart),
        'ecart': ecart,
        'ecart_dessin': list(ecart_dessin or []),
    }


def _valeurs(mesures):
    """``{code: valeur}`` d'une liste de mesures ``[{code, valeur, …}]``."""
    return {mesure.get('code'): mesure.get('valeur')
            for mesure in mesures or []
            if isinstance(mesure, dict) and mesure.get('code')}


def _ecart(releve, lecture):
    """ACAL210 — les mesures qui DIVERGENT entre le relevé repris et la visite.

    ``[{code, releve, visite}]`` (valeur reprise, valeur actuelle de la
    visite ; ``None`` quand un côté ne l'a pas). Vide sans relevé ou sans
    visite validée à comparer. Lecture pure : rien n'est converti (D7).
    """
    if releve is None or lecture.get('visite_id') is None:
        return []
    repris = _valeurs(releve.mesures)
    courant = _valeurs(lecture.get('mesures'))
    codes = list(courant) + [code for code in repris if code not in courant]
    return [{'code': code, 'releve': repris.get(code),
             'visite': courant.get(code)}
            for code in codes if repris.get(code) != courant.get(code)]


MOTIF_NON_RELEVE = 'non relevé'
MOTIF_PANS_A_RAPPROCHER = 'pans à rapprocher à la main'


def _cotes_orientees(sommets):
    """``(grande, petite)`` en mètres : l'emprise ORIENTÉE sur l'arête la
    plus longue du contour (projection locale UNIQUE de ``services.zones``).
    ``None`` sans contour exploitable."""
    from .zones import projeteur_local

    points = [(nombre, autre) for nombre, autre in
              ((_nombre(v[0]), _nombre(v[1])) for v in sommets
               if isinstance(v, (list, tuple)) and len(v) >= 2)
              if nombre is not None and autre is not None]
    if len(points) < 3:
        return None
    projeter = projeteur_local(points[0])
    plan = [projeter(p) for p in points]
    arete = max(zip(plan, plan[1:] + plan[:1]),
                key=lambda ab: (ab[1][0] - ab[0][0]) ** 2
                + (ab[1][1] - ab[0][1]) ** 2)
    dx, dy = arete[1][0] - arete[0][0], arete[1][1] - arete[0][1]
    longueur = (dx * dx + dy * dy) ** 0.5
    if longueur == 0:
        return None
    ux, uy = dx / longueur, dy / longueur
    le_long = [x * ux + y * uy for x, y in plan]
    en_travers = [-x * uy + y * ux for x, y in plan]
    deux = (max(le_long) - min(le_long), max(en_travers) - min(en_travers))
    return max(deux), min(deux)


def _ligne(pan, mesure, visite, dessin, source=None, *, ecart=True):
    """Une ligne de ``ecart_dessin`` : aucun seuil, aucun jugement."""
    ligne = {'pan': pan, 'mesure': mesure, 'visite': visite,
             'dessin': dessin, 'ecart': None, 'source_dessin': source}
    if visite is None:
        ligne['motif'] = MOTIF_NON_RELEVE
    elif ecart and dessin is not None:
        ligne['ecart'] = round(abs(visite - dessin), 2)
    return ligne


def _ecarts_visite_dessin(calepinage, lecture):
    """ACAL526 — la visite VALIDÉE confrontée au toit DESSINÉ, côte à côte.

    ``[{pan, mesure, visite, dessin, ecart, source_dessin}]`` pour la pente,
    la longueur, la largeur (grande à grande, petite à petite) et
    l'orientation (SANS conversion : « sud » n'est pas un azimut, D7 ; son
    ``ecart`` reste ``None``). ``[]`` sans visite validée ou sans pan tracé.
    Plusieurs pans et une visite à UN seul jeu de mesures : les valeurs de
    visite sont rendues SANS écart (``pans à rapprocher à la main``).
    Lecture pure ; aucun seuil.
    """
    if lecture.get('visite_id') is None:
        return []
    document = getattr(calepinage, 'roof_layout', None)
    zones = document.get('zones') if isinstance(document, dict) else None
    pans = [z for z in zones or [] if isinstance(z, dict)]
    if not pans:
        return []
    v = _valeurs(lecture.get('mesures'))
    pente, longueur, largeur = (_nombre(v.get(c)) for c in
                                ('pente_deg', 'longueur_m', 'largeur_m'))
    orientation = v.get('orientation')
    if len(pans) > 1:
        lignes = (('pente', pente), ('longueur', longueur),
                  ('largeur', largeur), ('orientation', orientation))
        return [dict(_ligne(None, mesure, valeur, None),
                     motif=MOTIF_PANS_A_RAPPROCHER)
                for mesure, valeur in lignes if valeur is not None]
    pan = pans[0]
    pan_id = pan.get('id')
    source_pente = pan.get('pitchSource')
    source_pente = (source_pente.get('mode') if isinstance(source_pente, dict)
                    and source_pente.get('mode') else 'valeur de départ')
    cotes = _cotes_orientees(pan.get('vertices') or [])
    # Grande à grande : la cote du dessin suit le rang de la cote relevée.
    grande, petite = cotes if cotes else (None, None)
    if longueur is not None and largeur is not None and longueur < largeur:
        dessin_longueur, dessin_largeur = petite, grande
    else:
        dessin_longueur, dessin_largeur = grande, petite
    arrondi = (lambda x: None if x is None else round(x, 2))
    return [
        _ligne(pan_id, 'pente', pente, pente_du_pan(pan),  # ACAL1923
               source_pente),
        _ligne(pan_id, 'longueur', longueur, arrondi(dessin_longueur),
               'contour tracé'),
        _ligne(pan_id, 'largeur', largeur, arrondi(dessin_largeur),
               'contour tracé'),
        _ligne(pan_id, 'orientation', orientation,
               _nombre(pan.get('facingAzimuthDeg')), 'face du pan',
               ecart=False),
    ]


def _formater(valeur):
    """Une valeur pour le journal : « 10 » et non « 10.0 »."""
    if isinstance(valeur, float) and valeur.is_integer():
        return str(int(valeur))
    return 'non saisie' if valeur is None else str(valeur)


def _horodatage(moment):
    return moment.isoformat() if moment is not None else None


def _photo_en_ligne(photo):
    return {
        'id': photo.pk,
        'attachment_id': photo.attachment_id,
        'slot_code': photo.slot_code or '',
        'provenance': photo.provenance,
    }


def _releve_en_ligne(releve, photos):
    """Le bloc ``releve`` du contrat : date et auteur de la reprise."""
    return {
        'id': releve.pk,
        'provenance': releve.provenance,
        'releve_le': (releve.releve_le.isoformat()
                      if releve.releve_le else None),
        'releve_par': getattr(releve.releve_par, 'username', '') or '',
        'created_at': _horodatage(releve.created_at),
        'photos': [_photo_en_ligne(photo) for photo in photos],
    }


def _releve_repris(calepinage, visite_id):
    """Le relevé de CE calepinage déjà repris de CETTE visite, ou ``None``."""
    from ..models import ProvenanceTerrain, ReleveTerrain

    if not getattr(calepinage, 'pk', None):
        return None
    reprises = (ReleveTerrain.objects
                .select_related('releve_par')
                .filter(calepinage=calepinage,
                        company_id=calepinage.company_id,
                        provenance=ProvenanceTerrain.VISITE))
    if visite_id is None:
        # ACAL210 : la visite repasse « non validée » (renvoyée à refaire) —
        # la reprise déjà faite reste vraie : on rend la plus récente.
        return reprises.order_by('-created_at', '-id').first()
    return reprises.filter(visite_id=visite_id).first()


def _bloc(releve):
    if releve is None:
        return None
    photos = releve.photos.order_by('id')
    return _releve_en_ligne(releve, photos)


def etat_reprise(calepinage):
    """GET — la dernière visite VALIDÉE du lead, et si elle est déjà reprise.

    Lecture PURE : rien n'est écrit, ni ici ni côté visite.
    """
    lecture = _lecture_visite(calepinage)
    releve = _releve_repris(calepinage, lecture.get('visite_id'))
    return _composer_reponse(lecture, _bloc(releve),
                             _ecart(releve, lecture),
                             _ecarts_visite_dessin(calepinage, lecture))


def _entiers_uniques(photos):
    """Les photos servies, une par pièce jointe (ordre servi conservé)."""
    vues, gardees = set(), []
    for photo in photos or []:
        if not isinstance(photo, dict):
            continue
        piece = photo.get('attachment_id')
        if isinstance(piece, bool) or not isinstance(piece, int):
            continue
        if piece in vues:
            continue
        vues.add(piece)
        gardees.append(photo)
    return gardees


def _rattacher_photos(calepinage, releve, photos, user):
    """Rattache chaque photo reprise à SA pièce jointe existante.

    Bornage : une pièce jointe d'une autre société (ligne corrompue) ou
    disparue depuis la lecture n'est simplement pas rattachée. Une pièce déjà
    rangée dans CE calepinage n'est jamais redupliquée : sa fiche photo est
    rattachée au relevé si elle ne l'était à aucun.
    """
    from django.utils import timezone

    from apps.records.models import Attachment

    from ..models import PhotoSite, ProvenanceTerrain

    retenues = _entiers_uniques(photos)
    ids = [photo['attachment_id'] for photo in retenues]
    if not ids:
        return
    pieces = {piece.pk: piece for piece in Attachment.objects.filter(
        pk__in=ids, company_id=calepinage.company_id)}
    deja = {photo.attachment_id: photo for photo in PhotoSite.objects.filter(
        calepinage=calepinage, attachment_id__in=ids)}
    auteur = user if getattr(user, 'pk', None) else None
    for photo in retenues:
        piece = pieces.get(photo['attachment_id'])
        if piece is None:
            continue
        existante = deja.get(piece.pk)
        if existante is not None:
            if existante.releve_id is None:
                existante.releve = releve
                existante.save(update_fields=['releve', 'updated_at'])
            continue
        PhotoSite.objects.create(
            company=calepinage.company,
            calepinage=calepinage,
            attachment=piece,
            genre=PhotoSite.Genre.SOL,
            prise_le=timezone.localtime(piece.created_at).date(),
            legende=str(photo.get('libelle') or '')[:200],
            releve=releve,
            provenance=ProvenanceTerrain.VISITE,
            slot_code=str(photo.get('slot_code') or '')[:80],
            ajoutee_par=auteur,
        )


def _mettre_a_jour(calepinage, releve, lecture, user):
    """ACAL210 — remplace EN PLACE mesures et photos du relevé repris.

    La contrainte ``uniq_releve_reprise_par_visite`` est respectée (aucune
    nouvelle ligne). Une photo de la visite devenue « à refaire » n'est plus
    servie par la porte de ``visites`` : sa fiche photo est retirée de la liste
    du relevé (la pièce jointe, elle, n'est jamais supprimée). L'écart remplacé
    est journalisé au chatter, une ligne par mise à jour.
    """
    from django.utils import timezone

    from ..models import PhotoSite, ProvenanceTerrain
    from .journal import noter

    ecart = _ecart(releve, lecture)
    releve.mesures = list(lecture.get('mesures') or [])
    releve.releve_le = timezone.localdate()
    if getattr(user, 'pk', None):
        releve.releve_par = user
    releve.save()
    retenues = [photo['attachment_id']
                for photo in _entiers_uniques(lecture.get('photos'))]
    PhotoSite.objects.filter(
        calepinage=calepinage, releve=releve,
        provenance=ProvenanceTerrain.VISITE,
    ).exclude(attachment_id__in=retenues).delete()
    _rattacher_photos(calepinage, releve, lecture.get('photos'), user)
    if ecart:
        detail = ' ; '.join(
            f"{ligne['code']} {_formater(ligne['releve'])} vers "
            f"{_formater(ligne['visite'])}" for ligne in ecart)
        noter(calepinage, f'Reprise mise à jour : {detail}', user=user)


def reprendre_visite(calepinage, user=None, *, remplacer=False):
    """POST — reprend la dernière visite validée dans ce calepinage.

    ``remplacer=True`` (ACAL210, « Mettre à jour depuis la visite ») met à
    jour EN PLACE le relevé déjà repris : mesures remplacées par celles de la
    visite validée, nouvelles photos rattachées, photos devenues « à refaire »
    retirées de la liste du relevé, écart journalisé au chatter. Sans lui, un
    relevé déjà repris n'est jamais touché.

    Returns:
        ``(reponse, cree)`` — la réponse du contrat (``deja_repris: true``,
        ``releve`` rempli) et ``True`` si un relevé vient d'être créé,
        ``False`` s'il existait déjà (rien n'est recréé).

    Raises:
        RepriseRefusee: aucune visite validée à reprendre — le message est le
            motif NOMMÉ par la porte de ``visites`` (champ ``visite_id``).
        VerrouilleRefuse (409): calepinage verrouillé et la reprise écrirait.
    """
    from django.core.exceptions import ValidationError
    from django.db import transaction
    from django.utils import timezone

    from ..models import Calepinage, ProvenanceTerrain, ReleveTerrain
    from .releve import resoudre_chaines
    from .verrou import verifier_ecriture_autorisee

    lecture = _lecture_visite(calepinage)
    visite_id = lecture.get('visite_id')
    # Le verrou des autres écritures du relevé (``services/releve``), avant
    # tout refus métier. Seul passe un « reprendre » qui n'écrit rien (déjà
    # repris, sans ``remplacer``) : « préparer » ouvre encore le calepinage.
    if (remplacer or visite_id is None
            or _releve_repris(calepinage, visite_id) is None):
        verifier_ecriture_autorisee(calepinage, champ='releve')
    if visite_id is None:
        raise RepriseRefusee(lecture.get('motif_absence') or MOTIF_SANS_LEAD)

    with transaction.atomic():
        # Deux « Reprendre » simultanés sur le MÊME calepinage passent l'un
        # après l'autre : le second trouve le relevé du premier. ``list``
        # évalue la requête — c'est ICI que le verrou de ligne est pris.
        list(Calepinage.objects.select_for_update()
             .filter(pk=calepinage.pk).values_list('pk', flat=True))
        existant = _releve_repris(calepinage, visite_id)
        if existant is not None and not remplacer:
            return _composer_reponse(
                lecture, _bloc(existant), _ecart(existant, lecture),
                _ecarts_visite_dessin(calepinage, lecture)), False
        if existant is not None:
            _mettre_a_jour(calepinage, existant, lecture, user)
            return _composer_reponse(
                lecture, _bloc(existant), None,
                _ecarts_visite_dessin(calepinage, lecture)), False

        releve = ReleveTerrain(
            company=calepinage.company,
            calepinage=calepinage,
            chaines=[],
            # Le MÊME chemin de résolution que toute saisie : aucune chaîne,
            # donc aucune cote — la géométrie le dit, elle n'invente rien.
            geometrie=resoudre_chaines([]),
            releve_le=timezone.localdate(),
            notes=f'Repris de la visite technique n° {visite_id}.',
            releve_par=user if getattr(user, 'pk', None) else None,
            provenance=ProvenanceTerrain.VISITE,
            visite_id=visite_id,
            mesures=list(lecture.get('mesures') or []),
        )
        try:
            releve.full_clean(exclude=['company', 'calepinage', 'releve_par'])
        except ValidationError as erreur:
            champ, messages = sorted(erreur.message_dict.items())[0]
            raise RepriseRefusee(messages[0], champ)
        releve.save()
        _rattacher_photos(calepinage, releve, lecture.get('photos'), user)
    return _composer_reponse(lecture, _bloc(releve), None,
                             _ecarts_visite_dessin(calepinage, lecture)), True
