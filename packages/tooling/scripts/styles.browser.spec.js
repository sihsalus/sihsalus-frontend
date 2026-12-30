const assert = require('node:assert/strict');
const { glob, mkdtemp, readdir, readFile, rm, writeFile } = require('node:fs/promises');
const { createRequire } = require('node:module');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { chromium, expect } = require('@playwright/test');
const { getAppShellPackageRoot, getAppShellWebpackConfig } = require('./build-app-shell');

const repositoryRoot = path.resolve(__dirname, '../../..');
// Resolve the compiler through the workspace that owns the loader dependencies.
const configRequire = createRequire(path.join(repositoryRoot, 'packages/tooling/rspack-config/package.json'));
const { rspack } = configRequire('@rspack/core');
const appShellRequire = createRequire(path.join(getAppShellPackageRoot(), 'package.json'));
const webpack = appShellRequire('webpack');
const MiniCssExtractPlugin = appShellRequire('mini-css-extract-plugin');

const styleOwners = [
  { directory: 'apps/esm-patient-imaging-app', configFile: 'rspack.config.js' },
  { directory: 'apps/esm-stock-management-app', configFile: 'rspack.config.js' },
  { directory: 'apps/esm-user-onboarding-app', configFile: 'rspack.config.js' },
  { directory: 'libs/esm-styleguide', configFile: 'rspack.config.cjs', extractCss: true },
  { directory: '@openmrs/esm-app-shell', appShell: true, extractCss: true },
];

let browser;

test('antecedent workspaces keep fields scrollable and actions visible at narrow and tablet widths', async (t) => {
  const fixture = await mkdtemp(path.join(tmpdir(), 'antecedent-workspaces-'));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const workspace = path.join(repositoryRoot, 'packages/apps/esm-patient-conditions-app');
  const config = loadConfig(workspace, 'rspack.config.js');
  const outputPath = path.join(fixture, 'dist');
  const owners = [
    'apps/esm-patient-conditions-app/src/conditions/conditions-form.scss',
    'libs/esm-patient-common-lib/src/antecedents/condition-concept-set-form.scss',
  ];
  await writeFile(
    path.join(fixture, 'entry.js'),
    owners
      .map(
        (owner, index) => `import styles${index} from ${JSON.stringify(path.join(repositoryRoot, 'packages', owner))};`,
      )
      .join('\n') + '\nwindow.conditionStyles = [styles0, styles1];',
  );
  await compile(
    {
      context: workspace,
      mode: config.mode,
      entry: path.join(fixture, 'entry.js'),
      output: { ...config.output, path: outputPath, filename: 'styles.js', publicPath: '' },
      module: config.module,
      resolve: config.resolve,
      optimization: config.optimization,
      plugins: config.plugins.filter((plugin) => plugin instanceof rspack.CssExtractRspackPlugin),
      devtool: false,
      performance: false,
    },
    rspack,
  );
  const context = await browser.newContext({ offline: true });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.setContent(
    '<main id="workspace"><form id="form"><div id="content">' +
      '<fieldset id="fields"><div id="types"><div class="cds--radio-button-group">' +
      ['Patológico', 'Familiar', 'Quirúrgico', 'Hospitalización previa', 'Social', 'Otro']
        .map((label) => `<label class="cds--radio-button-wrapper"><input type="radio" name="type">${label}</label>`)
        .join('') +
      '</div></div><div style="height:1200px">Campos del antecedente</div>' +
      '</fieldset></div><footer id="actions"><div id="buttons"><button type="button">Cancelar</button>' +
      '<button type="submit">Guardar y cerrar</button></div></footer></form></main>',
  );
  for (const asset of (await readdir(outputPath)).filter((file) => file.endsWith('.css'))) {
    await page.addStyleTag({ path: path.join(outputPath, asset) });
  }
  await page.addScriptTag({ path: path.join(outputPath, 'styles.js') });
  await page.addStyleTag({
    content: '*{box-sizing:border-box}body{margin:0}#workspace{height:500px}#buttons{display:flex}',
  });
  for (const [index, app] of owners.entries()) {
    await page.evaluate((owner) => {
      const styles = window.conditionStyles[owner];
      for (const [id, key] of Object.entries({
        form: 'form',
        content: 'formContent',
        fields: 'formContainer',
        actions: 'formActions',
      })) {
        document.getElementById(id).className = styles[key];
      }
      document.getElementById('types').className = styles.typeOptions ?? styles.categoryGrid ?? '';
      document.querySelectorAll('button').forEach((button) => {
        button.className = styles.button;
      });
    }, index);
    for (const width of [320, 420, 768]) {
      await page.setViewportSize({ width, height: 500 });
      const before = await page.locator('#actions').boundingBox();
      assert.ok(before.y + before.height <= 500, `${app}: actions fit at ${width}px`);
      await page.locator('#content').evaluate((content) => {
        content.scrollTop = content.scrollHeight;
      });
      assert.ok(await page.locator('#content').evaluate((content) => content.scrollTop > 0), `${app}: fields scroll`);
      assert.deepEqual(await page.locator('#actions').boundingBox(), before, `${app}: actions stay in place`);
      assert.ok(
        await page.locator('#form').evaluate((form) => form.scrollWidth <= form.clientWidth),
        `${app}: no horizontal overflow`,
      );
      await expect(page.getByRole('button', { name: 'Guardar y cerrar' })).toBeInViewport();
    }
  }
});

test('imaging actions remain visible and clinical tray filters do not overlap the table', async (t) => {
  const fixture = await mkdtemp(path.join(tmpdir(), 'clinical-layout-'));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const workspace = path.join(repositoryRoot, 'packages/apps/esm-patient-imaging-app');
  const config = loadConfig(workspace, 'rspack.config.js');
  const outputPath = path.join(fixture, 'dist');
  await writeFile(
    path.join(fixture, 'entry.js'),
    `import imaging from ${JSON.stringify(path.join(workspace, 'src/imaging/imaging-form.scss'))};
import tray from ${JSON.stringify(path.join(repositoryRoot, 'packages/apps/esm-interconsultas-app/src/dashboard/interconsultas-table.scss'))};
import laboratory from ${JSON.stringify(path.join(repositoryRoot, 'packages/apps/esm-laboratory-app/src/components/orders-table/orders-data-table.scss'))};
window.clinicalStyles = { imaging, tray, laboratory };`,
  );
  await compile(
    {
      context: workspace,
      mode: config.mode,
      entry: path.join(fixture, 'entry.js'),
      output: { ...config.output, path: outputPath, filename: 'styles.js', publicPath: '' },
      module: config.module,
      resolve: config.resolve,
      optimization: config.optimization,
      plugins: config.plugins.filter((plugin) => plugin instanceof rspack.CssExtractRspackPlugin),
      devtool: false,
      performance: false,
    },
    rspack,
  );
  const context = await browser.newContext({ offline: true });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.setContent(
    '<main id="workspace"><form id="form"><div id="content">' +
      '<section id="server" style="height:64px">Servidor de imágenes</section>' +
      '<section id="files"><p>Selecciona archivos DICOM</p></section></div>' +
      '<div id="buttons" class="cds--btn-set"><button class="cds--btn cds--btn--secondary">Cancelar</button>' +
      '<button class="cds--btn cds--btn--primary">Subir</button></div></form></main>' +
      '<section id="tray" class="cds--data-table-container"><section class="cds--table-toolbar"><div id="toolbar" class="cds--toolbar-content">' +
      '<div id="filters"><div><label>Servicio destino</label><select><option>Todos</option></select></div>' +
      '<div><label>UPSS de origen</label><select><option>Todos</option></select></div></div>' +
      '<div id="search"><input aria-label="Buscar"><button>Limpiar filtros</button></div></div></section>' +
      '<p id="results">Resultados: 0 de 0</p><div id="scroll"><table id="table"><thead>' +
      '<tr><th>Fecha solicitud</th><th>Paciente</th></tr></thead></table></div></section>',
  );
  await page.addStyleTag({ path: require.resolve('@carbon/styles/css/styles.css') });
  const sharedStyles = await configRequire('sass-embedded').compileAsync(
    path.join(repositoryRoot, 'packages/libs/esm-styleguide/src/_overrides.scss'),
    { loadPaths: [path.join(repositoryRoot, 'node_modules')] },
  );
  await page.addStyleTag({ content: sharedStyles.css });
  for (const asset of (await readdir(outputPath)).filter((file) => file.endsWith('.css'))) {
    await page.addStyleTag({ path: path.join(outputPath, asset) });
  }
  await page.addScriptTag({ path: path.join(outputPath, 'styles.js') });
  await page.addStyleTag({
    content:
      'body{margin:0}#workspace{height:500px}#filters label{display:block}#filters select{height:48px;width:100%}#search input{height:48px}',
  });
  await page.evaluate(() => {
    const { imaging, tray } = window.clinicalStyles;
    for (const [id, key] of Object.entries({ form: 'form', content: 'container', buttons: 'buttonSet' })) {
      document.getElementById(id).classList.add(imaging[key]);
    }
    document.querySelectorAll('#buttons button').forEach((button) => {
      button.classList.add(imaging.button);
    });
    for (const [id, key] of Object.entries({
      tray: 'tableContainer',
      toolbar: 'tableToolbar',
      filters: 'filterGroup',
      search: 'searchGroup',
      results: 'resultCount',
      scroll: 'tableScroll',
      table: 'table',
    })) {
      document.getElementById(id).classList.add(tray[key]);
    }
  });
  for (const width of [320, 420, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.locator('#files').evaluate((files) => {
      files.style.height = '';
    });
    const server = await page.locator('#server').boundingBox();
    const files = await page.locator('#files').boundingBox();
    assert.ok(files.y - (server.y + server.height) <= 24, `form fields stay together at ${width}px`);
    const actions = await page.locator('#buttons').boundingBox();
    assert.ok(actions.y + actions.height <= 500, `actions fit at ${width}px`);
    await page.locator('#files').evaluate((files) => {
      files.style.height = '1200px';
    });
    await page.locator('#content').evaluate((content) => {
      content.scrollTop = content.scrollHeight;
    });
    assert.ok(await page.locator('#content').evaluate((content) => content.scrollTop > 0));
    assert.deepEqual(await page.locator('#buttons').boundingBox(), actions, 'scrolling does not move actions');
    const toolbar = await page.locator('#toolbar').boundingBox();
    const results = await page.locator('#results').boundingBox();
    const table = await page.locator('#table').boundingBox();
    assert.ok(toolbar.y + toolbar.height <= results.y, `filters do not overlap results at ${width}px`);
    assert.ok(results.y + results.height <= table.y, `results do not overlap table at ${width}px`);
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'only the table scrolls horizontally',
    );
  }

  // Use Carbon's actual markup: its toolbar sizing and dropdown minimums are
  // part of the regression, including when a sidebar leaves a narrow container.
  const { createElement: h } = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const {
    Button,
    Dropdown,
    Layer,
    Search,
    TableContainer,
    TableToolbar,
    TableToolbarContent,
  } = require('@carbon/react');
  const markup = renderToStaticMarkup(
    h(
      TableContainer,
      { id: 'laboratory' },
      h(
        TableToolbar,
        null,
        h(
          TableToolbarContent,
          { id: 'lab-toolbar' },
          h(
            Layer,
            { id: 'lab-filters' },
            ...['Estado', 'Prioridad', 'Grupo de laboratorio', 'Indicaciones'].map((label, index) =>
              h(Dropdown, {
                key: label,
                id: `lab-filter-${index}`,
                titleText: label,
                label: 'Todos',
                items: ['Todos'],
              }),
            ),
            h(
              'div',
              null,
              h('label', { htmlFor: 'lab-dates' }, 'Rango de fechas'),
              h('input', {
                id: 'lab-dates',
                value: '29/09/2026 – 30/09/2026',
                readOnly: true,
                style: { width: '100%' },
              }),
            ),
          ),
          h(
            Layer,
            { id: 'lab-search' },
            h(Search, { id: 'lab-search-input', labelText: 'Buscar en esta lista', size: 'sm' }),
            h(Button, { kind: 'tertiary', size: 'sm' }, 'Descargar reporte de exámenes completados'),
          ),
        ),
      ),
      h(
        'div',
        { className: 'cds--data-table-content', id: 'lab-results' },
        h(
          'table',
          { className: 'cds--data-table', style: { minWidth: '68rem' } },
          h('thead', null, h('tr', null, h('th', null, 'Paciente sintético'))),
        ),
      ),
    ),
  );
  await page.evaluate((html) => {
    document.getElementById('workspace').remove();
    document.getElementById('tray').remove();
    document.body.insertAdjacentHTML('beforeend', html);
    const styles = window.clinicalStyles.laboratory;
    for (const [id, key] of Object.entries({
      laboratory: 'tableContainer',
      'lab-toolbar': 'tableToolBar',
      'lab-filters': 'filterGroup',
      'lab-search': 'searchGroup',
    })) {
      document.getElementById(id).classList.add(styles[key]);
    }
  }, markup);
  for (const viewport of [320, 768, 1440]) {
    await page.setViewportSize({ width: viewport, height: 900 });
    for (const width of [Math.min(320, viewport), viewport]) {
      await page.locator('#laboratory').evaluate((element, width) => {
        element.style.width = `${width}px`;
      }, width);
      const toolbar = await page.locator('#lab-toolbar').boundingBox();
      const results = await page.locator('#lab-results').boundingBox();
      assert.ok(
        toolbar.y + toolbar.height <= results.y,
        `laboratory filters stay above table at ${width}/${viewport}px`,
      );
      const controls = await page.locator('#lab-filters > *, #lab-search > *').evaluateAll((elements) =>
        elements.map((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return { x, y, width, height };
        }),
      );
      for (const [index, control] of controls.entries()) {
        assert.ok(control.width >= 150, `laboratory control ${index} does not collapse at ${width}/${viewport}px`);
        assert.ok(control.x >= 0 && control.x + control.width <= width, 'controls fit inside the tray');
        assert.ok(control.y + control.height <= results.y, 'controls fit above the table');
        for (const other of controls.slice(index + 1)) {
          assert.ok(
            control.x + control.width <= other.x ||
              other.x + other.width <= control.x ||
              control.y + control.height <= other.y ||
              other.y + other.height <= control.y,
            'controls do not overlap',
          );
        }
      }
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'only the lab table scrolls horizontally',
      );
    }
  }
});

