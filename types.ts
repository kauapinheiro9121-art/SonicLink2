export enum AppMode {
  HOME = 'HOME',
  SENDER = 'SENDER', // Geralmente o PC
  RECEIVER = 'RECEIVER', // Geralmente o Celular
}

export interface ConnectionState {
  status: 'idle' | 'generating-offer' | 'waiting-for-answer' | 'connected' | 'error';
  errorMessage?: string;
  sdpOffer?: string;
  sdpAnswer?: string;
}

export interface AudioPreferences {
  mode: 'voice' | 'music'; // Voice = processado, Music = raw
  sampleRate: number;
  channelCount: number;
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
}

export interface AudioSettings {
  volume: number; // 0 a 100
  bufferSize: number; // Para o visualizador
}

export interface FileTransferState {
  status: 'idle' | 'sending' | 'receiving' | 'completed' | 'error';
  fileName?: string;
  fileSize?: number;
  progress: number; // 0 a 100
  receivedChunks?: Blob[];
  receivedSize?: number;
  downloadUrl?: string;
}

// Protocolo simples para metadados
export interface FileMetadata {
  name: string;
  size: number;
  type: string;
}