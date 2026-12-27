"""F19 — Compte-rendu d'intervention PDF (client-facing).

Rendu à la volée via le MÊME pipeline que les factures/SAV
(apps.ventes.utils.pdf : identité société + template Jinja2 + WeasyPrint).
Non stocké : généré et streamé à la demande.

CÔTÉ CLIENT : AUCUN prix d'achat, AUCUNE marge — jamais. Le matériel
réellement consommé n'affiche que désignation + quantités (prévu/utilisé) et la
justification d'écart ; jamais un prix interne. Complète le PV de réception.

ZF-6 — un montant écrit à la main ne s'imprime pour personne. Le document du
client le retire sans rien dire ; téléchargé au bureau par un ``lecteur`` sans
le droit de le lire, il dit « [montant réservé au bureau] », comme l'écran.
"""
import logging

from apps.ventes.utils.pdf import _company_context, _html_to_pdf, _render_html

from .nom_client import nom_affiche_client

logger = logging.getLogger(__name__)


def _lu(source, imprime, lecteur):
    """``imprime`` (texte du document, sans montant), ou la version de l'écran
    (``core.texte_libre.sans_montant``, avec la mention) quand un montant en est
    parti et que ``lecteur`` n'a pas le droit de le lire. Sans ``lecteur`` (porte
    publique du client, page du rapport) : toujours le texte du document."""
    from core.texte_libre import masque, sans_montant
    if lecteur is None or imprime == source or not masque(lecteur):
        return imprime
    return sans_montant(source, lecteur)


def _nom_client_facing(user, company):
    """APDF41 — nom affichable d'un intervenant sur un document client : nom
    complet, sinon raison sociale du profil société, JAMAIS l'identifiant de
    connexion ni une adresse e-mail (``parametres.selectors.nom_intervenant``)."""
    from apps.parametres.selectors import nom_intervenant
    return nom_intervenant(user, company)


def _nom_servi(user, company, prenoms):
    """Nom d'un intervenant : complet (APDF41), ou le PRÉNOM seul quand le
    document sort par le lien public du client (choix du lot 3, 24/12)."""
    if prenoms:
        from .suivi_client import nom_public
        return nom_public(user) or ''
    return _nom_client_facing(user, company)


def _equipe_payload(intervention, prenoms=False):
    """ACHT42 — intervenants RÉELS (``selectors.membres_intervention`` :
    technicien principal + équipe canonique ``equipe_ref``, repli sur le M2M
    historique), technicien principal en tête (c'est lui que le bloc
    « L'installateur » nomme), par leur NOM (APDF41). Source unique du PDF et
    de la page publique."""
    from django.contrib.auth import get_user_model

    from .selectors import membres_intervention

    ids = membres_intervention(intervention)
    if not ids:
        return []
    users = {u.id: u for u in get_user_model().objects.filter(id__in=ids)}
    ordre = [i for i in ([intervention.technicien_id]
                         + sorted(ids - {intervention.technicien_id}))
             if i in users]
    noms = [_nom_servi(users[i], intervention.company, prenoms) for i in ordre]
    return [n for n in noms if n]


def _public_url(path, request=None):
    """AFAC94 / ACHT1971 — lien client ABSOLU, par LA règle des liens publics
    (``ventes.services.public_url``) : ``PUBLIC_BASE_URL`` dès qu'elle est
    réglée, sinon l'hôte de la requête, sinon le chemin seul."""
    from apps.ventes.services import public_url
    return public_url(path, request)


def _photos_payload(intervention, *, public_token=None, request=None,
                    lecteur=None):
    """Photos groupées avant/pendant/après (URL de proxy Django, jamais l'objet
    MinIO directement).

    APDF38 — avec ``public_token`` (page publique du rapport), chaque photo est
    servie par la route À JETON de CETTE intervention (``…/photo/<id>/``, sans
    session) et la forme reste ``{libelle, url}`` ; sans jeton, URL du
    téléchargement authentifié + ``id`` (lu par le rendu PDF interne).
    AFAC94 — l'URL publique est absolue (``_public_url`` + ``request``)."""
    from core.texte_libre import pour_document

    from . import field_services
    groups = {'avant': [], 'pendant': [], 'apres': []}
    by_slot = field_services.photos_by_slot(intervention)
    for slot in field_services.active_shotlist(intervention.company):
        legende = _lu(slot.libelle, pour_document(slot.libelle), lecteur)
        for att in by_slot.get(slot.cle, []):
            if public_token:
                groups.setdefault(slot.phase, []).append({
                    'libelle': legende,
                    'url': _public_url(
                        f'/api/django/public/installations/'
                        f'intervention-rapport/{public_token}/'
                        f'photo/{att.id}/', request),
                })
                continue
            groups.setdefault(slot.phase, []).append({
                'id': att.id,
                'libelle': legende,
                'url': f'/api/django/records/attachments/{att.id}/download/',
            })
    return groups


