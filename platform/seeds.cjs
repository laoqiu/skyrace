'use strict';
const fs = require('node:fs');
const path = require('node:path');
const models = require('../racers/models.json');
const { validateProfile } = require('./rules.cjs');

// Treat generated files as untrusted text. Only QuickJS may execute a strategy.
module.exports = models
  .filter((m) => m.active !== false)
  .map(({ id, name, provider, pending }) =>
    pending
      ? { modelId: id, name, provider, code: null }
      : {
          modelId: id,
          ...validateProfile({
            name,
            provider,
            code: fs.readFileSync(path.resolve(__dirname, '../racers', id + '.js'), 'utf8'),
          }),
        },
  );
