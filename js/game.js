const $ = id => document.getElementById(id);
const session = readData(sessionStorage, STORAGE.session, null);
let level = session ? session.level : 0;
let round = 0;
let correct = 0;
let question;
let selected = -1;
let comparison = null;
let swapFlights = [];
const KEYS = "QWERTASDFG";
let deadline = 0;
let timerId, nextId;
let turnAt = [];
let locked = true;
let finished = false;
let usedTargets = new Set();
const instructions = [
  'Кликни по совпадающему квадрату. R — поворот образца.',
  'Клик или Q–T / A–G — в сравнение. Скрытое: дважды ПКМ. Двойной ЛКМ / Enter — ответ.',
  'ЛКМ / стрелки — выбор. Перетащи или нажми C: 50% копия, 50% обмен. Enter — ответ.'
];

function persist() {
  writeData(sessionStorage, STORAGE.session, session);
}

function stopTimers() {
  clearInterval(timerId);
  clearTimeout(nextId);
}

function setFeedback(text, error = false) {
  $('feedback').textContent = text;
  $('feedback').classList.toggle('is-error', error);
}

// Один набор из 48 элементов на всю игру, одна картинка с шестью эмоциями.
const effectEmojis = [];
const emojiAtlas = new Image();

function initAnswerEffect() {
  emojiAtlas.src = '../assets/emojis.png';
  emojiAtlas.decode().catch(() => {});
  const effect = $('answer-effect');
  for (let i = 0; i < 48; i++) {
    const emoji = document.createElement('span');
    effectEmojis.push(emoji);
    effect.append(emoji);
  }
}

// Готовим случайные параметры заранее, до запуска таймера раунда.
function prepareAnswerEffect() {
  for (let layer = 0; layer < 4; layer++) {
    const positions = shuffle(Array.from({ length: 12 }, (_, i) => i));
    for (let i = 0; i < positions.length; i++) {
      const emoji = effectEmojis[layer * 12 + i];
      emoji.style.left = (4 + positions[i] * 8 + randomInt(5)) + '%';
      emoji.style.zIndex = layer;
      emoji.style.setProperty('--face', randomInt(3) * 50 + '%');
      emoji.style.setProperty('--size', (18 + layer * 10 + randomInt(10)) + 'px');
      emoji.style.setProperty('--duration', (1700 - layer * 230 + randomInt(351)) + 'ms');
      emoji.style.setProperty('--delay', (i * 60 + randomInt(141)) + 'ms');
      emoji.style.setProperty('--drift', (randomInt(121) - 60) + 'px');
      emoji.style.setProperty('--spin', (randomInt(121) - 60) + 'deg');
    }
  }
}

function showAnswerEffect(success) {
  const effect = $('answer-effect');
  effect.classList.toggle('is-error', !success);
  $('answer-title').textContent = success ? 'Мужчина!' : 'Что за кал?';
  effect.hidden = false;
}

function clearAnswerEffect() {
  $('answer-effect').hidden = true;
}

function updateStats() {
  $('player').textContent = session.name;
  $('round').textContent = `${Math.min(round + 1, ROUNDS)} / ${ROUNDS}`;
  $('correct').textContent = `${correct} / ${ROUNDS}`;
  $('score').textContent = session.score;
}

function drawTarget(animate = false) {
  drawSquare($('target'), question.target, question.size, animate);
  $('target').setAttribute('aria-label', 'Образец: ' +
    describeSquare(question.target, question.size));
}

function drawOption(button, index, animate = false) {
  drawSquare(button.querySelector('.option__picture'), question.options[index],
    question.size, animate);
  updateOptionLabel(button, index);
}

function updateOptionLabel(button, index) {
  const description = button.classList.contains('is-covered')
    ? 'часть скрыта, дважды нажмите правую кнопку мыши'
    : describeSquare(question.options[index], question.size);
  button.setAttribute('aria-label', `Вариант ${index + 1}: ` + description);
}

