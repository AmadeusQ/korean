// Рассказ о человеке (как в домашнем задании): русский текст по предложениям → корейский.
// Здесь же счётные слова (45 лет → 사십오 세) и номера телефонов. Без экрана: только данные и верные ответы.
(function () {
  const H = Hangul;
  const { pick, shuffle } = UI;
  const rnd = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
  const uniq = (a) => [...new Set(a)];
  const cop = (w) => w + H.copula(w), top = (w) => w + H.topic(w);
  const years = (n) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? 'год' : m >= 2 && m <= 4 && (h < 10 || h >= 20) ? 'года' : 'лет'; };

  // ---------- телефон ----------
  const DIG = ['공', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
  const phoneGroups = (p) => p.split('-').map((g) => [...g].map((d) => DIG[+d]).join(''));
  const phoneKo = (p) => phoneGroups(p).join(' ');
  // дефис можно читать как 에: 공일공에 삼사오육에 칠팔구공
  const phoneAlt = (p) => [phoneKo(p), phoneGroups(p).join('에 ')];
  const randomPhone = () => `010-${rnd(1000, 9999)}-${String(rnd(0, 9999)).padStart(4, '0')}`;

  // ---------- счётные слова ----------
  const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
  const month = (n) => (n === 6 ? '유' : n === 10 ? '시' : Numbers.sino(n)) + '월';
  const COUNTERS = {
    세: { gen: () => rnd(5, 89), ru: (n) => `${n} ${years(n)}`, about: 'возраст' },
    층: { gen: () => rnd(1, 30), ru: (n) => `${n}-й этаж`, about: 'этаж' },
    호: { gen: () => rnd(1, 12) * 100 + rnd(1, 99), ru: (n) => `комната ${n}`, about: 'номер комнаты' },
    번: { gen: () => rnd(2, 799), ru: (n) => `автобус № ${n}`, about: 'номер автобуса или в списке' },
    쪽: { gen: () => rnd(2, 199), ru: (n) => `страница ${n}`, about: 'страница' },
    원: { gen: () => rnd(1, 99) * pick([100, 1000]), ru: (n) => `${Numbers.fmt(n)} вон`, about: 'деньги' },
    월: { gen: () => (Math.random() < 0.35 ? pick([6, 10]) : rnd(1, 12)), ru: (n) => MONTHS[n - 1], about: 'месяц' },
  };
  const counted = (n, c) => (c === '월' ? month(n) : `${Numbers.sino(n)} ${c}`);
  // в разговоре возраст считают исконными числами: 스무 살, 스물한 살
  const SHORT = [[/하나$/, '한'], [/둘$/, '두'], [/셋$/, '세'], [/넷$/, '네'], [/^스물$/, '스무']];
  const salAge = (n) => SHORT.reduce((s, [a, b]) => s.replace(a, b), Numbers.native(n)) + ' 살';
  // обманки: чужое счётное слово, похожее число, исконное число вместо китайско-корейского
  function countedWrong(n, c) {
    if (c === '월') {
      const other = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter((x) => x !== n)).map(month);
      return [...(n === 6 || n === 10 ? [Numbers.sino(n) + '월'] : []), ...other].slice(0, 3);
    }
    if (c === '원') { // соседняя сумма, ошибка в разряде (천 вместо 만) и чужое счётное слово
      const unit = n % 1000 ? 100 : 1000, near = n > unit && (n >= 99000 || Math.random() < 0.5) ? n - unit : n + unit;
      return [`${Numbers.sino(near)} 원`, `${Numbers.sino(n < 10000 ? n * 10 : n / 10)} 원`, `${Numbers.sino(n)} ${pick(['층', '호', '쪽', '세'])}`];
    }
    const room = (x) => x === '호' || x === '번'; // «комната 305» с 번 — почти верно, такой обманки не даём
    const others = Object.keys(COUNTERS).filter((x) => x !== c && x !== '월' && !(room(x) && room(c)));
    const like = Numbers.near(n, 's'), same = like.filter((x) => String(x).length === String(n).length);
    const near = pick(same.length ? same : like), [c1, c2] = shuffle(others);
    return [`${Numbers.sino(near)} ${c}`, n < 100 ? `${Numbers.native(n)} ${c}` : `${Numbers.sino(near)} ${c2}`, `${Numbers.sino(n)} ${c1}`];
  }

  // ---------- рассказ ----------
  // gen — «дом папы»; alts — другие верные слова (старший брат: 형 или 오빠, смотря кто говорит); my — 우리 о семье, 제 о друге
  const RELS = {
    아빠: { sex: 'm', ru: 'папа', gen: 'папы', age: [35, 62], alts: ['아버지'] },
    엄마: { sex: 'f', ru: 'мама', gen: 'мамы', age: [35, 62], alts: ['어머니'] },
    형: { sex: 'm', ru: 'старший брат', gen: 'брата', age: [22, 45], alts: ['오빠'] },
    누나: { sex: 'f', ru: 'старшая сестра', gen: 'сестры', age: [22, 45], alts: ['언니'] },
    남동생: { sex: 'm', ru: 'младший брат', gen: 'брата', age: [18, 30], alts: ['동생'] },
    여동생: { sex: 'f', ru: 'младшая сестра', gen: 'сестры', age: [18, 30], alts: ['동생'] },
    친구: { ru: { m: 'друг', f: 'подруга' }, gen: { m: 'друга', f: 'подруги' }, age: [18, 45], alts: [], my: '제' },
  };
  const JOBS = {
    경찰: 'полицейский', 의사: 'врач', 요리사: 'повар', 기자: 'журналист', 변호사: 'адвокат', 개발자: 'разработчик', 회사원: 'офисный работник', 은행원: 'работник банка',
    학생: { m: 'студент', f: 'студентка' }, '영어 선생님': { m: 'учитель английского языка', f: 'учительница английского языка' },
    '한국어 선생님': { m: 'учитель корейского языка', f: 'учительница корейского языка' },
  };
  const NAMES = [['민준', 'Минджун', 'm', '한국'], ['수지', 'Суджи', 'f', '한국'], ['웨이', 'Вэй', 'm', '중국'], ['메이', 'Мэй', 'f', '중국'], ['유키', 'Юки', 'f', '일본'], ['켄', 'Кен', 'm', '일본'],
    ['이반', 'Иван', 'm', '러시아'], ['니나', 'Нина', 'f', '러시아'], ['다스탄', 'Дастан', 'm', '카자흐스탄'], ['사울레', 'Сауле', 'f', '카자흐스탄'], ['토마스', 'Томас', 'm', '독일'],
    ['존', 'Джон', 'm', '미국'], ['엠마', 'Эмма', 'f', '미국'], ['부디', 'Буди', 'm', '인도네시아'], ['소피', 'Софи', 'f', '프랑스']];
  const FLOOR = ['', 'первом', 'втором', 'третьем', 'четвёртом', 'пятом', 'шестом', 'седьмом', 'восьмом', 'девятом', 'десятом', 'одиннадцатом', 'двенадцатом'];
  const PARTS = { who: 'кто это', job: 'профессия', nat: 'страна', age: 'возраст', home: 'этаж', room: 'номер комнаты', phone: 'номер телефона' };

  function random() {
    const rel = pick(Object.keys(RELS)), R = RELS[rel], sex = R.sex || pick(['m', 'f']);
    const [ko, ru, , country] = pick(NAMES.filter((x) => x[2] === sex && DB.byKo.has(x[3])));
    const age = rnd(...R.age);
    const job = pick(Object.keys(JOBS).filter((j) => (j !== '학생' || age < 28) && j.split(' ').every((w) => DB.byKo.has(w))));
    const floor = rnd(1, 12);
    return { rel, sex, name: [ko, ru], country, job, age, floor, room: floor * 100 + rnd(1, 60), phone: randomPhone(), split: Math.random() < 0.3, place: rel === '친구' ? '방' : '집' };
  }

  // Анкета → предложения { id, ru, ko, accept, words }. accept — другие верные записи: 우리/제, имя вместо «папа»,
  // без подлежащего, 살 вместо 세, страна и профессия двумя предложениями. words — подсказка «Слова».
  function build(p) {
    const R = RELS[p.rel], sex = p.sex || R.sex, g = (x) => (typeof x === 'string' ? x : x[sex]);
    const [nm, nmRu] = p.name, he = sex === 'm' ? 'Он' : 'Она', him = sex === 'm' ? 'Ему' : 'Ей', his = sex === 'm' ? 'Его' : 'Её';
    const my = R.my || '우리', rels = [p.rel, ...R.alts], land = DB.byKo.get(p.country), jobRu = g(JOBS[p.job]);
    const full = rels.flatMap((r) => ['우리', '제', '저희', '저의', '내', '나의'].map((m) => `${m} ${r}`));
    const subj = [...rels, ...full, nm, `${nm} 씨`];
    const tops = ['', ...subj.map((s) => top(s) + ' ')]; // «아빠는 …» или без подлежащего
    const poss = ['', ...subj.flatMap((s) => [s + ' ', s + '의 '])]; // «дом папы»
    const S = top(p.rel), place = p.place || '집', phones = phoneAlt(p.phone);
    const jobs = p.job === '학생' ? ['학생', '대학생'] : [p.job];
    const line = (id, ru, ko, accept, words) => ({ id, ru, ko, accept: uniq(accept).filter((x) => x + '.' !== ko), words });
    const natW = [p.country, land.ru], nat = `${p.country} 사람이에요`;

    const out = [line('who', `${sex === 'm' ? 'Мой' : 'Моя'} ${g(R.ru)} — ${nmRu}.`, `${my} ${top(p.rel)} ${cop(nm)}.`,
      [...full, ...rels].flatMap((s) => [`${top(s)} ${cop(nm)}`, `${s} 이름은 ${cop(nm)}`, `${s}의 이름은 ${cop(nm)}`, `${s} 이름이 ${cop(nm)}`, `${top(nm)} ${cop(s)}`, `${nm} 씨는 ${cop(s)}`, `이 사람은 ${s} ${cop(nm)}`]),
      [[my, my === '우리' ? 'наш, мой (о семье)' : 'мой'], [p.rel, g(R.ru)], [nm, nmRu]])];
    if (p.split) {
      out.push(line('job', `${he} ${jobRu}.`, `${S} ${cop(p.job)}.`, tops.flatMap((t) => jobs.map((j) => t + cop(j))), [[p.job, jobRu]]));
      out.push(line('nat', `${he} из ${land.gen}.`, `${S} ${nat}.`, tops.map((t) => t + nat), [natW, ['사람', 'человек']]));
    } else {
      out.push(line('job', `${he} ${jobRu} из ${land.gen}.`, `${S} ${p.country} ${cop(p.job)}.`,
        tops.flatMap((t) => jobs.flatMap((j) => [`${t}${p.country} ${cop(j)}`, `${t}${nat} ${cop(j)}`, `${t}${cop(j)} ${nat}`, `${t}${nat} ${S} ${cop(j)}`, `${t}${cop(j)} ${S} ${nat}`])), [natW, [p.job, jobRu]]));
    }
    out.push(line('age', `${him} ${p.age} ${years(p.age)}.`, `${S} ${cop(`${Numbers.sino(p.age)} 세`)}.`,
      [...tops, ...poss.map((x) => x + '나이는 ')].flatMap((t) => [t + cop(`${Numbers.sino(p.age)} 세`), t + cop(salAge(p.age))]), [['세', 'лет (с числами 일, 이, 삼)']]));
    const fl = `${Numbers.sino(p.floor)} 층`, room = `${Numbers.sino(p.room)} 호`;
    out.push(line('home', `${place === '방' ? `${his} комната` : `Дом ${g(R.gen)}`} на ${FLOOR[p.floor]} этаже.`, `${p.rel} ${top(place)} ${cop(fl)}.`,
      poss.flatMap((x) => [`${x}${top(place)} ${cop(fl)}`, `${x}${top(place)} ${fl}에 있어요`]), [[place, place === '방' ? 'комната' : 'дом'], ['층', 'этаж']]));
    out.push(line('room', `Номер комнаты — ${p.room}.`, `방은 ${cop(room)}.`,
      [cop(room), ...poss.flatMap((x) => [...['방은', '방 번호는', '방 호수는', '호수는'].map((w) => `${x}${w} ${cop(room)}`), `${x}방 번호는 ${cop(Numbers.sino(p.room))}`, `${x}방 번호는 ${cop(Numbers.sino(p.room) + ' 번')}`])], [['방', 'комната'], ['호', 'номер комнаты']]));
    out.push(line('phone', `${his} номер телефона — ${p.phone}.`, `전화번호는 ${cop(phones[0])}.`,
      poss.flatMap((x) => phones.map((f) => `${x}전화번호는 ${cop(f)}`)), [['전화번호', 'номер телефона'], ['공', 'ноль']]));
    return out;
  }

  const open = (nums) => DB.grammar(nums).some((g) => g.id === 'about');
  const item = (p, lines, i) => ({ story: p, group: 'build', key: 'st:' + lines[i].id, uid: `st:${p.name[0]}:${p.phone}:${i}`, types: ['story'], lines, i });
  // случайный рассказ и в нём предложение с этим id: для повторения и «Моих ошибок» (прогресс помним по видам предложений)
  function itemFor(id) {
    if (!Object.hasOwn(PARTS, id)) return null; // ключ мог прийти из чужой ссылки переноса
    const p = random(); if (id === 'nat') p.split = true;
    const lines = build(p); return item(p, lines, lines.findIndex((l) => l.id === id));
  }
  const pool = (nums) => (open(nums) ? Object.keys(PARTS).map(itemFor) : []);
  // Очередь режима: один рассказ целиком. Сначала рассказы из уроков, пока не пройдены до конца (помним по номеру телефона),
  // дальше придуманные, а рассказы из уроков — изредка, для повторения
  const done = () => Store.meta('stories') || [];
  function queue(nums) {
    const own = DB.lessons.filter((l) => nums.includes(l.number)).flatMap((l) => l.stories || []), fresh = own.filter((p) => !done().includes(p.phone));
    const p = fresh.length ? pick(fresh) : own.length && Math.random() < 0.25 ? pick(own) : random(), lines = build(p);
    return lines.map((_, i) => item(p, lines, i));
  }
  // рассказ переведён до конца
  function finish(p) {
    if (DB.lessons.some((l) => l.stories?.includes(p)) && !done().includes(p.phone)) Store.setMeta('stories', [...done(), p.phone]);
  }

  window.Story = { PARTS, COUNTERS, counted, countedWrong, salAge, phoneKo, phoneAlt, randomPhone, random, build, pool, itemFor, queue, finish, open };
})();
