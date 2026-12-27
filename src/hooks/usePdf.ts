import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { isPasswordError, loadPdfDocument } from '../lib/pdf';

const LARGE_FILE_BYTES = 40 * 1024 * 1024;
const LARGE_PAGE_COUNT = 200;

export function usePdf() {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [fileName, setFileName] = useState('');
  const [numPages, setNumPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const docRef = useRef<PDFDocumentProxy | null>(null);

  const close = useCallback(() => {
    docRef.current?.destroy().catch(() => undefined);
    docRef.current = null;
    setDoc(null);
    setFileName('');
    setNumPages(0);
    setError(null);
    setWarning(null);
  }, []);

  const openFile = useCallback(async (file: File) => {
    setError(null);
    setWarning(null);
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('PDF 파일만 업로드할 수 있습니다.');
      return;
    }
    if (file.size > LARGE_FILE_BYTES) {
      setWarning(
        `파일이 큽니다 (${(file.size / 1024 / 1024).toFixed(1)}MB). 모바일 브라우저에서는 메모리 부족으로 변환이 중단될 수 있습니다.`,
      );
    }
    setLoading(true);
    try {
      const loaded = await loadPdfDocument(file);
      if (loaded.numPages > LARGE_PAGE_COUNT) {
        setWarning(
          `페이지가 많습니다 (${loaded.numPages}쪽). 한 번에 모두 변환하면 메모리를 많이 사용하니 범위를 나누어 변환해 주세요.`,
        );
      }
      docRef.current?.destroy().catch(() => undefined);
      docRef.current = loaded;
      setDoc(loaded);
      setFileName(file.name);
      setNumPages(loaded.numPages);
    } catch (e) {
      if (isPasswordError(e)) {
        setError('암호로 보호된 PDF입니다. 암호를 해제한 파일을 다시 업로드해 주세요.');
      } else {
        setError('PDF를 열 수 없습니다. 파일이 손상되었거나 올바른 PDF 형식이 아닙니다.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(
    () => () => {
      docRef.current?.destroy().catch(() => undefined);
    },
    [],
  );

  return {
    doc,
    fileName,
    numPages,
    loading,
    error,
    warning,
    openFile,
    close,
    dismissError: () => setError(null),
    dismissWarning: () => setWarning(null),
  };
}
