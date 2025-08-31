import { EventEmitter } from 'events';
import * as fs from 'fs-extra';
import * as path from 'path';
import * as os from 'os';

export interface SecurityPolicy {
  allowedDirectories: string[];
  blockedDirectories: string[];
  allowedExtensions: string[];
  blockedExtensions: string[];
  maxFileSize: number;
  maxDirectoryDepth: number;
  requireExplicitPermission: boolean;
  sandboxMode: boolean;
}

export interface AccessRequest {
  id: string;
  path: string;
  operation: 'read' | 'write' | 'execute' | 'scan' | 'watch';
  requestedBy: string;
  timestamp: Date;
  approved?: boolean;
  reason?: string;
}

export interface SecurityViolation {
  id: string;
  type: 'unauthorized_access' | 'blocked_path' | 'blocked_extension' | 'size_exceeded' | 'depth_exceeded';
  path: string;
  operation: string;
  timestamp: Date;
  severity: 'low' | 'medium' | 'high' | 'critical';
  blocked: boolean;
  details: string;
}

export interface UserPermissionLevel {
  level: 'restricted' | 'standard' | 'elevated' | 'admin';
  allowedOperations: string[];
  pathRestrictions: string[];
  requiresApproval: boolean;
}

export class FileSystemSecurityManager extends EventEmitter {
  private securityPolicy: SecurityPolicy;
  private userPermissionLevel: UserPermissionLevel;
  private accessLog: AccessRequest[] = [];
  private violationLog: SecurityViolation[] = [];
  private pendingRequests: Map<string, AccessRequest> = new Map();
  private approvedPaths: Set<string> = new Set();
  private trustedDirectories: Set<string> = new Set();

  constructor() {
    super();
    this.initializeDefaultPolicy();
    this.initializeUserPermissions();
    this.setupSystemDirectories();
  }

  /**
   * Initialize default security policy
   */
  private initializeDefaultPolicy(): void {
    const homeDir = os.homedir();
    const documentsDir = path.join(homeDir, 'Documents');
    const desktopDir = path.join(homeDir, 'Desktop');

    this.securityPolicy = {
      allowedDirectories: [
        homeDir,
        documentsDir,
        desktopDir,
        path.join(homeDir, 'Projects'),
        path.join(homeDir, 'Development'),
        process.cwd()
      ],
      blockedDirectories: [
        '/System',
        '/usr',
        '/bin',
        '/sbin',
        '/etc',
        'C:\\Windows',
        'C:\\Program Files',
        'C:\\System Volume Information',
        path.join(homeDir, '.ssh'),
        path.join(homeDir, '.aws'),
        path.join(homeDir, '.config')
      ],
      allowedExtensions: [
        '.js', '.ts', '.tsx', '.jsx',
        '.py', '.java', '.cpp', '.c', '.cs',
        '.html', '.css', '.scss', '.sass',
        '.json', '.xml', '.yaml', '.yml',
        '.md', '.txt', '.sql',
        '.png', '.jpg', '.jpeg', '.gif', '.svg',
        '.pdf', '.doc', '.docx'
      ],
      blockedExtensions: [
        '.exe', '.bat', '.cmd', '.scr',
        '.vbs', '.ps1', '.sh',
        '.dll', '.sys', '.bin'
      ],
      maxFileSize: 100 * 1024 * 1024, // 100MB
      maxDirectoryDepth: 15,
      requireExplicitPermission: true,
      sandboxMode: false
    };
  }

  /**
   * Initialize user permission levels
   */
  private initializeUserPermissions(): void {
    // Default to standard permissions
    this.userPermissionLevel = {
      level: 'standard',
      allowedOperations: ['read', 'scan', 'watch'],
      pathRestrictions: [],
      requiresApproval: true
    };
  }

  /**
   * Setup trusted system directories
   */
  private setupSystemDirectories(): void {
    // Add current working directory as trusted
    this.trustedDirectories.add(process.cwd());
    
    // Add common development directories if they exist
    const devDirs = [
      path.join(os.homedir(), 'Projects'),
      path.join(os.homedir(), 'Development'),
      path.join(os.homedir(), 'Code'),
      path.join(os.homedir(), 'Documents', 'Projects')
    ];

    devDirs.forEach(dir => {
      if (fs.existsSync(dir)) {
        this.trustedDirectories.add(dir);
      }
    });
  }

