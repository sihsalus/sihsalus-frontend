import { on } from 'node:events';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import semver from 'semver';

export async function selectFrontendModules(
  packages: ReadonlyArray<{ name: string; version: string }>,
  input: Readable = stdin,
  output: Writable = stdout,
): Promise<Record<string, string>> {
  if (packages.length === 0) {
    return {};
  }

  const terminal = createInterface({ input, output, crlfDelay: Infinity });
  const lines = on(terminal, 'line', { close: ['close'] });
  const frontendModules: Record<string, string> = {};
  let closed = false;
  terminal.once('close', () => {
    closed = true;
  });

  async function ask(message: string): Promise<string> {
    if (!closed) {
      terminal.setPrompt(message);
      terminal.prompt();
    }
    const answer = await lines.next();
    if (answer.done) {
      throw new Error('Frontend module survey cancelled.');
    }
    return answer.value[0].trim();
  }

  try {
    for (const { name, version } of packages) {
      const includePrompt = `Include frontend module "${name}"? [y/N] `;
      let choice = (await ask(includePrompt)).toLowerCase();
      while (choice && !['y', 'yes', 'n', 'no'].includes(choice)) {
        output.write('Please enter yes or no.\n');
        choice = (await ask(includePrompt)).toLowerCase();
      }
      if (choice !== 'y' && choice !== 'yes') {
        continue;
      }

      const versionPrompt = `Version for "${name}" [${version}] `;
      let selectedVersion = await ask(versionPrompt);
      while (selectedVersion && !semver.valid(selectedVersion)) {
        output.write('Please enter an exact semantic version, such as 1.2.3.\n');
        selectedVersion = await ask(versionPrompt);
      }
      frontendModules[name] = selectedVersion || version;
    }
    return frontendModules;
  } finally {
    terminal.close();
  }
}
