"""Idiomas: a app abre no idioma do dispositivo, a escolha manual fica guardada e nenhum ecrã mostra texto por traduzir."""
import asyncio, json, os, re, sys
from playwright.async_api import async_playwright

BASE = 'http://127.0.0.1:8766/despesas-partilhadas'
SHOTS = os.environ.get('SHOTS', '/tmp/shots')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
DICTS = json.load(open(sys.argv[1]))  # {idioma: {chave: texto}}
DEVICES = {'pt': 'pt-BR', 'en': 'en-US', 'es': 'es-MX', 'fr': 'fr-FR', 'it': 'it-IT', 'de': 'de-DE', 'zh': 'zh-TW', 'ja': 'ja-JP', 'ru': 'ru-RU'}
results = []

def ok(name, cond, extra=''):
    results.append(bool(cond))
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{extra}]' if extra and not cond else ''), flush=True)

async def body(p):
    t = await p.inner_text('body')
    ph = await p.eval_on_selector_all('input,textarea', 'e => e.map(x => x.placeholder)')
    return re.sub(r'[\u00a0\u202f]', ' ', t + '\n' + '\n'.join(ph))

def untranslated(text, lang):
    """Linhas que são um texto português e não existem no idioma pedido; e chaves ou parâmetros à vista."""
    forms = lambda l: {f.strip().lower() for v in DICTS[l].values() for f in v.split('|')}
    bad = forms('pt') - forms(lang) if lang != 'pt' else set()
    lines = {l.strip().lower() for l in text.split('\n')}
    return sorted(lines & bad) + re.findall(r'\{\w+\}|undefined|NaN', text)

