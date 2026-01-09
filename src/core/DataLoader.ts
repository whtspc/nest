/**
 * DataLoader - Loads JSON definitions from data/definitions/
 *
 * Browser-compatible (uses fetch, not Node.js fs).
 * Supports definition merging for future mod support.
 * Validates definitions on load and reports clear errors.
 */

import type { Definition, DefinitionFile, LoaderManifest, LoadResult } from './types.js';
import { validateDefinition } from './DefinitionValidator.js';
import { getLogger } from './Logger.js';

export class DataLoader {
  private basePath: string;
  private definitions: Map<string, Definition> = new Map();
  private loadedFiles: Set<string> = new Set();

  constructor(basePath: string = 'data/definitions') {
    this.basePath = basePath;
  }

  /**
   * Load all definitions from manifest.
   */
  async loadAll(): Promise<LoadResult> {
    const result: LoadResult = {
      success: true,
      loaded: 0,
      errors: [],
    };

    try {
      // Load manifest
      const manifestPath = `${this.basePath}/manifest.json`;
      const manifestResponse = await fetch(manifestPath);

      if (!manifestResponse.ok) {
        result.errors.push(`Failed to load manifest: ${manifestResponse.status}`);
        result.success = false;
        return result;
      }

      const manifest: LoaderManifest = await manifestResponse.json();

      // Load each definition file
      for (const filePath of manifest.definitionFiles) {
        try {
          const count = await this.loadFile(filePath);
          result.loaded += count;
        } catch (e) {
          const error = e instanceof Error ? e.message : String(e);
          result.errors.push(`Error loading ${filePath}: ${error}`);
        }
      }
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      result.errors.push(`Failed to load definitions: ${error}`);
      result.success = false;
    }

    return result;
  }

  /**
   * Load a single definition file.
   * @returns Number of definitions loaded (excludes invalid definitions)
   */
  async loadFile(relativePath: string): Promise<number> {
    const fullPath = `${this.basePath}/${relativePath}`;

    // Prevent duplicate loads
    if (this.loadedFiles.has(fullPath)) {
      getLogger().warn(`DataLoader: File already loaded: ${fullPath}`);
      return 0;
    }

    const response = await fetch(fullPath);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const file: DefinitionFile = await response.json();

    // Derive type from file.type (e.g., 'items' -> 'item')
    const defType = file.type.replace(/s$/, '') as Definition['type'];

    let count = 0;
    const validationErrors: string[] = [];

    for (const def of file.definitions) {
      // Ensure type is set
      const definition: Definition = {
        ...def,
        type: defType,
      };

      // Validate before adding
      const validation = validateDefinition(definition);
      if (!validation.valid) {
        for (const error of validation.errors) {
          validationErrors.push(`${definition.id || '(no id)'}: ${error.path} - ${error.message}`);
        }
        continue; // Skip invalid definitions
      }

      // Merge into definitions map (later overwrites earlier)
      this.definitions.set(definition.id, definition);
      count++;
    }

    // Report validation errors
    if (validationErrors.length > 0) {
      const logger = getLogger();
      logger.warn(`DataLoader: Validation errors in ${relativePath}:`);
      for (const error of validationErrors) {
        logger.warn(`  - ${error}`);
      }
    }

    this.loadedFiles.add(fullPath);
    return count;
  }

  /**
   * Get a definition by ID.
   */
  get(id: string): Definition | undefined {
    return this.definitions.get(id);
  }

  /**
   * Get all definitions of a specific type.
   */
  getByType(type: Definition['type']): Definition[] {
    const results: Definition[] = [];
    for (const def of this.definitions.values()) {
      if (def.type === type) {
        results.push(def);
      }
    }
    return results;
  }

  /**
   * Check if a definition exists.
   */
  has(id: string): boolean {
    return this.definitions.has(id);
  }

  /**
   * Get all definition IDs.
   */
  getAllIds(): string[] {
    return Array.from(this.definitions.keys());
  }

  /**
   * Get all definitions as a Map.
   */
  getAll(): Map<string, Definition> {
    return new Map(this.definitions);
  }

  /**
   * Get count of loaded definitions.
   */
  get count(): number {
    return this.definitions.size;
  }
}
