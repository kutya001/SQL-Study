"""Быстрая проверка интерфейса в настоящем браузере (необязательно для работы курса).

Нужны: Python 3.9+, `pip install playwright` и `python -m playwright install chromium`.
    python3 tools/ui-smoke.py            # режим сайта (http) и из папки (file://)
    python3 tools/ui-smoke.py --show     # то же, с видимым окном браузера
    python3 tools/ui-smoke.py tracks docs   # только эти сценарии (имена — в списке SCENARIOS внизу файла)

Проверяет: стартовую страницу, хранение в браузере, вход, решение задачи тренажёра,
загрузку учебных баз из schemas/index.js, песочницу с USE, таблицу результата (общий компонент),
схему на canvas, фильтр тренажёра по командам, сохранение после перезагрузки,
направления и опрос, справочник, изменение данных в песочнице и задачах,
подсказки и экскурсии (каждый шаг находит свой элемент — на компьютере и на телефоне)
и отсутствие ошибок в консоли.
"""
import asyncio, os, re, subprocess, sys, tempfile, time, pathlib
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOW = '--show' in sys.argv
ONLY = [a for a in sys.argv[1:] if not a.startswith('-')]
PORT = 8765

# Ошибки консоли. Необязательных файлов («?» в js/files.js) может не быть — браузер пишет об этом, но для курса это не ошибка
def console(pg, tag, errors):
    def on(m):
        if m.type != 'error': return
        src = (m.location or {}).get('url', '').split('?')[0]
        if 'Failed to load resource' in m.text and any(src.endswith(f) for f in OPTIONAL): return
        errors.append(f'{tag}: {m.text}')
    pg.on('pageerror', lambda e: errors.append(f'{tag}: {e}')); pg.on('console', on)
OPTIONAL = [f'tsql-{n}.js' for n in re.findall(r"'\?(\w+)'", (ROOT / 'js/engine/files.js').read_text(encoding='utf8'))]
# После создания учётной записи открывается опрос — пропускаем его
async def skip_survey(pg):
    b = pg.locator('[data-guide=survey-skip]')
    if await b.count(): await b.click(); await pg.wait_for_timeout(300)

async def scenario(browser, url, tag, errors):
    ctx = await browser.new_context(viewport={'width': 1300, 'height': 900})
    pg = await ctx.new_page()
    console(pg, tag, errors)
    await pg.goto(url); await pg.wait_for_timeout(800)
    await pg.get_by_text('Хранить в браузере', exact=True).click(); await pg.wait_for_timeout(400)
    await pg.fill('input[placeholder^="Фамилия и имя"]', 'Тестов Тест'); await pg.get_by_text('Создать и начать').click()
    await pg.wait_for_timeout(1500)
    await skip_survey(pg)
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
    console(pg, tag, errors)
    await pg.goto(url); await pg.wait_for_timeout(900)
    await pg.locator('.start-help').click(); await pg.wait_for_timeout(300)
    assert await pg.locator('.modal .help-about').count() == 1, f'{tag}: на странице входа не открылось окно «О курсе»'
    await pg.keyboard.press('Escape')
    await pg.get_by_text('Хранить в браузере').click(); await pg.wait_for_timeout(300)
    await pg.fill('input[placeholder^="Фамилия и имя"]', 'Проверка Подсказок')
    await pg.get_by_text('Создать и начать').click(); await pg.wait_for_timeout(1300)
    await skip_survey(pg)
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
             ('schema', '#/schema'), ('packs', '#/packs'), ('exam', '#/exam'), ('profile', '#/profile'), ('docs', '#/docs'), ('doc', '#/docs/select'), ('cheat', '#/cheat'), ('ach', '#/ach'), ('survey', '#/survey'), ('tracks', '#/survey/pick')]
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
    console(pg, tag, errors)
    await pg.goto(url); await pg.wait_for_timeout(900)
    await pg.get_by_text('Хранить в браузере', exact=True).click(); await pg.wait_for_timeout(300)
    await pg.fill('input[placeholder^="Фамилия и имя"]', 'Проверка Игр')
    await pg.get_by_text('Создать и начать').click(); await pg.wait_for_timeout(1200)
    await skip_survey(pg)
    await pg.evaluate("App.setPref('bg', 'off')")
    await pg.evaluate("Tracks.set('master')")   # направление «всё»: на пути — игры всех модулей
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
    await skip_survey(pg)
    await pg.evaluate("""(() => { const u = App.user, m = App.module('m01');
      m.lessons.forEach(l => { App.lessonItems(l).forEach(id => { u.items[id] = { ok: true, tries: 2, at: '2026-11-01T00:00:00Z', sql: 'SELECT 1' }; }); u.lessons[l.id] = { visited: true, finished: true, done: true, at: '2026-11-01T00:00:00Z', step: 3 }; });
      (m.homework || []).forEach(t => { u.items[t.id] = { ok: true, tries: 1 }; }); u.modulesDone.m01 = '2026-11-01T00:00:00Z'; u.xp = 777; delete u.games; delete u.track; App.save(); })()""")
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
    await skip_survey(pg)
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
    await skip_survey(pg)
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
    await skip_survey(pg)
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

