import React, { useState, useRef, useEffect } from 'react';
import { Volume2, Play, Copy, Check, Smartphone, RefreshCw, Wifi, AlertCircle, Database, ShieldCheck } from 'lucide-react';
import Visualizer from './Visualizer';
import FileTransfer from './FileTransfer';
import { ConnectionState } from '../types';

interface ReceiverDeviceProps {
  onBack: () => void;
}

const ReceiverDevice: React.FC<ReceiverDeviceProps> = ({ onBack }) => {
  const [connState, setConnState] = useState<ConnectionState>({ status: 'idle' });
  const [remoteOffer, setRemoteOffer] = useState('');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [volume, setVolume] = useState(100);
  const [copied, setCopied] = useState(false);
  const [dataChannel, setDataChannel] = useState<RTCDataChannel | null>(null);
  const [dataChannelOpen, setDataChannelOpen] = useState(false);
  
  const peerConnection = useRef<RTCPeerConnection | null>(null);
  const audioElemRef = useRef<HTMLAudioElement | null>(null);
  const iceTimeoutRef = useRef<any>(null);

  // Função auxiliar para finalizar a coleta de candidatos
  const finalizeIceGathering = (pc: RTCPeerConnection) => {
    if (iceTimeoutRef.current) clearTimeout(iceTimeoutRef.current);
    
    if (pc.localDescription) {
      console.log("Receiver: Finalizando coleta ICE e gerando resposta.");
      setConnState(prev => ({
        ...prev,
        sdpAnswer: JSON.stringify(pc.localDescription),
        status: 'waiting-for-answer'
      }));
    }
  };

  // Initialize Peer on Receiver side
  const initializeReceiver = async () => {
    if (!remoteOffer) return;

    try {
      setConnState({ status: 'generating-offer' }); 
      
      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' }
        ]
      });
      peerConnection.current = pc;

      // Listener para o canal de dados criado pelo Sender
      pc.ondatachannel = (event) => {
        console.log("Canal de dados recebido no cliente");
        const dc = event.channel;
        setDataChannel(dc);
        
        dc.onopen = () => setDataChannelOpen(true);
        dc.onclose = () => setDataChannelOpen(false);
      };

      pc.ontrack = (event) => {
        setStream(event.streams[0]);
        if (audioElemRef.current) {
          audioElemRef.current.srcObject = event.streams[0];
          // Attempt auto-play
          audioElemRef.current.play().catch(e => console.log("Autoplay bloqueado aguardando interação"));
        }
        setConnState(prev => ({ ...prev, status: 'connected' }));
      };

      pc.onicecandidate = (event) => {
        if (event.candidate === null) {
          finalizeIceGathering(pc);
        }
      };

      const offerDesc = JSON.parse(remoteOffer);
      await pc.setRemoteDescription(offerDesc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      // Fallback timeout para redes restritas
      iceTimeoutRef.current = setTimeout(() => {
         console.warn("Receiver: Timeout de coleta ICE atingido (2s).");
         finalizeIceGathering(pc);
      }, 2000);

    } catch (err) {
      console.error(err);
      setConnState({ status: 'error', errorMessage: 'Código de Oferta Inválido' });
    }
  };

  const copyAnswer = () => {
    if (connState.sdpAnswer) {
      navigator.clipboard.writeText(connState.sdpAnswer);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const vol = parseInt(e.target.value);
    setVolume(vol);
    if (audioElemRef.current) {
      audioElemRef.current.volume = vol / 100;
    }
  };

  const ensurePlayback = () => {
    if (audioElemRef.current && audioElemRef.current.paused) {
      audioElemRef.current.play();
    }
  };

  const reset = () => {
    if (iceTimeoutRef.current) clearTimeout(iceTimeoutRef.current);
    if (peerConnection.current) peerConnection.current.close();
    setConnState({ status: 'idle' });
    setRemoteOffer('');
    setDataChannelOpen(false);
  }

  return (
    <div className="flex flex-col h-full max-w-xl mx-auto p-6 space-y-6">
       {/* Hidden Audio Element */}
       <audio ref={audioElemRef} autoPlay playsInline />

       <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-orange-400 to-pink-500">
          Receptor (Celular)
        </h2>
        <button onClick={onBack} className="text-zinc-400 hover:text-white text-sm">
          Sair
        </button>
      </div>

      {connState.status === 'error' && (
         <div className="bg-red-500/10 border border-red-500/50 rounded-xl p-4 flex items-center justify-between gap-3 text-red-200">
            <div className="flex items-center gap-2">
               <AlertCircle className="w-5 h-5 text-red-500" />
               <p className="text-sm">{connState.errorMessage}</p>
            </div>
            <button onClick={reset} className="text-xs bg-red-500/20 hover:bg-red-500/30 px-2 py-1 rounded">Tentar de novo</button>
         </div>
      )}

      {connState.status === 'idle' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto w-12 h-12 bg-orange-500/10 rounded-full flex items-center justify-center">
              <Smartphone className="w-6 h-6 text-orange-400" />
            </div>
            <h3 className="font-semibold text-lg">Conectar ao PC</h3>
            <p className="text-sm text-zinc-400">Cole o código gerado no seu PC para começar a ouvir e transferir arquivos.</p>
          </div>

          <div className="space-y-2">
             <label className="text-xs uppercase font-bold text-zinc-500 tracking-wider">Passo 1: Cole o código do PC</label>
             <textarea
                value={remoteOffer}
                onChange={(e) => setRemoteOffer(e.target.value)}
                placeholder="Cole a oferta SDP aqui..."
                className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-xs text-zinc-200 font-mono h-32 focus:outline-none focus:border-orange-500/50"
             />
             <button
              onClick={initializeReceiver}
              disabled={!remoteOffer}
              className="w-full py-3 bg-zinc-800 hover:bg-zinc-700 rounded-lg font-bold text-white transition-colors disabled:opacity-50"
             >
               Gerar Chave de Resposta
             </button>
          </div>
        </div>
      )}

      {connState.status === 'generating-offer' && (
         <div className="flex flex-col items-center justify-center py-12 text-zinc-400 gap-4">
            <Wifi className="w-8 h-8 animate-pulse text-orange-500" />
            <span>Conectando aos servidores...</span>
         </div>
      )}

      {(connState.status === 'waiting-for-answer' || connState.status === 'connected') && (
        <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
           
           {connState.status === 'waiting-for-answer' && (
             <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-4">
                <div className="flex items-center gap-2 text-yellow-500 mb-2">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span className="font-semibold">Quase lá!</span>
                </div>
                <p className="text-sm text-zinc-400">Copie este código de volta para o seu PC para finalizar o pareamento.</p>
                <div className="flex gap-2">
                  <input 
                    readOnly 
                    value={connState.sdpAnswer || ''} 
                    className="flex-1 bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-xs text-zinc-400 font-mono truncate"
                  />
                  <button 
                    onClick={copyAnswer}
                    className="px-4 py-2 bg-orange-600 hover:bg-orange-500 rounded text-white transition-colors flex items-center gap-2"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
             </div>
           )}

           {connState.status === 'connected' && (
             <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 shadow-xl shadow-orange-900/10 relative overflow-hidden">
                
                {/* Status Dashboard Mobile */}
                <div className="flex items-center justify-between mb-6 bg-zinc-950/50 p-2 rounded-lg border border-zinc-800/50">
                    <div className="flex items-center gap-2">
                       <ShieldCheck className="w-4 h-4 text-green-500" />
                       <div className="flex flex-col">
                          <span className="text-[10px] font-bold text-zinc-500 uppercase">Status</span>
                          <span className="text-xs font-semibold text-zinc-200">Conectado</span>
                       </div>
                    </div>

                    <div className="h-4 w-[1px] bg-zinc-800"></div>

                    <div className="flex items-center gap-2">
                       <Database className={`w-3 h-3 ${dataChannelOpen ? 'text-blue-500' : 'text-zinc-600'}`} />
                       <div className="flex flex-col">
                          <span className="text-[10px] font-bold text-zinc-500 uppercase">Arquivos</span>
                          <span className="text-xs font-semibold text-zinc-200">
                             {dataChannelOpen ? 'Online' : 'Offline'}
                          </span>
                       </div>
                    </div>
                </div>

                <div className="flex items-center justify-between mb-4">
                   <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Visualização</span>
                   <button onClick={ensurePlayback} className="p-2 bg-zinc-800 rounded-full hover:bg-zinc-700">
                    <Play className="w-4 h-4 text-zinc-300 fill-current" />
                  </button>
                </div>

                <div className="mb-6">
                  <Visualizer stream={stream} isActive={true} color="#f97316" />
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-bold text-zinc-500 uppercase tracking-wider">
                    <span>Volume</span>
                    <span>{volume}%</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <Volume2 className="w-5 h-5 text-zinc-400" />
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={volume}
                      onChange={handleVolumeChange}
                      className="w-full h-2 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                    />
                  </div>
                </div>
                
                {/* Componente de Transferência de Arquivos */}
                <FileTransfer dataChannel={dataChannel} isSender={false} />

                <div className="mt-6 pt-6 border-t border-zinc-800 text-center">
                   <p className="text-xs text-zinc-500">
                     Latência otimizada para rede local. <br/> Mantenha os dispositivos próximos ao roteador.
                   </p>
                </div>
             </div>
           )}
        </div>
      )}
    </div>
  );
};

export default ReceiverDevice;