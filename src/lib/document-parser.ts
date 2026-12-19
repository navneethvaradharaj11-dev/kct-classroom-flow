/**
 * document-parser.ts
 * Extracts plain text from uploaded PDF (with free client-side Tesseract.js OCR
 * fallback for scanned pages), DOCX, TXT, MD, or image files — runs entirely in the browser.
 */

import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { validateUploadedFile, sanitizeExtractedText } from "./secure-file-validator";

export type SupportedFileType = "pdf" | "docx" | "txt" | "image";

const MAX_OCR_PAGES = 10;
const MIN_EMBEDDED_TEXT_CHARS = 30;

export function getFileType(file: File): SupportedFileType | null {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) return "pdf";
  if (name.endsWith(".docx")) return "docx";
  if (name.endsWith(".txt") || name.endsWith(".md")) return "txt";
  if (
    name.endsWith(".png") ||
    name.endsWith(".jpg") ||
    name.endsWith(".jpeg") ||
    name.endsWith(".webp")
  ) {
    return "image";
  }
  return null;
}

/** Runs free, client-side Tesseract.js OCR on a canvas, Blob, or File. */
async function runOcr(
  source: HTMLCanvasElement | Blob | File,
  onProgress?: (status: string) => void,
  label = "document",
): Promise<string> {
  onProgress?.(`Starting OCR for ${label}...`);
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", undefined, {
    logger: (m) => {
      if (m.status === "recognizing text" && typeof m.progress === "number") {
        onProgress?.(`OCR scanning ${label}: ${Math.round(m.progress * 100)}%`);
      }
    },
  });
  try {
    const {
      data: { text },
    } = await worker.recognize(source);
    return text ?? "";
  } finally {
    await worker.terminate();
  }
}

/** Extract text from a plain .txt or .md file */
async function extractFromTxt(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve((e.target?.result as string) ?? "");
    reader.onerror = () => reject(new Error("Failed to read text file"));
    reader.readAsText(file);
  });
}

/** Extract text from a .docx file using mammoth */
async function extractFromDocx(file: File): Promise<string> {
  const mammoth = await import("mammoth");
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  if (!result.value) throw new Error("Could not extract text from DOCX file");
  return result.value;
}

/** Extract text from an image using free client-side Tesseract.js OCR */
async function extractFromImage(
  file: File,
  onProgress?: (status: string) => void,
): Promise<string> {
  const text = await runOcr(file, onProgress, file.name);
  if (!text.trim()) throw new Error("OCR could not detect readable text in this image.");
  return text;
}

/** Extract text from a PDF using pdfjs-dist, falling back to OCR on scanned pages */
async function extractFromPdf(
  file: File,
  onProgress?: (status: string) => void,
): Promise<string> {
  const pdfjsLib = await import("pdfjs-dist");
  const arrayBuffer = await file.arrayBuffer();
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  const textParts: string[] = [];
  const maxPages = Math.min(pdf.numPages, 30);
  let ocrPagesUsed = 0;

  for (let i = 1; i <= maxPages; i++) {
    onProgress?.(`Scanning PDF page ${i} of ${maxPages}...`);
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item: unknown) =>
        item && typeof item === "object" && "str" in item
          ? String((item as { str?: unknown }).str ?? "")
          : "",
      )
      .join(" ")
      .trim();

    if (pageText.length >= MIN_EMBEDDED_TEXT_CHARS) {
      textParts.push(pageText);
    } else if (ocrPagesUsed < MAX_OCR_PAGES && typeof document !== "undefined") {
      ocrPagesUsed++;
      const viewport = page.getViewport({ scale: 2.0 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const context = canvas.getContext("2d");
      if (context) {
        await page.render({ canvasContext: context, viewport, canvas }).promise;
        const ocrText = await runOcr(canvas, onProgress, `page ${i}`);
        if (ocrText.trim()) {
          textParts.push(ocrText.trim());
        }
      }
    }
  }

  return textParts.join("\n\n");
}

/**
 * Main entry point — validates file, extracts text (with automatic OCR for scanned PDFs
 * and images), and returns sanitized text capped for AI question generation.
 */
export async function extractTextFromDocument(
  file: File,
  onProgress?: (status: string) => void,
): Promise<string> {
  const validation = await validateUploadedFile(file, {
    maxSizeBytes: 10 * 1024 * 1024,
    allowedExtensions: [".pdf", ".docx", ".txt", ".md", ".png", ".jpg", ".jpeg", ".webp"],
    allowedMimeTypes: [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "text/plain",
      "text/markdown",
      "image/png",
      "image/jpeg",
      "image/webp",
    ],
  });

  if (!validation.isValid) {
    throw new Error(validation.errorReason || "File security validation failed.");
  }

  const type = getFileType(file);
  if (!type) {
    throw new Error(
      "Unsupported file type. Please upload a PDF, DOCX, TXT, MD, PNG, JPG, or WEBP file.",
    );
  }

  let text = "";
  if (type === "txt") text = await extractFromTxt(file);
  else if (type === "docx") text = await extractFromDocx(file);
  else if (type === "image") text = await extractFromImage(file, onProgress);
  else if (type === "pdf") text = await extractFromPdf(file, onProgress);

  text = sanitizeExtractedText(text);

  if (!text.trim()) {
    throw new Error("Could not extract readable text from this file.");
  }

  if (text.length > 24000) {
    text = text.slice(0, 24000) + "\n\n[Document truncated for processing...]";
  }

  return text;
}
