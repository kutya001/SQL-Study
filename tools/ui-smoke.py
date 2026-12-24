"""Быстрая проверка интерфейса в настоящем браузере (необязательно для работы курса).

Нужны: Python 3.9+, `pip install playwright` и `python -m playwright install chromium`.
    python3 tools/ui-smoke.py            # режим сайта (http) и из папки (file://)
    python3 tools/ui-smoke.py --show     # то же, с видимым окном браузера

Проверяет: стартовую страницу, хранение в браузере, вход, решение задачи тренажёра,
загрузку учебных баз из schemas/index.js, песочницу с USE, таблицу результата (общий компонент),
схему на canvas, фильтр тренажёра по командам, сохранение после перезагрузки,
подсказки и экскурсии (каждый шаг находит свой элемент — на компьютере и на телефоне)
и отсутствие ошибок в консоли.
"""
import asyncio, os, subprocess, sys, tempfile, time, pathlib
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOW = '--show' in sys.argv
PORT = 8765

async def scenario(browser, url, tag, errors):
    ctx = await browser.new_context(viewport={'width': 1300, 'height': 900})
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(f'{tag}: {e}'))
    pg.on('console', lambda m: m.type == 'error' and errors.append(f'{tag}: {m.text}'))
    await pg.goto(url); await pg.wait_for_timeout(800)
    await pg.get_by_text('Хранить в браузере', exact=True).click(); await pg.wait_for_timeout(400)
    await pg.fill('input[placeholder^="Фамилия и имя"]', 'Тестов Тест'); await pg.get_by_text('Создать и начать').click()
    await pg.wait_for_timeout(1500)
    packs = await pg.evaluate("Packs.all().map(p => p.id)")
    assert {'bank', 'shop', 'sewing', 'cargo'} <= set(packs), f'{tag}: не все базы загружены: {packs}'
    await pg.goto(url + '#/t/t1-01'); await pg.wait_for_timeout(500)
    sol = await pg.evaluate("App.trainerTasks().filter(t => t.id === 't1-01')[0].solution")
    await pg.locator('textarea.ed-ta').first.fill(sol); await pg.locator('.task-btns .btn.primary').first.click(); await pg.wait_for_timeout(500)
    fb = await pg.inner_text('.task-fb')
    assert 'Отлично' in fb or 'Верно' in fb, f'{tag}: задача не засчитана: {fb[:80]}'
    await pg.goto(url + '#/sandbox/sewing'); await pg.wait_for_timeout(500)
    await pg.locator('textarea.ed-ta').first.fill("USE Cargo;\nSELECT COUNT(*) AS N FROM Shipments;")
    await pg.locator('.task-btns .btn.primary').first.click(); await pg.wait_for_timeout(600)
    # таблица результата — общий компонент: сортировка из кода и фильтр по значению
    grid = await pg.evaluate("""(() => {
      const el = document.querySelector('.res-pane .dg'); if (!el || !el.dataGrid) return null;
      return { rows: el.dataGrid.view.length, head: el.querySelectorAll('th .th-f').length };
    })()""")
    assert grid and grid['rows'] == 1 and grid['head'] == 1, f'{tag}: таблица результата не на общем компоненте: {grid}'
    # схема базы рисуется на canvas
    await pg.goto(url + '#/schema/bank'); await pg.wait_for_timeout(900)
    erd = await pg.evaluate("""(() => {
      const c = document.querySelector('.erdc-canvas'); if (!c) return null;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, seen = new Set();
      for (let i = 0; i < d.length; i += 4 * 97) seen.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]);
      const r = c.getBoundingClientRect(), k = window.devicePixelRatio || 1;
      return { colors: seen.size, tables: window.__erdLast.nodes.length, links: window.__erdLast.edges.length,
        canvas: c.width + 'x' + c.height, screen: (r.width * k) + 'x' + (r.height * k),
        exact: Math.abs(c.width - r.width * k) <= 1 && Math.abs(c.height - r.height * k) <= 1 };
    })()""")
    assert erd and erd['colors'] > 12 and erd['tables'] == 9 and erd['links'] == 8, f'{tag}: схема не нарисована: {erd}'
    # холст схемы совпадает с экраном «пиксель в пиксель» — иначе браузер растягивает картинку и схема мутная
    assert erd['exact'], f'{tag}: размер холста схемы не равен размеру на экране (схема будет мутной): {erd}'
    # тренажёр: фильтр по командам
    await pg.goto(url + '#/trainer/0/bank'); await pg.wait_for_timeout(500)
    await pg.locator('.chip.cmd', has_text='HAVING').first.click(); await pg.wait_for_timeout(400)
    found = await pg.evaluate("App.user.settings.trainerCmds.join(',') + ':' + document.querySelectorAll('.tr-row').length")
    assert found.startswith('having:') and int(found.split(':')[1]) >= 1, f'{tag}: фильтр тренажёра по командам не работает: {found}'
    await pg.locator('.cmd-reset').click(); await pg.wait_for_timeout(300)
    # оформление: окно с палитрами, смена палитры и темы
    await pg.locator('.tb-pal').click(); await pg.wait_for_timeout(400)
    cards = await pg.locator('.modal .pal-card').count()
    assert cards == len(await pg.evaluate("App.PALETTES")) and cards >= 2, f'{tag}: в окне оформления не все палитры: {cards}'
    before = await pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--primary').trim()")
    await pg.locator('.modal .pal-card[data-palette="amber"]').click(); await pg.wait_for_timeout(500)
    await pg.locator('.modal .theme-seg .seg-btn[data-theme-val="dark"]').click(); await pg.wait_for_timeout(500)
    look = await pg.evaluate("""(() => {
      const d = document.documentElement;
      return { pal: d.getAttribute('data-palette'), theme: d.getAttribute('data-theme'), primary: getComputedStyle(d).getPropertyValue('--primary').trim(),
        saved: App.user.settings.palette + '/' + App.user.settings.theme, on: document.querySelector('.modal .pal-card.on').getAttribute('data-palette') };
    })()""")
    assert look['pal'] == 'amber' and look['theme'] == 'dark' and look['primary'] != before and look['saved'] == 'amber/dark' and look['on'] == 'amber', f'{tag}: палитра или тема не переключились: {look}'
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
    # у каждой палитры из списка есть свои цвета в стилях — и для светлой, и для тёмной темы
    uniq = await pg.evaluate("""(() => {
      const d = document.documentElement, keep = [d.getAttribute('data-theme'), d.getAttribute('data-palette')], out = {};
      for (const t of ['light', 'dark']) {
        d.setAttribute('data-theme', t);
        out[t] = new Set(App.PALETTES.map(p => { d.setAttribute('data-palette', p.id); const cs = getComputedStyle(d); return cs.getPropertyValue('--primary') + cs.getPropertyValue('--grad') + cs.getPropertyValue('--bg'); })).size;
      }
      d.setAttribute('data-theme', keep[0]); d.setAttribute('data-palette', keep[1]);
      return out;
    })()""")
    assert uniq['light'] == cards and uniq['dark'] == cards, f'{tag}: у части палитр нет своих цветов в css/app.css: {uniq}'
    xp = await pg.evaluate("App.user.xp")
    await pg.reload(); await pg.wait_for_timeout(1200)
    early = await pg.evaluate("document.documentElement.getAttribute('data-palette') + '/' + document.documentElement.getAttribute('data-theme')")
    assert early == 'amber/dark', f'{tag}: оформление не восстановилось после перезагрузки: {early}'
    await pg.locator('.continue-btn').click(); await pg.wait_for_timeout(1000)
    xp2 = await pg.evaluate("App.user.xp")
    assert xp2 == xp and xp > 0, f'{tag}: прогресс не сохранился ({xp} → {xp2})'
    print(f'  {tag}: базы {", ".join(packs)}; задача засчитана; таблица, схема, фильтр тренажёра и смена палитры работают; XP {xp} сохранился после перезагрузки')
    await ctx.close()

