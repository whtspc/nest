/**
 * UI Module Entry Point
 *
 * Exports all public UI components and utilities.
 */

// Main coordinator
export { UIManager } from './UIManager.js';

// State management
export {
  type UIState,
  type ViewMode,
  type ActionMenuItem,
  type PawnDetailItem,
  type PawnDetailSection,
  UIStateContainer,
  createInitialState,
  getUIStateContainer,
  getUIState,
  updateUIState,
} from './state/UIState.js';

// Rendering utilities
export {
  getNodeIcon,
  getNodeType,
  findAllPawns,
  getPawnStatusIcons,
  getPawnLocation,
  getPawnDetailItems,
  createRow,
  getPanelElements,
  showMessage,
  updateTickDisplay,
  updateSpeedButtons,
} from './rendering/helpers.js';
