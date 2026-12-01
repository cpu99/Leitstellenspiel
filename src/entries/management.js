import { createPersonnelManager } from '../modules/personnel.js';
import { createPersonnelViews } from '../ui/views/personnel.js';
import { createPersonnelAssignmentViews } from '../ui/views/personnel-assignment.js';
import { createTrailerManager, trailerCatalog } from '../modules/trailers.js';
import { createTrailerViews } from '../ui/views/trailers.js';
import { createBuildingManager } from '../modules/building-manager.js';
import { createVehicleManager } from '../modules/vehicle-manager.js';
import { createExtensionManager } from '../modules/extensions.js';
import { createActionManager } from '../services/action-manager.js';
import {
    loadPersonnelDefaults, loadTrailerPreferences
} from '../core/storage.js';
import { createPurchaseViews } from '../ui/views/purchase.js';
import { createExpansionViews } from '../ui/views/expansion.js';
import { createExtensionBuildViews } from '../ui/views/extension-build.js';
import { startApp } from '../app.js';
import css from '../ui/styles.css';

startApp({ css, management: {
    createPersonnelManager, createPersonnelViews, createPersonnelAssignmentViews, createTrailerManager, trailerCatalog,
    createTrailerViews, createBuildingManager, createVehicleManager, createExtensionManager,
    createPurchaseViews, createExpansionViews, createExtensionBuildViews, createActionManager, loadPersonnelDefaults, loadTrailerPreferences
} });