# Подсказки и экскурсии: на компьютере и на телефоне каждый шаг каждой экскурсии находит свой элемент,
# экскурсия проходится от начала до конца, работают меню «?», метки-подсказки и страница «О курсе».
async def guide(browser, url, tag, errors, phone):
    ctx = await browser.new_context(**({'viewport': {'width': 390, 'height': 800}, 'is_mobile': True, 'has_touch': True} if phone else {'viewport': {'width': 1440, 'height': 900}}))
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(f'{tag}: {e}'))
    pg.on('console', lambda m: m.type == 'error' and errors.append(f'{tag}: {m.text}'))
    await pg.goto(url); await pg.wait_for_timeout(900)
    await pg.locator('.start-help').click(); await pg.wait_for_timeout(300)
    assert await pg.locator('.modal .help-about').count() == 1, f'{tag}: на странице входа не открылось окно «О курсе»'
    await pg.keyboard.press('Escape')
    await pg.get_by_text('Хранить в браузере').click(); await pg.wait_for_timeout(300)
    await pg.fill('input[placeholder^="Фамилия и имя"]', 'Проверка Подсказок')
    await pg.get_by_text('Создать и начать').click(); await pg.wait_for_timeout(1300)
    # первое знакомство: предложение на главной и точка на кнопке «?»
    assert await pg.locator('.guide-offer').count() == 1, f'{tag}: нет предложения экскурсии при первом входе'
    assert await pg.evaluate('Guide.isNew()'), f'{tag}: кнопка «?» не отмечена на новой странице'
    await pg.locator('.guide-offer .btn.primary').click(); await pg.wait_for_timeout(400)
    n = await pg.evaluate("Guide.usable('intro').length")
    assert await pg.evaluate('Guide.active()') == 'intro' and n >= 8, f'{tag}: знакомство не началось ({n} шагов)'
    for i in range(n):
        box = await pg.evaluate("""(() => { const p = document.querySelector('.guide-pop').getBoundingClientRect(); return p.left >= 0 && p.top >= 0 && p.right <= innerWidth + 1 && p.bottom <= innerHeight + 1; })()""")
        assert box, f'{tag}: пояснение шага {i + 1} выходит за экран'
        await pg.locator('.guide-pop .btn.primary').click(); await pg.wait_for_timeout(120)
    st = await pg.evaluate("({active: Guide.active(), seen: App.user.settings.guide.seen.intro, offer: document.querySelectorAll('.guide-offer').length, dot: Guide.isNew()})")
    assert st == {'active': None, 'seen': 1, 'offer': 0, 'dot': False}, f'{tag}: знакомство не завершилось: {st}'
    # две базы — чтобы на страницах были переключатели баз
    await pg.evaluate("(() => { const u = App.user; Packs.all().slice(0, 2).forEach(p => Packs.setActive(u, p.id, true)); App.save(); })()")
    task = await pg.evaluate("(App.trainerTasks().find(t => t.hint) || {}).id")
    lesson = await pg.evaluate("""(() => { for (const x of App.allLessons()) { const k = x.l.steps.findIndex(s => s.t === 'example'); if (k >= 0) return App.lessonHref(x.m, x.i, k); } return null; })()""")
    module = await pg.evaluate("(() => { const m = App.modules().find(m => m.homework && m.homework.length); return m ? App.modHref(m) : null; })()")
    pages = [('intro', '#/home'), ('module', module), ('lesson', lesson), ('task', '#/t/' + task), ('trainer', '#/trainer'), ('games', '#/games'), ('gamemod', '#/games/m01'), ('play', '#/play/round/m01'), ('sandbox', '#/sandbox'),
             ('schema', '#/schema'), ('packs', '#/packs'), ('profile', '#/profile'), ('cheat', '#/cheat'), ('ach', '#/ach')]
    total = 0
    for tid, href in pages:
        assert href, f'{tag}: для экскурсии «{tid}» не нашлось страницы'
        await pg.goto(url + href); await pg.wait_for_timeout(700)
        if tid in ('task', 'sandbox'):   # результат запроса — тоже шаг экскурсии
            if tid == 'task': await pg.locator('textarea.ed-ta').first.fill('SELECT TOP (5) * FROM Clients;')
            await pg.locator('[data-guide="run"]').first.click(); await pg.wait_for_timeout(400)
        assert await pg.evaluate("(Guide.pageTour() || {}).id") == tid, f'{tag}: странице {href} назначена не та экскурсия'
        miss = await pg.evaluate(f"Guide.missing('{tid}')")
        assert not miss, f'{tag}: экскурсия «{tid}» ({href}) не находит элементы: {miss}'
        if tid in ('task', 'sandbox'):
            miss = await pg.evaluate("Guide.missing('grid')")
            assert not miss, f'{tag}: экскурсия «grid» на странице {href} не находит элементы: {miss}'
        ok = await pg.evaluate(f"Guide.start('{tid}')")
        k = await pg.evaluate(f"Guide.usable('{tid}').length")
        assert ok and k >= 1, f'{tag}: экскурсия «{tid}» не запустилась'
        for i in range(k):
            geo = await pg.evaluate("""(() => { const p = document.querySelector('.guide-pop').getBoundingClientRect(), h = document.querySelector('.guide-hole'), r = h.getBoundingClientRect();
              return { pop: p.left >= 0 && p.top >= 0 && p.right <= innerWidth + 1 && p.bottom <= innerHeight + 1, hole: h.style.display === 'none' || (r.bottom > 0 && r.top < innerHeight && r.width > 6 && r.height > 6) }; })()""")
            assert geo['pop'] and geo['hole'], f'{tag}: «{tid}», шаг {i + 1}: пояснение или подсветка вне экрана: {geo}'
            await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(90)
        assert await pg.evaluate('Guide.active()') is None, f'{tag}: экскурсия «{tid}» не закрылась после последнего шага'
        total += k
    # меню «?», метки-подсказки, страница «О курсе»
    await pg.goto(url + '#/trainer'); await pg.wait_for_timeout(600)
    await pg.evaluate('Guide.menu()'); await pg.wait_for_timeout(300)
    assert await pg.locator('.modal .guide-menu .menu-item').count() >= 4, f'{tag}: в меню «Помощь» не хватает пунктов'
    await pg.locator('.modal .guide-menu .menu-item').nth(1).click(); await pg.wait_for_timeout(400)
    marks = await pg.locator('.guide-mark').count()
    assert marks >= 3, f'{tag}: метки-подсказки не появились ({marks})'
    await pg.locator('.guide-mark').nth(1).click(); await pg.wait_for_timeout(300)
    assert await pg.evaluate('Guide.active()') == 'trainer' and await pg.locator('.guide-mark').count() == 0, f'{tag}: нажатие на метку не открыло пояснение'
    await pg.keyboard.press('Escape')
    await pg.goto(url + '#/help'); await pg.wait_for_timeout(500)
    rows = await pg.locator('.help-row').count(); tours = await pg.evaluate('Guide.tours.length')
    assert rows >= tours and await pg.locator('.help-faq details').count() >= 5, f'{tag}: страница «О курсе» неполная ({rows} строк)'
    await pg.locator('button[data-tour="grid"]').click(); await pg.wait_for_timeout(1300)
    assert await pg.evaluate("[location.hash.indexOf('#/sandbox') === 0, Guide.active()]") == [True, 'grid'], f'{tag}: экскурсия по таблице не открылась со страницы «О курсе»'
    await pg.keyboard.press('Escape')
    over = await pg.evaluate('document.documentElement.scrollWidth - innerWidth')
    assert over <= 0, f'{tag}: горизонтальная прокрутка ({over}px)'
    print(f'  {tag}: знакомство — {n} шагов; экскурсий по страницам {len(pages)}, шагов пройдено {total}; меню «?», метки и «О курсе» работают')
    await ctx.close()

