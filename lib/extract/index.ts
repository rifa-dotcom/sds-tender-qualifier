import type { ExtractedDoc } from '@/lib/engine/segment';

// ---------------------------------------------------------------------------
// Text extraction. PDFs keep their page structure so evidence can carry a real
// page number; DOCX and TXT cannot, and say so rather than inventing one.
// ---------------------------------------------------------------------------

export const ACCEPTED_EXTENSIONS = ['.pdf', '.docx', '.txt', '.md', '.rtf'] as const;
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

export class ExtractionError extends Error {
  constructor(message: string, readonly hint?: string) {
    super(message);
    this.name = 'ExtractionError';
  }
}

async function extractPdf(buffer: Buffer, docName: string): Promise<ExtractedDoc> {
  const { extractText, getDocumentProxy } = await import('unpdf');
  const data = new Uint8Array(buffer);
  const pdf = await getDocumentProxy(data);
  const { text } = await extractText(pdf, { mergePages: false });
  const pages = (Array.isArray(text) ? text : [String(text)]).map((p) =>
    String(p).replace(/\u0000/g, '').replace(/[ \t]+/g, ' '),
  );
  const joined = pages.join('\n\n');

  if (joined.replace(/\s/g, '').length < 40) {
    throw new ExtractionError(
      'This PDF contains almost no extractable text.',
      'It is most likely a scan. Run it through OCR, then upload again.',
    );
  }
  return { docName, pages, text: joined };
}

async function extractDocx(buffer: Buffer, docName: string): Promise<ExtractedDoc> {
  const mod: any = await import('mammoth');
  const mammoth = mod.default ?? mod;
  const { value } = await mammoth.extractRawText({ buffer });
  const text = String(value ?? '').replace(/\u0000/g, '');
  if (text.replace(/\s/g, '').length < 40) {
    throw new ExtractionError('No readable text was found in this Word document.');
  }
  return { docName, pages: null, text };
}

function extractPlain(buffer: Buffer, docName: string): ExtractedDoc {
  const text = buffer.toString('utf8').replace(/\u0000/g, '');
  if (text.replace(/\s/g, '').length < 20) {
    throw new ExtractionError('This file appears to be empty.');
  }
  return { docName, pages: null, text };
}

export async function extractDocument(file: { name: string; buffer: Buffer }): Promise<ExtractedDoc> {
  const ext = ('.' + (file.name.split('.').pop() ?? '')).toLowerCase();

  if (file.buffer.byteLength > MAX_FILE_BYTES) {
    throw new ExtractionError(
      `That file is ${(file.buffer.byteLength / 1e6).toFixed(1)} MB. The limit is 25 MB.`,
      'Split the tender into its main volume and appendices, then analyse them separately.',
    );
  }

  switch (ext) {
    case '.pdf': return extractPdf(file.buffer, file.name);
    case '.docx': return extractDocx(file.buffer, file.name);
    case '.txt':
    case '.md':
    case '.rtf': return extractPlain(file.buffer, file.name);
    case '.doc':
      throw new ExtractionError('Legacy .doc files are not supported.', 'Open it in Word and save as .docx or PDF.');
    default:
      throw new ExtractionError(`${ext || 'That file type'} cannot be read.`, 'Upload a PDF, DOCX or TXT.');
  }
}