# Направления: новый ученик проходит опрос, у прежнего (без поля track) всё как раньше, смена направления не трогает прогресс.
# Модулей разработчика и администратора может ещё не быть — тогда вместо них подставляются крошечные заглушки (только на время проверки)
STUBS = """() => { let n = 0; for (const [id, part] of [['m16', 'dev'], ['m17', 'dev'], ['m28', 'dba']]) { if (COURSE.moduleById(id)) continue; n++;
  COURSE.addModule({ id, num: +id.slice(1), part, title: 'Заглушка ' + id, short: 'проверка', lessons: [{ id: id + 'l1', title: 'Урок', steps: [{ t: 'text', html: '<p>Текст</p>' }], training: [{ t: 'quiz', id: id + 'q1', q: '?', options: ['да', 'нет'], answer: 0, explain: 'да' }] }], homework: [] });
  COURSE.addBank(id, { games: { cards: [['A', 'а', 'а'], ['B', 'б', 'б']], words: [], tasks: [] }, trainer: [{ id: 't' + id.slice(1) + '-stub', level: 1, title: 'Заглушка ' + id, text: '<p>Текст</p>', solution: 'SELECT 1 AS n;' }], exam: [1, 2, 3].map(i => ({ id: 'ex-' + id + '-stub' + i, pts: 1, title: 'Задача ' + i, text: '<p>Выведите ' + i + '</p>', solution: 'SELECT ' + i + ' AS n;', explain: '-' })) }); } return n; }"""
NOT_TRACK = "JSON.stringify([App.user.items, App.user.lessons, App.user.modulesDone, App.user.xp, App.user.ach, App.user.exam, App.user.repeat, App.user.games])"
# План запроса, совет об индексе, виджеты про индексы, планы, блокировки и секции
async def plan(browser, url, tag, errors, phone):
    size = {'viewport': {'width': 390, 'height': 844}, 'is_mobile': True, 'has_touch': True} if phone else {'viewport': {'width': 1300, 'height': 900}}
    ctx = await browser.new_context(**size, reduced_motion='reduce'); pg = await ctx.new_page(); console(pg, tag, errors)
    fits = "document.documentElement.scrollWidth <= innerWidth + 1"
    await pg.goto(url); await pg.wait_for_timeout(900)
    await pg.get_by_text('Хранить в браузере', exact=True).click(); await pg.wait_for_timeout(300)
    await pg.fill('input[placeholder^="Фамилия и имя"]', 'План Проверка'); await pg.get_by_text('Создать и начать').click(); await pg.wait_for_timeout(900); await skip_survey(pg)
    await pg.evaluate("App.go('#/sandbox/bank')"); await pg.wait_for_timeout(500); ta = pg.locator('textarea.ed-ta').first
    async def run(): await pg.locator('.task-btns .btn.primary').first.click(); await pg.wait_for_timeout(500); await pg.locator('[data-guide=plan]').click(); await pg.wait_for_timeout(300)
    reads = "+document.querySelector('.pv-stat b').textContent"
    await ta.fill('SELECT TransDate, Amount FROM Transactions WHERE AccountID = 1001'); await run()
    before = await pg.evaluate(reads); assert before > 100 and 'Clustered Index Scan' in await pg.inner_text('.pv-tree') and await pg.evaluate(fits), f'{tag}: план просмотра: {before}'
    await pg.locator('.pv-card').first.click(); assert 'читает всю таблицу' in await pg.inner_text('.pv-det'), f'{tag}: пояснение оператора'
    await pg.locator('.pv-miss').get_by_text('Проверить', exact=True).click(); assert 'Index Seek' in await pg.inner_text('.pv-after'), f'{tag}: план с индексом'
    await pg.locator('.pv-miss').get_by_text('Вставить', exact=True).click(); assert (await ta.input_value()).startswith('CREATE NONCLUSTERED INDEX'), f'{tag}: индекс не вставлен в редактор'
    await run(); after = await pg.evaluate(reads); assert after < 5 and not await pg.locator('.pv-miss').count(), f'{tag}: план после индекса: {after}'
    for name, opts in (('indexViz', {'mode': 'scan'}), ('planCompare', {'a': {'sql': 'SELECT * FROM Clients WHERE ClientID + 1 = 6'}, 'b': {'sql': 'SELECT * FROM Clients WHERE ClientID = 5'}}), ('twoSessions', {}), ('partitionViz', {})):
        await pg.evaluate("([n, o]) => { const v = document.querySelector('#view'); v.innerHTML = '<div class=\"page\"></div>'; v.firstChild.appendChild(Widgets.render(n, o)); }", [name, opts]); await pg.wait_for_timeout(200)
        assert await pg.locator('.page > .widget').count() == 1 and not await pg.locator('.widget .err-box').count() and await pg.evaluate(fits), f'{tag}: виджет {name}'
        if name == 'twoSessions': # каждый сценарий — до конца
            for i in range(await pg.locator('.w-two .chips .chip').count()):
                await pg.locator('.w-two .chips .chip').nth(i).click(); await pg.locator('.w-two').get_by_text('До конца', exact=True).click(); assert await pg.locator('.ts-step').count() > 2 and await pg.evaluate(fits), f'{tag}: сценарий {i}'
    await ctx.close(); print(f'{tag}: чтений {before} → {after}, виджеты работают')

