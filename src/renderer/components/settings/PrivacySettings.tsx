import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { Switch } from '../ui/Switch';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Label } from '../ui/Label';
import { Alert, AlertDescription } from '../ui/Alert';
import { Badge } from '../ui/Badge';
import { 
  Shield, 
  Lock, 
  Database, 
  Download, 
  Trash2, 
  Clock, 
  CheckCircle, 
  AlertTriangle,
  Server,
  Monitor
} from 'lucide-react';

/**
 * Privacy Settings Interface
 */
interface VoicePrivacySettings {
  dataRetentionDays: number;
  localProcessingOnly: boolean;
  enableCloudProcessing: boolean;
  enableRecordingStorage: boolean;
  enableTranscriptStorage: boolean;
  enableAnalyticsStorage: boolean;
  autoDeleteOldRecordings: boolean;
  encryptStoredData: boolean;
  requireExplicitConsent: boolean;
  allowDataExport: boolean;
  allowDataDeletion: boolean;
  consentVersion: string;
}

/**
 * Consent Status Interface
 */
interface ConsentStatus {
  recording: boolean;
  transcription: boolean;
  analytics: boolean;
  cloudProcessing: boolean;
  lastUpdated: string;
}

/**
 * Compliance Status Interface
 */
interface ComplianceStatus {
  gdprCompliant: boolean;
  ccpaCompliant: boolean;
  dataRetentionCompliant: boolean;
  consentValid: boolean;
  issues: string[];
}

/**
 * Privacy Settings Component
 * Provides comprehensive privacy controls for voice data processing
 */
