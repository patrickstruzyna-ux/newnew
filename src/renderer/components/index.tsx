import React from 'react';

export const ProjectList: React.FC = () => {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Projects</h1>
      <div className="bg-white shadow rounded-lg">
        <div className="px-4 py-5 sm:p-6">
          <p className="text-gray-500 text-center">No projects found. Start by scanning a directory.</p>
        </div>
      </div>
    </div>
  );
};

export const VoiceInteraction: React.FC = () => {
  return (
    <div className="bg-white border-b border-gray-200 px-6 py-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-3 h-3 bg-gray-400 rounded-full"></div>
          <span className="text-sm text-gray-600">Voice: Ready</span>
        </div>
        <button className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700">
          Start Listening
        </button>
      </div>
    </div>
  );
};

export const Settings: React.FC = () => {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Settings</h1>
      <div className="bg-white shadow rounded-lg p-6">
        <p className="text-gray-500">Settings panel coming soon...</p>
      </div>
    </div>
  );
};

export const Analytics: React.FC = () => {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Analytics</h1>
      <div className="bg-white shadow rounded-lg p-6">
        <p className="text-gray-500">Analytics dashboard coming soon...</p>
      </div>
    </div>
  );
};

export const Navigation: React.FC<{ currentRoute: string; onRouteChange: (route: string) => void }> = ({ 
  currentRoute, 
  onRouteChange 
}) => {
  const routes = [
    { id: 'dashboard', name: 'Dashboard', icon: '📊' },
    { id: 'projects', name: 'Projects', icon: '📁' },
    { id: 'analytics', name: 'Analytics', icon: '📈' },
    { id: 'settings', name: 'Settings', icon: '⚙️' }
  ];

  return (
    <nav className="w-64 bg-gray-900 text-white flex flex-col">
      <div className="p-4">
        <h2 className="text-lg font-semibold">Project Inventory</h2>
      </div>
      <div className="flex-1">
        {routes.map((route) => (
          <button
            key={route.id}
            onClick={() => onRouteChange(route.id)}
            className={`w-full text-left px-4 py-3 hover:bg-gray-800 flex items-center space-x-3 ${
              currentRoute === route.id ? 'bg-gray-800 border-r-2 border-blue-500' : ''
            }`}
          >
            <span>{route.icon}</span>
            <span>{route.name}</span>
          </button>
        ))}
      </div>
    </nav>
  );
};