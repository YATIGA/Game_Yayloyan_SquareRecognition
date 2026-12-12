// Модульная проверка игрового сценария с имитацией DOM и таймеров.
// Это не тест реального браузера. Запуск: node tests/game.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
class Element {
  constructor() {
    this.children = []; this.hidden = false; this.disabled = false;
    this.handlers = {}; this.attributes = {}; this.style = { setProperty(name, value) { this[name] = value; } };
    const classes = new Set();
    this.classList = { add: name => classes.add(name), contains: name => classes.has(name), remove: (...names) => names.forEach(name => classes.delete(name)), toggle: (name, force) => force ? classes.add(name) : classes.delete(name) };
  }
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  setAttribute(name, value) { this.attributes[name] = value; }
  querySelector() { return this.children[0]; }
  addEventListener(name, handler) { this.handlers[name] = handler; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  focus() {}
}
function storage() {
  const data = new Map();
  return { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v),
    removeItem: k => data.delete(k) };
}
function setup() {
  const elements = new Map();
  const document = { getElementById(id) {
    if (!elements.has(id)) {
      elements.set(id, new Element());
      if (id === "answer-effect") elements.get(id).append(document.getElementById("answer-title"));
    }
    return elements.get(id);
  }, createElement: () => new Element(), querySelectorAll: () => [], handlers: {}, addEventListener(name, handler) { this.handlers[name] = handler; } };
  let next;
  const context = vm.createContext({ document, assert, console, localStorage: storage(),
    sessionStorage: storage(), location: {}, alert() {}, confirm: () => true,
    matchMedia: () => ({matches: true}),
    Image: class { decode() { return Promise.resolve(); } },
    setInterval: () => 1, clearInterval() {}, setTimeout: fn => { next = fn; return 2; },
    clearTimeout() { next = null; }, advance: () => { const fn = next; fn(); } });
  const run = s => vm.runInContext(s, context);
  for (const file of ['storage.js', 'squares.js']) {
    run(fs.readFileSync(path.join(__dirname, '../js', file), 'utf8'));
  }
  run('startSession("Тест")');
  run(fs.readFileSync(path.join(__dirname, '../js/game.js'), 'utf8'));
  return run;
}
const run = setup();
run(`
  function right() {
    return question.options.findIndex(s => squareKey(s, question.size) === squareKey(question.target, question.size));
  }
  const originalEmojis = effectEmojis.slice();
  for (let l = 0; l < 3; l++) {
    for (let r = 0; r < 4; r++) {
      const pictures = Array.from($('options').children).map(button => button.children[0]);
      const moving = pictures.filter(p => p.classList.contains('is-moving')).length;
      const wiggling = pictures.filter(p => p.classList.contains('is-wiggling')).length;
      const expected = l === 0 ? 0 : 5;
      assert.equal(moving, expected);
      assert.equal(wiggling, expected);
      assert.equal(pictures.filter(p => p.classList.contains('is-orbiting')).length, l === 2 ? 5 : 0);
      assert.equal(question.options.length, [6,10,15][l]);
      if (l > 0) {
        const buttons = $('options').children;
        assert.equal(buttons.filter(b => b.classList.contains('is-covered')).length, l === 1 ? 4 : 0);
        if (l === 1) {
          const hidden = buttons.findIndex(b => b.classList.contains('is-covered'));
          copyOption(hidden);
          assert.equal(comparison, null);
          const evt = {preventDefault(){}};
          buttons[hidden].handlers.contextmenu(evt);
          assert.ok(buttons[hidden].classList.contains('is-covered'));
          buttons[hidden].handlers.contextmenu(evt);
          assert.ok(!buttons[hidden].classList.contains('is-covered'));
          copyOption(hidden);
        } else copyOption(0);
        const beforeCopy = comparison.slice();
        $('rotate-compare').handlers.click();
        assert.equal(squareKey(comparison, question.size), squareKey(beforeCopy, question.size));
        assert.equal(comparison.join(''), rotateSquare(beforeCopy, question.size).join(''));
      }
      assert.ok(pictures.every(p => !(p.classList.contains('is-moving') && p.classList.contains('is-wiggling'))));
      if (l > 0) assert.equal($('options').style['--tilt'], l === 1 ? '20deg' : '30deg');
      if (l === 2) {
        const before = question.options.slice();
        const now = Date.now();
        turnAt = turnAt.map((_, i) => i === 0 ? now : now + 10000);
        turnOptions(now);
        assert.notEqual(question.options[0], before[0]);
        assert.equal(squareKey(question.options[0], question.size), squareKey(before[0], question.size));
        assert.ok(question.options.slice(1).every((s, i) => s === before[i + 1]));
      }
      const correctButton = $('options').children[right()];
      if (correctButton.classList.contains('is-covered')) {
        const event = {preventDefault(){}};
        correctButton.handlers.contextmenu(event);
        correctButton.handlers.contextmenu(event);
      }
      answer(right()); answer(right()); // Повторный ответ не начисляет баллы.
      assert.equal($('answer-effect').hidden, false);
      assert.equal($('answer-effect').children.length, 49);
      assert.equal($('answer-effect').children[0].textContent, 'Мужчина!');
      assert.ok(!$('answer-effect').classList.contains('is-error'));
      const emojis = $('answer-effect').children.slice(1);
      assert.ok(emojis.every((emoji, i) => emoji === originalEmojis[i]));
      assert.ok(emojis.every(emoji => ['0%', '50%', '100%'].includes(emoji.style['--face'])));
      for (let layer = 0; layer < 4; layer++) {
        const group = emojis.filter(e => e.style.zIndex === layer);
        assert.equal(group.length, 12);
        assert.ok(group.every(e => parseInt(e.style['--size']) >= 18 + layer * 10));
        assert.ok(group.every(e => parseInt(e.style['--delay']) + parseInt(e.style['--duration']) < 2900));
      }
      advance();
      assert.equal($('answer-effect').hidden, true);
      assert.equal($('answer-effect').children.length, 49);
    }
    assert.equal(session.passed, l + 1);
    if (l < 2) $('next-level').handlers.click();
  }
  assert.equal(session.score, 240);
  assert.equal($('next-level').hidden, true);
  $('result').handlers.click();
  assert.equal(getResults().length, 1);
  assert.equal(getResults()[0].score, 240);
  saveResult(session, 'Повтор');
  assert.equal(getResults().length, 1);
  assert.equal(readData(sessionStorage, STORAGE.session, null), null);
  assert.equal(location.href, 'rating.html');
  assert.equal(saveResult({demo:true}, 'Демо'), true);
  assert.equal(getResults().length, 1);
`);
const fail = setup();
fail(`
  answer(0 === question.options.findIndex(s => squareKey(s, question.size) === squareKey(question.target, question.size)) ? 1 : 0);
  assert.equal($('answer-effect').hidden, false);
  assert.equal($('answer-effect').children[0].textContent, 'Что за кал?');
  assert.equal($('answer-effect').children.length, 49);
  assert.ok($('answer-effect').classList.contains('is-error'));
  advance();
  assert.equal($('answer-effect').hidden, true);
  deadline = Date.now() - 1;
  answer(0); // Даже клик после истечения времени даёт штраф.
  assert.equal($('answer-effect').hidden, true);
  advance();
  answer(-1); advance(); answer(-1); advance();
  assert.equal(session.score, -20);
  assert.equal(session.passed, 0);
  assert.equal($('next-level').hidden, true);
  $('next-level').handlers.click();
  assert.equal(level, 0);
  $('result').handlers.click();
  assert.equal(getResults()[0].score, -20);
`);
const early = setup();
early(`
  answer(question.options.findIndex(s => squareKey(s, question.size) === squareKey(question.target, question.size)));
  $('finish').handlers.click();
  assert.equal($('answer-effect').hidden, true);
  assert.equal($('answer-effect').children.length, 49);
  assert.equal(getResults()[0].score, 10);
  assert.equal(getResults()[0].passed, 0);
  assert.equal(getResults()[0].reason, 'Досрочно завершено');
`);
const swap = setup();
swap(`
  level = 2; startLevel();
  const oldRandomInt = randomInt;
  let randomCalls = 0;
  randomInt = max => { randomCalls++; return 0; };
  const initial = question.options.slice();
  $('options').children[0].handlers.click();
  assert.equal(selected, 0);
  assert.equal(comparison, null);
  assert.equal(randomCalls, 0);
  assert.ok($('options').children[0].classList.contains('is-selected'));
  assert.equal($('options').children[0].attributes['aria-pressed'], 'true');
  document.handlers.keydown({key:'ArrowRight', code:'ArrowRight', preventDefault(){}});
  assert.equal(selected, 1);
  assert.equal(comparison, null);
  assert.equal(randomCalls, 0);
  assert.ok(question.options.every((s, i) => s === initial[i]));
  $('options').children[0].handlers.click();
  document.handlers.keydown({key:'c', code:'KeyC', preventDefault(){}});
  assert.equal(randomCalls, 1);
  assert.equal(selected, 0);
  assert.equal(comparison.join(''), question.options[0].join(''));
  const old = question.options.slice();
  const oldTimes = turnAt.slice();
  randomInt = max => max === 2 ? 1 : 0;
  $('compare').handlers.drop({preventDefault(){}, dataTransfer:{getData(){return '0';}}});
  assert.equal(question.options[0], old[1]);
  assert.equal(question.options[1], old[0]);
  assert.equal(turnAt[0], oldTimes[1]);
  assert.equal(turnAt[1], oldTimes[0]);
  assert.equal(selected, -1);
  assert.equal(comparison, null);
  assert.ok($('options').children[0].classList.contains('swap-from'));
  assert.ok($('options').children[1].classList.contains('swap-to'));
  assert.match($('feedback').textContent, /1 → 2, 2 → 1/);
  assert.equal($('confirm-answer').disabled, true);
  assert.equal(new Set(question.options.map(s => squareKey(s, question.size))).size, 15);
  randomInt = oldRandomInt;
`);
const demo = setup();
demo(`
  session.demo = true;
  finishGame('Демо', 'rating.html');
  assert.equal(location.href, '../index.html');
  assert.equal(getResults().length, 0);
`);
console.log('OK: прохождение 3 уровней, 240 баллов, блок повтора, штрафы, таймаут, запрет перехода, досрочный выход, сохранение, изоляция демо, прыжки, качание, независимые повороты, раскрытие, копирование, обмен и реакции на ответы.');
