import { EventEmitter } from 'events';
import { Subject, BehaviorSubject, Observable, fromEvent } from 'rxjs';
import { filter, map, debounceTime, distinctUntilChanged } from 'rxjs/operators';

export interface AppEvent {
  type: string;
  payload: any;
  timestamp: number;
  source: string;
  id: string;
  metadata?: Record<string, any>;
}

export interface StateChange<T = any> {
  path: string;
  previousValue: T;
  currentValue: T;
  timestamp: number;
  source: string;
}

export interface EventSubscription {
  id: string;
  eventType: string;
  callback: (event: AppEvent) => void;
  options: SubscriptionOptions;
  isActive: boolean;
  source: string;
}

export interface SubscriptionOptions {
  once?: boolean;
  debounce?: number;
  filter?: (event: AppEvent) => boolean;
  priority?: number;
  context?: string;
}

export interface AppState {
  // Application status
  status: 'starting' | 'ready' | 'busy' | 'error' | 'stopping' | 'stopped';
  
  // Projects state
  projects: {
    items: any[];
    selectedId?: string;
    loading: boolean;
    lastScan?: Date;
    scanProgress?: number;
  };
  
  // Voice state
  voice: {
    isListening: boolean;
    currentTranscript?: string;
    lastCommand?: any;
    history: any[];
    settings: any;
  };
  
  // UI state
  ui: {
    activeView: string;
    sidebarOpen: boolean;
    theme: 'light' | 'dark';
    notifications: any[];
    modals: string[];
  };
  
  // Operations state
  operations: {
    active: any[];
    history: any[];
    errors: any[];
  };
  
  // Configuration state
  config: {
    scanDirectories: any[];
    voiceSettings: any;
    exclusionPatterns: any[];
    general: any;
  };
}

export class EventSystem extends EventEmitter {
  private eventStream: Subject<AppEvent> = new Subject();
  private stateSubject: BehaviorSubject<AppState>;
  private subscriptions: Map<string, EventSubscription> = new Map();
  private eventHistory: AppEvent[] = [];
  private stateHistory: StateChange[] = [];
  private maxHistorySize = 1000;
  private nextSubscriptionId = 1;

  constructor(initialState?: Partial<AppState>) {
    super();
    
    const defaultState: AppState = {
      status: 'starting',
      projects: {
        items: [],
        loading: false
      },
      voice: {
        isListening: false,
        history: [],
        settings: {}
      },
      ui: {
        activeView: 'dashboard',
        sidebarOpen: true,
        theme: 'light',
        notifications: [],
        modals: []
      },
      operations: {
        active: [],
        history: [],
        errors: []
      },
      config: {
        scanDirectories: [],
        voiceSettings: {},
        exclusionPatterns: [],
        general: {}
      }
    };

    this.stateSubject = new BehaviorSubject({
      ...defaultState,
      ...initialState
    });

    this.setupInternalListeners();
  }

  /**
   * Emit an event through the system
   */
  emit(type: string, payload?: any, source = 'unknown', metadata?: Record<string, any>): void {
    const event: AppEvent = {
      type,
      payload,
      timestamp: Date.now(),
      source,
      id: this.generateEventId(),
      metadata
    };

    // Add to history
    this.addToHistory(event);

    // Emit through EventEmitter for backward compatibility
    super.emit(type, event);

    // Emit through RxJS stream
    this.eventStream.next(event);

    // Handle subscriptions
    this.processSubscriptions(event);

    // Log event
    this.logEvent(event);
  }

  /**
   * Subscribe to specific event type
   */
  subscribe(
    eventType: string, 
    callback: (event: AppEvent) => void, 
    options: SubscriptionOptions = {},
    source = 'unknown'
  ): string {
    const subscriptionId = `sub_${this.nextSubscriptionId++}`;
    
    const subscription: EventSubscription = {
      id: subscriptionId,
      eventType,
      callback,
      options,
      isActive: true,
      source
    };

    this.subscriptions.set(subscriptionId, subscription);

    // If it's a once subscription, automatically unsubscribe after first call
    if (options.once) {
      const originalCallback = callback;
      subscription.callback = (event: AppEvent) => {
        originalCallback(event);
        this.unsubscribe(subscriptionId);
      };
    }

    return subscriptionId;
  }

  /**
   * Unsubscribe from event
   */
  unsubscribe(subscriptionId: string): boolean {
    return this.subscriptions.delete(subscriptionId);
  }

  /**
   * Get RxJS observable for event type
   */
  getEventStream(eventType?: string): Observable<AppEvent> {
    let stream = this.eventStream.asObservable();
    
    if (eventType) {
      stream = stream.pipe(
        filter(event => event.type === eventType)
      );
    }
    
    return stream;
  }

  /**
   * Get current application state
   */
  getState(): AppState {
    return this.stateSubject.value;
  }

  /**
   * Get state observable
   */
  getStateStream(): Observable<AppState> {
    return this.stateSubject.asObservable();
  }

  /**
   * Get specific state slice
   */
  getStateSlice<T>(path: string): T {
    return this.getNestedValue(this.stateSubject.value, path);
  }

