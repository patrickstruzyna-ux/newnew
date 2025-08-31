import { EventEmitter } from 'events';
import { DatabaseConnection } from '../database/DatabaseConnection';

/**
 * Query Performance Metrics
 */
export interface QueryMetrics {
  query: string;
  executionTime: number;
  rowsReturned: number;
  indexesUsed: string[];
  fullTableScans: boolean;
  optimizationSuggestions: string[];
  cost: number;
}

/**
 * Index Recommendation
 */
export interface IndexRecommendation {
  table: string;
  columns: string[];
  type: 'btree' | 'hash' | 'composite';
  estimatedImprovement: number;
  reason: string;
  priority: 'high' | 'medium' | 'low';
}

/**
 * Query Pattern Analysis
 */
export interface QueryPattern {
  pattern: string;
  frequency: number;
  avgExecutionTime: number;
  totalExecutionTime: number;
  lastSeen: string;
  tables: string[];
  operations: string[];
}

/**
 * Database Query Optimizer
 * Analyzes query performance and provides optimization recommendations
 */
export class DatabaseQueryOptimizer extends EventEmitter {
  private queryHistory: Map<string, QueryMetrics[]> = new Map();
  private queryPatterns: Map<string, QueryPattern> = new Map();
  private indexRecommendations: IndexRecommendation[] = [];
  private performanceThresholds = {
    slowQueryMs: 100,
    verySlowQueryMs: 1000,
    maxRowsWithoutIndex: 10000
  };

  constructor(private db: DatabaseConnection) {
    super();
  }

  /**
   * Analyze query performance
   */
  async analyzeQuery(
    query: string,
    params: any[] = []
  ): Promise<QueryMetrics> {
    const startTime = Date.now();
    const normalizedQuery = this.normalizeQuery(query);

    try {
      // Get query execution plan
      const plan = await this.getQueryPlan(query, params);
      
      // Execute query to measure actual performance
      const result = await this.db.all(query, params);
      const executionTime = Date.now() - startTime;

      // Analyze the execution plan
      const metrics: QueryMetrics = {
        query: normalizedQuery,
        executionTime,
        rowsReturned: Array.isArray(result) ? result.length : 0,
        indexesUsed: this.extractIndexesUsed(plan),
        fullTableScans: this.detectFullTableScans(plan),
        optimizationSuggestions: [],
        cost: this.calculateQueryCost(plan, executionTime)
      };

      // Generate optimization suggestions
      metrics.optimizationSuggestions = await this.generateOptimizationSuggestions(
        query, 
        metrics, 
        plan
      );

      // Store in history
      this.addToQueryHistory(normalizedQuery, metrics);
      
      // Update patterns
      this.updateQueryPatterns(normalizedQuery, metrics);

      // Check for slow queries
      if (executionTime > this.performanceThresholds.slowQueryMs) {
        this.emit('slow_query_detected', metrics);
      }

      return metrics;

    } catch (error) {
      console.error('Query analysis error:', error);
      throw error;
    }
  }

  /**
   * Get optimized version of a query
   */
  async getOptimizedQuery(originalQuery: string): Promise<{
    optimizedQuery: string;
    improvements: string[];
    estimatedSpeedup: number;
  }> {
    const normalizedQuery = this.normalizeQuery(originalQuery);
    const optimizations: string[] = [];
    let optimizedQuery = originalQuery;

    // Apply various optimization techniques
    
    // 1. Add indexes if beneficial
    const indexOptimizations = await this.suggestIndexOptimizations(originalQuery);
    optimizations.push(...indexOptimizations.map(opt => opt.reason));

    // 2. Rewrite subqueries as JOINs where possible
    const joinOptimization = this.optimizeSubqueries(optimizedQuery);
    if (joinOptimization.optimized) {
      optimizedQuery = joinOptimization.query;
      optimizations.push('Converted subqueries to JOINs for better performance');
    }

    // 3. Add LIMIT clauses where appropriate
    const limitOptimization = this.addLimitClauses(optimizedQuery);
    if (limitOptimization.optimized) {
      optimizedQuery = limitOptimization.query;
      optimizations.push('Added LIMIT clause to prevent large result sets');
    }

    // 4. Optimize ORDER BY clauses
    const orderOptimization = this.optimizeOrderBy(optimizedQuery);
    if (orderOptimization.optimized) {
      optimizedQuery = orderOptimization.query;
      optimizations.push('Optimized ORDER BY clause');
    }

    // 5. Suggest column selection optimization
    const columnOptimization = this.optimizeColumnSelection(optimizedQuery);
    if (columnOptimization.optimized) {
      optimizedQuery = columnOptimization.query;
      optimizations.push('Optimized column selection to reduce data transfer');
    }

    // Estimate speedup based on historical data
    const estimatedSpeedup = this.estimateSpeedup(normalizedQuery, optimizations);

    return {
      optimizedQuery,
      improvements: optimizations,
      estimatedSpeedup
    };
  }

