-- Project Inventory Voice App Database Schema
-- SQLite database schema for storing project metadata, files, dependencies, and voice interactions

-- Projects table - Main project information
CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    path TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL,
    status TEXT DEFAULT 'active',
    description TEXT,
    version TEXT,
    last_scanned DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_modified DATETIME DEFAULT CURRENT_TIMESTAMP,
    file_count INTEGER DEFAULT 0,
    total_size INTEGER DEFAULT 0,
    repository_type TEXT,
    repository_url TEXT,
    repository_branch TEXT,
    repository_last_commit TEXT,
    repository_is_dirty BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Project metadata table - Key-value pairs for flexible project metadata
CREATE TABLE IF NOT EXISTS project_metadata (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    key TEXT NOT NULL,
    value TEXT,
    source TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    UNIQUE(project_id, key)
);

-- Project technologies table - Technologies used in each project
CREATE TABLE IF NOT EXISTS project_technologies (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    name TEXT NOT NULL,
    version TEXT,
    confidence REAL DEFAULT 1.0,
    usage TEXT DEFAULT 'primary', -- primary, secondary, minimal
    files_count INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    UNIQUE(project_id, name)
);

-- Files table - Individual file information
CREATE TABLE IF NOT EXISTS files (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    relative_path TEXT NOT NULL,
    full_path TEXT NOT NULL,
    type TEXT NOT NULL,
    language TEXT,
    size INTEGER DEFAULT 0,
    last_modified DATETIME,
    content_hash TEXT,
    is_directory BOOLEAN DEFAULT 0,
    is_executable BOOLEAN DEFAULT 0,
    permissions TEXT,
    extracted_content TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    UNIQUE(project_id, relative_path)
);

-- Dependencies table - Project dependencies from package managers
CREATE TABLE IF NOT EXISTS dependencies (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    name TEXT NOT NULL,
    version TEXT NOT NULL,
    type TEXT DEFAULT 'production', -- production, development, peer, optional, bundled
    is_dev BOOLEAN DEFAULT 0,
    source TEXT, -- package.json, requirements.txt, etc.
    description TEXT,
    license TEXT,
    is_outdated BOOLEAN DEFAULT 0,
    latest_version TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    UNIQUE(project_id, name, source)
);

-- Dependency relationships table - Dependencies between packages
CREATE TABLE IF NOT EXISTS dependency_relationships (
    id TEXT PRIMARY KEY,
    parent_dependency_id TEXT NOT NULL,
    child_dependency_id TEXT NOT NULL,
    relationship_type TEXT DEFAULT 'depends_on', -- depends_on, dev_depends_on, peer_depends_on
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (parent_dependency_id) REFERENCES dependencies(id) ON DELETE CASCADE,
    FOREIGN KEY (child_dependency_id) REFERENCES dependencies(id) ON DELETE CASCADE,
    UNIQUE(parent_dependency_id, child_dependency_id)
);

