const rows = document.querySelector('#rows');
const sort = document.querySelector('#sort');
const ratingMessage = document.querySelector('#rating-message');

function renderRating() {
  const results = getResults();
  const key = sort.value === 'level' ? 'passed' : sort.value;
  results.sort((a, b) => b[key] - a[key] || b.score - a.score || b.date - a.date);
  rows.replaceChildren();
  if (!results.length) {
    const row = rows.insertRow();
    const cell = row.insertCell();
    cell.colSpan = 5;
    cell.textContent = 'Пока нет результатов. Сыграйте первую игру!';
  }
  results.forEach((result, index) => {
    const row = rows.insertRow();
    const values = [index + 1, result.name, result.score, `${result.passed} / 3`,
      new Date(result.date).toLocaleString('ru-RU')];
    for (const value of values) row.insertCell().textContent = value;
  });
  const lastId = readData(localStorage, STORAGE.last, null);
  const last = results.find(item => item.id === lastId);
  document.querySelector('#last-result').hidden = !last;
  if (last) {
    document.querySelector('#result-summary').textContent =
      `${last.name} · ${last.reason} · Пройдено уровней: ${last.passed} из 3`;
    document.querySelector('#result-score').textContent = `${last.score} б.`;
  }
}

sort.addEventListener('change', renderRating);
document.querySelector('#clear').addEventListener('click', () => {
  if (confirm('Удалить все результаты из этого браузера?')) {
    localStorage.removeItem(STORAGE.results);
    localStorage.removeItem(STORAGE.last);
    renderRating();
    ratingMessage.textContent = 'Рейтинг очищен.';
  }
});
const again = document.querySelector('#again');
const name = readData(localStorage, STORAGE.player, '');
if (typeof name === 'string' && name) {
  again.hidden = false;
  again.addEventListener('click', () => {
    if (startSession(name)) location.href = 'game.html';
    else ratingMessage.textContent = 'Хранилище недоступно.';
  });
}
renderRating();
