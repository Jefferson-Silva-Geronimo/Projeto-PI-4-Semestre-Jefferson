// Regras estáticas de acessibilidade (A11Y-01, 04, 06, 07, 10). Heurística por JSX, não substitui TalkBack.

const TOUCHABLES = [
  'Pressable',
  'TouchableOpacity',
  'TouchableHighlight',
  'TouchableWithoutFeedback',
];

/** Extrai as tags JSX abertas de um nome: devolve [{ tag, text, line }]. */
function findOpeningTags(source, name) {
  const results = [];
  // Lookbehind: ignora genéricos de TypeScript como useRef<TextInput>(null).
  const regex = new RegExp(`(?<![\\w.])<${name}(?=[\\s/>])`, 'g');
  let match;
  while ((match = regex.exec(source)) !== null) {
    let depth = 0;
    let end = match.index;
    for (let i = match.index; i < source.length; i += 1) {
      const ch = source[i];
      if (ch === '{') depth += 1;
      else if (ch === '}') depth -= 1;
      else if (ch === '>' && depth === 0 && source[i - 1] !== '=') {
        end = i;
        break;
      }
    }
    const text = source.slice(match.index, end + 1);
    const line = source.slice(0, match.index).split('\n').length;
    results.push({ tag: name, text, line });
  }
  return results;
}

/** @returns {{ rule: string, line: number, message: string }[]} */
export function auditSource(source) {
  const issues = [];

  for (const name of TOUCHABLES) {
    for (const { text, line } of findOpeningTags(source, name)) {
      if (!/accessibilityRole\s*=/.test(text) && !/\brole\s*=/.test(text)) {
        issues.push({ rule: 'A11Y-01', line, message: `<${name}> sem accessibilityRole.` });
      }
      if (/hitSlop\s*=/.test(text)) {
        issues.push({
          rule: 'A11Y-04',
          line,
          message: `<${name}> usa hitSlop; use minHeight/minWidth.`,
        });
      }
    }
  }

  for (const { text, line } of findOpeningTags(source, 'TextInput')) {
    if (
      !/(?:accessibilityLabel(?:ledBy)?|aria-labelledby)\s*=/.test(text) &&
      !/\{\.\.\.\w+\}/.test(text)
    ) {
      issues.push({ rule: 'A11Y-07', line, message: '<TextInput> sem rótulo acessível.' });
    }
  }

  for (const { text, line } of findOpeningTags(source, 'Image')) {
    if (!/accessibilityLabel\s*=/.test(text) && !/accessible\s*=\s*\{false\}/.test(text)) {
      issues.push({
        rule: 'A11Y-10',
        line,
        message: '<Image> sem accessibilityLabel nem accessible={false}.',
      });
    }
  }

  const lines = source.split('\n');
  lines.forEach((content, index) => {
    if (/\b(?:min)?[hH]eight\s*:\s*(\d+)/.test(content)) {
      const value = Number(/\b(?:min)?[hH]eight\s*:\s*(\d+)/.exec(content)?.[1]);
      if (
        /\bminHeight\b/.test(content) &&
        value > 0 &&
        value < 48 &&
        /touch|button|btn/i.test(content)
      ) {
        issues.push({
          rule: 'A11Y-04',
          line: index + 1,
          message: `minHeight ${value} < 48 dp em controle.`,
        });
      }
    }
    if (/disabled/i.test(content) && /\bopacity\s*:/.test(content)) {
      issues.push({
        rule: 'A11Y-06',
        line: index + 1,
        message: 'Estado desabilitado com opacity.',
      });
    }
  });

  return issues;
}