  /**
   * Get observable for specific state slice
   */
  getStateSliceStream<T>(path: string): Observable<T> {
    return this.stateSubject.pipe(
      map(state => this.getNestedValue(state, path)),
      distinctUntilChanged()
    );
  }

  /**
   * Update state
   */
  updateState(path: string, value: any, source = 'unknown'): void {
    const currentState = this.stateSubject.value;
    const previousValue = this.getNestedValue(currentState, path);
    
    const newState = this.setNestedValue({ ...currentState }, path, value);
    
    // Record state change
    const change: StateChange = {
      path,
      previousValue,
      currentValue: value,
      timestamp: Date.now(),
      source
    };
    
    this.addToStateHistory(change);
    
    // Update state
    this.stateSubject.next(newState);
    
    // Emit state change event
    this.emit('state:changed', change, source);
    this.emit(`state:changed:${path}`, change, source);
  }

  /**
   * Batch state updates
   */
  batchUpdateState(updates: Array<{path: string, value: any}>, source = 'unknown'): void {
    const currentState = this.stateSubject.value;
    let newState = { ...currentState };
    const changes: StateChange[] = [];

    for (const update of updates) {
      const previousValue = this.getNestedValue(newState, update.path);
      newState = this.setNestedValue(newState, update.path, update.value);
      
      const change: StateChange = {
        path: update.path,
        previousValue,
        currentValue: update.value,
        timestamp: Date.now(),
        source
      };
      
      changes.push(change);
      this.addToStateHistory(change);
    }

    // Update state once
    this.stateSubject.next(newState);
    
    // Emit batch change event
    this.emit('state:batchChanged', changes, source);
  }

  /**
   * Reset state to initial values
   */
  resetState(path?: string): void {
    if (path) {
      // Reset specific path
      const defaultValue = this.getDefaultValueForPath(path);
      this.updateState(path, defaultValue, 'system');
    } else {
      // Reset entire state
      const initialState = this.createInitialState();
      this.stateSubject.next(initialState);
      this.emit('state:reset', {}, 'system');
    }
  }

  /**
   * Get event history
   */
  getEventHistory(eventType?: string, limit = 100): AppEvent[] {
    let history = this.eventHistory;
    
    if (eventType) {
      history = history.filter(event => event.type === eventType);
    }
    
    return history.slice(-limit);
  }

  /**
   * Get state change history
   */
  getStateHistory(path?: string, limit = 100): StateChange[] {
    let history = this.stateHistory;
    
    if (path) {
      history = history.filter(change => change.path === path);
    }
    
    return history.slice(-limit);
  }

  /**
   * Get active subscriptions
   */
  getActiveSubscriptions(): EventSubscription[] {
    return Array.from(this.subscriptions.values()).filter(sub => sub.isActive);
  }

  /**
   * Pause/resume subscription
   */
  toggleSubscription(subscriptionId: string): boolean {
    const subscription = this.subscriptions.get(subscriptionId);
    if (subscription) {
      subscription.isActive = !subscription.isActive;
      return true;
    }
    return false;
  }

  /**
   * Clear event history
   */
  clearEventHistory(): void {
    this.eventHistory.length = 0;
  }

  /**
   * Clear state history
   */
  clearStateHistory(): void {
    this.stateHistory.length = 0;
  }

  /**
   * Get system statistics
   */
  getStatistics(): {
    totalEvents: number;
    totalStateChanges: number;
    activeSubscriptions: number;
    eventTypes: Record<string, number>;
    mostActiveSource: string;
  } {
    const eventTypes: Record<string, number> = {};
    const sources: Record<string, number> = {};

    for (const event of this.eventHistory) {
      eventTypes[event.type] = (eventTypes[event.type] || 0) + 1;
      sources[event.source] = (sources[event.source] || 0) + 1;
    }

    const mostActiveSource = Object.entries(sources)
      .sort(([,a], [,b]) => b - a)[0]?.[0] || 'none';

    return {
      totalEvents: this.eventHistory.length,
      totalStateChanges: this.stateHistory.length,
      activeSubscriptions: this.getActiveSubscriptions().length,
      eventTypes,
      mostActiveSource
    };
  }

  // Private helper methods
  private setupInternalListeners(): void {
    // Setup automatic state change logging
    this.stateSubject.subscribe(state => {
      this.emit('state:updated', state, 'system');
    });
  }

  private processSubscriptions(event: AppEvent): void {
    for (const subscription of this.subscriptions.values()) {
      if (!subscription.isActive || subscription.eventType !== event.type) {
        continue;
      }

      // Apply filter if provided
      if (subscription.options.filter && !subscription.options.filter(event)) {
        continue;
      }

      try {
        // Apply debounce if specified
        if (subscription.options.debounce) {
          // In a real implementation, you'd use a debounce mechanism
          // For now, we'll call directly
          subscription.callback(event);
        } else {
          subscription.callback(event);
        }
      } catch (error) {
        console.error(`Error in event subscription ${subscription.id}:`, error);
        this.emit('subscription:error', { subscription, error, event }, 'system');
      }
    }
  }