test('every table keeps the arrows that change its page in sight on a phone', async (t) => {
  const { createElement: h } = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { Pagination } = require('@carbon/react');
  const sharedStyles = await configRequire('sass-embedded').compileAsync(
    path.join(repositoryRoot, 'packages/libs/esm-styleguide/src/_overrides.scss'),
    { loadPaths: [path.join(repositoryRoot, 'node_modules')] },
  );
  const context = await browser.newContext({ offline: true });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.setContent(
    '<main>' +
      renderToStaticMarkup(
        h(Pagination, {
          itemRangeText: (min, max, total) => `${min}–${max} de ${total} elementos`,
          itemsPerPageText: 'Elementos por página:',
          pageRangeText: (_current, total) => `de ${total} páginas`,
          pageSizes: [10, 20, 50],
          totalItems: 250,
        }),
      ) +
      '</main>',
  );
  await page.addStyleTag({ path: require.resolve('@carbon/styles/css/styles.css') });
  await page.addStyleTag({ content: sharedStyles.css });
  await page.addStyleTag({ content: 'body{margin:0}main{padding:16px}' });
  for (const width of [320, 700, 768, 1440]) {
    await page.setViewportSize({ width, height: 400 });
    for (const always of [
      page.getByText('1–10 de 250 elementos'),
      page.locator('.cds--pagination__button--backward'),
      page.locator('.cds--pagination__button--forward'),
    ]) {
      await expect(always, `at ${width}px`).toBeInViewport({ ratio: 1 });
    }
    // The size and the number of the page are chosen where there is room for them.
    await expect(page.locator('select').filter({ visible: true }), `at ${width}px`).toHaveCount(width > 704 ? 2 : 0);
  }
});

async function createCarbonStyleFixture(t, app, stylesheet) {
  const fixture = await mkdtemp(path.join(tmpdir(), app + '-'));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const workspace = path.join(repositoryRoot, 'packages/apps', app);
  const config = loadConfig(workspace, 'rspack.config.js');
  const outputPath = path.join(fixture, 'dist');
  await writeFile(
    path.join(fixture, 'entry.js'),
    `import styles from ${JSON.stringify(path.join(workspace, stylesheet))};
window.fixtureStyles = styles;`,
  );
  await compile(
    {
      context: workspace,
      mode: config.mode,
      entry: path.join(fixture, 'entry.js'),
      output: {
        ...config.output,
        path: outputPath,
        filename: 'styles.js',
        publicPath: '',
      },
      module: config.module,
      resolve: config.resolve,
      optimization: config.optimization,
      plugins: config.plugins.filter((plugin) => plugin instanceof rspack.CssExtractRspackPlugin),
      devtool: false,
      performance: false,
    },
    rspack,
  );
  const context = await browser.newContext({ offline: true });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.setContent('<main id="fixture"></main>');
  await page.addStyleTag({
    path: require.resolve('@carbon/styles/css/styles.css'),
  });
  for (const asset of (await readdir(outputPath)).filter((file) => file.endsWith('.css'))) {
    await page.addStyleTag({ path: path.join(outputPath, asset) });
  }
  await page.addScriptTag({ path: path.join(outputPath, 'styles.js') });
  return { page, styles: await page.evaluate(() => window.fixtureStyles) };
}

test('appointment search and actions fill the toolbar with or without a selection', async (t) => {
  const { page, styles } = await createCarbonStyleFixture(
    t,
    'esm-appointments-app',
    'src/appointments/common-components/appointments-table.scss',
  );
  const { createElement: h } = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { Button, Layer, Search } = require('@carbon/react');
  const { Download } = require('@carbon/react/icons');
  // The clinical type scale can make a small button taller than a Carbon search input.
  await page.addStyleTag({ content: '.cds--btn { line-height: 1.45 }' });
  for (const [width, size, selected, stacked] of [
    [920, 'sm', false, false],
    [560, 'sm', true, false],
    [768, 'lg', false, false],
    [360, 'sm', true, true],
    [320, 'lg', false, true],
  ]) {
    const markup = renderToStaticMarkup(
      h(
        Layer,
        { className: styles.container, style: { width } },
        h(
          'div',
          { className: styles.toolbar, id: 'toolbar' },
          h(Search, { className: styles.searchbar, id: 'search', labelText: 'Filtrar tabla', size }),
          selected && h(Button, { size }, 'Cambiar estado de citas'),
          h(Button, { kind: 'tertiary', renderIcon: Download, size }, 'Descargar'),
        ),
      ),
    );
    await page.locator('#fixture').evaluate((node, html) => {
      node.innerHTML = html;
    }, markup);
    const toolbar = await page.locator('#toolbar').boundingBox();
    let previous = await page.locator('#search').boundingBox();
    assert.equal(previous.x, toolbar.x);
    assert.equal(previous.y, toolbar.y, 'the search field starts level with the toolbar');
    assert.ok(previous.height >= (size === 'lg' ? 48 : 32), 'search retains its target size');
    const actions = page.locator('#toolbar > button');
    await expect(actions).toHaveCount(selected ? 2 : 1);
    for (const button of await actions.all()) {
      const box = await button.boundingBox();
      if (stacked) {
        assert.equal(box.y, previous.y + previous.height, 'narrow controls stack without gaps');
        assert.equal(box.width, toolbar.width);
      } else {
        assert.equal(box.x, previous.x + previous.width, 'adjacent controls have no gap');
        assert.equal(box.y, previous.y);
        assert.equal(box.height, previous.height);
      }
      previous = box;
    }
    assert.equal(previous.x + previous.width, toolbar.x + toolbar.width, 'download reaches the table edge');
  }
});

test('arrival instructions fit above the patient even in a short workspace', async (t) => {
  const { page, styles } = await createCarbonStyleFixture(
    t,
    'esm-patient-chart-app',
    'src/visit/visit-form/visit-form.scss',
  );
  const { createElement: h } = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { Button, ButtonSet, Form, InlineNotification, Stack } = require('@carbon/react');
  const subtitle = 'El paciente pasará a la cola de triaje.';
  const markup = renderToStaticMarkup(
    h(
      Form,
      { className: styles.form },
      h(InlineNotification, {
        className: styles.workspaceDescription,
        hideCloseButton: true,
        kind: 'info',
        lowContrast: true,
        title: 'Revise los datos de la atención',
        subtitle,
      }),
      h(
        'fieldset',
        { className: styles.persistedVisitFields },
        h('div', { id: 'patient', style: { height: 240 } }, 'Paciente de prueba'),
        h(
          Stack,
          { className: styles.container },
          h(
            'section',
            null,
            h('div', { className: styles.sectionTitle }, 'UPSS de atención'),
            h('div', { className: styles.sectionField }, 'UPSS - CONSULTA EXTERNA'),
          ),
        ),
      ),
      h(
        ButtonSet,
        { className: styles.buttonSet },
        h(Button, { className: styles.button, kind: 'secondary' }, 'Descartar'),
        h(Button, { className: styles.button }, 'Iniciar consulta'),
      ),
    ),
  );
  await page.locator('#fixture').evaluate((node, html) => {
    node.innerHTML = html;
    node.style.height = '200px';
  }, markup);
  const containment = await page
    .locator('fieldset .cds--stack-vertical')
    .evaluate((node) => getComputedStyle(node).containerType);
  assert.equal(containment, 'normal', 'a size container left this form empty when it was opened from the pharmacy');
  for (const [viewport, width] of [
    [1728, 515],
    [768, 768],
    [768, 320],
    [320, 320],
  ]) {
    await page.setViewportSize({ width: viewport, height: 640 });
    await page.locator('#fixture').evaluate((node, width) => {
      node.style.width = width + 'px';
      node.className = innerWidth < 1024 ? 'omrs-breakpoint-lt-desktop' : '';
    }, width);
    const form = await page.locator('form').boundingBox();
    const notice = await page.locator('.cds--inline-notification').boundingBox();
    const text = await page.getByText(subtitle, { exact: true }).boundingBox();
    const patient = await page.locator('#patient').boundingBox();
    assert.ok(notice.x > form.x, 'the instructions are inset');
    assert.equal(notice.x - form.x, form.x + form.width - notice.x - notice.width, 'both margins match');
    assert.ok(text.y + text.height < notice.y + notice.height, 'the full subtitle fits inside the notice');
    assert.ok(notice.y + notice.height < patient.y, 'the patient header clears the instructions');
    assert.ok(await page.locator('form').evaluate((node) => node.scrollWidth <= node.clientWidth));
  }
});

test('visit date and time fit the workspace and keep validation readable', async (t) => {
  const { page, styles } = await createCarbonStyleFixture(
    t,
    'esm-patient-chart-app',
    'src/visit/visit-form/visit-form.scss',
  );
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { DatePicker, DatePickerInput, TimePicker, TimePickerSelect, SelectItem } = require('@carbon/react');
  const element = React.createElement;
  const error = 'Enter a valid time in hh:mm format (01:00 to 12:59)';
  const markup = renderToStaticMarkup(
    element(
      'div',
      { className: styles.container },
      element(
        'section',
        { className: styles.dateTimeField },
        element('h1', { className: styles.sectionTitle }, 'Fecha y hora de inicio de consulta'),
        element(
          'div',
          { className: styles.dateTimeSection + ' ' + styles.sectionField },
          element(
            DatePicker,
            { className: styles.datePicker, datePickerType: 'single' },
            element(DatePickerInput, {
              id: 'date',
              labelText: 'Fecha *',
              placeholder: 'dd/mm/yyyy',
              style: { inlineSize: '100%' },
            }),
          ),
          element(
            'div',
            { className: styles.timePickerContainer },
            element(
              TimePicker,
              {
                className: styles.timePicker,
                id: 'time',
                labelText: 'Hora *',
                invalid: true,
                invalidText: error,
              },
              element(
                TimePickerSelect,
                { id: 'period', 'aria-label': 'AM/PM' },
                element(SelectItem, { value: 'AM', text: 'AM' }),
                element(SelectItem, { value: 'PM', text: 'PM' }),
              ),
            ),
          ),
        ),
      ),
      element(
        'section',
        null,
        element('h1', { className: styles.sectionTitle, id: 'place-name' }, 'UPSS de atención *'),
        element('p', { className: styles.sectionField, id: 'place' }, 'UPSS - HOSPITALIZACIÓN'),
      ),
    ),
  );
  await page.locator('#fixture').evaluate((node, html) => {
    node.innerHTML = html;
  }, markup);
  for (const [viewport, width, breakpoints] of [
    [1280, 280, ''],
    [1280, 460, ''],
    [768, 620, 'omrs-breakpoint-lt-desktop'],
    [390, 390, 'omrs-breakpoint-lt-desktop omrs-breakpoint-lt-tablet'],
    [320, 280, 'omrs-breakpoint-lt-desktop omrs-breakpoint-lt-tablet'],
  ]) {
    await page.setViewportSize({ width: viewport, height: 800 });
    await page.locator('#fixture').evaluate(
      (node, state) => {
        node.style.width = state.width + 'px';
        node.className = state.breakpoints;
      },
      { width, breakpoints },
    );
    const placeName = await page.locator('#place-name').boundingBox();
    const place = await page.locator('#place').boundingBox();
    if (width === 620) assert.ok(place.x >= placeName.x + placeName.width, 'a tablet has the name beside the field');
    else assert.ok(place.y >= placeName.y + placeName.height, 'the name of a field goes over it');
    const date = await page.locator('#date').boundingBox();
    const time = await page.locator('#time').boundingBox();
    const period = await page.locator('#period').boundingBox();
    const arrow = await page.locator('#period + .cds--select__arrow').boundingBox();
    assert.ok(arrow.x >= period.x && arrow.x + arrow.width <= period.x + period.width, 'AM/PM contains its arrow');
    if (width < 460) assert.ok(time.y >= date.y + date.height + 16, 'narrow workspace stacks fields');
    else {
      assert.ok(Math.abs(date.y - time.y) < 1, 'date and time inputs align');
      assert.ok(time.x >= date.x + date.width + 16, 'fields have a clear gap');
    }
    assert.ok(Math.abs(time.y - period.y) < 1, 'AM/PM aligns with the time input');
    assert.ok(
      await page.locator('#fixture').evaluate((node) => node.scrollWidth <= node.clientWidth),
      'no horizontal overflow',
    );
    const message = page.getByText(error, { exact: true });
    await expect(message).toBeVisible();
    const box = await message.boundingBox();
    assert.ok(box.height > 0 && box.width > 100, 'time validation is not clipped or squeezed');
  }
});

