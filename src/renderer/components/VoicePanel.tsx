import React, { useState, useEffect } from 'react';

interface VoicePanelProps {
  isListening: boolean;
  onStartListening: () => void;
  onStopListening: () => void;
}

interface VoiceInteraction {
  id: string;
  timestamp: Date;
  transcript: string;
  response?: string;
  success?: boolean;
}

const VoicePanel: React.FC<VoicePanelProps> = ({
  isListening,
  onStartListening,
  onStopListening
}) => {
  const [currentTranscript, setCurrentTranscript] = useState('');
  const [interactions, setInteractions] = useState<VoiceInteraction[]>([]);
  const [isMinimized, setIsMinimized] = useState(false);

  useEffect(() => {
    // Set up voice event listeners
    if (window.electronAPI) {
      window.electronAPI.voice.onTranscription((text: string) => {
        setCurrentTranscript(text);
      });

      window.electronAPI.voice.onResponse((response: any) => {
        const newInteraction: VoiceInteraction = {
          id: Date.now().toString(),
          timestamp: new Date(),
          transcript: currentTranscript,
          response: response.text,
          success: true
        };

        setInteractions(prev => [newInteraction, ...prev.slice(0, 9)]); // Keep last 10
        setCurrentTranscript('');
      });
    }

    return () => {
      // Cleanup listeners
      if (window.electronAPI) {
        window.electronAPI.removeAllListeners('voice:transcription');
        window.electronAPI.removeAllListeners('voice:response');
      }
    };
  }, [currentTranscript]);

  const formatTime = (date: Date): string => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const handleTestCommand = async (command: string) => {
    try {
      setCurrentTranscript(command);
      const response = await window.electronAPI.voice.processCommand(command);
      
      const newInteraction: VoiceInteraction = {
        id: Date.now().toString(),
        timestamp: new Date(),
        transcript: command,
        response: response.text,
        success: true
      };

      setInteractions(prev => [newInteraction, ...prev.slice(0, 9)]);
      setCurrentTranscript('');
    } catch (error) {
      console.error('Failed to process test command:', error);
    }
  };

  return (
    <div className={`voice-panel ${isMinimized ? 'minimized' : ''}`}>
      <div className="voice-panel-header">
        <div className="voice-panel-title">Voice Commands</div>
        <div className="voice-panel-controls">
          <button
            className="btn btn-sm"
            onClick={() => setIsMinimized(!isMinimized)}
          >
            {isMinimized ? '▲' : '▼'}
          </button>
        </div>
      </div>

      {!isMinimized && (
        <div className="voice-panel-body">
          {/* Voice Status */}
          <div className="voice-status">
            <div className={`voice-status-indicator ${isListening ? 'listening' : ''}`}></div>
            <span>{isListening ? 'Listening...' : 'Ready'}</span>
            <button
              className={`btn btn-sm ${isListening ? 'btn-danger' : 'btn-primary'}`}
              onClick={isListening ? onStopListening : onStartListening}
            >
              {isListening ? '⏹️' : '🎤'}
            </button>
          </div>

          {/* Current Transcript */}
          <div className={`voice-transcript ${!currentTranscript ? 'empty' : ''}`}>
            {currentTranscript || 'Say something...'}
          </div>

          {/* Quick Commands */}
          <div className="quick-commands">
            <div style={{ fontSize: '0.75rem', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>
              Quick Commands:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
              <button
                className="btn btn-sm btn-outline-primary"
                onClick={() => handleTestCommand('show all projects')}
              >
                Show Projects
              </button>
              <button
                className="btn btn-sm btn-outline-primary"
                onClick={() => handleTestCommand('scan for new projects')}
              >
                Scan Projects
              </button>
              <button
                className="btn btn-sm btn-outline-primary"
                onClick={() => handleTestCommand('find React projects')}
              >
                Find React
              </button>
            </div>
          </div>

          {/* Recent Interactions */}
          {interactions.length > 0 && (
            <div className="voice-history">
              <div style={{ fontSize: '0.75rem', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>
                Recent Commands:
              </div>
              <div className="interactions-list" style={{ maxHeight: '150px', overflowY: 'auto' }}>
                {interactions.map((interaction) => (
                  <div key={interaction.id} className="interaction-item" style={{ marginBottom: '0.5rem' }}>
                    <div className="interaction-transcript" style={{ 
                      fontSize: '0.75rem', 
                      background: 'var(--bg-secondary)', 
                      padding: '0.25rem 0.5rem', 
                      borderRadius: 'var(--radius-sm)',
                      marginBottom: '0.25rem'
                    }}>
                      "{interaction.transcript}"
                    </div>
                    {interaction.response && (
                      <div className="interaction-response" style={{ 
                        fontSize: '0.75rem', 
                        color: 'var(--text-secondary)',
                        background: 'var(--primary-color)',
                        color: 'white',
                        padding: '0.25rem 0.5rem',
                        borderRadius: 'var(--radius-sm)'
                      }}>
                        {interaction.response}
                      </div>
                    )}
                    <div style={{ fontSize: '0.625rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      {formatTime(interaction.timestamp)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Voice Commands Help */}
          <div className="voice-help">
            <details>
              <summary style={{ fontSize: '0.75rem', cursor: 'pointer', color: 'var(--text-secondary)' }}>
                Voice Commands Help
              </summary>
              <div style={{ fontSize: '0.75rem', marginTop: '0.5rem', color: 'var(--text-secondary)' }}>
                <div>• "Show all projects"</div>
                <div>• "Find [technology] projects"</div>
                <div>• "Open [project name]"</div>
                <div>• "Scan for new projects"</div>
                <div>• "Show project dependencies"</div>
                <div>• "Analyze project structure"</div>
              </div>
            </details>
          </div>
        </div>
      )}
    </div>
  );
};

export default VoicePanel;