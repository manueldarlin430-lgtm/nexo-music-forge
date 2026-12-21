import type { FutureIdea, MusicProject } from '../types/music';
import { DEFAULT_FUTURE_IDEAS } from '../data/defaultIdeas';

const DB_NAME = 'nexo_music_forge_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const LS_PROJECTS_KEY = 'nexo_music_forge_projects_v1';
const LS_ACTIVE_ID_KEY = 'nexo_music_forge_active_id_v1';
const LS_IDEAS_KEY = 'nexo_music_forge_ideas_v1';

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readProjectsLocalStorage(): MusicProject[] {
  try {
    const raw = localStorage.getItem(LS_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeProjectsLocalStorage(projects: MusicProject[]): void {
  try {
    localStorage.setItem(LS_PROJECTS_KEY, JSON.stringify(projects));
  } catch {
    // Ignore quota errors gracefully since IndexedDB holds the primary copy
  }
}

export async function loadAllProjects(): Promise<MusicProject[]> {
  const db = await openDatabase();
  if (db) {
    try {
      const items = await new Promise<MusicProject[]>((resolve, reject) => {
        const tx = db.transaction(STORE_PROJECTS, 'readonly');
        const store = tx.objectStore(STORE_PROJECTS);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as MusicProject[]) || []);
        req.onerror = () => reject(req.error);
      });
      if (items.length > 0) {
        items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        return items;
      }
    } catch {
      // Fallback below
    }
  }
  const fallback = readProjectsLocalStorage();
  fallback.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return fallback;
}

export async function saveProjectToDb(project: MusicProject): Promise<void> {
  const updated: MusicProject = { ...project, updatedAt: new Date().toISOString() };
  const db = await openDatabase();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_PROJECTS, 'readwrite');
        const store = tx.objectStore(STORE_PROJECTS);
        store.put(updated);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // continue to localStorage mirror
    }
  }
  const existing = readProjectsLocalStorage();
  const idx = existing.findIndex((p) => p.id === updated.id);
  if (idx >= 0) {
    existing[idx] = updated;
  } else {
    existing.unshift(updated);
  }
  writeProjectsLocalStorage(existing);
  try {
    localStorage.setItem(LS_ACTIVE_ID_KEY, updated.id);
  } catch {
    // ignore
  }
}

export async function deleteProjectFromDb(projectId: string): Promise<void> {
  const db = await openDatabase();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_PROJECTS, 'readwrite');
        const store = tx.objectStore(STORE_PROJECTS);
        store.delete(projectId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // continue
    }
  }
  const existing = readProjectsLocalStorage().filter((p) => p.id !== projectId);
  writeProjectsLocalStorage(existing);
}

export function getLastActiveProjectId(): string | null {
  try {
    return localStorage.getItem(LS_ACTIVE_ID_KEY);
  } catch {
    return null;
  }
}

export function setLastActiveProjectId(id: string): void {
  try {
    localStorage.setItem(LS_ACTIVE_ID_KEY, id);
  } catch {
    // ignore
  }
}

export function loadFutureIdeas(): FutureIdea[] {
  try {
    const raw = localStorage.getItem(LS_IDEAS_KEY);
    if (!raw) return DEFAULT_FUTURE_IDEAS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_FUTURE_IDEAS;
  } catch {
    return DEFAULT_FUTURE_IDEAS;
  }
}

export function saveFutureIdeas(ideas: FutureIdea[]): void {
  try {
    localStorage.setItem(LS_IDEAS_KEY, JSON.stringify(ideas));
  } catch {
    // ignore
  }
}
