// O dia do servidor para atividade, estatística e limpeza: um só fuso para todos.
import { localDay } from '@fluengo/learning';
import { defaultTimeZone } from '../progress/zone.ts';

export const serverDay = (instant: Date) => localDay(instant.toISOString(), defaultTimeZone);