test('clinical panels keep milestone details and native time controls readable beside an open form', async (t) => {
  const fixture = await mkdtemp(path.join(tmpdir(), 'clinical-panel-layout-'));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const workspace = path.join(repositoryRoot, 'packages/apps/esm-crecimiento-desarrollo-app');
  const config = loadConfig(workspace, 'rspack.config.js');
  const outputPath = path.join(fixture, 'dist');
  const owners = {
    milestone:
      'apps/esm-crecimiento-desarrollo-app/src/well-child-care/components/test-peruano/tped-reference-widget.scss',
    dashboard: 'libs/esm-patient-common-lib/src/tabbed-dashboard/tabbed-dashboard.scss',
    date: 'libs/esm-form-engine-lib/src/components/inputs/date/date.scss',
  };
  await writeFile(
    path.join(fixture, 'entry.js'),
    Object.entries(owners)
      .map(([name, file]) => `import ${name} from ${JSON.stringify(path.join(repositoryRoot, 'packages', file))};`)
      .join('\n') + '\nwindow.clinicalPanelStyles = { milestone, dashboard, date };',
  );
  await compile(
    {
      context: workspace,
      mode: config.mode,
      entry: path.join(fixture, 'entry.js'),
      output: {
        ...config.output,
        path: outputPath,
        filename: 'styles.js',
        publicPath: '',
      },
      module: config.module,
      resolve: config.resolve,
      optimization: config.optimization,
      plugins: config.plugins.filter((plugin) => plugin instanceof rspack.CssExtractRspackPlugin),
      devtool: false,
      performance: false,
    },
    rspack,
  );
  const context = await browser.newContext({ offline: true, locale: 'es-PE' });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.setContent('<main id="dashboard"></main><form id="form"></form>');
  await page.addStyleTag({
    path: require.resolve('@carbon/styles/css/styles.css'),
  });
  for (const asset of (await readdir(outputPath)).filter((file) => file.endsWith('.css'))) {
    await page.addStyleTag({ path: path.join(outputPath, asset) });
  }
  await page.addScriptTag({ path: path.join(outputPath, 'styles.js') });
  const { milestone, dashboard, date } = await page.evaluate(() => window.clinicalPanelStyles);
  const h = require('react').createElement;
  const { renderToStaticMarkup } = require('react-dom/server');
  const { TimePicker } = require('@carbon/react');
  await page.locator('#dashboard').evaluate(
    (node, html) => {
      node.innerHTML = html;
    },
    `<header class="${dashboard.desktopHeading}"><h4>Crecimiento y desarrollo</h4>` +
      `<p class="${dashboard.description}">Revise la información del niño y registre su control.</p></header>` +
      `<section class="${milestone.widget}"><header class="${milestone.widgetHeader}">` +
      '<div><h3>Test Peruano de Evaluación del Desarrollo</h3></div>' +
      `<div class="${milestone.ageSummary}"><span>Edad cronológica</span><strong>18 meses</strong></div></header>` +
      `<div class="${milestone.toolbar}"><div class="cds--select"><label>Columna enfocada<select><option>18 meses</option></select></label></div></div>` +
      `<section class="${milestone.detailPanel}"><h4>Sentado en el suelo, se para solo</h4>` +
      `<dl id="details" class="${milestone.detailList}">` +
      [
        ['Línea del desarrollo', 'Control de cabeza y tronco'],
        ['Edad del hito', '18 meses'],
        ['Evidencia', 'Observado'],
        ['Fuente', 'NTS 087, Anexo 9, página PDF 48'],
      ]
        .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`)
        .join('') +
      '</dl></section></section>',
  );
  await page.locator('#form').evaluate(
    (node, html) => {
      node.innerHTML = html;
    },
    renderToStaticMarkup(
      h(
        'div',
        { className: date.datetime },
        h(
          'div',
          { id: 'session-date-field', className: date.datePickerSpacing },
          h('label', { htmlFor: 'session-date' }, 'Fecha y hora de la sesión'),
          h('input', {
            id: 'session-date',
            type: 'date',
            defaultValue: '2026-10-11',
          }),
        ),
        h(
          'div',
          { id: 'session-time-field' },
          h(TimePicker, {
            id: 'session-time',
            className: date.timeInput,
            type: 'time',
            labelText: 'Hora',
            defaultValue: '15:04',
            invalid: true,
            invalidText: 'Revise la hora de la sesión.',
          }),
        ),
      ),
    ),
  );
  await page.addStyleTag({
    content:
      'body{margin:0}#dashboard,#form{margin:16px}#form label{display:block}#session-date{width:100%;height:40px}',
  });
  for (const [viewport, panelWidth] of [
    [1440, 200],
    [1440, 320],
    [1440, 480],
    [1440, 768],
    [420, 388],
  ]) {
    await page.setViewportSize({ width: viewport, height: 1000 });
    await page.locator('#dashboard').evaluate((node, width) => {
      node.style.width = `${width}px`;
    }, panelWidth);
    await page.locator('#form').evaluate((node, width) => {
      node.style.width = `${width}px`;
    }, panelWidth);
    const rows = await page.locator('#details > div').evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return {
          x: rect.x,
          y: rect.y,
          right: rect.right,
          bottom: rect.bottom,
          width: rect.width,
          overflow: node.scrollWidth > node.clientWidth,
        };
      }),
    );
    for (const [index, row] of rows.entries()) {
      assert.ok(row.width >= 150 && !row.overflow, `detail ${index} readable at panel width ${panelWidth}`);
      for (const other of rows.slice(index + 1)) {
        assert.ok(
          row.right <= other.x || other.right <= row.x || row.bottom <= other.y || other.bottom <= row.y,
          'milestone labels and values do not overlap',
        );
      }
    }
    for (const id of ['dashboard', 'form']) {
      assert.ok(
        await page.locator(`#${id}`).evaluate((node) => node.scrollWidth <= node.clientWidth),
        `${id} contains its content`,
      );
    }
    await expect(page.locator('#dashboard h4').first()).toHaveCSS('text-transform', 'none');
    await expect(page.locator('#dashboard header p')).toHaveCSS('text-transform', 'none');
    const input = await page.locator('#session-time').boundingBox();
    assert.ok(input.width >= 160, 'native time input has room for hours, minutes and locale-specific period');
    await expect(page.locator('#session-time')).toHaveValue('15:04');
    await expect(page.getByText('Revise la hora de la sesión.')).toBeVisible();
    if (panelWidth === 480) {
      const calendarField = await page.locator('#session-date-field').boundingBox();
      const timeField = await page.locator('#session-time-field').boundingBox();
      assert.ok(Math.abs(calendarField.y - timeField.y) <= 1, 'date and time share a row in a 480px form panel');
      assert.ok(calendarField.x + calendarField.width <= timeField.x, 'date and time remain separated');
    }
    if (panelWidth <= 320) {
      const calendar = await page.locator('#session-date').boundingBox();
      assert.ok(input.y >= calendar.y + calendar.height, 'narrow forms stack date and time');
    }

  }
});

