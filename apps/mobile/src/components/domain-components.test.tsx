import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { formatCurrency, formatDateLong, formatDuration, formatTime } from '../utils/format';
import { isValidPlate, maskPlate, normalizePlate, spellPlate } from '../utils/plate';
import { ChoiceChips } from './ChoiceChips';
import { PlateInput } from './PlateInput';
import { PriceSummary } from './PriceSummary';
import { StatusTimeline } from './StatusTimeline';
import { TimeSlotPicker } from './TimeSlotPicker';
import { describeVehicle } from './VehicleCard';

describe('placa', () => {
  it('normaliza, mascara e valida', () => {
    expect(normalizePlate(' abc-1d23 ')).toBe('ABC1D23');
    expect(normalizePlate('abc1d23999')).toBe('ABC1D23');
    expect(maskPlate('ABC1D23')).toBe('ABC-1D23');
    expect(maskPlate('AB')).toBe('AB');
    expect(isValidPlate('ABC1D23')).toBe(true);
    expect(isValidPlate('ABC1234')).toBe(true);
    expect(isValidPlate('AB12345')).toBe(false);
    expect(spellPlate('ABC1D23')).toBe('A B C 1 D 2 3');
  });
});

describe('formatação', () => {
  it('usa pt-BR e o fuso da unidade', () => {
    expect(formatCurrency(12000).replace(/\s/g, ' ')).toBe('R$ 120,00');
    // 12:00Z = 09:00 em UTC-3
    expect(formatTime('2026-10-12T12:00:00Z')).toBe('09:00');
    expect(formatDateLong('2026-10-12T12:00:00Z')).toBe('segunda-feira, 12 de outubro');
    expect(formatDuration(90)).toBe('1 h 30 min');
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(120)).toBe('2 h');
  });
});

describe('PlateInput', () => {
  function Harness() {
    const [value, setValue] = useState('');
    return <PlateInput value={value} onChange={setValue} />;
  }

  it('digita em minúsculas e exibe a máscara em maiúsculas', () => {
    render(<Harness />);
    const field = screen.getByLabelText('Placa do veículo');
    fireEvent.changeText(field, 'abc1d23');
    expect(screen.getByLabelText('Placa do veículo').props.value).toBe('ABC-1D23');
  });

  it('mostra erro em texto para placa completa inválida', () => {
    function Invalid() {
      const [value, setValue] = useState('AB12345');
      return <PlateInput value={value} onChange={setValue} />;
    }
    render(<Invalid />);
    expect(screen.getByText('Placa inválida.')).toBeTruthy();
  });
});

describe('ChoiceChips', () => {
  it('expõe radiogroup, radios com estado e seleção única', () => {
    const onChange = jest.fn();
    render(
      <ChoiceChips
        groupLabel="Categoria do veículo"
        value="HATCH"
        onChange={onChange}
        options={[
          { value: 'HATCH', label: 'Hatch' },
          { value: 'SEDAN', label: 'Sedan', description: 'a partir de R$ 50,00' },
        ]}
      />,
    );
    // O grupo não é `accessible` (não engole os filhos), então a consulta é pelo rótulo.
    const group = screen.getByLabelText('Categoria do veículo');
    expect(group.props.accessibilityRole).toBe('radiogroup');
    const hatch = screen.getByRole('radio', { name: 'Hatch' });
    expect(hatch.props.accessibilityState.checked).toBe(true);

    fireEvent.press(screen.getByRole('radio', { name: 'Sedan, a partir de R$ 50,00' }));
    expect(onChange).toHaveBeenCalledWith('SEDAN');
  });
});

describe('TimeSlotPicker', () => {
  const slots = ['2026-10-12T12:00:00Z', '2026-10-12T12:30:00Z'];

  it('cada horário tem rótulo completo e seleção única', () => {
    const onChange = jest.fn();
    render(<TimeSlotPicker slots={slots} value={slots[0]!} onChange={onChange} />);
    const first = screen.getByRole('radio', { name: '09:00, segunda-feira, 12 de outubro' });
    expect(first.props.accessibilityState.checked).toBe(true);
    fireEvent.press(screen.getByRole('radio', { name: '09:30, segunda-feira, 12 de outubro' }));
    expect(onChange).toHaveBeenCalledWith(slots[1]);
  });

  it('sem horários, anuncia o aviso em live region', () => {
    render(<TimeSlotPicker slots={[]} value={null} onChange={() => undefined} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/Não há horários livres/);
  });
});

describe('StatusTimeline', () => {
  const steps = [
    { key: 'a', label: 'Aberta' },
    { key: 'b', label: 'Em andamento' },
    { key: 'c', label: 'Pronta' },
  ];

  it('descreve em texto etapa concluída, atual e pendente', () => {
    render(<StatusTimeline steps={steps} currentIndex={1} />);
    expect(screen.getByLabelText('Aberta, concluída')).toBeTruthy();
    expect(screen.getByLabelText('Em andamento, etapa atual')).toBeTruthy();
    expect(screen.getByLabelText('Pronta, pendente')).toBeTruthy();
  });

  it('marca a etapa interrompida quando cancelado', () => {
    render(<StatusTimeline steps={steps} currentIndex={1} cancelled />);
    expect(screen.getByLabelText('Em andamento, interrompida')).toBeTruthy();
  });
});

describe('PriceSummary e VehicleCard', () => {
  it('lê cada linha de uma vez e mostra o saldo', () => {
    render(
      <PriceSummary
        lines={[{ key: '1', label: 'Troca de óleo', amountInCents: 12000 }]}
        totalInCents={12000}
        paidInCents={5000}
      />,
    );
    expect(screen.getByLabelText(/Troca de óleo, R\$\s120,00/)).toBeTruthy();
    expect(screen.getByLabelText(/Saldo a pagar, R\$\s70,00/)).toBeTruthy();
  });

  it('descreve o veículo sem IDs técnicos', () => {
    expect(
      describeVehicle({
        id: 'uuid-123',
        plate: 'ABC1D23',
        make: 'Fiat',
        model: 'Argo',
        color: 'Preto',
        category: 'HATCH',
      }),
    ).toBe('Fiat Argo, placa A B C 1 D 2 3, preto, hatch');
  });
});
