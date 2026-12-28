// @vitest-environment jsdom
// A meta escolhida na tela vale mais que a antiga, que ainda esperava o envio.
import { afterEach, expect, it, vi } from 'vitest';
import type { Api, Visitor } from '../api/client.ts';
import { guestStore } from '../storage/guest.ts';
import type { Sync } from '../sync/index.ts';
import { accountSource, guestSource } from './source.ts';

afterEach(() => localStorage.clear());

const api = () => ({ weeklyGoal: vi.fn(async () => {}) }) as unknown as Api;

it('salvar uma meta descarta a antiga do visitante', async () => {
  localStorage.setItem('fluengo.guest.v1.goal.en', '6');
  await guestSource(api(), {} as Sync, {} as Visitor).saveWeeklyGoal('en', 3);
  expect(guestStore.legacyGoals()).toEqual([]);
});

it('e a antiga da conta, sem tocar na de outro curso', async () => {
  localStorage.setItem('fluengo.guest.v1.goal.@a.en', '6');
  localStorage.setItem('fluengo.guest.v1.goal.@a.es-CO', '5');
  await accountSource(api(), {} as Sync, 'a').saveWeeklyGoal('en', 3);
  expect(guestStore.legacyGoals('a')).toEqual([{ course: 'es-CO', days: 5 }]);
});
