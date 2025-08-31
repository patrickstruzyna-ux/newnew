import { app, BrowserWindow, ipcMain, Menu, shell, dialog } from 'electron';
import * as path from 'path';
import { DatabaseManager } from './database/DatabaseManager';
import { FileScanner } from './scanner/FileScanner';
import { ContentAnalyzer } from './analyzer/ContentAnalyzer';
import { SpeechRecognitionService } from './voice/SpeechRecognitionService';
import { NaturalLanguageProcessor } from './voice/NaturalLanguageProcessor';
import { ProjectMatcher } from './context/ProjectMatcher';
import { ConfigManager } from './config/ConfigManager';
import { VoiceDataPrivacyManager } from './privacy/VoiceDataPrivacyManager';
import { LocalVoiceProcessingService } from './privacy/LocalVoiceProcessingService';
import { MemoryManager } from './performance/MemoryManager';
import { BackgroundProcessingManager } from './performance/BackgroundProcessingManager';
import { ResourceOptimizer } from './performance/ResourceOptimizer';
import { IPCHandler } from './ipc/IPCHandler';

/**
 * Main Application Class
 * Orchestrates all application components and manages the main electron process
 */
class ProjectInventoryVoiceApp {
  private mainWindow: BrowserWindow | null = null;
  private db!: DatabaseManager;
  private scanner!: FileScanner;
  private analyzer!: ContentAnalyzer;
  private speechService!: SpeechRecognitionService;
  private nlpProcessor!: NaturalLanguageProcessor;
  private projectMatcher!: ProjectMatcher;
  private configManager!: ConfigManager;
  private privacyManager!: VoiceDataPrivacyManager;
  private localVoiceService!: LocalVoiceProcessingService;
  private memoryManager!: MemoryManager;
  private backgroundProcessor!: BackgroundProcessingManager;
  private resourceOptimizer!: ResourceOptimizer;
  private ipcHandler!: IPCHandler;

  constructor() {
    this.initializeComponents();
    this.setupEventHandlers();
  }

  /**
   * Initialize all application components
   */
  private async initializeComponents(): Promise<void> {
    try {
      console.log('Initializing basic components...');
      
      // TODO: Initialize components as they are fixed
      this.db = new DatabaseManager();
      await this.db.initialize();
      
      this.configManager = new ConfigManager();
      await this.configManager.initialize();
      
      this.scanner = new FileScanner(this.db);
      
      this.analyzer = new ContentAnalyzer();
      
      this.memoryManager = new MemoryManager();
      this.resourceOptimizer = new ResourceOptimizer();
      
      this.backgroundProcessor = new BackgroundProcessingManager();
      
      this.speechService = new SpeechRecognitionService();
      this.nlpProcessor = new NaturalLanguageProcessor();
      
      this.projectMatcher = new ProjectMatcher();
      
      this.privacyManager = new VoiceDataPrivacyManager(this.db);
      await this.privacyManager.initialize();
      
      this.localVoiceService = new LocalVoiceProcessingService(
        this.privacyManager,
        this.nlpProcessor,
        this.speechService
      );
      await this.localVoiceService.initialize();
      
      this.ipcHandler = new IPCHandler(
        this.db,
        this.scanner,
        this.analyzer,
        this.speechService,
        this.nlpProcessor,
        this.projectMatcher,
        this.configManager,
        this.privacyManager,
        this.localVoiceService
      );
      this.ipcHandler.registerHandlers();
      
      console.log('All application components initialized successfully');
    } catch (error) {
      console.error('Failed to initialize application components:', error);
      throw error;
    }
  }

  /**
   * Setup application event handlers
   */
  private setupEventHandlers(): void {
    // App event handlers
    app.whenReady().then(() => {
      this.createMainWindow();
      this.createApplicationMenu();
      
      // Start resource optimization (simplified call)
      // this.resourceOptimizer.startMonitoring();
    });

    app.on('window-all-closed', () => {
      if (process.platform !== 'darwin') {
        this.cleanup();
        app.quit();
      }
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        this.createMainWindow();
      }
    });

    app.on('before-quit', () => {
      this.cleanup();
    });