#: APDF37 — plafonds d'embarquement des photos dans le PDF (nombre, poids
#: cumulé des data URI, côté long en pixels, qualité JPEG).
PDF_PHOTOS_MAX = 12
PDF_PHOTOS_POIDS_MAX = 6 * 1024 * 1024
PDF_PHOTO_COTE_MAX = 900
PDF_PHOTO_QUALITE = 72


def _photo_data_uri(attachment):
    """Data URI JPEG réduite (Pillow) d'une pièce jointe photo, ou None si les
    octets sont illisibles/absents. Les octets sont lus CÔTÉ SERVEUR : le
    rendu PDF n'a pas d'URL de base pour une URI relative."""
    import base64
    import io

    from apps.records.storage import fetch_attachment
    data, _err = fetch_attachment(attachment.file_key)
    if not data:
        return None
    try:
        from PIL import Image, ImageOps
        with Image.open(io.BytesIO(data)) as img:
            img = ImageOps.exif_transpose(img)
            img.thumbnail((PDF_PHOTO_COTE_MAX, PDF_PHOTO_COTE_MAX))
            if img.mode not in ('RGB', 'L'):
                img = img.convert('RGB')
            sortie = io.BytesIO()
            img.save(sortie, format='JPEG', quality=PDF_PHOTO_QUALITE,
                     optimize=True)
    except Exception:  # une photo illisible ne casse pas le PDF
        logger.warning("photo data uri : échec ignoré, comportement dégradé", exc_info=True)
        return None
    return 'data:image/jpeg;base64,' + base64.b64encode(
        sortie.getvalue()).decode()


def _photos_payload_embarquees(intervention, lecteur=None):
    """APDF37 — variante PDF de ``_photos_payload`` : chaque photo porte une
    data URI (octets lus côté serveur, réduits). Nombre et poids plafonnés ;
    renvoie ``(groupes, nb_non_reproduites)`` — les photos au-delà du plafond
    (ou illisibles) sont comptées, jamais silencieusement perdues."""
    from apps.records.models import Attachment

    from . import field_services
    groupes = _photos_payload(intervention, lecteur=lecteur)
    embarquees = 0
    poids = 0
    # ACHT1911 — les photos prises hors des créneaux actifs ne sont jamais
    # publiées (APUB30) : comptées, le document ne dit plus « aucune photo ».
    toutes = [att for pieces in field_services.photos_by_slot(intervention).values()
              for att in pieces if (att.mime or '').startswith('image/')]
    publiees = {photo['id'] for photos in groupes.values() for photo in photos}
    non_reproduites = sum(att.pk not in publiees for att in toutes)
    for phase in list(groupes):
        retenues = []
        for photo in groupes[phase]:
            if embarquees >= PDF_PHOTOS_MAX:
                non_reproduites += 1
                continue
            att = Attachment.objects.filter(pk=photo['id']).first()
            uri = _photo_data_uri(att) if att is not None else None
            if uri is None or poids + len(uri) > PDF_PHOTOS_POIDS_MAX:
                non_reproduites += 1
                continue
            poids += len(uri)
            embarquees += 1
            retenues.append({**photo, 'url': uri})
        groupes[phase] = retenues
    return groupes, non_reproduites


