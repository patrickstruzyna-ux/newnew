import * as fs from 'fs-extra';
import * as path from 'path';
import { Dependency, DependencyType } from '../../types';

export interface PackageInfo {
  name: string;
  version: string;
  type: DependencyType;
  isDev: boolean;
  source: string;
  description?: string;
  license?: string;
  isOutdated?: boolean;
  latestVersion?: string;
}

export class DependencyParser {
  /**
   * Parse dependencies from project files
   */
  async parseDependencies(projectPath: string, projectId: string): Promise<PackageInfo[]> {
    const dependencies: PackageInfo[] = [];

    // Parse different package managers
    dependencies.push(...await this.parseNpmDependencies(projectPath));
    dependencies.push(...await this.parsePipDependencies(projectPath));
    dependencies.push(...await this.parseComposerDependencies(projectPath));
    dependencies.push(...await this.parseGradleDependencies(projectPath));
    dependencies.push(...await this.parseMavenDependencies(projectPath));
    dependencies.push(...await this.parseCargoDependencies(projectPath));
    dependencies.push(...await this.parseGoModDependencies(projectPath));

    return dependencies;
  }

  /**
   * Parse NPM dependencies from package.json
   */
  private async parseNpmDependencies(projectPath: string): Promise<PackageInfo[]> {
    const dependencies: PackageInfo[] = [];
    const packageJsonPath = path.join(projectPath, 'package.json');

    if (!await fs.pathExists(packageJsonPath)) {
      return dependencies;
    }

    try {
      const packageJson = await fs.readJson(packageJsonPath);
      
      // Parse production dependencies
      if (packageJson.dependencies) {
        for (const [name, version] of Object.entries(packageJson.dependencies)) {
          dependencies.push({
            name,
            version: version as string,
            type: DependencyType.PRODUCTION,
            isDev: false,
            source: 'package.json'
          });
        }
      }

      // Parse development dependencies
      if (packageJson.devDependencies) {
        for (const [name, version] of Object.entries(packageJson.devDependencies)) {
          dependencies.push({
            name,
            version: version as string,
            type: DependencyType.DEVELOPMENT,
            isDev: true,
            source: 'package.json'
          });
        }
      }

    } catch (error) {
      console.error('Error parsing package.json:', error);
    }

    return dependencies;
  }

  /**
   * Parse Python dependencies from requirements.txt
   */
  private async parsePipDependencies(projectPath: string): Promise<PackageInfo[]> {
    const dependencies: PackageInfo[] = [];
    const requirementsPath = path.join(projectPath, 'requirements.txt');

    if (!await fs.pathExists(requirementsPath)) {
      return dependencies;
    }

    try {
      const content = await fs.readFile(requirementsPath, 'utf-8');
      const lines = content.split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#'));

      for (const line of lines) {
        const match = line.match(/^([a-zA-Z0-9\-_.]+)([>=<~!]+)?(.+)?$/);
        if (match) {
          dependencies.push({
            name: match[1],
            version: match[3] || 'latest',
            type: DependencyType.PRODUCTION,
            isDev: false,
            source: 'requirements.txt'
          });
        }
      }
    } catch (error) {
      console.error('Error parsing requirements.txt:', error);
    }

    return dependencies;
  }

  /**
   * Parse Composer dependencies from composer.json
   */
  private async parseComposerDependencies(projectPath: string): Promise<PackageInfo[]> {
    const dependencies: PackageInfo[] = [];
    const composerJsonPath = path.join(projectPath, 'composer.json');

    if (!await fs.pathExists(composerJsonPath)) {
      return dependencies;
    }

    try {
      const composerJson = await fs.readJson(composerJsonPath);

      if (composerJson.require) {
        for (const [name, version] of Object.entries(composerJson.require)) {
          if (name !== 'php') {
            dependencies.push({
              name,
              version: version as string,
              type: DependencyType.PRODUCTION,
              isDev: false,
              source: 'composer.json'
            });
          }
        }
      }

      if (composerJson['require-dev']) {
        for (const [name, version] of Object.entries(composerJson['require-dev'])) {
          dependencies.push({
            name,
            version: version as string,
            type: DependencyType.DEVELOPMENT,
            isDev: true,
            source: 'composer.json'
          });
        }
      }
    } catch (error) {
      console.error('Error parsing composer.json:', error);
    }

    return dependencies;
  }