async def run(b, lang, tag):
    d = DICTS[lang]
    ctx = await b.new_context(locale=tag, viewport={'width': 360, 'height': 780})
    await ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin='http://127.0.0.1:8766')
    p = await ctx.new_page(); p.set_default_timeout(8000)
    errs, dialogs, seen = [], [], []
    p.on('pageerror', lambda e: errs.append(str(e)))
    def dlg(x):
        dialogs.append(x.message); asyncio.ensure_future(x.accept())
    p.on('dialog', dlg)
    async def check(name, shot=False):
        await p.wait_for_timeout(700)
        t = await body(p)
        seen.extend(f'{name}: {x}' for x in untranslated(t, lang))
        wide = await p.evaluate('document.documentElement.scrollWidth > innerWidth')
        if wide: seen.append(f'{name}: mais largo que o ecrã')
        if shot: await p.screenshot(path=f'{SHOTS}/{lang}_{name}.png')
        return t
    btn = lambda k: p.get_by_role('button', name=re.compile(re.escape(d[k]) + r'( \(\d+\))?$')).filter(visible=True)  # o ícone conta para o nome
    fld = lambda k: p.get_by_placeholder(d[k], exact=True).filter(visible=True)

    await p.goto(BASE + '/')
    t = await check('entrar', True)
    ok(f'{lang}: abre no idioma do dispositivo ({tag})', d['auth.tagline'] in t)
    await fld('auth.emailPh').fill('x@test.local'); await p.locator('input[type=password]').fill('errada-123'); await btn('auth.signIn').click()
    ok(f'{lang}: erro traduzido', d['err.credentials'] in await check('erro'))
    await btn('auth.signUp').click(); await check('registo')
    await fld('auth.namePh').fill('Rui'); await fld('auth.emailPh').last.fill(f'rui-{lang}{os.getpid()}@test.local'); await fld('auth.passwordPh').fill('teste-1234')
    await btn('auth.signUp').last.click(); await p.wait_for_timeout(1200)
    ok(f'{lang}: início', d['home.balance'] in await check('vazio'))
    await p.goto(BASE + '/groups'); await check('contas-vazias'); await p.goto(BASE + '/group/new'); await check('nova-conta', True)
    await fld('newGroup.namePh').fill('XPTO')
    await fld('newGroup.personPh').fill('Ana'); await btn('common.add').click(); await btn('newGroup.create').click(); await p.wait_for_timeout(1200)
    t = await check('conta-vazia'); url = p.url
    ok(f'{lang}: conta criada', d['group.total'] in t)
    await p.goto(BASE + '/expense/new?groupId=' + url.split('/')[-1]); await p.wait_for_timeout(900)
    dec = '.' if lang in ('en', 'zh', 'ja') else ','
    await p.get_by_placeholder(f'0{dec}00').fill(f'1500{dec}50'); await fld('form.descriptionPh').fill('YZ1')
    await p.get_by_text(d['cat.health'], exact=True).click()
    await check('despesa-nova', True); await btn('exp.add').last.click(); await p.wait_for_timeout(1200)
    await p.goto(url); await check('conta', True)
    for k in ('group.tabBalances', 'group.tabPayments'):
        await p.get_by_text(d[k], exact=True).filter(visible=True).last.click(); await check(k)
    await p.goto(url + '/settle'); await check('acertar', True)
    await btn('settle.markPaid').click(); await p.wait_for_timeout(900)
    ok(f'{lang}: tudo acertado', d['settle.doneTitle'] in await check('acertado'))
    await p.goto(url + '/settings'); await check('definicoes', True)
    await btn('set.shareLink').click(); await p.wait_for_timeout(700)
    await p.goto(url); await p.wait_for_timeout(700); await p.get_by_text('YZ1').filter(visible=True).first.click(); await check('detalhe', True)
    await p.goto(BASE + '/history'); await p.wait_for_timeout(500); await btn('common.filters').click(); await check('historico')
    await p.goto(BASE + '/stats'); t = await check('estatisticas', True)
    ok(f'{lang}: categoria traduzida', d['cat.health'] in t)
    await p.goto(BASE + '/profile'); await check('perfil', True); await p.goto(BASE + '/groups'); await check('contas', True); await p.goto(BASE + '/'); await check('inicio', True)
    link = [m for m in [await p.evaluate('navigator.clipboard.readText()')] if '/invite/' in m]
    if link: await p.goto(link[0]); await check('convite')
    seen += [f'diálogo: {x}' for m in dialogs for x in untranslated(m, lang)]
    ok(f'{lang}: nada por traduzir nem fora do ecrã', not seen, '; '.join(seen))
    ok(f'{lang}: {len(dialogs)} diálogos, convite copiado, sem erros JavaScript', link and dialogs and not errs, '; '.join(errs))
    await ctx.close()

async def choice(b):
    ctx = await b.new_context(locale='nl-NL', viewport={'width': 360, 'height': 780})
    p = await ctx.new_page(); p.set_default_timeout(8000)
    tagline = lambda l: DICTS[l]['auth.tagline']
    async def shows(l):
        try: await p.get_by_text(tagline(l)).filter(visible=True).wait_for(timeout=6000); return True
        except Exception: return False
    await p.goto(BASE + '/'); ok('idioma desconhecido → inglês', await shows('en'))
    await p.get_by_test_id('language-button').click(); await p.wait_for_timeout(500); await p.screenshot(path=f'{SHOTS}/seletor.png')
    await p.get_by_test_id('language-de').click(); ok('escolha manual muda logo', await shows('de'))
    await p.reload(); ok('escolha manual fica guardada', await shows('de'))
    ok('idioma da página', await p.evaluate('document.documentElement.lang') == 'de-DE')
    await p.get_by_test_id('language-button').click(); await p.get_by_test_id('language-system').click(); ok('voltar a automático', await shows('en'))
    await ctx.close()

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        sem = asyncio.Semaphore(3)
        async def one(c):
            async with sem:
                try: await c
                except Exception as e: ok('exceção', False, str(e)[:600])
        await asyncio.gather(one(choice(b)), *[one(run(b, l, t)) for l, t in DEVICES.items()])
        await b.close()
    print(f'\n{sum(results)}/{len(results)} passaram')
    sys.exit(0 if all(results) else 1)

asyncio.run(main())