  /**
   * Request access to a file or directory
   */
  async requestAccess(
    targetPath: string,
    operation: 'read' | 'write' | 'execute' | 'scan' | 'watch',
    requestedBy: string = 'application'
  ): Promise<{ granted: boolean; reason?: string; requestId?: string }> {
    const normalizedPath = path.resolve(targetPath);
    const requestId = this.generateRequestId();
    
    const request: AccessRequest = {
      id: requestId,
      path: normalizedPath,
      operation,
      requestedBy,
      timestamp: new Date()
    };

    // Check immediate security violations
    const violation = await this.checkSecurityViolations(normalizedPath, operation);
    if (violation) {
      this.logViolation(violation);
      request.approved = false;
      request.reason = violation.details;
      this.accessLog.push(request);
      
      return { 
        granted: false, 
        reason: violation.details,
        requestId 
      };
    }

    // Check if path is pre-approved
    if (this.isPathApproved(normalizedPath)) {
      request.approved = true;
      this.accessLog.push(request);
      return { granted: true, requestId };
    }

    // Check user permissions
    const permissionResult = this.checkUserPermissions(operation);
    if (!permissionResult.allowed) {
      request.approved = false;
      request.reason = permissionResult.reason;
      this.accessLog.push(request);
      
      return { 
        granted: false, 
        reason: permissionResult.reason,
        requestId 
      };
    }

    // Check if approval is required
    if (this.requiresApproval(normalizedPath, operation)) {
      this.pendingRequests.set(requestId, request);
      this.emit('approvalRequired', request);
      
      return { 
        granted: false, 
        reason: 'User approval required',
        requestId 
      };
    }

    // Grant access
    request.approved = true;
    this.accessLog.push(request);
    this.approvedPaths.add(normalizedPath);
    
    return { granted: true, requestId };
  }

  /**
   * Check for security violations
   */
  private async checkSecurityViolations(
    targetPath: string,
    operation: string
  ): Promise<SecurityViolation | null> {
    const violationId = this.generateViolationId();
    
    // Check blocked directories
    for (const blockedDir of this.securityPolicy.blockedDirectories) {
      if (targetPath.startsWith(path.resolve(blockedDir))) {
        return {
          id: violationId,
          type: 'blocked_path',
          path: targetPath,
          operation,
          timestamp: new Date(),
          severity: 'high',
          blocked: true,
          details: `Access to system directory ${blockedDir} is not allowed`
        };
      }
    }

    // Check allowed directories
    if (this.securityPolicy.allowedDirectories.length > 0) {
      const isInAllowedDir = this.securityPolicy.allowedDirectories.some(allowedDir => 
        targetPath.startsWith(path.resolve(allowedDir))
      );
      
      if (!isInAllowedDir) {
        return {
          id: violationId,
          type: 'unauthorized_access',
          path: targetPath,
          operation,
          timestamp: new Date(),
          severity: 'medium',
          blocked: true,
          details: 'Path is outside of allowed directories'
        };
      }
    }

    // Check file extension
    const extension = path.extname(targetPath).toLowerCase();
    if (extension && this.securityPolicy.blockedExtensions.includes(extension)) {
      return {
        id: violationId,
        type: 'blocked_extension',
        path: targetPath,
        operation,
        timestamp: new Date(),
        severity: 'high',
        blocked: true,
        details: `File extension ${extension} is not allowed`
      };
    }

    // Check directory depth
    const depth = targetPath.split(path.sep).length;
    if (depth > this.securityPolicy.maxDirectoryDepth) {
      return {
        id: violationId,
        type: 'depth_exceeded',
        path: targetPath,
        operation,
        timestamp: new Date(),
        severity: 'low',
        blocked: false,
        details: `Directory depth ${depth} exceeds maximum ${this.securityPolicy.maxDirectoryDepth}`
      };
    }

    // Check file size (if file exists)
    try {
      if (await fs.pathExists(targetPath)) {
        const stats = await fs.stat(targetPath);
        if (stats.isFile() && stats.size > this.securityPolicy.maxFileSize) {
          return {
            id: violationId,
            type: 'size_exceeded',
            path: targetPath,
            operation,
            timestamp: new Date(),
            severity: 'medium',
            blocked: false,
            details: `File size ${stats.size} exceeds maximum ${this.securityPolicy.maxFileSize}`
          };
        }
      }
    } catch (error) {
      // File doesn't exist or can't be accessed - not a violation
    }

    return null;
  }

  /**
   * Check user permissions for operation
   */
  private checkUserPermissions(operation: string): { allowed: boolean; reason?: string } {
    if (!this.userPermissionLevel.allowedOperations.includes(operation)) {
      return {
        allowed: false,
        reason: `Operation '${operation}' not allowed for user permission level '${this.userPermissionLevel.level}'`
      };
    }

    return { allowed: true };
  }

  /**
   * Check if approval is required for path and operation
   */
  private requiresApproval(targetPath: string, operation: string): boolean {
    // Trusted directories don't require approval for read operations
    if (operation === 'read' || operation === 'scan') {
      for (const trustedDir of this.trustedDirectories) {
        if (targetPath.startsWith(trustedDir)) {
          return false;
        }
      }
    }

    // Write and execute operations always require approval
    if (operation === 'write' || operation === 'execute') {
      return true;
    }

    return this.userPermissionLevel.requiresApproval;
  }