# Игры: каждое задание каждого модуля показывается, помещается на экран и принимает верный ответ; режимы проходятся до итога;
# прогресс курса (уроки, задания, модули) от игр не меняется.
COURSE_PART = "JSON.stringify([App.user.lessons, App.user.items, App.user.modulesDone])"
async def games(browser, url, tag, errors, phone):
    ctx = await browser.new_context(**({'viewport': {'width': 360, 'height': 740}, 'is_mobile': True, 'has_touch': True} if phone else {'viewport': {'width': 1300, 'height': 860}}))
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(f'{tag}: {e}'))
    pg.on('console', lambda m: m.type == 'error' and errors.append(f'{tag}: {m.text}'))
    await pg.goto(url); await pg.wait_for_timeout(900)
    await pg.get_by_text('Хранить в браузере', exact=True).click(); await pg.wait_for_timeout(300)
    await pg.fill('input[placeholder^="Фамилия и имя"]', 'Проверка Игр')
    await pg.get_by_text('Создать и начать').click(); await pg.wait_for_timeout(1200)
    await pg.evaluate("App.setPref('bg', 'off')")
    await pg.evaluate("App.afterProgress()")   # курс сам заводит пустые записи уроков при первом действии — это не игры
    before = await pg.evaluate(COURSE_PART)
    over = "document.documentElement.scrollWidth - innerWidth"
    async def ended(what):
        try: await pg.wait_for_selector('.gp-end', timeout=6000)
        except Exception: raise AssertionError(f'{tag}: {what}: нет экрана итога')
        assert await pg.evaluate(over) <= 0, f'{tag}: {what}: горизонтальная прокрутка'
    async def click(sel):
        await pg.evaluate("(s) => document.querySelector(s).click()", sel)
    mods = await pg.evaluate("Object.keys(GAMES.modules)")
    await pg.goto(url + '#/games'); await pg.wait_for_timeout(300)
    assert await pg.locator('.g-node').count() == len(mods) and await pg.evaluate(over) <= 0, f'{tag}: страница «Игры» неполная'
    kinds, n = set(), 0
    for m in mods:
        total = await pg.evaluate("(m) => GAMES.modules[m].tasks.length", m)
        guard = 0
        # играем раунды, пока не встретятся все задания модуля; первое задание первого раунда — с ошибкой не трогаем
        while await pg.evaluate("(m) => Object.keys((App.user.games || {seen: {}}).seen).filter(k => k.startsWith(m + ':')).length", m) < total:
            guard += 1; assert guard < 6, f'{tag}: {m}: не все задания встретились в раундах'
            await pg.evaluate("(m) => App.go('#/play/round/' + m)", m); await pg.wait_for_timeout(120)
            for _ in range(8):
                k = await pg.evaluate("Games.cur && Games.cur.kind")
                assert k, f'{tag}: {m}: раунд прервался'
                kinds.add(k); n += 1
                assert await pg.evaluate(over) <= 0, f'{tag}: {m}, {k}: горизонтальная прокрутка'
                await pg.evaluate("Games.cur.solve()")
                if k == 'pairs': await pg.wait_for_selector('.gp-foot.ok', timeout=3000)
                else:
                    assert not await pg.evaluate("document.querySelector('.gp-go').disabled"), f'{tag}: {m}, {k}: кнопка «Проверить» не включилась'
                    await click('.gp-go')
                cls = await pg.evaluate("document.querySelector('.gp-foot').className")
                assert 'ok' in cls, f'{tag}: {m}, {k}: верный ответ не принят: ' + str(await pg.evaluate("JSON.stringify(Games.cur.task.t)"))
                await click('.gp-go'); await pg.wait_for_timeout(20)
            await ended(f'{m}, раунд')
            await pg.evaluate("App.go('#/games')"); await pg.wait_for_timeout(40)
        for mode in ('pairs', 'cross'):
            await pg.evaluate("(h) => App.go(h)", f'#/play/{mode}/{m}'); await pg.wait_for_timeout(100)
            assert await pg.evaluate(over) <= 0, f'{tag}: {m}, {mode}: горизонтальная прокрутка'
            await pg.evaluate("Games.cur.solve()"); await ended(f'{m}, {mode}')
    assert kinds == {'q', 'tf', 'res', 'bug', 'build', 'gap', 'rows', 'sort', 'group', 'order', 'pairs'}, f'{tag}: встретились не все виды заданий: {kinds}'
    await pg.evaluate("App.go('#/play/test/m03')"); await pg.wait_for_timeout(100)
    for _ in range(10):
        await pg.evaluate("Games.cur.solve()"); await click('.gp-go'); await click('.gp-go'); await pg.wait_for_timeout(20)
    await ended('тест')
    await pg.evaluate("App.go('#/play/warm')"); await pg.wait_for_timeout(100)
    for _ in range(6):
        await pg.evaluate("Games.cur.solve()")
        await pg.wait_for_timeout(450)
        if not await pg.evaluate("document.querySelector('.gp-foot').classList.contains('ok')"): await click('.gp-go')
        await click('.gp-go'); await pg.wait_for_timeout(20)
    await ended('разминка')
    await pg.evaluate("App.go('#/play/cards/m01')"); await pg.wait_for_timeout(100)
    for _ in range(24):   # на загруженной машине карточка переворачивается дольше
        if await pg.locator('.gp-end').count(): break
        await pg.evaluate("Games.cur && Games.cur.solve()"); await pg.wait_for_timeout(260)
    await ended('карточки')
    await pg.evaluate("Games.blitzSec = 2; App.go('#/play/blitz')"); await pg.wait_for_timeout(100)
    for _ in range(6): await pg.evaluate("Games.cur && Games.cur.solve()")
    await ended('блиц')
    # ошибки: пять неверных ответов — жизни кончились, задания попали в «Мои ошибки»
    await pg.evaluate("App.go('#/play/round/m01')"); await pg.wait_for_timeout(100)
    for _ in range(14):
        if await pg.locator('.gp-end').count(): break
        bad = await pg.evaluate("""(() => { const t = Games.cur.task.t; if (t[0] !== 'q' && t[0] !== 'tf') return false; Games.cur.solve(); const o = [...document.querySelectorAll('.q-opt')].find(b => !b.classList.contains('sel')); o.click(); return true; })()""")
        if not bad: await pg.evaluate("Games.cur.solve()"); await pg.wait_for_timeout(450)
        if not await pg.evaluate("/ok|bad/.test(document.querySelector('.gp-foot').className)"): await click('.gp-go')
        await click('.gp-go'); await pg.wait_for_timeout(20)
    assert await pg.evaluate("Object.keys(App.user.games.miss).length") > 0, f'{tag}: ошибки не запомнились'
    assert await pg.evaluate(COURSE_PART) == before, f'{tag}: игры изменили прогресс курса'
    g = await pg.evaluate("({ s: Games.stats(), xp: App.user.xp })")
    assert g['s']['played'] == len(mods) and g['s']['cross'] == len(mods), f'{tag}: итоги игр не сохранились: {g}'
    print(f'  {tag}: модулей {len(mods)}, заданий сыграно {n}, видов {len(kinds)}; тест, разминка, карточки, блиц, пары и кроссворды проходят; прогресс курса не изменился')
    await ctx.close()

