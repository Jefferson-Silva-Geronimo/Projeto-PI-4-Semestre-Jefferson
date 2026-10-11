import { Text } from 'react-native';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useTheme } from '../../theme/ThemeContext';

// Texto provisório: o negócio deve substituir pelo documento jurídico definitivo (RF-GES-03).
const SECTIONS: { title: string; body: string }[] = [
  {
    title: 'Termos de uso',
    body: 'Ao criar uma conta, você concorda em fornecer informações verdadeiras e em usar o aplicativo para agendar serviços, acompanhar ordens de serviço e comprar produtos da loja.',
  },
  {
    title: 'Política de privacidade',
    body: 'Tratamos seus dados (nome, contato, veículos e histórico de serviços) para executar os serviços contratados e cumprir obrigações legais, conforme a LGPD. Você pode exportar ou excluir sua conta a qualquer momento no perfil.',
  },
  {
    title: 'Pagamentos',
    body: 'Serviços são pagos na loja. Produtos podem ser pagos pelo aplicativo por meio do Mercado Pago; não armazenamos dados de cartão.',
  },
];

export function TermsScreen() {
  const { colors } = useTheme();
  return (
    <Screen>
      <ScreenTitle>Termos e privacidade</ScreenTitle>
      {SECTIONS.map((section) => (
        <Text key={section.title} style={{ color: colors.textPrimary, fontSize: 16 }}>
          <Text accessibilityRole="header" style={{ fontWeight: '700' }}>
            {section.title}
            {'\n'}
          </Text>
          {section.body}
        </Text>
      ))}
    </Screen>
  );
}