  /**
   * Check if path is already approved
   */
  private isPathApproved(targetPath: string): boolean {
    // Check exact path
    if (this.approvedPaths.has(targetPath)) {
      return true;
    }

    // Check parent directories
    for (const approvedPath of this.approvedPaths) {
      if (targetPath.startsWith(approvedPath)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Approve pending request
   */
  async approveRequest(requestId: string, approved: boolean, reason?: string): Promise<boolean> {
    const request = this.pendingRequests.get(requestId);
    if (!request) {
      return false;
    }

    request.approved = approved;
    request.reason = reason;
    this.accessLog.push(request);
    this.pendingRequests.delete(requestId);

    if (approved) {
      this.approvedPaths.add(request.path);
      this.emit('accessGranted', request);
    } else {
      this.emit('accessDenied', request);
    }

    return true;
  }

  /**
   * Update security policy
   */
  updateSecurityPolicy(updates: Partial<SecurityPolicy>): void {
    this.securityPolicy = { ...this.securityPolicy, ...updates };
    this.emit('policyUpdated', this.securityPolicy);
  }

  /**
   * Update user permission level
   */
  updateUserPermissions(level: UserPermissionLevel): void {
    this.userPermissionLevel = level;
    this.emit('permissionsUpdated', level);
  }

  /**
   * Add trusted directory
   */
  addTrustedDirectory(dirPath: string): void {
    const normalizedPath = path.resolve(dirPath);
    this.trustedDirectories.add(normalizedPath);
    this.emit('trustedDirectoryAdded', normalizedPath);
  }

  /**
   * Remove trusted directory
   */
  removeTrustedDirectory(dirPath: string): void {
    const normalizedPath = path.resolve(dirPath);
    this.trustedDirectories.delete(normalizedPath);
    this.emit('trustedDirectoryRemoved', normalizedPath);
  }

  /**
   * Log security violation
   */
  private logViolation(violation: SecurityViolation): void {
    this.violationLog.push(violation);
    this.emit('securityViolation', violation);
    
    // Keep violation log size manageable
    if (this.violationLog.length > 1000) {
      this.violationLog.splice(0, 500);
    }
  }

  /**
   * Get security statistics
   */
  getSecurityStatistics(): {
    totalRequests: number;
    approvedRequests: number;
    deniedRequests: number;
    pendingRequests: number;
    violations: number;
    criticalViolations: number;
  } {
    const approved = this.accessLog.filter(r => r.approved === true).length;
    const denied = this.accessLog.filter(r => r.approved === false).length;
    const critical = this.violationLog.filter(v => v.severity === 'critical').length;

    return {
      totalRequests: this.accessLog.length,
      approvedRequests: approved,
      deniedRequests: denied,
      pendingRequests: this.pendingRequests.size,
      violations: this.violationLog.length,
      criticalViolations: critical
    };
  }

  /**
   * Get recent violations
   */
  getRecentViolations(limit: number = 10): SecurityViolation[] {
    return this.violationLog
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);
  }

  /**
   * Get pending requests
   */
  getPendingRequests(): AccessRequest[] {
    return Array.from(this.pendingRequests.values());
  }

  /**
   * Secure file read operation
   */
  async secureReadFile(filePath: string, requestedBy: string = 'application'): Promise<string | null> {
    const access = await this.requestAccess(filePath, 'read', requestedBy);
    
    if (!access.granted) {
      throw new Error(`File access denied: ${access.reason}`);
    }

    try {
      return await fs.readFile(filePath, 'utf8');
    } catch (error) {
      this.logViolation({
        id: this.generateViolationId(),
        type: 'unauthorized_access',
        path: filePath,
        operation: 'read',
        timestamp: new Date(),
        severity: 'medium',
        blocked: true,
        details: `File read failed: ${error.message}`
      });
      throw error;
    }
  }

  /**
   * Secure directory scan operation
   */
  async secureReadDirectory(dirPath: string, requestedBy: string = 'application'): Promise<string[]> {
    const access = await this.requestAccess(dirPath, 'scan', requestedBy);
    
    if (!access.granted) {
      throw new Error(`Directory access denied: ${access.reason}`);
    }

    try {
      const items = await fs.readdir(dirPath);
      return items.filter(item => {
        const itemPath = path.join(dirPath, item);
        const extension = path.extname(item).toLowerCase();
        return !this.securityPolicy.blockedExtensions.includes(extension);
      });
    } catch (error) {
      this.logViolation({
        id: this.generateViolationId(),
        type: 'unauthorized_access',
        path: dirPath,
        operation: 'scan',
        timestamp: new Date(),
        severity: 'medium',
        blocked: true,
        details: `Directory scan failed: ${error.message}`
      });
      throw error;
    }
  }

  /**
   * Generate unique request ID
   */
  private generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Generate unique violation ID
   */
  private generateViolationId(): string {
    return `viol_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Export security logs for audit
   */
  exportSecurityLogs(): {
    accessLog: AccessRequest[];
    violationLog: SecurityViolation[];
    policy: SecurityPolicy;
    userPermissions: UserPermissionLevel;
    exportTimestamp: Date;
  } {
    return {
      accessLog: [...this.accessLog],
      violationLog: [...this.violationLog],
      policy: { ...this.securityPolicy },
      userPermissions: { ...this.userPermissionLevel },
      exportTimestamp: new Date()
    };
  }

  /**
   * Clear security logs
   */
  clearLogs(): void {
    this.accessLog.length = 0;
    this.violationLog.length = 0;
    this.emit('logsCleared');
  }
}