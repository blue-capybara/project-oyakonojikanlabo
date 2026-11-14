import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  escapeStyleText,
  scopeCss,
  scopeCustomCss,
  scopeSelector,
} from '../src/lib/content/scopeCss.ts';

const S = '.wp-content';

/** カッコ内のカンマで分割しないよう、カッコの中身を伏せてから分割します。 */
const selectorParts = (selector: string) => {
  let masked = selector;
  while (/\([^()]*\)/.test(masked)) masked = masked.replace(/\([^()]*\)/g, '<>');
  return masked.split(',');
};

test('通常のセレクターに本文の範囲を前置する', () => {
  assert.equal(scopeSelector('.box p', S), '.wp-content .box p');
  assert.equal(scopeSelector('header', S), '.wp-content header');
  assert.equal(scopeSelector('*', S), '.wp-content *');
});

test('html・body・:root で始まるセレクターは本文の範囲自身に置き換える', () => {
  assert.equal(scopeSelector('body', S), '.wp-content');
  assert.equal(scopeSelector(':root', S), '.wp-content');
  assert.equal(scopeSelector('html body .x', S), '.wp-content .x');
  assert.equal(scopeSelector('body.post .main h2', S), '.wp-content .main h2');
  assert.equal(scopeSelector('body > .x', S), '.wp-content > .x');
  // body で始まるだけの別名は置き換えない
  assert.equal(scopeSelector('.body-copy', S), '.wp-content .body-copy');
});

test('セレクターリストはカッコ内のカンマで分割しない', () => {
  assert.equal(
    scopeCss(':is(h1, h2) a, .x{color:red}', S),
    '.wp-content :is(h1, h2) a,.wp-content .x{color:red}',
  );
});

test('@media の中も隔離し、@keyframes・@font-face は変更しない', () => {
  const out = scopeCss(
    '@media (min-width:600px){.a{color:red}body{margin:0}}@keyframes spin{from{opacity:0}to{opacity:1}}@font-face{font-family:x;src:url(a.woff2)}',
    S,
  );
  assert.match(
    out,
    /@media \(min-width:600px\)\{\.wp-content \.a\{color:red\}\n\.wp-content\{margin:0\}\}/,
  );
  assert.match(out, /@keyframes spin\{from\{opacity:0\}to\{opacity:1\}\}/);
  assert.match(out, /@font-face\{font-family:x;src:url\(a\.woff2\)\}/);
});

test('@import・未知の@規則は隔離できないため出力しない', () => {
  const out = scopeCss('@import url(x.css);@charset "utf-8";@unknown foo{a{b:c}}.ok{d:e}', S);
  assert.equal(out, '.wp-content .ok{d:e}');
});

test('コメント・文字列内の波かっこやカンマで壊れない', () => {
  const out = scopeCss('/* a{b} */.x::before{content:"{,}"}', S);
  assert.equal(out, '.wp-content .x::before{content:"{,}"}');
});

test('記事固有CSSは wp-custom レイヤーに入れ、ヘッダー・フッター等を指定しても本文外に効かない', () => {
  const css = scopeCustomCss(
    'header{background:red} footer{display:none} body{background:#000} .box{padding:1px}',
  );
  assert.ok(css.startsWith('@layer wp-custom{'));
  for (const selector of [
    '.wp-content header{',
    '.wp-content footer{',
    '.wp-content{',
    '.wp-content .box{',
  ]) {
    assert.ok(css.includes(selector), selector);
  }
  assert.ok(!/(^|[{}\n])\s*(header|footer|body)\s*\{/.test(css));
  assert.equal(scopeCustomCss('  '), '');
  assert.equal(scopeCustomCss(null), '');
});

test('<style> を閉じる文字列を無害化する', () => {
  assert.equal(escapeStyleText('a{}</style><script>'), 'a{}<\\/style><script>');
});

const GENERATED = new URL('../src/styles/generated/wp-content.css', import.meta.url);
test(
  '生成済みのWordPress用CSSは、すべての規則が本文の範囲に限定されている',
  { skip: !existsSync(GENERATED) },
  () => {
    const css = readFileSync(GENERATED, 'utf8');
    assert.ok(!css.includes('@import'));
    // @layer wp{ ... } の中身を取り出し、トップレベルの規則を再分割して確認します。
    const inner = css.slice(css.indexOf('@layer wp{') + '@layer wp{'.length, css.lastIndexOf('}'));
    const rescoped = scopeCss(inner, S);
    // すでに前置済みなら、もう一度処理すると「.wp-content .wp-content」になるはずです。
    const selectors = rescoped.match(/(^|\n|\})[^@{}\n][^{}]*\{/g) ?? [];
    assert.ok(selectors.length > 100);
    for (const selector of selectors) {
      for (const part of selectorParts(selector.replace(/^[\n}]/, '').replace(/\{$/, ''))) {
        if (/^\s*(from|to|\d+(\.\d+)?%)\s*$/.test(part)) continue; // @keyframes の段階指定
        assert.ok(
          part.trim().startsWith('.wp-content .wp-content') ||
            part.trim() === '.wp-content' ||
            part.trim().startsWith('.wp-content '),
          part,
        );
      }
    }
  },
);

test('@規則の直前にコメントがあっても@規則として扱う（実記事のcustomCssで発生）', () => {
  const out = scopeCss('.a{b:c}\n/* 説明 */\n@media (min-width:1024px){.x{d:e}}', S);
  assert.equal(out, '.wp-content .a{b:c}\n@media (min-width:1024px){.wp-content .x{d:e}}');
});
