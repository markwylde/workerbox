import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import node from 'eslint-plugin-n';
import globals from 'globals';

export default defineConfig(
  globalIgnores(['lib/builtinWorker.html.js', 'server/dist/**', 'demo/index.min.js']),
  js.configs.recommended,
  {
    plugins: { n: node },
    rules: {
      // Bundlers resolve extensionless relative imports that native ESM rejects.
      'n/file-extension-in-import': ['error', 'always']
    }
  },
  {
    files: ['*.js', '.github/workflows/*.js', 'test/index.js', 'test/helpers/*.js'],
    languageOptions: { globals: globals.node }
  },
  {
    files: ['lib/**/*.js', 'test/suite.js', 'demo/index.js'],
    languageOptions: { globals: globals.browser }
  },
  {
    files: ['server/worker.js'],
    languageOptions: { globals: globals.worker }
  },
  {
    files: ['demo/index.js'],
    languageOptions: { globals: { process: 'readonly' } }
  }
);
