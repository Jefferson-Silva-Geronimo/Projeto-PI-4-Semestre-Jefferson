import {
  type UpdateVehicleInput,
  type VehicleInput,
  updateVehicleSchema,
  vehicleInputSchema,
} from '@autocenter/contracts';
import { useEffect, useState } from 'react';
import '../setupZod';
import { queryKeys } from '../queryKeys';
import type { Vehicle } from '../types/api';
import { useApiMutation, useApiQuery } from './useApiQuery';
import { useSubmit } from './useSubmit';

export function useVehicles() {
  return useApiQuery<Vehicle[]>(queryKeys.vehicles, async (api) => {
    const response = await api.get<{ data: Vehicle[] }>('/v1/vehicles');
    return response.data.data;
  });
}

export function useVehicleHistory(id: string) {
  return useApiQuery<{
    activeWarranties: number;
    workOrders: {
      id: string;
      number: number;
      status: string;
      odometerKm: number | null;
      totalInCents: number;
      deliveredAt: string | null;
      warrantyUntil: string | null;
      items: { kind: string; description: string; quantity: number; subtotalInCents: number }[];
    }[];
  }>(
    queryKeys.vehicleHistory(id),
    async (api) => (await api.get(`/v1/vehicles/${id}/history`)).data,
  );
}

interface FormValues {
  plate: string;
  make: string;
  model: string;
  year: string;
  color: string;
  category: VehicleInput['category'] | null;
  fuel: NonNullable<VehicleInput['fuel']> | null;
  odometerKm: string;
  notes: string;
}

const EMPTY: FormValues = {
  plate: '',
  make: '',
  model: '',
  year: '',
  color: '',
  category: null,
  fuel: null,
  odometerKm: '',
  notes: '',
};

export function useVehicleForm(vehicleId?: string, onDone?: () => void, onDeleted?: () => void) {
  const existing = useApiQuery<Vehicle>(
    queryKeys.vehicle(vehicleId ?? 'new'),
    async (api) => (await api.get(`/v1/vehicles/${vehicleId}`)).data,
    { enabled: !!vehicleId },
  );
  const [values, setValues] = useState<FormValues>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = useSubmit();

  useEffect(() => {
    const vehicle = existing.data;
    if (!vehicle) return;
    setValues({
      plate: vehicle.plate,
      make: vehicle.make,
      model: vehicle.model,
      year: String(vehicle.year),
      color: vehicle.color,
      category: vehicle.category,
      fuel: (vehicle.fuel as FormValues['fuel']) ?? null,
      odometerKm: vehicle.odometerKm === null ? '' : String(vehicle.odometerKm),
      notes: vehicle.notes ?? '',
    });
  }, [existing.data]);

  const save = useApiMutation<VehicleInput | UpdateVehicleInput, Vehicle>(
    async (api, input) =>
      (vehicleId
        ? await api.patch(`/v1/vehicles/${vehicleId}`, input)
        : await api.post('/v1/vehicles', input)
      ).data,
    { invalidate: [queryKeys.vehicles] },
  );
  const remove = useApiMutation<void, void>(
    async (api) => {
      await api.delete(`/v1/vehicles/${vehicleId}`);
    },
    { invalidate: [queryKeys.vehicles] },
  );

  const setField = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  async function onSubmit() {
    const payload = {
      plate: values.plate,
      make: values.make,
      model: values.model,
      year: Number(values.year),
      color: values.color,
      category: values.category ?? undefined,
      fuel: values.fuel ?? undefined,
      odometerKm: values.odometerKm === '' ? undefined : Number(values.odometerKm),
      notes: values.notes || undefined,
    };
    const parsed = (vehicleId ? updateVehicleSchema : vehicleInputSchema).safeParse(payload);
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '_');
        if (!(key in found)) found[key] = issue.message;
      }
      if (!values.category) found.category = 'Escolha a categoria do veículo.';
      setErrors(found);
      return;
    }
    setErrors({});
    const result = await submit.run(() => save.mutateAsync(parsed.data as VehicleInput));
    if (result) onDone?.();
  }

  async function onDelete() {
    const ok = await submit.run(async () => {
      await remove.mutateAsync();
      return true;
    });
    if (ok) (onDeleted ?? onDone)?.();
  }

  return {
    values,
    setField,
    errors: { ...errors, ...submit.serverFieldErrors },
    formError: submit.error?.message,
    loading: submit.loading || existing.isLoading,
    loadError: existing.error,
    onSubmit,
    onDelete,
  };
}