# Прогресс, созданный до появления игр (без поля games), открывается без потерь
async def old_progress(browser, url, tag, errors):
    ctx = await browser.new_context(viewport={'width': 1200, 'height': 800}); pg = await ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(f'{tag}: {e}'))
    await pg.goto(url); await pg.wait_for_timeout(900)
    await pg.get_by_text('Хранить в браузере', exact=True).click(); await pg.wait_for_timeout(300)
    await pg.fill('input[placeholder^="Фамилия и имя"]', 'Давний Ученик')
    await pg.get_by_text('Создать и начать').click(); await pg.wait_for_timeout(1200)
    await pg.evaluate("""(() => { const u = App.user, m = App.module('m01');
      m.lessons.forEach(l => { App.lessonItems(l).forEach(id => { u.items[id] = { ok: true, tries: 2, at: '2026-11-01T00:00:00Z', sql: 'SELECT 1' }; }); u.lessons[l.id] = { visited: true, finished: true, done: true, at: '2026-11-01T00:00:00Z', step: 3 }; });
      (m.homework || []).forEach(t => { u.items[t.id] = { ok: true, tries: 1 }; }); u.modulesDone.m01 = '2026-11-01T00:00:00Z'; u.xp = 777; delete u.games; App.save(); })()""")
    before = await pg.evaluate(COURSE_PART); await pg.wait_for_timeout(400)
    await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.locator('.continue-btn').click(); await pg.wait_for_timeout(900)
    for href in ('#/home', '#/games', '#/games/m01', '#/m/m01', '#/profile', '#/ach'):
        await pg.evaluate("(h) => App.go(h)", href); await pg.wait_for_timeout(200)
        assert await pg.locator('.err-box').count() == 0, f'{tag}: ошибка на странице {href}'
    st = await pg.evaluate("({ xp: App.user.xp, done: App.moduleState(App.module('m01')).complete })")
    assert await pg.evaluate(COURSE_PART) == before and st == {'xp': 777, 'done': True}, f'{tag}: прогресс изменился: {st}'
    # после обновления — один раз «Курс обновлён», номер версии внизу страницы
    await pg.evaluate("localStorage.removeItem('sqlkurs.seenVersion'); App.go('#/trainer')"); await pg.wait_for_timeout(200)
    await pg.evaluate("App.go('#/home')"); await pg.wait_for_timeout(300)
    assert await pg.locator('.ver-new').count() == 1 and await pg.evaluate("CHANGELOG[0].v") in await pg.locator('#foot').inner_text(), f'{tag}: версия курса не показана'
    await pg.evaluate("document.querySelector('.ver-new .primary').click()")
    assert await pg.locator('.modal .ver').count() == await pg.evaluate("CHANGELOG.length") and await pg.locator('.ver-new').count() == 0, f'{tag}: окно «Что нового»'
    assert await pg.evaluate(COURSE_PART) == before, f'{tag}: показ версии изменил прогресс'
    print(f'  {tag}: уроки, задания, модули и XP на месте; версия и «Что нового» показаны'); await ctx.close()

