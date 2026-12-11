// Запуск из папки проекта: node tests/generator.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = vm.createContext({ assert, console });
vm.runInContext(fs.readFileSync(require('node:path').join(__dirname, '../js/squares.js'), 'utf8'), context);
vm.runInContext(`
  const sample = [0,1,2,3];
  assert.equal(rotateSquare(sample, 2).join(''), '2031');
  assert.equal(squareKey(sample, 2), squareKey(rotateSquare(sample, 2), 2));
  assert.notEqual(squareKey(sample, 2), squareKey([1,0,3,2], 2));
  let total = 0;
  for (let attempt = 0; attempt < 100; attempt++) {
    for (let level = 0; level < 3; level++) {
      const used = new Set();
      for (let round = 0; round < ROUNDS; round++) {
        const q = makeQuestion(level, round, used);
        const config = LEVELS[level];
        assert.equal(q.size, config.sizes[round % config.sizes.length]);
        assert.equal(q.options.length, config.count);
        const keys = q.options.map(s => squareKey(s, q.size));
        assert.equal(new Set(keys).size, keys.length);
        assert.equal(keys.filter(k => k === squareKey(q.target, q.size)).length, 1);
        for (const square of [q.target, ...q.options]) {
          assert.equal(square.length, q.size * q.size);
          assert.equal(new Set(square.map(c => c % 4)).size, config.colors);
          const big = square.map((c, i) => c >= 4 ? i : -1).filter(i => i >= 0);
          assert.equal(big.length, level === 0 ? 0 : 4);
          if (big.length) {
            const first = big[0];
            assert.deepEqual(big, [first, first + 1, first + q.size, first + q.size + 1]);
            assert.ok(first % q.size < q.size - 1);
            assert.ok(big.every(i => square[i] === square[first]));
          }
          assert.equal(squareKey(square, q.size), squareKey(rotateSquare(square, q.size), q.size));
        }
        total++;
      }
      assert.equal(used.size, ROUNDS);
    }
  }
  console.log('OK: ' + total + ' случайных заданий; уникальность, размеры, цвета, повороты.');
`, context);