  /**
   * Suggest index recommendations
   */
  async suggestIndexOptimizations(query?: string): Promise<IndexRecommendation[]> {
    const recommendations: IndexRecommendation[] = [];

    // Analyze current slow queries
    const slowQueries = this.getSlowQueries();
    
    for (const slowQuery of slowQueries) {
      const queryRecommendations = await this.analyzeQueryForIndexes(slowQuery);
      recommendations.push(...queryRecommendations);
    }

    // Analyze specific query if provided
    if (query) {
      const queryRecommendations = await this.analyzeQueryForIndexes(query);
      recommendations.push(...queryRecommendations);
    }

    // Remove duplicates and sort by priority
    const uniqueRecommendations = this.deduplicateRecommendations(recommendations);
    
    this.indexRecommendations = uniqueRecommendations;
    return uniqueRecommendations;
  }

  /**
   * Get query performance report
   */
  getPerformanceReport(): {
    totalQueries: number;
    avgExecutionTime: number;
    slowQueries: QueryMetrics[];
    topPatterns: QueryPattern[];
    indexRecommendations: IndexRecommendation[];
    performanceIssues: string[];
  } {
    const allMetrics = Array.from(this.queryHistory.values()).flat();
    const totalQueries = allMetrics.length;
    const avgExecutionTime = totalQueries > 0 
      ? allMetrics.reduce((sum, m) => sum + m.executionTime, 0) / totalQueries 
      : 0;

    const slowQueries = allMetrics
      .filter(m => m.executionTime > this.performanceThresholds.slowQueryMs)
      .sort((a, b) => b.executionTime - a.executionTime)
      .slice(0, 10);

    const topPatterns = Array.from(this.queryPatterns.values())
      .sort((a, b) => b.totalExecutionTime - a.totalExecutionTime)
      .slice(0, 10);

    const performanceIssues = this.identifyPerformanceIssues();

    return {
      totalQueries,
      avgExecutionTime,
      slowQueries,
      topPatterns,
      indexRecommendations: this.indexRecommendations,
      performanceIssues
    };
  }

  /**
   * Apply recommended optimizations
   */
  async applyOptimizations(recommendations: IndexRecommendation[]): Promise<{
    applied: IndexRecommendation[];
    failed: Array<{ recommendation: IndexRecommendation; error: string }>;
  }> {
    const applied: IndexRecommendation[] = [];
    const failed: Array<{ recommendation: IndexRecommendation; error: string }> = [];

    for (const recommendation of recommendations) {
      try {
        await this.createIndex(recommendation);
        applied.push(recommendation);
        this.emit('index_created', recommendation);
      } catch (error) {
        failed.push({
          recommendation,
          error: error.message
        });
        this.emit('index_creation_failed', { recommendation, error });
      }
    }

    return { applied, failed };
  }

  // Private helper methods

  private async getQueryPlan(query: string, params: any[]): Promise<any[]> {
    try {
      const explainQuery = `EXPLAIN QUERY PLAN ${query}`;
      return await this.db.all(explainQuery, params);
    } catch (error) {
      console.error('Error getting query plan:', error);
      return [];
    }
  }