# Установка и работа без интернета: файлы курса в кэше, без сети курс открывается, прогресс на месте
async def pwa(browser, url, tag, errors):
    ctx = await browser.new_context(viewport={'width': 1200, 'height': 800}); pg = await ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(f'{tag}: {e}'))
    await pg.goto(url); await pg.wait_for_timeout(900)
    await pg.evaluate("navigator.serviceWorker.ready.then(() => 1)")
    await pg.get_by_text('Хранить в браузере', exact=True).click(); await pg.wait_for_timeout(300)
    await pg.fill('input[placeholder^="Фамилия и имя"]', 'Без Сети')
    await pg.get_by_text('Создать и начать').click(); await pg.wait_for_timeout(1000)
    await pg.evaluate("App.user.xp = 55; App.save()")
    await ctx.set_offline(True); await pg.reload(); await pg.wait_for_timeout(1300)
    await pg.locator('.continue-btn').click(); await pg.wait_for_timeout(700)
    assert await pg.evaluate("App.user.xp") == 55 and await pg.evaluate("Packs.all().length") >= 4, f'{tag}: без сети курс не открылся полностью'
    print(f'  {tag}: без интернета курс открывается, прогресс на месте'); await ctx.close()

# Анимации: все сцены, варианты и кадры помещаются на экран, вопросы и кнопки работают, прогресс не меняется
SCENES_JS = r'''async () => {
 const out=[]; let n=0; const W=document.documentElement.clientWidth;
 for (const kind of ['modules','lessons']) for (const id of Object.keys(SCENES[kind])) {
  const sc=SCENES[kind][id]; let combos=[{}];
  Object.keys(sc.params||{}).forEach(k=>{combos=combos.flatMap(c=>SceneKit.options(sc.params[k]).map(o=>({...c,[k]:o[1]})));});
  U.closeModals(); Scenes.open(kind,id); const root=document.querySelector('.sc-modal .sc'), s=root.scene, st=root.querySelector('.sc-stage');
  for (const c of combos){ for(const k in c) s.set(k,c[k]);
   for(let i=0;i<s.count();i++){ s.go(i); n++; const w=id+' '+JSON.stringify(c)+' #'+(i+1), b=root.getBoundingClientRect();
     root.querySelectorAll('.sc-chip,.sc-cell,.sc-pt span,.sc-tick span,.sc-span span,.sc-big').forEach(e=>{const r=e.getBoundingClientRect(); if(r.right>b.right+2||r.left<b.left-2) out.push(w+' за краем: '+e.textContent);});
     const L=[...root.querySelectorAll('.sc-pt span,.sc-span span')].map(e=>[e.textContent,e.getBoundingClientRect()]);
     L.forEach((a,x)=>L.slice(x+1).forEach(q=>{ if(a[1].left<q[1].right-1&&q[1].left<a[1].right-1&&a[1].top<q[1].bottom-2&&q[1].top<a[1].bottom-2) out.push(w+' наезд: '+a[0]+' / '+q[0]); }));
     if(st.offsetHeight>parseFloat(st.style.minHeight)+1) out.push(w+' сцена выросла '+st.offsetHeight+'>'+st.style.minHeight);
   }}}
 U.closeModals(); return [n,out]; }'''