function selectOption(index, focus = false) {
  if (locked || checkTime()) return;
  if (index !== selected) {
    comparison = null;
    $('compare').replaceChildren();
    $('rotate-compare').disabled = true;
  }
  selected = index;
  const buttons = $('options').children;
  for (let i = 0; i < buttons.length; i++) {
    buttons[i].classList.remove('swap-from', 'swap-to');
    buttons[i].classList.toggle('is-selected', i === index);
    buttons[i].setAttribute('aria-pressed', String(i === index));
  }
  $('confirm-answer').disabled = index < 0;
  if (focus && index >= 0) buttons[index].focus();
  if (level === 2 && index >= 0) setFeedback(`Выбрана фигура ${index + 1}. C или перетаскивание — в сравнение.`);
}

// Копия неподвижна и поворачивается независимо от фигуры на поле.
function copyOption(index, focus = false) {
  if (locked || checkTime() || index < 0 || index >= question.options.length) return;
  if ($('options').children[index].classList.contains('is-covered')) {
    selectOption(-1);
    setFeedback('Сначала раскрой фигуру: дважды нажми ПКМ.');
    return;
  }
  selectOption(index, focus);
  comparison = question.options[index].slice();
  drawSquare($('compare'), comparison, question.size);
  $('compare').setAttribute('aria-label', 'Копия варианта ' + (index + 1));
  $('rotate-compare').disabled = false;
  setFeedback('Фигура в области сравнения.');
}

// Убираем временные изображения при окончании раунда или игры.
function clearSwap() {
  for (const flight of swapFlights) flight.remove();
  swapFlights = [];
  for (const button of $('options').children) {
    button.classList.remove('is-swapping', 'swap-from', 'swap-to');
  }
}

// Рисуем две копии поверх поля и перемещаем их по встречным траекториям.
function animateSwap(from, to) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const buttons = $('options').children;
  const rect = index => buttons[index].querySelector('.square').getBoundingClientRect();
  const a = rect(from), b = rect(to);
  const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  const bx = b.left + b.width / 2, by = b.top + b.height / 2;
  const size = buttons[from].querySelector('.square').offsetWidth;
  const dx = bx - ax, dy = by - ay;
  const distance = Math.hypot(dx, dy) || 1;
  // Небольшое отклонение от прямой: копии не летят точно друг в друга.
  const bend = Math.min(24, distance / 4);
  const ox = -dy / distance * bend, oy = dx / distance * bend;

  for (const [start, end, x, y, sign] of [[from, to, ax, ay, 1], [to, from, bx, by, -1]]) {
    const flight = document.createElement('span');
    flight.className = 'swap-flight';
    flight.setAttribute('aria-hidden', 'true');
    flight.style.width = size + 'px';
    flight.style.left = x - size / 2 + 'px';
    flight.style.top = y - size / 2 + 'px';
    drawSquare(flight, question.options[start], question.size);
    document.body.append(flight);
    swapFlights.push(flight);
    buttons[end].classList.add('is-swapping');
    const animation = flight.animate([
      { transform: 'translate(0, 0)' },
      { transform: `translate(${sign * (dx / 2 + ox)}px, ${sign * (dy / 2 + oy)}px)` },
      { transform: `translate(${sign * dx}px, ${sign * dy}px)` }
    ], { duration: 450, easing: 'ease-in-out', fill: 'forwards' });
    animation.onfinish = () => {
      if (!swapFlights.includes(flight)) return;
      flight.remove();
      swapFlights = swapFlights.filter(item => item !== flight);
      buttons[end].classList.remove('is-swapping');
    };
  }
}

