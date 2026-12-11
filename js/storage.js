// Отдельные ключи защищают данные других приложений на том же сайте.
const STORAGE = {
  player: 'squareRecognition.player',
  session: 'squareRecognition.session',
  results: 'squareRecognition.results',
  last: 'squareRecognition.last'
};

function readData(storage, key, fallback) {
  try {
    const value = storage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch (error) {
    return fallback;
  }
}

function writeData(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    return false;
  }
}

function getResults() {
  const data = readData(localStorage, STORAGE.results, []);
  return Array.isArray(data) ? data.filter(item => item &&
    typeof item.name === 'string' && Number.isFinite(item.score) &&
    Number.isInteger(item.passed) && Number.isFinite(item.date)) : [];
}

function startSession(name, level = 0, demo = false) {
  const session = {
    id: Date.now() + '-' + Math.random().toString(36).slice(2),
    name, level, demo, score: 0, passed: 0,
    started: false
  };
  if (!demo && !writeData(localStorage, STORAGE.player, name)) return false;
  return writeData(sessionStorage, STORAGE.session, session);
}

function saveResult(session, reason) {
  if (session.demo) return true;
  const results = getResults();
  const result = { id: session.id, name: session.name, score: session.score,
    passed: session.passed, reason, date: Date.now() };
  // Повторное завершение той же сессии не добавляет дубликат.
  if (!results.some(item => item.id === result.id)) results.push(result);
  if (!writeData(localStorage, STORAGE.results, results)) return false;
  writeData(localStorage, STORAGE.last, result.id);
  return true;
}