def _details_serie(caracteristiques, lecteur=None):
    """Revue chantier 26/10/2026 — « Modèle X · 710 Wc · Fabricant Y » depuis
    les caractéristiques relevées (vide quand rien n'est renseigné). Saisies à
    la main : imprimées sans montant écrit."""
    from core.texte_libre import pour_document
    c = caracteristiques if isinstance(caracteristiques, dict) else {}
    modele, puissance, fabricant = (
        _lu(c.get(cle), pour_document(c.get(cle)), lecteur) for cle in ('modele', 'puissance_wc', 'fabricant'))
    parts = []
    if modele:
        parts.append(f"Modèle {modele}")
    if puissance not in (None, ''):
        parts.append(f"{puissance} Wc")
    if fabricant:
        parts.append(str(fabricant))
    return ' · '.join(parts)


def _designation_imprimee(ligne, du_devis=False, lecteur=None):
    """Garde de fusion B1 — la désignation saisie à la main s'imprime sans
    montant écrit ; celle du catalogue, mot pour mot : LA règle est
    ``core.texte_libre.designation_pour_document``."""
    from core.texte_libre import designation_pour_document
    nom = ligne.produit.nom if ligne.produit_id else ''
    imprimee = designation_pour_document(ligne.designation, nom, du_devis)
    return _lu((ligne.designation or '').strip() or nom, imprimee, lecteur) or '—'


def _serials_payload(intervention, lecteur=None):
    # ``numero_serie`` est un IDENTIFIANT, imprimé tel quel : le filtre
    # effacerait un vrai numéro (« DH900123 »). Un relevé lié à un produit porte
    # le libellé du devis (l'écran le recopie), pas un texte tapé.
    return [
        {
            'designation': _designation_imprimee(s, du_devis=True, lecteur=lecteur),
            'numero_serie': s.numero_serie or '—',
            'details': _details_serie(s.caracteristiques, lecteur),
        }
        for s in intervention.serials.select_related('produit')
    ]


def _consommation_payload(intervention, public=False, lecteur=None):
    """Matériel réellement consommé — désignation + quantités + justification.
    JAMAIS de prix d'achat ni de marge, ni de montant écrit à la main.

    ACHT1910 — document du CLIENT (PDF du bureau, page et PDF du lien public) :
    rien tant que le bureau n'a pas VALIDÉ la réconciliation. Avant, les lignes
    sont le prévu recopié à la simple ouverture de l'onglet « Consommé »
    (``field_capture.ensure_consommation``) et rien ne distingue une quantité
    confirmée d'une quantité pré-remplie. L'écran du bureau, lui, lit
    ``MaterielConsommationSerializer``.

    Panneaux et onduleurs : jamais plus que les séries relevées sur le chantier,
    quand il y en a (``selectors_lot.poses_au_plus``).

    ``public`` — porte du client (page et PDF de son lien) : ce qui est posé, et
    rien d'autre. Le prévu, l'écart et la justification, écrite pour le bureau,
    ne sortent pas ; une quantité à 0 non plus (rien n'a été posé). Le bureau,
    lui, garde cette ligne avec sa justification."""
    from core.texte_libre import pour_document
    cons = getattr(intervention, 'consommation', None)
    if cons is None or not cons.valide:
        return []
    lignes = list(cons.lignes.select_related('produit__categorie'))
    # Une prestation (« Installation et mise en service ») n'est pas du
    # matériel posé : la règle de l'écran Matériel, nomenclature gelée comprise.
    from apps.stock.selectors_prestation import est_prestation, sans_prestations
    materiel = sans_prestations(
        {li.produit_id: li.produit for li in lignes if li.produit_id},
        getattr(getattr(intervention, 'installation', None), 'bom', None))
    from .selectors_lot import poses_au_plus
    reste = poses_au_plus(
        intervention.installation, materiel.values()) if materiel else {}
    dites = {}
    for li in lignes:
        dites[id(li)] = min(li.quantite_utilisee, reste.get(li.produit_id, li.quantite_utilisee))
        if li.produit_id in reste:  # deux lignes d'un article : jamais deux fois ses séries
            reste[li.produit_id] -= dites[id(li)]
    servies = [
        li for li in lignes
        if (li.produit_id in materiel if li.produit_id
            else not est_prestation(None, designation=li.designation))]
    if public:
        return [{'designation': _designation_imprimee(li, du_devis=not li.hors_nomenclature),
                 'quantite_utilisee': dites[id(li)]} for li in servies if dites[id(li)]]
    return [
        {
            'designation': _designation_imprimee(
                li, du_devis=not li.hors_nomenclature, lecteur=lecteur),
            'quantite_prevue': li.quantite_prevue,
            'quantite_utilisee': dites[id(li)],
            'variance': dites[id(li)] - (li.quantite_prevue or 0),
            'justification': _lu(li.justification, pour_document(li.justification), lecteur),
            'hors_nomenclature': li.hors_nomenclature,
        }
        for li in servies
    ]


