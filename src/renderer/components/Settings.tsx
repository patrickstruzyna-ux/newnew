import React, { useState } from 'react';

interface SettingsProps {
  config: any;
  onConfigUpdate: (config: any) => void;
}

const Settings: React.FC<SettingsProps> = ({ config, onConfigUpdate }) => {
  const [activeTab, setActiveTab] = useState('general');

  const handleConfigChange = (key: string, value: any) => {
    const newConfig = { ...config, [key]: value };
    onConfigUpdate(newConfig);
  };

  const handleAddDirectory = async () => {
    try {
      const directories = await window.electronAPI.dialog.selectDirectory();
      if (directories.length > 0) {
        const newDirs = [...(config?.scanDirectories || []), ...directories];
        handleConfigChange('scanDirectories', newDirs);
      }
    } catch (error) {
      console.error('Failed to select directory:', error);
    }
  };

  const handleRemoveDirectory = (index: number) => {
    const newDirs = (config?.scanDirectories || []).filter((_: any, i: number) => i !== index);
    handleConfigChange('scanDirectories', newDirs);
  };

  return (
    <div className="main-content">
      <div className="main-header">
        <h1 className="main-title">Settings</h1>
      </div>

      <div className="settings-tabs">
        <button
          className={`btn ${activeTab === 'general' ? 'btn-primary' : 'btn-outline-primary'}`}
          onClick={() => setActiveTab('general')}
        >
          General
        </button>
        <button
          className={`btn ${activeTab === 'voice' ? 'btn-primary' : 'btn-outline-primary'}`}
          onClick={() => setActiveTab('voice')}
        >
          Voice
        </button>
        <button
          className={`btn ${activeTab === 'scanning' ? 'btn-primary' : 'btn-outline-primary'}`}
          onClick={() => setActiveTab('scanning')}
        >
          Scanning
        </button>
      </div>

      {activeTab === 'general' && (
        <div className="card">
          <div className="card-header">
            <h3>General Settings</h3>
          </div>
          <div className="card-body">
            <div className="form-group">
              <label>Theme</label>
              <select
                value={config?.theme || 'auto'}
                onChange={(e) => handleConfigChange('theme', e.target.value)}
              >
                <option value="auto">Auto</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </div>

            <div className="form-group">
              <label>Language</label>
              <select
                value={config?.language || 'en'}
                onChange={(e) => handleConfigChange('language', e.target.value)}
              >
                <option value="en">English</option>
                <option value="de">German</option>
              </select>
            </div>

            <div className="form-group">
              <label>Analysis Depth</label>
              <select
                value={config?.analysisDepth || 'detailed'}
                onChange={(e) => handleConfigChange('analysisDepth', e.target.value)}
              >
                <option value="basic">Basic</option>
                <option value="detailed">Detailed</option>
                <option value="comprehensive">Comprehensive</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'voice' && (
        <div className="card">
          <div className="card-header">
            <h3>Voice Settings</h3>
          </div>
          <div className="card-body">
            <div className="form-group">
              <label>Voice Provider</label>
              <select
                value={config?.voiceSettings?.provider || 'local'}
                onChange={(e) => handleConfigChange('voiceSettings', {
                  ...config?.voiceSettings,
                  provider: e.target.value
                })}
              >
                <option value="local">Local</option>
                <option value="openai">OpenAI</option>
                <option value="google">Google</option>
              </select>
            </div>

            <div className="form-group">
              <label>Language</label>
              <select
                value={config?.voiceSettings?.language || 'en-US'}
                onChange={(e) => handleConfigChange('voiceSettings', {
                  ...config?.voiceSettings,
                  language: e.target.value
                })}
              >
                <option value="en-US">English (US)</option>
                <option value="en-GB">English (UK)</option>
                <option value="de-DE">German</option>
              </select>
            </div>

            <div className="form-group">
              <label>
                <input
                  type="checkbox"
                  checked={config?.voiceSettings?.pushToTalk || false}
                  onChange={(e) => handleConfigChange('voiceSettings', {
                    ...config?.voiceSettings,
                    pushToTalk: e.target.checked
                  })}
                />
                Push to Talk
              </label>
            </div>

            <div className="form-group">
              <label>
                <input
                  type="checkbox"
                  checked={config?.voiceSettings?.noiseReduction || true}
                  onChange={(e) => handleConfigChange('voiceSettings', {
                    ...config?.voiceSettings,
                    noiseReduction: e.target.checked
                  })}
                />
                Noise Reduction
              </label>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'scanning' && (
        <div className="card">
          <div className="card-header">
            <h3>Scanning Settings</h3>
          </div>
          <div className="card-body">
            <div className="form-group">
              <label>Scan Directories</label>
              <div className="directory-list">
                {(config?.scanDirectories || []).map((dir: string, index: number) => (
                  <div key={index} className="directory-item">
                    <span>{dir}</span>
                    <button
                      className="btn btn-sm btn-danger"
                      onClick={() => handleRemoveDirectory(index)}
                    >
                      Remove
                    </button>
                  </div>
                ))}
                <button className="btn btn-outline-primary" onClick={handleAddDirectory}>
                  Add Directory
                </button>
              </div>
            </div>

            <div className="form-group">
              <label>Update Interval</label>
              <select
                value={config?.updateInterval || 'realtime'}
                onChange={(e) => handleConfigChange('updateInterval', e.target.value)}
              >
                <option value="realtime">Real-time</option>
                <option value="hourly">Hourly</option>
                <option value="daily">Daily</option>
                <option value="manual">Manual</option>
              </select>
            </div>

            <div className="form-group">
              <label>Max Project Size</label>
              <input
                type="text"
                value={config?.maxProjectSize || '1GB'}
                onChange={(e) => handleConfigChange('maxProjectSize', e.target.value)}
                placeholder="e.g., 1GB, 500MB"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Settings;