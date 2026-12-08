// Проверка упражнений: node tools/check-drills.js
// Загружает приложение без браузера, строит задания всех режимов по всем урокам и генерирует каждый вопрос
// несколько раз. Ошибка — исключение в генераторе, не ровно один верный вариант, повтор вариантов, меньше двух вариантов.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// Заглушки браузера: хранилище в памяти, корейский голос «есть», распознавания речи нет
const store = {};
const ctx = {
  console, setTimeout, clearTimeout, setInterval, clearInterval, URLSearchParams, TextEncoder, TextDecoder,
  localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
  matchMedia: () => ({ matches: false }),
  speechSynthesis: { getVoices: () => [{ lang: 'ko-KR', name: 'Google 한국의' }], cancel() {}, speak() {} },
  SpeechSynthesisUtterance: function () {},
  navigator: {},
  location: { hash: '' },
};
ctx.window = ctx;
ctx.document = {
  addEventListener() {}, removeEventListener() {}, querySelectorAll: () => [], getElementById: () => null,
  body: { classList: { add() {}, remove() {}, contains: () => false } },
  // DB.load подключает уроки через <script>: выполняем файл сразу
  createElement: () => ({}),
  head: { appendChild(s) { try { vm.runInContext(read(s.src), ctx, { filename: s.src }); s.onload(); } catch (e) { s.onerror(e); } } },
};
vm.createContext(ctx);
const run = (f) => vm.runInContext(read(f), ctx, { filename: f });
run('data/index.js');
run('data/pictures.js');
['hangul', 'store', 'tts', 'ui', 'keyboard', 'numbers', 'data', 'story', 'practice'].forEach((f) => run(`app/${f}.js`));