async def scenes(browser, url, tag, errors, phone):
    size = {'viewport': {'width': 360, 'height': 740}, 'is_mobile': True, 'has_touch': True} if phone else {'viewport': {'width': 1300, 'height': 900}}
    ctx = await browser.new_context(**size); pg = await ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(f'{tag}: {e}'))
    await pg.goto(url); await pg.wait_for_timeout(700)
    await pg.get_by_text('Хранить в браузере', exact=True).click(); await pg.wait_for_timeout(300)
    await pg.fill('input[placeholder^="Фамилия и имя"]', 'Анимации Проверка')
    await pg.get_by_text('Создать и начать').click(); await pg.wait_for_timeout(700)
    await pg.evaluate("App.user.lessons['m03l1'] = { visited: true, step: 0 }; App.afterProgress(); App.save()")
    before = await pg.evaluate(COURSE_PART)
    # живой показ: вопрос с выбором строк, вопрос с вариантами, показ подряд, клавиатура
    await pg.evaluate("Scenes.open('lessons', 'm03l1')"); await pg.locator('.sc-modal .sc-next').click()
    for i in (0, 2, 5): await pg.locator('.sc-modal tr.can').nth(i).click()   # 300, 700 и 500 — больше 250
    await pg.locator('.sc-modal .sc-check').click(); await pg.wait_for_timeout(900)
    assert await pg.locator('.sc-modal .sc-fb.ok').count() == 1, f'{tag}: верный выбор строк не засчитан'
    await pg.evaluate("U.closeModals(); Scenes.open('lessons', 'm09l1')"); await pg.locator('.sc-modal .sc-next').click()
    await pg.locator('.sc-modal .sc-an', has_text='Все 5').click(); await pg.wait_for_timeout(1500)
    assert await pg.locator('.sc-modal .sc-links path').count() == 5 and await pg.locator('.sc-modal .sc-fb.ok').count() == 1, f'{tag}: линии JOIN не нарисованы'
    await pg.keyboard.press('Escape'); await pg.evaluate("Scenes.open('lessons', 'm13l1')")
    await pg.locator('.sc-modal [title^="Смотреть подряд"]').click(); await pg.wait_for_timeout(1200)
    assert await pg.locator('.sc-modal .sc-ans').count() == 1, f'{tag}: показ подряд не дошёл до вопроса'
    await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(300)
    assert await pg.evaluate("document.querySelector('.sc-modal .sc').scene.at()") == 1, f'{tag}: стрелка не листает кадры'
    await pg.evaluate("U.closeModals()"); await pg.wait_for_timeout(900)
    await pg.emulate_media(reduced_motion='reduce')
    n, out = await pg.evaluate(SCENES_JS)
    assert n > 800 and not out, f'{tag}: кадры с замечаниями: {out[:6]}'
    # страницы: урок открывается с того же шага, кнопка анимации есть на каждом шаге, общий список
    await pg.evaluate("App.go('#/m/m03')"); await pg.wait_for_timeout(300)
    assert await pg.locator('.sc-fold[open] .sc, .sc-launch').count() == 1, f'{tag}: на странице модуля нет анимации'
    await pg.evaluate("App.go('#/l/m03/1')"); await pg.wait_for_timeout(300)
    assert await pg.locator('.lesson-body .sc, .lesson-body .sc-launch').count() == 1 and await pg.locator('.sdot.active').inner_text() == '1', f'{tag}: анимация на первом шаге урока'
    await pg.evaluate("App.go('#/anim')"); await pg.wait_for_timeout(300)
    assert await pg.locator('.sc-card').count() >= 56, f'{tag}: в списке не все анимации'
    assert await pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), f'{tag}: страница шире экрана'
    await pg.evaluate("App.afterProgress()")
    assert await pg.evaluate(COURSE_PART) == before, f'{tag}: анимации изменили прогресс уроков'
    print(f'  {tag}: {n} кадров, вопросы и показ работают, прогресс не тронут'); await ctx.close()