test('chart dashboards preserve results spacing and contain wide tables at mobile widths', async (t) => {
  const fixture = await mkdtemp(path.join(tmpdir(), 'results-dashboard-spacing-'));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const workspace = path.join(repositoryRoot, 'packages/apps/esm-patient-chart-app');
  const config = loadConfig(workspace, 'rspack.config.js');
  const outputPath = path.join(fixture, 'dist');
  await writeFile(
    path.join(fixture, 'entry.js'),
    `import chart from ${JSON.stringify(path.join(workspace, 'src/patient-chart/chart-review/dashboard-view.scss'))};
import ${JSON.stringify(path.join(repositoryRoot, 'packages/libs/esm-patient-common-lib/src/tabbed-dashboard/tabbed-dashboard.scss'))};
window.chartStyles = chart;`,
  );
  await compile(
    {
      context: workspace,
      mode: config.mode,
      entry: path.join(fixture, 'entry.js'),
      output: { ...config.output, path: outputPath, filename: 'styles.js', publicPath: '' },
      module: config.module,
      resolve: config.resolve,
      optimization: config.optimization,
      plugins: config.plugins.filter((plugin) => plugin instanceof rspack.CssExtractRspackPlugin),
      devtool: false,
      performance: false,
    },
    rspack,
  );
  const context = await browser.newContext({ offline: true });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.setContent(
    '<div data-extension-slot-name="patient-chart-test-results-dashboard-slot" id="results"></div>' +
      '<div data-extension-slot-name="patient-chart-encounters-dashboard-slot" id="encounters"></div>' +
      '<main id="host"><div id="dashboard"><div id="extension"><div id="wrapper"><div>' +
      '<section class="cds--data-table-container"><div id="table-scroll" class="cds--data-table-content">' +
      '<table class="cds--data-table"><thead><tr>' +
      Array.from({ length: 9 }, (_, index) => `<th>Control prenatal ${index + 1}: fecha de atención</th>`).join('') +
      '</tr></thead><tbody><tr>' +
      Array.from({ length: 9 }, () => '<td>01/10/2026</td>').join('') +
      '</tr></tbody></table></div></section></div></div></div></div></main>',
  );
  await page.addStyleTag({ path: require.resolve('@carbon/styles/css/styles.css') });
  for (const asset of (await readdir(outputPath)).filter((file) => file.endsWith('.css'))) {
    await page.addStyleTag({ path: path.join(outputPath, asset) });
  }
  await page.addScriptTag({ path: path.join(outputPath, 'styles.js') });
  await page.addStyleTag({ content: 'body{margin:0}#host{overflow-x:auto}' });
  await page.evaluate(() => {
    document.getElementById('results').className = window.chartStyles.dashboard;
    document.getElementById('encounters').className = window.chartStyles.dashboard;
    for (const [id, name] of Object.entries({
      host: 'dashboardContainer',
      dashboard: 'dashboard',
      extension: 'extension',
      wrapper: 'extensionWrapper',
    })) {
      document.getElementById(id).className = window.chartStyles[name];
    }
  });
  await expect(page.locator('#results')).toHaveCSS('margin-top', '16px');
  await expect(page.locator('#encounters')).toHaveCSS('margin-top', '0px');

  for (const width of [1280, 768, 420, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate((mobile) => {
      document.body.classList.toggle('omrs-breakpoint-lt-tablet', mobile);
    }, width < 672);
    assert.ok(
      await page.locator('#host').evaluate((host) => host.scrollWidth <= host.clientWidth),
      `the chart host stays within its own width at ${width}px`,
    );
    assert.ok(
      await page.locator('#extension').evaluate((extension) => {
        const parent = extension.parentElement.getBoundingClientRect();
        return extension.getBoundingClientRect().right <= parent.right + 1;
      }),
      `the extension stays within its dashboard at ${width}px`,
    );
    if (width < 672) {
      assert.ok(
        await page.locator('#table-scroll').evaluate((content) => {
          content.scrollLeft = content.scrollWidth;
          return content.scrollWidth > content.clientWidth && content.scrollLeft > 0;
        }),
        'all table columns remain accessible through the table’s own horizontal scroll',
      );
    }
  }
});

test('workspace rail reserves desktop chart space without changing overlay or tablet layout', async (t) => {
  const fixture = await mkdtemp(path.join(tmpdir(), 'workspace-rail-'));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const workspace = path.join(repositoryRoot, 'packages/libs/esm-styleguide');
  const config = loadConfig(workspace, 'rspack.config.cjs');
  const outputPath = path.join(fixture, 'dist');
  const source = (file) => JSON.stringify(path.join(workspace, 'src', file));
  await writeFile(
    path.join(fixture, 'entry.js'),
    [
      `import ${source('components/_general.scss')};`,
      `import menu from ${source('workspaces2/workspace-windows-and-menu.module.scss')};`,
      `import rail from ${source('workspaces2/action-menu2/action-menu2.module.scss')};`,
      `import windows from ${source('workspaces2/workspace2.module.scss')};`,
      'window.layoutStyles = { menu, rail, windows };',
    ].join('\n'),
  );
  await compile(
    {
      context: workspace,
      mode: config.mode,
      entry: path.join(fixture, 'entry.js'),
      output: {
        ...config.output,
        path: outputPath,
        filename: 'styles.js',
        publicPath: '',
      },
      module: config.module,
      resolve: config.resolve,
      optimization: config.optimization,
      plugins: config.plugins.filter((plugin) => plugin instanceof rspack.CssExtractRspackPlugin),
      devtool: false,
      performance: false,
    },
    rspack,
  );
  const context = await browser.newContext({ offline: true });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.setContent(
    '<div id="omrs-top-nav-app-container"></div><div id="omrs-left-nav-container"></div>' +
      '<div id="omrs-workspaces-container"><div id="menu"><div id="windows"></div>' +
      '<aside id="rail"><div id="sideRail"><div id="actions"><div id="slot"><button aria-label="Forms" style="width:40px"></button></div></div></div></aside>' +
      '</div></div>' +
      '<div id="omrs-apps-container"><main><header>Test chart</header><section>Chart content</section></main></div>',
  );
  for (const asset of (await readdir(outputPath)).filter((file) => file.endsWith('.css'))) {
    await page.addStyleTag({ path: path.join(outputPath, asset) });
  }
  await page.addScriptTag({ path: path.join(outputPath, 'styles.js') });
  await page.addStyleTag({
    content:
      'body{margin:0;--omrs-navbar-height:48px}*{box-sizing:border-box}main{min-height:1200px}' +
      ':where(#actions,#slot){box-sizing:content-box}',
  });
  await page.evaluate(() => {
    const { menu, rail } = window.layoutStyles;
    document.querySelector('#menu').className = menu.workspaceWindowsAndMenuContainer;
    document.querySelector('#windows').className = menu.workspaceWindowsContainer;
    document.querySelector('#rail').className = rail.sideRailVisible;
    document.querySelector('#sideRail').className = rail.sideRail;
    document.querySelector('#actions').className = rail.container;
    document.querySelector('#slot').className = rail.container;
  });
  for (const [width, height] of [
    [1920, 1080],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height });
    for (const direction of ['ltr', 'rtl']) {
      await page.evaluate((dir) => {
        document.documentElement.dir = dir;
        document.body.className = 'omrs-breakpoint-gt-tablet';
      }, direction);
      const app = await page.locator('#omrs-apps-container').boundingBox();
      const rail = await page.locator('#rail').boundingBox();
      assert.equal(rail.width, 48);
      assert.equal((await page.locator('#actions').boundingBox()).width, 48, 'the rail border stays inside its width');
      assert.equal((await page.locator('#slot').boundingBox()).width, 47, 'the slot does not repeat the rail border');
      const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.equal(pageWidth, width, `${width} ${direction}: the rail must not widen the page`);
      assert.equal(app.width, width - rail.width, `${width} ${direction}: chart must reserve the rail`);
      assert.ok(direction === 'ltr' ? app.x + app.width <= rail.x : rail.x + rail.width <= app.x);
      await page.evaluate(() => {
        const { windows } = window.layoutStyles;
        document.querySelector('#windows').innerHTML =
          `<div class="${windows.workspaceOuterContainer} ${windows.narrowWorkspace}"><div class="${windows.workspaceSpacer}"></div></div>`;
      });
      assert.equal((await page.locator('#omrs-apps-container').boundingBox()).width, width - 48 - 420);
      await page.evaluate(() => {
        document.querySelector('#windows').replaceChildren();
      });
    }
    await page.evaluate(() => {
      document.querySelector('#rail').className = window.layoutStyles.rail.sideRailHidden;
    });
    assert.equal((await page.locator('#omrs-apps-container').boundingBox()).width, width);
    await page.evaluate(() => {
      document.querySelector('#rail').className = window.layoutStyles.rail.sideRailVisible;
      document.querySelector('#menu').classList.add(window.layoutStyles.menu.overlay);
    });
    assert.equal((await page.locator('#omrs-apps-container').boundingBox()).width, width);
    await page.evaluate(() => {
      document.querySelector('#menu').classList.remove(window.layoutStyles.menu.overlay);
    });
  }
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.evaluate(() => {
    document.body.className = 'omrs-breakpoint-lt-desktop';
  });
  assert.equal((await page.locator('#omrs-apps-container').boundingBox()).width, 768);
  await expect(page.locator('#sideRail')).toHaveCSS('position', 'fixed');
  const bottomRail = await page.locator('#sideRail').boundingBox();
  assert.equal(bottomRail.y + bottomRail.height, 1024);
});

test('shared styles declare the Carbon colors that the apps read and keep page titles and actions inside their header', async (t) => {
  const fixture = await mkdtemp(path.join(tmpdir(), 'shared-styles-'));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const workspace = path.join(repositoryRoot, 'packages/libs/esm-styleguide');
  const config = loadConfig(workspace, 'rspack.config.cjs');
  const outputPath = path.join(fixture, 'dist');
  const source = (file) => JSON.stringify(path.join(workspace, 'src', file));
  await writeFile(
    path.join(fixture, 'entry.js'),
    `import ${source('_all.scss')};
import header from ${source('page-header/page-header.module.scss')};
window.headerStyles = header;`,
  );
  await compile(
    {
      context: workspace,
      mode: config.mode,
      entry: path.join(fixture, 'entry.js'),
      output: { ...config.output, path: outputPath, filename: 'styles.js', publicPath: '' },
      module: config.module,
      resolve: config.resolve,
      optimization: config.optimization,
      plugins: config.plugins.filter((plugin) => plugin instanceof rspack.CssExtractRspackPlugin),
      devtool: false,
      performance: false,
    },
    rspack,
  );
  const context = await browser.newContext({ offline: true });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.setContent(
    '<div id="omrs-apps-container"><main style="display: grid; flex: 1">' +
      '<div id="header"><div id="content"><svg width="80" height="80"></svg>' +
      '<div id="labels"><p>SIHSALUS</p><h1 id="title">Monitoreo y seguimiento de casos</h1></div></div>' +
      '<button class="cds--btn cds--btn--primary" id="action" type="button">Agregar seguimiento</button></div>' +
      '<div class="cds--tabs"><button class="cds--tabs__nav-item cds--tabs__nav-item--selected" id="line-tab"></button></div>' +
      '<div class="cds--tabs cds--tabs--contained">' +
      '<button class="cds--tabs__nav-item cds--tabs__nav-item--selected" id="contained-tab"></button></div>' +
      '<div class="cds--btn-set" id="buttons" style="padding: 0 16px"><button class="cds--btn cds--btn--secondary">Cancelar</button>' +
      '<button class="cds--btn cds--btn--primary">Guardar</button></div></main></div>' +
      '<div class="omrs-snackbars-container"><div>Paciente registrado</div></div>',
  );
  for (const asset of (await readdir(outputPath)).filter((file) => file.endsWith('.css'))) {
    await page.addStyleTag({ path: path.join(outputPath, asset) });
  }
  await page.addScriptTag({ path: path.join(outputPath, 'styles.js') });

  // A token without a value drops the whole declaration, so a border, a
  // background or a focus outline disappears without any error.
  const uses = new Map();
  for await (const file of glob('packages/{apps,libs,templates}/*/src/**/*.{scss,css,ts,tsx}', {
    cwd: repositoryRoot,
  })) {
    for (const [, token] of (await readFile(path.join(repositoryRoot, file), 'utf8')).matchAll(
      /var\((--cds-[\w-]+)\)/g,
    )) {
      if (!uses.has(token)) uses.set(token, file);
    }
  }
  assert.ok(uses.size > 0, 'the apps read Carbon tokens');
  const missing = await page.evaluate(
    (tokens) => {
      const root = getComputedStyle(document.documentElement);
      return tokens.filter((token) => !root.getPropertyValue(token).trim());
    },
    [...uses.keys()],
  );
  assert.deepEqual(
    missing.map((token) => `${token} in ${uses.get(token)}`),
    [],
  );

  await page.evaluate(() => {
    const { headerStyles } = window;
    document.getElementById('header').className = headerStyles.pageHeader;
    document.getElementById('content').className = headerStyles.pageHeaderContent;
    document.getElementById('labels').className = headerStyles.pageLabels;
    document.getElementById('title').className = headerStyles.pageName;
    document.documentElement.style.setProperty('--brand-03', 'rgb(1, 2, 3)');
  });
  await expect(page.locator('#line-tab')).toHaveCSS('border-block-end-color', 'rgb(1, 2, 3)');
  await expect(page.locator('#contained-tab')).toHaveCSS('box-shadow', /rgb\(1, 2, 3\)/);
  for (const [width, breakpoint] of [
    [320, 'omrs-breakpoint-lt-tablet omrs-breakpoint-lt-desktop'],
    [820, 'omrs-breakpoint-lt-desktop'],
    [1440, 'omrs-breakpoint-gt-tablet'],
  ]) {
    await page.setViewportSize({ width, height: 700 });
    await page.evaluate((className) => {
      document.body.className = className;
    }, breakpoint);
    const box = await page.locator('#header').boundingBox();
    // One row where everything fits. On a tablet it depends on the font: a second row is fine, a cut name is not.
    assert.ok(box.height >= 96 && (width < 1440 || box.height === 96), `header height at ${width}px: ${box.height}`);
    for (const label of await page.locator('#labels > *').all()) {
      const text = await label.boundingBox();
      assert.ok(
        text.y >= box.y + 8 && text.y + text.height <= box.y + box.height - 8,
        `the title keeps its distance from the header edges at ${width}px: ${JSON.stringify({ box, text })}`,
      );
      assert.ok(text.x + text.width <= width, `the title fits at ${width}px`);
    }
    const title = await page.locator('#content').boundingBox();
    const action = await page.locator('#action').boundingBox();
    assert.ok(
      action.x >= 16 && action.x + action.width <= width - 16 && action.y + action.height <= box.y + box.height - 8,
      `the action fits in the header at ${width}px: ${JSON.stringify({ box, action })}`,
    );
    assert.ok(
      action.y >= title.y + title.height || action.x >= title.x + title.width,
      `the action does not cover the title at ${width}px: ${JSON.stringify({ title, action })}`,
    );
    for (const button of await page.locator('#buttons > button').all()) {
      const { x, width: buttonWidth } = await button.boundingBox();
      assert.ok(x >= 16 && x + buttonWidth <= width - 16, `the buttons of a form fit at ${width}px: ${x}+${buttonWidth}`);
    }
    const notices = await page.locator('.omrs-snackbars-container').boundingBox();
    assert.ok(notices.x >= 0 && notices.x + notices.width <= width, `the notices fit at ${width}px`);
  }

  await t.test('the space beside an offline notice does not block the arrival button', async () => {
    await page.setViewportSize({ width: 1280, height: 840 });
    await page.evaluate(() => {
      document.body.innerHTML =
        '<button id="start" style="position:fixed;right:32px;bottom:40px;padding:12px">Iniciar consulta</button>' +
        '<div class="omrs-inline-notifications-container"><div role="alert" style="padding:24px">' +
        'Modo sin conexión no disponible<button id="dismiss">Cerrar</button></div></div>';
    });
    const start = page.locator('#start');
    const notice = page.getByRole('alert');
    const button = await start.boundingBox();
    const host = await page.locator('.omrs-inline-notifications-container').boundingBox();
    assert.ok(button.y >= host.y && button.y + button.height <= host.y + host.height);
    assert.ok((await notice.boundingBox()).width < button.x);
    await start.click({ trial: true, timeout: 2000 });
    await page.locator('#dismiss').click({ trial: true, timeout: 2000 });
  });
});

