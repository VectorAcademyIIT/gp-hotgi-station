#!/usr/bin/env python3
"""Rebuilds the editable parts of the site from content/*.json.
Runs on Netlify on every deploy (see netlify.toml). Only text between
<!--cms:NAME--> and <!--/cms:NAME--> markers is replaced; everything else is locked."""
import json, os, re, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MR_MON = ['जानेवारी','फेब्रुवारी','मार्च','एप्रिल','मे','जून','जुलै','ऑगस्ट','सप्टेंबर','ऑक्टोबर','नोव्हेंबर','डिसेंबर']
EN_MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
E = lambda s: html.escape(str(s or ''), quote=True)

def load(name):
    with open(os.path.join(ROOT, 'content', name + '.json'), encoding='utf-8') as f:
        return json.load(f)

def iso(d):
    d = str(d or '')[:10]
    return d if re.match(r'^\d{4}-\d{2}-\d{2}$', d) else ''

def fdate(d, lang):
    d = iso(d)
    if not d: return ''
    y, m, day = d.split('-')
    return f"{int(day)} {(MR_MON if lang == 'mr' else EN_MON)[int(m)-1]} {y}"

def asset(p):
    p = str(p or '')
    if p.startswith('http'): return p
    return '..' + (p if p.startswith('/') else '/' + p)

def initial(name):
    words = [w for w in str(name).split() if not w.endswith('.') and w not in ('श्रीमती', 'श्री', 'Smt', 'Shri', 'Mr', 'Mrs', 'Ms')]
    w = words[0] if words else str(name).strip() or '?'
    return w[0]

# ---------- blocks ----------
def notices(lang, limit=None):
    items = sorted(load('notices').get('items', []), key=lambda x: iso(x.get('date')), reverse=True)
    return items[:limit] if limit else items

def notice_title(n, lang):
    t = n.get('title_' + lang) or n.get('title_mr') or ''
    return t

def ul_notices(lang, limit=None):
    rows = []
    for n in notices(lang, limit):
        t = E(notice_title(n, lang))
        if n.get('link'): t = f'<a href="{E(n["link"])}" target="_blank" rel="noopener">{t}</a>'
        badge = '<span class="badge-new">NEW</span> ' if n.get('new') else ''
        rows.append(f'  <li><time datetime="{iso(n.get("date"))}">{fdate(n.get("date"), lang)}</time>\n  <span>{badge}{t}</span></li>')
    if not rows:
        return '<p class="empty">' + ('माहिती लवकरच उपलब्ध होईल.' if lang == 'mr' else 'Information will be available soon.') + '</p>'
    return '<ul class="dated">\n' + '\n'.join(rows) + '\n</ul>'

def ticker(lang):
    out = ''
    for n in notices(lang, 6):
        badge = '<span class="badge-new">NEW</span>' if n.get('new') else ''
        out += f'<a href="announcements.html">{badge}{E(notice_title(n, lang))}</a>'
    return '\n' + out + '    '

def members(lang):
    arts = []
    for m in load('members').get('items', []):
        name = m.get('name_' + lang) or m.get('name_mr') or ''
        role = m.get('role_' + lang) or m.get('role_mr') or ''
        pic = (f'<img src="{E(asset(m["photo"]))}" alt="{E(name)}" loading="lazy">' if m.get('photo')
               else f'<span class="avatar" aria-hidden="true">{E(initial(name))}</span>')
        arts.append(f'<article class="person">\n{pic}  <div>\n    <h3>{E(name)}</h3>\n    <p class="role">{E(role)}</p>\n  </div>\n</article>')
    return '<div class="people">' + '\n'.join(arts) + '\n</div>'

def projects(kind, lang):
    items = [p.get(lang) or p.get('mr') for p in load('projects').get(kind, []) if (p.get(lang) or p.get('mr'))]
    if not items:
        return '\n<p class="empty">' + ('माहिती लवकरच उपलब्ध होईल.' if lang == 'mr' else 'Information will be available soon.') + '</p>\n  '
    return '\n<ol class="worklist">' + ''.join(f'<li>{E(i)}</li>' for i in items) + '</ol>  '

def gallery(cat, lang):
    albums = [a for a in load('gallery').get('albums', []) if a.get('category') == cat and a.get('photos')]
    out = []
    for a in albums:
        title = a.get('title_' + lang) or a.get('title_mr') or ''
        photos = [asset(p.get('image') if isinstance(p, dict) else p) for p in a['photos']]
        photos = [p for p in photos if p and p != '..']
        if not photos: continue
        n = len(photos)
        cnt = (f'{n} छायाचित्र' if n == 1 else f'{n} छायाचित्रे') if lang == 'mr' else (f'{n} photo' if n == 1 else f'{n} photos')
        meta = (fdate(a.get('date'), lang) + ' · ' if iso(a.get('date')) else '') + cnt
        figs = ''.join(f'<figure><a href="{E(p)}" target="_blank" rel="noopener"><img src="{E(p)}" alt="{E(title)} – {i+1}" loading="lazy"></a></figure>'
                       for i, p in enumerate(photos))
        single = ' data-single' if n == 1 else ''
        out.append(f'<details class="album"{single}>\n  <summary>\n    <img src="{E(photos[0])}" alt="{E(title)}" loading="lazy">\n'
                   f'    <span class="album-t">{E(title)}</span>\n    <span class="album-n">{meta}</span>\n  </summary>\n'
                   f'  <div class="gallery">{figs}</div>\n</details>')
    return '<div class="albums">\n' + '\n'.join(out) + '\n</div>'

BLOCKS = {
    'ticker': ticker,
    'notices': lambda l: ul_notices(l),
    'notices-latest': lambda l: ul_notices(l, 4),
    'members': members,
    'projects-completed': lambda l: projects('completed', l),
    'projects-ongoing': lambda l: projects('ongoing', l),
    'gallery-projects': lambda l: gallery('projects', l),
    'gallery-celebrations': lambda l: gallery('celebrations', l),
}
PAT = re.compile(r'<!--cms:([a-z-]+)-->.*?<!--/cms:\1-->', re.S)

def main():
    changed = 0
    for lang in ('mr', 'en'):
        d = os.path.join(ROOT, lang)
        for f in sorted(os.listdir(d)):
            if not f.endswith('.html'): continue
            p = os.path.join(d, f)
            s = open(p, encoding='utf-8').read()
            new = PAT.sub(lambda m: f'<!--cms:{m.group(1)}-->' + BLOCKS[m.group(1)](lang) + f'<!--/cms:{m.group(1)}-->'
                          if m.group(1) in BLOCKS else m.group(0), s)
            if new != s:
                open(p, 'w', encoding='utf-8').write(new); changed += 1
    print(f'cms/render.py: updated {changed} pages')

if __name__ == '__main__':
    main()
