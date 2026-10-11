import { useMemo, useState } from 'react';
import { queryKeys } from '../queryKeys';
import { toApiError } from '../services/errors';
import type { Appointment, Availability, Paged, ServiceSummary, Vehicle } from '../types/api';
import { localDateString } from '../utils/format';
import { useApiMutation, useApiQuery } from './useApiQuery';
import { useServices } from './useCatalog';
import { useVehicles } from './useVehicles';

export type AppointmentScope = 'upcoming' | 'past' | 'all';

export function useAppointments(scope: AppointmentScope) {
  return useApiQuery<Appointment[]>(
    queryKeys.appointments(scope),
    async (api) =>
      (await api.get<Paged<Appointment>>(`/v1/appointments?scope=${scope}&pageSize=50`)).data.data,
  );
}

export function useAppointment(id: string) {
  return useApiQuery<Appointment>(
    queryKeys.appointment(id),
    async (api) => (await api.get<Appointment>(`/v1/appointments/${id}`)).data,
  );
}

export function useCancelAppointment(id: string) {
  return useApiMutation<void, Appointment>(
    async (api) => (await api.patch<Appointment>(`/v1/appointments/${id}/cancel`, {})).data,
    { invalidate: [['appointments']] },
  );
}

export const BOOKING_STEPS = ['Veículo', 'Serviços', 'Data', 'Horário', 'Resumo'] as const;
export const BOOKING_DAYS = 14;

/**
 * Estado do assistente de agendamento. Tudo fica no hook, então voltar de passo não perde o que
 * já foi informado (A11Y-19).
 */
export function useBooking(initialServiceId?: string) {
  const vehicles = useVehicles();
  const [step, setStep] = useState(0);
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [serviceIds, setServiceIds] = useState<string[]>(
    initialServiceId ? [initialServiceId] : [],
  );
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [conflict, setConflict] = useState<string>();

  const vehicle: Vehicle | undefined = vehicles.data?.find((item) => item.id === vehicleId);
  const services = useServices(
    { vehicleCategory: vehicle?.category ?? null },
    { enabled: !!vehicle },
  );
  const selected: ServiceSummary[] = useMemo(
    () => (services.data ?? []).filter((service) => serviceIds.includes(service.id)),
    [services.data, serviceIds],
  );

  const days = useMemo(
    () => Array.from({ length: BOOKING_DAYS }, (_, index) => localDateString(index)),
    [],
  );

  const ready = !!vehicleId && serviceIds.length > 0 && !!date;
  const availability = useApiQuery<Availability>(
    queryKeys.availability({ vehicleId, serviceIds, date }),
    async (api) =>
      (
        await api.get<Availability>(
          `/v1/availability?vehicleId=${vehicleId}&serviceIds=${serviceIds.join(',')}&date=${date}`,
        )
      ).data,
    { enabled: ready, staleTime: 0 },
  );

  const create = useApiMutation<void, Appointment>(
    async (api) =>
      (
        await api.post<Appointment>('/v1/appointments', {
          vehicleId,
          serviceIds,
          startsAt: slot,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        })
      ).data,
    { invalidate: [['appointments']] },
  );

  // BR-04: todos os serviços do agendamento precisam do mesmo tipo de box.
  const bayType = selected[0]?.bayType;
  function canAdd(service: ServiceSummary): boolean {
    return !bayType || service.bayType === bayType || serviceIds.includes(service.id);
  }

  function toggleService(service: ServiceSummary) {
    setConflict(undefined);
    setSlot(null);
    setServiceIds((current) => {
      if (current.includes(service.id)) return current.filter((id) => id !== service.id);
      if (current.length >= 5) return current;
      return [...current, service.id];
    });
  }

  const canContinue =
    (step === 0 && !!vehicleId) ||
    (step === 1 && serviceIds.length > 0) ||
    (step === 2 && !!date) ||
    (step === 3 && !!slot) ||
    step === 4;

  async function confirm(): Promise<Appointment | undefined> {
    setConflict(undefined);
    try {
      return await create.mutateAsync();
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.code === 'SLOT_UNAVAILABLE') {
        // Horário tomado por outro cliente: volta à escolha de horário com lista atualizada.
        setSlot(null);
        setStep(3);
        availability.refetch();
      }
      setConflict(apiError.message);
      return undefined;
    }
  }

  return {
    step,
    next: () => setStep((current) => Math.min(current + 1, BOOKING_STEPS.length - 1)),
    back: () => setStep((current) => Math.max(current - 1, 0)),
    canContinue,
    vehicles,
    vehicleId,
    selectVehicle: (id: string) => {
      setVehicleId(id);
      setServiceIds([]);
      setSlot(null);
    },
    vehicle,
    services,
    serviceIds,
    selected,
    toggleService,
    canAdd,
    days,
    date,
    selectDate: (value: string) => {
      setDate(value);
      setSlot(null);
    },
    availability,
    slot,
    selectSlot: setSlot,
    notes,
    setNotes,
    confirm,
    confirming: create.isPending,
    conflict,
  };
}