test('mobile workspace actions stay above the intrinsic action menu when labels wrap or change', async (t) => {
  const fixture = await mkdtemp(path.join(tmpdir(), 'mobile-workspace-menu-'));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const workspace = path.join(repositoryRoot, 'packages/libs/esm-styleguide');
  const config = loadConfig(workspace, 'rspack.config.cjs');
  const outputPath = path.join(fixture, 'dist');
  const source = (file) => JSON.stringify(path.join(workspace, 'src', file));
  const stubs = path.join(fixture, 'context.jsx');
  const windowFixture = path.join(fixture, 'window.jsx');
  await writeFile(
    stubs,
    `import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { Document } from '@carbon/react/icons';
import HelpMenu from ${JSON.stringify(path.join(repositoryRoot, 'packages/apps/esm-help-menu-app/src/help-menu/help.component.tsx'))};
import HelpMenuPopup from ${JSON.stringify(path.join(repositoryRoot, 'packages/apps/esm-help-menu-app/src/help-menu/help-popup.component.tsx'))};
export { showModal } from ${source('modals')};
export const reportError = error => { throw new Error(String(error)); };
export const userCanLaunch = () => true;
const modalRoots = new Map();
export function getModalRegistration(name) {
  if (name !== 'help-menu-modal') return null;
  return { load: async () => ({
    bootstrap: async () => {},
    mount: async props => {
      const root = createRoot(props.domElement);
      modalRoots.set(props.domElement, root);
      root.render(<HelpMenuPopup close={props.close} />);
    },
    unmount: async props => { modalRoots.get(props.domElement)?.unmount(); modalRoots.delete(props.domElement); },
  }) };
}
import { ActionMenuButton2 } from ${source('workspaces2/action-menu2/action-menu-button2.component')};
export const ComponentContext = React.createContext({});
export const WorkspaceContext = React.createContext({});
export const useWorkspace2Context = () => React.useContext(WorkspaceContext);
export const isDesktop = layout => layout === 'small-desktop';
export function useLayoutType() {
  const read = () => innerWidth >= 1024 ? 'small-desktop' : 'phone';
  const [layout, setLayout] = useState(read);
  useEffect(() => { const update = () => setLayout(read()); addEventListener('resize', update);
    return () => removeEventListener('resize', update); }, []);
  return layout;
}
export const useSession = () => ({ authenticated: true, user: {} });
export const useAssignedExtensions = () => [{ id: 'qa-help' }];
export const userHasAccess = () => true;
export const subscribeOpenmrsEvent = () => () => {};
export const getCoreTranslation = key => key;
export { Close as CloseIcon, UserAvatar as UserAvatarIcon } from '@carbon/react/icons';
export const useOnClickOutside = () => React.useRef(null);
export const ArrowRightIcon = () => null;
export const closeWorkspaceGroup2 = () => {};
export const launchWorkspace2 = () => {};
const listeners = new Set();
const group = { name: 'test-group', moduleName: 'test-app', overlay: false };
let state = {
  openedGroup: { groupName: group.name, props: {} },
  openedWindows: [{ windowName: 'test-window', openedWorkspaces: [{ workspaceName: 'test-workspace', uuid: 'test' }] }],
  registeredGroupsByName: { [group.name]: group },
  registeredWindowsByName: { 'test-window': { name: 'test-window', group: group.name, icon: () => null } },
  registeredWorkspacesByName: { 'test-workspace': { window: 'test-window' } },
  workspaceTitleByWorkspaceName: { 'test-workspace': 'Antecedentes' },
  setWorkspaceTitle() {}, setHasUnsavedChanges() {}, setWindowMaximized() {}, hideWindow() {},

};
export const useWorkspace2Store = () => useSyncExternalStore(
  listener => { listeners.add(listener); return () => listeners.delete(listener); }, () => state);
export function updateFixture(options) {
  const groupName = options.groupName ?? state.openedGroup?.groupName ?? group.name;
  state = { ...state,
    openedGroup: options.closed ? null : { groupName, props: {} },
    registeredGroupsByName: { [groupName]: { ...group, name: groupName, overlay: options.overlay ?? false } },
    openedWindows: [{ ...state.openedWindows[0], maximized: options.maximized ?? false,
      props: { isRootWorkspace: options.root !== false } }],
    registeredWindowsByName: { 'test-window': { ...state.registeredWindowsByName['test-window'],
      group: groupName, showActionMenu: options.menu !== false } },
  };
  listeners.forEach(listener => listener());
}
export function ExtensionSlot({ name }) {
  if (name === 'user-panel-slot') return <HelpMenu />;
  if (name === 'user-panel-bottom-slot') return null;
  if (name === 'help-menu-slot') return <a href="#qa-help">Ayuda de la fixture QA aislada</a>;
  return <>{['Resumen de consulta', 'Formularios clínicos', 'Canasta de órdenes', 'Lista de tareas', 'Ver FUAs del paciente'].map(label =>
    <div key={label}><ActionMenuButton2 label={label} icon={() => <Document size={16} />}
      workspaceToLaunch={{ workspaceName: 'test-workspace' }} /></div>)}</>;
}`,
  );
  await writeFile(
    windowFixture,
    `import React from 'react';
import { Button, ButtonSet } from '@carbon/react';
import { Workspace2 } from ${source('workspaces2/workspace2.component')};
import { WorkspaceContext } from './context.jsx';
import form from ${JSON.stringify(path.join(repositoryRoot, 'packages/apps/esm-patient-conditions-app/src/conditions/conditions-form.scss'))};
export default function Window({ showActionMenu, openedWindow }) {
  return <WorkspaceContext.Provider value={{ workspaceName: 'test-workspace',
    isRootWorkspace: openedWindow.props?.isRootWorkspace !== false, showActionMenu }}>
    <Workspace2 title="Fixture QA local aislada"><form className={form.form} onSubmit={event => {
      event.preventDefault(); window.saved = (window.saved ?? 0) + 1;
    }}><div className={form.formContent} id="fields"><div style={{height:1200}}>Fixture de diseño local, sin pacientes ni conexión</div></div>
      <footer className={form.formActions}><ButtonSet>
        <Button kind="secondary" className={form.button}>Cancelar</Button>
        <Button type="submit" className={form.button}>Guardar y cerrar</Button>
      </ButtonSet></footer>
    </form></Workspace2>
  </WorkspaceContext.Provider>;
}`,
  );
  await writeFile(
    path.join(fixture, 'entry.js'),
    `import React from 'react';
import { createRoot } from 'react-dom/client';
import { Header, HeaderGlobalBar } from '@carbon/react';
import UserMenuButton from ${JSON.stringify(path.join(repositoryRoot, 'packages/apps/esm-primary-navigation-app/src/components/navbar/user-menu-button.component.tsx'))};
import ${source('_all.scss')};
import { setupModals, showModal } from ${source('modals')};
window.openHelpModal = () => showModal('help-menu-modal', { size: 'sm' });
function NavigationFixture() {
  const [active, setActive] = React.useState(false);
  return React.createElement(Header, { 'aria-label': 'QA local aislada' },
    React.createElement('span', { style: {color:'white',padding:16} }, 'QA local aislada'),
    React.createElement(HeaderGlobalBar, {}, React.createElement(UserMenuButton, {
      isActivePanel: () => active, togglePanel: () => setActive(value => !value), hidePanel: () => () => setActive(false),
    })));
}
import { renderWorkspaceWindowsAndMenu } from ${source('workspaces2/workspace-windows-and-menu.component')};
import { updateFixture } from './context.jsx';
window.updateFixture = updateFixture;
renderWorkspaceWindowsAndMenu(document.getElementById('omrs-workspaces-container'));
createRoot(document.getElementById('omrs-top-nav-app-container')).render(React.createElement(NavigationFixture));
setupModals(document.getElementById('omrs-modals-container'));`,
  );
  await compile(
    {
      context: workspace,
      mode: config.mode,
      entry: path.join(fixture, 'entry.js'),
      output: {
        ...config.output,
        path: outputPath,
        filename: 'fixture.js',
        publicPath: '',
      },
      module: {
        rules: config.module.rules.map((rule) => ({
          ...rule,
          use: Array.isArray(rule.use)
            ? rule.use.map((loader) =>
                loader.loader === 'css-loader'
                  ? {
                      ...loader,
                      options: {
                        ...loader.options,
                        modules: {
                          ...loader.options.modules,
                          auto: (resource) =>
                            /\.module\.scss$|conditions-form\.scss$|help(?:-popup)?\.styles\.scss$|(?:navbar|user-menu-panel)\.scss$/.test(resource),
                        },
                      },
                    }
                  : loader,
              )
            : rule.use,
        })),
      },
      resolve: {
        ...config.resolve,
        modules: [path.join(repositoryRoot, 'node_modules'), 'node_modules'],
        alias: {
          '@openmrs/esm-framework$': stubs,
          '@openmrs/esm-extensions$': stubs,
          '@openmrs/esm-error-handling$': stubs,
          '../access$': stubs,
          '@openmrs/esm-react-utils$': stubs,
          '@openmrs/esm-api$': stubs,
          '@openmrs/esm-emr-api$': stubs,
          '@openmrs/esm-translations$': stubs,
          './workspace2$': stubs,
          '../workspace2$': stubs,
          '../icons$': stubs,
          '../../icons$': stubs,
          './active-workspace-window.component$': windowFixture,
        },
      },
      optimization: config.optimization,
      plugins: config.plugins.filter((plugin) => plugin instanceof rspack.CssExtractRspackPlugin),
      devtool: false,
      performance: false,
    },
    rspack,
  );
  const context = await browser.newContext({
    offline: true,
    viewport: { width: 420, height: 900 },
  });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.setContent(
    '<div id="omrs-top-nav-app-container">QA local aislada · barra móvil</div><div id="omrs-left-nav-container"></div>' +
      '<div id="omrs-workspaces-container"></div><div id="omrs-apps-container"></div>' +
      '<div id="omrs-modals-container" class="omrs-modals-container" style="visibility:hidden"></div>',
  );
  for (const asset of (await readdir(outputPath)).filter((file) => file.endsWith('.css'))) {
    await page.addStyleTag({ path: path.join(outputPath, asset) });
  }
  await page.addStyleTag({
    content: 'body{margin:0;--omrs-navbar-height:48px}*{box-sizing:border-box}',
  });
  await page.evaluate(() => {
    document.body.className = 'omrs-breakpoint-lt-desktop';
  });
  const originalBottomNavHeight = await page
    .locator('html')
    .evaluate((node) => getComputedStyle(node).getPropertyValue('--bottom-nav-height'));
  await page.addScriptTag({ path: path.join(outputPath, 'fixture.js') });
  const save = page.getByRole('button', { name: 'Guardar y cerrar' });
  const rail = page.locator('aside > div');
  const assertAccessible = async (description) => {
    await expect(save).toBeInViewport({ ratio: 1 });
    await expect(async () => {
      const actions = await save.boundingBox();
      const menu = await rail.boundingBox();
      assert.ok(actions.y + actions.height <= menu.y + 1, `${description}: ${JSON.stringify({ actions, menu })}`);
    }).toPass({ timeout: 5000 });
    await save.click();
  };
  const help = page.getByRole('button', { name: 'Help menu', exact: true });
  await expect(help).not.toBeInViewport();
  const geometry = await rail.evaluate(node => [...node.querySelectorAll('button')].map(button => {
    const rect = button.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(button.lastElementChild);
    return { label: button.lastElementChild.textContent, left: rect.left, right: rect.right,
      text: [...range.getClientRects()].map(r => ({ left: r.left, right: r.right })),
      hit: button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.bottom - 4)) };
  }));
  assert.deepEqual(geometry.map(action => action.label), [
    'Resumen de consulta', 'Formularios clínicos', 'Canasta de órdenes', 'Lista de tareas', 'Ver FUAs del paciente',
  ]);
  for (const action of geometry) {
    assert.ok(action.left >= 0 && action.right <= 420, JSON.stringify(action));
    assert.ok(action.text.every(rect => rect.left >= action.left && rect.right <= action.right), JSON.stringify(action));
    assert.ok(action.hit, `action is covered: ${action.label}`);
  }
  await page.getByRole('button', { name: 'Ver FUAs del paciente', exact: true }).click();
  await page.getByRole('button', { name: 'My Account', exact: true }).click();
  await expect(help).toBeVisible();
  await help.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Help menu' })).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Ayuda de la fixture QA aislada' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Close', exact: true }).last()).toBeFocused();
  const dialogBox = await dialog.boundingBox();
  assert.ok(dialogBox.x >= 0 && dialogBox.x + dialogBox.width <= 420 &&
    dialogBox.y >= 0 && dialogBox.y + dialogBox.height <= 900, JSON.stringify(dialogBox));
  await expect(page.locator('#omrs-modals-container')).toHaveClass(/cds--modal.*is-visible/);
  await expect(page.locator('#omrs-modals-container')).toHaveCSS('opacity', '1');
  await page.evaluate(() => window.openHelpModal());
  await expect(page.locator('[role="dialog"]')).toHaveCount(2);
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(dialog.getByRole('button', { name: 'Close', exact: true }).last()).toBeFocused();
  // Carbon dismisses an open tooltip before the modal. The mobile Close icon
  // appears under the pointer left by My Account, so exercise that priority explicitly.
  await dialog.locator('.cds--modal-close').hover();
  await expect(dialog.getByRole('tooltip')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog.getByRole('tooltip')).toHaveCount(0);
  await expect(page.locator('[role="dialog"]')).toHaveCount(2);
  await dialog.getByRole('heading', { name: 'Help menu' }).hover();
  await expect(page.locator('[role="tooltip"][aria-hidden="false"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('[role="dialog"]')).toHaveCount(1);
  await expect(dialog).toBeVisible();
  await expect(page.locator('#omrs-modals-container')).toHaveClass(/is-visible/);

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('#omrs-modals-container')).not.toHaveClass(/is-visible/);
  await expect(help).toBeFocused();
  await page.getByRole('button', { name: 'My Account', exact: true }).click();
  await expect(help).not.toBeInViewport();
  await expect(save).toBeInViewport({ ratio: 1 });
  assert.equal(await save.evaluate(button => {
    const rect = button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(rect.right - 4, rect.y + rect.height / 2));
  }), true, 'help does not cover the workspace save action');
  await assertAccessible('save stays above wrapped menu');
  await page.locator('#fields').evaluate((node) => {
    node.scrollTop = node.scrollHeight;
  });
  await assertAccessible('scrolling fields preserves accessible actions');
  for (const options of [{ overlay: true }, { maximized: true }, { root: false }]) {
    await page.evaluate((options) => window.updateFixture(options), options);
    await assertAccessible('overlay, maximized and child workspaces reserve the actual menu');
  }
  await page.evaluate(() => {
    document.documentElement.dir = 'rtl';
    document.documentElement.lang = 'ar';
    window.updateFixture({});
  });
  await assertAccessible('RTL preserves accessible actions');
  const initialHeight = (await rail.boundingBox()).height;
  await page
    .getByRole('button', {
      name: 'Formularios clínicos',
      exact: true,
    })
    .locator('span')
    .last()
    .evaluate((node) => {
      node.textContent += ' y seguimiento de las tareas pendientes para el cierre de la consulta';
    });
  await expect(async () => assert.ok((await rail.boundingBox()).height > initialHeight)).toPass({ timeout: 5000 });
  await assertAccessible('dynamic labels update the reservation');
  await page.evaluate(() => window.updateFixture({ menu: false, groupName: 'second-group' }));
  await expect(rail).toHaveCount(0);
  await expect(page.locator('#omrs-workspaces-container > div')).toHaveCSS('--bottom-nav-height', '0px');
  await save.click();
  await page.evaluate(() => window.updateFixture({}));
  await assertAccessible('reopening the menu restores its measured height');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => {
    document.body.className = 'omrs-breakpoint-gt-tablet';
  });
  await expect(page.locator('#omrs-workspaces-container > div')).toHaveCSS('--bottom-nav-height', '0px');
  await expect(rail).toHaveCSS('position', 'static');
  await expect(help).not.toBeInViewport();
  await save.click();
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.evaluate(() => window.openHelpModal());
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Close', exact: true }).last()).toBeFocused();
    await dialog.getByRole('heading', { name: 'Help menu' }).hover();
    await expect(page.locator('[role="tooltip"][aria-hidden="false"]')).toHaveCount(0);
    const box = await dialog.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= 1000, JSON.stringify(box));
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('#omrs-modals-container')).not.toHaveClass(/is-visible/);
  }
  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.evaluate(() => {
      document.body.className = 'omrs-breakpoint-lt-desktop';
    });
    await assertAccessible('returning from desktop remeasures mobile and tablet menus');
  }
  assert.equal(await page.evaluate(() => window.saved), 12, 'all saves use ordinary pointer clicks');
  await expect(page.locator('html')).toHaveCSS('--bottom-nav-height', originalBottomNavHeight);
  assert.deepEqual(pageErrors, []);
});