-- Voice interactions table - Record of voice commands and responses
CREATE TABLE IF NOT EXISTS voice_interactions (
    id TEXT PRIMARY KEY,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    transcript TEXT NOT NULL,
    intent TEXT,
    confidence REAL DEFAULT 0.0,
    response TEXT,
    action_taken TEXT,
    duration INTEGER, -- in milliseconds
    success BOOLEAN DEFAULT 1,
    error_message TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Voice interaction entities table - Extracted entities from voice commands
CREATE TABLE IF NOT EXISTS voice_interaction_entities (
    id TEXT PRIMARY KEY,
    interaction_id TEXT NOT NULL,
    type TEXT NOT NULL, -- project_name, technology, file_name, etc.
    value TEXT NOT NULL,
    confidence REAL DEFAULT 1.0,
    start_index INTEGER,
    end_index INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (interaction_id) REFERENCES voice_interactions(id) ON DELETE CASCADE
);

-- Voice interaction projects table - Projects matched to voice interactions
CREATE TABLE IF NOT EXISTS voice_interaction_projects (
    id TEXT PRIMARY KEY,
    interaction_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    confidence REAL DEFAULT 1.0,
    match_reason TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (interaction_id) REFERENCES voice_interactions(id) ON DELETE CASCADE,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    UNIQUE(interaction_id, project_id)
);

-- Project issues table - Issues found during analysis
CREATE TABLE IF NOT EXISTS project_issues (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    type TEXT NOT NULL, -- security, performance, maintainability, etc.
    severity TEXT NOT NULL, -- critical, high, medium, low, info
    message TEXT NOT NULL,
    file_path TEXT,
    line_number INTEGER,
    rule TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    resolved_at DATETIME,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- Project metrics table - Calculated metrics for projects
CREATE TABLE IF NOT EXISTS project_metrics (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    metric_name TEXT NOT NULL,
    metric_value REAL,
    metric_unit TEXT,
    calculated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    UNIQUE(project_id, metric_name)
);

-- Scan sessions table - Track scanning sessions
CREATE TABLE IF NOT EXISTS scan_sessions (
    id TEXT PRIMARY KEY,
    start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    end_time DATETIME,
    directories_scanned TEXT, -- JSON array of directories
    projects_found INTEGER DEFAULT 0,
    files_processed INTEGER DEFAULT 0,
    total_size INTEGER DEFAULT 0,
    errors TEXT, -- JSON array of errors
    warnings TEXT, -- JSON array of warnings
    status TEXT DEFAULT 'running', -- running, completed, failed, cancelled
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Application settings table - Store application configuration
CREATE TABLE IF NOT EXISTS app_settings (
    id TEXT PRIMARY KEY,
    key TEXT NOT NULL UNIQUE,
    value TEXT,
    type TEXT DEFAULT 'string', -- string, number, boolean, json
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Search index table - For full-text search capabilities
CREATE TABLE IF NOT EXISTS search_index (
    id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL, -- project, file, dependency
    entity_id TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for better performance
CREATE INDEX IF NOT EXISTS idx_projects_type ON projects(type);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_last_modified ON projects(last_modified);
CREATE INDEX IF NOT EXISTS idx_projects_path ON projects(path);

CREATE INDEX IF NOT EXISTS idx_files_project_id ON files(project_id);
CREATE INDEX IF NOT EXISTS idx_files_type ON files(type);
CREATE INDEX IF NOT EXISTS idx_files_language ON files(language);
CREATE INDEX IF NOT EXISTS idx_files_size ON files(size);
CREATE INDEX IF NOT EXISTS idx_files_last_modified ON files(last_modified);

CREATE INDEX IF NOT EXISTS idx_dependencies_project_id ON dependencies(project_id);
CREATE INDEX IF NOT EXISTS idx_dependencies_name ON dependencies(name);
CREATE INDEX IF NOT EXISTS idx_dependencies_type ON dependencies(type);
CREATE INDEX IF NOT EXISTS idx_dependencies_is_outdated ON dependencies(is_outdated);

CREATE INDEX IF NOT EXISTS idx_voice_interactions_timestamp ON voice_interactions(timestamp);
CREATE INDEX IF NOT EXISTS idx_voice_interactions_intent ON voice_interactions(intent);
CREATE INDEX IF NOT EXISTS idx_voice_interactions_success ON voice_interactions(success);

CREATE INDEX IF NOT EXISTS idx_project_metadata_project_id ON project_metadata(project_id);
CREATE INDEX IF NOT EXISTS idx_project_metadata_key ON project_metadata(key);

CREATE INDEX IF NOT EXISTS idx_project_technologies_project_id ON project_technologies(project_id);
CREATE INDEX IF NOT EXISTS idx_project_technologies_name ON project_technologies(name);

CREATE INDEX IF NOT EXISTS idx_project_issues_project_id ON project_issues(project_id);
CREATE INDEX IF NOT EXISTS idx_project_issues_type ON project_issues(type);
CREATE INDEX IF NOT EXISTS idx_project_issues_severity ON project_issues(severity);

CREATE INDEX IF NOT EXISTS idx_search_index_entity_type ON search_index(entity_type);
CREATE INDEX IF NOT EXISTS idx_search_index_entity_id ON search_index(entity_id);

-- Full-text search virtual table for search functionality
CREATE VIRTUAL TABLE IF NOT EXISTS search_fts USING fts5(
    content,
    entity_type,
    entity_id,
    content=search_index,
    content_rowid=rowid
);

-- Triggers to keep search index updated
CREATE TRIGGER IF NOT EXISTS search_index_insert AFTER INSERT ON search_index BEGIN
    INSERT INTO search_fts(rowid, content, entity_type, entity_id) 
    VALUES (new.rowid, new.content, new.entity_type, new.entity_id);
END;

CREATE TRIGGER IF NOT EXISTS search_index_delete AFTER DELETE ON search_index BEGIN
    INSERT INTO search_fts(search_fts, rowid, content, entity_type, entity_id) 
    VALUES('delete', old.rowid, old.content, old.entity_type, old.entity_id);
END;

CREATE TRIGGER IF NOT EXISTS search_index_update AFTER UPDATE ON search_index BEGIN
    INSERT INTO search_fts(search_fts, rowid, content, entity_type, entity_id) 
    VALUES('delete', old.rowid, old.content, old.entity_type, old.entity_id);
    INSERT INTO search_fts(rowid, content, entity_type, entity_id) 
    VALUES (new.rowid, new.content, new.entity_type, new.entity_id);
END;

-- Triggers to update timestamps
CREATE TRIGGER IF NOT EXISTS projects_updated_at AFTER UPDATE ON projects FOR EACH ROW BEGIN
    UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS files_updated_at AFTER UPDATE ON files FOR EACH ROW BEGIN
    UPDATE files SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS dependencies_updated_at AFTER UPDATE ON dependencies FOR EACH ROW BEGIN
    UPDATE dependencies SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS app_settings_updated_at AFTER UPDATE ON app_settings FOR EACH ROW BEGIN
    UPDATE app_settings SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

-- Insert default application settings
INSERT OR IGNORE INTO app_settings (id, key, value, type, description) VALUES
('scan_directories', 'scan_directories', '[]', 'json', 'Directories to scan for projects'),
('exclude_patterns', 'exclude_patterns', '["node_modules", ".git", "*.log", ".DS_Store", "Thumbs.db"]', 'json', 'Patterns to exclude during scanning'),
('voice_provider', 'voice_provider', 'local', 'string', 'Voice processing provider'),
('voice_language', 'voice_language', 'en-US', 'string', 'Voice recognition language'),
('voice_push_to_talk', 'voice_push_to_talk', 'false', 'boolean', 'Enable push-to-talk mode'),
('voice_noise_reduction', 'voice_noise_reduction', 'true', 'boolean', 'Enable noise reduction'),
('voice_continuous_listening', 'voice_continuous_listening', 'false', 'boolean', 'Enable continuous listening'),
('voice_confidence_threshold', 'voice_confidence_threshold', '0.7', 'number', 'Minimum confidence threshold for voice commands'),
('analysis_depth', 'analysis_depth', 'detailed', 'string', 'Depth of project analysis'),
('update_interval', 'update_interval', 'realtime', 'string', 'How often to update project inventory'),
('max_project_size', 'max_project_size', '1GB', 'string', 'Maximum project size to analyze'),
('theme', 'theme', 'auto', 'string', 'Application theme'),
('language', 'language', 'en', 'string', 'Application language');

-- Create database version table
CREATE TABLE IF NOT EXISTS db_version (
    version INTEGER PRIMARY KEY,
    applied_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    description TEXT
);

-- User consent table - Track user consent for data processing
CREATE TABLE IF NOT EXISTS user_consent (
    id TEXT PRIMARY KEY,
    scope TEXT NOT NULL, -- recording, transcription, analytics, cloud_processing
    granted BOOLEAN NOT NULL DEFAULT 0,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    version TEXT NOT NULL,
    expires_at DATETIME,
    revoked_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(scope)
);

-- Voice data storage table - Store voice recordings and related data
CREATE TABLE IF NOT EXISTS voice_data_storage (
    id TEXT PRIMARY KEY,
    data_type TEXT NOT NULL, -- recording, transcript, analytics
    data_content TEXT NOT NULL, -- encrypted or plain content
    metadata TEXT, -- JSON metadata
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME,
    encrypted BOOLEAN DEFAULT 0,
    user_id TEXT,
    session_id TEXT,
    size_bytes INTEGER DEFAULT 0
);

-- Privacy audit log table - Track privacy-related events
CREATE TABLE IF NOT EXISTS privacy_audit_log (
    id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL, -- consent, data_access, data_deletion, etc.
    scope TEXT,
    action TEXT NOT NULL, -- granted, denied, revoked, accessed, deleted
    purpose TEXT,
    data TEXT, -- JSON data for the event
    user_id TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    ip_address TEXT,
    user_agent TEXT
);

-- Data processing log table - Track voice data processing activities
CREATE TABLE IF NOT EXISTS data_processing_log (
    id TEXT PRIMARY KEY,
    processing_type TEXT NOT NULL, -- local, cloud, hybrid
    input_type TEXT NOT NULL, -- audio, transcript
    output_type TEXT NOT NULL, -- transcript, intent, entities
    confidence REAL DEFAULT 0.0,
    processing_time INTEGER, -- milliseconds
    success BOOLEAN DEFAULT 1,
    error_message TEXT,
    privacy_compliant BOOLEAN DEFAULT 1,
    consent_verified BOOLEAN DEFAULT 0,
    data_retained BOOLEAN DEFAULT 0,
    session_id TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Privacy settings table - Store privacy configuration
CREATE TABLE IF NOT EXISTS privacy_settings (
    id TEXT PRIMARY KEY,
    setting_key TEXT NOT NULL UNIQUE,
    setting_value TEXT,
    setting_type TEXT DEFAULT 'string', -- string, number, boolean, json
    description TEXT,
    last_updated DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_by TEXT
);

-- Indexes for privacy tables
CREATE INDEX IF NOT EXISTS idx_user_consent_scope ON user_consent(scope);
CREATE INDEX IF NOT EXISTS idx_user_consent_granted ON user_consent(granted);
CREATE INDEX IF NOT EXISTS idx_user_consent_expires_at ON user_consent(expires_at);

CREATE INDEX IF NOT EXISTS idx_voice_data_storage_data_type ON voice_data_storage(data_type);
CREATE INDEX IF NOT EXISTS idx_voice_data_storage_expires_at ON voice_data_storage(expires_at);
CREATE INDEX IF NOT EXISTS idx_voice_data_storage_user_id ON voice_data_storage(user_id);
CREATE INDEX IF NOT EXISTS idx_voice_data_storage_session_id ON voice_data_storage(session_id);

CREATE INDEX IF NOT EXISTS idx_privacy_audit_log_event_type ON privacy_audit_log(event_type);
CREATE INDEX IF NOT EXISTS idx_privacy_audit_log_timestamp ON privacy_audit_log(timestamp);
CREATE INDEX IF NOT EXISTS idx_privacy_audit_log_user_id ON privacy_audit_log(user_id);

CREATE INDEX IF NOT EXISTS idx_data_processing_log_processing_type ON data_processing_log(processing_type);
CREATE INDEX IF NOT EXISTS idx_data_processing_log_timestamp ON data_processing_log(timestamp);
CREATE INDEX IF NOT EXISTS idx_data_processing_log_privacy_compliant ON data_processing_log(privacy_compliant);
CREATE INDEX IF NOT EXISTS idx_data_processing_log_session_id ON data_processing_log(session_id);

-- Insert default privacy settings
INSERT OR IGNORE INTO privacy_settings (id, setting_key, setting_value, setting_type, description) VALUES
('data_retention_days', 'data_retention_days', '30', 'number', 'Number of days to retain voice data'),
('local_processing_only', 'local_processing_only', 'true', 'boolean', 'Process voice data locally only'),
('enable_cloud_processing', 'enable_cloud_processing', 'false', 'boolean', 'Allow cloud-based voice processing'),
('enable_recording_storage', 'enable_recording_storage', 'false', 'boolean', 'Store voice recordings'),
('enable_transcript_storage', 'enable_transcript_storage', 'true', 'boolean', 'Store voice transcripts'),
('enable_analytics_storage', 'enable_analytics_storage', 'false', 'boolean', 'Store analytics data'),
('auto_delete_old_recordings', 'auto_delete_old_recordings', 'true', 'boolean', 'Automatically delete old recordings'),
('encrypt_stored_data', 'encrypt_stored_data', 'true', 'boolean', 'Encrypt stored voice data'),
('require_explicit_consent', 'require_explicit_consent', 'true', 'boolean', 'Require explicit user consent'),
('allow_data_export', 'allow_data_export', 'true', 'boolean', 'Allow users to export their data'),
('allow_data_deletion', 'allow_data_deletion', 'true', 'boolean', 'Allow users to delete their data'),
('consent_version', 'consent_version', '1.0.0', 'string', 'Current consent version');

-- Insert current schema version
INSERT OR IGNORE INTO db_version (version, description) VALUES (1, 'Initial database schema');
INSERT OR IGNORE INTO db_version (version, description) VALUES (2, 'Added privacy and data protection tables');