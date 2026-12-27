import { useState } from 'react';
import type { MusicProject, TrackId } from '../types/music';
import { renderProjectToWav } from '../audio/offlineExport';
import { safeFileName, triggerDownload } from '../export/textExport';

const AUTHOR_KEY = 'nexo-nombre-autor';
const TRACK_LABELS: Record<string, string> = { melody: 'Melodía', chords: 'Acordes', bass: 'Bajo' };

interface Props {
  project?: MusicProject | null;
  loops?: number;
  includedTracks?: Record<TrackId, boolean>;
}

interface ZipEntry { name: string; data: Uint8Array }

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = crcTable[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(entries: ZipEntry[], when: Date): Blob {
  const enc = new TextEncoder();
  const dosTime = ((when.getHours() & 31) << 11) | ((when.getMinutes() & 63) << 5) | ((Math.floor(when.getSeconds() / 2)) & 31);
  const dosDate = (((Math.max(0, when.getFullYear() - 1980)) & 127) << 9) | (((when.getMonth() + 1) & 15) << 5) | (when.getDate() & 31);
  const parts: BlobPart[] = [];
  const central: BlobPart[] = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const crc = crc32(entry.data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, entry.data.length, true);
    local.setUint32(22, entry.data.length, true);
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true);
    parts.push(local.buffer, nameBytes, entry.data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x0800, true);
    cen.setUint16(10, 0, true);
    cen.setUint16(12, dosTime, true);
    cen.setUint16(14, dosDate, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, entry.data.length, true);
    cen.setUint32(24, entry.data.length, true);
    cen.setUint16(28, nameBytes.length, true);
    cen.setUint32(42, offset, true);
    central.push(cen.buffer, nameBytes);
    offset += 30 + nameBytes.length + entry.data.length;
  }
  const centralSize = central.reduce((sum, p) => sum + (p instanceof ArrayBuffer ? p.byteLength : (p as Uint8Array).length), 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}

async function sha256(data: Uint8Array): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', data as BufferSource);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function fmtDuration(seconds: number): string {
  const total = Math.round(seconds);
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0') + ' (' + seconds.toFixed(1) + ' segundos)';
}