def _reserves_payload(intervention, prenoms=False, lecteur=None):
    # N° 40 — DOCUMENT du client : jamais le montant. La mention interne n'y
    # est dite qu'au ``lecteur`` du bureau sans le droit de le lire (ZF-6).
    from core.texte_libre import pour_document, reserve_pour_document
    return [
        {
            # La réserve reste imprimée : seule la proposition du montant part.
            'description': _lu(
                r.description, reserve_pour_document(r.description, rang), lecteur),
            'statut': r.get_statut_display(),
            # APDF41 — jamais l'identifiant de connexion sur un document
            # client (nom complet, sinon raison sociale).
            'assignee': (_nom_servi(r.assignee, intervention.company, prenoms)
                         or None) if r.assignee_id else None,
            'resolution': _lu(r.resolution, pour_document(r.resolution), lecteur),
        }
        for rang, r in enumerate(
            (r for r in intervention.reserves.all() if r.retiree_le is None), start=1)  # ACHT1528
    ]


def _signataire_imprime(intervention, lecteur=None):
    """Nom du signataire, tapé à la main : imprimé sans montant écrit (PDF et
    page publique du client)."""
    from core.texte_libre import pour_document
    nom = (intervention.signataire_nom or '').strip()
    return _lu(nom, pour_document(nom), lecteur)


def _heure_locale(instant):
    """Un instant tel qu'il s'imprime : à l'heure du Maroc, jamais en UTC."""
    from django.utils import timezone
    return timezone.localtime(instant) if instant else None


def _signature_payload(intervention, lecteur=None):
    """ACHT29 (C-ACHT-027) — signature client recueillie sur l'intervention
    (image data-URL validée ADOC78, signataire, date/heure locale), ou None.
    Même source que la fiche SAV (`apps/sav/pdf.py`)."""
    from django.utils import timezone

    from .signature_validation import erreur_signature_client

    image = getattr(intervention, 'signature_client', None)
    if not image or erreur_signature_client(image):
        return None
    signe_le = getattr(intervention, 'signe_le', None)
    return {
        'image': image,
        'nom': _signataire_imprime(intervention, lecteur),
        'date': (timezone.localtime(signe_le).strftime('%d/%m/%Y %H:%M')
                 if signe_le else ''),
    }


def _telephone_imprime(inst, numero):
    """ACHT1516 — un document imprimé circule : numéro d'un client opposé
    absent. ``numero`` est TOUJOURS donné par l'appelant : aucun repli d'un
    champ sur un autre (un client sans téléphone n'imprime rien, jamais le
    numéro du contact sur site — P47-02)."""
    from .journee_terrain import telephone_servi_au_terrain
    return telephone_servi_au_terrain(inst, None, numero or '') or ''


def _acces_au_site(inst, public, lecteur=None):
    """La section « Accès au site » du compte rendu : contact sur site,
    horaires et consignes d'accès du chantier — des champs INTERNES (qui a
    les clés, comment on entre, parfois un montant). P47-02 : par la porte
    publique du client, la section n'existe pas (rien n'est servi, pas un
    masque)."""
    if public:
        return {'contact_site_nom': '', 'contact_site_telephone': '',
                'acces_instructions': '', 'horaires_acces': ''}
    # Document remis au client : jamais de montant écrit.
    from core.texte_libre import pour_document

    def dit(champ):
        texte = getattr(inst, champ, '') or ''
        return _lu(texte, pour_document(texte), lecteur)
    return {
        'contact_site_nom': dit('contact_site_nom'),
        'contact_site_telephone': _telephone_imprime(
            inst, getattr(inst, 'contact_site_telephone', '')),
        'acces_instructions': dit('acces_instructions'),
        'horaires_acces': dit('horaires_acces'),
    }


