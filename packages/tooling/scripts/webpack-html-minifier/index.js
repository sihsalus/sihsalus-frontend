// html-webpack-plugin asks this package to shrink index.html when it builds for production. The page is served
// compressed and is a few kilobytes long, so it is left as it is and no HTML parser enters the build.
exports.minify = function minify(html) {
  return html;
};
