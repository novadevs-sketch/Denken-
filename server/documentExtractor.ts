import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';

const execFileAsync = promisify(execFile);

export interface ExtractedDocumentResult {
  markdown: string;
  title: string;
  engine: 'microsoft-markitdown-service' | 'microsoft-markitdown-cli' | 'node-native-extractor';
  pages?: number;
}

function cleanXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function normalizeExtractedTextToMarkdown(raw: string, title: string): string {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd());

  const collapsed: string[] = [];
  let emptyCount = 0;
  for (const line of lines) {
    if (line.trim() === '') {
      emptyCount += 1;
      if (emptyCount <= 1) collapsed.push('');
    } else {
      emptyCount = 0;
      collapsed.push(line);
    }
  }

  const body = collapsed.join('\n').trim();
  if (!body) {
    return `# ${title}\n\nNenhum texto legível foi encontrado neste documento.`;
  }
  if (body.startsWith('# ')) {
    return body;
  }
  return `# ${title}\n\n${body}`;
}

async function tryMarkItDownMicroservice(
  buffer: Buffer,
  filename: string
): Promise<ExtractedDocumentResult | null> {
  const serviceUrl = process.env.MARKITDOWN_SERVICE_URL?.trim();
  if (!serviceUrl) return null;

  try {
    const parsedUrl = new URL(serviceUrl);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return null;
    }

    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(buffer)]), filename);

    const endpoint = parsedUrl.toString().replace(/\/$/, '') + '/convert';
    const res = await fetch(endpoint, { method: 'POST', body: form });
    if (!res.ok) return null;

    const json = (await res.json()) as { markdown?: string; title?: string };
    if (!json.markdown) return null;

    return {
      markdown: json.markdown,
      title: json.title || filename.replace(/\.[^.]+$/, ''),
      engine: 'microsoft-markitdown-service',
    };
  } catch {
    return null;
  }
}

async function tryMarkItDownCli(
  buffer: Buffer,
  safeExt: string,
  title: string
): Promise<ExtractedDocumentResult | null> {
  const tempFile = path.join(os.tmpdir(), `denken_${randomUUID()}${safeExt}`);
  const scriptPath = path.resolve(process.cwd(), 'services', 'markitdown', 'convert.py');

  try {
    await fs.access(scriptPath);
    await fs.writeFile(tempFile, buffer);
    const { stdout } = await execFileAsync('python3', [scriptPath, tempFile], {
      timeout: 15000,
      maxBuffer: 10 * 1024 * 1024,
    });
    const parsed = JSON.parse(stdout) as { markdown?: string; title?: string };
    if (!parsed.markdown) return null;
    return {
      markdown: parsed.markdown,
      title: parsed.title || title,
      engine: 'microsoft-markitdown-cli',
    };
  } catch {
    return null;
  } finally {
    await fs.unlink(tempFile).catch(() => undefined);
  }
}

async function extractPptxSlides(buffer: Buffer, title: string): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const numA = Number(a.match(/slide(\d+)\.xml/)?.[1] || 0);
      const numB = Number(b.match(/slide(\d+)\.xml/)?.[1] || 0);
      return numA - numB;
    });

  const sections: string[] = [`# ${title}`];
  for (const slidePath of slideFiles) {
    const slideNum = slidePath.match(/slide(\d+)\.xml/)?.[1] || '?';
    const xml = await zip.files[slidePath].async('string');
    const matches = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g))
      .map((m) => cleanXmlEntities(m[1]).trim())
      .filter(Boolean);

    if (matches.length > 0) {
      sections.push(`\n## Slide ${slideNum}\n\n${matches.join('\n\n')}`);
    }
  }

  return sections.join('\n');
}

export async function extractDocumentToMarkdown(
  buffer: Buffer,
  originalName: string
): Promise<ExtractedDocumentResult> {
  const safeExt = path.extname(originalName).toLowerCase();
  const baseTitle = path.basename(originalName, safeExt) || 'Material';

  const remoteResult = await tryMarkItDownMicroservice(buffer, originalName);
  if (remoteResult) return remoteResult;

  const cliResult = await tryMarkItDownCli(buffer, safeExt, baseTitle);
  if (cliResult) return cliResult;

  if (safeExt === '.pdf') {
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    try {
      const textResult = await parser.getText();
      const markdown = normalizeExtractedTextToMarkdown(textResult.text || '', baseTitle);
      return {
        markdown,
        title: baseTitle,
        engine: 'node-native-extractor',
        pages: textResult.total,
      };
    } finally {
      await parser.destroy().catch(() => undefined);
    }
  }

  if (safeExt === '.docx') {
    const { value } = await mammoth.extractRawText({ buffer });
    return {
      markdown: normalizeExtractedTextToMarkdown(value || '', baseTitle),
      title: baseTitle,
      engine: 'node-native-extractor',
    };
  }

  if (safeExt === '.pptx') {
    const markdown = await extractPptxSlides(buffer, baseTitle);
    return {
      markdown,
      title: baseTitle,
      engine: 'node-native-extractor',
    };
  }

  if (safeExt === '.md' || safeExt === '.txt') {
    const rawText = buffer.toString('utf8');
    return {
      markdown: normalizeExtractedTextToMarkdown(rawText, baseTitle),
      title: baseTitle,
      engine: 'node-native-extractor',
    };
  }

  if (safeExt === '.html' || safeExt === '.htm') {
    const html = buffer.toString('utf8');
    const stripped = html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n# $1\n')
      .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n')
      .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n')
      .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
      .replace(/<[^>]+>/g, ' ');
    return {
      markdown: normalizeExtractedTextToMarkdown(stripped, baseTitle),
      title: baseTitle,
      engine: 'node-native-extractor',
    };
  }

  throw new Error(`Formato não suportado (${safeExt}). Envie PDF, DOCX, PPTX, MD, TXT ou HTML.`);
}