async def tracks(browser, url, tag, errors, phone):
    size = {'viewport': {'width': 390, 'height': 844}, 'is_mobile': True, 'has_touch': True} if phone else {'viewport': {'width': 1300, 'height': 900}}
    ctx = await browser.new_context(**size); pg = await ctx.new_page(); console(pg, tag, errors)
    fits = "document.documentElement.scrollWidth <= innerWidth + 1"
    async def go(h): await pg.evaluate('h => App.go(h)', h); await pg.wait_for_timeout(250); assert await pg.evaluate(fits), f'{tag}: {h} шире экрана'
    async def cards(): return await pg.evaluate("[...document.querySelectorAll('.mod-grid .mod-card:not(.set) .mod-num')].filter(e => !e.closest('.other-mods')).map(e => +e.textContent)")
    await pg.goto(url); await pg.wait_for_timeout(900); await pg.evaluate(STUBS)
    base = list(range(1, 16))
    # --- новый ученик: опрос → разработчик
    await pg.get_by_text('Хранить в браузере', exact=True).click(); await pg.wait_for_timeout(300)
    await pg.fill('input[placeholder^="Фамилия и имя"]', 'Новичок Проверка'); await pg.get_by_text('Создать и начать').click(); await pg.wait_for_timeout(900)
    assert await pg.evaluate('location.hash') == '#/survey' and await pg.locator('.sv-opt').count() == 5, f'{tag}: новый ученик не попал на опрос'
    await pg.locator('.sv-opt[data-v=build]').click(); assert 'Вопрос 2 из 3' in await pg.locator('.sv-n').inner_text(), f'{tag}: второй вопрос'
    await pg.get_by_text('Назад', exact=True).click(); assert await pg.locator('.sv-opt.on[data-v=build]').count() == 1, f'{tag}: после «Назад» ответ потерян'
    await pg.locator('.sv-opt[data-v=build]').click(); await pg.locator('.sv-opt[data-v=basic]').click(); await pg.locator('.sv-opt[data-v="20"]').click(); await pg.wait_for_timeout(200)
    assert 'Разработчик баз данных' in await pg.locator('.sv-res h1').inner_text() and await pg.locator('.sv-can li').count() >= 3 and await pg.evaluate(fits), f'{tag}: результат опроса'
    # посмотреть другое направление и вернуться к совету
    await pg.locator('.tr-card[data-track=dba]').click(); assert 'Администратор' in await pg.locator('.sv-res h1').inner_text(), f'{tag}: ручной выбор'
    await pg.locator('.tr-card[data-track=dev]').click(); await pg.locator('[data-guide=survey-start]').click(); await pg.wait_for_timeout(300)
    tr = await pg.evaluate('App.user.track'); assert tr['id'] == 'dev' and tr['goal'] == 'build' and tr['level'] == 'basic' and tr['min'] == 20 and tr['start'] == 'm04' and '#/l/m04/1' in await pg.evaluate('location.hash'), f'{tag}: направление не записано: {tr}'
    await go('#/home'); want = await pg.evaluate("COURSE.trackById('dev').modules.filter(id => COURSE.moduleById(id)).map(id => +id.slice(1))")
    assert await cards() == want and 13 not in want and 16 in want, f'{tag}: модули на главной: {await cards()}'
    assert await pg.locator('.part-h').count() == 2 and 'модуль 4' in await pg.locator('[data-guide=continue]').inner_text() and not await pg.locator('.track-offer, .ver-new').count(), f'{tag}: главная разработчика'
    await pg.locator('.other-mods > summary').click(); await pg.wait_for_timeout(100); assert await pg.locator('.other-mods .mod-card').count() == await pg.evaluate('COURSE.modules.length') - len(want), f'{tag}: «Другие модули»'
    await go('#/exam'); assert await pg.locator('.ex-kind.on').get_attribute('href') == '#/exam/dev' and await pg.locator('.ex-kind').count() == 3, f'{tag}: разработчику предложен не его экзамен'
    await go('#/trainer'); assert await pg.locator('.part-seg .seg-btn').count() == 3 and await pg.evaluate("App.trainerTasks().every(t => !t.m || COURSE.trackById('dev').modules.includes(t.m))"), f'{tag}: тренажёр разработчика'
    await go('#/games'); assert await pg.locator('.g-path').first.locator('.g-node').count() == await pg.evaluate('App.trackModules().filter(m => GAMES.modules[m.id]).length'), f'{tag}: игры разработчика'
    for h in ('#/anim', '#/team', '#/ach', '#/profile'): await go(h)
    assert 'Разработчик' in await pg.locator('[data-guide=prof-track]').inner_text(), f'{tag}: направления нет в профиле'
    # экзамен разработчика: сдан, попытка помечена видом
    await go('#/exam/dev'); await pg.locator('[data-guide=exam-start]').click(); await pg.locator('.modal .btn.primary').click(); await pg.wait_for_timeout(400)
    await pg.evaluate("() => { const c = App.user.exam.cur; c.ids.forEach(id => { c.sql[id] = COURSE.exams.dev.tasks.find(t => t.id === id).solution; }); Study.finish(); App.go('#/exam/1'); }"); await pg.wait_for_timeout(300)
    ex = await pg.evaluate("({ kind: App.user.exam.list[0].kind, pass: App.user.exam.list[0].pass, any: !!Study.best(App.user, 'analyst'), kinds: Study.stats().kinds, master: Study.master() })")
    assert ex == {'kind': 'dev', 'pass': True, 'any': False, 'kinds': {'analyst': False, 'dev': True, 'dba': False}, 'master': None}, f'{tag}: экзамен разработчика: {ex}'
    # --- прежний ученик: поля track нет
    await pg.evaluate("""(() => { const u = App.user, at = '2026-11-01T00:00:00Z'; delete u.track; delete u.exam; u.settings.trainerPart = null; const mods = COURSE.trackById('analyst').modules.map(App.module);
      mods.slice(0, 8).forEach(m => { m.lessons.forEach(l => { App.lessonItems(l).forEach(id => { u.items[id] = { ok: true, tries: 2, at, sql: 'SELECT 1' }; }); u.lessons[l.id] = { visited: true, finished: true, done: true, at, step: 0 }; }); (m.homework || []).forEach(t => { u.items[t.id] = { ok: true, tries: 1, at }; }); u.modulesDone[m.id] = at; });
      u.xp = 4321; u.exam = { list: [{ at, sec: 60, pts: 30, max: 39, pct: 77, pass: true, ids: [], ok: {}, sql: {} }], xp: 200 }; App.checkAchievements(); App.save(); })()"""); await pg.wait_for_timeout(500)
    before = await pg.evaluate(NOT_TRACK)
    await pg.reload(); await pg.wait_for_timeout(900); await pg.evaluate(STUBS); await pg.evaluate('App.packsReady = Packs.load()'); await pg.wait_for_timeout(500)
    await pg.locator('.continue-btn').click(); await pg.wait_for_timeout(700); await go('#/home')
    st = await pg.evaluate("({ track: App.user.track === undefined, id: App.track().id, all: App.achStats().modulesAll, done: App.achStats().modulesDone, hw: App.achStats().hwAll, tr: App.trainerTasks().length })")
    old = await pg.evaluate("({ hw: COURSE.modules.filter(m => m.num <= 14).reduce((s, m) => s + m.homework.length, 0), tr: COURSE.trainer.tasks.filter(t => !t.m).length })")
    assert st == {'track': True, 'id': 'analyst', 'all': 14, 'done': 8, 'hw': old['hw'], 'tr': old['tr']}, f'{tag}: у прежнего ученика изменился счёт: {st}, {old}'
    assert await cards() == base and not await pg.locator('.part-h, .hero-track').count(), f'{tag}: прежний ученик видит другие модули: {await cards()}'
    assert await pg.evaluate(NOT_TRACK) == before, f'{tag}: прогресс прежнего ученика изменился после обновления'
    assert await pg.locator('.track-offer').count() == 1, f'{tag}: нет предложения выбрать направление'
    await pg.locator('.track-offer button').click(); await go('#/trainer'); assert not await pg.locator('.part-seg').count(), f'{tag}: у аналитика лишний фильтр по частям'
    await go('#/exam'); assert await pg.locator('.ex-kind.on').get_attribute('href') == '#/exam/analyst', f'{tag}: аналитику предложен чужой экзамен'
    await go('#/home'); assert not await pg.locator('.track-offer').count(), f'{tag}: предложение закрыто, но появилось снова'
    # --- смена направления: меняется список модулей, а не прогресс
    seen = {}
    for t in ('dba', 'master', 'dev', 'analyst'):
        await go('#/survey/pick'); assert await pg.locator('.tr-card').count() == 4, f'{tag}: на странице выбора не четыре направления'
        await pg.locator(f'.tr-card[data-track={t}]').click(); await pg.wait_for_timeout(300); seen[t] = await cards()
        assert await pg.evaluate('App.user.track.id') == t and await pg.evaluate(fits) and await pg.locator('.err-box').count() == 0, f'{tag}: направление {t}'
        now = await pg.evaluate("([App.user.items, App.user.lessons, App.user.modulesDone, App.user.xp].map(x => JSON.stringify(x)).join())")
        was = await pg.evaluate("b => { const x = JSON.parse(b); return [x[0], x[1], x[2], x[3]].map(y => JSON.stringify(y)).join(); }", before)
        assert now == was, f'{tag}: направление {t} изменило прогресс'
    assert seen['analyst'] == base and 28 in seen['dba'] and 7 not in seen['dba'] and len(seen['master']) == await pg.evaluate('COURSE.modules.length'), f'{tag}: состав направлений: {seen}'
    print(f'  {tag}: опрос → разработчик ({len(want)} модулей), свой экзамен; у прежнего ученика 15 модулей и тот же прогресс; смена направления ничего не потеряла'); await ctx.close()