def statut_imprime(intervention):
    """Le statut du compte rendu, jamais en retard sur les heures imprimées à
    côté : l'arrivée et le retour se notent sans avancer le statut
    (``field_services.enregistrer_arrivee``), d'où « À préparer » à côté d'un
    retour. Terminée ou validée : le statut lui-même. Sinon la plus avancée des
    deux lectures ; rentré sans terminer : « Non terminée ». Rien n'est écrit."""
    S = intervention.Statut
    if intervention.statut in (S.TERMINEE, S.VALIDEE):
        return intervention.get_statut_display()
    arrivee, retour = intervention.arrivee_site_le, intervention.retour_depot_le
    # Une arrivée notée APRÈS un retour ouvre un second passage.
    if retour and not (arrivee and arrivee > retour):
        return 'Non terminée'
    selon_les_heures = (S.SUR_SITE if arrivee
                        else S.EN_ROUTE if intervention.depart_depot_le else S.A_PREPARER)
    ordre = intervention.STATUT_ORDER
    return str(max(S(intervention.statut), selon_les_heures, key=ordre.index).label)


def jour_realise_imprime(intervention):
    """Le jour « Réalisée le » du compte rendu : celui de la page du client
    (``jours_reels.jour_du_compte_rendu``), jamais le jour d'un clic. ``None``
    tant que l'intervention n'est pas finie (la page n'existe pas encore) ou
    sans jour connu : le gabarit imprime alors la date prévue."""
    from datetime import date

    from .jours_reels import jour_du_compte_rendu
    S = intervention.Statut
    if intervention.statut not in (S.TERMINEE, S.VALIDEE):
        return None
    jour = jour_du_compte_rendu(intervention)
    return date.fromisoformat(jour) if jour else None


def compte_rendu_pdf(intervention, prenoms=False, lecteur=None):
    """Génère le compte-rendu d'intervention (PDF, octets). Client-facing.
    ``prenoms`` : porte publique du client — intervenants par leur prénom.
    ``lecteur`` : l'utilisateur du bureau qui le télécharge (voir ``_lu``) ;
    jamais donné par la porte publique."""
    inst = intervention.installation
    client = getattr(inst, 'client', None)
    from apps.ventes.utils.mentions_societe import poser_mention_capital
    context = poser_mention_capital(_company_context(company=intervention.company))
    context.update({
        'intervention': intervention,
        'type_intervention': intervention.get_type_intervention_display(),
        'statut': statut_imprime(intervention),
        'chantier_reference': inst.reference if inst else '',
        'client': client,
        'client_telephone': _telephone_imprime(inst, getattr(client, 'telephone', '')),
        'client_nom': (nom_affiche_client(client.prenom, client.nom)
                       if client else ''),
        'site_ville': getattr(inst, 'site_ville', '') or '',
        'site_adresse': getattr(inst, 'site_adresse', '') or '',
        # XFSM8 — notes d'accès du chantier, reprises telles quelles (jamais
        # ressaisies) sur le compte-rendu du BUREAU ; jamais par la porte
        # publique du client (``prenoms`` : P47-02).
        **_acces_au_site(inst, public=prenoms, lecteur=lecteur),
        'date_prevue': intervention.date_prevue,
        'date_realisee': jour_realise_imprime(intervention),
        'arrivee_site_le': _heure_locale(intervention.arrivee_site_le),
        'depart_depot_le': _heure_locale(intervention.depart_depot_le),
        'retour_depot_le': _heure_locale(intervention.retour_depot_le),
        'equipe': _equipe_payload(intervention, prenoms),
        'photos': _photos_payload(intervention, lecteur=lecteur),
        'serials': _serials_payload(intervention, lecteur),
        'consommation': _consommation_payload(
            intervention, public=prenoms, lecteur=lecteur),
        'consommation_du_bureau': not prenoms,
        'reserves': _reserves_payload(intervention, prenoms, lecteur),
        'signature': _signature_payload(intervention, lecteur),
    })
    # APDF37 — photos EMBARQUÉES (data URI) : le rendu PDF n'a pas de base
    # d'URL pour les chemins relatifs du proxy de téléchargement.
    photos, non_reproduites = _photos_payload_embarquees(intervention, lecteur)
    context['photos'] = photos
    context['photos_non_reproduites'] = non_reproduites
    html = _render_html('compte_rendu_intervention.html', context)
    return _html_to_pdf(html)
