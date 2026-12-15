const test = require('node:test');
const assert = require('node:assert/strict');
const Asset = require('../models/Asset');
const AssetAssignment = require('../models/AssetAssignment');

test('asset assignment index permits only one active assignment per asset', () => {
  const activeIndex = AssetAssignment.schema.indexes().find(([keys, options]) =>
    keys.asset === 1 && options.unique === true && options.partialFilterExpression?.returnedAt?.$exists === false,
  );
  assert.ok(activeIndex, 'a unique partial index must constrain assignments with no returnedAt date');
});

test('asset statuses are constrained to the supported lifecycle', () => {
  assert.deepEqual(Asset.schema.path('status').enumValues, ['available', 'assigned', 'damaged', 'lost', 'retired']);
});