# Справочник: разделы, поиск, отбор, статья с запуском примера, ссылка из окна ошибки, шпаргалка, общий поиск
async def docs(browser, url, tag, errors, phone):
    size = {'viewport': {'width': 390, 'height': 844}, 'is_mobile': True, 'has_touch': True} if phone else {'viewport': {'width': 1300, 'height': 900}}
    ctx = await browser.new_context(**size); pg = await ctx.new_page(); console(pg, tag, errors)
    fits = "document.documentElement.scrollWidth <= innerWidth + 1"
    async def go(h): await pg.evaluate('h => App.go(h)', h); await pg.wait_for_timeout(250); assert await pg.evaluate(fits), f'{tag}: {h} шире экрана'
    await pg.goto(url); await pg.wait_for_timeout(900)
    await pg.get_by_text('Хранить в браузере', exact=True).click(); await pg.wait_for_timeout(300)
    await pg.fill('input[placeholder^="Фамилия и имя"]', 'Справочник Проверка'); await pg.get_by_text('Создать и начать').click(); await pg.wait_for_timeout(800)
    await skip_survey(pg)
    await go('#/docs'); n = await pg.evaluate('DOCS.cats.filter(c => DOCS.inCat(c.id).length).length')
    assert await pg.locator('.doc-cat').count() == n > 0, f'{tag}: разделы справочника'
    await pg.locator('.doc-cat').first.click(); await pg.wait_for_timeout(150); assert await pg.locator('.doc-row').count() == await pg.evaluate("DOCS.inCat(DOCS.cats.find(c => DOCS.inCat(c.id).length).id).length"), f'{tag}: статьи раздела'
    await pg.locator('.docs-roles .cmd-reset').click(); await pg.wait_for_timeout(100)
    for q, want in (('посчитать', 'COUNT'), ('547', 'Ошибка 547'), ('внешний ключ', None)):
        await pg.fill('.docs-inp', q); await pg.wait_for_timeout(250); t = await pg.locator('.doc-row b').all_inner_texts()
        assert t and (not want or want in t[:3]), f'{tag}: поиск «{q}»: {t[:5]}'
    await pg.fill('.docs-inp', 'абракадабра'); await pg.wait_for_timeout(250); assert await pg.locator('.doc-row').count() == 0 and 'Ничего' in await pg.locator('.docs').inner_text(), f'{tag}: пустой поиск'
    await pg.fill('.docs-inp', 'count'); await pg.wait_for_timeout(250); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300); assert await pg.evaluate('location.hash') == '#/docs/count', f'{tag}: Enter не открыл статью'
    # каждая статья открывается и помещается; примеры первой выполняются
    ids = await pg.evaluate('DOCS.list.map(d => d.id)')
    for i in ids:
        await pg.evaluate('h => App.go(h)', '#/docs/' + i); await pg.wait_for_timeout(25)
        assert await pg.evaluate(fits) and await pg.locator('.doc h1').count() == 1 and await pg.locator('.err-box').count() == 0, f'{tag}: статья {i}'
        bad = await pg.evaluate("[...document.querySelectorAll('.doc a[target=_blank]')].filter(a => !/noopener/.test(a.rel)).length"); assert not bad, f'{tag}: {i}: внешняя ссылка без noopener'
    await go('#/docs/case'); await pg.locator('.doc-ex .btn.primary').first.click(); await pg.wait_for_timeout(300); assert await pg.locator('.doc-ex').first.locator('.dg').count() >= 1, f'{tag}: пример не выполнился'
    # окно ошибки ведёт к статье, если она есть
    err = await pg.evaluate("Grid.errorBox({ number: 547, message: 'x' }).querySelector('a.err-doc') !== null && Grid.errorBox({ number: 1, message: 'x' }).querySelector('a.err-doc') === null"); assert err, f'{tag}: ссылка из окна ошибки'
    await go('#/cheat'); assert await pg.locator('.cheat').count() == await pg.evaluate('CHEAT.length') and await pg.locator('.docs-tabs .chip.on').inner_text() == 'Шпаргалка', f'{tag}: шпаргалка'
    f = await pg.evaluate("Study.find('внешний ключ').some(x => x.type === 'Справочник' && x.href === '#/docs/err-547')"); assert f, f'{tag}: общий поиск не нашёл статью'
    await go('#/docs/net-takoy'); assert await pg.evaluate('location.hash') == '#/docs', f'{tag}: неизвестная статья'
    print(f'  {tag}: разделов {n}, статей {len(ids)}; поиск, отбор, запуск примера, ссылка из ошибки и шпаргалка работают'); await ctx.close()

