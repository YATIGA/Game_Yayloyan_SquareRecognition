const login = document.querySelector('#login');
const nameInput = document.querySelector('#name');
const loginMessage = document.querySelector('#login-message');
const savedName = readData(localStorage, STORAGE.player, '');
if (typeof savedName === 'string') nameInput.value = savedName;

login.addEventListener('submit', event => {
  event.preventDefault();
  const name = nameInput.value.trim();
  if (!name || name.length > 24) {
    loginMessage.textContent = 'Введите имя от 1 до 24 символов.';
    return;
  }
  if (startSession(name)) location.href = 'pages/game.html';
  else loginMessage.textContent = 'Хранилище недоступно. Откройте сайт через Live Server.';
});

// Доступ для проверки всех уровней без влияния на рейтинг.
document.querySelectorAll('[data-demo]').forEach(button => {
  button.addEventListener('click', () => {
    if (startSession('Демонстрация', Number(button.dataset.demo), true)) {
      location.href = 'pages/game.html';
    } else loginMessage.textContent = 'Не удалось открыть демонстрацию.';
  });
});
