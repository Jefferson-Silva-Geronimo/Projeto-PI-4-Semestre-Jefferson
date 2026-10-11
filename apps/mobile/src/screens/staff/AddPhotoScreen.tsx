import { addPhotoSchema } from '@autocenter/contracts';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import '../../setupZod';
import { AppButton } from '../../components/AppButton';
import { AppTextField } from '../../components/AppTextField';
import { ChoiceChips } from '../../components/ChoiceChips';
import { FeedbackMessage } from '../../components/FeedbackMessage';
import { Screen } from '../../components/Screen';
import { ScreenTitle } from '../../components/ScreenTitle';
import { useAddPhoto } from '../../hooks/useStaff';
import type { StaffStackParamList } from '../../navigation/types';

const STAGES = [
  { value: 'CHECK_IN', label: 'Entrada' },
  { value: 'DAMAGE', label: 'Avaria' },
  { value: 'PROGRESS', label: 'Andamento' },
  { value: 'CHECK_OUT', label: 'Saída' },
];

/** Fotos entram por link (sem upload); a legenda é o texto alternativo (A11Y-10). */
export function AddPhotoScreen({
  navigation,
  route,
}: NativeStackScreenProps<StaffStackParamList, 'AddPhoto'>) {
  const { workOrderId } = route.params;
  const add = useAddPhoto(workOrderId);
  const [stage, setStage] = useState('CHECK_IN');
  const [url, setUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit() {
    const parsed = addPhotoSchema.safeParse({ stage, url: url.trim(), caption });
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '_');
        if (!(key in found)) found[key] = issue.message;
      }
      setErrors(found);
      return;
    }
    setErrors({});
    add.mutate(parsed.data, { onSuccess: () => navigation.goBack() });
  }

  return (
    <Screen>
      <ScreenTitle>Adicionar foto</ScreenTitle>
      <FeedbackMessage message={add.error?.message} />
      <ChoiceChips groupLabel="Etapa" options={STAGES} value={stage} onChange={setStage} />
      <AppTextField
        label="Link da imagem"
        hint="Endereço que começa com https://"
        value={url}
        onChangeText={setUrl}
        error={errors.url}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
      />
      <AppTextField
        label="Legenda (descreve a foto para leitores de tela)"
        value={caption}
        onChangeText={setCaption}
        error={errors.caption}
        multiline
      />
      <AppButton
        title="Salvar foto"
        onPress={submit}
        loading={add.isPending}
        loadingLabel="Salvando"
      />
    </Screen>
  );
}
