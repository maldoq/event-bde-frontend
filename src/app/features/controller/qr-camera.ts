import { BrowserQRCodeReader, IScannerControls } from '@zxing/browser';

/** Lecture continue de QR codes par la caméra arrière. */
export class QrCamera {
  private controls: IScannerControls | null = null;
  private readonly reader = new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 120, delayBetweenScanSuccess: 800 });

  async start(video: HTMLVideoElement, onCode: (text: string) => void): Promise<void> {
    this.stop();
    this.controls = await this.reader.decodeFromConstraints(
      { audio: false, video: { facingMode: { ideal: 'environment' } } },
      video,
      (result) => {
        if (result) onCode(result.getText());
      },
    );
  }

  stop(): void {
    this.controls?.stop();
    this.controls = null;
  }
}

/** Message compréhensible pour un refus d'accès à la caméra. */
export function cameraErrorMessage(error: unknown): string {
  if (!window.isSecureContext) return 'La caméra exige une connexion sécurisée (adresse en https).';
  const name = (error as { name?: string } | null)?.name;
  if (name === 'NotAllowedError') return "Accès à la caméra refusé. Autorise-le dans les réglages du navigateur, puis réessaie.";
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Aucune caméra trouvée sur cet appareil.';
  if (name === 'NotReadableError') return 'La caméra est utilisée par une autre application. Ferme-la puis réessaie.';
  return "Impossible d'ouvrir la caméra. Réessaie.";
}
