import React, { useState, useEffect, useRef } from 'react';
import { Mic, Monitor, Copy, Check, Power, Settings, Sliders, Activity, Database, Link as LinkIcon, AlertCircle, X, Wifi, ShieldCheck } from 'lucide-react';
import Visualizer from './Visualizer';
import FileTransfer from './FileTransfer';
import { ConnectionState, AudioPreferences } from '../types';

interface SenderDeviceProps {
  onBack: () => void;
}

const SenderDevice: React.FC<SenderDeviceProps> = ({ onBack }) => {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [connState, setConnState] = useState<ConnectionState>({ status: 'idle' });
  const [remoteAnswer, setRemoteAnswer] = useState('');
  const [copied, setCopied] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  
  // Audio Preferences State - Defaulting to Music (Low Latency/High Quality)
  const [audioPrefs, setAudioPrefs] = useState<AudioPreferences>({
    mode: 'music',
    sampleRate: 48000,
    channelCount: 2,
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false
  });

  // Referência para o DataChannel
  const [dataChannel, setDataChannel] = useState<RTCDataChannel | null>(null);
  const [dataChannelStatus, setDataChannelStatus] = useState<'closed' | 'open'>('closed');
  
  const peerConnection = useRef<RTCPeerConnection | null>(null);
  const iceTimeoutRef = useRef<any>(null);

  // Apply presets based on mode
  useEffect(() => {
    if (audioPrefs.mode === 'voice') {
      setAudioPrefs(prev => ({
        ...prev,
        sampleRate: 44100,
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }));
    } else {
      setAudioPrefs(prev => ({
        ...prev,
        sampleRate: 48000,
        channelCount: 2,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      }));
    }
  }, [audioPrefs.mode]);

  // Função auxiliar para finalizar a coleta de candidatos
  const finalizeIceGathering = (pc: RTCPeerConnection) => {
    if (iceTimeoutRef.current) clearTimeout(iceTimeoutRef.current);
    
    if (pc.localDescription) {
      console.log("Finalizando coleta ICE e gerando oferta.");
      setConnState(prev => ({
        ...prev,
        sdpOffer: JSON.stringify(pc.localDescription),
        status: 'waiting-for-answer'
      }));
    }
  };

  // Initialize Peer Connection
  const initializePeer = async (mediaStream: MediaStream) => {
    // Configuração ICE para LAN (tenta priorizar conexão direta)
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ],
      iceCandidatePoolSize: 10
    });

    peerConnection.current = pc;

    // 1. Criar Data Channel
    const dc = pc.createDataChannel("soniclink-files", {
      ordered: true
    });
    
    dc.onopen = () => {
      console.log("Canal de dados aberto");
      setDataChannelStatus('open');
      setDataChannel(dc);
    };
    dc.onclose = () => {
      setDataChannelStatus('closed');
      setDataChannel(null);
    }
    setDataChannel(dc); // Set initial ref

    // Add audio tracks
    mediaStream.getTracks().forEach(track => {
      // Otimização: Tenta aplicar constraints na track ativa
      try {
        track.applyConstraints({
          autoGainControl: false,
          echoCancellation: false,
          noiseSuppression: false,
          latency: 0
        } as any).catch(e => console.warn("Could not apply track constraints", e));
      } catch (e) {}
      
      pc.addTrack(track, mediaStream);
    });

    // Handle ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate === null) {
        finalizeIceGathering(pc);
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setConnState(prev => ({ ...prev, status: 'connected' }));
      } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        setConnState(prev => ({ ...prev, status: 'error', errorMessage: 'Conexão perdida. Tente reiniciar.' }));
        setDataChannelStatus('closed');
      }
    };

    // Create Offer
    try {
      const offer = await pc.createOffer({
        offerToReceiveAudio: false,
        offerToReceiveVideo: false,
      });
      await pc.setLocalDescription(offer);

      // Fallback: Se o STUN demorar muito, gera a oferta com o que temos após 1 segundo (reduzido para LAN)
      iceTimeoutRef.current = setTimeout(() => {
         console.warn("Timeout de coleta ICE atingido (1s). Forçando geração.");
         finalizeIceGathering(pc);
      }, 1000);

    } catch (err) {
      console.error(err);
      setConnState({ status: 'error', errorMessage: 'Falha ao criar oferta de conexão.' });
    }
  };

  const getAudioConstraints = () => {
    // Constraints agressivos para baixa latência
    return {
      echoCancellation: audioPrefs.echoCancellation,
      noiseSuppression: audioPrefs.noiseSuppression,
      autoGainControl: audioPrefs.autoGainControl,
      channelCount: audioPrefs.channelCount,
      sampleRate: audioPrefs.sampleRate,
      latency: 0,
      googAutoGainControl: audioPrefs.autoGainControl,
      googNoiseSuppression: audioPrefs.noiseSuppression,
      googHighpassFilter: false
    };
  };

  const startSystemAudio = async () => {
    try {
      setConnState({ status: 'generating-offer' });
      
      const media = await navigator.mediaDevices.getDisplayMedia({
        video: true, // Necessário para getDisplayMedia, mas não enviaremos o vídeo
        audio: getAudioConstraints()
      });
      
      // Remove video track se existir, para economizar banda/processamento
      const videoTrack = media.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.stop();
        media.removeTrack(videoTrack);
      }

      setStream(media);
      initializePeer(media);
      setShowSettings(false);

    } catch (err: any) {
      console.error(err);
      let msg = 'Permissão negada ou cancelada.';
      if (err.name === 'NotAllowedError') {
         msg = 'Acesso ao compartilhamento de tela foi negado.';
      } else if (err.name === 'NotFoundError') {
         msg = 'Nenhum dispositivo de entrada encontrado.';
      }
      setConnState({ status: 'error', errorMessage: msg });
    }
  };

  const startMicAudio = async () => {
    try {
      setConnState({ status: 'generating-offer' });

      const media = await navigator.mediaDevices.getUserMedia({
        audio: getAudioConstraints(),
        video: false
      });
      setStream(media);
      initializePeer(media);
      setShowSettings(false);
    } catch (err: any) {
      console.error(err);
      let msg = 'Erro ao acessar microfone.';
      if (err.name === 'NotAllowedError') {
         msg = 'Acesso ao microfone foi negado. Verifique as permissões do navegador.';
      }
      setConnState({ status: 'error', errorMessage: msg });
    }
  };

  const handleConnect = async () => {
    if (!peerConnection.current || !remoteAnswer) return;
    try {
      const answerDesc = JSON.parse(remoteAnswer);
      await peerConnection.current.setRemoteDescription(answerDesc);
    } catch (e) {
      setConnState(prev => ({ ...prev, status: 'error', errorMessage: 'Código de Resposta Inválido' }));
    }
  };

  const copyToClipboard = () => {
    if (connState.sdpOffer) {
      navigator.clipboard.writeText(connState.sdpOffer);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const stopStream = () => {
    if (iceTimeoutRef.current) clearTimeout(iceTimeoutRef.current);
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
    }
    if (peerConnection.current) {
      peerConnection.current.close();
    }
    if (dataChannel) {
      dataChannel.close();
    }
    setStream(null);
    setDataChannel(null);
    setDataChannelStatus('closed');
    setConnState({ status: 'idle' });
  };

  const dismissError = () => {
    setConnState({ status: 'idle' });
  }

  return (
    <div className="flex flex-col h-full max-w-2xl mx-auto p-6 space-y-6 relative">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-blue-500">
          Modo Servidor (PC)
        </h2>
        <div className="flex items-center gap-3">
          {!stream && (
            <button 
              onClick={() => setShowSettings(!showSettings)}
              className={`p-2 rounded-lg transition-colors ${showSettings ? 'bg-cyan-500/20 text-cyan-400' : 'text-zinc-400 hover:text-white hover:bg-zinc-800'}`}
              title="Configurações de Áudio"
            >
              <Settings className="w-5 h-5" />
            </button>
          )}
          <button onClick={onBack} className="text-zinc-400 hover:text-white text-sm">
            Sair
          </button>
        </div>
      </div>

      {/* Settings Panel */}
      {showSettings && !stream && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 animate-in slide-in-from-top-2 space-y-4 shadow-xl">
          <div className="flex items-center gap-2 pb-2 border-b border-zinc-800">
             <Sliders className="w-4 h-4 text-cyan-400" />
             <h3 className="font-semibold text-sm">Preferências de Streaming</h3>
          </div>
          
          <div className="grid grid-cols-2 gap-2">
             <button 
                onClick={() => setAudioPrefs(prev => ({ ...prev, mode: 'music' }))}
                className={`p-3 rounded-lg border text-left transition-all ${audioPrefs.mode === 'music' ? 'bg-cyan-500/10 border-cyan-500/50 text-cyan-200' : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:bg-zinc-900'}`}
             >
                <div className="font-bold text-sm mb-1">Modo Música</div>
                <div className="text-[10px] opacity-70">Baixa Latência, Estéreo, Sem Filtros.</div>
             </button>
             <button 
                onClick={() => setAudioPrefs(prev => ({ ...prev, mode: 'voice' }))}
                className={`p-3 rounded-lg border text-left transition-all ${audioPrefs.mode === 'voice' ? 'bg-cyan-500/10 border-cyan-500/50 text-cyan-200' : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:bg-zinc-900'}`}
             >
                <div className="font-bold text-sm mb-1">Modo Voz</div>
                <div className="text-[10px] opacity-70">Processado para fala (Maior Latência).</div>
             </button>
          </div>

          <div className="text-xs text-zinc-500 flex justify-between items-center pt-2">
            <span>Sample Rate: {audioPrefs.sampleRate}Hz</span>
            <span>Canais: {audioPrefs.channelCount}</span>
          </div>
        </div>
      )}

      {/* Error Banner */}
      {connState.status === 'error' && !stream && (
        <div className="bg-red-500/10 border border-red-500/50 rounded-xl p-4 flex items-start gap-3 text-red-200 animate-in fade-in slide-in-from-top-2">
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">
            <p className="font-semibold text-red-400 mb-1">Erro de Conexão</p>
            <p>{connState.errorMessage || 'Ocorreu um erro desconhecido.'}</p>
          </div>
          <button 
             onClick={dismissError}
             className="hover:bg-red-500/20 p-1 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Source Selection */}
      {!stream && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            onClick={startSystemAudio}
            className="group flex flex-col items-center justify-center p-8 bg-zinc-900 border border-zinc-800 hover:border-cyan-500/50 rounded-xl transition-all duration-300 hover:bg-zinc-800/80"
          >
            <div className="p-4 bg-cyan-500/10 rounded-full mb-4 group-hover:scale-110 transition-transform">
              <Monitor className="w-8 h-8 text-cyan-400" />
            </div>
            <span className="font-semibold text-lg">Áudio do Sistema</span>
            <span className="text-xs text-zinc-500 mt-2 text-center">
              Selecione "Compartilhar áudio do sistema" <br/> na janela popup.
            </span>
          </button>

          <button
            onClick={startMicAudio}
            className="group flex flex-col items-center justify-center p-8 bg-zinc-900 border border-zinc-800 hover:border-orange-500/50 rounded-xl transition-all duration-300 hover:bg-zinc-800/80"
          >
            <div className="p-4 bg-orange-500/10 rounded-full mb-4 group-hover:scale-110 transition-transform">
              <Mic className="w-8 h-8 text-orange-400" />
            </div>
            <span className="font-semibold text-lg">Microfone</span>
            <span className="text-xs text-zinc-500 mt-2">
              Transmitir voz
            </span>
          </button>
        </div>
      )}

      {/* Active Stream UI */}
      {stream && (
        <div className="space-y-6 animate-in fade-in zoom-in duration-300">
          <div className="bg-zinc-900 rounded-xl p-4 border border-zinc-800 shadow-lg relative overflow-hidden">
             
             {/* Status Dashboard */}
             <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mb-4 bg-zinc-950/50 rounded-lg p-2 border border-zinc-800/50">
                <div className="flex items-center gap-2 px-2 py-1 rounded bg-zinc-900/50">
                   <div className={`w-2 h-2 rounded-full ${connState.status === 'connected' ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]' : 'bg-yellow-500 animate-pulse'}`} />
                   <div className="flex flex-col">
                      <span className="text-[10px] text-zinc-500 uppercase font-bold">Conexão</span>
                      <span className="text-xs font-medium text-zinc-200">
                        {connState.status === 'connected' ? 'Estável' : 'Negociando...'}
                      </span>
                   </div>
                </div>
                
                <div className="flex items-center gap-2 px-2 py-1 rounded bg-zinc-900/50">
                   <Activity className={`w-3 h-3 ${stream.active ? 'text-cyan-400' : 'text-zinc-600'}`} />
                   <div className="flex flex-col">
                      <span className="text-[10px] text-zinc-500 uppercase font-bold">Áudio</span>
                      <span className="text-xs font-medium text-zinc-200">
                         {audioPrefs.mode === 'music' ? 'Baixa Latência' : 'Voz'}
                      </span>
                   </div>
                </div>

                <div className="flex items-center gap-2 px-2 py-1 rounded bg-zinc-900/50 col-span-2 md:col-span-1">
                   <Database className={`w-3 h-3 ${dataChannelStatus === 'open' ? 'text-blue-400' : 'text-zinc-600'}`} />
                   <div className="flex flex-col">
                      <span className="text-[10px] text-zinc-500 uppercase font-bold">Arquivos</span>
                      <span className="text-xs font-medium text-zinc-200">
                         {dataChannelStatus === 'open' ? 'Pronto' : 'Indisponível'}
                      </span>
                   </div>
                </div>
             </div>

             <div className="flex justify-end mb-4">
                <button 
                  onClick={stopStream}
                  className="flex items-center gap-2 px-3 py-1.5 bg-red-500/10 text-red-400 hover:bg-red-500/20 rounded-lg transition-colors text-xs font-medium border border-red-500/20"
                >
                  <Power className="w-3 h-3" />
                  Desconectar
                </button>
             </div>
             
             <Visualizer stream={stream} isActive={true} />

             {/* File Transfer Component */}
             {dataChannelStatus === 'open' && (
                <FileTransfer dataChannel={dataChannel} isSender={true} />
             )}
          </div>

          {connState.status !== 'connected' && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-4">
              <h3 className="font-semibold text-zinc-300 flex items-center gap-2">
                <LinkIcon className="w-4 h-4" />
                Pareamento Manual
              </h3>
              <p className="text-sm text-zinc-500">
                1. Copie o código abaixo. <br/>
                2. Envie para o celular (via Whatsapp Web ou bloco de notas online). <br/>
                3. Cole a resposta do celular aqui.
              </p>

              {connState.status === 'generating-offer' ? (
                 <div className="flex items-center justify-center py-8 text-zinc-400 gap-2">
                    <Wifi className="w-5 h-5 animate-pulse" />
                    <span>Gerando chave de segurança segura...</span>
                 </div>
              ) : (
                <>
                  {/* Step 1: Copy Offer */}
                  <div className="space-y-2">
                    <label className="text-xs uppercase font-bold text-zinc-500 tracking-wider">Passo 1: Copie para o Celular</label>
                    <div className="flex gap-2">
                      <input 
                        readOnly 
                        value={connState.sdpOffer || 'Aguardando...'} 
                        className="flex-1 bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-xs text-zinc-400 font-mono truncate"
                      />
                      <button 
                        onClick={copyToClipboard}
                        disabled={!connState.sdpOffer}
                        className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 rounded text-zinc-200 transition-colors flex items-center gap-2"
                      >
                        {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
                        Copiar
                      </button>
                    </div>
                  </div>

                  {/* Step 2: Paste Answer */}
                  {connState.status === 'waiting-for-answer' && (
                    <div className="space-y-2 pt-4 border-t border-zinc-800">
                      <label className="text-xs uppercase font-bold text-zinc-500 tracking-wider">Passo 2: Cole o código do Celular</label>
                      <textarea
                          value={remoteAnswer}
                          onChange={(e) => setRemoteAnswer(e.target.value)}
                          placeholder="Cole o 'Código de Resposta' do seu celular aqui..."
                          className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-xs text-zinc-200 font-mono h-24 focus:outline-none focus:border-cyan-500/50"
                      />
                      <button
                        onClick={handleConnect}
                        disabled={!remoteAnswer}
                        className="w-full py-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 rounded-lg font-bold shadow-lg shadow-cyan-900/20 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Finalizar Conexão
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SenderDevice;