// На третьем уровне попытка переноса может закончиться обменом.
function tryCopy(index, focus = false) {
  if (locked || checkTime() || swapFlights.length || index < 0 || index >= question.options.length) return;
  if (randomInt(2) === 0) {
    copyOption(index, focus);
    return;
  }
  // Выбираем любой другой индекс, исключая выбранный.
  let other = randomInt(question.options.length - 1);
  if (other >= index) other++;
  animateSwap(index, other);
  [question.options[index], question.options[other]] =
    [question.options[other], question.options[index]];
  [turnAt[index], turnAt[other]] = [turnAt[other], turnAt[index]];
  selectOption(-1);
  const buttons = $('options').children;
  drawOption(buttons[index], index);
  drawOption(buttons[other], other);
  buttons[index].classList.add('swap-from');
  buttons[other].classList.add('swap-to');
  setFeedback(`Обмен: ${index + 1} → ${other + 1}, ${other + 1} → ${index + 1}.`);
}

function renderOptions() {
  const board = $('options');
  board.replaceChildren();
  board.style.setProperty('--columns', LEVELS[level].columns);
  board.style.setProperty('--tilt', level === 2 ? '30deg' : '20deg');
  const order = shuffle(question.options.map((_, i) => i));
  const moving = order.slice(0, 5);
  const orbiting = level === 2 ? order.slice(10) : [];
  const covered = level === 1 ? shuffle([...order]).slice(0, 4) : [];
  board.style.setProperty('--fit', level === 0 ? 1 : level === 1 ? 0.76 : 0.66);

  question.options.forEach((_, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'option';
    button.setAttribute('aria-pressed', 'false');
    const picture = document.createElement('span');
    picture.className = 'option__picture';
    if (level > 0) {
      let motion = 'is-wiggling';
      if (moving.includes(index)) motion = 'is-moving';
      if (orbiting.includes(index)) motion = 'is-orbiting';
      picture.classList.add(motion);
      picture.style.setProperty('--speed', (700 + randomInt(900) + index * 17) + 'ms');
      picture.style.setProperty('--delay', -randomInt(1200) + 'ms');
    }
    if (covered.includes(index)) {
      button.classList.add('is-covered');
      let lastRight = -Infinity;
      // Браузер не создаёт dblclick для ПКМ: считаем два contextmenu.
      button.addEventListener('contextmenu', event => {
        event.preventDefault();
        if (locked || checkTime() || !button.classList.contains('is-covered')) return;
        const now = Date.now();
        if (now - lastRight <= 700) {
          button.classList.remove('is-covered');
          updateOptionLabel(button, index);
          setFeedback('Фигура открыта.');
        }
        lastRight = now;
      });
      button.addEventListener('mouseleave', () => { lastRight = -Infinity; });
    }
    if (level === 2) {
      button.draggable = true;
      button.addEventListener('dragstart', event => {
        if (locked || checkTime()) { event.preventDefault(); return; }
        event.dataTransfer.setData('application/x-square-index', String(index));
        event.dataTransfer.effectAllowed = 'copy';
      });
    }
    const number = document.createElement('span');
    number.className = 'option__number';
    number.textContent = level === 1 ? `${index + 1} · ${KEYS[index]}` : String(index + 1);
    button.append(picture, number);
    drawOption(button, index);
    button.addEventListener('click', () => {
      if (level === 0) answer(index);
      else if (level === 1) copyOption(index);
      else selectOption(index);
    });
    if (level === 1) button.addEventListener('dblclick', () => answer(index));
    board.append(button);
  });
}

// Стрелки перемещают выделение по сетке.
function moveSelection(key) {
  const count = question.options.length;
  const columns = LEVELS[level].columns;
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[key];
  selectOption(selected < 0 ? 0 : (selected + step + count) % count, true);
}

// Каждый вариант третьего уровня имеет собственное время поворота.
function turnOptions(now) {
  turnAt.forEach((time, index) => {
    if (now < time || $('options').children[index].classList.contains('is-swapping')) return;
    question.options[index] = rotateSquare(question.options[index], question.size);
    drawOption($('options').children[index], index, true);
    turnAt[index] = now + 1800 + randomInt(3201);
  });
}

function updateTime() {
  const now = Date.now();
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  $('time').textContent = `00:${String(seconds).padStart(2, '0')}`;
  $('timer').value = seconds;
  if (seconds === 0 && !locked) answer(-1);
  else if (level === 2 && !locked) turnOptions(now);
}