  /**
   * Parse Gradle dependencies from build.gradle
   */
  private async parseGradleDependencies(projectPath: string): Promise<PackageInfo[]> {
    const dependencies: PackageInfo[] = [];
    const buildGradlePath = path.join(projectPath, 'build.gradle');

    if (!await fs.pathExists(buildGradlePath)) {
      return dependencies;
    }

    try {
      const content = await fs.readFile(buildGradlePath, 'utf-8');
      const dependenciesMatch = content.match(/dependencies\s*\{([\s\S]*?)\}/);
      
      if (dependenciesMatch) {
        const dependenciesBlock = dependenciesMatch[1];
        const implementationMatches = dependenciesBlock.match(/implementation\s+['"]([^'"]+)['"]/g);
        const testMatches = dependenciesBlock.match(/testImplementation\s+['"]([^'"]+)['"]/g);

        if (implementationMatches) {
          for (const match of implementationMatches) {
            const depMatch = match.match(/['"]([^'"]+)['"]/);
            if (depMatch) {
              const [group, artifact, version] = depMatch[1].split(':');
              dependencies.push({
                name: `${group}:${artifact}`,
                version: version || 'latest',
                type: DependencyType.PRODUCTION,
                isDev: false,
                source: 'build.gradle'
              });
            }
          }
        }

        if (testMatches) {
          for (const match of testMatches) {
            const depMatch = match.match(/['"]([^'"]+)['"]/);
            if (depMatch) {
              const [group, artifact, version] = depMatch[1].split(':');
              dependencies.push({
                name: `${group}:${artifact}`,
                version: version || 'latest',
                type: DependencyType.DEVELOPMENT,
                isDev: true,
                source: 'build.gradle'
              });
            }
          }
        }
      }
    } catch (error) {
      console.error('Error parsing build.gradle:', error);
    }

    return dependencies;
  }

  /**
   * Parse Maven dependencies from pom.xml
   */
  private async parseMavenDependencies(projectPath: string): Promise<PackageInfo[]> {
    const dependencies: PackageInfo[] = [];
    const pomXmlPath = path.join(projectPath, 'pom.xml');

    if (!await fs.pathExists(pomXmlPath)) {
      return dependencies;
    }

    try {
      const content = await fs.readFile(pomXmlPath, 'utf-8');
      const dependencyMatches = content.match(/<dependency>([\s\S]*?)<\/dependency>/g);
      
      if (dependencyMatches) {
        for (const depMatch of dependencyMatches) {
          const groupIdMatch = depMatch.match(/<groupId>(.*?)<\/groupId>/);
          const artifactIdMatch = depMatch.match(/<artifactId>(.*?)<\/artifactId>/);
          const versionMatch = depMatch.match(/<version>(.*?)<\/version>/);
          const scopeMatch = depMatch.match(/<scope>(.*?)<\/scope>/);

          if (groupIdMatch && artifactIdMatch) {
            const scope = scopeMatch ? scopeMatch[1] : 'compile';
            dependencies.push({
              name: `${groupIdMatch[1]}:${artifactIdMatch[1]}`,
              version: versionMatch ? versionMatch[1] : 'latest',
              type: scope === 'test' ? DependencyType.DEVELOPMENT : DependencyType.PRODUCTION,
              isDev: scope === 'test',
              source: 'pom.xml'
            });
          }
        }
      }
    } catch (error) {
      console.error('Error parsing pom.xml:', error);
    }

    return dependencies;
  }

  /**
   * Parse Cargo dependencies from Cargo.toml
   */
  private async parseCargoDependencies(projectPath: string): Promise<PackageInfo[]> {
    const dependencies: PackageInfo[] = [];
    const cargoTomlPath = path.join(projectPath, 'Cargo.toml');

    if (!await fs.pathExists(cargoTomlPath)) {
      return dependencies;
    }

    try {
      const content = await fs.readFile(cargoTomlPath, 'utf-8');
      const depSection = content.match(/\[dependencies\]([\s\S]*?)(?=\[|$)/);
      
      if (depSection) {
        const lines = depSection[1].split('\n').map(line => line.trim()).filter(line => line);
        
        for (const line of lines) {
          const match = line.match(/([a-zA-Z0-9\-_.]+)\s*=\s*["']([^"']+)["']/);
          if (match) {
            dependencies.push({
              name: match[1],
              version: match[2],
              type: DependencyType.PRODUCTION,
              isDev: false,
              source: 'Cargo.toml'
            });
          }
        }
      }
    } catch (error) {
      console.error('Error parsing Cargo.toml:', error);
    }

    return dependencies;
  }

  /**
   * Parse Go module dependencies from go.mod
   */
  private async parseGoModDependencies(projectPath: string): Promise<PackageInfo[]> {
    const dependencies: PackageInfo[] = [];
    const goModPath = path.join(projectPath, 'go.mod');

    if (!await fs.pathExists(goModPath)) {
      return dependencies;
    }

    try {
      const content = await fs.readFile(goModPath, 'utf-8');
      const lines = content.split('\n');
      
      let inRequireBlock = false;
      
      for (const line of lines) {
        const trimmed = line.trim();
        
        if (trimmed === 'require (') {
          inRequireBlock = true;
          continue;
        }
        
        if (trimmed === ')' && inRequireBlock) {
          inRequireBlock = false;
          continue;
        }
        
        if (inRequireBlock || trimmed.startsWith('require ')) {
          const match = trimmed.match(/(\S+)\s+v?([^\s]+)/);
          if (match && !match[1].startsWith('//')) {
            dependencies.push({
              name: match[1],
              version: match[2],
              type: DependencyType.PRODUCTION,
              isDev: false,
              source: 'go.mod'
            });
          }
        }
      }
    } catch (error) {
      console.error('Error parsing go.mod:', error);
    }

    return dependencies;
  }
}