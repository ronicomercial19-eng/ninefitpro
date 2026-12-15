import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { isElement, isValidElementType } from 'react-is';
import { BarChart, Bar, XAxis, YAxis } from 'recharts';

test('the chart peer recognizes React 18 elements and renders filled/empty charts', () => {
  assert.equal(isElement(React.createElement('span')), true);
  assert.equal(isValidElementType(React.Fragment), true);
  for (const data of [[], [{ day: 'Seg', value: 5 }]]) {
    const markup = renderToString(React.createElement(BarChart, { width: 320, height: 180, data },
      React.createElement(XAxis, { dataKey: 'day' }), React.createElement(YAxis),
      React.createElement(Bar, { dataKey: 'value', isAnimationActive: false })));
    assert.match(markup, /recharts-wrapper/);
    assert.doesNotMatch(markup, /NaN/);
  }
});
