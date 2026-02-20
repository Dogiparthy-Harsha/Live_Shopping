import { useState, useRef, useEffect, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import HandTracker from './components/HandTracker';
import useVoiceCommands from './hooks/useVoiceCommands';
import { captureFrame, sendMessage } from './api/visionClaw';
import { Mic, MicOff, Loader, ExternalLink, Tag } from 'lucide-react';
import './index.css';

// Simple product card for raw results
function ProductCard({ item, source }) {
  const title = item.title || 'Unknown Product';
  const price = item.price || 'N/A';
  const imageUrl = item.image_url || item.image;
  const url = item.url || '#';

  return (
    <div className="flex flex-col p-3 mb-3 rounded-xl border border-white/10 bg-black/70 backdrop-blur-xl shadow-xl hover:shadow-purple-500/20 transition-all duration-300">
      {imageUrl && (
        <img src={imageUrl} alt={title} className="w-full h-28 object-contain rounded-md bg-white/10 mb-2" />
      )}
      <h3 className="text-sm font-bold text-white line-clamp-2 mb-1">{title}</h3>
      <div className="flex items-center gap-1 text-green-400 font-semibold text-base mb-2">
        <Tag size={14} /> <span>{price}</span>
      </div>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center gap-2 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-medium rounded-lg transition-colors pointer-events-auto"
      >
        View on {source} <ExternalLink size={12} />
      </a>
    </div>
  );
}

function RawResultsDisplay({ results }) {
  if (!results) return null;
  const ebay = results.ebay || [];
  const amazon = results.amazon || [];
  if (ebay.length === 0 && amazon.length === 0) return null;

  return (
    <>
      {/* Left panel (eBay) */}
      {ebay.length > 0 && (
        <div className="absolute top-0 left-0 w-[340px] h-full p-4 pt-28 overflow-y-auto no-scrollbar pointer-events-none z-40">
          <div className="animate-fade-in-right">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded bg-blue-600 flex items-center justify-center text-white font-bold text-xs">e</div>
              <h2 className="text-xl font-bold bg-gradient-to-r from-blue-400 to-blue-600 bg-clip-text text-transparent">eBay</h2>
            </div>
            {ebay.map((item, i) => <ProductCard key={i} item={item} source="eBay" />)}
          </div>
        </div>
      )}
      {/* Right panel (Amazon) */}
      {amazon.length > 0 && (
        <div className="absolute top-0 right-0 w-[340px] h-full p-4 pt-28 overflow-y-auto no-scrollbar pointer-events-none z-40">
          <div className="animate-fade-in-left">
            <div className="flex items-center gap-2 mb-3 justify-end">
              <h2 className="text-xl font-bold bg-gradient-to-r from-yellow-400 to-orange-500 bg-clip-text text-transparent">Amazon</h2>
              <div className="w-7 h-7 rounded bg-orange-500 flex items-center justify-center text-white font-bold text-xs">A</div>
            </div>
            {amazon.map((item, i) => <ProductCard key={i} item={item} source="Amazon" />)}
          </div>
        </div>
      )}
    </>
  );
}

function LoadingOverlay() {
  return (
    <div className="absolute inset-0 bg-black flex flex-col items-center justify-center z-[200]">
      <Loader className="w-12 h-12 text-purple-500 animate-spin mb-4" />
      <p className="text-xl font-medium text-white tracking-widest uppercase">Initializing Vision Engine...</p>
    </div>
  );
}

export default function App() {
  // Tracking State
  const [isTracking, setIsTracking] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // App & Chat State
  const [sessionId, setSessionId] = useState('');
  const [a2uiData, setA2uiData] = useState(null);
  const [rawResults, setRawResults] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [messages, setMessages] = useState([]); // conversation history logs
  const [displayStatus, setDisplayStatus] = useState('Say "Hey cart" to begin');

  const videoRef = useRef(null);

  // Hook handles all speech detection natively
  const { isListening, transcript, appActive, speak, lastCommand } = useVoiceCommands();

  // Initialize session and camera
  useEffect(() => {
    setSessionId(uuidv4());

    // Start the camera directly
    navigator.mediaDevices.getUserMedia({
      video: { width: 1280, height: 720, facingMode: 'user' }
    }).then((stream) => {
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
      setIsLoading(false);
    }).catch((err) => {
      console.error('Camera error:', err);
      setIsLoading(false);
    });

    return () => {
      // Cleanup camera on unmount
      if (videoRef.current && videoRef.current.srcObject) {
        videoRef.current.srcObject.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  // Monitor for incoming voice commands from the hook
  useEffect(() => {
    if (!lastCommand) return;

    const executeCommand = async () => {
      if (lastCommand.type === 'wake') {
        setDisplayStatus('Awake! Point and say "I want this" to analyze.');
      }
      else if (lastCommand.type === 'capture') {
        if (isProcessing) return;
        setIsProcessing(true);
        setDisplayStatus('Capturing image...');

        try {
          const imageData = captureFrame(videoRef.current);
          if (!imageData) console.error("Could not capture image frame.");

          setDisplayStatus('Analyzing with Vision Claw...');
          setMessages(prev => [...prev, { role: 'user', content: lastCommand.text }]);

          const response = await sendMessage(sessionId, lastCommand.text, imageData);
          handleApiResponse(response);
        } catch (error) {
          console.error(error);
          setDisplayStatus('Error analyzing image. Please try again.');
          setIsProcessing(false);
        }
      }
      else if (lastCommand.type === 'general') {
        if (isProcessing) return;
        setIsProcessing(true);
        setDisplayStatus('Listening to you...');

        try {
          setMessages(prev => [...prev, { role: 'user', content: lastCommand.text }]);
          const response = await sendMessage(sessionId, lastCommand.text);
          handleApiResponse(response);
        } catch (error) {
          console.error(error);
          setDisplayStatus('Error sending message.');
          setIsProcessing(false);
        }
      }
    };

    executeCommand();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastCommand?.timestamp]); // Use timestamp to ensure we fire even if text is identical

  const handleApiResponse = (response) => {
    if (response && response.response) {
      setMessages(prev => [...prev, { role: 'assistant', content: response.response }]);
      speak(response.response);
      setDisplayStatus(response.response);
    }

    // Store raw results for display
    if (response && response.results) {
      console.log('>>> Setting raw results:', response.results);
      setRawResults(response.results);
      setDisplayStatus('Found results!');
    }

    if (response && response.ui) {
      setA2uiData(response.ui);
    }

    if (!response?.results && !response?.ui) {
      setDisplayStatus('Waiting for your answer...');
    }

    setIsProcessing(false);
  };

  // --- Hand Tracking Handlers ---
  const handleTrackingChange = (tracking) => {
    setIsTracking(tracking);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden font-sans select-none text-white">
      {isLoading && <LoadingOverlay />}

      {/* Background Camera Layer */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 w-full h-full object-cover -scale-x-100 z-0 transition-all duration-1000 ${appActive ? 'brightness-75' : 'brightness-100'}`}
      />

      {/* Voice Status & Processing Overlay */}
      <div className={`absolute top-0 left-0 w-full p-6 z-50 flex flex-col items-center justify-center transition-all duration-700 ${appActive ? 'translate-y-0 opacity-100' : '-translate-y-10 opacity-0'}`}>
        <div className="flex items-center gap-4 bg-black/60 backdrop-blur-xl border border-white/20 px-8 py-4 rounded-full shadow-2xl shadow-purple-500/20">
          {isProcessing ? (
            <Loader className="w-6 h-6 text-purple-400 animate-spin" />
          ) : isListening ? (
            <div className="relative">
              <Mic className="w-6 h-6 text-green-400" />
              <span className="absolute top-0 left-0 w-full h-full bg-green-400 rounded-full animate-ping opacity-30"></span>
            </div>
          ) : (
            <MicOff className="w-6 h-6 text-red-400" />
          )}
          <p className="text-lg font-medium tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-purple-300 to-blue-300">
            {displayStatus}
          </p>
        </div>
        {transcript && !isProcessing && (
          <div className="mt-4 px-6 py-2 bg-black/40 backdrop-blur-sm rounded-full border border-white/10 max-w-xl text-center">
            <p className="text-sm text-gray-300 truncate tracking-wider">"{transcript}"</p>
          </div>
        )}
      </div>

      {/* Non-Active Sleep Screen Overlay */}
      {!appActive && !isLoading && (
        <div className="absolute inset-0 bg-black/40 backdrop-blur-sm flex flex-col items-center justify-center z-[150] transition-opacity duration-1000">
          <h1 className="text-6xl font-black bg-gradient-to-br from-indigo-400 via-purple-500 to-pink-500 bg-clip-text text-transparent drop-shadow-2xl mb-6">
            AR SHOPPING ASST
          </h1>
          <div className="flex items-center gap-4 px-8 py-4 rounded-full bg-white/10 border border-white/20 backdrop-blur-xl shadow-lg shadow-purple-900/50">
            <Mic className="w-6 h-6 text-white animate-pulse" />
            <p className="text-xl font-light text-white tracking-widest uppercase">
              Say <span className="font-bold text-purple-300">"Hey Cart"</span> to Wake
            </p>
          </div>

          <div className="mt-12 opacity-60 text-center max-w-md">
            <p className="text-sm font-light leading-relaxed">
              Hold up an item to the camera, point to it, and say <span className="text-blue-300">"I want this"</span> to instantly identify and find it across Amazon and eBay.
            </p>
          </div>
        </div>
      )}

      {/* Search Results Overlay */}
      {appActive && rawResults && (
        <RawResultsDisplay results={rawResults} />
      )}

      {/* Gesture Controls Help Overlay (Reduced explicitly for Hand pointing) */}
      {appActive && (
        <div className="absolute bottom-8 left-8 z-50 p-6 rounded-2xl bg-black/50 backdrop-blur-xl border border-white/10 max-w-sm transition-all">
          <h3 className="text-sm font-bold tracking-widest text-purple-400 uppercase mb-4">Vision Tools</h3>
          <div className="flex items-center gap-3">
            <span className="text-2xl drop-shadow-md pb-1">👉</span>
            <span className="text-xs text-gray-300">Point at objects</span>
          </div>
        </div>
      )}

      {/* Tracking Engine Overlay (Background/Invisible) */}
      {/* We keep HandTracker mounted just to give webcam perms/refs and log tracking status */}
      <div className="hidden">
        <HandTracker
          onTrackingChange={handleTrackingChange}
          videoRef={videoRef}
        />
      </div>

      {/* Debug / Tracking Status Footer */}
      <div className="absolute bottom-6 right-6 z-[100] flex items-center gap-3 bg-black/60 px-4 py-2 rounded-full backdrop-blur-md border border-white/10">
        <div className={`w-2.5 h-2.5 rounded-full ${isTracking ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></div>
        <span className="text-xs font-medium text-gray-300 tracking-wider">
          {isTracking ? 'Tracking Hand' : 'No Hand Detected'}
        </span>
      </div>
    </div>
  );
}
