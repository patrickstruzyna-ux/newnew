import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';

export interface VoiceState {
  isListening: boolean;
  isProcessing: boolean;
  transcript: string;
  confidence: number;
  error: string | null;
  lastCommand: string | null;
  isEnabled: boolean;
}

interface VoiceContextType {
  state: VoiceState;
  startListening: () => Promise<void>;
  stopListening: () => void;
  processCommand: (command: string) => Promise<void>;
  clearTranscript: () => void;
  setEnabled: (enabled: boolean) => void;
  clearError: () => void;
}

const VoiceContext = createContext<VoiceContextType | undefined>(undefined);

export const useVoice = () => {
  const context = useContext(VoiceContext);
  if (!context) {
    throw new Error('useVoice must be used within a VoiceProvider');
  }
  return context;
};

interface VoiceProviderProps {
  children: ReactNode;
}

export const VoiceProvider: React.FC<VoiceProviderProps> = ({ children }) => {
  const [state, setState] = useState<VoiceState>({
    isListening: false,
    isProcessing: false,
    transcript: '',
    confidence: 0,
    error: null,
    lastCommand: null,
    isEnabled: true,
  });

  const startListening = useCallback(async () => {
    if (!state.isEnabled) {
      setState(prev => ({ ...prev, error: 'Voice commands are disabled' }));
      return;
    }

    try {
      setState(prev => ({ ...prev, isListening: true, error: null }));
      
      // In a real implementation, this would start the speech recognition
      if (window.electronAPI?.startVoiceListening) {
        await window.electronAPI.startVoiceListening();
      }
    } catch (error) {
      setState(prev => ({ 
        ...prev, 
        isListening: false, 
        error: error instanceof Error ? error.message : 'Failed to start listening' 
      }));
    }
  }, [state.isEnabled]);

  const stopListening = useCallback(() => {
    setState(prev => ({ ...prev, isListening: false }));
    
    if (window.electronAPI?.stopVoiceListening) {
      window.electronAPI.stopVoiceListening();
    }
  }, []);

  const processCommand = useCallback(async (command: string) => {
    setState(prev => ({ ...prev, isProcessing: true, error: null }));
    
    try {
      if (window.electronAPI?.processVoiceCommand) {
        const result = await window.electronAPI.processVoiceCommand(command);
        setState(prev => ({ 
          ...prev, 
          lastCommand: command,
          isProcessing: false 
        }));
        return result;
      }
    } catch (error) {
      setState(prev => ({ 
        ...prev, 
        isProcessing: false,
        error: error instanceof Error ? error.message : 'Failed to process command' 
      }));
    }
  }, []);

  const clearTranscript = useCallback(() => {
    setState(prev => ({ ...prev, transcript: '', confidence: 0 }));
  }, []);

  const setEnabled = useCallback((enabled: boolean) => {
    setState(prev => ({ 
      ...prev, 
      isEnabled: enabled,
      isListening: enabled ? prev.isListening : false 
    }));
    
    if (!enabled) {
      stopListening();
    }
  }, [stopListening]);

  const clearError = useCallback(() => {
    setState(prev => ({ ...prev, error: null }));
  }, []);

  const value: VoiceContextType = {
    state,
    startListening,
    stopListening,
    processCommand,
    clearTranscript,
    setEnabled,
    clearError,
  };

  return (
    <VoiceContext.Provider value={value}>
      {children}
    </VoiceContext.Provider>
  );
};

export default VoiceContext;