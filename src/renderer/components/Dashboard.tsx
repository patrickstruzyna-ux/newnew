import React, { useState, useEffect } from 'react';

interface DashboardProps {
  projects: any[];
  config: any;
}

export const Dashboard: React.FC = () => {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Project Dashboard</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-lg shadow">
          <h3 className="text-lg font-medium text-gray-900 mb-2">Total Projects</h3>
          <p className="text-3xl font-bold text-blue-600">0</p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow">
          <h3 className="text-lg font-medium text-gray-900 mb-2">Recent Activity</h3>
          <p className="text-sm text-gray-600">No recent activity</p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow">
          <h3 className="text-lg font-medium text-gray-900 mb-2">Voice Commands</h3>
          <p className="text-sm text-gray-600">Ready for voice input</p>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
