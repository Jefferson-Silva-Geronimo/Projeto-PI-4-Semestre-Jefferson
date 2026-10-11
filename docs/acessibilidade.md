# Acessibilidade — regras, verificação e roteiro manual

Meta: WCAG 2.2 AA nos critérios aplicáveis, com uso confortável por leitor de tela, teclado,
baixa visão, daltonismo e tremor. O app roda na web (Expo/React Native Web) e, depois, em
Android/iOS com a mesma base de código.

## O que é verificado automaticamente

| Verificação                       | Onde roda           | O que cobre                                                                                                                       |
| --------------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `tokens.contrast.test.ts`         | Jest / CI           | Contraste WCAG de todos os pares de cor nos temas claro, escuro e alto contraste (4,5:1 texto, 3:1 bordas, 7:1 no alto contraste) |
| `npm run audit:a11y`              | CI                  | Toque sem papel, `hitSlop`, campo sem rótulo, imagem sem texto alternativo, `opacity` em estado desabilitado                      |
| `eslint-plugin-react-native-a11y` | CI (`npm run lint`) | Papéis, estados, valores, live regions e toques aninhados válidos                                                                 |
| Testes de componente (RNTL)       | Jest / CI           | Elementos encontrados **por papel e nome**; rótulos compostos; estados em texto                                                   |
| Cobertura de mensagens            | Jest / CI           | Todo código de erro da API tem texto pt-BR                                                                                        |

## Regras de projeto (resumo)

- Todo toque tem `accessibilityRole` e nome acessível começando pelo texto visível.
- Alvo mínimo de 48 × 48 (`minHeight`/`minWidth`; nada de `hitSlop`).
- Estado nunca só por cor: ícone + texto (`StatusBadge`, `StatusTimeline`).
- Desabilitado muda fundo e texto, não `opacity`.
- Erros em texto abaixo do campo; mensagens anunciadas **uma vez** (live region no Android/web,
  `announceForAccessibility` no iOS).
- Passos do agendamento anunciam "Passo N de M"; horário sem vagas é live region.
- Fotos exigem legenda (texto alternativo); imagens decorativas ficam ocultas.
- Orientação livre, texto escalável (sem `numberOfLines` em conteúdo essencial), temas
  claro/escuro/alto contraste escolhíveis em Perfil › Aparência.
- Confirmações destrutivas usam diálogo (`window.confirm` na web, `Alert` no celular).

## Roteiro manual por versão

Execute antes de cada release, na web com **NVDA + Firefox/Chrome** (Windows) ou **VoiceOver +
Safari** (macOS), e no celular com **TalkBack/VoiceOver** quando o APK existir. Marque cada item.

Preparação: zoom do navegador em 200%, depois repita o fluxo 1 com o tema de alto contraste.

1. **Acesso:** cadastro com aceite dos termos; login; erro de senha (a mensagem é lida uma vez);
   recuperação de senha.
2. **Veículo:** cadastrar com placa Mercosul; ouvir a placa soletrada no cartão; erro de placa.
3. **Agendar com 2 serviços:** os 5 passos só com teclado/leitor; ouvir "Passo 3 de 5"; escolher
   um horário ("09:30, segunda-feira, 12 de outubro"); confirmar.
4. **Cancelar e remarcar** um agendamento; confirmação em diálogo.
5. **Aprovar item extra:** abrir a OS, ouvir "Aprovação pendente" e o valor, aprovar com
   confirmação, ouvir o resultado.
6. **Comprar e pagar:** produto → carrinho (ajustar quantidade) → pagamento → acompanhar o
   pedido; ouvir o prazo em horário absoluto.
7. **Equipe:** check-in com avarias e foto (com legenda); receber pagamento em dinheiro e ouvir o
   troco; entregar o veículo.
8. **Navegação:** a ordem de foco segue a ordem visual; o foco vai para o título ao abrir a tela;
   nenhum elemento fica fora do alcance do teclado (Tab/Shift+Tab, Enter/Espaço).
9. **Texto a 200%** e **paisagem**: nada cortado nem sobreposto.

## Limitações conhecidas

- A auditoria estática é heurística (não mede ordem de foco nem contraste de imagens); o roteiro
  manual é obrigatório.
- Em dispositivos reais com TalkBack/VoiceOver o roteiro ainda não foi executado (o app foi
  validado por testes automatizados e pelo build web).
- Emojis/símbolos usados como ícones (✓, ✕) são ocultados do leitor e acompanhados de texto.
- Fotos de OS são links externos: a legenda é obrigatória, mas o conteúdo da imagem não é
  verificado.