# Изменение данных: песочница на копии базы, журнал, «Вернуть исходные данные», задача с write.
async def changes(browser, url, tag, errors, phone):
    size = {'viewport': {'width': 390, 'height': 844}, 'is_mobile': True, 'has_touch': True} if phone else {'viewport': {'width': 1300, 'height': 900}}
    ctx = await browser.new_context(**size); pg = await ctx.new_page(); console(pg, tag, errors)
    fits = "document.documentElement.scrollWidth <= innerWidth + 1"
    async def go(h): await pg.evaluate('h => App.go(h)', h); await pg.wait_for_timeout(250); assert await pg.evaluate(fits), f'{tag}: {h} шире экрана'
    async def run(sql): await pg.locator('#view textarea').first.fill(sql); await pg.locator('[data-guide=run]').first.click(); await pg.wait_for_timeout(350); assert await pg.evaluate(fits), f'{tag}: результат шире экрана'
    count = lambda t: pg.evaluate("t => { const r = TSQL.execute('SELECT COUNT(*) FROM ' + t, Sandbox.db(App.pack('bank')), {}); return r.error ? null : +r.results[0].rows[0][0]; }", t)
    await pg.goto(url); await pg.wait_for_timeout(900)
    await pg.get_by_text('Хранить в браузере', exact=True).click(); await pg.wait_for_timeout(300)
    await pg.fill('input[placeholder^="Фамилия и имя"]', 'Изменения Проверка'); await pg.get_by_text('Создать и начать').click(); await pg.wait_for_timeout(800)
    await skip_survey(pg); await go('#/sandbox/bank'); n0 = await count('CurrencyRates')
    await run("CREATE TABLE Notes (NoteID int NOT NULL, NoteText nvarchar(50));\nGO\nINSERT INTO Notes (NoteID, NoteText) VALUES (1, N'Раз'), (2, N'Два');\nGO\nSELECT * FROM Notes;\nSELECT COUNT(*) AS n FROM Notes;")
    assert await pg.locator('.res-pane .rs-title').count() >= 2 and await pg.locator('.res-tab', has_text='Что изменилось').count() == 1, f'{tag}: два результата и вкладка изменений'
    await run("UPDATE Clients SET Phone = '000' WHERE ClientID = 1;\nDELETE FROM CurrencyRates WHERE Currency = 'EUR';")
    assert await pg.locator('.res-tab.active').inner_text() and 'Что изменилось' in await pg.locator('.res-tab.active').inner_text() and await pg.locator('td.dd-cell').count() == 1 and await pg.locator('tr.dd-del').count() > 5, f'{tag}: изменения не показаны'
    assert await pg.locator('.sp-new').count() >= (0 if phone else 1) and await pg.locator('[data-guide=sandbox-reset]').count() == 1, f'{tag}: новая таблица не отмечена в схеме'
    # ошибка в одном пакете не мешает остальным
    await run("SELEC 1;\nGO\nINSERT INTO Notes (NoteID, NoteText) VALUES (3, N'Три');\nGO\nSELECT * FROM NoSuch;"); assert await pg.locator('.res-pane:not(.msgs) .err-box').count() == 2 and await count('Notes') == 3, f'{tag}: несколько ошибок'
    # журнал: после перезагрузки всё на месте; уроки видят исходную базу
    n1 = await count('CurrencyRates'); assert n1 < n0, f'{tag}: строки не удалены'
    await pg.wait_for_timeout(900); await pg.reload(); await pg.wait_for_timeout(1000); await pg.locator('.continue-btn').click(); await pg.wait_for_timeout(600); await go('#/sandbox/bank')
    assert await count('Notes') == 3 and await count('CurrencyRates') == n1, f'{tag}: изменения песочницы не пережили перезагрузку'
    assert await pg.evaluate("TSQL.execute('SELECT COUNT(*) FROM CurrencyRates', App.dbFor('bank'), {}).results[0].rows[0][0]") == str(n0) or await pg.evaluate("+TSQL.execute('SELECT COUNT(*) FROM CurrencyRates', App.dbFor('bank'), {}).results[0].rows[0][0]") == n0, f'{tag}: песочница изменила учебную базу'
    # открытая транзакция живёт между запусками
    await run("BEGIN TRANSACTION;\nDELETE FROM Notes;"); assert await count('Notes') == 0 and await pg.locator('.sb-tran').count() == 1, f'{tag}: удаление в транзакции'
    await run("ROLLBACK;"); assert await count('Notes') == 3, f'{tag}: ROLLBACK в следующем запуске не сработал'
    assert not await pg.locator('.sb-tran').count(), f'{tag}: пометка об открытой транзакции осталась'
    # временная таблица живёт между запусками, а своя база появляется в списке
    await run("SELECT ClientID INTO #c FROM Clients WHERE ClientID < 4;"); await run("INSERT INTO Notes (NoteID, NoteText) SELECT ClientID + 100, N'из временной' FROM #c;"); assert await count('Notes') == 6, f'{tag}: временная таблица не дожила до следующего запуска'
    if await pg.evaluate("!TSQL.execute('CREATE DATABASE Magazin', TSQL.cloneDb(App.dbFor('bank')), { write: true }).error"):   # js/engine/tsql-admin.js
        await run("CREATE DATABASE Magazin;\nGO\nUSE Magazin;\nGO\nCREATE TABLE Goods (GoodID int PRIMARY KEY, Title nvarchar(50));")
        assert 'Magazin' in await pg.evaluate("document.querySelector('.db-sel').selectedOptions[0].textContent"), f'{tag}: своя база не выбрана'
        await run("INSERT INTO Goods VALUES (1, N'Чай');\nSELECT * FROM Goods;"); assert await pg.locator('.res-pane .dg').count() >= 1, f'{tag}: своя база не работает'
        await pg.evaluate("Sandbox.forget(); App.go('#/sandbox/bank')"); await pg.wait_for_timeout(400); assert await count('Notes') == 6 and await pg.evaluate("[...document.querySelectorAll('.db-sel option')].some(o => /Magazin/.test(o.textContent))"), f'{tag}: своя база или строки из временной таблицы не восстановились из журнала'
    # новый внешний ключ виден на схеме связей песочницы
    await run("CREATE TABLE Calls (CallID int PRIMARY KEY, ClientID int NOT NULL REFERENCES Clients (ClientID));"); rel = await pg.evaluate("(() => { const v = Sandbox.view(App.pack('bank')); return [v.relations.some(r => r[0] === 'Calls.ClientID' && r[1] === 'Clients.ClientID'), v.pks.Calls, v.tables[0].fresh, App.pack('bank').tables.length]; })()")
    assert rel == [True, 'CallID', True, 9], f'{tag}: связь новой таблицы: {rel}'
    # испорченный журнал: сообщение и чистая база
    await pg.evaluate("() => { const k = Object.keys(localStorage).find(k => k.startsWith('sqlkurs.sandbox.') && k.endsWith('.bank')), j = JSON.parse(localStorage[k]); j.items[0].sql = 'DROP TABLE NoSuchTable;'; localStorage[k] = JSON.stringify(j); Sandbox.forget(); App.dispatch(); }"); await pg.wait_for_timeout(300)
    assert await pg.get_by_text('Прошлые изменения повторить не удалось').count() == 1 and await count('Notes') is None and await count('CurrencyRates') == n0, f'{tag}: испорченный журнал'
    await run("DELETE FROM CurrencyRates;"); await pg.locator('[data-guide=sandbox-reset]').click(); await pg.locator('.modal .btn.primary').click(); await pg.wait_for_timeout(300); assert await count('CurrencyRates') == n0 and not await pg.locator('[data-guide=sandbox-reset]').count(), f'{tag}: исходные данные не вернулись'
    # задачи на изменение: эталон принимается, пустой скрипт — нет
    tasks = await pg.evaluate("Study.tasks(Packs.all()).filter(x => x.t.write).map(x => [x.t.id, Checker.check(x.t, x.t.solution, App.dbFor('bank'), App.execOpts('bank')).ok, Checker.check(x.t, 'SELECT 1 AS n', App.dbFor('bank'), App.execOpts('bank')).ok])")
    bad = [t for t in tasks if not t[1] or t[2]]; assert not bad, f'{tag}: задачи на изменение: {bad[:5]}'
    print(f'  {tag}: песочница, журнал, транзакция между запусками, возврат данных; задач на изменение проверено {len(tasks)}'); await ctx.close()