before(async () => {
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
});

function loadConfig(workspace, configFile) {
  const originalDirectory = process.cwd();
  try {
    // The shared factory reads the consuming app's manifest and routes from cwd.
    process.chdir(workspace);
    return require(path.join(workspace, configFile))({}, { mode: 'production' });
  } finally {
    process.chdir(originalDirectory);
  }
}

async function compile(config, compilerFactory) {
  const compiler = compilerFactory(config);
  try {
    const stats = await new Promise((resolve, reject) => {
      compiler.run((error, result) => (error ? reject(error) : resolve(result)));
    });
    assert.ok(stats, 'The compiler must return compilation results');
    assert.equal(stats.hasErrors(), false, stats.toString({ all: false, errors: true }));
    return stats;
  } finally {
    await new Promise((resolve, reject) => {
      compiler.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

async function writeFixture(directory, extractCss) {
  // Apps scope ordinary .scss files; the styleguide and app shell scope .module.*.
  const suffix = extractCss ? '.module' : '';
  const files = {
    ['primary' + suffix + '.scss']: [
      '$spacing: 13px;',
      '.panel { padding: $spacing; > .action { color: rgb(12, 34, 56); } }',
      '.icon-label { margin-left: 11px; }',
      ':global(.style-contract-global) { border-top: 3px solid rgb(65, 43, 21); }',
    ].join('\n'),
    ['secondary' + suffix + '.scss']: '.panel { padding: 29px; }',
    ['plain' + suffix + '.css']: '.plain-css { letter-spacing: 3px; }',
    'entry.js': [
      "import primary from './primary" + suffix + ".scss';",
      "import secondary from './secondary" + suffix + ".scss';",
      "import plain from './plain" + suffix + ".css';",
      "document.getElementById('primary').className = primary.panel;",
      "document.getElementById('action').className = primary.action;",
      "document.getElementById('label').className = primary.iconLabel;",
      "document.getElementById('original-label').className = primary['icon-label'];",
      "document.getElementById('secondary').className = secondary.panel;",
      "document.getElementById('plain').className = plain.plainCss;",
      "document.getElementById('original-plain').className = plain['plain-css'];",
    ].join('\n'),
  };
  if (extractCss) {
    files['global.scss'] = '.style-contract-base { line-height: 23px; }';
    files['global.css'] = '.style-contract-plain-global { padding-bottom: 17px; }';
    files['openmrs-esm-styleguide.css'] = '.style-contract-framework { margin-bottom: 19px; }';
    files['entry.js'] =
      "import './global.scss';\nimport './global.css';\nimport './openmrs-esm-styleguide.css';\n" + files['entry.js'];
  }
  await Promise.all(Object.entries(files).map(([name, source]) => writeFile(path.join(directory, name), source)));
}

for (const owner of styleOwners) {
  test(owner.directory + ' preserves CSS/SCSS imports, scoping and rendered styles', { timeout: 30_000 }, async (t) => {
    const fixture = await mkdtemp(path.join(tmpdir(), 'sihsalus-style-contract-'));
    t.after(() => rm(fixture, { recursive: true, force: true }));
    const workspace = owner.appShell
      ? getAppShellPackageRoot()
      : path.join(repositoryRoot, 'packages', owner.directory);
    const config = owner.appShell ? getAppShellWebpackConfig() : loadConfig(workspace, owner.configFile);
    const outputPath = path.join(fixture, 'dist');
    await writeFixture(fixture, owner.extractCss);

    // Exercise the actual loader rules and minimizers, with a small DOM fixture
    // instead of the app's entry points and Module Federation container.
    const stats = await compile(
      {
        context: workspace,
        mode: config.mode,
        entry: path.join(fixture, 'entry.js'),
        output: {
          ...config.output,
          path: outputPath,
          filename: 'styles.js',
          publicPath: '',
        },
        module: config.module,
        resolve: config.resolve,
        optimization: config.optimization,
        plugins: config.plugins.filter(
          (plugin) => plugin instanceof rspack.CssExtractRspackPlugin || plugin instanceof MiniCssExtractPlugin,
        ),
        devtool: false,
        performance: false,
      },
      owner.appShell ? webpack : rspack,
    );

    const context = await browser.newContext({ offline: true });
    t.after(() => context.close());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setContent(
      '<section id="primary"><button id="action">Style fixture</button></section>' +
        '<span id="label">Label</span><section id="secondary">Second component</section>' +
        '<span id="original-label">Original SCSS name</span><span id="original-plain">Original CSS name</span>' +
        '<span id="plain">CSS fixture</span><div id="unscoped" class="panel">Unscoped</div>' +
        '<div id="global" class="style-contract-global">Global</div>' +
        '<div id="base" class="style-contract-base">Base styles</div>' +
        '<div id="plain-global" class="style-contract-plain-global">Global CSS</div>' +
        '<div id="framework" class="style-contract-framework">Framework CSS</div>',
    );

    const cssAssets = (await readdir(outputPath)).filter((file) => file.endsWith('.css'));
    if (owner.extractCss) {
      assert.ok(cssAssets.length > 0, 'The build must emit a CSS asset');
    }
    for (const asset of cssAssets) {
      await page.addStyleTag({ path: path.join(outputPath, asset) });
    }
    await page.addScriptTag({ path: path.join(outputPath, 'styles.js') });

    assert.deepEqual(errors, [], 'Compiled style imports must not throw in the browser');
    assert.equal(stats.hasWarnings(), false, stats.toString({ all: false, warnings: true }));
    await expect(page.locator('#primary')).toHaveCSS('padding-top', '13px');
    await expect(page.locator('#secondary')).toHaveCSS('padding-top', '29px');
    await expect(page.locator('#action')).toHaveCSS('color', 'rgb(12, 34, 56)');
    await expect(page.locator('#label')).toHaveCSS('margin-left', '11px');
    await expect(page.locator('#original-label')).toHaveCSS('margin-left', '11px');
    await expect(page.locator('#plain')).toHaveCSS('letter-spacing', '3px');
    await expect(page.locator('#original-plain')).toHaveCSS('letter-spacing', '3px');
    assert.equal(
      await page.locator('#label').getAttribute('class'),
      await page.locator('#original-label').getAttribute('class'),
    );
    assert.equal(
      await page.locator('#plain').getAttribute('class'),
      await page.locator('#original-plain').getAttribute('class'),
    );
    await expect(page.locator('#global')).toHaveCSS('border-top-width', '3px');
    await expect(page.locator('#global')).toHaveCSS('border-top-color', 'rgb(65, 43, 21)');
    await expect(page.locator('#unscoped')).toHaveCSS('padding-top', '0px');
    if (owner.extractCss) {
      await expect(page.locator('#base')).toHaveCSS('line-height', '23px');
      await expect(page.locator('#plain-global')).toHaveCSS('padding-bottom', '17px');
      await expect(page.locator('#framework')).toHaveCSS('margin-bottom', '19px');
    }
    assert.notEqual(
      await page.locator('#primary').getAttribute('class'),
      await page.locator('#secondary').getAttribute('class'),
      'Identically named classes in different components must remain isolated',
    );
  });
}

test('clinical form selectors cover the previous workspace and keep their last row and footer reachable', async (t) => {
  const fixture = await mkdtemp(path.join(tmpdir(), 'forms-selector-workspace-'));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const workspace = path.join(repositoryRoot, 'packages/libs/esm-styleguide');
  const config = loadConfig(workspace, 'rspack.config.cjs');
  const outputPath = path.join(fixture, 'dist');
  const source = (file) => JSON.stringify(path.join(workspace, 'src', file));
  const stubs = path.join(fixture, 'context.jsx');
  await writeFile(
    stubs,
    `import React, { useEffect, useState } from 'react';
export { Workspace2 } from ${source('workspaces2/workspace2.component')};
export const WorkspaceContext = React.createContext({});
export const useWorkspace2Context = () => React.useContext(WorkspaceContext);
export const isDesktop = layout => layout === 'small-desktop';
export function useLayoutType() {
  const read = () => innerWidth >= 1024 ? 'small-desktop' : 'phone';
  const [layout, setLayout] = useState(read);
  useEffect(() => { const update = () => setLayout(read()); addEventListener('resize', update);
    return () => removeEventListener('resize', update); }, []);
  return layout;
}
export const getCoreTranslation = key => key;
export const CloseIcon = () => null;
export const ArrowRightIcon = () => null;
export const ArrowLeftIcon = () => null;
export const closeWorkspaceGroup2 = () => {};
export const launchWorkspace = () => {};
export const launchWorkspace2 = () => {};
export const ResponsiveWrapper = ({children}) => <>{children}</>;
export const formatDatetime = () => 'Hoy';
const state = {
  openedGroup: { groupName: 'clinical', props: {} },
  openedWindows: [{ windowName: 'forms', openedWorkspaces: [
    { workspaceName: 'previous', uuid: 'previous' }, { workspaceName: 'selector', uuid: 'selector' }] }],
  registeredGroupsByName: { clinical: { name: 'clinical', persistence: 'closable' } },
  registeredWindowsByName: { forms: { name: 'forms', group: 'clinical' } },
  registeredWorkspacesByName: { previous: { window: 'forms' }, selector: { window: 'forms' } },
  workspaceTitleByWorkspaceName: { previous: 'Previous workspace', selector: 'Clinical forms' },
  setWorkspaceTitle() {}, setHasUnsavedChanges() {}, setWindowMaximized() {}, hideWindow() {},
};
export const useWorkspace2Store = () => state;`,
  );
  await writeFile(
    path.join(fixture, 'entry.jsx'),
    `import React from 'react';
import { createRoot } from 'react-dom/client';
import { createInstance } from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { Workspace2, WorkspaceContext } from './context.jsx';
import ${source('components/_general.scss')};
import menu from ${source('workspaces2/workspace-windows-and-menu.module.scss')};
import Selector from ${JSON.stringify(path.join(repositoryRoot, 'packages/libs/esm-patient-common-lib/src/forms-selector/forms-selector.workspace'))};
const forms = Array.from({length:27}, (_, index) => ({ form: { uuid: 'form-'+index,
  name: index === 26 ? 'Consejería, acuerdos y compromisos' : 'Formulario clínico '+index,
  version:'1', published:true, retired:false, resources:[] }, associatedEncounters: [] }));
const i18n = createInstance();
i18n.use(initReactI18next).init({lng:'es', fallbackLng:false, resources:{es:{translation:{}}}, interpolation:{escapeValue:false}}).then(() => {
createRoot(document.getElementById('fixture')).render(<I18nextProvider i18n={i18n}>
<div className={menu.workspaceWindowsAndMenuContainer}><div className={menu.workspaceWindowsContainer}>
<WorkspaceContext.Provider value={{workspaceName:'previous', isRootWorkspace:true, closeWorkspace:async()=>true, showActionMenu:false}}>
<Workspace2 title="Previous workspace"><label>Previous consultation date<input aria-label="Previous consultation date" type="date" /></label></Workspace2>
</WorkspaceContext.Provider>
<WorkspaceContext.Provider value={{workspaceName:'selector', isRootWorkspace:false, closeWorkspace:async()=>true, showActionMenu:false}}>
<Selector availableForms={forms} patientAge="18 meses" controlNumber={1} title="Clinical forms" patientUuid="synthetic-patient"
closeWorkspace={()=>{}} closeWorkspaceWithSavedChanges={()=>{window.finished=(window.finished??0)+1}}
onFormLaunch={(form, encounter, submitted)=>{(window.opened??=[]).push(form.uuid);submitted()}} />
</WorkspaceContext.Provider>
</div></div></I18nextProvider>);
});`,
  );
  await compile(
    {
      context: workspace,
      mode: config.mode,
      entry: path.join(fixture, 'entry.jsx'),
      output: {
        ...config.output,
        path: outputPath,
        filename: 'fixture.js',
        publicPath: '',
      },
      module: {
        rules: config.module.rules.map((rule) => ({
          ...rule,
          use: Array.isArray(rule.use)
            ? rule.use.map((loader) =>
                loader.loader === 'css-loader'
                  ? {
                      ...loader,
                      options: {
                        ...loader.options,
                        modules: {
                          ...loader.options.modules,
                          auto: (resource) => /\.module\.scss$|forms-(selector|list|table)\.scss$/.test(resource),
                        },
                      },
                    }
                  : loader,
              )
            : rule.use,
        })),
      },
      resolve: {
        ...config.resolve,
        modules: [path.join(repositoryRoot, 'node_modules'), 'node_modules'],
        alias: {
          '@openmrs/esm-framework$': stubs,
          '@openmrs/esm-react-utils$': stubs,
          '@openmrs/esm-translations$': stubs,
          './workspace2$': stubs,
          '../icons$': stubs,
        },
      },
      optimization: config.optimization,
      plugins: config.plugins.filter((plugin) => plugin instanceof rspack.CssExtractRspackPlugin),
      devtool: false,
      performance: false,
    },
    rspack,
  );
  const context = await browser.newContext({ offline: true });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setContent(
    '<div id="omrs-top-nav-app-container"></div><div id="omrs-left-nav-container"></div><div id="omrs-workspaces-container"><div id="fixture" style="height:100%;position:relative"></div></div><div id="omrs-apps-container"></div>',
  );
  await page.addStyleTag({
    path: require.resolve('@carbon/styles/css/styles.css'),
  });
  for (const asset of (await readdir(outputPath)).filter((file) => file.endsWith('.css'))) {
    await page.addStyleTag({ path: path.join(outputPath, asset) });
  }
  await page.addStyleTag({
    content: 'body{margin:0;--omrs-navbar-height:48px}*{box-sizing:border-box}',
  });
  await page.evaluate(() => {
    document.body.className = 'omrs-breakpoint-gt-tablet';
  });
  await page.addScriptTag({ path: path.join(outputPath, 'fixture.js') });
  for (const width of [1280, 768, 420]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate((width) => {
      document.body.className = width >= 1024 ? 'omrs-breakpoint-gt-tablet' : 'omrs-breakpoint-lt-desktop';
    }, width);
    await expect(page.getByRole('banner', { name: 'workspaceHeader' })).toHaveCount(2);
    const footer = page.getByRole('button', { name: 'Cerrar formularios' });
    await expect
      .poll(() =>
        footer.evaluate((button) => button.closest('form').parentElement.parentElement.getBoundingClientRect().width),
      )
      .toBe(width >= 1024 ? 420 : width);
    await expect(footer).toBeInViewport();
    const before = await footer.boundingBox();
    const last = page.getByRole('button', { name: 'Consejería, acuerdos y compromisos' });
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    await last.click();
    await last.focus();
    await expect(last).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    assert.deepEqual(await page.evaluate(() => window.opened.slice(-3)), ['form-26', 'form-26', 'form-26']);
    assert.deepEqual(await footer.boundingBox(), before, 'footer stays visible while the forms scroll');
    await footer.focus();
    await page.keyboard.press('Enter');
    const previous = page.getByLabel('Previous consultation date');
    const covered = await previous.evaluate((input) => {
      const box = input.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return !hit || (hit !== input && !input.contains(hit));
    });
    assert.ok(covered, 'opaque native workspace covers previous consultation controls');
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight),
      true,
      'workspace owns scrolling',
    );
  }
  assert.equal(await page.evaluate(() => window.finished), 3, 'footer activation works by keyboard');
  assert.deepEqual(errors, []);
});

test('a saved close refreshes observations across independently bundled microfrontends', async (t) => {
  const { readFile } = require('node:fs/promises');
  const fixture = await mkdtemp(path.join(tmpdir(), 'sihsalus-swr-federation-'));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const shellConfig = getAppShellWebpackConfig();
  const shellShared = shellConfig.plugins.find((plugin) => plugin.options?.shared).options.shared;
  const appConfig = loadConfig(
    path.join(repositoryRoot, 'packages/apps/esm-crecimiento-desarrollo-app'),
    'rspack.config.js',
  );
  const appShared = appConfig.plugins.find((plugin) => plugin._options?.shared)._options.shared;
  const shared = (entries) =>
    Object.fromEntries(
      Object.entries(entries).filter(
        ([key]) => key === 'react' || key === 'react-dom' || key === 'swr' || key.startsWith('swr/'),
      ),
    );
  const outputPath = path.join(fixture, 'dist');
  const helper = path.join(repositoryRoot, 'packages/libs/esm-patient-common-lib/src/visit/revalidation-utils.ts');
  const framework = path.join(fixture, 'framework.js');
  await writeFile(
    framework,
    "export const restBaseUrl='/ws/rest/v1'; export const fhirBaseUrl='/ws/fhir2/R4'; export function openmrsFetch(){throw Error('Unexpected clinical request');}",
  );
  await writeFile(
    path.join(fixture, 'host.js'),
    'window.initializeHost = () => { __webpack_public_path__ = "/openmrs/spa/"; return import("./host-bootstrap.js"); };',
  );
  await writeFile(
    path.join(fixture, 'host-bootstrap.js'),
    `
    import React from 'react';
    import { createRoot } from 'react-dom/client';
    import { SWRConfig } from 'swr';
    window.mountReaders = async () => {
      await __webpack_init_sharing__('default');
      for (const name of ['reader', 'saver']) {
        await window[name].init(__webpack_share_scopes__.default);
        const component = (await window[name].get('./start'))().default;
        createRoot(document.getElementById(name)).render(React.createElement(SWRConfig,
          {value:{revalidateOnFocus:false,shouldRetryOnError:false}}, React.createElement(component)));
      }
    };
    window.hostReady = true;
  `,
  );
  await writeFile(
    path.join(fixture, 'reader.js'),
    `
    import React from 'react'; import useSWR from 'swr';
    import useSWRImmutable from 'swr/immutable'; import useSWRInfinite from 'swr/infinite';
    const read = async (key) => {
      window.reads ??= {}; window.reads[key] = (window.reads[key] ?? 0) + 1;
      return window.saved ? ['saved-observation'] : [];
    };
    export default function Reader() {
      const {data} = useSWR('/ws/rest/v1/obs?patient=synthetic-child&concept=stimulation&s=default', read);
      const immutable = useSWRImmutable('/ws/rest/v1/obs?patient=synthetic-child&concept=counseling&s=default', read);
      const other = useSWR('/ws/rest/v1/obs?patient=synthetic-child-other&concept=stimulation&s=default', read);
      const metadata = useSWR('/ws/rest/v1/concept/stimulation', read);
      const pages = useSWRInfinite(index => index < 2 ? '/ws/rest/v1/encounter?patient=synthetic-child&startIndex='+index : null,
        async key => { await read(key); return [window.saved ? 'new-page' : 'old-page']; });
      React.useEffect(()=>{void pages.setSize(2);},[pages.setSize]);
      const output = (label,value) => React.createElement('output', {'aria-label':label,key:label}, value);
      return React.createElement('div', null,
        output('sessions',data ? data.length : 'loading'),
        output('counseling',immutable.data ? immutable.data.length : 'loading'),
        output('other patient',other.data ? other.data.length : 'loading'),
        output('metadata',metadata.data ? metadata.data.length : 'loading'),
        output('history',pages.data?.flat().join(',')));
    }
  `,
  );
  await writeFile(
    path.join(fixture, 'saver.js'),
    `
    import React from 'react'; import {mutate as importedMutate, useSWRConfig} from 'swr';
    import {invalidateVisitAndEncounterData} from ${JSON.stringify(helper)};
    export default function Saver() {
      const {mutate,cache}=useSWRConfig();
      return React.createElement('div', null,
        React.createElement('button', {onClick:()=>{
          window.saved=true; invalidateVisitAndEncounterData(mutate,'synthetic-child',cache);
        }}, 'Confirmed synthetic save'),
        React.createElement('button', {onClick:()=>{
          void importedMutate((key) => key === '/ws/rest/v1/concept/stimulation');
        }}, 'Refresh metadata'));
    }
  `,
  );
  await compile(
    {
      mode: 'production',
      context: fixture,
      entry: [path.join(fixture, 'host.js'), ...shellConfig.entry.filter((entry) => entry.endsWith('/swr-runtime.ts'))],
      output: {
        path: outputPath,
        filename: 'host.js',
        publicPath: shellConfig.output.publicPath,
        uniqueName: 'swr-host',
      },
      module: shellConfig.module,
      resolveLoader: { modules: [path.join(repositoryRoot, 'node_modules')] },
      resolve: { modules: [path.join(repositoryRoot, 'node_modules')] },
      plugins: [
        ...shellConfig.plugins.filter((plugin) => plugin.constructor.name === 'InjectManifest'),
        new webpack.container.ModuleFederationPlugin({
          name: 'host',
          shared: shared(shellShared),
        }),
      ],
      devtool: false,
      performance: false,
    },
    webpack,
  );
  for (const name of ['reader', 'saver']) {
    await compile(
      {
        mode: 'production',
        context: fixture,
        entry: {},
        output: {
          path: outputPath,
          filename: `${name}-main.js`,
          publicPath: 'http://swr.test/openmrs/spa/',
          uniqueName: `swr-${name}`,
        },
        module: appConfig.module,
        resolve: {
          ...appConfig.resolve,
          modules: [path.join(repositoryRoot, 'node_modules')],
          alias: { '@openmrs/esm-framework': framework },
        },
        plugins: [
          new rspack.container.ModuleFederationPluginV1({
            name,
            filename: `${name}-remote.js`,
            exposes: { './start': path.join(fixture, `${name}.js`) },
            shared: shared(appShared),
          }),
        ],
        devtool: false,
        performance: false,
      },
      rspack,
    );
  }
  const context = await browser.newContext({ serviceWorkers: 'block' });
  t.after(() => context.close());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://swr.test' || route.request().method() !== 'GET') return route.abort();
    if (url.pathname === '/openmrs/spa/patient/synthetic-child/chart/WellChildCare')
      return route.fulfill({
        contentType: 'text/html',
        body: '<div id="reader"></div><div id="saver"></div><script src="/openmrs/spa/host.js"></script><script src="/openmrs/spa/reader-remote.js"></script><script src="/openmrs/spa/saver-remote.js"></script><script>window.initializeHost();</script>',
      });
    const filename = path.basename(url.pathname);
    if (url.pathname !== `/openmrs/spa/${filename}`) return route.fulfill({ status: 404, body: '' });
    try {
      return route.fulfill({
        contentType: 'text/javascript',
        body: await readFile(path.join(outputPath, filename)),
      });
    } catch {
      return route.fulfill({ status: 404, body: '' });
    }
  });
  await page.goto('http://swr.test/openmrs/spa/patient/synthetic-child/chart/WellChildCare');
  await page.waitForFunction(() => window.hostReady);
  await page.evaluate(() => window.mountReaders());
  await expect(page.getByLabel('sessions')).toHaveText('0');
  await expect(page.getByLabel('counseling')).toHaveText('0');
  await expect(page.getByLabel('other patient')).toHaveText('0');
  await expect(page.getByLabel('metadata')).toHaveText('0');
  await expect(page.getByLabel('history')).toHaveText('old-page,old-page');
  const before = await page.evaluate(() => window.reads);
  await page.getByRole('button', { name: 'Confirmed synthetic save' }).click();
  await expect(page.getByLabel('sessions')).toHaveText('1');
  await expect(page.getByLabel('counseling')).toHaveText('1');
  await expect(page.getByLabel('history')).toHaveText('new-page,new-page');
  await expect(page.getByLabel('other patient')).toHaveText('0');
  await expect(page.getByLabel('metadata')).toHaveText('0');
  const after = await page.evaluate(() => window.reads);
  for (const key of Object.keys(before).filter(
    (key) => key.includes('synthetic-child-other') || key.includes('/concept/'),
  )) {
    assert.equal(after[key], before[key], `${key} is not revalidated`);
  }
  // Modules also import `mutate` from `swr`: it has to reach what another module shows.
  await page.getByRole('button', { name: 'Refresh metadata' }).click();
  await expect(page.getByLabel('metadata')).toHaveText('1');
  await expect(page.getByLabel('other patient')).toHaveText('0');
  assert.deepEqual(errors, []);
});