function checkTime() {
  if (Date.now() < deadline) return false;
  if (!locked) answer(-1);
  return true;
}

function startRound() {
  stopTimers();
  clearSwap();
  clearAnswerEffect();
  const config = LEVELS[level];
  locked = false;
  selected = -1;
  question = makeQuestion(level, round, usedTargets);
  updateStats();
  $('board-info').textContent = `${question.size}×${question.size} / ${question.options.length} фигур`;
  $('confirm-answer').hidden = level === 0;
  $('confirm-answer').disabled = true;
  $('comparison').hidden = level === 0;
  $('rotate').hidden = $('rotate').disabled = level > 0;
  comparison = null;
  $('compare').replaceChildren();
  $('compare').classList.remove('drag-over');
  $('rotate-compare').disabled = true;
  drawTarget();
  renderOptions();
  prepareAnswerEffect();
  setFeedback('Выбери один квадрат.');
  deadline = Date.now() + config.time * 1000;
  $('timer').max = config.time;
  turnAt = level === 2 ? question.options.map(() => Date.now() + 1800 + randomInt(3201)) : [];
  updateTime();
  timerId = setInterval(updateTime, 100);
}

function startLevel() {
  round = 0;
  correct = 0;
  session.level = level;
  usedTargets = new Set();
  persist();
  $('level-label').textContent = `УРОВЕНЬ ${level + 1} ИЗ ${LEVELS.length}` + (session.demo ? ' · ДЕМО' : '');
  $('level-title').textContent = LEVELS[level].title;
  $('instruction').textContent = instructions[level];
  $('points').textContent = `+${LEVELS[level].reward} верно · −${LEVELS[level].penalty} ошибка/время`;
  startRound();
}

// Единственная функция проверки ответа для мыши, клавиатуры и таймера.
function answer(index) {
  if (locked) return;
  if (Date.now() >= deadline) index = -1;
  if (index >= 0 && $('options').children[index].classList.contains('is-covered')) {
    setFeedback('Сначала раскрой фигуру: дважды нажми ПКМ.');
    return;
  }
  locked = true;
  stopTimers();
  clearSwap();
  const config = LEVELS[level];
  const key = squareKey(question.target, question.size);
  const right = question.options.findIndex(square => squareKey(square, question.size) === key);
  const success = index === right;
  if (success) correct++;
  session.score += success ? config.reward : -config.penalty;
  if (round === ROUNDS - 1 && correct >= REQUIRED) {
    session.passed = Math.max(session.passed, level + 1);
  }
  persist();
  updateStats();
  const buttons = $('options').children;
  for (let i = 0; i < buttons.length; i++) {
    buttons[i].disabled = true;
    if (buttons[i].classList.contains('is-covered')) {
      buttons[i].classList.remove('is-covered');
      updateOptionLabel(buttons[i], i);
    }
  }
  buttons[right].classList.add('is-correct');
  if (index >= 0 && !success) buttons[index].classList.add('is-wrong');
  $('rotate').disabled = true;
  $('rotate-compare').disabled = true;
  $('confirm-answer').disabled = true;
  setFeedback(success ? `Мужчина! +${config.reward}` :
    `${index === -1 ? 'Время вышло.' : 'Что за кал?'} −${config.penalty}. Ответ: ${right + 1}.`, !success);
  if (index >= 0) showAnswerEffect(success);
  nextId = setTimeout(() => {
    round++;
    if (round === ROUNDS) endLevel();
    else startRound();
  }, index >= 0 ? 2900 : 850);
}

function endLevel() {
  stopTimers();
  clearAnswerEffect();
  locked = true;
  const passed = correct >= REQUIRED;
  $('next-level').hidden = !passed || level === LEVELS.length - 1 || session.demo;
  $('dialog-title').textContent = passed ? 'Уровень пройден!' : 'Уровень не пройден';
  $('dialog-text').textContent = `Верных ответов: ${correct} из ${ROUNDS}. Баллы: ${session.score}. ` +
    (passed ? 'Отличная работа!' : 'Для перехода нужно не менее трёх верных ответов.');
  $('level-dialog').showModal();
}

