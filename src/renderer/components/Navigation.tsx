import React from 'react';

interface NavigationProps {
  currentView: string;
  onViewChange: (view: string) => void;
  isVoiceListening: boolean;
  onStartVoice: () => void;
  onStopVoice: () => void;
}

const Navigation: React.FC<NavigationProps> = ({
  currentView,
  onViewChange,
  isVoiceListening,
  onStartVoice,
  onStopVoice
}) => {
  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: '📊' },
    { id: 'projects', label: 'Projects', icon: '📁' },
    { id: 'analytics', label: 'Analytics', icon: '📈' },
    { id: 'settings', label: 'Settings', icon: '⚙️' }
  ];

  return (
    <nav className="navigation">
      <div className="navigation-header">
        <h1 className="navigation-title">Project Inventory</h1>
        <p className="navigation-subtitle">Voice-Controlled</p>
      </div>

      <div className="navigation-menu">
        {menuItems.map((item) => (
          <button
            key={item.id}
            className={`navigation-item ${currentView === item.id ? 'active' : ''}`}
            onClick={() => onViewChange(item.id)}
          >
            <span className="navigation-item-icon">{item.icon}</span>
            {item.label}
          </button>
        ))}
      </div>

      <div className="navigation-footer">
        <div className="voice-controls">
          <button
            className={`btn ${isVoiceListening ? 'btn-danger' : 'btn-primary'}`}
            onClick={isVoiceListening ? onStopVoice : onStartVoice}
          >
            {isVoiceListening ? '🔴 Stop' : '🎤 Voice'}
          </button>
          {isVoiceListening && (
            <div className="voice-status">
              <span className="voice-status-indicator listening"></span>
              <span>Listening...</span>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navigation;