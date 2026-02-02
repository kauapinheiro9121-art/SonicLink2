import React, { useState, useEffect, useRef } from 'react';
import { FileUp, FileDown, CheckCircle, AlertCircle, Loader2, Download } from 'lucide-react';
import { FileTransferState, FileMetadata } from '../types';

interface FileTransferProps {
  dataChannel: RTCDataChannel | null;
  isSender: boolean; // True se for a UI do PC, False se for Celular (apenas para estilização)
}

const CHUNK_SIZE = 16 * 1024; // 16KB chunk limit is safe for WebRTC

const FileTransfer: React.FC<FileTransferProps> = ({ dataChannel, isSender }) => {
  const [transferState, setTransferState] = useState<FileTransferState>({
    status: 'idle',
    progress: 0,
    receivedChunks: [],
    receivedSize: 0
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!dataChannel) return;

    const handleMessage = (event: MessageEvent) => {
      const { data } = event;

      // Se for string, assumimos que é metadados JSON
      if (typeof data === 'string') {
        try {
          const metadata: FileMetadata = JSON.parse(data);
          setTransferState({
            status: 'receiving',
            fileName: metadata.name,
            fileSize: metadata.size,
            progress: 0,
            receivedChunks: [],
            receivedSize: 0
          });
          console.log("Recebendo arquivo:", metadata.name);
        } catch (e) {
          console.error("Erro ao parsear metadados", e);
        }
        return;
      }

      // Se for binário, é um chunk do arquivo
      if (data instanceof ArrayBuffer) {
        setTransferState(prev => {
          const newReceivedSize = (prev.receivedSize || 0) + data.byteLength;
          const newChunks = [...(prev.receivedChunks || []), new Blob([data])];
          
          let progress = 0;
          if (prev.fileSize) {
            progress = Math.round((newReceivedSize / prev.fileSize) * 100);
          }

          // Verificar conclusão
          if (prev.fileSize && newReceivedSize >= prev.fileSize) {
            const finalBlob = new Blob(newChunks);
            const downloadUrl = URL.createObjectURL(finalBlob);
            return {
              ...prev,
              status: 'completed',
              receivedChunks: [], // Limpar memória
              receivedSize: newReceivedSize,
              progress: 100,
              downloadUrl
            };
          }

          return {
            ...prev,
            status: 'receiving',
            receivedChunks: newChunks,
            receivedSize: newReceivedSize,
            progress
          };
        });
      }
    };

    dataChannel.addEventListener('message', handleMessage);
    return () => {
      dataChannel.removeEventListener('message', handleMessage);
    };
  }, [dataChannel]);

  const sendFile = async (file: File) => {
    if (!dataChannel || dataChannel.readyState !== 'open') {
      alert("Conexão não estabelecida.");
      return;
    }

    setTransferState({
      status: 'sending',
      fileName: file.name,
      fileSize: file.size,
      progress: 0
    });

    // 1. Enviar Metadados
    const metadata: FileMetadata = {
      name: file.name,
      size: file.size,
      type: file.type
    };
    dataChannel.send(JSON.stringify(metadata));

    // 2. Ler e Enviar Chunks
    const reader = new FileReader();
    let offset = 0;

    const readSlice = (o: number) => {
      const slice = file.slice(offset, o + CHUNK_SIZE);
      reader.readAsArrayBuffer(slice);
    };

    reader.onload = async (e) => {
      if (!e.target?.result) return;
      
      const buffer = e.target.result as ArrayBuffer;
      
      // Controle de Backpressure (buffer cheio)
      while (dataChannel.bufferedAmount > dataChannel.bufferedAmountLowThreshold) {
          await new Promise(resolve => setTimeout(resolve, 10)); // Espera ativa simples
      }

      try {
        dataChannel.send(buffer);
      } catch(err) {
        console.error("Erro no envio", err);
        setTransferState(prev => ({ ...prev, status: 'error' }));
        return;
      }

      offset += buffer.byteLength;
      const progress = Math.round((offset / file.size) * 100);
      
      setTransferState(prev => ({ ...prev, progress }));

      if (offset < file.size) {
        readSlice(offset);
      } else {
        setTransferState(prev => ({ ...prev, status: 'completed' }));
      }
    };

    readSlice(0);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      sendFile(e.target.files[0]);
    }
  };

  if (!dataChannel || dataChannel.readyState !== 'open') return null;

  return (
    <div className="bg-zinc-900/50 border border-zinc-800 p-4 rounded-xl mt-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="font-semibold text-sm text-zinc-300 flex items-center gap-2">
           {isSender ? <FileUp className="w-4 h-4" /> : <FileDown className="w-4 h-4" />}
           Transferência de Arquivos
        </h4>
        <span className="text-xs text-zinc-500">P2P Local</span>
      </div>

      {transferState.status === 'idle' || transferState.status === 'completed' || transferState.status === 'error' ? (
         <div className="flex gap-2 items-center">
            <input 
              type="file" 
              ref={fileInputRef} 
              className="hidden" 
              onChange={handleFileSelect}
            />
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 py-2 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-sm rounded-lg transition-colors border border-dashed border-zinc-600 hover:border-zinc-400"
            >
              Selecionar Arquivo para Enviar
            </button>
            {transferState.status === 'completed' && transferState.downloadUrl && (
               <a 
                 href={transferState.downloadUrl} 
                 download={transferState.fileName}
                 className="py-2 px-4 bg-green-600 hover:bg-green-500 text-white text-sm rounded-lg flex items-center gap-2"
               >
                 <Download className="w-4 h-4" />
                 Baixar Recebido
               </a>
            )}
         </div>
      ) : null}

      {(transferState.status === 'sending' || transferState.status === 'receiving') && (
        <div className="space-y-2 animate-in fade-in">
           <div className="flex justify-between text-xs text-zinc-400">
              <span className="truncate max-w-[200px]">{transferState.fileName}</span>
              <span>{transferState.status === 'sending' ? 'Enviando...' : 'Recebendo...'}</span>
           </div>
           <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden">
              <div 
                className={`h-full transition-all duration-300 ${transferState.status === 'sending' ? 'bg-cyan-500' : 'bg-orange-500'}`} 
                style={{ width: `${transferState.progress}%` }}
              />
           </div>
           <div className="text-right text-xs font-mono text-zinc-500">
             {transferState.progress}%
           </div>
        </div>
      )}

      {transferState.status === 'completed' && !transferState.downloadUrl && (
        <div className="mt-2 text-xs text-green-400 flex items-center gap-1">
          <CheckCircle className="w-3 h-3" />
          Envio concluído com sucesso.
        </div>
      )}
    </div>
  );
};

export default FileTransfer;