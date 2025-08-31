import React, { useState, useEffect } from 'react';
import { Mic, MicOff, Volume2, VolumeX, Settings } from 'lucide-react';

/**
 * Voice Interaction Component
 * Handles voice input and real-time transcription
 */
export const VoiceInteraction: React.FC = () => {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startListening = async () => {
    try {
      setIsListening(true);
      setError(null);
      // Voice interaction logic would go here
      console.log('Starting voice interaction...');
    } catch (err) {
      setError('Failed to start voice recognition');
      setIsListening(false);
    }
  };

  const stopListening = () => {
    setIsListening(false);
    console.log('Stopping voice interaction...');
  };

  return (
    <div className="voice-interaction-panel bg-white rounded-lg shadow-lg p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-semibold text-gray-800">Voice Commands</h2>
        <button className="p-2 text-gray-500 hover:text-gray-700">
          <Settings className="h-5 w-5" />
        </button>
      </div>

      <div className="text-center mb-6">
        <button
          onClick={isListening ? stopListening : startListening}
          className={`w-20 h-20 rounded-full flex items-center justify-center transition-all duration-200 ${
            isListening
              ? 'bg-red-500 hover:bg-red-600 text-white animate-pulse'
              : 'bg-blue-500 hover:bg-blue-600 text-white'
          }`}
          disabled={isProcessing}
        >
          {isListening ? (
            <MicOff className="h-8 w-8" />
          ) : (
            <Mic className="h-8 w-8" />
          )}
        </button>
        
        <p className="mt-3 text-sm text-gray-600">
          {isListening ? 'Listening...' : 'Click to start voice command'}
        </p>
      </div>

      {transcript && (
        <div className="mb-4 p-3 bg-gray-50 rounded-lg">
          <p className="text-sm text-gray-600 mb-1">Transcript:</p>
          <p className="text-gray-800">{transcript}</p>
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 bg-red-50 rounded-lg">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      <div className="border-t pt-4">
        <h3 className="text-sm font-medium text-gray-700 mb-2">Available Commands:</h3>
        <ul className="text-xs text-gray-600 space-y-1">
          <li>• "Show me all projects"</li>
          <li>• "Open project [name]"</li>
          <li>• "Find files containing [term]"</li>
          <li>• "Analyze project structure"</li>
        </ul>
      </div>
    </div>
  );
};

export default VoiceInteraction;