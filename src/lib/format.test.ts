import { describe, expect, it } from 'vitest';
import { clientLabel, clientShortName, formatDocument } from './format';

describe('clientLabel', () => {
  it('shows the trade name with the legal name in parentheses (02, R9)', () => {
    expect(clientLabel({ name: 'Sol Comércio de Pães Ltda', trade_name: 'Padaria Sol' })).toBe(
      'Padaria Sol (Sol Comércio de Pães Ltda)',
    );
  });

  it('shows only the name when there is no trade name, or when it is the same name', () => {
    expect(clientLabel({ name: 'Maria Souza', trade_name: null })).toBe('Maria Souza');
    expect(clientLabel({ name: 'Maria Souza' })).toBe('Maria Souza');
    expect(clientLabel({ name: 'PADARIA SOL', trade_name: 'Padaria Sol' })).toBe('PADARIA SOL');
  });
});

describe('clientShortName', () => {
  it('greets by the trade name, or by the name without one', () => {
    expect(clientShortName({ name: 'Sol Comércio de Pães Ltda', trade_name: 'Padaria Sol' })).toBe('Padaria Sol');
    expect(clientShortName({ name: 'Maria Souza', trade_name: null })).toBe('Maria Souza');
  });
});

describe('formatDocument', () => {
  it('masks a CPF and a CNPJ, and returns anything else as it came', () => {
    expect(formatDocument('12345678909')).toBe('123.456.789-09');
    expect(formatDocument('12345678000195')).toBe('12.345.678/0001-95');
    expect(formatDocument('123')).toBe('123');
    expect(formatDocument(null)).toBe('');
  });
});
