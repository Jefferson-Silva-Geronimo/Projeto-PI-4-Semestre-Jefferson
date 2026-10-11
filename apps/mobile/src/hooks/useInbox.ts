import { queryKeys } from '../queryKeys';
import type { AppNotification, Paged, Reminder } from '../types/api';
import { useApiMutation, useApiQuery } from './useApiQuery';

export function useNotifications() {
  return useApiQuery<Paged<AppNotification> & { unread: number }>(
    queryKeys.notifications,
    async (api) => (await api.get('/v1/notifications?pageSize=50')).data,
  );
}

export function useMarkNotificationRead() {
  return useApiMutation<string, void>(
    async (api, id) => {
      await api.patch(`/v1/notifications/${id}/read`);
    },
    { invalidate: [queryKeys.notifications] },
  );
}

export function useReminders() {
  return useApiQuery<Reminder[]>(
    queryKeys.reminders,
    async (api) => (await api.get<{ data: Reminder[] }>('/v1/reminders')).data.data,
  );
}

export function useUpdateReminder() {
  return useApiMutation<{ id: string; status: 'DONE' | 'DISMISSED' }, void>(
    async (api, input) => {
      await api.patch(`/v1/reminders/${input.id}`, { status: input.status });
    },
    { invalidate: [queryKeys.reminders] },
  );
}