# Свой запрос в движении, «Где расхождение», повторение, экзамен, поиск, сводка преподавателя, сообщение об ошибке
async def study(browser, url, tag, errors, phone):
    size = {'viewport': {'width': 390, 'height': 800}, 'is_mobile': True, 'has_touch': True} if phone else {'viewport': {'width': 1300, 'height': 900}}
    ctx = await browser.new_context(accept_downloads=True, **size); pg = await ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(f'{tag}: {e}'))
    fits = "document.documentElement.scrollWidth <= innerWidth + 1"
    async def go(h): await pg.evaluate('h => App.go(h)', h); await pg.wait_for_timeout(300); assert await pg.evaluate(fits), f'{tag}: {h} шире экрана'
    await pg.goto(url); await pg.wait_for_timeout(700)
    await pg.get_by_text('Хранить в браузере', exact=True).click(); await pg.wait_for_timeout(300)
    await pg.fill('input[placeholder^="Фамилия и имя"]', 'Учёба Проверка')
    await pg.get_by_text('Создать и начать').click(); await pg.wait_for_timeout(700)
    # неверный ответ: расхождение и показ запроса в движении
    await go('#/t/t1-01'); await pg.locator('.task textarea').first.fill("SELECT BranchName, Address FROM Branches")
    await pg.locator('[data-guide=check]').click(); await pg.get_by_text('Где расхождение').click()
    txt = await pg.locator('.live-cmp').inner_text(); n = await pg.evaluate("TSQL.execute(\"SELECT COUNT(*) FROM Branches WHERE City <> N'Бишкек'\", App.dbFor('bank'), {}).results[0].rows[0][0]")
    assert f'Лишние строки: {n}' in txt and 'WHERE' in txt, f'{tag}: окно «Где расхождение»: {txt}'
    await pg.get_by_text('Показать мой запрос в движении').click(); await pg.wait_for_timeout(500)
    assert await pg.locator('.sc-modal .sc-table tbody tr').count() >= 3, f'{tag}: запрос не показан в движении'
    await pg.keyboard.press('Escape'); await go('#/sandbox/bank')
    await pg.locator('#view textarea').first.fill("WITH T AS (SELECT c.City, a.Balance FROM Clients c LEFT JOIN Accounts a ON a.ClientID = c.ClientID WHERE c.Email IS NOT NULL)\nSELECT TOP (3) City, COUNT(*) AS n FROM T GROUP BY City HAVING COUNT(*) > 3 ORDER BY n DESC")
    await pg.locator('.task-btns .btn.primary').first.click(); await pg.wait_for_timeout(300); await pg.locator('.live-btn').click(); await pg.wait_for_timeout(400)
    assert await pg.locator('.sc-modal .sc-opt').count() == 2, f'{tag}: CTE и основной запрос — две части'
    for part in (0, 1):
        await pg.locator('.sc-modal .sc-opt').nth(part).click(); count = await pg.evaluate("document.querySelector('.sc-modal .sc').scene.count()")
        for i in range(count - 1): await pg.locator('.sc-modal .sc-next').click(); await pg.wait_for_timeout(60)
        assert await pg.locator('.sc-modal .sc-table.res').count() == 1, f'{tag}: показ части {part + 1} не дошёл до результата'
    await pg.wait_for_timeout(900); await pg.keyboard.press('Escape')
    # повторение: решённое давно возвращается, прогресс уроков не меняется
    await pg.evaluate("""() => { const at = new Date(Date.now() - 9 * 864e5).toISOString(); Study.tasks().slice(0, 9).forEach((x, i) => App.user.items[x.t.id] = { ok: true, tries: 1 + i % 3, firstTry: i % 3 === 0, at, sql: 'SELECT 1' }); App.afterProgress(); }""")
    before = await pg.evaluate(COURSE_PART); await go('#/repeat')
    assert await pg.locator('.sdot').count() == 5, f'{tag}: на день должно быть 5 задач'
    assert await pg.locator('.task textarea').first.input_value() == '', f'{tag}: прошлый ответ не должен подставляться'
    for i in range(5):
        sql = await pg.evaluate("i => { const id = App.user.repeat.day.ids[i]; return Study.tasks().find(x => x.t.id === id).t.solution }", i)
        await pg.locator('.sdot').nth(i).click(); await pg.locator('.task textarea').first.fill(sql); await pg.locator('[data-guide=check]').click(); await pg.wait_for_timeout(80)
    rep = await pg.evaluate("App.user.repeat"); assert rep['total'] == 5 and all(v[0] == 1 for v in rep['box'].values()), f'{tag}: повторение не засчитано: {rep}'
    assert await pg.evaluate(COURSE_PART) == before, f'{tag}: повторение изменило прогресс уроков'
    # экзамен: ответы переживают перезагрузку, проверка — после завершения
    await go('#/exam'); await pg.locator('[data-guide=exam-start]').click(); await pg.locator('.modal .btn.primary').click(); await pg.wait_for_timeout(400)
    assert await pg.locator('.sdot').count() == 18 and await pg.locator('.task [data-guide=check], .task [data-guide=solution], .task [data-guide=hint]').count() == 0, f'{tag}: на экзамене 18 задач без проверки и подсказок'
    ids = await pg.evaluate('App.user.exam.cur.ids'); sol = lambda i: pg.evaluate("id => COURSE.exam.tasks.find(t => t.id === id).solution", ids[i])
    await pg.locator('.task textarea').first.fill(await sol(0)); await pg.locator('[data-guide=run]').click(); await pg.wait_for_timeout(1000)
    await pg.reload(); await pg.wait_for_timeout(900)
    if not await pg.evaluate('!!App.user'): await pg.locator('.user-row, .user-card, [data-user]').first.click(); await pg.wait_for_timeout(700)
    await go('#/exam'); assert (await pg.locator('.task textarea').first.input_value()).strip() == (await sol(0)).strip(), f'{tag}: ответ экзамена потерян после перезагрузки'
    await pg.evaluate("""() => { const c = App.user.exam.cur; c.ids.forEach((id, i) => { if (i && i < 16) c.sql[id] = COURSE.exam.tasks.find(t => t.id === id).solution; }); }""")
    await pg.locator('.ex-bar .btn').click(); await pg.wait_for_timeout(1100); await pg.locator('.modal .btn.primary').click(); await pg.wait_for_timeout(900)
    r = await pg.evaluate('App.user.exam.list[0]'); assert len(r['ok']) == 16 and r['pass'] and r['max'] == 39 and await pg.locator('.ex-task.bad').count() == 2, f'{tag}: итог экзамена {r["pts"]} из {r["max"]}'
    await pg.locator('.ex-task').first.locator('summary').click(); await pg.wait_for_timeout(200); assert await pg.locator('.ex-task .ex-in pre').count() == 2, f'{tag}: в разборе нет ответа и решения'
    await pg.get_by_role('button', name='Сертификат').click(); await pg.wait_for_timeout(300)
    async with pg.expect_download() as d: await pg.get_by_text('Скачать картинкой').click()
    assert (await (await d.value).path()).stat().st_size > 20000, f'{tag}: сертификат пустой'
    await pg.keyboard.press('Escape')
    # время вышло: экзамен завершается сам
    await pg.evaluate("App.user.exam.cur = { at: new Date(Date.now() - 91 * 60000).toISOString(), ids: App.user.exam.list[0].ids, sql: {}, i: 0 }"); await go('#/exam')
    assert await pg.evaluate("!App.user.exam.cur && App.user.exam.list.length === 2 && location.hash === '#/exam/2'"), f'{tag}: экзамен не завершился по времени'
    assert await pg.evaluate(COURSE_PART) == before, f'{tag}: экзамен изменил прогресс уроков'
    # поиск
    await pg.locator('.tb-search').click(); await pg.fill('.search-inp', 'coalesce'); await pg.wait_for_timeout(400)
    assert await pg.locator('.search-row').count() >= 4 and await pg.locator('.search-row mark').count() >= 4, f'{tag}: поиск не нашёл COALESCE'
    await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300); assert '#/l/m04/2' in await pg.evaluate('location.hash') and not await pg.locator('.modal').count(), f'{tag}: поиск не открыл урок'
    empty = await pg.evaluate("['LEFT JOIN', 'NULL', 'EOMONTH', 'дубли', 'нарастающий итог', 'последний день месяца'].filter(q => !Study.find(q).length)"); assert not empty, f'{tag}: примеры поиска ничего не находят: {empty}'
    # сводка: несколько файлов сразу
    files = await pg.evaluate("""() => ['Асанова', 'Бейшеев', 'Ким'].map((n, k) => JSON.stringify({ id: 'g' + k, name: n, xp: 100 * k, items: Object.fromEntries(Study.tasks().slice(0, 40).map((x, i) => [x.t.id, { ok: i !== 3, tries: i === 3 ? 6 : 1 + (i + k) % 3, firstTry: i !== 3 && (i + k) % 3 === 0 }])), lessons: {}, stats: {}, updated: new Date(Date.now() - (k * 8 + 1) * 864e5).toISOString() }))""")
    await go('#/team'); await pg.locator('input[type=file][accept]').set_input_files([{'name': f'g{i}.json', 'mimeType': 'application/json', 'buffer': f.encode()} for i, f in enumerate(files)]); await pg.wait_for_timeout(500)
    for i, need in ((1, '.team-heat tbody tr'), (2, '.lesson-row'), (3, '.team-help .card')):
        await pg.locator('.team-tabs .chip').nth(i).click(); await pg.wait_for_timeout(150)
        assert await pg.locator(need).count() >= 3 and await pg.evaluate(fits), f'{tag}: сводка, вкладка {i + 1}'
    # сообщение об ошибке: без имени ученика
    await go('#/t/t1-01'); await pg.locator('.task-rep').click(); await pg.fill('.rep-t', 'Опечатка в тексте')
    await pg.evaluate("window.open = u => { window.__u = u; }"); await pg.get_by_text('Открыть на GitHub').click()
    u = await pg.evaluate('decodeURIComponent(window.__u)'); assert 't1-01' in u and 'Опечатка' in u and 'Учёба' not in u, f'{tag}: текст сообщения: {u}'
    print(f'  {tag}: запрос в движении, расхождение, повторение, экзамен, сертификат, поиск, сводка и сообщение работают; прогресс уроков не тронут'); await ctx.close()

