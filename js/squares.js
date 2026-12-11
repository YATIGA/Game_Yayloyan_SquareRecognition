// Настройки уровней. Все числа можно менять в одном месте.
const LEVELS = [
  { title: 'Наблюдатель', sizes: [3], colors: 2, count: 6, time: 35,
    reward: 10, penalty: 5, columns: 3 },
  { title: 'Исследователь', sizes: [4, 5], colors: 3, count: 10, time: 30,
    reward: 20, penalty: 8, columns: 5 },
  { title: 'Мастер', sizes: [6], colors: 4, count: 15, time: 25,
    reward: 30, penalty: 12, columns: 5 }
];
const ROUNDS = 4;
const REQUIRED = 3;
const COLORS = ['#f7dc83', '#276b83', '#e27868', '#f9f7ef'];
const COLOR_NAMES = ['жёлтый', 'синий', 'коралловый', 'белый'];

function randomInt(max) {
  return Math.floor(Math.random() * max);
}

// Случайно переставляем элементы (алгоритм Фишера — Йейтса).
function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

function makeSquare(size, colors, mixed = false) {
  let square;
  // Повторяем генерацию, пока не появятся все цвета.
  do {
    square = [];
    for (let i = 0; i < size * size; i++) square.push(randomInt(colors));
    // Числа 4–7 обозначают части большой клетки 2×2.
    if (mixed) {
      const row = randomInt(size - 1), col = randomInt(size - 1);
      const start = row * size + col;
      const big = 4 + randomInt(colors);
      for (const i of [start, start + 1, start + size, start + size + 1]) {
        square[i] = big;
      }
    }
  } while (new Set(square.map(color => color % 4)).size !== colors);
  return square;
}

// Поворот матрицы на 90 градусов по часовой стрелке.
function rotateSquare(square, size) {
  const rotated = [];
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      rotated.push(square[(size - 1 - col) * size + row]);
    }
  }
  return rotated;
}

// У всех четырёх поворотов одного рисунка одинаковый ключ.
function squareKey(square, size) {
  const keys = [];
  let copy = square;
  for (let i = 0; i < 4; i++) {
    keys.push(copy.join(''));
    copy = rotateSquare(copy, size);
  }
  return keys.sort()[0];
}

function randomRotation(square, size, min = 0) {
  const turns = min + randomInt(4 - min);
  for (let i = 0; i < turns; i++) square = rotateSquare(square, size);
  return square;
}

function makeQuestion(level, round, usedTargets = new Set()) {
  const config = LEVELS[level];
  const size = config.sizes[round % config.sizes.length];
  let target, key;
  do {
    target = makeSquare(size, config.colors, level > 0);
    key = size + ':' + squareKey(target, size);
  } while (usedTargets.has(key));
  usedTargets.add(key);
  const used = new Set([squareKey(target, size)]);
  const options = [randomRotation(target, size, level === 0 ? 0 : 1)];
  while (options.length < config.count) {
    const candidate = makeSquare(size, config.colors, level > 0);
    const candidateKey = squareKey(candidate, size);
    if (!used.has(candidateKey)) {
      used.add(candidateKey);
      options.push(candidate);
    }
  }
  return { size, target, options: shuffle(options) };
}

// Клетки создаются динамически, а не берутся из картинок.
function drawSquare(container, square, size, animate = false) {
  const grid = document.createElement('span');
  grid.className = 'square' + (animate ? ' is-turning' : '');
  grid.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
  grid.style.gridTemplateRows = `repeat(${size}, 1fr)`;
  grid.setAttribute('aria-hidden', 'true');
  const covered = new Set();
  square.forEach((color, i) => {
    if (covered.has(i)) return;
    const cell = document.createElement('span');
    cell.className = 'cell';
    cell.style.backgroundColor = COLORS[color % 4];
    const span = color >= 4 ? 2 : 1;
    cell.style.gridColumn = `${i % size + 1} / span ${span}`;
    cell.style.gridRow = `${Math.floor(i / size) + 1} / span ${span}`;
    if (span === 2) {
      covered.add(i + 1);
      covered.add(i + size);
      covered.add(i + size + 1);
    }
    grid.append(cell);
  });
  container.replaceChildren(grid);
}

function describeSquare(square, size) {
  const rows = [];
  for (let i = 0; i < size; i++) {
    rows.push(square.slice(i * size, (i + 1) * size)
      .map(color => COLOR_NAMES[color % 4] + (color >= 4 ? " (большая клетка)" : "")).join(', '));
  }
  return rows.join('; ');
}
