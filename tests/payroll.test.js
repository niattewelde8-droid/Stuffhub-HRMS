const test = require('node:test');
const assert = require('node:assert/strict');
const { calculatePaye } = require('../utils/payroll');

test('PAYE monthly band and surcharge examples', () => {
  assert.equal(calculatePaye(235000), 0);
  assert.equal(calculatePaye(300000), 6500);
  assert.equal(calculatePaye(400000), 23000);
  assert.equal(calculatePaye(1000000), 202000);
  assert.equal(calculatePaye(12000000), 3702000);
});