test('patient registration keeps every button whole inside its card on a phone 320 px wide', async (t) => {
  const app = 'esm-patient-registration-app';
  const workspace = path.join(repositoryRoot, 'packages/apps', app);
  const registration = path.join(workspace, 'src/patient-registration');
  const sources = {
    datePicker: path.join(repositoryRoot, 'packages/libs/esm-styleguide/src/datepicker/datepicker.module.scss'),
    layout: path.join(registration, 'patient-registration.scss'),
    section: path.join(registration, 'section/section.scss'),
    field: path.join(registration, 'field/field.scss'),
    relationships: path.join(registration, 'section/patient-relationships/relationships.scss'),
    copy: path.join(registration, 'section/copy-responsible-data/copy-responsible-data-button.scss'),
  };
  const directory = await mkdtemp(path.join(tmpdir(), 'registration-styles-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const allStyles = path.join(directory, 'styles.js');
  await writeFile(
    allStyles,
    Object.entries(sources)
      .map(([name, file]) => `import ${name} from ${JSON.stringify(file)};`)
      .join('\n') + `\nexport default { ${Object.keys(sources).join(', ')} };`,
  );
  const { page, styles } = await createCarbonStyleFixture(t, app, path.relative(workspace, allStyles));
  const { copy, datePicker, field, layout, relationships, section } = styles;
  const { createElement: h } = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { Button, ContentSwitcher, InlineNotification, Layer, Switch, Tile } = require('@carbon/react');
  const { Calendar, Copy, Search } = require('@carbon/react/icons');
  const box = (className, ...children) => h('div', { className }, ...children);
  const card = (...children) => h(Tile, { className: section.sectionTile }, ...children);
  const notice = (className, title) => h(InlineNotification, { className, kind: 'success', lowContrast: true, title });
  const copyButton = (text) => h(Button, { kind: 'tertiary', size: 'sm', renderIcon: Copy }, text);
  // The markup of OpenmrsDatePicker, with its own styles.
  const date = () =>
    box(
      'cds--form-item',
      box(
        'cds--date-picker cds--date-picker--single',
        box(
          'cds--date-picker-container',
          h('span', { className: 'cds--label' }, 'Fecha de nacimiento'),
          h(
            'div',
            { className: datePicker.inputGroup, role: 'group' },
            box(
              `cds--date-picker-input__wrapper ${datePicker.inputWrapper} ${datePicker.inputWrapperMd}`,
              'dd/mm/aaaa',
            ),
            h(
              'button',
              {
                'aria-label': 'Calendario',
                className: `${datePicker.flatButton} ${datePicker.flatButtonMd}`,
                type: 'button',
              },
              h(Calendar),
            ),
          ),
        ),
      ),
    );
  const markup = renderToStaticMarkup(
    box(
      layout.formContainer,
      box(layout.sidebar),
      box(
        layout.infoGrid,
        card(
          h(
            'section',
            { className: `${section.formSection} ${section.identityLookupSection}` },
            box(section.sectionField),
            box(
              section.sectionField,
              box(
                field.externalLookup,
                box(
                  field.externalLookupAction,
                  h(
                    Button,
                    { className: field.externalLookupButton, kind: 'tertiary', renderIcon: Search, size: 'sm' },
                    'Buscar en base local',
                  ),
                ),
                notice(field.externalLookupNotification, 'No hay registros con este documento'),
              ),
            ),
          ),
        ),
        card(
          h(
            'section',
            { className: `${section.formSection} ${section.demographicsSection}` },
            h(
              'div',
              { className: section.demographicsField, 'data-field-name': 'dob' },
              h(Layer, null, box(field.dobField, date())),
            ),
          ),
        ),
        card(
          h(
            ContentSwitcher,
            { className: relationships.personEntrySwitcher, onChange() {}, size: 'sm' },
            h(Switch, { name: 'search', text: 'Buscar persona' }),
            h(Switch, { name: 'create', text: 'Nueva persona' }),
          ),
          box(
            relationships.responsiblePersonForm,
            box(relationships.responsiblePersonGrid, box(relationships.responsibleBirthField, h(Layer, null, date()))),
            box(
              relationships.createPersonActions,
              h(Button, { kind: 'tertiary', size: 'md' }, 'Guardar acompañante o responsable'),
            ),
          ),
        ),
        card(
          box(
            copy.copyAction,
            copyButton('Copiar residencia y contacto del responsable'),
            notice(copy.copyFeedback, 'Residencia y contacto copiados del responsable'),
          ),
          box(copy.copyAction, copyButton('Copiar residencia como lugar de nacimiento')),
        ),
      ),
    ),
  );
  await page.locator('#fixture').evaluate((node, html) => {
    node.innerHTML = html;
  }, markup);
  for (const [width, breakpoints] of [
    [320, 'omrs-breakpoint-lt-desktop omrs-breakpoint-lt-tablet'],
    [390, 'omrs-breakpoint-lt-desktop omrs-breakpoint-lt-tablet'],
    [768, 'omrs-breakpoint-lt-desktop'],
    [1440, ''],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    const buttons = await page.locator('#fixture').evaluate((fixture, breakpoints) => {
      fixture.className = breakpoints;
      return [...fixture.querySelectorAll('button')].map((button) => {
        const { left, right, width } = button.getBoundingClientRect();
        let isInside = true;
        for (let parent = button.parentElement; parent !== fixture; parent = parent.parentElement) {
          const edge = parent.getBoundingClientRect();
          isInside &&= left >= edge.left - 0.5 && right <= edge.right + 0.5;
        }
        const showsItsText = [button, ...button.querySelectorAll('span')].every(
          (node) => node.scrollWidth <= node.clientWidth + 1,
        );
        return { name: button.getAttribute('aria-label') ?? button.textContent, isInside, showsItsText, width };
      });
    }, breakpoints);
    assert.deepEqual(
      buttons.map(({ name }) => name),
      [
        'Buscar en base local',
        'close notification',
        'Calendario',
        'Buscar persona',
        'Nueva persona',
        'Calendario',
        'Guardar acompañante o responsable',
        'Copiar residencia y contacto del responsable',
        'close notification',
        'Copiar residencia como lugar de nacimiento',
      ],
    );
    assert.deepEqual(
      buttons.filter(({ isInside, showsItsText }) => !isInside || !showsItsText),
      [],
      `no button is cut at ${width}px`,
    );
    for (const { name, width: buttonWidth } of buttons) {
      if (name === 'Calendario') assert.equal(buttonWidth, 40, `the calendar button keeps its size at ${width}px`);
    }
    if (width === 320) continue;
    // Where there is room, buttons and dates keep the width they have always had.
    for (const { name, width: buttonWidth } of buttons) {
      if (name.startsWith('Copiar')) assert.equal(buttonWidth, 320, `${name} at ${width}px`);
    }
    for (const group of await page.locator('[role="group"]').all()) {
      assert.equal((await group.boundingBox()).width, 296, `the date at ${width}px`);
    }
  }
});

test('the age of the vital signs is read whole at every width', async (t) => {
  const { page, styles } = await createCarbonStyleFixture(
    t,
    'esm-patient-vitals-app',
    'src/vitals-and-biometrics-header/vitals-header.scss',
  );
  const { createElement: h } = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { Button, Tag } = require('@carbon/react');
  for (const age of ['5 días de antigüedad', 'más de una semana de antigüedad']) {
    const markup = renderToStaticMarkup(
      h(
        'div',
        { className: styles.container, id: 'vitals' },
        h(
          'div',
          { className: styles.vitalsHeader },
          h(
            'div',
            { className: styles.headerItems },
            h('span', { className: styles.heading }, 'Signos vitales y biometría'),
            h('span', { className: styles.bodyText }, '24 dic 2026, 21:57'),
            h(
              Tag,
              { className: styles.tag, id: 'age', type: 'red' },
              h(
                'span',
                { className: styles.overdueIndicator },
                h('span', null, 'Estos signos vitales tienen ', h('strong', null, age)),
              ),
            ),
          ),
          h(
            'div',
            { className: styles.buttonContainer },
            h('a', { className: styles.link, href: '#vitals' }, 'Historial'),
            h(Button, { className: styles.recordVitalsButton, kind: 'ghost', size: 'sm' }, 'Registrar signos vitales'),
          ),
        ),
      ),
    );
    await page.locator('#fixture').evaluate((node, html) => {
      node.innerHTML = html;
    }, markup);
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate((mobile) => {
        document.body.classList.toggle('omrs-breakpoint-lt-tablet', mobile);
      }, width < 672);
      const where = `"${age}" at ${width}px`;
      const tag = await page.locator('#age').evaluate((node) => {
        const box = node.getBoundingClientRect();
        const text = document.createRange();
        text.selectNodeContents(node);
        const label = node.querySelector('.cds--tag__label');
        const container = document.getElementById('vitals');
        return {
          height: box.height,
          textInside: Array.from(text.getClientRects()).every(
            (line) =>
              line.left >= box.left - 1 &&
              line.right <= box.right + 1 &&
              line.top >= box.top - 1 &&
              line.bottom <= box.bottom + 1,
          ),
          labelCut: label.scrollWidth > label.clientWidth || label.scrollHeight > label.clientHeight,
          insideHeader: box.right <= container.getBoundingClientRect().right + 1,
          headerOverflows: container.scrollWidth > container.clientWidth,
        };
      });
      assert.ok(tag.textInside, `the text stays inside its tag: ${where}`);
      assert.ok(!tag.labelCut, `the text is not cut: ${where}`);
      assert.ok(tag.insideHeader && !tag.headerOverflows, `the tag stays inside the header: ${where}`);
      if (width === 1440) {
        assert.equal(tag.height, 24, `one line keeps the height of a Carbon tag: ${where}`);
      }
      if (width === 320) {
        assert.ok(tag.height > 24, `the text goes on to another line: ${where}`);
      }
    }
  }
});
