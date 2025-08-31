import * as sqlite3 from 'sqlite3';
import * as path from 'path';
import * as fs from 'fs-extra';
import { app } from 'electron';
import { 
  Project, 
  ProjectFile, 
  Dependency, 
  VoiceInteraction, 
  ProjectType, 
  ProjectStatus,
  AppConfig,
  ScanResult,
  ProjectAnalysis,
  SearchQuery,
  SearchResult
} from '../../types';

export class DatabaseManager {
  private db: sqlite3.Database | null = null;
  private dbPath: string;
  private isInitialized = false;

  constructor(databasePath?: string) {
    // Default database path in user data directory
    this.dbPath = databasePath || path.join(app.getPath('userData'), 'project-inventory.db');
  }

  /**
   * Initialize the database connection and create tables
   */
  async initialize(): Promise<void> {
    try {
      // Ensure the directory exists
      await fs.ensureDir(path.dirname(this.dbPath));

      // Create database connection
      this.db = new sqlite3.Database(this.dbPath);

      // Enable foreign keys
      await this.run('PRAGMA foreign_keys = ON');
      
      // Set WAL mode for better concurrency
      await this.run('PRAGMA journal_mode = WAL');
      
      // Load and execute schema
      const schemaPath = path.join(__dirname, 'schema.sql');
      const schema = await fs.readFile(schemaPath, 'utf-8');
      
      await this.exec(schema);
      
      this.isInitialized = true;
      console.log('Database initialized successfully');
    } catch (error) {
      console.error('Failed to initialize database:', error);
      throw error;
    }
  }

