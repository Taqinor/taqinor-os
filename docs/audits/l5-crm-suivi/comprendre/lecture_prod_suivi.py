# LECTURE SEULE de la production : comment le suivi commercial sert vraiment.
# Requetes ORM directes sur les modeles (aucun selecteur, aucune file, aucun cache), dans une transaction READ ONLY.
# Agregats seulement : aucun nom, aucun telephone, aucun identifiant de fiche n'est imprime.
# Usage : ssh <serveur> "docker exec -i <django> python manage.py shell" < lecture_prod_suivi.py
import collections
import datetime
import statistics
from zoneinfo import ZoneInfo

from django.db import connection, transaction
from django.db.models import Count

from apps.crm.models import Lead, LeadActivity
from apps.crm.models_cadence import GesteRelanceAppareil, RelanceEtape

TZ = ZoneInfo('Africa/Casablanca')
JOURS = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim']
C = collections.Counter


def med(v):
    return round(statistics.median(v), 1) if v else '--'


def quart(v):
    return [round(q, 1) for q in statistics.quantiles(v, n=4)] if len(v) > 3 else '--'


def lire():
    now = datetime.datetime.now(TZ)
    debut = (now - datetime.timedelta(days=90)).replace(hour=0, minute=0, second=0, microsecond=0)
    soc = RelanceEtape.objects.values('company_id').annotate(n=Count('id')).order_by('-n')
    print('societes (etapes) :', [(s['company_id'], s['n']) for s in soc[:4]])
    cid = soc[0]['company_id']
    E = RelanceEtape.objects.filter(company_id=cid)
    L = Lead.objects.filter(company_id=cid)
    print('=== periode', debut.date(), '->', now.date(), '| etapes en base :', E.count(), '| fiches :', L.count())

    # roles : on nomme les comptes A, B, C... par volume d'etapes traitees (aucun identifiant imprime)
    vol = C(E.filter(traite_le__gte=debut, statut='fait').values_list('traite_par_id', flat=True))
    nom = {uid: chr(65 + k) for k, (uid, _) in enumerate(vol.most_common()) if uid}
    nom[None] = 'personne'
    lab = lambda u: nom.get(u, 'autre')
    print('comptes par etapes traitees (fait) :', {lab(u): n for u, n in vol.most_common()})

    # 1. Etapes dues dans la periode : par cadence, canal, statut
    dues = list(E.filter(due_date__gte=debut.date(), due_date__lte=now.date()).values_list(
        'cadence', 'canal', 'statut', 'outcome', 'due_at', 'due_date', 'traite_le', 'traite_par_id',
        'nb_reports', 'due_initial_at', 'cle', 'lead__owner_id', 'rappel_convenu_le'))
    print('=== 1. etapes dues dans la periode :', len(dues))
    print('par statut :', dict(C(d[2] for d in dues)))
    t = collections.defaultdict(C)
    for d in dues:
        t[d[0]][d[2]] += 1
    for cad, c in sorted(t.items()):
        print('  cadence', cad, dict(c))
    t = collections.defaultdict(C)
    for d in dues:
        t[d[1]][d[2]] += 1
    for can, c in sorted(t.items()):
        print('  canal', can, dict(c))
    print('cles (etapes a cle, top 15) :', C(d[10] for d in dues if d[10]).most_common(15))

    # 2. A l'heure ou non : ecart entre l'echeance et le traitement (etapes faites, avec heure)
    faites = [d for d in dues if d[2] == 'fait' and d[6]]
    ecj = [(d[6].astimezone(TZ).date() - d[5]).days for d in faites]
    print('=== 2. etapes faites :', len(faites), '| jour du traitement moins jour de l echeance :',
          dict(sorted(C(max(-3, min(x, 7)) for x in ecj).items())), '(-3 = 3 jours avant ou plus, 7 = 7 jours apres ou plus)')
    ech = [(d[6] - d[4]).total_seconds() / 3600 for d in faites if d[4]]
    print('heures entre l echeance (a la minute) et le traitement : mediane', med(ech), '| quartiles', quart(ech))
    print('faites par qui (vs responsable de la fiche) : meme personne',
          sum(1 for d in faites if d[7] == d[11]), '| autre', sum(1 for d in faites if d[7] != d[11]))
    print('issues des etapes faites, par canal :')
    t = collections.defaultdict(C)
    for d in faites:
        t[d[1]][d[3] or 'vide'] += 1
    for can, c in sorted(t.items()):
        print('  ', can, dict(c))

    # 3. Heures et jours du traitement
    hh = C(d[6].astimezone(TZ).hour for d in faites)
    jj = C(JOURS[d[6].astimezone(TZ).weekday()] for d in faites)
    print('=== 3. traitement par heure (Casablanca) :', dict(sorted(hh.items())))
    print('par jour :', {j: jj.get(j, 0) for j in JOURS})
    hd = C(d[4].astimezone(TZ).hour for d in dues if d[4])
    jd = C(JOURS[d[5].weekday()] for d in dues)
    print('echeances posees par heure :', dict(sorted(hd.items())))
    print('echeances posees par jour :', {j: jd.get(j, 0) for j in JOURS})
    parj = C(d[6].astimezone(TZ).date() for d in faites)
    print('etapes faites par jour actif : mediane', med(list(parj.values())), '| max', max(parj.values()) if parj else 0,
          '| jours actifs', len(parj))
    # rafales : ecart entre deux traitements consecutifs du meme compte, le meme jour
    ord_ = sorted((d[7] or 0, d[6]) for d in faites)
    gaps = [(b[1] - a[1]).total_seconds() / 60 for a, b in zip(ord_, ord_[1:])
            if a[0] == b[0] and a[1].astimezone(TZ).date() == b[1].astimezone(TZ).date()]
    print('minutes entre deux etapes traitees a la suite (meme compte, meme jour) : mediane', med(gaps), '| quartiles', quart(gaps),
          '| sous 1 min :', sum(1 for g in gaps if g < 1), 'sur', len(gaps))

    # 4. Reports
    print('=== 4. reports humains (toutes etapes dues) :', dict(sorted(C(min(d[8], 5) for d in dues).items())), '(5 = 5 et plus)')
    rep = [d for d in dues if d[8] > 0]
    print('etapes reportees : statut', dict(C(d[2] for d in rep)), '| avec date convenue', sum(1 for d in rep if d[12]),
          '| par cadence', dict(C(d[0] for d in rep)))
    dec = [(d[4] - d[9]).total_seconds() / 86400 for d in rep if d[4] and d[9]]
    print('jours entre l echeance d origine et l echeance actuelle (reportees) : mediane', med(dec), '| quartiles', quart(dec))
    print('sautees par un humain : par cadence', dict(C(d[0] for d in dues if d[2] == 'sautee')),
          '| par canal', dict(C(d[1] for d in dues if d[2] == 'sautee')))

    # 5. Aujourd'hui : ce qui est ouvert
    ouv = list(E.filter(statut='a_faire').values_list('due_date', 'cadence', 'canal', 'lead__owner_id', 'nb_reports', 'cle',
                                                      'lead__stage', 'lead__is_archived', 'lead__perdu'))
    print('=== 5. etapes ouvertes aujourd hui :', len(ouv))
    ret = [o for o in ouv if o[0] < now.date()]
    print('echues (avant aujourd hui) :', len(ret), '| par responsable', dict(C(lab(o[3]) for o in ret)),
          '| age en jours : mediane', med([(now.date() - o[0]).days for o in ret]),
          '| sur fiche archivee ou perdue :', sum(1 for o in ret if o[7] or o[8]), '| par stade', dict(C(o[6] for o in ret)))
    print('dues aujourd hui :', sum(1 for o in ouv if o[0] == now.date()), '| a venir sous 7 j :',
          sum(1 for o in ouv if 0 < (o[0] - now.date()).days <= 7), '| au-dela :', sum(1 for o in ouv if (o[0] - now.date()).days > 7))
    print('ouvertes par cadence :', dict(C(o[1] for o in ouv)), '| par responsable', dict(C(lab(o[3]) for o in ouv)))

    # 6. Fiches : sans prochaine etape, jamais appelees
    actifs = list(L.filter(is_archived=False, perdu=False).exclude(stage__in=['SIGNED', 'COLD']).values_list(
        'id', 'owner_id', 'stage', 'date_creation', 'first_contacted_at', 'parc_etat'))
    avec = set(E.filter(statut='a_faire').values_list('lead_id', flat=True))
    sans = [a for a in actifs if a[0] not in avec]
    print('=== 6. fiches ouvertes (ni signees, ni froides, ni perdues, ni archivees) :', len(actifs),
          '| par stade', dict(C(a[2] for a in actifs)), '| par responsable', dict(C(lab(a[1]) for a in actifs)))
    print('SANS aucune etape ouverte :', len(sans), '| par stade', dict(C(a[2] for a in sans)),
          '| par responsable', dict(C(lab(a[1]) for a in sans)), '| etat de parc', dict(C(a[5] or 'aucun' for a in sans)),
          '| age en jours : mediane', med([(now - a[3]).days for a in sans]))
    rec = list(L.filter(date_creation__gte=debut).values_list('id', 'owner_id', 'date_creation', 'first_contacted_at', 'stage', 'source'))
    app = set(LeadActivity.objects.filter(company_id=cid, lead_id__in=[r[0] for r in rec], kind='appel',
                                          user__isnull=False).values_list('lead_id', flat=True))
    jam = [r for r in rec if r[0] not in app]
    print('fiches creees dans la periode :', len(rec), '| jamais appelees :', len(jam),
          '| par responsable', dict(C(lab(r[1]) for r in jam)), '| par stade', dict(C(r[4] for r in jam)))
    arr = C()
    for r in rec:
        loc = r[2].astimezone(TZ)
        arr['week-end' if loc.weekday() >= 5 else ('semaine 9-18h' if 9 <= loc.hour < 18 else 'semaine hors heures')] += 1
    print('arrivees :', dict(arr))
    # premier appel apres l'arrivee, selon le moment d'arrivee
    prem = {}
    for (lid, ts) in LeadActivity.objects.filter(company_id=cid, lead_id__in=[r[0] for r in rec], kind__in=['appel', 'whatsapp'],
                                                 user__isnull=False).order_by('created_at').values_list('lead_id', 'created_at'):
        prem.setdefault(lid, ts)
    dl = collections.defaultdict(list)
    for r in rec:
        if r[0] in prem:
            loc = r[2].astimezone(TZ)
            k = 'week-end' if loc.weekday() >= 5 else ('semaine 9-18h' if 9 <= loc.hour < 18 else 'semaine hors heures')
            dl[k].append((prem[r[0]] - r[2]).total_seconds() / 3600)
    for k, v in dl.items():
        print('  premier geste apres arrivee', k, ': mediane', med(v), 'h | sous 1 h', sum(1 for x in v if x <= 1),
              '| sous 24 h', sum(1 for x in v if x <= 24), 'sur', len(v))

    # 7. Tentatives : combien d'appels avant de joindre, et apres combien on abandonne
    JOINT = {'joint', 'rappel', 'refuse', 'interesse', 'visite_acceptee'}
    seq = collections.defaultdict(list)
    for (lid, oc, ts) in LeadActivity.objects.filter(company_id=cid, lead_id__in=[r[0] for r in rec], kind='appel',
                                                     user__isnull=False).order_by('created_at').values_list('lead_id', 'outcome', 'created_at'):
        seq[lid].append((oc, ts))
    rang = C()
    jamais_joint = []
    for lid, s in seq.items():
        k = next((i for i, (oc, _) in enumerate(s) if oc in JOINT), None)
        if k is None:
            jamais_joint.append(len(s))
        else:
            rang[min(k + 1, 8)] += 1
    print('=== 7. fiches appelees :', len(seq), '| jointes au Ne appel :', dict(sorted(rang.items())), '(8 = 8e ou plus)')
    print('jamais jointes :', len(jamais_joint), '| nombre d appels tentes :', dict(sorted(C(min(x, 8) for x in jamais_joint).items())))
    jh = collections.defaultdict(C)
    for s in seq.values():
        for oc, ts in s:
            jh[ts.astimezone(TZ).hour]['joint' if oc in JOINT else ('non_joint' if oc == 'non_joint' else 'sans_issue')] += 1
    print('appels par heure -> joint / non joint / sans issue :',
          {h: (c['joint'], c['non_joint'], c['sans_issue']) for h, c in sorted(jh.items())})
    jw = collections.defaultdict(C)
    for s in seq.values():
        for oc, ts in s:
            jw[JOURS[ts.astimezone(TZ).weekday()]]['joint' if oc in JOINT else 'autre'] += 1
    print('appels par jour -> joint / autre :', {j: (jw[j]['joint'], jw[j]['autre']) for j in JOURS})

    # 8. Appareils
    g = collections.defaultdict(C)
    for (geste, fam, tot) in GesteRelanceAppareil.objects.filter(company_id=cid, jour__gte=debut.date()).values_list(
            'geste', 'famille_appareil', 'total'):
        g[fam][geste] += tot
    print('=== 8. gestes par famille d appareil :', {k: dict(v) for k, v in g.items()})
    print('=== fin (lecture seule)')


with transaction.atomic():
    with connection.cursor() as cur:
        cur.execute('SET TRANSACTION READ ONLY')
    lire()
