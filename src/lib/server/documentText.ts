import type { SupabaseClient } from '@supabase/supabase-js';
import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';
import { UserError } from './request';

/** Downloads a document as the signed-in user and returns its text. */
export async function readDocument(db: SupabaseClient, documentId: string) {
  const { data: document } = await db
    .from('documents')
    .select('id, document_name, file_path')
    .eq('id', documentId)
    .maybeSingle();
  if (!document) throw new UserError('Document not found.', 404);

  const extension = document.file_path.split('.').pop();
  if (extension !== 'pdf' && extension !== 'docx') {
    throw new UserError('Only PDF and Word (DOCX) files can be read. Images are stored but not analysed.');
  }

  const { data: file, error } = await db.storage.from('documents').download(document.file_path);
  if (error || !file) throw new UserError('The file could not be opened.', 404);

  let text: string;
  try {
    const bytes = await file.arrayBuffer();
    if (extension === 'pdf') {
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      text = (await extractText(pdf, { mergePages: true })).text;
    } else {
      text = (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value;
    }
  } catch (cause) {
    console.error('Could not read document:', cause);
    throw new UserError('This file is damaged, password-protected or not a real PDF/DOCX.');
  }

  text = text.replace(/\u0000/g, '').trim();
  if (text.length < 20) {
    throw new UserError('No readable text found. Scanned documents are not supported yet.');
  }
  return { name: document.document_name as string, text };
}
