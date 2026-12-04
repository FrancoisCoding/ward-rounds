import { STUDY_MATERIALS_BUCKET, UPLOAD_CHUNK_BYTES } from '@/lib/study-contract';
import type { TSourceUploadTicket } from '@/lib/study-contract';

export async function uploadChunks(file: File, ticket: Extract<TSourceUploadTicket, {
  isStored: false;
}>, signal: AbortSignal, reportProgress: (progress: number) => void) {
  const { Upload } = await import('tus-js-client');
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const upload = new Upload(file, {
      endpoint: ticket.endpoint,
      chunkSize: UPLOAD_CHUNK_BYTES,
      uploadDataDuringCreation: true,
      retryDelays: [0, 1500, 3000, 7000, 12000],
      removeFingerprintOnSuccess: true,
      fingerprint: async () => `ward-rounds-source-${ticket.id}`,
      headers: { apikey: ticket.publishableKey, 'x-signature': ticket.token },
      metadata: {
        bucketName: STUDY_MATERIALS_BUCKET,
        objectName: ticket.path,
        contentType: ticket.contentType,
      },
      onProgress: (sent, total) => reportProgress(Math.min(99, Math.floor(100 * sent / total))),
      onSuccess: () => {
        signal.removeEventListener('abort', abort);
        resolve();
      },
      onError: () => {
        signal.removeEventListener('abort', abort);
        reject(new Error('The upload was interrupted. Try again with the same file to resume.'));
      },
    });
    function abort() {
      void upload.abort().catch(() => {});
      reject(signal.reason);
    }
    signal.addEventListener('abort', abort, { once: true });
    void upload.findPreviousUploads().then(previous => {
      if (signal.aborted) return;
      const resume = previous.find(item => item.uploadUrl
        && new URL(item.uploadUrl, ticket.endpoint).origin === new URL(ticket.endpoint).origin);
      if (resume) upload.resumeFromPreviousUpload(resume);
      upload.start();
    }).catch(() => {
      if (!signal.aborted) upload.start();
    });
  });
}
