import { describe, expect, it, vi } from 'vitest';

import { loadSafeFuaHtmlInWindow, prepareSafeFuaHtml } from './safe-fua-html';

describe('prepareSafeFuaHtml', () => {
  it('keeps static clinical content and embedded images', () => {
    const result = prepareSafeFuaHtml(
      '<html><body><h1>FUA 123</h1><img src="data:image/png;base64,AAAA" alt="firma"></body></html>',
    );

    expect(result).toContain('FUA 123');
    expect(result).toContain('data:image/png;base64,AAAA');
    expect(result).toContain('Content-Security-Policy');
    expect(result).toContain("default-src 'none'");
  });

  it('declares UTF-8 in the generated document even if the source declares another encoding', () => {
    const html = prepareSafeFuaHtml('<meta charset="windows-1252"><p>Atención de Núñez</p>');
    const parsed = new DOMParser().parseFromString(html, 'text/html');

    expect(parsed.head.querySelectorAll('meta[charset]')).toHaveLength(1);
    expect(parsed.head.querySelector('meta[charset]')?.getAttribute('charset')).toBe('utf-8');
    expect(parsed.body.textContent).toBe('Atención de Núñez');
  });

  it('keeps the leading print rules and section positions in complete FUA documents', () => {
    const result = prepareSafeFuaHtml(
      '<!doctype html><html><head><meta charset="utf-8"><title>FUA</title>' +
        '<style>.fua-page {position:relative} .table-section {position:absolute}</style></head>' +
        '<body><div class="fua-page"><style>#field {top:10mm}</style>' +
        '<table id="field" class="table-section"><tr><td>FUA ficticio</td></tr></table></div></body></html>',
    );
    expect(result).toContain('.fua-page {position:relative}');
    expect(result).toContain('.table-section {position:absolute}');
    expect(result).toContain('#field {top:10mm}');
    expect(result).toContain('class="table-section"');
    expect(result).toContain("default-src 'none'");
  });

  it('removes executable, interactive and remote content', () => {
    const result = prepareSafeFuaHtml(`
      <html>
        <head><base href="https://attacker.example/"><script>alert(document.cookie)</script></head>
        <body onload="alert(1)">
          <a href="https://attacker.example/leak">send data</a>
          <form action="https://attacker.example/leak"><input name="patient"></form>
          <iframe src="https://attacker.example/"></iframe>
          <img src="https://attacker.example/pixel">
        </body>
      </html>
    `);

    expect(result).not.toMatch(/<script|<form|<iframe|<base/i);
    expect(result).not.toMatch(/onload=|href=|action=|attacker\.example/i);
  });
});

describe('loadSafeFuaHtmlInWindow', () => {
  it('specifies UTF-8 when opening a visit or template in a new tab', () => {
    const targetWindow = { addEventListener: vi.fn(), location: { replace: vi.fn() } } as unknown as Window;
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:safe-fua');
    try {
      loadSafeFuaHtmlInWindow(targetWindow, '<p>Atención de Núñez</p>');

      expect(createObjectURL).toHaveBeenCalledWith(expect.objectContaining({ type: 'text/html;charset=utf-8' }));
    } finally {
      createObjectURL.mockRestore();
    }
  });

  it('severs the opener before navigating to the sanitized document', () => {
    const replace = vi.fn();
    const addEventListener = vi.fn();
    const targetWindow = {
      opener: window,
      addEventListener,
      location: { replace },
    } as unknown as Window;
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:safe-fua');

    loadSafeFuaHtmlInWindow(targetWindow, '<h1>FUA</h1>');

    expect(targetWindow.opener).toBeNull();
    expect(replace).toHaveBeenCalledWith('blob:safe-fua');
    expect(addEventListener).toHaveBeenCalledWith('load', expect.any(Function), { once: true });
    createObjectURL.mockRestore();
  });
});
