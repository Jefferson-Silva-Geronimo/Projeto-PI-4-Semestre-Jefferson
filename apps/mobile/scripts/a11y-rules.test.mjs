import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditSource } from './a11y-rules.mjs';

const rules = (source) => auditSource(source).map((issue) => issue.rule);

test('Pressable sem papel é reprovado', () => {
  assert.deepEqual(rules('<Pressable onPress={go}><Text>x</Text></Pressable>'), ['A11Y-01']);
});

test('Pressable com papel passa', () => {
  assert.deepEqual(rules('<Pressable accessibilityRole="button" onPress={go} />'), []);
});

test('hitSlop é proibido', () => {
  assert.ok(rules('<Pressable accessibilityRole="button" hitSlop={8} />').includes('A11Y-04'));
});

test('TextInput sem rótulo é reprovado e com rótulo passa', () => {
  assert.deepEqual(rules('<TextInput value={v} />'), ['A11Y-07']);
  assert.deepEqual(rules('<TextInput accessibilityLabel="E-mail" value={v} />'), []);
});

test('TextInput aceita aria-labelledby e accessibilityLabelledBy', () => {
  assert.deepEqual(rules('<TextInput aria-labelledby={id} value={v} />'), []);
  assert.deepEqual(rules('<TextInput accessibilityLabelledBy={id} value={v} />'), []);
  assert.deepEqual(rules('<TextInput placeholder="E-mail" value={v} />'), ['A11Y-07']);
});

test('Image exige rótulo ou accessible={false}', () => {
  assert.deepEqual(rules('<Image source={s} />'), ['A11Y-10']);
  assert.deepEqual(rules('<Image source={s} accessible={false} />'), []);
  assert.deepEqual(rules('<Image source={s} accessibilityLabel="Carro" />'), []);
});

test('opacity em estado desabilitado é reprovado', () => {
  assert.deepEqual(rules('const disabledStyle = { opacity: 0.5 };'), ['A11Y-06']);
});

test('genéricos de TypeScript não são tratados como JSX', () => {
  assert.deepEqual(rules('const ref = useRef<TextInput>(null);'), []);
});
