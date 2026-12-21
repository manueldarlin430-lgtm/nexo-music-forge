import type { MusicProject } from '../types/music';
import { KEY_ROOT_SPANISH, SCALE_DEFINITIONS } from '../data/theory';

export function safeFileName(title: string, ext: string): string {
  const cleaned = (title || 'nexo-proyecto')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${cleaned || 'nexo-proyecto'}.${ext}`;
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportLyricsToTxtBlob(project: MusicProject): Blob {
  const lines: string[] = [
    '====================================================',
    `  NEXO MUSIC FORGE — Hoja de canción y letra`,
    '====================================================',
    `Título:       ${project.title}`,
    `Género:       ${project.genreLabel}${project.subgenre ? ` / ${project.subgenre}` : ''}`,
    `BPM:          ${project.bpm}`,
    `Tonalidad:    ${KEY_ROOT_SPANISH[project.keyRoot]} ${SCALE_DEFINITIONS[project.scale].name}`,
    `Compás:       ${project.timeSignature}`,
    `Compases:     ${project.bars}`,
    `Ambiente:     ${project.mood}`,
    `Idioma:       ${project.language}`,
    `Tema:         ${project.topic}`,
    `Progresión:   ${project.chordProgression.join(' - ')}`,
    '----------------------------------------------------',
    '',
  ];

  project.lyrics.forEach((section) => {
    lines.push(`[${section.label.toUpperCase()}]`);
    lines.push(section.text.trim() || '(Sin letra aún)');
    lines.push('');
  });

  if (project.rhymingNotes.trim()) {
    lines.push('----------------------------------------------------');
    lines.push('[NOTAS Y RIMAS]');
    lines.push(project.rhymingNotes.trim());
    lines.push('');
  }

  lines.push('----------------------------------------------------');
  lines.push('Nota de créditos:');
  lines.push(
    'Los instrumentos y ritmos exportados desde NEXO MUSIC FORGE son generados mediante síntesis Web Audio API y patrones editables de composición.'
  );

  return new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
}

export function exportProjectToJsonBlob(project: MusicProject): Blob {
  const payload = {
    app: 'NEXO MUSIC FORGE',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    project,
  };
  return new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
}

export function parseImportedProjectJson(rawText: string): MusicProject {
  const parsed = JSON.parse(rawText) as { project?: MusicProject } & Partial<MusicProject>;
  const candidate = (parsed && typeof parsed === 'object' && 'project' in parsed && parsed.project
    ? parsed.project
    : parsed) as MusicProject;

  if (!candidate || typeof candidate !== 'object' || !candidate.title || !candidate.notes || !Array.isArray(candidate.drums)) {
    throw new Error('El archivo JSON no corresponde a un proyecto válido de NEXO MUSIC FORGE.');
  }

  const now = new Date().toISOString();
  return {
    ...candidate,
    id: `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    updatedAt: now,
  };
}
