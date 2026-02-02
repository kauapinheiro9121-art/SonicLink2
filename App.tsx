import React, { useState } from 'react';
import { Monitor, Smartphone, Radio, Zap } from 'lucide-react';
import { AppMode } from './types';
import SenderDevice from './components/SenderDevice';
import ReceiverDevice from './components/ReceiverDevice';

const App = () => {
  const [mode, setMode] = useState<AppMode>(AppMode.HOME);

  // Background decoration
  const BgGrid = () => (
    <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
       <div className="absolute w-full h-full bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:24px_24px] opacity-20"></div>
       <div className="absolute top-0 left-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-[100px]"></div>
       <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-orange-500/10 rounded-full blur-[100px]"></div>
    </div>
  );

  return (
    <div className="relative min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans selection:bg-cyan-500/30">
      <BgGrid />

      {/* Navbar */}
      <nav className="relative z-10 w-full p-6 flex items-center justify-between border-b border-zinc-800/50 bg-zinc-950/80 backdrop-blur-md sticky top-0">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-lg flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <Radio className="text-white w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">SonicLink</h1>
        </div>
        <div className="text-xs text-zinc-500 font-medium px-3 py-1 bg-zinc-900 rounded-full border border-zinc-800 flex items-center gap-1">
          <Zap className="w-3 h-3 text-yellow-500" />
          Baixa Latência
        </div>
      </nav>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center w-full">
        
        {mode === AppMode.HOME && (
          <div className="w-full max-w-4xl mx-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-6 animate-in zoom-in-95 duration-500">
            {/* Header Text */}
            <div className="md:col-span-2 text-center mb-8 space-y-4">
              <h2 className="text-4xl md:text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-b from-white to-zinc-500">
                Ponte de Áudio & Arquivos
              </h2>
              <p className="text-zinc-400 max-w-lg mx-auto text-lg">
                Transmita o áudio do seu PC para o celular com latência quase zero e transfira arquivos via Wi-Fi local.
                Sem necessidade de instalação.
              </p>
            </div>

            {/* Selection Cards */}
            <button 
              onClick={() => setMode(AppMode.SENDER)}
              className="group relative overflow-hidden bg-zinc-900/50 border border-zinc-800 hover:border-cyan-500/50 rounded-2xl p-8 text-left transition-all duration-300 hover:shadow-2xl hover:shadow-cyan-900/10 hover:-translate-y-1"
            >
              <div className="absolute top-0 right-0 p-32 bg-cyan-500/5 rounded-full blur-3xl group-hover:bg-cyan-500/10 transition-colors"></div>
              <div className="relative z-10">
                 <div className="w-12 h-12 bg-zinc-800 rounded-xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300">
                    <Monitor className="w-6 h-6 text-cyan-400" />
                 </div>
                 <h3 className="text-xl font-bold mb-2 text-zinc-100">Servidor (PC)</h3>
                 <p className="text-zinc-400 text-sm">
                   Quero transmitir áudio e enviar arquivos DESTE dispositivo.
                 </p>
              </div>
            </button>

            <button 
              onClick={() => setMode(AppMode.RECEIVER)}
              className="group relative overflow-hidden bg-zinc-900/50 border border-zinc-800 hover:border-orange-500/50 rounded-2xl p-8 text-left transition-all duration-300 hover:shadow-2xl hover:shadow-orange-900/10 hover:-translate-y-1"
            >
              <div className="absolute top-0 right-0 p-32 bg-orange-500/5 rounded-full blur-3xl group-hover:bg-orange-500/10 transition-colors"></div>
              <div className="relative z-10">
                 <div className="w-12 h-12 bg-zinc-800 rounded-xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300">
                    <Smartphone className="w-6 h-6 text-orange-400" />
                 </div>
                 <h3 className="text-xl font-bold mb-2 text-zinc-100">Receptor (Celular)</h3>
                 <p className="text-zinc-400 text-sm">
                   Quero ouvir o áudio e receber arquivos NESTE dispositivo.
                 </p>
              </div>
            </button>

          </div>
        )}

        {mode === AppMode.SENDER && <SenderDevice onBack={() => setMode(AppMode.HOME)} />}
        {mode === AppMode.RECEIVER && <ReceiverDevice onBack={() => setMode(AppMode.HOME)} />}

      </main>

      {/* Footer */}
      <footer className="relative z-10 p-6 text-center text-zinc-600 text-xs">
        <p>Usa WebRTC P2P para streaming local. Funciona melhor no Chrome/Edge.</p>
      </footer>
    </div>
  );
};

export default App;