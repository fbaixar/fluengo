// Curso já visto fica no aparelho para a decisão de público e a trilha funcionarem sem rede.
import { courseDetailResponseSchema, type CourseDetail, type CourseId } from '@fluengo/contracts';
import { ApiFailure, api } from './client.ts';

const cachePrefix = 'fluengo.course.v1.';
let memory: Map<CourseId, CourseDetail> | undefined;

function parse(raw: string | null): CourseDetail | undefined {
  if (!raw) return undefined;
  try {
    return courseDetailResponseSchema.parse(JSON.parse(raw));
  } catch {
    return undefined;
  }
}

function readCached(id: CourseId): CourseDetail | undefined {
  try {
    const storage = window.localStorage;
    const raw = storage.getItem(cachePrefix + id);
    return parse(raw) ?? memory?.get(id);
  } catch {
    return memory?.get(id);
  }
}

function writeCached(detail: CourseDetail) {
  const id = detail.course.id;
  try {
    window.localStorage.setItem(cachePrefix + id, JSON.stringify(detail));
    memory?.delete(id);
  } catch {
    (memory ??= new Map()).set(id, detail);
  }
}

export async function loadCourse(id: CourseId): Promise<CourseDetail> {
  try {
    const detail = await api.course(id);
    writeCached(detail);
    return detail;
  } catch (error) {
    const cached = readCached(id);
    if (cached && error instanceof ApiFailure && error.kind === 'offline') return cached;
    throw error;
  }
}