const errors = new Set();
const ROUNDS = 6; // вопросы случайные: каждый генерируем несколько раз
(async () => {
  await ctx.DB.load();
  const { Practice, DB } = ctx;
  const nums = DB.allNums();
  const sets = [nums, ...nums.map((n) => [n])]; // все уроки вместе и каждый по отдельности
  const counts = {};
  for (const ns of sets) for (const mode of Object.keys(Practice.MODES)) {
    if (mode === 'mistakes') continue;
    let pool;
    try { pool = Practice.buildPool(mode, ns); } catch (e) { errors.add(`${mode} [${ns}]: buildPool — ${e.message}`); continue; }
    if (ns === nums) counts[mode] = pool.length;
    for (const it of pool) for (const t of it.types) for (let r = 0; r < ROUNDS; r++) {
      const where = `${t} ${it.key}`;
      let q;
      try { q = Practice.GEN[t](it); } catch (e) { errors.add(`${where}: ${e.message}`); break; }
      if (q.kind === 'choice') {
        const ok = q.options.filter((o) => o.ok).length;
        if (ok !== 1) errors.add(`${where}: верных вариантов ${ok}`);
        const texts = q.options.map((o) => o.text);
        if (new Set(texts).size !== texts.length) errors.add(`${where}: повтор вариантов [${texts.join(' / ')}]`);
        if (texts.length < 2) errors.add(`${where}: меньше двух вариантов`);
        if (texts.some((x) => !String(x).trim())) errors.add(`${where}: пустой вариант`);
      }
      // картинка подсказала бы ответ: в вопросе её быть не должно (кроме «Перед тобой: …», где она и есть условие)
      if (t !== 'yesno' && t !== 'neg' && /class="pic/.test(q.prompt || '')) errors.add(`${where}: картинка в вопросе`);
      if ((q.kind === 'type' || q.kind === 'build') && !q.answer) errors.add(`${where}: нет ответа`);
      if (q.kind === 'build' && q.answerToks && q.answerToks.some((x) => !q.tokens.includes(x))) errors.add(`${where}: плашек ответа нет среди плашек`);
    }
  }
  // один ключ — одно задание: иначе «Мои ошибки» и повторение путают два разных вопроса
  for (const mode of ['read', 'mix']) {
    const ks = Practice.buildPool(mode, nums).map((it) => it.key + '|' + it.types.join());
    ks.filter((k, i) => ks.indexOf(k) !== i).forEach((k) => errors.add(`${mode}: ключ задания повторяется ${k.split('|')[0]}`));
  }
  // Рассказы о человеке: анкеты уроков и 300 придуманных собираются без пустых мест, образцы проходят проверку ввода
  const { Story, Hangul } = ctx;
  for (const p of [...DB.lessons.flatMap((l) => l.stories || []), ...Array.from({ length: 300 }, () => Story.random())]) {
    let lines;
    try { lines = Story.build(p); } catch (e) { errors.add(`рассказ ${p.name[0]}: ${e.message}`); continue; }
    for (const l of lines) {
      const all = [l.ru, l.ko, ...l.accept, ...l.words.flat()].join(' ');
      if (/undefined|null|NaN|\[object/.test(all)) errors.add(`рассказ ${p.name[0]} ${l.id}: пустое место — ${l.ru} / ${l.ko}`);
      if (/\d/.test(l.ko)) errors.add(`рассказ ${p.name[0]} ${l.id}: цифры в ответе ${l.ko}`);
      const m = l.ko.match(/(.)(이에요|예요)\.$/);
      if (!m || Hangul.copula(m[1]) !== m[2]) errors.add(`рассказ ${p.name[0]} ${l.id}: окончание ${l.ko}`);
    }
  }
  // верные по смыслу записи, которые ученик может набрать, засчитываются
  const bareKo = (s) => s.replace(/[\s.]/g, ''), papa = DB.lessons.flatMap((l) => l.stories || []).find((p) => p.name[0] === '웨이린');
  const okLines = papa ? Story.build(papa).flatMap((l) => [l.ko, ...l.accept]).map(bareKo) : [];
  if (papa) for (const s of ['저의 아빠는 웨이린이에요', '내 아빠는 웨이린이에요', '우리 아빠 이름이 웨이린이에요', '방 번호는 사백오십삼이에요', '방 번호는 사백오십삼 번이에요', '아빠는 마흔다섯 살이에요'])
    if (!okLines.includes(bareKo(s))) errors.add(`рассказ: не засчитывается «${s}»`);
  for (const m of ['test', 'timed']) if (Practice.buildPool(m, nums).some((it) => it.types.includes('story'))) errors.add(`${m}: предложения из рассказа`);
  const gram = Array.from({ length: 30 }, () => Practice.buildPool('grammar', nums)).flat();
  if (gram.some((it) => it.types.includes('pron') && ['끝', '밑', '겉'].includes(it.entry.ko))) errors.add('pron: ㄷ/ㅌ перед 이 — другое правило');
  // «перед тобой форзиция, это цветок?» — да, а не «нет»
  for (const [a, b] of [['개나리', '꽃'], ['개나리', '나무'], ['바지', '옷'], ['은행원', '회사원']]) for (let r = 0; r < 80; r++)
    if (/^(?:이에요|예요)\?$/.test(Practice.GEN['neg-type']({ entry: DB.byKo.get(a), key: 'g:neg:' + a }).autoplay.replace(new RegExp('^' + b), ''))) { errors.add(`neg: ${a} и ${b} верны сразу`); break; }
  // рассказ урока остаётся в очереди, пока не пройден до конца
  if (papa) {
    const own = DB.lessons.flatMap((l) => l.stories || []), got = new Set();
    for (let r = 0; r < 60; r++) got.add(Story.queue(nums)[0].story);
    if (![...got].every((p) => own.includes(p)) || got.size !== own.length) errors.add('story: непройденные рассказы урока потерялись');
    own.forEach((p) => Story.finish(p));
    if (ctx.Store.meta('stories')?.length !== own.length) errors.add('story: пройденные рассказы не запомнились');
  }
  // Тексты для чтения: каждое слово находится в словаре (или в names текста) и пройдено не позже урока текста
  const seenIds = new Set();
  for (const t of DB.texts(nums)) {
    if (seenIds.has(t.id)) errors.add(`текст ${t.id}: повтор id`); seenIds.add(t.id);
    t.lines.forEach((l) => DB.parseLine(l.ko, t.names).forEach((w) => {
      const where = `текст ${t.id} «${l.ko}»: ${w.text}`;
      if (!w.entry && !w.name && !w.num && !w.dem) errors.add(`${where} — нет в словаре и в names`);
      else if (w.entry && Math.min(...w.entry.lessons.filter((n) => n > 0)) > t.lesson) errors.add(`${where} — слово из урока ${Math.min(...w.entry.lessons)}, позже текста`);
    }));
  }
  // 이/그/저 — «этот / тот» только перед существительным: в «오 이 삼» и «이 층» это число
  for (const [line, want] of [['오 이 삼 가게', false], ['이 층이에요.', false], ['이 우산이 제 우산이에요.', true], ['그 가방은 마리 씨 가방이에요.', true]])
    if (!!DB.parseLine(line)[line.startsWith('오') ? 1 : 0].dem !== want) errors.add(`parseLine: «${line}» — ${want ? 'нужно' : 'не нужно'} «этот / тот»`);
  // «где вещь»: место первым вместе с 밑 и 은/는 тоже засчитывается
  for (let r = 0; r < 60; r++) {
    const q = Practice.GEN['loc-type']({ pos: '아래', key: 'g:loc:아래' }), m = q.answer.match(/^(\S+?)(?:이|가) (\S+) 아래에 (\S+)$/);
    const alt = `${m[2]} 밑에 ${m[1]}${Hangul.topic(m[1])} ${m[3]}`;
    if (!q.accept.includes(alt)) { errors.add(`loc-type: не засчитывается «${alt}»`); break; }
  }
  // «Мои ошибки»: каждый ключ, который могут дать задания, должен находиться обратно
  const keys = new Set();
  for (const mode of Object.keys(Practice.MODES)) if (mode !== 'mistakes') Practice.buildPool(mode, nums).forEach((it) => keys.add(it.key));
  keys.forEach((k) => ctx.Store.answer(k, false));
  const back = new Set(Practice.buildPool('mistakes', nums).map((it) => it.key));
  keys.forEach((k) => { if (!back.has(k)) errors.add(`Мои ошибки: ключ ${k} не находится через resolveKey`); });

  console.log('Заданий по режимам:', Object.entries(counts).map(([m, n]) => `${m} ${n}`).join(', '));
  [...errors].sort().forEach((m) => console.log('ОШИБКА  ' + m));
  console.log(`\nОшибок: ${errors.size}`);
  process.exit(errors.size ? 1 : 0);
})();