  /**
   * Close the database connection
   */
  async close(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.db) {
        this.db.close((err) => {
          if (err) {
            reject(err);
          } else {
            this.db = null;
            this.isInitialized = false;
            resolve();
          }
        });
      } else {
        resolve();
      }
    });
  }

  /**
   * Execute a SQL statement
   */
  private exec(sql: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      this.db.exec(sql, (err) => {
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      });
    });
  }

  /**
   * Run a SQL statement with parameters
   */
  async run(sql: string, params: any[] = []): Promise<sqlite3.RunResult> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      this.db.run(sql, params, function(err) {
        if (err) {
          reject(err);
        } else {
          resolve(this);
        }
      });
    });
  }

  /**
   * Get a single row from database
   */
  async get<T = any>(sql: string, params: any[] = []): Promise<T | undefined> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      this.db.get(sql, params, (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row as T);
        }
      });
    });
  }

  /**
   * Get all rows from database
   */
  async all<T = any>(sql: string, params: any[] = []): Promise<T[]> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      this.db.all(sql, params, (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows as T[]);
        }
      });
    });
  }

  /**
   * Begin a transaction
   */
  async beginTransaction(): Promise<void> {
    await this.run('BEGIN TRANSACTION');
  }

  /**
   * Commit a transaction
   */
  async commitTransaction(): Promise<void> {
    await this.run('COMMIT');
  }

  /**
   * Rollback a transaction
   */
  async rollbackTransaction(): Promise<void> {
    await this.run('ROLLBACK');
  }

  // Project CRUD operations

  /**
   * Create a new project
   */
  async createProject(project: Omit<Project, 'id'>): Promise<string> {
    const id = this.generateId();
    const sql = `
      INSERT INTO projects (
        id, name, path, type, status, description, version, 
        file_count, total_size, repository_type, repository_url, 
        repository_branch, repository_last_commit, repository_is_dirty
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const params = [
      id, project.name, project.path, project.type, project.status,
      project.description, project.version, project.fileCount, project.totalSize,
      project.repository?.type, project.repository?.url, project.repository?.branch,
      project.repository?.lastCommit, project.repository?.isDirty ? 1 : 0
    ];

    await this.run(sql, params);

    // Insert technologies
    if (project.technologies && project.technologies.length > 0) {
      await this.addProjectTechnologies(id, project.technologies);
    }

    // Insert metadata
    if (project.metadata && Object.keys(project.metadata).length > 0) {
      await this.setProjectMetadata(id, project.metadata);
    }

    return id;
  }

  /**
   * Get a project by ID
   */
  async getProject(id: string): Promise<Project | null> {
    const sql = `
      SELECT 
        id, name, path, type, status, description, version,
        last_scanned, last_modified, file_count, total_size,
        repository_type, repository_url, repository_branch,
        repository_last_commit, repository_is_dirty,
        created_at, updated_at
      FROM projects WHERE id = ?
    `;

    const row = await this.get(sql, [id]);
    if (!row) return null;

    const project = this.mapRowToProject(row);
    
    // Load related data
    project.technologies = await this.getProjectTechnologies(id);
    project.dependencies = await this.getProjectDependencies(id);
    project.metadata = await this.getProjectMetadata(id);

    return project;
  }

  /**
   * Get all projects
   */
  async getAllProjects(): Promise<Project[]> {
    const sql = `
      SELECT 
        id, name, path, type, status, description, version,
        last_scanned, last_modified, file_count, total_size,
        repository_type, repository_url, repository_branch,
        repository_last_commit, repository_is_dirty,
        created_at, updated_at
      FROM projects
      ORDER BY last_modified DESC
    `;

    const rows = await this.all(sql);
    const projects: Project[] = [];

    for (const row of rows) {
      const project = this.mapRowToProject(row);
      project.technologies = await this.getProjectTechnologies(project.id);
      project.dependencies = await this.getProjectDependencies(project.id);
      project.metadata = await this.getProjectMetadata(project.id);
      projects.push(project);
    }

    return projects;
  }

  /**
   * Update a project
   */
  async updateProject(id: string, updates: Partial<Project>): Promise<void> {
    const fields: string[] = [];
    const params: any[] = [];

    // Build dynamic update query
    if (updates.name !== undefined) {
      fields.push('name = ?');
      params.push(updates.name);
    }
    if (updates.type !== undefined) {
      fields.push('type = ?');
      params.push(updates.type);
    }
    if (updates.status !== undefined) {
      fields.push('status = ?');
      params.push(updates.status);
    }
    if (updates.description !== undefined) {
      fields.push('description = ?');
      params.push(updates.description);
    }
    if (updates.version !== undefined) {
      fields.push('version = ?');
      params.push(updates.version);
    }
    if (updates.fileCount !== undefined) {
      fields.push('file_count = ?');
      params.push(updates.fileCount);
    }
    if (updates.totalSize !== undefined) {
      fields.push('total_size = ?');
      params.push(updates.totalSize);
    }
    if (updates.lastScanned !== undefined) {
      fields.push('last_scanned = ?');
      params.push(updates.lastScanned.toISOString());
    }
    if (updates.lastModified !== undefined) {
      fields.push('last_modified = ?');
      params.push(updates.lastModified.toISOString());
    }

    if (fields.length === 0) return;

    params.push(id);
    const sql = `UPDATE projects SET ${fields.join(', ')} WHERE id = ?`;
    await this.run(sql, params);

    // Update technologies if provided
    if (updates.technologies) {
      await this.replaceProjectTechnologies(id, updates.technologies);
    }

    // Update metadata if provided
    if (updates.metadata) {
      await this.setProjectMetadata(id, updates.metadata);
    }
  }

  /**
   * Delete a project
   */
  async deleteProject(id: string): Promise<void> {
    await this.run('DELETE FROM projects WHERE id = ?', [id]);
  }

  /**
   * Search projects
   */
  async searchProjects(query: SearchQuery): Promise<SearchResult<Project>> {
    let sql = `
      SELECT DISTINCT p.id, p.name, p.path, p.type, p.status, p.description, p.version,
        p.last_scanned, p.last_modified, p.file_count, p.total_size,
        p.repository_type, p.repository_url, p.repository_branch,
        p.repository_last_commit, p.repository_is_dirty,
        p.created_at, p.updated_at
      FROM projects p
    `;

    const params: any[] = [];
    const conditions: string[] = [];

    // Add text search
    if (query.text) {
      sql += ` LEFT JOIN search_fts s ON s.entity_type = 'project' AND s.entity_id = p.id`;
      conditions.push('s.content MATCH ?');
      params.push(query.text);
    }

    // Add filters
    if (query.filters) {
      for (const filter of query.filters) {
        switch (filter.operator) {
          case 'equals':
            conditions.push(`p.${filter.field} = ?`);
            params.push(filter.value);
            break;
          case 'contains':
            conditions.push(`p.${filter.field} LIKE ?`);
            params.push(`%${filter.value}%`);
            break;
          case 'in':
            const placeholders = filter.value.map(() => '?').join(',');
            conditions.push(`p.${filter.field} IN (${placeholders})`);
            params.push(...filter.value);
            break;
        }
      }
    }

    if (conditions.length > 0) {
      sql += ` WHERE ${conditions.join(' AND ')}`;
    }

    // Add sorting
    if (query.sortBy) {
      sql += ` ORDER BY p.${query.sortBy.field} ${query.sortOrder || 'ASC'}`;
    } else {
      sql += ` ORDER BY p.last_modified DESC`;
    }

    // Add limit
    if (query.limit) {
      sql += ` LIMIT ?`;
      params.push(query.limit);
    }

    const startTime = Date.now();
    const rows = await this.all(sql, params);
    const took = Date.now() - startTime;

    const projects: Project[] = [];
    for (const row of rows) {
      const project = this.mapRowToProject(row);
      project.technologies = await this.getProjectTechnologies(project.id);
      project.dependencies = await this.getProjectDependencies(project.id);
      project.metadata = await this.getProjectMetadata(project.id);
      projects.push(project);
    }

    return {
      items: projects,
      total: projects.length,
      hasMore: query.limit ? projects.length === query.limit : false,
      took
    };
  }

  // File operations

  /**
   * Add a file to a project
   */
  async addFile(file: Omit<ProjectFile, 'id'>): Promise<string> {
    const id = this.generateId();
    const sql = `
      INSERT INTO files (
        id, project_id, relative_path, full_path, type, language, size,
        last_modified, content_hash, is_directory, is_executable, permissions, extracted_content
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    await this.run(sql, [
      id, file.projectId, file.relativePath, file.fullPath, file.type,
      file.language, file.size, file.lastModified.toISOString(), file.contentHash,
      file.isDirectory ? 1 : 0, file.isExecutable ? 1 : 0, file.permissions, file.extractedContent
    ]);

    return id;
  }

  /**
   * Get files for a project
   */
  async getProjectFiles(projectId: string): Promise<ProjectFile[]> {
    const sql = `
      SELECT id, project_id, relative_path, full_path, type, language, size,
        last_modified, content_hash, is_directory, is_executable, permissions, extracted_content
      FROM files WHERE project_id = ?
      ORDER BY relative_path
    `;

    const rows = await this.all(sql, [projectId]);
    return rows.map(this.mapRowToFile);
  }

  // Voice interaction operations

  /**
   * Save a voice interaction
   */
  async saveVoiceInteraction(interaction: Omit<VoiceInteraction, 'id'>): Promise<string> {
    const id = this.generateId();
    const sql = `
      INSERT INTO voice_interactions (
        id, transcript, intent, confidence, response, action_taken, duration, success
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;

    await this.run(sql, [
      id, interaction.transcript, interaction.intent, interaction.confidence,
      interaction.response, interaction.actionTaken, interaction.duration, interaction.success ? 1 : 0
    ]);

    // Save entities
    if (interaction.entities && interaction.entities.length > 0) {
      for (const entity of interaction.entities) {
        await this.run(`
          INSERT INTO voice_interaction_entities (
            id, interaction_id, type, value, confidence, start_index, end_index
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [
          this.generateId(), id, entity.type, entity.value,
          entity.confidence, entity.startIndex, entity.endIndex
        ]);
      }
    }

    // Save matched projects
    if (interaction.matchedProjects && interaction.matchedProjects.length > 0) {
      for (const project of interaction.matchedProjects) {
        await this.run(`
          INSERT INTO voice_interaction_projects (
            id, interaction_id, project_id, confidence, match_reason
          ) VALUES (?, ?, ?, ?, ?)
        `, [this.generateId(), id, project.id, 1.0, 'voice_match']);
      }
    }

    return id;
  }

  // Helper methods

  private mapRowToProject(row: any): Project {
    return {
      id: row.id,
      name: row.name,
      path: row.path,
      type: row.type as ProjectType,
      status: row.status as ProjectStatus,
      description: row.description,
      version: row.version,
      lastScanned: new Date(row.last_scanned),
      lastModified: new Date(row.last_modified),
      fileCount: row.file_count,
      totalSize: row.total_size,
      technologies: [], // Will be loaded separately
      dependencies: [], // Will be loaded separately
      metadata: {}, // Will be loaded separately
      repository: row.repository_type ? {
        type: row.repository_type,
        url: row.repository_url,
        branch: row.repository_branch,
        lastCommit: row.repository_last_commit,
        isDirty: row.repository_is_dirty === 1
      } : undefined
    };
  }

  private mapRowToFile(row: any): ProjectFile {
    return {
      id: row.id,
      projectId: row.project_id,
      relativePath: row.relative_path,
      fullPath: row.full_path,
      type: row.type,
      language: row.language,
      size: row.size,
      lastModified: new Date(row.last_modified),
      contentHash: row.content_hash,
      isDirectory: row.is_directory === 1,
      isExecutable: row.is_executable === 1,
      permissions: row.permissions,
      extractedContent: row.extracted_content
    };
  }

  private async getProjectTechnologies(projectId: string): Promise<string[]> {
    const sql = 'SELECT name FROM project_technologies WHERE project_id = ? ORDER BY name';
    const rows = await this.all(sql, [projectId]);
    return rows.map(row => row.name);
  }

  private async getProjectDependencies(projectId: string): Promise<Dependency[]> {
    const sql = `
      SELECT id, project_id, name, version, type, is_dev, source, description,
        license, is_outdated, latest_version
      FROM dependencies WHERE project_id = ?
      ORDER BY name
    `;
    const rows = await this.all(sql, [projectId]);
    return rows.map(row => ({
      id: row.id,
      projectId: row.project_id,
      name: row.name,
      version: row.version,
      type: row.type,
      isDev: row.is_dev === 1,
      source: row.source,
      description: row.description,
      license: row.license,
      isOutdated: row.is_outdated === 1,
      latestVersion: row.latest_version
    }));
  }

  private async getProjectMetadata(projectId: string): Promise<Record<string, any>> {
    const sql = 'SELECT key, value FROM project_metadata WHERE project_id = ?';
    const rows = await this.all(sql, [projectId]);
    const metadata: Record<string, any> = {};
    
    for (const row of rows) {
      try {
        metadata[row.key] = JSON.parse(row.value);
      } catch {
        metadata[row.key] = row.value;
      }
    }
    
    return metadata;
  }

  private async addProjectTechnologies(projectId: string, technologies: string[]): Promise<void> {
    for (const tech of technologies) {
      await this.run(`
        INSERT OR REPLACE INTO project_technologies (id, project_id, name) 
        VALUES (?, ?, ?)
      `, [this.generateId(), projectId, tech]);
    }
  }

  private async replaceProjectTechnologies(projectId: string, technologies: string[]): Promise<void> {
    await this.run('DELETE FROM project_technologies WHERE project_id = ?', [projectId]);
    await this.addProjectTechnologies(projectId, technologies);
  }

  private async setProjectMetadata(projectId: string, metadata: Record<string, any>): Promise<void> {
    for (const [key, value] of Object.entries(metadata)) {
      const jsonValue = typeof value === 'string' ? value : JSON.stringify(value);
      await this.run(`
        INSERT OR REPLACE INTO project_metadata (id, project_id, key, value) 
        VALUES (?, ?, ?, ?)
      `, [this.generateId(), projectId, key, jsonValue]);
    }
  }

  private generateId(): string {
    return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
  }
}