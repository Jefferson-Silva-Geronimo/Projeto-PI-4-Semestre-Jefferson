import { Image, Text, View } from 'react-native';
import type { ProductCategory } from '@autocenter/contracts';
import { useTheme } from '../theme/ThemeContext';

const CATEGORY_GLYPH: Record<ProductCategory, string> = {
  OLEO: '🛢️',
  ADITIVO: '🧪',
  LIMPEZA: '🧼',
  ACESSORIOS: '🧰',
  PNEUS: '🛞',
  BATERIAS: '🔋',
  ILUMINACAO: '💡',
  FILTROS: '⚙️',
  FREIOS: '🛑',
  OUTROS: '🚗',
};

interface ProductVisualProps {
  category: ProductCategory;
  name: string;
  imageUrl?: string | null;
  /** `hero` ocupa a largura (detalhe); `thumb` é o quadrado da lista. */
  variant?: 'hero' | 'thumb';
}

/**
 * Imagem do produto ou, sem foto, um ícone da categoria sobre fundo de marca. O ícone é decorativo
 * (oculto ao leitor de tela): o nome e a categoria já estão em texto ao lado.
 */
export function ProductVisual({ category, name, imageUrl, variant = 'hero' }: ProductVisualProps) {
  const { colors } = useTheme();
  const hero = variant === 'hero';

  if (imageUrl) {
    return (
      <View
        style={{
          width: hero ? '100%' : 64,
          height: hero ? 260 : 64,
          borderRadius: hero ? 20 : 12,
          backgroundColor: colors.surfaceAlt,
          overflow: 'hidden',
        }}
      >
        <Image
          source={{ uri: imageUrl }}
          accessibilityLabel={hero ? `Foto de ${name}` : undefined}
          accessible={hero}
          style={{ width: '100%', height: '100%' }}
          resizeMode={hero ? 'contain' : 'cover'}
        />
      </View>
    );
  }

  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      aria-hidden
      style={{
        width: hero ? '100%' : 64,
        height: hero ? 220 : 64,
        borderRadius: hero ? 20 : 12,
        backgroundColor: colors.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {hero ? (
        <>
          <View
            style={{
              position: 'absolute',
              width: 260,
              height: 260,
              borderRadius: 130,
              backgroundColor: colors.surface,
              opacity: 0.7,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: 170,
              height: 170,
              borderRadius: 85,
              backgroundColor: colors.divider,
              opacity: 0.6,
            }}
          />
        </>
      ) : null}
      <Text style={{ fontSize: hero ? 84 : 30 }}>{CATEGORY_GLYPH[category]}</Text>
      {hero ? (
        <Text
          style={{
            position: 'absolute',
            bottom: 12,
            color: colors.textMuted,
            fontSize: 12,
            fontWeight: '700',
            letterSpacing: 2,
          }}
        >
          AUTOCENTER
        </Text>
      ) : null}
    </View>
  );
}
