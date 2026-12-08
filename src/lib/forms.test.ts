import { z } from 'zod';
import { emailText, optionalDocument, optionalEmail, requiredChoice, requiredText } from './forms';

const messages = (result: { error?: z.ZodError }) => result.error?.issues.map((i) => i.message) ?? [];

describe('form schema pieces', () => {
  it('requiredText refuses empty or blank text and keeps what was typed', () => {
    const schema = requiredText('obrigatório');

    expect(messages(schema.safeParse(''))).toEqual(['obrigatório']);
    expect(messages(schema.safeParse('   '))).toEqual(['obrigatório']);
    expect(schema.parse(' Ana ')).toBe(' Ana ');
  });

  it('emailText checks the format the screens check, spaces around do not count', () => {
    const schema = emailText('email inválido');

    expect(schema.safeParse(' ana@fast.com.br ').success).toBe(true);
    expect(messages(schema.safeParse('ana@fast'))).toEqual(['email inválido']);
    expect(messages(schema.safeParse(''))).toEqual(['email inválido']);
  });

  it('optionalEmail accepts empty or an email', () => {
    const schema = optionalEmail('email inválido');

    expect(schema.safeParse('  ').success).toBe(true);
    expect(schema.safeParse(' ana@fast.com.br ').success).toBe(true);
    expect(messages(schema.safeParse('ana@fast'))).toEqual(['email inválido']);
  });

  it('optionalDocument accepts empty, a CPF (11 digits) or a CNPJ (14 digits), with or without the mask', () => {
    const schema = optionalDocument('CPF ou CNPJ inválido');

    expect(schema.safeParse('').success).toBe(true);
    expect(schema.safeParse('123.456.789-09').success).toBe(true);
    expect(schema.safeParse('12.345.678/0001-95').success).toBe(true);
    expect(messages(schema.safeParse('1234567890'))).toEqual(['CPF ou CNPJ inválido']);
  });

  it('requiredChoice refuses null and outputs the chosen value', () => {
    const schema = requiredChoice(z.enum(['a', 'b']), 'escolha');

    expect(messages(schema.safeParse(null))).toEqual(['escolha']);
    expect(schema.parse('b')).toBe('b');
  });
});
