# ADR 0006 — Rótulo de campos de texto e altura da barra de abas

- Status: aceito
- Data: 2026-10-18

## Contexto

O Accessibility Scanner (Expo Go, Android; 124 capturas, 952 achados) apontou que o
`AppTextField` passava `accessibilityLabel={label}` ao `<TextInput>`. No Android isso vira
`contentDescription` num campo editável, e o TalkBack pode ler o rótulo no lugar do texto
digitado (categorias "Rótulo editável do item", "Descrições de itens" e "Texto oculto"; 734
achados). Os itens da barra de abas tinham 47 dp úteis (altura 60 menos paddings e borda de 1 dp),
abaixo dos 48 dp do projeto (160 achados).

## Decisões

1. **Campos de texto.** O rótulo visível recebe `nativeID` (`useId()`) e o campo o referencia por
   `aria-labelledby`, que o React Native mapeia para `accessibilityLabelledBy` no Android; a web usa
   o mesmo atributo. Nesses sistemas o campo não recebe `accessibilityLabel`. No iOS mantém-se
   `accessibilityLabel`, pois o VoiceOver lê rótulo mais valor e não há `accessibilityLabelledBy`.
   Atende WCAG 2.5.3 e 4.1.2.
2. **Regra A11Y-07** passa a aceitar `aria-labelledby` e `accessibilityLabelledBy`, além de
   `accessibilityLabel`.
3. **Barra de abas.** Altura `64 + área segura` e `minHeight: 48` no item (51 dp úteis).

## Consequências

- Passar `accessibilityLabel` ao `AppTextField` por `...inputProps` reintroduz o problema no Android.
- Falsos positivos mantidos: seta "›" e divisores do `MenuItem` (decorativos / contraste 6,76:1) e o
  botão de engrenagem do Expo Go (externo ao app).
- A confirmação final depende de nova execução do Scanner em aparelho.