function finishGame(reason, destination = 'rating.html') {
  if (finished) return;
  stopTimers();
  clearSwap();
  clearAnswerEffect();
  locked = true;
  finished = true;
  if (session.demo) destination = '../index.html';
  else if (!saveResult(session, reason)) {
    alert('Не удалось сохранить результат: проверьте хранилище браузера.');
  }
  sessionStorage.removeItem(STORAGE.session);
  location.href = destination;
}

function rotateTarget() {
  if (level !== 0 || locked || checkTime()) return;
  question.target = rotateSquare(question.target, question.size);
  drawTarget(true);
}

function initGame() {
  if (!session || !Number.isInteger(level) || !LEVELS[level]) {
    location.replace('../index.html');
    return;
  }
  // Обновление страницы завершает прерванную попытку, а не сбрасывает баллы.
  if (session.started) {
    finishGame('Прервано обновлением');
    return;
  }
  session.started = true;
  initAnswerEffect();
  $('result').textContent = session.demo ? 'На главную' : 'К результатам';
  $('rotate').addEventListener('click', rotateTarget);
  $('rotate-compare').addEventListener('click', () => {
    if (locked || checkTime() || !comparison) return;
    comparison = rotateSquare(comparison, question.size);
    drawSquare($('compare'), comparison, question.size, true);
  });
  $('compare').addEventListener('dragover', event => {
    if (level !== 2 || locked) return;
    event.preventDefault();
    $('compare').classList.add('drag-over');
  });
  $('compare').addEventListener('dragleave', () => $('compare').classList.remove('drag-over'));
  $('compare').addEventListener('drop', event => {
    event.preventDefault();
    $('compare').classList.remove('drag-over');
    const value = event.dataTransfer.getData('application/x-square-index');
    if (level === 2 && /^\d+$/.test(value)) tryCopy(Number(value), true);
  });
  $('confirm-answer').addEventListener('click', () => {
    if (selected >= 0) answer(selected);
  });
  $('finish').addEventListener('click', () => {
    if (confirm(session.demo ? 'Завершить демонстрацию?' : 'Завершить игру и сохранить баллы?')) {
      finishGame('Досрочно завершено');
    }
  });
  $('next-level').addEventListener('click', () => {
    if (correct < REQUIRED || level >= LEVELS.length - 1 || session.demo) return;
    $('level-dialog').close();
    level++;
    startLevel();
  });
  $('result').addEventListener('click', () => {
    finishGame(session.passed === LEVELS.length ? 'Игра пройдена' :
      correct >= REQUIRED ? 'Остановлено после уровня' : 'Не пройден уровень');
  });
  $('level-dialog').addEventListener('cancel', event => event.preventDefault());
  document.querySelectorAll('[data-exit]').forEach(link => {
    link.addEventListener('click', event => {
      event.preventDefault();
      if (confirm('Завершить игру и перейти на другую страницу?')) {
        finishGame('Досрочно завершено', link.href);
      }
    });
  });
  document.addEventListener('keydown', event => {
    if (locked || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
    if (level === 0 && event.code === 'KeyR') {
      event.preventDefault();
      rotateTarget();
    }
    else if (level === 1 && event.code.startsWith('Key')) {
      const index = KEYS.indexOf(event.code.slice(3));
      if (index >= 0) { event.preventDefault(); copyOption(index, true); }
    }
    else if (level === 2 && event.key.startsWith('Arrow')) {
      event.preventDefault();
      moveSelection(event.key);
    }
    else if (level === 2 && event.code === 'KeyC') {
      event.preventDefault();
      tryCopy(selected);
    }
    else if (level > 0 && event.key === 'Enter' && selected >= 0 &&
        ($('options').contains(document.activeElement) || document.activeElement === document.body)) {
      event.preventDefault();
      answer(selected);
    }
  });
  startLevel();
}

initGame();
