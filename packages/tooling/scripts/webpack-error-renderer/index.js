// Template errors can cross a VM boundary, so instanceof Error is unreliable.
function getErrorText(error) {
  try {
    const stack = error?.stack;
    if (typeof stack === 'string' && stack) return stack;
  } catch {
    // A custom stack formatter can throw. Fall back to the original message.
  }

  try {
    const message = error?.message;
    return typeof message === 'string' ? message : String(error);
  } catch {
    return 'Unknown error';
  }
}

exports.render = function render(error) {
  return getErrorText(error)
    .split(/\r?\n/)
    .filter((line) => !/^\s+at (?:.* \()?(?:node:internal\/|internal\/|html-plugin-evaluation:)/.test(line))
    .join('\n  ');
};
