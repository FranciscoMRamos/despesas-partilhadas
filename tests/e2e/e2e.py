import asyncio, os, re
from playwright.async_api import async_playwright, expect

BASE = 'http://127.0.0.1:8766/despesas-partilhadas'
SHOTS = os.environ.get('SHOTS', '/tmp/shots')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
results = []

def ok(name, cond, extra=''):
    results.append((name, bool(cond), extra))
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{extra}]' if extra else ''), flush=True)

async def body(p):
    return (await p.inner_text('body')).replace('\u00a0',' ').replace('\u202f',' ')

async def signup(p, name, email, pw):
    await p.goto(BASE + '/')
    await p.get_by_role('button', name='Criar conta').filter(visible=True).click()
    await p.get_by_placeholder('Ex.: Francisco').filter(visible=True).fill(name)
    await p.get_by_placeholder('nome@exemplo.pt').filter(visible=True).fill(email)
    await p.get_by_placeholder('Mínimo 8 caracteres').filter(visible=True).fill(pw)
    await p.get_by_role('button', name='Criar conta').filter(visible=True).last.click()
    await p.wait_for_timeout(1500)

async def add_expense(p, amount, desc, uncheck=()):
    await p.get_by_placeholder('0,00').filter(visible=True).fill(amount)
    await p.get_by_placeholder('Descrição (ex.: Supermercado)').filter(visible=True).fill(desc)
    for n in uncheck:
        await p.get_by_role('checkbox').filter(visible=True).filter(has_text=n).click()
    await p.get_by_role('button', name='Adicionar despesa').filter(visible=True).click()
    await p.wait_for_timeout(1200)

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctxA = await b.new_context(locale='pt-PT', viewport={'width': 400, 'height': 860})
        await ctxA.grant_permissions(['clipboard-read', 'clipboard-write'], origin='http://127.0.0.1:8766')
        ctxB = await b.new_context(locale='pt-PT', viewport={'width': 1280, 'height': 900}, color_scheme='dark')
        A = await ctxA.new_page(); B = await ctxB.new_page()
        errs = []
        for pg, who in ((A, 'A'), (B, 'B')):
            pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
            pg.on('pageerror', lambda e, w=who: errs.append(f'{w}: {e}'))

        # 1. João regista-se e cria a conta "Casa"
        await signup(A, 'João', 'joao@test.local', 'teste-joao-123')
        ok('registo João → Início', 'O meu saldo em todas as contas' in await body(A))
        await A.get_by_role('button', name='Nova conta').filter(visible=True).first.click()
        await A.get_by_placeholder('Ex.: Despesas de Casa').filter(visible=True).fill('Casa')
        for n in ('Pedro', 'Maria'):
            await A.get_by_placeholder('Nome da pessoa (ex.: Ana)').filter(visible=True).fill(n)
            await A.get_by_role('button', name='Adicionar').filter(visible=True).click()
        await A.get_by_role('button', name='Criar conta').filter(visible=True).click()
        await A.wait_for_timeout(1500)
        t = await body(A)
        ok('conta criada e aberta', 'Total de despesas' in t and 'Casa' in t)
        group_url = A.url
        await A.screenshot(path=f'{SHOTS}/01_conta_vazia.png')

        # 2. Convite por link
        await A.get_by_role('button', name='Convidar').filter(visible=True).click()
        await A.get_by_role('button', name='Partilhar link de convite').filter(visible=True).click()
        await A.wait_for_timeout(1200)
        link = await A.evaluate('navigator.clipboard.readText()')
        ok('link de convite gerado', '/invite/' in link, link)

        # 3. Ana abre o link sem conta, regista-se e entra
        await B.goto(link)
        await B.wait_for_timeout(1200)
        ok('convite pede registo', 'Foste convidado' in await body(B))
        await B.get_by_role('button', name='Criar conta').filter(visible=True).click()
        await B.get_by_placeholder('Ex.: Francisco').filter(visible=True).fill('Ana')
        await B.get_by_placeholder('nome@exemplo.pt').filter(visible=True).fill('ana@test.local')
        await B.get_by_placeholder('Mínimo 8 caracteres').filter(visible=True).fill('teste-ana-1234')
        await B.get_by_role('button', name='Criar conta').filter(visible=True).last.click()
        await B.wait_for_timeout(2500)
        t = await body(B)
        ok('após registo volta ao convite', 'Entrar na conta' in t and 'Casa' in t)
        await B.screenshot(path=f'{SHOTS}/02_convite.png')
        await B.get_by_text('Nenhuma — entrar como nova pessoa').filter(visible=True).click()
        await B.get_by_role('button', name='Entrar na conta').filter(visible=True).click()
        await B.wait_for_timeout(1500)
        ok('Ana entrou na conta', 'Total de despesas' in await body(B))
        group_url_b = B.url

        # 4. João paga 100 € por 4 ; Ana paga 100 € por 4
        await A.goto(group_url); await A.wait_for_timeout(1200)
        await A.get_by_label('Adicionar despesa').filter(visible=True).last.click()
        await A.wait_for_timeout(800)
        t = await body(A)
        ok('formulário com 4 participantes por omissão', 'Ana' in t and 'Pedro' in t and 'Maria' in t)
        await A.get_by_placeholder('0,00').filter(visible=True).fill('100')
        await A.wait_for_timeout(300)
        ok('pré-visualização 25 € por pessoa', '25,00 € por pessoa (4 pessoas)' in await body(A))
        await A.screenshot(path=f'{SHOTS}/03_nova_despesa.png')
        await add_expense(A, '100', 'Compras')
        await B.goto(group_url_b); await B.wait_for_timeout(1500)
        ok('Ana vê a despesa do João', 'Compras' in await body(B))
        await B.get_by_label('Adicionar despesa').filter(visible=True).last.click(); await B.wait_for_timeout(800)
        await add_expense(B, '100', 'Jantar')

        # 5. Saldos e acertos
        await A.goto(group_url); await A.wait_for_timeout(1500)
        await A.get_by_text('Saldos', exact=True).filter(visible=True).click(); await A.wait_for_timeout(400)
        t = await body(A)
        ok('saldos +50/+50/−50/−50', t.count('+50,00 €') == 2 and t.count('−50,00 €') == 2, re.sub(r'\s+', ' ', t[-400:]))
        await A.screenshot(path=f'{SHOTS}/04_saldos.png')
        await A.get_by_role('button', name=re.compile('Acertar contas')).filter(visible=True).click(); await A.wait_for_timeout(1000)
        t = await body(A)
        ok('apenas 2 transferências', 'Bastam 2 transferências' in t)
        await A.screenshot(path=f'{SHOTS}/05_acertar.png', full_page=True)
        cards = await A.get_by_role('button', name='Marcar como paga').filter(visible=True).count()
        ok('2 botões marcar como paga', cards == 2)
        # Ana abre a mesma página (fica com a lista "antiga")
        await B.goto(group_url_b + '/settle'); await B.wait_for_timeout(1200)
        await A.get_by_role('button', name='Marcar como paga').filter(visible=True).first.click(); await A.wait_for_timeout(1500)
        t = await body(A)
        ok('após pagamento resta 1 transferência', 'Bastam 1 transferência' in t)
        ok('pagamento no histórico', 'HISTÓRICO DE PAGAMENTOS' in t.upper() and 'Ainda não há pagamentos' not in t)
        # Ana tenta marcar a mesma transferência (lista desatualizada) → recusado, sem duplicar
        msgs = []
        B.on('dialog', lambda d: msgs.append(d.message))
        await B.get_by_role('button', name='Marcar como paga').filter(visible=True).first.click(); await B.wait_for_timeout(1500)
        t = await body(B)
        ok('pagamento duplicado é recusado', any('já foi registado' in m for m in msgs), ' | '.join(m.replace(chr(10),' ') for m in msgs))
        # liquidar o resto
        await A.reload(); await A.wait_for_timeout(1200)
        await A.get_by_role('button', name='Marcar como paga').filter(visible=True).first.click(); await A.wait_for_timeout(1500)
        ok('tudo acertado', 'Está tudo acertado' in await body(A))

        # 6. Despesa de 60 € sem a Maria → 20 € cada
        await A.goto(group_url); await A.wait_for_timeout(1200)
        await A.get_by_label('Adicionar despesa').filter(visible=True).last.click(); await A.wait_for_timeout(800)
        await A.get_by_placeholder('0,00').filter(visible=True).fill('60')
        await A.get_by_role('checkbox').filter(visible=True).filter(has_text='Maria').click(); await A.wait_for_timeout(300)
        ok('excluir Maria → 20 € x 3', '20,00 € por pessoa (3 pessoas)' in await body(A))
        await add_expense(A, '60', 'Gasolina')
        await A.get_by_text('Gasolina').filter(visible=True).first.click(); await A.wait_for_timeout(1000)
        t = await body(A)
        ok('detalhe: dividido por 3, 20 € cada', 'DIVIDIDO IGUALMENTE POR 3' in t.upper() and t.count('20,00 €') == 3)

        # 7. Editar para 10 € → 3,34 + 3,33 + 3,33
        await A.get_by_role('button', name='Editar').filter(visible=True).last.click(); await A.wait_for_timeout(800)
        await A.get_by_placeholder('0,00').filter(visible=True).fill('10')
        await A.get_by_role('button', name='Guardar alterações').filter(visible=True).click(); await A.wait_for_timeout(1500)
        t = await body(A)
        ok('editado: 3,34 + 3,33 + 3,33', t.count('3,34 €') == 1 and t.count('3,33 €') == 2 and 'editada 1×' in t)
        await A.screenshot(path=f'{SHOTS}/06_detalhe.png', full_page=True)
        await A.get_by_role('button', name='Eliminar').filter(visible=True).click(); await A.wait_for_timeout(1500)
        await A.goto(group_url); await A.wait_for_timeout(1200)
        ok('despesa eliminada', 'Gasolina' not in await body(A))

        # 8. Início, histórico, estatísticas, perfil
        await A.goto(BASE + '/'); await A.wait_for_timeout(1500)
        t = await body(A)
        ok('início: total 200 €', '200,00 €' in t)
        await A.screenshot(path=f'{SHOTS}/07_inicio.png', full_page=True)
        await A.goto(BASE + '/history'); await A.wait_for_timeout(1200)
        await A.get_by_placeholder('Pesquisar por descrição…').filter(visible=True).fill('jant'); await A.wait_for_timeout(500)
        t = await body(A)
        ok('pesquisa no histórico', '1 despesa' in t and 'Jantar' in t and 'Compras' not in t)
        await A.goto(BASE + '/stats'); await A.wait_for_timeout(1500)
        t = await body(A)
        ok('estatísticas', all(x in t.upper() for x in ('POR CATEGORIA','EVOLUÇÃO MENSAL','COMPARAÇÃO ENTRE MESES','POR PARTICIPANTE','POR CONTA')))
        await A.screenshot(path=f'{SHOTS}/08_stats.png', full_page=True)
        await B.goto(BASE + '/'); await B.wait_for_timeout(1500)
        await B.screenshot(path=f'{SHOTS}/09_inicio_desktop_escuro.png', full_page=True)

        # 9. Definições: histórico de alterações e categoria personalizada
        await A.goto(group_url + '/settings'); await A.wait_for_timeout(1500)
        t = await body(A)
        ok('histórico de alterações', 'adicionou "Compras"' in t and 'registou' in t and 'eliminou "Gasolina"' in t)
        await A.get_by_placeholder('Nome da nova categoria').filter(visible=True).fill('Animais')
        await A.get_by_role('button', name='Criar categoria').filter(visible=True).click(); await A.wait_for_timeout(1200)
        ok('categoria personalizada criada', 'Animais' in await body(A))
        await A.screenshot(path=f'{SHOTS}/10_definicoes.png', full_page=True)

        ok('sem erros JavaScript', not errs, '; '.join(errs[:3]))
        await b.close()
    fails = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(fails)}/{len(results)} passaram')

asyncio.run(main())
