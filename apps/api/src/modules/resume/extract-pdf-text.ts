import { extractText, getDocumentProxy } from "unpdf";
import { AppError } from "../../lib/errors";

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;
export const MAX_RESUME_PAGES = 15;
const MAX_TEXT_LENGTH = 60_000;
/** Less text than this usually means the PDF is a scan. */
const MIN_TEXT_LENGTH = 100;

export const fileRejected = (message: string) => new AppError(422, "FILE_REJECTED", message);

/** The browser chooses the file name and type, so only the content is trusted. */
const looksLikePdf = (file: Buffer): boolean => file.subarray(0, 1024).includes("%PDF-");

const readDocument = async (file: Buffer) => {
  try {
    return await getDocumentProxy(new Uint8Array(file));
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") {
      throw fileRejected("This PDF is password protected. Upload a copy without a password.");
    }
    throw fileRejected("This PDF is damaged or can't be read. Export it again and retry.");
  }
};

export const extractPdfText = async (file: Buffer): Promise<{ text: string; pageCount: number }> => {
  if (!looksLikePdf(file)) throw fileRejected("That file isn't a PDF. Export your resume as a PDF and upload it.");

  const document = await readDocument(file);
  try {
    if (document.numPages > MAX_RESUME_PAGES) {
      throw fileRejected(`This PDF has ${document.numPages} pages. Upload a resume of ${MAX_RESUME_PAGES} pages or fewer.`);
    }
    const { text: pages } = await extractText(document, { mergePages: false }).catch(() => {
      throw fileRejected("This PDF is damaged or can't be read. Export it again and retry.");
    });
    const text = pages.join("\n\n").replaceAll("\0", "").trim().slice(0, MAX_TEXT_LENGTH);
    if (text.length < MIN_TEXT_LENGTH) {
      throw fileRejected("No readable text was found. The PDF may be a scan. Export it from a text editor instead.");
    }
    return { text, pageCount: document.numPages };
  } finally {
    await document.loadingTask.destroy();
  }
};