  private normalizeQuery(query: string): string {
    // Remove extra whitespace and normalize for pattern matching
    return query
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()
      // Replace parameter placeholders with generic markers
      .replace(/\?\s*|\$\d+/g, '?')
      // Replace string literals with placeholder
      .replace(/'[^']*'/g, "'?'")
      .replace(/"[^"]*"/g, '"?"');
  }

  private extractIndexesUsed(plan: any[]): string[] {
    const indexes: string[] = [];
    
    for (const step of plan) {
      const detail = step.detail || '';
      if (detail.includes('USING INDEX')) {
        const match = detail.match(/USING INDEX\s+(\w+)/i);
        if (match && match[1]) {
          indexes.push(match[1]);
        }
      }
    }

    return Array.from(new Set(indexes));
  }

  private detectFullTableScans(plan: any[]): boolean {
    for (const step of plan) {
      const detail = step.detail || '';
      if (detail.includes('SCAN TABLE') && !detail.includes('USING INDEX')) {
        return true;
      }
    }
    return false;
  }

  private calculateQueryCost(plan: any[], executionTime: number): number {
    // Simple cost calculation based on execution time and operations
    let baseCost = executionTime;
    
    for (const step of plan) {
      const detail = step.detail || '';
      if (detail.includes('SCAN TABLE')) {
        baseCost += 100; // Penalty for table scans
      }
      if (detail.includes('TEMP B-TREE')) {
        baseCost += 50; // Penalty for temporary sorting
      }
    }

    return baseCost;
  }

  private async generateOptimizationSuggestions(
    query: string,
    metrics: QueryMetrics,
    plan: any[]
  ): Promise<string[]> {
    const suggestions: string[] = [];

    // Check for full table scans
    if (metrics.fullTableScans) {
      suggestions.push('Consider adding indexes to avoid full table scans');
    }

    // Check for slow execution
    if (metrics.executionTime > this.performanceThresholds.verySlowQueryMs) {
      suggestions.push('Query is very slow - consider query rewriting or additional indexes');
    }

    // Check for large result sets without LIMIT
    if (metrics.rowsReturned > this.performanceThresholds.maxRowsWithoutIndex && 
        !query.toLowerCase().includes('limit')) {
      suggestions.push('Consider adding LIMIT clause for large result sets');
    }

    // Check for missing WHERE clauses on large tables
    if (query.toLowerCase().includes('select') && 
        !query.toLowerCase().includes('where') &&
        metrics.rowsReturned > 1000) {
      suggestions.push('Consider adding WHERE clause to filter results');
    }

    // Check for SELECT * usage
    if (query.toLowerCase().includes('select *')) {
      suggestions.push('Consider selecting only required columns instead of SELECT *');
    }

    // Check for subqueries that could be JOINs
    if (query.toLowerCase().includes('in (select')) {
      suggestions.push('Consider converting subqueries to JOINs for better performance');
    }

    return suggestions;
  }

  private addToQueryHistory(query: string, metrics: QueryMetrics): void {
    if (!this.queryHistory.has(query)) {
      this.queryHistory.set(query, []);
    }
    
    const history = this.queryHistory.get(query)!;
    history.push(metrics);
    
    // Keep only last 100 executions per query
    if (history.length > 100) {
      history.shift();
    }
  }

  private updateQueryPatterns(query: string, metrics: QueryMetrics): void {
    const pattern = this.extractQueryPattern(query);
    
    if (this.queryPatterns.has(pattern)) {
      const existing = this.queryPatterns.get(pattern)!;
      existing.frequency++;
      existing.totalExecutionTime += metrics.executionTime;
      existing.avgExecutionTime = existing.totalExecutionTime / existing.frequency;
      existing.lastSeen = new Date().toISOString();
    } else {
      this.queryPatterns.set(pattern, {
        pattern,
        frequency: 1,
        avgExecutionTime: metrics.executionTime,
        totalExecutionTime: metrics.executionTime,
        lastSeen: new Date().toISOString(),
        tables: this.extractTables(query),
        operations: this.extractOperations(query)
      });
    }
  }

