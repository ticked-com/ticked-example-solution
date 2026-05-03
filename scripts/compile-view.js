'use strict';

/**
 * compile-view.js
 *
 * Compiles a solution view JSX file into a self-contained function body string.
 * The output, when executed via `new Function(code)()`, returns:
 *   { default: ComponentFn, ...namedExports }
 *
 * Transform steps (in order):
 *   1. Strip all ES module imports — globals are injected via preamble
 *   2. Collect and strip export declarations
 *   3. Babel JSX → React.createElement (classic pragma)
 *   4. Wrap with preamble + return statement
 *
 * Preamble injects:
 *   const React = window.React          (for React.createElement from JSX transform)
 *   const { useState, ... } = React     (standard hooks)
 *   const { List, Button, ... } = window.TickedUI
 *   const ticked = window.ticked
 */

const babel = require('@babel/core');

const PREAMBLE = `\
const React = window.React;
const { useState, useEffect, useCallback, useRef, useMemo } = React;
const { List, ListItem, Button, Form, FieldGroup, TextField, Link, Alert } = window.TickedUI;
const ticked = window.ticked;
`;

/**
 * Compile a view source file into a function body string.
 *
 * @param {string} sourceCode  Raw source of the .jsx view file
 * @param {string} [filename]  Optional filename hint for Babel source maps / error messages
 * @returns {string}           Function body string ready for `new Function(code)()`
 */
function compileView(sourceCode, filename = 'view.jsx') {
  let code = sourceCode;

  // 1. Strip all import statements — globals supplied by preamble
  code = code.replace(/^import\s+.*?from\s+['"][^'"]+['"]\s*;?\s*\n?/gm, '');

  // 2. Collect and strip named export declarations
  const exportedNames = [];

  code = code.replace(/^export\s*\{([^}]+)\}\s*;?\s*\n?/gm, (_, names) => {
    names.split(',').forEach(n => { const t = n.trim(); if (t) exportedNames.push(t); });
    return '';
  });

  code = code.replace(/^export\s+(const|let|var|function)\s+(\w+)/gm, (_, kw, name) => {
    exportedNames.push(name);
    return `${kw} ${name}`;
  });

  const hasDefault = /^export\s+default\s+/m.test(code);
  if (hasDefault) code = code.replace(/^export\s+default\s+/m, 'const __viewDefault = ');

  // 3. Babel JSX → React.createElement
  const result = babel.transformSync(code, {
    plugins: [['@babel/plugin-transform-react-jsx', {
      pragma: 'React.createElement',
      pragmaFrag: 'React.Fragment',
    }]],
    filename,
    configFile: false,
    babelrc: false,
  });

  // 4. Assemble function body
  const returnParts = [
    hasDefault ? 'default: __viewDefault' : '',
    ...exportedNames,
  ].filter(Boolean).join(', ');

  return `${PREAMBLE}\n${result.code}\nreturn { ${returnParts} };`;
}

module.exports = { compileView };