export const PrivacySettings: React.FC = () => {
  const [settings, setSettings] = useState<VoicePrivacySettings>({
    dataRetentionDays: 30,
    localProcessingOnly: true,
    enableCloudProcessing: false,
    enableRecordingStorage: false,
    enableTranscriptStorage: true,
    enableAnalyticsStorage: false,
    autoDeleteOldRecordings: true,
    encryptStoredData: true,
    requireExplicitConsent: true,
    allowDataExport: true,
    allowDataDeletion: true,
    consentVersion: '1.0.0'
  });

  const [consentStatus, setConsentStatus] = useState<ConsentStatus>({
    recording: false,
    transcription: false,
    analytics: false,
    cloudProcessing: false,
    lastUpdated: new Date().toISOString()
  });

  const [complianceStatus, setComplianceStatus] = useState<ComplianceStatus>({
    gdprCompliant: true,
    ccpaCompliant: true,
    dataRetentionCompliant: true,
    consentValid: true,
    issues: []
  });

  const [loading, setLoading] = useState(false);
  const [dataStats, setDataStats] = useState({
    storedRecordings: 0,
    storedTranscripts: 0,
    totalSize: 0,
    oldestRecord: null as string | null
  });

  const [showConsentDialog, setShowConsentDialog] = useState(false);
  const [pendingConsentScope, setPendingConsentScope] = useState<string | null>(null);

  /**
   * Load privacy settings and status on component mount
   */
  useEffect(() => {
    loadPrivacyData();
  }, []);

  /**
   * Load all privacy-related data
   */
  const loadPrivacyData = async () => {
    try {
      setLoading(true);
      
      // Load privacy settings
      const privacySettings = await window.electronAPI.getPrivacySettings();
      if (privacySettings) {
        setSettings(privacySettings);
      }

      // Load consent status
      const consent = await window.electronAPI.getConsentStatus();
      if (consent) {
        setConsentStatus(consent);
      }

      // Load compliance status
      const compliance = await window.electronAPI.getComplianceStatus();
      if (compliance) {
        setComplianceStatus(compliance);
      }

      // Load data statistics
      const stats = await window.electronAPI.getVoiceDataStats();
      if (stats) {
        setDataStats(stats);
      }

    } catch (error) {
      console.error('Error loading privacy data:', error);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Update privacy settings
   */
  const updateSettings = async (newSettings: Partial<VoicePrivacySettings>) => {
    try {
      setLoading(true);
      const updatedSettings = { ...settings, ...newSettings };
      
      await window.electronAPI.updatePrivacySettings(updatedSettings);
      setSettings(updatedSettings);
      
      // Reload compliance status after settings change
      const compliance = await window.electronAPI.getComplianceStatus();
      if (compliance) {
        setComplianceStatus(compliance);
      }

    } catch (error) {
      console.error('Error updating privacy settings:', error);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Request consent for specific scope
   */
  const requestConsent = async (scope: string) => {
    try {
      setPendingConsentScope(scope);
      setShowConsentDialog(true);
    } catch (error) {
      console.error('Error requesting consent:', error);
    }
  };

  /**
   * Grant consent
   */
  const grantConsent = async () => {
    if (!pendingConsentScope) return;

    try {
      await window.electronAPI.grantConsent(pendingConsentScope);
      
      // Update consent status
      setConsentStatus(prev => ({
        ...prev,
        [pendingConsentScope]: true,
        lastUpdated: new Date().toISOString()
      }));

      setShowConsentDialog(false);
      setPendingConsentScope(null);
    } catch (error) {
      console.error('Error granting consent:', error);
    }
  };

  /**
   * Revoke consent
   */
  const revokeConsent = async (scope: string) => {
    try {
      await window.electronAPI.revokeConsent(scope);
      
      setConsentStatus(prev => ({
        ...prev,
        [scope]: false,
        lastUpdated: new Date().toISOString()
      }));
    } catch (error) {
      console.error('Error revoking consent:', error);
    }
  };

  /**
   * Export user data
   */
  const exportData = async () => {
    try {
      setLoading(true);
      await window.electronAPI.exportUserData();
    } catch (error) {
      console.error('Error exporting data:', error);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Delete all user data
   */
  const deleteAllData = async () => {
    const confirmed = window.confirm(
      'Are you sure you want to delete all your voice data? This action cannot be undone.'
    );
    
    if (!confirmed) return;

    try {
      setLoading(true);
      await window.electronAPI.deleteUserData();
      await loadPrivacyData(); // Reload data after deletion
    } catch (error) {
      console.error('Error deleting data:', error);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Perform data cleanup
   */
  const performCleanup = async () => {
    try {
      setLoading(true);
      await window.electronAPI.performDataCleanup();
      await loadPrivacyData(); // Reload data after cleanup
    } catch (error) {
      console.error('Error performing cleanup:', error);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Get compliance status color
   */
  const getComplianceColor = (compliant: boolean) => {
    return compliant ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800';
  };

  /**
   * Format file size
   */
  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Shield className="h-6 w-6 text-blue-600" />
        <h1 className="text-2xl font-bold text-gray-900">Voice Data Privacy</h1>
      </div>

      {/* Compliance Status */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle className="h-5 w-5" />
            Privacy Compliance Status
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
            <div className="text-center">
              <Badge className={getComplianceColor(complianceStatus.gdprCompliant)}>
                GDPR
              </Badge>
              <p className="text-sm text-gray-600 mt-1">
                {complianceStatus.gdprCompliant ? 'Compliant' : 'Non-compliant'}
              </p>
            </div>
            <div className="text-center">
              <Badge className={getComplianceColor(complianceStatus.ccpaCompliant)}>
                CCPA
              </Badge>
              <p className="text-sm text-gray-600 mt-1">
                {complianceStatus.ccpaCompliant ? 'Compliant' : 'Non-compliant'}
              </p>
            </div>
            <div className="text-center">
              <Badge className={getComplianceColor(complianceStatus.dataRetentionCompliant)}>
                Retention
              </Badge>
              <p className="text-sm text-gray-600 mt-1">
                {complianceStatus.dataRetentionCompliant ? 'Compliant' : 'Non-compliant'}
              </p>
            </div>
            <div className="text-center">
              <Badge className={getComplianceColor(complianceStatus.consentValid)}>
                Consent
              </Badge>
              <p className="text-sm text-gray-600 mt-1">
                {complianceStatus.consentValid ? 'Valid' : 'Invalid'}
              </p>
            </div>
          </div>

          {complianceStatus.issues.length > 0 && (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                <strong>Compliance Issues:</strong>
                <ul className="list-disc list-inside mt-2">
                  {complianceStatus.issues.map((issue, index) => (
                    <li key={index} className="text-sm">{issue}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Processing Location Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Server className="h-5 w-5" />
            Processing Location
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Monitor className="h-5 w-5 text-gray-500" />
              <div>
                <Label className="font-medium">Local Processing Only</Label>
                <p className="text-sm text-gray-600">Process all voice data locally on your device</p>
              </div>
            </div>
            <Switch
              checked={settings.localProcessingOnly}
              onCheckedChange={(checked) => updateSettings({ 
                localProcessingOnly: checked,
                enableCloudProcessing: !checked
              })}
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Server className="h-5 w-5 text-gray-500" />
              <div>
                <Label className="font-medium">Enable Cloud Processing</Label>
                <p className="text-sm text-gray-600">Allow cloud-based processing for better accuracy</p>
              </div>
            </div>
            <Switch
              checked={settings.enableCloudProcessing}
              onCheckedChange={(checked) => {
                if (checked && !consentStatus.cloudProcessing) {
                  requestConsent('cloudProcessing');
                } else {
                  updateSettings({ 
                    enableCloudProcessing: checked,
                    localProcessingOnly: !checked
                  });
                }
              }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Data Storage Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            Data Storage Settings
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div>
                <Label className="font-medium">Store Voice Recordings</Label>
                <p className="text-sm text-gray-600">Save raw audio recordings</p>
              </div>
            </div>
            <Switch
              checked={settings.enableRecordingStorage}
              onCheckedChange={(checked) => {
                if (checked && !consentStatus.recording) {
                  requestConsent('recording');
                } else {
                  updateSettings({ enableRecordingStorage: checked });
                }
              }}
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div>
                <Label className="font-medium">Store Transcripts</Label>
                <p className="text-sm text-gray-600">Save voice command transcripts</p>
              </div>
            </div>
            <Switch
              checked={settings.enableTranscriptStorage}
              onCheckedChange={(checked) => {
                if (checked && !consentStatus.transcription) {
                  requestConsent('transcription');
                } else {
                  updateSettings({ enableTranscriptStorage: checked });
                }
              }}
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div>
                <Label className="font-medium">Store Analytics Data</Label>
                <p className="text-sm text-gray-600">Save usage analytics and patterns</p>
              </div>
            </div>
            <Switch
              checked={settings.enableAnalyticsStorage}
              onCheckedChange={(checked) => {
                if (checked && !consentStatus.analytics) {
                  requestConsent('analytics');
                } else {
                  updateSettings({ enableAnalyticsStorage: checked });
                }
              }}
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Lock className="h-5 w-5 text-gray-500" />
              <div>
                <Label className="font-medium">Encrypt Stored Data</Label>
                <p className="text-sm text-gray-600">Encrypt all stored voice data</p>
              </div>
            </div>
            <Switch
              checked={settings.encryptStoredData}
              onCheckedChange={(checked) => updateSettings({ encryptStoredData: checked })}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="retention-days">Data Retention (Days)</Label>
              <Input
                id="retention-days"
                type="number"
                min="1"
                max="365"
                value={settings.dataRetentionDays}
                onChange={(e) => updateSettings({ 
                  dataRetentionDays: parseInt(e.target.value) || 30 
                })}
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Clock className="h-5 w-5 text-gray-500" />
              <div>
                <Label className="font-medium">Auto-Delete Old Data</Label>
                <p className="text-sm text-gray-600">Automatically delete data after retention period</p>
              </div>
            </div>
            <Switch
              checked={settings.autoDeleteOldRecordings}
              onCheckedChange={(checked) => updateSettings({ autoDeleteOldRecordings: checked })}
            />
          </div>
        </CardContent>
      </Card>

      {/* Data Statistics */}
      <Card>
        <CardHeader>
          <CardTitle>Stored Data Overview</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center p-4 bg-gray-50 rounded-lg">
              <div className="text-2xl font-bold text-blue-600">{dataStats.storedRecordings}</div>
              <div className="text-sm text-gray-600">Recordings</div>
            </div>
            <div className="text-center p-4 bg-gray-50 rounded-lg">
              <div className="text-2xl font-bold text-green-600">{dataStats.storedTranscripts}</div>
              <div className="text-sm text-gray-600">Transcripts</div>
            </div>
            <div className="text-center p-4 bg-gray-50 rounded-lg">
              <div className="text-2xl font-bold text-purple-600">{formatFileSize(dataStats.totalSize)}</div>
              <div className="text-sm text-gray-600">Total Size</div>
            </div>
            <div className="text-center p-4 bg-gray-50 rounded-lg">
              <div className="text-2xl font-bold text-orange-600">
                {dataStats.oldestRecord ? 
                  Math.floor((Date.now() - new Date(dataStats.oldestRecord).getTime()) / (1000 * 60 * 60 * 24)) : 0
                }
              </div>
              <div className="text-sm text-gray-600">Days Old</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Data Management Actions */}
      <Card>
        <CardHeader>
          <CardTitle>Data Management</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            <Button
              onClick={exportData}
              disabled={loading || !settings.allowDataExport}
              className="flex items-center gap-2"
            >
              <Download className="h-4 w-4" />
              Export My Data
            </Button>
            
            <Button
              onClick={performCleanup}
              disabled={loading}
              variant="outline"
              className="flex items-center gap-2"
            >
              <Clock className="h-4 w-4" />
              Clean Old Data
            </Button>
            
            <Button
              onClick={deleteAllData}
              disabled={loading || !settings.allowDataDeletion}
              variant="destructive"
              className="flex items-center gap-2"
            >
              <Trash2 className="h-4 w-4" />
              Delete All Data
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Consent Dialog */}
      {showConsentDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold mb-4">Consent Required</h3>
            <p className="text-gray-600 mb-6">
              This feature requires your consent to process voice data. 
              Your data will be handled according to our privacy policy.
            </p>
            <div className="flex gap-3 justify-end">
              <Button
                variant="outline"
                onClick={() => {
                  setShowConsentDialog(false);
                  setPendingConsentScope(null);
                }}
              >
                Deny
              </Button>
              <Button onClick={grantConsent}>
                Grant Consent
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};