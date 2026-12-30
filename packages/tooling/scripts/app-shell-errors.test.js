const assert = require('node:assert/strict');
const { mkdtempSync, readFileSync, realpathSync, rmSync } = require('node:fs');
const { createRequire } = require('node:module');
const { tmpdir } = require('node:os');
const path = require('node:path');
const test = require('node:test');
const webpack = require('webpack');

const shellRequire = createRequire(require.resolve('@openmrs/esm-app-shell/package.json'));
const HtmlWebpackPlugin = shellRequire('html-webpack-plugin');
const pluginRequire = createRequire(shellRequire.resolve('html-webpack-plugin'));
const formatError = pluginRequire('./lib/errors.js');

test('the installed plugin uses the local packages shipped with the assembly scripts', () => {
  assert.equal(
    realpathSync(pluginRequire.resolve('pretty-error')),
    path.join(__dirname, 'webpack-error-renderer', 'index.js'),
  );
  assert.equal(
    realpathSync(pluginRequire.resolve('html-minifier-terser')),
    path.join(__dirname, 'webpack-html-minifier', 'index.js'),
  );
});

test('in production the plugin writes the template as it is', async (t) => {
  const output = mkdtempSync(path.join(tmpdir(), 'shell-template-'));
  t.after(() => rmSync(output, { recursive: true, force: true }));
  const page = '<!DOCTYPE html>\n<html>\n  <body>\n    <p>SIH.SALUS</p>\n  </body>\n</html>\n';
  const stats = await new Promise((resolve, reject) => {
    webpack(
      {
        mode: 'production',
        // Webpack has its own minimizer for HTML; the shell is built with Rspack, which has none.
        optimization: { minimize: false },
        entry: {},
        output: { path: output },
        plugins: [new HtmlWebpackPlugin({ inject: false, templateContent: page })],
      },
      (error, result) => (error ? reject(error) : resolve(result)),
    );
  });

  assert.equal(stats.hasErrors(), false);
  assert.equal(readFileSync(path.join(output, 'index.html'), 'utf8'), page);
});

test('template errors retain source locations and omit internal frames', () => {
  const stack = [
    'Error: Missing value',
    '    at render (webpack:///./src/index.ejs:4:9)',
    '    at html-plugin-evaluation:7:2',
    '    at run (node:internal/modules/cjs/loader:1:3)',
  ].join('\r\n');
  const error = formatError({ stack }, '/project/$&');
  assert.ok(error.toString().includes('Error: Missing value'));
  assert.ok(error.toString().includes('/project/$&/src/index.ejs:4:9'));
  assert.doesNotMatch(error.toString(), /html-plugin-evaluation|node:internal/);
  assert.ok(formatError({ stack }).toString().includes('webpack:///./src/index.ejs:4:9'));
  assert.equal(JSON.parse(error.toJsonHtml()), error.toHtml());
});

test('a missing or broken stack cannot mask the template error', () => {
  const error = {
    message: 'Expected <title> & text',
    get stack() {
      throw new Error('Bad stack formatter');
    },
  };
  assert.equal(formatError(error).toString(), error.message);
  assert.match(formatError(error).toHtml(), /Expected &lt;title&gt; &amp; text/);
  for (const value of [null, undefined, 0, 'invalid template']) {
    assert.equal(formatError(value).toString(), String(value));
  }
  assert.equal(formatError(Object.create(null)).toString(), 'Unknown error');
});

for (const showErrors of [true, false]) {
  test('Webpack reports template failures and respects showErrors=' + showErrors, async (t) => {
    const output = mkdtempSync(path.join(tmpdir(), 'shell-template-'));
    t.after(() => rmSync(output, { recursive: true, force: true }));
    const message = 'Expected <title> & text';
    const stats = await new Promise((resolve, reject) => {
      webpack(
        {
          mode: 'development',
          entry: {},
          output: { path: output },
          plugins: [
            new HtmlWebpackPlugin({
              showErrors,
              inject: false,
              templateContent() {
                throw new Error(message);
              },
            }),
          ],
        },
        (error, result) => (error ? reject(error) : resolve(result)),
      );
    });

    assert.ok(stats.hasErrors());
    assert.ok(
      stats.compilation.errors.some(
        (error) => error.message.includes(message) && error.message.includes('at templateContent'),
      ),
    );
    const html = readFileSync(path.join(output, 'index.html'), 'utf8');
    if (showErrors) {
      assert.match(html, /Expected &lt;title&gt; &amp; text/);
      assert.doesNotMatch(html, /<title>/);
    } else {
      assert.equal(html.trim(), 'ERROR');
    }
  });
}
