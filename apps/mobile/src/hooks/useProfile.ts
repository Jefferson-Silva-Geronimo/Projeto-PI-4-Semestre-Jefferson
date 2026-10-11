import {
  type AuthSession,
  type AuthUser,
  deleteAccountSchema,
  updateProfileSchema,
} from '@autocenter/contracts';
import { useState } from 'react';
import { Platform, Share } from 'react-native';
import '../setupZod';
import { useApi, useAuth } from '../contexts/AuthContext';
import { useSubmit } from './useSubmit';

export function useEditProfile(onDone?: () => void) {
  const { user, api, updateUser, replaceSession } = useAuth();
  const submit = useSubmit();
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function onSubmit() {
    const payload: Record<string, string> = {};
    if (name.trim() && name.trim() !== user?.name) payload.name = name.trim();
    if (phone && phone.replace(/\D/g, '') !== user?.phone) payload.phone = phone;
    if (newPassword) {
      payload.newPassword = newPassword;
      payload.currentPassword = currentPassword;
    }

    const parsed = updateProfileSchema.safeParse(payload);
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

    const result = await submit.run(async () => {
      const response = await api.patch<{ user: AuthUser; session?: AuthSession }>(
        '/v1/auth/me',
        payload,
      );
      if (response.data.session) await replaceSession(response.data.session);
      else await updateUser(response.data.user);
      return true;
    });
    if (result) onDone?.();
  }

  return {
    name,
    setName,
    phone,
    setPhone,
    currentPassword,
    setCurrentPassword,
    newPassword,
    setNewPassword,
    errors: { ...errors, ...submit.serverFieldErrors },
    formError: submit.error?.message,
    loading: submit.loading,
    onSubmit,
  };
}

/** RF-AUT-06: exportação e exclusão de conta (LGPD). */
export function usePrivacy() {
  const api = useApi();
  const { signOut } = useAuth();
  const exportSubmit = useSubmit();
  const deleteSubmit = useSubmit();
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string>();

  async function exportData() {
    await exportSubmit.run(async () => {
      const response = await api.get('/v1/auth/me/export');
      const json = JSON.stringify(response.data, null, 2);
      if (Platform.OS === 'web') {
        // Na web não há folha de compartilhamento: baixa o arquivo JSON.
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'meus-dados-autocenter.json';
        link.click();
        URL.revokeObjectURL(url);
      } else {
        await Share.share({ title: 'Meus dados — AutoCenter', message: json });
      }
    });
  }

  async function deleteAccount() {
    const parsed = deleteAccountSchema.safeParse({ password });
    if (!parsed.success) {
      setPasswordError('Informe a senha para confirmar.');
      return;
    }
    setPasswordError(undefined);
    const done = await deleteSubmit.run(async () => {
      await api.delete('/v1/auth/me', { data: { password } });
      return true;
    });
    if (done) await signOut();
  }

  return {
    password,
    setPassword,
    passwordError,
    exportData,
    exporting: exportSubmit.loading,
    exportError: exportSubmit.error?.message,
    deleteAccount,
    deleting: deleteSubmit.loading,
    deleteError: deleteSubmit.error?.message,
  };
}
