import { expect, it } from 'vitest';
import { memoryStorage } from '../testing/memory.ts';
import { codeRequest } from './codeRequest.ts';

it('guarda só o pedido, o e-mail e o prazo, nunca código nem senha', () => {
  const storage = memoryStorage();
  const request = { requestId: 'r', email: 'voce@example.com', deadline: 123 };
  codeRequest('register', storage).save({ ...request, code: '123456', password: 'x' } as never);
  expect(storage.getItem(storage.key(0)!)).toBe(JSON.stringify(request));
  expect(codeRequest('register', storage).read()).toEqual(request);
  expect(codeRequest('reset', storage).read()).toBeNull();
  codeRequest('register', storage).save(null);
  expect(storage.length).toBe(0);
});