  private extractQueryPattern(query: string): string {
    // Extract the basic pattern of the query
    return query
      .replace(/\b\d+\b/g, 'N') // Replace numbers with N
      .replace(/\?\s*/g, '?') // Normalize parameters
      .replace(/\s+/g, ' ')
      .trim();
  }

  private extractTables(query: string): string[] {
    const tables: string[] = [];
    const fromMatches = query.match(/from\s+(\w+)/gi);
    const joinMatches = query.match(/join\s+(\w+)/gi);
    
    if (fromMatches) {
      tables.push(...fromMatches.map(m => m.split(/\s+/)[1]));
    }
    
    if (joinMatches) {
      tables.push(...joinMatches.map(m => m.split(/\s+/)[1]));
    }
    
    return Array.from(new Set(tables));
  }

  private extractOperations(query: string): string[] {
    const operations: string[] = [];
    
    if (query.includes('select')) operations.push('SELECT');
    if (query.includes('insert')) operations.push('INSERT');
    if (query.includes('update')) operations.push('UPDATE');
    if (query.includes('delete')) operations.push('DELETE');
    if (query.includes('join')) operations.push('JOIN');
    if (query.includes('order by')) operations.push('ORDER BY');
    if (query.includes('group by')) operations.push('GROUP BY');
    if (query.includes('having')) operations.push('HAVING');
    
    return operations;
  }

  private getSlowQueries(): string[] {
    const slowQueries: string[] = [];
    
    for (const [query, metrics] of this.queryHistory) {
      const avgTime = metrics.reduce((sum, m) => sum + m.executionTime, 0) / metrics.length;
      if (avgTime > this.performanceThresholds.slowQueryMs) {
        slowQueries.push(query);
      }
    }
    
    return slowQueries;
  }

  private async analyzeQueryForIndexes(query: string): Promise<IndexRecommendation[]> {
    const recommendations: IndexRecommendation[] = [];
    const tables = this.extractTables(query);
    
    for (const table of tables) {
      // Analyze WHERE clauses for potential indexes
      const whereColumns = this.extractWhereColumns(query, table);
      if (whereColumns.length > 0) {
        recommendations.push({
          table,
          columns: whereColumns,
          type: whereColumns.length === 1 ? 'btree' : 'composite',
          estimatedImprovement: 50, // Placeholder estimation
          reason: `Frequently filtered columns in WHERE clause`,
          priority: 'high'
        });
      }
      
      // Analyze ORDER BY clauses
      const orderColumns = this.extractOrderByColumns(query, table);
      if (orderColumns.length > 0) {
        recommendations.push({
          table,
          columns: orderColumns,
          type: 'btree',
          estimatedImprovement: 30,
          reason: `Columns used in ORDER BY clause`,
          priority: 'medium'
        });
      }
    }
    
    return recommendations;
  }

  private extractWhereColumns(query: string, table: string): string[] {
    const columns: string[] = [];
    const wherePattern = new RegExp(`where.*?${table}\\.(\\w+)`, 'gi');
    let match;
    
    while ((match = wherePattern.exec(query)) !== null) {
      columns.push(match[1]);
    }
    
    return Array.from(new Set(columns));
  }

  private extractOrderByColumns(query: string, table: string): string[] {
    const columns: string[] = [];
    const orderPattern = new RegExp(`order\\s+by.*?${table}\\.(\\w+)`, 'gi');
    let match;
    
    while ((match = orderPattern.exec(query)) !== null) {
      columns.push(match[1]);
    }
    
    return Array.from(new Set(columns));
  }

