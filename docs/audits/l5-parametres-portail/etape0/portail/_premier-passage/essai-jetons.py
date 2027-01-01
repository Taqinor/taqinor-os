# Vérifie que les comptes d'essai ouvrent une session ; n'affiche aucun secret.
import json,urllib.request,urllib.error,time
for l in open('C:/dev/taqinor-pile-revue/comptes.txt',encoding='utf-8').read().splitlines():
    n,r,p=[x.strip() for x in l.split('|')]
    req=urllib.request.Request('http://127.0.0.1:5260/api/django/token/',data=json.dumps({'username':n,'password':p}).encode(),headers={'Content-Type':'application/json'})
    try:
        res=urllib.request.urlopen(req,timeout=20); print(time.strftime('%T'),n,res.status)
    except urllib.error.HTTPError as e:
        print(time.strftime('%T'),n,e.code)
