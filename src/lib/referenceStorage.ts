import type { ReferencePoseRecord, TechniqueId, ViewAngle } from '../types/pjok';

const STORAGE_KEY = 'volitrack_pjok_reference_poses_v1';

export type ReferencePoseMap = Record<string, ReferencePoseRecord>;

export function getReferenceKey(techniqueId: TechniqueId, viewAngle: ViewAngle): string {
  return `${techniqueId}:${viewAngle}`;
}

export function loadAllReferences(): ReferencePoseMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as ReferencePoseMap;
  } catch {
    return {};
  }
}

export function saveReferenceMap(map: ReferencePoseMap): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}