export default function ProtectionPanel({ project, loops = 1, includedTracks }: Props) {
  const [author, setAuthor] = useState(() => {
    try {
      const saved = localStorage.getItem(AUTHOR_KEY);
      return saved === null ? 'Darlin' : saved;
    } catch { return 'Darlin'; }
  });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  if (!project) return null;

  const saveAuthor = (value: string) => {
    setAuthor(value);
    try { localStorage.setItem(AUTHOR_KEY, value); } catch { /* el nombre solo vive en este aparato */ }
  };

  const downloadPackage = async () => {
    if (busy) return;
    setBusy(true);
    setStatus('');
    setError('');
    try {
      const now = new Date();
      const name = author.trim();
      const authorLine = name || '(escribe tu nombre en la app)';
      const year = now.getFullYear();
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'zona horaria de este aparato';
      const whenText = now.toLocaleString('es-DO', { dateStyle: 'full', timeStyle: 'medium' }) + ' (' + tz + ')';
      const { blob: wavBlob, durationSeconds } = await renderProjectToWav(project, loops, includedTracks);
      const wavBytes = new Uint8Array(await wavBlob.arrayBuffer());
      const jsonText = JSON.stringify(project, null, 2);
      const jsonBytes = new TextEncoder().encode(jsonText);
      const wavHash = await sha256(wavBytes);
      const jsonHash = await sha256(jsonBytes);
      const base = safeFileName(project.title || 'mi-musica', 'wav').replace(/\.wav$/, '');
      const genre = project.genreLabel || project.customGenre || project.genreId || 'Sin género';
      const trackLines = (Object.keys(project.notes || {}) as Array<keyof typeof project.notes>).map((track) => {
        const label = TRACK_LABELS[String(track)] || String(track);
        return '- ' + label + ': ' + (project.notes[track]?.length || 0) + ' notas';
      });
      const drumCount = (project.drums || []).reduce((sum, d) => sum + (d.steps ? d.steps.filter(Boolean).length : 0), 0);
      trackLines.push('- Batería: ' + drumCount + ' golpes');
      const totalNotes = (Object.values(project.notes || {}) as unknown[][]).reduce((s, a) => s + (a?.length || 0), 0) + drumCount;
      const certificado = [
        'CERTIFICADO DE AUTOR - NEXO MUSIC FORGE',
        '',
        'Título de la música: ' + project.title,
        'Autor: ' + authorLine,
        name ? '' : 'Aviso amable: escribe tu nombre de autor en la app y vuelve a descargar el paquete para que salga completo.',
        'Fecha y hora de creación de este paquete: ' + whenText,
        'Género: ' + genre,
        'Emoción: ' + (project.mood || 'No indicada'),
        'BPM: ' + project.bpm,
        'Duración: ' + fmtDuration(durationSeconds),
        'Notas por pista:',
        ...trackLines,
        'Total de notas y golpes: ' + totalNotes,
        '',
        'Huella digital SHA-256 del WAV (' + base + '.wav):',
        wavHash,
        'Huella digital SHA-256 del proyecto JSON (' + base + '-proyecto.json):',
        jsonHash,
        '',
        'La huella digital sirve para comprobar que un archivo no cambió: si se recalcula y da el mismo número, es el mismo archivo.',
        'Este paquete es tu prueba de autoría. No es un registro oficial.',
      ].filter((line, i, arr) => line !== '' || arr[i - 1] !== '').join('\n') + '\n';
      const aviso = [
        'Música original creada por ' + authorLine + ' con NEXO MUSIC FORGE. © ' + year + ' ' + authorLine + '. No usar sin mi permiso.',
        '',
        'Recuerda marcar la etiqueta de contenido creado con IA cuando la red social te lo pida.',
      ].join('\n') + '\n';
      const reclamo = [
        'SI ALGUIEN COPIA MI MÚSICA',
        '',
        '1. Guarda el enlace de tu publicación original y el enlace de la copia. Anota la fecha de cada una.',
        '2. No borres tu publicación original: es parte de tu prueba.',
        '3. En YouTube: abre el formulario de derechos de autor de YouTube y completa el reclamo con el enlace de la copia.',
        '4. En Facebook: usa el formulario de derechos de autor de Meta/Facebook y pega el enlace de la copia.',
        '5. En TikTok: usa el formulario de propiedad intelectual de TikTok y pega el enlace de la copia.',
        '6. Adjunta o guarda este paquete como prueba: trae tu música en WAV, tu proyecto completo y el certificado con fecha y huellas digitales.',
        '7. Escribe claro y simple: que la música es tuya, cuándo la publicaste primero y que no diste permiso.',
        '',
        'En República Dominicana, la obra original está protegida desde su creación. Para las músicas importantes, la Oficina Nacional de Derecho de Autor (ONDA) puede registrarla.',
        'Esto es una guía simple, no una promesa de resultado legal. Cada red revisa el caso y decide.',
      ].join('\n') + '\n';
      const enc = new TextEncoder();
      const zip = makeZip([
        { name: base + '.wav', data: wavBytes },
        { name: base + '-proyecto.json', data: jsonBytes },
        { name: 'certificado-de-autor.txt', data: enc.encode(certificado) },
        { name: 'aviso-para-tus-videos.txt', data: enc.encode(aviso) },
        { name: 'si-alguien-copia-mi-musica.txt', data: enc.encode(reclamo) },
      ], now);
      const datePart = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      const fileName = 'proteccion-' + base + '-' + datePart + '.zip';
      triggerDownload(zip, fileName);
      setStatus('Listo: se descargó ' + fileName + ' (' + Math.round(zip.size / 1024) + ' KB) con tu WAV, tu proyecto y los tres textos.' + (name ? '' : ' Cuando puedas, escribe tu nombre de autor arriba y vuelve a descargarlo.'));
    } catch {
      setError('No se pudo crear el paquete. Revisa que la música tenga notas y vuelve a tocar el botón.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-teal-500/40 bg-teal-500/10 p-4">
      <h3 className="text-base font-semibold text-white">🛡️ Paquete de protección</h3>
      <p className="mt-1 text-sm leading-relaxed text-slate-200">
        Descarga un solo archivo ZIP con tu música en WAV, tu proyecto completo y tus textos de autor. Se crea en tu aparato, sin subir nada a ningún servidor.
      </p>
      <p className="mt-1 text-sm font-medium text-teal-200">Este paquete es tu prueba de autoría. No es un registro oficial.</p>
      <label className="mt-3 block text-sm font-medium text-slate-200" htmlFor="nexo-author-name">Tu nombre de autor</label>
      <input
        id="nexo-author-name"
        type="text"
        value={author}
        onChange={(e) => saveAuthor(e.target.value)}
        placeholder="Escribe tu nombre de autor"
        autoComplete="off"
        className="mt-1 w-full rounded-lg border border-[#1F2B46] bg-[#0E1525] px-3.5 py-2.5 text-base text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none"
      />
      <p className="mt-1 text-xs leading-relaxed text-slate-400">Se guarda solo en este aparato y sale en tu certificado y en el aviso para tus videos. Puedes cambiarlo cuando quieras.</p>
      {!author.trim() && (
        <p className="mt-2 text-sm text-amber-200">Si lo dejas vacío, el paquete igual se descarga, pero dirá: Autor: (escribe tu nombre en la app).</p>
      )}
      <button
        type="button"
        onClick={downloadPackage}
        disabled={busy}
        className="mt-3 flex min-h-[48px] w-full items-center justify-center rounded-lg bg-teal-500 px-4 py-3 text-base font-semibold text-white transition hover:bg-teal-400 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
      >
        {busy ? 'Creando tu paquete…' : '🛡️ Paquete de protección'}
      </button>
      {status && <p className="mt-3 text-sm leading-relaxed text-teal-200" role="status">{status}</p>}
      {error && <p className="mt-3 text-sm leading-relaxed text-rose-200" role="alert">{error}</p>}
    </section>
  );
}
