// Упражнения: генерация вопросов и экран тренировки.
(function () {
  const { esc, shuffle, pick, uniqBy, icon, sayBtn } = UI;
  const H = Hangul;

  const MODES = {
    mix: { title: 'Всё вперемешку', desc: 'Слова, хангыль, грамматика и фразы', ex: '섞기' },
    words: { title: 'Слова', desc: 'Перевод в обе стороны и набор', ex: '책' },
    cards: { title: 'Карточки', desc: 'Вспомни перевод и оцени себя', ex: '카드' },
    listen: { title: 'Аудирование', desc: 'Услышь и выбери, что прозвучало', ex: '듣기', tts: true },
    sounds: { title: 'Похожие звуки', desc: 'Различай на слух 가/카/까 и 부리/뿌리', ex: '불·뿔', tts: true },
    hangul: { title: 'Хангыль', desc: 'Буквы, слоги и патчим', ex: 'ㄱ+ㅏ' },
    grammar: { title: 'Грамматика', desc: '이에요 / 예요, 은 / 는, ответ 네 / 아니요', ex: '-예요' },
    build: { title: 'Фразы', desc: 'Собери фразу и вставь пропущенное слово', ex: '저는…' },
    translate: { title: 'Составь предложение', desc: 'Переведи с русского: слова и частицы по отдельности', ex: '은/는' },
    story: { title: 'Рассказ о человеке', desc: 'Переведи на корейский: имя, возраст, этаж, телефон', ex: '숙제' },
    read: { title: 'Прочитай и ответь', desc: 'Короткий текст или диалог и вопрос по нему', ex: '읽기' },
    match: { title: 'Найди пары', desc: 'Соедини слова с переводом на время', ex: '짝' },
    timed: { title: '5 минут', desc: 'Сколько успеешь за пять минут', ex: '5분' },
    numbers: { title: 'Числа 일, 이, 삼', desc: 'Китайско-корейские: деньги, даты, минуты', ex: '123' },
    numnative: { title: 'Числа 하나, 둘, 셋', desc: 'Исконно корейские: счёт, возраст, часы', ex: '열' },
    numwrite: { title: 'Напиши число', desc: 'Число от 0 до 99 999 — напиши хангылем', ex: '만' },
    phone: { title: 'Номер телефона', desc: 'Запиши на слух, прочитай и напиши хангылем', ex: '010' },
    shadow: { title: 'Повтори за диктором', desc: 'Послушай фразу и скажи её вслух', ex: '따라', mic: true },
    dialog: { title: 'Ролевой диалог', desc: 'Отвечай за собеседника по ходу разговора', ex: '대화' },
    write: { title: 'Прописи', desc: 'Пиши буквы и слова в клетках', ex: '쓰기' },
    speak: { title: 'Произношение', desc: 'Скажи слово вслух в микрофон', ex: '말하기', mic: true },
    mistakes: { title: 'Мои ошибки', desc: 'Только то, в чём ошибаешься', ex: '오답', hidden: true },
    test: { title: 'Контрольная', desc: '20 вопросов по уроку без повторов', ex: '시험', hidden: true },
  };
  // «Перед тобой: …» — только то, что можно показать (не «низ» или «причина»)
  const YESNO_C = ['Вещи', 'Еда', 'Животные', 'Природа', 'Профессии', 'Люди', 'Тело'];
  const showable = (e) => e.kind === 'word' && !e.t && !/\s/.test(e.ko) && YESNO_C.includes(e.c) && (e.c !== 'Люди' || e.p);
  // Какой вопрос подходит к ответу: о человеке, предмете, профессии, стране
  const WH = { who: '누구예요?', what: '뭐예요?', job: '직업이 뭐예요?', nat: '어느 나라 사람이에요?' };
  const whOf = (e) => (e.c === 'Страны' && e.gen ? 'nat' : e.job ? 'job' : !showable(e) ? null : e.p ? 'who' : e.c === 'Люди' ? null : 'what');
  // С чем можно спутать то, что «перед тобой» (для 네/아니요 и 이/가 아니에요): та же тема, другой смысл.
  // 학생 и 대학생 не противопоставляем: студент университета — тоже студент. Слова из уроков, до которых ещё не дошли, не берём.
  // Не противопоставляем и то, что может быть верно сразу: 아빠 и 아버지, 엄마 и 여자.
  const SAME = [['아빠', '아버지'], ['엄마', '어머니']], SEX = ['남자', '여자'];
  const synonyms = (a, b) => SAME.some((g) => g.includes(a) && g.includes(b));
  const GENERAL = { 옷: ['바지', '치마', '티셔츠', '한복'], 꽃: ['개나리'], 나무: ['개나리'], 빵: ['케이크'], 회사원: ['은행원', '개발자', '기자'], 요리: null, 맛: null, 메뉴: null, 아이: null }; // общее слово: юбка — тоже одежда (null — не противопоставляем ничему)
  const general = (a, b) => a in GENERAL && (!GENERAL[a] || GENERAL[a].includes(b));
  const compatible = (a, b) => synonyms(a, b) || SEX.includes(a) !== SEX.includes(b) || general(a, b) || general(b, a);
  function negPeers(e) {
    const reach = Math.max(DB.path().current, e.lesson);
    return DB.entries.filter((x) => showable(x) && x.lesson <= reach && !x.ko.includes(e.ko) && !e.ko.includes(x.ko) && shortRu(x.ru) !== shortRu(e.ru) && !compatible(x.ko, e.ko) && (e.job ? x.job : !x.job && x.c === e.c));
  }
  // «여기가 교실이에요», «저 사람이 요리사예요»: соединить два слова через 이/가
  const PLACES = ['교실', '세종학당', '영화관', '식당', '카페', '노래방', '은행', '병원', '회사', '신문사', '가게', '옷 가게', '부엌', '학교', '도서관', '백화점'];
  const joinable = (e) => e.kind === 'word' && (PLACES.includes(e.ko) || !!e.job) && DB.byKo.has('저 사람');
  function joinPair(e) {
    if (e.job) { const s = pick(['이 사람', '저 사람']); return { subj: s, ru: `${s === '이 사람' ? 'Этот' : 'Вон тот'} человек — ${shortRu(e.ru)}.` }; }
    if (Math.random() < 0.6) return { subj: '여기', ru: `Здесь ${shortRu(e.ru)}.` };
    const n = 1 + Math.floor(Math.random() * 12); return { subj: `${Numbers.sino(n)} 층`, ru: `${n}-й этаж — ${shortRu(e.ru)}.` };
  }
  // Как читается патчим перед гласной: 맞아요 [마자요], а не [맏아요]. Существительные берём со связкой (회사원이에요).
  function liaison(e) {
    if (e.kind !== 'word' || /\s/.test(e.ko)) return null;
    const form = !e.t && H.hasBatchim(e.ko) ? e.ko + '이에요' : e.ko, s = [...form].map(H.decompose);
    if (s.some((d) => !d)) return null;
    const i = s.findIndex((d, k) => d.jong && !'ㅇㅎㄳㄵㄶㄺㄻㄼㄽㄾㄿㅀㅄ'.includes(d.jong) && s[k + 1]?.cho === 'ㅇ');
    if (i < 0 || ('ㄷㅌ'.includes(s[i].jong) && s[i + 1].jung === 'ㅣ')) return null; // 끝이에요 [끄치에요]: согласная меняется, это другое правило
    const right = H.pron(form), r = [...right].map(H.decompose), snd = H.JONG_SOUND[s[i].jong];
    const alt = (jong, cho) => r.map((d, k) => H.compose(k === i + 1 ? cho : d.cho, d.jung, k === i ? jong : d.jong)).join('');
    // без перехода, переход звука вместо буквы (옷이 → [오디]), согласная пропала, согласная удвоилась
    const wrong = uniqBy([alt(snd, 'ㅇ'), snd !== s[i].jong ? alt('', snd) : '', alt('', 'ㅇ'), alt(snd, r[i + 1].cho)].filter((x) => x && x !== right), (x) => x);
    return { form, right, wrong, jong: s[i].jong, syl: [...form][i] };
  }
  // 에 있어요 / 없어요: где лежит вещь. Русский текст по падежам: [родительный, творительный, предложный]
  const SPOTS = { 책상: ['стола', 'столом', 'столе'], 의자: ['стула', 'стулом', 'стуле'], 침대: ['кровати', 'кроватью', 'кровати'], 가방: ['сумки', 'сумкой', 'сумке'],
    컴퓨터: ['компьютера', 'компьютером', 'компьютере'], 칠판: ['доски', 'доской', 'доске'], 집: ['дома', 'домом', 'доме'], 교실: ['класса', 'классом', 'классе'] };
  // вещь: [кто/что, кого/чего нет, чей]
  const THINGS = { 책: ['книга', 'книги', 'чья'], 필통: ['пенал', 'пенала', 'чей'], 시계: ['часы', 'часов', 'чьи'], 핸드폰: ['телефон', 'телефона', 'чей'], 우산: ['зонт', 'зонта', 'чей'],
    펜: ['ручка', 'ручки', 'чья'], 모자: ['шапка', 'шапки', 'чья'], 공책: ['тетрадь', 'тетради', 'чья'], 사진: ['фотография', 'фотографии', 'чья'], 가방: ['сумка', 'сумки', 'чья'] };
  const withS = (w) => (/^с[^аеёиоуыэюя]/.test(w) ? 'со ' : 'с ') + w; // со столом, с сумкой
  const LOC = {
    위: { ru: (s) => 'на ' + s[2], at: ['책상', '의자', '침대', '컴퓨터'] }, // 칠판 위 — «над доской», не «на»
    아래: { ru: (s) => 'под ' + s[1], at: ['책상', '의자', '침대'], same: '밑' },
    앞: { ru: (s) => 'перед ' + s[1], at: ['책상', '의자', '침대', '칠판', '집'] },
    뒤: { ru: (s) => 'за ' + s[1], at: ['책상', '의자', '침대', '칠판', '컴퓨터'] },
    옆: { ru: (s) => 'рядом ' + withS(s[1]), at: ['책상', '의자', '침대', '컴퓨터', '가방'] },
    안: { ru: (s) => 'в ' + s[2], at: ['가방', '집', '교실'] },
  };
  // слова положения сами по себе не бывают «это …» или «… где?»: в упражнения на частицы не берём
  const SIDES = new Set([...Object.keys(LOC), '밑', '사이', '밖', '오른쪽', '왼쪽']);
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  function locScene(pos) {
    const spot = pick(LOC[pos].at), thing = pick(Object.keys(THINGS).filter((x) => x !== spot)), no = Math.random() < 0.3;
    const [nom, gen] = THINGS[thing], where = LOC[pos].ru(SPOTS[spot]);
    const say = (p, verb = no ? '없어요' : '있어요', sb = H.subject(thing)) => `${thing}${sb} ${spot} ${p}에 ${verb}.`;
    return { thing, spot, no, say, right: say(pos), ru: no ? `${cap(where)} нет ${gen}.` : `${cap(nom)} ${where}.` };
  }
  const locItem = (pos) => ({ group: 'grammar', key: 'g:loc:' + pos, types: typed('loc'), pos });
  // 이 / 그 / 저: рядом со мной, рядом с собеседником, далеко от обоих
  const DEM = { 이: 'рядом с тобой', 그: 'рядом с собеседником', 저: 'далеко от вас обоих' };
  const demItem = (d) => ({ group: 'grammar', key: 'g:dem:' + d, types: ['dem'], d });
  const TEST_LEN = 20, FILTER_LEN = 30; // выборка из словаря: до 30 слов за раз
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const micSupported = () => !!SR;

  // ---------- пул заданий ----------
  function unlocked(nums) {
    const units = DB.hangulUnits(nums); const vowels = [], cons = [];
    units.forEach((u) => { const U = H.UNITS[u]; (U.items || []).forEach((it) => (U.kind === 'vowel' ? vowels : cons).push(it[0])); });
    return { units, vowels, cons };
  }

  // слабые места: были ошибки и слово ещё плохо закреплено
  const isMistake = (key) => { const s = Store.get(key); return !!s && s.wrong > 0 && s.box <= 2; };

  function buildPool(mode, nums) {
    if (mode === 'mistakes') return Store.keys().filter(isMistake).map((k) => resolveKey(k, nums)).filter(Boolean);
    // предложение из середины рассказа длинное и без рассказа непонятно: не для контрольной и не на скорость
    if (mode === 'test' || mode === 'timed') return buildPool('mix', nums).filter((it) => !it.types.includes('story'));
    if (mode === 'write') {
      const J = unlocked(nums); const out = [];
      [...J.vowels, ...J.cons].forEach((j) => out.push({ group: 'write', key: 'write:j:' + j, types: ['write'], target: j, jamo: true }));
      DB.entriesFor(nums).filter((e) => e.kind === 'word' && /^[가-힣]{1,3}$/.test(e.ko))
        .forEach((e) => out.push({ group: 'write', key: 'write:' + e.ko, types: ['write'], target: e.ko, entry: e }));
      return out;
    }
    if (mode === 'speak') {
      return micSupported() ? DB.entriesFor(nums).filter((e) => [...e.ko].length <= 12)
        .map((e) => ({ group: 'speak', key: 'speak:' + e.ko, types: ['speak'], entry: e })) : [];
    }
    if (mode === 'sounds') {
      if (!TTS.available()) return [];
      const J = unlocked(nums);
      return [
        ...DB.entriesFor(nums).filter((e) => e.kind === 'word' && soundAlikes(e.ko).length >= 2).map((e) => ({ group: 'words', key: e.key, types: ['listen-pair'], entry: e })),
        ...[...J.cons, ...J.vowels].map((j) => ({ group: 'hangul', key: 'j:' + j, types: ['listen-syll'], jamo: j, J })),
      ];
    }
    if (mode === 'dialog') return dialogLines(nums);
    if (mode === 'read') return readItems(nums);
    if (mode === 'story') return Story.pool(nums);
    if (mode === 'phone') return Array.from({ length: 12 }, () => phoneItems()).flat();
    if (mode === 'match') return buildPool('words', nums).filter((it) => it.entry.kind === 'word' && [...it.entry.ko].length <= 6);
    if (mode === 'numwrite') return Numbers.sampleWrite(30).map((n) => ({ ...numItem('s', n), types: ['num-type'] }));
    if (mode === 'numbers') return Numbers.sample('s', 24).map((n) => numItem('s', n));
    if (mode === 'numnative') return Numbers.sample('n', 24).map((n) => numItem('n', n));
    if (mode === 'shadow') return micSupported() ? sentenceLines(nums).map((l) => ({ group: 'build', key: 'shadow:' + l.ko, types: ['shadow'], line: l })) : [];
    const tts = TTS.available();
    const typing = Store.settings().typing;
    const entries = DB.entriesFor(nums);
    const pool = [];
    const add = (group, key, types, extra) => { if (types.length) pool.push({ group, key, types, ...extra }); };

    if (['mix', 'words', 'listen', 'cards'].includes(mode)) {
      for (const e of entries) {
        let t;
        if (mode === 'cards') t = ['card'];
        else if (mode === 'listen') t = tts ? ['listen-word'] : [];
        else {
          t = ['ko-ru', 'ru-ko'];
          if (typing && e.kind === 'word' && [...e.ko].length <= 5) t.push('type');
          if (mode === 'mix' && tts) t.push('listen-word');
        }
        if (tts && mode !== 'cards' && mode !== 'words' && e.kind === 'word' && soundAlikes(e.ko).length >= 2) t.push('listen-pair');
        if (tts && typing && (mode === 'mix' || mode === 'listen') && e.kind === 'word' && [...e.ko].length <= 5) t.push('dictation');
        add('words', e.key, t, { entry: e });
      }
    }
    const J = unlocked(nums);
    if (['mix', 'hangul', 'listen'].includes(mode)) {
      for (const j of [...J.vowels, ...J.cons]) {
        let t = mode === 'listen' ? [] : ['jamo-read', 'syll-read', 'compose'];
        if (mode !== 'listen' && J.units.includes('names') && H.NAMES[j]) t.push('jamo-name');
        if (tts) t.push('listen-syll');
        add('hangul', 'j:' + j, t, { jamo: j, J });
      }
      if (mode !== 'listen' && J.units.includes('batchim')) {
        entries.filter((e) => e.kind === 'word' && /^[가-힣]{1,2}$/.test(e.ko) && H.hasBatchim(e.ko))
          .forEach((e) => add('hangul', 'b:' + e.ko, ['batchim'], { entry: e }));
      }
    }
    if (['mix', 'grammar'].includes(mode)) {
      const gids = DB.grammar(nums).map((g) => g.id);
      const nouns = entries.filter((e) => e.kind === 'word' && !e.t && !SIDES.has(e.ko));
      const persons = entries.filter((e) => e.p), jobs = entries.filter((e) => e.job);
      if (gids.includes('copula')) shuffle(nouns).slice(0, 25).forEach((e) => add('grammar', 'g:copula:' + e.ko, ['copula'], { entry: e }));
      // 누구예요? / 뭐예요? — с урока, где эти вопросы появились
      if (entries.some((e) => e.ko === '누구예요?')) shuffle(entries.filter((e) => e.kind === 'word' && whOf(e))).slice(0, 16).forEach((e) => add('grammar', 'g:wh:' + e.ko, ['wh'], { entry: e }));
      if (gids.includes('yesno')) shuffle(nouns.filter(showable)).slice(0, 20).forEach((e) => add('grammar', 'g:yesno:' + e.ko, ['yesno'], { entry: e }));
      // 이/가: 저 → 제가 (не по правилу), местоимения не берём
      if (gids.includes('subject')) shuffle([...persons.filter((e) => !e.t), ...nouns]).slice(0, 20).forEach((e) => add('grammar', 'g:subject:' + e.ko, ['subject'], { entry: e }));
      if (gids.includes('neg')) shuffle(nouns.filter((e) => showable(e) && negPeers(e).length)).slice(0, 20).forEach((e) => add('grammar', 'g:neg:' + e.ko, typed('neg'), { entry: e }));
      // с урока, где появилось «여기가 교실이에요»
      if (gids.includes('subject') && entries.some((e) => e.ko === '저 사람')) shuffle(entries.filter(joinable)).slice(0, 14).forEach((e) => add('grammar', 'g:join:' + e.ko, typed('join'), { entry: e }));
      if (gids.includes('liaison')) shuffle(entries.filter((e) => liaison(e))).slice(0, 14).forEach((e) => add('grammar', 'g:pron:' + e.ko, ['pron'], { entry: e }));
      if (gids.includes('counters')) {
        Object.keys(Story.COUNTERS).forEach((c) => pool.push(cntItem(c)));
        pool.push(...phoneItems());
      }
      if (gids.includes('place')) Object.keys(LOC).forEach((p) => pool.push(locItem(p)));
      if (gids.includes('this')) Object.keys(DEM).forEach((d) => pool.push(demItem(d)));
      // урок про китайско-корейские числа: немного чисел и в его тренировке
      if (gids.includes('sino')) Numbers.sample('s', 8).forEach((n) => pool.push(numItem('s', n)));
      if (gids.includes('topic')) {
        shuffle([...persons, ...nouns]).slice(0, 20).forEach((e) => add('grammar', 'g:topic:' + e.ko, ['topic'], { entry: e }));
        for (let i = 0; i < 12 && persons.length && jobs.length; i++) {
          const p = pick(persons), jb = pick(jobs);
          add('grammar', 'g:sent:' + p.ko + '|' + jb.ko, ['sentence'], { p, jb });
        }
      }
    }
    if (['mix', 'build'].includes(mode)) {
      const lines = sentenceLines(nums, true);
      lines.forEach((l) => add('build', 'build:' + l.ko, ['build'], { line: l }));
      lines.forEach((l) => { const c = clozeTarget(l); if (c) add('build', 'cloze:' + l.ko, ['cloze'], { line: l, ...c }); });
      if (mode === 'mix') pool.push(...dialogLines(nums), ...readItems(nums), ...(typing ? Story.pool(nums) : []));
    }
    if (['mix', 'translate'].includes(mode)) {
      translateLines(nums).forEach((l) => add('build', 'tr:' + l.ko, trTypes(), { line: l, toks: l.toks }));
      if (DB.grammar(nums).some((g) => g.id === 'topic')) {
        const persons = entries.filter((e) => e.p), jobs = entries.filter((e) => e.job);
        for (let i = 0; i < 10 && persons.length && jobs.length; i++) {
          const l = pairLine(pick(persons), pick(jobs));
          add('build', 'tr:' + l.ko, trTypes(), { line: l, toks: l.toks });
        }
        const lands = entries.filter((e) => e.c === 'Страны' && e.gen);
        for (let i = 0; i < 8 && persons.length && lands.length; i++) {
          const l = natLine(pick(persons), pick(lands));
          add('build', 'tr:' + l.ko, trTypes(), { line: l, toks: l.toks });
        }
      }
    }
    return uniqBy(pool, (p) => p.key);
  }

  // «Составь предложение»: из плашек, а выученное — набрать целиком
  // «шапка, шляпа» и «шляпа; шапка» — одни и те же значения. Пояснения в скобках важны: 형 и 오빠 различаются ими
  const meanings = (ru) => ru.toLowerCase().split(/\s*[,;/]\s*/).map((x) => x.trim()).filter(Boolean).sort().join('|');
  const trTypes = () => (Store.settings().typing ? ['translate', 'translate-type'] : ['translate']);
  // Сложность типа задания: 0 — узнать среди вариантов, 1 — выбрать по-корейски или собрать, 2 — написать самому.
  // Новое и слабое чаще спрашиваем полегче, выученное — потруднее: вспомнить сложнее, чем узнать, и запоминается прочнее.
  const LEVEL = { 'num-type': 2, 'num-digits': 2, 'neg-type': 2, 'join-type': 2, 'counter-type': 2, 'loc-type': 2, loc: 1, 'ru-ko': 1, build: 1, translate: 1, sentence: 1, cloze: 1, type: 2, 'translate-type': 2, dictation: 2 };
  function pickType(it) {
    if (it.types.length === 1) return it.types[0];
    const b = Store.box(it.key), want = b < 1 ? 0 : b < 3 ? 1 : 2;
    const w = it.types.map((t) => [4, 1.5, 0.5][Math.abs((LEVEL[t] || 0) - want)]);
    let r = Math.random() * w.reduce((a, x) => a + x, 0);
    for (let i = 0; i < w.length; i++) if ((r -= w[i]) < 0) return it.types[i];
    return it.types[it.types.length - 1];
  }

  // выбор из вариантов, а выученное — написать самому
  const typed = (t) => (Store.settings().typing ? [t, t + '-type'] : [t]);
  const cntItem = (c) => ({ group: 'grammar', key: 'g:cnt:' + c, types: typed('counter'), c });
  // Телефон: помним по умениям (на слух, прочитать, написать), а не по номерам
  const phoneItem = (skill) => { const p = Story.randomPhone(); return { group: 'grammar', key: 'ph:' + skill, uid: `ph:${skill}:${p}`, types: ['phone-' + skill], phone: p }; };
  const phoneItems = () => [...(TTS.available() ? ['listen'] : []), 'read', ...(Store.settings().typing ? ['write'] : [])].map(phoneItem);

  // Числа помним по диапазонам, а не по каждому числу: иначе хранилище и ссылка переноса разрастаются
  const numBucket = (n) => (n <= 10 ? 'small' : n < 100 ? 'mid' : n < 10000 ? 'big' : 'huge');
  // выученные китайско-корейские числа иногда надо написать самому
  const numItem = (sys, n) => ({ group: 'numbers', key: `num:${sys}:${numBucket(n)}`, uid: `num:${sys}:${n}`, sys, n,
    types: [...(n < 10000 ? ['num-read', 'num-value'] : []), ...(TTS.available() ? ['num-listen', ...(Store.settings().typing ? ['num-digits'] : [])] : []), ...(sys === 's' && (n >= 10000 || n >= 10 && Store.settings().typing) ? ['num-type'] : [])] });

  // Ключ из хранилища → задание (для «Моих ошибок»). null, если материала уже нет или он вне выбранных уроков.
  function resolveKey(key, nums) {
    const inLessons = (e) => e && e.lessons.some((n) => nums.includes(n));
    const J = unlocked(nums); const tts = TTS.available();
    const [kind, ...rest] = key.split(':'); const arg = rest.join(':');
    const word = (ko) => { const e = DB.byKo.get(ko); return inLessons(e) ? e : null; };
    switch (kind) {
      case 'w': { const e = word(arg); if (!e) return null;
        const t = ['ko-ru', 'ru-ko']; if (Store.settings().typing && e.kind === 'word' && [...e.ko].length <= 5) t.push('type'); if (tts) t.push('listen-word');
        if (tts && e.kind === 'word' && soundAlikes(e.ko).length >= 2) t.push('listen-pair');
        if (tts && Store.settings().typing && e.kind === 'word' && [...e.ko].length <= 5) t.push('dictation');
        return { group: 'words', key, types: t, entry: e }; }
      case 'j': return J.vowels.concat(J.cons).includes(arg) ? { group: 'hangul', key, types: ['jamo-read', 'syll-read', 'compose'].concat(H.NAMES[arg] && J.units.includes('names') ? ['jamo-name'] : []), jamo: arg, J } : null;
      case 'b': { const e = word(arg); return e ? { group: 'hangul', key, types: ['batchim'], entry: e } : null; }
      case 'g': {
        const [gid, ...g] = rest; const val = g.join(':');
        if (gid === 'wh') { const e = word(val); return e && whOf(e) ? { group: 'grammar', key, types: ['wh'], entry: e } : null; }
        if (gid === 'neg') { const e = word(val); return e && showable(e) && negPeers(e).length ? { group: 'grammar', key, types: typed('neg'), entry: e } : null; }
        if (gid === 'join') { const e = word(val); return e && joinable(e) ? { group: 'grammar', key, types: typed('join'), entry: e } : null; }
        if (gid === 'pron') { const e = word(val); return e && liaison(e) ? { group: 'grammar', key, types: ['pron'], entry: e } : null; }
        if (gid === 'cnt') return Object.hasOwn(Story.COUNTERS, val) && DB.grammar(nums).some((g) => g.id === 'counters') ? cntItem(val) : null;
        if (gid === 'loc') return Object.hasOwn(LOC, val) && DB.grammar(nums).some((g) => g.id === 'place') ? locItem(val) : null;
        if (gid === 'dem') return Object.hasOwn(DEM, val) && DB.grammar(nums).some((g) => g.id === 'this') ? demItem(val) : null;
        if (gid === 'copula' || gid === 'topic' || gid === 'yesno' || gid === 'subject') { const e = word(val); return e && !SIDES.has(e.ko) ? { group: 'grammar', key, types: [gid], entry: e } : null; }
        if (gid === 'sent') { const [pk, jk] = val.split('|'); const p = word(pk), jb = word(jk); return p?.p && jb?.job ? { group: 'grammar', key, types: ['sentence'], p, jb } : null; }
        return null;
      }
      case 'build': { const l = sentenceLines(nums, true).find((x) => x.ko === arg); return l ? { group: 'build', key, types: ['build'], line: l } : null; }
      case 'cloze': { const l = sentenceLines(nums, true).find((x) => x.ko === arg); const c = l && clozeTarget(l); return c ? { group: 'build', key, types: ['cloze'], line: l, ...c } : null; }
      case 'tr': {
        const l = translateLines(nums).find((x) => x.ko === arg);
        if (l) return { group: 'build', key, types: trTypes(), line: l, toks: l.toks };
        // предложение «X은/는 Y이에요» собиралось из слов урока, а не из готовых фраз
        const m = arg.match(/^(.+?)(은|는) (.+)(이에요|예요)\.$/);
        const land = m && /^\S+ 사람$/.test(m[3]) && word(m[3].slice(0, -3));
        if (land) { const p = word(m[1]); if (!p?.p || !land.gen) return null; const nl = natLine(p, land); return { group: 'build', key, types: trTypes(), line: nl, toks: nl.toks }; }
        const p = m && word(m[1]), jb = m && word(m[3]);
        if (!p || !jb || !p.p || !jb.job) return null;
        const pl = pairLine(p, jb); return { group: 'build', key, types: trTypes(), line: pl, toks: pl.toks };
      }
      case 'st': return Story.open(nums) ? Story.itemFor(arg) : null;
      case 'ph': return ['read', 'write'].includes(arg) || (arg === 'listen' && tts) ? phoneItem(arg) : null;
      case 'rd': case 'tf': return readItems(nums).find((x) => x.key === key) || null;
      case 'dl': { for (const d of DB.dialogues(nums)) { const i = d.lines.findIndex((l, k) => k > 0 && l.ko === arg); if (i > 0) return { group: 'build', key, types: ['dialog-line'], dlg: d, i }; } return null; }
      case 'write': {
        if (rest[0] === 'j') { const j = rest.slice(1).join(':'); return J.vowels.concat(J.cons).includes(j) ? { group: 'write', key, types: ['write'], target: j, jamo: true } : null; }
        const e = word(arg); return e ? { group: 'write', key, types: ['write'], target: e.ko, entry: e } : null;
      }
      case 'speak': { const e = word(arg); return e && micSupported() ? { group: 'speak', key, types: ['speak'], entry: e } : null; }
      case 'shadow': { const l = sentenceLines(nums).find((x) => x.ko === arg); return l && micSupported() ? { group: 'build', key, types: ['shadow'], line: l } : null; }
      case 'num': {
        const [sys, b] = rest; if (!Numbers.SYSTEMS[sys]) return null;
        const max = sys === 'n' ? 99 : 9999; const r = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
        const n = b === 'small' ? r(1, 10) : b === 'mid' ? r(11, 99) : b === 'big' && max > 99 ? r(100, 2000) : b === 'huge' && max > 99 ? r(10000, 99999) : null;
        return n ? numItem(sys, n) : null;
      }
      default: return null;
    }
  }

  // фразы из уроков, диалогов и примеров грамматики (от двух слов)
  // «안녕하세요? 저는 안나예요.» → два предложения, если русский перевод делится так же
  const sentences = (s) => (s.match(/[^.?!]+[.?!]*/g) || []).map((x) => x.trim()).filter(Boolean);
  function splitLine(l) {
    const k = sentences(l.ko), r = sentences(l.ru);
    return k.length > 1 && k.length === r.length ? k.map((ko, i) => ({ ko, ru: r[i] })) : [l];
  }
  // Свой рассказ о себе (자기소개) из имени, страны и профессии ученика: 3 предложения для сборки, перевода и повтора
  const introLesson = () => DB.lessons.find((l) => l.words.some((w) => w.ko === '자기소개'))?.number;
  function introLines() {
    const m = Store.intro(); if (!m || !m.name) return [];
    const land = DB.byKo.get(m.country), job = DB.byKo.get(m.job);
    return [
      { ko: `안녕하세요? 저는 ${m.name}${H.copula(m.name)}.`, ru: `Здравствуйте! Я ${m.name}.` },
      land?.gen && { ko: `저는 ${land.ko} 사람이에요.`, ru: `Я из ${land.gen}.` },
      job?.job && { ko: `저는 ${job.ko}${H.copula(job.ko)}.`, ru: `Я ${shortRu(job.ru)}.` },
    ].filter(Boolean);
  }
  // split: для сборки фраз — каждое предложение отдельным заданием (без знаков на плашках граница между ними терялась)
  function sentenceLines(nums, split = false) {
    let lines = [
      ...DB.entriesFor(nums).filter((e) => e.kind === 'phrase').map((e) => ({ ko: e.ko, ru: e.ru })),
      ...DB.dialogues(nums).flatMap((d) => d.lines.map((l) => ({ ko: l.ko, ru: l.ru }))),
      ...DB.grammar(nums).flatMap((g) => g.examples.map((x) => ({ ko: x.ko, ru: x.ru }))),
      ...(nums.includes(introLesson()) ? introLines() : []),
    ];
    if (split) lines = lines.flatMap(splitLine);
    return uniqBy(lines, (l) => l.ko).filter((l) => l.ko.trim().split(/\s+/).length >= 2);
  }
  // «Составь предложение»: частицы 은/는 и связка 이에요/예요 отдельными плашками, к ним пара-обманка
  // 이/가 — пара только там, где это частица (toks.subj), а не «этот» в 이 사람
  const PAIR = { 은: '는', 는: '은', 이에요: '예요', 예요: '이에요', 이: '가', 가: '이' };
  const isPart = (toks, i) => !!PAIR[toks[i]] && (!['이', '가'].includes(toks[i]) || !!toks.subj?.includes(i));
  function splitParticles(ko, subj = false) {
    const out = []; let n = 0; out.subj = [];
    for (const raw of ko.trim().split(/\s+/)) {
      const t = raw.replace(/[.,!?]/g, ''); if (!t) continue;
      const cop = t.match(/^(.+?)(이에요|예요)$/), top = t.match(/^(.+)(은|는)$/), sb = subj && !DB.byKo.has(t) && t.match(/^(.+)(이|가)$/);
      if (cop && /[가-힣]$/.test(cop[1])) { out.push(cop[1], cop[2]); n++; }
      else if (top && DB.byKo.has(top[1])) { out.push(top[1], top[2]); n++; }
      // 저 + 가 = 제가: плашки «제» и «가» сбили бы с толку
      else if (sb && DB.byKo.has(sb[1]) && sb[1] !== '제' && H.subject(sb[1]) === sb[2]) { out.push(sb[1], sb[2]); out.subj.push(out.length - 1); n++; }
      else out.push(t);
    }
    return n ? out : null;
  }
  function translateLines(nums) {
    const gids = DB.grammar(nums).map((g) => g.id);
    if (!gids.includes('copula') && !gids.includes('topic')) return [];
    return sentenceLines(nums, true).map((l) => ({ ...l, toks: splitParticles(l.ko, gids.includes('subject')) })).filter((l) => l.toks && l.toks.length <= 8);
  }
  // «младший брат / сестра» → «младший брат», «я (вежливо)» → «я»
  const shortRu = (s) => s.replace(/\s*\(.*?\)/g, '').split(/\s*[/,;]\s*/)[0].trim();
  // «Отец из Кореи.» — 아버지는 한국 사람이에요.
  function natLine(p, land) {
    const ko = `${p.ko}${H.topic(p.ko)} ${land.ko} 사람이에요.`, a = shortRu(p.ru);
    return { ko, ru: `${a[0].toUpperCase()}${a.slice(1)} из ${land.gen}.`, toks: splitParticles(ko) };
  }
  function pairLine(p, jb) {
    const ko = `${p.ko}${H.topic(p.ko)} ${jb.ko}${H.copula(jb.ko)}.`, a = shortRu(p.ru);
    return { ko, ru: `${a[0].toUpperCase()}${a.slice(1)}${p.t === 'pron' ? '' : ' —'} ${shortRu(jb.ru)}.`, toks: splitParticles(ko) };
  }

  // какое слово из словаря можно убрать из фразы: 학생이에요 → ＿＿이에요 (학생)
  function clozeTarget(l) {
    const tokens = l.ko.split(/\s+/); let best = null;
    tokens.forEach((t, i) => {
      const bare = t.replace(/[.,!?]/g, '');
      DB.entries.forEach((e) => {
        // служебные слова не убираем: 마리 «штук» совпадало с именем Мари
        if (e.kind !== 'word' || ['cnt', 'suf', 'num'].includes(e.t) || !bare.startsWith(e.ko) || [...e.ko].length < (bare === e.ko ? 1 : 2)) return;
        if (!best || e.ko.length > best.entry.ko.length) best = { entry: e, ti: i };
      });
    });
    return best;
  }

  // реплики диалогов (кроме первой): ответить за собеседника
  function dialogLines(nums) {
    return DB.dialogues(nums).flatMap((d) => d.lines.slice(1).map((l, k) => ({ group: 'build', key: 'dl:' + l.ko, types: ['dialog-line'], dlg: d, i: k + 1 })));
  }
  // для режима диалога: 1–2 случайных диалога целиком, по порядку реплик
  // «Прочитай и ответь»: вопросы на понимание из dialogues[].questions
  function readItems(nums) {
    return [...DB.dialogues(nums), ...DB.texts(nums).filter((t) => !t.words)].flatMap((d) => [
      ...(d.questions || []).map((q) => ({ group: 'build', key: 'rd:' + q.q, types: ['read'], dlg: d, rq: q })),
      // «Верно или нет» по тексту: dialogues[].facts
      ...(d.facts || []).map((f) => ({ group: 'build', key: 'tf:' + f.ko, types: ['tf'], dlg: d, fact: f })),
    ]);
  }
  // Текст диалога для чтения. Иногда (если есть голос) только на слух: текст спрятан под «Показать текст»
  function readPrompt(d) {
    const text = d.lines.map((l) => l.ko).join(' ');
    const listen = TTS.available() && Math.random() < 0.4;
    const chat = `<div class="chat reading">${d.lines.map((l) => `<div class="msg">${l.who ? `<span class="who">${esc(l.who)}</span>` : ''}<span class="ko">${esc(l.ko)}</span>${sayBtn(l.ko, 'sm')}</div>`).join('')}</div>`;
    const btns = `<div class="row">${sayBtn(text)}<button type="button" class="link slow-say" data-say="${esc(text)}" data-slow="1">Медленнее</button></div>`;
    return { listen, text, html: listen ? `${btns}<details class="show-text"><summary>Показать текст</summary>${chat}</details>` : chat + btns };
  }
  function dialogQueue(nums) {
    const ds = shuffle(DB.dialogues(nums).filter((d) => d.lines.length > 1)).slice(0, 2); // из одной реплики вопроса не выйдет
    return ds.flatMap((d) => d.lines.slice(1).map((l, k) => ({ group: 'build', key: 'dl:' + l.ko, types: ['dialog-line'], dlg: d, i: k + 1 })));
  }

  // newLeft: сколько новых слов ещё можно дать сегодня; лишние новые уходят в конец и берутся, только если больше нечего
  const RECENT = 3 * 3600 * 1000;
  function choose(pool, n, mode, newLeft = Infinity) {
    const now = Date.now();
    const score = (it) => {
      const s = Store.get(it.key);
      if (!s) return 1 + Math.random() * 1.5;
      if (s.due <= now) return 2 + (Store.MAX_BOX - s.box) * 0.3 + Math.random();
      return Math.random() * 0.8;
    };
    const scored = new Map(pool.map((it) => [it, score(it)]));
    let ranked = pool.slice().sort((a, b) => scored.get(b) - scored.get(a)), late = [];
    const isNew = (it) => it.group === 'words' && !Store.get(it.key);
    const fresh = ranked.filter(isNew);
    if (newLeft < Infinity) {
      late = fresh.slice(newLeft);
      ranked = ranked.filter((it) => !late.includes(it));
    }
    // Только что пройденное (верно, срок не настал, ответ за последние 3 часа) идёт после новых сверх лимита:
    // иначе, когда новые на сегодня кончились, вторая тренировка по уроку повторяла первую слово в слово.
    const recent = (it) => { const s = Store.get(it.key); return !!s && s.due > now && now - (s.last || 0) < RECENT; };
    const order = [...ranked.filter((it) => !recent(it)), ...late, ...ranked.filter(recent)];
    // хангыль: четверть тренировки, пока буквы новые, и всё меньше по мере освоения (не меньше 5%)
    const hm = DB.mastery(ranked.filter((it) => it.group === 'hangul').map((it) => it.key));
    const hq = Math.max(0.05, 0.25 * (1 - hm));
    const quotas = mode === 'mix' ? { words: 0.45 + (0.25 - hq), hangul: hq, grammar: 0.15, build: 0.15 } : null;
    const out = [];
    if (quotas) {
      for (const [g, q] of Object.entries(quotas)) out.push(...order.filter((it) => it.group === g).slice(0, Math.round(n * q)));
    }
    for (const it of order) { if (out.length >= n) break; if (!out.includes(it)) out.push(it); }
    // Повторение идёт первым, но не забирает всю сессию: до трети мест — новым словам (в пределах лимита на день).
    // Иначе на следующий день вчерашние слова занимали все места, а новые не попадались вовсе.
    const want = Math.min(Math.ceil(n * 0.3), newLeft, fresh.length - late.length);
    const extra = fresh.filter((it) => !late.includes(it) && !out.includes(it));
    for (let have = out.filter(isNew).length; have < want && extra.length; have++) {
      // уступает место самое «неспешное» из уже выбранных не новых: сначала из слов, чтобы не ломать доли разделов
      const old = out.filter((it) => !isNew(it)), sameGroup = old.filter((it) => it.group === 'words');
      const drop = (sameGroup.length ? sameGroup : old).reduce((a, b) => (scored.get(a) <= scored.get(b) ? a : b), null);
      if (!drop) break;
      out[out.indexOf(drop)] = extra.shift();
    }
    return shuffle(out.slice(0, n));
  }

  // ---------- генераторы вопросов ----------
  function fillDistractors(correct, prefer, all, n, keyFn) {
    const k = keyFn(correct); const seen = new Set([k]); const out = [];
    const kind = correct.kind ? DB.entries.filter((x) => x.kind === correct.kind) : [];
    for (const src of [shuffle(prefer), shuffle(all), shuffle(kind), shuffle(DB.entries)]) for (const x of src) {
      if (out.length >= n) break; const kx = keyFn(x); if (seen.has(kx)) continue;
      if (x.ru === correct.ru || x.ko === correct.ko || synonyms(x.ko, correct.ko)) continue; // синоним с тем же переводом был бы вторым верным ответом
      seen.add(kx); out.push(x);
    }
    return out;
  }
  const numExplain = (it) => { const S = Numbers.SYSTEMS[it.sys]; const r = S.read(it.n); return `<div class="ex-line"><b>${Numbers.fmt(it.n)}</b> = <span class="ko">${r}</span>${sayBtn(r, 'sm')}</div><div class="ex-ru">${S.title}: ${S.use}</div><div class="ex-rule"><button type="button" class="link" data-rule="numbers">Как устроены числа →</button></div>`; };
  const RULE_NAME = { topic: '은/는', copula: '이에요/예요', yesno: '네/아니요', subject: '이/가', neg: '이/가 아니에요', counters: 'о счётных словах', liaison: 'чтения патчима', about: '«Рассказ о человеке»', place: '에 있어요/없어요', this: '이/그/저' };
  const ruleBtn = (id) => `<button type="button" class="link" data-rule="${id}">Правило${RULE_NAME[id] ? ' ' + RULE_NAME[id] : ''} →</button>`;
  const entryExplain = (e) => `<div class="ex-line"><span class="ko">${esc(e.ko)}</span>${UI.rr(e.ko)}${sayBtn(e.ko, 'sm')}${UI.pic(e.ko, 'sm')}</div><div class="ex-ru">${esc(e.ru)}</div>${UI.note(e.ko)}`;
  const joinExplain = (full, ru, subj, w) => `<div class="ex-line"><span class="ko">${esc(full)}</span>${sayBtn(full, 'sm')}</div><div class="ex-ru">${esc(ru)}</div><div class="ex-ru"><span class="ko">${esc(subj)}</span> → <b class="ko">${H.subject(subj)}</b>, <span class="ko">${esc(w)}</span> → <b class="ko">${H.copula(w)}</b></div><div class="row">${ruleBtn('subject')}${ruleBtn('copula')}</div>`;
  const cntExplain = (c, n) => { const r = Story.counted(n, c), C = Story.COUNTERS[c]; return `<div class="ex-line">${esc(C.ru(n))} = <span class="ko">${r}</span>${sayBtn(r, 'sm')}</div><div class="ex-ru"><span class="ko">${c}</span> — ${C.about}${c === '월' && (n === 6 || n === 10) ? ', здесь исключение' : ', число китайско-корейское'}</div>${ruleBtn('counters')}`; };
  const locExplain = (S, pos, same) => `<div class="ex-line"><span class="ko">${esc(S.right)}</span>${sayBtn(S.right, 'sm')}</div><div class="ex-ru">${esc(S.ru)} <span class="ko">${esc(S.spot)} ${pos}</span> — слово положения стоит после предмета${same ? `; можно и <span class="ko">${same}</span>` : ''}. ${S.no ? '<span class="ko">없어요</span> — нет' : '<span class="ko">있어요</span> — есть, находится'}</div><div class="row">${ruleBtn('place')}${ruleBtn('subject')}</div>`;
  const phoneExplain = (p) => { const r = Story.phoneKo(p); return `<div class="ex-line"><b>${p}</b> = <span class="ko">${r}</span>${sayBtn(r.replace(/ /g, ', '), 'sm')}</div>${ruleBtn('counters')}`; };
  // Знаки препинания в вариантах и плашках подсказывали ответ (вопрос — тот, что с «?», плашка с точкой — последняя)
  const bare = (s) => s.replace(/[.,!?…]/g, '').replace(/\s+/g, ' ').trim();
  const tail = (s) => s.replace(/[.?!…]+$/, '');
  // большая кнопка «послушать» и под ней «медленнее»
  const listenBtns = (ko, hint) => `<button class="big-say" data-say="${esc(ko)}">${icon('speaker')}</button><button type="button" class="link slow-say" data-say="${esc(ko)}" data-slow="1">Медленнее</button><div class="hint">${hint}</div>`;
  const sameKind = (e) => DB.entries.filter((x) => x.kind === e.kind);
  const lenNear = (e) => sameKind(e).filter((x) => Math.abs([...x.ko].length - [...e.ko].length) <= 1);

  function variants(j, J, n = 3) {
    const info = H.jamoInfo(j); const same = info.kind === 'vowel' ? J.vowels : J.cons;
    const sim = H.similarTo(j).filter((x) => same.includes(x));
    return uniqBy([...shuffle(sim), ...shuffle(same)].filter((x) => x !== j), (x) => x).slice(0, n);
  }
  const HOMOPHONES = [['ㅙ', 'ㅚ', 'ㅞ'], ['ㅐ', 'ㅔ'], ['ㅒ', 'ㅖ']];
  const soundsSame = (a, b, cons) => HOMOPHONES.some((g) => g.includes(a) && g.includes(b))
    || (cons !== 'ㅇ' && [a, b].includes('ㅢ') && [a, b].includes('ㅣ'))
    || (cons !== 'ㅇ' && cons !== 'ㄹ' && [a, b].every((x) => ['ㅐ', 'ㅔ', 'ㅒ', 'ㅖ'].includes(x))); // 계 звучит как 게
  // Похожие на слух слова: в одном слоге согласная заменена на парную (부리 → 뿌리, 푸리) или гласная на близкую (나무 → 너무).
  // Согласную после патчима не меняем: там ㄱ и ㄲ звучат одинаково (학교 [학꾜]). Настоящие слова из словаря — первыми.
  function soundAlikes(ko) {
    const s = [...ko];
    if (s.length > 4 || !s.every(H.isSyllable)) return [];
    const out = [];
    const swap = (i, ch) => s.slice(0, i).join('') + ch + s.slice(i + 1).join('');
    s.forEach((ch, i) => {
      const d = H.decompose(ch), afterJong = i > 0 && H.decompose(s[i - 1]).jong;
      if (d.cho !== 'ㅇ' && !afterJong) H.similarTo(d.cho).forEach((c) => out.push({ ko: swap(i, H.compose(c, d.jung, d.jong)), a: d.cho, b: c }));
      // не первый слог: 의 читается [이] (오이 = 오의), такие варианты на слух не различить
      H.similarTo(d.jung).filter((v) => !soundsSame(v, d.jung, i ? 'ㄱ' : d.cho)).forEach((v) => out.push({ ko: swap(i, H.compose(d.cho, v, d.jong)), a: d.jung, b: v }));
    });
    const alts = uniqBy(out.filter((x) => x.ko && x.ko !== ko), (x) => x.ko);
    return [...alts.filter((x) => DB.byKo.has(x.ko)), ...alts.filter((x) => !DB.byKo.has(x.ko))];
  }
  function syllFor(j, J) {
    const info = H.jamoInfo(j);
    if (info.kind === 'vowel') { const c = J.cons.length ? pick(J.cons.filter((x) => x !== 'ㅇ').concat('ㅇ')) : 'ㅇ'; return { c, v: j, target: 'v' }; }
    return { c: j, v: J.vowels.length ? pick(J.vowels) : 'ㅏ', target: 'c' };
  }

  const GEN = {
    'ko-ru'(it) {
      const e = it.entry;
      const ds = fillDistractors(e, sameKind(e).filter((x) => x.c === e.c), sameKind(e), 3, (x) => tail(x.ru));
      return { kind: 'choice', label: 'Что это значит?', prompt: `${UI.cells(e.ko, 'big')}${sayBtn(e.ko)}`,
        options: shuffle([e, ...ds]).map((x) => ({ text: tail(x.ru), ok: x === e })), say: e.ko, explain: entryExplain(e) };
    },
    'ru-ko'(it) {
      const e = it.entry;
      const ds = fillDistractors(e, lenNear(e).filter((x) => x.c === e.c), lenNear(e), 3, (x) => bare(x.ko));
      return { kind: 'choice', label: 'Как сказать по-корейски?', prompt: `<div class="q-ru">${esc(e.ru)}</div>`,
        options: shuffle([e, ...ds]).map((x) => ({ text: bare(x.ko), ok: x === e, ko: true })), sayAfter: e.ko, explain: entryExplain(e) };
    },
    'listen-word'(it) {
      const e = it.entry;
      // по звучанию: 입 и 잎 на слух одинаковы [입], обманкой друг к другу не годятся
      const ds = fillDistractors(e, lenNear(e), sameKind(e), 3, (x) => H.pron(bare(x.ko)));
      return { kind: 'choice', label: 'Что прозвучало?', autoplay: e.ko,
        prompt: listenBtns(e.ko, 'Нажми, чтобы послушать ещё раз'),
        options: shuffle([e, ...ds]).map((x) => ({ text: bare(x.ko), ok: x === e, ko: true })), explain: entryExplain(e) };
    },
    'listen-pair'(it) {
      const e = it.entry; const alts = soundAlikes(e.ko);
      // одна обманка — настоящее слово, если есть, вторая случайная: как тройки 가/카/까 в учебнике
      const ds = uniqBy([...alts.slice(0, 1).filter((x) => DB.byKo.has(x.ko)), ...shuffle(alts)], (x) => x.ko).slice(0, 2);
      const diff = (x) => `<div class="ex-ru"><span class="ko">${esc(x.ko)}</span>${sayBtn(x.ko, 'sm')} — <span class="ko">${esc(x.b)}</span> вместо <span class="ko">${esc(x.a)}</span>${DB.byKo.has(x.ko) ? ` · ${esc(DB.byKo.get(x.ko).ru)}` : ''}</div>`;
      return { kind: 'choice', label: 'Что прозвучало? Звуки похожи', autoplay: e.ko,
        prompt: listenBtns(e.ko, 'Варианты отличаются одним звуком'),
        options: shuffle([e.ko, ...ds.map((x) => x.ko)]).map((x) => ({ text: x, ok: x === e.ko, ko: true })),
        explain: entryExplain(e) + ds.map(diff).join('') };
    },
    wh(it) {
      const e = it.entry, kind = whOf(e);
      const ans = kind === 'nat' ? `${e.ko} 사람이에요.` : `${e.ko}${H.copula(e.ko)}.`;
      const why = { who: 'ответ — человек', what: 'ответ — предмет', job: 'ответ — профессия', nat: 'ответ — страна' }[kind];
      return { kind: 'choice', label: 'Какой вопрос подходит к ответу?',
        prompt: `<div class="q-ko md">— ${esc(ans)}</div>${sayBtn(ans)}<div class="hint">${esc(kind === 'nat' ? 'из страны: ' + e.ru : shortRu(e.ru))}</div>`,
        options: Object.values(WH).map((x) => ({ text: x, ok: x === WH[kind], ko: true })), sayAfter: WH[kind],
        explain: `<div class="ex-line"><span class="ko">${esc(WH[kind])}</span>${sayBtn(WH[kind], 'sm')} — <span class="ko">${esc(ans)}</span></div><div class="ex-ru">${why}: 누구 — кто, 뭐 — что</div>` };
    },
    yesno(it) {
      // «Перед тобой шапка. 책이에요?» — 아니요, 모자예요.
      const e = it.entry;
      const same = negPeers(e);
      const asked = same.length && Math.random() < 0.6 ? pick(same) : e;
      const yes = asked === e;
      const cop = (w) => w + H.copula(w), badCop = (w) => w + (H.copula(w) === '이에요' ? '예요' : '이에요');
      const right = `${yes ? '네' : '아니요'}, ${cop(e.ko)}`;
      const other = same.filter((x) => x !== asked);
      const opts = uniqBy([right, `${yes ? '아니요' : '네'}, ${cop(e.ko)}`, `${yes ? '네' : '아니요'}, ${badCop(e.ko)}`,
        yes ? (other.length ? `아니요, ${cop(pick(other).ko)}` : '') : `네, ${cop(asked.ko)}`].filter(Boolean), (x) => x);
      const question = cop(asked.ko) + '?';
      return { kind: 'choice', label: 'Ответь на вопрос', autoplay: question,
        prompt: `${UI.pic(e.ko, 'md')}<div class="hint">Перед тобой: <b>${esc(shortRu(e.ru))}</b></div><div class="q-ko md">${esc(question)}</div>${sayBtn(question)}`,
        options: shuffle(opts).map((x) => ({ text: x, ok: x === right, ko: true })), sayAfter: right + '.',
        explain: `<div class="ex-line">${yes ? `Да, это ${esc(shortRu(e.ru))}` : `Это не ${esc(shortRu(asked.ru))}, а ${esc(shortRu(e.ru))}`} → <span class="ko">${esc(right)}.</span>${sayBtn(right, 'sm')}</div>
          <div class="ex-ru"><span class="ko">${esc(e.ko)}</span> кончается на ${H.hasBatchim(e.ko) ? 'согласную → 이에요' : 'гласную → 예요'}</div><div class="row"><button type="button" class="link" data-rule="yesno">Правило 네/아니요 →</button><button type="button" class="link" data-rule="copula">Правило 이에요/예요 →</button></div>` };
    },
    // Диктант: услышать и написать
    dictation(it) {
      const e = it.entry;
      const accept = DB.entries.filter((x) => x !== e && H.pron(x.ko) === H.pron(e.ko)).map((x) => x.ko);
      return { kind: 'type', label: 'Напиши, что услышишь', autoplay: e.ko, prompt: listenBtns(e.ko, 'Нажми, чтобы послушать ещё раз'), answer: e.ko, accept, explain: entryExplain(e) };
    },
    type(it) {
      const e = it.entry;
      // по одному переводу два слова не различить: засчитываем любое с теми же значениями
      const accept = DB.entries.filter((x) => x !== e && meanings(x.ru) === meanings(e.ru)).map((x) => x.ko);
      return { kind: 'type', label: 'Напиши по-корейски', prompt: `<div class="q-ru">${esc(e.ru)}</div>`, answer: e.ko, accept, sayAfter: e.ko, explain: entryExplain(e) };
    },
    card(it) { const e = it.entry; return { kind: 'card', entry: e, front: Math.random() < 0.7 ? 'ko' : 'ru' }; },
    'jamo-read'(it) {
      const j = it.jamo, info = H.jamoInfo(j);
      const opts = [j, ...variants(j, it.J)].map((x) => { const i = H.jamoInfo(x); return { text: `${i.rr} · ${i.ru}`, ok: x === j }; });
      const ex = info.kind === 'vowel' ? H.compose('ㅇ', j) : H.compose(j, 'ㅏ');
      return { kind: 'choice', label: 'Как читается буква?', prompt: `<div class="q-jamo">${j}</div>`, options: shuffle(opts), sayAfter: ex,
        explain: `<div class="ex-line"><span class="ko">${j}</span> — ${esc(info.rr)} (${esc(info.ru)}). Например: <span class="ko">${ex}</span>${sayBtn(ex, 'sm')}</div>` };
    },
    'jamo-name'(it) {
      const j = it.jamo, name = H.NAMES[j];
      const others = shuffle([...variants(j, it.J, 6), ...it.J.cons].filter((x) => x !== j && H.NAMES[x]));
      const ds = uniqBy(others, (x) => x).slice(0, 3);
      const toName = Math.random() < 0.6;
      return { kind: 'choice', label: toName ? 'Как называется буква?' : 'Какая буква так называется?',
        prompt: toName ? `<div class="q-jamo">${j}</div>` : UI.cells(name, 'big'), sayAfter: name,
        options: shuffle([j, ...ds]).map((x) => ({ text: toName ? H.NAMES[x] : x, ok: x === j, ko: true })),
        explain: `<div class="ex-line"><span class="ko">${j} — ${name}</span>${sayBtn(name, 'sm')}</div>` };
    },
    'syll-read'(it) {
      const { c, v, target } = syllFor(it.jamo, it.J); const s = H.compose(c, v);
      const vs = variants(it.jamo, it.J).map((x) => (target === 'v' ? H.compose(c, x) : H.compose(x, v)));
      const all = uniqBy([s, ...vs], (x) => H.romanize(x));
      return { kind: 'choice', label: 'Как читается слог?', prompt: `<div class="q-ko xl">${s}</div>`, sayAfter: s,
        options: shuffle(all.map((x) => ({ text: H.romanize(x) || '—', ok: x === s }))),
        explain: `<div class="ex-line"><span class="ko">${c} + ${v} = ${s}</span> <span class="rr">${H.romanize(s)}</span>${sayBtn(s, 'sm')}</div>` };
    },
    compose(it) {
      const { c, v, target } = syllFor(it.jamo, it.J); const s = H.compose(c, v);
      const vs = variants(it.jamo, it.J).map((x) => (target === 'v' ? H.compose(c, x) : H.compose(x, v)));
      return { kind: 'choice', label: 'Собери слог', prompt: `<div class="q-compose"><span>${c}</span>+<span>${v}</span>=<span class="q-mark">?</span></div>`, sayAfter: s,
        options: shuffle(uniqBy([s, ...vs], (x) => x).map((x) => ({ text: x, ok: x === s, ko: true }))),
        explain: `<div class="ex-line"><span class="ko">${c} + ${v} = ${s}</span> <span class="rr">${H.romanize(s)}</span>${sayBtn(s, 'sm')}</div>` };
    },
    'listen-syll'(it) {
      const { c, v, target } = syllFor(it.jamo, it.J); const s = H.compose(c, v);
      // на слух не различить: ㅙ/ㅚ/ㅞ, ㅐ/ㅔ, ㅒ/ㅖ, а после согласной ещё ㅢ/ㅣ (희 = 히) — такие варианты не даём
      const vs = variants(it.jamo, it.J, 10).filter((x) => target !== 'v' || !soundsSame(x, it.jamo, c)).slice(0, 3)
        .map((x) => (target === 'v' ? H.compose(c, x) : H.compose(x, v)));
      return { kind: 'choice', label: 'Какой слог прозвучал?', autoplay: s,
        prompt: listenBtns(s, 'Нажми, чтобы послушать ещё раз'),
        options: shuffle(uniqBy([s, ...vs], (x) => x).map((x) => ({ text: x, ok: x === s, ko: true }))),
        explain: `<div class="ex-line"><span class="ko">${s}</span> <span class="rr">${H.romanize(s)}</span>${sayBtn(s, 'sm')}</div>` };
    },
    batchim(it) {
      const e = it.entry; const last = [...e.ko].pop(); const d = H.decompose(last); const snd = H.JONG_SOUND[d.jong];
      const sounds = Object.keys(H.SOUND_RR);
      const opts = shuffle([snd, ...shuffle(sounds.filter((x) => x !== snd)).slice(0, 3)]).map((x) => ({ text: `[${x}] ${H.SOUND_RR[x]}`, ok: x === snd }));
      return { kind: 'choice', label: 'Как звучит патчим?', prompt: `${UI.cells(e.ko, 'big')}<div class="hint">последняя согласная: <b class="ko">${d.jong}</b></div>`,
        options: opts, sayAfter: e.ko,
        explain: `<div class="ex-line">Патчим <b class="ko">${d.jong}</b> на конце звучит как <b class="ko">[${snd}]</b></div>${entryExplain(e)}` };
    },
    copula(it) {
      const e = it.entry; const ok = H.copula(e.ko);
      return { kind: 'choice', label: 'Выбери окончание', prompt: `<span class="cells big">${[...e.ko].map((c) => `<span class="cell">${esc(c)}</span>`).join('')}<span class="cell blank-cell">?</span></span><div class="hint">«это ${esc(e.ru)}»</div>`,
        options: ['이에요', '예요'].map((x) => ({ text: x, ok: x === ok, ko: true })), sayAfter: e.ko + ok,
        explain: `<div class="ex-line">${esc(e.ko)} кончается на ${H.hasBatchim(e.ko) ? 'согласную → <b>이에요</b>' : 'гласную → <b>예요</b>'}</div><div class="ex-line"><span class="ko">${esc(e.ko + ok)}</span>${sayBtn(e.ko + ok, 'sm')}</div>${ruleBtn('copula')}` };
    },
    topic(it) {
      const e = it.entry; const ok = H.topic(e.ko);
      return { kind: 'choice', label: 'Выбери частицу темы', prompt: `<span class="cells big">${[...e.ko].map((c) => `<span class="cell">${esc(c)}</span>`).join('')}<span class="cell blank-cell">?</span></span><div class="hint">${esc(e.ru)}</div>`,
        options: ['은', '는'].map((x) => ({ text: x, ok: x === ok, ko: true })), sayAfter: e.ko + ok,
        explain: `<div class="ex-line">${esc(e.ko)} кончается на ${H.hasBatchim(e.ko) ? 'согласную → <b>은</b>' : 'гласную → <b>는</b>'}</div>${ruleBtn('topic')}` };
    },
    subject(it) {
      const e = it.entry; const ok = H.subject(e.ko);
      const q = e.c === 'Места' ? '어디예요?' : e.p || e.job ? '누구예요?' : '뭐예요?';
      const full = `${e.ko}${ok} ${q}`;
      return { kind: 'choice', label: 'Выбери частицу подлежащего', prompt: `<span class="cells big">${[...e.ko].map((c) => `<span class="cell">${esc(c)}</span>`).join('')}<span class="cell blank-cell">?</span></span><div class="q-ko md">… ${q}</div><div class="hint">${esc(e.ru)}</div>`,
        options: ['이', '가'].map((x) => ({ text: x, ok: x === ok, ko: true })), sayAfter: full,
        explain: `<div class="ex-line">${esc(e.ko)} кончается на ${H.hasBatchim(e.ko) ? 'согласную → <b>이</b>' : 'гласную → <b>가</b>'}</div><div class="ex-line"><span class="ko">${esc(full)}</span>${sayBtn(full, 'sm')}</div>${ruleBtn('subject')}` };
    },
    'neg-type'(it) {
      const e = it.entry, asked = pick(negPeers(e)), cop = (w) => w + H.copula(w), question = cop(asked.ko) + '?';
      const right = `${asked.ko}${H.subject(asked.ko)} 아니에요. ${cop(e.ko)}.`;
      return { kind: 'type', label: 'Напиши полный ответ «нет»', autoplay: question,
        prompt: `<div class="hint">Перед тобой: <b>${esc(shortRu(e.ru))}</b> <span class="ko">(${esc(e.ko)})</span></div><div class="q-ko md">${esc(question)}</div>${sayBtn(question)}<div class="hint">Два предложения: это не … Это …</div>`,
        answer: '아니요, ' + right, accept: [right], sayAfter: '아니요, ' + right,
        explain: `<div class="ex-line"><span class="ko">아니요, ${esc(right)}</span>${sayBtn('아니요, ' + right, 'sm')}</div><div class="ex-ru">Нет, это не ${esc(shortRu(asked.ru))}. Это ${esc(shortRu(e.ru))}.</div><div class="row">${ruleBtn('neg')}${ruleBtn('copula')}</div>` };
    },
    join(it) {
      const e = it.entry, { subj, ru } = joinPair(e), a = H.subject(subj), b = H.copula(e.ko);
      const badA = a === '이' ? '가' : '이', badB = b === '이에요' ? '예요' : '이에요', full = `${subj}${a} ${e.ko}${b}.`;
      return { kind: 'choice', label: 'Соедини через 이/가', prompt: `<div class="pair-words"><span>${esc(subj)}</span><span>${esc(e.ko)}</span></div><div class="hint">${esc(ru)}</div>`,
        options: shuffle([[a, b], [badA, b], [a, badB], [badA, badB]].map(([x, y]) => ({ text: `${subj}${x} ${e.ko}${y}`, ok: x === a && y === b, ko: true }))), sayAfter: full,
        explain: joinExplain(full, ru, subj, e.ko) };
    },
    'join-type'(it) {
      const e = it.entry, { subj, ru } = joinPair(e), full = `${subj}${H.subject(subj)} ${e.ko}${H.copula(e.ko)}.`;
      return { kind: 'type', label: 'Составь предложение с 이/가', prompt: `<div class="pair-words"><span>${esc(subj)}</span><span>${esc(e.ko)}</span></div><div class="hint">${esc(ru)}</div>`,
        answer: full, sayAfter: full, explain: joinExplain(full, ru, subj, e.ko) };
    },
    pron(it) {
      const e = it.entry, L = liaison(e);
      return { kind: 'choice', label: 'Как это читается?', prompt: `<div class="q-ko">${esc(L.form)}</div><div class="hint">${esc(shortRu(e.ru))}</div>`,
        options: shuffle([L.right, ...shuffle(L.wrong).slice(0, 3)]).map((x) => ({ text: `[${x}]`, ok: x === L.right, ko: true })), sayAfter: L.form,
        explain: `<div class="ex-line"><span class="ko">${esc(L.form)} → [${esc(L.right)}]</span>${sayBtn(L.form, 'sm')}</div><div class="ex-ru"><b class="ko">${L.jong}</b> из <span class="ko">${L.syl}</span> переходит в следующий слог: он начинается с немой ㅇ</div>${ruleBtn('liaison')}` };
    },
    counter(it) {
      const C = Story.COUNTERS[it.c], n = C.gen(), right = Story.counted(n, it.c);
      return { kind: 'choice', label: 'Как сказать по-корейски?', prompt: `<div class="q-ru">${esc(C.ru(n))}</div>`,
        options: shuffle([right, ...Story.countedWrong(n, it.c)]).map((x) => ({ text: x, ok: x === right, ko: true })), sayAfter: right, explain: cntExplain(it.c, n) };
    },
    'counter-type'(it) {
      const C = Story.COUNTERS[it.c], n = C.gen(), right = Story.counted(n, it.c);
      return { kind: 'type', label: 'Напиши по-корейски, число словами', prompt: `<div class="q-ru">${esc(C.ru(n))}</div>`,
        answer: right, accept: it.c === '세' ? [Story.salAge(n)] : it.c === '원' && n >= 10000 && n < 20000 ? ['일' + right] : [], sayAfter: right, explain: cntExplain(it.c, n) };
    },
    'phone-listen'(it) {
      const say = Story.phoneKo(it.phone).replace(/ /g, ', ');
      return { kind: 'type', digits: true, label: 'Запиши номер цифрами', autoplay: say, prompt: listenBtns(say, 'Нажми, чтобы послушать ещё раз'), answer: it.phone, explain: phoneExplain(it.phone) };
    },
    'phone-read'(it) {
      return { kind: 'type', digits: true, label: 'Запиши номер цифрами', prompt: `<div class="q-ko md">${Story.phoneKo(it.phone)}</div>`, answer: it.phone, explain: phoneExplain(it.phone) };
    },
    'phone-write'(it) {
      const [ko, ...accept] = Story.phoneAlt(it.phone);
      return { kind: 'type', label: 'Напиши номер хангылем', prompt: `<div class="q-num phone">${it.phone}</div><div class="hint">По одной цифре, ноль — 공</div>`, answer: ko, accept, sayAfter: ko.replace(/ /g, ', '), explain: phoneExplain(it.phone) };
    },
    // Одно предложение из рассказа о человеке: весь русский текст на экране, уже написанное — по-корейски
    story(it) {
      const l = it.lines[it.i];
      return { kind: 'type', label: 'Переведи рассказ на корейский',
        prompt: `<div class="story">${it.lines.map((x, k) => `<p class="${k < it.i ? 'past' : k === it.i ? 'cur' : 'next-l'}">${k < it.i ? `<span class="ko">${esc(x.ko)}</span>` : esc(x.ru).replace(/[\d-]{6,}/, '<span class="nobr">$&</span>')}</p>`).join('')}</div>
          <details class="show-text"><summary>Слова</summary>${l.words.map(([ko, ru]) => `<div><span class="ko">${esc(ko)}</span> — ${esc(ru)}</div>`).join('')}</details>`,
        answer: l.ko, accept: l.accept, sayAfter: l.ko,
        explain: `<div class="ex-line"><span class="ko">${esc(l.ko)}</span>${sayBtn(l.ko, 'sm')}</div><div class="ex-ru">${esc(l.ru)}</div><div class="row">${ruleBtn('about')}${['age', 'home', 'room', 'phone'].includes(l.id) ? ruleBtn('counters') : ''}</div>` };
    },
    'num-digits'(it) {
      const S = Numbers.SYSTEMS[it.sys];
      return { kind: 'type', digits: true, label: 'Запиши число цифрами', autoplay: S.read(it.n), prompt: listenBtns(S.read(it.n), S.title), answer: String(it.n), explain: numExplain(it) };
    },
    // «Книга на столе.» → 책이 책상 위에 있어요. Обманки: другое место, чужая частица, 있어요 вместо 없어요
    loc(it) {
      const S = locScene(it.pos), same = LOC[it.pos].same;
      const others = shuffle(Object.keys(LOC).filter((p) => p !== it.pos)).map((p) => S.say(p));
      const badSb = H.subject(S.thing) === '이' ? '가' : '이';
      const opts = uniqBy([S.right, S.say(it.pos, undefined, badSb), S.no ? S.say(it.pos, '있어요') : others.pop(), ...others], (x) => x).slice(0, 4);
      return { kind: 'choice', label: 'Как сказать по-корейски?', prompt: `<div class="q-ru">${esc(S.ru)}</div>`,
        options: shuffle(opts).map((x) => ({ text: x, ok: x === S.right, ko: true })), sayAfter: S.right, explain: locExplain(S, it.pos, same) };
    },
    'loc-type'(it) {
      const S = locScene(it.pos), same = LOC[it.pos].same, verb = S.no ? '없어요' : '있어요';
      // тоже верно в любом сочетании: 은/는 вместо 이/가, 밑 вместо 아래, место в начале (책상 위에 책이 있어요), 가방에 без 안
      const places = [it.pos, ...(same ? [same] : [])].map((p) => `${S.spot} ${p}에`).concat(it.pos === '안' ? [`${S.spot}에`] : []);
      const subs = [H.subject(S.thing), H.topic(S.thing)].map((x) => S.thing + x);
      const accept = places.flatMap((pl) => subs.flatMap((sb) => [`${sb} ${pl} ${verb}.`, `${pl} ${sb} ${verb}.`])).filter((x) => x !== S.right);
      return { kind: 'type', label: 'Напиши по-корейски', prompt: `<div class="q-ru">${esc(S.ru)}</div>`, answer: S.right, accept, sayAfter: S.right, explain: locExplain(S, it.pos, same) };
    },
    // Чья это вещь: 이 책 / 그 책 / 저 책 — по тому, где она
    dem(it) {
      const thing = pick(Object.keys(THINGS)), [nom, , whose] = THINGS[thing];
      const ask = (d) => `${d} ${thing}${H.topic(thing)} 누구 ${thing}${H.copula(thing)}?`, right = ask(it.d);
      return { kind: 'choice', label: 'Спроси, чья это вещь', prompt: `<div class="q-ru">${cap(whose)} это ${esc(nom)}?</div><div class="hint">${esc(cap(nom))} — ${DEM[it.d]}</div>`,
        options: Object.keys(DEM).map((d) => ({ text: ask(d), ok: d === it.d, ko: true })), sayAfter: right,
        explain: `<div class="ex-line"><span class="ko">${esc(right)}</span>${sayBtn(right, 'sm')}</div><div class="ex-ru">${Object.entries(DEM).map(([d, w]) => `<b class="ko">${d}</b> — ${w}`).join(', ')}. <span class="ko">누구 ${esc(thing)}</span> — ${whose} ${esc(nom)}</div>${ruleBtn('this')}` };
    },
    neg(it) {
      // «Перед тобой стул. 책상이에요?» — 아니요, 책상이 아니에요. 의자예요.
      const e = it.entry, asked = pick(negPeers(e));
      const cop = (w) => w + H.copula(w), badCop = (w) => w + (H.copula(w) === '이에요' ? '예요' : '이에요');
      const not = (w, bad) => `${w}${bad ? (H.subject(w) === '이' ? '가' : '이') : H.subject(w)} 아니에요`;
      const right = `아니요, ${not(asked.ko)}. ${cop(e.ko)}.`;
      const opts = uniqBy([right, `아니요, ${not(asked.ko, true)}. ${cop(e.ko)}.`, `아니요, ${not(asked.ko)}. ${badCop(e.ko)}.`, `아니요, ${not(e.ko)}. ${cop(asked.ko)}.`], (x) => x);
      const question = cop(asked.ko) + '?';
      return { kind: 'choice', label: 'Ответь «нет» полным ответом', autoplay: question,
        prompt: `${UI.pic(e.ko, 'md')}<div class="hint">Перед тобой: <b>${esc(shortRu(e.ru))}</b></div><div class="q-ko md">${esc(question)}</div>${sayBtn(question)}`,
        options: shuffle(opts).map((x) => ({ text: x, ok: x === right, ko: true })), sayAfter: right,
        explain: `<div class="ex-line">Это не ${esc(shortRu(asked.ru))}, а ${esc(shortRu(e.ru))} → <span class="ko">${esc(right)}</span>${sayBtn(right, 'sm')}</div>
          <div class="ex-ru"><span class="ko">${esc(asked.ko)}</span> кончается на ${H.hasBatchim(asked.ko) ? 'согласную → 이 아니에요' : 'гласную → 가 아니에요'}</div><div class="row">${ruleBtn('neg')}${ruleBtn('copula')}</div>` };
    },
    sentence(it) {
      const { p, jb } = it; const a = H.topic(p.ko), b = H.copula(jb.ko);
      const full = `${p.ko}${a} ${jb.ko}${b}.`;
      const combos = [['은', '이에요'], ['은', '예요'], ['는', '이에요'], ['는', '예요']];
      return { kind: 'choice', label: 'Заполни пропуски', prompt: `<div class="q-ko md">${esc(p.ko)}<span class="blank">__</span> ${esc(jb.ko)}<span class="blank">__</span>.</div><div class="hint">${esc(p.ru)} — ${esc(jb.ru)}</div>`,
        options: combos.map(([x, y]) => ({ text: `${x} … ${y}`, ok: x === a && y === b, ko: true })), sayAfter: full,
        explain: `<div class="ex-line"><span class="ko">${esc(full)}</span>${sayBtn(full, 'sm')}</div><div class="row">${ruleBtn('topic')}${ruleBtn('copula')}</div>` };
    },
    cloze(it) {
      const l = it.line, e = it.entry; const tokens = l.ko.split(/\s+/);
      const shown = tokens.map((t, i) => i === it.ti ? `<span class="slot">＿＿＿</span>${esc(t.slice(e.ko.length))}` : esc(t)).join(' ');
      const rest = tokens[it.ti].replace(/[.,!?]/g, '').slice(e.ko.length);
      // по видимой частице не отсеять варианты; 학생 к 대학생 тоже подошло бы по смыслу
      const fits = (x) => (!rest || H.hasBatchim(x.ko) === H.hasBatchim(e.ko)) && !x.ko.includes(e.ko) && !e.ko.includes(x.ko);
      const ds = fillDistractors(e, sameKind(e).filter((x) => x.c === e.c && fits(x)), lenNear(e).filter(fits), 3, (x) => x.ko);
      return { kind: 'choice', label: 'Вставь пропущенное слово', prompt: `<div class="q-ko md">${shown}</div><div class="hint">${esc(l.ru)}</div>`,
        options: shuffle([e, ...ds]).map((x) => ({ text: x.ko, ok: x === e, ko: true })), sayAfter: l.ko,
        explain: `<div class="ex-line"><span class="ko">${esc(l.ko)}</span>${sayBtn(l.ko, 'sm')}</div><div class="ex-ru"><span class="ko">${esc(e.ko)}</span> — ${esc(e.ru)}</div>` };
    },
    shadow(it) {
      const l = it.line;
      return { kind: 'speak', label: 'Послушай и повтори', autoplay: l.ko, fuzzy: true, answer: l.ko,
        prompt: `<div class="q-ko md">${esc(l.ko)}</div><div class="hint">${esc(l.ru)}</div><div class="row">${sayBtn(l.ko)}<button type="button" class="link slow-say" data-say="${esc(l.ko)}" data-slow="1">Медленнее</button></div>`,
        explain: `<div class="ex-line"><span class="ko">${esc(l.ko)}</span>${sayBtn(l.ko, 'sm')}</div><div class="ex-ru">${esc(l.ru)}</div>` };
    },
    'num-read'(it) {
      const S = Numbers.SYSTEMS[it.sys]; const ds = shuffle(Numbers.near(it.n, it.sys)).slice(0, 3);
      return { kind: 'choice', label: `Как прочитать (${S.title})?`, prompt: `<div class="q-num">${it.n}</div><div class="hint">${S.use}</div>`,
        options: shuffle([it.n, ...ds]).map((x) => ({ text: S.read(x), ok: x === it.n, ko: true })), sayAfter: S.read(it.n), explain: numExplain(it) };
    },
    'num-value'(it) {
      const S = Numbers.SYSTEMS[it.sys]; const ds = shuffle(Numbers.near(it.n, it.sys)).slice(0, 3);
      return { kind: 'choice', label: 'Какое это число?', prompt: `<div class="q-ko md">${S.read(it.n)}</div><div class="hint">${S.title}</div>`,
        options: shuffle([it.n, ...ds]).map((x) => ({ text: String(x), ok: x === it.n })), sayAfter: S.read(it.n), explain: numExplain(it) };
    },
    'num-type'(it) {
      const r = Numbers.sino(it.n);
      return { kind: 'type', label: 'Напиши число по-корейски', prompt: `<div class="q-num">${Numbers.fmt(it.n)}</div><div class="hint">китайско-корейские, пробелы не важны</div>`,
        answer: r, accept: Numbers.sinoAlt(it.n), sayAfter: r, explain: numExplain(it) };
    },
    'num-listen'(it) {
      const S = Numbers.SYSTEMS[it.sys]; const ds = shuffle(Numbers.near(it.n, it.sys)).slice(0, 3);
      return { kind: 'choice', label: 'Какое число прозвучало?', autoplay: S.read(it.n),
        prompt: listenBtns(S.read(it.n), S.title),
        options: shuffle([it.n, ...ds]).map((x) => ({ text: String(x), ok: x === it.n })), explain: numExplain(it) };
    },
    write(it) {
      const t = it.target; const trace = Math.random() < 0.5;
      let task;
      if (it.jamo) { const i = H.jamoInfo(t); task = `<div class="q-ru">${esc(i.rr)} · ${esc(i.ru)}</div>${H.NAMES[t] ? `<div class="hint">буква <span class="ko">${H.NAMES[t]}</span></div>` : ''}`; }
      else task = `<div class="q-ru">${esc(it.entry.ru)}</div>${Store.settings().romanize ? `<div class="hint">${esc(H.romanize(t))}</div>` : ''}`;
      return { kind: 'write', label: trace ? 'Обведи по образцу' : 'Напиши по памяти', prompt: task, target: t, trace, sayAfter: it.jamo ? (H.NAMES[t] || H.compose('ㅇ', t)) : t,
        explain: `<div class="ex-line"><span class="ko serif">${esc(t)}</span>${it.entry ? ` — ${esc(it.entry.ru)}` : ''}</div>` };
    },
    speak(it) {
      const e = it.entry;
      return { kind: 'speak', label: 'Скажи вслух', prompt: `${UI.cells(e.ko, 'big')}<div class="hint">${esc(e.ru)}${Store.settings().romanize ? ' · ' + esc(H.romanize(e.ko)) : ''}</div>${sayBtn(e.ko)}`,
        answer: e.ko, explain: entryExplain(e) };
    },
    read(it) {
      const d = it.dlg, q = it.rq, at = d.lines[q.at];
      const r = readPrompt(d);
      return { kind: 'choice', label: r.listen ? 'Послушай и ответь' : 'Прочитай и ответь', autoplay: r.listen ? r.text : undefined,
        prompt: `${r.html}<div class="q-ru sm">${esc(q.q)}</div>`,
        options: shuffle([q.a, ...q.wrong]).map((x) => ({ text: x, ok: x === q.a })),
        explain: at ? `<div class="ex-line"><span class="ko">${esc(at.ko)}</span>${sayBtn(at.ko, 'sm')}</div><div class="ex-ru">${esc(at.ru)}</div>` : '' };
    },
    tf(it) {
      const d = it.dlg, f = it.fact, at = d.lines[f.at];
      const r = readPrompt(d);
      return { kind: 'choice', label: r.listen ? 'Послушай: верно или нет?' : 'Прочитай: верно или нет?', autoplay: r.listen ? r.text : undefined,
        prompt: `${r.html}<div class="hint">Верно ли по тексту:</div><div class="q-ko md">${esc(f.ko)}</div>${sayBtn(f.ko)}`,
        options: [{ text: 'Верно', ok: f.ok }, { text: 'Неверно', ok: !f.ok }],
        explain: `<div class="ex-ru">«${esc(f.ru)}» — ${f.ok ? 'верно' : 'неверно'}</div>${at ? `<div class="ex-line"><span class="ko">${esc(at.ko)}</span>${sayBtn(at.ko, 'sm')}</div><div class="ex-ru">${esc(at.ru)}</div>` : ''}` };
    },
    'dialog-line'(it) {
      const d = it.dlg, line = d.lines[it.i];
      const prev = d.lines.slice(Math.max(0, it.i - 3), it.i);
      // обманки только из уроков до этого диалога: реплики будущих уроков ученик ещё не видел
      const upTo = DB.allNums().filter((n) => n > 0 && n <= d.lesson);
      const pool = uniqBy([...DB.dialogues(upTo).flatMap((x) => x.lines), ...DB.entriesFor(upTo).filter((e) => e.kind === 'phrase')], (x) => bare(x.ko))
        .filter((x) => bare(x.ko) !== bare(line.ko));
      const near = pool.filter((x) => Math.abs(x.ko.length - line.ko.length) <= 8);
      const ds = shuffle(near.length >= 3 ? near : pool).slice(0, 3);
      return { kind: 'choice', label: `${d.title}`, autoplay: prev[prev.length - 1]?.ko,
        prompt: `<div class="chat">${prev.map((l) => `<div class="msg"><span class="who">${esc(l.who || '')}</span><span class="ko">${esc(l.ko)}</span>${sayBtn(l.ko, 'sm')}</div>`).join('')}
          <div class="msg me"><span class="who">${esc(line.who || '')}</span><span class="dots-typing">…</span></div></div>
          <div class="hint">Что ответит ${esc(line.who || 'собеседник')}? По смыслу: «${esc(line.ru)}»</div>`,
        options: shuffle([line, ...ds]).map((x) => ({ text: bare(x.ko), ok: x === line, ko: true })), sayAfter: line.ko,
        explain: `<div class="ex-line"><span class="ko">${esc(line.ko)}</span>${sayBtn(line.ko, 'sm')}</div><div class="ex-ru">${esc(line.ru)}</div>` };
    },
    translate(it) {
      const l = it.line, toks = it.toks;
      const extra = [...new Set(toks.filter((t, i) => isPart(toks, i)).map((t) => PAIR[t]))].filter((x) => !toks.includes(x));
      const tokens = [...toks, ...extra];
      const order = shuffle(tokens.map((t, i) => i));
      const why = toks.map((t, i) => isPart(toks, i) && i ? `<div class="ex-ru"><span class="ko">${esc(toks[i - 1])}</span> кончается на ${H.hasBatchim(toks[i - 1]) ? 'согласную' : 'гласную'} → <b class="ko">${esc(t)}</b></div>` : '').join('');
      const rules = [toks.some((t) => t === '은' || t === '는') && '<button type="button" class="link" data-rule="topic">Правило 은/는 →</button>', toks.some((t) => t === '이에요' || t === '예요') && '<button type="button" class="link" data-rule="copula">Правило 이에요/예요 →</button>', toks.subj?.length && ruleBtn('subject')].filter(Boolean).join('');
      return { kind: 'build', label: 'Составь предложение', prompt: `<div class="q-ru">${esc(l.ru)}</div><div class="hint">Частицы отдельно.${extra.length ? " Лишние плашки останутся внизу." : ""}</div>`,
        tokens, need: toks.length, answerToks: toks, order, answer: l.ko, sayAfter: l.ko,
        explain: `<div class="ex-line"><span class="ko">${esc(l.ko)}</span>${sayBtn(l.ko, 'sm')}</div>${why}<div class="row">${rules}</div>` };
    },
    'translate-type'(it) {
      const l = it.line;
      return { kind: 'type', label: 'Напиши по-корейски целым предложением', prompt: `<div class="q-ru">${esc(l.ru)}</div><div class="hint">С частицами. Пробелы и знаки препинания не важны.</div>`,
        answer: l.ko.replace(/[.?!…]+$/, ''), sayAfter: l.ko, explain: `<div class="ex-line"><span class="ko">${esc(l.ko)}</span>${sayBtn(l.ko, 'sm')}</div><div class="ex-ru">${esc(l.ru)}</div>` };
    },
    build(it) {
      const l = it.line; const tokens = l.ko.trim().split(/\s+/).map((t) => t.replace(/[.,!?…]/g, '')).filter(Boolean);
      let order = shuffle(tokens.map((t, i) => i));
      if (tokens.length > 1 && order.every((x, i) => x === i)) order = order.reverse();
      return { kind: 'build', label: 'Собери фразу', prompt: `<div class="q-ru">${esc(l.ru)}</div>`, tokens, order, answer: l.ko, sayAfter: l.ko,
        explain: `<div class="ex-line"><span class="ko">${esc(l.ko)}</span>${sayBtn(l.ko, 'sm')}</div><div class="ex-ru">${esc(l.ru)}</div>` };
    },
  };

  const norm = (s) => s.replace(/[\s.,!?·…'"-]/g, '');
  const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return n + ' ' + (m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 10 || h >= 20) ? b : c); };
  // похожесть строк 0..1 (по расстоянию Левенштейна)
  function similar(a, b) {
    const m = [...a], n = [...b]; let prev = Array.from({ length: n.length + 1 }, (_, j) => j);
    for (let i = 1; i <= m.length; i++) {
      const cur = [i];
      for (let j = 1; j <= n.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (m[i - 1] === n[j - 1] ? 0 : 1));
      prev = cur;
    }
    return 1 - prev[n.length] / Math.max(1, m.length, n.length);
  }

  // Слоги ответа и образца рядом: пропущенный или лишний слог сдвигает остальные, поэтому сначала выравниваем
  // (по расстоянию Левенштейна), иначе после одной пропущенной буквы красным было бы всё до конца.
  function align(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    const out = [];
    for (let i = a.length, j = b.length; i || j;) {
      if (i && j && d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) out.unshift([a[--i], b[--j]]);
      else if (j && d[i][j] === d[i][j - 1] + 1) out.unshift([undefined, b[--j]]);
      else out.unshift([a[--i], undefined]);
    }
    return out;
  }
  // Где ошибся — красным, чего не хватает — пустой клеткой
  function diffHtml(typed, answer, mineLabel = 'ты написал') {
    const pairs = align([...norm(typed)], [...norm(answer)]);
    const cell = (x, same) => (x === undefined ? '<span class="cell miss">·</span>' : `<span class="cell ${same ? '' : 'bad'}">${esc(x)}</span>`);
    // предложение в строку не помещается: столбики «написал / правильно» переносятся целиком
    if (pairs.length > 8) return `<div class="diff long"><div class="muted xs">сверху — ${mineLabel}, снизу — правильно</div><div class="diff-cols">${pairs.map(([x, y]) => `<span class="diff-col">${cell(x, x === y)}${cell(y, x === y)}</span>`).join('')}</div></div>`;
    return `<div class="diff"><div class="diff-row"><span>${mineLabel}</span><span class="cells">${pairs.map(([x, y]) => cell(x, x === y)).join('')}</span></div><div class="diff-row"><span>правильно</span><span class="cells">${pairs.map(([x, y]) => cell(y, x === y)).join('')}</span></div></div>`;
  }

  // ---------- экран тренировки ----------
  function start(root, mode, nums, filter = {}) {
    const filtered = !!(filter.c || filter.q || filter.intro || filter.hard);
    // выборка из словаря (тема и поиск) или только свой рассказ о себе
    const mine = new Set(introLines().flatMap(splitLine).concat(introLines()).map((l) => l.ko));
    const pool = !filtered ? buildPool(mode, nums)
      : filter.intro ? buildPool(mode, nums).filter((it) => it.line && mine.has(it.line.ko))
      : buildPool(mode, nums).filter((it) => it.entry && DB.matches(it.entry, filter));
    const again = `#/practice/${mode}?l=${nums.join(',')}${filter.c ? '&c=' + encodeURIComponent(filter.c) : ''}${filter.q ? '&q=' + encodeURIComponent(filter.q) : ''}${filter.intro ? '&s=intro' : ''}${filter.hard ? '&h=1' : ''}`;
    if (!pool.length) {
      const why = mode === 'mistakes' ? 'Ошибок пока нет — сначала потренируйся в других режимах.'
        : filter.intro ? 'Сначала напиши, как тебя зовут, на странице «Расскажи о себе».'
        : filter.hard ? 'Трудных слов нет: трудным считается слово, в котором ошибся хотя бы 3 раза.'
        : mode === 'speak' && !micSupported() ? 'Этот браузер не умеет распознавать речь. Попробуй Chrome на компьютере или Android.'
        : mode === 'story' ? 'Рассказ о человеке открывается с урока 8: там возраст, этаж и номер телефона.'
        : MODES[mode].tts && !TTS.available() ? 'Для аудирования нужен корейский голос. Как его включить — в «Настройках».'
        : 'Для этого режима пока нет материала в выбранных уроках.';
      root.innerHTML = `<section class="empty">${why}<br><a class="btn" href="#/practice">Назад</a></section>`;
      return;
    }
    if (mode === 'match') return startMatch(root, nums, pool);
    const isTest = mode === 'test', isTimed = mode === 'timed';
    const TIME = 5 * 60 * 1000; const t0 = Date.now(); let timeUp = false, timer = null;
    // каждое новое слово сначала показывается карточкой, поэтому их не больше половины тренировки;
    // в «5 минутах» карточек нет — новые слова туда идут, только если больше нечего
    const left = Math.max(0, Store.settings().newPerDay - Store.newToday());
    const newLeft = isTest || filtered ? Infinity : isTimed ? 0 : Math.min(left, Math.ceil(Store.settings().sessionLen / 2));
    const queue = mode === 'dialog' ? dialogQueue(nums) : mode === 'story' ? Story.queue(nums) : choose(pool, isTest ? TEST_LEN : isTimed ? 80 : filtered ? Math.min(pool.length, FILTER_LEN) : Store.settings().sessionLen, isTimed ? 'mix' : mode, newLeft);
    const introduced = new Set();
    const introOk = !['cards', 'test', 'mistakes', 'timed'].includes(mode);
    const retried = new Set(), stored = new Set();
    const qid = (it) => it.uid || it.key; // у чисел один ключ хранилища на диапазон, но вопросы в сессии разные
    const results = [];
    const marks = [];
    let idx = 0, q = null, answered = false;
    // alive: сессия ещё на экране; stepping: переход к следующему вопросу уже запущен (защита от двойного нажатия)
    let alive = true, stepping = false, activeRec = null;
    const later = (fn, ms) => setTimeout(() => { if (alive) fn(); }, ms);
    // tok — номер вопроса, к которому относится кнопка: клик по устаревшей кнопке ничего не делает
    function step(fn, tok) {
      if (stepping || !alive || (tok !== undefined && tok !== idx)) return;
      stepping = true;
      TTS.stop(); // текст или реплика прошлого задания не должны звучать поверх следующего
      if (fn) fn();
      idx++; next();
    }
    document.body.classList.add('in-session');

    root.innerHTML = `
      <section class="session">
        <header class="s-top">
          <button class="icon-btn quit" type="button" aria-label="Выйти">${icon('close')}</button>
          ${isTimed ? '<div class="tbar"><i></i></div>' : '<div class="segs"></div>'}
          <span class="s-count"></span>
        </header>
        <div class="s-body"></div>
        <footer class="s-foot" aria-live="polite"></footer>
      </section>`;
    const $body = root.querySelector('.s-body'), $foot = root.querySelector('.s-foot');
    const quit = async () => {
      if (results.length && idx < queue.length && !(await UI.ask('Выйти из тренировки? Уже данные ответы сохранены.', 'Выйти'))) return;
      if (alive) location.hash = '#/practice';
    };
    root.querySelector('.quit').addEventListener('click', quit);

    function progress() {
      if (isTimed) return;
      root.querySelector('.segs').innerHTML = queue.map((_, i) => `<i class="${i < idx ? (marks[i] === 'intro' ? 'intro' : marks[i] ? 'ok' : 'bad') : i === idx ? 'cur' : ''}"></i>`).join('');
      root.querySelector('.s-count').textContent = `${Math.min(idx + 1, queue.length)} / ${queue.length}`;
    }
    if (isTimed) {
      const tick = () => {
        const left = Math.max(0, TIME - (Date.now() - t0));
        root.querySelector('.tbar i').style.width = (left / TIME) * 100 + '%';
        root.querySelector('.s-count').textContent = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`;
        if (!left) { timeUp = true; clearInterval(timer); root.querySelector('.s-count').textContent = 'время!'; }
      };
      tick(); timer = setInterval(tick, 500);
    }

    // Знакомство с новым словом: показать карточку, а проверить чуть позже
    function renderIntro(it) {
      const e = it.entry;
      // пример из уроков, где слово уже встретилось (свои слова — из любых)
      const upTo = Math.min(...e.lessons.filter((n) => n > 0)); // урок, где слово появилось впервые (у своих слов — Infinity)
      const ex = sentenceLines(DB.allNums().filter((n) => n > 0 && n <= upTo)).find((l) => l.ko !== e.ko && DB.inSentence(e.ko, l.ko));
      $body.innerHTML = `<div class="q-label">Новое слово</div><div class="q-prompt intro">${UI.pic(e.ko, 'lg')}${UI.cells(e.ko, 'big')}${sayBtn(e.ko)}
        ${UI.rr(e.ko)}<div class="q-ru">${esc(e.ru)}</div>${UI.note(e.ko)}
        ${ex ? `<div class="intro-ex"><span class="ko">${esc(ex.ko)}</span><span class="muted sm">${esc(ex.ru)}</span></div>` : ''}</div>`;
      $foot.innerHTML = '<button class="btn wide next">Запомнил</button>';
      later(() => TTS.speak(e.ko), 250);
      answered = true; q = { kind: 'intro', item: it };
      const tok = idx; $foot.querySelector('.next').addEventListener('click', () => step(() => { marks[idx] = 'intro'; }, tok));
    }

    // Правило перед первой встречей с темой (сейчас — числа): показывается один раз, пока по теме нет прогресса
    let ruleShown = false;
    function renderRule(g) {
      ruleShown = true;
      $body.innerHTML = `<div class="q-label">Как это устроено</div><div class="q-prompt rule-intro grammar"><h3 class="serif">${esc(g.title)}</h3>
        ${g.body.map((p) => `<p>${p}</p>`).join('')}
        <div class="examples">${g.examples.map((x) => `<div class="exm"><div><span class="ko">${esc(x.ko)}</span><div class="muted sm">${esc(x.ru)}</div></div>${sayBtn(x.ko, 'sm')}</div>`).join('')}</div></div>`;
      $foot.className = 's-foot'; $foot.innerHTML = '<button class="btn wide next">Понятно, начнём</button>';
      answered = true; q = { kind: 'intro' };
      $foot.querySelector('.next').addEventListener('click', () => { if (alive) next(); });
    }
    const numFresh = () => !['s', 'n'].some((s) => ['small', 'mid', 'big'].some((b) => Store.get(`num:${s}:${b}`)));

    // Перелистывание: текущая страница уходит влево, новая въезжает справа
    let turning = false;
    function next() {
      if (turning) return;
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!$body.firstChild || reduce) return show();
      turning = true;
      $body.classList.add('leave'); $foot.classList.add('leave');
      later(() => {
        turning = false; $body.classList.remove('leave'); $foot.classList.remove('leave');
        show();
        $body.classList.remove('enter'); void $body.offsetWidth; $body.classList.add('enter');
      }, 140);
    }
    function show() {
      stepping = false;
      if (idx >= queue.length || timeUp) return finish();
      const it = queue[idx];
      if (!ruleShown && it.group === 'numbers' && introOk && numFresh()) { progress(); return renderRule(Numbers.RULE); }
      if (introOk && it.entry && it.group === 'words' && !Store.get(it.key) && !introduced.has(it.key)) {
        introduced.add(it.key);
        queue.splice(Math.min(queue.length, idx + 3), 0, it); // проверим через пару вопросов
        progress(); $foot.className = 's-foot'; return renderIntro(it);
      }
      q = GEN[pickType(it)](it); q.item = it; answered = false;
      progress();
      $foot.className = 's-foot'; $foot.innerHTML = '';
      if (q.kind === 'choice') renderChoice();
      else if (q.kind === 'type') renderType();
      else if (q.kind === 'build') renderBuild();
      else if (q.kind === 'card') renderCard();
      else if (q.kind === 'write') renderWrite();
      else if (q.kind === 'speak') renderSpeak();
      if (q.autoplay) later(() => TTS.speak(q.autoplay), 250);
    }

    function head() { return `<div class="q-label">${esc(q.label)}</div><div class="q-prompt">${q.prompt}</div>`; }

    function renderChoice() {
      $body.innerHTML = head() + `<div class="opts ${q.options.length <= 2 ? 'two' : ''}">${q.options.map((o, i) =>
        `<button class="opt ${o.ko ? 'ko' : ''}" data-i="${i}"><kbd>${i + 1}</kbd><span>${esc(o.text)}</span></button>`).join('')}</div>`;
      $body.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => choose_(+b.dataset.i)));
    }
    function choose_(i) {
      if (answered) return;
      const btns = $body.querySelectorAll('.opt');
      const ok = q.options[i].ok; q.given = q.options[i].text;
      btns.forEach((b, k) => { b.disabled = true; if (q.options[k].ok) b.classList.add('right'); });
      if (!ok) btns[i].classList.add('wrong');
      done(ok);
    }

    function renderType() {
      const num = !!q.digits, kbOn = Store.settings().keyboard && !num; // ответ цифрами — обычной цифровой клавиатурой
      const long = [...norm(q.answer)].length > 9;
      $body.innerHTML = head() + `<form class="type-form"><input class="type-in ${long ? 'long' : ''}" ${num ? 'inputmode="numeric" placeholder="123…"' : `lang="ko" placeholder="한글로…" ${kbOn ? 'inputmode="none"' : ''}`} autocomplete="off" autocapitalize="off" spellcheck="false">${kbOn ? '' : '<button class="btn">Проверить</button>'}</form>
        <div class="hint type-note">${num ? '' : `<button type="button" class="link show-hint">Подсказка: первый слог</button>${matchMedia('(pointer: fine)').matches ? ' · можно печатать с клавиатуры: gkrtod → 학생' : ''}`}</div>`;
      const f = $body.querySelector('form'), inp = $body.querySelector('input');
      if (!num) Keyboard.attach($body, inp, () => f.requestSubmit(), kbOn);
      setTimeout(() => inp.focus({ preventScroll: true }), 50);
      $body.querySelector('.show-hint')?.addEventListener('click', (e) => { e.target.textContent = 'Начинается с: ' + [...q.answer][0]; });
      f.addEventListener('submit', (e) => {
        e.preventDefault(); if (answered) return;
        const v = inp.value.trim(); if (!v) return;
        // не тот вид записи — не ошибка: просим переписать (в своём слове цифра может быть и в ответе: 5층)
        if (num ? !/\d/.test(v) : /\d/.test(v) && !/\d/.test(q.answer)) { $body.querySelector('.type-note').textContent = num ? 'Здесь нужны цифры: 010…' : 'Число напиши словами, хангылем.'; return; }
        q.given = v;
        const same = num ? (a) => a.replace(/\D/g, '') === v.replace(/\D/g, '') : (a) => norm(a) === norm(v);
        // другой верный вариант: слово с тем же переводом или звучащее так же (в диктанте)
        const alt = (q.accept || []).find(same);
        const ok = same(q.answer) || !!alt;
        inp.disabled = true; inp.classList.add(ok ? 'right' : 'wrong');
        $body.querySelector('.type-note')?.remove();
        if (alt && !same(q.answer)) q.explain = `<div class="ex-ru">Засчитано: <span class="ko">${esc(alt)}</span> тоже подходит, здесь имелось в виду</div>` + q.explain;
        // ошибку показываем относительно ближайшего из верных вариантов: в предложении их бывает много
        if (!ok) q.explain = diffHtml(v, [q.answer, ...(q.accept || [])].map((a) => [a, similar(norm(a), norm(v))]).reduce((x, y) => (y[1] > x[1] ? y : x))[0]) + q.explain;
        done(ok);
      });
    }

    // Прописи: рисуем в клетках, потом сравниваем с образцом и оцениваем себя
    function renderWrite() {
      const tok = idx;
      const chars = [...q.target];
      $body.innerHTML = head() + `<div class="write-cells ${chars.length > 2 ? 'small' : ''}">${chars.map((c) => `<div class="wcell"><span class="wguide ${q.trace ? 'on' : ''}">${esc(c)}</span><canvas></canvas></div>`).join('')}</div>
        <div class="row write-tools"><button type="button" class="btn ghost sm clr">Стереть</button><button type="button" class="btn ghost sm tg">${q.trace ? 'Скрыть образец' : 'Подсказка'}</button></div>`;
      const cells = [...$body.querySelectorAll('.wcell')];
      cells.forEach((cell) => draw(cell.querySelector('canvas')));
      $body.querySelector('.clr').addEventListener('click', () => cells.forEach((c) => { const cv = c.querySelector('canvas'); cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); }));
      $body.querySelector('.tg').addEventListener('click', (e) => {
        const on = !$body.querySelector('.wguide').classList.contains('on');
        $body.querySelectorAll('.wguide').forEach((g) => g.classList.toggle('on', on)); e.target.textContent = on ? 'Скрыть образец' : 'Подсказка';
      });
      $foot.innerHTML = `<button class="btn wide check">Сравнить с образцом</button>`;
      $foot.querySelector('.check').addEventListener('click', () => {
        $body.querySelectorAll('.wguide').forEach((g) => { g.classList.add('reveal'); g.classList.remove('on'); });
        $body.querySelector('.write-tools').remove();
        if (q.sayAfter) TTS.speak(q.sayAfter);
        $foot.innerHTML = `<div class="hint center">Сравни свою букву с образцом (красный контур)</div><div class="grade"><button class="btn bad" data-g="0">Не похоже</button><button class="btn good" data-g="1">Похоже</button></div>`;
        $foot.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => step(() => { answered = true; record(b.dataset.g === '1'); }, tok)));
      });
    }
    function draw(cv) {
      const ctx = cv.getContext('2d'); const dpr = window.devicePixelRatio || 1;
      const size = () => { const r = cv.getBoundingClientRect(); cv.width = r.width * dpr; cv.height = r.height * dpr; ctx.scale(dpr, dpr);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, r.width / 22); ctx.strokeStyle = getComputedStyle(cv).color; };
      size();
      let last = null;
      const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); last = pos(e); ctx.beginPath(); ctx.arc(last[0], last[1], ctx.lineWidth / 2, 0, 7); ctx.fillStyle = ctx.strokeStyle; ctx.fill(); });
      cv.addEventListener('pointermove', (e) => { if (!last) return; const p = pos(e); ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(...p); ctx.stroke(); last = p; });
      const end = () => (last = null); cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    }

    // Произношение: распознавание речи ko-KR
    function renderSpeak() {
      $body.innerHTML = head() + `<div class="speak"><button class="mic" type="button" aria-label="Говорить">${icon('mic')}</button><div class="heard hint">Нажми и ${q.fuzzy ? 'повтори фразу' : 'скажи слово'}</div></div>`;
      const mic = $body.querySelector('.mic'), heard = $body.querySelector('.heard');
      let tries = 0, rec = null;
      $foot.innerHTML = `<button class="btn ghost wide skip">Не получается, пропустить</button>`;
      $foot.querySelector('.skip').addEventListener('click', () => { rec?.abort(); if (!answered) done(false); });
      mic.addEventListener('click', () => {
        if (answered) return;
        if (rec) { rec.stop(); return; }
        rec = activeRec = new SR(); rec.lang = 'ko-KR'; rec.maxAlternatives = 5; rec.interimResults = false;
        mic.classList.add('on'); heard.textContent = 'Слушаю…';
        rec.onresult = (ev) => {
          if (!alive) return;
          const alts = [...ev.results[0]].map((a) => a.transcript.trim());
          const target = norm(q.answer);
          // подстрока — только для целей от двух слогов: иначе 이 засчитывался бы в 아이 и 오이
          const ok = alts.some((a) => norm(a) === target || ([...target].length >= 2 && norm(a).includes(target)) || (q.fuzzy && similar(norm(a), target) >= 0.75));
          tries++;
          // из вариантов распознавания берём самый близкий к ответу и показываем, какие слоги не совпали
          const best = alts.slice().sort((a, b) => similar(norm(b), target) - similar(norm(a), target))[0] || '';
          const diff = !ok && best && [...target].length <= 14 ? diffHtml(best, q.answer, 'услышал') : '';
          heard.innerHTML = `Услышал: <span class="ko">${esc(best || '—')}</span>${diff}`;
          if (ok) { done(true); } else if (tries >= 3) { q.explain = diff + (q.explain || ''); done(false); } else { heard.innerHTML += `<div>Попробуй ещё раз (${3 - tries})</div>`; }
        };
        rec.onerror = (ev) => { heard.textContent = ev.error === 'not-allowed' ? 'Нет доступа к микрофону — разреши его в браузере' : ev.error === 'no-speech' ? 'Ничего не услышал, попробуй ещё' : 'Ошибка распознавания: ' + ev.error; };
        rec.onend = () => { mic.classList.remove('on'); rec = null; };
        rec.start();
      });
    }

    function renderBuild() {
      const picked = [];
      $body.innerHTML = head() + `<div class="build-line"></div><div class="build-bank"></div>`;
      const $line = $body.querySelector('.build-line'), $bank = $body.querySelector('.build-bank');
      function draw() {
        $line.innerHTML = picked.map((ti, k) => `<button class="tok ko" data-k="${k}">${esc(q.tokens[ti])}</button>`).join('') || '<span class="hint">Нажимай на слова снизу</span>';
        $bank.innerHTML = q.order.map((ti) => `<button class="tok ko ${picked.includes(ti) ? 'used' : ''}" data-t="${ti}" ${picked.includes(ti) ? 'disabled' : ''}>${esc(q.tokens[ti])}</button>`).join('');
        $line.querySelectorAll('.tok').forEach((b) => b.addEventListener('click', () => { if (answered) return; picked.splice(+b.dataset.k, 1); draw(); }));
        $bank.querySelectorAll('.tok').forEach((b) => b.addEventListener('click', () => {
          if (answered) return; picked.push(+b.dataset.t); draw();
          if (picked.length === (q.need || q.tokens.length)) {
            const ok = picked.map((t) => q.tokens[t]).join(' ') === (q.answerToks || q.tokens).join(' '); q.given = picked.map((t) => q.tokens[t]).join(' ');
            $line.classList.add(ok ? 'right' : 'wrong'); done(ok);
          }
        }));
      }
      draw();
    }

    // через сколько карточка вернётся при такой оценке (подписи на кнопках)
    function ivl(g) {
      if (Store.get(q.item.key) && !Store.isDue(q.item.key)) return 'срок прежний';
      const b = Math.max(0, Store.box(q.item.key));
      const box = g === 1 ? Math.max(1, b) : Math.min(Store.MAX_BOX, b + (g === 3 ? 2 : 1));
      const days = [0, 1, 2, 4, 8, 16, 32][box] * (g === 1 ? 0.5 : 1);
      return days < 1 ? '½ дня' : `${plural(days, 'день', 'дня', 'дней')}`;
    }
    function renderCard() {
      const tok = idx;
      const e = q.entry; const koFront = q.front === 'ko';
      const front = koFront ? UI.cells(e.ko, 'big') : `<div class="q-ru">${esc(e.ru)}</div>`;
      const back = `<div class="card-back">${UI.pic(e.ko, 'lg')}${UI.cells(e.ko, 'big')}${UI.rr(e.ko)}<div class="q-ru sm">${esc(e.ru)}</div>${UI.note(e.ko)}${sayBtn(e.ko)}</div>`;
      $body.innerHTML = `<div class="q-label">${koFront ? 'Вспомни перевод' : 'Вспомни по-корейски'}</div><div class="flash"><div class="flash-front">${front}${koFront ? sayBtn(e.ko) : ''}</div></div>`;
      if (koFront) later(() => TTS.speak(e.ko), 200);
      $foot.innerHTML = `<button class="btn wide reveal">Показать ответ</button>`;
      $foot.querySelector('.reveal').addEventListener('click', () => {
        $body.querySelector('.flash').innerHTML = back; if (!koFront) TTS.speak(e.ko);
        $foot.innerHTML = `<div class="grade four"><button class="btn bad" data-g="0">Снова<small>сейчас</small></button><button class="btn ghost" data-g="1">Трудно<small>${ivl(1)}</small></button><button class="btn good" data-g="2">Хорошо<small>${ivl(2)}</small></button><button class="btn ghost" data-g="3">Легко<small>${ivl(3)}</small></button></div>`;
        $foot.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => step(() => { answered = true; record(+b.dataset.g > 0, +b.dataset.g); }, tok)));
      });
    }

    let lastRec = null; // что сделал последний ответ: для отмены «Я промахнулся»
    function record(ok, g) {
      // верный ответ на тот же диапазон чисел в одной сессии не двигает коробку второй раз
      // после «Я промахнулся» верный вариант уже был подсвечен: ответ идёт в счёт дня, но коробку не двигает
      if (g !== undefined) Store.grade(q.item.key, g); else if (ok && ((q.item.uid && stored.has(q.item.key)) || q.undone)) Store.tally(true); else Store.answer(q.item.key, ok);
      lastRec = { hadStored: stored.has(q.item.key), requeued: false };
      stored.add(q.item.key);
      marks[idx] = ok;
      results.push({ q, ok });
      if (!ok && !isTest && mode !== 'dialog' && !retried.has(qid(q.item))) { retried.add(qid(q.item)); queue.push(q.item); lastRec.requeued = true; }
    }
    // Промахнулся по соседнему варианту: ответ не считается, вопрос открывается снова (один раз на вопрос)
    function undoMiss(tok) {
      if (tok !== idx || !lastRec || !Store.undoLast()) return;
      results.pop(); marks[idx] = undefined;
      if (lastRec.requeued) { queue.pop(); retried.delete(qid(q.item)); }
      if (!lastRec.hadStored) stored.delete(q.item.key);
      lastRec = null; q.undone = true; answered = false;
      TTS.stop();
      $foot.className = 's-foot'; $foot.innerHTML = '';
      renderChoice(); progress();
    }

    function done(ok) {
      answered = true; record(ok);
      $body.querySelector('.kb')?.remove();
      if (q.sayAfter) TTS.speak(q.sayAfter);
      $foot.className = 's-foot show ' + (ok ? 'ok' : 'bad');
      $foot.innerHTML = `<div class="fb"><div class="fb-title">${ok ? pick(['맞아요', '좋아요', '잘했어요']) + ' <small>верно</small>' : '틀렸어요 <small>правильный ответ</small>'}</div>
        <div class="fb-ex">${q.explain || ''}</div></div><button class="btn wide next">Дальше</button>
        ${!ok && q.kind === 'choice' && !q.undone && !isTimed && !isTest ? '<button type="button" class="link undo-miss">Я промахнулся, ответить ещё раз</button>' : ''}
        <button type="button" class="link report-q">Ошибка в задании?</button>`;
      const nb = $foot.querySelector('.next');
      const tok = idx; const go = () => step(undefined, tok);
      $foot.querySelector('.undo-miss')?.addEventListener('click', () => undoMiss(tok));
      $foot.querySelector('.report-q').addEventListener('click', () => Views.report(reportContext(q)));
      nb.addEventListener('click', go); nb.focus({ preventScroll: true });
    }

    // Что приложить к сообщению об ошибке: задание, как его видел ученик, верный ответ и что он ответил
    function reportContext(q) {
      const text = (html) => { const d = document.createElement('div'); d.innerHTML = html || ''; d.querySelectorAll('button').forEach((b) => b.remove()); d.querySelectorAll('div, p').forEach((b) => b.append(' ')); return d.textContent.replace(/\s+/g, ' ').trim(); };
      const right = q.kind === 'choice' ? q.options.find((o) => o.ok)?.text : q.kind === 'build' ? (q.answerToks || q.tokens).join(' ') : q.answer || q.target || q.entry?.ko || '';
      return [`Режим: ${MODES[mode].title} · уроки ${nums.join(', ')}`, `Задание: ${q.label || ''} — ${text(q.prompt)}`,
        q.kind === 'choice' ? `Варианты: ${q.options.map((o) => o.text).join(' / ')}` : '', `Верный ответ: ${right}`, q.given !== undefined ? `Ответ ученика: ${q.given}` : '', `Ключ: ${q.item?.key || ''}`]
        .filter(Boolean).join('\n');
    }

    function finish() {
      if (!alive) return;
      clearInterval(timer);
      document.body.classList.remove('in-session');
      document.removeEventListener('keydown', onKey);
      const first = new Map(); results.forEach((r) => { if (!first.has(qid(r.q.item))) first.set(qid(r.q.item), r.ok); });
      const total = first.size, right = [...first.values()].filter(Boolean).length;
      const pct = total ? Math.round((right / total) * 100) : 0;
      const mistakes = uniqBy(results.filter((r) => !r.ok), (r) => qid(r.q.item));
      const stampText = pct >= 90 ? '참 잘했어요' : pct >= 70 ? '잘했어요' : '힘내요';
      let testNote = '';
      if (mode === 'story' && queue[0]) Story.finish(queue[0].story);
      const timedBest = Store.meta('timedBest') || 0;
      if (isTimed && results.length > timedBest) Store.setMeta('timedBest', results.length);
      if (isTest && nums.length === 1) {
        const prev = Store.getTest(nums[0]); Store.setTest(nums[0], pct);
        testNote = `<p class="muted">Контрольная по уроку ${nums[0]}${prev ? ` · лучший результат был ${prev.best}%` : ''}${prev && pct > prev.best ? ' — новый рекорд' : ''}</p>`;
      }
      root.innerHTML = `<section class="finish">
        <div class="stamp lg"><span>${stampText}</span></div>
        <div class="score">${pct}%</div>${testNote}${isTimed ? `<p class="muted">За 5 минут: ${plural(results.length, 'ответ', 'ответа', 'ответов')}${timedBest ? (results.length > timedBest ? ' — новый рекорд' : ` · рекорд ${timedBest}`) : ''}</p>` : ''}
        <p class="muted">${right} из ${total} верно с первого раза · всего ответов: ${results.length}</p>
        ${mode === 'story' && queue[0] ? `<div class="card story-done"><h2 class="h">Весь рассказ</h2>${queue[0].lines.map((l) => `<p><span class="ko">${esc(l.ko)}</span><span class="muted sm">${esc(l.ru)}</span></p>`).join('')}${sayBtn(queue[0].lines.map((l) => l.ko).join(' '))}</div>` : ''}
        ${mistakes.length ? `<div class="card"><h2 class="h">Стоит повторить</h2>${mistakes.map((r) => `<div class="mist">${r.q.explain || (r.q.entry ? `<span class="ko">${esc(r.q.entry.ko)}</span> — ${esc(r.q.entry.ru)}` : '')}</div>`).join('')}</div>` : ''}
        <div class="row"><a class="btn" href="${again}&r=${Date.now()}">Ещё раз</a><a class="btn ghost" href="#/">На главную</a></div>
      </section>`;
    }

    function onKey(e) {
      if (!document.body.classList.contains('in-session')) return;
      if (e.key === 'Escape') { quit(); return; }
      if (e.target.tagName === 'INPUT' && e.key !== 'Enter') return;
      if (answered && q?.kind !== 'intro' && e.key === 'Enter') { e.preventDefault(); $foot.querySelector('.next')?.click(); return; }
      if (!answered && q?.kind === 'choice' && /^[1-4]$/.test(e.key)) { const i = +e.key - 1; if (q.options[i]) choose_(i); }
      if (!answered && q?.kind === 'card' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); $foot.querySelector('.reveal')?.click(); return; }
      if (q?.kind === 'card' && /^[1-4]$/.test(e.key)) $foot.querySelector(`[data-g="${+e.key - 1}"]`)?.click();
      if (q?.kind === 'intro' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $foot.querySelector('.next')?.click(); }
    }
    document.addEventListener('keydown', onKey);
    start.cleanup = () => { alive = false; clearInterval(timer); try { activeRec?.abort(); } catch {} TTS.stop(); document.removeEventListener('keydown', onKey); document.body.classList.remove('in-session'); };
    next();
  }

  // ---------- «Найди пары»: 3 раунда по 6 пар на время ----------
  function startMatch(root, nums, pool) {
    const ROUNDS = 3, PAIRS = 6;
    // в игре нет карточки «Новое слово»: незнакомые слова берём, только если знакомых не хватает
    const items = uniqBy(choose(uniqBy(pool, (it) => it.entry.ru), ROUNDS * PAIRS, 'words', 0), (it) => it.entry.ru);
    if (items.length < PAIRS) { root.innerHTML = '<section class="empty">Слишком мало слов для игры.<br><a class="btn" href="#/practice">Назад</a></section>'; return; }
    const t0 = Date.now(); let round = 0, misses = 0, timer = null, alive = true; const missed = new Set();
    document.body.classList.add('in-session');
    root.innerHTML = `<section class="session match">
      <header class="s-top"><button class="icon-btn quit" type="button" aria-label="Выйти">${icon('close')}</button><div class="segs"></div><span class="s-count">0:00</span></header>
      <div class="q-label">Соедини слово с переводом</div><div class="pairs"></div></section>`;
    const $pairs = root.querySelector('.pairs');
    root.querySelector('.quit').addEventListener('click', async () => { if ((round === 0 || (await UI.ask('Выйти из игры?', 'Выйти'))) && alive) location.hash = '#/practice'; });
    const fmt = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
    timer = setInterval(() => { root.querySelector('.s-count').textContent = fmt(Date.now() - t0); }, 500);
    const rounds = Math.min(ROUNDS, Math.floor(items.length / PAIRS));

    function drawRound() {
      root.querySelector('.segs').innerHTML = Array.from({ length: rounds }, (_, i) => `<i class="${i < round ? 'ok' : i === round ? 'cur' : ''}"></i>`).join('');
      const set = items.slice(round * PAIRS, round * PAIRS + PAIRS);
      const left = shuffle(set), right = shuffle(set);
      $pairs.innerHTML = `<div class="col">${left.map((it) => `<button class="pair ko" data-k="${esc(it.key)}" data-side="ko">${esc(it.entry.ko)}</button>`).join('')}</div>
        <div class="col">${right.map((it) => `<button class="pair" data-k="${esc(it.key)}" data-side="ru">${esc(it.entry.ru)}</button>`).join('')}</div>`;
      let sel = null, left_ = PAIRS;
      $pairs.querySelectorAll('.pair').forEach((b) => b.addEventListener('click', () => {
        if (b.classList.contains('done')) return;
        if (b.dataset.side === 'ko') TTS.speak(set.find((x) => x.key === b.dataset.k).entry.ko);
        if (!sel || sel.dataset.side === b.dataset.side) { $pairs.querySelectorAll('.pair.sel').forEach((x) => x.classList.remove('sel')); sel = b; b.classList.add('sel'); return; }
        const a = sel; sel = null; a.classList.remove('sel');
        const koBtn = a.dataset.side === 'ko' ? a : b;
        if (a.dataset.k === b.dataset.k) {
          a.classList.add('done'); b.classList.add('done');
          if (!missed.has(a.dataset.k)) Store.answer(a.dataset.k, true);
          if (--left_ === 0) { round++; setTimeout(() => { if (alive) (round < rounds ? drawRound : end)(); }, 350); }
        } else {
          misses++; [a, b].forEach((x) => { x.classList.add('miss'); setTimeout(() => x.classList.remove('miss'), 400); });
          if (!missed.has(koBtn.dataset.k)) { missed.add(koBtn.dataset.k); Store.answer(koBtn.dataset.k, false); }
        }
      }));
    }
    function end() {
      clearInterval(timer); document.body.classList.remove('in-session');
      const ms = Date.now() - t0, best = Store.meta('matchBest');
      const record = misses === 0 && (!best || ms < best);
      if (record) Store.setMeta('matchBest', ms);
      root.innerHTML = `<section class="finish">
        <div class="stamp lg"><span>${misses === 0 ? '참 잘했어요' : misses <= 3 ? '잘했어요' : '힘내요'}</span></div>
        <div class="score">${fmt(ms)}</div>
        <p class="muted">${rounds * PAIRS} пар · ошибок: ${misses}${record ? ' · новый рекорд без ошибок' : best ? ` · рекорд без ошибок ${fmt(best)}` : ''}</p>
        <div class="row"><a class="btn" href="#/practice/match?l=${nums.join(',')}&r=${Date.now()}">Ещё раз</a><a class="btn ghost" href="#/">На главную</a></div></section>`;
    }
    start.cleanup = () => { alive = false; clearInterval(timer); TTS.stop(); document.body.classList.remove('in-session'); };
    drawRound();
  }

  const mistakes = (nums) => buildPool('mistakes', nums).map((it) => ({ ...it, s: Store.get(it.key) })).sort((a, b) => b.s.wrong - a.s.wrong);

  window.Practice = { MODES, GEN, start, buildPool, mistakes, micSupported, introLines, introLesson, choose, cleanup: () => start.cleanup && start.cleanup() };
})();