    // Component event handlers
    this.setupComponentEventHandlers();
  }

  /**
   * Create the main application window
   */
  private createMainWindow(): void {
    this.mainWindow = new BrowserWindow({
      width: 1400,
      height: 900,
      minWidth: 1000,
      minHeight: 700,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, 'preload.js'),
        webSecurity: true,
        allowRunningInsecureContent: false,
        experimentalFeatures: false
      },
      icon: this.getAppIcon(),
      show: false,
      titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
      vibrancy: process.platform === 'darwin' ? 'under-window' : undefined,
      backgroundMaterial: process.platform === 'win32' ? 'acrylic' : undefined
    });

    // Load the renderer
    if (process.env.NODE_ENV === 'development') {
      this.mainWindow.loadURL('http://localhost:3000');
      this.mainWindow.webContents.openDevTools();
    } else {
      this.mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
    }

    // Show window when ready
    this.mainWindow.once('ready-to-show', () => {
      this.mainWindow?.show();
      
      // Focus window
      if (process.platform === 'darwin') {
        app.dock.show();
      }
      this.mainWindow?.focus();
    });

    // Handle window closed
    this.mainWindow.on('closed', () => {
      this.mainWindow = null;
    });

    // Handle external links
    this.mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      shell.openExternal(url);
      return { action: 'deny' };
    });

    // Prevent navigation to external URLs
    this.mainWindow.webContents.on('will-navigate', (event, navigationUrl) => {
      const parsedUrl = new URL(navigationUrl);
      
      if (parsedUrl.origin !== 'http://localhost:3000' && 
          parsedUrl.origin !== 'file://') {
        event.preventDefault();
      }
    });
  }

  /**
   * Create application menu
   */
  private createApplicationMenu(): void {
    const template: Electron.MenuItemConstructorOptions[] = [
      {
        label: 'File',
        submenu: [
          {
            label: 'Scan Projects',
            accelerator: 'CmdOrCtrl+S',
            click: () => {
              this.mainWindow?.webContents.send('menu-scan-projects');
            }
          },
          {
            label: 'Open Project Folder',
            accelerator: 'CmdOrCtrl+O',
            click: async () => {
              const result = await dialog.showOpenDialog(this.mainWindow!, {
                properties: ['openDirectory'],
                title: 'Select Project Folder to Scan'
              });
              
              if (!result.canceled && result.filePaths.length > 0) {
                this.mainWindow?.webContents.send('menu-open-folder', result.filePaths[0]);
              }
            }
          },
          { type: 'separator' },
          {
            label: 'Preferences',
            accelerator: 'CmdOrCtrl+,',
            click: () => {
              this.mainWindow?.webContents.send('menu-open-preferences');
            }
          },
          { type: 'separator' },
          {
            label: 'Quit',
            accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Ctrl+Q',
            click: () => {
              app.quit();
            }
          }
        ]
      },
      {
        label: 'Voice',
        submenu: [
          {
            label: 'Start Listening',
            accelerator: 'CmdOrCtrl+Space',
            click: () => {
              this.mainWindow?.webContents.send('menu-start-voice');
            }
          },
          {
            label: 'Stop Listening',
            accelerator: 'Escape',
            click: () => {
              this.mainWindow?.webContents.send('menu-stop-voice');
            }
          },
          { type: 'separator' },
          {
            label: 'Voice Settings',
            click: () => {
              this.mainWindow?.webContents.send('menu-voice-settings');
            }
          },
          {
            label: 'Privacy Settings',
            click: () => {
              this.mainWindow?.webContents.send('menu-privacy-settings');
            }
          }
        ]
      },
      {
        label: 'View',
        submenu: [
          {
            label: 'Dashboard',
            accelerator: 'CmdOrCtrl+1',
            click: () => {
              this.mainWindow?.webContents.send('menu-navigate', 'dashboard');
            }
          },
          {
            label: 'Projects',
            accelerator: 'CmdOrCtrl+2',
            click: () => {
              this.mainWindow?.webContents.send('menu-navigate', 'projects');
            }
          },
          {
            label: 'Analytics',
            accelerator: 'CmdOrCtrl+3',
            click: () => {
              this.mainWindow?.webContents.send('menu-navigate', 'analytics');
            }
          },
          { type: 'separator' },
          {
            label: 'Reload',
            accelerator: 'CmdOrCtrl+R',
            click: () => {
              this.mainWindow?.webContents.reload();
            }
          },
          {
            label: 'Force Reload',
            accelerator: 'CmdOrCtrl+Shift+R',
            click: () => {
              this.mainWindow?.webContents.reloadIgnoringCache();
            }
          },
          {
            label: 'Toggle Developer Tools',
            accelerator: 'F12',
            click: () => {
              this.mainWindow?.webContents.toggleDevTools();
            }
          },
          { type: 'separator' },
          {
            label: 'Actual Size',
            accelerator: 'CmdOrCtrl+0',
            click: () => {
              this.mainWindow?.webContents.setZoomLevel(0);
            }
          },
          {
            label: 'Zoom In',
            accelerator: 'CmdOrCtrl+Plus',
            click: () => {
              const currentZoom = this.mainWindow?.webContents.getZoomLevel() || 0;
              this.mainWindow?.webContents.setZoomLevel(currentZoom + 0.5);
            }
          },
          {
            label: 'Zoom Out',
            accelerator: 'CmdOrCtrl+-',
            click: () => {
              const currentZoom = this.mainWindow?.webContents.getZoomLevel() || 0;
              this.mainWindow?.webContents.setZoomLevel(currentZoom - 0.5);
            }
          }
        ]
      },
      {
        label: 'Tools',
        submenu: [
          {
            label: 'Performance Monitor',
            click: () => {
              this.mainWindow?.webContents.send('menu-performance-monitor');
            }
          },
          {
            label: 'Memory Optimization',
            click: async () => {
              const result = await this.memoryManager.optimizeMemory();
              this.mainWindow?.webContents.send('menu-memory-optimized', result);
            }
          },
          { type: 'separator' },
          {
            label: 'Export Data',
            click: () => {
              this.mainWindow?.webContents.send('menu-export-data');
            }
          },
          {
            label: 'Import Data',
            click: () => {
              this.mainWindow?.webContents.send('menu-import-data');
            }
          }
        ]
      },
      {
        label: 'Help',
        submenu: [
          {
            label: 'Voice Commands Reference',
            click: () => {
              this.mainWindow?.webContents.send('menu-voice-commands');
            }
          },
          {
            label: 'Keyboard Shortcuts',
            click: () => {
              this.mainWindow?.webContents.send('menu-shortcuts');
            }
          },
          { type: 'separator' },
          {
            label: 'Documentation',
            click: () => {
              shell.openExternal('https://github.com/project-inventory/voice-app/docs');
            }
          },
          {
            label: 'Report Issue',
            click: () => {
              shell.openExternal('https://github.com/project-inventory/voice-app/issues');
            }
          },
          { type: 'separator' },
          {
            label: 'About',
            click: () => {
              this.mainWindow?.webContents.send('menu-about');
            }
          }
        ]
      }
    ];

    // macOS specific menu adjustments
    if (process.platform === 'darwin') {
      template.unshift({
        label: app.getName(),
        submenu: [
          {
            label: 'About ' + app.getName(),
            role: 'about'
          },
          { type: 'separator' },
          {
            label: 'Services',
            role: 'services',
            submenu: []
          },
          { type: 'separator' },
          {
            label: 'Hide ' + app.getName(),
            accelerator: 'Command+H',
            role: 'hide'
          },
          {
            label: 'Hide Others',
            accelerator: 'Command+Shift+H',
            role: 'hideOthers'
          },
          {
            label: 'Show All',
            role: 'unhide'
          },
          { type: 'separator' },
          {
            label: 'Quit',
            accelerator: 'Command+Q',
            click: () => {
              app.quit();
            }
          }
        ]
      });

      // Window menu
      template.push({
        label: 'Window',
        submenu: [
          {
            label: 'Minimize',
            accelerator: 'CmdOrCtrl+M',
            role: 'minimize'
          },
          {
            label: 'Close',
            accelerator: 'CmdOrCtrl+W',
            role: 'close'
          }
        ]
      });
    }

    const menu = Menu.buildFromTemplate(template);
    Menu.setApplicationMenu(menu);
  }

  /**
   * Setup component event handlers
   */
  private setupComponentEventHandlers(): void {
    // TODO: Uncomment event handlers as components are enabled
    
    // Scanner events
    this.scanner.on('project-discovered', (project: any) => {
      this.mainWindow?.webContents.send('project-discovered', project);
    });

    this.scanner.on('scan-progress', (progress: any) => {
      this.mainWindow?.webContents.send('scan-progress', progress);
    });

    this.scanner.on('scan-completed', (results: any) => {
      this.mainWindow?.webContents.send('scan-completed', results);
    });

    // Voice events
    this.speechService.on('transcript', (transcript: any) => {
      this.mainWindow?.webContents.send('voice-transcript', transcript);
    });

    this.speechService.on('command-result', (result: any) => {
      this.mainWindow?.webContents.send('voice-command-result', result);
    });

    // Performance events
    this.memoryManager.on('memory-warning', (warning: any) => {
      this.mainWindow?.webContents.send('memory-warning', warning);
    });

    this.resourceOptimizer.on('optimization-completed', (result: any) => {
      this.mainWindow?.webContents.send('optimization-completed', result);
    });
    
    // Privacy events
    this.privacyManager.on('consent-granted', (data: any) => {
      this.mainWindow?.webContents.send('privacy-consent-granted', data);
    });

    this.privacyManager.on('consent-revoked', (data: any) => {
      this.mainWindow?.webContents.send('privacy-consent-revoked', data);
    });
  }

  /**
   * Get application icon path
   */
  private getAppIcon(): string {
    const iconName = process.platform === 'win32' ? 'icon.ico' : 
                    process.platform === 'darwin' ? 'icon.icns' : 'icon.png';
    return path.join(__dirname, '../../assets/icons', iconName);
  }

  /**
   * Cleanup resources before app quit
   */
  private async cleanup(): Promise<void> {
    console.log('Cleaning up application resources...');
    
    try {
      // Stop resource monitoring
      // if (this.resourceOptimizer) {
      //   this.resourceOptimizer.stopMonitoring();
      // }

      // Stop background processing
      if (this.backgroundProcessor) {
        await this.backgroundProcessor.stop();
      }

      // Stop file watching
      if (this.scanner) {
        // this.scanner.stopWatching();
      }

      // Voice processing cleanup can be added when needed
      // if (this.speechService) {
      //   await this.speechService.stopListening();
      // }

      // Close database connection
      if (this.db) {
        await this.db.close();
      }

      console.log('Application cleanup completed');
    } catch (error) {
      console.error('Error during cleanup:', error);
    }
  }
}

// Create and start the application
const appInstance = new ProjectInventoryVoiceApp();

// Handle unhandled exceptions
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  app.quit();
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Export app instance for testing
export default appInstance;