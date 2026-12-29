// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadReminderIcs } from './ics.ts';
import { applyLocale } from '../language/locale.ts';
import { Reminder } from './Reminder.tsx';

afterEach(() => {
  cleanup();
  applyLocale(null);
  localStorage.clear();
});

describe('lembrete diário no Perfil', () => {
  it('pede o horário e baixa o .ics em português', async () => {
    applyLocale('pt-BR');
    const download = vi.fn();
    render(<Reminder download={download} now={() => new Date(2026, 11, 29, 10, 0, 0)} />);
    const time = screen.getByLabelText('Horário do lembrete') as HTMLInputElement;
    expect(time.value).toBe('19:00');
    fireEvent.change(time, { target: { value: '07:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pôr na minha agenda' }));
    expect(download).toHaveBeenCalledTimes(1);
    const [content, filename] = download.mock.calls[0]! as [string, string];
    expect(filename).toBe('fluengo-lembrete.ics');
    expect(content).toContain('DTSTART:20261229T073000');
    expect(content).toContain('RRULE:FREQ=DAILY');
    expect(content).toContain('BEGIN:VALARM');
    expect(content).toContain('SUMMARY:Praticar idiomas no Fluengo');
    expect(await screen.findByRole('status')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toMatch(/Arquivo de agenda baixado/);
  });

  it('fica em espanhol na tela em espanhol', async () => {
    applyLocale('es-CO');
    const download = vi.fn();
    render(<Reminder download={download} now={() => new Date(2026, 11, 29, 10, 0, 0)} />);
    expect(screen.getByRole('heading', { name: 'Recordatorio diario' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Hora del recordatorio'), {
      target: { value: '08:15' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Poner en mi agenda' }));
    expect(download).toHaveBeenCalledWith(
      expect.stringContaining('SUMMARY:Practicar idiomas en Fluengo'),
      'fluengo-recordatorio.ics',
    );
    expect((await screen.findByRole('status')).textContent).toMatch(/Archivo de agenda descargado/);
  });

  it('baixa o blob .ics com nome localizado e revoga o endereço temporário', () => {
    applyLocale('pt-BR');
    let blob: Blob | undefined;
    const create = vi.fn((value: Blob) => {
      blob = value;
      return 'blob:fluengo-ics';
    });
    const revoke = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    Object.defineProperty(URL, 'createObjectURL', {
      value: create,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: revoke,
      configurable: true,
      writable: true,
    });
    let clickedDownload = '';
    let clickedHref: string | null = null;
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clickedDownload = this.download;
      clickedHref = this.getAttribute('href');
    });
    try {
      downloadReminderIcs('BEGIN:VCALENDAR\r\n', 'fluengo-lembrete.ics');
      expect(click).toHaveBeenCalledTimes(1);
      expect(create).toHaveBeenCalledTimes(1);
      expect(blob?.type).toBe('text/calendar;charset=utf-8');
      expect(clickedDownload).toBe('fluengo-lembrete.ics');
      expect(clickedHref).toBe('blob:fluengo-ics');
      expect(revoke).toHaveBeenCalledWith('blob:fluengo-ics');
      expect(document.querySelector('a')).toBeNull();
    } finally {
      Object.defineProperty(URL, 'createObjectURL', {
        value: originalCreate,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(URL, 'revokeObjectURL', {
        value: originalRevoke,
        configurable: true,
        writable: true,
      });
    }
  });

  it('avisa quando o horário está vazio e quando o download falha', async () => {
    applyLocale('pt-BR');
    const download = vi.fn();
    render(<Reminder download={download} />);
    fireEvent.change(screen.getByLabelText('Horário do lembrete'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pôr na minha agenda' }));
    expect(screen.getByRole('alert').textContent).toBe('Escolha um horário.');
    expect(download).not.toHaveBeenCalled();

    download.mockImplementation(() => {
      throw new Error('sem espaço');
    });
    fireEvent.change(screen.getByLabelText('Horário do lembrete'), { target: { value: '20:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pôr na minha agenda' }));
    await screen.findByText('Não deu para preparar o arquivo. Tente de novo.');
    expect(screen.queryByRole('status')).toBeNull();
  });
});
