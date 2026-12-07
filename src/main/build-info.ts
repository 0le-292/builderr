// Facts fixed when the app is built (M5.0). Set in electron.vite.config.ts from the environment.

declare const __BUILDERR_TEST_BUILD__: boolean;

/**
 * True for a Test Build (installer from a pull request into main, built with BUILDERR_TEST_BUILD=true).
 * A Test Build runs as its own app "Builderr Test" with its own settings and never looks for App Updates (M5.1).
 */
export const IS_TEST_BUILD: boolean = __BUILDERR_TEST_BUILD__;

/** Name of the folder for the app's own settings in a Test Build, next to the normal "Builderr". */
export const TEST_BUILD_DATA_FOLDER = 'Builderr Test';