  private addToHistory(event: AppEvent): void {
    this.eventHistory.push(event);
    
    if (this.eventHistory.length > this.maxHistorySize) {
      this.eventHistory.shift();
    }
  }

  private addToStateHistory(change: StateChange): void {
    this.stateHistory.push(change);
    
    if (this.stateHistory.length > this.maxHistorySize) {
      this.stateHistory.shift();
    }
  }

  private logEvent(event: AppEvent): void {
    // In development, log events
    if (process.env.NODE_ENV === 'development') {
      console.log(`[EVENT] ${event.type}:`, event.payload);
    }
  }

  private generateEventId(): string {
    return `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private setNestedValue(obj: any, path: string, value: any): any {
    const keys = path.split('.');
    const lastKey = keys.pop()!;
    const target = keys.reduce((current, key) => {
      if (current[key] === undefined) {
        current[key] = {};
      }
      return current[key];
    }, obj);
    
    target[lastKey] = value;
    return obj;
  }

  private getDefaultValueForPath(path: string): any {
    // Return appropriate default value based on path
    const pathDefaults: Record<string, any> = {
      'status': 'ready',
      'projects.items': [],
      'projects.loading': false,
      'voice.isListening': false,
      'voice.history': [],
      'ui.sidebarOpen': true,
      'ui.theme': 'light',
      'ui.notifications': [],
      'ui.modals': [],
      'operations.active': [],
      'operations.history': [],
      'operations.errors': []
    };

    return pathDefaults[path] || null;
  }

  private createInitialState(): AppState {
    return {
      status: 'ready',
      projects: {
        items: [],
        loading: false
      },
      voice: {
        isListening: false,
        history: [],
        settings: {}
      },
      ui: {
        activeView: 'dashboard',
        sidebarOpen: true,
        theme: 'light',
        notifications: [],
        modals: []
      },
      operations: {
        active: [],
        history: [],
        errors: []
      },
      config: {
        scanDirectories: [],
        voiceSettings: {},
        exclusionPatterns: [],
        general: {}
      }
    };
  }

  /**
   * Cleanup and destroy
   */
  destroy(): void {
    this.subscriptions.clear();
    this.eventHistory.length = 0;
    this.stateHistory.length = 0;
    this.eventStream.complete();
    this.stateSubject.complete();
    this.removeAllListeners();
  }
}

// Singleton instance for global use
export const eventSystem = new EventSystem();

// Helper function to get typed event stream
export function getTypedEventStream<T>(eventType: string): Observable<T> {
  return eventSystem.getEventStream(eventType).pipe(
    map(event => event.payload as T)
  );
}

// Helper function to get typed state slice
export function getTypedStateSlice<T>(path: string): Observable<T> {
  return eventSystem.getStateSliceStream<T>(path);
}

// Event type constants
export const EventTypes = {
  // Application events
  APP_STARTED: 'app:started',
  APP_READY: 'app:ready',
  APP_ERROR: 'app:error',
  APP_STOPPING: 'app:stopping',
  APP_STOPPED: 'app:stopped',
  
  // Project events
  PROJECT_FOUND: 'project:found',
  PROJECT_UPDATED: 'project:updated',
  PROJECT_SELECTED: 'project:selected',
  PROJECTS_SCAN_STARTED: 'projects:scanStarted',
  PROJECTS_SCAN_PROGRESS: 'projects:scanProgress',
  PROJECTS_SCAN_COMPLETED: 'projects:scanCompleted',
  
  // Voice events
  VOICE_LISTENING_STARTED: 'voice:listeningStarted',
  VOICE_LISTENING_STOPPED: 'voice:listeningStopped',
  VOICE_COMMAND_PROCESSED: 'voice:commandProcessed',
  VOICE_COMMAND_ERROR: 'voice:commandError',
  VOICE_TRANSCRIPT_RECEIVED: 'voice:transcriptReceived',
  
  // UI events
  UI_VIEW_CHANGED: 'ui:viewChanged',
  UI_SIDEBAR_TOGGLED: 'ui:sidebarToggled',
  UI_THEME_CHANGED: 'ui:themeChanged',
  UI_NOTIFICATION_ADDED: 'ui:notificationAdded',
  UI_MODAL_OPENED: 'ui:modalOpened',
  UI_MODAL_CLOSED: 'ui:modalClosed',
  
  // Operation events
  OPERATION_STARTED: 'operation:started',
  OPERATION_PROGRESS: 'operation:progress',
  OPERATION_COMPLETED: 'operation:completed',
  OPERATION_ERROR: 'operation:error',
  OPERATION_CANCELLED: 'operation:cancelled',
  
  // Configuration events
  CONFIG_UPDATED: 'config:updated',
  CONFIG_VOICE_UPDATED: 'config:voiceUpdated',
  CONFIG_SCAN_DIRS_UPDATED: 'config:scanDirsUpdated',
  CONFIG_EXCLUSIONS_UPDATED: 'config:exclusionsUpdated',
  
  // State events
  STATE_CHANGED: 'state:changed',
  STATE_BATCH_CHANGED: 'state:batchChanged',
  STATE_RESET: 'state:reset'
} as const;