  private optimizeSubqueries(query: string): { query: string; optimized: boolean } {
    // Simple subquery to JOIN conversion
    let optimized = false;
    let optimizedQuery = query;
    
    // Convert IN (SELECT ...) to EXISTS
    const inSubqueryPattern = /(\w+)\s+IN\s*\(\s*SELECT\s+(\w+)\s+FROM\s+(\w+)(?:\s+WHERE\s+(.+?))?\s*\)/gi;
    
    optimizedQuery = optimizedQuery.replace(inSubqueryPattern, (match, column, subColumn, subTable, subWhere) => {
      optimized = true;
      const existsClause = subWhere 
        ? `EXISTS (SELECT 1 FROM ${subTable} WHERE ${column} = ${subColumn} AND ${subWhere})`
        : `EXISTS (SELECT 1 FROM ${subTable} WHERE ${column} = ${subColumn})`;
      return existsClause;
    });
    
    return { query: optimizedQuery, optimized };
  }

  private addLimitClauses(query: string): { query: string; optimized: boolean } {
    // Add LIMIT if query might return large result sets
    if (query.toLowerCase().includes('select') && 
        !query.toLowerCase().includes('limit') &&
        !query.toLowerCase().includes('count(')) {
      return {
        query: `${query} LIMIT 1000`,
        optimized: true
      };
    }
    
    return { query, optimized: false };
  }

  private optimizeOrderBy(query: string): { query: string; optimized: boolean } {
    // Check if ORDER BY can use existing indexes
    return { query, optimized: false };
  }

  private optimizeColumnSelection(query: string): { query: string; optimized: boolean } {
    // Replace SELECT * with specific columns (placeholder implementation)
    if (query.toLowerCase().includes('select *')) {
      // This would need table schema information to implement properly
      return { query, optimized: false };
    }
    
    return { query, optimized: false };
  }

  private estimateSpeedup(query: string, optimizations: string[]): number {
    // Simple estimation based on optimization types
    let speedup = 1.0;
    
    for (const optimization of optimizations) {
      if (optimization.includes('index')) {
        speedup *= 1.5; // 50% improvement
      } else if (optimization.includes('JOIN')) {
        speedup *= 1.3; // 30% improvement
      } else if (optimization.includes('LIMIT')) {
        speedup *= 1.2; // 20% improvement
      }
    }
    
    return Math.min(speedup, 5.0); // Cap at 5x improvement
  }

  private deduplicateRecommendations(recommendations: IndexRecommendation[]): IndexRecommendation[] {
    const seen = new Set<string>();
    return recommendations.filter(rec => {
      const key = `${rec.table}:${rec.columns.join(',')}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    }).sort((a, b) => {
      const priorityOrder = { high: 3, medium: 2, low: 1 };
      return priorityOrder[b.priority] - priorityOrder[a.priority];
    });
  }

  private identifyPerformanceIssues(): string[] {
    const issues: string[] = [];
    const allMetrics = Array.from(this.queryHistory.values()).flat();
    
    // Check for consistently slow queries
    const slowQueryCount = allMetrics.filter(m => 
      m.executionTime > this.performanceThresholds.slowQueryMs
    ).length;
    
    if (slowQueryCount > allMetrics.length * 0.1) {
      issues.push('More than 10% of queries are slow (>100ms)');
    }
    
    // Check for full table scans
    const fullScanCount = allMetrics.filter(m => m.fullTableScans).length;
    if (fullScanCount > 0) {
      issues.push(`${fullScanCount} queries performing full table scans`);
    }
    
    // Check for missing indexes
    if (this.indexRecommendations.length > 0) {
      const highPriorityRecs = this.indexRecommendations.filter(r => r.priority === 'high');
      if (highPriorityRecs.length > 0) {
        issues.push(`${highPriorityRecs.length} high-priority index recommendations`);
      }
    }
    
    return issues;
  }

  private async createIndex(recommendation: IndexRecommendation): Promise<void> {
    const indexName = `idx_${recommendation.table}_${recommendation.columns.join('_')}`;
    const columns = recommendation.columns.join(', ');
    const createIndexQuery = `CREATE INDEX IF NOT EXISTS ${indexName} ON ${recommendation.table} (${columns})`;
    
    await this.db.run(createIndexQuery);
  }
}