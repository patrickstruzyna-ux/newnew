import React, { createContext, useContext, useState, useCallback, useEffect, ReactNode } from 'react';

export interface AppConfig {
  scanner: {
    rootDirectories: string[];
    excludePatterns: string[];
    maxDepth: number;
    autoScan: boolean;
    scanInterval: number;
  };
  voice: {
    provider: 'web-speech-api' | 'openai' | 'local';
    language: string;
    pushToTalk: boolean;
    hotkey: string;
    enabled: boolean;
  };
  ui: {
    theme: 'light' | 'dark' | 'auto';
    fontSize: 'small' | 'medium' | 'large';
    sidebarCollapsed: boolean;
  };
  privacy: {
    enableAnalytics: boolean;
    enableCrashReporting: boolean;
    dataRetentionDays: number;
  };
}

interface ConfigContextType {
  config: AppConfig;
  updateConfig: (updates: Partial<AppConfig>) => Promise<void>;
  resetConfig: () => Promise<void>;
  isLoading: boolean;
  error: string | null;
}

const defaultConfig: AppConfig = {
  scanner: {
    rootDirectories: [],
    excludePatterns: ['node_modules', '.git', 'dist', 'build'],
    maxDepth: 5,
    autoScan: true,
    scanInterval: 300000, // 5 minutes
  },
  voice: {
    provider: 'web-speech-api',
    language: 'en-US',
    pushToTalk: false,
    hotkey: 'Ctrl+Shift+V',
    enabled: true,
  },
  ui: {
    theme: 'auto',
    fontSize: 'medium',
    sidebarCollapsed: false,
  },
  privacy: {
    enableAnalytics: false,
    enableCrashReporting: false,
    dataRetentionDays: 30,
  },
};

const ConfigContext = createContext<ConfigContextType | undefined>(undefined);

export const useConfig = () => {
  const context = useContext(ConfigContext);
  if (!context) {
    throw new Error('useConfig must be used within a ConfigProvider');
  }
  return context;
};

interface ConfigProviderProps {
  children: ReactNode;
}

export const ConfigProvider: React.FC<ConfigProviderProps> = ({ children }) => {
  const [config, setConfig] = useState<AppConfig>(defaultConfig);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadConfig = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      if (window.electronAPI?.getConfig) {
        const loadedConfig = await window.electronAPI.getConfig();
        setConfig({ ...defaultConfig, ...loadedConfig });
      }
    } catch (err) {
      console.error('Failed to load configuration:', err);
      setError(err instanceof Error ? err.message : 'Failed to load configuration');
      setConfig(defaultConfig);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const updateConfig = useCallback(async (updates: Partial<AppConfig>) => {
    try {
      setError(null);
      const newConfig = { ...config, ...updates };
      
      if (window.electronAPI?.updateConfig) {
        await window.electronAPI.updateConfig(updates);
      }
      
      setConfig(newConfig);
    } catch (err) {
      console.error('Failed to update configuration:', err);
      setError(err instanceof Error ? err.message : 'Failed to update configuration');
    }
  }, [config]);

  const resetConfig = useCallback(async () => {
    try {
      setError(null);
      
      if (window.electronAPI?.resetConfig) {
        await window.electronAPI.resetConfig();
      }
      
      setConfig(defaultConfig);
    } catch (err) {
      console.error('Failed to reset configuration:', err);
      setError(err instanceof Error ? err.message : 'Failed to reset configuration');
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const value: ConfigContextType = {
    config,
    updateConfig,
    resetConfig,
    isLoading,
    error,
  };

  return (
    <ConfigContext.Provider value={value}>
      {children}
    </ConfigContext.Provider>
  );
};

export default ConfigContext;