async def main():
    errors = []
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.2', '-d', str(ROOT)],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    try:
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(headless=not SHOW)
            await scenario(browser, f'http://127.0.0.2:{PORT}/', 'сайт (http)', errors)
            await scenario(browser, ROOT.as_uri() + '/index.html', 'из папки (file://)', errors)
            await old_progress(browser, ROOT.as_uri() + '/index.html', 'прежний прогресс', errors)
            await pwa(browser, f'http://127.0.0.2:{PORT}/', 'без интернета', errors)
            await games(browser, ROOT.as_uri() + '/index.html', 'игры, компьютер', errors, False)
            await games(browser, ROOT.as_uri() + '/index.html', 'игры, телефон', errors, True)
            await guide(browser, ROOT.as_uri() + '/index.html', 'подсказки, компьютер', errors, False)
            await guide(browser, ROOT.as_uri() + '/index.html', 'подсказки, телефон', errors, True)
            await scenes(browser, ROOT.as_uri() + '/index.html', 'анимации, компьютер', errors, False)
            await scenes(browser, ROOT.as_uri() + '/index.html', 'анимации, телефон', errors, True)
            await study(browser, ROOT.as_uri() + '/index.html', 'учёба, компьютер', errors, False)
            await study(browser, ROOT.as_uri() + '/index.html', 'учёба, телефон', errors, True)
            await browser.close()
    finally:
        srv.terminate()
    if errors:
        print('Ошибки в консоли браузера:'); [print('  ' + e) for e in errors]; sys.exit(1)
    print('Интерфейс в порядке.')

asyncio.run(main())