FILE = ROOT.as_uri() + '/index.html'
SITE = f'http://127.0.0.2:{PORT}/'
SCENARIOS = [
    ('site', lambda b, e: scenario(b, SITE, 'сайт (http)', e)),
    ('file', lambda b, e: scenario(b, FILE, 'из папки (file://)', e)),
    ('old', lambda b, e: old_progress(b, FILE, 'прежний прогресс', e)),
    ('tracks', lambda b, e: tracks(b, FILE, 'направления, компьютер', e, False)),
    ('tracks', lambda b, e: tracks(b, FILE, 'направления, телефон', e, True)),
    ('docs', lambda b, e: docs(b, FILE, 'справочник, компьютер', e, False)),
    ('docs', lambda b, e: docs(b, FILE, 'справочник, телефон', e, True)),
    ('changes', lambda b, e: changes(b, FILE, 'изменение данных, компьютер', e, False)),
    ('changes', lambda b, e: changes(b, FILE, 'изменение данных, телефон', e, True)),
    ('plan', lambda b, e: plan(b, FILE, 'план запроса, компьютер', e, False)),
    ('plan', lambda b, e: plan(b, FILE, 'план запроса, телефон', e, True)),
    ('pwa', lambda b, e: pwa(b, SITE, 'без интернета', e)),
    ('games', lambda b, e: games(b, FILE, 'игры, компьютер', e, False)),
    ('games', lambda b, e: games(b, FILE, 'игры, телефон', e, True)),
    ('guide', lambda b, e: guide(b, FILE, 'подсказки, компьютер', e, False)),
    ('guide', lambda b, e: guide(b, FILE, 'подсказки, телефон', e, True)),
    ('scenes', lambda b, e: scenes(b, FILE, 'анимации, компьютер', e, False)),
    ('scenes', lambda b, e: scenes(b, FILE, 'анимации, телефон', e, True)),
    ('study', lambda b, e: study(b, FILE, 'учёба, компьютер', e, False)),
    ('study', lambda b, e: study(b, FILE, 'учёба, телефон', e, True)),
]

async def main():
    errors = []
    unknown = [n for n in ONLY if n not in [x[0] for x in SCENARIOS]]
    if unknown: print('Нет таких сценариев: ' + ', '.join(unknown) + '. Есть: ' + ', '.join(dict.fromkeys(x[0] for x in SCENARIOS))); sys.exit(2)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.2', '-d', str(ROOT)],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    try:
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(headless=not SHOW)
            for name, run in SCENARIOS:
                if not ONLY or name in ONLY: await run(browser, errors)
            await browser.close()
    finally:
        srv.terminate()
    if errors:
        print('Ошибки в консоли браузера:'); [print('  ' + e) for e in errors]; sys.exit(1)
    print('Интерфейс в порядке.')

asyncio.run(main())
